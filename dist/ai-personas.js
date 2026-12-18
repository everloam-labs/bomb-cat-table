/* Shared by the solo replay, authoritative room and local proxy. No network access. */
(function(root){
'use strict';
const rules=typeof module!=='undefined'?require('./engine.js'):root.NightMarket;
const models=['gpt-6.2-sol','gpt-5.4-nano','gpt-5.4-mini','gpt-4o-mini','gpt-4.1-mini'];
const personas=[
  '腹黑毒舌军师，冷笑挖坑，故意诱敌出牌',
  '嘴硬不服输战神，越慌越嘴硬，挨打必放狠话',
  '暴躁记仇大橘，优先报复刚抢牌或攻击你的家伙',
  '戏精影帝猫，虚张声势，爱诈唬自己有否决',
  '佛系玄学欧皇，相信手气，算个卦就敢摸',
  '社恐紧张小猫，胆小怕炸，小声求饶',
  '嚣张挑衅王，专打手牌最多的，边打边挑衅',
  '拆弹狂热分子，喜欢把炸弹埋在牌顶坑下家',
  '吃瓜拱火大师，挑拨别人内斗，看热闹不嫌事大',
  '孤注一掷赌徒，越危险越兴奋，敢赌命摸牌'
];
const faces={smug:'就这？',hurry:'快点啊',bomb:'来炸我呀',haha:'笑死我了',mercy:'跪了别打',
  watch:'暗中观察',cool:'稳如老狗',sweat:'慌得一批',nice:'骚操作!'};
const groups=[[0,7,6],[2,1,5],[4,3,8,9]];
function assign(n,rng=Math.random,botSeats=[]){
  const take=pool=>pool.splice(Math.floor(rng()*pool.length),1)[0];
  const pool=personas.slice(),mix=[];
  if(n>=3)for(const group of groups){
    const role=personas[group[Math.floor(rng()*group.length)]];
    mix.push(role);
    pool.splice(pool.indexOf(role),1);
  }
  // Give the contrasting roles to actual bots before filling unused human slots.
  const roles=Array(n);
  const seats=botSeats.length>=3?botSeats:Array.from(roles.keys());
  while(mix.length<seats.length)mix.push(take(pool));
  for(const i of seats)roles[i]=take(mix);
  return Array.from(roles,role=>role||take(pool));
}
// Match engine.bot's seeded draws exactly so legacy advanceBots moves replay unchanged.
function ruleDepth(s,rng){
  return s.due===1&&rng()<.62?0:s.due>1?s.deck.length:Math.floor(rng()*(s.deck.length+1));
}
function clean(value){
  if(typeof value!=='string')return '';
  const plain=value.replace(/<[^>]*>/g,'');
  const line=plain.replace(/[０-９]/g,d=>d.normalize('NFKC')).replace(/[^\p{Script=Han}a-zA-Z0-9，。！？、…～~!?]/gu,'');
  if((/第[一二三四五六七八九十两百零壹贰叁肆伍陆柒捌玖拾\d]+[张层]/.test(line)&&/雷|炸弹|埋|藏|放|塞/.test(line))||
     /(?:埋|藏|放|塞)[^]{0,6}牌[顶底]/.test(line))return '';
  if(/openai|gpt|claude/i.test(line)||personas.some(p=>line.includes(p.split('，')[0])))return '';
  return [...line].slice(0,16).join('');
}
const discardKeys=['nope','defuse','attack','skip','future','alter','shuffle','reverse','swap_tb','swap_hand','catomic'];
const verbs={reverse:'反转方向',swap_hand:'互换手牌',swap_tb:'对调顶底',catomic:'聚雷术',steal:'抢牌',attack:'攻击',gift:'送牌',draw:'摸牌',defuse:'拆弹',nope:'否决',out:'出局',insert:'藏雷',
  peek:'看顶牌',arrange:'准备改写',arranged:'改写顶牌',shuffle:'洗牌',cancel:'出牌被拦',offer:'被索要',reclaim:'拿回弃牌','reclaim-ready':'挑选弃牌'};
// Public history uses structured events only. Never copy e.text, privateType or pending.top.
function remember(s,previous,depth){
  const e=s.event,q=previous||s.pending,who=e.who,mode=e.mode;
  const m=s.aiMemory??={clues:[],empty:[],debts:[],plants:[]};
  const seat=i=>s.p[i]?.name||'';
  const add=clue=>{m.clues.unshift(clue);m.clues.length=Math.min(4,m.clues.length)};
  function charge(victim,source,key){
    if(victim==null||source==null||victim===source)return;
    const row=m.debts[victim]??={};
    const entry=row[source]??={steals:0,attacks:0,nopes:0};
    entry[key]++;
  }
  let text=seat(who)+(verbs[mode]||'行动');
  if(mode==='play'){
    const play=s.pending;
    text=seat(who)+(play.target==null?'':'对'+seat(play.target))+'打出'+play.title;
    if(play.key==='triple')text+='要'+rules.name(play.wanted);
    if(m.peek===who&&['skip','attack','target','shuffle','bottom','reverse'].includes(play.key)){
      add({deck:true,text:seat(who)+'刚看顶牌就'+(play.key==='shuffle'?'洗牌':'躲')+'，顶上疑似有雷'});
    }
    delete m.peek;
  }
  if(mode==='peek'||mode==='arranged')m.peek=who;
  if(mode==='arranged')m.plants=[];
  if(['arranged','insert','draw','defuse','out'].includes(mode))m.clues=m.clues.filter(c=>!c.deck);
  if(mode==='swap_hand'){
    charge(q.target,q.source,'steals');
    [m.empty[q.source],m.empty[q.target]]=[m.empty[q.target],m.empty[q.source]];
    m.clues=m.clues.filter(c=>c.miss!==q.source&&c.miss!==q.target);
    text=seat(who)+'与'+seat(q.target)+'互换了全部手牌';
    add({text});
  }
  if(['shuffle','catomic','swap_tb'].includes(mode)){
    m.plants=[];
    m.clues=m.clues.filter(c=>c.draws===undefined&&!c.deck);
    if(mode==='catomic')add({deck:true,text:seat(who)+'刚发动聚雷术，牌顶全是炸弹！'});
    if(mode==='swap_tb'&&s.deck.length>=2)add({deck:true,text:seat(who)+'刚对调了牌顶和牌底'});
  }
  if(mode==='insert'){
    // A different hidden insertion makes earlier exact positions uncertain.
    m.plants=[];
    if(Number.isInteger(depth)&&depth>=0)m.plants[who]=depth;
    add({owner:who,draws:0});
  }
  if(['draw','defuse','out'].includes(mode)){
    if(q?.key!=='bottom'){
      if(m.peek===who)add({text:seat(who)+'看完顶牌直接摸了'});
      for(const clue of m.clues)if(clue.draws!==undefined)clue.draws++;
      m.plants.forEach((at,i)=>{if(at>0)m.plants[i]--;else delete m.plants[i]});
    }else{
      text=seat(who)+'抽底牌'+(mode==='draw'?'':verbs[mode]);
      m.plants.forEach((at,i)=>{if(at>=s.deck.length)delete m.plants[i]});
    }
    delete m.peek;
  }
  if(mode==='draw'||mode==='steal'||mode==='gift'||mode==='reclaim'){
    const receiver=mode==='gift'?q.source:who;
    delete m.empty[receiver];
    m.clues=m.clues.filter(c=>c.miss!==receiver);
  }
  if(mode==='note'&&q?.key==='triple'){
    text=seat(q.source)+'向'+seat(q.target)+'要'+rules.name(q.wanted)+'落空';
    if(q.wanted==='defuse'){
      m.empty[q.target]=true;
      add({miss:q.target,text:seat(q.target)+'刚被点名要泻火落空，大概率无泻火'});
    }
  }
  if(mode==='note'&&q?.key==='skip')text=seat(who)+'跳过';
  if(mode==='attack'||mode==='steal'||mode==='gift'){
    charge(q.target,q.source,mode==='attack'?'attacks':'steals');
    text=seat(q.source)+(mode==='gift'?'索要':verbs[mode])+'→'+seat(q.target);
  }
  if(mode==='nope'){
    const victim=q.chain?.at(-2)??q.source;
    charge(victim,who,'nopes');
    text+='了'+seat(victim);
  }
  s.publicEvents=[text,...(s.publicEvents||[])].slice(0,6);
}
function deductions(s,i){
  const m=s.aiMemory,planted=m?.plants[i];
  const discardCounts=Object.fromEntries(discardKeys.map(key=>[key,0]));
  for(const card of s.discard)if(Object.hasOwn(discardCounts,card.type))discardCounts[card.type]++;
  const grudge=Object.entries(m?.debts[i]||{}).map(([j,counts])=>({name:s.p[j].name,...counts}));
  const total=x=>x.steals+x.attacks+x.nopes;
  return {discardCounts,grudge:grudge.sort((a,b)=>total(b)-total(a)).slice(0,6),
    publicClues:(m?.clues||[]).map(c=>c.text??s.p[c.owner].name+'刚拆弹藏雷回牌库（已过 '+c.draws+' 次顶摸）'),
    ...(planted>=0?{myPlantedBomb:planted}:{})};
}
function responder(g){
  const q=g.s.pending;
  for(const i of q.order.slice(q.cursor)){
    if(i===0)break;
    if(g.s.p[i].h.some(c=>c.type==='nope'))return i;
  }
}
const cost={fish:1,leaf:1,soda:1,ramen:1,moon:1,wild:2,swap_tb:3,shuffle:3,future:3,favor:3,
  bottom:4,alter:4,skip:4,reverse:4,attack:5,target:5,swap_hand:5,catomic:5,nope:8,defuse:100};
const cheapFirst=(a,b)=>cost[a.type]-cost[b.type];
function choices(g,i,phase=g.s.phase){
  const s=g.s,h=s.p[i].h,actions=[];
  const add=(key,desc,method,...args)=>actions.push({key,desc,method,args});
  if(phase==='emote_reply')add('emote_reply','回一句');
  if(phase==='reaction'&&h.some(c=>c.type==='nope')){
    const q=s.pending,what=s.p[q.source].name+'的'+q.title;
    add('pass','放过'+what,'react',i,false);
    add('nope',(q.negated?'恢复':'否决')+what,'react',i,true);
  }
  if(phase==='defuse'){
    for(const depth of new Set([0,1,Math.floor(s.deck.length/2),s.deck.length])){
      if(depth<=s.deck.length)add('defuse',depth===0?'埋牌顶':depth===s.deck.length?'埋牌底':'埋在第'+(depth+1)+'张','insert',depth);
    }
  }
  if(phase==='turn'){
    add('draw','摸牌结束回合','draw');
    const unique=[...new Map(h.map(c=>[c.type,c])).values()];
    const reclaim=g.reclaimOptions().sort((a,b)=>cheapFirst(b,a));
    function play(cards){
      const key=rules.classify(cards);
      if(!key)return;
      const ids=cards.map(c=>c.id);
      const paid=cards.length>1?'用'+cards.length+'张['+cards.map(c=>rules.name(c.type)).join('+')+']':'';
      if(rules.needsTarget(key)){
        const effect=key==='pair'?'（随机偷1张）':key==='triple'?'（点名要泻火）':'';
        for(const t of g.targets(key))add(key,paid+'对'+s.p[t].name+'打出'+rules.name(key)+effect,'play',ids,t,key==='triple'?'defuse':null);
      }else if(key==='five'){
        const best=[...new Set(reclaim.map(c=>rules.name(c.type)))].slice(0,2);
        add(key,paid+'打出五种牌（弃牌堆可回收：'+best.join('、')+'）','play',ids);
      }else{
        let effect='';
        if(key==='attack')effect='给'+s.p[g.next(i)].name;
        if(key==='reverse')effect=s.dir===1?'改为逆时针':'改为顺时针';
        if(key==='catomic')effect='炸弹聚顶并免摸一次';
        if(key==='swap_tb')effect='交换顶底后继续';
        add(key,'打出'+rules.name(key)+effect,'play',ids);
      }
    }
    unique.forEach(c=>play([c]));
    // One representative pair/triple, with all eligible victims, bounds prompt size.
    const expendable=unique.filter(c=>c.type!=='defuse').sort(cheapFirst);
    const sets=expendable.map(c=>h.filter(x=>x.type===c.type||rules.cats.includes(c.type)&&x.type==='wild').sort(cheapFirst));
    for(const n of [2,3]){
      const candidates=sets.filter(xs=>xs.length>=n&&(n!==2||xs[0].type!=='nope')).map(xs=>xs.slice(0,n));
      const total=xs=>xs.reduce((sum,c)=>sum+cost[c.type],0);
      const best=candidates.sort((a,b)=>total(a)-total(b))[0];
      if(best)play(best);
    }
    const rescue=!h.some(c=>c.type==='defuse')&&reclaim.some(c=>c.type==='defuse');
    const five=expendable.filter(c=>rescue||c.type!=='nope').slice(0,5);
    if(five.length===5&&reclaim.length)play(five);
  }
  return actions;
}
function appendChat(tableChat,text){
  tableChat.push(text.replace(/[\r\n\t<>]/g,'').slice(0,64));
  if(tableChat.length>3)tableChat.shift();
}
const dramatic=new Set(['emote_reply','nope','defuse','attack','target','favor','pair','triple','five','catomic','swap_hand']);
function createChat(){
  const recentQuips=[],tableChat=[],lastSeatSpeakAt=[];
  let lastTableSpeakAt=-Infinity;
  function emote(name,id){
    if(Object.hasOwn(faces,id))appendChat(tableChat,name+'(表情): '+faces[id]);
  }
  function say(i,name,key,value,time){
    if(key==='pass')return '';
    if(!dramatic.has(key)&&(time-lastTableSpeakAt<6000||time-(lastSeatSpeakAt[i]??-Infinity)<12000))return '';
    const line=recordQuip(recentQuips,i,value,tableChat,name);
    if(line)lastSeatSpeakAt[i]=lastTableSpeakAt=time;
    return line;
  }
  return {tableChat,recentQuips,emote,say};
}
function recordQuip(history,i,value,tableChat,speaker){
  const line=clean(value),recent=history[i]||[];
  if(!line||recent.includes(line))return '';
  history[i]=[...recent.slice(-2),line];
  if(tableChat)appendChat(tableChat,speaker+': '+line);
  return line;
}
function payload(g,i,persona,actions,playerEmote='',recentQuips=[],tableChat=[]){
  const s=g.s,remaining=s.deck.length,bombs=Math.max(0,g.alive()-1-Number(s.phase==='defuse'));
  const clues=deductions(s,i),probability=bombs/Math.max(1,remaining);
  const knownTop=(s.p[i].known||[]).slice(0,3).map(c=>c?rules.name(c.type):'未知');
  const publicPlayers=s.p.map((p,j)=>({name:p.name,alive:p.alive,count:p.h.length,defused:p.defusedCount||0,noDefuseSeen:!!s.aiMemory?.empty[j],due:s.actor===j?s.due:0}));
  const others=publicPlayers.filter((p,j)=>p.alive&&j!==i);
  const count=(...types)=>s.p[i].h.filter(c=>types.includes(c.type)).length;
  const trends={
    stage:remaining<=8||probability>=.28?'late':probability<.12&&remaining>=12?'early':'mid',
    bombPct:Math.round(probability*100),myDefuseCount:count('defuse'),myNopeCount:count('nope'),
    myEscapeCount:count('skip','reverse','attack','target','bottom','catomic','shuffle','alter','swap_tb'),
    topThreat:knownTop[0]==='炸弹'||clues.myPlantedBomb===0?'known_bomb':
      knownTop[0]&&knownTop[0]!=='未知'?'known_safe':
      clues.publicClues.some(c=>/疑似有雷|聚雷术，牌顶全是炸弹/.test(c))?'suspected_bomb':'unknown',
    richestOpponent:others.sort((a,b)=>b.count-a.count)[0]?.name||'',
    fragileOpponent:others.filter(p=>p.noDefuseSeen||p.defused).sort((a,b)=>Number(b.noDefuseSeen)-Number(a.noDefuseSeen)||b.defused-a.defused)[0]?.name||''
  };
  return {...clues,trends,knownTop,publicPlayers,tableChat:tableChat.slice(-3),persona,seatName:s.p[i].name,phase:playerEmote?'emote_reply':s.phase,
    myDueTurns:s.actor===i?s.due:0,underAttack:Boolean(s.actor===i&&s.attacked),recentQuips:recentQuips.slice(-3),
    bombRisk:{remaining,bombs,probability},
    recentEvents:s.publicEvents||[],playerEmote,myHand:s.p[i].h.map(c=>rules.name(c.type)),
    legalActions:actions.map(({desc},index)=>({index,desc}))};
}
const api={roundBudget:24,models,personas,assign,ruleDepth,discardKeys,clean,createChat,recordQuip,remember,responder,choices,payload,faces};
if(typeof module!=='undefined')module.exports=api;else root.MiaoAI=api;
})(globalThis);
