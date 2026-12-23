'use strict';

const rules=require('../core/engine.js');
const brain=require('../core/ai-personas.js');
const session=require('../core/session.js');
const {overlapDeal}=require('../fx/deal.js');
const opening=require('../core/opening.js');
const {eventRows,orderTopCards,projectRoom,soloChoice}=require('./table-view.js');

const SAVE='miao.table.v1', SETTINGS='miao.table.prefs.v1';
const SPEEDS=[.5,1,2,4];
const METHODS={draw:'draw',play:'play',react:'react',give:'gift',reorder:'alter',hide:'insert',reclaim:'reclaim',selectSteal:'selectSteal',steal:'steal'};
const SOUND={out:'boom',nope:'nope',attack:'attack',arranged:'alter',insert:'insert',peek:'peek',skip:'skip',reverse:'skip',defuse:'defuse',gift:'steal',steal:'steal',swap_hand:'steal'};

function createTableController({adapter,services={},onChange=()=>{},onLobby=()=>{},now=Date.now,arm=setTimeout,disarm=clearTimeout}={}){
  const {online,ai,audio}=services;
  const read=(key)=>{try{return adapter?.storage?.get(key)}catch{return null}};
  const store=(key,value)=>{try{adapter?.storage?.set(key,value)}catch{/* storage can be disabled */}};
  const prefs={speed:1,muted:false,reduced:false,ai:false,...read(SETTINGS)};
  if(!SPEEDS.includes(prefs.speed))prefs.speed=1;
  let mode='solo',solo=null,room=null,state=null,epoch=0,timer=null,openingDeal=null,viewReady=false,visible=true,paused=false;
  let serial=null,onlineUnsub=null,roundId='',model='',remaining=0,status='idle',offset=0,locked=false;
  let preview=null,picking=null;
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
    if(prefs.reduced)openingDeal?.finish('reduced');
    announce('prefs');schedule();
  }
  function botSeat(){return state.phase==='reaction'?brain.responder(solo):state.phase==='favor'?state.pending.target:state.actor}
  function schedule(){
    cancelBot();
    if(mode!=='solo'||!state||!viewReady||!visible||paused||state.phase==='end'||solo.humanAction())return;
    const own=epoch,table=solo,old=state.serial,phase=state.phase,who=botSeat();
    const base=rules.interval(state,prefs.speed,true);
    const normal=opening.botBeat(base,{speed:prefs.speed,mode:state.event?.mode});
    const ms=phase==='steal'?(state.pending.slot===null?680:860):
      state.event?.mode==='steal'&&!prefs.reduced?Math.max(620,normal):normal;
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
      const ok=usedModel||(phase==='reaction'&&state.pending?.key==='pair'
        ?solo.advanceBots(true):solo.advanceBots());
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
  function refresh({silent=false,choosing=false}={}){
    state=mode==='solo'?solo.s:room?.state??null;
    if(!state)return;
    preview=mode==='solo'&&state.phase==='steal'?soloChoice(state,solo.stealPreview()):null;
    if(state.phase!=='steal'||state.p[0].takeover||state.pending?.slot===picking)picking=null;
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
    save();announce(choosing?'pick':'state');schedule();
  }
  function receive(snapshot){
    if(mode!=='online'||!snapshot?.code||room?.code&&room.code!==snapshot.code)return false;
    snapshot=projectRoom(snapshot);room=snapshot;
    // A duplicate room update must not unlock an in-flight confirmation.
    if(state?.phase!=='steal'||snapshot.state?.phase!=='steal'||snapshot.state.roundId!==roundId||
       state.serial!==snapshot.state.serial||snapshot.state.p[0]?.takeover)locked=false;
    if(snapshot.phase==='lobby'){onLobby({mode:'online',room:snapshot});return true}
    if(snapshot.phase!=='play'||!snapshot.state||snapshot.state.n<2||snapshot.state.n>8)return false;
    if(roundId!==snapshot.state.roundId){
      clearChoice();picking=null;serial=null;roundId=snapshot.state.roundId;announce('round');
    }
    if(Number.isFinite(snapshot.state.serverNow))offset=snapshot.state.serverNow-now();
    if(missedRound){missedRound=false;status='connected'}
    refresh({silent:serial===null});
    return true;
  }
  function suspend(){
    visible=false;
    picking=null;
    missedRound=mode==='online';
    // All hands are dealt in the snapshot already. Stop delayed sounds and
    // motion now. Showing the scene resumes at the same playable turn.
    openingDeal?.finish('hidden');
    cancelBot();
    save();
  }
  function setVisible(v){
    if(!v)return suspend();
    visible=true;if(mode==='online'&&missedRound)online?.refresh?.();schedule();announce();
  }
  function leave(){
    cancelBot();openingDeal?.finish('exit');cancelBot();openingDeal=null;
    onlineUnsub?.();onlineUnsub=null;viewReady=false;visible=false;audio?.stop?.();
  }
  function enter(params={}){
    leave();picking=null;preview=null;visible=true;paused=false;locked=false;clearChoice();serial=null;room=null;state=null;solo=null;dealShown=null;emote=null;missedRound=false;
    chat=brain.createChat();lastEmoteAt=-Infinity;soloTrace=[];traceFetched='';onlineSpeechId=null;
    const hasRoom=params.mode==='online'||params.online===true||params.room;
    mode=hasRoom?'online':'solo';
    if(hasRoom){
      viewReady=true;status='connected';roundId='';
      onlineUnsub=online?.subscribe?.({
        onRoom:receive,
        onStatus:next=>{status=String(next?.state??next??'');if(!['connected','open','joined'].includes(status)){missedRound=true;picking=null;locked=false;}announce()},
        onError:e=>{locked=false;picking=null;announce('notice',typeof e==='string'?e:e?.message??'暂未同步成功')},
        onEmote:e=>{const text=brain.faces[e?.emoteId];if(text){emote={seat:e.seat,id:e.emoteId,text,until:now()+2400};announce('emote')}}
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
    const plan=overlapDeal(opening.plan(solo.s.n,{cardsPerSeat:solo.s.openingHand,reduced:prefs.reduced,restored:!!saved||params.noOpening}),solo.s.n);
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
    if(state.phase==='steal')return state.actor===0&&!state.p[0].takeover&&!!state.pending;
    if(state.phase==='reaction')return state.canReact===true&&reactionLeft()>0;
    return state.phase==='favor'?state.pending?.target===0:state.actor===0;
  }
  function reactionLeft(at=now()){return mode==='online'?Math.max(0,(state?.reactionEndsAt??0)-(at+offset)):0}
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
  function selectionKey(five=false){
    const key=rules.classify(chosen());
    if(five&&key!=='five'||key==='five'&&!reclaimOptions().length)return null;
    if(rules.needsTarget(key)&&!allowedTargets(key).length)return null;
    return key;
  }
  function toggle(id,{five=false}={}){
    if(!canAct()||!['turn','favor'].includes(state.phase)||!state.p[0].h.some(c=>c.id===id))return false;
    if(selected.includes(id))selected=selected.filter(x=>x!==id);
    else if(state.phase==='favor')selected=[id];
    else {
      const type=state.p[0].h.find(c=>c.id===id).type;
      let reason;
      if(!five&&selected.length>=3)reason='常规最多选 3 张，先取消一张再选（凑五种请点右侧「凑五种」）';
      else if(five&&selected.length>=5)reason='已选满 5 张，可出牌或先取消一张';
      else if(five&&chosen().some(c=>c.type===type))reason='五种牌不能重复牌名';
      if(reason){announce('notice',reason);return false}
      selected=[...selected,id];
    }
    target=null;requested=null;announce('choice');return true;
  }
  function order(id,other){
    if(!canAct()||state.phase!=='alter')return false;
    const next=orderTopCards(state.pending.top,ordering,id,other);
    if(!next)return false;
    ordering=next;announce('choice');return true;
  }
  function act(action,payload={}){
    if(!canAct()||!METHODS[action])return false;
    const choosing=action==='selectSteal',taking=action==='steal';
    if((choosing||taking)!==(state.phase==='steal'))return false;
    if(choosing||taking){
      const q=state.pending,slot=payload.slot;
      if(!Number.isInteger(slot)||slot<0||slot>=state.p[q.target].h.length)return false;
      if(choosing&&slot===(picking??q.slot))return false;
      // Never confirm a local preview until the room endorses the same slot.
      if(taking&&(picking!==null||slot!==q.slot))return false;
      if(mode==='online'){
        payload={slot,serial:state.serial,roundId:state.roundId};
        if(choosing){
          picking=slot;
          if(!online?.act?.(action,payload)){picking=null;announce();return false}
          announce('pick');return true;
        }
      }
    }
    if(mode==='online'){
      if(action==='react')payload={...payload,reactionId:state.reactionId};
      locked=true;
      const returned=online?.act?.(action,payload);
      if(returned===false||!online?.act){locked=false;return false}
      announce();return true;
    }
    const args={draw:[],play:[payload.ids,payload.target??null,payload.wanted??null],react:[0,!!payload.stop],
      give:[payload.cardId],reorder:[payload.order],hide:[payload.at],reclaim:[payload.discardId],selectSteal:[payload.slot],steal:[payload.slot]}[action];
    if(!solo[METHODS[action]](...args))return false;
    refresh({choosing});return true;
  }
  function playSelection(){
    if(!canAct()||state.phase!=='turn')return false;
    const key=selectionKey();
    if(!key)return false;
    if(rules.needsTarget(key)&&!allowedTargets(key).includes(target))return false;
    if(key==='triple'&&!rules.keys.some(k=>k!=='bomb'&&k===requested))return false;
    return act('play',{ids:chosen().map(c=>c.id),target,wanted:requested});
  }
  function pickTarget(i){if(!allowedTargets(selectionKey()).includes(i))return false;target=i;announce('choice');return true}
  function pickWanted(k){if(selectionKey()!=='triple'||!rules.keys.some(t=>t===k&&t!=='bomb'))return false;requested=k;announce('choice');return true}
  function useEmote(id){
    if(!Object.hasOwn(brain.faces,id)||!state?.p[0]?.alive||state.phase==='end')return false;
    if(now()-lastEmoteAt<1500)return false;
    lastEmoteAt=now();
    if(mode==='online')return online?.send?.({type:'emote',emoteId:id})!==false;
    chat.emote('你',id);
    emote={seat:0,id,text:brain.faces[id],until:now()+2400};announce('emote');return true;
  }
  function finalAction(action){
    if(!state||(state.phase!=='end'&&(mode!=='solo'||state.p[0].alive)))return false;
    if(mode==='solo'){if(action==='again'){enter({seats:state.n});return true}return false}
    if(!room?.isHost||!['again','lobby'].includes(action))return false;
    return online?.send?.(action==='again'?{type:'start'}:{type:'backToLobby'})!==false;
  }
  function getView(){return {state:preview??state,picking,mode,room,prefs,status,canAct:canAct(),locked,selected:[...selected],target,ordering:[...ordering],requested,emote,dealShown,viewReady,roundId}}
  return {enter,leave,receive,act,canAct,applyPrefs,clearChoice(){clearChoice();announce('choice')},setVisible,pause(v){paused=!!v;schedule()},
    canResume:()=>!!session.resume(read(SAVE)),skipDeal(){openingDeal?.finish('skip')},
    toggle,order,selectionKey,allowedTargets,reclaimOptions,playSelection,pickTarget,pickWanted,useEmote,reactionLeft,getView,finalAction,
    recap(){return eventRows(state,{bots:true})},
    aiTrace(){return state?.phase==='end'?(mode==='online'?(state.aiTrace??[]):soloTrace):[]},
    nextSeat(){
      if(!state || state.n<2 || !Number.isInteger(state.actor))return;
      if(state.due>1)return state.actor;
      return (solo??rules.game(state.n,Math.random,state)).next(state.actor);
    },
    history(){return eventRows(state)}};
}
function publicQuip(mode){
  return ({attack:'下家接好了！',defuse:'差点炸飞！',play:'这张我先出！',draw:'摸一张试试。',out:'这局够热闹！',catomic:'小心牌顶！'})[mode]??'';
}

module.exports={createTableController,SAVE,SPEEDS};
