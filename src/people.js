import { surf } from './surface.js';
// 시민: 보도를 걷고 신호를 지키며 길을 건너고, 주인공이 일으킨 일에 성격대로 반응한다
import * as THREE from 'three';
import { G, S, PI, UP, V, HH, clamp, damp, sin, cos, wrap } from './core.js';
import { PITCH, N, h01, shore, wet } from './city.js';
import { scene, camera } from './view.js';
import { FOES, PARTS, PEOPLE, DIM } from './peopleParts.js';
import { T as W, hour } from './time.js';
import { RAPIER, world, GROUP } from './physics.js';
import { listeners } from './impact.js';
import { walkers, cars } from './cars.js';
import { greenLeft } from './traffic.js';
import { dust, rv } from './fx.js';
import { sfx } from './audio.js';
import { RIGID, armShift, beginPeople, endPeople, look, people, put, stagePeople } from './peopleSkin.js';

export const COUNT = 200; // 100종이 두 명씩
const { TH, SH, UA } = DIM,
  NEAR = 105,
  MAXDOLL = 10,
  MAXALL = 18; // 적까지 합친 래그돌 한도
const JN = ['hips', 'chest', 'head', 'shL', 'elL', 'shR', 'elR', 'hipL', 'knL', 'anL', 'hipR', 'knR', 'anR'];
const REST = {
  hips: [null, 0, 0, 0],
  chest: ['hips', 0, 0.1, 0],
  head: ['chest', 0, 0.4, 0],
  shL: ['chest', 0.165, 0.305, 0],
  elL: ['shL', 0, -UA, 0],
  shR: ['chest', -0.165, 0.305, 0],
  elR: ['shR', 0, -UA, 0],
  hipL: ['hips', 0.086, -0.05, 0],
  knL: ['hipL', 0, -TH, 0],
  anL: ['knL', 0, -SH, 0],
  hipR: ['hips', -0.086, -0.05, 0],
  knR: ['hipR', 0, -TH, 0],
  anR: ['knR', 0, -SH, 0],
};
export const crowd = [],
  foes = [];
const parts = {},
  dolls = new Set(),
  CORNER = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ];
const _eye = V(),
  _v = V(),
  _w = V(),
  _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _s = V(),
  _m = new THREE.Matrix4(),
  _e = new THREE.Euler(),
  rand = Math.random,
  ARM = { s: new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.22), e: new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.1) }; // 묶인 팔: 윗팔과 아랫팔이 가슴 기준으로 뒤로 기우는 각도

const UMB = ['#2b2f3a', '#a83c3c', '#2f5d8a', '#d9b54a', '#3f7a5a', '#7a4a86', '#e6e2da'];
function person(r, i) {
  const J = {},
    root = new THREE.Object3D();
  root.rotation.order = 'YXZ';
  for (const n of JN) {
    const [p, x, y, z] = REST[n],
      o = (J[n] = new THREE.Object3D());
    o.position.set(x, y, z);
    (p ? J[p] : root).add(o);
  }
  root.scale.setScalar(r.h);
  J.head.scale.setScalar(r.big);
  const has = (...k) => k.some((x) => r.items.includes(x));
  const p = {
    i,
    r,
    J,
    root,
    p: V(),
    v: V(),
    yaw: 0,
    y: 0,
    ph: rand() * 9,
    lane: 14.65 + rand() * 0.55,
    st: 'walk',
    t: 0,
    cool: 0,
    T: new Float32Array(17),
    C: new Float32Array(17),
    kr: 9,
    mark: 0,
    scared: 0,
    hop: 0,
    hv: 0,
    delay: 0,
    todo: null,
    idle: 4 + rand() * 25,
    skip: i % 3,
    dt: 0,
    armR: has('phone', 'coffee') ? 'up' : has('shopping', 'cane', 'umbrella', 'balloon', 'flowers') ? 'down' : '',
    armL: has('suitcase', 'tote', 'board') ? 'down' : '',
    parcel: has('parcel'),
    slots: [],
  };
  const col = new THREE.Color();
  for (const [k, c] of r.foe ? r.parts : [...r.parts, ['item_umbo', UMB[i % UMB.length]]]) {
    const q = parts[k];
    p.slots.push([q, -1, J[q.joint], k, col.set(c).toArray(), RIGID.test(k)]);
  }
  p.look = look(r); // 스킨 메시가 있으면 입은 부품과 색표, 없으면 null
  return p;
}
export function initPeople() {
  const mat = surf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 }), 'paint'),
    col = new THREE.Color(),
    need = {};
  const all = [...Array.from({ length: COUNT }, (_, i) => PEOPLE[i % 100]), ...FOES];
  for (const r of all) for (const [k] of r.parts) need[k] = (need[k] || 0) + 1;
  need.item_umbo = COUNT;
  for (const k in need) {
    const [joint, make, dy = 0] = PARTS[k],
      g = make().translate(0, dy, 0),
      m = new THREE.InstancedMesh(g, mat, need[k]);
    m.frustumCulled = false;
    m.castShadow = !/face|gasp|mark|cuff|glasses|shades|badge|hand|tie/.test(k);
    m.receiveShadow = true;
    m.instanceMatrix.array.fill(0);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m);
    parts[k] = {
      m,
      joint,
      live: 0,
      girth: joint !== 'head' && !/hand|shoe|boot|heel|umbo/.test(k),
      small: /face|cuff|badge|glasses|shades|beard|vshirt|tie|phones|hand/.test(k), // 멀리서는 그리지 않는 부품
    };
    m.setColorAt(0, col);
    m.count = 0;
  }
  stagePeople();
  all.forEach((r, i) => {
    const p = person(r, i);
    if (r.foe) {
      p.st = 'off';
      foes.push(p);
    } else {
      crowd.push(p);
      spawn(p, true);
    }
  });
  listeners.push((at, n, pow, r, scare) => {
    if (scare && (n.y > 0.5 || at.y < 14))
      for (const p of crowd) {
        const d = p.p.distanceTo(at);
        if (d < r * 1.7 + 3) react(p, at, clamp(pow * (1.25 - d / (r * 1.7 + 3)), 0.05, 1.6), pow);
      }
  });
}
/* ───── 길 찾기 ───── */
const cx = (p) => p.bi * PITCH,
  cz = (p) => p.bj * PITCH;
