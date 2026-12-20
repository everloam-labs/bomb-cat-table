import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const tiers = [
  {
    above: 800,
    weight: 8,
    review: '优先拆分。保留时给出边界、验证证据、无法安全拆分的原因和复查时机。',
  },
  { above: 500, weight: 3, review: '比较拆分方案，列出可独立测试的边界与验证命令。' },
  { above: 300, weight: 1, review: '检查单一职责和复用机会，说明保留理由或进行拆分。' },
  { above: -1, weight: 0, review: '' },
];

export function assess(source) {
  const lines = source === '' ? 0 : source.split(/\r?\n/).length - Number(source.endsWith('\n'));
  const { weight, review } = tiers.find((t) => lines > t.above);
  return { lines, weight, review, hash: createHash('sha256').update(source).digest('hex') };
}
export function eligible(file) {
  return (
    /\.(?:[cm]?[jt]sx?|css|html|wxss|wxml)$/.test(file) &&
    !/^(?:build\/|node_modules\/|minigame\/(?:core\/|assets\/manifest\.js$))/.test(file)
  );
}

export function reviewed(result, decision) {
  if (!result.weight) return true;
  if (!decision || decision.hash !== result.hash || decision.decision !== 'keep') return false;
  const required = ['reason'];
  if (result.weight >= 3) required.push('boundary', 'verification');
  if (result.weight >= 8) required.push('revisit');
  return required.every((k) => typeof decision[k] === 'string' && decision[k].trim().length > 0);
}

function main() {
  const { values: opts } = parseArgs({
    options: {
      base: { type: 'string', default: 'HEAD' },
      all: { type: 'boolean' },
      json: { type: 'boolean' },
      check: { type: 'boolean' },
    },
  });
  const baseline = opts.all
    ? null
    : execFileSync('git', ['rev-parse', '--verify', '--end-of-options', opts.base + '^{commit}'], {
        cwd: root,
        encoding: 'utf8',
      }).trim();
  const files = opts.all
    ? git('ls-files', '--cached', '--others', '--exclude-standard', '-z')
    : [
        ...git('diff', '--name-only', '--diff-filter=ACMRTUXB', '-z', baseline, '--'),
        ...git('ls-files', '--others', '--exclude-standard', '-z'),
      ];
  const file = resolve(root, 'docs/file-reviews.json');
  const decisions = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const checked = [];
  for (const name of new Set(files)) {
    if (!eligible(name)) continue;
    const path = resolve(root, name);
    if (!existsSync(path) || !lstatSync(path).isFile()) continue;
    const result = assess(readFileSync(path, 'utf8'));
    checked.push({ file: name, ...result, reviewed: reviewed(result, decisions[name]) });
  }
  const findings = checked
    .filter((r) => r.weight)
    .sort((a, b) => b.weight - a.weight || b.lines - a.lines);
  const pending = findings.filter((r) => !r.reviewed);
  const report = {
    checked: checked.length,
    weight: findings.reduce((n, r) => n + r.weight, 0),
    maxLines: Math.max(0, ...checked.map((x) => x.lines)),
    pending: pending.length,
    findings,
  };
  if (opts.json) console.log(JSON.stringify(report, null, 2));
  else {
    for (const f of findings)
      console.log(
        '[权重 ' +
          f.weight +
          '] ' +
          f.file +
          ' · ' +
          f.lines +
          ' 行 · ' +
          (f.reviewed ? '已审查' : f.review),
      );
    console.log(
      '扫描 ' +
        report.checked +
        ' 份源码，最长 ' +
        report.maxLines +
        ' 行，合计权重 ' +
        report.weight +
        '，待审查 ' +
        report.pending +
        ' 份。',
    );
    if (pending.length)
      console.log(
        '先拆分并复跑，或按 AGENTS.md 用 --json 中的内容摘要在 docs/file-reviews.json 记录保留理由。',
      );
  }
  if (opts.check && pending.length) process.exitCode = 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
