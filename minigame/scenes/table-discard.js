'use strict';

const rules = require('../core/engine.js');
const { discardLayout, spreadPose, smooth } = require('../core/spread-motion.js');
const { createFrameLayer } = require('../ui/frame-layer.js');
const { drawHandFaces } = require('../ui/components/card-view.js');
const { rect, centered, bottom } = require('../ui/layout.js');
const { box, clamp, theme } = require('../ui/theme.js');
const { icon } = require('../ui/components/icon.js');

// Reclaim offers each legal type once. Keep the exact engine ID for the
// eventual action and never coalesce duplicates in the public discard fan.
function reclaimChoices(table) {
  const options = new Map();
  for (const c of table.reclaimOptions()) {
    const item = options.get(c.type);
    if (item) item.count++;
    else options.set(c.type, { ...c, count: 1 });
  }
  return Array.from(options.values());
}

function layout(area, pile, count, reclaim) {
  if (!reclaim) return discardLayout(area.width, area.height, Math.max(66, pile.width), count);
  const width = Math.min(126, area.width * 0.28, (area.height - 56) * 0.48);
  const step = width + 10;
  const span = Math.max(0, count - 1) * step;
  const travel = Math.min(area.width - width - 26, span);
  return {
    width,
    step,
    size: { travel },
    overflow: span - travel,
    left: (area.width - travel) / 2,
    top: area.height / 2 + 20,
    space: 0,
  };
}

// Pin the newest card only while following the end. A reader partway
// through the row keeps the same face after a resize, update or detail view.
function readingPosition(arc, cards, fan, reclaim) {
  const { step, overflow } = fan;
  if (!arc.anchor) return reclaim ? 0 : overflow;
  const index = cards.findIndex((c) => c.id === arc.anchor.id);
  return clamp(((index < 0 ? arc.anchor.index : index) + arc.anchor.offset) * step, 0, overflow);
}

function pose(fan, x, progress, home) {
  const { size, width } = fan;
  const pickup = 0.3;
  if (progress < pickup) return spreadPose(size, 0, smooth(progress / pickup), home);
  const sweep = smooth((progress - pickup) / (1 - pickup));
  const target = clamp(x, 0, size.travel);
  const p = spreadPose(size, target, sweep);
  const over = x - target;
  p.x += Math.min(over, width * 1.5) * (over < 0 ? smooth(4 * sweep) : smooth(4 * sweep - 3));
  return p;
}

