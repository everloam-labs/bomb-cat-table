'use strict';

const { theme, box, roundedRect, text, textWidth, imageContain, clamp, linear, drop } = require('../theme.js');
const { rect, right, bottom } = require('../layout.js');

function portraitFor(width, height, crowded = false) {
  return Math.min(width * (crowded ? .088 : .11), height * (crowded ? .0565 : .058), crowded ? 51 : 55);
}

const bubbleTones = Object.freeze({
  default: ['#fff6de','#fff6de','#23180f'],
  thinking: ['#133136e0','#133136e0','#c7ebe0'],
  nope: ['#ff5e6c','#d92b45','#fff7ea'],
  out: ['#ff5e6c','#d92b45','#fff7ea'],
  attack: ['#ff9c42','#e86624','#261005'],
  defuse: ['#ff944d','#d94826','#fff6e6'],
  draw: ['#173f43','#173f43','#e1f3e6'],
  insert: ['#173f43','#173f43','#e1f3e6'],
});

function drawEmote(ctx, spot, options = {}) {
  const tile = options.image ? Math.min(44, options.size ?? 44) : 0;
  const label = options.label || '';
  const labelWidth = label ? textWidth(ctx, label, 13, 700) : 0;
  const width = Math.min(options.maxWidth ?? 180, 10 + labelWidth + (tile && labelWidth ? 3 : 0) + tile);
  const height = Math.max(tile + 4, 23), side = options.align || 'center';
  const x = side === 'left' ? spot.x : side === 'right' ? spot.x - width : spot.x - width / 2;
  const bubble = rect(x, spot.y, width, height);
  ctx.save();
  box(ctx, bubble, '#fff1cc', theme.ink, 14, 2);
  if (tile) imageContain(ctx, options.image, rect(bubble.x + 3,bubble.y + 2,tile,tile));
  if (label) text(ctx, label, bubble.x + 3 + (tile ? tile + 3 : 0), bubble.y + height / 2,
    { color: '#342019', align: 'left', size: 13, weight: 700,
      maxWidth: Math.max(1,width - 10 - (tile ? tile + 3 : 0)) });
  ctx.restore();
  return bubble;
}

function countUnder(ctx, x, y, count, active) {
  if (count == null) return;
  const label = String(count), chipW = Math.max(16, label.length * 6 + 8);
  const fan = count > 0 ? 24 : 0;
  const total = fan ? chipW + fan + 5 : chipW;
  const left = x - total / 2;
  if (fan) for (let i = 0; i < Math.min(3, count); ++i) {
    const dx = (i - (Math.min(3, count) - 1) / 2) * 5;
    ctx.save(); ctx.translate(left + 12 + dx, y + 6); ctx.rotate(dx * .055);
    const back = rect(-5,-12,10,14);
    box(ctx, back, '#152e26', theme.ink, 2, 2.4);
    box(ctx, back, null, '#e4b973', 2, 1);
    ctx.restore();
  }
  const chip = rect(left + (fan ? fan + 5 : 0), y - 8, chipW, 16);
  box(ctx, chip, active ? '#ffd776' : '#0f2a2fe0', active ? '#fff2bd' : '#8ec2b744', 8, 1);
  text(ctx,label,chip.x + chipW/2,y,{color:active ? '#271a0c' : '#e4f5ee',size:10.5,weight:850});
}

