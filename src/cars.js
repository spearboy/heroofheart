import { cbox, finish, surf } from './surface.js';
// 자동차: 평소에는 차로를 따라 달리고, 맞으면 순수 강체가 되어 밀리고 구른다
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, S, PI, UP, V, HH, clamp, damp, sin, cos, wrap } from './core.js';
import { EDGE, N, PITCH, drivable, land, shore } from './city.js';
import { T as W, night } from './time.js';
import { scene } from './view.js';
import { box, cyl, turn, join, paint } from './geo.js';
import { RAPIER, world, GROUP, owners, before, bodyMatrix, H } from './physics.js';
import { listeners, clang, glass } from './impact.js';
import { emit, rv } from './fx.js';
import { sfx } from './audio.js';
import { light } from './traffic.js';
import { Slots } from './pool.js';
import { roofLead } from './ride.js';
import { since } from './loop.js';

const SPAN = 6 * PITCH,
  COUNT = 60,
  GLASS = '#1c2430',
  TRIM = '#17181d',
  SEAL = '#0c0d10',
  CHROME = '#b9bec7',
  WELL = '#08080a',
  MATS = { '#ffffff': [0.3], [TRIM]: [0.58], [SEAL]: [0.42], [CHROME]: [0.16, 1], [WELL]: [0.95, 0, 0], '#26282e': [0.4], '#e9ecef': [0.45], '#2b2f38': [0.7], '#c3cdd6': [0.05, 1], '#4a4d55': [0.35, 1] };
/* deck: 보닛, 창턱, 트렁크로 이어지는 가운데 높이 [z, y]. belt: 창턱 높이. cab: 유리 집의 [뒤, 앞] 창턱과 지붕 z. 앞이 +z */
const SEDAN = {
  len: 4.5,
  w: 1.82,
  h: 1.42,
  wz: [1.38, -1.35],
  F: 2.23,
  low: 0.25,
  belt: 0.93,
  deck: [[-2.23, 0.88], [-2.1, 0.97], [-1.6, 0.99], [0.9, 0.97], [1.25, 0.95], [1.75, 0.905], [2.05, 0.845], [2.23, 0.76]],
  cab: [[-1.72, 1.2], [-0.98, 0.28]],
  cx: [0.77, 0.56],
  lamp: [0.6, 0.7],
  tail: [0.66, 0.8],
};
const KINDS = [
  { name: '세단', ...SEDAN },
  {
    name: 'SUV',
    len: 4.6,
    w: 1.94,
    h: 1.72,
    wz: [1.42, -1.38],
    F: 2.28,
    low: 0.33,
    belt: 1.06,
    deck: [[-2.28, 1.0], [-2.18, 1.08], [1.0, 1.1], [1.3, 1.08], [1.8, 1.05], [2.1, 1.0], [2.28, 0.91]],
    cab: [[-2.17, 1.22], [-1.9, 0.42]],
    cx: [0.84, 0.66],
    lamp: [0.74, 0.84],
    tail: [0.76, 0.98],
    clad: true,
  },
  { name: '택시', ...SEDAN, taxi: true },
  {
    name: '승합차',
    len: 5,
    w: 1.98,
    h: 2.05,
    wz: [1.6, -1.5],
    F: 2.48,
    low: 0.3,
    belt: 1.05,
    deck: [[-2.48, 0.98], [-2.4, 1.05], [1.6, 1.07], [1.95, 1.05], [2.25, 0.99], [2.42, 0.92], [2.48, 0.85]],
    cab: [[-2.41, 1.98], [-2.3, 1.12]],
    cx: [0.88, 0.74],
    lamp: [0.68, 0.79],
    tail: [0.64, 0.95],
    van: true,
  },
];
const at1 = (L, z) => {
  let i = 1;
  while (i < L.length - 1 && z > L[i][0]) i++;
  const [a, b] = [L[i - 1], L[i]];
  return a[1] + (b[1] - a[1]) * clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
};
const ARCH = (k) => 0.4 + (k.h > 1.6 ? 0.03 : 0),
  ROUND = [[0, 0.13], [0.018, 0.075], [0.06, 0.034], [0.13, 0.01], [0.24, 0]]; // 앞뒤 끝에서 거리 → 둥글게 들어간 양
