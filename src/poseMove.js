// 이동 자세: 차지, 벽 달리기, 벽 차기, 가속 줄. 관절 목표 T 를 덮어쓴다
import { Matrix4 } from 'three';
import { FOOT, G, HH, PI, Q, R as RAD, SH, TH, UP, V, cam, clamp, cos, damp, lerp, sin, wrap } from './core.js';
import { RUN, T, armIK, pair, set } from './motion.js';
import { near } from './city.js';
import { cast } from './rays.js';
import { T as SKY } from './time.js';
import { crowd, foes } from './people.js';
import { ROPES } from './rig.js';
import { ring } from './fx.js';
import { HAUL } from './moves.js';

const _a = V(),
  _b = V(),
  _q = Q(),
  LR = ['L', 'R'],
  sg = (X) => (X === 'L' ? 1 : -1);
const mix = (n, k, x, y = 0, z = 0) => {
  const c = T[n];
  T[n] = [lerp(c[0], x, k), lerp(c[1], y, k), lerp(c[2], z, k)];
};
const mixP = (n, X, k, x, y, z) => mix(n + X, k, x, sg(X) * y, sg(X) * z);
// 두 마디 다리: 골반 기준 발목 위치(x 옆, z 앞, h 아래)로 엉덩이, 무릎, 발목을 푼다
function leg(X, k, x, z, h, toe, pel) {
  const d = clamp(Math.hypot(x, z, h), 0.3, (TH + SH) * 0.985),
    kn = PI - Math.acos(clamp((TH * TH + SH * SH - d * d) / (2 * TH * SH), -1, 1)),
    b = Math.acos(clamp((TH * TH + d * d - SH * SH) / (2 * TH * d), -1, 1)),
    hip = -(Math.atan2(z, h) + b) - pel;
  mix('hip' + X, k, hip, 0, Math.atan2(x, h));
  mix('kn' + X, k, kn);
  mix('an' + X, k, -(pel + hip + kn) + toe);
  mix('to' + X, k, -toe * 0.9);
}
/* 차지: h 골반 높이, w 발 너비, st 앞뒤 벌림, toe 까치발, 몸통 [허리 가슴 고개],
   L R 팔 [어깨x y z 팔꿈치], tw 몸통 비틀기, grip 손 */
const CH = [
  { h: 0.5, w: 0.17, st: 0.24, toe: 0.12, b: [0.5, 0.24, -0.55], L: [-0.75, -0.2, 0.3, -0.45], R: [1.05, 0, 0.45, -0.95], tw: -0.4, grip: 1 },
  { h: 0.52, w: 0.26, st: 0.26, toe: 0.08, b: [0.42, 0.22, -0.48], L: [-0.85, -0.1, 0.3, -0.75], R: [0.85, 0, 0.5, -1.35], tw: -0.3, grip: 1 },
  { h: 0.63, w: 0.07, st: 0.16, toe: 0.55, b: [0.22, 0.05, -0.2], L: [0.75, 0, 1.15, -0.2], R: [0.75, 0, 1.15, -0.2], tw: 0.12, grip: 0.08 },
  { h: 0.44, w: 0.15, st: 0.36, toe: 0.4, b: [0.85, 0.3, -0.95], L: [-1.25, 0, 0.12, -0.12], R: [1.25, 0, 0.12, -1.2], tw: 0.2, grip: 0.7 },
  { h: 0.56, w: 0.05, st: 0.3, toe: 0.3, b: [0.02, -0.06, -0.12], L: [-0.95, -0.7, 0.35, -1.6], R: [0.55, 0, 0.85, -0.25], tw: 0.35, grip: 0.15 },
];
/* 모으며 달릴 때: 다리는 평소 걸음 그대로, 상체만 힘을 모은다. lean 숙임, tw 뒤로 뺀 어깨,
   L R 팔 [어깨x y z 팔꿈치], k 그 팔이 자세를 지키는 정도(낮으면 달리는 팔짓이 산다) */
const CHM = [
  { lean: 0.16, tw: -0.42, L: [-0.55, -0.1, 0.25, -0.9], R: [1.15, 0, 0.35, -0.75], k: [0.45, 0.95] }, // 애셔: 사슬 쥔 팔을 뒤로 끌며
  { lean: 0.1, tw: -0.12, L: [0.55, 0, 0.55, -0.6], R: [0.55, 0, 0.55, -0.6], k: [0.7, 0.7] }, // 카르돈: 두 손바닥 분사구를 뒤로
  { lean: 0.08, tw: 0.16, L: [0.95, 0, 0.85, -0.12], R: [0.95, 0, 0.85, -0.12], k: [0.9, 0.9] }, // 제피라: 두 팔을 날개처럼 뒤로
  { lean: 0.26, tw: 0.3, L: [1.2, 0, 0.3, -0.5], R: [-0.7, 0, 0.2, -1.5], k: [0.95, 0.5] }, // 카젠: 낮게 숙이고 전기 쥔 손을 끌며
  { lean: 0.02, tw: 0.2, L: [-0.85, -0.5, 0.3, -1.7], R: [0.6, 0, 0.7, -0.3], k: [0.95, 0.75] }, // 셀레인: 가슴 앞에 별을 모으며
];
/* 미끄러질 때: 걸음을 멈추고 앞발로 버틴다. 칸은 CH 와 같다 */
const SKID = [
  { h: 0.52, w: 0.16, st: 0.84, toe: 0.05, b: [0.4, 0.15, -0.35], L: [-0.7, 0, 0.5, -0.5], R: [1.0, 0, 0.6, -0.4], tw: -0.5, grip: 1 }, // 애셔: 옆으로 서서 사슬 쥔 손을 끌며
  { h: 0.6, w: 0.3, st: 0.56, toe: 0, b: [0.05, 0.12, -0.1], L: [-0.9, 0, 0.6, -0.9], R: [-0.6, 0, 0.75, -0.9], tw: -0.2, grip: 0.8 }, // 카르돈: 다리를 벌리고 뒤로 버티며
  { h: 0.72, w: 0.05, st: 0.62, toe: 0.2, b: [-0.06, -0.12, 0.05], L: [0.2, 0, 1.4, -0.1], R: [0.2, 0, 1.4, -0.1], tw: 0.1, grip: 0.08 }, // 제피라: 얼음을 지치듯 두 팔을 펴고
  { h: 0.42, w: 0.2, st: 0.92, toe: 0.1, b: [0.75, 0.3, -0.85], L: [-1.0, 0, 0.25, -0.1], R: [1.1, 0, 0.6, -0.3], tw: 0.3, grip: 0.3 }, // 카젠: 한 손을 땅에 끌며
  { h: 0.66, w: 0.06, st: 0.68, toe: 0.15, b: [0, -0.1, 0], L: [-1.2, 0, 0.4, -0.2], R: [0.6, 0, 0.9, -0.2], tw: 0.3, grip: 0.12 }, // 셀레인: 앞손으로 균형을 잡으며
];
function skid(R, dt, K) {
  const { S } = R,
    w = (R.skW = damp(R.skW || 0, S.ground && S.slide ? 1 : 0, 14, dt)),
    C = SKID[R.ci];
  if (w < 0.02 || !S.ground) return;
  if (S.slide) S.phase = R.lastPh;
  K.leg = K.arm = K.body = 18;
  sit(R, C, w, C.h, 1, sin(R.clock * 37) * 0.02);
}
function charge(R, dt, K, hs) {
  const { S } = R,
    C = CH[R.ci],
    M = CHM[R.ci],
    w = (R.chW = damp(R.chW || 0, S.ground && S.jc > 0.02 ? 1 : 0, S.ground ? 13 : 20, dt));
  if (w < 0.02 || !S.ground) return;
  const m = clamp((hs - 0.4) / 1.6, 0, 1),
    st = w * (1 - m), // 멈춰 서 있을 때만 깊이 앉는다
    mv = w * m * Math.min(1, S.jc * 2.5),
    j = S.jc,
    tr = sin(R.clock * 41) * 0.014 * j * j;
  K.arm = 13;
  K.body = 13;
  if (mv > 0.01) {
    const add = (n, x, y) => ((T[n] = [...T[n]]), (T[n][0] += x * mv), (T[n][1] += y * mv));
    add('spine', M.lean * (0.6 + j * 0.6) + tr, M.tw * 0.45);
    add('chest', M.lean * 0.5, M.tw * 0.55);
    add('neck', -M.lean * 0.7, -M.tw * 0.5);
    add('head', -M.lean * 0.7, -M.tw * 0.5);
    LR.forEach((X, i) => {
      const A = M[X],
        k = mv * M.k[i];
      mixP('sh', X, k, A[0] * (0.75 + j * 0.25), A[1], A[2] + tr);
      mix('el' + X, k, A[3]);
      R.grip[X] = lerp(R.grip[X], C.grip, k);
    });
  }
  if (st < 0.01) return;
  sit(R, C, st, C.h * lerp(1.12, 0.94, Math.min(1, j * 1.3)), j, tr);
  K.roll *= 1 - st;
}
// 두 발을 디디고 낮춘 자세를 st 만큼 섞는다. h 골반 높이, j 힘 준 정도, tr 떨림
function sit(R, C, st, h, j, tr) {
  const pel = 0.16 + C.b[0] * 0.2;
  mix('pelvis', st, pel);
  mix('spine', st, C.b[0] + tr, C.tw * 0.5);
  mix('chest', st, C.b[1] + j * 0.08, C.tw * 0.5);
  mix('neck', st, C.b[2] * 0.5, -C.tw * 0.5);
  mix('head', st, C.b[2] * 0.5, -C.tw * 0.5);
  for (const X of LR) {
    const A = C[X];
    leg(X, st, sg(X) * C.w, sg(X) * C.st * 0.5, h, C.toe, pel); // 까치발이면 발목이 그만큼 높다
    mixP('sh', X, st, A[0] * (0.8 + j * 0.2), A[1], A[2] + tr);
    mix('el' + X, st, A[3]);
    mixP('cl', X, st, 0, 0, R.ci === 1 ? 0.18 : 0.04);
    mix('wr' + X, st, R.ci === 2 ? 0.5 : 0);
    R.grip[X] = lerp(R.grip[X], C.grip, st);
  }
}
/* 벽 달리기. lean 줄 있을 때, 없을 때 벽에서 몸을 세우는 각도 */
const WALL = [
  { lean: [1.0, 0.72], stride: 4.2, amp: 0.95, kn: 1.6, sp: 0.2, arm: [0.9, 0.55, -0.4], fl: 0.5, grip: 1 },
  { lean: [0.8, 0.55], stride: 2.8, amp: 0.7, kn: 1.2, sp: 0.02, arm: [0.1, 0.85, -1.5], fl: 0.3, grip: 1 },
  { lean: [1.18, 0.8], stride: 5.2, amp: 0.85, kn: 1.0, sp: -0.1, arm: [0.2, 1.65, -0.15], fl: 0.25, grip: 0.1 },
  { lean: [0.92, 0.75], stride: 4.8, amp: 1.15, kn: 2.15, sp: 0.42, arm: [0, 0.15, -1.6], fl: 1.25, grip: 0.7 },
  { lean: [1.1, 0.7], stride: 4.7, amp: 0.9, kn: 1.35, sp: 0.35, arm: [1.25, 0.35, -0.12], fl: 0.1, grip: 0.12 },
];
function wall(R, dt, K, hs) {
  const { S } = R,
    M = WALL[R.ci],
    rope = S.rope.on,
    t = S.wall.t || 0,
    bad = rope ? 0 : clamp(0.25 + t * 0.7, 0, 1), // 줄이 없으면 갈수록 휘청인다
    sp = Math.hypot(hs, S.v.y);
  S.phase = R.lastPh + ((sp * dt) / (M.stride * R.ch.scale)) * 2 * PI;
  const ph = S.phase,
    wb = sin(R.clock * 9.5) * bad,
    H = S.rope.hand;
  K.leg = 32;
  K.arm = 18;
  K.body = 18;
  K.pitch = K.roll = 0;
  R.ahead = -1;
  R.runW = 1;
  set('pelvis', 0.08, -sin(ph) * 0.18, cos(ph) * 0.06 + wb * 0.1);
  set('spine', M.sp + 0.05 - bad * 0.25, sin(ph) * 0.1, wb * 0.16);
  set('chest', M.sp * 0.6 - bad * 0.12, sin(ph) * RUN[R.ci].twist, -wb * 0.1);
  set('neck', -M.sp * 0.7);
  set('head', -M.sp * 0.6 + bad * 0.25, -sin(ph) * 0.1);
  for (const X of LR) {
    const q = X === 'L' ? ph : ph + PI,
      sn = sin(q),
      rec = Math.max(0, cos(q + 0.45)),
      st = Math.max(0, -cos(q));
    pair('hip', X, -0.24 - sn * M.amp, 0, 0.04 + (R.ci === 1 ? 0.14 : 0));
    set('kn' + X, 0.2 + rec * rec * M.kn + st * 0.22);
    set('an' + X, 0.05 - 0.2 * Math.max(0, sn) + 0.5 * Math.max(0, cos(q + 1.75)));
    set('to' + X, -0.5 * Math.max(0, -sn) * st);
    const A = M.arm,
      free = !rope || X !== H;
    pair('cl', X, 0, 0, bad * 0.2);
    pair('sh', X, A[0] + sn * M.fl + sin(R.clock * 11 + sg(X)) * 0.35 * bad, 0, lerp(A[1], 1.45, bad * 0.75) + wb * sg(X) * 0.3);
    set('el' + X, lerp(A[2], -0.45, bad * 0.7) + sn * 0.2 * M.fl);
    R.grip[X] = free ? M.grip : 1;
  }
}
/* 벽 오르기(moves.js 의 climb). lean 벽에서 몸을 세우는 각도, step 한 걸음(m). 사슬 한 번(HAUL)에 세 걸음이라 던지는 손과 반대쪽 무릎이 늘 함께 올라온다.
   팔은 사슬이 걸린 뒤로는 motion.js 의 역운동학이 맡고(머리 위에서 허리까지 당긴다), 여기서는 놓은 손이 허리 뒤로 흘러 다음 던지기를 준비한다 */
