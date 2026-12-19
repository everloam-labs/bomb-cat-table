'use strict';
const engine = require('../core/engine.js');
const meta = require('../core/card-meta.js');
const {drawCard} = require('../ui/components/card-view.js');
const {drawButton} = require('../ui/components/button.js');
const {drawModal} = require('../ui/components/modal.js');
const {box} = require('../ui/theme.js');

const R = (x,y,width,height) => ({x,y,width,height});
function text(ctx,value,x,y,{size=12,align='left',fill='#f7e4b3',weight='600'}={}) {
  ctx.save();
  ctx.font=weight+' '+size+'px sans-serif';
  ctx.textAlign=align; ctx.textBaseline='middle'; ctx.fillStyle=fill; ctx.fillText(value,x,y);
  ctx.restore();
}
function measureLines(ctx,value,width,{size=12,weight='600'}={}) {
  let line='', result=[];
  ctx.save();ctx.font=weight+' '+size+'px sans-serif';
  for(const c of Array.from(value)){
    const next=line+c;
    if(c==='\n'){result.push(line);line='';}
    else if(line&&ctx.measureText(next).width>width){result.push(line);line=c;}
    else line=next;
  }
  if(line)result.push(line);ctx.restore();return result;
}
function lines(ctx,value,x,y,width,interval=16,max=5,style={}) {
  let result=measureLines(ctx,value,width,style);
  if(result.length>max){result=result.slice(0,max);result[max-1]=result[max-1].slice(0,-1)+'…';}
  result.forEach((line,i)=>text(ctx,line,x,y+i*interval,style));
  return result.length;
}
function badge(ctx,label,x,y,{tone='gold',limit=Infinity}={}){
  ctx.save();ctx.font='850 11.5px sans-serif';const width=Math.min(limit,ctx.measureText(label).width+18);ctx.restore();
  box(ctx,R(x,y,width,22),tone==='gold'?'#ffd879':'#122b23',tone==='gold'?'#231917':'#7fb8a166',11,1.5);
  ctx.save();ctx.beginPath();ctx.rect(x+3,y,width-6,22);ctx.clip();
  text(ctx,label,x+width/2,y+11,{align:'center',size:11.5,weight:'800',fill:tone==='gold'?'#2c1808':'#c9f0db'});ctx.restore();
  return width;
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
  const state={group:'all',detail:null,scroll:0,detailScroll:0};
  const group=()=>meta.CODEX_GROUPS.find(g=>g.id===state.group)||meta.CODEX_GROUPS[0];
  const types=()=>group().types;
  function filter(id){if(!meta.CODEX_GROUPS.some(g=>g.id===id))return false;
    state.group=id;state.detail=null;state.scroll=0;invalidate();return true;}
  function open(type){if(!types().includes(type))return false;state.detail=type;state.detailScroll=0;invalidate();return true;}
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
      count:meta.deckCountSummary(type,engine),quip:meta.QUIPS[type],note:card.note,hint:card.hint
    }:null};
  }
  function render(ctx,safe,assets,zones) {
    const detail=state.detail;
    const frame=drawModal(ctx,safe,{title:detail?engine.name(detail):'卡牌图鉴 · 全 '+engine.keys.length+' 张手绘',
      onClose,width:Math.round(safe.width*(detail ? .92 : .94)),height:Math.round(safe.height*.90),footerHeight:53});
    modalZones(zones,frame,onClose);
    const body=frame.body, footer=frame.footer;
    if(detail){
      const card=view().detail, w=Math.min(186,Math.max(118,body.height*.30)),h=w*224/154;
      const noteLines=measureLines(ctx,card.note,body.width,{size:13});
      const extra=card.type==='bomb'?'牌顶、牌底都有可能遇到。':card.type==='defuse'?'保留至少一张更安全。同名牌也能用来组对子。':
        card.kind==='cat'||card.type==='wild'?'单只猫不能直接打出：两张同名随机抢牌，三张同名点名索取。':
          '同名的两张或三张还能打组合，不再执行原有效果。';
      const extras=measureLines(ctx,extra,body.width,{size:12}),flavor=card.quip?'“'+card.quip+'”':'';
      const flavorLines=measureLines(ctx,flavor,body.width,{size:14.5});
      const contentH=h+45+24+flavorLines.length*18+noteLines.length*18+extras.length*17+22;
      const limit=Math.max(0,contentH-body.height);
      state.detailScroll=Math.max(0,Math.min(limit,state.detailScroll));
      if(limit>0)zones.push({id:'codex-detail-scroll',rect:body,kind:'scroll',axis:'y',scrollOffset:()=>state.detailScroll,
        scrollMax:limit,onScroll:value=>{state.detailScroll=Math.max(0,Math.min(limit,Number(value)||0));invalidate();}});
      ctx.save();ctx.beginPath();ctx.rect(body.x,body.y,body.width,body.height);ctx.clip();
      const y0=body.y+10-state.detailScroll;
      drawCard(ctx,R(body.x+(body.width-w)/2,y0,w,h),{type:card.type,image:cardImage(assets,card.type),icon:assets?.imageFor('cardIcons',card.type)});
      let y=y0+h+15;
      const tagW=badge(ctx,card.group,body.x,y);
      badge(ctx,card.count,body.x+tagW+6,y,{tone:'mint',limit:body.width-tagW-6});
      y+=36;
      text(ctx,card.hint,body.x,y,{size:16,weight:'900',fill:'#fff4d6'});
      y+=21;
      flavorLines.forEach(line=>{text(ctx,line,body.x,y,{size:14.5,fill:'#ffe292',weight:'700'});y+=18;});
      if(flavorLines.length)y+=5;
      noteLines.forEach(line=>{text(ctx,line,body.x,y,{size:13,fill:'#e4f1e8'});y+=18;});
      y+=4;
      extras.forEach(line=>{text(ctx,line,body.x,y,{size:12,fill:'#b8cfbf'});y+=17;});
      ctx.restore();
      [['prev','‹ 上一张',()=>turn(-1)],['all','全部图鉴',overview],['next','下一张 ›',()=>turn(1)]].forEach(
        ([id,label,tap],i)=>rectButton(ctx,zones,id,distributed(footer,i,3,7),label,tap,{variant:i===1?'cool':'ghost',fontSize:13.5}));
      return frame;
    }
    const tabs=meta.CODEX_GROUPS;
    const intro='全部手绘原画直接开放浏览，点任意一张放大查看牌面、台词与用法。';
    const introLines=lines(ctx,intro,body.x,body.y+12,body.width,17,3,{size:13,fill:'#d5e8de'});
    let left=body.x,top=body.y+introLines*17+8;
    for(const g of tabs){
      const label=g.label+' '+g.types.length;
      ctx.save();ctx.font='850 12.5px sans-serif';
      const w=Math.min(body.width,Math.max(44,Math.ceil(ctx.measureText(label).width)+23));ctx.restore();
      if(left+w>body.x+body.width+.1&&left>body.x){left=body.x;top+=49;}
      rectButton(ctx,zones,'group-'+g.id,R(left,top,w,44),label,()=>filter(g.id),{variant:'tab',selected:state.group===g.id,fontSize:12.5});left+=w+6;
    }
    const grid=R(body.x,top+51,body.width,Math.max(0,body.y+body.height-top-51));
    const gapX=9,gapY=13,w=(grid.width-2*gapX)/3,cardH=w*224/154,captionH=29,h=cardH+captionH;
    const data=types(),limit=Math.max(0,Math.ceil(data.length/3)*(h+gapY)-gapY-grid.height);
    state.scroll=Math.max(0,Math.min(limit,state.scroll));
    const scroll=value=>slide(value,limit);
    zones.push({id:'codex-grid',rect:grid,kind:'scroll',axis:'y',scrollOffset:()=>state.scroll,scrollMax:limit,onScroll:scroll});
    ctx.save();ctx.beginPath();ctx.rect(grid.x,grid.y,grid.width,grid.height);ctx.clip();
    data.forEach((type,i)=>{
      const x=grid.x+(i%3)*(w+gapX),y=grid.y+Math.floor(i/3)*(h+gapY)-state.scroll;
      if(y+h<=grid.y||y>=grid.y+grid.height)return;
      drawCard(ctx,R(x,y+2,w,cardH),{type,image:cardImage(assets,type),icon:assets?.imageFor('cardIcons',type)});
      const labels=measureLines(ctx,engine.C[type].hint,w-2,{size:11});if(labels.length>2){labels.length=2;labels[1]=labels[1].slice(0,-1)+'…';}
      labels.forEach((label,index)=>text(ctx,label,x+w/2,y+cardH+11+index*13,{align:'center',size:11,fill:'#dbeee4'}));
      const top=Math.max(grid.y,y),bottom=Math.min(grid.y+grid.height,y+h);
      zones.push({id:'codex-card-'+type,rect:R(x,top,w,bottom-top),kind:'scroll',axis:'y',scrollOffset:()=>state.scroll,scrollMax:limit,onScroll:scroll,onTap:()=>open(type)});
    });
    ctx.restore();
    if(limit>0){const track=grid.height, thumb=Math.max(14,track*track/(track+limit));
      ctx.save();ctx.fillStyle='#d2954c';ctx.fillRect(grid.x+grid.width-2,grid.y+(track-thumb)*state.scroll/limit,2,thumb);ctx.restore();}
    rectButton(ctx,zones,'codex-done',footer,'返回',onClose,{variant:'cool'});
    return frame;
  }
  return {render,view,filter,open,turn,overview,inputScope:()=>state.group+':'+(state.detail||'grid')};
}

module.exports={createCodexModal,R,text,lines,rectButton,modalZones,distributed,cardImage,measureLines};
