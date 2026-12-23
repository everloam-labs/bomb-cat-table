'use strict';
const engine=require('../core/engine.js');
const {createLobbyFan}=require('./lobby-fan.js');
const brain=require('../core/ai-personas.js');
const session=require('../core/session.js');
const {drawFelt}=require('./table-surface.js');
const {createReaderLayer}=require('../ui/reader-layer.js');
const {createFrameLayer}=require('../ui/frame-layer.js');
const {configureCanvas}=require('../ui/canvas.js');
const {createInput}=require('../ui/input.js');
const {createAssetPool}=require('../ui/assets.js');
const {computeLayout}=require('../ui/layout.js');
const {createLobbyPanel}=require('./lobby-panel.js');
const {highlightPress}=require('../ui/components/button.js');
const {drawToast}=require('../ui/components/toast.js');
const {createCodexModal,R}=require('./codex-modal.js');
const {createGuideModal}=require('./guide-modal.js');

const ROOM=/^[A-Z0-9]{4,6}$/;
const STORE_NICK='miao.lobby.nick',STORE_AI='miao.lobby.ai';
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
    lanterns:[0,0,0],busy:false,pendingStart:false};
  let layout=null,unsubscribe=null,offKeyboard=null,active=false,sequence=0,lifetime=0,painted=[];
  let codex=null,guide=null;
  const time=()=>services.now?services.now():Date.now();
  let cachedSave,cachedHasSave=false;
  const background=createFrameLayer(adapter,{assets});
  const sheet=createReaderLayer(adapter,assets);
  function release(){background.release();sheet.release();codex?.release();}
  const touched=()=>{background.invalidate();invalidate()};
  const {paintTitle,fanBusy}=createLobbyFan({state,services,time,touched,
    reduced:!!pull(adapter.storage,'miao.table.prefs.v1',{}).reduced});
  const show=(message,ms=2300)=>{
    state.message=String(message||'');state.messageUntil=message?time()+ms:0;touched();
  };
  function dismiss(){codex?.release();sheet.release();state.modal=null;invalidate();}
  function openCodex(){codex?.release();codex=createCodexModal({adapter,invalidate,onClose:dismiss});state.modal='codex';sheet.invalidate();invalidate();}
  function openGuide(){guide=createGuideModal({onCodex:openCodex,onClose:dismiss});state.modal='guide';invalidate();}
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
    active=true;state.configOpen=!!params.configOpen;state.busy=false;state.pendingStart=false;
    if(!state.modal)painted=[];
    savedGame();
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
  function exit(){release();active=false;sequence++;lifetime++;unsubscribe?.();unsubscribe=null;
    offKeyboard?.();offKeyboard=null;input?.setZones?.([]);state.modal=null;}
  function onShow(options){
    savedGame();
    const code=roomCode(options?.query?.room||options?.roomCode);
    if(ROOM.test(code)&&code!==state.room?.code&&!(state.busy&&state.code===code))join(code,{supersede:true});
  }
  function onHide(){release();offKeyboard?.();offKeyboard=null;input?.reset?.();}
  function toggleConfig(open=!state.configOpen){
    state.configOpen=!!open;
    touched();
  }
  const paintLobby=createLobbyPanel({state,services,maxSeats:nSeats,paintTitle,actions:{
    toggleAI,setSeats,toggleConfig,soloRoster,soloAIEnabled,savedGame:()=>cachedHasSave,startSolo,resumeGame,
    keys,createRoom,join,configure,share,leave,startOnline,canStart,touched,setMode,openCodex,openGuide,
    showJoin(){state.joinOpen=true;touched();}
  }});
  function render(){
    if(!layout||!ctx)return false;
    const now=time(),pressed=input?.state?.pressedId;
    const animated=input?.tick?.(now)===true;
    const {safe,modalSafe}=layout;
    const live=!state.modal&&(fanBusy(now)||state.lanterns.some(x=>x>now));
    const reader=state.modal==='codex'?codex:null;
    const highlight=!live&&!state.modal&&pressed&&!pressed.startsWith('hero-')&&!pressed.startsWith('lantern-');
    const key=state.modal?'reference':live?null:highlight?'':pressed??'';
    let zones=background.paint(ctx,layout,key,layer=>{
      const regions=[];
      regions.pressedId=state.modal||highlight?null:pressed;
      if(state.modal)drawFelt(layer,layout,assets);
      else paintLobby(layer,layout,regions,now);
      return regions;
    });
    if(highlight)highlightPress(ctx,zones.find(z=>z.id===pressed)?.rect);
    if(reader){
      const page=sheet.paint(ctx,layout,reader.frameKey(pressed),(layer,safe)=>{
        const fixed=[];
        fixed.pressedId=pressed;
        const frame=reader.fixed(layer,safe,assets,fixed);
        return {frame,fixed};
      });
      zones=page.fixed.slice();
      reader.drawGrid(ctx,page.frame,assets,zones);
    }else if(state.modal){
      zones=[];
      zones.pressedId=pressed;
      guide.render(ctx,modalSafe,assets,zones);
    }
    if(state.message&&state.messageUntil>now)drawToast(ctx,R(safe.x+10,safe.y+safe.height-46,safe.width-20,36),{message:state.message});
    const surface=state.room?'room:'+state.room.code:state.busy?'connecting:'+state.mode+':'+state.code:state.mode+':'+(state.mode==='solo'?state.configOpen:state.joinOpen);
    const overlay=state.modal==='codex'?'codex:'+codex.inputScope():state.modal||'base';
    painted=zones;input?.setZones?.(zones,'lobby:'+surface+':'+overlay);
    manager.wakeAt?.(state.messageUntil,now,time);
    return animated||live;
  }
  return {enter,exit,onShow,onHide,resize(value){release();layout=services.prepareCanvas?.(value)??computeLayout(value);touched();},render,view,toggleConfig,setSeats,setMode,
    startSolo,toggleAI,setNick,createRoom,join,share,leave,configure,startOnline,openCodex,openGuide,dismiss,
    getCodex:()=>codex,getGuide:()=>guide};
}


function installLobby(app) {
  const {manager,adapter,services}=app;
  const paint=()=>manager.invalidate();
  services.input=createInput({invalidate:paint,
    reducedMotion:()=>!!manager.current?.table?.getView().prefs.reduced});
  services.assets=createAssetPool({createImage:()=>adapter.createImage(),manifest:require('../assets/manifest.js'),onChange:paint});
  services.prepareCanvas=metrics=>{
    if(!services.canvas||!services.ctx)return;
    const layout=computeLayout(metrics);
    const {width,height,dpr}=layout;
    configureCanvas(services.canvas,services.ctx,Math.round(width*dpr),Math.round(height*dpr),dpr);
    return layout;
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
