const test=require('node:test');
const assert=require('node:assert/strict');
const {desk}=require('./player-helper.cjs');
const {C}=require('../dist/engine.js');
const {create}=require('../dist/session.js');
const {direction,deskSide,sideIntent,inside}=require('../dist/gesture.js');

function findOpening(condition){
  for(let seed=0;seed<5000;seed++){
    const g=create(4,seed);
    if(condition(g.s.p[0].h.map(c=>c.type)))return g.snapshot();
  }
  throw Error('No valid test opening');
}
const OPEN=(type)=>findOpening(h=>h.includes(type));
const board=(v)=>({session:v.session,turn:v.turn,phase:v.phase,actorSeat:v.actorSeat,hand:v.hand,selected:v.selected,
  dialog:v.dialog,remaining:v.remaining,message:v.message,recent:v.recent,lastPlay:v.lastPlay});
function card(h,type){
  const idx=h.read().hand.findIndex(c=>c.name===C[type].name);
  assert.ok(idx>=0,'missing '+type);
  return h.dom.nodes.get('hand').children[idx];
}
const X=188,Y=311;
function begin(h,el,pid=71,pointerType='mouse'){
  const r=el.getBoundingClientRect(),x=r.left+30,y=r.top+22;
  const props={button:0,pointerId:pid,pointerType,isPrimary:true,clientX:x,clientY:y};
  h.dom.emit('doc/pointerdown',{target:el,...props});h.dom.emit('hand/pointerdown',{target:el,...props});
  return {el,h,pid,x,y};
}
const move=(m,x,y)=>m.h.dom.emit('doc/pointermove',{pointerId:m.pid,clientX:x,clientY:y,cancelable:true});
const up=(m,x,y)=>m.h.dom.emit('doc/pointerup',{pointerId:m.pid,clientX:x,clientY:y,detail:1});
const click=(m,target=m.el)=>m.h.dom.emit('doc/click',{target,pointerId:m.pid,detail:1,pointerType:'touch'});
const ghost=h=>h.dom.doc.body.children.find(el=>el.classList.contains('miao-drag-ghost'));
const zone=h=>h.dom.nodes.get('stage').children.find(el=>el.classList.contains('miao-drop-zone'));

test('intent uses position and upward direction, not release velocity',()=>{
  assert.equal(direction(2,-7,true),null);
  assert.equal(direction(28,-6,true),'sweep');
  assert.equal(direction(28,-6,false),'scroll');
  assert.equal(direction(1,22,false),'down');
  assert.equal(direction(3,-22,false),'drag');
  assert.equal(direction(22,-22,false),null);
  assert.equal(direction(33,-32,false),'ignore');
  assert.equal(inside(188,311,{left:8,right:382,top:180,bottom:415}),true);
});

