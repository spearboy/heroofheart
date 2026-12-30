import { surf } from './surface.js';
// 자동차: 평소에는 차로를 따라 달리고, 맞으면 순수 강체가 되어 밀리고 구른다
import * as THREE from 'three';
import { G, S, PI, UP, V, HH, clamp, damp, sin, cos, wrap } from './core.js';
import { EDGE, N, PITCH } from './city.js';
import { T as W, night } from './time.js';
import { scene } from './view.js';
import { box, rbox, cyl, orb, turn, slab, join, paint } from './geo.js';
import { RAPIER, world, GROUP, owners, before, bodyMatrix, H } from './physics.js';
import { listeners, clang, glass } from './impact.js';
import { emit, rv } from './fx.js';
import { noise, tone } from './audio.js';
import { light } from './traffic.js';
import { Slots } from './pool.js';

const SPAN = 6 * PITCH,
  COUNT = 60,
  GLASS = '#1c2430',
  TRIM = '#17181d',
  CHROME = '#b9bec7';
// [z, y] 옆모습. 앞이 +z
const KINDS = [
  {
    name: '세단',
    len: 4.5,
    w: 1.82,
    h: 1.42,
    wz: [1.38, -1.35],
    body: [
      [-2.2, 0.32],
      [-2.24, 0.72],
      [-2.12, 0.92],
      [-1.45, 0.98],
      [1.05, 0.94],
      [1.95, 0.8],
      [2.2, 0.62],
      [2.22, 0.34],
      [1.9, 0.24],
      [-1.9, 0.24],
    ],
    roof: [
      [-1.75, 0.93],
      [-1.0, 1.37],
      [-0.1, 1.42],
      [0.35, 1.36],
      [1.15, 0.92],
    ],
  },
  {
    name: 'SUV',
    len: 4.6,
    w: 1.94,
    h: 1.72,
    wz: [1.42, -1.38],
    body: [
      [-2.24, 0.4],
      [-2.28, 0.85],
      [-2.2, 1.08],
      [1.1, 1.08],
      [2.05, 0.98],
      [2.26, 0.78],
      [2.28, 0.42],
      [2, 0.3],
      [-2, 0.3],
    ],
    roof: [
      [-2.18, 1.06],
      [-1.95, 1.62],
      [-1.6, 1.72],
      [0.1, 1.72],
      [0.5, 1.64],
      [1.25, 1.06],
    ],
  },
  { name: '택시', len: 4.5, w: 1.82, h: 1.45, wz: [1.38, -1.35], taxi: true },
  {
    name: '승합차',
    len: 5,
    w: 1.98,
    h: 2.05,
    wz: [1.6, -1.5],
    body: [
      [-2.46, 0.36],
      [-2.5, 1.05],
      [2.0, 1.05],
      [2.42, 0.92],
      [2.5, 0.7],
      [2.5, 0.4],
      [2.2, 0.28],
      [-2.2, 0.28],
    ],
    roof: [
      [-2.46, 1.03],
      [-2.42, 1.95],
      [-2.2, 2.05],
      [1.0, 2.05],
      [1.35, 1.94],
      [2.08, 1.03],
    ],
  },
];
KINDS[2].body = KINDS[0].body;
KINDS[2].roof = KINDS[0].roof;
const wheelG = () =>
  join(
    cyl('#15151a', 0.34, 0.34, 0.22, 0, 0, 0, 20).rotateZ(PI / 2),
    paint(new THREE.TorusGeometry(0.3, 0.05, 6, 20).rotateY(PI / 2).scale(1.9, 1, 1), '#1b1b20'),
    cyl(CHROME, 0.21, 0.21, 0.235, 0, 0, 0, 16).rotateZ(PI / 2),
    cyl('#2a2c33', 0.17, 0.17, 0.24, 0, 0, 0, 16).rotateZ(PI / 2),
    Array.from({ length: 5 }, (_, i) => box(CHROME, 0.25, 0.19, 0.045, 0, 0.1, 0).rotateX((i / 5) * PI * 2)),
    cyl(CHROME, 0.05, 0.05, 0.26, 0, 0, 0, 8).rotateZ(PI / 2),
  );
