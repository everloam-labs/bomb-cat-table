'use strict';

const { theme, box, text, roundedRect, imageContain, linear, drop } = require('../theme.js');
const { inset, rect, contains } = require('../layout.js');

// Published Web .cta / .modeTabs / .dockBtn palette. Interaction rects stay
// stable while the painted lip compresses.
const PALETTES = Object.freeze({
  primary: Object.freeze(['#ffe59a','#ffc04e','#8c521c','#2c2117']),
  cool: Object.freeze(['#b8f5cd','#76d6ab','#28664e','#0b302d']),
  hot: Object.freeze(['#ff9072','#ef5145','#871d24','#371811']),
  secondary: Object.freeze(['#503528','#322019','#160f0d','#f7dfba']),
  ghost: Object.freeze(['#32251d','#32251d','#160f0d','#d5bfa4']),
  tab: Object.freeze(['#503528','#322019','#160f0d','#ffe7bc']),
  toggle: Object.freeze(['#221612','#221612','#160f0d','#ffeac6']),
  activeTab: Object.freeze(['#ffe89e','#ffc15a','#8c521c','#301907']),
  dockArt: Object.freeze(['#335b4c','#1b392e','#160f0d','#ffefca']),
  disabled: Object.freeze(['#382922','#382922','#160f0d','#c7b6a9']),
});

function drawButton(ctx, area, options = {}) {
  const { label = '', subtitle, icon, variant = 'secondary', selected = false, pressed = false,
    disabled = false } = options;
  const raised = variant === 'primary' || variant === 'cool' || variant === 'hot';
  const defaultFont = raised ? 15 : subtitle ? 13.5 : variant === 'ghost' ? 12 : 13;
  const fontSize = options.fontSize ?? defaultFont;
  const tone = disabled && raised ? PALETTES.disabled
    : selected && (variant === 'tab' || variant === 'toggle')
      ? PALETTES.activeTab : PALETTES[variant] || PALETTES.secondary;
  const squeeze = pressed && !disabled ? 2.5 : 0;
  const lip = raised ? (squeeze ? 1 : 4) : Math.max(.5, 2 - squeeze / 2);
  const face = rect(area.x, area.y + squeeze, area.width, Math.max(0, area.height - 4 - squeeze));
  const radius = variant === 'tab' ? face.height / 2 : raised ? 13 : 14;
  ctx.save();
  if (disabled) ctx.globalAlpha *= raised ? .58 : .48;
  ctx.save();
  drop(ctx, raised ? '#160d0966' : '#160f0d55', raised ? 10 : 6, 0, raised ? 7 : 4);
  box(ctx, rect(face.x, face.y + lip + 1, face.width, face.height), theme.ink, theme.ink, radius, 2);
  ctx.restore();
  box(ctx, rect(face.x, face.y + lip, face.width, face.height), tone[2], null, radius);
  box(ctx, face, linear(ctx, face, variant === 'dockArt' ? 145 : 180,
    [[0,tone[0]],[1,tone[1]]], tone[1]), theme.ink, radius, 2);
  ctx.save();
  roundedRect(ctx, inset(face, 1), Math.max(0, radius - 1)); ctx.clip();
  ctx.fillStyle = raised ? '#ffffff78' : variant === 'dockArt' ? '#b6f5d244' : '#ffe2ac45';
  ctx.fillRect(face.x + 1, face.y + 1, face.width - 2, raised ? 2 : 1);
  ctx.restore();
  const cy = face.y + face.height * .53;
  if (variant === 'toggle') {
    const labelWidth = Math.max(1, face.width - 52);
    text(ctx, label, face.x + 9, cy, {
      align: 'left', size: fontSize, color: tone[3], maxWidth: labelWidth
    });
    const track = rect(face.x + Math.max(0, face.width - 44), cy - 9, 34, 18);
    box(ctx, track, selected ? '#31594a' : '#705342', theme.ink, 9, 1);
    const knobX = track.x + (selected ? 24 : 10);
    box(ctx, rect(knobX - 6, cy - 6, 12, 12), selected ? theme.cream : theme.muted, null, 6);
  } else if (subtitle || icon) {
    const iconWidth = icon ? Math.min(32, Math.max(0, face.width * .23)) : 0;
    const iconArea = rect(face.x + 10, cy - 15, iconWidth, 30);
    if (typeof icon === 'function') icon(ctx, iconArea);
    else if (typeof icon === 'string') text(ctx, icon, iconArea.x + iconArea.width / 2, cy, { color: tone[3], size: 17 });
    else if (icon) imageContain(ctx, icon, iconArea);
    const x = face.x + 10 + (iconWidth ? iconWidth + 8 : 0);
    const maxWidth = Math.max(1, face.width - (x - face.x) - 8);
    text(ctx, label, x, cy - (subtitle ? 7.5 : 0),
      { size: fontSize, align: 'left', color: '#ffefca', maxWidth, weight: 900 });
    if (subtitle) text(ctx, subtitle, x, cy + 7.5,
      { size: 11, align: 'left', color: '#d6e4da', maxWidth, weight: 600 });
  } else {
    text(ctx, label, face.x + face.width / 2, cy, {
      size: fontSize, color: tone[3], maxWidth: Math.max(1, face.width - 10),
      weight: raised ? 940 : 850
    });
  }
  ctx.restore();
  return { rect: area, face, contains: (x, y) => !disabled && contains(area, x, y) };
}

module.exports = { drawButton };
