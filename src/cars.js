// 자동차: 평소에는 차로를 따라 달리고, 맞으면 순수 강체가 되어 밀리고 구른다
import * as THREE from 'three';
import { G, S, PI, UP, V, HH, clamp, damp, sin, cos, wrap } from './core.js';
import { EDGE, N, PITCH, drivable, land, shore } from './city.js';
import { T as W, night } from './time.js';
import { RAPIER, world, GROUP, owners, before, bodyMatrix } from './physics.js';
import { listeners, clang, glass } from './impact.js';
import { emit, rv } from './fx.js';
import { sfx } from './audio.js';
import { light } from './traffic.js';
import { roofLead } from './ride.js';
import { since } from './loop.js';
import { fleet, glowMat, shades } from './vehicle.js';

const SPAN = 6 * PITCH,
  COUNT = 60;
/* 이름은 assets/vehicle.glb 의 모델 이름이고 치수는 tools/vehicle/cars.py 와 같다. wz: 앞뒤 바퀴의 z, wx: 바퀴의 x, rad: 바퀴 반지름
   top: 몸통 위에 얹는 충돌 상자 [z, 반 길이, 지붕 높이, 반 폭] */
const CAR = { len: 4.9, w: 1.84, h: 1.5, wz: [1.4, -1.36], wx: 0.8, rad: 0.34, top: [[-0.35, 1.05, 1.5]] },
  KINDS = [
    { name: 'sedan', ...CAR },
    { name: 'wagon', ...CAR, h: 1.57, top: [[-0.8, 1.45, 1.57], [-0.95, 0.42, 1.92, 0.36]] },
    { name: 'taxi', ...CAR, color: '#c98a12' },
    { name: 'van', len: 5.1, w: 1.98, h: 2.1, wz: [1.55, -1.5], wx: 0.87, rad: 0.34, top: [[-0.3, 2.05, 2.1]] },
    { name: 'police', ...CAR, color: '#101216' },
    { name: 'truck', len: 6.4, w: 2.1, h: 2.92, wz: [2.32, -1.9], wx: 0.86, rad: 0.44, top: [[-1.33, 1.85, 2.92], [1.25, 0.6, 2.2], [2.4, 0.7, 1.33]] },
  ],
  LINE = [2, 0, 1, 0, 3, 2, 5, 0, 1, 0, 2, 3, 0, 1, 5, 2, 4, 0, 1, 0]; // 거리에 다니는 비율
const COLORS = ['#23262d', '#6f1a20', '#24405f', '#8d9299', '#c9c6bd', '#454c55', '#2a4638', '#5e3a24', '#16171b', '#36294a'];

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
    kind: LINE[(i + ((i / 20) | 0)) % 20],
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
let lampM, under;
const _m = new THREE.Matrix4(),
  _w = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _p = V(),
  _v = V(),
  _u = V(),
  _col = new THREE.Color(),
  ONE = new THREE.Matrix4(),
  FLIP = new THREE.Matrix4().makeRotationY(PI);

