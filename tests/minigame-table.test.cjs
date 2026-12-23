'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const rules=require('../minigame/core/engine.js');
const {createTableController,createTableScene,eventRows,SAVE}=require('../minigame/scenes/table-scene.js');
const {createVfx}=require('../minigame/fx/vfx.js');

function harness(extra={}){
  let tick=100000,j=0;
  const jobs=new Map(),values=extra.values??new Map(),events=[],s=extra.services??{};
  const adapter={storage:{get:k=>values.get(k),set:(k,v)=>values.set(k,v),remove:k=>values.delete(k)},...extra.adapter};
  const config={adapter,services:s,now:()=>tick,arm(fn,ms){jobs.set(++j,{fn,at:tick+ms});return j},disarm:i=>jobs.delete(i)};
  const table=createTableController({...config,onChange:(...e)=>events.push(e),onLobby:r=>events.push(['lobby',r])});
  function step(){
    const next=[...jobs.entries()].sort((a,b)=>a[1].at-b[1].at)[0];assert.ok(next,'a computer/deal timer is queued');
    jobs.delete(next[0]);tick=next[1].at;next[1].fn();
  }
  return {values,events,table,step,jobs,timer:config};
}
function current(t){return t.getView().state}
function copies(types){return types.map((type,i)=>({id:i+1,type}))}
function fixture(t,{hand,deck,discard=[],phase='turn',actor=0}){
  const s=current(t);s.p[0].h=copies(hand);s.deck=copies(deck).map(x=>({...x,id:x.id+30}));s.discard=copies(discard).map(x=>({...x,id:x.id+70}));
  s.phase=phase;s.actor=actor;s.due=1;s.pending=null;
  return s;
}
function action(t,kind,ids,to=null,wanted=null){
  return t.act(kind,{ids,target:to,wanted});
}
function settle(h){
  let k=0;
  while(current(h.table).phase==='reaction'&&k++<35){
    if(h.table.canAct())h.table.act('react',{stop:false});
    else h.step();
  }
  assert.ok(k<35);
}

test('four-seat solo: opening events, play, draw, defuse and hide, one completed match, public recap',()=>{
  const h=harness(),t=h.table;t.enter({seats:4,seed:15});
  assert.equal(t.canAct(),false);
  for(let i=0;i<18&&h.jobs.size;i++)h.step();
  assert.equal(h.events.filter(([k])=>k==='deal').length,4*rules.startingHandSize);
  assert.equal(t.canAct(),true);
  assert.deepEqual(current(t).p.map(p=>p.h.length),Array(4).fill(rules.startingHandSize));
  const s=current(t),special=s.p[0].h.find(c=>rules.singles.includes(c.type)&&!rules.needsTarget(c.type));
  assert.ok(special);
  t.toggle(special.id);assert.equal(t.playSelection(),true);settle(h);
  // Push through a full match with human decisions and ordinary engine bots.
  let moves=0;
  while(s.phase!=='end'&&moves++<1200){
    if(!t.canAct()){h.step();continue}
    if(s.phase==='turn')assert.equal(t.act('draw'),true);
    else if(s.phase==='reaction')assert.equal(t.act('react',{stop:false}),true);
    else if(s.phase==='defuse')assert.equal(t.act('hide',{at:s.deck.length}),true);
    else if(s.phase==='favor')assert.equal(t.act('give',{cardId:s.p[0].h[0].id}),true);
    else if(s.phase==='alter')assert.equal(t.act('reorder',{order:s.pending.top.map(c=>c.id)}),true);
    else if(s.phase==='reclaim')assert.equal(t.act('reclaim',{discardId:t.reclaimOptions()[0].id}),true);
    else assert.fail(s.phase);
  }
  assert.equal(s.phase,'end');assert.equal(s.p.filter(p=>p.alive).length,1);
  assert.ok(t.recap().length>0);
  assert.ok(t.recap().every(row=>Object.keys(row).every(k=>['turn','seat','action','cards','effect'].includes(k))));
  assert.equal(t.finalAction('again'),true);assert.equal(current(t).n,4);
  t.leave();assert.equal(h.jobs.size,0);
});

