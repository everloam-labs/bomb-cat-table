'use strict';

// Presentation only. Objects expire independently of game rules or input.
const EFFECT = Object.freeze({
  deal: [225, '#dcbc79', 'fly'], draw: [240, '#eddcb0', 'fly'],
  play: [330, '#f1b959', 'fly'], defuse: [470, '#63e59e', 'wave'],
  out: [540, '#ff7659', 'shock'], nope: [420, '#ff666d', 'slash'],
  shuffle: [430, '#8ad9ca', 'spin'], catomic: [485, '#ffa05a', 'spin'],
  peek: [365, '#bca7ed', 'scan'], bottom: [340, '#8bdcf2', 'scan'],
  insert: [280, '#eab562', 'wave'], snap: [220, '#dfbd84', 'snap'],
  nopeSeal: [1320, '#a21c1b', 'seal'],
  bombSplash: [1480, '#ff5538', 'splash'],
  outStrip: [2100, '#ee4741', 'strip'],
  stolenGhost: [4500, '#ffe2a1', 'ghost'],
});
const SHAKE_AMP = Object.freeze({ out: 7, defuse: 5, attack: 4, nope: 4, bombSplash: 6 });
const smooth = x => x * x * (3 - 2 * x);
const spring = x => x === 1 ? 1 : 1 - Math.exp(-7 * x) * Math.cos(12 * x);
const center = r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

function drawDiscardStack(ctx, rect, cards, drawCardFn) {
  if (!Array.isArray(cards) || !cards.length || !drawCardFn) return;
  const recent = cards.slice(-5);
  recent.forEach((c, idx) => {
    const id = Number.isInteger(c?.id) ? c.id : idx + 1;
    const angle = ((((id * 37 + idx * 19) % 27) - 13) * Math.PI) / 180;
    const ox = ((id * 17) % 13) - 6;
    const oy = ((id * 29) % 11) - 5;
    drawCardFn({ x: rect.x + ox, y: rect.y + oy, width: rect.width, height: rect.height }, c, angle, false);
  });
}

