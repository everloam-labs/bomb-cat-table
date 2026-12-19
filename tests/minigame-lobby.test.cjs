'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../minigame/core/engine.js');
const {createLobbyScene,lobbyGeometry}=require('../minigame/scenes/lobby-scene.js');
const {createCodexModal}=require('../minigame/scenes/codex-modal.js');
const {createGuideModal}=require('../minigame/scenes/guide-modal.js');
const {computeLayout}=require('../minigame/ui/layout.js');

function canvasMock(){
  const gradient={addColorStop(){}};
  return new Proxy({
    measureText(value){return {width:Array.from(value).length*12};},
    createLinearGradient(){return gradient;},createRadialGradient(){return gradient;}
  },{get(target,k){return k in target?target[k]:()=>{};}});
}
const wait=()=>new Promise(resolve=>setImmediate(resolve));
const sizeA={width:375,height:667,pixelRatio:2,safeArea:{left:0,top:20,width:375,height:647,right:375,bottom:667},
  menuButton:{left:283,top:24,width:85,height:30,right:368,bottom:54}};
const sizeB={width:390,height:844,pixelRatio:3,safeArea:{left:0,top:47,width:390,height:763,right:390,bottom:810},
  menuButton:{left:299,top:55,width:85,height:31,right:384,bottom:86}};
