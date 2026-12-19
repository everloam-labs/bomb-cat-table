'use strict';
const engine = require('../core/engine.js');
const meta = require('../core/card-meta.js');
const {box,theme}=require('../ui/theme.js');
const {drawCard} = require('../ui/components/card-view.js');
const {drawButton} = require('../ui/components/button.js');
const {drawModal} = require('../ui/components/modal.js');

const R = (x,y,width,height) => ({x,y,width,height});
function modalRect(rect) {
  const width=Math.max(0,Math.min(440,rect.width-12));
  return R(rect.x+(rect.width-width)/2,rect.y+6,width,Math.max(0,rect.height-12));
}
function text(ctx,value,x,y,{size=12,align='left',fill='#f7e4b3',weight='600',maxWidth}={}) {
  ctx.save();
  ctx.font=weight+' '+size+'px '+theme.font;
  ctx.textAlign=align; ctx.textBaseline='middle'; ctx.fillStyle=fill; if(maxWidth)ctx.fillText(value,x,y,maxWidth);else ctx.fillText(value,x,y);
  ctx.restore();
}
function lines(ctx,value,x,y,width,interval=16,max=5,style={}) {
  const chars=Array.from(value); let line='', result=[];
  ctx.save();ctx.font='600 '+(style.size||12)+'px '+theme.font;
  for(const char of chars){
    const next=line+char;
    if(line && (char==='\n'||ctx.measureText(next).width>width)){result.push(line);line=char==='\n'?'':char;}
    else line=next;
  }
  if(line)result.push(line); ctx.restore();
  if(result.length>max){result=result.slice(0,max);result[max-1]=result[max-1].slice(0,-1)+'…';}
  result.forEach((part,i)=>text(ctx,part,x,y+i*interval,style));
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
      const card=view().detail, mid=body.x+body.width/2;
      const h=Math.min(body.height*.50,276,Math.max(60,body.height-240)), w=h*.69;
      drawCard(ctx,R(mid-w/2,body.y+12,w,h),{type:card.type,image:cardImage(assets,card.type),angle:-.045});
      const y=body.y+h+46;
      box(ctx,R(body.x+3,y-16,body.width-6,32),'#285647','rgba(230,197,130,.5)',16,1);
      text(ctx,card.group+' · '+card.count,mid,y,{align:'center',size:13,fill:theme.gold,maxWidth:body.width-20});
      const n=lines(ctx,'“'+card.quip+'”',mid,y+44,body.width-8,22,3,{align:'center',size:15,fill:'#ffda94'});
      const top=y+46+n*22;
      const combo=card.kind==='cat'||card.type==='wild';
      const note=card.note+(combo?'\n对子：'+engine.combos.pair.hint+'\n三张：'+engine.combos.triple.hint:'');
      box(ctx,R(body.x+3,top,body.width-6,Math.min(combo?155:125,body.y+body.height-top-8)),'#102e25',null,16);
      lines(ctx,note,body.x+17,top+22,body.width-34,23,6,{size:15,fill:'#fff6e2'});
      [['prev','‹ 上一张',()=>turn(-1)],['all','全部图鉴',overview],['next','下一张 ›',()=>turn(1)]].forEach(
        ([id,label,tap],i)=>rectButton(ctx,zones,id,distributed(footer,i,3),label,tap,{variant:i===1?'primary':'secondary'}));
      return frame;
    }
    const tabs=meta.CODEX_GROUPS;
    lines(ctx,'全部手绘原画直接开放浏览。点任意一张放大查看牌面、台词与用法。',body.x+6,body.y+23,body.width-12,19,2);
    tabs.forEach((g,i)=>{
      const width=(body.width-20)/3;
      const r=R(body.x+6+i%3*(width+4),body.y+61+Math.floor(i/3)*42,width,40);
      const selected=state.group===g.id;
      rectButton(ctx,zones,'group-'+g.id,r,'',()=>filter(g.id),{variant:'tab',selected});
      const ink=selected?'#2b1b0e':'#ffe6c1';
      const cx=r.x+width/2+g.label.length*6;
      text(ctx,g.label,r.x+width/2-11,r.y+18,{align:'center',fill:ink,size:13});
      box(ctx,R(cx-9,r.y+9,20,17),selected?'rgba(123, 68, 20, 0.169)':'rgba(255, 244, 214, 0.133)',null,9);
      text(ctx,g.types.length,cx+1,r.y+18,{align:'center',fill:ink,size:11});
    });
    const grid=R(body.x+6,body.y+152,body.width-12,Math.max(0,body.height-152));
    const gap=9,w=(grid.width-2*gap)/3;
    const rows=Math.max(1,Math.round((grid.height+gap)/(w*1.43+32+gap)));
    const h=(grid.height+gap)/rows-gap;
    const data=types(),limit=Math.max(0,Math.ceil(data.length/3)*(h+gap)-gap-grid.height);
    state.scroll=Math.max(0,Math.min(limit,state.scroll));
    const scroll=dy=>slide(dy,limit);
    zones.push({id:'codex-grid',rect:grid,kind:'scroll',axis:'y',scrollOffset:()=>state.scroll,scrollMax:limit,onScroll:scroll});
    ctx.save();ctx.beginPath();ctx.rect(grid.x,grid.y,grid.width,grid.height);ctx.clip();
    data.forEach((type,i)=>{
      const x=grid.x+(i%3)*(w+gap),y=grid.y+Math.floor(i/3)*(h+gap)-state.scroll;
      if(y+h<=grid.y||y>=grid.y+grid.height)return;
      const label=engine.C[type].hint;
      const cardH=Math.min(h-32,w*1.5),cardW=Math.min(w-2,cardH*.72);
      drawCard(ctx,R(x+(w-cardW)/2,y+2,cardW,cardH),{type,image:cardImage(assets,type)});
      const brief=Array.from(label), perLine=Math.max(Math.ceil(brief.length/2),Math.floor(w/11));
      for(let j=0;j<2&&j*perLine<brief.length;j++){
        const part=brief.slice(j*perLine,(j+1)*perLine).join('');
        text(ctx,part,x+w/2,y+cardH+13+j*13,{align:'center',size:11,fill:'#fff5df',maxWidth:w});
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
