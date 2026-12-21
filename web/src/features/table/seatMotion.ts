import type { Spot } from './cardMotion';
import { rules } from '../../game/core';

export const visibleCards = rules.startingHandSize;
export const rackWidth = 2.55;

export function miniPose(i: number, count: number) {
  const d = i - (Math.min(count, visibleCards) - 1) / 2;
  return { x: d * 0.44, y: Math.abs(d) * 0.06, angle: d * 11 };
}

// The rack's width and center stay put as the count changes. Both the flight
// and the resting miniature use this same local coordinate system.
export function rackSpot(seat: number, count?: number): Spot | undefined {
  const r = document.getElementById('rack-' + seat)?.getBoundingClientRect();
  if (!r?.width) return;
  const w = r.width / rackWidth;
  const center = { x: r.left + r.width / 2, y: r.top + r.height / 2, width: w, angle: 0 };
  return count && count <= visibleCards ? rackSlot(center, count, count - 1) : center;
}

function rackSlot(center: Spot, count: number, index: number): Spot {
  const pose = miniPose(index, count);
  return {
    x: center.x + pose.x * center.width,
    y: center.y + pose.y * center.width,
    width: center.width,
    angle: pose.angle,
  };
}

// Remove the rightmost backs; only the remaining ones need to fan back in.
// Five-card plays share the width of the visible fan without inventing a slot.
export function departure(center: Spot, count: number, size: number, index: number) {
  const last = Math.min(count, visibleCards) - 1;
  const step = size > 1 ? Math.min(1, last / (size - 1)) : 1;
  return rackSlot(center, count, last - (size - index - 1) * step);
}

export const openingGap = 140;
export const openingMs = 310;

// Racks, travelling packets and the player's rail share the same contact
// points. Overlap by about one display frame to keep handoffs continuous.
export const swapTiming = { lift: 0.22, land: 0.76, overlap: 0.025 };
