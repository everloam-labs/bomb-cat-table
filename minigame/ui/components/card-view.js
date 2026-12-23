'use strict';

const engine = require('../../core/engine.js');
const { cardKind, CODEX_GROUPS } = require('../../core/card-meta.js');
const { clearShadow, theme, clamp, box, roundedRect, text, stockFor, imageContain, gradient } = require('../theme.js');
const { rect, inset } = require('../layout.js');
const { createFrameLayer } = require('../frame-layer.js');
const { icon } = require('./icon.js');

function glyph(type, kind) {
  if (kind !== 'action') return kind;
  return CODEX_GROUPS.find(g => g.id !== 'all' && g.types.includes(type))?.id || 'paw';
}

function mixInk(a, b) {
  return 'rgb(' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * .56 +
    parseInt(b.slice(i, i + 2), 16) * .44)).join(',') + ')';
}

const inks = Object.create(null);
for (const type of engine.keys) {
  const kind = cardKind(type);
  const ink = kind === 'bomb' ? '#fff8ea' : kind === 'defuse' ? '#173729' : '#2c2223';
  inks[type] = { kind, ink, accent: mixInk(engine.C[type].color, ink), symbol: glyph(type, kind) };
}

function drawBack(ctx, inner, image, radius) {
  if (imageContain(ctx, image, inner)) return;
  box(ctx, inset(inner, 3), null, theme.gold, radius - 1, 1);
  icon(ctx, 'cat', 0, 0, Math.min(inner.width, inner.height) * .52, theme.gold);
}

function illustration(ctx, art, image, ink, stock) {
  ctx.save();
  // White paper in the source artwork picks up the room's warm stock.
  const tinted = ink.kind === 'bomb' || ink.kind === 'defuse';
  if (!tinted && 'globalCompositeOperation' in ctx) ctx.globalCompositeOperation = 'multiply';
  if (!imageContain(ctx, image, art)) {
    icon(ctx, ink.symbol, 0, art.y + art.height / 2, clamp(art.width * .36, 8, 44), ink.accent);
  } else if (tinted && ctx.createLinearGradient) {
    // Feather the coloured square print into the stock on all four edges.
    const clear = 'rgba(' + [1, 3, 5].map(i => parseInt(stock.faceStock.slice(i, i + 2), 16)).join(',') + ',0)';
    for (const vertical of [false, true]) {
      const shade = ctx.createLinearGradient(art.x, art.y, vertical ? art.x : -art.x,
        vertical ? art.y + art.height : art.y);
      shade.addColorStop(0, stock.faceStock);
      shade.addColorStop(.12, clear);
      shade.addColorStop(.88, clear);
      shade.addColorStop(1, stock.faceStock);
      ctx.fillStyle = shade;
      ctx.fillRect(art.x, art.y, art.width, art.height);
    }
  }
  ctx.restore();
}

function drawFace(ctx, local, options, stock, ink) {
  const { width: w, height: h, y: top } = local;
  const { type, image, indexOnly, compact } = options;
  const title = engine.name(type);
  const visible = Math.min(w, options.visibleWidth ?? w);
  const cx = (visible - w) / 2;
  ctx.fillStyle = gradient(ctx, top, h, stock.stockHi, stock.faceStock, stock.stockLow);
  ctx.fillRect(local.x, top, w, h);
  const edge = Math.min(w * .975, h * .69);
  illustration(ctx, rect(-edge / 2, top + h * .2, edge, edge), image, ink, stock);
  if (indexOnly) {
    const size = Math.min(15, visible * .74, h * .8 / title.length);
    const badge = rect(cx - size * .64, top + h * .055, size * 1.28, size * (title.length + .6));
    box(ctx, badge, stock.stockHi, stock.stockBorder, 3, .8);
    Array.from(title).forEach((ch, idx) => {
      text(ctx, ch, cx, badge.y + size * (idx + .8), { size, weight: 800, color: ink.ink });
    });
    return;
  }

  const showIcon = !compact && visible >= w * .82;
  const size = Math.min(22, w * (compact ? .16 : .17), visible * .89 / (title.length + (showIcon ? 1.15 : 0)));
  const y = top + h * .122;
  if (showIcon) icon(ctx, ink.symbol, cx - title.length * size / 2, y, size, ink.accent);
  text(ctx, title, cx + (showIcon ? size * .58 : 0), y,
    { color: ink.ink, size, weight: 900, maxWidth: visible * .91 });
  const mark = top + h * .903;
  ctx.globalAlpha *= .67;
  ctx.fillStyle = ink.accent;
  ctx.fillRect(-w * .23, mark, w * .135, .7);
  ctx.fillRect(w * .095, mark, w * .135, .7);
  icon(ctx, 'paw', 0, mark, w * .11, ink.accent);
}

