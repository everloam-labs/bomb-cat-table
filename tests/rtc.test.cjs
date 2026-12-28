'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { create, iceConfig } = require('../dist/rtc.js');
const both = [{seat: 0, epoch: 11}, {seat: 1, epoch: 12}];

function setup(seat = 0) {
  const sent = [], notices = [], pcs = [], audio = [], events = {}, speaking = [];
  const track = { enabled: true, stop() { this.stopped = true; } };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  const host = {
    navigator: { mediaDevices: { getUserMedia: async opts => { host.options = opts; return stream; } } },
    addEventListener(name, fn) { events[name] = fn; },
    document: {
      addEventListener(name, fn) { events[name] = fn; },
      body: { appendChild: el => audio.push(el) },
      createElement: () => ({ play: async () => {}, remove() { this.removed = true; } })
    },
    RTCPeerConnection: class {
      constructor(config) { pcs.push(this); this.config = config; this.ice = []; }
      addTrack(t) { this.track = t; }
      async createOffer() { return {type: 'offer', sdp: 'offer'}; }
      async createAnswer() { return {type: 'answer', sdp: 'answer'}; }
      async setLocalDescription(desc) { this.localDescription = desc; }
      async setRemoteDescription(desc) { this.remoteDescription = desc; }
      async addIceCandidate(c) { assert.ok(this.remoteDescription); this.ice.push(c); }
      close() { this.closed = true; }
    },
    AudioContext: class {
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      createAnalyser() { return { getFloatTimeDomainData(data) { data.fill(.1); }, disconnect() {} }; }
      async close() { host.closed = true; }
    },
    setInterval(fn, ms) { assert.equal(ms, 120); host.sample = fn; return 1; },
    clearInterval() { host.sample = null; }
  };
  const rtc = create({host, send: m => sent.push(m), onNotice: m => notices.push(m), onSpeaking: s => speaking.push([...s])});
  rtc.sync([], seat, 0);
  return {rtc, host, track, stream, sent, notices, pcs, audio, events, speaking};
}

test('unsupported RTC and denied capture degrade without joining', async () => {
  for (const unsupported of [true, false]) {
    const {rtc, host, notices, sent} = setup();
    if (unsupported) delete host.RTCPeerConnection;
    else host.navigator.mediaDevices.getUserMedia = async () => { throw Error('denied'); };
    await rtc.join();
    assert.deepEqual(notices, ['无法开启麦克风，不影响正常打牌']);
    assert.deepEqual(sent, []);
  }
});

test('only smaller seat offers once, mute is immediate, playback and analysers clean up on pagehide', async () => {
  const {rtc, host, track, stream, sent, pcs, audio, events, speaking} = setup();
  await rtc.join();
  assert.deepEqual(host.options.audio, {echoCancellation:true, noiseSuppression:true, autoGainControl:true, channelCount:1, sampleRate:48000});
  rtc.sync(both);
  rtc.sync(both);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pcs.length, 1);
  assert.equal(pcs[0].config.iceServers.length, 5);
  assert.equal(sent[1].signal.type, 'offer');
  assert.equal(sent[1].fromEpoch, 11);
  assert.equal(sent[1].toEpoch, 12);
  await rtc.signal({fromSeat:1, fromEpoch:12, toEpoch:11, signal:{type:'answer', sdp:'yes'}});
  assert.equal(pcs[0].remoteDescription.type, 'answer');
  const remote = { stop() { this.stopped = true; } };
  pcs[0].ontrack({streams:[{getTracks: () => [remote]}]});
  host.sample();
  assert.deepEqual(speaking.at(-1), [0,1]);
  rtc.toggleMute();
  assert.equal(track.enabled, false);
  assert.deepEqual(sent.at(-1), {type:'rtc_state', joined:true, muted:true});
  rtc.toggleMute();
  assert.equal(track.enabled, true);
  rtc.setPeerMuted(1,true);
  assert.equal(audio[0].muted, true);
  rtc.setPeerMuted(1,false);
  assert.equal(audio[0].muted, false);
  host.document.hidden = true;
  events.visibilitychange();
  assert.equal(host.sample, null);
  host.document.hidden = false;
  events.visibilitychange();
  events.pagehide();
  assert.ok(track.stopped && remote.stopped && pcs[0].closed && audio[0].removed && host.closed);
  assert.equal(audio[0].srcObject, null);
  assert.equal(host.sample, null);
  assert.deepEqual(sent.at(-1), {type:'rtc_state', joined:false});
});

