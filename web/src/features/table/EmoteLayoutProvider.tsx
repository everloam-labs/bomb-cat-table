import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { useGame, useTable } from '../../app/store';
import { emoteLayout } from './emoteLayout';

type Placements = ReturnType<typeof emoteLayout>;
const Layout = createContext<{
  register: (seat: number) => () => void;
  placements: Placements;
} | null>(null);

export function useEmotePlacement(seat: number) {
  const { register, placements } = useContext(Layout)!;
  // Motion keeps the component mounted until its exit animation finishes.
  useLayoutEffect(() => register(seat), [register, seat]);
  return placements[seat];
}

export function EmoteLayoutProvider({ children }: { children: ReactNode }) {
  const [seats, setSeats] = useState<number[]>([]);
  const [placements, setPlacements] = useState<Placements>({});
  const table = useTable();
  const targeting = useGame((s) => s.choice.targeting);
  const register = useCallback((seat: number) => {
    setSeats((current) => [...current, seat]);
    return () => setSeats((current) => current.filter((s) => s !== seat));
  }, []);

  useLayoutEffect(() => {
    if (!seats.length) return;
    const arena = document.getElementById('arena')!;
    const find = (selector: string) => arena.querySelector<HTMLElement>(selector)!;
    const anchors = seats
      .map((seat) => ({
        seat,
        node: find(seat ? '#seat-' + seat : '#self'),
      }))
      .filter(({ node }) => node);
    const measure = () => {
      const rect = (selector: string) => find(selector).getBoundingClientRect();
      const pad = (r: DOMRect, gap: number) => ({
        left: r.left - gap,
        right: r.right + gap,
        top: r.top - gap,
        bottom: r.bottom + gap,
      });
      const bounds = arena.getBoundingClientRect();
      const style = getComputedStyle(arena);
      const nav = rect('nav');
      const log = rect('.play-log');
      const lines = rect('.play-log ol');
      const caption = arena.querySelector('#centerPlay > span:first-child');
      const obstacles = Array.from(
        arena.querySelectorAll('#tableChoices, [data-public-hands], [data-hand-sharing]'),
      ).map((el) => pad(el.getBoundingClientRect(), el.id === 'tableChoices' ? 10 : 6));
      // Senders reserve their own status label beside the avatar. Labels on
      // the remaining seats still occupy space a neighbour could expand into.
      const labels = Array.from(arena.querySelectorAll('[data-seat-badge]'))
        .filter((label) => !anchors.some(({ node }) => node.contains(label)))
        .map((label) => pad(label.getBoundingClientRect(), 4));
      setPlacements(
        emoteLayout({
          arena: {
            left: bounds.left + parseFloat(style.paddingLeft),
            right: bounds.right - parseFloat(style.paddingRight),
            top: nav.top,
            bottom: bounds.bottom - parseFloat(style.paddingBottom),
          },
          row: rect('#opponents'),
          bar: rect('.player-bar'),
          controls: rect('.player-controls'),
          discard: pad(rect('#centerPlay'), 5),
          text: [
            { left: lines.left, right: lines.right, top: log.top, bottom: log.bottom },
            ...(caption ? [pad(caption.getBoundingClientRect(), 6)] : []),
          ],
          obstacles: [
            pad(rect('#stock'), 9),
            pad(rect('#stock b'), 5),
            pad(rect('#risk'), 5),
            ...obstacles,
            pad(nav, 4),
            ...labels,
          ],
          anchors: anchors.map(({ seat, node }) => {
            const { left, right, top, bottom } = node.getBoundingClientRect();
            return {
              seat,
              left,
              right,
              top,
              bottom,
              badge: node.querySelector('[data-seat-badge]')?.getBoundingClientRect(),
            };
          }),
        }),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(arena);
    for (const el of arena.querySelectorAll(
      '#opponents, #stage, #risk, .pile, .play-log, .player-controls, [data-seat-badge], [data-public-hands]',
    ))
      observer.observe(el);
    return () => observer.disconnect();
  }, [seats, table, targeting]);

  return <Layout value={{ register, placements }}>{children}</Layout>;
}
