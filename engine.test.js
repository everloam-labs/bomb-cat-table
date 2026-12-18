const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {game,count,C,keys,classify,match,cats}=require('./dist/engine.js');
const {fixture,rand,conserve}=require('./tests/helpers.cjs');
const types=cs=>cs.map(c=>c.type),ids=cs=>cs.map(c=>c.id);
test('2–8 seats deal the correct pools; no starting danger; every seat gets a defuse',()=>{
  const counts=[0,0,29,42,53,54,63,66,85];
  const handCounts=[0,0,21,30,37,34,39,38,53];

  for(let n=2;n<=8;n++)for(let i=1;i<=50;i++){
    const g=game(n,rand(i)),{s}=g;
    assert.equal(s.total,counts[n]);assert.equal(s.deck.length,handCounts[n]);
    assert.equal(s.deck.filter(c=>c.type==='defuse').length,1);
    assert.equal(s.p.length,n);assert.equal(s.p[0].name,'你');
    assert.equal(s.deck.filter(c=>c.type==='bomb').length,n-1);
    for(const p of s.p){
      assert.equal(p.h.length,4);assert.equal(p.h.filter(c=>c.type==='bomb').length,0);
      assert.equal(p.h.filter(c=>c.type==='defuse').length,1);
    }
    const all=[...s.deck,...s.p.flatMap(p=>p.h)];
    for(const k of keys.slice(1))assert.equal(all.filter(c=>c.type===k).length,count(k,n));
    conserve(g);
  }

  for(const n of [1,9,3.4,0,'3'])assert.throws(()=>game(n),RangeError);
});
test('two and three of the same name are sets, feral can stand for a regular cat only',()=>{
  const combo=(...types)=>classify(types.map(type=>({type})));
  for(const k of keys.slice(1)){
    assert.equal(combo(k,k),'pair');assert.equal(combo(k,k,k),'triple');
    assert.equal(combo(k,'wild'),cats.includes(k)||k==='wild'?'pair':null);
  }
  assert.equal(combo('fish','wild','soda'),null);assert.equal(combo('wild','fish','wild'),'triple');
  assert.equal(combo('moon'),null);assert.equal(combo('wild'),null);
  assert.equal(combo('nope'),null);assert.equal(combo('defuse'),null);
  assert.equal(combo('fish','moon','wild','soda','ramen'),'five');
});
test('double turns stack; a partial debt adds the remaining turn, not two',()=>{
  const g=fixture([['attack'],['target'],['skip','attack']]);
  g.use('attack');assert.equal(g.s.actor,1);assert.equal(g.s.due,2);
  g.use('target',2);assert.equal(g.s.actor,2);assert.equal(g.s.due,4);
  g.use('skip');assert.equal(g.s.actor,2);assert.equal(g.s.due,3);
  g.use('attack');assert.equal(g.s.actor,0);assert.equal(g.s.due,5);
  const h=fixture([['attack'],['skip','attack'],[]]);
  h.use('attack');h.use('skip');h.use('attack');
  assert.equal(h.s.actor,2);assert.equal(h.s.due,3);
  const v=fixture([['target'],[],['skip','skip'],[]]);
  v.use('target',2);v.use('skip');v.use('skip');
  assert.equal(v.s.actor,3);assert.equal(v.s.due,1);assert.equal(v.s.attacked,false);
});
test('canceled attack and counter-negation honor each response order',()=>{
  const g=fixture([['attack','nope'],['nope'],[]]);
  assert.ok(g.play([g.s.p[0].h[0].id]));assert.equal(g.responder(),1);
  assert.equal(g.resolve(),false);assert.equal(g.react(0,true),false);
  assert.ok(g.react(1,true));assert.ok(g.advanceBots());assert.equal(g.responder(),0);assert.ok(g.humanAction());
  assert.equal(g.draw(),false);assert.ok(g.react(0,true));
  assert.ok(g.advanceBots());assert.equal(g.s.actor,1);assert.equal(g.s.due,2);
  assert.equal(g.s.discard.length,3);assert.ok(g.s.stamps.includes('counter'));
  const h=fixture([['target'],[],['nope']]);
  assert.ok(h.play(ids(h.s.p[0].h),2));assert.ok(h.react(1,false));assert.ok(h.react(2,true));
  assert.ok(h.advanceBots());assert.equal(h.s.actor,0);assert.equal(h.s.due,1);assert.equal(h.s.phase,'turn');
});
test('private preview / reorder, shortened deck, shuffling and knowledge invalidation',()=>{
  const g=fixture([['future','alter','shuffle'],[]],['fish','moon','bomb','defuse']);
  g.use('future');assert.deepEqual(types(g.s.p[0].known),['fish','moon','bomb']);
  assert.deepEqual(g.s.p[1].known,[]);
  g.use('alter');assert.equal(g.s.phase,'alter');assert.equal(g.draw(),false);
  const top=ids(g.s.pending.top);assert.equal(g.alter([top[0],top[0],top[2]]),false);
  assert.ok(g.alter(top.reverse()));assert.deepEqual(types(g.s.deck),['bomb','moon','fish','defuse']);
  g.use('shuffle');assert.deepEqual(g.s.p[0].known,[]);assert.ok(g.humanAction());
  const h=fixture([['alter'],[]],['bomb','attack']);
  h.use('alter');assert.equal(h.s.pending.top.length,2);assert.ok(h.alter(ids(h.s.pending.top).reverse()));
  assert.equal(h.s.deck[0].type,'attack');
});
test('favor is not theft: target picks; empty or invalid recipients cannot be picked',()=>{
  const g=fixture([['favor'],[],['defuse','soda']]);
  const id=g.s.p[0].h[0].id;
  for(const invalid of [0,1,4])assert.equal(g.play([id],invalid),false);
  g.use('favor',2);assert.equal(g.s.phase,'favor');assert.equal(g.gift(888),false);
  assert.ok(g.gift(g.s.p[2].h[1].id));assert.equal(g.s.p[0].h[0].type,'soda');
  assert.equal(g.s.actor,0);assert.equal(g.s.phase,'turn');
  const h=fixture([['favor','nope'],['nope']]);
  assert.ok(h.play([h.s.p[0].h[0].id],1));assert.ok(h.react(1,true));assert.ok(h.react(0,true));assert.ok(h.advanceBots());
  assert.equal(h.s.phase,'turn');assert.equal(h.s.p[0].h.length,0);
});
test('pair/triple consume distinct real cards once, missing request loses the set, effects do not double',()=>{
  const g=fixture([['wild','moon'],['defuse']]);const [a,b]=ids(g.s.p[0].h);
  assert.equal(g.play([a,a],1),false);assert.equal(g.play([a,999],1),false);
  assert.ok(g.play([a,b],1));assert.equal(g.play([a,b],1),false);assert.ok(g.advanceBots());
  assert.deepEqual(types(g.s.p[0].h),['defuse']);assert.ok(g.s.stamps.includes('combo'));
  const h=fixture([['skip','skip','skip'],['moon']]);
  assert.equal(h.play(ids(h.s.p[0].h),1,'bomb'),false);assert.equal(h.play(ids(h.s.p[0].h),1),false);
  assert.ok(h.play(ids(h.s.p[0].h),1,'defuse'));assert.ok(h.advanceBots());
  assert.equal(h.s.p[0].h.length,0);assert.equal(h.s.p[1].h.length,1);assert.equal(h.s.actor,0);
  const z=fixture([['fish','wild','fish'],['moon','nope','defuse']]);
  assert.ok(z.play(ids(z.s.p[0].h),1,'defuse'));assert.ok(z.react(1,false));assert.ok(z.resolve());
  assert.deepEqual(types(z.s.p[0].h),['defuse']);
});
test('bottom draw does not invalidate top preview; bottom danger consumes exactly one defuse / one turn',()=>{
  const g=fixture([['future','bottom','defuse'],['nope']],['moon','fish','skip','bomb']);
  g.use('future');g.use('bottom');assert.equal(g.s.phase,'defuse');
  assert.deepEqual(types(g.s.p[0].known),['moon','fish','skip']);
  assert.equal(g.react(1,true),false);assert.equal(g.s.p[0].h.length,0);
  assert.equal(g.insert(-1),false);assert.equal(g.insert(4),false);assert.equal(g.insert(.5),false);
  assert.ok(g.insert(1));assert.deepEqual(types(g.s.deck),['moon','bomb','fish','skip']);assert.equal(g.s.actor,1);
  assert.equal(g.insert(1),false);assert.ok(g.s.stamps.includes('save'));
  const h=fixture([['attack'],['defuse'],[]],['bomb','skip','moon','bomb']);
  h.use('attack');h.draw();assert.equal(h.s.phase,'defuse');assert.ok(h.insert(3));
  assert.equal(h.s.actor,1);assert.equal(h.s.due,1);assert.ok(h.s.attacked);
});
test('out, spectate, last survivor, empty hand and final deck card',()=>{
  const g=fixture([['soda'],[],[]],['bomb','bomb']);
  assert.ok(g.draw());assert.equal(g.s.actor,1);assert.equal(g.s.dead.length,1);assert.equal(g.s.p[0].eliminated.length,2);
  assert.ok(g.bot());assert.equal(g.s.phase,'end');assert.equal(g.s.winner,2);
  assert.equal(g.bot(),false);assert.equal(g.draw(),false);assert.equal(g.play([],1),false);
  const h=fixture([['defuse'],[]],['bomb']);assert.ok(h.draw());assert.equal(h.s.deck.length,0);
  assert.ok(h.insert(0));assert.ok(h.draw());assert.equal(h.s.winner,0);assert.ok(h.s.stamps.includes('last'));
});
test('all distinct card illustrations, portraits and tabletop art are available offline',()=>{
  const list=[...keys.map(k=>C[k].art),17,18,19,...Array.from({length:8},(_,i)=>'avatar'+i),'back','sky'];
  const assets=list.map(stem=>fs.readFileSync(__dirname+'/dist/art/'+stem+'.svg','utf8'));
  assert.equal(new Set(assets).size,list.length);
  for(const art of assets){assert.match(art,/^<svg/);assert.doesNotMatch(art,/<script|<image|onload=/i)}
});
test('hint: a known hazard never prompts a blind draw and suggests matching powers or a named request',()=>{
  const {suggestion}=require('./dist/engine.js');
  for(const k of ['nope','moon']){
    const g=fixture([[k,k],['defuse']],['bomb','moon','ramen']);
    g.s.p[0].known=g.s.deck.slice(0,3);
    assert.equal(suggestion(g).ids.length,2);assert.match(suggestion(g).message,/危险/);
  }
  const z=fixture([['nope','nope','nope'],['defuse']],['bomb','moon','skip']);
  z.s.p[0].known=z.s.deck.slice();assert.equal(suggestion(z).ids.length,3);assert.match(suggestion(z).message,/泻火/);
  const h=fixture([['nope'],['defuse']],['bomb','moon','skip']);
  h.s.p[0].known=h.s.deck.slice();assert.match(suggestion(h).message,/出局/);
});
test('bot pass batching skips private responses but never acts for a human',()=>{
  const g=fixture([['skip'],['nope'],['nope'],['nope']]);
  assert.ok(g.play(ids(g.s.p[0].h)));const serial=g.s.serial;
  assert.ok(g.advanceBots());assert.equal(g.s.serial,serial+1);assert.equal(g.s.actor,1);
  const h=fixture([['nope'],['skip'],['nope'],['nope']]);h.s.actor=1;
  assert.ok(h.play(ids(h.s.p[1].h)));assert.ok(h.advanceBots());assert.ok(h.humanAction());
  assert.equal(h.s.phase,'reaction');assert.equal(h.responder(),0);
  assert.equal(h.advanceBots(),false);
});
test('all tables default to 1× and scale actual bot timing, never a human deadline',()=>{
  const {defaultSpeed,interval}=require('./dist/engine.js');
  assert.equal(defaultSpeed(4),1);assert.equal(defaultSpeed(6),1);assert.equal(defaultSpeed(7),1);assert.equal(defaultSpeed(8),1);
  const g=game(8,rand(23));assert.ok(interval(g.s,1)>interval(g.s,2));assert.ok(interval(g.s,2)>interval(g.s,4));
});
test('an AI holding a veto but passing cannot be inferred from the timing or the public events',()=>{
  const {interval}=require('./dist/engine.js');
  function beats(type){
    const g=fixture([['nope'],['attack'],[type]],undefined,()=>.99);
    const s=g.s;s.actor=1;
    // This action could trigger a self-protective veto. The fixture's secret
    // hand varies, but both bots in this scenario choose to let it pass.
    assert.ok(g.play(ids(s.p[1].h)));
    let ms=0;const history=[];
    do{
      history.push([s.event.mode,s.event.text,s.event.who,g.humanAction(),ms]);
      if(g.humanAction())break;
      ms+=interval(s,2);
      // For this scenario there is exactly one bot between actor and human.
      assert.equal(g.responder(),2);
      assert.ok(g.advanceBots());
    }while(history.length<5);
    assert.equal(g.responder(),0);return history;
  }
  assert.deepEqual(beats('fish'),beats('nope'));
});
test('the last exposed hazard cannot waste a pair on redundant peeking',()=>{
  const {suggestion}=require('./dist/engine.js');
  const g=fixture([['future','future'],['defuse']],['bomb']);
  assert.deepEqual(suggestion(g).ids,ids(g.s.p[0].h));assert.match(suggestion(g).message,/危险/);
});

