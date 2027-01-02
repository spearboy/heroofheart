// 자동차: 평소에는 차로를 따라 달리고, 맞으면 순수 강체가 되어 밀리고 구른다
import * as THREE from 'three';
import { G, S, PI, UP, V, HH, clamp, damp, sin, cos, wrap } from './core.js';
import { EDGE, N, PITCH, drivable, land, shore } from './city.js';
import { T as W, night } from './time.js';
import { RAPIER, world, GROUP, owners, before, bodyMatrix } from './physics.js';
import { listeners, clang, glass } from './impact.js';
import { emit, rv, spray } from './fx.js';
import { sfx } from './audio.js';
import { light } from './traffic.js';
import { rayBox } from './rays.js';
import { EV } from './events.js';
import { foes } from './foes.js';
import { roofLead } from './ride.js';
import { since } from './loop.js';
import { fleet, glowMat, shades } from './vehicle.js';
import { camera, scene } from './view.js';

const SPAN = 6 * PITCH,
  COUNT = 60;
/* 이름은 assets/vehicle.glb 의 모델 이름이고 치수는 tools/vehicle/cars.py 와 같다. wz: 앞뒤 바퀴의 z, wx: 바퀴의 x, rad: 바퀴 반지름
   top: 몸통 위에 얹는 충돌 상자 [z, 반 길이, 지붕 높이, 반 폭], lamp: 전조등과 미등의 자리 [x, y, z, x, y, z] */
const CAR = { len: 4.9, w: 1.84, h: 1.5, wz: [1.4, -1.36], wx: 0.8, rad: 0.34, top: [[-0.35, 1.05, 1.5]], lamp: [0.62, 0.735, 2.32, 0.66, 0.66, -2.36] },
  KINDS = [
    { name: 'sedan', ...CAR },
    { name: 'wagon', ...CAR, h: 1.57, top: [[-0.8, 1.45, 1.57], [-0.95, 0.42, 1.92, 0.36]] },
    { name: 'taxi', ...CAR, color: '#c98a12' },
    { name: 'van', len: 5.1, w: 1.98, h: 2.1, wz: [1.55, -1.5], wx: 0.87, rad: 0.34, top: [[-0.3, 2.05, 2.1]], lamp: [0.62, 0.8, 2.42, 0.74, 0.74, -2.48] },
    { name: 'police', ...CAR, color: '#101216' },
    { name: 'truck', len: 6.4, w: 2.1, h: 2.92, wz: [2.32, -1.9], wx: 0.86, rad: 0.44, top: [[-1.33, 1.85, 2.92], [1.25, 0.6, 2.2], [2.4, 0.7, 1.33]], lamp: [0.69, 0.92, 3.13, 0.82, 0.72, -3.19] },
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
let lampM, under, glowM, poolM, glowN = 0, poolN = 0, tootT = 0, sprayT = 0;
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
  // 등마다 밝기가 다르다: 인스턴스 색의 첫 칸은 붉은 미등에, 둘째 칸은 나머지 등에 곱한다
  lampM.onBeforeCompile = (s) =>
    (s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.xyz=color.xyz*mix(instanceColor.y,instanceColor.x,step(color.y*2.5,color.x));\n#endif'));
  meshes = KINDS.map((k, n) => {
    const L = cars.filter((c) => c.kind === n),
      size = [k.w, k.h - 0.3, k.len];
    L.forEach((c, i) => (c.at = i));
    return [
      fleet(k.name, L.length, { size, far: k.name + '_far', tint: (i) => _col.set(L[i].evc ? '#1a1418' : k.color || COLORS[L[i].i % COLORS.length]) }),
      fleet(k.name + '_lamp', L.length, { reach: 260, glow: lampM, tint: () => _col.setRGB(0.5, 1, 0) }),
    ];
  });
  wheelM = fleet('wheel', cars.length * 4);
  under = shades(cars.length);
  // 번지는 등과 바닥에 떨어지는 빛: 진짜 조명 대신 더해 그리는 판(조명을 켜고 끄면 재질을 모두 다시 엮느라 화면이 멈춘다). 매 프레임 앞에서부터 다시 채운다
  const lit = (g, n, vs, fs, o) => {
    const m = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 u; varying vec3 c; void main(){ c=instanceColor; ' + vs + ' }',
        fragmentShader: 'varying vec2 u; varying vec3 c; void main(){ ' + fs + ' }',
        ...o,
      }),
      n,
    );
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    m.instanceMatrix.array.fill(0);
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
    return m;
  };
  // 카메라를 보는 판. 행렬의 첫 칸이 크기이고, 멀어도 점으로 남게 거리에 맞춰 키운다
  glowM = lit(
    new THREE.PlaneGeometry(1, 1),
    512,
    'u=position.xy*2.; vec4 p=viewMatrix*vec4(instanceMatrix[3].xyz,1.); p.xy+=position.xy*max(instanceMatrix[0].x,-p.z*.0075); p.z+=.3; gl_Position=projectionMatrix*p;',
    'float d=dot(u,u), e=max(0.,1.-d); gl_FragColor=vec4(c*(exp(-d*13.)*e+.2*e*e*e*e),1.);', // 가장자리로 갈수록 천천히 사라진다: 뚝 끊기면 등이 원판으로 보인다,
  );
  poolM = lit(
    new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0, 0.5),
    256,
    'u=vec2(position.x*2.,position.z); gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);',
    'float w=.3+u.y*.7, a=(1.-smoothstep(0.,1.,abs(u.x)/w))*smoothstep(0.,.1,u.y)*pow(max(0.,1.-u.y),1.5); gl_FragColor=vec4(c*a,1.);',
    { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 },
  );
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
const wrapLane = (l) => ((((Math.round(l / PITCH - 0.5) + 6) % 12) + 12) % 12 - 5.5) * PITCH;
/* ───── 교차로에서 돌기 ─────
   우회전은 안쪽 모퉁이를 반지름 5m 로, 좌회전은 맞은편 차로를 가로질러 7m 로 돈다. 그동안은 차로 대신 이 호(c.arc)를 따라가고, 다 돌면 새 길의 차가 된다.
   k: 1 우회전, -1 좌회전. 우측 통행이라 차의 오른쪽은 (-앞.z, 앞.x) */
