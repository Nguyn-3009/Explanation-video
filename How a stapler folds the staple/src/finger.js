// The hand that presses the stapler: same model and skin as the touchscreen video, fingertip at its own origin.
import * as THREE from 'three';
import { loadHand } from './hand.js';
const PRESS = { index: [0, 16, 10], middle: [2, 18, 10], ring: [4, 20, 12], pinky: [6, 22, 14], thumb: [[-14, 4, 0], [0, 8, 0], [6, 6, 0]] };   // flat hand, fingertips down
export async function buildFinger(url) {
  const H = await loadHand(url, { pose: PRESS, tilt: 24, levels: 3 });
  const m = new THREE.MeshPhysicalMaterial({ color: 0xdcae96, roughness: 0.5, clearcoat: 0.1, clearcoatRoughness: 0.4 });
  m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSkin; varying vec2 vS; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS=aSkin; vO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vS; varying vec3 vO;').replace('#include <color_fragment>', 'float tipr=exp(-dot(vO,vO)*9.); diffuseColor.rgb*=mix(vec3(1.),vec3(1.05,.86,.84),clamp(tipr*.8+vS.y*.55,0.,1.)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.62,.55),vS.x*.75);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.2,vS.x);')
      .replace('#include <opaque_fragment>', 'float sk=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),2.2); outgoingLight+=vec3(.20,.05,.025)*sk*.4+diffuseColor.rgb*vec3(.09,.04,.03);\n#include <opaque_fragment>'); };
  const mesh = new THREE.Mesh(H.g, m); mesh.castShadow = mesh.receiveShadow = true; const g = new THREE.Group(); g.add(mesh); return g;
}
