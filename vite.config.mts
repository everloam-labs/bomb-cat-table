import { defineConfig, normalizePath } from 'vite';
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

export default defineConfig({
  root: source('web'),
  publicDir: false,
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
        assets('pwa'),
        { src: source('dist/manifest.webmanifest'), dest: '.', rename: { stripBase: true } },
        {
          src: [
            ...modules.map((name) => source('dist/' + name + '.js')),
            source('shared/card-meta.js'),
          ],
          dest: 'core',
          rename: { stripBase: true },
        },
      ],
    }),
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
    fs: { allow: [source('web'), source('shared'), source('dist/art'), source('node_modules')] },
  },
});