test('real engine paths: bomb rescue, invalid insert, alter ordering, pairs, triples, five and reclaim',()=>{
  const h=harness(),t=h.table;
  t.enter({noOpening:true,seed:23});
  let s=fixture(t,{hand:['defuse','skip'],deck:['bomb','attack','bomb']});
  assert.equal(t.act('draw'),true);
  assert.equal(s.phase,'defuse');assert.equal(s.p[0].h.some(c=>c.type==='defuse'),false);
  assert.equal(t.act('hide',{at:100}),false);
  assert.equal(t.act('hide',{at:1}),true);assert.equal(s.deck[1].type,'bomb');
  t.enter({noOpening:true,seed:23});
  s=fixture(t,{hand:['alter','defuse'],deck:['bomb','attack','favor']});
  assert.equal(action(t,'play',[1]),true);settle(h);
  assert.equal(s.phase,'alter');
  const bottomToTop=[...s.pending.top].reverse().map(c=>c.id);
  assert.equal(bottomToTop.every(id=>t.order(id)),true);
  assert.equal(t.act('reorder',{order:t.getView().ordering}),true);
  assert.deepEqual(s.deck.map(c=>c.type),['favor','attack','bomb']);
  t.enter({noOpening:true,seed:24});
  s=fixture(t,{hand:['fish','fish','fish','fish','fish','shuffle','attack','favor','skip'],deck:['attack','bomb'],discard:['defuse']});
  s.p[1].h=[{id:61,type:'defuse'},{id:62,type:'skip'},{id:63,type:'defuse'}];
  [1,2].forEach(id=>t.toggle(id));assert.equal(t.selectionKey(),'pair');
  assert.equal(t.playSelection(),false);assert.equal(t.pickTarget(1),true);assert.equal(t.playSelection(),true);settle(h);
  assert.equal(current(t).phase,'steal');
  assert.equal(t.act('selectSteal',{slot:0}),true);
  assert.equal(s.p[1].h.length,3);
  assert.equal(t.act('steal',{slot:0}),true);
  assert.equal(s.p[1].h.length,2);
  [3,4,5].forEach(id=>t.toggle(id));assert.equal(t.selectionKey(),'triple');assert.equal(t.pickTarget(1),true);
  assert.equal(t.playSelection(),false);assert.equal(t.pickWanted('defuse'),true);assert.equal(t.playSelection(),true);settle(h);
  // Fixture gives the fifth distinct card after the earlier two steals.
  if(!s.p[0].h.some(c=>c.type==='defuse'))s.p[0].h.push({id:64,type:'defuse'});
  const picks=['shuffle','attack','favor','skip','defuse'].map(type=>s.p[0].h.find(c=>c.type===type).id);
  picks.forEach(id=>t.toggle(id,{five:true}));
  assert.equal(t.selectionKey(),'five');assert.equal(t.playSelection(),true);settle(h);
  assert.equal(s.phase,'reclaim');assert.ok(t.reclaimOptions().some(c=>c.id===71));
  assert.equal(t.act('reclaim',{discardId:71}),true);assert.equal(s.phase,'turn');assert.ok(s.p[0].h.some(c=>c.id===71));
  t.leave();
});

test('singleplayer reopens exact session under the same storage after exit',()=>{
  const a=harness();a.table.enter({noOpening:true,seed:37,seats:4});
  assert.equal(a.table.act('draw'),true);
  const aState=JSON.parse(JSON.stringify(current(a.table)));a.table.leave();
  const b=harness({values:a.values});assert.ok(b.values.get(SAVE));assert.equal(b.table.canResume(),true);
  b.table.enter({restore:true,noOpening:true});
  assert.deepEqual(current(b.table),aState);b.table.leave();
});

