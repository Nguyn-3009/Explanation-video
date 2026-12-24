// How a stapler folds the staple. Everything on screen is a pure function of time: window.seekTo(seconds).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { TL, S, track, open, gap, lift, FIRE, bladeUp } from './times.js';
import { V3, v, makeTextures, makeBackdrop, makeStudioEnv, makeGradePass, makeMaterials } from './studio.js';
import { buildCaptions, Labels, smooth } from './overlay.js';
import { buildStapler, Q } from './stapler.js';
import { buildFinger } from './finger.js';

const W = 1080, H = 1920, FOV = 24, rad = Math.PI / 180, QS = new URLSearchParams(location.search), RENDER = QS.has('render'), RS = +(QS.get('rs') || 1);   // rs: render scale, for fast motion checks
const lerp = (a, b, t) => a + (b - a) * t;
let done; window.__ready = new Promise((r) => { done = r; });
await Promise.all([document.fonts.load('800 80px Montserrat'), document.fonts.load('600 30px Inter'), document.fonts.load('400 20px Inter')]); await document.fonts.ready;

// ---------- renderer ----------
const stageEl = document.getElementById('stage'), renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W * RS, H * RS); renderer.domElement.style.cssText += `;width:${W}px;height:${H}px`; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = RS >= 0.5; renderer.shadowMap.type = THREE.PCFSoftShadowMap; stageEl.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = makeBackdrop(); scene.backgroundIntensity = 1.6; scene.environment = makeStudioEnv(renderer, 0x86bcff, 3.6);
const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 60);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W * RS, H * RS, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.34, 0.55, 1.0)); composer.addPass(new OutputPass()); composer.addPass(makeGradePass());
const key = new THREE.DirectionalLight(0xfff4ec, 1.8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.008; key.shadow.radius = 7; Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 1, far: 12 });
const rimL = new THREE.DirectionalLight(0x5aa8ff, 1.3), rimR = new THREE.DirectionalLight(0x5aa8ff, 1.5); scene.add(key, key.target, rimL, rimL.target, rimR, rimR.target);

