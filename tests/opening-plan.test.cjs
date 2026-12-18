const {plan,opening,botBeat,defaultSpeed}=require('../dist/opening.js');
const assert=require('node:assert/strict'),test=require('node:test');
function rig(n,options={},bad=false){
 const timers=new Map(),started=[],out=[];let id=0,t=0;
 const step=ms=>{const stop=t+ms;for(;;){const first=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];if(!first||first[1].at>stop)break;t=first[1].at;timers.delete(first[0]);first[1].fn()}t=stop};
 const ctl=opening(plan(n,options),{start(e){started.push(e);return !bad},complete:r=>out.push(r),
  arm(fn,d){timers.set(++id,{fn,at:t+d});return id},disarm:id=>timers.delete(id)});
 return {ctl,step,started,out,timers};
}
test('clock starts only after last physical landing; four observable rounds from a single source',()=>{
 for(let n=2;n<=8;n++){
  const p=plan(n),r=rig(n);assert.equal(defaultSpeed(n),1);assert.ok(p.end<=5010);
  r.step(p.end-1);assert.equal(r.ctl.isActive(),true);
  assert.deepEqual(r.started.map(s=>s.seat),Array.from({length:4*n},(_,i)=>i%n));
  assert.ok(p.steps.every((s,i)=>i===0||s.delay>p.steps[i-1].delay));
  assert.ok(p.steps.at(-1).delay+p.steps.at(-1).duration<p.end);
  r.step(1);assert.deepEqual(r.out,['landed']);assert.equal(r.timers.size,0);
 }
});
test('skip/rotation clean pending flight launches and keep completion idempotent',()=>{
 for(const reason of ['skip','rotate','hidden','restarted']){
  const r=rig(8);r.step(295);assert.ok(r.started.length>0);const count=r.started.length;
  r.ctl.finish(reason);r.ctl.finish('landed');r.step(2600);
  assert.equal(r.started.length,count);assert.deepEqual(r.out,[reason]);assert.equal(r.timers.size,0);
 }
});
test('rejoin or reduced motion has no transient unknown hand; missing endpoint fails open',()=>{
 for(const options of [{reduced:true},{restored:true}]){
  const r=rig(4,options);assert.deepEqual(r.started,[]);assert.deepEqual(r.out,['instant']);
 }
 const r=rig(4,{},true);r.step(150);
 assert.equal(r.started.length,1);assert.deepEqual(r.out,['unavailable']);assert.equal(r.timers.size,0);
});
test('normal spacing and bot dwell are legible without imposing any reaction-input wait',()=>{
 assert.deepEqual([2,4,8].map(n=>plan(n).end),[1410,2610,5010]);
 for(const n of [4,8])assert.equal(plan(n).steps[1].delay-plan(n).steps[0].delay,150);
 assert.equal(botBeat(550,{mode:'play'}),1050);
 assert.equal(botBeat(1030,{mode:'nope'}),1500);
 assert.equal(botBeat(345,{mode:'pass',visible:false}),345);
 assert.equal(botBeat(275,{mode:'play',speed:2}),275);
});
