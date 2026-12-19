'use strict';

const rules=require('../core/engine.js');
const brain=require('../core/ai-personas.js');
const {QUIPS}=require('../core/card-meta.js');
const session=require('../core/session.js');
const opening=require('../core/opening.js');
const {createVfx}=require('../fx/vfx.js');
const {plan:planFlight}=require('../core/motion-plan.js');

const SAVE='miao.table.v1', SETTINGS='miao.table.prefs.v1';
const SPEEDS=[.5,1,2,4];

const METHODS={draw:'draw',play:'play',react:'react',give:'gift',reorder:'alter',hide:'insert',reclaim:'reclaim'};
const STAMPS={save:'泻火',counter:'反制',combo:'巧取',last:'守擂'};
const EVENTS={play:'出牌',draw:'摸牌',out:'触雷出局',nope:'否决',defuse:'泻火',arranged:'改写牌顶',insert:'藏回炸弹',attack:'转嫁回合',peek:'预见未来',shuffle:'洗牌',gift:'给牌',steal:'拿牌',reverse:'反转',swap_tb:'交换顶底',swap_hand:'互换手牌',catomic:'聚雷术',reclaim:'收回弃牌'};
const EFFECT_TEXT={attack:'让对手接额外回合',reverse:'改变轮转方向并免摸一次',peek:'先看顶部，再决定要不要摸',defuse:'消耗一张泻火继续留在桌上',nope:'打断当前行动',out:'触雷且无泻火',swap_hand:'交换出牌后余下的整手牌',catomic:'炸弹集中到牌顶',insert:'回插位置不公开',draw:'摸牌结束当前一回合',reclaim:'从公开弃牌堆回收一张'};
const SOUND={out:'boom',nope:'nope',attack:'attack',arranged:'alter',insert:'insert',peek:'peek',reverse:'skip',defuse:'defuse',gift:'steal',steal:'steal'};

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
  const {roundId,reactionId,actor,dir,due,turn,serial,winner,serverNow,canReact,reactionEndsAt,openingHand,fiveEnabled}=src;
  const state={roundId,reactionId,actor,dir,due,turn,serial,winner,serverNow,canReact,reactionEndsAt,openingHand,fiveEnabled,
    deck:Array.from({length:src.deck?.length??0},()=>null),phase:src.phase,n:players.length,p:players,pending,discard:cards(src.discard),
    stamps:(src.stamps??[]).filter(k=>Object.hasOwn(STAMPS,k)),dead:(src.dead??[]).filter(Number.isInteger),event:event(src.event),
    face:event(src.face),log:(src.log??[]).slice(0,160).map(event).filter(Boolean)};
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
  let chat=brain.createChat(),lastEmoteAt=-Infinity;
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
      // Display only authored public reactions, not unconstrained text
      // that could disclose this computer's private view or traces.
      if(usedModel){
        const line=publicQuip(state.event?.mode);
        const message=chat.say(who,state.p[who].name,state.event?.mode,line,now());
        if(message)emote={seat:who,text:message,until:now()+2300};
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
        if(!prefs.muted&&SOUND[e.mode])audio?.play?.(SOUND[e.mode],prefs.speed,1);
        announce('event',e);
      }
      serial=state.serial;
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
    chat=brain.createChat();lastEmoteAt=-Infinity;
    const hasRoom=params.mode==='online'||params.online===true||params.room;
    mode=hasRoom?'online':'solo';
    if(hasRoom){
      viewReady=true;status='connected';roundId='';
      onlineUnsub=online?.subscribe?.({
        onRoom:receive,
        onStatus:next=>{status=String(next?.state??next??'');if(!['connected','open','joined'].includes(status))missedRound=true;announce()},
        onError:e=>{locked=false;announce('notice',e?.message??'暂未同步成功')},
        onEmote:e=>{const text=brain.faces[e?.emoteId];if(text){emote={seat:e.seat,id:e.emoteId,text,until:now()+2200};announce()}}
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
    else if(selected.length<(five?5:3))selected=[...selected,id];
    else selected=[id];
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
    emote={seat:0,id,text:brain.faces[id],until:now()+2200};announce();return true;
  }
  function finalAction(action){
    if(!state||state.phase!=='end')return false;
    if(mode==='solo'){if(action==='again'){enter({seats:state.n});return true}return false}
    if(!room?.isHost||!['again','lobby'].includes(action))return false;
    return online?.send?.(action==='again'?{type:'start'}:{type:'backToLobby'})!==false;
  }
  function getView(){return {state,mode,room,prefs,status,canAct:canAct(),locked,selected:[...selected],target,ordering:[...ordering],requested,emote,dealShown,viewReady,roundId}}
  return {enter,leave,receive,act,canAct,applyPrefs,clearChoice(){clearChoice();announce()},setVisible,pause(v){paused=!!v;schedule()},
    canResume:()=>!!session.resume(read(SAVE)),skipDeal(){openingDeal?.finish('skip')},
    toggle,order,selectionKey,allowedTargets,reclaimOptions,playSelection,pickTarget,pickWanted,useEmote,reactionLeft,getView,finalAction,
    recap(){return eventRows(state,{bots:true})},history(){return eventRows(state)}};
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
  ctx.save();ctx.font=weight+' '+size+'px sans-serif';ctx.fillStyle=color;
  ctx.textAlign=align;ctx.textBaseline='middle';
  ctx.fillText(String(value??''),align==='left'?box.x:box.x+box.width/2,box.y+box.height/2,box.width);
  ctx.restore();
}
const cap=(x,a,b)=>Math.max(a,Math.min(x,b));
const ratio=224/154;
const CARD_PI=Math.PI/180;
const edgeFor=w=>cap(w*.023,7,19);
const webOrder=t=>t==='defuse'?Number.MAX_SAFE_INTEGER:rules.keys.indexOf(t);
const sortHand=hand=>[...hand].sort((a,b)=>webOrder(a.type)-webOrder(b.type));
function handCardWidth(width,height,viewportWidth,viewportHeight){
  const tall=viewportWidth<=600&&viewportHeight>=700;
  const natural=Math.min((height-(tall?34:39))*.685,(tall?.235:.255)*viewportWidth,tall?118:142);
  return Math.max(44,Math.min(natural,Math.max(44,Math.floor((width-16-21)/4))));
}
function layoutHandRail(r,hand,{viewportWidth=r.width,viewportHeight=r.height,selected=[],offset=0}={}){
  const n=hand.length,tall=viewportWidth<=600&&viewportHeight>=700;
  const width=handCardWidth(r.width,r.sizingHeight??r.height,viewportWidth,viewportHeight);
  const height=width*ratio,margin=Math.max(8,Math.ceil(width*.075)),offsets=[0];
  for(let i=1;i<n;i++)offsets.push(offsets[i-1]+Math.max(44,Math.round(width*(hand[i-1].type&&hand[i-1].type===hand[i].type ? .66 : .92))));
  const available=r.width-width-2*margin,span=offsets[n-1]??0,floor=Math.max(38,Math.round(width*.41));
  const compact=n<=8&&available>=floor*(n-1)&&span>available;
  if(compact){
    const k=(available-floor*(n-1))/(span-floor*(n-1));
    for(let i=1;i<n;i++)offsets[i]=Math.round(i*floor+(offsets[i]-i*floor)*k);
  }
  const total=n?offsets[n-1]+width:0,max=Math.max(0,total+2*margin-r.width),pad=Math.max(margin,(r.width-total)/2);
  const steps=offsets.slice(1).map((v,i)=>v-offsets[i]),active=selected.length===1?hand.findIndex(x=>x.id===selected[0]):-1;
  const extra=steps.map((step,i)=>active>=0&&(i===active||i===active+1)?Math.max(0,(i===active?60:50)-step):0);
  const spare=steps.map((step,i)=>extra[i]?0:Math.max(0,step-32));
  const sum=xs=>xs.reduce((total,v)=>total+v,0),needed=sum(extra),give=sum(spare),shift=Math.min(give,needed);
  const top=r.y+(tall?28:26),mid=(n-1)/2;
  let push=0;const scroll=cap(offset,0,max);
  const cells=hand.map((c,i)=>{
    const before=Math.round(push);
    if(shift&&i<steps.length)push+=shift*(extra[i]/needed-spare[i]/give);
    const chosen=selected.includes(c.id),off=max>0||!mid?0:(i-mid)/mid;
    const exposed=i<steps.length?steps[i]+Math.round(push)-before:width;
    const x=r.x+pad+offsets[i]+before-scroll,y=top+off*off*7;
    const scale=chosen?1.025:1;
    return {c,chosen,exposed,rect:R(x-width*(scale-1)/2,y-(chosen?17:0)-height*(scale-1)/2,width*scale,height*scale),
      angle:chosen?0:off*5*CARD_PI,hit:R(x,y-(chosen?17:0),width,height)};
  });
  return {cells,width,height,max,scroll,dense:n>=7&&r.width<=480};
}
function tableChrome(b,{hint=true,wait=false,target=false}={}){
  const {width,height,safe,capsule}=b;
  let header=b.header;
  const edge=edgeFor(width),wide=safe.width,baseX=safe.x,safeBottom=safe.y+safe.height;
  const bottom=safeBottom-Math.max(5,b.safeBottom??0);
  if((b.nativeMenuExpected||capsule||safe.y>=12)&&width<=height){
    // The simulator on a tall iPhone paints the glass capsule even when the
    // reported rectangle is absent, undersized, or entirely above the band.
    // Reserve the upper-right strip including an 8px gap outside the painted lip.
    const safeRight=baseX+wide,reportedLeft=capsule?.x??safeRight;
    const right=Math.min(header.x+header.width,safeRight-126-8,reportedLeft-8);
    if(right-header.x>=88)header=R(header.x,header.y,right-header.x,44);
    else{
      const capsuleBottom=capsule?capsule.y+capsule.height:Math.max(78,safe.y+48);
      const y=Math.max(header.y,Math.min(capsuleBottom,height*.30)+8);
      header=R(baseX+edge,y,wide-2*edge,44);
    }
  }
  const tall=width<=600&&height>=700&&width<height;
  const handHeight=cap(.235*height,tall?158:137,tall?212:236),baseHandY=bottom-handHeight;
  const nativeInset=Math.max(0,height-safeBottom);
  const cardWidth=handCardWidth(wide,handHeight,width,height);
  // Match the hull of the 5° outer face and its ink cut edge, not the full
  // invisible rail. Reclaim only measured native inset on a tall display.
  // Keep at least 7px before safeBottom even for the lowered outer card.
  const fanBottom=28+7+cardWidth*ratio+(cardWidth/2)*Math.sin(5*CARD_PI)+5;
  const spare=Math.floor(safeBottom-baseHandY-fanBottom-7);
  const reclaim=tall&&(b.nativeMenuExpected||capsule||safe.y>=12)?Math.max(0,Math.min(30,nativeInset,spare)):0;
  const hand=R(baseX,baseHandY+reclaim,wide,handHeight-reclaim);
  if(reclaim)hand.sizingHeight=handHeight;
  const hintHeight=hint&&!wait?36:0,actionHeight=cap(.055*height,42,48)+4;
  const commands=R(baseX+edge,hand.y-hintHeight-actionHeight,wide-edge*2,actionHeight);
  const statusHeight=cap(.046*height,34,42),bar=R(baseX+edge,commands.y-statusHeight,wide-edge*2,statusHeight);
  const oppTop=header.y+header.height+cap(height*.0125,6,14);
  const portrait=Math.min(.11*width,.058*height,55);
  const opponents=R(baseX+6,oppTop,wide-12,Math.max(60,portrait+31));
  const seatsBottom=opponents.y+opponents.height;
  // The mini-fan/count can extend 8px past the allocated seat band
  // because the outer seats arc down. Leave a further 6px clear.
  const rail=target?R(baseX+edge,seatsBottom+14,wide-edge*2,48):null;
  const padding=cap(Math.round(.035*height),9,29);
  const y=Math.max(seatsBottom+(target?48:0)+padding,rail?rail.y+rail.height+5:0);
  // A lower hand never shifts the already calibrated pile x/y or size.
  const stage=R(baseX,y,wide,Math.max(0,bar.y-reclaim-y));
  return {header,hand,bar,commands,stage,opponents,portrait,rail,hint:R(baseX+edge,commands.y+commands.height,wide-edge*2,hintHeight)};
}
function paintTableBackground(ctx,img,r){
  ctx.fillStyle='#154330';ctx.fillRect(r.x,r.y,r.width,r.height);
  if(img)ctx.drawImage(img,r.x,r.y,r.width,r.height);
  const shade=ctx.createLinearGradient?.(0,r.y,0,r.y+r.height);
  if(shade?.addColorStop){
    shade.addColorStop(.54,'#160e0a00');shade.addColorStop(.82,'#160e0ad9');shade.addColorStop(1,'#160e0af2');
    ctx.fillStyle=shade;ctx.fillRect(r.x,r.y,r.width,r.height);
  }
}
function box(ctx,r,fill,stroke=null,radius=10,line=1){
  const x=r.x,y=r.y,w=r.width,h=r.height,rr=Math.min(radius,w/2,h/2);
  ctx.beginPath();ctx.moveTo(x+rr,y);ctx.lineTo(x+w-rr,y);ctx.quadraticCurveTo(x+w,y,x+w,y+rr);
  ctx.lineTo(x+w,y+h-rr);ctx.quadraticCurveTo(x+w,y+h,x+w-rr,y+h);ctx.lineTo(x+rr,y+h);
  ctx.quadraticCurveTo(x,y+h,x,y+h-rr);ctx.lineTo(x,y+rr);ctx.quadraticCurveTo(x,y,x+rr,y);ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke()}
}
function glyph(ctx,kind,x,y,size=24,active=false){
  ctx.save();ctx.translate(x-size/2,y-size/2);ctx.scale(size/28,size/28);
  ctx.lineWidth=2;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#fff2d2';
  if(kind==='faces'){
    if(active){ctx.translate(14,14);ctx.rotate(-9*CARD_PI);ctx.translate(-14,-14)}
    ctx.strokeStyle='#352118';ctx.fillStyle='#ffda82';ctx.beginPath();ctx.moveTo(14,2);
    ctx.bezierCurveTo(30,1,30,26,14,26);ctx.bezierCurveTo(-2,26,-2,3,14,2);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(9,11);ctx.lineTo(9,13);ctx.moveTo(17,12);ctx.lineTo(20,11);ctx.moveTo(9,17);ctx.quadraticCurveTo(14,23,19,16);ctx.stroke();
  }else if(kind==='history'){
    ctx.beginPath();ctx.arc(14,14,9,-2.53,Math.PI*1.37);ctx.moveTo(5,7);ctx.lineTo(5,13);ctx.lineTo(10,13);
    ctx.moveTo(14,9);ctx.lineTo(14,14);ctx.lineTo(17,16);ctx.stroke();
  }else if(kind==='menu'){
    ctx.beginPath();ctx.moveTo(6,7);ctx.lineTo(22,6.5);ctx.moveTo(6,14);ctx.lineTo(22,14);ctx.moveTo(6,21);ctx.lineTo(22,20.5);ctx.stroke();
  }else if(kind==='paw'){
    ctx.fillStyle='#d8eadf99';
    for(const [px,py,w,h,a] of [[4.5,12,2.6,3.7,-.45],[10.1,6.8,2.9,4,-.16],[17.2,6.7,2.9,4,.18],[23.5,11.7,2.6,3.7,.43]]){
      ctx.save();ctx.translate(px,py);ctx.rotate(a);ctx.scale(w,h);ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.restore();
    }
    ctx.beginPath();ctx.moveTo(14,13);ctx.bezierCurveTo(10,13,8,16,6.5,19);ctx.bezierCurveTo(2,26,10,26,14,24);ctx.bezierCurveTo(18,26,26,26,21.5,19);ctx.bezierCurveTo(20,16,18,13,14,13);ctx.fill();
  }else if(kind==='draw'){
    ctx.strokeStyle='#0b302d';ctx.beginPath();ctx.moveTo(4,16);ctx.lineTo(14,21);ctx.lineTo(24,16);
    ctx.moveTo(4,11);ctx.lineTo(14,16);ctx.lineTo(24,11);ctx.lineTo(14,6);ctx.lineTo(4,11);ctx.stroke();
  }
  ctx.restore();
}
function rank(s){return s.winner===0?1:s.dead.includes(0)?s.n-s.dead.indexOf(0):s.n}
function resultMedals(s){
  const medals=[];
  const bestSeats=(field)=>(s.p??[]).reduce((best,p,i)=>{
    const count=Number.isInteger(p[field])?p[field]:0;
    return count>best.count?{count,names:[label(s,i)]}:count&&count===best.count?
      {count,names:[...best.names,label(s,i)]}:best;
  },{count:0,names:[]});
  const save=bestSeats('defusedCount'),counter=bestSeats('nopeCount');
  if(save.count)medals.push('🏅 拆弹专家 · '+save.names.join('、'));
  if(s.dead?.length)medals.push('🏅 头号冤种 · '+label(s,s.dead[0]));
  if(counter.count)medals.push('🏅 杠精之王 · '+counter.names.join('、'));
  return medals;
}
function resultLayout(ctx,s,contentWidth,hasRecap){
  const art=Math.min(126,contentWidth*.34),stamp=Math.min(76,contentWidth*.23);
  const rows=[];
  ctx.save();ctx.font='700 12px sans-serif';
  for(const medal of resultMedals(s)){
    const width=Math.min(contentWidth,ctx.measureText?.(medal)?.width??medal.length*12);
    let row=rows.at(-1);
    if(!row||row.width+10+width>contentWidth){row={width:0,items:[]};rows.push(row)}
    const x=row.items.length?row.width+10:0;
    row.items.push({medal,x,width});row.width=x+width;
  }
  ctx.restore();
  const medals=art+8;
  const stampLabel=rows.length?medals+19*rows.length+15:art+15,stamps=stampLabel+35;
  const recap=stamps+stamp+16;
  const actions=recap+(hasRecap?60:0),history=actions+58;
  return {art,stamp,rows,medals,stampLabel,stamps,recap,actions,history,bodyHeight:history+33,panelHeight:77+history+44};
}
function stampGlyph(ctx,key,x,y,color){
  ctx.save();ctx.translate(x-10,y-10);ctx.scale(20/24,20/24);
  ctx.strokeStyle=color;ctx.lineWidth=1.8;ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();
  if(key==='save'){
    ctx.moveTo(12,2);ctx.lineTo(20,5);ctx.lineTo(20,11);ctx.quadraticCurveTo(20,18,12,22);
    ctx.quadraticCurveTo(4,18,4,11);ctx.lineTo(4,5);ctx.closePath();
    ctx.moveTo(8,11);ctx.lineTo(11,14);ctx.lineTo(16,8);
  }else if(key==='counter'){
    ctx.moveTo(5,5);ctx.lineTo(19,19);ctx.moveTo(19,5);ctx.lineTo(5,19);
  }else if(key==='combo'){
    ctx.moveTo(6,5);ctx.lineTo(3,6.5);ctx.lineTo(6,21);ctx.lineTo(10,20);
    ctx.moveTo(8,3);ctx.lineTo(20,2);ctx.lineTo(21,18);ctx.lineTo(9,19);ctx.closePath();
    ctx.moveTo(14,7);ctx.lineTo(16,10);ctx.lineTo(14,13);ctx.lineTo(12,10);ctx.closePath();
  }else{
    ctx.moveTo(6,3);ctx.lineTo(18,3);ctx.lineTo(18,9);ctx.bezierCurveTo(18,20,6,20,6,9);ctx.closePath();
    ctx.moveTo(6,5);ctx.lineTo(2,5);ctx.quadraticCurveTo(2,12,7,12);
    ctx.moveTo(18,5);ctx.lineTo(22,5);ctx.quadraticCurveTo(22,12,17,12);
    ctx.moveTo(12,17);ctx.lineTo(12,21);ctx.moveTo(8,21);ctx.lineTo(16,21);
  }
  ctx.stroke();ctx.restore();
}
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
  let flash=null,toast=null,five=false,insertAt=0,overview=null,inbound=null,publicFlight=null,releasePose=null;
  const makeInput=()=> (deps.input??require('../ui/input.js')).createInput({invalidate,reducedMotion:()=>table.getView().prefs.reduced});
  // Reuse the app-wide router whenever booted through the lobby.
  const input=services.input??makeInput();
  const fx=createVfx({vibrate:()=>adapter.vibrateShort?.('light')});
  const table=createTableController({adapter,services,now,onChange:changed,onLobby:params=>manager.go('lobby',params),...(deps.timer??{})});
  function changed(kind,data){
    if(disposed)return;
    if(kind==='notice')toast={message:data,until:now()+2600};
    if(kind==='round'){open(null);fx.clear();five=false;handScroll=0;flash=null;inbound=null;publicFlight=null;releasePose=null;}
    if(kind==='prefs'){fx.setReduced(table.getView().prefs.reduced);if(table.getView().prefs.reduced){inbound=null;publicFlight=null;releasePose=null}}
    if(kind==='deal'&&plane.pile){
      const seat=plane.seats?.[data.seat]??plane.hand;
      fx.emit('deal',now(),{from:plane.pile,to:centered(seat,27,39),back:true,duration:data.duration});
    }
    if(kind==='event'){
      const {state,roundId}=table.getView();
      const release=releasePose&&releasePose.roundId===roundId&&releasePose.until>=now()?releasePose:null;
      releasePose=null;
      if(!state)return;
      if(data.mode==='play'){open(null);five=false}
      if(state.phase==='end'){open('result');if(state.winner===0&&!table.getView().prefs.muted)services.audio?.play?.('win',1,1)}
      else if(data.mode==='peek'&&data.who===0)open('peek');
      const reduced=table.getView().prefs.reduced;
      if(data.mode==='play'&&!reduced&&plane.pile&&plane.seats?.[data.who]){
        const source=centered(plane.seats[data.who],36,50),dst=plane.discard??centered(plane.arena,65,90);
        const current=new Set(state.p[0].h.map(c=>c.id));
        const removed=data.who===0?(plane.handCards??[]).filter(({c})=>!current.has(c.id)):[];
        const started=now(),used=new Set(),landingTypes=data.faces??[];
        const configured=table.getView().prefs.speed,speed=configured===.5?1:configured;
        const timing=planFlight({mode:'play',speed,count:landingTypes.length,beat:rules.interval(state,speed,true)});
        landingTypes.forEach((type,j)=>{
          const src=removed.find(({c})=>c.type===type&&!used.has(c.id));
          if(src)used.add(src.c.id);
          const pose=release&&src&&src.c.id===release.id?release:null;
          const dx=j-(landingTypes.length-1)/2,{duration,delay}=timing.times[j];
          const seatBox=box=>R(box.x+dx*9,box.y+j*2,box.width,box.height);
          // The waiting/hint layout can move the live discard between release
          // and the first frame. The traveller and resting face must agree.
          const toAt=()=>table.getView().state?.face?.num===data.num&&plane.discard?seatBox(plane.discard):null;
          fx.emit('play',started+delay,{duration,from:pose?.rect??src?.rect??source,fromAngle:pose?.angle??src?.angle??0,
            to:seatBox(dst),toAt,toAngle:dx*.08,grounded:!!src,card:{type}});
        });
        if(timing.end)publicFlight={num:data.num,until:started+timing.end};
      }
      if(data.mode==='draw'&&!reduced&&plane.pile&&plane.seats?.[data.who]){
        const started=now();
        if(data.who===0&&plane.hand){
          const prior=new Set((plane.handCards??[]).map(({c})=>c.id)),fresh=state.p[0].h.find(c=>!prior.has(c.id));
          if(fresh){
            // Keep a same-size anonymous placeholder until the draw contacts the rail.
            const rack=sortHand(state.p[0].h).map(c=>c.id===fresh.id?{id:c.id}:c);
            const computed=layoutHandRail(plane.hand,rack,{viewportWidth:bounds.width,viewportHeight:bounds.height,offset:handScroll});
            const foot=computed.cells.find(({c})=>c.id===fresh.id);
            let to=foot?.rect??centered(plane.hand,42,59);
            if(foot&&(to.x<plane.hand.x||to.x+to.width>plane.hand.x+plane.hand.width)){
              const next=cap(handScroll+to.x-plane.hand.x-8,0,computed.max);
              to={...to,x:to.x+handScroll-next};handScroll=next;
            }
            inbound={id:fresh.id,start:started,land:started+260,end:started+600};
            fx.emit('draw',started,{from:plane.pile,to,back:true,duration:260});
          }else fx.emit('draw',started,{from:plane.pile,to:centered(plane.hand,42,59),back:true});
        }else fx.emit('draw',started,{from:plane.pile,to:centered(plane.seats[data.who],42,59),back:true});
      }
      if(['out','defuse','nope','shuffle','peek','insert','catomic'].includes(data.mode)&&plane.arena)fx.emit(data.mode,now(),{rect:centered(plane.arena,105,81)});
      if(data.mode==='defuse'&&state.actor===0)insertAt=Math.floor(state.deck.length/2);
      if(data.mode==='out'&&data.who===0&&state.phase!=='end')toast={message:'你已出局，可以继续观战。',until:now()+3000};
      if(data.mode==='draw'&&state.face?.faces?.includes('bottom')&&plane.pile)fx.emit('bottom',now(),{rect:plane.pile});
      flash={text:data.text,until:now()+2800};
    }
    invalidate();
  }
  function open(name){
    if(overlay!==name){overlay=name;overlayScroll=0;overview=null;}
    table.pause(!!name&&!['result','recap','emote'].includes(name));
    invalidate();
  }
  function add(rect,id,fn,extra={}){zones.push({rect,id,onTap:fn,...extra})}
  function btn(rect,id,label,fn,opts={}){
    drawButton(ctx,rect,{label,variant:opts.variant??'secondary',pressed:input.state.pressedId===id,...opts});
    if(!opts.disabled)add(rect,id,fn);
  }
  function card(rect,card,{back=false,selected=false,angle=0,indexOnly=false,pressed=false,exposedWidth,pivot,lift=0,scale=1}={}){
    const type=card?.type;
    const art=rules.C[type]?.art;
    const image=back?media.imageFor('back'):typeof art==='number'?media.imageFor('cards',art):null;
    const icon=!back&&type?media.imageFor('cardIcons',type):null;
    drawCard(ctx,rect,{type,image,icon,back,backImage:back?image:undefined,selected,angle,indexOnly,pressed,exposedWidth,pivot,lift,scale});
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
    metrics={...tableMetrics(adapter),...m};
    bounds={...(services.prepareCanvas?.(metrics)??computeLayout(metrics)),nativeMenuExpected:!!metrics.nativeMenuExpected};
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
  function drawHand(view,r,s){
    const hand=sortHand(s.p[0]?.h??[]);
    if(!hand.length){
      if(view.viewReady)write(ctx,s.p[0]?.alive?'手里没牌了，轮到时直接摸牌。':'已出局，可观战至最后一位胜出。',r,{size:13,color:'#c3d0cd'});
      return {max:0,dense:false,n:0};
    }
    // During opening layout anonymous slots, not the still-concealed card types.
    const at=now(),concealed=inbound&&at<inbound.land?inbound.id:null;
    const presented=hand.map(c=>c.id===concealed||view.dealShown?{id:c.id}:c);
    const rail=layoutHandRail(r,presented,{viewportWidth:bounds.width,viewportHeight:bounds.height,selected:view.selected,offset:handScroll});
    handScroll=rail.scroll;plane.handCards=rail.cells;
    ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.width,r.height);ctx.clip();
    let drag;
    rail.cells.forEach(({c,chosen,rect,angle,hit,exposed})=>{
      if(rect.x+rect.width<r.x||rect.x>r.x+r.width)return;
      if(!c.type){box(ctx,rect,'#1a494590','#a7c5a6a8',7);return}
      const visual=input.state.drag;
      if(visual?.id==='hand-'+c.id)drag={rect:{...rect,x:rect.x+visual.dx,y:rect.y+visual.dy},card:c,angle:visual.angle};
      else {
        let faceRect=rect;
        if(inbound?.id===c.id&&at>=inbound.land&&at<inbound.end){
          const t=(at-inbound.land)/(inbound.end-inbound.land),v=t<.6?t/.6:(t-.6)/.4;
          const lift=t<.6?-18+22*v:4*(1-v),scale=t<.6?1.1-.13*v:.97+.03*v;
          faceRect=R(rect.x-(scale-1)*rect.width/2,rect.y+lift,rect.width*scale,rect.height*scale);
        }
        card(faceRect,c,{angle,selected:chosen,pivot:rail.dense ? .5 : .85,exposedWidth:!chosen&&exposed<rail.width*.85?exposed:undefined,pressed:input.state.pressedId==='hand-'+c.id});
      }
      // Source ordering makes the right-hand card win overlaps, exactly like CSS paint.
      const left=Math.max(r.x,hit.x),right=Math.min(r.x+r.width,hit.x+hit.width),top=Math.max(r.y,hit.y),low=Math.min(r.y+r.height,hit.y+hit.height);
      if(right<=left||low<=top||!view.viewReady)return;
      add(R(left,top,right-left,low-top),'hand-'+c.id,()=>{
        if(view.canAct&&s.phase==='favor'){table.act('give',{cardId:c.id});return}
        table.toggle(c.id,{five});
      },{
        kind:'card',axis:'x',scrollOffset:()=>handScroll,scrollMax:()=>rail.max,onScroll:v=>{handScroll=v;invalidate()},
        onLongPress:()=>show(c.type),
        onSwipe:e=>{
          if(!view.canAct||s.phase!=='turn'||!inside(plane.arena,e.x,e.y))return view.prefs.reduced?true:false;
          if(!view.selected.includes(c.id))table.toggle(c.id,{five});
          const drag=input.state.drag,key=table.selectionKey();
          if(!view.prefs.reduced&&drag?.id==='hand-'+c.id&&key&&!rules.needsTarget(key)){
            releasePose={id:c.id,roundId:view.roundId,rect:R(rect.x+drag.dx,rect.y+drag.dy,rect.width,rect.height),
              angle:drag.angle,until:now()+900};
          }
          if(attempt())return true;
          releasePose=null;
          return view.prefs.reduced?true:false;
        }
      });
    });
    ctx.restore();
    if(drag)card(drag.rect,drag.card,{selected:true,angle:drag.angle,pivot:.5});
    return {...rail,n:hand.length};
  }
  function drawStickerBubble(face,who){
    if(!face||face.until<=now())return;
    const style=face.id?'sticker':'line',img=face.id?media.imageFor('emotes',face.id):null;
    const labelWidth=ctx.measureText?.(face.text)?.width??face.text.length*13;
    const width=cap(labelWidth+(face.id?55:16),56,160),height=style==='sticker'?48:23;
    const boundsX=bounds.safe.x+4,boundsR=bounds.safe.x+bounds.safe.width-4;
    const offset=who===0?plane.self.x:plane.seats[who]?.x+(plane.seats[who]?.width??0)/2-width/2;
    if(!Number.isFinite(offset))return;
    const anchor=who===0?plane.bar.y-height:plane.seats[who].y+plane.seats[who].height;
    const r=R(cap(offset,boundsX,boundsR-width),anchor,width,height);
    const life=2200,progress=cap((life-(face.until-now()))/life,0,1);
    ctx.save();
    if(!table.getView().prefs.reduced){
      ctx.globalAlpha=progress<.06?progress/.06:progress>.88?(1-progress)/.12:1;
      ctx.translate(0,progress<.06?7*(1-progress/.06):progress>.88?-6*((progress-.88)/.12):0);
    }
    box(ctx,r,'#fff1cc','#231917',13,2);
    if(img)ctx.drawImage(img,r.x+3,r.y+2,44,44);
    write(ctx,face.text,R(r.x+(face.id?50:6),r.y,r.width-(face.id?56:12),r.height),{size:13,color:'#342019',align:'left'});
    ctx.restore();
  }
  function drawFaces(){
    const anchor=plane.self, width=Math.min(238,bounds.safe.width-14), gap=0,pad=5;
    const item=(width-2*pad-gap*2)/3,itemH=78;
    const r=R(anchor.x,Math.max(bounds.safe.y+8,plane.bar.y-3*itemH-2*pad),width,3*itemH+2*pad);
    // A dismiss region captures outside presses while choosing but never dims the table.
    zones=[];add(bounds.safe,'faces-dismiss',()=>open(null));
    ctx.save();ctx.shadowColor='#180e0bab';ctx.shadowBlur=16;ctx.shadowOffsetY=4;
    box(ctx,r,'#32251d',null,13);ctx.restore();
    add(r,'faces-panel',()=>{});
    Object.entries(brain.faces).forEach(([id,caption],i)=>{
      const row=Math.floor(i/3),col=i%3,itemRect=R(r.x+pad+col*(item+gap),r.y+pad+row*itemH,item,itemH);
      if(input.state.pressedId==='emote-'+id)box(ctx,itemRect,'#674530',null,9);
      const img=media.imageFor('emotes',id);
      if(img)ctx.drawImage(img,itemRect.x+(item-52)/2,itemRect.y+4,52,52);
      write(ctx,caption,R(itemRect.x,itemRect.y+54,item,19),{size:13,color:'#fff1cd'});
      add(itemRect,'emote-'+id,()=>{table.useEmote(id);open(null)});
    });
    add(plane.face,'faces',()=>open(null));
  }
  function playhead(view,s,stateText){
    if(!view.viewReady)return '逐席发牌中';
    if(view.locked)return '正在同步你的操作…';
    if(!s.p[0].alive&&s.phase!=='end')return '你已出局，观战中';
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
    const {state:s}=view,b=bounds;
    const target=overlay==='target'&&!!table.selectionKey();
    const selected=s?table.selectionKey():null,cs=s?.p[0]?.h.filter(c=>view.selected.includes(c.id))??[];
    const showHint=!!s&&(!view.viewReady||view.canAct&&(s.turn===1||cs.length||five||s.p[0].known?.length||target||s.phase!=='turn'));
    const wait=!!s&&view.viewReady&&!view.canAct&&s.phase!=='end';
    const p=tableChrome(b,{hint:showHint,wait,target});
    const full=R(0,0,b.width,b.height);paintTableBackground(ctx,media.imageFor('bgTable'),full);
    const {stage,header:h,opponents:op,hand,bar,commands:action}=p;
    const topIcons=[['history',()=>open('history')],['menu',()=>open('menu')]];
    topIcons.forEach(([id,fn],i)=>{
      const hit=R(h.x+h.width-(2-i)*44,h.y,44,44),circle=centered(hit,38,38);
      box(ctx,circle,'#20180fab','#ffe6ae66',19,1);
      glyph(ctx,id,hit.x+22,hit.y+22,21);
      add(hit,id,fn);
    });
    if(view.mode==='online'&&view.room?.code)btn(R(h.x,h.y,78,44),'room',view.room.code,()=>open('room'),{variant:'ghost',visualHeight:30});
    else if(view.prefs.speed!==1)btn(R(h.x,h.y,56,44),'speed',view.prefs.speed+'×',()=>open('speed'),{variant:'ghost',visualHeight:30});
    if(!s){write(ctx,'正在同步房间牌局…',stage,{size:16});return}
    const live=s.phase!=='end'&&view.viewReady;
    const seats=[hand],active=s.phase==='favor'?s.pending.target:s.actor,others=s.p.slice(1);
    const portrait=Math.min(p.portrait,s.n>5?Math.min(.088*b.width,.0565*b.height,51):55);
    others.forEach((player,i)=>{
      const stride=op.width/others.length,slot=Math.min(stride,90),x=op.x+stride*(i+.5)-slot/2;
      const middle=(others.length-1)/2,dist=others.length>2?Math.abs(i-middle)/Math.max(1,middle):0;
      const isActive=live&&player.alive&&active===i+1;
      const r=R(x,op.y+Math.round(dist*dist*(others.length>4?9:6))-(isActive?3:0),slot,portrait+31);seats[i+1]=r;
      const em=view.emote?.seat===i+1&&view.emote.until>now()?view.emote:null;
      drawAvatar(ctx,r,{image:media.imageFor('avatars',player.avatar??i+1),label:player.name,count:view.dealShown?.[i+1]??player.h.length,
        bombs:player.defusedCount||0,active:isActive,dead:!player.alive,bubble:isActive&&!em?'思考中…':null,bubbleTone:'thinking',
        portraitSize:portrait,due:player.alive&&isActive?s.due:0});
    });
    const pileWidth=Math.max(39,Math.min(stage.height<=340?168:153,stage.width*.29,stage.height<=340?(stage.height-80)*.68:(stage.height-42)*.62));
    const pileHeight=pileWidth*1.455,gap=cap(stage.width*.095,26,108),playing=view.viewReady;
    const pairWidth=playing?pileWidth*2+gap:pileWidth;
    const left=stage.x+(stage.width-pairWidth)/2,py=stage.y+(stage.height-pileHeight)/2;
    const pile=R(left,py,pileWidth,pileHeight),discardR=R(left+pileWidth+gap,py,pileWidth,pileHeight);
    const self=R(bar.x+1,bar.y+(bar.height-26)/2,26,26),face=R(self.x+26,bar.y+(bar.height-44)/2,44,44);
    plane={arena:stage,pile,discard:discardR,seats,hand,self,face,bar};
    const quenched=s.phase==='defuse'&&s.actor===0;
    if(!quenched){
      const gapDepth=Math.max(1,Math.min(6,Math.ceil(s.deck.length/10)));
      for(let j=gapDepth;j>0;j--)box(ctx,R(pile.x+j*.40,pile.y+j*1.06,pile.width,pile.height),j%2?'#e6d0a4':'#342b33','#231917',10);
      if(view.canAct&&s.phase==='turn')box(ctx,R(pile.x-2,pile.y-2,pile.width+4,pile.height+4),null,'#ffe08a99',14,2);
      card(centered(pile,pile.width*.97,pile.height*.97),null,{back:true,angle:-2.4*CARD_PI,pivot:.5});
      if(view.canAct&&s.phase==='turn'&&!target)add(pile,'pile',()=>table.act('draw'));
      const count=s.deck.length,bombs=Math.max(0,s.p.filter(x=>x.alive).length-1-Number(s.phase==='defuse'));
      const pct=count?Math.round(100*bombs/count):0,heat=pct>=30?3:pct>=15?2:pct>0?1:0;
      const ownTop=s.p[0].known?.[0]?.type,caption=ownTop==='bomb'?'牌顶必雷 · 100%':ownTop?'牌顶安全 · 堆内 '+pct+'%':bombs+'/'+count+' · '+pct+'%';
      const labelWidth=Math.max(78,Math.min(136,caption.length*7+21));
      const badge=R(pile.x+(pile.width-labelWidth)/2,pile.y-23,labelWidth,18);
      box(ctx,badge,heat===3?'#9c291fdd':'#0e291e55',null,7);
      write(ctx,'🔥 '+caption,R(badge.x+2,badge.y,badge.width-10,badge.height),{size:12});
      for(let i=0;i<3;i++){ctx.fillStyle=i<heat?'#ffc568':'#344e48';ctx.fillRect(badge.x+badge.width-8+i*2,badge.y+12-(i+1)*2,1.4,2*(i+1))}
      const pill=R(pile.x+(pile.width-44)/2,pile.y+pile.height-25,44,20);
      box(ctx,pill,'#39251b','#231917',8,2);write(ctx,count+' 张',pill,{size:13});
    }else{
      write(ctx,'💥 摸到炸弹！',R(pile.x-36,pile.y+pile.height*.35,pile.width+72,32),{color:'#9af4cb',size:19});
      write(ctx,'消耗 1 张泻火 · 快把它藏回去',R(pile.x-48,pile.y+pile.height*.35+32,pile.width+96,24),{size:11});
    }
    if(playing){
      const faces=s.face?.faces??[];
      const flying=publicFlight?.num===s.face?.num&&publicFlight?.until>now();
      if(faces.length&&!flying){
        const publicCards=s.discard.slice(0,-faces.length).slice(-3);
        publicCards.forEach((c,i)=>{ctx.save();ctx.globalAlpha=.62;card(R(discardR.x+(i-1)*4,discardR.y+i*2,discardR.width,discardR.height),c,{angle:(i-1)*.08});ctx.restore()});
        faces.slice(0,5).forEach((type,j)=>card(R(discardR.x+(j-(faces.length-1)/2)*9,discardR.y+j*2,discardR.width,discardR.height),{type},{angle:(j-(faces.length-1)/2)*.08}));
        const mode=s.face.mode,high=['nope','defuse','out','attack'].includes(mode)||
          mode==='play'&&([2,3].includes(faces.length)||['attack','target','catomic','swap_hand'].includes(faces[0]));
        if(high&&s.event?.num===s.face.num&&flash?.until-1200>now()){
          const badge=R(discardR.x-4,discardR.y+discardR.height+8,discardR.width+8,24);
          box(ctx,badge,'#123338f0','#ffd98a77',12);
          write(ctx,label(s,s.face.who)+(mode==='play'?' 出牌':' '+(EVENTS[mode]??'')),badge,{size:12});
        }
      }else if(!flying){
        const dragging=!!input.state.drag;
        const cx=discardR.x+discardR.width/2,cy=discardR.y+discardR.height/2;
        const shade=ctx.createRadialGradient?.(cx,cy,0,cx,cy,discardR.width*.75);
        shade?.addColorStop(0,'#ffd98a0c');shade?.addColorStop(1,'#09262938');
        ctx.save();ctx.setLineDash?.([5,4]);box(ctx,discardR,shade??'#09262938',dragging?'#ffd98a90':'#ffd98a40',14,2);ctx.restore();
        if(!dragging)glyph(ctx,'paw',cx,cy-12,discardR.width*.32);
        write(ctx,dragging?'松手出牌':'出牌区',R(discardR.x,cy+(dragging?-9:7),discardR.width,21),{size:13,color:'#d8eadf99'});
      }
    }
    if(target&&p.rail)drawTargetRail(view,p.rail,s);
    // Own avatar, standalone wink icon, centered action/turn; crowded-hands expand is the sole right affordance.
    drawAvatar(ctx,self,{image:media.imageFor('avatars',s.p[0]?.avatar??0),active:live&&active===0,portraitSize:26,due:live&&active===0?s.due:0});
    if(s.p[0].alive&&live&&!/reconnect|offline|disconnect|error/i.test(view.status)){
      glyph(ctx,'faces',face.x+22,face.y+22,28,overlay==='emote');
      add(face,'faces',()=>open(overlay==='emote'?null:'emote'));
    }
    let main=playhead(view,s);
    if(view.viewReady&&view.canAct&&s.phase==='turn'&&!target)main=s.turn===1&&s.serial===1?'你先手':'你的回合';
    if(target)main='请选择对手';
    write(ctx,main,R(bar.x+68,bar.y,Math.max(0,bar.width-136),bar.height),{size:cap(.036*b.width,13,15),color:view.canAct?'#ffda82':'#b9e7d0',weight:870});
    const buttonInset=8,insideW=action.width-2*buttonInset,small=(insideW-16)/3.89,center=small*1.89,cy=action.y+(action.height-44)/2;
    const a=[R(action.x+buttonInset,cy,small,44),R(action.x+buttonInset+small+8,cy,center,44),R(action.x+buttonInset+small+center+16,cy,small,44)];
    const ghost={variant:'ghost',visualHeight:32},mint={variant:'cool',fontSize:cap(.038*b.width,14,16)};
    if(!view.viewReady)btn(a[1],'skip-deal','跳过发牌',()=>table.skipDeal(),ghost);
    else if(target){
      btn(a[0],'target-back','返回选牌',()=>open(null),ghost);
      const mustName=selected==='triple'&&!view.requested;
      if(view.target!==null)btn(a[1],'target-confirm',mustName?'选择牌名':'确认出牌',()=>{if(mustName)open('wanted');else if(table.playSelection())open(null)},{variant:'primary'});
    }else if(s.phase==='reaction'&&view.canAct){
      const timer=view.mode==='online'?' '+Math.ceil(table.reactionLeft()/1000)+'s':'';
      btn(a[0],'pass','放行'+timer,()=>table.act('react',{stop:false}),ghost);
      btn(a[1],'nope','否决',()=>table.act('react',{stop:true}),{variant:'hot'});
    }else if(s.phase==='turn'&&view.canAct){
      if(cs.length||five)btn(a[0],'clear','取消',()=>{five=false;table.clearChoice()},ghost);
      else if(new Set(s.p[0].h.map(c=>c.type)).size>=5&&table.reclaimOptions().length)btn(a[0],'five','凑五种',()=>{five=true;table.clearChoice()},ghost);
      if(selected)btn(a[1],'play','出牌'+(cs.length>1?' ×'+cs.length:''),()=>attempt(),{variant:'primary'});
      btn(a[selected?2:1],'draw','摸牌',()=>table.act('draw'),mint);
    }else if(s.phase==='end')btn(a[1],'result','结算',()=>open('result'),{variant:'primary'});
    if(showHint&&p.hint.height){
      let hint=!view.viewReady?'每个座位轮流发一张':target?(view.target===null?'在头像下方点选对手':rules.name(selected)+' → '+label(s,view.target)+' · 确认后才会打出'):five?'已选 '+cs.length+'/5 · 五张牌名都不同':
        cs.length?(selected?rules.name(selected)+' · '+(rules.C[selected]?.hint??rules.combos[selected]?.hint??''):rules.name(cs[0].type)+' · 当前组合不能出'):
        s.p[0].known?.length?'牌顶已知 '+s.p[0].known.length+' 张 · 点此查看':'上滑甩牌直接出 · 点牌也能选 · 不出就摸牌';
      const hintBox=cs.length?R(p.hint.x,p.hint.y,p.hint.width-78,p.hint.height):p.hint;
      write(ctx,hint,hintBox,{size:cap(.029*b.width,11,12.5),color:'#dac6af',weight:740});
      if(cs.length&&!target)btn(R(p.hint.x+p.hint.width-75,p.hint.y-4,75,44),'inspect','牌面说明',()=>show(cs[0].type),ghost);
      else if(s.p[0].known?.length&&!target)add(p.hint,'peek',()=>open('peek'));
    }
    const rail=drawHand(view,hand,s);
    if((rail?.max>0||rail?.dense)&&view.viewReady)btn(R(bar.x+bar.width-80,bar.y+(bar.height-44)/2,80,44),'expand','展开 '+rail.n+' 张',()=>open('hand'),ghost);
    if(flash?.until>now()&&s.phase!=='turn'&&flash.text)write(ctx,flash.text,R(stage.x+10,stage.y+stage.height-23,stage.width-20,22),{size:11,color:'#f3ddab'});
    if(!target)drawStickerBubble(view.emote,view.emote?.seat);
  }
  function drawTargetRail(view,rail,s){
    const targets=table.allowedTargets(table.selectionKey());
    const gap=5,w=Math.max(49,Math.min(176,(rail.width-gap*(targets.length-1))/Math.max(1,targets.length)));
    const total=targets.length*(w+gap)-gap,max=Math.max(0,total-rail.width),anchor=rail.x+Math.max(0,(rail.width-total)/2);
    const swipe={kind:'scroll',axis:'x',scrollOffset:()=>overlayScroll,scrollMax:()=>max,onScroll:v=>{overlayScroll=v;invalidate()}};
    ctx.save();ctx.beginPath();ctx.rect(rail.x,rail.y,rail.width,rail.height);ctx.clip();
    targets.forEach((seat,i)=>{
      const r=R(anchor+i*(w+gap)-overlayScroll,rail.y,w,44),left=Math.max(r.x,rail.x),right=Math.min(r.x+w,rail.x+rail.width);
      if(right<=left)return;
      drawButton(ctx,r,{label:label(s,seat),selected:view.target===seat,variant:'tab',fontSize:13});
      add(R(left,r.y,right-left,r.height),'target-'+seat,()=>table.pickTarget(seat),swipe);
    });
    ctx.restore();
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
  function drawWebSheet(view,name){
    const {state:s}=view,safe=bounds.safe,isDetail=name==='detail',history=name==='history',settlement=name==='result',solo=view.mode==='solo';
    const w=Math.min(470,Math.round(bounds.width*.94),safe.width-14);
    const standardInset=cap(Math.round(bounds.width*.045)+1,14,24),inX=settlement?Math.max(19,standardInset):standardInset;
    const rows=history?(s.log??[]).filter(e=>e.mode==='deal'||Object.hasOwn(EVENTS,e.mode)):null;
    const hasRecap=settlement&&(solo||s.p.some((p,i)=>i>0&&p.kind==='bot'))&&table.recap().length>0;
    const result=settlement?resultLayout(ctx,s,w-2*inX,hasRecap):null;
    const ideal=isDetail?650:history?260+57*rows.length:result?result.panelHeight:solo?685:544;
    const height=Math.min(ideal,Math.floor(bounds.height*.90),safe.height-14);
    const center=centered(safe,w,height),capRect=bounds.capsule;
    // Result follows the Web's viewport center when its complete panel fits
    // the native safe bounds; otherwise retain normal safe-area centering.
    if(settlement)center.y=cap((bounds.height-height)/2,safe.y+5,safe.y+safe.height-height-5);
    const native=bounds.nativeMenuExpected||capRect||safe.y>=12;
    const guard=native&&bounds.width<=bounds.height?Math.max(86,(capRect?.y??0)+(capRect?.height??0)+8):safe.y;
    const y=Math.max(center.y,Math.min(guard,safe.y+safe.height-168));
    const h=Math.min(height,safe.y+safe.height-y-5);
    const panel=R(center.x,y,w,h),head=R(panel.x,panel.y,w,58);
    const close=R(panel.x+w-54,panel.y+7,44,44);
    const title=isDetail?rules.name(overview):history?'第 '+s.turn+' 回合 · '+s.p.filter(p=>p.alive).length+' 人在场':
      settlement?(s.winner===0?'今晚你守住了夜市！':'本局结束'):solo?'牌桌菜单':'好友房 · '+(view.room?.code??'');
    const backdrop=R(0,0,bounds.width,bounds.height);
    ctx.fillStyle='#090e20b8';ctx.fillRect(0,0,bounds.width,bounds.height);
    box(ctx,R(panel.x-4,panel.y+7,w+8,h+4),'#68371c','#251912',25,3);
    const grad=ctx.createLinearGradient?.(panel.x,panel.y,panel.x+w,panel.y+h);
    grad?.addColorStop(0,'#274a3b');grad?.addColorStop(1,'#15291f');
    box(ctx,R(panel.x-3,panel.y-3,w+6,h+6),'#d2954c','#251912',25,3);
    box(ctx,panel,grad??'#20372b','#231917',22,2);
    ctx.save();ctx.beginPath();ctx.rect(head.x+1,head.y+1,head.width-2,58);ctx.clip();
    const wood=ctx.createLinearGradient?.(0,head.y,0,head.y+58);
    wood?.addColorStop(0,'#4a3427');wood?.addColorStop(1,'#32251d');
    box(ctx,R(head.x,head.y,w,h),wood??'#493527','#231917',22,2);ctx.restore();
    ctx.fillStyle='#231917';ctx.fillRect(head.x+1,head.y+57,w-2,2);
    write(ctx,title,R(head.x+inX,head.y,w-82,58),{align:'left',color:'#ffde94',size:20,weight:950});
    box(ctx,centered(close,40,40),'#493529','#231917',20,2);write(ctx,'×',close,{size:23});
    const closeIt=()=>open(null);
    add(backdrop,'modal-background',e=>{if(!inside(panel,e.x,e.y))closeIt()});
    add(panel,'modal-interior',()=>{});
    add(close,'modal-close',closeIt);
    const meter=R(panel.x+inX,panel.y+77,w-2*inX,h-77-(settlement?10:history?18:75));
    const footer=R(meter.x,panel.y+h-68,meter.width,44);
    const action=(id,label,fn,opts)=>btn(footer,id,label,fn,opts);
    const baseColor='#ebeedf',muted='#b8c5ce';
    function wrap(value,x,y,width,{size=14,color=baseColor,line=22,align='left'}={}){
      const lines=[];let word='';
      ctx.save();ctx.font='700 '+size+'px sans-serif';
      for(const ch of String(value??'')){
        if(word&&(ctx.measureText?.(word+ch)?.width??(word.length+1)*size)>width){lines.push(word);word=ch}
        else word+=ch;
      }
      ctx.restore();
      if(word)lines.push(word);
      lines.forEach((msg,i)=>write(ctx,msg,R(x,y+i*line,width,line),{size,color,align}));
      return lines.length*line;
    }
    function scroll(height,paint){
      const max=Math.max(0,height-meter.height),offset=cap(overlayScroll,0,max);
      const behavior={kind:'scroll',axis:'y',scrollMax:()=>max,scrollOffset:()=>overlayScroll,onScroll:value=>{overlayScroll=value;invalidate()}};
      add(meter,'modal-scroll',()=>{},behavior);
      const rect=(x,y,width,height)=>R(meter.x+x,meter.y+y-offset,width,height);
      const hit=(r,id,fn,extra={})=>{
        const y=Math.max(r.y,meter.y),end=Math.min(r.y+r.height,meter.y+meter.height);
        if(end-y>=20)add(R(r.x,y,r.width,end-y),id,fn,{...behavior,...extra});
      };
      const button=(r,id,label,fn,opts={})=>{
        drawButton(ctx,r,{label,pressed:input.state.pressedId===id,...opts});
        if(!opts.disabled)hit(r,id,fn);
      };
      ctx.save();ctx.beginPath();ctx.rect(meter.x,meter.y,meter.width,meter.height);ctx.clip();
      paint(rect,hit,button);ctx.restore();
    }
    if(isDetail){
      const type=overview,c=rules.C[type];
      if(!c)return;
      const art=Math.min(244,.32*bounds.height,Math.max(110,(h-265)/ratio),meter.width-14),artH=art*ratio;
      scroll(artH+144,(rect)=>{
        card(rect((meter.width-art)/2,7,art,artH),{type},{angle:2*CARD_PI,pivot:.5});
        const body=rect(1,artH+24,meter.width-2,0);
        const tagline=QUIPS[type];
        let y=body.y;
        if(tagline)y+=wrap('“'+tagline+'”',body.x,y,body.width,{size:16,color:'#ffd683',align:'center',line:23})+11;
        y+=wrap(c.note,body.x,y,body.width)+9;
        const extra=type==='bomb'?'牌顶、牌底都有可能遇到。':type==='defuse'?'保留至少一张更安全。同名牌也能用来组对子。':
          type==='wild'||rules.cats.includes(type)?'对子随机拿一张，三张可以点名索取。':'同名的两张或三张还能打组合，不再执行原有效果。';
        wrap(extra,body.x,y,body.width,{size:12,color:muted,line:18});
      });
      action('close','知道了',closeIt,{variant:'cool'});
    }else if(history){
      scroll(163+57*rows.length,(rect)=>{
        const awarded=new Set(s.stamps??[]),stampW=Math.min(74,(meter.width-19)/4);
        write(ctx,'今夜集章 · '+awarded.size+'/4',rect(0,-2,meter.width,23),{align:'left',color:'#ffde94',size:16});
        const pict=['盾','×','叠','冠'];
        Object.entries(STAMPS).forEach(([key,title],i)=>{
          const chip=rect(i*(meter.width-stampW)/3,36,stampW,stampW),earned=awarded.has(key),ink=earned?'#ffce78':'#a5afb5';
          ctx.save();ctx.setLineDash?.([3,3]);box(ctx,chip,earned?'#ffdf9522':null,earned?'#ffe495':'#b9c1c463',stampW/2,earned?2:1);ctx.restore();
          write(ctx,pict[i],R(chip.x,chip.y+stampW*.19,stampW,stampW*.29),{size:18,color:ink});
          write(ctx,title,R(chip.x,chip.y+stampW*.52,stampW,stampW*.28),{size:13,color:ink});
        });
        write(ctx,'从最新到最早 · 摸到炸弹与否决已高亮标出。',rect(0,119,meter.width,19),{size:12,align:'left',color:muted});
        rows.forEach((event,i)=>{
          const row=rect(0,163+i*57,meter.width,57);
          if(row.y>meter.y+meter.height||row.y+row.height<meter.y)return;
          const mode=event.mode,out=mode==='out',quench=mode==='defuse',nope=mode==='nope';
          if(out||quench||nope)box(ctx,row,out?'#7f19297a':quench?'#97521f63':'#48306168',null,9);
          ctx.fillStyle='#fff2c627';ctx.fillRect(row.x,row.y,row.width,1);
          const last=event.faces?.at(-1),a=rules.C[last]?.art,avatar=media.imageFor('avatars',s.p[event.who]?.avatar??event.who??0);
          const img=!out&&!quench&&Number.isInteger(a)?media.imageFor('cards',a):avatar;
          if(img)ctx.drawImage(img,row.x,row.y+10,36,36);
          const played=event.faces?.map(rules.name).join('、');
          const caption=mode==='deal'?s.n+' 人入座，'+(s.n-1)+' 张炸弹已混入牌库':
            out?label(s,event.who)+' 触雷出局':quench?label(s,event.who)+' 踩雷 · 耗 1 张泻火':nope?label(s,event.who)+' 否决':
              label(s,event.who)+' · '+EVENTS[mode]+(played?' · '+played:'');
          write(ctx,caption,R(row.x+45,row.y,row.width-76,57),{size:13,align:'left',color:baseColor});
          write(ctx,'#'+event.turn,R(row.x+row.width-30,row.y,30,57),{size:11,color:'#b9ccb9'});
        });
      });
    }else if(settlement){
      const awarded=new Set(s.stamps??[]),win=s.winner===0;
      scroll(result.bodyHeight,(rect,hit,button)=>{
        const art=rect(0,0,result.art,result.art),mid=art.width/2,textX=art.width+16;
        const picture=media.imageFor('cards',win?18:19);
        ctx.save();ctx.translate(art.x+mid,art.y+mid);ctx.rotate(-3*CARD_PI);
        const frame=R(-mid,-mid,art.width,art.height),radius=art.width*.20;
        ctx.save();box(ctx,frame,'#47382e',null,radius);ctx.clip();
        if(picture)ctx.drawImage(picture,frame.x,frame.y,frame.width,frame.height);
        ctx.restore();box(ctx,frame,null,'#f0ca86',radius,2);ctx.restore();
        const titleTop=(art.height-74)/2;
        const meta=rect(textX,titleTop,meter.width-textX,27);
        write(ctx,label(s,s.winner)+'获胜',meta,{size:19,color:'#ffde94',align:'left',weight:950});
        write(ctx,s.n+' 人局 · '+s.turn+' 回合',rect(textX,titleTop+31,meter.width-textX,20),{size:14,color:baseColor,align:'left'});
        write(ctx,'你排第 '+rank(s)+' 名',rect(textX,titleTop+53,meter.width-textX,20),{size:14,color:baseColor,align:'left'});
        result.rows.forEach((row,i)=>row.items.forEach(({medal,x,width})=>
          write(ctx,medal,rect((meter.width-row.width)/2+x,result.medals+19*i,width,19),{size:12,color:baseColor,align:'left'})));
        write(ctx,'今夜集章 · '+awarded.size+'/4',rect(0,result.stampLabel,meter.width,25),{size:16,align:'left',color:'#ffde94'});
        Object.entries(STAMPS).forEach(([key,title],i)=>{
          const chip=rect(i*(meter.width-result.stamp)/3,result.stamps,result.stamp,result.stamp),earned=awarded.has(key);
          const ink=earned?'#ffce78':'#a5afb5',cx=chip.x+chip.width/2,cy=chip.y+chip.height/2;
          ctx.save();ctx.translate(cx,cy);if(earned)ctx.rotate(-6*CARD_PI);
          const round=R(-chip.width/2,-chip.height/2,chip.width,chip.height);
          ctx.setLineDash?.([3,3]);box(ctx,round,earned?'#ffdf9522':null,earned?'#ffe495':'#b9c1c463',chip.width/2,earned?2:1);
          ctx.setLineDash?.([]);
          if(earned)box(ctx,inset(round,3),null,'#dd9667',chip.width/2-3,1);
          stampGlyph(ctx,key,0,-9,ink);
          write(ctx,title,R(round.x,5,round.width,20),{size:13,color:ink});ctx.restore();
        });
        if(hasRecap)button(rect(0,result.recap,meter.width,44),'recap','查看 AI 公开行动复盘',()=>open('recap'),{variant:'cool'});
        const choiceW=(meter.width-10)/2,again=()=>{if(table.finalAction('again'))open(null)};
        const choices=solo?[['back','换人数',()=>lobby(view)],['again','再来一局',again]]:
          (view.room?.isHost?[['room','返回房间',()=>table.finalAction('lobby')],['again','再来一局',again]]:
            [['back','返回牌桌',closeIt],['wait','等待房主',()=>{},true]]);
        choices.forEach(([id,txt,fn,disabled=false],i)=>button(rect(i*(choiceW+10),result.actions,choiceW,44),id,txt,fn,
          {variant:i&&!disabled?'primary':'ghost',disabled,visualHeight:44}));
        write(ctx,'查看本局牌谱',rect(0,result.history,meter.width,22),{size:14,color:'#edd28f'});
        hit(rect((meter.width-112)/2,result.history-11,112,44),'history',()=>open('history'));
      });
    }else{
      const cols=(meter.width-9)/2, audio=services.audio;
      scroll(solo?529:420,(rect,hit,button)=>{
        const wood={variant:'secondary'},mutedVariant={variant:'ghost'};
        const defs=[
          ['menu-codex','卡牌图鉴',()=>open('codex')],['menu-guide','玩法规则',()=>open('guide')],
          ['menu-history','查看牌谱',()=>open('history')]];
        if(!solo)defs.push(['menu-room','分享房号',()=>open('room')]);
        defs.forEach(([id,text,fn],i)=>button(rect(i%2*(cols+9),Math.floor(i/2)*67,cols,58),id,text,fn,wood));
        const track=solo?304:143;
        if(solo){
          button(rect(0,134,meter.width,58),'menu-ai','AI 大脑：'+(view.prefs.ai?'开':'关'),()=>table.applyPrefs({ai:!view.prefs.ai}),wood);
          write(ctx,'电脑速度',rect(0,202,meter.width,23),{align:'left',size:14,color:'#ffe199'});
          const sw=(meter.width-15)/4;
          SPEEDS.forEach((rate,i)=>button(rect(i*(sw+5),228,sw,44),'menu-speed-'+rate,rate+'×'+(rate===.5?' 慢速':''),()=>table.applyPrefs({speed:rate}),{...wood,selected:view.prefs.speed===rate}));
          write(ctx,'0.5× 放慢电脑操作，你照常出牌。',rect(0,277,meter.width,20),{size:12,color:'#bcd2cd',align:'left'});
        }
        const vol=Math.round((audio?.volume??.85)*100);
        button(rect(0,track,109,44),'menu-sound','牌桌声音 '+(view.prefs.muted?'关':'开'),()=>table.applyPrefs({muted:!view.prefs.muted}),mutedVariant);
        if(audio?.setVolume){
          const range=rect(118,track,meter.width-155,44),x=range.x+2,vw=range.width-4,y=range.y+21;
          box(ctx,R(x,y,vw,4),'#7e6b4c',null,2);box(ctx,R(x,y,vw*vol/100,4),'#ffd578',null,2);
          box(ctx,R(x+vw*vol/100-5,y-5,10,14),'#ffe297',null,5);
          const move=e=>{audio.setVolume(cap((e.x-x)/vw,0,1));invalidate()};
          hit(range,'menu-volume',move,{axis:'x',scrollMax:()=>100,scrollOffset:()=>vol,onScroll:(_,e)=>{if(e)move(e)}});
        }
        write(ctx,vol+'%',rect(meter.width-36,track,36,44),{size:12,color:'#eddfc3'});
        button(rect(0,track+45,109,44),'menu-effects','减弱动效 '+(view.prefs.reduced?'开':'关'),()=>table.applyPrefs({reduced:!view.prefs.reduced}),mutedVariant);
        write(ctx,'微信版 · 单路音轨',rect(120,track+45,meter.width-120,44),{size:12,color:muted,align:'left'});
        write(ctx,solo?'单机牌桌 · 你和 '+(s.n-1)+' 位电脑玩家。打开菜单时暂停。':'好友联机 · 切回微信会重新同步原席位。',rect(0,track+169,meter.width,25),{size:12,color:muted});
      });
      const defs=solo?[
        ['home','返回主页',()=>lobby(view),{variant:'ghost'}],
        ['seats','换人数',()=>lobby(view),{variant:'ghost'}],
        ['continue','继续牌局',closeIt,{variant:'cool'}]
      ]:[
        ['home','离开房间',()=>lobby(view),{variant:'ghost'}],['continue','继续牌局',closeIt,{variant:'cool'}]
      ];
      buttonsIn(footer,defs,{gap:10});
    }
  }
  function paintModal(view,name){
    const {state:s}=view,safe=bounds.safe, hand=s.p[0].h;
    if(['detail','menu','history','result'].includes(name)){drawWebSheet(view,name);return;}
    if(name==='codex'||name==='guide'){
      if(!overview){
        const common={onClose:()=>open('menu'),invalidate};
        overview=name==='codex'?(deps.codex??require('./codex-modal.js')).createCodexModal(common):
          (deps.guide??require('./guide-modal.js')).createGuideModal({...common,onCodex:()=>open('codex')});
      }
      overview.render(ctx,safe,media,zones);
      return;
    }
    const title={menu:'牌桌菜单',history:'本局牌谱',recap:'偷看 AI 心路复盘',peek:'你知道的牌顶',alter:'重排牌顶',defuse:'把炸弹藏回去',
      reclaim:'从弃牌堆取回一张',target:'选择出牌目标',wanted:'点名要一张牌',detail:rules.name(overview)??'牌面说明',
      hand:'我的全部手牌',emote:'给牌桌发个表情',room:'好友房 '+(view.room?.code??''),speed:'电脑速度',result:'本局结算'}[name];
    if(!title)return;
    const isForced=['alter','defuse','reclaim'].includes(name);
    const {body,footer,close,backdrop,panel}=drawModal(ctx,safe,{title,closable:!isForced,width:Math.min(safe.width-12,480),height:Math.min(safe.height-15,490),footerHeight:58});
    const closeIt=()=>{if(!isForced){if(name==='target'||name==='wanted'){table.clearChoice()}open(null)}};
    if(backdrop)add(backdrop,'modal-background',e=>{if(panel&&!inside(panel,e.x,e.y))closeIt()});
    if(panel)add(panel,'modal-interior',()=>{});
    if(close&&!isForced)add(close,'modal-close',closeIt);
    const footerRow=R(footer.x+4,footer.y+3,footer.width-8,44);
    if(name==='recap'){
      const rows=table.recap().map(e=>'第 '+e.turn+' 回合 · '+e.seat+' · '+e.action+(e.cards?.length?' · '+e.cards.join('、'):'')+(e.effect?' · '+e.effect:''));
      textList(body,['仅显示公开行动，不显示手牌、藏雷点或模型内部推理。',...(rows.length?rows:['本局尚无可复盘的公开电脑行动。'])]);
      buttonsIn(footerRow,[['close','返回结算',()=>open('result')]]);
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
    }else if(name==='room'){
      write(ctx,'把房号分享给好友，邀请下一局。',R(body.x,body.y+12,body.width,30));
      write(ctx,'好友开黑可配合微信语音通话',R(body.x,body.y+45,body.width,30),{size:12});
      buttonsIn(footerRow,[['copy','复制房号',()=>{(adapter.copyText??adapter.copyToClipboard??adapter.setClipboardData)?.(view.room.code);open(null)}],
        ['share','微信转发',()=>adapter.shareRoom?.(view.room.code,view.room.roster?.find(p=>p.isMe)?.name??'玩家'),{variant:'primary'}]]);
    }else if(name==='speed'){
      listButtons(body,SPEEDS.map(x=>({speed:x,label:x+'×'})),{columns:2,run:x=>table.applyPrefs({speed:x.speed}),select:x=>x.speed===view.prefs.speed});
      buttonsIn(footerRow,[['close','继续牌局',closeIt]]);

    }
  }
  function render(t){
    if(!ctx||!bounds||disposed)return false;
    zones=[];
    const view=table.getView(),s=view.state;
    drawBase(view);
    const active=fx.draw(ctx,now(),(rect,c,angle,back)=>card(rect,c,{angle,back}));
    const mandatory=s&&view.canAct&&['alter','defuse','reclaim'].includes(s.phase)?s.phase:null,mode=overlay??mandatory;
    if(mode==='emote'&&s&&plane.self)drawFaces();
    else if(mode&&mode!=='target'&&s){zones=[];paintModal(view,mode);}
    if(mode!=='result'&&toast&&toast.until>now())drawToast(ctx,R(bounds.safe.x+8,bounds.safe.y+bounds.safe.height-65,bounds.safe.width-16,43),{message:toast.message});
    input.setZones(zones,['table',view.roundId,s?.serial,s?.phase,s?.reactionId,mode].join(':'));
    const inputActive=input.tick?.(now());
    return active||inputActive||!!(inbound&&inbound.end>now())||!!(flash&&flash.until>now()&&s?.phase!=='turn')||!!(s?.phase==='reaction'&&view.mode==='online'&&view.canAct)||
      !!(toast&&toast.until>now())||!!(view.emote&&view.emote.until>now());
  }
  function enter(params){
    disposed=false;overlay=null;overview=null;five=false;flash=null;toast=null;handScroll=0;inbound=null;publicFlight=null;releasePose=null;fx.clear();
    createSurface();
    // Warm both public variants, independent of the ultimate result.
    media.preload?.([['cards',18],['cards',19]]);
    table.enter(params);fx.setReduced(table.getView().prefs.reduced);invalidate();
  }
  function exit(){
    disposed=true;table.leave();fx.clear();input.cancel?.();
    for(const off of subscribers.splice(0))off();
  }
  return {enter,exit,resize,render,onShow(){table.setVisible(true);invalidate()},onHide(){table.setVisible(false);input.cancel?.()},table};
}
module.exports={createTableController,createTableScene,eventRows,layoutHandRail,tableChrome,sortHand,SAVE};
