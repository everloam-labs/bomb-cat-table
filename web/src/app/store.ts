import { create } from 'zustand';
import type { Room, Session, View, Speech, Outbound, Peer } from '../game/types';
import { inviteCode, preferences, wantsBrain } from '../game/storage';

export type Sheet =
  | 'menu'
  | 'rules'
  | 'codex'
  | 'detail'
  | 'history'
  | 'seats'
  | 'hand'
  | 'wanted'
  | 'memory'
  | 'placement'
  | 'order'
  | 'reclaim'
  | 'reaction'
  | 'finish'
  | 'out'
  | 'trace'
  | 'leave'
  | 'takeover';
export type Panel = { kind: Sheet; card?: string; value?: number; order?: number[] };
export type Link = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'offline';
export interface VoiceState {
  joined: boolean;
  joining: boolean;
  muted: boolean;
  peers: Peer[];
  silenced: Set<number>;
}
export interface Selection {
  ids: number[];
  five: boolean;
  targeting: boolean;
  aim?: number;
  wanted?: string;
}
export const none: Selection = { ids: [], five: false, targeting: false };
interface Game {
  mode: 'solo' | 'online';
  seats: number;
  speed: number;
  ai: boolean;
  available: boolean;
  link: Link;
  room: Room | null;
  send: (msg: Outbound) => boolean;
  waiting: boolean;
  call: VoiceState;
  speaking: Set<number>;
  table: View | null;
  solo: Session | null;
  round: number;
  dealing: boolean;
  dealt: number;
  incoming?: number;
  paused: boolean;
  panels: Panel[];
  choice: Selection;
  inspector?: string;
  speech?: Speech;
  stickers: Record<number, string>;
  toast: string;
}
export const useGame = create<Game>(() => ({
  mode: inviteCode ? 'online' : 'solo',
  seats: preferences.seats,
  speed: preferences.speed,
  ai: wantsBrain(),
  available: false,
  link: 'idle',
  room: null,
  send: () => false,
  waiting: false,
  call: { joined: false, joining: false, muted: false, peers: [], silenced: new Set() },
  speaking: new Set(),
  table: null,
  solo: null,
  round: 0,
  dealing: false,
  dealt: 0,
  paused: document.hidden,
  panels: [],
  choice: none,
  stickers: {},
  toast: '',
}));
export const read = useGame.getState;
export const patch = useGame.setState;

export function useTable() {
  const table = useGame((state) => state.table);
  if (!table) throw new Error('Table is not mounted');
  return table;
}
export function open(kind: Sheet, extras: Omit<Panel, 'kind'> = {}) {
  patch(({ panels }) => ({ panels: [...panels, { kind, ...extras }], incoming: undefined }));
}
export function updatePanel(extras: Omit<Panel, 'kind'>) {
  patch(({ panels }) => ({
    panels: panels.map((panel, index) =>
      index === panels.length - 1 ? { ...panel, ...extras } : panel,
    ),
  }));
}
export function back() {
  patch(({ panels }) => ({ panels: panels.slice(0, -1) }));
}
export function dismiss() {
  patch({ panels: [] });
}
let toastTimer: number;
export function notify(toast: string) {
  clearTimeout(toastTimer);
  patch({ toast });
  toastTimer = window.setTimeout(() => patch({ toast: '' }), 2300);
}
const timeouts = new Map<number, number>();
export function sticker(seat: number, emoteId: string) {
  clearTimeout(timeouts.get(seat));
  patch(({ stickers }) => ({ stickers: { ...stickers, [seat]: emoteId } }));
  timeouts.set(
    seat,
    window.setTimeout(() => {
      const stickers = { ...read().stickers };
      delete stickers[seat];
      patch({ stickers });
      timeouts.delete(seat);
    }, 2200),
  );
}
