'use strict';
const {box,text}=require('../ui/theme.js');
const {rect}=require('../ui/layout.js');
const TRACKS=[['sound','牌桌音效',1],['voice','角色语音',.85],['bgm','背景音乐',.45]];

function drawAudioRows(ctx,area,zones,audio,invalidate){
  const state=audio?.getAudioState?.(), h=area.height/TRACKS.length;
  TRACKS.forEach(([id,label,volume],i)=>{
    const track=state?.[id]??{enabled:true,volume};
    const x=area.x,y=area.y+(i+.5)*h;
    text(ctx,label,x,y,{align:'left',size:14});
    box(ctx,rect(x+69,y-11,34,22),track.enabled?'#ffd66e':'#634937',null,11);
    text(ctx,track.enabled?'开':'关',x+86,y,{size:13,color:track.enabled?'#231917':'#fff'});
    zones.push({id:'audio-toggle-'+id,rect:rect(x+62,y-h/2,46,h),onTap:()=>{
      audio?.unlock?.();audio?.toggleTrack?.(id);invalidate();
    }});
    const start=x+117,w=area.width-166, pos=w*track.volume;
    box(ctx,rect(start,y-3,w,6),'#423f3a','#8a887d',3,1);
    box(ctx,rect(start,y-3,pos,6),'#ffd66e',null,3);
    box(ctx,rect(start+pos-7,y-7,14,14),'#ffd66e',null,7);
    text(ctx,Math.round(track.volume*100)+'%',x+area.width,y,{align:'right',size:12});
    const adjust=e=>{
      audio?.unlock?.();
      audio?.setTrackVolume?.(id,Math.max(0,Math.min(1,(e.x-start)/w)));
      invalidate();
    };
    zones.push({id:'audio-vol-'+id,rect:rect(start-8,y-h/2,w+16,h),axis:'x',onTap:adjust,
      onScroll:(_,e)=>adjust(e),inertia:false});
    if(i<2){ctx.fillStyle='rgba(255, 255, 255, 0.125)';ctx.fillRect(x,y+h/2,area.width,1);}
  });
}
module.exports={drawAudioRows};
