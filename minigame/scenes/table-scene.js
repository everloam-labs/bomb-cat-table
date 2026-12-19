'use strict';

const {box,theme}=require('../ui/theme.js');
const {icon}=require('../ui/components/icon.js');
const {drawAudioRows}=require('./audio-modal.js');
const rules=require('../core/engine.js');
const brain=require('../core/ai-personas.js');
const session=require('../core/session.js');
const opening=require('../core/opening.js');
const {createVfx,drawDiscardStack}=require('../fx/vfx.js');

const SAVE='miao.table.v1', SETTINGS='miao.table.prefs.v1';
const SPEEDS=[.5,1,2,4];
const METHODS={draw:'draw',play:'play',react:'react',give:'gift',reorder:'alter',hide:'insert',reclaim:'reclaim'};
const STAMPS={save:'泻火',counter:'反制',combo:'巧取',last:'守擂'};
const EVENTS={play:'出牌',draw:'摸牌',out:'触雷出局',nope:'否决',defuse:'泻火',arranged:'改写牌顶',insert:'藏回炸弹',attack:'转嫁回合',peek:'预见未来',shuffle:'洗牌',gift:'给牌',steal:'拿牌',reverse:'反转',swap_tb:'交换顶底',swap_hand:'互换手牌',catomic:'聚雷术',reclaim:'收回弃牌'};
const EFFECT_TEXT={attack:'让对手接额外回合',reverse:'改变轮转方向并免摸一次',peek:'先看顶部，再决定要不要摸',defuse:'消耗一张泻火继续留在桌上',nope:'打断当前行动',out:'触雷且无泻火',swap_hand:'交换出牌后余下的整手牌',catomic:'炸弹集中到牌顶',insert:'回插位置不公开',draw:'摸牌结束当前一回合',reclaim:'从公开弃牌堆回收一张'};
const SOUND={out:'boom',nope:'nope',attack:'attack',arranged:'alter',insert:'insert',peek:'peek',skip:'skip',reverse:'skip',defuse:'defuse',gift:'steal',steal:'steal',swap_hand:'steal'};

function label(s,i){return i===0?'你':s.p[i]?.name??'对手'}
function eventRows(s,{bots=false}={}){
  // Summaries use the actual public event, not generated reasoning, model
  // prompts, guessed motives, hands, known cards or hidden insert positions.
  return (s?.log??[]).filter(e=>EVENTS[e.mode]&&(!bots||e.who>0&&(!s.p[e.who]?.kind||s.p[e.who].kind==='bot')))
    .map(e=>({turn:e.turn,seat:label(s,e.who),action:EVENTS[e.mode],
      ...(bots&&EFFECT_TEXT[e.mode]?{effect:EFFECT_TEXT[e.mode]}:{}),
      ...(e.faces?.length?{cards:e.faces.filter(k=>Object.hasOwn(rules.C,k)).map(rules.name)}:{})}));
}

// The room server rotates the viewer to seat zero. Project the allowed
// surface again before giving anything to a renderer, even if a future
// server version accidentally includes additional model or inventory data.
function projectRoom(snapshot){
  const {code,phase,isHost,maxSeats,fillBots}=snapshot;
  const roster=(snapshot.roster??[]).map(({seat,name,kind,connected,avatar,takeover,isHost,isMe})=>({seat,name,kind,connected,avatar,takeover,isHost,isMe}));
  const src=snapshot.state;
  if(!src)return {code,phase,isHost,maxSeats,fillBots,roster,state:null};
  const card=c=>({id:c.id,type:c.type});
  const cards=xs=>(xs??[]).filter(c=>c&&Object.hasOwn(rules.C,c.type)).map(card);
  const int=n=>Number.isInteger(n)?n:undefined;
  const event=e=>e?{num:int(e.num),turn:int(e.turn),who:int(e.who),mode:e.mode,
    text:typeof e.text==='string'?e.text.slice(0,120):'',
    faces:(e.faces??[]).filter(k=>Object.hasOwn(rules.C,k))}:null;
  const players=(src.p??[]).map((p,i)=>({
    name:String(p.name??''),avatar:p.avatar,kind:p.kind,alive:!!p.alive,defusedCount:p.defusedCount,nopeCount:p.nopeCount,
    h:i===0?cards(p.h):Array.from({length:p.h?.length??0},()=>({type:'hidden'})),known:i===0?cards(p.known):[]
  }));
  const q=src.pending;
  let pending=null;
  if(q){
    if(src.phase==='reaction'||src.phase==='favor')pending={target:int(q.target),source:int(q.source),key:q.key,title:rules.name(q.key)??String(q.title??'')};
    if(src.phase==='alter')pending={top:src.actor===0?cards(q.top):[]};
    if(src.phase==='reclaim')pending={paid:(q.paid??[]).filter(Number.isInteger)};
  }
  const {roundId,reactionId,actor,dir,due,turn,serial,winner,serverNow,canReact,reactionEndsAt,openingHand,fiveEnabled,speech,aiTrace}=src;
  const state={roundId,reactionId,actor,dir,due,turn,serial,winner,serverNow,canReact,reactionEndsAt,openingHand,fiveEnabled,
    deck:Array.from({length:src.deck?.length??0},()=>null),phase:src.phase,n:players.length,p:players,pending,discard:cards(src.discard),
    stamps:(src.stamps??[]).filter(k=>Object.hasOwn(STAMPS,k)),dead:(src.dead??[]).filter(Number.isInteger),event:event(src.event),
    face:event(src.face),log:(src.log??[]).slice(0,160).map(event).filter(Boolean),
    ...(speech?{speech}:{}),...(src.phase==='end'&&Array.isArray(aiTrace)?{aiTrace}:{})};
  return {code,phase,isHost,maxSeats,fillBots,roster,state};
}