// z 자리의 반쪽 단면 점 [x, y] 아홉 개: 바닥 모서리에서 옆면, 어깨를 돌아 보닛 가운데까지
function section(k, z) {
  const e = k.F - Math.abs(z),
    r = at1(ROUND, e),
    s = clamp((Math.abs(z) - k.F + 0.95) / 0.95, 0, 1),
    w = (k.w / 2) * (1 - 0.2 * s ** 2.6) - r * 0.75,
    top = at1(k.deck, z) - r * 0.5,
    yb = k.low + r * 0.7,
    sh = top - 0.045,
    L = (q) => yb + (sh - yb) * q,
    P = [[w - 0.07, yb], [w - 0.012, yb + 0.045], [w, L(0.42)], [w - 0.002, L(0.68)], [w - 0.02, L(0.74)], [w - 0.042, sh - 0.02], [w - 0.1, sh + 0.018], [w * 0.55, top - 0.002], [0, top + 0.008]];
  // 바퀴 자리는 둥글게 파내고 가장자리를 살짝 세운다
  for (const c of k.wz) {
    const R = ARCH(k),
      d = Math.abs(z - c);
    if (d >= R) continue;
    const ya = 0.34 + Math.sqrt(R * R - d * d);
    P[0][0] = P[1][0] = w + 0.012;
    P.forEach((p, i) => (p[1] = Math.max(p[1], ya + Math.min(i, 5) * 0.016)));
    if (P[2][1] < ya + 0.05) P[2] = [w + 0.01, ya + 0.045];
  }
  return P;
}
// 단면을 따라 t(0~8) 만큼 간 점. off 만큼 바깥으로 띄운다
function skin(k, z, t, off = 0) {
  const P = section(k, z),
    i = Math.min(7, t | 0),
    f = t - i,
    [a, b] = [P[i], P[i + 1]],
    l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [a[0] + (b[0] - a[0]) * f + ((b[1] - a[1]) / l) * off, a[1] + (b[1] - a[1]) * f - ((b[0] - a[0]) / l) * off, z];
}
// 높이 y 에서 차체 옆면의 x
const sideX = (k, z, y) => {
  const P = section(k, z);
  let i = 1;
  while (i < 5 && P[i + 1][1] < y) i++;
  return P[i][0] + (P[i + 1][0] - P[i][0]) * clamp((y - P[i][1]) / (P[i + 1][1] - P[i][1] || 1), 0, 1);
};
// 네 점 면들 → 메시. 좌우 대칭 사본도 함께 만든다. crease 보다 꺾인 곳은 각지게
function mesh(c, Q, crease = 0.5, mirror = true) {
  const P = [],
    tri = (a, b, d) => {
      P.push(...a, ...b, ...d);
      if (mirror) for (const p of [a, d, b]) P.push(-p[0], p[1], p[2]);
    };
  for (const [a, b, d, e] of Q) {
    tri(a, b, d);
    if (e) tri(a, d, e);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  return paint(crease ? toCreasedNormals(g, crease) : g, c);
}
// 두 점 줄 사이를 잇는 면
const band = (A, B) => A.slice(1).map((p, i) => [A[i], p, B[i + 1], B[i]]);
// 앞이나 뒤 모서리를 감싸는 띠. x0 에서 시작해 옆면 back 까지. dir 1 앞, -1 뒤
const wrapBand = (k, dir, y0, y1, x0, back, off) => {
  const line = (y) => {
    const zs = [0, 0.018, 0.06, 0.13, 0.24, 0.4, 0.6].filter((e) => e < back).concat(back),
      L = [[x0, y, dir * (k.F + off)]];
    if (x0 < sideX(k, dir * k.F, y) - 0.08) L.push([sideX(k, dir * k.F, y) - 0.02, y, dir * (k.F + off)]);
    for (const e of zs) L.push([sideX(k, dir * (k.F - e), y) + off * (e < 0.03 ? 0.6 : 1), y, dir * (k.F - e + off * (e < 0.03 ? 0.6 : 0))]);
    return L;
  };
  // 차체가 볼록하므로 높이도 나눠 밀착시킨다
  const n = Math.ceil((y1 - y0) / 0.05),
    L = Array.from({ length: n + 1 }, (_, i) => line(y0 + ((y1 - y0) * i) / n));
  return L.slice(1).flatMap((B, i) => (dir > 0 ? band(L[i], B) : band(B, L[i])));
};
// 차체 이음선: (z, t) 길을 따라 가는 검은 줄. 단면이 꺾이는 곳마다 끊어 표면에 붙인다
const seam = (k, path, w = 0.009) =>
  mesh(
    SEAL,
    path.slice(1).flatMap(([z1, t1], i) => {
      const [z0, t0] = path[i],
        up = t1 > t0, // 세로 줄은 z 로, 가로 줄은 단면을 따라 두껍게
        qs = up ? [0, ...[1, 2, 3, 4, 5, 6, 7].filter((t) => t > t0 && t < t1).map((t) => (t - t0) / (t1 - t0)), 1] : Array.from({ length: Math.ceil((z1 - z0) / 0.3) + 1 }, (_, j, n = Math.ceil((z1 - z0) / 0.3)) => j / n),
        d = up ? [0, 0, w / 2] : t0 > 5.5 ? [w / 2, 0, 0] : [0, -w / 2, 0];
      return band(...[-1, 1].map((g) => qs.map((q) => skin(k, z0 + (z1 - z0) * q, t0 + (t1 - t0) * q, 0.003).map((v, j) => v + d[j] * g))));
    }),
    0,
  );
// 지붕과 유리: 창턱 둘레와 지붕 둘레 사이를 기둥, 고무, 유리로 나눠 잇는다
function cabin(k) {
  const [[z0, z1], [r0, r1]] = k.cab,
    [xb, xt] = k.cx,
    yb = k.belt,
    yt = k.h - 0.05,
    cols = [],
    // 앞유리 가운데 → 앞 기둥 → 옆창 → 뒤 기둥 → 뒷유리 가운데. [x 비율, z 비율(1 앞, 0 뒤), 다음 칸의 재질]
    bow = 0.07;
  const B = k.van ? [0.63, 0.3] : k.clad ? [0.5, 0.2] : [0.5];
  cols.push([0, 1, 'g'], [0.5, 1, 'g'], [0.86, 0.985, 's'], [0.885, 0.98, 'b'], [0.975, 0.945, 's'], [0.985, 0.925, 'g']);
  for (const q of B) cols.push([1, q + 0.02, 's'], [1, q - 0.02, 'g']);
  cols.push(...(k.clad || k.van ? [[0.985, 0.075, 's'], [0.98, 0.06, 'b'], [0.88, 0.015, 's'], [0.86, 0.01, 'g'], [0.5, 0, 'g'], [0, 0, '']] : [[0.99, 0.2, 's'], [0.985, 0.185, 'b'], [0.88, 0.02, 's'], [0.86, 0.015, 'g'], [0.5, 0, 'g'], [0, 0, '']]));
  const pt = (c, f) => {
    const [x, z] = cols[c],
      q = f + 0.16 * f * (1 - f), // 위로 갈수록 살짝 배가 부르다
      a = z0 + (r0 - z0) * f,
      b = z1 + (r1 - z1) * f,
      e = z > 0.9 ? -bow * x * x * (1 - f * 0.4) : z < 0.1 ? bow * 0.6 * x * x : 0;
    return [x * (xb + (xt - xb) * (f * 2 - q)), yb - 0.02 + (yt - yb + 0.02) * f, a + (b - a) * z + e];
  };
  const O = { g: [], s: [], b: [] },
    rows = [0, 0.05, 0.36, 0.68, 0.93, 1];
  for (let c = 0; c < cols.length - 1; c++)
    for (let r = 0; r < rows.length - 1; r++) {
      const m = cols[c][2] === 'b' ? 'b' : r === 0 ? 's' : r === rows.length - 2 ? 's' : cols[c][2];
      O[m].push([pt(c, rows[r]), pt(c + 1, rows[r]), pt(c + 1, rows[r + 1]), pt(c, rows[r + 1])]);
    }
  // 지붕: 둘레에서 안으로 두 번 접어 볼록하게 닫는다
  const n = cols.length,
    zc = (r0 + r1) / 2,
    ring = (s, y) => cols.map((_, c) => { const p = pt(c, 1); return [p[0] * s, y, zc + (p[2] - zc) * s]; }),
    R = [ring(1, yt), ring(1.012, yt + 0.012), ring(0.93, k.h - 0.012), ring(0.6, k.h), ring(0, k.h + 0.004)];
  for (let i = 0; i < R.length - 1; i++) for (let c = 0; c < n - 1; c++) O.b.push([R[i][c], R[i][c + 1], R[i + 1][c + 1], R[i + 1][c]]);
  return { O, pt };
}
function shell(k) {
  // 칠한 차체
  const zs = new Set([...ROUND.map(([e]) => k.F - e), ...ROUND.map(([e]) => e - k.F), 0, k.F - 0.5, 0.5 - k.F, 0.45, -0.45]),
    R = ARCH(k);
  for (const c of k.wz) for (let i = 0; i <= 9; i++) zs.add(c + (R + (i % 9 ? 0 : 0.001)) * cos((i / 9) * PI));
  for (const c of k.wz) (zs.add(c - R + 0.004), zs.add(c + R - 0.004));
  const Z = [...zs].filter((z) => Math.abs(z) <= k.F).sort((a, b) => a - b),
    P = Z.map((z) => section(k, z).map(([x, y]) => [x, y, z])),
    body = [],
    clad = [];
  for (let i = 0; i < Z.length - 1; i++)
    for (let j = 0; j < 8; j++) (j < (k.clad ? 2 : 1) ? clad : body).push([P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j]]);
  const end = (L, f) => L.slice(1).map((p, j) => (f ? [L[j], p, [-p[0], p[1], p[2]], [-L[j][0], L[j][1], L[j][2]]] : [[-L[j][0], L[j][1], L[j][2]], [-p[0], p[1], p[2]], p, L[j]])),
    { O } = cabin(k),
    yb = k.belt;
  return finish(
    join(
      mesh('#ffffff', body, 0.5),
      mesh(TRIM, clad, 0.42),
      mesh('#ffffff', [...end(P.at(-1), true), ...end(P[0], false)], 0, false),
      mesh('#ffffff', O.b, 0.7),
      // 사이드미러, 손잡이, 뒤 날개
      [-1, 1].flatMap((x) => [
        cbox('#ffffff', 0.17, 0.115, 0.1, 0.03, x * (k.w / 2 + 0.06), yb + 0.1, k.cab[0][1] - 0.42),
        [0.02, -0.98].map((z) => cbox('#ffffff', 0.022, 0.026, 0.17, 0.008, x * (skin(k, z, 3.4)[0] + 0.012), skin(k, z, 3.4)[1], z)),
      ]),
      k.clad || k.van ? cbox('#ffffff', k.cx[1] * 1.6, 0.026, 0.12, 0.01, 0, k.h - 0.047, k.cab[1][0] - 0.015) : cbox('#ffffff', k.w * 0.6, 0.02, 0.1, 0.009, 0, at1(k.deck, -2.13) - 0.002, -2.12),
      k.taxi ? cbox('#ffffff', 0.56, 0.16, 0.2, 0.03, 0, k.h + 0.085, -0.3) : [],
    ),
    MATS,
    { ao: 0 },
  );
}
function trim(k) {
  // 유리, 고무, 바퀴집, 범퍼, 그릴, 이음선, 번호판
  const yb = k.belt,
    { F, low } = k,
    R = ARCH(k),
    { O } = cabin(k),
    G = mesh(GLASS, O.g, 0.6),
    g0 = k.lamp[0] - 0.02,
    chk = [],
    half = sideX(k, F, 0.5);
  // 바퀴집: 안쪽을 보는 둥근 벽과 막힌 면
  const well = k.wz.flatMap((c) => {
    const L = Array.from({ length: 11 }, (_, i) => [0.34 + sin((i / 10) * PI) * R, c + cos((i / 10) * PI) * R]),
      x1 = (z) => section(k, z)[0][0] - 0.004,
      x0 = k.w / 2 - 0.36;
    return [
      ...L.slice(1).map(([y, z], i) => [[x0, L[i][0], L[i][1]], [x1(L[i][1]), L[i][0], L[i][1]], [x1(z), y, z], [x0, y, z]]),
      ...L.slice(1).map(([y, z], i) => [[x0, 0.3, c], [x0, L[i][0], L[i][1]], [x0, y, z]]),
      [[x0, 0.2, c + R], [x0, 0.35, c + R], [x0, 0.35, c - R], [x0, 0.2, c - R]],
    ].map((q) => q.reverse());
  });
  if (k.taxi) for (let i = 0; i < 34; i++) for (const r of [0, 1]) if ((i + r) % 2) { const z = -1.68 + i * 0.09; if (k.wz.every((c) => Math.abs(z + 0.045 - c) > R + 0.02)) chk.push([skin(k, z, 2.0 + r * 0.32, 0.003), skin(k, z, 2.32 + r * 0.32, 0.003), skin(k, z + 0.09, 2.32 + r * 0.32, 0.003), skin(k, z + 0.09, 2.0 + r * 0.32, 0.003)]); }
  const [a0, a1] = [k.wz[0] - R - 0.05, k.wz[1] + R + 0.05];
  return finish(
    join(
      G,
      mesh(SEAL, O.s, 0.6),
      mesh(WELL, well, 0),
      // 바닥
      box(WELL, k.w - 0.7, 0.05, F * 2 - 0.3, 0, low + 0.03, 0),
      box(WELL, k.w - 0.16, 0.05, k.wz[0] - k.wz[1] - R * 2 - 0.02, 0, low + 0.03, (k.wz[0] + k.wz[1]) / 2),
      // 앞: 그릴, 아래 흡기구, 범퍼 날, 번호판
      mesh(SEAL, wrapBand(k, 1, g0 - 0.19, g0 - 0.01, 0, 0.02, 0.004), 0),
      Array.from({ length: 5 }, (_, i) => box(i === 4 ? CHROME : TRIM, half * 1.62, 0.012, 0.02, 0, g0 - 0.17 + i * 0.038, F + 0.008)),
      mesh(TRIM, wrapBand(k, 1, low + 0.1, low + 0.2, 0, 0.05, 0.006), 0),
      mesh(TRIM, wrapBand(k, -1, low + 0.1, low + 0.23, 0, 0.13, 0.006), 0),
      [-1, 1].map((x) => cbox('#c3cdd6', 0.1, 0.035, 0.03, 0.01, x * half * 0.78, low + 0.15, F + 0.004)), // 안개등
      box('#26282e', 0.5, 0.13, 0.016, 0, g0 - 0.12, F + 0.024),
      box('#e9ecef', 0.46, 0.1, 0.012, 0, g0 - 0.12, F + 0.032),
      box('#26282e', 0.5, 0.13, 0.016, 0, k.tail[0] - 0.09, -F - 0.004),
      box('#e9ecef', 0.46, 0.1, 0.012, 0, k.tail[0] - 0.09, -F - 0.012),
      [1, -1].flatMap((d) => [-0.155, -0.04, 0.03, 0.11].map((x, i) => box('#2b2f38', i ? 0.04 : 0.075, 0.055, 0.004, x, d > 0 ? g0 - 0.12 : k.tail[0] - 0.09, d * (F + (d > 0 ? 0.039 : 0.019))))),
      cbox(CHROME, 0.075, 0.075, 0.012, 0.02, 0, g0 + 0.045, F + 0.012).rotateZ(0),
      // 등 자리의 어두운 바탕
      mesh('#26282e', wrapBand(k, 1, k.lamp[0], k.lamp[1], half * 0.52, 0.36, 0.007), 0),
      mesh('#26282e', wrapBand(k, -1, k.tail[0], k.tail[1], half * 0.42, 0.26, 0.01), 0),
      // 문, 보닛, 트렁크 이음선
      seam(k, [[a0, 1.05], [a0, 5.6]]),
      seam(k, [[-0.42, 1.05], [-0.42, 5.6]]),
      seam(k, [[a1, 2.2], [a1 - 0.1, 5.6]]),
      seam(k, [[a1, 1.05], [a0, 1.05]]),
      seam(k, [[k.cab[0][1] + 0.03, 6.35], [F - 0.14, 6.35]]),
      seam(k, [[F - 0.135, 6.35], [F - 0.135, 8]]),
      k.clad || k.van ? [] : seam(k, [[-1.86, 6.35], [-1.86, 8]]),
      [-1, 1].flatMap((x) => [
        box('#c3cdd6', 0.12, 0.08, 0.004, x * (k.w / 2 + 0.065), yb + 0.1, k.cab[0][1] - 0.472),
        cbox(TRIM, 0.1, 0.03, 0.05, 0.01, x * (k.w / 2 - 0.03), yb + 0.045, k.cab[0][1] - 0.42),
        [0.02, -0.98].map((z) => box(SEAL, 0.004, 0.05, 0.14, x * (skin(k, z, 3.4)[0] + 0.002), skin(k, z, 3.4)[1] - 0.004, z)),
        cyl('#4a4d55', 0.035, 0.035, 0.1, 0, 0, 0, 10).rotateX(PI / 2).translate(x * half * 0.7, low + 0.09, -F + 0.02),
        // 와이퍼
        box(SEAL, 0.42, 0.012, 0.014, 0, 0, 0).rotateZ(-0.12).rotateY(-0.1).translate(x * 0.3 - 0.06, yb + 0.03, k.cab[0][1] + 0.005),
      ]),
      k.clad ? [-1, 1].map((x) => cbox(TRIM, 0.035, 0.035, 1.9, 0.01, x * (k.cx[1] - 0.03), k.h + 0.02, -0.75)) : cbox(TRIM, 0.035, 0.05, 0.13, 0.012, 0, k.h + 0.02, k.cab[1][0] + 0.12),
      k.taxi ? [box('#26282e', 0.46, 0.09, 0.208, 0, k.h + 0.085, -0.3), mesh(SEAL, chk, 0)] : [],
    ),
    { ...MATS, [GLASS]: [k.belt - 0.5, k.van ? 5 : k.clad ? 4 : 3, 0] },
    { ao: 0 },
  );
}
const lampsG = (k) => {
  const half = sideX(k, k.F, 0.5),
    ym = (k.lamp[0] + k.lamp[1]) / 2;
  return join(
    // 주간등 띠, 둥근 전조등 두 알, 뒤 등 띠
    mesh('#fff6dc', [...wrapBand(k, 1, k.lamp[1] - 0.022, k.lamp[1] - 0.008, half * 0.54, 0.33, 0.013), ...wrapBand(k, 1, k.lamp[0] + 0.006, k.lamp[0] + 0.014, half * 0.54, 0.2, 0.013)], 0),
    [-1, 1].flatMap((x) => [0.66, 0.9].map((q) => cyl('#fff6dc', 0.031, 0.027, 0.016, 0, 0, 0, 12).rotateX(PI / 2).translate(x * half * q, ym - 0.004, k.F + 0.008))),
    mesh('#ff3524', [...wrapBand(k, -1, k.tail[1] - 0.045, k.tail[1] - 0.012, half * 0.44, 0.24, 0.02), ...wrapBand(k, -1, k.tail[0] + 0.012, k.tail[0] + 0.03, half * 0.44, 0.24, 0.02)], 0),
    mesh('#7a120c', wrapBand(k, -1, k.tail[0] + 0.036, k.tail[1] - 0.052, half * 0.44, 0.24, 0.016), 0),
    cbox('#a01810', 0.3, 0.016, 0.012, 0.004, 0, k.h - 0.075, k.cab[1][0] - 0.07),
  );
};
// 바퀴 하나(바깥이 +x). 왼쪽은 돌려서 쓴다
const wheelG = () => {
  const lathe = (c, pts, n = 18) => turn(c, pts, 1, 1, n).rotateZ(-PI / 2), // [x, 반지름]
    spoke = (i) => {
      // 두 가닥씩 벌어지는 살: 앞면 하나와 뒤로 꺾인 옆면 둘
      const g = i & 1 ? 1 : -1,
        at = (r, u, d) => [0.05 + 0.044 * (r / 0.2) ** 2 - d, r, g * 0.036 * (r / 0.2) + u * (0.019 - 0.035 * r)],
        L = [-1.35, -0.75, 0.75, 1.35].map((u, j) => [0.03, 0.12, 0.215].map((r) => at(r, u, j % 3 ? 0 : 0.03)));
      return mesh(CHROME, L.slice(1).flatMap((B, j) => band(L[j], B)), 0.4, false).rotateX(((i >> 1) / 5) * PI * 2);
    };
  return finish(
    join(
      // 타이어: 안쪽 옆면 → 바닥 → 바깥 옆면
      lathe('#1c1c20', [[-0.1, 0.24], [-0.088, 0.333], [0.085, 0.335], [0.108, 0.308], [0.112, 0.268], [0.094, 0.226]], 20),
      // 휠: 테두리, 안쪽으로 파인 통, 브레이크 원판
      lathe(CHROME, [[0.09, 0.236], [0.104, 0.224], [0.05, 0.205]]),
      lathe('#1a1b1f', [[0.05, 0.205], [0.0, 0.18], [0.0, 0.0001]], 12),
      lathe('#6d7078', [[0.008, 0.155], [0.02, 0.15], [0.02, 0.05]], 14),
      box('#a32a22', 0.05, 0.13, 0.075, 0.03, 0, 0.135),
      Array.from({ length: 10 }, (_, i) => spoke(i)),
      lathe('#8f949d', [[0.05, 0.05], [0.08, 0.042], [0.083, 0.0001]], 10),
    ),
    { '#1c1c20': [0.86], [CHROME]: [0.36, 1], '#1a1b1f': [0.7, 0, 0.6], '#6d7078': [0.34, 1], '#a32a22': [0.45], '#8f949d': [0.3, 1] },
    { ao: 0.75, floor: false, cell: 0.02 },
  );
};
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
  _col = new THREE.Color(),
  ONE = new THREE.Matrix4(),
  FLIP = new THREE.Matrix4().makeRotationY(PI);

