import { useSyncExternalStore } from 'react';

// Match the desk variant in styles/theme.css, including short landscape windows.
export const desktop = matchMedia('(min-width: 900px) and (min-height: 600px)');
const flat = matchMedia('(orientation: landscape) and (max-height: 539px)');
const listeners = new Set<() => void>();
function broadcast() {
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  if (!listeners.size)
    for (const query of [desktop, flat]) query.addEventListener('change', broadcast);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size)
      for (const query of [desktop, flat]) query.removeEventListener('change', broadcast);
  };
}
export function useLayoutMode() {
  return useSyncExternalStore(subscribe, () =>
    desktop.matches ? 'desk' : flat.matches ? 'flat' : 'compact',
  );
}
