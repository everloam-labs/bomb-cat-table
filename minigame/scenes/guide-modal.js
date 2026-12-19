'use strict';
const engine=require('../core/engine.js');
const {drawArtTile}=require('../ui/components/card-view.js');
const {drawModal}=require('../ui/components/modal.js');
const {box,imageContain}=require('../ui/theme.js');
const {R,text,rectButton,modalZones,distributed,cardImage,measureLines}=require('./codex-modal.js');

function createGuideModal({onClose=()=>{},onCodex=()=>{}}={}) {
  const name=type=>engine.name(type);
  // Rule descriptions and square art thumbnails follow Web @24e9453 showLobbyGuide.
  const steps=[
    {title:'1. 先出牌，再摸牌结束回合',body:'轮到你可以打任意张功能牌，也可以不出；最后点牌库摸牌结束回合，或用「'+name('skip')+' / '+name('attack')+' / '+name('reverse')+'」躲过摸牌。',type:'skip'},
    {title:'2. 摸到'+name('bomb')+'，有'+name('defuse')+'就能救命',body:'每人开局自带 1 张'+name('defuse')+'。摸到'+name('bomb')+'自动耗'+name('defuse')+'化解，并偷偷决定把'+name('bomb')+'藏回牌堆哪里坑别人；没'+name('defuse')+'立刻出局。',type:'bomb'},
    {title:'3. 同名牌与五种不同牌组合',body:'两张同名随机偷对手一张；三张同名直接点名要牌（'+name('wild')+'可替普通猫）；五张不同牌可从弃牌堆捡回一张神牌。',type:engine.cats[0]}
  ];
  let scroll=0;
  function render(ctx,safe,assets,zones){
    const width=Math.min(520,safe.width*.94),contentW=width-24,textW=contentW-92,padding=12;
    const rows=steps.map(step=>{
      const title=measureLines(ctx,step.title,textW,{size:14.5,weight:'800'});
      const body=measureLines(ctx,step.body,textW,{size:13});
      return {step,title,body,height:Math.max(56,title.length*17+body.length*18+4)+2*padding};
    });
    const contentH=rows.reduce((sum,row)=>sum+row.height+10,2);
    const frame=drawModal(ctx,safe,{title:'30 秒看懂炸弹猫',onClose,width,height:contentH+110,footerHeight:54});
    modalZones(zones,frame,onClose);
    const {body,footer}=frame, limit=Math.max(0,contentH-body.height);
    scroll=Math.min(scroll,limit);
    if(limit>0)zones.push({id:'guide-scroll',rect:body,kind:'scroll',axis:'y',scrollOffset:()=>scroll,scrollMax:limit,
      onScroll:value=>{scroll=Math.max(0,Math.min(limit,Number(value)||0));}});
    ctx.save();ctx.beginPath();ctx.rect(body.x,body.y,body.width,body.height);ctx.clip();
    let top=body.y+2-scroll;
    rows.forEach(row=>{
      const r=R(body.x,top,body.width,row.height), art=R(r.x+padding,r.y+(r.height-56)/2,56,56);
      box(ctx,R(r.x,r.y+3,r.width,r.height),'#0e1c17aa',null,14);
      box(ctx,r,'#112921d9','#231917',14,2);
      const img=cardImage(assets,row.step.type);
      if(typeof drawArtTile==='function')drawArtTile(ctx,art,{image:img});
      else {box(ctx,art,'#fff4d8','#231917',10,2);imageContain(ctx,img,R(art.x+4,art.y+4,48,48));}
      const x=art.x+art.width+12;
      let y=r.y+padding+8;
      row.title.forEach(line=>{text(ctx,line,x,y,{size:14.5,weight:'800',fill:'#ffe292'});y+=17;});
      y+=3;
      row.body.forEach(line=>{text(ctx,line,x,y,{size:13,fill:'#e4f1e8'});y+=18;});
      top+=row.height+10;
    });
    ctx.restore();
    rectButton(ctx,zones,'guide-codex',distributed(footer,0,2),'浏览 '+engine.keys.length+' 张卡牌图鉴',onCodex,{variant:'cool',fontSize:13});
    rectButton(ctx,zones,'guide-done',distributed(footer,1,2),'返回主页',onClose,{variant:'ghost',fontSize:13});
    return frame;
  }
  return {steps,render};
}
module.exports={createGuideModal};
