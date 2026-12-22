#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const output = path.join(root, 'minigame', 'core');
const input = [
  'dist/engine.js', 'dist/ai-personas.js', 'dist/session.js',
  'dist/opening.js', 'shared/card-meta.js', 'shared/spread-motion.mjs'
];
const args = process.argv.slice(2);
const check = args.length === 1 && args[0] === '--check';
if (args.length && !check) {
  console.error('Usage: node tools/sync-minigame-core.cjs [--check]');
  process.exitCode = 2;
} else {
  try {
    // Stage reads first. The four dist modules stay byte-identical. WeChat
    // loads the same numeric arc function via CommonJS inside its package.
    const staged = input.map(source => {
      const target = path.basename(source).replace(/\.mjs$/, '.js');
      let data = fs.readFileSync(path.join(root, source));
      if (source === 'shared/card-meta.js') {
        const from = "require('../dist/engine.js')";
        const parts = data.toString('utf8').split(from);
        if (parts.length !== 2) throw new Error(source + ': expected exactly one engine import');
        data = Buffer.from(parts.join("require('./engine.js')"));
      }
      if (source === 'shared/spread-motion.mjs') {
        const text = data.toString('utf8');
        const exports = /^export (\{[^}]+\});$/m;
        if (!exports.test(text)) throw new Error(source + ': expected a named export list');
        data = Buffer.from(text.replace(exports, 'module.exports = $1;'));
      }
      return { target, data };
    });
    if (!check) fs.mkdirSync(output, { recursive: true });
    const drift = [];
    for (const { target, data } of staged) {
      const file = path.join(output, target);
      if (check) {
        let actual;
        try { actual = fs.readFileSync(file); } catch (err) {
          if (err.code !== 'ENOENT') throw err;
        }
        if (!actual || !actual.equals(data)) drift.push('minigame/core/' + target);
      } else {
        fs.writeFileSync(file, data);
      }
    }
    if (drift.length) {
      console.error('Core drift: ' + drift.join(', '));
      console.error('Run node tools/sync-minigame-core.cjs to regenerate.');
      process.exitCode = 1;
    } else {
      console.log((check ? 'Verified ' : 'Synced ') + staged.length + ' minigame core modules');
    }
  } catch (err) {
    console.error('Core sync failed: ' + err.message);
    process.exitCode = 1;
  }
}
