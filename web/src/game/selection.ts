import { back, none, notify, open, patch, persistentTool, read, updatePanel } from '../app/store';
import { desktop } from '../app/desktop';
import { meta, rules } from './core';
import { blocked, canPlay, commitSolo, submit } from './round';
import type { Card, State, View } from './types';

// A viewer can match a slot to a face only in their own hand.
export function threatenedCard(s: State) {
  if (s.phase !== 'steal' || s.pending?.target !== 0) return;
  const id = s.pending.selectedId;
  return s.p[0].h.find((card) => card.id === id);
}

// Selecting never commits a transfer. Highlight immediately on a slow link,
// but only let the player confirm a slot the server has acknowledged.
export function stageSteal(slot: number) {
  const { table, solo, choice, send } = read();
  if (!table?.humanAction() || blocked() || table.s.phase !== 'steal') return;
  const { pending, serial, roundId, p } = table.s;
  if (p[0].takeover || slot === (choice.stealSlot ?? pending?.slot)) return;
  if (solo) {
    if (solo.selectSteal(slot)) commitSolo(solo);
    return;
  }
  if (roundId === undefined || !send({ type: 'act', action: 'selectSteal', slot, serial, roundId }))
    return notify('连接中，请稍后再试');
  patch({ choice: { ...choice, stealSlot: slot } });
}

export function confirmedPick() {
  const { table, choice } = read();
  const s = table?.s;
  if (
    s?.phase !== 'steal' ||
    s.actor ||
    s.p[0].takeover ||
    choice.stealSlot !== undefined ||
    blocked()
  )
    return;
  return s.pending?.slot ?? undefined;
}

export function confirmSteal(slot: number) {
  const s = read().table?.s;
  if (!s || confirmedPick() !== slot) return false;
  return submit({ action: 'steal', slot, serial: s.serial, roundId: s.roundId });
}

export function stageReclaim(value?: number) {
  const panel = read().panels.at(-1);
  if (panel?.kind === 'reclaim' && panel.value !== value) updatePanel({ value });
}

export function stageOrder(order: number[]) {
  if (read().panels.at(-1)?.kind === 'order') updatePanel({ order });
}

export function confirmOrder() {
  const { panels, table } = read();
  const panel = panels.at(-1);
  const top = table?.s.pending?.top;
  if (panel?.kind !== 'order' || !top?.length) return;
  submit({ action: 'reorder', order: panel.order ?? top.map((c) => c.id) });
}

