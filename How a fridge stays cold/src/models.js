// Procedural models for the fridge explainer: the fridge cabinet (with a cutaway side), the sealed
// refrigerant loop (compressor -> condenser -> valve -> evaporator -> back), and a close-up
// "macro" assembly of the expansion valve feeding a finned evaporator block.
// Units are metres. Floor at y = 0, the fridge front faces +z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const V3 = THREE.Vector3;

// ---------- deterministic helpers ----------
export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function canvasTex(w, h, draw, { srgb = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

export function makeTextures() {
  const r = rng(7);
  const brushed = canvasTex(256, 512, (g, w, h) => {          // vertical brushing for stainless roughness
    g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const v = 70 + r() * 70 | 0; g.fillStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.35})`;
      g.fillRect(r() * w, 0, 1 + r() * 1.5, h);
    }
  });
  const foam = canvasTex(256, 256, (g, w, h) => {             // closed-cell insulation foam
    g.fillStyle = '#d9e3ec'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const x = r() * w, y = r() * h, rad = 1 + r() * 4, v = 185 + r() * 60 | 0;
      g.fillStyle = `rgba(${v - 20},${v - 8},${v},${0.55})`; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    }
  }, { srgb: true });
  const softDot = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  const halo = canvasTex(256, 256, (g, w, h) => {             // deep-navy studio glow behind the subject
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(22,44,82,1)'); gr.addColorStop(0.45, 'rgba(10,22,44,0.6)'); gr.addColorStop(1, 'rgba(4,6,10,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, { srgb: true });
  const stripe = canvasTex(512, 4, (g, w, h) => {             // moving energy pulses along a tube (u = along length)
    g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, w, h);
    for (const c of [0.18, 0.62]) {
      const gr = g.createLinearGradient((c - 0.14) * w, 0, (c + 0.14) * w, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect((c - 0.14) * w, 0, 0.28 * w, h);
    }
  });
  const frost = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#b8c8d4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { const v = 200 + r() * 55 | 0; g.fillStyle = `rgba(${v},${v + 3},${v + 6},0.6)`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  }, { srgb: true });
  return { brushed, foam, softDot, halo, stripe, frost };
}

// ---------- materials ----------
export function makeMaterials(tex) {
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const m = {
    steel: phys({ color: 0x7d848c, metalness: 1, roughness: 0.42, roughnessMap: tex.brushed, clearcoat: 0.12, clearcoatRoughness: 0.5 }),
    steelDark: phys({ color: 0x5b6169, metalness: 1, roughness: 0.4, roughnessMap: tex.brushed, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
    liner: new THREE.MeshStandardMaterial({ color: 0x9fabb7, roughness: 0.6 }),
    foam: new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex.foam, roughness: 1, emissive: 0x0b1d33, emissiveIntensity: 0.6 }),
    trim: new THREE.MeshStandardMaterial({ color: 0x0c0e11, roughness: 0.7 }),
    chrome: phys({ color: 0xcfd5dc, metalness: 1, roughness: 0.16 }),
    shelfGlass: phys({ color: 0xcfe9ff, metalness: 0, roughness: 0.08, transparent: true, opacity: 0.24, depthWrite: false }),
    drawer: phys({ color: 0xd6efff, metalness: 0, roughness: 0.12, transparent: true, opacity: 0.2, depthWrite: false }),
    doorGlass: phys({ color: 0x0a1017, metalness: 0.3, roughness: 0.06, clearcoat: 1, emissive: 0x0d2138, emissiveIntensity: 0.5 }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xeaf4ff).multiplyScalar(2.2) }),
    cutGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x58b8ff).multiplyScalar(3), transparent: true, opacity: 0 }),
    compShell: phys({ color: 0x24282d, metalness: 0.85, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.2, side: THREE.DoubleSide }),
    brass: phys({ color: 0xc9a046, metalness: 1, roughness: 0.28 }),
    galv: phys({ color: 0xa9b2b9, metalness: 0.85, roughness: 0.5 }),
    fin: phys({ color: 0xbac6cf, metalness: 0.75, roughness: 0.42, map: tex.frost, emissive: 0x5fd8ff, emissiveIntensity: 0 }),
    evapPlate: new THREE.MeshStandardMaterial({ color: 0xc9d8e2, roughness: 0.7, metalness: 0.2, map: tex.frost, emissive: 0x4fb8ff, emissiveIntensity: 0 }),
    winding: phys({ color: 0xb8693d, metalness: 1, roughness: 0.3, emissive: 0xff5a1f, emissiveIntensity: 0 }),
    floor: new THREE.MeshStandardMaterial({ color: 0x06080c, roughness: 0.36, metalness: 0.3 }),
    halo: new THREE.MeshBasicMaterial({ map: tex.halo, transparent: true, depthWrite: false, fog: false }),
    edge: new THREE.LineBasicMaterial({ color: 0x7cc8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  };
  return m;
}

// copper tube with a travelling emissive stripe; returns the material so its colour/intensity can be driven
function tubeMaterial(tex, emissive, lengthM, base = 0xb8693d, frosty = false) {
  const map = tex.stripe.clone(); map.needsUpdate = true;
  map.repeat.set(Math.max(1, lengthM / 0.5), 1);
  return new THREE.MeshPhysicalMaterial({
    color: frosty ? 0xd2e5f0 : base, metalness: frosty ? 0.35 : 1, roughness: frosty ? 0.55 : 0.3,
    emissive, emissiveIntensity: 0, emissiveMap: map, clearcoat: frosty ? 0 : 0.4,
  });
}

// ---------- path helpers ----------
function serpentine({ x0, x1, y0, dy, rows, z, steps = 10, bend = 9 }) {
  const pts = []; let xa = x0, xb = x1;
  for (let k = 0; k < rows; k++) {
    const y = y0 + dy * k;
    for (let i = 0; i <= steps; i++) pts.push(new V3(xa + (xb - xa) * i / steps, y, z));
    if (k < rows - 1) {
      const r = Math.abs(dy) / 2, cy = y + dy / 2, dir = Math.sign(xb - xa);
      for (let j = 1; j < bend; j++) {
        const a = -Math.PI / 2 + Math.PI * j / bend;
        pts.push(new V3(xb + dir * r * Math.cos(a), cy + Math.sign(dy) * r * Math.sin(a), z));
      }
      [xa, xb] = [xb, xa];
    }
  }
  return pts;
}
function polyLength(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += pts[i].distanceTo(pts[i - 1]); return L; }
function tubeFrom(points, radius, mat, smooth = true) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', smooth ? 0.5 : 0.0);
  const geo = new THREE.TubeGeometry(curve, Math.max(24, points.length * 3), radius, 10, false);
  const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; return mesh;
}
// rounded-corner path from a few control points (keeps straight runs straight)
function smoothPath(ctrl, n = 6) {
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
  return curve.getPoints(Math.max(8, ctrl.length * n));
}

// ---------- the fridge ----------
export const FR = { W: 0.9, D: 0.72, H: 1.82, base: 0.04, tw: 0.05 };

export function buildFridge(tex, M) {
  const { W, D, H, base, tw } = FR;
  const g = new THREE.Group(); g.name = 'fridge';
  const shellMats = new Set();
  const edgeGroups = [];
  const box = (sx, sy, sz, mats, x, y, z, parent = g) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mats);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
    (Array.isArray(mats) ? mats : [mats]).forEach((mm) => shellMats.add(mm));
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), M.edge); mesh.add(e); edgeGroups.push(e);
    return mesh;
  };
  const yMid = base + H / 2, zBack = -D / 2, zCut = -0.1;
  const bayD = 0.25, bayTop = base + 0.27;
  // face order for box material arrays: +x, -x, +y, -y, +z, -z
  box(tw, H, D, [M.liner, M.steel, M.steel, M.steel, M.steel, M.steel], -W / 2 + tw / 2, yMid, 0);             // left wall
  const rightBack = box(tw, H, zCut - zBack, [M.steel, M.liner, M.steel, M.steel, M.foam, M.steel], W / 2 - tw / 2, yMid, (zBack + zCut) / 2);
  const rightFrontGroup = new THREE.Group(); g.add(rightFrontGroup);
  const rightFront = box(tw, H, D / 2 - zCut, [M.steel, M.liner, M.steel, M.steel, M.steel, M.foam], W / 2 - tw / 2, yMid, (zCut + D / 2) / 2, rightFrontGroup);
  const inner = W - 2 * tw;
  box(inner, tw, D, [M.foam, M.foam, M.steel, M.liner, M.steel, M.steel], 0, base + H - tw / 2, 0);                 // top
  box(inner, tw, D - bayD, [M.foam, M.foam, M.liner, M.steel, M.steel, M.steel], 0, base + tw / 2, (D / 2 + zBack + bayD) / 2); // floor (front part)
  box(inner, tw, bayD, [M.foam, M.foam, M.liner, M.steelDark, M.steel, M.steel], 0, bayTop + tw / 2, zBack + bayD / 2);           // bay ceiling
  box(inner, bayTop + tw - base - tw, tw, [M.foam, M.foam, M.steel, M.steel, M.liner, M.steelDark], 0, (base + tw + bayTop + tw) / 2, zBack + bayD + tw / 2); // bay front step
  box(inner, base + H - tw - (bayTop + tw), tw, [M.foam, M.foam, M.steel, M.steel, M.liner, M.steelDark], 0, (bayTop + tw + base + H - tw) / 2, zBack + tw / 2); // back wall
  box(inner, 0.07, D - tw, [M.foam, M.foam, M.liner, M.liner, M.steel, M.steel], 0, base + 0.62, tw / 2);           // fridge/freezer divider
  const basePlate = box(W - 0.02, 0.012, bayD, M.steelDark, 0, base + 0.006, zBack + bayD / 2);
  for (const sx of [-1, 1]) {                                 // dark side panels inside the compressor bay
    const bp = new THREE.Mesh(new THREE.BoxGeometry(0.006, bayTop - base, bayD), M.trim);
    bp.position.set(sx * (W / 2 - tw - 0.004), (base + bayTop) / 2, zBack + bayD / 2); g.add(bp);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, base, 16), M.trim);
    foot.position.set(sx * (W / 2 - 0.06), base / 2, sz * (D / 2 - 0.06)); g.add(foot);
  }

  // glowing outline of the cut (appears when the side is opened)
  const cutGlow = new THREE.Group(); g.add(cutGlow);
  const strip = (sx, sy, sz, x, y, z) => { const s = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), M.cutGlow); s.position.set(x, y, z); cutGlow.add(s); };
  const gx = W / 2 - tw;                                   // inner face of the right wall
  strip(0.006, H, 0.006, W / 2 - 0.003, yMid, zCut + 0.003);
  strip(0.006, H, 0.006, gx + 0.003, yMid, zCut + 0.003);
  strip(0.006, 0.006, D / 2 - zCut, gx + 0.003, base + H - tw, (zCut + D / 2) / 2);
  strip(0.006, 0.006, D / 2 - zCut, gx + 0.003, base + 0.62 - 0.035, (zCut + D / 2) / 2);
  strip(0.006, 0.006, D / 2 - zCut, gx + 0.003, base + 0.62 + 0.035, (zCut + D / 2) / 2);

  // interior: shelves, crisper drawers, light, evaporator plate + fins
  const shelfD = D - tw - 0.06;
  for (const y of [0.98, 1.24, 1.5]) {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(inner - 0.01, 0.008, shelfD), M.shelfGlass);
    sh.position.set(0, base + y, 0.02); g.add(sh);
    const trimBar = new THREE.Mesh(new THREE.BoxGeometry(inner - 0.01, 0.014, 0.01), M.chrome);
    trimBar.position.set(0, base + y, 0.02 + shelfD / 2); g.add(trimBar);
  }
  for (const [y, h] of [[0.70, 0.2]]) {
    for (const x of [-0.19, 0.19]) {
      const dr = new THREE.Mesh(new RoundedBoxGeometry(inner / 2 - 0.02, h, shelfD - 0.02, 2, 0.01), M.drawer);
      dr.position.set(x, base + y + h / 2, 0.03); g.add(dr);
    }
  }
  for (const [y, h] of [[0.1, 0.22], [0.34, 0.2]]) {         // freezer baskets
    const dr = new THREE.Mesh(new RoundedBoxGeometry(inner - 0.03, h, shelfD - 0.08, 2, 0.01), M.drawer);
    dr.position.set(0, base + y + h / 2, 0.06); g.add(dr);
  }
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.012, 0.07), M.led);
  lamp.position.set(0, base + H - tw - 0.008, 0.16); g.add(lamp);
  const interiorLight = new THREE.PointLight(0xd8ecff, 0, 1.8, 2); interiorLight.position.set(0, base + H - 0.15, 0.12); g.add(interiorLight);

  const zEvap = zBack + tw + 0.025;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.74, 0.006), M.evapPlate);
  plate.position.set(0, 1.34, zEvap - 0.02); g.add(plate);
  const finGeo = new THREE.BoxGeometry(0.003, 0.7, 0.026);
  const fins = new THREE.InstancedMesh(finGeo, M.fin, 31);
  const tmp = new THREE.Object3D();
  for (let i = 0; i < 31; i++) { tmp.position.set(-0.3 + i * 0.02, 1.34, zEvap - 0.004); tmp.updateMatrix(); fins.setMatrixAt(i, tmp.matrix); }
  g.add(fins);

  // doors (French doors + bottom freezer drawer)
  const doorT = 0.06, zF = D / 2;
  const doorH = H - 0.64 - 0.006, doorY = base + 0.64 + doorH / 2 + 0.003;
  const doorGeo = new RoundedBoxGeometry(W / 2 - 0.004, doorH, doorT, 3, 0.012);
  const mkHandle = (len, vertical) => {
    const pts = [];
    for (let i = 0; i <= 16; i++) { const u = i / 16; pts.push(new V3(0, (u - 0.5) * len, 0.055 + 0.022 * Math.sin(Math.PI * u))); }
    const hg = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.011, 10), M.chrome); hg.add(bar);
    for (const s of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.06, 12), M.chrome);
      st.rotation.x = Math.PI / 2; st.position.set(0, s * len * 0.47, 0.03); hg.add(st);
    }
    if (!vertical) hg.rotation.z = Math.PI / 2;
    hg.traverse((o) => { o.castShadow = true; });
    return hg;
  };
  const doorL = new THREE.Group(); doorL.position.set(-W / 2, 0, zF); g.add(doorL);
  const dl = new THREE.Mesh(doorGeo, M.steel); dl.position.set(W / 4, doorY, doorT / 2); dl.castShadow = true; doorL.add(dl);
  const hl = mkHandle(0.82, true); hl.position.set(W / 2 - 0.05, doorY, doorT); doorL.add(hl);
  const doorR = new THREE.Group(); doorR.position.set(W / 2, 0, zF); rightFrontGroup.add(doorR);
  const dr = new THREE.Mesh(doorGeo, M.steel); dr.position.set(-W / 4, doorY, doorT / 2); dr.castShadow = true; doorR.add(dr);
  const hr = mkHandle(0.82, true); hr.position.set(-W / 2 + 0.05, doorY, doorT); doorR.add(hr);
  const winFrame = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.66, 0.006, 2, 0.008), M.trim);
  winFrame.position.set(-W / 4 + 0.02, doorY + 0.08, doorT + 0.002); doorR.add(winFrame);
  const win = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.64, 0.006, 2, 0.006), M.doorGlass);
  win.position.set(-W / 4 + 0.02, doorY + 0.08, doorT + 0.004); doorR.add(win);
  const freezer = new THREE.Mesh(new RoundedBoxGeometry(W - 0.004, 0.6, doorT, 3, 0.012), M.steel);
  freezer.position.set(0, base + 0.003 + 0.3, zF + doorT / 2); freezer.castShadow = true; g.add(freezer);
  const fh = mkHandle(0.62, false); fh.position.set(0, base + 0.53, zF + doorT); g.add(fh);
  [M.chrome, M.trim, M.doorGlass, M.shelfGlass, M.drawer].forEach((mm) => shellMats.add(mm));

  return {
    group: g, doorL, doorR, rightFrontGroup, rightFront, rightBack, cutGlow, interiorLight, fins, plate,
    shellMats: [...shellMats], edgeGroups, zEvap, bayTop, zBack, basePlate,
  };
}

// ---------- refrigerant loop + compressor + condenser ----------
export function buildLoop(tex, M, fr) {
  const { W, D, base } = FR;
  const g = new THREE.Group(); g.name = 'loop';
  const zB = fr.zBack, zEvap = fr.zEvap, zCond = zB - 0.032;

  // compressor (lathe "can") with a clipping window and glowing internals
  const comp = new THREE.Group(); const cpos = new V3(0.06, base + 0.012, zB + 0.125); comp.position.copy(cpos); g.add(comp);
  const prof = [[0, 0], [0.1, 0], [0.111, 0.012], [0.113, 0.05], [0.113, 0.14], [0.106, 0.175], [0.086, 0.196], [0.05, 0.208], [0, 0.212]].map(([r, y]) => new THREE.Vector2(r, y));
  const shell = new THREE.Mesh(new THREE.LatheGeometry(prof, 56), M.compShell); shell.castShadow = true; comp.add(shell);
  const clip = [new THREE.Plane(new V3(0, 0, 1), 0), new THREE.Plane(new V3(0, -1, 0), 0), new THREE.Plane(new V3(0, 1, 0), 0),
    new THREE.Plane(new V3(-1, 0, 0), 0), new THREE.Plane(new V3(1, 0, 0), 0)];
  M.compShell.clippingPlanes = clip; M.compShell.clipIntersection = true; M.compShell.clipShadows = true;
  const internals = new THREE.Group(); comp.add(internals);
  const winding = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.022, 14, 40), M.winding); winding.rotation.x = Math.PI / 2; winding.position.y = 0.075; internals.add(winding);
  const winding2 = winding.clone(); winding2.position.y = 0.12; internals.add(winding2);
  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.11, 24), M.galv); rotor.position.y = 0.1; internals.add(rotor);
  const cylBlock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.05), M.galv); cylBlock.position.set(0.0, 0.175, 0); internals.add(cylBlock);
  const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.05, 16), M.chrome); piston.rotation.z = Math.PI / 2; piston.position.set(0.02, 0.175, 0); internals.add(piston);
  const coreLight = new THREE.PointLight(0xff6a2a, 0, 0.9, 2); coreLight.position.set(0, 0.11, -0.05); comp.add(coreLight);
  const relay = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.04), M.trim); relay.position.set(0.14, 0.05, -0.02); comp.add(relay);
  // a small condenser fan beside the compressor
  const fan = new THREE.Group(); fan.position.set(-0.22, base + 0.14, zB + 0.12); g.add(fan);
  const fanRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.008, 10, 40), M.trim); fanRing.rotation.y = Math.PI / 2; fan.add(fanRing);
  const blades = new THREE.Group(); fan.add(blades);
  for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.075, 0.03), M.steelDark); b.position.y = 0.04; const p = new THREE.Group(); p.rotation.x = i * Math.PI * 2 / 5; b.rotation.y = 0.5; p.add(b); blades.add(p); }

  // the loop, section by section
  const sections = [];
  const out = new V3(cpos.x + 0.03, base + 0.2, cpos.z - 0.03);
  const discharge = smoothPath([out, new V3(out.x, base + 0.235, zB + 0.03), new V3(0.3, base + 0.25, zB - 0.02), new V3(0.33, base + 0.32, zCond), new V3(0.33, 0.4, zCond)]);
  const condenser = serpentine({ x0: 0.33, x1: -0.33, y0: 0.4, dy: 0.085, rows: 15, z: zCond });
  const cEnd = condenser[condenser.length - 1];
  const liquid = smoothPath([cEnd, new V3(-0.375, cEnd.y + 0.04, zCond), new V3(-0.38, 1.7, zCond + 0.01), new V3(-0.36, 1.74, zB + 0.03), new V3(-0.33, 1.71, zEvap), new V3(-0.3, 1.66, zEvap)]);
  const evaporator = serpentine({ x0: -0.3, x1: 0.3, y0: 1.66, dy: -0.08, rows: 9, z: zEvap });
  const eEnd = evaporator[evaporator.length - 1];
  const inlet = new V3(cpos.x + 0.112, base + 0.15, cpos.z + 0.005);
  const suction = smoothPath([eEnd, new V3(0.36, eEnd.y - 0.03, zEvap - 0.005), new V3(0.385, eEnd.y - 0.08, zEvap - 0.01), new V3(0.385, 0.42, zEvap - 0.01), new V3(0.31, fr.bayTop - 0.02, zEvap + 0.01), new V3(inlet.x + 0.03, inlet.y + 0.02, inlet.z), inlet]);
  const defs = [
    ['discharge', discharge, 0xff4a1c, 0.0065, false, [1.0, 0.95]],
    ['condenser', condenser, 0xff6a2a, 0.0065, false, [0.95, 0.55]],
    ['liquid', liquid, 0xffa83d, 0.0055, false, [0.5, 0.45]],
    ['evaporator', evaporator, 0x5fd8ff, 0.0075, true, [0.0, 0.08]],
    ['suction', suction, 0x4f8dff, 0.0065, false, [0.12, 0.22]],
  ];
  for (const [name, pts, col, r, frosty, temp] of defs) {
    const L = polyLength(pts);
    const mat = tubeMaterial(tex, col, L, 0xb8693d, frosty);
    const mesh = tubeFrom(pts, r, mat, name !== 'condenser' && name !== 'evaporator');
    g.add(mesh);
    sections.push({ name, pts, L, mat, mesh, temp, baseColor: new THREE.Color(col) });
  }
  // condenser cross-wires and mounting clips (wire-and-tube condenser)
  const wireGeo = new THREE.CylinderGeometry(0.0018, 0.0018, 1.32, 6);
  const wires = new THREE.InstancedMesh(wireGeo, M.galv, 31); const tmp = new THREE.Object3D();
  for (let i = 0; i < 31; i++) { tmp.position.set(-0.3 + i * 0.02, 1.0, zCond + 0.009); tmp.updateMatrix(); wires.setMatrixAt(i, tmp.matrix); }
  wires.castShadow = true; g.add(wires);
  for (const x of [-0.42, 0.42]) for (const y of [0.55, 1.45]) {
    const clipM = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.03), M.trim); clipM.position.set(x * 0.95, y, zB - 0.012); g.add(clipM);
  }
  // filter-drier on the liquid line
  const drier = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.07, 6, 14), M.winding); drier.position.set(-0.38, 1.62, zCond + 0.004); g.add(drier);

  // flow path for particles: all sections joined, plus a hidden hop through the compressor
  const flowPts = [], flowTemp = [], flowVisible = [];
  for (const s of sections) {
    s.pts.forEach((p, i) => { flowPts.push(p); flowTemp.push(THREE.MathUtils.lerp(s.temp[0], s.temp[1], i / (s.pts.length - 1))); flowVisible.push(1); });
  }
  flowPts.push(out.clone()); flowTemp.push(1); flowVisible.push(0);
  const cum = [0]; for (let i = 1; i < flowPts.length; i++) cum.push(cum[i - 1] + flowPts[i].distanceTo(flowPts[i - 1]));

  return { group: g, comp, cpos, clip, internals, piston, winding, coreLight, blades, sections, flow: { pts: flowPts, temp: flowTemp, vis: flowVisible, cum, L: cum[cum.length - 1] }, zCond };
}

// ---------- macro assembly: expansion valve + finned evaporator block ----------
export function buildMacro(tex, M) {
  const g = new THREE.Group(); g.name = 'macro';
  const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0035, 0.46, 0.15), M.fin, 64);
  const tmp = new THREE.Object3D();
  for (let i = 0; i < 64; i++) { tmp.position.set(-0.055 + i * 0.01, 0, 0); tmp.updateMatrix(); fins.setMatrixAt(i, tmp.matrix); }
  fins.castShadow = true; g.add(fins);
  const endPlate = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.49, 0.17), M.galv); endPlate.position.set(-0.075, 0, 0); g.add(endPlate);
  const rows = [-0.18, -0.06, 0.06, 0.18];
  const copper = new THREE.MeshPhysicalMaterial({ color: 0xb8693d, metalness: 1, roughness: 0.3, clearcoat: 0.4 });
  const frostCu = new THREE.MeshPhysicalMaterial({ color: 0xc3cfd6, metalness: 0.7, roughness: 0.45, map: tex.frost, emissive: 0x5fd8ff, emissiveIntensity: 0 });
  for (const y of rows) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.68, 14), frostCu); t.rotation.z = Math.PI / 2; t.position.set(0.25, y, 0); g.add(t);
  }
  for (const [ya, yb] of [[-0.18, -0.06], [0.06, 0.18]]) {
    const u = new THREE.Mesh(new THREE.TorusGeometry((yb - ya) / 2, 0.012, 12, 24, Math.PI), frostCu);
    u.rotation.z = Math.PI / 2; u.position.set(-0.09, (ya + yb) / 2, 0); g.add(u);
  }
  // expansion valve (brass) with a steel bonnet
  const valve = new THREE.Group(); valve.position.set(-0.36, 0.06, 0.05); g.add(valve);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.11, 6), M.brass); body.rotation.y = Math.PI / 6; valve.add(body);
  for (const s of [-1, 1]) {
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 6), M.brass); nut.rotation.z = Math.PI / 2; nut.position.x = s * 0.065; valve.add(nut);
  }
  const bonnet = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.016, 40), M.chrome); bonnet.position.y = 0.072; valve.add(bonnet);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.05, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.chrome); dome.scale.y = 0.35; dome.position.y = 0.08; valve.add(dome);
  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.05, 6), M.brass); bottom.position.y = -0.075; valve.add(bottom);
  // inlet (warm liquid) and outlet (cold) pipes, plus the thin equaliser and sensing lines
  const inletMat = tubeMaterial(tex, 0xffa83d, 0.7);
  const inlet = tubeFrom([new V3(-1.1, 0.06, 0.05), new V3(-0.75, 0.06, 0.05), new V3(-0.45, 0.06, 0.05)], 0.02, inletMat, false); g.add(inlet);
  const outletMat = tubeMaterial(tex, 0x5fd8ff, 0.3, 0xb8693d, true);
  const outlet = tubeFrom([new V3(-0.3, 0.06, 0.05), new V3(-0.2, 0.06, 0.04), new V3(-0.1, 0.06, 0.0), new V3(-0.06, 0.06, 0.0)], 0.016, outletMat); g.add(outlet);
  const eq = tubeFrom(smoothPath([new V3(-0.36, 0.09, 0.05), new V3(-0.36, 0.2, 0.06), new V3(-0.3, 0.27, 0.07), new V3(-0.12, 0.28, 0.06), new V3(-0.07, 0.24, 0.05)]), 0.006, copper); g.add(eq);
  const sens = tubeFrom(smoothPath([new V3(-0.36, -0.1, 0.05), new V3(-0.4, -0.2, 0.06), new V3(-0.3, -0.27, 0.07), new V3(-0.12, -0.27, 0.06), new V3(-0.07, -0.22, 0.05)]), 0.005, copper); g.add(sens);
  return { group: g, fins, valve, inletMat, outletMat, frostCu };
}

// ---------- point clouds (mist, heat shimmer, frost sparkles, airflow) ----------
export class Cloud {
  constructor(count, tex, { additive = true, depthTest = true } = {}) {
    this.count = count;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 3); this.col = new Float32Array(count * 3);
    this.size = new Float32Array(count); this.alpha = new Float32Array(count);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.uniforms = { map: { value: tex }, uScale: { value: 1000 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec3 aColor; attribute float aSize; attribute float aAlpha; uniform float uScale;
        varying vec3 vC; varying float vA;
        void main(){ vC=aColor; vA=aAlpha; vec4 mv=modelViewMatrix*vec4(position,1.0);
          gl_PointSize = aSize * uScale / max(0.05,-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
        void main(){ float a=texture2D(map,gl_PointCoord).a*vA; if(a<0.003) discard; gl_FragColor=vec4(vC*a,a); }`,
    });
    this.points = new THREE.Points(geo, mat); this.points.frustumCulled = false;
  }
  set(i, x, y, z, size, alpha, c) {
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.size[i] = size; this.alpha[i] = alpha;
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b;
  }
  commit() { const a = this.points.geometry.attributes; a.position.needsUpdate = a.aColor.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = true; }
}
