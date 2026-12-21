import { back, useGame, useTable, type TableAction } from '../../app/store';
import { rules } from '../../game/core';
import { submit } from '../../game/round';
import { confirmOrder } from '../../game/selection';
import { ActionBar } from './ActionBar';
import { usePlacement } from './BombPlacement';
import { useReclaim } from './ReclaimCards';

function PlaceBomb() {
  const { at, max, top, bottom, random, deeper, shallower } = usePlacement();
  const step =
    'h-8 min-w-11 rounded-full border border-cream/30 bg-ink/50 text-sm text-gold active:bg-ink disabled:opacity-40';
  return (
    <ActionBar
      tone="mint"
      primary={{
        label: '藏在第 ' + (at + 1) + ' 张',
        run: () => submit({ action: 'hide', at }),
      }}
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
  return (
    <ActionBar
      tone="mint"
      primary={{ label: '确认取回', disabled: !card, run: confirm }}
      hint={
        card
          ? '取回「' + rules.name(card.type) + '」 · ' + rules.C[card.type].hint
          : '选择一张此前的弃牌，取回后继续你的回合'
      }
    />
  );
}

function SpreadHand() {
  const selected = useGame((x) => x.choice.ids.length);
  const type = useGame((x) => x.panels[0]?.card);
  const table = useTable();
  const canPick = table.humanAction() && ['turn', 'favor'].includes(table.s.phase);
  const hint = canPick
    ? selected
      ? '已选 ' + selected + ' 张 · 收起后可出牌'
      : '点选手牌，收起后保留选择'
    : type
      ? rules.C[type].hint
      : '点击卡牌查看效果';
  return <ActionBar tone="mint" primary={{ label: '收起手牌', run: back }} hint={hint} />;
}

export function ChoiceBar({ action }: { action: Exclude<TableAction, 'reaction'> }) {
  const { s } = useTable();
  switch (action) {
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
          primary={{ label: '收起', run: back }}
          hint="从左到右依次摸牌 · 可直接选手牌或点击牌堆摸牌"
        />
      );
    case 'order':
      return (
        <ActionBar
          tone="mint"
          primary={{ label: '确认顺序', run: confirmOrder }}
          hint={
            s.pending?.top?.length === 1
              ? '牌堆只剩一张牌'
              : '左右拖动排序，或依次点击两张牌交换位置'
          }
        />
      );
  }
}
