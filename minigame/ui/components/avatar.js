'use strict';

const { startingHandSize } = require('../../core/engine.js');
const { clearShadow, theme, box, roundedRect, text, imageContain, clamp, gradient } = require('../theme.js');
const { rect, right, bottom, inset } = require('../layout.js');
const { icon } = require('./icon.js');

function drawBubble(ctx, { x, y, message, image, bounds, above = false, compact = false, side }) {
  if (!message && !image) return;
  const width = Math.min(bounds?.width || 195, 196, Math.max(74, String(message).length * 14 + (image ? 66 : 20)));
  const height = compact ? 30 : image ? 47 : 32;
  const left = bounds ? clamp(x - width / 2, bounds.x, right(bounds) - width) : x - width / 2;
  const area = rect(left, side ? y - height / 2 : above ? y - height : y, width, height);
  const mid = area.y + height / 2;
  ctx.save();
  ctx.shadowBlur = 7;
  ctx.shadowColor = 'rgba(22,9,7,.5)';
  ctx.shadowOffsetY = 3;
  box(ctx, area, '#fff3d7', theme.ink, 13, 2);
  clearShadow(ctx);
  ctx.fillStyle = '#fff3d7';
  ctx.beginPath();
  if (side) {
    const sign = side === 'right' ? -1 : 1;
    const edge = side === 'right' ? left : right(area);
    ctx.moveTo(edge - sign, mid - 6);
    ctx.lineTo(edge + sign * 8, mid);
    ctx.lineTo(edge - sign, mid + 6);
  } else {
    const sign = above ? 1 : -1;
    const tip = clamp(x, left + 11, left + width - 11);
    ctx.moveTo(tip - 7, y - sign);
    ctx.lineTo(tip, y + sign * 6);
    ctx.lineTo(tip + 7, y - sign);
  }
  ctx.fill();
  ctx.stroke();
  const labelX = left + (image ? height - 1 : 6), labelW = width - (labelX - left) - 8;
  if (image) {
    imageContain(ctx, image, rect(left + 4, area.y + 3, height - 6, height - 6));
    ctx.fillStyle = '#ffce68';
    ctx.fillRect(labelX, mid + 4, labelW, 5);
  }
  text(ctx, message, labelX + labelW / 2, mid, { size: compact ? 12 : 14, weight: 900, color: '#362019', maxWidth: labelW });
  ctx.restore();
  return area;
}

function drawCount(ctx, face, count, image, compact) {
  const mid = face.x + face.width / 2;
  const y = bottom(face) + (compact ? 23 : 28);
  const shown = Math.min(count, startingHandSize);
  const w = compact ? 8 : 11, h = w / .69;
  for (let i = 0; i < shown; i++) {
    const side = i - (shown - 1) / 2;
    ctx.save();
    ctx.translate(mid - 10 + side * w * .44, y + Math.abs(side));
    ctx.rotate(side * .22);
    const area = rect(-w / 2, -h / 2, w, h);
    box(ctx, area, '#132623', '#e5b966', 1.5, .9);
    imageContain(ctx, image, area);
    ctx.restore();
  }
  const x = mid + (count ? (compact ? 9 : 14) : 0);
  const badge = rect(x - 10, y - 8, 20, 17);
  box(ctx, badge, '#14221e', 'rgba(236,212,133,.34)', 8, 1);
  text(ctx, count, x, y + .5, { size: 11, weight: 800, maxWidth: 16 });
}

// Keep the server's disambiguating suffix visible in crowded rooms. Using
// fillText's maxWidth alone would squeeze the entire name into two glyphs.
function drawName(ctx, value, x, y, { size, maxWidth, weight = 600, color = theme.cream }) {
  let label = String(value ?? '');
  ctx.save();
  if (label.length * size > maxWidth && typeof ctx.measureText === 'function') {
    ctx.font = weight + ' ' + size + 'px ' + theme.font;
    if (ctx.measureText(label).width > maxWidth) {
      const suffix = label.match(/·[0-9]+$/)?.[0] ?? '';
      const chars = Array.from(label.slice(0, label.length - suffix.length));
      while (chars.length > 1) {
        chars.pop();
        label = chars.join('') + '…' + suffix;
        if (ctx.measureText(label).width <= maxWidth) break;
      }
    }
  }
  text(ctx, label, x, y, { size, weight, maxWidth, color });
  ctx.restore();
}

function drawAvatar(ctx, area, options = {}) {
  const { image, label, count, bombs, active, bubble, emote, emoteImage, pulse = 0, due, dead, compact } = options;
  const size = Math.min(area.width, Math.max(0, area.height - (label ? 16 : 0)));
  const face = rect(area.x + (area.width - size) / 2, area.y, size, size);
  const radius = options.round ? size / 2 : size * .26;
  const mid = face.x + size / 2;
  ctx.save();
  if (active) {
    const aura = clamp(pulse, 0, 1) * 2 + 2;
    ctx.shadowColor = '#eca442';
    ctx.shadowBlur = 10;
    box(ctx, inset(face, -aura), theme.gold, '#ffe192', radius + aura, 1);
    clearShadow(ctx);
  }
  if (dead) ctx.globalAlpha *= .55;
  box(ctx, face, options.bg || '#ffd5a1', theme.ink, radius, 2);
  if (size > 4) {
    ctx.save();
    const portrait = inset(face, 1.4);
    roundedRect(ctx, portrait, radius - 1);
    ctx.clip();
    if (!imageContain(ctx, image, portrait)) {
      text(ctx, label ? Array.from(String(label))[0] : '猫', mid, face.y + size / 2,
        { size: clamp(size * .42, 7, 22), color: theme.ink, weight: 800 });
    }
    ctx.restore();
  }
  if (label) {
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.shadowColor = '#130c09';
    drawName(ctx, label, mid, bottom(face) + (compact ? 7 : 10),
      { size: compact ? 11 : 13, weight: 800, color: theme.text, maxWidth: options.labelWidth || area.width });
    clearShadow(ctx);
  }
  if (dead) {
    text(ctx, '出局', mid, bottom(face) + 25, { size: 11 });
  } else {
    if (count != null) drawCount(ctx, face, count, options.backImage, compact);
    if (bombs > 0) {
      const badge = rect(face.x - 5, bottom(face) - 13, 23, 14);
      box(ctx, badge, '#47231c', '#eb7854', 7, 1);
      icon(ctx, 'bomb', badge.x + 6, badge.y + 7, 10, '#ff9464');
      text(ctx, bombs, badge.x + 16, badge.y + 7, { size: 10, maxWidth: 11 });
    }
    if (due > 1) {
      const badge = rect(right(face) - 19, face.y - 4, 25, 16);
      box(ctx, badge, gradient(ctx, badge.y, 16, '#fff0b7', '#dfa857'), '#562c15', 8, 1);
      text(ctx, '×' + due, badge.x + 12, badge.y + 8, { size: 11, color: theme.ink, maxWidth: 21 });
    }
  }
  ctx.restore();
  if (bubble || emoteImage || emote) drawBubble(ctx, {
    x: mid, y: bottom(face) + (count != null ? 42 : label ? 20 : 6),
    message: bubble, image: emoteImage || emote, bounds: options.bounds,
  });
  return { rect: area, face };
}

module.exports = { drawAvatar, drawBubble, drawCount, drawName };
