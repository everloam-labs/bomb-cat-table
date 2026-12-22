/* 喵局 · 炸弹夜市 / independent local card engine. Pure state transitions, no DOM. */
(function (root) {
'use strict';
const paw = '用相同猫牌凑对子或三张。单只猫不能出。';
// A single editable roster drives faces, UI labels, rules, tools and logs.
const titles=Object.freeze({
  bomb:'炸弹',
  defuse:'泻火',
  skip:'跳过',
  attack:'攻击',
  target:'指定攻击',
  favor:'索要',
  shuffle:'洗牌',
  future:'预见未来',
  alter:'改写未来',
  bottom:'抽底牌',
  nope:'否决',
  wild:'百搭猫',
  fish:'诈尸抬棺猫',
  leaf:'地府收租猫',
  soda:'断尾机甲猫',
  ramen:'暗吻九命猫',
  reverse:'反转',
  swap_tb:'乾坤颠倒',
  swap_hand:'互换手牌',
  catomic:'聚雷术',
  moon:'吞月猫'
});
const C = {
  bomb:   {name:titles.bomb, art:0, color:'#ff5538', hint:'没有泻火就出局', note:'摸到立刻亮出。有泻火会自动使用，没有就带着手牌一起出局。', counts:[1,2,3,4,5,6,7]},
  defuse: {name:titles.defuse, art:1, color:'#4ed995', hint:'自动化险为夷', note:'遇险时消耗一张，自己决定把炸弹藏回哪里。不能被「'+titles.nope+'」阻止。', counts:[3,4,5,6,7,8,9]},
  skip:   {name:titles.skip, art:2, color:'#58abff', hint:'免摸一回合', note:'不用摸牌，结束当前一个回合。若还欠回合，继续轮到你。', counts:[1,2,2,2,3,3,4]},
  attack: {name:titles.attack, art:3, color:'#ff7644', hint:'下家连打两回合', note:'自己免摸，下家连打两回合。若你已被攻击，未完成的回合也一起转嫁。', counts:[1,1,2,2,2,2,3]},
  target: {name:titles.target, art:4, color:'#ff9661', hint:'指定对手连打两回合', note:'选择任意存活对手接下两个回合，之后从对方的下家继续。可叠加攻击欠的回合。', counts:[1,2,2,2,3,3,3]},
  favor:  {name:titles.favor, art:5, color:'#ffbe6a', hint:'被索要者自选一张手牌交给出牌者', note:'出牌者向一位有手牌的对手索要一张牌；由被索要者选择给哪张。交出后仍由出牌者行动。', counts:[1,2,2,2,3,3,4]},
  shuffle:{name:titles.shuffle, art:6, color:'#47d2be', hint:'打乱整个牌堆', note:'重新洗乱牌库，所有人都失去之前的牌序信息。你继续行动。', counts:[1,2,3,2,3,3,4]},
  future: {name:titles.future, art:7, color:'#bca0ff', hint:'偷看顶部三张', note:'私下查看牌库顶三张，顺序不变。看完可继续出牌。', counts:[2,2,3,3,3,3,4]},
  alter:  {name:titles.alter, art:8, color:'#d19aff', hint:'重排顶部三张', note:'私下看牌库顶三张并任意排序，不够三张就看剩下的。排完继续行动。', counts:[1,2,2,2,3,3,4]},
  bottom: {name:titles.bottom, art:9, color:'#48cfec', hint:'从最底摸一张，结束当前回合', note:'从牌库最底下摸一张结束当前回合。摸到炸弹也要泻火。', counts:[1,2,2,2,3,3,4]},
  nope:   {name:titles.nope, art:10, color:'#ff6869', hint:'拦截行动或抵消'+titles.nope+'', note:'别人出牌后、生效前可拦截，包括对子、三张和其他'+titles.nope+'。无法阻止正常摸牌、遇险或泻火。', counts:[2,3,4,4,4,5,6]},
  wild:   {name:titles.wild, art:11, color:'#f491cf', hint:'替代任意普通猫', note:'能配任意普通猫凑对子或三张，但不能充当行动牌。不能单出。', counts:[1,1,2,2,2,2,4]},
  fish:   {name:titles.fish, art:12, color:'#ffd05b', hint:'凑同名猫组合', note:paw, counts:[3,3,3,3,3,3,4]},
  leaf:   {name:titles.leaf, art:13, color:'#7bdfb3', hint:'凑同名猫组合', note:paw, counts:[3,3,3,3,3,3,4]},
  soda:   {name:titles.soda, art:14, color:'#76d4ff', hint:'凑同名猫组合', note:paw, counts:[3,3,3,3,3,3,4]},
  ramen:  {name:titles.ramen, art:15, color:'#ff8b9f', hint:'凑同名猫组合', note:paw, counts:[0,3,3,3,3,3,4]},
  moon:   {name:titles.moon, art:16, color:'#d2b1ff', hint:'凑同名猫组合', note:paw, counts:[0,0,3,3,3,3,4]},
  reverse:{name:titles.reverse, art:20, color:'#58abff', hint:'逆转方向，免摸一次', note:'反转出牌方向，免摸一个回合。若还欠回合，继续由你行动。', counts:[1,2,2,2,3,3,4]},
  swap_tb:{name:titles.swap_tb, art:21, color:'#47d2be', hint:'对调牌顶与牌底', note:'交换牌顶和牌底，清空牌序记忆，继续行动。不足两张也可出。', counts:[1,1,2,2,2,2,2]},
  swap_hand:{name:titles.swap_hand, art:22, color:'#ffbe6a', hint:'与对手交换整手牌', note:'与任意存活对手交换你打出此牌后剩余的全部手牌。空手也能换，换后继续行动。', counts:[1,1,1,1,1,1,2]},
  catomic:{name:titles.catomic, art:23, color:'#ff7644', hint:'炸弹聚顶，免摸一次', note:'把所有炸弹洗到牌顶，其余牌洗匀放下面。免摸一个回合，仍欠回合时小心自己踩雷。', counts:[1,1,1,1,1,1,1]}
};
const keys=Object.keys(C), cats=['fish','leaf','soda','ramen','moon'];
const singles=keys.filter(k=>!cats.includes(k)&&!['bomb','defuse','nope','wild'].includes(k));
const names=['你','团子','乌龙','麻薯','泡芙','阿橘','墨墨','青豆'];
const pictures=[17,2,5,13,14,12,15,8];
const combos={pair:{name:'对子',hint:'从对手扣下的手牌中盲抽一张'}, triple:{name:'三张',hint:'点名要牌，没有就落空'}, five:{name:'五种牌',hint:'从公开弃牌堆收回一张牌'}};
const name=k=>C[k]?.name||combos[k]?.name;
const count=(key,n,legacy=false)=>legacy&&key!=='bomb'?legacyCount(key,n):C[key].counts[n-2];
// v2–v4 recorded moves refer to IDs from these exact pools, in roster order.
const legacyPools=[[0,0],[3,7],[4,6],[2,3],[2,3],[2,4],[2,4],[3,3],[2,4],[3,4],[4,5],[2,4],[3,4],[3,4],[3,4],[3,4],[3,4]];
function legacyCount(key,n){
  const pool=legacyPools[keys.indexOf(key)];
  return pool?pool[n<4?0:1]+(n===8?pool[0]:0):0;
}
function match(cards) {
  if(![2,3].includes(cards.length))return false;
  const basic=cards.filter(c=>c.type!=='wild');
  return !basic.length || basic.every(c=>c.type===basic[0].type) &&
    (basic.length===cards.length || cats.includes(basic[0].type));
}
function classify(cards){
  if(cards.length===1 && singles.includes(cards[0].type))return cards[0].type;
  if(match(cards))return cards.length===2?'pair':'triple';
  if(cards.length===5&&cards.every(c=>C[c.type]&&c.type!=='bomb')&&new Set(cards.map(c=>c.type)).size===5)return 'five';
  return null;
}
const needsTarget=key=>['target','pair','triple','favor','swap_hand'].includes(key);
// Public action copy only: derive it from the current phase/participants, not
// from a previous face or hidden hand. The caller must escape for HTML.
function actionPerspective(s,viewer=0){
  if(!['reaction','favor'].includes(s?.phase))return null;
  const q=s.pending, valid=i=>Number.isInteger(i)&&i>=0&&i<s.n&&names[i]!==undefined;
  if(!valid(q?.source)||!valid(q?.target)||q.source===q.target)return null;
  const who=i=>i===viewer?'你':i===0?'玩家':names[i],from=who(q.source),to=who(q.target);
  if(q.key==='swap_hand')return from+'与'+to+'互换全部手牌';
  if(q.key==='favor')return to+'选一张牌给'+from;
  if(q.key==='attack'||q.key==='target'){
    const turns=s.attacked&&Number.isInteger(s.due)?s.due+2:2;
    return to+'接下来要打 '+turns+' 个回合，'+from+'不用摸牌';
  }
  return null;
}

// Milliseconds between public events; hidden AI passes do not add extra beats.
const defaultSpeed=()=>1;
function interval(s,speed,changed=true){
  const mode=changed?s.event.mode:'pass';
  let ms=({play:550,nope:1030,attack:1030,defuse:1030,out:1030,pass:345})[mode]??
    ({reaction:420,defuse:950,turn:685})[s.phase]??520;
  if(!s.p[0].alive)ms*=.65;
  // A minimum complete landing for triples, including after elimination.
  const floor=mode==='play'&&s.event.faces.length>1?180:mode==='defuse'||mode==='out'?280:mode==='nope'?227:145;
  return Math.round(Math.max(floor,ms/speed));
}
function suggestion(g){
  const {s}=g,p=s.p[0],h=p.h,top=p.known[0],safeLeft=s.deck.length-(g.alive()-1);
  const danger=top?.type==='bomb'||safeLeft===0,unprotected=!h.some(c=>c.type==='defuse');
  const risk=danger||(!top&&(g.alive()-1)/s.deck.length>.31)||s.attacked;
  const viable=(type)=>{
    if(needsTarget(type)&&!g.targets(type).length)return false;
    if(type==='future'&&(top||safeLeft===0))return false;
    if(type==='alter'&&(safeLeft===0||p.known.slice(0,3).filter(c=>c.type==='bomb').length===Math.min(3,s.deck.length)))return false;
    if(type==='swap_tb'&&(safeLeft===0||s.deck.length<2||p.known[s.deck.length-1]?.type==='bomb'))return false;
    if(type==='shuffle'&&safeLeft===0)return false;
    if(type==='bottom'&&(safeLeft===0||p.known[s.deck.length-1]?.type==='bomb'))return false;
    return true;
  };
  const swap=unprotected&&g.targets('swap_hand').some(i=>s.p[i].h.length>=h.length);
  const order=risk?['target','attack','skip','reverse','catomic','alter','swap_tb','shuffle','bottom','future','favor']:['future','alter','favor','target','attack','skip','shuffle','bottom'];
  if(swap)order.splice(risk?5:0,0,'swap_hand');
  const single=order.map(t=>viable(t)&&h.find(c=>c.type===t)).find(Boolean);
  let set=[];
  if(g.targets('pair').length){
    const lists=cats.map(k=>h.filter(c=>c.type===k||c.type==='wild'));
    if(risk&&unprotected)for(const t of [...singles,'nope'])lists.push(h.filter(c=>c.type===t));
    set=lists.filter(cs=>cs.length>=2).sort((a,b)=>b.length-a.length)[0]?.slice(0,danger?3:2)||[];
  }
  if(danger&&unprotected&&set.length===3&&(!single||['favor','shuffle','bottom'].includes(single.type)))
    return {ids:set.map(c=>c.id),message:'牌顶危险！可用三张向对手点名要泻火'};
  if(single&&(risk||!set.length)){
    const uncertain=danger&&['favor','shuffle','bottom','alter','swap_tb','swap_hand'].includes(single.type);
    return {ids:[single.id],message:uncertain?'牌顶危险！试试'+name(single.type)+'，仍有风险':''};
  }
  if(set.length)return {ids:set.map(c=>c.id),message:danger?'牌顶危险！先试着从对手手中拿牌':''};
  if(danger)return {ids:[],message:unprotected?'牌顶是炸弹，手中没有脱险牌，摸牌将出局':'牌顶是炸弹，摸牌会用掉一张泻火'};
  return {ids:[],message:top?'刚才看过牌顶，这一张安全':'暂无合适的出牌，可选择摸牌'};
}
const startingHandSize=4;
// Resolve only the local owner's cards. Older rooms report the selected id
// alone, so keep every other card visible even without a full permutation.
function stealHand(s){
  if(s.phase!=='steal'||s.pending?.target!==0)return;
  const {ownerIds,slot,selectedId}=s.pending;
  const hand=s.p[0].h;
  const byId=new Map(hand.map(c=>[c.id,c]));
  if(Array.isArray(ownerIds)&&ownerIds.length===hand.length&&new Set(ownerIds).size===hand.length&&
     ownerIds.every(id=>byId.has(id))&&(selectedId==null||ownerIds[slot]===selectedId))
    return ownerIds.map(id=>byId.get(id));
  const cards=hand.slice(),at=cards.findIndex(c=>c.id===selectedId);
  if(at>=0&&Number.isInteger(slot)&&cards[slot])[cards[at],cards[slot]]=[cards[slot],cards[at]];
  return cards;
}
function game(n=4,rng=Math.random,loaded=null,openingHand=startingHandSize,fiveEnabled=openingHand===startingHandSize,legacyDeck=openingHand===8,fanRng=rng) {
  if(openingHand!==startingHandSize&&openingHand!==8)throw new RangeError('opening hand size');
  if(!Number.isInteger(n)||n<2||n>8)throw new RangeError('2–8 seats');
  let seq=0;
  const r=(i,source=rng)=>Math.floor(source()*i), pick=xs=>xs[r(xs.length)];
  function shuffle(xs,source=rng){for(let i=xs.length-1;i>0;i--){let j=r(i+1,source);[xs[i],xs[j]]=[xs[j],xs[i]]}return xs}
  const make=(type,num)=>Array.from({length:num},()=>({type,id:++seq}));
  function deal(){
    const extras=make('defuse',count('defuse',n,legacyDeck));
    const p=names.slice(0,n).map((name,i)=>({name,pic:pictures[i],alive:true,h:[extras.pop()],known:[],eliminated:[]}));
    const ordinary=keys.slice(2).flatMap(k=>make(k,count(k,n,legacyDeck)));
    // Previously saved v2 decisions must replay the exact old shuffle and deal.
    const legacy=openingHand===8;
    const pile=shuffle(legacy?[...extras,...ordinary]:ordinary);
    p.forEach(v=>v.h.push(...pile.splice(0,openingHand-1)));
    const deck=shuffle([...pile,...(legacy?[]:extras),...make('bomb',n-1)]);
    return {p,deck,phase:'turn',actor:0,due:1,attacked:false,turn:1,discard:[],log:[],dead:[],pending:null,
      event:null,serial:0,face:null,winner:null,stamps:[],total:seq,n,openingHand,fiveEnabled,legacyDeck};
  }
  const s=loaded||deal();
  s.dir??=1;
  const me=i=>s.p[i], has=(i,type)=>me(i).h.find(c=>c.type===type);
  const alive=()=>s.p.reduce((m,p)=>m+Number(p.alive),0);
  function next(i){for(let a=1;a<=n;a++){const j=(i+a*s.dir+n)%n;if(me(j).alive)return j}}
  function stamp(key){if(!s.stamps.includes(key))s.stamps.push(key)}
  function record(text,who,mode='note',faces=[],privateType=null){
    const e={text,who,mode,faces,privateType,num:++s.serial,turn:s.turn};
    s.event=e;
    if(faces.length)s.face=e;
    s.log.unshift(e); if(s.log.length>160)s.log.length=160;
  }
  function remove(i,id){let h=me(i).h;let at=h.findIndex(c=>c.id===id);return at>=0?h.splice(at,1)[0]:null}
  const discard=(i,id)=>{const c=remove(i,id);if(c)s.discard.push(c);return c};
  function clearKnowledge(){s.p.forEach(p=>p.known=[])}
  function endTurn({attackTo=null,dead=false}={}){
    s.pending=null;s.phase='turn';
    if(alive()===1){
      s.winner=s.p.findIndex(p=>p.alive);s.phase='end';
      if(!s.winner)stamp('last');
      return;
    }
    s.turn++;
    if(dead){s.actor=next(s.actor);s.due=1;s.attacked=false;return}
    if(attackTo!==null){
      s.due=s.attacked?s.due+2:2;
      s.actor=attackTo;s.attacked=true;
    }else if(s.due>1){s.due--}
    else{s.actor=next(s.actor);s.due=1;s.attacked=false}
  }
  function take(bottom){
    const i=s.actor,c=bottom?s.deck.pop():s.deck.shift();
    for(const p of s.p){if(!bottom)p.known.shift();else if(p.known.length>s.deck.length)p.known.pop()}
    const verb=bottom?'从底部摸到':'摸到';
    if(c.type!=='bomb'){
      me(i).h.push(c);
      record(i?names[i]+(bottom?'从底部摸了一张牌':'摸了一张牌'):'你'+verb+'「'+name(c.type)+'」',i,'draw',[],i?null:c.type);
      endTurn();return true;
    }
    const d=has(i,'defuse');
    if(d){
      discard(i,d.id);s.pending={bomb:c};s.phase='defuse';
      record(names[i]+verb+'炸弹，成功泻火！',i,'defuse',['bomb','defuse']);
      if(!i)stamp('save');
    }else{
      me(i).alive=false;me(i).eliminated=[c,...me(i).h.splice(0)];s.dead.push(i);
      record(names[i]+verb+'炸弹，出局了！',i,'out',['bomb']);
      endTurn({dead:true});
    }
    return true;
  }
  function draw(){return s.phase==='turn'&&s.deck.length>0?take(false):false}
  function insert(depth){
    if(s.phase!=='defuse'||!Number.isInteger(depth)||depth<0||depth>s.deck.length)return false;
    const {bomb}=s.pending, owner=s.actor, before=me(owner).known.slice();
    s.deck.splice(depth,0,bomb);clearKnowledge();
    if(depth<=before.length)before.splice(depth,0,bomb);
    me(owner).known=before.slice(0,3);
    record(names[owner]+'已将炸弹藏回牌库',owner,'insert');endTurn();return true;
  }
  function targets(key){
    if(!needsTarget(key))return [];
    return s.p.map((p,i)=>p.alive&&i!==s.actor&&(key==='target'||key==='swap_hand'||p.h.length)?i:-1).filter(i=>i>=0);
  }
  function reclaimOptions(){
    if(s.fiveEnabled!==true||!['turn','reclaim'].includes(s.phase))return [];
    const paid=s.phase==='reclaim'?s.pending.paid:[];
    return s.discard.filter(c=>c.type!=='bomb'&&!paid.includes(c.id)).map(({id,type})=>({id,type}));
  }
  function reclaim(id){
    if(s.phase!=='reclaim'||!Number.isInteger(id)||!reclaimOptions().some(c=>c.id===id))return false;
    const [card]=s.discard.splice(s.discard.findIndex(c=>c.id===id),1),i=s.actor;
    me(i).h.push(card);s.phase='turn';s.pending=null;
    record(names[i]+'从弃牌堆拿回「'+name(card.type)+'」',i,'reclaim',[card.type]);
    if(i===0)stamp('combo');
    return true;
  }
  function play(ids,to=null,wanted=null){
    if(s.phase!=='turn'||!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)return false;
    const actor=s.actor,cards=ids.map(id=>me(actor).h.find(c=>c.id===id));
    if(cards.some(c=>!c))return false;
    const key=classify(cards);
    if(!key||needsTarget(key)&&!targets(key).includes(to))return false;
    if(key==='triple'&&(!keys.includes(wanted)||wanted==='bomb'))return false;
    if(key==='five'&&(to!==null||wanted!==null||!reclaimOptions().length))return false;
    const target=needsTarget(key)?to:key==='attack'?next(actor):null;
    cards.forEach(c=>discard(actor,c.id));
    const title=name(key);
    const targetText=target===null?'':'对'+names[target];
    const effect=key==='triple'?'，要「'+name(wanted)+'」':'';
    record(names[actor]+targetText+'打出「'+title+'」'+effect,actor,'play',cards.map(c=>c.type));
    s.phase='reaction';
    s.pending={source:actor,key,title,target,wanted,negated:false,chain:[],order:[],cursor:0};
    if(key==='five')s.pending.paid=ids.slice();
    setOrder(actor);return true;
  }
  function setOrder(after){
    const q=s.pending;q.order=[];q.cursor=0;
    // Plan by visible seats, not private holdings. Otherwise the time at
    // which the human is prompted gives away which AI holds a veto card.
    for(let k=1;k<n;k++){
      const i=(after+k*s.dir+n)%n;
      if(me(i).alive&&(i!==0||has(i,'nope')))q.order.push(i);
    }
  }
  function responder(){return s.phase==='reaction'?s.pending.order[s.pending.cursor]:undefined}
  function react(i,use){
    if(i===undefined||responder()!==i)return false;
    const q=s.pending;
    if(use){
      const c=has(i,'nope');if(!c)return false;
      discard(i,c.id);q.negated=!q.negated;q.chain.push(i);
      record(names[i]+(q.negated?'用「'+titles.nope+'」拦下「'+q.title+'」':'用「'+titles.nope+'」恢复「'+q.title+'」'),i,'nope',['nope']);
      setOrder(i);
    }else q.cursor++;
    return true;
  }
  function resolve(choosePair=false){
    if(s.phase!=='reaction'||responder()!==undefined)return false;
    const q=s.pending,i=q.source,t=q.target;
    s.phase='turn';s.pending=null;
    if(q.chain.at(-1)===0)stamp('counter');
    if(q.negated){record(names[i]+'的「'+q.title+'」被'+titles.nope+'拦下',i,'cancel');return true}
    switch(q.key){
      case 'reverse':
        s.dir=-s.dir;
        record(names[i]+'打出「反转」，方向改为'+(s.dir===1?'顺':'逆')+'时针！',i,'reverse');endTurn();break;
      case 'swap_tb':{
        const last=s.deck.length-1;
        if(last>0)[s.deck[0],s.deck[last]]=[s.deck[last],s.deck[0]];
        clearKnowledge();
        record(names[i]+'施展「乾坤颠倒」，'+(last>0?'牌顶与牌底已对调！':'牌序不变'),i,'swap_tb');break;
      }
      case 'swap_hand':
        [me(i).h,me(t).h]=[me(t).h,me(i).h];
        record(names[i]+'与'+names[t]+'互换了全部手牌！',i,'swap_hand');break;
      case 'catomic':{
        const bombs=shuffle(s.deck.filter(c=>c.type==='bomb'));
        s.deck=bombs.concat(shuffle(s.deck.filter(c=>c.type!=='bomb')));
        clearKnowledge();record(names[i]+'发动「聚雷术」，所有炸弹已齐聚牌顶！',i,'catomic');endTurn();break;
      }
      case 'skip':record(names[i]+'跳过一个回合',i);endTurn();break;
      case 'attack':case 'target':
        endTurn({attackTo:t});record(names[t]+'要连打 '+s.due+' 个回合',t,'attack');break;
      case 'future':
        me(i).known=s.deck.slice(0,3);
        record(names[i]+'看了顶部 '+me(i).known.length+' 张牌',i,'peek');break;
      case 'alter':
        s.phase='alter';s.pending={source:i,top:s.deck.slice(0,3)};
        record(names[i]+'正在重排顶部的牌',i,'arrange');break;
      case 'shuffle':
        shuffle(s.deck);clearKnowledge();record(names[i]+'洗乱了牌库',i,'shuffle');break;
      case 'bottom':return take(true);
      case 'favor':
        if(me(t).h.length){s.phase='favor';s.pending=q;record(names[t]+'要选一张牌给'+names[i],t,'offer')}
        else record(names[t]+'已没有手牌，「'+titles.favor+'」落空',t);
        break;
      case 'five':
        s.phase='reclaim';s.pending={source:i,paid:q.paid};
        if(!reclaimOptions().length){s.phase='turn';s.pending=null;break}
        record(names[i]+'可从弃牌堆拿回一张牌',i,'reclaim-ready');
        break;
      case 'pair':case 'triple':{
        // Shuffle once after the last veto. The slot order never changes the
        // owner's hand. Only the owner receives the order in their preview.
        if(q.key==='pair'&&choosePair&&me(t).h.length){
          s.phase='steal';
          // Preview is transient. Only the final transfer belongs in the log.
          s.pending={source:i,target:t,key:q.key,slots:shuffle(me(t).h.map(c=>c.id),fanRng),slot:null};
          break;
        }
        const c=q.key==='pair'?pick(me(t).h):has(t,q.wanted);
        if(c)return takeCard(i,t,c.id);
        record(q.key==='triple'?names[t]+'没有「'+name(q.wanted)+'」，落空！':names[t]+'已没有手牌',i);
        break;
      }
    }
    return true;
  }
  function takeCard(i,t,id){
    const c=remove(t,id);if(!c)return false;
    me(i).h.push(c);
    s.phase='turn';s.pending=null;
    const visible=i===0||t===0;
    record(names[i]+'从'+names[t]+'拿到'+(visible?'「'+name(c.type)+'」':'一张牌'),i,'steal',[],visible?c.type:null);
    if(!i)stamp('combo');
    return true;
  }
  function stealPreview(viewer=0){
    if(s.phase!=='steal')return null;
    const {target,slot,slots}=s.pending;
    if(viewer!==target)return {slot};
    // A detached order lets the owner move their entire hand into the fan.
    return {slot,ownerIds:slots.slice(),...(slot!==null?{selectedId:slots[slot]}:{})};
  }
  function selectSteal(slot){
    const q=s.pending;
    if(s.phase!=='steal'||!Number.isInteger(slot)||slot<0||slot>=q.slots.length)return false;
    q.slot=slot;
    return true;
  }
  function steal(slot){
    const q=s.pending;
    if(s.phase!=='steal'||q.slot===null||slot!==q.slot)return false;
    return takeCard(q.source,q.target,q.slots[slot]);
  }
  function autoSteal(){
    if(s.phase!=='steal')return false;
    const q=s.pending;
    if(q.slot!==null)return steal(q.slot);
    // Preserve the seeded bot's one blind draw, then show its slot in the fan.
    const id=pick(me(q.target).h).id;
    return selectSteal(q.slots.indexOf(id));
  }
  function alter(ids){
    if(s.phase!=='alter'||!Array.isArray(ids))return false;
    const {top}=s.pending,i=s.actor;
    if(ids.length!==top.length||new Set(ids).size!==ids.length||ids.some(id=>!top.some(c=>c.id===id)))return false;
    const ordered=ids.map(id=>top.find(c=>c.id===id));
    s.deck.splice(0,top.length,...ordered);clearKnowledge();me(i).known=ordered.slice();
    s.pending=null;s.phase='turn';record(names[i]+'已重新排好顶部 '+top.length+' 张',i,'arranged');return true;
  }
  function gift(id){
    if(s.phase!=='favor')return false;
    const {source:i,target:t}=s.pending,c=remove(t,id);if(!c)return false;
    me(i).h.push(c);const visible=i===0||t===0;
    record(names[t]+'给了'+names[i]+(visible?'「'+name(c.type)+'」':'一张牌'),t,'gift',[],visible?c.type:null);
    s.pending=null;s.phase='turn';return true;
  }
  function humanAction(){
    switch(s.phase){
      case 'end':return false;
      case 'reaction':return responder()===0;
      case 'favor':return s.pending.target===0;
      default:return s.actor===0;
    }
  }
  function value(c){return {defuse:20,reverse:7,catomic:8,swap_hand:6,swap_tb:4,attack:9,target:9,skip:7,nope:7,alter:6,bottom:4,shuffle:4,future:4,favor:3,wild:3}[c.type]||1}
  function bot(choosePair=false){
    if(humanAction()||s.phase==='end')return false;
    const i=s.actor,h=me(i).h,q=s.pending;
    if(s.phase==='reaction'){
      const p=responder();if(p===undefined)return resolve(choosePair);
      const stop=q.target===p||q.key==='shuffle'&&me(p).known[0]?.type!=='bomb'&&me(p).known.length;
      const intends=q.negated?(q.source===p&&rng()<.75):(stop&&rng()<.76);
      return react(p,!!(intends&&has(p,'nope')));
    }
    if(s.phase==='steal')return autoSteal();
    if(s.phase==='defuse')return insert(s.due===1&&rng()<.62?0:s.due>1?s.deck.length:r(s.deck.length+1));
    if(s.phase==='reclaim')return reclaim(reclaimOptions().sort((a,b)=>value(b)-value(a))[0]?.id);
    if(s.phase==='favor')return gift([...me(q.target).h].sort((a,b)=>value(a)-value(b))[0].id);
    if(s.phase==='alter'){
      let top=[...q.top].sort((a,b)=>(b.type==='bomb'?-50:value(b))-(a.type==='bomb'?-50:value(a)));
      if(s.due===1&&top.length===3&&top[2].type==='bomb')[top[1],top[2]]=[top[2],top[1]];
      return alter(top.map(c=>c.id));
    }
    const known=me(i).known[0]?.type, risk=(alive()-1)/s.deck.length, hazard=known==='bomb',
      exposed=!has(i,'defuse'), danger=hazard||(!known&&risk>.29&&exposed)||s.attacked&&s.due>1;
    if(s.fiveEnabled&&exposed&&h.length>=5&&reclaimOptions().some(c=>c.type==='defuse')){
      const candidates=[...new Map([...h].sort((a,b)=>value(b)-value(a)).map(c=>[c.type,c])).values()].sort((a,b)=>value(a)-value(b)).slice(0,5);
      if(candidates.length===5&&play(candidates.map(c=>c.id)))return true;
    }
    const single=(k,t=null)=>{const c=has(i,k);return c?play([c.id],t):false};
    const aims=targets('target');
    if(danger){
      if(single('target',pick(aims))||single('attack')||single('skip')||single('reverse')||single('catomic'))return true;
      if(hazard&&s.deck.length>1&&(single('swap_tb')||single('bottom')))return true;
      if(single('alter')||single('shuffle'))return true;
    }
    if(exposed&&has(i,'swap_hand')){
      const rich=aims.sort((a,b)=>me(b).h.length-me(a).h.length)[0];
      if(me(rich).h.length>=h.length&&single('swap_hand',rich))return true;
    }
    if(!known&&(risk>.20||exposed||rng()<.16)&&(single('alter')||single('future')))return true;
    const others=targets('favor');
    if(others.length){
      const t=pick(others);
      const sets=cats.map(k=>h.filter(c=>c.type===k).concat(h.filter(c=>c.type==='wild'))).sort((a,b)=>b.length-a.length);
      const best=sets[0]||[];
      if(best.length>=3&&(exposed||rng()<.55))return play(best.slice(0,3).map(c=>c.id),t,'defuse');
      if(best.length>=2&&(h.length>6||exposed||rng()<.25))return play(best.slice(0,2).map(c=>c.id),t);
      if((exposed||rng()<.18)&&single('favor',t))return true;
    }
    if(!known&&rng()<.09&&(single('target',pick(aims))||single('attack')))return true;
    if(!known&&rng()<.1&&single('bottom'))return true;
    return draw();
  }
  function advanceBots(choosePair=false){
    const before=s.serial;
    if(!bot(choosePair))return false;
    while(s.phase==='reaction'&&!humanAction()&&s.serial===before){
      if(!bot(choosePair))break;
    }
    return true;
  }
  if(!loaded)record(n+' 人入座，'+(n-1)+' 张炸弹已混入牌库',0,'deal');
  return {s,draw,insert,targets,play,reclaimOptions,reclaim,responder,react,resolve,gift,alter,stealPreview,selectSteal,steal,autoSteal,bot,advanceBots,humanAction,alive,next};
}
const api={stealHand,actionPerspective,startingHandSize,C,keys,cats,singles,names,pictures,combos,classify,match,needsTarget,count,name,game,defaultSpeed,interval,suggestion};
if(typeof module!=='undefined')module.exports=api;else root.NightMarket=api;
})(globalThis);
