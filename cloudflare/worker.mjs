/* 炸弹猫 | Cloudflare Workers + Durable Objects multiplayer deployment entry.
 * Uses the exact same server/room-core.cjs authoritative room engine. */
import roomCore from '../server/room-core.cjs';

const { createRoom, randomCode, createChannel } = roomCore;

export class RoomDurableObject {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.channel = null;
    this.room = null;
  }

  ensureRoom(code) {
    if (!this.room) {
      this.room = createRoom(code, {
        scheduleTimer: (fn, ms) => setTimeout(fn, ms),
        clearTimer: id => clearTimeout(id),
        onBroadcast: viewer => this.channel.broadcast(viewer)
      });
      this.channel = createChannel(this.room);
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
    const session = this.channel.connect(obj => {
      try { server.send(JSON.stringify(obj)); } catch {}
    });
    server.addEventListener('message', ev => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      session.receive(msg);
    });
    server.addEventListener('close', session.close);
    server.addEventListener('error', session.close);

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
      const code = (url.searchParams.get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || randomCode();
      url.searchParams.set('room', code);
      const id = env.ROOMS.idFromName(code);
      return env.ROOMS.get(id).fetch(new Request(url, request));
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  }
};