function fixture(router){
  const moves=[],calls=[],shared=[],items=new Map(),ctx=canvasMock();let zones=[],sub;
  const online={
    getSnapshot:()=>null,
    subscribe(options){sub=options;return ()=>{sub=null;};},
    async createRoom(){return {ok:true,code:'ABCD'};},
    connect(options){calls.push(['connect',options.code,options.name]);},
    disconnect(options){calls.push(['disconnect',options]);},
    send(msg){calls.push([msg.type,msg]);return true;}
  };
  const adapter={storage:{get:key=>items.get(key),set:(key,value)=>items.set(key,value)},
    shareRoom(code,name){shared.push({query:'room='+code,name});return true;}};
  const scene=createLobbyScene({adapter,manager:{go:(...args)=>moves.push(args)},services:{ctx,online,ai:{status:()=>({available:true})},input:{...router,setZones(x,scope){zones=x;router?.setZones(x,scope);}}}});
  const room={code:'ABCD',phase:'lobby',maxSeats:4,fillBots:true,isHost:true,
    roster:[{name:'玩家',avatar:0,isHost:true,kind:'human',connected:true}],state:null};
  return {scene,adapter,moves,calls,shared,room,ctx,
    begin(params){scene.enter(params);scene.resize(sizeA);scene.render();},
    emit(snapshot){sub?.onRoom(snapshot);},
    zone(id){return zones.find(x=>x.id===id);},
    tap(id){const zone=zones.find(x=>x.id===id);assert.ok(zone,id);return zone.onTap({x:zone.rect.x,y:zone.rect.y});}};
}
test('lobby defaults to 4 seats, updates the full 2–8 roster, and starts solo through the scene manager',async()=>{
  const x=fixture();x.begin();await wait();
  assert.equal(x.scene.view().mode,'solo');assert.equal(x.scene.view().seats,4);
  for(let i=2;i<=8;i++){x.tap('seats-'+i);x.scene.render();
    assert.equal(x.scene.view().button,'开始 '+i+' 人局');assert.equal(x.scene.view().roster.length,i);}
  x.tap('start-solo');
  assert.deepEqual(x.moves,[['table',{mode:'solo',seats:8,aiEnabled:true}]]);
});
test('codex lists every engine card, the six-cat category and uninterrupted detail navigation',()=>{
  const x=fixture();x.begin();x.tap('open-codex');x.scene.render();
  const codex=x.scene.getCodex();
  assert.equal(codex.view().types.length,21);assert.deepEqual(new Set(codex.view().types),new Set(engine.keys));
  x.tap('group-cats');x.scene.render();assert.equal(codex.view().types.length,6);
  const [first,second]=codex.view().types;
  x.tap('codex-card-'+first);x.scene.render();assert.equal(codex.view().detail.type,first);
  x.tap('next');x.scene.render();assert.equal(codex.view().detail.type,second);
  x.tap('prev');x.scene.render();assert.equal(codex.view().detail.type,first);
  assert.ok(codex.view().detail.quip&&codex.view().detail.note);
  x.tap('all');assert.equal(codex.view().detail,null);
});
test('guide models all three real game stages and its footer opens the full codex',()=>{
  const x=fixture();x.begin();x.tap('open-guide');x.scene.render();
  assert.deepEqual(x.scene.getGuide().steps.map(s=>s.title.match(/^\d/)[0]),['1','2','3']);
  assert.deepEqual(x.scene.getGuide().steps.map(s=>engine.C[s.type].art),[2,0,12]);
  assert.match(x.scene.getGuide().steps[0].body,/摸牌结束回合/);
  assert.match(x.scene.getGuide().steps[1].body,/自动耗泻火/);
  assert.match(x.scene.getGuide().steps[2].body,/五张不同牌/);
  x.tap('guide-codex');assert.equal(x.scene.view().modal,'codex');
  assert.equal(x.scene.getCodex().view().types.length,engine.keys.length);
});
test('room creation, waiting, WeChat invite payload and host start wait for an authoritative snapshot',async()=>{
  const x=fixture();x.begin();x.tap('mode-online');x.scene.render();
  await x.tap('create-room');
  assert.deepEqual(x.calls[0],['connect','ABCD','玩家']);
  x.emit(x.room);x.scene.render();
  assert.equal(x.scene.view().room.phase,'lobby');
  assert.equal(x.zone('open-guide'),undefined);
  x.tap('share-room');assert.deepEqual(x.shared,[{query:'room=ABCD',name:'玩家'}]);
  x.tap('start-room');
  assert.equal(x.calls.at(-1)[0],'start');assert.equal(x.moves.length,0);
  const room={...x.room,phase:'play',state:{phase:'turn'}};
  x.emit(room);assert.equal(x.moves[0][0],'table');assert.equal(x.moves[0][1].room,room);
});
test('cold and hot room invites route to waiting lobby without restarting a matching connection',()=>{
  const x=fixture();x.begin({roomCode:'ABCD'});
  assert.equal(x.scene.view().mode,'online');assert.deepEqual(x.calls[0],['connect','ABCD','玩家']);
  x.emit(x.room);assert.equal(x.scene.view().room.phase,'lobby');
  x.scene.onShow({query:{room:'abcd'}});assert.equal(x.calls.length,1);
  x.scene.onShow({query:{room:'BEEF'}});
  assert.deepEqual(x.calls.at(-1),['connect','BEEF','玩家']);
  x.emit({...x.room,code:'ABCD'});assert.equal(x.scene.view().room,null);
  x.emit({...x.room,code:'BEEF'});assert.equal(x.scene.view().room.code,'BEEF');
});
function overlap(a,b){return a.x<b.x+b.width-.01&&b.x<a.x+a.width-.01&&a.y<b.y+b.height-.01&&b.y<a.y+a.height-.01;}
for(const metric of [sizeA,sizeB])test('all main lobby controls fit and avoid overlapping at '+metric.width+'×'+metric.height,()=>{
  const x=fixture();x.begin();x.scene.resize(metric);x.scene.render();
  const expected=['mode-solo','mode-online','seats-2','seats-3','seats-4','seats-5','seats-6','seats-7','seats-8','start-solo','open-codex','open-guide'];
  const zones=x.scene.view().controls.filter(z=>expected.includes(z.id));
  assert.equal(zones.length,expected.length);
  const safe=computeLayout(metric).safe;
  const menu={x:metric.menuButton.left,y:metric.menuButton.top,width:metric.menuButton.width,height:metric.menuButton.height};
  for(let i=0;i<zones.length;i++){
    const {id,rect:a}=zones[i];
    assert.ok(a.x>=safe.x-.01&&a.y>=safe.y-.01&&a.x+a.width<=safe.x+safe.width+.01&&a.y+a.height<=safe.y+safe.height+.01,id);
    assert.ok(a.height>=44,id+' hit height');
    assert.ok(!overlap(a,menu),id+' overlaps WeChat capsule');
    for(let j=i+1;j<zones.length;j++)assert.ok(!overlap(a,zones[j].rect),id+' overlaps '+zones[j].id);
  }
});
test('codex and guide can be reused independently of the lobby',()=>{
  const ctx=canvasMock(),safe=computeLayout(sizeA).safe,zones=[];
  createCodexModal().render(ctx,safe,null,zones);assert.ok(zones.some(z=>z.id==='codex-done'));
  createGuideModal().render(ctx,safe,null,zones);assert.ok(zones.some(z=>z.id==='guide-done'));
});
test('real game shell routes cold launch and foreground room changes using one shared listener path',()=>{
  const {createGame}=require('../minigame/game.js');
  const {createAdapter}=require('../minigame/platform/adapter.js');
  const {installLobby,openInitialLobby}=require('../minigame/scenes/lobby-scene.js');
  const callbacks=new Set(),calls=[],ctx=canvasMock();
  let connected='';
  const wx={
    getLaunchOptionsSync:()=>({query:{room:'abcd'}}), getSystemInfoSync:()=>({windowWidth:375,windowHeight:667,pixelRatio:2,safeArea:sizeA.safeArea}),
    getMenuButtonBoundingClientRect:()=>sizeA.menuButton,
    createCanvas:()=>({getContext:()=>ctx}),
    onShow:f=>callbacks.add(f),offShow:f=>callbacks.delete(f)
  };
  let hostSub;
  const online={subscribe(h){hostSub=h;return ()=>{hostSub=null;};},getSnapshot:()=>null,
    connect({code}){connected=code;calls.push(code);return true;},code:()=>connected,disconnect(){connected='';}};
  const app=createGame({adapter:createAdapter(wx),services:{online,ai:{status:()=>({available:false})}},requestFrame:()=>1,cancelFrame:()=>{}});
  installLobby(app); app.manager.register('table',{}); openInitialLobby(app);
  assert.equal(app.manager.currentName,'lobby');assert.deepEqual(calls,['ABCD']);
  hostSub.onRoom({code:'ABCD',phase:'lobby',roster:[],maxSeats:4});
  for(const fn of callbacks)fn({query:{room:'ABCD'}});
  assert.deepEqual(calls,['ABCD']);
  for(const fn of callbacks)fn({query:{room:'BEEF'}});
  assert.deepEqual(calls,['ABCD','BEEF']);
  hostSub.onRoom({code:'BEEF',phase:'play',state:{phase:'turn'}});
  assert.equal(app.manager.currentName,'table');
  for(const fn of callbacks)fn({query:{room:'BEEF'}});
  assert.equal(app.manager.currentName,'table');assert.deepEqual(calls,['ABCD','BEEF']);
  for(const fn of callbacks)fn({query:{room:'CAFE'}});
  assert.equal(app.manager.currentName,'lobby');assert.deepEqual(calls,['ABCD','BEEF','CAFE']);
  app.destroy();assert.equal(callbacks.size,0);
});
test('codex scrolling reaches the final card without locking the set',()=>{
  const x=fixture();x.begin();x.tap('open-codex');x.scene.render();
  const grid=x.zone('codex-grid');assert.ok(grid.scrollMax>0);
  grid.onScroll(grid.scrollMax);x.scene.render();
  const id=engine.keys.at(-1);
  assert.ok(x.zone('codex-card-'+id));
  assert.equal(x.scene.getCodex().view().types.length,21);
  x.tap('codex-card-'+id);
  assert.equal(x.scene.getCodex().view().detail.type,id);
});