const ASCENT = [
  { lean: 0.74, amp: 0.98, base: -0.62, kn: 1.75, sp: 0.2, tw: 0.3, back: [0.6, 0.5, -1.15] },
  { lean: 0.66, amp: 0.8, base: -0.6, kn: 1.35, sp: 0.12, tw: 0.2, back: [0.35, 0.6, -1.5] },
  { lean: 0.86, amp: 1.15, base: -0.55, kn: 1.45, sp: 0.06, tw: 0.34, back: [0.75, 0.75, -0.6] },
  { lean: 0.8, amp: 1.12, base: -0.72, kn: 2.1, sp: 0.38, tw: 0.3, back: [0.5, 0.35, -1.75] },
  { lean: 0.78, amp: 1, base: -0.58, kn: 1.5, sp: 0.16, tw: 0.3, back: [0.8, 0.45, -0.7] },
];
function ascend(R, dt, K) {
  const { S } = R,
    M = ASCENT[R.ci],
    lat = S.v.x * S.wall.n.z - S.v.z * S.wall.n.x, // 벽을 마주 보고 오른쪽이 양수
    sp = Math.hypot(Math.max(0, S.v.y), lat),
    go = clamp(sp / 5, 0, 1), // 매달려 멈추면 두 발로 벽을 딛고 선다
    pl = S.p.x * S.wall.n.x + S.p.z * S.wall.n.z;
  // 튀어나온 것을 넘느라 벽에서 떨어지거나 다시 붙는 동안에는 무릎을 모아 뛴다
  const hop = (R.hop = damp(R.hop || 0, Math.abs(pl - (R.wd ?? pl)) < 1 ? clamp(Math.abs(pl - (R.wd ?? pl)) / dt / 4, 0, 1) : 0, 14, dt));
  R.wd = pl;
  S.phase = R.lastPh + (sp * dt * 3 * PI) / HAUL;
  // 다른 사람의 걸음은 이 화면이 따로 센다: 사슬을 던진 때부터 센 걸음에 맞춰, 던진 손과 반대쪽 무릎이 함께 올라오게 한다(moves.js 의 climbUp)
  if (R !== G.me && S.rope.on) S.phase += wrap((S.rope.hand === 'R' ? 0 : PI) + (S.rope.t * sp * 3 * PI) / HAUL - S.phase) * (1 - Math.exp(-8 * dt));
  const ph = S.phase,
    br = sin(R.clock * 2) * 0.03 * (1 - go),
    H = S.rope.hand === 'L' ? 1 : -1, // 방금 던진 손 쪽으로 가슴이 열린다
    pull = S.rope.on ? clamp((S.rope.t - 0.28) / 0.4, 0, 1) : 0.5,
    tw = H * M.tw * (1 - 2 * pull * pull * (3 - 2 * pull)) * go;
  K.leg = 34;
  K.arm = 24;
  K.body = 20;
  K.pitch = K.roll = 0;
  R.ahead = -1;
  R.runW = 1;
  set('pelvis', 0.1, -sin(ph) * 0.16 * go - tw * 0.25, cos(ph) * 0.07 * go);
  set('spine', M.sp + 0.06 + br, tw * 0.5, 0);
  set('chest', M.sp * 0.5 + br, tw, 0);
  set('neck', -M.sp * 0.8 - 0.16, -tw * 0.5);
  set('head', -M.sp * 0.5 - 0.2, -tw * 0.7); // 눈은 걸 곳을 떠나지 않는다
  for (const X of LR) {
    const q = X === 'L' ? ph : ph + PI,
      sn = sin(q) * go,
      rec = Math.max(0, cos(q + 0.45)) * go,
      st = Math.max(0, -cos(q)) * go,
      rest = 1 - go;
    const lead = X === (H > 0 ? 'R' : 'L');
    pair('hip', X, lerp(M.base - sn * M.amp - rest * (X === 'L' ? 0.75 : 0.25), lead ? -1.55 : -0.75, hop), 0, 0.05 + rest * 0.12 + (R.ci === 1 ? 0.12 : 0) + hop * 0.12);
    set('kn' + X, lerp(0.3 + rec * rec * M.kn + st * 0.18 + rest * (X === 'L' ? 0.95 : 0.4), lead ? 1.75 : 1.35, hop));
    set('an' + X, 0.02 - 0.25 * Math.max(0, sn) + 0.55 * Math.max(0, cos(q + 1.75)) * go - rest * 0.25);
    set('to' + X, -0.5 * Math.max(0, -sn) * st);
    pair('cl', X, 0, 0, 0.1);
    pair('sh', X, M.back[0], 0, M.back[1]);
    set('el' + X, M.back[2]);
    R.grip[X] = 0.9;
  }
}
/* 벽 차기 [엉덩이L 무릎L 엉덩이R 무릎R, 어깨Lx z 팔꿈치L, 어깨Rx z 팔꿈치R, 허리 가슴, 숙임] */
const KICK = [
  [0.5, 0.15, -1.5, 1.9, 0.9, 0.5, -0.4, -1.5, 0.5, -0.5, 0.05, 0, 0.2],
  [0.3, 0.15, -1.2, 1.55, 0.75, 0.55, -0.7, -1.7, 0.35, -0.9, 0.12, 0.05, 0.25],
  [0.35, 0.1, -0.7, 1.5, -0.3, 1.8, -0.15, -0.3, 1.8, -0.15, -0.2, -0.2, 0.1],
  [-1.7, 2.1, -1.6, 2.1, -0.6, 0.2, -1.7, -0.6, 0.2, -1.7, 0.4, 0.3, 0.1],
  [0.5, 0.05, 0.1, 0.3, -2.8, 0.15, -0.1, 0.7, 0.9, -0.15, -0.25, -0.3, 0.3],
];
/* 가속 줄: 앞쪽은 줄 잡은 손과 같은 쪽 다리 */
const ZIP = [
  [0.45, 0.25, -0.9, 1.6, 0.95, 0.35, -0.25, -0.05, -0.1, 0.95],
  [-1.5, 1.7, -1.4, 1.6, -2.3, 0.15, -0.9, 0.3, 0.2, 0.25],
  [0.25, 0.1, 0.3, 0.12, 0.6, 1.3, -0.1, -0.2, -0.2, 1.2],
  [-1.5, 1.5, 0.75, 0.6, 1.1, 0.15, -1.5, 0.3, 0.2, 0.75],
  [0.4, 0.05, -0.5, 1.75, 0.5, 1.25, -0.15, -0.22, -0.22, 0.9],
];
/* 넘기(moves.js 의 hurdle). 애셔와 카르돈은 한 손으로 윗면을 짚고 옆으로 누워 두 다리를 넘긴다. 제피라와 카젠은 두 손을 짚고 무릎을 가슴 밑으로 당겨 빼낸다.
   셀레인은 손을 대지 않고 앞다리를 뻗어 떠서 넘는다. dip 골반을 낮추는 만큼, fw 앞으로 숙임, side 옆으로 눕기, n 짚은 쪽 다리와 f 바깥 다리 [엉덩이, 벌림, 무릎],
   arm 남는 팔 [어깨, 벌림, 팔꿈치], b 몸통 [허리, 가슴, 고개]. 짚은 손은 stateIK 가 윗면에 붙인다 */
