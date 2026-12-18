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
function assign(n,rng=Math.random){
  const pool=personas.slice();
  return Array.from({length:n},()=>pool.splice(Math.floor(rng()*pool.length),1)[0]);
}
function clean(value){
  if(typeof value!=='string')return '';
  const line=value.replace(/<[^>]*>/g,'').replace(/[^\p{Script=Han}a-zA-Z0-9，。！？、…～~!?]/gu,'');
  if(/openai|gpt|claude/i.test(line)||personas.some(p=>line.includes(p.split('，')[0])))return '';
  return [...line].slice(0,16).join('');
}
// Only retain public facts. Raw event text can contain the local player's draw or stolen card.
function remember(s,previous){
  const e=s.event,q=s.pending||previous;
  const seat=i=>s.p[i]?.name||'';
  const verb={steal:'抢牌',attack:'攻击',gift:'送牌',draw:'摸牌',defuse:'拆弹',nope:'否决',out:'出局',insert:'藏雷'};
  let text=seat(e.who)+(verb[e.mode]||e.mode);
  if(e.mode==='play')text=seat(e.who)+(q?.target==null?'':'对'+seat(q.target))+'打出'+(q?.title||e.faces.map(rules.name).join(''));
  if(e.mode==='attack'||e.mode==='steal')text=seat(q?.source)+verb[e.mode]+'→'+seat(q?.target);
  if(e.mode==='gift')text+='给'+seat(q?.source);
  s.publicEvents=[text,...(s.publicEvents||[])].slice(0,4);
}
function responder(g){
  const q=g.s.pending;
  for(const i of q.order.slice(q.cursor)){
    if(i===0)break;
    if(g.s.p[i].h.some(c=>c.type==='nope'))return i;
  }
}
function choices(g,i,phase=g.s.phase){
  const s=g.s,h=s.p[i].h,actions=[];
  const add=(desc,method,...args)=>actions.push({desc,method,args});
  if(phase==='emote_reply')add('回一句');
  if(phase==='reaction'&&h.some(c=>c.type==='nope')){
    const q=s.pending,what=s.p[q.source].name+'的'+q.title;
    add('放过'+what,'react',i,false);
    add((q.negated?'恢复':'否决')+what,'react',i,true);
  }
  if(phase==='defuse'){
    for(const depth of new Set([0,1,Math.floor(s.deck.length/2),s.deck.length])){
      if(depth<=s.deck.length)add(depth===0?'埋牌顶':depth===s.deck.length?'埋牌底':'埋在第'+(depth+1)+'张','insert',depth);
    }
  }
  if(phase==='turn'){
    add('摸牌结束回合','draw');
    const unique=[...new Map(h.map(c=>[c.type,c])).values()];
    function play(cards){
      const key=rules.classify(cards);
      if(!key)return;
      const ids=cards.map(c=>c.id);
      if(rules.needsTarget(key)){
        for(const t of g.targets(key))add('对'+s.p[t].name+'打出'+rules.name(key)+(key==='triple'?'要泻火':''),'play',ids,t,key==='triple'?'defuse':null);
      }else add('打出'+rules.name(key)+(key==='attack'?'给'+s.p[g.next(i)].name:''),'play',ids);
    }
    unique.forEach(c=>play([c]));
    // One representative pair/triple, with all eligible victims, bounds prompt size.
    const sets=unique.map(c=>h.filter(x=>x.type===c.type||rules.cats.includes(c.type)&&x.type==='wild'));
    for(const n of [2,3]){
      const set=sets.find(xs=>xs.length>=n);
      if(set)play(set.slice(0,n));
    }
    if(unique.length>=5&&g.reclaimOptions().length)play(unique.slice(0,5));
  }
  return actions;
}
function recordQuip(history,i,value){
  const line=clean(value),recent=history[i]||[];
  if(!line||recent.includes(line))return '';
  history[i]=[...recent.slice(-2),line];
  return line;
}
function payload(g,i,persona,actions,playerEmote='',recentQuips=[]){
  const s=g.s,remaining=s.deck.length,bombs=Math.max(0,g.alive()-1-Number(s.phase==='defuse'));
  return {persona,seatName:s.p[i].name,phase:playerEmote?'emote_reply':s.phase,
    knownTop:(s.p[i].known||[]).slice(0,3).map(c=>c?rules.name(c.type):'未知'),
    myDueTurns:s.actor===i?s.due:0,underAttack:Boolean(s.actor===i&&s.attacked),recentQuips:recentQuips.slice(-3),
    bombRisk:{remaining,bombs,probability:bombs/Math.max(1,remaining)},
    publicPlayers:s.p.map((p,j)=>({name:p.name,alive:p.alive,count:p.h.length,defused:p.defusedCount||0,due:s.actor===j?s.due:0})),
    recentEvents:s.publicEvents||[],playerEmote,myHand:s.p[i].h.map(c=>rules.name(c.type)),
    legalActions:actions.map(({desc},index)=>({index,desc}))};
}
const api={roundBudget:24,models,personas,assign,clean,recordQuip,remember,responder,choices,payload,faces};
if(typeof module!=='undefined')module.exports=api;else root.MiaoAI=api;
})(globalThis);
