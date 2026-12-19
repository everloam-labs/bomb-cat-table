'use strict';
const engine=require('../core/engine.js');
const meta=require('../core/card-meta.js');
const brain=require('../core/ai-personas.js');
const session=require('../core/session.js');
const {createInput}=require('../ui/input.js');
const {createAssetPool}=require('../ui/assets.js');
const {computeLayout}=require('../ui/layout.js');
const {box}=require('../ui/theme.js');
const {drawCard}=require('../ui/components/card-view.js');
const {drawAvatar}=require('../ui/components/avatar.js');
const {drawToast}=require('../ui/components/toast.js');
const {createCodexModal,R,text,rectButton,distributed,cardImage}=require('./codex-modal.js');
const {createGuideModal}=require('./guide-modal.js');

const ROOM=/^[A-Z0-9]{4,6}$/;
const STORE_NICK='miao.lobby.nick',STORE_AI='miao.lobby.ai';
const HERO=[null,'defuse','bomb','nope','attack']; // curated cover, not a card catalogue
const nSeats=Math.max(2,Math.min(8,engine.names.length));
const roomCode=value=>String(value??'').trim().toUpperCase();

function pull(storage,key,fallback){
  try {return storage?.get?.(key)??fallback;} catch {return fallback;}
}
function push(storage,key,value){
  try {storage?.set?.(key,value);} catch { /* No storage on an unsupported host. */ }
}
function createLobbyScene({manager,adapter,services={},invalidate=()=>{}}) {
  const {online,ai,input,assets,ctx}=services;
  const state={mode:'solo',seats:4,nickname:pull(adapter.storage,STORE_NICK,'玩家'),code:'',room:null,
    available:false,preferAI:pull(adapter.storage,STORE_AI,true)!==false,roomAI:false,modal:null,
    message:'',messageUntil:0,fan:2,lanterns:[0,0,0],busy:false,pendingStart:false};
  let metrics=null,unsubscribe=null,offKeyboard=null,active=false,sequence=0,lifetime=0,painted=[];
  let codex=null,guide=null;
  const time=()=>Date.now();
  let cachedSave,cachedHasSave=false;
  const touched=()=>invalidate();
  const show=(message,ms=2300)=>{
    state.message=String(message||'');state.messageUntil=message?time()+ms:0;touched();
  };
  function dismiss(){state.modal=null;touched();}
  function openCodex(){codex=createCodexModal({invalidate:touched,onClose:dismiss});state.modal='codex';touched();}
  function openGuide(){guide=createGuideModal({onCodex:openCodex,onClose:dismiss});state.modal='guide';touched();}
  function setSeats(number){
    if(!Number.isInteger(number)||number<2||number>nSeats)return false;
    state.seats=number;touched();return true;
  }
  function setMode(mode){
    if(state.room||state.busy)return false;
    state.mode=mode==='online'?'online':'solo';touched();return true;
  }
  function soloAIEnabled(){return state.available&&state.preferAI;}
  function soloRoster(){return Array.from({length:state.seats},(_,i)=>({name:engine.names[i],avatar:i}));}
  function view(){return {mode:state.mode,seats:state.seats,room:state.room,modal:state.modal,nickname:state.nickname,
    code:state.code,busy:state.busy,available:state.available,soloAI:soloAIEnabled(),roomAI:state.roomAI,
    button:'开始 '+state.seats+' 人局',roster:soloRoster(),controls:painted.map(({id,rect})=>({id,rect:{...rect}}))};}
  function startSolo(){if(state.mode!=='solo'||state.busy||state.room)return false;
    manager.go('table',{mode:'solo',seats:state.seats,aiEnabled:soloAIEnabled()});return true;}
  function savedGame(){
    const raw=pull(adapter.storage,'miao.table.v1',null);
    if(raw===cachedSave)return cachedHasSave;
    cachedSave=raw;
    try {const save=session.resume(raw);cachedHasSave=!!save?.s&&save.s.phase!=='end';}
    catch {cachedHasSave=false;}
    return cachedHasSave;
  }
  function resumeGame(){
    if(state.mode!=='solo'||state.busy||state.room||!savedGame())return false;
    manager.go('table',{mode:'solo',restore:true,aiEnabled:soloAIEnabled()});return true;
  }
  function toggleAI(){
    if(!state.available)return false;
    if(state.room){if(!state.room.isHost||!state.room.fillBots)return false;state.roomAI=!state.roomAI;}
    else{state.preferAI=!state.preferAI;push(adapter.storage,STORE_AI,state.preferAI);}
    touched();return true;
  }
  function setNick(value){const clean=String(value??'').trim().slice(0,12);state.nickname=clean||'玩家';
    push(adapter.storage,STORE_NICK,state.nickname);touched();}
  function keys(field){
    offKeyboard?.(); offKeyboard=null;
    if(!adapter.showKeyboard){show('当前设备无法打开键盘');return;}
    const isRoom=field==='code';
    offKeyboard=adapter.showKeyboard({defaultValue:isRoom?state.code:state.nickname,maxLength:isRoom?6:12},value=>{
      if(!active)return;
      if(isRoom){state.code=roomCode(value).slice(0,6);touched();}
      else setNick(value);
    });
  }
  function updateRoom(room){
    if(!active||!room||roomCode(room.code)!==state.code)return;
    const first=!state.room;
    state.busy=false;state.room=room;
    if(first)state.roomAI=state.available&&state.preferAI;
    if(room.phase==='play'&&room.state){
      state.pendingStart=false;manager.go('table',{mode:'online',online,room});return;
    }
    if(first)state.pendingStart=false;
    touched();
  }
  function status(value){
    if(!active)return;const status=typeof value==='string'?value:value?.status;
    if(['failed','disconnected','closed','expired','exhausted'].includes(status)){
      state.busy=false;state.pendingStart=false;show('连接中断，请重试或返回大厅');
    }
  }
  function handleError(error){
    if(!active)return;state.busy=false;state.pendingStart=false;
    show(typeof error==='string'?error:error?.message||'联机暂不可用，请重试');
  }
  function join(value=state.code,{supersede=false}={}){
    const code=roomCode(value);
    if(!online||(!supersede&&state.busy))return false;
    if(!ROOM.test(code)){show('请输入正确的房号');return false;}
    if(state.room?.code===code&&state.room.phase==='lobby')return true;
    const seq=++sequence;state.mode='online';state.code=code;state.room=null;state.busy=true;state.pendingStart=false;
    const onRoom=unsubscribe?undefined:updateRoom;
    try {
      const result=online.connect({code,name:state.nickname,onRoom,onStatus:unsubscribe?undefined:status,onError:unsubscribe?undefined:handleError});
      if(result?.catch)result.catch(error=>{if(active&&seq===sequence)handleError(error);});
      if(result===false){handleError();return false;}
    } catch (error) {handleError(error);return false;}
    touched();return true;
  }
  async function createRoom(){
    if(!online||state.busy)return false;
    const seq=++sequence;
    state.mode='online';state.busy=true;touched();
    try {
      const result=await online.createRoom();
      if(!active||seq!==sequence)return false;
      state.busy=false;
      if(!result?.ok||!result.code){handleError(result?.error);return false;}
      return join(result.code);
    } catch(error){if(active&&seq===sequence)handleError(error);return false;}
  }
  function leave(){
    sequence++;online?.disconnect?.({explicit:true});state.code='';state.room=null;state.busy=false;state.pendingStart=false;
    state.mode='online';touched();return true;
  }
  function configure(change){
    if(!state.room?.isHost||state.room.phase!=='lobby')return false;
    const roster=state.room.roster||[];
    if(change.maxSeats && change.maxSeats<roster.length)return false;
    const ok=online.send({type:'configure',...change});if(ok===false){handleError();return false;}
    return true;
  }
  function share(){
    if(!state.room?.code)return false;
    try{const result=adapter.shareRoom(state.room.code,state.nickname);
      if(result===false){show('当前设备无法转发');return false;}return true;
    } catch (error) {handleError(error);return false;}
  }
  function canStart(){
    const room=state.room;return !!(room?.isHost&&!state.pendingStart&&(room.fillBots||(room.roster||[]).filter(x=>x.kind!=='bot'&&x.connected).length>=2));
  }
  function startOnline(){
    if(!canStart())return false;
    const model=state.available&&state.roomAI&&state.room.fillBots?brain.models[0]:null;
    state.pendingStart=true;const sent=online.send({type:'start',aiModel:model});if(sent===false){handleError();return false;}
    touched();return true;
  }
  function enter(params={}){
    active=true;state.busy=false;state.pendingStart=false;
    if(!state.modal)painted=[];
    if(online?.subscribe) unsubscribe=online.subscribe({onRoom:updateRoom,onStatus:status,onError:handleError});
    const target=params.roomCode||params.code||'';
    const existing=params.room&&typeof params.room==='object'?params.room:online?.getSnapshot?.();
    if(ROOM.test(roomCode(target))&&existing?.code!==roomCode(target))join(target,{supersede:true});
    else if(existing?.phase==='lobby'&&existing.code){
      state.code=existing.code;state.mode='online';updateRoom(existing);
    } else if(ROOM.test(roomCode(target)))join(target,{supersede:true});
    const at=++lifetime;
    Promise.resolve().then(()=>ai?.status?.()).then(result=>{
      if(!active||at!==lifetime)return;
      state.available=result?.available===true||result===true;
      if(state.room?.isHost&&state.available&&state.preferAI)state.roomAI=true;
      touched();
    },()=>{});
    touched();
  }
  function exit(){active=false;sequence++;lifetime++;unsubscribe?.();unsubscribe=null;
    offKeyboard?.();offKeyboard=null;input?.setZones?.([]);state.modal=null;}
  function onShow(options){
    const code=roomCode(options?.query?.room||options?.roomCode);
    if(ROOM.test(code)&&code!==state.room?.code&&!(state.busy&&state.code===code))join(code,{supersede:true});
  }
  function onHide(){offKeyboard?.();offKeyboard=null;input?.cancel?.();}
  function flash(i){state.lanterns[i]=time()+360;services.audio?.unlock?.();services.audio?.playSfx?.('tap');touched();}
  function fan(i){state.fan=i;services.audio?.unlock?.();services.audio?.playSfx?.('lift');touched();}
  function paintSolo(ctx,p,zones){
    const tap=()=>{services.audio?.unlock?.();services.audio?.playSfx?.('tap');};
    const W=p.width,gap=3,head=R(p.x,p.y,W,44),seven=Array.from({length:nSeats-1},(_,i)=>i+2);
    seven.forEach((n,i)=>rectButton(ctx,zones,'seats-'+n,distributed(head,i,seven.length,gap),n+'人',()=>{tap();setSeats(n)},
      {variant:'tab',selected:state.seats===n}));
    const height=p.height, rosterY=p.y+48,rosterH=Math.max(27,Math.min(38,height-162));
    drawRoster(ctx,p,rosterY,rosterH,soloRoster());
    const footer=p.y+height-44;
    const aiW=Math.min(112,W*.36), aiRect=R(p.x+W-aiW,footer-48,aiW,44);
    rectButton(ctx,zones,'solo-ai',aiRect,state.available?'AI 大脑':'普通电脑',()=>{tap();toggleAI()},
      {variant:'toggle',selected:soloAIEnabled(),disabled:!state.available});
    const noteW=W-aiW-8;
    const ruleX=p.x+3, y=Math.min(footer-35,rosterY+rosterH+10);
    text(ctx,'摸牌结束回合 · 有泻火能救命',ruleX,y,{size:Math.min(12,noteW/13.5)});
    text(ctx,'猫牌可组合 · '+(state.seats-1)+' 张炸弹',ruleX,y+17,{size:Math.min(12,noteW/11)});
    const restore=savedGame(),startW=restore?W*.62:W;
    rectButton(ctx,zones,'start-solo',R(p.x,footer,startW,44),'开始 '+state.seats+' 人局',()=>{tap();startSolo()},{variant:'primary'});
    if(restore)rectButton(ctx,zones,'resume-solo',R(p.x+startW+5,footer,W-startW-5,44),'继续上局',()=>{tap();resumeGame()},{variant:'secondary'});
  }
  function drawRoster(ctx,p,y,h,roster){
    const each=p.width/Math.max(1,roster.length),w=Math.min(h,each-4);
    roster.forEach((m,i)=>drawAvatar(ctx,R(p.x+each*i+(each-w)/2,y,w,w),{
      image:assets?.imageFor('avatars',m.avatar),label:m.name,active:!!m.isHost
    }));
  }
  function paintJoin(ctx,p,zones){
    const top=R(p.x,p.y,p.width,44), next=R(p.x,p.y+52,p.width,44), last=R(p.x,p.y+104,p.width,44);
    rectButton(ctx,zones,'nickname',top,'昵称 · '+state.nickname,()=>keys('name'),{variant:'secondary',disabled:state.busy});
    rectButton(ctx,zones,'create-room',next,state.busy?'连接中…':'创建好友房',createRoom,{variant:'primary',disabled:state.busy});
    rectButton(ctx,zones,'room-code',distributed(last,0,2),state.code||'输入 4 位房号',()=>keys('code'),{variant:'secondary',disabled:state.busy});
    rectButton(ctx,zones,'join-room',distributed(last,1,2),'加入房间',()=>join(),{variant:'secondary',disabled:state.busy});
    if(p.height>=166)text(ctx,'可免登录分享链接 · 空位可由电脑补齐',p.x+p.width/2,p.y+162,{align:'center',size:11});
  }
  function paintWaiting(ctx,p,zones){
    const room=state.room;
    text(ctx,'好友房 · '+room.code,p.x+p.width/2,p.y+21,{size:26,align:'center',weight:'900'});
    const roster=room.roster||[];drawRoster(ctx,p,p.y+48,43,roster);
    let y=p.y+98;
    if(room.isHost){
      const n=room.maxSeats||4, row=R(p.x,y,p.width,44);
      rectButton(ctx,zones,'room-minus',distributed(row,0,3),'席位 −',()=>configure({maxSeats:n-1}),{variant:'secondary',disabled:n<=Math.max(2,roster.length)});
      text(ctx,n+' 席',p.x+p.width/2,y+22,{align:'center',size:15});
      rectButton(ctx,zones,'room-plus',distributed(row,2,3),'席位 +',()=>configure({maxSeats:n+1}),{variant:'secondary',disabled:n>=nSeats});
      const switches=R(p.x,y+49,p.width,44);
      rectButton(ctx,zones,'room-bots',distributed(switches,0,2),room.fillBots?'电脑补位 · 开':'电脑补位 · 关',()=>configure({fillBots:!room.fillBots}),{variant:'toggle',selected:room.fillBots});
      rectButton(ctx,zones,'room-ai',distributed(switches,1,2),state.available?'AI 大脑':'普通电脑',toggleAI,
        {variant:'toggle',selected:state.roomAI&&room.fillBots,disabled:!state.available||!room.fillBots});
      y+=100;
    } else {
      text(ctx,'正在等房主开局',p.x+p.width/2,y+16,{align:'center',size:15});
      y+=39;
    }
    rectButton(ctx,zones,'share-room',R(p.x,y,p.width,44),'转发给微信好友',share,{variant:'primary'});
    const lower=R(p.x,y+50,p.width,44);
    rectButton(ctx,zones,'leave-room',distributed(lower,0,2),'离开房间',leave,{variant:'secondary'});
    rectButton(ctx,zones,'start-room',distributed(lower,1,2),state.pendingStart?'开局中…':room.isHost?'开始好友局':'等待房主',startOnline,{variant:'primary',disabled:!canStart()});
  }
  function imageCover(ctx,img,x,y,w,h){
    if(!img)return;const iw=img.width||w,ih=img.height||h;
    const ratio=Math.max(w/iw,h/ih),cw=w/ratio,ch=h/ratio;
    ctx.drawImage(img,(iw-cw)/2,(ih-ch)/2,cw,ch,x,y,w,h);
  }
  function render(){
    if(!metrics||!ctx)return false;
    const animated=input?.tick?.(Date.now())===true;
    const {safe,width,height,lobby}=computeLayout(metrics),{masthead,hero,tabs,panel,dock}=lobby;
    const now=time(),zones=[];
    zones.pressedId=input?.state?.pressedId;
    services.prepareCanvas?.(metrics);
    ctx.fillStyle='#231917';ctx.fillRect(0,0,width,height);
    imageCover(ctx,assets?.imageFor('bgLobby'),0,0,width,height);
    if(state.room){
      const width=Math.min(440,safe.width-12);
      paintWaiting(ctx,R(safe.x+(safe.width-width)/2,masthead.y+8,width, safe.height-16),zones);
    } else {
      paintTitle(ctx,masthead,hero,now,zones);
      const cTop=tabs.y-7,cBot=dock.y+dock.height+7;
      const bodyCard=R(tabs.x-4,cTop,tabs.width+8,Math.max(80,cBot-cTop));
      ctx.save();
      const grad=ctx.createLinearGradient?.(bodyCard.x,bodyCard.y,bodyCard.x+bodyCard.width*.35,bodyCard.y+bodyCard.height);
      if(grad){grad.addColorStop(0,'#412619eb');grad.addColorStop(1,'#211613f2');}
      box(ctx,bodyCard,grad||'#2a1a14f0','#231917',20,2.2);
      box(ctx,R(bodyCard.x+3,bodyCard.y+3,bodyCard.width-6,bodyCard.height-6),null,'#d99950cc',17,1.4);
      box(ctx,R(bodyCard.x+6,bodyCard.y+6,bodyCard.width-12,bodyCard.height-12),null,'#69361daa',14,1.2);
      ctx.restore();
      const tapSound=()=>{services.audio?.unlock?.();services.audio?.playSfx?.('tap');};
      rectButton(ctx,zones,'mode-solo',distributed(tabs,0,2),'单机牌桌',()=>{tapSound();setMode('solo')},{variant:'tab',selected:state.mode==='solo',disabled:state.busy});
      rectButton(ctx,zones,'mode-online',distributed(tabs,1,2),'好友开房',()=>{tapSound();setMode('online')},{variant:'tab',selected:state.mode==='online',disabled:state.busy});
      if(state.mode==='solo')paintSolo(ctx,panel,zones);else paintJoin(ctx,panel,zones);
      const codexR=distributed(dock,0,2),guideR=distributed(dock,1,2);
      rectButton(ctx,zones,'open-codex',codexR,'    卡牌图鉴 · '+engine.keys.length,()=>{tapSound();openCodex()},{variant:'secondary'});
      rectButton(ctx,zones,'open-guide',guideR,'    玩法速览 · 30秒',()=>{tapSound();openGuide()},{variant:'secondary'});
      if(codexR.width>92){
        drawCard(ctx,R(codexR.x+8,codexR.y+8,17,24),{type:'bomb',image:cardImage(assets,'bomb'),angle:-.15});
        drawCard(ctx,R(codexR.x+16,codexR.y+9,17,24),{type:'defuse',image:cardImage(assets,'defuse'),angle:.14});
      }
      if(guideR.width>92){
        const gR=R(guideR.x+10,guideR.y+(guideR.height-22)/2,22,22);
        box(ctx,gR,'#ffd879','#231917',11,1.5);
        text(ctx,'?',gR.x+11,gR.y+11.5,{align:'center',size:13,weight:900,fill:'#2c180a'});
      }
    }
    if(state.modal){zones.length=0;(state.modal==='codex'?codex:guide).render(ctx,safe,assets,zones);}
    if(state.message&&state.messageUntil>now)drawToast(ctx,R(safe.x+10,safe.y+safe.height-46,safe.width-20,36),{message:state.message});
    const surface=state.room?'room:'+state.room.code:state.busy?'connecting:'+state.mode+':'+state.code:state.mode;
    const overlay=state.modal==='codex'?'codex:'+codex.inputScope():state.modal||'base';
    painted=zones;input?.setZones?.(zones,'lobby:'+surface+':'+overlay);
    return animated||state.lanterns.some(x=>x>now)||state.messageUntil>now;
  }
  function paintTitle(ctx, masthead, hero, now, zones){
    const center=masthead.x+masthead.width/2, ty=masthead.y+Math.max(18,masthead.height*.42);
    ctx.save();ctx.translate(center,ty);ctx.rotate(-.055);ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='900 '+Math.max(20,Math.min(28,masthead.height*.56))+'px sans-serif';ctx.lineWidth=5.5;
    ctx.strokeStyle='#231917';ctx.strokeText('亮境工坊 · 炸弹猫',0,0);ctx.fillStyle='#ffe29b';ctx.fillText('亮境工坊 · 炸弹猫',0,0);ctx.restore();
    const skipForTitle=[.095,.5,.905];
    skipForTitle.forEach((off,i)=>{
      const cx=masthead.x+masthead.width*off;
      const y=i===1?masthead.y+4:masthead.y+18;
      // Use small tappable lanterns above/outside the actual title. Decoration only.
      const x=Math.max(masthead.x,Math.min(masthead.x+masthead.width-44,cx-22)),q=R(x,y-14,44,44);
      let power=Math.max(0,(state.lanterns[i]-now)/360);
      ctx.save();ctx.fillStyle=power>0?'#ffe0af':'#cc7738';ctx.shadowBlur=power*25+6;ctx.shadowColor='#ffaf4a';
      ctx.beginPath();ctx.ellipse(cx,y+3,8+power*3,10+power*2,0,0,2*Math.PI);ctx.fill();
      ctx.shadowBlur=0;ctx.strokeStyle='#803a22';ctx.lineWidth=1.4;
      ctx.beginPath();ctx.moveTo(cx-5,y-5);ctx.lineTo(cx-4,y-10);ctx.lineTo(cx-1,y-7);ctx.moveTo(cx+5,y-5);ctx.lineTo(cx+4,y-10);ctx.lineTo(cx+1,y-7);ctx.stroke();ctx.restore();
      zones.push({id:'lantern-'+i,rect:q,onTap:()=>flash(i)});
    });
    const h=Math.max(42,Math.min(116,hero.height-32)),w=h*.72, centers=hero.x+hero.width/2;
    const pitch=Math.min(w*.78,(hero.width-w-23)/4),y=hero.y+9;
    HERO.forEach((id,i)=>{
      const left=centers+(i-2)*pitch-w/2, card=R(left,y+Math.abs(i-2)*5,w,h);
      const active=i===state.fan, pic=id?cardImage(assets,id):assets?.imageFor('back');
      const shown={...card,y:card.y-(active?3:0)};
      drawCard(ctx,shown,{type:id,image:pic,back:!id,angle:(i-2)*.105,selected:active});
      if(id==='bomb'){
        const a=shown.x+shown.width*.82,b=shown.y+shown.height*.20;
        ctx.save();ctx.strokeStyle='#ffe279';ctx.lineWidth=1.5;ctx.beginPath();
        ctx.moveTo(a-5,b);ctx.lineTo(a+5,b);ctx.moveTo(a,b-5);ctx.lineTo(a,b+5);ctx.stroke();ctx.restore();
      }
      const span=i===0||i===HERO.length-1?(w+pitch)/2:pitch;
      const tapX=i===0?left:i===HERO.length-1?left+(w-pitch)/2:left+(w-pitch)/2;
      zones.push({id:'hero-'+i,rect:R(tapX,hero.y,span,Math.max(44,hero.height-18)),onTap:()=>fan(i)});
    });
    const id=HERO[state.fan],line=id?meta.QUIPS[id]:'夜市开张，下一张牌是谁的？';
    text(ctx,'“'+line+'”',centers,hero.y+hero.height-9,{align:'center',size:12,fill:'#ffdc9a'});
  }
  return {enter,exit,onShow,onHide,resize(value){metrics=value;touched();},render,view,setSeats,setMode,
    startSolo,toggleAI,setNick,createRoom,join,share,leave,configure,startOnline,openCodex,openGuide,dismiss,
    getCodex:()=>codex,getGuide:()=>guide};
}


