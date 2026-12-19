'use strict';

const { clearShadow, theme, box, roundedRect, text, imageContain, clamp } = require('../theme.js');
const { rect, right, bottom } = require('../layout.js');

function drawAvatar(ctx, area, options = {}) {
  const { image, label, count, bombs, active, bubble, emote, emoteImage, pulse = 0, due } = options;
  const size = Math.min(area.width, Math.max(0, area.height - (label ? 16 : 0)));
  const face = rect(area.x + (area.width - size) / 2, area.y, size, size);
  const radius = options.round ? size/2 : size*.26;
  ctx.save();
  if (active) {
    const aura = clamp(pulse, 0, 1) * 2 + 2;
    box(ctx, rect(face.x - aura, face.y - aura, size + 2 * aura, size + 2 * aura), null, theme.gold, radius + aura, 2);
  }
  box(ctx, face, options.bg || "#ffd5a1", theme.ink, radius, 2);
  if (size > 4) {
    ctx.save();
    roundedRect(ctx, rect(face.x + 2, face.y + 2, size - 4, size - 4), radius - 2); ctx.clip();
    if (!imageContain(ctx, image, rect(face.x + 2, face.y + 2, size - 4, size - 4))) {
      text(ctx, label ? Array.from(String(label))[0] : '猫', face.x + size / 2, face.y + size / 2,
        { size: clamp(size * 0.42, 7, 22), color: theme.cream, weight: 800 });
    }
    ctx.restore();
  }
  ctx.save();ctx.shadowBlur=4;ctx.shadowOffsetY=2;ctx.shadowColor='#130c09';
  text(ctx, label, area.x + area.width / 2, bottom(face) + 8,
    { size: 12, weight: 800, maxWidth: Math.max(1, area.width) });
  ctx.restore();
  clearShadow(ctx);
  const badge = (value, x, y, fill) => {
    if (value == null) return;
    const w = String(value).length > 1 ? 28 : 22;
    const b = rect(x - w / 2, y - 8, w, 17);
    box(ctx, b, fill, theme.ink, 8, 1.3);
    text(ctx, value, x, y + 0.5, { size: 11, weight: 800 });
  };
  if (count != null) {
    const mid=area.x+area.width/2, y=bottom(face)+27;
    for(let i=-1;i<=1;i++){
      ctx.save();ctx.translate(mid-10+i*6,y);ctx.rotate(i*.24);
      box(ctx,rect(-5,-7,10,14),'#1d3331','#e5b966',1.5,1);
      ctx.restore();
    }
    badge(count,mid+14,y,'#172321');
  }
  if (bombs > 0) badge('💣' + bombs, face.x + 4, bottom(face) - 4, theme.danger);
  if (due > 1) badge('×' + due, right(face) - 3, face.y + 5, theme.wood);

  const stickerImg = emoteImage || (emote && typeof emote === 'object' ? emote : null);
  if (stickerImg && !bubble) {
    const w = Math.min(34, size * 0.8);
    imageContain(ctx, stickerImg, rect(right(face) - w / 3, face.y - 7, w, w));
  }
  if (bubble) {
    const hasSticker = !!stickerImg;
    const stickerW = hasSticker ? 28 : 0;
    const textW = Math.min(108, String(bubble).length * 11 + 14);
    const w = Math.max(area.width + (hasSticker ? 20 : 0), textW + stickerW + (hasSticker ? 8 : 0));
    const h = hasSticker ? 34 : 24;
    const chip = rect(area.x + (area.width - w) / 2, bottom(face) + (count!=null?39:label ? 17 : 3), w, h);
    box(ctx, chip, '#fff1cc', theme.ink, 11, 1.8);
    // Speech pointer triangle
    const tx = area.x + area.width / 2;
    ctx.save();
    ctx.fillStyle = '#fff1cc'; ctx.strokeStyle = theme.ink; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tx - 5, chip.y + 1); ctx.lineTo(tx, chip.y - 5); ctx.lineTo(tx + 5, chip.y + 1);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    if (hasSticker) {
      imageContain(ctx, stickerImg, rect(chip.x + 4, chip.y + 3, 28, 28));
      text(ctx, bubble, chip.x + 34 + (chip.width - 38) / 2, chip.y + chip.height / 2,
        { size: 11, color: '#342019', weight: 800, maxWidth: Math.max(1, chip.width - 38) });
    } else {
      text(ctx, bubble, chip.x + chip.width / 2, chip.y + chip.height / 2,
        { size: 11, color: '#342019', weight: 800, maxWidth: Math.max(1, chip.width - 10) });
    }
  }
  ctx.restore();
  return { rect: area, face };
}

module.exports = { drawAvatar };
