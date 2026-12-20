import { PawPrint } from 'lucide-react';
import clsx from 'clsx';
import { useState } from 'react';

export function Artwork({
  name,
  className,
  alt = '',
}: {
  name: string | number;
  className?: string;
  alt?: string;
}) {
  const [failed, setFailed] = useState<string | number>();
  if (failed === name)
    return (
      <span
        className={clsx('grid place-items-center', className)}
        role="img"
        aria-label={alt || '猫爪'}
      >
        <PawPrint size="60%" />
      </span>
    );
  return (
    <img
      draggable={false}
      alt={alt}
      src={'/art/' + name + '.svg'}
      className={className}
      onError={() => setFailed(name)}
    />
  );
}
export function Avatar({
  index,
  className,
  active = false,
  speaking = false,
}: {
  index: number;
  className?: string;
  active?: boolean;
  speaking?: boolean;
}) {
  return (
    <Artwork
      name={'avatar' + index}
      className={clsx(
        'aspect-square shrink-0 rounded-[30%] border-2 object-cover shadow-md',
        speaking ? 'ring-3 ring-mint' : '',
        active ? 'border-gold' : 'border-ink ring-1 ring-cream/25',
        className,
      )}
    />
  );
}
export function CardBack({ className }: { className?: string }) {
  return (
    <Artwork
      name="back"
      className={clsx('aspect-[.69] rounded-[9%] bg-[#151a30] object-fill', className)}
    />
  );
}
