'use strict';

const { rect, centered, bottom } = require('../ui/layout.js');
const { box, clamp, theme } = require('../ui/theme.js');

// Engine depth counts from the next draw. The physical top of this stack is on the right.
function drawBombDepth({ ctx, view, body, footer, ui, controls, table, invalidate }) {
  const { buttonsIn, add, btn, card, write, open } = controls;
  const count = view.state.deck.length;
  const middle = Math.floor(count / 2);
  const serial = view.state.serial;
  const depth = ui.depth?.serial === serial ? clamp(ui.depth.value, 0, count) : middle;
  const set = (n) => {
    ui.depth = { serial, value: clamp(n, 0, count) };
    invalidate();
  };
  const mid = body.x + body.width / 2;
  const presets = rect(body.x + 4, body.y + 9, body.width - 8, 45);
  buttonsIn(presets, [
    ['last', '牌底', () => set(count), { selected: depth === count, disabled: !count }],
    [
      'mid',
      '中间',
      () => set(middle),
      { selected: count >= 2 && depth === middle, disabled: count < 2 },
    ],
    ['top', '牌顶', () => set(0), { selected: depth === 0 }],
  ]);

  const size = Math.min(84, Math.max(43, (body.height - 202) * 0.55));
  const h = size / 0.69;
  const stack = centered(
    rect(body.x, bottom(presets), body.width, body.height - 198),
    body.width - 32,
    h,
  );
  stack.y += 20;
  const step = (stack.width - size) / Math.max(1, count);
  const left = count ? stack.x : mid - size / 2;
  const ix = count - depth;
  const stride = Math.max(1, Math.ceil(count / 15));
  const draw = (i) => card(rect(left + i * step, stack.y, size, h), null, { back: true });
  for (let i = 0; i < ix; i += stride) draw(i);
  card(rect(left + ix * step, stack.y - 14, size, h), { type: 'bomb' }, { selected: true });
  for (let i = ix + 1; i <= count; i += stride) draw(i);
  if (depth > 1 && (depth - 1) % stride) draw(count);
  const track = rect(stack.x + size / 2, bottom(stack) + 16, stack.width - size, 6);
  const pos = depth ? (track.width * ix) / count : track.width;
  box(ctx, track, '#40362c', '#8c7652', 3, 1);
  if (pos > 0) box(ctx, { ...track, width: pos }, '#f7c663', null, 3);
  box(ctx, rect(track.x + pos - 9, track.y - 6, 18, 18), theme.gold, '#3d2515', 9, 2);
  if (count) {
    const setAt = (e) => set(Math.round(count * (1 - (e.x - track.x) / track.width)));
    add(rect(stack.x, stack.y - 21, stack.width, h + 60), 'bomb-depth', setAt, {
      kind: 'scroll',
      axis: 'x',
      inertia: false,
      scrollMax: () => count,
      scrollOffset: () => depth,
      onScroll: (_, e) => {
        if (e) setAt(e);
      },
    });
  }
  const where =
    depth === 0 ? '下一张' : depth === count ? '牌底' : '从牌顶数第 ' + (depth + 1) + ' 张';
  const position = rect(body.x + 5, bottom(body) - 80, body.width - 10, 45);
  btn({ ...position, width: 48 }, 'deeper', '‹', () => set(depth + 1), {
    round: true,
    disabled: depth >= count,
    fontSize: 22,
  });
  btn(
    { ...position, x: body.x + body.width - 53, width: 48 },
    'shallower',
    '›',
    () => set(depth - 1),
    { round: true, disabled: !depth, fontSize: 22 },
  );
  write(ctx, where, centered(position, position.width - 104, 34), { size: 16, color: theme.gold });
  write(
    ctx,
    count ? '拖动牌叠或按箭头微调，只有你知道位置' : '牌堆已空，炸弹将是唯一的一张牌',
    rect(body.x + 6, bottom(body) - 29, body.width - 12, 24),
    { size: 12, color: theme.cream },
  );
  buttonsIn(footer, [
    [
      'hide',
      '藏在第 ' + (depth + 1) + ' 张',
      () => {
        if (table.act('hide', { at: depth })) open(null);
      },
      { variant: 'primary', disabled: !view.canAct },
    ],
  ]);
}
module.exports = { drawBombDepth };
