import * as Tabs from '@radix-ui/react-tabs';
import clsx from 'clsx';
import { back, open, patch, useGame } from '../../app/store';
import { rules, meta } from '../../game/core';
import { startSolo } from '../../game/round';
import { roomAddress } from '../../game/storage';
import { Button } from '../../ui/Button';
import { OrientationControl } from '../../ui/OrientationControl';
import { Roster, DealSummary } from '../../ui/Roster';
import { Artwork } from '../../ui/Artwork';
import { Seats } from '../../ui/Seats';
import { BrainSwitch } from '../../ui/BrainSwitch';
import { Lanterns } from './Fan';
import { Showcase } from './Showcase';
import type { ReferencePage } from './useLobbyReference';
import { Friends } from './Friends';
import { PwaLobbyBar } from '../panels/InstallGuide';

function Solo() {
  const n = useGame((x) => x.seats);
  return (
    <div className="grid gap-2.5 short:gap-1.5">
      <Seats value={n} onSelect={(seats) => patch({ seats })} id="lobbySeats" />
      <Roster variant="lobby" count={n} />
      <div className="flex items-center justify-center gap-[5%]">
        <p className="text-center text-xs leading-[1.4] text-[#e4cfb4] desk:text-[16px]">
          <DealSummary count={n} />
          <br />
          <span className="pointer-fine:hidden">点牌选中再出牌 · 上滑直接出</span>
          <span className="hidden pointer-fine:inline">点击选牌再出牌 · 上拖直接出</span>
        </p>
        <BrainSwitch id="soloAI" />
      </div>
      <Button
        tone="gold"
        size="hero"
        id="lobbyStart"
        className="flat:min-h-10!"
        onClick={() => startSolo(n)}
      >
        开始 {n} 人局
      </Button>
    </div>
  );
}
function Dock({ reference }: { reference?: ReferencePage }) {
  function choose(kind: ReferencePage) {
    if (!reference) open(kind);
    else if (reference === kind) back();
    else patch({ panels: [{ kind }] });
  }
  const style =
    'min-h-12 rounded-[14px] text-[13px] aria-pressed:ring-2 aria-pressed:ring-gold desk:min-h-14 desk:gap-2 desk:text-base flat:min-h-10';
  return (
    <nav aria-label="图鉴与玩法" className="mt-1 grid grid-cols-[1.15fr_1fr] gap-2 text-left">
      <Button
        id="lobbyCodex"
        tone="forest"
        size="custom"
        className={style}
        aria-pressed={reference === 'codex'}
        onClick={() => choose('codex')}
      >
        <span aria-hidden className="flex -space-x-2">
          {meta.CODEX_GROUPS.find((g) => g.id === 'core')
            ?.types.slice(0, 2)
            .map((type, i) => (
              <Artwork
                key={type}
                name={rules.C[type].art}
                className={clsx(
                  'h-7 w-5 rounded border border-ink object-contain',
                  i ? 'rotate-6 bg-mint' : '-rotate-6 bg-neutral-800',
                )}
              />
            ))}
        </span>
        <span>
          卡牌图鉴
          <small className="block text-[10px] opacity-80 desk:text-[14px]">
            {rules.keys.length} 张手绘全开放
          </small>
        </span>
      </Button>
      <Button
        id="lobbyGuide"
        size="custom"
        className={style}
        aria-pressed={reference === 'rules'}
        onClick={() => choose('rules')}
      >
        <span
          aria-hidden
          className="grid size-7 place-items-center rounded-full bg-gold text-base text-ink"
        >
          ?
        </span>
        <span>
          玩法速览
          <small className="block text-[10px] opacity-80 desk:text-[14px]">30 秒看懂规则</small>
        </span>
      </Button>
    </nav>
  );
}

export function Lobby({ reference }: { reference?: ReferencePage }) {
  const mode = useGame((x) => x.mode);
  const inRoom = useGame((x) => !!x.room);
  const busy = useGame((x) => x.link === 'connecting' || x.link === 'reconnecting');
  return (
    <section
      id="lobby"
      aria-labelledby="lobbyTitle"
      className="night-market relative h-dvh overflow-x-hidden overflow-y-auto rounded-2xl border-[3px] border-[#392015]"
    >
      <Lanterns />
      <div className="pointer-events-none relative mx-auto grid min-h-full max-w-[1100px] place-content-center justify-items-center gap-6 px-[14px] py-5 short:gap-3 desk:max-w-[1240px] desk:grid-cols-[minmax(0,1fr)_clamp(460px,40vw,520px)] desk:items-center desk:px-6 flat:grid-cols-[1fr_minmax(300px,1.6fr)] flat:items-center flat:py-3 [&>*]:pointer-events-auto">
        <Showcase page={reference} />
        <div className="signboard grid w-[min(356px,calc(100vw-34px))] gap-2 rounded-[24px] border-2 border-ink p-3 text-center short:gap-1.5 desk:w-full desk:px-[clamp(20px,2vw,32px)] desk:py-[clamp(16px,3dvh,32px)] desk:text-left flat:w-full">
          <OrientationControl className="flat:absolute flat:top-[max(10px,env(safe-area-inset-top))] flat:left-[max(10px,env(safe-area-inset-left))] flat:z-20 flat:has-[p]:rounded-xl flat:has-[p]:bg-ink/95 flat:has-[p]:p-1">
            <div className="mx-auto w-fit rounded-full border-2 border-ink bg-linear-to-b from-[#2e594d] to-felt px-3 py-1 text-[11px] tracking-widest text-gold pointer-coarse:mx-0 desk:mx-0 desk:text-[14px] flat:hidden">
              <span className="max-[375px]:pointer-coarse:hidden">喵局 · </span>炸弹夜市 · 2–8
              席免登录
            </div>
          </OrientationControl>
          <h1
            id="lobbyTitle"
            className="game-title mb-2 text-[clamp(38px,6.5dvh,64px)] leading-[1.1] font-black tracking-wide text-[#ffdf87] flat:hidden"
          >
            炸弹猫
          </h1>
          <Tabs.Root
            value={mode}
            onValueChange={(m) => {
              if (m === 'solo') roomAddress('');
              patch({ mode: m === 'solo' ? 'solo' : 'online' });
            }}
          >
            <Tabs.List
              aria-label="游戏模式"
              className="mb-2 grid grid-cols-2 gap-1 rounded-full border-2 border-ink bg-[#201511] p-1 shadow-md"
            >
              {(['solo', 'online'] as const).map((v, i) => (
                <Tabs.Trigger
                  key={v}
                  value={v}
                  id={i ? 'tabOnline' : 'tabSolo'}
                  disabled={!i && (inRoom || busy)}
                  className={clsx(
                    'min-h-[34px] rounded-full border border-ink text-[13px] desk:min-h-10 desk:text-[17px] disabled:opacity-50',
                    mode === v ? 'burnished' : 'wood',
                  )}
                >
                  {i ? '好友开房' : '单机牌桌'}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
            <Tabs.Content value="solo">
              <Solo />
            </Tabs.Content>
            <Tabs.Content value="online">
              <Friends />
            </Tabs.Content>
          </Tabs.Root>
          {!inRoom && <Dock reference={reference} />}
          {!inRoom && <PwaLobbyBar />}
        </div>
      </div>
    </section>
  );
}
