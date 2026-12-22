import type { Page, WebSocketRoute } from '@playwright/test';
import type { Card, Room } from '../../web/src/game/types';
import { expect } from './fixtures';

// Deliver actual rotated, masked snapshots, controlling just the transport
// and the reaction deadline to make every seat's observation reproducible.
export async function privateRoom(
  page: Page,
  seed: number,
  seat = 1,
  names = ['布丁', '花卷', '小九'],
) {
  const { createRoom } = require('../../server/room-core.cjs');
  const { rand } = require('../helpers.cjs');
  let resolve: () => void;
  const room = createRoom('ABCD', {
    rng: rand(seed),
    now: () => 1000,
    scheduleTimer: (cb: () => void) => (resolve = cb),
  });
  const seats = names.map((name) => room.join({ name }).token);
  const host = seats[0],
    viewer = seats[seat];
  room.configure(host, { maxSeats: seats.length, fillBots: false });
  room.start(host);
  const snapshot = (): Room => room.snapshotFor(viewer);
  let peer: WebSocketRoute;
  function broadcast() {
    const data = snapshot();
    expect(data.state!.deck.every((c) => c === null)).toBe(true);
    peer.send(JSON.stringify(data));
  }
  await page.routeWebSocket(/\/ws\?room=/, (route) => {
    peer = route;
    route.onMessage((msg) => {
      const m = JSON.parse(String(msg));
      if (m.type === 'join') {
        route.send(JSON.stringify({ type: 'joined', code: room.code, token: viewer }));
        broadcast();
      } else if (m.type === 'toggleTakeover') {
        expect(room.toggleTakeover(viewer, m.seat).ok).toBe(true);
        broadcast();
      } else if (m.type === 'act') {
        expect(room.act(viewer, m).ok).toBe(true);
        broadcast();
      }
    });
  });
  await page.goto('/?room=' + room.code);
  await page.locator('#joinRoomBtn').click();
  await expect(page.locator('#arena')).toBeVisible();
  function play(type: string, target?: number, count = 1) {
    const hand: Card[] = room.snapshotFor(host).state.p[0].h;
    const ids = hand
      .filter((c) => c.type === type)
      .slice(0, count)
      .map((c) => c.id);
    expect(ids).toHaveLength(count);
    expect(room.act(host, { action: 'play', ids, target }).ok).toBe(true);
    broadcast();
  }
  function resolvePlay() {
    resolve();
    broadcast();
  }
  return {
    snapshot,
    broadcast,
    play,
    resolvePlay,
    draw: (player = 0) => {
      expect(room.act(seats[player], { action: 'draw' }).ok).toBe(true);
      broadcast();
    },
    hide: (at = 0) => {
      expect(room.act(host, { action: 'hide', at }).ok).toBe(true);
      broadcast();
    },
    alter: () => {
      const top: Card[] = room.snapshotFor(host).state.pending.top;
      const order = top.map((c) => c.id).reverse();
      expect(room.act(host, { action: 'reorder', order }).ok).toBe(true);
      broadcast();
    },
    resolveAction: async (type: string, target?: number) => {
      play(type, target);
      await expect(page.locator('#centerPlay button [data-type="' + type + '"]')).toBeAttached();
      resolvePlay();
    },
  };
}
