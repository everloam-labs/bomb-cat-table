import { bottomMs, fromBottom } from '../game/timing';
import { useEffect } from 'react';
import { read, patch, useGame, back } from './store';
import { cancelTarget } from '../game/selection';
import { mountPlayerTools } from '../services/player-tools';
import { restore } from '../game/round';
import { checkBrain } from '../services/bots';
import { announce, pauseAudio, unlock } from '../services/audio';
import { resumeInvite, reconnect } from '../services/rooms';
import { watchOrientation } from '../services/orientation';
import { initPwa } from '../services/pwa';

const { MiaoNav } = window as typeof window & {
  MiaoNav: {
    create(opts: { host: Window; opened: () => boolean; onBack: () => void }): {
      push(): void;
      release(): void;
    };
  };
};
export function initialize() {
  mountPlayerTools();
  watchOrientation();
  initPwa();

  void checkBrain();
  for (const kind of ['pointerdown', 'keydown'])
    document.addEventListener(kind, unlock, { once: true, capture: true });
  function visible() {
    const paused = document.hidden;
    patch({
      paused,
      ...(paused ? { dealing: false, incoming: undefined, transfer: undefined } : {}),
    });
    pauseAudio(paused);
  }
  document.addEventListener('visibilitychange', visible);
  window.addEventListener('pagehide', () => {
    patch({ paused: true, dealing: false, incoming: undefined, transfer: undefined });
    pauseAudio(true);
  });
  window.addEventListener('pageshow', (event) => {
    visible();
    if (event.persisted && read().room) reconnect();
  });
  const opened = () => !!(read().tool || read().panels.length);
  const nav = MiaoNav.create({
    host: window,
    opened,
    onBack: () => {
      const { tool } = read();
      if (tool?.kind === 'game' && tool.guide) patch({ tool: { kind: 'game' } });
      else if (tool) patch({ tool: undefined });
      else back();
      if (opened()) nav.push();
    },
  });
  let landing: number;
  let handoff: number;
  let speech: number;
  useGame.subscribe((current, previous) => {
    if (current.transfer !== previous.transfer) {
      clearTimeout(handoff);
      if (current.transfer) {
        handoff = window.setTimeout(
          () => patch({ transfer: undefined }),
          current.transfer.settledAt + 25,
        );
      }
    }
    if (current.incoming !== previous.incoming) {
      clearTimeout(landing);
      // Suspended animations must never lock a card.
      if (current.incoming !== undefined) {
        const bottom =
          previous.table && current.table && fromBottom(previous.table.s, current.table.s);
        landing = window.setTimeout(
          () => patch({ incoming: undefined }),
          bottom ? bottomMs + 150 : Math.max(460, (current.transfer?.duration ?? 0) + 120),
        );
      }
    }
    const spoken = current.room?.state?.speech;
    if (spoken !== previous.room?.state?.speech) {
      clearTimeout(speech);
      if (spoken?.until) {
        const ttl = Math.max(0, spoken.until - (current.table?.s.serverNow ?? Date.now()));
        speech = window.setTimeout(() => {
          const view = read().table;
          if (view?.s.speech === spoken)
            patch({ table: { ...view, s: { ...view.s, speech: undefined } } });
        }, ttl);
      }
    }
    const wasOpen = !!(previous.tool || previous.panels.length);
    if (opened() && !wasOpen) nav.push();
    if (!opened() && wasOpen) nav.release();
    const { table, room, round, speed } = current;
    if (table && round === previous.round && table.s.serial !== previous.table?.s.serial)
      announce(table.s, room ? 1 : speed);
  });
  restore();
  resumeInvite();
}
export function useShortcuts() {
  useEffect(() => {
    const cancel = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || read().panels.length || e.defaultPrevented) return;
      const { choice, tool } = read();
      if (tool?.kind === 'discard') patch({ tool: undefined });
      else if (choice.targeting) cancelTarget();
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, []);
}
