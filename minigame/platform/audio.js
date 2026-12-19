'use strict';

const PRIORITY = Object.freeze({
  boom: 1, win: 1, nope: 1, defuse: 1, attack: 2, alter: 2,
  insert: 2, skip: 3, peek: 3, steal: 3,
});
const MUTE_KEY = 'miao.voice';
const VOLUME_KEY = 'miao.voiceVol';

function createAudio(adapter, { now = Date.now, rng = Math.random, base = 'assets/sfx/' } = {}) {
  let enabled = adapter.storage.get(MUTE_KEY) !== 'off';
  const savedVolume = adapter.storage.get(VOLUME_KEY);
  let volume = savedVolume === undefined || !Number.isFinite(+savedVolume) ? .85 : Math.max(0, Math.min(1, +savedVolume));
  let active = null, insertAfterDefuse = false, previousBoom = 0;
  const played = new Map();
  function dispose(entry) {
    if (!entry?.audio) return;
    try { entry.audio.offEnded?.(entry.done); } catch {}
    try { entry.audio.offError?.(entry.done); } catch {}
    try { entry.audio.stop(); } catch {}
    try { entry.audio.destroy(); } catch {}
    entry.audio = null;
  }
  function stop() {
    const old = active;
    active = null;
    insertAfterDefuse = false;
    dispose(old);
  }
  function silence() { stop(); played.clear(); }
  function setVolume(value) {
    if (!Number.isFinite(value)) return;
    volume = Math.max(0, Math.min(1, value));
    adapter.storage.set(VOLUME_KEY, String(volume));
    if (active?.audio) {
      try { active.audio.volume = volume; } catch { /* Native volume unavailable. */ }
    }
  }
  function toggle() {
    enabled = !enabled;
    if (!enabled) stop();
    adapter.storage.set(MUTE_KEY, enabled ? 'on' : 'off');
    return enabled;
  }

  function play(kind, speed = 1, count = 1) {
    const tier = PRIORITY[kind];
    if (!enabled || !tier || tier === 3 && speed >= 2) return false;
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
      previousBoom = previousBoom ? (previousBoom + Math.floor(rng() * 2)) % 3 + 1 : Math.floor(rng() * 3) + 1;
      stem += '-' + previousBoom;
    }
    const interrupted = active !== null;
    stop();
    const entry = { kind, audio: null, done: null };
    active = entry;
    entry.done = () => {
      if (active !== entry) return;
      const next = insertAfterDefuse;
      stop();
      if (next) play('insert');
    };
    function start() {
      if (active !== entry || !enabled) return false;
      try {
        const audio = entry.audio = adapter.createAudioContext();
        if (!audio) { entry.done(); return false; }
        audio.autoplay = false;
        audio.volume = volume;
        audio.onEnded?.(entry.done);
        audio.onError?.(entry.done);
        audio.src = base + 'v-' + stem + '.mp3';
        audio.play();
        return true;
      } catch { entry.done(); return false; }
    }
    // Dispose the interrupted source before replacing it. A stale native
    // callback belongs to the disposed entry, never the new single channel.
    if (interrupted) { Promise.resolve().then(start); return true; }
    return start();
  }

  return {
    play, stop, silence, toggle, setVolume,
    unlock: () => enabled,
    get enabled() { return enabled; },
    get volume() { return volume; },
  };
}

module.exports = { createAudio };
