// How a fridge stays cold: 9:16 studio cutaway. Every frame is a pure function of time T via window.seekTo(seconds),
// with events timed to the spoken words in src/timeline.json.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import TL from './timeline.json';
import { v, V3, hash, makeTextures, makeBackdrop, makeStudioEnv, makeFloor, makeGradePass, makeMaterials, ribbon, Sparks } from './studio.js';
import { buildFridge, F } from './fridge.js';
import { buildLoop, buildMacro } from './machine.js';
import { buildCaptions, Labels, smooth } from './overlay.js';

const W = 1080, H = 1920, FOV = 26, RENDER = new URLSearchParams(location.search).has('render');
const frac = (x) => x - Math.floor(x), lerp = THREE.MathUtils.lerp, rad = Math.PI / 180;
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (6 * x - 15) + 10); };
const span = (a, b, t) => ease((t - a) / (b - a));

// ---------- word-driven events ----------
const norm = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, '');
const wt = (word, after = 0) => { const w = TL.words.find((q) => q.start >= after - 1e-3 && norm(q.word) === word); if (!w) throw new Error('word not in timeline: ' + word); return w.start; };
const S = Object.fromEntries(TL.scenes.map((s) => [s.id, s])), s1 = S.start, s2 = S.early_middle, s3 = S.deep_middle, s4 = S.near_ending, s5 = S.final_ending;
const E = {
  pulls: wt('pulls'), dumps: wt('dumps'), open: wt('open', s2.start), sealed: wt('sealed'), insulated: wt('insulated'), soak: wt('soak'), groceries: wt('groceries'), carry: wt('carry'),
  comp: wt('compressor'), squeezes: wt('squeezes'), hot: wt('hot', s3.start), pushing: wt('pushing'), coils: wt('coils'), escape: wt('escape'),
  cools: wt('cools'), valve: wt('valve'), maze: wt('maze'), drop: wt('drop'), icy: wt('icy'), grabs: wt('grabs'), air: wt('air', s4.start), cycle: wt('cycle'), warmer: wt('warmer'),
};

// ---------- renderer ----------
const stageEl = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; stageEl.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = makeBackdrop(); scene.backgroundIntensity = 1.7;
const envRoom = makeStudioEnv(renderer), envMacro = makeStudioEnv(renderer, 0xdbe9f5, 5); scene.environment = envRoom;
const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 60);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.32, 0.55, 1.0));
composer.addPass(new OutputPass()); composer.addPass(makeGradePass());

const key = new THREE.DirectionalLight(0xf3f6ff, 1.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.006; key.shadow.radius = 5;
Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.6, bottom: -1.4, near: 1, far: 12 }); scene.add(key, key.target);
const rimL = new THREE.DirectionalLight(0x4aa4ff, 0.7), rimR = new THREE.DirectionalLight(0x4aa4ff, 0.6); scene.add(rimL, rimL.target, rimR, rimR.target);

RectAreaLightUniformsLib.init(); const panelLight = new THREE.RectAreaLight(0xf1f5ff, 1.7, 2.0, 1.8); scene.add(panelLight);   // softbox whose falloff draws a gradient across the doors

// ---------- models ----------
const tex = makeTextures(), M = makeMaterials(tex);
const floor = makeFloor(); scene.add(floor);
const fr = buildFridge(M), lp = buildLoop(M); scene.add(fr.g, lp.g);
const MAC = v(10, 1, 0), mac = buildMacro(M); mac.g.position.copy(MAC); scene.add(mac.g);

