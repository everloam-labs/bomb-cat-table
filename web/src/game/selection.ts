import { none, notify, open, patch, read } from '../app/store';
import { rules } from './core';
import { blocked, canPlay, submit } from './round';
import type { Card, View } from './types';

export function selected(table: View, ids: number[]) {
  return ids.map((id) => table.s.p[0].h.find((c) => c.id === id)).filter((c): c is Card => !!c);
}
export function clearSelection() {
  patch({ choice: none, inspector: undefined });
}
export function inspect(type: string) {
  if (!read().panels.length && matchMedia('(min-width: 1050px) and (min-height: 600px)').matches)
    patch({ inspector: type });
  else open('detail', { card: type });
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
  patch({ choice: { ...none, ids, five }, inspector: cards.at(-1)?.type });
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
  const { table, choice } = read();
  if (!table || !choice.targeting || blocked()) return;
  const key = rules.classify(selected(table, choice.ids));
  if (!key || !table.targets(key).includes(aim)) return;
  patch({ choice: { ...choice, aim } });
  if (key === 'triple' && !choice.wanted) open('wanted');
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
        patch({ choice: { ids, five: false, targeting: true }, inspector: undefined });
        return chooseTarget(dropTarget);
      }
      return submit({ action: 'play', ids, target: dropTarget });
    }
    if (!choice.targeting || choice.aim === undefined) {
      patch({ choice: { ids, five: false, targeting: true }, inspector: undefined });
      return;
    }
    if (key === 'triple' && !choice.wanted) return open('wanted');
  }
  submit({ action: 'play', ids, target: choice.aim, wanted: choice.wanted });
}
export function suggest() {
  const { table } = read();
  if (!table?.humanAction() || table.s.phase !== 'turn') return;
  const { ids, message } = rules.suggestion(table);
  if (ids.includes(read().incoming!)) return;
  patch({ choice: { ...none, ids } });
  if (message) notify(message);
}
