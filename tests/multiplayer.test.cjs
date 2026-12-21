'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { table, seeded, makeClock } = require('./room-fixture.cjs');
const { createRoom } = require('../server/room-core.cjs');

test('multiplayer room: join, bot fill, strict per-seat privacy, rotated turns and reconnect', () => {
  const clock = makeClock();
  const room = createRoom('TEST', { ...clock, rng: seeded(42) });

  const p1 = room.join({ name: '阿亮' });
  assert.equal(p1.ok, true);
  assert.equal(p1.host, true);
  const p2 = room.join({ name: '小明' });
  assert.equal(p2.ok, true);
  assert.equal(p2.host, false);

  // Only host can configure or start
  assert.equal(room.configure(p2.token, { maxSeats: 4 }).ok, false);
  assert.equal(room.configure(p1.token, { maxSeats: 4, fillBots: true }).ok, true);
  assert.equal(room.start(p2.token).ok, false);
  assert.equal(room.start(p1.token).ok, true);

  const s1 = room.snapshotFor(p1.token);
  const s2 = room.snapshotFor(p2.token);
  assert.equal(s1.phase, 'play');
  assert.equal(s1.state.n, 4);
  assert.equal(s2.state.n, 4);

  // Perspective rotation: each viewer is always index 0 with real hand, others strictly masked
  assert.equal(s1.state.p[0].name, '你');
  assert.equal(s1.state.p[0].displayName, '阿亮');
  assert.equal(s1.state.p[1].name, '小明');
  assert.equal(s2.state.p[0].name, '你');
  assert.equal(s2.state.p[0].displayName, '小明');
  assert.equal(s2.state.p[3].name, '阿亮');

  assert.ok(s1.state.p[0].h.every(c => c.type !== 'hidden' && c.id > 0));
  assert.ok(s1.state.p[1].h.every(c => c.type === 'hidden'));
  assert.ok(s2.state.p[0].h.every(c => c.type !== 'hidden' && c.id > 0));
  assert.ok(s2.state.p[3].h.every(c => c.type === 'hidden'));
  // Deck types are never leaked
  assert.ok(s1.state.deck.every(x => x === null));
  assert.ok(s2.state.deck.every(x => x === null));

  // Seat 1 cannot act on Seat 0's turn
  assert.equal(room.act(p2.token, { action: 'draw' }).ok, false);
  // Seat 0 draws cleanly -> turn passes to Seat 1 (小明)
  assert.equal(room.act(p1.token, { action: 'draw' }).ok, true);

  const afterDrawP1 = room.snapshotFor(p1.token);
  const afterDrawP2 = room.snapshotFor(p2.token);
  assert.equal(afterDrawP1.state.actor, 1);
  assert.equal(afterDrawP2.state.actor, 0);
  // Private draw card name is visible to 阿亮, hidden from 小明
  assert.match(afterDrawP1.state.event.text, /^你摸到「/);
  assert.equal(afterDrawP2.state.event.text, '阿亮摸了一张牌');

  // Disconnect & reconnect with token restores exact seat and cards
  room.leave(p2.token, p2.connId);
  assert.equal(room.snapshotFor(p1.token).state.p[1].connected, false);
  const rejoined = room.join({ name: '小明', token: p2.token });
  assert.equal(rejoined.ok, true);
  assert.equal(rejoined.reconnected, true);
  assert.equal(rejoined.seat, 1);
  assert.equal(room.snapshotFor(p1.token).state.p[1].connected, true);

  // Mid-game new stranger cannot join
  assert.equal(room.join({ name: '路人' }).ok, false);
});

