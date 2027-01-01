// 속박 두 가지: 술래잡기에서 잡힌 영웅(drawTie)과 사슬로 잡힌 시민과 적(drawHold). 술래잡기에서 잡힌 사람을 술래의 줄로 감는다. 몸통과 팔을 네 바퀴 반, 발목을 두 바퀴 감고 자세를 따라간다
import * as THREE from 'three';
import { PI, V, clamp, cos, sin } from './core.js';
import { h01 } from './city.js';
import { ROPES, linkMat } from './rig.js';
import { scene } from './view.js';

const K = [0.46, 0.5, 0.23, 0.36, 0.42], // 줄마다 고리 크기
  SEG = 120,
  DEEP = [0.165, 0.2, 0.145, 0.15, 0.145], // 영웅마다 가슴 두께
  X = V(),
  Y = V(),
  Z = V(),
  p0 = V(),
  p1 = V(),
  c = V(),
  M = new THREE.Matrix4(),
  I = new THREE.Matrix4(),
  q = new THREE.Quaternion(),
  s = V(),
  t = V();
export function tie(ci) {
  const d = ROPES[ci],
    m = new THREE.MeshStandardMaterial({ color: d.color, emissive: d.glow, emissiveIntensity: d.gi, roughness: 0.4, metalness: ci < 2 ? 0.7 : 0.1, side: THREE.DoubleSide }),
    r = Math.max(d.core, ci === 0 || ci === 2 ? 0 : 0.012),
    core = new THREE.InstancedMesh(new THREE.CylinderGeometry(r || 0.01, r || 0.01, 1, 6), m, SEG),
    geo = d.link(),
    lm = d.hot ? linkMat(d, m.clone()) : geo.attributes.color ? Object.assign(m.clone(), { vertexColors: true, roughness: 0.5 }) : m, // 제피라의 줄무늬 천은 꼭짓점 색으로 칠한다
    links = new THREE.InstancedMesh(geo, lm, SEG);
  core.visible = r > 0;
  for (const o of [core, links]) {
    o.frustumCulled = false;
    scene.add(o);
  }
  links.castShadow = true;
  return { ci, d, core, links, gap: d.gap * K[ci], free: () => (m.dispose(), lm.dispose(), [core, links].forEach((o) => (scene.remove(o), o.geometry.dispose(), o.dispose()))) };
}
// 몸통 좌표(가슴 기준)에서 팔까지 감싸는 타원의 반지름
const arm = [];
function girth(R) {
  I.copy(R.J.chest.matrixWorld).invert();
  arm.length = 0;
  for (const n of ['sh', 'el', 'wr']) {
    let w = 0,
      y = 0;
    for (const e of ['L', 'R']) {
      R.J[n + e].getWorldPosition(t).applyMatrix4(I);
      w = Math.max(w, Math.abs(t.x));
      y += t.y / 2;
    }
    arm.push([y, w]);
  }
}
const wide = (y) => {
  const [a, b, e] = arm;
  const [u, v] = y > b[0] ? [a, b] : [b, e],
    k = clamp((y - v[0]) / (u[0] - v[0] || 1), 0, 1);
  return v[1] + (u[1] - v[1]) * k + 0.045;
};
// u 0~1: 앞의 78%는 몸통, 나머지는 발목
function at(R, B, u, T, o) {
  const J = R.J,
    e = clamp(T / 0.55 - u * 0.75, 0, 1), // 감기는 순서대로 조여 든다
    loose = (1 - e * e * (3 - 2 * e)) * 0.55 + 0.012 * sin(R.clock * 9 + u * 30) * (R.S.v.lengthSq() < 0.1 ? 1 : 0);
  let a;
  if (u < 0.78) {
    const k = u / 0.78,
      y = arm[1][0] - 0.13 + k * (arm[0][0] - 0.1 - arm[1][0] + 0.13);
    a = k * 4.5 * 2 * PI + 0.6;
    o.set(sin(a) * (wide(y) + loose), y + sin(a * 0.5 + 1) * 0.036, cos(a) * (DEEP[R.ci] + loose) + 0.012);
    X.set(sin(a), 0, cos(a) * 1.4).normalize();
    R.J.chest.localToWorld(o);
    X.transformDirection(J.chest.matrixWorld);
  } else {
    const k = (u - 0.78) / 0.22;
    a = k * 2.2 * 2 * PI;
    J.anL.getWorldPosition(p0);
    J.anR.getWorldPosition(p1);
    c.addVectors(p0, p1).multiplyScalar(0.5);
    Y.subVectors(p0, p1);
    const w = Y.length() / 2;
    Y.normalize(); // 두 발목을 잇는 방향
    Z.setFromMatrixColumn(J.knL.matrixWorld, 1).normalize(); // 정강이 방향
    s.crossVectors(Y, Z).normalize();
    X.copy(Y).multiplyScalar(sin(a)).addScaledVector(s, cos(a));
    o.copy(c).addScaledVector(Y, sin(a) * (w + 0.075 + loose)).addScaledVector(s, cos(a) * (0.085 + loose)).addScaledVector(Z, 0.05 + k * 0.09);
  }
  if (B.ci === 3) {
    const n = Math.floor(R.clock * 18); // 번개는 매 순간 꺾임이 바뀐다
    o.addScaledVector(X, (h01(Math.round(u * SEG), n, 3) - 0.3) * 0.045);
  }
  return X; // 바깥쪽
}
const a0 = V(),
  a1 = V(),
  out = V();
