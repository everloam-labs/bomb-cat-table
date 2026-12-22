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

module.exports = { clamp, smooth, spreadPose };
