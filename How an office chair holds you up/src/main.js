// How an office chair holds you up. Everything on screen is a pure function of time: window.seekTo(seconds).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { TL, S, track, one, seat, lever, valve, above } from './times.js';
import { V3, v, makeTextures, makeBackdrop, makeStudioEnv, makeGradePass, makeMaterials } from './studio.js';
import { buildCaptions, Labels, smooth } from './overlay.js';
import { buildChair, K } from './chair.js';
import { buildPerson, WR, HIP } from './person.js';
import { buildAir } from './air.js';

const W = 1080, H = 1920, FOV = 24, rad = Math.PI / 180, QS = new URLSearchParams(location.search), RENDER = QS.has('render'), RS = +(QS.get('rs') || 1);   // rs: render scale, for fast motion checks
const lerp = (a, b, t) => a + (b - a) * t;
let done; window.__ready = new Promise((r) => { done = r; });
await Promise.all([document.fonts.load('800 80px Montserrat'), document.fonts.load('600 30px Inter'), document.fonts.load('400 20px Inter')]); await document.fonts.ready;

// ---------- renderer ----------
const stageEl = document.getElementById('stage'), renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W * RS, H * RS); renderer.domElement.style.cssText += `;width:${W}px;height:${H}px`; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = RS >= 0.5; renderer.shadowMap.type = THREE.PCFSoftShadowMap; stageEl.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = makeBackdrop(); scene.backgroundIntensity = 1.6; scene.environment = makeStudioEnv(renderer, 0x86bcff, 3.6);
const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 90);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W * RS, H * RS, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera)); composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.34, 0.55, 1.0)); composer.addPass(new OutputPass()); composer.addPass(makeGradePass());
const key = new THREE.DirectionalLight(0xfff4ec, 1.8); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.008; key.shadow.radius = 7; Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 1, far: 12 });
const rimL = new THREE.DirectionalLight(0x5aa8ff, 1.3), rimR = new THREE.DirectionalLight(0x5aa8ff, 1.5); scene.add(key, key.target, rimL, rimL.target, rimR, rimR.target);

