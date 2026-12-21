'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRoom } = require('../server/room-core.cjs');
const { table, makeClock } = require('./room-fixture.cjs');

test('late lobby close, grace reconnect, explicit exit, host succession and offline takeover', () => {
  const clock = makeClock();
  const lobby = createRoom('TEST', clock);
  const a = lobby.join(), b = lobby.join();
  const fresh = lobby.join(a);
  lobby.leave(a.token, a.connId);
  assert.equal(lobby.getMeta().players, 2);
  lobby.leave(a.token, fresh.connId);
  assert.equal(clock.delay(), 5000);
  assert.equal(lobby.getMeta().players, 2);
  const again = lobby.join(a);
  assert.equal(clock.pending(), 0);
  lobby.leave(a.token, again.connId, { explicitLeave: true });
  assert.equal(clock.pending(), 0);
  assert.equal(lobby.snapshotFor(b.token).isHost, true);
  assert.equal(lobby.getMeta().players, 1);

  const t = table(2);
  const [host, next, third] = t.players;
  t.room.leave(host.token, host.connId);
  assert.equal(t.clock.delay(), 5000);
  assert.equal(t.room.snapshotFor(next.token).isHost, false);
  t.clock.flushOne();
  assert.ok(t.room.snapshotFor(next.token).isHost);
  assert.ok(t.room.toggleTakeover(next.token, 2).ok);
  t.clock.flushOne();
  assert.ok(t.state(1).serial > 1);
  t.room.leave(next.token, next.connId, { explicitLeave: true });
  assert.ok(t.room.snapshotFor(third.token).isHost);
  assert.match(t.room.backToLobby(third.token).error, /进行中/);
});

for (const [phase, seed, seat] of [['turn', 1, 0], ['favor', 3, 1], ['defuse', 64, 0], ['alter', 4, 0]]) {
  test('explicit departure hands off ' + phase + ' exactly once and leaves other seats private', () => {
    const { room, tokens, players, play, act, state, clock } = table(seed, 2);
    if (phase === 'defuse') assert.ok(act(0, 'draw'));
    if (phase === 'favor' || phase === 'alter') {
      assert.ok(play(0, phase, phase === 'favor' ? 1 : undefined));
      clock.flushOne();
    }
    assert.equal(state(0).phase, phase);
    const outsider = 1 - seat;
    const serial = state(outsider).serial;
    for (let n = 0; n < 2; n++) room.leave(tokens[seat], players[seat].connId, { explicitLeave: true });
    const seen = state(outsider).p[1];
    assert.equal(seen.left, true);
    assert.equal(seen.takeover, true);
    assert.ok(seen.h.every(c => c.type === 'hidden'));
    assert.equal(room.join(players[seat]).ok, false);
    assert.equal(room.toggleTakeover(tokens[outsider], 1).ok, false);
    assert.equal(room.snapshotFor(tokens[outsider]).isHost, true);
    assert.equal(clock.pending(), 1);
    assert.ok(clock.flushOne());
    assert.ok(state(outsider).serial > serial);
    room.leave(tokens[outsider], players[outsider].connId, { explicitLeave: true });
    assert.equal(room.retired, true);
    assert.equal(clock.pending(), 0);
  });
}

test('a departure during a reaction keeps the window and a dropped connection keeps its turn', () => {
  const { room, players, state, play, clock } = table(7, 2);
  const [a,b] = players;
  room.leave(a.token, a.connId);
  const restored = room.join(a);
  assert.equal(state(1).p[1].takeover, false);
  assert.equal(clock.pending(), 0);
  room.leave(a.token, a.connId, {explicitLeave: true});
  assert.ok(restored.reconnected && play(0, 'target', 1));
  const id = state(0).reactionId;
  room.leave(b.token, b.connId, {explicitLeave: true});
  assert.equal(state(0).reactionId, id);
  assert.equal(clock.pending(), 1);
  assert.ok(clock.flushOne());
  assert.equal(state(0).phase, 'turn');
  assert.equal(clock.pending(), 1);
  assert.ok(clock.flushOne());
});

test('display names are unique in every view, including manual suffixes and lobby reconnection', () => {
  const room = createRoom('NICK');
  const name = '阿橘';
  const first = room.join({name});
  const suffix = room.join({name:'阿橘·2'});
  const next = room.join({name});
  const guest = room.join({name:''});
  const names = () => room.snapshotFor(guest.token).roster.map(p=>p.name);
  assert.deepEqual(names(), ['阿橘','阿橘·2','阿橘·3','玩家 4']);
  room.leave(first.token, first.connId, {explicitLeave: true});
  room.join({...next, name});
  assert.deepEqual(names(), ['阿橘·2','阿橘·3','玩家 4']);
  assert.ok(room.start(suffix.token).ok);
  const state = room.snapshotFor(next.token).state;
  assert.equal(state.p[0].displayName, '阿橘·3');
  assert.equal(state.p.at(-1).name, '阿橘·2');
});

test('the Worker reserves the room before entry and does not create one on a metadata miss', async () => {
  const {default: worker, RoomDurableObject} = await import('../cloudflare/worker.mjs');
  const rooms = new Map();
  const env = {ROOMS: {idFromName: code => code, get(code) {
    if (!rooms.has(code)) rooms.set(code,new RoomDurableObject());
    return rooms.get(code);
  }}};
  const get = code => worker.fetch(new Request('https://test/api/rooms/'+code),env);
  assert.equal((await get('0000')).status,404);
  assert.equal(rooms.get('0000').room,null);
  const response = await worker.fetch(new Request('https://test/api/rooms',{method:'POST'}),env);
  const {code} = await response.json();
  const obj = rooms.get(code);
  assert.equal((await get(code)).status,200);
  const seat = obj.room.join({name:'测试'});
  assert.equal((await (await get(code)).json()).players,1);
  obj.room.leave(seat.token,seat.connId,{explicitLeave:true});
  assert.equal((await get(code)).status,404);
});
