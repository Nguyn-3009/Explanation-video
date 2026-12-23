// Why a touchscreen ignores gloves. Everything on screen is a pure function of time: window.seekTo(seconds).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import TL from './timeline.json';
import { V3, v, makeTextures, makeBackdrop, makeStudioEnv, makeGradePass, makeMaterials } from './studio.js';
import { buildCaptions, Labels, smooth } from './overlay.js';
import { buildPhone, PH } from './phone.js';
import { buildHand, buildGlove, buildSausage, fieldLines } from './props.js';

const W = 1080, H = 1920, FOV = 24, rad = Math.PI / 180, QS = new URLSearchParams(location.search), RENDER = QS.has('render'), RS = +(QS.get('rs') || 1);   // rs: render scale, for fast motion checks
const lerp = (a, b, t) => a + (b - a) * t, frac = (x) => x - Math.floor(x);
const S = Object.fromEntries(TL.scenes.map((s) => [s.id, s]));
const at = (word, scene, nth = 0) => { const w = TL.words.filter((x) => x.start >= S[scene].start - 0.01 && x.start < S[scene].end && x.word.toLowerCase().replace(/[^a-z']/g, '') === word)[nth]; if (!w) throw new Error(`no word ${word} in ${scene}`); return w.start; };
const E = { glove: at('glove', 'hook'), saus: at('sausage', 'hook'), feel: at('feel', 'senses'), press: at('press', 'senses'), elec: at('electricity', 'senses'), under: at('under', 'grid'), wires: at('wires', 'grid'), see: at('see', 'grid'), keeps: at('keeps', 'grid'),
  body: at('body', 'finger'), salty: at('salty', 'finger'), moves: at('moves', 'finger'), lands: at('lands', 'finger'), pulls: at('pulls', 'finger'), far: at('far', 'finger'), dip: at('dip', 'dip'), check: at('checking', 'dip'), so: at('so', 'dip'), finds: at('finds', 'dip'), knows: at('knows', 'dip'), touched: at('touched', 'dip'),
  gl: at('glove', 'glove'), fluff: at('fluff', 'glove'), keep2: at('keeps', 'glove'), too: at('too', 'glove'), nothing: at('nothing', 'glove'), nobody: at("nobody's", 'glove'), s2: at('sausage', 'sausage'), full: at('full', 'sausage'), thinks: at('thinks', 'sausage'), fin: at('finger', 'sausage'),
  never: at('never', 'ending'), noticed: at('noticed', 'ending'), missing: at('missing', 'ending'), ty: at('finger', 'ask'), last: at('finger', 'ask', 1) };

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
const M = makeMaterials(makeTextures()), ph = buildPhone(M); scene.add(ph.g); ph.mir.visible = RS === 1;
const [hand, glove] = await Promise.all([buildHand('assets/models/hand.glb'), buildGlove('assets/models/hand.glb')]), saus = buildSausage(); scene.add(hand.g, glove.g, saus.g);
const FP = v(-0.155, 0, -0.12), GP = v(0.17, 0, -0.10), HOOK_G = v(0.12, 0, -0.22), HOOK_S = v(0.02, 0, 0.16);
const J = hand.joints, d1 = J['index-finger-phalanx-distal'], d2 = J['index-finger-phalanx-intermediate'], bx = PH.W / 2 - 0.03;
const lineH = fieldLines([d1.clone().multiplyScalar(0.62), d1, d2.clone().add(v(0.045, -0.03, 0))], 0.042, { x0: -(bx + FP.x), x1: 0.30 });
const lineS = fieldLines(saus.axis, 0.055, { x0: -(bx + FP.x), x1: 0.30 }); const lineG = fieldLines([v(0, 0.1, 0), v(0, 0.2, 0), v(0, 0.3, 0)], 0.05, { x0: -0.16, x1: bx - GP.x });
lineH.g.position.copy(FP); lineS.g.position.copy(FP); lineG.g.position.copy(GP); scene.add(lineH.g, lineS.g, lineG.g);
// signal: from the found spot along its wire, then down the ribbon cable to the touch chip
const sigU = { h: { value: -1 }, o: { value: 0 } }; let sig; {
  const yg = -0.011, c = ph.CH, off = [-0.03, -0.018, -0.006, 0.006, 0.018, 0.03]; sig = new THREE.Group(); scene.add(sig);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: sigU, vertexShader: 'varying float u; void main(){ u=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'uniform float h,o; varying float u; void main(){ float a=step(u,h); float p=exp(-pow((u-h)*14.,2.)); gl_FragColor=vec4((vec3(.25,.70,1.)*a*.75+vec3(.7,.95,1.)*p*1.6)*o,1.); }' });
  for (const s of off) { const pts = [v(FP.x + 0.06 + Math.abs(s), yg, FP.z + s), v(c.x + s * 0.8 - 0.06, yg, FP.z + s), v(c.x + s * 0.8, yg - 0.004, FP.z + s + 0.06), v(c.x + s * 0.8, c.y + 0.02, c.z - 0.13), v(c.x + s * 0.8, c.y, c.z - 0.07)]; const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 120, 0.0022, 5), mat); m.renderOrder = 12; sig.add(m); } }

// ---------- camera: one continuous orbit (yaw, pitch, distance, target) ----------
function track(keys) {
  const n = keys.length, D = keys[0].length, tan = keys.map((k, i) => (i === 0 || i === n - 1 ? k.map(() => 0) : k.map((_, d) => { const a = (k[d] - keys[i - 1][d]) / (k[0] - keys[i - 1][0]), b = (keys[i + 1][d] - k[d]) / (keys[i + 1][0] - k[0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); })));
  return (T) => { if (T <= keys[0][0]) return keys[0]; if (T >= keys[n - 1][0]) return keys[n - 1]; let i = 0; while (T > keys[i + 1][0]) i++; const h = keys[i + 1][0] - keys[i][0], s = (T - keys[i][0]) / h, q = s * s, c = q * s, o = [];
    for (let d = 0; d < D; d++) o.push((2 * c - 3 * q + 1) * keys[i][d] + (c - 2 * q + s) * h * tan[i][d] + (3 * q - 2 * c) * keys[i + 1][d] + (c - q) * h * tan[i + 1][d]); return o; };
}
const cam = track([ //  time            yaw pitch dist  target
  [0, 20, 56, 6.0, -0.05, 0.05, 0.22], [S.hook.end - 0.4, 15, 54, 5.6, -0.03, 0.05, 0.22],
  [E.press, -14, 46, 4.7, -0.04, 0.05, 0.12], [S.senses.end - 0.2, -8, 46, 4.7, 0, 0.05, 0.14],
  [E.wires, 38, 30, 5.0, 0, 0.06, 0.16], [E.keeps, 32, 32, 4.3, 0, 0.05, 0.12], [S.grid.end - 0.6, 24, 30, 4.4, 0, 0.05, 0.1],
  [E.salty, 6, 15, 5.0, -0.28, 0.36, 0], [E.lands - 0.9, 4, 15, 4.6, -0.22, 0.28, 0], [E.pulls + 0.6, 0, 16, 3.25, -0.05, 0.075, 0], [E.far + 0.8, -2, 17, 3.2, -0.05, 0.07, 0],
  [E.dip + 0.5, -8, 58, 4.4, -0.02, 0, 0.12], [E.check, -10, 64, 5.5, 0, 0, 0.24], [E.finds, -8, 64, 5.2, 0, 0, 0.23], [S.dip.end - 0.5, -4, 60, 4.7, 0.02, 0, 0.2],
  [E.fluff, 2, 14, 3.7, 0.0, 0.10, 0], [E.too + 0.3, 5, 11, 2.75, 0.045, 0.06, 0], [E.nothing, 4, 11, 2.8, 0.04, 0.062, 0], [E.nobody - 0.5, 0, 14, 3.3, 0.01, 0.08, 0],
  [E.s2 + 0.7, -4, 15, 3.7, -0.05, 0.10, 0], [E.thinks, -8, 18, 3.5, -0.05, 0.08, 0], [S.sausage.end - 0.2, -10, 24, 3.8, -0.03, 0.07, 0.02],
  [E.never + 0.5, 6, 52, 5.4, -0.03, 0.05, 0.22], [E.missing, 12, 54, 5.1, -0.02, 0.03, 0.2], [S.ask.start, 13, 55, 5.15, -0.02, 0.03, 0.2],
  [E.ty - 0.1, -7, 60, 4.45, 0.02, 0, 0.19], [E.last, -4, 61, 4.3, 0.02, 0, 0.18], [E.last + 1.2, 2, 62, 4.2, 0, 0, 0.18], [TL.duration, 3, 62, 4.15, 0, 0, 0.18]]);

// ---------- last scene: the finger types "finger" on the phone and posts it ----------
const A0 = S.ask.start, POST = E.last + 0.18, TAPS = [...'finger'].map((ch, i) => ({ t: E.ty + 0.05 + i * 0.34, p: ph.chat.key(ch), k: ch })); TAPS.push({ t: POST, p: ph.chat.send, k: 'send' });
function typing(t) {      // fingertip position (y = height above the glass) while typing
  if (t <= TAPS[0].t) return TAPS[0].p.clone().setY(0.10 * (1 - smooth(TAPS[0].t - 0.2, TAPS[0].t - 0.03, t)));
  for (let i = 0; i < TAPS.length - 1; i++) { const a = TAPS[i], b = TAPS[i + 1]; if (t < b.t) { const s = smooth(a.t + 0.05, b.t - 0.04, t); return a.p.clone().lerp(b.p, s).setY(Math.sin(Math.PI * s) * Math.min(0.10, 0.05 + 0.03 * (b.t - a.t))); } }
  return TAPS[TAPS.length - 1].p.clone().setY(0.12 * smooth(POST + 0.06, POST + 0.4, t));
}

// ---------- labels: one at a time ----------
const updateCaptions = buildCaptions(document.getElementById('captions'), TL.words), labels = new Labels(document.getElementById('labels'), document.getElementById('lines'));
const L = (text, anchor, tIn, tOut, dx, dy) => labels.add({ text, anchor, tIn, tOut, dx, dy });
L('Hidden wires', () => v(0.21, ph.gridY(), -0.32), E.wires, E.keeps - 0.1, 60, -330);
L('Salty water', () => v(-0.50, 0.80, 0.10).add(v(0, hand.g.position.y, 0)), E.salty + 0.5, E.lands - 0.6, 230, -170);
L('Pulled away', () => v(FP.x + 0.05, 0.03, FP.z), E.pulls + 0.4, E.far + 1.2, 200, -330);
L('The dip', () => v(FP.x + 0.03, 0, FP.z), E.dip, E.check - 0.1, 210, -260);
L('Touch chip', () => ph.CH.clone(), E.knows, S.dip.end - 0.2, 60, -560);
L('Fluff and air', () => v(GP.x - 0.005, ph.topY() + 0.02, GP.z), E.fluff, E.nothing - 0.2, -150, -420);
L('Salty water', () => v(FP.x - 0.28, 0.24, 0).add(v(0, saus.g.position.y, 0)), E.full + 0.2, E.thinks, 160, -380);
const fadeEl = document.getElementById('fade');

// ---------- the frame ----------
const tgt = new V3(), off = new V3(); let T = 0;
const win = (a, b, c, d, t) => smooth(a, b, t) * (1 - smooth(c, d, t));
const tap = (t0, t) => 1 - win(t0 - 0.22, t0, t0 + 0.10, t0 + 0.36, t);                        // 0 = touching
function update(t) {
  T = Math.min(Math.max(0, t), TL.duration); const inScene = (id) => T >= S[id].start && T < S[id].end;
  const [, yaw, pitch, dist, tx, ty, tz] = cam(T), Y = yaw * rad, Pp = pitch * rad; tgt.set(tx, ty, tz);
  off.set(Math.sin(Y) * Math.cos(Pp), Math.sin(Pp), Math.cos(Y) * Math.cos(Pp)); camera.position.copy(tgt).addScaledVector(off, dist); camera.lookAt(tgt); camera.updateMatrixWorld();
  scene.environmentRotation.set(0, Y, 0); scene.environmentIntensity = 1.0;
  const rel = (l, x, y, z) => { l.target.position.copy(tgt); l.position.set(x * Math.cos(Y) + z * Math.sin(Y), y, -x * Math.sin(Y) + z * Math.cos(Y)).add(tgt); }; rel(key, -2.6, 5, 3.0); rel(rimL, -4, 2.2, -3.4); rel(rimR, 4, 2.0, -3.4);

  // phone: comes apart to show the grid, stays slightly open for the close-ups, closes at the end
  const open = Math.max(win(E.under + 0.1, E.wires, E.keeps + 1.6, S.finger.start + 0.4, T), 0.13 * win(E.under, E.wires, S.sausage.end - 0.2, E.never + 0.4, T)), U = ph.U; ph.lift(open); const top = ph.topY(), gy = ph.gridY();
  const xray = win(E.under - 0.2, E.under + 1.1, S.sausage.end, S.sausage.end + 1.0, T); ph.panelM.opacity = lerp(1, 0.55, xray) - 0.33 * win(E.dip, E.check, S.dip.end - 0.4, S.dip.end + 0.6, T); ph.mir.material.uniforms.k.value = lerp(0.24, 0.10, xray);
  // picture on the screen: wakes for the sausage, sleeps again when we look inside
  const ask = T >= A0; U.on.value = ask ? smooth(A0, A0 + 0.45, T) : win(E.saus, E.saus + 0.15, E.elec - 1.2, E.elec - 0.2, T); U.map.value = ask ? ph.chat.tex : ph.lock;
  if (ask) { const n = TAPS.filter((q) => q.k !== 'send' && T >= q.t).length, hit = TAPS.find((q) => T >= q.t - 0.02 && T < q.t + 0.14), pst = smooth(POST + 0.08, POST + 0.42, T); ph.chat.draw(T < POST + 0.08 ? 'finger'.slice(0, n) : '', hit ? hit.k : '', pst, T < POST && (n > 0 && n < 6 || frac(T * 1.6) < 0.55)); }
  let tp = [0, 0, -1, 0]; const rip = (p, t0, d = 0.9) => { if (T >= t0 && T < t0 + d) tp = [p.x, p.z, (T - t0) / d * 0.75, 1 - smooth(t0 + d * 0.4, t0 + d, T)]; }; rip(HOOK_S, E.saus); rip(FP, E.touched, 1.0); rip(FP, E.fin, 1.0); U.tap.value.set(...tp);
  if (tp[2] >= 0 && T > E.saus + 0.9) U.tap.value.z = tp[2];
  // the grid and its electricity
  const quiet = 0.62 + 0.25 * win(E.dip, E.dip + 0.6, S.glove.start - 0.4, S.glove.start + 0.4, T); U.int.value = Math.max(win(E.elec - 0.25, E.elec + 0.5, S.senses.end - 0.1, E.under + 0.5, T) * 0.7, smooth(E.under + 0.5, E.wires, T) * lerp(quiet * 0.55, quiet, smooth(E.keeps, E.keeps + 1.2, T))) * (1 - 0.25 * smooth(E.never, E.never + 1, T)) * (1 - smooth(A0 - 0.25, A0 + 0.3, T));
  U.draw.value = T < E.under + 0.4 ? 1 : smooth(E.under + 0.4, E.wires + 0.9, T); U.t.value = T;

  // ---- bare hand
  const near = (a, b, c, d) => 1 - win(a, b, c, d, T);
  const hAway = Math.min(near(5.35, E.feel + 0.1, S.senses.end - 0.7, E.under + 0.5), near(S.finger.start - 0.5, E.body + 0.3, S.glove.end - 0.2, S.glove.end + 0.9), near(S.ending.start + 0.1, E.never + 0.4, A0 - 0.7, A0 - 0.02));
  const lift1 = T < 12 ? 1 - smooth(E.feel - 0.1, E.press, T) : T < 54 ? 1 - smooth(E.lands - 0.55, E.lands + 0.05, T) : 1 - smooth(E.never, E.never + 0.6, T);
  hand.g.visible = hAway < 0.999; hand.g.position.set(FP.x - 1.9 * hAway, top + 0.9 * hAway + 0.15 * lift1 + (lift1 > 0.5 ? 0.008 * Math.sin(T * 1.7) : 0), FP.z + 0.25 * hAway);
  if (ask) { const q = typing(T), aw = 1 - win(A0 + 0.1, E.ty - 0.1, POST + 0.25, POST + 1.0, T); hand.g.visible = aw < 0.999; hand.g.rotation.y = Math.PI; hand.g.position.set(q.x + 1.9 * aw, top + q.y + 0.9 * aw, q.z + 0.25 * aw); } else hand.g.rotation.y = 0;
  const pull = (1 - smooth(A0 - 0.5, A0 - 0.05, T)) * Math.max(win(E.elec - 0.1, E.elec + 0.4, S.senses.end - 0.9, S.senses.end - 0.5, T) * 0, win(E.pulls, E.pulls + 1.0, S.glove.end - 0.4, S.glove.end - 0.05, T), smooth(E.never + 0.5, E.noticed + 0.3, T));
  const sweep = T < S.glove.start - 0.6 ? smooth(E.salty - 0.1, E.salty + 1.5, T) : T < 55 ? 1 - smooth(S.glove.start - 0.6, S.glove.start + 0.5, T) : smooth(E.noticed - 0.5, E.missing - 0.3, T), solid = sweep <= 0.0005 ? -1 : sweep >= 0.9995 ? 9 : lerp(-0.05, 3.4, Math.pow(sweep, 1.25));
  const ghost = Math.max(win(S.dip.start - 0.1, E.dip + 0.3, S.glove.start - 0.8, S.glove.start - 0.1, T), smooth(E.noticed + 0.2, E.missing, T) * 0.97);
  hand.set(ask ? -1 : solid, ask ? 1 : lerp(1, 0.04, ghost), T, 0.55 * pull);

  // ---- glove
  const gAway = Math.min(T < 10 ? smooth(E.glove + 0.95, E.glove + 1.8, T) : 1, near(S.glove.start - 0.3, E.gl + 0.35, S.sausage.end - 0.3, S.sausage.end + 0.7)), hook = T < 10, gp = hook ? HOOK_G : GP;
  const gl = hook ? 0.16 * Math.min(tap(E.glove + 0.05, T), tap(E.glove + 0.62, T)) : 0.13 * (1 - win(E.gl + 0.1, E.gl + 0.55, S.sausage.start - 0.1, S.sausage.start + 0.7, T));
  glove.g.visible = gAway < 0.999; glove.g.position.set(gp.x + 1.9 * gAway, top + 0.9 * gAway + gl + 0.002, gp.z + 0.2 * gAway); glove.see(win(E.fluff - 0.2, E.fluff + 0.5, S.glove.end - 0.6, S.glove.end + 0.1, T));

  // ---- sausage
  const sAway = Math.min(near(E.saus - 1.3, E.saus - 0.3, S.hook.end - 0.35, S.hook.end + 0.5), near(S.sausage.start - 0.1, E.s2 + 0.2, S.sausage.end - 0.2, S.sausage.end + 0.8)), sh = T < 10, sp = sh ? HOOK_S : FP;
  const sl = sh ? 0.17 * (1 - win(E.saus - 0.3, E.saus, S.hook.end - 0.9, S.hook.end - 0.5, T)) : 0.15 * (1 - win(E.s2 + 0.2, E.s2 + 0.65, S.sausage.end - 0.4, S.sausage.end, T));
  saus.g.visible = sAway < 0.999; saus.g.position.set(sp.x - 1.7 * sAway, top + 0.7 * sAway + sl, sp.z + 0.3 * sAway); saus.g.rotation.y = sh ? 0.5 : 0;
  const sw = win(E.full - 0.1, E.full + 1.0, 90, 91, T); saus.set(sh || sw <= 0.0005 ? -1 : sw >= 0.9995 ? 9 : lerp(-0.1, 1.6, sw), 1, T, 0);
  const pullS = win(E.full + 0.9, E.full + 1.7, S.sausage.end - 0.5, S.sausage.end - 0.15, T);

  // ---- the electricity: flat, then pulled up; dark spot left in the grid
  const macro = win(S.finger.start + 1.6, E.lands, E.dip, E.dip + 0.8, T), m2 = win(S.glove.start + 0.2, E.gl + 0.8, S.glove.end - 0.2, S.glove.end + 0.1, T);
  const hold = win(S.dip.start, E.dip + 0.3, S.glove.start - 0.4, S.glove.start + 0.4, T);
  lineH.set(pull, smooth(0, 0.35, pull) * Math.max(macro, m2, win(E.never + 0.5, E.noticed, E.noticed + 0.5, E.missing - 0.1, T) * 0.7) * (1 - 0.92 * hold), T, gy); lineG.set(0, 0, T, gy); lineS.set(pullS, smooth(0, 0.35, pullS) * win(S.sausage.start + 0.1, E.s2 + 0.5, S.sausage.end - 0.35, S.sausage.end, T), T, gy);
  U.dips.value[0].set(FP.x, FP.z, Math.max(pull, pullS)); const sTap = win(E.elec - 0.1, E.elec + 0.5, S.senses.end - 0.9, S.senses.end - 0.5, T); U.dips.value[1].set(FP.x, FP.z, sTap * (1 - Math.max(pull, pullS)));
  // the phone keeps checking: a bright row sweeps down the grid, again and again
  const lz = PH.L / 2, sweepAt = (per, t0) => lerp(-lz, lz * 1.25, frac((T - t0) / per)), sc = Math.max(win(E.check - 0.1, E.check + 0.2, E.so + 0.2, E.finds, T), 0.75 * win(E.nobody - 1.1, E.nobody - 0.8, S.glove.end - 0.4, S.glove.end - 0.1, T)); U.scan.value.set(sweepAt(0.62, E.check), sc);
  U.target.value.set(FP.x, FP.z, Math.max(win(E.finds, E.finds + 0.25, S.dip.end - 0.5, S.dip.end - 0.1, T), win(E.thinks, E.thinks + 0.3, S.sausage.end - 0.4, S.sausage.end, T)));
  const sg = smooth(E.finds + 0.4, E.knows + 0.5, T); sigU.h.value = sg * 1.15; sigU.o.value = win(E.finds + 0.3, E.finds + 0.5, S.dip.end - 0.4, S.dip.end, T); sig.visible = sigU.o.value > 0.003; ph.chipM.emissiveIntensity = 1.6 * win(E.knows + 0.3, E.knows + 0.7, S.dip.end - 0.3, S.dip.end + 0.2, T);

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
