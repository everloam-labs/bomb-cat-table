import { tuneOpus, tuneSender } from './opus.mjs';
import { defaults } from '../../../../shared/ice.mjs';

// A connection belongs to a specific pair of voice epochs. Each peer can
// retry independently without changing the room membership or microphone.
export function connect({
  host,
  links,
  stream,
  seat,
  mySeat,
  seatRevision,
  localEpoch,
  remoteEpoch,
  iceServers,
  send,
  silenced,
  meter,
  onNotice,
}) {
  let pc;
  try {
    pc = new host.RTCPeerConnection({
      iceServers,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
      iceCandidatePoolSize: 2,
    });
  } catch {
    pc = new host.RTCPeerConnection({ iceServers: defaults });
  }
  const link = { pc, localEpoch, remoteEpoch, pendingCandidates: [], queue: Promise.resolve() };
  links.set(seat, link);
  const current = () => links.get(seat) === link;
  const relay = (signal) =>
    current() &&
    send({
      type: 'rtc_signal',
      toSeat: seat,
      seatRevision,
      fromEpoch: localEpoch,
      toEpoch: remoteEpoch,
      signal,
    });
  pc.onicecandidate = ({ candidate }) => {
    if (candidate) relay({ type: 'candidate', candidate });
  };
  pc.ontrack = ({ streams, receiver }) => {
    if (!current() || !streams[0]) return;
    // Give mobile/WeChat networks enough jitter cushion to avoid choppy underruns.
    try {
      if (receiver && 'playoutDelayHint' in receiver) receiver.playoutDelayHint = 0.12;
    } catch {
      /* Optional on older devices. */
    }
    try {
      if (receiver && 'jitterBufferTarget' in receiver) receiver.jitterBufferTarget = 120;
    } catch {
      /* Optional on older devices. */
    }
    if (!link.audio) {
      link.audio = host.document.createElement('audio');
      link.audio.autoplay = true;
      try {
        link.audio.playsInline = true;
        link.audio.setAttribute?.('playsinline', '');
      } catch {
        /* Optional on older devices. */
      }
      host.document.body.appendChild(link.audio);
    }
    link.audio.muted = silenced.has(seat);
    link.audio.srcObject = streams[0];
    link.audio.play()?.catch(() => {
      if (current()) onNotice('请点一下页面恢复语音播放');
    });
    meter(seat, streams[0]);
  };
  const offerer = mySeat < seat,
    delays = [1500, 3000, 5000, 8000],
    limit = offerer ? 4 : 3;
  let attempts = 0,
    lastRetryAt = 0,
    state,
    grace = false,
    warned = false;
  function reset() {
    clearTimeout(link.retryTimer);
    link.retryTimer = null;
    attempts = 0;
    grace = warned = false;
  }
  function schedule(ms) {
    clearTimeout(link.retryTimer);
    link.retryTimer = setTimeout(retry, ms);
  }
  function retry() {
    clearTimeout(link.retryTimer);
    link.retryTimer = null;
    grace = false;
    if (!current()) return;
    if (attempts >= limit) {
      if (state === 'failed' && !warned) {
        warned = true;
        onNotice('语音连接不稳定，请稍候或重进语音');
      }
      return;
    }
    attempts++;
    lastRetryAt = Date.now();
    if (offerer)
      link.enqueue(async () => {
        if (!attempts) return;
        try {
          const offer = await pc.createOffer({ iceRestart: true });
          if (attempts) await describe(offer);
        } catch {
          /* Retry on the same connection without closing its audio. */
        }
      });
    else relay({ type: 'ice_restart' });
    schedule(delays[attempts] ?? 8000);
  }
  function connection(next) {
    if (!current()) return;
    state = next;
    if (state === 'connected' || state === 'completed') reset();
    else if (state === 'failed' && (grace || link.retryTimer == null)) {
      grace = false;
      schedule(offerer && !attempts ? delays[0] : 0);
    } else if (state === 'disconnected' && link.retryTimer == null && attempts < limit) {
      grace = true;
      schedule(3000);
    }
  }
  link.restore = () => {
    if (link.retryTimer != null || attempts >= limit) return;
    if (
      state === 'failed' ||
      state === 'disconnected' ||
      pc.signalingState === 'have-local-offer' ||
      (!offerer && !pc.remoteDescription)
    )
      retry();
  };
  link.recover = (force = false) => {
    if (!current()) return;
    const unhealthy = state === 'failed' || state === 'disconnected';
    if (!force && !unhealthy) return;
    if (Date.now() - lastRetryAt < 1500) return;
    reset();
    retry();
  };
  link.replaceTrack = (track) => {
    if (!current() || !track) return;
    for (const sender of pc.getSenders?.() || []) {
      if (sender.track?.kind === 'audio' || !sender.track) {
        sender.replaceTrack?.(track)?.catch(() => {});
        return;
      }
    }
  };
  pc.onconnectionstatechange = () => connection(pc.connectionState);
  pc.oniceconnectionstatechange = () => connection(pc.iceConnectionState);
  for (const track of stream.getAudioTracks()) tuneSender(pc.addTrack(track, stream));
  async function describe(description) {
    if (!current()) return;
    let applied = tuneOpus(description);
    try {
      await pc.setLocalDescription(applied);
    } catch (error) {
      if (!current() || applied.sdp === description.sdp) throw error;
      applied = description;
      await pc.setLocalDescription(applied);
    }
    relay({ type: applied.type, sdp: pc.localDescription?.sdp || applied.sdp });
  }
  // Serialize async descriptions so trickle ICE cannot race setRemoteDescription.
  link.enqueue = (job) =>
    (link.queue = link.queue
      .then(() => current() && job())
      .catch(() => {
        if (current() && !attempts) onNotice('语音连接异常，请点重连或重新加入');
      }));
  link.receive = (signal) =>
    link.enqueue(async () => {
      if (signal.type === 'ice_restart') {
        if (offerer && !attempts) retry();
        return;
      }
      if (signal.type === 'candidate') {
        if (pc.remoteDescription) await pc.addIceCandidate(signal.candidate);
        else if (link.pendingCandidates.length < 128) link.pendingCandidates.push(signal.candidate);
        return;
      }
      if (signal.type !== (offerer ? 'answer' : 'offer')) return;
      const tuned = tuneOpus(signal);
      try {
        await pc.setRemoteDescription(tuned);
      } catch (error) {
        if (!current() || tuned.sdp === signal.sdp) throw error;
        await pc.setRemoteDescription(signal);
      }
      for (const candidate of link.pendingCandidates.splice(0)) await pc.addIceCandidate(candidate);
      if (current() && signal.type === 'offer') await describe(await pc.createAnswer());
    });
  if (offerer) link.enqueue(async () => describe(await pc.createOffer()));
}
