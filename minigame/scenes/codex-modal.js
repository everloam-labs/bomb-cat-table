'use strict';
const engine = require('../core/engine.js');
const meta = require('../core/card-meta.js');
const {box}=require('../ui/theme.js');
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

function createCodexModal({returnLabel='返回主页',onClose=()=>{},invalidate=()=>{}}={}) {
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
    const frame=drawModal(ctx,safe,{height:Math.min(760,safe.height-20),footerHeight:58,title:state.detail?engine.name(state.detail):'卡牌图鉴 · '+engine.keys.length+' 张手绘',onClose});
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
    lines(ctx,'全部手绘原画直接开放浏览。点任意一张放大查看牌面、台词与用法。',body.x+6,body.y+23,body.width-12,19,2);
    tabs.forEach((g,i)=>{
      const width=Math.min(91,(body.width-18)/3);
      const r=R(body.x+6+i%3*(width+4),body.y+61+Math.floor(i/3)*42,width,39);
      const selected=state.group===g.id;
      rectButton(ctx,zones,'group-'+g.id,r,'',()=>filter(g.id),{variant:'tab',selected});
      const ink=selected?'#2b1b0e':'#ffe6c1';
      const cx=r.x+width/2+g.label.length*6;
      text(ctx,g.label,r.x+width/2-11,r.y+18,{align:'center',fill:ink,size:12});
      box(ctx,R(cx-9,r.y+9,20,17),selected?'#7b44142b':'#fff4d622',null,9);
      text(ctx,g.types.length,cx+1,r.y+18,{align:'center',fill:ink,size:10});
    });
    const grid=R(body.x+6,body.y+152,body.width-12,Math.max(0,body.height-152));
    const gap=9,w=(grid.width-2*gap)/3,h=w*1.43+23;
    const data=types(),limit=Math.max(0,Math.ceil(data.length/3)*(h+gap)-gap-grid.height);
    state.scroll=Math.max(0,Math.min(limit,state.scroll));
    const scroll=dy=>slide(dy,limit);
    zones.push({id:'codex-grid',rect:grid,kind:'scroll',axis:'y',scrollOffset:()=>state.scroll,scrollMax:limit,onScroll:scroll});
    ctx.save();ctx.beginPath();ctx.rect(grid.x,grid.y,grid.width,grid.height);ctx.clip();
    data.forEach((type,i)=>{
      const x=grid.x+(i%3)*(w+gap),y=grid.y+Math.floor(i/3)*(h+gap)-state.scroll;
      if(y+h<=grid.y||y>=grid.y+grid.height)return;
      const label=engine.C[type].hint;
      const cardH=h-21,cardW=w-2;
      drawCard(ctx,R(x+(w-cardW)/2,y+2,cardW,cardH),{type,image:cardImage(assets,type)});
      const brief=Array.from(label), perLine=Math.max(1,Math.floor(w/10));
      for(let j=0;j<2&&j*perLine<brief.length;j++){
        const part=brief.slice(j*perLine,(j+1)*perLine).join('');
        text(ctx,part,x+w/2,y+h-12+j*11,{align:'center',size:10,fill:'#d2e2d8'});
      }
      const top=Math.max(grid.y,y),bottom=Math.min(grid.y+grid.height,y+h);
      zones.push({id:'codex-card-'+type,rect:R(x,top,w,bottom-top),kind:'scroll',axis:'y',scrollOffset:()=>state.scroll,scrollMax:limit,onScroll:scroll,onTap:()=>open(type)});
    });
    ctx.restore();
    if(limit>0){const track=grid.height, thumb=Math.max(14,track*track/(track+limit));
      ctx.save(); ctx.fillStyle='#d3ab61';
      ctx.fillRect(grid.x+grid.width-2,grid.y+(track-thumb)*state.scroll/limit,2,thumb);ctx.restore();}
    rectButton(ctx,zones,'codex-done',{...footer,x:footer.x+7,width:footer.width-14,height:47},returnLabel,onClose,{variant:'mint'});
    return frame;
  }
  return {render,view,filter,open,turn,overview,inputScope:()=>state.group+':'+(state.detail||'grid')};
}

module.exports={createCodexModal,R,text,lines,rectButton,modalRect,modalZones,distributed,cardImage};
