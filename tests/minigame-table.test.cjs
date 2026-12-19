'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const rules=require('../minigame/core/engine.js');
const {createTableController,createTableScene,eventRows,layoutHandRail,tableChrome,sortHand,SAVE}=require('../minigame/scenes/table-scene.js');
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
    aiTrace:[{thought:'private reasoning',decision:'hidden hand',ms:1}],
    deck:[{type:'bomb',id:88}],pending:{top:[{type:'bomb',id:79}]},
    p:[base.state.p[0],{name:'猫友',alive:true,h:[{id:74,type:'defuse'}],known:[{id:75,type:'bomb'}]}],
    speech:{text:'private speech'},log:[{who:1,turn:3,mode:'draw',privateType:'defuse',text:'猫友摸了一张牌'}]}});
  assert.equal(t.finalAction('again'),true);assert.deepEqual(sent.pop(),{type:'start'});
  assert.equal(t.finalAction('lobby'),true);assert.deepEqual(sent.pop(),{type:'backToLobby'});
  assert.deepEqual(t.recap(),[{turn:3,seat:'猫友',action:'摸牌',effect:'摸牌结束当前一回合'}]);
  const cleaned=t.getView();
  assert.equal(cleaned.state.aiTrace,undefined);assert.equal(cleaned.state.speech,undefined);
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
  scene.render(3);mockInput.zones.find(z=>z.id==='menu-codex').onTap();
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
      app.manager.render(Date.now());assert.ok(labels.includes('炸弹猫'));
      let actualZones=[];const z=app.services.input.setZones;
      app.services.input.setZones=(list,key)=>{actualZones=list;z(list,key)};
      assert.ok(app.manager.go('table',{mode:'solo',seats:4,noOpening:true,seed:15}));
      app.manager.render(Date.now());
      assert.equal(startCount,1,'table reuses the sole app-level touch router');
      assert.equal(canvas.width,750);
      assert.equal(app.manager.current.table.getView().state.p[0].h.length,4);
      assert.ok(actualZones.some(x=>x.id==='history'&&x.rect.width===44));assert.ok(labels.includes('摸牌'));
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

test('portrait hand follows Web metrics: stable engine order, four readable faces, selected rise and dense scrolling',()=>{
  const cards=sortHand(copies(['defuse','skip','favor','leaf']));
  assert.deepEqual(cards.map(c=>c.type),['skip','favor','leaf','defuse']);
  for(const [width,height] of [[375,667],[390,844],[430,932]]){
    const bounds={width,height,safe:{x:0,y:27,width,height:height-56},header:{x:9,y:31,width:width-105,height:44}};
    const regions=tableChrome(bounds);
    const options={viewportWidth:width,viewportHeight:height};
    const rail=layoutHandRail(regions.hand,cards,options);
    assert.equal(rail.max,0);
    assert.equal(rail.cells.length,4);
    assert.ok(rail.width>=78&&rail.width<=99);
    assert.ok(Math.abs(rail.height/rail.width-224/154)<1e-9);
    assert.equal(rail.cells[0].angle,-5*Math.PI/180);
    assert.equal(rail.cells[3].angle,5*Math.PI/180);
    assert.ok(rail.cells[3].rect.x+rail.cells[3].rect.width<=width);
    const chosen=layoutHandRail(regions.hand,cards,{...options,selected:[cards[1].id]});
    assert.equal(chosen.cells[1].angle,0);
    assert.ok(chosen.cells[1].rect.y+17<=rail.cells[1].rect.y);
    const crowd=layoutHandRail(regions.hand,copies(Array.from({length:11},(_,i)=>rules.keys[i+2])),options);
    assert.ok(crowd.max>=44&&crowd.dense);
  }
});

