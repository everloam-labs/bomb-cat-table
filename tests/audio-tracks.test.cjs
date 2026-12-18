'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const bgm=require('../dist/bgm.js'),voice=require('../dist/voice.js'),foley=require('../dist/foley.js');

function storage(){
  const saved=new Map();
  return {getItem:key=>saved.get(key)??null,setItem:(key,value)=>saved.set(key,value)};
}

test('music stays inert without a browser, with denied storage or before a gesture',()=>{
  for(const host of [{},{get localStorage(){throw Error('denied')},AudioContext:class{constructor(){throw Error('no audio')}}}]){
    const music=bgm.create(host);
    assert.equal(music.enabled,true);assert.equal(music.volume,.24);
    music.resume();music.unlock();music.setVolume(.1);music.toggle();music.pause();
  }
});

test('a single rendered loop follows visibility, menu pause, volume and saved mute independently',()=>{
  const listeners={},sources=[],buses=[],contexts=[];
  const host={localStorage:storage(),document:{hidden:false,addEventListener(k,fn){listeners[k]=fn}},
    AudioContext:class{
      constructor(){contexts.push(this);this.state='running'}
      createGain(){const bus={gain:{},connect(){}};buses.push(bus);return bus}
      createBuffer(channels,length,rate){
        assert.equal(channels,1);assert.ok(rate>=8000);
        const data=new Float32Array(length);
        return {getChannelData:()=>data};
      }
      createBufferSource(){return {connect(){},start(){sources.push(this)}}}
      suspend(){this.state='suspended'}
      resume(){this.state='running'}
    }};
  const m=bgm.create(host);
  m.resume();listeners.visibilitychange();assert.equal(contexts.length,0);
  m.unlock();m.unlock();
  assert.equal(sources.length,1);assert.equal(sources[0].loop,true);
  const data=sources[0].buffer.getChannelData(0);
  assert.ok(data.some(x=>Math.abs(x)>.05));
  assert.ok(data.every(x=>Number.isFinite(x)&&Math.abs(x)<1));
  assert.ok(Math.abs(data[0]-data.at(-1))<.005);
  const gain=buses[0].gain,ctx=contexts[0];
  assert.equal(gain.value,.24);
  m.setVolume(.31);assert.equal(gain.value,.31);assert.equal(host.localStorage.getItem('miao.bgmVol'),'0.31');
  host.document.hidden=true;listeners.visibilitychange();
  assert.equal(gain.value,0);assert.equal(ctx.state,'suspended');
  m.pause();host.document.hidden=false;listeners.visibilitychange();
  assert.equal(ctx.state,'suspended');
  m.resume();assert.equal(ctx.state,'running');assert.equal(gain.value,.31);
  m.toggle();assert.equal(gain.value,0);assert.equal(host.localStorage.getItem('miao.bgm'),'off');
  const restored=bgm.create(host);
  assert.equal(restored.volume,.31);assert.equal(restored.enabled,false);
  restored.unlock();assert.equal(contexts.length,1);
  m.toggle();assert.equal(gain.value,.31);assert.equal(sources.length,1);
  const f=foley.create({host,enabled:()=>true});f.unlock();
  assert.equal(buses[1].gain.value,.76);f.setVolume(.5);
  assert.equal(buses[1].gain.value,.38);assert.equal(gain.value,.31);
  assert.equal(foley.create({host,enabled:()=>true}).volume,.5);
});

