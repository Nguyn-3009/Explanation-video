// The stapler, at real size: 1 unit = 2.5 cm (stapler 15 cm long, staple 12.5 mm wide with 6 mm legs, wire half a millimetre thick).
// z runs along the stapler (front, where the staple comes out, at z = 0), y is up, the top of the small folding plate is y = 0.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { V3, v, rng } from './studio.js';
import { add, cyl, box, shapeOf } from './geo.js';
const P = (o) => new THREE.MeshPhysicalMaterial(o), ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// ---------- staple and groove, as numbers ----------
export const Q = { x0: 0.24, leg: 0.24, rc: 0.024, r: 0.042, up: 2.3, wt: 0.012, wz: 0.0095, rest: 0.29, end: 0.052, pitch: 0.0205, paper: 0.04, pz: -0.11, open: 5.6 * Math.PI / 180, piv: v(0, 0.30, -4.9) };
// path of a leg below the plate surface, by length l: down, round the curved groove, then up towards the paper and flat against it. side -1 = inward, +1 = outward
export function legPath(l, side) {
  const { x0, r, up, wt } = Q, arc = r * Math.PI / 2; let x, y;
  if (l <= arc) { const f = l / r; x = r - r * Math.cos(f); y = -r * Math.sin(f); } else { const q = l - arc, flat = Math.sqrt(2 * (r - wt) / up), c = Math.min(q, flat); x = r + c - up * up * c * c * c / 6 + (q - c); y = -r + up * c * c / 2; }
  return [x0 + side * x, y];
}
// groove depth under a leg: the space swept by the wire as it slides along that path
const depthTab = [-1, 1].map((side) => { const n = 1000, t = new Float32Array(n + 1), R = Q.wt + 0.0015; for (let i = 0; i <= 1500; i++) { const [x, y] = legPath(0.26 * i / 1500, side); for (let j = Math.ceil((x - R) / 0.5 * n); j <= (x + R) / 0.5 * n; j++) if (j >= 0 && j <= n) t[j] = Math.max(t[j], -y + Math.sqrt(Math.max(0, R * R - (j * 0.5 / n - x) ** 2))); } return t; });
function groove(x, side) { const t = depthTab[side < 0 ? 0 : 1], k = Math.min(999, Math.abs(x) / 0.5 * 1000), i = Math.floor(k); return t[i] + (t[i + 1] - t[i]) * (k - i); }
function lens(x, z, side) {                                                             // outline of a groove seen from above: round at the deep end, narrow at the tip
  const ax = Math.abs(x), a = Q.x0 + side * 0.022, b = side < 0 ? 0.062 : 0.425, k = Math.min(1, Math.max(0, (ax - a) / (b - a))), w = 0.045 - 0.021 * k, d = Math.hypot(ax - (a + (b - a) * k), z) - w; return 1 - ss(-0.013, 0.001, d);
}
const HX = 0.52, HZ = 0.245, TH = 0.085;
export function plateY(x, z) { const e = Math.min(HX - Math.abs(x), HZ - Math.abs(z)), rim = e < 0.018 ? 0.018 - Math.sqrt(Math.max(0, 0.018 ** 2 - (0.018 - e) ** 2)) : 0; return -groove(x, -1) * lens(x, z - 0.11, -1) - groove(x, 1) * lens(x, z + 0.11, 1) - rim; }

function plateGeo() {
  const zs = []; { const band = (a, b, n) => { for (let i = 0; i < n; i++) zs.push(a + (b - a) * i / n); }; band(-HZ, -HZ + 0.02, 10); band(-HZ + 0.02, -0.158, 3); band(-0.158, -0.062, 52); band(-0.062, 0.062, 6); band(0.062, 0.158, 52); band(0.158, HZ - 0.02, 3); band(HZ - 0.02, HZ, 10); zs.push(HZ); }
  const nx = 700, nz = zs.length - 1, pos = [], idx = [], rc = 0.075, zm = (x) => { const d = Math.abs(x) - (HX - rc); return d <= 0 ? HZ : HZ - rc + Math.sqrt(Math.max(0, rc * rc - d * d)); };
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = -HX + 2 * HX * i / nx, z = zm(x) * zs[j] / HZ; pos.push(x, plateY(x, z), z); }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const s = [], q = []; const ring = []; for (let i = 0; i <= 200; i++) { const x = -HX + 2 * HX * i / 200; ring.push([x, zm(x)]); } for (let i = 200; i >= 0; i--) { const x = -HX + 2 * HX * i / 200; ring.push([x, -zm(x)]); }
  ring.forEach(([x, z], i) => { s.push(x, plateY(x, z), z, x, -TH, z); if (i) { const a = i * 2; q.push(a - 2, a - 1, a, a, a - 1, a + 1); } }); const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(s, 3)); w.setIndex(q); w.computeVertexNormals();
  return [g, w];
}

