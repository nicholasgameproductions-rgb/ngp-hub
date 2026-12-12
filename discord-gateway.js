// One bot connection for the whole site. One is enough bullshit to debug.
import { validateSnapshot } from './discord-presence.js';

const origin = 'https://ngp-hub.nicholasgameproductions.workers.dev';
const gateway = 'https://gateway.discord.gg/?v=10&encoding=json';
const snowflake = /^\d{17,20}$/;
const intents = (1 << 0) | (1 << 1) | (1 << 8);

export function gatewaySnapshot(id, name, presence) {
  const valid = ['online', 'idle', 'dnd', 'offline'];
  const platforms = Object.values(presence?.client_status || {});
  const status = valid.includes(presence?.status)
    ? presence.status
    : ['dnd', 'online', 'idle', 'offline'].find((x) => platforms.includes(x)) || 'unavailable';
  const activities = ['offline', 'unavailable'].includes(status) ? [] : presence?.activities || [];
  const spotify = activities.find((a) => a.type === 2 && a.name === 'Spotify' && a.details);
  const game = activities.find((a) => a.type === 0 && a.name);
  return validateSnapshot({
    id,
    username: name,
    status,
    activity: spotify
      ? { type: 'listening', name: spotify.details, detail: spotify.state || '' }
      : game
        ? { type: 'playing', name: game.name, detail: '' }
        : null
  });
}

export function resumeEndpoint(value) {
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'wss:' ||
      url.username ||
      url.password ||
      url.port ||
      !(
        url.hostname === 'gateway.discord.gg' ||
        /^gateway-[a-z0-9-]+\.discord\.gg$/.test(url.hostname)
      )
    )
      return gateway;
    return 'https://' + url.hostname + '/?v=10&encoding=json';
  } catch {
    return gateway;
  }
}

