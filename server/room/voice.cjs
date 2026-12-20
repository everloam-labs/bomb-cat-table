'use strict';

function createVoice(room, seatByToken) {
  const { voicePeers } = room;
  let nextVoiceEpoch = 0; // Never recycled within this room, even for the last seat.
  function peers() {
    return room.seats
      .filter((s) => voicePeers.has(s.token))
      .map((s) => ({ seat: s.seat, ...voicePeers.get(s.token) }));
  }
  function voiceState(token, msg) {
    const actor = seatByToken(token);
    if (!actor?.connected || actor.kind !== 'human' || typeof msg.joined !== 'boolean')
      return false;
    if (!msg.joined) return voicePeers.delete(token);
    // A mute update belongs to the existing call.
    const epoch = voicePeers.get(token)?.epoch ?? ++nextVoiceEpoch;
    voicePeers.set(token, { epoch, muted: !!msg.muted });
    return true;
  }
  function signalTo(
    token,
    { toSeat, fromEpoch, toEpoch, signal, seatRevision: revision },
    deliver,
  ) {
    if (revision !== undefined && revision !== room.seatRevision) return;
    if (
      !Number.isInteger(toSeat) ||
      !Number.isSafeInteger(fromEpoch) ||
      !Number.isSafeInteger(toEpoch) ||
      voicePeers.get(token)?.epoch !== fromEpoch
    )
      return;
    const actor = seatByToken(token),
      target = room.seats[toSeat];
    if (
      !actor?.connected ||
      !target?.connected ||
      target === actor ||
      target.kind !== 'human' ||
      voicePeers.get(target.token)?.epoch !== toEpoch ||
      !['offer', 'answer', 'candidate', 'ice_restart'].includes(signal?.type)
    )
      return;
    if (signal.type === 'ice_restart') {
      if (
        revision !== room.seatRevision ||
        actor.seat <= toSeat ||
        Object.keys(signal).length !== 1
      )
        return;
    } else if (
      signal.type === 'candidate'
        ? typeof signal.candidate?.candidate !== 'string'
        : typeof signal.sdp !== 'string'
    )
      return;
    let encoded;
    try {
      encoded = JSON.stringify(signal);
    } catch {
      return;
    }
    if (encoded.length > 32768 || new TextEncoder().encode(encoded).length > 32768) return;
    deliver(target.token, { type: 'rtc_signal', fromSeat: actor.seat, fromEpoch, toEpoch, signal });
  }

  return { peers, voiceState, signalTo };
}
module.exports = { createVoice };