function createTableController({adapter,services={},onChange=()=>{},onLobby=()=>{},now=Date.now,arm=setTimeout,disarm=clearTimeout}={}){
  const {online,ai,audio}=services;
  const read=(key)=>{try{return adapter?.storage?.get(key)}catch{return null}};
  const store=(key,value)=>{try{adapter?.storage?.set(key,value)}catch{/* storage can be disabled */}};
  const prefs={speed:1,muted:false,reduced:false,ai:false,...read(SETTINGS)};
  if(!SPEEDS.includes(prefs.speed))prefs.speed=1;
  let mode='solo',solo=null,room=null,state=null,epoch=0,timer=null,openingDeal=null,viewReady=false,visible=true,paused=false;
  let serial=null,onlineUnsub=null,roundId='',model='',remaining=0,status='idle',offset=0,locked=false;
  let selected=[],target=null,ordering=[],requested=null,emote=null,dealShown=null,missedRound=false;
  let chat=brain.createChat(),lastEmoteAt=-Infinity,soloTrace=[],traceFetched='',onlineSpeechId=null;
  function announce(kind='state',detail){onChange(kind,detail)}
  function cancelBot(){if(timer!==null)disarm(timer);timer=null;epoch++}
  function save(){if(mode==='solo'&&solo)store(SAVE,solo.snapshot())}
  function applyPrefs(patch){
    Object.assign(prefs,patch);
    if(!SPEEDS.includes(prefs.speed))prefs.speed=1;
    store(SETTINGS,{...prefs});
    if(patch.muted!==undefined&&patch.muted)audio?.stop?.();
    announce('prefs');schedule();
  }
  function botSeat(){return state.phase==='reaction'?brain.responder(solo):state.phase==='favor'?state.pending.target:state.actor}
  function schedule(){
    cancelBot();
    if(mode!=='solo'||!state||!viewReady||!visible||paused||state.phase==='end'||solo.humanAction())return;
    const own=epoch,table=solo,old=state.serial,phase=state.phase,who=botSeat();
    const base=rules.interval(state,prefs.speed,true);
    const ms=opening.botBeat(base,{speed:prefs.speed,mode:state.event?.mode});
    let modelPick=null,modelPending=false;
    const deadline=now()+2600;
    // Hidden reaction opportunities never make the table wait for a model.
    if(prefs.ai&&remaining>0&&who>0&&['turn','defuse'].includes(phase)&&ai?.decide){
      const actions=brain.choices(solo,who);
      if(actions.length){
        remaining--;modelPending=true;
        const packet={roundId,model,...brain.payload(solo,who,solo.personas[who],actions,'',chat.recentQuips[who],chat.tableChat)};
        Promise.resolve().then(()=>ai.decide(packet,{fast:true})).then(answer=>{
          if(Number.isInteger(answer?.actionIndex)&&actions[answer.actionIndex])modelPick={index:answer.actionIndex,quip:answer.quip};
        }).catch(()=>{}).finally(()=>{modelPending=false;});
      }
    }
    // Bound all waits to the ordinary computer beat; unfinished requests
    // cannot apply a late move to the next turn or the next scene.
    function step(){
      timer=null;
      if(own!==epoch||table!==solo||old!==state.serial||phase!==state.phase)return;
      if(modelPending&&now()<deadline){timer=arm(step,Math.min(45,deadline-now()));return;}
      const usedModel=modelPick&&solo.aiChoice(modelPick.index);
      const ok=usedModel||solo.advanceBots();
      if(!ok)return;
      if(usedModel){
        const line=brain.clean(modelPick?.quip||'')||publicQuip(state.event?.mode);
        const message=chat.say(who,state.p[who].name,state.event?.mode,line,now());
        if(message)emote={seat:who,text:message,until:now()+2600};
      }
      refresh();
    }
    timer=arm(step,ms);
  }
  function clearChoice(){selected=[];target=null;requested=null;ordering=[]}
  function refresh({silent=false}={}){
    state=mode==='solo'?solo.s:room?.state??null;
    if(!state)return;
    if(state.serial!==serial){
      clearChoice();
      if(!silent&&state.event?.num>1){
        const e=state.event;
        if(!prefs.muted){
          audio?.playSfx?.(e.mode);
          const count=e.mode==='nope'?Math.max(1,state.pending?.chain?.length||1):1;
          if(SOUND[e.mode])audio?.play?.(SOUND[e.mode],prefs.speed,count);
        }
        announce('event',e);
      }
      serial=state.serial;
    }
    if(mode==='online'&&state.speech&&state.speech.id!==onlineSpeechId&&state.speech.text){
      onlineSpeechId=state.speech.id;
      emote={seat:state.speech.seat,text:state.speech.text,until:now()+2600};
    }
    if(mode==='solo'&&state.phase==='end'&&prefs.ai&&ai?.trace&&roundId&&traceFetched!==roundId){
      traceFetched=roundId;
      const curRound=roundId,seats=[...state.dead,state.winner];
      Promise.resolve().then(()=>ai.trace(curRound,seats)).then(rows=>{
        if(curRound===roundId&&Array.isArray(rows)&&rows.length){soloTrace=rows;announce('trace');}
      }).catch(()=>{});
    }
    save();announce();schedule();
  }
  function receive(snapshot){
    if(mode!=='online'||!snapshot?.code||room?.code&&room.code!==snapshot.code)return false;
    snapshot=projectRoom(snapshot);room=snapshot;locked=false;
    if(snapshot.phase==='lobby'){onLobby({mode:'online',room:snapshot});return true}
    if(snapshot.phase!=='play'||!snapshot.state||snapshot.state.n<2||snapshot.state.n>8)return false;
    if(roundId!==snapshot.state.roundId){
      clearChoice();serial=null;roundId=snapshot.state.roundId;announce('round');
    }
    if(Number.isFinite(snapshot.state.serverNow))offset=snapshot.state.serverNow-now();
    if(missedRound){missedRound=false;status='connected'}
    refresh({silent:serial===null});
    return true;
  }
  function suspend(){visible=false;missedRound=mode==='online';cancelBot();save()}
  function setVisible(v){
    if(!v)return suspend();
    visible=true;if(mode==='online'&&missedRound)online?.refresh?.();schedule();announce();
  }
  function leave(){
    cancelBot();openingDeal?.finish('exit');cancelBot();openingDeal=null;
    onlineUnsub?.();onlineUnsub=null;viewReady=false;visible=false;audio?.stop?.();
  }
  function enter(params={}){
    leave();visible=true;paused=false;locked=false;clearChoice();serial=null;room=null;state=null;solo=null;dealShown=null;emote=null;missedRound=false;
    chat=brain.createChat();lastEmoteAt=-Infinity;soloTrace=[];traceFetched='';onlineSpeechId=null;
    const hasRoom=params.mode==='online'||params.online===true||params.room;
    mode=hasRoom?'online':'solo';
    if(hasRoom){
      viewReady=true;status='connected';roundId='';
      onlineUnsub=online?.subscribe?.({
        onRoom:receive,
        onStatus:next=>{status=String(next?.state??next??'');if(!['connected','open','joined'].includes(status))missedRound=true;announce()},
        onError:e=>{locked=false;announce('notice',e?.message??'暂未同步成功')},
        onEmote:e=>{const text=brain.faces[e?.emoteId];if(text){emote={seat:e.seat,id:e.emoteId,text,until:now()+2400};announce()}}
      });
      const snapshot=params.room?.state?params.room:online?.getSnapshot?.()??params.room;
      if(snapshot)receive(snapshot);
      return;
    }
    const requestedSeats=params.seats??params.seatCount??params.n??params.players??4;
    const n=Number.isInteger(requestedSeats)&&requestedSeats>=2&&requestedSeats<=8?requestedSeats:4;
    const saved=params.restore?session.resume(read(SAVE)):null;
    solo=saved??session.create(n,params.seed);
    roundId='wx-solo-'+now()+'-'+Math.random().toString(36).slice(2,10);
    model=brain.models.includes(params.aiModel)?params.aiModel:brain.models[0];
    remaining=brain.roundBudget;
    if(!saved&&params.aiEnabled!==undefined)prefs.ai=!!params.aiEnabled;
    if(!saved&&typeof params.ai==='boolean')prefs.ai=params.ai;
    const plan=opening.plan(solo.s.n,{cardsPerSeat:solo.s.openingHand,reduced:prefs.reduced,restored:!!saved||params.noOpening});
    viewReady=!plan.end;
    dealShown=plan.end?Array(solo.s.n).fill(0):null;
    refresh({silent:true});
    if(plan.end)openingDeal=opening.opening(plan,{arm,disarm,start(step){
      dealShown[step.seat]=step.card+1;
      announce('deal',step);
    },complete(reason){
      dealShown=null;viewReady=reason!=='exit';
      if(viewReady){announce();schedule()}
    }});
  }
  function canAct(){
    if(!state||!viewReady||!visible||locked||missedRound||state.phase==='end'||!state.p[0]?.alive)return false;
    if(mode==='solo')return solo.humanAction();
    if(!state)return false;
    if(state.phase==='reaction')return state.canReact===true&&reactionLeft()>0;
    return state.phase==='favor'?state.pending?.target===0:state.actor===0;
  }
  function reactionLeft(){return mode==='online'?Math.max(0,(state?.reactionEndsAt??0)-(now()+offset)):0}
  function allowedTargets(key){
    if(!state||!rules.needsTarget(key))return [];
    if(mode==='solo')return solo.targets(key);
    return rules.game(state.n,Math.random,state).targets(key);
  }
  function reclaimOptions(){
    if(!state?.fiveEnabled)return [];
    if(mode==='solo')return solo.reclaimOptions();
    return rules.game(state.n,Math.random,state).reclaimOptions();
  }
  function chosen(){return (state?.p[0]?.h??[]).filter(c=>selected.includes(c.id))}
  function selectionKey(){
    const key=rules.classify(chosen());
    if(key==='five'&&!reclaimOptions().length)return null;
    if(rules.needsTarget(key)&&!allowedTargets(key).length)return null;
    return key;
  }
  function toggle(id,{five=false}={}){
    if(!canAct()||state.phase!=='turn'||!state.p[0].h.some(c=>c.id===id))return false;
    if(selected.includes(id))selected=selected.filter(x=>x!==id);
    else {
      const type=state.p[0].h.find(c=>c.id===id).type;
      let reason;
      if(!five&&selected.length>=3)reason='常规最多选 3 张，先取消一张再选（凑五种请点右侧「凑五种」）';
      else if(five&&selected.length>=5)reason='已选满 5 张，可出牌或先取消一张';
      else if(five&&chosen().some(c=>c.type===type))reason='五种牌不能重复牌名';
      if(reason){announce('notice',reason);return false}
      selected=[...selected,id];
    }
    target=null;requested=null;announce();return true;
  }
  function order(id){
    if(!canAct()||state.phase!=='alter'||!state.pending.top.some(c=>c.id===id))return false;
    if(ordering.includes(id))ordering=ordering.slice(0,ordering.indexOf(id));
    else ordering.push(id);
    announce();return true;
  }
  function act(action,payload={}){
    if(!canAct()||!METHODS[action])return false;
    if(mode==='online'){
      if(action==='react')payload={...payload,reactionId:state.reactionId};
      locked=true;
      const returned=online?.act?.(action,payload);
      if(returned===false||!online?.act){locked=false;return false}
      announce();return true;
    }
    const args={draw:[],play:[payload.ids,payload.target??null,payload.wanted??null],react:[0,!!payload.stop],
      give:[payload.cardId],reorder:[payload.order],hide:[payload.at],reclaim:[payload.discardId]}[action];
    if(!solo[METHODS[action]](...args))return false;
    refresh();return true;
  }
  function playSelection(){
    if(!canAct()||state.phase!=='turn')return false;
    const key=selectionKey();
    if(!key)return false;
    if(rules.needsTarget(key)&&!allowedTargets(key).includes(target))return false;
    if(key==='triple'&&!rules.keys.some(k=>k!=='bomb'&&k===requested))return false;
    return act('play',{ids:chosen().map(c=>c.id),target,wanted:requested});
  }
  function pickTarget(i){if(!allowedTargets(selectionKey()).includes(i))return false;target=i;announce();return true}
  function pickWanted(k){if(selectionKey()!=='triple'||!rules.keys.some(t=>t===k&&t!=='bomb'))return false;requested=k;announce();return true}
  function useEmote(id){
    if(!Object.hasOwn(brain.faces,id)||!state?.p[0]?.alive||state.phase==='end')return false;
    if(now()-lastEmoteAt<1500)return false;
    lastEmoteAt=now();
    if(mode==='online')return online?.send?.({type:'emote',emoteId:id})!==false;
    chat.emote('你',id);
    emote={seat:0,id,text:brain.faces[id],until:now()+2400};announce();return true;
  }
  function finalAction(action){
    if(!state||(state.phase!=='end'&&(mode!=='solo'||state.p[0].alive)))return false;
    if(mode==='solo'){if(action==='again'){enter({seats:state.n});return true}return false}
    if(!room?.isHost||!['again','lobby'].includes(action))return false;
    return online?.send?.(action==='again'?{type:'start'}:{type:'backToLobby'})!==false;
  }
  function getView(){return {state,mode,room,prefs,status,canAct:canAct(),locked,selected:[...selected],target,ordering:[...ordering],requested,emote,dealShown,viewReady,roundId}}
  return {enter,leave,receive,act,canAct,applyPrefs,clearChoice(){clearChoice();announce()},setVisible,pause(v){paused=!!v;schedule()},
    canResume:()=>!!session.resume(read(SAVE)),skipDeal(){openingDeal?.finish('skip')},
    toggle,order,selectionKey,allowedTargets,reclaimOptions,playSelection,pickTarget,pickWanted,useEmote,reactionLeft,getView,finalAction,
    recap(){return eventRows(state,{bots:true})},
    aiTrace(){return state?.phase==='end'?(mode==='online'?(state.aiTrace??[]):soloTrace):[]},
    history(){return eventRows(state)}};
}
function publicQuip(mode){
  return ({attack:'下家接好了！',defuse:'差点炸飞！',play:'这张我先出！',draw:'摸一张试试。',out:'这局够热闹！',catomic:'小心牌顶！'})[mode]??'';
}

