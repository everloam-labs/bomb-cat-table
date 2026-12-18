const assert=require('node:assert/strict');
const {game,singles,needsTarget,cats}=require('../dist/engine.js');
const {rand,conserve}=require('./helpers.cjs');
let runs=0,maxStep=0,steps=0;
const seen={},actions={},wins={};
for(let n=2;n<=8;n++){
  wins[n]=0;
  for(let seed=1;seed<=200;seed++){
    const rng=rand(100000*n+seed),g=game(n,rng),{s}=g;let i=0;
    const pick=xs=>xs[Math.floor(rng()*xs.length)];
    while(s.phase!=='end'&&++i<1000){
      conserve(g);seen[s.phase]=(seen[s.phase]||0)+1;
      let ok;
      if(!g.humanAction())ok=g.bot();
      else if(s.phase==='turn'){
        const h=s.p[0].h,available=h.filter(c=>singles.includes(c.type)&&(!needsTarget(c.type)||g.targets(c.type).length));
        const set=cats.map(k=>h.filter(c=>c.type===k||c.type==='wild')).find(cs=>cs.length>=2);
        if(set&&g.targets('pair').length&&rng()<.34){
          const cards=set.slice(0,3);
          ok=g.play(cards.map(c=>c.id),pick(g.targets('pair')),'defuse');
        }else if(available.length&&rng()<.65){
          const c=pick(available);ok=g.play([c.id],pick(g.targets(c.type)));
        }else ok=g.draw();
      }else if(s.phase==='reaction')ok=g.react(0,rng()<.41);
      else if(s.phase==='favor')ok=g.gift(pick(s.p[0].h).id);
      else if(s.phase==='alter')ok=g.alter(s.pending.top.map(c=>c.id).reverse());
      else if(s.phase==='defuse')ok=g.insert(Math.floor(rng()*(s.deck.length+1)));
      assert.ok(ok,'unexpected blocked move: '+JSON.stringify({n,seed,i,phase:s.phase}));
      if(s.phase==='reaction')actions[s.pending.key]=(actions[s.pending.key]||0)+1;
    }
    conserve(g);assert.equal(s.phase,'end');assert.equal(s.dead.length,n-1);
    if(s.winner===0)wins[n]++;maxStep=Math.max(maxStep,i);steps+=i;runs++;
  }
}
for(const k of [...singles,'pair','triple'])assert.ok(actions[k],k);
console.log(JSON.stringify({runs,maxStep,steps,seen,actions,wins}));
