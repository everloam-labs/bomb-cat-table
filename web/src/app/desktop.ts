import { useSyncExternalStore } from 'react';
import type { Sheet } from './store';

// Match the desk variant in styles/theme.css, including short landscape windows.
export const desktop = matchMedia('(min-width: 900px) and (min-height: 600px)');
const flat = matchMedia('(orientation: landscape) and (max-height: 539px)');
function subscribe(listener: () => void) {
  for (const query of [desktop, flat]) query.addEventListener('change', listener);
  return () => {
    for (const query of [desktop, flat]) query.removeEventListener('change', listener);
  };
}
export function useLayoutMode() {
  return useSyncExternalStore(subscribe, () =>
    desktop.matches ? 'desk' : flat.matches ? 'flat' : 'compact',
  );
}

export function inlinePanel<T extends Sheet>(kind: T | undefined, wide: boolean) {
  return wide || kind === 'finish' || kind === 'placement' ? kind : undefined;
}