// ---------- bent wire: rebuilt from its path whenever it changes ----------
// light = a cheap version for the long row: points only where the wire bends or tapers
export function wire(mat, light) {
  const { x0, rc, leg } = Q, A = x0 - rc, B = rc * Math.PI / 2, U = A + B + leg - rc;
  const half = []; if (light) { half.push(0); for (let i = 0; i <= 12; i++) half.push(A + B * i / 12); for (let i = 0; i <= 5; i++) half.push(U - 0.026 + 0.026 * i / 5); } const us = light ? [...half.slice(1).reverse().map((u) => -u), ...half] : Array.from({ length: 261 }, (_, i) => U * (2 * i / 260 - 1));
  const N = us.length - 1, R = light ? 14 : 20, g = new THREE.BufferGeometry(), p = new Float32Array((N + 1) * R * 3 + 6), n = new Float32Array(p.length), ix = [], sec = []; for (let j = 0; j < R; j++) { const a = j / R * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), e = 2.5, pw = (q) => Math.sign(q) * Math.abs(q) ** (e - 1), k = 1 / Math.pow(Math.abs(c) ** e + Math.abs(s) ** e, 1 / e), l = Math.hypot(pw(c), pw(s)); sec.push([c * k * Q.wt, s * k * Q.wz, pw(c) / l, pw(s) / l]); }
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R; ix.push(a, a + R, b, b, a + R, b + R); } const c0 = (N + 1) * R; for (let j = 0; j < R; j++) { ix.push(c0, j, (j + 1) % R, c0 + 1, N * R + (j + 1) % R, N * R + j); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; let last = '';
  // yc: height of the straight top; floor: where the groove starts; side: -1 in, +1 out
  m.userData.set = (yc, floor = -9, side = -1) => { const id = `${yc.toFixed(5)},${floor.toFixed(5)},${side}`; if (id === last) return; last = id;
    const at = (u) => { const q = Math.abs(u), sg = Math.sign(u) || 1; if (q <= A) return [u, yc]; if (q <= A + B) { const f = (q - A) / rc; return [sg * (A + rc * Math.sin(f)), yc - rc + rc * Math.cos(f)]; } const y = yc - rc - (q - A - B); if (y >= floor) return [sg * x0, y]; const [x, d] = legPath(floor - y, side); return [sg * x, floor + d]; };
    for (let i = 0; i <= N; i++) { const u = us[i], [x, y] = at(u), [xa, ya] = at(Math.max(-U, u - 6e-4)), [xb, yb] = at(Math.min(U, u + 6e-4)); let tx = xb - xa, ty = yb - ya; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const e = U - Math.abs(u), k = e < 0.026 ? 0.12 + 0.88 * Math.pow(e / 0.026, 0.8) : 1;
      for (let j = 0; j < R; j++) { const o = (i * R + j) * 3, [a, b, na, nb] = sec[j]; p[o] = x - ty * a * k; p[o + 1] = y + tx * a * k; p[o + 2] = b; n[o] = -ty * na; n[o + 1] = tx * na; n[o + 2] = nb; }
      if (i === 0 || i === N) { const o = (c0 + (i ? 1 : 0)) * 3; p.set([x, y, 0], o); n.set([i ? tx : -tx, i ? ty : -ty, 0], o); } }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; };
  m.userData.set(0); return m;
}

