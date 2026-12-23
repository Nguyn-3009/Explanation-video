// The fridge body: layered walls (steel skin / foam / liner) with a stepped cutaway on the right side,
// French doors, freezer drawer, interior fittings and food. Metres, floor y = 0, front faces +z.
import * as THREE from 'three';
import { v, ghostMaterial } from './studio.js';
import { add, box, cyl, roundPoly, pipe, shapeOf, rrect, extrude, lathe, instanced, bolt } from './geo.js';

export const F = { W: 0.9, D: 0.68, H: 1.8, y0: 0.055, tw: 0.055, div: 0.635, bayD: 0.27, bayTop: 0.4 };

export function buildFridge(M) {
  const { W, D, H, y0, tw, div, bayD, bayTop } = F;
  const g = new THREE.Group(), body = new THREE.Group(), front = new THREE.Group(); g.add(body, front);
  const zF = D / 2, zB = -D / 2, top = y0 + H, xi = W / 2 - tw, S = 0.004;

  // ---- side walls as real sandwiches. Shape x = -z(world), extruded along +x.
  const cutLine = roundPoly([[zF, top - 0.045], [zF - 0.05, top - 0.045], [-0.13, top - 0.17], [-0.13, 0.5], [0.05, 0.42], [0.12, 0.2], [zF, 0.16]], 0.06);
  const toShape = (p) => p.map(([z, y]) => [-z, y]);
  const keep = [[zF, top], [zB, top], [zB, y0], [zF, y0], ...cutLine.slice().reverse()];
  const gone = [...cutLine];
  const sandwich = (parent, pts, side) => {
    const sh = shapeOf(toShape(pts));
    const layer = (mat, t, x) => { const m = add(parent, extrude(sh, t).rotateY(Math.PI / 2), mat, x, 0, 0); return m; };
    if (side > 0) return [layer(M.liner, S, xi), layer(M.foam, tw - 2 * S, xi + S), layer(M.graphite, S, W / 2 - S)];
    return [layer(M.graphite, S, -W / 2), layer(M.foam, tw - 2 * S, -W / 2 + S), layer(M.liner, S, -xi - S)];
  };
  const wallR = new THREE.Group(), panel = new THREE.Group(), wallL = new THREE.Group(); body.add(wallR, wallL); front.add(panel);
  sandwich(wallR, keep, 1); sandwich(panel, gone, 1);
  sandwich(wallL, [[zF, top], [zB, top], [zB, y0], [zF, y0]], -1);
  // glowing outline of the cut
  const cutG = new THREE.Group(); wallR.add(cutG);
  for (const [x, r] of [[xi + 0.002, 0.0035], [W / 2 - 0.002, 0.0016]]) pipe(cutG, cutLine.map(([z, y]) => v(x, y, z)), r, M.cut, { radial: 8 }).castShadow = false;

  // ---- top, floor, divider, back
  const iw = 2 * xi, shell = new THREE.Group(); body.add(shell);
  add(shell, box(W, S, D, 0.002), M.graphite, 0, top, 0);
  add(shell, new THREE.BoxGeometry(iw, tw - S, D - 0.004), M.foam, 0, top - tw / 2, 0);
  add(shell, box(iw, S, D, 0.001), M.liner, 0, top - tw, 0);
  const frame = (y, h) => add(shell, box(iw, h, 0.012, 0.003), M.galvDark, 0, y, zF - 0.005);
  frame(top - tw / 2, tw); frame(div - 0.03, 0.06); frame(y0 + 0.03, 0.06);
  add(shell, box(iw, 0.052, D - 0.07, 0.004), M.liner, 0, div - 0.03, 0.02);                      // fridge / freezer divider
  add(shell, box(iw, 0.05, D - bayD - 0.03, 0.004), M.liner, 0, y0 + 0.028, bayD / 2);              // freezer floor
  add(shell, new THREE.BoxGeometry(iw, top - bayTop - 0.02, 0.012), M.liner, 0, (top + bayTop) / 2, zB + 0.05); // back liner
  add(shell, box(iw, 0.02, bayD, 0.003), M.liner, 0, bayTop + 0.035, zB + bayD / 2);
  add(shell, box(iw, bayTop - y0 + 0.04, 0.02, 0.003), M.liner, 0, (bayTop + y0) / 2 + 0.02, zB + bayD + 0.012);
  // molded liner detail: shelf rails on the left wall, rounded inner corner posts
  for (const y of [0.97, 1.21, 1.45]) add(shell, box(0.014, 0.012, 0.44, 0.004), M.liner, -xi + 0.007, y - 0.012, 0.03);
  const corner = (x, s) => { const c = add(shell, new THREE.CylinderGeometry(0.05, 0.05, top - tw - div, 24, 1, true, s > 0 ? Math.PI / 2 : Math.PI, Math.PI / 2), M.linerIn, x - s * 0.05, (top - tw + div) / 2, zB + 0.106, false); return c; };
  M.linerIn = M.liner.clone(); M.linerIn.side = THREE.BackSide; corner(-xi, -1);

  // ---- back of the cabinet: galvanised panel in a folded frame, open machine bay below
  const back = new THREE.Group(); body.add(back);
  add(back, box(iw + 0.05, top - bayTop - 0.03, 0.006, 0.002), M.backPanel, 0, (top + bayTop) / 2, zB + 0.012);
  for (const s of [-1, 1]) {
    add(back, box(0.03, H - 0.01, 0.022, 0.004), M.galv, s * (W / 2 - 0.018), y0 + H / 2, zB + 0.004);
    add(back, box(0.004, H - 0.02, 0.03, 0.001), M.galv, s * (W / 2 - 0.036), y0 + H / 2, zB + 0.008);
    add(back, box(0.006, bayTop - y0, bayD - 0.01, 0.002), M.galvDark, s * (xi + 0.002), (bayTop + y0) / 2, zB + bayD / 2);
    for (const y of [0.1, 0.72, 1.3, top - 0.06]) bolt(back, M, s * (W / 2 - 0.018), y, zB - 0.007, '-z', 0.006);
  }
  add(back, box(W - 0.02, 0.035, 0.022, 0.004), M.galv, 0, top - 0.02, zB + 0.004);
  add(back, box(iw, 0.03, 0.05, 0.004), M.galvDark, 0, bayTop + 0.01, zB + 0.03);
  add(back, box(iw, bayTop - y0, 0.006, 0.002), M.galvDark, 0, (bayTop + y0) / 2, zB + bayD - 0.006);
  add(back, box(W - 0.03, 0.01, bayD, 0.003), M.galvDark, 0, y0 + 0.008, zB + bayD / 2);          // base plate with folded lip
  add(back, box(W - 0.02, 0.034, 0.008, 0.003), M.galv, 0, y0 + 0.02, zB + 0.002);
  for (const x of [-0.34, -0.1, 0.12, 0.36]) bolt(back, M, x, y0 + 0.02, zB - 0.003, '-z', 0.006);

  for (const [x, z] of [[-1, 1], [-1, -1], [1, -1]]) add(x < 0 ? wallL : wallR, cyl(0.0045, H, 12), M.handle, x * (W / 2 - 0.001), y0 + H / 2, z * (D / 2 - 0.001));   // rounded corners that catch the rim light
  // ---- feet, toe grille, hinge caps
  for (const x of [-1, 1]) for (const z of [-1, 1]) { add(body, lathe([[0, 0], [0.03, 0], [0.032, 0.008], [0.026, 0.016], [0.014, 0.018], [0.014, 0.06]], 32), M.rubber, x * (W / 2 - 0.07), 0, z * (D / 2 - 0.06)); }
  const grille = new THREE.Group(); body.add(grille);
  add(grille, box(W - 0.14, 0.04, 0.03, 0.006), M.black, 0, 0.05, zF + 0.035);
  for (const x of [-1, 1]) add(grille, box(0.07, 0.045, 0.06, 0.01), M.black, x * (W / 2 - 0.05), 0.045, zF + 0.035);
  for (const x of [-1, 1]) { const h = add(body, box(0.11, 0.022, 0.09, 0.008), M.black, x * (W / 2 - 0.07), top + 0.013, zF - 0.02); h.userData.hinge = x; }

  // ---- interior fittings
  const inside = new THREE.Group(); g.add(inside);
  const shelfD = 0.46, zs = 0.045;
  for (const y of [0.97, 1.21, 1.45]) {
    add(inside, box(iw - 0.012, 0.006, shelfD, 0.002), M.glass, 0, y, zs, false);
    add(inside, box(iw - 0.012, 0.016, 0.012, 0.004), M.chrome, 0, y, zs + shelfD / 2);
    add(inside, box(iw - 0.012, 0.012, 0.01, 0.003), M.chrome, 0, y + 0.002, zs - shelfD / 2);
    add(inside, box(0.006, 0.009, shelfD, 0.002), M.glassEdge, iw / 2 - 0.01, y, zs, false);
  }
  const bin = (w, h, d, x, y, z) => {                         // clear drawer: thin walls, ribs, steel trim, grip
    const b = new THREE.Group(); b.position.set(x, y, z); inside.add(b); const t = 0.004;
    add(b, box(w, t, d, 0.002), M.glass, 0, t / 2, 0, false);
    for (const s of [-1, 1]) { add(b, box(t, h, d, 0.002), M.glass, s * w / 2, h / 2, 0, false); add(b, box(0.007, 0.007, d, 0.003), M.glassEdge, s * w / 2, h, 0, false); add(b, box(0.006, h, 0.006, 0.003), M.glassEdge, s * w / 2, h / 2, d / 2, false); add(b, box(0.005, 0.005, d, 0.002), M.glassEdge, s * w / 2, 0.003, 0, false); }
    add(b, box(w, h, t, 0.002), M.glass, 0, h / 2, d / 2, false); add(b, box(w, h * 0.96, t, 0.002), M.glass, 0, h / 2, -d / 2, false);
    add(b, box(w + 0.004, 0.02, 0.012, 0.004), M.chrome, 0, h - 0.008, d / 2 + 0.003);
    add(b, box(w * 0.45, 0.01, 0.02, 0.004), M.glassEdge, 0, h - 0.045, d / 2 + 0.008, false);
    add(b, box(w, 0.005, 0.005, 0.002), M.glassEdge, 0, 0.004, d / 2, false);
    for (let i = 0; i < 7; i++) add(b, box(0.004, 0.004, d * 0.8, 0.002), M.glassEdge, (i - 3) * w / 8, 0.007, 0, false);
    return b;
  };
  add(inside, box(iw - 0.012, 0.007, 0.46, 0.002), M.glass, 0, 0.885, 0.045, false); add(inside, box(iw - 0.012, 0.014, 0.012, 0.004), M.chrome, 0, 0.885, 0.275);
  bin(iw / 2 - 0.02, 0.2, 0.43, -iw / 4, div + 0.006, 0.05); bin(iw / 2 - 0.02, 0.2, 0.43, iw / 4, div + 0.006, 0.05);
  bin(iw - 0.04, 0.17, 0.4, 0, y0 + 0.06, 0.08); bin(iw - 0.04, 0.17, 0.5, 0, y0 + 0.335, 0.05);
  // lamp + rear air duct with vents
  add(inside, box(0.34, 0.01, 0.07, 0.004), M.led, 0.04, top - tw - 0.008, 0.12, false);
  const duct = add(inside, box(iw - 0.1, 0.085, 0.05, 0.012), M.galv, 0, top - tw - 0.047, zB + 0.085);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) add(inside, box(0.05, 0.008, 0.004, 0.002), M.rubber, -0.06 + i * 0.06, top - tw - 0.036 - r * 0.018, zB + 0.111, false);

  // ---- food (kept left so the coil stays visible)
  const food = new THREE.Group(); inside.add(food);
  const mat = (color, rough = 0.5, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, ...o });
  const shine = { clearcoat: 0.6, clearcoatRoughness: 0.25 };
  const bottle = (x, y, z, s, body, cap, label) => {
    const b = new THREE.Group(); b.position.set(x, y, z); b.scale.setScalar(s); food.add(b);
    add(b, lathe([[0, 0], [0.036, 0], [0.04, 0.005], [0.04, 0.12], [0.036, 0.145], [0.02, 0.178], [0.017, 0.19], [0.017, 0.2], [0, 0.2]], 40), body);
    add(b, cyl(0.02, 0.018, 28), cap, 0, 0.205, 0); if (label) add(b, new THREE.CylinderGeometry(0.0406, 0.0406, 0.055, 40, 1, true), label, 0, 0.07, 0); return b;
  };
  const milk = mat(0xf7f9fb, 0.3, shine), blue = mat(0x2f7fd0, 0.4, shine), red = mat(0xc4352c, 0.32, shine), green = mat(0x5f9a3c, 0.5, shine), orange = mat(0xe58a2a, 0.42, shine), cream = mat(0xe9dcc0, 0.6);
  bottle(0.17, 0.976, 0.13, 1.0, milk, blue, blue); bottle(0.275, 0.976, 0.16, 0.98, milk, blue, blue); bottle(-0.31, 0.976, 0.17, 0.95, orange, green);
  bottle(-0.31, 1.216, 0.15, 0.95, orange, green); bottle(-0.22, 1.216, 0.1, 0.82, red, mat(0xe8e8e8), cream);
  const jar = (x, y, z, c) => { add(food, lathe([[0, 0], [0.034, 0], [0.037, 0.005], [0.037, 0.07], [0.03, 0.082], [0, 0.082]], 36), c, x, y, z); add(food, cyl(0.033, 0.016, 36), M.brass, x, y + 0.09, z); };
  jar(-0.32, 1.456, 0.14, red); jar(-0.235, 1.456, 0.11, orange); jar(-0.15, 1.456, 0.15, green);
  const fruit = lathe([[0.004, 0.066], [0.016, 0.072], [0.031, 0.062], [0.037, 0.04], [0.031, 0.014], [0.016, 0.002], [0, 0.004]], 32);
  instanced(food, fruit, red, [[-0.3, div + 0.014, 0.2], [-0.215, div + 0.014, 0.21, 0.1], [-0.255, div + 0.014, 0.12, 0, 1], [-0.17, div + 0.014, 0.13]]);
  instanced(food, fruit, orange, [[0.1, div + 0.014, 0.2], [0.185, div + 0.014, 0.21], [0.27, div + 0.014, 0.19], [0.14, div + 0.014, 0.11], [0.225, div + 0.014, 0.12]]);
  instanced(food, fruit, green, [[0.185, div + 0.076, 0.16], [-0.235, div + 0.076, 0.165]]);
  add(food, box(0.17, 0.05, 0.1, 0.012), cream, -0.05, 0.978 + 0.022, 0.16); 
  instanced(food, new THREE.SphereGeometry(0.02, 20, 14).scale(1, 1.2, 1), mat(0xe2b48a, 0.55), [0, 1, 2, 3].flatMap((i) => [[-0.11 + i * 0.04, 1.03, 0.14], [-0.11 + i * 0.04, 1.03, 0.18]]));

  // ---- doors: bevelled slabs, the right one with a real window
  const doorT = 0.062, gap = 0.005, dy0 = div + 0.004, dh = top - dy0 + 0.004, dw = W / 2 - gap / 2;
  const gaskets = [], binsX = [];
  const slab = (w, h, mat, hole) => { const s = shapeOf(rrect(w, h, 0.007), hole ? [hole] : []); const grp = new THREE.Group(); add(grp, extrude(s, doorT, 0.005), mat); const gk = add(grp, box(w - 0.02, h - 0.02, 0.008, 0.003), M.rubber, 0, 0, -0.003); gk.visible = !hole; if (!hole) gaskets.push(gk); return grp; };
  const bow = (len, mat = M.handle, side = 0) => {        // side -1 / 1: only the left / right half, for the cut drawer                     // wide flat handle that arcs away from the door
    const o = [], n = 72, prof = (u) => 0.014 + 0.05 * Math.pow(Math.sin(Math.PI * u), 0.62);
    for (let i = 0; i <= n; i++) o.push([(i / n - 0.5) * len, prof(i / n)]);
    for (let i = n; i >= 0; i--) o.push([(i / n - 0.5) * len * 0.965, Math.max(0, prof(i / n) - 0.016)]);
    const h = n / 2, top_ = o.slice(0, n + 1), under = o.slice(n + 1);
    const pts = side < 0 ? [[-len / 2, 0], ...top_.slice(0, h + 1), ...under.slice(h)] : side > 0 ? [...top_.slice(h), [len / 2, 0], ...under.slice(0, h + 1)] : [[-len / 2, 0], ...top_, [len / 2, 0], ...under];
    const geo = extrude(shapeOf(pts), 0.03, 0.004).translate(0, 0, -0.015);
    return add(new THREE.Group(), geo, mat);
  };
  const hang = (parent, len, x, y, vertical, side) => { const h = bow(len, M.handle, side); h.rotation.set(Math.PI / 2, 0, 0); const p = new THREE.Group(); p.add(h); p.position.set(x, y, doorT); if (vertical) p.rotation.z = Math.PI / 2; parent.add(p); return p; };
  const doorL = new THREE.Group(); doorL.position.set(-W / 2, dy0 + dh / 2, zF + 0.008); g.add(doorL);
  const dl = slab(dw, dh, M.steelL); dl.position.x = dw / 2; doorL.add(dl); hang(doorL, 0.86, dw - 0.045, 0.0, true);
  const doorR = new THREE.Group(); doorR.position.set(W / 2, dy0 + dh / 2, zF + 0.008); front.add(doorR);
  const wx = 0.035, wy = 0.02, ww = 0.27, wh = 0.86, hole = rrect(ww, wh, 0.012, wx, wy).reverse();
  const dr = slab(dw, dh, M.steelR, hole); dr.position.x = -dw / 2; doorR.add(dr); hang(doorR, 0.86, -dw + 0.045, 0.0, true);
  const ring = extrude(shapeOf(rrect(ww + 0.004, wh + 0.004, 0.012, wx, wy), [rrect(ww - 0.05, wh - 0.05, 0.008, wx, wy).reverse()]), 0.01, 0.0015); const ringMesh = add(dr, ring, M.glossBlack, 0, 0, doorT - 0.007);
  add(dr, box(ww - 0.04, wh - 0.04, 0.004, 0.002), M.doorGlass, wx, wy, doorT - 0.006, false);
  // freezer drawer front, whole and as two halves (the halves stand in once the cutaway starts)
  const fh = div - 0.006 - (y0 + 0.028), fy = y0 + 0.028 + fh / 2;
  const drawer = new THREE.Group(); drawer.position.set(0, fy, zF + 0.008); g.add(drawer);
  drawer.add(slab(W, fh, M.steelD)); hang(drawer, 0.74, 0, fh / 2 - 0.065, false);
  const half = new THREE.Group(); half.position.copy(drawer.position); g.add(half);
  const hl = slab(W / 2, fh, M.steelD); hl.position.x = -W / 4; half.add(hl);
  const hh = hang(half, 0.74, 0, fh / 2 - 0.065, false, -1);
  const halfR = new THREE.Group(); halfR.position.copy(drawer.position); front.add(halfR);
  const hr = slab(W / 2, fh, M.steelD); hr.position.x = W / 4; halfR.add(hr); hang(halfR, 0.74, 0, fh / 2 - 0.065, false, 1);

  const lamp = new THREE.PointLight(0xdcefff, 0, 2.2, 1.6); lamp.position.set(0.05, top - tw - 0.09, 0.12); g.add(lamp);
  const cold = new THREE.PointLight(0x4fb4ff, 0, 0.9, 1.6); cold.position.set(0.02, 1.86, -0.1); g.add(cold);

  // x-ray shell for the last stage
  const ghost = new THREE.Group(), gm = ghostMaterial(); g.add(ghost); ghost.visible = false;
  add(ghost, box(W, H, D, 0.02, 4), gm, 0, y0 + H / 2, 0, false).renderOrder = 4;
  add(ghost, box(iw, top - tw - div, D - 0.1, 0.05, 5), gm, 0, (top - tw + div) / 2, 0.03, false).renderOrder = 4;
  add(ghost, box(iw, div - 0.06 - bayTop, D - 0.1, 0.03, 4), gm, 0, (div - 0.06 + bayTop) / 2, 0.03, false).renderOrder = 4;
  const edgeM = new THREE.LineBasicMaterial({ color: 0x6fc4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D)), edgeM); e.position.y = y0 + H / 2; ghost.add(e);

  return { gaskets, hinges: body.children.filter((o) => o.userData.hinge), ring: ringMesh, g, body, wallL, wallR, panel, shell, back, grille, inside, food, duct, front, doorL, doorR, drawer, half, halfR, lamp, cold, ghost, gm, edgeM, cutG, zF, zB, top, xi };
}
