import { connect } from './peer.mjs';
import { defaults, iceConfig } from '../../../../shared/ice.mjs';

// Voice uses global seats, independently of the player-relative card table.
export function create({
  send,
  onState = () => {},
  onSpeaking = () => {},
  onNotice = () => {},
  host = globalThis,
}) {
  let mySeat,
    seatRevision,
    stream,
    context,
    timer,
    joining = false,
    muted = false,
    generation = 0,
    peers = [];
  let iceServers = defaults,
    cancelConfig;
  async function loadConfig() {
    if (typeof host.fetch !== 'function') return defaults;
    let limit;
    try {
      const ctrl = new AbortController();
      const timeout = new Promise((resolve) => {
        cancelConfig = () => {
          resolve(defaults);
          ctrl.abort();
        };
        limit = setTimeout(cancelConfig, 800);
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
    }
  }
  const links = new Map(),
    meters = new Map(),
    silenced = new Set();
  const publish = () =>
    onState({ joined: !!stream, joining, muted, peers, silenced: new Set(silenced) });
  const announce = () => send({ type: 'rtc_state', joined: true, muted });
  function unmeter(seat) {
    const meter = meters.get(seat);
    if (meter) {
      meter.source.disconnect();
      meter.node.disconnect();
      meters.delete(seat);
    }
  }
  function meter(seat, input) {
    if (!context) return;
    unmeter(seat);
    try {
      const source = context.createMediaStreamSource(input),
        node = context.createAnalyser();
      node.fftSize = 512;
      source.connect(node);
      meters.set(seat, { source, node, data: new Float32Array(node.fftSize) });
    } catch {
      /* Voice still works without an analyser. */
    }
  }
  function sample() {
    const active = new Set();
    for (const { seat, muted: off } of peers) {
      const m = meters.get(seat);
      if (!m || off || (seat === mySeat && muted)) continue;
      m.node.getFloatTimeDomainData(m.data);
      let energy = 0;
      for (const v of m.data) energy += v * v;
      if (energy / m.data.length > 0.0004) active.add(seat);
    }
    onSpeaking(active);
  }
  function resumePlayback() {
    if (context?.state === 'suspended') context.resume()?.catch(() => {});
    for (const { audio } of links.values()) if (audio?.paused) audio.play()?.catch(() => {});
  }
  function visibility() {
    if (stream && !host.document.hidden) resumePlayback();
    if (timer != null) host.clearInterval(timer);
    timer = null;
    if (context && stream && !host.document.hidden) timer = host.setInterval(sample, 120);
    else onSpeaking(new Set());
  }
  function drop(seat) {
    const link = links.get(seat);
    links.delete(seat);
    const tracks = new Set(link.audio?.srcObject?.getTracks() || []);
    for (const receiver of link.pc.getReceivers?.() || [])
      if (receiver.track) tracks.add(receiver.track);
    clearTimeout(link.retryTimer);
    link.pc.oniceconnectionstatechange =
      link.pc.ontrack =
      link.pc.onicecandidate =
      link.pc.onconnectionstatechange =
        null;
    if (link.audio) {
      link.audio.srcObject = null;
      link.audio.remove();
      link.audio = null;
    }
    for (const track of tracks) track.stop();
    link.pc.close();
    unmeter(seat);
    silenced.delete(seat);
  }
  function sync(list, seat = mySeat, revision = seatRevision) {
    if (mySeat !== seat || seatRevision !== revision) {
      for (const id of links.keys()) drop(id);
      unmeter(mySeat);
      mySeat = seat;
      seatRevision = revision;
      if (stream) meter(mySeat, stream);
    }
    peers = list;
    const wanted = new Map();
    if (stream)
      for (const p of peers) {
        if (Number.isSafeInteger(p.epoch) && p.epoch > 0) wanted.set(p.seat, p.epoch);
      }
    const localEpoch = wanted.get(mySeat);
    wanted.delete(mySeat);
    for (const [id, link] of links) {
      if (link.localEpoch !== localEpoch || link.remoteEpoch !== wanted.get(id)) drop(id);
    }
    if (localEpoch)
      for (const [id, remoteEpoch] of wanted) {
        if (links.has(id)) continue;
        try {
          connect({
            host,
            links,
            stream,
            seat: id,
            mySeat,
            seatRevision,
            localEpoch,
            remoteEpoch,
            iceServers,
            send,
            silenced,
            meter,
            onNotice,
          });
        } catch {
          if (links.has(id)) drop(id);
          onNotice('语音连接失败，不影响正常打牌');
        }
      }
    publish();
  }
  async function join() {
    if (stream || joining) return;
    const ticket = ++generation;
    joining = true;
    publish();
    try {
      if (!host.RTCPeerConnection || !Number.isInteger(mySeat)) throw Error();
      const config = loadConfig();
      const input = await host.navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 48000,
        },
      });
      if (ticket !== generation) {
        input.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = input;
      joining = false;
      for (const track of stream.getAudioTracks()) {
        try {
          track.contentHint = 'speech';
        } catch {
          /* Optional capture hint. */
        }
        track.onended = () => {
          if (stream === input) leave();
        };
      }
      try {
        context = new (host.AudioContext || host.webkitAudioContext)();
        context.resume?.()?.catch(() => {});
        meter(mySeat, input);
      } catch {
        /* Optional Web Audio. */
      }
      visibility();
      publish();
      const servers = await config;
      if (ticket !== generation) return;
      iceServers = servers;
      cancelConfig = null;
      if (announce() === false) throw Error();
      publish();
    } catch {
      if (ticket !== generation) return;
      leave();
      onNotice('无法开启麦克风，不影响正常打牌');
    }
  }
  function reannounce() {
    if (!stream || stream.active === false) return;
    announce();
    for (const link of links.values()) link.restore();
  }
  function toggleMute() {
    if (!stream) return;
    muted = !muted;
    for (const track of stream.getAudioTracks()) track.enabled = !muted;
    if (!cancelConfig) announce();
    publish();
  }
  function setPeerMuted(seat, value) {
    const link = links.get(seat);
    if (!link) return;
    if (value) silenced.add(seat);
    else silenced.delete(seat);
    if (link.audio) link.audio.muted = value;
    publish();
  }
  function leave() {
    generation++;
    cancelConfig?.();
    cancelConfig = null;
    const input = stream;
    stream = null;
    joining = muted = false;
    input?.getTracks().forEach((t) => t.stop());
    for (const seat of links.keys()) drop(seat);
    unmeter(mySeat);
    context?.close()?.catch(() => {});
    context = null;
    visibility();
    peers = peers.filter((p) => p.seat !== mySeat);
    if (input) send({ type: 'rtc_state', joined: false });
    publish();
  }
  host.document?.addEventListener?.('visibilitychange', visibility);
  host.addEventListener?.('pagehide', leave);
  host.document?.addEventListener?.('pointerdown', resumePlayback);
  function signal({ fromSeat, fromEpoch, toEpoch, signal }) {
    const link = links.get(fromSeat);
    if (link && link.remoteEpoch === fromEpoch && link.localEpoch === toEpoch)
      return link.receive(signal);
  }
  return { join, leave, reannounce, toggleMute, setPeerMuted, sync, signal };
}
