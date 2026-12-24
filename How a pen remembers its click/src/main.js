// How a pen remembers its click. Everything on screen is a pure function of time: window.seekTo(seconds).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import TL from './timeline.json';
import { V3, v, makeTextures, makeBackdrop, makeStudioEnv, makeGradePass, makeMaterials } from './studio.js';
import { buildCaptions, Labels, smooth } from './overlay.js';
import { buildPen, spinnerY, K } from './pen.js';
import { buildFinger } from './finger.js';

const W = 1080, H = 1920, FOV = 24, rad = Math.PI / 180, QS = new URLSearchParams(location.search), RENDER = QS.has('render'), RS = +(QS.get('rs') || 1);   // rs: render scale, for fast motion checks
const lerp = (a, b, t) => a + (b - a) * t;
const S = Object.fromEntries(TL.scenes.map((s) => [s.id, s]));
const at = (word, scene, nth = 0) => { const w = TL.words.filter((x) => x.start >= S[scene].start - 0.01 && x.start < S[scene].end && x.word.toLowerCase().replace(/[^a-z']/g, '') === word)[nth]; if (!w) throw new Error(`no word ${word} in ${scene}`); return w.start; };
const E = { pen: at('pen', 'hook'), tip: at('tip', 'hook'), let: at('already', 'hook'), hold: at('holding', 'hook'), build: at('build', 'build'), ink: at('ink', 'ink'), spring: at('spring', 'ink'), always: at('always', 'ink'), push: at('push', 'ink'), back: at('back', 'ink'),
  top: at('top', 'parts'), slant: at('slanted', 'parts'), spin: at('spinner', 'parts'), button: at('button', 'parts'), around: at('around', 'parts'), tube: at('tube', 'parts'), ridges: at('ridges', 'parts'), gaps: at('gaps', 'parts'),
  press: at('press', 'press'), pushes: at('pushes', 'press'), past: at('past', 'press'), teeth: at('teeth', 'press'), slips: at('slips', 'press'), little: at('little', 'press'),
  go: at('go', 'stuck'), up: at('pushes', 'stuck'), now: at('now', 'stuck'), hits: at('hits', 'stuck'), stuck: at('stuck', 'stuck'), why: at("that's", 'stuck'), stays: at('stays', 'stuck'),
  again: at('again', 'again'), turns: at('turns', 'again'), so: at('so', 'again'), finds: at('finds', 'again'), slides: at('slides', 'again'), way: at('way', 'again'), tip2: at('tip', 'again'), in2: at('in', 'again'),
  r1: at('ridge', 'rhythm'), g1: at('gap', 'rhythm'), r2: at('ridge', 'rhythm', 1), g2: at('gap', 'rhythm', 1), each: at('each', 'rhythm'), in: at('in', 'ending'), out: at('out', 'ending'), been: at('been', 'ending'), turning: at('turning', 'ending'), whole: at('whole', 'ending'), time: at('time', 'ending'),
  tag: at('tag', 'ask'), clicking: at('clicking', 'ask') };

let done; window.__ready = new Promise((r) => { done = r; });
await Promise.all([document.fonts.load('800 80px Montserrat'), document.fonts.load('600 30px Inter'), document.fonts.load('400 20px Inter')]); await document.fonts.ready;

// ---------- renderer ----------
const stageEl = document.getElementById('stage'), renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W * RS, H * RS); renderer.domElement.style.cssText += `;width:${W}px;height:${H}px`; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = RS === 1; renderer.shadowMap.type = THREE.PCFSoftShadowMap; stageEl.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = makeBackdrop(); scene.backgroundIntensity = 1.6; scene.environment = makeStudioEnv(renderer, 0x86bcff, 3.6);
const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 60);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W * RS, H * RS, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.34, 0.55, 1.0)); composer.addPass(new OutputPass()); composer.addPass(makeGradePass());
const key = new THREE.DirectionalLight(0xfff4ec, 1.8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.008; key.shadow.radius = 7; Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 1, far: 12 });
const rimL = new THREE.DirectionalLight(0x5aa8ff, 1.3), rimR = new THREE.DirectionalLight(0x5aa8ff, 1.5); scene.add(key, key.target, rimL, rimL.target, rimR, rimR.target);

