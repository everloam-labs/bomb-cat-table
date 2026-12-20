import { useEffect } from 'react';
import { read, patch, useGame, back } from './store';
import { cancelTarget } from '../game/selection';
import { mountPlayerTools } from '../services/player-tools';
import { restore } from '../game/round';
import { checkBrain } from '../services/bots';
import { announce, pauseAudio, unlock } from '../services/audio';
import { resumeInvite, reconnect } from '../services/rooms';
import { watchOrientation } from '../services/orientation';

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

  void checkBrain();
  for (const kind of ['pointerdown', 'keydown'])
    document.addEventListener(kind, unlock, { once: true, capture: true });
  function visible() {
    const paused = document.hidden;
    patch({ paused, ...(paused ? { dealing: false, incoming: undefined } : {}) });
    pauseAudio(paused);
  }
  document.addEventListener('visibilitychange', visible);
  window.addEventListener('pagehide', () => {
    patch({ paused: true, dealing: false, incoming: undefined });
    pauseAudio(true);
  });
  window.addEventListener('pageshow', (event) => {
    visible();
    if (event.persisted && read().room) reconnect();
  });
  const nav = MiaoNav.create({
    host: window,
    opened: () => !!read().panels.length,
    onBack: () => {
      back();
      if (read().panels.length) nav.push();
    },
  });
  let landing: number;
  let speech: number;
  useGame.subscribe((current, previous) => {
    if (current.incoming !== previous.incoming) {
      clearTimeout(landing);
      // Suspended animations must never lock a card.
      if (current.incoming !== undefined)
        landing = window.setTimeout(() => patch({ incoming: undefined }), 460);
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
    if (current.panels.length && !previous.panels.length) nav.push();
    if (!current.panels.length && previous.panels.length) nav.release();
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
      const { choice } = read();
      if (choice.targeting) cancelTarget();
      else patch({ inspector: undefined });
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, []);
}