export function initCars() {
  const paintM = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.08 }),
    trimM = surf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.5 }), 'car'),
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
  wheelM = new THREE.InstancedMesh(wheelG(), surf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 }), 'paint'), COUNT * 4 + 4);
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
    o = off(c);
  let w = c.sp;
  const stopAt = (d) => {
    w = Math.min(w, d < 0.4 ? 0 : Math.sqrt(2 * 7 * d));
  };
  if (!drivable(c.axis, c.lane, s + c.dir * 24)) w = Math.min(w, 4.5);
  if (light(c.axis) !== 'g' && land(x, z) < 2) {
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
    M[1].slots.set(c.at, _m);
    if (c.alarm > 0 && sin(c.alarm * 16) < 0) _w.makeScale(0, 0, 0);
    else _w.copy(_m);
    M[2].slots.set(c.at, _w);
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
    for (let j = 0; j < 4; j++)
      wheelM.slots.set(
        c.i * 4 + j,
        _m
          .copy(c.m)
          .multiply(_w.makeRotationX(c.spin).setPosition((j & 1 ? 1 : -1) * (k.w / 2 - 0.12), 0.34, k.wz[j >> 1]))
          .multiply(j & 1 ? ONE : FLIP), // 바퀴는 바깥쪽만 휠이 보인다
      );
  }
}
