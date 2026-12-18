const test=require('node:test');
const assert=require('node:assert/strict');
const {toggle,sweep}=require('../dist/hand.js');
const cards=['skip','skip','skip','skip','nope','wild','fish','fish','moon'].map((type,i)=>({type,id:i+1}));
test('tap to lift/lower; unrelated card switches; max three never clears an existing triple',()=>{
  assert.deepEqual(toggle(cards,[],1),[1]);
  assert.deepEqual(toggle(cards,[1],1),[]);
  assert.deepEqual(toggle(cards,[1],2),[1,2]);
  assert.deepEqual(toggle(cards,[1,2],3),[1,2,3]);
  assert.deepEqual(toggle(cards,[1,2,3],4),[1,2,3]);
  assert.deepEqual(toggle(cards,[1,2,3],5),[5]);
  assert.deepEqual(toggle(cards,[1,2,3],2),[1,3]);
  assert.deepEqual(toggle(cards,[1],2,true),[2]); // favor hands one, never two
  assert.deepEqual(toggle(cards,[6],7),[6,7]);
  assert.deepEqual(toggle(cards,[6],5),[5]);
  assert.deepEqual(toggle(cards,[1],1,false,true),[1]); // swipe up only lifts
  assert.deepEqual(toggle(cards,[1],1000),[1]);
});
test('swipe in either direction is reversible, bounded and cannot collect unrelated cards',()=>{
  assert.deepEqual(sweep(cards,0,1),[1,2]);
  assert.deepEqual(sweep(cards,1,0),[2,1]);
  assert.deepEqual(sweep(cards,1,7),[2,3,4]);
  assert.deepEqual(sweep(cards,3,6),[4]);
  assert.deepEqual(sweep(cards,4,5),[5]);
  assert.deepEqual(sweep(cards,5,7),[6,7,8]);
  assert.deepEqual(sweep(cards,7,4),[8,7,6]);
  assert.deepEqual(sweep(cards,5,5),[6]);assert.deepEqual(sweep(cards,7,8),[8]);
});
const {measure,cap}=require('../dist/hand.js');
test('four fully separated complete cards fit narrow and ordinary phone rails',()=>{
  for(const [width,css] of [[260,64],[313,64],[467,113],[320,62],[390,99]]){
    const card=Math.min(css,cap(width)),m=measure(width,card,4);
    assert.ok(card>=44&&card+7<=m.step);
    assert.equal(m.indexed,false);assert.equal(m.overflow,false);
    assert.ok(m.pad+3*m.step+card<=width-7);
  }
});
test('every scrolling face keeps its full width and both ends stay reachable',()=>{
  for(const width of [260,281,313,320,355,365,375,390,414,430,500,700,1024]){
    for(const card of [44,48,53,64,79,99,107,113,142])for(let n=1;n<=45;n++){
      const a=measure(width,card,n);
      assert.equal(a.indexed,false);assert.equal(a.step,card+7);
      assert.ok(a.pad+card+(n-1)*a.step<=a.extent-7);
      if(a.overflow)assert.ok(a.extent-width>1);
      else assert.equal(a.extent,width);
    }
  }
});