test('multiplayer room: defusedCount increments publicly when a player survives a bomb', () => {
  const clock = makeClock();
  // Find a fast draw sequence where someone draws a bomb and defuses
  const room = createRoom('BOMB', { ...clock, rng: seeded(7) });
  const p1 = room.join({ name: '阿亮' });
  const p2 = room.join({ name: '小明' });
  room.configure(p1.token, { maxSeats: 2, fillBots: false });
  room.start(p1.token);

  let sawDefuse = false;
  for (let step = 0; step < 80; step++) {
    const s1 = room.snapshotFor(p1.token).state;
    const s2 = room.snapshotFor(p2.token).state;
    if (s1.phase === 'end') break;
    if (s1.phase === 'defuse') {
      sawDefuse = true;
      assert.deepEqual(s1.stamps, s1.actor === 0 ? ['save'] : []);
      assert.deepEqual(s2.stamps, s2.actor === 0 ? ['save'] : []);
      const ownerToken = s1.actor === 0 ? p1.token : p2.token;
      const totalDefused = s1.p[0].defusedCount + s1.p[1].defusedCount;
      assert.ok(totalDefused >= 1, 'defusedCount should reflect bomb survival immediately');
      assert.equal(s2.p[0].defusedCount + s2.p[1].defusedCount, totalDefused);
      assert.equal(room.act(ownerToken, { action: 'hide', at: 0 }).ok, true);
      break;
    }
    const curToken = s1.actor === 0 ? p1.token : p2.token;
    assert.equal(room.act(curToken, { action: 'draw' }).ok, true);
  }
  assert.equal(sawDefuse, true, 'should reach a bomb defuse in 2-player draw loop');
});

test('join is silent until bound, and empty or unknown identities have no privileges', () => {
  let broadcasts = 0;
  const room = createRoom('TEST', { onBroadcast: () => broadcasts++ });
  for (const token of [null, undefined, '', 'unknown']) {
    assert.equal(room.snapshotFor(token), null);
    for (const method of ['start', 'configure', 'backToLobby']) assert.equal(room[method](token).ok, false);
  }
  const host = room.join();
  assert.match(host.token, /^[0-9a-f-]{36}$/);
  room.join(host);
  assert.equal(broadcasts, 0);
  room.start(host.token);
  assert.equal(room.snapshotFor('unknown'), null);
});

test('reaction requires the current integer window ID, including after returning to lobby', () => {
  const { room, tokens, state, act, play, clock } = table(23);
  assert.ok(play(0, 'target', 1));
  const before = state(1);
  assert.ok(before.canReact);
  for (const args of [{}, { reactionId: null }, { reactionId: '1' }, { reactionId: 1.5 }]) {
    assert.equal(act(1, 'react', { ...args, stop: false }), false);
  }
  assert.match(room.backToLobby(tokens[0]).error, /进行中/);
  assert.deepEqual(state(1), before);
  clock.flushOne();
  for (let i = 0; i < 100 && state(0).phase !== 'end'; i++) {
    const s = state(0);
    assert.ok(act(s.actor, s.phase === 'defuse' ? 'hide' : 'draw', { at: 0 }));
  }
  assert.equal(state(0).phase, 'end');
  assert.ok(room.backToLobby(tokens[0]).ok);
  assert.equal(room.snapshotFor(tokens[0]).phase, 'lobby');
  assert.ok(room.start(tokens[0]).ok);
  assert.equal(state(0).reactionId, before.reactionId);
});

test('only one concurrent nope wins, pass is binding, expired and ineligible responses fail', () => {
  const { state, play, act } = table(23);
  assert.ok(play(0, 'target', 1));
  const { reactionId } = state(0);
  assert.equal(reactionId, 1);
  const stop = { reactionId, stop: true };
  assert.ok(!act(0, 'react', stop));
  assert.ok(act(1, 'react', stop));
  assert.ok(!act(2, 'react', stop));
  assert.deepEqual(state(0).pending.chain, [1]);
  assert.equal(state(0).reactionId, 2);
  assert.equal(state(0).reactionEndsAt, 4500);
  assert.ok(act(2, 'react', { stop: false, reactionId: state(2).reactionId }));
  assert.ok(!act(2, 'react', { stop: true, reactionId: 2 }));
  const other = table(23);
  other.play(0, 'target', 1);
  other.advance(4500);
  assert.ok(!other.act(1, 'react', stop));
});

