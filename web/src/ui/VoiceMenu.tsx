import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import clsx from 'clsx';
import { Mic, MicOff, RefreshCw } from 'lucide-react';
import { Popup, PopupClose } from './Popup';
import { notify, read, useGame } from '../app/store';
import { call } from '../services/rooms';
import { Button, RoundButton } from './Button';

// Hold-to-talk prevents mobile speakerphone echo and AEC chopping.
// A quick tap (< 220ms) still opens the voice menu for mode/peer/exit controls.
const holdDelayMs = 220;
let holdToTalk = true;

export function VoiceMenu({ compact = false }: { compact?: boolean }) {
  const { joined, joining, muted, peers, silenced } = useGame((x) => x.call);
  const room = useGame((x) => x.room);
  const [ptt, setPtt] = useState(holdToTalk);
  const [talking, setTalking] = useState(false);
  const hold = useRef<{ timer: number; held: boolean; active: boolean }>({
    timer: 0,
    held: false,
    active: false,
  });

  useEffect(() => {
    const release = () => {
      if (!hold.current.active) return;
      window.clearTimeout(hold.current.timer);
      hold.current.active = false;
      setTalking(false);
      call.setMuted(true);
    };
    window.addEventListener('blur', release);
    return () => {
      release();
      window.removeEventListener('blur', release);
    };
  }, []);

  if (!room) return null;

  const liveTalk = joined && ptt && talking;
  const label = joining
    ? '连接中…'
    : !joined
      ? '加入语音'
      : ptt
        ? liveTalk
          ? '正在说话'
          : '按住说话'
        : muted
          ? '已静音'
          : '语音中';

  function startHold(event: PointerEvent<HTMLButtonElement>) {
    if (!joined || !ptt || event.button > 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    window.clearTimeout(hold.current.timer);
    hold.current.active = true;
    hold.current.held = false;
    setTalking(true);
    call.setMuted(false);
    hold.current.timer = window.setTimeout(() => {
      if (hold.current.active) hold.current.held = true;
    }, holdDelayMs);
  }

  function endHold() {
    if (!hold.current.active) return;
    window.clearTimeout(hold.current.timer);
    hold.current.active = false;
    setTalking(false);
    call.setMuted(true);
  }

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (!joined) {
      void call.join({ startMuted: ptt }).then(() => {
        if (ptt && read().call.joined) notify('语音已连上 · 长按麦克风说话，轻点开菜单');
      });
      return;
    }
    if (ptt && hold.current.held) {
      hold.current.held = false;
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function switchMode() {
    const next = !ptt;
    holdToTalk = next;
    setPtt(next);
    setTalking(false);
    call.setMuted(next);
    notify(next ? '已切为按住说话' : '已切为自由开麦');
  }

  const icon = !ptt && muted ? <MicOff size={17} /> : <Mic size={17} />;
  const props = {
    onClick: handleClick,
    onPointerDown: startHold,
    onPointerUp: endHold,
    onPointerCancel: endHold,
    onLostPointerCapture: endHold,
    onContextMenu: (e: MouseEvent) => {
      if (joined && ptt) e.preventDefault();
    },
    disabled: joining,
    'aria-label': label,
    'data-voice-mode': joined ? (ptt ? 'ptt' : 'open') : undefined,
    'data-talking': liveTalk ? '' : undefined,
    id: compact ? 'micBtn' : 'roomMic',
  };
  const activeStyle = liveTalk
    ? 'border-mint! bg-emerald-950/90! text-mint! scale-110 shadow-[0_0_16px_#7eeab4cc]'
    : joined && ptt
      ? 'border-mint/55! text-mint'
      : 'text-gold';

  const trigger = compact ? (
    <RoundButton
      {...props}
      compact
      className={clsx('select-none touch-none transition-transform', activeStyle)}
    >
      {icon}
    </RoundButton>
  ) : (
    <Button
      {...props}
      size="compact"
      className={clsx(
        'select-none touch-none',
        liveTalk && 'border-mint! bg-emerald-950/90! text-mint!',
      )}
    >
      {icon}
      {label}
    </Button>
  );

  if (!joined) return trigger;
  return (
    <Popup
      id="voice"
      trigger={trigger}
      label="房间语音"
      className="modal-trim min-w-48 gap-2 p-3 text-sm"
    >
      <PopupClose asChild>
        <Button size="compact" onClick={switchMode}>
          {ptt ? '切为自由开麦' : '切为按住说话'}
        </Button>
      </PopupClose>
      {!ptt && (
        <Button size="compact" onClick={call.toggleMute}>
          {muted ? '打开麦克风' : '关闭麦克风'}
        </Button>
      )}
      <PopupClose asChild>
        <Button size="compact" onClick={call.reconnect}>
          <RefreshCw size={14} aria-hidden />
          重连语音
        </Button>
      </PopupClose>
      {peers
        .filter((p) => p.seat !== room.mySeat)
        .map(({ seat }) => (
          <button
            type="button"
            key={seat}
            onClick={() => call.setPeerMuted(seat, !silenced.has(seat))}
          >
            {silenced.has(seat) ? '取消静音' : '静音'} · {room.roster[seat]?.name}
          </button>
        ))}
      <Button size="compact" onClick={call.leave}>
        退出语音
      </Button>
    </Popup>
  );
}
