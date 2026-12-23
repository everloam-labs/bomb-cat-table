import { createRequire } from 'node:module';
import path from 'node:path';

export function snapshot(root) {
  const game = createRequire(import.meta.url)(path.join(root, 'dist/session.js')).create(4, 5);
  for (const step of 'dbbbbbbdbbbbbbdbbb') {
    if (!(step === 'd' ? game.draw() : game.advanceBots())) throw Error('Replay failed');
  }
  if (game.s.p[0].h.length !== 7 || !game.humanAction()) throw Error('Expected a seven-card hand');
  return game.snapshot();
}

// Reach this late position through the real rules. No synthetic deck sizes
// or private room data are needed to exercise two long scrolling surfaces.
export function lateGame(root) {
  const game = createRequire(import.meta.url)(path.join(root, 'dist/session.js')).create(8, 13);
  for (let i = 0; i < 183; ++i) {
    const ok = !game.humanAction()
      ? game.advanceBots()
      : game.s.phase === 'reaction'
        ? game.react(0, false)
        : game.draw();
    if (!ok) throw Error('Late-game replay failed at ' + i);
  }
  if (game.s.discard.length !== 51 || game.s.p[0].h.length !== 13 || !game.humanAction())
    throw Error('Late-game fixture changed');
  return game.snapshot();
}

export function placement(root) {
  const game = createRequire(import.meta.url)(path.join(root, 'dist/session.js')).create(4, 14);
  if (!game.draw() || game.s.phase !== 'defuse' || game.s.deck.length !== 36)
    throw Error('Dense placement fixture changed');
  return game.snapshot();
}

export function blindPick(root) {
  const game = createRequire(import.meta.url)(path.join(root, 'dist/session.js')).create(2, 22);
  const pair = game.s.p[0].h.filter((c) => c.type === 'soda');
  if (
    !game.play(
      pair.map((c) => c.id),
      1,
    ) ||
    !game.advanceBots(true) ||
    game.s.phase !== 'steal'
  )
    throw Error('Blind pick fixture changed');
  return game.snapshot();
}

export async function routeLocal(route, root) {
  const url = new URL(route.request().url());
  if (url.origin !== 'http://127.0.0.1') return route.abort();
  const name = url.pathname;
  if (name === '/mini/')
    return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>body{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas></canvas>',
    });
  if (name === '/api/ai-status') return route.fulfill({ json: { available: false } });
  if (name.startsWith('/mini/assets/'))
    return route.fulfill({ path: path.join(root, 'minigame', name.slice(6)) });
  if (name !== '/' && !/^\/(assets|art|pwa|core|sfx)\/|^\/manifest\.webmanifest$/.test(name))
    return route.abort();
  return route.fulfill({ path: path.join(root, 'build/web', name === '/' ? 'index.html' : name) });
}