const VAULT = [
  { dip: 0.58, fw: 0.3, side: 0.95, n: [-2.0, 0, 1.9], f: [-1.2, 0.6, 0.35], arm: [0.5, 1.05, -0.6], b: [0.25, 0.1, -0.3] },
  { dip: 0.5, fw: 0.2, side: 0.8, n: [-1.85, 0, 1.8], f: [-1.25, 0.55, 0.6], arm: [0.2, 1.25, -0.9], b: [0.3, 0.1, -0.35] },
  { dip: 0.6, fw: 1.2, side: 0, n: [-2.25, 0.16, 2.0], f: [-2.25, 0.16, 2.0], b: [0.35, 0.15, -0.75] },
  { dip: 0.6, fw: 1.25, side: 0, n: [-2.2, 0.3, 2.2], f: [-2.2, 0.3, 2.2], b: [0.45, 0.2, -0.95] },
  { dip: 0.2, fw: 0.34, side: 0, n: [-1.75, 0.02, 0.25], f: [0.55, 0.5, 1.5], arm: [0.9, 0.55, -0.35], b: [0.12, 0.05, -0.2] },
];
function vault(R, t, K) {
  const q = VAULT[R.ci],
    u = t.t / t.dur,
    [a, b] = t.over,
    w = ease(u / a) * (1 - ease((u - b) / (1 - b) / 0.65)), // 다 넘으면 곧 다리를 내려 디딜 채비를 한다
    N = t.hand > 0 ? 'L' : 'R',
    out = ease((u - a) / (b - a)); // 두 손으로 짚은 몸은 다리를 빼내며 일어선다
  R.dip = q.dip * w * R.ch.scale;
  K.leg = 24;
  K.arm = 20;
  K.body = 18;
  K.pitch = lerp(K.pitch, q.arm ? q.fw : q.fw * (1 - 1.25 * out), w);
  K.roll = lerp(K.roll, -t.hand * q.side, w);
  for (const X of LR) {
    const [x, z, k] = X === N ? q.n : q.f;
    mixP('hip', X, w, x, 0, z);
    mix('kn' + X, w, k);
    mix('an' + X, w, 0.5);
    if (X === N || !q.arm) mixP('sh', X, w, -1.1, 0, 0.3), mix('el' + X, w, -0.3), mix('wr' + X, w, -1.1), (R.grip[X] = lerp(R.grip[X], 0.05, w));
    else mixP('sh', X, w, q.arm[0], 0, q.arm[1]), mix('el' + X, w, q.arm[2]);
  }
  mix('spine', w, q.b[0]);
  mix('chest', w, q.b[1]);
  mix('head', w, q.b[2], 0, t.hand * q.side * 0.5); // 눈은 나아갈 쪽을 본다
}
// 짚은 손. 윗면의 한 점을 짚고, 빠르게 지나가는 만큼 그 위를 조금 끌려간다
function plant(R, t) {
  const q = VAULT[R.ci],
    { S } = R,
    u = t.t / t.dur,
    a = t.over[0],
    sc = R.ch.scale,
    fx = sin(S.yaw),
    fz = cos(S.yaw);
  if (R.vt !== t) (R.vt = t), (R.vp = null), (R.vr = 0);
  if (q.arm && !q.side) return;
  if (u < a * 0.5) return;
  if (!R.vp) {
    const h = t.hop;
    R.vp = h ? V(h.p.x, h.p.y - HH + h.h - 0.07, h.p.z).addScaledVector(h.d, h.D + RAD + 0.2) : V(S.p.x + fx * 0.45, S.p.y - HH - 0.05, S.p.z + fz * 0.45); // 남의 몸은 발 높이가 곧 윗면이다
  }
  const gone = (S.p.x - R.vp.x) * fx + (S.p.z - R.vp.z) * fz; // 어깨가 손을 지나간 만큼
  R.vr = clamp(R.vr + (gone > 0.35 * sc ? 0.2 : 0), 0, 1);
  const w = ease((u / a - 0.5) * 2) * (1 - ease(R.vr));
  if (w < 0.02) return;
  for (const X of LR) {
    if (q.arm && X !== (t.hand > 0 ? 'L' : 'R')) continue;
    const l = sg(X) * (q.arm ? 0.5 : 0.2) * sc, // 옆으로 누운 어깨는 몸 가운데에서 이만큼 비켜 있다
      s = Math.max(0, gone) * 0.45;
    armIK(R, X, _a.set(R.vp.x + fz * l + fx * s, R.vp.y + 0.09 * sc, R.vp.z - fx * l + fz * s), w, true);
  }
}
function leap(R, K) {
  const { S } = R;
  if (S.trick?.over) return vault(R, S.trick, K);
  if (S.zip > 0) {
    const q = ZIP[R.ci],
      H = S.hook?.hand === 'L' ? 'L' : 'R',
      F = H === 'L' ? 'R' : 'L',
      run = R.ci === 3 ? sin(R.clock * 17) * 0.8 : 0;
    K.leg = K.arm = K.body = 17;
    K.pitch = q[9];
    pair('hip', H, q[0] + run, 0, 0.04);
    set('kn' + H, q[1] + Math.abs(run) * 0.3);
    pair('hip', F, q[2] - run, 0, 0.04);
    set('kn' + F, q[3] - Math.abs(run) * 0.3);
    set('anL', R.ci === 1 ? 0 : 0.8);
    set('anR', R.ci === 1 ? 0 : 0.8);
    pair('cl', H, 0, 0, 0.3);
    pair('sh', H, -2.6, 0, 0.1);
    set('el' + H, -0.15);
    pair('sh', F, q[4], 0, q[5]);
    set('el' + F, q[6]);
    set('spine', q[7], sg(H) * -0.15);
    set('chest', q[8], sg(H) * -0.2);
    set('neck', -q[9] * 0.3);
    set('head', -q[9] * 0.35);
    R.grip[H] = 1;
  } else if (S.kick > 0) {
    const q = KICK[R.ci],
      k = clamp(S.kick / 0.2, 0, 1),
      push = clamp((S.kick - 0.33) / 0.12, 0, 1); // 처음엔 두 다리로 벽을 민다
    K.leg = 22;
    K.arm = K.body = 16;
    K.pitch = lerp(K.pitch, q[12], k);
    LR.forEach((X, i) => {
      mixP('hip', X, k, lerp(q[i * 2], 0.15, push), 0, 0.06);
      mix('kn' + X, k, lerp(q[i * 2 + 1], 0.15, push));
      mix('an' + X, k, 0.6);
      mixP('sh', X, k, q[4 + i * 3], 0, q[5 + i * 3]);
      mix('el' + X, k, q[6 + i * 3]);
    });
    mix('spine', k, q[10]);
    mix('chest', k, q[11]);
  }
}
export function movePose(R, dt, K) {
  const { S } = R,
    hs = Math.hypot(S.v.x, S.v.z);
  R.lastPh ??= S.phase;
  const run = clamp(hs / R.ch.run, 0, 1);
  R.phi = clamp((PI * lerp(0.9, 0.84, run) * R.ch.scale) / (R.cyc || 2), 0.4, 1.75); // 발이 땅에 붙어 있는 위상 반폭
  R.pm = PI + R.phi * 0.12 * run;
  // 골반 높이: 걸을 때는 디딤 한가운데서, 달릴 때는 떠 있을 때 가장 높다
  R.hh = S.ground && !(S.land > 0) ? R.ch.scale * (lerp(-0.028, -0.09, run) + cos(S.phase * 2) * lerp(0.016, -0.03 - RUN[R.ci].bounce * 0.12, clamp(run * 1.6, 0, 1))) : null;
  body(R, dt, K, hs);
  if (S.ground && R.runW > 0.05) R.in.shift = -cos(S.phase) * 0.042 * R.runW * (1 - run * 0.6); // 디딘 발 위로 무게가 옮겨 간다
  R.dip = 0;
  charge(R, dt, K, hs);
  skid(R, dt, K);
  if (S.wall && !S.ground) S.wall.up ? ascend(R, dt, K) : wall(R, dt, K, hs);
  else if (!S.ground && !S.rope.on) leap(R, K);
  tossArms(R, dt, K);
  brace(R, dt, K);
  R.lastPh = S.phase;
}
/* 급정지. 밀려가는 동안(go)은 두 다리를 앞으로 버티고 몸을 뒤로 젖히며 두 손으로 줄을 당긴다. 멎으면 다리를 늘어뜨리고 매달린다.
   줄 쥔 손은 motion.js 의 역운동학이 맡고, 여기서는 나머지 팔과 몸통의 목표만 섞는다 */
function brace(R, dt, K) {
  const { S } = R,
    on = S.brake > 0 && !S.ground,
    sp = S.v.length(),
    w = (R.bkW = damp(R.bkW || 0, on ? 1 : 0, on ? 16 : 7, dt)),
    to = on ? clamp(sp / 9, 0, 1) : 0,
    go = (R.bkG = damp(R.bkG || 0, to, to > (R.bkG || 0) ? 22 : 5, dt)); // 바로 버티고 천천히 풀린다
  if (on && !R.bkOn && sp > 8) ring(S.p, _a.copy(S.v).normalize().clone(), 1.3, 0.24, 0x5a646e); // 옅은 바람 고리
  R.bkOn = on;
  if (w < 0.02) return;
  K.pitch = lerp(K.pitch, -0.14 - (S.fly ? 0.85 : 0.62) * go, w);
  K.roll *= 1 - w;
  K.leg = lerp(K.leg, 12 + 8 * go, w);
  K.arm = lerp(K.arm, 14, w);
  K.body = lerp(K.body, 12, w);
  const sway = sin(R.clock * 1.7) * 0.05 * (1 - go),
    H = S.hook?.on && S.hook.zip && !S.rope.on ? S.hook : S.rope,
    hang = S.rope.on || H === S.hook;
  mix('pelvis', w, -0.14 * go);
  mix('spine', w, 0.1 - 0.24 * go);
  mix('chest', w, 0.04 - 0.16 * go);
  mix('neck', w, 0.12 * go);
  mix('head', w, 0.06 + 0.3 * go); // 턱을 당겨 앞을 본다
  LR.forEach((X, i) => {
    mixP('hip', X, w, lerp(i ? -0.12 : -0.5, i ? -0.85 : -1.3, go) + (i ? -sway : sway), 0, 0.1 + 0.1 * go);
    mix('kn' + X, w, lerp(i ? 0.42 : 0.95, i ? 0.62 : 0.4, go));
    mix('an' + X, w, lerp(0.5, -0.25, go)); // 발바닥으로 허공을 민다
  });
  if (!hang) {
    // 줄 없이 나는 영웅: 두 팔을 벌려 균형을 잡는다
    for (const X of LR) {
      mixP('sh', X, w, lerp(-0.2, -0.75, go), 0, lerp(0.5, 0.95, go));
      mix('el' + X, w, lerp(-0.6, -0.4, go));
      R.grip[X] = lerp(R.grip[X], 0.8, w);
    }
    return;
  }
  // 쥔 손 곁으로 다른 손도 올린다. 줄이 앞이나 뒤로 기운 만큼 따라간다
  const F = H.hand === 'L' ? 'R' : 'L';
  _a.copy(H.a).sub(S.p).applyQuaternion(_q.copy(R.root.quaternion).invert());
  mixP('sh', F, w * (S.hold ? 0 : 1), -PI + clamp(Math.atan2(_a.z, _a.y), -0.6, 1.3), 0, -0.22);
  mix('el' + F, w * (S.hold ? 0 : 1), -0.75);
  R.grip[F] = lerp(R.grip[F], 1, w);
}
/* 줄 던지기: 뒤로 젖히기 → 던지기 → 걸리며 당겨지기 → 놓은 손이 뒤로 흐르기 → 다음 손 미리 들기.
   [어깨 앞뒤, 벌림, 팔꿈치, 몸통 비틀기]: 애셔 옆으로 채찍질, 카르돈 묵직한 밀어 던지기, 제피라 아래에서 위로, 카젠 짧은 손목 던지기, 셀레인 머리 뒤에서 */