function shell(k) {
  // 칠한 차체
  const f = k.wz.flatMap((z) =>
    [-1, 1].map((x) => paint(new THREE.TorusGeometry(0.4, 0.045, 6, 14, PI).rotateY(PI / 2).translate(x * (k.w / 2 - 0.02), 0.34, z), '#fff')),
  );
  const top = k.roof.filter(([, y]) => y > k.h - 0.12),
    z0 = Math.min(...top.map((q) => q[0])),
    z1 = Math.max(...top.map((q) => q[0]));
  return join(
    slab('#fff', k.body, k.w, 0.07),
    rbox('#fff', k.w - 0.32, 0.05, z1 - z0 + 0.1, 0.02, 0, k.h - 0.005, (z0 + z1) / 2),
    f,
    [-1, 1].map((x) => rbox('#fff', 0.16, 0.1, 0.1, 0.03, x * (k.w / 2 + 0.07), k.body[3][1] + 0.1, 0.72)),
    k.wz.length &&
      [-1, 1].flatMap((x) =>
        k.roof.length > 5
          ? [box('#fff', 0.04, k.h - 1.05, 0.07, x * (k.w / 2 - 0.13), (k.h + 1) / 2, -0.75)]
          : [box('#fff', 0.04, 0.44, 0.07, x * (k.w / 2 - 0.14), 1.15, -0.3)],
      ),
    k.taxi ? rbox('#fff', 0.5, 0.16, 0.2, 0.03, 0, k.h + 0.09, -0.2) : [],
  );
}
function trim(k) {
  // 유리, 범퍼, 손잡이, 번호판
  const yb = k.body[3][1],
    F = k.len / 2,
    floor = k.body[0][1];
  return join(
    slab(GLASS, k.roof, k.w - 0.24, 0.06),
    rbox(TRIM, k.w - 0.1, 0.16, 0.16, 0.04, 0, floor + 0.02, F - 0.1),
    rbox(TRIM, k.w - 0.1, 0.16, 0.16, 0.04, 0, floor + 0.02, -F + 0.1),
    box(TRIM, k.w - 0.3, 0.1, k.len - 1, 0, 0.26, 0),
    [0, 1, 2, 3].map((i) => box(i % 2 ? CHROME : TRIM, 0.8, 0.03, 0.03, 0, 0.5 + i * 0.045, F - 0.02)),
    box('#e9ecef', 0.46, 0.12, 0.02, 0, floor + 0.1, F + 0.0),
    box('#e9ecef', 0.46, 0.12, 0.02, 0, floor + 0.3, -F - 0.01),
    [-1, 1].flatMap((x) => [0.45, -0.55].map((z) => box(CHROME, 0.02, 0.025, 0.16, x * (k.w / 2 + 0.005), yb - 0.1, z))),
    [-1, 1].flatMap((x) => [0.1, -0.95, 1.02].map((z) => box(TRIM, 0.008, yb - 0.42, 0.012, x * (k.w / 2 + 0.001), (yb + 0.32) / 2, z))),
    [-1, 1].map((x) => box('#9fb4c4', 0.1, 0.07, 0.01, x * (k.w / 2 + 0.07), yb + 0.1, 0.665)),
    cyl(CHROME, 0.03, 0.03, 0.12, -0.5, 0.28, -F, 8).rotateX(0),
    k.taxi ? [box('#1b1b1f', 0.4, 0.08, 0.205, 0, k.h + 0.09, -0.2)] : [],
  );
}
const lampsG = (k) =>
  join(
    [-1, 1].flatMap((x) => [
      rbox('#fff6dc', 0.36, 0.13, 0.08, 0.03, x * (k.w / 2 - 0.26), k.body[3][1] - 0.26, k.len / 2 - 0.07),
      rbox('#ff3524', 0.3, 0.12, 0.06, 0.02, x * (k.w / 2 - 0.22), k.body[3][1] - 0.2, -k.len / 2 + 0.0),
    ]),
  );
