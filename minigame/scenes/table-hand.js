'use strict';

const { openingPose } = require('../fx/deal.js');
const { drawHandFaces } = require('../ui/components/card-view.js');
const { handPose } = require('../fx/pair-fan.js');
const rules = require('../core/engine.js');
const { rect: R, contains: inside } = require('../ui/layout.js');

function unplayable(view, cards, table, five) {
  if (!view.canAct || view.state.phase !== 'turn') return '当前还不能出牌';
  if (!cards.length) return '请选择要出的牌';
  if (cards.length === 1) {
    const t = cards[0].type;
    if (t === 'defuse') return '泻火不能主动出 · 摸到炸弹自动救命';
    if (t === 'nope') return '否决不能主动出 · 别人出牌时拦截';
    if (t === 'wild' || rules.cats.includes(t)) return '单张猫牌不能出 · 需凑同名对子或三张';
  }
  const key = rules.classify(cards);
  if (!key) return five ? '请选择五张不同牌名的牌' : '这些牌不能直接组合打出';
  if (key === 'five' && !table.reclaimOptions().length) return '弃牌堆暂无可回收的牌';
  if (rules.needsTarget(key) && !table.allowedTargets(key).length) return '当前没有可选择的对手目标';
  return '';
}

// While scrolling, move a bounded strip of printed cards. Only hit areas
// and the scroll thumb have to be recomputed for each new pointer sample.
function scrollingHand(ctx, rail, r, content, card) {
  const chunk = Math.max(1, Math.min(360, Math.round(r.width * .85)));
  const start = Math.floor(rail.scroll / chunk) * chunk;
  const cells = [];
  const region = {
    x: r.x - 12 - rail.scroll + start,
    y: r.y - 16,
    width: Math.min(content, chunk + r.width) + 40,
    height: r.height + 16,
    dpr: Math.min(2, ctx.getTransform?.()?.a || 2),
  };
  return {
    add(rect, c, options) {
      if (rect.x + rect.width >= region.x && rect.x <= region.x + region.width)
        cells.push({ rect, c, options });
    },
    paint() {
      rail.strip.paint(ctx, region, start, target => {
        for (const { rect, c, options } of cells) card(rect, c, options, target);
      });
    },
  };
}

