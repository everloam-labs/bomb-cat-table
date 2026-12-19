'use strict';

const { CARD_STOCKS, cardKind } = require('../core/card-meta.js');

const theme = Object.freeze({
  ink: '#231917', text: '#fff4d8', muted: '#d9cba4', gold: '#ffd86d',
  wood: '#503528', woodHigh: '#6b4935', woodLow: '#322019',
  felt: '#31594a', feltDeep: '#19382e', shadow: '#091e1880',
  cream: '#fff2cf', highlight: '#fff8de80', danger: '#cc594a',
  primary: '#ffc04e', primaryHigh: '#ffe59a', primaryLow: '#8c521c',
  font: 'sans-serif', fontLabel: 15, fontSmall: 12, fontTitle: 22,
  radius: 13, minTouch: 44, cardStocks: CARD_STOCKS,
  cardBack: Object.freeze({ faceStock: '#132e25', cutEdge: '#2c2a3c', cardShadow: '#0019218c', cutDepth: 3 }),
});

function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }

function roundedRect(ctx, { x, y, width, height }, radius = theme.radius) {
  const rx = clamp(typeof radius === 'number' ? radius : radius.x, 0, width / 2);
  const ry = clamp(typeof radius === 'number' ? radius : radius.y, 0, height / 2);
  const right = x + width, bottom = y + height;
  ctx.beginPath();
  ctx.moveTo(x + rx, y);
  ctx.lineTo(right - rx, y);
  ctx.quadraticCurveTo(right, y, right, y + ry);
  ctx.lineTo(right, bottom - ry);
  ctx.quadraticCurveTo(right, bottom, right - rx, bottom);
  ctx.lineTo(x + rx, bottom);
  ctx.quadraticCurveTo(x, bottom, x, bottom - ry);
  ctx.lineTo(x, y + ry);
  ctx.quadraticCurveTo(x, y, x + rx, y);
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

// CSS-compatible angle: 0 points up and 180 points down.
function linear(ctx, area, angle, stops, fallback = stops[0][1]) {
  if (typeof ctx.createLinearGradient !== 'function') return fallback;
  const rad = angle * Math.PI / 180, dx = Math.sin(rad), dy = -Math.cos(rad);
  const radius = (Math.abs(dx * area.width) + Math.abs(dy * area.height)) / 2;
  const x = area.x + area.width / 2, y = area.y + area.height / 2;
  const fill = ctx.createLinearGradient(x - dx * radius, y - dy * radius, x + dx * radius, y + dy * radius);
  for (const [at, color] of stops) fill.addColorStop(at, color);
  return fill;
}

function drop(ctx, color, blur, x, y) {
  ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetX = x; ctx.shadowOffsetY = y;
}

function textWidth(ctx, value, size, weight = 600) {
  ctx.font = weight + ' ' + size + 'px ' + theme.font;
  return typeof ctx.measureText === 'function' ? ctx.measureText(String(value)).width
    : Array.from(String(value)).length * size;
}

function stockFor(type) { return CARD_STOCKS[cardKind(type)]; }
module.exports = { theme, clamp, roundedRect, box, text, textWidth, imageContain, linear, drop, stockFor };
