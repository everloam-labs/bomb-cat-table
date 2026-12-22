import { motionBeat } from '../game/timing';
import { publicHand } from '../../../shared/hand-visibility.mjs';
import { useEffect } from 'react';
import { brain, opening, rules } from '../game/core';
import { commitSolo, contexts } from '../game/round';
import { memoryKey, sessionItem, wantsBrain } from '../game/storage';
import { patch, playbackRate, read, sticker, useGame } from '../app/store';
import type { Session, Trace } from '../game/types';

export function model() {
  const { available, ai } = read();
  return available && ai ? brain.models[0] : null;
}
export function toggleBrain() {
  const { room, ai, send } = read();
  patch({ ai: wantsBrain(!ai) });
  if (room?.isHost) send({ type: 'brain', model: model() });
}
export async function checkBrain() {
  try {
    const res = await fetch('/api/ai-status', { signal: AbortSignal.timeout(3000) });
    patch({ available: res.ok && (await res.json()).available === true });
  } catch {
    patch({ available: false });
  }
}

interface Decision {
  index: number;
  key: string;
  quip: string;
  seat: number;
}
async function decide(
  game: Session,
  seat: number,
  signal: AbortSignal,
  emote = '',
): Promise<Decision | null> {
  const ctx = contexts.get(game);
  const picks = brain.choices(game, seat, emote ? 'emote_reply' : game.s.phase);
  if (!ctx || !ctx.budget || !picks.length || !model()) return null;
  ctx.budget--;
  const { chat } = ctx;
  const data = brain.payload(
    game,
    seat,
    game.personas[seat],
    picks,
    emote,
    chat.recentQuips[seat],
    chat.tableChat,
  );
  if (ctx.revealed) data.publicPlayers[0].publicHand = publicHand(game, 0)?.map(rules.name);
  try {
    const res = await fetch('/api/ai-decide', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, roundId: ctx.id, model: model() }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(3800)]),
    });
    if (!res.ok || signal.aborted) return null;
    const { actionIndex: index, quip, reason } = await res.json();
    if (reason === 'round_budget') ctx.budget = 0;
    if (signal.aborted || read().solo !== game || !Number.isInteger(index) || !picks[index])
      return null;
    ctx.recorded = true;
    sessionItem(memoryKey + '.trace', ctx.id);
    return { index, key: picks[index].key, quip, seat };
  } catch {
    return null;
  }
}
let speechTimer: number;
function say(game: Session, { seat, key, quip }: Decision) {
  const text = contexts
    .get(game)
    ?.chat.say(seat, game.s.p[seat].name, key, quip, performance.now());
  if (!text) return;
  const speech = { seat, text };
  patch({ speech });
  clearTimeout(speechTimer);
  speechTimer = window.setTimeout(() => {
    if (read().speech === speech) patch({ speech: undefined });
  }, 2600);
}

