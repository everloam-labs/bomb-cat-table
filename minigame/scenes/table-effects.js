'use strict';
const rules = require('../core/engine.js');
const { rect: R, centered } = require('../ui/layout.js');
const { label } = require('./table-view.js');

// Queue transient artwork from the current event, without changing choices,
// determining who can act, or reading a private opponent hand.
function queueEffects(fx, at, event, { state, plane, media, transferring }) {
  if (event.mode === 'play') {
    if (plane.pile && plane.seats?.[event.who]) {
      const source = centered(plane.seats[event.who], 36, 50),
        dst = plane.discard;
      event.faces?.forEach((type, j) =>
        fx.emit('play', at + j * 40, {
          from: source,
          to: R(dst.x + j * 10, dst.y + j * 4, dst.width, dst.height),
          card: { type },
        }),
      );
    }
  }
  if (event.mode === 'draw' && plane.pile && plane.seats?.[event.who])
    fx.emit('draw', at, {
      from: plane.pile,
      to: centered(plane.seats[event.who], 42, 59),
      back: true,
    });
  if (
    ['out', 'defuse', 'nope', 'shuffle', 'peek', 'insert', 'catomic'].includes(event.mode) &&
    plane.arena
  )
    fx.emit(event.mode, at, { rect: centered(plane.arena, 105, 81) });
  if (event.mode === 'defuse' && event.who !== 0 && plane.arena)
    fx.emit('bombSplash', at, {
      rect: R(
        plane.arena.x + 10,
        plane.arena.y + Math.max(12, plane.arena.height * 0.18),
        plane.arena.width - 20,
        62,
      ),
      title: '💥 摸到炸弹！',
      sub: label(state, event.who) + ' 消耗 1 张泻火化险为夷',
    });
  if (event.mode === 'out' && plane.arena)
    fx.emit('outStrip', at, {
      rect: R(plane.arena.x + 8, plane.arena.y + 8, plane.arena.width - 16, 34),
      text: '💥 ' + label(state, event.who) + ' 触雷出局！',
    });
  if (event.mode === 'nope' && plane.arena) {
    const chain = Math.max(1, state.pending?.chain?.length || 1);
    fx.emit('nopeSeal', at, {
      rect: centered(plane.arena, 110, 44),
      text: chain > 1 ? '否决 ×' + chain : '否决！',
    });
  }
  if (
    !transferring &&
    (event.mode === 'steal' || event.mode === 'gift') &&
    event.who > 0 &&
    plane.hand
  ) {
    const lostType = event.faces?.[0];
    const art = lostType && rules.C[lostType]?.art;
    fx.emit('stolenGhost', at, {
      rect: R(plane.hand.x + plane.hand.width * 0.38, plane.hand.y + 8, 62, 82),
      image: typeof art === 'number' ? media.imageFor('cards', art) : null,
      text: '被抢走',
    });
  }
  if (event.mode === 'draw' && state.face?.faces?.includes('bottom') && plane.pile)
    fx.emit('bottom', at, { rect: plane.pile });
}
// Local cards are revealed by the hand rail. Other seats receive only backs.
function queueDeal(fx, at, step, plane, rail, services, muted) {
  if (step.seat === 0) {
    if (!step.card) rail.started = at;
    if (!muted) services.audio?.playSfx?.('deal');
  } else if (plane.pile) {
    const seat = plane.seats?.[step.seat] ?? plane.hand;
    fx.emit('deal', at, {
      from: plane.pile,
      to: centered(seat, 27, 39),
      back: true,
      duration: step.duration,
    });
  }
}

module.exports = { queueEffects, queueDeal };
