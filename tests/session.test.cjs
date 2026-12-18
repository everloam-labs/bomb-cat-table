const {test}=require('node:test');
const assert=require('node:assert/strict');
const {create,resume}=require('../dist/session.js');
const {suggestion,needsTarget,classify}=require('../dist/engine.js');
const {rand,conserve}=require('./helpers.cjs');
test('seed and legal commands restore the complete game without trusting hidden state',()=>{
  const table=create(8,12345678);
  assert.deepEqual(table.s,resume(table.snapshot()).s);
  assert.equal(table.advanceBots(),false);
  assert.equal(table.play([999]),false);assert.equal(table.play([]),false);assert.equal(table.play('1'),false);
  assert.ok(table.draw());assert.equal(table.draw(),false);
  const raw=table.snapshot();assert.equal(JSON.parse(raw).moves.length,1);
  assert.deepEqual(table.s,resume(raw).s);
  assert.doesNotMatch(raw,/privateType|deck|eliminated|img|<|>/);
});
test('untrusted, stale, malformed and illegal sessions do not load',()=>{
  for(const bad of [undefined,null,'',"[",'<svg>','[1,2,3]','{"v":0}', '0'.repeat(66000)])assert.equal(resume(bad),null);
  const valid=JSON.parse(create(2,0).snapshot());
  for(const patch of [{n:10},{n:'3'},{seed:-15},{seed:2**32},{v:1},{moves:['__proto__']},{moves:[['toString']]},{moves:[['advanceBots']]},{moves:[['gift',1]]},{moves:[['draw',1]]},{moves:[['play',[1],0,'<script>']]}]){
    assert.equal(resume(JSON.stringify({...valid,...patch})),null);
  }
});
test('restore during every phase and preserve all cards through 140 seeded table simulations',()=>{
  const phases=new Set();let snapshots=0,operations=0;
  for(let n=2;n<=8;n++)for(let seed=1;seed<=20;seed++){
    let t=create(n,seed*1223+n);const r=rand(seed*n+39);
    for(let i=0;i<1000;i++){
      const s=t.s;
      conserve(t);const inspect=!phases.has(s.phase)||i%23===0||s.phase==='end';
      if(inspect){
        const next=resume(t.snapshot());assert.ok(next);assert.deepEqual(next.s,s);
        t=next;phases.add(s.phase);snapshots++;
      }
      if(s.phase==='end')break;
      let ok;operations++;
      if(!t.humanAction())ok=t.advanceBots();
      else if(s.phase==='turn'){
        if(r()<.67){
          const {ids}=suggestion(t);
          const k=classify(ids.map(id=>s.p[0].h.find(c=>c.id===id)));
          if(k)ok=t.play(ids,needsTarget(k)?t.targets(k)[0]:null,k==='triple'?'defuse':null);
        }
        if(!ok)ok=t.draw();
      }else if(s.phase==='reaction')ok=t.react(0,r()<.45);
      else if(s.phase==='defuse')ok=t.insert(Math.floor(r()*(s.deck.length+1)));
      else if(s.phase==='favor')ok=t.gift(s.p[0].h.at(-1).id);
      else if(s.phase==='alter')ok=t.alter(s.pending.top.map(c=>c.id).reverse());
      else if(s.phase==='reclaim')ok=t.reclaim(t.reclaimOptions()[0].id);
      assert.ok(ok);
    }
    assert.equal(t.s.phase,'end');
  }
  assert.deepEqual([...phases].sort(),['alter','defuse','end','favor','reaction','reclaim','turn']);
  console.log({operations,snapshots});
});
test('terminal receipt survives refresh before and after the reveal; only an explicit new game replaces it',()=>{
  const {vault}=require('../dist/session.js'),memory=new Map();
  const store=vault(()=>({getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}),'table');
  for(const seed of [4,5]){ // human loss and human win
    const t=resume(JSON.stringify({v:2,n:2,seed,moves:[]}));
    while(t.s.phase!=='end'){
      const {s}=t;
      if(!t.humanAction())assert.ok(t.advanceBots());
      else if(s.phase==='defuse')assert.ok(t.insert(s.deck.length));
      else if(s.phase==='reaction')assert.ok(t.react(0,false));
      else if(s.phase==='favor')assert.ok(t.gift(s.p[0].h.at(-1).id));
      else assert.ok(t.draw());
      assert.ok(store.save(t));
      assert.ok(s.turn<150);
    }
    assert.equal(t.s.winner,seed===4?1:0);
    for(let refresh=0;refresh<6;refresh++){
      const again=store.load();
      assert.deepEqual(again.s,t.s,'reload #'+refresh);
      assert.equal(again.s.phase,'end');
      assert.equal(again.advanceBots(),false);assert.equal(again.draw(),false);
      assert.equal(again.s.stamps.filter(x=>x==='last').length,seed===4?0:1);
      assert.equal(again.s.log.filter(x=>x.mode==='out').length,1);
      assert.ok(store.save(again));
      assert.equal(memory.get('table'),t.snapshot());
    }
    const newTable=create(8,seed+111);
    assert.ok(store.save(newTable));
    assert.deepEqual(store.load().s,newTable.s);
  }
});
test('locked or full session storage never prevents play',()=>{
  const {vault}=require('../dist/session.js');
  const store=vault(()=>{throw Error('denied')},'table'),t=create(2,4);
  assert.equal(store.save(t),false);assert.equal(store.load(),null);assert.equal(t.draw(),true);
});

test('v2–4 retain the old 45-card shuffle while v5 replays the new powers',()=>{
  for(const v of [2,3,4]){
    const old=resume(JSON.stringify({v,n:2,seed:2,moves:[]}));
    assert.equal(old.s.total,45);assert.equal(old.s.openingHand,v===2?8:4);
    assert.equal(old.s.fiveEnabled,v===4);
    if(v===4)assert.ok(old.s.p[1].h.some(c=>c.type==='target'));
  }
  for(const key of ['reverse','swap_tb','swap_hand','catomic']){
    let g,c;
    for(let seed=0;seed<500&&!c;seed++){
      g=create(2,seed);c=g.s.p[0].h.find(x=>x.type===key);
    }
    assert.ok(g.play([c.id],key==='swap_hand'?1:null));
    while(g.s.phase==='reaction')assert.ok(g.humanAction()?g.react(0,false):g.advanceBots());
    assert.deepEqual(resume(g.snapshot()).s,g.s);
  }
});