test('authoritative room protocol: private selection, pending dedupe, reaction ID, emote, reconnect, finish controls',()=>{
  const sent=[];let listener,refreshed=0,room;
  const online={
    subscribe(l){listener=l;return ()=>{listener=null}},
    getSnapshot:()=>room,act:(action,payload)=>{sent.push([action,payload]);return true},
    send:msg=>{sent.push(msg);return true},refresh:()=>{refreshed++;return true}
  };
  const h=harness({services:{online}}),t=h.table;
  const base={type:'room',code:'ABCD',phase:'play',isHost:true,state:{
    roundId:'round-one',n:2,p:[{alive:true,h:copies(['favor','nope'])},{name:'猫友',alive:true,h:[{id:-1,type:'hidden'}]}],
    phase:'turn',actor:0,deck:[null,null],discard:[],serial:1,turn:1,serverNow:100000,dead:[],log:[]
  }};
  room=base;t.enter({mode:'online',room:base});
  assert.ok(t.canAct());t.toggle(1);assert.equal(t.playSelection(),false);
  assert.equal(t.pickTarget(1),true);assert.equal(t.playSelection(),true);assert.equal(t.act('draw'),false);
  assert.deepEqual(sent.pop(),['play',{ids:[1],target:1,wanted:null}]);
  listener.onRoom({...base,state:{...base.state,phase:'reaction',pending:{title:'攻击'},canReact:true,reactionId:4,reactionEndsAt:104000,serial:2}});
  assert.equal(t.act('react',{stop:true}),true);assert.deepEqual(sent.pop(),['react',{stop:true,reactionId:4}]);
  assert.equal(t.useEmote('cool'),true);assert.deepEqual(sent.pop(),{type:'emote',emoteId:'cool'});
  t.setVisible(false);t.setVisible(true);assert.equal(refreshed,1);assert.equal(t.act('draw'),false);
  listener.onRoom({...base,state:{...base.state,serial:3}});
  assert.equal(t.act('draw'),true);assert.deepEqual(sent.pop(),['draw',{}]);
  listener.onRoom({...base,state:{...base.state,serial:4,phase:'end',winner:0,dead:[1],
    aiTrace:[{phase:'turn',seatName:'猫友',thought:'稳一手先摸牌',decision:'摸牌',quip:'哈哈别炸我',ms:1}],
    deck:[{type:'bomb',id:88}],pending:{top:[{type:'bomb',id:79}]},
    p:[base.state.p[0],{name:'猫友',alive:true,h:[{id:74,type:'defuse'}],known:[{id:75,type:'bomb'}]}],
    speech:{id:9,seat:1,text:'哈哈别炸我'},log:[{who:1,turn:3,mode:'draw',privateType:'defuse',text:'猫友摸了一张牌'}]}});
  assert.equal(t.finalAction('again'),true);assert.deepEqual(sent.pop(),{type:'start'});
  assert.equal(t.finalAction('lobby'),true);assert.deepEqual(sent.pop(),{type:'backToLobby'});
  assert.deepEqual(t.recap(),[{turn:3,seat:'猫友',action:'摸牌',effect:'摸牌结束当前一回合'}]);
  assert.equal(t.aiTrace().length,1);assert.equal(t.aiTrace()[0].thought,'稳一手先摸牌');
  const cleaned=t.getView();
  assert.equal(cleaned.state.speech.text,'哈哈别炸我');
  assert.deepEqual(cleaned.state.deck,[null]);
  assert.deepEqual(cleaned.state.p[1].h,[{type:'hidden'}]);assert.deepEqual(cleaned.state.p[1].known,[]);
  assert.equal(cleaned.state.log[0].privateType,undefined);
  listener.onRoom({...base,phase:'lobby',state:null});assert.equal(h.events.at(-1)[0],'lobby');
  t.leave();assert.equal(listener,null);
});

