// The pen. y runs along the pen (tip at the bottom). Angles are in degrees around the pen; + turns to the right as seen from outside.
// The spinner's position is never drawn by hand: it is solved from what it touches (button teeth above, ridges above, spring below).
import * as THREE from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { V3, v } from './studio.js';
import { add, cyl, lathe } from './geo.js';
const rad = Math.PI / 180, P = (o) => new THREE.MeshPhysicalMaterial(o), mod = (a, n) => ((a % n) + n) % n;

// Real size: 1 unit = 2.8 cm, so the pen is 14.3 cm long with the button up and 1.2 cm thick.
// ---------- the mechanism, as numbers ----------
export const K = { b: 0.25, s: 0.115 / 45, fin: 14, R: 0.215, top: 0.80 };          // b: bottom of the ridges, s: tooth slope per degree
export const NOSE = -3.89, TIP = -3.84, JOIN = -1.60, SEAT = -3.65;                  // end of the nose, ink tip when it's in, where the halves meet, bottom of the spring
K.Yin = K.b + 30 * K.s + 0.20; K.Ylock = K.b + 30 * K.s;                             // spinner height: tip in / tip out
K.Pin = K.Yin + 22.5 * K.s; K.Plock = K.Ylock + 22.5 * K.s; K.Ppress = K.b + 7.5 * K.s - 0.06;   // button height: up / resting on a stuck spinner / fully pressed
const ridge = (f) => { f = mod(f, 90); return f < 15 || f > 72 ? 1e3 : f < 60 ? K.b + K.s * (f - 15) : K.b + K.s * (f - 60); };
export function spinnerY(turn, button) {                                             // highest place the spring can push it to
  let y = Math.min(K.Yin, button - K.s * mod(22.5 - turn, 45));
  for (let i = 0; i <= 56; i++) { const f = turn - K.fin + i * K.fin / 28; y = Math.min(y, ridge(f) - K.s * (f - turn)); } return y;
}

// flat outline (angle, height) -> bevelled solid -> wrapped around the pen
function wrap(pts, ri, ro, bevel = 0.005) {
  const rm = (ri + ro) / 2, sh = new THREE.Shape(pts.map(([a, y]) => new THREE.Vector2(a * rad * rm, y)));
  let g = new THREE.ExtrudeGeometry(sh, { depth: ro - ri - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3 }).translate(0, 0, bevel);
  g.deleteAttribute('uv'); g = new TessellateModifier(0.022, 18).modify(toCreasedNormals(g, 0.7));
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const f = p.getX(i) / rm, r = ri + p.getZ(i), c = Math.cos(f), s = Math.sin(f), nx = n.getX(i), nz = n.getZ(i); p.setXYZ(i, r * s, p.getY(i), r * c); n.setXYZ(i, nx * c + nz * s, n.getY(i), -nx * s + nz * c); }
  return g;
}
const on = (a, y, r) => v(r * Math.sin(a * rad), y, r * Math.cos(a * rad));
class Poly extends THREE.Curve { constructor(p) { super(); this.p = p; this.c = [0]; for (let i = 1; i < p.length; i++) this.c.push(this.c[i - 1] + p[i].distanceTo(p[i - 1])); this.L = this.c.at(-1); } getPoint(t, o = new V3()) { const d = Math.min(1, Math.max(0, t)) * this.L; let i = 1; while (i < this.p.length - 1 && this.c[i] < d) i++; return o.copy(this.p[i - 1]).lerp(this.p[i], (d - this.c[i - 1]) / (this.c[i] - this.c[i - 1] || 1)); } getPointAt(t, o) { return this.getPoint(t, o); } }
function edge(pts, r, w, mat, closed = false) {                                       // glowing line along an outline
  const q = [], src = closed ? [...pts, pts[0]] : pts; for (let i = 1; i < src.length; i++) { const [a, y] = src[i - 1], [a2, y2] = src[i], n = Math.max(1, Math.ceil(Math.abs(a2 - a) / 3)); for (let k = i === 1 ? 0 : 1; k <= n; k++) q.push(on(a + (a2 - a) * k / n, y + (y2 - y) * k / n, r)); }
  const c = new Poly(q), m = new THREE.Mesh(new THREE.TubeGeometry(c, Math.ceil(c.L / 0.006), w, 6), mat); m.renderOrder = 12; return m;
}
const glowLine = (col, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });

// see-through shell: clear in the middle, bright at the rims, with two long studio reflections. Everything above uCut (or below, dir -1) is shown.
function clearShell(geo, U) {
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: 'varying vec3 vN,vV; varying float y; void main(){ y=position.y; vec4 m=modelViewMatrix*vec4(position,1.); vV=-m.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*m; }',
    fragmentShader: `varying vec3 vN,vV; varying float y; uniform float uO,uCut; void main(){ if(y>uCut) discard; vec3 n=normalize(vN),e=normalize(vV); if(dot(n,e)<0.) n=-n; float f=1.-dot(n,e);
      float a=exp(-pow((n.x+.58)/.055,2.))*.20+exp(-pow((n.x-.70)/.035,2.))*.16; vec3 c=vec3(.30,.62,.95)*(pow(f,3.2)*.62+.012)+vec3(.8,.92,1.)*a;
      c+=vec3(.45,1.,1.6)*exp(-(uCut-y)*30.)*step(uCut,.85)*1.2; gl_FragColor=vec4(c*uO,1.); }` })); m.renderOrder = 30; m.frustumCulled = false; return m;
}
const cutAt = (m, U, id) => { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vYy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvYy=(vec4(position,1.)).y+uShift;').replace('void main() {', 'uniform float uShift;\nvoid main() {');
  s.uniforms.uShift = { value: 0 }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vYy; uniform float uCut;').replace('#include <clipping_planes_fragment>', 'if(vYy<uCut) discard;').replace('#include <opaque_fragment>', 'outgoingLight+=vec3(.45,1.,1.6)*exp(-(vYy-uCut)*32.)*1.3*step(-3.93,uCut);\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => id; return m; };

export function buildPen(M) {
  const root = new THREE.Group(), G = {}; for (const n of ['ink', 'spring', 'spinner', 'button', 'upper', 'lower']) root.add(G[n] = new THREE.Group());
  const U = { uCut: { value: -9 }, uO: { value: 1 } };                                // uCut: below it the shell is clear, above it solid

  // ---- shell, solid version: one white pen, dark grip, chrome trim
  const white = cutAt(P({ color: 0xdfe5ea, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.18, side: THREE.DoubleSide }), U, 'pen-w'), grip = cutAt(P({ color: 0x1b222b, roughness: 0.62, clearcoat: 0.12 }), U, 'pen-g'), chrome = cutAt(P({ color: 0xd9dee4, metalness: 1, roughness: 0.17, side: THREE.DoubleSide }), U, 'pen-c');
  const R = K.R, up = [[R, JOIN + 0.015], [R, 0.74], [R - 0.004, 0.755]], nose = [[0.045, NOSE], [0.058, NOSE - 0.005], [0.066, NOSE + 0.005], [0.112, NOSE + 0.20], [0.150, NOSE + 0.42]];
  add(G.upper, lathe(up, 96), white); add(G.upper, lathe([[R - 0.004, 0.755], [R + 0.004, 0.76], [R + 0.004, 0.785], [R - 0.012, K.top], [0.14, K.top + 0.004], [0.128, K.top - 0.004], [0.128, 0.76]], 96), chrome);
  const g0 = NOSE + 0.42, gl = 1.25, taper = (y) => 0.153 + (R - 0.153) * Math.sin(Math.min(1, (y - g0) / 1.1) * Math.PI / 2), gr = [[0.150, g0 + 0.003], [0.156, g0 + 0.01]]; for (let i = 0; i <= 260; i++) { const y = g0 + 0.015 + (gl - 0.015) * i / 260; gr.push([taper(y) + 0.0035 * Math.max(0, Math.sin(i * 2 * Math.PI / 8)) * (i > 10 && i < 250 ? 1 : 0), y]); }
  add(G.lower, lathe(nose, 96), chrome); add(G.lower, lathe(gr, 96), grip); add(G.lower, lathe([[R, g0 + gl], [R, JOIN - 0.015]], 96), white); add(G.lower, lathe([[R - 0.01, JOIN - 0.026], [R + 0.006, JOIN - 0.02], [R + 0.006, JOIN + 0.01], [R - 0.01, JOIN + 0.016]], 96), chrome);
  const clip = new THREE.Group(); clip.rotation.y = Math.PI * 0.86; G.upper.add(clip); {   // round the back, so it never hides the mechanism
    const s = new THREE.Shape(); s.moveTo(0, 0.79); s.lineTo(0.075, 0.79); s.quadraticCurveTo(0.105, 0.79, 0.102, 0.75); s.lineTo(0.052, -0.66); s.quadraticCurveTo(0.045, -0.72, 0.022, -0.68); s.lineTo(0.036, -0.62); s.lineTo(0.078, 0.735); s.quadraticCurveTo(0.08, 0.755, 0.06, 0.755); s.lineTo(0, 0.755); s.closePath();
    add(clip, toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 3, curveSegments: 12 }), 0.6).translate(R - 0.01, 0, -0.035), chrome); }
  const solids = [...G.upper.children, ...G.lower.children];
  // the part of the shell that isn't shown yet must not cast a shadow either
  const cutDepth = cutAt(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), U, 'pen-depth'); for (const g of solids) g.traverse((m) => { if (m.isMesh) m.customDepthMaterial = cutDepth; });
  // ---- shell, clear version
  const cu = clearShell(lathe([[R, JOIN + 0.015], [R, 0.755], [R + 0.004, 0.775], [R - 0.012, K.top], [0.14, K.top + 0.004], [0.128, K.top - 0.004]], 96), U), cl = clearShell(lathe([...nose, ...Array.from({ length: 41 }, (_, i) => { const y = g0 + gl * i / 40; return [taper(y), y]; }), [R, JOIN]], 96), U);
  const rimM = glowLine(0x7cc6ff, 0.55), rim = (g, r, y) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0028, 8, 96).rotateX(Math.PI / 2), rimM); m.position.y = y; m.renderOrder = 31; g.add(m); return m; };
  G.upper.add(cu); G.lower.add(cl); const rims = [rim(G.upper, R, JOIN + 0.015), rim(G.upper, R, 0.765), rim(G.upper, 0.128, K.top), rim(G.lower, R, JOIN), rim(G.lower, 0.05, NOSE), rim(G.lower, 0.150, g0)];

  // ---- ridges on the inside of the tube, and the gaps between them
  const ridgeM = P({ color: 0x5fb2ee, roughness: 0.2, clearcoat: 0.6, transparent: true, opacity: 0.34, emissive: 0x2f8fe0, emissiveIntensity: 0.12, depthWrite: false }), edgeM = glowLine(0x79ccff, 0.8), hitM = glowLine(0xfff0c8, 1.8), gapM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { o: { value: 0 } }, vertexShader: 'varying vec3 p; void main(){ p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `uniform float o; varying vec3 p; void main(){ float h=(p.y-${K.b.toFixed(3)})/.5; gl_FragColor=vec4(vec3(1.,.56,.10)*o*.42*smoothstep(-.05,.12,h)*(1.-smoothstep(.75,1.,h)),1.); }` });
  const b = K.b, H = 45 * K.s, out = [[15, b], [59.6, b + 44.6 * K.s], [60, b], [72, b + 12 * K.s], [72, 0.765], [15, 0.765]], ridgeG = wrap(out, 0.145, 0.196), ridges = new THREE.Group(), rM = [], eM = [], gM = []; G.upper.add(ridges);
  for (let k = 0; k < 4; k++) { const g = new THREE.Group(); g.rotation.y = k * Math.PI / 2; rM.push(ridgeM.clone()); eM.push(edgeM.clone()); gM.push(gapM.clone()); const m = add(g, ridgeG, rM[k], 0, 0, 0, false); m.renderOrder = 10; g.add(edge(out, 0.196, 0.0028, eM[k], true), edge([[15, b], [59.6, b + 44.6 * K.s], [60, b], [72, b + 12 * K.s]], 0.146, 0.0018, eM[k]), edge(out.slice(0, 3), 0.198, 0.0042, hitM));
    const gp = new THREE.Mesh(wrap([[-17, b - 0.01], [14, b - 0.01], [14, 0.76], [-17, 0.76]], 0.165, 0.185), gM[k]); gp.renderOrder = 11; g.add(gp); ridges.add(g); }

  // ---- spinner: ring of 8 slanted teeth, 4 fins
  const saw = (y0, dir) => { const t = []; for (let k = 0; k < 8; k++) t.push([k * 45 + 0.4, -22.1 * K.s], [k * 45 + 45, 22.5 * K.s]); t.push([360.4, -22.1 * K.s], [366, -16.5 * K.s]); return dir > 0 ? [[0.4, y0], [366, y0], ...t.reverse()] : [[366, y0], [0.4, y0], ...t]; };
  const gold = P({ color: 0xffa51f, metalness: 0.15, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: 0xff8a00, emissiveIntensity: 0.10 }), blue = P({ color: 0xc9dff2, metalness: 0.05, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: 0x3f8fd0, emissiveIntensity: 0.05 }), slantS = glowLine(0xffe2a0, 1.7), slantB = glowLine(0xa8dcff, 1.5);
  const turn = new THREE.Group(); G.spinner.add(turn); { const c = add(turn, wrap(saw(-0.12, 1), 0.084, 0.14, 0.004), gold); c.rotation.y = -22.5 * rad;
    const e = edge(saw(-0.12, 1).slice(2).reverse(), 0.1405, 0.0032, slantS); e.rotation.y = -22.5 * rad; turn.add(e);
    add(turn, cyl(0.131, 0.13, 64), gold, 0, -0.165, 0); add(turn, cyl(0.086, 0.05, 48), gold, 0, -0.095, 0); add(turn, lathe([[0.072, -0.232], [0.12, -0.232], [0.131, -0.222]], 64), gold);
    const f = [[-14, -0.17], [14, -0.17], [14, 14 * K.s], [-14, -14 * K.s]], fg = wrap(f, 0.128, 0.186), fe = [[-14, -14 * K.s], [14, 14 * K.s]];
    for (let k = 0; k < 4; k++) { const g = new THREE.Group(); g.rotation.y = k * Math.PI / 2; add(g, fg, gold); g.add(edge(fe, 0.1865, 0.0036, slantS)); turn.add(g); } }

  // ---- button: the same slanted teeth pointing down, guide fins that ride in the gaps (so it can't turn), stem and cap
  { const c = add(G.button, wrap(saw(0.10, -1), 0.084, 0.14, 0.004), blue); const e = edge(saw(0.10, -1).slice(2), 0.1405, 0.0032, slantB); G.button.add(e);
    add(G.button, cyl(0.131, 0.12, 64), blue, 0, 0.135, 0); const gf = wrap([[-13, 0.07], [13, 0.07], [13, 0.17], [-13, 0.17]], 0.128, 0.184); for (let k = 0; k < 4; k++) add(G.button, gf, blue).rotation.y = k * Math.PI / 2;
    add(G.button, lathe([[0.131, 0.195], [0.118, 0.205], [0.118, 0.585], [0.112, 0.612], [0.095, 0.628], [0.06, 0.637], [0, 0.640]], 72), blue); }

  // ---- ink tube: tip at its own origin
  const inkM = P({ color: 0x0a2cc4, roughness: 0.55, envMapIntensity: 0.35, specularIntensity: 0.4, emissive: 0x0a35e0, emissiveIntensity: 0.55 }), tubeM = P({ color: 0xbfe0f5, roughness: 0.06, transparent: true, opacity: 0.16, depthWrite: false, clearcoat: 1 }), Lr = K.Yin - 0.16 - TIP, col = 0.77;
  add(G.ink, lathe([[0, 0], [0.008, 0.001], [0.012, 0.008]], 24), M.chrome); add(G.ink, lathe([[0.010, 0.006], [0.030, 0.062], [0.032, 0.17], [0.036, 0.176], [0.046, 0.215], [0.058, 0.225], [0.058, 0.262], [0.05, 0.27]], 48), M.brass);
  add(G.ink, cyl(0.050, Lr - 0.27, 40), inkM, 0, (Lr + 0.27) / 2, 0); const tb = add(G.ink, lathe([[0.058, 0.262], [0.058, col], [0.07, col + 0.005], [0.07, Lr - 0.03], [0.064, Lr]], 48), tubeM); tb.renderOrder = 5; tb.castShadow = false;
  add(G.ink, lathe([[0.058, col - 0.012], [0.112, col - 0.012], [0.118, col - 0.004], [0.118, col + 0.016], [0.11, col + 0.024], [0.07, col + 0.03]], 48), M.chrome); add(G.ink, cyl(0.066, 0.05, 40), M.chrome, 0, Lr - 0.03, 0);

  // ---- spring: rebuilt every frame between its seat in the nose and the collar on the ink tube
  const N = 460, Q = 10, coils = 8.5, sg = new THREE.BufferGeometry(), sp = new Float32Array((N + 1) * (Q + 1) * 3), sn = new Float32Array(sp.length), si = []; for (let i = 0; i < N; i++) for (let j = 0; j < Q; j++) { const a = i * (Q + 1) + j, c = a + Q + 1; si.push(a, a + 1, c, c, a + 1, c + 1); }
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(sn, 3)); sg.setIndex(si); const steel = P({ color: 0xc8d2dc, metalness: 1, roughness: 0.22, emissive: 0x2f9dff, emissiveIntensity: 0 }), spring = add(G.spring, sg, steel); spring.frustumCulled = false;
  const hy = (u, L) => { const f = 0.75 / coils, w = 0.019; if (u < f) return u / f * w * 0.75; if (u > 1 - f) return L - (1 - u) / f * w * 0.75; return w * 0.75 + (u - f) / (1 - 2 * f) * (L - w * 1.5); };
  let lastL = -1; const setSpring = (y0, y1) => { const L = y1 - y0; G.spring.userData.y = y0; spring.position.y = y0; if (Math.abs(L - lastL) < 1e-6) return; lastL = L; const r = 0.098, w = 0.0092, t = new V3(), n = new V3(), bn = new V3();
    for (let i = 0; i <= N; i++) { const u = i / N, a = u * coils * 2 * Math.PI, y = hy(u, L), dy = (hy(Math.min(1, u + 1e-3), L) - hy(Math.max(0, u - 1e-3), L)) / 2e-3; t.set(-r * Math.sin(a) * coils * 2 * Math.PI, dy, r * Math.cos(a) * coils * 2 * Math.PI).normalize(); n.set(Math.cos(a), 0, Math.sin(a)); bn.crossVectors(t, n);
      for (let j = 0; j <= Q; j++) { const b2 = j / Q * 2 * Math.PI, c = Math.cos(b2), s = Math.sin(b2), k = (i * (Q + 1) + j) * 3; for (const [d, e] of [['x', 0], ['y', 1], ['z', 2]]) { const q = n[d] * c + bn[d] * s; sn[k + e] = q; sp[k + e] = (e === 0 ? r * Math.cos(a) : e === 2 ? r * Math.sin(a) : y) + q * w; } } }
    sg.attributes.position.needsUpdate = sg.attributes.normal.needsUpdate = true; };

  return { root, G, U, col, seat: SEAT, setSpring, turn, gold, blue, steel, hitM, rM, eM, gM, slantS, slantB,
    shell(cut) { U.uCut.value = cut; for (const m of solids) m.visible = cut < 0.86; const c = cut > -3.93; cu.visible = cl.visible = c; ridges.visible = c; for (const r of rims) r.visible = c; rimM.opacity = c ? 0.9 : 0; } };
}
