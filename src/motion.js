import * as THREE from 'three';
import { FA, FOOT, FWD, G, HH, PI, Q, R, S, UA, UP, V, cam, clamp, cos, damp, lerp, sin } from './core.js';
import { floorBelow } from './rays.js';
import { drawHold, tie } from './bind.js';
import { M4, near } from './city.js';
import { RMAX, ROPES, RSEG, SC, SR, SW, both } from './rig.js';
const RAG = [0.2, 0.9, 0, 0.7, 0.15, 1, 0.3, 0.8]; // 해진 끝
import { dust, emit, fire, flash, ring, rv, smokeUp, spark, streaks } from './fx.js';
import { sfx } from './audio.js';
import { camera, scene } from './view.js';

import { SOLE, footLock, footOn, movePose, stateIK, statePose, rootShift, spring, wallFoot, wallTilt } from './poseMove.js';
import { rideSeat, rideT } from './ride.js';
import { fightIK, fightPose } from './poseFight.js';
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _e = new THREE.Vector3(),
  _f = new THREE.Vector3(),
  _g = new THREE.Vector3();

// lean 숙임, amp 보폭, knee 무릎, arm 팔 흔들기, el 팔꿈치, abd 팔 벌림, back 팔을 뒤로, hz 다리 벌림, asym 왼팔만 뒤로
export const RUN = [
  {
    lean: 0.46,
    amp: 0.98,
    knee: 1.6,
    arm: 0.84,
    el: 1.25,
    abd: 0.2,
    back: 0.16,
    stride: 4.6,
    sway: 0.03,
    hz: 0.01,
    bounce: 0.05,
    twist: 0.3,
    asym: 0.28,
    toe: 0,
  },
  {
    lean: 0.44,
    amp: 0.86,
    knee: 1.35,
    arm: 0.86,
    el: 1.5,
    abd: 0.34,
    back: 0.06,
    stride: 4.5,
    sway: 0.07,
    hz: 0.07,
    bounce: 0.14,
    twist: 0.36,
    asym: 0,
    toe: 0,
  },
  {
    lean: 0.12,
    amp: 0.8,
    knee: 1.05,
    arm: 0.5,
    el: 0.85,
    abd: 0.7,
    back: 0.24,
    stride: 5.4,
    sway: 0.03,
    hz: -0.02,
    bounce: 0.2,
    twist: 0.1,
    asym: 0,
    toe: 0.4,
  },
  {
    lean: 0.56,
    amp: 1.16,
    knee: 2.2,
    arm: 1.3,
    el: 1.75,
    abd: 0.06,
    back: 0,
    stride: 5.6,
    sway: 0.01,
    hz: 0,
    bounce: 0.09,
    twist: 0.34,
    asym: 0,
    toe: 0.15,
  },
  {
    lean: 0.66,
    amp: 0.92,
    knee: 1.45,
    arm: 0.5,
    el: 0.8,
    abd: 0.3,
    back: 0.36,
    stride: 4.8,
    sway: 0.08,
    hz: -0.06,
    bounce: 0.04,
    twist: 0.07,
    asym: 0,
    toe: 0.25,
  },
];
// 대기: 왼어깨 x,y,z 왼팔꿈치 / 오른쪽 / 다리벌림 무릎 허리 가슴 고개
export const IDLE = [
  [0.12, 0, 0.2, -0.35, -0.1, 0, 0.16, -0.5, 0.09, 0.16, 0.16, 0.1, 0.05],
  [-0.12, 0.12, 0.26, -0.5, 0.3, -0.95, 0.72, -1.4, 0.17, 0.12, 0.04, -0.04, -0.03],
  [0.6, -0.5, 0.18, -1.15, 0.02, 0, 0.16, -0.14, 0.02, 0.05, -0.03, -0.07, -0.05],
  [-0.4, -0.2, 0.24, -1.45, -0.1, -0.1, 0.24, -1.15, 0.1, 0.3, 0.16, 0.08, -0.1],
  [0.3, -1.15, 0.8, -1.5, 0.05, 0, 0.14, -0.2, 0.02, 0.05, -0.04, -0.08, -0.04],
];
// 공중과 스윙 자세: 엉덩이L,R 다리벌림 무릎L,R / 어깨Lx,z 팔꿈치L / 어깨Rx,z 팔꿈치R / 허리 가슴 고개 발목
export const AIR = [
  {
    pitch: 1.2,
    rise: [-1.5, -0.1, 0.08, 1.7, 0.5, 0.7, 0.45, -0.5, 0.5, 0.6, -0.6, 0.12, 0.1, -0.1, 0.5],
    fall: [-0.95, -0.35, 0.22, 1.55, 1.2, -0.15, 1.15, -0.7, -0.3, 1.05, -0.9, 0.25, 0.18, -0.35, 0.3],
    dive: [0.1, 0.25, 0.05, 0.25, 0.5, 0.95, 0.3, -0.15, 0.95, 0.3, -0.15, -0.05, -0.1, -0.5, 0.7],
  },
  {
    pitch: 0.75,
    rise: [-1.75, 0.3, 0.12, 1.95, 0.6, 0.6, 0.5, -1.15, -1.6, 0.35, -1.2, 0.18, 0.12, -0.15, 0.6],
    fall: [-0.7, -0.25, 0.24, 0.95, 0.75, -1.0, 1.05, -0.8, -0.35, 1.1, -0.95, 0.2, 0.16, 0.1, 0.25],
    dive: [-0.55, 0.2, 0.12, 1.2, 0.5, 0.7, 0.5, -0.8, -0.35, 0.6, -1.45, 0.16, 0.08, -0.3, 0.5],
  },
  {
    pitch: 1.12,
    rise: [0.1, -0.75, 0.03, 0.15, 1.35, -0.3, 1.7, -0.15, -0.3, 1.7, -0.15, -0.12, -0.15, -0.1, 0.8],
    fall: [0.2, -0.15, 0.08, 0.3, 0.95, -0.2, 2.05, -0.25, -0.2, 2.05, -0.25, -0.1, -0.12, 0.15, 0.8],
    dive: [0.1, 0.1, 0.02, 0.1, 0.12, 0, 1.0, -0.1, 0, 1.0, -0.1, -0.1, -0.1, -0.5, 0.9],
  },
  {
    pitch: 1.42,
    rise: [-1.2, 0.5, 0.06, 1.3, 1.2, 0.7, 0.3, -1.6, -0.8, 0.3, -1.6, 0.25, 0.15, -0.2, 0.4],
    fall: [-1.5, -1.0, 0.25, 1.9, 1.5, -0.7, 0.9, -0.5, 0.5, 1.1, -0.4, 0.35, 0.2, -0.3, 0],
    dive: [0.15, 0.15, 0.02, 0.1, 0.1, 0.35, 0.08, -0.08, 0.35, 0.08, -0.08, -0.02, 0, -0.55, 0.9],
  },
  {
    pitch: 1.3,
    rise: [0.35, -1.1, 0.05, 0.3, 1.7, -2.7, 0.35, -0.2, 0.5, 0.9, -0.2, -0.2, -0.25, 0.1, 0.9],
    fall: [0.05, -1.2, 0.06, 0.12, 1.9, -1.1, 0.9, -0.4, 0.45, 1.5, -0.25, -0.1, -0.15, 0, 0.9],
    dive: [0.2, -0.2, 0.02, 0.1, 0.9, -2.9, 0.12, -0.1, 0.6, 0.2, -0.1, -0.1, -0.1, -0.4, 0.9],
  },
];
// 땅을 차고 뛰는 순간의 팔: 왼어깨 x z 팔꿈치, 오른쪽
const LEAP = [
  [-0.7, 0.4, -1.0, -2.4, 0.2, -0.45],
  [-1.7, 0.3, -1.4, -2.0, 0.35, -1.2],
  [-2.3, 0.7, -0.15, -2.3, 0.7, -0.15],
  [-2.0, 0.1, -1.3, 1.1, 0.2, -1.1],
  [-2.8, 0.2, -0.15, 0.6, 0.7, -0.2],
];
// 스윙: L 자리는 줄 잡은 쪽, R 자리는 빈손 쪽. two: 두 손으로 잡는 때(하강 정도 기준)
export const SWING = [
  {
    k: 5.5,
    two: 0.3,
    down: [0.55, 0.2, 0.02, 1.15, 0.7, 0, 0, 0, 0.85, 0.5, -0.5, -0.1, -0.1, 0, 0.6],
    up: [-0.6, -1.6, 0.08, 0.5, 1.7, 0, 0, 0, -1.3, 0.4, -0.8, 0.25, 0.2, -0.15, 0.3],
  },
  {
    k: 4.6,
    two: 0.55,
    down: [0.3, -0.85, 0.1, 0.75, 1.5, 0, 0, 0, 0.55, 0.6, -0.75, -0.02, -0.04, 0.05, 0.4],
    up: [-1.55, -0.6, 0.14, 0.55, 1.1, 0, 0, 0, -0.75, 0.65, -0.85, 0.26, 0.16, -0.15, 0],
  },
  {
    k: 3.6,
    two: 9,
    down: [0.35, 0.42, 0, 0.12, 0.18, 0, 0, 0, 0.3, 1.5, -0.12, -0.25, -0.25, 0.1, 0.95],
    up: [-0.35, 0.3, 0.02, 0.1, 0.35, 0, 0, 0, -0.4, 1.85, -0.15, -0.1, -0.15, -0.1, 0.95],
  },
  {
    k: 10,
    two: 9,
    down: [-0.9, 0.7, 0.05, 1.6, 1.75, 0, 0, 0, 0.9, 0.4, -1.2, 0.1, 0, -0.1, 0.4],
    up: [-1.7, -0.9, 0.36, 0.3, 0.6, 0, 0, 0, 0.5, 1.2, -0.3, 0.35, 0.2, -0.2, -0.1],
  },
  {
    k: 6,
    two: 0.45,
    down: [0.3, -1.4, 0.02, 0.1, 1.95, 0, 0, 0, 0.4, 1.1, -0.2, -0.2, -0.15, 0.1, 0.95],
    up: [-0.95, 0.6, 0.05, 0.22, 0.4, 0, 0, 0, 0.3, 1.6, -0.15, -0.05, -0.1, 0, 0.95],
  },
];
// 착지: 엉덩이L xyz 무릎L 엉덩이R xyz 무릎R / 어깨Lx,z 팔꿈치L 어깨Rx,z 팔꿈치R / 허리 가슴 깊이
export const LAND = [
  [-1.95, 0.3, 0.25, 2.15, -1.2, -0.2, -0.3, 2.2, 0.9, 0.6, -0.3, -0.6, 0.3, -0.3, 0.42, 0.28, 1],
  [-1.75, 0.35, 0.34, 1.95, -0.95, -0.3, -0.4, 2.1, 0.55, 0.8, -0.55, -0.7, 0.2, -0.25, 0.55, 0.3, 1],
  [-1, 0.1, 0.05, 1.5, -0.3, -0.1, -0.08, 1.35, -0.1, 1.3, -0.3, -0.1, 1.3, -0.3, 0.12, 0.05, 0.75],
  [-1.7, 0.7, 0.35, 1.6, -0.9, -0.5, -0.75, 0.55, 0.8, 0.9, -0.3, -0.7, 0.5, -0.9, 0.45, 0.2, 1],
  [-1.7, 0.1, 0.1, 1.85, -0.2, -0.1, -0.12, 1.95, -1.2, 0.3, -0.5, 0.7, 1, -0.15, 0.1, 0, 0.95],
];
export const blend = (A, B, t) => A.map((x, i) => lerp(x, B[i], t));
export let T = {};
// 마디마다 [무리, 따라가는 빠르기, 힘껏 움직일 때(k > 30)의 빠르기, 감쇠비]. 골반에서 손끝으로 갈수록 늦고, 팔과 머리는 멈출 때 살짝 넘쳤다 돌아온다
const LAG = {
  pe: ['body', 2.1, 2.1, 1],
  sp: ['body', 1.75, 1.75, 0.8],
  ch: ['body', 1.55, 1.55, 0.8],
  ne: ['body', 1.35, 1.35, 0.68],
  he: ['body', 1.25, 1.25, 0.68],
  cl: ['arm', 1.45, 1.8, 0.8],
  sh: ['arm', 1.3, 1.8, 0.66],
  el: ['arm', 1.1, 1.45, 0.64],
  wr: ['arm', 0.9, 1.1, 0.58],
  hi: ['leg', 2, 2, 1],
  kn: ['leg', 2, 2, 1],
  an: ['leg', 1.8, 1.8, 1],
  to: ['leg', 1.7, 1.7, 1],
};
// 관절의 끝: lim 을 넘지 않게 마지막 b 안에서 서서히 멎는다. 딱 멈추면 경첩처럼 보인다
const soft = (x, lim, b) => (x > lim - b ? lim - b * Math.exp((lim - b - x) / b) : x);
export const set = (n, x = 0, y = 0, z = 0) => (T[n] = [x, y, z]);
export const pair = (n, s, x, y, z) => set(n + s, x, (s === 'L' ? 1 : -1) * y, (s === 'L' ? 1 : -1) * z); // y,z는 바깥쪽이 양수
/* 모든 자세가 지나가는 마지막 고리. 목표 T 를 용수철로 따라가되 윗마디가 도는 빠르기만큼 아랫마디를 반대로 끈다: 팔은 몸통에, 팔뚝은 위팔에, 손은 팔뚝에 끌려온다.
   멈추면 끌림도 0 이라 자세의 끝 모양은 그대로다. 손이 닿아 있어야 하는 동안(때리기, 짚기, 탈것, 잡기, 1인칭)에는 끌지 않는다 */
