import { useState } from 'react';
import { History, BookOpen, Layers, PawPrint } from 'lucide-react';
import { useGame, patch, dismiss, back, open } from '../../app/store';
import { ConfirmActions } from './PanelActions';
import { startSolo, home } from '../../game/round';
import { remember, speeds } from '../../game/storage';
import { toggleBrain } from '../../services/bots';
import { useAudio, toggleTrack, setVolume, type TrackId } from '../../services/audio';
import { invite, leaveRoom } from '../../services/rooms';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { Seats } from '../../ui/Seats';
import { Roster, DealSummary } from '../../ui/Roster';

function Pace() {
  const speed = useGame((x) => x.speed);
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 text-gold">电脑速度</legend>
      <div className="grid grid-cols-4 gap-1.5">
        {speeds.map((rate) => (
          <Button
            key={rate}
            tone={speed === rate ? 'gold' : 'wood'}
            aria-pressed={speed === rate}
            className="flex-col gap-0! rounded-xl! leading-none"
            onClick={() => {
              remember('speedChoiceR11', rate);
              patch({ speed: rate });
            }}
          >
            {rate}×
            {rate === 0.5 && <small className="mt-0.5 text-[10px] desk:text-[14px]">慢速</small>}
          </Button>
        ))}
      </div>
      <p className="text-xs text-[#bfd4ca]">0.5× 放慢电脑操作，你照常出牌。</p>
    </fieldset>
  );
}
function VolumeRow({ track, title }: { track: TrackId; title: string }) {
  const { enabled, volume } = useAudio((x) => x[track]);
  const pct = Math.round(volume * 100);
  return (
    <div className="flex min-h-[50px] items-center gap-2.5 text-sm">
      <label htmlFor={track}>{title}</label>
      <button
        className="rounded-full bg-gold px-2.5 py-1 text-[11px] text-ink desk:min-w-10 desk:text-[14px] aria-pressed:bg-gold aria-pressed:text-ink"
        aria-label={title + '开关'}
        aria-pressed={enabled}
        onClick={() => toggleTrack(track)}
      >
        {enabled ? '开' : '关'}
      </button>
      <input
        className="min-w-0 flex-1"
        id={track}
        type="range"
        min={0}
        max={100}
        value={pct}
        onChange={(e) => setVolume(track, Number(e.target.value) / 100)}
      />
      <output className="w-10 text-right text-xs">{pct}%</output>
    </div>
  );
}

export function Settings() {
  const room = useGame((x) => x.room);
  const n = useGame((x) => x.table?.s.n ?? 0);
  const ai = useGame((x) => x.ai && x.available);
  const available = useGame((x) => x.available);
  return (
    <Sheet
      title="牌桌菜单"
      onClose={back}
      footer={
        <>
          <Button onClick={() => open('leave')}>{room ? '离开房间' : '返回主页'}</Button>
          <Button onClick={() => open(room ? 'takeover' : 'seats')}>
            {room ? '托管' : '换人数'}
          </Button>
          <Button tone="mint" onClick={dismiss}>
            继续牌局
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-2 [&>button]:min-h-14 desk:[&>button]:min-h-12 [&_svg]:size-4 [&_svg]:text-[#91c5b9]">
          <Button onClick={() => open('codex')}>
            <Layers />
            卡牌图鉴
          </Button>
          <Button onClick={() => open('rules')}>
            <BookOpen />
            玩法规则
          </Button>
          <Button onClick={() => open('history')}>
            <History />
            查看牌谱
          </Button>
          {room && <Button onClick={invite}>复制邀请链接</Button>}
          {(!room || room.isHost) && (
            <Button
              className={room ? 'col-span-2' : 'col-span-2 desk:col-span-1'}
              disabled={!available}
              onClick={toggleBrain}
            >
              <PawPrint />
              AI 对话{ai ? '已开启' : '已关闭'}
            </Button>
          )}
        </div>
        {!room && <Pace />}
        <div className="divide-y divide-gold/15">
          <VolumeRow track="sound" title="牌桌音效" />
          <VolumeRow track="voice" title="角色语音" />
          <VolumeRow track="bgm" title="背景音乐" />
        </div>
        <details className="py-2 text-xs">
          <summary className="cursor-pointer text-gold">添加到手机主屏幕</summary>
          <p className="mt-2">在浏览器的分享或更多菜单中，选择「添加到主屏幕」即可。</p>
        </details>
        <p className="my-2 text-center text-xs text-[#becdcf]">
          {room
            ? '房号 ' + room.code + ' · 好友局打开菜单时照常进行。'
            : '单机牌桌 · 你和 ' + (n - 1) + ' 位电脑玩家。打开菜单时暂停。'}
        </p>
      </div>
    </Sheet>
  );
}
export function NewRound() {
  const [n, set] = useState(useGame((x) => x.seats));
  return (
    <Sheet
      title="选择人数"
      onClose={back}
      footer={<ConfirmActions onConfirm={() => startSolo(n)}>开始 {n} 人局</ConfirmActions>}
    >
      <div className="grid gap-4 text-center">
        <Roster variant="preview" count={n} />
        <Seats value={n} onSelect={set} />
        <p>
          <DealSummary count={n} detailed />
        </p>
        <p className="text-gold">新开一局会结束当前这一局。</p>
      </div>
    </Sheet>
  );
}
export function Leave() {
  const online = useGame((x) => !!x.room);
  return (
    <Sheet
      title={online ? '离开房间' : '返回主页'}
      onClose={back}
      footer={
        <ConfirmActions onConfirm={() => (online ? leaveRoom() : home())}>确认离开</ConfirmActions>
      }
    >
      <p>
        {online
          ? '离开后，你的席位会交由电脑托管。'
          : '离开后将结束当前牌局，同时清除这局的续局记录。'}
      </p>
    </Sheet>
  );
}
export function Takeover() {
  const room = useGame((x) => x.room)!;
  const send = useGame((x) => x.send);
  return (
    <Sheet title="电脑托管" onClose={back}>
      <div className="grid gap-2">
        {room.state?.p.map(
          (p, i) =>
            p.kind !== 'bot' && (
              <Button
                key={i}
                disabled={!room.isHost && i !== 0}
                onClick={() => send({ type: 'toggleTakeover', seat: i })}
              >
                {p.name} · {p.takeover ? '取消托管' : '开启托管'}
              </Button>
            ),
        )}
      </div>
    </Sheet>
  );
}
