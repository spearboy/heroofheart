import * as THREE from 'three';
import { N, PITCH, near } from './city.js';
import { clamp } from './core.js';
import { add, mat } from './rig.js';
import { scene } from './view.js';

export const orbs = [],
  orbG = new THREE.SphereGeometry(0.9, 16, 12).scale(1, 1.2, 1),
  beamG = new THREE.CylinderGeometry(0.35, 0.35, 120, 8, 1, true);
export const orbMat = new THREE.MeshBasicMaterial({ color: 0xffc65c }),
  beamMat = new THREE.MeshBasicMaterial({
    color: 0xffc070,
    transparent: true,
    opacity: 0.2,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
export function placeOrb(o, at) {
  // 항상 도로 위 공중에 놓는다
  for (let k = 0; k < 30; k++) {
    const r = () => Math.floor(Math.random() * 7) - 3,
      f = Math.random() < 0.5,
      ci = Math.round((f ? at.x : at.z) / PITCH),
      cj = Math.round((f ? at.z : at.x) / PITCH),
      lim = (v) => clamp(v, -N + 1, N - 2),
      a = (lim(ci + r()) + 0.5) * PITCH,
      b = lim(cj + r()) * PITCH + (Math.random() - 0.5) * 36;
    o.position.set(f ? a : b, 11 + Math.random() * 24, f ? b : a);
    if (
      o.position.distanceTo(at) > 30 &&
      !near(o.position.x - 3, o.position.z - 3, o.position.x + 3, o.position.z + 3).some(
        (b) =>
          o.position.x > b.x0 - 2 &&
          o.position.x < b.x1 + 2 &&
          o.position.z > b.z0 - 2 &&
          o.position.z < b.z1 + 2 &&
          o.position.y > b.y0 - 3 &&
          o.position.y < b.y1 + 3,
      ) &&
      orbs.every((q) => q === o || q.position.distanceTo(o.position) > 24)
    )
      break;
  }
}
for (let i = 0; i < 14; i++) {
  const o = new THREE.Mesh(orbG, orbMat);
  const cap = mat(0x7a3f4e);
  add(o, new THREE.CylinderGeometry(0.4, 0.55, 0.25, 10), cap, 0, 1.05, 0);
  add(o, new THREE.CylinderGeometry(0.55, 0.4, 0.25, 10), cap, 0, -1.05, 0);
  o.add(new THREE.Mesh(beamG, beamMat));
  orbs.push(o);
  scene.add(o);
}