test('two-player deadline and timer do not disclose nope, and passing preserves bot intent', () => {
  for (const seed of [86, 7]) {
    const { state, play, clock } = table(seed, 2);
    assert.ok(play(0, 'target', 1));
    assert.equal(state(1).canReact, seed === 86);
    assert.equal(state(0).reactionEndsAt, 5500);
    assert.equal(clock.delay(), 4500);
  }
  const { state, play, act, clock } = table(202, 2, 3);
  assert.ok(play(0, 'favor', 2));
  assert.ok(act(1, 'react', { stop: false, reactionId: state(1).reactionId }));
  clock.flushOne();
  assert.deepEqual(state(0).pending.chain, [2]);
});

test('only finished rounds can restart directly, including when host is eliminated first', () => {
  const { state, room, tokens, act } = table(3);
  let eliminated = false;
  for (let i = 0; i < 100 && state(0).phase !== 'end'; i++) {
    const s = state(0);
    if (!s.p[0].alive) eliminated = true;
    assert.match(room.start(tokens[0]).error, /进行中/);
    assert.equal(s.roundId, 1);
    assert.ok(act(s.actor, s.phase === 'defuse' ? 'hide' : 'draw', { at: 0 }));
  }
  assert.equal(state(0).phase, 'end');
  assert.ok(eliminated);
  assert.ok(room.start(tokens[0]).ok);
  assert.equal(state(0).roundId, 2);
});

test('nonzero draw, steal and gift show exact card only to participants, including bot gifts', () => {
  const { name } = require('../dist/engine.js');
  for (const kind of ['draw', 'steal', 'gift', 'bot']) {
    const { act, play, state, clock, hand, players, room } = table(kind === 'draw' || kind === 'steal' ? 13 : 18);
    assert.ok(act(0, 'draw'));
    const before = hand(1);
    if (kind === 'draw') assert.ok(act(1, 'draw'));
    else {
      assert.ok(play(1, kind === 'steal' ? 'ramen' : 'favor', 1));
      clock.flushOne();
      if (kind === 'gift') assert.ok(act(2, 'give', { cardId: hand(2)[1].id }));
      if (kind === 'bot') {
        room.leave(players[2].token, players[2].connId);
        assert.ok(room.toggleTakeover(players[0].token, 2).ok);
        clock.flushOne();
        room.join(players[2]);
      }
    }
    const card = hand(1).find(c => !before.some(old => old.id === c.id));
    const label = '「' + name(card.type) + '」';
    for (const i of [0, 1, 2]) {
      const s = state(i);
      assert.equal(s.event.mode, kind === 'bot' ? 'gift' : kind);
      assert.equal(s.event.text.includes(label), i === 1 || (i === 2 && kind !== 'draw'));
      assert.deepEqual(s.log[0], s.event);
      assert.deepEqual(s.event.faces, []);
      assert.equal(s.event.face, kind === 'steal' && i === 2 ? card.type : undefined);
      assert.deepEqual(s.stamps, kind === 'steal' && i === 1 ? ['combo'] : []);
    }
  }
});