test('reverse changes live turn order including attacks, skips dead seats and pays one debt',()=>{
  const g=fixture([['reverse','reverse','attack'],[],[],[]]),s=g.s;
  s.p[3].alive=false;s.attacked=true;s.due=3;
  g.use('reverse');assert.deepEqual([s.dir,s.actor,s.due,g.next(0)],[-1,0,2,2]);
  g.use('reverse');assert.deepEqual([s.dir,s.actor,s.due,g.next(0)],[1,0,1,1]);
  const h=fixture([['reverse'],[],['attack']]);
  h.use('reverse');assert.equal(h.s.actor,2);h.use('attack');assert.equal(h.s.actor,1);
  const duo=fixture([['reverse'],[]]);duo.use('reverse');assert.equal(duo.s.actor,1);
});
test('swap ends preserves middle cards and catomic clusters every bomb without drawing',()=>{
  const g=fixture([['swap_tb','catomic'],[],[]],['fish','bomb','leaf','bomb','skip']),s=g.s;
  for(const p of s.p)p.known=s.deck.slice(0,3);
  g.use('swap_tb');assert.deepEqual(types(s.deck),['skip','bomb','leaf','bomb','fish']);
  assert.ok(s.p.every(p=>!p.known.length));assert.equal(s.actor,0);
  const before=ids(s.deck).sort();
  for(const p of s.p)p.known=s.deck.slice(0,3);
  s.due=2;g.use('catomic');
  assert.equal(s.actor,0);assert.equal(s.due,1);
  assert.deepEqual(types(s.deck.slice(0,2)),['bomb','bomb']);
  assert.deepEqual(ids(s.deck).sort(),before);assert.ok(s.p.every(p=>!p.known.length));
  for(const deck of [[],['bomb']]){
    const h=fixture([['swap_tb'],[]],deck);h.use('swap_tb');assert.deepEqual(types(h.s.deck),deck);
  }
});
test('hand swap trades only remaining hands, including empty targets, without naming them',()=>{
  const g=fixture([['swap_hand','fish'],['skip','leaf'],[],[]]),s=g.s;
  s.p[3].alive=false;
  assert.deepEqual(g.targets('swap_hand'),[1,2]);g.use('swap_hand',1);
  assert.deepEqual(types(s.p[0].h),['skip','leaf']);assert.deepEqual(types(s.p[1].h),['fish']);
  assert.equal(s.actor,0);assert.equal(s.event.privateType,null);assert.deepEqual(s.event.faces,[]);
  assert.equal(s.event.text,'你与团子互换了全部手牌！');
  const h=fixture([['swap_hand','fish'],[]]);h.use('swap_hand',1);
  assert.deepEqual(types(h.s.p[1].h),['fish']);
});
test('all four powers are single plays, vetoable without applying any effects',()=>{
  for(const key of ['reverse','swap_tb','swap_hand','catomic']){
    const g=fixture([[key,'fish'],['nope','leaf']],['skip','bomb']),s=g.s;
    const deck=ids(s.deck);assert.ok(g.play([s.p[0].h[0].id],1));assert.equal(s.pending.key,key);
    assert.ok(g.react(1,true));assert.ok(g.resolve());assert.equal(s.event.mode,'cancel');
    assert.deepEqual([s.dir,s.actor,s.due],[1,0,1]);assert.deepEqual(ids(s.deck),deck);
    assert.deepEqual(s.p.map(p=>types(p.h)),[['fish'],['leaf']]);
  }
});

