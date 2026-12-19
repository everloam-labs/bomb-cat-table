'use strict';
const engine=require('../core/engine.js');
const {drawCard}=require('../ui/components/card-view.js');
const {drawModal}=require('../ui/components/modal.js');
const {R,text,lines,rectButton,modalZones,distributed,cardImage}=require('./codex-modal.js');

function createGuideModal({onClose=()=>{},onCodex=()=>{}}={}) {
  const label=(type)=>engine.name(type);
  const steps=[
    {title:'01  先出牌，再摸牌',body:'可以先打牌，也可以直接摸牌。正常摸一张就结束当前回合。',type:'attack'},
    {title:'02  摸到'+label('bomb')+'怎么办？',body:'有「'+label('defuse')+'」就自动消耗一张，再把'+label('bomb')+'藏回牌堆。没有就出局。',type:'defuse'},
    {title:'03  凑出猫牌组合',body:'同名两张能随机拿牌，三张可以点名；五种不同牌可收回一张公开弃牌。',type:engine.cats[0]}
  ];
  function render(ctx,safe,assets,zones){
    const frame=drawModal(ctx,safe,{height:Math.min(648,safe.height-20),title:'30 秒看懂规则',onClose});
    modalZones(zones,frame,onClose);
    const {body,footer}=frame,row=body.height/3;
    steps.forEach((step,i)=>{
      const h=Math.min(126,row-16,body.width*.36),y=body.y+(i+.5)*row-h/2,w=h*.69;
      drawCard(ctx,R(body.x+4,y,w,h),{type:step.type,image:cardImage(assets,step.type),angle:i%2?.06:-.06});
      const x=body.x+w+17;
      text(ctx,step.title,x,y+14,{size:16,weight:800,fill:'#ffda94'});
      lines(ctx,step.body,x,y+43,body.x+body.width-x-4,21,5,{size:14,fill:'#fff5df'});
    });
    rectButton(ctx,zones,'guide-codex',distributed(footer,0,2),'浏览 '+engine.keys.length+' 张图鉴',onCodex,{variant:'primary'});
    rectButton(ctx,zones,'guide-done',distributed(footer,1,2),'返回主页',onClose,{variant:'secondary'});
    return frame;
  }
  return {steps,render};
}
module.exports={createGuideModal};
