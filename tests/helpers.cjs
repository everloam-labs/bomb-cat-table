const assert=require('node:assert/strict');
const {game}=require('../dist/engine.js');
function rand(seed){return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}}
function fixture(hands,deck=['skip','shuffle','fish','ramen','bomb','bomb','bomb'],rng=rand(20)){
  const g=game(hands.length,rng);let id=0;const create=type=>({type,id:++id});
  hands.forEach((h,i)=>g.s.p[i].h=h.map(create));g.s.deck=deck.map(create);
  g.use=(k,target)=>{const c=g.s.p[g.s.actor].h.find(c=>c.type===k);assert.ok(c);assert.ok(g.play([c.id],target));
    while(g.responder()!==undefined)assert.ok(g.react(g.responder(),false));assert.ok(g.resolve())};
  return g;
}
function conserve(g){
  const s=g.s,all=[...s.deck,...s.discard,...s.p.flatMap(p=>[...p.h,...p.eliminated])];
  if(s.phase==='defuse')all.push(s.pending.bomb);
  assert.equal(all.length,s.total);assert.equal(new Set(all.map(c=>c.id)).size,s.total);
  assert.equal(s.deck.filter(c=>c.type==='bomb').length+(s.phase==='defuse'?1:0),g.alive()-1);
  for(const p of s.p){
    assert.ok(!p.h.some(c=>c.type==='bomb'));
    for(let i=0;i<p.known.length;i++)assert.equal(p.known[i].id,s.deck[i].id);
    if(!p.alive)assert.equal(p.h.length,0);
  }
  if(s.phase==='end'){assert.equal(g.alive(),1);assert.ok(s.p[s.winner].alive)}
  else{assert.ok(s.p[s.actor].alive);assert.ok(s.due>=1);assert.ok(g.alive()>=2)}
}
module.exports={rand,fixture,conserve};
