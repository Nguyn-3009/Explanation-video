// Smoothing: subdivide.js is three-subdivide 1.1.5 by Stephens Nunnally (MIT). Hand model: @webxr-input-profiles/assets generic-hand (MIT, Amazon).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LoopSubdivision } from './subdivide.js';
const V = THREE.Vector3, FING = ['index', 'middle', 'ring', 'pinky'];
// Loads the rigged hand, poses it (angles in degrees), bakes it and smooths it. Result: index tip at the origin,
// a right hand pointing along -x and down by `tilt`, thumb side towards +z.
export async function loadHand(url, { tilt = 32, pose, levels = 2, scale = 10, knit = false, forearm = 2.4 }) {
  const root = (await new GLTFLoader().loadAsync(url)).scene; let mesh; root.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  root.updateMatrixWorld(true); const B = {}; for (const b of mesh.skeleton.bones) B[b.name] = b;
  const chain = (names) => { for (let i = 1; i < names.length; i++) if (B[names[i]]) B[names[i - 1]].attach(B[names[i]]); };
  const J = (f) => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((s) => `${f}-finger-${s}`);
  for (const f of FING) chain(['wrist', ...J(f)]); chain(['wrist', 'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip']);
  const P = (n) => B[n].getWorldPosition(new V());
  const w = P('wrist'), fwd = P('middle-finger-phalanx-proximal').sub(w).normalize();
  const side = P('index-finger-phalanx-proximal').sub(P('pinky-finger-phalanx-proximal')); side.addScaledVector(fwd, -side.dot(fwd)).normalize();
  const turn = (n, axis, deg) => { const b = B[n], q = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, deg * Math.PI / 180)); b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q)); b.updateMatrixWorld(true); };
  for (const f of FING) pose[f].forEach((d, i) => turn(J(f)[i + 1], side, d));
  const up = new V().crossVectors(fwd, side).normalize();                       // back of the hand (right hand)
  ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal'].forEach((n, i) => { const [a, b, c] = pose.thumb[i]; turn(n, side, a); turn(n, up, b); turn(n, fwd, c); });
  root.updateMatrixWorld(true); mesh.skeleton.update();
  const a = tilt * Math.PI / 180, F2 = new V(-Math.cos(a), -Math.sin(a), 0), S2 = new V(0, 0, 1), U2 = new V().crossVectors(F2, S2);
  const R = new THREE.Matrix4().makeBasis(F2, U2, S2).multiply(new THREE.Matrix4().makeBasis(fwd, up, side).transpose());
  const src = mesh.geometry, pos = src.attributes.position, out = new Float32Array(pos.count * 3), p = new V();
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); mesh.applyBoneTransform(i, p); p.applyMatrix4(mesh.matrixWorld).applyMatrix4(R).multiplyScalar(scale); p.toArray(out, i * 3); }
  {  // stretch the wrist stump into a forearm
    const w2 = P('wrist').applyMatrix4(R).multiplyScalar(scale); let T = 0; const t = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) { p.fromArray(out, i * 3); t[i] = -p.sub(w2).dot(F2); T = Math.max(T, t[i]); }
    for (let i = 0; i < pos.count; i++) if (t[i] > 0) { const o = -forearm * Math.pow(t[i] / T, 1.4); out[i * 3] += F2.x * o; out[i * 3 + 1] += F2.y * o; out[i * 3 + 2] += F2.z * o; }
  }
  let g = new THREE.BufferGeometry(); if (knit) g.setAttribute('uv', src.attributes.uv.clone()); g.setAttribute('position', new THREE.BufferAttribute(out, 3)); g.setIndex(src.index.clone());
  const joints = {}; for (const n in B) joints[n] = P(n).applyMatrix4(R).multiplyScalar(scale);
  // lowest point of the index finger goes to the origin
  const t = joints['index-finger-tip']; let lo = new V(0, 1e9, 0); for (let i = 0; i < pos.count; i++) { p.fromArray(out, i * 3); if (p.distanceTo(t) < 0.02 * scale && p.y < lo.y) lo.copy(p); }
  g.translate(-lo.x, -lo.y, -lo.z); for (const n in joints) joints[n].sub(lo);
  const tips = ['thumb', ...FING].map((f) => { const n = f === 'thumb' ? ['thumb-phalanx-distal', 'thumb-tip', 'thumb-phalanx-proximal'] : [`${f}-finger-phalanx-distal`, `${f}-finger-tip`, `${f}-finger-phalanx-intermediate`];
    const q = B[n[0]].getWorldQuaternion(new THREE.Quaternion()), up = new V(0, 1, 0).applyQuaternion(q).transformDirection(R), a = joints[n[0]], b = joints[n[1]], k = joints[n[2]], f1 = b.clone().sub(a).normalize(); up.addScaledVector(f1, -up.dot(f1)).normalize(); return { f, a, b, k, f1, up, s: new V().crossVectors(f1, up) }; });
  const axis = joints['wrist'].clone().sub(joints['index-finger-tip']).normalize();
  if (knit) { g = LoopSubdivision.modify(g, levels, { split: false, uvSmooth: false, preserveEdges: false }); g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(g, 3), 3)); return { g, joints, axis }; }
  g = mergeVertices(g, 1e-4); g = mergeVertices(LoopSubdivision.modify(g, levels, { split: false, uvSmooth: false, preserveEdges: false, flatOnly: false }).deleteAttribute('normal'), 1e-5); g.computeVertexNormals();
  sculpt(g, tips); g.computeVertexNormals();
  return { g, joints, axis };
}
// normals averaged across coincident vertices (and `it` rings of neighbours), so an inflated copy has no spikes
export function smoothNormals(g, it = 8) {
  const p = g.attributes.position, id = new Int32Array(p.count), map = new Map(), k = (x) => Math.round(x * 5e3); let m = 0;
  for (let i = 0; i < p.count; i++) { const s = `${k(p.getX(i))},${k(p.getY(i))},${k(p.getZ(i))}`; let j = map.get(s); if (j === undefined) map.set(s, j = m++); id[i] = j; }
  const ix = g.index ? g.index.array : Uint32Array.from({ length: p.count }, (_, i) => i), a = new V(), b = new V(), c = new V(); let n = new Float32Array(m * 3);
  for (let i = 0; i < ix.length; i += 3) { a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]).sub(a); c.fromBufferAttribute(p, ix[i + 2]).sub(a); b.cross(c); for (let e = 0; e < 3; e++) { const j = id[ix[i + e]] * 3; n[j] += b.x; n[j + 1] += b.y; n[j + 2] += b.z; } }
  const norm = () => { for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } }; norm();
  for (let r = 0; r < it; r++) { const s = new Float32Array(n.length); for (let i = 0; i < ix.length; i += 3) for (let d = 0; d < 3; d++) { const t = n[id[ix[i]] * 3 + d] + n[id[ix[i + 1]] * 3 + d] + n[id[ix[i + 2]] * 3 + d]; for (let e = 0; e < 3; e++) s[id[ix[i + e]] * 3 + d] += t; } n = s; norm(); }
  const o = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) for (let d = 0; d < 3; d++) o[i * 3 + d] = n[id[i] * 3 + d]; return o;
}
export function inflate(g, k, nn = smoothNormals(g, 14)) { const q = g.clone(), p = q.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + nn[i * 3] * k, p.getY(i) + nn[i * 3 + 1] * k, p.getZ(i) + nn[i * 3 + 2] * k); q.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); return q; }
export function mirrorX({ g, joints, axis }) {
  g.scale(-1, 1, 1); const ix = g.index; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, a); } g.computeVertexNormals(); for (const n in joints) joints[n].x *= -1; axis.x *= -1; return { g, joints, axis };
}
// nails (a raised plate with a groove around it), soft folds over the finger joints; masks go to the shader as `aSkin`
function sculpt(g, tips) {
  const p = g.attributes.position, n = g.attributes.normal, m = new Float32Array(p.count * 2), q = new V(), d = new V(), N = new V();
  const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  for (const t of tips) {
    const th = t.f === 'thumb' ? 1.3 : t.f === 'pinky' ? 0.82 : 1, hw = 0.056 * th, len = 0.115 * th, L = t.b.distanceTo(t.a);
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i); N.fromBufferAttribute(n, i); d.copy(q).sub(t.b); if (d.lengthSq() > 0.12) continue;
      const x = d.dot(t.f1), y = d.dot(t.up), z = d.dot(t.s); let off = 0;
      if (y > -0.01 && N.dot(t.up) > 0.05) {
        const cx = x + len * 0.42, e = Math.pow(Math.abs(cx / (len * 0.55)), 3.2) + Math.pow(Math.abs(z / hw), 3.2), r = Math.pow(e, 1 / 3.2);
        const plate = 1 - ss(0.86, 0.97, r); off += 0.0035 * plate - 0.006 * Math.exp(-Math.pow((r - 1.02) / 0.07, 2)); m[i * 2] = Math.max(m[i * 2], plate);
      }
      p.setXYZ(i, q.x + N.x * off, q.y + N.y * off, q.z + N.z * off);
    }
    for (const [c, w] of [[t.a, 1], [t.k, 1.25]]) for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i); d.copy(q).sub(c); if (d.lengthSq() > 0.03) continue; N.fromBufferAttribute(n, i);
      const x = d.dot(t.f1), b = Math.max(0, N.dot(t.up)); if (b <= 0) continue; const env = Math.exp(-x * x / (0.0011 * w)) * b;
      const off = 0.0016 * env * Math.sin(x * 210 + Math.sin(d.dot(t.s) * 40) * 0.8); m[i * 2 + 1] = Math.max(m[i * 2 + 1], env); p.setXYZ(i, q.x + N.x * off, q.y + N.y * off, q.z + N.z * off);
    }
  }
  g.setAttribute('aSkin', new THREE.BufferAttribute(m, 2));
}
export const POINT = { index: [2, 26, 12], middle: [58, 84, 42], ring: [66, 90, 46], pinky: [68, 90, 46], thumb: [[-6, 14, 10], [6, 12, 0], [16, 8, 0]] };
