// Mixes the chair sounds into the voiceover each time the lever, the gas or the valve moves: voiceover.wav -> soundtrack.wav.
// They are made here from short bursts of noise and a few fast-fading tones (metal, rubber, rushing gas), so no sound file is needed.
import { readFileSync, writeFileSync } from 'node:fs';
import { SOUNDS, seat } from '../src/times.js';
const wav = readFileSync('voiceover.wav'); let p = 12, sr = 24000, data; while (p < wav.length) { const id = wav.toString('latin1', p, p + 4), n = wav.readUInt32LE(p + 4); if (id === 'fmt ') { if (wav.readUInt16LE(p + 10) !== 1 || wav.readUInt16LE(p + 22) !== 16) throw new Error('expected mono 16-bit wav'); sr = wav.readUInt32LE(p + 12); } if (id === 'data') { data = wav.subarray(p + 8, p + 8 + n); break; } p += 8 + n + (n & 1); }
const out = Float32Array.from({ length: data.length >> 1 }, (_, i) => data.readInt16LE(i * 2) / 32768); let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
function click(t, gain, pitch) {       // two contacts 7 ms apart: the lever takes up the slack, then hits the pin
  const s0 = Math.round(t * sr), tones = [[310, 0.55, 0.016], [1750, 0.42, 0.009], [2900, 0.40, 0.006], [4300, 0.30, 0.0045], [6100, 0.18, 0.003]];
  for (const [dt, k] of [[0, 0.55], [0.007, 1]]) { let lp = 0; const s = s0 + Math.round(dt * sr), ph = tones.map(() => rnd() * 3); for (let i = 0; i < sr * 0.09 && s + i < out.length; i++) { if (s + i < 0) continue; const x = i / sr, on = Math.min(1, x / 0.0004); const w = rnd(); lp += 0.55 * (w - lp); let y = (w - lp) * 0.9 * Math.exp(-x / 0.0022); tones.forEach(([f, a, d], j) => { y += a * Math.sin(2 * Math.PI * f * pitch * x + ph[j]) * Math.exp(-x / d); }); out[s + i] += y * on * k * gain; } }
}
// gas rushing through a small gap: soft band of noise that follows how fast the seat moves, with a slow flutter
function hiss(t, len, gain) {
  const s0 = Math.round(t * sr), n = Math.round(len * sr), v = Float32Array.from({ length: 201 }, (_, k) => { const x = t + len * k / 200; return Math.abs(seat(x + 0.02) - seat(x - 0.02)); }), top = Math.max(...v); let lo = 0, lo2 = 0, hi = 0, fl = 0, env = 0;
  for (let i = 0; i < n + sr * 0.12 && s0 + i < out.length; i++) { const u = Math.min(1, i / n) * 200, k = Math.min(199, u | 0), sp = i < n ? Math.sqrt((v[k] + (v[k + 1] - v[k]) * (u - k)) / top) : 0; env += (sp - env) / (sr * 0.018); fl += (rnd() - fl) * 0.0009; const w = rnd(); lo += 0.62 * (w - lo); lo2 += 0.62 * (lo - lo2); hi += 0.33 * (lo2 - hi); out[s0 + i] += (lo2 - hi) * env * gain * (1 + 5 * fl); }
}
function ring(t, gain, tones) { const s = Math.round(t * sr); for (let i = 0; i < sr * 0.35 && s + i < out.length; i++) { const x = i / sr; let y = 0; for (const [f, a, d] of tones) y += a * Math.sin(2 * Math.PI * f * x) * Math.exp(-x / d); out[s + i] += y * gain * Math.min(1, x / 0.0008); } }
const thump = (t, g) => ring(t, g, [[95, 1, 0.045], [185, 0.6, 0.025]]);
const K = { lever: (t, d, b) => { click(t, b ? 0.30 : 0.26, 0.9); thump(t + 0.007, 0.10); ring(t + 0.007, 0.03, [[1420, 0.5, 0.05], [2310, 0.3, 0.03]]); }, hiss: (t, d, b) => hiss(t, d, b ? 0.13 : 0.17),
  thunk: (t, d, b) => { const g = b ? 1.25 : 1; thump(t, 0.42 * g); ring(t, 0.16 * g, [[240, 0.8, 0.03], [420, 0.4, 0.018]]); click(t + 0.002, 0.13 * g, 0.6); } };
const n = SOUNDS.length; for (const s of SOUNDS) K[s.k](s.t, s.d, s.big);
let peak = 0; for (const x of out) peak = Math.max(peak, Math.abs(x)); const g = Math.min(1, 0.95 / peak), body = Buffer.alloc(out.length * 2); out.forEach((x, i) => body.writeInt16LE(Math.round(x * g * 32767), i * 2));
const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + body.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(body.length, 40);
writeFileSync('soundtrack.wav', Buffer.concat([h, body])); console.log(`soundtrack.wav: ${n} chair sounds, peak ${(peak * g).toFixed(2)}, voice level x${g.toFixed(2)}`);