test('larger seat buffers early ICE, answers and closes a departing peer', async () => {
  const {rtc, sent, pcs} = setup(1);
  await rtc.join();
  rtc.sync(both);
  const candidate = {candidate:'early'};
  await rtc.signal({fromSeat:0, fromEpoch:11, toEpoch:12, signal:{type:'candidate', candidate}});
  assert.deepEqual(pcs[0].ice, []);
  assert.equal(sent.length, 1);
  await rtc.signal({fromSeat:0, fromEpoch:11, toEpoch:12, signal:{type:'offer', sdp:'hi'}});
  assert.deepEqual(pcs[0].ice, [candidate]);
  assert.equal(sent[1].signal.type, 'answer');
  rtc.sync([both[1]]);
  assert.ok(pcs[0].closed);
  rtc.leave();
});

test('late microphone permission cannot reopen a departed room', async () => {
  const {rtc, host, stream, track, sent} = setup();
  let grant;
  host.navigator.mediaDevices.getUserMedia = () => new Promise(resolve => { grant = resolve; });
  const joining = rtc.join();
  rtc.leave();
  grant(stream);
  await joining;
  assert.ok(track.stopped);
  assert.deepEqual(sent, []);
});

test('RTC pins each connection to both epochs and stops all receivers on seat reuse', async () => {
  const {rtc, pcs, audio, track, sent} = setup(1);
  await rtc.join();
  rtc.sync(both);
  const old = pcs[0];
  const remote = {stops:0, stop(){ this.stops++; }};
  const extra = {stop(){ this.stopped = true; }};
  old.getReceivers = () => [{track:remote}, {track:extra}];
  old.ontrack({streams:[{getTracks:()=>[remote]}]});
  rtc.sync([{seat:0, epoch:13}, both[1]]);
  assert.equal(remote.stops, 1);
  assert.ok(extra.stopped && old.closed && audio[0].removed && !track.stopped);
  assert.equal(audio[0].srcObject, null);
  const offer = {fromSeat:0, fromEpoch:13, toEpoch:12, signal:{type:'offer',sdp:'current'}};
  await rtc.signal({...offer, fromEpoch:11});
  await rtc.signal({...offer, toEpoch:10});
  await rtc.signal({fromSeat:0, signal:offer.signal});
  await rtc.signal({...offer, fromEpoch:11, signal:{type:'candidate',candidate:{candidate:'stale'}}});
  assert.equal(pcs[1].remoteDescription, undefined);
  await rtc.signal(offer);
  assert.deepEqual(pcs[1].ice, []);
  assert.equal(sent.at(-1).fromEpoch, 12);
  assert.equal(sent.at(-1).toEpoch, 13);
  rtc.sync([{seat:0, epoch:13}, {seat:1, epoch:14}]);
  assert.ok(pcs[1].closed);
  assert.equal(pcs.length, 3);
  rtc.leave();
});

const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('Opus tuning preserves other formats, adjusts sender, speech capture and inline playout',async()=>{
  const {host,rtc,pcs,sent,track,audio,stream}=setup();
  const proto=host.RTCPeerConnection.prototype;
  const sdp=['v=0','m=audio 9 UDP/TLS/RTP/SAVPF 109 0','a=rtpmap:109 opus/48000/2',
    'a=fmtp:109 stereo=1;usedtx=0;foo=bar','a=ptime:60','a=fmtp:0 unchanged=1',''].join('\r\n');
  let params,attr;
  proto.createOffer=async()=>({type:'offer',sdp});
  proto.addTrack=()=>({getParameters:()=>({encodings:[{active:true}]}),setParameters:p=>{params=p}});
  host.document.createElement=()=>({setAttribute:(...args)=>{attr=args},play(){},remove(){}});
  await rtc.join();rtc.sync(both);await flush();
  const pc=pcs[0];
  assert.equal(track.contentHint,'speech');
  assert.deepEqual(params.encodings,[{active:true,maxBitrate:48000,priority:'high',networkPriority:'high'}]);
  assert.equal(pc.config.bundlePolicy,'max-bundle');assert.equal(pc.config.rtcpMuxPolicy,'require');
  assert.equal(pc.config.iceCandidatePoolSize,2);
  assert.deepEqual(pc.localDescription,sent[1].signal);
  await rtc.signal({fromSeat:1,fromEpoch:12,toEpoch:11,signal:{type:'answer',sdp:sdp.replace(/a=fmtp:109.*\r\n/,'')}});
  for(const desc of [pc.localDescription,pc.remoteDescription]){
    assert.match(desc.sdp,/a=fmtp:109 (foo=bar;)?useinbandfec=1;usedtx=0;minptime=10;ptime=20;maxaveragebitrate=48000;stereo=0;sprop-stereo=0\r\n/);
    assert.match(desc.sdp,/a=ptime:20\r\na=fmtp:0 unchanged=1/);
    assert.doesNotMatch(desc.sdp,/usedtx=1|stereo=1/);
  }
  const receiver={playoutDelayHint:null,jitterBufferTarget:null};
  pc.ontrack({streams:[stream],receiver});
  assert.equal(audio[0].playsInline,true);assert.deepEqual(attr,['playsinline','']);
  assert.equal(receiver.playoutDelayHint,.12);assert.equal(receiver.jitterBufferTarget,120);
  rtc.leave();
});

