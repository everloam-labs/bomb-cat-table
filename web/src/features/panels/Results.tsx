import { ReturnButton } from './PanelActions';
import { useEffect, useState } from 'react';
import { useTable, useGame, back, open, dismiss } from '../../app/store';
import { home, startSolo } from '../../game/round';
import type { State, Trace } from '../../game/types';
import { loadTrace } from '../../services/bots';
import { leaveRoom, startRoom } from '../../services/rooms';
import { Sheet } from '../../ui/Sheet';
import { Avatar } from '../../ui/Artwork';
import { Button } from '../../ui/Button';
import { CardView } from '../../ui/CardView';

function Stamps({ s }: { s: State }) {
  const stamps = { save: '泻火', counter: '反制', combo: '巧取', last: '守擂' };
  return (
    <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5 text-xs">
      今夜集章 {s.stamps.length}/{Object.keys(stamps).length}
      {Object.entries(stamps).map(([key, label]) => (
        <span
          key={key}
          className={
            'rounded-full border px-2 py-1 ' +
            (s.stamps.includes(key) ? 'border-gold text-gold' : 'border-white/20 opacity-40')
          }
        >
          {label}
        </span>
      ))}
    </div>
  );
}

export function HistoryPanel() {
  const table = useTable(),
    { s } = table;
  return (
    <Sheet title={'第 ' + s.turn + ' 回合 · ' + table.alive() + ' 人在场'} onClose={back}>
      <Stamps s={s} />
      <ol className="divide-y divide-cream/10">
        {s.log.map((e) => (
          <li key={e.num} className="flex items-center gap-2 py-2 text-sm">
            {e.faces.length ? (
              <button
                className="w-9 shrink-0"
                onClick={() => open('detail', { card: e.faces.at(-1) })}
              >
                <CardView type={e.faces.at(-1)!} />
              </button>
            ) : (
              <Avatar index={s.p[e.who]?.avatar ?? e.who} className="size-9" />
            )}
            <span className={['out', 'defuse', 'nope'].includes(e.mode) ? 'text-gold' : ''}>
              {e.text}
            </span>
            <small className="ml-auto text-cream/65">#{e.turn}</small>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}

function Awards({ s }: { s: State }) {
  function best(key: 'defusedCount' | 'nopeCount') {
    const max = Math.max(...s.p.map((p) => p[key] ?? 0));
    return max
      ? s.p
          .filter((p) => p[key] === max)
          .map((p) => p.name)
          .join('、')
      : '';
  }
  const saver = best('defusedCount'),
    blocker = best('nopeCount');
  return (
    <div className="grid gap-1 text-center text-sm text-gold">
      {saver && <p>拆弹专家 · {saver}</p>}
      {s.dead.length > 0 && <p>头号冤种 · {s.p[s.dead[0]].name}</p>}
      {blocker && <p>杠精之王 · {blocker}</p>}
    </div>
  );
}

export function Results() {
  const { s } = useTable();
  const room = useGame((x) => x.room);
  const send = useGame((x) => x.send);
  const winner = s.winner ?? 0;
  const onlineReturn = () => (room?.isHost ? send({ type: 'backToLobby' }) : leaveRoom());
  return (
    <Sheet
      title={winner === 0 ? '你赢了！' : s.p[winner].name + ' 获胜'}
      onClose={back}
      footer={
        <>
          <Button onClick={() => (room ? onlineReturn() : home())}>
            {room ? (room.isHost ? '返回等待厅' : '离开房间') : '返回主页'}
          </Button>
          <Button
            tone="gold"
            disabled={!!room && !room.isHost}
            onClick={() => (room ? startRoom() : startSolo(s.n))}
          >
            {room && !room.isHost ? '等待房主' : '再来一局'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <Avatar index={s.p[winner].avatar ?? winner} active className="mx-auto size-20" />
        <Awards s={s} />
        <Stamps s={s} />
        <ol>
          {[winner, ...s.dead.slice().reverse()].map((seat, i) => (
            <li key={seat} className="flex items-center gap-2 border-t border-white/10 py-1.5">
              <span className="w-6 text-gold">#{i + 1}</span>
              <Avatar index={s.p[seat].avatar ?? seat} className="size-7" />
              {s.p[seat].name}
              <small className="ml-auto">
                泻火 {s.p[seat].defusedCount ?? 0} · 否决 {s.p[seat].nopeCount ?? 0}
              </small>
            </li>
          ))}
        </ol>
        <div className="flex justify-center gap-2">
          <Button onClick={() => open('history')}>查看牌谱</Button>
          <Button onClick={() => open('trace')}>AI 复盘</Button>
        </div>
      </div>
    </Sheet>
  );
}
export function TracePanel() {
  const [rows, set] = useState<Trace[]>();
  useEffect(() => {
    const ctrl = new AbortController();
    void loadTrace(ctrl.signal).then((rows) => {
      if (!ctrl.signal.aborted) set(rows);
    });
    return () => ctrl.abort();
  }, []);
  return (
    <Sheet
      title="AI 复盘"
      onClose={back}
      footer={<ReturnButton tone="wood">返回结算</ReturnButton>}
    >
      {!rows ? (
        '正在读取…'
      ) : !rows.length ? (
        '本局没有可用的 AI 复盘。'
      ) : (
        <ol className="grid gap-3">
          {rows.map((line, i) => (
            <li key={i}>
              <h3 className="text-gold">
                {i + 1} · {line.seatName} · {line.personaTitle}
              </h3>
              <p>{line.decision}</p>
              {line.quip && <p>“{line.quip}”</p>}
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}
export function Out() {
  return (
    <Sheet
      title="你出局了"
      onClose={back}
      footer={
        <Button tone="mint" onClick={dismiss}>
          继续观战
        </Button>
      }
    >
      <p>没有泻火可以化解炸弹。可以继续查看其他玩家的行动和最终排名。</p>
    </Sheet>
  );
}
