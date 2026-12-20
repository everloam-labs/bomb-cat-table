import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import brain from './ai-decide.cjs';
import { createApi } from './api.mjs';
import { createRegistry } from './room-registry.mjs';
import { attachRooms } from './websocket.mjs';

const root = path.join(import.meta.dirname, '..');
const output = path.join(root, 'build', 'web');
const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 8765);
const development = process.argv.includes('--dev');
const ai = brain.createAI();
const registry = createRegistry(ai);
const app = createApi(ai, registry);
const server = createServer(app);
attachRooms(server, registry, development);
server.once('close', () => registry.close());

if (development) {
  const vite = await import('vite');
  const dev = await vite.createServer({
    configFile: path.join(root, 'vite.config.mts'),
    server: { middlewareMode: true, ws: { server } },
  });
  app.use(dev.middlewares);
  server.once('close', () => void dev.close());
} else {
  // Direct node starts from a clean checkout should work after npm ci.
  // Only build on the first asset request; API-only consumers need no bundler.
  let build;
  app.use(async (_req, _res, next) => {
    if (!existsSync(path.join(output, 'index.html'))) {
      build ??= import('vite')
        .then((vite) =>
          vite.build({
            configFile: path.join(root, 'vite.config.mts'),
            logLevel: 'error',
          }),
        )
        .finally(() => {
          build = null;
        });
    }
    await build;
    next();
  });
  app.use(
    express.static(output, {
      setHeaders(res, file) {
        res.setHeader(
          'Cache-Control',
          file.startsWith(path.join(output, 'assets') + path.sep)
            ? 'public, max-age=31536000, immutable'
            : 'no-cache',
        );
      },
    }),
  );
}
server.listen(port, host, () => {
  console.log('炸弹猫服务器已启动: http://' + host + ':' + server.address().port + '/');
});
