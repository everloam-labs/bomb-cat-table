import { useState } from 'react';
import { Popup, PopupClose } from '../../ui/Popup';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { useEmotePlacement } from './EmoteLayoutProvider';
import { emoteFormat } from './emoteLayout';
import { EmoteFace } from './EmoteFace';
import { MusicToggle } from './MusicToggle';
import { useGame, useTable } from '../../app/store';
import { activeSeat } from '../../game/presentation';
import { brain } from '../../game/core';
import { emote } from '../../services/bots';
import { Artwork, Avatar } from '../../ui/Artwork';
import { SpeechBubble } from '../../ui/SpeechBubble';
import { VoiceMenu } from '../../ui/VoiceMenu';

type Format = ReturnType<typeof emoteFormat>;

function EmoteIcon({ id, format }: { id: string; format?: Format }) {
  return (
    <Artwork
      name={'emote-' + id}
      alt={format ? brain.faces[id] : ''}
      className={clsx(
        !format && 'size-12 desk:size-14',
        format && 'min-h-0 object-contain',
        format === 'stacked' ? 'w-[80%] flex-1' : format && 'size-[31cqw] max-h-[88%]',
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

function Punchline({ text, format }: { text: string; format: Format }) {
  return (
    <span
      aria-hidden
      className={clsx(
        'relative isolate shrink-0 text-center leading-none font-black text-[#392017] [-webkit-text-stroke:.04em]',
        format === 'wide' && '-rotate-4 -skew-x-6 text-[max(11px,10.5cqw)] whitespace-nowrap',
        format === 'compact' && 'w-[2.15em] text-[clamp(10px,16cqw,12px)] leading-[1.05] break-all',
        format === 'stacked' &&
          'scale-x-[.84] text-[clamp(9px,21cqw,12px)] tracking-[-.04em] whitespace-nowrap',
      )}
    >
      {format === 'wide' && (
        <svg
          viewBox="0 0 100 16"
          preserveAspectRatio="none"
          className="absolute -inset-x-[6%] -bottom-[.32em] -z-10 h-[.68em] w-[112%]"
        >
          <path d="M0 7Q36 -1 100 2L94 8Q54 6 4 14L8 10Z" fill="#ffca52" />
          <path d="M19 15Q56 6 94 10Q56 11 19 15Z" fill="#e57737" />
        </svg>
      )}
      {text}
    </span>
  );
}

function EmoteBubble({ seat, id }: { seat: number; id: string }) {
  const box = useEmotePlacement(seat);
  if (!box) return null;
  const format = emoteFormat(box.width);
  return (
    <SpeechBubble placement={box}>
      <span
        className={clsx(
          'absolute inset-x-0 flex h-[81%] items-center justify-center',
          box.above ? 'top-0' : 'bottom-0',
          format === 'stacked' ? 'flex-col gap-px pt-0.5 pb-1.5' : 'gap-[4cqw] pr-[3cqw]',
        )}
      >
        <EmoteIcon id={id} format={format} />
        <Punchline text={brain.faces[id]} format={format} />
        {format === 'wide' && (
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
  const [visible, set] = useState(false);
  // Only a displayed sticker confirms a send, including the server echo in a room.
  const playing = !!useSticker(0);
  const disabled = useGame(
    (x) =>
      x.dealing ||
      !x.table?.s.p[0].alive ||
      x.table?.s.phase === 'end' ||
      (!!x.room && x.link !== 'open'),
  );
  const open = visible && !disabled;
  return (
    <Popup
      id="faces"
      label="快捷表情"
      open={open}
      onOpenChange={set}
      className="w-[238px] grid-cols-3 gap-1.5 bg-[#33241b] p-2 text-xs desk:w-[300px] desk:p-3"
      trigger={
        <motion.button
          type="button"
          className="grid size-7 place-items-center rounded-full desk:size-10"
          whileTap={{ scale: 0.88 }}
          id="faceBtn"
          aria-label="快捷表情"
          disabled={disabled}
        >
          <EmoteFace open={open} playing={playing} />
        </motion.button>
      }
    >
      {Object.entries(brain.faces).map(([id, name]) => (
        <PopupClose asChild key={id}>
          <button
            type="button"
            className="grid justify-items-center gap-0.5 rounded-xl p-0.5 hover:bg-white/10"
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

export function Self() {
  const table = useTable(),
    { s } = table;
  const speaking = useGame((x) => x.speaking.has(x.room?.mySeat ?? 0));
  return (
    <div className="flex w-max items-center gap-1">
      <div className="relative" id="self">
        <Avatar
          index={s.p[0].avatar ?? 0}
          speaking={speaking}
          active={activeSeat(table) === 0}
          className="size-7 desk:size-10"
        />
        <Sticker seat={0} />
      </div>
      <Emotes />
      <MusicToggle />
      <VoiceMenu compact />
    </div>
  );
}
