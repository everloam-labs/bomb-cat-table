import { read } from '../../app/store';
import { handOf } from '../../game/core';
import type { State } from '../../game/types';
import { fanPose, type Spot } from './cardMotion';

export function handSpots(s: State) {
  const hand = handOf(s);
  const positions = new Map<number, Spot>();
  const row = document.getElementById('hand')?.getBoundingClientRect();
  if (!row) return positions;
  const { choice, dealing } = read();
  hand.forEach(({ id }, index) => {
    const slot = document.getElementById('hand-' + id);
    if (!slot) return;
    const pose = choice.ids.includes(id) ? { rise: -14, angle: 0 } : fanPose(index, hand.length);
    // Opening slots are stationary, so retain fractional pixels for the handoff.
    // Later moves must ignore any layout spring still closing a gap.
    const box = dealing ? slot.getBoundingClientRect() : undefined;
    positions.set(id, {
      x: box ? box.left + box.width / 2 : row.left + slot.offsetLeft + slot.offsetWidth / 2,
      y: row.top + row.height / 2 + pose.rise,
      width: box?.width ?? slot.offsetWidth,
      angle: pose.angle,
    });
  });
  return positions;
}
