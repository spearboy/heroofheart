import { shock } from './impact.js';
import { flyerFx } from './flyer.js';
import * as THREE from 'three';
import { clamp, FWD, G, HH, PI, UP, V, cam, cos, sin } from './core.js';
import { K, after, band, bend, blast, burst, dust, emit, fire, flash, line, mark, rear, ring, rv, slash, smokeUp, spark, star, surface } from './fx.js';
import { SK } from './combat.js';
import { sfx } from './audio.js';
import { T } from './time.js';
import { ROPES } from './rig.js';

const _c = new THREE.Vector3(),
  _e = new THREE.Vector3(),
  _f = new THREE.Vector3();

/* ───── 효과 낱말: 아래 기술들은 이 낱말을 엮어 예고, 터짐, 여운을 만든다 ───── */
export const HC = [0xff7a2a, 0xcfdde2, 0xffcf6a, 0x7fc8ff, 0xb3a6ff]; // 불, 증기와 쇳빛, 바람, 번개, 별빛
const LIT = [0xffc27a, 0xf0f6f8, 0xfff0cc, 0xd6ecff, 0xdcd4ff]; // 같은 색의 밝은 쪽
const round = (n, f) => {
  for (let i = 0; i < n; i++) f(sin((i / n) * 2 * PI), cos((i / n) * 2 * PI), i);
};
const pillar = (p, size, h, c, life, ex, a) => surface(K.column, p, { size, x: V(0, h, 0), c, life, ex, a });
// 위로 뿜는 증기
function steam(p, n = 3, up = 6, size = 0.6) {
  for (let i = 0; i < n; i++) emit(p, _e.set(rv() * 0.7, up * (0.35 + (i / n) * 0.75), rv() * 0.7), { k: K.smoke, c: 0xd3dade, size: size * (1.2 - (i / n) * 0.5), life: 1, grow: 2.2, drag: 3, a: 0.62, swirl: 0.6 });
}
// 방향성 있는 획과 각진 파편
function rays(p, n, sp, c, d, wide = 0.5, life = 0.3) {
  for (let i = 0; i < n; i++) {
    _e.set(rv(), rv(), rv()).multiplyScalar(d ? wide : 1);
    if (d) _e.add(d);
    emit(p, _e.multiplyScalar(sp * (0.45 + Math.random() * 0.75)), { k: K.streak, c, size: 0.15, life, drag: 3.2, a: 1, swirl: 0 });
  }
}
function chips(p, n, sp, c, d, size = 0.13) {
  for (let i = 0; i < n; i++) {
    _e.set(rv(), 0.5 + Math.random() * 1.2, rv()).multiplyScalar(sp * (0.4 + Math.random() * 0.6));
    if (d) _e.addScaledVector(d, sp * 0.6 * Math.random());
    emit(p, _e, { k: K.shard, c, size, life: 1, g: 17, drag: 0.5, a: 1, swirl: 0 });
  }
}
// 서커스 무대에서 흩날리는 꽃잎과 금종이
function leaves(p, n, sp, d) {
  for (let i = 0; i < n; i++) {
    _e.set(rv(), rv() * 0.6 + 0.4, rv()).multiplyScalar(sp);
    if (d) _e.addScaledVector(d, sp * (0.5 + Math.random()));
    emit(p, _e, { k: K.shard, c: i % 3 ? 0xa3243f : 0xffe2a0, size: 0.13, life: 1.3, g: 1.2, drag: 1.8, a: 1, swirl: 9 });
  }
}
function motes(p, n, sp, spread = 0.3) {
  for (let i = 0; i < n; i++)
    emit(_f.set(p.x + rv() * spread, p.y + rv() * spread, p.z + rv() * spread), _e.set(rv(), rv() * 0.7 + 0.2, rv()).multiplyScalar(sp), { k: K.star, c: i % 3 ? HC[4] : 0xf2ecff, size: 0.34, life: 1.1, drag: 2.4, a: 0.95, swirl: 0.8 });
}
/* 타격: 짧은 별 섬광 → 맞은 면에서 퍼지는 압력 고리 → 때린 방향으로 튀는 획과 부스러기 → 영웅마다 다른 여운 */
export function hitFx(ci, p, d, k = 1) {
  const c = HC[ci],
    hot = ci === 1 ? 0xffc27a : c;
  star(p, 0.55 + k * 0.4, hot, 0.13);
  ring(p, d, 0.45 + k * 0.2, 0.13 + k * 0.03, LIT[ci]);
  rays(p, (4 + k * 5) | 0, 8 + k * 3, hot, d, 0.55, 0.24);
  emit(p, _e.copy(d).multiplyScalar(1.8).setY(0.6), { k: K.smoke, c: 0xb9aea6, size: 0.28 + k * 0.12, life: 0.5, grow: 2.2, drag: 3, a: 0.3 }); // 섬광이 꺼진 뒤에도 맞은 자리가 남는다
  if (ci === 0) {
    // 주먹이 나간 쪽으로 짧게 핥고 꺼지는 불길과 포물선을 그리는 잿불. 마무리는 작게 터진다
    const x = _f.copy(d).setY(d.y + 0.35);
    for (let i = 0; i < 2 + k * 2; i++) emit(p, _e.set(rv(), rv(), rv()).multiplyScalar(0.8).addScaledVector(d, 2 + Math.random() * 3), { k: K.flame, x, c, size: 0.3 + k * 0.1, life: 0.26, grow: 0.8, drag: 3, a: 0.9 });
    spark(p, (2 + k * 3) | 0, 3, d, 0xff8a3a);
    if (k >= 2) blast(p, 0.95);
  } else if (ci === 1) {
    chips(p, (k * 5) | 0, 5, 0xa8b0b6, d, 0.1);
    spark(p, (3 + k * 3) | 0, 4, d, 0xffc27a); // 쇠가 부딪쳐 튀는 불똥
    smokeUp(p, Math.max(1, k | 0), 0xc9ccd2, 0.42);
  } else if (ci === 2) leaves(p, (k * 5) | 0, 2.6, d);
  else if (ci === 3) bolt(p, c, 1 + (k | 0));
  else motes(p, (k * 5) | 0, 2.4);
}
/* 평타: 손발이 지나는 면을 따라 초승달. [기울기, 벌어진 각, 반지름, 높이] */
const SWING = {
  R: [0.18, -2, 1.45, 0.42],
  L: [-0.18, 2, 1.45, 0.42],
  whipR: [-0.22, -2.7, 3, 0.35],
  whipL: [0.22, 2.7, 3, 0.35],
  upper: [1.15, -2.4, 1.7, 0.35],
  slam: [1.2, 2.8, 2.2, 0.3],
  spin: [0.1, 5.9, 2.7, 0.3],
  kickR: [0.32, -2.3, 1.75, 0.1],
  kickL: [-0.32, 2.3, 1.75, 0.1],
  spinK: [0.12, -5.2, 1.95, 0.05],
  palmR: [0.1, -1.5, 1.75, 0.4],
  palmL: [-0.1, 1.5, 1.75, 0.4],
  palm2: [0.62, 2.2, 2.1, 0.35],
};
function swingFx(R) {
  const S = R.S,
    a = S.atk;
  if (!a) return (R.sw = null);
  if (R.sw === a || a.t < a.dur * 0.42 - 0.08) return;
  R.sw = a;
  const w = SWING[a.mv];
  if (!w || a.t > a.dur * 0.6) return;
  const { ci } = R,
    c = HC[ci],
    y = S.face || 0,
    d = V(sin(y), 0, cos(y)),
    fp = cam.fp && R === (G.spy || G.me), // 눈앞에서는 옅고 가늘게
    r = w[2] * (a.fin ? 1.25 : 1),
    p = V(S.p.x, S.p.y + w[3] - (fp ? 0.3 : 0), S.p.z),
    o = { r, w: r * (fp ? 0.16 : 0.44), arc: w[1], roll: w[0], c, on: S.p, life: a.fin ? 0.42 : 0.3, a: fp ? 0.6 : 1 };
  if (!fp || Math.abs(w[0]) < 0.4) slash(p, d, o); // 눈앞에서 세로 면은 판처럼 보인다
  if (ci === 1 && !fp) {
    // 주먹 앞에서 공기가 밀려나는 압력 고리와 관절에서 새는 김
    const k = V(p.x + d.x * 1.45, p.y + (a.mv === 'upper' ? 0.7 : 0.1), p.z + d.z * 1.45),
      n = a.mv === 'upper' ? UP : d;
    after(0.07, () => {
      ring(k, n, a.fin ? 1.3 : 0.75, 0.2, c);
      rays(k, 9, 10, 0xffc27a, n, 0.4, 0.2);
      for (let i = 0; i < 3; i++) emit(k, _e.set(n.x * 3 + rv() * 1.6, n.y * 3 + rv(), n.z * 3 + rv() * 1.6), { k: K.smoke, c, size: 0.26, life: 0.4, grow: 2, drag: 4, a: 0.32 });
    });
  }
  if (a.fin) {
    if (!fp) slash(p, d, { ...o, r: r * 0.72, roll: -w[0] || 0.5, arc: a.mv === 'palm2' ? -w[1] : w[1], c: ci === 1 ? R.ch.col[4] : LIT[ci], a: o.a * 0.6, wait: 0.04 });
    ring(V(p.x + d.x * 1.3, S.p.y - HH + 0.06, p.z + d.z * 1.3), UP, 2, 0.35, c, 0.05);
    if (fp) return;
    // 마무리는 휘두른 자리에 원소가 남는다
    const n = 9;
    for (let i = 0; i < n; i++) {
      const g = y + ((i / (n - 1)) * 2 - 1) * Math.min(2.6, Math.abs(w[1]) / 2) * Math.sign(w[1]),
        q = V(p.x + sin(g) * r * 0.85, p.y - 0.1, p.z + cos(g) * r * 0.85);
      if (Math.abs(w[0]) > 1) q.set(p.x + d.x * r * 0.8, p.y - 0.6 + (i / n) * 1.4, p.z + d.z * r * 0.8);
      after(0.03 + i * 0.012, () => {
        if (ci === 0) {
          const t = Math.abs(w[0]) > 1 ? _f.set(d.x, 1.6, d.z) : _f.set(cos(g) * Math.sign(w[1]), 0.3, -sin(g) * Math.sign(w[1]));
          emit(q, _e.copy(t).multiplyScalar(2 + Math.random() * 2), { k: K.flame, x: t, c, size: 0.26 + (i % 3) * 0.07, life: 0.22, grow: 0.9, drag: 3, a: 0.85 });
          i % 2 || spark(q, 2, 2.5, t, 0xff8a3a);
        }
        else if (ci === 1) i % 3 || smokeUp(q, 1, HC[1], 0.4);
        else if (ci === 2) leaves(q, 1, 1.6);
        else if (ci === 3) i % 3 || bolt(q, c, 1);
        else motes(q, 1, 0.5);
      });
    }
  }
}
/* 예고: 시전하는 동안 기운이 손으로 모이고 발밑에 무늬가 켜진다. 내 것과 남의 것 모두 S.cast 만 보고 그린다 */
function preFx(R, dt) {
  const S = R.S,
    o = S.cast,
    { ci } = R;
  if (!o || o.hit || o.t > o.dur * 0.5) return (R.pre = false);
  const big = o.i === 3,
    c = HC[ci];
  if (!R.pre) {
    R.pre = true;
    const p = V(S.p.x, S.p.y - HH + 0.06, S.p.z);
    surface(K.field, p, { size: big ? 2.6 : 1.5, c, life: o.dur * 0.75, ex: ci === 0 ? 0.5 : 1, a: 0.5 });
    band(p, { q: new THREE.Quaternion().setFromUnitVectors(FWD, UP), r: big ? 4.4 : 2.6, w: 0.6, up: 0.2, c, life: o.dur * 0.5, grow: -1 }); // 모여드는 고리
  }
  R.J[Math.random() < 0.5 ? 'wrR' : 'wrL'].getWorldPosition(_f);
  const at = _f.clone();
  flash(at, c, 0.22 + (o.t / o.dur) * 0.4);
  for (let n = dt * (big ? 110 : 70); n > 0; n--) {
    if (Math.random() > n) break;
    const a = Math.random() * 6.3,
      r = 0.9 + Math.random() * (big ? 1.6 : 0.8),
      p = V(at.x + sin(a) * r, at.y + rv() * r * 0.8, at.z + cos(a) * r);
    emit(p, _e.copy(at).sub(p).multiplyScalar(5.5), { k: ci === 0 && Math.random() < 0.4 ? K.flame : K.streak, c, size: 0.14, life: 0.2, drag: 0, a: 1, swirl: 0 });
    if (ci === 3 && Math.random() < 0.12) zig(p, at, c, 0.13, 0.15, 0.1);
    if (ci === 1 && Math.random() < 0.15) smokeUp(at, 1, HC[1], 0.25);
  }
}
/* 하늘에서 떨어지는 한 발 */
export function dropFx(ci, p) {
  const c = HC[ci];
  sfx(['fire', 'cannon', 'gust', 'zap', 'star'][ci], p, 0.8);
  ring(p, UP, 2.8, 0.4, c);
  mark(p, 1.6, c);
  flash(p, c, 0.9);
  if (ci === 3) {
    const sky = V(p.x + rv() * 3, p.y + 22, p.z + rv() * 3);
    zig(sky, p, c, 0.62, 0.9, 0.26);
    zig(sky, V(p.x + rv() * 2, p.y + 6, p.z + rv() * 2), c, 0.26, 0.8, 0.18);
    round(3, () => zig(p, V(p.x + rv() * 2.6, p.y + 0.12, p.z + rv() * 2.6), c, 0.2, 0.25, 0.3));
    star(V(p.x, p.y + 0.4, p.z), 1.6, c, 0.18);
    rays(p, 7, 9, c, UP, 0.7);
    return;
  }
  const from = V(p.x + 3, p.y + 14, p.z + 1.4);
  line(from, p, ci ? 0.6 : 1, c, 0.26);
  star(V(p.x, p.y + 0.5, p.z), 1.5, c, 0.2);
  if (ci === 0) {
    pillar(p, 1.1, 3.8, c, 0.5, 0.5);
    fire(p, 6, 3, 0.8, 4);
    chips(p, 6, 7, 0x4a3a38);
    after(0.18, () => smokeUp(p, 3, 0x3a3438, 0.9));
  } else if (ci === 1) {
    // 함포: 흙기둥과 폭염
    line(from, p, 0.3, 0xffd9a0, 0.2);
    fire(p, 7, 3.6, 0.8, 3.4);
    chips(p, 8, 8, 0x6a625c, UP, 0.16);
    dust(p, 6, 5, 0.5, 0x8a8078);
    after(0.12, () => smokeUp(p, 3, 0x3a3634, 1));
  } else {
    line(from, p, 0.24, 0xffffff, 0.2);
    motes(p, 8, 4);
    rays(p, 7, 9, c, UP, 0.8);
  }
}
/* 스킬 20종. o: p 가슴, foot 발밑, d 앞, at 놓을 자리, to 도착점, q 수치, A(앞거리, 높이) */
const CASTS = [
  [
    ({ p, d, q, y, c, A }) => {
      p.y -= 0.55;
      slash(p, d, { r: q.r, w: 2.5, arc: q.arc + 0.2, c, life: 0.46, roll: 0.07, up: 0.7 });
      slash(p, d, { r: q.r * 0.7, w: 1.5, arc: -q.arc, c: 0xffb45a, life: 0.4, roll: -0.25, wait: 0.07, up: 0.4 });
      mark(A(2.8), 2.2, c);
      // 사슬 끝이 쓸고 간 자리: 휩쓴 순서대로 크고 작은 불길이 붙고 잿불이 바깥으로 튄다
      for (let i = 0; i < 9; i++) {
        const a = y + (i / 8 - 0.5) * q.arc,
          r = q.r * (0.6 + 0.32 * ((i * 0.618) % 1)),
          s = V(p.x + sin(a) * r, p.y - 0.5, p.z + cos(a) * r);
        after(0.03 + i * 0.015, () => {
          fire(s, 1, 0.5, 0.36 + ((i * 0.37) % 1) * 0.5, 1.8);
          spark(s, 4, 4, _f.set(sin(a) * 20, 3, cos(a) * 20), 0xff8a3a);
          if (i % 3 === 1) line(p, V(s.x, s.y + 0.5, s.z), 0.11, 0xffc27a, 0.1, 0.25); // 팽팽하게 당겨진 사슬
        });
      }
      after(0.28, () => [2.4, 4.6].forEach((r) => smokeUp(A(r, 0.4), 1, 0x3a3438, 0.8)));
    },
    ({ p, foot, q, c }) => {
      // 몸에서 터지는 빛, 불덩이, 기둥은 보는 쪽에서 몸 뒤에 둔다: 터지는 동안에도 윤곽이 불 앞에 선다
      const bk = rear(foot, 1).sub(foot);
      star(p, 2.2, c, 0.2, 1);
      blast(rear(V(foot.x, foot.y + 1, foot.z), 0.9), 1.9, undefined, 1); // 몸에서 터져 나오는 불덩이가 가운데, 나머지는 그 둘레로 퍼진다
      pillar(rear(foot), 1.5, 4.2, c, 0.45, 0.6);
      ring(foot, UP, q.r, 0.5, c);
      mark(foot, 3.4, c);
      bend(foot, q.r * 1.3);
      round(12, (x, z, i) => x * bk.x + z * bk.z > -0.7 && emit(_f.set(foot.x + x * 0.8, foot.y + 0.3, foot.z + z * 0.8), _e.set(x * (8 + (i % 3) * 3), 1.6, z * (8 + (i % 3) * 3)), { k: K.flame, c, size: 0.55 + (i % 3) * 0.22, life: 0.55, grow: 0.5, drag: 2.6, a: 0.9 }));
      dust(foot, 12, 10, 0.5, 0x6a5a52);
      rays(p, 16, 14, c, UP, 1.2, 0.5);
      after(0.25, () => round(5, (x, z) => smokeUp(V(foot.x + x * q.r * 0.5, foot.y + 0.4, foot.z + z * q.r * 0.5), 1, 0x36302f, 1.1)));
    },
    ({ at, q, c }) => {
      surface(K.field, at, { size: q.r, c, life: q.t, ex: 0 });
      pillar(at, 1.3, 3.4, c, 0.5, 0.6);
      ring(at, UP, q.r * 1.1, 0.5, c);
      round(9, (x, z, i) => fire(V(at.x + x * q.r * 0.72, at.y + 0.1, at.z + z * q.r * 0.72), 1, 0.4, 0.42 + ((i * 0.618) % 1) * 0.5, 3));
    },
    ({ at, p, foot, c }) => {
      surface(K.field, at, { size: 7, c, life: 2, ex: 0.4, a: 0.55 });
      pillar(rear(foot), 1, 6.5, c, 0.7, 0.7);
      ring(foot, UP, 3.4, 0.5, c);
      rays(p, 14, 12, c, UP, 0.5, 0.5);
    },
  ],
  [
    ({ p, d, c, g, A }) => {
      // 산탄: 총구에서 부채꼴로 퍼지는 줄기와 연기
      const m = A(0.9, 0.2);
      flash(m, 0xffb060, 2.2);
      star(m, 2.4, 0xffc27a, 0.14);
      for (let i = 0; i < 4; i++) emit(m, _e.set(-d.z * 2.4 + rv(), 2.2 + Math.random() * 1.6, d.x * 2.4 + rv()), { k: K.shard, c: 0xd9a24a, size: 0.06, life: 0.9, g: 14, drag: 0.4, a: 1, swirl: 0 });
      rays(m, 26, 26, 0xffb45a, d, 0.35, 0.35);
      for (let i = 0; i < 14; i++) line(m, V(m.x + d.x * 8 + rv() * 3.4, m.y + rv() * 1.6, m.z + d.z * 8 + rv() * 3.4), 0.07, i % 3 ? 0xffd9a0 : 0xffffff, 0.1 + Math.random() * 0.06);
      ring(m, d, 1.7, 0.25, 0xffb060);
      steam(m, 4, 3, 0.7);
      bend(A(2), 5, 0.6);
    },
    ({ foot, q, c, g }) => {
      star(V(foot.x, foot.y + 0.6, foot.z), 2.6, 0xffc27a, 0.16, 1);
      flash(foot, 0xffb060, 2.6);
      round(5, (x, z, i) => after(i * 0.035, () => blast(V(foot.x + x * 3.1, foot.y + 0.5, foot.z + z * 3.1), 1.25)));
      ring(foot, UP, q.r, 0.55, c);
      ring(foot, UP, q.r * 0.7, 0.5, g, 0.08);
      mark(foot, 3.8, g);
      bend(foot, q.r * 1.4);
      dust(foot, 18, 9, 0.6);
      round(14, (x, z, i) => {
        const r = q.r * (i % 2 ? 0.42 : 0.72),
          s = V(foot.x + x * r, foot.y, foot.z + z * r);
        after(0.03 + r * 0.02, () => {
          chips(s, 2, 7, 0x9a9094, null, 0.2);
          i % 2 || steam(s, 3, 6, 0.5);
        });
      });
    },
    ({ S, p, foot, q, c, g, d }) => {
      surface(K.shell, S.p, { size: 1.75, c: g, life: 0.5, on: S.p });
      surface(K.shell, S.p, { size: 1.4, c: g, life: q.t, on: S.p, a: 0.3 });
      ring(foot, UP, 2.6, 0.5, g);
      for (let i = 0; i < 14; i++) {
        const s = i % 2 ? 1 : -1;
        emit(_f.set(p.x - d.x * 0.25, p.y + 0.2, p.z - d.z * 0.25), _e.set(d.z * s * (3 + Math.random() * 3) - d.x * 2, 1.2 + Math.random() * 1.5, -d.x * s * (3 + Math.random() * 3) - d.z * 2), { k: K.smoke, c, size: 0.6, life: 1.1, grow: 2.4, drag: 3, a: 0.6 });
      }
    },
    ({ at, p, foot, c, g }) => {
      // 신호탄을 쏘아 올리고 과녁을 비춘다
      surface(K.field, at, { size: 7.5, c: 0xff7a2a, life: 2, ex: 0.6, a: 0.5 });
      line(rear(p), rear(V(p.x, p.y + 22, p.z)), 0.5, 0xffb060, 0.4);
      star(p, 1.8, 0xffc27a, 0.2, 1);
      rays(p, 14, 14, 0xffb45a, UP, 0.3, 0.5);
      steam(foot, 6, 6, 0.7);
      ring(foot, UP, 3, 0.4, g);
    },
  ],
  [
    ({ d, c, A }) => {
      for (let j = 0; j < 3; j++) slash(A(1, 1.1), d, { r: 2.1 + j * 0.4, w: 1, arc: j % 2 ? -2.5 : 2.5, roll: [0.15, -0.6, 0.6][j], c: j ? c : 0xfff0cc, life: 0.5, wait: j * 0.05, v: V(d.x * 22, 0, d.z * 22) });
      leaves(A(1.4, 1), 14, 8, d);
      for (let j = 0; j < 6; j++) {
        const x = rv() * 0.9,
          s = A(1 + Math.random() * 2, 0.7 + Math.random());
        s.x += d.z * x;
        s.z -= d.x * x;
        line(s, V(s.x + d.x * 8, s.y, s.z + d.z * 8), 0.09, c, 0.35, 0, 0.7);
      }
    },
    ({ at, q, c }) => {
      pillar(at, 2.7, 7.5, c, q.t, 0.26, 0.8);
      pillar(at, 1.2, 6, 0xfff0cc, q.t, 0.3, 0.6);
      surface(K.field, at, { size: q.r, c, life: q.t, ex: 1.2, a: 0.45 });
      ring(at, UP, q.r, 0.5, c);
      dust(at, 10, 6, 0.5);
    },
    ({ p, d, c, to, go }) => {
      for (let j = 0; j < 6; j++) {
        const x = rv() * 0.6,
          h = -0.6 + j * 0.27;
        line(V(p.x + d.z * x, p.y + h, p.z - d.x * x), V(to.x + d.z * x, to.y + h, to.z - d.x * x), 0.17, j % 2 ? 0xfff0cc : c, 0.36, 0, 0.8);
      }
      for (let u = 1; u < go; u += 1.6) leaves(V(p.x + d.x * u, p.y, p.z + d.z * u), 2, 2, d);
      after(0.14, () => {
        slash(to, d, { r: 2.6, w: 1.1, arc: 2.6, roll: 0.75, c, life: 0.45 });
        slash(to, d, { r: 2.6, w: 1.1, arc: -2.6, roll: -0.75, c: 0xfff0cc, life: 0.45, wait: 0.05 });
        star(to, 1.3, c, 0.16);
      });
    },
    ({ p, d, foot, q, c }) => {
      [0.32, 0.56, 0.85].forEach((k, j) => slash(V(p.x, foot.y + 0.5 + j * 0.35, p.z), d, { r: q.r * k, w: 1.6 + j * 0.3, arc: j % 2 ? -5.6 : 5.6, c: j === 1 ? 0xfff0cc : c, life: 0.62, wait: j * 0.07, up: 0.9 }));
      pillar(rear(foot), 3, 9.5, c, 1.2, 0.34, 0.75);
      surface(K.field, foot, { size: q.r * 0.6, c, life: 1.3, ex: 1.4, a: 0.42 });
      ring(foot, UP, q.r, 0.6, c, 0.05);
      bend(foot, q.r * 1.2);
      dust(foot, 18, 13, 0.6);
      leaves(p, 34, 9);
    },
  ],
  [
    ({ p, d, c, to, go, foot }) => {
      zig(p, to, c, 0.55, 0.3, 0.32);
      zig(p, to, c, 0.26, 0.75, 0.24);
      zig(p, to, c, 0.2, 1, 0.2);
      star(p, 1.3, c, 0.16);
      for (let u = 1.5; u < go; u += 3) {
        const s = V(foot.x + d.x * u, foot.y, foot.z + d.z * u);
        mark(s, 0.9, c, UP, 2.4);
        zig(s, V(s.x + rv() * 1.8, s.y + 0.1, s.z + rv() * 1.8), c, 0.16, 0.2, 0.34);
      }
      after(0.12, () => {
        star(to, 1.8, c, 0.18);
        ring(to, d, 1.8, 0.3, c);
        bolt(to, c, 4);
      });
    },
    ({ p, c, hits, foot }) => {
      let a = p;
      star(p, 1.2, c, 0.16);
      ring(foot, UP, 2.2, 0.35, c);
      for (const e of hits || []) {
        const b = a;
        zig(b, e, c, 0.5, 0.3, 0.32);
        zig(b, e, c, 0.2, 0.7, 0.24);
        star(e, 1.2, c, 0.18);
        bolt(e, c, 2);
        after(0.12, () => bolt(e, c, 2));
        a = e;
      }
      if (!hits?.length) round(5, (x, z) => zig(p, V(p.x + x * 4, p.y + rv(), p.z + z * 4), c, 0.36, 0.45, 0.26));
    },
    ({ S, p, foot, q, c }) => {
      surface(K.shell, S.p, { size: 1.7, c, life: 0.45, on: S.p });
      surface(K.shell, S.p, { size: 1.35, c, life: q.t, on: S.p, a: 0.26 });
      pillar(rear(foot), 0.8, 5, c, 0.45, 0.9);
      star(p, 1.9, c, 0.2, 1);
      ring(foot, UP, 2.6, 0.4, c);
      round(6, (x, z) => zig(foot, V(foot.x + x * 2.4, foot.y + 0.1, foot.z + z * 2.4), c, 0.2, 0.3, 0.32));
    },
    ({ at, p, foot, c }) => {
      surface(K.field, at, { size: 7.5, c, life: 2, ex: 0.8, a: 0.5 });
      zig(rear(p), rear(V(p.x, p.y + 20, p.z)), c, 0.6, 0.6, 0.3); // 몸에서 솟는 벼락 줄기도 몸 뒤에 세운다
      star(V(p.x, foot.y + 0.75, p.z), 1.4, c, 0.2, 1); // 몸을 낮춰 땅을 짚는 동작이라 그 몸 높이에서 번진다
      ring(foot, UP, 3, 0.4, c);
    },
  ],
  [
    ({ p, d, c, q, A }) => {
      const s = A(0.9, 1.2),
        e = A(q.r, 1.2);
      line(s, e, 1.3, c, 0.42);
      line(s, e, 0.45, 0xffffff, 0.3);
      star(s, 2, c, 0.22);
      [3, 7.5, 13].forEach((r, j) => ring(A(r, 1.2), d, 1.5 - j * 0.25, 0.42, c, 0.02 + j * 0.03));
      after(0.05, () => star(e, 1.6, c, 0.24));
      for (let r = 1.5; r < q.r; r += 1.3) motes(A(r, 1.2), 1, 0.8, 0.5);
    },
    ({ at, q, c }) => {
      surface(K.field, at, { size: q.r, c, life: q.t, ex: 1.6 });
      surface(K.shell, V(at.x, at.y + 1.8, at.z), { size: 1.7, c, life: q.t });
      ring(at, UP, q.r, 0.5, c);
      bend(at, q.r, -0.8, 0.7);
      motes(V(at.x, at.y + 1.5, at.z), 12, 4);
    },
    ({ S, p, foot, q, c }) => {
      surface(K.shell, S.p, { size: 1.9, c, life: 0.5, on: S.p });
      surface(K.shell, S.p, { size: 1.5, c, life: q.t, on: S.p, a: 0.32 });
      ring(foot, UP, 2.6, 0.5, c);
      // 몸을 둘러 이어지는 별자리
      let a = null;
      for (let i = 0; i < 9; i++) {
        const g = i * 0.78,
          b = V(p.x + sin(g) * 1.75, p.y - 0.4 + ((i * 0.618) % 1) * 1.5, p.z + cos(g) * 1.75);
        const w = a;
        after(i * 0.03, () => {
          star(b, 0.45, c, 1.1);
          if (w) line(w, b, 0.07, c, 0.9, 0, 0.9);
        });
        a = b;
      }
    },
    ({ at, p, foot, c }) => {
      surface(K.field, at, { size: 8, c, life: 2.4, ex: 1.1, a: 0.6 });
      pillar(rear(foot), 0.8, 7, c, 0.7, 0.8);
      star(p, 1.8, c, 0.22, 1);
      ring(foot, UP, 3, 0.45, c);
      motes(p, 14, 4);
    },
  ],
];
export function castFx(R, i, o = {}) {
  const { S, ci } = R,
    q = o.q || SK[ci][i],
    y = S.face || 0,
    d = V(sin(y), 0, cos(y)),
    p = V(S.p.x, S.p.y + 0.3, S.p.z),
    foot = V(S.p.x, S.p.y - HH + 0.06, S.p.z),
    go = o.go ?? q.d ?? 0;
  CASTS[ci][i]({ at: V(foot.x + d.x * 6, foot.y, foot.z + d.z * 6), hits: null, ...o, S, q, y, d, p, foot, go, c: HC[ci], g: R.ch.col[4], to: V(p.x + d.x * go, p.y, p.z + d.z * go), A: (r, h = 0) => V(foot.x + d.x * r, foot.y + h, foot.z + d.z * r) });
  // 다른 참가자의 비는 보이기만 한다
  if (q.k === 'rain' && R !== G.me) for (let j = 0; j < q.n; j++) after(0.1 + j * 0.13, () => dropFx(ci, V(foot.x + d.x * 6 + rv() * q.r * 0.6, foot.y, foot.z + d.z * 6 + rv() * q.r * 0.6)));
}
/* 고유 스킬 5종 */
export function skillFx(R) {
  const { S, ci } = R;
  if (R !== G.me && S.cast) return castFx(R, S.cast.i); // 다른 참가자의 스킬 1~4 도 이 길로 들어온다
  const c = HC[ci],
    g = R.ch.col[4],
    p = S.p.clone(),
    foot = V(p.x, p.y - HH + 0.06, p.z),
    n = V().copy(S.v).normalize();
  if (n.lengthSq() < 0.5) n.copy(UP);
  flash(p, g, 1.4);
  if (ci === 0) {
    star(p, 1.7, c, 0.2);
    ring(p, n, 2.2, 0.4, c);
    for (let i = 0; i < 20; i++) emit(p, _e.copy(n).multiplyScalar(-4 - Math.random() * 8).add(_f.set(rv() * 2.6, rv() * 2.6 + 1, rv() * 2.6)), { k: K.flame, c, size: 0.95, life: 0.6, grow: 0.5, drag: 2.4, a: 0.9 });
    rays(p, 14, -15, c, n, 0.35, 0.5);
    if (R.wg) mark(foot, 2, c);
    after(0.14, () => smokeUp(p, 5, 0x36302f, 1));
  } else if (ci === 1) {
    ring(p, UP, 2.8, 0.4, c);
    star(p, 1.4, 0xffc27a, 0.16);
    rays(p, 14, 12, 0xffb45a, UP, 0.5, 0.4);
    round(8, (x, z) => emit(p, _e.set(x * 5, 1, z * 5), { k: K.smoke, c, size: 0.7, life: 1, grow: 2, drag: 3.4, a: 0.6 }));
  } else if (ci === 2) {
    pillar(foot, 2, 8.5, c, 0.95, 0.35, 0.85);
    for (let j = 0; j < 4; j++) slash(V(p.x, foot.y + 0.4 + j * 0.9, p.z), FWD, { r: 1.7 + j * 0.25, w: 0.8, arc: j % 2 ? -5.6 : 5.6, c: j % 2 ? 0xfff0cc : c, life: 0.6, wait: j * 0.05, up: 0.5, v: V(0, 5, 0) });
    ring(foot, UP, 3.8, 0.5, c);
    dust(foot, 10, 6, 0.45);
    leaves(p, 22, 5, UP);
  } else if (ci === 3) {
    surface(K.shell, p, { size: 1.8, c, life: 0.5, on: S.p });
    zig(V(p.x + rv() * 2, p.y + 20, p.z + rv() * 2), p, c, 0.6, 0.8, 0.28);
    round(7, (x, z) => zig(p, V(p.x + x * 3.2, p.y + rv() * 1.6, p.z + z * 3.2), c, 0.3, 0.45, 0.3));
    star(p, 2, c, 0.2);
    ring(foot, UP, 3.4, 0.4, c);
  } else {
    // 별 도약: 떠난 자리는 접히고 닿은 자리는 펼쳐진다
    const a = R.px?.clone() || p;
    surface(K.shell, a, { size: 1.3, c, life: 0.5 });
    star(a, 1.3, c, 0.24);
    line(a, p, 0.7, c, 0.36);
    line(a, p, 0.2, 0xffffff, 0.28);
    for (let u = 0.06; u < 1; u += 0.06) motes(V().lerpVectors(a, p, u), 1, 0.7, 0.4);
    surface(K.shell, p, { size: 1.7, c, life: 0.45, on: S.p });
    star(p, 1.9, c, 0.22);
    ring(p, n, 2.6, 0.45, c);
  }
}
// 줄이 걸리는 순간: 화염, 파편, 돌풍, 방전, 별무리
export function hookFx(R, r) {
  const p = r.a,
    c = R.ch.col[4],
    n = V().copy(R.S.p).sub(p).normalize();
  const up = R.S.wall?.up; // 벽을 오를 때는 1초에 두 번씩 걸린다: 소리를 줄이고 고리는 그리지 않는다
  sfx('hook' + R.ci, p, (R === G.me ? 1.6 : 1) * (up ? 0.5 : 1));
  spark(p, R.ci === 1 ? 22 : 8, 6, n, c);
  star(p, 0.7, HC[R.ci], 0.13);
  mark(p, R.ci === 1 ? 0.8 : 0.55, c, n, 2.4); // 벽에 남는 자국
  if (R.ci === 0) {
    fire(p, 3, 1.6, 0.2); // 달군 사슬이 튀기는 잔불. 다섯부터는 폭발이 되어 줄을 걸 때마다 불덩이가 터진다
    flash(p, c, 0.3);
  } else if (R.ci === 1) {
    dust(p, 10, 5, 0.3);
    chips(p, 9, 6, 0x9a9298, n);
    if (!up) ring(p, n, 2, 0.3, 0xd8dde2);
    if (R === G.me) G.shake = Math.max(G.shake, up ? 0.14 : 0.28);
  } else if (R.ci === 2) {
    leaves(p, 9, 3, n);
    slash(p, n, { r: 1.5, w: 0.5, arc: 5, c, life: 0.5 });
  } else if (R.ci === 3) bolt(p, c, 4);
  else {
    motes(p, 9, 2.6);
    if (!up) ring(p, n, 1.5, 0.6, c);
  }
}
// 내 캐릭터와 다른 참가자 모두 상태 변화만 보고 같은 효과를 낸다
export function updateFx(R, dt) {
  const S = R.S,
    mine = R === G.me,
    c = R.ch.col[4],
    hs = Math.hypot(S.v.x, S.v.z),
    sp = S.v.length(),
    foot = _c.copy(S.p);
  foot.y -= HH - 0.08;
  // 강타가 방금 무언가에 닿았다(moves.js hit 이 quake 를 1.5 로 둔 직후). 벤치처럼 움직이는 물건 위에 떨어지면 그 프레임 끝에는 땅 판정이 풀려 있어서, 땅에 선 순간만 보면 강타의 충격이 통째로 빠졌다(곁의 사람도 적도 그대로 서 있었다)
  const slammed = R.wslam && !S.slam && S.quake > 1.45;
  R.wslamT = slammed ? 0.3 : Math.max(0, (R.wslamT || 0) - dt); // 강타의 충격이 나간 뒤 0.3초는 착지 이펙트를 또 내지 않는다(벤치에 닿은 다음 프레임에 땅 판정이 붙으면 충격이 두 번 나간다)
  if (slammed || (S.ground && !R.wg && S.landPow > 0.05 && !R.wslamT)) {
    /* 뛰기와 낮은 착지(4m 아래)는 발밑의 작은 먼지뿐이다(가장 높이 뛰는 제피라의 도약이 세기 0.32). 그 위로는 세기 h 에 비례해 낮게 깔리는 먼지 자락과 불꽃이 붙고,
       파편은 높은 낙하(8m 위)에서, 돌덩이와 땅의 균열은 더 높은 낙하(12m 위)에서만 나온다. 먼지는 무릎 아래로 깔려 30m 를 떨어져도 영웅을 가리지 않는다 */
    const k = slammed ? 1 : S.slide && S.landPow <= 0.7 ? 0.3 : S.landPow, // 미끄러지거나 전선을 타며 내려서면 자세 때문에 세기가 0.65~0.7 로 올라가 있다(moves.js, toys.js). 수직으로 찧은 것이 아니다
      h = R.wslam ? 1 : clamp((k - 0.36) / 0.64, 0, 1);
    if (h > 0) shock(foot.clone().setY(foot.y - 0.06), UP, R.wslam ? 1.8 : Math.max(0.29, k * 3.5 - 2.5)); // 0.3 아래의 충격은 둘레만 흔든다. 돌과 균열은 12m 위에서 떨어질 때부터 커진다
    if (h > 0) dust(foot, (9 + h * 14) | 0, 3.5 + h * 4.5, 0.15 + h * 0.07);
    else dust(foot, (3 + k * 7) | 0, 1.2 + k * 2, 0.12);
    if (h > 0.2) spark(foot, (h * 12) | 0, 4 + h * 5, null, c);
    if (h > 0.4) {
      chips(foot, (h * 10) | 0, 2 + h * 4, 0x9a9094);
      flash(foot, c, h * 0.35);
      if (R.ci === 0) fire(foot, 4, 2.4, 0.2); // 잔불만: 다섯부터는 폭발이 된다
      if (R.ci === 3) bolt(foot, c, 2);
    }
    if (R.wslam) {
      // 거신 낙하: 땅에 남는 열과 둘레로 솟는 증기
      const p0 = foot.clone();
      mark(foot, 4.2, c);
      bend(foot, 13);
      star(_e.copy(foot).setY(foot.y + 0.5).clone(), 2.2, HC[1], 0.18);
      round(9, (x, z, i) => after(0.05 + i * 0.012, () => steam(V(p0.x + x * 3.6, p0.y, p0.z + z * 3.6), 3, 7)));
    }
    sfx(k > 0.45 ? 'landhard' : R.ci === 1 ? 'heavy' : 'land', foot, 0.4 + k * 0.7);
    if (mine) G.shake = Math.max(G.shake, k * 0.9);
  }
  preFx(R, dt);
  swingFx(R);
  chargeFx(R, foot, c, dt);
  wallFx(R, c, hs, dt);
  if (!S.ground && R.wg && S.v.y > 4) dust(foot, 4, 1.6, 0.12);
  if (S.slide) {
    for (let i = 0; i < 2; i++)
      emit(foot, _e.set(S.v.x * 0.3 + rv(), 0.8 + Math.random(), S.v.z * 0.3 + rv()), {
        c: 0xd9c2b4,
        size: 0.22,
        life: 0.7,
        grow: 2.4,
        drag: 3,
        a: 0.4,
      });
    if (sp > 20)
      emit(foot, _e.set(S.v.x * 0.5 + rv() * 3, 2 + Math.random() * 3, S.v.z * 0.5 + rv() * 3), {
        c: 0xffc060,
        size: 0.12,
        life: 0.4,
        g: 14,
        add: 1,
        a: 1,
      });
  } else if (S.ground && (hs > 6 || (S.jc > 0.02 && hs > 1))) {
    const n = Math.floor(S.phase / PI);
    if (n !== R.stepN) {
      R.stepN = n;
      R.J[n & 1 ? 'toR' : 'toL'].getWorldPosition(_f);
      foot.x = _f.x;
      foot.z = _f.z; // 실제로 디딘 발 자리
      sfx(R.ci === 1 ? 'heavy' : T.rain > 0.3 && foot.y < 1 ? 'stepwet' : 'step', foot, clamp(0.5 + hs * 0.05, 0.5, 1.2));
      if (R.ci === 1) dust(foot, 7, 2.4, 0.2); else if (R.ci === 3 && hs > 12) burst(foot, 7, { c, sp: 4, size: 0.07, life: 0.25, add: 1, a: 1 });
      else if (R.ci === 2) emit(foot, _e.set(0, 0.8, 0), { c, size: 0.1, life: 0.6, add: 1, a: 0.5 });
      else dust(foot, 3, 1.2, 0.12);
    }
  }
  for (const r of [S.rope, S.rope2]) {
    if (!r.on) r.hit = false;
    else if (!r.hit && r.t >= ROPES[R.ci].wind + ROPES[R.ci].fly) {
      r.hit = true;
      hookFx(R, r);
    }
  }
  if (S.boost && !R.wb && !S.ride && !(R.ch.fly && !(R.jetK > 0.05))) {
    // 카르돈이 막 떠오르며 가속할 때(벽 꼭대기, 이륙)는 점화(flyer.js)만 터진다: 겹치면 고리 셋과 섬광이 온몸과 벽을 덮는다
    flash(S.p, c, 1);
    spark(S.p, 16, 7, S.v, c);
    const n = _e.copy(S.v).normalize().clone();
    ring(S.p, n, 2.6, 0.4, c);
    rays(S.p, 12, -9, c, n, 0.4);
    sfx(R.ci === 0 ? 'fire' : 'leap', S.p, 0.6);
    if (mine) G.shake = Math.max(G.shake, 0.3);
  }
  if (S.skN !== R.skN) {
    if (R.skN !== undefined) skillFx(R);
    R.skN = S.skN;
  }
  const trail = S.ride ? 0 : S.boost || S.over > 0 || S.slam ? 1 : S.trick && !S.trick.over ? 0.6 : sp > 27 ? 0.28 : 0; // 손발에서 이어지는 빛 궤적
  const L = (R.limb ??= {});
  if (trail)
    for (const n of ['wrL', 'wrR', 'toL', 'toR']) {
      R.J[n].getWorldPosition(_f);
      const o = L[n];
      if (o && o.distanceToSquared(_f) < 9) line(o, _f.clone(), 0.1, c, Math.min(0.28, 3.2 / sp), 0, trail * 0.62); // 길어야 3m 남짓: 가속하면 카메라까지 뻗어 화면을 가로지르는 막대가 된다
      (L[n] ??= V()).copy(_f);
    }
  else R.limb = null;
  if (S.perfect) {
    S.perfect = false;
    const n = _e.copy(S.v).normalize().clone();
    ring(S.p, n, 4.6, 0.5, c);
    ring(S.p, n, 2.6, 0.6, 0xffffff, 0.06);
    star(S.p, 1.5, c, 0.2);
    rays(S.p, 20, -14, c, n, 0.5);
    bend(S.p, 6, 0.7);
  }
  if (S.bump) {
    // 스치는 정도(벽으로 초속 14m 아래)는 잔먼지와 갑옷이 긁히는 불꽃뿐이다. 파편은 그 위에서, 돌과 균열은 세게 박을 때(초속 18m 위)만
    const { p, n, k } = S.bump,
      h = clamp((k - 0.45) / 0.55, 0, 1);
    S.bump = null;
    if (R.ch.fly) spark(p, (5 + k * 12) | 0, 4 + k * 5, n);
    dust(p, h > 0 ? (9 + h * 8) | 0 : 4, 2 + k * 4, h > 0 ? 0.22 : 0.14);
    if (h > 0) {
      shock(p, n, Math.max(0.29, k * 1.5 - 0.6)); // 0.3 아래의 충격은 둘레만 흔든다
      chips(p, (3 + h * 8) | 0, 3 + k * 4, 0x9a9094, n);
      sfx('rubble', p, k);
    }
    sfx('body', p, 0.6 + k * 0.6);
    if (mine) G.shake = Math.max(G.shake, k * 0.6);
  }
  if (R.ch.fly) flyerFx(R, dt);
  if (S.glide && Math.random() < 0.5) {
    R.J[Math.random() < 0.5 ? 'wrL' : 'wrR'].getWorldPosition(_f);
    emit(_f, _e.set(0, 0, 0), { c: 0xffffff, size: 0.16, life: 0.7, add: 1, a: 0.35 });
  }
  // 고유 기운: 불티, 증기, 바람결, 방전, 별가루
  if (S.over > 0 && R.ci === 3 && Math.random() < 0.25) bolt(S.p, c, 1);
  if (R.ci === 3 && !(R === G.me && cam.fp) && Math.random() < dt * (S.over > 0 ? 14 : S.swing && !S.ground ? 3.5 : 1.2)) {
    // 등 코일에서 어깨 애자로, 또는 등뼈를 따라 튀는 방전
    const s = Math.random() < 0.5 ? 1 : -1;
    R.J.chest.localToWorld(_f.set(0, 0.16 - Math.random() * 0.25, -0.14));
    zig(_f, R.J.chest.localToWorld(Math.random() < 0.7 ? V(s * 0.153, 0.29, -0.16) : V(0, -0.15, -0.12)), c, 0.035, 0.05, 0.1);
  }
  if (S.ride); // 오토바이에서는 불꼬리도 증기도 끌지 않는다
  else if (R.ci === 0 && (S.boost || sp > 24)) {
    R.J.chest.getWorldPosition(_f);
    _f.y -= 0.12;
    // 달려온 쪽으로 눕는 불꼬리. 아무리 빨라도 몸 뒤 1.5m 안에서 꺼져 화면 가운데를 가리지 않는다
    const n = S.boost ? 4 : 2,
      x = V().copy(S.v).multiplyScalar(-1 / sp);
    for (let i = 0; i < n; i++) emit(_c.copy(_f).addScaledVector(S.v, (-dt * i) / n), _e.copy(S.v).multiplyScalar(1 - (3 + Math.random() * 3) / sp), { k: K.flame, x, c, size: S.boost ? 0.42 : 0.3, life: 0.28, grow: 0.2, a: 0.7 });
    if (Math.random() < 0.6) emit(_f, _e.set(rv() * 2, 1 + rv(), rv() * 2), { k: K.streak, c: 0xff7a22, size: 0.05, life: 0.8, drag: 1, a: 1, swirl: 6 });
  } else if (R.ci === 1 && S.boost)
    for (const s of [1, -1]) {
      R.J.chest.localToWorld(_f.set(s * 0.12, 0.32, -0.26));
      emit(_f, _e.set(-S.v.x * 0.12 + rv() * 0.5, 1.4 + Math.random(), -S.v.z * 0.12 + rv() * 0.5), {
        c: 0xd9dde2,
        size: 0.4,
        life: 0.9,
        grow: 2.6,
        drag: 1.6,
        a: 0.4,
      });
    }
  R.wg = S.ground;
  R.wslam = S.slam;
  R.wb = S.boost;
  (R.px ??= V()).copy(S.p);
}

