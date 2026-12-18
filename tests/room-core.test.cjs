'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createRoom, createChannel} = require('../server/room-core.cjs');

for (const phase of ['lobby', 'play']) {
  test(phase + ' keeps voice and epoch during socket grace, expires at 5s and honors leave', t => {
    t.mock.timers.enable({apis:['setTimeout']});
    const room = createRoom('CALL', {scheduleTimer:setTimeout, clearTimer:clearTimeout,
      onBroadcast: () => channel.broadcast()});
    const channel = createChannel(room), inbox = [];
    const host = channel.connect(msg => inbox.push(msg));
    host.receive({type:'join'});
    let token;
    const join = () => {
      const socket = channel.connect(msg => { if (msg.type === 'joined') token = msg.token; });
      socket.receive({type:'join', token});
      socket.receive({type:'rtc_state', joined:true, muted:true});
      return socket;
    };
    const first = join(), original = room.peers();
    assert.deepEqual(original, [{seat:1, epoch:1, muted:true}]);
    if (phase === 'play') {
      host.receive({type:'configure', maxSeats:2, fillBots:false});
      host.receive({type:'start'});
      assert.equal(inbox.at(-1).phase, 'play');
    }
    inbox.length = 0;
    first.close();
    t.mock.timers.tick(4999);
    const second = join();
    t.mock.timers.tick(5001);
    assert.deepEqual(room.peers(), original);
    for (const msg of inbox) assert.deepEqual(msg.voicePeers || msg.peers, original);
    second.close();
    t.mock.timers.tick(4999);
    assert.deepEqual(room.peers(), original);
    t.mock.timers.tick(1);
    assert.deepEqual(room.peers(), []);
    assert.deepEqual(inbox.at(-1).voicePeers, []);
    const third = join();
    assert.equal(room.peers()[0].epoch, 2);
    third.receive({type:'leave'});
    assert.deepEqual(inbox.at(-1).peers, []);
    room.stopAllTimers();
  });
}

test('restart requests are bound to connected answerer, revision and both voice epochs', () => {
  const room = createRoom('CALL'), a = room.join(), b = room.join(), received = [];
  for (const p of [a,b]) room.voiceState(p.token,{joined:true});
  const send = (changes, token=b.token) => room.signalTo(token, {
    fromSeat:7, toSeat:0, fromEpoch:2, toEpoch:1, seatRevision:0, signal:{type:'ice_restart'}, ...changes
  }, (...args) => received.push(args));
  for (const bad of [{seatRevision:1},{seatRevision:undefined},{fromEpoch:1},{toEpoch:2},
    {signal:{type:'ice_restart',sdp:'x'.repeat(65536)}}]) send(bad);
  send({toSeat:1,fromEpoch:1,toEpoch:2},a.token);
  send({});
  assert.deepEqual(received, [[a.token,{type:'rtc_signal',fromSeat:1,fromEpoch:2,toEpoch:1,signal:{type:'ice_restart'}}]]);
});

test('returning to lobby keeps the original voice departure deadline', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const room = createRoom('CALL', {scheduleTimer:setTimeout, clearTimer:clearTimeout});
  const players = [room.join(), room.join()], [host, guest] = players;
  room.configure(host.token, {maxSeats:2, fillBots:false});
  assert.ok(room.start(host.token).ok);
  const state = () => room.snapshotFor(host.token).state;
  for (let i=0; i<100 && state().phase!=='end'; i++) {
    const s = state();
    assert.ok(room.act(players[s.actor].token,{action:s.phase==='defuse'?'hide':'draw',at:0}).ok);
  }
  room.voiceState(guest.token,{joined:true});
  room.leave(guest.token,guest.connId);
  t.mock.timers.tick(4000);
  assert.ok(room.backToLobby(host.token).ok);
  t.mock.timers.tick(999);
  assert.equal(room.peers().length,1);
  t.mock.timers.tick(1);
  assert.deepEqual(room.peers(),[]);
  assert.equal(room.getMeta().players,1);
});
