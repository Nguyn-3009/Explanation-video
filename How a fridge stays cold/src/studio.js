// Studio: textures, softbox reflections, backdrop, mirror floor, materials and glow effects.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const V3 = THREE.Vector3;
export const v = (x, y, z) => new V3(x, y, z);
export function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function canvasTex(w, h, draw, srgb = false) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

export function makeTextures() {
  const r = rng(11);
  const brushed = canvasTex(1024, 1024, (g, w, h) => {        // fine horizontal brushing
    g.fillStyle = '#909090'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const c = 95 + r() * 100 | 0, len = 120 + r() * 700, x = r() * w, y = r() * h;
      g.fillStyle = `rgba(${c},${c},${c},${0.10 + r() * 0.22})`;
      g.fillRect(x, y, len, 1); if (x + len > w) g.fillRect(x - w, y, len, 1);
    }
  });
  const speckle = (base, lo, hi, n, max, srgb) => canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < n; i++) {
      const c = lo + r() * (hi - lo) | 0; g.fillStyle = `rgba(${c},${c},${c},${0.15 + r() * 0.4})`;
      g.beginPath(); g.arc(r() * w, r() * h, 0.5 + r() * r() * max, 0, 7); g.fill();
    }
  }, srgb);
  return {
    brushed,
    foam: speckle('#dfe8ef', 150, 255, 5000, 7, true),
    foamBump: speckle('#808080', 20, 255, 5000, 7, false),
    galv: speckle('#8a8a8a', 118, 160, 5000, 9, false),
    frost: speckle('#c6d2da', 205, 255, 6000, 5, true),
    lines: canvasTex(4, 64, (g) => { for (let i = 0; i < 64; i++) { g.fillStyle = i % 8 < 2 ? '#1c1c1c' : '#c8c8c8'; g.fillRect(0, i, 4, 1); } }, true),
    dot: canvasTex(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    }),
  };
}

// Dark blue-grey to graphite backdrop, brightest behind the subject.
export function makeBackdrop() {
  return canvasTex(540, 960, (g, w, h) => {
    const lin = g.createLinearGradient(0, 0, 0, h);
    lin.addColorStop(0, '#0d141c'); lin.addColorStop(0.45, '#17212b'); lin.addColorStop(1, '#0c1118');
    g.fillStyle = lin; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, w * 0.95);
    gr.addColorStop(0, 'rgba(50,74,100,0.95)'); gr.addColorStop(0.4, 'rgba(38,54,72,0.65)'); gr.addColorStop(1, 'rgba(16,24,33,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }, true);
}

// Reflections come from large photographic softboxes rather than small bright lamps, so metal reads as
// smooth gradients instead of a hot spot. The rig is authored for a camera on +z.
export function makeStudioEnv(renderer, sideColor = 0x5aa8ff, side = 6) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 p; void main(){ float h=smoothstep(-.5,.9,p.y); gl_FragColor=vec4(mix(vec3(.035,.045,.06),vec3(.19,.23,.29),h),1.); }',
  })));
  const softbox = (x, y, z, w, h, col, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  softbox(-8, 4.5, 6.5, 3.6, 6, 0xf2f6ff, 3.4);   // key, front left
  softbox(9, 1.5, 6, 1.6, 9, 0xdce9ff, 2.6);   // strip, front right
  softbox(0, 11, 1, 9, 5, 0xf4f8ff, 2.2);      // overhead
  softbox(-9, 1, -5, 1.1, 10, sideColor, side);       // blue rims
  softbox(9, 1, -6, 1.1, 10, sideColor, side);
  softbox(0, -7, 7, 10, 2, 0x7fa0c8, 0.5);
  const p = new THREE.PMREMGenerator(renderer); return p.fromScene(s, 0.015).texture;
}

