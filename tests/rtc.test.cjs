'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { create } = require('../dist/rtc.js');
const both = [{seat: 0}, {seat: 1}];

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
  assert.deepEqual(host.options.audio, {echoCancellation:true, noiseSuppression:true, autoGainControl:true, channelCount:1});
  rtc.sync(both);
  rtc.sync(both);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pcs.length, 1);
  assert.equal(pcs[0].config.iceServers.length, 4);
  assert.equal(sent[1].signal.type, 'offer');
  await rtc.signal({fromSeat:1, signal:{type:'answer', sdp:'yes'}});
  assert.equal(pcs[0].remoteDescription.type, 'answer');
  pcs[0].ontrack({streams:[stream]});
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
  assert.ok(track.stopped && pcs[0].closed && audio[0].removed && host.closed);
  assert.equal(audio[0].srcObject, null);
  assert.equal(host.sample, null);
  assert.deepEqual(sent.at(-1), {type:'rtc_state', joined:false});
});

test('larger seat buffers early ICE, answers and closes a departing peer', async () => {
  const {rtc, sent, pcs} = setup(1);
  await rtc.join();
  rtc.sync(both);
  const candidate = {candidate:'early'};
  await rtc.signal({fromSeat:0, signal:{type:'candidate', candidate}});
  assert.deepEqual(pcs[0].ice, []);
  assert.equal(sent.length, 1);
  await rtc.signal({fromSeat:0, signal:{type:'offer', sdp:'hi'}});
  assert.deepEqual(pcs[0].ice, [candidate]);
  assert.equal(sent[1].signal.type, 'answer');
  rtc.sync([{seat:1}]);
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
