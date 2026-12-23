import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLayoutMode } from '../../app/desktop';
import { useGame, useTable } from '../../app/store';
import { rules } from '../../game/core';
import { confirmSteal, stageSteal, threatenedCard } from '../../game/selection';
import { PlayerName } from '../../ui/PlayerName';
import { ActionBar } from './ActionBar';

export function PairStatus() {
  const { s } = useTable();
  const target = s.pending!.target!;
  if (!s.actor) return <PlayerName name={s.p[target].name} before="抽取" after="的手牌" />;
  if (!target) return <PlayerName name={s.p[s.actor].name} after="在抽你的牌" />;
  return (
    <span className="flex max-w-full">
      <PlayerName name={s.p[s.actor].name} after=" 抽 " />
      <PlayerName name={s.p[target].name} after=" 的牌" />
    </span>
  );
}

export function PairChoice() {
  const { s } = useTable();
  const { target, slot } = s.pending!;
  const local = useGame((x) => x.choice.stealSlot);
  const count = s.p[target!].h.length;
  const desk = useLayoutMode() === 'desk';
  const arrows = desk && count > 1;
  const picked = local ?? slot;
  if (s.actor || s.p[0].takeover) {
    const card = threatenedCard(s);
    return (
      <ActionBar
        hint={
          <span aria-live="polite">
            {card ? (
              <>
                对方选中了你的<strong className="text-gold">「{rules.name(card.type)}」</strong>
              </>
            ) : slot == null ? (
              '正在选牌…'
            ) : (
              '已选中第 ' + (slot + 1) + ' 张，等待确认'
            )}
          </span>
        }
      />
    );
  }
  const step = (delta: number) => ({
    label: delta < 0 ? <ChevronLeft aria-label="上一张" /> : <ChevronRight aria-label="下一张" />,
    run: () => stageSteal(((picked ?? (delta < 0 ? 0 : -1)) + delta + count) % count),
  });
  return (
    <ActionBar
      left={arrows ? step(-1) : undefined}
      right={arrows ? step(1) : undefined}
      primary={{
        label: '确认抽走',
        disabled: slot == null || picked !== slot,
        run: () => slot != null && confirmSteal(slot),
      }}
      hint={
        <span aria-live="polite">
          {picked == null
            ? count === 1
              ? '点选最后一张牌'
              : '点选牌背或左右滑动，确认后抽走'
            : '已选第 ' +
              (picked + 1) +
              ' / ' +
              count +
              ' 张' +
              (!desk
                ? picked === slot
                  ? ' · 下拉选中的牌抽走'
                  : ' · 等待同步'
                : count > 1
                  ? ' · 确认前可以换选'
                  : '')}
        </span>
      }
    />
  );
}
