import roomCore from './room-core.cjs';

const { createRoom, createChannel, randomCode } = roomCore;
const idleLifetime = 2 * 60 * 60 * 1000;

export function createRegistry(ai) {
  const rooms = new Map();

  function open(requested = '') {
    let code = requested
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
    if (!code) {
      do {
        code = randomCode();
      } while (rooms.has(code));
    }
    let entry = rooms.get(code);
    if (!entry) {
      const room = createRoom(code, {
        ai,
        scheduleTimer: setTimeout,
        clearTimer: clearTimeout,
        onBroadcast(viewer) {
          entry.lastActive = Date.now();
          entry.channel.broadcast(viewer);
        },
      });
      entry = { room, channel: createChannel(room) };
      rooms.set(code, entry);
    }
    entry.lastActive = Date.now();
    return entry;
  }

  const reaper = setInterval(
    () => {
      const cutoff = Date.now() - idleLifetime;
      for (const [code, entry] of rooms) {
        if (!entry.channel.size && entry.lastActive < cutoff) {
          entry.room.stopAllTimers();
          rooms.delete(code);
        }
      }
    },
    10 * 60 * 1000,
  ).unref();

  return {
    open,
    get: (code) => rooms.get(code.toUpperCase())?.room.getMeta(),
    get size() {
      return rooms.size;
    },
    close() {
      clearInterval(reaper);
      for (const { room } of rooms.values()) room.stopAllTimers();
      rooms.clear();
    },
  };
}
