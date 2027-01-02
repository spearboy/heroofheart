// 적의 종류 표, 공격 표, 종류마다 다른 몸짓, 화염병. 판단은 foes.js
import * as THREE from 'three';
import { HH, S, UP, V, clamp, cos, sin } from './core.js';
import { set } from './people.js';
import { hurt } from './combat.js';
import { K, emit, fire, flash, rv, spark, star, surface } from './fx.js';
import { turn } from './geo.js';
import { tele } from './raid.js';
import { shock } from './impact.js';
import { scene } from './view.js';
import { sfx } from './audio.js';

/* 종류. 번호는 통신과 저장에 쓰므로 뒤에만 더한다.
   hp 체력, run 뛰는 빠르기, near 때릴 때 들어서는 거리(없으면 1m), side 둘러싸는 거리, far [가까운, 먼] 쏘는 적이 지키는 거리, heavy 평타에 밀리지 않음, mv 공격 번호, xp 경험치, min 나오기 시작하는 사건 레벨, w 나올 비중 */
export const FOE = [
  { ko: '돌격수', hp: 90, run: 5.2, side: 3.6, mv: [0, 1, 2, 19], xp: 6, min: 0, w: 3 },
  { ko: '총잡이', hp: 70, run: 4.3, near: 1.3, side: 9, far: [8, 17], mv: [3, 4], xp: 7, min: 0, w: 2 },
  { ko: '파괴자', hp: 260, run: 3.7, near: 1.1, side: 3.8, heavy: 1, mv: [5, 6, 7], xp: 16, min: 2, w: 1 },
  { ko: '방패병', hp: 110, run: 4.2, side: 2.8, mv: [8, 9], xp: 9, min: 1.4, w: 1.6 },
  { ko: '칼잡이', hp: 76, run: 6.8, side: 4.8, mv: [10, 11, 19], xp: 8, min: 0, w: 1.6 },
  { ko: '투척병', hp: 66, run: 4.4, side: 10, far: [8, 15], mv: [12, 4], xp: 8, min: 1.7, w: 1.1 },
  { ko: '저격수', hp: 58, run: 4.4, side: 26, far: [19, 36], mv: [13, 4], xp: 9, min: 2.4, w: 0.8 },
  { ko: '행동대장', hp: 330, run: 4.6, side: 4.6, heavy: 1, mv: [17, 16, 15], xp: 30, min: 1.7, w: 0 },
];
/* 공격. w 예고가 끝나는 때(초), hit 맞는 때(없으면 w), e 끝, r 닿는 거리, f 앞쪽 각도(코사인), d 피해, kb 밀침, to·min 시작하는 거리,
   go·gt 달려드는 빠르기와 시간, red 평타로 끊을 수 없고 바닥에 표시가 뜸, shots 쏘는 수, p [예고, 타격, 둘째 타격] 몸짓
   몸짓: [허리, 왼팔 앞뒤·벌림·팔꿈치, 오른팔 앞뒤·벌림·팔꿈치, 비틀기, 왼다리, 오른다리, 왼무릎, 오른무릎]. 다리를 빼면 걷던 그대로 */