test('legal four-seat drop tracks pointer and commits exactly once on release',()=>{
  const h=desk({gesture:true,snapshot:OPEN('skip'),reduced:false});const el=card(h,'skip');
  assert.equal(h.read().hand.length,4);
  const m=begin(h,el), before=h.read();move(m,m.x,m.y-25);
  assert.ok(ghost(h));const initial=ghost(h).style.transform;
  move(m,X,Y);h.clock.tick(16);
  assert.notEqual(ghost(h).style.transform,initial);
  assert.equal(zone(h).dataset.state,'ready');assert.deepEqual(h.read().hand,before.hand);
  up(m,X,Y);assert.equal(ghost(h),undefined);assert.equal(zone(h),undefined);
  const after=h.read();assert.equal(after.lastPlay.cards[0],C.skip.name);assert.equal(after.hand.length,before.hand.length-1);
  click(m,h.dom.nodes.get('stock'));assert.deepEqual(h.read(),after);
  h.stop();
});
test('outside, return to hand, and pointer cancellation do not select or spend a card',()=>{
  for(const kind of ['outside','return','pointercancel','escape','blur']){
    const h=desk({gesture:true,snapshot:OPEN('skip'),reduced:false});const m=begin(h,card(h,'skip'));
    const before=board(h.read());move(m,m.x,m.y-25);assert.ok(ghost(h));move(m,X,Y);h.clock.tick(16);
    if(kind==='outside')up(m,389,Y);
    if(kind==='return')up(m,m.x,m.y);
    if(kind==='pointercancel')h.dom.emit('doc/pointercancel',{pointerId:m.pid});
    if(kind==='escape')h.dom.emit('doc/keydown',{key:'Escape'});
    if(kind==='blur')h.dom.emit('win/blur');
    click(m);h.clock.tick(200);assert.equal(ghost(h),undefined);assert.equal(zone(h),undefined);
    assert.deepEqual(board(h.read()),before,kind);h.stop();
  }
});
test('target drop opens original picker and pays only after explicit confirmation',()=>{
  const h=desk({gesture:true,snapshot:OPEN('target')});const m=begin(h,card(h,'target'));
  move(m,m.x,m.y-25);move(m,X,Y);h.clock.tick(16);
  const count=h.read().hand.length;
  assert.equal(zone(h).firstElementChild.textContent,'松手后选择目标');
  up(m,X,Y);
  const picker=h.read();assert.equal(picker.hand.length,count);assert.deepEqual(picker.lastPlay,null);assert.ok(picker.targets.length>=1);
  h.click(h.by('targetTrack','aim'));h.click(h.by('commands','commit'));
  const spent=h.read();assert.equal(spent.hand.length,count-1);assert.equal(spent.lastPlay.cards[0],C.target.name);h.stop();
});
test('selected pair enters the same target chooser; invalid single and Nope snap back',()=>{
  const ss=findOpening(h=>h.filter(t=>t==='fish').length>=2);
  const h=desk({gesture:true,snapshot:ss});
  let cs=h.read().hand.filter(c=>c.name===C.fish.name);const a=card(h,'fish');
  const m0=begin(h,a);move(m0,m0.x,m0.y-28);move(m0,X,Y);h.clock.tick(16);assert.equal(zone(h).dataset.state,'unavailable');up(m0,X,Y);click(m0);assert.equal(h.read().selected.length,0);
  h.ok('select',{cards:cs.slice(0,2).map(c=>c.slot)});assert.equal(h.read().selection.name,'对子');
  const m=begin(h,a);move(m,m.x,m.y-25);move(m,X,Y);up(m,X,Y);assert.equal(h.read().selected.length,2);assert.equal(h.read().lastPlay,null);
  h.click(h.by('targetTrack','aim'));h.click(h.by('commands','commit'));assert.equal(h.read().lastPlay.cards.length,2);h.stop();
  const n=desk({gesture:true,snapshot:OPEN('nope')});const nm=begin(n,card(n,'nope'));
  move(nm,nm.x,nm.y-30);move(nm,X,Y);n.clock.tick(16);
  assert.match(zone(n).firstElementChild.textContent,/响应/);up(nm,X,Y);click(nm);
  assert.equal(n.read().selected.length,0);assert.equal(n.read().lastPlay,null);n.stop();
});
test('tap and keyboard alternate, curved motion is not a swipe, down-deselect retained',()=>{
  const h=desk({gesture:true,snapshot:OPEN('skip')});const el=card(h,'skip'), m=begin(h,el);
  move(m,m.x+5,m.y-6);up(m,m.x+5,m.y-6);click(m);assert.equal(h.read().selected.length,1);
  const down=begin(h,el);move(down,down.x,down.y+28);up(down,down.x,down.y+28);click(down);
  assert.equal(h.read().selected.length,0);
  h.click(el,'key');assert.equal(h.read().selected.length,1);
  h.click(h.by('commands','play'));assert.equal(h.read().lastPlay.cards[0],C.skip.name);h.stop();
});
test('overflow prioritizes native horizontal pan; long press is still inspect-only',()=>{
  const h=desk({gesture:true,snapshot:OPEN('skip')});const el=card(h,'skip');
  h.dom.nodes.get('scrollHand').classList.add('overflowing');
  const pan=begin(h,el);const ev=move(pan,pan.x-30,pan.y-3);
  assert.equal(ev.defaultPrevented,undefined);up(pan,pan.x-30,pan.y-3);click(pan);
  assert.equal(h.read().selected.length,0);assert.equal(h.read().lastPlay,null);
  const hold=begin(h,el);h.clock.tick(431);up(hold,hold.x,hold.y);click(hold);
  assert.equal(h.read().dialog,'preview');assert.equal(h.read().lastPlay,null);h.stop();
});
test('single lift cannot mutate an unrelated prompt after another committed action',()=>{
  const h=desk({gesture:true,snapshot:OPEN('skip')});const m=begin(h,card(h,'skip'));
  move(m,m.x,m.y-21);move(m,X,Y);assert.ok(ghost(h));
  h.click(h.dom.nodes.get('stock'),'key');
  const after=board(h.read());up(m,X,Y);click(m);assert.deepEqual(board(h.read()),after);
  h.stop();
});