// ---------- models ----------
const M = makeMaterials(makeTextures()), st = buildStapler(M), rig = new THREE.Group(); rig.add(st.root); scene.add(rig);
const hand = await buildFinger('assets/models/hand.glb'); hand.scale.setScalar(4.0); st.G.handle.add(hand);   // 1 unit = 2.5 cm for the hand too
const plane = new THREE.Plane(new V3(0, 0, -1), 100); renderer.localClippingEnabled = true;
const back = new THREE.Plane(new V3(0, 0, 1), 100); st.root.traverse((o) => { if (o.material && !o.material.isShaderMaterial) for (const m of [o.material].flat()) m.clippingPlanes = [back]; });
for (const g of [st.G.base, st.G.plate, st.G.paper]) g.traverse((o) => { if (o.material && !o.material.isShaderMaterial && o !== st.staple) for (const m of [o.material].flat()) m.clippingPlanes = [back, plane]; });   // hides the far end in the close-ups, so nothing distracts behind the staple                     // cuts the base, plate and paper open just in front of the staple
const capD = new THREE.Mesh(new THREE.PlaneGeometry(1.21, 0.275), new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0.22, emissiveMap: (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#6f93b8'); g.addColorStop(0.05, '#3a5878'); g.addColorStop(1, '#0a121c'); x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() })); st.root.add(capD);

// ---------- camera: yaw, pitch, distance, the point we look at, how far above the captions it sits ----------
const cam = track([
  [0, -30, 27, 20.8, 0.1, 0.95, -1.4, 0.35], [1.05, -27, 27, 19.6, 0.08, 0.8, -1.2, 0.35], [2.25, -12, 24, 9.6, 0.35, 1.55, 2.2, 1], [2.95, -9, 24, 7.6, 0.10, 1.60, 0.9, 1], [3.95, -4, 22, 4.4, 0.03, 1.75, 1.95, 1], [5.85, 6, 21, 2.9, 0, 1.76, 2.1, 1],
  [7.0, -40, 20, 24.5, 0.1, 0.75, -2.3, 1], [8.05, -46, 20, 24.0, 0.1, 0.75, -2.3, 1], [9.0, -56, 26, 9.5, 0, 0.98, -1.1, 1], [10.1, -48, 28, 4.6, 0, 1.05, -0.45, 1], [11.0, -42, 25, 3.3, 0, 1.08, -0.2, 1], [12.35, -62, 23, 10.6, 0, 0.85, -2.75, 1], [14.3, -56, 23, 9.8, 0, 0.88, -2.3, 1],
  [15.8, -34, 14, 5.6, 0, 1.42, 0, 1], [17.4, -24, 11, 4.8, 0, 1.40, 0, 1], [18.9, -28, 19, 17.0, 0.3, 1.5, -0.7, 0.8], [20.4, -14, 8, 5.0, 0, 0.72, 0, 1], [22.4, -8, 6, 3.3, 0, 0.60, 0, 1], [25.0, -4, 2, 2.8, 0, 0.36, 0, 1],
  [26.6, 6, -9, 2.9, 0, 0.24, 0, 1], [28.4, 9, -9, 2.9, 0, 0.24, 0, 1], [30.9, 16, 24, 3.7, 0, 0.08, -0.04, 1], [32.9, 9, 20, 3.4, 0, 0.07, -0.03, 1], [34.2, 5, 7, 3.1, 0, 0.14, 0, 1], [36.2, 3, 5, 2.75, 0, 0.08, 0, 1], [38.8, 7, 5, 2.6, 0, 0.045, 0, 1], [41.9, 11, 6, 2.55, 0, 0.02, 0, 1],
  [43.55, -36, 24, 4.0, 0, 1.08, -0.15, 1], [44.3, -44, 27, 2.9, 0, 1.09, -0.12, 1], [45.8, -48, 27, 2.75, 0, 1.09, -0.10, 1], [47.5, -8, 7, 4.2, 0, 0.55, 0, 1], [48.7, -4, 5, 3.6, 0, 0.42, 0, 1], [50.2, 6, 6, 2.9, 0, 0.12, 0, 1], [51.25, 9, 8, 2.8, 0, 0.04, 0, 1],
  [52.8, 20, 40, 5.8, 0, 0, -0.1, 1], [54.8, 6, 44, 5.2, 0, 0, -0.1, 1], [55.9, 3, 7, 4.2, 0, 0.18, 0, 1], [57.2, -5, 7, 4.0, 0, 0.05, 0, 1], [58.7, -7, 11, 4.1, 0, 0.14, 0, 1], [59.7, -10, 13, 4.0, 0, 0.24, 0, 1],
  [61.3, -33, 25, 21.0, 0.05, 0.55, -1.9, 0.9], [TL.duration, -28, 24, 20.0, 0.05, 0.55, -1.8, 0.9]]);
const zback = track([[23.2, -6.2], [25.6, -0.36], [28.9, -0.36], [30.4, -0.8], [42.6, -0.8], [43.5, -6.2], [48.3, -6.2], [49.9, -0.8], [51.3, -0.8], [51.9, -6.2], [55.7, -6.2], [56.4, -0.8], [57.4, -0.8], [57.9, -6.2]]);
const zcut = track([[0, 3.6], [20.0, 3.6], [20.9, 0.0125], [51.4, 0.0125], [52.2, 3.6], [55.05, 3.6], [55.6, 0.0125], [59.88, 0.0125], [60.5, 3.6]]);
const away = {            // where the parts are while the stapler is apart: height offset
  handle: track([[6.5, 0], [7.35, 1.9], [8.05, 1.9], [8.95, 8], [14.6, 6], [15.75, 0]]), mag: track([[6.5, 0], [7.35, 0.55], [8.05, 0.55], [9.0, 0]]), base: track([[6.5, 0], [7.35, -0.55], [8.05, -0.55], [8.95, -7], [27.3, -7], [28.6, -2.0], [29.7, 0]]) };
const paperAt = track([   // x, y, z, tilt (degrees)
  [1.12, 0, 0, 0, 0], [2.1, 0, 1.55, 2.2, 30], [2.72, 0, 1.58, 2.2, 32], [4.12, 0, 1.75, 2.2, -122], [5.95, 0, 1.75, 2.2, -128], [6.6, 6.5, 2.2, 1.0, -100], [7.0, 6.5, 0, 0, 0], [17.5, 6.5, 0, 0, 0], [18.6, 0, 0, 0, 0], [42.7, 0, 0, 0, 0], [43.1, 0.35, 0.10, 0, 0], [44.0, 6.5, 0.2, 0, 0], [46.2, 6.5, 0, 0, 0], [47.1, 0, 0, 0, 0], [51.35, 0, 0, 0, 0], [51.65, 0.25, 0.12, 0, 0], [52.6, 6.5, 0.3, 0, 0], [54.7, 6.5, 0, 0, 0], [55.4, 0, 0, 0, 0], [59.85, 0, 0, 0, 0], [60.5, 6.5, 0.3, 0, 0]]);
const plateTurn = track([[53.25, 0, 0], [53.65, 0, 0.17], [54.65, 1, 0.17], [54.98, 1, 0]]);
const push = track([[12.1, 0], [12.75, -0.62], [13.0, -0.62], [13.95, 0]]);                                  // the row is held back, then the spring pushes it to the front

// ---------- labels ----------
const updateCaptions = buildCaptions(document.getElementById('captions'), TL.words), labels = new Labels(document.getElementById('labels'), document.getElementById('lines'));
const L = (text, anchor, tIn, tOut, dx, dy) => labels.add({ text, anchor, tIn, tOut, dx, dy }), inMag = (x, y, z) => () => st.G.mag.localToWorld(v(x, y, z)), inRoot = (x, y, z) => () => st.root.localToWorld(v(x, y, z));
L('Spring', () => st.G.mag.localToWorld(v(0, 0.30, -3.6)), 12.3, 14.4, 190, -300);
L('Blade', () => st.blade.localToWorld(v(0.18, 0.16, 0.01)), 16.6, 18.1, 170, -250);
L('Folding plate', inRoot(0.36, -0.05, 0.01), 30.6, 32.0, -70, 210);
const fadeEl = document.getElementById('fade');

// ---------- the frame ----------
const tgt = new V3(), off = new V3(), rot = new V3(); let T = 0;
const win = (a, b, c, d, t) => smooth(a, b, t) * (1 - smooth(c, d, t));
function hinge(g, a, y) { g.rotation.x = -a; rot.copy(Q.piv).applyAxisAngle(new V3(1, 0, 0), -a); g.position.copy(Q.piv).sub(rot); g.position.y += y; }
function update(t) {
  T = Math.min(Math.max(0, t), TL.duration); const G = st.G;
  const [, yaw, pitch, dist, tx, ty, tz, ks] = cam(T), Y = yaw * rad, Pp = pitch * rad; tgt.set(tx, ty - 0.055 * dist * ks, tz);
  off.set(Math.sin(Y) * Math.cos(Pp), Math.sin(Pp), Math.cos(Y) * Math.cos(Pp)); camera.position.copy(tgt).addScaledVector(off, dist); camera.lookAt(tgt); camera.updateMatrixWorld();
  scene.environmentRotation.set(0, Y, 0);
  const far1 = Math.max(0.55, dist / 7), sc = key.shadow.camera, hs = 1.8 * far1; sc.left = sc.bottom = -hs; sc.right = sc.top = hs; sc.near = 0.5 * far1; sc.far = 12 * far1; sc.updateProjectionMatrix(); key.shadow.normalBias = 0.006 * far1;
  const rel = (l, x, y, z) => { x *= far1; y *= far1; z *= far1; l.target.position.copy(tgt); l.position.set(x * Math.cos(Y) + z * Math.sin(Y), y, -x * Math.sin(Y) + z * Math.cos(Y)).add(tgt); }; rel(key, -2.6, 4.4, 3.4); rel(rimL, -4, 2.2, -3.4); rel(rimR, 4, 2.0, -3.4);

  // ---- section plane
  const zc = zcut(T)[1], cutOn = zc < 3.5; plane.constant = cutOn ? zc : 100; st.uZ.value = cutOn ? zc : 100; st.setPaper(cutOn ? zc : 100);
  const zb = zback(T)[1]; back.constant = -zb; st.uB.value = zb < -6 ? -100 : zb;
  // ---- which staple is being pressed
  let f = null, fi = -1; FIRE.forEach((q, i) => { if (T >= q.t0) { f = q; fi = i; } });
  const busy = f && T < f.t1, g = gap(T), ml = lift(T), a = open(T) * Q.open, hy = away.handle(T)[1], my = away.mag(T)[1], by = away.base(T)[1];
  const rest = Q.rest + ml, crown = busy ? f.yc(T) : f ? lerp(f.yc(f.t1), rest, smooth(f.t1, f.feed - 0.06, T)) : rest, bb = crown + 0.012 + bladeUp(T);               // paper-level heights
  hinge(G.mag, a, g + ml + my); hinge(G.handle, a + (bb - ml - 0.064) / 4.9, g + ml + hy); st.blade.position.y = bb - ml; st.blade.visible = hy < 5; if (hy > 0.01) st.blade.position.y += hy - my;
  G.base.position.y = by; G.base.visible = by > -6.5; G.handle.visible = hy < 7.5;
  const nextIn = f && !busy ? smooth(f.feed, f.feed + 0.16, T) : 1; st.next.visible = !busy; st.feed.position.z = (busy ? 0 : -Q.pitch * (1 - nextIn)) + push(T)[1]; st.setSpring(st.pz - 0.24 + st.feed.position.z);
  // ---- paper and its staple
  const [, px, py, pz2, rx] = paperAt(T); G.paper.visible = px < 6.4; G.paper.position.set(px, py + (px === 0 && py === 0 ? g : g * (T > 40 ? 1 : 0)), pz2); G.paper.rotation.x = rx * rad;
  st.staple.visible = !!f && G.paper.visible && T < [6.7, 45, 53, 99][fi]; if (f) st.staple.userData.set(f.yc(T), T < 1.2 || fi > 0 ? (T < f.t1 ? -g : 0) : 0, f.side);
  // ---- plate
  const [, tr, tl] = plateTurn(T); st.turn.rotation.y = tr * Math.PI; G.plate.position.y = by + tl; G.plate.visible = G.base.visible; st.setCap(cutOn && G.plate.visible ? zc : 9, tr * Math.PI, by + tl);
  capD.visible = cutOn && zc < 0.6 && G.base.visible; capD.position.set(0, -0.202 + by, zc - 0.004);
  // ---- shells: solid, then clear
  st.setShell('handle', T < 10 ? 9 : T < 59.9 ? -9 : lerp(-5.8, 0.9, smooth(60.0, 61.5, T))); st.setShell('mag', T < 7.5 ? 9 : T < 59.9 ? lerp(0.7, -5.9, smooth(7.5, 8.9, T)) : lerp(-5.9, 0.9, smooth(60.0, 61.5, T))); st.setShell('base', 9);
  st.Us.mag.uO.value = 1 - 0.45 * win(9.2, 10, 14.6, 15.4, T) - 0.4 * win(23, 25, 42.6, 43.4, T); st.Us.handle.uO.value = 0.8 - 0.55 * win(20, 21, 59, 60, T);

  // ---- light on the part that matters
  st.springM.emissiveIntensity = 0.5 * win(11.9, 12.4, 14.0, 14.6, T); st.bladeEdge.material.opacity = 0.9 * win(15.9, 16.6, 18.0, 18.5, T) + 0.8 * win(20.2, 20.9, 24.6, 25.2, T); st.bladeM.emissiveIntensity = 0.30 + 0.30 * win(15.6, 16.4, 18.0, 18.6, T);
  st.hero.emissiveIntensity = 0.05 + 0.16 * win(15.0, 15.6, 16.2, 16.8, T) + 0.10 * win(20.8, 22.0, 41, 42, T) + 0.28 * win(20.9, 21.4, 22.4, 23.2, T) + 0.22 * win(43.9, 44.3, 45.6, 46.3, T); const pl = win(29.8, 30.6, 32, 33, T) + win(49.4, 49.9, 51.2, 51.8, T) + 0.7 * win(52.4, 53.2, 55, 55.6, T) + 0.8 * win(61.2, 61.8, 90, 91, T); st.gold.emissiveIntensity = 0.03 + 0.16 * pl; st.capM.emissiveIntensity = 0.14 + 0.16 * pl;
  st.inGlow.opacity = win(31.8, 32.5, 33.9, 34.6, T) + 0.75 * win(35.7, 36.4, 38.2, 39.2, T); st.outGlow.opacity = win(54.9, 55.3, 56.2, 57.0, T);

  // ---- hand: presses the top, near the front
  const A = [[-3, -2.9, 1.12, 1.75], [17.9, 18.65, 20.2, 21.0]]; let aw = 1; for (const [p, q, c, d] of A) aw = Math.min(aw, 1 - win(p, q, c, d, T)); hand.visible = aw < 0.999; hand.rotation.y = 0.2; hand.position.set(0.05 + 2.6 * aw, 1.215 + 0.14 * (1 - smooth(0.05, 0.34, T)) + 3.2 * aw, -0.75 - 1.6 * aw);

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
