'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SFX_DIR = path.join(ROOT, 'minigame/assets/sfx');
const MANIFEST_PATH = path.join(ROOT, 'minigame/assets/manifest.json');
const MANIFEST_JS_PATH = path.join(ROOT, 'minigame/assets/manifest.js');
const SAMPLE_RATE = 16000;

function hasFfmpeg() {
  const res = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  return res.status === 0;
}

// Exact synthesis of dist/bgm.js ("夜市收摊前" · 8 bars in D major pentatonic, 80 bpm)
function synthBgm() {
  const rate = SAMPLE_RATE, step = rate * 0.375, bar = 8 * step;
  const out = new Float32Array(Math.round(8 * bar));
  const notes = new Map();
  function pluck(at, midi, level, soft = false) {
    const key = midi + ':' + soft;
    if (!notes.has(key)) {
      const length = soft ? 1.8 : 1.15;
      const wave = new Float32Array(Math.round(rate * length));
      const w = 2 * Math.PI * 440 * (2 ** ((midi - 69) / 12)) / rate;
      for (let i = 0; i < wave.length; i++) {
        const t = i / rate, x = w * i;
        const env = Math.min(1, t / (soft ? 0.035 : 0.008)) * Math.exp(-7 * t / length);
        wave[i] = env * (Math.sin(x) + (soft ? 0.09 : 0.28) * Math.exp(-8 * t) * Math.sin(2.01 * x));
      }
      notes.set(key, wave);
    }
    const wave = notes.get(key), start = Math.round(at * step);
    for (let i = 0; i < wave.length; i++) out[(start + i) % out.length] += wave[i] * level;
  }
  const chords = [[38, 57, 66], [47, 54, 62], [43, 59, 62], [45, 57, 64],
    [38, 57, 66], [43, 59, 62], [45, 57, 64], [38, 54, 62]];
  const melody = [
    [66, 0, 69, 71, 0, 69, 0, 64], [66, 0, 0, 62, 0, 0, 0, 0],
    [62, 64, 0, 66, 0, 69, 71, 0], [69, 0, 64, 0, 0, 0, 0, 0],
    [69, 0, 71, 74, 0, 71, 0, 69], [66, 0, 64, 0, 62, 0, 0, 0],
    [64, 0, 66, 69, 0, 64, 0, 0], [62, 0, 0, 0, 0, 0, 0, 0],
  ];
  chords.forEach(([bass, low, high], i) => {
    const at = i * 8;
    pluck(at, bass, 0.125, true);
    pluck(at + 1, low, 0.072, true);
    pluck(at + 4, high, 0.055, true);
    melody[i].forEach((pitch, j) => { if (pitch) pluck(at + j, pitch, 0.107); });
    if (i % 2) pluck(at + 6.1, high + 12, 0.038);
  });
  return out;
}

// Offline synthesizer matching dist/foley.js parameters
function makeFoleyNoise() {
  const frames = Math.ceil(SAMPLE_RATE * 0.42);
  const data = new Float32Array(frames);
  let seed = 0x305845;
  for (let i = 0; i < frames; i++) {
    seed = (Math.imul(1103515245, seed) + 12345) >>> 0;
    data[i] = seed / 2147483648 - 1;
  }
  return data;
}
const NOISE = makeFoleyNoise();

function oscSample(type, phase) {
  const p = phase - Math.floor(phase);
  if (type === 'triangle') return p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
  if (type === 'sawtooth') return 2 * p - 1;
  return Math.sin(2 * Math.PI * p);
}

