// 주인공 주변 블록만 살려 두는 공용 스트리밍. 한 프레임에 조금씩 만들어 끊김을 막는다
import * as THREE from 'three';
import { N, PITCH } from './city.js';
import { Q, camera, gfx } from './view.js';

export class BlockPool {
  constructor(r, enter, leave) {
    Object.assign(this, { r, enter, leave, live: new Map() });
    this.free = Array.from({ length: (2 * r + 1) ** 2 }, (_, i) => i);
  }
  update(x, z, budget = 1) {
    const ci = Math.round(x / PITCH),
      cj = Math.round(z / PITCH),
      r = this.r;
    if (ci === this.ci && cj === this.cj && this.full) return;
    this.ci = ci;
    this.cj = cj;
    for (const [k, b] of this.live)
      if (Math.abs(b.i - ci) > r || Math.abs(b.j - cj) > r) {
        this.leave(b);
        this.free.push(b.slot);
        this.live.delete(k);
      }
    const want = [];
    for (let i = ci - r; i <= ci + r; i++)
      for (let j = cj - r; j <= cj + r; j++)
        if (Math.abs(i) <= N && Math.abs(j) <= N && !this.live.has(i * 1000 + j)) want.push([Math.hypot(i - ci, j - cj), i, j]);
    want.sort((a, b) => a[0] - b[0]);
    this.full = want.length <= budget;
    for (const [, i, j] of want.slice(0, budget)) {
      const b = { i, j, x: i * PITCH, z: j * PITCH, slot: this.free.pop() };
      this.live.set(i * 1000 + j, b);
      this.enter(b);
    }
  }
}
// 종류별 인스턴스 묶음. 자리를 빌려 주고 돌려받는다. 실제로는 보이는 것만 앞에서부터 채워 그린다
const all = [];
export class Slots {
  // full: 모든 자리를 처음부터 쓴다. far: 크기로 정하는 대신 직접 정한 보이는 거리
  constructor(mesh, full = false, far = 0) {
    const n = mesh.count,
      g = mesh.geometry;
    this.mesh = mesh;
    this.src = new Float32Array(n * 16);
    this.col = mesh.instanceColor?.array.slice() ?? null;
    this.far = far;
    mesh.slots = this;
    mesh.frustumCulled = false;
    mesh.count = 0;
    g.computeBoundingSphere();
    this.c = g.boundingSphere.center.length();
    this.r = g.boundingSphere.radius;
    this.free = Array.from({ length: n }, (_, i) => n - 1 - i);
    this.used = new Set();
    if (full) for (let i = 0; i < n; i++) this.take();
    all.push(this);
  }
  take() {
    const i = this.free.pop() ?? -1;
    if (i >= 0) this.used.add(i);
    return i;
  }
  give(i) {
    if (!this.used.delete(i)) return;
    this.src[i * 16] = 0;
    this.free.push(i);
  }
  set(i, m) {
    if (i >= 0) m.toArray(this.src, i * 16);
  }
  tint(i, c) {
    c.toArray(this.col, i * 3);
  }
}
const fr = new THREE.Frustum(),
  pv = new THREE.Matrix4(),
  ball = new THREE.Sphere();
export function cullSlots(hero) {
  camera.updateMatrixWorld();
  fr.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const C = camera.position,
    far = [34, 48, 70, 85, 110][gfx()];
  for (const t of all) {
    const m = t.mesh;
    if (!m.visible) continue;
    const s = t.src,
      A = m.instanceMatrix.array,
      K = m.instanceColor?.array,
      keep = m.castShadow ? Math.min(30, Q.area * 0.5) : 0;
    let n = 0;
    for (const i of t.used) {
      const o = i * 16,
        x = s[o + 12],
        y = s[o + 13],
        z = s[o + 14],
        k = Math.max(Math.abs(s[o]) + Math.abs(s[o + 2]), Math.abs(s[o + 5]), Math.abs(s[o + 8]) + Math.abs(s[o + 10])),
        r = (t.c + t.r) * k,
        d = Math.sqrt((x - C.x) ** 2 + (y - C.y) ** 2 + (z - C.z) ** 2); // Math.hypot 은 느리다: 자리마다 도는 곳이라 직접 센다
      if (!k || d > (t.far || far * Math.min(1.4, 0.45 + r * 0.45)) || (t.roof && y - C.y > d * 0.4)) continue; // 작은 물건일수록 가까이에서만. 올려다보는 지붕 위의 낮은 물건(roof)은 난간에 가린다
      ball.center.set(x, y, z);
      ball.radius = r;
      if ((x - hero.x) ** 2 + (z - hero.z) ** 2 > keep * keep && !fr.intersectsSphere(ball)) continue;
      for (let q = 0; q < 16; q++) A[n * 16 + q] = s[o + q];
      if (K) for (let q = 0; q < 3; q++) K[n * 3 + q] = t.col[i * 3 + q];
      n++;
    }
    m.count = n;
    for (const a of [m.instanceMatrix, m.instanceColor]) {
      if (!a || !n) continue;
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
  }
}
