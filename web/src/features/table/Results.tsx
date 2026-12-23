import { ArrowLeft, Crown, RotateCw, Sparkle } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { dismiss, useGame, useTable } from '../../app/store';
import { rankOf } from '../../game/presentation';
import { home, startSolo } from '../../game/round';
import { leaveRoom, startRoom } from '../../services/rooms';
import { Avatar, CardBack } from '../../ui/Artwork';
import { PlayerName } from '../../ui/PlayerName';
import { Button } from '../../ui/Button';
import { VoiceMenu } from '../../ui/VoiceMenu';
import { WinnerHand } from '../panels/SharedHands';
import { MusicToggle } from './MusicToggle';
import { RoundReview } from './RoundReview';

function Champion() {
  const table = useTable();
  const { s } = table;
  const seat = s.winner!;
  const winner = s.p[seat];
  const reduced = useReducedMotion();
  return (
    <header className="flex min-w-0 flex-col items-center gap-3 text-center short:portrait:gap-2 desk:landscape:gap-[2.6dvh] flat:gap-2">
      <div
        aria-hidden
        className="relative mt-[.3em] size-[1em] text-[clamp(52px,9dvh,100px)] short:portrait:text-[8dvh] desk:landscape:text-[min(15dvh,13vw,176px)] flat:text-[min(16dvh,12vw)]"
      >
        <span className="absolute -inset-[80%] bg-radial from-gold/50 to-transparent to-70%" />
        {[-1, 1].map((side) => (
          <motion.span
            key={side}
            className="absolute inset-y-0 left-[15%] w-[70%] origin-bottom"
            initial={reduced ? false : { rotate: 0, x: 0 }}
            animate={{ rotate: side * 24, x: side * 62 + '%' }}
            transition={{ duration: 0.38, ease: 'easeOut' }}
          >
            <CardBack className="w-full border-[.018em] border-gold shadow-lg" />
            <Sparkle className="absolute -top-[29%] left-[40%] size-[.16em] fill-gold text-gold" />
          </motion.span>
        ))}
        <Avatar
          index={winner.avatar ?? seat}
          active
          className="relative size-full border-[.032em]! ring-[.022em] ring-ink shadow-xl"
        />
        <Crown
          className="absolute -top-[36%] left-[23%] size-[54%] -rotate-8 fill-[#ffbd4a] text-ink drop-shadow-md"
          strokeWidth={1.6}
        />
      </div>
      <h1
        className="game-title flex max-w-full items-center gap-[.22em] text-[clamp(28px,4.6dvh,42px)] leading-tight font-black whitespace-nowrap text-gold desk:landscape:text-[min(4vw,6.8dvh,74px)] flat:text-[min(7dvh,5.1vw)]"
        aria-live="polite"
      >
        {seat === 0 ? (
          '你赢了！'
        ) : (
          <>
            <PlayerName name={winner.name} /> 获胜
          </>
        )}
      </h1>
      <p className="text-sm tracking-wide text-cream desk:text-lg flat:text-xs flat:tracking-normal">
        {s.n} 人局 · {s.turn} 回合
        {seat !== 0 && <span className="text-mint"> · 你排第 {rankOf(table)} 名</span>}
      </p>
      <WinnerHand />
    </header>
  );
}

function NextRound() {
  const { s } = useTable();
  const room = useGame((x) => x.room);
  const send = useGame((x) => x.send);
  const disconnected = useGame((x) => !!x.room && x.link !== 'open');
  const guest = room && !room.isHost;
  return (
    <footer className="mx-auto grid w-full max-w-[520px] grid-cols-[2fr_3fr] gap-3 px-4 desk:gap-5 flat:max-w-[390px]">
      <Button
        disabled={!!room?.isHost && disconnected}
        onClick={() => (!room ? home() : guest ? leaveRoom() : send({ type: 'backToLobby' }))}
        className="flat:min-h-9!"
      >
        {!room ? '返回主页' : guest ? '离开房间' : '返回等待厅'}
      </Button>
      <Button
        tone="gold"
        size="hero"
        className="flat:min-h-9! flat:text-base"
        disabled={!!guest || disconnected}
        onClick={() => (room ? startRoom() : startSolo(s.n))}
      >
        {!guest && <RotateCw aria-hidden size={19} />}
        {guest ? '等待房主' : '再来一局'}
      </Button>
    </footer>
  );
}

export function Results() {
  const reduced = useReducedMotion();
  return (
    <section
      id="results"
      aria-label="本局结算"
      className="col-span-full row-span-full grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_auto] gap-[4dvh] pt-[3dvh] pb-[9dvh] desk:landscape:gap-[6dvh] desk:landscape:pt-[11dvh] desk:landscape:pb-[10dvh] flat:pt-11 flat:pb-[7dvh]"
    >
      <div className="absolute top-[max(9px,env(safe-area-inset-top))] left-[max(10px,env(safe-area-inset-left))] flex items-center gap-1.5 max-[360px]:gap-0.5">
        <Button
          onClick={dismiss}
          size="compact"
          tone="plain"
          className="border-gold/60! max-sm:px-2! max-[360px]:px-1!"
          aria-label="回看牌桌"
        >
          <ArrowLeft size={16} aria-hidden />
          <span>
            回看<span className="max-sm:hidden">牌桌</span>
          </span>
        </Button>
        <MusicToggle />
        <VoiceMenu compact />
      </div>
      <motion.div
        data-round-content=""
        initial={reduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24 }}
        className="mx-auto grid min-h-0 w-[82%] max-w-[560px] grid-rows-[auto_minmax(0,1fr)] gap-[1.5dvh] text-shadow-sm text-shadow-black/60 landscape:w-[75%] landscape:max-w-[1180px] landscape:grid-cols-[minmax(0,4fr)_minmax(0,5fr)] landscape:grid-rows-[minmax(0,1fr)] landscape:items-center landscape:gap-[4vw] flat:w-[80%] flat:gap-[2vw]"
      >
        <Champion />
        <RoundReview />
      </motion.div>
      <NextRound />
    </section>
  );
}
