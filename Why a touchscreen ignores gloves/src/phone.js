// The phone, lying flat: x = width, -z = top edge, the glass surface is y = 0 (plus the lift when it is taken apart).
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { add, box, cyl, extrude, shapeOf, rrect, bolt } from './geo.js';
import { v, rng } from './studio.js';
export const PH = { W: 0.715, L: 1.47, T: 0.08, R: 0.105, NX: 14, NZ: 29 };
const P = (o) => new THREE.MeshPhysicalMaterial(o);
const flat = (parent, geo, mat, y, shadow = false) => { const m = add(parent, geo, mat, 0, y, 0, shadow); m.rotation.x = -Math.PI / 2; return m; };
const vsP = 'varying vec2 p; varying vec3 vW; void main(){ p=vec2(position.x,-position.y); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }';
const sdf = `float rr(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }`;

function wallpaper() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1052; const x = c.getContext('2d');
  let g = x.createLinearGradient(0, 0, 200, 1052); g.addColorStop(0, '#16335f'); g.addColorStop(0.5, '#2d6fb8'); g.addColorStop(1, '#0f2547'); x.fillStyle = g; x.fillRect(0, 0, 512, 1052);
  for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(0, 520 + i * 95); x.bezierCurveTo(170, 400 + i * 100, 330, 700 + i * 70, 512, 480 + i * 105); x.lineTo(512, 1052); x.lineTo(0, 1052); x.fillStyle = `rgba(${120 + i * 14},${190 + i * 8},255,.13)`; x.fill(); }
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '600 132px Inter'; x.fillText('10:08', 256, 270); x.font = '600 34px Inter'; x.globalAlpha = 0.85; x.fillText('Saturday, 14 March', 256, 132);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// The comment box for the last scene: a keyboard that types letter by letter, then posts. Redrawn only when its state changes.
function commentScreen() {
  const w = 1024, h = 2197, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const pos = (px, py) => v((px / w - 0.5) * (PH.W - 0.056), 0, (py / h - 0.5) * (PH.L - 0.056)), keys = {}, KY = 1400, KH = 150, KW = 86, G = 12;
  ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].forEach((r, j) => { const x0 = (w - r.length * KW - (r.length - 1) * G) / 2; [...r].forEach((ch, i) => { keys[ch] = [x0 + i * (KW + G), KY + j * (KH + 24)]; }); });
  const box = (a, b, ww, hh, r, f) => { x.fillStyle = f; x.beginPath(); x.roundRect(a, b, ww, hh, r); x.fill(); }, SEND = [908, 1245], text = (s, a, b, px, f, wt = 600, al = 'left') => { x.font = `${wt} ${px}px Inter`; x.fillStyle = f; x.textAlign = al; x.fillText(s, a, b); };
  const row = (y, col, a, b) => { x.fillStyle = col; x.beginPath(); x.arc(130, y + 60, 52, 0, 7); x.fill(); box(220, y + 14, a, 30, 15, '#46566b'); box(220, y + 72, b, 30, 15, '#2f3c4d'); };
  let last = '';
  const draw = (typed, key, post, caret) => { const id = [typed, key, post.toFixed(3), caret].join('|'); if (id === last) return; last = id;
    x.fillStyle = '#121a26'; x.fillRect(0, 0, w, h); text('Comments', w / 2, 205, 62, '#ffffff', 600, 'center'); box(0, 262, w, 3, 0, '#2a3546');
    const y = 330, dn = 250 * post; row(y + dn, '#5b7fa8', 430, 610); row(y + 210 + dn, '#8a6f9e', 350, 520); row(y + 420 + dn, '#5f9a8c', 470, 380);
    if (post > 0) { x.globalAlpha = post; box(44, y - 34, w - 88, 210, 40, '#1f3550'); x.fillStyle = '#ffc83d'; x.beginPath(); x.arc(150, y + 71, 58, 0, 7); x.fill(); text('finger', 250, y + 106, 112, '#ffffff'); x.globalAlpha = 1; }
    x.fillStyle = '#121a26'; x.fillRect(0, 1130, w, h - 1130); box(0, 1130, w, 3, 0, '#2a3546');
    box(44, 1165, 780, 160, 80, '#263346'); if (typed) text(typed, 100, 1280, 104, '#ffffff'); else text('Add a comment', 100, 1266, 60, '#8494a8', 400);
    x.font = '600 104px Inter'; if (caret) box((typed ? 108 + x.measureText(typed).width : 88), 1195, 6, 100, 3, '#ffc83d');
    x.fillStyle = key === 'send' ? '#9fd8ff' : typed ? '#2f9dff' : '#33445a'; x.beginPath(); x.arc(...SEND, 76, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 13; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(908, 1282); x.lineTo(908, 1210); x.moveTo(876, 1240); x.lineTo(908, 1208); x.lineTo(940, 1240); x.stroke();
    for (const [ch, [a, b]] of Object.entries(keys)) { box(a, b, KW, KH, 18, key === ch ? '#2f9dff' : '#34435a'); text(ch, a + KW / 2, b + 97, 66, '#ffffff', 400, 'center'); }
    box(230, KY + 3 * (KH + 24), 564, 128, 18, '#34435a'); t.needsUpdate = true; };
  draw('', '', 0, true); return { tex: t, draw, key: (ch) => pos(keys[ch][0] + KW / 2, keys[ch][1] + KH * 0.62), send: pos(...SEND) };
}

