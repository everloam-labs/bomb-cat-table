'use strict';
const engine = require('../core/engine.js');
const meta = require('../core/card-meta.js');
const {drawCard} = require('../ui/components/card-view.js');
const {drawButton} = require('../ui/components/button.js');
const {drawModal} = require('../ui/components/modal.js');

const R = (x,y,width,height) => ({x,y,width,height});
function modalRect(rect) {
  const width=Math.max(0,Math.min(440,rect.width-12));
  return R(rect.x+(rect.width-width)/2,rect.y+6,width,Math.max(0,rect.height-12));
}
function text(ctx,value,x,y,{size=12,align='left',fill='#f7e4b3',weight='600'}={}) {
  ctx.save();
  ctx.font=weight+' '+size+'px sans-serif';
  ctx.textAlign=align; ctx.textBaseline='middle'; ctx.fillStyle=fill; ctx.fillText(value,x,y);
  ctx.restore();
}
function lines(ctx,value,x,y,width,interval=16,max=5) {
  const chars=Array.from(value); let line='', result=[];
  ctx.save();ctx.font='600 12px sans-serif';
  for(const char of chars){
    const next=line+char;
    if(line && (char==='\n'||ctx.measureText(next).width>width)){result.push(line);line=char==='\n'?'':char;}
    else line=next;
  }
  if(line)result.push(line); ctx.restore();
  if(result.length>max){result=result.slice(0,max);result[max-1]=result[max-1].slice(0,-1)+'…';}
  result.forEach((part,i)=>text(ctx,part,x,y+i*interval));
  return result.length;
}
function rectButton(ctx,zones,id,rect,label,onTap,opts={}) {
  drawButton(ctx,rect,{label,pressed:zones.pressedId===id,...opts});
  if(!opts.disabled)zones.push({id,rect,onTap});
}
function modalZones(zones,frame,onClose) {
  if(frame.backdrop)zones.push({id:'modal-background',rect:frame.backdrop,onTap:onClose});
  if(frame.panel)zones.push({id:'modal-panel',rect:frame.panel,onTap:()=>{}});
  if(frame.close)zones.push({id:'modal-close',rect:frame.close,onTap:onClose});
}
function distributed(rect,i,n,gap=4) {
  const w=(rect.width-gap*(n-1))/n;
  return R(rect.x+i*(w+gap),rect.y,w,rect.height);
}
function cardImage(assets,type) { return assets?.imageFor('cards',engine.C[type]?.art) ?? null; }

function createCodexModal({onClose=()=>{},invalidate=()=>{}}={}) {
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
    const type=state.detail; const card=engine.C[type];
    const grouping=meta.CODEX_GROUPS.find(g=>g.id!=='all'&&g.types.includes(type));
    return {group:state.group,types:types().slice(),scroll:state.scroll,detail:card?{
      type,name:engine.name(type),kind:meta.cardKind(type),group:grouping?.label||'全部',
      count:meta.deckCountSummary(type,engine),quip:meta.QUIPS[type],note:card.note
    }:null};
  }
  function render(ctx,safe,assets,zones) {
    const frame=drawModal(ctx,modalRect(safe),{title:state.detail?engine.name(state.detail):'卡牌图鉴 · '+engine.keys.length+' 张手绘',onClose});
    modalZones(zones,frame,onClose);
    const body=frame.body, footer=frame.footer;
    if(state.detail){
      const card=view().detail, infoHeight=140;
      const h=Math.max(50,Math.min(Math.max(0,body.height-infoHeight),220));
      const w=Math.min(body.width*.59,h*.75);
      drawCard(ctx,R(body.x+(body.width-w)/2,body.y+2,w,h),{type:card.type,image:cardImage(assets,card.type),angle:-.055});
      let y=body.y+h+15, mid=body.x+body.width/2;
      text(ctx,card.group+'  ·  '+card.count,mid,y,{align:'center',size:11});
      y+=19;
      if(card.quip)y+=lines(ctx,'“'+card.quip+'”',body.x+4,y,body.width-8)*16+4;
      y+=lines(ctx,card.note,body.x+4,y,body.width-8,16,4)*16;
      if(y+3<=body.y+body.height-10 && (card.kind==='cat'||card.type==='wild'))
        lines(ctx,engine.combos.pair.name+'：'+engine.combos.pair.hint+'；'+engine.combos.triple.name+'：'+engine.combos.triple.hint,body.x+4,y+3,body.width-8,15,2);
      [['prev','‹ 上一张',()=>turn(-1)],['all','全部图鉴',overview],['next','下一张 ›',()=>turn(1)]].forEach(
        ([id,label,tap],i)=>rectButton(ctx,zones,id,distributed(footer,i,3),label,tap,{variant:i===1?'primary':'secondary'}));
      return frame;
    }
    const tabs=meta.CODEX_GROUPS;
    const bar=R(body.x,body.y,body.width,44);
    tabs.forEach((g,i)=>rectButton(ctx,zones,'group-'+g.id,distributed(bar,i,tabs.length,3),g.label,()=>filter(g.id),
      {variant:'tab',selected:state.group===g.id,fontSize:11}));
    const grid=R(body.x,body.y+50,body.width,Math.max(0,body.height-50));
    const gap=6,w=(grid.width-2*gap)/3,h=Math.max(77,Math.min(131,w*1.16+14));
    const data=types(),limit=Math.max(0,Math.ceil(data.length/3)*(h+gap)-gap-grid.height);
    state.scroll=Math.max(0,Math.min(limit,state.scroll));
    const scroll=dy=>slide(dy,limit);
    zones.push({id:'codex-grid',rect:grid,kind:'scroll',axis:'y',scrollOffset:()=>state.scroll,scrollMax:limit,onScroll:scroll});
    ctx.save();ctx.beginPath();ctx.rect(grid.x,grid.y,grid.width,grid.height);ctx.clip();
    data.forEach((type,i)=>{
      const x=grid.x+(i%3)*(w+gap),y=grid.y+Math.floor(i/3)*(h+gap)-state.scroll;
      if(y+h<=grid.y||y>=grid.y+grid.height)return;
      const label=engine.C[type].hint;
      const cardH=h-21,cardW=Math.min(w-6,cardH*.75);
      drawCard(ctx,R(x+(w-cardW)/2,y+2,cardW,cardH),{type,image:cardImage(assets,type)});
      const brief=Array.from(label);text(ctx,brief.length>9?brief.slice(0,8).join('')+'…':label,x+w/2,y+h-9,{align:'center',size:10});
      const top=Math.max(grid.y,y),bottom=Math.min(grid.y+grid.height,y+h);
      zones.push({id:'codex-card-'+type,rect:R(x,top,w,bottom-top),kind:'scroll',axis:'y',scrollOffset:()=>state.scroll,scrollMax:limit,onScroll:scroll,onTap:()=>open(type)});
    });
    ctx.restore();
    if(limit>0){const track=grid.height, thumb=Math.max(14,track*track/(track+limit));
      ctx.save(); ctx.fillStyle='#d3ab61';
      ctx.fillRect(grid.x+grid.width-2,grid.y+(track-thumb)*state.scroll/limit,2,thumb);ctx.restore();}
    rectButton(ctx,zones,'codex-done',footer,'返回',onClose,{variant:'secondary'});
    return frame;
  }
  return {render,view,filter,open,turn,overview,inputScope:()=>state.group+':'+(state.detail||'grid')};
}

module.exports={createCodexModal,R,text,lines,rectButton,modalRect,modalZones,distributed,cardImage};
