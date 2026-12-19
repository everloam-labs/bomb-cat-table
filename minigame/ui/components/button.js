'use strict';

const { theme, box, text, roundedRect, clamp } = require('../theme.js');
const { inset, rect, contains } = require('../layout.js');
const BUTTONS = Object.freeze({
  primary: [theme.primary, theme.primaryLow, theme.primaryHigh, theme.ink],
  secondary: [theme.wood, theme.woodLow, theme.woodHigh, theme.cream],
  tab: [theme.feltDeep, theme.shadow, theme.felt, theme.text],
  toggle: [theme.feltDeep, theme.shadow, theme.felt, theme.text],
});

function drawButton(ctx, area, options = {}) {
  const { label = '', variant = 'secondary', selected = false, pressed = false,
    disabled = false, fontSize = theme.fontLabel } = options;
  const tone = (selected && (variant === 'tab' || variant === 'toggle'))
    ? BUTTONS.primary : BUTTONS[variant] || BUTTONS.secondary;
  const squeeze = pressed && !disabled ? 2.5 : 0;
  const face = rect(area.x, area.y + squeeze, area.width, Math.max(0, area.height - 4 - squeeze));
  const radius = variant === 'tab' ? face.height / 2 : theme.radius;
  ctx.save();
  if (disabled) ctx.globalAlpha *= 0.48;
  box(ctx, area, tone[1], theme.ink, radius);
  box(ctx, face, tone[0], theme.ink, radius);
  ctx.save();
  roundedRect(ctx, inset(face, 1), Math.max(0, radius - 1)); ctx.clip();
  ctx.fillStyle = tone[2]; ctx.fillRect(face.x + 1, face.y + 1, face.width - 2, 3);
  ctx.restore();
  const cy = face.y + face.height * 0.53;
  if (variant === 'toggle') {
    const labelWidth = Math.max(1, face.width - 51);
    text(ctx, label, face.x + 9, cy, {
      align: 'left', size: fontSize, color: tone[3], maxWidth: labelWidth
    });
    const track = rect(face.x + Math.max(0, face.width - 44), cy - 9, 34, 18);
    box(ctx, track, selected ? theme.felt : theme.shadow, theme.ink, 9, 1);
    const knobX = track.x + (selected ? 24 : 10);
    box(ctx, rect(knobX - 6, cy - 6, 12, 12), selected ? theme.cream : theme.muted, null, 6);
  } else {
    text(ctx, label, face.x + face.width / 2, cy, {
      size: disabled ? clamp(fontSize, 9, 18) : fontSize, color: tone[3],
      maxWidth: Math.max(1, face.width - 12), weight: variant === 'primary' ? 800 : 650
    });
  }
  ctx.restore();
  return { rect: area, face, contains: (x, y) => !disabled && contains(area, x, y) };
}

module.exports = { drawButton };
