const a=require('node:assert/strict'),{test}=require('node:test');
const {game,classify}=require('../dist/engine.js');
const {create,resume}=require('../dist/session.js');
const paid=['attack','skip','wild','fish','favor'];
const ids=[1,2,3,4,5], defs=21;
const setup=({stash=true,counter=true,enabled=true}={})=>{
 const g=game(2,()=>.41,null,4,enabled),s=g.s;
 s.p[0].h=[...paid.map((type,i)=>({type,id:i+1})),...(counter?[{id:7,type:'nope'}]:[])];
 s.p[1].h=[{id:8,type:'nope'}];
 s.discard=[{id:20,type:'bomb'},...(stash?[{id:defs,type:'defuse'}]:[])];
 return g;
};
function resolve(g){
 while(g.responder()!==undefined) a.ok(g.react(g.responder(),false));
 a.ok(g.resolve());
}
test('exactly five distinct printed titles including skill/Wild; wild is not duplicate wildcard',()=>{
 const types=x=>x.map(type=>({type}));
 a.equal(classify(types(paid)),'five');
 a.equal(classify(types([...paid.slice(0,4),'wild'])),null);
 a.equal(classify(types([...paid.slice(0,4),'bomb'])),null);
 a.equal(classify(types([...paid,'nope'])),null);
 a.equal(classify(types(['fish','wild'])),'pair');
 a.equal(classify(types(['attack','attack','attack'])),'triple');
});
test('empty (or bomb only) discard and old variant refuse without spending',()=>{
 for(const g of [setup({stash:false}),setup({enabled:false})]){
  const before=JSON.stringify(g.s);a.equal(g.play(ids),false);a.equal(JSON.stringify(g.s),before);
 }
});
test('Nope cancels and paid cards stay discarded',()=>{
 const g=setup(),{s}=g; a.ok(g.play(ids));a.ok(g.react(1,true));resolve(g);
 a.equal(s.phase,'turn');a.equal(s.actor,0);a.equal(g.reclaim(defs),false);
 a.ok(ids.every(id=>s.discard.some(c=>c.id===id)));
 a.equal(s.p[0].h.length,1);
});
test('Counter enables safe once-only selection, blocks bomb/payment/unknown and keeps stock intact',()=>{
 const g=setup(),{s}=g; const stock=JSON.stringify(s.deck);
 a.ok(g.play(ids));a.equal(g.reclaim(defs),false);
 a.ok(g.react(1,true));a.ok(g.react(0,true));resolve(g);
 a.equal(s.phase,'reclaim');
 a.deepEqual(g.reclaimOptions().map(c=>c.id),[21,8,7]);
 for(const bad of [1,20,999,'21'])a.equal(g.reclaim(bad),false);
 a.ok(g.reclaim(defs));a.equal(g.reclaim(defs),false);
 a.equal(s.phase,'turn');a.equal(s.actor,0);a.equal(s.p[0].h[0].type,'defuse');
 a.equal(JSON.stringify(s.deck),stock);
 a.equal(s.discard.some(c=>c.id===defs),false);
});
test('fresh v4 genuine decision trace replays five-card pending and take exactly',()=>{
 for(let seed=0;seed<100;seed++){
  const t=create(4,seed),s=t.s;
  for(let step=0;step<350&&s.phase!=='end';step++){
   if(!t.humanAction()){a.ok(t.advanceBots());continue}
   if(s.phase==='reclaim'){
    a.deepEqual(resume(t.snapshot()).s,s);
    a.ok(t.reclaim(t.reclaimOptions()[0].id));
    a.deepEqual(resume(t.snapshot()).s,s);
    return;
   }
   if(s.phase==='reaction'){a.ok(t.react(0,false));continue}
   if(s.phase==='favor'){a.ok(t.gift(s.p[0].h[0].id));continue}
   if(s.phase==='alter'){a.ok(t.alter(s.pending.top.map(c=>c.id)));continue}
   if(s.phase==='defuse'){a.ok(t.insert(s.deck.length));continue}
   const unique=[...new Map(s.p[0].h.map(c=>[c.type,c.id])).values()].slice(0,5);
   if(unique.length===5&&t.reclaimOptions().length){a.ok(t.play(unique));continue}
   a.ok(t.draw());
  }
 }
 a.fail('no genuine v4 reclaim found');
});
