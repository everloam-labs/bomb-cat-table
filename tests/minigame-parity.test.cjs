'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createAudio } = require('../minigame/platform/audio.js');
const { drawAudioRows } = require('../minigame/scenes/audio-modal.js');
const { createEmotePicker } = require('../minigame/ui/components/emote-picker.js');
const { drawAvatar } = require('../minigame/ui/components/avatar.js');
const { createVfx, drawDiscardStack } = require('../minigame/fx/vfx.js');
const { createInput } = require('../minigame/ui/input.js');

function mockCtx() {
  const calls = [];
  return new Proxy({ calls }, {
    get(o, k) {
      if (k in o) return o[k];
      return (...args) => { calls.push([k, args]); return { width: 40, addColorStop() {} }; };
    },
    set(o, k, v) { o[k] = v; return true; },
  });
}

test('minigame audio pack includes BGM + 13 foley files within 2.8MB asset budget', () => {
  const manifest = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../minigame/assets/manifest.json'), 'utf8'));
  const bgmPath = typeof manifest.bgm === 'string' ? manifest.bgm : manifest.bgm?.path;
  assert.ok(bgmPath && fs.existsSync(path.resolve(__dirname, '../minigame', bgmPath)));
  const expected = ['tap', 'lift', 'snap', 'deal', 'shuffle', 'draw', 'play', 'nope', 'defuse', 'boom', 'attack', 'peek', 'win'];
  for (const key of expected) {
    const entry = manifest.foley?.[key];
    const rel = typeof entry === 'string' ? entry : entry?.path;
    assert.ok(rel, 'missing foley ' + key);
    const fp = path.resolve(__dirname, '../minigame', rel);
    assert.ok(fs.existsSync(fp) && fs.statSync(fp).size > 200, 'invalid foley file ' + key);
  }
  let total = 0;
  (function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else total += fs.statSync(full).size;
    }
  })(path.resolve(__dirname, '../minigame/assets'));
  assert.ok(total <= 2.8 * 1024 * 1024, 'assets budget exceeded: ' + total);
});

test('3-track audio engine manages independent bgm, sfx, voice and pause/resume lifecycle', () => {
  const store = new Map(), created = [];
  const adapter = {
    storage: { get: k => store.get(k), set: (k, v) => store.set(k, v), remove: k => store.delete(k) },
    createAudioContext() {
      const a = { src: '', loop: false, volume: 1, played: 0, paused: 0, stopped: 0,
        play() { this.played++; }, pause() { this.paused++; }, stop() { this.stopped++; }, destroy() {},
        onEnded() {}, onError() {}, offEnded() {}, offError() {} };
      created.push(a);
      return a;
    },
  };
  let t = 1000;
  const audio = createAudio(adapter, { now: () => t });
  assert.equal(audio.unlock(), true);
  const bgm = created[0];
  assert.equal(bgm.loop, true);
  assert.equal(bgm.played, 1);
  assert.equal(audio.playSfx('play'), true);
  assert.equal(audio.playSfx('play'), false); // debounced within 70ms
  t += 100;
  assert.equal(audio.playSfx('play'), true);
  audio.pauseAll();
  assert.equal(bgm.paused, 1);
  audio.resumeAll();
  assert.equal(bgm.played, 2);
  audio.setMuted(true);
  assert.equal(bgm.paused, 2);
  assert.equal(audio.playSfx('tap'), false);
  assert.equal(createAudio(adapter).muted, true);
  audio.setMuted(false);
  assert.equal(bgm.played, 3);
  audio.toggleTrack('bgm');
  assert.equal(store.get('miao.bgm'), 'off');
  assert.equal(audio.getAudioState().sound.enabled, true);
  audio.setTrackVolume('sound', 0.65);
  assert.equal(store.get('miao.soundVol'), '0.65');

  const zones = [];
  drawAudioRows(mockCtx(), { x: 0, y: 0, width: 325, height: 135 }, zones, audio, () => {});
  assert.ok(zones.some(z => z.id === 'audio-toggle-bgm'));
  assert.ok(zones.some(z => z.id === 'audio-toggle-sound'));
  assert.ok(zones.some(z => z.id === 'audio-toggle-voice'));
});

