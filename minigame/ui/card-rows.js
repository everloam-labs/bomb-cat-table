'use strict';

const { createFrameLayer } = require('./frame-layer.js');
const { rect } = require('./layout.js');
const { C } = require('../core/engine.js');

// One bitmap holds only the visible rows and one more for the two partially
// visible edges. No allocation depends on the size of the discard pile.
const MAX_PIXELS = 2 * 1024 * 1024;
function createCardRows(adapter) {
  const layer = createFrameLayer(adapter, { maxPixels: MAX_PIXELS, incremental: true });

  function paint(ctx, { area, scroll, pitch, count, item, media, render, hit }) {
    if (!count || !area.width || !area.height || !(pitch > 0)) return;
    const rows = Math.ceil(count / 3);
    const first = Math.max(0, Math.floor(scroll / pitch));
    const last = Math.min(rows, Math.ceil((scroll + area.height) / pitch));
    const slots = Math.min(rows, Math.ceil(area.height / pitch) + 1);
    const dpr = Math.min(ctx.getTransform?.()?.a || 2, 2);
    const pad = Math.ceil(9 * dpr);
    const stride = Math.ceil(pitch * dpr) + 2 * pad;
    const bounds = { width: area.width, height: (slots * stride) / dpr, dpr };
    const y = (row) => area.y - scroll + row * pitch;
    const visible = [];
    for (let row = first; row < last; ++row) {
      const cells = [];
      for (let i = row * 3; i < Math.min(count, row * 3 + 3); ++i) {
        const cell = item(i);
        const art = C[cell.type]?.art;
        const image = Number.isInteger(art) ? media?.imageFor('cards', art) : null;
        cells.push({ ...cell, image });
        const top = Math.max(area.y, y(row) + cell.y);
        const bottom = Math.min(area.y + area.height, y(row) + cell.y + cell.height);
        if (bottom > top) hit(i, rect(area.x + cell.x, top, cell.width, bottom - top));
      }
      visible.push({ row, cells });
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(area.x, area.y, area.width, area.height);
    ctx.clip();
    // A row is identified by what is on the paper. Newly loaded pictures
    // only invalidate their own row. Hit zones always use the live card IDs.
    const key = [area.width, pitch, dpr].join(':');
    layer.paint(
      ctx,
      bounds,
      key,
      (target, saved = []) => {
        const direct = target === ctx;
        for (const { row, cells } of visible) {
          const slot = row % slots;
          const old = saved[slot];
          if (
            !direct &&
            old?.length === cells.length &&
            cells.every(
              (c, i) =>
                old[i].type === c.type &&
                old[i].selected === c.selected &&
                old[i].image === c.image,
            )
          )
            continue;
          const offset = (slot * stride) / dpr;
          if (!direct) target.clearRect(0, offset, area.width, stride / dpr);
          for (const cell of cells) {
            render(
              target,
              cell,
              (direct ? area.x : 0) + cell.x,
              (direct ? y(row) : offset + pad / dpr) + cell.y,
            );
          }
          saved[slot] = cells;
        }
        return saved;
      },
      (image) => {
        for (const { row } of visible) {
          ctx.drawImage(
            image,
            0,
            (row % slots) * stride,
            image.width,
            stride,
            area.x,
            y(row) - pad / dpr,
            image.width / dpr,
            stride / dpr,
          );
        }
      },
    );
    ctx.restore();
  }
  return { paint, release: layer.release };
}
module.exports = { createCardRows };
