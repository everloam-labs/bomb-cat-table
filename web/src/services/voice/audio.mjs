import { defaults, iceConfig } from '../../../../shared/ice.mjs';

export const micConstraints = {
  audio: {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
    channelCount: 1,
    sampleRate: 48000,
  },
};

export function createConfigLoader(host) {
  let cancel = null;
  async function load() {
    if (typeof host.fetch !== 'function') return defaults;
    let limit;
    try {
      const ctrl = new AbortController();
      const timeout = new Promise((resolve) => {
        cancel = () => {
          resolve(defaults);
          ctrl.abort();
        };
        limit = setTimeout(cancel, 800);
      });
      const config = host
        .fetch('/api/rtc-config', { signal: ctrl.signal })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => iceConfig(data?.iceServers));
      return await Promise.race([config, timeout]);
    } catch {
      return defaults;
    } finally {
      clearTimeout(limit);
      cancel = null;
    }
  }
  return {
    load,
    abort() {
      cancel?.();
      cancel = null;
    },
    pending() {
      return !!cancel;
    },
  };
}

export function createMeters(host, onSpeaking) {
  let context = null;
  let timer = null;
  const meters = new Map();

  function unmeter(seat) {
    const entry = meters.get(seat);
    if (!entry) return;
    entry.source.disconnect();
    entry.node.disconnect();
    meters.delete(seat);
  }
  function meter(seat, input) {
    if (!context) return;
    unmeter(seat);
    try {
      const source = context.createMediaStreamSource(input);
      const node = context.createAnalyser();
      node.fftSize = 512;
      source.connect(node);
      meters.set(seat, { source, node, data: new Float32Array(node.fftSize) });
    } catch {
      /* Voice still works without an analyser. */
    }
  }
  function open(seat, input) {
    try {
      context = new (host.AudioContext || host.webkitAudioContext)();
      context.resume?.()?.catch(() => {});
      meter(seat, input);
    } catch {
      /* Optional Web Audio. */
    }
  }
  function resume() {
    if (context?.state === 'suspended') context.resume()?.catch(() => {});
  }
  function syncSampling(active, getPeers, mySeat, isMuted) {
    if (timer != null) host.clearInterval(timer);
    timer = null;
    if (!context || !active) {
      onSpeaking(new Set());
      return;
    }
    timer = host.setInterval(() => {
      const speaking = new Set();
      for (const { seat, muted } of getPeers()) {
        const entry = meters.get(seat);
        if (!entry || muted || (seat === mySeat() && isMuted())) continue;
        entry.node.getFloatTimeDomainData(entry.data);
        let energy = 0;
        for (const v of entry.data) energy += v * v;
        if (energy / entry.data.length > 0.0004) speaking.add(seat);
      }
      onSpeaking(speaking);
    }, 120);
  }
  function close(mySeat) {
    unmeter(mySeat);
    context?.close()?.catch(() => {});
    context = null;
    if (timer != null) host.clearInterval(timer);
    timer = null;
    onSpeaking(new Set());
  }
  return { open, meter, unmeter, resume, syncSampling, close };
}
