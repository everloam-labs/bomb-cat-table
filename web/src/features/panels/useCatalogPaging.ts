import { useRef } from 'react';
import { useDrag } from '@use-gesture/react';
import { useLayoutMode } from '../../app/desktop';

// Keep the active filter and the grid's reading position while turning
// through a card's notes. The vertical axis stays with the scroll container.
export function useCatalogPaging(type: string | undefined, show: (type: string) => void) {
  const group = useRef<readonly string[]>([]);
  const mobile = useLayoutMode() !== 'desk';
  const bind = useDrag(
    ({ last, canceled, event, movement: [dx, dy] }) => {
      if (!last || !type || canceled || event.type.includes('cancel')) return;
      const pages = group.current;
      const at = pages.indexOf(type);
      if (at < 0 || pages.length < 2 || Math.abs(dx) < 32 || Math.abs(dx) <= Math.abs(dy)) return;
      const direction = dx < 0 ? 1 : -1;
      show(pages[(at + direction + pages.length) % pages.length]);
    },
    { enabled: mobile && !!type, filterTaps: true, pointer: { keys: false } },
  );
  function inspect(type: string, pages: readonly string[]) {
    group.current = pages;
    show(type);
  }
  return { bind, inspect };
}
