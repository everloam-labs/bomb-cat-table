'use strict';

function sanitizeName(raw, fallback) {
  const s = String(raw || '')
    .replace(/[\r\n\t<>]/g, '')
    .trim()
    .slice(0, 12);
  return s || fallback;
}

// Assign the display name once, before rotating any player views. Keep an
// existing suffix on reconnect even if another player has left in the meantime.
function uniqueName(name, seats, self) {
  const used = new Set(seats.filter((seat) => seat !== self).map((seat) => seat.name));
  if (!used.has(name)) return name;
  for (let num = 2; ; num++) {
    const suffix = '·' + num;
    const candidate = name.slice(0, 12 - suffix.length).replace(/[\uD800-\uDBFF]$/, '') + suffix;
    if (!used.has(candidate)) return candidate;
  }
}

function createMembers(room, { notify, scheduleTimer, clearTimer, scheduleNext }) {
  let nextConnId = 0;
  const grace = new Map();
  const cancelGrace = (token) => {
    if (grace.has(token)) clearTimer?.(grace.get(token));
    grace.delete(token);
  };

  function seatByToken(token) {
    return token ? room.seats.find((s) => s.token === token) || null : null;
  }

  function join({ name: rawName, token, isAgent = false, pairChoice = false } = {}) {
    // 1. Reconnect existing token
    const existing = seatByToken(token);
    if (room.retired || existing?.left)
      return { ok: false, error: '席位已失效，请让房主重新邀请。' };
    if (existing) {
      const wasJoined = existing.connected && room.voicePeers.delete(token);
      cancelGrace(token);
      existing.connected = true;
      existing.left = false;
      existing.pairChoice = pairChoice;
      if (room.game?.s.phase === 'steal' && room.game.s.actor === existing.seat) scheduleNext();
      existing.connId = ++nextConnId;
      if (!room.hostToken) room.hostToken = token;
      if (rawName && room.phase === 'lobby') {
        const name = sanitizeName(rawName, existing.name);
        if (name !== existing.requestedName) {
          existing.name = uniqueName(name, room.seats, existing);
          existing.requestedName = name;
        }
      }
      return {
        ok: true,
        connId: existing.connId,
        token: existing.token,
        seat: existing.seat,
        host: existing.token === room.hostToken,
        reconnected: true,
        wasJoined,
      };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, error: '牌局已开始，暂不支持中途加入。请等待下一局或用原设备重连。' };
    }
    if (room.seats.length >= 8) {
      return { ok: false, error: '房间已满（最多 8 人）。' };
    }
    const idx = room.seats.length;
    const newToken = globalThis.crypto.randomUUID();
    const nickname = sanitizeName(rawName, (isAgent ? 'Agent ' : '玩家 ') + (idx + 1));
    const entry = {
      seat: idx,
      kind: isAgent ? 'agent' : 'human',
      requestedName: nickname,
      pairChoice,
      name: uniqueName(nickname, room.seats),
      connId: ++nextConnId,
      token: newToken,
      connected: true,
      avatar: idx % 8,
      takeover: false,
    };
    room.seats.push(entry);
    if (!room.hostToken) room.hostToken = newToken;
    if (room.seats.length > room.maxSeats) room.maxSeats = room.seats.length;
    return {
      ok: true,
      connId: entry.connId,
      token: newToken,
      seat: idx,
      host: newToken === room.hostToken,
      reconnected: false,
    };
  }

  function leave(token, connId, { explicitLeave = false } = {}) {
    const entry = seatByToken(token);
    if (!entry?.connected || entry.connId !== connId) return;
    const wasJoined = (explicitLeave || !scheduleTimer) && room.voicePeers.delete(token);
    entry.connected = false;
    entry.left = explicitLeave;
    scheduleDeparture(entry, explicitLeave);
    const s = room.game?.s;
    if (explicitLeave && s && s.phase !== 'end' && s.p[entry.seat].alive) {
      entry.takeover = true;
      // Preserve a running reaction deadline and unrelated players' timers.
      const actor = s.phase === 'favor' ? s.pending.target : s.actor;
      if (!room.retired && actor === entry.seat && s.phase !== 'reaction') scheduleNext();
    }
    notify();
    return wasJoined;
  }

  function scheduleDeparture(entry, explicitLeave = false) {
    const { token, connId } = entry;
    const expire = () => {
      if (entry.connected || entry.connId !== connId || !room.seats.includes(entry)) return;
      grace.delete(token);
      room.voicePeers.delete(token);
      if (room.hostToken === token) {
        const order = room.seats.slice(entry.seat + 1).concat(room.seats.slice(0, entry.seat));
        const online = order.filter((s) => s.connected && s.token);
        room.hostToken = (online.find((s) => s.kind === 'human') || online[0])?.token ?? null;
      }
      if (room.phase === 'lobby') {
        if (entry.seat !== room.seats.length - 1) room.seatRevision++;
        room.seats = room.seats.filter((s) => s !== entry);
        room.seats.forEach((s, i) => {
          s.seat = i;
          s.avatar = i % 8;
        });
      }
      if (!room.seats.some((seat) => seat.token && !seat.left)) room.retired = true;
    };
    if (explicitLeave || !scheduleTimer) return expire();
    if (room.phase === 'lobby' || token === room.hostToken || room.voicePeers.has(token)) {
      grace.set(
        token,
        scheduleTimer(() => {
          expire();
          notify();
        }, 5000),
      );
    }
  }

  function isHostOnline(token) {
    return !!token && token === room.hostToken && seatByToken(token)?.connected;
  }

  function configure(token, opts = {}) {
    if (!isHostOnline(token) || room.phase !== 'lobby')
      return { ok: false, error: '仅房主可在大厅修改设置。' };
    if (Number.isInteger(opts.maxSeats)) {
      room.maxSeats = Math.max(Math.max(2, room.seats.length), Math.min(8, opts.maxSeats));
    }
    if (typeof opts.fillBots === 'boolean') room.fillBots = opts.fillBots;
    notify();
    return { ok: true };
  }

  function toggleTakeover(token, targetLocalSeat) {
    const actor = seatByToken(token);
    if (!actor?.connected || room.phase !== 'play' || !room.game)
      return { ok: false, error: '当前不可切换托管。' };
    const n = room.seats.length;
    const globalSeat = (Number(targetLocalSeat) + actor.seat) % n;
    const target = room.seats[globalSeat];
    if (!target || target.kind === 'bot') return { ok: false, error: '无效席位。' };
    if (target.left) return { ok: false, error: '玩家已离场，本局由电脑接管。' };
    if (!isHostOnline(token) && token !== target.token)
      return { ok: false, error: '仅房主或本人可切换托管。' };
    target.takeover = !target.takeover;
    scheduleNext();
    notify();
    return { ok: true, takeover: target.takeover };
  }

  function isBotControlled(seatIdx) {
    const s = room.seats[seatIdx];
    // Legacy players (including mid-choice reconnects) cannot confirm a slot.
    const legacyPick =
      room.game?.s.phase === 'steal' && room.game.s.actor === seatIdx && !s?.pairChoice;
    return !s || s.kind === 'bot' || s.takeover || legacyPick;
  }

  function resetSeats() {
    // Existing departure timers observe the new phase and keep their original deadline.
    room.seats = room.seats.filter((s) => s.kind !== 'bot' && !s.left);
    if (room.seats.some((s, i) => s.seat !== i)) room.seatRevision++;
    for (const entry of room.seats.slice())
      if (!entry.connected && !grace.has(entry.token)) scheduleDeparture(entry);
    room.seats.forEach((s, i) => {
      s.seat = i;
      s.avatar = i % 8;
      s.takeover = false;
    });
  }
  function stopDepartures() {
    for (const key of grace.keys()) cancelGrace(key);
  }
  return {
    join,
    leave,
    configure,
    toggleTakeover,
    isBotControlled,
    isHostOnline,
    seatByToken,
    resetSeats,
    stopDepartures,
  };
}
module.exports = { createMembers, uniqueName };
