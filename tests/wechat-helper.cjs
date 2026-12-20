'use strict';
const WsClient = require('ws');
const { createOnlineClient } = require('../minigame/net/online-client.js');

// Only the wx transport and storage are substituted. The shipping WeChat
// client, room service and WS frames go through the real localhost socket.
function wechat(port) {
  const memory = new Map();
  const adapter = {
    storage: {
      get: (key) => memory.get(key),
      set: (key, value) => memory.set(key, value),
      remove: (key) => memory.delete(key),
    },
    async request({ url, method }) {
      const res = await fetch(url, { method });
      return { status: res.status, data: await res.json() };
    },
    connectSocket(url) {
      const peer = new WsClient(url, { origin: 'https://servicewechat.com' });
      return {
        onOpen: (fn) => peer.on('open', fn),
        onMessage: (fn) => peer.on('message', (data) => fn({ data: data.toString() })),
        onError: (fn) => peer.on('error', fn),
        onClose: (fn) => peer.on('close', fn),
        send: ({ data }) => peer.send(data),
        close: () => peer.close(),
      };
    },
  };
  return createOnlineClient(adapter, {
    apiBase: 'http://127.0.0.1:' + port,
    wsBase: 'ws://127.0.0.1:' + port,
  });
}

module.exports = { wechat };
