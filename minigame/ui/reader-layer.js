'use strict';

const { createRegionLayer } = require('./frame-layer.js');

// Only the fixed title, filters and commands belong in this transparent layer.
// The felt, seats and live card rows are painted independently.
function createReaderLayer(adapter, assets) {
  const layer = createRegionLayer(adapter, assets, 2 * 1024 * 1024);
  function paint(ctx, layout, key, draw, host = layout.modalSafe ?? layout.safe) {
    const width = Math.min(526, layout.width);
    const x = Math.round(
      Math.min(layout.width - width, Math.max(0, host.x + (host.width - width) / 2)),
    );
    const y = Math.floor(host.y);
    const region = {
      x,
      y,
      width,
      height: Math.ceil(host.height + host.y - y),
      dpr: Math.min(2, layout.dpr ?? 1),
    };
    return layer.paint(ctx, region, key, (target) => draw(target, host));
  }
  return { paint, release: layer.release, invalidate: layer.invalidate };
}
module.exports = { createReaderLayer };
