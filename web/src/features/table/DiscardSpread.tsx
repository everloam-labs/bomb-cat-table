import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Layers, ChevronsDownUp } from 'lucide-react';
import { useDrag } from '@use-gesture/react';
import {
  animate,
  motion,
  useMotionValue,
  usePresence,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { patch, read, useGame, useTable } from '../../app/store';
import { rules } from '../../game/core';
import { CardView } from '../../ui/CardView';
import { discardPose, discardTop, stackAngle } from './cardMotion';
import { discardFan, discardTransform, type DiscardFan } from './discardFan';

interface FaceProps {
  type: string;
  start?: ReturnType<typeof discardPose>;
  fan: DiscardFan;
  index: number;
  progress: MotionValue<number>;
  scroll: MotionValue<number>;
}

function Face({ type, start, fan, index, progress, scroll }: FaceProps) {
  const slot = useMemo(() => fan.slot(index), [fan, index]);
  // Paint the exposed faces immediately. Build the buried artwork in small
  // batches while the packet moves left, before the first slot is uncovered.
  const [ready, prepare] = useState(
    () => !!start || !slot.indexed || progress.get() >= slot.prepareAt,
  );
  useLayoutEffect(() => {
    if (ready) return;
    return progress.on('change', (t) => {
      if (t >= slot.prepareAt) prepare(true);
    });
  }, [ready, progress, slot.prepareAt]);
  // Set the pose in the scroll callback so Motion can batch the DOM writes
  // without scheduling a separate calculation per card on the next frame.
  const transform = useMotionValue(
    discardTransform(fan, slot, start, progress.get(), scroll.get()),
  );
  useLayoutEffect(() => {
    const update = () =>
      transform.set(discardTransform(fan, slot, start, progress.get(), scroll.get()));
    update();
    const move = scroll.on('change', update);
    const open = progress.on('change', update);
    return () => {
      move();
      open();
    };
  }, [fan, slot, start, progress, scroll, transform]);
  if (!ready) return null;
  return (
    <motion.span
      className="absolute -translate-1/2"
      style={{ left: slot.left, top: fan.top, width: fan.width, transform }}
    >
      <CardView type={type} indexed={slot.indexed} />
    </motion.span>
  );
}

export function DiscardSpread() {
  const { s } = useTable();
  const { discard } = s;
  const { first, base, faces } = discardTop(s);
  const count = discard.length;
  const [present, remove] = usePresence();
  const reduced = useReducedMotion();
  const paused = useGame((x) => x.paused);
  const root = useRef<HTMLButtonElement>(null);
  const rail = useRef<HTMLSpanElement>(null);
  const [area, setArea] = useState<{ bounds: DOMRect; pile: DOMRect }>();
  const fan = useMemo(() => area && discardFan(area.bounds, area.pile, count), [area, count]);
  const scroll = useMotionValue(0);
  const progress = useMotionValue(reduced ? 1 : 0);
  const opacity = useTransform(progress, [0.2, 0.65], [0, 1]);

  useEffect(() => {
    if (!root.current?.matches(':focus-visible')) return;
    return () => {
      if (document.activeElement === document.body && !read().tool && !read().panels.length)
        document
          .querySelector<HTMLButtonElement>('#centerPlay [aria-expanded]')
          ?.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    const stage = root.current!;
    const pile = document.getElementById('centerPlay')!;
    const measure = () => {
      const bounds = stage.getBoundingClientRect();
      const box = pile.getBoundingClientRect();
      setArea((prev) =>
        prev &&
        prev.bounds.width === bounds.width &&
        prev.bounds.height === bounds.height &&
        prev.pile.width === box.width &&
        prev.pile.left === box.left &&
        prev.pile.top === box.top
          ? prev
          : { bounds, pile: box },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(pile);
    return () => observer.disconnect();
  }, []);

  const previous = useRef<DiscardFan | undefined>(undefined);
  useLayoutEffect(() => {
    if (!fan) return;
    const el = rail.current!;
    const old = previous.current;
    // Follow new discards at the end, but keep the current card in view
    // when the player is reading further back or the screen rotates.
    el.scrollLeft =
      !old || scroll.get() >= old.overflow - 1
        ? fan.overflow
        : (scroll.get() / old.step) * fan.step;
    scroll.set(el.scrollLeft);
    previous.current = fan;
  }, [fan, scroll]);

  // Touch and trackpads use the browser's momentum scrolling. For mouse
  // drags, filterTaps also stops the release from closing the spread.
  useDrag(
    ({ active, event, offset: [x] }) => {
      if (!active || ('pointerType' in event && event.pointerType === 'touch')) return;
      rail.current!.scrollLeft = -x;
    },
    {
      enabled: !!fan?.overflow,
      target: rail,
      axis: 'x',
      from: () => [-rail.current!.scrollLeft, 0],
      filterTaps: true,
      pointer: { keys: false },
    },
  );

  // Presence registers exits during layout. Even an instant close must
  // finish after that registration, or the hidden pile stays mounted.
  useEffect(() => {
    const finish = () => {
      if (!present) remove?.();
    };
    const end = present ? 1 : 0;
    if (paused || reduced) {
      progress.jump(end);
      finish();
      return;
    }
    const duration = (present ? 0.72 : 0.56) + Math.min(0.32, count * 0.008);
    const sweep = animate(progress, end, {
      duration: duration * Math.abs(end - progress.get()),
      ease: 'linear',
      onComplete: finish,
    });
    return () => sweep.stop();
  }, [present, remove, paused, reduced, progress, count]);

  return (
    <button
      ref={root}
      autoFocus
      type="button"
      data-discard-spread=""
      aria-expanded={present}
      aria-label={(present ? '收起' : '展开') + '弃牌堆，共 ' + count + ' 张'}
      aria-describedby="discardOrder"
      onClick={() => patch({ tool: present ? undefined : { kind: 'discard' } })}
      onKeyDown={(event) => {
        if (!fan?.overflow) return;
        const el = rail.current!;
        const destinations: Record<string, number> = {
          ArrowLeft: el.scrollLeft - Math.round(fan.step),
          ArrowRight: el.scrollLeft + Math.round(fan.step),
          Home: 0,
          End: fan.overflow,
        };
        if (destinations[event.key] === undefined) return;
        event.preventDefault();
        el.scrollTo({ left: destinations[event.key], behavior: reduced ? 'instant' : 'smooth' });
      }}
      className="group absolute inset-0 z-10 focus-visible:outline-none"
    >
      <span className="sr-only" id="discardOrder">
        从堆底到堆顶，{discard.map((c) => rules.name(c.type)).join('、')}
      </span>
      <motion.span
        aria-hidden
        style={{ opacity, top: (fan?.space ?? 0) + 5 }}
        className="absolute left-1/2 z-10 flex h-7 w-max -translate-x-1/2 items-center gap-1.5 rounded-full bg-ink/90 px-3 text-xs text-cream shadow-lg group-focus-visible:outline-2 group-focus-visible:outline-gold desk:h-8 desk:text-sm"
      >
        <Layers size={15} className="text-gold" />
        弃牌堆 · {count} 张
        {!!fan?.overflow && <span className="font-normal text-cream/80">左右滑动</span>}
        <span className="ml-1 flex items-center gap-1 border-l border-cream/30 pl-2 text-gold">
          <ChevronsDownUp size={15} />
          收起
        </span>
      </motion.span>
      <span
        ref={rail}
        aria-hidden
        data-discard-rows=""
        className="absolute inset-0 touch-pan-x overflow-x-auto overflow-y-hidden overscroll-x-contain select-none [scrollbar-width:none] data-[overflow]:cursor-grab data-[overflow]:mask-[linear-gradient(to_right,transparent,black_12px,black_calc(100%-12px),transparent)] data-[overflow]:active:cursor-grabbing"
        data-overflow={!!fan?.overflow || undefined}
        onScroll={(event) => scroll.set(event.currentTarget.scrollLeft)}
        onWheel={(event) => {
          if (!event.deltaX && !event.ctrlKey) event.currentTarget.scrollLeft += event.deltaY;
        }}
      >
        {fan && (
          <span
            className="relative block h-full overflow-clip"
            style={{ width: `calc(100% + ${fan.overflow}px)` }}
          >
            {discard.map(({ type, id }, i) => (
              <Face
                key={id}
                type={type}
                start={
                  i < base
                    ? undefined
                    : i < first
                      ? { angle: stackAngle(i - base), dx: 0, scale: 1 }
                      : discardPose(faces.length - count + i, faces.length)
                }
                fan={fan}
                index={i}
                progress={progress}
                scroll={scroll}
              />
            ))}
          </span>
        )}
      </span>
    </button>
  );
}
