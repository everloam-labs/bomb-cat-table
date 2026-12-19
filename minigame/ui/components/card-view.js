'use strict';

const engine = require('../../core/engine.js');
const { cardKind } = require('../../core/card-meta.js');
const { theme, clamp, box, roundedRect, text, textWidth, stockFor, imageContain, linear, drop } = require('../theme.js');
const { rect } = require('../layout.js');

// Four small painted category marks; card names, per-card ink and stock choice come from core.
function mark(ctx, kind, x, y, size, ink) {
  const s = size / 2;
  ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1, size * 0.135);
  ctx.beginPath();
  if (kind === 'cat') {
    ctx.moveTo(x - s, y + s * 0.63); ctx.lineTo(x - s, y - s);
    ctx.lineTo(x - s * 0.32, y - s * 0.32); ctx.lineTo(x + s * 0.32, y - s * 0.32);
    ctx.lineTo(x + s, y - s); ctx.lineTo(x + s, y + s * 0.63);
    ctx.quadraticCurveTo(x, y + s * 1.5, x - s, y + s * 0.63);
  } else if (kind === 'defuse') {
    ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x + s * 1.7, y + s, x, y + s);
    ctx.quadraticCurveTo(x - s * 1.7, y + s, x, y - s);
  } else if (kind === 'bomb') {
    ctx.arc(x - s * 0.15, y + s * 0.15, s * 0.65, 0, Math.PI * 2);
    ctx.moveTo(x + s * 0.2, y - s * 0.4); ctx.lineTo(x + s * 0.76, y - s);
  } else {
    ctx.moveTo(x + s * 0.35, y - s); ctx.lineTo(x - s * 0.72, y + s * 0.15);
    ctx.lineTo(x - s * 0.03, y + s * 0.15); ctx.lineTo(x - s * 0.35, y + s);
    ctx.lineTo(x + s * 0.72, y - s * 0.1); ctx.lineTo(x + s * 0.03, y - s * 0.1);
    ctx.closePath();
  }
  ctx.stroke();
}

const cardHeight = width => width * (224 / 154);

function cardFaceLayout(w,h,title,exposedWidth=0) {
  const length = Array.from(title).length;
  const iw = Math.max(1,w-4), ih = Math.max(1,h-4);
  const strip = rect(2+iw*.02,2+ih*.002,iw*.96,ih*.205);
  const art = rect(2+iw*.02,2+ih*.21,iw*.96,ih*.76);
  const tucked = exposedWidth>0 && exposedWidth<w;
  const twoRows = tucked && (length===4 || length===5);
  const size = twoRows ? Math.min(iw*.135,(exposedWidth-5)/3)
    : tucked ? clamp((exposedWidth-8)/3,10,14) : iw*(length<=4?.165:length===5?.14:.122);
  return {strip,art,corner:{x:w*.085,y:h*.06},fontSize:Math.max(6,size),
    iconSize:Math.max(4,tucked?size*.85:iw*.15),gap:tucked?1:iw*.038,
    tucked,twoRows,showIcon:!tucked||length!==3};
}

function inkFor(kind,tone) {
  if(kind==='bomb') return '#fcbd94';
  if(kind==='defuse') return '#205f4c';
  const n=/^#[0-9a-f]{6}$/i.test(tone||'') ? parseInt(tone.slice(1),16) : 0x644844;
  const values=[16,8,0].map(shift=>Math.round((n>>shift&255)*.48+(0x211e25>>shift&255)*.52));
  return 'rgb('+values.join(',')+')';
}

function faceLabel(ctx,title,kind,layout,colors,icon,exposed) {
  const {strip,fontSize:size,iconSize:i,gap,tucked,twoRows,showIcon}=layout;
  const glyph=(x,y)=>{
    if(!imageContain(ctx,icon,rect(x,y-i/2,i,i))) mark(ctx,kind,x+i/2,y,i*.85,colors.icon);
  };
  const paint=(value,x,y,maxWidth)=>text(ctx,value,x,y,{size,weight:950,color:colors.label,
    align:'left',maxWidth:Math.max(1,maxWidth)});
  const available=(tucked?Math.min(strip.width,exposed-5):strip.width)-4;
  const cy=strip.y+strip.height/2;
  if(twoRows){
    const chars=Array.from(title), x=strip.x+2, y=cy-size*.47;
    const lead=showIcon?i+gap:0;if(showIcon)glyph(x,y);
    paint(chars.slice(0,2).join(''),x+lead,y,available-lead);
    paint(chars.slice(2).join(''),x,y+size,available);
  }else{
    const iconTrack=showIcon?i+gap:0, labelCap=available-iconTrack;
    const tw=Math.min(Math.max(1,labelCap),textWidth(ctx,title,size,950));
    const x=tucked?strip.x+2:strip.x+(strip.width-iconTrack-tw)/2;
    if(showIcon) glyph(x,cy);
    paint(title,x+iconTrack,cy,labelCap);
  }
}