// doors can dissolve from the left in the x-ray stage
// the big flat faces get neutral side lights: they would mirror a whole blue rim light as the camera swings past
const envPanels = makeStudioEnv(renderer, 0xc9d8e8, 0.7), flatMats = [M.steelL, M.steelR, M.steelD, M.backPanel, M.glossBlack, M.doorGlass]; for (const m of flatMats) m.envMap = envPanels;
const uX = { value: 0 }, doorMats = [M.steelL, M.steelR, M.steelD, M.handle, M.rubber, M.black, M.glossBlack];
for (const m of [M.steelL, M.steelR, M.steelD, M.handle]) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uX = uX;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWx;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWx=(modelMatrix*vec4(position,1.)).x;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWx; uniform float uX;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a*=mix(1.,mix(.10,.80,smoothstep(-.30,.30,vWx)),uX);');
  };
  m.customProgramCacheKey = () => 'xdoor';
}
let xr = null;
function setXray(on) {
  if (xr === on) return; xr = on;
  for (const m of [M.steelL, M.steelR, M.steelD, M.handle]) { m.transparent = on; m.depthWrite = !on; m.needsUpdate = true; }
  for (const o of [fr.wallL, fr.wallR, fr.panel, fr.shell, fr.back, ...fr.gaskets, ...fr.hinges]) o.visible = !on;
  M.glass.opacity = on ? 0.05 : 0.13; M.glassEdge.opacity = on ? 0.16 : 0.6; M.glossBlack.transparent = on; M.glossBlack.opacity = on ? 0.5 : 1; M.glossBlack.needsUpdate = true;
  fr.ghost.visible = on;
}

// ---------- air and heat ----------
const fx = { room: [], inside: [], warm: [], coil: [], swirl: [], exhaust: [], macro: [] };
const R = (list, pts, w, side, o, parent = scene) => { const r = ribbon(pts, w, side, o); parent.add(r); list.push(r); return r; };
const RED = 0xff2a12, ORG = 0xff7a2a, BLU = 0x1676ff, CYA = 0x49c4ff;
const zB = -F.D / 2;
for (let i = 0; i < 3; i++) {                                  // stage 1: heat leaving the back and rolling into the room
  const y = 0.55 + i * 0.42; R(fx.room, [v(-0.1, y - 0.15, zB - 0.12), v(-0.5, y - 0.05, zB - 0.22), v(-0.86, y + 0.12, zB - 0.02), v(-1.12, y + 0.42, 0.12), v(-1.2, y + 0.85, 0.1)], 0.3, v(0.1, 0.9, 0.35).normalize(), { a: RED, b: 0xff5a1c, seed: i * 1.7 + 0.3, lines: 4 });
}
for (let i = 0; i < 4; i++) {                                  // cold air falling from the duct over the shelves
  const x = -0.24 + i * 0.16; R(fx.inside, [v(x, 1.72, -0.2), v(x + 0.01, 1.66, -0.08), v(x + 0.015, 1.5, 0.06), v(x, 1.2, 0.12 + 0.02 * i), v(x - 0.015, 0.92, 0.16), v(x, 0.7, 0.14)], 0.15, v(1, 0, 0.12).normalize(), { a: CYA, b: BLU, seed: i * 2.3, lines: 3 });
}
[[-0.26, 1.08, 0.1, 1.42], [-0.2, 1.32, 0.05, 1.52], [0.05, 1.07, 0.08, 1.36], [0.18, 0.76, 0.1, 1.3], [-0.22, 0.76, 0.1, 1.3]].forEach(([x, y, z, ty], i) =>
  R(fx.warm, [v(x, y, z), v(x + 0.03, lerp(y, ty, 0.45) + 0.05, z - 0.04), v(lerp(x, 0.05, 0.5), ty, -0.1), v(lerp(x, 0.05, 0.75), ty + 0.03, lp.zE + 0.02)], (t) => 0.09 - 0.03 * t, v(0.9, 0.3, 0.2).normalize(), { a: ORG, b: 0x7f9dff, seed: i * 3.1 + 1, lines: 3 }));
