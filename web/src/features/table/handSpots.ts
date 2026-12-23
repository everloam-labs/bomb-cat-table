import { read } from '../../app/store';
import { handOf } from '../../game/core';
import type { State } from '../../game/types';
import { fanPose, type Spot } from './cardMotion';

// Selection moves the card face, never its slot. A horizontal swipe shifts
// every slot by the same distance, without changing their layout.
export function measureHand(s: State) {
  const slots = new Map<number, Spot>();
  const hand = document.getElementById('hand');
  const row = hand?.getBoundingClientRect();
  const origin = hand?.parentElement?.scrollLeft ?? 0;
  const measured = { slots, origin, scrollLeft: origin };
  if (!row) return measured;
  const { dealing } = read();
  for (const { id } of handOf(s)) {
    const slot = document.getElementById('hand-' + id);
    if (!slot) continue;
    // Preserve fractional pixels for the opening. Later ignore any layout
    // spring still closing a gap left by an outgoing card.
    const box = dealing ? slot.getBoundingClientRect() : undefined;
    const width = box?.width ?? slot.offsetWidth;
    slots.set(id, {
      x: (box?.left ?? row.left + slot.offsetLeft) + width / 2,
      y: row.top + row.height / 2,
      width,
    });
  }
  return measured;
}

export function handSpots(s: State, measured = measureHand(s), selected = read().choice.ids) {
  const { slots, origin, scrollLeft } = measured;
  const dx = origin - scrollLeft;
  const positions = new Map<number, Spot>();
  for (const [id, slot] of slots) {
    const pose = selected.includes(id)
      ? { rise: -14, angle: 0 }
      : fanPose(positions.size, slots.size);
    positions.set(id, { ...slot, x: slot.x + dx, y: slot.y + pose.rise, angle: pose.angle });
  }
  return positions;
}
