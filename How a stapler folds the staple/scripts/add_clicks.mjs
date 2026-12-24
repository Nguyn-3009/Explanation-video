// Mixes a click into the voiceover each time the stapler moves: voiceover.wav -> soundtrack.wav.
// The click is made here from short bursts of noise and a few fast-fading tones (plastic and metal), so no sound file is needed.
import { readFileSync, writeFileSync } from 'node:fs';
import { SOUNDS } from '../src/times.js';
const wav = readFileSync('voiceover.wav'); let p = 12, sr = 24000, data; while (p < wav.length) { const id = wav.toString('latin1', p, p + 4), n = wav.readUInt32LE(p + 4); if (id === 'fmt ') { if (wav.readUInt16LE(p + 10) !== 1 || wav.readUInt16LE(p + 22) !== 16) throw new Error('expected mono 16-bit wav'); sr = wav.readUInt32LE(p + 12); } if (id === 'data') { data = wav.subarray(p + 8, p + 8 + n); break; } p += 8 + n + (n & 1); }
const out = Float32Array.from({ length: data.length >> 1 }, (_, i) => data.readInt16LE(i * 2) / 32768); let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
function click(t, gain, pitch) {       // two contacts 7 ms apart: teeth snap, then the part lands
  const s0 = Math.round(t * sr), tones = [[310, 0.55, 0.016], [1750, 0.42, 0.009], [2900, 0.40, 0.006], [4300, 0.30, 0.0045], [6100, 0.18, 0.003]];
  for (const [dt, k] of [[0, 0.55], [0.007, 1]]) { let lp = 0; const s = s0 + Math.round(dt * sr), ph = tones.map(() => rnd() * 3); for (let i = 0; i < sr * 0.09 && s + i < out.length; i++) { if (s + i < 0) continue; const x = i / sr, on = Math.min(1, x / 0.0004); const w = rnd(); lp += 0.55 * (w - lp); let y = (w - lp) * 0.9 * Math.exp(-x / 0.0022); tones.forEach(([f, a, d], j) => { y += a * Math.sin(2 * Math.PI * f * pitch * x + ph[j]) * Math.exp(-x / d); }); out[s + i] += y * on * k * gain; } }
}
// press: a low crunch then a click; back: the spring snapping it open; snap: one staple breaking loose; soft: slow-motion parts
const K = { press: (t) => { click(t, 0.34, 0.62); click(t + 0.022, 0.30, 0.9); }, back: (t) => { click(t, 0.20, 0.8); click(t + 0.045, 0.10, 1.2); }, snap: (t) => click(t, 0.22, 1.35), soft: (t) => click(t, 0.18, 0.55) };
const n = SOUNDS.length; for (const s of SOUNDS) K[s.k](s.t);
let peak = 0; for (const x of out) peak = Math.max(peak, Math.abs(x)); const g = Math.min(1, 0.95 / peak), body = Buffer.alloc(out.length * 2); out.forEach((x, i) => body.writeInt16LE(Math.round(x * g * 32767), i * 2));
const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + body.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(sr, 24); h.writeUInt32LE(sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(body.length, 40);
writeFileSync('soundtrack.wav', Buffer.concat([h, body])); console.log(`soundtrack.wav: ${n} stapler sounds, peak ${(peak * g).toFixed(2)}, voice level x${g.toFixed(2)}`);
