// Bare hand, knitted glove, sausage, and the pulled-up field lines. Every prop has its contact point at its own origin.
import * as THREE from 'three';
import { loadHand, mirrorX, inflate, smoothNormals, POINT } from './hand.js';
import { v, rng } from './studio.js';
const P = (o) => new THREE.MeshPhysicalMaterial(o);
const vsh = 'varying vec3 vN,vV,vO; void main(){ vO=position; vec4 m=modelViewMatrix*vec4(position,1.); vV=-m.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*m; }';
const CUT = 'uniform float uS; uniform vec3 uAx;';

// skin on the outside; behind the sweep line (uS, measured along uAx from the contact point) it turns to glass full of salty water
function seeThrough(g, skin, axis, { name, patch = '', count = 700, size = 1 }) {
  const grp = new THREE.Group(), U = { uS: { value: -1 }, uAx: { value: axis }, uG: { value: 1 }, uT: { value: 0 }, uGlow: { value: 0 } };
  const base = skin.onBeforeCompile; skin.onBeforeCompile = (s, r) => { Object.assign(s.uniforms, U); if (!s.vertexShader.includes('vO=position')) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;'); base?.call(skin, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; ${CUT} uniform float uGlow;`).replace('#include <clipping_planes_fragment>', 'float sd=dot(vO,uAx)-uS; if(sd<0.) discard;').replace('#include <opaque_fragment>', `${patch} outgoingLight+=vec3(.05,.32,.65)*exp(-max(vO.y,0.)*15.)*uGlow; outgoingLight+=vec3(.45,.95,1.5)*exp(-sd*42.)*1.4*step(-.5,uS);\n#include <opaque_fragment>`); };
  const id = `see-through-${name}`; skin.customProgramCacheKey = () => id;      // hand and sausage patch different shaders with the same function
  const body = new THREE.Mesh(g, skin); body.castShadow = body.receiveShadow = true;
  const S = (frag, o = {}) => new THREE.ShaderMaterial({ transparent: true, uniforms: U, vertexShader: vsh, fragmentShader: `varying vec3 vN,vV,vO; ${CUT} uniform float uG,uT; void main(){ float sd=uS-dot(vO,uAx); if(sd<0.) discard; float nv=1.-abs(dot(normalize(vN),normalize(vV))); ${frag} }`, ...o });
  const nn = smoothNormals(g, 14), water = new THREE.Mesh(inflate(g, -0.02 * size, nn), S(`vec3 q=vO*1.4+vec3(uT*.12,-uT*.2,uT*.09); float n=sin(q.x*9.+sin(q.y*7.))*sin(q.y*8.+sin(q.z*9.+q.x*4.))*sin(q.z*7.+q.x*5.); float n2=sin(q.x*19.+sin(q.z*15.))*sin(q.y*21.+sin(q.x*13.));
    vec3 a=mix(vec3(.010,.055,.13),vec3(.045,.27,.50),clamp(.45+.38*n+.12*n2,0.,1.)); a+=vec3(.10,.50,.80)*pow(nv,1.6)*.5; a+=vec3(.5,1.1,1.6)*exp(-sd*30.)*.7; gl_FragColor=vec4(a,mix(.0,.80,uG));`)); water.renderOrder = 20;
  const pre = new THREE.Mesh(water.geometry, S('gl_FragColor=vec4(0.);', { colorWrite: false })); pre.renderOrder = 19; pre.material.depthFunc = THREE.LessEqualDepth;
  const shell = new THREE.Mesh(g, S(`float f=pow(nv,2.6); vec3 r=reflect(-normalize(vV),normalize(vN)); float sp=smoothstep(.93,.995,dot(r,normalize(vec3(-.45,.75,.5))))*.2+smoothstep(.93,.99,dot(r,normalize(vec3(.7,.35,.6))))*.14; vec3 c=vec3(.42,.78,1.)*f*.85+vec3(.8,.93,1.)*sp+vec3(.45,1.,1.6)*exp(-sd*46.)*1.6; gl_FragColor=vec4(c*mix(.5,1.,uG),1.);`, { blending: THREE.AdditiveBlending })); shell.renderOrder = 23;
  const r = rng(4), pp = [], dir = [], gp = g.attributes.position; for (let i = 0; i < count; i++) { const k = Math.floor(r() * gp.count), d = (0.03 + r() * 0.08) * size; pp.push(gp.getX(k) - nn[k * 3] * d, gp.getY(k) - nn[k * 3 + 1] * d, gp.getZ(k) - nn[k * 3 + 2] * d); dir.push(r(), r(), r()); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setAttribute('d', new THREE.Float32BufferAttribute(dir, 3));
  const salt = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: `attribute vec3 d; ${CUT} uniform float uT; varying float a; void main(){ vec3 q=position+.012*sin(uT*(.6+d*1.4)+d*40.); a=smoothstep(0.,.06,uS-dot(q,uAx))*(.55+.45*sin(uT*2.+d.x*40.)); vec4 m=modelViewMatrix*vec4(q,1.); gl_PointSize=(10.+26.*d.y*d.y*d.y)/-m.z*3.2*.42; gl_Position=projectionMatrix*m; }`, fragmentShader: 'uniform float uG; varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.65,.92,1.)*smoothstep(1.,.2,d)*.8*a*uG,1.); }' })); salt.renderOrder = 22;
  grp.add(body, pre, water, salt, shell);
  const set = (s, G, t, glow) => { U.uS.value = s; U.uG.value = G; U.uT.value = t; U.uGlow.value = glow; body.visible = s < 4; pre.visible = water.visible = shell.visible = salt.visible = s > -0.5; };
  return { g: grp, body, set, U };
}