// ---------- models ----------
const M = makeMaterials(makeTextures()), ch = buildChair(M); scene.add(ch.root);
const man = await buildPerson(); scene.add(man.root);
const air = buildAir(man.body, scene);
const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 64).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5 })); floor.receiveShadow = true; scene.add(floor);
const pool = new THREE.Mesh(new THREE.CircleGeometry(9, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 q; void main(){ q=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 q; void main(){ float d=length(q)*2.; gl_FragColor=vec4(vec3(.07,.13,.22)*pow(max(0.,1.-d),1.8),1.); }' })); pool.position.y = -0.01; scene.add(pool);

// ---------- camera: yaw, pitch, distance, the point we look at, how much it rides with the seat, how far above the captions it sits ----------
const cam = track([
  [0, -42, 9, 33.0, 0.15, 4.55, 1.0, 0, 0.7], [1.2, -40, 9, 32.0, 0.1, 4.45, 1.0, 0, 0.7], [3.3, -35, 8, 30.0, -0.05, 4.2, 0.9, 0, 0.7], [4.7, -30, 5, 25.0, -0.15, 3.7, 0.5, 0, 0.8], [6.0, -25, 3, 14.0, 0, 3.2, 0, 0, 1],
  [7.9, -22, 5, 11.0, 0, 3.05, 0, 0, 1], [9.4, -20, 5, 9.4, 0, 3.0, 0, 0, 1], [11.0, -16, 6, 7.0, 0, 2.95, 0, 0, 1], [12.2, -18, 7, 6.4, 0, 2.85, 0, 0, 1], [13.6, -24, 12, 3.6, 0, 2.42, 0, 0, 1], [14.9, -24, 8, 6.6, 0, 2.75, 0, 0, 1], [17.3, -18, 6, 7.0, 0, 2.7, 0, 0, 1],
  [18.7, -22, 9, 9.0, 0, 1.9, 0, 0, 1], [20.4, -26, 10, 8.4, 0, 1.75, 0, 0, 1], [22.4, -22, 5, 12.5, 0, 3.3, 0, 0, 1], [25.2, -20, 5, 11.0, 0, 3.1, 0, 0, 1],
  [26.6, -36, 7, 28.0, 0.1, 4.5, 0.8, 0, 0.8], [27.6, -30, 6, 23.0, 0, 4.0, 0.5, 0, 0.9], [29.6, -20, 5, 6.6, 0, 3.1, 0, 0, 1], [31.2, -18, 5, 5.4, 0, 3.1, 0, 0, 1], [34.0, -22, 5, 5.2, 0, 3.05, 0, 0, 1], [36.2, -24, 5, 7.4, 0, 3.1, 0, 0, 1],
  [37.7, -24, 12, 3.6, 0, 4.02, 0, 1, 1], [39.2, -22, 10, 2.5, 0, 4.03, 0, 1, 1], [40.9, -20, 7, 2.3, 0, 4.05, 0, 1, 1], [42.3, -22, 6, 3.3, 0, 4.24, 0, 1, 1], [43.9, -20, 6, 2.9, 0, 4.14, 0, 1, 1], [45.2, -20, 6, 3.4, 0, 3.7, 0, 0.8, 1], [46.4, -18, 5, 7.0, 0, 2.85, 0, 0.3, 1], [48.2, -20, 5, 7.4, 0, 2.7, 0, 0.2, 1],
  [49.4, -20, 7, 2.9, 0, 4.14, 0, 1, 1], [50.4, -20, 7, 2.6, 0, 4.0, 0, 1, 1], [51.6, -22, 6, 5.8, 0, 2.75, 0, 0.3, 1], [53.0, -23, 6, 6.2, 0, 2.7, 0, 0.3, 1],
  [54.5, -42, 7, 25.0, -0.6, 4.6, 0.3, 0, 0.8], [55.5, -44, 7, 19.0, -1.0, 4.2, 0.2, 0, 0.85], [57.3, -22, 6, 7.4, 0, 2.55, 0, 0, 1], [60.6, -20, 6, 7.0, 0, 2.5, 0, 0, 1], [62.1, -20, 6, 6.4, 0, 2.8, 0, 0, 1],
  [63.6, -25, 6, 12.0, 0, 3.4, 0, 0, 1], [64.6, -24, 6, 11.0, 0, 3.2, 0, 0, 1], [66.2, -20, 7, 5.2, 0, 1.85, 0, 0, 1], [67.6, -20, 6, 5.2, 0, 2.1, 0, 0, 1], [69.0, -20, 6, 6.8, 0, 2.9, 0, 0, 1], [71.0, -22, 6, 7.4, 0, 3.0, 0, 0, 1], [72.7, -20, 6, 5.4, 0, 3.05, 0, 0, 1],
  [74.3, -30, 6, 20.0, 0, 8.2, 0.3, 0, 0.7], [75.7, -33, 6, 20.5, 0, 8.2, 0.3, 0, 0.7], [77.64, -40, 9, 32.0, 0.1, 4.45, 1.0, 0, 0.7], [TL.duration, -36, 9, 30.5, 0.0, 4.2, 1.0, 0, 0.7]]);
const peel = one([6.7, 0], [8.2, 90], [76.04, 90], [77.14, 0]), wipeY = one([5.5, -2], [6.6, 12.5], [73.0, 12.5], [74.1, -2]);
// the glass person: comes down on "sit", lifts away on "stand up"
const ghost = one([25.5, 0], [26.1, 1], [28.4, 1], [29.4, 0]), up1 = one([25.5, 1.5], [26.9, 0.25], [27.25, 0]), ghost2 = one([53.2, 0], [53.7, 1], [54.55, 1], [55.05, 0]), up2 = one([53.95, 0], [55.1, 2.2]);
const GLASS = QS.get('body') !== 'clothed', glassy = one([5.3, 1], [6.4, 0], [72.9, 0], [74.0, 1]);   // see-through body in the opening and ending (?body=clothed shows the clothed one)
const soloIn = one([54.75, 1], [55.4, 0], [69.5, 0], [70.1, 1]);

// ---------- labels ----------
const updateCaptions = buildCaptions(document.getElementById('captions'), TL.words), labels = new Labels(document.getElementById('labels'), document.getElementById('lines'));
const L = (text, anchor, tIn, tOut, dx, dy) => labels.add({ text, anchor, tIn, tOut, dx, dy }), cw = Math.cos(K.wc), sw = Math.sin(K.wc), side = (r, y, up) => () => v(r * cw, y + (up ? seat(T) : 0), -r * sw);
L('Metal tube', side(0.195, 3.45, 1), 9.3, 10.9, 190, -190); L('Plug', side(0.13, 2.3), 13.3, 15.1, 190, -230);
L('Valve', side(0.06, 3.925, 1), 38.7, 40.9, 170, 250);
L('Nitrogen', side(0.13, 3.35, 1), 71.9, 73.2, 190, -170); L('Air: 78% nitrogen', () => v(0.95, HIP.y + 3.5 + seat(T), -0.65), 74.3, 76.2, 130, -230);
const fadeEl = document.getElementById('fade');

// ---------- the frame ----------
const FREE = QS.has('cam') ? QS.get('cam').split(',').map(Number) : null, tgt = new V3(), off = new V3(); let T = 0;
const win = (a, b, c, d, t) => smooth(a, b, t) * (1 - smooth(c, d, t));
function update(t) {
  T = Math.min(Math.max(0, t), TL.duration); const h = seat(T), lv = lever(T);
  const [, yaw, pitch, dist, tx, ty, tz, ride, ks] = cam(T), Y = yaw * rad, Pp = pitch * rad; tgt.set(tx, ty + ride * h - 0.055 * dist * ks, tz);
  off.set(Math.sin(Y) * Math.cos(Pp), Math.sin(Pp), Math.cos(Y) * Math.cos(Pp)); camera.position.copy(tgt).addScaledVector(off, dist); if (FREE) { camera.position.set(FREE[0], FREE[1], FREE[2]); tgt.set(FREE[3], FREE[4], FREE[5]); } camera.lookAt(tgt); camera.updateMatrixWorld();
  scene.environmentRotation.set(0, Y, 0);
  const far1 = Math.max(0.5, dist / 6), sc = key.shadow.camera, hs = 1.7 * far1; sc.left = sc.bottom = -hs; sc.right = sc.top = hs; sc.near = 0.3 * far1; sc.far = 14 * far1; sc.updateProjectionMatrix(); key.shadow.normalBias = 0.006 * far1;
  const rel = (l, x, y, z) => { x *= far1; y *= far1; z *= far1; l.target.position.copy(tgt); l.position.set(x * Math.cos(Y) + z * Math.sin(Y), y, -x * Math.sin(Y) + z * Math.cos(Y)).add(tgt); }; rel(key, -2.6, 4.4, 3.4); rel(rimL, -4, 2.2, -3.4); rel(rimR, 4, 2.0, -3.4);

  ch.up.position.y = h; ch.setLever(lv, valve(T)); const w = peel(T); ch.setOpen(w * rad, (w > 1 ? win(6.0, 8.6, 25.4, 26.3, T) + win(28.0, 29.2, 53.4, 54.2, T) + win(55.9, 56.8, 72.8, 73.6, T) : 0) * 90 * rad, (win(36.7, 37.6, 45.0, 46.2, T) + win(48.6, 49.2, 50.7, 51.5, T)) * 90 * rad);
  // ---- person: solid at the start and the end, glass when needed in between
  const g = ghost(T) + ghost2(T), solid = T < 6.7 || T > 72.9, lift = T < 40 ? (g > 0 ? up1(T) : 0) : up2(T) * (T < 57 ? 1 : 0); if (GLASS && solid) man.show(false, 0.9 * glassy(T), true); else man.show(solid, g * 0.9); man.root.visible = true; man.uY.value = wipeY(T); if (solid || g > 0.002) man.pose(h + lift, lift * 0.35);
  man.grip.position.set(WR.x, WR.y + 0.31 * lv, WR.z); const so = soloIn(T); man.solo.visible = T > 54 && so < 0.999; man.solo.position.set(WR.x - 0.6 * so, WR.y + h + 0.31 * lv + 5 * so, WR.z);
  // ---- gas: blue at rest, orange when squeezed
  const load = smooth(27.3, 28.9, T) * (1 - smooth(62.8, 66.5, T)), push = win(34.2, 34.9, 36.0, 36.8, T), run = win(43.6, 45.5, 48.8, 50.2, T), ha = Math.min(1, load * (0.72 + 0.28 * push - 0.08 * run)), hb = 0;
  const gasOn = smooth(7.0, 8.0, T) * (1 - smooth(76.3, 77.1, T)), gasUp = 1 + 0.5 * win(10.8, 11.3, 12.2, 13.0, T) + 0.35 * push + 0.6 * win(71.9, 72.5, 73.0, 74.0, T) - 0.35 * win(18.2, 18.9, 25.0, 25.9, T); ch.pts.visible = ch.volA.visible = ch.volB.visible = ch.glass.visible = gasOn > 0.002; if (gasOn > 0.002) ch.setGas(T, h, ha, hb, gasOn * gasUp, H * RS / 2 / Math.tan(FOV * rad / 2)); ch.glass.material.uniforms.uO.value = gasOn;
  ch.red.emissiveIntensity = 0.10 + 0.45 * win(13.1, 13.6, 14.6, 15.2, T) + 0.35 * win(18.0, 18.6, 20.4, 21.2, T); ch.brass.emissiveIntensity = 0.10 + 0.25 * win(38.6, 39.1, 43.6, 44.6, T); ch.cutSteel.emissiveIntensity = 0.16 + 0.22 * win(21.3, 21.8, 25.0, 25.8, T) + 0.22 * win(66.0, 66.5, 67.7, 68.4, T);
  // ---- arrows beside the tube
  const dn = win(28.5, 29.0, 30.6, 31.3, T), ua = win(34.4, 34.9, 36.1, 36.7, T); ch.down.userData.m.opacity = dn * 0.95; ch.down.visible = dn > 0.002; ch.down.position.y = 3.55 + h - 0.12 * (0.5 - 0.5 * Math.cos(T * 6)); ch.upA.userData.m.opacity = ua * 0.95; ch.upA.visible = ua > 0.002; ch.upA.rotation.x = 0; ch.upA.scale.y = -1; ch.upA.position.y = 3.05 + 0.12 * (0.5 - 0.5 * Math.cos(T * 6));

  // ---- why it comes back up: the gas pushes up all along, your weight pushes harder, then it is gone
  if (T > 50) { const duel = smooth(58.7, 59.5, T) * (1 - smooth(60.9, 61.6, T)), wt = win(58.7, 59.2, 60.7, 61.3, T), low = smooth(65.2, 66.2, T), u = win(56.7, 57.3, 64.7, 65.2, T) + win(65.9, 66.4, 67.7, 68.3, T), sU = low > 0.5 ? 0.8 : 1 - 0.12 * duel + 0.35 * win(61.2, 62.2, 64.7, 65.4, T), sD = 1.35, bob = 0.035 * (0.5 - 0.5 * Math.cos(T * 6)), tip = 2.62 - 0.30 * duel + 0.10 * smooth(61.2, 62.2, T);
    for (const q of ch.upA.children) q.scale.setScalar(sU); for (const q of ch.down.children) q.scale.setScalar(sD);
    ch.upA.userData.m.opacity = u * 0.95; ch.upA.visible = u > 0.002; ch.upA.scale.y = -1; ch.upA.position.y = low > 0.5 ? K.floor + h - 0.02 + bob : tip - 0.17 * sU + (h + 0.95) * smooth(62.8, 62.95, T) + bob;
    ch.down.userData.m.opacity = wt * 0.95; ch.down.visible = wt > 0.002; ch.down.position.y = tip + 0.06 + 0.17 * sD + 0.25 * (1 - smooth(58.7, 59.5, T)) + 0.6 * smooth(60.6, 61.4, T) - bob * (1 - 0) + 0.035; } else { for (const q of [...ch.upA.children, ...ch.down.children]) q.scale.setScalar(1); }
  // ---- the same gas is in the room and in the lungs
  { const lungs = smooth(73.4, 73.7, T) * (1 - smooth(76.3, 77.2, T)); air.set(T, 73.5, lungs, smooth(73.0, 74.2, T) * (1 - smooth(76.3, 77.3, T)), H * RS / 2 / Math.tan(FOV * rad / 2)); }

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
