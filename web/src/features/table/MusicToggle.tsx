import { useLayoutEffect, useRef } from 'react';
import { Music } from 'lucide-react';
import { animate } from 'motion/mini';
import { toggleTrack, useAudio } from '../../services/audio';
import { RoundButton } from '../../ui/Button';

// Two alternating beats of the 80 BPM score in dist/bgm.js.
const cycle = (2 * 60) / 80;
const rest = 'translateY(0px) rotate(0deg)';

function useMusicMotion() {
  const note = useRef<SVGSVGElement>(null);
  const clock = useAudio((state) => state.bgm.clock);
  useLayoutEffect(() => {
    const icon = note.current;
    if (!icon || !clock) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let motion: ReturnType<typeof animate> | undefined;
    const sync = () => {
      motion?.cancel();
      if (reduced.matches) return;
      motion = animate(
        icon,
        {
          transform: [
            rest,
            'translateY(-1px) rotate(-5deg)',
            rest,
            rest,
            'translateY(-1px) rotate(5deg)',
            rest,
            rest,
          ],
        },
        {
          duration: cycle,
          delay: -(clock.currentTime % cycle),
          times: [0, 0.08, 0.34, 0.5, 0.58, 0.84, 1],
          // Ease each movement separately so both peaks stay exactly one beat apart.
          ease: ['easeOut', 'easeInOut', 'linear', 'easeOut', 'easeInOut', 'linear'],
          repeat: Infinity,
        },
      );
    };
    sync();
    reduced.addEventListener('change', sync);
    return () => {
      reduced.removeEventListener('change', sync);
      motion?.cancel();
    };
  }, [clock]);
  return note;
}

export function MusicToggle() {
  const enabled = useAudio((state) => state.bgm.enabled);
  const note = useMusicMotion();
  return (
    <RoundButton
      compact
      id="bgmBtn"
      aria-label="背景音乐"
      aria-pressed={enabled}
      title={enabled ? '关闭背景音乐' : '开启背景音乐'}
      className="aria-pressed:border-gold/80 aria-pressed:text-gold"
      onClick={() => toggleTrack('bgm')}
    >
      <Music ref={note} aria-hidden strokeWidth={2.4}>
        {!enabled && (
          <>
            <path d="M3 3l18 18" className="stroke-ink" strokeWidth={6} />
            <path d="M3 3l18 18" />
          </>
        )}
      </Music>
    </RoundButton>
  );
}
