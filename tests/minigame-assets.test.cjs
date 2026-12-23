'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { inflateSync } = require('node:zlib');
const engine = require('../dist/engine.js');
const manifest = require('../minigame/assets/manifest.json');

const ROOT = path.resolve(__dirname, '..');
const ARTDIR = path.join(ROOT, 'dist', 'art');
const SFXDIR = path.join(ROOT, 'dist', 'sfx');
const MINIGAME = path.join(ROOT, 'minigame');
const ASSETS = path.join(MINIGAME, 'assets');
const PNG_MAGIC = Buffer.from('89504e470d0a1a0a', 'hex');
const crcLookup = Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = ((n >>> 1) ^ (n & 1 ? 0xedb88320 : 0)) >>> 0;
  return n;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const b of bytes) crc = (crc >>> 8) ^ crcLookup[(crc ^ b) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

function bytesFor(entry, expectedPath) {
  assert.ok(entry, 'missing manifest entry: ' + expectedPath);
  assert.equal(entry.path, 'assets/' + expectedPath);
  const bytes = fs.readFileSync(path.join(MINIGAME, entry.path));
  assert.ok(bytes.length > 0, entry.path);
  assert.equal(entry.bytes, bytes.length, entry.path);
  return bytes;
}

// Parse and verify every PNG chunk, not just a correctly named header. The
// generated images are small; cap inflated bytes to guard corrupt test data.
function pngDimensions(buffer) {
  assert.ok(buffer.subarray(0, 8).equals(PNG_MAGIC));
  let pos = 8;
  let size;
  const imageData = [];
  while (pos + 12 <= buffer.length) {
    const len = buffer.readUInt32BE(pos);
    const end = pos + 8 + len;
    assert.ok(end + 4 <= buffer.length, 'truncated PNG chunk');
    const kind = buffer.toString('ascii', pos + 4, pos + 8);
    assert.equal(buffer.readUInt32BE(end), crc32(buffer.subarray(pos + 4, end)), 'bad CRC: ' + kind);
    if (pos === 8) assert.equal(kind, 'IHDR');
    if (kind === 'IHDR') {
      assert.equal(len, 13);
      size = [buffer.readUInt32BE(pos + 8), buffer.readUInt32BE(pos + 12)];
    }
    if (kind === 'IDAT') imageData.push(buffer.subarray(pos + 8, end));
    if (kind === 'IEND') {
      assert.equal(len, 0);
      assert.equal(end + 4, buffer.length);
      assert.ok(size && imageData.length);
      assert.ok(inflateSync(Buffer.concat(imageData), { maxOutputLength: 2 * 1024 * 1024 }).length > 0);
      return size;
    }
    pos = end + 4;
  }
  assert.fail('missing PNG IEND');
}

function jpegDimensions(buffer) {
  assert.equal(buffer.readUInt16BE(0), 0xffd8);
  assert.equal(buffer.readUInt16BE(buffer.length - 2), 0xffd9);
  let pos = 2;
  let size;
  while (pos + 4 < buffer.length) {
    assert.equal(buffer[pos++], 0xff);
    while (buffer[pos] === 0xff) pos++;
    const marker = buffer[pos++];
    const len = buffer.readUInt16BE(pos);
    assert.ok(len >= 2 && pos + len < buffer.length);
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      assert.ok(len >= 8);
      size = [buffer.readUInt16BE(pos + 5), buffer.readUInt16BE(pos + 3)];
    }
    if (marker === 0xda) {
      assert.ok(size && pos + len < buffer.length - 2, 'missing JPEG data');
      return size;
    }
    pos += len;
  }
  assert.fail('missing JPEG scan');
}

function checkImage(entry, file, parser, minimum, longest) {
  const size = parser(bytesFor(entry, file));
  assert.deepEqual(size, [entry.width, entry.height], entry.path);
  assert.ok(Math.min(...size) >= minimum, entry.path + ' lacks the required resolution');
  if (longest) assert.equal(Math.max(...size), longest, entry.path);
  return size;
}

test('all playable and remaining original art is discoverable at full PNG quality', () => {
  assert.ok(engine.keys.length >= 21, 'the existing 21-card roster must remain covered');
  const source = fs.readdirSync(ARTDIR).filter(name => /^\d+\.svg$/.test(name)).map(name => name.slice(0, -4));
  assert.deepEqual(Object.keys(manifest.cards).sort(), source.sort());
  for (const type of engine.keys) assert.ok(manifest.cards[engine.C[type].art], type);
  for (const id of engine.pictures) assert.ok(manifest.cards[id], 'seat artwork ' + id);
  for (const id of source) checkImage(manifest.cards[id], 'cards/' + id + '.png', pngDimensions, 256, 320);
});

