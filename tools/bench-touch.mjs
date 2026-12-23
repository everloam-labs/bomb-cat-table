// Browser globals below run inside Playwright page callbacks.
/* global document, window */

// Use a real Chromium touch stream. A cancellation exercises the return
// animation without consuming a card or changing the fixture for later work.
export async function measureTouchDrag(page, measure) {
  const start = await page.evaluate(() => {
    const card = document.querySelector('[data-hand-id]');
    const box = card.getBoundingClientRect();
    const x = box.x + 14,
      y = box.y + 40;
    if (!card.contains(document.elementFromPoint(x, y))) throw Error('Card not reachable');
    return { x, y };
  });
  return measure(
    async (session) => {
      const touch = (type, point) =>
        session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: point ? [{ ...point, id: 1 }] : [],
        });
      await touch('touchStart', start);
      for (let i = 0; i < 60; ++i) {
        await touch('touchMove', {
          x: start.x + 75 + Math.sin(i / 8) * 55,
          y: start.y - 180 - Math.sin(i / 10) * 40,
        });
        if (i === 12 && !(await page.locator('[data-drag-preview]').count()))
          throw Error('Touch did not lift the hand card');
      }
      await touch('touchCancel');
      await page.waitForTimeout(340);
      if (
        (await page.locator('[data-drag-preview], [data-hand-id][aria-pressed=true]').count()) ||
        (await page.locator('[data-hand-id]').count()) !== 7
      )
        throw Error('Touch cancellation lost a card');
    },
    true,
    true,
  );
}

export async function measureMiniDepth(page, placement, scenario) {
  await page.evaluate((raw) => {
    const { app, manager } = window.pad;
    app.adapter.storage.set('miao.table.v1', raw);
    manager.go('table', { mode: 'solo', restore: true });
  }, placement);
  await page.waitForFunction(
    () => window.pad.manager.current.table.getView().state?.phase === 'defuse',
  );
  await page.waitForTimeout(850);
  // Earlier clients offered preset buttons only.
  if (!(await page.evaluate(() => window.pad.zones.some((z) => z.id === 'bomb-depth')))) return;
  await scenario('wxDepth', async () => {
    const { input, manager } = window.pad;
    const slider = () => window.pad.zones.find((z) => z.id === 'bomb-depth');
    const r = slider().rect;
    const p = { id: 1, x: r.x + r.width / 2, y: r.y + r.height / 2 };
    const slots = new Set();
    if (!input.start(p)) throw Error('Missing depth hit area');
    for (let i = 1; i <= 90; i++) {
      const x = r.x + r.width * (1 - Math.abs(1 - ((i + 18) % 72) / 36));
      input.move({ ...p, x });
      await window.nextFrame();
      slots.add(slider().scrollOffset());
    }
    input.end({ ...p, x: r.x + r.width });
    await new Promise((done) => setTimeout(done, 380));
    if (
      !slots.has(0) ||
      !slots.has(36) ||
      slots.size < 18 ||
      manager.current.table.getView().state.phase !== 'defuse'
    )
      throw Error('Incomplete or committed placement');
    return { depths: slots.size };
  });
}

// Cross the entire late-game discard pile. Older builds start at the top
// of a vertical grid, the new horizontal row starts at the newest card.
export async function measureMiniDiscard(page, late, scenario) {
  await page.evaluate((raw) => {
    const { app, manager } = window.pad;
    app.adapter.storage.set('miao.table.v1', raw);
    manager.go('table', { mode: 'solo', restore: true });
  }, late);
  await page.waitForFunction(() => window.pad.zones.some((z) => z.id === 'discard'));
  await page.waitForTimeout(450);
  await scenario('wxDiscardOpen', async () => {
    window.pad.tap('discard');
    await new Promise((resolve) => setTimeout(resolve, 950));
    const { manager, zones } = window.pad;
    const cards = manager.current.table.getView().state.discard;
    // Older clients opened just the top card. A detail panel has no row
    // to measure. Keep the regression check strict for builds with a row.
    if (!zones.some((z) => z.id === 'cards-scroll')) return;
    if (cards.length !== 51 || !zones.some((z) => z.id === 'modal-card-' + cards.at(-1).id))
      throw Error('Newest discard is not visible');
  });
  if (!(await page.evaluate(() => window.pad.zones.some((z) => z.id === 'cards-scroll')))) return;
  await scenario('wxDiscardScroll', async () => {
    const { input, manager } = window.pad;
    const row = () => window.pad.zones.find((z) => z.id === 'cards-scroll');
    const { rect, axis } = row();
    const p = { id: 1, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    const distance = row().scrollMax();
    if (distance < 80 || !input.start(p)) throw Error('Discard row cannot scroll');
    const horizontal = axis === 'x';
    for (let i = 1; i <= 90; i++) {
      const d = (distance * i) / 90;
      if (!input.move({ ...p, [axis]: p[axis] + (horizontal ? d : -d) }))
        throw Error('Recycled cell lost the finger');
      await window.nextFrame();
    }
    input.cancel();
    await window.nextFrame();
    const oldest = manager.current.table.getView().state.discard[0].id;
    if (
      Math.abs(row().scrollOffset() - (horizontal ? 0 : distance)) > 1 ||
      !window.pad.zones.some((z) => z.id === 'modal-card-' + oldest)
    )
      throw Error('Did not reach oldest discard');
  });
}

// Sweep the entire tilted row twice. Selection must remain a preview even
// at the end of a fast swipe, with no change to either hand's size.
export async function measureMiniPair(page, pair, scenario) {
  await page.evaluate((raw) => {
    const { app, manager } = window.pad;
    app.adapter.storage.set('miao.table.v1', raw);
    manager.go('table', { mode: 'solo', restore: true });
  }, pair);
  await page.waitForTimeout(950);
  if (!(await page.evaluate(() => window.pad.zones.some((z) => z.id === 'pair-strip')))) return;
  await scenario('wxPair', async () => {
    const { input, manager, zones } = window.pad;
    const r = zones.find((z) => z.id === 'pair-strip').rect;
    const p = { id: 1, x: r.x + 1, y: r.y + r.height / 2 };
    const state = () => manager.current.table.getView().state;
    const count = state().p[1].h.length;
    const selected = new Set();
    if (!input.start(p)) throw Error('Missing pair hit area');
    for (let i = 1; i <= 60; i++) {
      const k = 1 - Math.abs(1 - i / 30);
      if (!input.move({ ...p, x: p.x + k * (r.width - 2) }))
        throw Error('Finger lost while scrubbing');
      await window.nextFrame();
      selected.add(state().pending.slot);
    }
    input.end(p);
    await new Promise((done) => setTimeout(done, 280));
    if (
      state().phase !== 'steal' ||
      state().p[1].h.length !== count ||
      !selected.has(0) ||
      !selected.has(count - 1) ||
      selected.size < count
    )
      throw Error('Blind pick sweep incomplete or committed');
    return { slots: selected.size };
  });
}