test('redraw keeps a valid touch but a codex view swap rejects an old close gesture',()=>{
  const {createInput}=require('../minigame/ui/input.js');
  const router=createInput();
  const x=fixture(router);x.begin();x.tap('open-codex');x.scene.render();
  const {rect}=x.zone('modal-close'), down={id:1,x:rect.x+10,y:rect.y+10,time:Date.now()};
  router.start(down);x.scene.getCodex().open(engine.keys[0]);x.scene.render();
  router.end({...down,time:down.time+32});
  assert.equal(x.scene.view().modal,'codex');
  assert.equal(x.scene.getCodex().view().detail.type,engine.keys[0]);
  router.start({...down,time:down.time+50});x.scene.render();
  router.end({...down,time:down.time+70});
  assert.equal(x.scene.view().modal,null);
});

for(const metric of [sizeA,sizeB])test('reference fan precedes the wood tray, dock fits, and all painted lanterns remain tappable at '+metric.width+'×'+metric.height,()=>{
  const g=lobbyGeometry(metric);const x=fixture();x.begin();x.scene.resize(metric);x.scene.render();
  assert.ok(g.hero.y+g.hero.height<g.tray.y);
  assert.ok(g.title.y>g.tray.y);
  assert.ok(g.tabs.y>g.title.y+g.title.height);
  assert.ok(g.dock.y>g.panel.y+g.panel.height);
  assert.ok(g.dock.y+g.dock.height<g.tray.y+g.tray.height);
  assert.ok(g.tray.y+g.tray.height<=g.safe.y+g.safe.height);
  for(let i=0;i<3;i++){
    const zone=x.zone('lantern-'+i);assert.ok(zone);
    assert.equal(zone.rect.width,44);assert.equal(zone.rect.height,44);
    assert.ok(!overlap(zone.rect,g.capsule));
  }
});
test('waiting-room controls follow the Web order without reintroducing its WebRTC controls',async()=>{
  const x=fixture();x.begin();x.tap('mode-online');x.scene.render();
  await x.tap('create-room');x.emit(x.room);x.scene.render();
  assert.ok(x.zone('share-room').rect.y<x.zone('room-seats-4').rect.y);
  assert.ok(x.zone('room-seats-4').rect.y<x.zone('room-ai')?.rect.y || !x.zone('room-ai'));
  assert.ok(x.zone('room-seats-4').rect.y<x.zone('start-room').rect.y);
  assert.equal(x.zone('open-guide'),undefined);
  assert.ok(!x.scene.view().controls.some(z=>/mic/.test(z.id)));
});