function schedule(game: Session, speed: number, enabled: boolean) {
  const s = game.s,
    reaction = s.phase === 'reaction';
  const seat = reaction ? brain.responder(game) : s.actor;
  const ctrl = new AbortController();
  const active = enabled && s.phase !== 'steal' && !!seat && !!contexts.get(game)?.budget;
  const rate = Math.max(speed, 1);
  const delay = rules.interval(s, rate);
  // Even in fast-forward, finish a handoff or the player's bomb insertion.
  const { transfer, fast } = read();
  const keepBeat = !fast || (s.event.mode === 'insert' && s.event.who === 0);
  const beat =
    (reaction && s.pending?.order?.includes(0)
      ? delay
      : opening.botBeat(delay, { speed: rate, mode: s.event.mode })) * (speed === 0.5 ? 2 : 1);
  const thinking = { seat: seat ?? 0, thinking: true };
  if (active && !reaction) patch({ speech: thinking });
  let ready: Decision | null = null;
  const pending = active
    ? decide(game, seat, ctrl.signal).then((choice) => (ready = choice))
    : null;
  // A private opportunity to veto must never extend the public beat or show a speaker.
  const timer = window.setTimeout(
    async () => {
      const choice = reaction ? ready : await pending;
      if (ctrl.signal.aborted || game !== read().solo) return;
      ctrl.abort();
      if (read().speech === thinking) patch({ speech: undefined });
      const before = s.serial;
      const advance = () =>
        reaction && s.pending?.key === 'pair' ? game.advanceBots(true) : game.advanceBots();
      if (choice && game.aiChoice(choice.index)) {
        if (reaction && before === s.serial && !game.humanAction()) advance();
        if (!reaction || choice.key === 'nope') say(game, choice);
      } else if (!advance()) return;
      commitSolo(game);
    },
    Math.max(
      transfer?.settledAt ?? 0,
      keepBeat || s.phase === 'steal' ? motionBeat(s) : 0,
      active && !reaction && ['turn', 'defuse'].includes(s.phase) ? Math.min(320, beat) : beat,
    ),
  );
  return () => {
    clearTimeout(timer);
    ctrl.abort();
    if (read().speech === thinking) patch({ speech: undefined });
  };
}
export function useBots() {
  const game = useGame((x) => x.solo);
  const table = useGame((x) => x.table);
  const speed = useGame(playbackRate);
  const enabled = useGame((x) => x.ai && x.available);
  const paused = useGame((x) => x.paused || x.dealing || !!x.panels.length);
  useEffect(() => {
    if (!game || !table || paused || table.s.phase === 'end' || game.humanAction()) return;
    return schedule(game, speed, enabled);
  }, [game, table, speed, enabled, paused]);
}

export function canEmote({ table, dealing, room, link }: ReturnType<typeof read>) {
  if (!table || dealing || table.s.phase === 'end') return false;
  return room ? link === 'open' : table.s.p[0].alive;
}

let nextFace = 0;
export function emote(id: string) {
  const state = read();
  if (!canEmote(state) || !Object.hasOwn(brain.faces, id) || performance.now() < nextFace) return;
  const { solo, room, send, table } = state;
  nextFace = performance.now() + 1500;
  if (room) return send({ type: 'emote', emoteId: id });
  if (!solo) return;
  contexts.get(solo)?.chat.emote(solo.s.p[0].name, id);
  sticker(0, id);
  const seats = solo.s.p.flatMap((p, i) => (i && p.alive ? [i] : []));
  if (!model() || !solo.humanAction() || solo.s.phase === 'reaction' || !seats.length) return;
  const seat = seats[Math.floor(Math.random() * seats.length)];
  void decide(solo, seat, new AbortController().signal, brain.faces[id]).then((reply) => {
    if (reply && read().table === table && !read().paused) say(solo, reply);
  });
}

export function hasTrace({ solo, table }: ReturnType<typeof read>) {
  return solo ? !!contexts.get(solo)?.recorded : !!table?.s.aiTrace?.length;
}

export async function loadTrace(signal: AbortSignal): Promise<Trace[]> {
  const { solo, table } = read();
  if (!table || table.s.phase !== 'end') return [];
  if (!solo) return table.s.aiTrace ?? [];
  const ctx = contexts.get(solo);
  if (!ctx?.recorded) return [];
  const res = await fetch('/api/ai-trace?roundId=' + encodeURIComponent(ctx.id), {
    headers: { 'X-Final-Seats': [...table.s.dead, table.s.winner].join('') },
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error('复盘请求失败');
  const rows = (await res.json()).aiTrace;
  if (
    !Array.isArray(rows) ||
    !rows.every(
      (row) =>
        typeof row?.decision === 'string' &&
        typeof row.seatName === 'string' &&
        typeof row.personaTitle === 'string' &&
        (row.quip == null || typeof row.quip === 'string'),
    )
  )
    throw new Error('复盘内容无效');
  return rows;
}
