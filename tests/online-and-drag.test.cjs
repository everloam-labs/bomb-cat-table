'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const {desk}=require('./player-helper.cjs');
const {game}=require('../dist/engine.js');

// Supply the browser APIs missing from the shared table surface. Exercise the
// real scripts through socket events, rendered controls and pointer gestures.
function client(t,Audio,{reduced=true,epoch,available=false,mic}={}){
  const sockets=[],requests=[],urls=[],tokens=new Map();
  class Socket{
    constructor(url){this.url=url;this.sent=[];this.readyState=1;sockets.push(this)}
    addEventListener(type,fn){this[type==='close'?'onclose':type]=fn}
    send(data){if(this.readyState!==1)throw Error('closed');this.sent.push(JSON.parse(data))}
    close(){this.readyState=3;this.onclose?.()}
    emit(data){this.message({data:JSON.stringify(data)})}
  }
  const create=vm.createContext;
  const mock=t.mock.method(vm,'createContext',(ctx,opts)=>{
    const location=new URL('https://example.test/play?other=1#table');
    if(epoch)ctx.Date=class extends Date{static now(){return epoch+ctx.performance.now()}};
    Object.assign(ctx,{sessionStorage:{getItem:k=>tokens.get(k),setItem:(k,v)=>tokens.set(k,v),removeItem:k=>tokens.delete(k)},
      location,URLSearchParams,Audio,WebSocket:Socket,setInterval:()=>1,clearInterval(){},
      fetch:url=>url==='/api/ai-status'?Promise.resolve({ok:true,json:async()=>({available})}):new Promise(resolve=>requests.push(code=>resolve({ok:true,json:async()=>({ok:true,code})})))});
    if(mic){
      ctx.RTCPeerConnection=class {};
      ctx.navigator={mediaDevices:{getUserMedia:async()=>({getTracks:()=>[mic],getAudioTracks:()=>[mic]})}};
      const fetch=ctx.fetch;
      ctx.fetch=url=>url==='/api/rtc-config'?Promise.resolve({ok:false}):fetch(url);
    }
    Object.assign(ctx.window,{innerWidth:360,innerHeight:800,history:{
      replaceState(_,__,url){urls.push(url);location.href=new URL(url,location).href}
    }});
    return create(ctx,opts);
  });
  const h=desk({snapshot:null,reduced});
  mock.mock.restore();
  t.after(h.stop);
  const node=id=>h.dom.nodes.get(id),click=id=>h.click(node(id));
  function join(code){
    node('codeInput').value=code;click('joinRoomBtn');
    const sock=sockets.at(-1);sock.open();return sock;
  }
  click('tabOnline');
  return {...h,node,clickId:click,join,sockets,requests,urls,tokens};
}
function state(roundId=1){
  const s=game(8).s;
  s.roundId=roundId;s.actor=0;s.p[0].h=[{id:501,type:'target'}];
  Object.assign(s.p[1],{name:'A" x="B<&',kind:'human',connected:false});
  return s;
}
const room=(state,isHost=true)=>({type:'room',phase:'play',code:'BBBB',state,isHost});
test('room snapshots preserve selected controls but refresh swapped hands and new rounds',t=>{
  const h=client(t),sock=h.join('BBBB'),s=state();
  sock.emit(room(s));
  const first=h.by('hand','pick');
  h.click(first);
  sock.emit(room(s));
  assert.ok(h.by('hand','pick')===first);
  assert.equal(first.getAttribute('aria-pressed'),'true');
  assert.ok(h.dom.doc.activeElement===first);
  // A room update can arrive after submit clears the selection but before the draw resolves.
  h.click(h.by('commands','draw'));
  assert.equal(sock.sent.at(-1).action,'draw');
  sock.emit(room(s));
  assert.ok(h.by('hand','pick')===first);
  assert.equal(first.getAttribute('aria-pressed'),'false');
  assert.ok(!first.classList.contains('chosen'));
  s.actor=1;s.serial++;
  s.event={mode:'draw',who:1,num:s.serial,turn:2,faces:[],text:'对手摸了一张牌'};
  s.deck.pop();
  sock.emit(room(s));
  assert.ok(h.by('hand','pick')===first);
  assert.equal(first.getAttribute('aria-pressed'),'false');
  assert.equal(h.node('remaining').textContent,s.deck.length+' 张');
  s.serial++;s.p[0].h=[{id:502,type:'skip'}];
  s.event={mode:'swap_hand',who:1,num:s.serial,turn:2,faces:[],text:'双方互换手牌'};
  sock.emit(room(s));
  const swapped=h.by('hand','pick');
  assert.equal(swapped.dataset.id,'502');
  assert.equal(swapped.dataset.type,'skip');
  s.roundId++;
  sock.emit(room(s));
  assert.ok(h.by('hand','pick')!==swapped);
});