// ---------- shells that turn from solid to clear, from the front to the back ----------
function clearShell(geo, U, k = 1) {
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, uK: { value: k } },
    vertexShader: 'varying vec3 vN,vV; varying float z,wz; void main(){ z=position.z; vec4 w=modelMatrix*vec4(position,1.); wz=w.z; vec4 m=viewMatrix*w; vV=-m.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*m; }',
    fragmentShader: `varying vec3 vN,vV; varying float z,wz; uniform float uO,uCut,uZ,uK,uB; void main(){ if(z<uCut||wz>uZ) discard; float fb=smoothstep(uB,uB+.5,wz); vec3 n=normalize(vN),e=normalize(vV); if(dot(n,e)<0.) n=-n; float f=1.-dot(n,e); vec3 r=reflect(-e,n);
      float a=smoothstep(.82,.97,dot(r,normalize(vec3(-.5,.55,.66))))*.10+smoothstep(.90,.99,dot(r,normalize(vec3(.75,.2,.63))))*.10; vec3 c=vec3(.28,.60,.95)*(pow(f,2.8)*.50+.010)+vec3(.8,.92,1.)*a; c+=vec3(.45,1.,1.6)*exp(-(z-uCut)*14.)*step(uCut,.7)*step(-5.7,uCut)*.9; gl_FragColor=vec4(c*uO*uK*fb,1.); }` })); m.renderOrder = 30; m.frustumCulled = false; return m;
}
const cutAt = (m, U, id) => { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vZz;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZz=position.z;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vZz; uniform float uCut;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif(vZz>uCut) discard;').replace('#include <opaque_fragment>', 'outgoingLight+=vec3(.45,1.,1.6)*exp(-(uCut-vZz)*16.)*step(uCut,.7);\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => id; return m; };
// side outline (z, y) -> rounded body across x
function side(pts, w, bevel, seg = 7) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: w - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 24 }); g.translate(0, 0, -(w - 2 * bevel) / 2); g.rotateY(-Math.PI / 2); g.deleteAttribute('uv'); return toCreasedNormals(g, 0.75);
}
function outline(ctrl) {                                                                // closed outline: [z, y, corner radius]
  const o = [], n = ctrl.length; for (let i = 0; i < n; i++) { const [px, py, r] = ctrl[i], a = ctrl[(i + n - 1) % n], b = ctrl[(i + 1) % n], la = Math.hypot(a[0] - px, a[1] - py), lb = Math.hypot(b[0] - px, b[1] - py), k = Math.min(r, la * 0.48, lb * 0.48), A = [px + (a[0] - px) / la * k, py + (a[1] - py) / la * k], B = [px + (b[0] - px) / lb * k, py + (b[1] - py) / lb * k];
    for (let j = 0; j <= 14; j++) { const t = j / 14, u = 1 - t; o.push(new THREE.Vector2(u * u * A[0] + 2 * u * t * px + t * t * B[0], u * u * A[1] + 2 * u * t * py + t * t * B[1])); } } return o;
}
const glow = (col, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });

