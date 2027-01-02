// 1인칭: 눈의 자리와 두 손. 상황마다 손의 목표를 고르고 용수철로 잇는다. 3인칭과 다른 참가자의 화면에는 쓰지 않는다
import { Euler, Matrix4 } from 'three';
import { CALM, G, PI, Q, R as RAD, S as ME, V, cam, clamp, cos, damp, lerp, sin, wrap } from './core.js';
import { _t, armIK } from './motion.js';
import { spring } from './poseMove.js';
import { CAST } from './poseFight.js';
import { ROPES } from './rig.js';
import { camera } from './view.js';
import { cast } from './rays.js';
import { emit, spark, star } from './fx.js';
import { eye } from './loop.js';

const _p = V(), // 눈
  _q = V(),
  _s = V(),
  _r = V(), // 카메라의 오른쪽, 위, 앞
  _u = V(),
  _f = V(),
  _cq = Q(),
  _wq = Q(),
  _tq = Q(),
  _e = new Euler(),
  ID = Q(),
  X1 = V(1, 0, 0),
  Y1 = V(0, 1, 0),
  Z1 = V(0, 0, 1),
  HAND = Q().setFromRotationMatrix(new Matrix4().makeBasis(V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0))), // 악수하듯 앞으로 내민 손
  NEAR = 0.88, // 손을 눈 쪽으로 당겨 크게 보이게 하는 비율. 화면 속 자리는 그대로다
  ease = (x) => ((x = clamp(x, 0, 1)), x * x * (3 - 2 * x)),
  bell = (u) => (u <= 0 || u >= 1 ? 0 : ease(Math.min(u * 5, (1 - u) * 4)));

/* ───── 눈 ───── */
// 손이 카메라보다 한 프레임 늦지 않게 카메라와 손이 같은 계산을 쓴다
export const fpLook = { x: 0, z: 0, low: 0, sit: 0 };
export const fpEye = (o) =>
  o.set(eye.x + sin(cam.yaw) * 0.2, Math.max(eye.y + 0.74 - fpLook.sit - (ME.duck || 0) - fpLook.low, ME.sink > 0 ? -9 : 0.2), eye.z + cos(cam.yaw) * 0.2);
export function look(R, dt) {
  const S = ME,
    hp = clamp((0.4 - S.hp / (S.hpMax || 1)) / 0.4, 0, 1);
  let x = 0,
    z = 0,
    low = 0;
  if (S.down > 0) {
    const b = ease((R.downT - 0.15) / 0.6);
    low = 1.45 * b;
    z = 1.15 * b * (R.ci % 2 ? -1 : 1);
    x = -0.2 * b;
  } else if (S.sink > 0) {
    low = 0.3;
    x = -0.5;
    z = sin(R.clock * 5) * 0.22;
  } else if (S.gasp > 0) {
    const k = ease(S.gasp / 1.4),
      b = sin(R.clock * (S.gasp > 1.5 ? 8.5 : 6));
    low = 0.85 * k - b * 0.035 * k;
    x = 0.75 * k + b * 0.05 * k;
  } else if (S.roll > 0) {
    const k = sin((1 - S.roll / 0.42) * PI);
    low = [0.75, 0.35, 0.2, 0.7, -0.12][R.ci] * k;
    z = [0, 0.1, 0.3, -0.15, 0.08][R.ci] * k;
  } else if (S.flin > 0) {
    x = -S.flin * 0.45 * cos(S.hurtYaw || 0);
    z = S.flin * 0.6 * sin(S.hurtYaw || 0);
  } else if (S.wall) z = side(S) * 0.16; // 벽 반대쪽으로 기울인다
  if (S.ground) z += sin(S.phase) * 0.035 * hp * R.runW;
  const I = R.in;
  if (I && S.ground && !(S.down > 0) && !(S.gasp > 0)) {
    // 몸 상태(poseMove.js statePose): 숨을 고르면 눈이 내려가 땅을 보고 숨에 맞춰 끄덕인다. 옥상에 쪼그려 앉은 카젠도 낮다
    const cb = I.cb || 0;
    low += [0.3, 0.05, -0.02, 0.36, 0.03][R.ci] * cb + (R.ci === 3 ? 0.5 * (I.ov || 0) : 0);
    x += [0.3, 0.06, -0.14, 0.12, 0.1][R.ci] * cb + (CALM ? 0 : sin(I.bph || 0) * 0.014 * (I.puff || 0));
  }
  fpLook.x = damp(fpLook.x, x, 9, dt);
  fpLook.z = damp(fpLook.z, z, 9, dt);
  fpLook.low = damp(fpLook.low, low, S.roll > 0 ? 20 : 9, dt);
  fpLook.sit = damp(fpLook.sit, S.land * 0.35 + (S.jc || 0) * 0.22, 22, dt); // 착지와 도약에서 눈높이가 한 프레임에 튀지 않게
}
// 벽이 오른쪽이면 +1
const side = (S) => (S.wall.n.x * -cos(cam.yaw) + S.wall.n.z * sin(cam.yaw) < 0 ? 1 : -1);

/* ───── 손의 자세 ─────
   [바깥, 위, 앞(m), 손끝 들기, 안쪽으로 돌리기, 엎기(rad), 쥠, 검지, 어깨 내밀기]. 카메라 기준이고 두 손 모두 제 쪽 바깥이 양수다.
   엎기 0 은 악수하는 손, 1.5 는 손바닥이 아래, -1.5 는 위. 손끝을 1.4 들고 엎으면 손바닥이 앞을 본다. 검지를 빼면 쥠과 같다 */
