import { useRef } from 'react';
import { useDrag } from '@use-gesture/react';
import { back, useGame, useTable, type TableAction } from '../../app/store';
import { rules } from '../../game/core';
import { useLayoutMode } from '../../app/desktop';
import { submit, revealHand } from '../../game/round';
import { confirmOrder } from '../../game/selection';
import { ActionBar } from './ActionBar';
import { usePlacement } from './BombPlacement';
import { useReclaim } from './ReclaimCards';

function DepthCaption({ placement }: { placement: ReturnType<typeof usePlacement> }) {
  const { at, max, set } = placement;
  const ref = useRef<HTMLSpanElement>(null);
  useDrag(
    ({ first, movement: [dx], memo, canceled, event }) => {
      const initial = first ? at : memo;
      if (!Number.isInteger(initial)) return;
      const value =
        canceled || event.type === 'pointercancel' ? initial : initial - Math.round(dx / 18);
      set(Math.min(max, Math.max(0, value)));
      return initial;
    },
    { target: ref, enabled: max > 0, axis: 'x', pointer: { keys: false } },
  );
  return (
    <span
      ref={ref}
      data-fine-depth=""
      className="flex min-h-9 min-w-32 touch-none items-center justify-center gap-1 text-cream tabular-nums"
    >
      从顶数第 <strong className="text-gold">{at + 1}</strong> / {max + 1} 张
    </span>
  );
}

function PlaceBomb() {
  const desk = useLayoutMode() === 'desk';
  const placement = usePlacement();
  const { at, max, top, bottom, random, deeper, shallower } = placement;
  const confirm = {
    label: '藏在第 ' + (at + 1) + ' 张',
    run: () => submit({ action: 'hide', at }),
  };
  if (!desk)
    return (
      <ActionBar
        tone="mint"
        primary={confirm}
        right={max ? { label: '随机', run: random } : undefined}
        hint={
          max ? (
            <span className="flex w-full max-w-[370px] items-center justify-between text-gold">
              <button className="min-h-9 min-w-11" onClick={bottom}>
                牌底
              </button>
              <DepthCaption placement={placement} />
              <button className="min-h-9 min-w-11" onClick={top}>
                牌顶
              </button>
            </span>
          ) : (
            '牌堆已空，炸弹将是唯一的一张牌'
          )
        }
      />
    );
  const step =
    'h-8 min-w-11 rounded-full border border-cream/30 bg-ink/50 text-sm text-gold active:bg-ink disabled:opacity-40';
  return (
    <ActionBar
      tone="mint"
      primary={confirm}
      left={{ label: '牌底', run: bottom }}
      right={{ label: '牌顶', run: top }}
      hint={
        <>
          <span className="mr-2 hidden desk:inline">拖动炸弹或点击牌背</span>
          <button className={step} aria-label="靠近牌底一张" disabled={at === max} onClick={deeper}>
            ← 1
          </button>
          <span className="mx-2 tabular-nums">
            从顶数第 {at + 1} / {max + 1} 张
          </span>
          <button className={step} aria-label="靠近牌顶一张" disabled={!at} onClick={shallower}>
            1 →
          </button>
          <button className="ml-1 min-h-8 px-2 text-gold underline" onClick={random}>
            随机
          </button>
        </>
      }
    />
  );
}

function TakeCard() {
  const { card, confirm } = useReclaim();
  const desk = useLayoutMode() === 'desk';
  return (
    <ActionBar
      tone="mint"
      primary={{ label: '确认取回', disabled: !card, run: confirm }}
      hint={
        card
          ? '取回「' + rules.name(card.type) + '」 · ' + rules.C[card.type].hint
          : desk
            ? '选择一张此前的弃牌，取回后继续你的回合'
            : '左右滑动选牌，确认取回后继续你的回合'
      }
    />
  );
}

function SpreadHand() {
  const desk = useLayoutMode() === 'desk';
  const selected = useGame((x) => x.choice.ids.length);
  const type = useGame((x) => x.panels[0]?.card);
  const table = useTable();
  const canPick = table.humanAction() && ['turn', 'favor'].includes(table.s.phase);
  const hint = canPick
    ? selected
      ? table.s.phase === 'favor'
        ? '已选 1 张 · 收起后再确认交牌'
        : '已选 ' + selected + ' 张 · 收起后可出牌'
      : desk
        ? '点选手牌，收起后保留选择'
        : '点牌选中 · 下滑收起并保留选择'
    : type
      ? rules.C[type].hint
      : '点击卡牌查看效果';
  return <ActionBar tone="mint" primary={{ label: '收起手牌', run: back }} hint={hint} />;
}

export function ChoiceBar({ action }: { action: Exclude<TableAction, 'reaction'> }) {
  const { s } = useTable();
  const desk = useLayoutMode() === 'desk';
  switch (action) {
    case 'reveal':
      if (!s.p[0].publicHand)
        return (
          <ActionBar
            left={{ label: '取消', run: back }}
            primary={{
              label: '确认明牌',
              run: () => {
                revealHand();
                back();
              },
            }}
            hint="明牌后本局无法撤回"
          />
        );
    // fall through
    case 'shown':
      return <ActionBar primary={{ label: '返回牌桌', run: back }} hint="选中的牌仍然保密" />;
    case 'out':
      return (
        <ActionBar
          tone="mint"
          primary={{ label: '继续观战', run: back }}
          hint="没有泻火可以化解炸弹 · 你可以继续查看其他玩家的行动"
        />
      );
    case 'wanted':
      return (
        <ActionBar
          primary={{ label: '返回', run: back }}
          hint="点击想索取的牌名，确认出牌后才会向对方索取"
        />
      );
    case 'hand':
      return <SpreadHand />;
    case 'placement':
      return <PlaceBomb />;
    case 'reclaim':
      return <TakeCard />;
    case 'memory':
      return (
        <ActionBar
          tone="mint"
          primary={{ label: desk ? '收起' : '知道了', run: back }}
          hint={
            desk
              ? '从左到右依次摸牌 · 可直接选手牌或点击牌堆摸牌'
              : '从左到右依次摸牌 · 轻点牌面收起'
          }
        />
      );
    case 'order':
      return (
        <ActionBar
          tone="mint"
          primary={{ label: '确认顺序', run: confirmOrder }}
          left={desk ? undefined : { label: '先收起', run: back }}
          hint={
            s.pending?.top?.length === 1
              ? '牌堆只剩一张牌'
              : desk
                ? '左右拖动排序，或依次点击两张牌交换位置'
                : '左右拖动排序 · 也可点两张牌交换位置'
          }
        />
      );
  }
}
