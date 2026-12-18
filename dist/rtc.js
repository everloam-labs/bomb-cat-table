/* Room voice uses global seats, independent of the rotated game view. */
(function(root){
'use strict';
const defaults=['stun.qq.com:3478','stun.chat.bilibili.com:3478','stun.miwifi.com:3478','stun.l.google.com:19302','stun1.l.google.com:19302']
  .map(server=>({urls:'stun:'+server}));
function validIceUrl(url){
  if(typeof url!=='string')return false;
  const match=/^(?:stuns?|turns?):(?:[\w.-]+|\[[\da-f:]+\])(?::(\d{1,5}))?(?:\?transport=(?:udp|tcp))?$/i.exec(url);
  return !!match&&(match[1]===undefined||(+match[1]>=1&&+match[1]<=65535));
}
function iceConfig(list){
  if(!Array.isArray(list)||!list.length)return defaults;
  const result=[];
  for(const item of list){
    const urls=Array.isArray(item?.urls)?item.urls:[item?.urls];
    if(!urls.length||!urls.every(validIceUrl))return defaults;
    const server={urls:item.urls};
    if(urls.some(url=>/^turn/i.test(url))){
      if(typeof item.username!=='string'||!item.username||typeof item.credential!=='string'||!item.credential)return defaults;
      server.username=item.username;server.credential=item.credential;
    }
    result.push(server);
  }
  return result;
}
function tuneOpus({type,sdp}){
  if(typeof sdp!=='string')return {type,sdp};
  const eol=sdp.includes('\r\n')?'\r\n':'\n',lines=sdp.split(eol);
  const params='useinbandfec=1;usedtx=1;minptime=10;ptime=20;maxaveragebitrate=48000;stereo=0;sprop-stereo=0';
  const keys=new Set(params.split(';').map(pair=>pair.split('=')[0]));
  for(let i=0;i<lines.length;i++){
    const match=/^a=rtpmap:(\d+)\s+opus\/48000(?:\/\d+)?$/i.exec(lines[i]);
    if(!match)continue;
    let start=i,end=i+1;
    while(start>0&&!lines[start].startsWith('m='))start--;
    if(lines[start].startsWith('m=')&&!lines[start].startsWith('m=audio '))continue;
    while(end<lines.length&&!lines[end].startsWith('m='))end++;
    const prefix='a=fmtp:'+match[1]+' ';
    const section=lines.slice(start,end);
    const fmt=section.findIndex(line=>line.startsWith(prefix));
    const extra=fmt<0?[]:section[fmt].slice(prefix.length).split(';').filter(x=>x.trim()&&!keys.has(x.split('=')[0].trim().toLowerCase()));
    const ptime=section.findIndex(line=>line.startsWith('a=ptime:'));
    if(ptime>=0)lines[start+ptime]='a=ptime:20';
    const tuned=prefix+[...extra,params].join(';');
    if(fmt>=0)lines[start+fmt]=tuned;
    else lines.splice(i+1,0,tuned);
    if(ptime<0)lines.splice(i+1,0,'a=ptime:20');
  }
  return {type,sdp:lines.join(eol)};
}
async function tuneSender(sender){
  try{
    if(!sender?.getParameters||!sender.setParameters)return;
    const params=sender.getParameters();
    if(!params.encodings?.length)params.encodings=[{}];
    Object.assign(params.encodings[0],{maxBitrate:48000,priority:'high',networkPriority:'high'});
    await sender.setParameters(params);
  }catch{/* Optional sender controls vary by browser. */}
}
function create({send,onState=()=>{},onSpeaking=()=>{},onNotice=()=>{},host=root}){
  let mySeat,seatRevision,stream,context,timer,joining=false,muted=false,generation=0,peers=[];
  let iceServers=defaults,cancelConfig;
  async function loadConfig(){
    if(typeof host.fetch!=='function')return defaults;
    let limit;
    try{
      const ctrl=new AbortController();
      const timeout=new Promise(resolve=>{
        cancelConfig=()=>{resolve(defaults);ctrl.abort()};
        limit=setTimeout(cancelConfig,800);
      });
      const config=host.fetch('/api/rtc-config',{signal:ctrl.signal})
        .then(res=>res.ok?res.json():null).then(data=>iceConfig(data?.iceServers));
      return await Promise.race([config,timeout]);
    }catch{return defaults}
    finally{clearTimeout(limit)}
  }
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
  function resumePlayback(){
    if(context?.state==='suspended')context.resume()?.catch(()=>{});
    for(const {audio} of links.values())if(audio?.paused)audio.play()?.catch(()=>{});
  }
  function visibility(){
    if(stream&&!host.document.hidden)resumePlayback();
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
    clearTimeout(link.retryTimer);
    link.pc.oniceconnectionstatechange=link.pc.ontrack=link.pc.onicecandidate=link.pc.onconnectionstatechange=null;
    if(link.audio){link.audio.srcObject=null;link.audio.remove();link.audio=null}
    for(const track of tracks)track.stop();
    link.pc.close();
    unmeter(seat);
    silenced.delete(seat);
  }
  function connect(seat,localEpoch,remoteEpoch){
    let pc;
    try{pc=new host.RTCPeerConnection({iceServers,bundlePolicy:'max-bundle',rtcpMuxPolicy:'require',iceCandidatePoolSize:2})}
    catch{pc=new host.RTCPeerConnection({iceServers:defaults})}
    const link={pc,localEpoch,remoteEpoch,pendingCandidates:[],queue:Promise.resolve()};
    links.set(seat,link);
    const current=()=>links.get(seat)===link;
    const relay=signal=>current()&&send({type:'rtc_signal',toSeat:seat,seatRevision,
      fromEpoch:localEpoch,toEpoch:remoteEpoch,signal});
    pc.onicecandidate=({candidate})=>{if(candidate)relay({type:'candidate',candidate})};
    pc.ontrack=({streams,receiver})=>{
      if(!current()||!streams[0])return;
      try{if(receiver&&'playoutDelayHint' in receiver)receiver.playoutDelayHint=.04}catch{}
      try{if(receiver&&'jitterBufferTarget' in receiver)receiver.jitterBufferTarget=40}catch{}
      if(!link.audio){
        link.audio=host.document.createElement('audio');
        link.audio.autoplay=true;
        try{link.audio.playsInline=true;link.audio.setAttribute?.('playsinline','')}catch{}
        host.document.body.appendChild(link.audio);
      }
      link.audio.muted=silenced.has(seat);
      link.audio.srcObject=streams[0];
      link.audio.play()?.catch(()=>{if(current())onNotice('请点一下页面恢复语音播放')});
      meter(seat,streams[0]);
    };
    const offerer=mySeat<seat,delays=[1500,3000,5000,8000],limit=offerer?4:3;
    let attempts=0,state,grace=false,warned=false;
    function reset(){
      clearTimeout(link.retryTimer);link.retryTimer=null;
      attempts=0;grace=warned=false;
    }
    function schedule(ms){
      clearTimeout(link.retryTimer);
      link.retryTimer=setTimeout(retry,ms);
    }
    function retry(){
      clearTimeout(link.retryTimer);link.retryTimer=null;grace=false;
      if(!current())return;
      if(attempts>=limit){
        if(state==='failed'&&!warned){
          warned=true;
          onNotice('语音连接不稳定，请稍候或重进语音');
        }
        return;
      }
      attempts++;
      if(offerer)link.enqueue(async()=>{
        if(!attempts)return;
        try{
          const offer=await pc.createOffer({iceRestart:true});
          if(attempts)await describe(offer);
        }catch{/* Retry on the same connection without closing its audio. */}
      });
      else relay({type:'ice_restart'});
      // Allow the last offer time to connect before warning.
      schedule(delays[attempts]??8000);
    }
    function connection(next){
      if(!current())return;
      state=next;
      if(state==='connected'||state==='completed')reset();
      else if(state==='failed'&&(grace||link.retryTimer==null)){
        grace=false;
        schedule(offerer&&!attempts?delays[0]:0);
      }else if(state==='disconnected'&&link.retryTimer==null&&attempts<limit){
        grace=true;schedule(3000);
      }
    }
    link.restore=()=>{
      if(link.retryTimer!=null||attempts>=limit)return;
      // A peer may have offered while our signaling socket was down.
      if(state==='failed'||state==='disconnected'||pc.signalingState==='have-local-offer'||
         (!offerer&&!pc.remoteDescription))retry();
    };
    pc.onconnectionstatechange=()=>connection(pc.connectionState);
    pc.oniceconnectionstatechange=()=>connection(pc.iceConnectionState);
    for(const track of stream.getAudioTracks())tuneSender(pc.addTrack(track,stream));
    async function describe(description){
      if(!current())return;
      let applied=tuneOpus(description);
      try{await pc.setLocalDescription(applied)}
      catch(error){
        if(!current()||applied.sdp===description.sdp)throw error;
        applied=description;
        await pc.setLocalDescription(applied);
      }
      relay({type:applied.type,sdp:pc.localDescription?.sdp||applied.sdp});
    }
    // Serialize async descriptions so trickle ICE cannot race setRemoteDescription.
    link.enqueue=job=>link.queue=link.queue.then(()=>current()&&job()).catch(()=>{
      if(current()&&!attempts)onNotice('语音连接异常，请退出语音后重试');
    });
    link.receive=signal=>link.enqueue(async()=>{
      if(signal.type==='ice_restart'){
        if(offerer&&!attempts)retry();
        return;
      }
      if(signal.type==='candidate'){
        if(pc.remoteDescription)await pc.addIceCandidate(signal.candidate);
        else if(link.pendingCandidates.length<128)link.pendingCandidates.push(signal.candidate);
        return;
      }
      if(signal.type!==(offerer?'answer':'offer'))return;
      const tuned=tuneOpus(signal);
      try{await pc.setRemoteDescription(tuned)}
      catch(error){
        if(!current()||tuned.sdp===signal.sdp)throw error;
        await pc.setRemoteDescription(signal);
      }
      for(const candidate of link.pendingCandidates.splice(0))await pc.addIceCandidate(candidate);
      if(current()&&signal.type==='offer')await describe(await pc.createAnswer());
    });
    if(offerer)link.enqueue(async()=>describe(await pc.createOffer()));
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
      const config=loadConfig();
      const input=await host.navigator.mediaDevices.getUserMedia({audio:{
        echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1,sampleRate:48000
      }});
      if(ticket!==generation){input.getTracks().forEach(t=>t.stop());return}
      stream=input;joining=false;
      for(const track of stream.getAudioTracks()){
        try{track.contentHint='speech'}catch{}
        track.onended=()=>{if(stream===input)leave()};
      }
      try{
        context=new (host.AudioContext||host.webkitAudioContext)();
        context.resume?.()?.catch(()=>{});
        meter(mySeat,input);
      }catch{/* Optional Web Audio. */}
      visibility();publish();
      const servers=await config;
      if(ticket!==generation)return;
      iceServers=servers;cancelConfig=null;
      if(announce()===false)throw Error();
      publish();
    }catch{
      if(ticket!==generation)return;
      leave();
      onNotice('无法开启麦克风，不影响正常打牌');
    }
  }
  function reannounce(){
    if(!stream||stream.active===false)return;
    announce();
    for(const link of links.values())link.restore();
  }
  function toggleMute(){
    if(!stream)return;
    muted=!muted;
    for(const track of stream.getAudioTracks())track.enabled=!muted;
    if(!cancelConfig)announce();
    publish();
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
    cancelConfig?.();cancelConfig=null;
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
  host.document?.addEventListener?.('pointerdown',resumePlayback);
  function signal({fromSeat,fromEpoch,toEpoch,signal}){
    const link=links.get(fromSeat);
    if(link&&link.remoteEpoch===fromEpoch&&link.localEpoch===toEpoch)return link.receive(signal);
  }
  return {join,leave,reannounce,toggleMute,setPeerMuted,sync,signal};
}
if(typeof module!=='undefined')module.exports={create,iceConfig};else root.MiaoRtc={create};
})(globalThis);