const COLORS = ['#c9ced6', '#23262d', '#8f1f26', '#2c4a72', '#e9e6df', '#5b6470', '#355b4b', '#7a4a2e', '#a8b4c0', '#40304f'];

const groups = new Map();
export const cars = Array.from({ length: COUNT }, (_, i) => {
  const r = Math.random,
    axis = i % 2,
    lane = (Math.floor(r() * 12) - 6 + 0.5) * PITCH,
    dir = r() < 0.5 ? 1 : -1,
    key = axis + '|' + lane + '|' + dir;
  const c = {
    i,
    axis,
    lane,
    dir,
    sp: 8 + r() * 6,
    now: 8,
    kind: r() < 0.22 ? 2 : [0, 0, 1, 1, 3][(r() * 5) | 0],
    hurt: 0,
    bob: 0,
    bv: 0,
    spin: 0,
    smoke: 0,
    alarm: 0,
    dead: 0,
    set: V(),
    quiet: 0,
    m: new THREE.Matrix4(),
  };
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(c);
  return c;
});
// 탈취 차량 전용. 평소에는 꺼져 있고 사건이 생기면 방장이 몬다
cars.push({ ...cars[0], i: COUNT, axis: 0, dir: 1, lane: PITCH / 2, s: 0, sp: 17, kind: 0, evc: true, ev: 0, off: true, set: V(), m: new THREE.Matrix4() });
export const evCar = () => cars[COUNT];
for (const g of groups.values()) {
  const o = Math.random() * SPAN * 2;
  g.forEach((c, i) => (c.s = Math.round((((o + (i * SPAN * 2) / g.length) % (SPAN * 2)) - SPAN) / PITCH) * PITCH)); // 교차로가 아닌 블록 가운데에서 출발
}
const setQ = (r) => _q.set(r.x, r.y, r.z, r.w);
const off = (c) => c.lane - c.dir * 2.2 * (c.axis ? -1 : 1),
  yawOf = (c) => (c.axis ? (c.dir * PI) / 2 : c.dir > 0 ? 0 : PI);
export let meshes, wheelM;
let lampM;
const _m = new THREE.Matrix4(),
  _w = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _p = V(),
  _v = V(),
  _u = V(),
  _col = new THREE.Color();

