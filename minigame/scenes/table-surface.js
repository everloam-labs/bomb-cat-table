'use strict';

const { theme, box, gradient, imageContain, imageCover } = require('../ui/theme.js');
const { rect, right, bottom, inset } = require('../ui/layout.js');
const { icon } = require('../ui/components/icon.js');
const { drawBubble, drawCount } = require('../ui/components/avatar.js');

function drawFelt(ctx, bounds, media) {
  const { width, height } = bounds;
  const portrait = height > width;
  const image = media?.imageFor(portrait ? 'bgPortrait' : 'bgTable');
  ctx.fillStyle = '#190f0b';
  // A fractional device scale can round the backing store up by one pixel.
  ctx.fillRect(0, 0, width + 1, height + 1);
  if (portrait && image?.width) {
    const h = (width * image.height) / image.width;
    ctx.drawImage(image, 0, 0, width, h);
    const edge = Math.min(h, height);
    ctx.fillStyle = gradient(
      ctx,
      edge * 0.64,
      edge * 0.36,
      'rgba(25,15,11,0)',
      'rgba(25,15,11,.2)',
      '#190f0b',
    );
    ctx.fillRect(0, 0, width, height);
  } else if (!imageCover(ctx, image, rect(0, 0, width, height))) {
    ctx.fillStyle = gradient(ctx, 0, height, '#193628', '#0b432d', '#190f0b');
    ctx.fillRect(0, 0, width, height);
  }
  if (ctx.createRadialGradient) {
    const light = ctx.createRadialGradient(
      width / 2,
      height,
      1,
      width / 2,
      height,
      Math.min(width, height / 2),
    );
    if (light) {
      light.addColorStop(0, 'rgba(155,81,32,.38)');
      light.addColorStop(1, 'rgba(155,81,32,0)');
      ctx.fillStyle = light;
      ctx.fillRect(0, height * 0.5, width, height * 0.5);
    }
  }
}

function drawNav({ ctx, view, head, controls }) {
  const { add, open, write } = controls;
  const online = view.mode === 'online';
  const items = [
    ['history', '第 ' + view.state?.turn + ' 回合', 'history'],
    ['menu', '牌局', 'sliders'],
  ];
  const roomW = online ? Math.min(86, head.width - 44 * items.length) : 0;
  const w = Math.min(76, (head.width - roomW) / items.length);
  const nav = rect(head.x, head.y, roomW + w * items.length, 44);
  box(ctx, nav, gradient(ctx, nav.y, 44, '#482c1f', '#241610'), '#b98043', 15, 1.2);
  box(ctx, inset(nav, 2), null, 'rgba(255,239,182,.12)', 13, 1);
  if (online) {
    const room = rect(head.x, head.y, roomW, 44);
    write(ctx, '房号', rect(room.x, room.y + 5, roomW, 14), { size: 10, color: '#e7d2ac' });
    write(ctx, view.room?.code, rect(room.x + 3, room.y + 18, roomW - 6, 22), {
      size: 14,
      color: theme.gold,
    });
    add(room, 'room', () => open('room'));
  }
  items.forEach(([id, label, symbol], i) => {
    const r = rect(nav.x + roomW + w * i, nav.y, w, 44);
    icon(ctx, symbol, r.x + w / 2, r.y + 13, 16, theme.cream);
    write(ctx, label, rect(r.x, r.y + 22, w, 17), { size: 11, color: theme.cream });
    add(r, id, () => open(id));
  });
}

function tableMetrics(adapter){
  const sys=adapter.getSystemInfoSync?.()??adapter.getSystemInfo?.()??adapter.systemInfo?.()??adapter.metrics?.()??{};
  return {...sys,width:sys.width??sys.windowWidth??sys.screenWidth??375,height:sys.height??sys.windowHeight??sys.screenHeight??667,
    menuButton:sys.menuButton??adapter.getMenuButtonBoundingClientRect?.()??adapter.menuButton?.()};
}

function tablePlane(layout, state) {
  const { arena, hand, opponents, actions } = layout.table;
  const count = state.p.length - 1;
  const step = opponents.width / Math.max(1, count);
  const compact = opponents.height < 91 || step < 52;
  const w = Math.min(compact ? 41 : 56, step - 9, opponents.height - (compact ? 40 : 48));
  const seats = [hand];
  for (let i = 0; i < count; i++) {
    const bow = Math.min(6, Math.abs(i - (count - 1) / 2) * 4);
    seats.push(rect(opponents.x + step * (i + 0.5) - w / 2, opponents.y + bow + 1, w, w + 16));
  }
  const short = arena.height < 208;
  const ph = Math.min(223, arena.width * 0.47, Math.max(54, arena.height - (short ? 68 : 97)));
  const pw = ph * 0.69;
  const top = arena.y + (short ? 29 : 38) + Math.max(0, arena.height - ph - 124) * 0.5;
  const gap = Math.min(arena.width * 0.216, pw / 2 + 26);
  const mid = arena.x + arena.width / 2;
  const pile = rect(mid - gap - pw / 2, top, pw, ph);
  const discard = rect(mid + gap - pw / 2, top, pw, ph);
  const captionY = top - (short ? 25 : 32);
  const tagWidth = Math.min(147, arena.width * 0.413);
  const countBottom = Math.max(...seats.slice(1).map((face) => bottom(face) + (compact ? 16 : 21)));
  // Keep both ends of a public arrow in the lane between counts and labels.
  const lane = Math.min(captionY - 5, countBottom + 7);
  return { seats, pile, discard, step, compact, arena, hand, actions, lane, captionY, tagWidth };
}