export const MOVE = [
  { ko: '휘두르기', w: 0.52, e: 1, r: 2.2, f: 0.35, d: 9, kb: 4, to: 1.9, p: [[-0.18, -0.5, 0.1, -1.4, -2.7, -0.3, -1.2, -0.45], [0.35, -0.5, 0.1, -1, -0.9, 0.35, -0.15, 0.45, -0.5, 0.1, 0.5, 0.1]] },
  { ko: '내려찍기', w: 0.85, e: 1.5, r: 2.5, f: 0.5, d: 15, kb: 8, to: 2.1, red: 1, p: [[-0.28, -2.75, 0.2, -0.9, -2.85, -0.2, -0.9, 0], [0.62, -0.8, -0.15, -0.2, -0.8, 0.15, -0.2, 0, -0.8, 0.25, 0.8, 0.25]] },
  { ko: '달려들기', w: 0.5, e: 1.25, r: 1.9, f: 0.1, d: 11, kb: 7, min: 3, to: 6, go: 11, gt: 0.42, p: [[0.42, -0.5, 0.3, -1.5, 0.7, -0.4, -1.3, -0.6, -0.8, -0.2, 1.1, 0.9], [0.35, 0.4, 0.4, -0.9, -1.35, 0.3, -0.2, 0.55, -0.95, 0.5, 0.9, 0.3]] },
  { ko: '점사', w: 0.85, e: 1.35, shots: 3, gap: 0.13, d: 6, v: 44, min: 5, to: 32 },
  { ko: '개머리판', w: 0.42, e: 0.9, r: 1.9, f: 0.3, d: 6, kb: 11, to: 1.8, p: [[-0.1, -1.1, -0.4, -1.5, -0.9, 0.3, -2, -0.55], [0.32, -1.5, -0.3, -0.5, -1.5, 0.2, -0.6, 0.5, -0.6, 0.2, 0.6, 0.1]] },
  { ko: '망치 내려찍기', w: 0.95, e: 1.75, r: 3.1, f: -0.2, d: 19, kb: 11, to: 2.5, red: 1, slam: 1, p: [[-0.3, -2.8, 0.2, -0.7, -2.9, -0.2, -0.7, 0], [0.75, -0.9, -0.1, -0.15, -0.9, 0.1, -0.15, 0, -0.9, 0.2, 1, 0.3]] },
  { ko: '망치 휩쓸기', w: 0.75, e: 1.45, r: 3.4, f: 0, d: 14, kb: 14, to: 2.9, red: 1, p: [[0.1, -1, -0.6, -0.5, -0.8, -1.3, -0.4, -1], [0.28, -1.2, 0.7, -0.3, -1.3, 0.8, -0.2, 1, -0.6, 0.3, 0.6, 0.2]] },
  { ko: '돌진', w: 1, e: 2.2, r: 1.9, f: 0, d: 20, kb: 14, min: 4.5, to: 11, go: 12.5, gt: 0.85, red: 1, p: [[0.5, -0.9, 0.5, -1.5, -0.9, -0.5, -1.5, 0, -0.8, 0.2, 1.2, 0.8], [0.62, -1.3, 0.2, -1.2, -1.3, -0.2, -1.2, 0]] },
  { ko: '방패 밀치기', w: 0.5, e: 1.15, r: 2.2, f: 0.4, d: 7, kb: 12, to: 2, go: 5, gt: 0.16, p: [[0.05, -0.5, 0.1, -1.7, 0.2, -0.4, -1.2, 0.4, -0.5, -0.1, 0.8, 0.6], [0.3, -1.5, -0.1, -0.45, 0.4, -0.3, -1, -0.45, -0.7, 0.3, 0.7, 0.2]] },
  { ko: '곤봉', w: 0.58, e: 1.15, r: 2.1, f: 0.35, d: 9, kb: 4, to: 1.9, p: [[-0.1, -0.7, 0.5, -1.2, -2.6, -0.4, -1.2, -0.5], [0.35, -0.3, 0.6, -1.2, -0.9, 0.3, -0.15, 0.5, -0.5, 0.1, 0.5, 0.1]] },
  { ko: '연속 베기', w: 0.42, hit: [0.42, 0.68, 1], e: 1.4, r: 2, f: 0.2, d: 6, kb: 2, to: 2.2, go: 4.5, gt: 0.6, p: [[0.35, -0.9, 0.9, -1.3, -1.2, -1.1, -1.2, -0.7, -0.6, 0, 0.8, 0.5], [0.4, 0.2, 0.7, -1.1, -1.35, 0.6, -0.15, 0.7, -0.9, 0.4, 0.8, 0.3], [0.4, -1.35, -0.6, -0.15, 0.2, -0.7, -1.1, -0.7, 0.3, -0.9, 0.3, 0.8]] },
  { ko: '파고들어 찌르기', w: 0.48, e: 1.05, r: 1.8, f: 0.1, d: 12, kb: 4, min: 2.8, to: 7, go: 16, gt: 0.32, p: [[0.55, -0.7, 0.6, -1.7, 0.8, -0.3, -1.7, -0.7, -1.1, 0.1, 1.4, 1], [0.45, 0.5, 0.6, -0.8, -1.6, 0.05, -0.05, 0.6, -1.1, 0.7, 0.9, 0.2]] },
  { ko: '화염병', w: 0.7, e: 1.2, d: 4, min: 4, to: 19, toss: 1, p: [[-0.2, -1.4, 0.2, -0.2, -2.6, -0.4, -1.5, -0.45, -0.4, 0.2, 0.3, 0.3], [0.32, 0.2, 0.4, -0.8, -1, 0.1, -0.1, 0.45, -0.5, 0.2, 0.5, 0.2]] },
  { ko: '저격', w: 1.3, e: 1.75, shots: 1, d: 21, v: 88, min: 9, to: 60, lock: 0.32 },
  { ko: '독려', w: 1.1, e: 1.6, rally: 1, p: [[-0.12, 0.3, 0.5, -1.7, -2.9, -0.15, -0.2, 0.15], [-0.05, 0.3, 0.5, -1.7, -2.4, -0.15, -0.35, -0.15]] },
  { ko: '난사', w: 0.9, e: 1.7, shots: 5, gap: 0.1, d: 7, v: 40, fan: 0.13, min: 5, to: 20 },
  { ko: '도약', w: 0.65, hit: [1.32], e: 2, r: 3.2, f: -1, d: 21, kb: 12, min: 4, to: 12, red: 1, leap: 1, slam: 1, p: [[0.55, -0.7, 0.4, -1.3, -0.7, -0.4, -1.3, 0, -1.2, -1.2, 2, 2], [0.7, -0.8, 0.5, -0.8, -0.7, 0.1, -0.1, 0, -1.2, 0.1, 1.5, 0.9]] },
  { ko: '지팡이 연타', w: 0.55, hit: [0.55, 1], e: 1.5, r: 2.4, f: 0.2, d: 11, kb: 6, to: 2.2, go: 3, gt: 0.5, p: [[-0.15, -0.2, 0.5, -1, -2.6, -0.4, -1.3, -0.6], [0.3, 0.2, 0.6, -0.9, -0.9, 0.5, -0.15, 0.6, -0.7, 0.2, 0.7, 0.2], [0.3, 0.2, 0.6, -0.9, -1.3, -0.8, -0.2, -0.7, 0.2, -0.7, 0.2, 0.7]] },
  { ko: '맞받아치기', w: 0.42, e: 0.85, r: 2.3, f: 0.2, d: 10, kb: 6, go: 4, gt: 0.15, p: [[0.1, -1.4, -0.4, -1.6, -1, -1.1, -1, -0.8], [0.38, 0.2, 0.5, -0.9, -1.2, 0.5, -0.15, 0.7, -0.7, 0.2, 0.7, 0.2]] },
  { ko: '던지기', w: 0.65, e: 1.15, d: 6, min: 0, to: 30, stone: 1, p: [[-0.2, -1.4, 0.2, -0.3, -2.7, -0.4, -1.5, -0.45], [0.32, 0.2, 0.4, -0.8, -1, 0.1, -0.1, 0.45, -0.5, 0.2, 0.5, 0.2]] },
];
export const COUNTER = 18,
  RALLY = 14,
  hits = (m) => (m.hit ||= [m.w]);
