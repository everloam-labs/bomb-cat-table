'use strict';
const test = require('node:test');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const { wechat } = require('./wechat-helper.cjs');

function waitFor(client, predicate) {
  return new Promise((resolve, reject) => {
    const unsubscribe = client.subscribe({
      onRoom(room) {
        if (predicate(room)) {
          unsubscribe();
          resolve(room);
        }
      },
      onError(error) {
        unsubscribe();
        reject(Error(error));
      },
    });
  });
}

test(
  'shipping WeChat client creates, joins, plays and recovers a private seat over ws',
  { timeout: 10000 },
  async (t) => {
    const child = spawn(process.execPath, [require.resolve('../server/local-server.mjs')], {
      env: { HOST: '127.0.0.1', PORT: '0' },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    t.after(() => child.kill());
    const [line] = await once(child.stdout, 'data');
    const port = Number(String(line).match(/127\.0\.0\.1:(\d+)/)[1]);
    const host = wechat(port),
      guest = wechat(port);
    t.after(() => {
      host.disconnect();
      guest.disconnect();
    });
    const { code, ok } = await host.createRoom();
    assert.equal(ok, true);
    const ready = waitFor(host, (r) => r.isHost);
    host.connect({ code, name: '房主' });
    await ready;
    const joined = waitFor(guest, (r) => r.roster.length === 2);
    guest.connect({ code, name: '微信访客' });
    await joined;
    assert.equal((await guest.getRoom(code)).players, 2);
    const started = waitFor(host, (r) => r.phase === 'play');
    assert.ok(host.send({ type: 'start' }));
    const { state } = await started;
    assert.ok(state.p[1].h.every((c) => c.type === 'hidden'));
    const progress = waitFor(guest, (r) => r.state?.serial > state.serial);
    assert.ok(host.act('draw'));
    const previous = await progress;
    const refreshed = waitFor(guest, (r) => r.phase === 'play');
    assert.ok(guest.refresh());
    assert.equal(guest.act('draw'), false);
    const restored = await refreshed;
    assert.equal(restored.mySeat, previous.mySeat);
    assert.deepEqual(restored.state.p[0].h, previous.state.p[0].h);
    assert.ok(restored.state.p[0].h.every((c) => c.type !== 'hidden'));
    assert.ok(restored.state.p[1].h.every((c) => c.type === 'hidden'));
  },
);
