'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {plan,create,handThrow}=require('../dist/motion.js');
const {create:foley}=require('../dist/foley.js');
const source={left:372,top:593,width:64,height:92,faceWidth:63,faceTilt:-4};
const config={dx:194,dy:245,source,rest:3,width:112,duration:299};
const coords=f=>f.transform.match(/translate3d\(([-\d.]+)px,([-\d.]+)px/).slice(1).map(Number);
const hypot=f=>Math.hypot(...coords(f));
test('known hand origin winds back, accelerates into pitch and lands without a rubber bounce',()=>{
  const {frames,target,shadow,releaseMs,contactMs}=handThrow(config);
  assert.deepEqual(frames.map(x=>x.offset),[0,.13,.43,.65,.79,.94,1]);
  assert.deepEqual(coords(frames[0]),[194,245]);
  assert.match(frames[0].transform,/rotate\(-4deg\) scale\(0\.56\)$/);
  assert.ok(hypot(frames[1])>hypot(frames[0]));assert.ok(hypot(frames[2])<hypot(frames[0])*.56);
  assert.match(frames[2].transform,/perspective\(540px\) rotateX\(-18deg\)/);
  assert.ok(hypot(frames[4])<=3.81);assert.ok(coords(frames[4]).every(x=>x>0));
  assert.deepEqual(coords(frames[5]),[0,0]);
  assert.equal(frames[5].transform,frames[6].transform);
  assert.equal(frames[5].easing,'steps(1,end)');
  assert.deepEqual(frames.map(f=>f.opacity),[1,1,1,1,1,1,0]);
  assert.deepEqual(target.map(f=>f.opacity),[0,0,1]);assert.equal(target[1].easing,'steps(1,end)');
  assert.ok(shadow[1].opacity>shadow[2].opacity);
  assert.ok(Math.abs(releaseMs-38.87)<.001);assert.ok(Math.abs(contactMs-236.21)<.001);
});
test('regular, double-speed, fastest and crowded combo budgets retain definite contact and handoff',()=>{
  for(const [speed,count,beat] of [[.5,1,550],[1,5,550],[2,3,275],[4,1,145],[4,5,180]]){
    const p=plan({mode:'play',speed,count,beat});
    assert.ok(p.end+18<=beat);
    for(const time of p.times){
      const shot=handThrow({...config,duration:time.duration});assert.ok(shot,JSON.stringify(p));
      assert.ok(shot.contactMs<time.duration);assert.ok(shot.frames.at(-2).offset>.8);
      assert.equal(shot.frames.some(f=>f.offset===.13),time.duration>=185);
      assert.equal(shot.target.at(-1).offset,1);
    }
  }
  for(const edge of [{width:2},{duration:87},{dx:0,dy:0},{source:{...source,top:Infinity}}])
    assert.equal(handThrow({...config,...edge}),null);
});
function rack({fail=false}={}){
  const found=[],children=[],listeners={};
  const fake=(label,isMovement=false)=>({label,style:{},attrs:{},className:'',
    setAttribute(k,v){this.attrs[k]=v},
    querySelector(){return fake('shadow')},
    animate(keys,options){if(isMovement&&fail)throw Error('WAAPI unavailable');
      const rec={label:this.className||label,keys,options,cancelled:false};found.push(rec);
      return {cancel(){rec.cancelled=true}};
    },
    remove(){const i=children.indexOf(this);if(i!==-1)children.splice(i,1)}
  });
  const target={...fake('target'),offsetWidth:112,offsetHeight:165,style:{getPropertyValue:()=>3}};
  const host={createElement(){return fake('movement',true)}},
    reduced={matches:false,addEventListener(k,v){listeners[k]=v}},
    layer={appendChild(c){children.push(c)},replaceChildren(){children.length=0}};
  const fx=create({host,layer,reduced,card:type=>'<b>'+type+'</b>',back:'back',now:()=>0});
  const item={type:'skip',fromHand:true,source,dest:{left:140,top:188,width:112,height:165},target};
  return {fx,item,found,children,reduced,listeners};
}
test('runtime applies human pose only when signaled, hides the moving copy from accessibility, and releases one foley for a combo',()=>{
  const a=rack(),sounds=[];
  try{
    assert.equal(a.fx.fly([a.item,a.item],{mode:'play',speed:1,beat:550,onThrow:t=>sounds.push(t)}),351);
    assert.equal(a.children.length,2);
    assert.ok(a.children.every(el=>el.attrs['aria-hidden']==='true'&& el.innerHTML.includes('skip')));
    assert.equal(a.found.filter(f=>f.label.includes('table-throw')).length,2);
    assert.equal(a.found.filter(f=>f.label==='shadow').length,2);
    assert.equal(a.found.filter(f=>f.label==='target').length,2);
    assert.equal(sounds.length,1);assert.equal(a.fx.delay(),369);
    a.reduced.matches=true;a.listeners.change();
    assert.equal(a.fx.delay(),0);assert.equal(a.children.length,0);
    assert.ok(a.found.every(r=>r.cancelled));
    assert.equal(a.fx.fly([a.item],{mode:'play',onThrow:t=>sounds.push(t)}),0);
    assert.equal(sounds.length,1);
  }finally{a.fx.clear()}
});
test('legacy CPU and hidden information pathways are unchanged; unsupported movement falls open',()=>{
  const a=rack(),sounds=[];
  try{
    a.fx.fly([{...a.item,fromHand:false}],{mode:'play',onThrow:t=>sounds.push(t)});
    assert.equal(a.found[0].keys[0].opacity,.86);
    a.fx.clear();a.found.length=0;
    for(const [mode,type] of [['nope','nope'],['draw',null],['defuse','bomb']]){
      a.fx.fly([{...a.item,type}],{mode,onThrow:t=>sounds.push(t)});
      assert.ok(a.found.every(f=>!f.label.includes('table-throw')));
      a.fx.clear();a.found.length=0;
    }
    assert.equal(sounds.length,0);
  }finally{a.fx.clear()}
  const b=rack({fail:true});
  try{
    assert.equal(b.fx.fly([b.item],{mode:'play',onThrow:t=>sounds.push(t)}),299);
    assert.equal(sounds.length,0);assert.equal(b.children.length,0);assert.equal(b.found.length,0);
  }finally{b.fx.clear()}
});
test('destination WAAPI rejection cancels just that clone, does not delay visible face or claim a foley',()=>{
  const a=rack(),notes=[];
  try{
    const bad={...a.item,target:{...a.item.target,animate(){throw Error('target unavailable')}}};
    a.fx.fly([a.item,bad],{mode:'play',speed:1,beat:550,onThrow:t=>notes.push(t)});
    assert.equal(a.children.length,1);
    const flights=a.found.filter(f=>f.label.includes('table-throw'));
    assert.deepEqual(flights.map(f=>f.cancelled),[false,true]);
    assert.equal(notes.length,1);
    a.fx.clear();notes.length=0;
    a.fx.fly([bad],{mode:'play',speed:1,beat:550,onThrow:t=>notes.push(t)});
    assert.equal(a.children.length,0);
    assert.equal(notes.length,0);
  }finally{a.fx.clear()}
});
test('enabled foley follows release/contact offsets and cancels all scheduled nodes on silence',()=>{
  const notes=[], param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
  const createNote=kind=>({kind,starts:[],stops:[],frequency:param(),
    start(t){this.starts.push(t)},stop(t){this.stops.push(t)},connect(){},disconnect(){}});
  class Context{
    constructor(){this.state='running';this.currentTime=16;this.destination={};this.sampleRate=1000}
    createGain(){return {gain:param(),connect(){},disconnect(){}}}
    createOscillator(){const n=createNote('tone');notes.push(n);return n}
    createBufferSource(){const n=createNote('paper');notes.push(n);return n}
    createBuffer(i,length){return {getChannelData:()=>new Float32Array(length)}}
    createBiquadFilter(){return {frequency:param(),Q:{},connect(){}}}
  }
  let active=true;const f=foley({host:{AudioContext:Context},enabled:()=>active});f.unlock();
  f.play('throw',1,{releaseMs:38.87,contactMs:236.21});
  assert.deepEqual(notes.map(n=>n.kind),['paper','paper','tone']);
  assert.deepEqual(notes.map(n=>Math.round((n.starts[0]-16)*1000)),[39,236,236]);
  f.silence();assert.ok(notes.every(n=>n.stops.length===2&&n.stops.at(-1)===undefined));
  active=false;f.play('throw',1,{releaseMs:39,contactMs:236});
  assert.equal(notes.length,3);
});