// 숨을 고를 때 [오른손, 왼손]: 애셔는 한 손으로 무릎을 짚고, 제피라는 허리에 얹고(화면 밖), 카젠은 두 무릎을 짚고, 셀레인은 왼손을 가슴에 얹는다
const KNEE = [0.18, -0.3, 0.43, -0.45, 0.1, 1.45, 0.22],
  HIP = [0.36, -0.42, 0.16, -0.3, 0.6, 1.2, 0.5],
  PANT = [[KNEE, [0.3, -0.37, 0.3, -0.5, 0, 0.4, 0.45]], [], [HIP, HIP], [KNEE, KNEE], [null, [0.03, -0.27, 0.2, 0.5, 1.2, 0.2, 0.1]]],
  // 추울 때: 엇갈려 낀 팔뚝, 입 앞에 모은 두 손(카젠)
  CROSS = [
    [-0.03, -0.25, 0.3, 0.1, 1.2, 1.3, 0.6],
    [-0.05, -0.29, 0.28, 0.1, 1.2, 1.3, 0.6],
  ],
  BLOW = [0.03, -0.11, 0.25, 0.9, 0.5, 0.2, 0.55],
  // 높은 곳에서: 팔짱(애셔), 허리에 얹은 주먹(카르돈), 왼손만 허리(제피라), 무릎에 걸친 팔(카젠), 뒷짐(셀레인)
  OVER = [CROSS, [HIP, HIP], [null, HIP], [KNEE, KNEE], [HIP, HIP]];
const at = (a, i) => a[i] ?? (i === 7 ? a[6] : 0),
  mix = (a, b, w) => Array.from({ length: 9 }, (_, i) => lerp(at(a, i), at(b, i), w)),
  add = (a, ...d) => mix(a, a, 0).map((x, i) => x + (d[i] || 0));
