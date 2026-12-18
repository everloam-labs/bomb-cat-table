/* Room voice uses global seats, independent of the rotated game view. */
(function(root){
'use strict';
const iceServers=['stun.qq.com:3478','stun.miwifi.com:3478','stun.l.google.com:19302','stun1.l.google.com:19302']
  .map(server=>({urls:'stun:'+server}));
function create({send,onState=()=>{},onSpeaking=()=>{},onNotice=()=>{},host=root}){
  let mySeat,seatRevision,stream,context,timer,joining=false,muted=false,generation=0,peers=[];
  const links=new Map(),meters=new Map(),silenced=new Set();
  const publish=()=>onState({joined:!!stream,joining,muted,peers,silenced:new Set(silenced)});
  const announce=()=>send({type:'rtc_state',joined:true,muted});
  function unmeter(seat){
    const meter=meters.get(seat);
    if(meter){meter.source.disconnect();meter.node.disconnect();meters.delete(seat)}
  }
  function meter(seat,input){
    if(!context)return;
    unmeter(seat);
    try{
      const source=context.createMediaStreamSource(input),node=context.createAnalyser();
      node.fftSize=512;
      source.connect(node);
      meters.set(seat,{source,node,data:new Float32Array(node.fftSize)});
    }catch{/* Voice still works without an analyser. */}
  }
  function sample(){
    const active=new Set();
    for(const {seat,muted:off} of peers){
      const m=meters.get(seat);
      if(!m||off||(seat===mySeat&&muted))continue;
      m.node.getFloatTimeDomainData(m.data);
      let energy=0;
      for(const v of m.data)energy+=v*v;
      if(energy/m.data.length>.0004)active.add(seat);
    }
    onSpeaking(active);
  }
  function visibility(){
    if(timer!=null)host.clearInterval(timer);
    timer=null;
    if(context&&stream&&!host.document.hidden)timer=host.setInterval(sample,120);
    else onSpeaking(new Set());
  }
  function drop(seat){
    const link=links.get(seat);
    links.delete(seat);
    const tracks=new Set(link.audio?.srcObject?.getTracks()||[]);
    for(const receiver of link.pc.getReceivers?.()||[])if(receiver.track)tracks.add(receiver.track);
    link.pc.ontrack=link.pc.onicecandidate=link.pc.onconnectionstatechange=null;
    if(link.audio){link.audio.srcObject=null;link.audio.remove();link.audio=null}
    for(const track of tracks)track.stop();
    link.pc.close();
    unmeter(seat);
    silenced.delete(seat);
  }
  function connect(seat,localEpoch,remoteEpoch){
    const pc=new host.RTCPeerConnection({iceServers});
    const link={pc,localEpoch,remoteEpoch,pendingCandidates:[],queue:Promise.resolve()};
    links.set(seat,link);
    const current=()=>links.get(seat)===link;
    const relay=signal=>current()&&send({type:'rtc_signal',toSeat:seat,seatRevision,
      fromEpoch:localEpoch,toEpoch:remoteEpoch,signal});
    pc.onicecandidate=({candidate})=>{if(candidate)relay({type:'candidate',candidate})};
    pc.ontrack=({streams})=>{
      if(!current()||!streams[0])return;
      if(!link.audio){
        link.audio=host.document.createElement('audio');
        link.audio.autoplay=true;
        host.document.body.appendChild(link.audio);
      }
      link.audio.muted=silenced.has(seat);
      link.audio.srcObject=streams[0];
      link.audio.play()?.catch(()=>{if(current())onNotice('请点一下页面恢复语音播放')});
      meter(seat,streams[0]);
    };
    pc.onconnectionstatechange=()=>{
      if(current()&&pc.connectionState==='failed')onNotice('语音连接失败，请退出语音后重试');
    };
    for(const track of stream.getAudioTracks())pc.addTrack(track,stream);
    async function describe(description){
      if(!current())return;
      await pc.setLocalDescription(description);
      relay({type:description.type,sdp:description.sdp});
    }
    // Serialize async descriptions so trickle ICE cannot race setRemoteDescription.
    link.enqueue=job=>link.queue=link.queue.then(()=>current()&&job()).catch(()=>{
      if(current())onNotice('语音连接异常，请退出语音后重试');
    });
    link.receive=signal=>link.enqueue(async()=>{
      if(signal.type==='candidate'){
        if(pc.remoteDescription)await pc.addIceCandidate(signal.candidate);
        else if(link.pendingCandidates.length<128)link.pendingCandidates.push(signal.candidate);
        return;
      }
      if(signal.type!==(mySeat<seat?'answer':'offer'))return;
      await pc.setRemoteDescription(signal);
      for(const candidate of link.pendingCandidates.splice(0))await pc.addIceCandidate(candidate);
      if(current()&&signal.type==='offer')await describe(await pc.createAnswer());
    });
    if(mySeat<seat)link.enqueue(async()=>describe(await pc.createOffer()));
  }
  function sync(list,seat=mySeat,revision=seatRevision){
    if(mySeat!==seat||seatRevision!==revision){
      for(const id of links.keys())drop(id);
      unmeter(mySeat);
      mySeat=seat;seatRevision=revision;
      if(stream)meter(mySeat,stream);
    }
    peers=list;
    const wanted=new Map();
    if(stream)for(const p of peers){
      if(Number.isSafeInteger(p.epoch)&&p.epoch>0)wanted.set(p.seat,p.epoch);
    }
    const localEpoch=wanted.get(mySeat);
    wanted.delete(mySeat);
    for(const [id,link] of links){
      if(link.localEpoch!==localEpoch||link.remoteEpoch!==wanted.get(id))drop(id);
    }
    if(localEpoch)for(const [id,remoteEpoch] of wanted){
      if(links.has(id))continue;
      try{connect(id,localEpoch,remoteEpoch)}catch{if(links.has(id))drop(id);onNotice('语音连接失败，不影响正常打牌')}
    }
    publish();
  }
  async function join(){
    if(stream||joining)return;
    const ticket=++generation;
    joining=true;publish();
    try{
      if(!host.RTCPeerConnection||!Number.isInteger(mySeat))throw Error();
      const input=await host.navigator.mediaDevices.getUserMedia({audio:{
        echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1
      }});
      if(ticket!==generation){input.getTracks().forEach(t=>t.stop());return}
      stream=input;joining=false;
      for(const track of stream.getAudioTracks())track.onended=()=>{if(stream===input)leave()};
      try{
        context=new (host.AudioContext||host.webkitAudioContext)();
        context.resume?.()?.catch(()=>{});
        meter(mySeat,input);
      }catch{/* Optional Web Audio. */}
      visibility();
      if(announce()===false)throw Error();
      publish();
    }catch{
      if(ticket!==generation)return;
      leave();
      onNotice('无法开启麦克风，不影响正常打牌');
    }
  }
  function toggleMute(){
    if(!stream)return;
    muted=!muted;
    for(const track of stream.getAudioTracks())track.enabled=!muted;
    announce();publish();
  }
  function setPeerMuted(seat,value){
    const link=links.get(seat);
    if(!link)return;
    if(value)silenced.add(seat);else silenced.delete(seat);
    if(link.audio)link.audio.muted=value;
    publish();
  }
  function leave(){
    generation++;
    const input=stream;
    stream=null;joining=muted=false;
    input?.getTracks().forEach(t=>t.stop());
    for(const seat of links.keys())drop(seat);
    unmeter(mySeat);
    context?.close()?.catch(()=>{});
    context=null;visibility();
    peers=peers.filter(p=>p.seat!==mySeat);
    if(input)send({type:'rtc_state',joined:false});
    publish();
  }
  host.document?.addEventListener?.('visibilitychange',visibility);
  host.addEventListener?.('pagehide',leave);
  host.document?.addEventListener?.('pointerdown',()=>{
    for(const {audio} of links.values())if(audio?.paused)audio.play()?.catch(()=>{});
    if(context?.state==='suspended')context.resume()?.catch(()=>{});
  });
  function signal({fromSeat,fromEpoch,toEpoch,signal}){
    const link=links.get(fromSeat);
    if(link&&link.remoteEpoch===fromEpoch&&link.localEpoch===toEpoch)return link.receive(signal);
  }
  return {join,leave,toggleMute,setPeerMuted,sync,signal};
}
if(typeof module!=='undefined')module.exports={create};else root.MiaoRtc={create};
})(globalThis);
