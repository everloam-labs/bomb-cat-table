'use strict';

const { configureCanvas } = require('./canvas.js');

// At most one full resolution surface per active scene. A 4M pixel RGBA
// buffer uses 16 MiB. Large tablets and older clients can draw directly.
const MAX_PIXELS = 4 * 1024 * 1024;
function createFrameLayer(
  adapter,
  { maxPixels = MAX_PIXELS, transparent = false, incremental = false, assets } = {},
) {
  let surface, layer, saved;
  let unsupported = typeof adapter?.createOffscreenCanvas !== 'function';

  function invalidate() {
    saved = null;
  }

  function release() {
    invalidate();
    if (surface) {
      try {
        surface.width = surface.height = 1;
      } catch {
        /* Read-only on some hosts. */
      }
    }
    surface = layer = null;
  }

  function create(ctx, width, height, dpr) {
    const next = adapter.createOffscreenCanvas({ type: '2d', width, height });
    // A partial implementation may wrap the only visible canvas. Never
    // resize that surface or try to composite it onto itself.
    if (!next || next === ctx.canvas) return false;
    layer = next.getContext('2d');
    if (layer === ctx) return false;
    surface = next;
    return !!layer?.drawImage && configureCanvas(next, layer, width, height, dpr);
  }

  function paint(ctx, bounds, key, draw, project) {
    if (unsupported || key == null) {
      invalidate();
      return draw(ctx);
    }
    const { width, height, dpr } = bounds;
    const w = Math.round(width * dpr),
      h = Math.round(height * dpr);
    if (w * h > maxPixels || w <= 0 || h <= 0) {
      release();
      return draw(ctx);
    }
    if (surface && (surface.width !== w || surface.height !== h)) release();
    if (!surface) {
      try {
        unsupported = !create(ctx, w, h, dpr);
      } catch {
        unsupported = true;
      }
      if (unsupported) {
        release();
        return draw(ctx);
      }
    }
    try {
      const fresh =
        !saved ||
        saved.key !== key ||
        (saved.revision != null && saved.revision !== assets?.revision);
      if (fresh || incremental) {
        if (fresh && transparent) layer.clearRect(0, 0, w / dpr, h / dpr);
        // Once all the images used by this layer are ready, decoding
        // unrelated icons or another row must not repaint it.
        const pending = assets?.pendingReads;
        const value = draw(layer, fresh ? undefined : saved.value);
        const complete = pending != null && pending === assets.pendingReads;
        saved = { key, value, revision: complete ? null : assets?.revision };
      }
      if (project) project(surface, w / dpr, h / dpr, saved.value, fresh);
      else ctx.drawImage(surface, 0, 0, w / dpr, h / dpr);
    } catch {
      // Some hosts expose incomplete drawing or compositing support. A
      // genuine renderer error will still surface when we retry directly.
      unsupported = true;
      release();
      return draw(ctx);
    }
    return saved.value;
  }
  return { paint, invalidate, release };
}

// Keep both drawing and input in logical screen coordinates. Direct drawing
// is already at the correct origin when a host has no usable offscreen API.
function createRegionLayer(adapter, assets, maxPixels) {
  const layer = createFrameLayer(adapter, { assets, transparent: true, maxPixels });
  function paint(ctx, region, key, draw) {
    const { x, y } = region;
    return layer.paint(
      ctx,
      region,
      key,
      (target) => {
        if (target === ctx) return draw(ctx);
        target.save();
        try {
          target.translate(-x, -y);
          return draw(target);
        } finally {
          target.restore();
        }
      },
      (image, w, h) => ctx.drawImage(image, x, y, w, h),
    );
  }
  return { paint, release: layer.release, invalidate: layer.invalidate };
}

// Copy whole device pixels. Include a one-pixel guard for a fractional
// clip edge, including after changing the device pixel ratio.
function copyRegion(ctx, image, dpr, area, originX = 0, originY = 0) {
  const x = Math.max(0, Math.floor((area.x - originX) * dpr) - 1);
  const y = Math.max(0, Math.floor((area.y - originY) * dpr) - 1);
  const w = Math.min(image.width, Math.ceil((area.x - originX + area.width) * dpr) + 1) - x;
  const h = Math.min(image.height, Math.ceil((area.y - originY + area.height) * dpr) + 1) - y;
  if (w > 0 && h > 0)
    ctx.drawImage(image, x, y, w, h, originX + x / dpr, originY + y / dpr, w / dpr, h / dpr);
  return { x: originX + x / dpr, y: originY + y / dpr, width: w / dpr, height: h / dpr };
}

module.exports = { createFrameLayer, createRegionLayer, copyRegion };