test('390 portrait lifts only the live fan and caption, without moving the tray or 375 layout',()=>{
  const tall=lobbyGeometry(sizeB),compact=lobbyGeometry(sizeA),x=fixture();x.begin();x.scene.resize(sizeB);x.scene.render();
  assert.equal(tall.tray.y-(tall.hero.y+tall.hero.height),38);
  assert.equal(compact.tray.y-(compact.hero.y+compact.hero.height),10);
  assert.equal(tall.tabs.y,tall.tray.y+82);
  assert.equal(tall.dock.y,tall.panel.y+195);
  assert.ok(tall.hero.y>tall.capsule.y+tall.capsule.height);
  for(let i=1;i<=4;i++){
    const r=x.zone('hero-'+i).rect;
    assert.ok(!overlap(r,tall.capsule),'fan touches capsule');
    assert.ok(!overlap(r,tall.tray),'fan touches tray');
  }
  const waiting=lobbyGeometry(sizeB,true);
  assert.equal(waiting.tray.y-(waiting.hero.y+waiting.hero.height),10);
});
test('plainLabel removes the shared face icon only on explicit request',()=>{
  const {drawCard}=require('../minigame/ui/components/card-view.js');
  const art={width:320,height:320},icon={width:64,height:64};
  const labels=[],images=[], ctx=canvasMock();ctx.drawImage=(...args)=>images.push(args[0]);
  ctx.fillText=(label,...rest)=>labels.push(label);
  const rect={x:0,y:0,width:80,height:118};
  drawCard(ctx,rect,{type:'bomb',image:art,icon});
  assert.ok(images.includes(icon));assert.ok(labels.includes(engine.name('bomb')));
  images.length=0;labels.length=0;
  drawCard(ctx,rect,{type:'bomb',image:art,icon,plainLabel:true});
  assert.equal(images.includes(icon),false);
  assert.ok(images.includes(art));assert.ok(labels.includes(engine.name('bomb')));
});