export class DiscordGateway {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.links = new Map();
    this.presences = new Map();
    this.requested = new Map();
    this.socket = null;
    this.ready = false;
    this.guildReady = false;
    this.connecting = false;
    this.syncing = false;
    this.seq = null;
    this.session = null;
    this.endpoint = gateway;
    this.retryAt = 0;
    this.failures = 0;
    this.lastSync = 0;
    this.lastRequest = 0;
    this.ack = true;
    this.summary = '';
    this.phase = 'starting';
    this.lastError = '';
    this.lastTick = 0;
    this.lastAck = 0;
    this.lastPacket = 0;
    this.lastChunk = 0;
    this.lastPresence = 0;
    this.packetCount = 0;
    this.chunkCount = 0;
    this.presenceCount = 0;
    this.missingMembers = new Set();
    this.lastClose = 0;
    this.dirty = false;
    this.lastFullRequest = 0;
    this.memberCount = null;
    this.nextAlarm = 0;
  }

  configured() {
    return (
      typeof this.env.DISCORD_BOT_TOKEN === 'string' &&
      Boolean(this.env.DISCORD_BOT_TOKEN.trim()) &&
      snowflake.test(this.env.DISCORD_GUILD_ID || '') &&
      typeof this.env.DISCORD_BRIDGE_SECRET === 'string' &&
      this.env.DISCORD_BRIDGE_SECRET.length >= 32
    );
  }

  async bridge(body) {
    const binding = this.env.PROFILES;
    const stub = binding.get(binding.idFromName('public'));
    const headers = { Authorization: 'Bearer ' + this.env.DISCORD_BRIDGE_SECRET };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await stub.fetch(
      new Request(origin + '/api/account/features/discord-bridge', {
        method: body === undefined ? 'GET' : 'POST',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body)
      })
    );
    if (!response.ok) throw Error('Presence bridge HTTP ' + response.status);
    return response.json();
  }

  health() {
    return {
      version: 'gateway-v3',
      enabled: this.configured(),
      phase: this.phase,
      config: {
        token: Boolean(this.env.DISCORD_BOT_TOKEN),
        bridge: Boolean(this.env.DISCORD_BRIDGE_SECRET),
        guild: snowflake.test(this.env.DISCORD_GUILD_ID || '')
      },
      connected: this.ready,
      guildReady: this.guildReady,
      linked: this.links.size,
      known: [...this.presences.values()].filter((p) => p.status !== 'unavailable').length,
      missingMembers: this.missingMembers.size,
      lastTick: this.lastTick || null,
      lastSync: this.lastSync || null,
      lastHeartbeatAck: this.lastAck || null,
      lastPacket: this.lastPacket || null,
      lastMemberChunk: this.lastChunk || null,
      lastPresence: this.lastPresence || null,
      packets: this.packetCount,
      chunks: this.chunkCount,
      presenceEvents: this.presenceCount,
      closeCode: this.lastClose || null,
      error: this.lastError || null,
      nextAlarm: this.nextAlarm || null
    };
  }

  async wake(delay = 30000) {
    if (!this.configured()) return;
    const at = Date.now() + delay;
    const previous = await this.state.storage.getAlarm();
    if (previous === null || previous <= Date.now() || previous > at) {
      await this.state.storage.setAlarm(at);
      this.nextAlarm = at;
    } else this.nextAlarm = previous;
  }

  async alarm() {
    this.nextAlarm = 0;
    await this.tick();
    if (this.configured()) await this.wake(this.links.size ? 30000 : 60000);
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (!['/tick', '/health'].includes(path) || request.method !== 'POST')
      return new Response(null, { status: 404 });
    if (!this.configured()) {
      this.phase = 'disabled';
      this.stop();
      try {
        await this.state.storage.deleteAlarm();
      } catch {
        this.lastError = 'alarm-delete';
      }
      return Response.json(this.health());
    }
    try {
      await this.wake(30000);
    } catch (error) {
      this.lastError = 'alarm-schedule';
      console.warn('Discord alarm setup failed:', error?.name || 'Error');
    }
    if (Date.now() - this.lastTick >= 10000) await this.tick();
    return Response.json(this.health(), { headers: { 'Cache-Control': 'no-store' } });
  }

  changed() {
    this.dirty = true;
    // If the alarm shits itself, cron gets another shot at it.
    this.state.waitUntil(
      this.wake(3000).catch(() => {
        this.lastError = 'alarm-schedule';
      })
    );
  }

  send(op, d) {
    if (this.socket?.readyState !== 1) return false;
    try {
      this.socket.send(JSON.stringify({ op, d }));
      return true;
    } catch {
      return false;
    }
  }

  heartbeat() {
    if (!this.ack || !this.send(1, this.seq)) {
      this.disconnect(4000);
      return;
    }
    this.ack = false;
  }

  stop() {
    clearTimeout(this.heartbeatStart);
    clearInterval(this.heartbeatTimer);
    const socket = this.socket;
    this.socket = null;
    this.ready = false;
    this.guildReady = false;
    if (socket)
      try {
        socket.close(1000, 'Stopping');
      } catch {}
  }

  disconnect(code = 4000) {
    const socket = this.socket;
    this.socket = null;
    this.ready = false;
    this.guildReady = false;
    this.ack = true;
    clearTimeout(this.heartbeatStart);
    clearInterval(this.heartbeatTimer);
    if (socket)
      try {
        socket.close(4000, 'Reconnect');
      } catch {}
    const fatal = [4004, 4010, 4011, 4012, 4013, 4014].includes(code);
    if ([4003, 4004, 4005, 4007, 4009, 4010, 4011, 4012, 4013, 4014].includes(code)) {
      this.session = null;
      this.seq = null;
      this.endpoint = gateway;
    }
    this.lastClose = code;
    this.phase = fatal ? 'configuration-error' : 'reconnecting';
    this.lastError = 'gateway-close-' + code;
    this.failures++;
    this.retryAt =
      Date.now() + (fatal ? 900000 : Math.min(300000, 10000 * 2 ** Math.min(this.failures, 5)));
    if (fatal) console.warn('Discord Gateway configuration rejected:', code);
    else console.log('Discord Gateway reconnect:', code);
  }

  async connect() {
    if (this.connecting || this.socket || Date.now() < this.retryAt || !this.links.size) return;
    this.connecting = true;
    this.phase = 'connecting';
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      let response;
      try {
        response = await fetch(this.session ? this.endpoint : gateway, {
          headers: { Upgrade: 'websocket' },
          redirect: 'manual',
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }
      const socket = response.webSocket;
      if (response.status !== 101 || !socket)
        throw Error('Gateway upgrade HTTP ' + response.status);
      this.socket = socket;
      this.openedAt = Date.now();
      this.ack = true;
      socket.addEventListener('message', (event) => {
        if (this.socket !== socket) return;
        try {
          const raw =
            typeof event.data === 'string' ? event.data : new TextDecoder().decode(event.data);
          this.receive(JSON.parse(raw));
        } catch (error) {
          this.lastError = 'packet-parse';
          console.warn('Discord Gateway packet failed:', error?.name || 'Error');
        }
      });
      socket.addEventListener('close', (event) => {
        if (this.socket === socket) this.disconnect(event.code);
      });
      socket.addEventListener('error', () => {
        if (this.socket === socket) this.disconnect();
      });
      socket.accept();
      this.phase = 'awaiting-hello';
    } catch (error) {
      console.warn('Discord Gateway upgrade failed:', error?.name || 'Error');
      this.disconnect();
      this.lastError = 'upgrade-' + (error?.name || 'Error');
    } finally {
      this.connecting = false;
    }
  }

  remember(p) {
    const id = p?.user?.id;
    if (!this.links.has(id)) return;
    const name = this.links.get(id) || p.user?.global_name || p.user?.username;
    if (!name) return;
    const snapshot = gatewaySnapshot(id, name, p);
    if (snapshot && snapshot.status !== 'unavailable') {
      this.presences.set(id, snapshot);
      this.missingMembers.delete(id);
      this.lastPresence = Date.now();
      this.changed();
    }
  }

  names(members) {
    for (const member of members || []) {
      const id = member.user?.id;
      if (this.links.has(id)) {
        const name = member.user.global_name || member.user.username;
        if (name) this.links.set(id, name);
      }
    }
  }

  receive(packet) {
    this.packetCount++;
    this.lastPacket = Date.now();
    if (Number.isInteger(packet.s)) this.seq = packet.s;
    const { op, d, t } = packet;
    if (op === 10) {
      const interval = Number(d?.heartbeat_interval);
      if (!Number.isFinite(interval) || interval < 1000 || interval > 120000) {
        this.disconnect();
        return;
      }
      clearTimeout(this.heartbeatStart);
      clearInterval(this.heartbeatTimer);
      this.heartbeatStart = setTimeout(() => {
        this.heartbeat();
        if (this.socket) this.heartbeatTimer = setInterval(() => this.heartbeat(), interval);
      }, Math.random() * interval);
      this.phase = 'identifying';
      if (this.session && this.seq !== null)
        this.send(6, {
          token: this.env.DISCORD_BOT_TOKEN,
          session_id: this.session,
          seq: this.seq
        });
      else
        this.send(2, {
          token: this.env.DISCORD_BOT_TOKEN,
          intents,
          properties: { os: 'linux', browser: 'ngp-hub', device: 'ngp-hub' },
          large_threshold: 250
        });
      return;
    }
    if (op === 11) {
      this.ack = true;
      this.lastAck = Date.now();
      return;
    }
    if (op === 1) {
      this.send(1, this.seq);
      this.ack = false;
      return;
    }
    if (op === 7) {
      this.disconnect();
      return;
    }
    if (op === 9) {
      if (!d) {
        this.session = null;
        this.seq = null;
        this.endpoint = gateway;
      }
      this.disconnect();
      return;
    }
    if (op !== 0) return;
    if (t === 'READY') {
      this.session = d.session_id;
      this.endpoint = resumeEndpoint(d.resume_gateway_url);
      this.ready = true;
      this.failures = 0;
      this.guildReady = false;
      this.phase = 'awaiting-guild';
      this.lastError = '';
      this.lastClose = 0;
      this.presences.clear();
      this.requested.clear();
      this.missingMembers.clear();
      this.changed();
      console.log('NGP Discord Gateway ready');
    } else if (t === 'RESUMED') {
      this.ready = true;
      this.guildReady = true;
      this.failures = 0;
      this.phase = 'connected';
      this.lastError = '';
      this.lastClose = 0;
      this.requested.clear();
      this.changed();
    } else if (t === 'GUILD_CREATE' && d.id === this.env.DISCORD_GUILD_ID) {
      this.guildReady = !d.unavailable;
      this.phase = this.guildReady ? 'connected' : 'guild-unavailable';
      this.memberCount = Number.isInteger(d.member_count) ? d.member_count : null;
      this.names(d.members);
      for (const p of d.presences || []) this.remember(p);
      this.changed();
    } else if (t === 'GUILD_DELETE' && d.id === this.env.DISCORD_GUILD_ID) {
      this.guildReady = false;
      this.phase = 'guild-unavailable';
      this.presences.clear();
      this.requested.clear();
      this.changed();
    } else if (t === 'GUILD_MEMBERS_CHUNK' && d.guild_id === this.env.DISCORD_GUILD_ID) {
      this.chunkCount++;
      this.lastChunk = Date.now();
      this.names(d.members);
      for (const id of d.not_found || [])
        if (this.links.has(id)) {
          this.missingMembers.add(id);
          this.presences.delete(id);
        }
      for (const p of d.presences || []) this.remember(p);
      this.changed();
    } else if (t === 'PRESENCE_UPDATE' && d.guild_id === this.env.DISCORD_GUILD_ID) {
      if (this.links.has(d.user?.id)) this.presenceCount++;
      this.remember(d);
    } else if (t === 'GUILD_MEMBER_REMOVE' && d.guild_id === this.env.DISCORD_GUILD_ID) {
      this.presences.delete(d.user?.id);
      this.requested.delete(d.user?.id);
      if (this.links.has(d.user?.id)) this.missingMembers.add(d.user.id);
      this.changed();
    } else if (t === 'RATE_LIMITED' && d?.opcode === 8) {
      this.lastRequest = Date.now() + Math.max(60000, Number(d.retry_after || 60) * 1000);
    }
  }

  async tick() {
    if (this.syncing || !this.configured()) return;
    this.syncing = true;
    this.lastTick = Date.now();
    try {
      const data = await this.bridge();
      if (!Array.isArray(data.ids)) throw Error('Invalid presence bridge response');
      const previous = this.links;
      const identities = new Map((data.users || []).map((x) => [x.id, x.username]));
      this.links = new Map(
        data.ids
          .filter((id) => snowflake.test(id))
          .map((id) => [id, identities.get(id) || previous.get(id) || ''])
      );
      for (const id of this.presences.keys()) if (!this.links.has(id)) this.presences.delete(id);
      for (const id of this.requested.keys()) if (!this.links.has(id)) this.requested.delete(id);
      for (const id of this.missingMembers) if (!this.links.has(id)) this.missingMembers.delete(id);
      if (!this.links.size) {
        this.phase = 'no-linked-accounts';
        this.stop();
        this.session = null;
        this.seq = null;
        return;
      }
      if (this.socket && this.socket.readyState !== 1) this.disconnect();
      if (this.socket && !this.ready && Date.now() - this.openedAt > 90000) this.disconnect();
      await this.connect();
      if (!this.ready || !this.guildReady) return;
      const now = Date.now();
      if (now - this.lastRequest >= 60000) {
        const batch = [...this.links.keys()]
          .filter(
            (id) => now - (this.requested.get(id) || 0) > (this.presences.has(id) ? 600000 : 120000)
          )
          .slice(0, 100);
        if (
          batch.length &&
          this.send(8, {
            guild_id: this.env.DISCORD_GUILD_ID,
            user_ids: batch,
            presences: true,
            nonce: String(now)
          })
        ) {
          this.lastRequest = now;
          for (const id of batch) this.requested.set(id, now);
        } else if (
          this.memberCount !== null &&
          this.memberCount <= 1000 &&
          now - this.lastFullRequest >= 300000 &&
          [...this.links.keys()].some(
            (id) => !this.presences.has(id) && !this.missingMembers.has(id)
          )
        ) {
          if (
            this.send(8, {
              guild_id: this.env.DISCORD_GUILD_ID,
              query: '',
              limit: 0,
              presences: true,
              nonce: 'full-' + now
            })
          ) {
            this.lastFullRequest = now;
            this.lastRequest = now;
          }
        }
      }
      if (now - this.lastSync < (this.dirty ? 10000 : 25000)) return;
      const items = [];
      for (const [id, name] of this.links) {
        const p = this.presences.get(id);
        if (p) items.push(p);
        else if (name) {
          const unknown = gatewaySnapshot(id, name, null);
          if (unknown) items.push(unknown);
        }
      }
      // Batch requests to the Durable Object.
      for (let i = 0; i < items.length; i += 250) await this.bridge(items.slice(i, i + 250));
      this.lastSync = now;
      this.dirty = false;
      this.lastError = '';
      const counts = {};
      for (const item of items) counts[item.status] = (counts[item.status] || 0) + 1;
      const summary = JSON.stringify(counts) + ' / ' + this.links.size;
      if (summary !== this.summary) {
        console.log('Discord presence sync:', summary);
        this.summary = summary;
      }
    } catch (error) {
      const message = String(error?.message || '');
      this.lastError = /^Presence bridge HTTP \d{3}$/.test(message) ? message : 'sync-failed';
      console.warn('NGP Discord sync failed:', this.lastError);
    } finally {
      this.syncing = false;
    }
  }
}

