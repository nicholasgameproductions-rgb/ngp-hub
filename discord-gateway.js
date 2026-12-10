// One Gateway connection for the entire Hub. No user tokens or desktop client.
import { validateSnapshot } from './discord-presence.js';

const origin = 'https://ngp-hub.nicholasgameproductions.workers.dev';
const gateway = 'https://gateway.discord.gg/?v=10&encoding=json';
const snowflake = /^\d{17,20}$/;
const intents = (1 << 0) | (1 << 1) | (1 << 8);

export function gatewaySnapshot(id, name, presence) {
  const valid = ['online', 'idle', 'dnd', 'offline'];
  const platforms = Object.values(presence?.client_status || {});
  const status = valid.includes(presence?.status) ? presence.status
    : ['dnd','online','idle','offline'].find(x => platforms.includes(x)) || 'unavailable';
  const activities = ['offline','unavailable'].includes(status) ? [] : presence?.activities || [];
  const spotify = activities.find(a => a.type === 2 && a.name === 'Spotify' && a.details);
  const game = activities.find(a => a.type === 0 && a.name);
  return validateSnapshot({ id, username: name, status, activity: spotify
    ? { type:'listening', name:spotify.details, detail:spotify.state || '' }
    : game ? { type:'playing', name:game.name, detail:'' } : null });
}

