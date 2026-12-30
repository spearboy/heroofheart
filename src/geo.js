// 모델링 도구: 색을 입힌 기본 도형을 만들고 하나로 합친다
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PI } from './core.js';

const _c = new THREE.Color();
// 꼭짓점 색을 칠하고, 합칠 수 있도록 속성을 통일한다
export function paint(g, color = '#fff') {
  const q = g.index ? g.toNonIndexed() : g;
  if (q !== g) g.dispose();
  for (const k of Object.keys(q.attributes)) if (!['position', 'normal'].includes(k)) q.deleteAttribute(k);
  const n = q.attributes.position.count,
    a = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) a.set([_c.r, _c.g, _c.b], i * 3);
  q.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return q;
}
export const join = (...parts) => mergeGeometries(parts.flat(9));
export const box = (c, w, h, d, x = 0, y = 0, z = 0) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
export const rbox = (c, w, h, d, r, x = 0, y = 0, z = 0) => paint(new RoundedBoxGeometry(w, h, d, r > 0.06 ? 2 : 1, r).translate(x, y, z), c);
export const cyl = (c, r0, r1, h, x = 0, y = 0, z = 0, n = 12) => paint(new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y, z), c);
export const orb = (c, r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, a = 12, b = 9) =>
  paint(new THREE.SphereGeometry(r, a, b).scale(sx, sy, sz).translate(x, y, z), c);
export const ringG = (c, r, t, x = 0, y = 0, z = 0, arc = PI * 2) =>
  paint(new THREE.TorusGeometry(r, t, 6, 20, arc).rotateX(PI / 2).translate(x, y, z), c);
// [높이, 반지름] 목록을 돌려 만든 회전체. sx, sz 로 납작하게
export const turn = (c, pts, sx = 1, sz = 1, n = 14) =>
  paint(
    new THREE.LatheGeometry(
      pts.map(([y, r]) => new THREE.Vector2(Math.max(r, 0.0001), y)),
      n,
    ).scale(sx, 1, sz),
    c,
  );
// 옆모습 [z, y] 를 x 방향으로 밀어낸 입체 (차체)
export function slab(c, pts, w, bevel = 0.05) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  return paint(
    new THREE.ExtrudeGeometry(s, {
      depth: w - bevel * 2,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 2,
      steps: 1,
    })
      .translate(0, 0, -(w - bevel * 2) / 2)
      .rotateY(-PI / 2),
    c,
  );
}
