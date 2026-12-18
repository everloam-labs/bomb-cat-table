'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {desk,find}=require('./player-helper.cjs');
const {resume}=require('../dist/session.js');
const create=(n,seed)=>resume(JSON.stringify({v:2,n,seed,moves:[]}));
const open=(n,seed,opt)=>desk({snapshot:create(n,seed).snapshot(),...opt});
function pending(h){
  const v=h.read(),index=v.hand.findIndex(c=>c.name==='翻牌中');
  assert.ok(index>=0);assert.equal(v.hand.filter(c=>c.name==='翻牌中').length,1);
  assert.equal(v.recent[0].message,v.message);assert.equal(h.dom.nodes.get('message').textContent,v.message);
  assert.match(v.message,/^你(从牌底)?摸了一张牌$/);
  const hand=h.dom.nodes.get('hand'),el=hand.children[index];
  assert.equal(el.getAttribute('aria-label'),'新牌正在翻面');
  assert.equal(el.getAttribute('aria-disabled'),'true');
  assert.equal(el.getAttribute('data-type'),null);
  assert.equal(el.getAttribute('data-length'),null);
  const shell=[...hand.innerHTML.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)][index];
  assert.match(shell[1],/awaiting-face/);
  assert.doesNotMatch(shell[1],/--tone|data-type|data-length/);
  assert.equal(shell[2],'','no card title, artwork or role icon inside an unrevealed slot');
  assert.doesNotMatch(h.dom.nodes.get('ticker').getAttribute('aria-label'),/「|」/);
  return {v,index};
}
function revealed(h,{v,index}){
  const now=h.read();
  assert.equal(v.hand.length,now.hand.length);assert.notEqual(v.revision,now.revision);
  assert.equal(v.recent[0].mark,now.recent[0].mark);assert.ok(!now.hand.some(c=>c.name==='翻牌中'));
  assert.ok(now.message.includes('「'+now.hand[index].name+'」'));
  assert.equal(now.message,now.recent[0].message);
  assert.equal(now.message,h.dom.nodes.get('message').textContent);
  const el=h.dom.nodes.get('hand').children[index];
  assert.ok(el.getAttribute('aria-label').startsWith(now.hand[index].name+'，'));
  assert.equal(el.getAttribute('aria-disabled'),null);
  assert.ok(el.innerHTML.includes(now.hand[index].name));
  assert.match(el.innerHTML,/src="art\/\d+\.svg"/);
  assert.ok(h.dom.nodes.get('ticker').getAttribute('aria-label').includes(now.message));
}
test('top and bottom pickups mask exactly the new slot and visible summary until actual flip at all speeds',()=>{
  for(const rate of [1,2,4])for(const bottom of [false,true]){
    const snapshot=bottom?find(4,(hand,s,g)=>{
      if(!hand.includes('bottom')||s.deck.at(-1).type==='bomb')return false;
      g.play([s.p[0].h.find(c=>c.type==='bottom').id]);
      g.advanceBots();return s.event.mode==='draw';
    }):create(2,23).snapshot();
    const h=desk({snapshot,rate,reduced:false});
    if(bottom){
      h.ok('select',{cards:[h.read().hand.find(c=>c.name==='抽底牌').slot]});
      h.ok('play');h.until(v=>v.hand.some(c=>c.name==='翻牌中'));
    }else h.ok('draw');
    const a=pending(h),fx=h.dom.frames.find(f=>f.element.includes('draw-receive'));
    assert.ok(fx&&!fx.done);assert.equal(a.v.message.includes('牌底'),bottom);
    const ms=fx.at+fx.duration-h.clock.now();h.clock.tick(ms-1);pending(h);
    h.clock.tick(1);revealed(h,a);h.stop();
  }
});
test('interruption, reduced motion and unsupported animations never strand a placeholder',()=>{
  const reduced=open(2,23,{reduced:true});
  assert.match(reduced.ok('draw').message,/「.+」/);assert.ok(!reduced.read().hand.some(c=>c.name==='翻牌中'));reduced.stop();
  const noAnimation=open(2,23,{reduced:false,animate:false});
  assert.match(noAnimation.ok('draw').message,/「.+」/);assert.ok(!noAnimation.read().hand.some(c=>c.name==='翻牌中'));noAnimation.stop();
  for(const via of ['hidden','history','spread']){
    const h=open(2,23,{reduced:false,rate:1});h.ok('draw');const a=pending(h);
    if(via==='hidden'){h.dom.doc.hidden=true;h.dom.emit('doc/visibilitychange')}
    else h.click(h.dom.nodes.get(via==='history'?'ticker':'spread'),'touch');
    revealed(h,a);
    if(via==='history')assert.ok(h.dom.nodes.get('paper').innerHTML.includes(h.read().message));
    h.stop();
  }
});
test('a 261ms legal tactile decision stays valid if the old draw finishes during the press',()=>{
  const h=open(2,23,{reduced:false,rate:1});
  h.ok('draw');h.until(v=>v.reaction);h.ok('react',{response:'pass'});
  const owed=h.settled();assert.equal(owed.due,2);h.ok('draw');const a=pending(h);
  assert.equal(a.v.due,1);h.clock.tick(261);
  const b=h.by('commands','draw');assert.ok(!b.disabled);
  const ev={target:b,pointerId:8,isPrimary:true};
  h.dom.emit('doc/pointerdown',ev);h.clock.tick(45);revealed(h,a);
  h.dom.emit('doc/pointerup',ev);h.dom.emit('doc/click',{...ev,detail:1});
  const after=h.read();assert.equal(after.remaining,a.v.remaining-1);assert.notEqual(after.actorSeat,1);h.stop();
});
test('last five summaries match the exact player history, including lost cards, but never bot transfers or hidden picks',()=>{
  for(const [n,seed,needle] of [
    [2,3,'团子从你拿到「吞月猫」'],[2,14,'团子已将炸弹藏回牌库'],
    [2,4,'团子已重新排好顶部 3 张'],[2,27,'团子看了顶部 3 张牌'],
    [3,28,'乌龙给了团子一张牌'],[3,2,'团子从乌龙拿到一张牌']
  ]){
    const h=open(n,seed,{rate:4});
    let v=h.ok('draw');
    for(let i=0;i<50&&v.message!==needle;i++){
      if(v.reaction&&!v.blocked)v=h.ok('react',{response:'pass'});
      else {h.clock.step();v=h.read()}
    }
    assert.equal(v.message,needle);assert.equal(v.recent[0].message,needle);
    if(n===2&&seed===3){
      const before=v.recent[0];
      h.until(x=>x.message!==needle);v=h.read();
      assert.deepEqual(v.recent[1],before);
    }
    const publicRows=v.recent;
    assert.ok(publicRows.length<=5);
    h.click(h.dom.nodes.get('ticker'));
    const html=h.dom.nodes.get('paper').innerHTML;
    const lines=Array.from(html.matchAll(/class="historyRow">[^]*?<span>([^<]+)<\/span><i>#(\d+)<\/i><\/div>/g),m=>({message:m[1],turn:Number(m[2])}));
    assert.deepEqual(publicRows.map(({turn,message})=>({turn,message})),lines.slice(0,5));
    const marks=publicRows.map(r=>r.mark);assert.equal(new Set(marks).size,marks.length);
    assert.deepEqual(h.read().recent,publicRows);publicRows[0].message='改写';
    assert.notEqual(h.read().recent[0].message,'改写');
    assert.ok(!h.read().reveal&&!h.read().placement);
    h.stop();
  }
});

test('261–298 ms: only the back-facing slot refuses early details, single or combo probes; stale after landing',()=>{
  for(const through of ['landing','other','drawAgain']){
    const h=open(2,23,{reduced:false,rate:1});
    h.ok('draw');h.until(v=>v.reaction);h.ok('react',{response:'pass'});h.settled();
    h.ok('draw');const a=pending(h);h.clock.tick(261);
    const board=h.read(),slot=board.hand[a.index].slot,other=board.hand.find(c=>c.slot!==slot).slot;
    assert.equal(board.blocked,null);assert.ok(board.actions.includes('miao_draw'));
    const probes=[['panel',{mode:'detail',slot}],['select',{cards:[slot]}],['select',{cards:[other,slot]}]];
    h.clock.tick(37);
    for(const [op,args] of probes){
      assert.equal(h.act(op,args).error.code,'busy');assert.deepEqual(h.read(),board);
    }
    if(through==='landing'){
      h.clock.tick(1);revealed(h,a);
      assert.equal(h.act('panel',{mode:'detail',slot},board).error.code,'stale');
      const open=h.ok('panel',{mode:'detail',slot});
      assert.equal(open.detail.name,open.hand[a.index].name);
    }else if(through==='other'){
      const next=h.ok('select',{cards:[other]});assert.deepEqual(next.selected,[other]);assert.ok(!next.hand.some(c=>c.name==='翻牌中'));
    }else{
      const next=h.ok('draw');assert.equal(next.remaining,board.remaining-1);
      assert.notEqual(next.recent[0].mark,board.recent[0].mark);
      assert.equal(next.recent[1].mark,board.recent[0].mark);assert.match(next.recent[1].message,/「.+」/);
    }
    h.stop();
  }
});
test('programmatic scroll events preserve the flight; a real 28px displacement settles it in the current slot',()=>{
  for(const direction of [1,-1])for(const detach of [false,true]){
    const snapshot=find(2,(cards,s)=>s.deck[0].type==='defuse');
    const h=desk({snapshot,rate:1,reduced:false});
    const scroller=h.dom.nodes.get('scrollHand');scroller.clientWidth=235;scroller.scrollWidth=620;
    const scroll=()=>h.dom.emit('scrollHand/scroll',{target:scroller});
    h.ok('draw');const a=pending(h),base=scroller.scrollLeft;
    assert.ok(base>4,'the fixture must trigger actual programmatic centering');
    const flight=h.dom.frames.find(f=>f.element.includes('draw-receive'));
    assert.ok(flight&&!flight.cancelled);
    h.clock.tick(50);scroll();assert.deepEqual(h.read(),a.v);
    scroller.scrollLeft=base+4*direction;scroll();assert.deepEqual(h.read(),a.v);
    if(detach)h.dom.nodes.get('hand').children[a.index].remove();
    scroller.scrollLeft=base+28*direction;scroll();
    assert.equal(flight.cancelled,true);assert.ok(!h.read().hand.some(c=>c.name==='翻牌中'));
    if(!detach)revealed(h,a);
    const landed=h.read();h.clock.tick(300);scroll();
    assert.deepEqual(h.read().recent,landed.recent);assert.equal(h.read().remaining,landed.remaining);
    h.stop();
  }
});

function debtDraw(){
  const h=open(2,23,{reduced:false,rate:1});
  h.ok('draw');h.until(v=>v.reaction);h.ok('react',{response:'pass'});
  assert.equal(h.settled().due,2);h.ok('draw');
  const a=pending(h),el=h.dom.nodes.get('hand').children[a.index];
  return {h,a,el};
}
test('while card is face-down, focused native Enter/Space and activation clicks cannot reveal, preview, or select it',()=>{
  for(const delay of [261,298])for(const key of ['Enter',' ']){
    const {h,a,el}=debtDraw();
    try{
      h.clock.tick(delay);el.focus();
      const before=h.read();
      const e=h.dom.emit('doc/keydown',{target:el,key});
      assert.equal(e.defaultPrevented,true);
      h.click(el,'key'); // Also exercise assistive DOM activation without keydown.
      assert.deepEqual(h.read(),before);
      assert.equal(h.dom.doc.activeElement,el);
      h.clock.tick(299-delay);revealed(h,a);
      assert.equal(h.dom.doc.activeElement,el);
      assert.notEqual(h.dom.emit('doc/keydown',{target:el,key}).defaultPrevented,true);
      h.click(el,'key');
      assert.deepEqual(h.read().selected,[before.hand[a.index].slot]);
    }finally{h.stop()}
  }
});
test('touch that starts on the pending slot cannot select across reveal; an exposed face still responds',()=>{
  const {h,a,el}=debtDraw();
  try{
    h.clock.tick(261);
    const ev={target:el,pointerId:23,isPrimary:true,button:0,clientX:el.offsetLeft+11,clientY:500};
    h.dom.emit('doc/pointerdown',ev);h.dom.emit('hand/pointerdown',ev);
    h.clock.tick(40);revealed(h,a);
    h.dom.emit('doc/pointerup',ev);h.dom.emit('doc/click',{...ev,detail:1});
    assert.deepEqual(h.read().selected,[]);
    const other=h.dom.nodes.get('hand').children[a.index===0?1:0];
    h.click(other,'touch');
    assert.deepEqual(h.read().selected,[a.index===0?'h2':'h1']);
  }finally{h.stop()}
});
test('keyboard arrows address actual hand buttons even when their images would overlap',()=>{
  const h=open(4,23,{reduced:true});
  try{
    const hand=h.dom.nodes.get('hand'),buttons=hand.children;
    buttons[0].focus();
    const nav=h.dom.emit('hand/keydown',{target:buttons[0],key:'ArrowRight'});
    assert.equal(nav.defaultPrevented,true);
    assert.equal(h.dom.doc.activeElement,buttons[1]);
    const label=buttons[1].getAttribute('aria-label').split('，')[0];
    h.click(h.dom.doc.activeElement,'key');
    const selected=h.read().hand.find(c=>c.selected);
    assert.equal(selected.slot,'h2');
    assert.equal(selected.name,label);
    assert.equal(h.dom.doc.activeElement,buttons[1]);
  }finally{h.stop()}
});
