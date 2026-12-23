'use strict';

const { rect, centered, bottom } = require('../ui/layout.js');
const { box, clamp, theme } = require('../ui/theme.js');
const { drawBackEdge } = require('../ui/components/card-view.js');
const { spreadPose, smooth } = require('../core/spread-motion.js');

// A continuous gap exposes the inserted face even in a densely packed fan.
// Both edges stay anchored when the gap shrinks at the top or bottom.
function drawFan({ ctx, card, stack, size, count, slot, open }) {
  const travel = stack.width - size;
  const shape = { compact: true, travel, width: size, start: travel / 2, stockY: 0, scale: 1 };
  const space = Math.max(0, Math.min(size * 0.46, travel * 0.23) - travel / Math.max(1, count));
  const left = space * smooth(slot);
  const right = space * smooth(count - slot);
  const step = (travel - left - right) / Math.max(1, count);
  function print(offset, bomb, next) {
    const p = spreadPose(shape, offset, open);
    const angle = p.angle * Math.PI / 180;
    const lift = bomb && count ? size * 0.31 * smooth(open) : 0;
    const r = rect(stack.x + p.x + Math.sin(angle) * lift,
      stack.y + p.y - Math.cos(angle) * lift, size, stack.height);
    if (next != null && next - offset < size * 0.075) drawBackEdge(ctx, r, angle);
    else card(r, bomb ? { type: 'bomb' } : null, { back: !bomb, moving: true, selected: bomb, angle });
  }
  // Preserve all slots and both printed ends of the gap. The crossing
  // back also gets its full illustration as soon as it clears its neighbour.
  const index = Math.round(slot);
  function offset(i) {
    const side = clamp(i + 1 - slot, 0, 1);
    return (i + side) * step + side * (left + right);
  }
  function packet(start, end) {
    for (let i = start; i < end; ++i)
      print(offset(i), false, i + 1 < end ? offset(i + 1) : null);
  }
  packet(0, index);
  print(slot * step + left, true);
  packet(index, count);
}

// The physical top of the stack is on the right. A broad drag on the
// faces reaches any slot. The depth caption moves one card per 18 pixels.
function drawBombDepth({ ctx, at, view, body, footer, ui, controls, table, invalidate }) {
  const { buttonsIn, add, card, write, open } = controls;
  const count = view.state.deck.length;
  const { serial } = view.state;
  if (ui.depth?.serial !== serial || ui.depth.round !== view.roundId) {
    const value = Math.floor(count / 2);
    ui.depth = { serial, round: view.roundId, value, slot: count - value, start: at, updated: at };
  }
  const draft = ui.depth;
  const depth = clamp(draft.value, 0, count);
  const set = (n) => {
    draft.value = clamp(n, 0, count);
    invalidate();
  };
  const size = Math.min(108, body.width * 0.31, (body.height - 88) / 2.25);
  const height = size / 0.69;
  const fan = rect(body.x, body.y, body.width, body.height - 87);
  const stack = centered(fan, Math.min(body.width - 22, size * (1 + count * 0.56)), height);
  stack.y += size * 0.26;
  const slot = count - depth;
  const reduced = view.prefs.reduced;
  const progress = reduced ? 1 : smooth((at - draft.start) / 450);
  const gap = slot - draft.slot;
  draft.slot = reduced || Math.abs(gap) < 0.02 ? slot : slot - gap * Math.exp(-(at - draft.updated) / 38);
  draft.updated = at;
  drawFan({ ctx, card, stack, size, count, slot: draft.slot, open: progress });
  if (progress < 1 || draft.slot !== slot) invalidate();

  const precision = rect(body.x, bottom(fan) + 8, body.width, 50);
  if (count) {
    const left = stack.x + size / 2, travel = stack.width - size;
    const setAt = ({ x }) => set(count - Math.round(count * (x - left) / travel));
    const drag = {
      kind: 'scroll',
      axis: 'x',
      inertia: false,
      scrollMax: () => count,
      scrollOffset: () => depth,
    };
    add(fan, 'bomb-depth', setAt, { ...drag, onScroll: (_, e) => setAt(e) });
    add(precision, 'bomb-fine', undefined, {
      ...drag,
      onScroll: (_, { startValue, dx }) => set(startValue - Math.round(dx / 18)),
    });
    const mark = rect(fan.x + 8, bottom(fan) + 1, fan.width - 16, 2);
    box(ctx, mark, 'rgba(233,217,137,.38)', null, 1);
    box(ctx, rect(mark.x + mark.width * slot / count - 4, mark.y - 3, 8, 8), theme.gold, null, 4);
    for (const edge of [0, 1]) {
      const r = rect(body.x + edge * (body.width - 48), precision.y, 48, precision.height);
      write(ctx, edge ? '牌顶' : '牌底', r, { size: 13, color: theme.cream });
      add(r, edge ? 'top' : 'last', () => set(edge ? 0 : count));
    }
  }
  write(ctx, '从顶数第 ' + (depth + 1) + ' / ' + (count + 1) + ' 张',
    centered(precision, body.width - 100, 34), { size: 15, color: theme.gold });
  write(ctx, count ? '拖动选位置 · 横滑数字逐张微调' : '牌堆已空，炸弹将是唯一的一张牌',
    rect(body.x, bottom(body) - 29, body.width, 23), { size: 13, color: theme.cream });
  buttonsIn(centered(footer, Math.min(238, footer.width), footer.height), [
    ['hide', '藏在第 ' + (depth + 1) + ' 张', () => {
      if (table.act('hide', { at: depth })) open(null);
    }, { variant: 'mint', round: true, disabled: !view.canAct }],
  ]);
}
module.exports = { drawBombDepth };