// 두 점 사이의 꺾인 번개
export function zig(a, b, c, w = 0.3, dev = 0.35, life = 0.2) {
  const n = Math.max(2, Math.min(14, Math.ceil(a.distanceTo(b) / 1.1))),
    p = a.clone(),
    o = V();
  for (let i = 1; i <= n; i++) {
    o.lerpVectors(a, b, i / n);
    if (i < n) o.set(o.x + rv() * dev, o.y + rv() * dev, o.z + rv() * dev);
    line(p, o, w, c, life, 0.6);
    p.copy(o);
  }
}
// 사방으로 뻗는 짧은 번개 가지
export function bolt(p, c, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.3,
      l = 0.9 + Math.random() * 0.9;
    zig(p, V(p.x + sin(a) * l, p.y + rv() * l * 0.8, p.z + cos(a) * l), c, 0.17, 0.2, 0.16);
  }
  flash(p, c, 0.4);
}

/* 차지 3단계: 모이는 실먼지 → 원소가 피어남 → 가득 차면 발밑이 떨린다 */
function chargeFx(R, foot, c, dt) {
  const S = R.S,
    j = S.ground ? S.jc || 0 : 0,
    was = R.jcF || 0;
  R.jcF = j;
  if (j < 0.04) return;
  for (const at of [0.5, 1])
    if (was < at && j >= at) {
      ring(foot, UP, 0.9 + at * 1.3, 0.4, at === 1 ? 0xffffff : c);
      burst(foot, 14 * at, { c, sp: 2.5 + at * 2, size: 0.06, life: 0.6, add: 1, a: 1 });
      if (at === 1) flash(S.p, c, 0.5);
    }
  // 초당 개수로 뿌려 프레임 속도와 무관하게
  R.jcE = Math.min(6, (R.jcE || 0) + dt * (30 + j * 90));
  while (R.jcE > 1) {
    R.jcE--;
    const a = Math.random() * 2 * PI,
      q = 0.7 + Math.random() * (0.5 + j),
      x = sin(a),
      z = cos(a);
    _f.set(foot.x + x * q, foot.y + 0.02 + Math.random() * 0.1, foot.z + z * q);
    if (Math.random() < 0.4) {
      emit(_f, _e.set(-x * q * 2.6, 0.35, -z * q * 2.6), { c: 0xcbb8ac, size: 0.09, life: 0.45, grow: 1.4, drag: 0.8, a: 0.3 });
      continue;
    }
    if (R.ci === 0) {
      _f.y += Math.random() * 0.5;
      emit(_f, _e.set(-x * 1.6, 1.4 + j * 2, -z * 1.6), { c: 0xffffff, fire: 1, size: 0.07 + j * 0.05, life: 0.55, drag: 0.8, add: 1, swirl: 5 });
    } else if (R.ci === 1) {
      const up = Math.random() < 0.5 * j; // 잔돌이 떠오르고 등에서 김이 샌다
      if (up) emit(_f, _e.set(0, 0.9 + j, 0), { c: 0x7e7076, size: 0.07, life: 0.7, g: 1.2, drag: 0.4, a: 1, swirl: 0 });
      else {
        R.J.chest.localToWorld(_f.set(x > 0 ? 0.12 : -0.12, 0.3, -0.24));
        emit(_f, _e.set(rv() * 0.4, 1.5 + j, rv() * 0.4), { c: 0xd9dde2, size: 0.12, life: 0.6, grow: 2.2, drag: 1.4, a: 0.25 });
      }
    } else if (R.ci === 2) {
      _f.y += Math.random() * 1.2;
      emit(_f, _e.set(z * 3.4 - x * 1.4, 0.8 + j, -x * 3.4 - z * 1.4), { c: Math.random() < 0.3 ? 0xffffff : c, size: 0.06, life: 0.6, drag: 0.4, add: 1, a: 0.8 });
    } else if (R.ci === 3) {
      emit(_f, _e.set(rv() * 3, Math.random() * 3 * j, rv() * 3), { c: Math.random() < 0.4 ? 0xffffff : c, size: 0.055, life: 0.16, drag: 0, add: 1, a: 1, swirl: 60 });
      if (Math.random() < 0.03 * j) bolt(_f, c, 1);
    } else {
      _f.y += Math.random() * 1.5;
      emit(_f, _e.set(z * 1.1 - x * 0.7, 0.15, -x * 1.1 - z * 0.7), { c: Math.random() < 0.5 ? 0xffffff : c, size: 0.05, life: 1, drag: 0.3, add: 1, a: 1, swirl: 0.6 });
    }
  }
  if (j >= 1 && R === G.me) G.shake = Math.max(G.shake, 0.14);
}
/* 원소별 잔입자: 불티, 돌가루, 바람결, 방전, 별가루 */
function grit(R, p, n, k, c) {
  const { ci } = R;
  if (ci === 0) {
    spark(p, (k * 5) | 0, 2.5, n, 0xffa040);
    for (let i = 0; i < k * 3; i++) emit(p, _e.copy(n).multiplyScalar(1 + Math.random()).add(_b.set(rv(), 0.8 + Math.random(), rv())), { c: 0xffffff, fire: 1, size: 0.09, life: 0.4, drag: 1.5, add: 1 });
  } else if (ci === 1) {
    for (let i = 0; i < k * 6; i++)
      emit(p, _e.copy(n).multiplyScalar(1.5 + Math.random() * 2.5).add(_b.set(rv() * 1.6, Math.random() * 1.5, rv() * 1.6)), { c: i % 2 ? 0x8d8288 : 0xb5aaa8, size: 0.06, life: 0.8, g: 14, drag: 0.4, a: 1 });
    dust(p, (k * 3) | 0, 1.4, 0.16);
  } else if (ci === 2) {
    for (let i = 0; i < k * 4; i++) emit(p, _e.copy(n).multiplyScalar(1.2).add(_b.set(rv() * 1.4, rv() * 1.4, rv() * 1.4)), { c: i % 2 ? 0xffffff : c, size: 0.06, life: 0.7, drag: 1.5, add: 1, swirl: 8 });
  } else if (ci === 3) burst(p, (k * 8) | 0, { c, sp: 5, size: 0.055, life: 0.18, add: 1, a: 1, swirl: 40 });
  else for (let i = 0; i < k * 4; i++) emit(p, _e.copy(n).multiplyScalar(0.7).add(_b.set(rv() * 0.8, rv() * 0.8, rv() * 0.8)), { c: i % 2 ? 0xffffff : c, size: 0.055, life: 1.1, drag: 1.2, add: 1, a: 1, swirl: 0.5 });
}
const _b = new THREE.Vector3(),
  _w = new THREE.Vector3();