const AT = [0, 3, 4, 5, 6, 7, 8, 13, 9, 10, 11, 12],
  put = (T, L) => L.forEach((x, i) => (T[AT[i]] = x)),
  // 자세의 좌우를 뒤집는다
  flip = (T) => {
    for (const [a, b] of [[3, 6], [5, 8], [9, 10], [11, 12]]) [T[a], T[b]] = [T[b], T[a]];
    [T[4], T[7]] = [-T[7], -T[4]];
    T[2] *= -1;
    T[13] *= -1;
    T[14] *= -1;
  };
// 서 있거나 천천히 움직일 때의 자세. 종류마다 멀리서도 다르게 보인다
const STAND = [
  [0.06, -0.5, 0.05, -1.4, -0.6, -0.1, -1.3, 0],
  [0.05, -1, -0.35, -0.9, -0.85, 0.25, -0.9, 0],
  [0.12, -0.95, -0.45, -0.75, -0.45, 0.25, -1.05, 0.1],
  [0.12, -0.95, -0.15, -1, 0.25, -0.35, -1.5, 0.1, -0.45, -0.05, 0.75, 0.55],
  [0.38, -0.75, 0.45, -1.35, -0.6, -0.5, -1.45, 0, -0.75, -0.25, 1.1, 0.8],
  [0.08, -0.3, 0.35, -0.9, -0.35, -0.3, -1.75, 0],
  [0.05, -1, -0.4, -0.75, -0.7, 0.2, -1.15, 0],
  [-0.04, 0.1, 0.22, -0.6, -0.3, -0.18, -2.05, 0],
];
export function stand(f, slow) {
  const L = STAND[f.r.type];
  put(f.T, slow ? L : L.slice(0, 8)); // 움직일 때는 다리를 걸음에 맡긴다
  if (f.bare && f.r.type === 3) (f.T[3] = -0.7), (f.T[5] = -1.4);
  if (f.hp < f.max * 0.3) {
    // 얼마 남지 않은 몸: 격분한 앞줄은 어깨로 숨을 몰아쉬고, 나머지는 옆구리를 감싸 쥔 채 비틀거린다. 체력과 격분은 모든 화면이 아는 값이다
    const T = f.T,
      b = sin(f.t * (f.rage ? 9 : 5) + f.fi);
    T[0] += f.rage ? 0.18 + b * 0.04 : 0.28 + b * 0.025;
    T[1] = f.rage ? -0.12 : 0.3;
    if (!f.rage) {
      T[3] = -0.35;
      T[4] = -0.55;
      T[5] = -1.9;
      T[14] = sin(f.t * 2.3 + f.fi) * 0.1;
    }
  }
}
/* 공격, 막기, 피하기, 맞음의 자세. 방장과 참가자가 같은 함수로 그린다 */
export function posed(f) {
  const { T, t, st } = f,
    m = MOVE[f.mv] || MOVE[0];
  f.kr = 22;
  if (st === 'swing') {
    const h = hits(m),
      n = h.filter((x) => t >= x - 0.05).length,
      [a, b, c] = m.p;
    if (m.leap && t > m.w && t < h[0] - 0.08) set(T, -0.15, 0.2, 0, -2.6, 0.3, -0.9, -2.8, -0.3, -0.9, -1.2, -0.5, 1.7, 1.2);
    else if (!n) put(T, a);
    else if (t < m.e - 0.15) put(T, (c && n % 2 === 0 ? c : b).slice(0, m.go > 9 && t < m.w + m.gt && !m.p[1][8] ? 8 : 12));
  } else if (st === 'aim') {
    if (f.mv === 13) set(T, 0.12, 0.05, -0.1, -1.3, -0.5, -0.5, -1.5, 0.1, -0.1, -1.55, 0.15, 1.55, 1.75, -0.3); // 무릎쏴
    else if (f.mv === 15) set(T, -0.03, 0, 0.1, -1.55, 0.05 + sin(t * 40) * 0.04, -0.06, 0.15, -0.3, -0.5, -0.35, 0.2, 0.4, 0.1, 0.25);
    else set(T, 0.05, 0, 0, -1.35, -0.5, -0.55, -1.5, 0.1, -0.08, -0.35, 0.2, 0.35, 0.1, -0.3);
  } else if (st === 'block') set(T, 0.05, 0, 0, f.r.type === 3 && !f.bare ? -1.2 : -1.5, f.r.type === 3 ? -0.15 : -0.5, f.r.type === 3 ? -0.75 : -1.7, -1.6, 0.5, -1.6, -0.6, 0.15, 0.9, 0.5);
  else if (st === 'dodge') set(T, 0.35, 0.1, 0, -0.7, 0.8, -1.3, -0.7, -0.8, -1.3, -0.9, -0.3, 1.3, 1, 0, 0.12);
  else if (st === 'stun') {
    f.kr = 24;
    // 맞은 쪽으로 꺾인다. 밀려나는 방향을 몸 기준으로 보아 뒤로 젖히거나(맞을 때마다 좌우가 바뀐다) 앞으로 고꾸라지거나 옆으로 휜다. 모든 화면이 가진 값(속도, 체력)만 쓴다
    if (t < 0.1) {
      const a = f.v.x * sin(f.yaw) + f.v.z * cos(f.yaw),
        b = f.v.x * cos(f.yaw) - f.v.z * sin(f.yaw);
      f.hk = a > 1.2 && a > Math.abs(b) ? 2 : Math.abs(b) > 1.2 && Math.abs(b) > -a ? (b > 0 ? 3 : 4) : Math.round(f.hp) & 1;
      f.hw = clamp((Math.hypot(a, b) * Math.exp(4 * t)) / 3.4, 0.55, 1.5); // 밀려난 빠르기가 곧 맞은 세기다. 굳은 동안 초당 e⁴ 배로 줄어드는 만큼(foes.js 의 stun) 되돌려 잰다
    }
    if (f.hk === 2) set(T, 0.55, 0.4, 0, 0.7, 0.5, -0.5, 0.5, -0.6, -0.7, -0.75, 0.3, 0.9, 0.15, 0.15, 0, 0.12);
    else if (f.hk > 2) set(T, 0.1, -0.1, -0.35, -0.2, 1.1, -0.5, -0.6, -0.3, -1.2, -0.2, 0.15, 0.35, 0.5, 0.3, 0, 0.2);
    else set(T, -0.25, -0.3, 0.3, -0.5, 0.7, -0.9, -0.3, -0.8, -0.9, -0.35, 0.25, 0.6, 0.25, -0.3, 0, 0.1);
    if (f.hk === 1 || f.hk === 4) flip(T);
    // 세게 맞을수록 크게 꺾인다. 밀려나는 동안에는 미끄러지지 않고 발을 번갈아 디디며 버틴다
    const w = f.hw || 1,
      sp = Math.hypot(f.v.x, f.v.z),
      s = sp > 0.8 ? sin(t * 19) * Math.min(0.45, sp * 0.13) : 0;
    for (const i of [0, 1, 2, 13]) T[i] *= w;
    T[9] += s;
    T[10] -= s;
    T[11] += Math.max(0, s) * 1.3;
    T[12] += Math.max(0, -s) * 1.3;
    if (t < 0.02) for (let i = 0; i < 17; i++) f.C[i] += (T[i] - f.C[i]) * 0.5; // 맞는 순간 절반은 바로 꺾인다. 멈칫하는 동안 맞은 모습이 보인다
  }
}

