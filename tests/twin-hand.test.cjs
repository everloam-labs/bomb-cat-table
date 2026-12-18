'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {desk}=require('./player-helper.cjs');
const {create}=require('../dist/session.js');

test('paired faces save space but keep separate targets and selections',()=>{
  const h=desk({snapshot:create(8,92).snapshot(),reduced:true});
  try{
    const rail=h.dom.nodes.get('scrollHand'),hand=h.dom.nodes.get('hand');
    rail.clientWidth=370;
    h.dom.emit('win/resize');
    const [single,first,second]=hand.children;
    assert.equal(hand.children.length,4);
    assert.equal(rail.classList.contains('overflowing'),false);
    assert.ok(first.classList.contains('twin-head'));
    assert.ok(second.classList.contains('twin-card'));
    assert.equal(first.dataset.twinCount,'2');
    assert.equal(second.dataset.twinCount,'2');
    assert.notEqual(first.dataset.id,second.dataset.id);
    const step=second.offsetLeft-first.offsetLeft;
    assert.ok(step>=44&&step<first.offsetLeft-single.offsetLeft);
    h.click(first);
    assert.equal(h.read().selected.length,1);
    h.click(second);
    assert.equal(h.read().selected.length,2);
    assert.equal(h.by('commands','play').disabled,false);
  }finally{h.stop()}
});
