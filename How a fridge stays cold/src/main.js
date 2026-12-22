// How a fridge stays cold: 9:16 dark-studio 3D cutaway explainer.
// Everything on screen is a pure function of time T, driven by window.seekTo(seconds) and synced to
// src/timeline.json (word timestamps + 5 scenes from faster-whisper).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import TL from './timeline.json';
import { makeTextures, makeMaterials, buildFridge, buildLoop, buildMacro, Cloud, FR, hash } from './models.js';
import { buildCaptions, Labels, smooth } from './overlay.js';

const V3 = THREE.Vector3;
const W = 1080, H = 1920, FOV = 38;
const RENDER = new URLSearchParams(location.search).has('render');
const frac = (x) => x - Math.floor(x);
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// ---------- timeline + word-driven events ----------
const norm = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
const WORDS = TL.words.map((w) => ({ ...w, n: norm(w.word) }));
function wt(word, after = 0, k = 1) {
  const n = norm(word); let c = 0;
  for (const w of WORDS) if (w.start >= after - 1e-3 && w.n === n && ++c === k) return w.start;
  console.warn('word not found in timeline:', word); return after;
}
const S = Object.fromEntries(TL.scenes.map((s) => [s.id, s]));
const s1 = S.start, s2 = S.early_middle, s3 = S.deep_middle, s4 = S.near_ending, s5 = S.final_ending;
const E = {
  dumps: wt('dumps', s1.start), open: wt('open', s2.start), sealed: wt('sealed', s2.start), insulated: wt('insulated', s2.start),
  soak: wt('soak', s2.start), carry: wt('carry', s2.start), bottom: wt('bottom', s3.start), compressor: wt('compressor', s3.start),
  squeezes: wt('squeezes', s3.start), hot: wt('hot', s3.start), pushing: wt('pushing', s3.start), coils: wt('coils', s3.start),
  escape: wt('escape', s3.start), cools: wt('cools', s4.start), valve: wt('valve', s4.start), maze: wt('maze', s4.start),
  drop: wt('drop', s4.start), icy: wt('icy', s4.start), air: wt('air', s4.start), cycle: wt('cycle', s5.start), warmer: wt('warmer', s5.start),
};

// ---------- renderer, scene, post ----------
const stageEl = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
stageEl.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04060a);
scene.fog = new THREE.FogExp2(0x04060a, 0.13);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.24;
const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.02, 60);

const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.32, 0.4, 0.96);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- lights: a 3-point rig that stays in the same place relative to the camera ----------
scene.add(new THREE.HemisphereLight(0x203048, 0x000000, 0.35));
const key = new THREE.SpotLight(0xe4ecff, 26, 14, 0.6, 0.8, 2);
key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.radius = 4;
const rimL = new THREE.SpotLight(0x3f8cff, 16, 12, 0.45, 0.95, 2);
const rimR = new THREE.SpotLight(0x58a8ff, 20, 12, 0.5, 0.9, 2);
const fill = new THREE.PointLight(0x9fb8e0, 2.5, 10, 2);
for (const l of [key, rimL, rimR]) { scene.add(l); scene.add(l.target); }
scene.add(fill);

const tex = makeTextures();
const M = makeMaterials(tex);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), M.floor);
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), M.halo); halo.renderOrder = -1; scene.add(halo);

const fridge = buildFridge(tex, M); scene.add(fridge.group);
const loop = buildLoop(tex, M, fridge); scene.add(loop.group);
const MACRO_AT = new V3(6, 1.0, 0);
const macro = buildMacro(tex, M); macro.group.position.copy(MACRO_AT); scene.add(macro.group);

// flowing refrigerant particles
const NFLOW = 150;
const flowMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0085, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), NFLOW);
flowMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NFLOW * 3), 3);
flowMesh.frustumCulled = false; loop.group.add(flowMesh);

