'use strict';
const engine = require('../core/engine.js');
const meta = require('../core/card-meta.js');
const {box,theme,text:drawText}=require('../ui/theme.js');
const { createCardRows } = require('../ui/card-rows.js');
const {drawCard} = require('../ui/components/card-view.js');
const {drawButton} = require('../ui/components/button.js');
const {copyRegion}=require('../ui/frame-layer.js');
const {boardAreas,drawBoardFrame}=require('../ui/components/board-frame.js');

const R = (x,y,width,height) => ({x,y,width,height});
function modalRect(rect) {
  const width=Math.max(0,Math.min(440,rect.width-12));
  return R(rect.x+(rect.width-width)/2,rect.y+6,width,Math.max(0,rect.height-12));
}
function text(ctx,value,x,y,{size=12,align='left',fill='#f7e4b3',weight='600',maxWidth}={}) {
  ctx.save();
  drawText(ctx,value,x,y,{size,align,color:fill,weight,maxWidth});
  ctx.restore();
}
function lines(ctx, value, x, y, width, interval = 16, max = 5, style = {}) {
  const chars = Array.from(value);
  const result = [];
  let line = '';
  ctx.save();
  ctx.font = (style.weight || 600) + ' ' + (style.size || 12) + 'px ' + theme.font;
  for (let i = 0; i < chars.length; i++) {
    let part = chars[i];
    if (part === '\n') {
      if (line) result.push(line);
      line = '';
      continue;
    }
    // Keep opening quotes with the following character and closing
    // punctuation with the preceding one, even at a narrow line break.
    while (i + 1 < chars.length && chars[i + 1] !== '\n' &&
        ('「“（《'.includes(chars[i]) || '，。！？；：、…”」）》'.includes(chars[i + 1]))) {
      part += chars[++i];
    }
    if (line && ctx.measureText(line + part).width > width) {
      result.push(line);
      line = '';
    }
    line += part;
  }
  if (line) result.push(line);
  ctx.restore();
  if (result.length > max) {
    result.length = max;
    result[max - 1] = Array.from(result[max - 1]).slice(0, -1).join('') + '…';
  }
  result.forEach((part, i) => text(ctx, part, x, y + i * interval, style));
  return result.length;
}
function rectButton(ctx,zones,id,rect,label,onTap,opts={}) {
  drawButton(ctx,rect,{label,pressed:zones.pressedId===id,...opts});
  if(!opts.disabled)zones.push({id,rect,onTap});
}
function distributed(rect,i,n,gap=4) {
  const w=(rect.width-gap*(n-1))/n;
  return R(rect.x+i*(w+gap),rect.y,w,rect.height);
}
function cardImage(assets,type) { return assets?.imageFor('cards',engine.C[type]?.art) ?? null; }

function cardDetail(type) {
  const card=engine.C[type];
  const grouping=meta.CODEX_GROUPS.find(g=>g.id!=='all'&&g.types.includes(type));
  return card?{
    type,name:engine.name(type),kind:meta.cardKind(type),group:grouping?.label||'全部',
    count:meta.deckCountSummary(type,engine),quip:meta.QUIPS[type],note:card.note
  }:null;
}

function drawCardDetail(ctx,body,assets,type,renderCard=drawCard) {
  const card=cardDetail(type);
  if(!card)return;
  const mid=body.x+body.width/2;
  const h=Math.min(body.height*.50,276,Math.max(60,body.height-240)), w=h*.69;
  renderCard(ctx,R(mid-w/2,body.y+12,w,h),{type:card.type,image:cardImage(assets,card.type),angle:-.045});
  const y=body.y+h+46;
  box(ctx,R(body.x+3,y-16,body.width-6,32),'#285647','rgba(230,197,130,.5)',16,1);
  text(ctx,card.group+' · '+card.count,mid,y,{align:'center',size:13,fill:theme.gold,maxWidth:body.width-20});
  const n=lines(ctx,'“'+card.quip+'”',mid,y+44,body.width-8,22,3,{align:'center',size:15,fill:'#ffda94'});
  const top=y+46+n*22;
  const combo=card.kind==='cat';
  const note=card.note+(combo?'\n对子：'+engine.combos.pair.hint+'\n三张：'+engine.combos.triple.hint:'');
  box(ctx,R(body.x+3,top,body.width-6,Math.min(combo?155:125,body.y+body.height-top-8)),'#102e25',null,16);
  lines(ctx,note,body.x+17,top+22,body.width-34,23,6,{size:15,fill:'#fff6e2'});
}