test('rapid priority cues invalidate older starts and failures on a single media element',async()=>{
  let element,instances=0,time=0;
  const attempts=[];
  const host={localStorage:storage(),Audio:class{
    constructor(){element=this;instances++}
    play(){
      assert.notEqual(this.paused,false);
      this.paused=false;
      return new Promise((resolve,reject)=>attempts.push({file:this.src,reject}));
    }
    pause(){this.paused=true}
  }};
  const v=voice.create(host,()=>time);
  v.unlock();v.setVolume(.37);assert.equal(voice.create(host).volume,.37);
  assert.ok(v.play('attack'));element.currentTime=.6;
  assert.ok(v.play('boom'));assert.equal(element.paused,true);assert.equal(element.currentTime,0);
  assert.ok(v.play('defuse'));assert.ok(v.play('nope',1,2));
  assert.equal(v.play('skip'),false);
  await Promise.resolve();
  assert.equal(instances,1);assert.equal(attempts.length,3);
  assert.equal(element.src,'sfx/v-nope-2.mp3');assert.equal(element.volume,.37);
  attempts[1].reject(Error('interrupted'));await Promise.resolve();
  assert.equal(v.play('peek'),false);
  element.paused=true;element.onended();
  assert.ok(v.play('peek'));v.setVolume(.12);assert.equal(element.volume,.12);
  time=319;assert.equal(v.play('peek'),false);
  time=320;assert.ok(v.play('peek'));assert.ok(v.play('win',4));
  await Promise.resolve();assert.equal(element.src,'sfx/v-win.mp3');
  v.silence();assert.ok(element.paused);
});

test('all 14 bundled lines are reachable with separate defuse and insert lines',t=>{
  t.mock.method(Math,'random',()=>0);
  let audio,time=0;
  const v=voice.create({Audio:class{
    constructor(){audio=this}
    pause(){this.paused=true}
    play(){this.paused=false}
  }},()=>time);
  v.unlock();
  const files=new Set();
  function play(kind,count){
    time+=321;assert.ok(v.play(kind,1,count));
    files.add(audio.src);v.stop();return audio.src;
  }
  for(const kind of ['attack','peek','alter','skip','steal','win'])play(kind);
  for(let count=1;count<=3;count++)assert.equal(play('nope',count),'sfx/v-nope-'+count+'.mp3');
  assert.equal(play('defuse'),'sfx/v-defuse-1.mp3');
  assert.equal(play('insert'),'sfx/v-defuse-2.mp3');
  let previous;
  for(let i=0;i<4;i++){
    const next=play('boom');assert.notEqual(next,previous);previous=next;
  }
  const names=require('node:fs').readdirSync(require('node:path').join(__dirname,'../dist/sfx'));
  assert.deepEqual([...files].sort(),names.filter(n=>n.startsWith('v-')).map(n=>'sfx/'+n).sort());
});

test('attack finishes over skip and other actions, only critical cues can cut in',async()=>{
  let audio;
  const starts=[];
  const v=voice.create({Audio:class{
    constructor(){audio=this}
    pause(){this.paused=true}
    play(){assert.notEqual(this.paused,false);this.paused=false;starts.push(this.src)}
  }});
  v.unlock();starts.length=0;
  assert.ok(v.play('attack'));audio.currentTime=.7;
  for(const kind of ['skip','steal','peek','alter','insert'])assert.equal(v.play(kind),false);
  assert.equal(audio.currentTime,.7);assert.equal(audio.paused,false);
  assert.deepEqual(starts,['sfx/v-attack.mp3']);
  assert.ok(v.play('boom'));assert.ok(audio.paused);
  await Promise.resolve();assert.match(audio.src,/v-boom-[123]/);
  assert.equal(v.play('alter'),false);
  v.stop();assert.ok(v.play('steal'));
  for(let i=1;i<=3;i++)assert.ok(v.play('nope',1,i));
  await Promise.resolve();
  assert.deepEqual(starts.slice(2),['sfx/v-steal.mp3','sfx/v-nope-3.mp3']);
});

test('a quick insert follows defuse once and never survives a round change',()=>{
  let audio;
  const v=voice.create({Audio:class{
    constructor(){audio=this}
    pause(){this.paused=true}
    play(){this.paused=false}
  }});
  v.unlock();
  for(const cancel of [true,false]){
    assert.ok(v.play('defuse'));assert.ok(v.play('insert'));
    assert.equal(audio.src,'sfx/v-defuse-1.mp3');
    const end=audio.onended;
    if(cancel)v.silence();
    audio.paused=true;end();end();
    assert.equal(audio.paused,cancel);
    assert.equal(audio.src,cancel?'sfx/v-defuse-1.mp3':'sfx/v-defuse-2.mp3');
  }
});
