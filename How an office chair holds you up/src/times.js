// When things happen: scenes and words from timeline.json, and everything the chair does. Used by the picture and by the sounds.
import TL from './timeline.json' with { type: 'json' };
export { TL };
export const S = Object.fromEntries(TL.scenes.map((s) => [s.id, s]));
// smooth path through keyed values, never overshoots
export function track(keys) {
  const n = keys.length, D = keys[0].length, tan = keys.map((k, i) => (i === 0 || i === n - 1 ? k.map(() => 0) : k.map((_, d) => { const a = (k[d] - keys[i - 1][d]) / (k[0] - keys[i - 1][0]), b = (keys[i + 1][d] - k[d]) / (keys[i + 1][0] - k[0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); })));
  for (let i = 1; i < n; i++) if (keys[i][0] <= keys[i - 1][0]) throw new Error(`keys out of order at ${keys[i][0]}`);
  return (T) => { if (T <= keys[0][0]) return keys[0]; if (T >= keys[n - 1][0]) return keys[n - 1]; let i = 0; while (T > keys[i + 1][0]) i++; const h = keys[i + 1][0] - keys[i][0], s = (T - keys[i][0]) / h, q = s * s, c = q * s, o = [];
    for (let d = 0; d < D; d++) o.push((2 * c - 3 * q + 1) * keys[i][d] + (c - 2 * q + s) * h * tan[i][d] + (3 * q - 2 * c) * keys[i + 1][d] + (c - q) * h * tan[i + 1][d]); return o; };
}
export const one = (...k) => { const f = track(k); return (t) => f(t)[1]; };
// height of the seat (1 = 10 cm), 0 = highest
export const seat = one([1.25, 0], [3.2, -0.72], [3.32, -0.75], [3.5, -0.73], [6.3, -0.73], [7.6, -0.15], [23.35, -0.15], [23.85, 0.0], [24.6, -0.42], [25.35, -0.15], [27.2, -0.15], [28.35, -0.345], [28.75, -0.29], [29.15, -0.31], [31.9, -0.36], [34.4, -0.36], [35.1, -0.30], [44.1, -0.30], [49.3, -0.98], [49.75, -1.0], [50.0, -0.985], [54.1, -0.985], [55.1, -0.95], [62.9, -0.95], [64.5, -0.60], [68.5, -0.13], [69.2, -0.10], [77.19, -0.10], [78.94, -0.62], [79.14, -0.60]);
// lever: 0 = at rest, 1 = pulled up, valve open
export const lever = one([0.35, 0], [0.95, 1], [2.95, 1], [3.2, 0], [42.15, 0], [43.45, 1], [49.05, 1], [49.75, 0], [55.15, 0], [55.75, 0.35], [61.75, 0.35], [62.5, 1], [69.05, 1], [69.4, 0], [76.79, 0], [77.14, 1], [78.84, 1], [79.04, 0]);
// the little door: after standing up, the lever first only takes up the slack (0.35), then pushes the door open
export const valve = (t) => (t < 54.5 || t > 66 ? lever(t) : Math.max(0, (lever(t) - 0.35) / 0.65));
// share of the gas that sits above the plug: only changes while the valve is open
const prog = (a, b) => (t) => Math.min(1, Math.max(0, (seat(t) - seat(a)) / (seat(b) - seat(a))));
const share = (h) => (1.58 + h) / 1.86, F0 = share(-0.15), F1 = share(-1), sink = prog(44.1, 49.75), rise = prog(62.9, 69.2);
export const above = (t) => (t < 44.1 ? F0 : t < 50 ? F0 + (F1 - F0) * sink(t) : t < 62.9 ? F1 : F1 + (F0 - F1) * rise(t));
export const FLOW = [{ a: 44.1, b: 49.75, dir: 1 }, { a: 62.9, b: 69.2, dir: -1 }];
// lever: it clicks as it is pulled; hiss: gas rushing through the open valve (as loud as the seat is fast); thunk: the little door shuts. big = the close-up of the valve
export const SOUNDS = [
  { k: 'lever', t: 0.80 }, { k: 'hiss', t: 1.25, d: 1.95 }, { k: 'thunk', t: 3.17 },
  { k: 'lever', t: 43.22, big: 1 }, { k: 'hiss', t: 44.05, d: 5.65, big: 1 }, { k: 'thunk', t: 49.68, big: 1 },
  { k: 'lever', t: 62.05, big: 1 }, { k: 'hiss', t: 62.85, d: 6.2, big: 1 }, { k: 'thunk', t: 69.36, big: 1 },
  { k: 'lever', t: 77.02 }, { k: 'hiss', t: 77.19, d: 1.80 }, { k: 'thunk', t: 79.00 },
];