function discardReader(name, { view, table, controls, ui, adapter, invalidate, at, pile, input }) {
  const reclaim = name === 'reclaim';
  const { serial, discard } = view.state;
  const cards = reclaim ? reclaimChoices(table) : discard;
  const count = cards.length;
  const selected =
    reclaim && ui.pick?.serial === serial ? cards.find((c) => c.id === ui.pick.id) : null;
  const { add, write, card, open, show, btn } = controls;
  if (ui.arc?.mode !== name || ui.arc.round !== view.roundId)
    ui.arc = { mode: name, round: view.roundId, start: at };
  const arc = ui.arc;

  function fixed(ctx, host) {
    const area = centered(host, Math.min(526, host.width), host.height - (reclaim ? 66 : 0));
    area.y = host.y;
    const fan = layout(area, pile(), count, reclaim);
    if (reclaim) {
      write(ctx, '回收弃牌', rect(area.x, area.y + 3, area.width, 32), {
        size: 18,
        color: theme.gold,
      });
      const choice = selected ? '确认取回 · ' + rules.name(selected.type) : '选一张弃牌取回';
      const button = centered(
        rect(area.x, bottom(area), area.width, 60),
        Math.min(244, area.width - 24),
        46,
      );
      btn(
        button,
        'reclaim',
        choice,
        () => {
          if (selected && table.act('reclaim', { discardId: selected.id })) open(null);
        },
        { disabled: !selected || !view.canAct, variant: 'mint', round: true },
      );
    } else {
      const bar = centered(
        rect(area.x, area.y + fan.space, area.width, 40),
        Math.min(area.width - 12, fan.overflow ? 252 : 180),
        32,
      );
      box(ctx, bar, 'rgba(28,19,14,.94)', '#725333', 16, 1);
      icon(ctx, 'cards', bar.x + 17, bar.y + 16, 15, theme.gold);
      write(
        ctx,
        '弃牌堆 · ' + count + ' 张' + (fan.overflow ? '   左右滑动' : ''),
        rect(bar.x + 30, bar.y, bar.width - 92, 32),
        { size: 13, color: theme.cream },
      );
      write(ctx, '收起', rect(bar.x + bar.width - 55, bar.y, 48, 32), {
        size: 14,
        color: theme.gold,
      });
    }
    return { area, fan };
  }

  function drawGrid(ctx, { area, fan }, media) {
    const { width, step, overflow, size } = fan;
    const height = width / 0.69;
    const x = readingPosition(arc, cards, fan, reclaim);
    const progress = arc.closing
      ? clamp(arc.closing.level - (at - arc.closing.at) / 430, 0, 1)
      : view.prefs.reduced || reclaim || arc.moved
        ? 1
        : clamp((at - arc.start) / 660, 0, 1);
    if (arc.closing && !progress) return open(null);
    if (progress < 1 || arc.closing) invalidate();
    function close() {
      if (reclaim) return;
      if (view.prefs.reduced || !progress || arc.closing) open(null);
      else arc.closing = { level: progress, at };
    }
    const scroll = {
      kind: 'scroll',
      axis: 'x',
      reverseVertical: !reclaim,
      scrollMax: () => overflow,
      scrollOffset: () => x,
      onScroll(value) {
        arc.moved = true;
        arc.closing = null;
        const index = Math.floor(value / step);
        arc.anchor =
          !reclaim && value >= overflow - 1
            ? undefined
            : { index, id: cards[index]?.id, offset: value / step - index };
      },
    };
    add(area, 'cards-scroll', close, scroll);
    if (!reclaim) add(rect(area.x, area.y + fan.space, area.width, 42), 'close', close,scroll);
    const margin = width * 1.6;
    const start = Math.max(0, Math.ceil((x - margin) / step));
    const end = Math.min(count, Math.floor((x + size.travel + margin) / step) + 1);
    const capacity = Math.min(count, Math.ceil((size.travel + 2 * margin) / step) + 1);
    const stock = pile();
    const left = area.x + fan.left,
      top = area.y + fan.top;
    const home = {
      x: stock.x + stock.width / 2 - left,
      y: stock.y + stock.height / 2 - top,
      angle: 0,
      zoom: stock.width / width,
    };
    const faces = [];
    for (let i = start; i < end; ++i) {
      const c = cards[i],
        offset = i * step - x;
      const chosen = selected?.id === c.id;
      const p = reclaim
        ? { x: offset, y: chosen ? -8 : 0, zoom: 1, angle: 0 }
        : pose(fan, offset, progress, home);
      const w = width * p.zoom,
        h = height * p.zoom;
      const box = rect(left + p.x - w / 2, top + p.y - h / 2, w, h);
      const indexed = step < width * 0.95 && i !== count - 1;
      faces.push({
        c,
        slot: i % capacity,
        pose: { rect: box, angle: (p.angle * Math.PI) / 180 },
        selected: chosen,
        indexOnly: indexed,
        visibleWidth: indexed ? step : width,
        pressed: input.state.pressedId === 'modal-card-' + c.id,
      });
      const x0 = Math.max(area.x, box.x),
        x1 = Math.min(area.x + area.width, box.x + (indexed ? step : w));
      const y0 = Math.max(area.y, box.y),
        y1 = Math.min(bottom(area), bottom(box));
      if (x1 <= x0 || y1 <= y0) continue;
      add(
        rect(x0, y0, x1 - x0, y1 - y0),
        'modal-card-' + c.id,
        () => {
          if (reclaim) {
            ui.pick = chosen ? null : { id: c.id, serial };
            invalidate();
          } else if (!arc.closing) {
            arc.moved = true;
            show(c.type);
          }
        },
        { ...scroll, scrollParent: 'cards-scroll' },
      );
    }
    if (!ui.rows)
      ui.rows = {
        kind: name,
        ...createFrameLayer(adapter, {
          maxPixels: 2 * 1024 * 1024,
          incremental: true,
          transparent: true,
        }),
      };
    ctx.save();
    ctx.beginPath();
    ctx.rect(area.x, area.y, area.width, area.height);
    ctx.clip();
    const dpr = Math.min(2, ctx.getTransform?.()?.a || 2);
    drawHandFaces(
      ctx,
      { fronts: ui.rows, dpr, capacity, revision: media?.revision },
      faces,
      width,
      height,
      card,
    );
    if (reclaim)
      for (const face of faces) {
        if (face.c.count === 1) continue;
        const r = face.pose.rect;
        const tag = rect(r.x + r.width - 38, bottom(r) - 31 - (face.selected ? 10 : 0), 32, 21);
        box(ctx, tag, theme.ink, theme.gold, 10, 1);
        write(ctx, '×' + face.c.count, tag, { size: 12, color: theme.gold });
      }
    ctx.restore();
  }
  function frameKey(pressed) {
    return [serial, count, view.canAct, selected?.id, pressed === 'reclaim'].join(':');
  }
  return { cards, fixed, drawGrid, frameKey, onDesk: true };
}
module.exports = { discardReader };