export function initCars() {
  lampM = glowMat();
  meshes = KINDS.map((k, n) => {
    const L = cars.filter((c) => c.kind === n),
      size = [k.w, k.h - 0.3, k.len];
    L.forEach((c, i) => (c.at = i));
    return [
      fleet(k.name, L.length, { size, far: k.name + '_far', tint: (i) => _col.set(L[i].evc ? '#1a1418' : k.color || COLORS[L[i].i % COLORS.length]) }),
      fleet(k.name + '_lamp', L.length, { reach: 260, glow: lampM }),
    ];
  });
  wheelM = fleet('wheel', cars.length * 4);
  under = shades(cars.length);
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
    const cabs = k.top.map(([z, l, h, w = k.w / 2 - 0.15]) =>
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(w, (h - 0.88) / 2, l)
          .setTranslation(0, (h + 0.88) / 2, z)
          .setMass(180 / k.top.length)
          .setFriction(0.6)
          .setCollisionGroups(GROUP.dyn),
        c.b,
      ),
    );
    c.body = body;
    c.call = ([x, z, y], n, fresh) => {
      // 다른 참가자가 올라탄 차 노릇(ride.js)
      if (['axis', 'dir', 'lane'].some((q) => c[q] !== n[q])) regroup(c, n);
      if (!fresh) return;
      park(c, false);
      c.s = c.axis ? x : z;
      place(c);
      c.b.setTranslation({ x, y: -0.035, z }, true);
      c.b.setRotation(_q.setFromAxisAngle(UP, y), true);
    };
    c.half = [k.w / 2, k.len / 2]; // ride.js 가 앞바퀴와 지붕을 잴 때 쓴다
    c.onHero = (v, f) => struck(c, v, f);
    for (const q of [body, ...cabs]) owners.set(q.handle, c);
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
    under.set(c.i, _w);
    for (let j = 0; j < 4; j++) wheelM.slots.set(c.i * 4 + j, _w);
  }
}
export function callCar(id, p) {
  const c = evCar();
  p = { x: p.x, z: p.z }; // 방장이 보낸 자리는 벡터가 아니다
  shore(p);
  park(c, false);
  c.net = null;
  Object.assign(c, { ev: id, won: false, pull: 0, axis: 0, dir: Math.random() < 0.5 ? 1 : -1, turn: 1 });
  c.lane = (clamp(Math.floor(p.x / PITCH), 1 - N, N - 2) + 0.5) * PITCH;
  c.home = c.lane;
  c.s = Math.round(p.z / PITCH) * PITCH;
  if (!drivable(0, c.lane, c.s)) c.lane = c.home -= PITCH * Math.sign(c.lane - p.x); // 강변이면 뭍 쪽 길에서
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
    const out = Math.abs(mid + c.dir * PITCH) > EDGE - PITCH || !drivable(c.axis, c.lane, mid + c.dir * 22),
      far = Math.hypot(t.x - S.p.x, t.z - S.p.z) > 130 && (c.axis ? S.p.x - t.x : S.p.z - t.z) * c.dir < 0;
    if (out || far || Math.random() < 0.3) {
      const ln = c.lane;
      c.axis ^= 1;
      c.lane = c.home = mid;
      const o = c.axis ? t.x : t.z,
        w = c.axis ? S.p.x : S.p.z;
      c.dir = Math.abs(o + PITCH) > EDGE - PITCH ? -1 : Math.abs(o - PITCH) > EDGE - PITCH ? 1 : far ? Math.sign(w - o) || 1 : Math.random() < 0.5 ? 1 : -1;
      if (!drivable(c.axis, c.lane, ln + c.dir * 22)) c.dir *= -1;
    }
  }
  return 17 * (1 - 0.8 * (c.pull || 0));
}
// 강가에서 길이 끊기면 모퉁이를 돌아 강변로로 들어선다
const wrapLane = (l) => ((((Math.round(l / PITCH - 0.5) + 6) % 12) + 12) % 12 - 5.5) * PITCH;
function bend(c, s) {
  const mid = (Math.round(s / PITCH - 0.5) + 0.5) * PITCH;
  if (Math.abs(s - mid) > 5 || drivable(c.axis, c.lane, mid + c.dir * 22)) return;
  const axis = c.axis ^ 1,
    L = [1, -1].filter((d) => drivable(axis, mid, c.lane + d * 22)),
    n = { axis, lane: mid, dir: L[c.i % L.length] || 1 };
  if (!L.length || (s - off(n)) * c.dir < -0.2) return;
  regroup(c, n);
}
// 달리는 길을 바꾸고 앞차를 찾는 무리도 옮긴다
function regroup(c, n) {
  const g = groups.get(c.axis + '|' + c.home + '|' + c.dir);
  g.splice(g.indexOf(c), 1);
  Object.assign(c, n);
  c.home = wrapLane(n.lane);
  const key = c.axis + '|' + c.home + '|' + c.dir;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(c);
}
export function place(c) {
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
  if (S.p.y - HH > t.y + 0.9 && k < 26) {
    // 지붕에 내려섰다. 떨어져 박힌 것이 아니면 출렁이기만 한다
    c.bv -= Math.min(3, k * 0.16);
    if (k > 2) sfx('thud', S.p, clamp(k * 0.05, 0.15, 0.8));
    return;
  }
  _p.set(S.p.x, Math.max(0.4, S.p.y - HH * 0.7), S.p.z);
  c.bv -= Math.min(3, k * 0.16);
  if (k < 1.5) return;
  sfx(k > 9 ? 'crash' : 'wreck', _p, clamp(k * 0.08, 0.12, 1));
  if (k > 6) sfx('glass', _p, 0.7);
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
    o = off(c),
    hl = c.half[1], // 반 길이
    line = 7.95 + hl; // 교차로 가운데에서 정지선에 선 차의 자리까지
  let w = c.sp;
  const stopAt = (d) => {
    w = Math.min(w, d < 0.4 ? 0 : Math.sqrt(2 * 7 * d));
  };
  if (!drivable(c.axis, c.lane, s + c.dir * 24)) w = Math.min(w, 4.5);
  if (light(c.axis) !== 'g' && land(x, z) < 2) {
    const cross = (Math.floor((s * c.dir + line) / PITCH + 0.5) + 0.5) * PITCH,
      d = cross - line - s * c.dir;
    if (d > -0.6 && d < 30 && (light(c.axis) === 'r' || d > (c.now * c.now) / 14)) stopAt(Math.max(0, d));
  }
  for (const q of groups.get(c.axis + '|' + c.home + '|' + c.dir) || [])
    if (q !== c && !q.off) {
      let d = (q.s - s) * c.dir;
      d = ((d % (SPAN * 2)) + SPAN * 2) % (SPAN * 2);
      if (d < 30) stopAt(Math.max(0, d - 2.1 - hl - q.half[1]));
    }
  const see = (p, y) => {
    if (y > 3) return;
    const d = ((c.axis ? p.x : p.z) - s) * c.dir,
      e = Math.abs((c.axis ? p.z : p.x) - o);
    if (e < 1.7 && d > -1 && d < 16) stopAt(Math.max(0, d - 1.35 - hl));
  };
  // 다른 차로의 차가 길을 막고 있으면 멈춘다. 서로 양보하다 굳지 않도록 번호가 앞선 차가 먼저 가고, 오래 막히면 빠져나간다
  for (const q of cars) {
    if (q === c || q.off || (q.axis === c.axis && q.home === c.home && q.dir === c.dir) || (q.hurt <= 0 && ((q.now > 1 && q.i > c.i) || c.stuck > 6)))
      continue;
    const t = q.b.translation(),
      d = ((c.axis ? t.x : t.z) - s) * c.dir,
      e = Math.abs((c.axis ? t.z : t.x) - o);
    if (d > 1 && d < 24 && e < (q.axis === c.axis ? 1.9 : 3.4)) stopAt(Math.max(0, d - 3.75 - hl));
  }
  for (const h of walkers.heroes || []) if (h.roof !== c && c.guest !== h) see(h.p, h.p.y - HH);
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
        if (Math.abs(c.lane) < EDGE - 8 && Math.abs(c.s) < EDGE - 30 && drivable(c.axis, c.lane, c.s)) {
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
    if (c.guest && ((c.netT -= dt) < 0 || !c.guest.roof)) c.guest = c.net = null;
    if (c.evc || c.guest) {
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
      if (drivable(c.axis, c.lane, c.s)) place(c);
      else {
        park(c, true);
        c.nap = 1;
      }
      continue;
    }
    const jolt = Math.hypot(lv.x - c.set.x, lv.z - c.set.z);
    if (c.hurt <= 0 && jolt > (c.evc || S.roof === c ? 9 : 1.3)) { // 지붕 위에서 짐이나 짐칸 벽에 닿은 것은 사고가 아니다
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
    if (!c.evc) bend(c, c.s);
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
    if (S.roof === c) c.m.setPosition(roofLead(_p.setFromMatrixPosition(c.m), since())); // 딛고 선 차는 나와 같은 순간을 그린다
    _m.copy(c.m)
      .multiply(_w.makeRotationX(-(c.dive || 0)))
      .multiply(_w.makeTranslation(0, c.bob, 0));
    const M = meshes[c.kind];
    M[0].slots.set(c.at, _m);
    if (c.alarm > 0 && sin(c.alarm * 16) < 0) _w.makeScale(0, 0, 0);
    else _w.copy(_m);
    M[1].slots.set(c.at, _w);
    if (c.alarm > 0 && (c.honk = (c.honk || 0) - dt) < 0) {
      c.honk = 0.55;
      sfx('horn', c.b.translation(), 0.6, 0.94 + (c.at % 5) * 0.04);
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
    under.set(c.i, _m.copy(c.m).scale(_v.set(k.w + 0.5, Math.abs(c.m.elements[13]) < 0.25 && c.m.elements[5] > 0.97 ? 1 : 0, k.len + 0.4)));
    for (let j = 0; j < 4; j++)
      wheelM.slots.set(
        c.i * 4 + j,
        _m
          .copy(c.m)
          .multiply(_w.makeRotationX((c.spin * 0.34) / k.rad).scale(_v.setScalar(k.rad / 0.34)).setPosition((j & 1 ? 1 : -1) * k.wx, k.rad, k.wz[j >> 1]))
          .multiply(j & 1 ? ONE : FLIP), // 바퀴는 바깥쪽만 휠이 보인다
      );
  }
}
