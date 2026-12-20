const test = require('node:test');
const assert = require('node:assert/strict');

test('split review uses strict thresholds including blank and unterminated lines', async () => {
  const { assess } = await import('../tools/review-files.mjs');
  for (const [n, expected] of [
    [0, 0],
    [300, 0],
    [301, 1],
    [500, 1],
    [501, 3],
    [800, 3],
    [801, 8],
  ]) {
    for (const src of ['\n'.repeat(n), 'x\r\n'.repeat(n).trimEnd()]) {
      const { lines, weight } = assess(src);
      assert.equal(lines, n);
      assert.equal(weight, expected);
    }
  }
});

test('an AI keep decision needs proportional evidence and expires on code changes', async () => {
  const { assess, reviewed, eligible } = await import('../tools/review-files.mjs');
  for (const n of [301, 501, 801]) {
    const result = assess('x\n'.repeat(n));
    const decision = { decision: 'keep', hash: result.hash, reason: 'one cohesive unit' };
    assert.equal(reviewed(result, decision), n <= 500);
    Object.assign(decision, { boundary: 'transport', verification: 'node --test' });
    assert.equal(reviewed(result, decision), n <= 800);
    decision.revisit = 'new entry point';
    assert.ok(reviewed(result, decision));
    assert.ok(!reviewed(assess('y\n'.repeat(n)), decision));
  }
  for (const name of [
    'minigame/core/engine.js',
    'minigame/assets/manifest.js',
    'package-lock.json',
    'build/web/index.html',
  ])
    assert.equal(eligible(name), false);
  for (const name of [
    'web/src/foo.tsx',
    'a b.mts',
    'dist/engine.js',
    'server/api.mjs',
    'web/src/layout.css',
    'tests/x.test.cjs',
  ])
    assert.ok(eligible(name));
});

test('review CLI includes staged, unstaged and new files, tracks decisions by content and handles --base', async (t) => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { execFileSync, spawnSync } = require('node:child_process');
  const cwd = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'review-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const write = (name, body) => fs.writeFileSync(path.join(cwd, name), body);
  const options = {
    cwd,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      TMPDIR: cwd,
      HOME: cwd,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: path.join(cwd, 'config'),
    },
  };
  const git = (...args) => execFileSync('git', args, options);
  const commit = () =>
    git(
      '-c',
      'user.name=Local',
      '-c',
      'user.email=local@example.invalid',
      'commit',
      '--quiet',
      '-m',
      'fixture',
    );
  const report = (...args) => {
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      ['tools/review-files.mjs', '--json', '--check', ...args],
      options,
    );
    assert.ok(stdout, stderr);
    return { status, ...JSON.parse(stdout) };
  };
  git('init', '--quiet', '-b', 'baseline');
  for (const dir of ['tools', 'docs']) fs.mkdirSync(path.join(cwd, dir));
  fs.copyFileSync(
    path.join(__dirname, '../tools/review-files.mjs'),
    path.join(cwd, 'tools/review-files.mjs'),
  );
  write('牌 桌.tsx', '');
  write('old.js', '');
  git('add', '.');
  commit();
  const base = git('rev-parse', 'HEAD').trim();
  write('old.js', '\n'.repeat(301));
  git('add', 'old.js');
  write('牌 桌.tsx', '\n'.repeat(501));
  write('new.css', '\n'.repeat(801));
  const first = report();
  assert.deepEqual([first.status, first.checked, first.pending, first.weight], [1, 3, 3, 12]);
  const decisions = Object.fromEntries(
    first.findings.map(({ file, hash }) => [
      file,
      {
        hash,
        decision: 'keep',
        reason: 'cohesive',
        boundary: 'UI',
        verification: 'npm test',
        revisit: 'next edit',
      },
    ]),
  );
  write('docs/file-reviews.json', JSON.stringify(decisions));
  assert.equal(report().status, 0);
  git('add', '.');
  commit();
  assert.equal(report().checked, 0);
  assert.equal(report('--base', base).checked, 3);
  write('new.css', 'x\n'.repeat(801));
  assert.equal(report('--all').pending, 1);
  assert.equal(report('--base', base).pending, 1);
});
