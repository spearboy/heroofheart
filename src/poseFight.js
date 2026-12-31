// 전투와 부상 자세. 관절 목표 T 를 덮어쓴다
import { G, HH, PI, S as ME, V, cam, clamp, cos, damp, lerp, sin, wrap } from './core.js';
import { T, armIK, pair } from './motion.js';
import { dust, emit, rv, smokeUp, spark } from './fx.js';
import { eye } from './loop.js';
import { TN, TS } from './rig.js';

const _p = V(),
  _q = V(),
  _f = V(),
  _r = V(),
  _u = V();
/* 한 동작 = {p 골반, s 허리, c 가슴, h 고개: [x, y], aL aR 팔: [어깨 x, 벌림, 팔꿈치], lL lR 다리: [엉덩이 x, 벌림, 무릎]} */
// 다리나 팔 앞쪽은 음수, 몸통 y 양수는 오른쪽 어깨가 앞으로
const STANCE = [
  // 애셔: 옆으로 선 사슬잡이. 카르돈: 묵직한 권투. 제피라: 한 발로 선 곡예사. 카젠: 통통 튀는 낮은 자세. 셀레인: 손바닥을 편 술사
  {
    p: [0.08, -0.3],
    s: [0.16, 0.08],
    c: [0.1, 0.15],
    h: [-0.08, 0.1],
    aL: [-0.95, 0.22, -1.05],
    aR: [0.35, 0.5, -1.35],
    lL: [-0.6, 0.12, 0.75],
    lR: [0.22, 0.2, 0.55],
  },
  {
    p: [0.1, -0.12],
    s: [0.2, 0],
    c: [0.16, 0],
    h: [-0.16, 0.05],
    aL: [-0.95, 0.32, -1.75],
    aR: [-0.8, 0.36, -1.95],
    lL: [-0.6, 0.3, 0.85],
    lR: [-0.12, 0.34, 0.8],
  },
  {
    p: [0, -0.35],
    s: [-0.06, 0.12],
    c: [-0.08, 0.15],
    h: [0.02, 0.1],
    aL: [-1.25, 0.5, -0.45],
    aR: [-0.1, 1.25, -0.55],
    lL: [-1.05, 0.1, 1.5],
    lR: [0.02, 0.04, 0.16],
  },
  {
    p: [0.14, -0.4],
    s: [0.34, 0.14],
    c: [0.16, 0.2],
    h: [-0.32, 0.1],
    aL: [-1.05, 0.12, -1.75],
    aR: [-0.35, 0.3, -2.0],
    lL: [-0.95, 0.16, 1.2],
    lR: [0.1, 0.24, 0.95],
  },
  {
    p: [0, -0.22],
    s: [-0.04, 0.1],
    c: [-0.06, 0.1],
    h: [0.05, 0.08],
    aL: [-1.35, 0.1, -0.5],
    aR: [-0.3, 0.55, -1.7],
    lL: [-0.28, 0.06, 0.25],
    lR: [0.16, 0.05, 0.3],
  },
];
const DEEP = { lL: [-1.35, 0.3, 1.65], lR: [-0.75, 0.35, 1.75] };
// 오른손 기준. 왼쪽은 거울로 뒤집는다. [예비, 타격, 회전 바퀴]
const MOVE = {
  R: [
    { s: [0.05, -0.3], c: [0, -0.45], aR: [0.75, 0.3, -2.1], aL: [-1.15, 0.1, -1.2], lL: [-0.45, 0.12, 0.5], lR: [0.2, 0.14, 0.6] },
    {
      s: [0.16, 0.38],
      c: [0.1, 0.5],
      h: [-0.15, -0.5],
      aR: [-1.6, -0.06, -0.06],
      aL: [-0.25, 0.3, -2.05],
      lL: [-0.85, 0.1, 0.95],
      lR: [0.6, 0.1, 0.18],
    },
  ],
  whipR: [
    { s: [-0.05, -0.45], c: [-0.05, -0.6], h: [0, 0.6], aR: [-0.7, 1.75, -0.75], aL: [-0.9, 0.3, -1.0], lL: [-0.5, 0.15, 0.5], lR: [0.15, 0.2, 0.7] },
    {
      s: [0.2, 0.45],
      c: [0.12, 0.6],
      h: [-0.1, -0.6],
      aR: [-1.35, -0.45, -0.12],
      aL: [0.4, 0.7, -0.9],
      lL: [-0.9, 0.12, 1.0],
      lR: [0.45, 0.2, 0.35],
    },
  ],
  upper: [
    { s: [0.45, -0.35], c: [0.2, -0.4], h: [-0.4, 0.4], aR: [0.45, 0.25, -1.6], aL: [-0.9, 0.2, -1.8], ...DEEP },
    {
      p: [-0.1, 0.3],
      s: [-0.18, 0.3],
      c: [-0.2, 0.4],
      h: [-0.25, -0.3],
      aR: [-2.65, 0.02, -0.75],
      aL: [0.3, 0.4, -1.6],
      lL: [-0.15, 0.1, 0.12],
      lR: [0.35, 0.12, 0.3],
    },
  ],
  slam: [
    {
      p: [-0.1, 0],
      s: [-0.25, 0],
      c: [-0.25, 0],
      h: [0.1, 0],
      aR: [-2.95, 0.15, -0.7],
      aL: [-2.95, 0.15, -0.7],
      lL: [-0.3, 0.2, 0.3],
      lR: [0.15, 0.2, 0.25],
    },
    { p: [0.25, 0], s: [0.62, 0], c: [0.35, 0], h: [-0.55, 0], aR: [-1.15, 0.02, -0.1], aL: [-1.15, 0.02, -0.1], ...DEEP },
  ],
  spin: [
    { s: [0.1, -0.5], c: [0.05, -0.5], aR: [-0.5, 1.6, -0.5], aL: [-1.1, -0.2, -1.5], lL: [-0.6, 0.15, 0.9], lR: [-0.1, 0.2, 0.9] },
    { s: [0.12, 0.2], c: [0.05, 0.25], aR: [-0.45, 1.5, -0.08], aL: [-0.35, 1.45, -0.1], lL: [-0.55, 0.3, 0.7], lR: [0.3, 0.4, 0.5] },
    1,
  ],
  kickR: [
    { s: [0.1, -0.15], c: [0.1, -0.15], aR: [-0.6, 0.4, -1.7], aL: [-1.0, 0.2, -1.6], lR: [-1.55, 0.05, 2.0], lL: [-0.1, 0.05, 0.3] },
    {
      p: [-0.3, 0.3],
      s: [-0.1, -0.2],
      c: [0.05, -0.3],
      h: [0.1, 0],
      aR: [0.5, 0.6, -0.8],
      aL: [-0.9, 0.5, -1.2],
      lR: [-1.7, 0.02, 0.08],
      lL: [0.25, 0.05, 0.2],
    },
  ],
  spinK: [
    { s: [0.15, 0.4], c: [0.1, 0.4], aR: [-0.9, 0.1, -1.7], aL: [-0.7, 0.2, -1.8], lR: [-1.2, 0.4, 1.9], lL: [-0.3, 0.1, 0.55] },
    { p: [0.1, 0], s: [0.05, -0.2], c: [0, -0.2], aR: [0.2, 1.0, -0.5], aL: [-0.5, 1.2, -0.5], lR: [-1.0, 1.15, 0.08], lL: [0.05, 0.1, 0.25] },
    1,
  ],
  palmR: [
    { s: [0, -0.25], c: [-0.05, -0.4], aR: [0.25, 0.45, -2.2], aL: [-1.45, 0.05, -0.4], lL: [-0.35, 0.05, 0.4], lR: [0.2, 0.05, 0.4] },
    { s: [0.05, 0.3], c: [0.02, 0.42], h: [0, -0.4], aR: [-1.55, 0, -0.1], aL: [0.3, 0.8, -0.6], lL: [-0.65, 0.05, 0.65], lR: [0.4, 0.05, 0.1] },
  ],
  palm2: [
    { s: [0.1, -0.5], c: [0, -0.35], aR: [0.35, 0.3, -2.1], aL: [0.0, 0.2, -2.1], lL: [-0.5, 0.15, 0.9], lR: [0.05, 0.2, 0.9] },
    { s: [0.18, 0], c: [0.12, 0], h: [-0.2, 0], aR: [-1.5, 0.02, -0.15], aL: [-1.5, 0.02, -0.15], lL: [-1.0, 0.12, 1.1], lR: [0.6, 0.12, 0.12] },
  ],
  stomp: [
    {
      p: [-0.1, 0],
      s: [-0.12, 0],
      c: [-0.1, 0],
      h: [0.15, 0],
      aR: [-0.5, 1.2, -1.5],
      aL: [-0.5, 1.2, -1.5],
      lR: [-1.95, 0.25, 1.9],
      lL: [0.05, 0.12, 0.25],
    },
    {
      p: [0.25, 0],
      s: [0.3, 0],
      c: [0.2, 0],
      h: [-0.4, 0],
      aR: [0.35, 0.75, -0.7],
      aL: [0.35, 0.75, -0.7],
      lR: [-1.05, 0.3, 1.25],
      lL: [-0.75, 0.4, 1.35],
    },
  ],
  sky: [
    { s: [0.35, 0], c: [0.25, 0], h: [0.2, 0], aR: [-0.7, -0.35, -1.9], aL: [-0.7, -0.35, -1.9], ...DEEP },
    {
      p: [-0.1, 0],
      s: [-0.2, 0],
      c: [-0.25, 0],
      h: [-0.35, 0],
      aR: [-2.7, 0.55, -0.12],
      aL: [-2.7, 0.55, -0.12],
      lL: [-0.2, 0.2, 0.15],
      lR: [0.2, 0.2, 0.1],
    },
  ],
  open: [
    { s: [0.25, 0], c: [0.25, 0], h: [0.15, 0], aR: [-1.2, -0.55, -1.9], aL: [-1.2, -0.55, -1.9], lL: [-0.5, 0.1, 0.8], lR: [-0.2, 0.1, 0.8] },
    { s: [-0.15, 0], c: [-0.3, 0], h: [-0.25, 0], aR: [-0.1, 1.45, -0.15], aL: [-0.1, 1.45, -0.15], lL: [-0.25, 0.35, 0.35], lR: [0.1, 0.35, 0.3] },
  ],
  flex: [
    { s: [0.35, 0], c: [0.3, 0], h: [0.2, 0], aR: [-0.6, -0.3, -1.7], aL: [-0.6, -0.3, -1.7], lL: [-0.8, 0.4, 1.2], lR: [-0.5, 0.4, 1.2] },
    { s: [-0.1, 0], c: [-0.25, 0], h: [-0.2, 0], aR: [-0.1, 1.15, -2.1], aL: [-0.1, 1.15, -2.1], lL: [-0.5, 0.45, 0.8], lR: [-0.2, 0.45, 0.75] },
  ],
  touch: [
    { s: [0.1, -0.2], c: [0, -0.3], aR: [-2.8, 0.3, -0.4], aL: [-0.4, 0.8, -0.8], lL: [-0.5, 0.1, 0.5], lR: [0.2, 0.15, 0.4] },
    {
      p: [0.35, 0],
      s: [0.65, 0.2],
      c: [0.3, 0.25],
      h: [-0.65, 0],
      aR: [-1.35, 0.1, -0.08],
      aL: [0.7, 0.8, -0.4],
      lL: [-1.75, 0.2, 2.0],
      lR: [-0.35, 0.15, 1.9],
    },
  ],
  dash: [
    {
      p: [0.2, -0.2],
      s: [0.4, 0],
      c: [0.2, 0],
      h: [-0.5, 0],
      aR: [0.8, 0.2, -1.6],
      aL: [-1.0, 0.1, -1.7],
      lL: [-1.3, 0.1, 1.7],
      lR: [0.3, 0.1, 1.2],
    },
    {
      p: [0.3, 0],
      s: [0.35, 0.2],
      c: [0.2, 0.25],
      h: [-0.6, 0],
      aR: [-1.9, 0.05, -0.1],
      aL: [1.0, 0.3, -0.2],
      lL: [-1.5, 0.05, 1.3],
      lR: [0.8, 0.05, 0.12],
    },
  ],
  point: [
    { s: [-0.05, -0.4], c: [0, -0.45], aR: [-1.0, 1.2, -1.9], aL: [-1.5, 0, -0.1], lL: [-0.4, 0.05, 0.4], lR: [0.35, 0.1, 0.3] },
    { s: [0.02, 0.5], c: [0, 0.6], h: [0, -0.8], aR: [-1.57, -0.1, -0.05], aL: [-0.1, 1.5, -0.2], lL: [-0.55, 0.05, 0.55], lR: [0.45, 0.1, 0.08] },
  ],
};
const swap = (o) => {
  const q = {};
  for (const k in o) {
    if (k.length === 2) q[k[0] + (k[1] === 'L' ? 'R' : 'L')] = o[k];
    else q[k] = [o[k][0], -o[k][1]];
  }
  return q;
};
for (const [l, r] of [
  ['L', 'R'],
  ['whipL', 'whipR'],
  ['kickL', 'kickR'],
  ['palmL', 'palmR'],
])
  MOVE[l] = MOVE[r].map(swap);