function visualFixture(metrics={width:390,height:844},realInput=false,extraServices={}){
  const canvasLog=[],zones={list:[]};
  const adapterInput=realInput?require('../minigame/ui/input.js').createInput({autoLongPress:false}):null;
  const inputs={state:adapterInput?.state??{},...adapterInput,setZones(x,scope){zones.list=x;adapterInput?.setZones(x,scope)},
    cancel(){adapterInput?.cancel()},tick(time){return adapterInput?.tick(time)??false}};
  const r=(x,y,width,height)=>({x,y,width,height}),ctx=context(),clock={now:10000};
  ctx.measureText=text=>({width:String(text).length*10});
  ctx.drawImage=(img,...rect)=>canvasLog.push(['image',img.asset,rect]);
  ctx.fillText=(s,...rect)=>canvasLog.push(['text',s,rect]);
  ctx.createLinearGradient=()=>({addColorStop(){}});
  const canvas={getContext:()=>ctx},assets={imageFor(kind,id){return {asset:kind+'-'+String(id),width:128,height:128}}};
  const navigation=[];
  const scene=createTableScene({adapter:{getSystemInfo:()=>metrics,storage:{get:()=>null,set(){}}},manager:{go(...args){navigation.push(args)},invalidate(){}},
    services:{ctx,canvas,assets,input:inputs,...extraServices}},{
      manifest:{},now:()=>clock.now,timer:{arm:()=>1,disarm(){}},assets:{createAssetPool:()=>assets},
      components:{drawCard(_ctx,rect,opts){canvasLog.push(['card',opts.type,rect,opts])},drawAvatar(_ctx,rect,opts){canvasLog.push(['avatar',opts.label,rect,opts])},
        drawButton(_ctx,rect,opts){canvasLog.push(['button',opts.label,rect,opts])},drawToast(_ctx,rect,opts){canvasLog.push(['toast',opts.message,rect])},drawModal(_ctx,r,opts){return require('../minigame/ui/components/modal.js').modalLayout(r,opts)}}
    });
  const draw=()=>{canvasLog.length=0;scene.render(clock.now);return canvasLog.slice()};
  const tap=id=>{const found=zones.list.find(v=>v.id===id);assert.ok(found,id);found.onTap({x:found.rect.x,y:found.rect.y})};
  return {scene,tap,draw,canvasLog,zones,clock,inputs,navigation};
}

test('actual table scene draws original full backdrop and a Web-anchored 3-column real sticker popover, not a modal or button row',()=>{
  const f=visualFixture(),{scene}=f;scene.enter({seed:38,noOpening:true});
  let paint=f.draw();
  assert.ok(paint.some(([kind,id,rect])=>kind==='image'&&id==='bgTable-undefined'&&rect.join(',')==='0,0,390,844'));
  assert.deepEqual(paint.filter(x=>x[0]==='button').map(x=>x[1]),['摸牌']);
  assert.ok(paint.some(x=>x[0]==='avatar'&&x[1]===undefined&&x[2].width===26&&x[3].image.asset==='avatars-0'));
  const area=f.zones.list.find(x=>x.id==='faces').rect;
  assert.equal(area.width,44);
  assert.ok(Math.abs(area.x+4-40)<1&&Math.abs(area.y+4-517)<2);
  const pile=f.zones.list.find(x=>x.id==='pile').rect;
  assert.ok(Math.abs(pile.x-62)<3&&Math.abs(pile.y-257)<3);
  assert.ok(Math.abs(pile.width-116)<3&&Math.abs(pile.height-164)<3);
  f.tap('faces');paint=f.draw();
  const panel=f.zones.list.find(x=>x.id==='faces-panel').rect;
  assert.deepEqual([Math.round(panel.x),panel.width,panel.height],[10,238,244]);
  assert.ok(Math.abs(panel.y-273)<2);
  const ids=Object.keys(require('../minigame/core/ai-personas.js').faces);
  const stickers=paint.filter(x=>x[0]==='image'&&x[1].startsWith('emotes-'));
  assert.deepEqual(stickers.map(x=>x[1].slice(7)),ids);
  assert.ok(stickers.every(x=>x[2][2]===52&&x[2][3]===52));
  assert.equal(new Set(stickers.map(x=>x[2][0])).size,3);
  assert.equal(new Set(stickers.map(x=>x[2][1])).size,3);
  assert.equal(f.zones.list.some(x=>x.id==='draw'),false,'no click-through while the sticker selector is active');
  f.tap('emote-smug');f.clock.now+=300;paint=f.draw();
  assert.ok(paint.some(x=>x[0]==='image'&&x[1]==='emotes-smug'&&x[2][2]===44));
  assert.ok(paint.some(x=>x[0]==='text'&&x[1]==='就这？'));
  scene.exit();
});

