import { useLayoutEffect, useState, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import { useGame, useTable, patch, read } from '../../app/store';
import { opening, handOf } from '../../game/core';
import type { State } from '../../game/types';
import { Flight } from './Flight';
import { TableEffect } from './TableEffect';
import { movePaths, type Path } from './flightPaths';
import { fanPose, type Spot } from './cardMotion';

function point(id: string): Spot | undefined {
  const box = document.getElementById(id)?.getBoundingClientRect();
  if (!box?.width) return;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width };
}

function seat(i: number) {
  return point(i ? 'seat-' + i : 'self');
}

function handSpots(s: State) {
  const hand = handOf(s);
  const positions = new Map<number, Spot>();
  const row = document.getElementById('hand')?.getBoundingClientRect();
  if (!row) return positions;
  const selected = read().choice.ids;
  hand.forEach(({ id }, index) => {
    const slot = document.getElementById('hand-' + id);
    if (!slot) return;
    const pose = selected.includes(id) ? { rise: -14, angle: 0 } : fanPose(index, hand.length);
    // Measure the final layout, independent of any spring still closing a gap.
    positions.set(id, {
      x: row.left + slot.offsetLeft + slot.offsetWidth / 2,
      y: row.top + row.height / 2 + pose.rise,
      width: slot.offsetWidth,
      angle: pose.angle,
    });
  });
  return positions;
}

interface Plan {
  serial: number;
  paths: Path[];
  effect?: React.ComponentProps<typeof TableEffect>;
}

export function Flights() {
  const { s } = useTable();
  const [plan, setPlan] = useState<Plan>();
  const dealing = useGame((x) => x.dealing);
  const paused = useGame((x) => x.paused);
  const speed = useGame((x) => (x.room ? 1 : x.speed));
  const reduced = useReducedMotion();
  const previous = useRef(s);
  const lastHand = useRef(new Map<number, Spot>());
  const selection = useGame((x) => x.choice.ids);
  useLayoutEffect(() => {
    const rail = document.getElementById('scrollHand');
    const update = () => {
      lastHand.current = handSpots(previous.current);
    };
    const resized = () => {
      update();
      setPlan(undefined);
      if (read().incoming !== undefined) patch({ incoming: undefined });
    };
    rail?.addEventListener('scroll', update);
    window.addEventListener('resize', resized);
    return () => {
      rail?.removeEventListener('scroll', update);
      window.removeEventListener('resize', resized);
    };
  }, []);

  useLayoutEffect(() => {
    const center = point('stock');
    const before = lastHand.current,
      prev = previous.current;
    const now = handSpots(s);
    lastHand.current = now;
    previous.current = s;
    if (!center || reduced || paused) {
      if (dealing) patch({ dealing: false });
      setPlan(undefined);
      return;
    }
    const stock = { ...center, angle: -2 };
    if (dealing) {
      const hand = handOf(s);
      const plan = opening.plan(s.n, { cardsPerSeat: s.openingHand });
      const paths = plan.steps.flatMap((step, index) => {
        const target = step.seat ? seat(step.seat) : now.get(hand[step.card]?.id);
        return !target
          ? []
          : [
              {
                ...step,
                kind: 'deal' as const,
                count: index + 1,
                from: stock,
                to: { ...target, width: step.seat ? stock.width * 0.35 : target.width },
              },
            ];
      });
      setPlan({ serial: s.serial, paths });
      const finish = () => patch({ dealing: false });
      const timer = setTimeout(finish, plan.end);
      window.addEventListener('resize', finish, { once: true });
      return () => {
        clearTimeout(timer);
        window.removeEventListener('resize', finish);
      };
    }
    if (prev.serial === s.serial) {
      // A repeated state broadcast must not restart a flight already in progress.
      setPlan((old) => (old?.paths[0]?.count ? undefined : old));
      return;
    }
    if (s.serial !== prev.serial + 1) {
      setPlan(undefined);
      return;
    }
    const pile = point('centerPlay');
    const paths = movePaths(prev, s, {
      stock,
      pile,
      seat,
      before,
      now,
      speed,
      incoming: read().incoming,
    });
    const last = paths.at(-1);
    const contact = last ? Math.max(0, (last.duration + last.delay - 45) / 1000) : 0;
    setPlan({
      serial: s.serial,
      paths,
      effect: { stock, pile, actor: seat(s.event.who), mode: s.event.mode, contact },
    });
  }, [dealing, paused, reduced, s, speed, selection]);
  if (!plan || plan.serial !== s.serial || paused || reduced) return null;
  return (
    <div
      key={plan.serial}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
    >
      {plan.paths.map((p, i) => (
        <Flight key={i} path={p} />
      ))}
      {plan.effect && <TableEffect {...plan.effect} />}
    </div>
  );
}
