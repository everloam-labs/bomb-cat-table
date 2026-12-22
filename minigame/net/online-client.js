'use strict';

const { API_BASE, WS_BASE } = require('../config.js');
const { normalizeRoomCode } = require('../platform/adapter.js');
const { clean } = require('../core/ai-personas.js');
const { projectTrace } = require('./ai-client.js');

const ACTIONS = new Set(['play', 'draw', 'react', 'give', 'reorder', 'hide', 'reclaim', 'selectSteal', 'steal']);
const TOKEN_PREFIX = 'bombcat.room.token:';

function projectRoomAi(msg) {
  if (!msg.state || typeof msg.state !== 'object') return msg;
  if (!Object.hasOwn(msg.state, 'aiTrace') && !Object.hasOwn(msg.state, 'speech')) return msg;
  const { aiTrace, speech, ...state } = msg.state;
  if (speech && typeof speech === 'object' && Number.isInteger(speech.seat)) {
    const line = speech.thinking ? String(speech.text || '').trim().slice(0, 24) : clean(speech.text || '');
    if (line) state.speech = { id: speech.id, seat: speech.seat, text: line, thinking: !!speech.thinking };
  }
  if (state.phase === 'end' && Array.isArray(aiTrace)) state.aiTrace = projectTrace(aiTrace);
  return { ...msg, state };
}