function renderCue(durationSec, build) {
  const out = new Float32Array(Math.max(1, Math.ceil(durationSec * SAMPLE_RATE)));
  function envAt(t, dur, peak, attack = 0.011) {
    const a = Math.min(attack, dur * 0.13);
    if (t <= 0 || t >= dur) return 0;
    if (t < a) return 0.0001 * ((peak / 0.0001) ** (t / a));
    return peak * ((0.0001 / peak) ** ((t - a) / (dur - a)));
  }
  function tone(delay, hz, end, dur, peak, type = 'sine', attack = 0.011) {
    const start = Math.round(delay * SAMPLE_RATE);
    const len = Math.ceil(dur * SAMPLE_RATE);
    let phase = 0;
    for (let i = 0; i < len && start + i < out.length; i++) {
      const t = i / SAMPLE_RATE;
      const f = hz * ((end / hz) ** (t / dur));
      phase += f / SAMPLE_RATE;
      out[start + i] += oscSample(type, phase) * envAt(t, dur, peak, attack) * 0.76;
    }
  }
  function paper(delay, center, end, dur, peak, filter = 'bandpass', attack = 0.011) {
    const start = Math.round(delay * SAMPLE_RATE);
    const len = Math.ceil(dur * SAMPLE_RATE);
    let y1 = 0, y2 = 0, x1 = 0, x2 = 0;
    const Q = 0.85;
    for (let i = 0; i < len && start + i < out.length; i++) {
      const t = i / SAMPLE_RATE;
      const fc = Math.min(SAMPLE_RATE * 0.45, Math.max(40, center * ((end / center) ** (t / dur))));
      const w0 = 2 * Math.PI * fc / SAMPLE_RATE;
      const cos = Math.cos(w0), sin = Math.sin(w0), alpha = sin / (2 * Q);
      let b0, b1, b2;
      if (filter === 'lowpass') {
        b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
      } else {
        b0 = alpha; b1 = 0; b2 = -alpha;
      }
      const a0 = 1 + alpha, a1 = -2 * cos, a2 = 1 - alpha;
      const x = NOISE[i % NOISE.length];
      const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      out[start + i] += y * envAt(t, dur, peak, attack) * 0.76;
    }
  }
  build({ tone, paper });
  return out;
}

const FOLEY_SPECS = {
  tap: () => renderCue(0.16, ({ paper, tone }) => {
    paper(0, 2500, 6200, 0.045, 0.14); tone(0, 650, 950, 0.048, 0.12);
  }),
  lift: () => renderCue(0.16, ({ paper, tone }) => {
    paper(0, 2100, 5400, 0.058, 0.16); tone(0, 480, 820, 0.055, 0.13);
  }),
  snap: () => renderCue(0.16, ({ paper, tone }) => {
    paper(0, 3200, 1400, 0.052, 0.16); tone(0, 520, 310, 0.064, 0.14, 'triangle');
  }),
  deal: () => renderCue(0.32, ({ paper, tone }) => {
    for (let i = 0; i < 4; i++) paper(i * 0.054, i % 2 ? 5100 : 2400, i % 2 ? 980 : 5500, 0.063, 0.22);
    tone(0.18, 300, 135, 0.08, 0.14, 'triangle');
  }),
  shuffle: () => renderCue(0.34, ({ paper, tone }) => {
    for (let i = 0; i < 4; i++) paper(i * 0.054, i % 2 ? 5100 : 2400, i % 2 ? 980 : 5500, 0.063, 0.24);
    tone(0.18, 300, 135, 0.08, 0.15, 'triangle');
  }),
  draw: () => renderCue(0.18, ({ paper, tone }) => {
    paper(0, 1480, 4380, 0.125, 0.2); tone(0.051, 370, 175, 0.075, 0.14, 'triangle');
  }),
  play: () => renderCue(0.24, ({ paper, tone }) => {
    paper(0, 1850, 5900, 0.085, 0.2); paper(0.075, 3400, 800, 0.062, 0.34, 'lowpass', 0.002);
    tone(0.075, 198, 82, 0.11, 0.3, 'triangle', 0.003);
  }),
  nope: () => renderCue(0.24, ({ paper, tone }) => {
    paper(0, 6200, 780, 0.09, 0.26); tone(0, 420, 240, 0.11, 0.24, 'triangle');
    tone(0.055, 260, 115, 0.14, 0.24, 'sawtooth');
  }),
  defuse: () => renderCue(0.45, ({ paper, tone }) => {
    paper(0, 5400, 3200, 0.055, 0.24); paper(0.042, 4600, 1800, 0.048, 0.2);
    [587.33, 783.99, 987.77, 1318.5].forEach((f, i) => tone(0.055 + i * 0.055, f, f * 1.005, 0.18, 0.16));
  }),
  boom: () => renderCue(0.38, ({ paper, tone }) => {
    paper(0, 3500, 160, 0.26, 0.45, 'lowpass', 0.002);
    tone(0, 185, 42, 0.32, 0.4, 'triangle', 0.003);
    tone(0.02, 95, 32, 0.23, 0.26, 'sawtooth');
  }),
  attack: () => renderCue(0.22, ({ paper, tone }) => {
    paper(0, 4300, 1000, 0.055, 0.26, 'bandpass', 0.002);
    tone(0, 310, 130, 0.072, 0.22, 'sawtooth'); tone(0.052, 330, 98, 0.11, 0.3, 'triangle', 0.003);
  }),
  peek: () => renderCue(0.28, ({ tone }) => {
    [523.25, 659.25, 783.99].forEach((f, i) => tone(i * 0.045, f, f * 1.02, 0.11, 0.14));
  }),
  win: () => renderCue(0.65, ({ tone }) => {
    [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(i * 0.072, f, f, 0.28, 0.18));
  }),
};

