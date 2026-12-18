'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {desk}=require('./player-helper.cjs');
const {create}=require('../dist/session.js');
const {C}=require('../dist/engine.js');

for(const [seed,type,count] of [[1,'favor',1],[14,'target',1],[99,'fish',2],[1988,'fish',3]]){
  test('last opponent is preselected but cancel and explicit confirmation remain: '+type+' ×'+count,t=>{
    const h=desk({snapshot:create(2,seed).snapshot()});t.after(h.stop);
    const start=h.read(),cards=start.hand.filter(c=>c.name===C[type].name).map(c=>c.slot);
    assert.equal(cards.length,count);
    h.ok('select',{cards});
    const click=act=>h.click(h.by('commands',act),'touch');
    click('play');
    const sole=h.by('targetTrack','aim');
    assert.equal(sole.getAttribute('aria-pressed'),'true');
    assert.equal(h.read().targetSeat,2);
    assert.equal(h.read().lastPlay,null);
    assert.equal(h.by('commands',count===3?'wanted':'commit').disabled,false);
    click('cancel');
    assert.equal(h.read().targetSeat,null);assert.deepEqual(h.read().selected,cards);
    assert.equal(h.read().hand.length,start.hand.length);assert.equal(h.read().lastPlay,null);
    click('play');
    if(count===3){
      assert.equal(h.by('commands','commit'),undefined);
      click('wanted');
      h.click(h.by('paper','request'),'touch');
      assert.equal(h.read().requestName,C.defuse.name);
      assert.equal(h.read().lastPlay,null);
    }
    click('commit');
    assert.equal(h.read().hand.length,start.hand.length-count);
    assert.equal(h.read().phase,'reaction');
    assert.doesNotMatch(h.dom.nodes.get('current').textContent,/\d+s/);
  });
}

test('actual solo pair identifies the lost card and closes the gap without blocking the hand',t=>{
  const h=desk({snapshot:create(2,3241).snapshot(),reduced:false});t.after(h.stop);
  h.ok('draw');
  h.until(v=>v.message.includes('从你拿到'));
  const strip=h.dom.nodes.get('arena').querySelector('.theftStrip');
  assert.match(strip.textContent,/团子成对偷走了你的「洗牌」/);
  assert.ok(strip.innerHTML.includes(C.shuffle.color));
  assert.match(h.dom.nodes.get('opponents').innerHTML,/偷走你的「洗牌」/);
  assert.ok(h.dom.frames.some(f=>f.duration===180&&f.delay===48&&f.element.includes('card')));
  h.clock.tick(2399);assert.equal(strip.isConnected,true);
  h.clock.tick(1);assert.equal(strip.isConnected,false);
});

test('slap and ring start at hand contact across speeds and cancel on backgrounding',t=>{
  for(const rate of [.5,1,2,4]){
    const h=desk({snapshot:create(2,4).snapshot(),rate,reduced:false});t.after(h.stop);
    const pile=h.dom.nodes.get('centerPlay'),layer=h.dom.nodes.get('motions');
    h.click(h.by('hand','pick'),'touch');h.click(h.by('commands','play'),'touch');
    const flight=h.dom.frames.find(f=>f.element.includes('table-throw'));
    assert.ok(flight);
    const at=flight.duration*(flight.duration<185?.77:.79);
    h.clock.tick(Math.floor(at));
    assert.ok(!pile.classList.contains('pile-slap'));assert.equal(layer.querySelector('.vfx-land-ring'),null);
    h.clock.tick(1);
    assert.ok(pile.classList.contains('pile-slap'));assert.ok(layer.querySelector('.vfx-land-ring'));
    assert.equal(layer.querySelector('.vfx-sparks'),null);
  }
  for(const reduced of [true,false]){
    const h=desk({snapshot:create(2,4).snapshot(),reduced});t.after(h.stop);
    h.click(h.by('hand','pick'),'touch');h.click(h.by('commands','play'),'touch');
    if(!reduced)h.dom.emit('win/pagehide');
    h.clock.tick(245);
    assert.ok(!h.dom.nodes.get('centerPlay').classList.contains('pile-slap'));
    assert.equal(h.dom.nodes.get('motions').children.length,0);
  }
});

test('menu exposes three independent audio tracks and preserves the other sliders on toggle',t=>{
  const h=desk();t.after(h.stop);
  h.click(h.dom.nodes.get('menu'));
  const paper=h.dom.nodes.get('paper'),tracks=()=>paper.querySelectorAll('input');
  assert.deepEqual(tracks().map(x=>x.dataset.track),['sound','voice','bgm']);
  assert.deepEqual(tracks().map(x=>x.getAttribute('value')),['100','85','24']);
  for(const [i,target] of tracks().entries()){
    target.value=String(10+i*20);h.dom.emit('paper/input',{target});
  }
  for(const id of ['voice','sound','bgm']){
    h.click(h.by('paper',id));
    assert.equal(h.by('paper',id).getAttribute('aria-pressed'),'false');
    assert.deepEqual(tracks().map(x=>x.getAttribute('value')),['10','30','50']);
  }
});
