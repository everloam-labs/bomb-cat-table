const a=require('node:assert/strict'),{test}=require('node:test');
const E=require('../dist/engine'),{create,resume}=require('../dist/session');
const f=E.actionPerspective;
function live(source,target,key='favor',phase='reaction',more={}){return {n:4,phase,pending:{source,target,key,...more}}}
test('viewer variants are literal giver/recipient, state derives text fresh',()=>{
 a.equal(f(live(1,2)),'乌龙选一张牌给团子');
 a.equal(f(live(0,2)),'乌龙选一张牌给你');
 a.equal(f(live(1,0,'favor','favor')),'你选一张牌给团子');
 a.equal(f(live(1,2),2),'你选一张牌给团子');
 a.equal(f(live(1,1)),null);a.equal(f(live(1,9)),null);
 a.equal(f(live(1,2,'favor','turn')),null);
 a.equal(f(live(1,2,'favor','reaction',{name:'<script>'})),'乌龙选一张牌给团子');
});
test('attack stack shown from actor-target, not from reader',()=>{
 a.equal(f({...live(1,2,'target'),attacked:true,due:2}),'乌龙接下来要打 4 个回合，团子不用摸牌');
 a.equal(f(live(1,0,'attack')),'你接下来要打 2 个回合，团子不用摸牌');
});
test('force public observer ledger, privately given card not disclosed',()=>{
 const g=E.game(4,()=>.6),s=g.s;
 s.actor=1;s.p[1].h=[{id:999,type:'favor'}];s.p[2].h=[{id:998,type:'defuse'}];
 a.ok(g.play([999],2));a.equal(s.event.text,'团子对乌龙打出「索要」');
 while(g.responder()!==undefined)a.ok(g.react(g.responder(),false));
 a.ok(g.resolve());a.equal(f(s),'乌龙选一张牌给团子');
 a.ok(g.gift(998));a.equal(f(s),null);
 a.equal(s.event.privateType,null);a.equal(s.event.text,'乌龙给了团子一张牌');
});
test('real saved move replay restores public context; stale completed phase no longer applies',()=>{
 for(let i=0;i<300;i++){
  const t=create(4,i),c=t.s.p[0].h.find(c=>c.type==='favor');
  if(!c)continue;
  a.ok(t.play([c.id],2));
  const restored=resume(t.snapshot());
  a.equal(f(restored.s),'乌龙选一张牌给你');a.deepEqual(restored.s,t.s);
  return;
 }
 a.fail('no fixture found');
});
