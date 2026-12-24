// When things happen: scenes and words from timeline.json, and everything the stapler does. Used by the picture and by the sounds.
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
const one = (...k) => { const f = track(k); return (t) => f(t)[1]; };
// how far the stapler is open (1 = at rest, 0 = closed, 4.5 = swung wide open)
export const open = one([0.30, 1], [0.62, 0], [0.98, 0], [1.35, 1], [18.7, 1], [19.7, 0], [42.6, 0], [43.2, 1], [46.9, 1], [47.5, 0], [51.25, 0], [51.65, 1], [52.5, 4.5], [54.85, 4.5], [55.45, 0], [57.5, 0], [58.45, 5], [59.7, 5], [60.8, 1]);
// slow motion only: height of the paper above the plate, and of the magazine above the paper, so every step can be seen
export const gap = one([5, 0], [7, 0.19], [34.0, 0.19], [34.5, 0.12], [35.6, 0.078], [37.4, 0.062], [38.9, 0.012], [39.4, 0], [42.5, 0], [44, 0.19], [50.1, 0.19], [50.75, 0]);
export const lift = one([5, 0], [7, 0.22], [59.8, 0.22], [60.6, 0]);
// height of the staple's flat top above the paper's underside, for each of the four staples
export const FIRE = [
  { t0: 0.60, t1: 0.99, feed: 1.42, side: -1, yc: one([0.60, 0.29], [0.80, 0.052]) },
  { t0: 22.30, t1: 42.55, feed: 44.02, side: -1, yc: one([22.30, 0.51], [22.55, 0.455], [23.75, 0.335], [24.95, 0.16], [26.3, 0.12], [39.5, 0.12], [41.7, 0.052]) },
  { t0: 47.70, t1: 51.2, feed: 51.62, side: -1, yc: one([47.70, 0.51], [48.45, 0.12], [50.65, 0.12], [51.05, 0.052]) },
  { t0: 55.62, t1: 57.45, feed: 58.3, side: 1, yc: one([55.62, 0.51], [56.05, 0.25], [57.25, 0.052], [58.6, 0.052], [59.5, 0.38], [59.95, 0.50]) }];
// blade: height above the staple when it isn't pushing
export const bladeUp = one([0.35, 0.04], [0.60, 0], [0.99, 0], [1.3, 0.04], [18.9, 0.04], [20.1, 0.04], [20.95, 0], [42.55, 0], [42.9, 0.04], [47.3, 0.04], [47.70, 0], [51.2, 0], [51.5, 0.04], [55.45, 0.04], [55.62, 0], [57.45, 0], [57.9, 0.04]);
export const SOUNDS = [{ t: 0.72, k: 'press' }, { t: 1.12, k: 'back' }, { t: 22.40, k: 'snap' }, { t: 24.15, k: 'paper' }, { t: 35.7, k: 'bend', d: 1.5 }, { t: 37.5, k: 'bend', d: 1.5 }, { t: 39.6, k: 'bend', d: 1.9 }, { t: 41.65, k: 'turn' }, { t: 42.8, k: 'back' }, { t: 44.16, k: 'slide' }, { t: 47.95, k: 'paper' }, { t: 50.95, k: 'press' }, { t: 51.4, k: 'back' }, { t: 54.96, k: 'turn' }, { t: 55.85, k: 'paper' }, { t: 57.1, k: 'press' }, { t: 57.7, k: 'back' }];
