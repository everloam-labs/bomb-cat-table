'use strict';


const { clearShadow, box, text, imageContain } = require('../theme.js');
const { rect } = require('../layout.js');
const brain = require('../../core/ai-personas.js');

function createEmotePicker({ onPick, onClose } = {}) {
  const items = Object.entries(brain.faces).map(([id, label]) => ({ id, label }));

  function render(ctx, safe, assets, zones, anchor) {
    const w=Math.min(242,safe.width-16), h=Math.min(246,safe.height*.47);
    const panel=rect(safe.x+9,Math.max(safe.y,(anchor??safe.y+safe.height*.68)-h-6),w,h);
    zones.push({id:'emote-backdrop',rect:safe,onTap:()=>onClose?.()});
    zones.push({id:'emote-panel',rect:panel,onTap:()=>{}});
    ctx.save();ctx.shadowBlur=24;ctx.shadowColor='rgba(16, 9, 6, 0.733)';ctx.shadowOffsetY=6;
    box(ctx,panel,'rgba(43, 28, 23, 0.949)',null,16);ctx.restore();clearShadow(ctx);
    const body=rect(panel.x+7,panel.y+6,w-14,h-12);
    const cols = 3, rows = 3, gap = 2;
    const cw = Math.floor((body.width - gap * (cols - 1)) / cols);
    const ch = Math.floor((body.height - gap * (rows - 1)) / rows);
    items.forEach((item, idx) => {
      const col = idx % cols, row = Math.floor(idx / cols);
      const cell = rect(body.x + col * (cw + gap), body.y + row * (ch + gap), cw, ch);

      const img = assets?.imageFor?.('emotes', item.id) || null;
      const imgSize = Math.min(cw - 14, ch - 22, 54);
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

  }

  return { render, items };
}

module.exports = { createEmotePicker };
