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

test('eight phone cards fan out before scrolling and later turns omit beginner copy',()=>{
  const g=create(2,3);
  for(let i=0;i<4;i++){assert.ok(g.draw());assert.ok(g.advanceBots())}
  const h=desk({snapshot:g.snapshot(),reduced:true});
  try{
    const rail=h.dom.nodes.get('scrollHand'),cards=h.dom.nodes.get('hand').children;
    assert.equal(cards.length,8);
    for(const card of cards)card.offsetWidth=89;
    rail.clientWidth=393;
    h.dom.emit('win/resize');
    assert.equal(rail.classList.contains('overflowing'),false);
    assert.ok(parseFloat(cards[0].style['--tilt'])<0&&parseFloat(cards[7].style['--tilt'])>0);
    assert.ok(cards[0].offsetLeft>=8&&cards[7].offsetLeft+89<=385);
    for(let i=1;i<8;i++)assert.ok(cards[i].offsetLeft-cards[i-1].offsetLeft>=38);
    rail.clientWidth=320;
    h.dom.emit('win/resize');
    assert.equal(rail.classList.contains('overflowing'),true);
    assert.equal(h.dom.nodes.get('hintline').innerHTML,'');
    h.click(cards[0]);
    assert.match(h.dom.nodes.get('hintline').innerHTML,/牌面说明/);
  }finally{h.stop()}
});

test('375px four-player fan exposes both shuffles through cancel and explicit commit',()=>{
  const h=desk({snapshot:JSON.stringify({v:2,n:4,seed:48,moves:[]}),reduced:true});
  try{
    const rail=h.dom.nodes.get('scrollHand'),cards=h.dom.nodes.get('hand').children;
    rail.clientWidth=375;
    for(const card of cards)card.offsetWidth=80;
    h.dom.emit('win/resize');
    assert.equal(cards.length,8);assert.ok(rail.classList.contains('dense'));
    const [first,second]=cards.filter(el=>el.dataset.type==='shuffle');
    assert.ok(second.classList.contains('twin-card'));
    const left=el=>el.offsetLeft+parseFloat(el.style['--push']);
    for(const cancel of [true,false]){
      h.click(first,'touch');
      assert.ok(left(first)<first.offsetLeft&&left(second)>second.offsetLeft);
      assert.ok(left(cards[cards.indexOf(second)+1])-left(second)>=44);
      assert.ok(left(cards[0])>=8&&left(cards.at(-1))+80<=367);
      h.click(second,'touch');assert.equal(h.read().selected.length,2);
      if(cancel){
        h.click(h.by('commands','clear'));assert.equal(h.read().selected.length,0);
      }
    }
    h.click(h.by('commands','play'));h.click(h.dom.nodes.get('targetTrack').firstElementChild);
    assert.equal(h.read().hand.length,8);
    h.click(h.by('commands','commit'));assert.equal(h.read().hand.length,6);
    assert.equal(rail.classList.contains('dense'),false);
  }finally{h.stop()}
});
