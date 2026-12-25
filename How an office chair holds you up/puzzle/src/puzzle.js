// The office chair puzzle: put the parts back into the column, then sit down and pull the lever.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { V3, v, makeBackdrop, makeStudioEnv } from '../../src/studio.js';
import { buildChair, DETAIL, K } from '../../src/chair.js';
import { WR } from '../../src/person.js';
import { buildPersonLite } from './person-lite.js';
import { sound } from './sound.js';

const $ = (id) => document.getElementById(id), rad = Math.PI / 180, FOV = 24, TAN = Math.tan(FOV * rad / 2), lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, stage = $('stage'), touch = matchMedia('(pointer: coarse)').matches;

// ---------- words ----------
const SAY = {
  start: ['Put the chair back together', 'Drag a part into the column. Which one goes in first?'],
  plug: ['The plug is in', 'It stands on the legs and never moves. What slides over it?'],
  tube: ['The tube dropped to the bottom', 'Nothing is holding it up yet. The gas could, but first the tube needs a way to shut.'],
  valve: ['The little door shuts the top', 'Now give it something to trap.'],
  gas: ['The gas pushed the tube up', 'All by itself. That push is what will hold you. Now drop the seat on top.'],
  seat: ['Your chair is ready', 'Go on, sit down.'],
};
const NO = {
  tubeFirst: ['Not yet', 'The plug goes in first. The tube slides over it.'], valveFirst: ['Not yet', 'The little door sits at the top of the tube, so it needs the tube first.'], gasFirst: ['Not yet', 'Loose gas just floats off. It needs a tube to live in.'],
  escape: ['It all escaped!', 'The top of the tube is open. Something has to shut it first.'],
};
const PLAY = {
  held: ['You’re sitting on trapped gas', 'You squeeze it, and it pushes back. Now hold the lever.'], sink: ['The door is open', 'The gas slips around to the space below the plug, so you sink.'], stop: ['The door is shut', 'The gas is trapped again, so you stop right there. Now stand up.'],
  low: ['That’s as low as it goes', 'Let go of the lever, then stand up.'], up: ['Nobody on the seat', 'Hold the lever again and watch the gas.'], rise: ['The gas wins', 'No weight on the seat now, so the gas pushes it back up.'], done: ['You built it, and it holds', 'No metal is holding that seat up. Just trapped gas.'], high: ['All the way up', 'Sit down and try it again.'],
};
const CLIP = { plug: 'Where the plug goes', tube: 'What the tube does', valve: 'The little door', gas: 'What’s in the tube', seat: 'What the tube does', sit: 'Why the gas holds you', sink: 'Why you sink', rise: 'Why it comes back up', full: 'How an office chair holds you up' };
const say = ([a, b]) => { if ($('head').textContent !== a) $('head').textContent = a; if ($('text').textContent !== b) $('text').textContent = b; };

// ---------- picture ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: false, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.ACESFilmicToneMapping; stage.prepend(renderer.domElement); const canvas = renderer.domElement;
const scene = new THREE.Scene(); scene.background = makeBackdrop(); scene.backgroundIntensity = 1.3; scene.environment = makeStudioEnv(renderer, 0x86bcff, 3.6);
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 90), key = new THREE.DirectionalLight(0xfff4ec, 1.5), rim = new THREE.DirectionalLight(0x5aa8ff, 1.5); scene.add(key, key.target, rim, rim.target);