export function initCars() {
  const paintM = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.08 }),
    trimM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.5 }),
    lampM2 = (lampM = new THREE.MeshBasicMaterial({ vertexColors: true }));
  meshes = KINDS.map((k, n) => {
    const L = cars.filter((c) => c.kind === n);
    L.forEach((c, i) => (c.at = i));
    return [
      [shell(k), paintM],
      [trim(k), trimM],
      [lampsG(k), lampM],
    ].map(([g, m], j) => {
      const M = new THREE.InstancedMesh(g, m, Math.max(1, L.length));
      M.instanceMatrix.array.fill(0);
      M.castShadow = j < 2;
      M.receiveShadow = j < 2;
      M.frustumCulled = false;
      scene.add(M);
      if (!j) L.forEach((c, i) => M.setColorAt(i, _col.set(c.evc ? '#1a1418' : k.taxi ? '#e8a91c' : COLORS[c.i % COLORS.length])));
      new Slots(M, true, 260);
      return M;
    });
  });
  surf(paintM, 'paint');
  wheelM = new THREE.InstancedMesh(wheelG(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 }), COUNT * 4 + 4);
  wheelM.castShadow = true;
  new Slots(wheelM, true, 80);
  scene.add(wheelM);
  for (const c of cars) {
    const k = KINDS[c.kind];
    c.b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setCcdEnabled(true).setAngularDamping(0.8).setLinearDamping(0.15).setCanSleep(false));
    const body = world.createCollider(
      RAPIER.ColliderDesc.cuboid(k.w / 2, 0.42, k.len / 2)
        .setTranslation(0, 0.46, 0)
        .setMass(1000)
        .setFriction(0.55)
        .setRestitution(0.12)
        .setCollisionGroups(GROUP.dyn),
      c.b,
    );
    const cab = world.createCollider(
      RAPIER.ColliderDesc.cuboid(k.w / 2 - 0.15, (k.h - 0.88) / 2, 1.25)
        .setTranslation(0, (k.h + 0.88) / 2, -0.35)
        .setMass(180)
        .setFriction(0.6)
        .setCollisionGroups(GROUP.dyn),
      c.b,
    );
    c.body = body;
    c.onHero = (v, f) => struck(c, v, f);
    owners.set(body.handle, c);
    owners.set(cab.handle, c);
    place(c);
    if (c.evc) park(c, true);
  }
  before.push(drive);
  listeners.push((p, n, pow, r) => {
    if (n.y < 0.5) return;
    for (const c of cars) {
      if (c.off) continue;
      const t = c.b.translation(),
        d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d > r + 1 || Math.abs(t.y - p.y) > 4) continue;
      const f = (1 - d / (r + 1)) * pow;
      c.bv -= f * 3;
      if (f > 0.45) {
        c.alarm = 5;
        hitCar(c, 1.6);
        c.b.applyImpulse({ x: ((t.x - p.x) / (d || 1)) * f * 4200, y: f * 4600, z: ((t.z - p.z) / (d || 1)) * f * 4200 }, true);
      }
    }
  });
}
function park(c, off) {
  c.off = off;
  c.b.setEnabled(!off);
  if (off) {
    c.b.setTranslation({ x: 0, y: -60, z: 0 }, false);
    for (const M of meshes[c.kind]) M.slots.set(c.at, _w.makeScale(0, 0, 0));
    for (let j = 0; j < 4; j++) wheelM.slots.set(c.i * 4 + j, _w);
  }
}
export function callCar(id, p) {
  const c = evCar();
  park(c, false);
  c.net = null;
  Object.assign(c, { ev: id, won: false, pull: 0, axis: 0, dir: Math.random() < 0.5 ? 1 : -1, turn: 1 });
  c.lane = (clamp(Math.floor(p.x / PITCH), 1 - N, N - 2) + 0.5) * PITCH;
  c.home = c.lane;
  c.s = Math.round(p.z / PITCH) * PITCH;
  place(c);
  c.now = 10;
}
export function freeCar() {
  const c = evCar();
  if (c.b && c.ev) {
    c.ev = 0;
    park(c, true);
  }
}
// 달아나는 차: 신호를 무시하고 교차로마다 방향을 고른다
function flee(c, t, dt) {
  const s = c.axis ? t.x : t.z,
    k = Math.round(s / PITCH - 0.5),
    mid = (k + 0.5) * PITCH;
  c.turn -= dt;
  if (Math.abs(s - mid) < 1.4 && c.turn <= 0) {
    c.turn = 1.6;
    const out = Math.abs(mid + c.dir * PITCH) > EDGE - PITCH,
      far = Math.hypot(t.x - S.p.x, t.z - S.p.z) > 130 && (c.axis ? S.p.x - t.x : S.p.z - t.z) * c.dir < 0;
    if (out || far || Math.random() < 0.3) {
      const ln = c.lane;
      c.axis ^= 1;
      c.lane = c.home = mid;
      const o = c.axis ? t.x : t.z,
        w = c.axis ? S.p.x : S.p.z;
      c.dir = Math.abs(o + PITCH) > EDGE - PITCH ? -1 : Math.abs(o - PITCH) > EDGE - PITCH ? 1 : far ? Math.sign(w - o) || 1 : Math.random() < 0.5 ? 1 : -1;
    }
  }
  return 17 * (1 - 0.8 * (c.pull || 0));
}
function place(c) {
  grip(c, false);
  const o = off(c);
  c.now = c.sp * 0.6;
  c.hurt = c.dead = c.smoke = c.alarm = 0;
  c.b.setTranslation(_p.set(c.axis ? c.s : o, -0.035, c.axis ? o : c.s), true);
  c.b.setRotation(_q.setFromAxisAngle(UP, yawOf(c)), true);
  c.b.setAngvel({ x: 0, y: 0, z: 0 }, true);
  c.set.set(c.axis ? c.dir * c.now : 0, 0, c.axis ? 0 : c.dir * c.now);
  c.b.setLinvel(c.set, true);
}
// 주행 중에는 바퀴가 구르므로 차체 마찰이 없고, 사고가 나면 바닥에 긁힌다
const grip = (c, on) => {
  if (c.grip !== on) {
    c.grip = on;
    c.body.setFriction(on ? 0.55 : 0);
    c.body.setFrictionCombineRule(on ? RAPIER.CoefficientCombineRule.Average : RAPIER.CoefficientCombineRule.Min);
  }
};
const hitCar = (c, t) => {
  c.hurt = Math.max(c.hurt, t);
  grip(c, true);
};
function struck(c, v, k) {
  if (c.quiet > 0) return;
  c.quiet = 0.25;
  const t = c.b.translation();
  _p.set(S.p.x, Math.max(0.4, S.p.y - HH * 0.7), S.p.z);
  c.bv -= Math.min(3, k * 0.16);
  if (k < 1.5) return;
  noise(0.2, 300, clamp(k * 0.03, 0.05, 0.5));
  tone(150, 60, 0.15, 'square', 0.07);
  if (k > 6) {
    hitCar(c, 1.5 + k * 0.08);
    c.alarm = 6;
    clang(_p, v, k * 0.8);
    glass(_v.set(t.x, 1.2, t.z).lerp(_p, 0.5), v, Math.min(26, (k * 1.4) | 0));
    G.shake = Math.max(G.shake, Math.min(1, k * 0.045));
  }
  if (k > 14) c.smoke = 8;
}
// 신호, 앞차, 사람, 막는 물건을 보고 목표 속도를 정한다
export const walkers = { list: [] }; // people.js 가 차도에 있는 사람을 넣어 준다
function want(c, x, z) {
  const s = c.axis ? x : z,
    o = off(c);
  let w = c.sp;
  const stopAt = (d) => {
    w = Math.min(w, d < 0.4 ? 0 : Math.sqrt(2 * 7 * d));
  };
  if (light(c.axis) !== 'g') {
    const cross = (Math.floor((s * c.dir + 10.4) / PITCH + 0.5) + 0.5) * PITCH,
      d = cross - 10.4 - s * c.dir;
    if (d > -0.6 && d < 30 && (light(c.axis) === 'r' || d > (c.now * c.now) / 14)) stopAt(Math.max(0, d));
  }
  for (const q of groups.get(c.axis + '|' + c.home + '|' + c.dir) || [])
    if (q !== c && !q.off) {
      let d = (q.s - s) * c.dir;
      d = ((d % (SPAN * 2)) + SPAN * 2) % (SPAN * 2);
      if (d < 30) stopAt(Math.max(0, d - 7));
    }
  const see = (p, y) => {
    if (y > 3) return;
    const d = ((c.axis ? p.x : p.z) - s) * c.dir,
      e = Math.abs((c.axis ? p.z : p.x) - o);
    if (e < 1.7 && d > -1 && d < 16) stopAt(Math.max(0, d - 3.8));
  };
  // 다른 차로의 차가 길을 막고 있으면 멈춘다. 서로 양보하다 굳지 않도록 번호가 앞선 차가 먼저 가고, 오래 막히면 빠져나간다
  for (const q of cars) {
    if (q === c || q.off || (q.axis === c.axis && q.home === c.home && q.dir === c.dir) || (q.hurt <= 0 && ((q.now > 1 && q.i > c.i) || c.stuck > 6)))
      continue;
    const t = q.b.translation(),
      d = ((c.axis ? t.x : t.z) - s) * c.dir,
      e = Math.abs((c.axis ? t.z : t.x) - o);
    if (d > 1 && d < 24 && e < (q.axis === c.axis ? 1.9 : 3.4)) stopAt(Math.max(0, d - 6.2));
  }
  for (const h of walkers.heroes || []) see(h.p, h.p.y - HH);
  if (G.raidP) {
    // 레이드가 벌어지는 거리로는 들어가지 않는다
    const d = (G.raidP.x - x) * (c.axis ? c.dir : 0) + (G.raidP.z - z) * (c.axis ? 0 : c.dir);
    if (d > 0 && Math.abs(c.axis ? G.raidP.z - z : G.raidP.x - x) < 26) stopAt(Math.max(0, d - 34));
  }
  for (const p of walkers.list) see(p, 0);
  return w;
}
cars.forEach((c) => (c.home = c.lane));
// 레이드가 시작될 자리를 비운다
export const clearCars = (p, r) => {
  for (const c of cars) {
    const t = c.b.translation();
    if (c.off || c.evc || Math.hypot(t.x - p.x, t.z - p.z) > r) continue;
    park(c, true);
    c.nap = 8;
  }
};
function drive(dt) {
  const busyN = COUNT * (1 - 0.6 * night()) * (1 - 0.2 * W.rain); // 밤에는 차가 줄어든다
  for (const c of cars) {
    if (c.off) {
      if (!c.evc && c.i < busyN && (c.nap = (c.nap || 0) - dt) < 0) {
        c.nap = 2;
        const a = c.lane,
          o = c.axis ? S.p.z : S.p.x;
        c.lane = a - Math.round((a - o) / (2 * SPAN)) * 2 * SPAN;
        c.s = Math.round(((c.axis ? S.p.x : S.p.z) + (Math.random() < 0.5 ? 1 : -1) * SPAN * 0.7) / PITCH) * PITCH;
        if (Math.abs(c.lane) < EDGE - 8 && Math.abs(c.s) < EDGE - 30) {
          park(c, false);
          place(c);
        }
      }
      continue;
    }
    const b = c.b,
      t = b.translation(),
      lv = b.linvel();
    c.quiet -= dt;
    c.alarm = Math.max(0, c.alarm - dt);
    c.smoke = Math.max(0, c.smoke - dt);
    c.s = c.axis ? t.x : t.z;
    // 주인공 주변에서만 순환
    const ps = c.axis ? S.p.x : S.p.z,
      pl = c.axis ? S.p.z : S.p.x,
      ds = Math.round((c.s - ps) / (2 * SPAN)),
      dl = Math.round((c.lane - pl) / (2 * SPAN));
    if (c.evc) {
      if (c.net) {
        // 참가자 화면: 방장이 보낸 위치를 따라간다
        const n = c.net;
        c.set.set(n[3] + (n[0] - t.x) * 4, lv.y, n[4] + (n[1] - t.z) * 4);
        b.setLinvel(c.set, true);
        b.setRotation(_q.setFromAxisAngle(UP, n[2]), true);
        c.now = Math.hypot(n[3], n[4]);
        continue;
      }
      if (c.won) c.hurt = Math.max(c.hurt, 0.5);
    } else if (Math.abs(c.s) > EDGE - 5 || Math.abs(c.lane) > EDGE - 3 || (c.i >= busyN && Math.hypot(t.x - S.p.x, t.z - S.p.z) > 90)) {
      park(c, true);
      continue;
    } else if (ds || dl || t.y < -4) {
      c.s -= ds * 2 * SPAN;
      c.lane -= dl * 2 * SPAN;
      place(c);
      continue;
    }
    const jolt = Math.hypot(lv.x - c.set.x, lv.z - c.set.z);
    if (c.hurt <= 0 && jolt > (c.evc ? 9 : 1.3)) {
      hitCar(c, 1 + jolt * 0.12);
      if (jolt > 5) c.alarm = 5;
    }
    if (c.hurt > 0) {
      c.hurt -= dt;
      _u.copy(UP).applyQuaternion(setQ(b.rotation()));
      c.now = 0;
      if (_u.y < 0.5) {
        c.hurt = Math.max(c.hurt, 0.2);
        c.smoke = Math.max(c.smoke, 0.3);
        if ((c.dead += dt) > 12 && Math.hypot(t.x - S.p.x, t.z - S.p.z) > 45) {
          c.s = ps + (c.s > ps ? 1 : -1) * SPAN * 0.98;
          place(c);
        }
      }
      c.set.set(lv.x, lv.y, lv.z);
      continue;
    }
    c.dead = 0;
    grip(c, false);
    const w = c.evc ? flee(c, t, dt) : want(c, t.x, t.z);
    c.stuck = c.now < 0.5 && light(c.axis) === 'g' ? (c.stuck || 0) + dt : c.now > 3 ? 0 : c.stuck || 0;
    c.now += clamp(w - c.now, -11 * dt, 4 * dt);
    c.dive = damp(c.dive || 0, clamp((w - c.now) * 0.012, -0.035, 0.03), 5, dt);
    const e = (c.axis ? t.z : t.x) - off(c),
      r = b.rotation();
    _q.set(r.x, r.y, r.z, r.w);
    _v.set(0, 0, 1).applyQuaternion(_q);
    const yaw = Math.atan2(_v.x, _v.z),
      dy = wrap(yawOf(c) - yaw);
    const go = c.now * Math.max(0, cos(dy)),
      lat = clamp(-e * 1.6, -2.2, 2.2) * Math.min(1, 0.25 + c.now * 0.2);
    _u.copy(UP).applyQuaternion(_q);
    c.set.set(c.axis ? c.dir * go : lat, Math.min(lv.y, 0.5), c.axis ? lat : c.dir * go);
    b.setLinvel(c.set, true);
    b.setAngvel({ x: -_u.z * 6, y: clamp(dy * 2.5, -2, 2), z: _u.x * 6 }, true);
  }
}
export function updateCars(dt) {
  lampM.color.setScalar(1 + night() * 2.4);
  for (const c of cars) {
    if (c.off) continue;
    c.bv += (-90 * c.bob - 7 * c.bv) * dt;
    c.bob = clamp(c.bob + c.bv * dt, -0.16, 0.12);
    c.spin += (c.now * dt) / 0.34;
    const k = KINDS[c.kind];
    bodyMatrix(c.b, c.m);
    _m.copy(c.m)
      .multiply(_w.makeRotationX(-(c.dive || 0)))
      .multiply(_w.makeTranslation(0, c.bob, 0));
    const M = meshes[c.kind];
    M[0].slots.set(c.at, _m);
    M[1].slots.set(c.at, _m);
    if (c.alarm > 0 && sin(c.alarm * 16) < 0) _w.makeScale(0, 0, 0);
    else _w.copy(_m);
    M[2].slots.set(c.at, _w);
    if (c.alarm > 0 && (c.honk = (c.honk || 0) - dt) < 0) {
      c.honk = 0.55;
      const t = c.b.translation(),
        d = Math.hypot(t.x - S.p.x, t.z - S.p.z);
      if (d < 40) tone(430, 420, 0.22, 'square', 0.05 * (1 - d / 40));
    }
    if (c.smoke > 0 && Math.random() < 0.4)
      emit(_p.set(0, 0.95, k.len / 2 - 0.7).applyMatrix4(c.m), _v.set(rv() * 0.3, 1.5 + Math.random(), rv() * 0.3), {
        c: 0x3c3a42,
        size: 0.7,
        life: 1.8,
        grow: 2.6,
        drag: 0.8,
        a: 0.4,
      });
    for (let j = 0; j < 4; j++)
      wheelM.slots.set(
        c.i * 4 + j,
        _m.copy(c.m).multiply(_w.makeRotationX(c.spin).setPosition((j & 1 ? 1 : -1) * (k.w / 2 - 0.12), 0.34, k.wz[j >> 1])),
      );
  }
}
