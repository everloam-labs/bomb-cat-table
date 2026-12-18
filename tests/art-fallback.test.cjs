'use strict';
const fs=require('node:fs'),path=require('node:path'),test=require('node:test'),assert=require('node:assert/strict');
const {desk}=require('./player-helper.cjs');
const {replay}=require('../tools/result-fixtures.cjs');
const assetRoot=path.join(__dirname,'../dist');
const files=fs.readFileSync(path.join(assetRoot,'table.js'),'utf8');
const art=JSON.parse(files.match(/const essentialArt=Object\.freeze\(([^\n]+)\);/)[1]);
const fromArt=s=>Buffer.from(s.split(',')[1],'base64');
const svg=id=>fs.readFileSync(path.join(assetRoot,'art',id+'.svg'));
test('essential art is an exact, local copy of the three original artworks',()=>{
  assert.deepEqual(Object.keys(art),['17','18','19']);
  for(const id of Object.keys(art)){
    assert.ok(art[id].startsWith('data:image/svg+xml;base64,'));
    assert.deepEqual(fromArt(art[id]),svg(id));
  }
});
test('native error capture only replaces known game artwork, once, and remembers failed art across redraw',()=>{
  const h=desk();
  const make=(key,src='art/'+key+'.svg',connected=true)=>{
    const attrs={src,alt:'角色内容'};
    let writes=0;
    return {attrs,el:{dataset:{art:key},tagName:'IMG',isConnected:connected,
      getAttribute:k=>attrs[k],setAttribute(k,v){attrs[k]=v;writes++}},writes:()=>writes};
  };
  try{
    assert.match(h.dom.nodes.get('opponents').innerHTML,/src="art\/avatar1\.svg"/);
    const failure=make('avatar1');
    h.dom.emit('doc/error',{target:failure.el});
    const data=failure.attrs.src;
    assert.match(data,/^data:image\/svg\+xml,/);
    assert.match(decodeURIComponent(data),/<svg.*<rect.*<path/);
    assert.equal(failure.attrs.alt,'角色内容');assert.equal(failure.writes(),1);
    h.dom.emit('doc/error',{target:failure.el});
    assert.equal(failure.writes(),1);
    for(const cr of [make('avatar7','art/unknown.svg'),make('avatar0',undefined,false),make('../outside'),make('3','https://example.invalid/art/3.svg')]){
      h.dom.emit('doc/error',{target:cr.el});assert.equal(cr.writes(),0);
    }
    const attack=make('3');h.dom.emit('doc/error',{target:attack.el});
    assert.match(decodeURIComponent(attack.attrs.src),/M14 2 3 14h8/);
    const before=h.read(),next=h.ok('draw');
    assert.ok(h.dom.nodes.get('opponents').innerHTML.includes(data));
    assert.equal(next.remaining,before.remaining-1);
  }finally{h.stop()}
});
test('elimination and loss settlement keep original illustration and continue/new/game controls',()=>{
  for(const n of [2,3]){
    const h=desk({snapshot:replay(n,'bad-draw'),rate:4});
    try{
      assert.equal(h.read().phase,'turn');let v=h.ok('draw');
      assert.equal(v.alive,false);
      v=h.until(x=>x.dialog==='finish'||x.dialog==='eliminated');
      const modal=h.dom.nodes.get('paper').innerHTML;
      assert.ok(modal.includes(art['19']));assert.match(modal,/再来一局/);
      if(n===3)assert.match(modal,/继续观战/);
      assert.notEqual(v.phase,'favor');
    }finally{h.stop()}
  }
});

test('winner keeps the original win artwork and independent rounds stay playable',()=>{
  const h=desk({snapshot:replay(2,'win'),rate:4});
  try{
    const result=h.until(x=>x.dialog==='finish');
    assert.equal(result.result.rank,1);
    assert.ok(h.dom.nodes.get('paper').innerHTML.includes(art['18']));
    assert.equal(h.ok('restart',{players:8,confirm:true}).players,8);
  }finally{h.stop()}
});
