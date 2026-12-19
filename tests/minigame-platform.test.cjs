'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createRoom, createChannel } = require('../server/room-core.cjs');
const { createAdapter } = require('../minigame/platform/adapter.js');
const { createOnlineClient } = require('../minigame/net/online-client.js');
const { createAiClient } = require('../minigame/net/ai-client.js');
const { createAudio } = require('../minigame/platform/audio.js');
const { createGame } = require('../minigame/game.js');
const { API_BASE, WS_BASE, ROOM_VOICE_HINT } = require('../minigame/config.js');

function makeWx(launch = {}, { channel } = {}) {
  const events = new EventEmitter(), closed = [], sounds = [], requests = [];
  const store = new Map(), sockets = [], shares = [], calls = [];
  let requestFixture;
  class SocketTask extends EventEmitter {
    constructor(url) { super(); this.url = url; this.messages = []; }
    onOpen(fn) { this.on('open', fn); }
    onClose(fn) { this.on('close', fn); }
    onMessage(fn) { this.on('message', fn); }
    onError(fn) { this.on('socket-error', fn); }
    receive(data) { this.emit('message', { data: JSON.stringify(data) }); }
    send({ data }) {
      const item = JSON.parse(data);
      this.messages.push(item);
      this.connection?.receive(item);
    }
    close() { this.connection?.close(); this.emit('close'); }
  }
  const wxHost = {
    getStorageSync: key => store.get(key) ?? '',
    setStorageSync: (key, value) => store.set(key, value),
    removeStorageSync: key => store.delete(key),
    getLaunchOptionsSync: () => launch,
    getSystemInfoSync: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }),
    getMenuButtonBoundingClientRect: () => ({ left: 300, top: 39, width: 80, height: 32 }),
    request(options) { requests.push(options); return requestFixture(options); },
    connectSocket({ url }) {
      const socket = new SocketTask(url);
      if (channel) socket.connection = channel.connect(data => socket.receive(data));
      sockets.push(socket);
      return socket;
    },
    shareAppMessage: options => shares.push(options),
    showShareMenu: options => calls.push(['shareMenu', options]),
    showKeyboard: options => calls.push(['showKeyboard', options]),
    hideKeyboard: () => calls.push(['hideKeyboard']),
    setClipboardData: options => calls.push(['clipboard', options]),
    vibrateShort: options => calls.push(['vibrate', options]),
    createCanvas: () => ({ getContext: () => ({ canvasFixture: true }) }),
    createInnerAudioContext() {
      const snd = new EventEmitter();
      snd.onEnded = fn => snd.on('ended', fn);
      snd.onError = fn => snd.on('audio-error', fn);
      snd.offEnded = fn => snd.off('ended', fn);
      snd.offError = fn => snd.off('audio-error', fn);
      snd.play = () => { snd.played = true; };
      snd.stop = () => { snd.played = false; closed.push(snd.src); };
      snd.destroy = () => { snd.destroyed = true; };
      sounds.push(snd);
      return snd;
    },
  };
  for (const suffix of ['Show','Hide','WindowResize','ShareAppMessage','TouchStart','TouchMove',
    'TouchEnd','TouchCancel','KeyboardConfirm','KeyboardComplete']) {
    wxHost['on' + suffix] = fn => events.on(suffix, fn);
    wxHost['off' + suffix] = fn => events.off(suffix, fn);
  }
  return { wxHost, events, store, sockets, shares, requests, sounds, closed, calls,
    fixture(fn) { requestFixture = fn; } };
}

function timers() {
  let seq = 0;
  const jobs = new Map();
  const add = (fn, ms, repeat) => { const id = ++seq; jobs.set(id, {fn, ms, repeat}); return id; };
  return {
    setTimeout: (fn, ms) => add(fn, ms, false),
    setInterval: (fn, ms) => add(fn, ms, true),
    clearTimeout: id => jobs.delete(id),
    clearInterval: id => jobs.delete(id),
    delay: () => jobs.values().next().value?.ms,
    count: () => jobs.size,
    run() {
      const entry = jobs.entries().next().value;
      if (!entry) return;
      const [id, task] = entry;
      if (!task.repeat) jobs.delete(id);
      task.fn();
    },
  };
}

