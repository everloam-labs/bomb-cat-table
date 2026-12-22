'use strict';

const rules = require('../core/engine.js');
const { drawDiscardStack } = require('../fx/vfx.js');
const { theme, box } = require('../ui/theme.js');
const { rect: R } = require('../ui/layout.js');
const { icon } = require('../ui/components/icon.js');
const { label } = require('./table-view.js');

function drawPiles({ ctx, view, plane, now, card, write, add, show, table, services }) {
  const { pile, arena: area } = plane,
    { width: pw, height: ph } = pile,
    s = view.state;
  const count = s.deck.length,
    bombs = Math.max(0, s.p.filter((x) => x.alive).length - 1 - Number(s.phase === 'defuse'));
  const pct = count ? Math.round((100 * bombs) / count) : 0,
    heat = pct >= 30 ? 3 : pct >= 15 ? 2 : pct > 0 ? 1 : 0;
  if (heat === 3 && !view.prefs.reduced) {
    const pulse = 0.22 + 0.14 * Math.sin(now() / 280);
    ctx.save();
    ctx.strokeStyle = 'rgba(244,66,48,' + pulse.toFixed(2) + ')';
    ctx.lineWidth = 10;
    ctx.strokeRect(area.x + 4, area.y + 4, area.width - 8, area.height - 8);
    ctx.restore();
  }
  const mid = pile.x + pw / 2;
  for (let j = 6; j > 0; j -= 2) box(ctx, R(pile.x + j, pile.y + j, pw, ph), '#f0d6ac', '#49382b', 10, 1);
  card(pile, null, { back: true, angle: -0.035 });
  const labelY = pile.y + ph - 29;
  box(ctx, R(mid - 26, labelY, 52, 23), 'rgba(38, 23, 15, 1.0)', null, 10);
  write(ctx, count + ' 张', R(mid - 26, labelY, 52, 23));

  if (view.canAct && s.phase === 'turn')
    add(pile, 'pile', () => {
      services.audio?.unlock?.();
      table.act('draw');
    });
  box(ctx, R(mid - 54, pile.y - 34, 108, 21), 'rgba(16, 37, 28, 0.6)', null, 11);
  icon(ctx, 'bomb', mid - 43, pile.y - 24, 13, '#ff8750');
  write(ctx, bombs + '/' + count + ' · ' + pct + '%', R(mid - 35, pile.y - 34, 67, 21), { size: 12 });
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < heat ? (heat === 3 ? '#ff543d' : heat === 2 ? '#ffb347' : '#5ee8ab') : '#526359';
    ctx.fillRect(mid + 35 + i * 5, pile.y - 18 - (i + 1) * 4, 3, (i + 1) * 4);
  }
  const discardR = { ...pile, x: area.x + area.width * 0.705 - pw / 2 };
  // A public reveal can be newer than the discard (e.g. a defused bomb).
  const reveal = s.event?.faces?.length ? s.event : s.face;
  const recent = reveal?.faces?.length && (reveal.turn == null || s.turn - reveal.turn <= 1);
  const stack = s.discard.slice(-5);
  if (recent && stack[stack.length - 1]?.type !== reveal.faces[reveal.faces.length - 1]) {
    stack.push(...reveal.faces.map((type) => ({ type })));
  }
  const topCard = stack[stack.length - 1];
  if (topCard) drawDiscardStack(ctx, discardR, stack, (dr, dc, ang) => card(dr, dc, { angle: ang }));
  else {
    ctx.save();
    ctx.setLineDash?.([5, 5]);
    box(ctx, discardR, 'rgba(8, 31, 26, 0.267)', 'rgba(239, 204, 119, 0.302)', 14, 2);
    ctx.restore();
    icon(ctx, 'paw', discardR.x + pw / 2, pile.y + ph / 2 - 11, 34, 'rgba(217, 235, 221, 0.4)');
    write(ctx, '出牌区', R(discardR.x, pile.y + ph / 2 + 9, pw, 22), {
      size: 13,
      color: 'rgba(217, 235, 221, 0.6)',
    });
  }
  if (topCard) {
    add(discardR, 'discard', () => show(topCard.type));
    if (recent) {
      const badge = R(discardR.x + pw / 2 - 62, pile.y - 35, 124, 22);
      box(ctx, badge, 'rgba(16,37,28,.89)', null, 11);
      const actionName = reveal.mode === 'defuse' ? '触雷泻火' : rules.name(topCard.type);
      write(ctx, label(s, reveal.who) + ' · ' + actionName, badge, { size: 12, color: theme.gold });
    }
  }
}
module.exports = { drawPiles };
