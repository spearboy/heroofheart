// 거리의 놀거리: 튀어 오르는 차양, 물기둥, 성당 종과 비둘기, 자판기, 미끄러지는 전선.
// 자리는 모두 도시 표에서 정해지고, 다른 참가자가 한 것도 그 사람의 자리와 속도만 보고 이 화면에서 함께 일으킨다
import * as THREE from 'three';
import { G, HH, PI, Q, S, UP, V, clamp, cos, damp, keys, sin, wrap } from './core.js';
import { BASES, BELLS, N, PITCH, SIDE, cellOf, h01, near, parks, solid } from './city.js';
import { detailPlans, detailTypes } from './cityDetail.js';
import { cbox, finish, surf } from './surface.js';
import { cyl, join } from './geo.js';
import { cast } from './rays.js';
import { crowd, react } from './people.js';
import { jetList } from './props.js';
import { bend, burst, emit, ring, rv, spark } from './fx.js';
import { sfx } from './audio.js';
import { msg } from './hud.js';
import { scene } from './view.js';
import { Slots } from './pool.js';

const _a = V(),
  _b = V(),
  _c = V(),
  _q = Q(),
  _s = V(),
  _m = new THREE.Matrix4(),
  _w = new THREE.Matrix4(),
  FWD = V(0, 0, 1),
  feet = new Map(); // 사람마다 지난 프레임의 발 높이
// 처음 가까이 간 놀거리는 한 번만 짧게 알려 준다
const told = (k, t) => {
  try {
    const o = (localStorage.heartToys || '').split(' ');
    if (o.includes(k)) return;
    localStorage.heartToys = [...o, k].join(' ').trim();
  } catch {
    return;
  }
  msg(t());
  G.msgT = 3.4;
};
const planAt = (p) => detailPlans[cellOf(p.x) * SIDE + cellOf(p.z)] || [];

/* ───── 차양: 떨어지는 힘을 되돌려 준다 ───── */
let dents = []; // 눌렸다 펴지는 차양 { n 자리 번호, t, m 원래 행렬 }
// 차양 면의 높이. 벽에서 z 만큼 나온 곳
const cloth = (z) => 0.12 + 1.72 + Math.sqrt(Math.max(0, 1.25 ** 2 - (z - 0.12) ** 2));
function awnings(h, y0) {
  const y = h.p.y - HH;
  if (y > 6 || y0 < 1.5 || h.v.y > -2) return;
  for (const [k, x, , z, yaw, sx] of planAt(h.p)) {
    if (k !== 'awning') continue;
    const dx = h.p.x - x,
      dz = h.p.z - z,
      u = dx * cos(yaw) - dz * sin(yaw),
      d = dx * sin(yaw) + dz * cos(yaw);
    if (Math.abs(u) > 1.85 * sx + 0.2 || d < 0 || d > 1.5) continue;
    const top = cloth(Math.min(d, 1.2));
    if (y0 < top - 0.1 || y > top + 0.05) continue;
    if (rolled(x, z)) continue; // 말려 올라간 차양은 받아 주지 않는다
    const s = detailTypes.awning.slots,
      A = s.src;
    for (const n of s.used)
      if (Math.abs(A[n * 16 + 12] - x) < 0.01 && Math.abs(A[n * 16 + 14] - z) < 0.01 && !dents.some((q) => q.n === n)) dents.push({ n, t: 0, k: clamp(-h.v.y / 20, 0.25, 1), m: new THREE.Matrix4().fromArray(A, n * 16) });
    sfx('leap', h === S ? null : h.p, 0.6, 1.25);
    sfx('whoosh', h === S ? null : h.p, 0.6, 0.8);
    if (h !== S || S.slam) return; // 강타는 차양을 찢듯 뚫고 땅까지 내려간다
    S.p.y = S.prev.y = top + HH + 0.02;
    S.v.y = clamp(-S.v.y * 0.8, 10, 24);
    S.v.x += sin(yaw) * 3.5; // 벽에서 떨어지게 길 쪽으로
    S.v.z += cos(yaw) * 3.5;
    Object.assign(S, { ground: false, onBody: 0, air: 1, jumped: false });
    ring(_a.set(S.p.x, top + 0.1, S.p.z), UP, 1.6, 0.35, 0xffffff);
    return;
  }
}
function undent(dt) {
  dents = dents.filter((q) => {
    q.t += dt;
    const s = detailTypes.awning.slots,
      w = Math.exp(-q.t * 5) * cos(q.t * 24) * 0.34 * q.k;
    if (!s.used.has(q.n) || Math.abs(s.src[q.n * 16 + 12] - q.m.elements[12]) > 0.01) return false; // 그 사이 다른 차양이 쓰는 자리가 됐다
    if (q.t > 1) return s.set(q.n, q.m), false;
    s.set(q.n, _m.copy(q.m).multiply(_w.makeScale(1, 1 - w * 0.4, 1 + w * 0.12)));
    return true;
  });
}

