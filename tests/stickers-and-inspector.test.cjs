'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {desk,find}=require('./player-helper.cjs');
const labels={
  smug:'就这？',hurry:'快点啊',bomb:'来炸我呀',haha:'笑死我了',mercy:'跪了别打',
  watch:'暗中观察',cool:'稳如老狗',sweat:'慌得一批',nice:'骚操作!'
};

test('nine distinct transparent 96px sticker assets contain only local vector shapes',()=>{
  const dir=path.join(__dirname,'../dist/art');
  const files=fs.readdirSync(dir).filter(x=>x.startsWith('emote-')).sort();
  assert.deepEqual(files,Object.keys(labels).map(id=>'emote-'+id+'.svg').sort());
  const sources=new Set();
  for(const file of files){
    const svg=fs.readFileSync(path.join(dir,file),'utf8');
    assert.ok(Buffer.byteLength(svg)>=2048&&Buffer.byteLength(svg)<=5120,file);
    assert.match(svg,/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 96 96".*stroke="#231917".*<\/svg>\s*$/);
    assert.doesNotMatch(svg,/<(?!\/?(?:svg|g|path|circle)\b)|href=|url\(|\bon\w+=/);
    assert.ok(svg.match(/<path d="/g).length>=10);
    sources.add(svg);
  }
  assert.equal(sources.size,9);
  // Use the system XML parser where available without adding a test dependency.
  const xml=spawnSync('xmllint',['--nonet','--noout',...files],{cwd:dir,encoding:'utf8'});
  if(xml.error?.code!=='ENOENT')assert.equal(xml.status,0,xml.stderr);
});

test('sticker menu matches the whitelist, closes on selection and expires at 2200ms',t=>{
  const h=desk(),node=id=>h.dom.nodes.get(id);
  t.after(h.stop);
  h.click(node('faceBtn'));
  const menu=node('faces');
  assert.deepEqual(menu.children.map(b=>b.dataset.face),Object.keys(labels));
  for(const [id,text] of Object.entries(labels)){
    assert.ok(menu.innerHTML.includes('art/emote-'+id+'.svg'));
    assert.ok(menu.innerHTML.includes(text));
  }
  h.click(menu.children[5]);
  assert.ok(menu.hidden);
  assert.equal(node('faceBtn').getAttribute('aria-expanded'),'false');
  const pop=node('you').querySelector('.facePop');
  assert.match(pop.innerHTML,/emote-watch.svg.*暗中观察/);
  h.clock.tick(2199);assert.ok(pop.isConnected);
  h.clock.tick(1);assert.ok(!pop.isConnected);
});

test('desktop inspector tracks selection, supports keyboard and panel tools, and allows play',t=>{
  const h=desk({width:900,height:600,snapshot:find(4,hand=>hand.includes('skip'))});
  t.after(h.stop);
  const node=id=>h.dom.nodes.get(id),panel=node('cardInspector');
  const pick=type=>h.click(node('hand').children.find(c=>c.dataset.type===type));
  pick('defuse');h.click(h.by('hintline','inspect'));
  assert.ok(!panel.hidden&&!node('sheet').open);
  assert.equal(panel.getAttribute('aria-labelledby'),'inspectorTitle');
  assert.equal(h.read().detail.name,'泻火');
  pick('skip');
  assert.equal(h.read().detail.name,'跳过');
  assert.match(node('inspectorBody').innerHTML,/不用摸牌/);
  h.dom.emit('doc/keydown',{key:'Escape'});
  assert.ok(panel.hidden);assert.equal(h.read().selected.length,1);
  h.click(h.by('hintline','inspect'));h.click(node('closeInspector'));
  assert.ok(panel.hidden);
  const slot=h.read().selected[0];
  const open=h.ok('panel',{mode:'detail',slot});
  assert.equal(open.dialog,null);assert.ok(open.actions.includes('miao_draw'));
  assert.ok(open.actions.includes('miao_play'));
  h.ok('panel',{mode:'close'});assert.ok(panel.hidden);
  h.click(h.by('hintline','inspect'));
  h.click(h.by('commands','play'));
  assert.deepEqual(h.read().lastPlay.cards,['跳过']);
  assert.ok(!panel.hidden&&!node('sheet').open);
});

test('desktop inspector closes on restart and compact viewports retain dialog previews',t=>{
  for(const [width,height] of [[1440,900],[899,900],[1000,599]]){
    const h=desk({width,height});t.after(h.stop);
    const v=h.ok('panel',{mode:'detail',slot:'h1'});
    if(width<900||height<600){
      assert.equal(v.dialog,'preview');h.ok('panel',{mode:'close'});
    }else{
      assert.equal(v.dialog,null);
      h.ok('restart',{players:2,confirm:true});
      assert.ok(h.dom.nodes.get('cardInspector').hidden);
    }
  }
});
