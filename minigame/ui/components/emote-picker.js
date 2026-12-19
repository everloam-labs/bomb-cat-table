'use strict';

const { drawModal } = require('./modal.js');
const { theme, box, text, imageContain } = require('../theme.js');
const { rect } = require('../layout.js');
const brain = require('../../core/ai-personas.js');

function createEmotePicker({ onPick, onClose } = {}) {
  const items = Object.entries(brain.faces).map(([id, label]) => ({ id, label }));

  function render(ctx, safe, assets, zones) {
    const { body, footer, close, backdrop, panel } = drawModal(ctx, safe, {
      title: '给牌桌甩个表情',
      width: Math.min(safe.width - 14, 400),
      height: Math.min(safe.height - 20, 420),
      footerHeight: 52,
    });
    if (backdrop) {
      zones.push({
        id: 'emote-backdrop', rect: backdrop,
        onTap: e => {
          if (panel && (e.x < panel.x || e.x > panel.x + panel.width || e.y < panel.y || e.y > panel.y + panel.height)) {
            onClose?.();
          }
        },
      });
    }
    if (panel) zones.push({ id: 'emote-panel', rect: panel, onTap: () => {} });
    if (close) zones.push({ id: 'emote-close', rect: close, onTap: () => onClose?.() });

    const cols = 3, rows = 3, gap = 8;
    const cw = Math.floor((body.width - gap * (cols - 1)) / cols);
    const ch = Math.floor((body.height - gap * (rows - 1)) / rows);
    items.forEach((item, idx) => {
      const col = idx % cols, row = Math.floor(idx / cols);
      const cell = rect(body.x + col * (cw + gap), body.y + row * (ch + gap), cw, ch);
      box(ctx, cell, '#32251df2', theme.ink, 12, 2);
      const img = assets?.imageFor?.('emotes', item.id) || null;
      const imgSize = Math.min(cw - 14, ch - 26, 54);
      const imgBox = rect(cell.x + (cw - imgSize) / 2, cell.y + 5, imgSize, imgSize);
      if (!imageContain(ctx, img, imgBox)) {
        text(ctx, '😺', imgBox.x + imgSize / 2, imgBox.y + imgSize / 2, { size: 22 });
      }
      text(ctx, item.label, cell.x + cw / 2, cell.y + ch - 11, {
        size: 12, weight: 800, color: '#fff1cd', maxWidth: Math.max(1, cw - 8),
      });
      zones.push({
        id: 'emote-pick-' + item.id,
        rect: cell,
        onTap: () => onPick?.(item.id),
      });
    });

    const cancelR = rect(footer.x + 4, footer.y + 4, footer.width - 8, 42);
    box(ctx, cancelR, '#3d281f', theme.ink, 12, 2);
    text(ctx, '取消', cancelR.x + cancelR.width / 2, cancelR.y + cancelR.height / 2, { size: 14, weight: 800, color: '#ffe8bd' });
    zones.push({ id: 'emote-cancel', rect: cancelR, onTap: () => onClose?.() });
  }

  return { render, items };
}

module.exports = { createEmotePicker };
