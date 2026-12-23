import { useEffect } from 'react';
import { back, read, type Sheet } from './store';

// Keep a single history entry and the same panel state across the desk breakpoint.
export function useInlinePanel<T extends Sheet>(page: T | undefined) {
  useEffect(() => {
    if (!page) return;
    function escape(event: KeyboardEvent) {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !read().tool &&
        (page === 'finish' || read().panels.at(-1)?.kind === page)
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
