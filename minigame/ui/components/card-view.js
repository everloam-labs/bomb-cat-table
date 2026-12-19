'use strict';

const engine = require('../../core/engine.js');
const { cardKind } = require('../../core/card-meta.js');
const { clearShadow, theme, clamp, box, roundedRect, text, stockFor, imageContain } = require('../theme.js');
const { rect } = require('../layout.js');

const {icon}=require('./icon.js');

function drawCard(ctx, area, options = {}) {
  const { type, back = false, selected = false, angle = 0, pressed = false, indexOnly = false } = options;
  // Concealed cards can share art, but must never reuse a face's ink, label or edge.
  const kind = back ? 'back' : cardKind(type);
  const stock = back ? theme.cardBack : stockFor(type);
  const image = back ? (options.backImage || (type == null ? options.image : null)) : options.image;
  const w = area.width, h = area.height;
  if (!(w > 4 && h > 4) || !stock) return { rect: area, kind, stock };
  const lift = selected ? clamp(h * 0.07, 3, 10) : 0;
  const cy = area.y + h / 2 - lift + (pressed ? 1.5 : 0);
  const cx = area.x + w / 2;
  const local = rect(-w / 2, -h / 2, w, h);
  const r = clamp(w * 0.08, 3, 13);
  ctx.save();
  ctx.translate(cx, cy);
  if (angle) ctx.rotate(angle);
  const depth = stock.cutDepth || 2;
  ctx.save();
  if (selected && !back) {
    ctx.shadowColor = 'rgba(255, 207, 80, 0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 1;
    box(ctx, rect(local.x - 2, local.y - 2, w + 4, h + 4), null, '#ffdc71', r + 1.5, 2.6);
    clearShadow(ctx);
  } else {
    ctx.shadowColor = 'rgba(18, 32, 25, 0.36)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 3.5;
  }
  box(ctx, rect(local.x, local.y + depth, w, h), stock.cutEdge, null, r, 0);
  ctx.restore();
  clearShadow(ctx);
  box(ctx, local, stock.faceStock, theme.ink, r, 1.4);
  roundedRect(ctx, rect(local.x + 1, local.y + 1, w - 2, h - 2), r - 1);
  ctx.clip();
  if (back) {
    if (!imageContain(ctx, image, rect(local.x + 1, local.y + 1, w - 2, h - 2))) {
      box(ctx, rect(local.x + 5, local.y + 5, w - 10, h - 10), null, theme.gold, r - 1, 1);
      const d = Math.min(w, h) * 0.24;
      ctx.beginPath(); ctx.moveTo(0, -d * 1.4); ctx.lineTo(d, 0);
      ctx.lineTo(0, d * 1.4); ctx.lineTo(-d, 0); ctx.closePath();
      ctx.strokeStyle = theme.gold; ctx.lineWidth = 1.5; ctx.stroke();
    }
  } else {
    const info = engine.C[type];
    const title = engine.name(type) || '？';
    const strip = clamp(Math.round(h * 0.2), 5, 32);
    const ink = kind === 'bomb' ? '#fff9e5' : kind==='defuse'?'#245543':theme.ink;
    const tint=kind==='bomb'?'#ffa66b':kind==='defuse'?'#28654f':info?.color||ink;
    const paper = ctx.createLinearGradient?.(0, local.y, 0, local.y + h);
    const [top, bottom] = theme.paper[kind];
    if (paper) {
      paper.addColorStop(0, top);
      paper.addColorStop(1, bottom);
    }
    ctx.fillStyle = paper || top;
    ctx.fillRect(local.x, local.y, w, h);
    ctx.fillStyle = kind === 'bomb' ? 'rgba(255,221,154,.28)' : 'rgba(255,255,255,.72)';
    ctx.fillRect(local.x + 1, local.y + 1, w - 2, 1);
    if (indexOnly) {
      const indexX=(Math.min(w,options.visibleWidth??w)-w)/2;
      if(kind!=='cat')icon(ctx, type, indexX, local.y + strip / 2, Math.min(11, w * 0.59), ink);
      const chars = Array.from(title);
      chars.forEach((ch, idx) => {
        text(ctx, ch, indexX, local.y + strip + 10 + idx * 12, { size: 11, weight: 800, color: ink, maxWidth: w - 3 });
      });
    } else {
      const inset = clamp(w * 0.055, 2, 6);
      const picture = rect(local.x + inset, local.y + strip + 1, w - 2 * inset, h - strip - inset - 1);
      // Center the strip in the exposed section of a fanned hand.
      const visible=Math.min(w,options.visibleWidth??w), center=(visible-w)/2;
      const size=Math.min(17,w*.157,visible*.9/(title.length+(kind==='cat'?0:1.27)));
      const glyph=kind==='cat'?0:size*1.18;
      const y=local.y+strip/2;
      if(glyph)icon(ctx,type,center-title.length*size/2,y,size,tint);
      text(ctx,title,center+glyph/2,y,{color:ink,size,weight:800,maxWidth:Math.max(1,visible-glyph-3)});
      ctx.save();
      roundedRect(ctx, picture, r - 1); ctx.clip();
      if (kind !== 'bomb') {
        ctx.fillStyle = kind === 'defuse' ? '#e2f5e9' : '#fffdf7';
        ctx.fillRect(picture.x, picture.y, picture.width, picture.height);
      }
      if (!imageContain(ctx, image, picture)) {
        icon(ctx, type, 0, picture.y + picture.height / 2, clamp(w * 0.27, 8, 26), kind === 'bomb' ? theme.cream : (info?.color || theme.ink));
      }
      ctx.restore();
      box(ctx, picture, null, kind === 'bomb' ? 'rgba(250,210,140,.32)' : 'rgba(95,67,34,.16)', r - 1, .8);
    }
    if(kind==='bomb')box(ctx,rect(local.x+2,local.y+2,w-4,h-4),null,'rgba(212, 173, 102, 0.333)',r-1,1);
    ctx.fillStyle = stock.stockLow;
    ctx.fillRect(local.x + 1, local.y + h - 2, w - 2, 1);
    // Subtle diagonal laminate sheen matching dist/style.css .card::after
    ctx.save();
    ctx.globalAlpha = selected ? 0.10 : 0.04;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(local.x + w * 0.12, local.y);
    ctx.lineTo(local.x + w * 0.42, local.y);
    ctx.lineTo(local.x + w * 0.08, local.y + h);
    ctx.lineTo(local.x - w * 0.18, local.y + h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  return { rect: rect(area.x, area.y - lift, w, h), kind, stock };
}

module.exports = { drawCard };