function wallFx(R, c, hs, dt) {
  const S = R.S,
    w = S.wall,
    mine = R === G.me;
  if (w?.n && !S.ground) {
    (R.wN ??= V()).set(w.n.x, 0, w.n.z);
    const s = Math.floor(S.phase / PI),
      X = s & 1 ? 'R' : 'L';
    if (s !== R.wStep && !(w.out > 0.3)) {
      // 발코니를 돌아 사슬에 매달린 동안(out)에는 발이 벽에 닿지 않는다
      R.wStep = s;
      R.J['to' + X].getWorldPosition(_w);
      _w.addScaledVector(R.wN, 0.04);
      grit(R, _w, R.wN, 1, c);
      if (w.up && R.ci !== 1) chips(_w, 2, 1.4, 0x8d8288, R.wN, 0.05); // 벽을 차며 오를 때는 돌 부스러기가 떨어진다(카르돈은 grit 에 들어 있다)
      for (let i = 0; i < 3; i++) emit(_w, _e.copy(R.wN).multiplyScalar(0.8 + Math.random()).add(_b.set(rv() * 0.5, 0.2, rv() * 0.5)), { c: 0xcdbfb6, size: 0.12, life: 0.55, grow: 2, drag: 2.5, a: 0.28 });
      sfx(R.ci === 1 ? 'heavy' : 'step', _w, w.up ? 0.55 : 0.9);
    }
    // 줄 없이 미끄러지기 시작하면 발밑이 긁힌다
    if (!S.rope.on && S.v.y < -3 && Math.random() < dt * 60) {
      R.J['an' + X].getWorldPosition(_w);
      emit(_w, _e.set(S.v.x * 0.2 + rv() * 0.4, 0.6, S.v.z * 0.2 + rv() * 0.4), { c: 0xd9ccc2, size: 0.1, life: 0.6, grow: 2, drag: 2, a: 0.32 });
      if (Math.random() < 0.4) spark(_w, 1, 2, S.v, 0xffb45a);
    }
  }
  if ((S.kick || 0) > (R.wk || 0) + 0.05 && R.wN) {
    _w.copy(S.p).addScaledVector(R.wN, -0.33);
    _w.y -= 0.5;
    ring(_w, R.wN, 1.7, 0.32, c);
    grit(R, _w, R.wN, 4, c);
    dust(_w, 8, 2.6, 0.16);
  }
  R.wk = S.kick || 0;
  if ((S.zip || 0) > (R.wz || 0) + 0.05) {
    _e.copy(S.v).normalize();
    ring(S.p, _e.clone(), 1.9, 0.3, c);
    grit(R, S.p, _w.copy(S.v).multiplyScalar(-0.08).clone(), 4, c);
  }
  R.wz = S.zip || 0;
  if (S.zip > 0)
    // 손끝과 발끝에서 실처럼 이어지는 궤적
    for (const n of ['wrL', 'wrR', 'toL', 'toR']) {
      R.J[n].getWorldPosition(_w);
      for (let i = 0; i < 4; i++) emit(_w.addScaledVector(S.v, -dt / 4), _e.copy(S.v).multiplyScalar(0.03), { c: i ? c : 0xffffff, fire: R.ci === 0 && i > 1 ? 1 : 0, size: 0.055, life: 0.45, drag: 1, add: 1, a: 0.75, swirl: [2, 0, 9, 30, 1][R.ci] });
    }
}