function paintArt(ctx,image,a,w,kind,stock,ink){
  const radius = {x:Math.max(1,w*.025),y:Math.max(1,w*.035)};
  let mat = image && kind!=='bomb' && kind!=='defuse' ? '#fffdf8' : stock.artMat;
  if(image && (kind==='bomb'||kind==='defuse') && typeof ctx.createRadialGradient==='function'){
    const x=a.x+a.width/2,y=a.y+a.height/2;
    mat=ctx.createRadialGradient(x,y,0,x,y,w*.65);
    const stops=kind==='bomb'?['#38353a','#2f2c31','#262428']:['#c5e5c8','#b9dcbf','#a4caa8'];
    mat.addColorStop(0,stops[0]);mat.addColorStop(.69,stops[1]);mat.addColorStop(1,stops[2]);
  }
  ctx.save(); box(ctx,a,mat,null,radius); roundedRect(ctx,a,radius); ctx.clip();
  if(!imageContain(ctx,image,a)) mark(ctx,kind,a.x+a.width/2,a.y+a.height/2,clamp(w*.27,8,26),ink);
  ctx.restore(); box(ctx,a,null,'#24191744',radius,1.5);
}

function drawArtTile(ctx,area,{image}={}){
  ctx.save();
  box(ctx,area,'#fff4d8',theme.ink,10,2);
  roundedRect(ctx,area,10);ctx.clip();
  imageContain(ctx,image,rect(area.x+3,area.y+3,area.width-6,area.height-6));
  ctx.restore();
}

function drawCard(ctx,area,opts={}){
  const {type,back=false,selected=false,angle=0,pressed=false,indexOnly=false,exposedWidth=0,icon}=opts;
  // Neither the physical edge nor the face art may reveal a concealed card.
  const kind=back?'back':cardKind(type), stock=back?theme.cardBack:stockFor(type);
  const image=back?(opts.backImage||(type==null?opts.image:null)):opts.image;
  const w=area.width,h=area.height;
  if(!(w>4&&h>4)||!stock) return {rect:area,kind,stock};
  const lift=selected?(opts.lift??clamp(h*.07,3,10)):0;
  const anchor=clamp(opts.pivot??.5,0,1)*h,left=-w/2,top=-anchor;
  const local=rect(left,top,w,h),title=back?'':engine.name(type)||'？';
  const layout=cardFaceLayout(w,h,title,exposedWidth),r=layout.corner;
  if(opts.plainLabel===true)layout.showIcon=false;
  const ring=kind==='bomb'?'#141013':theme.ink;
  ctx.save();ctx.translate(area.x+w/2,area.y+anchor-lift+(pressed?1.5:0));
  if(angle)ctx.rotate(angle);if(opts.scale&&opts.scale!==1)ctx.scale?.(opts.scale,opts.scale);
  ctx.save();drop(ctx,stock.cardShadow,back?12:14,1,9);
  box(ctx,local,ring,null,r);ctx.restore();
  box(ctx,rect(left,top+4,w,h),ring,ring,r,2);
  box(ctx,rect(left,top+3,w,h),stock.cutEdge,null,r);
  box(ctx,local,stock.faceStock,null,r);
  ctx.save();roundedRect(ctx,local,r);ctx.clip();
  if(back){
    if(!imageContain(ctx,image,local)){
      box(ctx,rect(left+5,top+5,w-10,h-10),null,theme.gold,r,1);
      const d=Math.min(w,h)*.24,mid=top+h/2;
      ctx.beginPath();ctx.moveTo(0,mid-d*1.4);ctx.lineTo(d,mid);ctx.lineTo(0,mid+d*1.4);
      ctx.lineTo(-d,mid);ctx.closePath();ctx.strokeStyle=theme.gold;ctx.lineWidth=1.5;ctx.stroke();
    }
  }else{
    ctx.fillStyle=linear(ctx,local,155,[[0,stock.stockHi],[.56,'#ffffff00'],[1,stock.stockLow]],stock.faceStock);
    ctx.fillRect(left,top,w,h);
    ctx.fillStyle=kind==='bomb'?'#ffdfba66':stock.laminate;
    ctx.fillRect(left+1,top+1,w-2,1);
    const label=kind==='bomb'?'#fff7e1':kind==='defuse'?'#163427':'#211f22';
    const gc=inkFor(kind,engine.C[type]?.color);
    ctx.save();ctx.translate(left,top);
    if(indexOnly){
      mark(ctx,kind,w/2,layout.strip.y+layout.strip.height*.46,Math.min(11,w*.59),gc);
      text(ctx,Array.from(title)[0],w/2,layout.art.y+10,{size:11,color:label,maxWidth:w-3});
    }else{
      paintArt(ctx,image,layout.art,w,kind,stock,gc);
      faceLabel(ctx,title,kind,layout,{label,icon:gc},icon,exposedWidth);
    }
    ctx.restore();
    if(typeof ctx.createLinearGradient==='function'){
      ctx.fillStyle=linear(ctx,local,128,[[.24,'#ffffff00'],
        [.36,selected?'#ffffff21':'#ffffff0e'],[.52,'#ffffff00']]);
      ctx.fillRect(left,top,w,h);
    }
  }
  ctx.restore();
  box(ctx,local,null,ring,r,2);
  if(selected) box(ctx,rect(left+1.5,top+1.5,w-3,h-3),null,'#ffdc71',r,3);
  ctx.restore();
  return {rect:rect(area.x,area.y-lift,w,h),kind,stock};
}

module.exports={drawCard,drawArtTile,cardFaceLayout,cardHeight};
