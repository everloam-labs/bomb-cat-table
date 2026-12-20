import { Layers } from 'lucide-react';
import { useGame, useTable, open } from '../../app/store';
import { Board } from './Board';
import { TableNav } from './TableNav';
import { PlayLog } from './PlayLog';
import { Opponents } from './Opponents';
import { Commands } from './Commands';
import { Self } from './Social';
import { Hand } from './Hand';
import { Flights } from './Flights';
import { EmoteLayoutProvider } from './EmoteLayoutProvider';

function Status() {
  const table = useTable(),
    { s } = table;
  const deal = useGame((x) => x.dealing);
  const targeting = useGame((x) => x.choice.targeting);
  if (deal) return '发牌中';
  if (targeting) return '选择目标';
  if (s.phase === 'end') return s.p[s.winner!].name + ' 获胜';
  if (s.phase === 'reaction') {
    if (!table.humanAction()) return '等待回应…';
    return s.pending?.negated ? '要反否决吗？' : '要否决吗？';
  }
  if (s.phase === 'favor') return s.p[s.pending!.target!].name + ' 选牌';
  if (s.actor !== 0) return s.p[s.actor].name + ' 的回合';
  if (s.phase === 'defuse') return '藏好炸弹';
  if (s.phase === 'reclaim') return '回收弃牌';
  if (s.phase === 'alter') return '改写未来';
  if (s.due > 1) return '还要打 ' + s.due + ' 个回合';
  return s.serial === 1 ? '你先手' : '轮到你';
}
export function Table() {
  const { s } = useTable();
  return (
    <section id="arena" className="table-scene relative grid h-dvh overflow-hidden select-none">
      <EmoteLayoutProvider>
        <TableNav />
        <Opponents />
        <Board />
        <PlayLog />
        <section
          className="player-controls relative z-10 mx-auto flex w-full max-w-[800px] flex-col px-2 desk:w-[calc(100%_-_2_*_var(--log-space))]"
          aria-label="我的操作区"
        >
          <div className="player-bar mb-1.5 grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
            <Self />
            <span role="status" className="truncate text-center text-gold" id="current">
              <Status />
            </span>
            <button
              id="spread"
              aria-label="展开手牌"
              className="flex w-max items-center justify-self-end gap-1 rounded-full bg-black/30 px-2 py-1 text-xs text-cream disabled:invisible desk:gap-2 desk:px-4 desk:py-1.5 desk:text-base"
              disabled={s.p[0].h.length <= 4}
              onClick={() => open('hand')}
            >
              <Layers size={14} />
              展开
            </button>
          </div>
          <Commands />
        </section>
        <Hand />
        <Flights />
      </EmoteLayoutProvider>
    </section>
  );
}
