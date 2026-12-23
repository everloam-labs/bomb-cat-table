import { useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { meta } from '../../game/core';
import { CardView } from '../../ui/CardView';
import { CardLift, useCardPreview } from '../../ui/CardLift';
import { CardBack } from '../../ui/Artwork';
import { cue } from '../../services/audio';

// Feature the first three core illustrations and one attack from the compendium.
const group = (id: string) => meta.CODEX_GROUPS.find((g) => g.id === id)!.types;
const [center, left, right] = group('core');
const spread = [undefined, left, center, right, group('attack')[0]];
const poses = [
  { x: -96, y: 23, angle: -25, z: 1, scale: 0.84 },
  { x: -61, y: 14, angle: -15, z: 2, scale: 0.94 },
  { x: 0, y: 0, angle: -1, z: 4, scale: 1 },
  { x: 61, y: 14, angle: 15, z: 3, scale: 0.94 },
  { x: 96, y: 23, angle: 25, z: 1, scale: 0.84 },
];

const rest = { x: '0%', y: '0%', rotate: 0, scale: 1 };

// The button keeps its original tilt and layer. Slide the face out along that tilt.
function fanOffset(index: number, active: number | null) {
  if (active === null) return rest;
  const selected = poses[active];
  const side = Math.sign(selected.x);
  const card = poses[index];
  if (index === active) {
    if (!side) return { ...rest, y: '-10%', rotate: -card.angle, scale: 1.045 };
    const outer = index === 0 || index === poses.length - 1;
    return {
      x: side * 8 + '%',
      y: outer ? '-39%' : '-24%',
      rotate: side * 5 - card.angle,
      scale: 1.02 / card.scale,
    };
  }
  if (!side) return rest;
  // Give the selected card room, keeping the bottom edges slightly overlapped.
  if (!card.x) return { ...rest, x: -side * 20 + '%' };
  if (Math.sign(card.x) !== side) return { ...rest, x: -side * 12 + '%' };
  if (Math.abs(card.x) > Math.abs(selected.x)) return { ...rest, x: side * 12 + '%' };
  return { ...rest, x: -side * 36 + '%', rotate: -side * 9 };
}

export function Fan() {
  const [quote, show] = useState(center);
  const { active, bind } = useCardPreview({ touch: true });
  const touch = useRef(false);
  const [tapped, setTapped] = useState<number>();
  const reduce = useReducedMotion();
  // Touchscreens have no hover. Keep the chosen face visible after lift-off.
  const focus = active ?? (reduce ? null : (tapped ?? null));
  return (
    <div className="relative mx-auto flex w-full flex-col items-center justify-end gap-2 phone:min-h-0 desk:translate-y-[12%]">
      <div className="relative grid h-[clamp(135px,20dvh,190px)] w-full place-items-center short:h-[125px] phone:[container-type:size] phone:min-h-[72px] phone:h-[min(22dvh,245px)] phone:short:h-[19dvh] compact:h-[16dvh] desk:h-[min(28vw,34dvh,310px)] flat:h-[145px]">
        {spread.map((type, i) => {
          const p = poses[i];
          return (
            <motion.button
              type="button"
              key={type ?? 'back'}
              aria-label={type ? undefined : '查看牌背'}
              data-fan-angle={p.angle}
              data-fan-scale={p.scale}
              {...bind(i, type ? () => show(type) : undefined)}
              onPointerDown={(event) => {
                touch.current = event.pointerType === 'touch';
                if (!touch.current) setTapped(undefined);
              }}
              onClick={(event) => {
                if (event.detail && touch.current) {
                  setTapped((old) => (old === i ? undefined : i));
                }
                if (type) show(type);
                cue('lift');
              }}
              style={{ x: p.x + '%', y: p.y + '%', rotate: p.angle, scale: p.scale, zIndex: p.z }}
              className="group pointer-events-auto absolute top-[8%] w-[min(23vw,10.5dvh)] rounded-lg focus-visible:outline-none short:w-[min(21vw,10dvh)] phone:w-[min(26vw,11.5dvh,53cqh,138px)] desk:w-[min(10.8vw,17dvh,156px)] flat:w-[min(11vw,20dvh)]"
            >
              <CardLift pose={fanOffset(i, focus)}>
                {type ? <CardView type={type} compact /> : <CardBack className="w-full" />}
              </CardLift>
            </motion.button>
          );
        })}
      </div>
      <div
        aria-live="polite"
        className="relative z-10 shrink-0 rounded-full border-2 border-ink bg-[#241712] px-3 py-1 text-xs text-cream shadow-md phone:border phone:border-gold/60 phone:bg-ink/95 phone:px-4 phone:tracking-wide tablet:text-base desk:px-5 desk:py-2 desk:text-[17px] flat:text-[11px]"
      >
        “{meta.QUIPS[quote]}”
      </div>
    </div>
  );
}

const lanterns = [
  ['左侧', '21%', '8%'],
  ['中间', '27.8%', '11%'],
  ['右侧', '40.9%', '6.5%'],
];
export function Lanterns() {
  const [light, set] = useState({ index: -1, key: 0 });
  const reduce = useReducedMotion();
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden [container-type:size]">
      <div className="absolute left-(--crop) aspect-[1280/853] w-[max(100cqw,150.06cqh)] [translate:calc(-1*var(--crop))_0]">
        {lanterns.map(([label, left, top], i) => (
          <button
            key={label}
            type="button"
            aria-label={'轻敲' + label + '猫灯笼'}
            style={{ left, top }}
            className="pointer-events-auto absolute aspect-square w-[max(44px,5%)] -translate-1/2 rounded-full"
            onClick={() => {
              cue('tap');
              set({ index: i, key: light.key + 1 });
            }}
          >
            {light.index === i && !reduce && (
              <motion.span
                key={light.key}
                className="absolute inset-[-35%] rounded-full bg-radial from-amber-100/70 to-transparent"
                initial={{ opacity: 1 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.64 }}
              >
                {Array.from({ length: 6 }, (_, k) => (
                  <motion.i
                    key={k}
                    className="absolute top-1/2 left-1/2 size-1 rounded-full bg-yellow-100"
                    animate={{
                      x: 52 * Math.cos((k * Math.PI) / 3),
                      y: 52 * Math.sin((k * Math.PI) / 3),
                    }}
                    transition={{ duration: 0.55 }}
                  />
                ))}
              </motion.span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
