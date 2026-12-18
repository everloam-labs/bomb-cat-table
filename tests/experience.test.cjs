'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {desk,find}=require('./player-helper.cjs');
const {C}=require('../dist/engine.js');
const old=(n,seed)=>require('../dist/session.js').resume(JSON.stringify({v:2,n,seed,moves:[]}));
const cleanBoard=v=>{
  const allowed=['ok','session','revision','protocol','players','turn','phase','dialog','blocked','actorSeat','humanSeat','alive','hand',
    'opponents','remaining','bombs','message','recent','lastPlay','selected','selection','targets','choosingTarget','targetSeat',
    'requestName','fiveAvailable','actions','panels','requestNames','due','knownCount','reaction','giveTo','placement','detail','reveal','stagedOrder','result'];
  assert.ok(Object.keys(v).every(k=>allowed.includes(k)));
  assert.ok(v.recent.length>0&&v.recent.length<=5);assert.equal(v.message,v.recent[0].message);
  assert.equal(new Set(v.recent.map(x=>x.mark)).size,v.recent.length);
  for(const row of v.recent){
    assert.deepEqual(Object.keys(row).sort(),['mark','message','turn']);
    assert.ok(typeof row.mark==='string'&&row.mark.length<=40&&row.mark.length);
    assert.ok(Number.isInteger(row.turn)&&row.turn<=v.turn);
  }
  for(const p of v.opponents)assert.deepEqual(Object.keys(p).sort(),['alive','count','name','seat']);
  for(const c of v.hand)assert.deepEqual(Object.keys(c).sort(),['effect','name','selected','slot']);
  assert.doesNotMatch(JSON.stringify(v),/"(?:deck|seed|privateType|rng|log|snapshot|pending|cursor|serial|id|debug|chain|known|discard)"\s*:/);
  if(!['order','memory'].includes(v.dialog))assert.equal('reveal' in v,false);
};
function sameAfter(h,command,options,expected){
  const before=h.read(),html=h.dom.nodes.get('commands').innerHTML;
  const r=h.act(command,options,before);assert.equal(r.ok,false);
  if(expected)assert.equal(r.error.code,expected);
  assert.deepEqual(h.read(),before);assert.equal(h.dom.nodes.get('commands').innerHTML,html);
}
test('all eleven real actions register once; no direct engine access or synthetic state mutation on reads',()=>{
  const h=desk(),tools=h.player.list(),first=h.read();
  assert.equal(tools.length,11);assert.equal(new Set(tools.map(t=>t.name)).size,11);
  assert.deepEqual(first,h.read());assert.equal(first.protocol,'miao/1');assert.equal(first.hand.length,8);
  cleanBoard(first);
  h.dom.emit('win/pageshow');assert.deepEqual(h.read(),first);assert.equal(h.player.list().length,11);
  const prior=h.dom.registry.get('miao_read_table');
  first.hand.length=0;assert.equal(h.read().hand.length,8);
  h.dom.emit('win/pagehide');assert.equal(h.player.list().length,0);
  assert.equal(prior.execute({}).error.code,'inactive');h.dom.emit('win/pageshow');assert.equal(h.player.list().length,11);
  assert.equal(h.read().session,first.session);assert.notEqual(h.read().revision,first.revision);
  assert.equal(prior.execute({}).error.code,'inactive');h.stop();
});
test('missing, throwing or rejecting browser registry never breaks ordinary pointer or keyboard flow',async()=>{
  for(const registration of ['unsupported','throw','reject']){
    const h=desk({registration});await Promise.resolve();await Promise.resolve();
    assert.equal(h.player.list().length,0);
    h.click(h.dom.nodes.get('hand').firstElementChild,'touch');
    assert.equal(h.by('commands','play').disabled,false);
    h.click(h.by('commands','play'));assert.equal(h.dom.nodes.get('targetRail').hidden,false);
    h.click(h.by('commands','cancel'));assert.equal(h.dom.nodes.get('targetRail').hidden,true);
    h.stop();
  }
});
test('reject malformed, inherited, duplicate, wrong-type, oversized and impossible requests without a side effect',()=>{
  const h=desk();
  const args=[{cards:['h1','h1']},{cards:['h1','h8']},{cards:['h1','h2','h3','h4']},{cards:['h099']},
    {cards:['h77']},{cards:[1]},{cards:[null]},{cards:new Array(2)},{cards:['h1'],seed:0},
    {cards:['h1'],targetSeat:2},{cards:'h1'},{cards:['h1 ']}];
  for(const p of args)sameAfter(h,'select',p,'invalid');
  for(const data of [null,undefined,[],Object.create({seed:1}),{more:true},JSON.parse('{"__proto__":{"cheat":1}}')])
    assert.equal(h.player.call('miao_read_table',data).error.code,'invalid');
  for(const data of [{players:'8',confirm:true},{players:3,confirm:false},{players:3},{players:9,confirm:true},{players:1,confirm:true}])
    sameAfter(h,'restart',data,'invalid');
  sameAfter(h,'panel',{mode:'detail'},'invalid');
  sameAfter(h,'panel',{mode:'detail',slot:'h40'},'invalid');
  sameAfter(h,'panel',{mode:'memory'},'unavailable');
  sameAfter(h,'play',{},'unavailable');
  sameAfter(h,'select',{cards:[]},'no_change');
  h.stop();
});
test('fixed table: observe, inspect, select, cancel, reselect, commit once, draw, automatically defuse, reinsert and continue',()=>{
  for(const targetSeat of [2,3,4]){
    const h=desk({reduced:false}),first=h.read(),requested=first.hand.find(c=>c.name===C.favor.name);
    assert.ok(requested.effect);const r=h.ok('panel',{mode:'detail',slot:requested.slot});
    assert.equal(r.detail.effect,requested.effect);assert.equal(r.dialog,'preview');
    h.ok('panel',{mode:'close'});
    const sel=h.ok('select',{cards:[requested.slot]});
    assert.deepEqual(sel.targets,[2,3,4]);assert.equal(sel.lastPlay,null);
    assert.equal(h.dom.nodes.get('hand').firstElementChild.getAttribute('aria-pressed'),'true');
    assert.equal(h.by('commands','play').disabled,false);
    sameAfter(h,'select',{cards:[requested.slot]},'no_change');
    const cancel=h.ok('select',{cards:[]});assert.deepEqual(cancel.selected,[]);assert.equal(cancel.remaining,first.remaining);
    const picked=h.ok('select',{cards:[requested.slot]});
    assert.notEqual(picked.revision,sel.revision);
    sameAfter(h,'play',{revision:sel.revision,targetSeat},'stale');
    sameAfter(h,'play',{},'invalid');
    sameAfter(h,'play',{targetSeat:1},'invalid');
    sameAfter(h,'play',{targetSeat:7},'invalid');
    sameAfter(h,'play',{targetSeat,requestName:C.defuse.name},'invalid');
    const play=h.ok('play',{targetSeat});
    assert.equal(play.hand.length,7);assert.equal(play.lastPlay.seat,1);
    assert.deepEqual(play.lastPlay.cards,[C.favor.name]);assert.equal(play.remaining,first.remaining);
    assert.ok(h.dom.frames.some(f=>f.element==='traveller face-flight'&&!f.cancelled));
    assert.match(h.dom.nodes.get('centerPlay').innerHTML,new RegExp('查看桌面牌：'+C.favor.name));
    sameAfter(h,'play',{revision:picked.revision,targetSeat},'stale');
    sameAfter(h,'draw',{},'busy');
    const gift=h.settled();
    assert.equal(gift.hand.length,8);assert.equal(gift.opponents[targetSeat-2].count,7);
    assert.equal(gift.actorSeat,1);
    const def=h.ok('draw');
    assert.equal(def.phase,'defuse');assert.equal(def.hand.length,7);
    assert.equal(def.remaining,first.remaining-1);assert.equal(def.placement.max,first.remaining);
    assert.deepEqual(def.lastPlay.cards,[C.bomb.name,C.defuse.name]);
    assert.ok(!def.hand.some(c=>c.name===C.defuse.name));cleanBoard(def);
    sameAfter(h,'draw',{revision:gift.revision},'stale');sameAfter(h,'hide',{position:1},'busy');h.settled();
    sameAfter(h,'hide',{position:0},'invalid');sameAfter(h,'hide',{position:def.placement.max+1},'invalid');
    const choose=h.ok('panel',{mode:'placement'});
    assert.equal(choose.dialog,'place');assert.ok(choose.placement.current);
    const insert=h.ok('hide',{position:choose.placement.max});
    assert.equal(insert.remaining,first.remaining);assert.equal(insert.turn,2);assert.equal(insert.actorSeat,2);
    assert.equal(insert.dialog,null);assert.equal(insert.placement,undefined);cleanBoard(insert);
    assert.equal(insert.session,first.session);
    sameAfter(h,'hide',{revision:choose.revision,position:1},'stale');h.stop();
  }
});
test('manual co-play: a fresh tap invalidates tool version, target choice must match, canceled target retains cards',()=>{
  const h=desk({rate:4}),first=h.read();
  const hand=h.dom.nodes.get('hand');
  h.click(hand.firstElementChild,'touch');
  sameAfter(h,'draw',{revision:first.revision},'stale');
  assert.deepEqual(h.read().selected,['h1']);h.click(h.by('commands','play'));
  const track=h.dom.nodes.get('targetTrack');
  assert.equal(h.dom.doc.activeElement,track.firstElementChild);
  h.click(track.firstElementChild);
  sameAfter(h,'play',{targetSeat:3},'invalid');
  assert.equal(h.read().targetSeat,2);
  const un=h.ok('panel',{mode:'cancelTarget'});assert.deepEqual(un.selected,['h1']);assert.equal(un.targetSeat,null);
  assert.equal(h.dom.doc.activeElement,h.by('commands','play'));
  h.click(h.by('commands','play'));h.click(track.firstElementChild);
  const played=h.ok('play',{targetSeat:2});assert.equal(played.hand.length,7);h.settled();
  h.click(h.by('commands','draw'),'touch');assert.equal(h.read().phase,'defuse');
  h.settled();h.click(h.by('commands','bottom'),'touch');
  assert.equal(h.read().placement.current,h.read().placement.max);
  h.click(h.by('paper','insert'),'touch');assert.equal(h.read().turn,2);h.stop();
});
test('two/three combinations, request labels, and disabled target switch use the same engine validation',()=>{
  const snapshot=find(8,h=>h.filter(t=>t==='fish').length===3);
  const h=desk({snapshot,rate:4,reduced:false}),start=h.read();
  const cards=start.hand.filter(c=>c.name===C.fish.name).map(c=>c.slot);
  assert.equal(cards.length,3);
  const pair=h.ok('select',{cards:cards.slice(0,2)});assert.equal(pair.selection.name,'对子');
  const triple=h.ok('select',{cards});
  assert.equal(triple.selection.name,'三张');assert.equal(triple.requestNames.length,16);
  assert.ok(!triple.requestNames.includes(C.bomb.name));
  for(const req of [{targetSeat:8},{targetSeat:8,requestName:C.bomb.name},{targetSeat:8,requestName:'X'}])
    sameAfter(h,'play',req,'invalid');
  const play=h.ok('play',{targetSeat:8,requestName:C.defuse.name});
  assert.equal(play.hand.length,5);assert.equal(play.lastPlay.cards.length,3);
  assert.equal(h.dom.frames.filter(f=>f.element==='traveller face-flight').length,3);cleanBoard(play);h.stop();
});
test('private peek and reorder only expose entitled cards, never after close or outside the prompt',()=>{
  for(const type of ['future','alter']){
    const snapshot=find(2,(h,s)=>h.includes(type)&&!s.p[1].h.some(c=>c.type==='nope'));
    const h=desk({snapshot});const slot=h.read().hand.find(c=>c.name===C[type].name).slot;
    h.ok('select',{cards:[slot]});h.ok('play');
    const prompt=h.settled();assert.equal(prompt.dialog,type==='future'?'memory':'order');
    assert.equal(prompt.reveal.length,3);assert.ok(!prompt.reveal.some(c=>'id'in c));
    const closed=h.ok('panel',{mode:'close'});cleanBoard(closed);assert.equal(closed.reveal,undefined);
    const reopened=h.ok('panel',{mode:type==='future'?'memory':'order'});assert.deepEqual(prompt.reveal,reopened.reveal);
    if(type==='alter'){
      for(const order of [['p1','p1','p3'],['p1'],['p1','p2','p4']])sameAfter(h,'reorder',{order},'invalid');
      const slots=['p2','p3','p1'];
      const stored=h.ok('reorder',{order:slots});cleanBoard(stored);h.settled();
      const shown=h.ok('panel',{mode:'memory'});
      assert.deepEqual(shown.reveal.map(c=>c.name),slots.map(s=>prompt.reveal.find(c=>c.slot===s).name));
    }
    h.ok('panel',{mode:'close'});cleanBoard(h.read());h.stop();
  }
});
test('only explicit restarts create new sessions; 2 through 8 seats and blind input gates',()=>{
  const h=desk();
  for(let players=2;players<=8;players++){
    const prev=h.read();const out=h.ok('restart',{players,confirm:true});
    assert.notEqual(prev.session,out.session);assert.equal(out.players,players);assert.equal(out.hand.length,4);
    assert.equal(out.opponents.length,players-1);sameAfter(h,'draw',{},'busy');h.clock.tick(40);sameAfter(h,'draw',{},'busy');
    h.settled();cleanBoard(h.read());
    sameAfter(h,'restart',{players,confirm:true,revision:prev.revision},'stale');
  }
  h.stop();
});
test('a suspended tab or a live finger bars tool commits while stale clicks after mixed input cannot draw',()=>{
  const h=desk(),stock=h.dom.nodes.get('stock'),ev={target:stock,pointerId:20,isPrimary:true};
  const before=h.read();h.dom.emit('doc/pointerdown',ev);sameAfter(h,'draw',{},'busy');
  h.dom.doc.hidden=true;h.dom.emit('doc/visibilitychange');h.clock.tick(2000);sameAfter(h,'draw',{},'busy');
  h.dom.doc.hidden=false;h.dom.emit('doc/visibilitychange');h.dom.emit('doc/pointerup',ev);h.dom.emit('doc/click',{...ev,detail:1});
  assert.equal(h.read().remaining,before.remaining);
  h.dom.emit('doc/pointerdown',ev);h.click(h.dom.nodes.get('hand').firstElementChild);
  h.dom.emit('doc/pointerup',ev);h.dom.emit('doc/click',{...ev,detail:1});
  assert.equal(h.read().remaining,before.remaining);
  h.click(stock,'touch');assert.equal(h.read().remaining,before.remaining-1);h.stop();
});

