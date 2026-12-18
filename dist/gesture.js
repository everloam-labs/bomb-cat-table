/* Pointer-up play for the local table. Taps use the existing buttons. */
(function(root){
'use strict';
const MOVE=10, LIFT=16;
const distance=(x,y)=>Math.hypot(x,y);
function direction(dx,dy,canSweep){
  if(distance(dx,dy)<MOVE)return null;
  if(Math.abs(dx)>=Math.abs(dy)*1.12)return canSweep?'sweep':'scroll';
  if(-dy>=LIFT&&-dy>Math.abs(dx)*1.12)return 'drag';
  if(dy>=LIFT&&dy>Math.abs(dx)*1.12)return 'down';
  return distance(dx,dy)>=32?'ignore':null;
}
function deskSide(stage,rail){
  if(stage.right<=rail.left+6)return -1;
  if(stage.left>=rail.right-6)return 1;
  return 0;
}
function sideIntent(dx,dy,startY,stageOffset,stage){
  if(Math.abs(dx)<MOVE||dx*stageOffset<=0||Math.abs(dx)<Math.abs(dy)*1.05)return null;
  // The right-hand rail can sit level with the left-hand tabletop. Reserve
  // a sweep heading toward that tabletop until it has a deliberate rise.
  if(dy<=-10&&-dy/Math.abs(dx)>=.16){
    const y=startY+dy*stageOffset/dx;
    if(y>=stage.top-12&&y<=stage.bottom+12)return 'drag';
  }
  return dy<=8?'reserve':null;
}
function inside(x,y,r){return !!r&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom}
function bind(hand,api){
  const doc=hand.ownerDocument, win=doc.defaultView, stage=api.stage, scroll=hand.parentElement;
  let active=null,hold=0,frame=0,returning=null,cancelReturn=0,suppression=null;
  const clock=()=>win.performance.now();
  const equal=(a,b)=>a.length===b.length&&a.every((id,i)=>id===b[i]);
  const btn=ev=>ev.target?.closest?.('[data-act="pick"]');
  const current=(m,selection=true)=>!api.blocked()&&m.el.isConnected&&
    api.stamp().game===m.stamp.game&&api.stamp().serial===m.stamp.serial&&
    (!selection||equal(api.selection(),m.original));
  const stopHold=()=>{win.clearTimeout(hold);hold=0};
  function removeReturn(){
    win.clearTimeout(cancelReturn);cancelReturn=0;
    returning?.remove();returning=null;
  }
  function maskClick(m){suppression={pid:m.pid,until:clock()+480}}
  function restoreGhost(m,animate){
    if(!m.ghost)return;
    if(!animate||api.reduced()||!m.el.isConnected){m.ghost.remove();return}
    removeReturn();returning=m.ghost;
    const to=m.el.getBoundingClientRect();
    if(m.ghost.animate){
      const trans='translate3d('+to.left+'px,'+to.top+'px,0) rotate(0deg)';
      m.ghost.animate([{transform:m.transform},{transform:trans}],{duration:145,easing:'cubic-bezier(.25,.74,.34,1)',fill:'forwards'});
      cancelReturn=win.setTimeout(removeReturn,162);
    }else removeReturn();
  }
  function cleanup(m,{snap=false,hide=true}={}){
    if(active!==m)return;
    active=null;stopHold();win.cancelAnimationFrame(frame);frame=0;
    try{if(hand.hasPointerCapture?.(m.pid))hand.releasePointerCapture(m.pid)}catch(_){}
    m.el.classList.remove('miao-drag-origin');
    m.zone?.remove();stage.classList.remove('miao-drop-live');
    if(hide)restoreGhost(m,snap);
  }
  function abort(restore=true,snap=false){
    const m=active;if(!m){removeReturn();return}
    if(m.mode||m.moved)maskClick(m);
    cleanup(m,{snap});
    if(restore&&m.mode==='sweep'&&m.el.isConnected&&!api.blocked()&&!equal(api.selection(),m.original))api.select(m.original);
  }
  function setGhost(m){
    const x=m.x1-m.offsetX,y=m.y1-m.offsetY;
    const tilt=api.reduced()?0:Math.max(-5,Math.min(5,(m.x1-m.x)*.035));
    m.transform='translate3d('+x+'px,'+y+'px,0) rotate('+tilt+'deg)';
    m.ghost.style.transform=m.transform;
  }
  function paint(m){
    frame=0;if(active!==m||!m.ghost)return;
    setGhost(m);
    const hot=!!m.decision.ok&&(!m.diagonal||m.y-m.y1>=12)&&inside(m.x1,m.y1,m.zone.getBoundingClientRect());
    m.zone.dataset.state=hot?'ready':m.decision.ok?'available':'unavailable';
    m.zone.firstElementChild.textContent=hot?m.decision.release:m.decision.instruction;
  }
  function drag(m){
    m.decision=api.plan(m.id,m.original);
    m.mode='drag';
    try{hand.setPointerCapture?.(m.pid)}catch(_){}
    const r=m.el.getBoundingClientRect();
    m.offsetX=m.x-r.left;m.offsetY=m.y-r.top;
    m.ghost=m.el.cloneNode(true);
    m.ghost.removeAttribute('id');m.ghost.removeAttribute('data-act');m.ghost.removeAttribute('data-id');
    m.ghost.setAttribute('aria-hidden','true');m.ghost.tabIndex=-1;
    m.ghost.classList.add('miao-drag-ghost');
    m.ghost.style.width=(m.el.offsetWidth||r.width)+'px';
    m.ghost.style.height=(m.el.offsetHeight||r.height)+'px';
    const badge=m.ghost.querySelector('.choice'); badge?.remove();
    m.zone=doc.createElement('div');m.zone.className='miao-drop-zone';
    m.zone.setAttribute('aria-hidden','true');m.zone.append(doc.createElement('span'));
    stage.append(m.zone);stage.classList.add('miao-drop-live');
    doc.body.append(m.ghost);m.el.classList.add('miao-drag-origin');
    paint(m);
  }
  doc.addEventListener('pointerdown',ev=>{
    if(active&&ev.pointerId!==active.pid){abort(true,true);return}
    suppression=null;removeReturn();
  },true);
  hand.addEventListener('pointerdown',ev=>{
    const el=btn(ev);
    if(!el||ev.isPrimary===false||ev.button!==0||api.blocked())return;
    const id=Number(el.dataset.id),cards=api.cards(),index=cards.findIndex(c=>c.id===id);
    if(index<0||api.stillTurning(id))return;
    const left=hand.getBoundingClientRect().left,table=stage.getBoundingClientRect();
    const side=ev.pointerType==='touch'&&api.overflow()?0:deskSide(table,scroll.getBoundingClientRect());
    const m=active={pid:ev.pointerId,el,id,index,cards,x:ev.clientX,y:ev.clientY,x1:ev.clientX,y1:ev.clientY,
      stamp:api.stamp(),original:api.selection().slice(),mode:null,
      side:side===Math.sign((table.left+table.right)/2-ev.clientX)?side:0,table,
      edges:[...hand.children].map(c=>left+c.offsetLeft)};
    hold=win.setTimeout(()=>{
      if(active!==m||!current(m))return;
      cleanup(m);maskClick(m);api.preview(id);
    },430);
  });
  doc.addEventListener('pointermove',ev=>{
    const m=active;if(!m||m.pid!==ev.pointerId)return;
    if(!current(m,m.mode!=='sweep')){abort(false);return}
    m.x1=ev.clientX;m.y1=ev.clientY;
    const dx=m.x1-m.x,dy=m.y1-m.y;
    if(!m.mode){
      if(distance(dx,dy)>=MOVE){m.moved=true;stopHold()}
      const side=m.side&&api.canDrag()?sideIntent(dx,dy,m.y,(m.table.left+m.table.right)/2-m.x,m.table):null;
      m.reserved=side==='reserve';
      if(m.reserved)return;
      const intent=side||direction(dx,dy,!api.overflow()&&api.canSweep());
      if(!intent)return;
      if(intent==='drag'&&api.canDrag()){m.diagonal=side==='drag';drag(m)}
      else m.mode=intent==='drag'?'ignore':intent;
    }
    if(m.mode==='drag'){
      if(ev.cancelable)ev.preventDefault();
      if(!frame)frame=win.requestAnimationFrame(()=>paint(m));
    }else if(m.mode==='sweep'){
      if(ev.cancelable)ev.preventDefault();
      let last=0;
      for(let i=1;i<m.edges.length;i++)if(m.x1>=m.edges[i])last=i;
      const next=api.sweep(m.cards,m.index,last);
      if(!equal(next,api.selection()))api.select(next);
    }
  },{passive:false});
  doc.addEventListener('pointerup',ev=>{
    const m=active;if(!m||m.pid!==ev.pointerId)return;
    if(!m.mode){
      const sweep=m.reserved&&!api.overflow()&&api.canSweep()&&current(m)&&
        inside(ev.clientX,ev.clientY,scroll.getBoundingClientRect());
      if(m.moved)maskClick(m);
      cleanup(m);
      if(sweep){
        let last=0;
        for(let i=1;i<m.edges.length;i++)if(ev.clientX>=m.edges[i])last=i;
        api.select(api.sweep(m.cards,m.index,last));
      }
      return;
    }
    maskClick(m);
    if(m.mode!=='drag'){
      const unpick=m.mode==='down'&&m.original.includes(m.id)&&api.canDrag()&&
        current(m)&&ev.clientY-m.y>=LIFT&&inside(ev.clientX,ev.clientY,scroll.getBoundingClientRect());
      cleanup(m);if(unpick)api.select(m.original.filter(id=>id!==m.id));return;
    }
    m.x1=ev.clientX;m.y1=ev.clientY;setGhost(m);
    const over=inside(m.x1,m.y1,m.zone.getBoundingClientRect());
    if(!over||m.diagonal&&m.y-m.y1<12||!m.decision.ok||!current(m)||!api.canDrag()){
      cleanup(m,{snap:true});return;
    }
    const r=m.ghost.getBoundingClientRect(),origin={left:r.left,top:r.top,width:r.width,height:r.height,
      faceWidth:m.el.offsetWidth,faceTilt:0,inHand:true};
    cleanup(m,{hide:false});
    if(api.commit(m.decision,m.id,origin))m.ghost.remove();
    else restoreGhost(m,true);
  });
  doc.addEventListener('pointercancel',ev=>{if(active?.pid===ev.pointerId)abort(true,true)});
  hand.addEventListener('lostpointercapture',ev=>{if(active?.pid===ev.pointerId)abort(true,true)});
  // While a horizontal hand pan is in progress, don't start a mid-scroll lift.
  scroll.addEventListener('scroll',()=>{if(active&&!active.mode){active.mode='scroll';stopHold()}},{passive:true});
  win.addEventListener('blur',()=>abort(false));
  win.addEventListener('resize',()=>abort(false));
  hand.addEventListener('dragstart',ev=>ev.preventDefault());
  hand.addEventListener('contextmenu',ev=>{if(active||suppression?.until>clock())ev.preventDefault()});
  doc.addEventListener('click',ev=>{
    if((ev.detail>0||ev.pointerType)&&suppression?.until>clock()&&
       (ev.pointerId==null||ev.pointerId<=0||ev.pointerId===suppression.pid)){
      suppression=null;ev.preventDefault();ev.stopImmediatePropagation();
    }
  },true);
  doc.addEventListener('keydown',ev=>{
    if(ev.key!=='Escape'||!active)return;
    ev.preventDefault();ev.stopImmediatePropagation();abort(true,true);
  },true);
  hand.addEventListener('keydown',ev=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;
    const cards=[...hand.querySelectorAll('[data-act="pick"]')];
    if(!cards.length)return;
    ev.preventDefault();
    const i=cards.indexOf(ev.target),dest=ev.key==='Home'?0:ev.key==='End'?cards.length-1:i+(ev.key==='ArrowLeft'?-1:1);
    cards[Math.min(cards.length-1,Math.max(0,dest))].focus();
  });
  return {abort};
}
const api={bind,direction,deskSide,sideIntent,inside};
if(typeof module!=='undefined')module.exports=api;else root.MiaoGesture=api;
})(globalThis);
