'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {turn,outcome}=require('../dist/feedback.js'),{desk,find}=require('./player-helper.cjs');
const base={phase:'turn',human:true,who:'你',actor:'出牌者',alive:true};
test('names reasons without exposing which opponent has a response card',()=>{
  assert.deepEqual(turn({...base,first:true}),{tone:'ready',title:'你先手',debt:null});
  assert.equal(turn({...base,human:false,phase:'reaction',who:'团子'}).title,'等待否决回应');
  assert.equal(turn({...base,phase:'reaction'}).title,'回应：否决或放行');
  assert.equal(turn({...base,phase:'favor',actor:'乌龙'}).title,'选一张手牌交给乌龙');
  assert.equal(turn({...base,phase:'favor',human:false,who:'团子'}).title,'等团子交牌');
  assert.equal(turn({...base,phase:'defuse'}).title,'泻火成功 · 藏炸弹');
  assert.equal(turn({...base,chosen:true,target:'团子'}).title,'目标：团子');
  assert.equal(turn({...base,attacked:true,due:3}).debt,3);
});
test('highlight only actual target outcomes; gift reverses sender/receiver',()=>{
  const source={source:0,target:2};
  for(const mode of ['play','nope','cancel','note','draw','out','defuse']){
    assert.equal(outcome({mode},source),null);
  }
  for(const mode of ['attack','offer','steal']){
    assert.deepEqual(outcome({mode},source),{from:0,to:2});
    assert.equal(outcome({mode},{source:0,target:null}),null);
  }
  assert.deepEqual(outcome({mode:'gift'},source),{from:2,to:0});
});
test('feedback in actual table input flow leaves the selected target uncommitted',{timeout:3000},()=>{
  const h=desk({snapshot:find(4,types=>types.includes('favor')),reduced:true});
  try{
    const current=h.dom.nodes.get('current'),hint=h.dom.nodes.get('hintline');
    assert.match(current.innerHTML,/你先手/);
    const card=h.read().hand.find(c=>c.type==='favor'||c.name==='索要');
    assert.ok(card,JSON.stringify(h.read().hand));
    h.ok('select',{cards:[card.slot]});
    const n=h.read().hand.length;
    h.click(h.by('commands','play'));
    assert.match(current.innerHTML,/选一位对手/);
    assert.match(hint.innerHTML,/不会直接出牌/);
    h.click(h.by('targetTrack','aim'));
    assert.match(current.innerHTML,/目标：/);
    assert.equal(h.read().hand.length,n);
    h.click(h.by('commands','cancel'));
    assert.match(current.innerHTML,/你先手/);
    assert.equal(h.read().hand.length,n);
  }finally{h.stop()}
});