function context(){
  return new Proxy({},{get(o,k){return o[k]??(()=>{})},set(o,k,v){o[k]=v;return true}});
}
test('VFX uses bounded active effects, expires and clears on reduced motion',()=>{
  const f=createVfx({limit:3}),r={x:0,y:0,width:20,height:30},ctx=context();let drawn=0;
  for(let i=0;i<8;i++)f.emit('deal',100+i,{from:r,to:r,back:true});
  assert.equal(f.size,3);assert.equal(f.draw(ctx,143,()=>drawn++),true);assert.equal(drawn,3);
  assert.equal(f.draw(ctx,501),false);assert.equal(f.size,0);
  f.emit('out',501,{rect:r});f.setReduced(true);assert.equal(f.emit('nope',502,{rect:r}),false);assert.equal(f.size,0);
});

test('visible table interaction routes legal up-swipe, rejects outside drops and reuses the codex',()=>{
  const h=harness(),t=h.table;
  const ctx=context(),canvas={getContext:()=>ctx},storage={get:()=>null,set:()=>{}},r=(x,y,width,height)=>({x,y,width,height});
  const mockInput={state:{},setZones(xs){this.zones=xs},cancel(){},tick(){return false}};
  const env={adapter:{storage},manager:{go(){},invalidate(){}},services:{canvas,ctx,input:mockInput,assets:{imageFor:()=>null}}};
  const scene=createTableScene(env,{
    manifest:{}, now:()=>100000, timer:{arm:h.timer.arm,disarm:h.timer.disarm}, assets:{createAssetPool:()=>env.services.assets},
    layout:{computeLayout:()=>({width:375,height:667,dpr:1,safe:r(0,0,375,667),header:r(7,10,274,46),table:{
      opponents:r(7,80,356,70),arena:r(7,160,356,240),actions:r(7,405,356,70),hand:r(7,485,356,160)}})},
    components:{drawCard(){},drawButton(){},drawAvatar(){},drawToast(){},drawModal(){return {panel:r(5,40,360,470),body:r(12,90,345,345),footer:r(12,440,345,60),close:r(310,45,44,44)};}},
    codex:{createCodexModal(){return {render(_ctx,_r,_assets,z){z.push({id:'codex-cards',rect:r(10,10,200,200)});}}}}
  });
  scene.enter({noOpening:true,seed:15});
  const s=fixture(scene.table,{hand:['skip','defuse','fish','favor'],deck:['bomb','attack']});
  scene.render(1);
  const card=mockInput.zones.find(z=>z.id==='hand-1');
  assert.equal(card.onSwipe({x:200,y:635}),false);assert.equal(s.phase,'turn');
  assert.equal(card.onSwipe({x:200,y:230}),true);assert.equal(s.phase,'reaction');
  scene.render(2);mockInput.zones.find(z=>z.id==='menu').onTap();
  scene.render(3);mockInput.zones.find(z=>z.id==='modal-item-0').onTap();
  scene.render(4);assert.ok(mockInput.zones.some(z=>z.id==='codex-cards'));
  scene.exit();
});