export function makeFloor() {
  const g = new THREE.Group();
  const mirror = new Reflector(new THREE.PlaneGeometry(14, 14), {
    textureWidth: 240, textureHeight: 426, clipBias: 0.002, multisample: 0,
    shader: {
      name: 'SoftFloor',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv4; varying vec2 vP;
        void main(){ vUv4=textureMatrix*vec4(position,1.); vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D tDiffuse; varying vec4 vUv4; varying vec2 vP;
        void main(){ vec2 uv=vUv4.xy/vUv4.w; vec3 c=vec3(0.); float w=0.;
          for(int i=-3;i<=3;i++) for(int j=-3;j<=3;j++){ float k=exp(-float(i*i+j*j)*.16); c+=min(texture2D(tDiffuse,uv+vec2(float(i)*.0052,float(j)*.0046)).rgb,vec3(2.5))*k; w+=k; }
          c/=w; float r=length(vP); float a=1.-smoothstep(1.2,4.6,r);
          gl_FragColor=vec4(c*.30+vec3(.0065,.0095,.0145),a*.9); }`,
    },
  });
  mirror.material.transparent = true; mirror.material.depthWrite = false;
  mirror.rotation.x = -Math.PI / 2; mirror.renderOrder = -5; g.add(mirror);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.4), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 p; void main(){ vec2 q=abs(p)-vec2(.42,.33); float d=length(max(q,0.))+min(max(q.x,q.y),0.);
      gl_FragColor=vec4(0.,0.,0.,.85*(1.-smoothstep(-.12,.42,d))); }`,
  }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = 0.002; contact.renderOrder = -4; g.add(contact);
  return g;
}

export function makeGradePass() {
  return new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; vec2 d=(vUv-.5)*vec2(.95,.8);
        c*=1.-.42*smoothstep(.14,.7,dot(d,d)*1.9);
        c+=(h(gl_FragCoord.xy)+h(gl_FragCoord.yx+17.)-1.)*(1.6/255.); gl_FragColor=vec4(c,1.); }`,   // dither: no banding in the dark gradient
  });
}

// ---------- materials ----------
export function makeMaterials(tex) {
  const P = (o) => new THREE.MeshPhysicalMaterial(o), S = (o) => new THREE.MeshStandardMaterial(o);
  const rep = (t, x, y) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
  const steel = () => P({ color: 0x8d9298, metalness: 1, roughness: 0.5, roughnessMap: rep(tex.brushed, 1.1, 1.7), bumpMap: rep(tex.brushed, 1.1, 1.7), bumpScale: 0.12 });
  return {
    steelL: steel(), steelR: steel(), steelD: steel(),
    handle: P({ color: 0xb9bec4, metalness: 1, roughness: 0.27 }),
    graphite: P({ color: 0x3b434d, metalness: 0.4, roughness: 0.48 }),
    black: P({ color: 0x101317, metalness: 0.25, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
    rubber: S({ color: 0x0d0f12, roughness: 0.85 }),
    liner: P({ color: 0x93a1ae, roughness: 0.5, clearcoat: 0.2, clearcoatRoughness: 0.35 }),
    foam: S({ color: 0xb9c8d4, map: rep(tex.foam, 5, 5), bumpMap: rep(tex.foamBump, 5, 5), bumpScale: 1.5, roughness: 1, emissive: 0x2c6ea8, emissiveIntensity: 0.10 }),
    glossBlack: P({ color: 0x07090c, metalness: 0.2, roughness: 0.08, clearcoat: 1 }),
    doorGlass: P({ color: 0x0c1c2c, roughness: 0.04, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.42, depthWrite: false }),
    glass: P({ color: 0x7fa9c4, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, specularIntensity: 1 }),
    glassEdge: P({ color: 0xbfe6fa, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.62, emissive: 0x5fb8ea, emissiveIntensity: 0.10 }),
    chrome: P({ color: 0xdde2e7, metalness: 1, roughness: 0.14 }),
    galv: P({ color: 0xaab2b9, metalness: 0.88, roughness: 0.72, roughnessMap: rep(tex.galv, 2.5, 2.5) }),
    galvDark: P({ color: 0x5a626a, metalness: 0.85, roughness: 0.6, roughnessMap: rep(tex.galv, 3, 3) }),
    backPanel: P({ color: 0x79828b, metalness: 0.8, roughness: 0.62, roughnessMap: rep(tex.galv, 2, 2) }),
    wire: P({ color: 0x4d545b, metalness: 0.9, roughness: 0.4 }),
    copper: P({ color: 0xd08a5e, metalness: 1, roughness: 0.27 }),
    brass: P({ color: 0xe6a850, metalness: 1, roughness: 0.3 }),
    fin: P({ color: 0xa3adb5, metalness: 0.95, roughness: 0.34, side: THREE.DoubleSide }),
    frosted: P({ color: 0xa9b6bf, metalness: 0.55, roughness: 0.62, map: rep(tex.frost, 6, 2) }),
    frostPlate: P({ color: 0x98a5ae, metalness: 0.6, roughness: 0.6, map: rep(tex.frost, 3, 3) }),
    ice: S({ color: 0xd4e4ee, roughness: 0.75, emissive: 0x6cc4f4, emissiveIntensity: 0.05, flatShading: true }),
    lamin: S({ color: 0x9aa1a8, metalness: 0.85, roughness: 0.45, map: rep(tex.lines, 1, 4) }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xeaf5ff).multiplyScalar(2.4) }),
    cut: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4fb8ff).multiplyScalar(2.6), transparent: true, opacity: 0 }),
  };
}

// Copper (or frosty) tube whose glow sits inside the pipe: brightest facing the camera, with travelling pulses
// and a "head" so heat can visibly advance along the coil.
export function flowMaterial({ base = 0xd08a5e, metal = 1, rough = 0.28, a = 0xff5a1c, b = 0xff5a1c, pulses = 6, core = 1.6 }) {
  const m = new THREE.MeshPhysicalMaterial({ color: base, metalness: metal, roughness: rough });
  const u = { uT: { value: 0 }, uInt: { value: 0 }, uHead: { value: 2 }, uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uN: { value: pulses }, uCore: { value: core } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=uv.x;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS; uniform float uT,uInt,uHead,uN,uCore; uniform vec3 uA,uB;')
      .replace('#include <emissivemap_fragment>', `
        float cr=pow(abs(dot(normal,normalize(vViewPosition))),uCore); float p=fract(vS*uN-uT);
        float pu=smoothstep(0.,.55,p)*smoothstep(1.,.55,p); float hd=1.-smoothstep(uHead-.05,uHead,vS);
        totalEmissiveRadiance+=mix(uA,uB,vS)*uInt*hd*cr*(.45+1.1*pu);`);
  };
  m.customProgramCacheKey = () => 'flow'; m.userData.u = u; return m;
}

// Broad flowing air ribbon: saturated body with a few fine bright filaments. Colour runs a -> b along it.
export function ribbon(points, width, side, { a, b = a, opacity = 1, seed = 0, speed = 0.5, lines = 5, segs = 90 }) {
  const c = new THREE.CatmullRomCurve3(points, false, 'centripetal'), pos = [], uvs = [], idx = [], across = 14;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = c.getPointAt(t), w = typeof width === 'function' ? width(t) : width, d = typeof side === 'function' ? side(t) : side;
    for (let j = 0; j <= across; j++) { const s = j / across - 0.5; pos.push(p.x + d.x * w * s, p.y + d.y * w * s, p.z + d.z * w * s); uvs.push(t, j / across); }
  }
  const n = across + 1;
  for (let i = 0; i < segs; i++) for (let j = 0; j < across; j++) { const k = i * n + j; idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
  const u = { uT: { value: 0 }, uO: { value: 0 }, uHead: { value: 2 }, uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uS: { value: seed }, uL: { value: lines } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uT,uO,uS,uL,uHead; uniform vec3 uA,uB;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float x=vUv.x, y=vUv.y; float w=(n(vec2(x*2.2-uT*.5,uS))-.5)*.10;
        float ed=smoothstep(0.,.28,y)*smoothstep(1.,.72,y), en=smoothstep(0.,.14,x)*(1.-smoothstep(min(uHead,1.)-.42,min(uHead,1.),x));
        float body=.35+.65*n(vec2(x*3.-uT*1.6,y*7.+uS*9.));
        float q=(y+w)*uL+uS, fil=pow(abs(cos(3.14159*q)),36.)*(.35+.65*n(vec2(x*5.-uT*2.4,floor(q+.5)*3.7)));
        float fine=pow(abs(cos(3.14159*(q*2.7+.3))),24.)*n(vec2(x*7.-uT*3.,floor(q*2.7+.8)));
        vec3 col=mix(uA,uB,smoothstep(.15,.75,x));
        gl_FragColor=vec4((col*body*.42+mix(col,vec3(1.),.38)*(fil*1.35+fine*.45))*ed*en*uO,1.); }`,
  }));
  m.frustumCulled = false; m.userData = { u, speed, opacity }; m.renderOrder = 6; return m;
}