// In a tightly overlapped packet only the bevel and gilt line are
// exposed. Paint those at native resolution, without resampling the entire
// hidden illustration or repeatedly darkening the edge with its shadow.
function drawBackEdge(ctx, area, angle) {
  const { width: w, height: h } = area;
  const r = clamp(w * 0.08, 3, 13);
  const local = rect(-w / 2, -h / 2, w, h);
  ctx.save();
  ctx.translate(area.x + w / 2, area.y + h / 2);
  if (angle) ctx.rotate(angle);
  box(ctx, local, '#111a34', '#c4a167', r, 1.3);
  ctx.restore();
}

function selectedLift(height, selected) {
  return selected ? clamp(height * .07, 3, 10) : 0;
}

function drawCard(ctx, area, options = {}) {
  const { type, back = false, selected = false, angle = 0, pressed = false } = options;
  // Do not consult any hidden face, even for shadows or a fallback placeholder.
  const kind = back ? 'back' : cardKind(type);
  const stock = back ? theme.cardBack : stockFor(type);
  const w = area.width, h = area.height;
  if (!(w > 4 && h > 4) || !stock) return { rect: area, kind, stock };
  const lift = selectedLift(h, selected);
  const local = rect(-w / 2, -h / 2, w, h);
  const r = clamp(w * .08, 3, 13);
  ctx.save();
  ctx.translate(area.x + w / 2, area.y + h / 2 - lift + (pressed ? 1.5 : 0));
  if (angle) ctx.rotate(angle);
  ctx.shadowColor = selected ? 'rgba(255,197,64,.7)' : stock.cardShadow;
  ctx.shadowBlur = selected ? 13 : 7;
  ctx.shadowOffsetY = 3;
  if (selected && !back) box(ctx, inset(local, -2), theme.gold, '#ffdc71', r + 2, 2.6);
  box(ctx, { ...local, y: local.y + stock.cutDepth }, stock.cutEdge, null, r);
  clearShadow(ctx);
  box(ctx, local, stock.faceStock, theme.ink, r, 1.4);
  const inner = inset(local, 1);
  roundedRect(ctx, inner, r - 1);
  ctx.clip();
  if (back) {
    drawBack(ctx, inner, options.backImage || (type == null ? options.image : null), r);
  } else {
    ctx.save();
    drawFace(ctx, local, options, stock, inks[type]);
    ctx.restore();
    box(ctx, inset(local, 2), null, stock.stockBorder, r - 1.5, .85);
    ctx.fillStyle = stock.laminate;
    ctx.fillRect(local.x + r, local.y + 1, w - 2 * r, 1);
  }
  ctx.restore();
  return { rect: rect(area.x, area.y - lift, w, h), kind, stock };
}

