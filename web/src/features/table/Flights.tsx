import { useLayoutEffect, useState, useRef } from 'react';
import { useReducedMotion } from 'motion/react';
import { useGame, playbackRate, useTable, patch, read } from '../../app/store';
import { SwapFlight, exchange } from './SwapFlight';
import { openingGap, openingMs, rackSpot } from './seatMotion';
import { handSpots, measureHand } from './handSpots';
import { desktop } from '../../app/desktop';
import { remainingBombs, discardChoices } from '../../game/presentation';
import { DiscardSearch, type Search } from './DiscardSearch';
import { GatherBombs } from './DeckEffects';
import { CoveredPreview, previewFan, type Preview } from './CoveredPreview';
import { Flight } from './Flight';
import { OpeningDeal } from './OpeningDeal';
import { TableEffect } from './TableEffect';
import { movePaths, type Path } from './flightPaths';
import type { Spot } from './cardMotion';

function point(id: string): Spot | undefined {
  const box = document.getElementById(id)?.getBoundingClientRect();
  if (!box?.width) return;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width };
}

function seat(i: number) {
  return point(i ? 'seat-' + i : 'self');
}

interface Plan {
  serial: number;
  paths: Path[];
  opening?: Spot[];
  swap?: ReturnType<typeof exchange>;
  effect?: React.ComponentProps<typeof TableEffect>;
}

export function Flights({ returningBomb }: { returningBomb: boolean }) {
  const table = useTable();
  const { s } = table;
  const [gather, setGather] = useState<{ stock: Spot; count: number; serial: number }>();
  const [search, setSearch] = useState<Search>();
  const [preview, setPreview] = useState<Preview>();
  const [plan, setPlan] = useState<Plan>();
  const dealing = useGame((x) => x.dealing);
  const paused = useGame((x) => x.paused);
  const speed = useGame(playbackRate);
  const reduced = useReducedMotion();
  const previous = useRef(s);
  const layout = useRef<ReturnType<typeof measureHand>>(undefined);
  const selection = useGame((x) => x.choice.ids);
  const lastSelection = useRef(selection);
  useLayoutEffect(() => {
    const rail = document.getElementById('scrollHand');
    const update = () => {
      layout.current = measureHand(previous.current);
    };
    const scroll = () => {
      if (layout.current && rail) layout.current.scrollLeft = rail.scrollLeft;
    };
    const resized = () => {
      update();
      setPreview(undefined);
      setGather(undefined);
      setSearch(undefined);
      setPlan(undefined);
      patch({ dealing: false, incoming: undefined, transfer: undefined });
    };
    const size = new ResizeObserver(update);
    if (rail) size.observe(rail);
    rail?.addEventListener('scroll', scroll);
    window.addEventListener('resize', resized);
    return () => {
      size.disconnect();
      rail?.removeEventListener('scroll', scroll);
      window.removeEventListener('resize', resized);
    };
  }, []);

  useLayoutEffect(() => {
    const prior = layout.current;
    const chosen = lastSelection.current;
    const prev = previous.current;
    // Remember the old scroll position even if the new layout has just
    // brought a newly dealt card into view. Resolve poses only for a flight.
    const sameHand =
      prior &&
      prior.slots.size === s.p[0].h.length &&
      s.p[0].h.every((card) => prior.slots.has(card.id));
    const measured = sameHand ? prior : measureHand(s);
    layout.current = measured;
    lastSelection.current = selection;
    previous.current = s;
    if (!dealing && !reduced && !paused && prev.serial === s.serial) {
      // A repeated state broadcast must not restart a flight already in progress.
      setPlan((old) => (old?.opening ? undefined : old));
      return;
    }
    const center = !reduced && !paused ? point('stock') : undefined;
    if (!center) {
      setPreview(undefined);
      if (dealing || read().transfer || read().incoming !== undefined)
        patch({ dealing: false, incoming: undefined, transfer: undefined });
      setGather(undefined);
      setSearch(undefined);
      setPlan(undefined);
      return;
    }
    const now = handSpots(s, measured, selection);
    const stock = { ...center, width: document.getElementById('stock')!.offsetWidth, angle: -2 };
    if (dealing) {
      setPreview(undefined);
      if (!now.size || now.size !== s.p[0].h.length) {
        patch({ dealing: false });
        return;
      }
      const slots = [...now.values()];
      const paths: Path[] = slots.map((to, card) => ({
        kind: 'deal',
        count: card + 1,
        from: stock,
        to,
        delay: card * openingGap,
        duration: openingMs,
      }));
      setPlan((old) => (old?.opening ? old : { serial: s.serial, paths, opening: slots }));
      return;
    }
    // The local spread already contains the returning card and its neighbours.
    if (returningBomb || s.serial !== prev.serial + 1) {
      setPreview(undefined);
      setGather(undefined);
      setSearch(undefined);
      setPlan(undefined);
      return;
    }
    const pile = point('centerPlay');
    const actor = seat(s.event.who);
    // Keep the same three backs across confirmation and a quick follow-up
    // draw. The ordinary plan below is replaced on every public action.
    const { mode, who } = s.event;
    if (who && actor && (mode === 'peek' || mode === 'arrange') && s.deck.length) {
      const remaining = s.deck.length;
      setPreview({
        serial: s.serial,
        mode,
        stock,
        fan: previewFan(who, actor, stock, remaining),
        remaining,
      });
    } else if (who && mode === 'arranged') {
      setPreview((current) => (current?.mode === 'arrange' ? { ...current, mode } : current));
    } else if (!who || s.phase === 'end') setPreview(undefined);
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
          seat: rackSpot(s.event.who, s.p[s.event.who].h.length) ?? actor,
          player: s.p[s.event.who].name,
        }));
        setPlan({ serial: s.serial, paths: [] });
        return;
      } else
        setSearch((current) => (current?.taken && s.event.mode === 'play' ? current : undefined));
    } else setSearch(undefined);
    const before = prior ? handSpots(prev, prior, chosen) : new Map<number, Spot>();
    const transfer = read().transfer;
    if (transfer?.swap) {
      setPlan({ serial: s.serial, paths: [], swap: exchange(transfer, prev, before, now, stock) });
      return;
    }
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
        ['peek', 'arrange', 'arranged'].includes(mode) && (who !== 0 || desktop.matches)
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
    <div
      data-flight-layer=""
      aria-hidden
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
    >
      {preview && (
        <CoveredPreview
          key={preview.serial}
          preview={preview}
          onComplete={() => setPreview(undefined)}
        />
      )}
      {gather && (
        <GatherBombs
          key={'gather-' + gather.serial}
          stock={gather.stock}
          count={gather.count}
          onComplete={() => setGather(undefined)}
        />
      )}
      {search && <DiscardSearch search={search} onComplete={() => setSearch(undefined)} />}
      {plan.swap && <SwapFlight key={plan.serial} plan={plan.swap} />}
      {plan.opening && dealing && <OpeningDeal slots={plan.opening} />}
      {plan.paths.map((p, i) => (
        <Flight key={plan.serial + '-' + i} path={p} />
      ))}
      {plan.effect && <TableEffect key={plan.serial} {...plan.effect} />}
    </div>
  );
}
