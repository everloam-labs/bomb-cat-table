'use strict';

const { theme, box, roundedRect, text, imageContain, clamp } = require('../theme.js');
const { rect, right, bottom } = require('../layout.js');

function drawAvatar(ctx, area, options = {}) {
  const { image, label, count, bombs, active, bubble, emote, pulse = 0, due } = options;
  const size = Math.min(area.width, Math.max(0, area.height - (label ? 16 : 0)));
  const face = rect(area.x + (area.width - size) / 2, area.y, size, size);
  const radius = Math.max(0, size / 2);
  ctx.save();
  if (active) {
    const aura = clamp(pulse, 0, 1) * 2 + 2;
    box(ctx, rect(face.x - aura, face.y - aura, size + 2 * aura, size + 2 * aura), null, theme.gold, radius + aura, 2);
  }
  box(ctx, face, theme.woodLow, theme.ink, radius, 2);
  if (size > 4) {
    ctx.save();
    roundedRect(ctx, rect(face.x + 2, face.y + 2, size - 4, size - 4), radius - 2); ctx.clip();
    if (!imageContain(ctx, image, rect(face.x + 2, face.y + 2, size - 4, size - 4))) {
      text(ctx, label ? Array.from(String(label))[0] : '猫', face.x + size / 2, face.y + size / 2,
        { size: clamp(size * 0.42, 7, 22), color: theme.cream, weight: 800 });
    }
    ctx.restore();
  }
  text(ctx, label, area.x + area.width / 2, bottom(face) + 8,
    { size: 12, weight: 800, maxWidth: Math.max(1, area.width) });
  const badge = (value, x, y, fill) => {
    if (value == null) return;
    const w = String(value).length > 1 ? 28 : 22;
    const b = rect(x - w / 2, y - 8, w, 17);
    box(ctx, b, fill, theme.ink, 8, 1.3);
    text(ctx, value, x, y + 0.5, { size: 11, weight: 800 });
  };
  if (count != null) badge(count, right(face) - 3, bottom(face) - 4, theme.felt);
  if (bombs > 0) badge('⚠' + bombs, face.x + 4, bottom(face) - 4, theme.danger);
  if (due > 1) badge('×' + due, right(face) - 3, face.y + 5, theme.wood);
  if (emote) {
    const w = Math.min(32, size * 0.77);
    imageContain(ctx, emote, rect(right(face) - w / 3, face.y - 7, w, w));
  }
  if (bubble) {
    const w = Math.max(area.width, Math.min(126, String(bubble).length * 12 + 14));
    const chip = rect(area.x + (area.width - w) / 2, bottom(face) + (label ? 17 : 2), w, 23);
    box(ctx, chip, theme.cream, theme.ink, 9, 1.5);
    text(ctx, bubble, chip.x + chip.width / 2, chip.y + chip.height / 2,
      { size: 11, color: theme.ink, maxWidth: Math.max(1, chip.width - 8) });
  }
  ctx.restore();
  return { rect: area, face };
}

module.exports = { drawAvatar };
