'use strict';

const { stealHand } = require('../core/engine.js');
const { clamp, smooth, spreadPose } = require('../core/spread-motion.js');
const { box, theme } = require('../ui/theme.js');
const { rect } = require('../ui/layout.js');

const OPEN = 600,
  LIFT = 210,
  TAKE = 580;
const center = (r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width });
const lerp = (a, b, p) => a + (b - a) * p;
const height = (w) => 1.42 * w;

function raised(card, time) {
  return lerp(card.from, card.to, smooth((time - card.at) / LIFT));
}

// Only the owner has face-up tracks. Resolve the
// incoming card from the new hand only after the server has transferred it.
function createPairFan() {
  let fan = null;
  function clear() {
    fan = null;
  }
  function sync(view, time) {
    const { state: s, prefs, roundId } = view;
    if (!s || (fan && fan.roundId !== roundId)) clear();
    if (!s) return;
    const q = s.pending;
    if (s.phase === 'steal' && q) {
      const { source, target } = q;
      const count = s.p[target].h.length;
      if (!fan || fan.serial !== s.serial || fan.take !== undefined) {
        fan = {
          roundId,
          source,
          target,
          serial: s.serial,
          count,
          start: time,
          slot: null,
          cards: Array.from({ length: count }, () => ({ at: time - LIFT, from: 0, to: 0 })),
        };
      }
      if (target === 0) {
        const hand = stealHand(s);
        fan.byId = new Map(
          hand.map(({ id, type }, i) => {
            const track = fan.cards[i];
            track.face = type;
            return [id, track];
          }),
        );
      }
      if (prefs.reduced) fan.start = time - OPEN;
      const slot = view.picking ?? q.slot;
      if (!view.locked || slot !== fan.slot) fan.carried = 0;
      if (slot !== fan.slot || prefs.reduced) {
        fan.slot = slot;
        fan.cards.forEach((card, i) => {
          const to = Number(i === slot);
          if (to === card.to && !prefs.reduced) return;
          card.from = raised(card, time);
          card.at = prefs.reduced ? time - LIFT : time;
          card.to = to;
        });
      }
      return;
    }
    if (!fan) return;
    if (
      prefs.reduced ||
      s.serial !== fan.serial + 1 ||
      s.event?.mode !== 'steal' ||
      s.event.who !== fan.source ||
      fan.slot === null
    )
      return clear();
    if (fan.take !== undefined) return;
    fan.take = time;
    if (fan.source === 0) fan.arrival = s.p[0].h.at(-1);
  }
  function current(time) {
    if (fan?.take !== undefined && time - fan.take >= TAKE) clear();
    return fan;
  }
  return { sync, current, clear };
}

function layout(fan, plane) {
  const area = plane.arena;
  const span = (fan.count - 1) * (fan.target === 0 ? 0.96 : 0.84);
  const fit = fan.target === 0 ? Math.max(0.18, 1 / (1.31 + span)) : 0.3;
  const width = Math.min(124, area.width * Math.min(fit, 0.3), area.height * 0.42);
  const travel = Math.min(span * width, area.width - width * 1.31);
  const left = area.x + (area.width - travel) / 2;
  const mid = area.y + area.height / 2 + width * 0.15;
  const donor = center(plane.seats[fan.target]);
  const size = {
    compact: true,
    width,
    travel,
    start: donor.x - left,
    stockY: donor.y - mid,
    scale: fan.target === 0 ? 0.72 : Math.min(1, donor.width / width),
  };
  return { size, left, mid, step: travel / Math.max(1, fan.count - 1) };
}

function position(row, index, sweep, lift, home) {
  const { left, mid, size, step } = row;
  const start = home && {
    x: home.x - left,
    y: home.y - mid,
    zoom: home.width / size.width,
    angle: (home.angle * 180) / Math.PI,
  };
  const p = spreadPose(size, index * step, sweep, start);
  const width = size.width * p.zoom;
  const angle = (p.angle * Math.PI) / 180;
  const up = height(width) * 0.22 * lift;
  return {
    x: left + p.x + up * Math.sin(angle),
    y: mid + p.y - up * Math.cos(angle),
    angle,
    width,
    height: home ? lerp(home.height, height(size.width), sweep) : height(width),
  };
}

