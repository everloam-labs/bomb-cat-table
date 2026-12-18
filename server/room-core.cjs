/* 炸弹猫 | Authoritative multiplayer room core (pure JS, zero runtime deps).
 * Runs identically in Node.js (server/local-server.mjs) and Cloudflare Durable Objects.
 * Reuses dist/engine.js as the single source of truth for all card rules. */
'use strict';

const brain = require('../dist/ai-personas.js');
const NightMarket = require('../dist/engine.js');
const { C, keys, cats, classify, needsTarget, name, game } = NightMarket;

const BOT_NAMES = ['团子', '乌龙', '麻薯', '泡芙', '阿橘', '墨墨', '青豆', '奶糖'];
const REACTION_MS = 4500;
const COUNTER_REACTION_MS = 3500;
const BOT_BEAT_MS = 820;
const MAX_MESSAGE_BYTES = 65536;

function randomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function randomToken() {
  return globalThis.crypto.randomUUID();
}

function sanitizeName(raw, fallback) {
  const s = String(raw || '').replace(/[\r\n\t<>]/g, '').trim().slice(0, 12);
  return s || fallback;
}

const EMOTE_IDS = new Set(['smug','hurry','bomb','haha','mercy','watch','cool','sweat','nice']);

function createRoom(code = randomCode(), { ai, onBroadcast, scheduleTimer, clearTimer, now = Date.now, rng = Math.random } = {}) {
  let model = null, roles = [], chat = brain.createChat(), budget = brain.roundBudget, roundKey, pendingAI, speech, speechId = 0;
  function cancelAI() {
    pendingAI?.abort();
    pendingAI = null;
    if (speech?.thinking) speech = null;
  }
  function setBrain(token, selected) {
    if (!isHostOnline(token)) return { ok: false, error: '仅房主可设置电脑。' };
    cancelAI();
    speech = null;
    model = ai?.status().available && brain.models.includes(selected) ? selected : null;
    notify();
    return { ok: true };
  }
  function askBot(i, emote = '') {
    // Never send the hand of a disconnected or delegated human.
    if (!model || !budget || seats[i]?.kind !== 'bot') return;
    const actions = brain.choices(g, i, emote ? 'emote_reply' : g.s.phase);
    if (!actions.length) return;
    cancelAI();
    const ctrl = pendingAI = new AbortController();
    const data = { model, roundId: roundKey, ...brain.payload(g, i, roles[i], actions, emote, chat.recentQuips[i], chat.tableChat) };
    budget--;
    // In a simultaneous window even the identity of a possible veto holder is private.
    if (data.phase !== 'reaction') {
      if (!speech || speech.until <= now()) speech = { seat: i, thinking: true, id: ++speechId, until: now() + 3800 };
      notify();
    }
    return ai.decide(data, ctrl.signal, 'room:' + code).catch(() => null).then(result => {
      if (ctrl.signal.aborted) return;
      pendingAI = null;
      if (speech?.thinking) speech = null;
      const action = Number.isInteger(result?.actionIndex) && actions[result.actionIndex];
      if (data.phase === 'reaction') return action && { ...action, quip: brain.clean(result.quip) };
      const text = action && chat.say(i, seats[i].name, action.key, result.quip, now());
      if (text) {
        speech = { seat: i, text, id: ++speechId, until: now() + 2600 };
      }
      notify();
      return action;
    });
  }
  let maxSeats = 4;
  let fillBots = true;
  let phase = 'lobby'; // 'lobby' | 'play'
  let hostToken = null;
  let g = null;
  let roundId = 0;
  let reactionId = 0; // Room-wide sequence, including rematches.
  let nextConnId = 0;
  const grace = new Map();
  const cancelGrace = token => {
    if (grace.has(token)) clearTimer?.(grace.get(token));
    grace.delete(token);
  };
  // Membership follows the authenticated player through lobby seat compaction.
  const voicePeers = new Map();
  let seatRevision = 0;
  let nextVoiceEpoch = 0; // Never recycled within this room, even for the last seat.
  function peers() {
    return seats.filter(s => voicePeers.has(s.token))
      .map(s => ({ seat: s.seat, ...voicePeers.get(s.token) }));
  }
  function voiceState(token, msg) {
    const actor = seatByToken(token);
    if (!actor?.connected || actor.kind !== 'human' || typeof msg.joined !== 'boolean') return false;
    if (!msg.joined) return voicePeers.delete(token);
    // A mute update belongs to the existing call.
    const epoch = voicePeers.get(token)?.epoch ?? ++nextVoiceEpoch;
    voicePeers.set(token, { epoch, muted: !!msg.muted });
    return true;
  }
  function signalTo(token, { toSeat, fromEpoch, toEpoch, signal, seatRevision: revision }, deliver) {
    if (revision !== undefined && revision !== seatRevision) return;
    if (!Number.isInteger(toSeat) || !Number.isSafeInteger(fromEpoch) || !Number.isSafeInteger(toEpoch) ||
        voicePeers.get(token)?.epoch !== fromEpoch) return;
    const actor = seatByToken(token), target = seats[toSeat];
    if (!actor?.connected || !target?.connected || target === actor || target.kind !== 'human' ||
        voicePeers.get(target.token)?.epoch !== toEpoch || !['offer', 'answer', 'candidate', 'ice_restart'].includes(signal?.type)) return;
    if (signal.type === 'ice_restart') {
      if (revision !== seatRevision || actor.seat <= toSeat || Object.keys(signal).length !== 1) return;
    } else if (signal.type === 'candidate' ? typeof signal.candidate?.candidate !== 'string' :
        typeof signal.sdp !== 'string') return;
    let encoded;
    try { encoded = JSON.stringify(signal); } catch { return; }
    if (encoded.length > 32768 || new TextEncoder().encode(encoded).length > 32768) return;
    deliver(target.token, { type: 'rtc_signal', fromSeat: actor.seat, fromEpoch, toEpoch, signal });
  }

  let seats = []; // [{ seat, kind: 'human'|'bot'|'agent', name, token, connected, avatar, takeover }]
  let roomStamps = [];
  let reactionPassed = new Set();
  let reactionEndsAt = 0;
  let reactionTimer = null;
  let botTimer = null;
  let eventMeta = new Map(); // event.num -> structured public/private metadata for personalized log text

  const notify = viewer => { if (typeof onBroadcast === 'function') onBroadcast(viewer); };
  const stopReactionTimer = () => {
    cancelAI();
    if (reactionTimer !== null) { clearTimer?.(reactionTimer); reactionTimer = null; }
    reactionEndsAt = 0;
  };
  const stopBotTimer = () => {
    if (botTimer !== null) { clearTimer?.(botTimer); botTimer = null; }
  };
  const stopRoundTimers = () => {
    cancelAI();
    speech = null;
    stopReactionTimer();
    stopBotTimer();
  };
  const stopAllTimers = () => {
    stopRoundTimers();
    for (const key of grace.keys()) cancelGrace(key);
  };

  function seatByToken(token) {
    return token ? seats.find(s => s.token === token) || null : null;
  }

  function findFreeHumanSlot() {
    if (phase === 'lobby') {
      return seats.length < 8 ? seats.length : -1;
    }
    return -1;
  }

  function join({ name: rawName, token, isAgent = false } = {}) {
    // 1. Reconnect existing token
    const existing = seatByToken(token);
    if (existing) {
      const wasJoined = existing.connected && voicePeers.delete(token);
      cancelGrace(token);
      existing.connected = true;
      existing.left = false;
      existing.connId = ++nextConnId;
      if (!hostToken) hostToken = token;
      if (rawName && phase === 'lobby') existing.name = sanitizeName(rawName, existing.name);
      return { ok: true, connId: existing.connId, token: existing.token, seat: existing.seat, host: existing.token === hostToken, reconnected: true, wasJoined };
    }
    if (phase !== 'lobby') {
      return { ok: false, error: '牌局已开始，暂不支持中途加入。请等待下一局或用原设备重连。' };
    }
    if (seats.length >= 8) {
      return { ok: false, error: '房间已满（最多 8 人）。' };
    }
    const idx = findFreeHumanSlot();
    const newToken = randomToken();
    const nickname = sanitizeName(rawName, (isAgent ? 'Agent ' : '玩家 ') + (idx + 1));
    const entry = {
      seat: idx,
      kind: isAgent ? 'agent' : 'human',
      name: nickname,
      connId: ++nextConnId,
      token: newToken,
      connected: true,
      avatar: idx % 8,
      takeover: false
    };
    seats.push(entry);
    if (!hostToken) hostToken = newToken;
    if (seats.length > maxSeats) maxSeats = seats.length;
    return { ok: true, connId: entry.connId, token: newToken, seat: idx, host: newToken === hostToken, reconnected: false };
  }

  function leave(token, connId, { explicitLeave = false } = {}) {
    const entry = seatByToken(token);
    if (!entry?.connected || entry.connId !== connId) return;
    const wasJoined = (explicitLeave || !scheduleTimer) && voicePeers.delete(token);
    entry.connected = false;
    entry.left = explicitLeave;
    scheduleDeparture(entry, explicitLeave);
    notify();
    return wasJoined;
  }

  function scheduleDeparture(entry, explicitLeave = false) {
    const { token, connId } = entry;
    const expire = () => {
      if (entry.connected || entry.connId !== connId || !seats.includes(entry)) return;
      grace.delete(token);
      voicePeers.delete(token);
      if (hostToken === token) {
        const order = seats.slice(entry.seat + 1).concat(seats.slice(0, entry.seat));
        const online = order.filter(s => s.connected && s.token);
        hostToken = (online.find(s => s.kind === 'human') || online[0])?.token ?? null;
      }
      if (phase === 'lobby') {
        if (entry.seat !== seats.length - 1) seatRevision++;
        seats = seats.filter(s => s !== entry);
        seats.forEach((s, i) => { s.seat = i; s.avatar = i % 8; });
      }
    };
    if (explicitLeave || !scheduleTimer) return expire();
    if (phase === 'lobby' || token === hostToken || voicePeers.has(token)) {
      grace.set(token, scheduleTimer(() => { expire(); notify(); }, 5000));
    }
  }

  function isHostOnline(token) {
    return !!token && token === hostToken && seatByToken(token)?.connected;
  }

  function configure(token, opts = {}) {
    if (!isHostOnline(token) || phase !== 'lobby') return { ok: false, error: '仅房主可在大厅修改设置。' };
    if (Number.isInteger(opts.maxSeats)) {
      maxSeats = Math.max(Math.max(2, seats.length), Math.min(8, opts.maxSeats));
    }
    if (typeof opts.fillBots === 'boolean') fillBots = opts.fillBots;
    notify();
    return { ok: true };
  }

  function toggleTakeover(token, targetLocalSeat) {
    const actor = seatByToken(token);
    if (!actor?.connected || phase !== 'play' || !g) return { ok: false, error: '当前不可切换托管。' };
    const n = seats.length;
    const globalSeat = (Number(targetLocalSeat) + actor.seat) % n;
    const target = seats[globalSeat];
    if (!target || target.kind === 'bot') return { ok: false, error: '无效席位。' };
    if (!isHostOnline(token) && token !== target.token) return { ok: false, error: '仅房主或本人可切换托管。' };
    target.takeover = !target.takeover;
    scheduleNext();
    notify();
    return { ok: true, takeover: target.takeover };
  }

  function isBotControlled(seatIdx) {
    const s = seats[seatIdx];
    return !s || s.kind === 'bot' || s.takeover;
  }

  function buildPlayerNames() {
    return seats.map(s => s.name);
  }

  function start(token, selected = null) {
    if (!isHostOnline(token)) return { ok: false, error: '只有房主可以开始游戏。' };
    if (phase !== 'lobby' && g?.s.phase !== 'end') return { ok: false, error: '牌局进行中，不能重新开始。' };
    const humanSeats = seats.filter(s => s.kind !== 'bot' && s.connected);
    const targetCount = fillBots ? Math.max(2, Math.min(8, Math.max(maxSeats, humanSeats.length))) : humanSeats.length;
    if (targetCount < 2) return { ok: false, error: '至少需要 2 位玩家（或开启电脑补位）。' };

    stopAllTimers();
    // Rebuild active seats array: keep humans first, fill remaining with bots
    if (humanSeats.some((s, i) => s.seat !== i)) seatRevision++;
    const finalSeats = humanSeats.map((s, i) => ({ ...s, seat: i, avatar: i % 8, takeover: false }));
    const usedNames = new Set(finalSeats.map(s => s.name));
    let botCursor = 0;
    while (finalSeats.length < targetCount) {
      let bn = BOT_NAMES[botCursor % BOT_NAMES.length];
      botCursor++;
      if (usedNames.has(bn)) bn = bn + (finalSeats.length + 1);
      usedNames.add(bn);
      const idx = finalSeats.length;
      finalSeats.push({
        seat: idx,
        kind: 'bot',
        name: bn,
        token: null,
        connected: true,
        avatar: idx % 8,
        takeover: false
      });
    }
    for (const s of seats) if (!s.connected) voicePeers.delete(s.token);
    seats = finalSeats;
    maxSeats = seats.length;
    g = game(seats.length, rng);
    model = ai?.status().available && brain.models.includes(selected) ? selected : null;
    roles = brain.assign(seats.length, Math.random, seats.filter(p => p.kind === 'bot').map(p => p.seat));
    chat = brain.createChat();
    budget = brain.roundBudget;
    roundKey = 'room-' + randomToken();
    // Patch real player nicknames into engine state
    g.s.p.forEach((p, i) => {
      p.name = seats[i].name;
      p.defusedCount = p.nopeCount = 0;
    });
    roomStamps = seats.map(() => new Set());
    roundId++;
    phase = 'play';
    reactionPassed = new Set();
    eventMeta = new Map();
    if (g.s.event) {
      eventMeta.set(g.s.event.num, { kind: 'deal', n: seats.length, bombs: seats.length - 1 });
    }
    scheduleNext();
    notify();
    return { ok: true };
  }

  function backToLobby(token) {
    if (!isHostOnline(token)) return { ok: false, error: '只有房主可以返回房间大厅。' };
    if (phase !== 'lobby' && g?.s.phase !== 'end') {
      return { ok: false, error: '对局进行中，结束后才能返回房间大厅。' };
    }
    stopRoundTimers();
    g = null;
    roomStamps = [];
    eventMeta.clear();
    phase = 'lobby';
    // Existing departure timers observe the new phase and keep their original deadline.
    seats = seats.filter(s => s.kind !== 'bot' && !s.left);
    if (seats.some((s, i) => s.seat !== i)) seatRevision++;
    for (const entry of seats.slice()) if (!entry.connected && !grace.has(entry.token)) scheduleDeparture(entry);
    seats.forEach((s, i) => { s.seat = i; s.avatar = i % 8; s.takeover = false; });
    notify();
    return { ok: true };
  }

  // Record semantic metadata so each seat sees personalized, leak-free Chinese text
  function handIds() {
    return new Set(g.s.p[g.s.actor].h.map(c => c.id));
  }

  function captureEventMeta(prevSerial, beforePending, beforeHand, depth) {
    if (!g || g.s.serial === prevSerial) return;
    const e = g.s.event;
    if (!e) return;
    brain.remember(g.s, beforePending, depth);
    if (e.mode === 'defuse') {
      g.s.p[e.who].defusedCount++;
      roomStamps[e.who].add('save');
    }
    if (e.mode === 'steal' || e.mode === 'reclaim') roomStamps[e.who].add('combo');
    if (g.s.winner !== null) {
      roomStamps[g.s.winner].add('last');
      ai?.recordOutcome?.(roundKey, [...g.s.dead, g.s.winner], g.s.winner);
    }
    if (e.mode === 'nope') g.s.p[e.who].nopeCount++;
    const q = g.s.pending || beforePending;
    // The active player receives all three kinds of transfers, including gifts.
    const recipient = e.mode === 'gift' ? q?.source : e.who;
    const gained = ['draw', 'gift', 'steal'].includes(e.mode)
      ? g.s.p[recipient].h.find(c => !beforeHand.has(c.id)) : null;
    eventMeta.set(e.num, {
      mode: e.mode,
      who: e.who,
      faces: e.faces ? e.faces.slice() : [],
      privateType: gained?.type || e.privateType || null,
      source: q?.source ?? null,
      target: q?.target ?? null,
      key: q?.key ?? null,
      title: q?.title ?? null,
      wanted: q?.wanted ?? null,
      negated: !!q?.negated,
      dir: g.s.dir, remaining: g.s.deck.length,
      due: g.s.due,
      topLen: q?.top?.length ?? (g.s.p[e.who]?.known?.length || 3),
      rawText: e.text
    });
  }

  function formatEventForViewer(e, viewerSeat) {
    const m = eventMeta.get(e.num);
    const whoName = idx => (idx === viewerSeat ? '你' : (seats[idx]?.name || ('玩家' + (idx + 1))));
    if (!m) return whoName(e.who) + '已行动';
    if (m.kind === 'deal') return m.n + ' 人入座，' + m.bombs + ' 张炸弹已混入牌库';
    const actor = whoName(m.who);
    const tgt = m.target != null ? whoName(m.target) : '';
    const src = m.source != null ? whoName(m.source) : '';
    switch (m.mode) {
      case 'play': {
        const eff = m.key === 'triple' && m.wanted ? '，要「' + name(m.wanted) + '」' : '';
        return actor + (m.target != null ? '对' + tgt : '') + '打出「' + (m.title || name(m.key)) + '」' + eff;
      }
      case 'nope':
        return actor + (m.negated ? '用「否决」拦下「' + m.title + '」' : '用「否决」恢复「' + m.title + '」');
      case 'cancel':
        return actor + '的「' + m.title + '」被否决拦下';
      case 'attack':
        return actor + '要连打 ' + m.due + ' 个回合';
      case 'peek':
        return actor + '看了顶部 ' + m.topLen + ' 张牌';
      case 'arrange':
        return actor + '正在重排顶部的牌';
      case 'arranged':
        return actor + '已重新排好顶部 ' + m.topLen + ' 张';
      case 'reverse': return actor + '打出「反转」，方向改为' + (m.dir === 1 ? '顺' : '逆') + '时针！';
      case 'swap_tb': return actor + '施展「乾坤颠倒」，' + (m.remaining < 2 ? '牌序不变' : '牌顶与牌底已对调！');
      case 'swap_hand': return actor + '与' + tgt + '互换了全部手牌！';
      case 'catomic': return actor + '发动「聚雷术」，所有炸弹已齐聚牌顶！';
      case 'shuffle':
        return actor + '洗乱了牌库';
      case 'offer':
        return actor + '要选一张牌给' + src;
      case 'reclaim-ready':
        return actor + '可从弃牌堆拿回一张牌';
      case 'reclaim':
        return actor + '从弃牌堆拿回「' + name(m.faces[0]) + '」';
      case 'steal': {
        const visible = m.who === viewerSeat || m.target === viewerSeat;
        const cardName = visible && m.privateType ? '「' + name(m.privateType) + '」' : '一张牌';
        return actor + '从' + tgt + '拿到' + cardName;
      }
      case 'gift': {
        const visible = m.who === viewerSeat || m.source === viewerSeat;
        const cardName = visible && m.privateType ? '「' + name(m.privateType) + '」' : '一张牌';
        return actor + '给了' + src + cardName;
      }
      case 'draw': {
        const fromBottom = m.rawText.includes('底部');
        if (m.who === viewerSeat && m.privateType) {
          return '你' + (fromBottom ? '从底部摸到' : '摸到') + '「' + name(m.privateType) + '」';
        }
        return actor + (fromBottom ? '从底部摸了一张牌' : '摸了一张牌');
      }
      case 'defuse': {
        const fromBottom = m.rawText.includes('底部');
        return actor + (fromBottom ? '从底部摸到' : '摸到') + '炸弹，被迫消耗 1 张泻火！';
      }
      case 'out': {
        const fromBottom = m.rawText.includes('底部');
        return actor + (fromBottom ? '从底部摸到' : '摸到') + '炸弹，出局了！';
      }
      case 'insert':
        return actor + '已将炸弹藏回牌库';
      default: {
        // Fallback: replace engine default names with real names cleanly
        if (m.key === 'skip') return actor + '跳过一个回合';
        if (m.key === 'triple' && m.wanted) return tgt + '没有「' + name(m.wanted) + '」，落空！';
        if (m.target != null && m.rawText.includes('已没有手牌')) return tgt + '已没有手牌';
        return actor + '已行动';
      }
    }
  }

  // Eligible humans who can still react with a Nope during current reaction window
  function eligibleReactionHumans() {
    if (!g || g.s.phase !== 'reaction' || now() >= reactionEndsAt) return [];
    const q = g.s.pending;
    const lastActor = q.chain.length ? q.chain[q.chain.length - 1] : q.source;
    const out = [];
    for (let i = 0; i < seats.length; i++) {
      if (i === lastActor || !g.s.p[i].alive) continue;
      if (isBotControlled(i)) continue;
      if (reactionPassed.has(i)) continue;
      if (g.s.p[i].h.some(c => c.type === 'nope')) out.push(i);
    }
    return out;
  }

  function resolveReactionNow() {
    if (!g || g.s.phase !== 'reaction') return;
    stopReactionTimer();
    const prevSerial = g.s.serial;
    const beforeHand = handIds();
    const beforePending = g.s.pending;
    // Fast-forward engine cursor to end of order so g.resolve() succeeds
    g.s.pending.cursor = g.s.pending.order.length;
    g.resolve();
    const counter = beforePending.chain.at(-1);
    if (counter != null) roomStamps[counter].add('counter');
    captureEventMeta(prevSerial, beforePending, beforeHand);
    reactionPassed = new Set();
    scheduleNext();
    notify();
  }

  function applyNopeFromSeat(seatIdx, quip) {
    if (!g || g.s.phase !== 'reaction') return false;
    const q = g.s.pending;
    const lastActor = q.chain.length ? q.chain[q.chain.length - 1] : q.source;
    if (seatIdx === lastActor || !g.s.p[seatIdx].alive) return false;
    if (!g.s.p[seatIdx].h.some(c => c.type === 'nope')) return false;
    const prevSerial = g.s.serial;
    const beforeHand = handIds();
    const beforePending = q;
    // Position seatIdx as current responder so engine.react validates cleanly
    q.order = [seatIdx];
    q.cursor = 0;
    const ok = g.react(seatIdx, true);
    if (!ok) return false;
    captureEventMeta(prevSerial, beforePending, beforeHand);
    reactionPassed = new Set();
    if (quip) {
      const text = chat.say(seatIdx, seats[seatIdx].name, 'nope', quip, now());
      if (text) speech = { seat: seatIdx, text, id: ++speechId, until: now() + 2600 };
    }
    openReactionWindow(true);
    notify();
    return true;
  }

  function openReactionWindow(isCounter = false) {
    stopReactionTimer();
    if (!g || g.s.phase !== 'reaction') return;
    const windowId = ++reactionId;
    const botsWithNope = [];
    const q = g.s.pending;
    const lastActor = q.chain.length ? q.chain[q.chain.length - 1] : q.source;
    for (let i = 0; i < seats.length; i++) {
      if (i === lastActor || !g.s.p[i].alive || !isBotControlled(i)) continue;
      if (g.s.p[i].h.some(c => c.type === 'nope')) botsWithNope.push(i);
    }

    // Bots evaluate whether to nope right away (with a brief natural beat)
    const botWantsNope = botsWithNope.find(p => {
      const stop = q.target === p || (q.key === 'shuffle' && g.s.p[p].known[0]?.type !== 'bomb' && g.s.p[p].known.length);
      const intends = q.negated ? (q.source === p && rng() < .75) : (stop && rng() < .72);
      return intends;
    });

    // Public duration depends only on visible participants, never their cards.
    const multiplayer = seats.some((seat, i) => i !== lastActor && g.s.p[i].alive && !isBotControlled(i));
    const ms = multiplayer ? (isCounter ? COUNTER_REACTION_MS : REACTION_MS) : 620;
    reactionEndsAt = now() + ms;
    const candidate = botsWithNope.find(i => seats[i].kind === 'bot');
    let decision;
    if (candidate !== undefined) askBot(candidate)?.then(action => { decision = action; });
    reactionTimer = scheduleTimer?.(() => {
      if (reactionId !== windowId || g?.s.phase !== 'reaction') return;
      reactionTimer = null;
      let veto = botWantsNope, quip;
      if (model && decision) {
        if (decision.args[1]) {
          veto = candidate;
          quip = decision.quip;
        } else if (veto === candidate) veto = undefined;
      }
      if (veto !== undefined && isBotControlled(veto) && applyNopeFromSeat(veto, quip)) return;
      resolveReactionNow();
    }, ms) ?? null;
  }

  function cardValue(c) {
    return { defuse: 20, reverse: 7, catomic: 8, swap_hand: 6, swap_tb: 4, attack: 9, target: 9, skip: 7, nope: 7, alter: 6, bottom: 4, shuffle: 4, future: 4, favor: 3, wild: 3 }[c.type] || 1;
  }

  function performBotStep(action) {
    if (!g || phase !== 'play' || g.s.phase === 'end') return false;
    const s = g.s;
    if (s.phase === 'reaction') return false; // handled by reaction window
    const actingSeat = s.phase === 'favor' ? s.pending.target : s.actor;
    if (!isBotControlled(actingSeat)) return false;

    const prevSerial = s.serial;
    const beforeHand = handIds();
    const beforePending = s.pending;
    const h = s.p[actingSeat].h;
    const pick = xs => xs[Math.floor(rng() * xs.length)];
    let depth;
    const finishStep = () => {
      captureEventMeta(prevSerial, beforePending, beforeHand, seats[actingSeat].kind === 'bot' ? depth : undefined);
      if (g.s.phase === 'reaction') openReactionWindow(false);
      else scheduleNext();
      notify();
      return true;
    };
    if (action?.method === 'insert') depth = action.args[0];
    if (action && g[action.method](...action.args)) return finishStep();
    let ok = false;
    if (s.phase === 'defuse') {
      depth = brain.ruleDepth(s, rng);
      ok = g.insert(depth);
    } else if (s.phase === 'reclaim') {
      const best = g.reclaimOptions().sort((a, b) => cardValue(b) - cardValue(a))[0];
      ok = best ? g.reclaim(best.id) : false;
    } else if (s.phase === 'favor') {
      const worst = [...h].sort((a, b) => cardValue(a) - cardValue(b))[0];
      ok = worst ? g.gift(worst.id) : false;
    } else if (s.phase === 'alter') {
      const top = [...s.pending.top].sort((a, b) => (b.type === 'bomb' ? -50 : cardValue(b)) - (a.type === 'bomb' ? -50 : cardValue(a)));
      if (s.due === 1 && top.length === 3 && top[2].type === 'bomb') [top[1], top[2]] = [top[2], top[1]];
      ok = g.alter(top.map(c => c.id));
    } else if (s.phase === 'turn') {
      const has = type => h.find(c => c.type === type);
      const known = s.p[actingSeat].known[0]?.type;
      const risk = (g.alive() - 1) / Math.max(1, s.deck.length);
      const hazard = known === 'bomb';
      const exposed = !has('defuse');
      const danger = hazard || (!known && risk > .29 && exposed) || (s.attacked && s.due > 1);
      const single = (k, t = null) => { const c = has(k); return c ? g.play([c.id], t) : false; };
      const aims = g.targets('target');

      if (s.fiveEnabled && exposed && h.length >= 5 && g.reclaimOptions().some(c => c.type === 'defuse')) {
        const candidates = [...new Map([...h].sort((a, b) => cardValue(b) - cardValue(a)).map(c => [c.type, c])).values()].sort((a, b) => cardValue(a) - cardValue(b)).slice(0, 5);
        if (candidates.length === 5) ok = g.play(candidates.map(c => c.id));
      }
      if (!ok && danger) {
        ok = (aims.length && single('target', pick(aims))) || single('attack') || single('skip') || single('reverse') || single('catomic') ||
          (hazard && s.deck.length > 1 && (single('swap_tb') || single('bottom'))) || single('alter') || single('shuffle');
      }
      if (!ok && exposed && has('swap_hand')) {
        const rich = aims.sort((a,b) => s.p[b].h.length - s.p[a].h.length)[0];
        if (s.p[rich].h.length >= h.length) ok = single('swap_hand', rich);
      }
      if (!ok && !known && (risk > .20 || exposed || rng() < .16)) {
        ok = single('alter') || single('future');
      }
      if (!ok) {
        const others = g.targets('favor');
        if (others.length) {
          const t = pick(others);
          const sets = cats.map(k => h.filter(c => c.type === k).concat(h.filter(c => c.type === 'wild'))).sort((a, b) => b.length - a.length);
          const best = sets[0] || [];
          if (best.length >= 3 && (exposed || rng() < .55)) ok = g.play(best.slice(0, 3).map(c => c.id), t, 'defuse');
          else if (best.length >= 2 && (h.length > 6 || exposed || rng() < .25)) ok = g.play(best.slice(0, 2).map(c => c.id), t);
          else if ((exposed || rng() < .18)) ok = single('favor', t);
        }
      }
      if (!ok && !known && rng() < .09 && aims.length) ok = single('target', pick(aims)) || single('attack');
      if (!ok && !known && rng() < .1) ok = single('bottom');
      if (!ok) ok = g.draw();
    }

    return ok && finishStep();
  }

  function scheduleNext() {
    stopBotTimer();
    if (!g || phase !== 'play' || g.s.phase === 'end') return;
    if (g.s.phase === 'reaction') {
      if (!reactionEndsAt) openReactionWindow(false);
      return;
    }
    const actingSeat = g.s.phase === 'favor' ? g.s.pending.target : g.s.actor;
    if (isBotControlled(actingSeat) && scheduleTimer) {
      const table = g, serial = g.s.serial;
      const decision = askBot(actingSeat);
      botTimer = scheduleTimer(() => {
        botTimer = null;
        if (!decision) return performBotStep();
        decision.then(action => {
          if (g === table && g.s.serial === serial && phase === 'play') performBotStep(model ? action : null);
        });
      }, decision ? Math.min(BOT_BEAT_MS, 320) : BOT_BEAT_MS);
    }
  }

  function act(token, payload = {}) {
    const entry = seatByToken(token);
    if (!entry?.connected || phase !== 'play' || !g || g.s.phase === 'end') {
      return { ok: false, error: '当前不可操作。' };
    }
    const mySeat = entry.seat;
    const n = seats.length;
    const s = g.s;
    const prevSerial = s.serial;
    const beforeHand = handIds();
    const beforePending = s.pending;
    const toGlobal = localIdx => (localIdx === null || localIdx === undefined ? null : (Number(localIdx) + mySeat) % n);

    let ok = false;
    switch (payload.action) {
      case 'play': {
        if (s.phase !== 'turn' || s.actor !== mySeat) return { ok: false, error: '还没轮到你出牌。' };
        const ids = Array.isArray(payload.ids) ? payload.ids.map(Number) : [];
        const target = toGlobal(payload.target);
        ok = g.play(ids, target, payload.wanted || null);
        if (ok) {
          captureEventMeta(prevSerial, beforePending, beforeHand);
          reactionPassed = new Set();
          openReactionWindow(false);
          notify();
          return { ok: true };
        }
        return { ok: false, error: '这张牌或组合此刻不能出。' };
      }
      case 'draw': {
        if (s.phase !== 'turn' || s.actor !== mySeat) return { ok: false, error: '还没轮到你摸牌。' };
        ok = g.draw();
        break;
      }
      case 'react': {
        if (s.phase !== 'reaction') return { ok: false, error: '当前不在拦截阶段。' };
        if (!Number.isInteger(payload.reactionId) || payload.reactionId !== reactionId ||
            now() >= reactionEndsAt || !eligibleReactionHumans().includes(mySeat)) {
          return { ok: false, error: '拦截窗口已失效或你不能响应。' };
        }
        if (payload.stop) {
          ok = applyNopeFromSeat(mySeat);
          return ok ? { ok: true } : { ok: false, error: '当前不能打出否决。' };
        }
        reactionPassed.add(mySeat);
        // Only the passer should see this update. A broadcast would reveal a nope.
        notify(token);
        return { ok: true };
      }
      case 'give': {
        if (s.phase !== 'favor' || s.pending.target !== mySeat) return { ok: false, error: '当前不需要你交牌。' };
        ok = g.gift(Number(payload.cardId));
        break;
      }
      case 'reorder': {
        if (s.phase !== 'alter' || s.actor !== mySeat) return { ok: false, error: '当前不能重排牌顶。' };
        ok = g.alter(Array.isArray(payload.order) ? payload.order.map(Number) : []);
        break;
      }
      case 'hide': {
        if (s.phase !== 'defuse' || s.actor !== mySeat) return { ok: false, error: '当前不能藏炸弹。' };
        ok = g.insert(Number(payload.at));
        break;
      }
      case 'reclaim': {
        if (s.phase !== 'reclaim' || s.actor !== mySeat) return { ok: false, error: '当前不能从弃牌堆取牌。' };
        ok = g.reclaim(Number(payload.discardId));
        break;
      }
      default:
        return { ok: false, error: '未知操作。' };
    }

    if (!ok) return { ok: false, error: '操作无效，请刷新后重试。' };
    captureEventMeta(prevSerial, beforePending, beforeHand);
    scheduleNext();
    notify();
    return { ok: true };
  }

  function emote(token, emoteId, deliver) {
    const sender = seatByToken(token);
    if (!sender?.connected || phase !== 'play' || !EMOTE_IDS.has(emoteId)) return false;
    if (!g || g.s.phase === 'end' || !g.s.p[sender.seat]?.alive) return false;
    const time = now();
    if (time - (sender.lastEmote ?? -Infinity) < 1500) return false;
    sender.lastEmote = time;
    chat.emote(sender.name, emoteId);
    const bot = seats.findIndex((p, i) => p.kind === 'bot' && g.s.p[i].alive);
    if (bot >= 0 && !pendingAI && g.s.phase !== 'reaction') askBot(bot, sender.name + '：' + brain.faces[emoteId]);
    for (const viewer of seats) {
      if (!viewer.connected || !viewer.token) continue;
      const seat = (sender.seat - viewer.seat + seats.length) % seats.length;
      deliver(viewer.token, { type: 'emote', seat, emoteId });
    }
    return true;
  }

  // Rotate & filter authoritative state strictly for `viewerToken` (zero info leak!)
  function snapshotFor(viewerToken) {
    const entry = seatByToken(viewerToken);
    if (!entry?.connected) return null;
    const mySeat = entry.seat;
    const isHost = !!viewerToken && viewerToken === hostToken;
    const roster = seats.map(s => ({
      seat: s.seat,
      name: s.name,
      kind: s.kind,
      connected: s.connected,
      avatar: s.avatar,
      takeover: !!s.takeover,
      isHost: !!s.token && s.token === hostToken,
      isMe: !!viewerToken && s.token === viewerToken
    }));

    if (phase !== 'play' || !g) {
      return {
        type: 'room', voicePeers: peers(), seatRevision,
        code,
        phase: 'lobby',
        maxSeats,
        fillBots,
        mySeat,
        isHost,
        roster,
        state: null
      };
    }

    const s = g.s;
    const n = s.n;
    const toLocal = idx => (idx === null || idx === undefined ? null : (idx - mySeat + n) % n);

    const rotatedPlayers = Array.from({ length: n }, (_, localIdx) => {
      const globalIdx = (localIdx + mySeat) % n;
      const p = s.p[globalIdx];
      const info = seats[globalIdx];
      const isMe = localIdx === 0;
      return {
        name: isMe ? '你' : p.name,
        displayName: p.name,
        pic: p.pic,
        avatar: info.avatar,
        kind: info.kind,
        connected: info.connected,
        takeover: !!info.takeover,
        alive: p.alive,
        defusedCount: p.defusedCount,
        nopeCount: p.nopeCount,
        h: isMe ? p.h.map(c => ({ id: c.id, type: c.type })) : p.h.map((_, k) => ({ id: -(globalIdx * 100 + k + 1), type: 'hidden' })),
        known: isMe ? p.known.map(c => ({ id: c.id, type: c.type })) : [],
        eliminated: []
      };
    });

    const mapEvent = e => {
      if (!e) return null;
      const meta = eventMeta.get(e.num);
      const victim = meta?.mode === 'steal' && meta.target === mySeat;
      return {
        ...(victim ? { face: meta.privateType } : {}),
        text: formatEventForViewer(e, mySeat),
        who: toLocal(e.who),
        mode: e.mode,
        faces: e.faces ? e.faces.slice() : [],
        num: e.num,
        turn: e.turn
      };
    };

    let filteredPending = null;
    if (s.pending) {
      if (s.phase === 'reaction') {
        const canReact = eligibleReactionHumans().includes(mySeat);
        filteredPending = {
          source: toLocal(s.pending.source),
          key: s.pending.key,
          title: s.pending.title,
          target: toLocal(s.pending.target),
          wanted: s.pending.wanted || null,
          negated: !!s.pending.negated,
          chain: s.pending.chain.map(toLocal),
          order: canReact ? [0] : [],
          cursor: 0,
          canReact
        };
      } else if (s.phase === 'alter') {
        filteredPending = {
          source: toLocal(s.pending.source),
          top: s.actor === mySeat ? s.pending.top.map(c => ({ id: c.id, type: c.type })) : []
        };
      } else if (s.phase === 'favor') {
        filteredPending = {
          source: toLocal(s.pending.source),
          target: toLocal(s.pending.target),
          key: 'favor',
          title: s.pending.title
        };
      } else if (s.phase === 'reclaim') {
        filteredPending = {
          source: toLocal(s.pending.source),
          paid: s.pending.paid.slice()
        };
      } else if (s.phase === 'defuse') {
        filteredPending = { bomb: { id: -999, type: 'bomb' } };
      }
    }

    const canReactNow = s.phase === 'reaction' && eligibleReactionHumans().includes(mySeat);
    const localState = {
      ...(s.phase === 'end' && ai?.roomTrace ? { aiTrace: ai.roomTrace(roundKey) } : {}),
      ...(speech && speech.until > now() ? { speech: { ...speech, seat: toLocal(speech.seat) } } : {}),
      roundId,
      reactionId,
      p: rotatedPlayers,
      deck: Array.from({ length: s.deck.length }, () => null),
      phase: s.phase,
      actor: toLocal(s.actor),
      due: s.due,
      dir: s.dir,
      attacked: s.attacked,
      turn: s.turn,
      discard: s.discard.map(c => ({ id: c.id, type: c.type })),
      log: s.log.slice(0, 80).map(mapEvent),
      dead: s.dead.map(toLocal),
      pending: filteredPending,
      event: mapEvent(s.event),
      serial: s.serial,
      face: mapEvent(s.face),
      winner: toLocal(s.winner),
      stamps: [...roomStamps[mySeat]],
      serverNow: now(),
      total: s.total,
      n,
      openingHand: s.openingHand,
      fiveEnabled: s.fiveEnabled,
      canReact: canReactNow,
      reactionEndsAt: s.phase === 'reaction' ? reactionEndsAt : 0
    };

    return {
      type: 'room', voicePeers: peers(), seatRevision,
      code,
      phase: 'play',
      maxSeats,
      fillBots,
      mySeat,
      isHost,
      roster,
      state: localState
    };
  }

  return {
    code,
    join,
    leave,
    configure, setBrain,
    toggleTakeover,
    start,
    backToLobby,
    act,
    emote,
    snapshotFor, peers, voiceState, signalTo,
    stopAllTimers,
    getMeta: () => ({ code, phase, maxSeats, players: seats.length, fillBots })
  };
}

