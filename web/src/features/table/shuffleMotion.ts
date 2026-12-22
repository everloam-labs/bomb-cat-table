import type { Spot } from './cardMotion';

// Work in a fixed .69 card space so the cropped edges land on whole pixels.
export const paperWidth = 138;
export const strips = 8;
export const stripHeight = 200 / strips;
export const riffle = 0.43;
export const bridge = 0.72;

export function shuffleSpace(stock: Spot, pile?: Spot) {
  const w = stock.width;
  const gap = (pile ? pile.x - pile.width / 2 : stock.x + w) - stock.x;
  // Allow a wide fan over the empty felt to the left, without covering the discard.
  const radius = Math.min(w * 1.57, (stock.x + gap) / 2 - 9);
  return {
    w,
    shift: Math.min(0, gap - radius - 9),
    fan: radius / 1.66,
    split: Math.min(w * 1.06, radius / 1.49),
    arch: Math.min(w * 1.18, radius / 0.94),
  };
}

type Space = ReturnType<typeof shuffleSpace>;

// All layers occupy the same space at either end. Alternating the sides in
// paint order lets a newly released edge fall on the preceding one.
export function shuffleFrames({ w, shift, fan, split, arch }: Space, i: number, count: number) {
  const side = i % 2 ? 1 : -1;
  const level = i / (count - 1);
  const layer = Math.floor(i / 2);
  const layers = Math.ceil((count - (i % 2)) / 2);
  const spread = layers > 1 ? 1 - layer / (layers - 1) : 0.45;
  const angle = 12 + 62 * spread;
  const radians = (angle * Math.PI) / 180;
  const depth = (1 - level) * 0.045 * w;
  const release = riffle + 0.14 * level;
  const cascade = bridge + 0.105 * level;

  function pose(
    t: number,
    x: number,
    y: number,
    rotation: number,
    width: number,
    pitch = 1,
    { length = 1, curl = 0, bow = 0 } = {},
  ) {
    const scale = width / paperWidth;
    const transform = `translate(${x}px, ${y}px) rotate(${rotation}deg) scale(${scale * pitch}, ${scale * length})`;
    // After a quarter turn, the paper's local X axis points up the table.
    // Riffle from a held end, then bend around the middle with both ends down.
    const lift = (u: number) => {
      const tip = side < 0 ? u : 1 - u;
      return ((curl * tip ** 2 + 4 * bow * u * (1 - u)) * paperWidth) / pitch;
    };
    return { t, transform, lift };
  }

  const open = (t: number, turn: number) =>
    pose(
      t,
      shift + side * fan * (0.35 + 0.46 * Math.sin(radians)),
      fan * (0.17 - 0.42 * Math.cos(radians)),
      side * (angle + turn),
      fan,
      0.94,
    );
  const raised = (t: number, curl: number) =>
    pose(
      t,
      shift + side * split * 0.652,
      split * (0.14 - level * 0.13),
      -90 + side * 4,
      split,
      0.71,
      { length: 0.91, curl },
    );
  const flat = (t: number, curl: number) =>
    pose(t, shift + side * split * 0.56, split * (0.2 - level * 0.14), -90, split, 0.68, { curl });
  const crown = (t: number) =>
    pose(t, shift * 0.55 + side * arch * 0.014, (0.25 - 0.12 * level) * arch, -90, arch, 0.62, {
      length: 0.8,
      bow: 0.37 + level * 0.06,
    });
  const square = (t: number, bow: number) =>
    pose(t, shift * 0.55, (0.14 - 0.09 * level) * arch, -90, arch, 0.77, { bow });

  return [
    pose(0, 0, depth, -2, w),
    pose(0.045, 0, depth - w * 0.112, 5, w * 1.02),
    open(0.145, -6),
    open(0.225, 3),
    pose(0.312, shift, depth - split * 0.12, -78 + side * 10, split, 0.81),
    pose(0.34, shift, depth - split * 0.07, -92, split, 0.76),
    raised(0.414, 0.31),
    raised(release, 0.39 + level * 0.09),
    flat(release + 0.046, -0.025),
    flat(release + 0.066, 0.025),
    flat(0.64, 0),
    crown(0.706),
    crown(cascade),
    square(cascade + 0.044, -0.028),
    square(cascade + 0.064, 0.013),
    pose(0.9, shift * 0.54, depth - 0.106 * w, -86, arch, 0.8),
    pose(0.94, shift * 0.21, depth - 0.085 * w, -26, w, 0.96),
    pose(0.97, 0, depth + 0.025 * w, 2, w * 0.98),
    pose(1, 0, depth, -2, w),
  ];
}

// Neighbouring strips share the exact same point on the curve. Interpolating
// the slope as well as the offset keeps the printed border continuous.
export function bendStrip(lift: (u: number) => number, index: number) {
  const a = lift(index / strips);
  const b = lift((index + 1) / strips);
  // A non-zero Z keeps WebKit from decomposing this shear into a 2D
  // rotation and scale. The slope must interpolate linearly, even mid-snap.
  return `matrix3d(1,0,0,0,${(b - a) / stripHeight},1,0,0,0,0,1,0,${a},0,0.01,1)`;
}