test('network loss keeps the token, menu exit sends leave before close and forgets the room',t=>{
  const h=client(t),a=h.join('BBBB'),key='bombcat.room.token:BBBB';
  a.emit({type:'joined',code:'BBBB',token:'seat'});
  a.close();h.clock.tick(701);
  assert.equal(a.sent.length,1);
  assert.equal(h.tokens.get(key),'seat');
  const b=h.sockets[1];b.open();
  assert.equal(b.sent[0].token,'seat');
  b.emit(room(state()));h.clickId('menu');
  assert.ok(!h.by('paper','backToLounge'));
  h.click(h.by('paper','leaveRoom'));
  assert.deepEqual(b.sent.at(-1),{type:'leave'});
  assert.equal(b.readyState,3);
  assert.equal(h.tokens.has(key),false);
});

test('room socket retries keep the microphone, reannounce once and release on final offline',async t=>{
  const mic={stop(){this.stopped=true}},h=client(t,null,{mic}),a=h.join('BBBB');
  const snapshot={type:'room',code:'BBBB',phase:'lobby',mySeat:0,seatRevision:0,roster:[{seat:0,name:'猫'}]};
  a.emit({type:'joined',code:'BBBB',token:'seat'});
  a.emit(snapshot);h.clickId('roomMic');
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(a.sent.at(-1),{type:'rtc_state',joined:true,muted:false});
  h.clickId('roomMic');
  a.close();h.clock.tick(701);assert.ok(!mic.stopped);
  const b=h.sockets.at(-1);b.open();b.emit(snapshot);b.emit(snapshot);
  assert.deepEqual(b.sent.filter(m=>m.type==='rtc_state'),[{type:'rtc_state',joined:true,muted:true}]);
  for(let i=0;i<6;i++){
    h.sockets.at(-1).close();h.clock.tick(4001);assert.ok(!mic.stopped);
  }
  h.sockets.at(-1).close();assert.ok(mic.stopped);
});

test('capture finishing during reconnect survives, but leaving while disconnected stays off',async t=>{
  const mic={stop(){this.stopped=true}},h=client(t,null,{mic}),a=h.join('BBBB');
  const snapshot={type:'room',code:'BBBB',phase:'lobby',mySeat:0,seatRevision:0,roster:[{seat:0,name:'猫'}]};
  a.emit({type:'joined',code:'BBBB',token:'seat'});
  a.emit(snapshot);h.clickId('roomMic');a.close();
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(!mic.stopped);
  h.clock.tick(701);
  const b=h.sockets.at(-1);b.open();b.emit(snapshot);
  assert.deepEqual(b.sent.at(-1),{type:'rtc_state',joined:true,muted:false});
  b.close();h.clickId('roomMicExit');assert.ok(mic.stopped);
  h.clock.tick(701);
  const c=h.sockets.at(-1);c.open();c.emit({...snapshot,voicePeers:[{seat:0,epoch:1,muted:false}]});
  assert.deepEqual(c.sent.filter(m=>m.type==='rtc_state'),[{type:'rtc_state',joined:false}]);
});