// point clouds
const mist = new Cloud(130, tex.softDot); scene.add(mist.points);
const heat = new Cloud(140, tex.softDot); scene.add(heat.points);
const vapour = new Cloud(170, tex.softDot, { depthTest: false }); macro.group.add(vapour.points);
const sparkle = new Cloud(240, tex.softDot); macro.group.add(sparkle.points);
const air = new Cloud(90, tex.softDot); macro.group.add(air.points);
const clouds = [mist, heat, vapour, sparkle, air];
const uScale = H / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
clouds.forEach((c) => { c.uniforms.uScale.value = uScale; });

// ---------- colour helpers ----------
const COLD = new THREE.Color(0x5fd8ff), WARM = new THREE.Color(0xffb347), HOT = new THREE.Color(0xff4a1c);
const tmpC = new THREE.Color(), tmpC2 = new THREE.Color();
function tempColor(t, out) {
  if (t < 0.5) return out.copy(COLD).lerp(WARM, t / 0.5);
  return out.copy(WARM).lerp(HOT, (t - 0.5) / 0.5);
}

// ---------- camera: smooth Hermite splines through key poses, one spline per shot ----------
function shot(keys) {
  keys = keys.map(([t, p, q]) => [t, new V3(...p), new V3(...q)]);
  for (let i = 1; i < keys.length; i++) if (keys[i][0] <= keys[i - 1][0] + 0.3) keys[i][0] = keys[i - 1][0] + 0.3;
  const n = keys.length, mP = [], mQ = [];
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1) { mP.push(new V3()); mQ.push(new V3()); continue; }
    const dt = keys[i + 1][0] - keys[i - 1][0];
    mP.push(keys[i + 1][1].clone().sub(keys[i - 1][1]).divideScalar(dt).multiplyScalar(0.85));
    mQ.push(keys[i + 1][2].clone().sub(keys[i - 1][2]).divideScalar(dt).multiplyScalar(0.85));
  }
  return (T, outP, outQ) => {
    if (T <= keys[0][0]) { outP.copy(keys[0][1]); outQ.copy(keys[0][2]); return; }
    if (T >= keys[n - 1][0]) { outP.copy(keys[n - 1][1]); outQ.copy(keys[n - 1][2]); return; }
    let i = 0; while (T > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], s = (T - keys[i][0]) / h, s2 = s * s, s3 = s2 * s;
    const a = 2 * s3 - 3 * s2 + 1, b = s3 - 2 * s2 + s, c = -2 * s3 + 3 * s2, d = s3 - s2;
    outP.copy(keys[i][1]).multiplyScalar(a).addScaledVector(mP[i], b * h).addScaledVector(keys[i + 1][1], c).addScaledVector(mP[i + 1], d * h);
    outQ.copy(keys[i][2]).multiplyScalar(a).addScaledVector(mQ[i], b * h).addScaledVector(keys[i + 1][2], c).addScaledVector(mQ[i + 1], d * h);
  };
}
const m = (x, y, z) => [MACRO_AT.x + x, MACRO_AT.y + y, MACRO_AT.z + z];
const shotA = shot([                                  // stages 1-3: one continuous move around the fridge
  [0, [-2.05, 1.5, 4.75], [0, 0.95, 0]],
  [s1.end - 0.5, [-1.55, 1.32, 4.2], [0, 0.93, 0]],
  [E.open + 1.4, [1.35, 1.45, 4.0], [0.05, 0.98, 0]],
  [E.insulated + 0.3, [2.05, 1.55, 3.35], [0.06, 1.02, -0.05]],
  [s2.end - 0.3, [1.85, 1.5, 2.95], [0.02, 1.1, -0.1]],
  [E.compressor - 0.4, [2.6, 0.85, -1.2], [0.06, 0.4, -0.25]],
  [E.hot + 0.4, [1.2, 0.62, -1.95], [0.06, 0.25, -0.25]],
  [s3.end, [1.25, 1.2, -3.6], [0.0, 0.95, -0.36]],
]);
const shotB = shot([                                  // stage 4: the valve and evaporator up close
  [s4.start, m(-0.95, 0.32, 1.6), m(-0.12, 0, 0)],
  [E.valve, m(-0.78, 0.14, 1.1), m(-0.3, 0.02, 0.03)],
  [E.drop + 0.6, m(-0.3, 0.18, 1.45), m(-0.02, 0, 0)],
  [E.air, m(0.32, 0.3, 1.8), m(0.12, 0, 0)],
  [s4.end, m(0.55, 0.42, 2.0), m(0.2, 0, 0)],
]);
const shotC = shot([                                  // stage 5: x-ray of the whole loop
  [s5.start, [-2.35, 1.55, 4.0], [0, 0.95, 0]],
  [TL.duration, [-1.7, 1.35, 4.5], [0, 0.94, 0]],
]);

