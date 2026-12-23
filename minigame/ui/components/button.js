'use strict';

const { clearShadow, theme, box, text, roundedRect, clamp } = require('../theme.js');
const { inset, rect, contains } = require('../layout.js');
const BUTTONS = Object.freeze({
  primary: ['#ffc657','#a55918','#ffe69a',theme.ink],
  mint: ['#66d9a2','#22644d','#adf6ce','#132c25'],
  secondary: ['#2d1c16','#180f0c','#553729','#ffeac9'],
  jade: ['#15342c','#0c1916','#295344',theme.cream],
});

function drawButton(ctx, area, options = {}) {
  const { label = '', variant = 'secondary', selected = false, pressed = false,
    disabled = false, fontSize = theme.fontLabel } = options;
  const tone = selected ? BUTTONS.primary : BUTTONS[variant] || BUTTONS.secondary;
  const squeeze = pressed && !disabled ? 2.5 : 0;
  const face = rect(area.x, area.y + squeeze, area.width, Math.max(0, area.height - 4 - squeeze));
  const radius = options.round || variant === 'tab' || variant === 'toggle' ? face.height / 2 : options.radius ?? theme.radius;
  ctx.save();
  if (disabled) ctx.globalAlpha *= 0.48;
  const grad = ctx.createLinearGradient?.(0,face.y,0,face.y+face.height);
  if (grad) { grad.addColorStop(0,tone[2]); grad.addColorStop(1,tone[0]); }
  ctx.save();
  ctx.shadowColor='rgba(17, 8, 4, 0.533)'; ctx.shadowBlur=7; ctx.shadowOffsetY=3;
  box(ctx, area, tone[1], '#1c100d', radius);
  ctx.restore();
  clearShadow(ctx);
  box(ctx, face, grad || tone[0], selected ? '#fff0bd' : '#281912', radius, selected ? 2 : 1.5);
  box(ctx, inset(face,1), null, 'rgba(255, 218, 146, 0.18)', radius-1, 1);
  const cy = face.y + face.height * 0.53;
  if (variant === 'toggle') {
    const labelWidth = Math.max(1, face.width - 51);
    text(ctx, label, face.x + 9, cy, {
      align: 'left', size: fontSize, color: tone[3], maxWidth: labelWidth
    });
    const track = rect(face.x + Math.max(0, face.width - 44), cy - 9, 34, 18);
    box(ctx, track, selected ? theme.woodLow : theme.shadow, theme.ink, 9, 1);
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

// Let a static backdrop keep its cached artwork while giving immediate
// feedback on controls that don't need to move when pressed.
function highlightPress(ctx, area) {
  if (!area) return;
  ctx.save();
  box(ctx, inset(area, 2), 'rgba(255,209,119,.18)', '#efc673', 12, 1.5);
  ctx.restore();
}

module.exports = { drawButton, highlightPress };