test('wx adapter isolates host calls; cold and warm room links; share payload, touch and keyboard cleanup', () => {
  const m = makeWx({ query: { room: ' ab12 ' } });
  const adapter = createAdapter(m.wxHost);
  assert.equal(adapter.readLaunchRoom(), 'AB12');
  assert.equal(adapter.readLaunchRoom({ query: { room: ' ABCD&injected=yes ' } }), '');
  const rooms = [];
  const unbind = adapter.onLaunchRoom(code => rooms.push(code));
  m.events.emit('Show', { query: { room: 'xyz789' } });
  m.events.emit('Show', { query: { room: 'TOOLONG' } });
  unbind();
  m.events.emit('Show', { query: { room: 'ABCD' } });
  assert.deepEqual(rooms, ['XYZ789']);
  assert.deepEqual(m.shares, []);
  assert.deepEqual(adapter.shareRoom(' ab12 ', '团子'), {
    title: '团子 邀你来打炸弹猫', query: 'room=AB12', imageUrl: 'assets/bg-lobby.jpg',
  });
  assert.equal(adapter.shareRoom('a?b&c'), null);
  assert.equal(m.shares.length, 1);
  const offShare = adapter.onShareAppMessage(() => adapter.sharePayload('AB12'));
  assert.equal(m.events.listeners('ShareAppMessage')[0]().query, 'room=AB12');
  offShare();
  const key = [];
  adapter.showKeyboard({defaultValue: '团子', maxLength: 2}, value => key.push(value));
  m.events.emit('KeyboardConfirm', {value: '麻薯猫'});
  m.events.emit('KeyboardConfirm', {value: '乌龙'});
  assert.deepEqual(key, ['麻薯']);
  assert.equal(m.events.listenerCount('KeyboardComplete'), 0);
  adapter.showKeyboard({}, value => key.push(value));
  m.events.emit('KeyboardComplete');
  assert.equal(m.events.listenerCount('KeyboardConfirm'), 0);
  const seen = [];
  const end = adapter.onTouch({start: e => seen.push(e), cancel: e => seen.push(e)});
  m.events.emit('TouchStart', 1);
  end();
  m.events.emit('TouchCancel', 2);
  assert.deepEqual(seen, [1]);
  assert.match(ROOM_VOICE_HINT, /微信语音/);
});

test('create/get, actual server room join, bounded reconnect/backoff, token continuation, heartbeat and explicit leave', async () => {
  const roomClock = timers();
  const room = createRoom('AB12', { scheduleTimer: roomClock.setTimeout, clearTimer: roomClock.clearTimeout });
  const m = makeWx({}, {channel: createChannel(room)});
  m.fixture(params => {
    if (params.method === 'POST') params.success({statusCode: 200, data: {ok: true, code: 'AB12'}});
    else params.success({statusCode: 200, data: {ok: true, code: 'AB12', ...room.getMeta()}});
  });
  const clock = timers(), online = createOnlineClient(createAdapter(m.wxHost), {timers: clock});
  assert.deepEqual(await online.createRoom(), {ok: true, code: 'AB12'});
  assert.equal((await online.getRoom('ab12')).ok, true);
  assert.deepEqual(m.requests.map(({method,url}) => [method,url]), [
    ['POST', API_BASE + '/api/rooms'], ['GET', API_BASE + '/api/rooms/AB12'],
  ]);
  const snapshots = [], statuses = [];
  const off = online.subscribe({onRoom: msg => snapshots.push(msg), onStatus: msg => statuses.push(msg)});
  assert.equal(online.connect({code: 'ab12', name: '团子'}), true);
  const first = m.sockets[0];
  assert.equal(first.url, WS_BASE + '/ws?room=AB12');
  assert.equal(online.act('draw'), false);
  first.emit('open');
  assert.equal(online.getSnapshot().phase, 'lobby');
  assert.equal(online.getSnapshot().roster.length, 1);
  const token = m.store.get('bombcat.room.token:AB12');
  assert.ok(token);
  assert.equal(clock.delay(), 20000);
  clock.run();
  assert.deepEqual(first.messages.at(-1), {type: 'ping'});
  first.emit('socket-error');
  first.emit('close');
  assert.deepEqual(statuses.slice(-2), ['open', 'reconnecting']);
  assert.equal(clock.count(), 1);
  assert.equal(clock.delay(), 700);
  clock.run();
  const second = m.sockets[1];
  second.emit('open');
  assert.equal(second.messages[0].token, token);
  assert.equal(online.getSnapshot().roster.length, 1);
  assert.equal(online.getSnapshot().mySeat, 0);
  const snapshotCount = snapshots.length;
  first.receive({type: 'room', code: 'AB12', phase: 'play'});
  assert.equal(snapshots.length, snapshotCount);
  assert.equal(online.refresh(), true);
  assert.equal(online.getSnapshot(), null);
  assert.equal(online.act('draw'), false);
  const resumed = m.sockets[2];
  resumed.emit('open');
  assert.equal(resumed.messages[0].token, token);
  assert.equal(online.getSnapshot().roster.length, 1);
  assert.equal(snapshots.length, snapshotCount + 1);
  off();
  online.disconnect({explicit: true});
  assert.equal(resumed.messages.at(-1).type, 'leave');
  assert.equal(m.store.has('bombcat.room.token:AB12'), false);
  assert.equal(online.isActive(), false);
  assert.equal(online.getSnapshot(), null);
  assert.equal(clock.count(), 0);
});

