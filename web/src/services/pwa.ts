import { create } from 'zustand';
import { notify, open, read, useGame } from '../app/store';

export type InstallPlatform =
  'native' | 'wechat' | 'ios-safari' | 'ios-other' | 'android-other' | 'desktop';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  installed: boolean;
  platform: InstallPlatform;
  canNativeInstall: boolean;
  installing: boolean;
}

function isStandalone() {
  const nav = navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches
  );
}

function detectPlatform(): InstallPlatform {
  const ua = navigator.userAgent || '';
  if (/MicroMessenger|QQ\/|DingTalk|Weibo/i.test(ua)) return 'wechat';
  const ios =
    /iP(hone|ad|od)/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) {
    const safari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|Quark|UCBrowser/i.test(ua);
    return safari ? 'ios-safari' : 'ios-other';
  }
  if (/Android/i.test(ua)) return 'android-other';
  return 'desktop';
}

export const usePwa = create<PwaState>(() => ({
  installed: isStandalone(),
  platform: detectPlatform(),
  canNativeInstall: false,
  installing: false,
}));

let deferredPrompt: InstallPromptEvent | null = null;
let registration: ServiceWorkerRegistration | null = null;
let initialized = false;
let lastCheck = 0;

function activateSilentlyIfIdle() {
  const waiting = registration?.waiting;
  if (!waiting || read().table) return;
  waiting.postMessage({ type: 'SKIP_WAITING' });
}

function watchWorker(reg: ServiceWorkerRegistration) {
  activateSilentlyIfIdle();
  reg.addEventListener('updatefound', () => {
    const worker = reg.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        activateSilentlyIfIdle();
      }
    });
  });
}

function canRegisterSw() {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return false;
  return (
    location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1'
  );
}

export function initPwa() {
  if (initialized) return;
  initialized = true;

  const standaloneMedia = matchMedia('(display-mode: standalone)');
  standaloneMedia.addEventListener?.('change', () => {
    usePwa.setState({ installed: isStandalone() });
  });

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    usePwa.setState({ canNativeInstall: true, platform: 'native' });
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    usePwa.setState({ installed: true, canNativeInstall: false, installing: false });
    notify('已装到桌面，下次可直接从桌面图标打开');
  });

  if (!canRegisterSw()) return;

  // Activate a waiting Service Worker silently once the player returns to the lobby.
  useGame.subscribe((current, previous) => {
    if (previous.table && !current.table) activateSilentlyIfIdle();
  });

  void navigator.serviceWorker
    .register('/sw.js', { scope: '/' })
    .then((reg) => {
      registration = reg;
      watchWorker(reg);
      lastCheck = Date.now();
    })
    .catch(() => {});

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !registration) return;
    const now = Date.now();
    if (now - lastCheck < 60_000) return;
    lastCheck = now;
    void registration.update().catch(() => {});
  });
}

function lobbyGuide() {
  // A native prompt can fail after the player has already left the lobby.
  if (!read().table) open('install');
}
export async function triggerInstall(guide = lobbyGuide) {
  if (usePwa.getState().installed) return;
  if (!deferredPrompt) {
    guide();
    return;
  }
  const prompt = deferredPrompt;
  deferredPrompt = null;
  usePwa.setState({ installing: true, canNativeInstall: false });
  try {
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') {
      usePwa.setState({ installing: false });
    } else {
      usePwa.setState({ installing: false, platform: detectPlatform() });
    }
  } catch {
    usePwa.setState({ installing: false, platform: detectPlatform() });
    guide();
  }
}

export async function copyAppUrl() {
  const url = location.origin + '/';
  try {
    await navigator.clipboard.writeText(url);
    notify('网址已复制，粘贴到浏览器打开即可');
  } catch {
    notify('请直接复制地址栏链接：' + url);
  }
}