function drawPlayerHand({
  ctx,
  view,
  plane,
  rail,
  fan,
  table,
  services,
  input,
  five,
  controls,
  notice,
  now,
  invalidate,
}) {
  const { card, add, show, attempt } = controls;
  const s = view.state,
    r = plane.hand;
  const time = now();
  if (fan?.source === 0 && fan.take === undefined && !rail.poses) rail.poses = new Map();
  const focus = fan?.arrival?.id;
  let landing;
  const rankCard = (c) => (c.type === 'defuse' ? rules.keys.length : rules.keys.indexOf(c.type));
  const hand = [...(s.p[0]?.h ?? [])].sort((a, b) => rankCard(a) - rankCard(b));
  rail.drag = null;
  if (!hand.length) return;
  const n = view.dealShown ? view.dealShown[0] : hand.length;
  const w = Math.min(120, Math.max(58, (r.height - 20) * .69)),
    h = w / .69;
  const maxWidth = r.width - 16,
    normalStep = Math.min(w * 0.88, Math.max(28, (maxWidth - w) / Math.max(1, hand.length - 1)));
  const minStep = Math.max(58, Math.round(w * 0.62));
  const step = hand.length >= 6 ? Math.max(minStep, normalStep) : normalStep,
    content = w + step * (hand.length - 1);
  const max = Math.max(0, content - maxWidth);
  rail.scroll = Math.min(max, Math.max(0, rail.scroll));
  const left = r.x + 8 + Math.max(0, (maxWidth - content) / 2);
  // Scroll to a newly received card once, then respect manual scrolling.
  if (focus !== undefined && rail.focus !== focus) {
    const i = hand.findIndex((c) => c.id === focus);
    if (i >= 0)
      rail.scroll = Math.max(
        0,
        Math.min(max, Math.max(i * step + w - maxWidth, Math.min(rail.scroll, i * step))),
      );
  }
  rail.focus = focus;
  const scrolling = {
    axis: 'x',
    scrollOffset: () => rail.scroll,
    scrollMax: () => max,
    onScroll: (value) => {
      rail.scroll = value;
      invalidate();
    },
  };
  if (max && !fan && !view.dealShown)
    add(r, 'rail-scroll', null, { kind: 'scroll', ...scrolling });
  ctx.save();
  if (!view.dealShown) {
    ctx.beginPath();
    ctx.rect(r.x, r.y - 16, r.width, r.height + 16);
    ctx.clip();
  }
  const strip = rail.sliding && max ? scrollingHand(ctx, rail, r, content, card) : null;
  if (!strip) rail.strip?.release();
  const faces = view.dealShown || (max && rail.reuseFaces) ? [] : null;
  hand.slice(0, n).forEach((c, i) => {
    const hit = R(left + i * step - rail.scroll, r.y + Math.max(2, r.height - h - 12), w, h);
    const chosen = view.selected.includes(c.id),
      angle = max ? 0 : (i - (hand.length - 1) / 2) * 0.041;
    const drawn = {
      ...hit,
      y: hit.y - (chosen ? 7 : 0) + (max ? 0 : Math.abs(i - (hand.length - 1) / 2) * 2.8),
    };
    if (view.dealShown) {
      const pose = openingPose(plane.pile, drawn, r, i, hand.length, time - (rail.started ?? time), angle);
      if (pose.back) card(pose.rect, null, { angle: pose.angle, back: true, moving: true });
      else faces.push({ c, pose, visibleWidth: i < n - 1 ? step : w });
      return;
    }
    if (c.id === fan?.arrival?.id) {
      landing = { ...drawn, angle };
      return;
    }
    const visibleWidth = i < n - 1 ? step : w;
    // While offering the hand there is only one copy of each face. Keep
    // measuring the rail so the survivors land at their reflowed positions.
    const track = fan?.byId?.get(c.id);
    if (track) {
      track.home = { x: drawn.x + w / 2, y: drawn.y + h / 2, width: w, height: h, angle, visibleWidth };
      return;
    }
    handPose(fan, rail, c.id, drawn, time);
    if (strip) strip.add(drawn, c, { angle, selected: chosen, visibleWidth });
    if (drawn.x + drawn.width < r.x || drawn.x > r.x + r.width) return;
    const visual = input.state.drag;
    if (visual?.id === 'hand-' + c.id) {
      ctx.save();
      ctx.globalAlpha = 0.26;
      card(drawn, c, { angle, selected: false });
      ctx.restore();
      const trial = chosen ? hand.filter(x => view.selected.includes(x.id)) : [c];
      rail.drag = { drawn, card: c, key: rules.classify(trial), reason: unplayable(view, trial, table, five) };
    } else if (!strip) {
      const pressed = input.state.pressedId === 'hand-' + c.id;
      if (faces) faces.push({ c, pose: { rect: drawn, angle }, visibleWidth, selected: chosen, pressed });
      else card(drawn, c, { angle, selected: chosen, visibleWidth, pressed });
    }
    if (fan?.take !== undefined) return;
    add(
      R(
        Math.max(r.x, hit.x),
        Math.max(r.y - 12, drawn.y),
        Math.min(r.x + r.width, hit.x + hit.width) - Math.max(r.x, hit.x),
        Math.max(44, Math.min(r.y + r.height, drawn.y + h) - drawn.y),
      ),
      'hand-' + c.id,
      () => {
        services.audio?.unlock?.();
        if (!view.prefs.muted) services.audio?.playSfx?.(chosen ? 'snap' : 'lift');
        if (view.canAct && s.phase === 'favor') {
          table.act('give', { cardId: c.id });
          return;
        }
        table.toggle(c.id, { five });
      },
      {
        kind: 'card',
        ...scrolling,
        scrollParent: 'rail-scroll',
        onLongPress: () => show(c.type),
        onSwipe: (e) => {
          services.audio?.unlock?.();
          if (!view.canAct || s.phase !== 'turn' || !inside(plane.arena, e.x, e.y))
            return view.prefs.reduced ? true : false;
          const trial = view.selected.includes(c.id) ? hand.filter((x) => view.selected.includes(x.id)) : [c];
          const reason = unplayable(view, trial, table, five);
          if (reason) {
            notice(reason);
            if (!view.prefs.muted) services.audio?.playSfx?.('snap');
            return view.prefs.reduced ? true : false;
          }
          if (!view.selected.includes(c.id) && !table.toggle(c.id, { five })) return false;
          if (attempt()) {
            if (!view.prefs.muted) services.audio?.playSfx?.('play');
            return true;
          }
          return view.prefs.reduced ? true : false;
        },
      },
    );
  });
  if (faces?.length) drawHandFaces(ctx, rail, faces, w, h, card);
  strip?.paint();
  ctx.restore();
  if (max && !fan) {
    const width = maxWidth * maxWidth / content;
    ctx.fillStyle = 'rgba(255,221,151,.5)';
    ctx.fillRect(r.x + 8 + rail.scroll / max * (maxWidth - width), r.y + r.height - 4, width, 2);
  }
  return landing;
}

function drawDraggedCard(ctx, plane, drag, visual, { card, write }) {
  if (!drag || !visual || visual.id !== 'hand-' + drag.card.id) return;
  const { reason, key, drawn } = drag;
  const scale = visual.released ? 1 : 1.08;
  const w = drawn.width * scale, h = drawn.height * scale;
  if (!visual.released) {
    const over = inside(plane.arena, visual.x, visual.y);
    const cue = R(
      plane.arena.x + 16,
      plane.arena.y + plane.arena.height * 0.34,
      plane.arena.width - 32,
      44,
    );
    ctx.save();
    ctx.fillStyle = reason
      ? 'rgba(92, 28, 28, 0.902)'
      : over
        ? 'rgba(75, 52, 19, 0.91)'
        : 'rgba(20, 51, 40, 0.831)';
    ctx.strokeStyle = reason ? '#ff7864' : over ? '#ffd978' : 'rgba(159, 214, 190, 0.6)';
    ctx.lineWidth = 2;
    ctx.setLineDash?.([6, 4]);
    ctx.fillRect(cue.x, cue.y, cue.width, cue.height);
    ctx.strokeRect(cue.x, cue.y, cue.width, cue.height);
    ctx.setLineDash?.([]);
    ctx.restore();
    write(ctx, reason || (over ? '松手打出 · ' + rules.name(key) : '继续上滑到桌心出牌'), cue, {
      size: 13,
      color: reason ? '#ffd2c6' : '#ffebb0',
    });
  }
  const to = R(drawn.x + visual.dx - (w - drawn.width) / 2,
    drawn.y + visual.dy - (h - drawn.height) / 2, w, h);
  card(to, drag.card, { selected: true, angle: visual.angle, moving: true });
}
module.exports = { drawPlayerHand, drawDraggedCard, unplayable };
