/* One reusable media element, independent of the table foley. */
(function(root){
'use strict';
function create(host=root,now=Date.now){
  let enabled=true,audio,fade;
  const last=new Map(),previous={};
  try{enabled=host.localStorage.getItem('miao.voice')!=='off'}catch{}
  function stop(){
    if(fade){clearInterval(fade);fade=null}
    audio?.pause();
  }
  function unlock(){
    if(audio||!enabled||!host.Audio)return;
    try{
      audio=new host.Audio('sfx/v-skip.mp3');
      audio.volume=0;
      audio.muted=true;
      audio.play()?.catch(()=>{});
      audio.pause();
    }catch{audio=null}
  }
  function play(kind,speed=1,count=1){
    if(!enabled||!audio||host.document?.hidden)return false;
    if(speed>=2&&!['boom','defuse','nope','win'].includes(kind))return false;
    if(['peek','steal','skip'].includes(kind)&&now()-(last.get(kind)??-Infinity)<5500)return false;
    last.set(kind,now());
    let file=kind;
    if(kind==='nope')file+='-'+Math.min(3,Math.max(1,count));
    if(kind==='boom'||kind==='defuse'){
      const n=kind==='boom'?3:2;
      previous[kind]=previous[kind]?(previous[kind]+Math.floor(Math.random()*(n-1)))%n+1:1+Math.floor(Math.random()*n);
      file+='-'+previous[kind];
    }
    function start(){
      stop();
      audio.src='sfx/v-'+file+'.mp3';
      audio.volume=0.85;
      audio.muted=false;
      try{audio.play()?.catch(()=>{})}catch{}
    }
    if(fade){clearInterval(fade);fade=null}
    if(audio.paused)start();
    else{
      // Some mobile browsers ignore volume writes. Still switch after 48 ms.
      const initial=audio.volume;
      let steps=4;
      fade=setInterval(()=>{
        if(--steps===0)start();
        else audio.volume=initial*steps/4;
      },12);
    }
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
  return {unlock,stop,silence,play,toggle,get enabled(){return enabled}};
}
if(typeof module!=='undefined')module.exports={create};else root.MiaoVoice={create};
})(globalThis);