function encodeWav(samples, sampleRate = SAMPLE_RATE) {
  const bytes = samples.length * 2;
  const buf = Buffer.alloc(44 + bytes);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + bytes, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(bytes, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  return buf;
}

function writeAudioFile(stem, samples, useMp3) {
  fs.mkdirSync(SFX_DIR, { recursive: true });
  const wavBuf = encodeWav(samples);
  if (useMp3) {
    const tmpWav = path.join(os.tmpdir(), 'miao-' + stem + '-' + process.pid + '.wav');
    const outMp3 = path.join(SFX_DIR, stem + '.mp3');
    fs.writeFileSync(tmpWav, wavBuf);
    const res = spawnSync('ffmpeg', ['-y', '-i', tmpWav, '-ar', String(SAMPLE_RATE), '-ac', '1', '-b:a', stem === 'bgm' ? '48k' : '32k', outMp3], { stdio: 'ignore' });
    fs.rmSync(tmpWav, { force: true });
    if (res.status === 0 && fs.existsSync(outMp3)) {
      const legacyWav = path.join(SFX_DIR, stem + '.wav');
      if (fs.existsSync(legacyWav)) fs.rmSync(legacyWav, { force: true });
      return { rel: 'assets/sfx/' + stem + '.mp3', bytes: fs.statSync(outMp3).size };
    }
  }
  const outWav = path.join(SFX_DIR, stem + '.wav');
  fs.writeFileSync(outWav, wavBuf);
  return { rel: 'assets/sfx/' + stem + '.wav', bytes: wavBuf.length };
}

function normalizePeak(samples, targetPeak) {
  let max = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > max) max = a;
  }
  if (max < 1e-6) return samples;
  const gain = targetPeak / max;
  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = Math.max(-1, Math.min(1, samples[i] * gain));
  return out;
}

function buildAudio() {
  const useMp3 = hasFfmpeg();
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  const bgm = writeAudioFile('bgm', normalizePeak(synthBgm(), 0.72), useMp3);
  manifest.bgm = { path: bgm.rel, bytes: bgm.bytes };
  manifest.foley = {};
  let added = bgm.bytes;
  for (const [name, fn] of Object.entries(FOLEY_SPECS)) {
    const out = writeAudioFile('f-' + name, normalizePeak(fn(), 0.88), useMp3);
    manifest.foley[name] = { path: out.rel, bytes: out.bytes };
    added += out.bytes;
  }
  const jsonText = JSON.stringify(manifest, null, 2) + '\n';
  fs.writeFileSync(MANIFEST_PATH, jsonText);
  fs.writeFileSync(MANIFEST_JS_PATH, "'use strict';\nmodule.exports = " + jsonText.trimEnd() + ';\n');
  return { bgm: bgm.rel, foleyCount: Object.keys(FOLEY_SPECS).length, addedBytes: added, format: useMp3 ? 'mp3' : 'wav' };
}

if (require.main === module) {
  const result = buildAudio();
  console.log('Built minigame audio:', JSON.stringify(result));
}

module.exports = { buildAudio, synthBgm, FOLEY_SPECS };
