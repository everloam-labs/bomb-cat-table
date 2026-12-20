import { useEffect, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { useMotionValue } from 'motion/react';
import { read } from '../../app/store';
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
}
function hitAttribute(x: number, y: number, attribute: string) {
  const el = document.elementsFromPoint(x, y).find((el) => el.hasAttribute(attribute));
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

export function useCardGesture(card: Card) {
  const ref = useRef<HTMLButtonElement>(null);
  const hold = useRef(0),
    suppress = useRef(false),
    held = useRef(false);
  const start = useRef<
    | {
        ids: number[];
        serial: number;
        round: number;
        home: Spot;
        pointerX: number;
        pointerY: number;
        sweeping?: boolean;
      }
    | undefined
  >(undefined);
  const x = useMotionValue(0),
    y = useMotionValue(0);
  const [drag, setDrag] = useState<Drag>();
  const cancelHold = () => clearTimeout(hold.current);
  useEffect(() => {
    const abandon = () => {
      cancelHold();
      start.current = undefined;
      setDrag(undefined);
    };
    window.addEventListener('blur', abandon);
    return () => {
      cancelHold();
      window.removeEventListener('blur', abandon);
    };
  }, []);
  useDrag(
    ({ first, last, active, canceled, movement: [dx, dy], xy: [px, py], event }) => {
      const { choice, table, round, panels, incoming } = read();
      if (first && table) {
        suppress.current = false;
        held.current = false;
        const slot = ref.current;
        if (!slot) return;
        const box = slot.firstElementChild!.getBoundingClientRect();
        const home = {
          x: box.left + box.width / 2,
          y: box.top + box.height / 2,
          width: slot.offsetWidth,
        };
        start.current = {
          ids: choice.ids,
          serial: table.s.serial,
          round,
          home,
          pointerX: px - dx,
          pointerY: py - dy,
        };
        hold.current = window.setTimeout(() => {
          if (
            blocked() ||
            read().panels.length ||
            read().table?.s.serial !== start.current?.serial ||
            read().incoming === card.id
          )
            return;
          held.current = suppress.current = true;
          inspect(card.type);
        }, 480);
      }
      const origin = start.current;
      if (Math.hypot(dx, dy) > 5) {
        cancelHold();
        suppress.current = true;
      }
      if (last || canceled || !active) {
        cancelHold();
        setDrag(undefined);
        start.current = undefined;
      }
      if (
        !origin ||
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

      if (
        !choice.five &&
        table.s.phase === 'turn' &&
        (origin.sweeping || (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 12 && dy > -30))
      ) {
        const end = hitAttribute(px, py, 'data-hand-id');
        if (end !== undefined) {
          origin.sweeping = true;
          sweep(table, card.id, end);
        }
        return;
      }
      if (dy >= -5) return;
      const ids = origin.ids.includes(card.id) ? origin.ids : [card.id];
      if (incoming !== undefined && ids.includes(incoming)) return;
      const key = rules.classify(selected(table, ids));
      const giving = table.s.phase === 'favor';
      const valid = giving || ((!choice.five || key === 'five') && canPlay(table, key));
      const aim = key && rules.needsTarget(key) && !giving;
      const hit = aim ? hitAttribute(px, py, 'data-seat') : undefined;
      const target = aim && hit != null && table.targets(key).includes(hit) ? hit : undefined;
      const ready = target !== undefined || (dy <= -52 && Math.abs(dx) <= -dy * 1.35);
      const cx = origin.home.x + px - origin.pointerX;
      const cy = origin.home.y + py - origin.pointerY;
      if (active) {
        x.set(cx);
        y.set(cy);
        const hint = !valid
          ? '当前组合不能出牌'
          : !ready
            ? '上滑出牌'
            : giving
              ? '松手交牌'
              : target !== undefined
                ? '松手指定 ' + table.s.p[target].name
                : aim
                  ? '松手选目标'
                  : '松手出牌';
        const width = origin.home.width;
        setDrag((prev) =>
          prev?.hint === hint && prev.target === target
            ? prev
            : { origin: origin.home, width, count: ids.length, hint, target },
        );
        return;
      }
      if (!last) return;
      if (!ready) {
        if (dy < -24 && !origin.ids.includes(card.id)) pick(card);
        return;
      }
      if (!valid) {
        setSelection(ids);
        cue('snap');
      } else if (!aim || target !== undefined) {
        if (giving || key !== 'triple')
          rememberDrop(table.s, ids, { x: cx, y: cy, width: origin.home.width * 1.055 });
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