function drawOpponents({ ctx, view, plane, media, drawAvatar }) {
  const s = view.state;
  const active = s.phase === 'favor' ? s.pending.target : s.actor;
  const backImage = media.imageFor('back');
  const colors = ['#a2ded6', '#c1b4ff', '#ffd1bc', '#f4dc9a'];
  for (let i = 1; i < s.p.length; i++) {
    const p = s.p[i],
      face = plane.seats[i];
    drawAvatar(ctx, face, {
      bg: colors[(i - 1) % colors.length],
      image: media.imageFor('avatars', p.avatar ?? i),
      label: p.name,
      labelWidth: Math.min(96, plane.step - 4),
      count: view.dealShown ? undefined : p.h.length,
      due: active === i ? s.due : 0,
      bombs: p.defusedCount || 0,
      active: p.alive && active === i,
      dead: !p.alive,
      compact: plane.compact,
      backImage,
    });
  }
}

// Keep each avatar stationary while the incoming backs land at its seat.
function drawDealCounts(ctx, plane, view, media) {
  const image = media.imageFor('back');
  for (let i = 1; i < plane.seats.length; ++i) {
    const seat = plane.seats[i];
    drawCount(ctx, { ...seat, height: seat.width }, view.dealShown[i], image, plane.compact);
  }
}

function logBounds(view, plane) {
  const { arena, pile } = plane;
  const log = view.state.log;
  if (!view.viewReady || !log?.length) return;
  const h = bottom(arena) - bottom(pile) - 10;
  const rows = Math.min(log.length, Math.floor((h - 4) / 19), 3);
  if (rows < 1) return;
  const w = Math.min(328, arena.width * 0.64);
  const boxH = rows * 19 + 5;
  const bounds = rect(right(arena) - w - 6, bottom(arena) - boxH, w, boxH);
  return { ...bounds, rows };
}

function drawLog({ ctx, view, plane, controls }) {
  const region = logBounds(view, plane);
  if (!region) return;
  const w = region.width,
    log = view.state.log;
  const { rows } = region;
  box(ctx, region, 'rgba(6,26,20,.64)', null, 10);
  for (let i = 0; i < rows; i++) {
    const entry = log[i];
    const color = ['defuse', 'out', 'nope'].includes(entry.mode)
      ? '#ffc582'
      : i === 0
        ? '#fffbef'
        : '#c5daca';
    controls.write(
      ctx,
      entry.text,
      rect(region.x + 10, bottom(region) - (i + 1) * 19 - 2, w - 20, 19),
      { color, align: 'left', size: 12, weight: i === 0 ? 700 : 500 },
    );
  }
  controls.add(region, 'log', () => controls.open('history'));
}

function drawSticker({ ctx, view, plane, media, at }) {
  const e = view.emote;
  if (!e || e.until <= at || !plane.seats[e.seat]) return;
  const { arena, lane, captionY, pile } = plane;
  const face = plane.seats[e.seat];
  const image = e.id ? media.imageFor('emotes', e.id) : null;
  const x = face.x + face.width / 2;
  const available = captionY - lane - 4;
  if (e.seat && e.id && available < 47) {
    // On a short table, use the empty space beside the speaker first.
    // Keep both the tail and neighbouring turn badges inside the gap.
    const previous = e.seat > 1 ? right(plane.seats[e.seat - 1]) + 14 : arena.x;
    const next = plane.seats[e.seat + 1];
    const leftRoom = face.x - 14 - previous;
    const rightRoom = (next ? next.x - 14 : right(arena)) - right(face) - 14;
    const width = Math.max(leftRoom, rightRoom);
    if (width >= 92) {
      const after = rightRoom >= leftRoom;
      return drawBubble(ctx, {
        x: after ? right(face) : face.x,
        y: face.y + face.width / 2,
        side: after ? 'right' : 'left',
        bounds: rect(after ? right(face) + 14 : previous, face.y, width, face.width),
        compact: width < 120 || face.width < 47,
        message: e.text,
        image,
      });
    }
  }
  if (e.seat && available >= 30) {
    return drawBubble(ctx, {
      x,
      y: lane + 1,
      message: e.text,
      bounds: arena,
      image,
      compact: available < 47,
    });
  }
  if (e.seat && image) {
    // On short tables keep the deck odds and the rack count unobstructed.
    const size = Math.min(37, face.width * 0.78);
    const area = rect(right(face) - size + 5, face.y + face.width - size + 1, size, size);
    box(ctx, area, '#fff4d9', '#422412', size * 0.38, 1.5);
    imageContain(ctx, image, inset(area, 1));
    return area;
  }
  const log = logBounds(view, plane);
  const width = log ? log.x - arena.x - 5 : arena.width;
  const limits = { ...arena, width };
  const compact = bottom(arena) - bottom(pile) < 58 || width < 115;
  const message = e.seat && !e.id ? view.state.p[e.seat].name + ' · ' + e.text : e.text;
  return drawBubble(ctx, {
    x: arena.x + 16,
    y: bottom(arena) - 1,
    above: true,
    message,
    bounds: limits,
    image,
    compact,
  });
}

module.exports = { tableMetrics,
  drawFelt,
  drawNav,
  tablePlane,
  drawOpponents,
  drawLog,
  drawSticker,
  drawDealCounts,
  logBounds,
};