// 시간대와 날씨에 따라 거리로 나올 확률
const DAY = {
  회사원: [7, 9.5, 1, 12, 13.5, 0.9, 18, 20, 1, 0.3],
  학생: [7.5, 9, 1, 15, 18, 1, 18, 21, 0.6, 0.12],
  '조깅하는 사람': [5, 9, 1, 17, 22, 1, 0, 0, 0, 0.35],
  관광객: [9, 21, 1, 0, 0, 0, 0, 0, 0, 0.05],
  어르신: [5, 11, 1, 14, 17, 0.8, 0, 0, 0, 0.25],
  어린이: [8, 18.5, 0.9, 0, 0, 0, 0, 0, 0, 0],
  '거리 음악가': [14, 24, 1, 0, 2, 0.8, 0, 0, 0, 0.1],
  '펑크 로커': [16, 24, 1, 0, 4, 1, 0, 0, 0, 0.15],
  경비원: [0, 24, 0.9, 0, 0, 0, 0, 0, 0, 0.9],
  '장 보는 사람': [9, 20, 1, 0, 0, 0, 0, 0, 0, 0.08],
};
export function outside(p) {
  const h = hour(),
    d = DAY[p.r.job] || [6.5, 21, 0.95, 21, 24, 0.45, 0, 0, 0, 0.1];
  let w = d[9];
  for (let i = 0; i < 9; i += 3) if (h >= d[i] && h < d[i + 1]) w = Math.max(w, d[i + 2]);
  if (h > 9.5 && h < 17 && w < 0.55 && w > 0) w = 0.55;
  w *= 1 - W.rain * 0.45 - (W.snow > 0.7 ? 0.45 : 0) - (W.fog > 0.8 ? 0.15 : 0);
  return w;
}
const away = (p) => {
  p.st = 'off';
  p.nap = 6 + rand() * 14;
};
function spawn(p, first) {
  if (p.r.foe) {
    p.st = 'off';
    return;
  }
  p.off = false;
  p.st = 'walk';
  p.todo = null;
  p.mark = p.scared = p.hop = p.hv = 0;
  p.v.set(0, 0, 0);
  const ci = Math.round(S.p.x / PITCH),
    cj = Math.round(S.p.z / PITCH);
  for (let k = 0; k < 14; k++) {
    p.bi = clamp(ci + ((rand() * 5) | 0) - 2, -N, N);
    p.bj = clamp(cj + ((rand() * 5) | 0) - 2, -N, N);
    if (wet(p.bi, p.bj)) continue;
    p.k = (rand() * 4) | 0;
    p.dir = rand() < 0.5 ? 1 : -1;
    const [a, b] = CORNER[p.k],
      [c, d] = CORNER[(p.k + 4 - p.dir) % 4],
      u = rand();
    p.p.set(cx(p) + (a + (c - a) * u) * p.lane, 0.12, cz(p) + (b + (d - b) * u) * p.lane);
    const q = Math.hypot(p.p.x - S.p.x, p.p.z - S.p.z);
    if (q < NEAR - 4 && (first || q > 55)) break;
  }
  if (wet(p.bi, p.bj)) return away(p);
  goal(p);
  p.yaw = Math.atan2(p.gx - p.p.x, p.gz - p.p.z);
  p.C.fill(0);
  if (rand() > outside(p)) away(p);
}
function goal(p) {
  const [a, b] = CORNER[p.k];
  p.gx = cx(p) + a * p.lane;
  p.gz = cz(p) + b * p.lane;
}
function arrive(p) {
  if (p.cross) {
    p.cross = null;
  }
  const [a, b] = CORNER[p.k];
  if (rand() < 0.4) {
    // 길을 건넌다: 신호를 기다렸다가 맞은편 모서리로
    const ax = rand() < 0.5 ? 0 : 1,
      ni = p.bi + (ax ? 0 : a),
      nj = p.bj + (ax ? b : 0);
    if (Math.abs(ni) <= N && Math.abs(nj) <= N && !wet(ni, nj)) {
      p.st = 'wait';
      p.t = 0;
      p.cross = {
        ax,
        ni,
        nj,
        k: CORNER.findIndex(([x, z]) => x === (ax ? a : -a) && z === (ax ? -b : b)),
        yaw: ax ? (b > 0 ? 0 : PI) : (a * PI) / 2,
      };
      return;
    }
  }
  if (rand() < 0.1) p.dir *= -1;
  p.k = (p.k + p.dir + 4) % 4;
  goal(p);
}
function home(p) {
  // 놀란 뒤 가장 가까운 보도로 돌아간다
  p.bi = clamp(Math.round(p.p.x / PITCH), -N, N);
  p.bj = clamp(Math.round(p.p.z / PITCH), -N, N);
  if (wet(p.bi, p.bj)) {
    // 강변로 건너편 뭍의 칸으로
    const q = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [p.bi + a, p.bj + b]).filter(([a, b]) => Math.abs(a) <= N && Math.abs(b) <= N && !wet(a, b));
    if (!q.length) return away(p);
    [p.bi, p.bj] = q.sort((a, b) => Math.hypot(a[0] * PITCH - p.p.x, a[1] * PITCH - p.p.z) - Math.hypot(b[0] * PITCH - p.p.x, b[1] * PITCH - p.p.z))[0];
  }
  const x = p.p.x - cx(p),
    z = p.p.z - cz(p),
    sx = x < 0 ? -1 : 1,
    sz = z < 0 ? -1 : 1;
  const o = Math.abs(x) > Math.abs(z) ? [sx, rand() < 0.5 ? 1 : -1] : [rand() < 0.5 ? 1 : -1, sz];
  p.k = CORNER.findIndex((c) => c[0] === o[0] && c[1] === o[1]);
  p.cross = null;
  p.st = 'walk';
  p.t = 0;
  goal(p);
}
function keepOut(p) {
  // 물과 건물 안으로 들어가지 않는다
  shore(p.p, 0.9);
  const x = p.p.x - Math.round(p.p.x / PITCH) * PITCH,
    z = p.p.z - Math.round(p.p.z / PITCH) * PITCH,
    L = 14.55;
  if (Math.abs(x) < L && Math.abs(z) < L) {
    if (L - Math.abs(x) < L - Math.abs(z)) p.p.x += (x < 0 ? -1 : 1) * (L - Math.abs(x));
    else p.p.z += (z < 0 ? -1 : 1) * (L - Math.abs(z));
  }
}
const onRoad = (p) => {
  const x = Math.abs(p.p.x - Math.round(p.p.x / PITCH) * PITCH),
    z = Math.abs(p.p.z - Math.round(p.p.z / PITCH) * PITCH);
  return x > 17 || z > 17;
};

