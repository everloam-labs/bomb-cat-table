'use strict';

const { theme, box, text, clamp } = require('../theme.js');
const { rect } = require('../layout.js');

function drawToast(ctx, area, options = {}) {
  const { message, variant = 'normal', opacity = 1 } = options;
  if (!message) return null;
  if (options.inline) {
    // The table's existing hint line remains in place, including on a short device.
    ctx.save();
    text(ctx, message.split('（')[0], area.x + area.width / 2, area.y + area.height / 2,
      { size: 12, weight: 750, color: theme.gold, maxWidth: area.width });
    ctx.restore();
    return { rect: area, interactive: false };
  }
  const width = Math.min(area.width, Math.max(120, String(message).length * 14 + 26));
  const rows = message.length * 13 > width - 16 && message.includes('（')
    ? [message.slice(0, message.indexOf('（')), message.slice(message.indexOf('（'))] : [message];
  const height = Math.min(area.height, rows.length > 1 ? 56 : 40);
  const pill = rect(area.x + (area.width - width) / 2, area.y + (area.height - height) / 2, width, height);
  ctx.save();
  ctx.globalAlpha *= clamp(opacity, 0, 1);
  const fill = variant === 'danger' ? theme.danger : variant === 'success' ? theme.felt : theme.woodLow;
  box(ctx, pill, fill, theme.cream, 12, 1.2);
  rows.forEach((line, i) => text(ctx, line, pill.x + width / 2, pill.y + height / 2 + (i - (rows.length - 1) / 2) * 20,
    { size: 13, weight: 750, maxWidth: Math.max(1, width - 16) }));
  ctx.restore();
  return { rect: pill, interactive: false };
}

module.exports = { drawToast };