export function selected(table: View, ids: number[]) {
  return ids.map((id) => table.s.p[0].h.find((c) => c.id === id)).filter((c): c is Card => !!c);
}
export function playRestriction(kind: string | null, type: string) {
  if (kind) return kind === 'five' ? '暂无可拿回的弃牌' : '暂无可选目标';
  const stock = meta.cardKind(type);
  if (stock === 'cat') return '不能单出，需凑对子或三张';
  if (stock === 'defuse') return '摸到炸弹时自动使用';
  return '回应时可单出，也可凑组合';
}
export function clearSelection() {
  patch({ choice: none, tool: persistentTool() });
}
function cardTool(card: string, followsSelection = true) {
  return { kind: 'codex', card, followsSelection } as const;
}
export function inspect(type: string, source: 'selection' | 'reference' = 'reference') {
  patch({ tool: cardTool(type, source === 'selection') });
}
export function fivePossible(table: View) {
  return (
    table.s.phase === 'turn' &&
    table.humanAction() &&
    table.reclaimOptions().length > 0 &&
    new Set(table.s.p[0].h.map((c) => c.type)).size >= 5
  );
}
export function cancelTarget() {
  patch(({ choice }) => ({
    choice: { ...choice, targeting: false, aim: undefined, wanted: undefined },
  }));
}
export function setSelection(ids: number[]) {
  const { table, choice } = read();
  if (!table?.humanAction() || choice.targeting || !['turn', 'favor'].includes(table.s.phase))
    return 'unavailable';
  if (blocked()) return 'busy';
  if (read().incoming !== undefined && ids.includes(read().incoming!)) return 'busy';
  const cards = selected(table, ids);
  const five = choice.five || ids.length >= 4;
  if (
    cards.length !== ids.length ||
    new Set(ids).size !== ids.length ||
    ids.length > 5 ||
    (ids.length > 1 && table.s.phase === 'favor')
  )
    return 'invalid';
  if (
    five
      ? !table.s.fiveEnabled ||
        table.s.phase !== 'turn' ||
        cards.some((c) => c.type === 'bomb') ||
        new Set(cards.map((c) => c.type)).size !== ids.length
      : ids.length > 1 && !rules.match(cards)
  )
    return 'invalid';
  if (ids.length === choice.ids.length && ids.every((id) => choice.ids.includes(id)))
    return 'no_change';
  const last = cards.at(-1);
  const { tool, panels } = read();
  const preview = desktop.matches || tool?.kind === 'codex';
  patch({
    choice: { ...none, ids, five },
    // Compact tables already describe the selection beside the play button.
    tool: preview && last && !panels.length ? cardTool(last.type) : persistentTool(),
  });
}
export function pick(card: Card) {
  const { table, choice } = read();
  if (!table || blocked()) return;
  if (!table.humanAction() || !['turn', 'favor'].includes(table.s.phase)) return inspect(card.type);
  if (choice.targeting) return;
  let ids = choice.ids;
  const picked = selected(table, ids);
  if (ids.includes(card.id)) ids = ids.filter((id) => id !== card.id);
  else if (table.s.phase === 'favor') ids = [card.id];
  else if (choice.five) {
    if (picked.some((c) => c.type === card.type) || ids.length >= 5)
      return notify('请选择五种不同的牌');
    ids = [...ids, card.id];
  } else if (picked.length === 3 && picked.every((other) => rules.match([other, card]))) return;
  else ids = rules.match([...picked, card]) ? [...ids, card.id] : [card.id];
  setSelection(ids);
}
export function chooseTarget(aim: number) {
  const { table, choice, panels } = read();
  if (!table || blocked() || !table.humanAction() || table.s.phase !== 'turn') return;
  const quick = !choice.targeting;
  if (quick && (desktop.matches || choice.five || panels.length)) return;
  const key = rules.classify(selected(table, choice.ids));
  if (!key || !rules.needsTarget(key) || !table.targets(key).includes(aim)) return;
  patch({ choice: { ...choice, targeting: true, aim }, ...(quick && { tool: persistentTool() }) });
  if (key === 'triple' && !choice.wanted && panels.at(-1)?.kind !== 'wanted') open('wanted');
}
export function chooseWanted(type: string) {
  patch(({ choice }) => ({ choice: { ...choice, wanted: type } }));
  back();
}
export function play(ids = read().choice.ids, dropTarget?: number) {
  const { table, choice } = read();
  if (
    !table?.humanAction() ||
    blocked() ||
    (read().incoming !== undefined && ids.includes(read().incoming!))
  )
    return;
  if (table.s.phase === 'favor' && ids.length === 1)
    return submit({ action: 'give', cardId: ids[0] });
  if (table.s.phase !== 'turn') return;
  const cards = selected(table, ids);
  const key = rules.classify(cards);
  if (!key || (choice.five && key !== 'five') || !canPlay(table, key))
    return notify('当前组合不能出牌');
  if (rules.needsTarget(key)) {
    if (dropTarget !== undefined && table.targets(key).includes(dropTarget)) {
      if (key === 'triple') {
        patch({ choice: { ids, five: false, targeting: true }, tool: persistentTool() });
        return chooseTarget(dropTarget);
      }
      return submit({ action: 'play', ids, target: dropTarget });
    }
    if (!choice.targeting || choice.aim === undefined) {
      patch({ choice: { ids, five: false, targeting: true }, tool: persistentTool() });
      return;
    }
    if (key === 'triple' && !choice.wanted) return open('wanted');
  }
  submit({ action: 'play', ids, target: choice.aim, wanted: choice.wanted });
}
export function suggest() {
  const { table } = read();
  if (!table?.humanAction() || table.s.phase !== 'turn' || blocked()) return;
  const { ids, message } = rules.suggestion(table);
  if (ids.includes(read().incoming!)) return;
  if (ids.length) setSelection(ids);
  if (message) notify(message);
}
