'use strict';

const { contains } = require('./layout.js');
const LONG_PRESS_MS = 430;
const SWIPE_PX = 44;
const MOVE_PX = 9;
const RETURN_MS = 210;
const finite = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const limit = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const read = v => finite(typeof v === 'function' ? v() : v);

function hitZone(zones, x, y) {
  for (let i = zones.length - 1; i >= 0; --i) {
    const zone = zones[i];
    if (zone && !zone.disabled && contains(zone.rect, x, y)) return zone;
  }
  return null;
}

// The lobby and direct table boots share the same pointer identity,
// coordinate space and clock. A cancellation may come with no coordinates.
function forwardTouch(input, kind, event, now = Date.now) {
  const touches = event?.changedTouches ?? event?.touches ?? [event];
  if (kind === 'cancel' && (!touches.length || !event)) return input.cancel();
  for (const item of touches) {
    if (kind === 'cancel') {
      input.cancel({ id: item?.identifier ?? item?.id, time: now() });
      continue;
    }
    if (!item) continue;
    const id = item.identifier ?? item.id ?? 0;
    const x = Number(item.clientX ?? item.pageX ?? item.x);
    const y = Number(item.clientY ?? item.pageY ?? item.y);
    if (Number.isFinite(x) && Number.isFinite(y)) input[kind]?.({ x, y, id, time: now() });
  }
}

