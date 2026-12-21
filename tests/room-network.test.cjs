'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { seeded } = require('./room-fixture.cjs');

test('worker forwards the same canonical code used to route the durable object', async () => {
  const worker = (await import('../cloudflare/worker.mjs')).default;
  for (const raw of ['ab-12cd789', '!!!']) {
    let routed;
    const ROOMS = {
      idFromName(code) { routed = code; return code; },
      get() { return { fetch: req => new URL(req.url).searchParams.get('room') }; }
    };
    const code = await worker.fetch(new Request('https://test/ws?room=' + raw), { ROOMS });
    assert.equal(code, routed);
    assert.match(code, raw === '!!!' ? /^[A-Z0-9]{4}$/ : /^AB12CD$/);
  }
});

const { once } = require('node:events');
const { spawn } = require('node:child_process');
const net = require('node:net');

async function localServer(t, seed = 23) {
  const child = spawn(process.execPath, ['--input-type=module', '-e',
    `Math.random = (${seeded})(${seed}); await import('./server/local-server.mjs');`], {
    cwd: require('node:path').resolve(__dirname, '..'),
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  t.after(() => child.kill());
  const [line] = await once(child.stdout, 'data');
  return Number(String(line).match(/127\.0\.0\.1:(\d+)/)[1]);
}

async function reserve(port) {
  const result = await fetch('http://127.0.0.1:' + port + '/api/rooms', { method: 'POST' });
  assert.equal(result.status, 200);
  return (await result.json()).code;
}

async function peer(t, port, code) {
  const socket = new WebSocket('ws://127.0.0.1:' + port + '/ws?room=' + code);
  t.after(() => socket.close());
  const queue = [];
  let wake;
  socket.onmessage = e => { queue.push(JSON.parse(e.data)); wake?.(); };
  await once(socket, 'open');
  return {
    socket,
    send(msg) { socket.send(JSON.stringify(msg)); },
    async next(type, match = () => true) {
      for (;;) {
        if (!queue.length) await new Promise(resolve => { wake = resolve; });
        const msg = queue.shift();
        if (msg.type === type && match(msg)) return msg;
        assert.equal(msg.type, 'room', JSON.stringify(msg));
        assert.equal(type, 'room', 'unexpected broadcast while waiting for ' + type);
      }
    }
  };
}

test('HTTP and live sockets isolate strangers, reconnect safely, serialize vetoes and reject restart', { timeout: 10000 }, async t => {
  const port = await localServer(t);
  const base = 'http://127.0.0.1:' + port;
  for (const path of ['/%ZZ', '/%00', '/%E0%A4']) assert.equal((await fetch(base + path)).status, 400);
  assert.equal((await fetch(base + '/..%2fserver/room-core.cjs')).status, 404);
  assert.equal((await fetch(base + '/')).status, 200);
  assert.equal((await fetch(base + '/api/health')).status, 200);

  const audio = await fetch(base + '/sfx/v-boom-1.mp3');
  assert.equal(audio.status, 200);
  assert.equal(audio.headers.get('content-type'), 'audio/mpeg');
  assert.ok((await audio.arrayBuffer()).byteLength > 0);

  const code = await reserve(port);
  const [guest, old, b, c] = await Promise.all(Array.from({ length: 4 }, () => peer(t, port, code)));
  old.send({ type: 'join' });
  const { token } = await old.next('joined');
  for (const p of [b, c]) {
    p.send({ type: 'join' });
    await p.next('joined');
  }
  old.send({ type: 'configure', maxSeats: 3 });
  old.send({ type: 'start' });
  const started = await old.next('room', m => m.phase === 'play');
  guest.send({ type: 'join' });
  await guest.next('error');
  const host = await peer(t, port, code);
  host.send({ type: 'join', token });
  await host.next('joined');
  const resumed = (await host.next('room')).state;
  assert.ok(resumed.serverNow >= started.state.serverNow);
  assert.deepEqual(resumed, { ...started.state, serverNow: resumed.serverNow });
  old.socket.close();
  await once(old.socket, 'close');
  host.send({ type: 'start' });
  assert.match((await host.next('error')).message, /进行中/);
  const id = started.state.p[0].h.find(card => card.type === 'target').id;
  host.send({ type: 'act', action: 'play', ids: [id], target: 1 });
  const window = await host.next('room');
  assert.ok(window.roster[0].connected);
  const stop = { type: 'act', action: 'react', reactionId: window.state.reactionId, stop: true };
  for (const p of [b, c]) await p.next('room', m => m.state?.canReact);
  b.send(stop);
  c.send(stop);
  const counter = await host.next('room');
  assert.equal(counter.state.pending.chain.length, 1);
  assert.equal(counter.state.p[counter.state.pending.chain[0]].nopeCount, 1);
  const loser = counter.state.pending.chain[0] === 1 ? c : b;
  await loser.next('room');
  await loser.next('error');
  guest.send({ type: 'ping' });
  await guest.next('pong');
  host.send({ type: 'emote', emoteId: 'nice' });
  assert.deepEqual(await host.next('emote'), { type: 'emote', seat: 0, emoteId: 'nice' });
  host.send({ type: 'backToLobby' });
  assert.match((await host.next('error')).message, /进行中/);
  host.send({ type: 'start' });
  assert.match((await host.next('error')).message, /进行中/);
});

function frame(opcode, data, fin = true) {
  const raw = Buffer.from(data);
  const header = Buffer.alloc(raw.length < 126 ? 2 : raw.length < 65536 ? 4 : 10);
  header[0] = opcode | (fin ? 128 : 0);
  header[1] = 128 | (header.length === 2 ? raw.length : header.length === 4 ? 126 : 127);
  if (header.length === 4) header.writeUInt16BE(raw.length, 2);
  if (header.length === 10) header.writeBigUInt64BE(BigInt(raw.length), 2);
  const mask = Buffer.from([1, 2, 3, 4]);
  for (let i = 0; i < raw.length; i++) raw[i] ^= mask[i % 4];
  return Buffer.concat([header, mask, raw]);
}

test('upgrade head, fragmented text, interleaved binary ping and protocol rejection', { timeout: 10000 }, async t => {
  const port = await localServer(t);
  const code = await reserve(port);
  async function exchange(frames, done, host = 'localhost') {
    const socket = net.connect(port, '127.0.0.1');
    const head = Buffer.from('GET /ws?room=' + code + ' HTTP/1.1\r\nHost: ' + host + '\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n');
    socket.write(Buffer.concat([head, ...frames]));
    let buf = Buffer.alloc(0);
    for await (const chunk of socket) {
      buf = Buffer.concat([buf, chunk]);
      const end = buf.indexOf('\r\n\r\n');
      if (end < 0) continue;
      if (host !== 'localhost') return assert.match(buf.toString(), /^HTTP\/1.1 400/);
      assert.match(buf.toString(), /^HTTP\/1.1 101/);
      const body = buf.subarray(end + 4);
      if (done(body)) return body;
    }
    assert.fail('missing response');
  }
  await exchange([], null, '[');
  const body = await exchange([frame(1, '{"type":', false), frame(9, [255, 0, 128]), frame(0, '"join"}')],
    buf => buf.includes('"joined"'));
  assert.deepEqual([...body.subarray(0, 5)], [138, 3, 255, 0, 128]);
  const ping = '{"type":"ping"}'.padEnd(65536);
  await exchange([frame(1, ping)], buf => buf.includes('"pong"'));
  for (const oversized of [
    [frame(1, ping + ' ')],
    [frame(1, ping.slice(0, 32768), false), frame(0, ping.slice(32768) + ' ')],
    [frame(1, Buffer.alloc(131072), false), frame(0, Buffer.alloc(131073))]
  ]) {
    const response = await exchange(oversized, buf => buf.length >= 4);
    assert.equal(response[0], 136);
    assert.equal(response.readUInt16BE(2), 1009);
  }
  for (const bad of [
    [Buffer.from([129, 0])], [frame(0, '')], [frame(9, '', false)], [frame(9, Buffer.alloc(126))]
  ]) {
    const close = await exchange(bad, buf => buf.length >= 2);
    assert.equal(close[0], 136);
  }
});

test('live nonzero transfers preserve privacy and a pass cannot be reversed', { timeout: 15000 }, async t => {
  const port = await localServer(t, 13);
  const code = await reserve(port);
  const peers = [];
  for (let i = 0; i < 3; i++) {
    const p = await peer(t, port, code);
    peers.push(p);
    p.send({ type: 'join' });
    await p.next('joined');
  }
  const [host, actor] = peers;
  const states = () => Promise.all(peers.map(async p => (await p.next('room', m => m.phase === 'play')).state));
  host.send({ type: 'configure', maxSeats: 3 });
  host.send({ type: 'start' });
  await states();
  host.send({ type: 'act', action: 'draw' });
  const initial = await states();
  const hand = snapshots => snapshots[1].p[0].h;
  const ids = hand(initial).filter(c => c.type === 'ramen').map(c => c.id);
  actor.send({ type: 'act', action: 'play', ids, target: 1 });
  const reaction = await states();
  const react = { type: 'act', action: 'react', reactionId: reaction[0].reactionId };
  host.send({ ...react, stop: false });
  assert.equal((await host.next('room')).state.canReact, false);
  host.send({ ...react, stop: true });
  await host.next('error');
  const stolen = await states();
  actor.send({ type: 'act', action: 'draw' });
  const drawn = await states();
  for (const [before, after, mode] of [[initial, stolen, 'steal'], [stolen, drawn, 'draw']]) {
    const gained = hand(after).find(c => !hand(before).some(old => old.id === c.id));
    const label = '「' + require('../dist/engine.js').name(gained.type) + '」';
    after.forEach((s, i) => {
      assert.equal(s.event.mode, mode);
      assert.equal(s.event.text.includes(label), i === 1 || (i === 2 && mode === 'steal'));
    });
  }
  host.send({ type: 'leave', explicitLeave: true });
  assert.equal((await actor.next('room')).isHost, true);
});

test('worker rejects oversized UTF-8 and binary messages before JSON parsing', async t => {
  const {RoomDurableObject} = await import('../cloudflare/worker.mjs');
  const listeners = {}, replies = [];
  const socket = {
    accept() {}, send(text) { replies.push(JSON.parse(text)); },
    addEventListener(type, fn) { listeners[type] = fn; }
  };
  const request = new Request('https://test/ws?room=CAP', {headers:{Upgrade:'websocket'}});
  const original = {WebSocketPair:globalThis.WebSocketPair, Response:globalThis.Response};
  t.after(() => {
    globalThis.Response = original.Response;
    if (original.WebSocketPair) globalThis.WebSocketPair = original.WebSocketPair;
    else delete globalThis.WebSocketPair;
  });
  globalThis.WebSocketPair = class { constructor() { return [{}, socket]; } };
  globalThis.Response = class {};
  await new RoomDurableObject().fetch(request);
  const parse = t.mock.method(JSON, 'parse');
  const ping = '{"type":"ping"}'.padEnd(65536);
  for (const data of [ping + ' ', JSON.stringify({type:'ping', padding:'猫'.repeat(22000)}), new ArrayBuffer(10)]) {
    listeners.message({data});
    assert.equal(replies.at(-1).type, 'error');
    assert.ok(!parse.mock.calls.some(call => call.arguments[0] === data));
  }
  listeners.message({data:ping});
  assert.equal(replies.at(-1).type, 'pong');
});

test('unreserved codes and expired invitations never open a new room', { timeout: 8000 }, async t => {
  const port = await localServer(t);
  const base = 'http://127.0.0.1:' + port;
  async function reject(code) {
    const stranger = await peer(t, port, code);
    stranger.send({ type: 'join' });
    assert.match((await stranger.next('error')).message, /不存在或已失效/);
    assert.equal((await fetch(base+'/api/rooms/'+code)).status, 404);
    assert.equal((await (await fetch(base+'/api/health')).json()).rooms, 0);
  }
  await reject('QX47');
  const code = await reserve(port);
  const creator = await peer(t, port, code);
  creator.send({type:'join'});
  await creator.next('joined');
  await creator.next('room');
  creator.send({type:'leave'});
  creator.socket.close();
  await once(creator.socket,'close');
  await reject(code);
});
