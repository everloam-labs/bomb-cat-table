import { useLayoutMode } from '../../app/desktop';
import { useState } from 'react';
import { trading } from '../../game/transfers';
import { selected } from '../../game/selection';
import { rules } from '../../game/core';
import { PlayerName } from '../../ui/PlayerName';
import { PreviewTarget, publicTarget, type DragTarget } from './Targeting';
import clsx from 'clsx';
import { Eye, Layers } from 'lucide-react';
import { useGame, useTable, back, open, none } from '../../app/store';
import { Results } from './Results';
import { Board } from './Board';
import { usePlacementExit } from './BombPlacement';
import { TableNav } from './TableNav';
import { PairStatus } from './PairChoice';
import { PlayLog } from './PlayLog';
import { Opponents } from './Opponents';
import { Commands } from './Commands';
import { Self } from './Social';
import { Hand } from './Hand';
import { Flights } from './Flights';
import { RevealControls } from './PublicHands';
import { EmoteLayoutProvider } from './EmoteLayoutProvider';
import type { TableAction } from '../../app/store';

function Status() {
  const table = useTable(),
    { s } = table;
  const deal = useGame((x) => x.dealing);
  const choice = useGame((x) => (x.choice.targeting ? x.choice : none));
  if (deal) return null;
  if (choice.targeting) {
    const kind = rules.classify(selected(table, choice.ids));
    const who = choice.aim === undefined ? undefined : s.p[choice.aim];
    if (!kind || !who) return '点头像选择对手';
    return <PlayerName name={who.name} before={rules.name(kind) + ' · '} />;
  }
  if (s.phase === 'end') return <PlayerName name={s.p[s.winner!].name} after=" 获胜" />;
  if (s.phase === 'reaction') {
    if (!table.humanAction()) return '等待回应…';
    return s.pending?.negated ? '要反否决吗？' : '要否决吗？';
  }
  if (s.phase === 'steal') return <PairStatus />;
  if (s.phase === 'favor') return <PlayerName name={s.p[s.pending!.target!].name} after=" 选牌" />;
  if (s.actor !== 0) return <PlayerName name={s.p[s.actor].name} after=" 的回合" />;
  if (s.phase === 'defuse') return '藏好炸弹';
  if (s.phase === 'reclaim') return '回收弃牌';
  if (s.phase === 'alter') return '改写未来';
  if (s.due > 1) return '还要打 ' + s.due + ' 个回合';
  return s.serial === 1 ? '你先手' : '轮到你';
}
function NextTurn() {
  const table = useTable();
  const { s } = table;
  const hidden = useGame((x) => x.dealing || x.choice.targeting);
  if (hidden || s.phase === 'end' || s.phase === 'steal') return null;
  const next = s.due > 1 ? s.actor : table.next(s.actor);
  const direction = s.dir === 1 ? '顺时针' : '逆时针';
  return (
    <span
      data-turn-order=""
      className="flex max-w-[min(100%,36vw)] truncate text-[11px] leading-tight text-cream/90 phone:text-[clamp(11px,3.1vw,14px)] desk:text-sm flat:text-[10px]"
    >
      <PlayerName
        name={s.p[next].name}
        before={
          <>
            <span aria-label={direction} title={direction}>
              {s.dir === 1 ? '↻' : '↺'}
            </span>
            {s.due > 1 ? ' 连打 ' + s.due + ' · ' : ' '}下一位{' '}
          </>
        }
      />
    </span>
  );
}
export function Table({ action }: { action?: TableAction | 'finish' }) {
  return (
    <section id="arena" className="table-scene relative grid h-dvh overflow-hidden select-none">
      <TableNav />
      {action === 'finish' ? <Results /> : <Play action={action} />}
    </section>
  );
}

