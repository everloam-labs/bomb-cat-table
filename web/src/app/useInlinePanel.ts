import { useEffect } from 'react';
import { back, read, type Sheet } from './store';
import { useLayoutMode, inlinePanel } from './desktop';

// Keep a single history entry and the same panel state across the desk breakpoint.
export function useInlinePanel<T extends Sheet>(kind: T | undefined) {
  const wide = useLayoutMode() === 'desk';
  const page = inlinePanel(kind, wide);
  useEffect(() => {
    if (!page) return;
    function escape(event: KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !read().tool &&
        (page === 'finish' || read().panels.length === 1)
      ) {
        event.preventDefault();
        back();
      }
    }
    const capture = page !== 'finish';
    window.addEventListener('keydown', escape, capture);
    return () => window.removeEventListener('keydown', escape, capture);
  }, [page]);
  return page;
}