export function resumeEndpoint(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'wss:' || url.username || url.password || url.port ||
        !(url.hostname === 'gateway.discord.gg' || /^gateway-[a-z0-9-]+\.discord\.gg$/.test(url.hostname))) return gateway;
    return 'https://' + url.hostname + '/?v=10&encoding=json';
  } catch { return gateway; }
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
  }

  configured() {
    return typeof this.env.DISCORD_BOT_TOKEN === 'string' &&
      Boolean(this.env.DISCORD_BOT_TOKEN.trim()) &&
      snowflake.test(this.env.DISCORD_GUILD_ID || '') &&
      typeof this.env.DISCORD_BRIDGE_SECRET === 'string' && this.env.DISCORD_BRIDGE_SECRET.length >= 32;
  }

  async bridge(body) {
    const binding = this.env.PROFILES;
    const stub = binding.get(binding.idFromName('public'));
    const headers = { Authorization: 'Bearer ' + this.env.DISCORD_BRIDGE_SECRET };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await stub.fetch(new Request(origin + '/api/account/features/discord-bridge', {
      method: body === undefined ? 'GET' : 'POST',
      headers, body: body === undefined ? undefined : JSON.stringify(body)
    }));
    if (!response.ok) throw Error('Presence bridge HTTP ' + response.status);
    return response.json();
  }

  async fetch(request) {
    if (new URL(request.url).pathname !== '/tick' || request.method !== 'POST') return new Response(null,{status:404});
    if (!this.configured()) { this.stop(); return new Response('Disabled'); }
    await this.tick();
    return Response.json({ ready:this.ready, linked:this.links.size });
  }

  send(op, d) {
    if (this.socket?.readyState !== 1) return false;
    try { this.socket.send(JSON.stringify({op,d})); return true; } catch { return false; }
  }

  heartbeat() {
    if (!this.ack || !this.send(1,this.seq)) { this.disconnect(4000); return; }
    this.ack = false;
  }

  stop() {
    clearTimeout(this.heartbeatStart);
    clearInterval(this.heartbeatTimer);
    const socket = this.socket;
    this.socket = null;
    this.ready = false;
    this.guildReady = false;
    if (socket) try { socket.close(1000,'Stopping'); } catch {}
  }

  disconnect(code = 4000) {
    const socket = this.socket;
    this.socket = null;
    this.ready = false;
    this.guildReady = false;
    this.ack = true;
    clearTimeout(this.heartbeatStart);
    clearInterval(this.heartbeatTimer);
    if (socket) try { socket.close(4000,'Reconnect'); } catch {}
    const fatal = [4004,4010,4011,4012,4013,4014].includes(code);
    if ([4003,4004,4005,4007,4009,4010,4011,4012,4013,4014].includes(code)) {
      this.session = null; this.seq = null; this.endpoint = gateway;
    }
    this.failures++;
    this.retryAt = Date.now() + (fatal ? 900000 : Math.min(300000,10000 * 2 ** Math.min(this.failures,5)));
    if (fatal) console.warn('Discord Gateway configuration rejected:',code);
    else console.log('Discord Gateway reconnect:',code);
  }

  async connect() {
    if (this.connecting || this.socket || Date.now() < this.retryAt || !this.links.size) return;
    this.connecting = true;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(()=>controller.abort(),15000);
      let response;
      try {
        response = await fetch(this.session ? this.endpoint : gateway, {
          headers:{Upgrade:'websocket'}, redirect:'manual', signal:controller.signal
        });
      } finally { clearTimeout(timeout); }
      const socket = response.webSocket;
      if (response.status !== 101 || !socket) throw Error('Gateway upgrade HTTP ' + response.status);
      this.socket = socket;
      this.openedAt = Date.now();
      this.ack = true;
      socket.addEventListener('message', event => {
        if (this.socket !== socket) return;
        try { this.receive(JSON.parse(event.data)); }
        catch(error) { console.warn('Discord Gateway packet failed:',error?.name || 'Error'); }
      });
      socket.addEventListener('close', event => { if (this.socket === socket) this.disconnect(event.code); });
      socket.addEventListener('error', () => { if (this.socket === socket) this.disconnect(); });
      socket.accept();
    } catch(error) {
      console.warn('Discord Gateway upgrade failed:',error?.name || 'Error');
      this.disconnect();
    } finally { this.connecting = false; }
  }

  remember(p) {
    const id = p?.user?.id;
    if (!this.links.has(id)) return;
    const name = this.links.get(id) || p.user?.global_name || p.user?.username;
    if (!name) return;
    const snapshot = gatewaySnapshot(id,name,p);
    if (snapshot) this.presences.set(id,snapshot);
  }

  names(members) {
    for (const member of members || []) {
      const id = member.user?.id;
      if (this.links.has(id)) {
        const name = member.user.global_name || member.user.username;
        if (name) this.links.set(id,name);
      }
    }
  }

  receive(packet) {
    if (Number.isInteger(packet.s)) this.seq = packet.s;
    const {op,d,t} = packet;
    if (op === 10) {
      const interval = Number(d?.heartbeat_interval);
      if (!Number.isFinite(interval) || interval < 1000 || interval > 120000) { this.disconnect(); return; }
      clearTimeout(this.heartbeatStart);
      clearInterval(this.heartbeatTimer);
      this.heartbeatStart = setTimeout(() => {
        this.heartbeat();
        if (this.socket) this.heartbeatTimer = setInterval(() => this.heartbeat(),interval);
      },Math.random()*interval);
      if (this.session && this.seq !== null) this.send(6,{token:this.env.DISCORD_BOT_TOKEN,session_id:this.session,seq:this.seq});
      else this.send(2,{token:this.env.DISCORD_BOT_TOKEN,intents,properties:{os:'linux',browser:'ngp-hub',device:'ngp-hub'},large_threshold:250});
      return;
    }
    if (op === 11) { this.ack = true; return; }
    if (op === 1) { this.send(1,this.seq); this.ack = false; return; }
    if (op === 7) { this.disconnect(); return; }
    if (op === 9) {
      if (!d) { this.session=null; this.seq=null; this.endpoint=gateway; }
      this.disconnect(); return;
    }
    if (op !== 0) return;
    if (t === 'READY') {
      this.session=d.session_id; this.endpoint=resumeEndpoint(d.resume_gateway_url);
      this.ready=true; this.failures=0; this.guildReady=false;
      this.presences.clear(); this.requested.clear();
      console.log('NGP Discord Gateway ready');
    } else if (t === 'RESUMED') {
      this.ready=true; this.guildReady=true; this.failures=0;
      this.requested.clear();
    } else if (t === 'GUILD_CREATE' && d.id === this.env.DISCORD_GUILD_ID) {
      this.guildReady=!d.unavailable; this.names(d.members);
      for (const p of d.presences || []) this.remember(p);
    } else if (t === 'GUILD_DELETE' && d.id === this.env.DISCORD_GUILD_ID) {
      this.guildReady=false; this.presences.clear(); this.requested.clear();
    } else if (t === 'GUILD_MEMBERS_CHUNK' && d.guild_id === this.env.DISCORD_GUILD_ID) {
      this.names(d.members);
      for (const p of d.presences || []) this.remember(p);
    } else if (t === 'PRESENCE_UPDATE' && d.guild_id === this.env.DISCORD_GUILD_ID) {
      this.remember(d);
    } else if (t === 'GUILD_MEMBER_REMOVE' && d.guild_id === this.env.DISCORD_GUILD_ID) {
      this.presences.delete(d.user?.id); this.requested.delete(d.user?.id);
    } else if (t === 'RATE_LIMITED' && d?.opcode === 8) {
      this.lastRequest = Date.now() + Math.max(60000,Number(d.retry_after || 60)*1000);
    }
  }

  async tick() {
    if (this.syncing) return;
    this.syncing = true;
    try {
      const data = await this.bridge();
      if (!Array.isArray(data.ids)) throw Error('Invalid presence bridge response');
      const previous = this.links;
      const identities = new Map((data.users || []).map(x=>[x.id,x.username]));
      this.links = new Map(data.ids.filter(id=>snowflake.test(id)).map(id=>[id,identities.get(id)||previous.get(id)||'']));
      for (const id of this.presences.keys()) if (!this.links.has(id)) this.presences.delete(id);
      for (const id of this.requested.keys()) if (!this.links.has(id)) this.requested.delete(id);
      if (!this.links.size) { this.stop(); this.session=null; this.seq=null; return; }
      if (this.socket && !this.ready && Date.now()-this.openedAt>90000) this.disconnect();
      await this.connect();
      if (!this.ready || !this.guildReady) return;
      const now=Date.now();
      if (now-this.lastRequest>=60000) {
        const batch=[...this.links.keys()].filter(id=>now-(this.requested.get(id)||0)>(this.presences.has(id)?600000:120000)).slice(0,100);
        if (batch.length && this.send(8,{guild_id:this.env.DISCORD_GUILD_ID,user_ids:batch,presences:true,nonce:String(now)})) {
          this.lastRequest=now;
          for (const id of batch) this.requested.set(id,now);
        }
      }
      if (now-this.lastSync<45000) return;
      const items=[];
      for (const [id,name] of this.links) {
        const p=this.presences.get(id);
        if (p) items.push(p);
        else if (name) { const unknown=gatewaySnapshot(id,name,null); if (unknown) items.push(unknown); }
      }
      for (let i=0;i<items.length;i+=100) await this.bridge(items.slice(i,i+100));
      this.lastSync=now;
      const counts={};
      for (const item of items) counts[item.status]=(counts[item.status]||0)+1;
      const summary=JSON.stringify(counts)+' / '+this.links.size;
      if (summary!==this.summary) { console.log('Discord presence sync:',summary); this.summary=summary; }
    } catch(error) {
      console.warn('NGP Discord sync failed:',error?.message || 'Error');
    } finally { this.syncing=false; }
  }
}

export async function tickDiscord(env) {
  if (!env.DISCORD_GATEWAY || !env.DISCORD_BOT_TOKEN || !env.DISCORD_BRIDGE_SECRET) return;
  const stub=env.DISCORD_GATEWAY.get(env.DISCORD_GATEWAY.idFromName('shared'));
  const response=await stub.fetch(new Request('https://internal.invalid/tick',{method:'POST'}));
  if (!response.ok) throw Error('Gateway tick failed: '+response.status);
}
