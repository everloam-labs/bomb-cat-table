'use strict';

const PRIORITY = Object.freeze({
  boom: 1, win: 1, nope: 1, defuse: 1, attack: 2, alter: 2,
  insert: 2, skip: 3, peek: 3, steal: 3,
});
const FOLEY_ALIAS = Object.freeze({
  tap: 'tap', lift: 'lift', snap: 'snap', deal: 'deal', shuffle: 'shuffle',
  catomic: 'shuffle', swap_tb: 'shuffle', swap_hand: 'shuffle', draw: 'draw', insert: 'draw',
  steal: 'draw', gift: 'draw', reclaim: 'draw', play: 'play', throw: 'play', nope: 'nope',
  defuse: 'defuse', out: 'boom', boom: 'boom', attack: 'attack',
  target: 'attack', peek: 'peek', arranged: 'peek', win: 'win', skip: 'tap', reverse: 'tap',
});

const KEYS = Object.freeze({
  voice: ['miao.voice', 'miao.voiceVol', 0.85],
  sound: ['miao.sound', 'miao.soundVol', 1],
  bgm: ['miao.bgm', 'miao.bgmVol', 0.45],
});

function createAudio(adapter, { now = Date.now, rng = Math.random, base = 'assets/sfx/', manifest = null } = {}) {
  try { adapter.setInnerAudioOption?.({ obeyMuteSwitch: false, mixWithOther: true }); } catch {}
  let assetsManifest = manifest;
  if (!assetsManifest) {
    try { assetsManifest = require('../assets/manifest.js'); } catch { assetsManifest = {}; }
  }
  const readTrack = (name) => {
    const [mKey, vKey, defVol] = KEYS[name];
    const on = adapter.storage.get(mKey) !== 'off';
    const raw = adapter.storage.get(vKey);
    const vol = raw === undefined || !Number.isFinite(+raw) ? defVol : Math.max(0, Math.min(1, +raw));
    return { enabled: on, volume: vol };
  };
  const muteKey = 'miao.audio.muted';
  let muted = adapter.storage.get(muteKey) === 'on';
  function setMuted(value) {
    muted = !!value;
    adapter.storage.set(muteKey, muted ? 'on' : 'off');
    if (muted) { stopVoice(); stopFoley(); }
    syncBgm();
  }
  const tracks = { voice: readTrack('voice'), sound: readTrack('sound'), bgm: readTrack('bgm') };

  // --- Voice channel (14 emotion clips, priority + cooldown) ---
  let active = null, insertAfterDefuse = false, previousBoom = 0;
  const played = new Map();

  // --- Foley channel (low-latency polyphonic short cues) ---
  const foleyActive = new Set();
  const foleyPlayed = new Map();

  // --- BGM channel (8-bar night-market loop) ---
  let bgmCtx = null, bgmUnlocked = false, bgmPaused = false, bgmPlaying = false;

  function dispose(entry) {
    if (!entry?.audio) return;
    try { entry.audio.offEnded?.(entry.done); } catch {}
    try { entry.audio.offError?.(entry.done); } catch {}
    try { entry.audio.stop(); } catch {}
    try { entry.audio.destroy(); } catch {}
    entry.audio = null;
  }

  function stopVoice() {
    const old = active;
    active = null;
    insertAfterDefuse = false;
    dispose(old);
  }

  function stopFoley() {
    for (const entry of [...foleyActive]) dispose(entry);
    foleyActive.clear();
  }

  function bgmSrc() {
    const entry = assetsManifest?.bgm;
    return (typeof entry === 'string' ? entry : entry?.path) || (base + 'bgm.mp3');
  }

  function foleySrc(key) {
    const entry = assetsManifest?.foley?.[key];
    if (entry) return typeof entry === 'string' ? entry : entry.path;
    return base + 'f-' + key + '.mp3';
  }

  function syncBgm() {
    const audible = !muted && bgmUnlocked && tracks.bgm.enabled && tracks.bgm.volume > 0 && !bgmPaused;
    if (!audible) {
      if (bgmCtx && bgmPlaying) {
        try { bgmCtx.pause?.(); } catch { try { bgmCtx.stop?.(); } catch {} }
        bgmPlaying = false;
      }
      return false;
    }
    if (!bgmCtx) {
      const ctx = adapter.createAudioContext?.() ?? adapter.createInnerAudioContext?.();
      if (!ctx) return false;
      bgmCtx = ctx;
      try {
        ctx.loop = true;
        ctx.src = bgmSrc();
        ctx.volume = tracks.bgm.volume;
      } catch {}
    } else {
      try { bgmCtx.volume = tracks.bgm.volume; } catch {}
    }
    if (!bgmPlaying) {
      try { bgmCtx.play(); bgmPlaying = true; } catch { bgmPlaying = false; }
    }
    return bgmPlaying;
  }

  function unlock() {
    if (!bgmUnlocked) {
      try { adapter.setInnerAudioOption?.({ obeyMuteSwitch: false, mixWithOther: true }); } catch {}
    }
    bgmUnlocked = true;
    return syncBgm();
  }

  function startBgm() { return unlock(); }
  function pauseBgm() { bgmPaused = true; syncBgm(); }
  function resumeBgm() { bgmPaused = false; syncBgm(); }

  function pauseAll() {
    stopVoice();
    stopFoley();
    pauseBgm();
  }

  function resumeAll() {
    resumeBgm();
  }

  function stop() { stopVoice(); }

  function silence() {
    stopVoice();
    stopFoley();
    played.clear();
    foleyPlayed.clear();
  }

  function setTrackVolume(track, value) {
    if (!tracks[track] || !Number.isFinite(value)) return;
    const v = Math.max(0, Math.min(1, value));
    tracks[track].volume = v;
    adapter.storage.set(KEYS[track][1], String(v));
    if (track === 'sound') {
      for (const entry of foleyActive) {
        try { entry.audio.volume = v; } catch {}
      }
    } else if (track === 'voice' && active?.audio) {
      try { active.audio.volume = v; } catch {}
    } else if (track === 'bgm') {
      syncBgm();
    }
  }

  function toggleTrack(track) {
    if (!tracks[track]) return false;
    tracks[track].enabled = !tracks[track].enabled;
    adapter.storage.set(KEYS[track][0], tracks[track].enabled ? 'on' : 'off');
    if (track === 'voice' && !tracks.voice.enabled) stopVoice();
    if (track === 'sound' && !tracks.sound.enabled) stopFoley();
    if (track === 'bgm') syncBgm();
    return tracks[track].enabled;
  }

  // Backward-compatible shortcuts for voice track
  function setVolume(value) { setTrackVolume('voice', value); }
  function toggle() { return toggleTrack('voice'); }

  function playSfx(kind) {
    if (muted || !tracks.sound.enabled || tracks.sound.volume <= 0) return false;
    const stem = FOLEY_ALIAS[kind];
    if (!stem) return false;
    const time = now();
    const minGap = stem === 'tap' ? 45 : 70;
    if (time - (foleyPlayed.get(stem) ?? -Infinity) < minGap) return false;
    foleyPlayed.set(stem, time);
    if (foleyActive.size >= 6) {
      const oldest = foleyActive.values().next().value;
      foleyActive.delete(oldest);
      dispose(oldest);
    }
    const audio = adapter.createAudioContext?.() ?? adapter.createInnerAudioContext?.();
    if (!audio) return false;
    const entry = { audio, done: null };
    entry.done = () => { foleyActive.delete(entry); dispose(entry); };
    foleyActive.add(entry);
    try {
      audio.volume = tracks.sound.volume;
      audio.src = foleySrc(stem);
      audio.onEnded?.(entry.done);
      audio.onError?.(entry.done);
      audio.play();
      return true;
    } catch {
      entry.done();
      return false;
    }
  }

  function play(kind, speed = 1, count = 1) {
    const tier = PRIORITY[kind];
    if (muted || !tracks.voice.enabled || !tier || (tier === 3 && speed >= 2)) return false;
    if (kind === 'insert' && active?.kind === 'defuse') {
      insertAfterDefuse = true;
      return true;
    }
    if (tier > 1 && PRIORITY[active?.kind] <= 2) return false;
    let stem = kind === 'defuse' ? 'defuse-1' : kind === 'insert' ? 'defuse-2' : kind;
    if (kind === 'nope') stem += '-' + Math.min(3, Math.max(1, Math.trunc(count) || 1));
    const time = now();
    if (time - (played.get(stem) ?? -Infinity) < 320) return false;
    played.set(stem, time);
    if (kind === 'boom') {
      const choices = [1, 2, 3].filter(index => index !== previousBoom);
      previousBoom = choices[Math.min(choices.length - 1, Math.floor(rng() * choices.length))];
      stem = 'boom-' + previousBoom;
    }
    const audio = adapter.createAudioContext?.() ?? adapter.createInnerAudioContext?.();
    if (!audio) return false;
    stopVoice();
    const entry = { kind, audio, done: null };
    entry.done = () => {
      if (active !== entry) return;
      const chain = insertAfterDefuse;
      stopVoice();
      if (chain) play('insert', speed, 1);
    };
    active = entry;
    try {
      audio.volume = tracks.voice.volume;
      audio.src = base + 'v-' + stem + '.mp3';
      audio.onEnded?.(entry.done);
      audio.onError?.(entry.done);
      audio.play();
      return true;
    } catch {
      stopVoice();
      return false;
    }
  }

  function getAudioState() {
    return {
      sound: { ...tracks.sound },
      voice: { ...tracks.voice },
      bgm: { ...tracks.bgm },
      bgmPlaying,
    };
  }

  return {
    setMuted, get muted() { return muted; },
    play, playSfx, unlock, startBgm, pauseBgm, resumeBgm, pauseAll, resumeAll,
    stop, silence, toggle, setVolume, toggleTrack, setTrackVolume, getAudioState,
    get enabled() { return tracks.voice.enabled; },
    get volume() { return tracks.voice.volume; },
    get bgmEnabled() { return tracks.bgm.enabled; },
    get soundEnabled() { return tracks.sound.enabled; },
  };
}

module.exports = { createAudio, PRIORITY, FOLEY_ALIAS };
