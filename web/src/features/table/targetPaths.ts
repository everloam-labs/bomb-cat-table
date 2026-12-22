const center = (box: DOMRect) => box.left + box.width / 2;
const up = 'l-9 14 9 -4 9 4 Z';
const down = 'l-9 -14 9 4 9 -4 Z';

export function handPath(slot: DOMRect, target: DOMRect, bar: DOMRect) {
  const a = Math.max(10, Math.min(innerWidth - 10, center(slot)));
  const b = slot.top - 15;
  const x = center(target);
  const y = target.bottom + 10;
  const flat = bar.left > innerWidth * 0.4;
  // Arc around the controls instead of drawing across the button text.
  const side = x < a ? -1 : 1;
  const bend = flat
    ? Math.min(bar.left * 0.8, a - 120)
    : Math.max(12, Math.min(innerWidth - 12, a + side * innerWidth * 0.32));
  const fromY = flat ? b : b - (b - y) * 0.18;
  const toY = y + Math.max(40, (b - y) * 0.34);
  return {
    a,
    b,
    curve: `M${a} ${b} C${bend} ${fromY} ${x} ${toY} ${x} ${y}`,
    head: `M${x} ${y} ${up}`,
  };
}

function across(a: number, b: number, x: number, y: number, dip: number) {
  const dx = Math.sign(x - a);
  const span = (x - a) / 3;
  return {
    a,
    b,
    curve: `M${a} ${b} C${a + span} ${b + dip} ${x - span} ${y + dip} ${x} ${y}`,
    head: `M${x} ${y} l${-12 * dx} -6 ${3 * dx} 6 ${-3 * dx} 6 Z`,
  };
}

function badge(el: HTMLElement) {
  return el.querySelector('[data-seat-badge]')?.getBoundingClientRect();
}

// On short tables the status badge fills the gap directly below the seat.
// Attach to the side facing the other endpoint instead of covering its text.
function beside(box: DOMRect, direction: number, label?: DOMRect) {
  if (!label) return center(box);
  return direction > 0 ? label.right + 6 : label.left - 6;
}

export function seatPath(start: HTMLElement, end: HTMLElement, stage: HTMLElement) {
  const from = start.getBoundingClientRect();
  const to = end.getBoundingClientRect();
  const self = end.id === 'self';
  const side = Math.sign(center(to) - center(from));
  const row = start.parentElement!.getBoundingClientRect();
  const limit = (stage.querySelector('#risk')?.getBoundingClientRect().top ?? row.bottom + 70) - 6;
  const room = limit - row.bottom;
  const startBadge = badge(start);
  const endBadge = badge(end);
  const tight = room < 28 || stage.clientWidth < row.width - 1;
  const lane = row.bottom + Math.max(5, Math.min(11, room / 2));
  const a = tight ? beside(from, side, startBadge) : center(from);
  const b = tight ? lane : Math.max(from.bottom, startBadge?.bottom ?? 0) + 8;
  const x = center(to);
  if (self) {
    // Turn above the piles, then follow the edge of the table to my avatar.
    const y = to.top - 9;
    const bend = tight ? b : Math.min(y - 10, limit, b + 78);
    const radius = Math.max(0, Math.min(Math.abs(a - x) / 2, 75, (y - bend) / 2));
    const corner = x + Math.sign(a - x) * radius;
    return {
      a,
      b,
      curve: `M${a} ${b} Q${a} ${bend} ${corner} ${bend} Q${x} ${bend} ${x} ${bend + radius} V${y}`,
      head: `M${x} ${y} ${down}`,
    };
  }

  // Use the clear space between neighbours when there isn't room below them.
  if (tight) {
    if (Math.abs(Number(start.dataset.seat) - Number(end.dataset.seat)) === 1) {
      const left = start.querySelector('.seat-avatar')!.getBoundingClientRect();
      const right = end.querySelector('.seat-avatar')!.getBoundingClientRect();
      const origin = center(left) + side * (left.width / 2 + 9);
      const tip = center(right) - side * (right.width / 2 + 12);
      if ((tip - origin) * side > 32)
        return across(
          origin,
          left.top + left.height * 0.4,
          tip,
          right.top + right.height * 0.4,
          Math.min(14, Math.abs(tip - origin) * 0.1),
        );
    }
    return across(a, b, beside(to, -side, endBadge), lane, 0);
  }
  const y = Math.max(to.bottom, endBadge?.bottom ?? 0) + 8;
  const base = Math.max(b, y);
  const trough = base + Math.min(70, Math.max(7, limit - base), Math.abs(a - x) * 0.6);
  return {
    a,
    b,
    curve: `M${a} ${b} C${a} ${trough} ${x} ${trough} ${x} ${y}`,
    head: `M${x} ${y} ${up}`,
  };
}