/* 차양 걷기. 차양에는 충돌체가 없어 카메라 자리를 고를 때(loop.js 의 카메라, mission.js 의 stage) 보이지 않는다. 카메라가 그 밑에 들면 어두운 밑면이 화면 위쪽을 덮으므로
   ① 대화 장면이 도는 동안 p 둘레 r 안의 차양(furl) ② 어깨 너머로 볼 때 카메라가 밑에 든 차양과, 카메라에서 주인공까지를 가로막는 차양을 벽 위 이음매 쪽으로 말아 올린다.
   다 말리면 크기 0 이라 그려지지 않는다(pool.js 의 cullSlots). 컷으로 바뀔 때는 한 번에 말고 편다. 1인칭에서는 머리 위 차양이 제대로 보여야 하므로 걷지 않는다 */
const rolls = new Map(); // 자리 번호 → { m 원래 행렬, f 말린 정도, x z 마지막에 써 둔 자리 }
let furlAt = null,
  seen = null, // 지난 프레임의 카메라 자리
  snap = false;
export const furl = (p, r = 7) => (undent(9), (snap = true), (furlAt = p ? { x: p.x, z: p.z, r } : null)); // 눌려서 출렁이던 차양은 먼저 제 모양으로
const rolled = (x, z) => [...rolls.values()].some((q) => q.f > 0.5 && Math.abs(q.m.elements[12] - x) + Math.abs(q.m.elements[14] - z) < 0.01);
// C 카메라 자리(1인칭과 메뉴에서는 null), H 어깨 너머로 볼 때 보는 사람의 머리 자리(연출 카메라에서는 null), feet 그 사람의 발 높이
export function rollAwnings(dt, C, H, feet) {
  const s = detailTypes.awning.slots,
    A = s.src;
  if (snap || !C !== !seen || (C && C.distanceTo(seen) > 4)) dt = 9;
  snap = false;
  seen = C ? (seen ?? new THREE.Vector3()).copy(C) : null;
  for (const n of s.used) {
    const o = n * 16;
    let q = rolls.get(n);
    if (q && Math.abs(A[o + 12] - q.x) + Math.abs(A[o + 14] - q.z) > 0.01) rolls.delete(n), (q = null); // 그 사이 다른 차양이 쓰는 자리가 됐다
    const E = q ? q.m.elements : A,
      b = q ? 0 : o,
      ox = E[b + 12],
      oy = E[b + 13],
      oz = E[b + 14];
    let on = !!furlAt && Math.hypot(ox - furlAt.x, oz - furlAt.z) <= furlAt.r;
    const see = C && Math.abs(ox - C.x) + Math.abs(oz - C.z) < 14 && (!H || feet - oy < 2.2),
      by = S.wall?.up && Math.abs(ox - S.p.x) + Math.abs(oz - S.p.z) < 4; // 차양 밑에서 벽을 달려 오른다: 머리가 닿기 전에 비켜 준다
    if (!on && (see || by)) {
      // 차양 위에 선 사람을 밑에서 올려다볼 때는 두어야 그 위로 떨어져 튀어 오르는 것이 보인다
      const sx = Math.hypot(E[b], E[b + 2]),
        hit = (x, y, z, pad, d0, d1, y0, y1) => {
          const dx = x - ox,
            dz = z - oz,
            d = dx * E[b + 8] + dz * E[b + 10]; // 벽에서 나온 거리
          return Math.abs(dx * E[b] + dz * E[b + 2]) / sx < 1.85 * sx + pad && d > d0 && d < d1 && y - oy > y0 && y - oy < y1;
        };
      on = (by && hit(S.p.x, S.p.y, S.p.z, 0.4, -0.4, 1.7, -9, 3.7)) || (see && hit(C.x, C.y, C.z, 0.5, -0.4, 1.7, -9, 3.2)); // 카메라가 차양 밑에 들었다
      for (let i = 1; see && H && i < 8 && !on; i++) on = hit(C.x + ((H.x - C.x) * i) / 8, C.y + ((H.y - C.y) * i) / 8, C.z + ((H.z - C.z) * i) / 8, 0, 0, 1.4, 2.1, 3.1); // 천이 카메라와 주인공 사이를 가로막는다
    }
    if (!q) {
      if (!on || dents.some((d) => d.n === n)) continue; // 출렁이는 동안에는 기다린다
      rolls.set(n, (q = { m: new THREE.Matrix4().fromArray(A, o), f: 0 }));
    }
    q.f = clamp(q.f + (on ? dt / 0.15 : -dt / 0.3), 0, 1);
    const k = 1 - q.f * q.f * (3 - 2 * q.f);
    if (k === 1) _m.copy(q.m), rolls.delete(n);
    else if (k) _m.copy(q.m).multiply(_w.makeScale(1, k, k).setPosition(0, 2.97 * (1 - k), 0.12 * (1 - k))); // 벽 위 이음매(높이 2.97, 벽에서 0.12)를 붙든 채 줄인다
    else _m.makeScale(0, 0, 0).setPosition(ox, oy, oz);
    s.set(n, _m);
    q.x = _m.elements[12];
    q.z = _m.elements[14];
  }
}
/* ───── 부서진 소화전의 물기둥: 밟으면 떠받친다 ───── */
function geysers(dt) {
  for (const j of jetList()) {
    const d = Math.hypot(j.p.x - S.p.x, j.p.z - S.p.z),
      h = S.p.y - HH - j.p.y;
    if (d < 7) told('jet', () => '물기둥을 밟으면 떠오릅니다');
    if (d > 1.1 || h > 6 || h < -1 || S.ride || S.rope.on || S.down > 0) continue;
    S.v.y = damp(S.v.y, (4.6 - h) * 3.2 + 1, 7, dt);
    S.ground = false;
    S.onBody = 0;
    S.air = Math.max(S.air, 0.2);
    S.soak = Math.max(S.soak || 0, 4);
    if (!(j.wet > G.clock)) (j.wet = G.clock + 0.7), sfx('splash', null, 0.35, 1.4);
    if (Math.random() < 0.6) emit(_a.copy(S.p).setY(S.p.y - HH), _b.set(rv() * 4, 1 + rv(), rv() * 4), { c: 0xcfe6f2, size: 0.16, life: 0.6, g: 12, a: 0.7 });
  }
}