/* ───── 반응 ───── */
const BUSY = new Set(['doll', 'getup', 'off', 'cast']); // cast: 이야기 임무의 인물(mission.js)
export function react(p, at, k, pow = k) {
  if (BUSY.has(p.st)) return;
  // 강한 충격은 이미 놀란 사람도 날린다
  if (k > 0.95 && !p.r.gentle && p.p.distanceTo(at) < 4.5) {
    const d = _v.copy(p.p).sub(at).setY(0).normalize();
    knock(
      p,
      _w
        .copy(d)
        .multiplyScalar(5 + pow * 3)
        .setY(4 + pow),
    );
    p.todo = null;
    return;
  }
  if (p.todo || (p.scared > 0 && k < p.scared + 0.25)) return;
  const nerve = p.r.nerve + rv() * 0.3;
  let next;
  if (k > 0.6) next = nerve > 0.95 ? 'film' : nerve > 0.45 ? 'flee' : 'cower';
  else if (k > 0.25) next = nerve > 0.8 ? 'film' : nerve > 0.55 ? 'gawk' : nerve > 0.3 ? 'flee' : 'cower';
  else next = nerve > 0.75 ? 'cheer' : 'gawk';
  p.scared = k;
  p.todo = { next, at: at.clone(), k };
  p.delay = 0.03 + rand() * 0.22 + p.p.distanceTo(at) * 0.008; // 소리가 닿고 알아채는 시간
}
function startle(p) {
  const { at, k } = p.todo;
  p.next = p.todo;
  p.todo = null;
  p.st = 'flinch';
  p.t = 0;
  p.mark = 1;
  p.hv = 1.4 + k * 2.2;
  p.cross = null;
  p.yaw = Math.atan2(at.x - p.p.x, at.z - p.p.z);
  p.v
    .set(p.p.x - at.x, 0, p.p.z - at.z)
    .normalize()
    .multiplyScalar(1.2 + k * 2);
}
function dodge(p, h) {
  // 옆으로 폴짝 비켜선다
  const s = (p.p.x - h.p.x) * h.v.z - (p.p.z - h.p.z) * h.v.x > 0 ? 1 : -1,
    l = Math.hypot(h.v.x, h.v.z) || 1;
  p.st = 'flinch';
  p.t = 0;
  p.mark = 1;
  p.hv = 2.4;
  p.scared = 0.5;
  p.cool = 2.5;
  p.cross = null;
  p.v.set((h.v.z / l) * s * 4.6, 0, (-h.v.x / l) * s * 4.6);
  p.yaw = Math.atan2(h.p.x - p.p.x, h.p.z - p.p.z);
  p.next = { next: p.r.nerve > 0.6 ? 'gawk' : 'cower', at: h.p.clone(), k: 0.4 };
  p.todo = null;
}
/* ───── 래그돌: 넘어지는 동안만 강체 11개와 관절 10개를 만든다 ───── */
const DOLL = {
  hips: [7, 0.11, 0.05, 12],
  chest: [0.13, 0.12, 0.17, 22],
  head: [0.0, 0.11, 0.12, 5],
  shL: [0.09, 0.045, -0.14, 2.5],
  elL: [0.1, 0.038, -0.14, 2],
  shR: [0.09, 0.045, -0.14, 2.5],
  elR: [0.1, 0.038, -0.14, 2],
  hipL: [0.14, 0.068, -0.21, 8],
  knL: [0.15, 0.05, -0.22, 5],
  hipR: [0.14, 0.068, -0.21, 8],
  knR: [0.15, 0.05, -0.22, 5],
};
DOLL.hips[0] = 0.04;
// must: 한도가 차도 쓰러뜨린다(사슬에 묶을 때)
export function knock(p, v, must) {
  if (BUSY.has(p.st)) return;
  if (p.r.gentle || (!must && dolls.size >= (p.r.foe ? MAXALL : MAXDOLL))) {
    if (p.r.foe) {
      p.v.set(v.x * 0.6, 0, v.z * 0.6);
      return;
    }
    p.st = 'flinch';
    p.t = 0;
    p.mark = 1;
    p.hv = 2.2;
    p.scared = 0.6;
    p.v.set(v.x * 0.3, 0, v.z * 0.3).clampLength(0, 3.5);
    p.next = { next: 'cower', at: p.p.clone().sub(v), k: 0.4 };
    return;
  }
  const h = p.r.h,
    B = (p.B = {});
  p.st = 'doll';
  p.t = 0;
  p.rest = 0;
  p.mark = 1;
  p.todo = null;
  p.cross = null;
  dolls.add(p);
  p.root.updateMatrixWorld(true);
  for (const n in DOLL) {
    const [hl, r, oy, mass] = DOLL[n];
    p.J[n].matrixWorld.decompose(_v, _q, _s);
    const b = (B[n] = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(_v.x, _v.y + 0.03, _v.z)
        .setRotation(_q)
        .setLinearDamping(0.15)
        .setAngularDamping(1.6)
        .setAdditionalSolverIterations(4)
        .setCcdEnabled(n === 'hips' || n === 'chest'),
    ));
    const top = n === 'chest' || n === 'head' ? 1.15 : 0.85;
    b.setLinvel({ x: v.x * top + p.v.x + rv() * 0.4, y: v.y * top, z: v.z * top + p.v.z + rv() * 0.4 }, true);
    const side = n === 'hips' || n === 'chest',
      d = RAPIER.ColliderDesc.capsule(hl * h, r * h)
        .setTranslation(0, oy * h, 0)
        .setMass(mass)
        .setFriction(0.85)
        .setRestitution(0.08)
        .setCollisionGroups(GROUP.body);
    if (side) d.setRotation(_q2.setFromAxisAngle(_s.set(0, 0, 1), PI / 2));
    world.createCollider(d, b);
  }
  for (const n in DOLL) {
    const [par, x, y, z] = REST[n];
    if (!par) continue;
    const a = { x: x * h, y: y * h, z: z * h },
      o = { x: 0, y: 0, z: 0 };
    let j;
    if (/^(el|kn)/.test(n)) {
      j = world.createImpulseJoint(RAPIER.JointData.revolute(a, o, { x: 1, y: 0, z: 0 }), B[par], B[n], true);
      n[0] === 'e' ? j.setLimits(-2.3, -0.03) : j.setLimits(0.03, 2.3);
    } else {
      j = world.createImpulseJoint(RAPIER.JointData.spherical(a, o), B[par], B[n], true); // 근육 긴장: 목과 허리가 완전히 풀리지 않게
      const k = { chest: 160, head: 40 }[n] ?? 9;
      for (const ax of [RAPIER.JointAxis.AngX, RAPIER.JointAxis.AngY, RAPIER.JointAxis.AngZ]) j.configureMotorPosition?.(ax, 0, k, k * 0.12);
    }
    j.setContactsEnabled(false);
  }
}
function dollOff(p) {
  for (const n in p.B) world.removeRigidBody(p.B[n]);
  p.B = null;
  dolls.delete(p);
}
/* ───── 사슬에 묶인 사람: 래그돌인 채 잡은 영웅을 따라간다 (규칙은 combat.js) ───── */
// 묶였다는 표시는 영웅의 hold 하나뿐이다. 영웅이 놓거나 나가면 저절로 풀린다
export const holder = (p) => walkers.heroes?.find((h) => h.hold?.p === p);
export function limp(p, v) {
  if (p.st === 'getup' || p.st === 'off') {
    p.from = null;
    p.st = 'walk';
  }
  p.root.position.copy(p.p); // 아직 한 번도 그리지 않은 자리일 수 있다
  knock(p, v, true);
  tie(p, true);
  return p.st === 'doll';
}
// 묶인 몸은 제 팔다리끼리 부딪히지 않고 잘 미끄러져야 끌 때 경련하듯 떨지 않는다
export function tie(p, on) {
  for (const n in p.B) {
    const c = p.B[n].collider(0);
    c.setCollisionGroups(on ? GROUP.tied : GROUP.body);
    c.setFriction(on ? 0.3 : 0.85);
    p.B[n].setAngularDamping(on ? 3 : 1.6);
  }
}
const LEAD = { chest: 1, hips: 0.75 }, // 가슴이 먼저 끌리고 팔다리는 관절에 딸려 온다
  each = (p, f) => {
    for (const n in p.B) {
      const v = p.B[n].linvel();
      f(v, LEAD[n] ?? 0.4);
      p.B[n].setLinvel(v, true);
    }
  };
