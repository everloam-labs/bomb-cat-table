'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{desk,scene}=require('./player-helper.cjs'),{create,resume}=require('../dist/session.js');
const fs=require('node:fs'),vm=require('node:vm'),{join}=require('node:path');
const code=fs.readFileSync(join(__dirname,'../dist/table.js'),'utf8');
const {interval}=require('../dist/engine'),openingApi=require('../dist/opening');
const allowed=code.slice(code.indexOf('const PACE='),code.indexOf('const settings='));
const calc=code.slice(code.indexOf('function botPace('),code.indexOf('function schedule('));
const grid={interval,openingApi,STARTING:4};vm.createContext(grid);
const compute=vm.runInContext(allowed+calc+';botPace',grid);
const label=h=>h.dom.nodes.get('pace').getAttribute('aria-label');
const pref='miaoyu.3.speedChoiceR11';
const choices=h=>h.dom.nodes.get('paper').querySelectorAll('button').filter(b=>b.dataset.act==='speedChoose');
test('half-speed is directly selectable or reachable by cycling; keyboard focus survives menu rerender',()=>{
 const h=desk({snapshot:scene});
 try{
  const original=h.read(),pace=h.dom.nodes.get('pace');a.match(label(h),/1 倍.*2 倍/);
  for(const [current,next] of [[2,4],[4,.5],[.5,1],[1,2]]){
    h.click(pace);a.ok(label(h).includes('速度 '+current+' 倍'));a.ok(label(h).endsWith('到 '+next+' 倍'));
    a.deepEqual(h.read().hand,original.hand);a.deepEqual(h.read().actions,original.actions);
  }
  h.click(h.dom.nodes.get('menu'));
  a.deepEqual(choices(h).map(b=>b.dataset.speed),['0.5','1','2','4']);
  a.equal(choices(h)[1].getAttribute('aria-pressed'),'true');
  const pick=choices(h)[0];h.click(pick);a.equal(pick.isConnected,false);
  a.equal(choices(h)[0].getAttribute('aria-pressed'),'true');
  a.equal(h.dom.doc.activeElement,choices(h)[0]);a.match(label(h),/0\.5 倍.*1 倍/);
  h.ok('panel',{mode:'close'});a.match(label(h),/0\.5 倍/);
  a.deepEqual(h.read().hand,original.hand);a.deepEqual(h.read().actions,original.actions);
  h.ok('restart',{players:4,confirm:true});h.settled();a.match(label(h),/0\.5 倍/);
 }finally{h.stop()}
});
test('0.5, 1, 2 and 4 restore as preferences with real legacy saves; invalid string resets to default',()=>{
 for(const [value,expected] of [[.5,.5],[1,1],[2,2],[4,4],['0.5',1],[null,1],[0,1]]){
  for(const version of [2,3,4]){
   const seed=resume(JSON.stringify({v:version,n:4,seed:29,moves:[]})).snapshot();
   const h=desk({snapshot:seed,preferences:{[pref]:JSON.stringify(value)}});
   try{
    a.ok(label(h).includes('速度 '+expected+' 倍'));
    a.equal(h.read().hand.length,version===2?8:4);
    a.equal(h.read().actorSeat,1);a.ok(h.read().actions.includes('miao_draw'));
   }finally{h.stop()}
  }
 }
});
test('half-speed doubles visible computer beats versus normal but never hidden passes, waiting for you or legacy speeds',()=>{
 for(const openingHand of [4,8])for(const alive of [true,false])for(const mode of ['play','draw','out','nope','attack','defuse','insert']){
  const s={p:[{alive}],openingHand,phase:'turn',event:{mode,faces:['favor']}};
  a.equal(compute(s,.5,true),compute(s,1,true)*2,mode);
  a.equal(compute(s,.5,false),compute(s,1,false),mode);
  for(const old of [2,4])a.equal(compute(s,old,true),interval(s,old,true),mode);
  const next={...s,phase:'reaction',pending:{order:[1,0,2]}};
  a.equal(compute(next,.5,true),compute(next,1,true),mode);
 }
});
test('actual next computer action is held twice as long; your draw flip remains 299 ms with the same guard',()=>{
 let s;
 for(let seed=1;seed<100;seed++){const t=create(4,seed);if(t.s.deck[0].type!=='bomb'){s=t.snapshot();break}}
 for(const [rate,w] of [[1,1050],[.5,2100]]){
  const h=desk({snapshot:s,rate,reduced:false});
  try{
   const out=h.ok('draw'), flight=h.dom.frames.find(f=>f.element.includes('draw-receive'));a.equal(flight.duration,299);
   a.equal(out.actorSeat,2);
   h.clock.tick(299);const afterFlip=h.read();a.match(afterFlip.message,/你摸到/);
   h.clock.tick(w-300);a.equal(h.read().revision,afterFlip.revision);
   h.clock.tick(1);a.notEqual(h.read().revision,afterFlip.revision);
   a.equal(h.read().actorSeat,3);a.match(h.read().message,/团子摸了一张牌/);
  }finally{h.stop()}
 }
});
