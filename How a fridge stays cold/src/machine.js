// The sealed refrigerant loop: compressor -> condenser (back) -> valve -> evaporator (inside) -> compressor,
// and the valve + evaporator close-up. Every pipe really connects.
import * as THREE from 'three';
import { v, flowMaterial, hash, rng, wisp } from './studio.js';
import { add, box, cyl, hex, lathe, pipe, pipePath, serpentine, shapeOf, rrect, extrude, instanced, bolt } from './geo.js';
import { F } from './fridge.js';

const HOT = 0xff4a14, WARM = 0xff8a3a, COLD = 0x3fb6ff, ICE = 0x7fd6ff;

// rounded pot with a cut-out window. The window is cut in the shader so it can open smoothly.
function cutShell(M, inner) {
  const m = M.black.clone(); m.side = inner ? THREE.BackSide : THREE.FrontSide;
  if (!inner) { m.color.set(0x23282e); m.metalness = 0.7; m.roughness = 0.34; m.clearcoat = 0.7; m.clearcoatRoughness = 0.18; } else { m.color.set(0x15181c); m.roughness = 0.6; }
  const u = { uOpen: { value: 0 }, uGlow: { value: 0 } }; m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform float uOpen,uGlow; float rimW;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 w=vec2(atan(vO.x-.004,-vO.z)*.125+.012, vO.y-.142); vec2 hs=vec2(.066,.083)*uOpen; float rr=min(.034,min(hs.x,hs.y));
        vec2 qd=abs(w)-hs+rr; float sd=length(max(qd,0.))+min(max(qd.x,qd.y),0.)-rr; rimW=0.;
        if(uOpen>.01){ if(sd<0.) discard; rimW=1.-smoothstep(.0045,.0055,sd); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.42,.26),rimW); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=vec3(1.,.36,.12)*rimW*(.12+uGlow*.5);');
  };
  m.customProgramCacheKey = () => 'cut' + inner; return m;
}

