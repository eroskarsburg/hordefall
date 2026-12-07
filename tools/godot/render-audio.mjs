#!/usr/bin/env node
// Sintetiza offline os efeitos sonoros e a trilha da versão web (src/audio/sfx.ts) em arquivos WAV
// para a versão Godot (godot/assets/game/audio). Mesmas receitas: tons com rampa exponencial de
// frequência e envelope, ruído filtrado (biquad) e a trilha em ré menor (drone + coro + sinos).
// Uso: node tools/godot/render-audio.mjs  (roda dentro de tools/godot/sync-assets.sh)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = join(ROOT, 'godot/assets/game/audio');
const SR = 22050;

// RNG determinístico (mulberry32): o resultado é o mesmo a cada build
let seed = 12345;
const rnd = () => {
  let t = (seed = (seed + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

class Buf {
  constructor(sec) {
    this.d = new Float32Array(Math.ceil(sec * SR));
  }
}

const expRamp = (a, b, k) => a * Math.pow(b / a, k);

function osc(type, ph) {
  const p = ph - Math.floor(ph);
  switch (type) {
    case 'square': return p < 0.5 ? 1 : -1;
    case 'sawtooth': return 2 * p - 1;
    case 'triangle': return p < 0.5 ? 4 * p - 1 : 3 - 4 * p;
    default: return Math.sin(2 * Math.PI * p);
  }
}

/** Tom: frequência freq→to (exponencial) em `dur`, ataque de 5 ms e queda exponencial. */
function tone(b, freq, to, dur, vol, type = 'sine', delay = 0, detuneCents = 0) {
  const s0 = Math.floor(delay * SR);
  const n = Math.floor((dur + 0.02) * SR);
  const det = Math.pow(2, detuneCents / 1200);
  let ph = 0;
  for (let i = 0; i < n && s0 + i < b.d.length; i++) {
    const t = i / SR;
    const k = Math.min(1, t / dur);
    const f = expRamp(freq, Math.max(20, to), k) * det;
    ph += f / SR;
    let g;
    if (t < 0.005) g = expRamp(0.0001, vol, t / 0.005);
    else g = t < dur ? expRamp(vol, 0.0001, (t - 0.005) / (dur - 0.005)) : 0;
    b.d[s0 + i] += osc(type, ph) * g;
  }
}

/** Biquad (RBJ) com frequência variável. */
function biquad(type, f, q = 1) {
  const w = (2 * Math.PI * Math.min(f, SR * 0.45)) / SR;
  const cs = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  let b0, b1, b2;
  if (type === 'lowpass') [b0, b1, b2] = [(1 - cs) / 2, 1 - cs, (1 - cs) / 2];
  else if (type === 'highpass') [b0, b1, b2] = [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2];
  else [b0, b1, b2] = [al, 0, -al];
  const a0 = 1 + al;
  return [b0 / a0, b1 / a0, b2 / a0, (-2 * cs) / a0, (1 - al) / a0];
}

/** Ruído filtrado com frequência do filtro freq→to e queda exponencial. */
function burst(b, dur, vol, type, freq, to = freq, delay = 0) {
  const s0 = Math.floor(delay * SR);
  const n = Math.floor((dur + 0.02) * SR);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n && s0 + i < b.d.length; i++) {
    const t = i / SR;
    const k = Math.min(1, t / dur);
    const [b0, b1, b2, a1, a2] = biquad(type, expRamp(freq, Math.max(20, to), k));
    const x = rnd() * 2 - 1;
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    const g = t < dur ? expRamp(vol, 0.0001, k) : 0;
    b.d[s0 + i] += y * g;
  }
}

const SFX = {
  uiHover: (b) => { burst(b, 0.06, 0.05, 'bandpass', 3800, 2400); tone(b, 1900, 1700, 0.05, 0.015, 'triangle'); },
  uiConfirm: (b) => { [392, 588, 784].forEach((f, k) => tone(b, f, f * 0.995, 1.4 - k * 0.3, 0.07 / (k + 1), 'sine', k * 0.004)); tone(b, 98, 96, 1.2, 0.05); },
  uiOpen: (b) => { burst(b, 0.7, 0.06, 'bandpass', 900, 2600); burst(b, 0.5, 0.03, 'highpass', 5000, 3000, 0.15); },
  thunder: (b) => { burst(b, 2.4, 0.5, 'lowpass', 900, 60); burst(b, 1.6, 0.35, 'lowpass', 300, 40, 0.25); },
  hit: (b) => burst(b, 0.05, 0.08, 'highpass', 2500),
  crit: (b) => tone(b, 950, 500, 0.07, 0.07, 'square'),
  kill: (b) => tone(b, 320, 110, 0.06, 0.06, 'triangle'),
  gem: (b) => tone(b, 620, 900, 0.05, 0.08),
  gold: (b) => { tone(b, 1250, 1250, 0.05, 0.06); tone(b, 1650, 1650, 0.08, 0.05, 'sine', 0.05); },
  levelup: (b) => [523, 659, 784, 1046].forEach((f, k) => tone(b, f, f, 0.18, 0.12, 'triangle', k * 0.07)),
  hurt: (b) => { tone(b, 220, 70, 0.18, 0.18, 'sawtooth'); burst(b, 0.12, 0.15, 'lowpass', 900); },
  explode: (b) => { burst(b, 0.35, 0.3, 'lowpass', 1200, 80); tone(b, 110, 40, 0.3, 0.2); },
  shoot: (b) => tone(b, 520, 300, 0.05, 0.035, 'square'),
  zap: (b) => { tone(b, 1500, 180, 0.09, 0.05, 'sawtooth'); burst(b, 0.08, 0.06, 'bandpass', 3000); },
  chest: (b) => [392, 523, 659, 784, 1046].forEach((f, k) => tone(b, f, f * 1.01, 0.25, 0.1, 'triangle', k * 0.06)),
  shrine: (b) => [261, 329, 392, 523].forEach((f) => tone(b, f, f, 0.9, 0.06)),
  boss: (b) => { tone(b, 70, 45, 1.2, 0.3, 'sawtooth'); burst(b, 1, 0.2, 'lowpass', 300, 60); },
  dash: (b) => burst(b, 0.18, 0.12, 'bandpass', 600, 2400),
  jump: (b) => tone(b, 300, 520, 0.09, 0.06),
  heal: (b) => tone(b, 500, 950, 0.25, 0.1),
  evolve: (b) => [261, 392, 523, 659, 784, 1046, 1318].forEach((f, k) => tone(b, f, f, 0.3, 0.1, 'triangle', k * 0.08)),
  warn: (b) => { tone(b, 880, 880, 0.07, 0.06, 'square'); tone(b, 880, 880, 0.07, 0.06, 'square', 0.12); },
  click: (b) => tone(b, 1200, 900, 0.04, 0.06, 'square'),
  growl: (b) => { tone(b, 95, 55, 0.45, 0.16, 'sawtooth'); burst(b, 0.4, 0.08, 'lowpass', 400, 120); },
  blink: (b) => { tone(b, 1800, 200, 0.18, 0.05); burst(b, 0.15, 0.06, 'highpass', 4000, 1500); },
  bell: (b) => [[196, 0.14], [392, 0.07], [530, 0.05], [740, 0.03]].forEach(([f, v]) => tone(b, f, f * 0.995, 2.2, v)),
  ability: (b) => { tone(b, 140, 420, 0.3, 0.14, 'triangle'); burst(b, 0.35, 0.12, 'bandpass', 300, 2500); },
  altar: (b) => { tone(b, 110, 70, 1.2, 0.15, 'sawtooth'); [220, 233].forEach((f) => tone(b, f, f, 1.2, 0.05)); },
  heartbeat: (b) => { tone(b, 62, 40, 0.16, 0.32); tone(b, 58, 36, 0.14, 0.22, 'sine', 0.16); },
  caw: (b) => { tone(b, 820, 520, 0.12, 0.07, 'sawtooth'); tone(b, 760, 480, 0.14, 0.06, 'sawtooth', 0.16); },
  villainDown: (b) => [392, 311, 261, 196].forEach((f, k) => tone(b, f, f * 0.98, 0.5, 0.11, 'triangle', k * 0.14)),
};
// item: arpejo que sobe mais quanto maior a raridade (0..4)
for (let r = 0; r < 5; r++) SFX[`itemGet${r}`] = (b) => [523, 659, 784, 1046, 1318, 1568].slice(0, 2 + r).forEach((f, k) => tone(b, f, f * 1.01, 0.28, 0.09, 'triangle', k * 0.07));

const LEN = { uiConfirm: 1.5, thunder: 2.5, bell: 2.3, boss: 1.3, altar: 1.3, shrine: 1, evolve: 0.9, chest: 0.6, levelup: 0.5, villainDown: 1, uiOpen: 0.9, growl: 0.5 };

function wav(data, sr = SR) {
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  const k = peak > 0.98 ? 0.98 / peak : 1;
  const buf = Buffer.alloc(44 + data.length * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + data.length * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(data.length * 2, 40);
  for (let i = 0; i < data.length; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, data[i] * k)) * 32767), 44 + i * 2);
  return buf;
}

