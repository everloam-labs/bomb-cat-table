import { useGestureGuard } from '../../ui/useGestureGuard';
import { PreviewTarget } from './Targeting';
import { useContext, useLayoutEffect, useCallback, useEffect, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { useMotionValue } from 'motion/react';
import { desktop } from '../../app/desktop';
import { patch, read } from '../../app/store';
import { blocked, canPlay } from '../../game/round';
import { inspect, pick, play, selected, setSelection } from '../../game/selection';
import type { Card, View } from '../../game/types';
import { handOf, rules } from '../../game/core';
import { cue } from '../../services/audio';
import { rememberDrop, type Spot } from './cardMotion';

interface Drag {
  origin: Spot;
  width: number;
  count: number;
  hint: string;
  target?: number;
  aimKind?: string;
}
// The snapshot, selection and five-card mode determine the legal preview.
// Hit testing still follows the pointer. Always revalidate the actual release.
function dragOptions(table: View, ids: number[], five: boolean) {
  const key = rules.classify(selected(table, ids));
  const giving = table.s.phase === 'favor';
  const valid = giving || ((!five || key === 'five') && canPlay(table, key));
  const aim = valid && key && rules.needsTarget(key) && !giving ? key : undefined;
  const recipient = giving && !desktop.matches ? table.s.pending?.source : undefined;
  return {
    table,
    five,
    ids,
    giving,
    recipient,
    valid,
    key,
    aim,
    targets: aim ? table.targets(aim) : [],
  };
}
function hitAttribute(x: number, y: number, attribute: string) {
  const el = document.elementFromPoint(x, y)?.closest('[' + attribute + ']');
  return el ? Number(el.getAttribute(attribute)) : undefined;
}
function sweep(table: View, from: number, to: number) {
  const cards = handOf(table.s);
  const first = cards.findIndex((c) => c.id === from);
  const end = cards.findIndex((c) => c.id === to);
  if (first < 0 || end < 0) return;
  const step = first <= end ? 1 : -1;
  const run = [cards[first]];
  for (let i = first; i !== end && run.length < 3; i += step) {
    const next = cards[i + step];
    if (!rules.match([...run, next])) break;
    run.push(next);
  }
  setSelection(run.map((c) => c.id));
}

// A hold owns the rest of the gesture, including the synthetic click after a touch.
export function useCardHold() {
  const timer = useRef(0);
  const suppress = useRef(false);
  const held = useRef(false);
  const cancelHold = useCallback(() => clearTimeout(timer.current), []);
  function beginHold(delay: number, onHold: () => boolean) {
    cancelHold();
    suppress.current = held.current = false;
    timer.current = window.setTimeout(() => {
      if (onHold()) held.current = suppress.current = true;
    }, delay);
  }
  function moved(dx: number, dy: number, limit = 5) {
    if (Math.hypot(dx, dy) > limit) {
      cancelHold();
      suppress.current = true;
    }
  }
  return { beginHold, cancelHold, moved, suppress, held };
}

export function useCardGesture(card: Card, scrollable: boolean) {
  const guard = useGestureGuard();
  const ref = useRef<HTMLButtonElement>(null);
  const { beginHold, cancelHold, moved, suppress, held } = useCardHold();
  const start = useRef<
    | {
        ids: number[];
        serial: number;
        round: number;
        home?: Spot;
        scrolling?: boolean;
        pointerX: number;
        pointerY: number;
        sweeping?: boolean;
        options?: ReturnType<typeof dragOptions>;
      }
    | undefined
  >(undefined);
  const x = useMotionValue(0),
    y = useMotionValue(0);
  const [drag, setDrag] = useState<Drag>();
  const preview = useContext(PreviewTarget);
  const kind = drag?.aimKind,
    seat = drag?.target;
  useLayoutEffect(() => {
    if (!kind) return;
    preview({ kind, seat, card: card.id });
    return () => preview();
  }, [kind, seat, card.id, preview]);
  useEffect(() => cancelHold, [cancelHold]);
  useDrag(
    ({ first, last, active, canceled, movement: [dx, dy], xy: [px, py], event }) => {
      const { choice, table, round, panels, incoming, tool } = read();
      if (first && table) {
        guard.begin(() => {
          cancelHold();
          suppress.current = true;
          start.current = undefined;
          setDrag(undefined);
        });
        start.current = {
          ids: choice.ids,
          serial: table.s.serial,
          round,
          pointerX: px - dx,
          pointerY: py - dy,
        };
        beginHold(480, () => {
          if (
            blocked() ||
            read().panels.length ||
            read().table?.s.serial !== start.current?.serial ||
            read().incoming === card.id
          )
            return false;
          inspect(card.type);
          return true;
        });
      }
      const origin = start.current;
      const isTouch = 'pointerType' in event && event.pointerType === 'touch';
      moved(dx, dy, isTouch ? 10 : 5);
      if (last || canceled || !active) {
        guard.end();
        cancelHold();
        if (
          canceled ||
          event.type.includes('cancel') ||
          origin?.serial !== table?.s.serial ||
          round !== origin?.round
        )
          suppress.current = true;
        setDrag(undefined);
        start.current = undefined;
      }
      if (
        !origin ||
        origin.scrolling ||
        !table ||
        origin.serial !== table.s.serial ||
        round !== origin.round ||
        panels.length ||
        held.current ||
        canceled ||
        event.type.includes('cancel') ||
        blocked() ||
        incoming === card.id ||
        !table.humanAction() ||
        !['turn', 'favor'].includes(table.s.phase) ||
        choice.targeting
      )
        return;

      if (active && dy >= -5) setDrag(undefined);
      const horizontal = Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 12 && dy > -30;
      // The browser sends a few moves before taking over a long rail.
      // This applies equally while giving a card or building a set of five.
      if (horizontal && scrollable && 'pointerType' in event && event.pointerType === 'touch') {
        origin.scrolling = true;
        if (active) setDrag(undefined);
        return;
      }
      if (!choice.five && table.s.phase === 'turn' && (origin.sweeping || horizontal)) {
        const end = hitAttribute(px, py, 'data-hand-id');
        if (end !== undefined) {
          origin.sweeping = true;
          sweep(table, card.id, end);
        }
        return;
      }
      // While building a 5-card set (< 5 cards), never hijack slight upward drift into an invalid drag.
      if (choice.five && origin.ids.length < 5) return;
      if (dy >= -5) return;
      if (!origin.home) {
        const slot = ref.current;
        if (!slot) return;
        const box = slot.firstElementChild!.getBoundingClientRect();
        origin.home = {
          x: box.left + box.width / 2,
          y: box.top + box.height / 2,
          width: slot.offsetWidth,
        };
      }
      const home = origin.home;
      if (last || origin.options?.table !== table || origin.options.five !== choice.five) {
        const ids = origin.ids.includes(card.id) ? origin.ids : [card.id];
        origin.options = dragOptions(table, ids, choice.five);
      }
      const { ids, key, giving, recipient, valid, aim, targets } = origin.options;
      if (incoming !== undefined && ids.includes(incoming)) return;
      const delivering = recipient !== undefined;
      if (active && (aim || delivering) && tool?.card) patch({ tool: undefined });
      const hit = aim || delivering ? hitAttribute(px, py, 'data-seat') : undefined;
      const target = aim && hit != null && targets.includes(hit) ? hit : undefined;
      const ready = delivering
        ? hit === recipient
        : target !== undefined || (dy <= -52 && Math.abs(dx) <= -dy * 1.35);
      // Keep the face near the hand when aiming, clear of every selectable seat.
      const cx = home.x + (aim ? dx * 0.06 : px - origin.pointerX);
      const cy = delivering
        ? home.y + (py - origin.pointerY) * 0.76
        : home.y + (aim ? Math.max(-24, dy * 0.14) : py - origin.pointerY);
      if (active) {
        x.set(cx);
        y.set(cy);
        const hint = !valid
          ? '当前组合不能出牌'
          : !ready
            ? delivering
              ? '拖到索牌人头像'
              : '上滑出牌'
            : giving
              ? '松手交牌'
              : target !== undefined
                ? '松手指定 ' + table.s.p[target].name
                : aim
                  ? '松手选目标'
                  : '松手出牌';
        const width = home.width;
        const aimKind = aim;
        setDrag((prev) =>
          prev?.hint === hint && prev.target === target && prev.aimKind === aimKind
            ? prev
            : { origin: home, width, count: ids.length, hint, target, aimKind },
        );
        return;
      }
      if (!last) return;
      if (!ready) {
        if (!delivering && dy < -24 && !origin.ids.includes(card.id)) pick(card);
        return;
      }
      if (!valid) {
        setSelection(ids);
        cue('snap');
      } else if (!aim || target !== undefined) {
        if (giving || key !== 'triple')
          rememberDrop(table.s, ids, { x: cx, y: cy, width: home.width * 1.055 });
      }
      play(ids, target);
    },
    { target: ref, pointer: { keys: false }, filterTaps: false },
  );
  return {
    drag,
    x,
    y,
    handlers: {
      ref,
      onClick: (e: React.MouseEvent) => {
        if (e.detail === 0 || !suppress.current) {
          cue('lift');
          pick(card);
        }
        suppress.current = false;
      },
      onContextMenu: (e: React.MouseEvent) => {
        e.preventDefault();
        cancelHold();
        if (!suppress.current && !blocked() && read().incoming !== card.id) inspect(card.type);
        held.current = suppress.current = true;
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === '?' || e.key === 'i') {
          e.preventDefault();
          inspect(card.type);
        }
      },
    },
  };
}