test('ICE recovery has bounded backoff, resets on success and cancels on drop',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const tick=async ms=>{t.mock.timers.tick(ms);await flush()};
  const {rtc,pcs,notices}=setup();
  await rtc.join();rtc.sync(both);await flush();
  const pc=pcs[0],restarts=[];
  pc.createOffer=async opts=>{restarts.push(opts);return {type:'offer',sdp:'retry'}};
  function ice(state){pc.iceConnectionState=state;pc.oniceconnectionstatechange()}
  ice('disconnected');await tick(2999);ice('connected');await tick(5000);
  assert.equal(restarts.length,0);
  ice('failed');ice('failed');
  for(const [i,delay] of [1500,3000,5000,8000].entries()){
    await tick(delay-1);assert.equal(restarts.length,i);
    await tick(1);assert.deepEqual(restarts[i],{iceRestart:true});
  }
  assert.deepEqual(notices,[]);await tick(8000);
  assert.deepEqual(notices,['语音连接不稳定，请稍候或重进语音']);
  ice('failed');await tick(10000);assert.equal(restarts.length,4);
  ice('completed');ice('failed');await tick(1500);assert.equal(restarts.length,5);
  rtc.sync([both[0]]);await tick(10000);
  assert.equal(restarts.length,5);assert.ok(pc.closed);rtc.leave();
});

test('answerer requests immediate ICE repair via smaller seat, throttles and stops on leave',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const tick=async ms=>{t.mock.timers.tick(ms);await flush()};
  const a=setup(),b=setup(1);
  for(const x of [a,b]){await x.rtc.join();x.rtc.sync(both)}
  await flush();
  const offers=[],pc=b.pcs[0];
  a.pcs[0].createOffer=async opts=>{offers.push(opts);return {type:'offer',sdp:'retry'}};
  function ice(state){pc.iceConnectionState=state;pc.oniceconnectionstatechange()}
  ice('disconnected');await tick(2999);assert.equal(b.sent.length,1);
  await tick(1);
  assert.deepEqual(b.sent[1],{type:'rtc_signal',toSeat:0,seatRevision:0,fromEpoch:12,toEpoch:11,signal:{type:'ice_restart'}});
  for(let i=0;i<3;i++)await a.rtc.signal({...b.sent[1],fromSeat:1});
  assert.deepEqual(offers,[{iceRestart:true}]);
  a.rtc.leave();
  ice('failed');await tick(3000);await tick(5000);await tick(8000);
  assert.equal(b.sent.length,4);
  ice('connected');ice('failed');await tick(0);assert.equal(b.sent.length,5);
  b.rtc.leave();await tick(10000);assert.equal(b.sent.length,6);
  assert.equal(offers.length,1);
});

test('reannounce retains muted stream and peers, foreground resumes suspended audio',async()=>{
  const {rtc,host,events,pcs,track,sent,audio}=setup();
  let context,plays=0;
  host.AudioContext=class extends host.AudioContext{
    constructor(){super();context=this}
    async resume(){this.state='running'}
  };
  rtc.reannounce();assert.equal(sent.length,0);
  await rtc.join();rtc.sync(both);await flush();
  rtc.toggleMute();rtc.sync(both);rtc.reannounce();
  assert.deepEqual(sent.at(-1),{type:'rtc_state',joined:true,muted:true});
  assert.equal(pcs.length,1);assert.ok(!pcs[0].closed&&!track.stopped&&!track.enabled);
  pcs[0].ontrack({streams:[{getTracks:()=>[]}]});
  audio[0].paused=true;audio[0].play=async()=>{plays++};context.state='suspended';
  host.document.hidden=true;events.visibilitychange();assert.equal(plays,0);
  host.document.hidden=false;events.visibilitychange();
  assert.equal(context.state,'running');assert.equal(plays,1);
  rtc.leave();rtc.reannounce();assert.equal(sent.at(-1).joined,false);
});

