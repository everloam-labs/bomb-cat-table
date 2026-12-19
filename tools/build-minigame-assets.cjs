'use strict';

// Run from any cwd: node tools/build-minigame-assets.cjs (Node.js 20+).
// SVG: Inkscape, rsvg-convert, or ImageMagick with its SVG delegate.
// JPEG optimization: ImageMagick (magick/convert) or FFmpeg.
// No converter is needed to play or run the tests against committed assets.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const engine = require('../dist/engine.js');
const { faces } = require('../dist/ai-personas.js');

const ROOT = path.resolve(__dirname, '..');
const ART = path.join(ROOT, 'dist', 'art');
const SFX = path.join(ROOT, 'dist', 'sfx');
const MINIGAME = path.join(ROOT, 'minigame');
const BUDGET = Math.floor(2.8 * 1024 * 1024);
const CARD_EDGE = 320;
const ICON_EDGE = 128;
const BACK_EDGE = 320;
const CARD_ICON_EDGE = 64;
const BG_WIDTH = 1120;
const PNG_MAGIC = Buffer.from('89504e470d0a1a0a', 'hex');

function command(name, args) {
  const result = spawnSync(name, args, { encoding: 'utf8', timeout: 30_000 });
  if (result.error || result.status !== 0) {
    throw new Error(name + ': ' + (result.error?.message || result.stderr.trim() || '退出码 ' + result.status));
  }
}

function findTool(specs, purpose) {
  const tool = specs.find(([name, probe]) => spawnSync(name, [probe], { stdio: 'ignore', timeout: 5_000 }).status === 0);
  if (!tool) throw new Error(purpose + '需要本机工具：' + specs.map(([name]) => name).join(' / '));
  return tool[0];
}

function files(dir, regex) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isFile() && regex.test(entry.name))
    .map(entry => entry.name).sort();
}

function dimensions(svg, edge) {
  const box = fs.readFileSync(svg, 'utf8').match(/<svg\b[^>]*\bviewBox\s*=\s*["']([^"']+)["']/i);
  const values = box?.[1].trim().split(/[\s,]+/).map(Number) || [];
  const [, , w, h] = values;
  if (values.length !== 4 || !values.every(Number.isFinite) || !(w > 0 && h > 0)) {
    throw new Error('无法确定 SVG 尺寸：' + path.basename(svg));
  }
  const scale = edge / Math.max(w, h);
  return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
}

// The approved Web glyphs are static SVG literals. Read only these bounded
// declarations, not the Web code as an executable module. If its structure
// changes, stop rather than silently substituting a different glyph.
function staticMap(body, label) {
  const values = Object.create(null);
  let rest = body.trim();
  while (rest) {
    const found = /^([a-z_]\w*)\s*:\s*'([^'\\]*)'\s*(?:,|$)/i.exec(rest);
    if (!found || Object.hasOwn(values, found[1])) throw new Error('无法读取 Web ' + label + ' 字面量');
    values[found[1]] = found[2];
    rest = rest.slice(found[0].length).trimStart();
  }
  return values;
}

