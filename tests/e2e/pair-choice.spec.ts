import { dragAcross } from './touch';
import type { Page } from '@playwright/test';
import { expect, test, sessions, load, lastMoves, restore } from './fixtures';
import type { State } from '../../web/src/game/types';

const { name } = require('../../dist/engine.js');
const selected = (page: Page) => page.locator('#pairSpread [aria-pressed=true]');
const confirm = (page: Page) => page.getByRole('button', { name: '确认抽走' });
const slot = (page: Page, i: number) => page.locator('[data-pair-slot="' + i + '"]');

test('a solo blind pick may change and reload without taking a card or exposing it', async ({
  page,
}) => {
  const game = sessions.create(2, 22);
  const pair = game.s.p[0].h.filter((c) => c.type === 'soda');
  expect(
    game.play(
      pair.map((c) => c.id),
      1,
    ),
  ).toBe(true);
  await load(page, game);
  expect(game.advanceBots(true)).toBe(true);
  const count = game.s.p[1].h.length;
  await expect(page.locator('[data-pair-slot]')).toHaveCount(count);
  await expect(page.locator('#pairSpread [data-type]')).toHaveCount(0);
  await expect(confirm(page)).toBeDisabled();
  await expect(page.locator('#stock')).toBeDisabled();
  const firstBack = slot(page, 0).locator(':scope > span');
  const resting = (await firstBack.boundingBox())!;
  await slot(page, 0).tap();
  expect((await firstBack.boundingBox())!.y).toBeLessThan(resting.y - resting.height * 0.15);
  await expect(selected(page)).toHaveAttribute('data-pair-slot', '0');
  await expect(page.getByRole('button', { name: /上一张|下一张/ })).toHaveCount(0);
  await slot(page, 1).tap({ position: { x: 24, y: resting.height * 0.87 } });
  await expect(selected(page)).toHaveAttribute('data-pair-slot', '1');
  await page.reload();
  await expect(selected(page)).toHaveAttribute('data-pair-slot', '1');
  await expect(page.locator('#seat-1 [data-seat-count]')).toHaveText(String(count));
  await expect(page.locator('[data-hand-id]')).toHaveCount(2);
  await expect(page.getByRole('log')).not.toContainText('拿到');
  const outer = slot(page, count - 1);
  // The viewport changes before ResizeObserver has laid out the new fan.
  const resize = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() =>
        outer.evaluate((el) => {
          const row = el.parentElement!.getBoundingClientRect();
          const card = el.getBoundingClientRect();
          return Math.abs(
            row.right - parseFloat(getComputedStyle(el).width) / 2 - (card.x + card.width / 2),
          );
        }),
      )
      .toBeLessThan(1);
    return (await outer.boundingBox())!;
  };
  const desktop = await resize(900, 900);
  expect(desktop.x + desktop.width).toBeLessThan((await page.getByRole('log').boundingBox())!.x);
  const last = await resize(844, 390);
  const first = (await slot(page, 0).boundingBox())!;
  expect(first.x).toBeGreaterThan(0);
  expect(last.x + last.width).toBeLessThan(
    (await page.locator('.player-controls').boundingBox())!.x,
  );
  await dragAcross(
    page,
    { x: first.x + first.width / 2, y: first.y + first.height / 2 },
    { x: last.x + last.width / 2, y: last.y + last.height / 2 },
    12,
  );
  await expect(selected(page)).toHaveAttribute('data-pair-slot', String(count - 1));
  expect((await lastMoves(page)).filter((row) => row[0] === 'selectSteal')).toEqual([
    ['selectSteal', count - 1],
  ]);
  await confirm(page).tap();
  expect(game.selectSteal(count - 1) && game.steal(count - 1)).toBe(true);
  const card = game.s.p[0].h.at(-1)!;
  await expect(page.locator('#pairSpread,[data-flight=steal]')).toHaveCount(0);
  await expect(page.locator('#hand-' + card.id + ' [data-type]')).toHaveAttribute(
    'data-type',
    card.type,
  );
  await expect(page.locator('#seat-1 [data-seat-count]')).toHaveText(String(count - 1));
  await expect(page.locator('#draw')).toBeEnabled();
  await page.reload();
  expect((await lastMoves(page)).at(-1)).toEqual(['steal', count - 1]);
  await expect(page.locator('#hand-' + card.id)).toBeVisible();
});

