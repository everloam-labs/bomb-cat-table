'use strict';

const { createBotStep } = require('./bot-step.cjs');
const REACTION_MS = 4500;
const COUNTER_REACTION_MS = 3500;
const BOT_BEAT_MS = 820;

function createTurns(
  room,
  {
    now,
    notify,
    rng,
    scheduleTimer,
    clearTimer,
    isBotControlled,
    askBot,
    cancelAI,
    captureEventMeta,
    handIds,
  },
) {
  let reactionTimer = null;
  let botTimer = null;

  const stopReactionTimer = () => {
    cancelAI();
    if (reactionTimer !== null) {
      clearTimer?.(reactionTimer);
      reactionTimer = null;
    }
    room.reactionEndsAt = 0;
  };
  const stopBotTimer = () => {
    if (botTimer !== null) {
      clearTimer?.(botTimer);
      botTimer = null;
    }
  };
  const stopRoundTimers = () => {
    cancelAI();
    room.speech = null;
    stopReactionTimer();
    stopBotTimer();
  };

  // Eligible humans who can still react with a Nope during current reaction window
  function eligibleReactionHumans() {
    if (!room.game || room.game.s.phase !== 'reaction' || now() >= room.reactionEndsAt) return [];
    const q = room.game.s.pending;
    const lastActor = q.chain.length ? q.chain[q.chain.length - 1] : q.source;
    const out = [];
    for (let i = 0; i < room.seats.length; i++) {
      if (i === lastActor || !room.game.s.p[i].alive) continue;
      if (isBotControlled(i)) continue;
      if (room.reactionPassed.has(i)) continue;
      if (room.game.s.p[i].h.some((c) => c.type === 'nope')) out.push(i);
    }
    return out;
  }

  function resolveReactionNow() {
    if (!room.game || room.game.s.phase !== 'reaction') return;
    stopReactionTimer();
    const prevSerial = room.game.s.serial;
    const beforeHand = handIds();
    const beforePending = room.game.s.pending;
    // Fast-forward engine cursor to end of order so g.resolve() succeeds
    room.game.s.pending.cursor = room.game.s.pending.order.length;
    // Legacy tables resolve as before. In mixed rooms Web viewers can
    // also follow a blind pick made automatically for an older client.
    room.game.resolve(room.seats.some((seat) => seat.pairChoice));
    const counter = beforePending.chain.at(-1);
    if (counter != null) room.roomStamps[counter].add('counter');
    captureEventMeta(prevSerial, beforePending, beforeHand);
    room.reactionPassed = new Set();
    scheduleNext();
    notify();
  }

  function applyNopeFromSeat(seatIdx, quip) {
    if (!room.game || room.game.s.phase !== 'reaction') return false;
    const q = room.game.s.pending;
    const lastActor = q.chain.length ? q.chain[q.chain.length - 1] : q.source;
    if (seatIdx === lastActor || !room.game.s.p[seatIdx].alive) return false;
    if (!room.game.s.p[seatIdx].h.some((c) => c.type === 'nope')) return false;
    const prevSerial = room.game.s.serial;
    const beforeHand = handIds();
    const beforePending = q;
    // Position seatIdx as current responder so engine.react validates cleanly
    q.order = [seatIdx];
    q.cursor = 0;
    const ok = room.game.react(seatIdx, true);
    if (!ok) return false;
    captureEventMeta(prevSerial, beforePending, beforeHand);
    room.reactionPassed = new Set();
    if (quip) {
      const text = room.chat.say(seatIdx, room.seats[seatIdx].name, 'nope', quip, now());
      if (text) room.speech = { seat: seatIdx, text, id: ++room.speechId, until: now() + 2600 };
    }
    openReactionWindow(true);
    notify();
    return true;
  }

  function openReactionWindow(isCounter = false) {
    stopReactionTimer();
    if (!room.game || room.game.s.phase !== 'reaction') return;
    const windowId = ++room.reactionId;
    const botsWithNope = [];
    const q = room.game.s.pending;
    const lastActor = q.chain.length ? q.chain[q.chain.length - 1] : q.source;
    for (let i = 0; i < room.seats.length; i++) {
      if (i === lastActor || !room.game.s.p[i].alive || !isBotControlled(i)) continue;
      if (room.game.s.p[i].h.some((c) => c.type === 'nope')) botsWithNope.push(i);
    }

    // Bots evaluate whether to nope right away (with a brief natural beat)
    const botWantsNope = botsWithNope.find((p) => {
      const stop =
        q.target === p ||
        (q.key === 'shuffle' &&
          room.game.s.p[p].known[0]?.type !== 'bomb' &&
          room.game.s.p[p].known.length);
      const intends = q.negated ? q.source === p && rng() < 0.75 : stop && rng() < 0.72;
      return intends;
    });

    // Public duration depends only on visible participants, never their cards.
    const multiplayer = room.seats.some(
      (seat, i) => i !== lastActor && room.game.s.p[i].alive && !isBotControlled(i),
    );
    const ms = multiplayer ? (isCounter ? COUNTER_REACTION_MS : REACTION_MS) : 620;
    room.reactionEndsAt = now() + ms;
    const candidate = botsWithNope.find((i) => room.seats[i].kind === 'bot');
    let decision;
    if (candidate !== undefined)
      askBot(candidate)?.then((action) => {
        decision = action;
      });
    reactionTimer =
      scheduleTimer?.(() => {
        if (room.reactionId !== windowId || room.game?.s.phase !== 'reaction') return;
        reactionTimer = null;
        let veto = botWantsNope,
          quip;
        if (room.model && decision) {
          if (decision.args[1]) {
            veto = candidate;
            quip = decision.quip;
          } else if (veto === candidate) veto = undefined;
        }
        if (veto !== undefined && isBotControlled(veto) && applyNopeFromSeat(veto, quip)) return;
        resolveReactionNow();
      }, ms) ?? null;
  }

  const performBotStep = createBotStep(room, {
    isBotControlled,
    handIds,
    captureEventMeta,
    openReactionWindow,
    scheduleNext,
    notify,
    rng,
  });
  function scheduleNext() {
    stopBotTimer();
    if (!room.game || room.phase !== 'play' || room.game.s.phase === 'end') return;
    if (room.game.s.phase === 'reaction') {
      if (!room.reactionEndsAt) openReactionWindow(false);
      return;
    }
    const actingSeat =
      room.game.s.phase === 'favor' ? room.game.s.pending.target : room.game.s.actor;
    if (isBotControlled(actingSeat) && scheduleTimer) {
      const table = room.game,
        serial = room.game.s.serial;
      const decision = askBot(actingSeat);
      botTimer = scheduleTimer(
        () => {
          botTimer = null;
          if (!decision) return performBotStep();
          decision.then((action) => {
            if (room.game === table && room.game.s.serial === serial && room.phase === 'play')
              performBotStep(room.model ? action : null);
          });
        },
        decision ? Math.min(BOT_BEAT_MS, 320) : BOT_BEAT_MS,
      );
    }
  }

  return {
    stopRoundTimers,
    scheduleNext,
    eligibleReactionHumans,
    openReactionWindow,
    applyNopeFromSeat,
  };
}
module.exports = { createTurns };
