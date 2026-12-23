'use strict';

const meta = require('../core/card-meta.js');
const { box, theme, clamp, clearShadow, gradient } = require('../ui/theme.js');
const { drawCard } = require('../ui/components/card-view.js');
const { R, text, cardImage } = require('./codex-modal.js');

const [center, left, right] = meta.CODEX_GROUPS.find((g) => g.id === 'core').types;
const [outer] = meta.CODEX_GROUPS.find((g) => g.id === 'attack').types;
const HERO = [null, left, center, right, outer];
const FAN_ORDER = [0, 4, 1, 3, 2];
const FAN_MOVE_MS = 260,
  FAN_PULSE_MS = 220;
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => {
  const u = t - 1;
  return 1 + 3.1 * u * u * u + 2.1 * u * u;
};

function createLobbyFan({ state, services, time, touched, reduced }) {
  const { assets } = services;
  state.fanAnim = HERO.map(() => ({ from: 0, to: 0, at: 0, pulseAt: 0 }));
  function fanFocus(i, now) {
    const a = state.fanAnim[i];
    if (reduced) return a.to;
    if (!a.at) return a.to;
    const p = clamp((now - a.at) / FAN_MOVE_MS, 0, 1);
    if (p >= 1) return a.to;
    const k = a.to > a.from ? easeOutBack(p) : easeOutCubic(p);
    return a.from + (a.to - a.from) * k;
  }
  function fanPulse(i, now) {
    if (reduced) return 0;
    const at = state.fanAnim[i].pulseAt;
    if (!at || now < at || now - at >= FAN_PULSE_MS) return 0;
    const p = (now - at) / FAN_PULSE_MS;
    return Math.sin(p * Math.PI) * (1 - 0.3 * p);
  }
  function fanBusy(now) {
    return (
      !reduced &&
      state.fanAnim.some(
        (a) =>
          (a.at > 0 && now - a.at < FAN_MOVE_MS) ||
          (a.pulseAt > 0 && now - a.pulseAt < FAN_PULSE_MS),
      )
    );
  }
  function flash(i) {
    if (!reduced) state.lanterns[i] = time() + 360;
    services.audio?.unlock?.();
    services.audio?.playSfx?.('tap');
    touched();
  }
  function fan(i) {
    const now = time();
    if (state.fanTouched && state.fan !== i) state.fanPrev = state.fan;
    state.fan = i;
    state.fanTouched = true;
    state.fanAnim.forEach((a, k) => {
      const cur = fanFocus(k, now),
        target = k === i ? 1 : 0;
      if (Math.abs(cur - target) > 0.001 || a.to !== target) {
        a.from = cur;
        a.to = target;
        a.at = now;
      }
    });
    state.fanAnim[i].pulseAt = now;
    services.audio?.unlock?.();
    services.audio?.playSfx?.('lift');
    touched();
  }
  function paintTitle(ctx, masthead, hero, now, zones) {
    const mid = masthead.x + masthead.width / 2,
      top = masthead.y;
    const compact = masthead.height < 66;
    const ribbon = R(
      compact ? mid + 4 : mid - 86,
      top + 1 + (compact ? 8 : 0),
      compact ? masthead.width / 2 - 4 : 172,
      25,
    );
    box(ctx, ribbon, gradient(ctx, ribbon.y, 25, '#305e50', '#193a32'), '#180e0b', 14, 1.5);
    text(ctx, '亮境工坊 · 免登录即玩', ribbon.x + ribbon.width / 2, ribbon.y + 13, {
      size: 12,
      weight: 800,
      fill: '#ffdf91',
      align: 'center',
      maxWidth: ribbon.width - 14,
    });
    ctx.save();
    ctx.translate(
      compact ? mid - masthead.width / 4 : mid,
      top + masthead.height / 2 + (compact ? -6 : 8),
    );
    ctx.rotate(-0.055);
    ctx.transform?.(1, 0, -0.09, 1, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.font = '900 ' + (compact ? 33 : masthead.height < 90 ? 39 : 52) + 'px ' + theme.font;
    for (const [dy, color] of [
      [6, '#160e0b'],
      [4, '#9c3d18'],
      [0, '#231917'],
    ]) {
      ctx.lineWidth = 7;
      ctx.strokeStyle = color;
      ctx.strokeText('炸弹猫', 0, dy);
    }
    ctx.fillStyle = '#ffe396';
    ctx.fillText('炸弹猫', 0, 0);
    ctx.restore();
    [0.1, 0.5, 0.9].forEach((off, i) =>
      zones.push({
        id: 'lantern-' + i,
        rect: R(hero.x + hero.width * off - 22, hero.y, 44, 44),
        onTap: () => flash(i),
      }),
    );
    state.lanterns.forEach((until, i) => {
      if (now >= until) return;
      const p = 1 - (until - now) / 360;
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.fillStyle = '#ffe299';
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * k) / 4;
        const d = 12 + 30 * p;
        ctx.fillRect(
          hero.x + hero.width * (0.1 + 0.4 * i) + Math.cos(a) * d,
          hero.y + 22 + Math.sin(a) * d,
          3,
          3,
        );
      }
      ctx.restore();
    });
    const base = hero.y + hero.height,
      gap = hero.height < 150 ? 34 : 48;
    const h = Math.max(32, Math.min(172, hero.width * 0.409, (hero.height - gap) / 1.24)),
      pitch = h * 0.39;
    const order = FAN_ORDER.slice();
    if (state.fanTouched) {
      if (
        state.fanPrev >= 0 &&
        state.fanPrev !== state.fan &&
        fanFocus(state.fanPrev, now) > 0.01
      ) {
        order.splice(order.indexOf(state.fanPrev), 1);
        order.push(state.fanPrev);
      }
      order.splice(order.indexOf(state.fan), 1);
      order.push(state.fan);
    }
    for (const i of order) {
      const id = HERO[i],
        d = i - 2,
        scale = 1 - Math.abs(d) * 0.11,
        baseW = h * 0.69 * scale,
        baseH = h * scale;
      const focus = fanFocus(i, now),
        pulse = fanPulse(i, now),
        glow = clamp(focus, 0, 1);
      const lift = i === 2 ? focus * 3 + pulse * 4.5 : focus * 10 + pulse * 5;
      const zoom = 1 + (i === 2 ? focus * 0.03 + pulse * 0.06 : focus * 0.045 + pulse * 0.035);
      const cw = baseW * zoom,
        ch = baseH * zoom;
      const x = mid + d * pitch,
        baseY = base - gap - h * 1.24 + Math.abs(d) * h * 0.24;
      const cardY = baseY - lift - (ch - baseH) / 2;
      const pulseP =
        !reduced && state.fanAnim[i].pulseAt
          ? clamp((now - state.fanAnim[i].pulseAt) / FAN_PULSE_MS, 0, 1)
          : 1;
      const wobble =
        i === 2 && pulseP < 1 ? Math.sin(pulseP * Math.PI * 2) * (1 - pulseP) * 0.045 : 0;
      const angle = d * 0.205 * (1 - glow * 0.28) + wobble;
      const pressed = zones.pressedId === 'hero-' + i;
      if (glow > 0.02) {
        const r = clamp(cw * 0.08, 3, 13);
        ctx.save();
        ctx.translate(x, cardY + ch / 2 + (pressed ? 1.5 : 0));
        if (angle) ctx.rotate(angle);
        ctx.globalAlpha = glow;
        ctx.shadowColor = 'rgba(255, 212, 102, 0.55)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 1;
        box(ctx, R(-cw / 2 - 2, -ch / 2 - 2, cw + 4, ch + 4), null, '#ffdc71', r + 1.5, 2.2);
        clearShadow(ctx);
        ctx.restore();
      }
      drawCard(ctx, R(x - cw / 2, cardY, cw, ch), {
        type: id,
        compact: true,
        image: id ? cardImage(assets, id) : assets?.imageFor('back'),
        back: !id,
        angle,
        pressed,
      });
      const absA = Math.abs(angle),
        cosA = Math.cos(absA),
        sinA = Math.sin(absA);
      const rotHalf = cw * 0.5 * cosA + ch * 0.5 * sinA,
        rotHalfH = ch * 0.5 * cosA + cw * 0.5 * sinA;
      const hitLeft = i === 0 ? Math.max(hero.x, x - rotHalf) : x - cw / 2;
      const hitRight =
        i === HERO.length - 1 ? Math.min(hero.x + hero.width, x + rotHalf) : x + cw / 2;
      const cy = cardY + ch / 2,
        maxBottom = base - gap + 4;
      const hitBottom = Math.min(maxBottom, cy + rotHalfH);
      const hitTop = Math.max(hero.y, Math.min(cy - rotHalfH, hitBottom - 44));
      zones.push({
        id: 'hero-' + i,
        rect: R(hitLeft, hitTop, hitRight - hitLeft, Math.max(44, hitBottom - hitTop)),
        onTap: () => fan(i),
      });
    }
    const id = HERO[state.fan],
      line = id ? meta.QUIPS[id] : '夜市开张，下一张牌是谁的？';
    const w = Math.min(hero.width - 8, Math.max(180, line.length * 14 + 48));
    const y = base - gap / 2 + 1;
    box(ctx, R(mid - w / 2, y - 13, w, 26), 'rgba(35,21,16,.94)', '#bc8e54', 15, 1);
    text(ctx, '“' + line + '”', mid, y, {
      align: 'center',
      size: 13,
      fill: '#ffe5be',
      maxWidth: w - 12,
    });
  }
  return { paintTitle, fanBusy };
}

module.exports = { createLobbyFan };
