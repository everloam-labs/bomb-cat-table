export interface Card {
  type: string;
  id: number;
}
export interface Player {
  name: string;
  displayName?: string;
  avatar?: number;
  alive: boolean;
  h: Card[];
  publicHand?: string[];
  known: Card[];
  connected?: boolean;
  kind?: string;
  takeover?: boolean;
  left?: boolean;
  defusedCount?: number;
  nopeCount?: number;
}
export type Phase =
  'turn' | 'reaction' | 'steal' | 'favor' | 'alter' | 'defuse' | 'reclaim' | 'end';
export interface PlayEvent {
  who: number;
  turn: number;
  mode: string;
  faces: string[];
  text: string;
  num: number;
  privateType?: string;
  face?: string;
}
export interface Speech {
  seat: number;
  text?: string;
  thinking?: boolean;
  until?: number;
  id?: number;
}
export interface Trace {
  seatName: string;
  personaTitle: string;
  phase: string;
  decision: string;
  quip?: string;
  ms: number;
}
interface StealPreview {
  slot: number | null;
  selectedId?: number;
  ownerIds?: number[];
}
export interface State {
  n: number;
  serial: number;
  phase: Phase;
  actor: number;
  turn: number;
  due: number;
  attacked?: boolean;
  dir: number;
  p: Player[];
  deck: (Card | null)[];
  discard: Card[];
  openingHand: number;
  legacyDeck?: boolean;
  fiveEnabled: boolean;
  face: PlayEvent | null;
  event: PlayEvent;
  log: PlayEvent[];
  dead: number[];
  winner: number | null;
  stamps: string[];
  pending:
    | null
    | (Partial<StealPreview> & {
        source: number;
        target: number | null;
        top?: Card[];
        title?: string;
        key?: string;
        negated?: boolean;
        order?: number[];
        chain?: number[];
        wanted?: string;
      });
  roundId?: number;
  reactionId?: number;
  reactionEndsAt?: number;
  serverNow?: number;
  speech?: Speech;
  aiTrace?: Trace[];
}
export interface View {
  s: State;
  humanAction(): boolean;
  responder(): number | undefined;
  alive(): number;
  targets(key: string): number[];
  reclaimOptions(): Card[];
  next(i: number): number;
}
export interface Session extends View {
  personas: string[];
  snapshot(): string;
  advanceBots(choosePair?: true): boolean;
  stealPreview(): StealPreview | null;
  selectSteal(slot: number): boolean;
  steal(slot: number): boolean;
  aiChoice(index: number): boolean;
  draw(): boolean;
  react(seat: number, stop: boolean): boolean;
  gift(id: number): boolean;
  insert(at: number): boolean;
  alter(ids: number[]): boolean;
  reclaim(id: number): boolean;
  play(ids: number[], target?: number, wanted?: string): boolean;
}
export type Move =
  | { action: 'draw' }
  | { action: 'play'; ids: number[]; target?: number; wanted?: string }
  | { action: 'react'; stop: boolean }
  | { action: 'give'; cardId: number }
  | { action: 'steal'; slot: number; serial: number; roundId?: number }
  | { action: 'hide'; at: number }
  | { action: 'reorder'; order: number[] }
  | { action: 'reclaim'; discardId: number };
export interface Seat {
  seat: number;
  name: string;
  kind: string;
  connected: boolean;
  avatar: number;
  isHost: boolean;
  isMe: boolean;
  takeover: boolean;
}
export interface Peer {
  seat: number;
  muted: boolean;
  epoch: number;
}
export interface Room {
  type: 'room';
  code: string;
  mySeat: number;
  isHost: boolean;
  phase: 'lobby' | 'play';
  roster: Seat[];
  maxSeats: number;
  fillBots: boolean;
  state: State | null;
  seatRevision: number;
  voicePeers: Peer[];
}
export type Outbound =
  | { type: 'act'; action: 'revealHand'; roundId: number; mode: 'duel' | 'winner' }
  | { type: 'act'; action: 'selectSteal'; slot: number; serial: number; roundId: number }
  | { type: 'start'; aiModel?: string | null }
  | { type: 'brain'; model: string | null }
  | { type: 'configure'; maxSeats?: number; fillBots?: boolean }
  | { type: 'toggleTakeover'; seat: number }
  | { type: 'emote'; emoteId: string }
  | { type: 'backToLobby' | 'leave' | 'ping' }
  | { type: 'rtc_state'; joined: boolean; muted?: boolean }
  | { type: 'rtc_signal'; signal: unknown }
  | ({ type: 'act'; reactionId?: number } & Move);
export type Inbound =
  | Room
  | { type: 'joined'; code: string; token: string }
  | { type: 'emote'; seat: number; emoteId: string }
  | { type: 'error'; message: string }
  | { type: 'rtc_peers'; peers: Peer[] }
  | { type: 'rtc_reset' }
  | { type: 'rtc_signal'; fromSeat: number; signal: unknown };
