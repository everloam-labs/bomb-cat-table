// Sharing belongs to the seat, even when a card swaps the two hands.
export function revealMode(game, seat) {
  const { s } = game;
  const player = s.p[seat];
  if (!player?.alive) return;
  if (s.phase === 'end') return s.winner === seat && player.h.length ? 'winner' : undefined;
  if (game.alive() === 2) return 'duel';
}

// A public hand is a multiset of faces. Never send IDs, acquisition order or known cards.
export function publicHand(game, seat) {
  if (revealMode(game, seat)) return game.s.p[seat].h.map((card) => card.type).sort();
}
