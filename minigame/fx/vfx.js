'use strict';

const {handThrow}=require('../core/motion-plan.js');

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
const RAD=Math.PI/180;
const transform=/^translate3d\(([-.\d]+)px,([-.\d]+)px,0\) rotate\(([-.\d]+)deg\) scale\(([-.\d]+)\)/;
function cssEase(raw){
  if(raw==='steps(1,end)')return t=>t===1?1:0;
  const numbers=raw?.match(/-?(?:\d+\.?\d*|\.\d+)/g)?.map(Number);
  if(!numbers||numbers.length!==4)return t=>t;
  const [x1,y1,x2,y2]=numbers;
  const cubic=(p,p1,p2)=>3*p1*p*(1-p)**2+3*p2*p*p*(1-p)+p**3;
  return x=>{
    let a=0,b=1;
    for(let i=0;i<12;i++){const m=(a+b)/2;if(cubic(m,x1,x2)<x)a=m;else b=m}
    return cubic((a+b)/2,y1,y2);
  };
}
function bankKeyframes(e,dst){
  const key=[dst.x,dst.y,dst.width,dst.height].join(',');
  if(e.bank?.key===key)return e.bank.value;
  const a=center(e.from),b=center(dst);
  const src={left:e.from.x,top:e.from.y,width:e.from.width,height:e.from.height,
    faceWidth:e.from.width,faceTilt:(e.fromAngle??0)/RAD};
  const web=handThrow({dx:a.x-b.x,dy:a.y-b.y,source:src,rest:(e.toAngle??0)/RAD,width:dst.width,duration:e.duration});
  let value=null;
  if(web){
    const frames=web.frames.map(f=>({at:f.offset,values:f.transform.match(transform)?.slice(1).map(Number),ease:cssEase(f.easing)}));
    if(frames.every(f=>f.values))value={frames,contact:web.contactMs/e.duration,flatAt:web.target.at(-2).offset};
  }
  e.bank={key,value};return value;
}
// Canvas consumes the same authored planar translations, twist, scale and
// timing. CSS perspective/pitch/yaw remain browser-specific.
function bankFrame(e,dst,t){
  const plan=bankKeyframes(e,dst);
  if(!plan)return null;
  if(t===0)return {rect:e.from,angle:e.fromAngle??0,contact:plan.contact};
  // Accept the exact keyframe despite a sub-nanosecond clock rounding error.
  if(t>=plan.flatAt-1e-9)return {rect:dst,angle:e.toAngle??0,contact:plan.contact};
  const {frames,contact}=plan,i=frames.findIndex(f=>f.at>=t);
  const start=frames[Math.max(0,i-1)],end=frames[i]??frames.at(-1);
  const fraction=end===start?1:(t-start.at)/(end.at-start.at);
  const lift=fraction>=1?1:start.ease(fraction);
  const [x,y,angle,scale]=start.values.map((v,j)=>v+(end.values[j]-v)*lift);
  const c=center(dst),w=dst.width*scale,h=dst.height*scale;
  return {rect:{x:c.x+x-w/2,y:c.y+y-h/2,width:w,height:h},angle:angle*RAD,contact};
}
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
      const dst=e.toAt?.()??e.to??e.rect;
      const from=center(e.from??e.rect), to=center(dst);
      const lift=e.kind==='fly'?Math.sin(Math.PI*p)*(e.name==='play'?14:9):0;
      const x=from.x+(to.x-from.x)*p,y=from.y+(to.y-from.y)*p-lift;
      ctx.save();
      ctx.strokeStyle=e.color;ctx.lineWidth=2;ctx.globalAlpha=Math.max(0,1-t);
      if((e.kind==='fly'||e.kind==='snap')&&paintCard){
        ctx.globalAlpha=1;
        const grounded=e.grounded?bankFrame(e,dst,t):null;
        if(grounded)paintCard(grounded.rect,e.card,grounded.angle,e.back);
        else {
          const flip=e.name==='draw'&&t>.8?1-(t-.8)*1.6:1;
          const w=(e.from.width+(dst.width-e.from.width)*p)*flip,h=e.from.height+(dst.height-e.from.height)*p;
          const twist=e.name==='play'?.20:e.name==='deal'?.07:.15;
          const start=e.fromAngle??0,end=e.toAngle??0;
          paintCard({x:x-w/2,y:y-h/2,width:w,height:h},e.card,start+(end-start)*p+Math.sin(Math.PI*t)*twist,e.back);
        }
        const contact=grounded?.contact??.66;
        if(e.kind==='fly'&&t>contact)ring(ctx,to.x,to.y,8+(t-contact)*85,(1-t)*2);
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
