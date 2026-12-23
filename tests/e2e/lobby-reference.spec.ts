import { test, expect } from './fixtures';

const rules = require('../../dist/engine.js');
const { CODEX_GROUPS: groups, QUIPS, deckCountSummary } = require('../../shared/card-meta.js');

test.use({
  viewport: { width: 1440, height: 900 },
  hasTouch: false,
  isMobile: false,
  deviceScaleFactor: 1,
});

test('a non-modal catalog keeps the lobby usable, with captions, hover and keyboard details', async ({
  page,
  browserName,
}) => {
  await page.goto('/');
  const board = page.locator('.signboard');
  const original = await board.boundingBox();
  const codex = page.locator('#lobbyCodex');
  await codex.press('Enter');
  const panel = page.getByRole('dialog', { name: '卡牌图鉴' });
  await expect(panel).toBeFocused();
  await expect(page.locator('[data-sheet], [data-gather]')).toHaveCount(0);
  expect(await board.boundingBox()).toEqual(original);
  const area = (await panel.boundingBox())!;
  expect(area.x + area.width).toBeLessThan(original!.x);
  await expect(panel.locator('[data-type]')).toHaveCount(rules.keys.length);
  await page.getByRole('button', { name: '6 人局', exact: true }).click();
  await expect(page.locator('#lobbyStart')).toContainText('6 人局');

  const group = groups.at(-1);
  await panel.getByRole('button', { name: new RegExp(group.label) }).click();
  await expect(panel.locator('[data-type]')).toHaveCount(group.types.length);
  const [first, second] = group.types;
  const card = panel.getByRole('figure', { name: rules.name(first), exact: true });
  const caption = card.getByText(rules.C[first].hint, { exact: true });
  const face = (await card.locator('[data-type]').boundingBox())!;
  expect((await caption.boundingBox())!.y).toBeGreaterThan(face.y + face.height);
  const preview = page.getByRole('tooltip');
  await expect(preview).toHaveCount(0);
  await card.hover();
  for (const line of [QUIPS[first], rules.C[first].note, deckCountSummary(first)]) {
    await expect(preview).toContainText(line);
  }
  await card.click();
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await panel.getByRole('figure', { name: rules.name(second), exact: true }).hover();
  await expect(preview).toContainText(QUIPS[second]);
  await codex.hover();
  await expect(preview).toHaveCount(0);
  // On macOS WebKit, Option-Tab includes buttons in sequential navigation.
  const tab = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
  await panel.getByRole('button', { name: new RegExp(group.label) }).press(tab);
  await expect(card).toBeFocused();
  await expect(preview).toContainText(QUIPS[first]);
  await page.keyboard.press(tab);
  await expect(preview).toContainText(QUIPS[second]);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await expect(preview).toContainText(QUIPS[second]);
  await expect(panel.locator('[data-type]')).toHaveCount(group.types.length);
  await page.locator('#lobbyGuide').click();
  await expect(page.getByText('活到最后就赢了')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[data-fan-angle]').first()).toBeVisible();
  await expect(page.locator('#lobbyStart')).toContainText('6 人局');
});

test('the fan folds to the lower left, rules fade first and the filtered cards gather back', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const guide = page.locator('#lobbyGuide');
  const codex = page.locator('#lobbyCodex');
  const pile = page.getByRole('button', { name: '展开大厅卡牌' });
  const moving = page.locator('[data-gather]');
  await expect(page.locator('[data-fan-angle]').first()).toBeVisible();
  const sample = (id: string) =>
    page.evaluate(async (id) => {
      document.getElementById(id)!.click();
      const frames = [];
      const start = performance.now();
      do {
        await new Promise(requestAnimationFrame);
        const guide = document.querySelector('[data-lobby-page="rules"]');
        const fading = guide ? Number(getComputedStyle(guide).opacity) : null;
        const cards = document.querySelectorAll<HTMLElement>('[data-gather]');
        const rect = cards[0]?.getBoundingClientRect();
        frames.push({
          fading,
          direction: cards[0]?.dataset.gather,
          y: rect && rect.y + rect.height / 2,
          count: cards.length,
        });
      } while (performance.now() - start < 800);
      return frames;
    }, id);
  const folded = (await sample('lobbyGuide')).filter((f) => f.direction === 'collect');
  expect(folded.length).toBeGreaterThan(2);
  expect(folded.at(-1)!.y!).toBeGreaterThan(folded[0].y! + 150);
  const stack = (await pile.boundingBox())!;
  expect(stack.x).toBeLessThan(100);
  expect(stack.y).toBeGreaterThan(700);
  const frames = await sample('lobbyCodex');
  const dealt = frames.filter((f) => f.direction === 'expand');
  expect(frames.some((f) => f.fading !== null && f.fading > 0 && f.fading < 1)).toBe(true);
  expect(dealt.every((f) => f.fading === null)).toBe(true);
  expect(dealt[0].y!).toBeGreaterThan(dealt.at(-1)!.y! + 150);
  await expect(moving).toHaveCount(0);
  const core = groups[1];
  await page.getByRole('button', { name: new RegExp(core.label) }).click();
  const collected = (await sample('lobbyGuide')).filter((f) => f.direction === 'collect');
  expect(collected[0].count).toEqual(core.types.length);
  expect(collected.at(-1)!.y!).toBeGreaterThan(collected[0].y! + 150);
  await expect(guide).toHaveAttribute('aria-pressed', 'true');
  await pile.click();
  await expect(page.locator('[data-fan-angle]').first()).toBeVisible();
  await expect(moving).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await codex.click();
  await guide.click();
  await codex.click();
  await expect(page.locator('[data-catalog] [data-type]').first()).toBeVisible();
  await expect(moving).toHaveCount(0);
  await page.locator('#lobbyStart').click();
  await expect(page.locator('#arena')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a narrow lobby uses its own page and a desktop lobby uses its left column', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#lobbyGuide').click();
  const title = page.getByRole('heading', { name: '玩法速览' });
  await expect(title).toHaveCount(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#lobby article[data-lobby-page]')).toContainText('活到最后就赢了');
  await expect(page.locator('[role=dialog], [data-sheet]')).toHaveCount(0);
  await expect(title).toHaveCount(1);
  await page.setViewportSize({ width: 900, height: 600 });
  await expect(page.locator('[data-sheet]')).toHaveCount(0);
  await expect(title).toHaveCount(1);
  await page.locator('#lobbyGuide').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
