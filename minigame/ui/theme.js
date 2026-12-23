'use strict';

const { CARD_STOCKS, cardKind } = require('../core/card-meta.js');

const theme = Object.freeze({
  ink: '#231917', text: '#fff4d8', muted: '#d9cba4', gold: '#ffd86d',
  wood: '#89553a', woodHigh: '#b98357', woodLow: '#5a3426',
  felt: '#194e40', feltDeep: '#13352d', shadow: 'rgba(9, 30, 24, 0.502)',
  cream: '#fff2cf', highlight: 'rgba(255, 248, 222, 0.502)', danger: '#cc594a',
  primary: '#ffda77', primaryHigh: '#fff0af', primaryLow: '#a9742e',
  font: '"PingFang SC", -apple-system, sans-serif', fontLabel: 15, fontSmall: 12, fontTitle: 22,
  radius: 13, minTouch: 44, cardStocks: CARD_STOCKS,
  cardBack: Object.freeze({ faceStock: '#13352d', cutEdge: '#113526', cardShadow: 'rgba(9, 30, 24, 0.502)', cutDepth: 2 }),
});

function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }

function roundedRect(ctx, { x, y, width, height }, radius = theme.radius) {
  const r = clamp(radius, 0, Math.min(width, height) / 2);
  const right = x + width, bottom = y + height;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(right - r, y);
  ctx.quadraticCurveTo(right, y, right, y + r);
  ctx.lineTo(right, bottom - r);
  ctx.quadraticCurveTo(right, bottom, right - r, bottom);
  ctx.lineTo(x + r, bottom);
  ctx.quadraticCurveTo(x, bottom, x, bottom - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function box(ctx, rect, fill, stroke, radius = theme.radius, lineWidth = 2) {
  roundedRect(ctx, rect, radius);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
}

function text(ctx, value, x, y, options = {}) {
  if (value == null || value === '') return;
  const { size = theme.fontLabel, color = theme.text, align = 'center',
    maxWidth, weight = 600 } = options;
  ctx.font = weight + ' ' + size + 'px ' + theme.font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  if (Number.isFinite(maxWidth) && maxWidth > 0) ctx.fillText(String(value), x, y, maxWidth);
  else ctx.fillText(String(value), x, y);
}

function writeBox(ctx, value, area, { color = '#f6e2af', size = 14, weight = 700, align = 'center' } = {}) {
  if (!area || area.width <= 0) return;
  const x = align === 'left' ? area.x : area.x + area.width / 2;
  ctx.save();
  text(ctx, value, x, area.y + area.height / 2, { color, size, weight, align, maxWidth: area.width });
  ctx.restore();
}

function gradient(ctx, y, height, ...stops) {
  const fill = ctx.createLinearGradient?.(0, y, 0, y + height);
  if (!fill) return stops[0];
  stops.forEach((color, i) => fill.addColorStop(i / (stops.length - 1), color));
  return fill;
}

function imageCover(ctx, image, region, anchorX = .5, anchorY = .5) {
  if (!image) return false;
  const w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
  if (!(w > 0 && h > 0)) return false;
  const scale = Math.max(region.width / w, region.height / h);
  const sw = region.width / scale, sh = region.height / scale;
  ctx.drawImage(image, (w - sw) * anchorX, (h - sh) * anchorY, sw, sh,
    region.x, region.y, region.width, region.height);
  return true;
}

function imageContain(ctx, image, rect) {
  if (!image) return false;
  const width = image.naturalWidth || image.width, height = image.naturalHeight || image.height;
  if (!(width > 0 && height > 0)) return false;
  const scale = Math.min(rect.width / width, rect.height / height);
  const w = width * scale, h = height * scale;
  ctx.drawImage(image, rect.x + (rect.width - w) / 2, rect.y + (rect.height - h) / 2, w, h);
  return true;
}

function stockFor(type) { return CARD_STOCKS[cardKind(type)]; }
function clearShadow(ctx) {
  ctx.shadowColor = 'rgba(0, 0, 0, 0)';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}
module.exports = { gradient, imageCover, clearShadow, theme, clamp, roundedRect, box, text, writeBox, imageContain, stockFor };
