'use strict';

const { createRegionLayer } = require('./frame-layer.js');
const { drawBackdrop } = require('./components/modal.js');

// The sheet changes independently of the game behind it. Leave space for
// the shadow around the largest panel (480 x 840), even on tablets.
function createReaderLayer(adapter, assets) {
  const layer = createRegionLayer(adapter, assets, 2 * 1024 * 1024);
  function paint(ctx, layout, key, draw) {
    const safe = layout.modalSafe ?? layout.safe;
    const width = Math.min(528, layout.width);
    const height = Math.min(912, layout.height);
    const dpr = Math.min(2, layout.dpr ?? 1);
    const x = Math.round(
      Math.min(layout.width - width, Math.max(0, safe.x + (safe.width - width) / 2)),
    );
    const y = Math.round(
      Math.min(layout.height - height, Math.max(0, safe.y + (safe.height - height) / 2)),
    );
    drawBackdrop(ctx, layout.width, layout.height);
    return layer.paint(ctx, { x, y, width, height, dpr }, key, (target) => draw(target, safe));
  }
  return { paint, release: layer.release, invalidate: layer.invalidate };
}
module.exports = { createReaderLayer };
