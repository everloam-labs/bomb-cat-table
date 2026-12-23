import { Popup } from './Popup';
import { Mic, MicOff } from 'lucide-react';
import { useGame } from '../app/store';
import { call } from '../services/rooms';
import { Button, RoundButton } from './Button';

export function VoiceMenu({ compact = false }: { compact?: boolean }) {
  const { joined, joining, muted, peers, silenced } = useGame((x) => x.call);
  const room = useGame((x) => x.room);
  if (!room) return null;
  const label = joining ? '连接中…' : joined ? (muted ? '已静音' : '语音中') : '加入语音';
  const props = {
    onClick: joined ? undefined : () => void call.join(),
    disabled: joining,
    'aria-label': label,
    id: compact ? 'micBtn' : 'roomMic',
  };
  const icon = muted ? <MicOff size={17} /> : <Mic size={17} />;
  const trigger = compact ? (
    <RoundButton {...props} compact className="text-gold">
      {icon}
    </RoundButton>
  ) : (
    <Button {...props} size="compact">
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
      className="modal-trim min-w-44 gap-2 p-3 text-sm"
    >
      <Button size="compact" onClick={call.toggleMute}>
        {muted ? '打开麦克风' : '关闭麦克风'}
      </Button>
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
