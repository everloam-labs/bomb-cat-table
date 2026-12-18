/* 喵局 | A flight lives in its own fixed layer, never in the scrolling hand
 * or a reaction prompt. State commits synchronously; the presentation layer
 * is disposable and never owns a game action. */
(function(root){
'use strict';
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const ms=(rate,a,b,c)=>rate===4?c:rate===2?b:a;
function plan({mode='play',speed=1,count=1,beat=550,reduced=false}={}){
  if(reduced||!count)return {duration:0,gap:0,end:0,times:[]};
  const deal=mode==='deal',special=mode==='out'||mode==='defuse'||mode==='nope';
  let duration=deal?ms(speed,277,225,172):special?ms(speed,278,208,150):ms(speed,299,193,122);
  let gap=count===1?0:deal?ms(speed,29,21,14):mode==='defuse'?ms(speed,157,86,58):ms(speed,52,26,15);
  // Even 4× / spectating gets a complete final flight and one frame to land.
  const room=Math.max(88,Math.floor(beat)-22);
  if(!deal&&duration+gap*(count-1)>room){
    gap=Math.min(gap,Math.floor((room-94)/Math.max(1,count-1)));
    gap=Math.max(0,gap);
    duration=Math.min(duration,room-gap*(count-1));
  }
  const times=Array.from({length:count},(_,i)=>({duration,delay:i*gap}));
  return {duration,gap,end:duration+gap*(count-1),times};
}
const usable=r=>r&&[r.left,r.top,r.width,r.height].every(Number.isFinite)&&r.width>2&&r.height>2;
const round=x=>Math.round(x*100)/100;
function throwPose(x,y,roll,scale,pitch=0,yaw=0){
  const base='translate3d('+round(x)+'px,'+round(y)+'px,0) rotate('+round(roll)+'deg) scale('+round(scale)+')';
  return pitch||yaw?base+' perspective(540px) rotateX('+round(pitch)+'deg) rotateY('+round(yaw)+'deg)':base;
}
function handThrow({dx,dy,source,rest,width,duration}){
  if(![dx,dy,rest,width,duration].every(Number.isFinite)||!usable(source)||width<3||duration<88)return null;
  const distance=Math.hypot(dx,dy);
  if(distance<10)return null;
  const ux=-dx/distance,uy=-dy/distance,swift=duration<185;
  const spin=dx>4?-1:1;
  const startScale=clamp((source.faceWidth||source.width)/width,.19,1.65),startTilt=source.faceTilt||0;
  const windup=swift?0:Math.min(8,distance*.048);
  const spring=swift?0:.13,release=swift?.035:spring;
  const contact=swift?.77:.79,meet=swift?.92:.94;
  const slide=Math.min(3.8,distance*.025),lift=Math.min(18,distance*.12);
  const flat=throwPose(0,0,rest,1);
  const frames=[
    {transform:throwPose(dx,dy,startTilt,startScale),opacity:1,offset:0,easing:swift?'cubic-bezier(.40,.10,.60,.80)':'cubic-bezier(.20,.50,.38,1)'},
    ...(swift?[]:[{transform:throwPose(dx-windup*ux,dy-windup*uy-1,startTilt-spin*3,startScale,-5,spin*3),opacity:1,offset:spring,easing:'cubic-bezier(.44,.08,.55,.91)'}]),
    {transform:throwPose(dx*.51-uy*lift*.35,dy*.51+ux*lift*.35-lift,startTilt+spin*14,startScale*.51+.51,-18,spin*12),opacity:1,offset:swift?.39:.43,easing:'cubic-bezier(.18,.29,.67,1)'},
    {transform:throwPose(dx*.14-uy*lift*.22,dy*.14+ux*lift*.22-lift*.35,rest+spin*7,startScale*.15+.85,-11,spin*6),opacity:1,offset:.65,easing:'cubic-bezier(.56,.24,.84,1)'},
    {transform:throwPose(-ux*slide,-uy*slide,rest+spin*1.4,1,-2,0),opacity:1,offset:contact,easing:'cubic-bezier(.12,.60,.37,1)'},
    {transform:flat,opacity:1,offset:meet,easing:'steps(1,end)'},
    {transform:flat,opacity:0,offset:1}
  ];
  // The real destination is visually hidden, never a translucent second card.
  // It takes over at the exact endpoint of a static, matched final frame.
  const target=[{opacity:0,offset:0,easing:'steps(1,end)'},{opacity:0,offset:meet,easing:'steps(1,end)'},{opacity:1,offset:1}];
  const shadow=[
    {offset:0,opacity:0,transform:'translate(0px,2px) scale(.98)'},
    {offset:swift?.39:.43,opacity:.58,transform:'translate(4px,12px) scale(1.1)'},
    {offset:contact,opacity:.39,transform:'translate(1px,2px) scale(1)'},
    {offset:meet,opacity:.18,transform:'translate(0px,1px) scale(1)'},
    {offset:1,opacity:0,transform:'translate(0px,1px) scale(1)'}
  ];
  return {frames,target,shadow,releaseMs:release*duration,contactMs:contact*duration};
}
const doodles={
  nope:'<path fill="#ff4857" stroke="#fff6d2" stroke-width="5" d="M10 20L17 18 16 10 26 17 57 43 99 6 97 13 110 11 107 24 76 51 107 87 96 83 96 95 57 64 18 96 20 88 6 90 13 75 40 52Z"/><path d="M20 19L98 86 M16 81L100 15" fill="none" stroke="#aa1e48" stroke-width="3"/>',
  out:'<path fill="#ff4b2c" stroke="#23172c" stroke-width="4" d="M3 53L29 43 7 19 40 27 40 1 57 24 75 4 77 27 115 12 94 42 118 56 91 62 111 92 77 76 65 99 52 77 19 93 31 67Z"/><path fill="#ffe074" d="M23 50L47 43 40 24 57 36 70 26 67 41 101 33 80 54 89 70 68 65 63 84 56 65 34 74 45 57Z"/>',
  defuse:'<path fill="#8becde" stroke="#fff6d2" stroke-width="4" d="M40 71C35 55 49 41 59 22 64 39 79 57 74 72 68 87 47 85 40 71Z"/><path d="M11 50Q24 37 36 41 M80 40Q99 35 108 49 M20 73L32 66 M85 66L99 75 M49 67Q47 60 53 53" stroke="#c9fbec" fill="none" stroke-width="5"/>',
  attack:'<path fill="#ffbd3c" stroke="#38213d" stroke-width="4" d="M47 6L20 61 46 54 35 98 80 38 55 44 74 3Z M86 17L69 54 82 51 72 85 109 39 93 43 106 15Z"/>'
};
const stampPaths={
  nope:'M6 14L35 16 30 4 76 19 100 6 91 27 116 47 106 59 117 79 84 76 89 91 43 77 10 94 20 68 4 56 13 37Z',
  out:'M8 15L36 24 46 3 64 19 94 7 92 25 118 35 103 55 119 69 81 77 76 94 58 78 28 92 24 74 5 75 14 55 2 39 22 32Z',
  defuse:'M5 19Q20 10 39 16Q53 5 74 16Q94 13 111 21L105 31Q124 42 110 57Q118 78 95 77Q82 93 62 82Q44 93 25 78Q5 84 8 65Q-2 52 10 37Z',
  attack:'M4 24L30 27 46 10 64 18 114 8 103 41 118 45 98 54 111 78 79 75 56 88 38 80 4 94 12 67 1 66 17 52Z'
};
function create({host,layer,reduced,card,back,now=()=>performance.now()}){
  const live=new Set();
  const ready=()=>!reduced.matches&&!!layer&&typeof layer.appendChild==='function'&&typeof host.createElement==='function';
  let hold=0;
  function clear(tag){
    for(const rec of [...live]){
      if(tag&&rec.tag!==tag)continue;
      rec.stop();
    }
    if(!tag){hold=0;layer?.replaceChildren?.()}
  }
  // Presentation timers share the flights' lifetime, never the game clock.
  function atContact(ms,fn){
    if(!ms){fn();return}
    const rec={tag:'contact',stop(){clearTimeout(timer);live.delete(rec)}};
    const timer=setTimeout(()=>{live.delete(rec);if(ready())fn()},ms);
    live.add(rec);
  }
  function animate(node,keys,timing,{own=false,tag='event',onFinish=null}={}){
    function remove(){if(own)node.remove?.()}
    if(!ready()||typeof node?.animate!=='function'){remove();return null}
    let player;
    try{player=node.animate(keys,{fill:'backwards',easing:'linear',...timing})}catch{remove();return null}
    let ended=false,timeout=0;
    const finish=()=>{
      if(ended)return;
      ended=true;live.delete(rec);clearTimeout(timeout);
      remove();onFinish?.();
    };
    const rec={tag,stop(){try{player?.cancel?.()}finally{finish()}}};
    live.add(rec);
    if(player?.finished?.then)player.finished.then(finish,finish);
    // WebViews may not return a finished Promise, and hidden tabs may suspend.
    timeout=setTimeout(finish,timing.duration+(timing.delay||0)+80);
    return player;
  }
  function piece(cls,html,x,y,w,h){
    const el=host.createElement('div');el.className='traveller '+cls;
    Object.assign(el.style,{left:(x-w/2)+'px',top:(y-h/2)+'px',width:w+'px',height:h+'px'});
    el.innerHTML=html;el.setAttribute?.('aria-hidden','true');layer.appendChild(el);return el;
  }
  const cx=r=>r.left+r.width/2,cy=r=>r.top+r.height/2;
  const at=(x,y,a,s)=>'translate3d('+x+'px,'+y+'px,0) rotate('+a+'deg) scale('+s+')';
  function flight({source,dest,target,type,angle=0,index=0,kind='play',tag='event',fromHand=false},timing,bankPlay=false){
    if(!ready()||!source||!dest||!dest.width||!source.width||!timing?.duration)return;
    const x=cx(dest),y=cy(dest),dx=cx(source)-x,dy=cy(source)-y;
    const isDeal=kind==='deal',show=!!type,backCard=!show;
    const w=target?.offsetWidth||Math.min(dest.width*.83,dest.height*.75),h=target?.offsetHeight||w*1.455;
    const rest=Number.parseFloat(target?.style?.getPropertyValue?.('--tilt'));
    const seated=Number.isFinite(rest)?rest:angle||0;
    const grounded=fromHand&&bankPlay&&show&&kind==='play'&&target?
      handThrow({dx,dy,source,rest:seated,width:w,duration:timing.duration}):null;
    const node=piece(grounded?'face-flight table-throw':show?'face-flight':'back-flight',
      (show?card(type):back)+(grounded?'<span class="throw-shadow"></span>':''),x,y,w,h);
    if(grounded){
      // Isolate failures to this card; one bad destination must not cancel
      // a sibling's flight, or leave a travelling duplicate over a real face.
      const throwTag=Symbol('hand-throw');
      const movement=animate(node,grounded.frames,timing,{own:true,tag:throwTag});
      if(!movement)return;
      if(!animate(target,grounded.target,timing,{tag:throwTag})){clear(throwTag);return}
      // At contact the clone is still opaque. Press its face with the pile
      // until the real card takes over, without moving the flight path.
      node.style.setProperty?.('--contact-ms',(grounded.contactMs+timing.delay)+'ms');
      const shadow=node.querySelector?.('.throw-shadow');
      if(shadow)animate(shadow,grounded.shadow,timing,{tag:throwTag});
      return {releaseMs:grounded.releaseMs+(timing.delay||0),contactMs:grounded.contactMs+(timing.delay||0)};
    }
    const lean=angle||0,arc=Math.min(54,Math.hypot(dx,dy)*.22),sign=dx>0?1:-1;
    const start=kind==='stolen'?source.width/w:clamp(source.width/w,.32,isDeal?.81:1.24);
    const mid=isDeal?.81:backCard?1.04:1.12;
    const first=at(dx,dy,lean-sign*16,start);
    const apex=at(dx*.32+sign*arc*.14,dy*.32-arc,lean+sign*6,mid);
    const landing=at(0,0,lean,1);
    // Tactile ending only for ordinary face-up table plays with enough time.
    // Keep the exact same budget, no new input hold, by banking into earlier
    // contact instead of introducing a second hop after contact.
    const material=bankPlay&&show&&kind==='play'&&!!target&&timing.duration>=145;
    const flat=at(0,0,seated,1);
    const bank=at(dx*.15+sign*2,dy*.16-arc*.40,seated+sign*8,1.025);
    const contact=material?.84:.91;
    const frames=material?[
      {transform:first,opacity:.86,offset:0,easing:'cubic-bezier(.24,.25,.49,1)'},
      {transform:bank,opacity:1,offset:.69,easing:'cubic-bezier(.55,.18,.80,1)'},
      {transform:flat+' scaleY(.986)',opacity:1,offset:contact,easing:'ease-out'},
      {transform:flat,opacity:.34,offset:.94},
      {transform:flat,opacity:0,offset:1}
    ]:[
      {transform:first,opacity:.86,offset:0,easing:'cubic-bezier(.25,.45,.6,1)'},
      {transform:apex,opacity:1,offset:.48,easing:'cubic-bezier(.35,.05,.7,1)'},
      {transform:landing,opacity:backCard?.58:1,offset:contact},
      {transform:landing,opacity:0,offset:1}
    ];
    if(!animate(node,frames,timing,{own:true,tag}))return;
    if(target){
      // Never blank the hand on entry. A real public play arrives face-up.
      const faint=isDeal?.67:kind==='draw'?.34:.06;
      const revealAt=material?.81:.66;
      animate(target,[{opacity:faint,offset:0},{opacity:faint,offset:revealAt},{opacity:1,offset:.94},{opacity:1}],timing,{tag});
    }
    return {contactMs:timing.delay+timing.duration*contact};
  }
  function dealOne(source,dest,duration){
    if(!ready()||!usable(source)||!usable(dest)||!duration)return false;
    flight({source,dest,kind:'deal',tag:'opening'},{duration,delay:0});
    return true;
  }
  function fly(items,params){
    if(!ready())return 0;
    const t=plan({...params,count:items.length,reduced:reduced.matches});
    let firstThrow,landing;
    for(let i=0;i<items.length;i++){
      const thrown=flight(items[i],t.times[i],params.mode==='play');
      if(thrown?.releaseMs!=null&&!firstThrow)firstThrow=thrown;
      if(thrown)landing=thrown;
    }
    if(firstThrow)params.onThrow?.(firstThrow);
    else if(landing)params.onLand?.(landing);
    if(params.mode!=='deal')hold=Math.max(hold,now()+t.end+18);
    return t.end;
  }
  function closeGap(el,dx){
    if(Math.abs(dx)<1)return;
    animate(el,[{translate:round(dx)+'px 0'},{translate:'0px 0'}],
      {duration:180,delay:48,easing:'cubic-bezier(.2,.68,.32,1)'},{tag:'hand-gap'});
  }
  function bottomOrigin(stock){
    if(!usable(stock))return stock;
    return {left:stock.left+stock.width*.1,top:stock.top+stock.height*.24,width:stock.width*.8,height:stock.height*.9};
  }
  function bottomCue(stock,speed){
    if(!ready()||!usable(stock))return;
    const mark=piece('bottom-pull','<b>牌底</b>',cx(stock),stock.top+stock.height-5,42,20);
    const duration=ms(speed,235,155,108);
    animate(mark,[
      {transform:'translateY(0px) scale(.9)',opacity:.86},
      {transform:'translateY(6px) scale(1)',opacity:1,offset:.38},
      {transform:'translateY(9px) scale(.92)',opacity:0}
    ],{duration},{own:true,tag:'cue'});
  }
  // This object travels face down. The real hand card reveals in its own
  // slot so the current fan/scroll layout is preserved, including landscape.
  function receive({source,dest,target,fromBottom=false,stock=null,onReveal=null},params){
    if(!ready()||!usable(source)||!usable(dest)||typeof target?.animate!=='function')return 0;
    const timing=plan({...params,count:1,reduced:reduced.matches}).times[0];
    if(!timing?.duration)return 0;
    if(fromBottom)source=bottomOrigin(source);
    const tag='draw-reveal',w=target.offsetWidth||dest.width,h=target.offsetHeight||dest.height;
    const x=cx(dest),y=cy(dest),dx=cx(source)-x,dy=cy(source)-y;
    const sign=dx>0?1:-1,arc=Math.min(38,Math.hypot(dx,dy)*.17);
    const start=clamp(source.width/w,.35,1.12);
    const node=piece('back-flight draw-receive',back,x,y,w,h);
    const movement=animate(node,[
      {transform:at(dx,dy,-sign*9,start),opacity:1,offset:0},
      {transform:at(dx*.78,dy*.8-arc*.52,-sign*12,start*.96),opacity:1,offset:.19,easing:'cubic-bezier(.24,.6,.27,1)'},
      {transform:at(0,0,0,1),opacity:1,offset:.71},
      {transform:at(0,0,0,1)+' scaleX(.075)',opacity:1,offset:.84},
      {transform:at(0,0,0,1)+' scaleX(.075)',opacity:0,offset:.86},
      {transform:at(0,0,0,1)+' scaleX(.075)',opacity:0,offset:1}
    ],timing,{own:true,tag});
    if(!movement)return 0;
    // Keep the matte hand slot full-size and opaque. Scaling/fading the
    // slot itself exposes a strip of the preceding card in a fanned hand.
    const visual=animate(target,[
      {filter:'brightness(1)',offset:0},
      {filter:'brightness(1)',offset:.71},
      {filter:'brightness(1.25)',offset:.87,easing:'ease-out'},
      {filter:'brightness(1)',offset:1}
    ],timing,{tag,onFinish:onReveal});
    if(!visual){clear(tag);return 0}
    if(fromBottom)bottomCue(stock||source,params.speed);
    // Same duration and engine idle window as the previous one-card flight.
    hold=Math.max(hold,now()+timing.duration+18);
    return timing.duration;
  }
  function flourish({mode,speed,beat,title,pile,topOfMessage,bottomOfLabel}){
    if(!ready()||!doodles[mode]||!pile?.width)return;
    const duration=clamp(Math.round(beat*.84),155,ms(speed,380,310,220));
    const start=Math.min(Math.round(beat*.22),ms(speed,166,85,44));
    const x=cx(pile),y=cy(pile),w=pile.width;
    const svg=(inside,cls='')=>'<svg xmlns="http://www.w3.org/2000/svg" class="'+cls+'" viewBox="0 0 120 100" preserveAspectRatio="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+inside+'</svg>';
    if(mode==='defuse'){
      const side=clamp(w*.42,24,45);
      const wet=piece('gesture-stamp quench-mark',svg(doodles.defuse),
        pile.left-side*.64,pile.top+pile.height*.47,side,side*.9);
      const lead=ms(speed,278,208,150);
      const time=ms(speed,182,146,108);
      animate(wet,[
        {transform:'scale(.6) translateY(-4px)',opacity:0},
        {transform:'scale(1.13)',opacity:1,offset:.29},
        {transform:'scale(.94) translateY(5px)',opacity:.92,offset:.58},
        {transform:'scale(.83) translateY(10px)',opacity:0}
      ],{duration:time,delay:Math.max(0,Math.min(lead-52,beat-time-20))},{own:true,tag:'cue'});
      return;
    }
    const symbol=piece('gesture-stamp '+mode,svg(doodles[mode]),x,y,w*1.47,w*1.28);
    animate(symbol,[
      {transform:'scale(.4) rotate(-13deg)',opacity:0},
      {transform:'scale(1.12) rotate(4deg)',opacity:1,offset:.24},
      {transform:'scale(.94) rotate(-3deg)',opacity:.62,offset:.48},
      {transform:'scale(1.3) rotate(-6deg)',opacity:0}
    ],{duration:Math.round(duration*.72),delay:start},{own:true,tag:'cue'});
    const accents={out:['#ff613b','#ffdb4a'],attack:['#ffa93f','#fff2a4'],defuse:['#6df8c3','#fffacf'],nope:['#ff4265','#fff1cf']};
    const colors=accents[mode],n=mode==='out'?10:6;
    for(let i=0;i<n;i++){
      const a=(i+.5)*Math.PI*2/n,r=w*(.69+.26*(i%2));
      const dx=Math.cos(a)*r,dy=Math.sin(a)*r;
      const shell=piece('ink-fleck','',x,y,i%2?6:9,i%2?18:13);
      shell.style.background=colors[i%2];
      animate(shell,[
        {transform:at(dx*.29,dy*.29,0,.2),opacity:0},
        {transform:at(dx*.77,dy*.77,90+a*57,1.05),opacity:1,offset:.4},
        {transform:at(dx*1.13,dy*1.1+8,140+a*57,.44),opacity:0}
      ],{duration:Math.round(duration*.8),delay:start},{own:true,tag:'cue'});
    }
    if(title&&topOfMessage-bottomOfLabel>=31){
      const band=(topOfMessage+bottomOfLabel)/2;
      const wide=clamp(title.length*19+44,110,212),high=clamp(topOfMessage-bottomOfLabel,33,52);
      const blob=svg('<path d="'+stampPaths[mode]+'" stroke="#251b2d" stroke-width="3.5" fill="'+colors[0]+'"/>','splash-shape');
      const ribbon=piece('fx-word '+mode,blob+'<b>'+title+'</b>',x-w*.57,band,wide,high);
      animate(ribbon,[
        {transform:'translate(0,6px) rotate(7deg) scale(.5)',opacity:0},
        {transform:'translate(0,0) rotate(-5deg) scale(1.05)',opacity:1,offset:.23},
        {transform:'translate(0,0) rotate(-4deg) scale(1)',opacity:1,offset:.8},
        {transform:'translate(0,-6px) rotate(-2deg) scale(.96)',opacity:0}
      ],{duration,delay:Math.min(start,Math.max(0,beat-duration-16))},{own:true,tag:'cue'});
    }
  }
  // Drop-in replacement for motion.js create().mix; uses existing piece/animate/clear.
  function mix(stock,box,speed,beat=Infinity){
    if(!ready()||!usable(box))return 0;
    const budget=Math.floor(beat)-24;
    if(budget<136)return 0;
    const duration=Math.min(ms(speed,825,475,238),budget);
    clear('shuffle-deck');
    const x=cx(box),y=cy(box),w=box.width,h=box.height;
    const spread=Math.min(w*.46,37);
    const move=(u,v,a,s)=>at(u,v,a,s);
    // One illustrated top card per packet; extra edge rules are paper thickness,
    // not extra flying cards. Unseen deck art never enters this effect.
    for(const side of [-1,1]){
      const el=piece('back-flight shuffle-packet shuffle-packet-'+(side<0?'left':'right'),back,x,y,w,h);
      const left=side<0;
      const frames=[
        {transform:move(0,0,0,.985),opacity:.98,offset:0,easing:'ease-out'},
        {transform:move(side*spread,-h*.12,side*10,.985),opacity:1,offset:.27,easing:'cubic-bezier(.4,0,.3,1)'},
        {transform:move(side*spread*.76,-h*.1,side*7,.985),opacity:1,offset:.43},
        // Offset in time: inner edges trade lead while nesting into the center.
        {transform:move(side*spread*.27,left?-h*.055:-h*.1,side*3,.99),opacity:1,offset:left?.58:.63},
        {transform:move(side*spread*.17,left?-h*.085:-h*.044,side*2,.99),opacity:1,offset:left?.68:.72},
        {transform:move(0,-h*.013,0,1.018),opacity:1,offset:.84,easing:'ease-out'},
        {transform:move(0,0,0,1),opacity:1,offset:.94},
        {transform:move(0,0,0,1),opacity:0,offset:1}
      ];
      if(!animate(el,frames,{duration},{own:true,tag:'shuffle-deck'})){
        clear('shuffle-deck');return 0;
      }
    }
    return duration;
  }
  const skip=()=>{if(reduced.matches)clear()};
  reduced.addEventListener?.('change',skip);
  return {fly,atContact,closeGap,dealOne,receive,bottomOrigin,bottomCue,flourish,mix,clear,delay:()=>Math.max(0,Math.ceil(hold-now()))};
}
const api={plan,create,handThrow};
if(typeof module!=='undefined')module.exports=api;else root.MiaoMotion=api;
})(globalThis);

