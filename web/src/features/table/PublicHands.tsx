import { Eye, GalleryHorizontalEnd } from 'lucide-react';
import { revealMode } from '../../../../shared/hand-visibility.mjs';
import { trading } from '../../game/transfers';
import { open, useGame, useTable } from '../../app/store';
import { Button } from '../../ui/Button';
import { CardView } from '../../ui/CardView';

export function RevealControls({ busy }: { busy: boolean }) {
  const table = useTable();
  const { s } = table;
  const dealing = useGame((x) => x.dealing || trading(x.transfer));
  const mine = revealMode(table, 0) === 'duel';
  const shown = !!s.p[0].publicHand;
  const others = s.p.slice(1).some((p) => p.publicHand);
  if (dealing || s.phase === 'end' || (!mine && !others)) return null;
  return (
    <div
      data-hand-sharing
      data-busy={busy || undefined}
      className="absolute top-[max(9px,env(safe-area-inset-top))] left-[max(10px,env(safe-area-inset-left))] z-20 flex gap-1.5 whitespace-nowrap max-sm:[&>button]:px-1.5! flat:top-auto flat:bottom-[max(4px,env(safe-area-inset-bottom))]"
    >
      {mine && (
        <Button
          size="compact"
          tone="plain"
          className={shown ? 'border-mint/60 text-mint' : 'border-gold/60 text-gold'}
          onClick={() => open('reveal')}
        >
          <Eye size={17} aria-hidden className="max-[384px]:hidden" />
          {shown ? '已明牌' : '明牌'}
        </Button>
      )}
      {others && (
        <Button
          size="compact"
          tone="plain"
          aria-label="查看明牌"
          className="border-gold/60 text-gold max-sm:w-10 max-sm:text-xs"
          onClick={() => open('shown')}
        >
          <GalleryHorizontalEnd size={16} aria-hidden className="max-sm:hidden" />
          <span className="sm:hidden">看牌</span>
          <span className="max-sm:hidden">查看明牌</span>
        </Button>
      )}
    </div>
  );
}

// Keep the piles and action bar accessible on short screens. The full-size
// viewer is also available from the top bar and the player's seat.
export function PublicHands() {
  const { s } = useTable();
  const others = s.p.slice(1).filter((p) => p.publicHand);
  if (!others.length || s.phase === 'end') return null;
  return (
    <aside
      data-public-hands
      aria-label="场上明牌"
      className="mb-10 flex max-w-[92vw] gap-2 desk:absolute desk:left-[3vw] desk:mb-0 desk:max-h-full desk:w-[min(24vw,360px)] desk:flex-col desk:overflow-y-auto flat:max-w-[40vw]"
    >
      {others.map((player, i) => (
        <button
          key={i}
          aria-label={'展开' + player.name + '的明牌'}
          className="flex min-w-0 flex-col items-center gap-1 rounded-2xl border border-gold/35 bg-ink/70 px-2 py-1 text-xs text-gold shadow-md hover:border-gold desk:shrink-0 desk:gap-2 desk:p-3 desk:text-base"
          onClick={() => open('shown')}
        >
          <span className="max-w-full truncate">
            {player.name} · 明牌 {player.h.length} 张
          </span>
          <span className="flex w-full gap-1 overflow-x-auto desk:grid desk:grid-cols-4 desk:gap-1.5">
            {player.publicHand!.map((type, index) => (
              <span key={index} className="w-[min(12vw,6dvh,48px)] shrink-0 desk:w-auto">
                <CardView type={type} compact />
              </span>
            ))}
          </span>
        </button>
      ))}
    </aside>
  );
}