function webGlyphs() {
  const web = fs.readFileSync(path.join(ROOT, 'dist/table.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'dist/style.css'), 'utf8');
  const icons = /^const icons=\{\s*([\s\S]*?)^\};/m.exec(web);
  const role = /^const roleIcon=t=>\(\{([^}\r\n]+)\}\)\[t\]\|\|\(cats\.includes\(t\)\?'([^']+)'\+t:'([^']+)'\);$/m.exec(web);
  const strip = /^\.card \.strip>\.icon\{([^}]+)\}/m.exec(css)?.[1];
  const mix = /color-mix\(in srgb,var\(--tone\) (\d+(?:\.\d+)?)%,(#[a-f0-9]{6})\)/i.exec(strip || '');
  const width = /(?:^|;)stroke-width:(\d+(?:\.\d+)?)(?:;|$)/.exec(strip || '')?.[1];
  if (!icons || !role || !mix || !width) throw new Error('Web 标题栏图标或配色声明格式已变化');
  const shapes = staticMap(icons[1], '图标');
  const roles = staticMap(role[1], '卡牌角色');
  const override = new Map([...css.matchAll(/^\.card\[data-type="([a-z0-9_]+)"\] \.strip>\.icon\{color:(#[a-f0-9]{6})\}/gim)]
    .map(([, type, color]) => [type, color]));
  const weight = Number(mix[1]) / 100;
  const bases = color => [1, 3, 5].map(i => Number.parseInt(color.slice(i, i + 2), 16));
  const neutral = bases(mix[2]);

  function safeShape(value) {
    if (!value) return false;
    // Only static vector geometry and literal painting attributes go into a
    // rasterizer. No event attributes, URL references, or external sources.
    return value.replace(/<\/?(?:path|g|circle|rect|ellipse)\b((?:\s+[\w-]+="[^"]*")*)\s*\/?>/g, (tag, attr) => {
      const safe = /^(?:[a-z]+|fill-rule|stroke-width)$/;
      const allowed = new Set(['d', 'fill', 'stroke', 'fill-rule', 'stroke-width',
        'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height']);
      return [...attr.matchAll(/\s+([\w-]+)="([^"]*)"/g)]
        .every(([, key, text]) => safe.test(key) && allowed.has(key) && /^[\w\s+.,-]+$/.test(text)) ? '' : tag;
    }) === '';
  }

  return engine.keys.map(type => {
    const name = roles[type] ?? (engine.cats.includes(type) ? role[2] + type : role[3]);
    const vector = shapes[name];
    const c = engine.C[type]?.color;
    if (!/^[a-z0-9_]+$/.test(type) || !safeShape(vector) || !/^#[a-f0-9]{6}$/i.test(c || '')) {
      throw new Error('缺少有效的 Web 卡牌图标：' + type + ' / ' + name);
    }
    const ink = override.get(type) || '#' + bases(c).map((n, i) =>
      Math.round(n * weight + neutral[i] * (1 - weight)).toString(16).padStart(2, '0')).join('');
    return [type, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" color="' + ink +
      '" fill="none" stroke="' + ink + '" stroke-width="' + width +
      '" stroke-linecap="round" stroke-linejoin="round">' + vector + '</svg>\n'];
  });
}

function pngSize(buffer) {
  if (buffer.length < 33 || !buffer.subarray(0, 8).equals(PNG_MAGIC) ||
      buffer.toString('ascii', 12, 16) !== 'IHDR') throw new Error('无效 PNG');
  return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
}

function jpegSize(buffer) {
  if (buffer.length < 4 || buffer.readUInt16BE(0) !== 0xffd8 ||
      buffer.readUInt16BE(buffer.length - 2) !== 0xffd9) throw new Error('无效 JPEG');
  let i = 2;
  while (i + 4 < buffer.length && buffer[i++] === 0xff) {
    while (i < buffer.length && buffer[i] === 0xff) i++;
    const marker = buffer[i++];
    const length = buffer.readUInt16BE(i);
    if (length < 2 || i + length > buffer.length) break;
    if ([0xc0, 0xc1, 0xc2].includes(marker) && length >= 8) {
      return [buffer.readUInt16BE(i + 5), buffer.readUInt16BE(i + 3)];
    }
    i += length;
  }
  throw new Error('JPEG 缺少有效的尺寸信息');
}

function build() {
  const raster = findTool([['inkscape', '--version'], ['rsvg-convert', '--version'],
    ['magick', '-version'], ['convert', '-version']], 'SVG 光栅化');
  const jpeg = findTool([['magick', '-version'], ['convert', '-version'], ['ffmpeg', '-version']], 'JPEG 优化');

  // Use engine.C for every playable card; scan all numeric files as well, including
  // art reserved by engine.pictures or currently not referenced by the deck.
  const ids = new Set();
  for (const type of engine.keys) {
    const id = engine.C[type]?.art;
    if (!Number.isSafeInteger(id) || id < 0) throw new Error('引擎缺少有效牌面编号：' + type);
    ids.add(id);
  }
  for (const id of engine.pictures) {
    if (!Number.isSafeInteger(id) || id < 0) throw new Error('引擎缺少有效席位插画编号');
    ids.add(id);
  }
  for (const file of files(ART, /^(0|[1-9]\d*)\.svg$/)) ids.add(Number(path.basename(file, '.svg')));

  const avatars = files(ART, /^avatar\d+\.svg$/);
  const emotes = files(ART, /^emote-[a-z0-9_-]+\.svg$/);
  const tracks = files(SFX, /^[a-z0-9_-]+\.mp3$/i);
  const sceneEmotes = emotes.map(file => file.slice(6, -4));
  if (JSON.stringify(sceneEmotes) !== JSON.stringify(Object.keys(faces).sort())) {
    throw new Error('表情 PNG 的源文件必须与 Web 的快捷表情 ID 一致');
  }
  const glyphs = webGlyphs();
  fs.mkdirSync(MINIGAME, { recursive: true });
  const work = fs.mkdtempSync(path.join(MINIGAME, '.assets-stage-'));
  const stage = path.join(work, 'next');
  const previous = path.join(work, 'previous');
  const destination = path.join(MINIGAME, 'assets');
  fs.mkdirSync(stage);
  let restorePending = false;

  function item(relative, size) {
    const buffer = fs.readFileSync(path.join(stage, relative));
    if (!buffer.length) throw new Error('空资源：' + relative);
    const entry = { path: 'assets/' + relative, bytes: buffer.length };
    if (size) [entry.width, entry.height] = size(buffer);
    return entry;
  }

  function png(file, relative, edge) {
    if (!fs.existsSync(file)) throw new Error('缺少源插画：' + path.basename(file));
    const [width, height] = dimensions(file, edge);
    const output = path.join(stage, relative);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    if (raster === 'inkscape') {
      command(raster, [file, '--export-area-page', '--export-type=png', '--export-filename=' + output,
        '--export-width=' + width, '--export-height=' + height]);
    } else if (raster === 'rsvg-convert') {
      command(raster, ['-w', String(width), '-h', String(height), '-o', output, file]);
    } else {
      command(raster, ['-background', 'none', '-density', '192', file, '-filter', 'Lanczos',
        '-resize', width + 'x' + height + '!', '-strip', 'PNG32:' + output]);
    }
    const entry = item(relative, pngSize);
    if (entry.width !== width || entry.height !== height) throw new Error('光栅化尺寸不符：' + relative);
    return entry;
  }

  function background(name) {
    const source = path.join(ART, name);
    const output = path.join(stage, name);
    if (jpeg === 'ffmpeg') {
      command(jpeg, ['-hide_banner', '-loglevel', 'error', '-i', source, '-frames:v', '1',
        '-vf', 'scale=min(iw\\,' + BG_WIDTH + '):-2:flags=lanczos', '-q:v', '4',
        '-threads', '1', '-map_metadata', '-1', output]);
    } else {
      // Keep the original aspect ratio/composition; Canvas chooses its own crop.
      command(jpeg, [source, '-auto-orient', '-filter', 'Lanczos', '-resize', BG_WIDTH + 'x>',
        '-sampling-factor', '4:2:0', '-strip', '-quality', '86', output]);
    }
    return item(name, jpegSize);
  }

  try {
    const manifest = { version: 1, cards: Object.create(null), cardIcons: Object.create(null), avatars: Object.create(null),
      emotes: Object.create(null), sfx: Object.create(null) };
    for (const id of [...ids].sort((a, b) => a - b)) {
      manifest.cards[id] = png(path.join(ART, id + '.svg'), 'cards/' + id + '.png', CARD_EDGE);
    }
    const source = path.join(work, 'web-card-icon.svg');
    for (const [type, vector] of glyphs) {
      fs.writeFileSync(source, vector);
      manifest.cardIcons[type] = png(source, 'card-icons/' + type + '.png', CARD_ICON_EDGE);
    }
    for (const file of avatars) {
      const id = Number(file.match(/^avatar(\d+)\.svg$/)[1]);
      manifest.avatars[id] = png(path.join(ART, file), 'avatars/avatar' + id + '.png', ICON_EDGE);
    }
    for (const file of emotes) {
      manifest.emotes[file.slice(6, -4)] = png(path.join(ART, file), 'emotes/' + file.slice(0, -4) + '.png', ICON_EDGE);
    }
    manifest.back = png(path.join(ART, 'back.svg'), 'back.png', BACK_EDGE);
    manifest.bgLobby = background('bg-lobby.jpg');
    manifest.bgTable = background('bg-table.jpg');
    fs.mkdirSync(path.join(stage, 'sfx'));
    for (const file of tracks) {
      fs.copyFileSync(path.join(SFX, file), path.join(stage, 'sfx', file));
      manifest.sfx[file.slice(0, -4)] = item('sfx/' + file);
    }
    const json = JSON.stringify(manifest, null, 2) + '\n';
    // Native WeChat CommonJS resolves local modules as JavaScript, not JSON.
    // Emit both formats from one payload so external tooling keeps its JSON contract.
    const nativeModule = "'use strict';\n// Generated by tools/build-minigame-assets.cjs. Do not edit.\nmodule.exports = " +
      json.trimEnd() + ';\n';
    fs.writeFileSync(path.join(stage, 'manifest.json'), json);
    fs.writeFileSync(path.join(stage, 'manifest.js'), nativeModule);
    const entries = [...Object.values(manifest.cards), ...Object.values(manifest.cardIcons), ...Object.values(manifest.avatars),
      ...Object.values(manifest.emotes), ...Object.values(manifest.sfx), manifest.back, manifest.bgLobby, manifest.bgTable];
    const total = entries.reduce((sum, info) => sum + info.bytes, Buffer.byteLength(json) + Buffer.byteLength(nativeModule));
    if (total > BUDGET) throw new Error('资源超出 2.8 MiB：' + total + ' > ' + BUDGET + ' 字节');

    // Generate to a clean directory first, so converter errors or budget failures
    // leave the previous working pack alone; replacement removes stale assets.
    if (fs.existsSync(destination)) {
      fs.renameSync(destination, previous);
      restorePending = true;
    }
    try {
      fs.renameSync(stage, destination);
      restorePending = false;
    } catch (error) {
      if (restorePending) {
        fs.renameSync(previous, destination);
        restorePending = false;
      }
      throw error;
    }
    console.log('资源构建成功：' + Object.keys(manifest.cards).length + ' 牌面 PNG、' + glyphs.length + ' Web 角色图标、' + avatars.length +
      ' 头像、' + emotes.length + ' 表情、1 牌背、2 背景、' + tracks.length +
      ' 音频；共 ' + total + ' / ' + BUDGET + ' 字节（含清单）');
    console.log('转换工具：' + raster + ' (SVG) / ' + jpeg + ' (JPEG)');
  } finally {
    // If disk errors prevented rollback, preserve the old pack at previous.
    if (!restorePending) fs.rmSync(work, { recursive: true, force: true });
  }
}

try {
  build();
} catch (error) {
  console.error('小游戏资源构建失败：' + error.message);
  process.exitCode = 1;
}
