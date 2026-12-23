import { create as createCall } from './voice/call.mjs';
import ReconnectingWebSocket from 'reconnecting-websocket';
import { none, notify, patch, read, sticker } from '../app/store';
import { home, receive } from '../game/round';
import {
  inviteCode,
  normalizeCode,
  preference,
  remember,
  roomAddress,
  roomKey,
  sessionItem,
} from '../game/storage';
import type { Inbound, Outbound } from '../game/types';
import { duck } from './audio';
import { model } from './bots';

export const call = createCall({
  send: (msg) =>
    (read().link === 'reconnecting' && msg.type === 'rtc_state' && msg.joined) || read().send(msg),
  onState: (state) => {
    duck(state.joined);
    patch({
      call: state,
      ...(!state.joined && read().tool?.kind === 'voice' && { tool: undefined }),
    });
  },
  onNotice: notify,
  onSpeaking: (seats) => patch({ speaking: seats }),
});

let socket: ReconnectingWebSocket | undefined;
let pending: AbortController | undefined;
let heartbeat: number;
let handshake: number;

export function cancelConnection() {
  pending?.abort();
  pending = undefined;
  clearInterval(heartbeat);
  clearTimeout(handshake);
  const stale = socket;
  socket = undefined;
  stale?.close();
  patch({ link: 'idle', joinError: undefined, send: () => false, waiting: false });
}
export function leaveRoom() {
  call.leave();
  const { send, room } = read();
  send({ type: 'leave' });
  if (room) sessionItem(roomKey(room.code), null);
  cancelConnection();
  home('online');
  roomAddress('');
  if (history.state?.miaoDialog2)
    window.addEventListener(
      'popstate',
      () => {
        if (!read().room) roomAddress('');
      },
      { once: true },
    );
}
export function join(raw: string, nick: string) {
  const code = normalizeCode(raw);
  if (code.length < 4) return notify('请输入正确的房号');
  const name = nick.trim().slice(0, 12);
  remember('nick', name);
  cancelConnection();
  const url = new URL('/ws', location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  url.searchParams.set('room', code);
  const peer = (socket = new ReconnectingWebSocket(url.href, [], {
    maxEnqueuedMessages: 0,
    minReconnectionDelay: 700,
    maxReconnectionDelay: 4000,
    maxRetries: 6,
    connectionTimeout: 10000,
  }));
  let token = sessionItem(roomKey(code)) ?? '';
  let joined = false;
  function offline() {
    cancelConnection();
    call.leave();
    patch({ link: 'offline', joinError: '连接超时，请检查网络后重试。' });
  }
  function send(message: Outbound) {
    if (socket !== peer || !joined || peer.readyState !== WebSocket.OPEN) return false;
    peer.send(JSON.stringify(message));
    return true;
  }
  patch({ mode: 'online', link: read().room ? 'reconnecting' : 'connecting', send });
  peer.onopen = () => {
    if (socket !== peer) return;
    peer.send(JSON.stringify({ type: 'join', name, token, pairChoice: true }));
    handshake = window.setTimeout(() => {
      if (socket === peer && !joined) offline();
    }, 10000);
  };
  peer.onmessage = (event) => {
    if (socket !== peer) return;
    let msg: Inbound;
    try {
      msg = JSON.parse(String(event.data));
    } catch {
      return;
    }
    if (msg?.type === 'error') {
      if (!joined && !read().room) {
        cancelConnection();
        patch({ joinError: msg.message });
        return;
      }
      if (!joined) offline();
      patch({ waiting: false, ...(read().choice.stealSlot !== undefined && { choice: none }) });
      notify(msg.message);
      return;
    }
    if (msg?.type === 'joined' && msg.code === code) {
      token = msg.token;
      sessionItem(roomKey(code), token);
      joined = true;
      clearTimeout(handshake);
      heartbeat = window.setInterval(() => send({ type: 'ping' }), 20000);
      roomAddress(code);
      return;
    }
    if (!joined || !msg) return;
    switch (msg.type) {
      case 'room': {
        if (msg.code !== code) return;
        const retry = read().link === 'reconnecting';
        const prev = read().room;
        receive(msg);
        if (prev?.code === msg.code && prev.phase === msg.phase) {
          if (!prev.isHost && msg.isHost) notify('你已接任房主');
          else if (
            msg.isHost &&
            msg.phase === 'lobby' &&
            msg.maxSeats > prev.maxSeats &&
            msg.roster.length > prev.roster.length
          )
            notify('好友已加入，自动扩至 ' + msg.maxSeats + ' 人');
        }
        call.sync(msg.voicePeers ?? [], msg.mySeat, msg.seatRevision);
        if (retry && read().call.joined) call.reannounce();
        else if (
          !read().call.joined &&
          !read().call.joining &&
          msg.voicePeers?.some((p) => p.seat === msg.mySeat)
        )
          send({ type: 'rtc_state', joined: false });
        break;
      }
      case 'rtc_peers':
        call.sync(msg.peers);
        break;
      case 'rtc_signal':
        call.signal(msg);
        break;
      case 'rtc_reset':
        offline();
        notify('席位已在其他窗口恢复');
        break;
      case 'emote':
        sticker(msg.seat, msg.emoteId);
        break;
    }
  };
  peer.onclose = () => {
    if (socket !== peer) return;
    clearInterval(heartbeat);
    clearTimeout(handshake);
    joined = false;
    if (peer.retryCount >= 6) return offline();
    patch({
      link: 'reconnecting',
      waiting: false,
      ...(read().choice.stealSlot !== undefined && { choice: none }),
    });
  };
}
export async function createRoom(nick: string) {
  cancelConnection();
  const ctrl = (pending = new AbortController());
  patch({ link: 'connecting' });
  try {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(8000)]),
    });
    const data = await res.json();
    if (ctrl.signal.aborted) return;
    if (!res.ok || !data?.ok || !data.code) throw Error();
    join(data.code, nick);
  } catch {
    if (ctrl.signal.aborted) return;
    cancelConnection();
    notify('好友房暂时不可用，可以先玩单机牌桌。');
  }
}
export function startRoom() {
  const { room, send } = read();
  if (room?.isHost) send({ type: 'start', aiModel: room.fillBots ? model() : null });
}
export function reconnect() {
  const code = read().room?.code ?? inviteCode;
  if (code) join(code, preference('nick', ''));
}
export function resumeInvite() {
  if (inviteCode && sessionItem(roomKey(inviteCode))) reconnect();
}
export async function invite() {
  const code = read().room?.code;
  if (!code) return;
  const link = `${location.origin}${location.pathname}?room=${code}`;
  try {
    await navigator.clipboard.writeText(`${link} （可直接粘贴）`);
    notify('邀请链接已复制');
  } catch {
    notify('房号 ' + code + ' · 可直接发给好友');
  }
}
