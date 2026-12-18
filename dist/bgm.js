/* 夜市收摊前 · eight bars in D major pentatonic, 80 bpm.
 * Render once into a small mono loop. No network, scheduler or per-beat DOM work. */
(function(root){
'use strict';
function score(ctx){
  const rate=16000,step=rate*.375,bar=8*step;
  const buffer=ctx.createBuffer(1,8*bar,rate),out=buffer.getChannelData(0);
  const notes=new Map();
  function pluck(at,midi,level,soft=false){
    const key=midi+':'+soft;
    if(!notes.has(key)){
      const length=soft?1.8:1.15,wave=new Float32Array(rate*length);
      const w=2*Math.PI*440*2**((midi-69)/12)/rate;
      for(let i=0;i<wave.length;i++){
        const t=i/rate,x=w*i,env=Math.min(1,t/(soft?.035:.008))*Math.exp(-7*t/length);
        wave[i]=env*(Math.sin(x)+(soft?.09:.28)*Math.exp(-8*t)*Math.sin(2.01*x));
      }
      notes.set(key,wave);
    }
    const wave=notes.get(key),start=Math.round(at*step);
    for(let i=0;i<wave.length;i++)out[(start+i)%out.length]+=wave[i]*level;
  }
  // Bass, two warm chord tones, a syncopated mallet and a quiet answer.
  const chords=[[38,57,66],[47,54,62],[43,59,62],[45,57,64],
                [38,57,66],[43,59,62],[45,57,64],[38,54,62]];
  const melody=[
    [66,0,69,71,0,69,0,64],[66,0,0,62,0,0,0,0],
    [62,64,0,66,0,69,71,0],[69,0,64,0,0,0,0,0],
    [69,0,71,74,0,71,0,69],[66,0,64,0,62,0,0,0],
    [64,0,66,69,0,64,0,0],[62,0,0,0,0,0,0,0]
  ];
  chords.forEach(([bass,low,high],i)=>{
    const at=i*8;
    pluck(at,bass,.125,true);
    pluck(at+1,low,.072,true);
    pluck(at+4,high,.055,true);
    melody[i].forEach((pitch,j)=>{if(pitch)pluck(at+j,pitch,.107)});
    if(i%2)pluck(at+6.1,high+12,.038);
  });
  return buffer;
}
function create(host=root){
  let enabled=true,volume=.24,unlocked=false,paused=false,playing=false,ctx,bus;
  try{
    enabled=host.localStorage.getItem('miao.bgm')!=='off';
    const saved=host.localStorage.getItem('miao.bgmVol');
    if(saved!==null&&Number.isFinite(+saved))volume=Math.max(0,Math.min(1,+saved));
  }catch{}
  function sync(){
    const audible=unlocked&&enabled&&volume>0&&!paused&&!host.document?.hidden;
    try{
      if(audible&&!ctx){
        const Audio=host.AudioContext||host.webkitAudioContext;
        if(!Audio)return;
        ctx=new Audio();bus=ctx.createGain();
        const loop=ctx.createBufferSource();
        loop.buffer=score(ctx);loop.loop=true;
        loop.connect(bus);bus.connect(ctx.destination);
        bus.gain.value=volume;loop.start();
      }
      if(!bus)return;
      bus.gain.value=audible?volume:0;
      if(audible&&(!playing||ctx.state==='suspended'||ctx.state==='interrupted'))ctx.resume?.()?.catch?.(()=>{});
      if(!audible&&playing)ctx.suspend?.()?.catch?.(()=>{});
      playing=audible;
    }catch{/* Unsupported Web Audio must not interrupt the game. */}
  }
  function setVolume(value){
    if(!Number.isFinite(value))return;
    volume=Math.max(0,Math.min(1,value));
    try{host.localStorage.setItem('miao.bgmVol',String(volume))}catch{}
    sync();
  }
  function toggle(){
    enabled=!enabled;
    try{host.localStorage.setItem('miao.bgm',enabled?'on':'off')}catch{}
    sync();
  }
  host.document?.addEventListener?.('visibilitychange',sync);
  return {unlock(){unlocked=true;sync()},pause(){paused=true;sync()},resume(){paused=false;sync()},
    toggle,setVolume,get enabled(){return enabled},get volume(){return volume}};
}
if(typeof module!=='undefined')module.exports={create};else root.MiaoBgm={create};
})(globalThis);