// In flight, only the position, angle and size change. Keep a single print
// of the deck back or the currently held face, including its shadow.
function createMovingCard(adapter, paintCard = drawCard) {
  const layer = createFrameLayer(adapter, { maxPixels: 384 * 1024, transparent: true });
  function paint(ctx, area, options, dpr, revision) {
    const { back, selected, angle } = options;
    // Forward only the deck artwork when projecting a hidden card.
    const face = back ? { back, selected, angle, backImage: options.backImage } : options;
    const width = back ? 124 : area.width;
    const height = back ? width / .69 : area.height;
    const pad = back ? 12 : 22;
    const bounds = { width: width + 2 * pad, height: height + 2 * pad, dpr };
    const lift = selectedLift(height, selected);
    const key = [back ? 'back' : options.type, selected, back ? '' : options.visibleWidth, revision].join(':');
    layer.paint(ctx, bounds, key, target => {
      if (target === ctx) return paintCard(ctx, area, face);
      paintCard(target, rect(pad, pad + lift, width, height), { ...face, angle: 0, pressed: false });
    }, (image, w, h) => {
      ctx.save();
      try {
        ctx.translate(area.x + area.width / 2, area.y + area.height / 2 - lift + (face.pressed ? 1.5 : 0));
        if (angle) ctx.rotate(angle);
        if (back) ctx.scale(area.width / width, area.height / height);
        ctx.drawImage(image, -w / 2, -h / 2, w, h);
      } finally {
        ctx.restore();
      }
    });
  }
  return { paint, release: layer.release };
}

// Reuse only visible local faces while the hand opens or the player picks
// cards from a long row. Pressed and selected cards keep their own shadow,
// lift and stacking order. Hit testing always uses the live hand IDs.
function drawHandFaces(ctx, { fronts, dpr, capacity, revision }, cards, width, height, card) {
  const pad = 12;
  const stride = Math.ceil((width + 2 * pad) * dpr);
  const rows = Math.ceil((height + 2 * pad) * dpr);
  const bounds = { width: (stride * (capacity ?? cards.length)) / dpr, height: rows / dpr, dpr };
  const single = cards.filter((item) => item.selected).length === 1;
  // A scrolling fan reuses slots as new cards appear at either edge.
  // The hand has a fixed order and can reuse its entire print at once.
  const stamp = ({ c, visibleWidth, indexOnly }) => [c.type, visibleWidth, indexOnly].join(':');
  const key = capacity ? [width, height, revision].join(':') : cards.map(stamp).join(',');
  function project(image) {
    cards.forEach(({ c, pose, visibleWidth, selected, pressed, indexOnly, slot }, i) => {
      const box = pose.rect;
      if (selected || (!image && box.width === width && box.height === height)) {
        card(box, c, { angle: pose.angle, visibleWidth, selected, pressed, indexOnly, moving: selected && single });
        return;
      }
      const x = -width / 2,
        y = -height / 2;
      ctx.save();
      try {
        ctx.translate(box.x + box.width / 2, box.y + box.height / 2 + (pressed ? 1.5 : 0));
        if (pose.angle) ctx.rotate(pose.angle);
        ctx.scale(box.width / width, box.height / height);
        if (image) {
          ctx.drawImage(
            image,
            (slot ?? i) * stride,
            0,
            stride,
            rows,
            x - pad,
            y - pad,
            stride / dpr,
            rows / dpr,
          );
        } else {
          card(rect(x, y, width, height), c, { visibleWidth, indexOnly });
        }
      } finally {
        ctx.restore();
      }
    });
  }
  if (!fronts) return project();
  fronts.paint(
    ctx,
    bounds,
    key,
    (target, saved = []) => {
      if (target === ctx) return project();
      cards.forEach((item, i) => {
        const { c, visibleWidth, indexOnly, slot = i } = item;
        const x = (stride * slot) / dpr;
        if (capacity) {
          const imprint = stamp(item);
          if (saved[slot] === imprint) return;
          saved[slot] = imprint;
          target.clearRect(x, 0, stride / dpr, bounds.height);
        }
        card(rect(x + pad, pad, width, height), c, { visibleWidth, indexOnly }, target);
      });
      return saved;
    },
    project,
  );
}

module.exports = { drawCard, drawBackEdge, createMovingCard, drawHandFaces };