// Both transports use one authenticated channel per token. Replaced sockets
// cannot receive broadcasts, issue commands or disconnect the current owner.
function createChannel(room) {
  const clients = new Map();
  function broadcastVoice() {
    const msg = { type: 'rtc_peers', peers: room.peers() };
    for (const client of clients.values()) client.send(msg);
  }
  function broadcast(viewer) {
    for (const [token, client] of clients) {
      if (viewer && viewer !== token) continue;
      const snapshot = room.snapshotFor(token);
      if (snapshot) client.send(snapshot);
    }
  }
  function connect(send) {
    const client = { send };
    let token, connId, closed = false;
    function close(explicitLeave = false) {
      if (closed) return;
      closed = true;
      if (clients.get(token) !== client) return;
      clients.delete(token);
      const wasJoined = room.leave(token, connId, { explicitLeave });
      if (wasJoined) broadcastVoice();
    }
    function receive(msg) {
      if (closed || !msg || typeof msg !== 'object') return;
      if (token && clients.get(token) !== client) return;
      if (msg.type === 'ping') return send({ type: 'pong', t: Date.now() });
      if (msg.type === 'join' && !token) {
        const r = room.join({ name: msg.name, token: msg.token, isAgent: !!msg.isAgent });
        if (!r.ok) return send({ type: 'error', message: r.error });
        token = r.token;
        connId = r.connId;
        const replaced = clients.get(token);
        replaced?.send({ type: 'rtc_reset' });
        clients.set(token, client);

        send({ type: 'joined', code: room.code, token, seat: r.seat, host: r.host });
        broadcast();
        if (r.wasJoined) broadcastVoice();
        return;
      }
      if (!token) return send({ type: 'error', message: '请先加入房间。' });
      let r;
      switch (msg.type) {
        case 'rtc_state':
          if (room.voiceState(token, msg)) broadcastVoice();
          return;
        case 'rtc_signal':
          room.signalTo(token, msg, (viewer, data) => clients.get(viewer)?.send(data));
          return;
        case 'emote':
          room.emote(token, msg.emoteId, (viewer, data) => clients.get(viewer)?.send(data));
          return;
        case 'leave': return close(true);
        case 'configure': r = room.configure(token, msg); break;
        case 'brain': r = room.setBrain(token, msg.model); break;
        case 'start': r = room.start(token, msg.aiModel); break;
        case 'backToLobby': r = room.backToLobby(token); break;
        case 'toggleTakeover': r = room.toggleTakeover(token, msg.seat); break;
        case 'act': r = room.act(token, msg); break;
        default: return;
      }
      if (!r.ok) send({ type: 'error', message: r.error });
    }
    return { receive, close: () => close(false) };
  }
  return { connect, broadcast, get size() { return clients.size; } };
}

module.exports = { createRoom, randomCode, createChannel, MAX_MESSAGE_BYTES };
