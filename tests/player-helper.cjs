'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {surface}=require('../tools/surface.cjs');
const {resume}=require('../dist/session.js');
const create=(n,seed)=>resume(JSON.stringify({v:2,n,seed,moves:[]}));
const scene=fs.readFileSync(path.resolve(__dirname,'scenes/table-01.json'),'utf8');
function virtual(){
  let id=0,t=0;
  const jobs=new Map();
  const byTime=()=>[...jobs.values()].sort((a,b)=>a.at-b.at||a.id-b.id)[0];
  function tick(ms){
    const end=t+ms;
    let j=byTime(),limit=5000;
    while(j&&j.at<=end){
      if(--limit<0)throw Error('timer recursion');
      jobs.delete(j.id);t=j.at;j.fn();j=byTime();
    }
    t=end;
  }
  return {now:()=>t,setTimeout(fn,delay){jobs.set(++id,{id,fn,at:t+delay});return id},
    clearTimeout:i=>jobs.delete(i),tick,
    step(){const j=byTime();if(!j)throw Error('no more timers');tick(Math.max(0,j.at-t))}};
}
function desk(opts={}){
  let dom;
  const clock=virtual();
  const player=surface({snapshot:scene,...opts,clock,observe:data=>{dom=data}});
  const read=()=>player.call('miao_read_table',{});
  const act=(action,params={},state=read())=>player.call('miao_'+action,{revision:state.revision,...params});
  const ok=(action,params={},state=read())=>{
    const v=act(action,params,state);assert.equal(v.ok,true,action+' failed '+v.error?.code+' at '+state.phase+'/'+state.dialog+'/'+state.blocked);
    assert.notEqual(v.revision,state.revision);return v;
  };
  const until=(condition,n=600)=>{
    let v=read();
    for(let i=0;i<n;i++){
      if(condition(v))return v;
      clock.step();v=read();
    }
    throw Error('clock stalled in '+v.phase);
  };
  const settled=()=>until(v=>v.ok&&!v.blocked);
  const by=(id,act)=>dom.nodes.get(id)?.children.find(n=>n.dataset.act===act);
  const click=(b,kind='key')=>{
    assert.ok(b&&!b.disabled&&b.isConnected,'missing live control');
    if(kind==='key')b.focus();
    else {
      dom.emit('doc/pointerdown',{target:b,pointerId:72,isPrimary:true});
      dom.emit('doc/pointerup',{target:b,pointerId:72,isPrimary:true});
    }
    dom.emit('doc/click',{target:b,detail:kind==='key'?0:1,pointerId:kind==='key'?-1:72});
  };
  return {dom,clock,player,read,act,ok,until,settled,by,click,stop:()=>player.stop()};
}
function find(n,condition,limit=18000){
  for(let seed=0;seed<limit;seed++){
    const g=create(n,seed);if(condition(g.s.p[0].h.map(c=>c.type),g.s,g))return create(n,seed).snapshot();
  }
  throw Error('No legal review opening');
}
module.exports={desk,find,scene};

