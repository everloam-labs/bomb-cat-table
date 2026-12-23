import { CardRows } from '../table/CardChoices';
import { Eye } from 'lucide-react';
import { revealMode } from '../../../../shared/hand-visibility.mjs';
import { back, open, read, updatePanel, useGame, useTable } from '../../app/store';
import { handOf } from '../../game/core';
import { revealHand } from '../../game/round';
import { Button } from '../../ui/Button';
import { CardOption, CardView } from '../../ui/CardView';
import { Sheet } from '../../ui/Sheet';
import { ReturnButton } from './PanelActions';

function Faces({ cards }: { cards: string[] }) {
  if (!cards.length) return <p className="text-center text-cream/75">暂无手牌</p>;
  return (
    <div className="flex flex-wrap justify-center gap-1.5 desk:gap-2">
      {cards.map((type, i) => (
        <CardView key={i} type={type} className="max-w-[min(23%,90px)]" />
      ))}
    </div>
  );
}

function useUnavailable() {
  return useGame((x) => x.waiting || x.paused || (!!x.room && x.link !== 'open'));
}

export function RevealNotice({ inline = false }: { inline?: boolean }) {
  const { s } = useTable();
  const shown = !!s.p[0].publicHand;
  const bot = useGame(
    (x) => x.available && (!x.room || s.p.some((p) => p.alive && p.kind === 'bot')),
  );
  return (
    <>
      {inline && !shown && <Eye aria-hidden className="mx-auto mb-3 text-gold" size={34} />}
      <p className="mb-3 text-balance text-center">
        {shown
          ? '全桌都能看到你的手牌。选牌和已知牌顶仍然保密。'
          : '本局结束前，全桌都能看到你的手牌，包括之后拿到的牌。确认后无法撤回。'}
        {bot && <span className="block text-gold">开启 AI 时，AI 对手也能看到明牌。</span>}
      </p>
      {(!inline || shown) && <Faces cards={handOf(s).map((c) => c.type)} />}
    </>
  );
}
export function RevealPanel() {
  const { s } = useTable();
  const shown = !!s.p[0].publicHand;
  const unavailable = useUnavailable();
  return (
    <Sheet
      title={shown ? '我的明牌' : '要公开手牌吗？'}
      onClose={back}
      footer={
        shown ? (
          <ReturnButton>返回牌桌</ReturnButton>
        ) : (
          <>
            <ReturnButton tone="wood">取消</ReturnButton>
            <Button
              tone="gold"
              disabled={unavailable}
              onClick={() => {
                revealHand();
                back();
              }}
            >
              确认明牌
            </Button>
          </>
        )
      }
    >
      <RevealNotice />
    </Sheet>
  );
}

export function ShownHands() {
  const { s } = useTable();
  return (
    <div className="grid max-h-full w-full gap-4 overflow-y-auto overscroll-contain">
      {s.p.slice(1).map(
        (player, i) =>
          player.publicHand && (
            <section key={i}>
              <h3 className="mb-2 text-center text-gold">
                {player.name} · {player.publicHand.length} 张
              </h3>
              <Faces cards={player.publicHand} />
            </section>
          ),
      )}
    </div>
  );
}

export function ShownPanel() {
  return (
    <Sheet title="查看明牌" onClose={back} footer={<ReturnButton>返回牌桌</ReturnButton>}>
      <ShownHands />
    </Sheet>
  );
}

export function WinnerHand() {
  const table = useTable();
  const winner = table.s.p[table.s.winner!];
  const unavailable = useUnavailable();
  function inspect(card: string) {
    if (read().panels.at(-1)?.kind === 'detail') updatePanel({ card });
    else open('detail', { card });
  }
  if (!winner.h.length) return <p className="text-center text-cream/75">赢家没有剩余手牌</p>;
  if (winner.publicHand)
    return (
      <section aria-label="赢家手牌" className="w-full min-w-0 text-xs">
        <h3 className="truncate text-center text-gold">
          {winner.name}展示了剩余手牌 · {winner.publicHand.length} 张
        </h3>
        <CardRows source="winner">
          {winner.publicHand.map((type, i) => (
            <CardOption key={i} type={type} onClick={() => inspect(type)} />
          ))}
        </CardRows>
      </section>
    );
  if (revealMode(table, 0) !== 'winner') return null;
  return (
    <Button size="compact" tone="mint" disabled={unavailable} onClick={revealHand}>
      <Eye aria-hidden size={18} />
      展示剩余手牌
    </Button>
  );
}
