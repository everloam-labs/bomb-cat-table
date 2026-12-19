'use strict';
const engine=require('../core/engine.js');
const meta=require('../core/card-meta.js');
const brain=require('../core/ai-personas.js');
const session=require('../core/session.js');
const {createInput}=require('../ui/input.js');
const {createAssetPool}=require('../ui/assets.js');
const {computeLayout}=require('../ui/layout.js');
const {box,theme,clamp,clearShadow}=require('../ui/theme.js');
const {drawCard}=require('../ui/components/card-view.js');
const {drawAvatar}=require('../ui/components/avatar.js');
const {drawToast}=require('../ui/components/toast.js');
const {createCodexModal,R,text,rectButton,distributed,cardImage}=require('./codex-modal.js');
const {createGuideModal}=require('./guide-modal.js');

const ROOM=/^[A-Z0-9]{4,6}$/;
const STORE_NICK='miao.lobby.nick',STORE_AI='miao.lobby.ai';
const HERO=[null,'defuse','bomb','nope','attack']; // curated cover, not a card catalogue
const FAN_ORDER=[0,4,1,3,2];
const FAN_MOVE_MS=260,FAN_PULSE_MS=220;
const easeOutCubic=t=>1-Math.pow(1-t,3);
const easeOutBack=t=>{const u=t-1;return 1+3.1*u*u*u+2.1*u*u;};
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
  const state={mode:'solo',configOpen:false,joinOpen:false,seats:4,nickname:pull(adapter.storage,STORE_NICK,'玩家'),code:'',room:null,
    available:false,preferAI:pull(adapter.storage,STORE_AI,true)!==false,roomAI:false,modal:null,
    message:'',messageUntil:0,fan:2,fanTouched:false,fanPrev:-1,
    fanAnim:HERO.map(()=>({from:0,to:0,at:0,pulseAt:0})),lanterns:[0,0,0],busy:false,pendingStart:false};
  let metrics=null,unsubscribe=null,offKeyboard=null,active=false,sequence=0,lifetime=0,painted=[];
  let codex=null,guide=null;
  const time=()=>services.now?services.now():Date.now();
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
  function view(){return {configOpen:state.configOpen,mode:state.mode,seats:state.seats,room:state.room,modal:state.modal,nickname:state.nickname,
    code:state.code,busy:state.busy,available:state.available,soloAI:soloAIEnabled(),roomAI:state.roomAI,fan:state.fan,fanTouched:state.fanTouched,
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
  function fanFocus(i,now){
    const a=state.fanAnim[i];
    if(!a.at)return a.to;
    const p=clamp((now-a.at)/FAN_MOVE_MS,0,1);
    if(p>=1)return a.to;
    const k=a.to>a.from?easeOutBack(p):easeOutCubic(p);
    return a.from+(a.to-a.from)*k;
  }
  function fanPulse(i,now){
    const at=state.fanAnim[i].pulseAt;
    if(!at||now<at||now-at>=FAN_PULSE_MS)return 0;
    const p=(now-at)/FAN_PULSE_MS;
    return Math.sin(p*Math.PI)*(1-.3*p);
  }
  function fanBusy(now){
    return state.fanAnim.some(a=>(a.at>0&&now-a.at<FAN_MOVE_MS)||(a.pulseAt>0&&now-a.pulseAt<FAN_PULSE_MS));
  }
  function flash(i){state.lanterns[i]=time()+360;services.audio?.unlock?.();services.audio?.playSfx?.('tap');touched();}
  function fan(i){
    const now=time();
    if(state.fanTouched&&state.fan!==i)state.fanPrev=state.fan;
    state.fan=i;state.fanTouched=true;
    state.fanAnim.forEach((a,k)=>{
      const cur=fanFocus(k,now),target=k===i?1:0;
      if(Math.abs(cur-target)>.001||a.to!==target){a.from=cur;a.to=target;a.at=now;}
    });
    state.fanAnim[i].pulseAt=now;
    services.audio?.unlock?.();services.audio?.playSfx?.('lift');touched();
  }
  function toggleConfig(open=!state.configOpen){
    state.configOpen=!!open;
    touched();
  }
  function paintSolo(ctx,p,zones){
    const tap=()=>{services.audio?.unlock?.();services.audio?.playSfx?.('tap');};
    const W=p.width, footer=p.y+p.height-56;
    const summary=state.seats+' 人局 · '+(state.seats-1)+' 颗炸弹 · AI 大脑'+(soloAIEnabled()?'开':'关');
    const row=R(p.x,p.y+(state.configOpen?0:(p.height-136)/2),W,state.configOpen?44:58);
    box(ctx,row,'rgba(22,12,8,.58)','rgba(242,194,121,.35)',14,1);
    text(ctx,summary,row.x+12,row.y+row.height/2,{size:W<300?12:14,fill:theme.cream});
    text(ctx,state.configOpen?'收起 ▴':'调整 ▾',row.x+W-12,row.y+row.height/2,{size:13,align:'right',fill:theme.gold});
    zones.push({id:'solo-config',rect:row,onTap:()=>toggleConfig()});
    if(state.configOpen){
      const head=R(p.x,p.y+48,W,44);
      Array.from({length:nSeats-1},(_,i)=>i+2).forEach((n,i)=>
        rectButton(ctx,zones,'seats-'+n,distributed(head,i,nSeats-1,5),n+'人',()=>{tap();setSeats(n)},
          {radius:8,fontSize:13,selected:state.seats===n}));
      const roster=soloRoster().slice(1), aiW=Math.min(110,W*.35);
      const space=W-aiW-7, step=Math.min(40,space/roster.length);
      const cy=(p.y+92+footer)/2;
      roster.forEach((m,i)=>{
        const d=Math.min(step-1,36);
        drawAvatar(ctx,R(p.x+i*step,cy-d/2,d,d),{round:true,image:assets?.imageFor('avatars',m.avatar)});
      });
      rectButton(ctx,zones,'solo-ai',R(p.x+W-aiW,cy-22,aiW,44),'AI 大脑',()=>{tap();toggleAI()},
        {variant:'toggle',selected:soloAIEnabled(),disabled:!state.available,fontSize:13});
    }
    const restore=savedGame(),startW=restore?W*.62:W;
    rectButton(ctx,zones,'start-solo',R(p.x,footer,startW,54),restore?'开新局':'开始 '+state.seats+' 人局',()=>{tap();startSolo()},{variant:'primary',fontSize:19});
    if(restore)rectButton(ctx,zones,'resume-solo',R(p.x+startW+5,footer,W-startW-5,54),'继续上局',()=>{tap();resumeGame()});
  }
  function drawRoster(ctx,p,y,h,roster){
    const each=p.width/Math.max(1,roster.length),w=Math.min(h,each-4);
    roster.forEach((m,i)=>drawAvatar(ctx,R(p.x+each*i+(each-w)/2,y,w,w),{
      image:assets?.imageFor('avatars',m.avatar),label:m.name,active:!!m.isHost
    }));
  }
  function paintJoin(ctx,p,zones){
    const y=p.y+(p.height-174)/2;
    const top=R(p.x,y,p.width,44), next=R(p.x,y+52,p.width,56), last=R(p.x,y+122,p.width,48);
    text(ctx,'昵称：'+state.nickname+'  ›',p.x+p.width/2,y+22,{align:'center',size:15,fill:theme.cream});
    if(!state.busy)zones.push({id:'nickname',rect:top,onTap:()=>keys('name')});
    rectButton(ctx,zones,'create-room',next,state.busy?'连接中…':'创建好友房',createRoom,{variant:'primary',disabled:state.busy});
    if(!state.joinOpen){
      rectButton(ctx,zones,'join-toggle',last,'输入房号加入',()=>{state.joinOpen=true;touched()},{disabled:state.busy});
      return;
    }
    rectButton(ctx,zones,'room-code',distributed(last,0,2),state.code||'输入 4 位房号',()=>keys('code'),{variant:'secondary',disabled:state.busy});
    rectButton(ctx,zones,'join-room',distributed(last,1,2),'加入房间',()=>join(),{variant:'secondary',disabled:state.busy});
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
    ctx.drawImage(img,(iw-cw)*.26,0,cw,ch,x,y,w,h);
  }
  function render(){
    if(!metrics||!ctx)return false;
    const animated=input?.tick?.(time())===true;
    const {safe,width,height,lobby,modalSafe,header}=computeLayout(metrics),{masthead,hero,tabs,panel,dock}=lobby;
    const now=time(),zones=[];
    for(const region of [masthead,tabs,panel,dock]){
      const pad=Math.min(20,Math.max(0,(region.width-314)/2));
      region.x+=pad;region.width-=pad*2;
    }
    zones.pressedId=input?.state?.pressedId;
    services.prepareCanvas?.(metrics);
    ctx.fillStyle='#231917';ctx.fillRect(0,0,width,height);
    imageCover(ctx,assets?.imageFor('bgLobby'),0,0,width,height);
    const shade=ctx.createLinearGradient?.(0,0,0,height);
    if(shade){
      shade.addColorStop(.18,'rgba(22,15,12,0)');shade.addColorStop(.97,'rgba(22,15,12,.68)');
      ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);
    }
    if(state.room){
      const width=Math.min(440,safe.width-12);
      paintWaiting(ctx,R(safe.x+(safe.width-width)/2,modalSafe.y+8,width,modalSafe.height-16),zones);
    } else {

      const cTop=masthead.y-9,cBot=dock.y+dock.height+7;
      const bodyCard=R(tabs.x-14,cTop,tabs.width+28,Math.max(80,cBot-cTop));
      ctx.save();
      const grad=ctx.createLinearGradient?.(bodyCard.x,bodyCard.y,bodyCard.x+bodyCard.width*.35,bodyCard.y+bodyCard.height);
      if(grad){grad.addColorStop(0,'rgba(65, 38, 25, 0.922)');grad.addColorStop(1,'rgba(33, 22, 19, 0.949)');}
      box(ctx,bodyCard,grad||'rgba(42, 26, 20, 0.941)','rgba(239,190,114,.72)',20,1);
      ctx.restore();
      paintTitle(ctx,masthead,hero,now,zones);
      rectButton(ctx,zones,'lobby-audio',R(header.x,header.y,44,44),services.audio?.muted?'静音':'♫',
        ()=>{services.audio?.setMuted?.(!services.audio?.muted);touched()},{round:true,fontSize:services.audio?.muted?12:21});
      box(ctx,R(tabs.x-3,tabs.y-4,tabs.width+6,48),'#1b110e','#59392b',24,1);
      const tapSound=()=>{services.audio?.unlock?.();services.audio?.playSfx?.('tap');};
      rectButton(ctx,zones,'mode-solo',distributed(tabs,0,2),'单机练习',()=>{tapSound();setMode('solo')},{variant:'tab',selected:state.mode==='solo',disabled:state.busy});
      rectButton(ctx,zones,'mode-online',distributed(tabs,1,2),'好友开房',()=>{tapSound();setMode('online')},{variant:'tab',selected:state.mode==='online',disabled:state.busy});
      if(state.mode==='solo')paintSolo(ctx,panel,zones);else paintJoin(ctx,panel,zones);
      const codexR=distributed(dock,0,2),guideR=distributed(dock,1,2);
      [codexR,guideR].forEach((r,i)=>{
        rectButton(ctx,zones,i?'open-guide':'open-codex',r,'',()=>{tapSound();i?openGuide():openCodex()},{variant:i?'secondary':'jade'});
        text(ctx,i?'玩法速览':'卡牌图鉴',r.x+40,r.y+15,{size:13,weight:800});
        text(ctx,i?'30 秒看懂规则':engine.keys.length+' 张手绘全开放',r.x+40,r.y+32,{size:11.5,fill:'#fff2dc'});
      });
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
    if(state.modal){zones.length=0;(state.modal==='codex'?codex:guide).render(ctx,modalSafe,assets,zones);}
    if(state.message&&state.messageUntil>now)drawToast(ctx,R(safe.x+10,safe.y+safe.height-46,safe.width-20,36),{message:state.message});
    const surface=state.room?'room:'+state.room.code:state.busy?'connecting:'+state.mode+':'+state.code:state.mode;
    const overlay=state.modal==='codex'?'codex:'+codex.inputScope():state.modal||'base';
    painted=zones;input?.setZones?.(zones,'lobby:'+surface+':'+overlay);
    return animated||fanBusy(now)||state.lanterns.some(x=>x>now)||state.messageUntil>now;
  }
  function paintTitle(ctx, masthead, hero, now, zones){
    const mid=masthead.x+masthead.width/2, top=masthead.y;
    text(ctx,'亮境工坊 · 免登录即玩',mid,top+14,{size:13,align:'center'});
    ctx.save();ctx.translate(mid,top+masthead.height/2+14);ctx.rotate(-.055);
    ctx.transform?.(1,0,-.09,1,0,0);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
    ctx.font='900 '+(masthead.height<80?33:masthead.height<100?41:52)+'px '+theme.font;
    for(const [dy,color] of [[6,'#160e0b'],[4,'#9c3d18'],[0,'#231917']]){
      ctx.lineWidth=7;ctx.strokeStyle=color;ctx.strokeText('炸弹猫',0,dy);
    }
    ctx.fillStyle='#ffe396';ctx.fillText('炸弹猫',0,0);ctx.restore();
    [.1,.5,.9].forEach((off,i)=>zones.push({id:'lantern-'+i,
      rect:R(hero.x+hero.width*off-22,hero.y,44,44),onTap:()=>flash(i)}));
    const base=hero.y+hero.height, gap=hero.height<115?29:48;
    const h=Math.max(32,Math.min(128,(hero.height-gap)/1.24)),pitch=h*.39;
    const order=FAN_ORDER.slice();
    if(state.fanTouched){
      if(state.fanPrev>=0&&state.fanPrev!==state.fan&&fanFocus(state.fanPrev,now)>.01){
        order.splice(order.indexOf(state.fanPrev),1);order.push(state.fanPrev);
      }
      order.splice(order.indexOf(state.fan),1);order.push(state.fan);
    }
    for(const i of order){
      const id=HERO[i], d=i-2, scale=1-Math.abs(d)*.11, baseW=h*.69*scale, baseH=h*scale;
      const focus=fanFocus(i,now), pulse=fanPulse(i,now), glow=clamp(focus,0,1);
      const lift=i===2?focus*3+pulse*4.5:focus*10+pulse*5;
      const zoom=1+(i===2?focus*.03+pulse*.06:focus*.045+pulse*.035);
      const cw=baseW*zoom, ch=baseH*zoom;
      const x=mid+d*pitch, baseY=base-gap-h*1.24+Math.abs(d)*h*.24;
      const cardY=baseY-lift-(ch-baseH)/2;
      const pulseP=state.fanAnim[i].pulseAt?clamp((now-state.fanAnim[i].pulseAt)/FAN_PULSE_MS,0,1):1;
      const wobble=i===2&&pulseP<1?Math.sin(pulseP*Math.PI*2)*(1-pulseP)*.045:0;
      const angle=d*.205*(1-glow*.28)+wobble;
      const pressed=zones.pressedId==='hero-'+i;
      if(glow>.02){
        const r=clamp(cw*.08,3,13);
        ctx.save();
        ctx.translate(x,cardY+ch/2+(pressed?1.5:0));
        if(angle)ctx.rotate(angle);
        ctx.globalAlpha=glow;
        ctx.shadowColor='rgba(255, 212, 102, 0.55)';ctx.shadowBlur=12;ctx.shadowOffsetY=1;
        box(ctx,R(-cw/2-2,-ch/2-2,cw+4,ch+4),null,'#ffdc71',r+1.5,2.2);
        clearShadow(ctx);ctx.restore();
      }
      drawCard(ctx,R(x-cw/2,cardY,cw,ch),
        {type:id,image:id?cardImage(assets,id):assets?.imageFor('back'),back:!id,angle,pressed});
      const absA=Math.abs(angle), cosA=Math.cos(absA), sinA=Math.sin(absA);
      const rotHalf=cw*.5*cosA+ch*.5*sinA, rotHalfH=ch*.5*cosA+cw*.5*sinA;
      const hitLeft=i===0?Math.max(hero.x,x-rotHalf):x-cw/2;
      const hitRight=i===HERO.length-1?Math.min(hero.x+hero.width,x+rotHalf):x+cw/2;
      const cy=cardY+ch/2, maxBottom=base-gap+4;
      const hitBottom=Math.min(maxBottom,cy+rotHalfH);
      const hitTop=Math.max(hero.y,Math.min(cy-rotHalfH,hitBottom-44));
      zones.push({id:'hero-'+i,rect:R(hitLeft,hitTop,hitRight-hitLeft,Math.max(44,hitBottom-hitTop)),onTap:()=>fan(i)});
    }
    const id=HERO[state.fan],line=id?meta.QUIPS[id]:'夜市开张，下一张牌是谁的？';
    text(ctx,'“'+line+'”',mid,base-gap/2,{align:'center',size:13,fill:'#ffe5be',maxWidth:hero.width-8});
  }
  return {enter,exit,onShow,onHide,resize(value){metrics=value;touched();},render,view,toggleConfig,setSeats,setMode,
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
