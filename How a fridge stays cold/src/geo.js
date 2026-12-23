// Shared geometry helpers.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { V3, v } from './studio.js';

export function add(parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = shadow; parent.add(m); return m;
}
export const box = (w, h, d, r = 0.004, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const cyl = (r, h, n = 40, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);

// 2D polyline with rounded corners -> dense point list
export function roundPoly(pts, r, n = 8) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i], a = pts[i - 1], b = pts[i + 1];
    const la = Math.hypot(a[0] - px, a[1] - py), lb = Math.hypot(b[0] - px, b[1] - py), k = Math.min(r, la / 2, lb / 2);
    const A = [px + (a[0] - px) / la * k, py + (a[1] - py) / la * k], B = [px + (b[0] - px) / lb * k, py + (b[1] - py) / lb * k];
    for (let j = 0; j <= n; j++) { const t = j / n, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * px + t * t * B[0], u * u * A[1] + 2 * u * t * py + t * t * B[1]]); }
  }
  out.push(pts[pts.length - 1]); return out;
}
// 3D version: straight pipe runs with real bends
export function pipePath(ctrl, r = 0.03, n = 8) {
  const out = [ctrl[0].clone()];
  for (let i = 1; i < ctrl.length - 1; i++) {
    const p = ctrl[i], da = ctrl[i - 1].clone().sub(p), db = ctrl[i + 1].clone().sub(p), k = Math.min(r, da.length() / 2.02, db.length() / 2.02);
    const A = p.clone().addScaledVector(da.normalize(), k), B = p.clone().addScaledVector(db.normalize(), k);
    for (let j = 0; j <= n; j++) { const t = j / n, u = 1 - t; out.push(new V3().addScaledVector(A, u * u).addScaledVector(p, 2 * u * t).addScaledVector(B, t * t)); }
  }
  out.push(ctrl[ctrl.length - 1].clone()); return out;
}
class PolyCurve extends THREE.Curve {                       // exact polyline by arc length: no overshoot on straights
  constructor(p) { super(); this.p = p; this.c = [0]; for (let i = 1; i < p.length; i++) this.c.push(this.c[i - 1] + p[i].distanceTo(p[i - 1])); this.L = this.c[p.length - 1]; }
  getPoint(t, o = new V3()) { const d = Math.min(1, Math.max(0, t)) * this.L; let i = 1; while (i < this.p.length - 1 && this.c[i] < d) i++; const s = this.c[i] - this.c[i - 1]; return o.copy(this.p[i - 1]).lerp(this.p[i], s ? (d - this.c[i - 1]) / s : 0); }
  getPointAt(t, o) { return this.getPoint(t, o); }
  getTangent(t, o = new V3()) { const e = 0.0025 / this.L; return o.copy(this.getPoint(Math.min(1, t + e))).sub(this.getPoint(Math.max(0, t - e))).normalize(); }
  getTangentAt(t, o) { return this.getTangent(t, o); }
  getLength() { return this.L; }
}
export function pipe(parent, pts, r, mat, { seg = 0.006, radial = 14 } = {}) {
  const c = new PolyCurve(pts); const m = new THREE.Mesh(new THREE.TubeGeometry(c, Math.ceil(c.L / seg), r, radial), mat);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); m.userData.L = c.L; m.userData.curve = c; return m;
}
export function serpentine(xa, xb, y0, dy, rows, z) {
  const c = []; const r = Math.abs(dy) / 2, s = Math.sign(dy); let a = xa, b = xb;
  for (let k = 0; k < rows; k++) {
    const y = y0 + dy * k; c.push(v(a, y, z), v(b, y, z));
    if (k < rows - 1) { const dir = Math.sign(b - a); for (let j = 1; j < 14; j++) { const t = -Math.PI / 2 + Math.PI * j / 14; c.push(v(b + dir * r * Math.cos(t), y + dy / 2 + s * r * Math.sin(t), z)); } }
    [a, b] = [b, a];
  }
  return c;
}
export function shapeOf(pts, holes = []) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))); for (const h of holes) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1])))); return s;
}
export function rrect(w, h, r, cx = 0, cy = 0, n = 8) {
  const p = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let j = 0; j <= n; j++) { const a = (a0 + 90 * j / n) * Math.PI / 180; p.push([cx + sx * (w / 2 - r) + r * Math.cos(a), cy + sy * (h / 2 - r) + r * Math.sin(a)]); } return p;
}
export const extrude = (shape, depth, bevel = 0, seg = 3) => new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 24 }).translate(0, 0, bevel);
export function hex(r, h, bevel = 0.004) {                   // hex nut blank along +y, chamfered
  const p = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; p.push([r * Math.cos(a), r * Math.sin(a)]); }
  return extrude(shapeOf(p), h, bevel, 2).translate(0, 0, -h / 2).rotateX(-Math.PI / 2);
}
export const lathe = (pts, n = 64) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
export function instanced(parent, geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D();
  list.forEach((t, i) => { o.position.set(t[0], t[1], t[2]); o.rotation.set(t[3] || 0, t[4] || 0, t[5] || 0); o.scale.setScalar(t[6] || 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; parent.add(m); return m;
}
export function bolt(parent, M, x, y, z, axis = 'z', r = 0.007) {      // washer + domed cross-head screw
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  add(g, cyl(r * 1.35, r * 0.35, 24), M.galv, 0, r * 0.17, 0); add(g, lathe([[0, r * 0.95], [r * 0.6, r * 0.85], [r * 0.95, r * 0.55], [r, r * 0.3]], 24), M.chrome);
  for (const a of [0, Math.PI / 2]) { const s = add(g, new THREE.BoxGeometry(r * 1.0, r * 0.16, r * 0.2), M.rubber, 0, r * 0.9, 0); s.rotation.y = a; }
  g.rotation.x = axis === 'z' ? Math.PI / 2 : axis === '-z' ? -Math.PI / 2 : 0;   // default points up
  return g;
}