test('own freshly drawn card is a full-size anonymous slot until Web-style arrival; the face then pops in',()=>{
  const f=visualFixture(),{scene}=f;scene.enter({seed:38,noOpening:true});
  const s=current(scene.table);
  const i=s.deck.findIndex(c=>c.type!=='bomb'),[fresh]=s.deck.splice(i,1);s.deck.unshift(fresh);
  const before=f.draw().filter(x=>x[0]==='card'&&x[1]===fresh.type).length;
  f.tap('draw');f.clock.now+=160;
  assert.equal(f.draw().filter(x=>x[0]==='card'&&x[1]===fresh.type).length,before);
  assert.equal(f.zones.list.some(x=>x.id==='hand-'+fresh.id),false);
  f.clock.now+=130;
  assert.ok(f.draw().filter(x=>x[0]==='card'&&x[1]===fresh.type).length>before);
  assert.ok(f.zones.list.some(x=>x.id==='hand-'+fresh.id));
  scene.exit();
});


test('portrait 375 native capsule cannot overlap the menu, history, or nondefault speed hit targets',()=>{
  const capsule={left:280,top:31,right:365,bottom:63,width:85,height:32};
  const f=visualFixture({width:375,height:667,safeArea:{left:0,top:26,right:375,bottom:646},menuButton:capsule});
  const {scene}=f;scene.enter({seed:38,noOpening:true});
  f.draw();assert.equal(f.zones.list.some(x=>x.id==='speed'),false);
  scene.table.applyPrefs({speed:.5});f.draw();
  for(const id of ['history','menu','speed']){
    const hit=f.zones.list.find(x=>x.id===id)?.rect;
    assert.ok(hit&&hit.height>=44&&hit.width>=44);
    assert.ok(hit.x+hit.width<=capsule.left||hit.y>=capsule.bottom,id+' collides with native capsule');
  }
  scene.exit();
});


test('matched first-turn Web detail, menu and history sheet bounds retain readable cards, lore and native controls',()=>{
  const f=visualFixture(), {scene}=f;scene.enter({seed:38,noOpening:true});
  const rectFor=(id)=>f.zones.list.find(z=>z.id===id)?.rect;
  const near=(value,want,tolerance=1)=>assert.ok(Math.abs(value-want)<=tolerance,value+' not near '+want);
  const panel=(expected)=>Object.values(rectFor('modal-interior')).forEach((value,i)=>near(value,expected[i]));
  assert.ok(f.draw().some(x=>x[0]==='text'&&x[1]==='出牌区'));
  const favor=current(scene.table).p[0].h.find(c=>c.type==='favor');
  f.tap('hand-'+favor.id);f.draw();
  f.tap('inspect');let paint=f.draw();
  panel([12,97,367,650]);
  const art=paint.find(x=>x[0]==='card'&&x[1]==='favor'&&x[2].width>200);
  assert.ok(art);
  near(art[2].width,244);near(art[2].y,181);
  assert.ok(paint.some(x=>x[0]==='text'&&x[1]==='“交一张出来，大家还是好猫。”'));
  assert.ok(paint.some(x=>x[0]==='text'&&x[1].includes('被索要者')));
  assert.equal(paint.find(x=>x[0]==='button'&&x[1]==='知道了')[3].variant,'cool');
  f.tap('modal-close');f.draw();
  f.tap('menu');paint=f.draw();panel([12,79,367,685]);
  near(rectFor('continue').y,696);assert.equal(rectFor('continue').height,44);
  assert.ok(['menu-speed-0.5','menu-speed-1','menu-speed-2','menu-speed-4','menu-sound','menu-effects','seats'].every(id=>rectFor(id)));
  f.tap('menu-speed-0.5');assert.equal(scene.table.getView().prefs.speed,.5);
  f.tap('menu-history');paint=f.draw();panel([12,263,367,317]);
  assert.ok(paint.some(x=>x[0]==='text'&&x[1]==='第 1 回合 · 4 人在场'));
  assert.ok(paint.some(x=>x[0]==='text'&&x[1]==='今夜集章 · 0/4'));
  assert.ok(paint.some(x=>x[0]==='text'&&x[1]==='4 人入座，3 张炸弹已混入牌库'));
  scene.exit();
});