function limbs(R, dt, K) {
  R.armV ??= {};
  const { S, J, cur } = R,
    Q3 = (R.jv ??= Object.keys(J).map((n) => ({ n, c: cur[n], v: [0, 0, 0], r: J[n].rotation, l: LAG[n.slice(0, 2)], t: n.slice(0, 2), e: n.at(-1) === 'L' ? 1 : -1 }))),
    u = S.atk ? S.atk.t / (S.atk.dur || 0.4) : S.cast ? S.cast.t / (S.cast.dur || 0.6) : 1,
    exact = (u > 0.2 && u < 0.55) || S.trick?.over || S.ride || R.seat || S.hold || S.tug || S.bound || S.gun > 0 || (cam.fp && R === G.me),
    free = (R.dragW = damp(R.dragW ?? 1, exact ? 0 : 1, exact ? 40 : 8, dt)),
    drag = free * lerp(0.045, 0.022, R.runW),
    jolt = free * clamp(R.acc * 0.007, -0.4, 0.3), // 급히 서면 팔이 앞으로 나가고, 튀어 나가면 뒤에 남는다
    V3 = { b: [0, S.yawRate || 0, 0], L: (R.armV.L = [0, 0, 0]), R: (R.armV.R = [0, 0, 0]) }; // 몸통과 두 팔이 지금 도는 빠르기
  for (const q of Q3) {
    const t = T[q.n],
      { c, v, t: kind, e } = q,
      [grp, slow, hard, z] = q.l,
      k = K[grp],
      w = k * (k > 30 ? hard : slow);
    let x = t[0],
      y = t[1],
      zz = t[2];
    if (grp === 'arm') {
      const B = V3.b,
        A = V3[e > 0 ? 'L' : 'R'];
      if (kind === 'cl') {
        // 팔을 들면 어깨뼈와 쇄골이 함께 오르고, 앞으로 뻗으면 어깨가 따라 나간다
        const a = T['sh' + q.n[2]],
          up = free * clamp((Math.max(-a[0], e * a[2]) - 0.5) * 0.24, 0, 0.42);
        y -= e * free * clamp((-a[0] - 0.7) * 0.14, 0, 0.2);
        A[1] = Math.max(0, up - e * zz); // 어깨뼈가 더 올린 만큼 팔에서 덜어 내(아래 sh) 손이 가는 곳은 그대로 둔다
        zz += e * A[1];
      } else if (kind === 'sh') {
        // 몸이 왼쪽으로 돌면 왼손은 앞에, 오른손은 뒤에 남고, 빨리 돌수록 팔이 밖으로 뜬다
        x += jolt - clamp(drag * (B[0] + e * B[1]), -0.45, 0.45);
        zz += clamp(e * Math.min(0.3, B[1] * B[1] * drag * 0.08) - drag * B[2], -0.3, 0.3) - e * A[1] * cos(x);
        x = lerp(x, soft(x, 0.95, 0.45), free); // 팔은 뒤로 이만큼밖에 안 간다
      } else if (kind === 'el') x = Math.min(x + jolt * 0.5 - clamp(drag * 0.7 * A[0], -0.35, 0.35), -0.14 * free); // 힘을 뺀 팔꿈치는 다 펴지지 않는다
      else if (kind === 'wr') {
        const h = drag * 0.9 * (1 - 0.6 * R.grip[q.n[2]]); // 주먹을 쥐면 손목도 버틴다
        x -= clamp(h * A[0], -0.5, 0.5);
        zz -= clamp(h * A[2], -0.35, 0.35);
      }
    }
    // 용수철 한 걸음. 세 축이 같은 계수를 쓴다(poseMove.js 의 spring 과 같은 식)
    const d = z < 1 && k <= 30,
      f = d ? w * Math.sqrt(1 - z * z) : 1,
      E = Math.exp(-(d ? z : 1) * w * dt),
      sn = d ? sin(f * dt) / f : dt,
      cs = d ? cos(f * dt) : 1,
      g = (d ? z : 1) * w * sn;
    for (let i = 0; i < 3; i++) {
      const to = i ? (i > 1 ? zz : y) : x,
        o = c[i] - to,
        vi = v[i];
      c[i] = to + E * (o * (cs + g) + vi * sn);
      v[i] = E * (vi * (cs - g) - o * w * w * sn);
    }
    if (kind === 'el') c[0] = clamp(c[0], -2.5, -0.03);
    else if (kind === 'kn') c[0] = clamp(c[0], 0.03, 2.5); // 관절 가동 범위
    if (grp === 'body' && kind !== 'ne' && kind !== 'he') for (let i = 0; i < 3; i++) V3.b[i] += v[i];
    else if (kind === 'sh' || kind === 'el') {
      const A = V3[e > 0 ? 'L' : 'R'];
      A[0] += v[0];
      A[2] += v[2];
    }
    q.r.set(c[0], c[1], c[2]);
  }
}
// y,z는 바깥쪽이 양수
export function pose(R, dt) {
  const { S, J, cur, root, fingers } = R;
  R.clock += dt;
  R.airT = S.ground || S.rope.on || S.wall ? 0 : (R.airT || 0) + dt;
  if (S.ground) R.leapt = true;
  else if (S.rope.on || S.wall) R.leapt = false; // 땅에서 뛰어올랐는가
  const v = S.v,
    r = S.rope,
    hs = Math.hypot(v.x, v.z),
    br = sin(R.clock * 1.9);
  for (const n in J) set(n);
  let kLeg = 12,
    kArm = 13,
    kBody = 11,
    pitch = 0,
    roll = 0;
  R.grip.L = R.grip.R = 0.55;
  if (r.on) {
    // 스윙
    const H = r.hand,
      F = H === 'L' ? 'R' : 'L',
      sg = H === 'L' ? 1 : -1,
      M = SWING[R.ci];
    kLeg = M.k;
    kArm = 8;
    kBody = lerp(4, M.k, 0.5) + 2;
    _a.copy(r.a).sub(S.p).normalize();
    const ahead = clamp(_a.x * sin(S.yaw) + _a.z * cos(S.yaw), -1, 1) * 1.3; // +앞(하강) −뒤(상승)
    R.ahead = ahead;
    const up = clamp(0.5 - ahead * 0.7, 0, 1);
    const q = blend(M.down, M.up, up);
    set('pelvis', lerp(0.12, -0.25, up), -sg * (0.15 + (R.ci === 4 ? up * 0.55 : 0)), 0);
    set('spine', q[11], sg * 0.12, 0);
    set('chest', q[12], sg * 0.22, -sg * 0.1);
    set('neck', q[13] * 0.5, -sg * 0.15, 0);
    set('head', q[13], -sg * 0.2, 0);
    pair('cl', H, 0, 0, 0.38);
    pair('sh', H, -2.7, 0, 0.2);
    set('el' + H, -0.25);
    pair('sh', F, q[8], 0, q[9] + sin(R.clock * 2.3) * 0.05);
    set('el' + F, q[10]);
    pair('wr', F, 0.1, 0, 0.15);
    pair('hip', H, q[0], 0, q[2]);
    set('kn' + H, q[3]);
    pair('hip', F, q[1], 0, q[2]);
    set('kn' + F, q[4]);
    if (R.ci === 3 && !S.boost) {
      const c = sin(R.clock * 11) * 0.5 * (1 - Math.abs(2 * up - 1));
      T['hip' + H][0] += c;
      T['hip' + F][0] -= c;
    } // 카젠은 허공을 달린다
    if (R.ci === 2) {
      const c = sin(R.clock * 2.2) * 0.12;
      T['hip' + H][0] += c;
      T['hip' + F][0] += c * 0.6;
    } // 제피라는 바람에 흔들린다
    set('anL', q[14]);
    set('anR', q[14]);
    set('toL', 0.15);
    set('toR', 0.15);
    R.grip[H] = 1;
    R.grip[F] = R.ik[F] > 0.4 ? 1 : 0.3;
    if (S.rope2.on) {
      pair('cl', F, 0, 0, 0.38);
      pair('sh', F, -2.7, 0, 0.2);
      set('el' + F, -0.25);
    }
  } else if (S.ground) {
    const M = RUN[R.ci],
      I = IDLE[R.ci],
      s = clamp(hs / R.ch.run, 0, 1);
    R.runW = damp(R.runW, clamp(hs / 2.2, 0, 1), 10, dt);
    R.cyc = lerp(1.45, M.stride * R.ch.scale, s ** 1.6); // 한 주기에 나아가는 거리. 걸을 때는 두 발이 함께 땅에 닿는 동안이 있도록 짧게
    S.phase += ((hs * dt) / R.cyc) * 2 * PI;
    // 윗몸은 발보다 늦게 멈춘다. 멈추거나 돌아설 때 빠르기가 0 을 지나도 숙임과 팔짓이 남아 있어 똑바로 선 자세를 거쳐 가지 않는다
    const hold = Math.exp(-5 * dt),
      u = (R.upS = Math.max(s, (R.upS || 0) * hold)),
      wu = (R.upW = Math.max(R.runW, (R.upW || 0) * hold));
    const w = R.runW,
      ph = S.phase,
      L = (a, b) => lerp(a, b, w),
      U = (a, b) => lerp(a, b, wu),
      amp = lerp(0.42, M.amp, s),
      ln = M.lean * (0.3 + 0.7 * u),
      tw = M.twist * lerp(0.6, 1, u), // 걸을 때는 가슴을 덜 비튼다
      sw = 1 - 0.65 * u, // 걸을 때는 골반이 들린 다리 쪽으로 처지고(디딘 쪽이 올라간다) 어깨가 반대로 기운다. 빠를수록 곧게 나아간다
      bob = cos(ph * 2 + 0.6) * w, // 디딜 때마다 윗몸이 살짝 숙었다 펴진다
      hop = R.ci === 3 ? Math.abs(sin(R.clock * 5)) * 0.12 * (1 - w) : 0;
    set('pelvis', U(0, ln * 0.34 + 0.03 * u), -sin(ph) * 0.16 * w, -cos(ph) * (M.sway + 0.07 * sw) * w + (R.ci === 4 ? 0.07 * (1 - w) : 0));
    set('spine', U(I[10] + br * 0.026, ln * 0.34) + bob * 0.02, sin(ph) * 0.1 * w, cos(ph) * (M.sway + 0.05 * sw) * w - (R.ci === 4 ? 0.09 * (1 - w) : 0));
    set('chest', U(I[11] + br * 0.05, ln * 0.3) + bob * 0.025, sin(ph) * tw * w, cos(ph - 0.4) * 0.055 * sw * w);
    set('neck', U(0.05 - br * 0.03, -ln * 0.36), -sin(ph) * tw * 0.4 * w, 0);
    set('head', U(I[12] + sin(R.clock * 0.5) * 0.03, -ln * 0.52) - bob * 0.03, L(sin(R.clock * 0.43) * 0.16 + sin(R.clock * 0.171) * 0.12, -sin(ph) * tw * 0.4), -cos(ph - 0.6) * 0.03 * sw * w);
    for (const X of ['L', 'R']) {
      const q = X === 'L' ? ph : ph + PI,
        sn = sin(q),
        out = X === 'L' ? 1 : -1,
        o = X === 'L' ? 0 : 4,
        as = X === 'L' ? M.asym : 0;
      const stance = Math.max(0, -cos(q)),
        rec = Math.max(0, cos(q + 0.45));
      pair('hip', X, L(-0.04 + out * 0.03 - hop, -0.2 * s - 0.06 - sn * amp - (R.ci === 3 ? 0.12 * s : 0)), L(0.12, 0), L(I[8], 0.015 + M.hz));
      set('kn' + X, L(I[9] + hop * 2, 0.16 + rec * rec * lerp(0.95, M.knee, s) + stance * 0.2));
      set('an' + X, L(-0.05 - hop, 0.1 + M.toe * s * 0.5 - 0.18 * Math.max(0, sn) + 0.5 * Math.max(0, cos(q + 1.75))));
      set('to' + X, L(0, -0.55 * Math.max(0, -sn) * stance - Math.max(0, M.toe) * stance * 0.5 * s));
      const la = sin(q - 0.55),
        lw = sin(q - 1.1); // 팔꿈치와 손목은 어깨보다 늦게 따라온다
      const fl = clamp(M.arm, 0.6, 1), // 팔을 적게 흔드는 영웅도 팔꿈치와 손목은 살아 있다
        b2 = sin(R.clock * 1.9 - 0.9); // 숨은 가슴에서 어깨, 팔로 번진다
      pair('cl', X, 0, U(0, sn * 0.17), U(sin(R.clock * 1.9 - 0.45) * 0.045, 0.03 + (R.ci === 1 ? 0.05 : 0) + Math.max(0, -sn) * 0.06));
      // 앞으로 나온 팔은 가슴 앞으로 조금 모인다
      pair('sh', X, U(I[o] + b2 * 0.02, lerp(0, 0.12, u) + (M.back + as) * u + sn * lerp(0.37, M.arm * (1 - as * 0.5), u)), U(I[o + 1], -0.16 + sn * 0.12), U(I[o + 2] + b2 * 0.022, 0.12 + M.abd * (0.35 + 0.65 * u)));
      set('el' + X, U(I[o + 3] + b2 * 0.035 * out, -lerp(0.44, M.el * (1 - as * 0.4), u) + la * lerp(0.26, 0.42, u) * fl));
      pair('wr', X, U(-0.05, -0.06 + lw * 0.16 * fl), 0, U(0, 0.06 - lw * 0.06));
      R.grip[X] = [0.6, 1, 0.12, 0.75, 0.15][R.ci];
    }
    kLeg = lerp(12, 32, w);
    kArm = lerp(9, 26, w);
    kBody = lerp(8, 22, w);
    roll = clamp(-S.yawRate * hs * 0.008, -0.3, 0.3);
    // 착지: 다리가 먼저 눌리고 윗몸과 팔이 뒤따라 내려앉는다. 일어설 때도 다리, 몸통, 팔 순서로 풀린다
    const k = clamp(S.land / 0.3, 0, 1) * lerp(0.5, 1, S.landPow) * lerp(0.82, 1, clamp((S.land - 0.3) / 0.3, 0, 1)),
      late = (n, up, dn) => (R[n] = S.land > 0 || R[n] > 0.02 ? damp(R[n] || 0, k, k > (R[n] || 0) ? up : dn, dt) : 0),
      kt = late('ldT', 30, 11),
      ka = late('ldA', 22, 8);
    R.landT = S.land > (R.ld0 || 0) ? 0 : (R.landT || 0) + dt;
    R.ld0 = S.land;
    if (ka > 0) {
      if (S.land > 0) (kLeg = 26), (kBody = 20), (kArm = 16);
      const mix = (n, k, x, y = 0, z = 0) => {
        T[n] = [lerp(T[n][0], x, k), lerp(T[n][1], y, k), lerp(T[n][2], z, k)];
      };
      const D = LAND[R.ci],
        kk = D[16],
        b = sin(Math.min(1, R.landT / 0.42) * PI); // 닿고 나서 한 번 더 깊이 눌렸다가 천천히 펴진다
      mix('pelvis', k, 0.28 * kk);
      mix('spine', kt, D[14] * (0.85 + 0.35 * b));
      mix('chest', kt, D[15] * (0.7 + 0.5 * b) + 0.06 * b);
      mix('neck', kt, -D[14] * 0.6);
      mix('head', kt, -D[14] * (0.35 + 0.5 * b));
      mix('hipL', k, D[0], D[1], D[2]);
      mix('knL', k, D[3] * (0.96 + 0.06 * b));
      mix('anL', k, -0.45 * kk);
      mix('hipR', k, D[4], D[5], D[6]);
      mix('knR', k, D[7] * (0.96 + 0.06 * b));
      mix('anR', k, -0.35 * kk);
      mix('toR', k, -0.6 * kk);
      mix('shL', ka, D[8] - 0.15 * b, 0, D[9] * (1.1 - 0.35 * b));
      mix('elL', ka, D[10] - 0.35 * b);
      mix('shR', ka, D[11] - 0.15 * b, 0, -D[12] * (1.1 - 0.35 * b));
      mix('elR', ka, D[13] - 0.35 * b);
    }
  } else {
    // 공중
    const vy = v.y,
      rise = clamp(vy / 9, 0, 1),
      fall = clamp(-vy / 14, 0, 1),
      h = S.p.y - HH - floorBelow(S.p),
      near = vy < -3 ? clamp(1.4 - h / (-vy * 0.32), 0, 1) : 0;
    const dive = clamp((-vy - 15) / 16, 0, 1) * (1 - near),
      fl = sin(R.clock * 7) * 0.11 * fall;
    kLeg = 9;
    kArm = 8;
    kBody = 7;
    R.runW = damp(R.runW, 0, 6, dt);
    const lift = R.airT < 0.3 ? sin(clamp(R.airT / 0.24, 0, 1) * PI) * rise : 0, // 발을 차고 뜨는 순간: 몸이 쭉 펴졌다가 접힌다
      M = AIR[R.ci],
      q = blend(blend(M.rise, M.fall, clamp(0.5 - vy / 16, 0, 1)), M.dive, dive);
    pitch = dive * M.pitch + clamp(hs * 0.007, 0, 0.22) * (R.ci === 1 ? 0.3 : 1);
    roll = clamp(-S.yawRate * hs * 0.012, -0.5, 0.5);
    set('pelvis', 0.05);
    set('spine', q[11] + near * 0.2);
    set('chest', q[12] + near * 0.12);
    set('neck', q[13] * 0.5);
    set('head', q[13] * 0.7);
    const tip = clamp(-vy / 6, 0, 1) * (1 - dive) * (1 - near), // 떨어지기 시작해 급강하로 눕기 전까지
      run = R.ci === 3 ? sin(R.clock * 13) * 0.75 * Math.max(rise, tip) * (1 - dive) : R.ci === 0 ? sin(R.clock * 6.5) * 0.45 * tip : 0,
      row = R.ci === 0 ? cos(R.clock * 6.5) * 0.6 * tip : 0,
      sway = R.ci === 2 ? sin(R.clock * 2.4) * 0.12 : fl; // 카젠은 공중에서도 달리고, 애셔는 팔을 저어 몸을 세우고, 제피라는 떠다닌다
    const dr = (n) => sin(R.clock * 3.2 + n * 1.9) * (0.11 + 0.06 * fall) * (1 - dive * 0.6), // 떠 있는 팔다리는 저마다 조금씩 흐른다
      top = (1 - clamp(Math.abs(vy + 1) / 7, 0, 1)) * (1 - near) * (R.ci === 1 ? 0.5 : 1); // 꼭대기에서 몸을 모았다가 내려오며 편다
    T.spine[0] += 0.12 * top;
    T.chest[0] -= 0.1 * top;
    pair('hip', 'L', lerp(q[0], -0.75, near * 0.8) + sway - run + dr(0) + 0.22 * top, 0, q[2] + 0.02);
    set('knL', lerp(q[3], 0.55, near * 0.8) + Math.abs(run) * 0.4 + 0.2 * top);
    pair('hip', 'R', lerp(q[1], -0.35, near * 0.8) - sway * 0.6 + run + dr(1) - 0.4 * top, 0, q[2] + 0.02);
    set('knR', lerp(q[4], 0.35, near * 0.8) + Math.abs(run) * 0.4 + 0.5 * top);
    // 달리다 뛰면 하던 걸음을 마저 내젓는다. 땅에서 떨어지는 순간 다리가 굳지 않는다
    const cw = clamp(hs / 8, 0, 1) * (1 - dive) * (1 - near) * (1 - lift) * [0.75, 0, 0.5, 0.35, 0.65][R.ci];
    if (cw > 0.01)
      for (const X of ['L', 'R']) {
        const a = S.phase + Math.min(R.airT, 2) * 5.5 + (X === 'L' ? 0 : PI),
          rec = Math.max(0, cos(a + 0.45));
        T['hip' + X][0] = lerp(T['hip' + X][0], -0.45 - sin(a) * 0.75, cw);
        T['kn' + X][0] = lerp(T['kn' + X][0], 0.35 + rec * rec * 1.3, cw);
      }
    set('anL', lerp(q[14], -0.1, near));
    set('anR', lerp(q[14], -0.05, near));
    pair('sh', 'L', q[5] + fl + run * 0.8 + dr(2) * 1.5, 0, q[6] - fl + row + (R.ci === 2 ? sway * 0.8 : 0) + 0.3 * top);
    set('elL', q[7] - 0.25 * top + dr(4));
    pair('sh', 'R', q[8] - fl - run * 0.8 + dr(3) * 1.5, 0, q[9] - fl - row + (R.ci === 2 ? sway * 0.8 : 0) + 0.3 * top);
    set('elR', q[10] - 0.25 * top + dr(5));
    if (lift > 0) {
      T.spine[0] -= 0.22 * lift;
      T.chest[0] -= 0.16 * lift;
      for (const X of ['L', 'R']) {
        T['hip' + X][0] = lerp(T['hip' + X][0], 0.22, lift * 0.85);
        T['kn' + X][0] = lerp(T['kn' + X][0], 0.12, lift * 0.85);
        T['an' + X][0] = lerp(T['an' + X][0], 0.85, lift);
      }
      kLeg = lerp(kLeg, 20, lift);
      kArm = lerp(kArm, 13, lift);
    }
    if (R.leapt && R.airT < 0.4 && !S.slam) {
      // 팔을 휘둘러 몸을 끌어올린다
      const a = LEAP[R.ci],
        w = sin((R.airT / 0.4) * PI) * rise;
      ['L', 'R'].forEach((X, i) => {
        const e = i ? -1 : 1,
          s = T['sh' + X];
        T['sh' + X] = [lerp(s[0], a[i * 3], w), s[1], lerp(s[2], e * a[i * 3 + 1], w)];
        T['el' + X][0] = lerp(T['el' + X][0], a[i * 3 + 2], w);
      });
      kArm = lerp(kArm, 17, w);
    }
    for (const X of ['L', 'R']) {
      pair('cl', X, 0, 0, 0.1 * fall);
      pair('wr', X, 0, 0, 0.15);
      R.grip[X] = [0.35, 1, 0.08, 0.6, 0.12][R.ci];
    }
    const tr = S.trick,
      k = tr ? Math.min(1, sin(clamp(tr.t / tr.dur, 0, 1) * PI) * 1.5) : 0;
    if (tr) kLeg = kArm = kBody = 14;
    const mixT = (n, x, y = 0, z = 0) => {
      const c = T[n];
      T[n] = [lerp(c[0], x, k), lerp(c[1], y, k), lerp(c[2], z, k)];
    };
    if (tr?.star) {
      for (const X of ['L', 'R']) {
        const e = X === 'L' ? 1 : -1;
        mixT('sh' + X, -0.1, 0, e * 1.75);
        mixT('el' + X, -0.12);
        mixT('hip' + X, -0.1, 0, e * 0.62);
        mixT('kn' + X, 0.12);
        mixT('an' + X, 0.6);
      }
      mixT('spine', -0.08);
      mixT('chest', -0.1);
    }
    if (tr?.slim) {
      for (const X of ['L', 'R']) {
        const e = X === 'L' ? 1 : -1;
        mixT('sh' + X, -0.85, e * -0.35, e * 0.12);
        mixT('el' + X, -2.05);
        mixT('hip' + X, 0.05, 0, e * 0.01);
        mixT('kn' + X, 0.12);
        mixT('an' + X, 0.75);
      }
      mixT('spine', -0.06);
      mixT('chest', -0.08);
    }
    if (tr?.tuck) {
      for (const X of ['L', 'R']) {
        pair('hip', X, -0.5 - 1.5 * k, 0, 0.1);
        set('kn' + X, 0.6 + 1.5 * k);
        pair('sh', X, -0.4 - 0.5 * k, 0, 0.5 - 0.3 * k);
        set('el' + X, -0.4 - 1.3 * k);
      }
      set('spine', 0.15 + 0.4 * k);
      set('chest', 0.1 + 0.3 * k);
      set('neck', 0.2 * k);
      set('head', 0.25 * k);
    }

    if (S.slam) {
      pitch = 0;
      pair('hip', 'L', -1.5, 0, 0.12);
      set('knL', 2.0);
      pair('hip', 'R', -0.35, 0, 0.1);
      set('knR', 0.5);
      set('spine', 0.3);
      set('chest', 0.2);
      pair('sh', 'R', -2.7, 0, 0.25);
      set('elR', -0.9);
      pair('sh', 'L', 0.5, 0, 0.7);
      set('elL', -0.6);
      R.grip.L = R.grip.R = 1;
    }
    if (S.fly) {
      // 추진 비행: 떠 있을 때는 서고, 빠를수록 나아가는 쪽으로 눕는다. 옆으로 가면 그쪽으로 기운다
      const sp = v.length(),
        fw = v.x * sin(S.yaw) + v.z * cos(S.yaw),
        sd = v.x * cos(S.yaw) - v.z * sin(S.yaw),
        go = clamp((sp - 3) / 17, 0, 1),
        run = S.boost ? 1 : 0.72,
        bo = (n) => sin(R.clock * 1.9 - n * 0.45) * 0.1 * (1 - go), // 몸통에서 손끝과 발끝으로 갈수록(n) 늦게 번진다
        bob = bo(1),
        wob = sin(R.clock * 1.3) * (1 - go); // 분사구 두 개로 떠 있으니 늘 조금씩 흔들리고 바로잡는다
      pitch = 0.08 + go * run * clamp(Math.acos(clamp(vy / (sp || 1), -1, 1)) * clamp(fw / (hs || 1), -0.45, 1), -0.6, 2.3);
      roll = clamp(-sd * 0.03, -0.45, 0.45) + clamp(-S.yawRate * hs * 0.014, -0.6, 0.6) + wob * 0.06;
      kLeg = kArm = 9;
      set('pelvis', 0.02 + bo(0) * 0.3, 0, wob * 0.03);
      set('spine', -0.06 - bo(0.5) * 0.5, wob * 0.05, -wob * 0.05);
      set('chest', -0.1 - bo(1.2) * 0.5, wob * 0.06, -wob * 0.05);
      set('neck', -0.25 * go);
      set('head', clamp(-pitch * 0.5, -0.75, 0.3) + bo(1.6) * 0.4, -wob * 0.1);
      pair('hip', 'L', lerp(-0.34, 0.06, go) + bob, 0, 0.1);
      set('knL', lerp(0.62, S.boost ? 0.08 : 0.2, go) - bo(2.4));
      pair('hip', 'R', lerp(0.02, 0.14, go) - wob * 0.12, 0, 0.08);
      set('knR', lerp(0.4, S.boost ? 0.1 : 0.3, go) + bo(3) * 1.2);
      set('anL', 0.55);
      set('anR', 0.5);
      pair('sh', 'L', lerp(0.1, 0.45, go), 0, lerp(0.62, 0.42, go) + bob - wob * 0.12);
      set('elL', lerp(-0.55, -0.25, go) + bo(2.6));
      pair('sh', 'R', lerp(-0.25, S.boost ? 0.5 : -0.7, go), 0, 0.42 + bob + wob * 0.12); // 가속할 때는 총 든 팔도 몸에 붙인다
      set('elR', lerp(-0.9, S.boost ? -0.3 : -1.25, go) + bo(2.2));
      pair('wr', 'L', 0, 0, 0.1);
      R.grip.L = 0.7;
      R.grip.R = 0.9;
    }
    if (S.glide) {
      pitch = 1.02;
      set('spine', -0.12);
      set('chest', -0.16);
      set('neck', -0.35);
      set('head', -0.5);
      for (const X of ['L', 'R']) {
        pair('sh', X, -0.1, 0, 1.42 + sin(R.clock * 3) * 0.05);
        set('el' + X, -0.12);
        pair('hip', X, 0.12, 0, 0.12);
        set('kn' + X, 0.22);
        set('an' + X, 0.6);
      }
    }
  }
  const K = { leg: kLeg, arm: kArm, body: kBody, pitch, roll };
  movePose(R, dt, K);
  fightPose(R, dt, K);
  statePose(R, dt);
  if (S.ride) rideT(R, dt, K);
  ({ leg: kLeg, arm: kArm, body: kBody, pitch, roll } = K);
  if (S.gun > 0 && !S.atk && !S.cast && !(S.roll > 0) && !(S.down > 0) && !S.ride) {
    // 기관포를 든 오른팔은 몸이 어떻게 기울든 보는 곳을 가리킨다. 싸울 자세가 덮지 않게 맨 뒤에 놓는다
    const j = sin(R.clock * 70) * 0.02;
    kArm = 26;
    pair('cl', 'R', 0, 0, 0.05);
    pair('sh', 'R', clamp(-PI / 2 + (S.ap || 0) - pitch * 0.92 - T.pelvis[0] - T.spine[0] - T.chest[0] + j, -3, 0.2), 0, 0.06);
    set('elR', -0.08 + j);
    set('wrR', 0);
    R.grip.R = 1;
    if (S.ground) {
      set('chest', T.chest[0], 0.28);
      set('elL', -1.3);
      pair('sh', 'L', -0.7, 0.35, 0.2);
    }
  }
  // 관성: 몸이 가속되면 다리와 허리가 용수철처럼 뒤늦게 따라온다
  _b.copy(v).sub(R.lastV).divideScalar(Math.max(dt, 0.004));
  R.lastV.copy(v);
  R.acc = damp(R.acc, clamp(_b.x * sin(S.yaw) + _b.z * cos(S.yaw), -60, 60), 9, dt);
  {
    const h = Math.min(dt, 0.033);
    R.lagV += (-70 * R.lag - 6 * R.lagV + R.acc * 0.55) * h;
    R.lag = clamp(R.lag + R.lagV * h, -0.45, 0.45);
    if (!S.ground && !S.trick)
      for (const X of ['L', 'R']) {
        T['hip' + X][0] += R.lag;
        T['kn' + X][0] += Math.abs(R.lag) * 0.5;
      }
    T.spine[0] -= R.lag * (S.ground ? -0.25 : 0.3);
  }
  limbs(R, dt, { leg: kLeg, arm: kArm, body: kBody });
  for (const X of ['L', 'R'])
    fingers[X].forEach((f, i) => {
      // 힘을 뺀 손: 새끼손가락 쪽이 더 굽고, 팔이 흔들리면 손가락이 늦게 쏠린다. 꽉 쥔 주먹은 그대로다
      const k = i >> 1,
        loose = clamp(1.1 - R.grip[X], 0, 1),
        g = R.grip[X] * (i % 2 ? 1.55 : 1.3) + 0.08 + loose * (0.1 * k + clamp(R.armV[X][0] * -0.035, -0.3, 0.45)),
        s = X === 'L' ? -1 : 1;
      f.rotation.z = damp(f.rotation.z, s * Math.max(0.03, g), 16 - 2 * k, dt);
    });

  // 몸 전체 기울기: 스윙 중에는 줄 방향으로 몸을 세운다
  const rp = root.position;
  const q = _q.identity();
  if (r.on) {
    _a.copy(r.a).sub(rp).normalize();
    if (S.rope2.on) _a.add(_b.copy(S.rope2.a).sub(rp).normalize()).normalize();
    _a.lerp(UP, r.t < ROPES[R.ci].wind + ROPES[R.ci].fly ? 0.75 : lerp(0.3, 0.8, R.bkW || 0)).normalize(); // 급정지하면 줄에 끌리지 않고 버틴다
    q.setFromUnitVectors(UP, _a);
  }
  const wt = wallTilt(R, q, dt);
  R.tilt.slerp(q, 1 - Math.exp(-(S.ground || wt ? 14 : 6) * dt));
  const snap = S.trick?.over ? 16 : 0; // 짚고 넘는 몸은 짧은 새에 눕고 일어선다
  R.pitchNow = damp(R.pitchNow, pitch, 6 + 9 * (R.bkG || 0) + snap, dt);
  R.rollNow = damp(R.rollNow, roll, 8 + snap, dt);
  trickTurn(S);
  // 돌던 중에 줄을 걸거나 벽에 닿으면 남은 회전을 이어서 푼다. 그대로 끊으면 몸이 한순간에 바로 선다
  const left = (R.left ??= V());
  if (S.trick) left.copy(_t);
  else if (R.spun) for (const a of ['x', 'y', 'z']) left[a] -= Math.sign(left[a]) * Math.round(Math.abs(left[a]) / (2 * PI) + 0.2) * 2 * PI;
  R.spun = !!S.trick;
  if (!S.trick) _t.copy(left.multiplyScalar(Math.exp(-8 * dt)));
  _t.add(R.turn);
  root.quaternion
    .copy(R.tilt)
    .multiply(_q.setFromAxisAngle(UP, S.yaw))
    .multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), R.pitchNow + _t.x + (R.in?.p.x || 0)))
    .multiply(_q.setFromAxisAngle(_a.set(0, 1, 0), _t.y))
    .multiply(_q.setFromAxisAngle(_a.set(0, 0, 1), R.rollNow + _t.z + (R.in?.r.x || 0)));
  root.updateMatrixWorld(true);

  // 발 접지: 가장 낮은 발바닥이 바닥에 닿도록 골반 높이를 맞춘다
  let off = 0;
  if (S.ground) {
    let lo = 1e9;
    const [heel, toe, wide] = SOLE[R.ci] ?? SOLE[0];
    for (const X of ['L', 'R']) {
      // 옆으로 누운 발(옆돌기, 벌린 다리)은 바닥의 옆 모서리가 먼저 닿는다
      const an = J['an' + X],
        to = J['to' + X];
      lo = Math.min(lo, an.localToWorld(_a.set(0, -FOOT, -heel)).y - Math.abs(an.matrixWorld.elements[1]) * wide, to.localToWorld(_a.set(0, -0.035, toe)).y - Math.abs(to.matrixWorld.elements[1]) * wide);
    }
    off = rp.y - HH - lo + Math.abs(sin(S.phase)) ** 3 * RUN[R.ci].bounce * R.runW * clamp(hs / R.ch.run, 0, 1) * (1 - (R.skW || 0));
  }
  const fk = footOn(R, dt);
  if (R.hh != null) off = Math.max(lerp(off, R.hh, R.runW * R.fw), off - 0.01 / (1.001 - fk)); // 골반은 다리가 받아 줄 만큼만 낮춘다. 발을 붙이는 중이거나 떼는 중에 걸음 높이까지 내리면 덜 붙은 발이 땅에 묻힌다
  if (R.lift != null) off = S.ground ? Math.max(off, R.lift) : R.lift; // 다리가 아직 펴져 있으면 발바닥이 먼저 닿는다
  // 일어설 때는 다리가 펴지는 만큼 곧바로 올린다. 늦으면 발이 땅에 묻힌다
  R.offY = S.ground || R.lift != null ? damp(R.offY, off, off > R.offY ? 300 : 40, dt) : damp(R.offY, 0, 10, dt);
  rp.y += R.offY + rootShift(R);
  root.updateMatrixWorld(true);
  wallFoot(R, dt);
  footLock(R, dt);
  stateIK(R);

  // 줄 잡은 팔: 두 마디 역운동학. 하강하거나 가속할 때는 빈손도 같은 줄을 함께 당긴다
  const H = r.hand,
    F = H === 'L' ? 'R' : 'L',
    { wind, fly } = ROPES[R.ci],
    both = S.boost || (S.brake > 0 && !S.hold) || R.ahead > SWING[R.ci].two - (R.ik[F] > 0.5 ? 0.25 : 0);
  for (const X of [H, F]) {
    const q = r.on && X === H ? r : S.rope2.on && X === F ? S.rope2 : null,
      far = q && q.t > wind * 0.7, // 젖힌 손이 앞으로 나가는 때부터 고정점을 향해 뻗는다
      share = !q && r.on && both && r.t > wind + fly + 0.12,
      kp = R.keep[X],
      sh = J['sh' + X],
      el = J['el' + X];
    if (!share) kp.s = false;
    if (!far && !share && R.ik[X] > 0) {
      // 놓은 팔은 놓는 순간의 모양에서 서서히 풀린다
      kp.f.copy(kp.q);
      kp.g = kp.e;
      kp.t = 0;
      R.ik[X] = 0;
    }
    if (!kp.t && kp.f.dot(sh.quaternion) < 0) kp.f.set(-kp.f.x, -kp.f.y, -kp.f.z, -kp.f.w);
    const w = 1 - ease01((kp.t += dt) / 0.32);
    if (w > 0) {
      // slerp 는 두 자세가 반 바퀴 가까이 벌어지면 도는 쪽을 바꿔 팔이 뒤집힌다
      const a = sh.quaternion,
        b = kp.f,
        v = 1 - w;
      a.set(a.x * v + b.x * w, a.y * v + b.y * w, a.z * v + b.z * w, a.w * v + b.w * w).normalize();
      el.rotation.x = lerp(el.rotation.x, kp.g, w);
      sh.updateMatrixWorld(true);
    }
    if (!far && !share) continue;
    R.ik[X] = far ? Math.max(R.ik[X], ease01((q.t - wind * 0.7) / 0.15)) : damp(R.ik[X], 1, 7, dt);
    if (far) {
      // 던진 손은 겨눈 곳보다 아래로 지나갔다가, 걸리면 쭉 끌려가고, 팔꿈치를 굽혀 몸을 끌어올린다
      const c = q.t - wind - fly,
        e = sin(clamp((q.t - wind * 0.8) / (fly + 0.16), 0, 1) * PI),
        l = _h.copy(q.a).distanceTo(rp);
      if (S.wall?.up && c > 0) {
        // 벽을 오를 때는 걸린 사슬을 머리 위에서 허리까지 끌어내린다. 손은 가슴 앞을 지나간다
        const s = 2.3 * ease01(c / 0.42),
          k = R.ch.scale;
        sh.getWorldPosition(_a);
        _h.sub(_a).normalize().multiplyScalar(0.57 * k * cos(s)).add(_a);
        _h.addScaledVector(_a.set(X === 'L' ? 0.3 : -0.3, 0, 1).applyQuaternion(root.quaternion), 0.24 * k * sin(s));
        armIK(R, X, _h, R.ik[X], true);
        kp.q.copy(sh.quaternion);
        kp.e = el.rotation.x;
        continue;
      }
      _h.addScaledVector(UP, -0.75 * e * l).addScaledVector(_a.set(sin(S.yaw), 0, cos(S.yaw)), 0.35 * e * l);
      armIK(R, X, _h, R.ik[X], false, c > 0 ? 0.2 * Math.min(1, c / 0.16) * Math.exp(-Math.max(0, c - 0.16) * 3.5) : 0);
    } else {
      J['wr' + H].localToWorld(_h.set(0, -0.05, 0));
      _h.addScaledVector(_a.copy(r.a).sub(_h).normalize(), -0.15);
      // slerp 로 섞으면 두 자세가 반 바퀴 가까이 벌어질 때 도는 쪽이 바뀌어 팔이 튄다. 직전 프레임과 같은 쪽으로만 섞는다
      const a = _sq.copy(sh.quaternion),
        b = sh.quaternion,
        e = el.rotation.x,
        w = R.ik[X],
        v = 1 - w;
      armIK(R, X, _h, 1, true);
      if (b.dot(kp.s ? kp.b : a) < 0) b.set(-b.x, -b.y, -b.z, -b.w);
      (kp.b ??= Q()).copy(b);
      kp.s = true;
      b.set(a.x * v + b.x * w, a.y * v + b.y * w, a.z * v + b.z * w, a.w * v + b.w * w).normalize();
      el.rotation.x = lerp(e, el.rotation.x, w);
      sh.updateMatrixWorld(true);
    }
    kp.q.copy(sh.quaternion);
    kp.e = el.rotation.x;
  }
  fightIK(R, dt);
  if (S.ride || R.seat) rideSeat(R, dt);
  // 공중 급정지의 짧은 줄도 두 손으로 쥔다
  const k = S.hook,
    X = k?.hand === 'L' ? 'R' : 'L',
    w = !r.on && k?.zip && !S.hold && !(R.fpw[X] > 0.01) ? (R.bkW || 0) * R.hk : 0;
  if (w > 0.02) {
    J['wr' + k.hand].localToWorld(_h.set(0, -0.05, 0));
    armIK(R, X, _h.addScaledVector(_a.copy(k.a).sub(_h).normalize(), -0.15), w, true);
  }
}
export const _h = V();
const ease01 = (u) => ((u = clamp(u, 0, 1)), u * u * (3 - 2 * u));
export const _t = V();
export function trickTurn(S) {
  const t = S.trick;
  if (!t) return _t.set(0, 0, 0);
  const u = clamp(t.t / t.dur, 0, 1),
    e = lerp(u, u * u * (3 - 2 * u), 0.6) * 2 * PI;
  return _t.set(t.x * e, t.y * e, t.z * e);
}
export const _q = Q();
const _sq = Q();
export const _m = new THREE.Matrix4();
export const _pq = Q();
export const _x = V();
export const _y = V();
export const _z = V();
export const _s = V();
export function armIK(R, H, target, w, exact, bend = 0, pole) {
  const { J, root } = R,
    ua = UA * R.ch.scale,
    fa = FA * R.ch.scale,
    sh = J['sh' + H],
    el = J['el' + H],
    sg = H === 'L' ? 1 : -1;
  sh.getWorldPosition(_s);
  _d.copy(target).sub(_s);
  const full = (ua + fa) * 0.965 * (1 - bend),
    reach = exact ? clamp(_d.length() - 0.05, 0.18, full) : full;
  _d.normalize(); // 살짝 굽혀 뻣뻣함을 없앤다
  const A = Math.acos(clamp((ua * ua + reach * reach - fa * fa) / (2 * ua * reach), -1, 1)),
    E = PI - Math.acos(clamp((ua * ua + fa * fa - reach * reach) / (2 * ua * fa), -1, 1));
  if (pole) _b.copy(pole);
  else _b.set(sg * 0.8, 0, -0.6).applyQuaternion(root.quaternion);
  _b.addScaledVector(_d, -_b.dot(_d)).normalize(); // 팔꿈치가 향할 바깥쪽
  _y.copy(_d).multiplyScalar(cos(A)).addScaledVector(_b, sin(A)).normalize().negate(); // 위팔은 -Y
  _z.copy(_b).negate().addScaledVector(_y, _b.dot(_y)).normalize();
  _x.crossVectors(_y, _z);
  _q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  sh.parent.getWorldQuaternion(_pq).invert();
  sh.quaternion.slerp(_pq.multiply(_q), w);
  el.rotation.set(lerp(el.rotation.x, -E, w), 0, 0);
  sh.updateMatrixWorld(true);
}
export const _r0 = V();
export const _r1 = V();
export const _ra = V();
export const _rb = V();
export const _rq = Q();
export const _rs = V();
export const _rt = Q();
// 회수 시간과 손에 감기는 속도 곡선: 불사슬, 윈치, 공중그네 줄, 번개, 은빛 실
const REEL = [0.42, 0.45, 0.45, 0.3, 0.4];
const REELED = [
  (p) => (1 - p) ** 1.7,
  (p) => {
    const q = p * 7,
      i = Math.floor(q);
    return (1 - (i + Math.min(1, (q - i) * 1.7)) / 7) ** 1.35; // 한 칸씩 걸리며 감긴다
  },
  (p) => (1 - p) ** 1.5,
  (p) => (1 - p) ** 3,
  (p) => (1 - p) ** 2,
];
const handAt = (R, X, o) => R.J['wr' + X].localToWorld(o.set(0, -0.09, 0));
export function updateRope(R, dt = 0) {
  const S = R.S,
    ci = R.ci,
    mine = R === G.me,
    c = R.ch.col[4];
  for (const k in R.snap) R.snap[k] += dt;
  [S.rope, S.rope2, S.hook].forEach((r, i) => {
    if (!r) return R.ropeV[i].all.forEach((o) => (o.visible = false));
    // 켜짐과 꺼짐 변화만 보므로 원격 참가자도 똑같이 보인다
    const again = r.on && r.was && r.t < r.lt - 0.02,
      swing = i < 2;
    if (r.was && (!r.on || again) && dt > 0) {
      if (swing) R.let[r.lh] = 0;
      startReel(R, r, swing);
    }
    if (r.on && (!r.was || again)) {
      r.shot = false;
      if (swing) R.toss[r.hand] = 0;
    }
    if (r.on && !r.shot && r.t >= (swing ? ROPES[ci].wind : 0) && dt > 0) {
      r.shot = true;
      R.snap[r.hand] = 0;
      handAt(R, r.hand, _r0);
      _f.copy(r.a).sub(_r0).normalize();
      flash(_r0, c, S.wall?.up ? 0.15 : 0.45);
      if (ci > 1 && !S.wall?.up) ring(_r0, _f.clone(), 0.55, 0.16, c); // 불사슬과 강철 줄에는 어울리지 않고, 벽을 오를 때는 1초에 두 번씩 몸에 테가 걸린다
      if (ci === 0) fire(_r0, 4, 1.6, 0.18); // 다섯부터는 폭발이 되어 던질 때마다 불덩이가 몸을 가린다
      else if (ci === 1) smokeUp(_r0, 3, 0xc9ccd2, 0.35);
      if (ci) spark(_r0, 8, 3, _e.copy(_f).multiplyScalar(9), c);
    }
    r.was = r.on;
    r.lt = r.t;
    if (r.on) {
      (r.la ??= V()).copy(r.a);
      r.lh = r.hand;
    }
    drawRope(R, R.ropeV[i], r, dt);
  });
  // 사슬로 잡은 사람의 몸통에 감긴 줄. 관절 행렬(J)은 이 뒤에 새로 계산되므로, 돌릴 때 한 프레임(60cm) 뒤처지지 않게 물리 몸에서 바로 읽는다
  const h = S.hold,
    b = h?.p.B?.chest;
  if (b) drawHold(_m.compose(_x.copy(b.translation()), _q.copy(b.rotation()), _y.setScalar(h.p.r.h)), (R.wrap ??= tie(ci)), h.t, R.clock, h.p.r.w, h.p.pack);
  else if (R.wrap) R.wrap = R.wrap.free();
  R.reel.forEach((w, i) => {
    const V0 = R.ropeV[3 + i];
    if (w && (w.t += dt / REEL[ci]) >= 1) {
      // 손에 닿는 순간
      handAt(R, w.hand, _r0);
      if (ci === 0) fire(_r0, 3, 1, 0.16); // 다섯부터는 폭발이 된다
      else spark(_r0, ci === 1 ? 8 : 5, 2, null, c);
      if (ci === 4 && !S.wall?.up) ring(_r0, UP, 0.5, 0.25, c);
      sfx('hook' + ci, _r0, 0.3, 1.25);
      w = R.reel[i] = null;
    }
    if (!w) {
      for (const o of V0.all) o.visible = false;
      return;
    }
    if (ci === 1 && mine && Math.floor(w.t * 7) !== w.n) {
      w.n = Math.floor(w.t * 7);
      sfx('reel1', null, 0.5); // 찰칵
    }
    drawRope(R, V0, w, dt, w);
  });
}
export function startReel(R, r, swing) {
  const a = r.la,
    X = r.lh;
  if (!a || a.distanceTo(R.S.p) > 110) return; // 순간 이동
  const i = !R.reel[0] ? 0 : !R.reel[1] ? 1 : R.reel[0].t > R.reel[1].t ? 0 : 1,
    d = R.ropeV[0].d,
    fly = clamp((r.lt - (swing ? d.wind : 0)) / d.fly, 0.02, 1);
  handAt(R, X, _r0);
  // 날아가던 중에 놓으면 그 자리에서 되감는다
  R.reel[i] = { on: true, a: _r0.clone().lerp(a, fly), hand: X, t: 0, L: 0, min: 0, tension: 0, n: 0 };
  R.snap[X.toLowerCase()] = 0;
  spark(a, R.ci === 1 ? 10 : 5, 3, null, R.ch.col[4]);
  if (R.ci === 1) dust(a, 5, 2, 0.25);
  sfx('reel' + R.ci, R.S.p, R.S.wall?.up ? 0.35 : 1);
}
export function drawRope(R, V0, r, dt, w) {
  const { d, core, links, tip, all } = V0;
  for (const o of all) o.visible = r.on;
  if (!r.on) return;
  core.visible = d.core > 0;
  R.J['wr' + r.hand].localToWorld(_r0.set(0, -0.09, 0));
  _r1.copy(r.a).sub(_r0);
  const len = _r1.length();
  _r1.divideScalar(len);
  const wind = w || r === R.S.hook ? 0 : d.wind,
    hold = !w && r.t < wind, // 던지기 전: 갈고리만 손에 쥐고 있다
    fl = w ? 1 : hold ? 0.004 : clamp((r.t - wind) / d.fly, 0.02, 1),
    reach = w ? Math.max(0.02, len * REELED[R.ci](w.t)) : len * fl,
    t = R.clock,
    ci = R.ci,
    x = w ? 1 : clamp((r.t - wind - d.fly) / 0.32, 0, 1), // 걸린 뒤 떨림이 고정점에서 손까지 한 번 지나간다
    far = Math.min(1, len / 14);
  V0.reach = reach;
  const slim = (p) => (R === G.me && cam.fp ? clamp(camera.position.distanceTo(p) / 1.6, 0.3, 1) : 1); // 1인칭: 눈앞의 고리와 갈고리는 가늘게 해 화면을 가리지 않는다
  _ra.crossVectors(_r1, Math.abs(_r1.y) < 0.95 ? UP : FWD).normalize();
  _rb.crossVectors(_r1, _ra);
  const at = (u, o) => {
    o.copy(_r0).addScaledVector(_r1, u * reach);
    if (u > 0 && !hold && (u < 1 || fl < 1) && !(w && ci !== 4)) d.path(o, u, len, t, r, _ra, _rb);
    if (w) {
      // 끝으로 갈수록 크게 출렁이고 중력에 처진다
      const k = Math.min(1, w.t * 5) * Math.min(1, reach / 5) * u,
        q = u * [16, 5, 6, 0, 9][ci] - t * [24, 40, 9, 0, 14][ci],
        m = [0.65, 0.12, 1.5, 0, 0.3][ci] * k;
      if (ci === 3) {
        const z = Math.round(u * 14) % 2 ? 1 : -1; // 접히는 번개
        o.addScaledVector(_ra, z * (0.25 + w.t * 1.1) * k);
      } else o.addScaledVector(_ra, sin(q) * m).addScaledVector(_rb, cos(q * (ci === 2 ? 0.7 : 1)) * m);
      o.y -= u * u * sin(w.t * PI) * len * [0.1, 0.13, 0.04, 0, 0.03][ci];
    } else if (u > 0 && u < 1) {
      if (hold) return o;
      if (fl < 1) o.addScaledVector(UP, u * sin(fl * PI) * len * 0.05).addScaledVector(_ra, sin(u * 13 - t * 38) * 0.5 * (1 - fl * 0.6) * far * sin(u * PI)).addScaledVector(_rb, cos(u * 10 - t * 31) * 0.35 * (1 - fl * 0.6) * far * sin(u * PI));
      else if (x < 1) o.addScaledVector(_rb, Math.exp(-(((u - 1 + x) * 6) ** 2)) * sin(t * 95) * 0.3 * (1 - x) * far);
    }
    if (!w && R.S.brake > 0 && u > 0 && u < 1) o.addScaledVector(_rb, sin(u * PI) * sin(t * 61 + u * 15) * (0.012 + 0.09 * (R.bkG || 0))); // 급정지: 줄이 팽팽하게 떤다
    if (r === R.S.hook && R.S.tug) o.addScaledVector(_ra, sin(u * PI) * sin(t * 47 + u * 19) * (0.05 + (R.S.yank || 0) * 0.9)); // 팽팽한 떨림
    return o;
  };
  if (d.core)
    for (let i = 0; i < RSEG; i++) {
      at(i / RSEG, _a);
      at((i + 1) / RSEG, _b);
      _b.sub(_a);
      const l = _b.length() || 1e-4;
      const k = slim(_a);
      core.setMatrixAt(i, M4.compose(_a, _rq.setFromUnitVectors(UP, _b.divideScalar(l)), _rs.set(k, l * 1.02, k)));
    }
  const n = Math.min(RMAX, Math.max(1, (reach / d.gap) | 0)),
    st = reach / n / d.gap,
    sl = d.slide && r.L > r.min + 0.1 ? 1 - ((t * 5) % 1) : 0.5;
  for (let i = 0; i < n; i++) {
    const u = (i + sl) / n;
    at(u, _a);
    at(Math.min(1, u + 0.5 / n), _b);
    _b.sub(_a);
    if (_b.lengthSq() < 1e-8) _b.copy(_r1);
    _rq.setFromUnitVectors(UP, _b.normalize());
    let wd = d.taper ? 0.3 + 0.55 * sin(Math.min(1, u * 1.15) * PI) ** 0.6 : 1;
    if (w && ci !== 1) wd *= 1 - w.t * 0.6;
    const k = slim(_a);
    links.setMatrixAt(
      i,
      M4.compose(_a, _rt.setFromAxisAngle(UP, d.turn(i, t)).premultiply(_rq), _rs.set((Number.isFinite(wd) ? wd : 0.45) * k, Math.max(1, st) * Math.max(k, 0.7), k)),
    );
  }
  _rq.setFromUnitVectors(UP, _r1);
  links.count = hold ? 0 : n;
  if (hold) core.visible = false;
  links.instanceMatrix.needsUpdate = core.instanceMatrix.needsUpdate = true;
  at(1, tip.position);
  tip.quaternion.copy(_rq);
  if (fl < 1 || w) tip.quaternion.multiply(_rt.setFromAxisAngle(UP, t * 26)); // 날아가는 갈고리는 돈다
  tip.scale.setScalar((hold ? 0.4 : clamp(reach / 5, 0.25, 1) * (w ? 1 - w.t * 0.5 : 1)) * slim(tip.position)); // 손을 떠나며 펼쳐진다. 1인칭에서 눈앞을 가리지 않게
  if (d.fx && dt > 0)
    for (let i = 0; i < [7, 0, 1, 3, 2][R.ci] * (w && ci === 4 ? 3 : 1); i++) {
      at(Math.random() ** 1.5, _a);
      const hot = R.ci === 0;
      emit(_a, _f.set(rv() * 0.5, hot ? (w && i % 2 ? -2.5 : 1.6 + Math.random() * 1.6) : rv() * 0.4, rv() * 0.5), {
        c: d.fx[(Math.random() * d.fx.length) | 0],
        size: hot ? 0.07 : R.ci === 3 ? 0.12 : 0.16,
        life: hot ? 0.42 : R.ci === 3 ? 0.14 : R.ci === 2 ? 1.3 : 0.7,
        add: 1,
        a: hot ? 0.75 : 0.8,
        drag: 1,
      });
    }
}
export function updateScarf(R, dt) {
  ribbon(R, dt);
  R.drive?.(R, dt);
}
function ribbon(R, dt) {
  const { neck, head, sc, scG, root, ch } = R;
  if (R.tails.length) {
    _a.copy(R.S.v).applyQuaternion(_q.copy(root.quaternion).invert());
    const L = R.tl;
    L.x = damp(L.x, clamp(_a.x * 0.02, -0.5, 0.5), 6, dt);
    L.y = damp(L.y, clamp(-_a.y * 0.025, -0.2, 0.9), 6, dt);
    L.z = damp(L.z, clamp(_a.z * 0.045 - (R.bkG || 0) * 1.5, -0.35, 1.05), R.S.brake > 0 ? 12 : 6, dt); // 옷자락은 몸 기준 바람에 밀린다. 급정지하면 관성으로 앞으로 쏠린다
    // 뒤로 간 허벅지와 접힌 정강이의 발끝이 자락을 뚫지 않게 들어 올린다. 바로 들리고 천천히 내려온다
    let lb = 0;
    for (const s of 'LR') {
      const { ['hip' + s]: h, ['kn' + s]: k, ['an' + s]: a } = R.J,
        t = h.rotation.x,
        u = t + k.rotation.x;
      lb = Math.max(lb, t * 0.55, Math.atan2(-k.position.y * sin(t) - a.position.y * sin(u), Math.max(0.25, -k.position.y * cos(t) - a.position.y * cos(u))) * 0.8);
    }
    lb = L.k = Math.max(lb, damp(L.k || 0, lb, 7, dt));
    const lf = Math.max(0, -R.J.hipL.rotation.x, -R.J.hipR.rotation.x);
    R.tails.forEach(({ g, side }, i) => {
      const f = sin(R.clock * (7 + i) + i * 2) * Math.min(0.09, 0.012 + R.S.v.length() * 0.003);
      if (!side) g.rotation.set(Math.max(L.z + L.y * 0.6, lb) + f, 0, f * 0.5);
      else if (side === 2) g.rotation.x = Math.min(L.z * 0.4, -lf * 0.8) + f;
      else g.rotation.set(L.z * 0.7 + f, 0, side * (0.06 + Math.max(0, L.y) * 0.7 + Math.abs(L.z) * 0.12) + L.x * 0.4);
    });
  }
  for (const g of R.wings) {
    R.wing = damp(R.wing, R.S.glide ? 1 : 0, 5, dt);
    g.scale.set(lerp(0.16, 1, R.wing), lerp(0.75, 1, R.wing), 1);
  }
  if (!ch.ribbon) return;
  ch.ribbon === 'head' ? head.localToWorld(_a.set(0, 0.21, -0.13)) : neck.localToWorld(R.drive ? _a.set(0.092, -0.03, -0.115) : _a.set(0.02, 0.01, -0.075));
  const w = R.clock;
  if (sc[0].p.distanceTo(_a) > 4)
    sc.forEach((q) => {
      q.p.copy(_a);
      q.o.copy(_a);
    });
  const h = Math.min(dt, 0.033);
  (ch.ribbon === 'neck' ? R.J.chest : root).getWorldDirection(_c); // 등 뒤쪽 판정용 정면
  sc.forEach((q, i) => {
    if (!i) {
      q.p.copy(_a);
      return;
    }
    _b.copy(q.p).sub(q.o).multiplyScalar(0.93);
    q.o.copy(q.p);
    q.p.add(_b);
    q.p.y -= 9 * h * h;
    q.p.x += sin(w * 5 + i * 0.8) * 0.9 * h * h * i * 0.5;
    q.p.z += cos(w * 4.2 + i * 0.7) * 0.9 * h * h * i * 0.5;
  });
  for (let k = 0; k < 5; k++)
    for (let i = 1; i < SC; i++) {
      const a = sc[i - 1].p,
        b = sc[i].p;
      _b.copy(b).sub(a);
      const d = _b.length() || 1e-5,
        e = (d - (ch.ribbon === 'head' ? 0.04 : R.drive ? 0.064 : 0.085)) / d;
      if (i > 1) {
        a.addScaledVector(_b, e * 0.5);
        b.addScaledVector(_b, -e * 0.5);
      } else b.addScaledVector(_b, -e);
      _d.copy(b).sub(_a);
      const f = _d.dot(_c) + 0.05 + Math.min(i, 4) * 0.025;
      if (f > 0) b.addScaledVector(_c, -f);
    }
  _x.set(1, 0, 0).applyQuaternion(root.quaternion);
  const at = scG.attributes.position;
  for (let i = 0; i < SR; i++) {
    const t = i / (SR - 1),
      k = t * (SC - 1),
      n = Math.min(k | 0, SC - 2),
      f = k - n,
      p = (m) => sc[clamp(m, 0, SC - 1)].p;
    for (const c of ['x', 'y', 'z']) {
      const [a, b, d, e] = [p(n - 1)[c], p(n)[c], p(n + 1)[c], p(n + 2)[c]]; // 매끈한 곡선으로 잇는다
      _b[c] = b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a)));
      _d[c] = d - b;
    }
    _d.normalize();
    _f.copy(_x).addScaledVector(_d, -_x.dot(_d)).normalize();
    _g.crossVectors(_f, _d);
    const wd = (0.034 + 0.062 * Math.sqrt(t)) * (ch.ribbon === 'head' ? 0.4 : 0.82),
      deep = 0.016 * (1 - 0.45 * t); // 매듭 쪽은 좁고 깊게, 끝은 넓게 펴진다
    for (let j = 0; j < SW; j++) {
      const u = (j / (SW - 1)) * 2 - 1,
        o = deep * sin(u * 5.2 + i * 0.22 - w * 2.4) + 0.012 * t * sin(u * 2.1 + i * 0.5 - w * 5),
        e = t > 0.99 ? -0.05 * RAG[j] : 0;
      at.setXYZ(i * SW + j, _b.x + _f.x * u * wd + _g.x * o + _d.x * e, _b.y + _f.y * u * wd + _g.y * o + _d.y * e, _b.z + _f.z * u * wd + _g.z * o + _d.z * e);
    }
  }
  at.needsUpdate = true;
  scG.computeVertexNormals();
}
const windL = streaks(90, [40, 26, 40], 0.012);
export function updateWind() {
  const sp = S.v.length();
  windL.u.a.value = clamp((sp - 20) / 40, 0, 0.3) + (S.boost ? 0.12 : 0);
  if ((windL.m.visible = sp > 20)) windL.u.d.value.copy(S.v).multiplyScalar(0.14);
}
