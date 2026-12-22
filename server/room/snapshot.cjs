'use strict';
const { publicHand } = require('../../shared/hand-visibility.mjs');

function createSnapshot(
  room,
  { seatByToken, peers, eligibleReactionHumans, formatEventForViewer, now, ai },
) {
  // Rotate & filter authoritative state strictly for `viewerToken` (zero info leak!)
  function snapshotFor(viewerToken) {
    const entry = seatByToken(viewerToken);
    if (!entry?.connected) return null;
    const mySeat = entry.seat;
    const isHost = !!viewerToken && viewerToken === room.hostToken;
    const roster = room.seats.map((s) => ({
      seat: s.seat,
      name: s.name,
      kind: s.kind,
      connected: s.connected,
      avatar: s.avatar,
      takeover: !!s.takeover,
      isHost: !!s.token && s.token === room.hostToken,
      isMe: !!viewerToken && s.token === viewerToken,
    }));

    if (room.phase !== 'play' || !room.game) {
      return {
        type: 'room',
        voicePeers: peers(),
        seatRevision: room.seatRevision,
        code: room.code,
        phase: 'lobby',
        maxSeats: room.maxSeats,
        fillBots: room.fillBots,
        mySeat,
        isHost,
        roster,
        state: null,
      };
    }

    const s = room.game.s;
    const n = s.n;
    const toLocal = (idx) => (idx === null || idx === undefined ? null : (idx - mySeat + n) % n);

    const rotatedPlayers = Array.from({ length: n }, (_, localIdx) => {
      const globalIdx = (localIdx + mySeat) % n;
      const p = s.p[globalIdx];
      const info = room.seats[globalIdx];
      const isMe = localIdx === 0;
      const revealed = room.revealedHands.has(globalIdx) && publicHand(room.game, globalIdx);
      return {
        name: isMe ? '你' : p.name,
        displayName: p.name,
        pic: p.pic,
        avatar: info.avatar,
        kind: info.kind,
        connected: info.connected,
        ...(info.left && { left: true }),
        takeover: !!info.takeover,
        alive: p.alive,
        defusedCount: p.defusedCount,
        nopeCount: p.nopeCount,
        ...(revealed && { publicHand: revealed }),
        h: isMe
          ? p.h.map((c) => ({ id: c.id, type: c.type }))
          : p.h.map((_, k) => ({ id: -(globalIdx * 100 + k + 1), type: 'hidden' })),
        known: isMe ? p.known.map((c) => ({ id: c.id, type: c.type })) : [],
        eliminated: [],
      };
    });

    const mapEvent = (e) => {
      if (!e) return null;
      const meta = room.eventMeta.get(e.num);
      const victim = meta?.mode === 'steal' && meta.target === mySeat;
      return {
        ...(victim ? { face: meta.privateType } : {}),
        text: formatEventForViewer(e, mySeat),
        who: toLocal(e.who),
        mode: e.mode,
        faces: e.faces ? e.faces.slice() : [],
        num: e.num,
        turn: e.turn,
      };
    };

    let filteredPending = null;
    if (s.pending) {
      if (s.phase === 'reaction') {
        const canReact = eligibleReactionHumans().includes(mySeat);
        filteredPending = {
          source: toLocal(s.pending.source),
          key: s.pending.key,
          title: s.pending.title,
          target: toLocal(s.pending.target),
          wanted: s.pending.wanted || null,
          negated: !!s.pending.negated,
          chain: s.pending.chain.map(toLocal),
          order: canReact ? [0] : [],
          cursor: 0,
          canReact,
        };
      } else if (s.phase === 'steal') {
        const { source, target } = s.pending;
        filteredPending = {
          source: toLocal(source),
          target: toLocal(target),
          key: 'pair',
          ...room.game.stealPreview(mySeat),
        };
      } else if (s.phase === 'alter') {
        filteredPending = {
          source: toLocal(s.pending.source),
          top: s.actor === mySeat ? s.pending.top.map((c) => ({ id: c.id, type: c.type })) : [],
        };
      } else if (s.phase === 'favor') {
        filteredPending = {
          source: toLocal(s.pending.source),
          target: toLocal(s.pending.target),
          key: 'favor',
          title: s.pending.title,
        };
      } else if (s.phase === 'reclaim') {
        filteredPending = {
          source: toLocal(s.pending.source),
          paid: s.pending.paid.slice(),
        };
      } else if (s.phase === 'defuse') {
        filteredPending = { bomb: { id: -999, type: 'bomb' } };
      }
    }

    const canReactNow = s.phase === 'reaction' && eligibleReactionHumans().includes(mySeat);
    const localState = {
      ...(s.phase === 'end' && ai?.roomTrace ? { aiTrace: ai.roomTrace(room.roundKey) } : {}),
      ...(room.speech && room.speech.until > now()
        ? { speech: { ...room.speech, seat: toLocal(room.speech.seat) } }
        : {}),
      roundId: room.roundId,
      reactionId: room.reactionId,
      p: rotatedPlayers,
      deck: Array.from({ length: s.deck.length }, () => null),
      phase: s.phase,
      actor: toLocal(s.actor),
      due: s.due,
      dir: s.dir,
      attacked: s.attacked,
      turn: s.turn,
      discard: s.discard.map((c) => ({ id: c.id, type: c.type })),
      // Keep live updates small. A player eliminated early still needs their
      // own turns at settlement, through the same per-viewer projection.
      log: (s.phase === 'end' ? s.log : s.log.slice(0, 80)).map(mapEvent),
      dead: s.dead.map(toLocal),
      pending: filteredPending,
      event: mapEvent(s.event),
      serial: s.serial,
      face: mapEvent(s.face),
      winner: toLocal(s.winner),
      stamps: [...room.roomStamps[mySeat]],
      serverNow: now(),
      total: s.total,
      n,
      openingHand: s.openingHand,
      fiveEnabled: s.fiveEnabled,
      canReact: canReactNow,
      reactionEndsAt: s.phase === 'reaction' ? room.reactionEndsAt : 0,
    };

    return {
      type: 'room',
      voicePeers: peers(),
      seatRevision: room.seatRevision,
      code: room.code,
      phase: 'play',
      maxSeats: room.maxSeats,
      fillBots: room.fillBots,
      mySeat,
      isHost,
      roster,
      state: localState,
    };
  }

  return snapshotFor;
}
module.exports = { createSnapshot };
