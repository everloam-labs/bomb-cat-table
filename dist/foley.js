/* Original synthesized card-table foley. A real gesture creates the audio
 * context. No autoplay, audio downloads, microphone or analytics. */
(function(root){
'use strict';
function create({host,enabled}){
  let ctx=null,bus=null,buffer=null,lastTap=-Infinity;
  const notes=new Set();
  function silence(){
    for(const node of notes){try{node.stop()}catch{}}
    notes.clear();
  }
  function unlock(){
    if(!enabled())return;
    try{
      const Audio=host.AudioContext||host.webkitAudioContext;
      if(!Audio)return;
      if(!ctx){
        ctx=new Audio();bus=ctx.createGain();bus.gain.value=.76;bus.connect(ctx.destination);
      }
      if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume()?.catch?.(()=>{});
    }catch{/* Browsers without audio still have visual feedback. */}
  }
  function pause(){
    silence();
    if(ctx?.state==='running')ctx.suspend?.()?.catch?.(()=>{});
  }
  function resume(){if(ctx&&enabled())unlock()}
  function active(node,t,duration,peak,out=node){
    const v=ctx.createGain();const g=v.gain;
    g.setValueAtTime(.0001,t);g.exponentialRampToValueAtTime(peak,t+Math.min(.011,duration*.13));
    g.exponentialRampToValueAtTime(.0001,t+duration);
    out.connect(v);v.connect(bus);
    notes.add(node);node.onended=()=>{notes.delete(node);node.disconnect?.();v.disconnect?.()};
    node.start(t);node.stop(t+duration+.006);
  }
  function tone(delay,hz,end,duration,peak,type='sine'){
    const oscillator=ctx.createOscillator(),t=ctx.currentTime+delay;
    oscillator.type=type;oscillator.frequency.setValueAtTime(hz,t);
    oscillator.frequency.exponentialRampToValueAtTime(end,t+duration);
    active(oscillator,t,duration,peak);
  }
  function paper(delay,center,end,duration,peak,filter='bandpass'){
    if(typeof ctx.createBufferSource!=='function'||typeof ctx.createBiquadFilter!=='function')return;
    if(!buffer){
      const frames=Math.ceil(ctx.sampleRate*.42);buffer=ctx.createBuffer(1,frames,ctx.sampleRate);
      const data=buffer.getChannelData(0);let seed=0x305845;
      for(let i=0;i<frames;i++){seed=(Math.imul(1103515245,seed)+12345)>>>0;data[i]=seed/2147483648-1}
    }
    const source=ctx.createBufferSource(),band=ctx.createBiquadFilter(),t=ctx.currentTime+delay;
    source.buffer=buffer;band.type=filter;band.Q.value=.85;
    band.frequency.setValueAtTime(center,t);band.frequency.exponentialRampToValueAtTime(end,t+duration);
    source.connect(band);active(source,t,duration,peak,band);
  }
  function play(mode,speed=1,timing=null){
    if(!enabled()||ctx?.state!=='running'||!bus)return;
    if(notes.size>22)silence();
    const short=speed>1?.73:1;
    try{
      switch(mode){
        case 'tap':
          if(ctx.currentTime-lastTap<.044)return;lastTap=ctx.currentTime;
          paper(0,2500,6200,.045,.055);tone(0,650,950,.048,.041);break;
        case 'lift':
          paper(0,2100,5400,.058,.062);tone(0,480,820,.055,.046);break;
        case 'snap':
          paper(0,3200,1400,.052,.058);tone(0,520,310,.064,.052,'triangle');break;
        case 'deal':case 'shuffle':
          for(let i=0;i<4;i++)paper(i*.054*short,i%2?5100:2400,i%2?980:5500,.063,.081);
          tone(.18*short,300,135,.08,.05,'triangle');break;
        case 'draw':case 'insert':case 'steal':case 'gift':
          paper(0,1480,4380,.125*short,.07);tone(.051,370,175,.075,.05,'triangle');break;
        case 'throw':{
          if(!Number.isFinite(timing?.releaseMs)||!Number.isFinite(timing?.contactMs))break;
          const release=Math.max(0,Math.min(.15,timing.releaseMs/1000));
          const contact=Math.max(release,Math.min(.42,timing.contactMs/1000));
          paper(release,1980,4300,.066*short,.066);
          paper(contact,1550,660,.049*short,.058);
          tone(contact,228,96,.068*short,.072,'triangle');break;
        }
        case 'play':
          paper(0,1850,6500,.085*short,.09);paper(.075*short,1850,720,.072,.08);
          tone(.075*short,285,78,.11*short,.11,'triangle');break;
        case 'nope':
          paper(0,6200,780,.09,.12);tone(0,420,240,.11,.095,'triangle');
          tone(.055*short,260,115,.14,.095,'sawtooth');break;
        case 'defuse':
          paper(0,5400,3200,.055,.11);paper(.042,4600,1800,.048,.09);
          [587.33,783.99,987.77,1318.5].forEach((f,i)=>tone(.055+i*.055*short,f,f*1.005,.18*short,.055));break;
        case 'out':
          paper(0,3200,160,.34*short,.22,'lowpass');
          tone(0,185,38,.38*short,.16,'triangle');
          tone(.02,95,28,.32*short,.14,'sawtooth');break;
        case 'attack':
          paper(0,4800,1400,.05,.075);
          tone(0,310,130,.082,.09,'sawtooth');tone(.068*short,460,180,.095,.085,'triangle');break;
        case 'peek':
          [523.25,659.25,783.99].forEach((f,i)=>tone(i*.045*short,f,f*1.02,.11,.038));break;
        case 'win':
          [392,523.25,659.25,783.99,1046.5].forEach((f,i)=>tone(i*.072,f,f,.28,.062));break;
      }
    }catch{/* No failed sound can block a transition. */}
  }
  return {unlock,play,silence,pause,resume};
}
if(typeof module!=='undefined')module.exports={create};else root.MiaoFoley={create};
})(globalThis);