// 손(a, 속도 v)에서 L 보다 멀면 당긴다. 부위마다 모자란 속도만 채워야 몸이 튀어 나갔다 늘어지기를 되풀이하지 않는다.
// brake: 감아들이는 중이라 지나치게 빨리 오면 늦춘다
export function leash(p, a, v, L, brake) {
  const c = p.B.chest.translation(),
    d = _v.set(a.x - c.x, a.y - c.y, a.z - c.z).length();
  if (!(d > 0.01 && d < 200) || (d <= L && !brake)) return;
  _v.divideScalar(d);
  const want = v.dot(_v) + clamp((d - L) * 6, 0, 24);
  each(p, (q, w) => {
    let k = want - (q.x * _v.x + q.y * _v.y + q.z * _v.z);
    k = d > L && k > 0 ? Math.min(k, 40) * Math.max(w, Math.min(1, k / 12)) : brake ? Math.min(k, 0) * 0.2 : 0; // 세게 당길 때는 온몸을 함께 옮겨 관절이 늘어나지 않게 한다
    q.x += _v.x * k;
    q.y += _v.y * k;
    q.z += _v.z * k;
  });
}
// 공중에서는 영웅 아래(to)에 매달려 흔들린다. 이 힘이 없으면 줄 끝에서 영웅 둘레를 빙빙 돈다
export function sway(p, to, v, dt) {
  const c = p.B.chest.translation(),
    u = p.B.chest.linvel();
  _v.set((to.x - c.x) * 14 - (u.x - v.x) * 4, (to.y - c.y) * 14 - (u.y - v.y) * 4, (to.z - c.z) * 14 - (u.z - v.z) * 4).clampLength(0, 60).multiplyScalar(dt);
  if (Number.isFinite(_v.x + _v.y + _v.z))
    each(p, (q) => {
      q.x += _v.x;
      q.y += _v.y;
      q.z += _v.z;
    });
}
// 가슴을 to 로 이끈다. v 는 그 점이 움직이는 속도
export function lead(p, to, v) {
  const c = p.B.chest.translation();
  _v.set(to.x - c.x, to.y - c.y, to.z - c.z).multiplyScalar(12).add(v).clampLength(0, 60);
  if (Number.isFinite(_v.x + _v.y + _v.z))
    each(p, (q, w) => {
      w = 0.6 + w * 0.4;
      q.x += (_v.x - q.x) * w;
      q.y += (_v.y - q.y) * w;
      q.z += (_v.z - q.z) * w;
    });
}
// 몸 전체를 옮긴다. 다른 화면에서 따로 움직이던 사람을 잡은 사람 곁에 맞출 때 쓴다
export function carry(p, to) {
  const c = p.B.chest.translation(),
    x = to.x - c.x,
    y = to.y - c.y,
    z = to.z - c.z;
  for (const n in p.B) {
    const t = p.B[n].translation();
    p.B[n].setTranslation({ x: t.x + x, y: t.y + y, z: t.z + z }, true);
  }
}
export function toss(p, v) {
  for (const n in p.B) {
    p.B[n].setLinvel(v, true);
    p.B[n].setAngvel({ x: rv() * 4, y: rv() * 4, z: rv() * 4 }, true);
  }
}
function dollStep(p, dt) {
  p.t += dt;
  const h = p.r.h;
  _s.setScalar(h);
  for (const n in p.B) {
    const t = p.B[n].translation(),
      r = p.B[n].rotation();
    p.J[n].matrixWorld.compose(_v.set(t.x, t.y, t.z), _q.set(r.x, r.y, r.z, r.w), n === 'head' ? _w.setScalar(h * p.r.big) : _s);
  }
  for (const s of ['L', 'R']) p.J['an' + s].matrixWorld.multiplyMatrices(p.J['kn' + s].matrixWorld, _m.makeTranslation(0, -SH, 0));
  // 묶인 동안에는 팔이 몸통 옆에 붙어 보인다. 물리 몸은 그대로 두고 그리는 행렬만 바꾼다
  p.bind = damp(p.bind || 0, holder(p) ? 1 : 0, 12, dt);
  if (p.bind > 0.01)
    for (const n of ['shL', 'elL', 'shR', 'elR']) {
      const [a, x, y, z] = REST[n];
      _q.copy(p.B[n].rotation()).slerp(_q2.copy(p.B.chest.rotation()).multiply(ARM[n[0]]), p.bind);
      p.J[n].matrixWorld.compose(_v.set(x, y, z).applyMatrix4(p.J[a].matrixWorld), _q, _s);
    }
  const c = p.B.hips.translation(),
    v = p.B.hips.linvel();
  p.p.set(c.x, c.y, c.z);
  p.rest = Math.hypot(v.x, v.y, v.z) < 0.5 ? p.rest + dt : 0;
  if (holder(p)) p.t = p.rest = 0; // 묶인 동안에는 일어나지 않는다
  if (!Number.isFinite(c.x) || c.y < -3) {
    dollOff(p);
    spawn(p);
    return;
  }
  if ((p.rest > 0.9 && p.t > 1.6) || p.t > 6) {
    // 쓰러진 자세를 기억해 두고 일어나는 자세로 섞는다
    _v.set(0, 1, 0).applyQuaternion(_q.set(...((r) => [r.x, r.y, r.z, r.w])(p.B.chest.rotation())));
    p.yaw = Math.atan2(_v.x, _v.z);
    p.from = {};
    for (const n of JN) p.from[n] = p.J[n].matrixWorld.clone();
    if (c.y > 3) p.from = null; // 옥상에 떨어졌으면 아래 길에서 일어난다. 자세를 섞으면 날아 내려오는 것처럼 보인다
    dollOff(p);
    p.st = p.r.foe && p.hp <= 0 ? 'out' : 'getup';
    p.t = 0;
    p.p.y = onRoad(p) ? 0 : 0.12;
    p.v.set(0, 0, 0);
    keepOut(p);
  }
}
/* ───── 자세 ───── 0 허리 1·2 고개 3-5 왼팔 6-8 오른팔 9·10 엉덩이 11·12 무릎 13 비틀기 14 골반 흔들기 15 벌림 */
const set = (T, ...v) => {
  for (let i = 0; i < 17; i++) T[i] = v[i] || 0;
};
const GAIT = {
  walk: [1, 0.55, 0.02, 0, 0.03],
  fem: [1, 0.5, 0.01, 0.06, 0.01],
  old: [0.55, 0.3, 0.3, 0.02, 0.05],
  kid: [1.1, 0.8, 0.02, 0.03, 0.04],
  jog: [1.15, 0.75, 0.16, 0.02, 0.02],
  sway: [0.95, 0.7, 0.04, 0.07, 0.07],
  model: [1.15, 0.45, -0.04, 0.13, -0.02],
};
// 디딤 구간에는 발이 땅과 같은 속도로 뒤로 간다
const LEGS = [0, 0, 0, 0];
function stepLeg(i, ph, half, run, k, h) {
  const duty = 0.62 - run * 0.28,
    u = (((ph / (2 * PI)) % 1) + 1) % 1,
    span = (duty * half * 2) / h;
  let z,
    up = 0;
  if (u < duty) z = (0.5 - u / duty) * span;
  else {
    const q = (u - duty) / (1 - duty),
      e = q * q * (3 - 2 * q);
    z = (e - 0.5) * span;
    up = sin(q * PI) * (0.1 + run * 0.26) * (1.15 - 0.4 * q);
  }
  z *= k;
  const y = (TH + SH) * (0.975 - run * 0.05) - up * k,
    d = clamp(Math.hypot(z, y), 0.3, (TH + SH) * 0.995),
    a = Math.acos(clamp((TH * TH + d * d - SH * SH) / (2 * TH * d), -1, 1)),
    b = Math.acos(clamp((TH * TH + SH * SH - d * d) / (2 * TH * SH), -1, 1));
  LEGS[i] = -(Math.atan2(z, y) + a);
  LEGS[i + 1] = PI - b;
}
function gait(p, sp, dt) {
  const [amp, arm, lean, hip, abd] = GAIT[p.r.gait],
    run = clamp((sp - 2.2) / 2.2, 0, 1),
    k = clamp(sp / 0.5, 0, 1),
    T = p.T;
  const half = (0.72 + run * 0.62) * amp ** 0.4 * p.r.h, // 한 걸음 거리
    va = (p.i * 0.618) % 1,
    vb = (p.i * 0.383) % 1; // 사람마다 다른 팔, 비틀림, 골반
  p.ph += ((sp * dt) / half) * PI;
  const s = sin(p.ph),
    c = cos(p.ph),
    sw = arm * (0.75 + run * 0.8) * k * (0.7 + va * 0.6),
    acc = clamp((sp - (p.osp ?? sp)) / Math.max(dt, 0.008), -6, 6);
  p.osp = sp;
  p.ac = (p.ac || 0) + (acc - (p.ac || 0)) * Math.min(1, dt * 7);
  p.lk = k;
  stepLeg(0, p.ph - PI / 2, half, run, k, p.r.h);
  stepLeg(2, p.ph + PI / 2, half, run, k, p.r.h);
  set(
    T,
    lean + run * 0.16 + p.ac * 0.022,
    sin(p.ph * 2) * 0.015 * k,
    k > 0.5 ? clamp(sin(p.ph * 0.11 + p.i) * 1.6 - 1, 0, 0.5) * (p.i % 2 ? 1 : -1) : 0, // 가끔 옆을 둘러본다
    s * sw - va * 0.05,
    0.1 + run * 0.08 + vb * 0.04,
    -(0.18 + run * 1.3) - Math.max(0, -s) * 0.22 * k,
    -s * sw - va * 0.05,
    -0.1 - run * 0.08 - vb * 0.04,
    -(0.18 + run * 1.3) - Math.max(0, s) * 0.22 * k,
    LEGS[0],
    LEGS[2],
    LEGS[1],
    LEGS[3],
    s * (0.09 + vb * 0.07) * k,
    c * (hip + 0.02 + va * 0.03) * k,
    abd + 0.02,
  );
  if (p.r.gait === 'old') {
    T[1] = -0.18;
    T[11] += 0.18;
    T[12] += 0.18;
  }
  hold(p, run);
}
function hold(p, run = 0) {
  const T = p.T;
  if (p.parcel) {
    T[3] = T[6] = -0.62;
    T[4] = 0.1;
    T[7] = -0.1;
    T[5] = T[8] = -1.2;
    return;
  }
  if (p.armR === 'up' && run < 0.3) {
    T[6] = -0.55;
    T[7] = 0.06;
    T[8] = -1.75;
  } else if (p.armR) {
    T[6] = T[6] * 0.25 - 0.12;
    T[8] = -0.22;
  }
  if (p.armL) {
    T[3] *= 0.25;
    T[4] = 0.16;
    T[5] = -0.1;
  }
  if (p.umb) grasp(T);
}
// 펼친 우산은 가슴에 붙어 있다(peopleParts umbo). 손잡이(앞 0.22, 어깨 아래 0.185)에 손이 닿는 두 관절의 각도
function grasp(T) {
  T[6] = 0.24;
  T[7] = 0.05;
  T[8] = -2.1;
}
const lookAt = (p, h, T, w = 1) => {
  const dx = h.x - p.p.x,
    dz = h.z - p.p.z,
    dy = h.y - p.p.y - 1.5;
  T[2] = clamp(wrap(Math.atan2(dx, dz) - p.yaw), -1.15, 1.15) * w;
  T[1] = clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.95, 0.35) * w;
};
// 출근길은 서두르고, 우산 없이 비를 맞으면 뛰고, 폭염에는 느려진다
function mood(p) {
  const h = hour();
  let k = 1;
  if ((p.r.job === '회사원' || p.r.job === '학생') && h > 7 && h < 9.2) k = 1.3;
  if (W.rain > 0.25 && !p.umb && p.r.gait !== 'old') k = Math.max(k, 3.2 / p.r.pace);
  if (W.wx === 'heat') k *= 0.8;
  if (W.white > 0.4) k *= 0.85;
  return k;
}
function weatherArms(p, T) {
  if (p.parcel) return;
  if (p.umb) grasp(T);
  else if (W.rain > 0.25) {
    T[3] = -2.5;
    T[4] = -0.15;
    T[5] = -1.7;
    T[0] += 0.12;
    T[1] = 0.25;
  } else if (W.snow > 0.3 && p.i % 2) {
    T[3] = T[6] = -0.75;
    T[4] = -0.25;
    T[7] = 0.25;
    T[5] = T[8] = -1.95;
    T[0] += 0.1 + sin(p.t * 40) * 0.006;
  } else if (W.wx === 'heat' && p.i % 3 === 0) {
    T[6] = -1.2;
    T[7] = 0.1;
    T[8] = -1.9 + sin(G.clock * 14 + p.i) * 0.3;
  }
}
function act(p, dt, hero) {
  const T = p.T;
  p.t += dt;
  p.kr = 10;
  let speed = 0;
  const face = (x, z, k = 8) => {
    p.yaw += wrap(Math.atan2(x - p.p.x, z - p.p.z) - p.yaw) * (1 - Math.exp(-k * dt));
  };
  switch (p.st) {
    case 'walk': {
      const dx = p.gx - p.p.x,
        dz = p.gz - p.p.z,
        d = Math.hypot(dx, dz);
      speed = p.r.pace * (p.cross ? Math.max(1, 1.9 / p.r.pace) : 1) * mood(p);
      if (d < 0.35) {
        arrive(p);
        break;
      }
      face(p.gx, p.gz, 6);
      p.sv = p.v.length();
      p.sv += (speed - p.sv) * (1 - Math.exp(-4.5 * dt)); // 출발과 멈춤에 가감속
      p.v.set((dx / d) * p.sv, 0, (dz / d) * p.sv);
      gait(p, p.sv, dt);
      if (hero && p.i % 2 && hero.p.distanceToSquared(p.p) < 70) lookAt(p, hero.p, T, 0.65);
      weatherArms(p, T);
      if (!p.cross && (p.idle -= dt * (W.rain > 0.3 && !p.umb ? 0 : 1)) < 0) {
        p.idle = 12 + rand() * 30;
        p.st = 'idle';
        p.t = 0;
        p.stay = 2 + rand() * 6;
      }
      break;
    }
    case 'wait':
      p.v.multiplyScalar(Math.exp(-9 * dt));
      p.yaw += wrap(p.cross.yaw - p.yaw) * (1 - Math.exp(-5 * dt));
      gait(p, p.v.length(), dt);
      T[2] = sin(p.t * 0.9 + p.i) * 0.5;
      weatherArms(p, T);
      if (greenLeft(p.cross.ax ? 0 : 1) > 6.5 && p.t > 0.3 + (p.i % 5) * 0.15) {
        const c = p.cross;
        p.bi = c.ni;
        p.bj = c.nj;
        p.k = c.k;
        goal(p);
        p.st = 'walk';
      }
      break;
    case 'idle':
      p.v.multiplyScalar(Math.exp(-6 * dt));
      gait(p, p.v.length(), dt);
      T[14] = sin(p.t * 0.5 + p.i) * 0.05; // 짝다리
      T[2] = sin(p.t * 0.7 + p.i) * 0.6;
      T[0] += sin(p.t * 1.6) * 0.012;
      if (p.i % 3 === 0 && !p.parcel) {
        T[6] = -0.55;
        T[8] = -1.9;
        T[1] = 0.3;
        T[2] = 0;
      }
      weatherArms(p, T);
      if (p.t > p.stay) p.st = 'walk';
      break;
    case 'flinch':
      p.v.multiplyScalar(Math.exp(-3.5 * dt));
      p.kr = 24;
      set(T, -0.24, -0.12, 0, -1.75, 0.3, -1.7, -1.6, -0.3, -1.85, -0.75, -0.25, 0.95, 0.6, 0, 0, 0.12);
      if (p.t > 0.55 + (p.i % 4) * 0.08) {
        p.st = p.next.next;
        p.at = p.next.at;
        p.t = 0;
        p.stay = { flee: 2.6, cower: 2.2, film: 5, cheer: 2.6, gawk: 2.8 }[p.st] * (0.8 + rand() * 0.6);
      }
      break;
    case 'flee': {
      const dx = p.p.x - p.at.x,
        dz = p.p.z - p.at.z,
        l = Math.hypot(dx, dz) || 1;
      speed = p.r.gait === 'old' ? 1.9 : 4.4; // 벽을 따라 달아난다
      _v.set(dx / l, 0, dz / l);
      const x = p.p.x - Math.round(p.p.x / PITCH) * PITCH,
        z = p.p.z - Math.round(p.p.z / PITCH) * PITCH;
      if (Math.abs(x) > Math.abs(z)) _v.x *= 0.12;
      else _v.z *= 0.12;
      if (_v.length() < 0.35) _v.set(Math.abs(x) > Math.abs(z) ? 0 : 1, 0, Math.abs(x) > Math.abs(z) ? 1 : 0);
      _v.normalize();
      p.v.lerp(_v.multiplyScalar(speed), 1 - Math.exp(-6 * dt));
      face(p.p.x + p.v.x, p.p.z + p.v.z, 10);
      gait(p, p.v.length(), dt);
      p.kr = 18;
      if (p.i % 3 === 0 && !p.parcel) {
        T[3] = -2.6 + sin(p.t * 17) * 0.3;
        T[6] = -2.6 - sin(p.t * 17) * 0.3;
        T[4] = 0.35;
        T[7] = -0.35;
        T[5] = T[8] = -0.5;
      } else if (p.t % 1.1 < 0.4) T[2] = 1.1;
      if (p.t > p.stay) home(p);
      break;
    }
    case 'cower': {
      p.v.set(0, 0, 0);
      const q = sin(p.t * 31) * 0.02;
      set(T, 0.62 + q, 0.45, 0, -2.45, 0.28, -2.2, -2.45, -0.28, -2.2, -1.75, -1.35, 2.15, 2.1, 0, 0, 0.12);
      if (p.t > p.stay) home(p);
      break;
    }
    case 'film':
      p.v.set(0, 0, 0);
      if (hero) face(hero.p.x, hero.p.z, 5);
      gait(p, 0, dt);
      if (hero) lookAt(p, hero.p, T);
      T[6] = -1.45 + T[1] * 0.7;
      T[7] = 0.12;
      T[8] = -0.35;
      if (p.i % 2) {
        T[3] = T[6];
        T[4] = -0.12;
        T[5] = -0.35;
      }
      if (p.t > p.stay) home(p);
      break;
    case 'cheer':
      p.v.set(0, 0, 0);
      if (hero) face(hero.p.x, hero.p.z, 6);
      gait(p, 0, dt);
      T[3] = -2.7 + sin(p.t * 11) * 0.25;
      T[6] = -2.7 - sin(p.t * 11) * 0.25;
      T[4] = 0.3;
      T[7] = -0.3;
      T[5] = T[8] = -0.4;
      T[1] = -0.3;
      if (p.hop <= 0 && p.i % 2) p.hv = 1.9;
      if (p.t > p.stay) home(p);
      break;
    case 'gawk':
      p.v.set(0, 0, 0);
      if (hero) {
        face(hero.p.x, hero.p.z, 3);
      }
      gait(p, 0, dt);
      if (hero) lookAt(p, hero.p, T);
      if (p.i % 3 === 1 && !p.parcel) {
        T[6] = -1.75 + T[1] * 0.6;
        T[8] = -0.08;
        T[7] = -0.05;
      }
      T[0] = -0.08;
      if (p.t > p.stay) home(p);
      break;
    case 'throw':
      // 돌 던지기: 뒤로 젖혔다가 0.55초에 놓는다
      p.v.set(0, 0, 0);
      if (hero) face(hero.p.x, hero.p.z, 9);
      gait(p, 0, dt);
      p.kr = 20;
      if (p.t < 0.55) {
        T[6] = 0.7 - Math.min(1, p.t * 3) * 3.4;
        T[7] = -0.5;
        T[8] = -1.5;
        T[13] = -0.35;
        T[0] = -0.12;
      } else {
        T[6] = -1.0;
        T[8] = -0.1;
        T[13] = 0.4;
        T[0] = 0.28;
        if (!p.thrown) {
          p.thrown = true;
          G.rock?.(p, hero || S);
        }
      }
      if (p.t > 1.1) {
        p.st = 'angry';
        p.t = 0;
        p.stay = 1.6;
        p.thrown = false;
      }
      break;
    case 'angry':
      p.v.set(0, 0, 0);
      if (hero) face(hero.p.x, hero.p.z, 6);
      gait(p, 0, dt);
      T[6] = -1.9;
      T[7] = -0.25;
      T[8] = -1.5 + sin(p.t * 15) * 0.45;
      T[3] = 0.2;
      T[4] = 0.75;
      T[5] = -1.6;
      T[0] = 0.1;
      if (p.t > p.stay) home(p);
      break;
    case 'cast':
      p.v.set(0, 0, 0);
      if (p.run) {
        // 옥상을 뛰어넘으며 달아난다: 오를 때는 무릎을 당기고 내릴 때는 다리를 뻗는다
        const up = clamp(p.air / 9, -1, 1);
        face(p.p.x + sin(p.way), p.p.z + cos(p.way), 12);
        p.kr = 16;
        set(T, 0.35, -0.2, 0, -1.5 + up * 0.7, 0.35, -0.7, 0.9 - up * 0.5, -0.35, -0.8, -1.5 - up * 0.5, 0.55 + up * 0.35, 1.5 + up * 0.5, 0.7, 0, 0, 0.1);
        break;
      }
      if (hero) face(hero.p.x, hero.p.z, 4);
      gait(p, 0, dt);
      if (p.fear) set(T, 0.5 + sin(p.t * 27) * 0.02, 0.4, 0, -2.4, 0.28, -2.2, -2.4, -0.28, -2.2, -1.2, -0.95, 1.6, 1.5, 0, 0, 0.12);
      else {
        if (hero) lookAt(p, _eye.copy(hero.p).setY(hero.p.y + 0.75), T);
        T[14] = sin(p.t * 0.6) * 0.045;
        if (p.say) {
          // 말하는 손짓
          T[6] = -0.7 + sin(p.t * 3.1) * 0.22;
          T[7] = -0.14;
          T[8] = -1.3 + sin(p.t * 4.3) * 0.3;
          T[3] = -0.35 + sin(p.t * 2.3 + 1) * 0.18;
          T[5] = -0.95;
        }
      }
      break;
    case 'getup': {
      p.v.set(0, 0, 0);
      const u = clamp(p.t / 1.5, 0, 1),
        c = (1 - u) ** 1.2;
      p.kr = 30;
      set(
        T,
        0.75 * c,
        0.2 * c,
        0,
        -0.9 * c,
        0.3 * c + 0.08,
        -0.5,
        0.2 * c,
        -0.35 * c - 0.08,
        -0.5,
        -1.7 * c,
        -0.75 * c,
        2.1 * c + 0.05,
        2.2 * c + 0.05,
        0,
        0,
        0.06,
      );
      if (p.t > 1.6 && p.r.foe) {
        p.from = null;
        p.st = 'chase';
        p.t = 0;
      } else if (p.t > 1.6) {
        p.from = null;
        p.st = p.r.nerve > 0.55 ? 'angry' : 'flee';
        p.at = p.p.clone().add(_v.set(sin(p.yaw), 0, cos(p.yaw)));
        p.t = 0;
        p.stay = 2.4;
      }
    }
  }
  if ((p.st === 'walk' || p.st === 'wait' || p.st === 'idle') && hero && !hero.ground && hero.p.y > 4 && p.r.nerve > 0.3) {
    const d = Math.hypot(hero.p.x - p.p.x, hero.p.z - p.p.z);
    if (d < 26) lookAt(p, hero.p, T, 1 - d / 40);
  } // 머리 위로 지나가면 올려다본다
}
function pose(p, dt) {
  const T = p.T,
    C = p.C,
    J = p.J,
    k = 1 - Math.exp(-p.kr * dt);
  const kl = p.lk > 0.05 ? 1 - Math.exp(-(p.kr + 34 * p.lk) * dt) : k; // 걷는 다리는 바짝 따라가야 발이 미끄러지지 않는다
  p.lk = 0;
  for (let i = 0; i < 17; i++) C[i] += (T[i] - C[i]) * (i > 8 && i < 13 ? kl : k);
  if (p.hv || p.hop > 0) {
    p.hop += p.hv * dt;
    p.hv -= 14 * dt;
    if (p.hop <= 0) p.hop = p.hv = 0;
  }
  const r = (o, x, y, z) => o.quaternion.setFromEuler(_e.set(x, y, z));
  r(J.hips, 0, -C[13] * 0.6, C[14]);
  r(J.chest, C[0], C[13] * 1.6, -C[14] * 1.2);
  r(J.head, C[1] - C[0] * 0.5, C[2] - C[13], 0);
  r(J.shL, C[3] - C[0] * 0.5, 0, C[4]);
  r(J.elL, C[5], 0, 0);
  r(J.shR, C[6] - C[0] * 0.5, 0, C[7]);
  r(J.elR, C[8], 0, 0);
  r(J.hipL, C[9], 0, C[15]);
  r(J.knL, C[11], 0, 0);
  r(J.hipR, C[10], 0, -C[15]);
  r(J.knR, C[12], 0, 0);
  r(J.anL, -(C[9] + C[11]) * 0.75, 0, 0);
  r(J.anR, -(C[10] + C[12]) * 0.75, 0, 0);
  J.hips.position.y = 0.13 + Math.max(TH * cos(C[9]) + SH * cos(C[9] + C[11]), TH * cos(C[10]) + SH * cos(C[10] + C[12])); // 디딘 발이 땅에 닿는 높이
  p.root.position.set(p.p.x, p.y + p.hop, p.p.z);
  p.root.rotation.y = p.yaw;
  p.root.updateMatrixWorld(true);
  if (p.st === 'getup' && p.from) {
    const u = clamp(p.t / 0.8, 0, 1),
      e = u * u * (3 - 2 * u);
    if (u < 1)
      for (const n of JN) {
        const M = J[n].matrixWorld;
        M.decompose(_v, _q, _s);
        p.from[n].decompose(_w, _q2, _s2);
        M.compose(_w.lerp(_v, e), _q2.slerp(_q, e), _s);
      }
  }
}
const _s2 = V();
const frus = new THREE.Frustum(),
  ball = new THREE.Sphere(V(), 1.7);
