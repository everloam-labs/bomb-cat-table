#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const output = path.join(root, 'minigame', 'core');
const input = [
  'dist/engine.js', 'dist/ai-personas.js', 'dist/session.js',
  'dist/opening.js', 'shared/card-meta.js'
];
const args = process.argv.slice(2);
const check = args.length === 1 && args[0] === '--check';
if (args.length && !check) {
  console.error('Usage: node tools/sync-minigame-core.cjs [--check]');
  process.exitCode = 2;
} else {
  try {
    // Stage all source reads first. Only the shared module's entry path
    // differs in the flat output; all four existing core modules stay byte-identical.
    const staged = input.map(source => {
      const target = path.basename(source);
      let data = fs.readFileSync(path.join(root, source));
      if (source === 'shared/card-meta.js') {
        const from = "require('../dist/engine.js')";
        const parts = data.toString('utf8').split(from);
        if (parts.length !== 2) throw new Error(source + ': expected exactly one engine import');
        data = Buffer.from(parts.join("require('./engine.js')"));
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
