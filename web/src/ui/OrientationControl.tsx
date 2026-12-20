import { Check, RotateCcw, Smartphone } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { landscape, switchOrientation, useScreenMode } from '../services/orientation';
import { Button } from './Button';

export function OrientationControl({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const mode = useScreenMode();
  const locked = mode === 'landscape' || mode === 'portrait';
  const busy = mode === 'locking';
  const [horizontal, setHorizontal] = useState(landscape.matches);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    function rotate() {
      setHorizontal(landscape.matches);
      setManual(false);
    }
    landscape.addEventListener('change', rotate);
    return () => landscape.removeEventListener('change', rotate);
  }, []);
  // A fulfilled native lock can precede the viewport rotation.
  const guide = manual || (locked && horizontal !== (mode === 'landscape'));
  const Icon = manual ? Check : locked ? RotateCcw : Smartphone;
  const label = locked ? '恢复自动' : horizontal ? '竖屏玩' : '横屏玩';
  return (
    <div
      className={clsx(
        'flex items-center justify-between gap-1 text-gold pointer-fine:contents',
        className,
      )}
    >
      {guide ? (
        <p role="status" className="text-left text-xs leading-snug">
          请{horizontal ? '竖' : '横'}握手机
          <span className="block text-cream">必要时关闭方向锁定</span>
        </p>
      ) : (
        children
      )}
      <Button
        tone="plain"
        size="compact"
        className="shrink-0 gap-1! border-gold/50! px-2! whitespace-nowrap text-gold pointer-fine:hidden!"
        disabled={busy}
        onClick={async () => setManual(!manual && (await switchOrientation()) === 'manual')}
      >
        <Icon
          aria-hidden
          size={17}
          className={clsx(Icon === Smartphone && !horizontal && 'rotate-90')}
        />
        {busy ? '切换中' : manual ? '知道了' : label}
      </Button>
    </div>
  );
}
