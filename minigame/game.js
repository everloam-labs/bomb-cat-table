'use strict';

const { createAdapter } = require('./platform/adapter.js');
const { createAudio } = require('./platform/audio.js');
const { createOnlineClient } = require('./net/online-client.js');
const { createAiClient } = require('./net/ai-client.js');

const requestDefault = fn => (typeof requestAnimationFrame === 'function'
  ? requestAnimationFrame(fn)
  : setTimeout(() => fn(Date.now()), 16));
const cancelDefault = id => (typeof cancelAnimationFrame === 'function'
  ? cancelAnimationFrame(id)
  : clearTimeout(id));

class SceneManager {
  constructor({ adapter = createAdapter(), services = {}, requestFrame = requestDefault, cancelFrame = cancelDefault } = {}) {
    this.adapter = adapter;
    this.services = services;
    this.requestFrame = requestFrame;
    this.cancelFrame = cancelFrame;
    this.scenes = new Map();
    this.current = null;
    this.currentName = '';
    this.hidden = false;
    this.destroyed = false;
    this.frame = null;
    this.context = { manager: this, adapter, services, invalidate: () => this.invalidate() };
  }

  register(name, scene) {
    if (this.destroyed || !name || !scene || this.scenes.has(name)) return false;
    this.scenes.set(name, scene);
    return true;
  }

  go(name, params = {}) {
    if (this.destroyed || !this.scenes.has(name)) return false;
    const value = this.scenes.get(name);
    const next = typeof value === 'function' ? value(this.context) : value;
    if (!next || typeof next !== 'object') return false;
    const previous = this.current;
    this.current = null;
    this.currentName = '';
    previous?.exit?.();
    this.current = next;
    this.currentName = name;
    next.enter?.(params, this.context);
    if (this.current === next) this.resize();
    return true;
  }

  resize(metrics = this.adapter.getSystemInfo()) {
    this.current?.resize?.(metrics);
    this.invalidate();
  }

  render(time) { return this.current?.render?.(time); }

  invalidate() {
    if (this.destroyed || this.hidden || !this.current || this.frame !== null) return;
    this.frame = this.requestFrame(time => {
      this.frame = null;
      if (!this.hidden && !this.destroyed && this.render(time) === true) this.invalidate();
    });
  }

  onShow(options) {
    this.hidden = false;
    this.current?.onShow?.(options);
    this.invalidate();
  }

  onHide(options) {
    this.hidden = true;
    if (this.frame !== null) this.cancelFrame(this.frame);
    this.frame = null;
    this.current?.onHide?.(options);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.frame !== null) this.cancelFrame(this.frame);
    this.frame = null;
    this.current?.exit?.();
    this.current = null;
    this.currentName = '';
    this.scenes.clear();
  }
}

function createGame({ adapter = createAdapter(), scenes = {}, initialScene, services: injected = {},
  autoStart = true, requestFrame, cancelFrame } = {}) {
  const canvas = injected.canvas ?? adapter.createCanvas?.();
  const services = {
    online: createOnlineClient(adapter), ai: createAiClient(adapter), audio: createAudio(adapter),
    canvas, ctx: canvas?.getContext?.('2d'), ...injected,
  };
  const manager = new SceneManager({ adapter, services, requestFrame, cancelFrame });
  Object.entries(scenes).forEach(([name, scene]) => manager.register(name, scene));
  const cleanup = [
    adapter.onResize?.(() => manager.resize()),
    adapter.onShow?.(options => { services.audio.resumeAll?.(); manager.onShow(options); }),
    adapter.onHide?.(options => { services.audio.pauseAll?.(); services.audio.silence?.(); manager.onHide(options); }),
  ];
  function destroy() {
    manager.destroy();
    for (const unsubscribe of cleanup.splice(0)) unsubscribe?.();
    services.audio.silence?.();
    services.online.disconnect?.();
  }
  if (autoStart && initialScene) manager.go(initialScene, { room: adapter.readLaunchRoom?.() || '' });
  return { manager, adapter, services, destroy };
}

function boot() {
  const app = createGame();
  require('./scenes/lobby-scene.js').installLobby(app);
  app.manager.register('table', require('./scenes/table-scene.js').createTableScene);
  require('./scenes/lobby-scene.js').openInitialLobby(app);
  return app;
}

if (typeof wx !== 'undefined') boot();

module.exports = { SceneManager, createGame, boot };
