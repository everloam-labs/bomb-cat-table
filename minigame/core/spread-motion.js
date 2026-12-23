// Move the packet along the same arc in both directions. Each card stays at
// its own slot until the leading edge passes it on the return trip.
const clamp = (n) => Math.min(1, Math.max(0, n));
const smooth = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n));

function spreadPose(size, target, sweep, home) {
  // In the owner's view every card starts and ends at its own hand slot.
  // The open arc still matches the other two views, including for a single card.
  if (home) {
    const end = spreadPose(size, target, 1);
    const mix = (a, b) => a + (b - a) * sweep;
    return {
      x: mix(home.x, end.x),
      y: mix(home.y, end.y) - 0.16 * size.width * Math.sin(Math.PI * sweep),
      angle: mix(home.angle, end.angle),
      zoom: mix(home.zoom, end.zoom),
    };
  }
  const { compact, width, travel, start, stockY, scale } = size;
  const front = compact ? travel * sweep : start + (travel - start) * sweep;
  // A centered packet lives inside the row. Slide the origin to the left as
  // the packet opens so the right edge still picks cards up one by one.
  const onStock = compact ? 1 - smooth(sweep * 2) : start ? clamp(front / start) : 0;
  const x = Math.min(target, front) + (compact ? start * onStock : 0);
  const span = Math.min(compact ? 0.72 : 1, travel / (width * 3));
  const edge = travel ? clamp(x / travel) * 2 - 1 : 0;
  const arc = span * (1 - onStock);
  const rise = (0.015 - 0.31 * (1 - edge ** 2)) * arc;
  // The moving packet lifts the next card slightly before picking it up.
  const wave = smooth(1 - Math.abs(front - target) / width) * Math.sin(Math.PI * sweep);
  const y = (rise - 0.055 * wave) * width + stockY * onStock;
  const angle = -2 * onStock + edge * arc * 11;
  const zoom = 1 + (scale - 1) * onStock;
  return { x, y, angle, zoom };
}

const arcHeight = 1.94;
const tiltedWidth = 1.3;
const header = 42;

// Same paper width, exposed title and curvature on the DOM and Canvas tables.
// Long piles grow horizontally without squeezing the readable edge of a card.
function discardLayout(viewWidth, viewHeight, pileWidth, count) {
  const height = viewHeight - header;
  const room = viewWidth - 24;
  const width = Math.min(164, pileWidth * 1.16, height / arcHeight, room / 3.4);
  // Keep the exposed titles readable. Extra cards extend the strip without
  // changing the size of a face or flattening the visible arc.
  const span = room - tiltedWidth * width;
  const step = Math.min(width * 1.02, Math.max(26, width * 0.46, span / Math.max(1, count - 1)));
  const length = Math.max(0, count - 1) * step;
  const travel = Math.min(length, span);
  const size = { compact: false, width, travel, start: 0, stockY: 0, scale: 1 };
  const space = (height - arcHeight * width) / 2;
  const left = (viewWidth - travel) / 2;
  const top = header + space + 1.06 * width;
  return { size, step, width, left, space, top, overflow: Math.round(length - travel) };
}

module.exports = { clamp, smooth, spreadPose, discardLayout };