const R=(x,y,width,height)=>({x,y,width,height});
const ROW=46,PAD=6;
const inside=(m,x,y)=>m&&x>=m.x&&y>=m.y&&x<=m.x+m.width&&y<=m.y+m.height;
const inset=(r,i)=>R(r.x+i,r.y+i,Math.max(0,r.width-i*2),Math.max(0,r.height-i*2));
const centered=(r,w,h)=>R(r.x+(r.width-w)/2,r.y+(r.height-h)/2,w,h);
function write(ctx,value,box,{color='#f6e2af',size=14,weight=700,align='center'}={}){
  if(!box||box.width<=0)return;
  ctx.save();ctx.font=weight+' '+size+'px '+theme.font;ctx.fillStyle=color;
  ctx.textAlign=align;ctx.textBaseline='middle';
  ctx.fillText(String(value??''),align==='left'?box.x:box.x+box.width/2,box.y+box.height/2,box.width);
  ctx.restore();
}
function rank(s){return s.winner===0?1:s.dead.includes(0)?s.n-s.dead.indexOf(0):s.n}
function tableMetrics(adapter){
  const sys=adapter.getSystemInfoSync?.()??adapter.getSystemInfo?.()??adapter.systemInfo?.()??adapter.metrics?.()??{};
  return {...sys,width:sys.width??sys.windowWidth??sys.screenWidth??375,height:sys.height??sys.windowHeight??sys.screenHeight??667,
    menuButton:sys.menuButton??adapter.getMenuButtonBoundingClientRect?.()??adapter.menuButton?.()};
}