const TURN = 4.6, // 모퉁이를 도는 속도(m/s)
  RAD = { 1: 5, [-1]: 7 },
  lead = (k) => (k > 0 ? 2.2 + RAD[1] : RAD[-1] - 2.2), // 교차로 가운데에서 호가 시작하는 자리까지
  turned = (c, k) => k * (c.axis ? c.dir : -c.dir), // 돈 뒤의 방향
  same = (c, axis, lane, dir) => (groups.get(axis + '|' + wrapLane(lane) + '|' + dir) || []).filter((q) => q !== c && !q.off && Math.abs(q.lane - lane) < 1);
// 다음 교차로(가운데가 mid)에서 갈 길. 곧은 길이 끊기면(강가) 열린 쪽으로 돈다
function plan(c, mid) {
  const L = [1, -1].filter((k) => drivable(c.axis ^ 1, mid, c.lane + turned(c, k) * 22)),
    r = Math.random();
  if (!drivable(c.axis, c.lane, mid + c.dir * 22)) return L.length ? L[c.i % L.length] : 0;
  return r < 0.2 && L.includes(1) ? 1 : r > 0.86 && L.includes(-1) ? -1 : 0;
}
// 지금 돌아도 되는가: 나갈 차로에 차 한 대 들어갈 자리가 있고, 좌회전이면 마주 오는 차가 없다
function clearTurn(c, mid, k) {
  const d2 = turned(c, k);
  for (const q of same(c, c.axis ^ 1, mid, d2)) {
    const a = (q.s - c.lane) * d2;
    if (a > -3 && a < 15 && q.now < 3) return false;
  }
  if (k < 0)
    for (const q of same(c, c.axis, c.lane, -c.dir)) {
      const a = (q.s - mid) * c.dir; // 마주 오는 차가 교차로 가운데까지 남긴 거리
      if (a > -6 && a < 12 + q.now * 3.2 && (q.now > 1 || light(c.axis) !== 'r')) return false;
    }
  return true;
}
function arcStart(c, mid, k) {
  const R = RAD[k],
    fx = c.axis ? c.dir : 0,
    fz = c.axis ? 0 : c.dir,
    rx = -fz,
    rz = fx,
    cx = c.axis ? mid : c.lane,
    cz = c.axis ? c.lane : mid,
    a = k > 0 ? 2.2 + R : 2.2 - R; // 호의 중심은 교차로 가운데에서 오른쪽으로 a, 앞으로 -k*a
  c.arc = { x: cx + a * (rx - k * fx), z: cz + a * (rz - k * fz), r: R, k, cx, cz, ex: k * rx, ez: k * rz, end: Math.abs(a) - 0.3, n: { axis: c.axis ^ 1, lane: mid, dir: turned(c, k) } };
  c.blink = k;
}
// 따라갈 길의 틀: 앞(fx, fz), 옆(lx, lz), 옆으로 벗어난 거리 e, 길이 휘는 만큼의 회전 속도
const F = { fx: 0, fz: 1, lx: 1, lz: 0, e: 0, spin: 0 };
function path(c, t) {
  const A = c.arc;
  if (A) {
    const x = t.x - A.x,
      z = t.z - A.z,
      d = Math.hypot(x, z) || 1;
    F.lx = x / d;
    F.lz = z / d;
    F.fx = -F.lz * A.k;
    F.fz = F.lx * A.k;
    F.e = d - A.r;
    F.spin = (-A.k * c.now) / A.r;
  } else {
    F.fx = c.axis ? c.dir : 0;
    F.fz = c.axis ? 0 : c.dir;
    F.lx = c.axis ? 0 : 1;
    F.lz = c.axis ? 1 : 0;
    F.e = (c.axis ? t.z : t.x) - off(c) - (c.dodge || 0) * (c.axis ? -c.dir : c.dir);
    F.spin = 0;
  }
}
// 가는 쪽으로 far 안에서 길을 막는 것까지의 거리. 모퉁이를 도는 차는 차로 좌표 대신 이것으로 본다
function gap(c, t, far) {
  let m = far;
  const wide = c.half[0] + 0.35,
    hit = (x, z, r, who) => {
      const dx = x - t.x,
        dz = z - t.z,
        d = dx * F.fx + dz * F.fz;
      if (d > 0 && d - r < m && Math.abs(dx * F.fz - dz * F.fx) < wide + r) {
        m = Math.max(0, d - r);
        c.held = who;
      }
    };
  for (const q of cars)
    if (q !== c && !q.off && (q.hurt > 0 || !(c.stuck > 6))) {
      const a = q.b.translation();
      hit(a.x, a.z, 1.3, 2);
    }
  for (const h of walkers.heroes || []) if (h.roof !== c && c.guest !== h && h.p.y - HH < 3) hit(h.p.x, h.p.z, 0.45, 1);
  for (const p of walkers.list) hit(p.x, p.z, 0.4, 1);
  for (const f of foes) if (f.st !== 'off' && f.p.y < 3) hit(f.p.x, f.p.z, 1.5, 0);
  return m;
}
// 달리는 길을 바꾸고 앞차를 찾는 무리도 옮긴다
function regroup(c, n) {
  const g = groups.get(c.axis + '|' + c.home + '|' + c.dir);
  g.splice(g.indexOf(c), 1);
  Object.assign(c, n);
  c.arc = c.plan = null;
  c.blink = 0;
  c.home = wrapLane(n.lane);
  const key = c.axis + '|' + c.home + '|' + c.dir;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(c);
}
export function place(c) {
  grip(c, false);
  const o = off(c);
  c.now = c.sp * 0.6;
  c.hurt = c.dead = c.smoke = c.alarm = c.dodge = c.wait = c.blink = 0;
  c.arc = c.plan = null;
  c.b.setTranslation(_p.set(c.axis ? c.s : o, -0.035, c.axis ? o : c.s), true);
  c.b.setRotation(_q.setFromAxisAngle(UP, yawOf(c)), true);
  c.b.setAngvel({ x: 0, y: 0, z: 0 }, true);
  c.set.set(c.axis ? c.dir * c.now : 0, 0, c.axis ? 0 : c.dir * c.now);
  c.b.setLinvel(c.set, true);
}
// 주행 중에는 바퀴가 구르므로 차체 마찰이 없고, 사고가 나면 바닥에 긁힌다.
// 달리는 차체는 바퀴가 받친다(FLOAT): 바닥 그물에 얹혀 미끄러지면 세모의 이음매를 넘을 때마다 한 걸음씩 덜 가서 차가 떨리고, 지붕에 탄 사람의 속도가 어긋난다
const FLOAT = -0.03;
const grip = (c, on) => {
  if (c.grip !== on) {
    c.grip = on;
    c.b.setGravityScale(on ? 1 : 0, true);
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
  if (S.p.y - HH > t.y + 0.7 && k < 26) {
    // 지붕이나 보닛에 내려섰다. 떨어져 박힌 것이 아니면 출렁이기만 한다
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
    line = 7.95 + hl, // 교차로 가운데에서 정지선에 선 차의 자리까지
    left = c.axis ? -c.dir : c.dir; // 옆 좌표에서 길 가운데(맞은편 차로) 쪽의 부호
  let w = c.sp,
    dodge = 0,
    first = 99,
    red = false;
  c.held = 0; // 사람(1)이나 선 차(2)에 막혀 있는가: 오래 막히면 경적을 울린다
  const stopAt = (d) => {
    w = Math.min(w, d < 0.4 ? 0 : Math.sqrt(2 * 7 * d));
  };
  if (!drivable(c.axis, c.lane, s + c.dir * 24)) w = Math.min(w, 4.5);
  if (light(c.axis) !== 'g' && land(x, z) < 2) {
    const cross = (Math.floor((s * c.dir + line) / PITCH + 0.5) + 0.5) * PITCH,
      d = cross - line - s * c.dir;
    if (d > -0.6 && d < 30 && (light(c.axis) === 'r' || d > (c.now * c.now) / 14)) {
      stopAt(Math.max(0, d));
      red = d < 3;
    }
  }
  // 다음 교차로에서 갈 길은 방향지시등을 켤 만큼 앞에서 정한다. 돌 차는 미리 줄이고, 마주 오는 차나 나갈 길이 막혀 있으면 호가 시작하는 자리에서 기다린다
  const u = s * c.dir,
    U = (Math.ceil((u - 3) / PITCH - 0.5) + 0.5) * PITCH,
    P = c.plan?.U === U ? c.plan : U - u < 40 ? (c.plan = { U, k: plan(c, U * c.dir), t: 0 }) : null;
  if (P?.k) {
    const d = U - lead(P.k) - u,
      mid = U * c.dir,
      must = !drivable(c.axis, c.lane, mid + c.dir * 22); // 곧은 길이 없으면 기다려서라도 돈다
    w = Math.min(w, Math.sqrt(TURN * TURN + 7 * Math.max(0, d)));
    if (d < 12) {
      const free = clearTurn(c, mid, P.k) || (P.t += 1 / 60) > 9;
      if (!must && (d < -1.5 || (!free && P.t > 4))) P.k = 0; // 오래 막히거나 돌 자리를 지나쳤으면 그냥 곧장 간다
      else if (!free) stopAt(Math.max(0, d));
      else if (d < 0.2) arcStart(c, mid, P.k);
    }
  }
  c.blink = P ? P.k : 0;
  for (const q of groups.get(c.axis + '|' + c.home + '|' + c.dir) || [])
    if (q !== c && !q.off && !(q.hurt > 0)) {
      let d = (q.s - s) * c.dir;
      d = ((d % (SPAN * 2)) + SPAN * 2) % (SPAN * 2);
      if (d < 30) stopAt(Math.max(0, d - 2.1 - hl - q.half[1]));
    }
  const see = (p, y, keep = 0) => {
    if (y > 3) return;
    const d = ((c.axis ? p.x : p.z) - s) * c.dir,
      e = Math.abs((c.axis ? p.z : p.x) - o);
    if (e < 1.7 + keep * 0.18 && d > -1 && d < 16 + keep) {
      stopAt(Math.max(0, d - 1.35 - hl - keep));
      if (!keep && d - hl < 9) c.held = 1;
    }
  };
  // 다른 차로의 차가 길을 막고 있으면 멈춘다. 서로 양보하다 굳지 않도록 번호가 앞선 차가 먼저 가고, 오래 막히면 빠져나간다
  for (const q of cars) {
    if (q === c || q.off || (q.hurt <= 0 && ((q.axis === c.axis && q.home === c.home && q.dir === c.dir) || (q.now > 1 && q.i > c.i) || c.stuck > 6))) continue;
    const t = q.b.translation(),
      d = ((c.axis ? t.x : t.z) - s) * c.dir,
      g = ((c.axis ? t.z : t.x) - o) * left; // 내 차로 가운데에서 길 가운데 쪽으로 잰 옆 거리
    if (q.hurt > 0) {
      // 사고 난 차: 제 차로 안에서 비킬 수 있으면 비키고, 맞은편이 비었으면 넘어가서 천천히 지나가고, 아니면 멀찍이 서서 기다린다
      if (d < -hl - 4 || d > 26 || Math.abs(g) >= 3.1) continue;
      const busy = () => same(c, c.axis, c.lane, -c.dir).some((r) => (r.s - s) * c.dir > -8 && (r.s - s) * c.dir < 45),
        by = g - 3.1 >= -1.5 ? g - 3.1 : g + 3.1 <= 5.8 && (g + 3.1 < 0.9 || !busy()) ? g + 3.1 : null;
      if (by == null) {
        stopAt(Math.max(0, d - 6.75 - hl));
        c.held = 2;
      } else if (d < first) {
        first = d;
        dodge = by;
        w = Math.min(w, 4);
        if (Math.abs(((c.axis ? z : x) - o) * left - by) > 0.9) stopAt(Math.max(0, d - 5.5 - hl)); // 다 비킨 뒤에 옆을 지난다
      }
      continue;
    }
    if (d > 1 && d < 24 && Math.abs(g) < (q.axis === c.axis ? 1.9 : 3.4)) {
      stopAt(Math.max(0, d - 3.75 - hl));
      if (q.now < 0.5) c.held = 2;
    }
  }
  c.dodge = damp(c.dodge || 0, dodge, 2.2, 1 / 60);
  for (const h of walkers.heroes || []) if (h.roof !== c && c.guest !== h) see(h.p, h.p.y - HH);
  if (G.raidP) {
    // 레이드가 벌어지는 거리로는 들어가지 않는다
    const d = (G.raidP.x - x) * (c.axis ? c.dir : 0) + (G.raidP.z - z) * (c.axis ? 0 : c.dir);
    if (d > 0 && Math.abs(c.axis ? G.raidP.z - z : G.raidP.x - x) < 26) stopAt(Math.max(0, d - 34));
  }
  for (const p of walkers.list) see(p, 0);
  for (const f of foes) if (f.st !== 'off') see(f.p, f.p.y, 5); // 차도에서 싸우는 악당과 쓰러진 악당 앞에서는 멀찍이 서고, 경적은 울리지 않는다
  if (red) c.held = 0; // 빨간불에 정지선에 서 있는 동안은 막힌 것이 아니다: 앞을 건너는 사람에게 경적을 울리지 않는다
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
      if (c.arc) regroup(c, c.arc.n); // 돌다가 받혔으면 깨어나서는 새 길의 차다
      continue;
    }
    c.dead = 0;
    grip(c, false);
    let w;
    if (c.arc && !c.evc) {
      const A = c.arc;
      path(c, t);
      c.held = 0;
      w = Math.min(TURN, Math.sqrt(14 * Math.max(0, gap(c, t, 8) - c.half[1] - 1.1)));
      if ((t.x - A.cx) * A.ex + (t.z - A.cz) * A.ez > A.end) regroup(c, A.n); // 다 돌았다
    } else w = c.evc ? flee(c, t, dt) : want(c, t.x, t.z);
    path(c, t);
    c.brk = w < c.now - 0.3 || c.now < 0.3; // 브레이크등
    c.wait = c.held && c.now < 0.6 ? (c.wait || 0) + dt : 0;
    c.stuck = c.now < 0.5 && light(c.axis) === 'g' ? (c.stuck || 0) + dt : c.now > 3 ? 0 : c.stuck || 0;
    c.now += clamp(w - c.now, -11 * dt, 4 * dt);
    c.dive = damp(c.dive || 0, clamp((w - c.now) * 0.012, -0.035, 0.03), 5, dt);
    const r = b.rotation();
    _q.set(r.x, r.y, r.z, r.w);
    _v.set(0, 0, 1).applyQuaternion(_q);
    // 옆으로 옮겨 갈 때는 코도 그쪽으로 돌린다(선 채로는 돌지 않는다)
    const lat = clamp(-F.e * 1.6, -2.2, 2.2) * Math.min(1, 0.25 + c.now * 0.2),
      fwd = Math.max(c.now, 3),
      dy = wrap(Math.atan2(F.fx * fwd + F.lx * lat, F.fz * fwd + F.lz * lat) - Math.atan2(_v.x, _v.z)),
      go = c.now * Math.max(0, cos(dy));
    _u.copy(UP).applyQuaternion(_q);
    c.set.set(F.fx * go + F.lx * lat, land(t.x, t.z) ? clamp((FLOAT - t.y) * 12, -4, 0.5) : lv.y - 20 * dt, F.fz * go + F.lz * lat); // 물 위에는 바퀴가 디딜 바닥이 없다: 떨어지면 다시 놓인다
    b.setLinvel(c.set, true);
    b.setAngvel({ x: -_u.z * 6, y: clamp(dy * 2.5 + F.spin, -2, 2), z: _u.x * 6 }, true);
  }
}
const ss = (a, b, x) => ((x = clamp((x - a) / (b - a), 0, 1)), x * x * (3 - 2 * x));
// 번지는 등 하나: 차의 좌표 (x, y, z) 에 크기 s, 색 (r, g, b)
function glow(c, x, y, z, s, r, g, b) {
  if (glowN >= 512) return;
  _p.set(x, y, z).applyMatrix4(c.m);
  const A = glowM.instanceMatrix.array,
    C = glowM.instanceColor.array,
    o = glowN * 16,
    q = glowN++ * 3;
  A[o] = s;
  A[o + 12] = _p.x;
  A[o + 13] = _p.y;
  A[o + 14] = _p.z;
  C[q] = r;
  C[q + 1] = g;
  C[q + 2] = b;
}
// 바닥에 떨어지는 빛 하나: 차의 좌표 z 에서 yaw 쪽으로 폭 w, 길이 l
function pool(c, z, yaw, w, l, r, g, b) {
  if (poolN >= 256) return;
  _m.makeRotationY(yaw)
    .scale(_v.set(w, 1, l))
    .setPosition(_p.set(0, 0, z).applyMatrix4(c.m).setY(0.06))
    .toArray(poolM.instanceMatrix.array, poolN * 16);
  const C = poolM.instanceColor.array,
    q = poolN++ * 3;
  C[q] = r;
  C[q + 1] = g;
  C[q + 2] = b;
}
// 차 한 대의 빛: 밤의 전조등과 미등, 브레이크등, 방향지시등, 경광등. 카메라까지의 거리를 돌려준다
function lights(c, k, n) {
  const e = c.m.elements,
    dx = camera.position.x - e[12],
    dz = camera.position.z - e[14],
    far = Math.hypot(dx, dz) || 1;
  if (far > 170 || e[5] < 0.5) return far; // 뒤집힌 차는 등이 꺼졌다
  const face = (e[8] * dx + e[10] * dz) / far, // 1 이면 카메라가 차의 정면에 있다
    on = c.alarm > 0 && sin(c.alarm * 16) < 0 ? 0 : 1 - ss(110, 170, far),
    front = ss(-0.25, 0.35, face) * on,
    rear = ss(-0.25, 0.35, -face) * on,
    yaw = Math.atan2(e[8], e[10]),
    [hx, hy, hz, tx, ty, tz] = k.lamp;
  if (n > 0.15) {
    const I = 2.1 * n * front;
    if (I > 0.02) for (const g of far > 70 ? [0] : [1, -1]) glow(c, hx * g, hy, hz + 0.06, far > 70 ? 1.3 : 0.9, I, I * 0.88, I * 0.64);
    const q = 0.36 * n * on * (1 - ss(60, 85, far));
    if (q > 0.01) pool(c, hz - 0.3, yaw, 7.5, 17, q, q * 0.83, q * 0.56);
  }
  const R = (0.25 * n + 0.75 * c.brake) * rear * 1.6;
  if (R > 0.03) for (const g of [1, -1]) glow(c, tx * g, ty, tz - 0.06, 0.32 + 0.16 * c.brake, R, R * 0.06, R * 0.03);
  const q = 0.2 * c.brake * (0.3 + 0.7 * n) * on * (1 - ss(40, 60, far));
  if (q > 0.01) pool(c, tz + 0.2, yaw + PI, 4.8, 4.6, q, q * 0.05, q * 0.03);
  if (c.blink && (G.clock * 1.5 + c.i * 0.37) % 1 < 0.5) {
    const x = -c.blink * (k.w / 2 - 0.08), // 차의 오른쪽은 -x
      B = 2;
    if (front > 0.02) glow(c, x, hy - 0.08, hz - 0.02, 0.42, B * front, B * front * 0.5, B * front * 0.06);
    if (rear > 0.02) glow(c, x, ty + 0.04, tz, 0.42, B * rear, B * rear * 0.5, B * rear * 0.06);
  }
  if (c.cop > 0.05) {
    // 경광등: 빨강과 파랑이 번갈아 두 번씩 번쩍이고, 바닥에는 두 줄기 빛이 돈다
    const p = (G.clock * 2.1 + c.i * 0.3) % 1,
      red = p < 0.5,
      f = ((p * 4) % 1 < 0.6 ? 4.5 : 0.5) * c.cop * on,
      a = G.clock * 6.5 + c.i,
      w = 0.42 * c.cop * (0.25 + 0.75 * n) * on * (1 - ss(60, 90, far));
    glow(c, red ? 0.29 : -0.29, 1.66, -0.3, 0.75, red ? f : f * 0.08, f * (red ? 0.05 : 0.22), red ? f * 0.03 : f);
    if (w > 0.01) {
      pool(c, -0.3, a, 8, 12, w, w * 0.05, w * 0.03);
      pool(c, -0.3, a + PI, 8, 12, w * 0.08, w * 0.2, w);
    }
  }
  return far;
}
export function updateCars(dt) {
  const n = night();
  lampM.color.setScalar(1 + n * 2.4);
  glowN = poolN = 0;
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
      sfx(c.at % 2 ? 'toot' : 'horn', c.b.translation(), 0.6, 0.94 + (c.at % 5) * 0.04); // 차마다 제 경적이 있다
    }
    // 브레이크를 밟으면 미등이 밝아진다(밤에는 미등이 이미 켜져 있어 덜 올린다)
    c.brake = damp(c.brake || 0, c.brk && c.hurt <= 0 ? 1 : 0, 16, dt);
    M[1].slots.tint(c.at, _col.setRGB(0.5 + c.brake * (2.1 - 1.1 * n), 1, 0));
    if (c.kind === 4) {
      // 경찰차: 가까이에서 사건이나 사고가 나면 경광등을 켠다
      if ((c.scan = (c.scan || 0) - dt) < 0) {
        c.scan = 0.5;
        const t = c.b.translation(),
          by = (p, r) => !!p && Math.hypot(p.x - t.x, p.z - t.z) < r;
        c.busy = by(G.raidP, 160) || EV.some((q) => by(q.p, 110)) || cars.some((q) => q !== c && !q.off && (q.alarm > 0 || q.hurt > 0 || q.evc) && by(q.b.translation(), 80));
        if (c.busy && !(c.cop > 0.05) && G.clock - (c.wail ?? -99) > 20) {
          c.wail = G.clock;
          sfx('siren', t, 0.5);
        }
      }
      c.cop = damp(c.cop || 0, c.busy ? 1 : 0, 4, dt);
    }
    const far = lights(c, k, n);
    // 사람이나 선 차에 막혀 오래 서 있으면 경적을 짧게 울린다. 여러 대가 한꺼번에 울리지는 않는다
    if (!c.wait) c.toot = 0;
    else if (c.wait > (c.toot || (c.arc ? 6 : 1.6)) && G.clock - tootT > 0.9 && far < 70) { // 돌다가 횡단보도 앞에 선 차는 더 오래 참는다
      tootT = G.clock;
      c.toot = c.wait * 2 + 3 + Math.random() * 3; // 처음에는 성급하게, 갈수록 드물게
      sfx(c.at % 2 ? 'toot' : 'horn', c.b.translation(), 0.5, 0.94 + (c.at % 5) * 0.04);
    }
    // 젖은 길에서는 뒷바퀴 둘이 물안개를 끌고 간다. 빠를수록 짙고, 먼 차와 선 차에서는 나지 않는다
    const wk = Math.max(W.rain, W.wet * 0.5);
    if (far < 60 && c.now > 5 && wk > 0.3) spray(_p.set((Math.random() < 0.5 ? 1 : -1) * k.wx, 0.06, k.wz[1] - 0.45).applyMatrix4(c.m), c.b.linvel(), clamp((c.now - 4) / 9, 0, 1) * (1 - ss(28, 60, far)) * clamp(wk * 1.6, 0, 1), dt);
    if (c.smoke > 0 && Math.random() < 0.4)
      emit(_p.set(0, 0.95, k.len / 2 - 0.7).applyMatrix4(c.m), _v.set(rv() * 0.3, 1.5 + Math.random(), rv() * 0.3), {
        c: 0x3c3a42,
        size: 0.7,
        life: 1.8,
        grow: 2.6,
        drag: 0.8,
        a: 0.4,
      });
    if (far < 32 && c.now > 6 && G.clock - sprayT > 0.5 && Math.max(W.rain, W.wet * 0.5) > 0.3 && Math.random() < dt * c.now * 1.1) (sprayT = G.clock + Math.random() * 0.3), sfx('spray', c.b.translation(), clamp(c.now / 16, 0.4, 1), 0.85 + (c.at % 4) * 0.08); // 젖은 길을 가까이 지나는 차의 바퀴가 물을 가른다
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
  for (const [m, k] of [
    [glowM, glowN],
    [poolM, poolN],
  ]) {
    m.count = k;
    m.visible = k > 0;
    for (const a of [m.instanceMatrix, m.instanceColor]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, k * a.itemSize);
      a.needsUpdate = k > 0;
    }
  }
}
// 카메라 가림(loop.js): 광선이 차에 닿는 거리. 차는 몸통과 지붕 상자로 본다
const _b = { x0: 0, x1: 0, y0: 0, y1: 0, z0: 0, z1: 0 },
  _o = V(),
  _d = V();
export function carCast(o, d, max) {
  let m = max;
  for (const c of cars) {
    const e = c.m.elements,
      x = o.x - e[12],
      y = o.y - e[13],
      z = o.z - e[14];
    if (c.off || x * x + z * z > (max + 4) ** 2) continue;
    const k = KINDS[c.kind];
    _o.set(x * e[0] + y * e[1] + z * e[2], x * e[4] + y * e[5] + z * e[6], x * e[8] + y * e[9] + z * e[10]);
    _d.set(d.x * e[0] + d.y * e[1] + d.z * e[2], d.x * e[4] + d.y * e[5] + d.z * e[6], d.x * e[8] + d.y * e[9] + d.z * e[10]);
    for (const [cz, l, h, w = k.w / 2] of [[0, k.len / 2, 0.88], ...k.top]) {
      _b.x0 = -w;
      _b.x1 = w;
      _b.y0 = h > 0.88 ? 0.88 : 0.1;
      _b.y1 = h;
      _b.z0 = cz - l;
      _b.z1 = cz + l;
      m = Math.min(m, rayBox(_o, _d, _b, m));
    }
  }
  return m;
}
