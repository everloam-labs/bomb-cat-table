'use strict';

// Defensive ES2022 polyfills for older WeChat iOS/Android base libraries.
if (typeof Object.hasOwn !== 'function') {
  Object.hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(Object(obj), key);
}
if (typeof Array.prototype.at !== 'function') {
  Array.prototype.at = function at(n) {
    const i = Math.trunc(n) || 0;
    return this[i < 0 ? this.length + i : i];
  };
}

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
  constructor({ adapter = createAdapter(), services = {}, requestFrame = requestDefault, cancelFrame = cancelDefault,
    setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = id => clearTimeout(id) } = {}) {
    this.adapter = adapter;
    this.services = services;
    this.requestFrame = requestFrame;
    this.cancelFrame = cancelFrame;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.wake = null;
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
    this.cancelWake();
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

  // A static sticker or a whole-second timer needs a frame only at its next
  // visible change. Animations still request frames through invalidate().
  wakeAt(deadline, frameTime, readClock) {
    if (this.hidden || this.destroyed || !this.current) return;
    if (this.wake && this.wake.deadline === deadline && deadline > frameTime) return;
    this.cancelWake();
    if (!Number.isFinite(deadline) || deadline <= frameTime) return;
    // The frame was drawn with the old state. If drawing crossed its
    // expiry, clear it on the very next frame without waiting again.
    const remaining = deadline - (readClock ? readClock() : frameTime);
    if (remaining <= 0) return this.invalidate();
    const wake = { deadline };
    this.wake = wake;
    wake.id = this.setTimer(() => {
      if (this.wake !== wake) return;
      this.wake = null;
      this.invalidate();
    }, Math.ceil(remaining));
  }

  cancelWake() {
    if (this.wake) this.clearTimer(this.wake.id);
    this.wake = null;
  }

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
    this.cancelWake();
    if (this.frame !== null) this.cancelFrame(this.frame);
    this.frame = null;
    this.current?.onHide?.(options);
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cancelWake();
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

function boot(adapter = createAdapter()) {
  const app = createGame({ adapter });
  require('./scenes/lobby-scene.js').installLobby(app);
  app.manager.register('table', require('./scenes/table-scene.js').createTableScene);
  require('./scenes/lobby-scene.js').openInitialLobby(app);
  return app;
}

if (typeof wx !== 'undefined') {
  let adapter;
  try {
    adapter = createAdapter(wx);
    boot(adapter);
  } catch (err) {
    console.error('[minigame boot error]', err);
    try {
      const c = adapter?.createCanvas() ?? wx.createCanvas?.();
      const g = c?.getContext?.('2d');
      if (g) {
        g.fillStyle = '#3b1111';
        g.fillRect(0, 0, c.width || 375, c.height || 667);
        g.fillStyle = '#ffe29b';
        g.font = '14px sans-serif';
        g.fillText('启动失败: ' + String(err?.message || err).slice(0, 60), 16, 120);
      }
    } catch {}
  }
}

module.exports = { SceneManager, createGame, boot };
