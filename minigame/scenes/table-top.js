'use strict';

const { rect, centered, bottom } = require('../ui/layout.js');
const { peekPose } = require('../fx/deal.js');
const { box, clamp, theme } = require('../ui/theme.js');

// Paint the dragged face last. Neighbours slide into the empty slot, but
// keep the original hit regions until the finger actually leaves the glass.
function paintRow({ ctx, at, ui, input, view, cards, row, width, height, pitch, controls,
  movable, picked, pick, swap, elapsed, pile, invalidate }) {
  const { card, add } = controls;
  const gesture = input.state.drag;
  const from = movable && gesture ? cards.findIndex(c => gesture.id === 'order-' + c.id) : -1;
  const destination = (i, dx) => clamp(Math.round(i + dx / pitch), 0, cards.length - 1);
  const to = from < 0 ? -1 : destination(from, gesture.dx);
  const serial = view.state.serial;
  const reduced = view.prefs.reduced;
  if (ui.slide?.serial !== serial || ui.slide?.roundId !== view.roundId || ui.slide.pitch !== pitch)
    ui.slide = { serial, roundId: view.roundId, pitch, poses: new Map() };
  const poses = ui.slide.poses;
  let lifted, turning = false;
  cards.forEach((c, i) => {
    const r = rect(row.x + i * pitch, row.y + 32, width, height);
    const pose = peekPose(pile, r, i, elapsed);
    if (pose) {
      turning = true;
      ctx.save();
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.angle);
      ctx.scale(pose.width / width, pose.height / height);
      card(rect(-width / 2, -height / 2, width, height), c, { back: pose.back });
      ctx.restore();
    } else {
      const held = i === from;
      const shift = i > from && i <= to ? -1 : i < from && i >= to ? 1 : 0;
      const target = i + shift;
      const previous = poses.get(c.id);
      const x = held ? clamp(i + gesture.dx / pitch, -0.06, cards.length - 0.94) : target;
      const y = held ? clamp(gesture.dy * 0.2, -8, 14) - 5 : 0;
      const angle = held && !reduced ? gesture.angle * 0.32 : 0;
      // Retarget the glide from the last painted position, including on cancellation.
      const mix = !previous || held || reduced ? 1 : 1 - Math.exp(-(at - previous.at) / 42);
      const ease = (start, end) => mix === 1 || Math.abs(start - end) < 0.004 ? end : start + (end - start) * mix;
      const point = {
        x: ease(previous?.x, x),
        y: ease(previous?.y, y),
        angle: ease(previous?.angle, angle),
        at,
      };
      poses.set(c.id, point);
      if (point.x !== x || point.y !== y || point.angle !== angle) invalidate();
      const drawn = { ...r, x: row.x + point.x * pitch, y: r.y + point.y };
      if (held) lifted = () => card(drawn, c, { selected: true, angle, moving: true });
      else card(drawn, c, { selected: from < 0 && movable && picked === c.id, angle: point.angle });
    }
    if (movable && !pose?.back) add(r, 'order-' + c.id, () => pick(c.id), {
      kind: 'drag',
      onRelease({ dx }) {
        const insert = destination(i, dx);
        if (insert !== i) swap(c.id, { insert });
      },
    });
  });
  lifted?.();
  if (turning) invalidate();
  else ui.reveal = null;
  return turning;
}

function drawTopCards(options) {
  const { ctx, at, pile, input, view, body, footer, controls, table, reorder, ui, invalidate } = options;
  const { write, add, buttonsIn, open } = controls;
  const { state, ordering } = view;
  const top = reorder ? (state.pending?.top ?? []) : state.p[0].known;
  const cards = ordering.length === top.length && reorder
    ? ordering.map((id) => top.find((c) => c.id === id))
    : top;
  const reveal = ui.reveal;
  const elapsed = pile && !view.prefs.reduced && reveal && reveal.serial === state.serial
    ? at - reveal.at
    : Infinity;
  const movable = reorder && cards.length > 1;
  const picked = ui.pick?.serial === state.serial ? ui.pick.id : null;
  const gap = 9;
  const available = (body.width + gap) / Math.max(1, cards.length) - gap;
  const width = Math.min(142, available, (body.height - 68) * 0.69);
  const pitch = width + gap;
  const height = width / 0.69;
  const row = centered(body, pitch * cards.length - gap, height + 68);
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
  cards.forEach((_, i) => {
    const badge = centered(rect(row.x + i * pitch, row.y, width, 22), Math.min(width, 76), 22);
    const label = i === 0 ? '下一张' : '第 ' + (i + 1) + ' 张';
    box(ctx, badge, !i ? theme.gold : 'rgba(8,28,22,.68)', null, 11);
    write(ctx, label, badge, { size: 13, color: !i ? theme.ink : theme.cream });
  });
  const moving = paintRow({ ...options, cards, row, width, height, pitch, movable, picked, pick, swap, elapsed });
  const hint = movable
    ? picked == null ? '拖动排序，也可点两张牌交换' : '再点另一张交换 · 点原牌取消'
    : cards.length === 1 ? '牌堆只剩一张牌 · 仅你可见' : '从左到右依次摸牌 · 仅你可见';
  write(ctx, hint, rect(body.x, bottom(row) - 24, body.width, 23), { size: 13, color: theme.cream });
  if (!reorder) {
    add(body, 'peek-cards', () => open(null));
    write(ctx, '轻点牌面收起', footer, { size: 14, color: theme.gold });
    add(footer, 'continue', () => open(null));
    return;
  }
  function confirm() {
    if (table.act('reorder', { order: cards.map((c) => c.id) })) {
      ui.pick = ui.slide = null;
      open(null);
    }
  }
  buttonsIn(centered(footer, Math.min(238, footer.width * 0.72), footer.height), [
    ['reorder', '确认顺序', confirm,
      { variant: 'mint', round: true, disabled: !cards.length || moving || !!input.state.drag }],
  ]);
}
module.exports = { drawTopCards };
