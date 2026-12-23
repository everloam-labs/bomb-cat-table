'use strict';

const rules = require('../core/engine.js');
const { theme, box } = require('../ui/theme.js');
const { rect, inset, contains } = require('../ui/layout.js');
const { icon } = require('../ui/components/icon.js');
const { label } = require('./table-view.js');

function anchor(plane, seat) {
  if (!seat) return { x: plane.actions.x + 16, y: plane.actions.y - 6 };
  const r = plane.seats[seat];
  return { x: r.x + r.width / 2, y: plane.lane };
}

function publicRoute(plane, source, target) {
  const a = anchor(plane, source);
  const b = anchor(plane, target);
  if (source && target) {
    const dip = Math.max(
      0,
      Math.min(60, Math.abs(a.x - b.x) * 0.38, 2 * (plane.captionY - plane.lane - 5)),
    );
    return { a, b, cx: (a.x + b.x) / 2, cy: plane.lane + dip };
  }
  // Follow the edge of the felt for an action to or from the local seat.
  const self = source ? b : a;
  const span = Math.abs(b.x - a.x);
  const radius = Math.min(21, span * 0.68, plane.captionY - plane.lane + 4);
  if (span < 4) return { a, b, cx: a.x, cy: (a.y + b.y) / 2 };
  const corner = { x: self.x + radius, y: plane.lane };
  const side = { x: self.x, y: plane.lane + radius };
  return {
    a,
    b,
    cx: self.x,
    cy: plane.lane,
    start: source ? corner : side,
    end: source ? side : corner,
  };
}

function trajectory(ctx, { a, b, cx, cy, start, end }, color, muted) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  if (start) ctx.lineTo(start.x, start.y);
  ctx.quadraticCurveTo(cx, cy, end?.x ?? b.x, end?.y ?? b.y);
  if (end) ctx.lineTo(b.x, b.y);
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(32,19,12,.6)';
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  if (muted) ctx.setLineDash?.([5, 6]);
  ctx.stroke();
  ctx.setLineDash?.([]);
  ctx.translate(b.x, b.y);
  ctx.rotate(Math.atan2(b.y - cy, b.x - cx));
  ctx.beginPath();
  ctx.moveTo(-10, -4);
  ctx.lineTo(0, 0);
  ctx.lineTo(-10, 4);
  ctx.stroke();
  ctx.restore();
}

function mark(ctx, face, color, chosen) {
  const ring = inset(rect(face.x, face.y, face.width, face.width), -3);
  box(ctx, ring, null, color, face.width * 0.28 + 4, chosen ? 3 : 1.5);
  if (!chosen) return;
  box(ctx, rect(face.x + face.width - 13, face.y - 6, 21, 21), color, theme.ink, 11, 1.4);
  icon(ctx, 'check', face.x + face.width - 3, face.y + 4, 15, theme.ink);
}

function publicTarget(ctx, plane, s) {
  const action = s.pending;
  if (!action || !['reaction', 'favor'].includes(s.phase) || !rules.needsTarget(action.key)) return;
  const { source, target, negated } = action;
  if (source === target || !plane.seats[source] || !plane.seats[target]) return;
  const color = negated ? '#b9b6ad' : '#ffb055';
  trajectory(ctx, publicRoute(plane, source, target), color, negated);
  if (target) mark(ctx, plane.seats[target], color, !negated);
}

function seatBox(plane, i) {
  const face = plane.seats[i];
  const width = Math.min(plane.step, 98);
  return rect(face.x + (face.width - width) / 2, face.y - 4, width, face.height + 29);
}

function hitTarget(plane, targets, point) {
  return targets.find((i) => contains(seatBox(plane, i), point.x, point.y));
}

// A tap on an eligible seat enters the existing private confirmation stage.
// The lit seats also receive a hand card dragged all the way to a player.
function pointAtSeats({ ctx, plane, controls, view, table, input, drag }) {
  if (!view.canAct) return;
  const moving = input.state.drag;
  const aiming = moving && !moving.released && drag && !drag.reason;
  const giving = aiming && drag.gift;
  if (!giving && view.state.phase !== 'turn') return;
  const key = aiming ? drag.key : view.selected.length ? table.selectionKey() : null;
  if (!giving && (!key || !rules.needsTarget(key))) return;
  const targets = aiming ? drag.targets : table.allowedTargets(key);
  const at = aiming ? hitTarget(plane, targets, moving) : undefined;
  for (const i of targets) {
    const active = i === at || input.state.pressedId === 'target-' + i;
    mark(ctx, plane.seats[i], active ? theme.gold : '#8df3bf', active);
    if (!aiming) controls.add(seatBox(plane, i), 'target-' + i, () => {
      if (table.pickTarget(i)) controls.open(key === 'triple' ? 'wanted' : 'target');
    });
  }
  if (at !== undefined) trajectory(ctx, publicRoute(plane, 0, at), theme.gold, false);
}

function chooseTarget({ ctx, plane, controls, view, table, input }) {
  const { write, add, buttonsIn, open } = controls;
  const { state: s, target } = view;
  const { actions, arena, seats } = plane;
  const key = table.selectionKey();
  const targets = table.allowedTargets(key);
  const focused = targets.find((i) => input.state.pressedId === 'target-' + i) ?? target;
  const mid = actions.x + actions.width / 2;
  add(arena, 'leave-target', () => open(null));
  for (const i of targets) {
    const face = seats[i];
    const r = seatBox(plane, i);
    mark(ctx, face, focused === i ? theme.gold : '#8df3bf', focused === i);
    add(r, 'target-' + i, () => table.pickTarget(i));
  }
  if (targets.includes(focused))
    trajectory(ctx, publicRoute(plane, 0, focused), theme.gold, false);
  const prompt = focused == null ? '点头像选择对手' : '目标  ·  ' + label(s, focused);
  const w = Math.min(334, actions.width - 8);
  const strip = rect(mid - w / 2, actions.y, w, 40);
  box(ctx, strip, '#221710', '#b98953', 18, 1);
  write(ctx, rules.name(key) + '   ' + prompt, inset(strip, 8, 0), { size: 15, color: theme.gold });
  buttonsIn(rect(strip.x, strip.y + 47, w, 50), [
    ['back', '返回选牌', () => open(null)],
    [
      'confirm',
      '确认目标',
      () => {
        if (key === 'triple') open('wanted');
        else if (table.playSelection()) open(null);
      },
      { variant: 'primary', disabled: !targets.includes(target) || !view.canAct },
    ],
  ]);
}

module.exports = { chooseTarget, hitTarget, pointAtSeats, publicTarget, publicRoute };
