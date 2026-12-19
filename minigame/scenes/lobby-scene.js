'use strict';
const engine=require('../core/engine.js');
const meta=require('../core/card-meta.js');
const brain=require('../core/ai-personas.js');
const session=require('../core/session.js');
const {createInput}=require('../ui/input.js');
const {createAssetPool}=require('../ui/assets.js');
const {computeLayout,intersects}=require('../ui/layout.js');
const {box}=require('../ui/theme.js');
const {drawCard}=require('../ui/components/card-view.js');
const {drawAvatar}=require('../ui/components/avatar.js');
const {drawToast}=require('../ui/components/toast.js');
const {createCodexModal,R,text,rectButton,distributed,cardImage}=require('./codex-modal.js');
const {createGuideModal}=require('./guide-modal.js');

const ROOM=/^[A-Z0-9]{4,6}$/;
const STORE_NICK='miao.lobby.nick',STORE_AI='miao.lobby.ai';
// Web #lobby at 24e9453: portrait crop, deliberate hero order/rotation,
// and the exact art-space hit points from .lanternMap (1280 × 853 source).
const HERO=[null,'defuse','bomb','nope','attack'];
const POSE=[[-.76,.12,-26,.84],[-.52,.06,-15,.94],[0,-.04,-1,1.06],[.52,.07,15,.95],[.86,.14,25,.84]];
const LANTERN=[[.21,.08],[.278,.11],[.409,.065]];
const COVER_RATIO=1280/853;
const pct=(value,low,high)=>Math.max(low,Math.min(high,value));
function lobbyGeometry(metrics,waiting=false){
  const layout=computeLayout(metrics),{safe,capsule,width,height}=layout;
  const compact=height<=740,top=Math.max(safe.y+8,capsule?capsule.y+capsule.height+5:0);
  const bottom=safe.y+safe.height-10;
  const outerWidth=Math.max(0,Math.min(390,safe.width-22));
  const x=safe.x+(safe.width-outerWidth)/2;
  const inset=width<=365?7:9,innerX=x+inset,innerW=outerWidth-2*inset;
  const trayHeight=(waiting?387:362)+(compact?0:24);
  const heroHeight=Math.max(86,Math.min(compact?144:pct(height*.25,168,228),bottom-top-trayHeight-10));
  const y=top+Math.max(0,(bottom-top-trayHeight-heroHeight-10)/2);
  // The measured 390 portrait Web fan is above the native installation's
  // centered fan. Move only its art/hit band; leave the tray and controls
  // exactly where the safe-area computation placed them.
  const tallPhone=!waiting&&height>=800&&width>=385&&width<=400;
  const fanShift=tallPhone?Math.min(28,Math.max(0,y-top)):0;
  const heroWidth=Math.min(innerW,310),hero=R(safe.x+(safe.width-heroWidth)/2,y-fanShift,heroWidth,heroHeight);
  const tray=R(x,y+heroHeight+10,outerWidth,trayHeight);
  let cursor=tray.y+10;
  const kicker=compact?null:R(innerX,cursor,innerW,21);if(kicker)cursor+=24;
  const title=R(innerX,cursor,innerW,45);cursor+=48;
  const tabs=R(innerX,cursor,innerW,44);cursor+=49;
  const panel=R(innerX,cursor,innerW,waiting?266:190);
  const dock=R(innerX,cursor+195,innerW,48);
  return {...layout,compact,hero,tray,kicker,title,tabs,panel,dock};
}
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
  function flash(i){state.lanterns[i]=time()+520;touched();}
  function fan(i){state.fan=i;touched();}
  function paintSolo(ctx,p,zones) {
    const {width:w,x,y}=p, choices=Array.from({length:nSeats-1},(_,i)=>i+2);
    const head=R(x,y,w,44);
    choices.forEach((n,i)=>rectButton(ctx,zones,'seats-'+n,distributed(head,i,choices.length,3),n+' 人',()=>setSeats(n),
      {variant:n===state.seats?'primary':'secondary',fontSize:w<325?11:13}));
    drawRoster(ctx,p,y+48,soloRoster());
    const opts=p.y+p.height-96,aiW=Math.min(126,w*.38),ai=R(x+w-aiW,opts,aiW,44);
    rectButton(ctx,zones,'solo-ai',ai,'AI 大脑',toggleAI,
      {variant:'toggle',selected:soloAIEnabled(),disabled:!state.available,subtitle:state.available?'':'普通电脑',fontSize:13});
    text(ctx,'每席 '+engine.startingHandSize+' 张 · 炸弹 '+(state.seats-1)+' 张',x+(w-aiW)/2,opts+13,{size:12,align:'center'});
    text(ctx,'上滑甩牌或点牌选中',x+(w-aiW)/2,opts+28,{size:11,align:'center',fill:'#e4cfb4'});
    const restore=savedGame(),startW=restore?w*.62:w,footer=p.y+p.height-47;
    rectButton(ctx,zones,'start-solo',R(x,footer,startW,47),'开始 '+state.seats+' 人局',startSolo,{variant:'primary',fontSize:19});
    if(restore)rectButton(ctx,zones,'resume-solo',R(x+startW+5,footer,w-startW-5,47),'继续上局',resumeGame,{variant:'secondary'});
  }
  function drawRoster(ctx,p,y,roster) {
    if(!roster.length)return;
    const rows=roster.length>5?[roster.slice(0,4),roster.slice(4)]:[roster];
    rows.forEach((entries,row)=>{
      const w=Math.min(64,(p.width-(entries.length-1)*4)/entries.length),base=p.x+(p.width-(w+4)*entries.length+4)/2;
      entries.forEach((m,i)=>{
        const x=base+i*(w+4), at=y+row*23, chip=R(x,at,w,22), self=m.avatar===0||m.isMe;
        box(ctx,chip,self?'#342a18':'#221612','#231917',11,1.5);
        drawAvatar(ctx,R(x+2,at+1,20,20),{image:assets?.imageFor('avatars',m.avatar)});
        text(ctx,Array.from(m.name||'').slice(0,3).join(''),x+25,at+11,{size:11,weight:'800',fill:self?'#ffe59e':'#ffeac6'});
      });
    });
  }
  function paintJoin(ctx,p,zones){
    const top=R(p.x,p.y+17,p.width,44), next=R(p.x,p.y+66,p.width,46), last=R(p.x,p.y+117,p.width,44);
    text(ctx,'你的昵称',p.x+1,p.y+7,{size:12,fill:'#e4cfb4'});
    rectButton(ctx,zones,'nickname',top,state.nickname,()=>keys('name'),{variant:'secondary',disabled:state.busy});
    rectButton(ctx,zones,'create-room',next,state.busy?'连接中…':'创建好友房 · 生成邀请链接',createRoom,{variant:'primary',disabled:state.busy});
    const inputW=p.width*.61;
    rectButton(ctx,zones,'room-code',R(last.x,last.y,inputW,last.height),state.code||'输入 4 位房号',()=>keys('code'),{variant:'secondary',disabled:state.busy});
    rectButton(ctx,zones,'join-room',R(last.x+inputW+5,last.y,last.width-inputW-5,last.height),'加入房间',()=>join(),{variant:'cool',disabled:state.busy});
    text(ctx,'发链接给朋友免登录直接入座，空位可由电脑补齐。',p.x+p.width/2,p.y+173,{align:'center',size:11,fill:'#e4cfb4'});
  }
  function paintWaiting(ctx,p,zones){
    const room=state.room, roster=room.roster||[], n=room.maxSeats||4;
    box(ctx,R(p.x,p.y,p.width,49),'#221612','#231917',14);
    text(ctx,'房间号',p.x+11,p.y+12,{size:10,fill:'#e4cfb4'});
    text(ctx,room.code,p.x+11,p.y+31,{size:22,weight:'900'});
    const shareW=Math.min(147,p.width*.52);
    rectButton(ctx,zones,'share-room',R(p.x+p.width-shareW-3,p.y+2,shareW,45),'转发给微信好友',share,{variant:'primary',fontSize:13});
    drawRoster(ctx,p,p.y+54,roster);
    let y=p.y+(roster.length>5?105:82);
    if(room.isHost){
      const row=R(p.x,y,p.width,44), choices=Array.from({length:nSeats-1},(_,i)=>i+2);
      choices.forEach((seats,i)=>rectButton(ctx,zones,'room-seats-'+seats,distributed(row,i,choices.length,3),seats+' 人',
        ()=>configure({maxSeats:seats}),{variant:seats===n?'primary':'secondary',disabled:seats<roster.length,fontSize:12}));
      const switches=R(p.x,y+49,p.width,44);
      rectButton(ctx,zones,'room-bots',distributed(switches,0,2),'电脑补位',()=>configure({fillBots:!room.fillBots}),
        {variant:'toggle',selected:room.fillBots,fontSize:13});
      rectButton(ctx,zones,'room-ai',distributed(switches,1,2),'AI 大脑',toggleAI,
        {variant:'toggle',selected:state.roomAI&&room.fillBots,disabled:!state.available||!room.fillBots,subtitle:state.available?'':'普通电脑',fontSize:13});
      y+=99;
    }else{
      text(ctx,'正在等房主开局',p.x+p.width/2,y+15,{align:'center',size:15});
      y+=37;
    }
    const lower=R(p.x,y,p.width,44);
    rectButton(ctx,zones,'leave-room',distributed(lower,0,2),'离开房间',leave,{variant:'ghost'});
    rectButton(ctx,zones,'start-room',distributed(lower,1,2),state.pendingStart?'开局中…':room.isHost?'开始好友局':'等待房主',startOnline,{variant:'primary',disabled:!canStart()});
  }
  function gradient(ctx,x1,y1,x2,y2,stops){const g=ctx.createLinearGradient(x1,y1,x2,y2);stops.forEach(([at,color])=>g.addColorStop(at,color));return g;}
  function coverGeometry(w,h){
    const scaledW=Math.max(w,h*COVER_RATIO),scaledH=scaledW/COVER_RATIO;
    return R((w-scaledW)*.26,0,scaledW,scaledH);
  }
  function backdrop(ctx,geometry,now,zones) {
    const {width:w,height:h,safe,capsule}=geometry;
    const image=assets?.imageFor('bgLobby'), rect=coverGeometry(w,h);
    box(ctx,R(0,0,w,h),'#271912',null,0);
    if(image)ctx.drawImage(image,rect.x,rect.y,rect.width,rect.height);
    ctx.fillStyle=gradient(ctx,0,0,0,h,[[.08,'#160f0c00'],[.32,'#160f0c44'],[.95,'#160f0ccc']]);
    ctx.fillRect(0,0,w,h);
    box(ctx,R(2,2,w-4,h-4),null,'#392015',13,3);
    box(ctx,R(5,5,w-10,h-10),null,'#dc9b52',11,1);
    LANTERN.forEach(([u,v],i)=>{
      const cx=rect.x+rect.width*u, cy=rect.y+rect.height*v;
      const a=Math.max(0,(state.lanterns[i]-now)/520);
      if(a>0){const halo=ctx.createRadialGradient(cx,cy,0,cx,cy,47);
        halo.addColorStop(0,'#fff6b6aa');halo.addColorStop(.44,'#ffab3344');halo.addColorStop(1,'#ffab3300');
        ctx.save();ctx.globalAlpha*=a;ctx.fillStyle=halo;ctx.fillRect(cx-48,cy-48,96,96);ctx.restore();}
      const hit=R(pct(cx-22,safe.x,safe.x+safe.width-44),Math.max(safe.y,cy-22),44,44);
      if(intersects(hit,capsule))hit.x=Math.max(safe.x,capsule.x-45);
      if(!intersects(hit,capsule))zones.push({id:'lantern-'+i,rect:hit,onTap:()=>flash(i)});
    });
  }
  function tray(ctx,r){
    const {x,y,width:w,height:h}=r;
    box(ctx,R(x,y+5,w,h),'#231410','#231917',20,3);
    const g=gradient(ctx,x,y,x+w,y+h,[[0,'#412619f5'],[1,'#211613f7']]);
    box(ctx,r,g,'#231917',20,3);
    box(ctx,R(x+2,y+2,w-4,h-4),null,'#d99950',18,1.5);
    box(ctx,R(x+5,y+5,w-10,h-10),null,'#69361d',16,2);
  }
  function paintTitle(ctx,r,kicker,compact){
    const center=r.x+r.width/2,cy=r.y+r.height/2;
    if(kicker){const kw=Math.min(204,kicker.width),x=center-kw/2;
      box(ctx,R(x,kicker.y,kw,kicker.height),'#15332b','#231917',11,2);
      text(ctx,'喵局 · 炸弹夜市 · 2–8 席免登录',center,kicker.y+kicker.height/2,{size:11,align:'center',weight:'800',fill:'#ffd98a'});}
    ctx.save();ctx.translate(center,cy+1);ctx.rotate(-.052);ctx.transform?.(1,0,-.105,1,0,0);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='900 '+(compact?36:Math.min(54,Math.round(r.width*.15)))+'px sans-serif';
    ctx.lineWidth=5.1;ctx.lineJoin='round';ctx.strokeStyle='#9e4421';ctx.strokeText('炸弹猫',0,3);
    ctx.strokeStyle='#231917';ctx.strokeText('炸弹猫',0,0);ctx.fillStyle='#ffdf87';ctx.fillText('炸弹猫',0,0);ctx.restore();
  }
  function heroArt(ctx,hero,compact,zones){
    const cx=hero.x+hero.width/2, baseW=compact?65:pct((metrics.width||390)*.21,74,102), baseH=baseW*224/154;
    const cy=hero.y+(hero.height-28)/2;
    const spots=HERO.map((type,i)=>{
      const [x,y,deg,scale]=POSE[i], w=baseW*scale,h=baseH*scale;
      return {i,type,angle:deg*Math.PI/180,rect:R(cx+x*baseW-w/2,cy+y*baseH-h/2,w,h)};
    });
    const halo=ctx.createRadialGradient(cx,cy,14,cx,cy,baseW*1.48);
    halo.addColorStop(0,'#ff9b4258');halo.addColorStop(.54,'#ff553822');halo.addColorStop(1,'#ff553800');
    ctx.fillStyle=halo;ctx.fillRect(hero.x,hero.y,hero.width,hero.height);
    for(const index of [0,1,4,3,2]){
      const {type,i,angle,rect}=spots[index];
      drawCard(ctx,rect,{type,angle,pivot:.92,lift:0,plainLabel:true,image:type?cardImage(assets,type):null,back:!type,backImage:assets?.imageFor('back')});
      if(type==='bomb'){
        const x=rect.x+rect.width*.69,y=rect.y+rect.height*.33;
        const fuse=ctx.createRadialGradient(x,y,.6,x,y,7);fuse.addColorStop(0,'#fffef0');fuse.addColorStop(.48,'#ffd24c');fuse.addColorStop(1,'#ff572200');
        ctx.fillStyle=fuse;ctx.fillRect(x-7,y-7,14,14);
      }
      if(type)zones.push({id:'hero-'+i,rect,onTap:()=>fan(i)});
    }
    const id=HERO[state.fan],phrase='“'+(id?meta.QUIPS[id]:'夜市开张，下一张牌是谁的？')+'”';
    ctx.save();ctx.font='800 12px sans-serif';const bubbleW=Math.min(hero.width,ctx.measureText(phrase).width+24);ctx.restore();
    const bubble=R(cx-bubbleW/2,hero.y+hero.height-24,bubbleW,23);
    box(ctx,bubble,'#221612','#231917',12,1.5);
    text(ctx,phrase,cx,bubble.y+bubble.height/2,{align:'center',size:12,weight:'800',fill:'#ffe39e'});
  }
  function dockTools(ctx,dock,zones){
    const w=(dock.width-7)*.535,left=R(dock.x,dock.y,w,dock.height),right=R(dock.x+w+7,dock.y,dock.width-w-7,dock.height);
    rectButton(ctx,zones,'open-codex',left,'卡牌图鉴',openCodex,{variant:'dockArt',subtitle:engine.keys.length+' 张手绘全开放',
      icon:(ink,r)=>{
        const w=Math.min(20,r.width*.65),h=w*224/154;
        drawCard(ink,R(r.x,r.y+(r.height-h)/2,w,h),{type:'bomb',angle:-.14,image:cardImage(assets,'bomb'),icon:assets?.imageFor('cardIcons','bomb')});
        drawCard(ink,R(r.x+r.width-w,r.y+(r.height-h)/2+1,w,h),{type:'defuse',angle:.16,image:cardImage(assets,'defuse'),icon:assets?.imageFor('cardIcons','defuse')});
      }});
    rectButton(ctx,zones,'open-guide',right,'玩法速览',openGuide,{variant:'secondary',subtitle:'30 秒看懂规则',
      icon:(ink,r)=>{const d=Math.min(27,r.width,r.height);box(ink,R(r.x,r.y+(r.height-d)/2,d,d),'#ffd879','#231917',d/2,1.5);
        text(ink,'?',r.x+d/2,r.y+r.height/2,{align:'center',size:16,weight:'900',fill:'#2c180a'});}});
  }
  function render(){
    if(!metrics||!ctx)return false;
    const animated=input?.tick?.(Date.now())===true,now=time(),zones=[];
    const g=lobbyGeometry(metrics,!!state.room), {safe,hero,compact,tabs,panel,dock}=g;
    zones.pressedId=input?.state?.pressedId; services.prepareCanvas?.(metrics);
    backdrop(ctx,g,now,zones);
    heroArt(ctx,hero,compact,zones);tray(ctx,g.tray);paintTitle(ctx,g.title,g.kicker,compact);
    const tabBg=R(tabs.x-2,tabs.y-2,tabs.width+4,tabs.height+4);box(ctx,tabBg,'#221612','#231917',15,2);
    rectButton(ctx,zones,'mode-solo',distributed(tabs,0,2),'单机牌桌',()=>setMode('solo'),{variant:'tab',selected:state.mode==='solo',disabled:state.busy||!!state.room});
    rectButton(ctx,zones,'mode-online',distributed(tabs,1,2),'好友开房',()=>setMode('online'),{variant:'tab',selected:state.mode==='online',disabled:state.busy||!!state.room});
    if(state.room)paintWaiting(ctx,panel,zones);
    else{if(state.mode==='solo')paintSolo(ctx,panel,zones);else paintJoin(ctx,panel,zones);dockTools(ctx,dock,zones);}
    if(state.modal){zones.length=0;(state.modal==='codex'?codex:guide).render(ctx,safe,assets,zones);}
    if(state.message&&state.messageUntil>now)drawToast(ctx,R(safe.x+10,safe.y+safe.height-46,safe.width-20,36),{message:state.message});
    const surface=state.room?'room:'+state.room.code:state.busy?'connecting:'+state.mode+':'+state.code:state.mode;
    const overlay=state.modal==='codex'?'codex:'+codex.inputScope():state.modal||'base';
    painted=zones;input?.setZones?.(zones,'lobby:'+surface+':'+overlay);
    return animated||state.lanterns.some(x=>x>now)||state.messageUntil>now;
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
    if(key===lastCanvasMetrics)return;
    lastCanvasMetrics=key;
    services.canvas.width=Math.round(width*Density);services.canvas.height=Math.round(height*Density);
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
    start:event=>touch('start',event),move:event=>touch('move',event),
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

module.exports={createLobbyScene,installLobby,openInitialLobby,lobbyGeometry};
