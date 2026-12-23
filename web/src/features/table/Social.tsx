import { memo } from 'react';
import { Popup, PopupClose } from '../../ui/Popup';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { useEmotePlacement } from './EmoteLayoutProvider';
import { fitsEmoteCaption } from './emoteLayout';
import { EmoteFace } from './EmoteFace';
import { MusicToggle } from './MusicToggle';
import { useGame, useTable } from '../../app/store';
import { activeSeat, defusedCount } from '../../game/presentation';
import { brain } from '../../game/core';
import { canEmote, emote } from '../../services/bots';
import { Artwork, Avatar } from '../../ui/Artwork';
import { SpeechBubble } from '../../ui/SpeechBubble';
import { VoiceMenu } from '../../ui/VoiceMenu';
import { BombMark } from './BombMark';
import { TargetBadge, type TargetCue } from './Targeting';

function EmoteIcon({
  id,
  format = 'picker',
}: {
  id: string;
  format?: 'picker' | 'captioned' | 'icon';
}) {
  return (
    <Artwork
      name={'emote-' + id}
      alt={format === 'picker' ? '' : brain.faces[id]}
      className={clsx(
        format === 'picker' && 'size-12 phone:size-[clamp(44px,6.5dvh,60px)] desk:size-14',
        format === 'captioned' && 'size-[31cqw] max-h-[88%] object-contain',
        format === 'icon' && 'size-[89cqw] max-h-[89%] object-contain',
      )}
    />
  );
}

function useSticker(seat: number) {
  return useGame((s) => {
    const id = s.stickers[seat];
    return id && Object.hasOwn(brain.faces, id) ? id : undefined;
  });
}

function Punchline({ text }: { text: string }) {
  return (
    <span
      aria-hidden
      className="relative isolate shrink-0 -rotate-4 -skew-x-6 text-[max(14px,10.5cqw)] leading-none font-black whitespace-nowrap text-[#392017] [-webkit-text-stroke:.04em]"
    >
      <svg
        viewBox="0 0 100 16"
        preserveAspectRatio="none"
        className="absolute -inset-x-[6%] -bottom-[.32em] -z-10 h-[.68em] w-[112%]"
      >
        <path d="M0 7Q36 -1 100 2L94 8Q54 6 4 14L8 10Z" fill="#ffca52" />
        <path d="M19 15Q56 6 94 10Q56 11 19 15Z" fill="#e57737" />
      </svg>
      {text}
    </span>
  );
}

function EmoteBubble({ seat, id }: { seat: number; id: string }) {
  const box = useEmotePlacement(seat);
  if (!box) return null;
  const captioned = fitsEmoteCaption(box.width, box.height);
  return (
    <SpeechBubble placement={box}>
      <span
        className={clsx(
          'absolute inset-x-0 flex h-[81%] items-center justify-center',
          box.above ? 'top-0' : 'bottom-0',
          captioned && 'gap-[4cqw] pr-[3cqw]',
        )}
      >
        <EmoteIcon id={id} format={captioned ? 'captioned' : 'icon'} />
        {captioned && <Punchline text={brain.faces[id]} />}
        {captioned && (
          <svg
            aria-hidden
            viewBox="0 0 38 32"
            className={clsx(
              'absolute -top-[6%] w-[14%] overflow-visible',
              !box.above && box.tip > box.width / 2 ? 'left-0 -scale-x-100' : 'right-0',
            )}
            stroke="#321c14"
            strokeWidth="2.4"
            strokeLinejoin="round"
            fill="#ffce48"
          >
            <path d="M2 14L4 1L10 2L7 15Z M14 17L25 2L30 7L17 20Z M21 25L36 20L37 26L22 29Z" />
          </svg>
        )}
      </span>
    </SpeechBubble>
  );
}

export function Sticker({ seat }: { seat: number }) {
  const id = useSticker(seat);
  return (
    <AnimatePresence mode="wait">
      {id && <EmoteBubble key={id} seat={seat} id={id} />}
    </AnimatePresence>
  );
}

function Emotes() {
  const visible = useGame((x) => x.tool?.kind === 'faces');
  // Only a displayed sticker confirms a send, including the server echo in a room.
  const playing = !!useSticker(0);
  const enabled = useGame(canEmote);
  const open = visible && enabled;
  return (
    <Popup
      id="faces"
      label="快捷表情"
      className="w-[238px] grid-cols-3 gap-1.5 bg-[#33241b] p-2 text-xs phone:w-[min(76vw,308px)] phone:rounded-[20px] phone:border-2 phone:border-ink phone:bg-linear-to-br phone:from-[#503424] phone:to-[#251815] phone:shadow-[0_0_0_2px_#d99950,0_4px_#231713,0_12px_26px_#170c0aa0] desk:w-[300px] desk:p-3"
      trigger={
        <motion.button
          type="button"
          className="grid size-7 place-items-center rounded-full phone:size-[clamp(30px,9vw,40px)] desk:size-10"
          whileTap={{ scale: 0.88 }}
          id="faceBtn"
          aria-label="快捷表情"
          disabled={!enabled}
        >
          <EmoteFace open={open} playing={playing} />
        </motion.button>
      }
    >
      {Object.entries(brain.faces).map(([id, name]) => (
        <PopupClose asChild key={id}>
          <button
            type="button"
            className="grid justify-items-center gap-0.5 rounded-xl p-0.5 hover:bg-white/10 phone:bg-white/6 phone:py-1.5 phone:ring-1 phone:ring-gold/15 phone:active:scale-95 phone:active:bg-gold/20"
            onClick={() => emote(id)}
          >
            <EmoteIcon id={id} />
            {name}
          </button>
        </PopupClose>
      ))}
    </Popup>
  );
}

export const Self = memo(function Self({
  target,
  spread,
  expanded,
}: {
  target?: TargetCue;
  spread?: () => void;
  expanded?: boolean;
}) {
  const table = useTable(),
    { s } = table;
  const speaking = useGame((x) => x.speaking.has(x.room?.mySeat ?? 0));
  const bombed = s.p[0].alive ? defusedCount(s, 0) : 0;
  return (
    <div className="flex w-max items-center gap-1">
      <div className="relative" id="self">
        <Avatar
          index={s.p[0].avatar ?? 0}
          speaking={speaking}
          active={activeSeat(table) === 0}
          className="size-7 phone:size-[clamp(30px,9vw,40px)] desk:size-10"
        />
        {bombed > 0 && <BombMark count={bombed} name="你" self />}
        {target && <TargetBadge cue={target} highlight />}
        <Sticker seat={0} />
        {spread && (
          <button
            type="button"
            id="spread"
            aria-label={expanded ? '我的手牌' : '展开手牌'}
            aria-expanded={expanded}
            onClick={spread}
            className="absolute -inset-y-1.5 -left-1.5 right-0 rounded-xl"
          >
            <span
              aria-hidden
              className="absolute bottom-0 left-0 rounded-full border border-gold/60 bg-ink px-1 text-[10px] leading-3 font-bold text-gold"
            >
              {s.p[0].h.length}
            </span>
          </button>
        )}
      </div>
      <Emotes />
      <MusicToggle />
      <VoiceMenu compact />
    </div>
  );
});
