/* 炸弹猫 | Zero-dependency local HTTP + RFC 6455 WebSocket room server.
 * Run: node server/local-server.mjs (default http://127.0.0.1:8765/) */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createRoom, randomCode } = require('./room-core.cjs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT || 8765);
const HOST = process.env.HOST || '127.0.0.1';
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ico': 'image/x-icon'
};

// Minimal, spec-compliant RFC 6455 WebSocket frame encoder/decoder
function encodeFrame(text, opcode = 0x1) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function attachSocket(socket, { onMessage, onClose }) {
  let buf = Buffer.alloc(0);
  let closed = false;

  const send = obj => {
    if (closed || socket.destroyed) return;
    try {
      socket.write(encodeFrame(typeof obj === 'string' ? obj : JSON.stringify(obj), 0x1));
    } catch {}
  };

  const close = () => {
    if (closed) return;
    closed = true;
    try { socket.end(encodeFrame('', 0x8)); } catch {}
    onClose?.();
  };

  socket.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const b0 = buf[0], b1 = buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;
      if (payloadLen === 126) {
        if (buf.length < 4) return;
        payloadLen = buf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buf.length < 10) return;
        payloadLen = Number(buf.readBigUInt64BE(2));
        offset = 10;
      }
      if (payloadLen > 1024 * 256) { close(); return; }
      const totalLen = offset + (masked ? 4 : 0) + payloadLen;
      if (buf.length < totalLen) return;

      let payload;
      if (masked) {
        const mask = buf.subarray(offset, offset + 4);
        const raw = buf.subarray(offset + 4, totalLen);
        payload = Buffer.alloc(payloadLen);
        for (let i = 0; i < payloadLen; i++) payload[i] = raw[i] ^ mask[i & 3];
      } else {
        payload = buf.subarray(offset, totalLen);
      }
      buf = buf.subarray(totalLen);

      if (opcode === 0x8) { close(); return; }
      if (opcode === 0x9) {
        try { socket.write(encodeFrame(payload.toString('utf8'), 0xA)); } catch {}
        continue;
      }
      if (opcode === 0x1) {
        try { onMessage(JSON.parse(payload.toString('utf8'))); } catch {}
      }
    }
  });

  socket.on('close', () => { if (!closed) { closed = true; onClose?.(); } });
  socket.on('error', () => { if (!closed) { closed = true; onClose?.(); } });

  return { send, close };
}

// Room Registry
const rooms = new Map(); // code -> { room, clients: Set<{ ws, token }>, lastActive }

function getOrCreateRoom(requestedCode) {
  let code = String(requestedCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (!code) {
    do { code = randomCode(); } while (rooms.has(code));
  }
  let entry = rooms.get(code);
  if (!entry) {
    const clients = new Set();
    const room = createRoom(code, {
      scheduleTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: id => clearTimeout(id),
      onBroadcast: () => {
        entry.lastActive = Date.now();
        for (const c of clients) {
          c.ws.send(room.snapshotFor(c.token));
        }
      }
    });
    entry = { room, clients, lastActive: Date.now() };
    rooms.set(code, entry);
  }
  entry.lastActive = Date.now();
  return entry;
}

// Reap idle rooms older than 2 hours
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [code, entry] of rooms) {
    if (entry.clients.size === 0 && entry.lastActive < cutoff) {
      entry.room.stopAllTimers();
      rooms.delete(code);
    }
  }
}, 10 * 60 * 1000).unref();

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'POST' && url.pathname === '/api/rooms') {
    const entry = getOrCreateRoom('');
    return json(res, 200, { ok: true, code: entry.room.code });
  }

  if (req.method === 'GET' && url.pathname.startsWith('/api/rooms/')) {
    const code = url.pathname.slice('/api/rooms/'.length).toUpperCase();
    const entry = rooms.get(code);
    if (!entry) return json(res, 404, { ok: false, error: '房间不存在' });
    return json(res, 200, { ok: true, ...entry.room.getMeta() });
  }

  if (req.method === 'GET' && url.pathname === '/api/health') {
    return json(res, 200, { ok: true, online: true, rooms: rooms.size });
  }

  // Static files from dist/
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const filePath = path.resolve(DIST_DIR, '.' + rel);
  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=3600'
  });
  fs.createReadStream(filePath).pipe(res);
});

server.on('upgrade', (req, socket) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname !== '/ws') { socket.destroy(); return; }
  const key = req.headers['sec-websocket-key'];
  if (!key) { socket.destroy(); return; }

  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  );

  const code = url.searchParams.get('room') || '';
  const entry = getOrCreateRoom(code);
  const client = { ws: null, token: null };
  entry.clients.add(client);

  client.ws = attachSocket(socket, {
    onMessage(msg) {
      entry.lastActive = Date.now();
      if (!msg || typeof msg !== 'object') return;
      switch (msg.type) {
        case 'join': {
          const r = entry.room.join({ name: msg.name, token: msg.token, isAgent: !!msg.isAgent });
          if (!r.ok) { client.ws.send({ type: 'error', message: r.error }); return; }
          client.token = r.token;
          client.ws.send({ type: 'joined', code: entry.room.code, token: r.token, seat: r.seat, host: r.host });
          client.ws.send(entry.room.snapshotFor(r.token));
          break;
        }
        case 'configure': {
          const r = entry.room.configure(client.token, msg);
          if (!r.ok) client.ws.send({ type: 'error', message: r.error });
          break;
        }
        case 'start': {
          const r = entry.room.start(client.token);
          if (!r.ok) client.ws.send({ type: 'error', message: r.error });
          break;
        }
        case 'backToLobby': {
          const r = entry.room.backToLobby(client.token);
          if (!r.ok) client.ws.send({ type: 'error', message: r.error });
          break;
        }
        case 'toggleTakeover': {
          const r = entry.room.toggleTakeover(client.token, msg.seat);
          if (!r.ok) client.ws.send({ type: 'error', message: r.error });
          break;
        }
        case 'act': {
          const r = entry.room.act(client.token, msg);
          if (!r.ok) client.ws.send({ type: 'error', message: r.error });
          break;
        }
        case 'ping':
          client.ws.send({ type: 'pong', t: Date.now() });
          break;
      }
    },
    onClose() {
      entry.clients.delete(client);
      if (client.token) entry.room.leave(client.token);
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`炸弹猫服务器已启动: http://${HOST}:${PORT}/ (支持单机 + 好友联机 WebSocket)`);
});
