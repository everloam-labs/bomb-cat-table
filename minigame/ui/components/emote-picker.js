'use strict';

const { box, text, imageContain, theme } = require('../theme.js');
const { rect, inset, centered } = require('../layout.js');
const brain = require('../../core/ai-personas.js');

function createEmotePicker({ onPick, onClose } = {}) {
  const items = Object.entries(brain.faces).map(([id, label]) => ({ id, label }));

  function render(ctx, area, assets, zones, screen = area) {
    const cols = 3,
      rows = Math.ceil(items.length / cols),
      gap = 6;
    const panel = centered(area, Math.min(350, area.width), Math.min(area.height, rows * 100 + 16));
    zones.push({ id: 'emote-backdrop', rect: screen, onTap: () => onClose?.() });
    zones.push({ id: 'emote-panel', rect: panel, onTap: () => {} });
    const body = inset(panel, 5);
    const cw = (body.width - gap * (cols - 1)) / cols;
    const ch = (body.height - gap * (rows - 1)) / rows;
    items.forEach((item, i) => {
      const id = 'emote-pick-' + item.id;
      const pressed = zones.pressedId === id;
      const cell = rect(
        body.x + (i % cols) * (cw + gap),
        body.y + Math.floor(i / cols) * (ch + gap),
        cw,
        ch,
      );
      box(
        ctx,
        cell,
        pressed ? '#794b28' : 'rgba(17,66,53,.56)',
        pressed ? theme.gold : 'rgba(255,217,123,.28)',
        12,
        1,
      );
      const img = assets?.imageFor?.('emotes', item.id);
      const size = Math.min(cw - 10, ch - 24, 72);
      const imgBox = rect(cell.x + (cw - size) / 2, cell.y + (pressed ? 5 : 3), size, size);
      if (!imageContain(ctx, img, imgBox)) {
        text(ctx, '…', cell.x + cw / 2, imgBox.y + size / 2, { size: 22 });
      }
      text(ctx, item.label, cell.x + cw / 2, cell.y + ch - 11, {
        size: 12,
        weight: 800,
        color: '#fff1cd',
        maxWidth: cw - 8,
      });
      zones.push({ id, rect: cell, onTap: () => onPick?.(item.id) });
    });
  }
  return { render, items };
}

module.exports = { createEmotePicker };
