/* 炸弹猫 | Zero-dependency local HTTP + RFC 6455 WebSocket room server.
 * Run: node server/local-server.mjs (default http://127.0.0.1:8765/) */
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createRoom, randomCode, createChannel, MAX_MESSAGE_BYTES } = require('./room-core.cjs');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { iceConfig } = require('../dist/rtc.js');
// Anonymous clients may only discover STUN URLs, never static TURN credentials.
function publicIceServers(raw) {
  const stun = url => typeof url === 'string' && /^stuns?:/i.test(url);
  try {
    const list = JSON.parse(raw || '[]');
    return iceConfig(list.flatMap(item => {
      const urls = item?.urls;
      if (!Array.isArray(urls)) return stun(urls) ? [{ urls }] : [];
      const safe = urls.filter(stun);
      return safe.length ? [{ urls: safe }] : [];
    }));
  } catch { return iceConfig(); }
}
const iceServers = publicIceServers(process.env.RTC_ICE_SERVERS);

const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT || 8765);
const HOST = process.env.HOST || '127.0.0.1';
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const MIME = {
  '.mp3': 'audio/mpeg',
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

function attachSocket(socket, head, channel) {
  let fragments = null;
  let size = 0;
  let buf = Buffer.alloc(0);
  let closed = false;

  const send = obj => {
    if (closed || socket.destroyed) return;
    try {
      socket.write(encodeFrame(typeof obj === 'string' ? obj : JSON.stringify(obj), 0x1));
    } catch {}
  };

  const session = channel.connect(send);
  const close = (code = 0) => {
    if (closed) return;
    closed = true;
    const payload = Buffer.alloc(code ? 2 : 0);
    if (code) payload.writeUInt16BE(code);
    try { socket.end(encodeFrame(payload, 0x8)); } catch {}
    session.close();
  };

  function consume(chunk) {
    if (closed) return;
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const b0 = buf[0], b1 = buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      const fin = !!(b0 & 0x80);
      if (!masked || (b0 & 0x70) || ![0, 1, 8, 9, 10].includes(opcode) ||
          (opcode >= 8 && (!fin || payloadLen > 125)) ||
          (opcode === 0 && !fragments) || (opcode === 1 && fragments)) return close();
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
      if (opcode < 8 && size + payloadLen > MAX_MESSAGE_BYTES) return close(1009);
      const totalLen = offset + 4 + payloadLen;
      if (buf.length < totalLen) return;
      const payload = Buffer.alloc(payloadLen);
      for (let i = 0; i < payloadLen; i++) payload[i] = buf[offset + 4 + i] ^ buf[offset + (i & 3)];
      buf = buf.subarray(totalLen);

      if (opcode === 0x8) { close(); return; }
      if (opcode === 0x9) {
        try { socket.write(encodeFrame(payload, 0xA)); } catch {}
        continue;
      }
      if (opcode === 10) continue;
      if (!fin || fragments) {
        fragments ??= [];
        if (payload.length) fragments.push(payload);
        size += payload.length;
        if (!fin) continue;
      }
      const message = fragments ? Buffer.concat(fragments, size) : payload;
      fragments = null;
      size = 0;
      let msg;
      try { msg = JSON.parse(message.toString('utf8')); } catch { continue; }
      try { session.receive(msg); } catch { return close(); }
    }
  }
  socket.on('data', consume);
  socket.on('end', close);
  socket.on('close', () => { if (!closed) { closed = true; session.close(); } });
  socket.on('error', () => { if (!closed) { closed = true; session.close(); } });

  if (head.length) consume(head);
}

// Room Registry
const ai = require('./ai-decide.cjs').createAI({
  traceLogPath: process.env.AI_TRACE_LOG_PATH ?? (process.env.NODE_TEST_CONTEXT ? '' : path.join(__dirname, '..', 'data', 'ai-traces.jsonl'))
});
const rooms = new Map(); // code -> { room, channel, lastActive }

function getOrCreateRoom(requestedCode) {
  let code = String(requestedCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (!code) {
    do { code = randomCode(); } while (rooms.has(code));
  }
  let entry = rooms.get(code);
  if (!entry) {
    const room = createRoom(code, {
      ai,
      scheduleTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: id => clearTimeout(id),
      onBroadcast: viewer => {
        entry.lastActive = Date.now();
        entry.channel.broadcast(viewer);
      }
    });
    entry = { room, channel: createChannel(room), lastActive: Date.now() };
    rooms.set(code, entry);
  }
  entry.lastActive = Date.now();
  return entry;
}

// Reap idle rooms older than 2 hours
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [code, entry] of rooms) {
    if (entry.channel.size === 0 && entry.lastActive < cutoff) {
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

function parseRequest(req) {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(url.pathname);
    if (!pathname.includes('\0')) return { url, pathname };
  } catch {}
  return null;
}

const server = http.createServer((req, res) => {
  const parsed = parseRequest(req);
  if (!parsed) return res.writeHead(400).end('Bad Request');
  const { url, pathname } = parsed;

  if (req.method === 'GET' && url.pathname === '/api/rtc-config') {
    if (req.headers['sec-fetch-site'] === 'cross-site') return json(res, 403, { ok: false });
    return json(res, 200, { iceServers });
  }
  if (ai.handle(req, res, json)) return;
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
  let filePath;
  try {
    filePath = fs.realpathSync(path.resolve(DIST_DIR, '.' + (pathname === '/' ? '/index.html' : pathname)));
    const rel = path.relative(DIST_DIR, filePath);
    if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel) || !fs.statSync(filePath).isFile()) {
      return res.writeHead(404).end('Not Found');
    }
  } catch {
    return res.writeHead(404).end('Not Found');
  }
  const ext = path.extname(filePath).toLowerCase();
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (res.headersSent) res.destroy();
    else res.writeHead(404).end('Not Found');
  });
  stream.once('open', () => res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=3600'
  }));
  stream.pipe(res);
});

server.on('upgrade', (req, socket, head) => {
  const parsed = parseRequest(req);
  if (!parsed) return socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
  const { url } = parsed;
  if (url.pathname !== '/ws') { socket.destroy(); return; }
  // Same-host browsers and the exact WeChat runtime origin are allowed.
  // Native clients may omit Origin; a present Origin must be a bare HTTP(S) origin.
  const requestedOrigin = req.headers.origin;
  if (requestedOrigin !== undefined) {
    let origin;
    try { origin = new URL(requestedOrigin); } catch {}
    const valid = origin && ['http:', 'https:'].includes(origin.protocol) &&
      requestedOrigin.toLowerCase() === origin.origin;
    if (!valid || (origin.host !== req.headers.host && requestedOrigin !== 'https://servicewechat.com')) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n', () => socket.destroy());
      return;
    }
  }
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
  attachSocket(socket, head, entry.channel);
});

server.listen(PORT, HOST, () => {
  console.log(`炸弹猫服务器已启动: http://${HOST}:${server.address().port}/ (支持单机 + 好友联机 WebSocket)`);
});