test('epoch invalidates stale room/socket results; six retries and action protocol use server envelopes', async () => {
  const m = makeWx(), clock = timers();
  const online = createOnlineClient(createAdapter(m.wxHost), {timers: clock});
  let completeCreate;
  m.fixture(req => { completeCreate = req.success; });
  const create = online.createRoom();
  online.connect({code: 'ROOM', name: '团子'});
  const stale = m.sockets[0];
  online.connect({code: 'NEW1', name: '乌龙'});
  completeCreate({statusCode: 200, data: {ok: true, code: 'OLD1'}});
  assert.deepEqual(await create, {ok: false, cancelled: true});
  stale.emit('open');
  assert.deepEqual(stale.messages, []);
  assert.equal(online.code(), 'NEW1');
  for (let i = 0; i < 6; i++) {
    m.sockets.at(-1).close();
    assert.equal(clock.delay(), Math.min(4000, (i + 1) * 700));
    clock.run();
  }
  m.sockets.at(-1).close();
  assert.equal(online.getStatus(), 'offline');
  assert.equal(clock.count(), 0);
  assert.equal(m.sockets.length, 8);

  const ready = createOnlineClient(createAdapter(m.wxHost), {timers: clock});
  const tokenFixture = Buffer.from('generated fixture identity').toString('hex');
  ready.connect({code: 'ABCD', name: '麻薯'});
  const socket = m.sockets.at(-1);
  socket.emit('open');
  socket.receive({type: 'joined', code: 'ABCD', token: tokenFixture, seat: 0});
  assert.equal(ready.act('react', {reactionId: 1, stop: false}), false);
  socket.receive({type: 'room', code: 'ABCD', phase: 'play'});
  assert.equal(ready.act('react', {reactionId: 1, stop: false}), true);
  assert.deepEqual(socket.messages.at(-1), {type: 'act', action: 'react', reactionId: 1, stop: false});
  assert.equal(ready.act('unknown'), false);
  ready.disconnect({explicit: true});
});