export function buildStapler(M) {
  const uB = { value: -100 }; const root = new THREE.Group(), G = {}; for (const n of ['base', 'plate', 'mag', 'handle', 'paper']) root.add(G[n] = new THREE.Group());
  const uZ = { value: 100 }, Us = {}, solid = {}, clear = {}; for (const n of ['base', 'mag', 'handle']) { Us[n] = { uCut: { value: 9 }, uO: { value: 1 }, uZ, uB }; solid[n] = []; clear[n] = []; }
  const body = (n, geo, mat, k, ...at) => { const m = add(G[n], geo, mat, ...at); m.customDepthMaterial = cutAt(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), Us[n], 'depth-z'); solid[n].push(m); if (k) { const c = clearShell(geo, Us[n], k); c.position.copy(m.position); G[n].add(c); clear[n].push(c); } return m; };
  const mk = (n, o) => cutAt(P(o), Us[n], `cut-${n}`);

  // ---- handle: the red top you press
  const red = mk('handle', { color: 0xc4161f, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 }), dark = (n) => mk(n, { color: 0x1a2029, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 }), chrome = (n) => mk(n, { color: 0xd4dae0, metalness: 1, roughness: 0.2 });
  const top = outline([[0.30, 0.44, 0.06], [0.34, 0.74, 0.22], [-0.05, 1.03, 0.42], [-1.2, 1.17, 1.0], [-3.2, 1.10, 1.4], [-5.1, 0.80, 0.5], [-5.52, 0.52, 0.22], [-5.46, 0.10, 0.10], [-4.45, 0.12, 0.12], [-4.15, 0.44, 0.2]]);
  body('handle', side(top, 1.04, 0.17), red, 1); const pad = body('handle', side(outline([[0.02, 0.985, 0.05], [-0.16, 1.095, 0.12], [-1.55, 1.20, 0.3], [-1.75, 1.15, 0.05], [-1.0, 1.0, 0.3]]), 0.66, 0.03, 3), dark('handle'), 0.5);
  for (const s of [-1, 1]) { const pin = body('handle', new THREE.SphereGeometry(0.085, 32, 16).scale(0.45, 1, 1).translate(s * 0.515, Q.piv.y, Q.piv.z), chrome('handle'), 0.6); }
  // blade: thin plate fixed under the handle
  const blade = new THREE.Group(); G.mag.add(blade); const bt = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d'), q = rng(3), g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, '#050b12'); g.addColorStop(0.55, '#1c3a55'); g.addColorStop(0.9, '#7fb4dc'); g.addColorStop(1, '#d6eeff'); x.fillStyle = g; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 900; i++) { x.fillStyle = q() > 0.5 ? `rgba(255,255,255,${0.05 * q()})` : `rgba(0,0,0,${0.16 * q()})`; x.fillRect(q() * 512, 0, 0.6 + 1.6 * q(), 512); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
  const bladeM = P({ emissiveMap: bt,  color: 0xa9c2d8, metalness: 1, roughness: 0.3, emissive: 0x9fd0ff, emissiveIntensity: 0.3 }); { const bg = new THREE.BoxGeometry(0.485, 0.62, 0.019); add(blade, bg, bladeM, 0, 0.31, 0); } add(blade, box(0.30, 0.10, 0.10, 0.02), bladeM, 0, 0.63, -0.03);
  const bladeEdge = add(blade, box(0.487, 0.009, 0.021, 0.003), glow(0x9fdcff, 2.2), 0, 0.005, 0, false);

  // ---- magazine: channel, inner rail, staples, pusher, spring
  const cz = -2.5, len = 5.02; for (const s of [-1, 1]) body('mag', box(0.018, 0.30, len, 0.006).translate(s * 0.284, 0.205, cz + 0.02), chrome('mag'), 0.8);
  body('mag', box(0.58, 0.016, len - 0.06, 0.004).translate(0, 0.052, cz - 0.02), chrome('mag'), 0.35); body('mag', box(0.586, 0.33, 0.022, 0.008).translate(0, 0.222, 0.031), chrome('mag'), 0.35); body('mag', box(0.60, 0.40, 0.30, 0.05).translate(0, 0.24, -4.92), dark('mag'), 0.5);
  const railM = P({ color: 0x4a5a6c, metalness: 0.6, roughness: 0.5, emissive: 0x24384c, emissiveIntensity: 0.35 }); add(G.mag, box(0.42, 0.185, 2.25, 0.012), railM, 0, 0.165, -1.142); add(G.mag, cyl(0.032, 2.6, 24).rotateX(Math.PI / 2), M.chrome, 0, 0.19, -3.5);
  const steel = P({ color: 0xe6ecf2, metalness: 1, roughness: 0.22, emissive: 0xbfd8ee, emissiveIntensity: 0.05 }), hero = P({ color: 0xeef4fa, metalness: 1, roughness: 0.16, emissive: 0xbfe2ff, emissiveIntensity: 0.05 });
  const proto = wire(steel, true); proto.userData.set(Q.rest); const n = 104, row = new THREE.InstancedMesh(proto.geometry, steel, n), mt = new THREE.Matrix4(), col = new THREE.Color(), rr = rng(5); for (let i = 0; i < n; i++) { mt.makeTranslation(0, 0, -Q.pitch * (i + 1)); row.setMatrixAt(i, mt); const k = 0.86 + 0.14 * rr(); row.setColorAt(i, col.setRGB(k, k, k)); } row.castShadow = row.receiveShadow = true; row.frustumCulled = false; const feed = new THREE.Group(); G.mag.add(feed); feed.add(row);
  const next = wire(hero); next.userData.set(Q.rest); feed.add(next);                    // the staple at the front of the row
  const blue = P({ color: 0x2f86d8, roughness: 0.35, clearcoat: 0.6, emissive: 0x1d6fc8, emissiveIntensity: 0.12 }), pz = -Q.pitch * (n + 1); const pusher = new THREE.Group(); feed.add(pusher); add(pusher, box(0.50, 0.25, 0.05, 0.012), blue, 0, 0.19, pz - 0.028); add(pusher, box(0.30, 0.22, 0.20, 0.03), blue, 0, 0.19, pz - 0.14);
  const N = 520, R = 10, coils = 17, sg = new THREE.BufferGeometry(), sp = new Float32Array((N + 1) * (R + 1) * 3), sn = new Float32Array(sp.length), si = []; for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, c = a + R + 1; si.push(a, c, a + 1, a + 1, c, c + 1); }
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(sn, 3)); sg.setIndex(si); const springM = P({ color: 0xc8d2dc, metalness: 1, roughness: 0.2, emissive: 0x2f9dff, emissiveIntensity: 0 }), spring = add(G.mag, sg, springM, 0, 0.19, 0); spring.frustumCulled = false; let lastS = 9;
  const setSpring = (z1) => { if (Math.abs(z1 - lastS) < 1e-6) return; lastS = z1; const z0 = -4.77, L = z1 - z0, r = 0.105, w = 0.0125, t = new V3(), nn = new V3(), bn = new V3(); for (let i = 0; i <= N; i++) { const u = i / N, a = u * coils * 2 * Math.PI; t.set(-r * Math.sin(a) * coils * 2 * Math.PI, r * Math.cos(a) * coils * 2 * Math.PI, L).normalize(); nn.set(Math.cos(a), Math.sin(a), 0); bn.crossVectors(t, nn); const c = [r * Math.cos(a), r * Math.sin(a), z0 + w + (L - 2 * w) * u];
      for (let j = 0; j <= R; j++) { const b = j / R * 2 * Math.PI, k = (i * (R + 1) + j) * 3; [['x', 0], ['y', 1], ['z', 2]].forEach(([d, e]) => { const q = nn[d] * Math.cos(b) + bn[d] * Math.sin(b); sn[k + e] = q; sp[k + e] = c[e] + q * w; }); } } sg.attributes.position.needsUpdate = sg.attributes.normal.needsUpdate = true; };

  // ---- base
  body('base', side(outline([[0.62, -0.12, 0.10], [0.62, -0.34, 0.08], [-5.6, -0.34, 0.12], [-5.6, 0.02, 0.12], [-4.35, 0.02, 0.25], [-4.05, -0.062, 0.25], [0.5, -0.062, 0.1]]), 1.24, 0.05, 5), dark('base'), 0.8); body('base', side(outline([[0.42, -0.33, 0.04], [0.42, -0.40, 0.04], [-5.4, -0.40, 0.04], [-5.4, -0.33, 0.04]]), 1.02, 0.02, 2), mk('base', { color: 0x0b0d10, roughness: 0.9 }), 0.3);
  for (const s of [-1, 1]) body('base', side(outline([[-4.55, -0.05, 0.05], [-4.68, 0.44, 0.16], [-5.12, 0.44, 0.16], [-5.25, -0.05, 0.05]]), 0.05, 0.01, 2).translate(s * 0.37, 0, 0), chrome('base'), 0.4);

  // ---- the small folding plate: two pairs of curved grooves, turns around its middle
  const gold = P({ color: 0xf0b04a, metalness: 1, roughness: 0.27, emissive: 0xffa020, emissiveIntensity: 0.03, side: THREE.DoubleSide }), turn = new THREE.Group(); G.plate.add(turn); G.plate.position.z = Q.pz; for (const g of plateGeo()) add(turn, g, gold); add(turn, cyl(0.10, 0.2, 40), gold, 0, -TH - 0.10, 0);
  const capG = new THREE.BufferGeometry(), CN = 400, cp = new Float32Array((CN + 1) * 6), cn = new Float32Array((CN + 1) * 6), ci = []; for (let i = 0; i <= CN; i++) { cn.set([0, 0, 1, 0, 0, 1], i * 6); if (i) { const a = i * 2; ci.push(a - 2, a - 1, a, a, a - 1, a + 1); } } capG.setAttribute('position', new THREE.BufferAttribute(cp, 3)); capG.setAttribute('normal', new THREE.BufferAttribute(cn, 3)); capG.setIndex(ci);
  const capM = P({ color: 0xffc45e, metalness: 0.35, roughness: 0.5, emissive: 0xff9a1a, emissiveIntensity: 0.14, side: THREE.DoubleSide }), cap = new THREE.Mesh(capG, capM); cap.frustumCulled = false; cap.receiveShadow = true; root.add(cap);
  const setCap = (zc, rot, dy) => { const zl = Math.cos(rot) * (zc - Q.pz), show = Math.abs(zl) < HZ - 0.0015 && Math.abs(Math.sin(rot)) < 1e-3; cap.visible = show; if (!show) return; for (let i = 0; i <= CN; i++) { const x = -HX + 2 * HX * i / CN; cp.set([x, plateY(x * Math.cos(rot), zl) + dy, zc - 0.0004, x, -TH + dy, zc - 0.0004], i * 6); } capG.attributes.position.needsUpdate = true; };
  // light running along the grooves
  const mkGlow = (sd) => { const mat = glow(0xffe9b8, 2.0), z = sd < 0 ? 0.11 : -0.11; for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 60; i++) { const [x, y] = legPath(0.012 + 0.185 * i / 60, sd); const ax = Math.abs(x); pts.push(v(s * x, Math.min(0.001, -groove(ax, sd) + 0.003), z)); } const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.003, 8), mat); m.renderOrder = 14; turn.add(m); } return mat; }; const inGlow = mkGlow(-1), outGlow = mkGlow(1);

  // ---- paper: a few sheets; the front edge can be cut back to look at it from the side
  const sheet = [], tex = (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const x = c.getContext('2d'), r = rng(9); x.fillStyle = '#c3ccd5'; x.fillRect(0, 0, 1024, 1024); x.fillStyle = '#8d99a6'; for (let i = 0; i < 15; i++) { const w = i % 5 === 4 ? 0.35 : 0.72 + 0.14 * r(); if (i % 5 !== 4 || i) x.fillRect(150, 330 + i * 44, 760 * w, 11); } x.fillStyle = '#74818f'; x.fillRect(150, 230, 420, 26); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
  const X0 = -0.95, X1 = 2.75, Z0 = -0.72, Z1 = 3.3, plain = (k) => P({ color: new THREE.Color(0xb9c4ce).multiplyScalar(k), roughness: 0.85 }), printed = P({ color: 0xffffff, map: tex, roughness: 0.85 }), h = Q.paper / 4;
  for (let i = 0; i < 4; i++) { const g = new THREE.BoxGeometry(1, 1, 1), s = plain(i % 2 ? 0.80 : 1), m = add(G.paper, g, i === 3 ? [s, s, printed, s, s, s] : s); m.position.y = h * (i + 0.5); m.userData.j = [(i * 37 % 7 - 3) * 0.006, (i * 53 % 7 - 3) * 0.006]; sheet.push(m); }
  const setPaper = (zc) => { for (const [i, m] of sheet.entries()) { const [jx, jz] = m.userData.j, z1 = Math.min(Z1 + jz, zc), cut = z1 < Z1 - 0.1; const zf = z1 - 0.0015; m.scale.set(X1 - X0, h * 0.9, zf - Z0 - jz); m.position.x = (X0 + X1) / 2 + jx; m.position.z = (zf + Z0 + jz) / 2; m.receiveShadow = !cut || i === 3; } };
  const staple = wire(hero); G.paper.add(staple);

  const setShell = (n, cut) => { Us[n].uCut.value = cut; const s = cut > -5.75, c = cut < 0.8; for (const m of solid[n]) m.visible = s; for (const m of clear[n]) m.visible = c; };
  return { root, G, uZ, uB, Us, setShell, setSpring, setCap, setPaper, blade, bladeM, bladeEdge, row, feed, next, pusher, pz, turn, gold, capM, inGlow, outGlow, staple, hero, steel, springM, spring, blue, rail: railM };
}
