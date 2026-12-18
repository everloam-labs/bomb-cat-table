/* Hand gestures: tap/sweep to choose cards, or drag upward onto the table
 * to throw & play with elastic snap-back. Native pan-x still wins when scrolling. */
(function(root){
'use strict';
const {match}=typeof module!=='undefined'?require('./engine.js'):root.NightMarket;
const selectedCards=(cards,ids)=>ids.map(id=>cards.find(c=>c.id===id)).filter(Boolean);
function toggle(cards,previous,id,oneOnly=false,forceOn=false){
  const c=cards.find(c=>c.id===id);if(!c)return previous;
  if(previous.includes(id))return forceOn?previous:previous.filter(k=>k!==id);
  if(oneOnly)return [id];
  const chosen=selectedCards(cards,previous);
  if(match([...chosen,c]))return [...previous,id];
  if(chosen.length===3&&chosen.every(k=>match([k,c])))return previous;
  return [id];
}
function sweep(cards,first,last){
  if(!cards[first]||!cards[last])return [];
  const step=first<=last?1:-1,set=[cards[first]];
  for(let i=first+step;i!==last+step&&set.length<3;i+=step){
    if(!match([...set,cards[i]])) break;
    set.push(cards[i]);
  }
  return set.map(c=>c.id);
}
// A face is a real touch target, not a sliver of an overlapping card.
// Keep the four opening faces fully visible at typical phone widths.
const GAP=7,MARGIN=8;
function cap(width){return Math.max(44,Math.floor((width-2*MARGIN-3*GAP)/4))}
function measure(width,cardWidth,n){
  const step=cardWidth+GAP,total=n?cardWidth+step*(n-1):0;
  const overflow=total+2*MARGIN>width+1;
  return {step,overflow,indexed:false,tab:cardWidth,
    extent:overflow?Math.ceil(total+2*MARGIN):width,pad:Math.max(MARGIN,(width-total)/2)};
}
function bind(hand,api){
  let move=null,holdTimer=0,suppressUntil=0;
  const time=()=>performance.now();
  const same=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
  function apply(next){
    if(!same(api.selection(),next))api.select(next);
  }
  function stopHold(){clearTimeout(holdTimer);holdTimer=0}
  function abort(restore=true){
    stopHold();
    if(move?.mode==='drag')api.drag?.cancel?.();
    else if(restore&&move?.mode&&move.target.isConnected)apply(move.original);
    move=null;
  }
  document.addEventListener('pointerdown',ev=>{
    suppressUntil=0;
    if(move&&ev.pointerId!==move.pid)abort();
  },true);
  hand.addEventListener('pointerdown',ev=>{
    const target=ev.target.closest('[data-act="pick"]');
    if(!target||!ev.isPrimary||ev.button!==0||api.blocked())return;
    abort();
    const cards=api.cards(),index=cards.findIndex(c=>c.id===Number(target.dataset.id));
    if(index<0||api.stillTurning?.(cards[index].id))return;
    const startX=hand.getBoundingClientRect().left;
    const m=move={pid:ev.pointerId,target,x:ev.clientX,y:ev.clientY,lastX:ev.clientX,vx:0,index,cards,
      original:api.selection().slice(),mode:null,canSelect:api.canSelect(),overflow:api.overflow(),
      edges:[...hand.children].map(el=>startX+el.offsetLeft)};
    holdTimer=setTimeout(()=>{
      if(move!==m||api.blocked()||!target.isConnected)return;
      abort(false);
      suppressUntil=time()+350;
      api.preview(cards[index].id);
    },430);
  });
  document.addEventListener('pointermove',ev=>{
    const m=move;
    if(!m||m.pid!==ev.pointerId)return;
    if(!m.target.isConnected||api.blocked()){abort();return}
    const x=ev.clientX-m.x,y=ev.clientY-m.y;
    m.vx=m.vx*.55+(ev.clientX-m.lastX)*.45;
    m.lastX=ev.clientX;
    if(!m.mode&&Math.hypot(x,y)<9)return;
    stopHold();
    if(!m.mode){
      if(!m.canSelect)m.mode='ignore';
      else if(Math.abs(x)>Math.abs(y)*1.12)m.mode=m.overflow||api.oneOnly()?'scroll':'sweep';
      else if(y<0&&y>=-9&&api.drag)return;
      else if(y<-9&&api.drag?.start?.(m.cards[m.index].id,m.target,ev))m.mode='drag';
      else m.mode='vertical';
    }
    if(m.mode==='scroll'||m.mode==='ignore')return;
    if(ev.cancelable)ev.preventDefault();
    if(m.mode==='drag'){
      api.drag.move(ev.clientX,ev.clientY,x,y,m.vx);
    }else if(m.mode==='sweep'){
      let last=0;
      for(let i=1;i<m.edges.length;i++)if(ev.clientX>=m.edges[i])last=i;
      apply(sweep(m.cards,m.index,last));
    }else{
      const id=m.cards[m.index].id;
      apply(y < -13?toggle(m.cards,m.original,id,api.oneOnly(),true):
        y > 13 ?m.original.filter(k=>k!==id):m.original);
    }
  },{passive:false});
  document.addEventListener('pointerup',ev=>{
    if(!move||move.pid!==ev.pointerId)return;
    const m=move;
    move=null;
    stopHold();
    if(m.mode)suppressUntil=time()+320;
    if(m.mode==='drag'){
      const x=ev.clientX-m.x,y=ev.clientY-m.y;
      api.drag.end(ev.clientX,ev.clientY,x,y);
    }
  });
  document.addEventListener('pointercancel',()=>abort());
  hand.addEventListener('contextmenu',ev=>{if(move||suppressUntil>time())ev.preventDefault()});
  document.addEventListener('click',ev=>{
    if(ev.detail!==0&&suppressUntil>time()){
      suppressUntil=0;ev.preventDefault();ev.stopImmediatePropagation();
    }
  },true);
  hand.addEventListener('keydown',ev=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;
    const buttons=[...hand.querySelectorAll('[data-act="pick"]')];
    if(!buttons.length)return;
    ev.preventDefault();
    const i=buttons.indexOf(ev.target);
    const dest=ev.key==='Home'?0:ev.key==='End'?buttons.length-1:i+(ev.key==='ArrowLeft'?-1:1);
    buttons[Math.min(buttons.length-1,Math.max(0,dest))].focus();
  });
  return {abort};
}
const api={toggle,sweep,cap,measure,bind};
if(typeof module!=='undefined')module.exports=api;else root.MiaoHand=api;
})(globalThis);