test('actual #12 game shell boots #14 lobby and real #13 components into #15 table',()=>{
  const gradient={addColorStop(){}},labels=[],ctx=context();
  ctx.measureText=v=>({width:String(v).length*9});ctx.createLinearGradient=ctx.createRadialGradient=()=>gradient;
  ctx.fillText=label=>labels.push(String(label));const values=new Map();
  const canvas={getContext:()=>ctx};let startCount=0;
  const original=global.wx;
  try{
    const file=require.resolve('../minigame/game.js');
    // Load without boot side effect, then execute explicitly with injected wx.
    delete global.wx;const {boot}=require(file);
    // createAdapter's default reads wx at boot, not module load.
    global.wx={createCanvas:()=>canvas,createImage:()=>null,request(o){o.fail?.(new Error('offline fixture'));return {abort(){}}},getSystemInfoSync:()=>({windowWidth:375,windowHeight:667,pixelRatio:2}),
      getMenuButtonBoundingClientRect:()=>({left:283,top:24,width:85,height:30}),getStorageSync:k=>values.get(k),setStorageSync:(k,v)=>values.set(k,v),
      onTouchStart(){startCount++},offTouchStart(){startCount--}};
    const app=boot();
    try{
      assert.equal(app.manager.currentName,'lobby');assert.equal(startCount,1);
      app.manager.render(Date.now());assert.ok(labels.includes('炸弹猫')&&labels.includes('亮境工坊 · 免登录即玩'));
      assert.ok(app.manager.go('table',{mode:'solo',seats:4,noOpening:true,seed:15}));
      app.manager.render(Date.now());
      assert.equal(startCount,1,'table reuses the sole app-level touch router');
      assert.equal(canvas.width,750);
      assert.equal(app.manager.current.table.getView().state.p[0].h.length,4);
      assert.ok(!labels.includes('牌谱'));assert.ok(labels.includes('摸牌'));
    }finally{app.destroy();assert.equal(startCount,0);}
  }finally{if(original===undefined)delete global.wx;else global.wx=original;}
});

test('AI uses only a legal model selection within a bounded beat; no late duplicate move',async()=>{
  const requests=[];
  const h=harness({services:{ai:{decide(payload){return new Promise(resolve=>requests.push({payload,resolve}))}}}}),
    t=h.table,flush=()=>new Promise(ok=>setImmediate(ok));
  t.enter({seats:4,seed:17,noOpening:true,aiEnabled:true});
  const state=current(t);
  const safe=state.deck.findIndex(c=>c.type!=='bomb');
  [state.deck[0],state.deck[safe]]=[state.deck[safe],state.deck[0]];
  assert.equal(t.act('draw'),true);
  const serial=state.serial;
  await flush();
  assert.equal(requests.length,1);
  assert.ok(requests[0].payload.legalActions.length>0);
  assert.ok(requests[0].payload.publicPlayers.every(p=>!Object.hasOwn(p,'h')));
  h.step();assert.equal(state.serial,serial,'ordinary beat can make room for pending optional AI');
  requests[0].resolve({actionIndex:0,quip:'on purpose unsafe raw message'});await flush();
  h.step();assert.ok(state.serial>serial);
  assert.ok(eventRows(state,{bots:true}).every(e=>!JSON.stringify(e).includes('unsafe raw')));
  t.leave();
  await flush();
  const after=state.serial;
  requests.slice(1).forEach(req=>req.resolve({actionIndex:0}));
  assert.equal(state.serial,after);assert.equal(h.jobs.size,0);
});

test('five-card selection rejects duplicates and overflow without losing the choice',()=>{
  const {table,events}=harness();
  table.enter({noOpening:true});
  fixture(table,{hand:['fish','fish','skip','favor','attack','nope','defuse'],deck:['bomb']});
  const pick=id=>table.toggle(id,{five:true});
  assert.ok(pick(1));assert.equal(pick(2),false);
  assert.deepEqual(events.at(-1),['notice','五种牌不能重复牌名']);
  [3,4,5,6].forEach(id=>assert.ok(pick(id)));
  assert.equal(pick(7),false);
  assert.deepEqual(events.at(-1),['notice','已选满 5 张，可出牌或先取消一张']);
  assert.deepEqual(table.getView().selected,[1,3,4,5,6]);
  table.leave();
});

