'use strict';

const engine = require('../../core/engine.js');
const { cardKind } = require('../../core/card-meta.js');
const { theme, clamp, box, roundedRect, text, stockFor, imageContain } = require('../theme.js');
const { rect } = require('../layout.js');

// Four small painted category marks; card names, per-card ink and stock choice come from core.
function mark(ctx, kind, x, y, size, ink) {
  const s = size / 2;
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1, size * 0.135);
  ctx.beginPath();
  if (kind === 'cat') {
    ctx.moveTo(x - s, y + s * 0.63); ctx.lineTo(x - s, y - s);
    ctx.lineTo(x - s * 0.32, y - s * 0.32); ctx.lineTo(x + s * 0.32, y - s * 0.32);
    ctx.lineTo(x + s, y - s); ctx.lineTo(x + s, y + s * 0.63);
    ctx.quadraticCurveTo(x, y + s * 1.5, x - s, y + s * 0.63);
  } else if (kind === 'defuse') {
    ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x + s * 1.7, y + s, x, y + s);
    ctx.quadraticCurveTo(x - s * 1.7, y + s, x, y - s);
  } else if (kind === 'bomb') {
    ctx.arc(x - s * 0.15, y + s * 0.15, s * 0.65, 0, Math.PI * 2);
    ctx.moveTo(x + s * 0.2, y - s * 0.4); ctx.lineTo(x + s * 0.76, y - s);
  } else {
    ctx.moveTo(x + s * 0.35, y - s); ctx.lineTo(x - s * 0.72, y + s * 0.15);
    ctx.lineTo(x - s * 0.03, y + s * 0.15); ctx.lineTo(x - s * 0.35, y + s);
    ctx.lineTo(x + s * 0.72, y - s * 0.1); ctx.lineTo(x + s * 0.03, y - s * 0.1);
    ctx.closePath();
  }
  ctx.stroke();
}

function drawCard(ctx, area, options = {}) {
  const { type, back = false, selected = false, angle = 0, pressed = false, indexOnly = false } = options;
  // Concealed cards can share art, but must never reuse a face's ink, label or edge.
  const kind = back ? 'back' : cardKind(type);
  const stock = back ? theme.cardBack : stockFor(type);
  const image = back ? (options.backImage || (type == null ? options.image : null)) : options.image;
  const w = area.width, h = area.height;
  if (!(w > 4 && h > 4) || !stock) return { rect: area, kind, stock };
  const lift = selected ? clamp(h * 0.07, 3, 10) : 0;
  const cy = area.y + h / 2 - lift + (pressed ? 1.5 : 0);
  const cx = area.x + w / 2;
  const local = rect(-w / 2, -h / 2, w, h);
  const r = clamp(w * 0.08, 3, 13);
  ctx.save();
  ctx.translate(cx, cy);
  if (angle) ctx.rotate(angle);
  const depth = stock.cutDepth || 2;
  if (selected && !back) {
    box(ctx, rect(local.x - 2.5, local.y - 2.5, w + 5, h + 5), null, '#ffd278', r + 2, 2.6);
  }
  box(ctx, rect(local.x + 0.6, local.y + depth + 2, w, h), stock.cardShadow || theme.shadow, null, r);
  box(ctx, rect(local.x, local.y + depth, w, h), stock.cutEdge, theme.ink, r, 1);
  box(ctx, local, stock.faceStock, theme.ink, r, 2);
  roundedRect(ctx, rect(local.x + 1, local.y + 1, w - 2, h - 2), r - 1);
  ctx.clip();
  if (back) {
    if (!imageContain(ctx, image, rect(local.x + 1, local.y + 1, w - 2, h - 2))) {
      box(ctx, rect(local.x + 5, local.y + 5, w - 10, h - 10), null, theme.gold, r - 1, 1);
      const d = Math.min(w, h) * 0.24;
      ctx.beginPath(); ctx.moveTo(0, -d * 1.4); ctx.lineTo(d, 0);
      ctx.lineTo(0, d * 1.4); ctx.lineTo(-d, 0); ctx.closePath();
      ctx.strokeStyle = theme.gold; ctx.lineWidth = 1.5; ctx.stroke();
    }
  } else {
    const info = engine.C[type];
    const title = engine.name(type) || '？';
    const strip = clamp(Math.round(h * 0.2), 14, 32);
    const ink = kind === 'bomb' ? theme.cream : theme.ink;
    ctx.fillStyle = stock.stockHi;
    ctx.fillRect(local.x, local.y, w, strip);
    ctx.fillStyle = stock.stockBorder;
    ctx.fillRect(local.x, local.y + strip - 1, w, 1);
    ctx.fillStyle = stock.laminate;
    ctx.fillRect(local.x + 1, local.y + 1, w - 2, 1);
    if (indexOnly) {
      mark(ctx, kind, local.x + w / 2, local.y + strip / 2, Math.min(11, w * 0.59), ink);
      const chars = Array.from(title).slice(0, 4);
      chars.forEach((ch, idx) => {
        text(ctx, ch, 0, local.y + strip + 10 + idx * 12, { size: 11, weight: 800, color: ink, maxWidth: w - 3 });
      });
    } else {
      const inset = clamp(w * 0.055, 2, 6);
      const picture = rect(local.x + inset, local.y + strip + 1, w - 2 * inset, h - strip - inset - 1);
      const markSize = clamp(w * 0.11, 6, 13);
      const startX = local.x + inset + markSize + 4;
      mark(ctx, kind, local.x + inset + markSize / 2 + 1, local.y + strip / 2, markSize, ink);
      text(ctx, title, startX, local.y + strip / 2, {
        color: ink, align: 'left', size: clamp(w * 0.15, 7, 17), weight: 800,
        maxWidth: Math.max(1, w - 2 * inset - markSize - 5)
      });
      ctx.save();
      box(ctx, picture, stock.artMat, stock.artKeyline, r - 1, 1);
      roundedRect(ctx, picture, r - 1); ctx.clip();
      if (!imageContain(ctx, image, picture)) {
        mark(ctx, kind, 0, picture.y + picture.height / 2, clamp(w * 0.27, 8, 26), kind === 'bomb' ? theme.cream : (info?.color || theme.ink));
      }
      ctx.restore();
    }
    ctx.fillStyle = stock.stockLow;
    ctx.fillRect(local.x + 1, local.y + h - 2, w - 2, 1);
    // Subtle diagonal laminate sheen matching dist/style.css .card::after
    ctx.save();
    ctx.globalAlpha = selected ? 0.14 : 0.065;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(local.x + w * 0.12, local.y);
    ctx.lineTo(local.x + w * 0.42, local.y);
    ctx.lineTo(local.x + w * 0.08, local.y + h);
    ctx.lineTo(local.x - w * 0.18, local.y + h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  return { rect: rect(area.x, area.y - lift, w, h), kind, stock };
}

module.exports = { drawCard };
