'use strict';
const brain = require('../../dist/ai-personas.js');
const rules = require('../../dist/engine.js');

// The shared engine reserves seat zero for a human. During explicit takeover
// use the same suggestion and legal actions as its UI, with no model request.
function delegatedMove(game, rng) {
  const { s } = game;
  const hand = s.p[0].h;
  switch (s.phase) {
    case 'turn': {
      const { ids } = rules.suggestion(game);
      const kind = rules.classify(hand.filter((c) => ids.includes(c.id)));
      const matches = brain.choices(game, 0).filter((a) => a.key === kind);
      const action = matches[Math.floor(rng() * matches.length)];
      return (action && game.play(...action.args)) || game.draw();
    }
    case 'steal':
      return game.autoSteal();
    case 'reclaim': {
      const options = game.reclaimOptions();
      return game.reclaim((options.find((c) => c.type === 'defuse') ?? options[0]).id);
    }
    case 'favor':
      return game.gift((hand.find((c) => c.type !== 'defuse') ?? hand[0]).id);
    case 'alter': {
      const cards = [...s.pending.top].sort(
        (a, b) => Number(a.type === 'bomb') - Number(b.type === 'bomb'),
      );
      return game.alter(cards.map((c) => c.id));
    }
    default:
      return false;
  }
}

function createBotStep(
  room,
  { isBotControlled, handIds, captureEventMeta, openReactionWindow, scheduleNext, notify, rng },
) {
  return function performBotStep(action) {
    const game = room.game;
    if (!game || room.phase !== 'play') return false;
    const { s } = game;
    if (s.phase === 'end' || s.phase === 'reaction') return false;
    const seat = s.phase === 'favor' ? s.pending.target : s.actor;
    if (!isBotControlled(seat)) return false;
    const serial = s.serial,
      pending = s.pending,
      before = handIds();
    let depth = action?.method === 'insert' ? action.args[0] : undefined;
    let ok = action && game[action.method](...action.args);
    if (!ok && s.phase === 'defuse') {
      depth = brain.ruleDepth(s, rng);
      ok = game.insert(depth);
    } else if (!ok) {
      ok = game.humanAction() ? delegatedMove(game, rng) : game.bot();
    }
    if (!ok) return false;
    captureEventMeta(serial, pending, before, room.seats[seat].kind === 'bot' ? depth : undefined);
    if (s.phase === 'reaction') openReactionWindow(false);
    else scheduleNext();
    notify();
    return true;
  };
}
module.exports = { createBotStep };
