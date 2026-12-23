'use strict';

const { rect, bottom, centered } = require('../layout.js');
const { box, theme, text } = require('../theme.js');

// Keep the turn on the felt. The title, cards and confirmation share one safe
// column with no backdrop or window. Tall readers can borrow the hand rail.
function tableSpace(layout, mode) {
  if (!mode || mode === 'target') return null;
  const safe = layout.modalSafe ?? layout.safe;
  const { arena, hand } = layout.table;
  const full =
    ['guide', 'codex'].includes(mode) ||
    (mode === 'menu' && bottom(hand) - arena.y < 488) ||
    (mode === 'detail' && bottom(hand) - arena.y < 496);
  if (full) return { host: safe, surface: 'page' };
  const height = hand.y - arena.y - 6;
  const retainHand =
    ['peek', 'alter', 'room', 'defuse', 'emote', 'discard', 'reclaim'].includes(mode) &&
    height >= (mode === 'defuse' ? 366 : mode === 'emote' ? 262 : 232);
  return {
    host: rect(safe.x, arena.y, safe.width, retainHand ? height : bottom(hand) - arena.y),
    surface: retainHand ? 'seats-hand' : 'seats',
  };
}

function boardAreas(host, onClose, plain = false) {
  const width = Math.min(496, host.width - Math.min(44, Math.floor(host.width * 0.106)));
  const area = centered(host, width, host.height);
  const headerH = onClose ? 48 : area.height < 320 ? 30 : 40;
  const footerH = plain ? 58 : 54;
  const header = rect(area.x, area.y, width, headerH);
  const footer = rect(area.x, bottom(area) - footerH, width, footerH);
  const body = rect(area.x, bottom(header), width, footer.y - bottom(header));
  return { header, body, footer };
}

function drawBoardFrame(ctx, host, { title, onClose, zones, plain = false }) {
  const areas = boardAreas(host, onClose, plain);
  const { header } = areas;
  const { width, height: headerH } = header;
  const mid = header.x + width / 2,
    y = header.y + headerH / 2;
  ctx.save();
  text(ctx, title, mid, y, {
    color: '#ffe196',
    size: width < 300 ? 17 : 19,
    weight: 800,
    maxWidth: width - (onClose ? 100 : 12),
  });
  if (onClose) {
    const back = rect(header.x, header.y + 2, 50, 44);
    text(ctx, '‹ 返回', back.x + 24, y, {
      color: zones.pressedId === 'modal-close' ? theme.gold : theme.cream,
      size: 13,
      weight: 700,
    });
    zones.push({ id: 'modal-close', rect: back, onTap: onClose });
  }
  ctx.restore();
  return areas;
}

function drawTurnContext(ctx, head, state, notice) {
  const width = Math.min(226, head.width);
  const message =
    '第 ' +
    state.turn +
    ' 回合   ·   牌库 ' +
    state.deck.length +
    '   ·   弃牌 ' +
    state.discard.length;
  ctx.save();
  const strip = centered({ ...head, width }, width, Math.min(32, head.height - 4));
  box(ctx, strip, 'rgba(20,15,10,.74)', 'rgba(255,213,119,.28)', 16, 1);
  text(ctx, notice || message, head.x + width / 2, head.y + head.height / 2, {
    size: 13,
    weight: 700,
    maxWidth: width - 14,
    color: theme.cream,
  });
  ctx.restore();
}

module.exports = { tableSpace, drawBoardFrame, boardAreas, drawTurnContext };