test('emotes are seat-relative, room-only, allowlisted and throttled per sender', () => {
  const { createChannel } = require('../server/room-core.cjs');
  let time = 0;
  const room = createRoom('MEOW', { now: () => time });
  const channel = createChannel(room);
  function peerIn(ch, join = true) {
    const messages = [];
    const peer = ch.connect(m => messages.push(m));
    if (join) peer.receive({ type: 'join' });
    return { peer, messages, send: emoteId => peer.receive({ type: 'emote', emoteId, seat: 7 }) };
  }
  const a = peerIn(channel), b = peerIn(channel), guest = peerIn(channel, false);
  const stranger = peerIn(createChannel(createRoom('OTHER')));
  const token = a.messages[0].token;
  a.peer.receive({ type: 'start' });
  const before = room.snapshotFor(token);
  assert.ok(before.state);
  for (const p of [a, b, guest, stranger]) p.messages.length = 0;
  guest.send('nice');
  assert.equal(guest.messages.pop().type, 'error');
  for (const invalid of ['__proto__', 'constructor', 'chill', 'Nice', '<img>', ['haha'], null]) a.send(invalid);
  assert.deepEqual(a.messages, []);
  assert.deepEqual(b.messages, []);
  for (const emoteId of ['smug', 'hurry', 'bomb', 'haha', 'mercy', 'watch', 'cool', 'sweat', 'nice']) {
    a.send(emoteId);
    assert.deepEqual(a.messages.shift(), { type: 'emote', seat: 0, emoteId });
    assert.deepEqual(b.messages.shift(), { type: 'emote', seat: before.state.p.length - 1, emoteId });
    b.send('nice');
    assert.equal(a.messages.shift().seat, 1);
    assert.equal(b.messages.shift().seat, 0);
    time += 1499;
    a.send('nice');
    assert.deepEqual(a.messages, []);
    assert.deepEqual(b.messages, []);
    time++;
  }
  assert.deepEqual(guest.messages, []);
  assert.deepEqual(stranger.messages, []);
  assert.deepEqual(room.snapshotFor(token), { ...before, state: { ...before.state, serverNow: time } });
});

test('eliminated players can emote while watching but nobody can emote after settlement', () => {
  const { room, players, tokens, state, act, advance } = table(1);
  const deliveries = [];
  const send = i => room.emote(tokens[i], 'nice', (...args) => deliveries.push(args));
  let checkedOut = false;
  for (let i = 0; i < 100 && state(0).phase !== 'end'; i++) {
    const s = state(0);
    if (s.dead.length && !checkedOut) {
      const out = s.dead[0];
      assert.equal(send(out), true);
      assert.deepEqual(deliveries, tokens.map((token, i) => [
        token, { type: 'emote', seat: (out - i + tokens.length) % tokens.length, emoteId: 'nice' },
      ]));
      assert.equal(send(out), false);
      assert.equal(act(out, 'draw'), false);
      assert.deepEqual(state(0), s);
      deliveries.length = 0;
      assert.equal(send(s.actor), true);
      assert.equal(deliveries.length, tokens.length);
      deliveries.length = 0;
      advance(1500);
      room.leave(tokens[out], players[out].connId);
      assert.equal(send(out), false);
      assert.ok(room.join({ token: tokens[out] }).reconnected);
      assert.equal(send(out), true);
      deliveries.length = 0;
      checkedOut = true;
    }
    assert.ok(act(s.actor, s.phase === 'defuse' ? 'hide' : 'draw', { at: 0 }));
  }
  assert.ok(checkedOut);
  assert.equal(state(0).phase, 'end');
  advance(2000);
  for (const seat of tokens.keys()) assert.equal(send(seat), false);
  assert.equal(deliveries.length, 0);
});

test('only the final counter earns a stamp after resolution', () => {
  const { state, play, act, clock } = table(23);
  assert.equal(state(0).serverNow, 1000);
  assert.ok(play(0, 'target', 1));
  for (const i of [1, 2]) {
    assert.ok(act(i, 'react', { reactionId: state(i).reactionId, stop: true }));
    assert.deepEqual(state(i).stamps, []);
  }
  clock.flushOne();
  assert.deepEqual([0, 1, 2].map(i => state(i).stamps), [[], [], ['counter']]);
});