function installLobby(app) {
  const {manager,adapter,services}=app;
  const paint=()=>manager.invalidate();
  services.input=createInput({invalidate:paint});
  services.assets=createAssetPool({createImage:()=>adapter.createImage(),manifest:require('../assets/manifest.js'),onChange:paint});
  let lastCanvasMetrics='';
  services.prepareCanvas=metrics=>{
    if(!services.canvas||!services.ctx)return;
    const {width,height,dpr}=computeLayout(metrics),Density=dpr||1;
    const key=width+'x'+height+'@'+Density;
    if(key!==lastCanvasMetrics){
      lastCanvasMetrics=key;
      services.canvas.width=Math.round(width*Density);services.canvas.height=Math.round(height*Density);
    }
    services.ctx.setTransform?.(Density,0,0,Density,0,0);
  };
  function touch(kind,event){
    const candidates=event?.changedTouches||event?.touches||[];
    if(kind==='cancel'&&!candidates.length){services.input.cancel();return;}
    for(const item of candidates){
      const x=Number(item.clientX??item.x), y=Number(item.clientY??item.y);
      if(!Number.isFinite(x)||!Number.isFinite(y))continue;
      // RAF and DOM style event stamps can have differing origins on WeChat;
      // input timers and render ticks use the same epoch throughout.
      services.input[kind]({x,y,id:item.identifier??0,time:Date.now()});
    }
  }
  const offTouch=adapter.onTouch?.({
    start:event=>{services.audio?.unlock?.();touch('start',event)},move:event=>touch('move',event),
    end:event=>touch('end',event),cancel:event=>touch('cancel',event)
  });
  manager.register('lobby',createLobbyScene);
  const offRoom=adapter.onLaunchRoom?.(value=>{
    const code=roomCode(value?.query?.room??value);
    if(!ROOM.test(code)||services.online?.code?.()===code)return;
    if(manager.currentName!=='lobby')manager.go('lobby',{roomCode:code});
  });
  const dispose=app.destroy;
  app.destroy=()=>{offRoom?.();offTouch?.();dispose();};
}
function openInitialLobby(app) {
  const room=app.adapter.readLaunchRoom?.();
  app.manager.go('lobby',room?{roomCode:room}:{});
}

module.exports={createLobbyScene,installLobby,openInitialLobby};