function drawAvatar(ctx, area, options = {}) {
  const { image, label, count, bombs, active, bubble, emote, pulse = 0, due, dead,
    portraitSize, emoteLabel, emoteSide, bubbleTone, seatFont = 12 } = options;
  const titleSize = label ? seatFont + 5 : 0, countSize = count == null ? 0 : 18;
  // If exact Web width is passed, allow count/bubbles to extend beneath the
  // portrait; the seat caller arranges its own region and clipping.
  const available = portraitSize ?? Math.max(0, area.height - titleSize - countSize);
  const size = Math.min(area.width, available);
  const face = rect(area.x + (area.width - size) / 2, area.y, size, size);
  const radius = Math.max(0, size * .29);
  const center = face.x + size / 2;
  ctx.save();
  if (active) {
    ctx.save();
    drop(ctx,'#ffbd52ad', 9 + clamp(pulse,0,1) * 8,0,0);
    box(ctx,rect(face.x - 3,face.y - 3,size + 6,size + 6), '#663f21', '#ffd76b', radius + 3, 2);
    ctx.restore();
  }
  box(ctx, face, theme.woodLow, theme.ink, radius, 2);
  if (size > 4) {
    ctx.save();
    if (dead) ctx.globalAlpha *= .56;
    const inner = rect(face.x + 1, face.y + 1, size - 2, size - 2);
    roundedRect(ctx,inner,radius-1); ctx.clip();
    if (!imageContain(ctx, image, inner)) text(ctx,label ? Array.from(String(label))[0] : '猫',center,face.y+size/2,
      { size:clamp(size*.42,7,22),color:theme.cream,weight:800 });
    ctx.restore();
  }
  const titleY = bottom(face) + titleSize / 2;
  text(ctx,label,center,titleY,{color:dead ? '#c5bfbf' : active ? '#ffdf8f' : '#fff7e0',
    size:seatFont,weight:750,maxWidth:Math.max(1,area.width)});
  const countY = bottom(face) + titleSize + (countSize ? 8 : 0);
  countUnder(ctx,center,countY,count,active);
  if (active && !dead && options.marker !== false) {
    const y = countY + (countSize ? 14 : 6);
    ctx.save(); ctx.translate(center,y); ctx.rotate(Math.PI / 4);
    box(ctx,rect(-3.5,-3.5,7,7),'#ffe08f',null,1);
    ctx.restore();
  }
  const badge = (value, x, y, fill, ink) => {
    const w = Math.max(18, String(value).length * 6 + 7);
    const b = rect(x - w / 2, y - 8, w, 15);
    box(ctx, b, fill, '#301710', 6, 1.5);
    text(ctx, value, x, y, { color: ink, size: 11, weight: 900 });
  };
  if (bombs > 0) badge('💣' + bombs, right(face) - 3, bottom(face) - 5, '#61321d', '#fff0c6');
  if (due > 1) badge('×' + due, face.x + 3, face.y + 4, '#ffcd58', '#301710');
  if (dead) {
    ctx.save(); ctx.translate(center,face.y+size*.74);ctx.rotate(-Math.PI/15);
    const strip = rect(-size/2-4,-7,size+8,15);
    box(ctx,strip,'#b8252ae8','#ffd499',5,1.5);
    text(ctx,'出局',0,.5,{size:10,color:'#fff3dc',weight:950});
    ctx.restore();
  }
  const messageY = countY + (countSize ? 13 : 5);
  // A sticker replaces the normal action bubble, as on the published Web desk.
  if ((emote && typeof emote !== 'string') || emoteLabel) {
    const align = emoteSide || 'center';
    drawEmote(ctx,{x:align==='left'?area.x:align==='right'?right(area):center,y:messageY},
      { image:emote,label:emoteLabel,align });
  } else if (bubble || typeof emote === 'string') {
    const value = bubble || emote;
    const tone = bubbleTones[bubbleTone] || bubbleTones.default;
    const w = clamp(textWidth(ctx,value,12,700)+18,30,148);
    const r = rect(center-w/2,messageY,w,21);
    const fill = linear(ctx,r,180,[[0,tone[0]],[1,tone[1]]],tone[0]);
    ctx.save();
    drop(ctx,'#06151bb8',12,0,4);
    ctx.beginPath();ctx.moveTo(center-5,r.y+1);ctx.lineTo(center,r.y-5);ctx.lineTo(center+5,r.y+1);
    ctx.closePath();ctx.fillStyle=tone[0];ctx.fill();ctx.lineWidth=2;ctx.strokeStyle=theme.ink;ctx.stroke();
    box(ctx,r,fill,theme.ink,10.5,2);
    ctx.restore();
    text(ctx,value,center,r.y+r.height/2,{color:tone[2],size:12,weight:700,maxWidth:w-14});
  }
  ctx.restore();
  return { rect: area, face };
}

module.exports = { drawAvatar, drawEmote, portraitFor };