/* ───── 성당 종과 비둘기 ───── */
const FLOCK = 14,
  flocks = []; // { p 앉은 자리, r 흩어진 폭, st 앉음 0 / 날아감 1, t }
let birds;
function layFlocks() {
  for (const b of BELLS) flocks.push({ p: V(b.x, 30, b.z), r: 4.2, edge: true });
  for (const b of BASES) flocks.push({ p: V(b.x - 11, 0.14, b.z + 6), r: 2.6 });
  for (const id of parks) if (h01(id, 3, 811) < 0.5) flocks.push({ p: V((((id / SIDE) | 0) - N) * PITCH + 3, 0.14, ((id % SIDE) - N) * PITCH + 3), r: 2.4 });
  for (const f of flocks) Object.assign(f, { st: 0, t: 0, b: Array.from({ length: FLOCK }, () => ({ p: V(), v: V(), a: Math.random() * 6.28, f: Math.random() * 6 })) });
  flocks.forEach(settle);
}
function settle(f) {
  f.st = f.t = 0;
  f.b.forEach((q, i) => {
    const a = i * 2.4,
      r = f.r * Math.sqrt((i + 0.5) / FLOCK);
    f.edge ? q.p.set(f.p.x + (i & 1 ? 1 : -1) * (i & 2 ? 4.1 : (i / FLOCK) * 7 - 3.5), f.p.y, f.p.z + (i & 1 ? 1 : -1) * (i & 2 ? (i / FLOCK) * 7 - 3.5 : 4.1)) : q.p.set(f.p.x + sin(a) * r, f.p.y, f.p.z + cos(a) * r);
    q.v.set(0, 0, 0);
  });
}
function scatter(f, from) {
  if (f.st) return;
  f.st = 1;
  f.t = 0;
  for (const q of f.b) q.v.set(q.p.x - from.x + rv() * 3, 0, q.p.z - from.z + rv() * 3).setLength(3.5 + Math.random() * 3).setY(4 + Math.random() * 3.5);
  sfx('whoosh', f.p, 0.8, 1.7);
}
function flyBirds(dt, heroes) {
  let n = 0;
  for (const f of flocks) {
    const far = f.p.distanceTo(S.p);
    if (far > 110 && !f.st) continue;
    if (!f.st && heroes.some((h) => h.p.distanceTo(f.p) < 8 + f.r && h.v.length() > 3)) scatter(f, heroes.find((h) => h.p.distanceTo(f.p) < 8 + f.r).p);
    if (f.st && (f.t += dt) > 9) {
      if (far > 35) settle(f); // 아무도 없을 때 돌아와 앉는다
      continue;
    }
    for (const q of f.b) {
      if (n >= birds.instanceMatrix.count) break;
      let flap = 0.12;
      if (f.st) {
        q.v.y = damp(q.v.y, 1.6, 0.8, dt);
        const s = (q.f % 2 > 1 ? 1 : -1) * 0.5 * dt; // 무리가 크게 휘어 돈다
        q.v.set(q.v.x * cos(s) + q.v.z * sin(s), q.v.y, q.v.z * cos(s) - q.v.x * sin(s));
        const hv = Math.hypot(q.v.x, q.v.z);
        if (hv < 11) q.v.multiplyScalar(1 + dt * 0.9);
        q.p.addScaledVector(q.v, dt);
        q.a = Math.atan2(q.v.x, q.v.z);
        flap = sin(f.t * 26 + q.f * 5) * (f.t > 4 && (f.t + q.f) % 2 > 1.4 ? 0.25 : 1);
      } else if (!f.edge && (q.f += dt) % 5 < 0.6) q.p.addScaledVector(_a.set(sin(q.a), 0, cos(q.a)), dt * 0.35); // 종종걸음
      else if (Math.random() < dt * 0.3) q.a += rv();
      birds.setMatrixAt(n++, _m.compose(q.p, _q.setFromAxisAngle(UP, q.a), _s.set(1, flap || 0.01, 1)));
    }
  }
  birds.count = n;
  birds.visible = n > 0;
  if (n) birds.instanceMatrix.needsUpdate = true;
}
function bells(h) {
  for (const b of BELLS) {
    const d = Math.max(Math.abs(h.p.x - b.x), Math.abs(h.p.z - b.z));
    if (h === S && d < 22 && h.p.y > 14 && h.p.y < 48) told('bell', () => '종탑 꼭대기를 들이받으면 종이 울립니다');
    if (d > 4.95 || h.p.y < 20 || h.p.y > 32.5 || G.clock < (b.next || 0)) continue;
    if (h.v.length() < 2.5 && !h.wall && !h.atk) continue;
    b.next = G.clock + 5;
    b.toll = 3; // 여운으로 두 번 더 울린다
    b.at = G.clock;
  }
}
function toll() {
  for (const b of BELLS) {
    if (!b.toll || G.clock < b.at) continue;
    const p = _c.set(b.x, 26, b.z),
      k = b.toll / 3;
    b.at = G.clock + 1.35;
    b.toll--;
    sfx('clear', p, 2.4 * k, 0.62);
    if (p.distanceTo(S.p) < 90) {
      for (let i = 0; i < 2; i++) ring(p, UP, 14 + i * 7, 1 + i * 0.3, 0xffe2a8, i * 0.12);
      if (k === 1) bend(p, 16, 0.8, 0.7);
      G.shake = Math.max(G.shake, 0.4 * k * clamp(1 - p.distanceTo(S.p) / 40, 0, 1));
    }
    if (k < 1) continue;
    for (const f of flocks) if (f.p.distanceTo(p) < 45) scatter(f, p);
    for (const q of crowd) if (q.st === 'walk' && q.p.distanceTo(p) < 55 && Math.random() < 0.6) react(q, p, 0.1, 0.1, 1); // 고개를 들어 종탑을 본다
  }
}