// 스킬 1~4 자세
const CAST = [
  ['spin', 'open', 'touch', 'sky'],
  ['point', 'stomp', 'flex', 'sky'],
  ['whipR', 'sky', 'dash', 'spin'],
  ['dash', 'point', 'flex', 'touch'],
  ['point', 'palm2', 'open', 'sky'],
];
const put = (n, w, x, y, z) => {
  const t = T[n];
  T[n] = [lerp(t[0], x, w), y == null ? t[1] : lerp(t[1], y, w), z == null ? t[2] : lerp(t[2], z, w)];
};
// 동작을 w 만큼 섞는다. 발목은 발바닥이 바닥과 나란하도록 계산
// w 는 숫자이거나, 부위(p 골반, l 다리, s 허리, c 가슴, h 고개, a 어깨, e 팔꿈치)마다 다른 값을 주는 함수
function mix(o, w) {
  const W = typeof w === 'function' ? w : () => w;
  for (const [k, n] of [
    ['p', 'pelvis'],
    ['s', 'spine'],
    ['c', 'chest'],
    ['h', 'head'],
  ])
    if (o[k]) put(n, W(k), o[k][0], o[k][1], 0);
  for (const X of ['L', 'R']) {
    const e = X === 'L' ? 1 : -1,
      a = o['a' + X],
      l = o['l' + X];
    if (a) {
      const u = W('a'),
        v = W('e');
      put('sh' + X, u, a[0], 0, e * a[1]);
      put('el' + X, v, a[2]);
      put('wr' + X, v, 0, 0, 0);
      put('cl' + X, u, 0, 0, e * Math.max(0, -a[0] - 1.6) * 0.3);
    }
    if (l) {
      const u = W('l');
      put('hip' + X, u, l[0], e * 0.08, e * l[1]);
      put('kn' + X, u, l[2]);
      put('an' + X, u, clamp(-(l[0] + l[2] + (o.p?.[0] || 0)), -0.75, 0.6));
      put('to' + X, u, 0);
    }
  }
}
const ease = (x) => ((x = clamp(x, 0, 1)), x * x * (3 - 2 * x)),
  ratio = (S) => (Number.isFinite(S.hp) ? clamp(S.hp / (S.hpMax || 1), 0, 1) : 1);
