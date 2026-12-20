'use strict';

const brain = require('../../dist/ai-personas.js');
const { name } = require('../../dist/engine.js');
const { publicHand } = require('../../shared/hand-visibility.mjs');
const EMOTE_IDS = new Set(Object.keys(brain.faces));
function createBrain(room, { ai, now, notify, seatByToken, isHostOnline }) {
  let budget = 0,
    roles = [],
    pendingAI;
  function resetBrain(selected) {
    const seats = room.seats;
    room.model = ai?.status().available && brain.models.includes(selected) ? selected : null;
    roles = brain.assign(
      seats.length,
      Math.random,
      seats.filter((p) => p.kind === 'bot').map((p) => p.seat),
    );
    room.chat = brain.createChat();
    budget = brain.roundBudget;
    room.roundKey = 'room-' + globalThis.crypto.randomUUID();
  }
  function cancelAI() {
    pendingAI?.abort();
    pendingAI = null;
    if (room.speech?.thinking) room.speech = null;
  }
  function setBrain(token, selected) {
    if (!isHostOnline(token)) return { ok: false, error: '仅房主可设置电脑。' };
    cancelAI();
    room.speech = null;
    room.model = ai?.status().available && brain.models.includes(selected) ? selected : null;
    notify();
    return { ok: true };
  }
  function askBot(i, emote = '') {
    // Never send the hand of a disconnected or delegated human.
    if (!room.model || !budget || room.seats[i]?.kind !== 'bot') return;
    const actions = brain.choices(room.game, i, emote ? 'emote_reply' : room.game.s.phase);
    if (!actions.length) return;
    cancelAI();
    const ctrl = (pendingAI = new AbortController());
    const data = {
      model: room.model,
      roundId: room.roundKey,
      ...brain.payload(
        room.game,
        i,
        roles[i],
        actions,
        emote,
        room.chat.recentQuips[i],
        room.chat.tableChat,
      ),
    };
    for (const seat of room.revealedHands) {
      if (!room.seats[seat].connected || room.seats[seat].takeover) continue;
      const faces = publicHand(room.game, seat);
      if (faces) data.publicPlayers[seat].publicHand = faces.map(name);
    }
    budget--;
    // In a simultaneous window even the identity of a possible veto holder is private.
    if (data.phase !== 'reaction') {
      if (!room.speech || room.speech.until <= now())
        room.speech = { seat: i, thinking: true, id: ++room.speechId, until: now() + 3800 };
      notify();
    }
    return ai
      .decide(data, ctrl.signal, 'room:' + room.code)
      .catch(() => null)
      .then((result) => {
        if (ctrl.signal.aborted) return;
        pendingAI = null;
        if (room.speech?.thinking) room.speech = null;
        const action = Number.isInteger(result?.actionIndex) && actions[result.actionIndex];
        if (data.phase === 'reaction')
          return action && { ...action, quip: brain.clean(result.quip) };
        const text = action && room.chat.say(i, room.seats[i].name, action.key, result.quip, now());
        if (text) {
          room.speech = { seat: i, text, id: ++room.speechId, until: now() + 2600 };
        }
        notify();
        return action;
      });
  }

  function emote(token, emoteId, deliver) {
    const sender = seatByToken(token);
    if (!sender?.connected || room.phase !== 'play' || !EMOTE_IDS.has(emoteId)) return false;
    if (!room.game || room.game.s.phase === 'end' || !room.game.s.p[sender.seat]?.alive)
      return false;
    const time = now();
    if (time - (sender.lastEmote ?? -Infinity) < 1500) return false;
    sender.lastEmote = time;
    room.chat.emote(sender.name, emoteId);
    const bot = room.seats.findIndex((p, i) => p.kind === 'bot' && room.game.s.p[i].alive);
    if (bot >= 0 && !pendingAI && room.game.s.phase !== 'reaction')
      askBot(bot, sender.name + '：' + brain.faces[emoteId]);
    for (const viewer of room.seats) {
      if (!viewer.connected || !viewer.token) continue;
      const seat = (sender.seat - viewer.seat + room.seats.length) % room.seats.length;
      deliver(viewer.token, { type: 'emote', seat, emoteId });
    }
    return true;
  }

  return { resetBrain, setBrain, cancelAI, askBot, emote };
}
module.exports = { createBrain };