export async function tickDiscord(env) {
  if (!env.DISCORD_GATEWAY || !env.DISCORD_BOT_TOKEN || !env.DISCORD_BRIDGE_SECRET) return;
  const stub = env.DISCORD_GATEWAY.get(env.DISCORD_GATEWAY.idFromName('shared'));
  const response = await stub.fetch(new Request(origin + '/tick', { method: 'POST' }));
  if (!response.ok) throw Error('Gateway tick failed: ' + response.status);
}

export async function discordGatewayHealth(env) {
  const version = 'gateway-v3';
  const config = {
    token: Boolean(env.DISCORD_BOT_TOKEN),
    bridge: Boolean(env.DISCORD_BRIDGE_SECRET),
    guild: snowflake.test(env.DISCORD_GUILD_ID || '')
  };
  if (!env.DISCORD_GATEWAY) return { version, enabled: false, phase: 'binding-missing', config };
  try {
    const stub = env.DISCORD_GATEWAY.get(env.DISCORD_GATEWAY.idFromName('shared'));
    // Keep /tick compatible with previous deployments.

    const response = await stub.fetch(new Request(origin + '/tick', { method: 'POST' }));
    if (!response.ok) {
      console.warn('Discord object returned HTTP', response.status);
      return {
        version,
        enabled: null,
        phase: 'object-http-error',
        httpStatus: response.status,
        config
      };
    }
    const body = await response.text();
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return {
        version,
        enabled: body === 'Disabled' ? false : null,
        phase: body === 'Disabled' ? 'object-disabled' : 'object-invalid-response',
        config
      };
    }
    if (!data.version)
      return {
        version,
        enabled: null,
        phase: 'object-previous-version',
        connected: data.ready === true,
        linked: Number.isInteger(data.linked) ? data.linked : null,
        config
      };
    return { ...data, workerVersion: version, workerConfig: config };
  } catch (error) {
    console.error('Discord object request failed:', error?.message || error?.name || 'Error');
    return {
      version,
      enabled: null,
      phase: 'object-exception',
      errorType: error?.name || 'Error',
      config
    };
  }
}
