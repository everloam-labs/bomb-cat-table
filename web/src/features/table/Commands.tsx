import { useLayoutMode } from '../../app/desktop';
import { useDrawOnStock } from './Stock';
import { targetHint } from './Targeting';
import { ActionBar, Seconds } from './ActionBar';
import { PendingAction } from '../../ui/PendingAction';
import { back, open, patch, useGame, useTable, none } from '../../app/store';
import { rules } from '../../game/core';
import { canPlay, submit } from '../../game/round';
import {
  clearSelection,
  cancelTarget,
  fivePossible,
  inspect,
  play,
  playRestriction,
  selected,
  suggest,
} from '../../game/selection';
import { hintFor, eventLine } from '../../game/presentation';
import type { TableAction } from '../../app/store';
import { PairChoice } from './PairChoice';
import { ChoiceBar } from './ChoiceBar';

const draw = { label: '摸牌', run: () => submit({ action: 'draw' }), id: 'draw' };
const clear = { label: '取消', run: clearSelection };
const details = { label: '详情', run: () => open('reaction') };
// Keep a generous hit area without increasing the height of a turn prompt.
const hintButton =
  'relative ml-1 min-h-6 shrink-0 px-2 text-gold underline underline-offset-2 after:absolute after:-inset-y-1 after:inset-x-0';

