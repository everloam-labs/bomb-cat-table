'use strict';

const { rect, centered, bottom } = require('../ui/layout.js');
const { peekPose } = require('../fx/deal.js');
const { box, theme } = require('../ui/theme.js');

// Position badges stay in place while the two chosen cards trade places.
// The confirmation is the sole action that can leave the device.
function drawTopCards({
  ctx,
  at,
  pile,
  view,
  body,
  footer,
  controls,
  table,
  reorder,
  ui,
  invalidate,
}) {
  const { write, card, add, btn, buttonsIn, open } = controls;
  const { state, ordering } = view;
  const top = reorder ? (state.pending?.top ?? []) : state.p[0].known;
  const cards =
    ordering.length === top.length && reorder
      ? ordering.map((id) => top.find((c) => c.id === id))
      : top;
  const reveal = ui.reveal;
  const elapsed =
    pile && !view.prefs.reduced && reveal && reveal.serial === state.serial
      ? at - reveal.at
      : Infinity;
  let moving = false;
  const movable = reorder && cards.length > 1;
  const picked = ui.pick?.serial === state.serial ? ui.pick.id : null;
  const gap = 9;
  const available = (body.width + gap) / Math.max(1, cards.length) - gap;
  const arrows = movable && available >= 88 && body.height >= 242;
  const padding = arrows ? 116 : 64;
  const width = Math.min(142, available, (body.height - padding) * 0.69);
  const height = width / 0.69;
  const row = centered(body, (width + gap) * cards.length - gap, height + padding);
  function swap(from, to) {
    ui.reveal = null;
    ui.pick = null;
    table.order(from, to);
  }
  function pick(id) {
    ui.reveal = null;
    if (picked != null && picked !== id) return swap(picked, id);
    ui.pick = picked === id ? null : { id, serial: state.serial };
    invalidate();
  }
  cards.forEach((c, i) => {
    const r = rect(row.x + i * (width + gap), row.y + 32, width, height);
    const badge = centered({ ...r, y: row.y, height: 22 }, Math.min(width, 76), 22);
    const label = i === 0 ? '下一张' : '第 ' + (i + 1) + ' 张';
    box(ctx, badge, !i ? theme.gold : 'rgba(8,28,22,.68)', null, 11);
    write(ctx, label, badge, { size: 13, color: !i ? theme.ink : theme.cream });
    const pose = peekPose(pile, r, i, elapsed);
    if (pose) {
      moving = true;
      ctx.save();
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.angle);
      ctx.scale(pose.width / width, pose.height / height);
      card(rect(-width / 2, -height / 2, width, height), c, { back: pose.back });
      ctx.restore();
    } else card(r, c, { selected: movable && picked === c.id });
    if (movable && !pose?.back) add(r, 'order-' + c.id, () => pick(c.id));
    if (!arrows) return;
    for (const delta of [-1, 1]) {
      const other = cards[i + delta];
      const left = delta < 0;
      const x = r.x + r.width / 2 + (left ? -44 : 0);
      btn(
        rect(x, bottom(r) + 6, 44, 44),
        (left ? 'left-' : 'right-') + c.id,
        left ? '‹' : '›',
        () => swap(c.id, other.id),
        { disabled: !other || !!pose?.back, fontSize: 21, round: true },
      );
    }
  });
  if (moving) invalidate();
  else ui.reveal = null;
  const hint = movable
    ? picked == null
      ? '点两张牌交换位置 · 仅你可见'
      : '再点另一张交换 · 点原牌取消'
    : cards.length === 1
      ? '牌堆只剩一张牌 · 仅你可见'
      : '从左到右依次摸牌 · 仅你可见';
  write(ctx, hint, rect(body.x, bottom(row) - 24, body.width, 23), {
    size: 13,
    color: theme.cream,
  });
  const primary = centered(footer, Math.min(238, footer.width * 0.72), footer.height);
  function confirm() {
    if (table.act('reorder', { order: cards.map((c) => c.id) })) {
      ui.pick = null;
      open(null);
    }
  }
  buttonsIn(
    primary,
    reorder
      ? [
          [
            'reorder',
            '确认顺序',
            confirm,
            { variant: 'mint', round: true, disabled: !cards.length || moving },
          ],
        ]
      : [['continue', '继续牌局', () => open(null), { variant: 'mint', round: true }]],
  );
}
module.exports = { drawTopCards };