function createVfx({ reduced = false, limit = 24, vibrate = () => {} } = {}) {
  let effects = [];
  let shake = null;

  function emit(name, at, opts = {}) {
    if (reduced || !EFFECT[name]) return false;
    const [duration, color, kind] = EFFECT[name];
    if (effects.length >= limit) effects.shift();
    effects.push({ name, start: at, duration: opts.duration ?? duration, color, kind, ...opts });
    if (SHAKE_AMP[name]) shake = { start: at, duration: 240, amp: opts.amp ?? SHAKE_AMP[name] };
    if (name === 'defuse' || name === 'out' || name === 'bombSplash') vibrate('light');
    return true;
  }

  function getShakeOffset(at) {
    if (reduced || !shake) return { x: 0, y: 0 };
    const t = (at - shake.start) / shake.duration;
    if (t < 0 || t >= 1) { shake = null; return { x: 0, y: 0 }; }
    const decay = (1 - t) * shake.amp;
    return { x: Math.round(Math.sin(t * 44) * decay), y: Math.round(Math.cos(t * 37) * decay * 0.6) };
  }

  function draw(ctx, at, paintCard) {
    effects = effects.filter(e => at < e.start + e.duration);
    for (const e of effects) {
      if (at < e.start) continue;
      const t = Math.min(1, (at - e.start) / e.duration);
      const p = e.kind === 'snap' ? spring(t) : smooth(t);
      const from = center(e.from ?? e.rect ?? { x: 0, y: 0, width: 0, height: 0 });
      const to = center(e.to ?? e.rect ?? { x: 0, y: 0, width: 0, height: 0 });
      const x = from.x + (to.x - from.x) * p;
      const y = from.y + (to.y - from.y) * p;
      ctx.save();
      ctx.strokeStyle = e.color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = Math.max(0, 1 - t);

      if ((e.kind === 'fly' || e.kind === 'snap') && paintCard) {
        const w = e.from.width + (e.to.width - e.from.width) * p;
        const h = e.from.height + (e.to.height - e.from.height) * p;
        ctx.globalAlpha = 1;
        const arc = Math.sin(Math.PI * t);
        const lift = Math.min(48, Math.hypot(to.x - from.x, to.y - from.y) * .14);
        const side = to.x < from.x ? -1 : 1;
        paintCard({ x: x - w / 2 + side * arc * lift * .27, y: y - h / 2 - arc * lift,
          width: w, height: h }, e.card, side * arc * .15, e.back);
        if (e.kind === 'fly' && t > 0.66) ring(ctx, to.x, to.y, 8 + (t - 0.66) * 85, (1 - t) * 2);
      } else if (e.kind === 'slash') {
        ctx.lineWidth = 4;
        for (const off of [-7, 6]) {
          ctx.beginPath(); ctx.moveTo(x - 20 + off, y + 22); ctx.lineTo(x + 20 + off, y - 22); ctx.stroke();
        }
      } else if (e.kind === 'seal') {
        const alpha = t < 0.12 ? t / 0.12 : t > 0.8 ? (1 - t) / 0.2 : 1;
        const sc = t < 0.14 ? 1.5 - 0.5 * (t / 0.14) : 1;
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(x, y); ctx.rotate(-0.09); ctx.scale(sc, sc);
        const label = e.text || '否决';
        const bw = Math.max(88, label.length * 16 + 26), bh = 38;
        ctx.fillStyle = '#ffedc7'; ctx.strokeStyle = '#a21c1b'; ctx.lineWidth = 3;
        ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
        ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-bw / 2 + 4, -bh / 2 + 4, bw - 8, bh - 8);
        ctx.fillStyle = '#a21c1b'; ctx.font = '900 18px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, 0, 1);
      } else if (e.kind === 'splash') {
        const alpha = t < 0.1 ? t / 0.1 : t > 0.78 ? (1 - t) / 0.22 : 1;
        const r = e.rect || { x: 20, y: 180, width: 335, height: 64 };
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = 'rgba(90, 22, 20, 0.922)'; ctx.strokeStyle = '#ff8b42'; ctx.lineWidth = 2.5;
        ctx.fillRect(r.x, r.y, r.width, r.height); ctx.strokeRect(r.x, r.y, r.width, r.height);
        ctx.fillStyle = '#ffe99f'; ctx.font = '900 16px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(e.title || '💥 摸到炸弹！', r.x + r.width / 2, r.y + r.height * 0.36);
        ctx.fillStyle = '#ffd6c4'; ctx.font = '700 12px sans-serif';
        ctx.fillText(e.sub || '被迫消耗 1 张泻火 · 快把它藏回去', r.x + r.width / 2, r.y + r.height * 0.72);
      } else if (e.kind === 'strip') {
        const alpha = t < 0.12 ? t / 0.12 : t > 0.85 ? (1 - t) / 0.15 : 1;
        const r = e.rect || { x: 10, y: 80, width: 355, height: 34 };
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.fillStyle = 'rgba(35, 25, 27, 0.941)'; ctx.strokeStyle = '#ee4741'; ctx.lineWidth = 2;
        ctx.fillRect(r.x, r.y, r.width, r.height);
        ctx.fillStyle = '#bc2427'; ctx.fillRect(r.x, r.y, 12, r.height);
        ctx.strokeRect(r.x, r.y, r.width, r.height);
        ctx.fillStyle = '#ffeed1'; ctx.font = '900 14px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(e.text || '💥 触雷出局！', r.x + r.width / 2, r.y + r.height / 2);
      } else if (e.kind === 'ghost') {
        const alpha = t > 0.85 ? (1 - t) / 0.15 : 0.78;
        const r = e.rect || { x: 40, y: 500, width: 64, height: 84 };
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(r.x + r.width / 2, r.y + r.height / 2); ctx.rotate(-0.08);
        ctx.fillStyle = 'rgba(53, 37, 29, 0.902)'; ctx.strokeStyle = '#ffe2a1'; ctx.lineWidth = 1.6;
        ctx.setLineDash?.([4, 3]);
        ctx.fillRect(-r.width / 2, -r.height / 2, r.width, r.height);
        ctx.strokeRect(-r.width / 2, -r.height / 2, r.width, r.height);
        ctx.setLineDash?.([]);
        if (e.image) {
          try { ctx.drawImage(e.image, -r.width / 2 + 4, -r.height / 2 + 4, r.width - 8, r.height - 26); } catch {}
        }
        ctx.fillStyle = '#833929'; ctx.fillRect(-r.width / 2 + 3, r.height / 2 - 20, r.width - 6, 17);
        ctx.fillStyle = '#fff5e4'; ctx.font = '800 10px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(e.text || '被抢走', 0, r.height / 2 - 11);
      } else if (e.kind === 'spin') {
        ctx.beginPath(); ctx.arc(x, y, 14 + t * 38, t * 7, t * 7 + Math.PI * 1.45); ctx.stroke();
      } else if (e.kind === 'scan') {
        const w = e.rect?.width ?? 54, h = e.rect?.height ?? 70;
        ctx.beginPath(); ctx.moveTo(x - w * 0.48, y - h * 0.42 + t * h * 0.84);
        ctx.lineTo(x + w * 0.48, y - h * 0.42 + t * h * 0.84); ctx.stroke();
      } else {
        ring(ctx, x, y, 8 + t * (e.kind === 'shock' ? 72 : 45), 1 - t);
        if (e.kind === 'shock') ring(ctx, x, y, 4 + t * 50, (1 - t) * 0.65);
      }
      ctx.restore();
    }
    return effects.length > 0 || (shake !== null && at < shake.start + shake.duration);
  }

  return {
    emit, draw, getShakeOffset,
    clear() { effects.length = 0; shake = null; },
    setReduced(v) { reduced = !!v; if (reduced) { effects = []; shake = null; } },
    get size() { return effects.length; },
  };
}

function ring(ctx, x, y, r, alpha) {
  ctx.globalAlpha = Math.max(0, alpha);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
}

module.exports = { createVfx, drawDiscardStack };