test('winner keeps last until host reopens the same room, invites a friend and fills a bot', () => {
  const { room, players, tokens, state, act } = table(3);
  for (let i = 0; i < 100 && state(0).phase !== 'end'; i++) {
    const s = state(0);
    assert.ok(act(s.actor, s.phase === 'defuse' ? 'hide' : 'draw', { at: 0 }));
  }
  assert.equal(state(0).phase, 'end');
  tokens.forEach((token, i) => assert.equal(state(i).stamps.includes('last'), state(0).winner === i));
  assert.ok(!room.backToLobby(tokens[1]).ok);
  room.leave(tokens[2], players[2].connId);
  assert.ok(room.backToLobby(tokens[0]).ok);
  assert.ok(room.join(players[2]).reconnected);
  tokens.forEach((token, i) => {
    const m = room.snapshotFor(token);
    assert.equal(m.code, 'TEST');
    assert.equal(m.phase, 'lobby');
    assert.equal(m.mySeat, i);
  });
  assert.ok(room.configure(tokens[0], { maxSeats: 5 }).ok);
  const friend = room.join({ name: '钱' });
  assert.equal(friend.seat, 3);
  assert.ok(room.start(tokens[0]).ok);
  assert.equal(state(0).p[3].name, '钱');
  assert.equal(state(0).p[4].kind, 'bot');
  for (const token of [...tokens, friend.token]) assert.deepEqual(room.snapshotFor(token).state.stamps, []);
});

test('five distinct cards earn combo only once the discard is recovered', () => {
  const { act, hand, clock, state } = table(11, 2);
  assert.ok(act(0, 'draw'));
  const skip = hand(1).find(c => c.type === 'skip');
  assert.ok(act(1, 'play', { ids: [skip.id] }));
  clock.flushOne();
  assert.ok(act(0, 'play', { ids: hand(0).map(c => c.id) }));
  clock.flushOne();
  assert.equal(state(0).phase, 'reclaim');
  assert.deepEqual(state(0).stamps, []);
  assert.ok(act(0, 'reclaim', { discardId: skip.id }));
  assert.deepEqual(state(0).stamps, ['combo']);
  assert.deepEqual(state(1).stamps, []);
});

function voiceRoom() {
  const { createChannel } = require('../server/room-core.cjs');
  let channel;
  const room = createRoom('CHAT', { onBroadcast: () => channel.broadcast() });
  channel = createChannel(room);
  function client(join = {}) {
    const inbox = [];
    const socket = channel.connect(msg => inbox.push(msg));
    if (join) socket.receive({ type: 'join', ...join });
    return { inbox, send: socket.receive, close: socket.close, token: inbox[0]?.token,
      state: (joined, muted) => socket.receive({ type: 'rtc_state', joined, muted }),
      last: type => inbox.filter(m => m.type === type).at(-1) };
  }
  return { room, client };
}

test('voice membership broadcasts, survives seat compaction and clears on replacement, leave and close', () => {
  const { room, client } = voiceRoom();
  const a = client(), b = client();
  a.state(true);
  assert.deepEqual(b.last('rtc_peers').peers, [{ seat: 0, epoch: 1, muted: false }]);
  a.state(true, true);
  const c = client();
  assert.deepEqual(c.last('room').voicePeers, [{ seat: 0, epoch: 1, muted: true }]);
  c.state(true);
  a.state(false);
  assert.deepEqual(a.last('rtc_peers').peers, [{ seat: 2, epoch: 2, muted: false }]);
  b.state(true);
  b.send({ type: 'leave' });
  assert.deepEqual(a.last('rtc_peers').peers, [{ seat: 1, epoch: 2, muted: false }]);
  assert.equal(c.last('room').mySeat, 1);
  const replacement = client({ token: c.token });
  assert.deepEqual(a.last('rtc_peers').peers, []);
  c.state(true);
  assert.deepEqual(room.snapshotFor(a.token).voicePeers, []);
  replacement.state(true);
  c.close();
  assert.equal(a.last('rtc_peers').peers.length, 1);
  replacement.close();
  assert.deepEqual(a.last('rtc_peers').peers, []);
});