export async function buildHand(url) {
  const H = mirrorX(await loadHand(url, { pose: POINT, tilt: 42, levels: 3 }));
  const m = P({ color: 0xdcae96, roughness: 0.5, clearcoat: 0.1, clearcoatRoughness: 0.4 });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSkin; varying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=aSkin;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vS;').replace('#include <color_fragment>', 'float tipr=exp(-dot(vO,vO)*9.); diffuseColor.rgb*=mix(vec3(1.),vec3(1.05,.86,.84),clamp(tipr*.8+vS.y*.55,0.,1.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.62,.55),vS.x*.75);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.2,vS.x);'); };
  const o = seeThrough(H.g, m, H.axis, { name: 'hand', patch: 'float sk=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.2); outgoingLight+=vec3(.20,.05,.025)*sk*.4+diffuseColor.rgb*vec3(.09,.04,.03);' });
  return { ...o, joints: H.joints, axis: H.axis };
}

// Knit stitches: height is kept as half floats, because 8-bit steps show up as contour rings in close-ups.
function knitTextures() {
  const n = 256, hf = new Uint16Array(n * n * 4), k = document.createElement('canvas'), r = rng(3); k.width = k.height = n;
  const x = k.getContext('2d'), im = x.createImageData(n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let h = 0;
    for (const s of [-1, 1]) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const X = i / n - (0.5 + s * 0.235 + ox), Y = j / n - (0.25 + oy * 0.5 + 0.25), c = Math.cos(s * 0.52), q = Math.sin(s * 0.52);
      for (const Z of oy === 1 ? [Y, Y - 0.5] : [Y]) {
        const a = (X * c + Z * q) / 0.215, b = (-X * q + Z * c) / 0.40, d = 1 - a * a - b * b; if (d <= 0) continue;
        h = Math.max(h, Math.pow(d, 0.7) * (0.93 + 0.07 * Math.cos((a * 1.5 + b * s * 1.1) * 9)));
      }
    }
    const v = 0.1 + 0.62 * h, o = ((n - 1 - j) * n + i) * 4, e = (j * n + i) * 4, g = 90 + v * 158 + (r() - 0.5) * 30;
    hf[o] = hf[o + 1] = hf[o + 2] = THREE.DataUtils.toHalfFloat(v); hf[o + 3] = THREE.DataUtils.toHalfFloat(1);
    im.data[e] = im.data[e + 1] = im.data[e + 2] = g; im.data[e + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const H = new THREE.DataTexture(hf, n, n, THREE.RGBAFormat, THREE.HalfFloatType), C = new THREE.CanvasTexture(k); C.colorSpace = THREE.SRGBColorSpace;
  for (const t of [H, C]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; }
  return [H, C];
}
export async function buildGlove(url, KN = 46) {
  const TH = 0.034, H = await loadHand(url, { pose: { ...POINT, index: [4, 26, 12] }, tilt: 42, levels: 2, knit: true }), grp = new THREE.Group(), U = { uSee: { value: 0 } };
  const nn = smoothNormals(H.g, 16), g = inflate(H.g, TH, nn), [hgt, col] = knitTextures(); hgt.repeat.set(KN, KN); col.repeat.set(KN, KN);
  const m = P({ color: 0x7d838b, map: col, bumpMap: hgt, bumpScale: 5, roughness: 0.95, sheen: 0.6, sheenColor: new THREE.Color(0x9fb4cc), sheenRoughness: 0.6 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform float uSee;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n float near=uSee*(1.-smoothstep(.16,.46,length(vO))); float nv=1.-abs(dot(normalize(normal),normalize(vViewPosition))); gl_FragColor.a=mix(1.,.10+.85*pow(nv,1.7),near); gl_FragColor.rgb+=vec3(.25,.4,.55)*near*pow(nv,3.)*.5;'); };
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 15; grp.add(mesh);
  // loose wool fibres
  const r = rng(11), a = [], p = g.attributes.position, d = v(0, 0, 0), q = v(0, 0, 0); for (let i = 0; i < 9000; i++) { const k = Math.floor(r() * p.count); q.fromBufferAttribute(p, k); d.set(nn[k * 3] + (r() - 0.5) * 1.6, nn[k * 3 + 1] + (r() - 0.5) * 1.6, nn[k * 3 + 2] + (r() - 0.5) * 1.6).normalize(); const l = 0.008 + r() * r() * 0.03; a.push(q.x, q.y, q.z, q.x + d.x * l, q.y + d.y * l, q.z + d.z * l); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); const fuzz = new THREE.LineSegments(fg, new THREE.LineBasicMaterial({ color: 0x9aa3ad, transparent: true, opacity: 0.3, depthWrite: false })); fuzz.renderOrder = 16; grp.add(fuzz);
  // the finger inside, only drawn while the wool is see-through
  const inner = new THREE.Mesh(H.g, P({ color: 0xdcae96, roughness: 0.55 })); inner.visible = false; grp.add(inner);
  let lo = 0; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i), p.getZ(i)) < 0.2) lo = Math.min(lo, p.getY(i)); const holder = new THREE.Group(); grp.position.y = -lo; holder.add(grp);
  const see = (k) => { U.uSee.value = k; inner.visible = k > 0.01; if (m.transparent !== k > 0.01) { m.transparent = k > 0.01; m.needsUpdate = true; } };
  return { g: holder, see, TH: -lo };
}

