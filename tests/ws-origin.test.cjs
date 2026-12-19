'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { spawn } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');

async function listen(t) {
  const child = spawn(process.execPath, [path.join(__dirname, '../server/local-server.mjs')], {
    env: { PORT: '0', HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const closed = once(child, 'close');
  t.after(async () => {
    child.kill();
    await closed;
  });
  return new Promise((resolve, reject) => {
    let text = '';
    child.stdout.setEncoding('utf8').on('data', data => {
      text += data;
      const port = /http:\/\/127\.0\.0\.1:(\d+)\//.exec(text)?.[1];
      if (port) resolve(Number(port));
    });
    child.on('error', reject);
    child.on('exit', code => reject(Error('Local server exited before startup (' + code + ')')));
  });
}

function handshake(port, origin) {
  return new Promise((resolve, reject) => {
    const headers = {
      Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13',
      'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ=='
    };
    if (origin !== undefined) headers.Origin = origin;
    const request = http.request({ host: '127.0.0.1', port, path: '/ws', headers });
    request.on('upgrade', (res, socket) => { socket.destroy(); resolve(res.statusCode); });
    request.on('response', res => { res.resume(); resolve(res.statusCode); });
    request.on('error', reject);
    request.setTimeout(1500, () => request.destroy(Error('Local handshake timed out')));
    request.end();
  });
}

test('WS accepts only authorized HTTP(S) origins plus native clients without Origin', { timeout: 10000 }, async t => {
  const port = await listen(t);
  for (const origin of [undefined, 'http://127.0.0.1:' + port, 'https://servicewechat.com']) {
    assert.equal(await handshake(port, origin), 101, String(origin));
  }
  for (const origin of [
    'https://example.invalid', 'not-an-origin', 'null', '', 'file://localhost',
    'http://servicewechat.com', 'https://servicewechat.com:8443',
    'https://servicewechat.com/path', 'http://127.0.0.1:' + port + '/path'
  ]) {
    assert.equal(await handshake(port, origin), 403, origin);
  }
});
