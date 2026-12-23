'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../minigame/core/engine.js');
const {createLobbyScene}=require('../minigame/scenes/lobby-scene.js');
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
  const audio=require('../minigame/platform/audio.js').createAudio(adapter);
  const scene=createLobbyScene({adapter,manager:{go:(...args)=>moves.push(args)},services:{ctx,audio,online,ai:{status:()=>({available:true})},input:{...router,setZones(x,scope){zones=x;router?.setZones(x,scope);}}}});
  const room={code:'ABCD',phase:'lobby',maxSeats:4,fillBots:true,isHost:true,
    roster:[{name:'玩家',avatar:0,isHost:true,kind:'human',connected:true}],state:null};
  return {scene,audio,adapter,moves,calls,shared,room,ctx,
    begin(params){scene.enter(params);scene.resize(sizeA);scene.render();},
    emit(snapshot){sub?.onRoom(snapshot);},
    zone(id){return zones.find(x=>x.id===id);},
    tap(id){const zone=zones.find(x=>x.id===id);assert.ok(zone,id);return zone.onTap({x:zone.rect.x,y:zone.rect.y});}};
}
test('lobby defaults to 4 seats, updates the full 2–8 roster, and starts solo through the scene manager',async()=>{
  const x=fixture();x.begin();await wait();
  assert.equal(x.scene.view().mode,'solo');assert.equal(x.scene.view().seats,4);
  assert.ok(x.zone('seats-4'));
  assert.ok(!x.zone('solo-minus')&&!x.zone('solo-plus'));
  x.tap('lobby-audio');
  assert.equal(x.audio.muted,true);
  assert.equal(require('../minigame/platform/audio.js').createAudio(x.adapter).muted,true);
  x.tap('lobby-audio');assert.equal(x.audio.muted,false);
  for(let i=2;i<=8;i++){x.tap('seats-'+i);x.scene.render();
    assert.equal(x.scene.view().button,'开始 '+i+' 人局');assert.equal(x.scene.view().roster.length,i);}
  x.tap('start-solo');
  assert.deepEqual(x.moves,[['table',{mode:'solo',seats:8,aiEnabled:true}]]);
});
test('seat sweep previews until release and checks the latest room capacity',()=>{
  const input=require('../minigame/ui/input.js').createInput();
  const x=fixture(input);x.begin();
  const point=n=>{
    const {rect:r}=x.zone('seats-'+n);
    return {x:r.x+r.width/2,y:r.y+r.height/2};
  };
  const drag=(from,to,interrupt)=>{
    const end=point(to);
    assert.ok(input.start(point(from)));
    assert.ok(input.move(end));x.scene.render();
    interrupt?.();input.end(end);x.scene.render();
  };
  drag(2,8,()=>input.cancel());
  assert.equal(x.scene.view().seats,4);
  drag(2,7,()=>assert.equal(x.scene.view().seats,4));
  assert.equal(x.scene.view().seats,7);
  assert.ok(x.scene.join(x.room.code));
  x.emit(x.room);x.scene.render();
  const writes=()=>x.calls.filter(([type])=>type==='configure');
  drag(4,2,()=>{
    x.emit({...x.room,roster:Array.from({length:3},(_,i)=>({name:String(i),avatar:i}))});
    x.scene.render();
  });
  assert.equal(x.zone('seats-2'),undefined);
  assert.deepEqual(writes(),[]);
  drag(4,8,()=>assert.deepEqual(writes(),[]));
  assert.deepEqual(writes(),[['configure',{type:'configure',maxSeats:8}]]);
});
test('codex lists every engine card, the six-cat category and uninterrupted detail navigation',()=>{
  const input=require('../minigame/ui/input.js').createInput();
  const x=fixture(input);x.begin();x.tap('open-codex');x.scene.render();
  const slide=dx=>{
    const r=x.zone('codex-detail').rect;
    const p={x:r.x+r.width/2,y:r.y+r.height/2};
    input.start(p);input.end({...p,x:p.x+dx});x.scene.render();
  };
  const codex=x.scene.getCodex();
  assert.equal(codex.view().types.length,21);assert.deepEqual(new Set(codex.view().types),new Set(engine.keys));
  x.tap('group-cats');x.scene.render();assert.equal(codex.view().types.length,6);
  const [first,second]=codex.view().types;
  x.tap('codex-card-'+first);x.scene.render();assert.equal(codex.view().detail.type,first);
  assert.ok(!x.zone('next')&&!x.zone('prev'));
  slide(-75);assert.equal(codex.view().detail.type,second);
  slide(75);assert.equal(codex.view().detail.type,first);
  assert.ok(codex.view().detail.quip&&codex.view().detail.note);
  x.tap('all');assert.equal(codex.view().detail,null);
});
test('guide models all three real game stages and its footer opens the full codex',()=>{
  const x=fixture();x.begin();x.tap('open-guide');x.scene.render();
  assert.deepEqual(x.scene.getGuide().steps.map(s=>s.title.match(/^\d{2}/)[0]),['01','02','03']);
  assert.match(x.scene.getGuide().steps[0].body,/摸一张/);
  assert.match(x.scene.getGuide().steps[1].body,/自动消耗/);
  assert.match(x.scene.getGuide().steps[2].body,/五种不同牌/);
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
  const expected=['lobby-audio','mode-solo','mode-online','seats-2','seats-3','seats-4','seats-5','seats-6','seats-7','seats-8','start-solo','open-codex','open-guide'];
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

test('online lobby reveals join controls only after tapping the secondary action',()=>{
  const x=fixture();x.begin();x.tap('mode-online');x.scene.render();
  assert.ok(x.zone('nickname')&&x.zone('create-room'));
  assert.equal(x.zone('room-code'),undefined);
  x.tap('join-toggle');x.scene.render();
  assert.ok(x.zone('room-code')&&x.zone('join-room'));
});

test('all detail notes, combo rules and guide steps fit above their footer on small and tall screens',()=>{
  for(const safe of [{x:0,y:56,width:320,height:512},computeLayout(sizeB).modalSafe]){
    const ctx=canvasMock(),codex=createCodexModal(),paint=[];
    ctx.measureText=v=>({width:Array.from(v).length*parseFloat(ctx.font.split(' ')[1])});
    ctx.fillText=(value,x,y)=>paint.push({value:String(value),y,font:ctx.font});
    for(const type of engine.keys){
      paint.length=0;
      codex.open(type);
      const frame=codex.render(ctx,safe,null,[]);
      const lines=paint.filter(p=>p.font.includes('15px')&&p.font.startsWith('600 '));
      const full=lines.map(p=>p.value).join('');
      assert.ok(full.includes(engine.C[type].note),type);
      if(engine.cats.includes(type)||type==='wild')assert.ok(full.includes('对子：')&&full.includes('三张：'));
      assert.ok(lines.every(p=>p.y+8<frame.footer.y),type);
    }
    paint.length=0;
    const guide=createGuideModal(),frame=guide.render(ctx,safe,null,[]);
    const body=paint.filter(p=>p.font.includes('14px'));
    assert.ok(body.every(p=>p.y+7<frame.footer.y));
    assert.equal(body.map(p=>p.value).join(''),guide.steps.map(s=>s.body).join(''));
  }
});

test('lobby hero fan animates with lift/rebound, top z-order, center re-tap pulse, press sink and outer edge hitboxes',()=>{
  const {createInput}=require('../minigame/ui/input.js');
  let clock=1000;
  const router=createInput({now:()=>clock});
  const drawn=[], strokes=[];
  const baseCtx=canvasMock();
  let curTx=0,curTy=0,curRot=0;
  const stack=[];
  const ctx=new Proxy(baseCtx,{
    get(target,k){
      if(k==='save')return ()=>{stack.push([curTx,curTy,curRot]);};
      if(k==='restore')return ()=>{[curTx,curTy,curRot]=stack.pop()||[0,0,0];};
      if(k==='translate')return (x,y)=>{curTx+=x;curTy+=y;};
      if(k==='rotate')return a=>{curRot+=a;};
      if(k==='stroke')return ()=>{strokes.push({tx:curTx,ty:curTy,rot:curRot,color:target.strokeStyle});};
      if(k==='fillRect')return (x,y,w,h)=>{if(w>20&&h>20&&curTy>60&&curTy<260)drawn.push({tx:curTx,ty:curTy,rot:curRot,w,h});};
      return target[k];
    },
    set(target,k,v){target[k]=v;return true;}
  });
  const items=new Map(), adapter={storage:{get:k=>items.get(k),set:(k,v)=>items.set(k,v)}};
  let sfxCalls=[];
  const audio={muted:false,unlock(){},playSfx(name){sfxCalls.push(name);}};
  const scene=createLobbyScene({adapter,manager:{go(){}},services:{ctx,audio,input:router,now:()=>clock,ai:{status:()=>({available:false})}}});
  scene.enter();scene.resize(sizeB);
  assert.equal(scene.render(),false,'idle lobby should not request extra animation frames');
  assert.equal(scene.view().fan,2);assert.equal(scene.view().fanTouched,false);

  const heroZones=()=>scene.view().controls.filter(z=>z.id.startsWith('hero-'));
  const byId=id=>heroZones().find(z=>z.id===id);
  const {lobby,safe}=computeLayout(sizeB), mid=lobby.masthead.x+lobby.masthead.width/2;
  const gap=lobby.hero.height<115?29:48, h=Math.max(32,Math.min(128,(lobby.hero.height-gap)/1.24)), pitch=h*.39;

  // Outer exposed edges of card 0 and card 4 (beyond old pitch/2) must be tappable.
  const z0=byId('hero-0'), z4=byId('hero-4');
  assert.ok(z0.rect.x < (mid-2*pitch-pitch/2)-8,'left outer card hitbox extends over exposed rotated edge');
  assert.ok(z4.rect.x+z4.rect.width > (mid+2*pitch+pitch/2)+8,'right outer card hitbox extends over exposed rotated edge');
  for(const z of heroZones()){
    assert.ok(z.rect.x>=safe.x&&z.rect.x+z.rect.width<=safe.x+safe.width,z.id+' inside safe width');
    assert.ok(!overlap(z.rect,sizeB.menuButton),z.id+' does not overlap WeChat capsule');
    assert.ok(!overlap(z.rect,scene.view().controls.find(c=>c.id==='lobby-audio').rect),z.id+' does not overlap audio button');
  }

  // Tap outer left exposed edge via real input router: press sinks, release lifts and brings to front.
  const leftEdgeX=z0.rect.x+5, leftEdgeY=z0.rect.y+z0.rect.height/2;
  router.start({id:1,x:leftEdgeX,y:leftEdgeY,time:clock});
  assert.equal(router.state.pressedId,'hero-0');
  drawn.length=0; scene.render();
  const pressedTop=byId('hero-0').rect.y;
  clock+=30;
  router.end({id:1,x:leftEdgeX,y:leftEdgeY,time:clock});
  assert.equal(scene.view().fan,0);assert.equal(scene.view().fanTouched,true);
  assert.equal(sfxCalls.at(-1),'lift');

  // Peak rebound frame (+95ms) keeps animating and lifts higher than settled rest.
  clock+=95;
  strokes.length=0;
  assert.equal(scene.render(),true,'mid-transition must continue animation loop');
  assert.equal(heroZones().at(-1).id,'hero-0','selected side card moves to top z-order');
  assert.ok(strokes.some(s=>s.color==='#ffdc71'),'selected card renders golden highlight ring');
  const peakY0=byId('hero-0').rect.y, peakW0=byId('hero-0').rect.width;

  // Settled frame (+220ms more) stops animation loop and settles slightly lower than overshoot peak, still lifted vs initial.
  clock+=220;
  assert.equal(scene.render(),false,'animation stops once settled');
  const restY0=byId('hero-0').rect.y, restW0=byId('hero-0').rect.width;
  assert.ok(peakY0 < restY0 && restY0 < pressedTop-6,'side card overshoots at peak then rebounds to lifted rest');
  assert.ok(peakW0 > restW0,'side card subtly pulses scale at peak');

  // Tap outer right exposed edge -> switches to card 4 and moves it on top.
  const rightEdgeX=byId('hero-4').rect.x+byId('hero-4').rect.width-5;
  const rightEdgeY=byId('hero-4').rect.y+byId('hero-4').rect.height/2;
  router.start({id:2,x:rightEdgeX,y:rightEdgeY,time:clock});
  clock+=25;
  router.end({id:2,x:rightEdgeX,y:rightEdgeY,time:clock});
  assert.equal(scene.view().fan,4);
  clock+=80;
  assert.equal(scene.render(),true);
  assert.equal(heroZones().at(-1).id,'hero-4');
  clock+=240;
  assert.equal(scene.render(),false);

  // Tap center bomb card twice: both first tap and repeated tap animate pulse and settle cleanly.
  const z2=byId('hero-2');
  const cx=z2.rect.x+z2.rect.width/2, cy=z2.rect.y+z2.rect.height/2;
  router.start({id:3,x:cx,y:cy,time:clock});clock+=20;router.end({id:3,x:cx,y:cy,time:clock});
  assert.equal(scene.view().fan,2);
  clock+=90;
  assert.equal(scene.render(),true,'center bomb animates on selection');
  const bombPeakW=byId('hero-2').rect.width;
  clock+=220;
  assert.equal(scene.render(),false);
  const bombRestW=byId('hero-2').rect.width;
  assert.ok(bombPeakW > bombRestW,'center bomb scales up at pulse peak then rebounds');

  // Repeat tap on already-selected center card triggers fresh pulse.
  router.start({id:4,x:cx,y:cy,time:clock});clock+=20;router.end({id:4,x:cx,y:cy,time:clock});
  clock+=90;
  assert.equal(scene.render(),true,'re-tapping selected center card triggers pulse');
  assert.ok(byId('hero-2').rect.width > bombRestW,'re-tap visibly pulses center card again');
  clock+=200;
  assert.equal(scene.render(),false);
});