test('capsule keepout handles missing or y-stale native metrics on both 390 and 375 and clears sheet close',()=>{
  const {createAdapter}=require('../minigame/platform/adapter.js');
  assert.equal(createAdapter({getSystemInfoSync:()=>({platform:'devtools'})}).getSystemInfo().nativeMenuExpected,true);
  assert.equal(createAdapter({getMenuButtonBoundingClientRect:()=>null}).getSystemInfo().nativeMenuExpected,true);
  for(const [width,height] of [[390,844],[375,667]]){
    const visibleCapsule={x:width-117,y:44,right:width-7,bottom:78};
    for(const menuButton of [null,{left:width-91,top:2,width:82,height:20}]){
      const f=visualFixture({width,height,nativeMenuExpected:true,menuButton});f.scene.enter({seed:38,noOpening:true});f.draw();
      for(const id of ['history','menu']){
        const r=f.zones.list.find(x=>x.id===id).rect;
        assert.ok(r.x+r.width<=visibleCapsule.x-8||r.y>=visibleCapsule.bottom+8);
        assert.ok(r.width>=44&&r.height>=44);
      }
      f.tap('menu');f.draw();
      const close=f.zones.list.find(x=>x.id==='modal-close').rect;
      assert.ok(close.y>=visibleCapsule.bottom+8);
      f.tap('modal-close');f.draw();
      f.tap('history');f.draw();
      assert.ok(f.zones.list.some(x=>x.id==='modal-close'));
      f.scene.exit();
    }
  }
});

test('normal 92%-exposed future title stays in one strip; compressed twins may wrap as on Web',()=>{
  const f=visualFixture(),{scene}=f;scene.enter({seed:38,noOpening:true});
  function drawCards(hand){
    fixture(scene.table,{hand,deck:['attack','nope']});
    return f.draw().filter(x=>x[0]==='card'&&x[1]==='future');
  }
  const [normal]=drawCards(['future','skip','fish','defuse']);
  assert.equal(normal[3].exposedWidth,undefined);
  const [twin,next]=drawCards(['future','future','fish','defuse']);
  assert.ok(twin[3].exposedWidth<twin[2].width*.85);
  assert.equal(next[3].exposedWidth,undefined);
  scene.exit();
});

test('real touch router and play VFX preserve the dragged on-screen pose at legal release',()=>{
  const f=visualFixture({width:390,height:844},true),{scene,inputs,clock}=f;scene.enter({seed:38,noOpening:true});
  fixture(scene.table,{hand:['skip','favor','fish','defuse'],deck:['attack','nope']});
  f.draw();
  const r=f.zones.list.find(x=>x.id==='hand-1').rect;
  const start={x:r.x+32,y:r.y+32,id:1,time:clock.now};
  inputs.start(start);
  clock.now+=120;
  const release={x:start.x+35,y:370,id:1,time:clock.now};
  inputs.move(release);
  const held=f.draw().filter(x=>x[0]==='card'&&x[1]==='skip').at(-1);
  assert.ok(held);assert.equal(inputs.state.drag.dx,35);
  assert.equal(inputs.end(release),true);
  assert.equal(current(scene.table).p[0].h.some(c=>c.id===1),false);
  const flying=f.draw().filter(x=>x[0]==='card'&&x[1]==='skip').at(-1);
  assert.ok(flying);
  for(const k of ['x','y','width','height'])assert.ok(Math.abs(held[2][k]-flying[2][k])<1e-8,k);
  assert.ok(Math.abs(held[3].angle-flying[3].angle)<1e-8);
  clock.now+=140;
  const forward=f.draw().filter(x=>x[0]==='card'&&x[1]==='skip').at(-1);
  assert.ok(forward[2].y<flying[2].y);
  scene.exit();
});


