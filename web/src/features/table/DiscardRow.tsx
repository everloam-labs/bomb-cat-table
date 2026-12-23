import { useLayoutEffect, useMemo, useState } from 'react';
import { motion, motionValue, type MotionValue } from 'motion/react';
import type { State } from '../../game/types';
import { CardView } from '../../ui/CardView';
import { discardPose, discardTop, stackAngle } from './cardMotion';
import { discardTransform, type DiscardFan } from './discardFan';

interface Props {
  state: State;
  fan: DiscardFan;
  progress: MotionValue<number>;
  scroll: MotionValue<number>;
}

function trackRow({ state, fan, progress, scroll }: Props) {
  const { first, base, faces } = discardTop(state);
  const count = state.discard.length;
  const row = state.discard.map(({ type, id }, i) => {
    const slot = fan.slot(i);
    const start =
      i < base
        ? undefined
        : i < first
          ? { angle: stackAngle(i - base), dx: 0, scale: 1 }
          : discardPose(faces.length - count + i, faces.length);
    const transform = motionValue(discardTransform(fan, slot, start, progress.get(), scroll.get()));
    return { id, type, slot, start, transform };
  });

  // Build the visible arc first, then two batches of older cards. All are
  // mounted by the time the packet starts to open, including after a fling.
  const visible = Math.ceil((fan.size.travel + 1.5 * fan.width) / fan.step) + 1;
  const buried = Math.max(0, Math.min(base, count - visible));
  const stages = [base, buried, Math.floor(buried / 2), 0];
  const stage = (t: number) =>
    Math.min(stages.length - 1, Math.floor((t * stages.length) / fan.reach));

  // Once the fan has opened, native scrolling moves the entire row. Only
  // the cards crossing the arc need new poses, even on a jump to either end.
  function listen(prepare: (first: number) => void) {
    let settled = false;
    let previous = scroll.get();
    let exposed = -1;
    function update() {
      const x = scroll.get(),
        t = progress.get();
      const scrolling = t === 1 && settled;
      const begin = scrolling ? Math.max(0, Math.floor(Math.min(x, previous) / fan.step)) : 0;
      const end = scrolling
        ? Math.min(count, Math.ceil((Math.max(x, previous) + fan.size.travel) / fan.step) + 1)
        : count;
      for (let i = begin; i < end; i++) {
        const { slot, start, transform } = row[i];
        transform.set(discardTransform(fan, slot, start, t, x));
      }
      if (stage(t) > exposed) {
        exposed = stage(t);
        prepare(stages[exposed]);
      }
      settled = t === 1;
      previous = x;
    }
    update();
    const move = scroll.on('change', update);
    const open = progress.on('change', update);
    return () => {
      move();
      open();
    };
  }
  return { row, base, initial: stages[stage(progress.get())], listen };
}

export function DiscardRow({ state, fan, progress, scroll }: Props) {
  const { row, base, initial, listen } = useMemo(
    () => trackRow({ state, fan, progress, scroll }),
    [state, fan, progress, scroll],
  );
  const [first, setFirst] = useState(initial);
  useLayoutEffect(() => listen((i) => setFirst((was) => Math.min(was, i))), [listen]);
  return row.slice(Math.min(first, base)).map(({ id, type, slot, transform }) => (
    <motion.span
      key={id}
      className="absolute -translate-1/2"
      style={{ left: slot.left, top: fan.top, width: fan.width, transform }}
    >
      <CardView type={type} indexed={slot.indexed} />
    </motion.span>
  ));
}