export function drawTie(R, B, T) {
  R.root.updateMatrixWorld(true);
  girth(R);
  coil(B, R.clock, (u) => at(R, B, u, T, a1));
}
// 잡힌 사람: 가슴과 두 팔을 네 바퀴 감는다. C 는 가슴의 행렬, k 는 몸 두께(r.w). 0.28 과 0.205 는 옷과 팔의 바깥을 재어 정했다
// pack: 배낭이 등 뒤로 나온 만큼. 등 쪽 반 바퀴를 그만큼 넓게 돌아 배낭을 뚫지 않는다
export function drawHold(C, B, T, clock, k = 1, pack = 0) {
  coil(B, clock, (u) => {
    const e = clamp(T / 0.3 - u * 0.6, 0, 1),
      loose = (1 - e * e * (3 - 2 * e)) * 0.5,
      a = u * 4 * 2 * PI;
    a1.set(sin(a) * (0.28 * k + loose), 0.27 - u * 0.27 + sin(a + 1) * 0.02, cos(a) * (0.205 * k + loose + (cos(a) < 0 ? pack : 0)) + 0.015).applyMatrix4(C);
    return X.set(sin(a), 0, cos(a) * 1.5).normalize().transformDirection(C);
  });
}
function coil(B, clock, step) {
  const { core, links, d, ci } = B;
  step(0);
  a0.copy(a1);
  let n = 0;
  for (let i = 0; i < SEG; i++) {
    out.copy(step((i + 1) / SEG));
    t.subVectors(a1, a0);
    const l = t.length() || 1e-4;
    t.divideScalar(l);
    // 몸통에서 발목으로 건너가는 한 칸은 그리지 않는다
    const jump = l > 0.4;
    s.crossVectors(t, out).normalize();
    out.crossVectors(s, t);
    M.makeBasis(s, t, out);
    q.setFromRotationMatrix(M);
    c.addVectors(a0, a1).multiplyScalar(0.5);
    core.setMatrixAt(i, M.compose(c, q, X.set(jump ? 0 : 1, l * 1.05, jump ? 0 : 1)));
    if (!jump) {
      const k = K[ci];
      if (ci !== 2) q.multiply(_r.setFromAxisAngle(UPY, d.turn(i, clock)));
      links.setMatrixAt(n++, M.compose(c, q, X.set(k, ci === 2 ? l / 0.13 : ci > 2 ? k : l / (d.gap * 0.86), k)));
    }
    a0.copy(a1);
  }
  links.count = n;
  core.instanceMatrix.needsUpdate = links.instanceMatrix.needsUpdate = true;
}
const _r = new THREE.Quaternion(),
  UPY = V(0, 1, 0);