test('native 390 lower cluster recovers only empty safe rail; pile, upper rail and 375 stay calibrated',()=>{
  const {computeLayout}=require('../minigame/ui/layout.js');
  const metrics={width:390,height:844,safeArea:{left:0,top:49,right:390,bottom:810}};
  const b={...computeLayout(metrics),nativeMenuExpected:true};
  const current=tableChrome(b);
  const stockHandHeight=Math.min(212,.235*844);
  const baselineBottom=805,baselineY=baselineBottom-stockHandHeight;
  const reclaimed=current.hand.y-baselineY;
  assert.ok(reclaimed>=24&&reclaimed<=30);
  assert.ok(Math.abs(current.hand.y+current.hand.height-baselineBottom)<1e-9);
  assert.ok(Math.abs(current.stage.y+current.stage.height-(current.bar.y-reclaimed))<1e-9);
  const old={x:0,y:baselineY,width:390,height:stockHandHeight};
  for(const n of [4,12]){
    const options={viewportWidth:390,viewportHeight:844,selected:[2],offset:54};
    const cards=copies(Array.from({length:n},(_,i)=>rules.keys[i+2]));
    const before=layoutHandRail(old,cards,options),after=layoutHandRail(current.hand,cards,options);
    assert.equal(after.width,before.width);
    assert.equal(after.max,before.max);
    for(let i=0;i<n;i++){
      const a=after.cells[i],z=before.cells[i];
      assert.equal(a.rect.x,z.rect.x);assert.equal(a.rect.width,z.rect.width);
      assert.ok(Math.abs(a.rect.y-z.rect.y-reclaimed)<1e-9);
      const hull=a.rect.y+a.rect.height+a.rect.width/2*Math.sin(Math.abs(a.angle))+5;
      assert.ok(hull<=810-7+1e-9);
    }
  }
  for(const small of [
    {width:375,height:667,safeArea:{left:0,top:36,right:375,bottom:667},nativeMenuExpected:true},
    {width:390,height:844,safeArea:{left:0,top:49,right:390,bottom:844},nativeMenuExpected:true},
    {width:844,height:390,safeArea:{left:47,top:0,right:797,bottom:369},nativeMenuExpected:true}
  ]){
    const b={...computeLayout(small),nativeMenuExpected:small.nativeMenuExpected},r=tableChrome(b);
    assert.equal(r.hand.sizingHeight,undefined);
    assert.equal(r.hand.y+r.hand.height,small.safeArea.bottom-5);
  }
});

test('target rail stays beneath the arced mini-hand at 375 and keeps choose-confirm reachable',()=>{
  const f=visualFixture({width:375,height:667,nativeMenuExpected:true,safeArea:{left:0,top:36,right:375,bottom:667}},true);
  const {scene,inputs,clock}=f;scene.enter({seed:38,noOpening:true});f.draw();
  const hit=(id)=>{
    const r=f.zones.list.find(z=>z.id===id).rect;
    const p={x:r.x+r.width/2,y:r.y+r.height/2,id:1,time:clock.now+=25};
    assert.ok(inputs.start(p),id);assert.ok(inputs.end(p),id);
  };
  const favor=current(scene.table).p[0].h.find(c=>c.type==='favor');
  hit('hand-'+favor.id);f.draw();hit('play');
  const paint=f.draw();
  const avatars=paint.filter(([kind,name])=>kind==='avatar'&&name);
  const seats=f.zones.list.filter(v=>v.id.startsWith('target-')&&!['target-back','target-confirm'].includes(v.id));
  assert.equal(seats.length,3);
  for(const target of seats){
    assert.ok(target.rect.width>=44&&target.rect.height===44);
    for(const avatar of avatars)assert.ok(target.rect.y- (avatar[2].y+avatar[3].portraitSize+33)>=6-1e-9);
  }
  assert.equal(scene.table.getView().target,null);
  hit('target-2');f.draw();assert.equal(scene.table.getView().target,2);
  hit('target-confirm');f.draw();
  assert.equal(current(scene.table).p[0].h.some(c=>c.id===favor.id),false);
  scene.exit();
});