// 영웅마다 [오른손, 왼손]. rest 서기, run 달리기(a 팔짓 크기), guard 싸울 자세, jc 점프 모으기, land 착지
const HERO = [
  {
    // 애셔: 사슬을 감아쥔 손
    rest: [[0.23, -0.25, 0.42, 0.2, 0.12, 1, 0.55, 0.4], [0.2, -0.24, 0.44, 0.25, 0.2, 0.8, 0.65, 0.5]],
    run: [[0.21, -0.22, 0.4, 0.35, 0.4, 0.5, 0.85], [0.2, -0.22, 0.4, 0.35, 0.4, 0.5, 0.85]],
    a: 1,
    guard: [[0.26, -0.18, 0.35, 0.55, 0.2, 0.5, 1], [0.16, -0.19, 0.46, 0.4, 0.4, 0.7, 1]],
    jc: [[0.3, -0.22, 0.35, 0.3, 0.1, 0.5, 1], [0.13, -0.23, 0.44, 0.2, 0.5, 0.9, 1]],
    land: [[0.07, -0.26, 0.45, -0.5, 0.2, 1.5, 0.05], [0.33, -0.17, 0.4, 0.5, -0.3, 1.2, 0.5]],
  },
  {
    // 카르돈: 무거운 주먹. 오른팔의 총열이 위로 온다
    rest: [[0.26, -0.26, 0.41, 0.08, 0.15, 1.15, 0.85], [0.24, -0.25, 0.42, 0.15, 0.25, 1.2, 0.6]],
    run: [[0.24, -0.23, 0.4, 0.3, 0.3, 0.8, 1], [0.22, -0.23, 0.4, 0.3, 0.35, 0.8, 1]],
    a: 0.75,
    guard: [[0.18, -0.17, 0.37, 0.7, 0.35, 0.4, 1], [0.17, -0.17, 0.43, 0.7, 0.35, 0.4, 1]],
    jc: [[0.27, -0.22, 0.38, 0.5, -0.1, 1.55, 0.15], [0.27, -0.22, 0.38, 0.5, -0.1, 1.55, 0.15]],
    land: [[0.15, -0.26, 0.43, -0.3, 0.2, 1.4, 1], [0.2, -0.24, 0.42, -0.2, 0.2, 1.4, 1]],
  },
  {
    // 제피라: 손끝까지 편 곡예사
    rest: [[0.26, -0.23, 0.42, 0.35, 0.1, 1.3, 0.18, 0.06], [0.2, -0.22, 0.46, 0.3, 0.3, 1.2, 0.22, 0.08]],
    run: [[0.3, -0.21, 0.42, 0.35, 0, 1.2, 0.14, 0.05], [0.28, -0.21, 0.42, 0.35, 0, 1.2, 0.14, 0.05]],
    a: 0.6,
    guard: [[0.32, -0.15, 0.37, 0.8, -0.1, 1, 0.14, 0.03], [0.18, -0.16, 0.47, 0.6, 0.3, 1.1, 0.16, 0.04]],
    jc: [[0.36, -0.2, 0.37, 0.1, -0.4, 1.5, 0.05], [0.36, -0.2, 0.37, 0.1, -0.4, 1.5, 0.05]],
    land: [[0.35, -0.17, 0.4, 0.3, -0.4, 1.4, 0.1], [0.35, -0.17, 0.4, 0.3, -0.4, 1.4, 0.1]],
  },
  {
    // 카젠: 가만있지 못하는 손. 달릴 때는 손날을 세운다
    rest: [[0.21, -0.24, 0.41, 0.35, 0.3, 0.7, 0.7], [0.19, -0.23, 0.43, 0.4, 0.35, 0.7, 0.75]],
    run: [[0.23, -0.24, 0.42, 0.35, 0.2, 0.15, 0.12], [0.23, -0.24, 0.42, 0.35, 0.2, 0.15, 0.12]],
    a: 1.1,
    guard: [[0.16, -0.17, 0.35, 0.75, 0.35, 0.4, 1], [0.14, -0.16, 0.43, 0.7, 0.4, 0.4, 1]],
    jc: [[0.17, -0.23, 0.43, 0.3, 0.4, 0.6, 1], [0.3, -0.24, 0.36, 0.1, 0, 0.8, 0.7]],
    land: [[0.1, -0.27, 0.44, -0.4, 0.1, 1.5, 0.08], [0.33, -0.16, 0.39, 0.6, -0.3, 1, 0.3]],
  },
  {
    // 셀레인: 별을 다루는 편 손. 왼손바닥은 위를 본다
    rest: [[0.24, -0.24, 0.42, 0.2, 0.25, 1.2, 0.3, 0.12], [0.19, -0.25, 0.42, 0.1, 0.2, -1.1, 0.25, 0.12]],
    run: [[0.28, -0.23, 0.42, 0.15, 0, 1.4, 0.18, 0.06], [0.26, -0.22, 0.43, 0.2, 0, 1.3, 0.18, 0.06]],
    a: 0.4,
    guard: [[0.25, -0.19, 0.37, 0.9, 0.1, 1.2, 0.16, 0.04], [0.19, -0.18, 0.47, 0.85, 0.1, 1.3, 0.1, 0.03]],
    jc: [[0.11, -0.22, 0.42, 0.35, 0.2, 0.15, 0.3, 0.2], [0.11, -0.22, 0.42, 0.35, 0.2, 0.15, 0.3, 0.2]],
    land: [[0.32, -0.16, 0.4, 0.5, -0.3, 1.3, 0.1], [0.12, -0.24, 0.45, -0.1, 0.2, 1.5, 0.05]],
  },
];
// 때리는 손 [감기, 뻗기]. 이름은 poseFight 의 동작과 같다
const HIT = {
  R: [[0.28, -0.19, 0.28, 0.5, 0.3, 0.4, 1, 1, -0.06], [0.02, -0.12, 0.61, 0.05, 0.1, 1.5, 1, 1, 0.13]],
  whipR: [[0.4, -0.04, 0.31, 0.9, -0.3, 0.4, 1, 1, -0.05], [-0.12, -0.14, 0.54, 0.1, 0.7, 1.2, 0.3, 0.15, 0.12]],
  upper: [[0.2, -0.27, 0.32, -0.2, 0.2, -0.6, 1, 1, -0.05], [0.05, 0.02, 0.44, 1.2, 0.2, -0.7, 1, 1, 0.08]],
  slam: [[0.12, 0.14, 0.35, 1.2, 0.2, 0.6, 1], [0.07, -0.22, 0.47, -0.4, 0.1, 0.8, 1, 1, 0.08]],
  spin: [[0.4, -0.1, 0.33, 0.3, -0.3, 1.3, 1], [0.16, -0.13, 0.48, 0.2, 0.5, 1.4, 0.6, 0.5, 0.06]],
  spinK: [[0.18, -0.17, 0.37, 0.6, 0.3, 0.5, 0.8], [0.34, -0.17, 0.37, 0.5, -0.1, 1, 0.5]],
  palmR: [[0.26, -0.19, 0.29, 0.9, 0.1, 1, 0.3], [0.05, -0.15, 0.58, 1.2, 0.05, 1.4, 0.02, 0.02, 0.13]],
  palm2: [[0.2, -0.23, 0.29, 0.8, 0.2, 1, 0.3], [0.1, -0.16, 0.58, 1.2, 0.1, 1.4, 0.02, 0.02, 0.13]],
  stomp: [[0.3, -0.05, 0.37, 1, 0, 0.6, 1], [0.31, -0.23, 0.39, -0.2, -0.1, 1.2, 1]],
  sky: [[0.1, -0.23, 0.37, 0.3, 0.3, -0.5, 0.6], [0.24, 0.08, 0.43, 1.2, -0.1, 1.2, 0.03]],
  open: [[0.02, -0.16, 0.39, 0.5, 0.6, 0.6, 1], [0.38, -0.11, 0.39, 0.7, -0.5, 1.2, 0.02]],
  flex: [[0.07, -0.23, 0.39, 0.2, 0.5, 0.6, 1], [0.21, -0.12, 0.39, 1.2, 0.3, -0.4, 1]],
  touch: [[0.14, 0.1, 0.37, 1.1, 0.1, 1, 0.1], [0.08, -0.25, 0.47, -0.4, 0.1, 1.5, 0.02, 0.02, 0.06]],
  dash: [[0.28, -0.2, 0.3, 0.3, 0.2, 0.6, 1], [0.05, -0.12, 0.62, 0.1, 0.1, 1.4, 0.1, 0, 0.14]],
  point: [[0.3, -0.13, 0.32, 0.7, 0.2, 0.8, 0.8], [0.04, -0.13, 0.61, 0.1, 0.05, 1.2, 1, 0, 0.14]],
};
// 가끔 나오는 버릇. u 진행 0~1, k 세기, r l 서 있는 손. 때는 poseMove 의 idle 과 같다
const QUIRK = [
  // 사슬 고쳐 쥐기: 왼팔을 들어 감긴 사슬을 오른손으로 잡아 두 번 당긴다
  (u, k, r, l, t) => {
    const y = Math.max(0, sin(u * PI * 4));
    return [mix(r, [-0.02 + y * 0.05, -0.17 - y * 0.02, 0.36, 0.3, 0.9, 1.3, 0.95], k), mix(l, [0.09, -0.19, 0.44, 0.35, 0.9, 0.9 + y * 0.35, 1 - y * 0.2], k)];
  },
  // 화기 점검: 총열을 눈앞으로 돌려 세우고 왼손으로 두드린다
  (u, k, r, l, t) => {
    const y = Math.max(0, sin(u * PI * 6));
    return [mix(r, [0.15, -0.16, 0.42, 0.3, 0.75, 1.5 + sin(u * 9) * 0.25, 1], k), mix(l, [0.02, -0.2 + y * 0.035, 0.4, 0.4, 0.5, 1.4, 0.25], k)];
  },
  // 손목 돌리기: 손가락이 하나씩 물결친다(finger 참고)
  (u, k, r, l, t) => [mix(r, [0.19, -0.17, 0.44, 0.75 + sin(u * 13) * 0.3, 0.1 + cos(u * 13) * 0.45, 0.9 + sin(u * 13) * 0.6, 0.25], k), l],
  // 스파크 튀기기: 엄지와 중지를 튕긴다
  (u, k, r, l, t) => {
    const s = (u * 3) % 1; // 세 번
    return [mix(r, [0.15, -0.14 - (s > 0.6 ? 0.02 : 0), 0.44, 0.8 - (s > 0.6 ? 0.3 : 0), 0.35, 0.5, s > 0.6 ? 1 : 0.62, s > 0.6 ? 0.1 : 0.35], k), l];
  },
  // 별 굴리기: 왼손바닥 위로 별이 돈다
  (u, k, r, l, t) => [mix(r, [0.12, -0.18, 0.46, 0.5, 0.6, 0.9 + sin(t * 4) * 0.3, 0.35, 0.05], k * 0.8), mix(l, [0.13, -0.19, 0.45, 0.05, 0.3, -1.45, 0.3 + sin(t * 4) * 0.12, 0.15], k)],
];