/* ───── 자판기 ───── */
const vends = [],
  cans = [];
let vendM, canM;
function layVends() {
  for (const L of detailPlans)
    for (const [k, x, y, z, yaw] of L || []) {
      if (k !== 'shutter' || h01(Math.round(x * 3), Math.round(z * 3), 821) > 0.055) continue; // 셔터가 있는 가게 가운데 스무 집에 하나
      const X = x + sin(yaw) * 0.62 + cos(yaw) * 1.2,
        Z = z + cos(yaw) * 0.62 - sin(yaw) * 1.2;
      if (L.some((q) => q[0] === 'stoop' && Math.hypot(q[1] - X, q[3] - Z) < 1.8)) continue;
      vends.push({ x: X, z: Z, y, yaw, cd: 0, jolt: 0 });
      const s = Math.abs(sin(yaw)) > 0.5;
      solid(X, Z, s ? 0.8 : 1, s ? 1 : 0.8, y, 1.9);
    }
}
function vending(dt) {
  for (let i = 0; i < vends.length; i++) {
    const v = vends[i],
      dx = S.p.x - v.x,
      dz = S.p.z - v.z,
      d = Math.hypot(dx, dz);
    if (v.jolt > 0.001) {
      v.jolt = damp(v.jolt, 0, 6, dt);
      setVend(i);
    }
    if (d > 6 || S.p.y > 4) continue;
    if (d < 3.4) told('vend', () => `자판기를 ${S.fight ? '왼쪽 버튼으로 치거나' : ''} 빠르게 들이받으면 음료가 나옵니다`.replace('  ', ' '));
    if (G.clock < v.cd || d > 1.9) continue;
    const a = S.atk,
      hit = (a && a.t > a.dur * 0.35 && dx * sin(S.yaw) + dz * cos(S.yaw) < 0) || (S.bump && S.bump.p.distanceTo(S.p) < 1) || (v.sp > 6.5 && S.v.length() < v.sp * 0.6);
    v.sp = S.v.length();
    if (!hit) continue;
    v.cd = G.clock + 30;
    v.jolt = 1;
    sfx('clank', null, 0.8, 0.8);
    sfx('thud', null, 0.6);
    for (let k = 0; k < 3; k++) cans.push({ p: V(v.x + sin(v.yaw) * 0.55, v.y + 0.5, v.z + cos(v.yaw) * 0.55), v: V(sin(v.yaw) * 2.4 + rv(), 2.6 + k * 0.7, cos(v.yaw) * 2.4 + rv()), t: -k * 0.22, r: rv() * 3 });
  }
  let n = 0;
  for (let i = cans.length - 1; i >= 0; i--) {
    const c = cans[i];
    if ((c.t += dt) < 0) continue;
    const near = c.t > 0.7 && c.p.distanceTo(S.p) < 5;
    if (near) c.v.lerp(_a.copy(S.p).sub(c.p).setLength(11), 1 - Math.exp(-9 * dt)); // 손으로 빨려 온다
    else c.v.y -= 14 * dt;
    c.p.addScaledVector(c.v, dt);
    if (!near && c.p.y < 0.2) (c.p.y = 0.2), (c.v.y *= -0.35), (c.v.x *= 0.7), (c.v.z *= 0.7);
    if (near && c.p.distanceTo(S.p) < 0.9 && !(S.down > 0)) {
      S.hp = Math.min(S.hpMax, S.hp + S.hpMax * 0.07);
      S.energy = Math.min(100, S.energy + 12);
      sfx('orb', null, 0.8, 1.2);
      burst(c.p, 6, { c: 0x9fe8ff, sp: 2, size: 0.12, life: 0.4, add: 1 });
      cans.splice(i, 1);
      continue;
    }
    if (c.t > 12) cans.splice(i, 1);
    else if (n < 16) canM.setMatrixAt(n++, _m.compose(c.p, _q.setFromAxisAngle(_b.set(1, 0.4, 0).normalize(), c.r + c.t * (near ? 9 : 5)), _s.set(1, 1, 1)));
  }
  canM.count = n;
  canM.visible = n > 0;
  if (n) canM.instanceMatrix.needsUpdate = true;
}
const setVend = (i) => {
  const v = vends[i],
    j = sin(v.jolt * 22) * v.jolt * 0.09;
  vendM.set(i, _m.makeRotationY(v.yaw).multiply(_w.makeRotationZ(j)).setPosition(v.x, v.y, v.z));
};