const TOSS = [
  [-0.55, 1.75, -1.7, 0.8],
  [-1.5, 1.05, -2.25, 0.7],
  [1.15, 0.6, -0.35, 0.6],
  [-1.2, 0.75, -2.4, 0.5],
  [-2.3, 1.0, -2.1, 0.65],
];
function tossArms(R, dt, K) {
  const { S } = R,
    [ax, az, el, tw0] = TOSS[R.ci],
    bd = R === G.me && cam.fp ? 0.12 : 1, // 1인칭에서는 어깨가 화면을 가리지 않게 몸통을 덜 비튼다
    tw = tw0 * bd,
    { wind, fly } = ROPES[R.ci],
    land = wind + fly,
    r = S.rope,
    air = !S.ground && !S.wall && !S.slam && !S.glide && !S.fly && !(S.gun > 0) && !(S.zip > 0) && !(S.kick > 0) && !S.bound && !S.tug && !(S.hook?.on && !S.hold) && !S.fight && !(S.down > 0) && !(S.gasp > 0);
  for (const X of LR) {
    const s = sg(X),
      a = (R.toss[X] += dt),
      l = (R.let[X] += dt),
      on = (r.on && r.hand === X) || (S.rope2.on && S.rope2.hand === X);
    if (on && a < land + 0.35) {
      const go = ease((a - wind * 0.75) / 0.09),
        c = 1 - go,
        t = go * (1 - ease((a - land - 0.05) / 0.3)),
        tuck = S.wall?.up ? 0 : 1 - ease((a - land) / 0.25); // 벽을 오를 때는 다리가 달린다
      mixP('sh', X, c, ax, 0, az);
      mix('el' + X, c, el);
      T['wr' + X][0] += 0.75 * t - 0.7 * c;
      T['cl' + X][2] += s * 0.2 * t;
      T.chest[1] += s * tw * (c - t);
      T.spine[1] += s * tw * 0.45 * (c - t);
      T.spine[0] += (0.38 * t - 0.26 * c) * bd;
      T.chest[0] += (0.12 * t - 0.16 * c) * bd;
      T.head[0] += 0.2 * c - 0.3 * t; // 눈은 걸 곳을 떠나지 않는다
      T.head[1] -= s * tw * 0.8 * (c - t);
      for (const Y of LR) {
        const lead = Y === X ? 0.25 : 0.6; // 던지는 손과 반대쪽 무릎이 먼저 올라온다
        T['hip' + Y][0] -= lead * tuck;
        T['kn' + Y][0] += lead * 1.3 * tuck;
      }
      const Y = X === 'L' ? 'R' : 'L';
      if (!S.rope2.on) T['sh' + Y][0] += 0.55 * t; // 빈손은 반대로 흔들려 균형을 잡는다
      if (a < land + 0.1) (K.arm = Math.max(K.arm, c > 0.5 ? 14 : 22)), (K.body = Math.max(K.body, 17));
      R.grip[X] = c > 0.5 ? 1 : a < land ? 0.05 : 1;
    } else if (!on && air && l < 0.6) {
      const k = Math.min(1, l * 12) * (1 - ease((l - 0.24) / 0.36)) * (S.trick ? 0.5 : 0.9);
      mixP('sh', X, k, 0.8, 0, 0.5);
      mix('el' + X, k, -0.3);
      T['wr' + X][0] += 0.5 * k;
      T.chest[1] += s * 0.22 * k;
      K.arm = Math.max(K.arm, 12);
      R.grip[X] = 0.1;
    }
  }
  // 줄을 놓고 떠 있는 동안 반대 손을 들어 다음에 걸 곳을 겨눈다
  const N = r.hand === 'L' ? 'R' : 'L',
    dive = clamp((-S.v.y - 18) / 14, 0, 1),
    set1 = air && !r.on && !S.trick && Math.min(R.let.L, R.let.R) < 4;
  R.rdy = damp(R.rdy || 0, set1 ? 1 - dive * 0.8 : 0, set1 ? 6 : 14, dt);
  if (R.rdy > 0.02 && !r.on) {
    const k = R.rdy * 0.85;
    mixP('sh', N, k, R.ci === 2 ? 0.2 : ax * 0.8, 0, az * 0.75);
    mix('el' + N, k, el * 0.7);
    T.chest[1] += sg(N) * tw * 0.4 * k;
    R.grip[N] = lerp(R.grip[N], 0.2, k);
  }
}
// 벽에서는 몸의 위쪽을 벽 법선으로 눕히고, 앞쪽을 실제 진행 방향(위아래 포함)으로 돌린다
export function wallTilt(R, q, dt) {
  const { S } = R,
    w = S.wall;
  if (!w?.n || S.ground) return false;
  if (w.up) {
    // 오를 때는 벽을 마주 본 채 눕는다. 머리는 바깥 위로, 얼굴은 위로 향한다. 옆으로 비껴 달리면 그쪽으로 몸을 돌린다
    const a = ASCENT[R.ci].lean;
    q.setFromUnitVectors(UP, _a.copy(UP).multiplyScalar(cos(a)).addScaledVector(w.n, sin(a)));
    R.wSide = damp(R.wSide || 0, clamp(Math.atan2(S.v.x * w.n.z - S.v.z * w.n.x, Math.max(S.v.y, 4)), -0.9, 0.9), 8, dt);
    q.premultiply(_q.setFromAxisAngle(w.n, -R.wSide));
    return true;
  }
  const M = WALL[R.ci],
    a = M.lean[S.rope.on ? 0 : 1] + (S.rope.on ? 0 : sin(R.clock * 6) * 0.06);
  q.setFromUnitVectors(UP, _a.copy(UP).multiplyScalar(cos(a)).addScaledVector(w.n, sin(a)));
  const hs = Math.hypot(S.v.x, S.v.z);
  if (hs > 1) {
    _a.set(S.v.x, 0, S.v.z).addScaledVector(w.n, -(S.v.x * w.n.x + S.v.z * w.n.z));
    _b.copy(_a).setY(clamp(S.v.y, -hs * 1.1, hs * 0.3) * 0.85);
    q.premultiply(_q.setFromUnitVectors(_a.normalize(), _b.normalize()));
  }
  return true;
}
// 가장 가까운 발바닥이 벽면에 닿도록 몸을 옮긴다
export function wallFoot(R, dt) {
  const { S, J, root } = R,
    n = S.wall?.n,
    on = n && !S.ground;
  R.wn ??= V();
  if (on) {
    R.wn.set(n.x, 0, n.z);
    let lo = 1e9;
    for (const X of LR)
      for (const [j, y, z] of [
        ['an', -FOOT, -0.06],
        ['to', -0.035, 0.06],
      ])
        lo = Math.min(lo, J[j + X].localToWorld(_a.set(0, y, z)).sub(root.position).dot(R.wn));
    R.wOff = damp(R.wOff || 0, (-RAD - lo + 0.02) * (S.wall.up ? 1 - (R.hop || 0) : 1), 22, dt);
  } else R.wOff = damp(R.wOff || 0, 0, 9, dt);
  if (Math.abs(R.wOff) < 0.004) return;
  root.position.addScaledVector(R.wn, R.wOff);
  root.updateMatrixWorld(true);
}

/* ───── 무게와 관성 ───── */
// 용수철: 목표가 튀어도 속도가 이어진다. o 는 {x, v}. z 가 1 보다 작으면 살짝 지나쳤다가 돌아온다
const spring = (o, to, w, dt, z = 1) => {
  if (z < 1) {
    const f = w * Math.sqrt(1 - z * z),
      d = o.x - to,
      e = Math.exp(-z * w * dt),
      b = (o.v + z * w * d) / f,
      s = sin(f * dt),
      c = cos(f * dt);
    o.v = e * (o.v * c - (d * f + z * w * b) * s);
    return (o.x = to + e * (d * c + b * s));
  }
  const e = Math.exp(-w * dt),
    d = o.x - to,
    q = (o.v + w * d) * dt;
  o.v = (o.v - w * q) * e;
  return (o.x = to + (d + q) * e);
};
export { spring };
const sp0 = () => ({ x: 0, v: 0 }),
  ST = [1, 1.25, 0.8, 1.35, 0.9], // 영웅별 기울기 세기
  bell = (u) => (u <= 0 || u >= 1 ? 0 : Math.min(1, u * 5, (1 - u) * 4)) ** 1.5;