const _g = [[], []];
// 줄이나 사슬을 쥔 손: 고정점 쪽으로 뻗되 화면 가장자리에 남는다. a 쏜 뒤 지난 시간, wind 젖히는 시간, fly 날아가는 시간
function ropeHand(R, i, p, a, wind, fly, pull) {
  const s = i ? -1 : 1,
    v = _q.copy(p).sub(_p).normalize(),
    x = s * v.dot(_r),
    y = v.dot(_u),
    z = v.dot(_f),
    c = a - wind - fly,
    hold = [clamp(0.17 + x * 0.24, 0.02, 0.36), clamp(-0.08 + y * 0.22, -0.2, 0.12), 0.42 + Math.max(0, z) * 0.07, clamp(0.1 + y * 0.95, -0.4, 1.15), clamp(0.15 - x * 0.7, -0.5, 0.6), 0.45, 1, 1, 0.03 + Math.max(0, z) * 0.05];
  if (a < wind) return [0.32, -0.05, 0.31, 1, 0, 0.7, 1, 1, -0.05]; // 어깨 뒤로 젖힌다
  if (c < 0) return add(hold, 0, 0.02, 0.09, -0.35, 0, 0.5, -0.95, -1, 0.09); // 손목을 튕기며 놓는다
  const e = Math.exp(-c * 8) * cos(c * 17); // 줄이 걸리며 팔이 끌려갔다가 돌아온다
  return add(hold, 0, 0.03 * e + (CALM ? 0 : sin(R.clock * 71) * pull * 0.004), 0.06 * e, -0.2 * e);
}
// 이번 프레임의 두 손 목표 _g 와 따라가는 빠르기
function hands(R, dt) {
  const S = ME,
    ci = R.ci,
    H = HERO[ci],
    t = R.clock,
    v = S.v,
    hs = Math.hypot(v.x, v.z),
    calm = CALM ? 0.4 : 1,
    weak = clamp((0.45 - S.hp / (S.hpMax || 1)) / 0.4, 0, 1),
    m = S.atk ? S.atk.mv : S.cast ? CAST[ci][S.cast.i] : null,
    run = clamp(R.runW, 0, 1),
    s1 = clamp(hs / R.ch.run, 0, 1),
    // 걸음에 맞춘 팔짓. w 만큼 크게
    step = (a, i, w) => {
      const q = sin(S.phase) * (i ? -1 : 1),
        n = (q > 0 ? q : q * 0.55) * w * calm;
      return add(a, -0.055 * n, 0.07 * n + cos(S.phase * 2) * 0.008 * w, 0.085 * n, 0.35 * n, 0.2 * n);
    },
    both = (f) => [f(0), f(1)];
  let k = 14,
    [r, l] = H.rest;
  if (S.fight) [r, l] = H.guard;
  if (S.sink > 0) {
    const q = t * 11;
    [r, l] = both((i) => [0.24, -0.02 + sin(q + i * PI) * 0.12, 0.4, 0.9, -0.1, 1.4, 0.05]);
  } else if (S.down > 0) {
    r = [0.2, -0.2, 0.4, 0.1, 0.4, 1.3, 0.3];
    l = [0.28, -0.17, 0.38, 0.2, 0.5, 1.2, 0.3];
    k = 6;
  } else if (S.bound) {
    // 두 손목이 앞으로 묶였다
    const q = sin(t * 7.3) * Math.max(0, sin(t * 0.9)) ** 2;
    [r, l] = both(() => [0.05, -0.2 + q * 0.02, 0.4, 0.5, 0.1 + q * 0.2, 0.1, 0.9]);
  } else if (S.gasp > 0) {
    // 바닥을 짚었다가 입가를 닦는다
    const u = clamp((1.2 - S.gasp) / 0.8, 0, 1),
      b = sin(t * 8.5) * 0.012;
    r = mix(mix([0.2, -0.2 + b, 0.44, 0.1, 0.1, 1.5, 0.05], [0.03, -0.13, 0.36, 0.5, 1.2, 1.2, 0.8], u), r, ease((0.35 - S.gasp) / 0.35));
    l = mix([0.2, -0.2 + b, 0.44, 0.1, 0.1, 1.5, 0.05], l, u);
  } else if (m) {
    const c = S.atk || S.cast,
      u = clamp(c.t / c.dur, 0, 1),
      hit = S.atk ? 0.42 : 0.5,
      left = /L$/.test(m),
      f = HIT[left ? (m === 'L' ? 'R' : m.slice(0, -1) + 'R') : m],
      two = /slam|stomp|palm2|sky|open|flex|spin/.test(m),
      go = (g) => (u < hit * 0.5 ? mix(g, f[0], ease(u / (hit * 0.45))) : mix(mix(f[0], f[1], ease((u - hit * 0.5) / (hit * 0.42))), g, ease((u - hit - 0.2) / 0.36))),
      rest = (g) => mix(g, add(g, 0.04, -0.02, -0.05, 0.1), sin(u * PI)); // 치지 않는 손은 거두며 균형을 잡는다
    if (f) {
      r = left ? rest(r) : go(r);
      l = left || two ? go(l) : rest(l);
    } else [r, l] = [add(r, 0.08 * sin(u * PI), -0.03 * sin(u * PI)), add(l, 0.08 * sin(u * PI), 0.02 * sin(u * PI))];
    k = clamp(22 / c.dur, 24, 55); // 빠른 주먹도 맞는 순간에는 다 뻗어 있게
  } else if (S.tug) {
    // 힘겨루기: 두 손으로 사슬을 쥐고 몸 쪽으로 당긴다
    const y = clamp((S.yank || 0) / 0.16, 0, 1),
      j = sin(t * 29) * 0.005;
    r = [0.1 + j, -0.14 - y * 0.05, 0.47 - y * 0.12, 0.2, 0.3, 0.7, 1];
    l = [0.02, -0.19 + j - y * 0.05, 0.38 - y * 0.08, 0.25, 0.4, 0.6, 1];
    k = 28;
  } else if (S.hold) {
    // 사슬로 묶은 사람. 끌 때는 옆구리에서 버티고, 돌릴 때는 도는 쪽으로 내민다. 애셔와 카르돈은 두 손을 모으고, 나머지는 왼팔을 벌려 균형을 잡는다. 조준점 아래로만 지나간다
    const a = S.hold.spin ? Math.atan2(S.hook.a.x - S.p.x, S.hook.a.z - S.p.z) - cam.yaw : 0,
      far = clamp((S.p.distanceTo(S.hook.a) - 1.5) / 3, 0, 1);
    if (S.hold.spin) {
      const x = sin(a) * 0.2,
        y = Math.abs(x) * 0.3 + cos(a) * 0.012 - (ci === 1 ? 0.05 : 0), // 카르돈은 팔 위의 총열만큼 더 낮춘다
        z = cos(a) * 0.07;
      r = [0.05 - x, -0.2 + y, 0.43 + z, ci === 1 ? -0.15 : 0.2, 0.25 + x * 2.5, 0.7, 1, 1, 0.04];
      l = ci < 2 ? [0.05 + x, -0.23 + y, 0.39 + z, 0.2, 0.35 - x * 2.5, 0.7, 1, 1, 0.04] : [0.36, -0.19 + y * 0.5, 0.4, 0.4, -0.25, 1.3, 0.12];
      k = 26;
    } else {
      r = step([0.27, -0.2 - far * 0.02, 0.37 - far * 0.03, 0.25, 0.1, 0.8, 1], 0, run * 0.25);
      l = step(l, 1, run * 0.6);
      if (S.hold.t < 0.35) k = 26; // 낚아챈다
    }
  } else if (S.tossT > 0) {
    // 오른쪽에서 돌아온 팔이 조준점 아래를 지나 왼쪽 끝까지 흐른다
    const u = 1 - S.tossT / 0.5;
    r = mix([-0.19, ci === 1 ? -0.23 : -0.17, 0.54, ci === 1 ? -0.1 : 0.15, 0.6, 1.3, 0.05, 0.02, 0.13], r, ease((u - 0.45) / 0.55));
    l = mix(ci < 2 ? [0.32, -0.13, 0.48, 0.25, -0.2, 1.2, 0.08, 0.04, 0.08] : [0.39, -0.21, 0.36, 0.3, -0.35, 1.3, 0.08], l, ease((u - 0.4) / 0.55));
    k = 24;
  } else if (S.hook?.on && !S.hook.zip) {
    // 사슬 던지기: 젖히고 뻗었다가 낚아챈다
    const h = S.hook.t;
    r = h < 0.04 ? [0.34, -0.06, 0.32, 0.9, -0.1, 0.6, 1] : h < 0.2 ? [0.05, -0.12, 0.6, 0.1, 0.15, 1.3, 0.05, 0, 0.13] : [0.24, -0.17, 0.36, 0.4, 0.2, 0.6, 1];
    l = add(l, 0.05, -0.02, -0.04);
    k = 30;
  } else if (S.flin > 0) {
    // 맞은 쪽 손은 얼굴을 가리고 다른 손은 밀린다
    const e = sin(S.hurtYaw || 0) * 0.07;
    r = [0.18 + e, -0.14, 0.38, 1, 0.4, 0.5, 0.7];
    l = [0.18 - e, -0.13, 0.4, 1, 0.4, 0.5, 0.7];
    k = 24;
  } else if (S.buff?.guard && S.calm > 5.65) {
    // 방패가 막아낸 순간: 두 팔을 엇갈려 세운다
    r = [0.03, -0.13, 0.42, 1.05, 0.75, 0.5, 1];
    l = [0.05, -0.15, 0.46, 1.05, 0.75, 0.5, 1];
    k = 26;
  } else if (S.roll > 0 && S.ground) {
    const u = 1 - S.roll / 0.42,
      a = bell(u);
    if (ci === 0 || ci === 3) {
      // 바닥을 짚고 몸을 만다
      r = mix(r, u < 0.4 ? [0.12, -0.22, 0.47, -0.3, 0.1, 1.5, 0.05] : [0.12, -0.18, 0.36, 0.7, 0.5, 0.6, 0.8], a);
      l = mix(l, ci ? [0.33, -0.15, 0.4, 0.5, -0.3, 1, 0.3] : u < 0.4 ? [0.14, -0.22, 0.46, -0.3, 0.1, 1.5, 0.05] : [0.12, -0.18, 0.36, 0.7, 0.5, 0.6, 0.8], a);
    } else if (ci === 1) [r, l] = [mix(r, [0.06, -0.14, 0.38, 0.8, 0.9, 0.6, 1], a), mix(l, [0.1, -0.16, 0.42, 0.7, 0.7, 0.6, 1], a)];
    else [r, l] = both((i) => mix(i ? l : r, [0.36, ci === 2 ? -0.05 + (i ? -0.08 : 0.04) : -0.13, 0.41, 0.8, -0.4, 1.3, 0.04], a));
    k = 24;
  } else if (S.trick) {
    const c = S.trick,
      a = bell(Math.min(1, c.t / c.dur / (c.over ? c.over[1] + 0.12 : 1)));
    if (c.over) [r, l] = both((i) => mix(i ? l : r, i === +(c.hand > 0) ? [0.2, -0.3, 0.44, -0.3, 0.1, 1.5, 0.05] : [0.34, -0.12, 0.42, 0.7, -0.3, 1.2, 0.3], a));
    else [r, l] = both((i) => mix(i ? l : r, c.star ? [0.36, -0.1, 0.4, 0.7, -0.4, 1.3, 0.04] : c.slim ? [0.02, -0.17 - i * 0.03, 0.38 - i * 0.03, 0.8, 0.9, 0.5, 0.3] : [0.15, -0.2, 0.39, 0.1, 0.3, 0.5, 0.9], a));
    k = 20;
  } else if (S.slam) {
    r = [0.13, 0.05, 0.4, 1, 0.2, 0.5, 1];
    l = [0.26, -0.17, 0.42, 0.4, 0, 1.2, 0.3];
    k = 20;
  } else if (S.wall) {
    // 벽 쪽 손은 벽을 스치고, 다른 손은 팔짓으로 균형을 잡는다
    const i = side(S) > 0 ? 0 : 1,
      n = S.wall.n,
      q = sin(S.phase),
      y = -0.1 + q * 0.025,
      z = 0.4 - q * 0.05,
      a = n.dot(_r) * (i ? -1 : 1),
      x = ((-RAD + 0.05 - _q.copy(_p).sub(S.p).dot(n)) / NEAR - y * n.dot(_u) - z * n.dot(_f)) / Math.min(a, -0.3),
      A = [clamp(x, 0.2, 0.42), y, z, 0.55, -0.35, 2.3, 0.08],
      B = step(add(H.run[1 - i], 0.02, 0.02), 1 - i, 0.9);
    [r, l] = i ? [B, A] : [A, B];
    k = 18;
  } else if (S.kick > 0) {
    // 두 손으로 벽을 밀고 뒤로 흘린다
    const a = ease((S.kick - 0.16) / 0.12);
    [r, l] = both((i) => mix([0.33, -0.2, 0.39, 0.2, -0.3, 1.3, H.run[i][6]], [0.17, -0.14, 0.5, 1.15, 0, 1.4, 0.03, 0.03, 0.1], a));
    k = 22;
  } else if (S.gun > 0) {
    // 기관포: 아래팔이 보는 곳과 나란하고 왼손이 밑을 받친다. 반동은 fpHands 가 준다
    r = [0.17, -0.17, 0.47, 0.02, 0.12, 1.35, 1, 1, -0.16];
    l = [0.02, -0.21, 0.42, 0.25, 0.5, 0.2, 0.6];
    k = 24;
  } else if (S.brake > 0 && !S.ground && !S.rope.on && !(S.hook?.on && S.hook.zip)) {
    // 줄 없이 급정지: 두 손바닥을 앞으로 내밀어 버틴다
    [r, l] = both(() => [0.24, -0.13, 0.49, 1.15, -0.1, 1.4, 0.04, 0.04, 0.08]);
    k = 20;
  } else if (S.fly) {
    // 추진 비행: 떠 있을 때는 두 손바닥으로 누르고, 빠를수록 총을 앞세우고 왼손으로 균형을 잡는다
    const u = clamp((v.length() - 3) / 17, 0, 1),
      b = sin(t * 1.9) * 0.012,
      sd = clamp((v.x * _r.x + v.z * _r.z) / 23, -1, 1);
    r = mix([0.27, -0.19 + b, 0.42, 0.35, -0.1, 1.5, 0.15], S.boost ? [0.29, -0.23, 0.38, -0.1, 0, 1.3, 1] : [0.24, -0.2, 0.45, 0.12, 0.1, 1.25, 1], u);
    l = mix([0.27, -0.19 - b, 0.42, 0.35, -0.1, 1.5, 0.15], S.boost ? [0.29, -0.23, 0.38, -0.1, 0, 1.4, 0.9] : [0.29, -0.19, 0.42, 0.3, -0.2, 1.5, 0.12], u);
    [r, l] = [add(r, sd * 0.03, -sd * 0.04), add(l, -sd * 0.03, sd * 0.04)];
    k = 9;
  } else if (S.glide) {
    // 활공: 두 팔을 벌려 바람을 탄다
    [r, l] = both((i) => [0.39, -0.12 + sin(t * 3 + i * 0.6) * 0.014, 0.41, 0.2 + sin(t * 3.7 + i) * 0.08, -0.45, 1.45, 0.06 + sin(t * 5 + i) * 0.04]);
    k = 8;
  } else if (!S.ground && !S.rope.on) {
    // 공중: 차고 오를 때 두 손을 치켜들고, 떨어질수록 손이 들려 바람에 떤다
    const fall = clamp((2 - v.y) / 20, 0, 1),
      leap = R.airT < 0.45 && v.y > 4 ? sin(clamp(R.airT / 0.45, 0, 1) * PI) : 0,
      f = sin(t * 13) * 0.005 * fall * calm;
    [r, l] = both((i) => {
      const o = H.rest[i],
        a = mix(add(o, 0.03, 0.01, -0.01, 0.1), [0.35, -0.13, 0.42, 0.75, -0.15, 1.35, at(o, 6) * 0.3, 0.05], fall);
      return add(mix(a, [0.2, -0.08, 0.46, 0.7, 0.1, 0.7, H.run[i][6]], leap), (i ? f : -f) * 0.6, f + sin(t * 2.7 + i * 1.9) * 0.008, 0, f * 6);
    });
    if (S.hot > 0) {
      // 과열: 꺼진 분사구를 되살리려고 손바닥을 거듭 내리누른다
      const p = Math.max(0, sin(t * 12)) * 0.045;
      [r, l] = both((i) => [0.25, -0.12 - p, 0.44, 0.45 - p * 4, -0.1, 1.5, 0.1]);
      k = 20;
    }
  } else if (S.slide) {
    // 미끄러지며 멈추기: 두 손을 앞으로 내밀어 버틴다
    const u = clamp(hs / 8, 0, 1);
    [r, l] = both((i) => mix(i ? l : r, [0.28, -0.15, 0.44, 0.85, -0.05, 1.3, at(H.rest[i], 6) * 0.3, 0.04], u));
    k = 12;
  } else if (S.ground) {
    const j = S.jc > 0.02 ? ease(S.jc * 3) : 0,
      mv = run * (0.35 + 0.65 * s1),
      n = S.land > 0 ? clamp(S.land / 0.3, 0, 1) * lerp(0.35, 1, S.landPow) : 0;
    [r, l] = both((i) => {
      let a = step(mix(i ? l : r, H.run[i], S.fight ? run * 0.4 : ease((run - 0.2) / 0.5) * (0.4 + 0.6 * s1)), i, H.a * mv);
      // 모으기: 움직일 때는 팔짓이 남는다. 힘이 찰수록 떨린다
      if (j) a = mix(a, step(add(H.jc[i], 0, (CALM ? 0 : sin(t * 41 + i) * 0.004) * S.jc, -0.03 * S.jc), i, H.a * mv * 0.6), j);
      return n ? mix(a, H.land[i], n) : a;
    });
    k = n > 0.3 ? 20 : lerp(13, 22, run);
    // 가만히 있으면 가끔 버릇이 나온다. 과열된 카르돈은 땅에서 내내 총열을 살핀다
    const id = S.hot > 0 && run < 0.2 ? 3.5 + ((S.hot * 0.9) % 2.1) : R.in?.idle || 0,
      u = ((id - 3.5) % 8) / 2.1;
    R.fpU = id > 3.5 && u < 1 && !S.fight ? u : 0;
    if (R.fpU) [r, l] = QUIRK[ci](u, bell(u), r, l, t);
    // 몸 상태: 숨을 고르는 손(무릎, 허리, 가슴)과 추울 때의 팔짱, 입김
    const cb = R.in?.cb || 0,
      loose = 1 - (R.in?.hab || 0), // 버릇이 나오는 동안은 손을 풀어 준다
      hug = (R.in?.hug || 0) * loose,
      ov = (R.in?.ov || 0) * loose,
      rub = sin(t * 7) * 0.012;
    if (cb > 0.01) [r, l] = both((i) => (PANT[ci][i] ? mix(i ? l : r, PANT[ci][i], cb) : i ? l : r));
    if (hug > 0.01) [r, l] = both((i) => mix(i ? l : r, add(ci === 3 ? BLOW : CROSS[i], i ? rub : -rub, 0, rub * 0.5), hug));
    if (ov > 0.01) [r, l] = both((i) => (OVER[ci][i] ? mix(i ? l : r, OVER[ci][i], ov) : i ? l : r)); // 높은 곳에서 내려다보는 자세
  }
  if (!S.ground) R.fpU = 0;
  _g[0] = r;
  _g[1] = l;
  // 줄. 가속하거나 급정지하면 반대 손도 같은 줄을 쥔다
  const zip = S.hook?.on && S.hook.zip && !S.hold && S.hook,
    d = ROPES[ci];
  for (const q of [S.rope, S.rope2, zip])
    if (q && q.on) {
      const i = q.hand === 'L' ? 1 : 0,
        z = q === zip,
        o = 1 - i,
        w = z ? 0.04 : d.wind,
        y = z ? 0.08 : d.fly,
        T = clamp((q.tension || 0) / 120, 0, 1) + (S.boost || S.brake > 0 ? 0.6 : 0);
      _g[i] = ropeHand(R, i, q.a, q.t, w, y, T);
      if (z && !(S.brake > 0) && q.t > 0.16) _g[i] = mix(_g[i], [0.25, -0.2, 0.37, 0.2, 0.2, 0.6, 1], ease((q.t - 0.16) / 0.14)); // 줄을 허리로 잡아채며 튀어 나간다
      k = 26;
      if (S.rope2.on || (q !== S.rope && !z)) continue;
      if ((S.boost || S.brake > 0) && q.t > w + y + 0.1 && !S.hold) _g[o] = add([-_g[i][0] + 0.06, Math.min(-0.12, _g[i][1] - 0.08), _g[i][2] - 0.04, _g[i][3] * 0.6, 0.4, 0.5, 1], 0);
      else if (!z) {
        // 빈손: 몸이 눌리면 내려가고 가벼워지면 들린다
        const g = clamp((R.in?.ay.x || 0) / 38, -0.5, 1);
        _g[o] = add(mix(H.rest[o], [0.31, -0.17, 0.42, 0.4, -0.2, 1.35, at(H.rest[o], 6) * 0.5], 0.75), 0, -0.04 * g + sin(t * 2.3) * 0.008, 0, sin(t * 2.3 - 0.7) * 0.06);
      } else _g[o] = [0.2, -0.17, 0.47, 0.3, 0.1, 1, H.run[o][6]];
    }
  for (const i of [0, 1]) {
    // 놓거나 되감는 손은 펴졌다가 잡아채며 돌아온다
    const X = i ? 'L' : 'R',
      b = R.snap[X.toLowerCase()],
      on = (S.rope.on && S.rope.hand === X) || (S.rope2.on && S.rope2.hand === X) || (S.hook?.on && S.hook.hand === X);
    if (b < 0.45 && !on && !m && !S.hold && !(S.tossT > 0) && !(S.roll > 0)) {
      const saw = ci === 1 ? Math.abs(sin((b / 0.45) * 7 * PI)) * 0.03 : 0;
      _g[i] = mix(mix([0.15, -0.09, 0.49, 0.5, 0.1, 0.9, 0.05], [0.23, -0.19, 0.38 + saw, 0.3, 0.2, 0.7, 1], ease(b / 0.26)), _g[i], ease((b - 0.3) / 0.15));
      k = Math.max(k, 22);
    }
    // 숨, 지침, 과열의 떨림
    const ph = (R.in?.bph ?? t * 1.8) + t * weak * 3, // 몸의 숨과 같은 박자(statePose). 오래 달리면 가빠진다
      puff = R.in?.puff || 0,
      br = sin(ph - i * 0.5),
      j = CALM ? 0 : (weak * 0.0025 + Math.max(0, (S.heat || 0) - 0.75) * 0.012 + (R.in?.cold || 0) * 0.002) * sin(t * 47 + i * 2);
    _g[i] = add(_g[i], sin(t * 0.7 + i * 2) * 0.004 * calm, br * (0.005 + weak * 0.008 + puff * 0.011) + j, 0, sin(ph - 0.7) * (0.025 + puff * 0.03), 0, sin(t * 0.53 + i) * 0.04);
  }
  // 코앞이 벽이면 손을 당겨 파묻히지 않게 한다
  if (!m && !S.wall) {
    const n = clamp((0.9 - cast(_p, _f, 0.9)) / 0.5, 0, 1);
    if (n > 0) for (const i of [0, 1]) (_g[i][2] *= 1 - 0.3 * n), (_g[i][8] -= 0.05 * n), (_g[i][3] += 0.5 * n);
  }
  return k;
}
/* 자세 계산이 끝난 뒤 두 팔을 카메라에 맞춰 놓는다 */
export function fpHands(R, dt) {
  const { J } = R,
    F = (R.fp ??= { h: null, yaw: 0, pit: 0, sy: 0, sp: 0, ox: { x: 0, v: 0 }, oy: { x: 0, v: 0 }, shot: 0, beat: 0 });
  // 카메라와 같은 방향(loop.js)
  _cq.setFromEuler(_e.set(-cam.pitch - fpLook.x, cam.yaw + PI, 0, 'YXZ')).multiply(_tq.setFromAxisAngle(Z1, fpLook.z));
  if (ME.trick && !CALM) _cq.multiply(_tq.setFromAxisAngle(X1, -_t.x)).multiply(_tq.setFromAxisAngle(Z1, -_t.z));
  _cq.multiply(_tq.setFromAxisAngle(Z1, G.camRoll));
  _r.set(1, 0, 0).applyQuaternion(_cq);
  _u.set(0, 1, 0).applyQuaternion(_cq);
  _f.set(0, 0, -1).applyQuaternion(_cq);
  fpEye(_p);
  const k = hands(R, dt),
    tan = Math.tan((camera.fov * PI) / 360),
    ky = tan / 0.81, // 화면비가 달라도 화면의 같은 자리에 온다. 0.81 과 1.44 는 16:9 의 세로와 가로 절반
    kx = Math.min(1, (tan * camera.aspect) / 1.44);
  if (!F.h) {
    // 1인칭으로 바꾸면 손이 화면 아래에서 올라온다
    F.h = _g.map((g) => Array.from({ length: 9 }, (_, i) => ({ x: at(g, i) - (i === 1 ? 0.25 : 0), v: 0 })));
    Object.assign(F, { yaw: cam.yaw, pit: cam.pitch, sy: 0, sp: 0 });
  }
  // 카메라를 돌리면 손은 반 박자 늦게 따라온다
  const lim = CALM ? 0.12 : 0.34;
  F.sy = damp(clamp(F.sy + wrap(cam.yaw - F.yaw), -lim, lim), 0, 9, dt);
  F.sp = damp(clamp(F.sp + cam.pitch - F.pit, -lim, lim), 0, 9, dt);
  F.yaw = cam.yaw;
  F.pit = cam.pitch;
  const ox = spring(F.ox, F.sy, 20, dt, 0.8),
    oy = spring(F.oy, F.sp, 20, dt, 0.8);
  // 한 발마다 총 쥔 팔이 뒤로 튄다
  if (ME.gun > 0 && F.shot !== R.shots) (F.h[0][2].v -= 0.55), (F.h[0][3].v += 1.3), (F.h[1][2].v -= 0.25);
  F.shot = R.shots;
  ['R', 'L'].forEach((X, i) => {
    const s = i ? -1 : 1,
      [x, y, z, pit, yaw, roll, grip, idx, sh] = F.h[i].map((o, j) => spring(o, at(_g[i], j), j < 3 ? k : j > 5 ? k * 1.15 : k * 0.8, dt, 0.85)), // 손목은 손보다 늦게 따라온다
      cl = J['cl' + X],
      el = J['el' + X],
      wr = J['wr' + X],
      out = clamp(roll, 0, 1.6) * 0.28;
    R.fpw[X] = 1;
    // 고개를 들어도 손이 보이도록 어깨를 카메라 기준 자리로 옮긴다(머리와 목은 숨겨져 있다)
    _s.copy(_p)
      .addScaledVector(_r, s * 0.15 * kx)
      .addScaledVector(_u, -0.3 * ky)
      .addScaledVector(_f, 0.02 + sh);
    J.chest.worldToLocal(cl.position.copy(_s));
    cl.position.x += s * 0.13;
    cl.rotation.set(0, 0, 0);
    cl.updateMatrixWorld(true);
    _q.copy(_p)
      .addScaledVector(_r, s * x * kx * NEAR + ox * 0.2)
      .addScaledVector(_u, y * ky * NEAR + oy * 0.16)
      .addScaledVector(_f, z * NEAR);
    J['sh' + X].getWorldPosition(_s);
    _q.addScaledVector(_s.sub(_q).normalize(), -0.05); // armIK 는 5cm 모자라게 뻗는다
    armIK(R, X, _q, 1, true, 0, _s.set(0, 0, 0).addScaledVector(_r, s * (0.35 + out)).addScaledVector(_u, -0.75).addScaledVector(_f, -0.25));
    // 손목 방향. 비틀림은 아래팔이 나눠 돈다
    _wq.copy(_cq).multiply(_tq.setFromEuler(_e.set(pit + oy * 0.5, s * yaw - ox * 0.5, s * roll - ox * 0.25, 'YXZ'))).multiply(HAND);
    el.getWorldQuaternion(_tq).invert().multiply(_wq);
    el.quaternion.multiply(_tq.setFromAxisAngle(Y1, clamp(wrap(2 * Math.atan2(_tq.y, _tq.w)), -1.7, 1.7) * 0.7));
    wr.quaternion.copy(el.getWorldQuaternion(_tq).invert()).multiply(_wq);
    const a = 2 * Math.acos(Math.min(1, Math.abs(wr.quaternion.w)));
    if (a > 1.2) wr.quaternion.slerp(ID, 1 - 1.2 / a); // 꺾이지 않는 만큼
    el.updateMatrixWorld(true);
    // 손가락: 새끼로 갈수록 더 굽는다. 제피라의 버릇은 하나씩 물결친다
    R.fingers[X].forEach((o, j) => {
      const n = j >> 1,
        wave = R.ci === 2 && !i && R.fpU ? (0.5 + 0.5 * sin(R.fpU * 26 - n * 0.9)) * 0.75 * bell(R.fpU) : 0,
        g = Math.max(0, n ? grip * lerp(0.94, 1.06, n / 3) + (1 - grip) * n * 0.035 : idx) + wave;
      o.rotation.z = s * (g * (j % 2 ? 1.55 : 1.3) + 0.08);
    });
  });
  if (R.fpU && dt > 0) quirkFx(R, F);
}
// 버릇에 딸린 빛. 내 1인칭 화면에만 보인다
function quirkFx(R, F) {
  const u = R.fpU,
    c = R.ch.col[4],
    n = Math.floor(u * 3 + 0.4),
    beat = n !== F.beat && u > 0.15 && u < 0.95;
  F.beat = n;
  if (R.ci === 0 && beat) spark(R.J.wrL.localToWorld(_q.set(0, 0.03, 0)), 5, 0.9, null, c);
  if (R.ci === 1) R.spin = Math.max(R.spin || 0, 7 * bell(u));
  if (R.ci === 3 && beat) {
    R.J.wrR.localToWorld(_q.set(0.03, -0.11, 0.05));
    star(_q, 0.05, c, 0.12);
    spark(_q, 7, 1.1, null, c);
  }
  if (R.ci === 4) {
    const t = R.clock * 5;
    R.J.wrL.localToWorld(_q.set(-0.09 - 0.012 * sin(t * 0.8), -0.09 + cos(t) * 0.028, sin(t) * 0.028));
    star(_q, 0.022 * bell(u), c, 0.05);
    if (Math.random() < 0.35) emit(_q, _s.set(0, 0.12, 0), { c, size: 0.03, life: 0.45, add: 1, a: 0.8, drag: 1 });
  }
}
