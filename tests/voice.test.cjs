'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const { create } = require('../dist/voice.js');

test('voice is inert without Audio or storage', () => {
  const voice = create({});
  voice.unlock();
  assert.equal(voice.play('win'), false);
  voice.toggle();
  voice.stop();
});

test('voice uses one channel, persists mute and filters by speed and per-cue cooldown', async () => {
  let time = 0, value, audio, instances = 0;
  const host = {
    localStorage: { getItem: () => value, setItem: (_, v) => { value = v; } },
    document: { hidden: false },
    Audio: class {
      constructor() { audio = this; instances++; }
      play() { this.paused = false; return Promise.reject(new Error('autoplay blocked')); }
      pause() { this.paused = true; }
    }
  };
  const v = create(host, () => time);
  assert.equal(v.enabled, true);
  assert.equal(v.play('boom'), false);
  v.unlock();
  v.unlock();
  for (const cue of ['skip', 'peek', 'steal']) {
    assert.equal(v.play(cue, 2), false);
    assert.equal(v.play(cue, .5), true);
    v.stop();
    assert.equal(v.play(cue), false);
  }
  time = 5500;
  assert.equal(v.play('skip'), true);
  v.play('nope', 4, 5);
  await new Promise(resolve => setTimeout(resolve, 120));
  assert.equal(audio.src, 'sfx/v-nope-3.mp3');
  assert.equal(instances, 1);
  v.toggle();
  assert.ok(audio.paused);
  assert.equal(create(host).enabled, false);
  assert.equal(v.play('win'), false);
  v.toggle();
  host.document.hidden = true;
  assert.equal(v.play('boom'), false);
  host.document.hidden = false;
  for (const cue of ['boom', 'defuse', 'win']) {
    assert.equal(v.play(cue, 4), true);
    v.stop();
  }
});

test('silence cancels a pending switch and clears round cooldowns', async () => {
  let audio;
  const v = create({ Audio: class {
    constructor() { audio = this; }
    play() { this.paused = false; }
    pause() { this.paused = true; }
  } }, () => 0);
  v.unlock();
  v.play('peek');
  v.play('boom');
  v.silence();
  await new Promise(resolve => setTimeout(resolve, 80));
  assert.ok(audio.paused);
  assert.equal(audio.src, 'sfx/v-peek.mp3');
  assert.equal(v.play('peek'), true);
});
