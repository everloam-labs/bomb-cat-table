'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {desk,find}=require('./player-helper.cjs');
function openOrder(){
  const h=desk({snapshot:find(4,(types,s)=>types.includes('alter')&&s.p.slice(1).every(p=>!p.h.some(c=>c.type==='nope'))),reduced:true});
  h.ok('select',{cards:[h.read().hand.find(c=>c.name==='改写未来').slot]});h.ok('play');
  h.settled();
  a.equal(h.read().dialog,'order');
  return h;
}
test('tap order is pronounced next draw; undo renumbers, reset clears, confirmation changes only full order',()=>{
  const h=openOrder();
  try{
    const before=h.read();
    const panel=h.dom.nodes.get('paper');
    const placements=()=>panel.children.filter(el=>el.dataset.act==='reorder');
    const confirm=()=>h.by('paper','rearrange');
    a.match(panel.innerHTML,/先点的牌先摸/);
    a.equal(confirm().disabled,true);
    a.equal(h.by('paper','resetOrder').disabled,true);
    h.click(placements()[2]);
    h.click(placements()[0]);
    a.equal(placements()[2].getAttribute('aria-pressed'),'true');
    a.match(placements()[2].getAttribute('aria-label'),/下次摸到/);
    a.match(placements()[0].getAttribute('aria-label'),/第 2 张/);
    a.equal(confirm().disabled,true);
    h.click(placements()[2]);
    a.match(placements()[0].getAttribute('aria-label'),/下次摸到/);
    a.match(placements()[2].getAttribute('aria-label'),/待选/);
    h.click(h.by('paper','resetOrder'));
    a.equal(h.by('paper','resetOrder').disabled,true);
    h.click(placements()[2]);h.click(placements()[1]);h.click(placements()[0]);
    a.match(panel.innerHTML,/摸牌顺序.*seqToken.*<b>1<\/b>/);
    a.equal(confirm().disabled,false);
    h.click(confirm());
    h.settled();
    const after=h.ok('panel',{mode:'memory'});
    a.deepEqual(after.reveal.map(c=>c.name),[...before.reveal].reverse().map(c=>c.name));
  }finally{h.stop()}
});
test('keep original order ignores incomplete draft and stock ratio matches existing public projection',()=>{
  const h=openOrder();
  try{
    const before=h.read(),risk=h.dom.nodes.get('risk');
    a.match(risk.innerHTML,new RegExp(before.bombs+' / '+before.remaining));
    h.click(h.by('paper','reorder'));
    h.click(h.by('paper','unchanged'));
    h.settled();
    const after=h.ok('panel',{mode:'memory'});
    a.deepEqual(after.reveal.map(c=>c.name),before.reveal.map(c=>c.name));
  }finally{h.stop()}
});
