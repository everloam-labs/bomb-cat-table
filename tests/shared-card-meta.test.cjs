'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const engine = require('../dist/engine.js');
const meta = require('../shared/card-meta.js');
const root = path.resolve(__dirname, '..');

function groupIds(groups) { return groups.map(group => group.id); }
const sorted = list => [...list].sort();

test('shared metadata classifies every engine card once and preserves existing quips', () => {
  const { cardKind, CARD_STOCKS, CODEX_GROUPS, QUIPS } = meta;
  assert.equal(engine.keys.length, 21);
  assert.deepEqual(groupIds(CODEX_GROUPS), ['all', 'core', 'attack', 'control', 'cats']);
  assert.deepEqual(CODEX_GROUPS[0].types, engine.keys);
  assert.deepEqual(sorted(CODEX_GROUPS.slice(1).flatMap(group => group.types)), sorted(engine.keys));
  assert.deepEqual(sorted(Object.keys(QUIPS)), sorted(engine.keys));
  const web = fs.readFileSync(path.join(root, 'dist/table.js'), 'utf8');
  const quips = /const quips=({[\s\S]*?\n});/.exec(web)[1];
  const webQuips = Object.fromEntries([...quips.matchAll(/^\s*(\w+):'([^']*)',?$/gm)]
    .map(([, type, quip]) => [type, quip]));
  assert.deepEqual(QUIPS, webQuips);
  for (const type of engine.keys) {
    const expected = type === 'bomb' || type === 'defuse' ? type :
      type === 'wild' || engine.cats.includes(type) ? 'cat' : 'action';
    assert.equal(cardKind(type), expected, type);
    assert.ok(CARD_STOCKS[cardKind(type)]);
    assert.ok(QUIPS[type].length);
  }
  assert.ok(Object.isFrozen(CODEX_GROUPS[1].types));
  assert.ok(Object.isFrozen(CARD_STOCKS.cat));
});

test('all four card-paper token sets agree with the fixed Web stock', () => {
  const css = fs.readFileSync(path.join(root, 'dist/style.css'), 'utf8');
  const read = selector => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const block = new RegExp(escaped + '\\{\\s*(--stock-hi:[\\s\\S]*?)\\}').exec(css)[1];
    return Object.fromEntries([...block.matchAll(/--([a-z-]+):([^;]+);/g)].map(([, key, value]) => [
      key.replace(/-([a-z])/g, (_, c) => c.toUpperCase()), key === 'cut-depth' ? Number.parseInt(value, 10) : value
    ]));
  };
  const base = read('.card[data-type]');
  assert.deepEqual(meta.CARD_STOCKS, {
    cat: base,
    action: { ...base, ...read('.card[data-kind=action]') },
    bomb: { ...base, ...read('.card[data-type=bomb]') },
    defuse: { ...base, ...read('.card[data-type=defuse]') }
  });
});

test('deck summaries call the engine for each seat count and keep Web phrasing', () => {
  for (const type of engine.keys) {
    const data = Array.from({ length: 7 }, (_, i) => engine.count(type, i + 2));
    const lo = Math.min(...data), hi = Math.max(...data);
    assert.equal(meta.deckCountSummary(type),
      '4 人局 ×' + data[2] + ' · 2–8 人局 ' + (lo === hi ? lo : lo + '–' + hi) + ' 张');
  }
  const seen = [];
  const injected = { C: { new_skill: {} }, count(type, seats) { seen.push([type, seats]); return seats === 4 ? 5 : seats; } };
  assert.equal(meta.deckCountSummary('new_skill', injected), '4 人局 ×5 · 2–8 人局 2–8 张');
  assert.deepEqual(seen, [2, 3, 4, 5, 6, 7, 8].map(seats => ['new_skill', seats]));
  assert.equal(meta.deckCountSummary('missing'), '');
});

test('UMD module dynamically includes a future skill and a future regular cat', () => {
  const roster = {
    ...engine, keys: [...engine.keys, 'new_skill', 'new_cat'], cats: [...engine.cats, 'new_cat'],
    C: { ...engine.C, new_skill: { hint: '新技能描述' }, new_cat: { hint: '新猫描述' } }
  };
  const world = { NightMarket: roster };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'shared/card-meta.js'), 'utf8'), world);
  const { cardKind, CODEX_GROUPS, QUIPS } = world.MiaoCardMeta;
  assert.equal(cardKind('new_skill'), 'action');
  assert.equal(cardKind('new_cat'), 'cat');
  assert.deepEqual(Array.from(CODEX_GROUPS[3].types).slice(-1), ['new_skill']);
  assert.deepEqual(Array.from(CODEX_GROUPS[4].types).slice(-1), ['new_cat']);
  assert.equal(QUIPS.new_skill, '新技能描述');
  assert.equal(QUIPS.new_cat, '新猫描述');
});

test('the generated modules load from the minigame package without Web imports', () => {
  const miniEngine = require('../minigame/core/engine.js');
  assert.deepEqual(miniEngine.keys, engine.keys);
  assert.equal(typeof require('../minigame/core/ai-personas.js').assign, 'function');
  assert.equal(typeof require('../minigame/core/session.js').resume, 'function');
  assert.equal(typeof require('../minigame/core/opening.js').plan, 'function');
  const generatedMeta = require('../minigame/core/card-meta.js');
  assert.deepEqual(generatedMeta.QUIPS, meta.QUIPS);
  assert.equal(generatedMeta.deckCountSummary('swap_hand'), meta.deckCountSummary('swap_hand'));
  for (const filename of ['engine.js', 'ai-personas.js', 'session.js', 'opening.js']) {
    assert.deepEqual(
      fs.readFileSync(path.join(root, 'dist', filename)),
      fs.readFileSync(path.join(root, 'minigame/core', filename)), filename
    );
  }
});

test('the generated fan follows the same arc as Web while spreading and gathering', async () => {
  const web = await import('../shared/spread-motion.mjs');
  const mini = require('../minigame/core/spread-motion.js');
  const size = { compact: true, width: 108, travel: 248, start: 91, stockY: -140, scale: .6 };
  for (const sweep of [0, .3, .65, 1, .8, .2, 0]) {
    for (const slot of [0, 124, 248]) {
      assert.deepEqual(mini.spreadPose(size, slot, sweep), web.spreadPose(size, slot, sweep));
    }
  }
});

test('sync detects missing or changed bytes without repairing them in check mode', t => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'bombcat-core-'));
  t.after(() => fs.rmSync(fixture, { recursive: true, force: true }));
  const inputs = ['dist/engine.js', 'dist/ai-personas.js', 'dist/session.js', 'dist/opening.js',
    'shared/card-meta.js', 'shared/spread-motion.mjs', 'tools/sync-minigame-core.cjs'];
  for (const file of inputs) {
    const target = path.join(fixture, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(root, file), target);
  }
  const sync = (...flags) => spawnSync(process.execPath, [path.join(fixture, inputs.at(-1)), ...flags],
    { cwd: os.tmpdir(), encoding: 'utf8' });
  const folder = path.join(fixture, 'minigame/core');
  assert.equal(sync('--check').status, 1);
  assert.equal(fs.existsSync(folder), false);
  assert.equal(sync().status, 0);
  assert.equal(sync('--check').status, 0);
  const changed = path.join(folder, 'card-meta.js');
  fs.writeFileSync(changed, 'stale\n');
  const failed = sync('--check');
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /minigame\/core\/card-meta\.js/);
  assert.equal(fs.readFileSync(changed, 'utf8'), 'stale\n');
  assert.equal(sync().status, 0);
  assert.equal(sync('--check').status, 0);
});
