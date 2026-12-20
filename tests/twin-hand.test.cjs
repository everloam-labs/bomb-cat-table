'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {desk}=require('./player-helper.cjs');
const {create}=require('../dist/session.js');

test('three opponent draws update the table without restarting the local fan',t=>{
  const h=desk({snapshot:create(4,0).snapshot(),reduced:false});
  t.after(h.stop);
  const hand=h.dom.nodes.get('hand'),before=h.read();
  h.ok('draw');
  const cards=[...hand.children],slot=cards.find(el=>el.classList.contains('awaiting-face'));
  assert.equal(cards.length,before.hand.length+1);
  assert.ok(slot);
  h.until(()=>!slot.classList.contains('awaiting-face'));
  assert.ok(slot.classList.contains('fresh'));
  for(let i=1;i<=3;i++){
    const turn=h.until(v=>v.remaining===before.remaining-1-i);
    assert.equal(turn.opponents[i-1].count,before.opponents[i-1].count+1);
    assert.ok(cards.every((card,j)=>card===hand.children[j]),'opponent '+i+' replaced unchanged cards');
  }
  assert.equal(h.read().actorSeat,1);
  h.click(cards[0]);
  assert.equal(cards[0].getAttribute('aria-pressed'),'true');
  h.click(h.by('commands','clear'));
  assert.equal(cards[0].getAttribute('aria-pressed'),'false');
});

test('a revealed action keeps the same paper and controls as a dealt action',t=>{
  const h=desk({snapshot:create(4,1).snapshot(),reduced:false});
  t.after(h.stop);
  h.ok('draw');
  const slot=h.dom.nodes.get('hand').querySelector('.awaiting-face');
  assert.equal(slot.dataset.kind,undefined);
  h.until(()=>!slot.classList.contains('awaiting-face'));
  assert.equal(slot.dataset.type,'future');
  assert.equal(slot.dataset.kind,'action');
  assert.equal(slot.getAttribute('aria-disabled'),null);
});

test('paired faces save space but keep separate targets and selections',()=>{
  const h=desk({snapshot:create(8,20).snapshot(),reduced:true});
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
  const g=create(2,1);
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
      assert.ok(left(cards[cards.indexOf(second)+1])-left(second)>=48);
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

test('375×667 seven-card fan indexes full names within measured left edges',t=>{
  const g=create(2,1);
  for(let i=0;i<3;i++){assert.ok(g.draw());assert.ok(g.advanceBots())}
  const h=desk({snapshot:g.snapshot(),width:375,height:667});t.after(h.stop);
  const rail=h.dom.nodes.get('scrollHand'),cards=h.dom.nodes.get('hand').children;
  rail.clientWidth=375;
  for(const card of cards)card.offsetWidth=81;
  h.dom.emit('win/resize');
  assert.equal(cards.length,7);
  assert.equal(rail.classList.contains('overflowing'),false);
  for(const [i,card] of cards.entries()){
    assert.equal(card.classList.contains('tucked'),i<6);
    if(i===6)break;
    const width=parseFloat(card.style['--exposed']);
    assert.equal(width,cards[i+1].offsetLeft-card.offsetLeft);
    assert.ok(width>=38);
    assert.ok(h.dom.nodes.get('hand').innerHTML.includes('<span>'+h.read().hand[i].name+'</span>'));
  }
  const css=require('node:fs').readFileSync(require.resolve('../dist/style.css'),'utf8');
  assert.match(css,/\.tucked:not\(\.chosen\) \.strip\{[^}]*var\(--exposed\)[^}]*justify-content:flex-start[^}]*text-align:left/);
});

test('three labelled lanterns replay six sparks, settle and respect reduced motion',t=>{
  for(const reduced of [false,true]){
    const h=desk({snapshot:null,reduced});t.after(h.stop);
    for(const id of ['lanternLeft','lanternMiddle','lanternRight']){
      const button=h.dom.nodes.get(id);
      assert.match(button.getAttribute('aria-label'),/猫灯笼/);
      h.click(button,'touch');
      assert.equal(button.classList.contains('glowing'),!reduced);
      if(reduced)continue;
      assert.equal(button.innerHTML.match(/<i>/g).length,6);
      h.clock.tick(400);h.click(button);h.clock.tick(300);
      assert.ok(button.classList.contains('glowing'));
      h.clock.tick(350);assert.ok(!button.classList.contains('glowing'));
    }
  }
});