test('emote picker renders all 9 cat sticker PNGs and avatar renders sticker bubbles', () => {
  const ctx = mockCtx(), zones = [];
  const img = { width: 96, height: 96 };
  let picked = null;
  const picker = createEmotePicker({ onPick: id => { picked = id; }, onClose() {} });
  assert.equal(picker.items.length, 9);
  picker.render(ctx, { x: 0, y: 0, width: 375, height: 667 }, { imageFor: () => img }, zones);
  const pickZones = zones.filter(z => z.id.startsWith('emote-pick-'));
  assert.equal(pickZones.length, 9);
  pickZones[0].onTap();
  assert.equal(picked, picker.items[0].id);
  const drawImages = ctx.calls.filter(([name]) => name === 'drawImage');
  assert.ok(drawImages.length >= 9);

  const avCtx = mockCtx();
  drawAvatar(avCtx, { x: 20, y: 20, width: 56, height: 68 }, { label: '团子', count: 4, bombs: 1, bubble: '就这？', emoteImage: img });
  assert.ok(avCtx.calls.some(([name]) => name === 'drawImage'));
});

test('VFX supports nopeSeal, bombSplash, outStrip, stolenGhost, screen shake and discard stack', () => {
  const fx = createVfx();
  const ctx = mockCtx();
  const r = { x: 10, y: 80, width: 320, height: 50 };
  assert.equal(fx.emit('nopeSeal', 100, { rect: r, text: '否决 ×2' }), true);
  assert.equal(fx.emit('bombSplash', 100, { rect: r }), true);
  assert.equal(fx.emit('outStrip', 100, { rect: r, text: '💥 团子触雷出局' }), true);
  assert.equal(fx.emit('stolenGhost', 100, { rect: { x: 40, y: 400, width: 60, height: 80 } }), true);
  const sh = fx.getShakeOffset(130);
  assert.ok(typeof sh.x === 'number' && typeof sh.y === 'number');
  assert.equal(fx.draw(ctx, 200), true);
  assert.equal(fx.draw(ctx, 6000), false);
  let stacked = 0;
  drawDiscardStack(ctx, { x: 200, y: 200, width: 64, height: 88 }, [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }, { id: 6 }], () => stacked++);
  assert.equal(stacked, 5);
});

test('input drag tracks velocity-driven tilt and threshold state with spring snap-back', () => {
  let t = 0;
  const input = createInput({ now: () => t });
  input.setZones([{ id: 'hand-1', kind: 'card', rect: { x: 100, y: 500, width: 80, height: 110 }, onSwipe: () => false }], 's');
  input.start({ id: 1, x: 140, y: 560, time: 0 });
  t = 20; input.move({ id: 1, x: 175, y: 500, time: 20 });
  assert.ok(input.state.drag);
  assert.equal(input.state.drag.overThreshold, true);
  assert.ok(input.state.drag.angle > 0);
  t = 40; input.end({ id: 1, x: 175, y: 500, time: 40 });
  assert.equal(input.state.drag.released, true);
  assert.equal(input.tick(100), true);
  assert.equal(input.tick(300), false);
  assert.equal(input.state.drag, null);
});

test('inline sliders persist continuous touch values, clamp and stop on release', () => {
  const store = new Map();
  const adapter = { storage: { get: key => store.get(key), set: (key,v) => store.set(key,v) } };
  const audio = createAudio(adapter), zones = [], input = createInput();
  drawAudioRows(mockCtx(), {x:0,y:0,width:366,height:144}, zones, audio, () => {});
  input.setZones(zones, 'menu');
  for (const [row,id] of ['sound','voice','bgm'].entries()) {
    const at = (x,time) => ({id:1,x,y:24+row*48,time});
    input.start(at(217,100));
    input.end(at(217,110));
    assert.equal(audio.getAudioState()[id].volume,.5);
    input.start(at(217,200));
    input.move(at(181,220));
    assert.equal(audio.getAudioState()[id].volume,.32);
    input.end(at(181,230));
    input.tick(250);
    assert.equal(createAudio(adapter).getAudioState()[id].volume,.32);
    input.start(at(181,300));
    input.end(at(400,320));
    assert.equal(audio.getAudioState()[id].volume,1);
  }
});

test('the on-table sticker grid consumes gaps and dismisses outside', () => {
  const zones = [], input = createInput();
  let closed = 0;
  createEmotePicker({onClose:()=>closed++}).render(mockCtx(),{x:18,y:185,width:354,height:320},null,zones,{x:0,y:0,width:390,height:844});
  input.setZones(zones,'emotes');
  const panel = zones.find(z=>z.id==='emote-panel').rect;
  assert.ok(panel.y >= 185 && panel.y+panel.height<=505);
  const tap = (x,y) => {input.start({x,y,id:1,time:1});input.end({x,y,id:1,time:40});};
  tap(panel.x+1,panel.y+1);
  assert.equal(closed,0);
  tap(350,610);
  assert.equal(closed,1);
});