function createInput(options = {}) {
  const invalidate = options.invalidate || (() => {});
  const now = options.now || Date.now;
  const setTimer = options.setTimer || setTimeout;
  const clearTimer = options.clearTimer || clearTimeout;
  const reduced = () => typeof options.reducedMotion === 'function'
    ? options.reducedMotion() : !!options.reducedMotion;
  const state = { pressedId: null, drag: null, scroll: null };
  let zones = [], scope, active = null, timer = null, spring = null, inertia = null;
  const timeOf = p => finite(p?.time, now());
  const point = p => ({ x: finite(p?.x), y: finite(p?.y), id: p?.id ?? 0, time: timeOf(p) });

  function emit(a, time) {
    return { id: a.id, x: a.x, y: a.y, time, dx: a.x - a.startX, dy: a.y - a.startY,
      source: a.source, startValue: a.baseScroll, moved: a.moved, zone: a.zone };
  }
  function stopTimer() {
    if (timer !== null) clearTimer(timer);
    timer = null;
  }
  function maybeLong(a, time) {
    if (!a || a.mode !== 'pending' || !a.zone.onLongPress || time - a.time < LONG_PRESS_MS) return false;
    a.mode = 'long';
    state.pressedId = null;
    stopTimer();
    a.zone.onLongPress(emit(a, time));
    invalidate();
    return true;
  }
  function updateDrag(a, released = false) {
    const dx = a.x - a.startX, dy = a.y - a.startY;
    const vx = finite(a.vx, 0);
    const angle = limit(dx * 0.0045 + vx * 0.14, -0.26, 0.26);
    state.drag = { id: a.zone.id, source: a.source, x: a.x, y: a.y, dx, dy, vx, angle, released, overThreshold: dy <= -SWIPE_PX };
  }
  function resetPress() {
    stopTimer();
    state.pressedId = null;
  }
  function resetMotion() {
    spring = null;
    inertia = null;
    state.drag = null;
  }
  function scroll(a, value, time) {
    const max = Math.max(0, read(a.zone.scrollMax));
    const next = limit(value, 0, max);
    state.scroll = { id: a.zone.id, value: next, max, axis: a.zone.axis === 'x' ? 'x' : 'y' };
    a.zone.onScroll?.(next, emit(a, time));
    return next;
  }
  function start(p) {
    if (active) return false;
    const pt = point(p);
    const zone = hitZone(zones, pt.x, pt.y);
    if (!zone) return false;
    resetMotion();
    state.scroll = null;
    active = { ...pt, zone, startX: pt.x, startY: pt.y, prevX: pt.x, vx: 0, moved: false, mode: 'pending',
      source: zone.capture?.(pt), baseScroll: read(zone.scrollOffset), moveTime: pt.time, lastScroll: read(zone.scrollOffset), speed: 0 };
    state.pressedId = zone.id;
    if (zone.onLongPress && options.autoLongPress !== false) {
      const current = active;
      timer = setTimer(() => { if (active === current) maybeLong(current, current.time + LONG_PRESS_MS); }, LONG_PRESS_MS);
    }
    invalidate();
    return true;
  }
  function move(p) {
    const pt = point(p);
    const a = active;
    if (!a || pt.id !== a.id) return false;
    const dt = Math.max(8, pt.time - a.moveTime);
    a.vx = limit((pt.x - finite(a.prevX, pt.x)) / dt, -2.5, 2.5);
    a.prevX = pt.x;
    a.x = pt.x; a.y = pt.y;
    const dx = a.x - a.startX, dy = a.y - a.startY;
    if (a.mode === 'pending' && Math.max(Math.abs(dx), Math.abs(dy)) >= MOVE_PX) {
      a.moved = true;
      resetPress();
      const cardVertical = a.zone.kind === 'card' && Math.abs(dy) > Math.abs(dx) * 0.87;
      const fold = a.zone.pullDown && !a.baseScroll && dy > Math.abs(dx) * 1.35;
      if (fold || cardVertical || a.zone.kind === 'drag') a.mode = 'drag';
      else if (a.zone.onScroll) {
        a.mode = 'scroll';
        a.vertical = a.zone.reverseVertical && Math.abs(dy) > Math.abs(dx);
      }
      else a.mode = a.zone.kind === 'card' ? 'drag' : 'moved';
    }
    if (a.mode === 'drag') updateDrag(a);
    if (a.mode === 'scroll') {
      const offset = a.vertical ? -dy : a.zone.axis === 'x' ? dx : dy;
      const max = Math.max(0, read(a.zone.scrollMax));
      const next = limit(a.baseScroll - offset, 0, max);
      if (pt.time > a.moveTime) {
        a.speed = limit((next - a.lastScroll) / Math.max(8, pt.time - a.moveTime), -2.4, 2.4);
      }
      a.moveTime = pt.time;
      a.lastScroll = next;
      scroll(a, next, pt.time);
    }
    if (a.mode !== 'pending') invalidate();
    return true;
  }
  function returning(a, time) {
    if (reduced()) { state.drag = null; return; }
    updateDrag(a, true);
    spring = { ...state.drag, time, scope: a.zone.scope };
  }
  function end(p) {
    const pt = point(p);
    const a = active;
    if (!a || pt.id !== a.id) return false;
    // Some lightweight hosts dispatch one final position without a move event.
    if (pt.x !== a.x || pt.y !== a.y) move(pt);
    if (active !== a) return true; // The scroll handler may have replaced the scene.
    active = null;
    resetPress();
    const e = emit(a, pt.time);
    if ((a.mode === 'drag' || a.mode === 'moved') && a.zone.onRelease) {
      state.drag = null;
      if (a.zone.onRelease(e) === false && a.mode === 'drag') returning(a, pt.time);
    } else if (a.mode === 'drag') {
      if (e.dy <= -SWIPE_PX && -e.dy >= Math.abs(e.dx) * 0.87 &&
          a.zone.onSwipe && a.zone.onSwipe(e) !== false) state.drag = null;
      else returning(a, pt.time);
    } else if (a.mode === 'scroll' && a.zone.inertia !== false && !reduced() && pt.time - a.moveTime < 100 &&
        Math.abs(a.speed) > 0.05) {
      inertia = { a, speed: a.speed, time: pt.time, value: a.lastScroll };
    } else if (a.mode === 'pending' && !maybeLong(a, pt.time) && contains(a.zone.rect, e.x, e.y)) {
      a.zone.onTap?.(e);
    }
    invalidate();
    return true;
  }
  function cancel(p, animate = true) {
    if (!active || (p?.id != null && p.id !== active.id)) return false;
    const a = active;
    active = null;
    resetPress();
    resetMotion();
    if (a.mode === 'drag' && animate) returning(a, timeOf(p));
    invalidate();
    return true;
  }
  // Renderers recreate rectangles each frame. A scope describes the logical
  // interaction context, not that frame's object identity: change it when a
  // scene, turn, or modal page replaces the previous targets.
  function setZones(next, nextScope) {
    const switched = !Object.is(scope, nextScope);
    scope = nextScope;
    zones = Array.isArray(next) ? next : [];
    if (switched) {
      const needsPaint = !!(active || inertia || spring);
      active = null; resetPress(); resetMotion(); state.scroll = null;
      if (needsPaint) invalidate();
      return;
    }
    const lookup = (id, zoneScope) => zones.find(zone => zone && zone.id === id &&
      !zone.disabled && Object.is(zone.scope, zoneScope));
    // Lists only keep visible rows. Once a gesture has turned into a scroll,
    // follow the same container even if the row under the first touch leaves.
    // A tap, swipe or long press must never transfer to a different card.
    function currentZone(a) {
      const { id, scope, scrollParent, axis } = a.zone;
      const target = lookup(id, scope);
      if (target || a.mode !== 'scroll' || !scrollParent) return target;
      const parent = lookup(scrollParent, scope);
      return parent?.kind === 'scroll' && parent.axis === axis ? parent : null;
    }
    if (active) {
      const zone = currentZone(active);
      if (zone) active.zone = zone;
      else cancel(null, false);
    }
    if (inertia) {
      const zone = currentZone(inertia.a);
      if (zone) inertia.a.zone = zone;
      else { inertia = null; state.scroll = null; }
    }
    if (spring && !lookup(spring.id, spring.scope)) { spring = null; state.drag = null; }
  }
  function tick(time = now()) {
    const long = maybeLong(active, time);
    const animated = !!(spring || inertia);
    if (spring) {
      const p = limit((time - spring.time) / RETURN_MS, 0, 1);
      if (p === 1 || reduced()) { spring = null; state.drag = null; }
      else {
        const pos = (1 - p) * (1 - p) * Math.cos(p * 5.2);
        state.drag = { id: spring.id, source: spring.source, dx: spring.dx * pos, dy: spring.dy * pos,
          angle: spring.angle * pos, released: true };
      }
    }
    if (inertia) {
      const dt = limit(time - inertia.time, 0, 34);
      const motion = inertia;
      if (!dt) return true;
      const desired = motion.value + motion.speed * dt;
      motion.value = scroll(motion.a, desired, time);
      motion.time = time;
      motion.speed *= Math.exp(-dt / 95);
      if (inertia === motion && (reduced() || motion.value !== desired || Math.abs(motion.speed) < 0.025)) inertia = null;
    }
    if (animated || long) invalidate();
    return !!(spring || inertia);
  }
  function reset() {
    active = null; stopTimer(); resetMotion(); zones = []; scope = undefined;
    state.pressedId = null; state.scroll = null;
  }
  return { state, setZones, start, move, end, cancel, tick, reset };
}

module.exports = { createInput, forwardTouch, hitZone, LONG_PRESS_MS, SWIPE_PX };