// ---------- made light for phones: coarser shapes, simple materials, and few, merged pieces ----------
DETAIL.k = 0.4; DETAIL.dots = 800;
const S = (o) => new THREE.MeshStandardMaterial(o), ch = buildChair({ chrome: S({ color: 0xdde2e7, metalness: 1, roughness: 0.14 }), graphite: S({ color: 0x3b434d, metalness: 0.4, roughness: 0.48 }) }), man = buildPersonLite(), G = ch.gas; ch.setOpen(90 * rad, 90 * rad, 0); ch.down.removeFromParent(); ch.upA.removeFromParent(); ch.root.updateMatrixWorld(true);
const mats = new Map(), ids = new Map(), idOf = (o) => { if (!o) return 0; if (!ids.has(o)) ids.set(o, ids.size + 1); return ids.get(o); };
const simple = (m) => {
  const U = m.userData.U === ch.uS ? null : m.userData.U, glow = m === ch.brass, q = [m.color.getHex(), m.roughness, m.metalness, m.emissive.getHex(), m.emissiveIntensity, idOf(m.map), idOf(U), idOf(m.bumpMap), glow, U || m.map ? 2 : 0].join(); if (mats.has(q)) return mats.get(q);
  const n = S({ color: m.color, roughness: m.roughness, metalness: m.metalness, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, map: m.map, emissiveMap: m.emissiveMap, side: U || m.map ? THREE.DoubleSide : THREE.FrontSide });
  if (m.bumpMap) { n.map = m.bumpMap; n.color.multiplyScalar(1.5); } if (U) { n.onBeforeCompile = m.onBeforeCompile; n.customProgramCacheKey = m.customProgramCacheKey; } if (glow) ch.brass = n; mats.set(q, n); return n;
};
function merge(group, stop = []) {
  const by = new Map(), gone = [], inv = group.matrixWorld.clone().invert(); (function walk(o) { for (const c of o.children) { if (stop.includes(c)) continue; if (c.isMesh && c.material.isMeshStandardMaterial) { const m = simple(c.material); by.set(m, [...(by.get(m) || []), c]); gone.push(c); } walk(c); } })(group);
  for (const c of gone) c.removeFromParent(); for (const [m, list] of by) { const geos = list.map((c) => { const g = c.geometry.index ? c.geometry.clone() : c.geometry.clone().setIndex([...Array(c.geometry.attributes.position.count).keys()]); for (const k in g.attributes) if (k !== 'position' && k !== 'normal' && !(k === 'uv' && m.map)) g.deleteAttribute(k); return g.applyMatrix4(inv.clone().multiply(c.matrixWorld)); }); group.add(new THREE.Mesh(mergeGeometries(geos), m)); }
}
for (const c of [ch.castors[2], ch.castors[3], ch.core, ch.tube, ch.door, ch.lev]) merge(c); merge(ch.base, [ch.core, ch.castors[2], ch.castors[3]]); merge(ch.seatAll, [ch.lev]);
scene.add(ch.root, man.root); man.show(0); man.solo.visible = false;
// these glow by adding light, so their colours are converted here (nothing is processed after drawing)
const seen = new Set(); scene.traverse((o) => { const m = o.material; if (m?.isShaderMaterial && !seen.has(m) && seen.add(m) && m.fragmentShader.includes('gl_FragColor=')) m.fragmentShader = m.fragmentShader.replace(/\}\s*$/, '\n#include <colorspace_fragment>\n}'); });
const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(255,255,255,${(1 - i / 8) ** 2})`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const shade = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false })); shade.position.y = 0.01; scene.add(shade);
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false })); halo.renderOrder = 7; scene.add(halo); const cold = new THREE.Color(0x0a4a9a), hot = new THREE.Color(0x9a3c08);

// sharpness follows the speed of the device: tune() finds it behind the loading screen, pace() only lowers it later if needed
const SHARP = [1.5, 1.2, 0.95, 0.75, 0.6], LAST = SHARP.length - 1, SMOOTH = 0.0195; let W = 1, H = 1, tier = 0, times = [], settled = window.__tier !== undefined;
const fit = () => { W = Math.max(1, stage.clientWidth); H = Math.max(1, stage.clientHeight); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Math.sqrt(1.8e6 / (W * H)), 1.5) * SHARP[tier] / 1.5); renderer.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); };
new ResizeObserver(fit).observe(stage); fit();
const median = (q) => q.sort((a, b) => a - b)[q.length >> 1];
function pace(dt) { if (settled || document.hidden || dt > 0.25) return; times.push(dt); if (times.length < 24) return; const m = median(times); times = []; if (m > SMOOTH + 0.002 && tier < LAST) { tier++; fit(); } }
const frame = () => new Promise((ok) => requestAnimationFrame(ok));
// plays the heaviest picture of the game unseen, from the least sharp up, and keeps the sharpest one that is still smooth
async function tune() {
  if (settled) return; const t0 = performance.now(), seat = parts.seat.g; Object.assign(view, SHOT.near); place(0); man.show(1); man.solo.visible = seat.visible = true; seat.position.set(0, 0, 0); ch.up.position.y = 0;
  const time = async (k) => { tier = k; fit(); let a = await frame(), n = 0, q = []; const from = a; while (q.length < 10 && (a - from < 380 || q.length < 3)) { gas(0.016); draw(); const b = await frame(), d = (b - a) / 1000; a = b; if (n++ > 1 && d < 0.5) q.push(d); if (n > 14) break; } return q.length ? median(q) : 1; };
  let best = LAST; const low = await time(LAST); if (low <= SMOOTH) { while (best > 0 && performance.now() - t0 < 2200 && await time(best - 1) <= SMOOTH) best--; } else if (await time(1) < low * 1.08) { best = 1; settled = true; }   // equally slow when sharp: the device holds its screen back (battery saver), so keep it sharp
  tier = best; fit(); man.show(0); man.solo.visible = false; Object.assign(view, SHOT.build);
}

// ---------- the parts ----------
const parts = {
  plug: { g: ch.core, c: v(0, 1.6, 0), half: 0.85, name: 'Plug' }, tube: { g: ch.tube, c: v(0, 3.09, 0), half: 1.3, name: 'Tube' }, valve: { g: ch.door, c: v(0, 4.18, 0), half: 0.35, big: 1.7, name: 'Little door' },
  gas: { g: new THREE.Group(), c: v(0, 0, 0), half: 0.42, name: 'Gas' }, seat: { g: ch.seatAll, c: v(0, 6.4, 0), half: 2.6, wide: 2.4, name: 'Seat' },
};
const ORDER = ['plug', 'tube', 'valve', 'gas', 'seat'], inUp = { tube: 1, valve: 1, seat: 1 }, placed = new Set();
let waits = []; const after = (d, f) => waits.push([d, f]);
let mode = 'build', h = -1, hTo = -1, T = 0, dragging = null, busy = false, lastNo = 0;
for (const k in parts) { const p = parts[k]; Object.assign(p, { id: k, off: v(0, 0, 0), s: 1, anim: null, ph: Math.random() * 6 }); const b = document.createElement('button'); b.type = 'button'; b.className = 'tag'; b.id = 'part-' + k; b.textContent = p.name; b.onclick = () => tryPart(p); $('tags').append(b); p.tag = b; }
// outline of where the held part belongs
const holoM = new THREE.ShaderMaterial({ uniforms: { uO: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vN,vV; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); vV=-m.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec3 vN,vV; uniform float uO; void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(vec3(.25,.65,1.)*(pow(f,1.6)*.8+.10)*uO,1.); }' });
for (const k of ['plug', 'tube', 'valve', 'seat']) { const g = parts[k].g.clone(true); g.traverse((m) => { if (m.isMesh) { m.material = holoM; m.renderOrder = 40; } }); g.visible = false; (inUp[k] ? ch.up : ch.base).add(g); parts[k].ghost = g; }

// ---------- camera ----------
const view = { h: 5.7, w: 3.3, y: 2.95, x: 0, yaw: -22, pitch: 6, top: 120, bot: 90 }, want = { ...view }, R = v(1, 0, 0), U = v(0, 1, 0), F = v(0, 0, 1), tgt = v(0, 3, 0); let turn = 0, turnTo = 0, full = 7;
const SHOT = { build: { h: 5.7, w: 3.3, y: 2.95, x: 0, yaw: -22, pitch: 6 }, seat: { h: 14.2, w: 7.6, y: 6.7, x: -0.1, yaw: -34, pitch: 6 }, play: { h: 11.2, w: 7.6, y: 5.3, x: -0.1, yaw: -40, pitch: 7 }, near: { h: 4.9, w: 3, y: 3.0, x: 0, yaw: -24, pitch: 6 } }, shot = (k) => Object.assign(want, SHOT[k]), head = document.querySelector('header'), bar = $('bar');
const room = () => { want.top = Math.min(H * 0.3, head.offsetHeight - 22); want.bot = Math.min(H * 0.4, bar.offsetHeight - (mode === 'build' ? -14 : 20)); }; new ResizeObserver(room).observe(bar); new ResizeObserver(room).observe(head);
function place(dt) {
  const k = 1 - Math.exp(-dt * 3.2); for (const q in want) view[q] = lerp(view[q], want[q], k); if (!spin) turnTo *= Math.exp(-dt * 0.8); turn = lerp(turn, turnTo, 1 - Math.exp(-dt * 12));
  const a = (view.yaw + turn) * rad, p = view.pitch * rad, free = Math.max(120, H - view.top - view.bot); full = Math.max(view.h * H / free, view.w * H / W); const dist = full / 2 / TAN; camera.setViewOffset(W, H, 0, H / 2 - view.top - free / 2, W, H); tgt.set(view.x * Math.cos(a), view.y, -view.x * Math.sin(a)); F.set(Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)); camera.position.copy(tgt).addScaledVector(F, dist); camera.lookAt(tgt); camera.updateMatrixWorld(); R.setFromMatrixColumn(camera.matrixWorld, 0); U.setFromMatrixColumn(camera.matrixWorld, 1);
  scene.environmentRotation.set(0, a, 0); const rel = (l, x, y, z) => { l.target.position.copy(tgt); l.position.set(x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)).add(tgt); }; rel(key, -2.6, 4.4, 3.4); rel(rim, 4, 2.0, -3.4);
  // legs in front of the column open only while we look at the column up close
  const lw = clamp((9.5 - view.h) / 2) * 90; ch.setOpen(90 * rad, lw * rad, 0); for (const i of [2, 3]) { const c = ch.castors[i], q = 1 - ss(18, 34, lw); c.visible = q > 0.01; c.scale.setScalar(Math.max(0.01, q)); }
}
// where a loose part floats: x and y on the screen plane through the column, in chair units
const SPOT = { plug: [-1.05, 2.35], tube: [1.05, 3.05], valve: [-1.05, 4.35], gas: [1.05, 0.72], seat: [0.35, 10.2] };
const loose = (p, o = new V3(), calm = still) => { const [x, y] = SPOT[p.id], bob = calm ? 0 : 0.05 * Math.sin(T * 1.3 + p.ph), w = p.id === 'seat' ? 1 : clamp((full * camera.aspect / 2 - 0.58) / 1.05, 0.8, 1.5); return o.set(x * w * Math.cos(view.yaw * rad), y + bob, -x * w * Math.sin(view.yaw * rad)).addScaledVector(F, p.id === 'gas' ? 0.6 : 0); };
const homeOf = (p, o = new V3()) => (p.id === 'gas' ? o.set(0, 2.9, 0) : o.copy(p.c).setY(p.c.y + (inUp[p.id] ? h : 0))), mid = (p, o = new V3()) => (p.id === 'gas' ? o.copy(p.off) : o.copy(p.off).add(p.c).setY(p.off.y + p.c.y + (inUp[p.id] ? h : 0)));
const putMid = (p, w) => { if (p.id === 'gas') p.off.copy(w); else p.off.copy(w).sub(p.c).setY(w.y - p.c.y - (inUp[p.id] ? h : 0)); };
const fly = (p, pts, then) => { p.anim = { pts: [mid(p), ...pts.map((q) => q[0])], d: pts.map((q) => q[1]), i: 0, t: 0, then }; };

// ---------- putting a part in ----------
function no(p, words, spot) { busy = true; lastNo = T; say(words); fly(p, [[spot, 0.45], [spot.clone().addScaledVector(R, 0.07), 0.07], [spot.clone().addScaledVector(R, -0.07), 0.09], [spot, 0.07], [loose(p), 0.6]], () => { busy = false; }); after(0.45, () => sound.no()); }
function tryPart(p) {
  if (busy || placed.has(p.id) || p.anim || (p.id === 'seat') !== (mode === 'seat')) return; sound.wake(); const above = v(0, homeOf(p).y + 2.3, 0), near = above.clone().setY(4.9);
  if (p.id === 'tube' && !placed.has('plug')) return no(p, NO.tubeFirst, v(0, 4.2, 0)); if (p.id === 'valve' && !placed.has('tube')) return no(p, NO.valveFirst, near.setY(4.2)); if (p.id === 'gas' && !placed.has('tube')) return no(p, NO.gasFirst, near.setY(3.9));
  if (p.id === 'gas') return pour(p); busy = true; const home = homeOf(p), end = () => { placed.add(p.id); p.off.set(0, 0, 0); p.s = 1; busy = false; sound.thunk(p.id === 'valve' ? 0.6 : 1); landed(p); };
  if (p.id === 'valve') fly(p, [[home.clone().addScaledVector(F, 1.0), 0.5], [home, 0.4]], end); else if (p.id === 'seat') fly(p, [[home.clone().setY(home.y + 1.2), 0.5], [home, 0.32]], end); else fly(p, [[above, 0.55], [home, 0.65]], end);
}
function landed(p) { p.tag.hidden = true; say(SAY[p.id]); save(); if (p.id === 'seat') { bounce = -0.9; after(0.7, startPlay); } ui(); }

// ---------- gas ----------
const N = G.N, dots = G.D.map((d, i) => ({ d, top: true, t0: null, dir: 1, L: 0.9, bx: 0, by: 0, bz: 0, w: Math.random(), i })); { for (const q of dots) { const a = Math.random() * 6.283, c = Math.random() * 2 - 1, r = Math.cbrt(Math.random()) * 0.36, s = Math.sqrt(1 - c * c); q.bx = r * s * Math.cos(a); q.by = r * c; q.bz = r * s * Math.sin(a); } }
const shareAt = (hh) => clamp((1.58 + hh) / 1.86, 0, 1); let gasState = 'blob', gasT = 0, open = 0, heat = 0, fill = 0; const a3 = [0, 0, 0], b3 = [0, 0, 0], way = new Float32Array(27);
function laneAt(d, z, o) { const s = Math.sin(d.lane), k = Math.cos(d.lane), y = K.ceil + h, b = K.floor + h, w = 0.4 * (d.lr - 0.172), P = (i, r, yy) => { way[i * 3] = r * s; way[i * 3 + 1] = yy; way[i * 3 + 2] = r * k; }; P(0, 0.088, y - 0.03); P(1, 0.058, y + 0.004); P(2, 0.046, y + 0.05); P(3, 0.062, y + 0.09 + w); P(4, 0.150, y + 0.09 + w); P(5, d.lr, y + 0.075); P(6, d.lr, b + 0.06); P(7, 0.150, b + 0.032); P(8, 0.10, b + 0.04); const c = G.cum; let j = 0; while (j < 7 && z > c[j + 1]) j++; const t = clamp((z - c[j]) / (c[j + 1] - c[j])); for (let n = 0; n < 3; n++) o[n] = lerp(way[j * 3 + n], way[j * 3 + 3 + n], t); }
function settle() { const n = Math.round(shareAt(h) * N); dots.forEach((q, i) => { q.top = G.D[i].s < n / N; q.t0 = null; }); }
function pour(p) { busy = true; const leak = !placed.has('valve'), hov = v(0, 4.0 + 0.62, 0); fly(p, [[hov, 0.6]], () => { settle(); gasState = leak ? 'leak' : 'fill'; gasT = 0; sound.hiss(leak ? 2.4 : 1.4, leak ? 0.4 : 0.28); if (leak) after(1.2, () => say(NO.escape)); }); }
function flow(dt) { if (open < 0.4) return; let top = 0; for (const q of dots) if (q.t0 === null ? q.top : q.dir < 0) top++; let need = Math.round(shareAt(h) * N) - top; const dir = need < 0 ? 1 : -1; need = Math.min(Math.ceil(dt * 1.6 * N), Math.abs(need)); for (let k = 0, i = Math.random() * N | 0; k < N && need > 0; k++, i = (i + 7) % N) { const q = dots[i]; if (q.t0 === null && q.top === dir > 0) { q.t0 = T + 0.3 + Math.random() * 0.12; q.dir = dir; need--; } } }
function gas(dt) {
  gasT += dt; const pp = G.pp, pc = G.pc, bc = parts.gas.off, ha = heat; G.U.uH.value.set(ha, 0); G.U.uO.value = 1; G.U.uPx.value = renderer.domElement.height / 2 / TAN * (full > 12 ? 1.9 : 1.6);
  const run = gasState === 'fill' || gasState === 'leak'; fill = gasState === 'in' ? 1 : gasState === 'fill' ? ss(0.3, 1.5, gasT) : gasState === 'leak' ? ss(0.3, 0.9, gasT) * (1 - ss(1.0, 1.7, gasT)) : 0; ch.volA.visible = ch.volB.visible = fill > 0.003; ch.volA.material.uniforms.uK.value = ch.volB.material.uniforms.uK.value = fill; ch.glass.visible = placed.has('tube'); ch.glass.material.uniforms.uO.value = 0.9; G.span(h); if (gasState === 'in') flow(dt);
  const mouth = K.ceil + h + 0.62; for (let i = 0; i < N; i++) { const q = dots[i], d = q.d; let x, y, z, hot = 0;
    const tw = T * (0.25 + 0.2 * q.w), cs = Math.cos(tw), sn = Math.sin(tw), wob = 1 + 0.10 * Math.sin(T * 1.7 + q.w * 9), Bx = bc.x + (q.bx * cs - q.bz * sn) * wob, By = bc.y + q.by * wob, Bz = bc.z + (q.bx * sn + q.bz * cs) * wob;
    if (gasState === 'blob') { x = Bx; y = By; z = Bz; }
    else if (run) { G.home(d, T, q.top, h, a3); const u = clamp((gasT - q.w * 0.8) / 0.7), e = Math.min(1, u * 2), f = Math.max(0, u * 2 - 1); x = lerp(lerp(Bx, 0.03 * q.bx, e), a3[0], f); y = lerp(lerp(By, mouth - 0.3, e), a3[1], f); z = lerp(lerp(Bz, 0.03 * q.bz, e), a3[2], f);
      if (gasState === 'leak') { const o = clamp((gasT - 1.0 - q.w * 0.8) / 1.0), o1 = Math.min(1, o * 2.5), o2 = Math.max(0, (o - 0.4) / 0.6), bk = ss(2.7, 3.5, gasT); if (o > 0) { const lx = q.bx * 5.5 * o2 * R.x, ly = 3.4 * o2 * (0.5 + 0.5 * q.w), lz = q.bx * 5.5 * o2 * R.z; x = lerp(x, 0, o1) + lx; y = lerp(y, mouth - 0.3, o1) + ly; z = lerp(z, 0, o1) + lz; } if (bk > 0) { const l = LP; x = lerp(x, l.x + Bx - bc.x, bk); y = lerp(y, l.y + By - bc.y, bk); z = lerp(z, l.z + Bz - bc.z, bk); } } }
    else if (q.t0 === null || T < q.t0 - 0.3) { G.home(d, T, q.top, h, a3); [x, y, z] = a3; hot = q.top ? ha : 0; }
    else { const e = (T - q.t0) / q.L, u = clamp(e); laneAt(d, q.dir > 0 ? u : 1 - u, a3); x = a3[0]; y = a3[1]; z = a3[2];
      const pre = e < 0 ? ss(-0.33, 0, e) : 1, post = ss(1, 1.33, e); if (pre < 1) { G.home(d, T, q.dir > 0, h, b3); x = lerp(b3[0], x, pre); y = lerp(b3[1], y, pre); z = lerp(b3[2], z, pre); } if (post > 0) { G.home(d, T, q.dir < 0, h, b3); x = lerp(x, b3[0], post); y = lerp(y, b3[1], post); z = lerp(z, b3[2], post); } hot = ha * (q.dir > 0 ? 1 - u : u); if (e > 1.34) { q.top = q.dir < 0; q.t0 = null; } }
    pp[i * 3] = x; pp[i * 3 + 1] = y; pp[i * 3 + 2] = z; pc[i * 2] = hot; }
  halo.position.set(0, (K.plug + K.ceil + h) / 2, 0); halo.scale.set(1.5, 3.1 + h, 1); halo.material.color.lerpColors(cold, hot, Math.min(1, ha / 0.62)).multiplyScalar(0.55); halo.material.opacity = fill; halo.visible = fill > 0.01;
  G.pg.attributes.position.needsUpdate = G.pg.attributes.aC.needsUpdate = true;
  if (gasState === 'fill' && gasT > 1.6) { gasState = 'in'; placed.add('gas'); hTo = 0; busy = false; sound.whoosh(); landed(parts.gas); after(1.75, () => sound.thunk(0.8)); after(4.2, startSeat); }
  if (gasState === 'leak' && gasT > 3.55) { gasState = 'blob'; bc.copy(LP); busy = false; }
}
const LP = v(0, 0, 0);

// ---------- seat, then sitting and the lever ----------
let sit = false, man01 = 0, lev = 0, held = false, hand = 0, base = 0, vel = 0, sag = 0, sagV = 0, bounce = 0, zoomT = 0, was = ''; const goals = { sit: false, sink: false, rise: false };
function startSeat() { if (mode !== 'build') return; mode = 'seat'; shot('seat'); putMid(parts.seat, loose(parts.seat).setY(16)); fly(parts.seat, [[loose(parts.seat), 1.4]]); ui(); }
function startPlay() { mode = 'play'; base = 0; say(SAY.seat); ui(); }
const release = () => { if (!held) return; held = false; $('lever').classList.remove('on'); };
function play(dt) {
  man01 = clamp(man01 + (sit ? 1 : -1) * dt * 1.5); const seated = man01 > 0.92, load = seated ? 1 : 0, needHand = !sit && man01 < 0.3; hand = clamp(hand + (held && needHand || lev > 0.02 && needHand ? 1 : -1) * dt * 3.2);
  const can = held && (seated || needHand && hand > 0.95), l0 = lev; lev = clamp(lev + (can ? 5 : -7) * dt); if (l0 < 0.4 && lev >= 0.4) { sound.click(); sound.hissOn(); } if (l0 >= 0.4 && lev < 0.4) { sound.hissOff(); sound.thunk(0.9); } open = lev;
  const isOpen = lev >= 0.4, to = isOpen ? (load ? -0.40 : 0.40) : 0; vel = lerp(vel, to, 1 - Math.exp(-dt * (isOpen ? 5 : 22))); const b0 = base; base = clamp(base + vel * dt, -0.94, 0); const moving = Math.abs(base - b0) > 1e-5; sound.hissLevel(isOpen && moving ? 1 : 0);
  sagV += ((-0.055 * load - sag) * 190 - sagV * 11) * dt; sag += sagV * dt; h = clamp(base + sag, -1, 0.03); heat = lerp(heat, load * (isOpen ? 0.6 : 0.85), 1 - Math.exp(-dt * 4));
  if (isOpen && moving) zoomT = 1.3; else zoomT -= dt; if (zoomT > 0 || held && lev > 0.1) shot('near'); else shot('play');
  const go = isOpen ? (load ? (base <= -0.939 ? 'low' : 'sink') : (base >= -0.001 ? 'high' : 'rise')) : seated ? (goals.sink ? 'stop' : 'held') : needHand && goals.sit ? 'up' : '';
  if (go === 'sink' && base < -0.12) goals.sink = true; if (go === 'held') goals.sit = true; if (go === 'rise' && goals.sink) goals.rise = true;
  const all = goals.sit && goals.sink && goals.rise, word = all && !held && !seated ? 'done' : go; if (word && word !== was) { was = word; say(PLAY[word]); save(); ui(); if (word === 'done' && !finished) { finished = true; sound.win(); ui(); } }
  const e = ss(0, 1, man01); man.show(e * lerp(0.16, 1, ss(5.5, 10, view.h))); man.pose(h + (1 - e) * 2.2, (1 - e) * 0.7); man.grip.position.set(WR.x, WR.y + 0.31 * lev, WR.z); const so = 1 - ss(0, 1, hand); man.solo.visible = hand > 0.005; man.solo.position.set(WR.x - 0.6 * so, WR.y + h + 0.31 * lev + 5 * so, WR.z);
}
let finished = false;

// ---------- buttons ----------
const next = () => ORDER.find((k) => !placed.has(k));
function ui() {
  const p = mode === 'play'; $('bar').dataset.mode = p ? 'play' : 'build'; $('count').textContent = `${placed.size} of 5 in`; $('sit').textContent = sit ? 'Stand up' : 'Sit down'; $('done').hidden = !finished; $('goals').hidden = !p || finished; $('stuck').hidden = finished; const lead = sit ? !goals.sink : goals.sink; $('lever').classList.toggle('main', lead); $('sit').classList.toggle('main', !lead);
  for (const k in goals) $('goal-' + k).classList.toggle('ok', goals[k]); for (const k in parts) parts[k].tag.hidden = placed.has(k) || (k === 'seat') !== (mode === 'seat');
}
$('sit').onclick = () => { sound.wake(); if (held) release(); sit = !sit; ui(); };
const lb = $('lever'); lb.addEventListener('pointerdown', (e) => { e.preventDefault(); sound.wake(); held = true; lb.classList.add('on'); try { lb.setPointerCapture(e.pointerId); } catch {} }); for (const q of ['pointerup', 'pointercancel', 'lostpointercapture']) lb.addEventListener(q, release); lb.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) { sound.wake(); held = true; lb.classList.add('on'); } } }); lb.addEventListener('keyup', release); lb.addEventListener('blur', release); lb.addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('blur', release);
const film = $('film'), vid = $('video'); let back = null;
function watch(k) { back = document.activeElement; release(); $('film-name').textContent = CLIP[k]; $('film-no').hidden = true; vid.src = `clips/${k === 'seat' ? 'tube' : k}.mp4`; film.hidden = false; $('close').focus(); vid.play().catch(() => {}); }
const unwatch = () => { vid.pause(); vid.removeAttribute('src'); vid.load(); film.hidden = true; back?.focus?.(); };
vid.addEventListener('error', () => { if (vid.getAttribute('src')) $('film-no').hidden = false; }); $('close').onclick = unwatch; film.addEventListener('click', (e) => { if (e.target === film) unwatch(); }); addEventListener('keydown', (e) => { if (e.key === 'Escape' && !film.hidden) unwatch(); });
$('stuck').onclick = () => watch(mode === 'play' ? (!goals.sit ? 'sit' : !goals.sink ? 'sink' : 'rise') : next()); $('full').onclick = () => watch('full');
$('again').onclick = () => { waits = []; placed.clear(); mode = 'build'; finished = sit = held = false; was = ''; for (const k in goals) goals[k] = false; man01 = hand = lev = open = heat = base = sag = sagV = vel = 0; h = hTo = -1; gasState = 'blob'; busy = false; man.show(0); man.solo.visible = false; for (const k in parts) { parts[k].anim = null; putMid(parts[k], loose(parts[k])); } shot('build'); say(SAY.start); save(); ui(); };
$('mute').onclick = () => { const m = sound.toggle(); $('mute').textContent = m ? 'Sound: off' : 'Sound: on'; $('mute').setAttribute('aria-pressed', !m); if (!m) sound.click(); };
for (const q of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(q, () => sound.wake(), { capture: true, passive: true });   // phones allow sound only from some of these, so try them all

// ---------- dragging: a part, or the view ----------
const ray = new THREE.Raycaster(), plane = new THREE.Plane(), pt = new V3(), q3 = new V3(); let spin = null; const tw0 = v(0, 3, 0);
const toPlane = (e, o) => { const b = canvas.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - b.left) / b.width * 2 - 1, y: 1 - (e.clientY - b.top) / b.height * 2 }, camera); plane.setFromNormalAndCoplanarPoint(F, tw0); return ray.ray.intersectPlane(plane, o) || o; };
const px = (w) => { q3.copy(w).project(camera); return [(q3.x + 1) / 2 * W, (1 - q3.y) / 2 * H]; };
function pick(e) { const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, u = H / full; let best = null, bd = 1e9; for (const k in parts) { const p = parts[k]; if (placed.has(k) || p.anim || (k === 'seat') !== (mode === 'seat')) continue; const [cx, cy] = px(mid(p)), dx = Math.max(0, Math.abs(x - cx) - (p.wide || 0.12) * u), dy = Math.max(0, Math.abs(y - cy) - p.half * p.s * u), d = Math.hypot(dx, dy); if (d < 34 && d < bd) { bd = d; best = p; } } return best; }
canvas.addEventListener('pointerdown', (e) => { sound.wake(); if (dragging || spin) return; const p = !busy && mode !== 'play' && gasState !== 'leak' ? pick(e) : null; try { canvas.setPointerCapture(e.pointerId); } catch {} if (p) { toPlane(e, pt); dragging = { p, id: e.pointerId, d: mid(p).sub(pt), x: e.clientX, y: e.clientY, t: performance.now(), far: 0 }; canvas.style.cursor = 'grabbing'; } else spin = { id: e.pointerId, x: e.clientX, t: turnTo }; });
canvas.addEventListener('pointermove', (e) => { if (dragging?.id === e.pointerId) { const g = dragging; g.far = Math.max(g.far, Math.hypot(e.clientX - g.x, e.clientY - g.y)); toPlane(e, pt).add(g.d); g.to = (g.to || new V3()).copy(pt); } else if (spin?.id === e.pointerId) turnTo = clamp(spin.t - (e.clientX - spin.x) * 0.18, -38, 38); else if (e.pointerType === 'mouse') canvas.style.cursor = !busy && mode !== 'play' && pick(e) ? 'grab' : 'default'; });
const drop = (e) => { if (spin?.id === e.pointerId) spin = null; if (dragging?.id !== e.pointerId) return; const { p, far } = dragging; dragging = null; canvas.style.cursor = 'default'; const m = mid(p), t = homeOf(p), side = Math.abs(m.clone().sub(t).dot(R)), up = Math.abs(m.y - t.y), tap = far < 8 && e.type === 'pointerup'; if (tap || side < (p.id === 'seat' ? 1.6 : 0.5) && up < (p.id === 'seat' ? 3 : 2.2)) tryPart(p); else fly(p, [[loose(p), 0.5]]); };
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);

// ---------- keep the game over an update of the page ----------
const save = () => window.claude?.hot?.snapshot?.(() => ({ placed: [...placed], finished }));
function restore(d) { for (const k of Array.isArray(d?.placed) ? ORDER.filter((q) => d.placed.includes(q)) : []) { placed.add(k); parts[k].off.set(0, 0, 0); } if (placed.has('gas')) { gasState = 'in'; h = hTo = 0; settle(); } if (placed.has('seat')) { finished = !!d.finished; if (finished) for (const k in goals) goals[k] = true; startPlay(); } else if (placed.has('gas')) { say(SAY.gas); startSeat(); } else if (placed.size) say(SAY[[...placed].pop()]); }

// ---------- every frame ----------
let prev = 0; const tw = new V3();
function step(dt) {
  T += dt; for (const q of waits) q[0] -= dt; const due = waits.filter((q) => q[0] <= 0); waits = waits.filter((q) => q[0] > 0); for (const q of due) q[1](); place(dt); loose(parts.gas, LP);
  if (mode !== 'play') open = clamp(open + (gasState === 'fill' || gasState === 'in' && h < hTo ? 5 : -6) * dt);
  if (mode === 'play') play(dt); else if (h !== hTo) { h += clamp(hTo - h, -dt * 1.1, dt * 0.62); }
  if (mode === 'play' && man01 === 0 && bounce) { sagV = bounce; bounce = 0; }
  ch.up.position.y = h; ch.lev.rotation.z = -0.132 * lev;
  for (const k in parts) { const p = parts[k], b = p.id; if (placed.has(k)) p.off.set(0, 0, 0); else if (dragging?.p === p) { if (dragging.to) { mid(p, tw).lerp(dragging.to, 1 - Math.exp(-dt * 60)); putMid(p, tw); } } else if (p.anim) { const a = p.anim; a.t += dt / a.d[a.i]; const u = clamp(a.t), e = u * u * (3 - 2 * u); putMid(p, tw.copy(a.pts[a.i]).lerp(a.pts[a.i + 1], e)); if (a.t >= 1) { a.t = 0; if (++a.i >= a.d.length) { p.anim = null; a.then?.(); } } } else if (!(b === 'gas' && gasState !== 'blob')) putMid(p, loose(p, tw));
    const far = clamp(mid(p, tw).sub(homeOf(p)).length() / 0.9), size = 1 + ((p.big || 1) - 1) * (placed.has(k) ? 0 : far); p.s = size; if (b !== 'gas') { p.g.scale.setScalar(size); p.g.position.copy(p.off).addScaledVector(p.c, 1 - size); if (b === 'valve') p.g.position.y -= 0.072 * open; if (b === 'seat') p.g.visible = mode !== 'build'; }
    if (p.ghost) p.ghost.visible = dragging?.p === p; if (!p.tag.hidden) { const m = loose(p, tw, true); m.y -= p.half * size + (b === 'seat' ? 0.2 : 0.12); const [x, y] = px(m); const at = `translate(-50%,0) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`, op = dragging?.p === p || p.anim || b === 'gas' && gasState !== 'blob' ? 0 : 1; if (at !== p.at) p.tag.style.transform = p.at = at; if (op !== p.op) p.tag.style.opacity = p.op = op; } }
  holoM.uniforms.uO.value = 0.75 + 0.25 * Math.sin(T * 5); ch.brass.emissiveIntensity = 0.12 + 0.3 * open; gas(dt);
}
const draw = () => renderer.render(scene, camera);
// draw everything once behind the loading screen, so nothing has to be prepared in the middle of the game
function warm() { const was = []; scene.traverse((o) => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); draw(); for (const [o, a, b] of was) { o.visible = a; o.frustumCulled = b; } draw(); }
function loop(t) { const dt = (t - prev) / 1000; prev = t; if (film.hidden) { step(Math.min(0.05, dt)); draw(); pace(dt); } requestAnimationFrame(loop); }
async function boot(d) { for (const k in parts) putMid(parts[k], loose(parts[k])); say(SAY.start); restore(d); ui(); for (let i = 0; i < 3; i++) step(0.001); warm(); sound.ready(); await tune(); for (let i = 0; i < 3; i++) step(0.001); draw(); $('load').remove(); document.body.classList.add('ready'); window.__puzzle = { step, draw, tryPart: (k) => tryPart(parts[k]), sound, get state() { return { mode, h, base, placed: [...placed], goals: { ...goals }, finished, busy, tier, gasState, top: dots.filter((q) => q.top).length }; } }; if (!window.__manual) requestAnimationFrame((t) => { prev = t; loop(t); }); }
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data ?? {});
