import type { Page } from '@playwright/test';
import { test, expect, restore } from './fixtures';

interface Board {
  ok: boolean;
  error?: { code: string };
  revision: string;
  hand: { slot: string; name: string }[];
  opponents: object[];
  actions: string[];
  selected: string[];
  recent: object[];
  targets: number[];
  knownCount?: number;
}
interface Tool {
  name: string;
  execute(input: object): Board;
}
declare global {
  interface Window {
    playerTools: Map<string, Tool>;
  }
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.playerTools = new Map();
    const registerTool = (tool: Tool, { signal }: { signal: AbortSignal }) => {
      window.playerTools.set(tool.name, tool);
      signal.addEventListener('abort', () => window.playerTools.delete(tool.name));
    };
    Object.defineProperty(document, 'modelContext', { value: { registerTool } });
  });
});
function invoke(page: Page, name = 'read_table', input: object = {}) {
  return page.evaluate(
    ({ name, input }) => window.playerTools.get('miao_' + name)!.execute(input),
    { name, input },
  );
}
test('player tools observe a public projection and reject stale moves', async ({ page }) => {
  await restore(page, 22);
  expect(await page.evaluate(() => window.playerTools.size)).toBe(11);
  const board = await invoke(page);
  expect(board.ok).toBe(true);
  expect(board.actions).toContain('miao_select');
  expect(Object.keys(board.opponents[0]).sort()).toEqual(['alive', 'count', 'name', 'seat']);
  expect(Object.keys(board.recent[0]).sort()).toEqual(['mark', 'message', 'turn']);
  expect(JSON.stringify(board)).not.toMatch(
    /"(seed|token|deck|h|id|pending|known|privateType|state|discard)":/,
  );
  const selected = await invoke(page, 'select', { revision: board.revision, cards: ['h2', 'h3'] });
  expect(selected.selected).toEqual(['h2', 'h3']);
  expect(selected.targets).toEqual([2]);
  await expect(page.locator('#hand button[aria-pressed=true]')).toHaveCount(2);
  const stale = await invoke(page, 'draw', { revision: board.revision });
  expect(stale.error?.code).toBe('stale');
  const invalid = await invoke(page, 'play', { revision: selected.revision, targetSeat: 4 });
  expect(invalid.error?.code).toBe('invalid');
  const played = await invoke(page, 'play', { revision: selected.revision, targetSeat: 2 });
  expect(played.ok).toBe(true);
  expect(played.revision).not.toBe(selected.revision);
});
test('the detail tool reads and closes the same card as the table toggle', async ({ page }) => {
  await restore(page, 22);
  const card = page.locator('[data-hand-id]').first();
  await card.click();
  expect(await invoke(page)).not.toHaveProperty('detail');
  await page.locator('#hintline button').click();
  const selected = await invoke(page);
  const name = selected.hand[0].name;
  expect(selected).toHaveProperty('detail.name', name);
  const closed = await invoke(page, 'panel', { revision: selected.revision, mode: 'close' });
  expect(closed).not.toHaveProperty('detail');
  expect(closed.selected).toEqual(selected.selected);
  await expect(page.locator('#tableDropdown')).toHaveCount(0);
  await expect(page.locator('#hintline button')).toHaveText('说明');
  const reopened = await invoke(page, 'panel', {
    revision: closed.revision,
    mode: 'detail',
    slot: selected.hand[0].slot,
  });
  expect(reopened).toHaveProperty('detail.name', name);
  await expect(page.locator('#tableDropdown').getByRole('heading')).toHaveText(name);
  await page.locator('#hintline button').click();
  expect(await invoke(page)).not.toHaveProperty('detail');
  await expect(card).toHaveAttribute('aria-pressed', 'true');
});

test('known cards are exposed only in their panel, even after restore', async ({ page }) => {
  await restore(page, 5);
  const before = await invoke(page);
  const next = await invoke(page, 'select', { revision: before.revision, cards: ['h1'] });
  expect((await invoke(page, 'play', { revision: next.revision })).ok).toBe(true);
  await expect(page.locator('#topCards')).toHaveAccessibleName('已知牌顶');
  const visible = await invoke(page);
  expect(visible).toHaveProperty('reveal');
  await page.locator('#stage #topCards > [title]').first().tap();
  await expect(page.locator('[role=dialog], [data-sheet], #topCards')).toHaveCount(0);
  const hidden = await invoke(page);
  expect(hidden).not.toHaveProperty('reveal');
  const view = await invoke(page, 'panel', { revision: hidden.revision, mode: 'memory' });
  expect(view).toHaveProperty('reveal');
  const closed = await invoke(page, 'panel', { revision: view.revision, mode: 'close' });
  expect(closed).not.toHaveProperty('reveal');
  expect(closed.knownCount).toBe(3);
  await page.reload();
  await expect(page.locator('#stage [data-peek]')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await invoke(page)).not.toHaveProperty('reveal');
});

test('opening cards arrive one by one but stay masked and locked until the hand opens', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const samples = await page.locator('#lobbyStart').evaluate(async (button: HTMLButtonElement) => {
    const tool = window.playerTools.get('miao_read_table')!;
    const samples: number[] = [];
    button.click();
    const start = performance.now();
    do {
      await new Promise(requestAnimationFrame);
      const board = tool.execute({});
      const count = board.hand.length;
      const ready = !!document.getElementById('draw');
      if (!ready && (board.actions.length || board.hand.some((c) => c.name !== '翻牌中')))
        throw Error('Opening hand exposed before the spread finished');
      if (samples.at(-1) !== count) samples.push(count);
      if (ready) break;
    } while (performance.now() - start < 2000);
    return samples;
  });
  const count = await page.locator('#hand [data-type]').count();
  expect(samples[0]).toBe(0);
  expect(samples.some((n) => n > 0 && n < count)).toBe(true);
  expect(samples.at(-1)).toBe(count);
  const board = await invoke(page);
  expect(board.actions).toContain('miao_select');
  expect(board.hand.every((card) => card.name !== '翻牌中')).toBe(true);
});

test('an incoming draw only reveals the card that has landed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Use a known safe opening draw instead of choosing a random deck.
  await restore(page, 0);
  const before = await invoke(page);
  const drawing = await invoke(page, 'draw', { revision: before.revision });
  expect(drawing.hand.filter((card) => card.name === '翻牌中')).toHaveLength(1);
  await expect
    .poll(async () => (await invoke(page)).hand.filter((card) => card.name === '翻牌中'))
    .toHaveLength(0);
});
