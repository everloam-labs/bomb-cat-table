'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {desk,find}=require('./player-helper.cjs');
const {suggestion}=require('../dist/engine.js');
test('overflow keeps instructions, and accepting a suggestion only lifts cards',()=>{
  const snapshot=find(8,(_cards,s,g)=>suggestion(g).ids.length>0);
  const h=desk({snapshot,reduced:true});
  try{
    const sc=h.dom.nodes.get('scrollHand');
    sc.clientWidth=240;sc.scrollWidth=740;
    h.dom.emit('win/resize');
    assert.match(h.dom.nodes.get('hintline').innerHTML,/点牌再出.*摸牌结束回合.*左右滑看牌/s);
    const p=h.read(),hint=h.by('commands','suggest');
    assert.match(h.dom.nodes.get('commands').innerHTML,/帮我选牌/);
    h.click(hint);
    const b=h.read();assert.ok(b.selected.length>0);
    assert.equal(b.turn,p.turn);assert.equal(b.remaining,p.remaining);assert.equal(b.lastPlay,p.lastPlay);
    assert.match(h.dom.nodes.get('notice').textContent,/点「出牌」才打出/);
  }finally{h.stop()}
});
test('stock retains its count and explains target/cooldown unavailability without affecting selection',()=>{
  const scenario=find(4,hand=>hand.includes('target'));
  const h=desk({snapshot:scenario,reduced:true});
  try{
    const stock=h.dom.nodes.get('stock'),init=h.read();
    assert.equal(stock.disabled,false);assert.match(stock.getAttribute('aria-label'),new RegExp('从牌顶摸牌，还剩 '+init.remaining));
    const card=init.hand.find(c=>c.name==='指定攻击');
    h.ok('select',{cards:[card.slot]});
    h.click(h.by('commands','play'));
    assert.equal(stock.disabled,true);assert.equal(stock.getAttribute('data-unavailable'),'选目标');
    assert.match(stock.getAttribute('aria-label'),new RegExp('牌库还剩 '+init.remaining+' 张'));
    assert.equal(h.act('draw').ok,false);
    h.ok('panel',{mode:'cancelTarget'});
    assert.equal(stock.disabled,false);assert.equal(stock.getAttribute('data-unavailable'),'');
    assert.deepEqual(h.read().selected,[card.slot]);
  }finally{h.stop()}
});