// ---------- overlays ----------
const updateCaptions = buildCaptions(document.getElementById('captions'), TL.words);
const labels = new Labels(document.getElementById('labels'), document.getElementById('lines'));
const L = (o) => labels.add(o);
const { W: FW, D: FD, H: FH, base, tw } = FR;
L({ text: 'Heat out', sub: 'not cold in', anchor: new V3(-FW / 2, base + FH, -FD / 2 + 0.05), tIn: E.dumps - 0.15, tOut: s1.end - 0.05, dx: 120, dy: -170 });
L({ text: 'Sealed loop', sub: 'refrigerant soaks up warmth', anchor: new V3(0.3, 1.26, fridge.zEvap), tIn: E.sealed, tOut: s2.end - 0.1, dx: -40, dy: -330 });
L({ text: 'Foam insulation', sub: 'keeps kitchen heat out', anchor: new V3(FW / 2 - tw / 2, base + 0.93, -0.09), tIn: E.insulated - 0.1, tOut: s2.end - 0.1, dx: -60, dy: 260 });
L({ text: 'Compressor', sub: 'squeezes the gas hot', anchor: () => loop.cpos.clone().add(new V3(0, 0.21, 0)), tIn: E.compressor, tOut: s3.end - 0.1, dx: -120, dy: -190 });
L({ text: 'Condenser coils', sub: 'heat escapes to the room', anchor: new V3(-0.2, 1.15, loop.zCond), tIn: E.coils - 0.1, tOut: s3.end - 0.1, dx: -80, dy: -230 });
L({ text: 'Expansion valve', sub: 'a tiny opening', anchor: new V3(MACRO_AT.x - 0.36, MACRO_AT.y + 0.12, MACRO_AT.z + 0.05), tIn: E.valve - 0.1, tOut: E.icy, dx: 80, dy: -260 });
L({ text: 'Pressure drop', sub: 'liquid flashes to icy mist', anchor: new V3(MACRO_AT.x - 0.16, MACRO_AT.y + 0.06, MACRO_AT.z + 0.05), tIn: E.drop, tOut: s4.end - 0.15, dx: -60, dy: 300 });
L({ text: 'Evaporator fins', sub: 'grab warmth from the air', anchor: new V3(MACRO_AT.x + 0.3, MACRO_AT.y + 0.23, MACRO_AT.z + 0.075), tIn: E.maze, tOut: s4.end - 0.15, dx: 40, dy: -240 });
L({ text: 'Hot side', sub: 'heat dumped in your kitchen', anchor: new V3(-0.22, 0.66, loop.zCond), tIn: s5.start + 0.5, tOut: TL.duration - 0.1, dx: -60, dy: 190 });
L({ text: 'Cold side', sub: 'heat pulled out of the food', anchor: new V3(0.12, 1.45, fridge.zEvap), tIn: s5.start + 1.1, tOut: TL.duration - 0.1, dx: 140, dy: -380 });
const fadeEl = document.getElementById('fade');

// remember each fridge-shell material's own transparency so the x-ray can fade it and restore it
for (const mm of fridge.shellMats) mm.userData.base = { transparent: mm.transparent, opacity: mm.opacity, depthWrite: mm.depthWrite };
let xrayOn = null;
function setXray(on) {
  if (xrayOn === on) return; xrayOn = on;
  for (const mm of fridge.shellMats) {
    const b = mm.userData.base;
    mm.transparent = on || b.transparent; mm.depthWrite = on ? false : b.depthWrite; mm.needsUpdate = true;
  }
}