test('AI status, legitimate selection, trace headers and offline/HTTP/timeout/invalid-index fallback', async () => {
  const m = makeWx(), adapter = createAdapter(m.wxHost);
  const ai = createAiClient(adapter, {normalMs: 30, fastMs: 10});
  const payload = { legalActions: [{index: 0, desc: '摸牌'}], phase: 'turn' };
  const trace = [
    {phase: 'turn', seatName: '乌龙', thought: 'PRIVATE RANK', decision: 'PRIVATE CANDIDATE COMBO',
      quip: 'PRIVATE MODEL TEXT', ms: 37, nested: {detail: 'PRIVATE NESTED'}},
    {phase: 'defuse', decision: 'PRIVATE BOMB POSITION'},
    {phase: 'reaction', decision: 'PRIVATE PASSED VETO'},
    {phase: 'emote_reply', decision: 'PRIVATE EMOTE MODEL TEXT'},
    {phase: 'unrecognized', event: 'injected field'},
  ];
  m.fixture(req => {
    const data = req.url.endsWith('/api/ai-status') ? {available: true, models: ['mock']}
      : req.url.includes('/api/ai-trace?') ? {aiTrace: trace} : {actionIndex: 0, quip: '摸牌'};
    req.success({statusCode: 200, data});
  });
  assert.deepEqual(await ai.status(), {available: true, models: ['mock']});
  assert.deepEqual(await ai.decide(payload), {actionIndex: 0, quip: '摸牌'});
  assert.equal(m.requests.at(-1).timeout, 30);
  await ai.decide({...payload, privateFixture: ['must not be sent']});
  assert.equal(Object.hasOwn(m.requests.at(-1).data, 'privateFixture'), false);
  const projected = await ai.trace('sample-round', [1, 0]);
  assert.equal(projected.length, 4);
  assert.equal(projected[0].seatName, '乌龙');
  assert.equal(projected[0].thought, 'PRIVATE RANK');
  assert.equal(projected[0].ms, 37);
  assert.equal(Object.hasOwn(projected[0], 'nested'), false);
  m.fixture(req => req.success({statusCode: 200, data: {aiTrace: new Array(50).fill(trace[0])}}));
  assert.equal((await ai.trace('sample-round', [1, 0])).length, 40);
  assert.equal(m.requests.at(-1).header['X-Final-Seats'], '10');
  assert.deepEqual(await ai.trace('sample-round', [1, 1]), []);
  m.fixture(req => req.success({statusCode: 200, data: {actionIndex: 5}}));
  assert.deepEqual(await ai.decide(payload), {fallback: true});
  m.fixture(req => req.success({statusCode: 503, data: {actionIndex: 0}}));
  assert.deepEqual(await ai.decide(payload), {fallback: true});
  m.fixture(req => req.fail());
  assert.deepEqual(await ai.decide(payload), {fallback: true});
  let aborts = 0;
  m.fixture(req => ({abort() { aborts++; req.fail(); }}));
  assert.deepEqual(await ai.decide({...payload, phase: 'reaction'}), {fallback: true});
  assert.equal(m.requests.at(-1).timeout, 10);
  assert.equal(aborts, 1);
});

test('room callbacks keep sanitized speech and expose post-game AI trace only at settlement', () => {
  const m = makeWx(), clock = timers(), seen = [];
  const client = createOnlineClient(createAdapter(m.wxHost), {timers: clock});
  client.connect({code: 'ABCD', onRoom: msg => seen.push(msg)});
  const socket = m.sockets[0];
  socket.emit('open');
  socket.receive({type: 'joined', code: 'ABCD', token: Buffer.from('fixture-only').toString('hex')});
  const input = {type: 'room', code: 'ABCD', phase: 'play', state: {
    phase: 'turn', turn: 4, log: ['public action'],
    speech: {id: 7, thinking: false, text: '下家自求多福！', seat: 1},
    aiTrace: [{phase: 'turn', seatName: '团子', decision: '摸牌', thought: '前期安全先囤牌', quip: '下家自求多福！', ms: 120}],
  }};
  socket.receive(input);
  assert.deepEqual(seen[0].state, {
    phase: 'turn', turn: 4, log: ['public action'],
    speech: {id: 7, seat: 1, text: '下家自求多福！', thinking: false},
  });
  assert.equal(Object.hasOwn(seen[0].state, 'aiTrace'), false);
  assert.deepEqual(client.getSnapshot(), seen[0]);
  input.state.phase = 'end';
  input.state.aiTrace.push({phase: 'defuse', seatName: '团子', decision: '埋牌顶', thought: '单挑直接坑下家', quip: '', ms: 90});
  socket.receive(input);
  assert.equal(seen[1].state.aiTrace.length, 2);
  assert.equal(seen[1].state.aiTrace[0].thought, '前期安全先囤牌');
  assert.equal(seen[1].state.aiTrace[1].decision, '埋牌顶');
  assert.deepEqual(client.getSnapshot(), seen[1]);
  client.disconnect();
});

