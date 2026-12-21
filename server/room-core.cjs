/* Authoritative room composition shared by Node and Durable Objects.
 * Mutable room data stays private. Only snapshotFor can form a player view. */
'use strict';
const { game } = require('../dist/engine.js');
const { createChannel } = require('./room/channel.cjs');
const { createVoice } = require('./room/voice.cjs');
const { createMembers, uniqueName } = require('./room/members.cjs');
const { createEvents } = require('./room/events.cjs');
const { createSnapshot } = require('./room/snapshot.cjs');
const { createBrain } = require('./room/brain.cjs');
const { createTurns } = require('./room/turns.cjs');
const { createActions } = require('./room/actions.cjs');
const BOT_NAMES = ['团子', '乌龙', '麻薯', '泡芙', '阿橘', '墨墨', '青豆', '奶糖'];

const MAX_MESSAGE_BYTES = 65536;

function randomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  // Room reservations must not advance the game's random stream.
  return Array.from(
    globalThis.crypto.getRandomValues(new Uint8Array(4)),
    (b) => chars[b % chars.length],
  ).join('');
}

function createRoom(
  code = randomCode(),
  { ai, onBroadcast, scheduleTimer, clearTimer, now = Date.now, rng = Math.random } = {},
) {
  const room = {
    code,
    seats: [],
    phase: 'lobby',
    retired: false,
    maxSeats: 4,
    fillBots: true,
    hostToken: null,
    seatRevision: 0,
    voicePeers: new Map(),
    game: null,
    roundId: 0,
    revealedHands: new Set(),
    roomStamps: [],
    eventMeta: new Map(),
    reactionPassed: new Set(),
    reactionId: 0,
    reactionEndsAt: 0,
    speech: null,
    speechId: 0,
    model: null,
    chat: null,
    roundKey: null,
  };
  const notify = (viewer) => {
    if (room.retired) stopAllTimers();
    onBroadcast?.(viewer);
  };
  const members = createMembers(room, {
    notify,
    scheduleTimer,
    clearTimer,
    scheduleNext: () => turns.scheduleNext(),
  });
  const { seatByToken, isHostOnline, isBotControlled, join, leave, configure, toggleTakeover } =
    members;
  const { peers, voiceState, signalTo } = createVoice(room, seatByToken);
  const { resetBrain, setBrain, cancelAI, askBot, emote } = createBrain(room, {
    ai,
    now,
    notify,
    seatByToken,
    isHostOnline,
  });
  const { handIds, captureEventMeta, formatEventForViewer } = createEvents(room, ai);
  const turns = createTurns(room, {
    now,
    notify,
    rng,
    scheduleTimer,
    clearTimer,
    isBotControlled,
    askBot,
    cancelAI,
    captureEventMeta,
    handIds,
  });
  const {
    scheduleNext,
    stopRoundTimers,
    eligibleReactionHumans,
    openReactionWindow,
    applyNopeFromSeat,
  } = turns;
  const act = createActions(room, {
    now,
    notify,
    seatByToken,
    handIds,
    captureEventMeta,
    eligibleReactionHumans,
    openReactionWindow,
    applyNopeFromSeat,
    scheduleNext,
  });
  const snapshotFor = createSnapshot(room, {
    seatByToken,
    peers,
    eligibleReactionHumans,
    formatEventForViewer,
    now,
    ai,
  });
  function stopAllTimers() {
    stopRoundTimers();
    members.stopDepartures();
  }

  function start(token, selected = null) {
    if (!isHostOnline(token)) return { ok: false, error: '只有房主可以开始游戏。' };
    if (room.phase !== 'lobby' && room.game?.s.phase !== 'end')
      return { ok: false, error: '牌局进行中，不能重新开始。' };
    const humanSeats = room.seats.filter((s) => s.kind !== 'bot' && s.connected);
    const targetCount = room.fillBots
      ? Math.max(2, Math.min(8, Math.max(room.maxSeats, humanSeats.length)))
      : humanSeats.length;
    if (targetCount < 2) return { ok: false, error: '至少需要 2 位玩家（或开启电脑补位）。' };

    stopAllTimers();
    // Rebuild active seats array: keep humans first, fill remaining with bots
    if (humanSeats.some((s, i) => s.seat !== i)) room.seatRevision++;
    const finalSeats = humanSeats.map((s, i) => ({
      ...s,
      seat: i,
      avatar: i % 8,
      takeover: false,
    }));
    let botCursor = 0;
    while (finalSeats.length < targetCount) {
      const bn = uniqueName(BOT_NAMES[botCursor++ % BOT_NAMES.length], finalSeats);
      const idx = finalSeats.length;
      finalSeats.push({
        seat: idx,
        kind: 'bot',
        name: bn,
        token: null,
        connected: true,
        avatar: idx % 8,
        takeover: false,
      });
    }
    for (const s of room.seats) if (!s.connected) room.voicePeers.delete(s.token);
    room.seats = finalSeats;
    room.maxSeats = room.seats.length;
    room.game = game(room.seats.length, rng);

    resetBrain(selected);
    // Patch real player nicknames into engine state
    room.game.s.p.forEach((p, i) => {
      p.name = room.seats[i].name;
      p.defusedCount = p.nopeCount = 0;
    });
    room.roomStamps = room.seats.map(() => new Set());
    room.roundId++;
    room.revealedHands.clear();
    room.phase = 'play';
    room.reactionPassed = new Set();
    room.eventMeta = new Map();
    if (room.game.s.event) {
      room.eventMeta.set(room.game.s.event.num, {
        kind: 'deal',
        n: room.seats.length,
        bombs: room.seats.length - 1,
      });
    }
    scheduleNext();
    notify();
    return { ok: true };
  }

  function backToLobby(token) {
    if (!isHostOnline(token)) return { ok: false, error: '只有房主可以返回房间大厅。' };
    if (room.phase !== 'lobby' && room.game?.s.phase !== 'end') {
      return { ok: false, error: '对局进行中，结束后才能返回房间大厅。' };
    }
    stopRoundTimers();
    room.game = null;
    room.revealedHands.clear();
    room.roomStamps = [];
    room.eventMeta.clear();
    room.phase = 'lobby';

    members.resetSeats();
    notify();
    return { ok: true };
  }

  return {
    code: room.code,
    get retired() {
      return room.retired;
    },
    join,
    leave,
    configure,
    setBrain,
    toggleTakeover,
    start,
    backToLobby,
    act,
    emote,
    snapshotFor,
    peers,
    voiceState,
    signalTo,
    stopAllTimers,
    getMeta: () => ({
      code: room.code,
      phase: room.phase,
      maxSeats: room.maxSeats,
      players: room.seats.length,
      fillBots: room.fillBots,
    }),
  };
}

module.exports = { createRoom, randomCode, createChannel, MAX_MESSAGE_BYTES };