// 힘은 발과 골반에서 시작해 허리, 가슴, 어깨, 손 순으로 전해진다(앞서는 만큼의 시간)
// 거둘 때는 거꾸로 손이 먼저 돌아오고 발이 마지막에 돌아온다
const BACK = { e: 0, a: 0.02, h: 0, c: 0.04, s: 0.06, p: 0.09, l: 0.12 };
const LEAD = { l: 0.09, p: 0.08, s: 0.045, c: 0.015, h: 0.03, a: -0.015, e: -0.045 };
// 골반도 따라 돌도록 허리 비틀기의 일부를 골반에 나눈다
const hipTurn = (o) => (o.p || !o.s ? o : { ...o, p: [0.04, o.s[1] * 0.9] });
for (const k in MOVE) for (const i of [0, 1]) MOVE[k][i] = hipTurn(MOVE[k][i]);
// 같은 이름이라도 몸이 무거운 카르돈은 온몸을 감았다가 푸는 훅, 바디, 어퍼로 친다
const OWN = {
  1: {
    R: [
      { p: [0.02, -0.5], s: [-0.06, -0.42], c: [-0.04, -0.6], h: [0.05, 0.75], aR: [0.35, 1.05, -2.0], aL: [-1.25, 0.3, -1.0], lL: [-0.42, 0.24, 0.7], lR: [0.05, 0.3, 1.05] },
      { p: [0.14, 0.42], s: [0.34, 0.42], c: [0.2, 0.62], h: [-0.32, -0.75], aR: [-1.5, -0.42, -0.5], aL: [0.45, 0.55, -1.8], lL: [-1.1, 0.2, 1.25], lR: [0.55, 0.26, 0.4] },
    ],
    L: [
      { p: [0.16, 0.5], s: [0.42, 0.4], c: [0.24, 0.55], h: [-0.4, -0.7], aL: [0.7, 0.55, -1.55], aR: [-0.95, 0.25, -2.1], lL: [-0.75, 0.3, 1.5], lR: [-0.5, 0.36, 1.35] },
      { p: [0.0, -0.45], s: [0.1, -0.45], c: [0.02, -0.68], h: [-0.1, 0.85], aL: [-1.3, -0.35, -1.0], aR: [0.25, 0.6, -2.0], lL: [-0.35, 0.22, 0.45], lR: [-0.7, 0.3, 0.95] },
    ],
    upper: [
      { p: [0.2, -0.45], s: [0.55, -0.4], c: [0.28, -0.5], h: [-0.55, 0.6], aR: [0.6, 0.35, -1.35], aL: [-1.0, 0.25, -1.9], lL: [-1.25, 0.3, 1.75], lR: [-0.6, 0.36, 1.75] },
      { p: [-0.12, 0.4], s: [-0.26, 0.4], c: [-0.26, 0.5], h: [-0.2, -0.5], aR: [-2.3, -0.16, -1.2], aL: [0.65, 0.6, -1.3], lL: [-0.45, 0.16, 0.3], lR: [0.5, 0.2, 0.55] },
    ],
  },
};
// 예비 → 가속 → 타격 → 여운 → 회수. at 은 타격 순간(0~1)
function strike(R, m, u, at, K, kick) {
  const [a, b, turn] = m,
    g = STANCE[R.ci],
    t0 = at * 0.62,
    hold = 0.6;
  mix(g, 1);
  mix(a, (k) => ease((u + LEAD[k] * 0.5) / (at * 0.5)));
  // 채찍처럼 뒤로 갈수록 빨라진다. 손끝은 타격 순간에 도착
  mix(b, (k) => clamp((u + LEAD[k] - t0) / (at - t0 - 0.045), 0, 1) ** 2.4);
  if (u > at && u < hold) {
    // 여운: 관성으로 조금 더 돌아가고, 굳지 않게 팔꿈치와 무릎이 풀리며 체중이 내려앉는다
    const o = Math.exp(-(u - at) * 12),
      r = 1 - Math.exp(-(u - at) * 7);
    T.chest[1] += (b.c?.[1] || 0) * 0.45 * o;
    T.spine[0] += 0.14 * o;
    for (const X of ['L', 'R']) {
      T['el' + X][0] -= 0.42 * r;
      T['sh' + X][0] += 0.2 * r;
      T['wr' + X][0] += 0.25 * r;
      if (!kick) {
        T['hip' + X][0] -= 0.12 * r;
        T['kn' + X][0] += 0.24 * r;
      }
    }
  }
  mix(g, (k) => ease((u - hold - BACK[k]) / (0.88 - hold)));
  if (!kick && u < at) {
    // 앞발을 들어 내딛는다
    const st = sin(clamp((u - at * 0.3) / (at * 0.65), 0, 1) * PI),
      X = (b.lL?.[0] ?? 0) < (b.lR?.[0] ?? 0) ? 'L' : 'R';
    T['hip' + X][0] -= 0.4 * st;
    T['kn' + X][0] += 0.65 * st;
  }
  K.pitch += u < t0 ? -0.1 * ease(u / t0) : 0.13 * (1 - ease((u - hold) / (1 - hold))); // 체중을 뒤에 실었다가 앞으로 싣는다
  K.leg = 34;
  K.body = u < at * 1.1 ? 40 : 18;
  K.arm = u > t0 && u < at * 1.15 ? 75 : u < t0 ? 24 : 16;
  if (turn) R.turn.y = ease((u - at * 0.4) / (at * 1.35)) * 2 * PI * turn;
}
/* 잔상 리본: 때리는 손발 끝이 지나간 자리 */
const TRAIL = {
  R: ['wrR'],
  L: ['wrL'],
  whipR: ['wrR'],
  whipL: ['wrL'],
  upper: ['wrR'],
  slam: ['wrR', 'wrL'],
  stomp: ['anR'],
  spin: ['wrR', 'wrL'],
  kickR: ['anR'],
  kickL: ['anL'],
  spinK: ['anR'],
  palmR: ['wrR'],
  palmL: ['wrL'],
  palm2: ['wrR', 'wrL'],
  sky: ['wrR', 'wrL'],
  open: ['wrR', 'wrL'],
  flex: [],
  touch: ['wrR'],
  dash: ['wrR', 'anL'],
  point: ['wrR'],
};
const _c0 = V(),
  _c1 = V(),
  crv = (o, a, b, c, d, t) => {
    // Catmull-Rom
    for (const k of ['x', 'y', 'z'])
      o[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
    return o;
  };
function trail(R, dt) {
  const S = R.S,
    tr = R.trail,
    c = S.atk || S.cast,
    m = S.atk ? S.atk.mv : S.cast ? CAST[R.ci][S.cast.i] : S.slam ? 'R' : null,
    at = S.atk ? 0.42 : 0.5,
    u = c ? c.t / (c.dur || 0.5) : S.slam ? 0.4 : 2,
    L = u > at * 0.5 && u < at + 0.2 ? TRAIL[m] || [] : [];
  let any = false;
  const P = tr.m.geometry.attributes.position,
    C = tr.m.geometry.attributes.color;
  for (let k = 0; k < 2; k++) {
    const q = tr.p[k],
      n = L[k];
    if (n && n !== tr.on[k]) q.length = 0;
    if (n) tr.on[k] = n;
    if (n && dt > 0) {
      const f = n[0] === 'a',
        o = q.length >= TN ? q.pop() : { a: V(), b: V(), w: 0 };
      R.J[n].localToWorld(o.a.set(0, f ? -0.09 : -0.17, f ? 0.17 : 0));
      R.J[n].localToWorld(o.b.set(0, f ? 0.12 : 0.1, 0));
      o.w = 1;
      q.unshift(o);
    }
    for (const o of q) o.w -= dt * 7;
    while (q.length && q[q.length - 1].w <= 0) q.pop();
    if (q.length > 1) any = true;
    for (let i = 0; i < tr.rows; i++) {
      const s = Math.min(i / TS, Math.max(0, q.length - 1)),
        j = Math.min(Math.floor(s), Math.max(0, q.length - 2)),
        v = (k * tr.rows + i) * 2,
        g = (x) => q[clamp(x, 0, q.length - 1)];
      if (q.length < 2) {
        C.setXYZ(v, 0, 0, 0);
        C.setXYZ(v + 1, 0, 0, 0);
        continue;
      }
      crv(_c0, g(j - 1).a, g(j).a, g(j + 1).a, g(j + 2).a, s - j);
      crv(_c1, g(j - 1).b, g(j).b, g(j + 1).b, g(j + 2).b, s - j);
      let w = Math.max(0, lerp(g(j).w, g(j + 1).w, s - j)) * (1 - i / tr.rows);
      if (cam.fp && R === (G.spy || G.me)) {
        // 눈앞에서는 띠가 화면을 덮으므로 가는 빛줄기로 줄인다
        _c1.lerp(_c0, 0.82);
        w *= 0.55;
      }
      P.setXYZ(v, _c0.x, _c0.y, _c0.z);
      P.setXYZ(v + 1, _c1.x, _c1.y, _c1.z);
      C.setXYZ(v, tr.c.r * w, tr.c.g * w, tr.c.b * w);
      C.setXYZ(v + 1, tr.c.r * w * 0.12, tr.c.g * w * 0.12, tr.c.b * w * 0.12);
    }
  }
  tr.m.visible = any;
  if (any) P.needsUpdate = C.needsUpdate = true;
}
// 피격 성격: 크기, 무릎, 비틀림, 팔[앞뒤, 벌림, 팔꿈치]
const HIT = [
  [1, 1, 1.2, -0.7, 0.6, -1.5],
  [0.5, 1.3, 0.5, -0.9, 0.2, -2.1],
  [1.35, 0.5, 0.8, 0.3, 1.3, -0.4],
  [1.05, 1.9, 1.6, -0.4, 0.9, -1.1],
  [0.8, 0.4, 0.7, -0.6, -0.35, -1.7],
];
// 익수: 허우적 빠르기, 팔 높이, 팔 젓기, 다리, 몸 기울기
const SINK = [
  [11, -2.3, 0.7, 0.6, -0.2],
  [6, -2.75, 0.3, 0.25, 0],
  [9, -1.5, 0.95, 0.4, -0.45],
  [18, -2.1, 0.8, 0.9, 0.25],
  [5, -0.9, 0.5, 0.2, -0.75],
];
const GRIP = [1, 1, 0.1, 0.9, 0.08];
export function fightPose(R, dt, K) {
  const S = R.S,
    ci = R.ci,
    hp = ratio(S),
    weak = S.down > 0 ? 1 : clamp((0.5 - hp) / 0.45, 0, 1),
    t = R.clock,
    still = 1 - R.runW,
    sc = R.ch.scale,
    grip = (g) => (R.grip.L = R.grip.R = g);
  R.lift = null;
  R.turn.set(0, 0, 0);
  // 돌릴 때는 몸이 잡힌 사람을 마주 보고 함께 돈다. 놓은 뒤 남은 각도는 부드럽게 풀린다
  const hd = S.hold,
    fpv = cam.fp && R === (G.spy || G.me);
  if (hd?.spin && !fpv) R.hy = (R.hy || 0) + wrap(Math.atan2(S.hook.a.x - S.p.x, S.hook.a.z - S.p.z) - S.yaw - (R.hy || 0)) * (1 - Math.exp(-28 * dt));
  else if (R.hy) R.hy = Math.abs((R.hy = wrap(R.hy))) < 0.01 ? 0 : damp(R.hy, 0, 9, dt);
  R.turn.y = R.hy || 0;
  R.dmg.value = damp(R.dmg.value, clamp((0.75 - hp) / 0.7, 0, 1), 3, dt);
  if (hp < 0.35 && !S.down && dt > 0 && R.root.visible) {
    // 심하게 다치면 연기와 불꽃이 샌다
    if (Math.random() < dt * 7 * (1 - hp)) smokeUp(R.J.chest.getWorldPosition(_p), 1, 0x4a4450, 0.4);
    if (Math.random() < dt * 2.5) spark(R.J.spine.getWorldPosition(_p), 4, 2, null, R.ch.col[4]);
  }
  const free = S.ground && !S.rope.on && !(S.jcOn || S.jc > 0.1) && !S.slide;
  if (free && S.fight) {
    const w = still * (S.land > 0 ? 0.3 : 1),
      h = ci === 3 ? Math.abs(sin(t * 6.5)) * 0.14 : ci === 2 ? 0 : sin(t * 2.4) * 0.04;
    if (w > 0.01) {
      mix(STANCE[ci], w);
      for (const X of ['L', 'R']) {
        T['hip' + X][0] -= h * w;
        T['kn' + X][0] += h * 2 * w;
        T['an' + X][0] -= h * w;
        T['sh' + X][0] += sin(t * (ci === 3 ? 13 : 2.4) + (X === 'L' ? 0 : 1.4)) * 0.06 * w;
      }
      grip(GRIP[ci]);
    }
  }
  if (weak > 0 && free) {
    // 다친 몸: 굽은 허리, 가쁜 숨, 옆구리를 짚은 손, 저는 다리
    const X = ci % 2 ? 'R' : 'L',
      e = X === 'L' ? 1 : -1,
      br = sin(t * (3 + weak * 3.5));
    T.spine[0] += 0.3 * weak + br * 0.035 * weak;
    T.chest[0] += 0.14 * weak + br * 0.05 * weak;
    T.spine[2] -= e * 0.1 * weak;
    T.head[0] += (0.12 - (S.fight ? 0.25 : 0)) * weak + br * 0.03 * weak;
    T['cl' + X][2] += e * (0.06 + br * 0.04) * weak;
    if (!S.fight || weak > 0.6) {
      put('sh' + X, weak * 0.9, 0.05, -e * 0.55, e * 0.28);
      put('el' + X, weak * 0.9, -1.75);
    }
    T['hip' + X][0] *= 1 - 0.5 * weak * R.runW;
    T['kn' + X][0] = lerp(T['kn' + X][0], 0.22, weak * 0.65 * R.runW);
    T.pelvis[2] += e * (0.05 + Math.max(0, sin(S.phase + (e > 0 ? 0 : PI))) * 0.16 * R.runW) * weak;
    for (const Y of ['L', 'R']) {
      T['hip' + Y][0] -= 0.16 * weak * still;
      T['kn' + Y][0] += 0.32 * weak * still;
      T['an' + Y][0] -= 0.16 * weak * still;
    }
  }
  const at = S.atk,
    c = S.cast;
  if (at && MOVE[at.mv]) {
    strike(R, OWN[R.ci]?.[at.mv] || MOVE[at.mv], clamp(at.t / (at.dur || 0.4), 0, 1), 0.42, K, /kick|spinK/.test(at.mv));
    if (!S.ground) K.pitch *= 0.3;
    grip(/palm/.test(at.mv) ? 0.05 : 1);
    if (/palm/.test(at.mv))
      for (const X of at.mv === 'palm2' ? ['L', 'R'] : [at.mv[4]]) T['wr' + X][0] = -0.9 * clamp((at.t / at.dur - 0.2) * 5, 0, 1);
    if (cam.fp && R === G.me && /kick/.test(at.mv))
      T['hip' + at.mv[4]][0] = Math.min(T['hip' + at.mv[4]][0], -2.0 * sin(clamp(at.t / at.dur, 0, 1) * PI));
  } else if (c && CAST[ci][c.i]) {
    const u = clamp(c.t / (c.dur || 0.6), 0, 1),
      n = CAST[ci][c.i];
    strike(R, OWN[R.ci]?.[n] || MOVE[n], u, 0.5, K, n === 'stomp');
    if (n === 'dash') K.pitch = 0.35 * ease(u * 2);
    if (c.i === 3 && u < 0.45) for (const X of ['L', 'R']) T['sh' + X][0] += sin(t * 60) * 0.04; // 힘을 모으는 떨림
    grip([1, 1, 0.1, 0.4, 0.05][ci]);
  } else if (S.tug) {
    // 힘겨루기: 뒤로 누워 버티고, 당길 때 허리째 젖힌다
    const y = clamp((S.yank || 0) / 0.16, 0, 1),
      q = sin(t * 23) * 0.02;
    mix(
      {
        p: [-0.1, 0.1],
        s: [-0.05 - y * 0.25, 0.1],
        c: [-0.05 - y * 0.2, 0.15 - y * 0.4],
        h: [0.25, 0],
        aL: [-1.4, 0, -0.5 - y],
        aR: [-1.35, 0, -0.35 - y * 1.1],
        lL: [-1.05 + q, 0.2, 0.5 + y * 0.3],
        lR: [-0.75, 0.3, 1.15 + q],
      },
      1,
    );
    K.pitch = [-0.34, -0.22, -0.42, -0.4, -0.36][ci] - y * 0.25;
    K.leg = 22;
    K.arm = K.body = 26;
    grip(1);
    if (dt > 0 && S.ground && Math.hypot(S.v.x, S.v.z) > 2 && Math.random() < dt * 30)
      dust(_p.set(S.p.x + rv() * 0.3, S.p.y - HH + 0.05, S.p.z + rv() * 0.3), 2, 1.4, 0.25);
  } else if (hd) {
    grip(1);
    const a = Math.atan2(S.hook.a.x - S.p.x, S.hook.a.z - S.p.z);
    if (hd.spin) {
      // 해머던지기: 뒤로 누워 무게와 버티며 발을 바꿔 디딘다. 돌수록 더 눕는다
      const q = S.ground ? sin(a * 2.5) : 0,
        w = ease(hd.spin * 7);
      mix({ p: [-0.06, 0], s: [-0.1, 0], c: [-0.12, 0], h: [0.22, 0], aL: [-1.45, -0.12, -0.2], aR: [-1.45, -0.12, -0.2], lL: [-0.62 + q * 0.3, 0.24, 0.85 - q * 0.45], lR: [-0.62 - q * 0.3, 0.24, 0.85 + q * 0.45] }, w);
      K.pitch -= (0.2 + 0.16 * hd.spin) * w;
      K.leg = K.body = 26;
      K.arm = 34;
      if (dt > 0 && S.ground && Math.random() < dt * 26) dust(_p.set(S.p.x + rv() * 0.4, S.p.y - HH + 0.05, S.p.z + rv() * 0.4), 2, 1.6, 0.25);
    } else {
      // 끌기: 어깨가 사슬 쪽으로 당겨지고 몸은 반대로 버틴다
      const la = wrap(a - S.yaw),
        back = clamp(-cos(la), 0, 1),
        far = clamp((Math.hypot(S.hook.a.x - S.p.x, S.hook.a.z - S.p.z) - 1.2) / 1.6, 0, 1) * (S.ground ? 1 : 0.5),
        pull = far * (0.5 + 0.5 * R.runW),
        tw = (-0.42 * back + 0.4 * sin(la) * (1 - back)) * far;
      T.spine[1] += tw * 0.5;
      T.chest[1] += tw * 0.6;
      T.head[1] -= tw * 0.9;
      T.spine[0] += 0.1 * pull * back;
      T.clR[2] += 0.12 * far;
      K.pitch += 0.13 * pull * back;
      if (S.ground) for (const X of ['L', 'R']) (T['hip' + X][0] -= 0.12 * pull), (T['kn' + X][0] += 0.22 * pull);
    }
  } else if (S.tossT > 0) {
    // 놓는 순간의 뻗음이 몸 앞을 가로질러 흘러나간다
    const u = 1 - S.tossT / 0.5;
    mix(MOVE.whipR[1], (k) => 1 - ease((u - 0.35 - BACK[k]) / 0.5));
    K.pitch += 0.16 * (1 - u);
    K.arm = K.body = 26;
  } else if (S.hook?.on && !S.hook.zip) {
    const m = ci === 1 ? MOVE.R : ci === 4 ? MOVE.point : MOVE.whipR,
      h = S.hook.t;
    mix(m[0], 1);
    mix(m[1], ease((h - 0.03) / 0.08));
    if (h > 0.17)
      mix({ s: [-0.1, -0.3], c: [-0.1, -0.45], aR: [0.4, 0.4, -1.6], lL: [-0.8, 0.15, 0.7], lR: [-0.1, 0.25, 0.9] }, ease((h - 0.17) / 0.12)); // 낚아채기
    K.leg = K.arm = K.body = 30;
    grip(1);
  }
  if (S.roll > 0 && S.ground) {
    // 회피: 애셔 앞구르기, 카르돈 어깨 밀치기, 제피라 옆돌기, 카젠 낮은 회전 미끄러짐, 셀레인 떠서 한 바퀴
    const u = 1 - clamp(S.roll / 0.42, 0, 1),
      k = sin(u * PI),
      q = Math.min(1, k * 1.7),
      back = S.v.x * sin(S.yaw) + S.v.z * cos(S.yaw) < 0 ? -1 : 1,
      spin = ease(u) * 2 * PI;
    if (ci === 0) {
      mix(
        {
          p: [0.1, 0],
          s: [0.65, 0],
          c: [0.45, 0],
          h: [0.55, 0],
          aL: [-1.0, 0.15, -1.7],
          aR: [-1.0, 0.15, -1.7],
          lL: [-1.9, 0.1, 2.2],
          lR: [-1.7, 0.1, 2.3],
        },
        q,
      );
      R.turn.x = back * spin;
      R.lift = lerp(-0.2, -0.6, Math.min(1, k * 1.4));
    } else if (ci === 1) {
      mix(
        {
          p: [0.25, 0.7],
          s: [0.35, 0.35],
          c: [0.2, 0.3],
          h: [-0.2, -1.0],
          aR: [-0.5, -0.1, -2.2],
          aL: [0.4, 0.5, -1.2],
          lL: [-1.35, 0.3, 1.6],
          lR: [0.15, 0.35, 1.2],
        },
        q,
      );
      K.pitch = back * 0.35 * k;
    } else if (ci === 2) {
      mix(
        {
          p: [0, 0],
          s: [-0.05, 0],
          c: [-0.1, 0],
          h: [0, 0],
          aL: [-2.6, 0.7, -0.1],
          aR: [-2.6, 0.7, -0.1],
          lL: [-0.1, 0.75, 0.1],
          lR: [-0.1, 0.75, 0.1],
        },
        q,
      );
      R.turn.z = back * spin;
      R.lift = 0.12 * k;
    } else if (ci === 3) {
      mix(
        {
          p: [0.35, 0],
          s: [0.6, 0.2],
          c: [0.25, 0.2],
          h: [-0.6, 0],
          aL: [-0.9, 0.6, -0.4],
          aR: [0.9, 0.8, -0.2],
          lL: [-1.75, 0.2, 2.1],
          lR: [-0.5, 0.95, 0.25],
        },
        q,
      );
      R.turn.y = back * spin;
    } else {
      mix(
        {
          p: [-0.05, 0],
          s: [-0.1, 0.2],
          c: [-0.2, 0.2],
          h: [-0.1, 0],
          aL: [-0.4, 1.35, -0.3],
          aR: [-0.4, 1.35, -0.3],
          lL: [0.15, 0.05, 0.3],
          lR: [-0.6, 0.05, 1.5],
        },
        q,
      );
      R.turn.y = -back * spin;
      R.lift = 0.2 * k;
    }
    K.leg = K.arm = K.body = 28;
    K.roll = 0;
  }
  if (S.flin > 0) {
    // 맞은 쪽에서 밀려난다: 앞에서 맞으면 뒤로, 왼쪽에서 맞으면 오른쪽으로
    const [amp, kn, tw, ax, az, ae] = HIT[ci],
      k = clamp(S.flin / 0.32, 0, 1) ** 0.7,
      h = (S.hurtYaw || 0) + (R === G.me ? wrap(cam.yaw - S.yaw) : 0),
      f = cos(h) * amp * k,
      e = sin(h) * amp * k;
    T.pelvis[0] -= 0.12 * f;
    T.spine[0] -= 0.4 * f;
    T.chest[0] -= 0.25 * f;
    T.spine[2] += 0.32 * e;
    T.chest[1] -= (0.5 * e + 0.25 * f) * tw;
    T.head[0] += 0.5 * f; // 머리는 늦게 따라와 반대로 꺾인다
    T.head[2] -= 0.35 * e;
    K.roll += 0.14 * e;
    K.pitch -= 0.14 * f;
    for (const X of ['L', 'R']) {
      const s = X === 'L' ? 1 : -1;
      put('sh' + X, k * 0.75, ax, 0, s * az);
      put('el' + X, k * 0.75, ae);
      T['kn' + X][0] += (0.35 + 0.4 * Math.max(0, -s * e)) * kn * k; // 밀려난 쪽 다리로 버틴다
      T['hip' + X][0] -= 0.2 * kn * k;
      T['hip' + X][2] += s * Math.max(0, -s * e) * 0.4;
    }
    K.body = K.arm = 34;
    K.leg = 24;
  }
  // 줄을 쏠 때 손목을 튕기고 반동을 받는다. 회수할 때는 몸 쪽으로 잡아챈다
  for (const X of ['L', 'R']) {
    const s = X === 'L' ? 1 : -1,
      a = R.snap[X],
      b = R.snap[X.toLowerCase()];
    if (Math.min(R.toss[X], R.let[X]) < 0.7) continue; // 스윙 줄은 poseMove 의 tossArms 가 맡는다
    if (a < 0.3) {
      const k = a < 0.06 ? a / 0.06 : 1 - (a - 0.06) / 0.24;
      T['wr' + X][0] += a < 0.05 ? -0.9 : 0.8 * k;
      T['cl' + X][2] += s * 0.22 * k;
      T.chest[1] -= s * 0.3 * k;
      T.spine[0] -= 0.1 * k;
      R.grip[X] = a < 0.1 ? 0.05 : 1;
    } else if (b < 0.45 && !S.atk && !S.cast && !(S.roll > 0)) {
      const u = b / 0.45,
        k = sin(Math.min(1, u * 1.15 + 0.12) * PI) * [1, 1, 0.75, 1, 0.7][ci],
        saw = ci === 1 ? Math.abs(sin(u * 7 * PI)) * 0.25 : 0; // 카르돈은 한 칸씩 끌어당긴다
      put('sh' + X, k, [-0.75, -0.6, -1.2, -0.3, -1.4][ci] + saw, 0, s * [0.45, 0.4, 0.8, 0.5, 0.35][ci]);
      put('el' + X, k, [-1.9, -1.7, -1.1, -2.2, -1.3][ci] - saw);
      put('wr' + X, k, ci === 2 || ci === 4 ? -0.6 : 0.3);
      T.chest[1] += s * 0.22 * k;
      K.arm = Math.max(K.arm, 22);
      R.grip[X] = u > 0.55 ? 1 : 0.35;
    }
  }
  R.downT = S.down > 0 ? (R.downT || 0) + dt : 0;
  if (S.bound) {
    // 속박: 팔은 몸통에, 다리는 서로 묶였다. 떨어질 때는 버둥거리고 땅에서는 무릎을 꿇고 몸을 비튼다
    const w = sin(t * 7.3) * Math.max(0, sin(t * 0.9)) ** 2, // 이따금 힘껏 비튼다
      f = S.ground ? 0 : 1,
      q = sin(t * 9) * f;
    mix(
      {
        p: [0.05, 0],
        s: [0.2 - f * 0.3 + w * 0.06, w * 0.16 + q * 0.12],
        c: [0.16 - f * 0.25, w * 0.2 + q * 0.12],
        h: [(S.ground ? 0.38 : -0.35) - Math.abs(w) * 0.35, w * 0.4],
        aL: [0.12, 0.03, -0.22],
        aR: [0.12, 0.03, -0.22],
        lL: S.ground ? [-0.42, 0.03, 2.15] : [-0.35 + q * 0.3, 0.02, 0.75 - q * 0.3],
        lR: S.ground ? [-0.42, 0.03, 2.15] : [-0.35 + q * 0.3, 0.02, 0.75 - q * 0.3],
      },
      1,
    );
    K.pitch = f * 0.35;
    K.roll = w * 0.06 + q * 0.12;
    if (S.ground) R.lift = 0.44 * sc - HH;
    K.leg = K.arm = K.body = 17;
    grip(0.9);
  } else if (S.sink > 0) {
    // 물속에서 허우적
    const [sp, up, am, lg, pt] = SINK[ci],
      q = t * sp;
    mix(
      {
        s: [-0.1, 0],
        c: [-0.15, sin(q * 0.5) * 0.3],
        h: [-0.5, sin(q * 0.4) * 0.4],
        aL: [up + sin(q) * am, 0.55, -0.6 - cos(q) * 0.4],
        aR: [up - sin(q) * am, 0.55, -0.6 + cos(q) * 0.4],
        lL: [-0.6 + sin(q * 0.8) * lg, 0.12, 0.9],
        lR: [-0.6 - sin(q * 0.8) * lg, 0.12, 0.9],
      },
      1,
    );
    K.pitch = pt;
    K.roll = sin(q * 0.35) * 0.3;
    K.leg = K.arm = 18;
    grip(0.05);
  } else if (S.down > 0) {
    // 무릎이 꺾이고 쓰러진다. 앞, 뒤, 옆으로 넘어지는 방향이 다르다
    const d = R.downT,
      a = ease(d / 0.35),
      b = ease((d - 0.3) / (ci === 1 ? 0.35 : 0.5)),
      f = [1, -1, 1, -1, 1][ci],
      e = [0, 0, 1.0, 0.25, 0.7][ci];
    mix(
      {
        p: [0.1, 0],
        s: [0.4, 0.1],
        c: [0.25, 0],
        h: [0.4, 0],
        aL: [-0.1, 0.25, -0.5],
        aR: [-0.2, 0.2, -0.7],
        lL: [-0.5, 0.15, 1.8],
        lR: [-0.2, 0.18, 1.7],
      },
      a,
    );
    mix(
      f > 0
        ? {
            p: [0, 0],
            s: [0.05, 0.15],
            c: [-0.05, 0.1],
            h: [-0.1, 0.9],
            aL: [-2.4, 0.5, -0.9],
            aR: [0.15, 0.4, -0.5],
            lL: [0.02, 0.15, 0.1],
            lR: [-0.5, 0.35, 0.95],
          }
        : {
            p: [0, 0],
            s: [-0.05, 0],
            c: [-0.1, 0.1],
            h: [0.1, 0.6],
            aL: [-0.1, 1.3, -0.35],
            aR: [-0.4, 0.8, -1.1],
            lL: [-0.05, 0.2, 0.1],
            lR: [-0.75, 0.25, 1.35],
          },
      b,
    );
    K.pitch = f * 1.5 * b;
    R.turn.z = e * b * 0.55;
    if (S.ground) R.lift = lerp(-0.42 * a, 0.17 * sc - HH, b) + 0.05 * sin(clamp((d - 0.8) * 6, 0, PI)); // 바닥에 닿고 한 번 튄다
    K.leg = K.arm = K.body = 16;
    R.pitchNow = damp(R.pitchNow, K.pitch, 14, dt);
    grip(0.25);
  } else if (S.gasp > 0 && S.ground) {
    // 헉헉: 바닥을 짚고 들썩임 → 무릎 짚고 일어섬 → 자세를 다잡음
    const g = S.gasp,
      br = sin(t * (g > 1.5 ? 8.5 : 6)),
      up = ease((1.65 - g) / 0.55),
      end = ease((0.6 - g) / 0.6),
      cough = Math.max(0, sin(t * 2.1)) ** 8 * 0.3;
    if (up < 1) {
      if (ci === 0 || ci === 2) {
        mix(
          {
            p: [0, 0],
            s: [0.1 + br * 0.09 + cough, 0],
            c: [0.12 + br * 0.08, 0],
            h: [0.45 - br * 0.12, 0],
            aL: [-1.5, 0.1, -0.12],
            aR: [-1.5, 0.1, -0.12],
            lL: [-1.3, 0.14, 1.55],
            lR: [-1.1, 0.16, 1.45],
          },
          1,
        );
        K.pitch = 1.15 * (1 - up);
        R.lift = lerp(0.55 * sc - HH, -0.15, up);
      } else if (ci === 3) {
        // 무릎 꿇고 하늘을 보며 숨을 들이켠다
        mix(
          {
            p: [-0.05, 0],
            s: [-0.12 + br * 0.07 + cough * 2, 0],
            c: [-0.2 + br * 0.1, 0],
            h: [-0.4 + cough * 2, 0],
            aL: [0.15, 0.25, -0.2],
            aR: [0.15, 0.25, -0.2],
            lL: [-0.45, 0.2, 2.1],
            lR: [-0.4, 0.2, 2.1],
          },
          1,
        );
        R.lift = lerp(0.5 * sc - HH, -0.1, up);
      } else
        mix(
          {
            p: [0.2, 0],
            s: [0.45 + br * 0.08 + cough, 0],
            c: [0.25 + br * 0.08, 0],
            h: [0.3 - br * 0.1, 0],
            aL: [-1.0, 0.05, -1.1],
            aR: ci === 1 ? [-1.0, 0.25, -0.1] : [-0.5, -0.45, -1.6],
            lL: [-1.65, 0.15, 1.6],
            lR: [-0.15, 0.12, 1.75],
          },
          1,
        );
    }
    if (up > 0)
      mix(
        {
          p: [0.35, 0],
          s: [0.5 + br * 0.07, 0],
          c: [0.2 + br * 0.07, 0],
          h: [-0.25 - br * 0.08, 0],
          aL: [-0.75, 0.2, -0.55],
          aR: [-0.75, 0.2, -0.55],
          lL: [-0.75, 0.22, 0.75],
          lR: [-0.7, 0.22, 0.75],
        },
        up,
      );
    if (end > 0) {
      mix(
        {
          p: [0, 0],
          s: [-0.05, 0.1],
          c: [-0.1, 0],
          h: [-0.05, sin(t * 20) * 0.25 * (1 - end)],
          aL: [0, 0.15, -0.3],
          aR: [-1.3 * (1 - end), -0.2, -2.0 * (1 - end * 0.6)],
          lL: [-0.05, 0.1, 0.12],
          lR: [0.05, 0.1, 0.1],
        },
        end,
      ); // 입가를 닦고 머리를 턴다
      if (S.fight) mix(STANCE[ci], ease((0.3 - g) / 0.3));
    }
    K.leg = K.arm = K.body = 15;
    K.roll = 0;
    grip(0.12);
  }
}

/* ───── 1인칭: 눈 위치와 손 ───── */
// 눈높이와 고개 숙임. 손이 카메라보다 한 프레임 늦지 않게 카메라와 손이 같은 계산을 쓴다
export const fpLook = { x: 0, z: 0, low: 0 };
export function fpEye(o) {
  const S = ME,
    y = cam.yaw;
  return o.set(
    eye.x + sin(y) * 0.2,
    Math.max(eye.y + 0.74 - S.land * 0.35 - (S.jc || 0) * 0.22 - (S.duck || 0) - fpLook.low, S.sink > 0 ? -9 : 0.2),
    eye.z + cos(y) * 0.2,
  );
}
function look(R, dt) {
  const S = ME;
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
  const hp = clamp((0.4 - ratio(S)) / 0.4, 0, 1);
  if (S.ground) z += sin(S.phase) * 0.035 * hp * R.runW;
  fpLook.x = damp(fpLook.x, x, 9, dt);
  fpLook.z = damp(fpLook.z, z, 9, dt);
  fpLook.low = damp(fpLook.low, low, S.roll > 0 ? 20 : 9, dt);
}
// 벽이 오른쪽이면 +1
const side = (S) => (S.wall.n.x * -cos(cam.yaw) + S.wall.n.z * sin(cam.yaw) < 0 ? 1 : -1);
// 카메라 기준 손 위치 [오른쪽, 위, 앞]
const GUARD = [
  [
    [0.24, -0.24, 0.3],
    [-0.14, -0.17, 0.42],
  ],
  [
    [0.17, -0.16, 0.34],
    [-0.17, -0.18, 0.36],
  ],
  [
    [0.32, -0.2, 0.36],
    [-0.2, -0.16, 0.44],
  ],
  [
    [0.17, -0.2, 0.3],
    [-0.12, -0.16, 0.38],
  ],
  [
    [0.22, -0.24, 0.34],
    [-0.13, -0.14, 0.46],
  ],
];
const FPM = {
  R: [
    [0.3, -0.24, 0.16],
    [0.03, -0.09, 0.52],
  ],
  whipR: [
    [0.46, 0.02, 0.24],
    [-0.16, -0.14, 0.46],
  ],
  upper: [
    [0.2, -0.34, 0.26],
    [0.05, 0.1, 0.42],
  ],
  slam: [
    [0.12, 0.24, 0.32],
    [0.07, -0.24, 0.44],
  ],
  spin: [
    [0.44, -0.08, 0.3],
    [0.2, -0.12, 0.46],
  ],
  spinK: [
    [0.18, -0.16, 0.34],
    [0.36, -0.14, 0.34],
  ],
  palmR: [
    [0.24, -0.22, 0.2],
    [0.05, -0.08, 0.5],
  ],
  palm2: [
    [0.18, -0.26, 0.2],
    [0.09, -0.1, 0.5],
  ],
  stomp: [
    [0.3, 0.02, 0.32],
    [0.34, -0.26, 0.34],
  ],
  sky: [
    [0.1, -0.2, 0.32],
    [0.24, 0.18, 0.38],
  ],
  open: [
    [-0.05, -0.14, 0.36],
    [0.4, -0.08, 0.34],
  ],
  flex: [
    [0.04, -0.22, 0.36],
    [0.24, -0.06, 0.36],
  ],
  touch: [
    [0.14, 0.18, 0.34],
    [0.08, -0.26, 0.42],
  ],
  dash: [
    [0.26, -0.24, 0.2],
    [0.06, -0.06, 0.52],
  ],
  point: [
    [0.34, -0.1, 0.22],
    [0.04, -0.08, 0.54],
  ],
};
const _g = [
  [0, 0, 0],
  [0, 0, 0],
];
const L3 = (a, b, w) => a.map((x, i) => lerp(x, b[i], w));
const _w = [0, 0];
// 줄을 쥔 손: 고정점 쪽으로 뻗는다. 쏘는 순간에는 화면 앞쪽에서 튕긴다
function ropeHand(R, X, i, a) {
  const s = i ? -1 : 1,
    t = R.snap[X],
    v = _q.copy(a).sub(_p).normalize(),
    x = v.dot(_r),
    y = v.dot(_u),
    z = v.dot(_f),
    k = clamp((0.42 - t) / 0.17, 0, 1),
    re = t < 0.05 ? -0.14 : t < 0.13 ? 0.05 : t < 0.24 ? -0.05 : 0; // 당겼다 뻗고 반동
  _g[i] = L3(
    [s * 0.12 + x * 0.42, -0.14 + y * 0.42, z * 0.42],
    [clamp(s * 0.12 + x * 0.3, -0.34, 0.34), clamp(-0.1 + y * 0.28, -0.2, 0.17), 0.42 + re],
    Math.max(k, z > 0.5 ? 0.6 : 0),
  );
  _w[i] = 1;
}
// 이번 프레임의 두 손 목표와 세기
function hands(R) {
  const S = ME,
    ci = R.ci,
    t = R.clock,
    [gr, gl] = GUARD[ci],
    m = S.atk ? S.atk.mv : S.cast ? CAST[ci][S.cast.i] : null,
    br = sin(t * 2.2) * 0.006,
    mir = ([x, y, z]) => [-x, y, z];
  let r = gr,
    l = gl,
    w = 0,
    k = 16;
  if (S.sink > 0) {
    const q = t * 11;
    r = [0.24, 0.02 + sin(q) * 0.14, 0.36];
    l = [-0.24, 0.02 - sin(q) * 0.14, 0.36];
    w = 1;
  } else if (S.down > 0) {
    r = [0.2, -0.2, 0.36];
    l = [-0.28, -0.16, 0.34];
    w = 1;
    k = 5;
  } else if (S.gasp > 0) {
    const u = clamp((1.2 - S.gasp) / 0.8, 0, 1),
      b = sin(t * 8.5) * 0.012;
    r = L3([0.2, -0.2 + b, 0.42], [0.04, -0.14, 0.3], u);
    l = L3([-0.2, -0.2 + b, 0.42], [-0.22, -0.3, 0.3], u);
    w = Math.min(1, S.gasp * 3);
  } else if (m) {
    const c = S.atk || S.cast,
      u = clamp(c.t / c.dur, 0, 1),
      at = S.atk ? 0.42 : 0.5,
      left = /L$/.test(m),
      kick = /^kick/.test(m),
      both = /slam|stomp|palm2|sky|open|flex|spin/.test(m),
      f = FPM[left ? (m === 'L' ? 'R' : m.slice(0, -1) + 'R') : m],
      step = (a, g) =>
        u < at * 0.68 ? L3(g, a[0], ease(u / (at * 0.5))) : L3(L3(a[0], a[1], ease((u - at * 0.68) / (at * 0.32))), g, ease((u - 0.68) / 0.32));
    if (!kick && f) {
      if (!left) r = step(f, gr);
      if (left || both) l = mir(step(f, mir(gl)));
    }
    w = 1;
    k = 32;
  } else if (S.tug) {
    const y = clamp((S.yank || 0) / 0.16, 0, 1),
      j = sin(t * 29) * 0.006;
    r = [0.1 + j, -0.16 - y * 0.06, 0.46 - y * 0.2];
    l = [-0.02, -0.2 + j - y * 0.06, 0.34 - y * 0.14];
    w = 1;
    k = 28;
  } else if (S.hold) {
    // 1인칭: 사슬 쥔 손. 돌릴 때는 두 손을 모아 머리 앞에서 크게 휘두른다
    const h = S.hold.spin,
      a = h ? Math.atan2(S.hook.a.x - S.p.x, S.hook.a.z - S.p.z) - S.yaw : 0;
    r = h ? [0.08 - sin(a) * 0.2, -0.1, 0.4 + cos(a) * 0.08] : [0.26, -0.24, 0.24];
    if (h) l = [r[0] - 0.12, r[1] - 0.03, r[2] - 0.02];
    w = 1;
    k = h ? 30 : 16;
  } else if (S.hook?.on) {
    r = S.hook.t < 0.17 ? [0.06, -0.08, S.hook.t < 0.05 ? 0.3 : 0.54] : [0.24, -0.18, 0.28];
    w = 1;
    k = 30;
    if (S.hook.hand === 'L') [r, l] = [mir(l), mir(r)];
  } else if (S.flin > 0) {
    r = [0.14, -0.08, 0.32];
    l = [-0.14, -0.06, 0.34];
    w = 1;
    k = 24;
  } else if (S.wall) {
    const s = side(S),
      q = sin(S.clockW || t * 15) * 0.07,
      a = [s * 0.4, -0.1 + q * 0.5, 0.3 - q],
      b = [-s * 0.2, -0.24 - q, 0.34 + q];
    [r, l] = s > 0 ? [a, b] : [b, a];
    w = 1;
  } else if (S.gun > 0) {
    const j = Math.random() * 0.012;
    r = [0.2 + j * 0.5, -0.19 + j, 0.42 - j * 2];
    l = [-0.2, -0.24, 0.3];
    w = 1;
    k = 30;
  } else if (S.fly) {
    const u = clamp(S.v.length() / 30, 0, 1);
    r = [0.3, -0.26 + sin(t * 1.9) * 0.012, 0.3 + u * 0.06];
    l = [-0.3 - u * 0.05, -0.27 + sin(t * 1.9 + 0.8) * 0.012, 0.26];
    w = 1;
    k = 8;
  } else if (S.glide) {
    r = [0.44, -0.12 + sin(t * 3) * 0.015, 0.32];
    l = [-0.44, -0.12 + sin(t * 3 + 0.6) * 0.015, 0.32];
    w = 1;
    k = 7;
  } else if (S.jc > 0.1 && S.ground) {
    const j = sin(t * 38) * 0.008 * S.jc,
      b = sin(S.phase) * 0.05 * clamp(R.runW, 0, 1); // 움직이는 동안은 걸음에 맞춰 흔들린다
    r = [0.24 + j, -0.27 + b, 0.34 + b];
    l = [-0.24, -0.27 + j - b, 0.34 - b];
    w = 1;
  } else if (S.ground && R.runW > 0.25 && !S.slide) {
    // 달리기: 어깨 반동에 맞춰 번갈아 올라온다
    const q = sin(S.phase),
      a = clamp(Math.hypot(S.v.x, S.v.z) / 12, 0.35, 1),
      f = S.fight ? 0.05 : 0;
    r = [0.2 - Math.max(0, q) * 0.07, -0.26 + f + q * 0.1 * a, 0.33 + q * 0.09 * a];
    l = [-0.2 + Math.max(0, -q) * 0.07, -0.26 + f - q * 0.1 * a, 0.33 - q * 0.09 * a];
    w = clamp((R.runW - 0.25) * 2.5, 0, 1);
    k = 26;
  } else if (S.fight) w = 1;
  _g[0] = [r[0], r[1] + br, r[2]];
  _g[1] = [l[0], l[1] - br, l[2]];
  _w[0] = _w[1] = S.rope.on ? 0 : w;
  if (S.rope.on) {
    k = 26;
    for (const q of [S.rope, S.rope2]) if (q.on) ropeHand(R, q.hand, q.hand === 'L' ? 1 : 0, q.a);
  } else if (S.hook?.zip && S.hook.on) ropeHand(R, S.hook.hand, S.hook.hand === 'L' ? 1 : 0, S.hook.a);
  // 회수: 앞으로 뻗은 손을 몸 쪽으로 잡아챈다
  for (const [i, X] of ['R', 'L'].entries()) {
    const b = R.snap[X.toLowerCase()],
      s = i ? -1 : 1;
    if (b < 0.45 && _w[i] < 1 && !S.atk && !S.cast) {
      const u = ease(b / 0.36),
        saw = ci === 1 ? Math.abs(sin((b / 0.45) * 7 * PI)) * 0.035 : 0;
      _g[i] = L3([s * 0.14, -0.06, 0.48], [s * 0.2, -0.2, 0.27], u);
      _g[i][2] += saw;
      _w[i] = 1;
      k = 26;
    }
  }
  return k;
}
// 자세 계산 뒤 손 역운동학(사슬, 1인칭 손)
export function fightIK(R, dt) {
  const S = R.S,
    { J } = R,
    fp = R === G.me && cam.fp && !cam.dist && S.mode === 'play';
  if (R === G.me) look(R, dt);
  // 몸을 숙이거나 쓰러지면 1인칭 눈앞을 가리는 몸통과 다리를 잠시 숨긴다. 팔은 남긴다
  const bare = fp && (S.gasp > 0 || S.down > 0 || S.sink > 0 || S.roll > 0);
  if (!!R.bare !== bare) {
    R.bare = bare;
    for (const n of ['pelvis', 'spine', 'chest'])
      for (const o of J[n].children) if (!/^(spine|chest|cl|neck)/.test(names(R).get(o) || '')) o.visible = !bare;
  }
  if (fp && !S.trick) {
    fpEye(_p);
    const pt = cam.pitch + fpLook.x,
      y = cam.yaw;
    _f.set(sin(y) * cos(pt), -sin(pt), cos(y) * cos(pt));
    _r.set(-cos(y), 0, sin(y));
    _u.crossVectors(_r, _f);
    const k = hands(R);
    R.fpH ??= [V().fromArray(_g[0]), V().fromArray(_g[1])];
    ['R', 'L'].forEach((X, i) => {
      const w = (R.fpw[X] = damp(R.fpw[X], _w[i], _w[i] > R.fpw[X] ? 18 : 7, dt)),
        h = R.fpH[i],
        s = i ? -1 : 1,
        cl = J['cl' + X];
      for (const [j, a] of ['x', 'y', 'z'].entries()) h[a] = damp(h[a], _g[i][j], k, dt);
      if (w <= 0.01) return;
      // 고개를 들어도 손이 보이도록 어깨를 카메라 기준 자리로 옮긴다(머리와 목은 숨겨져 있다)
      _q.copy(_p)
        .addScaledVector(_r, s * 0.13)
        .addScaledVector(_u, -0.3)
        .addScaledVector(_f, 0.02);
      J.chest.worldToLocal(_q);
      cl.position.lerpVectors(_q.sub(_h.set(-s * 0.13, 0, 0)), _h.set(-s * 0.06, 0.19, 0), 1 - w);
      cl.updateMatrixWorld(true);
      _q.copy(_p).addScaledVector(_r, h.x).addScaledVector(_u, h.y).addScaledVector(_f, h.z);
      armIK(R, X, _q, w, true);
    });
  } else R.fpw.L = R.fpw.R = 0;
  for (const X of ['L', 'R']) if (R.fpw[X] <= 0.01) J['cl' + X].position.set(X === 'L' ? 0.06 : -0.06, 0.19, 0);
  const h = S.hook;
  R.hk = damp(R.hk || 0, h?.on && (S.tug || h.zip || (h.t > 0.05 && h.t < 0.18) || S.hold) ? 1 : 0, 24, dt);
  if (h?.on && S.hold && !fp) {
    // 팔이 잡힌 사람 쪽으로 당겨진다. 달리면 팔꿈치가 흔들리고, 돌릴 때는 두 팔을 다 편다
    const z = S.hold.spin;
    for (const X of z ? ['R', 'L'] : ['R']) {
      J['sh' + X].getWorldPosition(_p);
      _q.copy(h.a).sub(_p);
      const n = _q.length(),
        g = clamp((n - 0.5) / 1.6, 0, 1);
      armIK(R, X, _u.copy(_p).addScaledVector(_q, ((z ? 0.62 : 0.36 + 0.14 * g + 0.04 * sin(S.phase) * R.runW) * R.ch.scale) / (n || 1)), R.hk * (z ? 1 : 0.55 + 0.4 * g), true);
    }
  } else if (h?.on && R.hk > 0.01 && !(fp && (S.tug || h.zip || S.hold))) {
    const X = h.hand,
      Y = X === 'L' ? 'R' : 'L';
    armIK(R, X, h.a, R.hk);
    if (S.tug) {
      // 두 손으로 사슬을 쥔다. 당기는 순간 몸 쪽으로
      J['sh' + X].getWorldPosition(_p);
      _q.copy(h.a).sub(_p).normalize();
      const y = clamp((S.yank || 0) / 0.16, 0, 1);
      armIK(R, X, _u.copy(_p).addScaledVector(_q, 0.5 - y * 0.25), R.hk, true);
      armIK(R, Y, _u.copy(_p).addScaledVector(_q, 0.36 - y * 0.16), R.hk, true);
    }
  }
  trail(R, dt);
}
const _h = V();
const names = (R) => (R.nameOf ??= new Map(Object.entries(R.J).map(([n, o]) => [o, n])));
