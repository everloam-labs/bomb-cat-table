import { defineConfig, minify, normalizePath, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const source = (name: string) => normalizePath(path.resolve(import.meta.dirname, name));
const assets = (dir: string, pattern = '*') => ({
  src: source('dist/' + dir + '/' + pattern),
  dest: dir,
  rename: { stripBase: true as const },
});
const { C } = createRequire(import.meta.url)('./dist/engine.js');
const art = assets('art', '*.{svg,png}');
const defuse = assets('art', C.defuse.art + '.svg');
const bomb = assets('art', C.bomb.art + '.svg');

// dist/ includes historical pages exercised by the compatibility tests.
// Only ship the shared rule/media modules and original art listed here.
const modules = [
  'engine',
  'ai-personas',
  'session',
  'opening',
  'navigation',
  'experience',
  'voice',
  'foley',
  'bgm',
];

function pwaServiceWorker(): Plugin {
  return {
    name: 'bomb-cat-pwa-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const stamp = createHash('sha256')
        .update(Object.keys(bundle).sort().join('|'))
        .digest('hex')
        .slice(0, 10);
      const source = `/* Auto-generated Bomb Cat PWA Service Worker (${stamp}) */
const CACHE = 'bomb-cat-${stamp}';
const SHELL = ['/', '/manifest.webmanifest', '/pwa/icon-192.png', '/pwa/icon-512.png', '/art/back.svg'];
const STATIC_PREFIXES = ['/art/', '/sfx/', '/core/', '/pwa/'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.allSettled(SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' })))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('bomb-cat-') && k !== CACHE).map((k) => caches.delete(k))),
      ),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/ws' || url.pathname === '/sw.js') return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put('/', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('/').then((hit) => hit || Response.error())),
    );
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          }),
      ),
    );
    return;
  }

  if (
    url.pathname === '/manifest.webmanifest' ||
    STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
  ) {
    event.respondWith(
      caches.match(req).then((hit) => {
        const fresh = fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => hit || Response.error());
        return hit || fresh;
      }),
    );
  }
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  root: source('web'),
  publicDir: false,
  // All layers share one focus/escape stack even with linked dependencies.
  resolve: { dedupe: ['@radix-ui/react-dismissable-layer'] },
  plugins: [
    react(),
    tailwindcss(),
    viteStaticCopy({
      targets: [
        { ...art, src: [art.src, '!' + defuse.src, '!' + bomb.src] },
        // Scale only the handwritten groups, leaving room for the separate arrows.
        {
          ...defuse,
          transform: (svg) =>
            svg
              .replace(
                'translate(44 52) rotate(-10) scale(1.125)',
                'translate(37 44) rotate(-10) scale(1.5)',
              )
              .replaceAll('stroke="#abebec"', 'stroke="#103e43"'),
        },
        {
          ...bomb,
          transform: (svg) =>
            svg.replace(
              'translate(40 45) rotate(-9) scale(1.1875)',
              'translate(29 49) rotate(-9) scale(1.5)',
            ),
        },
        assets('sfx'),
        { src: source('web/pwa/*'), dest: 'pwa', rename: { stripBase: true } },
        {
          src: source('dist/manifest.webmanifest'),
          dest: '.',
          rename: { stripBase: true },
          transform: (raw) => {
            const data = JSON.parse(raw.toString()) as Record<string, unknown>;
            return JSON.stringify(
              {
                ...data,
                id: '/',
                start_url: '/',
                scope: '/',
                display: 'standalone',
                background_color: '#171311',
                theme_color: '#171311',
                icons: [
                  {
                    src: '/pwa/icon-192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa/icon-512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa/icon-512-maskable.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              null,
              2,
            );
          },
        },
        {
          src: [
            ...modules.map((name) => source('dist/' + name + '.js')),
            source('shared/card-meta.js'),
          ],
          dest: 'core',
          rename: { stripBase: true },
          // These standalone UMD scripts bypass the normal Vite bundle.
          transform: async (raw, file) => {
            if (process.env.NODE_ENV === 'development') return raw;
            const { code, errors } = await minify(file, raw.toString(), { module: false });
            if (errors.length) throw new Error(file + ': ' + errors[0].message);
            return code;
          },
        },
      ],
    }),
    pwaServiceWorker(),
  ],
  build: {
    outDir: source('build/web'),
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\//, priority: 30 },
            {
              name: 'motion',
              test: /node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//,
              priority: 20,
            },
            {
              name: 'controls',
              test: /node_modules\/(@radix-ui|@floating-ui|@use-gesture)\//,
              priority: 10,
            },
          ],
        },
      },
    },
  },
  server: {
    fs: {
      allow: [
        source('web'),
        source('shared'),
        source('dist/art'),
        source('minigame/assets/bg-lobby.jpg'),
        source('node_modules'),
      ],
    },
  },
});
