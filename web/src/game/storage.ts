import { sessions, sizes } from './core';
export function preference<T>(key: string, fallback: T): T {
  try {
    const value = JSON.parse(localStorage.getItem('miaoyu.3.' + key) ?? 'null');
    return typeof value === typeof fallback ? value : fallback;
  } catch {
    return fallback;
  }
}
export function remember(key: string, value: unknown) {
  try {
    localStorage.setItem('miaoyu.3.' + key, JSON.stringify(value));
  } catch {
    /* optional */
  }
}
export function sessionItem(key: string, value?: string | null) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else if (value !== undefined) sessionStorage.setItem(key, value);
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
export const memoryKey = 'miaoyu.game.v2:' + location.pathname;
export const vault = sessions.vault(() => sessionStorage, memoryKey);
export const speeds = [0.5, 1, 2, 4];
const seats = preference('seats', 4);
const speed = preference('speedChoiceR11', 1);
export const preferences = {
  seats: sizes.includes(seats) ? seats : 4,
  speed: speeds.includes(speed) ? speed : 1,
  nick: preference('nick', ''),
  sound: preference('sound', true),
};
export function wantsBrain(enabled?: boolean) {
  try {
    if (enabled !== undefined) localStorage.setItem('miao.aiMode', enabled ? 'ai' : 'rules');
    return localStorage.getItem('miao.aiMode') !== 'rules';
  } catch {
    return enabled ?? true;
  }
}
export const normalizeCode = (raw: string) =>
  raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
export function codeFromInvite(text: string) {
  const link = text.match(/https?:\/\/[^\s（]+/i)?.[0];
  if (!link) return;
  try {
    const code = new URL(link).searchParams.get('room') ?? '';
    return /^[a-z0-9]{4,6}$/i.test(code) ? code.toUpperCase() : '';
  } catch {
    return '';
  }
}
export const inviteCode = normalizeCode(new URLSearchParams(location.search).get('room') ?? '');
export const roomKey = (code: string) => 'bombcat.room.token:' + code;
export function roomAddress(code: string) {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  try {
    window.history.replaceState(window.history.state, '', url);
  } catch {
    /* embedded client */
  }
}