test('landscape side detection defers the first short horizontal movement, then lifts toward the same tabletop',()=>{
  for(const [start,desk,rail] of [
    [[433,364],{left:8,right:358,top:120,bottom:331},{left:365,right:834}],
    [[302,333],{left:8,right:236,top:90,bottom:286},{left:242,right:562}]
  ]){
    const offset=(desk.left+desk.right)/2-start[0];
    assert.equal(deskSide(desk,rail),-1);
    assert.equal(sideIntent(-12,-2,start[1],offset,desk),'reserve');
    assert.equal(sideIntent(-52,-14,start[1],offset,desk),'drag');
    assert.equal(sideIntent(-52,0,start[1],offset,desk),'reserve');
  }
  const h=desk({gesture:'landscape',snapshot:OPEN('skip')});
  const m=begin(h,card(h,'skip'));move(m,m.x-11,m.y-3);
  assert.equal(ghost(h),undefined);
  move(m,m.x-43,m.y-13);assert.ok(ghost(h));
  move(m,188,291);h.clock.tick(16);assert.equal(zone(h).dataset.state,'ready');
  up(m,188,291);assert.equal(h.read().lastPlay.cards[0],C.skip.name);h.stop();
});

test('landscape: lateral-only, curtailed rise, and overflowing touch pans cannot accidentally drop',()=>{
  for(const kind of ['lateral','curtailed','overflow-touch']){
    const h=desk({gesture:'landscape',snapshot:OPEN('skip')});
    const before=board(h.read());
    if(kind==='overflow-touch')h.dom.nodes.get('scrollHand').classList.add('overflowing');
    const m=begin(h,card(h,'skip'),71,kind==='overflow-touch'?'touch':'mouse');
    if(kind==='curtailed'){
      move(m,m.x-42,m.y-13);assert.ok(ghost(h));
      up(m,188,m.y-7);
    }else{
      const ev=move(m,m.x-38,m.y-(kind==='overflow-touch'?10:0));
      assert.equal(ev.defaultPrevented,undefined);
      assert.equal(ghost(h),undefined);
      up(m,188,291);
    }
    click(m);assert.deepEqual(board(h.read()),before,kind);h.stop();
  }
});

test('meaningful lateral attempt returned to its origin suppresses the trailing click, but a fresh tap still works',()=>{
  const h=desk({gesture:'landscape',snapshot:OPEN('skip')}),cardEl=card(h,'skip');
  const m=begin(h,cardEl);move(m,m.x-15,m.y);move(m,m.x,m.y);up(m,m.x,m.y);click(m);
  assert.equal(h.read().selected.length,0);assert.equal(h.read().lastPlay,null);
  const fresh=begin(h,cardEl);move(fresh,fresh.x+4,fresh.y+3);up(fresh,fresh.x+4,fresh.y+3);click(fresh);
  assert.equal(h.read().selected.length,1);assert.equal(h.read().lastPlay,null);h.stop();
});