function Play({ action }: { action?: TableAction }) {
  const { s } = useTable();
  const desk = useLayoutMode() === 'desk';
  const placement = usePlacementExit(action);
  const [drag, setDrag] = useState<DragTarget>();
  const effect = publicTarget(s);
  const aim = useGame((x) => x.choice.aim);
  const busy = useGame((x) => trading(x.transfer) || x.dealing || x.choice.targeting || x.waiting);
  const canSpread =
    !busy &&
    s.phase !== 'steal' &&
    s.p[0].h.length > (desk ? 4 : 0) &&
    (!action || action === 'memory');
  function spreadHand() {
    if (action === 'memory') back();
    open('hand');
  }
  const title =
    action &&
    {
      reveal: s.p[0].publicHand ? '我的明牌' : '要公开手牌吗？',
      shown: '查看明牌',
      memory: '已知牌顶',
      order: (
        <>
          <span className="hidden desk:inline">改写未来</span>
          <span className="desk:hidden">重排牌顶</span>
        </>
      ),
      placement: (
        <>
          <span className="hidden desk:min-[1080px]:inline">泻火成功 · </span>藏回炸弹
        </>
      ),
      reclaim: '回收弃牌',
      wanted: (
        <PlayerName name={aim === undefined ? '对手' : s.p[aim].name} before="向" after="索取" />
      ),
      hand: '我的手牌 · ' + s.p[0].h.length + ' 张',
      reaction: '',
      out: '你被炸出局了',
    }[action];
  return (
    <EmoteLayoutProvider>
      <RevealControls busy={!!action} />
      <Opponents drag={drag} effect={effect} />
      <Board action={action} placement={placement} />
      <PlayLog />
      <section
        className="player-controls relative z-10 mx-auto flex w-full max-w-[800px] flex-col px-2 phone:px-[max(12px,4.2vw)] desk:w-[calc(100%_-_2_*_var(--log-space))]"
        aria-label="我的操作区"
      >
        <div
          className={clsx(
            'player-bar mb-1.5 grid grid-cols-[minmax(max-content,1fr)_minmax(0,auto)_minmax(max-content,1fr)] items-center gap-1.5',
            action === 'placement' && 'flat:grid-cols-[auto_1fr] flat:[&_#spread]:hidden',
          )}
        >
          <Self
            target={effect?.seat === 0 ? effect.cue : undefined}
            expanded={action === 'hand'}
            spread={
              desk ? undefined : action === 'hand' ? back : canSpread ? spreadHand : undefined
            }
          />
          <div className="grid min-w-0 grid-cols-1 justify-items-center text-center leading-tight">
            <span
              role="status"
              className="max-w-full truncate text-center text-gold phone:font-black phone:[text-shadow:0_2px_2px_#150a04] flat:text-xs"
              id="current"
            >
              {title ? (
                <span className="decision-label flex items-center justify-center gap-2">
                  <span className="max-w-[38vw] truncate">{title}</span>
                  {action && ['hand', 'memory', 'order', 'placement'].includes(action) && (
                    <span className="flex items-center gap-1 text-sm text-cream max-md:text-xs flat:hidden">
                      <Eye size={17} aria-hidden />
                      {action === 'hand' && s.p[0].publicHand ? '全桌可见' : '仅你可见'}
                      {action === 'placement' && s.deck.length > 0 && (
                        <span className="desk:hidden">· 横滑数字微调</span>
                      )}
                    </span>
                  )}
                </span>
              ) : (
                <Status />
              )}
            </span>
            {!action && <NextTurn />}
          </div>
          {desk ? (
            <button
              id="spread"
              aria-label="展开手牌"
              className="flex w-max items-center justify-self-end gap-1 rounded-full bg-black/30 px-2 py-1 text-xs text-cream phone:min-h-8 phone:border phone:border-gold/30 phone:text-gold disabled:invisible desk:gap-2 desk:px-4 desk:py-1.5 desk:text-base"
              disabled={!canSpread}
              onClick={spreadHand}
            >
              <Layers size={14} />
              展开
            </button>
          ) : (
            <span />
          )}
        </div>
        <Commands action={action} />
      </section>
      <PreviewTarget.Provider value={setDrag}>
        <Hand action={action} />
      </PreviewTarget.Provider>
      <Flights returningBomb={!!placement?.confirmed} />
    </EmoteLayoutProvider>
  );
}
