import { back, open, patch, read, useGame } from '../app/store';
import { handOf, rules, sizes } from '../game/core';
import { discardChoices, requestTypes } from '../game/presentation';
import { startSolo, submit } from '../game/round';
import { cancelTarget, inspect, setSelection } from '../game/selection';
import { playerBoard } from './player-view';

// dist/experience.js validates inputs against the existing miao/1 schemas
// and checks the revision and currently advertised actions before dispatch.
interface Input {
  cards: string[];
  response: string;
  targetSeat?: number;
  requestName?: string;
  slot: string;
  order: string[];
  position: number;
  mode: 'close' | 'cancelTarget' | 'detail' | 'placement' | 'memory' | 'order' | 'reclaim';
  confirm: boolean;
  players: number;
}
const slotIndex = (slot: string) => Number(slot.slice(1)) - 1;
const result = (ok: boolean) => (ok ? undefined : 'invalid');

function dispatch(name: string, input: Input, visible: ReturnType<typeof playerBoard>) {
  const { table, choice, panels, mode } = read();
  if (name === 'miao_restart') {
    if (mode !== 'solo' || input.confirm !== true || !sizes.includes(input.players))
      return 'invalid';
    return startSolo(input.players);
  }
  if (!table) return 'unavailable';
  const hand = handOf(table.s);
  const own = (slot: string) => hand[slotIndex(slot)];
  switch (name) {
    case 'miao_select':
      return setSelection(input.cards.map((slot) => own(slot)?.id));
    case 'miao_play': {
      const { selection } = visible;
      if (
        !selection ||
        selection.requiresTarget !== 'targetSeat' in input ||
        selection.requiresName !== 'requestName' in input
      )
        return 'invalid';
      const wanted = requestTypes.find((type) => rules.name(type) === input.requestName);
      if (input.requestName && !wanted) return 'invalid';
      if (input.targetSeat !== undefined && !visible.targets.includes(input.targetSeat))
        return 'invalid';
      return result(
        submit({
          action: 'play',
          ids: choice.ids,
          target: input.targetSeat ? input.targetSeat - 1 : undefined,
          wanted,
        }),
      );
    }
    case 'miao_draw':
      return result(submit({ action: 'draw' }));
    case 'miao_react':
      return result(submit({ action: 'react', stop: input.response === 'stop' }));
    case 'miao_give':
      return result(submit({ action: 'give', cardId: choice.ids[0] }));
    case 'miao_hide':
      return input.position > table.s.deck.length + 1
        ? 'invalid'
        : result(submit({ action: 'hide', at: input.position - 1 }));
    case 'miao_reorder': {
      const top = table.s.pending?.top ?? [];
      const order = input.order.map((slot) => top[slotIndex(slot)]?.id);
      if (order.length !== top.length || order.some((id) => id == null)) return 'invalid';
      return result(submit({ action: 'reorder', order }));
    }
    case 'miao_take_discard': {
      const card = discardChoices(table)[slotIndex(input.slot)];
      return card ? result(submit({ action: 'reclaim', discardId: card.id })) : 'invalid';
    }
    case 'miao_panel': {
      if ((input.mode === 'detail') !== 'slot' in input) return 'invalid';
      if (!visible.panels.includes(input.mode)) return 'unavailable';
      if (input.mode === 'close') return panels.length ? back() : patch({ inspector: undefined });
      if (input.mode === 'cancelTarget') return cancelTarget();
      if (input.mode === 'detail') {
        const card = own(input.slot);
        if (card && read().incoming === card.id) return 'busy';
        return card ? inspect(card.type) : 'invalid';
      }
      return open(input.mode);
    }
    default:
      return 'invalid';
  }
}
interface PlayerTools {
  mount(options: {
    doc: Document;
    host: Window;
    view: () => { round: number; change: number; board: ReturnType<typeof playerBoard> };
    dispatch: typeof dispatch;
  }): () => void;
}
export function mountPlayerTools() {
  const { MiaoExperience } = window as typeof window & { MiaoExperience: PlayerTools };
  let change = 0;
  const pointers = new Set<number>();
  const release = (e: PointerEvent) => pointers.delete(e.pointerId);
  window.addEventListener('pointerdown', (e) => pointers.add(e.pointerId), true);
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
  window.addEventListener('blur', () => pointers.clear());
  useGame.subscribe((current, last) => {
    if (
      current.table !== last.table ||
      current.choice !== last.choice ||
      current.panels !== last.panels ||
      current.inspector !== last.inspector ||
      current.mode !== last.mode ||
      current.seats !== last.seats ||
      current.paused !== last.paused ||
      current.incoming !== last.incoming ||
      current.dealt !== last.dealt ||
      current.dealing !== last.dealing ||
      current.waiting !== last.waiting ||
      current.link !== last.link
    )
      change++;
  });
  MiaoExperience.mount({
    doc: document,
    host: window,
    view: () => ({ round: read().round, change, board: playerBoard(pointers.size > 0) }),
    dispatch,
  });
}
