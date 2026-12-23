import { useState } from 'react';
import { House, Link, LogOut, Users } from 'lucide-react';
import { useGame, useTable, patch, read } from '../../app/store';
import { ConfirmActions } from './PanelActions';
import { startSolo, home } from '../../game/round';
import { remember, speeds } from '../../game/storage';
import { BrainSwitch } from '../../ui/BrainSwitch';
import { useAudio, toggleTrack, setVolume, type TrackId } from '../../services/audio';
import { invite, leaveRoom } from '../../services/rooms';
import { Button } from '../../ui/Button';
import { Avatar } from '../../ui/Artwork';
import { PlayerName } from '../../ui/PlayerName';
import { OrientationControl } from '../../ui/OrientationControl';
import { Seats } from '../../ui/Seats';
import { Roster, DealSummary } from '../../ui/Roster';
import { useLayoutMode } from '../../app/desktop';
import { InstallGuide, PwaSettingsRow } from './InstallGuide';

export function ComputerSettings() {
  const speed = useGame((x) => x.speed);
  return (
    <div className="grid gap-3">
      <fieldset className="grid gap-3">
        <legend className="mb-1.5 text-gold flat:sr-only">电脑速度</legend>
        <div className="grid grid-cols-4 gap-1.5">
          {speeds.map((rate) => (
            <Button
              key={rate}
              tone={speed === rate ? 'gold' : 'wood'}
              aria-pressed={speed === rate}
              className="flex-col gap-0! rounded-xl! leading-none flat:min-h-9!"
              onClick={() => {
                remember('speedChoiceR11', rate);
                patch({ speed: rate, fast: false });
              }}
            >
              {rate}×
              {rate === 0.5 && <small className="mt-0.5 text-[10px] desk:text-[14px]">慢速</small>}
            </Button>
          ))}
        </div>
        <p className="text-xs text-[#bfd4ca]">0.5× 放慢电脑操作，你照常出牌。</p>
      </fieldset>
      <BrainSwitch id="tableAI" table />
    </div>
  );
}
function VolumeRow({ track, title }: { track: TrackId; title: string }) {
  const { enabled, volume } = useAudio((x) => x[track]);
  const pct = Math.round(volume * 100);
  return (
    <div className="flex min-h-11 items-center gap-2 text-sm desk:min-h-12 flat:min-h-9">
      <label htmlFor={track}>{title}</label>
      <button
        className="min-h-8 min-w-9 rounded-full bg-black/30 text-xs text-cream aria-pressed:bg-gold aria-pressed:text-ink"
        aria-label={title + '开关'}
        aria-pressed={enabled}
        onClick={() => toggleTrack(track)}
      >
        {enabled ? '开' : '关'}
      </button>
      <input
        className="h-8 min-w-0 flex-1 cursor-pointer"
        id={track}
        type="range"
        min={0}
        max={100}
        value={pct}
        onChange={(e) => setVolume(track, Number(e.target.value) / 100)}
      />
      <output className="w-10 text-right text-xs tabular-nums text-gold desk:w-12">{pct}%</output>
    </div>
  );
}

export function AudioSettings() {
  return (
    <div className="divide-y divide-gold/15">
      <VolumeRow track="sound" title="牌桌音效" />
      <VolumeRow track="voice" title="角色语音" />
      <VolumeRow track="bgm" title="背景音乐" />
    </div>
  );
}

function NewRound({ cancel }: { cancel: () => void }) {
  const [n, set] = useState(useGame((x) => x.seats));
  return (
    <div className="grid gap-3 text-center">
      <Roster variant="preview" count={n} />
      <Seats value={n} onSelect={set} />
      <p className="text-xs">
        <DealSummary count={n} detailed />
      </p>
      <p className="text-gold">新开一局会结束当前这一局。</p>
      <ConfirmActions onCancel={cancel} onConfirm={() => startSolo(n)}>
        开始 {n} 人局
      </ConfirmActions>
    </div>
  );
}

export function GameSettings() {
  const { s } = useTable();
  const room = useGame((x) => x.room);
  const desk = useLayoutMode() === 'desk';
  const tool = useGame((x) => x.tool);
  const installing = tool?.kind === 'game' && tool.guide;
  const [step, setStep] = useState<'seats' | 'leave'>();
  function guide(open?: true) {
    if (read().tool === tool) patch({ tool: { kind: 'game', guide: open } });
  }
  const cancel = () => setStep(undefined);
  if (installing && !desk) return <InstallGuide inline onClose={() => guide()} />;
  if (step === 'seats') return <NewRound cancel={cancel} />;
  if (step === 'leave')
    return (
      <div className="grid gap-3">
        <p>
          {room
            ? '离开后，你的席位会交由电脑托管。'
            : '离开后将结束当前牌局，同时清除这局的续局记录。'}
        </p>
        <ConfirmActions onCancel={cancel} onConfirm={() => (room ? leaveRoom() : home())}>
          确认离开
        </ConfirmActions>
      </div>
    );
  return (
    <div className="grid gap-3 compact:gap-1 flat:grid-cols-[auto_minmax(0,1fr)] flat:gap-1 flat:[&>#tableAI]:col-span-full">
      <OrientationControl className="flat:contents flat:[&>p]:col-span-full flat:[&>p]:row-start-2">
        <p className="text-gold max-sm:pointer-coarse:text-xs flat:pointer-coarse:text-xs">
          {room ? '房号 ' + room.code : '单机牌桌 · 你和 ' + (s.n - 1) + ' 位电脑玩家'}
        </p>
      </OrientationControl>
      {room?.isHost && <BrainSwitch id="tableAI" table />}
      <div className="grid grid-cols-2 gap-2 compact:[&>button]:min-h-9 flat:col-start-2 flat:row-start-1 flat:gap-1 [&_svg]:size-4 flat:max-[700px]:[&_svg]:hidden [&>button]:px-1 flat:[&>button]:min-h-9 flat:[&>button]:px-0 flat:[&>button]:text-xs">
        {room ? (
          <Button onClick={invite}>
            <Link />
            复制邀请链接
          </Button>
        ) : (
          <Button onClick={() => setStep('seats')}>
            <Users />
            换人数
          </Button>
        )}
        <Button onClick={() => setStep('leave')}>
          {room ? (
            <>
              <LogOut />
              离开房间
            </>
          ) : (
            <>
              <House />
              返回主页
            </>
          )}
        </Button>
      </div>
      <PwaSettingsRow guide={() => guide(true)} />
      {installing && <InstallGuide onClose={() => guide()} />}
    </div>
  );
}

export function Takeover() {
  const room = useGame((x) => x.room);
  const send = useGame((x) => x.send);
  return (
    <div className="grid gap-2">
      {room?.state?.p.map(
        (p, i) =>
          p.kind !== 'bot' && (
            <Button
              key={i}
              className="flat:min-h-9! flat:px-2! flat:text-sm!"
              aria-pressed={p.takeover}
              disabled={p.left || (!room.isHost && i !== 0)}
              onClick={() => send({ type: 'toggleTakeover', seat: i })}
            >
              <Avatar index={p.avatar ?? i} className="size-7" />
              <PlayerName name={p.name} />
              <small className="shrink-0 text-xs text-gold">
                · {p.left ? '已离场' : p.connected ? '在线' : '离线'}
              </small>
              <span className="ml-auto shrink-0">
                {p.left ? '电脑接手' : p.takeover ? '取消托管' : '开启托管'}
              </span>
            </Button>
          ),
      )}
    </div>
  );
}