function draw(p, dt, dist = 0) {
  if (G.tale && (camera.position.distanceToSquared(p.p) < 90 || G.taleQ.distanceToSquared(p.p) < 40)) return; // 이야기 장면의 배우를 가로막지 않는다
  if (G.chat && p.st !== 'cast' && camera.position.distanceToSquared(p.p) < 14) return;
  p.mark = Math.max(0, p.mark - dt * 1.1);
  p.scared = Math.max(0, p.scared - dt * 0.3);
  const w = p.r.w,
    wide = p.st === 'flinch' || p.st === 'cower' || p.st === 'flee' || p.st === 'doll';
  ball.center.set(p.p.x, p.p.y + 1, p.p.z);
  const see = dist < 16 || frus.intersectsSphere(ball); // 가까운 사람은 화면 밖이어도 그림자가 보인다
  const skin = people() && p.look; // 몸, 머리, 옷은 스킨 메시로, 손에 든 물건과 느낌표만 아래 방식으로
  if (skin && see) put(p, skin, wide, dt);
  for (const s of p.slots) {
    const [q, , o, k, c] = s;
    s[1] = -1;
    if ((skin && !s[5]) || !see || (dist > 38 && q.small) || (k === 'gasp' && !wide) || (k === 'mark' && p.mark <= 0) || (k === 'item_umbo' && !p.umb) || (k === 'item_shield' && p.bare)) continue;
    const n = (s[1] = q.live++),
      A = q.m.instanceMatrix.array,
      b = n * 16;
    A.set(o.matrixWorld.elements, b);
    q.m.instanceColor.array.set(c, n * 3);
    if (skin && /^(el|sh)/.test(q.joint)) {
      // 새 몸은 어깨가 조금 넓어서 손에 든 것도 그만큼 옮긴다
      const e = p.J.chest.matrixWorld.elements,
        d = armShift(skin, q.joint.endsWith('L') ? 1 : -1);
      for (let i = 0; i < 3; i++) A[b + 12 + i] += e[i] * d;
    }
    if (q.girth && !skin) for (const i of [0, 1, 2, 8, 9, 10]) A[b + i] *= w;
    else if (k === 'mark') {
      const m = Math.min(1, (1 - p.mark) * 9) * Math.min(1, p.mark * 4);
      for (let i = 0; i < 11; i++) A[b + i] *= m;
    }
  }
}
export function updatePeople(dt, heroes) {
  walkers.list.length = 0;
  const frame = (updatePeople.f = (updatePeople.f || 0) + 1),
    wet = W.rain > 0.25;
  for (const k in parts) parts[k].live = 0;
  beginPeople();
  frus.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const p of crowd) {
    const dist = Math.hypot(p.p.x - S.p.x, p.p.z - S.p.z);
    if (p.st === 'off') {
      if ((p.nap -= dt) < 0) spawn(p);
      continue;
    }
    if (dist > NEAR && p.st !== 'doll' && p.st !== 'cast') {
      spawn(p);
      if (p.st === 'off') continue;
    } else if (dist > 60 && p.st === 'walk' && rand() < dt * 0.05 && outside(p) < 0.4) {
      away(p);
      continue;
    } // 귀가
    if (p.umb !== wet) p.umb = wet && p.i % 3 > 0 && !p.parcel && !p.armR;
    if (p.st === 'doll') {
      dollStep(p, dt);
      if (p.st === 'doll') {
        if (dist > NEAR && S.hold?.p !== p) {
          // 내가 붙잡고 있으면 순간이동해도 사라지지 않는다(dist 는 옮기기 전 거리)
          dollOff(p);
          spawn(p);
        } else {
          draw(p, dt, dist);
          if (onRoad(p) && p.p.y < 3) walkers.list.push(p.p);
          continue;
        }
      }
    }
    p.cool -= dt;
    p.dt += dt;
    let hero = null,
      hd = 1e9;
    for (const h of heroes) {
      const dx = p.p.x - h.p.x,
        dz = p.p.z - h.p.z,
        d = Math.hypot(dx, dz),
        low = h.p.y - HH - p.y;
      if (d < hd) {
        hd = d;
        hero = h;
      }
      if (d > 9 || low > 5 || BUSY.has(p.st)) continue;
      const sp = h.v.length(),
        hs = Math.hypot(h.v.x, h.v.z),
        to = dx * h.v.x + dz * h.v.z;
      if (d < 0.62 && low < 1.6 && low > -0.6) {
        // 몸이 부딪힘
        if (hs > 6.5 && to > 0) {
          knock(p, _w.set(h.v.x * 0.72, 2.2 + hs * 0.09, h.v.z * 0.72));
          if (h === S) {
            S.v.x *= 0.86;
            S.v.z *= 0.86;
            G.shake = Math.max(G.shake, 0.22 + hs * 0.008);
            sfx('body');
          }
          dust(p.p, 6, 2, 0.3);
          break;
        }
        const o = (0.62 - d) / (d || 1);
        p.p.x += dx * o;
        p.p.z += dz * o;
        if (p.cool <= 0 && hs > 1.5 && p.st !== 'flinch') {
          p.cool = 3;
          p.todo = { next: p.r.nerve > 0.6 ? 'angry' : 'gawk', at: h.p.clone(), k: 0.15 };
          startle(p);
          p.stay = 1.6;
        }
      } else if (p.cool <= 0 && sp > 8 && to > 0 && low < 2 && d < 1.2 + sp * 0.22 && Math.abs(dx * h.v.z - dz * h.v.x) / (hs || 1) < 1.3) {
        p.cool = 2.5;
        if (p.r.gentle || rand() < 0.55) dodge(p, h);
      } // 달려오는 것을 보고 피한다
      else if (p.cool <= 0 && !h.ground && sp > 15 && d < 6.5) {
        p.cool = 5;
        react(p, h.p, 0.2 + sp * 0.008);
      } // 바로 위로 스쳐 지나감
    }
    if (p.st === 'doll') continue;
    for (const c of cars)
      if ((c.hurt > 0 || c.ev) && !c.off) {
        const v = c.b.linvel(),
          t = c.b.translation(),
          s = Math.hypot(v.x, v.z);
        if (s > 3 && Math.hypot(t.x - p.p.x, t.z - p.p.z) < 2.3) {
          knock(p, _w.set(v.x * 0.8, 3, v.z * 0.8));
          break;
        }
      }
    if (p.st === 'doll') continue;
    if (p.todo && (p.delay -= dt) <= 0) startle(p);
    p.p.addScaledVector(p.v, dt);
    if (p.st !== 'walk' && p.st !== 'cast') keepOut(p);
    const road = onRoad(p);
    if (p.st !== 'cast') p.p.y = p.y = damp(p.y, road ? 0 : 0.12, 14, dt); // 임무의 인물은 옥상에도 선다
    if (road) walkers.list.push(p.p);
    if (dist < 55 || (frame + p.skip) % 3 === 0) {
      act(p, p.dt, hero);
      pose(p, p.dt);
      p.dt = 0;
    } // 멀리 있는 사람은 세 프레임에 한 번만 관절을 계산
    draw(p, dt, dist);
  }
  G.foeTick?.(dt, heroes);
  endPeople();
  for (const k in parts) {
    const q = parts[k];
    q.m.count = q.live;
    q.m.visible = q.live > 0;
    if (!q.live) continue;
    for (const a of [q.m.instanceMatrix, q.m.instanceColor]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, q.live * a.itemSize);
      a.needsUpdate = true;
    }
  }
}
export { act, dollOff, dollStep, draw, gait, home, keepOut, lookAt, onRoad, pose, set };
export const dollCount = () => dolls.size;
// 점검용: 한 사람만 그릴 목록에 넣는다
export const testDraw = (p) => {
  for (const k in parts) parts[k].live = 0;
  beginPeople();
  draw(p, 0, 0);
  endPeople();
};
export { people as skinKit, armShift } from './peopleSkin.js'; // 점검용
export const isPart = (m) => Object.values(parts).some((q) => q.m === m);