test('audio persists mute and volume; one live voice, quick-repeat cooldown, priority and defuse completion', async () => {
  const m = makeWx(), adapter = createAdapter(m.wxHost);
  let time = 0;
  const audio = createAudio(adapter, {now: () => time, rng: () => 0});
  const live = () => m.sounds.filter(snd => snd.played && !snd.destroyed).length;
  assert.equal(audio.play('skip'), true);
  const skip = m.sounds[0], stale = skip.listeners('ended')[0];
  assert.equal(audio.play('skip'), false);
  assert.equal(audio.play('defuse'), true);
  await Promise.resolve();
  const defuse = m.sounds[1];
  assert.equal(live(), 1);
  assert.equal(skip.destroyed, true);
  assert.match(defuse.src, /v-defuse-1.mp3$/);
  assert.equal(audio.play('attack'), false);
  assert.equal(audio.play('insert'), true);
  stale();
  assert.equal(live(), 1);
  defuse.emit('ended');
  assert.match(m.sounds.at(-1).src, /v-defuse-2.mp3$/);
  assert.equal(live(), 1);
  audio.setVolume(0.45);
  assert.equal(m.sounds.at(-1).volume, 0.45);
  audio.toggle();
  assert.equal(live(), 0);
  const restored = createAudio(adapter, {now: () => time});
  assert.equal(restored.enabled, false);
  assert.equal(restored.volume, 0.45);
  assert.equal(restored.play('boom'), false);
  restored.toggle();
  time += 1000;
  assert.equal(restored.play('boom'), true);
  restored.silence();
  assert.equal(live(), 0);
});

test('SceneManager cold launch, enter/exit/resize/show/hide and frame cleanup without running wx or drawing UI', () => {
  const m = makeWx({query: {room: 'ABCD'}}), clock = timers();
  const calls = [];
  const scene = name => ({ enter: args => calls.push([name, 'enter', args.room]),
    exit: () => calls.push([name, 'exit']),
    resize: metrics => calls.push([name, 'resize', metrics.width]),
    onShow: opt => calls.push([name, 'show', opt.query?.room]),
    onHide: () => calls.push([name, 'hide']),
    render: stamp => calls.push([name, 'render', stamp]),
  });
  const app = createGame({
    adapter: createAdapter(m.wxHost), scenes: {lobby: scene('lobby')}, initialScene: 'lobby',
    requestFrame: fn => clock.setTimeout(() => fn(17), 16), cancelFrame: clock.clearTimeout,
  });
  assert.equal(app.services.ctx.canvasFixture, true);
  assert.deepEqual(calls.slice(0, 2), [['lobby','enter','ABCD'], ['lobby','resize',390]]);
  assert.equal(app.manager.register('table', ctx => {
    assert.equal(ctx.manager, app.manager);
    assert.equal(ctx.adapter, app.adapter);
    return scene('table');
  }), true);
  assert.equal(app.manager.go('table'), true);
  assert.equal(app.manager.currentName, 'table');
  clock.run();
  assert.deepEqual(calls.at(-1), ['table', 'render', 17]);
  assert.equal(clock.count(), 0);
  m.events.emit('WindowResize');
  assert.equal(clock.count(), 1);
  m.events.emit('Hide');
  assert.equal(clock.count(), 0);
  m.events.emit('Show', {query: {room: 'EFGH'}});
  assert.deepEqual(calls.at(-1), ['table','show','EFGH']);
  assert.equal(clock.count(), 1);
  app.destroy();
  assert.deepEqual(calls.at(-1), ['table','exit']);
  assert.ok(calls.some(row => row[0] === 'lobby' && row[1] === 'exit'));
  assert.equal(m.events.eventNames().length, 0);
  assert.equal(clock.count(), 0);
  assert.equal(app.manager.go('lobby'), false);
});

test('SceneManager wraps native requestAnimationFrame and cancelAnimationFrame without Illegal invocation', () => {
  const prevReq = globalThis.requestAnimationFrame;
  const prevCancel = globalThis.cancelAnimationFrame;
  const scheduled = [];
  const cancelled = [];
  globalThis.requestAnimationFrame = function(fn) {
    if (this !== globalThis && this !== undefined) throw new TypeError('Illegal invocation');
    scheduled.push(fn);
    return 99;
  };
  globalThis.cancelAnimationFrame = function(id) {
    if (this !== globalThis && this !== undefined) throw new TypeError('Illegal invocation');
    cancelled.push(id);
  };
  try {
    delete require.cache[require.resolve('../minigame/game.js')];
    const { SceneManager } = require('../minigame/game.js');
    const manager = new SceneManager();
    manager.register('demo', { render() {} });
    manager.go('demo');
    assert.equal(scheduled.length, 1);
    manager.onHide();
    assert.deepEqual(cancelled, [99]);
    manager.destroy();
  } finally {
    if (prevReq === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = prevReq;
    if (prevCancel === undefined) delete globalThis.cancelAnimationFrame; else globalThis.cancelAnimationFrame = prevCancel;
    delete require.cache[require.resolve('../minigame/game.js')];
  }
});