test('4× physical surprise at 201 ms: reaction endpoints match live enabled controls, stale or double actions never apply',()=>{
  const snapshot=old(2,23).snapshot();
  for(const response of ['stop','pass']){
    const h=desk({snapshot,rate:4,reduced:false}),old=h.read();
    h.ok('draw');h.clock.tick(40);
    sameAfter(h,'draw',{revision:old.revision},'stale');
    sameAfter(h,'react',{response},'busy');
    h.clock.tick(161);
    const prompt=h.read();assert.equal(prompt.phase,'reaction');
    assert.equal(prompt.blocked,null);assert.equal(prompt.reaction.name,C.target.name);
    assert.ok(prompt.actions.includes('miao_react'));assert.equal(h.by('commands','nope').disabled,false);
    sameAfter(h,'react',{response:'peek'},'invalid');
    const after=h.ok('react',{response});
    assert.equal(after.hand.length,prompt.hand.length-(response==='stop'?1:0));
    sameAfter(h,'react',{revision:prompt.revision,response},'stale');cleanBoard(after);h.stop();
  }
});
test('giving uses exactly one chosen card; private bot peek and reorder are never exported',()=>{
  const create=old;
  const h=desk({snapshot:create(2,67).snapshot(),rate:4});
  h.ok('draw');const prompt=h.settled();assert.equal(prompt.phase,'favor');assert.equal(prompt.giveTo,2);
  sameAfter(h,'give',{},'unavailable');
  sameAfter(h,'select',{cards:['h1','h2']},'invalid');
  const picked=h.ok('select',{cards:[prompt.hand[0].slot]});assert.ok(picked.actions.includes('miao_give'));
  const after=h.ok('give');assert.equal(after.hand.length,prompt.hand.length-1);cleanBoard(after);h.stop();
  for(const seed of [21,65]){
    const a=desk({snapshot:create(2,seed).snapshot(),rate:1});a.ok('draw');
    const seen=a.until(v=>v.message.includes('顶部'));
    assert.equal(seen.actorSeat,2);assert.equal(seen.reveal,undefined);assert.ok(!seen.panels.includes('memory'));
    assert.ok(!seen.actions.includes('miao_reorder'));cleanBoard(seen);a.stop();
  }
});
test('speed choice wins over seat defaults, hidden registration support degrades without detaching the game',()=>{
  const h=desk({snapshot:require('../dist/session.js').create(8,12).snapshot(),rate:1});
  h.click(h.dom.nodes.get('menu'));
  assert.match(h.dom.nodes.get('paper').innerHTML,/data-speed="1" aria-label="1 倍速" aria-pressed="true"/);
  h.ok('panel',{mode:'close'});h.ok('restart',{players:7,confirm:true});h.settled();
  h.click(h.dom.nodes.get('menu'));assert.match(h.dom.nodes.get('paper').innerHTML,/data-speed="1" aria-label="1 倍速" aria-pressed="true"/);h.stop();
});