// ---------- the frame function ----------
const camP = new V3(), camQ = new V3(), fwd = new V3(), right = new V3(), up = new V3(), tmp = new V3(), tmp2 = new V3();
const dummy = new THREE.Object3D();
let T = 0;

function update(t) {
  T = Math.min(Math.max(0, t), TL.duration);
  const stage = T < s2.start ? 1 : T < s3.start ? 2 : T < s4.start ? 3 : T < s5.start ? 4 : 5;
  const inMacro = stage === 4;

  // camera + lights
  (stage <= 3 ? shotA : inMacro ? shotB : shotC)(T, camP, camQ);
  camera.position.copy(camP); camera.lookAt(camQ); camera.updateMatrixWorld();
  fwd.copy(camQ).sub(camP).normalize(); right.crossVectors(fwd, new V3(0, 1, 0)).normalize(); up.crossVectors(right, fwd);
  const place = (obj, f, r, u) => obj.position.copy(camQ).addScaledVector(fwd, f).addScaledVector(right, r).addScaledVector(up, u);
  place(key, -2.6, -2.0, 2.5); key.target.position.copy(camQ);
  place(rimL, 2.1, -1.8, 1.3); rimL.target.position.copy(camQ);
  place(rimR, 2.1, 1.8, 0.9); rimR.target.position.copy(camQ);
  place(fill, -2.4, 2.6, 0.2);
  place(halo, 3.4, 0, 0.3); halo.lookAt(camP); halo.scale.setScalar(inMacro ? 4.2 : 6.5);

  fridge.group.visible = loop.group.visible = floor.visible = !inMacro;
  macro.group.visible = inMacro;
  mist.points.visible = heat.points.visible = !inMacro;

  // states
  const xray = stage === 5 ? 1 : 0, xg = stage === 5 ? smooth(s5.start, s5.start + 1.2, T) : 0;
  const reveal = stage === 2 || stage === 3 ? smooth(E.open, E.open + 1.7, T) : 0;
  const frost = stage >= 2 && stage <= 3 ? smooth(E.sealed - 0.3, E.soak + 0.6, T) : xray;
  const flow = stage === 1 ? 0 : stage === 5 ? 1 : smooth(E.sealed, E.sealed + 1.0, T);
  const cut = stage === 3 ? smooth(E.compressor - 0.1, E.compressor + 1.1, T) : 0;
  const heatLv = stage === 3 ? smooth(E.squeezes, E.hot + 0.5, T) : xray;
  const push = stage === 3 ? smooth(E.pushing - 0.2, E.pushing + 0.9, T) : xray;
  const escape = stage === 1 ? 0.55 * smooth(E.dumps, E.dumps + 0.9, T) : stage === 3 ? smooth(E.escape - 0.2, E.escape + 0.8, T) : 0.75 * xray;

  // fridge cutaway: the right door swings open and the front of the right wall slides away
  const e = ease(reveal);
  fridge.doorR.rotation.y = 1.75 * e;
  fridge.rightFrontGroup.position.set(1.5 * Math.max(0, e - 0.35) / 0.65, 0, 0.6 * Math.max(0, e - 0.35) / 0.65);
  fridge.rightFrontGroup.visible = e < 0.97;
  M.cutGlow.opacity = stage === 2 || stage === 3 ? smooth(E.open + 0.9, E.open + 1.7, T) * (0.8 + 0.2 * Math.sin(T * 3)) : 0;
  fridge.interiorLight.intensity = 0.28 * e;

  // x-ray
  setXray(xray > 0);
  for (const mm of fridge.shellMats) mm.opacity = mm.userData.base.opacity * (1 - 0.87 * xg);
  M.edge.opacity = 0.42 * xg;
  M.steel.emissive.set(0x0a2a4a); M.steel.emissiveIntensity = 0.5 * xg;
  M.compShell.emissive.set(0x7a1e08); M.compShell.emissiveIntensity = 0.9 * xg;

  // frost and cold glow on the evaporator (inside the fridge and in the close-up)
  const icy = inMacro ? smooth(E.icy - 0.3, E.icy + 0.8, T) : 0;
  M.fin.emissiveIntensity = inMacro ? 0.03 + 0.16 * icy : 0.45 * frost;
  M.evapPlate.emissiveIntensity = 0.3 * frost;

  // refrigerant loop tubes: emissive temperature colour with travelling pulses
  for (const s of loop.sections) {
    const hot = s.name === 'discharge' || s.name === 'condenser';
    const cold = s.name === 'evaporator' || s.name === 'suction';
    let k = 0.55 * flow;
    if (hot) k += 2.3 * heatLv + (s.name === 'condenser' ? 1.2 * push : 0);
    if (s.name === 'liquid') k += 1.2 * heatLv;
    if (cold) k += 1.6 * frost;
    if (xray) k = hot ? 3.2 : cold ? 2.4 : 2.2;
    s.mat.emissiveIntensity = k;
    s.mat.emissiveMap.offset.x = -T * 0.7;
  }

  // compressor: open a window in the shell (clipping) to reveal the glowing motor and pumping piston
  const c = loop.cpos;
  const zc = THREE.MathUtils.lerp(c.z - 0.14, c.z + 0.01, ease(cut));
  loop.clip[0].constant = -zc; loop.clip[1].constant = c.y + 0.03; loop.clip[2].constant = -(c.y + 0.195);
  loop.clip[3].constant = c.x - 0.085; loop.clip[4].constant = -(c.x + 0.085);
  loop.internals.visible = cut > 0.01;
  M.winding.emissiveIntensity = 0.3 + 3.2 * heatLv;
  loop.piston.position.x = 0.02 + 0.012 * Math.sin(T * Math.PI * 2 * 5) * (0.3 + heatLv);
  loop.coreLight.intensity = 1.6 * heatLv * cut;
  loop.blades.rotation.x = T * 14;

  // refrigerant particles along the loop
  const F = loop.flow;
  for (let i = 0; i < NFLOW; i++) {
    const sDist = frac(i / NFLOW + T * 0.42 / F.L) * F.L;
    let lo = 0, hi = F.cum.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (F.cum[mid] <= sDist) lo = mid; else hi = mid; }
    const f = (sDist - F.cum[lo]) / Math.max(1e-6, F.cum[hi] - F.cum[lo]);
    tmp.copy(F.pts[lo]).lerp(F.pts[hi], f);
    const visible = F.vis[lo] && F.vis[hi] ? 1 : 0;
    dummy.position.copy(tmp); dummy.scale.setScalar(flow * visible * (xray ? 1.35 : 1)); dummy.updateMatrix();
    flowMesh.setMatrixAt(i, dummy.matrix);
    const temp = THREE.MathUtils.lerp(F.temp[lo], F.temp[hi], f);
    tempColor(temp, tmpC).multiplyScalar(2.2 + 1.8 * (temp > 0.5 ? heatLv : frost));
    flowMesh.setColorAt(i, tmpC);
  }
  flowMesh.instanceMatrix.needsUpdate = true; flowMesh.instanceColor.needsUpdate = true;

  // cold mist drifting off the evaporator inside the fridge
  const mistLv = stage === 2 || stage === 3 ? frost * (stage === 3 ? 0.5 : 1) : 0.8 * xray;
  tmpC2.set(0xbfeaff);
  for (let i = 0; i < mist.count; i++) {
    const p = frac(T * 0.22 + hash(i));
    const x = (hash(i + 3) - 0.5) * 0.62, y = 1.0 + hash(i + 5) * 0.66 - p * 0.28, z = fridge.zEvap + 0.03 + p * 0.5;
    mist.set(i, x + 0.03 * Math.sin(T * 0.8 + i), y, z, 0.05 + 0.16 * p, Math.sin(Math.PI * p) * 0.16 * mistLv, tmpC2);
  }
  mist.commit();
  // heat shimmer leaving the condenser into the room
  tmpC2.set(0xff7a35);
  for (let i = 0; i < heat.count; i++) {
    const p = frac(T * 0.3 + hash(i + 50));
    const x = (hash(i + 51) - 0.5) * 0.7, y = 0.45 + hash(i + 52) * 1.2 + p * 0.45, z = loop.zCond - 0.02 - p * 0.55;
    heat.set(i, x + 0.04 * Math.sin(T * 1.3 + i), y, z, 0.05 + 0.14 * p, Math.sin(Math.PI * p) * 0.2 * escape, tmpC2);
  }
  heat.commit();

  // ---------- close-up: valve -> mist -> fins ----------
  if (inMacro) {
    const cool = smooth(E.cools - 0.2, E.cools + 1.0, T);
    const vap = 0.3 + 0.7 * smooth(E.drop - 0.3, E.drop + 0.7, T);
    const airLv = smooth(E.air - 0.3, E.air + 0.8, T);
    macro.inletMat.emissive.copy(HOT).lerp(WARM, cool); macro.inletMat.emissiveIntensity = 1.8; macro.inletMat.emissiveMap.offset.x = -T * 0.7;
    macro.outletMat.emissiveIntensity = 0.8 + 2.2 * vap; macro.outletMat.emissiveMap.offset.x = -T * 0.9;
    macro.frostCu.emissiveIntensity = 0.1 + 0.45 * icy;
    for (let i = 0; i < vapour.count; i++) {
      const p = frac(T * 0.5 + hash(i + 100));
      const sp = Math.pow(p, 0.7);
      const x = -0.29 + p * 0.95, y = 0.06 + (hash(i + 101) - 0.5) * 0.46 * sp, z = 0.05 + (hash(i + 102) - 0.5) * 0.2 * sp;
      tmpC2.set(0xffffff).lerp(COLD, Math.min(1, p * 1.3));
      vapour.set(i, x, y + 0.01 * Math.sin(T * 2 + i), z, 0.025 + 0.15 * p, Math.pow(Math.sin(Math.PI * p), 1.2) * 0.3 * vap, tmpC2);
    }
    vapour.commit();
    tmpC2.set(0xe8f8ff);
    for (let i = 0; i < sparkle.count; i++) {
      const fx = -0.055 + Math.floor(hash(i + 200) * 64) * 0.01 + 0.002;
      const tw2 = 0.35 + 0.65 * Math.max(0, Math.sin(T * 3 + i * 1.7));
      sparkle.set(i, fx, (hash(i + 201) - 0.5) * 0.44, (hash(i + 202) - 0.5) * 0.15, 0.007, icy * tw2 * 0.8, tmpC2);
    }
    sparkle.commit();
    tmpC2.set(0xcff4ff);
    for (let i = 0; i < air.count; i++) {
      const p = frac(T * 0.55 + hash(i + 300));
      air.set(i, -0.04 + hash(i + 301) * 0.6, (hash(i + 302) - 0.5) * 0.42, 0.42 - p * 0.84, 0.014, Math.sin(Math.PI * p) * 0.45 * airLv, tmpC2);
    }
    air.commit();
  }

  // fades between the fridge and the close-up
  const dip = (t0) => { const d = Math.abs(T - t0); return d < 0.3 ? 1 - ease(d / 0.3) : 0; };
  fadeEl.style.opacity = Math.max(dip(s4.start), dip(s5.start));

  updateCaptions(T);
  labels.update(T, camera);
}

function seekTo(seconds) {
  update(seconds);
  composer.render();
  return T;
}
window.seekTo = seekTo;
window.TIMELINE = { duration: TL.duration, scenes: TL.scenes };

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

window.__ready = (async () => {
  await Promise.all([document.fonts.load('800 80px Montserrat'), document.fonts.load('600 30px Inter'), document.fonts.load('400 20px Inter')]);
  await document.fonts.ready;
  seekTo(0); seekTo(0);
  return true;
})();