mkdirSync(OUT, { recursive: true });
for (const [name, fn] of Object.entries(SFX)) {
  const b = new Buf(LEN[name] ?? 0.45);
  fn(b);
  // ganho global (o compressor da web deixa tudo mais alto)
  for (let i = 0; i < b.d.length; i++) b.d[i] *= 2.2;
  writeFileSync(join(OUT, `${name}.wav`), wav(b.d));
}

// ---------------- Trilha: ré menor i–VI–iv–v (D, Bb, G, A), um acorde a cada 7,5 s ----------------
const CHORDS = [[146.8, 174.6, 220], [116.5, 146.8, 174.6], [98, 116.5, 146.8], [110, 130.8, 164.8]];
const STEP = 7.5;
const MUSIC_SEC = STEP * CHORDS.length * 2;
const m = new Buf(MUSIC_SEC);
// drone: duas serras desafinadas em 36,7 Hz num passa-baixa que oscila devagar + sub senoidal
{
  let p1 = 0, p2 = 0, p3 = 0, y1 = 0, y2 = 0, x1 = 0, x2 = 0;
  for (let i = 0; i < m.d.length; i++) {
    const t = i / SR;
    p1 += (36.7 * Math.pow(2, -7 / 1200)) / SR;
    p2 += (36.7 * Math.pow(2, 6 / 1200)) / SR;
    p3 += 73.4 / SR;
    // LFO com período que fecha o laço (MUSIC_SEC)
    const fc = 220 + 120 * Math.sin((2 * Math.PI * t) / MUSIC_SEC * 3);
    const [b0, b1, b2, a1, a2] = biquad('lowpass', fc, 0.7);
    const x = (osc('sawtooth', p1) + osc('sawtooth', p2)) * 0.09;
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    m.d[i] += y + Math.sin(2 * Math.PI * p3) * 0.06;
  }
}
// coro: cada acorde em triângulos desafinados, entrada lenta (2,5 s) e saída longa; sinos ocasionais
for (let c = 0; c < CHORDS.length * 2; c++) {
  const chord = CHORDS[c % CHORDS.length];
  const t0 = c * STEP;
  const dur = 9;
  for (const f of chord) {
    for (const det of [-5, 5]) {
      const s0 = Math.floor(t0 * SR);
      let ph = 0;
      const ff = f * Math.pow(2, det / 1200);
      for (let i = 0; i < dur * SR; i++) {
        const t = i / SR;
        const g = t < 2.5 ? expRamp(0.0001, 0.025, t / 2.5) : expRamp(0.025, 0.0001, (t - 2.5) / (dur - 2.5));
        ph += ff / SR;
        m.d[(s0 + i) % m.d.length] += osc('triangle', ph) * g;
      }
    }
  }
  if (rnd() < 0.55) {
    const f = chord[Math.floor(rnd() * 3)] * 4;
    const bt = t0 + 1 + rnd() * 4;
    const s0 = Math.floor(bt * SR);
    for (let i = 0; i < 4 * SR; i++) {
      const t = i / SR;
      const g = t < 0.01 ? expRamp(0.0001, 0.03, t / 0.01) : expRamp(0.03, 0.0001, (t - 0.01) / 3.99);
      m.d[(s0 + i) % m.d.length] += Math.sin(2 * Math.PI * f * t) * g;
    }
  }
}
// passa-baixa geral de 1400 Hz (como no bus da web)
{
  const [b0, b1, b2, a1, a2] = biquad('lowpass', 1400, 0.7);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < m.d.length; i++) {
    const x = m.d[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    m.d[i] = y * 2.4;
  }
}
writeFileSync(join(OUT, 'music.wav'), wav(m.d));
console.log(`áudio: ${Object.keys(SFX).length} efeitos + trilha (${MUSIC_SEC} s) em ${OUT}`);