export function buildSausage() {
  const R = 0.125, curve = new THREE.CatmullRomCurve3([v(0.10, 0.125, 0), v(-0.18, 0.15, 0.01), v(-0.5, 0.27, 0.03), v(-0.85, 0.50, 0.06), v(-1.12, 0.80, 0.10)]), N = 220, K = 72;
  const len = curve.getLength(), fr = curve.computeFrenetFrames(N, false), pos = [], idx = [], ax = [], q = v(0, 0, 0);
  for (let i = 0; i <= N; i++) { const u = i / N, s = u * len, e = Math.min(s, len - s), rr = R * Math.pow(1 - Math.pow(1 - Math.min(1, e / 0.13), 2.3), 1 / 2.3), c = curve.getPointAt(u);
    for (let j = 0; j <= K; j++) { const a = j / K * Math.PI * 2, pk = Math.exp(-e * 38) * 0.10 * Math.cos(a * 11) + 0.006 * Math.sin(a * 2 + u * 9), k = rr * (1 + pk) + (e < 0.004 ? 0.0 : 0); q.copy(c).addScaledVector(fr.normals[i], Math.cos(a) * k).addScaledVector(fr.binormals[i], Math.sin(a) * k); pos.push(q.x, q.y, q.z); ax.push(e); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) { const a = i * (K + 1) + j, b = a + K + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(ax, 1)); g.setIndex(idx);
  g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(g, 1), 3)); { const n = g.attributes.normal, p = g.attributes.position; const i = 110 * (K + 1), c = curve.getPointAt(0.5); if ((p.getX(i) - c.x) * n.getX(i) + (p.getY(i) - c.y) * n.getY(i) + (p.getZ(i) - c.z) * n.getZ(i) < 0) { const x = g.index.array; for (let k = 0; k < x.length; k += 3) { const t = x[k]; x[k] = x[k + 2]; x[k + 2] = t; } g.setAttribute('normal', new THREE.BufferAttribute(smoothNormals(g, 1), 3)); } }
  g.computeBoundingBox(); let lo = 9; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i]) < 0.06) lo = Math.min(lo, pos[i + 1]); g.translate(0, -lo, 0);
  const m = P({ color: 0xb9683f, roughness: 0.34, clearcoat: 0.75, clearcoatRoughness: 0.16 });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aE; varying float vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvE=aE;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vE; float hs(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float ns(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <color_fragment>', 'float mo=ns(vO*vec3(7.,9.,9.))*.6+ns(vO*22.)*.4; diffuseColor.rgb*=mix(vec3(.74,.60,.50),vec3(1.12,1.10,1.04),smoothstep(.25,.75,mo)); float fk=smoothstep(.70,.86,ns(vO*95.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.33,.20),fk*.22); diffuseColor.rgb*=mix(.55,1.,smoothstep(0.,.035,vE));'); };
  const o = seeThrough(g, m, v(-0.86, 0.5, 0.06).normalize(), { name: 'sausage', count: 420, patch: 'float sk=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.); outgoingLight+=vec3(.16,.035,.01)*sk*.5;' });
  return { ...o, axis: [v(-0.015, 0.075, 0), v(-0.045, 0.125, 0), v(-0.10, 0.185, 0)] };
}

// Field lines: flat along the grid wires at k = 0, pulled up into the prop at k = 1. `spine` = where they run inside it.
export function fieldLines(spine, spread, bounds) {
  const grp = new THREE.Group(), U = { k: { value: 0 }, o: { value: 0 }, t: { value: 0 }, y: { value: 0 } }, [a, b, c] = spine;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: U,
    vertexShader: 'attribute vec3 pB; uniform float k,y; varying float u; void main(){ u=uv.x; vec3 p=mix(position,pB,k); p.y+=y*(1.-smoothstep(.45,.75,u)*k); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
    fragmentShader: 'uniform float k,o,t; varying float u; void main(){ float a=smoothstep(0.,.18,u)*mix(1.,smoothstep(1.,.68,u),k); float f=pow(.5+.5*sin(u*20.-t*7.),8.); gl_FragColor=vec4(mix(vec3(.16,.55,1.),vec3(.42,.86,1.),k)*a*o*(.45+.35*k)*(1.+1.5*f*k),1.); }' });
  const tube = (pts) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 80, 0.0019, 5);
  const end = [[-1, 0], [-0.75, 0.35], [-0.75, -0.35], [1, 0], [0.8, 0.35], [0.8, -0.35], [0.12, 1], [-0.3, 0.9], [0.4, 0.95], [0.1, -1], [-0.25, -0.9], [0.4, -0.9]];
  for (const [x, z] of end) { const ex = x < 0 ? bounds.x0 * -x : bounds.x1 * x, ez = z * 0.36, ox = x * spread, oz = z * spread;
    const A = [0, 1, 2, 3, 4, 5, 6].map((i) => v(ex * (1 - i / 6), 0, ez * (1 - i / 6))), B = [v(ex, 0, ez), v(ex * 0.62, 0, ez * 0.62), v(ex * 0.34 + ox * 0.3, 0.008, ez * 0.34 + oz * 0.3), v(ox * 1.15, 0.055, oz * 1.15), v(a.x + ox, a.y, a.z + oz), v(b.x + ox, b.y, b.z + oz), v(c.x + ox * 0.9, c.y, c.z + oz * 0.9)];
    const ga = tube(A), gb = tube(B); ga.setAttribute('pB', gb.attributes.position); const m = new THREE.Mesh(ga, mat); m.frustumCulled = false; m.renderOrder = 30; grp.add(m); }
  return { g: grp, set: (k, o, t, y) => { U.k.value = k; U.o.value = o; U.t.value = t; U.y.value = y; grp.visible = o > 0.003; } };
}