for (let i = 0; i < 4; i++) {                                  // heat rising off the condenser
  const x = -0.27 + i * 0.18; R(fx.coil, [v(x, 0.5, lp.zC - 0.03), v(x + 0.02, 0.78, lp.zC - 0.09), v(x - 0.03, 1.08, lp.zC - 0.16), v(x + 0.03, 1.42, lp.zC - 0.25), v(x - 0.02, 1.85, lp.zC - 0.34)], 0.19, v(1, 0, -0.15).normalize(), { a: RED, b: ORG, seed: i * 1.9 + 0.6, lines: 4 });
}
{ // stage 5: one big circulation of cold air, plus heat leaving at the back
  const loop = (k, z, s) => [v(-0.02, 1.62, -0.15), v(0.1, 1.72, z), v(0.3 * s, 1.62, z + 0.05), v(0.35 * s, 1.3, z + 0.07), v(0.26 * s, 0.98, z + 0.04), v(0.02, 0.9 - k * 0.03, z), v(-0.16, 1.02, -0.06), v(-0.2, 1.25, -0.12), v(-0.12, 1.45, -0.15)];
  R(fx.swirl, loop(0, 0.02, 1), 0.13, v(0.2, 0.5, 0.85).normalize(), { a: CYA, b: BLU, seed: 1, lines: 4, segs: 140 });
  R(fx.swirl, loop(1, 0.12, 0.8), 0.1, v(0.3, 0.6, 0.7).normalize(), { a: CYA, b: BLU, seed: 4, lines: 3, segs: 140 });
  R(fx.swirl, [v(0.2, 0.92, 0.1), v(0.32, 0.78, 0.12), v(0.36, 0.55, 0.12), v(0.26, 0.32, 0.1), v(0.02, 0.24, 0.05), v(-0.15, 0.32, 0)], 0.11, v(0.3, 0.3, 0.9).normalize(), { a: CYA, b: BLU, seed: 6, lines: 3 });
  for (let i = 0; i < 3; i++) { const y = 0.5 + i * 0.24; R(fx.exhaust, [v(-0.15, y, zB - 0.08), v(-0.48, y + 0.03, zB - 0.16), v(-0.8, y + 0.14, zB - 0.05), v(-1.05, y + 0.36, 0.05), v(-1.16, y + 0.75, 0.05)], 0.24, v(0.1, 0.9, 0.3).normalize(), { a: RED, b: 0xff5a1c, seed: i * 2.1 + 2, lines: 4 }); }
}
for (let i = 0; i < 3; i++) {                                  // stage 4: warm air blown through the fins, leaving cold
  const y = 0.17 - i * 0.17; R(fx.macro, [v(-0.6, y + 0.17, 0.95), v(-0.22, y + 0.13, 0.76), v(0.1, y + 0.05, 0.44), v(0.34, y, 0.11)], (t) => 0.2 - 0.07 * t, v(0.15, 0.95, 0.1).normalize(), { a: 0xff5a1c, b: 0x5fb4ff, seed: i * 2.7, lines: 4 }, mac.g);
}
const all = Object.values(fx).flat();
const show = (list, o, T, head = 2) => list.forEach((r, i) => { const k = typeof o === 'function' ? o(i) : o; r.visible = k > 0.003; r.userData.u.uO.value = k; r.userData.u.uT.value = T * 0.55; r.userData.u.uHead.value = typeof head === 'function' ? head(i) : head; });
const sparks = new Sparks(170, tex.dot); scene.add(sparks.points); sparks.u.uS.value = H / (2 * Math.tan(FOV * rad / 2));
const dust = new Sparks(150, tex.dot); mac.g.add(dust.points); dust.u.uS.value = sparks.u.uS.value;