/* ───── 화염병: 포물선으로 날아가 바닥에 불을 남긴다. 모든 화면이 같은 값으로 그리고, 피해는 각자 제 몸만 잰다 ───── */
export const fires = []; // { a 던진 자리, p 떨어질 자리, T 나는 시간, t 떨어진 뒤 초(음수면 나는 중), r, d }
export const BURN = 4.5;
const MAXB = 8,
  _v = V(),
  _w = V(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler();
let botM;
export function initFires() {
  botM = new THREE.InstancedMesh(turn('#5f7d3a', [[-0.11, 0], [-0.11, 0.045], [0.03, 0.045], [0.07, 0.016], [0.13, 0.016], [0.13, 0]], 1, 1, 9), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25 }), MAXB);
  botM.frustumCulled = false;
  botM.count = 0;
  scene.add(botM);
}
export function lob(a, p, T, r, d) {
  if (fires.length >= 16) fires.shift();
  fires.push({ a, p, T, t: -T, r, d, n: 0 });
}
export function updateFires(dt) {
  let n = 0;
  for (let i = fires.length; i--; ) {
    const q = fires[i],
      was = q.t;
    q.t += dt;
    if (q.t > BURN) {
      fires.splice(i, 1);
      continue;
    }
    const near = q.p.distanceTo(S.p) < 90;
    if (q.t < 0) {
      const u = 1 + q.t / q.T,
        g = 5 * q.T * q.T; // 중력 10
      _v.lerpVectors(q.a, q.p, u).y += 4 * g * u * (1 - u) * 0.25;
      tele(0, q.p.x, q.p.y + 0.06, q.p.z, 0, q.r, 0, u, 0xff8a2a);
      if (n < MAXB) botM.setMatrixAt(n++, _m.compose(_v, _q.setFromEuler(_e.set(u * 14, 0, u * 5)), _w.setScalar(1.25)));
      if (near) emit(_v, _w.set(rv() * 0.4, 0.8, rv() * 0.4), { k: K.flame, c: 0xff8a2a, size: 0.22, life: 0.25, drag: 1, a: 0.9 });
      continue;
    }
    if (was < 0) {
      sfx('glass', q.p);
      sfx('ignite', q.p);
      fire(q.p, 16, 3.2, 0.7, 2.6);
      flash(q.p, 0xff8a3a, 1.1);
      shock(q.p, UP, 0.25, false);
      surface(K.mark, _v.copy(q.p).setY(q.p.y + 0.02), { size: q.r * 1.05, c: 0xff6a1a, x: UP, life: BURN + 1 });
    }
    const left = BURN - q.t;
    tele(0, q.p.x, q.p.y + 0.06, q.p.z, 0, q.r, 0, 2, 0xff8a2a); // 테두리만 남겨 어디까지 뜨거운지 보인다
    if (near)
      for (let k = dt * 34 * Math.min(1, left); k > 0; k--) {
        if (Math.random() > k) break;
        const g = Math.random() * 6.3,
          l = Math.sqrt(Math.random()) * q.r;
        fire(_v.set(q.p.x + sin(g) * l, q.p.y + 0.08, q.p.z + cos(g) * l), 1, 0.3, 0.45 + Math.random() * 0.45, 1.9);
      }
    flash(q.p, 0xff7a2a, 0.35 * Math.min(1, left));
    if ((q.n -= dt) <= 0 && left > 0.3 && Math.hypot(S.p.x - q.p.x, S.p.z - q.p.z) < q.r && Math.abs(S.p.y - HH - q.p.y) < 1.2) {
      q.n = 0.5;
      hurt(q.d, null, { iv: 0.05 });
    }
  }
  botM.count = n;
  botM.instanceMatrix.needsUpdate = true;
}
/* 손에 든 화염병의 심지, 예고 번쩍임 */
export function wick(f, dt) {
  if (Math.random() < dt * 22) emit(f.J.elR.localToWorld(_v.set(0, -0.3, 0.2)), _w.set(rv() * 0.2, 0.7, rv() * 0.2), { k: K.flame, c: 0xff8a2a, size: 0.13, life: 0.3, drag: 1, a: 0.9 });
}
export function glint(f) {
  const m = MOVE[f.mv];
  if (!m || f.st === 'aim') return;
  const p = f.J[f.mv === 8 ? 'elL' : 'elR'].localToWorld(V(0, -0.3, 0.3));
  star(p, m.red ? 0.75 : 0.42, m.red ? 0xff3a20 : f.mv === COUNTER ? 0xffffff : 0xffd27a, m.red ? 0.3 : 0.2);
  if (m.red || m.rally) sfx('warn', f.p, 0.45, m.rally ? 0.8 : 1.5);
}
// 막힘: 방패나 무기에서 불똥이 튄다
export function clang(f, x, z) {
  const p = V(f.p.x + sin(f.yaw) * 0.5, f.p.y + 1.15, f.p.z + cos(f.yaw) * 0.5);
  spark(p, 9, 4.5, _w.set(-x, 0.4, -z).multiplyScalar(6), 0xffe0a0);
  star(p, 0.5, 0xffe6b0, 0.09);
  sfx('clank', p, 1.2);
}
export const muzzle = (f, left) => V(f.p.x + sin(f.yaw + (left ? 0.25 : 0)) * 0.85, f.p.y + (f.mv === 13 ? 0.85 : 1.32) * f.r.h, f.p.z + cos(f.yaw + (left ? 0.25 : 0)) * 0.85);
export const calmDown = () => (fires.length = 0);
export const reachOf = (m) => m.r + (m.go || 0) * (m.gt || 0) * 0.75;