test('published deck table agrees with every card count and each edition ceiling',()=>{
  const rows=fs.readFileSync(__dirname+'/docs/DECK-BALANCE.md','utf8').split('\n');
  for(const k of keys){
    const row=rows.find(line=>line.startsWith('|'+C[k].name+'|'));
    assert.deepEqual(row.split('|').slice(2,-1).map(Number),C[k].counts);
  }
  for(let n=2;n<=8;n++){
    const total=keys.reduce((sum,k)=>sum+count(k,n),0);
    assert.ok(total<=(n===2?32:n<=5?56:120));
    assert.equal(count('defuse',n),n+1);assert.equal(count('bomb',n),n-1);
  }
});
test('rule bot and suggestions use new powers from public or personal evidence',()=>{
  const {suggestion}=require('./dist/engine.js');
  for(const key of ['reverse','catomic','swap_tb','swap_hand']){
    const g=fixture([[key],[key,'leaf'],['fish','fish','skip']],['bomb','fish','bomb']);
    g.s.p[0].known=g.s.deck.slice(0,1);
    assert.deepEqual(suggestion(g).ids,[g.s.p[0].h[0].id]);
    g.s.actor=1;g.s.p[1].known=g.s.deck.slice(0,1);
    assert.ok(g.bot());assert.equal(g.s.pending.key,key);
    if(key==='swap_hand')assert.equal(g.s.pending.target,2);
  }
});