function body(R, dt, K, hs) {
  const { S } = R,
    v = S.v,
    I = (R.in ??= { p: sp0(), r: sp0(), lx: sp0(), lz: sp0(), cv: sp0(), nod: sp0(), y: sp0(), x: sp0(), ax: sp0(), az: sp0(), ay: sp0(), pv: V().copy(v), yaw: S.yaw, idle: 0, py: R.root.position.y, hop: sp0(), scan: 0, pump: 0, fling: 0, vy: 0, was: false }),
    fx = sin(S.yaw),
    fz = cos(S.yaw),
    h = Math.max(dt, 0.004);
  const ax = clamp((v.x - I.pv.x) / h, -90, 90),
    ay = clamp((v.y - I.pv.y) / h, -90, 90),
    az = clamp((v.z - I.pv.z) / h, -90, 90);
  I.pv.copy(v);
  spring(I.ax, ax, 16, dt);
  spring(I.az, az, 16, dt);
  spring(I.ay, ay, 12, dt);
  const aF = I.ax.x * fx + I.az.x * fz,
    aL = I.ax.x * fz - I.az.x * fx, // 왼쪽이 양수
    k = ST[R.ci],
    calm = S.ground && !(S.roll > 0) && !(S.down > 0) && !(S.gasp > 0) && !S.tug && !S.atk && !S.cast && !S.bound;
  // 출발은 앞으로, 제동은 뒤로, 방향 전환은 안쪽으로 눕는다. 세상 기준으로 쌓아야 반 바퀴 도는 동안에도 새로 갈 쪽으로 계속 누워 있다
  const ln = calm ? 0.0088 * k : 0;
  spring(I.lx, clamp(I.ax.x * ln, -0.36, 0.36), 13, dt);
  spring(I.lz, clamp(I.az.x * ln, -0.36, 0.36), 13, dt);
  spring(I.cv, calm ? S.yawRate * hs * 0.006 : 0, 10, dt);
  I.p.x = clamp(I.lx.x * fx + I.lz.x * fz, -0.2, 0.26);
  I.r.x = clamp(I.lz.x * fx - I.lx.x * fz - I.cv.x, -0.42, 0.42);
  if (S.ground) K.roll = 0;
  // 멈출 때는 발이 먼저 서고 윗몸은 앞으로 쏠렸다가 돌아온다
  spring(I.nod, calm ? clamp(-aF * 0.009, 0, 0.42) : 0, 8, dt, 0.5);
  // 연석을 오르내릴 때 몸이 순간 이동하지 않게
  const dy = R.root.position.y - I.py;
  I.py = R.root.position.y;
  if (S.ground && I.was && Math.abs(dy) > 0.02 && Math.abs(dy) < 0.5 && !(S.slide && Math.abs(S.v.y) > 1)) I.hop.x -= dy; // 비탈진 전선(toys.js)은 턱이 아니다
  if (!S.ground) {
    I.hop.x *= Math.exp(-12 * dt);
    I.fall = -v.y;
  } else if (!I.was && I.fall > 2.5 && !(S.roll > 0)) I.hop.v -= Math.min(I.fall, 7) * 0.34 * (1 - clamp((S.landPow || 0) * 5, 0, 1)); // 착지 자세가 나오지 않는 낮은 착지도 무릎으로 받는다
  spring(I.hop, 0, 11, dt);
  I.was = S.ground;
  if (calm && !S.jcOn) {
    const brake = clamp(-aF / 34, 0, 1) * clamp(hs / 3, 0, 1),
      go = clamp(aF / 40, 0, 1);
    if (brake > 0.02) {
      const b = brake * 0.8;
      for (const X of LR) {
        mixP('sh', X, b * 0.7, X === 'L' ? -0.75 : -0.25, 0, 0.7);
        mix('el' + X, b * 0.6, -0.75);
        T['kn' + X][0] += 0.35 * b;
      }
      T.spine[0] += 0.22 * b;
      T.head[0] += 0.1 * b;
    }
    const n = I.nod.x,
      y = clamp(S.yawRate * 0.075, -0.75, 0.75); // 돌 때는 고개, 가슴, 골반, 발 순서로 따라온다
    T.pelvis[0] += n * 0.25;
    T.spine[0] += go * 0.16 + n * 0.5;
    T.chest[0] += n * 0.4;
    T.neck[0] -= n * 0.35;
    T.head[0] -= go * 0.14 + n * 0.4;
    T.pelvis[1] -= y;
    T.spine[1] += y * 0.22;
    T.chest[1] += y * 0.28;
    T.neck[1] += y * 0.25;
    T.head[1] += y * 0.35;
    T.spine[2] -= I.r.x * 0.35; // 머리는 수평을 지킨다
    T.head[2] -= I.r.x * 0.45;
  }
  I.drop = clamp(Math.abs(aL) / 45, 0, 1) * 0.07 + clamp(-aF / 40, 0, 1) * 0.07 + Math.max(0, I.nod.x) * 0.16;
  I.hab = 0;
  if (!calm || hs > 0.6 || S.fight || S.jc > 0 || S.land > 0) I.idle = 0;
  else idle(R, (I.idle = G.cine ? Math.min(I.idle + dt, 3) : I.idle + dt), dt); // 연출 카메라가 도는 동안에는 버릇(기지개, 팔 벌리기)이 나오지 않는다: 3.5초 뒤부터 나온다
  if (S.rope.on && !S.wall) swing(R, dt, I);
  else if (I.rope && !S.ground && !S.wall && !(S.zip > 0)) I.fling = 0.42; // 놓는 순간 몸을 던진다
  I.rope = S.rope.on && !S.wall;
  if ((I.fling -= dt) > 0 && !S.trick && !S.ground) {
    const q = bell(1 - I.fling / 0.42) * [1, 0.6, 1, 1.1, 1][R.ci];
    T.spine[0] -= 0.28 * q;
    T.chest[0] -= 0.3 * q;
    T.head[0] -= 0.15 * q;
    for (const X of LR) {
      T['hip' + X][0] += (X === 'L' ? 0.5 : 0.25) * q;
    }
  }
  gaze(R, dt, I, hs);
}
// 스윙의 무게: 최저점에서 눌리고, 꼭대기에서 풀리며, 내려갈 때 다리를 차올린다
function swing(R, dt, I) {
  const { S } = R,
    g = clamp(I.ay.x / 38, -0.45, 1),
    k = [1, 0.7, 0.6, 1.1, 0.9][R.ci],
    press = Math.max(0, g) * k,
    free = Math.max(0, -g) * k,
    F = S.rope.hand === 'L' ? 'R' : 'L';
  if (I.vy < -2 && S.v.y >= -2) I.pump = 0.5;
  I.vy = S.v.y;
  I.pump = Math.max(0, I.pump - dt);
  const p = bell(1 - I.pump / 0.5) * k;
  T.spine[0] += press * 0.2 - free * 0.2 + p * 0.12;
  T.chest[0] += press * 0.12 - free * 0.12;
  T.neck[0] -= press * 0.2;
  for (const X of LR) {
    T['hip' + X][0] += -press * 0.4 - p * 0.85;
    T['kn' + X][0] += press * 0.5 - p * 0.45 + free * 0.2;
    T['cl' + X][2] += sg(X) * press * 0.12;
  }
  T['sh' + F][2] += sg(F) * free * 0.9;
  T['el' + F][0] -= press * 0.4;
}
// 정지: 짝다리로 무게를 옮기고 가끔 버릇이 나온다
function idle(R, t, dt) {
  const c = R.clock,
    a = clamp(t / 1.2, 0, 1),
    s = clamp(sin(c * 0.42 + R.ci) * 2.2, -1, 1) * a,
    u = ((t - 3.5) % 8) / 2.1,
    k = (R.in.hab = t > 3.5 ? bell(u) : 0);
  T.pelvis[2] += s * 0.1;
  T.pelvis[1] += s * 0.1;
  T.spine[2] -= s * 0.13;
  T.spine[1] -= s * 0.05;
  T.chest[2] -= s * 0.05;
  T.head[2] += s * 0.06;
  for (const X of LR) {
    const e = sg(X),
      f = Math.max(0, -s * e); // 무게가 빠진 다리는 무릎이 풀리고 바깥을 향한다
    T['kn' + X][0] += f * 0.3;
    T['hip' + X][0] -= f * 0.14;
    T['hip' + X][1] += e * f * 0.22;
    T['hip' + X][2] -= s * 0.15; // 골반이 기울고 옮겨 가도 발은 그 자리를 디딘다
    T['cl' + X][2] -= e * s * e * 0.05; // 어깨선은 골반과 반대로 기운다
    T['sh' + X][0] += sin(c * 0.9 + e) * 0.03 * a;
    T['sh' + X][2] += e * sin(c * 0.61 + e * 2) * 0.02 * a;
  }
  R.in.shift = s * 0.045;
  if (k <= 0) return;
  const q = sin(c * 9);
  if (R.ci === 0) {
    // 사슬 감은 손목을 돌리며 목을 꺾는다
    mixP('sh', 'R', k, -0.95, 0.1, 0.25);
    mix('elR', k, -1.55);
    mix('wrR', k, q * 0.5, cos(c * 9) * 0.6);
    mix('head', k, 0.05, 0.1, 0.38 * sin(u * PI));
  } else if (R.ci === 1) {
    // 주먹으로 손바닥을 친다
    const hit = Math.max(0, sin(u * PI * 4));
    mixP('sh', 'L', k, -0.75, 0.55, 0.3);
    mix('elL', k, -1.7);
    mixP('sh', 'R', k, -0.65, 0.5 - hit * 0.55, 0.55 - hit * 0.2);
    mix('elR', k, -1.75);
    T.chest[0] += 0.08 * k;
  } else if (R.ci === 2) {
    // 금 간 가면을 손끝으로 짚는다
    mixP('sh', 'R', k, -1.75, 0.35, 0.35);
    mix('elR', k, -2.0);
    mix('head', k, 0.24, -0.18, 0.06);
  } else if (R.ci === 3) {
    // 두 팔을 올려 옆구리를 늘이고 발목을 푼다
    for (const X of LR) {
      mixP('sh', X, k, -2.75, 0, -0.1);
      mix('el' + X, k, -0.5);
    }
    T.spine[2] += 0.28 * sin(u * 2 * PI) * k;
    T.chest[0] -= 0.12 * k;
  } else {
    // 손바닥 위에 별빛을 올려 본다
    mixP('sh', 'L', k, -1.35, 0.25, 0.25);
    mix('elL', k, -1.05);
    mix('wrL', k, -0.9, 0, q * 0.12);
    mix('head', k, 0.12, 0.42);
  }
}
/* ───── 몸 상태 ─────
   숨참(오래 달리거나 싸운 뒤), 비와 눈, 젖은 몸, 과열을 자세에 얹는다. 리그마다 그 자리에서 쌓는 값이라 따로 보내지 않아도 남의 화면에서 같은 자세가 나온다.
   싸울 자세와 기술 자세까지 다 정해진 뒤에 부른다(motion.js) */
const TIRE = [1, 0.3, 0.8, 1.15, 0.9], // 숨이 차는 빠르기. 카르돈은 강화복이 대신 뛴다
  BARE = [1, 0.12, 0.7, 1, 0.4], // 비와 추위를 타는 정도. 카르돈은 갑옷 속이고 셀레인은 추위를 모른다
  BEND = [0.9, 0.2, -0.12, 1.1, 0.14], // 숨을 고를 때 윗몸을 숙이는 깊이. 제피라는 허리에 손을 얹고 뒤로 젖힌다
  SQUAT = [0.3, 0.06, 0, 0.36, 0.03],
  NOD = [-0.15, 0.1, -0.25, -0.7, 0.22]; // 고개. 카젠은 무릎을 짚고도 앞을 본다
