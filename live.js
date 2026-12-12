const TTL = 90000;
const MAX_VISITORS = 5000;
const MAX_CALL = 4;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });

export class VisitorCount {
  constructor() {
    this.visitors = new Map();
  }
  update(id, now = Date.now(), leave = false) {
    for (const [key, time] of this.visitors) {
      if (now - time >= TTL) this.visitors.delete(key);
    }
    if (leave) this.visitors.delete(id);
    else if (id && (this.visitors.has(id) || this.visitors.size < MAX_VISITORS))
      this.visitors.set(id, now);
    return this.visitors.size;
  }
}

export class HubLive {
  constructor(state) {
    this.state = state;
    this.presence = new VisitorCount();
  }

  peers() {
    return this.state.getWebSockets().filter((ws) => ws.readyState === 1);
  }

  send(ws, data) {
    try {
      ws.send(JSON.stringify(data));
    } catch {}
  }

  broadcast(data, except) {
    for (const peer of this.peers()) if (peer !== except) this.send(peer, data);
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === '/api/presence') {
      if (request.method === 'GET') return json({ online: this.presence.update(null) });
      if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
      if (request.headers.get('Origin') !== url.origin)
        return json({ error: 'Origin not allowed' }, 403);
      const reader = request.body?.getReader();
      if (!reader) return json({ error: 'Missing body' }, 400);
      let size = 0,
        body = '';
      const decoder = new TextDecoder();
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 256) {
            await reader.cancel();
            return json({ error: 'Too large' }, 413);
          }
          body += decoder.decode(value, { stream: true });
        }
        body += decoder.decode();
        const { id, leave } = JSON.parse(body);
        if (typeof id !== 'string' || !uuid.test(id)) return json({ error: 'Invalid ID' }, 400);
        return json({ online: this.presence.update(id, Date.now(), leave === true) });
      } catch {
        return json({ error: 'Invalid request' }, 400);
      }
    }
    if (request.headers.get('Origin') !== url.origin)
      return new Response('Origin not allowed', { status: 403 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return new Response('WebSocket required', { status: 426 });
    const peers = this.peers();
    const [client, server] = Object.values(new WebSocketPair());
    this.state.acceptWebSocket(server);
    if (peers.length >= MAX_CALL) {
      this.send(server, { type: 'error', message: 'Room is full (4 people).' });
      server.close(1008, 'Room full');
      return new Response(null, { status: 101, webSocket: client });
    }
    const id = crypto.randomUUID();
    server.serializeAttachment({ id, muted: true, window: 0, messages: 0 });
    this.send(server, {
      type: 'welcome',
      id,
      peers: peers.map((p) => {
        const { id, muted } = p.deserializeAttachment();
        return { id, muted };
      })
    });
    this.broadcast({ type: 'joined', id, muted: true }, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, message) {
    const sender = ws.deserializeAttachment();
    if (!sender || typeof message !== 'string' || message.length > 32000) return;
    const now = Date.now();
    if (now - sender.window >= 10000) {
      sender.window = now;
      sender.messages = 0;
    }
    if (++sender.messages > 200) {
      ws.close(1008, 'Too many messages');
      return;
    }
    ws.serializeAttachment(sender);
    let data;
    try {
      data = JSON.parse(message);
    } catch {
      return;
    }
    if (data?.type === 'mute' && typeof data.muted === 'boolean') {
      sender.muted = data.muted;
      ws.serializeAttachment(sender);
      this.broadcast({ type: 'mute', id: sender.id, muted: sender.muted }, ws);
    } else if (data?.type === 'signal' && typeof data.to === 'string') {
      const target = this.peers().find((p) => p.deserializeAttachment()?.id === data.to);
      if (!target || target === ws) return;
      const description = data.description;
      const candidate = data.candidate;
      if (
        description &&
        ['offer', 'answer'].includes(description.type) &&
        typeof description.sdp === 'string' &&
        description.sdp.length < 24000
      ) {
        this.send(target, {
          type: 'signal',
          from: sender.id,
          description: { type: description.type, sdp: description.sdp }
        });
      } else if (
        candidate &&
        typeof candidate.candidate === 'string' &&
        candidate.candidate.length < 2048
      ) {
        this.send(target, {
          type: 'signal',
          from: sender.id,
          candidate: {
            candidate: candidate.candidate,
            sdpMid: candidate.sdpMid ?? null,
            sdpMLineIndex: candidate.sdpMLineIndex ?? null,
            usernameFragment: candidate.usernameFragment ?? null
          }
        });
      }
    }
  }

  webSocketClose(ws, code) {
    const id = ws.deserializeAttachment()?.id;
    if (id) this.broadcast({ type: 'left', id }, ws);
    try {
      ws.close(code === 1006 ? 1011 : code, 'Disconnected');
    } catch {}
  }
  webSocketError(ws) {
    this.webSocketClose(ws, 1011);
  }
}

export function live(request, env) {
  if (!env.HUB_LIVE) return json({ error: 'Live service unavailable' }, 503);
  const path = new URL(request.url).pathname;
  if (path === '/api/presence')
    return env.HUB_LIVE.get(env.HUB_LIVE.idFromName('presence')).fetch(request);
  const key = path.slice('/api/voice/'.length);
  if (!uuid.test(key)) return json({ error: 'Invalid room' }, 404);
  return env.HUB_LIVE.get(env.HUB_LIVE.idFromName('voice:' + key)).fetch(request);
}