/* ───── 전선 미끄러지기 ─────
   S.rail = { w 전선, s 지나온 거리, d 방향, v 빠르기 }. 땅에 선 것으로 치고 미끄러지는 자세(S.slide)를 그대로 쓰므로 다른 참가자의 화면에도 보인다 */
export const wires = [],
  plans = () => detailPlans, // 점검용
  jets = () => jetList();
export { vends };
function layWires() {
  // 옥상 모서리에서 길 건너 낮은 옥상으로. 사이가 막히지 않은 것만 맨다
  for (let i = -N; i < N; i++)
    for (let j = -N; j < N; j++) {
      if (h01(i, j, 831) > 0.4) continue;
      const roofs = (a, b) => near(a * PITCH, b * PITCH, a * PITCH, b * PITCH).filter((q) => q.hook && q.y0 === 0 && q.y1 > 11 && q.y1 < 70 && q.x1 - q.x0 > 7 && q.z1 - q.z0 > 7),
        A = roofs(i, j)[0],
        di = h01(i, j, 832) < 0.5 ? 1 : 0,
        n = 1 + ((h01(i, j, 833) * 2) | 0);
      if (!A) continue;
      for (const B of roofs(i + di * n, j + (1 - di) * n)) {
        const [H, L] = A.y1 > B.y1 ? [A, B] : [B, A],
          end = (q, o, y) => V(clamp((o.x0 + o.x1) / 2, q.x0 + 0.7, q.x1 - 0.7), q.y1 + y, clamp((o.z0 + o.z1) / 2, q.z0 + 0.7, q.z1 - 0.7)),
          a = end(H, L, 1.5),
          b = end(L, H, 1.3),
          l = a.distanceTo(b),
          d = b.clone().sub(a).divideScalar(l);
        if (di) (a.x = L.x0 > H.x0 ? H.x1 - 0.6 : H.x0 + 0.6), (b.x = L.x0 > H.x0 ? L.x0 + 0.6 : L.x1 - 0.6);
        else (a.z = L.z0 > H.z0 ? H.z1 - 0.6 : H.z0 + 0.6), (b.z = L.z0 > H.z0 ? L.z0 + 0.6 : L.z1 - 0.6);
        const len = a.distanceTo(b);
        d.copy(b).sub(a).divideScalar(len);
        if (a.y - b.y < 2.5 || d.y < -0.6 || len < 16 || len > 110) continue;
        // 몸이 지나갈 만큼 위아래로도 비어 있어야 한다
        if ([0, 1.9].some((y) => cast(_a.copy(a).addScaledVector(d, 0.9).setY(a.y + d.y * 0.9 + y), d, len - 1.8) < len - 1.9)) continue;
        wires.push({ a, b, d, len });
        break;
      }
    }
}
const wireAt = (w, s, o) => o.copy(w.a).addScaledVector(w.d, s);
function catchWire(h, y0) {
  if (S.rail || S.ride || S.roof || S.ground || S.rope.on || S.slam || S.v.y > 5 || S.mode !== 'play' || G.clock < (S.railT || 0) || S.down > 0 || S.sink > 0) return;
  for (const w of wires) {
    if (Math.min(w.a.x, w.b.x) - 3 > S.p.x || Math.max(w.a.x, w.b.x) + 3 < S.p.x || Math.min(w.a.z, w.b.z) - 3 > S.p.z || Math.max(w.a.z, w.b.z) + 3 < S.p.z) continue;
    const l2 = w.d.x * w.d.x + w.d.z * w.d.z,
      s = ((S.p.x - w.a.x) * w.d.x + (S.p.z - w.a.z) * w.d.z) / l2;
    if (s < 0.5 || s > w.len - 1) continue;
    wireAt(w, s, _a);
    const y = S.p.y - HH;
    if (_a.distanceTo(S.p) < 14) told('wire', () => '전선 위에 내려서면 미끄러져 갑니다');
    if (Math.hypot(_a.x - S.p.x, _a.z - S.p.z) > 0.9 || y > _a.y + 0.25 || y0 < _a.y - 0.9) continue; // 위에서 가로지르거나 발치에 스칠 때만
    const along = S.v.dot(w.d);
    S.rail = { w, s, d: along < -6 ? -1 : 1, v: Math.max(9, Math.abs(along)), off: S.p.clone().sub(_a).setY(S.p.y - HH - _a.y) };
    Object.assign(S, { ground: true, trick: null, queue: null, wall: null, jcOn: false, jc: 0 });
    sfx('scrape', null, 0.6, 1.5);
    return;
  }
}
// moves.js step 이 넘겨준다(120Hz). 거짓이면 놓았다
export function railStep(dt) {
  const r = S.rail,
    { w } = r,
    bye = (up) => {
      S.rail = null;
      S.railT = G.clock + 0.4;
      S.v.copy(w.d).multiplyScalar(r.d * r.v);
      S.v.y += up;
      S.ground = S.slide = false;
      S.air = 0.05;
    };
  if (S.mode !== 'play' || S.down > 0 || S.sink > 0 || S.gasp > 0 || S.bound || S.tug || S.dash > 0) return (S.rail = null), false;
  if (S.rope.on || !S.ground) {
    // 줄을 걸었거나 뛰었다. 뛴 힘은 남기고 전선의 속도를 더한다
    const y = S.v.y;
    bye(0);
    S.v.y = Math.max(S.v.y, y);
    return false;
  }
  r.v = clamp(r.v + (-w.d.y * r.d * 20 + (keys.ShiftLeft || keys.ShiftRight ? 9 : 2) - r.v * 0.05) * dt, 7, 38);
  r.s += r.d * r.v * dt;
  if (r.s > w.len - 0.6 || r.s < 0.6) return bye(6.5), false; // 끝에서 튀어 오른다
  r.off.multiplyScalar(Math.exp(-14 * dt));
  wireAt(w, r.s, S.p).add(r.off).y += HH;
  S.v.copy(w.d).multiplyScalar(r.d * r.v);
  S.yaw += wrap(Math.atan2(S.v.x, S.v.z) - S.yaw) * (1 - Math.exp(-10 * dt));
  Object.assign(S, { ground: true, slide: true, fly: false, glide: false, boost: false, air: 0, land: 0.3, landPow: 0.7, combo: 0 });
  S.energy = Math.min(100, S.energy + 9 * dt);
  if (Math.random() < 0.25) spark(_a.copy(S.p).setY(S.p.y - HH), 1, 3, _b.copy(S.v).multiplyScalar(-0.2));
  if ((r.t = (r.t || 0) - dt) < 0) (r.t = 0.4), sfx('scrape', null, 0.3, 1.2 + r.v * 0.02);
  return true;
}

