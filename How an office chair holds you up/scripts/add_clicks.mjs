// Mixes the stapler sounds into the voiceover each time the stapler moves: voiceover.wav -> soundtrack.wav.
// They are made here from short bursts of noise and a few fast-fading tones (plastic and metal), so no sound file is needed.
import { readFileSync, writeFileSync } from 'node:fs';
import { SOUNDS } from '../src/times.js';
const wav = readFileSync('voiceover.wav'); let p = 12, sr = 24000, data; while (p < wav.length) { const id = wav.toString('latin1', p, p + 4), n = wav.readUInt32LE(p + 4); if (id === 'fmt ') { if (wav.readUInt16LE(p + 10) !== 1 || wav.readUInt16LE(p + 22) !== 16) throw new Error('expected mono 16-bit wav'); sr = wav.readUInt32LE(p + 12); } if (id === 'data') { data = wav.subarray(p + 8, p + 8 + n); break; } p += 8 + n + (n & 1); }
const out = Float32Array.from({ length: data.length >> 1 }, (_, i) => data.readInt16LE(i * 2) / 32768); let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
function click(t, gain, pitch) {       // two contacts 7 ms apart: teeth snap, then the part lands
  const s0 = Math.round(t * sr), tones = [[310, 0.55, 0.016], [1750, 0.42, 0.009], [2900, 0.40, 0.006], [4300, 0.30, 0.0045], [6100, 0.18, 0.003]];
  for (const [dt, k] of [[0, 0.55], [0.007, 1]]) { let lp = 0; const s = s0 + Math.round(dt * sr), ph = tones.map(() => rnd() * 3); for (let i = 0; i < sr * 0.09 && s + i < out.length; i++) { if (s + i < 0) continue; const x = i / sr, on = Math.min(1, x / 0.0004); const w = rnd(); lp += 0.55 * (w - lp); let y = (w - lp) * 0.9 * Math.exp(-x / 0.0022); tones.forEach(([f, a, d], j) => { y += a * Math.sin(2 * Math.PI * f * pitch * x + ph[j]) * Math.exp(-x / d); }); out[s + i] += y * on * k * gain; } }
}
// many tiny random ticks in a row: crunching paper, bending wire. lo..hi is the tone range of the ticks
function crunch(t, len, gain, count, lo, hi) {
  for (let c = 0; c < count; c++) { const u = (c + 0.5 + 0.45 * rnd()) / count, s = Math.round((t + u * len) * sr), f = lo * Math.pow(hi / lo, (rnd() + 1) / 2), a = gain * (0.45 + 0.55 * Math.abs(rnd())) * Math.sin(Math.PI * (0.12 + 0.82 * u)), d = 0.0012 + 0.0022 * Math.abs(rnd()); let lp = 0;
    for (let i = 0; i < sr * 0.02 && s + i < out.length; i++) { const x = i / sr, w = rnd(); lp += 0.4 * (w - lp); out[s + i] += a * Math.min(1, x / 0.0003) * Math.exp(-x / d) * (0.6 * (w - lp) + 0.7 * Math.sin(2 * Math.PI * f * x)); } }
}
function ring(t, gain, tones) { const s = Math.round(t * sr); for (let i = 0; i < sr * 0.35 && s + i < out.length; i++) { const x = i / sr; let y = 0; for (const [f, a, d] of tones) y += a * Math.sin(2 * Math.PI * f * x) * Math.exp(-x / d); out[s + i] += y * gain * Math.min(1, x / 0.0008); } }
const thump = (t, g) => ring(t, g, [[95, 1, 0.045], [185, 0.6, 0.025]]), spring = (t, g) => ring(t, g, [[1180, 0.5, 0.05], [1890, 0.35, 0.035], [2740, 0.2, 0.02]]);
// press: crunch through the paper, then the stapler bottoms out; back: it springs open; snap: one staple breaks loose; paper: legs go through; bend: wire creaking in slow motion; slide: the row moves up; turn: the plate drops in
const K = { press: (t) => { crunch(t - 0.055, 0.07, 0.30, 16, 700, 3600); thump(t, 0.34); click(t + 0.012, 0.34, 0.72); }, back: (t) => { click(t, 0.17, 0.85); spring(t, 0.05); thump(t + 0.03, 0.10); click(t + 0.05, 0.10, 1.15); },
  snap: (t) => { click(t, 0.24, 1.35); spring(t, 0.03); }, paper: (t) => { crunch(t, 0.32, 0.15, 30, 900, 4200); thump(t + 0.02, 0.10); }, bend: (t, d) => crunch(t, d, 0.055, Math.round(d * 26), 1300, 3000), slide: (t) => { crunch(t - 0.10, 0.11, 0.08, 12, 2200, 5200); click(t + 0.015, 0.22, 1.2); }, turn: (t) => { thump(t, 0.16); click(t, 0.26, 0.95); } };
const n = SOUNDS.length; for (const s of SOUNDS) K[s.k](s.t, s.d);
let peak = 0; for (const x of out) peak = Math.max(peak, Math.abs(x)); const g = Math.min(1, 0.95 / peak), body = Buffer.alloc(out.length * 2); out.forEach((x, i) => body.writeInt16LE(Math.round(x * g * 32767), i * 2));
const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + body.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(body.length, 40);
writeFileSync('soundtrack.wav', Buffer.concat([h, body])); console.log(`soundtrack.wav: ${n} stapler sounds, peak ${(peak * g).toFixed(2)}, voice level x${g.toFixed(2)}`);
