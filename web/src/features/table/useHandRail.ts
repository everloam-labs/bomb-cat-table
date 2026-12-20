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
  const [overlap, set] = useState(false);
  useLayoutEffect(() => {
    const rail = row.current;
    if (!rail) return;
    const measure = () => {
      const card = rail.children[1];
      set(Boolean(card && parseFloat(getComputedStyle(card).marginLeft) < -8));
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
  return { row, overlap, onScroll };
}