test('six illustrated cards scroll, preserve three picks, inspect the public pile and exit spectating',()=>{
  const h=harness(),cards=[],messages=[],moves=[],ctx=context();
  const labels=[];
  ctx.measureText=value=>({width:Array.from(value).length*15});
  ctx.fillText=value=>labels.push(String(value));
  const input={state:{},setZones(z){this.zones=z}};
  const zone=id=>input.zones.find(z=>z.id===id);
  const scene=createTableScene({
    adapter:h.timer.adapter,manager:{invalidate(){},go:name=>moves.push(name)},
    services:{ctx,canvas:{getContext:()=>ctx},input,assets:{imageFor:()=>null}}
  },{timer:h.timer,components:{
    drawCard:(_ctx,r,o)=>cards.push({r,o}),drawButton(){},drawAvatar(){},
    drawToast:(_ctx,_r,o)=>messages.push(o.message),
    drawModal:require('../minigame/ui/components/modal.js').drawModal
  }});
  scene.enter({noOpening:true,seats:5});
  scene.resize({width:390,height:844,menuButton:{left:296,top:8,width:87,height:32}});
  const s=fixture(scene.table,{hand:['skip','fish','fish','fish','favor','nope'],deck:['bomb']});
  s.face={turn:s.turn,who:1,faces:['bomb'],mode:'defuse'};
  scene.render();
  assert.ok(zone('menu').rect.x+44<=296-45);
  assert.ok(zone('history').rect.x<zone('menu').rect.x);
  assert.ok(zone('expand')&&zone('hand-1').scrollMax()>0);
  const hand=cards.filter(c=>c.r.y>650);
  assert.equal(hand.length,6);
  assert.ok(hand.every(c=>!c.o.indexOnly));
  assert.ok(hand[1].r.x-hand[0].r.x>=58);
  assert.ok(!cards.some(c=>c.r.width===44&&c.r.height===62));
  assert.ok(cards.some(c=>c.o.type==='bomb'&&c.r.x>195));
  zone('hand-1').onScroll(25);scene.render();
  assert.equal(zone('hand-1').scrollOffset(),25);
  for(const id of [1,2,3,4]){zone('hand-'+id).onTap();scene.render()}
  assert.deepEqual(scene.table.getView().selected,[1,2,3]);
  assert.equal(messages.at(-1),'常规最多选 3 张，先取消一张再选（凑五种请点右侧「凑五种」）');
  cards.length=0;labels.length=0;
  zone('discard').onTap();scene.render();
  assert.ok(cards.some(c=>c.o.type==='bomb'&&c.r.height>138), 'detail enlarges the public card');
  assert.ok(labels.join('').includes(rules.C.bomb.note),'full codex rules are readable at the table');
  zone('close').onTap();
  s.p[0].alive=false;s.actor=1;scene.render();
  assert.ok(zone('spectator-home'));
  zone('spectator-again').onTap();
  assert.equal(current(scene.table).n,5);assert.ok(current(scene.table).p[0].alive);
  current(scene.table).p[0].alive=false;scene.render();zone('spectator-home').onTap();
  assert.deepEqual(moves,['lobby']);scene.exit();
});

test('online spectator leaves explicitly and both controls clear the native game center',()=>{
  const h=harness(),ctx=context(),actions=[];
  const input={state:{},setZones(z){this.zones=z}};
  const zone=id=>input.zones.find(z=>z.id===id);
  const online={disconnect:opts=>actions.push(opts)};
  const scene=createTableScene({adapter:h.timer.adapter,manager:{invalidate(){},go:name=>actions.push(name)},
    services:{online,ctx,canvas:{getContext:()=>ctx},input,assets:{imageFor:()=>null}}});
  scene.enter({mode:'online',room:{code:'8421',phase:'play',state:{
    roundId:'observer',n:3,turn:3,actor:1,phase:'turn',serial:3,deck:[],discard:[],
    p:[{alive:false,h:[]},{alive:true,h:[]},{alive:true,h:[]}]
  }}});
  for(const width of [320,375,390,430]){
    const left=width-99;
    scene.resize({width,height:844,menuButton:{left,top:8,width:87,height:32}});
    scene.render();
    assert.ok(zone('room').rect.x+zone('room').rect.width<=zone('history').rect.x);
    assert.ok(zone('menu').rect.x+44<=left-45);
    assert.equal(zone('spectator-again'),undefined);
  }
  zone('spectator-home').onTap();
  assert.deepEqual(actions,[{explicit:true},'lobby']);
  scene.exit();
});