test('two-seat authoritative end sheet shows both original outcomes and host tap returns the same room',()=>{
  const {createRoom,createChannel}=require('../server/room-core.cjs');
  const {createOnlineClient}=require('../minigame/net/online-client.js');
  let rngState=38;
  const rng=()=>{
    let n=rngState=(rngState+0x6D2B79F5)>>>0;
    n=Math.imul(n^n>>>15,n|1);n^=n+Math.imul(n^n>>>7,n|61);
    return ((n^n>>>14)>>>0)/4294967296;
  };
  const timers={setTimeout:()=>1,setInterval:()=>1,clearTimeout(){},clearInterval(){}};
  const room=createRoom('Z5C3',{rng,scheduleTimer:timers.setTimeout,clearTimer:timers.clearTimeout,onBroadcast:()=>channel.broadcast()});
  const channel=createChannel(room);
  function participant(name){
    const memory=new Map();let openSocket;
    const adapter={storage:{get:k=>memory.get(k),set:(k,v)=>memory.set(k,v),remove:k=>memory.delete(k)},
      connectSocket(){
        let listener;
        const server=channel.connect(data=>listener({data:JSON.stringify(data)}));
        return {onOpen(fn){openSocket=fn},onMessage(fn){listener=fn},onClose(){},onError(){},
          send({data}){server.receive(JSON.parse(data))},close(){server.close()}};
      }};
    const online=createOnlineClient(adapter,{timers});
    assert.equal(online.connect({code:'Z5C3',name}),true);openSocket();return online;
  }
  const host=participant('房主'),guest=participant('回归来宾');
  try{
    assert.equal(host.send({type:'configure',maxSeats:2,fillBots:false}),true);
    assert.equal(host.send({type:'start'}),true);
    const metric={width:375,height:667,nativeMenuExpected:true,safeArea:{left:0,top:36,right:375,bottom:667}};
    const a=visualFixture(metric,true,{online:host}),b=visualFixture(metric,false,{online:guest});
    a.scene.enter({mode:'online',room:host.getSnapshot()});
    b.scene.enter({mode:'online',room:guest.getSnapshot()});
    for(let i=0;i<100&&host.getSnapshot().state.phase!=='end';i++){
      const state=host.getSnapshot().state,turn=state.actor===0?host:guest;
      assert.equal(turn.act(state.phase==='defuse'?'hide':'draw',{at:0}),true);
    }
    const end=host.getSnapshot().state;
    assert.equal(end.phase,'end');assert.equal(end.turn,10);assert.equal(end.serial,13);assert.equal(end.winner,0);
    const hostPaint=a.draw(),guestPaint=b.draw();
    for(const [f,paint,art,title,rank] of [[a,hostPaint,18,'今晚你守住了夜市！','你排第 1 名'],[b,guestPaint,19,'本局结束','你排第 2 名']]){
      assert.ok(paint.some(v=>v[0]==='image'&&v[1]==='cards-'+art));
      assert.ok(paint.some(v=>v[0]==='text'&&v[1]===title));
      assert.ok(paint.some(v=>v[0]==='text'&&v[1]===rank));
      assert.ok(['泻火','反制','巧取','守擂'].every(stamp=>paint.some(v=>v[0]==='text'&&v[1]===stamp)));
      assert.ok(paint.some(v=>v[0]==='text'&&v[1].includes('头号冤种')));
      assert.ok(f.zones.list.some(z=>z.id==='history'&&z.rect.height===44));
      assert.ok(!f.zones.list.some(z=>z.id==='recap'));
      assert.ok(!paint.some(v=>v[0]==='toast'));
    }
    const near=(got,want,tolerance=2)=>assert.ok(Math.abs(got-want)<=tolerance,got+' not near '+want);
    const panel=a.zones.list.find(z=>z.id==='modal-interior').rect;
    near(panel.x,11);near(panel.y,108);near(panel.width,353);near(panel.height,452);
    const row=a.zones.list.find(z=>z.id==='room').rect;
    near(row.x,30);near(row.y,458);assert.equal(row.height,44);
    assert.ok(!b.zones.list.some(z=>z.id==='room'||z.id==='again'||z.id==='wait'));
    assert.ok(b.zones.list.some(z=>z.id==='back'&&z.rect.height===44));
    assert.ok(guestPaint.some(v=>v[0]==='button'&&v[1]==='等待房主'&&v[3].disabled));
    const tap={x:row.x+row.width/2,y:row.y+row.height/2,id:1,time:a.clock.now};
    assert.ok(a.inputs.start(tap));assert.ok(a.inputs.end(tap));
    assert.equal(host.getSnapshot().phase,'lobby');
    assert.equal(guest.getSnapshot().phase,'lobby');
    assert.equal(host.getSnapshot().roster.length,2);
    assert.equal(host.getSnapshot().code,'Z5C3');
    assert.equal(host.getSnapshot().fillBots,false);
    assert.deepEqual(a.navigation.map(v=>[v[0],v[1].room.code]),[['lobby','Z5C3']]);
    assert.deepEqual(b.navigation.map(v=>[v[0],v[1].room.code]),[['lobby','Z5C3']]);
    a.scene.exit();b.scene.exit();
  }finally{host.disconnect();guest.disconnect();room.stopAllTimers()}
});