function createTableScene(context,deps={}){
  const {manager,adapter,services={},invalidate=()=>manager.invalidate()}=context;
  const {computeLayout}=deps.layout??require('../ui/layout.js');
  const components=deps.components??{
    ...require('../ui/components/card-view.js'),...require('../ui/components/button.js'),
    ...require('../ui/components/modal.js'),...require('../ui/components/avatar.js'),...require('../ui/components/toast.js')
  };
  const {drawCard,drawButton,drawModal,drawAvatar,drawToast}=components;
  const {createAssetPool}=deps.assets??require('../ui/assets.js');
  const manifest=deps.manifest??require('../assets/manifest.js');
  const now=deps.now??Date.now;
  const media=services.assets??services.media??createAssetPool({manifest,createImage:()=>adapter.createImage?.()??canvas?.createImage?.(),onChange:invalidate});
  let disposed=false,subscribers=[],canvas,ctx,bounds,metrics,zones=[],plane={},overlay=null,overlayScroll=0,handScroll=0;
  let flash=null,toast=null,five=false,insertAt=0,overview=null;
  const makeInput=()=> (deps.input??require('../ui/input.js')).createInput({invalidate,reducedMotion:()=>table.getView().prefs.reduced});
  // Reuse the app-wide router whenever booted through the lobby.
  const input=services.input??makeInput();
  const fx=createVfx({vibrate:()=>adapter.vibrateShort?.('light')});
  const table=createTableController({adapter,services,now,onChange:changed,onLobby:params=>manager.go('lobby',params),...(deps.timer??{})});
  function changed(kind,data){
    if(disposed)return;
    if(kind==='notice')toast={message:data,until:now()+2600};
    if(kind==='round'){toast=null;open(null);fx.clear();five=false;handScroll=0;flash=null;}
    if(kind==='prefs')fx.setReduced(table.getView().prefs.reduced);
    if(kind==='deal'&&plane.pile){
      if(!table.getView().prefs.muted)services.audio?.playSfx?.('deal');
      const seat=plane.seats?.[data.seat]??plane.hand;
      fx.emit('deal',now(),{from:plane.pile,to:centered(seat,27,39),back:true,duration:data.duration});
    }
    if(kind==='event'){
      const {state}=table.getView();
      if(!state)return;
      if(data.mode==='play'){open(null);five=false}
      if(state.phase==='end'){open('result');if(state.winner===0&&!table.getView().prefs.muted){services.audio?.playSfx?.('win');services.audio?.play?.('win',1,1)}}
      else if(data.mode==='peek'&&data.who===0)open('peek');
      if(data.mode==='play'){
        if(plane.pile&&plane.seats?.[data.who]){
          const source=centered(plane.seats[data.who],36,50),dst=centered(plane.arena,65,90);
          data.faces?.forEach((type,j)=>fx.emit('play',now()+j*40,{from:source,to:R(dst.x+j*10,dst.y+j*4,dst.width,dst.height),card:{type}}));
        }
      }
      if(data.mode==='draw'&&plane.pile&&plane.seats?.[data.who])fx.emit('draw',now(),{from:plane.pile,to:centered(plane.seats[data.who],42,59),back:true});
      if(['out','defuse','nope','shuffle','peek','insert','catomic'].includes(data.mode)&&plane.arena)fx.emit(data.mode,now(),{rect:centered(plane.arena,105,81)});
      if(data.mode==='defuse'&&plane.arena)fx.emit('bombSplash',now(),{rect:R(plane.arena.x+10,plane.arena.y+Math.max(12,plane.arena.height*.18),plane.arena.width-20,62),title:'💥 摸到炸弹！',sub:data.who===0?'被迫消耗 1 张泻火 · 快把它藏回去':label(state,data.who)+' 消耗 1 张泻火化险为夷'});
      if(data.mode==='out'&&plane.arena)fx.emit('outStrip',now(),{rect:R(plane.arena.x+8,plane.arena.y+8,plane.arena.width-16,34),text:'💥 '+label(state,data.who)+' 触雷出局！'});
      if(data.mode==='nope'&&plane.arena){
        const chain=Math.max(1,state.pending?.chain?.length||1);
        fx.emit('nopeSeal',now(),{rect:centered(plane.arena,110,44),text:chain>1?'否决 ×'+chain:'否决！'});
      }
      if((data.mode==='steal'||data.mode==='gift')&&data.who>0&&plane.hand){
        const lostType=data.faces?.[0];
        const art=lostType&&rules.C[lostType]?.art;
        fx.emit('stolenGhost',now(),{rect:R(plane.hand.x+plane.hand.width*.38,plane.hand.y+8,62,82),image:typeof art==='number'?media.imageFor('cards',art):null,text:'被抢走'});
      }
      if(data.mode==='defuse'&&state.actor===0)insertAt=Math.floor(state.deck.length/2);
      if(data.mode==='out'&&data.who===0)toast={message:'你已出局，可以继续观战。',until:now()+3000};
      if(data.mode==='draw'&&state.face?.faces?.includes('bottom')&&plane.pile)fx.emit('bottom',now(),{rect:plane.pile});
      flash={text:data.text,until:now()+2800};
    }
    invalidate();
  }
  function open(name){
    if(overlay!==name){overlay=name;overlayScroll=0;overview=null;}
    table.pause(!!name&&!['result','recap'].includes(name));
    invalidate();
  }
  function add(rect,id,fn,extra={}){zones.push({rect,id,onTap:fn,...extra})}
  function btn(rect,id,label,fn,opts={}){
    drawButton(ctx,rect,{label,variant:opts.variant??'secondary',pressed:input.state.pressedId===id,...opts});
    if(!opts.disabled)add(rect,id,()=>{services.audio?.unlock?.();if(!table.getView().prefs.muted)services.audio?.playSfx?.('tap');return fn?.()});
  }
  function card(rect,card,{back=false,selected=false,angle=0,indexOnly=false,pressed=false,visibleWidth}={}){
    const type=card?.type;
    const art=rules.C[type]?.art;
    const image=back?media.imageFor('back'):typeof art==='number'?media.imageFor('cards',art):null;
    drawCard(ctx,rect,{type,image,back,selected,angle,indexOnly,pressed,visibleWidth});
  }
  function buttonsIn(rect,defs,{gap=6}={}){
    if(!defs.length)return;
    const w=(rect.width-gap*(defs.length-1))/defs.length;
    defs.forEach(([id,label,fn,opts],i)=>btn(R(rect.x+i*(w+gap),rect.y,w,rect.height),id,label,fn,opts));
  }
  function touch(method,event){
    const e=(event?.changedTouches??event?.touches??[event])[0];
    if(!e)return;
    const x=e.clientX??e.pageX??e.x,y=e.clientY??e.pageY??e.y;
    if(!Number.isFinite(x)||!Number.isFinite(y))return;
    input[method]?.({x,y,id:e.identifier??e.id??0,time:now()});
  }
  function createSurface(supplied){
    const toolkit=context.services?.canvas??context.canvas;
    canvas=toolkit?.getContext?toolkit:adapter.createCanvas?.();
    ctx=services.ctx??canvas?.getContext?.('2d');
    resize(supplied??tableMetrics(adapter));
    if(!services.input)for(const [name,method] of [['onTouchStart','start'],['onTouchMove','move'],['onTouchEnd','end'],['onTouchCancel','cancel']]){
      const off=adapter[name]?.(e=>touch(method,e));
      if(typeof off==='function')subscribers.push(off);
    }
  }
  function resize(m){
    metrics={...tableMetrics(adapter),...m};bounds=services.prepareCanvas?.(metrics)??computeLayout(metrics);
    if(ctx&&canvas&&!services.prepareCanvas){
      const d=bounds.dpr??1;
      const width=Math.floor(bounds.width*d),height=Math.floor(bounds.height*d);
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      if(typeof ctx.setTransform==='function')ctx.setTransform(d,0,0,d,0,0);
      else if(ctx.scale)ctx.scale(d,d);
    }
    input.cancel?.();invalidate();
  }
  function attempt(){const key=table.selectionKey();if(!key)return false;
    if(rules.needsTarget(key)){open('target');return true}
    return table.playSelection();
  }
  function show(type){open('detail');overview=type;invalidate()}
  function lobby(view){
    if(view.mode==='online')services.online?.disconnect?.({explicit:true});
    manager.go('lobby',{mode:view.mode});
  }
  function dragUnplayableReason(view, s, cards) {
    if (!view.canAct || s.phase !== 'turn') return '当前还不能出牌';
    if (!cards.length) return '请选择要出的牌';
    if (cards.length === 1) {
      const t = cards[0].type;
      if (t === 'defuse') return '泻火不能主动出 · 摸到炸弹自动救命';
      if (t === 'nope') return '否决不能主动出 · 别人出牌时拦截';
      if (t === 'wild' || rules.cats.includes(t)) return '单张猫牌不能出 · 需凑同名对子或三张';
    }
    const key = rules.classify(cards);
    if (!key) return five ? '请选择五张不同牌名的牌' : '这些牌不能直接组合打出';
    if (key === 'five' && !table.reclaimOptions().length) return '弃牌堆暂无可回收的牌';
    if (rules.needsTarget(key) && !table.allowedTargets(key).length) return '当前没有可选择的对手目标';
    return '';
  }
  function drawHand(view,r,s){
    const rankCard=c=>c.type==='defuse'?rules.keys.length:rules.keys.indexOf(c.type);
    const hand=[...(s.p[0]?.h??[])].sort((a,b)=>rankCard(a)-rankCard(b));
    if(!hand.length)return;
    const n=view.dealShown?view.dealShown[0]:hand.length;
    const w=Math.min(94,Math.max(60,r.height*.57)),h=w*1.38;
    const maxWidth=r.width-16,normalStep=Math.min(w*.88,Math.max(28,(maxWidth-w)/Math.max(1,hand.length-1)));
    const minStep=Math.max(58,Math.round(w*.65));
    const step=hand.length>=6?Math.max(minStep,normalStep):normalStep, content=w+step*(hand.length-1);
    const max=Math.max(0,content-maxWidth);
    handScroll=Math.min(max,Math.max(0,handScroll));
    const left=r.x+8+Math.max(0,(maxWidth-content)/2);
    ctx.save();ctx.beginPath();ctx.rect(r.x,r.y-16,r.width,r.height+16);ctx.clip();
    let drag;
    hand.slice(0,n).forEach((c,i)=>{
      const hit=R(left+i*step-handScroll,r.y+Math.max(2,r.height-h-10),w,h);
      const chosen=view.selected.includes(c.id),angle=max?0:(i-(hand.length-1)/2)*.032;
      const drawn={...hit,y:hit.y-(chosen?16:0)+(max?0:Math.abs(i-(hand.length-1)/2)*1.6)};
      if(drawn.x+drawn.width<r.x||drawn.x>r.x+r.width)return;
      const visual=input.state.drag;
      if(visual?.id==='hand-'+c.id){
        ctx.save();ctx.globalAlpha=.26;card(drawn,c,{angle,selected:false});ctx.restore();
        const scale=visual.released?1:1.08;
        const dw=drawn.width*scale,dh=drawn.height*scale;
        drag={rect:R(drawn.x+visual.dx-(dw-drawn.width)/2,drawn.y+visual.dy-(dh-drawn.height)/2,dw,dh),card:c,angle:visual.angle,visual};
      } else {
        card(drawn,c,{angle,selected:chosen,visibleWidth:Math.min(i<n-1?step:w,Math.max(36,r.x+r.width-drawn.x-2)),pressed:input.state.pressedId==='hand-'+c.id});
      }
      add(R(Math.max(r.x,hit.x),Math.max(r.y-12,drawn.y),
        Math.min(r.x+r.width,hit.x+hit.width)-Math.max(r.x,hit.x),Math.max(44,Math.min(r.y+r.height,drawn.y+h)-drawn.y)),
      'hand-'+c.id,()=>{
        services.audio?.unlock?.();
        if(!view.prefs.muted)services.audio?.playSfx?.(chosen?'snap':'lift');
        if(view.canAct&&s.phase==='favor'){table.act('give',{cardId:c.id});return}
        table.toggle(c.id,{five});
      },{
        kind:'card',axis:'x',scrollOffset:()=>handScroll,scrollMax:()=>max,onScroll:v=>{handScroll=v;invalidate()},
        onLongPress:()=>show(c.type),
        onSwipe:e=>{
          services.audio?.unlock?.();
          if(!view.canAct||s.phase!=='turn'||!inside(plane.arena,e.x,e.y))return view.prefs.reduced?true:false;
          const trial=view.selected.includes(c.id)?hand.filter(x=>view.selected.includes(x.id)):[c];
          const reason=dragUnplayableReason(view,s,trial);
          if(reason){toast={message:reason,until:now()+2200};if(!view.prefs.muted)services.audio?.playSfx?.('snap');return view.prefs.reduced?true:false;}
          if(!view.selected.includes(c.id)&&!table.toggle(c.id,{five}))return false;
          if(attempt()){if(!view.prefs.muted)services.audio?.playSfx?.('play');return true;}
          return view.prefs.reduced?true:false;
        }
      });
    });
    ctx.restore();
    if(drag){
      if(!drag.visual.released&&plane.arena){
        const trial=view.selected.includes(drag.card.id)?hand.filter(x=>view.selected.includes(x.id)):[drag.card];
        const reason=dragUnplayableReason(view,s,trial);
        const key=rules.classify(trial);
        const over=inside(plane.arena,drag.visual.x,drag.visual.y)||drag.visual.overThreshold;
        const cue=R(plane.arena.x+16,plane.arena.y+plane.arena.height*.34,plane.arena.width-32,44);
        ctx.save();
        ctx.fillStyle=reason?'rgba(92, 28, 28, 0.902)':over?'rgba(75, 52, 19, 0.91)':'rgba(20, 51, 40, 0.831)';
        ctx.strokeStyle=reason?'#ff7864':over?'#ffd978':'rgba(159, 214, 190, 0.6)';
        ctx.lineWidth=2;ctx.setLineDash?.([6,4]);
        ctx.fillRect(cue.x,cue.y,cue.width,cue.height);ctx.strokeRect(cue.x,cue.y,cue.width,cue.height);
        ctx.setLineDash?.([]);ctx.restore();
        write(ctx,reason||(over?'松手打出 · '+rules.name(key):'继续上滑到桌心出牌'),cue,{size:13,color:reason?'#ffd2c6':'#ffebb0'});
      }
      card(drag.rect,drag.card,{selected:true,angle:drag.angle});
    }
    if(view.emote?.seat===0&&view.emote.until>now()){
      const selfImg=view.emote.id?media.imageFor('emotes',view.emote.id):null;
      const chip=R(r.x+r.width/2-82,r.y-34,164,30);
      ctx.save();ctx.fillStyle='#fff1cc';ctx.strokeStyle='#231917';ctx.lineWidth=1.8;
      ctx.fillRect(chip.x,chip.y,chip.width,chip.height);ctx.strokeRect(chip.x,chip.y,chip.width,chip.height);ctx.restore();
      if(selfImg){try{ctx.drawImage(selfImg,chip.x+4,chip.y+2,26,26);}catch{}}
      write(ctx,view.emote.text,R(chip.x+(selfImg?32:6),chip.y,chip.width-(selfImg?36:12),chip.height),{size:12,color:'#342019'});
    }
    if(max>0)btn(R(r.x+r.width-72,plane.arena.y+plane.arena.height-46,72,44),'expand','全手牌',()=>open('hand'));
  }
  function playhead(view,s,stateText){
    if(!view.viewReady)return '逐席发牌中';
    if(view.locked)return '正在同步你的操作…';
    if(!s.p[0].alive&&s.phase!=='end')return '你已出局 · 观战中（可随时退出）';
    if(stateText)return stateText;
    if(view.mode==='online'&&!view.canAct&&/reconnect|offline|disconnect|error/i.test(view.status))return '连接中，等待房间同步';
    if(s.phase==='end')return label(s,s.winner)+'获胜';
    if(s.phase==='favor')return label(s,s.pending.target)+'选一张牌给'+label(s,s.pending.source);
    if(s.phase==='reaction')return view.canAct?'是否否决「'+s.pending.title+'」？':'等待行动生效';
    if(s.phase==='defuse')return view.canAct?'泻火成功，选择藏雷位置':label(s,s.actor)+'正在藏雷';
    if(s.phase==='alter')return view.canAct?'重排牌顶后继续出牌':label(s,s.actor)+'正在重排牌顶';
    if(s.phase==='reclaim')return view.canAct?'从弃牌堆取回一张':label(s,s.actor)+'正在挑选弃牌';
    return label(s,s.actor)+'行动'+(s.due>1?' · 尚有 '+s.due+' 回合':'');
  }
  function drawBase(view){
    const {state:s}=view,b=bounds,p=b.table,area=p.arena,head=b.header,op=p.opponents,action=p.actions,hand=p.hand;
    ctx.fillStyle='#173b2d';ctx.fillRect(0,0,b.width,b.height);
    const bg=media.imageFor('bgTable');
    if(bg)ctx.drawImage(bg,0,0,b.width,b.height);
    const fade=ctx.createLinearGradient?.(0,0,0,b.height);
    if(fade){
      fade.addColorStop(.54,'rgba(22, 14, 10, 0.0)');fade.addColorStop(.82,'rgba(22, 14, 10, 0.851)');fade.addColorStop(1,'rgba(22, 14, 10, 0.949)');
      ctx.fillStyle=fade;ctx.fillRect(0,0,b.width,b.height);
    }
    const roomWidth=view.mode==='online'?Math.min(118,head.width-100):0;
    const first=head.x+(roomWidth?roomWidth+6:0);
    ['history','menu'].forEach((id,i)=>{
      const x=first+i*50;
      box(ctx,R(x+2,head.y+2,40,40),'rgba(26, 18, 14, 0.8)','rgba(214, 163, 96, 0.6)',20,1.5);
      icon(ctx,id,x+22,head.y+22,23,'#fff3d7');
      add(R(x,head.y,44,44),id,()=>open(id));
    });
    if(view.mode==='online')btn(R(head.x,head.y,roomWidth,44),'room',(roomWidth<88?'':'房号 ')+(view.room?.code??''),()=>open('room'),{round:true});
    if(!s){write(ctx,'正在同步房间牌局…',area,{size:16});return}
    const shake=fx.getShakeOffset(now());
    ctx.save();if(shake.x||shake.y)ctx.translate(shake.x,shake.y);
    const seats=[hand];
    const active=s.phase==='favor'?s.pending.target:s.actor;
    const others=s.p.slice(1),w=Math.min(46,(op.width-12)/Math.max(1,others.length)),h=w+16;
    others.forEach((p,i)=>{
      const step=op.width/others.length,left=op.x+step*(i+.5)-w/2;
      const bow=Math.round(Math.abs(i-(others.length-1)/2)*Math.min(4,14/others.length));
      const r=R(left,op.y+bow-8,w,h);seats[i+1]=r;
      const activeEmote=view.emote?.seat===i+1&&view.emote.until>now()?view.emote:null;
      const bubble=activeEmote?activeEmote.text:null;
      const emoteImage=activeEmote?.id?media.imageFor('emotes',activeEmote.id):null;
      drawAvatar(ctx,r,{bg:['#a2ded6','#c1b4ff','#ffd1bc','#f4dc9a'][i%4],image:media.imageFor('avatars',p.avatar??i+1),label:p.name,count:view.dealShown?.[i+1]??p.h.length,
        due:active===i+1?s.due:0,bombs:p.defusedCount||0,active:p.alive&&active===i+1,bubble,emoteImage,dead:!p.alive});

    });
    const ph=Math.min(162,area.height*.62,area.width*.45,Math.max(48,area.height-86)),pw=ph*.69;
    const pile=R(area.x+area.width*.295-pw/2,area.y+Math.max(32,area.height*.41-ph/2),pw,ph);
    plane={arena:area,pile,seats,hand};
    const count=s.deck.length,bombs=Math.max(0,s.p.filter(x=>x.alive).length-1-Number(s.phase==='defuse'));
    const pct=count?Math.round(100*bombs/count):0,heat=pct>=30?3:pct>=15?2:pct>0?1:0;
    if(heat===3&&!view.prefs.reduced){
      const pulse=.22+.14*Math.sin(now()/280);
      ctx.save();ctx.strokeStyle='rgba(244,66,48,'+pulse.toFixed(2)+')';ctx.lineWidth=10;
      ctx.strokeRect(area.x+4,area.y+4,area.width-8,area.height-8);ctx.restore();
    }
    const mid=pile.x+pw/2;
    for(let j=6;j>0;j-=2)box(ctx,R(pile.x+j,pile.y+j,pw,ph),'#f0d6ac','#49382b',10,1);
    card(pile,null,{back:true,angle:-.035});
    const labelY=pile.y+ph-29;
    box(ctx,R(mid-26,labelY,52,23),'rgba(38, 23, 15, 1.0)',null,10);
    write(ctx,count+' 张',R(mid-26,labelY,52,23));

    if(view.canAct&&s.phase==='turn')add(pile,'pile',()=>{services.audio?.unlock?.();table.act('draw')});
    box(ctx,R(mid-54,pile.y-34,108,21),'rgba(16, 37, 28, 0.6)',null,11);
    icon(ctx,'bomb',mid-43,pile.y-24,13,'#ff8750');
    write(ctx,bombs+'/'+count+' · '+pct+'%',R(mid-35,pile.y-34,67,21),{size:12});
    for(let i=0;i<3;i++){
      ctx.fillStyle=i<heat?(heat===3?'#ff543d':heat===2?'#ffb347':'#5ee8ab'):'#526359';
      ctx.fillRect(mid+35+i*5,pile.y-18-(i+1)*4,3,(i+1)*4);
    }
    const discardR={...pile,x:area.x+area.width*.705-pw/2};
    // A public reveal can be newer than the discard (e.g. a defused bomb).
    const reveal=s.event?.faces?.length?s.event:s.face;
    const recent=reveal?.faces?.length && (reveal.turn==null||s.turn-reveal.turn<=1);
    const stack=s.discard.slice(-5);
    if(recent&&stack[stack.length-1]?.type!==reveal.faces[reveal.faces.length-1]){
      stack.push(...reveal.faces.map(type=>({type})));
    }
    const topCard=stack[stack.length-1];
    if(topCard)drawDiscardStack(ctx,discardR,stack,(dr,dc,ang)=>card(dr,dc,{angle:ang}));
    else {
      ctx.save();ctx.setLineDash?.([5,5]);
      box(ctx,discardR,'rgba(8, 31, 26, 0.267)','rgba(239, 204, 119, 0.302)',14,2);ctx.restore();
      icon(ctx,'paw',discardR.x+pw/2,pile.y+ph/2-11,34,'rgba(217, 235, 221, 0.4)');
      write(ctx,'出牌区',R(discardR.x,pile.y+ph/2+9,pw,22),{size:13,color:'rgba(217, 235, 221, 0.6)'});
    }
    if(topCard){
      add(discardR,'discard',()=>show(topCard.type));
      if(recent){
        const badge=R(discardR.x+pw/2-62,pile.y-35,124,22);
        box(ctx,badge,'rgba(16,37,28,.89)',null,11);
        const actionName=reveal.mode==='defuse'?'触雷泻火':rules.name(topCard.type);
        write(ctx,label(s,reveal.who)+' · '+actionName,badge,{size:12,color:theme.gold});
      }
    }
    ctx.restore();
    const selected=table.selectionKey(),can=view.canAct;
    if(!s.p[0].alive&&s.phase!=='end'){
      write(ctx,playhead(view,s),R(action.x,action.y,action.width,24),{size:15});
      const solo=view.mode==='solo';
      const exits=[['spectator-home',solo?'返回大厅':'离开房间',()=>lobby(view)]];
      if(solo)exits.push(['spectator-again','再来一局',()=>table.finalAction('again'),{variant:'primary'}]);
      buttonsIn(centered(R(action.x,action.y+34,action.width,50),Math.min(action.width,solo?310:190),50),exits);
      return;
    }
    const message=can&&s.phase==='turn'&&s.due===1?(s.turn===1?'你先手':'你的回合'):playhead(view,s);
    write(ctx,flash?.until>now()?flash.text:message,R(action.x+78,action.y,action.width-156,22),{size:14});
    const face=R(action.x+32,action.y-10,44,44);
    const own=view.emote?.seat===0&&view.emote.until>now()?view.emote:null;
    drawAvatar(ctx,R(action.x,action.y-4,31,31),{image:media.imageFor('avatars',s.p[0].avatar??0),active:can,
      emoteImage:own?media.imageFor('emotes',own.id):null});
    icon(ctx,'wink',face.x+22,face.y+22,26,'#ffda68');
    if(s.p[0].alive)add(face,'faces',()=>open('emote'));
    const bar=centered(R(action.x,action.y+32,action.width,49),Math.min(173,action.width-156),49);
    if(!view.viewReady)buttonsIn(bar,[['skip-deal','跳过发牌',()=>table.skipDeal()]]);
    else if(s.phase==='reaction'&&can){
      const suffix=view.mode==='online'?' '+Math.ceil(table.reactionLeft()/1000)+'秒':'';
      buttonsIn(bar,[['pass','放过'+suffix,()=>table.act('react',{stop:false})],['nope','否决',()=>table.act('react',{stop:true}),{variant:'primary'}]]);
    }else if(s.phase==='turn'&&can){
      if(five||(s.fiveEnabled!==false&&new Set(s.p[0].h.map(c=>c.type)).size>=5))
        btn(R(action.x+action.width-68,bar.y,68,44),'five',five?'退出':'凑五种',()=>{five=!five;table.clearChoice()},{selected:five,fontSize:12,round:true});
      if(selected){
        btn(bar,'play','出牌',()=>attempt(),{variant:'primary',round:true});
        btn(R(action.x,bar.y,65,44),'cancel','取消',()=>table.clearChoice(),{round:true});
      }else btn(bar,'draw','摸牌',()=>table.act('draw'),{variant:'mint',round:true,fontSize:16});
    }else if(s.phase==='end')buttonsIn(bar,[['result','结算',()=>open('result'),{variant:'primary'}]]);
    else write(ctx,s.phase==='turn'?'对手思考中…':playhead(view,s),bar,{size:13});
    const subHint=view.selected.length?(selected?rules.name(selected)+' · '+(rules.C[selected]?.hint??rules.combos[selected]?.hint??''):five?'请选择五种不同牌':'当前组合不能出'):
      view.viewReady&&can&&s.phase==='turn'?'上滑甩牌直接出 · 点牌也能选 · 不出就摸牌':'';
    if(action.height>=62&&subHint)write(ctx,subHint,R(action.x,bar.y+bar.height+5,action.width,17),{size:11,color:'#e5d9cb'});
    drawHand(view,hand,s);
  }
  function textList(body,lines){
    const stride=29,max=Math.max(0,lines.length*stride-body.height);
    const onScroll=v=>{overlayScroll=v;invalidate()};
    add(body,'modal-scroll',()=>{},{kind:'scroll',axis:'y',scrollMax:()=>max,scrollOffset:()=>overlayScroll,onScroll});
    ctx.save();ctx.beginPath();ctx.rect(body.x,body.y,body.width,body.height);ctx.clip();
    lines.forEach((line,i)=>{
      const y=body.y+i*stride-overlayScroll;
      if(y+stride>=body.y&&y<=body.y+body.height)write(ctx,line,R(body.x+6,y,body.width-12,stride),{align:'left',size:13,color:/否决|泻火|触雷/.test(line)?'#ffc279':'#f6e2af'});
    });
    ctx.restore();
  }
  function listButtons(body,items,{columns=1,label=it=>it.label,run=it=>it.run(),select=()=>false,glyph}={}){
    const span=(body.width-8-(columns-1)*5)/columns;
    const max=Math.max(0,Math.ceil(items.length/columns)*(ROW+5)-body.height);
    const scroll={kind:'scroll',axis:'y',scrollMax:()=>max,scrollOffset:()=>overlayScroll,onScroll:v=>{overlayScroll=v;invalidate()}};
    add(body,'modal-scroll',()=>{},scroll);
    ctx.save();ctx.beginPath();ctx.rect(body.x,body.y,body.width,body.height);ctx.clip();
    items.forEach((it,i)=>{
      const t=R(body.x+4+(i%columns)*(span+5),body.y+Math.floor(i/columns)*(ROW+5)-overlayScroll,span,ROW);
      if(t.y+ROW<body.y||t.y>body.y+body.height)return;
      drawButton(ctx,t,{label:label(it),selected:select(it),variant:'secondary'});
      if(glyph)glyph(t,it);
      const clippedY=Math.max(t.y,body.y);
      const clipped=R(t.x,clippedY,t.width,Math.min(t.y+ROW,body.y+body.height)-clippedY);
      add(clipped,'modal-item-'+i,()=>run(it),scroll);
    });
    ctx.restore();
  }
  function paintModal(view,name){
    const {state:s}=view,safe=bounds.modalSafe??bounds.safe, hand=s.p[0].h;
    if(name==='codex'||name==='guide'||name==='emote'){
      if(!overview){
        const common={onClose:()=>open(name==='emote'?null:'menu'),invalidate};
        if(name==='codex')overview=(deps.codex??require('./codex-modal.js')).createCodexModal({...common,returnLabel:'返回菜单'});
        else if(name==='guide')overview=(deps.guide??require('./guide-modal.js')).createGuideModal({...common,onCodex:()=>open('codex')});
        else overview=(deps.emotePicker??require('../ui/components/emote-picker.js')).createEmotePicker({
          onPick:id=>{services.audio?.unlock?.();services.audio?.playSfx?.('tap');table.useEmote(id);open(null)},
          onClose:()=>open(null),
        });
      }
      overview.render(ctx,name==='emote'?R(0,0,bounds.width,bounds.height):safe,media,zones,bounds.table.actions.y-4);
      return;
    }
    const title={menu:'牌桌菜单',history:'本局牌谱',recap:'偷看 AI 心路复盘',peek:'你知道的牌顶',alter:'重排牌顶',defuse:'把炸弹藏回去',
      reclaim:'从弃牌堆取回一张',target:'选择出牌目标',wanted:'点名要一张牌',detail:rules.name(overview)??'牌面说明',
      hand:'我的全部手牌',room:'好友房 '+(view.room?.code??''),result:'本局结算'}[name];
    if(!title)return;
    const isForced=['alter','defuse','reclaim'].includes(name);
    const {body,footer,close,backdrop,panel}=drawModal(ctx,safe,{title,closable:!isForced,width:Math.min(safe.width-12,480),height:Math.min(safe.height-15,name==="menu"?684:490),footerHeight:name==="menu"?68:58});
    const closeIt=()=>{if(!isForced){if(name==='target'||name==='wanted'){table.clearChoice()}open(null)}};
    if(backdrop)add(backdrop,'modal-background',e=>{if(panel&&!inside(panel,e.x,e.y))closeIt()});
    if(panel)add(panel,'modal-interior',()=>{});
    if(close&&!isForced)add(close,'modal-close',closeIt);
    const footerRow=R(footer.x+4,footer.y+3,footer.width-8,44);
    if(name==='menu'){
      const x=body.x+8,w=body.width-16,unit=body.height/545;
      const row=(y,h)=>R(x,body.y+y*unit,w,h*unit);
      const half=(w-9)/2,solo=view.mode==='solo';
      ['卡牌图鉴','玩法规则','查看牌谱'].forEach((label,i)=>{
        const r={...row(14+Math.floor(i/2)*67,60),x:x+i%2*(half+9),width:half};
        btn(r,'modal-item-'+i,'    '+label,()=>open(['codex','guide','history'][i]),{fontSize:14});
        icon(ctx,i===2?'history':'cards',r.x+half/2-37,r.y+r.height/2-2,17,'#a6d5cd');
      });
      btn({...row(81,60),x:x+half+9,width:half},'motion',view.prefs.reduced?'恢复动效':'减弱动效',()=>table.applyPrefs({reduced:!view.prefs.reduced}),{fontSize:14});
      if(solo){
        const ai=row(148,60);
        btn(ai,'ai','    AI 对话：'+(view.prefs.ai?'开':'关'),()=>table.applyPrefs({ai:!view.prefs.ai}));
        icon(ctx,'paw',x+w/2-46,ai.y+ai.height/2-2,17,'#a6d5cd');
        write(ctx,'电脑速度',row(213,27),{align:'left',size:14});
        buttonsIn(row(244,47),SPEEDS.map(speed=>['speed-'+speed,speed+'×'+(speed===.5?' 慢速':''),()=>table.applyPrefs({speed}),{selected:view.prefs.speed===speed,fontSize:13}]));
        write(ctx,'0.5× 放慢电脑操作，你能更轻松跟上。',row(293,21),{align:'left',size:12,color:'#c9dad0'});
      }else btn(row(148,56),'room-info','好友房 '+view.room?.code,()=>open('room'));
      drawAudioRows(ctx,row(solo?324:234,solo?141:195),zones,services.audio,invalidate);
      write(ctx,solo?'单机牌桌 · 你和 '+(s.n-1)+' 位电脑玩家，打开菜单时暂停。':'联机牌桌 · 打开菜单时牌局继续。',row(483,45),{size:12,color:'#c9dad0'});
      const actions=[['home',solo?'返回主页':'离开房间',()=>lobby(view)]];
      if(solo)actions.push(['seats','换人数',()=>lobby(view)]);
      actions.push(['continue','继续牌局',()=>open(null),{variant:'mint'}]);
      buttonsIn({...footerRow,x,width:w,height:48},actions,{gap:9});
    }else if(name==='history'||name==='recap'){
      const trace=name==='recap'?table.aiTrace():[];
      const phases={turn:'出牌',defuse:'藏雷',reaction:'拦截',emote_reply:'接话'};
      const lines=name==='recap'&&trace.length
        ? trace.flatMap((step,i)=>[
            (i+1)+' · '+step.seatName+(step.personaTitle?' · '+step.personaTitle:'')+'（'+(phases[step.phase]||'行动')+' · '+step.ms+'ms）',
            '🧠 盘算：'+(step.thought||'没留下盘算'),
            '🃏 决策：'+(step.decision||'无'),
            ...(step.quip?['💬 嘴炮：'+step.quip]:[])
          ])
        : (name==='history'?table.history():table.recap()).map(e=>'第 '+e.turn+' 回合 · '+e.seat+' · '+e.action+(e.cards?.length?' · '+e.cards.join('、'):'')+(e.effect?' · '+e.effect:''));
      textList(body,lines.length?lines:['本局暂无可复盘的电脑行动。']);
      buttonsIn(footerRow,[['close',name==='recap'?'返回结算':'返回牌桌',()=>open(name==='recap'?'result':null)]]);
    }else if(name==='target'){
      const targets=table.allowedTargets(table.selectionKey()).map(i=>({i,label:label(s,i)+' · '+s.p[i].h.length+' 张'}));
      const rail=R(body.x,body.y+15,body.width,64),w=82,gap=5,max=Math.max(0,targets.length*(w+gap)-gap-rail.width);
      const swipe={kind:'scroll',axis:'x',scrollOffset:()=>overlayScroll,scrollMax:()=>max,onScroll:v=>{overlayScroll=v;invalidate()}};
      add(rail,'target-rail',()=>{},swipe);
      ctx.save();ctx.beginPath();ctx.rect(rail.x,rail.y,rail.width,rail.height);ctx.clip();
      targets.forEach((it,i)=>{
        const r=R(rail.x+i*(w+gap)-overlayScroll,rail.y+3,w,50),left=Math.max(r.x,rail.x),right=Math.min(r.x+w,rail.x+rail.width);
        if(right<=left)return;
        drawButton(ctx,r,{label:it.label,selected:view.target===it.i,variant:'tab'});
        add(R(left,r.y,right-left,r.height),'target-'+it.i,()=>table.pickTarget(it.i),swipe);
      });
      ctx.restore();
      write(ctx,view.target===null?'横滑可切换对手，选中后再确认。':'当前目标 · '+label(s,view.target),R(body.x,rail.y+70,body.width,34),{size:12});
      buttonsIn(footerRow,[['back','返回选牌',()=>open(null)],['confirm','确认目标',()=>{
        if(table.selectionKey()==='triple')open('wanted');
        else if(table.playSelection())open(null);
      },{variant:'primary',disabled:view.target===null||!view.canAct}]]);
    }else if(name==='wanted'){
      listButtons(body,rules.keys.filter(t=>t!=='bomb').map(type=>({type,label:rules.name(type)})),
        {columns:2,run:x=>table.pickWanted(x.type),select:x=>view.requested===x.type});
      buttonsIn(footerRow,[['back','返回选人',()=>open('target')],['confirm','确认出牌',()=>{if(table.playSelection())open(null)},{variant:'primary',disabled:view.requested===null}]]);
    }else if(name==='hand'||name==='reclaim'){
      const cards=name==='reclaim'?table.reclaimOptions():hand;
      const cardsInModal=()=>{
        const w=Math.min(94,(body.width-20)/3),ht=Math.round(w*1.34),pitch=ht+9,max=Math.max(0,Math.ceil(cards.length/3)*pitch-body.height);
        const scroll={kind:'scroll',axis:'y',scrollOffset:()=>overlayScroll,scrollMax:()=>max,onScroll:v=>{overlayScroll=v;invalidate()}};
        add(body,'cards-scroll',()=>{},scroll);ctx.save();ctx.beginPath();ctx.rect(body.x,body.y,body.width,body.height);ctx.clip();
        cards.forEach((c,i)=>{const r=R(body.x+body.width/6-w/2+(i%3)*(body.width/3),body.y+Math.floor(i/3)*pitch-overlayScroll,w,ht);
          const a=Math.max(r.y,body.y),z=Math.min(r.y+ht,body.y+body.height);if(z<=a)return;
          card(r,c,{selected:view.selected.includes(c.id)});
          add(R(r.x,a,w,z-a),'modal-card-'+c.id,()=>pick(c),scroll);
        });ctx.restore();
      };
      const pick=c=>{
        if(name==='reclaim'){if(table.act('reclaim',{discardId:c.id}))open(null)}
        else if(view.canAct&&s.phase==='favor'){if(table.act('give',{cardId:c.id}))open(null)}
        else table.toggle(c.id,{five});
      };
      cardsInModal();
      if(name==='hand')buttonsIn(footerRow,[['continue','回牌桌',()=>open(null)],['play','出牌',()=>{open(null);attempt()},{disabled:!table.selectionKey(),variant:'primary'}]]);
    }else if(name==='defuse'){
      const size=s.deck.length,at=Math.max(0,Math.min(size,insertAt));
      buttonsIn(R(body.x+4,body.y+8,body.width-8,44),[
        ['top','牌顶',()=>{insertAt=0;invalidate()},{selected:at===0}],
        ['mid','中间',()=>{insertAt=Math.floor(size/2);invalidate()},{selected:at===Math.floor(size/2)}],
        ['last','牌底',()=>{insertAt=size;invalidate()},{selected:at===size}]
      ]);
      const slider=R(body.x+10,body.y+78,body.width-20,46);
      ctx.fillStyle='#897f62';ctx.fillRect(slider.x,slider.y+22,slider.width,3);
      ctx.fillStyle='#ffd27a';ctx.fillRect(slider.x+slider.width*(at/Math.max(1,size))-4,slider.y+13,8,22);
      const setAt=e=>{insertAt=Math.min(size,Math.max(0,Math.round(size*(e.x-slider.x)/slider.width)));invalidate()};
      add(slider,'bomb-depth',setAt,{kind:'scroll',axis:'x',scrollMax:()=>size,scrollOffset:()=>at,onScroll:(_,e)=>{if(e)setAt(e)}});
      write(ctx,'放在第 '+(at+1)+' 个位置（仅自己知道）',R(body.x,body.y+137,body.width,34));
      buttonsIn(footerRow,[['hide','确认藏回',()=>{if(table.act('hide',{at}))open(null)},{variant:'primary',disabled:!view.canAct}]]);
    }else if(name==='peek'||name==='alter'){
      const cards=name==='peek'?s.p[0].known:s.pending?.top??[];
      const w=Math.min(86,(body.width-21)/Math.max(1,cards.length)),h=w*1.37;
      cards.forEach((c,i)=>{
        const r=R(body.x+(body.width-(w+7)*cards.length+7)/2+i*(w+7),body.y+30,w,h),orderIndex=view.ordering.indexOf(c.id);
        card(r,c,{selected:orderIndex>=0});
        if(name==='alter')add(r,'order-'+c.id,()=>table.order(c.id));
        write(ctx,orderIndex>=0?'新第 '+(orderIndex+1)+' 张':name==='peek'?'第 '+(i+1)+' 张':'点选顺序',R(r.x,r.y+h+4,r.width,18),{size:11});
      });
      write(ctx,name==='alter'?'从先摸到后摸依次选牌，再确认。':'顺序保持不变，只有你可见。',R(body.x,body.y+4,body.width,18),{size:12});
      buttonsIn(footerRow,name==='alter'?[['reorder','确认牌序',()=>{if(table.act('reorder',{order:view.ordering}))open(null)},
        {variant:'primary',disabled:!cards.length||view.ordering.length!==cards.length}]]:[['continue','继续牌局',()=>open(null),{variant:'primary'}]]);
    }else if(name==='detail'){
      const c=rules.C[overview];if(c){
        card(centered(R(body.x,body.y+6,body.width,body.height*.6),100,138),{type:overview},{angle:-.045});
        const chars=Array.from(c.note);
        for(let i=0;i<chars.length;i+=19)write(ctx,chars.slice(i,i+19).join(''),R(body.x+5,body.y+body.height*.67+(i/19)*19,body.width-10,19),{size:13});
      }
      buttonsIn(footerRow,[['close','返回牌桌',closeIt]]);
    }else if(name==='emote'){
      listButtons(body,Object.entries(brain.faces).map(([id,label])=>({id,label})),{columns:2,run:it=>{table.useEmote(it.id);open(null)}});
    }else if(name==='room'){
      write(ctx,'把房号分享给好友，邀请下一局。',R(body.x,body.y+12,body.width,30));
      write(ctx,'好友开黑可配合微信语音通话',R(body.x,body.y+45,body.width,30),{size:12});
      buttonsIn(footerRow,[['copy','复制房号',()=>{(adapter.copyText??adapter.copyToClipboard??adapter.setClipboardData)?.(view.room.code);open(null)}],
        ['share','微信转发',()=>adapter.shareRoom?.(view.room.code,view.room.roster?.find(p=>p.isMe)?.name??'玩家'),{variant:'primary'}]]);
    }else if(name==='result'){
      const winner=label(s,s.winner),awards=(s.stamps??[]).map(x=>STAMPS[x]).filter(Boolean);
      write(ctx,winner+'获胜 · 你第 '+rank(s)+' 名',R(body.x,body.y+9,body.width,43),{size:21});
      write(ctx,s.n+' 人局 · '+s.turn+' 回合',R(body.x,body.y+56,body.width,24));
      write(ctx,'今夜集章 · '+(awards.join(' / ')||'暂无')+' · '+awards.length+'/4',R(body.x,body.y+86,body.width,30),{size:13});
      btn(R(body.x+6,body.y+127,body.width-12,46),'recap','偷看 AI 心路复盘',()=>open('recap'),{variant:'primary'});
      btn(R(body.x+6,body.y+179,body.width-12,44),'history','查看本局牌谱',()=>open('history'));
      const choices=view.mode==='solo'?[['back','返回大厅',()=>lobby(view)],['again','再来一局',()=>{open(null);table.finalAction('again')},{variant:'primary'}]]:
        (view.room?.isHost?[['room','返回房间',()=>table.finalAction('lobby')],['again','再来一局',()=>{open(null);table.finalAction('again')},{variant:'primary'}]]:
          [['wait','等待房主',()=>{}, {disabled:true}]]);
      buttonsIn(footerRow,choices);
    }
  }
  function render(t){
    if(!ctx||!bounds||disposed)return false;
    zones=[];
    const view=table.getView(),s=view.state;
    drawBase(view);
    const active=fx.draw(ctx,now(),(rect,c,angle,back)=>card(rect,c,{angle,back}));
    const mandatory=s&&view.canAct&&['alter','defuse','reclaim'].includes(s.phase)?s.phase:null,mode=overlay??mandatory;
    if(mode&&s){zones=[];paintModal(view,mode);}
    if(toast&&toast.until>now())drawToast(ctx,R(bounds.safe.x+8,bounds.table.arena.y+bounds.table.arena.height/2,bounds.safe.width-16,60),{message:toast.message});
    input.setZones(zones,['table',view.roundId,s?.serial,s?.phase,s?.reactionId,mode].join(':'));
    const inputActive=input.tick?.(now());
    return active||inputActive||!!(s?.phase==='reaction'&&view.mode==='online'&&view.canAct)||
      !!(toast&&toast.until>now())||!!(view.emote&&view.emote.until>now());
  }
  function enter(params){
    disposed=false;overlay=null;overview=null;five=false;flash=null;toast=null;handScroll=0;fx.clear();
    createSurface();table.enter(params);fx.setReduced(table.getView().prefs.reduced);invalidate();
  }
  function exit(){
    disposed=true;table.leave();fx.clear();input.cancel?.();
    for(const off of subscribers.splice(0))off();
  }
  return {enter,exit,resize,render,onShow(){table.setVisible(true);invalidate()},onHide(){table.setVisible(false);input.cancel?.()},table};
}
module.exports={createTableController,createTableScene,eventRows,SAVE};