// ---------- camera: orbits in (yaw, pitch, distance, target), so it never cuts through the model ----------
function track(keys) {
  const n = keys.length, D = keys[0].length;
  const tan = keys.map((k, i) => (i === 0 || i === n - 1 ? k.map(() => 0) : k.map((_, d) => {      // monotone tangents: no overshoot
    const a = (k[d] - keys[i - 1][d]) / (k[0] - keys[i - 1][0]), b = (keys[i + 1][d] - k[d]) / (keys[i + 1][0] - k[0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  })));
  return (T) => {
    if (T <= keys[0][0]) return keys[0]; if (T >= keys[n - 1][0]) return keys[n - 1];
    let i = 0; while (T > keys[i + 1][0]) i++; const h = keys[i + 1][0] - keys[i][0], s = (T - keys[i][0]) / h, q = s * s, c = q * s, o = [];
    for (let d = 0; d < D; d++) o.push((2 * c - 3 * q + 1) * keys[i][d] + (c - 2 * q + s) * h * tan[i][d] + (3 * q - 2 * c) * keys[i + 1][d] + (c - q) * h * tan[i + 1][d]);
    return o;
  };
}
//            time               yaw  pitch dist  target
const camA = track([
  [0, -29, 7, 7.3, 0, 0.72, 0], [s1.end - 0.4, -22, 8, 6.7, -0.05, 0.74, 0],
  [E.open + 2.0, 30, 10, 6.4, 0, 0.76, 0], [E.insulated + 0.8, 34, 10, 5.4, 0.04, 0.92, 0], [E.groceries, 29, 9, 4.6, 0.03, 1.04, 0], [s2.end - 0.7, 31, 8, 5.4, 0.03, 0.9, 0],
  [E.comp, 151, 9, 4.3, 0.0, 0.6, -0.2], [E.hot, 157, 9, 2.75, 0.03, 0.4, -0.25], [E.pushing, 156, 9, 3.1, 0.02, 0.46, -0.25], [E.escape + 0.2, 152, 7, 5.0, 0, 0.86, -0.25], [s4.start + 0.4, 151, 7, 5.2, 0, 0.9, -0.25]]);
const camB = track([
  [s4.start, -36, 11, 4.3, -0.05, -0.02, 0], [E.cools, -36, 11, 3.9, -0.08, -0.02, 0], [E.valve + 0.3, -33, 9, 2.7, -0.2, 0.0, 0.05],
  [E.drop, -31, 10, 3.15, 0.0, -0.01, 0], [E.icy + 0.6, -27, 10, 3.0, 0.16, -0.01, 0], [E.air, -20, 11, 3.35, 0.22, 0, 0], [s5.start + 0.4, -16, 12, 3.6, 0.24, 0, 0]]);
const camC = track([[s5.start - 0.4, -37, 9, 6.2, -0.07, 0.74, 0], [TL.duration, -29, 7, 6.9, -0.04, 0.74, 0]]);

// ---------- overlays ----------
const updateCaptions = buildCaptions(document.getElementById('captions'), TL.words);
const labels = new Labels(document.getElementById('labels'), document.getElementById('lines'));
const L = (text, anchor, tIn, tOut, dx, dy) => labels.add({ text, anchor, tIn, tOut, dx, dy });
const mp = (x, y, z) => MAC.clone().add(v(x, y, z));
L('Waste heat', v(-0.98, 1.42, 0.03), E.dumps, s1.end - 0.05, 60, -190);
L('Sealed loop', v(0.24, 1.57, lp.zE + 0.01), E.sealed, E.insulated - 0.15, 40, -330);
L('Foam insulation', v(F.W / 2 - F.tw / 2, 1.0, -0.13), E.insulated, E.insulated + 2.1, 40, -560);
L('Refrigerant', v(0.02, lp.eMid, lp.zE + 0.01), E.soak, E.carry + 0.6, 170, -470);
L('Compressor', v(0.12, 0.29, zB + 0.05), E.comp, E.hot + 0.8, 90, -470);
L('Condenser coils', v(0.31, 0.95, lp.zC), E.coils - 0.1, s4.start - 0.25, -30, -250);
L('Expansion valve', mp(-0.3, 0.05, 0.1), E.valve, E.valve + 1.45, 70, -470);
L('Evaporator fins', mp(0.32, 0.262, 0.1), E.maze + 0.6, E.drop + 0.4, 30, -230);
L('Icy mist', mp(0.2, 0.05, 0.16), E.icy, E.grabs + 0.9, 90, -470);
L('Hot side', v(-0.31, 0.62, lp.zC), s5.start + 0.5, E.cycle + 1.9, -20, 250);
L('Cold side', v(0.1, 1.52, lp.zE), E.cycle + 2.1, TL.duration - 0.2, 150, -390);
const fadeEl = document.getElementById('fade');

// ---------- the frame ----------
const tgt = new V3(), off = new V3(); let T = 0;
function update(t) {
  T = Math.min(Math.max(0, t), TL.duration);
  const stage = T < s2.start ? 1 : T < s3.start ? 2 : T < s4.start ? 3 : T < s5.start ? 4 : 5, inM = stage === 4, xray = stage === 5;
  const [, yaw, pitch, dist, tx, ty, tz] = (inM ? camB : xray ? camC : camA)(T);
  tgt.set(tx, ty, tz); if (inM) tgt.add(MAC);
  const Y = yaw * rad, P = pitch * rad; off.set(Math.sin(Y) * Math.cos(P), Math.sin(P), Math.cos(Y) * Math.cos(P));
  camera.position.copy(tgt).addScaledVector(off, dist); camera.lookAt(tgt); camera.updateMatrixWorld();
  // the light rig and softboxes travel with the camera so the metal always reads well
  scene.environment = inM ? envMacro : envRoom;
  scene.environmentRotation.set(0, Y + (inM ? -0.7 : 0), 0); for (const m of flatMats) m.envMapRotation.copy(scene.environmentRotation);
  const pa = -Y * 0.9 + (Y < 0 ? 0.08 : -0.02); panelLight.position.set(Math.sin(pa) * 2.6, 1.95, 0.34 + Math.cos(pa) * 2.6); panelLight.lookAt(0, 1.1, 0.34); panelLight.intensity = inM ? 0 : xray ? 0.6 : 1.7 * (1 - smooth(s3.start - 0.45, s3.start + 0.6, T));   // fades as the camera leaves the doors
  rimL.intensity = inM ? 0.15 : 0.7; rimR.intensity = inM ? 0.15 : 0.6;
  const rel = (l, x, y, z) => { l.target.position.copy(tgt); l.position.set(x * Math.cos(Y) + z * Math.sin(Y), y, -x * Math.sin(Y) + z * Math.cos(Y)).add(tgt); };
  rel(key, -3.2, 5.0, 3.6); rel(rimL, -4, 1.6, -3.4); rel(rimR, 4, 1.4, -3.4);
  scene.environmentIntensity = xray ? 0.8 : inM ? 1.0 : 0.95;
  key.intensity = xray ? 0.8 : 1.5;

  fr.g.visible = lp.g.visible = floor.visible = !inM; mac.g.visible = inM;
  setXray(xray); uX.value = 1;

  // cutaway: door, drawer half and wall panel slide off together, then close again before the camera goes round the back
  const openK = stage <= 3 ? span(E.open - 0.05, E.open + 1.5, T) * (1 - span(s2.end - 1.05, s2.end + 0.15, T)) : 0;
  const cutting = openK > 0.0005; fr.drawer.visible = !cutting; fr.half.visible = cutting; fr.halfR.visible = cutting;
  fr.front.position.set(1.5 * openK, 0, 0.12 * Math.sin(Math.PI * Math.min(1, openK * 1.6))); fr.front.visible = openK < 0.995;
  M.cut.opacity = smooth(0.55, 1, openK) * (0.85 + 0.15 * Math.sin(T * 2.4)); fr.cutG.visible = openK > 0.5;
  fr.lamp.intensity = xray ? 0.2 : 0.3; const chill = stage === 2 ? smooth(E.sealed - 0.2, E.sealed + 1.2, T) * (1 - smooth(s2.end - 0.6, s2.end, T)) : xray ? 1 : 0; fr.cold.intensity = 0.45 * chill;
  if (xray) { fr.gm.uniforms.uO.value = 1; fr.edgeM.opacity = 0.5; }
  fr.duct.visible = !xray;

  // refrigerant loop
  const m = lp.m, set = (mm, k, head = 2) => { const u = mm.userData.u; u.uInt.value = k; u.uHead.value = head; u.uT.value = T * 0.9; };
  const heat = stage === 3 ? smooth(E.squeezes, E.hot + 0.4, T) : xray ? 1 : 0, push = stage === 3 ? (T - E.pushing) / (E.escape + 0.3 - E.pushing) : xray ? 2 : -1;
  set(m.discharge, 2.3 * heat, stage === 3 ? lerp(-0.1, 1.2, smooth(E.squeezes + 0.3, E.pushing + 0.2, T)) : 2);
  set(m.condenser, xray ? 1.5 : 2.0, push * 1.1); set(m.liquid, xray ? 1.6 : 1.3 * smooth(0.95, 1.15, push)); set(m.feed, 1.5 * chill); set(m.evap, (xray ? 1.7 : 1.25) * chill, stage === 2 ? lerp(0, 1.2, smooth(E.sealed - 0.1, E.sealed + 2, T)) : 2);
  set(m.suction, (xray ? 1.6 : 1.0) * (stage === 2 ? smooth(E.carry - 0.3, E.carry + 0.5, T) : stage === 3 ? 0.6 : chill), 2);

  // compressor
  const c = lp.comp, open = stage === 3 ? span(E.comp - 0.35, E.comp + 0.75, T) : 0, w = Math.PI * 2 * 1.9 * T, run = 0.5 + 0.5 * Math.cos(w);
  for (const s of [c.outM, c.inM]) { s.userData.u.uOpen.value = open; s.userData.u.uGlow.value = heat; } c.inn.visible = open > 0.01;
  c.outM.emissive.set(0x7a1606); c.outM.emissiveIntensity = xray ? 0.55 : 0;
  c.crank.rotation.y = w; const face = lerp(-0.002, 0.034, run); c.piston.position.x = face + 0.008;       // piston sweeps the bore; the gas glows as it is squeezed
  const x0 = -0.011, gl = Math.max(0.002, face - x0); c.gas.scale.y = gl; c.gas.position.x = x0 + gl / 2; c.gasM.color.setRGB(1, 0.36, 0.09).multiplyScalar((0.35 + 2.6 * (1 - run) * (1 - run)) * (0.25 + 0.75 * heat));
  c.wind.userData.u.uInt.value = 0.55 * heat; c.wind.userData.u.uT.value = T; const hu = c.hotM.userData.u; hu.uInt.value = 2.6 * heat; hu.uT.value = T * 1.3;
  c.light.intensity = open * (0.10 + 0.42 * heat) + (xray ? 0.15 : 0); lp.blades.rotation.z = -T * 9;

  // air and heat ribbons
  show(all, 0, T);
  if (stage === 1) show(fx.room, (i) => 0.95 * smooth(E.dumps - 0.5 + i * 0.15, E.dumps + 0.4 + i * 0.15, T) * (1 - smooth(s2.start - 0.6, s2.start - 0.05, T)), T, (i) => 1.5 * smooth(E.dumps - 0.5 + i * 0.15, E.dumps + 1.2 + i * 0.15, T));
  if (stage === 2) {
    const out = 1 - smooth(s2.end - 1.2, s2.end - 0.5, T);
    show(fx.inside, (i) => 0.5 * out * (1 - 0.75 * smooth(E.soak - 0.4, E.soak + 0.4, T)) * smooth(E.sealed + 0.6 + i * 0.12, E.sealed + 1.8 + i * 0.12, T), T);
    show(fx.warm, (i) => 1.25 * out * smooth(E.soak - 0.1 + i * 0.12, E.soak + 0.7 + i * 0.12, T), T);
  }
  if (stage === 3) show(fx.coil, (i) => 0.6 * smooth(E.coils - 0.2 + i * 0.15, E.escape + 0.2 + i * 0.15, T), T, (i) => 1.5 * smooth(E.coils - 0.2 + i * 0.1, E.escape + 0.8 + i * 0.1, T));
  if (xray) { show(fx.swirl, 0.8, T); show(fx.exhaust, 0.8, T); }
  for (let i = 0; i < sparks.n; i++) {                        // embers off the hot pipes
    const p = frac(T * (0.16 + 0.16 * hash(i)) + hash(i + 7)), k = stage === 3 ? heat * Math.sin(Math.PI * p) : xray ? 0.35 * Math.sin(Math.PI * p) : 0, near = i % 3 === 0;
    const a = near ? [0.1 + (hash(i + 1) - 0.5) * 0.3, 0.2 + hash(i + 2) * 0.15] : [(hash(i + 1) - 0.5) * 0.66, 0.42 + hash(i + 2) * 0.75], kk = k * (near ? 1 : smooth(0.1, 0.8, push));
    sparks.set(i, a[0] + 0.03 * Math.sin(T * 1.1 + i), a[1] + p * 0.3, lp.zC - 0.04 - p * 0.14 * hash(i + 3), 0.003 + 0.004 * hash(i + 4), 3.4 * kk, 1.2 * kk, 0.3 * kk);
  }
  sparks.commit(); sparks.points.visible = stage === 3 || xray;

  // close-up
  if (inM) {
    const cool = smooth(E.cools - 0.2, E.cools + 1.4, T), jet = smooth(E.valve + 0.1, E.valve + 0.7, T), burst = smooth(E.drop - 0.2, E.drop + 0.9, T), ice = smooth(E.icy - 0.6, E.icy + 1.4, T), air = smooth(E.grabs - 0.3, E.grabs + 0.8, T);
    const iu = mac.inM.userData.u; iu.uA.value.set(0xff4a14).lerp(new THREE.Color(0xffa040), cool); iu.uB.value.copy(iu.uA.value); set(mac.inM, lerp(1.9, 0.75, cool));
    set(mac.tubeM, 0.05 + 0.3 * burst); set(mac.sucM, 0.5 * burst); mac.jetM.uniforms.uT.value = T; mac.jetM.uniforms.uO.value = jet * (0.8 + 0.6 * burst);
    [[0.55 * burst], [0.4 * ice], [1.25 * jet * (0.35 + 0.65 * burst)], [0.35 * burst]].forEach(([o], i) => { mac.wisps[i].userData.u.uO.value = o; mac.wisps[i].userData.u.uT.value = T; });
    mac.iceMesh.visible = ice > 0.01; const d = mac.iceMesh.userData, key2 = Math.round(ice * 200);
    if (d.k !== key2) { d.k = key2; const o = new THREE.Object3D(); d.list.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.rotation.set(q[3], q[4], q[5]); o.scale.setScalar(Math.max(0.0001, q[6] * smooth(hash(i) * 0.6, hash(i) * 0.6 + 0.4, key2 / 200))); o.updateMatrix(); mac.iceMesh.setMatrixAt(i, o.matrix); }); mac.iceMesh.instanceMatrix.needsUpdate = true; }
    mac.blue.intensity = 0.22 * burst;
    show(fx.macro, (i) => 0.75 * smooth(i * 0.12, 0.6 + i * 0.12, air), T, 2);
    for (let i = 0; i < dust.n; i++) { const p = frac(T * (0.25 + 0.3 * hash(i)) + hash(i + 3)), k = burst * Math.sin(Math.PI * p) * 0.9; dust.set(i, -0.1 + p * 0.95, (hash(i + 5) - 0.5) * 0.62 * Math.pow(p, 0.6), 0.09 + 0.1 * hash(i + 6), 0.004 + 0.006 * hash(i + 8), 0.7 * k, 1.5 * k, 2.1 * k); }
    dust.commit();
  }
  const dip = (a) => { const d = Math.abs(T - a); return d < 0.26 ? 1 - ease(d / 0.26) : 0; }; fadeEl.style.opacity = Math.max(dip(s4.start), dip(s5.start));
  updateCaptions(T); labels.update(T, camera);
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

window.__ready = (async () => {
  await Promise.all([document.fonts.load('800 80px Montserrat'), document.fonts.load('600 30px Inter'), document.fonts.load('400 20px Inter')]);
  await document.fonts.ready;
  seekTo(0); seekTo(0);
  return true;
})();