test('solo result keeps a mint opt-in recap only for already committed public bot actions',()=>{
  const f=visualFixture();f.scene.enter({seats:2,seed:38,noOpening:true});
  const s=fixture(f.scene.table,{hand:['skip','favor'],deck:['bomb']});
  s.log.unshift({who:1,turn:1,mode:'draw',faces:[],privateType:'bomb',text:'PRIVATE BOT THOUGHT'});
  f.draw();f.tap('draw');
  let paint=f.draw();
  assert.ok(paint.some(v=>v[0]==='button'&&v[1]==='查看 AI 公开行动复盘'&&v[3].variant==='cool'));
  f.tap('recap');paint=f.draw();
  assert.ok(!JSON.stringify(paint).includes('PRIVATE BOT THOUGHT'));
  assert.ok(!JSON.stringify(paint).includes('privateType'));
  assert.ok(paint.some(v=>v[0]==='text'&&v[1].includes('摸牌')));
  f.scene.exit();
});

test('pinned pure Web flight planning matches minigame at all supported tempos and low beats',()=>{
  const mini=require('../minigame/core/motion-plan.js'),web=require('../dist/motion.js');
  for(const speed of [1,2,4])for(const count of [1,2,3,5])for(const beat of [145,180,240,550])for(const reduced of [false,true]){
    const options={speed,count,beat,reduced,mode:'play'};
    assert.deepEqual(mini.plan(options),web.plan(options));
  }
  const sample={dx:-160,dy:60,source:{left:64,top:358,width:88,height:128,faceWidth:88,faceTilt:11},
    width:113,rest:0,duration:299};
  assert.deepEqual(mini.handThrow(sample),web.handThrow(sample));
});

test('native Skip contact and steady pose follow pinned 299ms with no handoff jump after hint collapses',()=>{
  const metrics={width:390,height:844,nativeMenuExpected:true,safeArea:{left:0,top:49,right:390,bottom:810}};
  const f=visualFixture(metrics,true),{scene,inputs,clock}=f;scene.enter({seed:38,noOpening:true});
  const s=fixture(scene.table,{hand:['skip','favor','leaf','defuse'],deck:['attack','nope']});
  const onlySkip=()=>{
    const cards=f.draw().filter(([kind,type])=>kind==='card'&&type==='skip');
    assert.equal(cards.length,1,'never draw a second copy during the same public play');
    return cards[0];
  };
  onlySkip();
  const initialPile=f.zones.list.find(z=>z.id==='pile').rect,card=f.zones.list.find(z=>z.id==='hand-1').rect;
  const start={x:card.x+32,y:card.y+32,id:1,time:clock.now};
  inputs.start(start);clock.now+=120;
  const release={x:start.x+35,y:390,id:1,time:clock.now};
  inputs.move(release);
  const held=onlySkip();assert.ok(held[3].selected);
  inputs.end(release);
  assert.equal(s.phase,'reaction');assert.equal(s.p[0].h.some(c=>c.id===1),false);
  const at=clock.now,serial=s.serial;
  function seek(ms){clock.now=at+ms;assert.equal(s.serial,serial);return onlySkip()}
  const launched=seek(0);assert.deepEqual(launched[2],held[2]);assert.equal(launched[3].angle,held[3].angle);
  const contact=seek(299*.79),flat=seek(299*.94),lastFlight=seek(298.99),rest=seek(299);
  const center=r=>[r.x+r.width/2,r.y+r.height/2];
  const [a,b]=[center(contact[2]),center(rest[2])];
  assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<=4,'canonical planar contact is within the small Web slide');
  assert.deepEqual(flat[2],rest[2]);assert.deepEqual(lastFlight[2],rest[2]);
  assert.equal(lastFlight[3].angle,rest[3].angle);
  assert.ok(Math.abs(rest[2].y-(initialPile.y+18))<1e-8,'fixture exercised the real layout shift');
  assert.equal(s.phase,'reaction','presentation did not advance or close the reaction');
  scene.exit();
});

test('reduced motion commits Skip directly at the resting pose without a transient copy',()=>{
  const f=visualFixture(),{scene,clock}=f;scene.enter({seed:38,noOpening:true});
  const s=fixture(scene.table,{hand:['skip','favor','leaf','defuse'],deck:['attack','nope']});
  scene.table.applyPrefs({reduced:true});f.draw();
  f.tap('hand-1');f.draw();f.tap('play');
  const cards=()=>f.draw().filter(([kind,type])=>kind==='card'&&type==='skip');
  const immediate=cards();assert.equal(immediate.length,1);
  clock.now+=299;assert.deepEqual(cards(),immediate);
  assert.equal(s.phase,'reaction');
  scene.exit();
});