function createOnlineClient(adapter, { apiBase = API_BASE, wsBase = WS_BASE, timers = globalThis } = {}) {
  let code = '', name = '', token = '', epoch = 0, retries = 0;
  let socket = null, reconnect = null, heartbeat = null, handshake = null;
  let joined = false, transportOpen = false, snapshot = null, callbacks = {};
  let status = 'idle';
  const subscribers = new Set();

  function emit(name, value) {
    const handlers = new Set([callbacks[name], ...[...subscribers].map(item => item[name])]);
    for (const handler of handlers) if (typeof handler === 'function') handler(value);
  }
  function setStatus(next) {
    if (status !== next) { status = next; emit('onStatus', status); }
  }
  function subscribe(handlers) {
    subscribers.add(handlers);
    return () => subscribers.delete(handlers);
  }
  function clearTimers() {
    if (reconnect !== null) timers.clearTimeout(reconnect);
    if (heartbeat !== null) timers.clearInterval(heartbeat);
    if (handshake !== null) timers.clearTimeout(handshake);
    reconnect = heartbeat = handshake = null;
  }
  function closeCurrent() {
    const previous = socket;
    socket = null;
    transportOpen = joined = false;
    snapshot = null;
    try { previous?.close(); } catch { /* Stale task. */ }
  }
  function write(message) {
    if (!socket || !transportOpen) return false;
    try {
      socket.send({ data: JSON.stringify(message) });
      return true;
    } catch { return false; }
  }
  function send(message) {
    return joined && message && typeof message.type === 'string' ? write(message) : false;
  }
  function disconnect({ explicit = false } = {}) {
    if (explicit && code) {
      send({ type: 'leave' });
      adapter.storage.remove(TOKEN_PREFIX + code);
    }
    epoch++;
    clearTimers();
    closeCurrent();
    code = name = token = '';
    snapshot = null;
    callbacks = {};
    retries = 0;
    setStatus('idle');
  }
  // Foreground recovery keeps the same seat identity and subscriptions but
  // discards the old snapshot. Only the newly joined socket may accept actions.
  function refresh() {
    if (!code) return false;
    epoch++;
    clearTimers();
    closeCurrent();
    retries = 0;
    openSocket();
    return true;
  }
  function schedule(attemptEpoch) {
    if (attemptEpoch !== epoch || !code || reconnect !== null) return;
    if (retries >= 6) {
      setStatus('offline');
      emit('onError', '连接已断开，请重新加入房间');
      return;
    }
    retries++;
    setStatus('reconnecting');
    if (attemptEpoch !== epoch || !code) return;
    reconnect = timers.setTimeout(() => {
      reconnect = null;
      if (attemptEpoch === epoch && !socket) openSocket();
    }, Math.min(4000, retries * 700));
  }
  function openSocket() {
    if (!code) return;
    const attemptEpoch = epoch;
    setStatus(retries ? 'reconnecting' : 'connecting');
    if (attemptEpoch !== epoch || !code) return;
    let task;
    try {
      task = adapter.connectSocket(wsBase + '/ws?room=' + encodeURIComponent(code));
      if (!task) throw new Error('socket_unavailable');
    } catch {
      schedule(attemptEpoch);
      return;
    }
    socket = task;
    const current = () => task === socket && attemptEpoch === epoch;
    const fail = () => {
      if (!current()) return;
      clearTimers();
      closeCurrent();
      schedule(attemptEpoch);
    };
    // A close after error is normal. The stale-task check schedules at most once.
    handshake = timers.setTimeout(fail, 10000);
    task.onError(fail);
    task.onClose(fail);
    task.onOpen(() => {
      if (!current()) return;
      transportOpen = true;
      if (!write({ type: 'join', name, token, pairChoice: true })) fail();
    });
    task.onMessage(event => {
      if (!current() || typeof event?.data !== 'string') return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'joined' && transportOpen && !joined && msg.code === code &&
          typeof msg.token === 'string' && msg.token) {
        token = msg.token;
        adapter.storage.set(TOKEN_PREFIX + code, token);
        joined = true;
        if (handshake !== null) timers.clearTimeout(handshake);
        handshake = null;
        retries = 0;
        heartbeat = timers.setInterval(() => {
          if (current() && joined && !write({ type: 'ping' })) fail();
        }, 20000);
        setStatus('open');
        if (current()) emit('onJoined', { code, seat: msg.seat, host: msg.host });
      } else if (msg.type === 'error') {
        emit('onError', typeof msg.message === 'string' ? msg.message : '联机操作失败');
      } else if (joined && msg.type === 'room' && msg.code === code) {
        snapshot = projectRoomAi(msg);
        emit('onRoom', snapshot);
      } else if (joined && msg.type === 'emote') {
        emit('onEmote', msg);
      }
    });
  }
  function connect(options = {}) {
    const next = normalizeRoomCode(options.code);
    if (!next) return false;
    disconnect();
    code = next;
    name = String(options.name || '').trim().slice(0, 12);
    token = adapter.storage.get(TOKEN_PREFIX + code) || '';
    callbacks = options;
    openSocket();
    return true;
  }
  async function createRoom() {
    const attemptEpoch = epoch;
    try {
      const result = await adapter.request({ url: apiBase + '/api/rooms', method: 'POST' });
      if (attemptEpoch !== epoch) return { ok: false, cancelled: true };
      const next = normalizeRoomCode(result.data?.code);
      if (result.status === 200 && result.data?.ok && next) return { ok: true, code: next };
    } catch { /* Offline solo remains available. */ }
    if (attemptEpoch !== epoch) return { ok: false, cancelled: true };
    return { ok: false, error: '好友房暂时不可用，可以先玩单机牌桌。' };
  }
  async function getRoom(value) {
    const room = normalizeRoomCode(value);
    if (!room) return { ok: false, error: '请输入正确的房号。' };
    try {
      const result = await adapter.request({ url: apiBase + '/api/rooms/' + encodeURIComponent(room) });
      if (result.status === 200 && result.data?.ok) return result.data;
    } catch { /* Same public error for absent rooms and offline. */ }
    return { ok: false, error: '未找到房间或联机暂不可用。' };
  }
  const act = (action, payload = {}) => !!snapshot && ACTIONS.has(action) && send({ ...payload, type: 'act', action });
  return {
    createRoom, getRoom, connect, disconnect, refresh, subscribe, send, act,
    code: () => code, isActive: () => !!code, getStatus: () => status,
    getSnapshot: () => snapshot,
  };
}

module.exports = { createOnlineClient };