test('avatars, expressions and card back match the source inventory', () => {
  const names = fs.readdirSync(ARTDIR);
  const avatars = names.filter(name => /^avatar\d+\.svg$/.test(name)).map(name => name.slice(6, -4)).sort();
  const emotes = names.filter(name => /^emote-[a-z0-9_-]+\.svg$/.test(name)).map(name => name.slice(6, -4)).sort();
  assert.ok(avatars.length >= 8, 'less than eight source avatars');
  assert.ok(emotes.length >= 9, 'less than nine source stickers');
  assert.deepEqual(Object.keys(manifest.avatars).sort(), avatars);
  assert.deepEqual(Object.keys(manifest.emotes).sort(), emotes);
  for (const id of avatars) checkImage(manifest.avatars[id], 'avatars/avatar' + id + '.png', pngDimensions, 120, 128);
  for (const name of emotes) checkImage(manifest.emotes[name], 'emotes/emote-' + name + '.png', pngDimensions, 120, 128);
  checkImage(manifest.back, 'back.png', pngDimensions, 210, 320);
});

test('both optimized backgrounds are valid and keep the original proportions', () => {
  for (const [key, file] of [['bgLobby', 'bg-lobby.jpg'], ['bgTable', 'bg-table.jpg']]) {
    const entry = manifest[key];
    const [w, h] = checkImage(entry, file, jpegDimensions, 700, 1120);
    const original = fs.readFileSync(path.join(ARTDIR, file));
    const [sourceW, sourceH] = jpegDimensions(original);
    assert.ok(Math.abs((w / h) - (sourceW / sourceH)) < 0.005);
    assert.ok(entry.bytes < original.length);
  }
});

test('the portrait table matches the original Web illustration and both manifest formats agree', () => {
  const file = 'table-portrait.jpg';
  const bytes = bytesFor(manifest.bgPortrait, file);
  const [width, height] = jpegDimensions(bytes);
  assert.ok(width < height);
  assert.deepEqual([width, height], [manifest.bgPortrait.width, manifest.bgPortrait.height]);
  assert.deepEqual(bytes, fs.readFileSync(path.join(ROOT, 'web/src/features/table/art', file)));
  assert.deepEqual(require('../minigame/assets/manifest.js'), manifest);
});

test('all existing MP3 tracks are copied byte-for-byte', () => {
  const tracks = fs.readdirSync(SFXDIR).filter(name => /\.mp3$/i.test(name)).sort();
  assert.ok(tracks.filter(name => /^v-/.test(name)).length >= 14);
  assert.deepEqual(Object.keys(manifest.sfx).sort(), tracks.map(name => name.slice(0, -4)).sort());
  for (const name of tracks) {
    const bytes = bytesFor(manifest.sfx[name.slice(0, -4)], 'sfx/' + name);
    const hasID3 = bytes.toString('ascii', 0, 3) === 'ID3';
    const hasSync = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
    assert.ok(hasID3 || hasSync, name);
    assert.deepEqual(bytes, fs.readFileSync(path.join(SFXDIR, name)));
  }
});

test('the asset tree is fully represented in the manifest and fits its 2.8 MiB budget', () => {
  function walk(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walk(full);
      assert.ok(entry.isFile(), 'non-file inside generated assets');
      return [full];
    });
  }
  const entries = [...Object.values(manifest.cards), ...Object.values(manifest.avatars),
    ...Object.values(manifest.emotes), ...Object.values(manifest.sfx),
    ...(manifest.bgm ? [manifest.bgm] : []), ...Object.values(manifest.foley || {}),
    manifest.back, manifest.bgLobby, manifest.bgTable, manifest.bgPortrait];
  const expected = ['assets/manifest.js', 'assets/manifest.json', ...entries.map(info => info.path)].sort();
  const all = walk(ASSETS);
  assert.deepEqual(all.map(file => path.relative(MINIGAME, file).split(path.sep).join('/')).sort(), expected);
  const bytes = all.reduce((sum, file) => sum + fs.statSync(file).size, 0);
  assert.ok(bytes <= 2.8 * 1024 * 1024, bytes + ' bytes');
});

test('minigame runtime JS never uses require() on .json files (unsupported in WeChat Mini Games)', () => {
  function walkJs(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return walkJs(full);
      return entry.name.endsWith('.js') ? [full] : [];
    });
  }
  const offenders = [];
  for (const file of walkJs(MINIGAME)) {
    const src = fs.readFileSync(file, 'utf8');
    if (/require\s*\(\s*['"][^'"]+\.json['"]\s*\)/.test(src)) {
      offenders.push(path.relative(ROOT, file));
    }
  }
  assert.deepEqual(offenders, [], 'WeChat Mini Game runtime cannot require() .json modules');
});
