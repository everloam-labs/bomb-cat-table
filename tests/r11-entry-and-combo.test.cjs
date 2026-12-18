'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const{desk,scene}=require('./player-helper.cjs');
const {find}=require('../tools/r11-review-scenes.cjs');
const pick=(h,i)=>h.dom.nodes.get('hand').children[i-1];
const node=(h,id)=>h.dom.nodes.get(id);
test('a new page waits for Start and deals in exact physical rounds before any action',()=>{
 const store=new Map(),storage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 const h=desk({snapshot:undefined,reduced:false,storage});
 try{
  const lobby=h.read();a.equal(lobby.phase,'setup');a.deepEqual(lobby.hand,[]);a.equal(store.size,0);
  h.clock.tick(10000);a.deepEqual(h.read(),lobby);a.equal(h.dom.frames.length,0);
  h.click(h.by('lobbySeats','lobbySeat'));a.equal(h.read().players,2);
  h.click(node(h,'lobbyStart'));const zero=h.read();a.equal(zero.phase,'dealing');a.deepEqual(zero.actions,[]);
  a.equal(zero.hand.length,0);a.equal(zero.opponents[0].count,0);a.equal(zero.remaining,45);
  a.equal(JSON.parse([...store.values()][0]).v,4);
  a.equal(h.act('draw').error.code,'busy');
  const skip=h.by('commands','skipOpening');a.ok(skip&&!skip.disabled);
  h.clock.tick(90);a.equal(h.read().remaining,44);a.equal(h.read().hand.length,0);
  a.equal(node(h,'remaining').textContent,'44 张');
  a.equal(node(h,'stock').getAttribute('aria-label'),'牌库，正在发牌');
  h.clock.tick(215);a.equal(h.read().hand.length,1);a.equal(h.read().opponents[0].count,0);
  h.clock.tick(150);a.equal(h.read().opponents[0].count,1);
  h.clock.tick(955);const ready=h.read();
  a.equal(ready.phase,'turn');a.equal(ready.actorSeat,1);a.equal(ready.hand.length,4);
  a.equal(ready.opponents[0].count,4);a.equal(ready.remaining,37);
  a.equal(node(h,'current').textContent,'你先手');a.equal(h.dom.frames.length,8);
  a.ok(ready.actions.includes('miao_draw'));a.notEqual(ready.revision,zero.revision);
  a.throws(()=>h.click(skip));a.equal(h.read().remaining,37);
 }finally{h.stop()}
});
test('skip, reduced motion and old saved states make a single ready board without further dealing',()=>{
 for(const how of ['skip','reduced','legacy','hidden']){
  const h=desk({snapshot:how==='legacy'?scene:undefined,reduced:how==='reduced'});
  try{
   if(how==='legacy'){
    a.equal(h.read().hand.length,8);a.equal(h.read().phase,'turn');a.equal(h.dom.frames.length,0);continue;
   }
   h.click(node(h,'lobbyStart'));
   if(how!=='reduced'){
    h.clock.tick(210);
    if(how==='hidden'){h.dom.doc.hidden=true;h.dom.emit('doc/visibilitychange')}
    else h.click(h.by('commands','skipOpening'),'touch');
   }
   const after=h.read();a.equal(after.phase,'turn');a.equal(after.hand.length,4);
   const count=h.dom.frames.length;h.clock.tick(8000);a.equal(h.dom.frames.length,count);
   a.equal(h.read().remaining,after.remaining);a.equal(h.read().turn,after.turn);
  }finally{h.stop()}
 }
});
test('real five-title UI and API pay five, then choose one public allowed discard exactly once',()=>{
 for(const via of ['ui','api']){
  const h=desk({snapshot:find('five'),reduced:true,rate:4});
  try{
   const before=h.read(), distinct=[...new Map(before.hand.map(c=>[c.name,c])).values()].slice(0,5);
   a.equal(distinct.length,5);a.ok(h.by('commands','fiveMode'));
   if(via==='ui'){
    h.click(h.by('commands','fiveMode'));a.match(node(h,'hintline').innerHTML,/0\/5/);
    const dup=before.hand.filter(c=>c.name===distinct.find(d=>before.hand.filter(c=>c.name===d.name).length>1)?.name);
    if(dup.length){h.click(pick(h,+dup[0].slot.slice(1)));h.click(pick(h,+dup[1].slot.slice(1)));
      a.equal(h.read().selected.length,1);a.match(node(h,'notice').textContent,/不能重复/);
      h.click(pick(h,+dup[0].slot.slice(1)));
    }
    distinct.forEach(c=>h.click(pick(h,+c.slot.slice(1))));a.equal(h.read().selection.name,'五种牌');
    h.click(h.by('commands','play'));
   }else{
    h.ok('select',{cards:distinct.map(c=>c.slot)});
    h.ok('play');
   }
   let at=h.until(v=>v.phase==='reclaim'&&v.dialog==='reclaim'&&!v.blocked);
   a.equal(at.hand.length,before.hand.length-5);a.equal(at.remaining,before.remaining);
   a.equal(at.actorSeat,1);a.ok(at.discards.length);
   for(const c of at.discards){a.ok(c.name!=='炸弹');a.deepEqual(Object.keys(c).sort(),['count','effect','name','slot'])}
   a.equal(h.act('draw').ok,false);
   a.equal(h.act('take_discard',{slot:'d99'}).error.code,'invalid');
   const choice=at.discards[0];
   if(via==='ui'){
    h.click(h.by('paper','reclaimPick'));
    a.equal(h.read().hand.length,at.hand.length);
    h.click(h.by('paper','reclaimConfirm'));
   }else h.ok('take_discard',{slot:choice.slot});
   const after=h.read();a.equal(after.hand.length,before.hand.length-4);
   a.equal(after.remaining,before.remaining);a.equal(after.phase,'turn');a.equal(after.actorSeat,1);
   a.ok(after.message.includes(choice.name));
   a.equal(h.act('take_discard',{slot:choice.slot},at).error.code,'stale');
   a.equal(h.read().hand.length,after.hand.length);
  }finally{h.stop()}
 }
});
