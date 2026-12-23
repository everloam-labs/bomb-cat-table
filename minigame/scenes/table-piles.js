'use strict';

const rules = require('../core/engine.js');
const { drawDiscardStack } = require('../fx/vfx.js');
const { theme, box } = require('../ui/theme.js');
const { rect, bottom } = require('../ui/layout.js');
const { icon } = require('../ui/components/icon.js');
const { publicTarget } = require('./table-targeting.js');
const { label } = require('./table-view.js');

function drawPiles({ ctx, view, plane, controls, table, services, locked }) {
  const { pile, discard, arena } = plane;
  const { card, write, add, show, open } = controls;
  const { width, height } = pile;
  const s = view.state;
  const count = s.deck.length;
  const bombs = Math.max(0, s.p.filter(x => x.alive).length - 1 - Number(s.phase === 'defuse'));
  const pct = count ? Math.round(100 * bombs / count) : 0;
  const known = s.p[0].known?.[0]?.type;
  const mid = pile.x + width / 2;
  const small = arena.height < 208;
  const tag = (x, w) => rect(x + (width - w) / 2, plane.captionY, w, small ? 20 : 24);
  const badge = (x, w) => rect(x + (width - w) / 2, bottom(pile) - (small ? 25 : 32), w, small ? 20 : 23);
  for (let j = 6; j > 0; j -= 2)
    box(ctx, rect(pile.x + j * .38, pile.y + j, width, height), '#f0d6ac', '#36251e', width * .08, 1);
  card(pile, null, { back: true, angle: -.032 });
  const playable = view.canAct && s.phase === 'turn' && !locked;
  if (playable) {
    const serial = s.serial;
    function draw() {
      const current = table.getView();
      if (current.state?.serial !== serial || current.roundId !== view.roundId ||
          current.state.phase !== 'turn' || !current.canAct) return;
      services.audio?.unlock?.();
      table.act('draw');
    }
    add(pile, 'draw', draw, {
      kind: 'drag',
      onRelease: ({ dx, dy }) => {
        if (dy >= 52 && dy > Math.abs(dx) * 0.75) draw();
        else return false;
      },
    });
  }

  // A recent public reveal can differ from the actual contents of the pile.
  const reveal = s.event?.faces?.length ? s.event : s.face;
  const recent = reveal?.faces?.length && (reveal.turn == null || s.turn - reveal.turn <= 1);
  const stack = s.discard.slice(-5);
  if (recent && stack.at(-1)?.type !== reveal.faces.at(-1)) {
    stack.push(...reveal.faces.map(type => ({ type })));
  }
  const top = stack.at(-1);
  if (!top) {
    ctx.save();
    ctx.setLineDash?.([5, 5]);
    box(ctx, discard, 'rgba(8,31,26,.26)', 'rgba(239,204,119,.46)', 12, 2);
    ctx.restore();
    icon(ctx, 'paw', discard.x + width / 2, pile.y + height / 2 - 10, width * .29, '#a9b79b');
    write(ctx, '出牌区', rect(discard.x, pile.y + height / 2 + 11, width, 22), { size: 13, color: '#dedbb0' });
  } else {
    drawDiscardStack(ctx, discard, stack, (r, c, angle) => card(r, c, { angle }));
  }
  // The ink sits above the cards and below their labels.
  publicTarget(ctx, plane, s);
  const deckBadge = badge(pile.x, Math.min(width - 4, playable ? 93 : 56));
  box(ctx, deckBadge, '#26170f', playable ? '#83dcab' : null, 8, 1);
  const split = playable ? deckBadge.width * 0.46 : 0;
  if (playable) write(ctx, '摸牌', { ...deckBadge, x: deckBadge.x + 2, width: split - 2 },
    { size: small ? 11 : 13, color: '#91efc1' });
  write(ctx, count + ' 张', { ...deckBadge, x: deckBadge.x + split, width: deckBadge.width - split - 2 },
    { size: small ? 12 : 14, color: theme.gold });
  const { tagWidth } = plane;
  const risk = tag(pile.x, tagWidth);
  const value = !count ? (s.phase === 'defuse' ? '等待藏回' : '牌堆已空') :
    known ? '下一张  ' + rules.name(known) : '炸弹占比 ' + bombs + '/' + count + ' · ' + pct + '%';
  const danger = known ? known === 'bomb' : pct >= 33;
  box(ctx, risk, '#10261e', danger ? '#f79159' : '#7c713e', 13, 1);
  write(ctx, value, rect(mid - tagWidth / 2 + 5, risk.y, tagWidth - 10, risk.height),
    { size: small ? 12 : 13, color: danger ? '#ffb17a' : known ? '#a0ebc4' : theme.cream });

  if (!top) return;
  const countDiscarded = s.discard.length;
  const caption = tag(discard.x, tagWidth);
  const owner = recent ? label(s, reveal.who) : '弃牌堆';
  box(ctx, caption, '#132419', '#7c713e', 13, 1);
  const actionName = recent && reveal.mode === 'defuse' ? '触雷泻火' : rules.name(top.type);
  write(ctx, owner + ' · ' + actionName, { ...caption, x: caption.x + 6, width: caption.width - 12 },
    { size: small ? 12 : 13, color: theme.gold });
  if (countDiscarded) {
    const pileBadge = badge(discard.x, Math.min(width - 3, 68));
    box(ctx, pileBadge, '#27190f', null, 10);
    icon(ctx, 'cards', pileBadge.x + 12, pileBadge.y + pileBadge.height / 2, 14, theme.gold);
    write(ctx, countDiscarded + ' 张', { ...pileBadge, x: pileBadge.x + 17, width: pileBadge.width - 19 },
      { size: 12, color: theme.gold });
  }
  if (!locked) {
    add(discard, 'discard', () => countDiscarded ? open('discard') : show(top.type));
    add({ ...caption, y: caption.y - 4, height: caption.height + 8 }, 'discard-detail', () => show(top.type));
  }
}
module.exports = { drawPiles };