// Wispy vapour on a quad: domain-warped noise pulled into thin curling filaments.
export function wisp(w, h, { color = 0x58ccff, seed = 0, scale = 3, jet = 0, flow = [0.35, 0.05] }) {
  const u = { uT: { value: 0 }, uO: { value: 0 }, uC: { value: new THREE.Color(color) }, uS: { value: seed }, uK: { value: scale }, uJ: { value: jet }, uF: { value: new THREE.Vector2(...flow) }, uR: { value: w / h } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uT,uO,uS,uK,uJ,uR; uniform vec2 uF; uniform vec3 uC;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fb(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
      void main(){ vec2 p=vec2(vUv.x*uR,vUv.y)*uK+uS*7.3-uF*uT; vec2 q=vec2(fb(p+.12*uT),fb(p+vec2(5.2,1.3)-.10*uT));
        float f=fb(p+2.6*q); float rid=pow(1.-abs(2.*fract(f*2.6)-1.),5.); float soft=smoothstep(.35,.8,f);
        vec2 c=(vUv-.5)*2.; float mask=(1.-smoothstep(.35,1.,length(c)));
        if(uJ>.5){ float sp=mix(.10,.95,pow(vUv.x,1.3)); mask=(1.-smoothstep(.3*sp,sp,abs(c.y)))*smoothstep(0.,.06,vUv.x)*(1.-smoothstep(.55,1.,vUv.x)); soft+=.55*(1.-vUv.x); }
        gl_FragColor=vec4(uC*(soft*.38+rid*soft*1.25)*mask*uO,1.); }`,
  }));
  m.userData = { u }; m.renderOrder = 7; m.frustumCulled = false; return m;
}

// Blue x-ray shell: edges glow, faces stay clear.
export function ghostMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uO: { value: 0 }, uC: { value: new THREE.Color(0x4aa6e8) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN,vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vN,vV; uniform float uO; uniform vec3 uC; void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*(.02+.30*pow(f,4.))*uO,1.); }',
  });
}

export class Sparks {
  constructor(n, map) {
    this.n = n; const g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(this.c, 4));
    this.u = { map: { value: map }, uS: { value: 20 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec4 aC; varying vec3 vC; uniform float uS; void main(){ vC=aC.rgb; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=aC.a*uS/-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ gl_FragColor=vec4(vC*texture2D(map,gl_PointCoord).a,1.); }',
    }));
    this.points.frustumCulled = false; this.points.renderOrder = 8;
  }
  set(i, x, y, z, size, r, g, b) { this.p.set([x, y, z], i * 3); this.c.set([r, g, b, size], i * 4); }
  commit() { this.points.geometry.attributes.position.needsUpdate = this.points.geometry.attributes.aC.needsUpdate = true; }
}
