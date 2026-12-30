// 충격 전파: 착지, 벽 충돌, 스킬이 모두 shock() 하나로 모이고 사람·물건·차·나무가 각자 반응한다
import * as THREE from 'three';
import { PI, UP, V, FWD, clamp } from './core.js';
import { scene } from './view.js';
import { canvasTex } from './city.js';
import { emit, dust, rv, spark } from './fx.js';
import { RAPIER, world, GROUP, bodyMatrix } from './physics.js';
import { join, paint } from './geo.js';

export const listeners = []; // (위치, 방향, 세기 0~1.8, 반경)
export function shock(p, n, pow, scare = true) {
  const r = 2.5 + pow * 11;
  for (const f of listeners) f(p, n, pow, r, scare);
  if (pow > 0.38) crack(p, n, 1 + pow * 2.6);
  if (pow > 0.3) rubble(p, n, pow);
}

/* 균열 자국: 오래된 것부터 다시 쓴다 */
const CN = 40;
const tex = canvasTex(256, 256, (g) => {
  g.clearRect(0, 0, 256, 256);
  g.lineCap = 'round';
  const walk = (x, y, a, len, w) => {
    while (len > 0 && w > 0.4) {
      const s = 7 + Math.random() * 9,
        X = x + Math.cos(a) * s,
        Y = y + Math.sin(a) * s;
      g.strokeStyle = `rgba(16,12,18,${Math.min(0.95, 0.35 + w * 0.2)})`;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(X, Y);
      g.stroke();
      if (Math.random() < 0.28) walk(X, Y, a + (Math.random() < 0.5 ? 0.8 : -0.8), len * 0.5, w * 0.6);
      x = X;
      y = Y;
      a += (Math.random() - 0.5) * 0.7;
      len -= s;
      w *= 0.93;
    }
  };
  // 굵은 줄기 일곱, 사이를 잇는 조각난 고리, 가는 실금
  const N = 7,
    ray = Array.from({ length: N }, (_, i) => (i / N) * PI * 2 + Math.random() * 0.5);
  for (const a of ray) walk(128, 128, a, 78 + Math.random() * 40, 3.6);
  for (const R of [26, 46, 70])
    for (let i = 0; i < N; i++) {
      if (Math.random() < 0.3 + R * 0.005) continue;
      const a = ray[i],
        b = ray[(i + 1) % N] + (i === N - 1 ? PI * 2 : 0);
      g.strokeStyle = `rgba(16,12,18,${0.62 - R * 0.005})`;
      g.lineWidth = 1.9 - R * 0.012;
      g.beginPath();
      for (let k = 0; k <= 5; k++) {
        const t = a + ((b - a) * k) / 5,
          q = R * (0.86 + Math.random() * 0.26);
        g.lineTo(128 + Math.cos(t) * q, 128 + Math.sin(t) * q);
      }
      g.stroke();
    }
  for (let i = 0; i < 16; i++) walk(128 + rv() * 30, 128 + rv() * 30, Math.random() * 6.3, 26 + Math.random() * 30, 1.2);
  const d = g.createRadialGradient(128, 128, 2, 128, 128, 46);
  d.addColorStop(0, 'rgba(14,10,16,.6)');
  d.addColorStop(1, 'rgba(14,10,16,0)');
  g.fillStyle = d;
  g.fillRect(0, 0, 256, 256);
});
const cracks = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    roughness: 1,
  }),
  CN,
);
cracks.instanceMatrix.array.fill(0);
cracks.frustumCulled = false;
scene.add(cracks);
let ci = 0;
const _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  _s = V(),
  _p = V(),
  _v = V();
export function crack(p, n, size) {
  _q.setFromUnitVectors(FWD, n).multiply(_r.setFromAxisAngle(FWD, Math.random() * 6));
  cracks.setMatrixAt((ci = (ci + 1) % CN), _m.compose(_p.copy(p).addScaledVector(n, 0.02), _q, _s.setScalar(size)));
  cracks.instanceMatrix.needsUpdate = true;
}

/* 파편: 실제로 튀고 구르는 강체 */
const RN = 36,
  rocks = [];
let ri = 0,
  rockM;
export function initRubble() {
  const g = new THREE.DodecahedronGeometry(0.13, 0),
    a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const k = 1 + Math.sin(a.getX(i) * 91 + a.getY(i) * 57 + a.getZ(i) * 33) * 0.22;
    a.setXYZ(i, a.getX(i) * k, a.getY(i) * k * 0.75, a.getZ(i) * k);
  }
  g.computeVertexNormals();
  rockM = new THREE.InstancedMesh(join(paint(g, '#76757a')), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), RN);
  rockM.instanceMatrix.array.fill(0);
  rockM.frustumCulled = false;
  rockM.castShadow = true;
  scene.add(rockM);
  for (let i = 0; i < RN; i++) {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -50, 0).setAngularDamping(1).setEnabled(false));
    world.createCollider(RAPIER.ColliderDesc.ball(0.1).setMass(2).setFriction(0.9).setRestitution(0.3).setCollisionGroups(GROUP.body), b);
    rocks.push({ b, t: 0 });
  }
}
function rubble(p, n, pow) {
  for (let i = 0; i < Math.min(14, (3 + pow * 9) | 0); i++) {
    const o = rocks[(ri = (ri + 1) % RN)];
    o.t = 5 + Math.random() * 3;
    o.b.setEnabled(true);
    o.b.setTranslation({ x: p.x + n.x * 0.3 + rv() * 0.4, y: p.y + 0.25 + n.y * 0.2, z: p.z + n.z * 0.3 + rv() * 0.4 }, true);
    o.b.setLinvel({ x: n.x * 4 + rv() * 5 * pow, y: 2 + Math.random() * 6 * pow, z: n.z * 4 + rv() * 5 * pow }, true);
    o.b.setAngvel({ x: rv() * 20, y: rv() * 20, z: rv() * 20 }, true);
  }
}
export function updateRubble(dt) {
  let ch = false;
  rocks.forEach((o, i) => {
    if (o.t <= 0) return;
    o.t -= dt;
    ch = true;
    if (o.t <= 0) {
      o.b.setEnabled(false);
      rockM.setMatrixAt(i, _m.makeScale(0, 0, 0));
      return;
    }
    bodyMatrix(o.b, _m);
    _m.scale(_s.setScalar((0.45 + ((i * 0.618) % 1) * 0.95) * Math.min(1, o.t * 2))); // 크고 작은 조각이 섞이게
    rockM.setMatrixAt(i, _m);
  });
  if (ch) rockM.instanceMatrix.needsUpdate = true;
}
// 유리 파편과 불꽃
export function glass(p, v, n = 16) {
  for (let i = 0; i < n; i++)
    emit(p, _v.set(v.x * 0.25 + rv() * 5, 2 + Math.random() * 5, v.z * 0.25 + rv() * 5), {
      c: i % 3 ? 0xbfe6ff : 0xffffff,
      size: 0.1 + (i % 4) * 0.035,
      life: 1,
      g: 18,
      drag: 0.3,
      a: 1,
    });
}
export function clang(p, v, k) {
  spark(p, (4 + k) | 0, 4 + k * 0.4, v);
  dust(p, 3, 1.5, 0.25);
}
