'use strict';

// Changing either bitmap dimension resets the transform. Some game hosts
// only expose scale(), so repeated scene entries must not multiply the DPR.
const density = new WeakMap();
function configureCanvas(canvas, ctx, width, height, dpr) {
  const resized = canvas.width !== width || canvas.height !== height;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  if (canvas.width !== width || canvas.height !== height) return false;
  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  } else if (typeof ctx.scale === 'function') {
    const factor = dpr / (resized ? 1 : (density.get(ctx) ?? 1));
    if (factor !== 1) ctx.scale(factor, factor);
    density.set(ctx, dpr);
  } else return false;
  return true;
}

module.exports = { configureCanvas };
