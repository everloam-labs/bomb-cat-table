import { useState } from 'react';
import clsx from 'clsx';
import { notify, patch, useGame } from '../../app/store';
import { codeFromInvite, inviteCode, normalizeCode, preference } from '../../game/storage';
import {
  cancelConnection,
  createRoom,
  invite,
  join,
  leaveRoom,
  startRoom,
} from '../../services/rooms';
import { Button } from '../../ui/Button';
import { BrainSwitch } from '../../ui/BrainSwitch';
import { Roster } from '../../ui/Roster';
import { Seats } from '../../ui/Seats';
import { VoiceMenu } from '../../ui/VoiceMenu';

const field = 'min-h-11 min-w-0 rounded-xl border-2 border-[#50372b] bg-[#180f0c] px-3 text-base';
export function Friends() {
  const room = useGame((x) => x.room);
  const link = useGame((x) => x.link);
  const error = useGame((x) => x.joinError);
  const [nick, setNick] = useState(() => preference('nick', ''));
  const [code, setCode] = useState(inviteCode);
  const busy = link === 'connecting' || link === 'reconnecting';
  if (room) return <Lounge />;
  return (
    <form
      className="grid h-full content-between gap-2 text-left text-xs flat:gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) join(code, nick);
      }}
    >
      <div className="grid items-center gap-2 phone:short:grid-cols-[auto_1fr] flat:grid-cols-[auto_1fr]">
        <label htmlFor="nickInput">你的昵称</label>
        <input
          id="nickInput"
          className={field}
          autoComplete="nickname"
          placeholder="输入昵称（如 阿亮）"
          value={nick}
          maxLength={12}
          onChange={(e) => setNick(e.target.value)}
        />
      </div>
      <Button
        id="createRoomBtn"
        tone="gold"
        className="mb-1 phone:short:mb-0 flat:mb-0"
        onClick={() => void createRoom(nick)}
        disabled={busy}
      >
        <span>
          创建好友房 · 生成邀请链接<small className="inline-block">（可直接粘贴）</small>
        </span>
      </Button>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <input
          id="codeInput"
          className={clsx(field, 'max-[340px]:placeholder:text-sm')}
          autoComplete="off"
          autoCapitalize="characters"
          aria-label="房号"
          placeholder="4 位房号或邀请链接"
          value={code}
          onPaste={(e) => {
            const pasted = codeFromInvite(e.clipboardData.getData('text/plain'));
            if (pasted === undefined) return;
            e.preventDefault();
            if (error) patch({ joinError: undefined });
            if (pasted) setCode(pasted);
            else notify('邀请链接中没有有效房号');
          }}
          onChange={(e) => {
            if (error) patch({ joinError: undefined });
            setCode(codeFromInvite(e.target.value) ?? normalizeCode(e.target.value));
          }}
        />
        <Button id="joinRoomBtn" type="submit" tone="mint" disabled={busy}>
          加入房间
        </Button>
      </div>
      <p
        role="status"
        className={clsx(
          'py-1 text-center phone:short:py-0 flat:py-0',
          error ? 'text-gold' : 'text-cream/75',
        )}
      >
        {busy ? '正在连接牌桌…' : (error ?? '发链接给朋友免登录直接入座，空位可由电脑补齐。')}
      </p>
      {busy && (
        <Button size="compact" onClick={cancelConnection}>
          取消连接
        </Button>
      )}
    </form>
  );
}

function Lounge() {
  const room = useGame((x) => x.room)!;
  const send = useGame((x) => x.send);
  const { code, roster, maxSeats, fillBots, isHost } = room;
  return (
    <div className="grid gap-2 text-sm" id="onlineLounge">
      <div className="flex items-center justify-between gap-1 rounded-xl bg-ink p-2">
        <div className="flex flex-col">
          <small>房间号</small>
          <strong id="roomCodeText" className="text-xl tracking-widest text-gold">
            {code}
          </strong>
        </div>
        <Button size="compact" onClick={invite}>
          复制邀请链接
        </Button>
        <VoiceMenu />
      </div>
      <div id="roomAudio" className="empty:hidden" />
      <Roster variant="room" players={roster} />
      {isHost && (
        <>
          <Seats
            id="roomSeatsRow"
            value={maxSeats}
            min={roster.length}
            onSelect={(n) => send({ type: 'configure', maxSeats: n })}
          />
          <small className="text-center text-xs text-cream/80">
            已入座 {roster.length} 人 · {maxSeats < 8 ? '好友超出所选人数会自动扩座' : '最多 8 人'}
          </small>
          <div className="flex items-center justify-between gap-1 text-xs">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                className="size-4"
                checked={fillBots}
                onChange={(e) => send({ type: 'configure', fillBots: e.target.checked })}
              />
              空位由电脑自动补齐
            </label>
            <BrainSwitch id="roomAI" />
          </div>
        </>
      )}
      <div className="grid grid-cols-[2fr_3fr] gap-2">
        <Button onClick={leaveRoom}>离开房间</Button>
        <Button
          id="startRoomBtn"
          tone="gold"
          disabled={!isHost || (!fillBots && roster.length < 2)}
          onClick={startRoom}
        >
          {isHost ? '开始好友局' : '等待房主开局'}
        </Button>
      </div>
    </div>
  );
}
