import { create } from 'zustand';
import { flightTime } from '../game/presentation';
import { preferences, remember } from '../game/storage';
import type { State } from '../game/types';

interface Volume {
  volume: number;
  setVolume(v: number): void;
}
interface Track extends Volume {
  enabled: boolean;
  unlock(): void;
  toggle(): void;
}
const lib = window as typeof window & {
  MiaoVoice: {
    create(): Track & { play(kind: string, speed: number, count: number): void; silence(): void };
  };
  MiaoFoley: {
    create(options: { host: Window; enabled: () => boolean }): Volume & {
      unlock(): void;
      play(kind: string, speed: number, timing?: { releaseMs: number; contactMs: number }): void;
      silence(): void;
      pause(): void;
      resume(): void;
    };
  };
  MiaoBgm: { create(options: object): Track & { pause(): void; resume(): void } };
};
let sound = preferences.sound;
const foley = lib.MiaoFoley.create({ host: window, enabled: () => sound && !document.hidden });
const voice = lib.MiaoVoice.create();

// The score starts on its own context. Reuse its clock across suspends and resumes.
let musicClock: AudioContext | undefined;
function MusicContext() {
  musicClock = new window.AudioContext();
  musicClock.addEventListener('statechange', syncMusic);
  return musicClock;
}

// Duck the soundtrack while on a call without overwriting a saved preference.
let ducked = false;
const bgm = lib.MiaoBgm.create({
  document,
  AudioContext: window.AudioContext && MusicContext,
  localStorage: {
    getItem: (k: string) => localStorage.getItem(k),
    setItem: (k: string, v: string) => {
      if (!ducked || k !== 'miao.bgmVol') localStorage.setItem(k, v);
    },
  },
});
let volume = bgm.volume;
const musicState = () => ({
  enabled: bgm.enabled,
  volume,
  clock: bgm.enabled && volume > 0 && musicClock?.state === 'running' ? musicClock : null,
});
const snapshot = () => ({
  sound: { enabled: sound, volume: foley.volume },
  voice: { enabled: voice.enabled, volume: voice.volume },
  bgm: musicState(),
});
export const useAudio = create(snapshot);
export type TrackId = keyof ReturnType<typeof snapshot>;
function syncMusic() {
  useAudio.setState({ bgm: musicState() });
}
export function unlock() {
  foley.unlock();
  voice.unlock();
  bgm.unlock();
  syncMusic();
}
export function duck(value: boolean) {
  if (value === ducked) return;
  ducked = value;
  bgm.setVolume(volume * (value ? 0.5 : 1));
}
export function setVolume(track: TrackId, v: number) {
  if (track === 'bgm') {
    volume = v;
    if (ducked) localStorageSafe(v);
    bgm.setVolume(ducked ? v * 0.5 : v);
  } else (track === 'sound' ? foley : voice).setVolume(v);
  useAudio.setState(snapshot());
}
function localStorageSafe(v: number) {
  try {
    localStorage.setItem('miao.bgmVol', String(v));
  } catch {
    /* storage optional */
  }
}
export function toggleTrack(track: TrackId) {
  if (track === 'sound') {
    sound = !sound;
    remember('sound', sound);
    if (sound) foley.play('tap', 1);
    else foley.silence();
  } else (track === 'voice' ? voice : bgm).toggle();
  useAudio.setState(snapshot());
}
export function pauseAudio(hide: boolean) {
  if (hide) {
    voice.silence();
    foley.pause();
    bgm.pause();
  } else {
    foley.resume();
    bgm.resume();
  }
}
export const cue = (kind: string, speed = 1) => foley.play(kind, speed);
const voices: Record<string, string> = {
  out: 'boom',
  nope: 'nope',
  attack: 'attack',
  arranged: 'alter',
  insert: 'insert',
  peek: 'peek',
  reverse: 'skip',
  defuse: 'defuse',
  gift: 'steal',
  steal: 'steal',
};
export function announce(s: State, speed: number) {
  if (document.hidden) return;
  const mode = s.event.mode;
  const kind =
    s.winner === 0
      ? 'win'
      : (voices[mode] ?? (mode === 'note' && s.face?.faces[0] === 'skip' ? 'skip' : null));
  // Both a button and an upward drag end at the same physical contact.
  if (mode === 'play' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    foley.play('throw', speed, { releaseMs: 0, contactMs: flightTime(speed).duration });
  } else cue(s.winner === 0 ? 'win' : mode, speed);
  if (kind) voice.play(kind, speed, s.pending?.chain?.length || 1);
}
