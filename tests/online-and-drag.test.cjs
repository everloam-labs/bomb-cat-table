'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const {desk}=require('./player-helper.cjs');
const {game}=require('../dist/engine.js');

// Supply the browser APIs missing from the shared table surface. Exercise the
// real scripts through socket events, rendered controls and pointer gestures.
function client(t,Audio){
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
    Object.assign(ctx,{sessionStorage:{getItem:k=>tokens.get(k),setItem:(k,v)=>tokens.set(k,v),removeItem:k=>tokens.delete(k)},
      location,URLSearchParams,Audio,WebSocket:Socket,setInterval:()=>1,clearInterval(){},
      fetch:()=>new Promise(resolve=>requests.push(code=>resolve({ok:true,json:async()=>({ok:true,code})})))});
    Object.assign(ctx.window,{innerWidth:360,innerHeight:800,history:{
      replaceState(_,__,url){urls.push(url);location.href=new URL(url,location).href}
    }});
    return create(ctx,opts);
  });
  const h=desk({snapshot:null});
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
