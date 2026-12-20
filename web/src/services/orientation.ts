import { create } from 'zustand';

export const landscape = matchMedia('(orientation: landscape)');
export const useScreenMode = create<'auto' | 'locking' | 'landscape' | 'portrait'>(() => 'auto');

// A lock outlives the lobby button and the table menu, but belongs to this page.
let enteredFullscreen = false;
let attempt = 0;
const root = document.documentElement;
function release() {
  attempt++;
  if (useScreenMode.getState() !== 'auto') {
    try {
      screen.orientation?.unlock?.();
    } catch {
      // Some browsers revoke the lock before sending fullscreenchange.
    }
  }
  const leave = enteredFullscreen && document.fullscreenElement === root;
  enteredFullscreen = false;
  useScreenMode.setState('auto');
  if (leave) void document.exitFullscreen().catch(() => {});
}

export function watchOrientation() {
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && useScreenMode.getState() !== 'auto') release();
  });
  window.addEventListener('pagehide', release);
}

export async function switchOrientation(): Promise<'manual' | void> {
  const mode = useScreenMode.getState();
  if (mode === 'locking') return;
  if (mode !== 'auto') return release();
  const direction = landscape.matches ? 'portrait' : 'landscape';
  const orientation = screen.orientation;
  if (!orientation?.lock) return 'manual';

  const id = ++attempt;
  useScreenMode.setState('locking');
  try {
    // Keep the request in the click handler, and include dialogs portalled to body.
    if (
      !document.fullscreenElement &&
      document.fullscreenEnabled &&
      typeof root.requestFullscreen === 'function' &&
      !matchMedia('(display-mode: standalone)').matches
    ) {
      await root.requestFullscreen();
      if (id !== attempt) return;
      enteredFullscreen = document.fullscreenElement === root;
    }
    await orientation.lock(direction);
    if (id === attempt) useScreenMode.setState(direction);
  } catch {
    if (id !== attempt) return;
    release();
    if (landscape.matches !== (direction === 'landscape')) return 'manual';
  }
}
