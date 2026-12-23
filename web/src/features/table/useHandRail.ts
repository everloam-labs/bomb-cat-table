import { useLayoutEffect, useRef, useState } from 'react';
import { patch, read } from '../../app/store';
import { addedCard } from '../../game/presentation';
import type { State } from '../../game/types';

// Card width changes with viewport height as well as width. Read the actual
// overlap produced by the CSS rail, even when only the device orientation changes.
export function useHandRail(s: State) {
  const count = s.p[0].h.length;
  const previous = useRef(s);
  const landingOffset = useRef(0);
  const row = useRef<HTMLDivElement>(null);
  const [spacing, setSpacing] = useState({ cover: 0, room: 0, step: 0, scrollable: false });
  useLayoutEffect(() => {
    const rail = row.current;
    if (!rail) return;
    const measure = () => {
      const card = rail.children[1] as HTMLElement | undefined;
      const cover = card ? Math.max(0, -parseFloat(getComputedStyle(card).marginLeft)) : 0;
      const free = (rail.parentElement!.clientWidth - rail.offsetWidth) / 2;
      // Keep each face within half an exposed card of its original hit area.
      const exposed = card ? card.offsetWidth - cover : 0;
      const gap = Math.min(cover + 4, exposed / 2);
      const step = count > 2 && cover > 0 ? Math.min(4, gap / (count - 2)) : 0;
      const scrollable = free < 0;
      const room = Math.max(0, Math.min(8, free));
      setSpacing((old) =>
        old.cover === cover &&
        old.room === room &&
        old.step === step &&
        old.scrollable === scrollable
          ? old
          : { cover, room, step, scrollable },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    if (rail.parentElement) observer.observe(rail.parentElement);
    return () => observer.disconnect();
  }, [count]);
  // Position the destination before Flights measures it. A real user scroll
  // during the flight reveals the card immediately at its new position.
  useLayoutEffect(() => {
    const id = addedCard(previous.current, s);
    previous.current = s;
    const rail = row.current?.parentElement;
    if (!rail || id === undefined) return;
    const slot = document.getElementById('hand-' + id);
    if (!slot) return;
    const left = slot.offsetLeft - rail.scrollLeft;
    const right = left + slot.offsetWidth;
    if (rail.scrollWidth > rail.clientWidth && (left < 8 || right > rail.clientWidth - 8)) {
      rail.scrollLeft = slot.offsetLeft - (rail.clientWidth - slot.offsetWidth) / 2;
    }
    landingOffset.current = rail.scrollLeft;
  }, [s]);
  const onScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (
      read().incoming !== undefined &&
      Math.abs(event.currentTarget.scrollLeft - landingOffset.current) > 1
    ) {
      patch({ incoming: undefined });
    }
  };
  function previewOffset(index: number, active: number) {
    if (active < 0) return 0;
    if (!spacing.step || active === count - 1) {
      return Math.sign(index - active) * spacing.room;
    }
    // The card on the right covers this one. Borrow a few pixels from each
    // other gap, keeping both ends fixed so previewing never scrolls the rail.
    return (index <= active ? -index : count - 1 - index) * spacing.step;
  }
  return {
    row,
    scrollable: spacing.scrollable,
    overlap: spacing.cover > 8,
    onScroll,
    previewOffset,
  };
}
