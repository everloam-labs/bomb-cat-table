/* Presentation only: caller keeps actual hand, persistence and accessibility guards. */
(function(root){
'use strict';
function plan(seats,{reduced=false,restored=false,cardsPerSeat=4}={}){
 if(!Number.isInteger(seats)||seats<2||seats>8||!Number.isInteger(cardsPerSeat)||cardsPerSeat<1||cardsPerSeat>8||restored||reduced)
  return {steps:[],end:0};
 const gap=150;
 const steps=Array.from({length:seats*cardsPerSeat},(_,i)=>({seat:i%seats,card:Math.floor(i/seats),delay:90+i*gap,duration:215}));
 return {steps,end:steps.at(-1).delay+215+55};
}
function opening({steps,end},{start,complete,arm=setTimeout,disarm=clearTimeout}){
 const jobs=new Set();let active=true;
 function finish(reason){
  if(!active)return false;
  active=false;for(const id of jobs)disarm(id);jobs.clear();
  complete(reason);return true;
 }
 function queue(fn,ms){const id=arm(()=>{jobs.delete(id);if(active)fn()},ms);jobs.add(id)}
 if(!end)finish('instant');
 else {
  for(const step of steps)queue(()=>{try{if(start(step)===false)finish('unavailable')}catch{finish('unavailable')}},step.delay);
  queue(()=>finish('landed'),end);
 }
 return {finish,isActive:()=>active};
}
const botBeat=(ms,{speed=1,mode,visible=true}={})=>speed!==1||!visible?ms:Math.max(ms,(['nope','attack','defuse','out'].includes(mode)?1500:1050));
const api={plan,opening,botBeat,defaultSpeed:()=>1};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MiaoOpening=api;
})(typeof window!=='undefined'?window:globalThis);
