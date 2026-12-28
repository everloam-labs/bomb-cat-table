import { connect } from './peer.mjs';
import { createConfigLoader, createMeters, micConstraints } from './audio.mjs';
import { defaults } from '../../../../shared/ice.mjs';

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
    joining = false,
    muted = false,
    recoveringMic = false,
    generation = 0,
    peers = [];
  let iceServers = defaults;
  const loader = createConfigLoader(host);
  const meters = createMeters(host, onSpeaking);
  const links = new Map(),
    silenced = new Set();
  const publish = () =>
    onState({ joined: !!stream, joining, muted, peers, silenced: new Set(silenced) });
  const announce = () => send({ type: 'rtc_state', joined: true, muted });
  const micAlive = () => !!stream?.getAudioTracks().some((t) => t.readyState !== 'ended');

  function attachTracks(input) {
    for (const track of input.getAudioTracks()) {
      track.enabled = !muted;
      try {
        track.contentHint = 'speech';
      } catch {
        /* Optional capture hint. */
      }
      // Mobile/WeChat interrupts audio sessions on notifications; keep the call
      // alive and auto-reacquire the mic on foreground return or next press.
      track.onended = () => {
        if (stream !== input) return;
        muted = true;
        if (!loader.pending()) announce();
        publish();
      };
    }
  }
  async function ensureMic() {
    if (!stream || recoveringMic || micAlive()) return;
    const ticket = generation;
    recoveringMic = true;
    try {
      const fresh = await host.navigator.mediaDevices.getUserMedia(micConstraints);
      if (ticket !== generation || !stream) {
        fresh.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.getTracks().forEach((t) => t.stop());
      stream = fresh;
      attachTracks(fresh);
      const track = fresh.getAudioTracks()[0];
      for (const link of links.values()) link.replaceTrack(track);
      meters.meter(mySeat, fresh);
      publish();
    } catch {
      /* User can retry via press-to-talk or reconnect. */
    } finally {
      recoveringMic = false;
    }
  }
  function resumePlayback() {
    meters.resume();
    for (const { audio } of links.values()) if (audio?.paused) audio.play()?.catch(() => {});
  }
  function recoverLinks(force = false) {
    for (const link of links.values()) link.recover(force);
  }
  function visibility() {
    const visible = !!stream && !host.document.hidden;
    if (visible) {
      resumePlayback();
      recoverLinks(false);
      if (!muted) void ensureMic();
    }
    meters.syncSampling(
      visible,
      () => peers,
      () => mySeat,
      () => muted,
    );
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
    meters.unmeter(seat);
    silenced.delete(seat);
  }
  function sync(list, seat = mySeat, revision = seatRevision) {
    if (mySeat !== seat || seatRevision !== revision) {
      for (const id of links.keys()) drop(id);
      meters.unmeter(mySeat);
      mySeat = seat;
      seatRevision = revision;
      if (stream) meters.meter(mySeat, stream);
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
            meter: meters.meter,
            onNotice,
          });
        } catch {
          if (links.has(id)) drop(id);
          onNotice('语音连接失败，不影响正常打牌');
        }
      }
    publish();
  }
  async function join({ startMuted = false } = {}) {
    if (stream || joining) return;
    const ticket = ++generation;
    joining = true;
    publish();
    try {
      if (!host.RTCPeerConnection || !Number.isInteger(mySeat)) throw Error();
      const config = loader.load();
      const input = await host.navigator.mediaDevices.getUserMedia(micConstraints);
      if (ticket !== generation) {
        input.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = input;
      joining = false;
      muted = startMuted;
      attachTracks(input);
      meters.open(mySeat, input);
      visibility();
      publish();
      const servers = await config;
      if (ticket !== generation) return;
      iceServers = servers;
      if (announce() === false) throw Error();
      publish();
    } catch {
      if (ticket !== generation) return;
      leave();
      onNotice('无法开启麦克风，不影响正常打牌');
    }
  }
  function reannounce() {
    if (!stream) return;
    announce();
    void ensureMic();
    for (const link of links.values()) link.restore();
  }
  function setMuted(value) {
    if (!stream) return;
    const next = !!value;
    if (!next) {
      resumePlayback();
      recoverLinks(false);
      if (!micAlive()) void ensureMic();
    }
    if (muted === next) return;
    muted = next;
    for (const track of stream.getAudioTracks()) track.enabled = !muted;
    if (!loader.pending()) announce();
    publish();
  }
  function toggleMute() {
    setMuted(!muted);
  }
  function reconnect() {
    if (!stream) return;
    resumePlayback();
    void ensureMic();
    if (!loader.pending()) announce();
    recoverLinks(true);
    onNotice('正在重连语音…');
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
    loader.abort();
    const input = stream;
    stream = null;
    joining = muted = recoveringMic = false;
    input?.getTracks().forEach((t) => t.stop());
    for (const seat of links.keys()) drop(seat);
    meters.close(mySeat);
    peers = peers.filter((p) => p.seat !== mySeat);
    if (input) send({ type: 'rtc_state', joined: false });
    publish();
  }
  function online() {
    if (!stream) return;
    resumePlayback();
    if (!muted) void ensureMic();
    recoverLinks(false);
  }
  host.document?.addEventListener?.('visibilitychange', visibility);
  host.addEventListener?.('online', online);
  host.addEventListener?.('pagehide', leave);
  host.document?.addEventListener?.('pointerdown', resumePlayback);
  function signal({ fromSeat, fromEpoch, toEpoch, signal }) {
    const link = links.get(fromSeat);
    if (link && link.remoteEpoch === fromEpoch && link.localEpoch === toEpoch)
      return link.receive(signal);
  }
  return { join, leave, reannounce, reconnect, setMuted, toggleMute, setPeerMuted, sync, signal };
}
