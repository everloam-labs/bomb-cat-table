/* One reusable media element, independent of the table foley. */
(function(root){
'use strict';
function create(host=root,now=Date.now){
  let enabled=true,volume=.85,audio,playToken=0,activeKind=null;
  let context,gain;
  const priority=new Set(['boom','win','nope','defuse']);
  const last=new Map(),previous={};
  try{
    enabled=host.localStorage.getItem('miao.voice')!=='off';
    const saved=host.localStorage.getItem('miao.voiceVol');
    if(saved!==null&&Number.isFinite(+saved))volume=Math.max(0,Math.min(1,+saved));
  }catch{}
  function applyVolume(){
    if(!audio)return;
    if(gain)gain.gain.value=volume;
    else try{audio.volume=volume}catch{}
    audio.muted=volume===0;
  }
  function setVolume(value){
    if(!Number.isFinite(value))return;
    volume=Math.max(0,Math.min(1,value));
    applyVolume();
    try{host.localStorage.setItem('miao.voiceVol',String(volume))}catch{}
  }
  function stop(){
    playToken++;activeKind=null;
    audio?.pause();
    if(audio)try{audio.currentTime=0}catch{}
  }
  function unlock(){
    if(!enabled||!host.Audio)return;
    if(audio){
      if(context&&context.state!=='running')context.resume()?.catch?.(()=>{});
      return;
    }
    try{
      audio=new host.Audio('sfx/v-skip.mp3');
      audio.muted=true;
      audio.play()?.catch(()=>{});
      audio.pause();
      // iOS may expose a read-only media volume. Route that same element
      // through one gain stage only when the native setter has no effect.
      try{audio.volume=.5}catch{}
      try{
        const Audio=host.AudioContext||host.webkitAudioContext;
        if(audio.volume!==.5&&Audio){
          context=new Audio();
          const bus=context.createGain();
          bus.connect(context.destination);
          context.createMediaElementSource(audio).connect(bus);
          gain=bus;
        }
      }catch{}
      applyVolume();
    }catch{audio=null}
  }
  function play(kind,speed=1,count=1){
    if(!enabled||!audio||host.document?.hidden)return false;
    if(!priority.has(kind)&&(speed>=2||priority.has(activeKind)))return false;
    let file=kind;
    if(kind==='nope')file+='-'+Math.min(3,Math.max(1,count));
    const time=now();
    if(time-(last.get(file)??-Infinity)<320)return false;
    last.set(file,time);
    if(kind==='boom'||kind==='defuse'){
      const n=kind==='boom'?3:2;
      previous[kind]=previous[kind]?(previous[kind]+Math.floor(Math.random()*(n-1)))%n+1:1+Math.floor(Math.random()*n);
      file+='-'+previous[kind];
    }
    const interrupted=activeKind!==null;
    stop();
    const token=playToken;
    activeKind=kind;
    const done=()=>{if(token===playToken)activeKind=null};
    function start(){
      if(token!==playToken)return;
      if(!enabled||host.document?.hidden){done();return}
      try{
        audio.src='sfx/v-'+file+'.mp3';
        audio.onended=audio.onerror=done;
        applyVolume();
        audio.play()?.catch(done);
      }catch{done()}
    }
    // Pause synchronously. Coalesce same-turn interruptions before loading
    // another file. A late rejection cannot release a newer priority cue.
    if(interrupted)Promise.resolve().then(start);else start();
    return true;
  }
  function toggle(){
    enabled=!enabled;
    if(!enabled)stop();else unlock();
    try{host.localStorage.setItem('miao.voice',enabled?'on':'off')}catch{}
  }
  function silence(){
    stop();
    last.clear();
  }
  return {unlock,stop,silence,play,toggle,setVolume,get enabled(){return enabled},get volume(){return volume}};
}
if(typeof module!=='undefined')module.exports={create};else root.MiaoVoice={create};
})(globalThis);
