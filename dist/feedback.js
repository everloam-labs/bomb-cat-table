/* Public UI cues only. No requests, rules, storage or gameplay timers. */
(function (root) {
'use strict';
const badges=Object.freeze({
  play:['play','出牌'],draw:['draw','摸牌'],defuse:['safe','泻火'],
  out:['danger','炸弹'],insert:['safe','回插'],nope:['block','否决'],
  cancel:['block','被拦'],offer:['target','索要'],gift:['target','交牌'],
  steal:['target','拿牌'],attack:['target','攻击'],shuffle:['play','洗牌'],
  peek:['play','看牌'],reclaim:['play','取牌']
});
function turn({intro,phase,human,who,chosen,target,actor,attacked,due,first,alive}){
  if(intro)return {tone:'waiting',title:'正在发牌'};
  if(phase==='end')return {tone:'result',title:who+'获胜'};
  if(!alive)return {tone:'waiting',title:'观战 · '+who+'在行动'};
  if(chosen)return {tone:'choice',title:target?'目标：'+target:'选一位对手'};
  let title;
  switch(phase){
    case 'reaction': title=human?'回应：否决或放行':'等待否决回应';break;
    case 'favor': title=human?'选一张手牌交给'+actor:'等'+who+'交牌';break;
    case 'defuse': title=human?'泻火成功 · 藏炸弹':'等'+who+'藏炸弹';break;
    case 'alter': title=human?'重排牌顶':'等'+who+'重排';break;
    case 'reclaim': title=human?'选一张弃牌':'等'+who+'选弃牌';break;
    default: title=human?(first?'你先手':'轮到你'):who+'在行动';
  }
  return {tone:human?(phase==='turn'?'ready':'choice'):'waiting',title,
    debt:phase==='turn'&&attacked?due:null};
}
function outcome(e,source){
  if(!e||!source||!Number.isInteger(source.target)||!Number.isInteger(source.source))return null;
  // Do not send a pre-resolution cue (play, nope, cancel) or imply a triple succeeded
  // when the requested card was absent (note). Gift direction is reversed.
  if(!['attack','offer','steal','gift'].includes(e.mode))return null;
  return {from:e.mode==='gift'?source.target:source.source,to:e.mode==='gift'?source.source:source.target};
}
function create(doc){
  let badge, cue;
  const get=id=>doc.getElementById(id);
  const remove=()=>{cue?.remove();cue=null};
  function event(mode){
    const ticker=get('ticker'),state=badges[mode];
    if(!ticker||!ticker.insertBefore||!doc.createElement)return;
    if(!badge){
      badge=doc.createElement('span');badge.id='actionBadge';
      badge.setAttribute('aria-hidden','true');
      ticker.insertBefore(badge,ticker.firstChild);
    }
    if(state){badge.dataset.tone=state[0];badge.textContent=state[1]}
    badge.hidden=!state;
  }
  function targets({valid=[],selected=null,pending=null,hit=null}){
    const selectedSeats=new Set(valid);
    for(const el of doc.querySelectorAll?.('#opponents .opponent, #self')||[]){
      const i=el.id==='self'?0:Number(el.id.slice(4));
      el.classList.toggle('v10-target-eligible',selectedSeats.has(i));
      el.classList.toggle('v10-target-chosen',i===selected);
      el.classList.toggle('v10-target-pending',i===pending);
      el.classList.toggle('v10-target-hit',i===hit);
    }
  }
  function impact({from,to},at,move=true,speed=1){
    remove();
    const layer=get('motions'),fromRect=at(from),toRect=at(to);
    if(!move||!layer||!fromRect?.width||!toRect?.width||!layer.append||!doc.createElement)return;
    const x=fromRect.left+fromRect.width/2,y=fromRect.top+fromRect.height/2;
    const dx=toRect.left+toRect.width/2-x,dy=toRect.top+toRect.height/2-y;
    const d=Math.hypot(dx,dy);
    if(d<34)return;
    const el=doc.createElement('span');
    el.className='v10-target-streak';
    el.setAttribute('aria-hidden','true');
    el.style.left=x+'px';el.style.top=y+'px';el.style.width=d+'px';
    el.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
    el.style.setProperty('--streak-time',Math.round(Math.max(105,225/Math.sqrt(Math.max(.5,speed))))+'ms');
    cue=el;
    el.addEventListener('animationend',()=>{if(cue===el)remove();else el.remove()},{once:true});
    layer.append(el);
  }
  return Object.freeze({event,targets,impact,clear:remove});
}
const api=Object.freeze({turn,outcome,create});
if(typeof module!=='undefined')module.exports=api;else root.MiaoFeedback=api;
})(globalThis);
