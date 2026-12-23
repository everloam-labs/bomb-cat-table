'use strict';

const { clearShadow, box, text, imageContain, gradient, theme } = require('../theme.js');
const { rect, inset } = require('../layout.js');
const brain = require('../../core/ai-personas.js');

function createEmotePicker({ onPick, onClose } = {}) {
  const items = Object.entries(brain.faces).map(([id, label]) => ({ id, label }));

  function render(ctx, safe, assets, zones, anchor) {
    const cols = 3, rows = Math.ceil(items.length / cols), gap = 4;
    const w = Math.min(260, safe.width - 18);
    const end = (anchor ?? safe.y + safe.height * .68) - 8;
    const h = Math.min(rows * 86 + 12, end - safe.y, safe.height * .48);
    const panel = rect(safe.x + 9, end - h, w, h);
    zones.push({ id: 'emote-backdrop', rect: safe, onTap: () => onClose?.() });
    zones.push({ id: 'emote-panel', rect: panel, onTap: () => {} });
    ctx.save();
    ctx.shadowBlur = 24;
    ctx.shadowColor = 'rgba(14, 8, 4, .8)';
    ctx.shadowOffsetY = 7;
    box(ctx, panel, gradient(ctx, panel.y, h, '#41271c', '#221611'), '#d19854', 18, 1.5);
    ctx.restore();
    clearShadow(ctx);
    box(ctx, inset(panel, 3), null, '#6a4027', 15, 1);
    const body = inset(panel, 9);
    const cw = (body.width - gap * (cols - 1)) / cols;
    const ch = (body.height - gap * (rows - 1)) / rows;
    items.forEach((item, i) => {
      const id = 'emote-pick-' + item.id;
      const pressed = zones.pressedId === id;
      const cell = rect(body.x + (i % cols) * (cw + gap), body.y + Math.floor(i / cols) * (ch + gap), cw, ch);
      box(ctx, cell, pressed ? '#794b28' : 'rgba(254,193,117,.06)', pressed ? theme.gold : '#634330', 12, 1);
      const img = assets?.imageFor?.('emotes', item.id);
      const size = Math.min(cw - 10, ch - 24, 57);
      const imgBox = rect(cell.x + (cw - size) / 2, cell.y + (pressed ? 5 : 3), size, size);
      if (!imageContain(ctx, img, imgBox)) {
        text(ctx, '…', cell.x + cw / 2, imgBox.y + size / 2, { size: 22 });
      }
      text(ctx, item.label, cell.x + cw / 2, cell.y + ch - 11,
        { size: 12, weight: 800, color: '#fff1cd', maxWidth: cw - 8 });
      zones.push({ id, rect: cell, onTap: () => onPick?.(item.id) });
    });
  }
  return { render, items };
}

module.exports = { createEmotePicker };