// ---------- models ----------
const M = makeMaterials(makeTextures()), pen = buildPen(M), rig = new THREE.Group(); rig.add(pen.root); scene.add(rig);
const finger = await buildFinger('assets/models/hand.glb'); finger.scale.setScalar(1.3); rig.add(finger);

function track(keys) {
  const n = keys.length, D = keys[0].length, tan = keys.map((k, i) => (i === 0 || i === n - 1 ? k.map(() => 0) : k.map((_, d) => { const a = (k[d] - keys[i - 1][d]) / (k[0] - keys[i - 1][0]), b = (keys[i + 1][d] - k[d]) / (keys[i + 1][0] - k[0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); })));
  return (T) => { if (T <= keys[0][0]) return keys[0]; if (T >= keys[n - 1][0]) return keys[n - 1]; let i = 0; while (T > keys[i + 1][0]) i++; const h = keys[i + 1][0] - keys[i][0], s = (T - keys[i][0]) / h, q = s * s, c = q * s, o = [];
    for (let d = 0; d < D; d++) o.push((2 * c - 3 * q + 1) * keys[i][d] + (c - 2 * q + s) * h * tan[i][d] + (3 * q - 2 * c) * keys[i + 1][d] + (c - q) * h * tan[i + 1][d]); return o; };
}

// ---------- the clicks. Each one: press down, first part of the turn, let go, second part of the turn, and every other time all the way up ----------
const quick = (t, d = 0.30) => ({ p0: t - 0.10 * d / 0.3, p1: t + 0.02, a0: t + 0.02, a1: t + 0.06, r0: t + 0.06, r1: t + 0.11, b0: t + 0.11, b1: t + 0.165, u0: t + 0.165, u1: t + 0.27 });
const CL = [
  { p0: E.pen + 0.12, p1: E.pen + 0.42, a0: E.pen + 0.42, a1: E.pen + 0.50, r0: E.let - 0.05, r1: E.let + 0.12, b0: E.let + 0.12, b1: E.let + 0.24 },                    // hook: tip comes out ...
  { p0: 6.6, p1: 6.75, a0: 6.75, a1: 6.82, r0: 6.82, r1: 6.9, b0: 6.9, b1: 6.98, u0: 6.98, u1: 7.1, mute: 1 },                                                            // (hidden reset while the pen comes apart)
  { p0: E.pushes - 0.1, p1: E.past + 0.75, a0: E.slips - 0.05, a1: E.little + 0.05, r0: E.go + 0.35, r1: E.up + 0.75, b0: E.now + 0.1, b1: E.stuck + 0.05 },              // slow: ridge
  { p0: E.again - 0.15, p1: E.turns - 0.05, a0: E.turns, a1: E.turns + 0.75, r0: E.so - 0.1, r1: E.so + 0.5, b0: E.finds - 0.45, b1: E.finds + 0.6, u0: E.slides - 0.05, u1: E.tip2 + 0.35 },   // slow: gap
  quick(E.r1), quick(E.g1), quick(E.r2), quick(E.g2),
  quick(E.out - 0.75), quick(E.out + 0.08), quick(E.turning - 0.05), quick(E.turning + 0.42), quick(E.whole + 0.12), quick(E.whole + 0.5)];
for (let i = 0, t = E.clicking + 0.08; i < 8; i++, t += i < 4 ? 0.27 : 0.23) CL.push(quick(t, 0.24));                                                                   // never stops clicking
window.CLICKS = CL.filter((c) => !c.mute).map((c) => ({ down: c.p1, up: c.b1 }));
function mech(t) {
  let turn = 0, P = K.Pin;
  for (let i = 0, t1 = t; i < CL.length; i++) { const c = CL[i], odd = i % 2 === 0, from = P; if (t1 < c.p0) break; t = i + 1 < CL.length ? Math.min(t1, CL[i + 1].p0) : t1;   // a fast click starts from wherever the last one left the button
   
    turn = i * 45 + 22.5 * smooth(c.a0, c.a1, t) + 22.5 * smooth(c.b0, c.b1, t);
    P = lerp(from, K.Ppress, smooth(c.p0, c.p1, t)); P = lerp(P, K.Plock, smooth(c.r0, c.r1, t)); if (!odd) P = lerp(P, K.Pin, smooth(c.u0, c.u1, t)); }
  return { turn, P, Y: spinnerY(turn, P) };
}
window.mech = mech;

// ---------- camera ----------
const UP = 1.35;          // the tube stops here, still empty, while we look at its ridges and gaps
const cam = track([ //  time   yaw pitch dist  target
  [0, -10, 10, 7.5, 0.05, -0.16, 0], [E.tip + 0.6, -4, 8, 7.2, -0.06, -0.36, 0], [E.let + 0.2, 2, 8, 7.2, -0.03, -0.32, 0], [S.build.start - 0.1, 6, 8, 7.0, -0.03, -0.34, 0],
  [E.build + 0.55, 10, 8, 8.4, 0, -0.42, 0], [S.ink.start - 0.05, 12, 8, 8.4, 0, -0.42, 0], [E.ink + 0.3, 16, 10, 6.6, 0, -0.68, 0], [E.spring + 0.5, 20, 12, 4.3, 0, -0.72, 0], [S.ink.end - 0.2, 12, 10, 4.2, 0, -0.68, 0],
  [E.top + 0.4, 6, 14, 3.9, 0, 0.18, 0], [E.slant, -8, 16, 2.45, 0, 0.32, 0], [E.spin + 0.5, -26, 15, 2.55, 0, 0.32, 0], [E.button + 0.5, -14, 10, 4.2, 0, 0.42, 0], [E.around + 0.35, 4, 4, 5.4, 0, 0.75, 0],
  [E.ridges - 0.1, 22, -4, 3.45, 0, UP + 0.20, 0], [E.gaps + 0.75, 16, -4, 3.35, 0, UP + 0.20, 0], [E.press + 0.35, 8, 8, 6.4, 0.10, 0.10, 0], [E.pushes + 0.1, 12, 5, 5.2, 0.06, 0.25, 0], [E.past, 20, 2, 2.7, 0, 0.22, 0],
  [E.slips, 22, 0, 2.35, 0, 0.13, 0], [E.little + 0.3, 24, 0, 2.35, 0, 0.13, 0], [E.hits, 32, 0, 2.35, 0, 0.13, 0], [E.why - 0.1, 36, 1, 2.4, 0, 0.13, 0], [E.stays, 34, 6, 7.3, 0, -0.66, 0], [S.again.start - 0.1, 36, 6, 7.1, 0, -0.64, 0],
  [E.turns, 56, 1, 2.5, 0, 0.13, 0], [E.finds, 66, 0, 2.45, 0, 0.15, 0], [E.slides + 0.5, 72, 1, 2.8, 0, 0.22, 0], [E.tip2 + 0.1, 72, 6, 7.3, 0, -0.52, 0], [S.rhythm.start - 0.3, 74, 5, 6.6, 0, -0.28, 0],
  [E.r1 - 0.05, 84, 2, 3.3, 0, 0.20, 0], [E.each, 100, 2, 3.2, 0, 0.18, 0], [E.out - 0.9, 112, 6, 7.2, 0, -0.40, 0], [E.been, 124, 4, 6.0, 0, -0.18, 0], [E.time + 0.4, 160, 6, 6.2, 0, -0.26, 0],
  [E.tag + 0.2, 172, 8, 7.4, 0.06, -0.30, 0], [E.clicking, 178, 9, 7.3, 0.05, -0.28, 0], [TL.duration, 182, 10, 7.2, 0.05, -0.27, 0]]);
const lean = track([[0, -34], [S.hook.end - 0.2, -33], [E.build + 0.45, 0], [E.time - 0.2, 0], [E.tag, -33], [TL.duration, -34]]);   // the pen leans in the open air, stands up when we look inside

// ---------- where each part is while the pen is being built: [x, y] away from its place ----------
const far = 2.6, B = E.build;
const place = {
  upper: track([[S.build.start - 0.05, 0, 0], [B + 0.45, -0.62, 0.06], [S.ink.start, -0.62, 0.06], [E.ink + 0.35, -far, 0.4], [E.ink + 0.5, 0, 3.2], [E.around, 0, 3.2], [E.ridges - 0.3, 0, UP], [E.gaps + 0.8, 0, UP], [E.press + 0.05, 0, 0]]),
  lower: track([[S.build.start - 0.05, 0, 0], [B + 0.45, -0.62, -0.06], [S.ink.start, -0.62, -0.06], [E.ink + 0.35, -far, -0.4], [E.ink + 0.5, 0, -2.6], [E.gaps + 0.8, 0, -2.6], [E.press + 0.05, 0, 0]]),
  button: track([[S.build.start - 0.05, 0, 0], [B + 0.45, 0.60, -0.16], [S.ink.start, 0.60, -0.16], [E.ink + 0.35, far, 0.4], [E.ink + 0.5, 0, 2.2], [E.button - 0.35, 0, 2.0], [E.button + 0.45, 0, 0]]),
  spinner: track([[S.build.start - 0.05, 0, 0], [B + 0.45, 0.60, -0.48], [S.ink.start, 0.60, -0.48], [E.ink + 0.35, far, 0], [E.ink + 0.5, 0, 1.6], [E.top - 0.35, 0, 1.5], [E.top + 0.75, 0, 0]]),
  spring: track([[S.build.start - 0.05, 0, 0], [B + 0.45, 0.60, -0.10], [S.ink.start, 0.60, -0.10], [E.ink + 0.35, far, -0.4], [E.ink + 0.5, 0, -1.6], [E.spring - 0.45, 0, -1.4], [E.spring + 0.35, 0, 0]]),
  ink: track([[S.build.start - 0.05, 0, 0], [B + 0.45, 0, 0.10], [S.ink.start, 0, 0.10], [E.ink + 0.3, 0, 0]]) };

// ---------- labels ----------
const updateCaptions = buildCaptions(document.getElementById('captions'), TL.words), labels = new Labels(document.getElementById('labels'), document.getElementById('lines'));
const L = (text, anchor, tIn, tOut, dx, dy) => labels.add({ text, anchor, tIn, tOut, dx, dy });
const world = (f) => () => rig.localToWorld(f()), ang = (a, y, r) => v(r * Math.sin(a * rad), y, r * Math.cos(a * rad)); let m0 = mech(0);
L('Ink', world(() => v(0.05, 0.02, 0.03)), E.ink + 0.35, E.spring - 0.5, 210, -170);
L('Spring', world(() => v(0.10, -0.5, 0.02)), E.spring + 0.4, S.ink.end - 0.3, 190, -260);
L('Spinner', world(() => ang(-26 + 40, m0.Y - 0.08, 0.15)), E.spin - 0.1, E.button - 0.3, 190, -420);
L('Ridge', world(() => ang(46, UP + 0.50, 0.196)), E.ridges, S.parts.end - 0.35, 190, -300);
L('Gap', world(() => ang(-2, UP + 0.50, 0.18)), E.gaps, S.parts.end - 0.35, -240, -300);
const fadeEl = document.getElementById('fade');

// ---------- the frame ----------
const tgt = new V3(), off = new V3(); let T = 0;
const win = (a, b, c, d, t) => smooth(a, b, t) * (1 - smooth(c, d, t));
function update(t) {
  T = Math.min(Math.max(0, t), TL.duration); const m = m0 = mech(T), G = pen.G;
  const [, yaw, pitch, dist, tx, ty, tz] = cam(T), Y = yaw * rad, Pp = pitch * rad; tgt.set(tx, ty, tz);
  off.set(Math.sin(Y) * Math.cos(Pp), Math.sin(Pp), Math.cos(Y) * Math.cos(Pp)); camera.position.copy(tgt).addScaledVector(off, dist); camera.lookAt(tgt); camera.updateMatrixWorld();
  scene.environmentRotation.set(0, Y, 0);
  const rel = (l, x, y, z) => { l.target.position.copy(tgt); l.position.set(x * Math.cos(Y) + z * Math.sin(Y), y, -x * Math.sin(Y) + z * Math.cos(Y)).add(tgt); }; rel(key, -2.6, 4.2, 3.6); rel(rimL, -4, 2.2, -3.4); rel(rimR, 4, 2.0, -3.4);
  // the pen leans in the picture plane, whichever side we look from
  const ln = lean(T)[1] * rad, end = T > S.ending.start + 1; rig.quaternion.setFromAxisAngle(off.set(Math.sin(end ? Math.PI : 0), 0, Math.cos(end ? Math.PI : 0)), ln);

  // ---- parts
  const demo = -0.17 * win(E.always + 0.05, E.push - 0.1, E.push + 0.15, E.back + 0.12, T) + 0.012 * Math.sin((T - E.back) * 20) * Math.exp(-(T - E.back) * 7) * smooth(E.back, E.back + 0.08, T);
  const put = (n, y) => { const [, x, dy] = place[n](T); G[n].position.set(x * Math.cos(Y), y + dy, -x * Math.sin(Y)); }; put('upper', 0); put('lower', 0); put('button', m.P); put('spinner', m.Y);
  const tipY = m.Y - K.Yin - 0.99 + demo; put('ink', tipY); put('spring', 0); pen.setSpring(pen.seat, tipY + pen.col - 0.012 );
  pen.turn.rotation.y = m.turn * rad;
  G.upper.visible = !(T > E.ink + 0.36 && T < E.around); G.lower.visible = !(T > E.ink + 0.36 && T < E.gaps + 0.8); G.button.visible = !(T > E.ink + 0.36 && T < E.button - 0.36); G.spinner.visible = !(T > E.ink + 0.36 && T < E.top - 0.36); G.spring.visible = !(T > E.ink + 0.36 && T < E.spring - 0.46);
  // shell: solid outside, clear when we look inside, solid again at the end
  pen.shell(T < E.ink + 0.42 ? -2 : T < E.time - 0.35 ? 2 : lerp(0.9, -1.12, smooth(E.time - 0.35, S.ask.start + 0.1, T)));

  // ---- light on the part that matters
  const ph = [win(E.ridges - 0.1, E.ridges + 0.25, S.parts.end - 0.2, S.parts.end + 0.2, T), win(E.gaps - 0.05, E.gaps + 0.25, S.parts.end - 0.2, S.parts.end + 0.2, T)];
  const hit = (a, d = 0.5) => (T >= a && T < a + d ? 1 - (T - a) / d : 0), rh = Math.max(hit(E.r1 + 0.16), hit(E.r2 + 0.16)), gh = Math.max(hit(E.g1 + 0.16), hit(E.g2 + 0.16));
  const gapGlow = Math.max(ph[1] * 0.8, 0.9 * win(E.finds, E.finds + 0.4, E.slides + 0.8, E.way + 0.6, T), gh);
  for (let k = 0; k < 4; k++) { const face = (a) => 0.5 + 0.5 * Math.cos((a + 90 * k - yaw) * rad), r = Math.pow(face(43.5), 3), g = Math.pow(face(-1.5), 6); pen.rM[k].opacity = 0.08 + 0.44 * r + 0.10 * ph[0] * r; pen.rM[k].emissiveIntensity = 0.12 + 0.45 * ph[0]; pen.eM[k].opacity = 0.12 + 0.75 * r + 0.13 * ph[0]; pen.gM[k].uniforms.o.value = gapGlow * g; }
  pen.hitM.opacity = Math.max(win(E.hits - 0.15, E.stuck, E.why - 0.1, E.why + 0.3, T), rh);
  const sl = Math.max(win(E.slant - 0.15, E.slant + 0.25, E.slant + 1.0, E.slant + 1.5, T), win(E.teeth - 0.1, E.teeth + 0.3, E.little + 0.2, E.little + 0.7, T)); pen.slantS.opacity = sl; pen.slantB.opacity = T > E.button ? sl : 0;
  pen.steel.emissiveIntensity = 0.45 * Math.max(win(E.always, E.push, E.back + 0.1, E.back + 0.6, T), 0.8 * win(E.go + 0.3, E.up, E.up + 0.8, E.up + 1.3, T)); pen.gold.emissiveIntensity = 0.10 + 0.22 * win(E.been, E.turning, E.time, E.time + 0.4, T);

  // ---- finger: rests on the button, follows it down
  const A = [[-3, -2.9, E.let - 0.02, E.let + 0.75, 0.10], [E.press - 0.1, E.pushes - 0.45, E.go - 0.02, E.go + 0.9, 0.0], [S.again.start - 0.3, E.again - 0.15, E.slides, E.way, 0], [E.tag - 0.5, E.clicking - 0.25, 98, 99, 0.0]]; let aw = 1; for (const [a, b, c, d] of A) aw = Math.min(aw, 1 - win(a, b, c, d, T));
  const lift = 0.10 * (1 - smooth(CL[0].p0 - 0.3, CL[0].p0, T)); finger.visible = aw < 0.999; finger.rotation.y = -0.35 + Y * (T < 30 ? 0 : 1) * 0 + (end ? Math.PI : T > 30 ? 1.0 : 0);
  const dir = off.set(1, 0, 0).applyAxisAngle(new V3(0, 1, 0), finger.rotation.y); finger.position.set(dir.x * 1.5 * aw, m.P + 0.638 + lift + 0.75 * aw, dir.z * 1.5 * aw);

  updateCaptions(T); labels.update(T, camera); fadeEl.style.opacity = smooth(TL.duration - 0.35, TL.duration - 0.02, T);   // no fade-in: the first frame is the thumbnail
}
function seekTo(s) { update(s); composer.render(); return T; }
window.seekTo = seekTo; window.TIMELINE = { duration: TL.duration, scenes: TL.scenes };
// ---------- preview: fit to window, HUD (H), play/pause with synced voiceover ----------
function fit() {
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  stageEl.style.transform = `translate(-50%,-50%) scale(${s})`;
}
window.addEventListener('resize', fit); fit();

const hud = document.getElementById('hud');
const audio = document.getElementById('vo');
if (RENDER) { hud.style.display = 'none'; } else {
  const btn = document.getElementById('play'), scrub = document.getElementById('scrub'), time = document.getElementById('time');
  scrub.max = TL.duration; let playing = false;
  const show = (t) => { time.textContent = `${t.toFixed(2)} / ${TL.duration.toFixed(2)} s`; };
  const toggle = () => {
    playing = !playing; btn.textContent = playing ? '❚❚ Pause' : '▶ Play';
    if (playing) { if (audio.currentTime >= TL.duration - 0.05) audio.currentTime = 0; audio.play(); } else audio.pause();
  };
  btn.onclick = toggle;
  scrub.oninput = () => { const t = +scrub.value; audio.currentTime = t; seekTo(t); show(t); };
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'h' || ev.key === 'H') hud.classList.toggle('hidden');
    if (ev.code === 'Space') { ev.preventDefault(); toggle(); }
  });
  audio.addEventListener('ended', () => { playing = false; btn.textContent = '▶ Play'; });
  const tick = () => {
    if (playing) { const t = audio.currentTime; seekTo(t); scrub.value = t; show(t); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick); show(0);
}

seekTo(0); seekTo(0); done(true);
