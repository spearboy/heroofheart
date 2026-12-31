import * as THREE from 'three';
import { PI } from './core.js';
import { cyl, join, ringG } from './geo.js';
import { cbox, finish, surf } from './surface.js';
export function bikeParts() {
  const mat = surf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }), 'shop'),
    K = '#141418',
    M = { [K]: [0.3, 1], '#8a8d92': [0.25, 1], '#0c0c0e': [0.9] },
    p = (...g) => ({ geo: finish(join(...g), M, { floor: false }), mat });
  return {
    body: p(cbox(K, 0.3, 0.26, 0.6, 0.05, 0, 0.78, 0.2), cbox('#0c0c0e', 0.34, 0.12, 0.6, 0.05, 0, 0.66, -0.3), cbox('#8a8d92', 0.34, 0.36, 0.42, 0.04, 0, 0.42, 0.05), cbox(K, 0.2, 0.1, 0.7, 0.04, 0, 0.74, -0.8)),
    fork: p(cyl('#8a8d92', 0.03, 0.03, 0.8, 0.1, 0, 0).rotateX(-0.5).translate(0, -0.3, 0.16), cyl('#8a8d92', 0.03, 0.03, 0.8, -0.1, 0, 0).rotateX(-0.5).translate(0, -0.3, 0.16), cbox('#8a8d92', 0.7, 0.03, 0.03, 0.01, 0, 0.18, -0.16), cbox(K, 0.2, 0.2, 0.16, 0.04, 0, 0, 0.14)),
    wheel: p(ringG('#0c0c0e', 0.27, 0.07).rotateY(PI / 2), cyl('#8a8d92', 0.2, 0.2, 0.05).rotateZ(PI / 2)),
  };
}
