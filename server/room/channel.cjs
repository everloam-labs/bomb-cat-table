'use strict';

// Both transports use one authenticated channel per token. Replaced sockets
// cannot receive broadcasts, issue commands or disconnect the current owner.
function createChannel(room) {
  const clients = new Map();
  function broadcastVoice() {
    const msg = { type: 'rtc_peers', peers: room.peers() };
    for (const client of clients.values()) client.send(msg);
  }
  function broadcast(viewer) {
    for (const [token, client] of clients) {
      if (viewer && viewer !== token) continue;
      const snapshot = room.snapshotFor(token);
      if (snapshot) client.send(snapshot);
    }
  }
  function connect(send) {
    const client = { send };
    let token,
      connId,
      closed = false;
    function close(explicitLeave = false) {
      if (closed) return;
      closed = true;
      if (clients.get(token) !== client) return;
      clients.delete(token);
      const wasJoined = room.leave(token, connId, { explicitLeave });
      if (wasJoined) broadcastVoice();
    }
    function receive(msg) {
      if (closed || !msg || typeof msg !== 'object') return;
      if (token && clients.get(token) !== client) return;
      if (msg.type === 'ping') return send({ type: 'pong', t: Date.now() });
      if (!room || room.retired)
        return send({ type: 'error', message: '房间不存在或已失效，请核对房号或让房主重新邀请。' });
      if (msg.type === 'join' && !token) {
        const r = room.join({
          name: msg.name,
          token: msg.token,
          isAgent: !!msg.isAgent,
          pairChoice: msg.pairChoice === true,
        });
        if (!r.ok) return send({ type: 'error', message: r.error });
        token = r.token;
        connId = r.connId;
        const replaced = clients.get(token);
        replaced?.send({ type: 'rtc_reset' });
        clients.set(token, client);

        send({ type: 'joined', code: room.code, token, seat: r.seat, host: r.host });
        broadcast();
        if (r.wasJoined) broadcastVoice();
        return;
      }
      if (!token) return send({ type: 'error', message: '请先加入房间。' });
      let r;
      switch (msg.type) {
        case 'rtc_state':
          if (room.voiceState(token, msg)) broadcastVoice();
          return;
        case 'rtc_signal':
          room.signalTo(token, msg, (viewer, data) => clients.get(viewer)?.send(data));
          return;
        case 'emote':
          room.emote(token, msg.emoteId, (viewer, data) => clients.get(viewer)?.send(data));
          return;
        case 'leave':
          return close(true);
        case 'configure':
          r = room.configure(token, msg);
          break;
        case 'brain':
          r = room.setBrain(token, msg.model);
          break;
        case 'start':
          r = room.start(token, msg.aiModel);
          break;
        case 'backToLobby':
          r = room.backToLobby(token);
          break;
        case 'toggleTakeover':
          r = room.toggleTakeover(token, msg.seat);
          break;
        case 'act':
          r = room.act(token, msg);
          break;
        default:
          return;
      }
      if (!r.ok) send({ type: 'error', message: r.error });
    }
    return { receive, close: () => close(false) };
  }
  return {
    connect,
    broadcast,
    get size() {
      return clients.size;
    },
  };
}

module.exports = { createChannel };