export function statePose(R, dt) {
  const { S } = R,
    I = R.in,
    ci = R.ci;
  if (!I) return;
  const hs = Math.hypot(S.v.x, S.v.z),
    busy = S.atk || S.cast || S.roll > 0 || S.hold?.spin,
    work = Math.max(S.ground && !S.slide ? clamp((hs / R.ch.run - 0.62) * 3, 0, 1) : 0, S.wall ? 1 : 0, busy ? 0.8 : 0) * TIRE[ci];
  I.tire = clamp((I.tire || 0) + (work > 0 ? work / 25 : hs < 2 ? -1 / 8 : -1 / 20) * dt, 0, 1); // 전력으로 25초 달리면 다 찬다. 서면 8초에 가라앉는다
  if ((I.skyT = (I.skyT || 0) - dt) < 0) {
    I.skyT = 0.5;
    I.sky = cast(S.p, UP, 14) >= 14 ? 1 : 0; // 지붕이나 다리 밑에서는 젖지 않는다
  }
  const soak = clamp((S.soak || 0) / 2, 0, 1), // 물에서 막 나온 몸
    hot = ci === 1 && S.hot > 0 ? clamp(S.hot / 1.5, 0, 1) : 0;
  I.wet = damp(I.wet || 0, Math.max(SKY.rain * I.sky, soak * 0.8) * BARE[ci], 1.5, dt);
  I.cold = damp(I.cold || 0, SKY.snow * I.sky * BARE[ci], 1.5, dt);
  const ok = S.ground && !(S.down > 0) && !(S.gasp > 0) && !(S.sink > 0) && !S.bound && !S.ride && !S.slide && !S.quake,
    play = R !== G.me || (S.mode === 'play' && !G.cine), // 메뉴와 연출 장면에서는 제멋대로 자세를 잡지 않는다
    free = ok && play && !S.fight && !busy && !S.rope.on && !S.hold && !S.tug && !S.hook?.on && !S.jcOn && !(S.land > 0) && !(S.gun > 0) && !(S.flin > 0),
    st = 1 - R.runW,
    b = ease((Math.max(I.tire, hot * 0.8) - 0.15) / 0.55);
  // 가쁜 숨: 들숨이 짧고 날숨이 길다. 어깨가 들썩이고 가슴이 부푼다
  I.bph = (I.bph || 0) + dt * lerp(1.9, 6.4, b);
  const br = sin(I.bph + 0.45 * sin(I.bph)),
    a = (I.puff = ok ? b * lerp(1, 0.45, R.runW) * (busy ? 0.3 : 1) : 0); // 1인칭 손도 같은 숨을 쉰다(fpHands.js)
  if (a > 0.01) {
    T.chest[0] -= br * 0.075 * a;
    T.spine[0] += (0.04 + br * 0.03) * a;
    T.head[0] += (0.05 + br * 0.04) * a;
    for (const X of LR) {
      T['cl' + X][2] += sg(X) * (0.04 + br * 0.075) * a;
      T['sh' + X][2] += sg(X) * br * 0.03 * a;
    }
  }
  // 멈춰 서서 숨을 고른다. 영웅마다 다르다
  const cb = (I.cb = damp(I.cb || 0, free ? ease((I.tire - 0.5) / 0.3) * st : 0, 5, dt));
  if (cb > 0.3) I.idle = Math.min(I.idle, 1.5); // 숨을 다 고른 뒤에야 버릇이 나온다
  if (cb > 0.01) {
    const d = BEND[ci] * cb,
      c = SQUAT[ci] * cb,
      up = br * 0.05 * cb; // 숨에 맞춰 등이 오르내린다
    T.pelvis[0] += d * 0.45; // 허리를 말지 않고 엉덩이를 빼며 숙인다
    T.spine[0] += d * 0.35 - up;
    T.chest[0] += d * 0.2;
    T.neck[0] += NOD[ci] * 0.4 * cb;
    T.head[0] += NOD[ci] * 0.6 * cb;
    for (const X of LR) {
      T['hip' + X][0] -= c + d * 0.63; // 골반이 숙인 만큼 다리는 되돌리고, 엉덩이가 발보다 뒤에 오도록 조금 더 접는다
      T['kn' + X][0] += c * 2;
      T['an' + X][0] -= c - d * 0.18;
    }
    if (ci === 0) {
      // 애셔: 한 손으로 무릎을 짚고(stateIK) 다른 팔은 늘어뜨린 채 고개를 떨군다
      T.spine[1] -= 0.14 * cb;
      T.chest[2] -= 0.08 * cb;
      mixP('sh', 'L', cb, -0.75, 0, 0.08);
      mix('elL', cb, -0.35);
    }
  }
  // 과열된 강화복: 열을 빼려고 팔을 벌린 채 늘어진다. 가끔 몸을 턴다
  const hw = (I.hw = damp(I.hw || 0, hot && ok && !busy ? (S.fight ? 0.45 : 1) : 0, 4, dt));
  if (hw > 0.01) {
    const q = bell((R.clock * 0.4) % 1) * sin(R.clock * 34) * 0.03 * hw;
    T.spine[0] += 0.24 * hw * st + q;
    T.chest[0] += 0.16 * hw * st;
    T.chest[1] += q * 2;
    T.head[0] += 0.2 * hw * st;
    for (const X of LR) {
      T['sh' + X][2] += sg(X) * 0.26 * hw;
      T['el' + X][0] -= 0.3 * hw * st;
      T['kn' + X][0] += 0.16 * hw * st;
      T['hip' + X][0] -= 0.08 * hw * st;
      T['an' + X][0] -= 0.08 * hw * st;
    }
  }
  // 비와 눈: 어깨를 움츠리고 고개를 숙인다. 눈 속에서는 떨고, 서 있으면 팔짱을 끼거나 손을 분다
  const w = ok ? Math.max(I.wet, I.cold) : 0;
  if (w > 0.01) {
    const sv = sin(R.clock * 41) * Math.max(0, sin(R.clock * 0.9 + ci)) ** 2 * 0.02 * I.cold;
    T.spine[0] += 0.06 * w;
    T.chest[0] += 0.05 * w;
    T.chest[1] += sv;
    T.head[0] += (0.1 + 0.1 * R.runW) * w;
    T.head[1] += sv * 0.8;
    for (const X of LR) {
      T['cl' + X][2] += sg(X) * 0.1 * w;
      T['sh' + X][2] -= sg(X) * 0.05 * w * st;
      T['sh' + X][0] += sv * 1.5;
      T['el' + X][0] -= 0.14 * w * st;
    }
  }
  // 추운데 서 있으면 팔짱을 끼고(카젠은 두 손을 입 앞에 모아 분다) 몸을 옹송그린다. 손은 stateIK 가 붙인다
  const hug = (I.hug = damp(I.hug || 0, free && ci !== 1 && ci !== 4 && (I.idle || 0) > 1 ? ease((I.cold - 0.25) / 0.3) * (1 - cb) : 0, 4, dt));
  if (hug > 0.01) {
    T.spine[0] += 0.07 * hug;
    T.chest[0] += 0.08 * hug;
    T.head[0] += (ci === 3 ? 0.2 : 0.06) * hug;
    for (const X of LR) T['cl' + X][1] += sg(X) * 0.12 * hug; // 어깨를 앞으로 만다
  }
  // 높은 곳에 가만히 서면 도시를 내려다보는 자세를 잡는다. 영웅마다 다르고, 손은 stateIK 가 붙인다
  const ov = (I.ov = damp(I.ov || 0, free && (I.idle || 0) > 2 && S.p.y - HH > 12 && cb < 0.1 && hug < 0.1 && w < 0.4 ? 1 : 0, free && I.idle > 0 ? 2.2 : 9, dt)); // 움직이면 바로 푼다
  if (ov > 0.01) {
    if (ci === 0) {
      // 애셔: 팔짱을 끼고 거리를 굽어본다
      T.chest[0] -= 0.05 * ov;
      T.head[0] += 0.2 * ov;
    } else if (ci === 1) {
      // 카르돈: 주먹을 허리에 얹고 가슴을 편다
      T.spine[0] -= 0.05 * ov;
      T.chest[0] -= 0.09 * ov;
      T.head[0] += 0.04 * ov;
    } else if (ci === 2) {
      // 제피라: 한 손을 허리에 얹고 짝다리로 선다
      T.pelvis[2] += 0.09 * ov;
      T.spine[2] -= 0.12 * ov;
      T.head[2] += 0.1 * ov;
    } else if (ci === 3) {
      // 카젠: 난간 위 짐승처럼 쪼그려 앉아 두 팔을 무릎에 걸친다
      T.pelvis[0] += 0.3 * ov;
      T.spine[0] += 0.32 * ov;
      T.head[0] -= 0.5 * ov;
      for (const X of LR) {
        mix('hip' + X, ov, -2.15, 0, sg(X) * 0.32);
        mix('kn' + X, ov, 2.35);
        mix('an' + X, ov, -0.5);
      }
    } else {
      // 셀레인: 뒷짐을 지고 하늘을 올려다본다
      T.chest[0] -= 0.06 * ov;
      T.head[0] -= 0.22 * ov;
    }
  }
  // 아주 높은 데서 떨어지면 윗몸을 더 숙이고 한 손으로 땅을 짚는다(애셔, 카르돈, 카젠). 제피라와 셀레인은 가볍게 내려선다
  const hard = (I.hard = damp(I.hard || 0, ok && S.land > 0.16 && ci !== 2 && ci !== 4 ? clamp((S.landPow - 0.72) / 0.2, 0, 1) : 0, 16, dt));
  if (hard > 0.01) {
    T.spine[0] += 0.3 * hard;
    T.chest[0] += 0.22 * hard;
    T.neck[0] -= 0.25 * hard;
    T.head[0] -= 0.3 * hard;
  }
  // 물에서 막 나왔으면 몸을 턴다
  const dry = S.soak > 9.6 && ok && !busy ? bell((12 - S.soak) / 2.4) : 0;
  if (dry > 0.01) {
    const q = sin(R.clock * 26) * dry;
    T.spine[1] += q * 0.22;
    T.chest[1] -= q * 0.16;
    T.head[1] += q * 0.3;
    for (const X of LR) {
      T['sh' + X][2] += sg(X) * 0.3 * dry;
      T['wr' + X][0] += q * 0.5;
    }
  }
}
// 숨을 고를 때 손이 가는 곳 [손, 뼈, 옆, 위, 앞]: 애셔는 한쪽 무릎, 제피라는 허리, 카젠은 두 무릎, 셀레인은 가슴
const REST = [
  [['R', 'kn', 0, 0.1, 0.07]],
  [],
  [
    ['L', 'hip', 0.1, 0.1, 0.02],
    ['R', 'hip', 0.1, 0.1, 0.02],
  ],
  [
    ['L', 'kn', 0, 0.1, 0.07],
    ['R', 'kn', 0, 0.1, 0.07],
  ],
  [['L', 'chest', -0.03, 0.05, 0.13]],
];
// 추울 때: 팔짱. 카젠은 두 손을 입 앞에 모은다
const CROSS = [
    ['L', 'chest', -0.12, -0.03, 0.15],
    ['R', 'chest', -0.12, -0.1, 0.18],
  ],
  BLOW = [
    ['L', 'head', 0.03, -0.02, 0.17],
    ['R', 'head', 0.03, -0.02, 0.17],
  ];