/* ───── 시작과 갱신 ───── */
export function initToys() {
  layVends();
  layWires();
  layFlocks();
  const mat = surf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }), 'shop'),
    M = { '#7a1c1c': [0.35], '#15161a': [0.6], '#e9e2cf': [0.4], '#8a8d92': [0.3, 1], '#2f5f7a': [0.35], '#b8872e': [0.35] },
    add = (g, n, m = mat) => {
      const q = new THREE.InstancedMesh(g, m, Math.max(1, n));
      q.frustumCulled = false;
      scene.add(q);
      return q;
    },
    shelf = [0, 1, 2].flatMap((r) => [-0.3, -0.15, 0, 0.15].map((x, i) => cyl(['#7a1c1c', '#2f5f7a', '#b8872e', '#e9e2cf'][(r + i) % 4], 0.045, 0.045, 0.2, x, 1.02 + r * 0.27, 0.32, 8)));
  vendM = add(finish(join(cbox('#7a1c1c', 0.98, 1.88, 0.7, 0.03, 0, 0.95, 0), cbox('#15161a', 0.74, 0.86, 0.04, 0.01, -0.07, 1.3, 0.345), shelf, cbox('#e9e2cf', 0.16, 0.5, 0.03, 0.01, 0.39, 1.25, 0.355), cbox('#15161a', 0.6, 0.18, 0.05, 0.01, -0.06, 0.42, 0.345), cbox('#8a8d92', 0.8, 0.03, 0.06, 0.008, -0.05, 0.84, 0.35)), M, { floor: false, cell: 0.05 }), vends.length);
  vendM.castShadow = true;
  vendM = new Slots(vendM, true, 70);
  vends.forEach((_, i) => setVend(i));
  canM = add(finish(join(cyl('#8a8d92', 0.035, 0.035, 0.135, 0, 0, 0, 10), cyl('#7a1c1c', 0.037, 0.037, 0.1, 0, 0, 0, 10)), M, { ao: 0, floor: false }), 16);
  canM.visible = false;
  // 비둘기: 몸통과 꺾인 두 날개. 세로로 늘였다 뒤집으면 날갯짓이 된다
  const P = [0, 0, 0.17, 0.05, 0.02, 0, 0, 0.05, -0.02, 0, 0, 0.17, 0, 0.05, -0.02, -0.05, 0.02, 0, 0.05, 0.02, 0, 0, 0, -0.2, 0, 0.05, -0.02, -0.05, 0.02, 0, 0, 0.05, -0.02, 0, 0, -0.2],
    wing = (s) => [0.04 * s, 0.02, 0.08, 0.2 * s, 0.12, 0.03, 0.04 * s, 0.02, -0.07, 0.2 * s, 0.12, 0.03, 0.33 * s, 0.17, -0.06, 0.04 * s, 0.02, -0.07],
    g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...P, ...wing(1), ...wing(-1)], 3));
  g.computeVertexNormals();
  birds = add(g, FLOCK * 5, new THREE.MeshStandardMaterial({ color: 0x5d6069, roughness: 0.9, side: THREE.DoubleSide }));
  // 전선과 양 끝 기둥
  const cable = new Slots(add(new THREE.CylinderGeometry(0.035, 0.035, 1, 5).rotateX(PI / 2), wires.length, new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.5, metalness: 0.6 })), true, 220),
    post = new Slots(add(finish(join(cyl('#15161a', 0.07, 0.05, 1.7, 0, -0.75, 0, 8), cbox('#8a8d92', 0.3, 0.1, 0.12, 0.02, 0, 0.02, 0)), M, { floor: false }), wires.length * 2), true, 120);
  wires.forEach((w, i) => {
    cable.set(i, _m.compose(wireAt(w, w.len / 2, _a), _q.setFromUnitVectors(FWD, w.d), _s.set(1, 1, w.len)));
    [w.a, w.b].forEach((p, k) => post.set(i * 2 + k, _m.compose(p, _q.setFromAxisAngle(UP, Math.atan2(w.d.x, w.d.z)), _s.set(1, 1, 1))));
  });
}
export function updateToys(dt, heroes) {
  for (const h of heroes) {
    const y = h.p.y - HH,
      y0 = feet.get(h) ?? y;
    if (!h.ride && !h.roof && !h.rope?.on) awnings(h, y0);
    bells(h);
    if (h === S) catchWire(h, y0);
    feet.set(h, y);
  }
  if (feet.size > heroes.length) for (const h of feet.keys()) if (!heroes.includes(h)) feet.delete(h);
  if (S.p.y < 7 && S.p.y > 3 && !S.ground && !S.wall && planAt(S.p).some((q) => q[0] === 'awning' && Math.hypot(q[1] - S.p.x, q[3] - S.p.z) < 5)) told('awn', () => '차양 위로 떨어지면 튀어 오릅니다');
  undent(dt);
  geysers(dt);
  toll();
  vending(dt);
  flyBirds(dt, heroes);
}