export function buildPhone(M) {
  const g = new THREE.Group(), { W, L, T, R } = PH, U = { on: { value: 0 }, tap: { value: new THREE.Vector4(0, 0, -1, 0) }, int: { value: 0 }, draw: { value: 1 }, t: { value: 0 }, scan: { value: new THREE.Vector2(0, 0) }, target: { value: new THREE.Vector3(0, 0, 0) },
    dips: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, refl: { value: 0.22 }, map: { value: wallpaper() } };
  const metal = P({ color: 0x8793a1, metalness: 1, roughness: 0.3, clearcoat: 0.2 }), dark = P({ color: 0x12161c, metalness: 0.4, roughness: 0.55 });
  // ---- body: hollow frame, back tray, buttons
  const body = new THREE.Group(); g.add(body);
  const ring = extrude(shapeOf(rrect(W, L, R, 0, 0, 14), [rrect(W - 0.034, L - 0.034, R - 0.016, 0, 0, 14).reverse()]), T - 0.001, 0.0065, 6); flat(body, ring, metal, -T, true);
  flat(body, extrude(shapeOf(rrect(W - 0.03, L - 0.03, R - 0.015, 0, 0, 14)), 0.012, 0.002), P({ color: 0x1b2129, metalness: 0.6, roughness: 0.5 }), -T + 0.002);
  for (const [x, z, l] of [[-1, -0.4, 0.06], [-1, -0.27, 0.115], [-1, -0.13, 0.115], [1, -0.26, 0.17]]) add(body, box(0.01, 0.022, l, 0.005), metal, x * (W / 2 + 0.002), -T / 2, z);
  for (const z of [-0.6, 0.6]) for (const x of [-1, 1]) add(body, box(0.004, T - 0.002, 0.01, 0.001), dark, x * (W / 2 - 0.0008), -T / 2, z);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const h = add(body, cyl(0.0085, 0.004, 20), M.black, s * (0.11 + i * 0.026), -T / 2, L / 2 - 0.0015); h.rotation.x = Math.PI / 2; }
  add(body, box(0.09, 0.028, 0.006, 0.012), M.black, 0, -T / 2, L / 2 - 0.0016);
  // ---- insides
  const ins = new THREE.Group(); body.add(ins); const yb = -T + 0.016, pcb = P({ color: 0x0e2530, metalness: 0.2, roughness: 0.55, clearcoat: 0.4 }), can = P({ color: 0x9aa4ad, metalness: 1, roughness: 0.38 }), gold = P({ color: 0xd8a24a, metalness: 1, roughness: 0.3 });
  const B = (w, h, d, m, x, z, r = 0.006) => add(ins, box(w, h, d, r), m, x, yb + h / 2, z);
  B(0.32, 0.04, 0.86, P({ color: 0x20262e, metalness: 0.3, roughness: 0.42, clearcoat: 0.5 }), -0.155, 0.02, 0.012); B(0.27, 0.0415, 0.02, dark, -0.155, -0.36); B(0.2, 0.042, 0.1, P({ color: 0x2b333d, metalness: 0.3, roughness: 0.5 }), -0.155, 0.3);
  B(0.27, 0.012, 0.98, pcb, 0.18, -0.04); B(0.62, 0.012, 0.2, pcb, 0, 0.58); B(0.62, 0.012, 0.16, pcb, 0, -0.6);
  B(0.12, 0.03, 0.13, can, 0.2, -0.42); B(0.2, 0.028, 0.14, can, 0.18, -0.2); B(0.1, 0.034, 0.1, M.black, -0.22, -0.58, 0.012); B(0.1, 0.034, 0.1, M.black, -0.08, -0.58, 0.012); for (const x of [-0.22, -0.08]) { const l = add(ins, cyl(0.032, 0.006, 32), M.glossBlack, x, yb + 0.034, -0.58); const c = add(ins, cyl(0.035, 0.005, 32), gold, x, yb + 0.034, -0.58); l.position.y += 0.001; }
  B(0.22, 0.036, 0.13, P({ color: 0x3a434d, metalness: 0.8, roughness: 0.45 }), -0.18, 0.585, 0.012); B(0.14, 0.034, 0.1, can, 0.0, 0.62); B(0.13, 0.036, 0.13, P({ color: 0x3a434d, metalness: 0.8, roughness: 0.45 }), 0.2, 0.6, 0.012);
  const r = rng(7); for (let i = 0; i < 120; i++) { const w = 0.008 + r() * 0.016, d = 0.008 + r() * 0.012, x = 0.06 + r() * 0.24, z = -0.5 + r() * 0.95; if (Math.abs(x - 0.18) < 0.1 && Math.abs(z - 0.2) < 0.11) continue; B(w, 0.008 + r() * 0.01, d, r() < 0.4 ? gold : r() < 0.6 ? M.black : can, x, z, 0.002).position.y += 0.012; }
  for (const [x, z] of [[-0.3, -0.5], [0.3, -0.52], [0.3, 0.48], [-0.3, 0.5], [0.05, 0.47], [0.04, -0.5]]) { const s = add(ins, cyl(0.013, 0.012, 24), can, x, yb + 0.02, z); add(s, box(0.014, 0.002, 0.003, 0.0008), M.black, 0, 0.006, 0); add(s, box(0.003, 0.002, 0.014, 0.0008), M.black, 0, 0.006, 0); }
  // the touch chip
  const CH = v(0.18, yb + 0.02, 0.2), chipM = P({ color: 0x1a222c, metalness: 0.5, roughness: 0.35, clearcoat: 0.8, emissive: 0x2f9dff, emissiveIntensity: 0 }), chip = add(ins, box(0.125, 0.02, 0.125, 0.006), chipM, CH.x, CH.y + 0.004, CH.z);
  add(ins, box(0.09, 0.004, 0.09, 0.004), P({ color: 0x39434f, metalness: 0.9, roughness: 0.3 }), CH.x, CH.y + 0.0155, CH.z); for (let i = 0; i < 9; i++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const o = (i - 4) * 0.012; add(ins, box(a ? 0.018 : 0.005, 0.004, a ? 0.005 : 0.018, 0.001), can, CH.x + a * 0.07 + (b ? o : 0), CH.y - 0.003, CH.z + b * 0.07 + (a ? o : 0)); }
  // ---- display panel, screen picture, touch grid, cover glass: each layer can lift
  const inner = [W - 0.03, L - 0.03, R - 0.015], disp = new THREE.Group(), gridG = new THREE.Group(), glass = new THREE.Group(); g.add(disp, gridG, glass);
  const panelM = P({ color: 0x030406, metalness: 0, roughness: 0.7, specularIntensity: 0.2, transparent: true, opacity: 1 }); const panel = flat(disp, extrude(shapeOf(rrect(...inner, 0, 0, 14)), 0.007, 0.001), panelM, -0.0215); panel.renderOrder = 1;
  const plane = () => new THREE.PlaneGeometry(W, L);
  const pic = flat(disp, plane(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: vsP, fragmentShader: `${sdf} uniform sampler2D map; uniform float on; uniform vec4 tap; varying vec2 p;
    void main(){ float e=rr(p,vec2(${(W / 2 - 0.028).toFixed(4)},${(L / 2 - 0.028).toFixed(4)}),${(R - 0.026).toFixed(4)}); float a=1.-smoothstep(-.001,.001,e); vec2 uv=vec2(p.x/${(W - 0.056).toFixed(4)}+.5,.5-p.y/${(L - 0.056).toFixed(4)});
      float d=length(p-tap.xy), R=tap.z*1.7; float open=tap.z<0.?1.:(1.-smoothstep(R-.10,R,d)); vec3 c=pow(texture2D(map,uv).rgb,vec3(1.))*.85*on*open; float w=exp(-pow((d-R)*22.,2.))+.5*exp(-pow((d-R*.72)*26.,2.)); c+=vec3(.35,.72,1.)*w*tap.w; gl_FragColor=vec4(c,a*clamp(on*open+w*tap.w,0.,1.)); }` }), -0.0135); pic.renderOrder = 2;
  const gridM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: vsP, fragmentShader: `${sdf} uniform float int_,draw,t; uniform vec2 scan; uniform vec3 target; uniform vec3 dips[3]; varying vec2 p;
    void main(){ vec2 b=vec2(${(W / 2 - 0.03).toFixed(4)},${(L / 2 - 0.03).toFixed(4)}); float a=1.-smoothstep(-.004,.0,rr(p,b,${(R - 0.03).toFixed(4)}));
      vec2 q=p/${((W - 0.06) / PH.NX).toFixed(5)}; vec2 f=abs(fract(q)-.5); f=.5-f; vec2 w=fwidth(q); vec2 ln=1.-smoothstep(w*.35,w*1.35+.006,f); float l=max(ln.x,ln.y); vec2 hz=exp(-f*13.); float halo=(hz.x+hz.y)*.16;
      vec2 id=floor(q+.5); float dr=smoothstep(0.,.12,draw*1.5-(p.y+b.y)/(2.*b.y)-.12*fract(sin(id.x*91.)*47.));
      float pu=pow(.5+.5*sin(q.y*.55-t*3.+id.x*2.4),18.)*ln.x+pow(.5+.5*sin(q.x*.7-t*2.6+id.y*1.9),18.)*ln.y;
      float k=1.,ring=0.; for(int i=0;i<3;i++){ float r=length(p-dips[i].xy); k*=1.-dips[i].z*.97*exp(-pow(r/.125,4.)); ring+=dips[i].z*exp(-pow((r-.155)/.02,2.)); }
      float sc=scan.y*exp(-max(0.,(scan.x-p.y))*9.)*step(p.y,scan.x); float sl=scan.y*exp(-pow((p.y-scan.x)*90.,2.));
      vec2 tl=exp(-pow((p-target.xy)*190.,vec2(2.)))*target.z; 
      vec3 c=vec3(.13,.50,.95)*(l*.95+halo)*k*(1.+sc*2.2)+vec3(.55,.88,1.)*pu*k*.9+vec3(.3,.7,1.)*ring*(.16+.5*l)+vec3(.5,.9,1.)*sl*(.5+l)*max(k,.0)+vec3(1.,.72,.22)*(tl.x+tl.y)*.8;
      gl_FragColor=vec4(c*int_*a*dr,1.); }`.replaceAll('int_', 'gInt') }); gridM.uniforms = { ...U, gInt: U.int };
  const grid = flat(gridG, plane(), gridM, -0.0115); grid.renderOrder = 6;
  const dark2 = flat(gridG, plane(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: vsP, fragmentShader: 'uniform vec3 dips[3]; varying vec2 p; void main(){ float a=0.; for(int i=0;i<3;i++) a=max(a,dips[i].z*exp(-pow(length(p-dips[i].xy)/.135,4.))); gl_FragColor=vec4(.0,.004,.012,a*.88); }' }), -0.0114); dark2.renderOrder = 7;
  const gridEdge = flat(gridG, extrude(shapeOf(rrect(...inner, 0, 0, 14)), 0.002), P({ color: 0x7fb8e0, transparent: true, opacity: 0, roughness: 0.1, depthWrite: false }), -0.0118); gridEdge.renderOrder = 5;
  const bezel = flat(glass, new THREE.ShapeGeometry(shapeOf(rrect(...inner, 0, 0, 14), [rrect(W - 0.056, L - 0.056, R - 0.026, 0, 0, 14).reverse()]), 24), new THREE.MeshBasicMaterial({ color: 0x020304, side: THREE.DoubleSide }), -0.0088);
  const cam = flat(glass, new THREE.CircleGeometry(0.017, 32), new THREE.MeshBasicMaterial({ color: 0x010203 }), -0.0086); cam.position.z = -L / 2 + 0.075; const lens = flat(glass, new THREE.CircleGeometry(0.006, 24), P({ color: 0x1b2f5c, roughness: 0.1, clearcoat: 1 }), -0.0084); lens.position.z = cam.position.z; cam.renderOrder = lens.renderOrder = 7;
  const glassM = P({ color: 0x9cc4dc, transparent: true, opacity: 0.05, roughness: 0.03, specularIntensity: 0.25, clearcoat: 0.12, clearcoatRoughness: 0.02, depthWrite: false }); const plate = flat(glass, extrude(shapeOf(rrect(...inner, 0, 0, 14)), 0.0085, 0.003, 4), glassM, -0.0085); plate.renderOrder = 8;
  const edge = flat(glass, extrude(shapeOf(rrect(...inner, 0, 0, 14), [rrect(W - 0.036, L - 0.036, R - 0.018, 0, 0, 14).reverse()]), 0.0085), P({ color: 0x9fdcff, emissive: 0x3f9fe0, emissiveIntensity: 0.25, transparent: true, opacity: 0, roughness: 0.1, depthWrite: false }), -0.0085); edge.renderOrder = 9;
  // blurred mirror image of whatever hovers above the glass
  const mir = new Reflector(new THREE.ShapeGeometry(shapeOf(rrect(...inner, 0, 0, 14)), 24), { textureWidth: 270, textureHeight: 480, clipBias: 0.001, multisample: 0, shader: { name: 'GlassMirror', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, k: { value: 0.2 } },
    vertexShader: 'uniform mat4 textureMatrix; varying vec4 u; varying vec3 w; void main(){ u=textureMatrix*vec4(position,1.); w=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float k; varying vec4 u; varying vec3 w; void main(){ vec2 q=u.xy/u.w; vec3 c=vec3(0.); float s=0.; for(int i=-2;i<=2;i++) for(int j=-2;j<=2;j++){ float g=exp(-float(i*i+j*j)*.3); c+=min(texture2D(tDiffuse,q+vec2(float(i)*.0032,float(j)*.0018)).rgb,vec3(1.5))*g; s+=g; } c/=s; float f=pow(1.-abs(normalize(cameraPosition-w).y),2.5); gl_FragColor=vec4(max(c-.035,0.)*1.15*k*(1.+3.*f),1.); }' } });
  mir.material.transparent = true; mir.material.blending = THREE.AdditiveBlending; mir.material.depthWrite = false; mir.rotation.x = -Math.PI / 2; mir.position.y = 0.0002; mir.renderOrder = 10; glass.add(mir);
  // ---- signal path from the touched spot to the chip
  const lift = (e) => { glass.position.y = 0.30 * e; gridG.position.y = 0.145 * e; edge.material.opacity = 0.12 + 0.5 * Math.min(1, e * 3); gridEdge.material.opacity = 0.10 * Math.min(1, e * 3); };
  return { g, U, lock: U.map.value, chat: commentScreen(), glass, gridG, disp, panelM, chipM, CH, mir, lift, gridY: () => gridG.position.y - 0.0115, topY: () => glass.position.y };
}
