/* Local-only replay. Never trust a saved deck, log message, card label, or
 * HTML: replay bounded, validated decisions through the same rule engine. */
(function(root){
'use strict';
const rules=typeof module!=='undefined'?require('./engine.js'):root.NightMarket;
const ai=typeof module!=='undefined'?require('./ai-personas.js'):root.MiaoAI;
const LEGACY_VERSION=2, FOUR_VERSION=3, FIVE_COMBO_VERSION=4, VERSION=5;
const uint=n=>Number.isInteger(n)&&n>=0&&n<=0xffffffff;
function seed(){
  try{return crypto.getRandomValues(new Uint32Array(1))[0]}
  catch{return Math.floor(Math.random()*4294967296)}
}
function random(seed){
  // Mulberry32, independent of cosmetic randomness.
  return ()=>{
    let a=seed=(seed+0x6D2B79F5)>>>0;
    a=Math.imul(a^a>>>15,a|1);a^=a+Math.imul(a^a>>>7,a|61);
    return ((a^a>>>14)>>>0)/4294967296;
  };
}
const ids=(v,max=3)=>Array.isArray(v)&&v.length>0&&v.length<=max&&v.every(x=>uint(x)&&x>0&&x<=118);
const slot=xs=>xs.length===1&&uint(xs[0]);
const validators={
  draw:xs=>!xs.length,
  play:xs=>xs.length>0&&xs.length<=3&&ids(xs[0],5)&&(xs[1]==null||uint(xs[1])&&xs[1]<8)&&
    (xs[2]==null||rules.keys.slice(1).includes(xs[2])),
  react:xs=>xs.length===2&&xs[0]===0&&typeof xs[1]==='boolean',
  insert:xs=>xs.length===1&&uint(xs[0])&&xs[0]<=118,
  gift:xs=>xs.length===1&&uint(xs[0])&&xs[0]>0&&xs[0]<=118,
  alter:xs=>xs.length===1&&ids(xs[0]),
  reclaim:xs=>xs.length===1&&uint(xs[0])&&xs[0]>0&&xs[0]<=118,
  aiChoice:xs=>xs.length===1&&uint(xs[0]),
  selectSteal:slot,
  steal:slot,
  // The opt-in belongs to the resolution step. Saved moves and clients
  // without it keep their original one-step result and random stream.
  advanceBots:xs=>!xs.length||xs.length===1&&xs[0]===true
};
function createVersion(n,initialSeed,version){
  if(!uint(initialSeed))throw new TypeError('invalid table seed');
  // A private permutation must not change future deck shuffles or bot choices.
  const rng=random(initialSeed),fanRng=random(initialSeed^0x726f77);
  const g=rules.game(n,rng,null,version===LEGACY_VERSION?8:rules.startingHandSize,version>=FIVE_COMBO_VERSION,version<=FIVE_COMBO_VERSION,fanRng);
  const saved={v:version,n,seed:initialSeed,moves:[]};
  // Replay the validated candidate, never call the model or accept arbitrary engine methods.
  let depth;
  g.aiChoice=index=>{
    const i=g.s.phase==='reaction'?ai.responder(g):g.s.actor;
    if(!i)return false;
    const action=ai.choices(g,i)[index];
    if(!action)return false;
    if(g.s.phase==='reaction')while(g.responder()!==i)g.react(g.responder(),false);
    if(action.method==='insert')depth=action.args[0];
    return g[action.method](...action.args);
  };
  const session={personas:ai.assign(n,random(initialSeed^0x918bc2),g.s.p.map((_,i)=>i).slice(1)),s:g.s,alive:g.alive,next:g.next,targets:g.targets,reclaimOptions:g.reclaimOptions,humanAction:g.humanAction,responder:g.responder,stealPreview:g.stealPreview,
    snapshot:()=>JSON.stringify(saved)};
  for(const key of Object.keys(validators)){
    session[key]=(...args)=>{
      if(!validators[key](args)||g.s.phase==='end'||(key==='advanceBots'||key==='aiChoice')===g.humanAction())return false;
      const before=g.s.serial,previous=g.s.pending;
      depth=undefined;
      if(key==='advanceBots'&&g.s.phase==='defuse'){
        depth=ai.ruleDepth(g.s,rng);
        if(!g.insert(depth))return false;
      }else if(!g[key](...args))return false;
      if(before!==g.s.serial)ai.remember(g.s,previous,depth);
      // Rebuild lifetime totals during replay, even after the log rolls over.
      const {mode,who}=g.s.event;
      if(before!==g.s.serial&&(mode==='defuse'||mode==='nope')){
        const player=g.s.p[who],field=mode==='defuse'?'defusedCount':'nopeCount';
        player[field]=(player[field]||0)+1;
      }
      // Repeated previews have no game or RNG effects. Keep only the last.
      if(key==='selectSteal'&&saved.moves.at(-1)?.[0]===key)saved.moves.pop();
      saved.moves.push([key,...args.map(x=>Array.isArray(x)?x.slice():x)]);
      return true;
    };
  }
  return session;
}
function create(n,initialSeed=seed()){return createVersion(n,initialSeed,VERSION)}
function resume(json){
  try{
    if(typeof json!=='string'||json.length>65536)return null;
    const data=JSON.parse(json);
    if((data.v!==VERSION&&data.v!==FIVE_COMBO_VERSION&&data.v!==FOUR_VERSION&&data.v!==LEGACY_VERSION)||!uint(data.seed)||!uint(data.n)||data.n<2||data.n>8||
       !Array.isArray(data.moves)||data.moves.length>1200)return null;
    const table=createVersion(data.n,data.seed,data.v);
    for(const row of data.moves){
      if(!Array.isArray(row)||row.length>4||typeof row[0]!=='string'||!Object.prototype.hasOwnProperty.call(validators,row[0]))return null;
      if(!table[row[0]](...row.slice(1)))return null;
    }
    return table;
  }catch{return null}
}
function vault(storage,key){
  return {
    load(){
      try{return resume(storage().getItem(key))}catch{return null}
    },
    save(table){
      try{
        storage().setItem(key,table.snapshot());
        return true;
      }catch{return false} // no storage access is required to play
    }
  };
}
const api={create,resume,vault};
if(typeof module!=='undefined')module.exports=api;else root.MiaoSession=api;
})(globalThis);