const turn=[{urls:['turn:relay.test:3478?transport=udp'],username:'test',credential:'fixture'}];
test('RTC config uses TURN, times out independently of capture and cancels on leave',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  for(const mode of ['turn','timeout','offline','leave']){
    const {rtc,host,pcs,track}=setup();
    let signal;
    host.fetch=async(url,opts)=>{
      assert.equal(url,'/api/rtc-config');signal=opts.signal;
      if(mode==='offline')throw Error();
      if(mode==='turn')return {ok:true,json:async()=>({iceServers:turn})};
      return new Promise(()=>{});
    };
    const joining=rtc.join();await flush();
    assert.equal(track.contentHint,'speech');
    if(mode==='leave'){rtc.leave();await joining;assert.ok(signal.aborted&&track.stopped);continue}
    if(mode==='timeout'){
      t.mock.timers.tick(799);assert.ok(!signal.aborted);
      t.mock.timers.tick(1);assert.ok(signal.aborted);
    }
    await joining;rtc.sync(both);
    if(mode==='turn')assert.deepEqual(pcs[0].config.iceServers,turn);
    else assert.equal(pcs[0].config.iceServers.length,5);
    rtc.leave();
  }
});
test('relay uses the accepted raw or browser-normalized SDP when Opus tuning is rejected',async()=>{
  const raw='a=rtpmap:111 opus/48000/2\r\n';
  for(const normalized of [false,true]){
    const {rtc,host,sent,notices}=setup();
    const proto=host.RTCPeerConnection.prototype,attempts=[];
    proto.createOffer=async()=>({type:'offer',sdp:raw});
    proto.setLocalDescription=async function(desc){
      attempts.push(desc.sdp);
      if(desc.sdp!==raw)throw Error('unsupported tuning');
      if(normalized)this.localDescription={type:'offer',sdp:'normalized'};
    };
    await rtc.join();rtc.sync(both);await flush();
    assert.match(attempts[0],/useinbandfec=1/);
    assert.equal(attempts[1],raw);
    assert.deepEqual(sent.at(-1).signal,{type:'offer',sdp:normalized?'normalized':raw});
    assert.deepEqual(notices,[]);rtc.leave();
  }
});
test('ICE port is optional but must be within 1–65535 when specified',()=>{
  for(const port of ['',':1',':65535',':0',':00000',':65536',':99999']){
    const list=[{urls:'stuns:[::1]'+port},{...turn[0],urls:'turn:relay.test'+port+'?transport=udp'}];
    assert.deepEqual(iceConfig(list),['',':1',':65535'].includes(port)?list:iceConfig());
  }
});
test('anonymous RTC config rejects cross-site requests and exposes only credential-free STUN',async t=>{
  const {spawn}=require('node:child_process'),{once}=require('node:events');
  const mixed=JSON.stringify([...turn,{...turn[0],urls:['turns:relay.test','stuns:safe.test:65535']},
    {...turn[0],urls:'stun:safe.test:1'}]);
  for(const config of ['', 'bad JSON','[{"urls":"https://bad.test"}]',JSON.stringify(turn),mixed,'[{"urls":"stun:bad.test:99999"}]']){
    const child=spawn(process.execPath,[require.resolve('../server/local-server.mjs')],{
      env:{HOST:'127.0.0.1',PORT:'0',RTC_ICE_SERVERS:config},stdio:['ignore','pipe','inherit']
    });
    t.after(()=>child.kill());
    const [line]=await once(child.stdout,'data');
    const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
    const res=await fetch(url+'/api/rtc-config');
    assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');
    const {iceServers}=await res.json();
    const denied=await fetch(url+'/api/rtc-config',{headers:{'Sec-Fetch-Site':'cross-site'}});
    assert.equal(denied.status,403);assert.deepEqual(await denied.json(),{ok:false});
    assert.doesNotMatch(JSON.stringify(iceServers),/turns?:|username|credential|fixture/i);
    if(config===mixed)assert.deepEqual(iceServers,[{urls:['stuns:safe.test:65535']},{urls:'stun:safe.test:1'}]);
    else{
      assert.equal(iceServers.length,5);
      assert.ok(iceServers.some(s=>s.urls==='stun:stun.chat.bilibili.com:3478'));
    }
  }
});

test('socket reannouncements cannot bypass ICE request backoff or reset an exhausted link',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {rtc,pcs,sent}=setup(1);
  await rtc.join();rtc.sync(both);
  const pc=pcs[0],count=()=>sent.filter(m=>m.signal?.type==='ice_restart').length;
  const ice=state=>{pc.iceConnectionState=state;pc.oniceconnectionstatechange()};
  ice('failed');t.mock.timers.tick(0);
  for(const [i,delay] of [3000,5000,8000].entries()){
    rtc.reannounce();t.mock.timers.tick(delay-1);
    assert.equal(count(),i+1);t.mock.timers.tick(1);
  }
  rtc.reannounce();t.mock.timers.tick(10000);assert.equal(count(),3);
  ice('completed');ice('failed');t.mock.timers.tick(0);assert.equal(count(),4);
  rtc.leave();
});
