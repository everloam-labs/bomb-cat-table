'use strict';

const { CARD_STOCKS, cardKind } = require('../core/card-meta.js');

const theme = Object.freeze({
  ink: '#231917', text: '#fff4d8', muted: '#d9cba4', gold: '#ffd86d',
  wood: '#89553a', woodHigh: '#b98357', woodLow: '#5a3426',
  felt: '#194e40', feltDeep: '#13352d', shadow: 'rgba(9, 30, 24, 0.502)',
  cream: '#fff2cf', highlight: 'rgba(255, 248, 222, 0.502)', danger: '#cc594a',
  primary: '#ffda77', primaryHigh: '#fff0af', primaryLow: '#a9742e',
  font: '"PingFang SC", -apple-system, sans-serif', fontLabel: 15, fontSmall: 12, fontTitle: 22,
  paper: {
    cat: ['#fffefb', '#f4efe4'], action: ['#fff9e6', '#f4e2b8'],
    defuse: ['#dcf6e6', '#bce2cc'], bomb: ['#302c2f', '#1b191c']
  },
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
module.exports = { clearShadow, theme, clamp, roundedRect, box, text, imageContain, stockFor };
