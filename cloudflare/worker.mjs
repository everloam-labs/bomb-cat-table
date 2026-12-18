/* 炸弹猫 | Cloudflare Workers + Durable Objects multiplayer deployment entry.
 * Uses the exact same server/room-core.cjs authoritative room engine. */
import roomCore from '../server/room-core.cjs';

const { createRoom, randomCode } = roomCore;

export class RoomDurableObject {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.clients = new Map(); // WebSocket -> { token }
    this.room = null;
  }

  ensureRoom(code) {
    if (!this.room) {
      this.room = createRoom(code, {
        scheduleTimer: (fn, ms) => setTimeout(fn, ms),
        clearTimer: id => clearTimeout(id),
        onBroadcast: () => {
          for (const [ws, info] of this.clients) {
            try { ws.send(JSON.stringify(this.room.snapshotFor(info.token))); } catch {}
          }
        }
      });
    }
    return this.room;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const code = (url.searchParams.get('room') || 'ROOM').toUpperCase();
    const room = this.ensureRoom(code);

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response(JSON.stringify({ ok: true, ...room.getMeta() }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    const info = { token: null };
    this.clients.set(server, info);

    const send = obj => { try { server.send(JSON.stringify(obj)); } catch {} };

    server.addEventListener('message', ev => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      switch (msg.type) {
        case 'join': {
          const r = room.join({ name: msg.name, token: msg.token, isAgent: !!msg.isAgent });
          if (!r.ok) { send({ type: 'error', message: r.error }); return; }
          info.token = r.token;
          send({ type: 'joined', code: room.code, token: r.token, seat: r.seat, host: r.host });
          send(room.snapshotFor(r.token));
          break;
        }
        case 'configure': {
          const r = room.configure(info.token, msg);
          if (!r.ok) send({ type: 'error', message: r.error });
          break;
        }
        case 'start': {
          const r = room.start(info.token);
          if (!r.ok) send({ type: 'error', message: r.error });
          break;
        }
        case 'backToLobby': {
          const r = room.backToLobby(info.token);
          if (!r.ok) send({ type: 'error', message: r.error });
          break;
        }
        case 'toggleTakeover': {
          const r = room.toggleTakeover(info.token, msg.seat);
          if (!r.ok) send({ type: 'error', message: r.error });
          break;
        }
        case 'act': {
          const r = room.act(info.token, msg);
          if (!r.ok) send({ type: 'error', message: r.error });
          break;
        }
        case 'ping':
          send({ type: 'pong', t: Date.now() });
          break;
      }
    });

    const cleanup = () => {
      this.clients.delete(server);
      if (info.token) room.leave(info.token);
    };
    server.addEventListener('close', cleanup);
    server.addEventListener('error', cleanup);

    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'POST' && url.pathname === '/api/rooms') {
      return new Response(JSON.stringify({ ok: true, code: randomCode() }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    if (url.pathname === '/api/health') {
      return new Response(JSON.stringify({ ok: true, online: true }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    if (url.pathname === '/ws') {
      const code = (url.searchParams.get('room') || randomCode()).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      const id = env.ROOMS.idFromName(code);
      return env.ROOMS.get(id).fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  }
};