test('a bot pauses on the exact card in my hand before taking it', async ({ page }) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.clock.pauseAt(now + 1000);
  await restore(page, 8, 'db');
  await page.clock.runFor(1100);
  await expect(page.locator('#hand [data-type]')).toHaveCount(0);
  const id = await selected(page).getAttribute('data-owner-id');
  expect(id).toBeTruthy();
  const type = await selected(page).locator('[data-type]').getAttribute('data-type');
  await expect(page.locator('#hintline')).toContainText(name(type));
  await expect(page.locator('[data-pair-slot]:enabled')).toHaveCount(0);
  await page.clock.runFor(850);
  await expect(page.locator('#hand-' + id)).toHaveCount(0);
  await expect(page.locator('#hand button')).not.toHaveCount(0);
  await expect(page.locator('#pairSpread')).toHaveCount(0);
  await expect(page.getByRole('log')).toContainText('拿到「' + name(type) + '」');
});

test('three room views share the lift and flight while only the owner moves a face-up hand', async ({
  page,
  context,
}) => {
  const { createRoom, createChannel } = require('../../server/room-core.cjs');
  const { makeClock, seeded } = require('../room-fixture.cjs');
  const clock = makeClock();
  const room = createRoom('PICK', {
    ...clock,
    rng: seeded(1),
    onBroadcast: (viewer?: string) => channel.broadcast(viewer),
  });
  const channel = createChannel(room);
  const tokens = ['布丁', '花卷', '小九'].map((name) => room.join({ name }).token);
  room.configure(tokens[0], { maxSeats: 3 });
  room.start(tokens[0]);
  const state = (i: number): State => room.snapshotFor(tokens[i]).state;
  const owner = await context.newPage();
  const observer = await context.newPage();
  const players = [page, owner, observer];
  await Promise.all(
    players.map(async (p, i) => {
      if (!i) await p.setViewportSize({ width: 1440, height: 900 });
      await p.emulateMedia({ reducedMotion: 'no-preference' });
      await p.routeWebSocket(/\/ws\?room=/, (route) => {
        const peer = channel.connect((data: unknown) => route.send(JSON.stringify(data)));
        route.onMessage((raw) => {
          const msg = JSON.parse(String(raw));
          peer.receive(msg.type === 'join' ? { ...msg, token: tokens[i] } : msg);
        });
        route.onClose(() => peer.close());
      });
      await p.goto('/?room=' + room.code);
      await p.locator('#joinRoomBtn').click();
      await expect(p.locator('#arena')).toBeVisible();
    }),
  );
  const pair = page.locator('#hand button:has([data-type=leaf])');
  await pair.first().click();
  await pair.last().click();
  await page.locator('#play').click();
  await page.locator('#seat-1').click();
  await page.locator('#play').click();
  await expect.poll(() => state(0).phase).toBe('reaction');
  await expect(page.locator('#pairSpread')).toHaveCount(0);
  expect(clock.flushOne()).toBe(true);
  const initial = state(1).p[0].h;
  for (const p of players) {
    await expect(p.locator('[data-pair-slot]')).toHaveCount(initial.length);
    await expect(p.locator('#pairSpread [data-type]')).toHaveCount(
      p === owner ? initial.length : 0,
    );
    await expect(p.locator('[data-owner-id]')).toHaveCount(p === owner ? initial.length : 0);
    if (p !== page) await expect(p.locator('[data-pair-slot]:enabled')).toHaveCount(0);
  }
  const order = state(1).pending!.ownerIds!;
  const faces = () =>
    owner
      .locator('#pairSpread [data-owner-id]')
      .evaluateAll((els) =>
        els.map((el) => [
          Number(el.getAttribute('data-owner-id')),
          el.querySelector('[data-type]')?.getAttribute('data-type'),
        ]),
      );
  const expected = order.map((id) => [id, initial.find((c) => c.id === id)!.type]);
  expect(await faces()).toEqual(expected);
  await expect(
    owner.locator('#hand button,#hand [data-type],#pairSpread img[src="/art/back.svg"]'),
  ).toHaveCount(0);
  await expect(confirm(page)).toBeDisabled();
  for (const index of [0, 2, 1]) {
    await slot(page, index).click();
    for (const p of players)
      await expect(selected(p)).toHaveAttribute('data-pair-slot', String(index));
    const id = state(1).pending!.selectedId!;
    const card = initial.find((c) => c.id === id)!;
    expect(state(1).p[0].h).toEqual(initial);
    expect(await faces()).toEqual(expected);
    await expect(selected(owner)).toHaveAttribute('data-owner-id', String(id));
    await expect(selected(owner).locator('[data-type]')).toHaveAttribute('data-type', card.type);
    await expect(owner.locator('#hintline')).toContainText(name(card.type));
    for (const p of [page, observer]) {
      await expect(p.locator('#pairSpread [data-type]')).toHaveCount(0);
      await expect(p.locator('#hintline')).not.toContainText(name(card.type));
    }
  }
  const id = state(1).pending!.selectedId!;
  const card = initial.find((c) => c.id === id)!;
  await expect(observer.locator('#current')).toContainText(/布丁.*花卷/);
  await page.reload();
  await expect(selected(page)).toHaveAttribute('data-pair-slot', '1');
  expect(state(1).pending!.selectedId).toBe(id);
  await expect.poll(async () => (await slot(page, 0).boundingBox())!.width).toBeGreaterThan(110);
  await Promise.all(
    players.map((p) =>
      p.evaluate(() => {
        const center = (el: Element) => {
          const box = el.getBoundingClientRect();
          return [box.x + box.width / 2, box.y + box.height / 2];
        };
        const observer = new MutationObserver(() => {
          const flight = document.querySelector('[data-flight=steal]');
          if (!flight) return;
          observer.disconnect();
          const spot = document.querySelector('#pairSpread [aria-pressed=true] > span')!;
          document.body.dataset.handoff = JSON.stringify({
            from: center(spot),
            returning: [
              ...document.querySelectorAll(
                '#pairSpread [data-owner-id][aria-pressed=false] [data-type]',
              ),
            ].map((el) => el.getAttribute('data-type')),
            rail: document.querySelectorAll('#hand [data-type]').length,
            start: center(flight),
            face: flight.querySelector('[data-type]')?.getAttribute('data-type'),
            back: !!flight.querySelector('img[src="/art/back.svg"]'),
          });
        });
        observer.observe(document.body, { childList: true, subtree: true });
      }),
    ),
  );
  await confirm(page).click();
  for (const p of players) {
    await expect(p.locator('body')).toHaveAttribute('data-handoff', /from/);
    const handoff = JSON.parse((await p.locator('body').getAttribute('data-handoff'))!);
    expect(handoff.face).toBe(p === owner ? card.type : undefined);
    expect(handoff.back).toBe(p !== owner);
    if (p === owner) {
      expect(handoff.rail).toBe(0);
      expect(handoff.returning).toEqual(
        expected.filter(([key]) => key !== id).map(([, type]) => type),
      );
    } else expect(handoff.returning).toEqual([]);
    expect(
      Math.hypot(handoff.start[0] - handoff.from[0], handoff.start[1] - handoff.from[1]),
    ).toBeLessThan(3);
    await expect(p.locator('#pairSpread,[data-flight=steal]')).toHaveCount(0);
  }
  await expect(page.locator('#hand-' + id + ' [data-type]')).toHaveAttribute(
    'data-type',
    card.type,
  );
  await expect(owner.locator('#hand-' + id)).toHaveCount(0);
  await expect(owner.locator('#hand button [data-type]')).toHaveCount(initial.length - 1);
  for (const kept of initial.filter((c) => c.id !== id)) {
    await expect(owner.locator('#hand-' + kept.id + ' [data-type]')).toHaveAttribute(
      'data-type',
      kept.type,
    );
  }
  await expect(owner.getByRole('log')).toContainText('拿到「' + name(card.type) + '」');
  await expect(observer.getByRole('log')).toContainText('布丁从花卷拿到一张牌');
  await expect(page.locator('#draw')).toBeEnabled();
});