function paint(ctx, draw, pose, face, flip, mark, visibleWidth) {
  const { x, y, angle, width: w } = pose;
  const h = pose.height ?? height(w),
    r = rect(-w / 2, -h / 2, w, h);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (face) ctx.scale(Math.max(0.025, Math.abs(Math.cos(Math.PI * flip))), 1);
  if (mark) {
    ctx.shadowBlur = 16;
    ctx.shadowColor = '#ffbd46';
    box(ctx, rect(r.x - 2, r.y - 2, w + 4, h + 4), null, theme.gold, w * 0.09, 3);
  }
  const reveal = face && flip >= 0.5;
  draw(r, reveal ? { type: face } : null, {
    back: !reveal,
    moving: !reveal && !mark,
    visibleWidth,
    indexOnly: reveal && visibleWidth < w * 0.45,
  });
  ctx.restore();
  if (!mark) return;
  const radius = w * 0.113;
  ctx.save();
  ctx.translate(x - Math.sin(angle) * h * 0.47, y + Math.cos(angle) * h * 0.47);
  box(ctx, rect(-radius, -radius, radius * 2, radius * 2), theme.gold, theme.ink, radius, 2);
  ctx.beginPath();
  ctx.moveTo(-radius * 0.45, 0);
  ctx.lineTo(-radius * 0.12, radius * 0.33);
  ctx.lineTo(radius * 0.5, -radius * 0.35);
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function flight(fan, pose, plane, landing, p) {
  const end = center(landing ?? plane.seats[fan.source]);
  const width = landing ? end.width : Math.min(end.width, 42);
  return {
    x: lerp(pose.x, end.x, p),
    y: lerp(pose.y, end.y, p) - Math.sin(Math.PI * p) * pose.width * 0.4,
    width: lerp(pose.width, width, p),
    height: lerp(pose.height, landing?.height ?? height(width), p),
    angle: lerp(pose.angle, landing?.angle ?? 0, p),
  };
}

function hit(pose, point) {
  const x = point.x - pose.x,
    y = point.y - pose.y;
  const c = Math.cos(pose.angle),
    s = Math.sin(pose.angle);
  return Math.abs(x * c + y * s) <= pose.width / 2 && Math.abs(y * c - x * s) <= height(pose.width) / 2;
}

function drawPairFan(ctx, fan, plane, time, { card, add, select, landing, drag, claim }) {
  const row = layout(fan, plane);
  const { width, travel } = row.size;
  const taking = fan.take !== undefined;
  const at = taking ? fan.take : time;
  const open = smooth((at - fan.start) / OPEN);
  const sweep = taking ? open * (1 - smooth((time - at - 80) / (TAKE * 0.78))) : open;
  const order = fan.cards.map((_, i) => i).filter((i) => i !== fan.slot);
  if (fan.slot !== null) order.push(fan.slot);
  const poses = [];
  let moving = taking || open < 1;
  for (const i of order) {
    const track = fan.cards[i],
      picked = fan.slot === i;
    const lift = raised(track, picked ? at : time);
    if (track.at + LIFT > time) moving = true;
    const pose = position(row, i, taking && picked ? open : sweep, lift, track.home);
    if (picked) {
      const pulling = drag?.id === 'pair-strip' && drag.source === i;
      pose.y += pulling ? Math.max(0, drag.dy) : fan.carried || 0;
    }
    poses[i] = pose;
    if (taking && picked) {
      const p = smooth((time - at) / TAKE);
      const face = fan.arrival?.type ?? track.face;
      const flip = fan.arrival ? smooth((p - 0.38) / 0.56) : 1 - smooth((p - 0.35) / 0.65);
      paint(ctx, card, flight(fan, pose, plane, landing, p), face, flip, false);
    } else {
      ctx.save();
      if (!track.face) ctx.globalAlpha *= clamp(sweep * 8);
      const exposed =
        track.face && !picked && i < fan.count - 1
          ? lerp(track.home?.visibleWidth ?? width, row.step, sweep)
          : undefined;
      paint(ctx, card, pose, track.face, 1, picked, exposed);
      ctx.restore();
    }
  }
  if (select && !taking && open === 1) {
    // Take only on a new downward gesture from the acknowledged card.
    // Keep the slot from finger-down even as new room snapshots arrive.
    const rail = rect(row.left - width * 0.63, row.mid - width * 1.23, travel + width * 1.26, width * 2.12);
    add(
      rail,
      'pair-strip',
      (point) => {
        for (let j = order.length - 1; j >= 0; j--) {
          if (hit(poses[order[j]], point)) return select(order[j]);
        }
      },
      {
        kind: 'card',
        capture: (point) =>
          claim && fan.slot !== null && hit(poses[fan.slot], point) ? fan.slot : undefined,
        onRelease: ({ source, dx, dy }) => {
          if (!claim || source !== fan.slot || dy < 56 || dy <= Math.abs(dx) * 1.4) return false;
          if (!claim(source)) return false;
          fan.carried = dy;
          return true;
        },
        axis: 'x',
        inertia: false,
        onScroll: (_, point) => {
          if (travel && Math.abs(point.dx) >= Math.abs(point.dy))
            select(Math.round(clamp((point.x - row.left) / travel) * (fan.count - 1)));
        },
      },
    );
  }
  return moving;
}

// Only local hand slots take part in this layout transition. No remote
// face or slot-to-card mapping is needed to animate a receiving seat.
function handPose(fan, rail, id, pose, time) {
  if (fan?.source !== 0) return;
  if (fan.take === undefined) {
    rail.poses.set(id, { x: pose.x, y: pose.y });
    return;
  }
  const before = rail.poses?.get(id);
  if (!before) return;
  const t = smooth((time - fan.take) / (TAKE * 0.78));
  pose.x = lerp(before.x, pose.x, t);
  pose.y = lerp(before.y, pose.y, t);
}

module.exports = { createPairFan, drawPairFan, handPose, TAKE };