test('voice signals stay private and require two distinct, seated, connected human voice members', () => {
  const { client } = voiceRoom();
  const a = client(), b = client(), c = client(), agent = client({ isAgent: true }), guest = client(null);
  a.send({ type: 'configure', maxSeats: 5, fillBots: true });
  a.send({ type: 'start' });
  const offer = { type: 'offer', sdp: 'private' };
  const signal = (from, toSeat, data = offer) => from.send({ type: 'rtc_signal', toSeat, fromSeat: 7, fromEpoch: 2, toEpoch: 1, signal: data });
  b.state(true);
  agent.state(true);
  guest.state(true);
  for (const from of [guest, agent, a]) signal(from, 1);
  a.state(true);
  assert.deepEqual(a.last('room').roster.map(p => p.kind), ['human','human','human','agent','bot']);
  assert.deepEqual(a.last('rtc_peers').peers.map(p => p.seat), [0, 1]);
  for (const seat of [0, 2, 3, 4, 5, '1', 1.5]) signal(a, seat);
  for (const data of [{ type: 'bogus' }, { type: 'offer', sdp: '猫'.repeat(11000) }, { type: 'candidate' }]) signal(a, 1, data);
  c.state(true);
  signal(a, 1);
  assert.deepEqual(b.inbox.filter(m => m.type === 'rtc_signal'), [{ type: 'rtc_signal', fromSeat: 0, fromEpoch: 2, toEpoch: 1, signal: offer }]);
  for (const p of [a, c, agent, guest]) assert.equal(p.last('rtc_signal'), undefined);
  b.close();
  signal(a, 1);
  assert.equal(b.inbox.filter(m => m.type === 'rtc_signal').length, 1);
});

test('last-seat reuse and voice rejoin reject stale, missing or mistyped epochs in either direction', () => {
  const {client} = voiceRoom();
  const a = client(), old = client();
  a.state(true);
  old.state(true);
  const [sender, departed] = a.last('rtc_peers').peers;
  old.send({type:'leave'});
  const newcomer = client();
  newcomer.state(true);
  const current = a.last('rtc_peers').peers[1];
  assert.equal(current.seat, departed.seat);
  assert.ok(current.epoch > departed.epoch);
  a.state(false);
  a.state(true);
  const fresh = newcomer.last('rtc_peers').peers[0];
  assert.ok(fresh.epoch > current.epoch);
  const valid = {fromEpoch:fresh.epoch, toEpoch:current.epoch};
  for (const signal of [{type:'offer', sdp:'private'}, {type:'candidate', candidate:{candidate:'ice'}}]) {
    const send = epochs => a.send({type:'rtc_signal', toSeat:1, signal, ...epochs});
    for (const epochs of [
      {}, {fromEpoch:fresh.epoch}, {toEpoch:current.epoch},
      {...valid, fromEpoch:sender.epoch}, {...valid, toEpoch:departed.epoch},
      {...valid, fromEpoch:String(fresh.epoch)}, {...valid, toEpoch:String(current.epoch)}
    ]) send(epochs);
    send(valid);
  }
  assert.deepEqual(newcomer.inbox.filter(m => m.type === 'rtc_signal').map(m => m.signal.type), ['offer','candidate']);
});

test('new powers resolve in rotated room snapshots and hand swaps never disclose cards to spectators',()=>{
  for(const key of ['reverse','swap_hand','swap_tb','catomic']){
    let t;
    for(let seed=1;seed<=500;seed++){
      t=table(seed);if(t.hand(0).some(c=>c.type===key))break;
    }
    const before=[t.hand(0),t.hand(1)],card=before[0].find(c=>c.type===key);
    assert.ok(t.act(0,'play',{ids:[card.id],target:1}));t.clock.flushOne();
    for(let i=0;i<3;i++){
      const s=t.state(i);
      assert.equal(s.dir,key==='reverse'?-1:1);
      assert.equal(s.event.mode,key);
      assert.ok(s.p.slice(1).every(p=>p.h.every(c=>c.type==='hidden')));
      if(key==='swap_hand')assert.doesNotMatch(s.event.text,/「|」/);
    }
    if(key==='swap_hand'){
      assert.deepEqual(t.hand(0),before[1]);assert.deepEqual(t.hand(1),before[0].filter(c=>c.id!==card.id));
    }
  }
});