export function Commands({ action }: { action?: TableAction }) {
  const table = useTable(),
    { s } = table;
  const direct = useDrawOnStock();
  const phone = useLayoutMode() !== 'desk';
  const fast = useGame((x) => x.fast);
  const canSpeedUp = useGame((x) => !!x.solo && x.speed < 4);
  const choice = useGame((x) => x.choice);
  const dealing = useGame((x) => x.dealing);
  const incoming = useGame((x) => x.incoming);
  const taking = useGame((x) => x.transfer?.stealSlot !== undefined && x.transfer.to === 0);
  const showingCard = useGame((x) => !!x.tool?.card);
  const cards = selected(table, choice.ids);
  const last = cards.at(-1);
  const kind = rules.classify(cards);
  if (action && action !== 'reaction') return <ChoiceBar action={action} />;
  if (dealing || taking) return <ActionBar />;
  if (s.phase === 'steal') return <PairChoice />;
  if (s.phase === 'end')
    return <ActionBar primary={{ label: '查看结算', run: () => open('finish') }} />;
  if (!table.humanAction())
    return (
      <ActionBar
        primary={direct ? undefined : { label: '查看手牌', run: () => open('hand') }}
        guide={
          direct && (
            <span className="main-action flex w-auto! items-center justify-center text-sm! text-cream/90 flat:text-xs!">
              {s.p[0].h.length ? '点头像查看手牌' : '等待下一回合'}
            </span>
          )
        }
        right={
          canSpeedUp
            ? {
                label: fast ? '恢复原速' : s.p[0].alive ? '加速到我' : '加速观战',
                run: () => patch({ fast: !fast }),
              }
            : undefined
        }
        tone="mint"
        hint={eventLine(s.event, s, incoming)}
      />
    );
  if (choice.targeting) {
    const missing = kind === 'triple' && !choice.wanted;
    const who = choice.aim === undefined ? '' : s.p[choice.aim].name;
    return (
      <ActionBar
        left={{
          label: '取消',
          run: cancelTarget,
        }}
        primary={{
          id: 'play',
          label: missing ? '选择牌名' : '确认出牌',
          disabled: !who,
          run: missing ? () => open('wanted') : () => play(),
        }}
        hint={
          !who ? (
            hintFor(kind!)
          ) : kind === 'triple' ? (
            <button onClick={() => open('wanted')}>
              向 {who} 要「{choice.wanted ? rules.name(choice.wanted) : '选牌'}」 · 更改
            </button>
          ) : (
            targetHint(kind!, who)
          )
        }
      />
    );
  }
  const q = s.pending;
  switch (s.phase) {
    case 'reaction':
      return (
        <ActionBar
          tone="danger"
          left={{ label: '放行', run: () => submit({ action: 'react', stop: false }) }}
          right={action === 'reaction' ? { label: '收起详情', run: back } : details}
          primary={{
            label: (
              <>
                {q?.negated ? '反否决' : '否决'}
                <Seconds />
              </>
            ),
            run: () => submit({ action: 'react', stop: true }),
          }}
          hint={
            <span className="text-[13px] leading-relaxed text-balance max-[360px]:text-xs desk:text-[1em] desk:leading-tight">
              <PendingAction state={s} showStatus />
            </span>
          }
        />
      );
    case 'favor':
      return (
        <ActionBar
          left={clear}
          primary={{
            id: 'play',
            label: '交给' + s.p[q!.source].name,
            disabled: cards.length !== 1,
            run: () => play(),
          }}
          hint={
            cards.length
              ? '将交出「' + rules.name(cards[0].type) + '」'
              : phone
                ? '点牌后确认，或拖到对方头像交牌'
                : '点选手牌后确认，或直接上滑交牌'
          }
        />
      );
    case 'defuse':
      return (
        <ActionBar
          tone="mint"
          left={{ label: '牌底', run: () => open('placement', { value: s.deck.length }) }}
          primary={{ label: '选位置', run: () => open('placement') }}
          right={{ label: '牌顶', run: () => open('placement', { value: 0 }) }}
          hint="选择位置后再确认 · 仅你可见"
        />
      );
    case 'alter':
      return (
        <ActionBar
          primary={{ label: '重排牌顶', run: () => open('order') }}
          hint="由你决定接下来的摸牌顺序"
        />
      );
    case 'reclaim':
      return (
        <ActionBar
          tone="mint"
          primary={{ label: '选弃牌', run: () => open('reclaim') }}
          hint="从公开弃牌堆拿回一张，再继续你的回合"
        />
      );
  }
  if (!cards.length && !choice.five) {
    const five = fivePossible(table);
    return (
      <ActionBar
        primary={direct ? undefined : draw}
        guide={
          direct && (
            <span className="main-action flex w-auto! items-center justify-center gap-2 px-0! text-sm! text-cream/90 flat:text-xs!">
              <span className="h-px w-5 bg-linear-to-r from-transparent to-gold/70" />
              点牌堆或向下拖动摸牌
              <span className="h-px w-5 bg-linear-to-l from-transparent to-gold/70" />
            </span>
          )
        }
        tone="mint"
        left={
          five
            ? { label: '凑五种', run: () => patch({ choice: { ...none, five: true } }) }
            : undefined
        }
        hint={
          s.p[0].known.length ? (
            <button onClick={() => open('memory')}>
              牌顶已知 {s.p[0].known.length} 张 · 点此查看
            </button>
          ) : (
            <>
              <span className="pointer-fine:hidden">点牌选中 · 上滑直接出</span>
              <span className="hidden pointer-fine:inline">
                点击选牌，再点出牌 · 向上拖动直接出
              </span>
              <button onClick={suggest} className={hintButton}>
                帮我选牌
              </button>
            </>
          )
        }
      />
    );
  }
  const building = choice.five && kind !== 'five';
  const allowed = !building && canPlay(table, kind);
  const hint = building
    ? '凑齐 5 种不同的牌 · 已选 ' + cards.length + '/5'
    : allowed
      ? hintFor(kind!)
      : playRestriction(kind, cards[0].type);
  return (
    <ActionBar
      primary={{
        id: 'play',
        quiet: !!(direct && allowed && kind && rules.needsTarget(kind)),
        label:
          direct && allowed && kind && rules.needsTarget(kind)
            ? '点亮起的对手头像'
            : '出牌' + (cards.length > 1 ? ' ×' + cards.length : ''),
        run: () => play(),
        disabled: !allowed,
      }}
      left={clear}
      right={direct ? undefined : draw}
      hint={
        <>
          {hint}{' '}
          {last && (
            <button
              className={hintButton}
              aria-expanded={showingCard}
              aria-controls={showingCard ? 'tableDropdown' : undefined}
              onClick={() =>
                showingCard ? patch({ tool: undefined }) : inspect(last.type, 'selection')
              }
            >
              {showingCard ? '收起' : '说明'}
            </button>
          )}
        </>
      }
    />
  );
}