test('late socket events cannot replace a newer room, reconnect or interrupt solo play',t=>{
  const h=client(t),a=h.join('AAAA'),b=h.join('BBBB');
  a.open();a.error();a.emit(room(state()));a.close();
  assert.equal(h.urls.length,0);assert.equal(b.sent.length,1);
  b.emit({type:'room',phase:'lobby',code:'BBBB',roster:[],maxSeats:4});
  assert.equal(h.urls.at(-1),'/play?other=1&room=BBBB#table');
  h.clickId('tabSolo');h.clickId('lobbyStart');
  b.emit(room(state()));b.close();h.clock.tick(5000);
  assert.equal(h.sockets.length,2);assert.equal(h.read().players,4);
  assert.equal(h.urls.at(-1),'/play?other=1#table');
  assert.doesNotMatch(fs.readFileSync(require.resolve('../dist/table.js'),'utf8'),/(?<!window\.)\bhistory\.replaceState/);
});
test('leaving during creation ignores the delayed room code',async t=>{
  const h=client(t);h.clickId('createRoomBtn');h.clickId('tabSolo');
  h.requests[0]('LATE');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.sockets.length,0);
});
test('rematch clears old settlement even with a lower serial, and host can manage offline seats',t=>{
  const h=client(t),sock=h.join('BBBB'),s=state();
  s.phase='end';s.winner=1;s.serial=99;s.dead=[0];s.p[0].alive=false;
  sock.emit(room(s,false));h.clock.tick(800);
  assert.equal(h.node('sheet').open,true);assert.ok(!h.by('paper','again'));
  sock.emit(room(state(2)));assert.equal(h.node('sheet').open,false);
  assert.match(h.node('opponents').innerHTML,/aria-label="玩家 A&quot; x=&quot;B&lt;&amp;，/);
  h.clickId('menu');h.click(h.by('paper','toggleTakeover'));
  assert.deepEqual(sock.sent.at(-1),{type:'toggleTakeover',seat:1});
  const out=state(2);out.p[0].alive=false;out.actor=1;out.serial=2;
  sock.emit(room(out));h.clock.tick(800);
  assert.equal(h.node('sheet').open,true);
  for(const id of ['commands','paper'])assert.ok(!h.by(id,'again'));
});
function drag(h,x,y){
  const target=h.by('hand','pick'),ev={target,pointerId:1,isPrimary:true,button:0,clientX:90,clientY:550};
  const emit=(type,clientX,clientY)=>h.dom.emit('doc/'+type,{...ev,clientX,clientY});
  for(let i=1;i<=7;i++){
    h.node('seat'+i).querySelector('.portrait').getBoundingClientRect=()=>({left:i*44-16,top:64,width:32,height:32});
  }
  h.dom.emit('doc/pointerdown',ev);h.dom.emit('hand/pointerdown',ev);
  emit('pointermove',96,542); // 10px diagonal, just 8px upward
  emit('pointermove',44,80);
  assert.ok(h.node('seat1').classList.contains('target-locked'));
  emit('pointerup',x,y);
}
for(const [x,y,seat] of [[73,80,2],[76,101,2],[66,80,null]]){
  test('diagonal drag rechecks eight-seat portrait at release '+[x,y],t=>{
    const h=client(t),sock=h.join('BBBB');sock.emit(room(state()));
    drag(h,x,y);
    if(seat)assert.equal(sock.sent.at(-1).target,seat);
    else{
      assert.equal(sock.sent.length,1);assert.equal(h.node('targetRail').hidden,false);
      assert.match(h.node('targetTrack').innerHTML,/aria-label="选 A&quot; x=&quot;B&lt;&amp;，/);
    }
  });
}
test('reaction details and act message use the current online window',t=>{
  const h=client(t),sock=h.join('BBBB'),s=state();
  Object.assign(s,{phase:'reaction',actor:1,canReact:true,reactionId:42,reactionEndsAt:Date.now()+5000,
    pending:{source:1,key:'attack',title:'攻击',target:0,chain:[],negated:false}});
  sock.emit(room(s));h.click(h.by('commands','info'));
  assert.match(h.node('paper').innerHTML,/联机抢拍有倒计时/);
  h.click(h.by('paper','close'));h.click(h.by('commands','pass'));
  assert.equal(sock.sent.at(-1).action,'react');
  assert.equal(sock.sent.at(-1).reactionId,42);
});
test('host can restart after settlement, and a new round cancels old elimination timers',t=>{
  const h=client(t),sock=h.join('BBBB'),s=state();
  s.actor=1;s.p[0].alive=false;
  sock.emit(room(s));h.clock.tick(600);
  const next=state(2);next.p[0].alive=false;next.actor=1;
  sock.emit(room(next));h.clock.tick(300);
  assert.equal(h.node('sheet').open,false);
  const end=state(2);end.phase='end';end.winner=1;end.dead=[0];end.p[0].alive=false;end.serial=80;
  sock.emit(room(end));h.clock.tick(800);
  h.click(h.by('paper','again'));
  assert.deepEqual(sock.sent.at(-1),{type:'start'});
});
test('automatic reconnect is isolated from the previous socket and cancelled by solo start',t=>{
  const h=client(t),a=h.join('AAAA');a.close();h.clock.tick(701);
  const b=h.sockets[1];b.open();a.close();a.emit(room(state()));
  assert.equal(h.urls.length,0);
  b.close();h.clickId('lobbyStart');h.clock.tick(5000);
  assert.equal(h.sockets.length,2);assert.equal(h.read().players,4);
});

test('same-round reconnect clears party UI and stale effects, and dead seats lose emotes',t=>{
  const h=client(t),sock=h.join('BBBB'),s=state();
  s.deck=s.deck.slice(0,10);s.due=2;s.attacked=true;
  sock.emit(room(s));
  const arena=h.node('arena'),face=h.node('faceBtn'),faces=h.node('faces');
  assert.ok(arena.classList.contains('heartbeat'));
  assert.match(h.node('self').innerHTML,/class="debt"/);
  h.clickId('faceBtn');assert.equal(faces.hidden,false);
  h.click(h.node('self').firstElementChild);assert.equal(faces.hidden,true);
  h.clickId('faceBtn');
  sock.emit({type:'emote',seat:0,emoteId:'nice'});
  assert.ok(h.node('you').querySelector('.facePop'));
  sock.close();
  assert.ok(faces.hidden&&face.disabled);
  assert.ok(!h.node('you').querySelector('.facePop'));
  assert.ok(!arena.classList.contains('heartbeat'));
  h.clock.tick(701);
  const next=h.sockets[1];next.open();
  s.serial++;s.event={mode:'out',who:1,text:'出局',faces:['bomb'],num:s.serial};
  s.p[1].alive=false;s.dead=[1];s.due=1;s.attacked=false;
  next.emit(room(s));
  assert.ok(!arena.querySelector('.outStrip'));
  assert.ok(!face.disabled&&!face.hidden);
  assert.doesNotMatch(h.node('self').innerHTML,/class="debt"/);
  h.clickId('faceBtn');
  s.serial++;s.event={...s.event,who:0,num:s.serial};s.p[0].alive=false;s.dead.push(0);
  next.emit(room(s));
  assert.ok(face.disabled&&face.hidden&&faces.hidden);
  assert.ok(arena.querySelector('.outStrip'));
  next.emit(room(state(2)));
  assert.ok(!arena.querySelector('.outStrip'));
  assert.ok(!face.disabled);
  const end=state(2);end.phase='end';end.winner=0;end.serial++;
  next.emit(room(end));
  assert.ok(face.hidden&&face.disabled);
});

test('online voice plays ordinary cues after a 4x solo game and stops on disconnect',t=>{
  let audio;
  const h=client(t,class {
    constructor(){audio=this}
    play(){this.paused=false}
    pause(){this.paused=true}
  });
  h.clickId('tabSolo');h.clickId('lobbyStart');h.clickId('menu');
  h.click(h.node('paper').children.find(el=>el.dataset.speed==='4'));
  assert.match(h.node('pace').innerHTML,/4×/);
  h.click(h.by('paper','home'));h.clickId('tabOnline');
  const sock=h.join('BBBB'),s=state();
  sock.emit(room(s));
  s.serial++;s.event={mode:'peek',who:1,text:'透视未来',faces:[],num:s.serial};
  sock.emit(room(s));
  assert.equal(audio.src,'sfx/v-peek.mp3');
  assert.equal(audio.paused,false);
  sock.close();
  assert.equal(audio.paused,true);
});

test('server deadline ticks for spectators and passed players, switches controls and expires',t=>{
  const epoch=1700000000000,h=client(t,null,{epoch}),sock=h.join('BBBB'),s=state();
  Object.assign(s,{phase:'reaction',canReact:false,reactionEndsAt:epoch+4210,
    pending:{source:0,key:'target',title:'指定攻击',target:1,chain:[],negated:false}});
  sock.emit(room(s));
  const status=()=>h.node('current').textContent;
  assert.equal(status(),'等待回应 · 5s');assert.equal(h.by('commands','nope'),undefined);
  h.clock.tick(209);assert.equal(status(),'等待回应 · 5s');
  h.clock.tick(1);assert.equal(status(),'等待回应 · 4s');
  s.canReact=true;s.pending.negated=true;s.pending.chain=[1];sock.emit(room(s));
  assert.equal(h.by('commands','nope').textContent,'反否决 · 4s');
  h.clock.tick(1000);assert.equal(h.by('commands','nope').textContent,'反否决 · 3s');
  h.click(h.by('commands','pass'));
  s.canReact=false;sock.emit(room(s));
  assert.equal(status(),'等待回应 · 3s');
  h.clock.tick(3000);assert.equal(status(),'等待回应');
  s.reactionEndsAt=epoch+9000;sock.emit(room(s));
  assert.equal(status(),'等待回应 · 5s');
  h.dom.doc.hidden=true;h.dom.emit('doc/visibilitychange');h.clock.tick(2150);
  h.dom.doc.hidden=false;h.dom.emit('doc/visibilitychange');
  assert.equal(status(),'等待回应 · 3s');
  s.phase='turn';s.pending=null;sock.emit(room(s));const next=status();
  h.clock.tick(6000);assert.equal(status(),next);assert.doesNotMatch(next,/\d+s/);
});

test('steal disclosure follows the viewer, including the room protocol with no private field',t=>{
  const h=client(t),sock=h.join('BBBB');
  for(const [round,target,key,face] of [[1,0,'pair',undefined],[2,0,'triple','defuse'],[3,2,'pair',null]]){
    const s=state(round);
    s.p[1].name='团子';s.p[2].name='乌龙';s.p[0].h.push({id:502,type:'defuse'});
    Object.assign(s,{phase:'reaction',actor:1,canReact:false,pending:{source:1,key,target,chain:[]}});
    sock.emit(room(s));
    if(target===0)s.p[0].h.pop();
    s.phase='turn';s.pending=null;s.serial++;
    s.event={mode:'steal',who:1,num:s.serial,turn:2,faces:[],face,
      text:target===0?'团子从你拿到「泻火」':'团子从乌龙拿到一张牌'};
    sock.emit(room(s));
    const strip=h.node('arena').querySelector('.theftStrip'),bubble=h.node('opponents').innerHTML;
    if(target===0){
      assert.ok(strip.textContent.includes(key==='pair'?'团子成对偷走了你的「泻火」':'团子用三张偷走了你的「泻火」'));
      assert.match(bubble,/偷走你的「泻火」/);
    }else{
      assert.equal(strip.textContent,'团子抢走乌龙一张牌');
      assert.doesNotMatch(strip.innerHTML+bubble,/泻火|defuse|--tone/);
    }
    h.clock.tick(2400);assert.ok(!strip.isConnected);
  }
});

test('a counter lands once before its slash and seal, with the resolved action below',t=>{
  const h=client(t,null,{reduced:false}),sock=h.join('BBBB'),s=state();
  s.actor=1;s.phase='reaction';s.canReact=false;
  s.pending={source:1,key:'skip',target:null,chain:[],negated:false};
  sock.emit(room(s));
  const layer=h.node('motions'),arena=h.node('arena');
  for(const [count,message] of [[1,'否决 → 动作失效'],[2,'反否决 → 恢复生效'],[3,'否决 → 动作失效']]){
    const who=count%2;
    s.pending.chain.push(who);s.pending.negated=!!who;s.serial++;
    s.event=s.face={mode:'nope',who,text:'否决',faces:['nope'],num:s.serial};
    sock.emit(room(s));
    assert.ok(h.node('playedBy').textContent.includes(message));
    h.clock.tick(252);
    assert.equal(layer.querySelector('.vfx-nope-slash'),null);
    assert.equal(arena.querySelector('.nopeSeal'),null);
    h.clock.tick(1);
    assert.ok(layer.querySelector('.vfx-nope-slash'));
    assert.equal(layer.querySelector('.gesture-stamp'),null);
    if(count>1)assert.equal(arena.querySelector('.nopeSeal').textContent,'否决 ×'+count);
    h.clock.tick(420);assert.equal(layer.querySelector('.vfx-nope-slash'),null);
  }
});

test('attack hits the resolving seat, bomb wave waits for the drawn face and both respect reduced motion',t=>{
  for(const reduced of [false,true]){
    const h=client(t,null,{reduced}),sock=h.join('BBBB'),s=state();
    s.actor=1;s.phase='reaction';s.canReact=false;
    s.pending={source:1,key:'target',target:0,chain:[]};sock.emit(room(s));
    s.actor=0;s.phase='turn';s.pending=null;s.serial++;
    s.event={mode:'attack',who:0,text:'你要连打 2 个回合',faces:[],num:s.serial};
    sock.emit(room(s));
    const layer=h.node('motions'),self=h.node('self');
    assert.equal(!!layer.querySelector('.arc-fx'),!reduced);
    h.clock.tick(119);assert.equal(self.classList.contains('seat-hit'),false);
    h.clock.tick(1);assert.equal(self.classList.contains('seat-hit'),!reduced);
    h.clock.tick(500);
    s.serial++;s.event=s.face={mode:'out',who:1,text:'团子出局',faces:['bomb'],num:s.serial};
    sock.emit(room(s));
    h.clock.tick(252);assert.equal(layer.querySelector('.vfx-bomb-wave'),null);
    h.clock.tick(1);assert.equal(!!layer.querySelector('.vfx-bomb-wave'),!reduced);
    assert.equal(layer.querySelector('.ink-fleck'),null);
    h.clock.tick(410);assert.equal(layer.children.length,0);
  }
});

test('voice cues follow resolved events and the previous pending action, never a cancelled play',t=>{
  let audio;
  const h=client(t,class{
    constructor(){audio=this}
    play(){this.paused=false}
    pause(){this.paused=true}
  },{epoch:10000}),sock=h.join('BBBB'),s=state();
  sock.emit(room(s));
  for(const [key,mode,file] of [
    ['attack','attack','attack'],['target','attack','attack'],['skip','note','skip'],['reverse','note','skip'],
    ['future','peek','peek'],['alter','arrange',null],['alter','arranged','alter'],
    [null,'defuse','defuse-1'],[null,'insert','defuse-2'],['pair','steal','steal'],['favor','gift','steal'],
    ['skip','cancel',null]
  ]){
    if(key){s.phase='reaction';s.pending={key,source:1,target:2,chain:[]};sock.emit(room(s))}
    h.clock.tick(321);s.phase='turn';s.pending=null;s.serial++;
    s.event={mode,who:1,text:'结算',faces:[],num:s.serial};sock.emit(room(s));
    if(file){
      assert.equal(audio.paused,false);assert.equal(audio.src,'sfx/v-'+file+'.mp3');
      audio.pause();audio.onended();
    }else assert.equal(audio.paused,true);
  }
  s.phase='end';s.winner=0;s.serial++;sock.emit(room(s));h.clock.tick(751);
  assert.equal(audio.src,'sfx/v-win.mp3');
});

test('favor uses seat names once, with no history command on either side',t=>{
  const h=client(t),sock=h.join('BBBB'),s=state();
  s.p[2].name='钱';
  for(const [source,target,line] of [[2,0,'选一张牌给 钱'],[0,2,'等待 钱 选牌…']]){
    Object.assign(s,{phase:'favor',actor:source,pending:{source,target,key:'favor'}});
    sock.emit(room(s));
    assert.equal(h.node('current').textContent,line);
    assert.ok(!h.node('hintline').textContent.includes(line));
    assert.doesNotMatch(h.node('commands').innerHTML+h.node('hintline').innerHTML,/乌龙|牌谱/);
  }
});

test('reaction clock handles skew in either direction and older snapshots',t=>{
  const epoch=1700000000000,h=client(t,null,{epoch}),sock=h.join('BBBB'),s=state();
  Object.assign(s,{phase:'reaction',canReact:false,pending:{source:0,key:'target',target:1,chain:[]}});
  for(const skew of [-3600000,3600000,0]){
    const server=epoch+h.clock.now()+skew;
    s.serverNow=skew?server:undefined;s.reactionEndsAt=server+3100;
    sock.emit(room(s));assert.equal(h.node('current').textContent,'等待回应 · 4s');
    h.clock.tick(100);assert.equal(h.node('current').textContent,'等待回应 · 3s');
  }
});

test('host can return from settlement or bottom controls without leaving the room',t=>{
  const h=client(t),sock=h.join('BBBB'),s=state();
  Object.assign(s,{phase:'end',winner:0,serial:88});
  sock.emit(room(s));h.clock.tick(800);
  for(const id of ['commands','paper']){
    assert.ok(h.by(id,'again'));
    assert.match(h.node(id).innerHTML,/data-act="backToLounge"[^>]*>返回房间</);
  }
  h.click(h.by('paper','backToLounge'));
  assert.deepEqual(sock.sent.at(-1),{type:'backToLobby'});
  sock.emit({type:'room',code:'BBBB',phase:'lobby',isHost:true,roster:[],maxSeats:4,fillBots:true});
  assert.match(h.urls.at(-1),/room=BBBB/);
});

test('private stolen ghost survives rerenders, expires, resets and leaves real cards playable',t=>{
  const h=client(t),sock=h.join('BBBB'),ghost=()=>h.node('scrollHand').querySelector('.stolen-ghost');
  for(const [round,target,face] of [[1,0,'defuse'],[2,0,'defuse'],[3,2,null],[4,0,null],[5,0,'defuse'],[6,0,'defuse']]){
    const s=state(round);s.p[1].name='钱';
    s.p[0].h=[{id:501,type:'skip'},{id:502,type:'defuse'}];
    Object.assign(s,{phase:'reaction',actor:1,pending:{source:1,target,key:'pair',chain:[]}});
    sock.emit(room(s));assert.ok(!ghost());
    if(!target)s.p[0].h.pop();
    s.phase='turn';s.pending=null;s.serial++;
    s.event={mode:'steal',who:1,num:s.serial,turn:2,faces:[],face,text:face?'钱从你拿到「泻火」':'钱拿到一张牌'};
    sock.emit(room(s));
    assert.equal(h.node('hand').querySelectorAll('.card').length,s.p[0].h.length);
    if(!face){assert.ok(!ghost());continue}
    assert.equal(ghost().getAttribute('aria-hidden'),'true');
    assert.match(ghost().innerHTML,/泻火.*已被 钱 拿走/);
    s.actor=0;sock.emit(room(s));assert.ok(ghost());
    if(round===1){h.clock.tick(7999);assert.ok(ghost());h.clock.tick(1);assert.ok(!ghost())}
    if(round===5){
      h.click(h.by('hand','pick'));assert.ok(!ghost());h.click(h.by('commands','play'));
      assert.deepEqual(sock.sent.at(-1).ids,[501]);
    }
    if(round===6){sock.close();assert.ok(!ghost())}
  }
});

test('available AI starts automatically for room bots and only the host can toggle it',async t=>{
  const h=client(t,undefined,{available:true});await new Promise(resolve=>setImmediate(resolve));
  const sock=h.join('BBBB');
  const lounge=fillBots=>sock.emit({type:'room',phase:'lobby',code:'BBBB',isHost:true,roster:[],maxSeats:4,fillBots});
  lounge(true);
  const checked=id=>h.node(id).getAttribute('aria-checked');
  assert.equal(checked('roomAI'),'true');
  lounge(false);
  assert.ok(h.node('roomAI').disabled);assert.equal(checked('roomAI'),'false');
  assert.equal(checked('soloAI'),'true');
  lounge(true);assert.equal(checked('roomAI'),'true');
  h.clickId('roomAI');assert.equal(checked('soloAI'),'false');
  assert.equal(h.dom.localStorage.getItem('miao.aiMode'),'rules');
  h.clickId('startRoomBtn');assert.deepEqual(sock.sent.at(-1),{type:'start'});
  h.clickId('roomAI');assert.equal(checked('soloAI'),'true');
  h.clickId('startRoomBtn');
  assert.deepEqual(sock.sent.at(-1),{type:'start',aiModel:'gpt-6.2-sol'});
  sock.emit(room(state()));h.clickId('menu');
  const toggle=()=>h.by('paper','toggleAI');
  assert.equal(toggle().getAttribute('aria-pressed'),'true');
  h.click(toggle());assert.deepEqual(sock.sent.at(-1),{type:'brain',model:null});
  assert.equal(checked('roomAI'),'false');
  assert.equal(h.dom.localStorage.getItem('miao.aiMode'),'rules');
  h.click(toggle());assert.deepEqual(sock.sent.at(-1),{type:'brain',model:'gpt-6.2-sol'});
  assert.equal(h.dom.localStorage.getItem('miao.aiMode'),'ai');
  sock.emit(room(state(),false));assert.ok(!toggle());
});

test('rejected room rejoin releases capture even when the socket stays open',async t=>{
  const mic={stop(){this.stopped=true}},h=client(t,null,{mic}),a=h.join('BBBB');
  a.emit({type:'joined',code:'BBBB',token:'seat'});
  a.emit({type:'room',code:'BBBB',phase:'lobby',mySeat:0,seatRevision:0,roster:[{seat:0,name:'猫'}]});
  h.clickId('roomMic');await new Promise(resolve=>setImmediate(resolve));
  a.emit({type:'error',message:'仅房主可以修改设置'});
  assert.ok(!mic.stopped);
  a.close();h.clock.tick(701);
  const b=h.sockets.at(-1);b.open();
  assert.ok(!mic.stopped);
  b.emit({type:'error',message:'牌局已开始，暂不支持中途加入。'});
  assert.ok(mic.stopped);
  assert.equal(b.readyState,1);
});

test('only settled online games offer the escaped AI timeline and return to results',t=>{
  const h=client(t),socket=h.join('BBBB'),s=state();
  socket.emit(room(s));
  assert.ok(!h.by('paper','aiTrace'));
  Object.assign(s,{phase:'end',winner:0,dead:[1,2,3,4,5,6,7],serial:s.serial+1,
    aiTrace:[{seatName:'团子',personaTitle:'戏精',phase:'turn',thought:'<先看牌>',decision:'打出反转',quip:'到你啦',ms:83}]});
  socket.emit(room(s));h.clock.tick(800);
  const button=h.by('paper','aiTrace');assert.match(h.node('paper').innerHTML,/偷看 AI 心路复盘/);
  h.click(button);
  assert.match(h.node('paper').innerHTML,/团子 · 戏精.*83 ms.*&lt;先看牌&gt;.*打出反转.*到你啦/);
  h.click(h.by('paper','finish'));assert.ok(h.by('paper','again'));
});
