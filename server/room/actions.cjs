'use strict';
const { revealMode } = require('../../shared/hand-visibility.mjs');

function createActions(
  room,
  {
    now,
    notify,
    seatByToken,
    handIds,
    captureEventMeta,
    eligibleReactionHumans,
    openReactionWindow,
    applyNopeFromSeat,
    scheduleNext,
  },
) {
  function act(token, payload = {}) {
    const entry = seatByToken(token);
    if (!entry?.connected || room.phase !== 'play' || !room.game) {
      return { ok: false, error: '当前不可操作。' };
    }
    const mySeat = entry.seat;
    // Sharing never consumes a turn, changes a reaction deadline or restarts a bot timer.
    if (payload.action === 'revealHand') {
      const mode = revealMode(room.game, mySeat);
      if (!mode || payload.mode !== mode || payload.roundId !== room.roundId)
        return { ok: false, error: '当前不能展示手牌。' };
      if (!room.revealedHands.has(mySeat)) {
        room.revealedHands.add(mySeat);
        notify();
      }
      return { ok: true };
    }
    if (room.game.s.phase === 'end') return { ok: false, error: '当前不可操作。' };
    const n = room.seats.length;
    const s = room.game.s;
    const prevSerial = s.serial;
    const beforeHand = handIds();
    const beforePending = s.pending;
    const toGlobal = (localIdx) =>
      localIdx === null || localIdx === undefined ? null : (Number(localIdx) + mySeat) % n;

    let ok;
    switch (payload.action) {
      case 'play': {
        if (s.phase !== 'turn' || s.actor !== mySeat)
          return { ok: false, error: '还没轮到你出牌。' };
        const ids = Array.isArray(payload.ids) ? payload.ids.map(Number) : [];
        const target = toGlobal(payload.target);
        ok = room.game.play(ids, target, payload.wanted || null);
        if (ok) {
          captureEventMeta(prevSerial, beforePending, beforeHand);
          room.reactionPassed = new Set();
          openReactionWindow(false);
          notify();
          return { ok: true };
        }
        return { ok: false, error: '这张牌或组合此刻不能出。' };
      }
      case 'draw': {
        if (s.phase !== 'turn' || s.actor !== mySeat)
          return { ok: false, error: '还没轮到你摸牌。' };
        ok = room.game.draw();
        break;
      }
      case 'react': {
        if (s.phase !== 'reaction') return { ok: false, error: '当前不在拦截阶段。' };
        if (
          !Number.isInteger(payload.reactionId) ||
          payload.reactionId !== room.reactionId ||
          now() >= room.reactionEndsAt ||
          !eligibleReactionHumans().includes(mySeat)
        ) {
          return { ok: false, error: '拦截窗口已失效或你不能响应。' };
        }
        if (payload.stop) {
          ok = applyNopeFromSeat(mySeat);
          return ok ? { ok: true } : { ok: false, error: '当前不能打出否决。' };
        }
        room.reactionPassed.add(mySeat);
        // Only the passer should see this update. A broadcast would reveal a nope.
        notify(token);
        return { ok: true };
      }
      case 'selectSteal':
      case 'steal': {
        if (
          s.phase !== 'steal' ||
          s.actor !== mySeat ||
          entry.takeover ||
          !entry.pairChoice ||
          payload.roundId !== room.roundId ||
          payload.serial !== s.serial
        )
          return { ok: false, error: '这次抽牌已失效或不由你操作。' };
        if (payload.action === 'selectSteal') {
          if (s.pending.slot === payload.slot && Number.isInteger(payload.slot))
            return { ok: true };
          if (!room.game.selectSteal(payload.slot)) return { ok: false, error: '请选择有效的牌。' };
          // A preview changes no hand, turn, timer, event or reaction deadline.
          notify();
          return { ok: true };
        }
        ok = room.game.steal(payload.slot);
        break;
      }
      case 'give': {
        if (s.phase !== 'favor' || s.pending.target !== mySeat)
          return { ok: false, error: '当前不需要你交牌。' };
        ok = room.game.gift(Number(payload.cardId));
        break;
      }
      case 'reorder': {
        if (s.phase !== 'alter' || s.actor !== mySeat)
          return { ok: false, error: '当前不能重排牌顶。' };
        ok = room.game.alter(Array.isArray(payload.order) ? payload.order.map(Number) : []);
        break;
      }
      case 'hide': {
        if (s.phase !== 'defuse' || s.actor !== mySeat)
          return { ok: false, error: '当前不能藏炸弹。' };
        ok = room.game.insert(Number(payload.at));
        break;
      }
      case 'reclaim': {
        if (s.phase !== 'reclaim' || s.actor !== mySeat)
          return { ok: false, error: '当前不能从弃牌堆取牌。' };
        ok = room.game.reclaim(Number(payload.discardId));
        break;
      }
      default:
        return { ok: false, error: '未知操作。' };
    }

    if (!ok) return { ok: false, error: '操作无效，请刷新后重试。' };
    captureEventMeta(prevSerial, beforePending, beforeHand);
    scheduleNext();
    notify();
    return { ok: true };
  }

  return act;
}
module.exports = { createActions };
