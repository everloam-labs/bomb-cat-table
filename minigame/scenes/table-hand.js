'use strict';

const { handPose } = require('../fx/pair-fan.js');
const rules = require('../core/engine.js');
const { rect: R, contains: inside } = require('../ui/layout.js');

function drawPlayerHand({
  ctx,
  view,
  plane,
  rail,
  fan,
  table,
  services,
  input,
  media,
  five,
  controls,
  notice,
  now,
  invalidate,
}) {
  const { card, btn, add, write, show, open, attempt } = controls;
  function dragUnplayableReason(view, s, cards) {
    if (!view.canAct || s.phase !== 'turn') return '当前还不能出牌';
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
  const s = view.state,
    r = plane.hand;
  const time = now();
  if (fan?.source === 0 && fan.take === undefined && !rail.poses) rail.poses = new Map();
  const focus = fan?.arrival?.id;
  let landing;
  const rankCard = (c) => (c.type === 'defuse' ? rules.keys.length : rules.keys.indexOf(c.type));
  const hand = [...(s.p[0]?.h ?? [])].sort((a, b) => rankCard(a) - rankCard(b));
  if (!hand.length) return;
  const n = view.dealShown ? view.dealShown[0] : hand.length;
  const w = Math.min(94, Math.max(60, r.height * 0.57)),
    h = w * 1.38;
  const maxWidth = r.width - 16,
    normalStep = Math.min(w * 0.88, Math.max(28, (maxWidth - w) / Math.max(1, hand.length - 1)));
  const minStep = Math.max(58, Math.round(w * 0.65));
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
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y - 16, r.width, r.height + 16);
  ctx.clip();
  let drag;
  hand.slice(0, n).forEach((c, i) => {
    const hit = R(left + i * step - rail.scroll, r.y + Math.max(2, r.height - h - 10), w, h);
    const chosen = view.selected.includes(c.id),
      angle = max ? 0 : (i - (hand.length - 1) / 2) * 0.032;
    const drawn = {
      ...hit,
      y: hit.y - (chosen ? 16 : 0) + (max ? 0 : Math.abs(i - (hand.length - 1) / 2) * 1.6),
    };
    if (c.id === fan?.arrival?.id) {
      landing = { ...drawn, angle };
      return;
    }
    const visibleWidth = Math.min(i < n - 1 ? step : w, Math.max(36, r.x + r.width - drawn.x - 2));
    // While offering the hand there is only one copy of each face. Keep
    // measuring the rail so the survivors land at their reflowed positions.
    const track = fan?.byId?.get(c.id);
    if (track) {
      track.home = { x: drawn.x + w / 2, y: drawn.y + h / 2, width: w, height: h, angle, visibleWidth };
      return;
    }
    handPose(fan, rail, c.id, drawn, time);
    if (drawn.x + drawn.width < r.x || drawn.x > r.x + r.width) return;
    const visual = input.state.drag;
    if (visual?.id === 'hand-' + c.id) {
      ctx.save();
      ctx.globalAlpha = 0.26;
      card(drawn, c, { angle, selected: false });
      ctx.restore();
      const scale = visual.released ? 1 : 1.08;
      const dw = drawn.width * scale,
        dh = drawn.height * scale;
      drag = {
        rect: R(
          drawn.x + visual.dx - (dw - drawn.width) / 2,
          drawn.y + visual.dy - (dh - drawn.height) / 2,
          dw,
          dh,
        ),
        card: c,
        angle: visual.angle,
        visual,
      };
    } else {
      card(drawn, c, {
        angle,
        selected: chosen,
        visibleWidth,
        pressed: input.state.pressedId === 'hand-' + c.id,
      });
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
        axis: 'x',
        scrollOffset: () => rail.scroll,
        scrollMax: () => max,
        onScroll: (v) => {
          rail.scroll = v;
          invalidate();
        },
        onLongPress: () => show(c.type),
        onSwipe: (e) => {
          services.audio?.unlock?.();
          if (!view.canAct || s.phase !== 'turn' || !inside(plane.arena, e.x, e.y))
            return view.prefs.reduced ? true : false;
          const trial = view.selected.includes(c.id) ? hand.filter((x) => view.selected.includes(x.id)) : [c];
          const reason = dragUnplayableReason(view, s, trial);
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
  ctx.restore();
  if (drag) {
    if (!drag.visual.released && plane.arena) {
      const trial = view.selected.includes(drag.card.id)
        ? hand.filter((x) => view.selected.includes(x.id))
        : [drag.card];
      const reason = dragUnplayableReason(view, s, trial);
      const key = rules.classify(trial);
      const over = inside(plane.arena, drag.visual.x, drag.visual.y) || drag.visual.overThreshold;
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
    card(drag.rect, drag.card, { selected: true, angle: drag.angle });
  }
  if (view.emote?.seat === 0 && view.emote.until > now()) {
    const selfImg = view.emote.id ? media.imageFor('emotes', view.emote.id) : null;
    const chip = R(r.x + r.width / 2 - 82, r.y - 34, 164, 30);
    ctx.save();
    ctx.fillStyle = '#fff1cc';
    ctx.strokeStyle = '#231917';
    ctx.lineWidth = 1.8;
    ctx.fillRect(chip.x, chip.y, chip.width, chip.height);
    ctx.strokeRect(chip.x, chip.y, chip.width, chip.height);
    ctx.restore();
    if (selfImg) {
      try {
        ctx.drawImage(selfImg, chip.x + 4, chip.y + 2, 26, 26);
      } catch {}
    }
    write(
      ctx,
      view.emote.text,
      R(chip.x + (selfImg ? 32 : 6), chip.y, chip.width - (selfImg ? 36 : 12), chip.height),
      { size: 12, color: '#342019' },
    );
  }
  if (!fan && max > 0)
    btn(R(r.x + r.width - 72, plane.arena.y + plane.arena.height - 46, 72, 44), 'expand', '全手牌', () =>
      open('hand'),
    );
  return landing;
}
module.exports = { drawPlayerHand };
