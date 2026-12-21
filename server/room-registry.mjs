import roomCore from './room-core.cjs';

const { createRoom, createChannel, randomCode } = roomCore;
const idleLifetime = 2 * 60 * 60 * 1000;

export function createRegistry(ai) {
  const rooms = new Map();

  function open() {
    let code;
    do {
      code = randomCode();
    } while (rooms.has(code));
    const room = createRoom(code, {
      ai,
      scheduleTimer: setTimeout,
      clearTimer: clearTimeout,
      onBroadcast(viewer) {
        if (room.retired) {
          if (rooms.get(code) === entry) rooms.delete(code);
          return;
        }
        entry.lastActive = Date.now();
        entry.channel.broadcast(viewer);
      },
    });
    const entry = { room, channel: createChannel(room), lastActive: Date.now() };
    rooms.set(code, entry);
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
    channel: (code) => rooms.get(code.toUpperCase())?.channel,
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