// 손은 몸에 닿아야 하므로 다리가 놓인 뒤(footLock)에 역운동학으로 붙인다
function reach(R, list, w, rub) {
  const sc = R.ch.scale,
    fx = sin(R.S.yaw),
    fz = cos(R.S.yaw);
  for (const [X, n, side, up, fw] of list) {
    (R.J[n + X] || R.J[n]).getWorldPosition(_a);
    const s = sg(X) * side,
      y = rub ? sin(R.clock * 7 + sg(X)) * 0.025 : 0; // 팔뚝을 문지른다
    _a.set(_a.x + (fz * s + fx * fw) * sc, _a.y + (up + y) * sc, _a.z + (-fx * s + fz * fw) * sc);
    armIK(R, X, _a, ease(w), true, 0, rub && _h.set(fz * sg(X) * 0.45, -0.85, -fx * sg(X) * 0.45)); // 팔짱 낀 팔꿈치는 아래로 떨어진다
  }
}
// 내려다보는 자세: 팔짱, 허리에 얹은 주먹, 한 손만 허리, 무릎에 걸친 팔, 뒷짐
const PERCH = [
  CROSS,
  REST[2],
  [REST[2][0]],
  [
    ['L', 'kn', 0.02, 0.1, 0.05],
    ['R', 'kn', 0.02, 0.1, 0.05],
  ],
  [
    ['L', 'pelvis', -0.05, 0.02, -0.15],
    ['R', 'pelvis', -0.05, -0.02, -0.16],
  ],
];
export function stateIK(R) {
  const I = R.in,
    S = R.S;
  if (S.trick?.over && !S.ground) plant(R, S.trick);
  if (!I) return;
  if (I.cb > 0.02) reach(R, REST[R.ci] || [], I.cb);
  const loose = 1 - (I.hab || 0), // 버릇이 나오는 동안은 손을 풀어 준다
    ov = (I.ov || 0) * loose;
  if (I.hug * loose > 0.02) reach(R, R.ci === 3 ? BLOW : CROSS, I.hug * loose, true);
  if (ov > 0.02) reach(R, PERCH[R.ci] || [], ov);
  if (I.hard > 0.02) {
    const sc = R.ch.scale,
      fx = sin(S.yaw),
      fz = cos(S.yaw);
    armIK(R, 'R', _a.set(S.p.x + (fx * 0.42 - fz * 0.2) * sc, S.p.y - HH + 0.06, S.p.z + (fz * 0.42 + fx * 0.2) * sc), ease(I.hard), true);
  }
}
/* 시선: 몸보다 눈과 머리가 먼저 간다. 가까운 적 > 줄 목표 > 나아갈 방향 > 카메라 */
function gaze(R, dt, I, hs) {
  const { S } = R;
  let yaw = null,
    pit = 0,
    on = !(S.bound || S.roll > 0 || S.down > 0 || S.gasp > 0 || S.sink > 0 || S.trick || S.wall || S.slam || S.glide || S.fly || S.gun > 0 || S.atk || S.cast);
  if ((I.scan -= dt) < 0) {
    I.scan = 0.25;
    I.see = null;
    let b = 22 * 22;
    for (const f of foes) {
      if (f.st === 'off' || !(f.hp > 0)) continue;
      const d = f.p.distanceToSquared(S.p);
      if (d < b) (b = d), (I.see = f);
    }
    // 적이 없으면 앞쪽 가까이 있는 사람
    I.eye = null;
    if (!I.see && S.ground) {
      const fx = sin(S.yaw),
        fz = cos(S.yaw);
      b = 36;
      for (const c of crowd) {
        const dx = c.p.x - S.p.x,
          dz = c.p.z - S.p.z,
          d = dx * dx + dz * dz;
        if (d < b && d > 0.6 && Math.abs(c.p.y - S.p.y + HH) < 1.5 && dx * fx + dz * fz > -0.3 * Math.sqrt(d)) (b = d), (I.eye = c);
      }
    }
  }
  const peek = !I.see && !S.rope.on && I.eye && hs < 4 && (I.gl = ((I.gl || 0) + dt) % 5.5) < 2, // 지나가는 사람은 이따금 잠깐만 쳐다본다
    at = I.see ? _a.copy(I.see.p).setY(I.see.p.y + 1.4) : S.rope.on ? _a.copy(S.rope.a) : peek ? _a.copy(I.eye.p).setY(I.eye.p.y + 1.5) : null;
  if (at) {
    at.sub(S.p).y -= 0.65;
    yaw = Math.atan2(at.x, at.z);
    pit = clamp(-Math.atan2(at.y, Math.hypot(at.x, at.z)), -0.6, 0.45) * (I.see || peek ? 1 : 0.35);
  } else if (S.wish?.lengthSq() && hs > 0.5) yaw = Math.atan2(S.wish.x, S.wish.z);
  else if (S.ground && hs < 0.6 && R === G.me && S.mode === 'play' && !cam.fp) {
    yaw = cam.yaw;
    pit = clamp(cam.pitch - 0.18, -0.3, 0.4) * 0.6;
  }
  let d = yaw === null ? 0 : wrap(yaw - S.yaw);
  const go = !at && S.wish?.lengthSq() && hs > 0.5; // 나아갈 쪽이 등 뒤면 고개부터 돌리고 몸이 따라 돈다
  if (Math.abs(d) > 2.2 && !go) d = 0; // 등 뒤까지 돌아보지는 않는다
  spring(I.y, on ? clamp(d, -1.15, 1.15) : 0, go ? 16 : 9, dt);
  spring(I.x, on ? pit : 0, 9, dt);
  T.chest[1] += I.y.x * 0.16;
  T.neck[1] += I.y.x * 0.3;
  T.head[1] += I.y.x * 0.46;
  T.head[0] += I.x.x * 0.6;
  T.neck[0] += I.x.x * 0.3;
}

/* ───── 발 고정 ─────
   디딘 발은 땅의 한 점에 잠그고 몸이 그 위를 지나간다. 상태가 바뀔 때 남은 차이는 서서히 없앤다 */
const _h = V(),
  _c = V(),
  _t2 = V(),
  _d = V(),
  _f = V(),
  _b2 = V(),
  _x = V(),
  _y = V(),
  _z = V(),
  _q2 = Q(),
  _q3 = Q(),
  _m = new Matrix4(),
  ease = (u) => ((u = clamp(u, 0, 1)), u * u * (3 - 2 * u));