export function buildCompressor(M) {
  const g = new THREE.Group();
  const prof = [[0, 0.018], [0.07, 0.018], [0.1, 0.026], [0.119, 0.045], [0.126, 0.075], [0.1275, 0.112], [0.1275, 0.12], [0.134, 0.121], [0.1345, 0.128], [0.1275, 0.129], [0.127, 0.15], [0.122, 0.182], [0.108, 0.211], [0.085, 0.231], [0.05, 0.243], [0, 0.247]];
  const smooth = []; const c = new THREE.CatmullRomCurve3(prof.map(([r, y]) => v(r, y, 0)), false, 'centripetal');
  for (let i = 0; i <= 90; i++) { const p = c.getPoint(i / 90); smooth.push([Math.max(0, p.x), p.y]); }
  const outM = cutShell(M, false), inM = cutShell(M, true);
  const can = new THREE.Group(); can.scale.set(1.12, 1, 0.96); g.add(can);
  add(can, lathe(smooth, 96), outM); add(can, lathe(smooth.map(([r, y]) => [Math.max(0, r - 0.005), 0.13 + (y - 0.13) * 0.965]), 96), inM, 0, 0, 0, false);
  add(g, box(0.05, 0.012, 0.03, 0.004), M.black, 0, 0.25, 0); add(g, cyl(0.007, 0.018), M.black, -0.014, 0.256, 0); add(g, cyl(0.007, 0.018), M.black, 0.014, 0.256, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {        // feet: bracket, rubber grommet, bolt
    add(g, box(0.055, 0.006, 0.045, 0.003), M.black, x * 0.125, 0.026, z * 0.085);
    add(g, lathe([[0.006, 0], [0.018, 0], [0.018, 0.009], [0.012, 0.012], [0.018, 0.015], [0.018, 0.023], [0.006, 0.023]], 28), M.rubber, x * 0.138, 0, z * 0.09);
    bolt(g, M, x * 0.138, 0.029, z * 0.09, 'y', 0.009);
  }
  // relay box on the left, wiring
  add(g, box(0.05, 0.07, 0.06, 0.006), M.black, 0.158, 0.09, -0.03); add(g, box(0.024, 0.026, 0.012, 0.003), M.galv, 0.158, 0.072, -0.064); bolt(g, M, 0.158, 0.073, -0.07, '-z', 0.004);

  // internals: laminated stator with copper windings, crank, cylinder and piston, hot discharge loop
  const inn = new THREE.Group(); g.add(inn);
  const wind = flowMaterial({ base: 0xc97a48, a: 0xff5a1c, b: 0xff7a2c, pulses: 2, core: 0.8, rough: 0.36 });
  add(inn, cyl(0.088, 0.05, 56), M.lamin, 0, 0.083, 0); add(inn, cyl(0.09, 0.004, 56), M.galv, 0, 0.109, 0);
  for (let k = 0; k < 4; k++) for (let j = 0; j < 5; j++) { const t = add(inn, new THREE.TorusGeometry(0.048 + j * 0.0072, 0.0042, 10, 64), wind, 0, 0.114 + k * 0.0065 - Math.abs(j - 2) * 0.0016, 0); t.rotation.x = Math.PI / 2; }
  add(inn, cyl(0.013, 0.12, 28), M.chrome, 0, 0.13, 0); const crank = new THREE.Group(); inn.add(crank); crank.position.y = 0.163;
  add(crank, cyl(0.027, 0.011, 36), M.chrome); add(crank, cyl(0.009, 0.03, 20), M.chrome, 0.014, 0.016, 0);
  add(inn, box(0.066, 0.05, 0.055, 0.008), M.galv, -0.05, 0.184, -0.028);                     // cylinder block
  const cyM = M.glass.clone(); cyM.opacity = 0.3; const bore = add(inn, new THREE.CylinderGeometry(0.0225, 0.0225, 0.058, 36, 1, true), cyM, 0.018, 0.184, -0.056, false); bore.rotation.z = Math.PI / 2;
  for (const x of [-0.012, 0.048]) { const r = add(inn, new THREE.TorusGeometry(0.0235, 0.003, 10, 36), M.brass, x, 0.184, -0.056); r.rotation.y = Math.PI / 2; }
  const piston = new THREE.Group(); piston.position.set(0.03, 0.184, -0.056); inn.add(piston);
  const pc = add(piston, cyl(0.0205, 0.016, 36), M.chrome); pc.rotation.z = Math.PI / 2; const rod = add(piston, cyl(0.0055, 0.05, 16), M.chrome, 0.03, 0, 0); rod.rotation.z = Math.PI / 2;
  const gasM = new THREE.MeshBasicMaterial({ color: 0xff6a20, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  const gas = add(inn, cyl(0.0195, 1, 30), gasM, 0, 0.184, -0.056, false); gas.rotation.z = Math.PI / 2;
  const hotM = flowMaterial({ a: 0xff3c10, b: 0xffa040, pulses: 3, core: 1.1 });
  pipe(inn, pipePath([v(-0.014, 0.184, -0.075), v(-0.034, 0.184, -0.098), v(-0.034, 0.07, -0.104), v(-0.062, 0.07, -0.098), v(-0.062, 0.215, -0.08), v(-0.10, 0.215, -0.04), v(-0.12, 0.2, -0.03)], 0.02), 0.0062, hotM);
  const light = new THREE.PointLight(0xff6a28, 0, 0.75, 1.7); light.position.set(0.0, 0.16, -0.12); g.add(light);
  return { g, outM, inM, inn, wind, crank, piston, gas, gasM, hotM, light };
}

// Thermostatic valve; outlet on +x, inlet on -x. Unit scale is the close-up size.
export function buildValve(M) {
  const g = new THREE.Group();
  const alongX = (geo, m, x, y = 0) => { const o = add(g, geo, m, x, y, 0); o.rotation.z = Math.PI / 2; return o; };
  add(g, box(0.078, 0.15, 0.078, 0.012, 4), M.brass, 0, 0, 0);
  add(g, box(0.05, 0.11, 0.0815, 0.006, 3), M.brass, 0, 0, 0);
  // inlet side: threaded neck, big flare nut, collar
  alongX(cyl(0.031, 0.05), M.brass, -0.06); for (let i = 0; i < 5; i++) { const t = add(g, new THREE.TorusGeometry(0.031, 0.0022, 8, 44), M.brass, -0.047 - i * 0.0058, 0, 0); t.rotation.y = Math.PI / 2; }
  alongX(hex(0.056, 0.062, 0.006), M.brass, -0.108); alongX(cyl(0.041, 0.018, 48, 0.047), M.brass, -0.147);
  // outlet spigot
  alongX(cyl(0.034, 0.03), M.brass, 0.05); alongX(cyl(0.029, 0.03), M.brass, 0.07);
  // power head: steel neck, wide diaphragm disc, capillary boss
  add(g, cyl(0.024, 0.035), M.brass, 0, 0.085, 0); add(g, hex(0.034, 0.02, 0.003), M.brass, 0, 0.082, 0);
  add(g, lathe([[0, 0], [0.03, 0], [0.036, 0.006], [0.074, 0.012], [0.083, 0.0165], [0.083, 0.0215], [0.076, 0.026], [0.05, 0.034], [0.024, 0.038], [0.02, 0.04], [0.02, 0.062], [0.011, 0.066], [0, 0.066]], 80), M.chrome, 0, 0.1, 0);
  // bottom: adjusting stem cap and equaliser elbow
  add(g, hex(0.043, 0.036, 0.005), M.brass, 0, -0.09, 0); add(g, cyl(0.03, 0.02), M.brass, 0, -0.115, 0); add(g, hex(0.024, 0.026, 0.003), M.brass, 0, -0.136, 0);
  return g;
}

export function buildLoop(M) {
  const g = new THREE.Group(), back = new THREE.Group(), cold = new THREE.Group(); g.add(back, cold);
  const zB = -F.D / 2, zC = zB - 0.034, zE = zB + 0.092;
  const comp = buildCompressor(M); comp.g.position.set(0.1, F.y0 + 0.014, zB + 0.128); back.add(comp.g); const cp = comp.g.position;
  const m = {
    discharge: flowMaterial({ a: HOT, b: HOT, pulses: 4 }), condenser: flowMaterial({ a: HOT, b: 0xff9a4a, pulses: 22 }),
    liquid: flowMaterial({ a: 0xff9a4a, b: 0xffb060, pulses: 5 }), feed: flowMaterial({ base: 0xc9d6de, metal: 0.7, rough: 0.5, a: COLD, b: COLD, pulses: 2 }),
    evap: flowMaterial({ base: 0xccd8e0, metal: 0.75, rough: 0.45, a: 0x2f9dff, b: ICE, pulses: 16 }), suction: flowMaterial({ base: 0x7f9fb8, metal: 0.8, rough: 0.35, a: 0x4fb0ff, b: 0x3a86e0, pulses: 7 }),
  };
  const L = {};
  // hot gas out of the pump, round to the coil
  L.discharge = pipe(back, pipePath([v(cp.x - 0.12, cp.y + 0.2, cp.z - 0.03), v(cp.x - 0.18, cp.y + 0.2, cp.z - 0.06), v(cp.x - 0.18, cp.y + 0.2, zB - 0.006), v(cp.x - 0.18, 0.385, zB - 0.02), v(-0.2, 0.41, zC), v(-0.352, 0.41, zC), v(-0.352, 0.47, zC), v(-0.3, 0.47, zC)], 0.035), 0.0085, m.discharge);
  add(back, cyl(0.013, 0.022), M.galv, cp.x - 0.128, cp.y + 0.2, cp.z - 0.034).rotation.z = Math.PI / 2;
  const cPts = serpentine(-0.3, 0.3, 0.47, 0.074, 10, zC);
  L.condenser = pipe(back, cPts, 0.0088, m.condenser);
  const wires = []; for (let i = 0; i < 52; i++) { const x = -0.281 + i * 0.01102; wires.push([x, 0.803, zC + 0.0092]); wires.push([x, 0.803, zC - 0.0092]); }
  instanced(back, cyl(0.0016, 0.735, 6), M.wire, wires);
  for (const x of [-1, 1]) for (const y of [0.62, 1.0]) {      // coil hangers
    add(back, box(0.1, 0.03, 0.006, 0.002), M.black, x * 0.378, y, zC + 0.016); add(back, box(0.03, 0.036, 0.024, 0.004), M.black, x * 0.408, y, zC + 0.026); add(back, box(0.016, 0.022, 0.026, 0.003), M.black, x * 0.327, y, zC + 0.008);
    bolt(back, M, x * 0.408, y, zC + 0.012, '-z', 0.007);
  }
  // liquid line, filter-drier, valve
  const vx = -0.33, vy = 1.4, cy = 0.47 + 0.074 * 9;
  L.liquid = pipe(back, pipePath([v(-0.3, cy, zC), v(-0.36, cy, zC), v(-0.36, 1.31, zC), v(-0.41, 1.31, zC), v(-0.41, vy, zC), v(vx - 0.04, vy, zC)], 0.022), 0.006, m.liquid);
  const dr = new THREE.Group(); dr.position.set(-0.36, 1.215, zC); back.add(dr); add(dr, lathe([[0.006, -0.062], [0.008, -0.05], [0.016, -0.038], [0.0175, -0.03], [0.0175, 0.03], [0.016, 0.038], [0.008, 0.05], [0.006, 0.062]], 36), M.copper);
  const sv = buildValve(M); sv.scale.setScalar(0.3); sv.position.set(vx, vy, zC); back.add(sv);
  L.feed = pipe(back, pipePath([v(vx + 0.02, vy, zC), v(vx + 0.06, vy, zC), v(vx + 0.06, vy + 0.1, zC), v(vx + 0.06, vy + 0.1, zE - 0.02), v(-0.27, 1.69, zE)], 0.02), 0.0055, m.feed);
  // evaporator inside the cabinet: finned coil on a frosted plate
  const eTop = 1.63, eRows = 7, ed = -0.062, ePts = serpentine(-0.2, 0.24, eTop, ed, eRows, zE);
  const tail = pipePath([v(-0.27, 1.69, zE), v(-0.27, eTop, zE), v(-0.2, eTop, zE)], 0.03); L.lead = pipe(cold, tail, 0.0085, m.feed);
  L.evap = pipe(cold, ePts, 0.0088, m.evap);
  const eMid = eTop + ed * 3; add(cold, box(0.5, 0.45, 0.006, 0.003), M.frostPlate, 0.02, eMid, zE - 0.022);
  instanced(cold, new THREE.BoxGeometry(0.0014, 0.42, 0.026), M.fin, Array.from({ length: 56 }, (_, i) => [-0.185 + i * 0.0075, eMid, zE - 0.004]));
  const yb = eTop + ed * 6;
  L.suction = pipe(cold, pipePath([v(0.24, yb, zE), v(0.335, yb, zE), v(0.335, yb - 0.1, zE - 0.03), v(0.335, 0.36, zE - 0.03), v(0.335, cp.y + 0.13, zE - 0.03), v(0.335, cp.y + 0.13, cp.z - 0.04), v(cp.x + 0.12, cp.y + 0.13, cp.z - 0.04)], 0.035), 0.0085, m.suction);
  // visible return line on the back of the cabinet
  add(back, cyl(0.013, 0.022), M.galv, cp.x + 0.15, cp.y + 0.13, cp.z - 0.04).rotation.z = Math.PI / 2;
  // fan beside the compressor
  const fan = new THREE.Group(); fan.position.set(-0.265, F.y0 + 0.155, zB + 0.13); back.add(fan);
  const shroud = extrude(shapeOf(rrect(0.23, 0.23, 0.03), [Array.from({ length: 48 }, (_, i) => [0.1 * Math.cos(-i / 48 * 2 * Math.PI), 0.1 * Math.sin(-i / 48 * 2 * Math.PI)])]), 0.03, 0.004); add(fan, shroud, M.black, 0, 0, -0.015);
  const blades = new THREE.Group(); fan.add(blades); add(blades, lathe([[0, 0.02], [0.022, 0.016], [0.028, 0.006], [0.028, -0.014]], 36), M.black).rotation.x = -Math.PI / 2;
  const bs = new THREE.Shape(); bs.moveTo(0.02, -0.014); bs.bezierCurveTo(0.05, -0.045, 0.085, -0.045, 0.094, -0.012); bs.bezierCurveTo(0.092, 0.018, 0.06, 0.03, 0.02, 0.016);
  for (let i = 0; i < 7; i++) { const p = new THREE.Group(); p.rotation.z = i * Math.PI * 2 / 7; const b = add(p, extrude(bs, 0.003), M.galvDark); b.rotation.x = 0.5; blades.add(p); }
  for (let i = 1; i <= 5; i++) add(fan, new THREE.TorusGeometry(0.02 * i, 0.0011, 6, 64), M.wire, 0, 0, -0.02); for (let i = 0; i < 8; i++) { const s = add(fan, cyl(0.0011, 0.1, 6), M.wire, 0.05 * Math.cos(i * Math.PI / 4), 0.05 * Math.sin(i * Math.PI / 4), -0.02); s.rotation.z = i * Math.PI / 4 - Math.PI / 2; }
  // compressor wiring
  pipe(back, pipePath([v(cp.x + 0.158, cp.y + 0.056, cp.z - 0.03), v(cp.x + 0.158, 0.085, cp.z - 0.05), v(cp.x + 0.24, 0.085, cp.z), v(cp.x + 0.27, 0.13, cp.z + 0.09)], 0.03), 0.003, M.rubber);
  return { g, back, cold, comp, m, L, blades, zC, zE, cPts, valveAt: v(vx, vy, zC), eMid };
}

// ---------- close-up of the valve feeding the evaporator ----------
export function buildMacro(M) {
  const g = new THREE.Group(), len = 1.25, N = 88, H = 0.52, D = 0.2;
  const plate = extrude(shapeOf(rrect(D + 0.03, H + 0.03, 0.02)), 0.008, 0.002).rotateY(-Math.PI / 2); add(g, plate, M.frostPlate, 0.004, 0, 0);
  add(g, box(0.02, H + 0.03, 0.006, 0.002), M.frostPlate, 0.014, 0, D / 2 + 0.012);
  // corrugated-edge fins
  const fin = new THREE.BoxGeometry(0.0016, H, D); instanced(g, fin, M.fin, Array.from({ length: N }, (_, i) => [0.026 + i * (len - 0.03) / N, (hash(i) - 0.5) * 0.002, 0, 0, (hash(i + 9) - 0.5) * 0.02]));
  const rows = [-0.2, -0.1, 0, 0.1, 0.2], tubeM = flowMaterial({ base: 0xcbd6dd, metal: 0.8, rough: 0.42, a: COLD, b: COLD, pulses: 5, core: 1.4 });
  for (const y of rows) for (const z of [0.092, -0.05]) pipe(g, [v(-0.004, y, z), v(len, y, z)], 0.0145, tubeM, { seg: 0.05 });
  const collar = new THREE.TorusGeometry(0.0155, 0.0032, 8, 24).rotateY(Math.PI / 2), cl = [];
  for (const y of rows) for (let i = 0; i < N; i += 2) cl.push([0.026 + i * (len - 0.03) / N, y, 0.092]); instanced(g, collar, M.galv, cl);
  const ring = new THREE.TorusGeometry(0.0215, 0.0045, 10, 32).rotateY(Math.PI / 2); instanced(g, ring, M.frosted, rows.flatMap((y) => [[-0.004, y, 0.06], [-0.004, y, -0.05]]));
  const ub = (ya, yb, z) => { const r = Math.abs(yb - ya) / 2, c = (ya + yb) / 2, p = [v(0, ya, z), v(-0.03, ya, z)]; for (let j = 1; j < 16; j++) { const a = -Math.PI / 2 + Math.PI * j / 16; p.push(v(-0.03 - r * Math.cos(a), c + r * Math.sin(a), z)); } p.push(v(-0.03, yb, z), v(0, yb, z)); return pipe(g, p, 0.0165, M.frosted, { radial: 18 }); };
  ub(0.1, 0.2, 0.06); ub(-0.1, 0.0, -0.05); ub(0.1, 0.2, -0.05); ub(-0.2, -0.1, -0.05);
  { const p = [v(0, -0.1, 0.06), v(-0.035, -0.1, 0.06)]; pipe(g, pipePath([v(0, -0.1, 0.06), v(-0.075, -0.1, 0.06), v(-0.075, -0.1, 0.0), v(0, -0.1, 0.0)], 0.03), 0.0165, M.frosted, { radial: 18 }); }
  // valve, inlet pipe, glass outlet tube
  const V = v(-0.3, 0, 0.06), valve = buildValve(M); valve.position.copy(V); g.add(valve);
  const inM = flowMaterial({ a: 0xff5a1c, b: 0xffa24a, pulses: 6, core: 1.8 });
  pipe(g, [v(-2.4, V.y, V.z), v(V.x - 0.12, V.y, V.z)], 0.035, inM, { radial: 32, seg: 0.03 });
  const tubeG = M.glass.clone(); tubeG.opacity = 0.32; const t = add(g, new THREE.CylinderGeometry(0.0265, 0.0265, 0.22, 40, 1, true), tubeG, -0.11, 0, 0.06, false); t.rotation.z = Math.PI / 2; t.renderOrder = 9;
  for (const x of [-0.214, -0.012]) { const r = add(g, new THREE.TorusGeometry(0.0275, 0.005, 12, 40), M.brass, x, 0, 0.06); r.rotation.y = Math.PI / 2; }
  // liquid core that breaks into droplets as it leaves the needle
  const jetM = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uO: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
    fragmentShader: `varying vec2 vUv; varying float vF; uniform float uT,uO; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float x=1.-vUv.y; float a=n(vec2(vUv.x*14.,x*6.-uT*5.))*.6+n(vec2(vUv.x*30.,x*16.-uT*9.))*.5; gl_FragColor=vec4(mix(vec3(.75,.95,1.),vec3(.2,.68,1.),x)*pow(vF,1.4)*(.35+a*1.1)*uO,1.); }`,
  });
  const jet = add(g, new THREE.CylinderGeometry(0.0235, 0.0235, 0.2, 40, 1, true), jetM, -0.11, 0, 0.06, false); jet.rotation.z = Math.PI / 2; jet.renderOrder = 8;
  // suction pipe leaves at the bottom, with the sensing bulb strapped to it; capillary and equaliser both connect
  const sucM = flowMaterial({ a: COLD, b: COLD, pulses: 5, core: 2 });
  const suc = pipePath([v(0, -0.2, 0.06), v(-0.2, -0.2, 0.06), v(-0.2, -0.46, 0.06), v(-0.2, -1.6, 0.06)], 0.085, 14); pipe(g, suc, 0.024, sucM, { radial: 28 });
  const stub = add(g, cyl(0.0275, 0.075), M.frosted, -0.045, -0.2, 0.06); stub.rotation.z = Math.PI / 2; const col = add(g, cyl(0.03, 0.014), M.galv, -0.088, -0.2, 0.06); col.rotation.z = Math.PI / 2;
  add(g, new THREE.CapsuleGeometry(0.0135, 0.1, 8, 24), M.copper, -0.2, -0.39, 0.0985); for (const y of [-0.36, -0.42]) { const s = add(g, new THREE.TorusGeometry(0.0262, 0.0026, 10, 40), M.galv, -0.2, y, 0.0735); s.rotation.x = Math.PI / 2; s.scale.set(1, 1.5, 2.2); }
  pipe(g, pipePath([v(V.x, V.y + 0.16, V.z), v(V.x, V.y + 0.225, V.z), v(V.x - 0.16, V.y + 0.225, V.z), v(V.x - 0.16, V.y + 0.09, V.z + 0.03), v(V.x - 0.16, -0.27, 0.13), v(-0.2, -0.27, 0.12), v(-0.2, -0.335, 0.0985)], 0.05, 12), 0.0062, M.copper);
  pipe(g, pipePath([v(V.x, V.y - 0.145, V.z), v(V.x, V.y - 0.2, V.z), v(-0.225, -0.2 - 0.03, V.z)], 0.03, 10), 0.0062, M.copper); add(g, hex(0.014, 0.018, 0.002), M.brass, V.x, V.y - 0.158, V.z);
  // second flare fitting into the plate
  const f2 = add(g, hex(0.021, 0.03, 0.003), M.copper, -0.05, 0.235, -0.05); f2.rotation.z = Math.PI / 2; const f3 = add(g, cyl(0.013, 0.05), M.copper, -0.02, 0.235, -0.05); f3.rotation.z = Math.PI / 2; const f4 = add(g, lathe([[0, 0.01], [0.008, 0.008], [0.011, 0]], 20), M.brass, -0.066, 0.235, -0.05); f4.rotation.z = Math.PI / 2;
  // frost: crystals that grow on the fins and end plate
  const r = rng(5), ice = [];
  for (let i = 0; i < 5200; i++) { const y = (r() - 0.5) * H, band = 0.36 + 0.05 * Math.sin(y * 17) + (r() + r() + r() - 1.5) * 0.075; ice.push([band, y, D / 2 + 0.0005 + r() * 0.003, r() * 6, r() * 6, r() * 6, 0.16 + r() * r() * 0.5]); }
  for (let i = 0; i < 700; i++) ice.push([0.03 + r() * 1.1, rows[r() * 5 | 0] + (r() - 0.5) * 0.045, D / 2 + 0.004, r() * 6, r() * 6, r() * 6, 0.12 + r() * r() * 0.5]);
  for (let i = 0; i < 420; i++) ice.push([-0.0055, (r() - 0.5) * H, (r() - 0.5) * D, r() * 6, r() * 6, r() * 6, 0.12 + r() * r() * 0.5]);
  const iceMesh = instanced(g, new THREE.IcosahedronGeometry(0.0062, 0), M.ice, ice); iceMesh.castShadow = false; iceMesh.userData.list = ice;
  // vapour
  const w1 = wisp(1.15, 0.72, { seed: 1, scale: 3.2, color: 0x46c2ff }); w1.position.set(0.43, 0.01, 0.135);
  const w2 = wisp(0.95, 0.6, { seed: 4, scale: 4.4, color: 0x8fdcff, flow: [0.5, -0.08] }); w2.position.set(0.36, 0.03, 0.19);
  const w3 = wisp(0.62, 0.42, { seed: 2, scale: 3.6, color: 0x5ccaff, jet: 1, flow: [0.9, 0] }); w3.position.set(0.19, 0, 0.12); const w4 = wisp(0.36, 0.44, { seed: 7, scale: 4, color: 0x5ccaff, flow: [-0.1, 0.4] }); w4.position.set(-0.03, 0.05, 0.13);
  g.add(w1, w2, w3, w4);
  const blue = new THREE.PointLight(0x4fbaff, 0, 1.2, 1.7); blue.position.set(0.12, 0.02, 0.3); g.add(blue);
  return { g, V, inM, sucM, tubeM, jetM, wisps: [w1, w2, w3, w4], iceMesh, blue, H, D };
}
