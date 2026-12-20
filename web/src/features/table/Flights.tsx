import { useLayoutEffect, useState, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import { useGame, useTable, patch, read } from '../../app/store';
import { opening, handOf } from '../../game/core';
import type { State } from '../../game/types';
import { desktop } from '../../app/desktop';
import { remainingBombs, discardChoices } from '../../game/presentation';
import { DiscardSearch, type Search } from './DiscardSearch';
import { GatherBombs } from './DeckEffects';
import { Flight } from './Flight';
import { OpeningDeal } from './OpeningDeal';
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
  const { choice, dealing } = read();
  hand.forEach(({ id }, index) => {
    const slot = document.getElementById('hand-' + id);
    if (!slot) return;
    const pose = choice.ids.includes(id) ? { rise: -14, angle: 0 } : fanPose(index, hand.length);
    // Opening slots are stationary, so retain fractional pixels for the handoff.
    // Later moves must ignore any layout spring still closing a gap.
    const box = dealing ? slot.getBoundingClientRect() : undefined;
    positions.set(id, {
      x: box ? box.left + box.width / 2 : row.left + slot.offsetLeft + slot.offsetWidth / 2,
      y: row.top + row.height / 2 + pose.rise,
      width: box?.width ?? slot.offsetWidth,
      angle: pose.angle,
    });
  });
  return positions;
}

interface Plan {
  serial: number;
  paths: Path[];
  opening?: Spot[];
  effect?: React.ComponentProps<typeof TableEffect>;
}

export function Flights({ returningBomb }: { returningBomb: boolean }) {
  const table = useTable();
  const { s } = table;
  const [gather, setGather] = useState<{ stock: Spot; count: number; serial: number }>();
  const [search, setSearch] = useState<Search>();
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
      setGather(undefined);
      setSearch(undefined);
      setPlan(undefined);
      if (read().dealing) patch({ dealing: false });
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
      setGather(undefined);
      setSearch(undefined);
      setPlan(undefined);
      return;
    }
    const stock = { ...center, width: document.getElementById('stock')!.offsetWidth, angle: -2 };
    if (dealing) {
      if (!now.size || now.size !== s.p[0].h.length) {
        patch({ dealing: false });
        return;
      }
      const slots = [...now.values()];
      const { steps } = opening.plan(s.n, { cardsPerSeat: s.openingHand });
      const paths: Path[] = steps
        .filter((step) => step.seat === 0)
        .map(({ card, duration }) => ({
          kind: 'deal',
          count: card + 1,
          from: stock,
          to: slots[card],
          delay: card * 100,
          duration,
        }));
      setPlan({ serial: s.serial, paths, opening: slots });
      return;
    }
    if (prev.serial === s.serial) {
      // A repeated state broadcast must not restart a flight already in progress.
      setPlan((old) => (old?.opening ? undefined : old));
      return;
    }
    // The local spread already contains the returning card and its neighbours.
    if (returningBomb || s.serial !== prev.serial + 1) {
      setGather(undefined);
      setSearch(undefined);
      setPlan(undefined);
      return;
    }
    const pile = point('centerPlay');
    const actor = seat(s.event.who);
    // A room bot can play again before observers have seen the reveal. Keep
    // it through the next public play, but give a local action priority.
    if (desktop.matches && s.event.mode === 'catomic') {
      setGather({ stock, count: remainingBombs(table), serial: s.serial });
    } else if (s.event.who === 0 || s.event.mode !== 'play') {
      setGather(undefined);
    }
    if (desktop.matches && pile && actor && s.event.who !== 0) {
      if (s.event.mode === 'reclaim-ready') {
        const options = discardChoices(table).map((c) => c.type);
        setSearch({ options, pile, seat: actor, player: s.p[s.event.who].name });
      } else if (s.event.mode === 'reclaim' && s.event.faces[0]) {
        const taken = s.event.faces[0];
        setSearch((current) => ({
          options: current?.options.includes(taken) ? current.options : [taken],
          taken,
          pile,
          seat: actor,
          player: s.p[s.event.who].name,
        }));
        setPlan({ serial: s.serial, paths: [] });
        return;
      } else
        setSearch((current) => (current?.taken && s.event.mode === 'play' ? current : undefined));
    } else setSearch(undefined);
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
      effect:
        ['peek', 'arrange'].includes(s.event.mode) && s.event.who === 0 && desktop.matches
          ? undefined
          : {
              stock,
              pile,
              actor,
              mode: s.event.mode === 'note' && prev.pending?.key === 'skip' ? 'skip' : s.event.mode,
              contact,
              count: s.deck.length,
              landing: last?.to,
            },
    });
  }, [dealing, paused, reduced, returningBomb, s, speed, selection, table]);
  if (!plan || paused || reduced) return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-30 overflow-hidden">
      {gather && (
        <GatherBombs
          key={'gather-' + gather.serial}
          stock={gather.stock}
          count={gather.count}
          onComplete={() => setGather(undefined)}
        />
      )}
      {search && <DiscardSearch search={search} onComplete={() => setSearch(undefined)} />}
      {plan.opening && dealing && <OpeningDeal slots={plan.opening} />}
      {plan.paths.map((p, i) => (
        <Flight key={plan.serial + '-' + i} path={p} />
      ))}
      {plan.effect && <TableEffect key={plan.serial} {...plan.effect} />}
    </div>
  );
}
