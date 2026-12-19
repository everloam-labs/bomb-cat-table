'use strict';

// Presentation only. Objects expire independently of game rules or input.
const EFFECT = Object.freeze({
  deal: [225,'#dcbc79','fly'], draw: [240,'#eddcb0','fly'],
  play: [330,'#f1b959','fly'], defuse: [470,'#63e59e','wave'],
  out: [500,'#ff7659','shock'], nope: [390,'#ff666d','slash'],
  shuffle: [430,'#8ad9ca','spin'], catomic: [485,'#ffa05a','spin'],
  peek: [365,'#bca7ed','scan'], bottom: [340,'#8bdcf2','scan'],
  insert: [280,'#eab562','wave'], snap: [220,'#dfbd84','snap']
});
const smooth = x => x*x*(3-2*x);
const spring = x => x===1 ? 1 : 1-Math.exp(-7*x)*Math.cos(12*x);
const center = r => ({x:r.x+r.width/2,y:r.y+r.height/2});
function createVfx({reduced=false, limit=24, vibrate=()=>{}}={}) {
  let effects=[];
  function emit(name,at,opts={}) {
    if(reduced||!EFFECT[name])return false;
    const [duration,color,kind]=EFFECT[name];
    if(effects.length>=limit)effects.shift();
    effects.push({name,start:at,duration:opts.duration??duration,color,kind,...opts});
    if(name==='defuse'||name==='out')vibrate('light');
    return true;
  }
  function draw(ctx,at,paintCard){
    effects=effects.filter(e=>at<e.start+e.duration);
    for(const e of effects){
      if(at<e.start)continue;
      const t=Math.min(1,(at-e.start)/e.duration), p=e.kind==='snap'?spring(t):smooth(t);
      const from=center(e.from??e.rect), to=center(e.to??e.rect);
      const x=from.x+(to.x-from.x)*p,y=from.y+(to.y-from.y)*p;
      ctx.save();
      ctx.strokeStyle=e.color;ctx.lineWidth=2;ctx.globalAlpha=Math.max(0,1-t);
      if((e.kind==='fly'||e.kind==='snap')&&paintCard){
        const w=e.from.width+(e.to.width-e.from.width)*p,h=e.from.height+(e.to.height-e.from.height)*p;
        ctx.globalAlpha=1;
        paintCard({x:x-w/2,y:y-h/2,width:w,height:h},e.card,Math.sin(Math.PI*t)*.15,e.back);
        if(e.kind==='fly'&&t>.66)ring(ctx,to.x,to.y,8+(t-.66)*85,(1-t)*2);
      }else if(e.kind==='slash'){
        for(let off of [-7,6]) {
          ctx.beginPath();ctx.moveTo(x-16+off,y+20);ctx.lineTo(x+16+off,y-20);ctx.stroke();
        }
      }else if(e.kind==='spin'){
        ctx.beginPath();ctx.arc(x,y,14+t*38,t*7,t*7+Math.PI*1.45);ctx.stroke();
      }else if(e.kind==='scan'){
        const w=e.rect?.width??54,h=e.rect?.height??70;
        ctx.beginPath();ctx.moveTo(x-w*.48,y-h*.42+t*h*.84);ctx.lineTo(x+w*.48,y-h*.42+t*h*.84);ctx.stroke();
      }else{
        ring(ctx,x,y,8+t*(e.kind==='shock'?72:45),1-t);
        if(e.kind==='shock')ring(ctx,x,y,4+t*50,(1-t)*.65);
      }
      ctx.restore();
    }
    return effects.length>0;
  }
  return {emit,draw,clear(){effects=[]},setReduced(v){reduced=!!v;if(reduced)effects=[]},get size(){return effects.length}};
}
function ring(ctx,x,y,r,alpha){
  ctx.globalAlpha=alpha;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();
}
module.exports={createVfx};
