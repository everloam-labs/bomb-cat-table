import { CardRows } from '../table/CardChoices';
import { Eye } from 'lucide-react';
import { revealMode } from '../../../../shared/hand-visibility.mjs';
import { back, open, read, updatePanel, useGame, useTable } from '../../app/store';
import { handOf } from '../../game/core';
import { revealHand } from '../../game/round';
import { Button } from '../../ui/Button';
import { CardOption } from '../../ui/CardView';
import { Sheet } from '../../ui/Sheet';
import { ReturnButton } from './PanelActions';

function Faces({ cards, strip = false }: { cards: string[]; strip?: boolean }) {
  function inspect(card: string) {
    if (read().panels.at(-1)?.kind === 'detail') updatePanel({ card });
    else open('detail', { card });
  }
  if (!cards.length) return <p className="text-center text-cream/75">暂无手牌</p>;
  const options = cards.map((type, i) => (
    <CardOption key={i} type={type} onClick={() => inspect(type)} />
  ));
  if (strip) return <CardRows source="winner">{options}</CardRows>;
  return (
    <div className="flex flex-wrap justify-center gap-1.5 desk:gap-2">
      {options.map((option) => (
        <div key={option.key} className="w-[min(23%,90px)] [&>button]:w-full">
          {option}
        </div>
      ))}
    </div>
  );
}

function useUnavailable() {
  return useGame((x) => x.waiting || x.paused || (!!x.room && x.link !== 'open'));
}

export function RevealPanel() {
  const { s } = useTable();
  const shown = !!s.p[0].publicHand;
  const bot = useGame(
    (x) => x.available && (!x.room || s.p.some((p) => p.alive && p.kind === 'bot')),
  );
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
      <p className="mb-3 text-balance text-center">
        {shown
          ? '全桌都能看到你的手牌。选牌和已知牌顶仍然保密。'
          : '本局结束前，全桌都能看到你的手牌，包括之后拿到的牌。确认后无法撤回。'}
        {bot && <span className="block text-gold">开启 AI 时，AI 对手也能看到明牌。</span>}
      </p>
      <Faces cards={handOf(s).map((c) => c.type)} />
    </Sheet>
  );
}

export function ShownPanel() {
  const { s } = useTable();
  return (
    <Sheet title="查看明牌" onClose={back} footer={<ReturnButton>返回牌桌</ReturnButton>}>
      <div className="grid gap-4">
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
    </Sheet>
  );
}

export function WinnerHand() {
  const table = useTable();
  const winner = table.s.p[table.s.winner!];
  const unavailable = useUnavailable();
  if (!winner.h.length) return <p className="text-center text-cream/75">赢家没有剩余手牌</p>;
  if (winner.publicHand)
    return (
      <section aria-label="赢家手牌" className="w-full min-w-0 text-xs">
        <h3 className="truncate text-center text-gold">
          {winner.name}展示了剩余手牌 · {winner.publicHand.length} 张
        </h3>
        <Faces cards={winner.publicHand} strip />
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
