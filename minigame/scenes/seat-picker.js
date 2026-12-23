'use strict';

const { box, theme, text } = require('../ui/theme.js');
const { inset, rect } = require('../ui/layout.js');
const { drawButton } = require('../ui/components/button.js');

// One continuous row. Each segment owns its full width, including the
// transparent padding. A swipe sends at most one change to the room.
function drawSeatPicker(ctx, zones, row, { value, min = 2, max, select }) {
  const step = row.width / (max - 1);
  const at = ({ x, y, dx, dy }) => {
    if (Math.abs(dx) < Math.abs(dy) || y < row.y - 16 || y > row.y + row.height + 16) return;
    const n = 2 + Math.floor((x - row.x) / step);
    if (n >= min && n <= max) return n;
  };
  function choose(n) {
    if (n !== undefined && n !== value) select(n);
  }
  box(ctx, inset(row, 0, 1), '#21130f', '#70472f', 13, 1);
  for (let n = 2; n <= max; ++n) {
    const cell = rect(row.x + (n - 2) * step, row.y, step, row.height);
    const label = n + ' 人';
    if (value === n)
      drawButton(ctx, inset(cell, 1, 3), { label, variant: 'primary', fontSize: 13, radius: 10 });
    else
      text(ctx, label, cell.x + step / 2, cell.y + cell.height / 2, {
        size: 13,
        color: n < min ? '#998574' : theme.cream,
        weight: 700,
        align: 'center',
        maxWidth: step - 3,
      });
    if (n >= min)
      zones.push({
        id: 'seats-' + n,
        rect: cell,
        kind: 'drag',
        onTap: () => choose(n),
        preview: at,
        onRelease: (event) => choose(at(event)),
      });
  }
}

// Paint above the cached lobby so a moving finger never rebuilds the hero.
function seatPreview(ctx, zones, drag) {
  if (!drag?.id?.startsWith('seats-') || drag.released) return;
  const n = zones.find((z) => z.id === drag.id)?.preview?.(drag);
  const zone = zones.find((z) => z.id === 'seats-' + n);
  if (zone) box(ctx, inset(zone.rect, 1, 2), '#ffcf632d', theme.gold, 10, 2);
}

module.exports = { drawSeatPicker, seatPreview };