function gridArea(body) {
  const offset = Math.ceil(meta.CODEX_GROUPS.length / 3) * 46 + 19;
  return R(body.x + 4, body.y + offset, body.width - 8, Math.max(0, body.height - offset - 7));
}

function gridCells(grid) {
  const gap = 9, w = (grid.width - 2 * gap) / 3;
  const cardW = w - 2, cardH = cardW / .69;
  return { gap, w, cardW, cardH, h: cardH + 35 };
}

// Only the first screen, after the lobby artwork has appeared. The felt
// is also used by the next game, even when the catalog is never opened.
function warmReference(layout, assets) {
  if (!assets?.warm || assets.status('bgLobby') !== 'ready') return false;
  const grid = gridArea(boardAreas(layout.modalSafe, true).body);
  const { h, gap } = gridCells(grid);
  const count = Math.min(12, 3 * Math.ceil(grid.height / (h + gap)));
  assets.warm(layout.height > layout.width ? 'bgPortrait' : 'bgTable');
  const group = meta.CODEX_GROUPS.find(g => g.id === 'all') || meta.CODEX_GROUPS[0];
  for (const type of group.types.slice(0, count)) assets.warm('cards', engine.C[type].art);
  return true;
}

// In the lobby the entire page is opaque. Keep the felt and the header
// on one surface. Repaint the grid only while the page remains unchanged.
function paintReference(ctx, layout, assets, background, reader, pressed, toast, drawFelt) {
  const key = 'catalog:' + reader.frameKey(pressed) + ':' + toast;
  const page = background.paint(ctx, layout, key, layer => {
    drawFelt(layer, layout, assets);
    const fixed = [];
    fixed.pressedId = pressed;
    const frame = reader.fixed(layer, layout.modalSafe, assets, fixed);
    return { frame, fixed };
  }, (image, w, h, { frame }, fresh) => {
    if (fresh || !frame.grid || toast) ctx.drawImage(image, 0, 0, w, h);
    else copyRegion(ctx, image, layout.dpr, frame.grid);
  });
  const zones = page.fixed.slice();
  reader.drawGrid(ctx, page.frame, assets, zones);
  return zones;
}

