import { smooth, spreadTransform, type SpreadSize } from './spreadMotion';
import type { discardPose } from './cardMotion';

const reach = 0.32;
const arcHeight = 1.94;
const tiltedWidth = 1.3;
const header = 42;

export function discardFan(bounds: DOMRect, pile: DOMRect, count: number) {
  const height = bounds.height - header;
  const room = bounds.width - 24;
  const width = Math.min(164, pile.width * 1.16, height / arcHeight, room / 3.4);
  // Keep the exposed titles readable. Extra cards extend the strip without
  // changing the size of a face or flattening the visible arc.
  const span = room - tiltedWidth * width;
  const step = Math.min(width * 1.02, Math.max(26, width * 0.46, span / Math.max(1, count - 1)));
  const length = Math.max(0, count - 1) * step;
  const travel = Math.min(length, span);
  const size: SpreadSize = { compact: false, width, travel, start: 0, stockY: 0, scale: 1 };
  const space = (height - arcHeight * width) / 2;
  const left = (bounds.width - travel) / 2;
  const top = header + space + 1.06 * width;
  const stack = {
    x: pile.left + pile.width / 2 - bounds.left - left,
    y: pile.top + pile.height / 2 - bounds.top - top,
    zoom: pile.width / width,
  };

  function slot(index: number) {
    return {
      left: left + index * step,
      target: index * step,
      indexed: step < width * 0.95 && index !== count - 1,
      prepareAt: (reach * 0.72 * (index + 1)) / count,
    };
  }
  const overflow = Math.round(length - travel);
  const resting = (target: number) =>
    `translateX(${-target}px) ${spreadTransform(size, target, 1)}`;
  return {
    stack,
    leftEdge: resting(0),
    rightEdge: resting(travel),
    slot,
    size,
    width,
    space,
    top,
    step,
    overflow,
  };
}

export type DiscardFan = ReturnType<typeof discardFan>;

// Native scrolling places each slot horizontally. Animate relative to that
// slot so only the visible section gets the bomb fan's left-to-right sweep.
export function discardTransform(
  fan: DiscardFan,
  slot: ReturnType<DiscardFan['slot']>,
  start: ReturnType<typeof discardPose> | undefined,
  progress: number,
  scroll: number,
) {
  const { size, stack, width } = fan;
  const x = slot.target - scroll;
  // Native scrolling moves the hidden ends of a long row. Their poses
  // stay on the same tangent until a card enters the visible arc.
  if (progress === 1) {
    if (x <= 0) return fan.leftEdge;
    if (x >= size.travel) return fan.rightEdge;
  }
  const sweep = smooth((progress - reach) / (1 - reach));
  if (
    !start &&
    progress < 1 &&
    (progress < reach || x < -width * 1.5 || x > size.travel * sweep + width * 1.5)
  )
    return 'scale(0)';
  if (progress < reach) {
    const loose = 1 - smooth(progress / (reach * 0.55));
    const pickup = spreadTransform(size, 0, smooth(progress / reach), 0, {
      x: stack.x + (start?.dx ?? 0) * width * stack.zoom * loose,
      y: stack.y,
      angle: (start?.angle ?? 0) * loose,
      zoom: (1 + ((start?.scale ?? 1) - 1) * loose) * stack.zoom,
    });
    return `translateX(${-x}px) ${pickup}`;
  }
  // Partially clipped cards follow the tangent at the edge. Keep the top
  // packet together until it reaches that edge even after a long swipe.
  const target = Math.min(size.travel, Math.max(0, x));
  const over = x - target;
  const extra =
    Math.min(over, width * 1.5) * (over < 0 ? smooth(sweep * 4) : smooth((sweep - 0.75) * 4));
  return `translateX(${extra - x}px) ${spreadTransform(size, target, sweep)}`;
}