function floorAt(x, z, y) {
  let m = 0;
  for (const b of near(x, z, x, z)) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= y + 0.42) m = Math.max(m, b.y1);
  return m < y - 0.42 ? y : m;
}
// 신발 뒤축과 앞코가 발목 뼈, 발끝 뼈에서 뻗은 길이와 바닥 폭의 절반(진짜 모델에서 잰 값). 발을 기울이면 이 끝이 먼저 땅에 닿는다
export const SOLE = [
  [0.075, 0.088, 0.055],
  [0.135, 0.111, 0.075],
  [0.057, 0.084, 0.048],
  [0.076, 0.087, 0.055],
  [0.054, 0.08, 0.055],
];
const foot0 = () => ({ s: '', p: V(), from: V(), yaw: 0, fy: 0, u: 0, res: V(), out: V(), w: 0, pit: 0 });
export function rootShift(R) {
  // 기운 만큼 골반도 따라가 발 위에 무게가 실린다
  const I = R.in,
    s = R.S;
  if (!I) return 0;
  const f = sin(I.p.x) * 0.45,
    l = -sin(I.r.x) * 0.45 + (I.shift || 0);
  I.shift = 0;
  if (s.ground) {
    R.root.position.x += sin(s.yaw) * f + cos(s.yaw) * l;
    R.root.position.z += cos(s.yaw) * f - sin(s.yaw) * l;
  }
  const w = R.fon ? ease(R.fw || 0) : R.fw || 0; // 골반은 다리가 받아 주는 만큼만 낮춘다. 발을 떼는 동작(회피, 구르기)으로 넘어갈 때 그대로 두면 발이 땅에 묻힌다
  return (I.hop.x < 0 ? I.hop.x * w : I.hop.x) - (R.sag || 0) * w - (R.dip || 0);
}
// 발을 땅에 붙일지와 그 세기. 골반 높이를 정하기 전에 알아야 해서 먼저 따로 부른다(motion.js)
export function footOn(R, dt) {
  const S = R.S,
    hs = Math.hypot(S.v.x, S.v.z),
    act = S.atk || S.cast || (S.hook?.on && !S.hold),
    on = (R.fon =
      S.ground && !S.roof && R.lift == null && (Math.abs(sin(R.turn.y / 2)) < 0.1 || R.sp || S.tossT > 0) && !(S.roll > 0) && !(S.down > 0) && !S.slide && !S.tug && !S.quake && !(S.dash > 0) && !(S.land > 0 && hs > 2.5) && !(act && hs > 1.5));
  R.fw = damp(R.fw || 0, on ? 1 : 0, on ? (S.land > 0 ? 28 : 16) : 26, dt);
  return on ? ease(R.fw) : R.fw;
}
export function footLock(R, dt) {
  const { S, J, root } = R,
    sc = R.ch.scale,
    hs = Math.hypot(S.v.x, S.v.z),
    F = (R.ft ??= { L: foot0(), R: foot0() }),
    act = S.atk || S.cast || (S.hook?.on && !S.hold),
    ty = S.yaw + R.turn.y, // 몸통째 도는 공격은 발도 함께 돈다
    on = R.fon;
  if (!on) {
    F.L.s = F.R.s = '';
    R.sag = damp(R.sag || 0, 0, 14, dt);
    if (R.fw < 0.02 || !S.ground) {
      R.fw = F.L.pit = F.R.pit = 0; // 다시 디딜 때 예전에 들었던 뒤꿈치가 남아 발끝이 묻히지 않게
      return;
    }
  }
  // 회피나 착지가 끝나 거의 멈췄으면 걸음을 잇지 않고 선 자리에서 고쳐 딛는다. 걸음 위상에 맞추려고 두 발을 엇바꾸면 땅속으로 지나간다. 남의 영웅은 wish 를 보내지 않아 걷는 중인지 알 수 없다
  R.halt = on && R === G.me && hs < 2.5 && !S.wish.lengthSq() && (R.halt || R.fw < 0.3);
  const mv = hs > 0.9 && !act && !R.halt,
    base = S.p.y - HH,
    fx = sin(S.yaw),
    fz = cos(S.yaw),
    cyc = R.cyc || 1.5,
    phi = R.phi,
    rp = root.position,
    max = (TH + SH) * sc * 0.992;
  // 걸음 방향은 몸보다 살짝 늦게 돌아 발이 튀지 않는다
  const D = (R.vd ??= V(fx, 0, fz)).lerp(_c.set(mv ? S.v.x / hs : fx, 0, mv ? S.v.z / hs : fz), 1 - Math.exp(-13 * dt)),
    vx = D.x,
    vz = D.z;
  let sag = R.in?.drop || 0;
  _c.copy(rp).sub((R.lrp ??= V().copy(rp)));
  R.lrp.copy(rp);
  if (_c.lengthSq() > 1) _c.set(0, 0, 0);
  for (const X of LR) {
    const o = F[X],
      other = F[X === 'L' ? 'R' : 'L'],
      s = sg(X),
      an = _a.setFromMatrixPosition(J['an' + X].matrixWorld),
      ax = an.x,
      ay = an.y,
      az = an.z,
      side = (ax - rp.x) * fz - (az - rp.z) * fx; // 몸 기준 옆 간격
    let kind,
      pit = 0,
      lock = 0;
    if (R.sp) {
      // 잡은 사람을 돌리는 동안: 반 바퀴마다 두 발을 번갈아 옮겨 딛는다. 디딘 발은 몸보다 45도 앞에 놓여 몸이 지나갈 때까지 땅에 붙어 있다
      const c = (R.sp.n / PI + (X === 'L' ? 0 : 0.5)) % 1,
        a = PI * (c < 0.5 ? 0.25 - c : ease(c * 2 - 1) / 2 - 0.25),
        dx = ax - rp.x,
        dz = az - rp.z,
        b = ty + s * 1.35 + a, // 두 발은 축의 양옆에 있어 서로 엇갈리지 않는다
        l = Math.max(0.13, Math.abs(dx * cos(ty) - dz * sin(ty)));
      kind = c < 0.5 ? 'plant' : 'swing';
      if (kind === 'swing' || o.s !== 'plant') {
        _t2.set(rp.x + sin(b) * l, 0, rp.z + cos(b) * l);
        _t2.y = floorAt(_t2.x, _t2.z, base);
        o.p.copy(_t2);
        o.yaw = ty + a;
      }
      _t2.copy(o.p);
      if (c > 0.5) _t2.y += sin((c * 2 - 1) * PI) * 0.09;
      pit = c < 0.5 ? 0.25 : 0.5;
      lock = 1;
    } else if (mv) {
      const q = wrap(S.phase + (X === 'L' ? 0 : PI) - R.pm),
        stance = Math.abs(q) < phi;
      kind = stance ? 'plant' : 'swing';
      if (stance) {
        if (o.s !== 'plant') {
          const k = (-q / (2 * PI)) * cyc;
          const sd = side * lerp(1, 0.7, clamp(hs / R.ch.run, 0, 1));
          o.p.set(rp.x + fz * sd + vx * k, 0, rp.z - fx * sd + vz * k);
          o.p.y = floorAt(o.p.x, o.p.z, base);
          o.yaw = S.yaw;
        }
        o.yaw = S.yaw + clamp(wrap(o.yaw - S.yaw), -0.45, 0.45);
        const e = (q / phi + 1) / 2;
        pit = 0.95 * Math.max(0, (e - 0.55) / 0.45) ** 1.6 * lerp(0.6, 1, clamp(hs / 6, 0, 1)) - (hs < 5 ? 0.28 * Math.max(0, 1 - e * 6) : 0);
        _t2.copy(o.p);
      } else {
        let u = q - phi;
        if (u < 0) u += 2 * PI;
        u /= 2 * PI - 2 * phi;
        // 떼는 발: 뒤꿈치를 엉덩이 쪽으로 접어 올렸다가 무릎을 앞으로 뻗는다
        const run = clamp(hs / R.ch.run, 0, 1),
          k = (phi / (2 * PI)) * cyc,
          z = lerp(-k * 1.12, k * 0.88, ease(u)) - 0.16 * run * sin(u * PI) * (1 - u),
          up = sin(PI * u ** 0.8) * (0.07 + run * run * 0.24 * RUN[R.ci].knee) * sc,
          sd = side * lerp(1, 0.7, run);
        _t2.set(rp.x + fz * sd + vx * z, 0, rp.z - fx * sd + vz * z);
        _t2.y = floorAt(_t2.x, _t2.z, base);
        _t2.y += Math.min(up, Math.max(0, J['hip' + X].matrixWorld.elements[13] - _t2.y - 0.45 * sc)); // 몸이 낮은 채로 달려 나갈 때 발이 엉덩이 높이까지 올라가면 무릎이 옆으로 뒤집힌다
        pit = (1 - u) ** 1.3 * (0.55 + run * 0.7) - 0.22 * u * (1 - run * 0.7);
      }
      lock = 1;
    } else if (ay - base + (R.sag || 0) > (FOOT + (o.s === 'free' ? 0.12 : 0.2)) * sc && !S.jcOn && !(S.land > 0 && X === 'L')) {
      kind = 'free'; // 일부러 든 발(학 자세, 발차기, 내려설 때 발끝으로 받치는 뒷발). 뒤꿈치만 든 뒷발이 경계에서 떴다 붙었다 하지 않게 드는 기준이 내리는 기준보다 높다
      _t2.set(ax, ay - FOOT * sc, az);
    } else {
      // 서 있을 때: 어긋난 발만 한 발씩 옮긴다
      const hit = S.land > 0; // 내려선 발은 닿은 자리에 그대로 디딘다
      if (hit && !o.s) {
        o.p.set(ax, floorAt(ax, az, base), az);
        o.yaw = S.yaw;
      }
      const far = o.s === 'plant' ? Math.hypot(o.p.x - ax, o.p.z - az) : hit && !o.s ? 0 : 9,
        turn = Math.abs(wrap(o.yaw - S.yaw));
      kind = o.s === 'step' ? 'step' : 'plant';
      if (o.s !== 'step' && (far > (hit ? 0.3 : (R.in?.idle || 0) < 0.7 ? 0.1 : 0.22) || turn > 0.5) && !(other.s === 'step' && far < 0.55)) {
        kind = 'step';
        o.u = 0;
        o.from.copy(o.s ? _b2.copy(o.out).setY(o.out.y - FOOT * sc) : _b2.set(ax, base, az));
        o.fy = o.s ? o.yaw : S.yaw;
      }
      if (kind === 'step') {
        o.u += dt / 0.24;
        const e = ease(o.u);
        _t2.set(lerp(o.from.x, ax, e), 0, lerp(o.from.z, az, e));
        const fl = floorAt(_t2.x, _t2.z, base);
        _t2.y = Math.max(fl, lerp(o.from.y, fl, e)) + sin(Math.min(1, o.u) * PI) * clamp(0.065 + fl - o.from.y, 0, 0.065); // 이미 떠 있던 발은 더 들지 않고 내려온다
        o.yaw = o.fy + wrap(S.yaw - o.fy) * e;
        pit = sin(Math.min(1, o.u) * PI) * 0.3;
        if (o.u >= 1) {
          kind = 'plant';
          o.p.copy(_t2);
        }
      } else _t2.copy(o.p);
      lock = 1;
    }
    // 뒤꿈치를 들면 발볼을 축으로 돈다
    const to = kind === 'plant' || kind === 'step' || R.sp ? o.yaw : ty,
      yaw = (o.y = o.s ? o.y + wrap(to - o.y) * (1 - Math.exp(-(R.sp ? 60 : 24) * dt)) : to),
      sy = sin(yaw),
      cy = cos(yaw);
    o.pit = damp(o.pit, pit, 34, dt);
    const p = o.pit,
      z = p > 0 ? 0.115 * (1 - cos(p)) + 0.045 * sin(p) : 0,
      y = p > 0 ? 0.035 + 0.045 * cos(p) + 0.115 * sin(p) : FOOT * cos(p) - (SOLE[R.ci] ?? SOLE[0])[0] * sin(p);
    _t2.x += sy * z * sc;
    _t2.z += cy * z * sc;
    _t2.y += (kind === 'free' ? FOOT : y) * sc;
    if (kind !== o.s) {
      if (o.s) {
        o.res.copy(o.out).sub(_t2);
        if (o.s === 'swing' || o.s === 'free') o.res.add(_c); // 공중의 발은 몸과 함께 움직이던 중이었다
      }
      else o.res.set(0, 0, 0);
      if (o.res.lengthSq() > 0.6) o.res.set(0, 0, 0);
      o.s = kind;
    }
    o.res.multiplyScalar(Math.exp(-(kind === 'plant' ? (hs > 5 ? 45 : 26) : 13) * dt));
    _t2.add(o.res);
    if (kind === 'swing' && dt > 0) {
      // 부딪혀 속도가 갑자기 바뀌어도 떠 있는 발은 순간 이동하지 않는다
      _d.copy(_t2).sub(o.out).sub(_c);
      const l = _d.length(),
        cap = (R.sp ? 16 : 9 + hs * 0.9) * dt;
      if (l > cap && l < 1.5) {
        _d.multiplyScalar(cap / l - 1);
        _t2.add(_d);
        o.res.add(_d);
      }
    }
    // 다리가 모자라면 골반을 낮추고, 그래도 멀면 발을 뗀다
    _h.setFromMatrixPosition(J['hip' + X].matrixWorld);
    _d.copy(_t2).sub(_h);
    const flat = Math.hypot(_d.x, _d.z);
    if (_d.length() > max && kind !== 'free') sag = Math.max(sag, (R.sag || 0) + -_d.y - Math.sqrt(Math.max(0.25 * sc * sc, max * max - flat * flat)));
    o.out.copy(_t2);
    const w = on ? ease(R.fw) : R.fw, // 막 디딜 때 다리가 튀지 않게 천천히 붙는다
      A = TH * sc,
      B = SH * sc,
      raw = _d.length(),
      soft = max * 0.95,
      len = Math.max(0.25 * sc, raw > soft ? soft + (max - soft) * (1 - Math.exp((soft - raw) / (max - soft))) : raw); // 다 펴지기 직전에 무릎이 튀지 않게
    _d.normalize();
    _f.set(sin(ty + s * 0.09), 0, cos(ty + s * 0.09));
    const c = clamp((A * A + len * len - B * B) / (2 * A * len), -1, 1),
      kn = PI - Math.acos(clamp((A * A + B * B - len * len) / (2 * A * B), -1, 1));
    _b2.copy(_f).addScaledVector(_d, -_f.dot(_d)).normalize();
    _y.copy(_d).multiplyScalar(-c).addScaledVector(_b2, -Math.sqrt(1 - c * c));
    _x.crossVectors(_b2, _d).normalize();
    _z.crossVectors(_x, _y);
    const hip = J['hip' + X],
      kj = J['kn' + X],
      aj = J['an' + X];
    _q2.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    _q3.setFromRotationMatrix(_m.extractRotation(hip.parent.matrixWorld)).invert();
    hip.quaternion.slerp(_q3.multiply(_q2), w);
    kj.rotation.set(clamp(lerp(kj.rotation.x, kn, w), 0.02, 2.5), 0, 0);
    hip.updateMatrixWorld(true);
    o.w = damp(o.w, lock, 22, dt);
    if (o.w * w > 0.01) {
      _q2.setFromAxisAngle(UP, yaw + s * 0.09).multiply(_q3.setFromAxisAngle(_x.set(1, 0, 0), p));
      _q3.setFromRotationMatrix(_m.extractRotation(kj.matrixWorld)).invert();
      aj.quaternion.slerp(_q3.multiply(_q2), o.w * w);
      const to = J['to' + X];
      to.rotation.x = lerp(to.rotation.x, -Math.max(0, p) * 0.9, o.w * w);
      aj.updateMatrixWorld(true);
    }
  }
  R.sag = damp(R.sag || 0, clamp(sag, 0, 0.3), sag > (R.sag || 0) ? 17 : 8, dt);
}