function createCodexModal({adapter,returnLabel='返回主页',onClose=()=>{},invalidate=()=>{}}={}) {
  const strip = createCardRows(adapter);
  const state={group:'all',detail:null,scroll:0};
  const group=()=>meta.CODEX_GROUPS.find(g=>g.id===state.group)||meta.CODEX_GROUPS[0];
  const types=()=>group().types;
  function filter(id){if(!meta.CODEX_GROUPS.some(g=>g.id===id))return false;
    state.group=id;state.detail=null;state.scroll=0;invalidate();return true;}
  function open(type){if(!types().includes(type))return false;state.detail=type;invalidate();return true;}
  function turn(delta){if(!state.detail)return false;const ids=types();
    return open(ids[(ids.indexOf(state.detail)+delta+ids.length)%ids.length]);}
  function overview(){state.detail=null;invalidate();}
  function slide(value,limit){
    state.scroll=Math.max(0,Math.min(limit,Number(value)||0));invalidate();
  }
  function view() {
    return {group:state.group,types:types().slice(),scroll:state.scroll,detail:cardDetail(state.detail)};
  }
  const inputScope=()=>state.group+':'+(state.detail||'grid');
  const frameKey=pressed=>inputScope()+':'+(pressed?.startsWith('codex-card-')||pressed==='codex-grid'?'':pressed||'');
  function fixed(ctx,safe,assets,zones) {
    const frame=drawBoardFrame(ctx,safe,{zones,title:state.detail?engine.name(state.detail):'卡牌图鉴 · '+engine.keys.length+' 张手绘',onClose});
    const body=frame.body, footer=frame.footer;
    if(state.detail){
      drawCardDetail(ctx,body,assets,state.detail);
      const ids=types(), index=ids.indexOf(state.detail);
      zones.push({id:'codex-detail',rect:body,onTap:overview,onRelease:({dx,dy})=>{
        if(Math.abs(dx)>=32&&Math.abs(dx)>Math.abs(dy))turn(dx<0?1:-1);
      }});
      const hint=ids.length>1?'左右滑动换牌  ·  '+(index+1)+' / '+ids.length:'轻点卡牌回到图鉴';
      text(ctx,hint,footer.x+footer.width/2,footer.y+footer.height/2,{align:'center',size:14,fill:theme.cream});
      zones.push({id:'all',rect:footer,onTap:overview});
      return frame;
    }
    const tabs=meta.CODEX_GROUPS;
    tabs.forEach((g,i)=>{
      const width=(body.width-20)/3;
      const r=R(body.x+6+i%3*(width+4),body.y+10+Math.floor(i/3)*46,width,44);
      const selected=state.group===g.id;
      rectButton(ctx,zones,'group-'+g.id,r,'',()=>filter(g.id),{variant:'tab',selected});
      const ink=selected?'#2b1b0e':'#ffe6c1';
      const cx=r.x+width/2+Math.min(g.label.length*6,width/2-15);
      text(ctx,g.label,r.x+width/2-11,r.y+20,{align:'center',fill:ink,size:13,maxWidth:width-30});
      box(ctx,R(cx-9,r.y+11,20,17),selected?'rgba(123, 68, 20, 0.169)':'rgba(255, 244, 214, 0.133)',null,9);
      text(ctx,g.types.length,cx+1,r.y+20,{align:'center',fill:ink,size:11});
    });
    const grid=gridArea(body);
    rectButton(ctx,zones,'codex-done',{...footer,x:footer.x+7,width:footer.width-14,height:48},returnLabel,onClose,{variant:'mint'});
    return {...frame,grid};
  }

  function drawGrid(ctx,frame,assets,zones) {
    const {grid}=frame;
    if(!grid)return;
    const {gap,w,cardW,cardH,h}=gridCells(grid);
    const data=types();
    const height=Math.ceil(data.length/3)*(h+gap)-gap;
    const limit=Math.max(0,height-grid.height);
    state.scroll=Math.max(0,Math.min(limit,state.scroll));
    const scroll={
      kind:'scroll',axis:'y',scrollOffset:()=>state.scroll,scrollMax:limit,
      onScroll:dy=>slide(dy,limit)
    };
    zones.push({id:'codex-grid',rect:grid,...scroll});
    strip.paint(ctx, {
      area:grid, scroll:state.scroll, pitch:h+gap, count:data.length, media:assets,
      item: i => ({type:data[i], x:i%3*(w+gap), y:0, width:w, height:h}),
      render(target, {type,image}, x, y) {
        drawCard(target,R(x+(w-cardW)/2,y+2,cardW,cardH),{type,image});
        const brief=Array.from(engine.C[type].hint);
        const perLine=Math.max(Math.ceil(brief.length/2),Math.floor(w/11));
        for(let j=0;j<2&&j*perLine<brief.length;j++){
          const part=brief.slice(j*perLine,(j+1)*perLine).join('');
          text(target,part,x+w/2,y+cardH+14+j*14,{align:'center',size:12,fill:'#fff5df',maxWidth:w});
        }
      },
      hit(i, rect) {
        const type=data[i];
        zones.push({id:'codex-card-'+type,rect,scrollParent:'codex-grid',...scroll,onTap:()=>open(type)});
      },
    });
    if(limit>0){const track=grid.height, thumb=Math.max(14,track*track/(track+limit));
      ctx.save(); ctx.fillStyle='#d3ab61';
      ctx.fillRect(grid.x+grid.width-2,grid.y+(track-thumb)*state.scroll/limit,2,thumb);ctx.restore();}
  }

  function render(ctx,safe,assets,zones) {
    const frame=fixed(ctx,safe,assets,zones);
    drawGrid(ctx,frame,assets,zones);
    return frame;
  }
  return {render,fixed,drawGrid,view,filter,open,turn,overview,release:strip.release,inputScope,frameKey};
}

module.exports={createCodexModal, warmReference, paintReference,drawCardDetail,R,text,lines,rectButton,modalRect,distributed,cardImage};
