import type { BubblePlacement } from '../../ui/SpeechBubble';

type Rect = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;
type Anchor = Rect & { seat: number; badge?: Rect };
type Space = Rect & { above: boolean };
type Layout = {
  arena: Rect;
  row: Rect;
  bar: Rect;
  controls: Rect;
  discard: Rect;
  obstacles: Rect[];
  anchors: Anchor[];
};

const center = (box: Rect) => (box.left + box.right) / 2;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

// Leave space for the artwork, four 14px characters, and the paper margins.
export function fitsEmoteCaption(width: number, height: number) {
  return width >= 128 && height >= 44;
}

// A protected rectangle can leave space on any of its four sides.
function around(space: Space, block: Rect): Space[] {
  if (
    space.right <= block.left ||
    space.left >= block.right ||
    space.bottom <= block.top ||
    space.top >= block.bottom
  )
    return [space];
  return [
    { ...space, bottom: block.top },
    { ...space, top: block.bottom },
    { ...space, right: block.left },
    { ...space, left: block.right },
  ].filter((s) => s.right - s.left >= 32 && s.bottom - s.top >= 28);
}

function fit(space: Space, anchor: Anchor, limit: number) {
  const available = Math.floor(space.bottom - space.top);
  let width = Math.min(Math.floor(space.right - space.left), limit, available * 3);
  if (width < 32 || available < 28) return;
  let height = Math.min(available, Math.round((width * 104) / 220));
  const captioned = fitsEmoteCaption(width, height);
  if (!captioned) {
    // The tail takes about a fifth of the height. Keep the rest nearly square.
    width = Math.min(width, 72, Math.max(32, Math.round(available * 0.84)));
    height = Math.min(available, Math.round(width * 1.22));
  }
  const self = anchor.seat === 0;
  const x = center(anchor);
  const ideal = self ? anchor.right - width : x - width / 2;
  const left = clamp(ideal, space.left, space.right - width);
  const top = space.above ? space.bottom - height : space.top;
  const corner = Math.min(width * 0.3, 15);
  const tip = clamp(x - left, corner, width - corner);
  const distance =
    Math.abs(x - left - tip) +
    Math.abs(space.above ? anchor.top - top - height : top - anchor.bottom);
  // An icon is square: prefer the side that gives it more room on its shorter axis.
  const score = captioned
    ? width + height * 0.6 - distance * 2 + (space.above ? 0 : 30)
    : Math.min(width, height * 0.81) * 2 - distance + (space.above ? 0 : 8);
  return { left, top, width, height, tip, above: space.above, score };
}

export function emoteLayout({ text, ...layout }: Layout & { text: Rect[] }) {
  // Keep the log and discard caption readable unless doing so would hide a sticker.
  const clear = placeBubbles({ ...layout, obstacles: [...layout.obstacles, ...text] });
  return Object.keys(clear).length === layout.anchors.length ? clear : placeBubbles(layout);
}

function placeBubbles({ arena, row, bar, controls, discard, obstacles, anchors }: Layout) {
  const result: Record<number, BubblePlacement> = {};
  const flat = controls.left >= discard.right;
  const seats = anchors.filter((a) => a.seat !== 0).sort((a, b) => a.left - b.left);
  const self = anchors.find((a) => a.seat === 0);
  const blocked = [...obstacles];
  const first = arena.left + 6,
    last = arena.right - 6;

  function place(anchor: Anchor, spaces: Space[], limit: number) {
    const clear = blocked.reduce((rooms, block) => rooms.flatMap((r) => around(r, block)), spaces);
    // The discard zone is a last resort. The stock and other bubbles are always excluded.
    const candidates = [...clear.flatMap((r) => around(r, discard)), ...clear];
    let best: ReturnType<typeof fit>;
    for (const space of candidates) {
      const candidate = fit(space, anchor, limit);
      if (!candidate) continue;
      if (
        candidate.left < discard.right &&
        candidate.left + candidate.width > discard.left &&
        candidate.top < discard.bottom &&
        candidate.top + candidate.height > discard.top
      )
        candidate.score -= 140;
      if (!best || candidate.score > best.score) best = candidate;
    }
    if (!best) return;
    const { left, top, width, height, tip, above } = best;
    result[anchor.seat] = {
      left: left - anchor.left,
      top: top - anchor.top,
      width,
      height,
      tip,
      above,
    };
    blocked.push({
      left: left - 4,
      top: top - 5,
      right: left + width + 4,
      bottom: top + height + 5,
    });
  }

  // Share the row between current senders, not all players. Adjacent bubbles
  // keep separate columns even when both are entering or leaving together.
  for (const [i, anchor] of seats.entries()) {
    const x = center(anchor);
    const left = i ? (center(seats[i - 1]) + x) / 2 + 2 : first;
    const right = seats[i + 1] ? (center(seats[i + 1]) + x) / 2 - 2 : last;
    const badge = anchor.badge;
    const top = flat ? anchor.bottom + 1 : Math.max(anchor.bottom, badge?.bottom ?? 0) + 6;
    const bottom = Math.min(anchor.top, badge?.top ?? anchor.top) - 4;
    place(
      anchor,
      [
        { left, right, above: false, top, bottom: bar.top - 2 },
        { left, right, above: true, top: arena.top, bottom },
      ],
      Math.min(200, Math.max(134, Math.round((last - first) * 0.45))),
    );
  }

  // The player has the whole left edge. Let narrow opponent columns
  // reserve their only openings before expanding the player's sticker.
  if (self && !flat) {
    const large = self.right - self.left >= 40;
    place(
      self,
      [
        {
          above: true,
          left: first + 2,
          right: last,
          top: row.bottom + 6,
          bottom: self.top - (large ? 20 : 13),
        },
      ],
      large ? 220 : 180,
    );
  }

  if (self && flat) {
    place(
      self,
      [
        {
          above: true,
          left: first,
          right: self.left - 8,
          top: row.bottom + 2,
          bottom: Math.max(self.bottom + 20, discard.top - 2),
        },
      ],
      144,
    );
  }
  return result;
}
