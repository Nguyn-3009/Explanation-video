// Small sounds made on the spot: lever click, gas hiss, door thunk. Browsers keep them silent until the first touch.
let ac = null, out, noise, hs, mute = false; const VOL = 0.9;
export function rig(ctx) {   // loud enough for a small phone speaker, without clipping
  ac = ctx; out = ac.createGain(); out.gain.value = mute ? 0 : VOL; const c = ac.createDynamicsCompressor(); c.threshold.value = -7; c.ratio.value = 10; c.attack.value = 0.002; c.release.value = 0.12; out.connect(c).connect(ac.destination);
  const n = ac.sampleRate, d = (noise = ac.createBuffer(1, n, n)).getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
}
const ready = () => { if (ac) return; try { rig(new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' })); } catch { ac = null; } };
const wake = () => { ready(); if (!ac || ac.state === 'running') return; try { if (navigator.audioSession) navigator.audioSession.type = mute ? 'auto' : 'playback'; } catch {} ac.resume().catch(() => {}); };   // 'playback': heard on an iPhone even with its silent switch on, like a video
const tone = (f, g, d, t = 0, to = f, type = 'sine') => { if (!ac) return; const o = ac.createOscillator(), a = ac.createGain(), s = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(to, s + d); a.gain.setValueAtTime(0.0001, s); a.gain.linearRampToValueAtTime(g, s + 0.003); a.gain.exponentialRampToValueAtTime(0.0001, s + d); o.connect(a).connect(out); o.start(s); o.stop(s + d + 0.02); };
const air = (loop, lo = 1200, hi = 6500) => { const s = ac.createBufferSource(), hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = loop; hp.type = 'highpass'; hp.frequency.value = lo; lp.type = 'lowpass'; lp.frequency.value = hi; g.gain.value = 0; s.connect(hp).connect(lp).connect(g).connect(out); s.start(); return { s, g }; };
const burst = (g, d, t = 0, lo, hi) => { if (!ac) return; const a = air(false, lo, hi), s = ac.currentTime + t; a.g.gain.setValueAtTime(g, s); a.g.gain.exponentialRampToValueAtTime(0.0001, s + d); a.s.stop(s + d + 0.02); };
export const sound = {
  ready, wake, state: () => ac?.state, toggle: () => { mute = !mute; if (out) out.gain.value = mute ? 0 : VOL; wake(); return mute; },
  click: () => { burst(1.8, 0.03); tone(1750, 0.6, 0.04); burst(1.8, 0.03, 0.016); tone(520, 0.8, 0.07, 0.016); },
  thunk: (k = 1) => { tone(130, 0.9 * k, 0.16, 0, 80); tone(420, 1.1 * k, 0.11, 0, 260, 'triangle'); burst(1.8 * k, 0.05, 0, 300, 2600); }, no: () => { tone(330, 0.5, 0.13, 0, 280, 'triangle'); tone(250, 0.5, 0.18, 0.12, 200, 'triangle'); },
  hiss: (d, g) => { if (!ac) return; const a = air(true), s = ac.currentTime; a.g.gain.linearRampToValueAtTime(g, s + 0.25); a.g.gain.setValueAtTime(g, s + d * 0.6); a.g.gain.linearRampToValueAtTime(0, s + d); a.s.stop(s + d + 0.05); }, whoosh: () => { tone(260, 0.35, 0.9, 0, 560, 'triangle'); },
  hissOn: () => { if (ac && !hs) hs = air(true); }, hissLevel: (k) => { if (hs) hs.g.gain.setTargetAtTime(0.32 * k, ac.currentTime, 0.05); }, hissOff: () => { if (!hs) return; const q = hs; hs = null; q.g.gain.setTargetAtTime(0, ac.currentTime, 0.02); q.s.stop(ac.currentTime + 0.2); },
  win: () => { [523, 659, 784].forEach((f, i) => tone(f, 0.35, 0.5, i * 0.11)); },
};
