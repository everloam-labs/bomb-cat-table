'use strict';
const t=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
const {desk,find}=require('./player-helper.cjs');
t('lobby rules stay visible without expanding or opening a modal',()=>{
 const html=fs.readFileSync(__dirname+'/../dist/index.html','utf8');
 const lobby=html.slice(html.indexOf('id="lobby"'),html.indexOf('id="arena"'));
 const quick=lobby.slice(lobby.indexOf('class="lobbyQuick"'),lobby.indexOf('</ul>'));
 a.match(quick,/摸牌结束回合/);a.match(quick,/炸弹.*泻火/);a.match(quick,/最后的玩家赢/);
 a.match(lobby,/<summary>同名牌.*五种不同牌怎么出？<\/summary>/);
 a.ok(lobby.indexOf('id="lobbyStart"')<lobby.indexOf('<details'));
 a.match(lobby,/<details class="lobbyRules"><summary>/);a.doesNotMatch(lobby,/<details[^>]+open/);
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
