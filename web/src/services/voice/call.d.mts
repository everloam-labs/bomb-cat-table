import type { VoiceState } from '../../app/store';
import type { Inbound, Outbound, Peer } from '../../game/types';
interface Call {
  join(options?: { startMuted?: boolean }): Promise<void>;
  leave(): void;
  setMuted(muted: boolean): void;
  toggleMute(): void;
  reconnect(): void;
  setPeerMuted(seat: number, muted: boolean): void;
  reannounce(): void;
  sync(list: Peer[], seat?: number, revision?: number): void;
  signal(data: Inbound): void;
}
interface Options {
  send: (msg: Outbound) => boolean;
  onState: (s: VoiceState) => void;
  onSpeaking: (seats: Set<number>) => void;
  onNotice: (msg: string) => void;
}

export function create(options: Options): Call;
