const test=require('node:test');
const assert=require('node:assert/strict');
const {interval}=require('../dist/engine.js');
const {plan,create}=require('../dist/motion.js');
const foley=require('../dist/foley.js');
test('a complete landing at every speed, count, and spectator setting; no special action is clipped',()=>{
  for(const speed of [1,2,4])for(const alive of [true,false]){
    for(const mode of ['play','defuse','out','nope','draw','steal','insert'])for(const count of [1,2,3]){
      const beat=interval({event:{mode,faces:Array(count)},p:[{alive}],phase:'turn'},speed);
      const v=plan({mode,speed,beat,count});
      assert.equal(v.times.length,count);
      assert.ok(v.times.every(q=>q.duration>=94));
      assert.equal(v.times.at(-1).delay+v.duration,v.end);
      assert.ok(v.end<=beat-22,JSON.stringify({mode,speed,count,beat,v}));
      if(mode==='play'&&count===3&&alive)console.log('triple',speed,beat,v.duration,v.gap,v.end);
    }
  }
  assert.equal(plan({mode:'play',speed:1,count:3,reduced:true}).end,0);
});
function makeLane(){
  let now=0;const flights=[],children=[],events={};let uid=0;
  const createElement=()=>({
    id:++uid,style:{},animate(keys,options){
      const record={node:this,keys,options,cancelled:false};
      flights.push(record);return {cancel(){record.cancelled=true}};
    },remove(){children.splice(children.findIndex(el=>this===el),1)}
  });
  const layer={appendChild(el){children.push(el)},replaceChildren(){children.length=0}};
  const reduced={matches:false,addEventListener(type,fn){events[type]=fn}};
  const fx=create({host:{createElement},layer,reduced,card:t=>'<span>'+t+'</span>',back:'<img>',now:()=>now});
  return {fx,children,flights,change(reduce){reduced.matches=reduce;events.change()},pass(t){now+=t}};
}
test('in-flight faces live outside pile and hand; clear on restart or motion preference change',()=>{
  const {fx,children,flights,change,pass}=makeLane();
  const source={left:31,top:520,width:65,height:96},dest={left:230,top:120,width:80,height:120};
  const target={offsetWidth:80,offsetHeight:120,animate(){}};
  const items=['fish','fish','wild'].map(type=>({type,target,source,dest}));
  const end=fx.fly(items,{mode:'play',speed:4,beat:180});
  assert.equal(children.length,3);assert.equal(flights.length,3);
  assert.equal(flights.at(-1).options.delay+flights.at(-1).options.duration,end);
  items.length=0;delete target.animate;assert.equal(children.length,3);
  assert.equal(fx.delay(),end+18);
  pass(end+18);assert.equal(fx.delay(),0);
  fx.clear();assert.equal(children.length,0);assert.ok(flights.every(v=>v.cancelled));
  fx.fly([{source,dest}],{mode:'draw',speed:1,beat:600});
  assert.equal(children[0].innerHTML,'<img>');
  change(true);assert.equal(children.length,0);assert.equal(fx.delay(),0);
  fx.fly([{source,dest}],{mode:'draw'});assert.equal(children.length,0);
  change(false);
  fx.fly([{source,dest,tag:'deal'}],{mode:'deal'});
  fx.fly([{source,dest}],{mode:'draw'});
  fx.clear('deal');assert.equal(children.length,1);fx.clear();assert.equal(children.length,0);
});
test('foley never autoplays; mute and background stop pending voices',()=>{
  let built=0,allowed=false,sent=0,stopped=0,suspended=0;
  const param=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){}});
  class Audio {
    constructor(){built++;this.state='running';this.currentTime=0;this.destination={};this.sampleRate=44100}
    createGain(){return {gain:param(),connect(){}}}
    createOscillator(){return {connect(){},frequency:param(),start(){sent++},stop(when){if(when===undefined)stopped++}}}
    createBuffer(){return {getChannelData:()=>new Float32Array(44100)}}
    createBufferSource(){return this.createOscillator()}
    createBiquadFilter(){return {...this.createOscillator(),Q:param()}}
    suspend(){suspended++;this.state='suspended'}
    resume(){this.state='running'}
  }
  const mix=foley.create({host:{AudioContext:Audio},enabled:()=>allowed});
  mix.unlock();mix.play('deal');assert.equal(built,0);
  allowed=true;mix.play('deal');mix.resume();assert.equal(built,0);
  mix.unlock();mix.play('play');assert.ok(sent>=2);assert.equal(built,1);
  mix.silence();assert.equal(stopped,sent);
  const count=sent;allowed=false;mix.play('tap');assert.equal(sent,count);
  allowed=true;mix.play('nope');mix.pause();assert.equal(stopped,sent);assert.equal(suspended,1);
  mix.resume();mix.play('shuffle');assert.ok(sent>stopped);mix.silence();
});

