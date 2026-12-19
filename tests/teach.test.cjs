'use strict';
const t=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
const {desk,find}=require('./player-helper.cjs');
t('lobby exposes full art codex and quick guide without cluttering the start screen',()=>{
 const html=fs.readFileSync(__dirname+'/../dist/index.html','utf8');
 const lobby=html.slice(html.indexOf('id="lobby"'),html.indexOf('id="arena"'));
 a.match(lobby,/id="lobbyCodex"[^>]*data-act="codex"/);
 a.match(lobby,/id="lobbyGuide"[^>]*data-act="lobbyGuide"/);
 const h=desk({snapshot:null,reduced:true});
 try{
  h.click(h.dom.nodes.get('lobbyCodex'));
  a.equal(h.read().dialog,'codex');
  const grid=h.dom.nodes.get('paper').innerHTML;
  const cards=grid.match(/data-act="codexCard"/g)||[];
  a.equal(cards.length,21);
  for(const type of ['reverse','swap_tb','swap_hand','catomic','skip','nope']){
   a.match(grid,new RegExp('data-type="'+type+'" data-kind="action"'));
  }
  for(const type of ['wild','fish','leaf','soda','ramen','moon']){
   a.match(grid,new RegExp('data-type="'+type+'" data-kind="cat"'));
  }
  a.match(fs.readFileSync(__dirname+'/../dist/style.css','utf8'),/\.card\[data-kind=action\]/);
  const catTab=h.dom.nodes.get('paper').querySelector('[data-tab="cats"]');
  a.ok(catTab);h.click(catTab);
  a.equal((h.dom.nodes.get('paper').innerHTML.match(/data-act="codexCard"/g)||[]).length,6);
  const firstCard=h.by('paper','codexCard');a.ok(firstCard);h.click(firstCard);
  a.equal(h.read().dialog,'codexCard');
  h.click(h.by('paper','close'));
  a.equal(h.read().dialog,'codex');
  h.click(h.by('paper','close'));
  a.equal(h.read().dialog,null);
  h.click(h.dom.nodes.get('lobbyGuide'));
  a.equal(h.read().dialog,'lobbyGuide');
  const guide=h.dom.nodes.get('paper').innerHTML;
  a.match(guide,/摸牌结束回合/);a.match(guide,/炸弹.*泻火/);a.match(guide,/同名.*五种/);
  h.click(h.by('paper','close'));
  a.equal(h.read().dialog,null);
 }finally{h.stop()}
});
t('single moon cat blocked, named keyboard detail available, close and continue',()=>{
 const h=desk({snapshot:find(4,hand=>hand.includes('moon')),reduced:true});
 try{
  const before=h.read();
  const cat=before.hand.find(x=>x.name==='吞月猫');a.ok(cat);
  h.click(h.dom.nodes.get('hand').children[+cat.slot.slice(1)-1]);
  const hint=h.dom.nodes.get('hintline').innerHTML;
  a.match(hint,/吞月猫.*普通猫/);a.match(hint,/不能出：再选一张同名猫或百搭猫/);
  a.match(hint,/aria-label="牌面说明：吞月猫"/);
  a.equal(h.by('commands','play').disabled,true);
  const inspect=h.by('hintline','inspect');a.ok(inspect);h.click(inspect);
  a.equal(h.read().dialog,'preview');
  h.click(h.by('paper','close'));a.equal(h.read().dialog,null);a.equal(h.read().selected.length,1);
 }finally{h.stop()}
});
