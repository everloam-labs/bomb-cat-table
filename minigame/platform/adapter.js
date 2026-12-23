'use strict';

const { SHARE_IMAGE } = require('../config.js');

function normalizeRoomCode(value) {
  if (typeof value !== 'string') return '';
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9]{4,6}$/.test(code) ? code : '';
}

function launchRoom(options) {
  return normalizeRoomCode(options?.query?.room);
}

function createAdapter(host = typeof wx === 'undefined' ? null : wx, { shareImage = SHARE_IMAGE } = {}) {
  host = host || {};
  const local = new Map();
  let screen;
  const call = (name, ...args) => typeof host[name] === 'function' ? host[name](...args) : undefined;
  function subscribe(on, off, callback) {
    let active = true;
    const listener = (...args) => active ? callback(...args) : undefined;
    call(on, listener);
    return () => {
      if (!active) return;
      active = false;
      call(off, listener);
    };
  }
  function storageRead(key) {
    try {
      if (typeof host.getStorageSync !== 'function') return local.get(key);
      const result = host.getStorageSync(key);
      return result === '' || result === undefined ? local.get(key) : result;
    } catch { return local.get(key); }
  }
  const storage = {
    get: storageRead,
    set(key, value) {
      local.set(key, value);
      try { call('setStorageSync', key, value); } catch { /* Memory fallback. */ }
    },
    remove(key) {
      local.delete(key);
      try { call('removeStorageSync', key); } catch { /* No synchronous persistence. */ }
    },
  };

  // wx procedures return tasks, not Promises. Bound this Promise even when a
  // provider never invokes completion; abort the native task after settling.
  function request({ url, method = 'GET', data, headers, timeout = 6000 } = {}) {
    return new Promise((resolve, reject) => {
      let task, timer;
      let settled = false;
      const finish = (value, success) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        (success ? resolve : reject)(value);
      };
      timer = setTimeout(() => {
        finish(new Error('request_timeout'), false);
        try { task?.abort?.(); } catch { /* Native task may have already closed. */ }
      }, timeout);
      try {
        if (typeof host.request !== 'function') throw new Error('request_unavailable');
        task = call('request', {
          url, method, data, header: headers, timeout,
          success: value => finish({ status: value.statusCode, data: value.data }, true),
          fail: () => finish(new Error('request_failed'), false),
        });
      } catch { finish(new Error('request_failed'), false); }
    });
  }

  function sharePayload(code, inviterName = '') {
    code = normalizeRoomCode(code);
    if (!code) return null;
    const name = String(inviterName || '').trim().slice(0, 12);
    return { title: name ? name + ' 邀你来打炸弹猫' : '来打炸弹猫', query: 'room=' + code, imageUrl: shareImage };
  }
  function shareRoom(code, inviterName) {
    const payload = sharePayload(code, inviterName);
    if (payload) call('shareAppMessage', payload);
    return payload;
  }
  function readLaunchRoom(options) {
    return launchRoom(options === undefined ? call('getLaunchOptionsSync') : options);
  }
  function onLaunchRoom(fn) {
    return subscribe('onShow', 'offShow', value => {
      const code = launchRoom(value);
      if (code) fn(code, value);
    });
  }
  function showKeyboard({ defaultValue = '', maxLength = 12 } = {}, onConfirm) {
    const cleanup = subscribe('onKeyboardConfirm', 'offKeyboardConfirm', value => {
      cleanup();
      cleanComplete();
      onConfirm?.(String(value?.value ?? '').slice(0, maxLength));
    });
    const cleanComplete = subscribe('onKeyboardComplete', 'offKeyboardComplete', () => {
      cleanup();
      cleanComplete();
    });
    try { call('showKeyboard', { defaultValue, maxLength, multiple: false, confirmType: 'done',
      fail: () => { cleanup(); cleanComplete(); } }); }
    catch { cleanup(); cleanComplete(); }
    return () => { cleanup(); cleanComplete(); call('hideKeyboard'); };
  }
  function getSystemInfo() {
    const info = call('getSystemInfoSync') || {};
    const width = +info.windowWidth || +info.screenWidth || 375;
    const height = +info.windowHeight || +info.screenHeight || 667;
    const native = call('getMenuButtonBoundingClientRect');
    const menuButton = native && native.width > 0 && native.height > 0 ? native : null;
    const pixelRatio = +info.pixelRatio || 1;
    return { width, height, pixelRatio, devicePixelRatio: pixelRatio, safeArea: info.safeArea || null, menuButton };
  }

  return {
    storage, request, getSystemInfo, getMetrics: getSystemInfo, readLaunchRoom, onLaunchRoom, sharePayload, shareRoom, showKeyboard,
    onTouch(handlers = {}) {
      const clean = Object.entries({ start: 'Start', move: 'Move', end: 'End', cancel: 'Cancel' })
        .filter(([key]) => typeof handlers[key] === 'function')
        .map(([key, suffix]) => subscribe('onTouch' + suffix, 'offTouch' + suffix, handlers[key]));
      return () => clean.forEach(off => off());
    },
    onShow: fn => subscribe('onShow', 'offShow', fn),
    onHide: fn => subscribe('onHide', 'offHide', fn),
    onResize: fn => subscribe('onWindowResize', 'offWindowResize', fn),
    onTouchStart: fn => subscribe('onTouchStart', 'offTouchStart', fn),
    onTouchMove: fn => subscribe('onTouchMove', 'offTouchMove', fn),
    onTouchEnd: fn => subscribe('onTouchEnd', 'offTouchEnd', fn),
    onTouchCancel: fn => subscribe('onTouchCancel', 'offTouchCancel', fn),
    onShareAppMessage: fn => subscribe('onShareAppMessage', 'offShareAppMessage', fn),
    showShareMenu: (options = { menus: ['shareAppMessage'] }) => call('showShareMenu', options),
    connectSocket: url => call('connectSocket', { url }),
    // In a WeChat game the first createCanvas() owns the screen. Further
    // calls create offscreen canvases. Never take that first call for a cache.
    createCanvas() {
      if (!screen) screen = call('createCanvas');
      return screen;
    },
    createOffscreenCanvas() {
      if (!screen) return;
      const layer = call('createCanvas');
      return layer !== screen ? layer : undefined;
    },
    createImage: () => call('createImage'),
    createAudioContext: () => call('createInnerAudioContext'),
    createInnerAudioContext: () => call('createInnerAudioContext'),
    setInnerAudioOption: (options = { obeyMuteSwitch: false, mixWithOther: true }) => call('setInnerAudioOption', options),
    vibrateShort: (type = 'light') => call('vibrateShort', { type }),
    setClipboardData: data => call('setClipboardData', { data: String(data ?? '') }),
  };
}

module.exports = { createAdapter, normalizeRoomCode, launchRoom };
