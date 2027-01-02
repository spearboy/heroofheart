// 거리 물건: 모두 Rapier 강체. 무거운 것은 바닥에 고정돼 있다가 세게 맞으면 뽑힌다
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { U as SURF, cbox, crown, finish, leafMaterial, surf, tube } from './surface.js';
import { line } from './letters.js';
import { G, S, PI, UP, V, HH, clamp, damp, sin } from './core.js';
import { GROVE, LAMPC, N, SIDE, h01, hash, kindAt, parks, land, wet } from './city.js';
import { camera, scene } from './view.js';
import { BlockPool, Slots } from './pool.js';
import { box, cyl, orb, turn, paint, join } from './geo.js';
import { RAPIER, world, GROUP, owners, bodyMatrix } from './physics.js';
import { listeners, clang, shock } from './impact.js';
import { emit, burst, rv } from './fx.js';
import { sfx } from './audio.js';
import { light } from './traffic.js';
import { dress } from './models.js';

const IRON = '#3a3d46',
  STEEL = '#8b9099',
  WOOD = '#8a5f42',
  WOOD2 = '#7a5239',
  RED = '#b8342e',
  DARK = '#23232b',
  BARK = '#57483c',
  BLACK = '#0b0b0e';
// 색마다 [거칠기, 종류(1 금속, 2 나무), 구석 그늘]
const MATS = {
  [IRON]: [0.46], [STEEL]: [0.32], [WOOD]: [0.62, 2], [WOOD2]: [0.66, 2], [RED]: [0.36], [DARK]: [0.52], [BLACK]: [0.8, 0, 0],
  '#d8c9a8': [0.34, 1], '#3f5a55': [0.4], '#2b3b3c': [0.36], '#e8622a': [0.55], '#f4efe6': [0.4], '#2a2a30': [0.85], '#2f5597': [0.32], '#28406b': [0.45], '#23406f': [0.32],
  '#e9e9ee': [0.35], '#c2352f': [0.35], '#33684f': [0.35], '#d9cfc4': [0.22], '#b5563f': [0.42], '#f5f1ea': [0.18], '#c8913a': [0.36], '#1c2c36': [0.06], '#b98d5e': [0.88], '#d9c39a': [0.35], '#8d6a45': [0.9],
  '#d9d2c6': [0.6], '#ffb03a': [0.2], '#d9a93a': [0.4], '#c9ccd2': [0.24, 1],
};
const
  // [z, y] 길을 따라 휘는 납작한 쇠막대. 폭 w 는 x 방향, 두께 t
  bar = (c, pts, w, t, x = 0) => {
    const P = [],
      q = (...k) => [0, 1, 2, 0, 2, 3].forEach((i) => P.push(...k[i])),
      L = pts.map(([z, y], i) => {
        const a = pts[Math.max(0, i - 1)],
          b = pts[Math.min(pts.length - 1, i + 1)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]),
          nz = ((b[1] - a[1]) / l) * (t / 2),
          ny = (-(b[0] - a[0]) / l) * (t / 2),
          v = (s, g) => [x + (s * w) / 2, y + ny * g, z + nz * g];
        return [v(-1, 1), v(1, 1), v(1, -1), v(-1, -1)];
      });
    for (let i = 1; i < L.length; i++) for (let k = 0; k < 4; k++) q(L[i - 1][k], L[i - 1][(k + 1) % 4], L[i][(k + 1) % 4], L[i][k]);
    q(...[...L[0]].reverse());
    q(...L.at(-1));
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
    return paint(g, c);
  },
  // 안팎을 뒤집는다
  flip = (g) => {
    const p = g.attributes.position.array,
      n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) (([p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]]), ([n[i + 3 + k], n[i + 6 + k]] = [n[i + 6 + k], n[i + 3 + k]]));
    for (let i = 0; i < n.length; i++) n[i] = -n[i];
    return g;
  },
  // 볼트 머리: 납작한 육각뿔. 위(+y)를 본다
  bolt = (x, y, z, r = 0.012, c = STEEL) => paint(new THREE.ConeGeometry(r, r * 0.55, 6, 1, true).translate(x, y, z), c),
  // 표지판 글씨. 가운데 정렬, 높이 h, +z 를 본다
  word = (text, h, c, x, y, z) => {
    const { w, polys } = line(text),
      P = [],
      area = (q) => q.reduce((a, [x0, y0], i) => a + x0 * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * y0, 0);
    for (const q of polys) {
      const v = q.map(([a, b]) => new THREE.Vector2((a - w / 2) * (h / 100), (50 - b) * (h / 100)));
      if (area(q) < 0 && P.length) P.at(-1).holes.push(new THREE.Path(v)); // 거꾸로 도는 것은 앞 도형의 구멍
      else P.push(new THREE.Shape(v));
    }
    return paint(new THREE.ShapeGeometry(P, 1).translate(x, y, z), c);
  };
const leaves = (() => {
  // 뿌리목이 벌어지고 살짝 휜 줄기와 수관 속까지 뻗은 가지
  const limb = (pts, n, flare = 0) => {
      const L = pts.map(([x, y, z, r], i) =>
          Array.from({ length: n + 1 }, (_, k) => {
            const a = (k / n) * PI * 2,
              q = r * (1 + 0.06 * sin(a * 3 + i) + (flare && y < 0.5 ? 0.42 * Math.max(0, sin(a * 4 + 1)) * (1 - y / 0.5) ** 2 : 0));
            return [x + sin(a) * q, y, z + Math.cos(a) * q];
          }),
        ),
        P = [];
      for (let i = 1; i < L.length; i++) for (let k = 0; k < n; k++) for (const p of [L[i - 1][k], L[i - 1][k + 1], L[i][k + 1], L[i - 1][k], L[i][k + 1], L[i][k]]) P.push(...p);
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.computeVertexNormals();
      return paint(toCreasedNormals(g, 1.2), BARK);
    },
    T = [limb([[0, -0.02, 0, 0.4], [0, 0.06, 0, 0.3], [0, 0.18, 0, 0.232], [0.005, 0.42, 0.005, 0.19], [0.02, 0.95, 0.02, 0.166], [0.05, 1.6, -0.01, 0.145], [0.03, 2.35, -0.03, 0.122], [0, 3.1, 0, 0.074], [0.02, 3.9, 0.02, 0.02]], 8, 1)];
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4,
      y = 2.05 + i * 0.16,
      r = 0.95 - i * 0.07;
    T.push(limb([[0.02, y, -0.02, 0.055], [sin(a) * r * 0.45, y + 0.36, Math.cos(a) * r * 0.45, 0.036], [sin(a + 0.2) * r, y + 1.0, Math.cos(a + 0.2) * r, 0.012]], 4));
  }
  return T;
})();

const TYPES = {
  tree: {
    n: 6, // 길가 넷, 공원 블록은 여덟 더
    half: [0.16, 1.5, 0.16],
    mass: 400,
    geo: () => {
        const t = join(leaves);
        // 줄기는 잎 그림의 불투명한 구석 칸을 쓴다
        t.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(t.attributes.position.count * 2).fill(0.015).map((x, i) => (i % 2 ? 0.985 : x)), 2));
        const c = crown(144, 0.9, [1.62, 1.35, 1.62], 3.6, 12),
          g = mergeGeometries([t, c]);
        TYPES.tree.leaf = [t.attributes.position.count, g.attributes.position.count, c.attributes.color.array.slice()];
        return g;
      },
  },
  lamp: {
    n: 8,
    half: [0.09, 2.9, 0.09],
    mass: 120,
    snap: 21,
    geo: () =>
      join(
        // 팔각 받침, 홈 파인 밑동, 마디가 있는 기둥
        cbox(IRON, 0.4, 0.07, 0.4, 0.02, 0, 0.035, 0),
        [-1, 1].flatMap((x) => [-1, 1].map((z) => bolt(x * 0.155, 0.078, z * 0.155, 0.022))),
        turn(IRON, [[0.07, 0.17], [0.13, 0.17], [0.17, 0.135], [0.62, 0.115], [0.66, 0.14], [0.72, 0.14], [0.78, 0.085], [0.95, 0.07]], 1, 1, 10),
        box(DARK, 0.09, 0.2, 0.012, 0, 0.36, 0.122),
        turn(IRON, [[0.92, 0.07], [3.0, 0.06], [3.03, 0.085], [3.09, 0.085], [3.12, 0.057], [4.95, 0.05], [4.98, 0.085], [5.06, 0.08], [5.1, 0.042], [5.62, 0.036], [5.7, 0]], 1, 1, 7),
        // 휘어진 팔과 소용돌이 받침
        tube(IRON, [[0, 5.1, 0], [0.12, 5.5, 0], [0.5, 5.72, 0], [0.86, 5.68, 0], [1, 5.5, 0]], 0.026, 9, 5),
        tube(IRON, [[0.03, 4.98, 0], [0.3, 5.12, 0], [0.44, 5.36, 0], [0.32, 5.48, 0], [0.22, 5.38, 0]], 0.015, 7, 3),
        // 종 모양 갓: 바깥은 쇠, 안은 흰 반사면
        turn(IRON, [[5.2, 0.27], [5.225, 0.275], [5.3, 0.235], [5.4, 0.1], [5.5, 0.065], [5.54, 0.03]], 1, 1, 13).translate(1, 0, 0),
        turn('#f4efe6', [[5.36, 0.05], [5.3, 0.2], [5.205, 0.262]], 1, 1, 13).translate(1, 0, 0),
        orb('#fff2c8', 0.15, 1, 5.2, 0, 1, 0.7, 1, 8, 4),
      ),
  },
  signal: {
    n: 4,
    half: [0.08, 2.1, 0.08],
    mass: 110,
    snap: 20,
    geo: () =>
      join(
        cbox(IRON, 0.36, 0.05, 0.36, 0.014, 0, 0.025, 0),
        [-1, 1].flatMap((x) => [-1, 1].map((z) => bolt(x * 0.14, 0.057, z * 0.14, 0.02))),
        turn(IRON, [[0.05, 0.12], [0.16, 0.115], [0.24, 0.07], [3.15, 0.06], [3.17, 0.09], [3.23, 0.09]], 1, 1, 9),
        turn(IRON, [[4.08, 0.1], [4.13, 0.09], [4.17, 0.04], [4.22, 0]], 1, 1, 6),
        cbox(DARK, 0.27, 0.86, 0.27, 0.03, 0, 3.65, 0),
        [0, 1, 2, 3].flatMap((k) =>
          [
            // 면마다: 노란 테 배경판, 등마다 테와 꺼진 유리, 위로 덮는 챙
            box('#d9a93a', 0.33, 0.89, 0.012, 0, 3.65, 0.14),
            box(DARK, 0.305, 0.865, 0.016, 0, 3.65, 0.145),
            [0, 1, 2].flatMap((i) => [
              paint(new THREE.CylinderGeometry(0.108, 0.1, 0.15, 5, 1, true, PI * 0.3, PI * 1.4).rotateX(PI / 2).translate(0, 3.92 - i * 0.27, 0.23), DARK),
              flip(paint(new THREE.CylinderGeometry(0.104, 0.097, 0.15, 5, 1, true, PI * 0.3, PI * 1.4).rotateX(PI / 2).translate(0, 3.92 - i * 0.27, 0.229), BLACK)),
              paint(new THREE.CircleGeometry(0.095, 8).translate(0, 3.92 - i * 0.27, 0.159), ['#3a1010', '#3a2a10', '#0f2e1c'][i]),
            ]),
          ]
            .flat()
            .map((g) => g.rotateY((k * PI) / 2)),
        ),
        // 보행자 단추와 보행자 등
        cbox('#d9a93a', 0.13, 0.24, 0.09, 0.014, 0.095, 1.12, 0),
        cyl(STEEL, 0.03, 0.026, 0.02, 0, 0, 0, 7).rotateZ(-PI / 2).translate(0.168, 1.08, 0),
        box('#f4efe6', 0.003, 0.08, 0.06, 0.161, 1.18, 0),
        [0, 1].flatMap((k) =>
          [
            cbox(DARK, 0.26, 0.28, 0.13, 0.014, 0, 2.55, 0.1),
            box(BLACK, 0.21, 0.23, 0.004, 0, 2.55, 0.166),
            // 서 있는 사람 그림
            ...[[0, 2.63, 0.036, 0.036], [0, 2.565, 0.052, 0.075], [-0.016, 2.49, 0.017, 0.075], [0.016, 2.49, 0.017, 0.075]].map(([x, y, w, h]) => paint(new THREE.PlaneGeometry(w, h).translate(x, y, 0.169), '#e8622a')),
            box(DARK, 0.27, 0.012, 0.09, 0, 2.695, 0.2),
          ].map((g) => g.rotateY((k * PI) / 2)),
        ),
      ),
  },
  hydrant: {
    n: 1,
    half: [0.17, 0.4, 0.17],
    mass: 70,
    snap: 13,
    jet: true,
    geo: () =>
      join(
        turn(RED, [[0, 0.17], [0.045, 0.17], [0.055, 0.12], [0.1, 0.108], [0.44, 0.104], [0.47, 0.115], [0.48, 0.15], [0.515, 0.15], [0.525, 0.125], [0.6, 0.118], [0.66, 0.095], [0.71, 0.05], [0.73, 0.03]], 1, 1, 14),
        [0, 1, 2, 3, 4, 5].map((i) => [bolt(0, 0.05, 0.145, 0.016), bolt(0, 0.52, 0.136, 0.015)].map((g) => g.rotateY((i / 6) * PI * 2 + 0.3))),
        Array.from({ length: 6 }, (_, i) => box(RED, 0.014, 0.1, 0.02, 0, 0.6, 0.112).rotateY((i / 6) * PI * 2)),
        cyl('#d8c9a8', 0.036, 0.03, 0.055, 0, 0.75, 0, 5),
        [[0.4, 0.075, 0], [0.4, 0.058, 1], [0.4, 0.058, -1]].map(([y, r, k]) =>
          // 옆 꼭지: 목, 뚜껑 테, 오각 너트
          join(cyl(RED, r * 0.86, r * 0.86, 0.06, 0, 0.12, 0, 10), turn('#d8c9a8', [[0.135, r], [0.175, r], [0.19, r * 0.8], [0.192, 0]], 1, 1, 12), cyl('#d8c9a8', 0.02, 0.018, 0.03, 0, 0.205, 0, 5))
            .rotateX(PI / 2)
            .rotateY((k * PI) / 2)
            .translate(0, y, 0),
        ),
        tube('#c9ccd2', [[0.12, 0.38, 0.06], [0.13, 0.27, 0.09], [0.06, 0.25, 0.14], [0.02, 0.33, 0.13]], 0.005, 8, 3),
      ),
  },
  bin: {
    n: 2,
    half: [0.24, 0.45, 0.24],
    mass: 9,
    paper: true,
    geo: () =>
      join(
        // 세로 살, 안통, 위아래 띠, 가운데가 뚫린 뚜껑
        Array.from({ length: 20 }, (_, i) => bar('#3f5a55', [[0.2, 0.03], [0.222, 0.35], [0.24, 0.72]], 0.042, 0.01).rotateY((i / 20) * PI * 2)),
        cyl(DARK, 0.185, 0.215, 0.7, 0, 0.38, 0, 12),
        turn('#2b3b3c', [[0, 0.2], [0.0, 0.215], [0.05, 0.222], [0.06, 0.2]], 1, 1, 16),
        turn('#2b3b3c', [[0.69, 0.235], [0.7, 0.262], [0.755, 0.268], [0.78, 0.25], [0.86, 0.185], [0.885, 0.13], [0.875, 0.115], [0.8, 0.11]], 1, 1, 18),
        cyl(BLACK, 0.12, 0.12, 0.004, 0, 0.8, 0, 10),
        paint(new THREE.CylinderGeometry(0.2335, 0.2325, 0.1, 6, 1, true, -0.42, 0.84).translate(0, 0.52, 0).scale(1.05, 1, 1.05), '#f4efe6'),
        [0, 1, 2].map((i) => box('#33684f', 0.02, 0.06, 0.004, 0, 0.022, 0).rotateZ((i * PI * 2) / 3 + 0.5).translate(0, 0.52, 0.248)),
      ),
  },
  bench: {
    n: 3,
    half: [0.75, 0.42, 0.26],
    mass: 42,
    geo: () =>
      join(
        // 앉는 판은 가운데가 살짝 꺼지고 등판은 뒤로 눕는다
        [[-0.155, 0.435, 0.14], [-0.055, 0.428, 0.03], [0.045, 0.432, -0.05], [0.143, 0.436, -0.02], [0.232, 0.424, 0.28]].map(([z, y, a], i) => cbox(i % 2 ? WOOD : WOOD2, 1.5, 0.032, 0.088, 0.008, 0, 0, 0).rotateX(a).translate(0, y + 0.02, z)),
        [[-0.212, 0.56], [-0.238, 0.67], [-0.264, 0.78]].map(([z, y], i) => cbox(i % 2 ? WOOD : WOOD2, 1.5, 0.088, 0.03, 0.008, 0, 0, 0).rotateX(-0.24).translate(0, y, z)),
        [-0.62, 0, 0.62].flatMap((x) => [
          bar(IRON, [[0.27, 0], [0.235, 0.05], [0.19, 0.22], [0.215, 0.36], [0.2, 0.41], [0.05, 0.415], [-0.14, 0.42], [-0.185, 0.46], [-0.225, 0.58], [-0.29, 0.84]], 0.045, 0.026, x),
          bar(IRON, [[-0.27, 0], [-0.24, 0.05], [-0.16, 0.24], [-0.15, 0.42]], 0.045, 0.026, x),
          [0.27, -0.27].map((z) => cbox(IRON, 0.07, 0.018, 0.08, 0.006, x, 0.009, z)),
          [-0.155, -0.055, 0.045, 0.143].map((z) => bolt(x, 0.468, z, 0.011)),
          [[-0.196, 0.565], [-0.222, 0.675], [-0.248, 0.785]].map(([z, y]) => bolt(0, 0, 0, 0.011).rotateX(PI / 2 - 0.24).translate(x, y, z)),
        ]),
        [-0.62, 0.62].map((x) => bar(IRON, [[-0.225, 0.62], [-0.1, 0.64], [0.12, 0.64], [0.2, 0.625], [0.225, 0.58], [0.205, 0.41]], 0.05, 0.02, x)),
      ),
  },
  cone: {
    n: 3,
    half: [0.16, 0.3, 0.16],
    mass: 2.5,
    geo: () =>
      join(
        cbox('#2a2a30', 0.36, 0.035, 0.36, 0.012, 0, 0.0175, 0),
        turn('#e8622a', [[0.035, 0.155], [0.05, 0.14], [0.06, 0.128], [0.2, 0.1]]),
        turn('#f4efe6', [[0.2, 0.102], [0.32, 0.078]]),
        turn('#e8622a', [[0.32, 0.076], [0.42, 0.056]]),
        turn('#f4efe6', [[0.42, 0.058], [0.5, 0.042]]),
        turn('#e8622a', [[0.5, 0.04], [0.585, 0.025], [0.6, 0.027], [0.608, 0.02], [0.59, 0.012]]),
      ),
  },
  mailbox: {
    n: 1,
    half: [0.24, 0.6, 0.22],
    mass: 45,
    snap: 12,
    geo: () => {
      // 옆모습 하나를 밀어내 둥근 지붕까지 이음새 없이
      const s = new THREE.Shape([...[[-0.21, 0.24], [0.21, 0.24]].map((p) => new THREE.Vector2(...p)), ...Array.from({ length: 11 }, (_, i) => new THREE.Vector2(Math.cos((i / 10) * PI) * 0.21, 0.89 + sin((i / 10) * PI) * 0.21))]);
      return join(
        paint(toCreasedNormals(new THREE.ExtrudeGeometry(s, { depth: 0.44, bevelSize: 0.014, bevelThickness: 0.014, bevelOffset: -0.014, bevelSegments: 1 }).deleteAttribute('uv').translate(0, 0, -0.22).rotateY(-PI / 2), 0.5), '#2f5597'),
        [-1, 1].flatMap((x) => [-1, 1].map((z) => cbox('#28406b', 0.045, 0.25, 0.045, 0.008, x * 0.18, 0.125, z * 0.15))),
        cbox('#28406b', 0.47, 0.03, 0.43, 0.01, 0, 0.25, 0),
        // 투입구 덮개와 손잡이, 수거 시간표, 문과 자물쇠
        cbox('#23406f', 0.38, 0.12, 0.05, 0.016, 0, 0, 0).rotateX(-0.45).translate(0, 0.93, 0.2),
        box(BLACK, 0.33, 0.025, 0.02, 0, 0.86, 0.212),
        tube(STEEL, [[-0.1, 0.9, 0.23], [-0.09, 0.885, 0.262], [0.09, 0.885, 0.262], [0.1, 0.9, 0.23]], 0.007, 8, 4),
        box('#23406f', 0.36, 0.42, 0.008, 0, 0.53, 0.212),
        box('#f4efe6', 0.2, 0.13, 0.004, 0, 0.64, 0.218),
        word('우편', 0.07, '#23406f', 0, 0.655, 0.221),
        box('#2b3b3c', 0.15, 0.01, 0.002, 0, 0.6, 0.2205),
        cyl(STEEL, 0.018, 0.016, 0.012, 0, 0, 0, 8).rotateX(PI / 2).translate(0.13, 0.5, 0.22),
        [-1, 1].flatMap((x) => [0.32, 0.8].flatMap((y) => [-0.15, 0.15].map((z) => bolt(0, 0, 0, 0.01, '#2f5597').rotateZ((-x * PI) / 2).translate(x * 0.222, y, z)))),
      );
    },
  },
  sign: {
    n: 2,
    half: [0.05, 1.3, 0.05],
    mass: 14,
    snap: 9,
    geo: () =>
      join(
        cyl(STEEL, 0.028, 0.028, 2.56, 0, 1.28, 0, 8),
        orb(STEEL, 0.034, 0, 2.565, 0, 1, 0.6, 1, 8, 4),
        cbox(STEEL, 0.2, 0.025, 0.2, 0.006, 0, 0.0125, 0),
        [-1, 1].flatMap((x) => [-1, 1].map((z) => bolt(x * 0.075, 0.03, z * 0.075, 0.014))),
        [2.12, 2.44].map((y) => cbox(STEEL, 0.09, 0.03, 0.03, 0.006, 0, y, 0.026)),
        cyl(STEEL, 0.31, 0.31, 0.012, 0, 0, 0, 8).rotateY(PI / 8).rotateX(PI / 2).translate(0, 2.28, 0.046),
        paint(new THREE.CircleGeometry(0.305, 8, PI / 8).translate(0, 2.28, 0.053), '#f4efe6'),
        paint(new THREE.CircleGeometry(0.285, 8, PI / 8).translate(0, 2.28, 0.055), '#c2352f'),
        word('정지', 0.17, '#f4efe6', 0, 2.28, 0.057),
        cbox('#33684f', 0.74, 0.18, 0.016, 0.005, 0, 1.84, 0.034),
        [0.082, -0.082].map((y) => box('#f4efe6', 0.71, 0.006, 0.002, 0, 1.84 + y, 0.043)),
        word('하트로', 0.105, '#f4efe6', 0, 1.84, 0.0435),
      ),
  },
  table: {
    n: 1,
    half: [0.36, 0.37, 0.36],
    mass: 11,
    geo: () =>
      join(
        turn('#d9cfc4', [[0.722, 0.35], [0.742, 0.352], [0.742, 0]], 1, 1, 26),
        turn(STEEL, [[0.708, 0.345], [0.71, 0.36], [0.738, 0.362], [0.744, 0.352]], 1, 1, 26),
        turn(DARK, [[0.7, 0.02], [0.705, 0.15], [0.715, 0.345]], 1, 1, 10),
        turn(IRON, [[0.05, 0.055], [0.09, 0.045], [0.13, 0.026], [0.36, 0.022], [0.38, 0.034], [0.4, 0.022], [0.68, 0.024], [0.7, 0.07]], 1, 1, 9),
        [0, 1, 2, 3].map((i) => bar(IRON, [[0.03, 0.085], [0.14, 0.07], [0.27, 0.025], [0.315, 0.012]], 0.045, 0.02).rotateY((i * PI) / 2 + 0.4)),
        // 찻잔과 받침, 차림표
        turn('#f5f1ea', [[0.744, 0.04], [0.747, 0.075], [0.754, 0.08], [0.75, 0.045]], 1, 1, 14).translate(0.13, 0, 0.06),
        turn('#f5f1ea', [[0.75, 0.024], [0.77, 0.036], [0.815, 0.042], [0.815, 0.037], [0.79, 0.034]], 1, 1, 12).translate(0.13, 0, 0.06),
        cyl('#3a2417', 0.036, 0.036, 0.002, 0.13, 0.802, 0.06, 10),
        paint(new THREE.TorusGeometry(0.017, 0.005, 4, 7, PI).rotateZ(-PI / 2).translate(0.17, 0.785, 0.06), '#f5f1ea'),
        [-1, 1].map((s) => box('#33684f', 0.1, 0.15, 0.003, 0, 0, 0).rotateX(s * 0.2).translate(-0.12, 0.815, s * 0.016 - 0.05)),
        [0.045, 0.02, 0, -0.02].map((y, i) => box('#f4efe6', i ? 0.06 : 0.04, 0.007, 0.002, 0, y, 0.0025).rotateX(-0.2).translate(-0.12, 0.815, -0.034)),
      ),
  },
  chair: {
    n: 2,
    half: [0.22, 0.42, 0.22],
    mass: 4,
    geo: () =>
      join(
        // 뒷다리에서 등받이까지 한 줄로 휘는 관, 앞다리, 가로대
        tube(IRON, [[-0.2, 0, -0.23], [-0.185, 0.42, -0.17], [-0.185, 0.72, -0.21], [-0.12, 0.84, -0.235], [0, 0.855, -0.24], [0.12, 0.84, -0.235], [0.185, 0.72, -0.21], [0.185, 0.42, -0.17], [0.2, 0, -0.23]], 0.0125, 22, 5),
        [-1, 1].map((s) => tube(IRON, [[s * 0.2, 0, 0.21], [s * 0.18, 0.28, 0.185], [s * 0.175, 0.43, 0.16], [s * 0.18, 0.435, -0.16]], 0.0115, 8, 5)),
        tube(IRON, [[-0.175, 0.2, -0.2], [0, 0.23, 0], [0.18, 0.24, 0.19]], 0.007, 4, 4),
        tube(IRON, [[0.175, 0.2, -0.2], [0, 0.23, 0], [-0.18, 0.24, 0.19]], 0.007, 4, 4),
        [-0.15, -0.075, 0, 0.075, 0.15].map((z, i) => cbox('#b5563f', 0.41 - (i === 4 ? 0.03 : 0), 0.018, 0.062, 0.006, 0, 0.452 - (2 - Math.abs(i - 2)) * 0.004, z + 0.01)),
        [0.6, 0.7, 0.79].map((y, i) => bar('#b5563f', [[-0.18, -0.012], [-0.09, 0.006], [0, 0.012], [0.09, 0.006], [0.18, -0.012]].map(([a, d]) => [a, d]), 0.062, 0.014).rotateZ(PI / 2).rotateY(PI / 2).rotateX(-PI / 2 - 0).rotateX(PI / 2).translate(0, y, -0.2 - i * 0.012)),
      ),
  },
  news: {
    n: 1,
    half: [0.24, 0.55, 0.2],
    mass: 24,
    snap: 7,
    paper: true,
    geo: () =>
      join(
        cbox(IRON, 0.4, 0.04, 0.34, 0.012, 0, 0.02, 0),
        [-1, 1].flatMap((x) => [-1, 1].map((z) => bolt(x * 0.16, 0.046, z * 0.13, 0.016))),
        cyl(IRON, 0.05, 0.034, 0.08, 0, 0.08, 0, 10),
        cyl(IRON, 0.034, 0.034, 0.3, 0, 0.26, 0, 10),
        cbox('#c8913a', 0.48, 0.66, 0.38, 0.02, 0, 0.74, -0.01),
        cbox('#c8913a', 0.5, 0.05, 0.42, 0.014, 0, 1.08, 0),
        // 문틀, 유리 안의 신문, 손잡이, 동전통
        box(IRON, 0.4, 0.37, 0.006, 0, 0.83, 0.181),
        box('#1c2c36', 0.35, 0.32, 0.004, 0, 0.83, 0.185),
        box('#f4efe6', 0.27, 0.27, 0.002, 0, 0.815, 0.1875),
        word('속보', 0.075, DARK, 0, 0.9, 0.189),
        box(STEEL, 0.115, 0.1, 0.001, -0.06, 0.79, 0.189),
        [0, 1, 2, 3, 4].map((i) => box(IRON, 0.1, 0.006, 0.001, 0.067, 0.83 - i * 0.02, 0.189)),
        [0, 1].map((i) => box(IRON, 0.24, 0.006, 0.001, 0, 0.72 - i * 0.02, 0.189)),
        tube(STEEL, [[-0.09, 0.6, 0.18], [-0.08, 0.6, 0.215], [0.08, 0.6, 0.215], [0.09, 0.6, 0.18]], 0.009, 8, 5),
        cbox(STEEL, 0.05, 0.09, 0.012, 0.004, 0.195, 0.6, 0.182),
        box(BLACK, 0.006, 0.035, 0.002, 0.195, 0.615, 0.189),
        word('하트일보', 0.085, '#f4efe6', 0, 0.49, 0.1805),
      ),
  },
  planter: {
    n: 2,
    half: [0.42, 0.36, 0.42],
    mass: 95,
    leafy: true, // 잎 그림을 쓰는 재질로 그린다
    core: () => TYPES.planter.geo(true), // 블렌더 화분에는 잎만 얹는다
    geo: (core) => {
      const solid = finish(
        join(
          cbox('#a89a92', 0.72, 0.05, 0.72, 0.01, 0, 0.025, 0),
          cbox('#a89a92', 0.8, 0.38, 0.8, 0.02, 0, 0.24, 0),
          cbox('#bcaea4', 0.9, 0.075, 0.9, 0.022, 0, 0.45, 0),
          [0, 1, 2, 3].map((i) => [cbox('#b0a299', 0.62, 0.24, 0.02, 0.01, 0, 0.235, 0.402)].map((g) => g.rotateY((i * PI) / 2))),
          box('#4a352b', 0.76, 0.02, 0.76, 0, 0.481, 0),
          Array.from({ length: 12 }, (_, i) => orb(i % 3 ? '#4a352b' : '#5a4234', 0.045, sin(i * 2.4) * 0.09 * Math.sqrt(i), 0.487, Math.cos(i * 2.4) * 0.09 * Math.sqrt(i), 1.3, 0.35, 1, 5, 3)),
        ),
        {},
        { size: 3 },
      );
      solid.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: solid.attributes.position.count * 2 }, (_, i) => (i % 2 ? 0.985 : 0.015)), 2));
      const tint = (g, cs) => {
        const c = g.attributes.color,
          k = new THREE.Color();
        for (let i = 0; i < c.count; i++) (k.set(cs[((i / 6) | 0) % cs.length]), c.setXYZ(i, c.getX(i) * k.r, c.getY(i) * k.g, c.getZ(i) * k.b));
        return g;
      };
      return mergeGeometries([...(core ? [] : [solid]), tint(crown(64, 0.27, [0.36, 0.17, 0.36], 0.6, 7), ['#4f7d45', '#6a9a55', '#3f6b3c']), tint(crown(30, 0.13, [0.34, 0.19, 0.34], 0.68), ['#d8697e', '#e9b64e', '#f2ece2', '#c85a8a'])]);
    },
  },
  crate: {
    n: 3,
    half: [0.22, 0.18, 0.28],
    mass: 4,
    geo: () =>
      join(
        cbox('#b98d5e', 0.44, 0.355, 0.56, 0.008, 0, 0.178, 0),
        box(BLACK, 0.002, 0.002, 0.55, 0, 0.356, 0),
        // 테이프는 모서리를 넘어 내려온다
        box('#d9c39a', 0.07, 0.002, 0.562, 0, 0.3565, 0),
        [-1, 1].flatMap((z) => [
          box('#d9c39a', 0.07, 0.09, 0.002, 0, 0.31, z * 0.2808),
          box(BLACK, 0.11, 0.03, 0.002, 0, 0.235, z * 0.2805),
          [-0.14, -0.1].flatMap((x) => [box('#5a4028', 0.007, 0.05, 0.001, x, 0.085, z * 0.2808), box('#5a4028', 0.022, 0.012, 0.001, x, 0.11, z * 0.2808)]),
        ]),
        [-1, 1].map((x) => box('#a57c50', 0.002, 0.004, 0.55, x * 0.2203, 0.335, 0)),
        box('#f0ece2', 0.002, 0.12, 0.18, 0.2205, 0.2, 0.1),
        [0, 1, 2, 3, 4, 5, 6].map((i) => box(DARK, 0.001, 0.03, [0.008, 0.004, 0.012, 0.004, 0.008, 0.012, 0.004][i], 0.222, 0.17, 0.05 + i * 0.016)),
        [0, 1].map((i) => box(DARK, 0.001, 0.007, 0.1, 0.222, 0.235 - i * 0.018, 0.09)),
      ),
  },
  barrier: {
    n: 1,
    half: [0.75, 0.5, 0.22],
    mass: 16,
    geo: () =>
      join(
        [-0.62, 0.62].flatMap((x) => [
          cbox('#d9d2c6', 0.055, 1.0, 0.035, 0.007, 0, 0, 0).rotateX(-0.2).translate(x, 0.49, 0.11),
          cbox('#d9d2c6', 0.055, 1.0, 0.035, 0.007, 0, 0, 0).rotateX(0.2).translate(x, 0.49, -0.11),
          cbox('#d9d2c6', 0.03, 0.03, 0.26, 0.006, x, 0.3, 0),
          cyl(STEEL, 0.014, 0.014, 0.12, 0, 0, 0, 6).rotateX(PI / 2).translate(x, 0.93, 0),
          // 깜빡이등: 받침, 테, 볼록 유리
          cbox(DARK, 0.1, 0.07, 0.07, 0.012, x, 1.0, 0),
          cyl(DARK, 0.066, 0.066, 0.05, 0, 0, 0, 12).rotateX(PI / 2).translate(x, 1.07, 0),
          [-1, 1].map((s) => orb('#ffb03a', 0.056, x, 1.07, s * 0.022, 1, 1, 0.5, 10, 6)),
        ]),
        [0.56, 0.82].flatMap((y) => [
          cbox('#f4efe6', 1.5, 0.19, 0.03, 0.008, 0, y, 0),
          // 빗금 반사띠
          Array.from({ length: 5 }, (_, i) => {
            const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.13, -0.088, 0, 0.01, -0.088, 0, 0.13, 0.088, 0, -0.13, -0.088, 0, 0.13, 0.088, 0, -0.01, 0.088, 0], 3));
            g.computeVertexNormals();
            const a = paint(g, '#e8622a');
            return [a.clone().translate(-0.58 + i * 0.29, y, 0.0165), a.rotateY(PI).translate(-0.58 + i * 0.29, y, -0.0165)];
          }),
        ]),
      ),
  },
  // 아래 넷은 블렌더 모델이 제 모습이고, 여기 도형은 모델을 못 읽었을 때 쓴다
  drum: {
    n: 3,
    half: [0.29, 0.44, 0.29],
    mass: 19,
    geo: () => join(turn('#3f5a55', [[0, 0.29], [0.29, 0.287], [0.305, 0.298], [0.32, 0.287], [0.56, 0.287], [0.575, 0.298], [0.59, 0.287], [0.88, 0.292], [0.86, 0.28], [0.86, 0]], 1, 1, 16)),
  },
  booth: {
    n: 2,
    half: [0.47, 1.3, 0.47],
    mass: 190,
    snap: 18,
    geo: () =>
      join(
        cbox(IRON, 0.96, 0.09, 0.96, 0.016, 0, 0.045, 0),
        [-1, 1].flatMap((x) => [-1, 1].map((z) => cbox('#28406b', 0.075, 2.08, 0.075, 0.012, x * 0.42, 1.13, z * 0.42))),
        cbox('#28406b', 0.98, 0.27, 0.98, 0.014, 0, 2.29, 0),
        [0, 1, 2, 3].map((i) => box('#f4efe6', 0.79, 0.15, 0.01, 0, 2.29, 0.49).rotateY((i * PI) / 2)),
        box(DARK, 0.8, 2.03, 0.035, 0, 1.11, -0.425),
        [-1, 1].map((x) => box('#28406b', 0.035, 0.62, 0.78, x * 0.425, 0.42, 0)),
        cbox(STEEL, 0.26, 0.44, 0.13, 0.014, 0, 1.36, -0.345),
      ),
  },
  busstop: {
    n: 1,
    half: [1.35, 1.2, 0.07], // 뒷벽만 막는다. 지붕 아래로는 지나다닌다
    mass: 240,
    snap: 21,
    geo: () =>
      join(
        [-1.28, 1.28].map((x) => cyl(IRON, 0.05, 0.04, 2.4, x, 1.2, 0, 8)),
        cbox('#33684f', 3, 0.07, 1.22, 0.02, 0, 2.43, 0.48),
        cbox('#33684f', 2.96, 0.24, 0.06, 0.014, 0, 2.55, 1.05),
        box('#33684f', 2.5, 0.62, 0.03, 0, 0.55, 0),
        box(DARK, 0.88, 1.14, 0.06, 0.72, 1.5, 0),
        [0, 1, 2].map((i) => cbox(WOOD, 1.45, 0.035, 0.1, 0.01, -0.42, 0.46, 0.2 + i * 0.115)),
        [-1, 0.16].map((x) => box(IRON, 0.04, 0.44, 0.04, x, 0.22, 0.32)),
      ),
  },
  subway: {
    n: 0.5,
    half: [1.53, 1.3, 0.75],
    mass: 5000,
    still: true, // 땅에 박힌 건물이라 뽑히지도 흔들리지도 않는다
    geo: () =>
      join(
        cbox('#a89a92', 3, 0.98, 1.42, 0.02, 0, 0.49, 0),
        box('#d8c9a8', 2.86, 1.06, 1.24, 0, 1.55, 0),
        cbox('#33684f', 3.12, 0.13, 1.54, 0.02, 0, 2.12, 0),
        cyl('#3f5a55', 0.74, 0.74, 2.98, 0, 0, 0, 16).rotateZ(PI / 2).scale(1, 0.68, 1).translate(0, 2.18, 0),
      ),
  },
};
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12 }),
  leafMat = leafMaterial();
surf(mat, 'paint');
const BR = 2,
  BLOCKS = (2 * BR + 1) ** 2;
let pool,
  props = new Set(),
  jets = [],
  lights,
  lightKey = '';
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _v = V(),
  _p = V(),
  _o = V(1, 1, 1),
  _t = V();
export const jetList = () => jets; // 솟는 물기둥. 밟으면 떠오른다(toys.js)

export function initProps() {
  for (const k in TYPES) {
    const t = TYPES[k],
      leafy = k === 'tree' || t.leafy,
      g = t.geo(),
      m = new THREE.InstancedMesh((leafy ? g : finish(g, MATS)).translate(0, -t.half[1], 0), leafy ? leafMat : mat, Math.ceil(t.n * BLOCKS));
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    t.slots = new Slots(m);
    t.key = k;
  }
  dress(Object.values(TYPES).map((t) => [t.slots.mesh, t.key, -t.half[1], t.core?.().translate(0, -t.half[1], 0)]));
  lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }), 4 * 2 * 2 * BLOCKS);
  lights.frustumCulled = false;
  lights.count = 0;
  bulbs.init();
  scene.add(lights);
  pool = new BlockPool(BR, enter, (b) => {
    b.items.forEach(drop);
    lightKey = '';
  });
  listeners.push(onShock);
}
// 계절에 따라 잎 색을 바꾼다
export function propLeaves(pal) {
  const g = TYPES.tree.slots.mesh.geometry,
    c = g.attributes.color,
    k = new THREE.Color(),
    w = pal.map((q) => new THREE.Color(q));
  const [a, b, sh] = TYPES.tree.leaf;
  for (let i = a, n = 0; i < b; i += 6, n++) {
    k.copy(w[(n * 7) % 5]);
    for (let j = i; j < i + 6; j++) {
      const q = sh[(j - a) * 3];
      c.setXYZ(j, k.r * q, k.g * q, k.b * q);
    }
  }
  c.needsUpdate = true;
}
// 가로등: 전구와 빛기둥은 모두 그리고 실제 조명은 가까운 네 개만 켠다 (조명 수가 변하면 셰이더를 다시 만들어야 하므로 고정).
// 바닥과 벽에 떨어지는 빛은 표면 셰이더(surface.js 의 lampE)가 먼 곳까지 그린다. 빛깔은 구역 성격을 따른다(city.js 의 LAMPC)
const shaftMat = new THREE.ShaderMaterial({
  uniforms: { k: { value: 0 } },
  vertexShader: `varying vec3 n,e,c;varying float y;void main(){vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalMatrix*normal;e=p.xyz;y=-position.y/5.1;c=instanceColor;gl_Position=projectionMatrix*p;}`,
  fragmentShader: `varying vec3 n,e,c;varying float y;uniform float k;void main(){float f=abs(dot(normalize(n),normalize(e)));f*=f;
gl_FragColor=vec4(c*f*f*k*pow(max(0.,1.-y),1.6)*smoothstep(0.,.04,y)*smoothstep(1.5,7.,-e.z),1.);}`,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
export const bulbs = { key: 1, t: 0 };
bulbs.init = () => {
  const n = 8 * BLOCKS;
  bulbs.m = [
    new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 8, 5).scale(1, 0.7, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), n),
    new THREE.InstancedMesh(new THREE.ConeGeometry(2.6, 5.1, 24, 1, true).translate(0, -2.55, 0), shaftMat, n),
  ];
  for (const m of bulbs.m) {
    m.setColorAt(0, _col.set('#fff'));
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
  }
  bulbs.L = Array.from({ length: 4 }, () => {
    const l = new THREE.PointLight(0xffc27a, 0, 17, 1.5);
    scene.add(l);
    return l;
  });
};
bulbs.night = (k, dt) => {
  const on = k > 0.25;
  for (const m of bulbs.m) m.visible = on;
  bulbs.m[0].material.color.setScalar(2.4 * k);
  shaftMat.uniforms.k.value = 0.16 * k * (1 + SURF.uWet.value); // 비 오는 밤에는 빛줄기가 더 뚜렷하다
  if (!on) {
    for (const l of bulbs.L) l.intensity = 0;
    return;
  }
  if ((bulbs.t -= dt) > 0) return;
  bulbs.t = 0.35;
  let n = 0;
  const near = [];
  for (const o of props) {
    if (o.t.key !== 'lamp' || !o.fixed) continue;
    const x = o.home.x + Math.cos(o.yaw),
      z = o.home.z - sin(o.yaw);
    _m.makeTranslation(x, 5.3, z);
    const c = LAMPC[kindAt(x, z)];
    for (const m of bulbs.m) m.setMatrixAt(n, _m);
    bulbs.m[0].setColorAt(n, _col.setRGB(c[0] * 0.65 + 0.35, c[1] * 0.65 + 0.35, c[2] * 0.65 + 0.35)); // 전구는 제 빛보다 희게 보인다
    bulbs.m[1].setColorAt(n, _col.setRGB(...c));
    if (Math.hypot(x - camera.position.x, z - camera.position.z) < 5) bulbs.m[1].setMatrixAt(n, _m.makeScale(0, 0, 0)); // 빛기둥 안에 들어가면 화면이 뿌예진다
    n++;
    near.push([(x - S.p.x) ** 2 + (z - S.p.z) ** 2, x, z, c]);
  }
  for (const m of bulbs.m) {
    m.count = n;
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
  near.sort((a, b) => a[0] - b[0]);
  // 바닥 빛은 셰이더가 그리므로 진짜 조명은 사람과 차를 비출 만큼만. 멀어지면 스르르 꺼져 가까운 네 개가 바뀌어도 튀지 않는다
  bulbs.L.forEach((l, i) => {
    if (!near[i]) return (l.intensity = 0);
    l.position.set(near[i][1], 4.9, near[i][2]);
    l.color.setRGB(...near[i][3]);
    l.intensity = 9 * k * clamp((26 - Math.sqrt(near[i][0])) / 12, 0, 1);
  });
};
function add(b, key, x, z, yaw, seedK) {
  const t = TYPES[key],
    slot = t.slots.take();
  if (slot < 0) return;
  const fixed = !!t.snap || t.still || key === 'tree',
    D = fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic();
  const body = world.createRigidBody(
    D.setTranslation(b.x + x, 0.12 + t.half[1], b.z + z)
      .setRotation(_q.setFromAxisAngle(UP, yaw))
      .setAngularDamping(0.6)
      .setLinearDamping(0.1)
      .setCcdEnabled(t.mass < 20)
      .setSleeping(!fixed),
  );
  const col = world.createCollider(
    RAPIER.ColliderDesc.cuboid(...t.half)
      .setMass(t.mass)
      .setFriction(0.7)
      .setRestitution(0.25)
      .setCollisionGroups(GROUP.dyn),
    body,
  );
  const o = {
    t,
    slot,
    body,
    col: col.handle,
    fixed,
    home: V(b.x + x, 0.12, b.z + z),
    yaw,
    wob: 0,
    wt: 0,
    dir: V(1, 0, 0),
    sc: key === 'tree' ? 0.85 + h01(b.i, b.j, seedK) * 0.4 : 1,
    quiet: 0,
  };
  o.onHero = (v, k) => bump(o, v, k);
  owners.set(o.col, o);
  props.add(o);
  b.items.push(o);
  write(o);
}
const drop = (o) => {
  owners.delete(o.col);
  world.removeRigidBody(o.body);
  o.t.slots.give(o.slot);
  props.delete(o);
};
// 비어 있던 자리에 새로 세우는 물건: [누적 확률, 종류]. LINE 의 배치는 그대로 둔다
const EXTRA = [
  [0.09, 'booth'],
  [0.16, 'busstop'],
  [0.19, 'subway'],
  [0.27, 'drum'],
];
const LINE = ['bin', 'bench', 'hydrant', 'mailbox', 'sign', 'news', 'planter', 'crate', 'cone', 'cafe', 'barrier'];
function enter(b) {
  // 보도 바깥쪽 한 줄에 놓는다. 사람은 안쪽으로 걷는다
  b.items = [];
  const sea = wet(b.i, b.j);
  const at = (side, t, d = 16.3) =>
      [
        [t, d],
        [d, t],
        [t, -d],
        [-d, t],
      ][side],
    face = [PI, -PI / 2, 0, PI / 2];
  [
    [15.95, 15.95],
    [-15.95, 15.95],
    [15.95, -15.95],
    [-15.95, -15.95],
  ].forEach(([x, z]) => sea || add(b, 'signal', x, z, 0));
  for (let s = 0; s < 4; s++) {
    // 강 위에서는 다리 보도의 가로등만 선다
    if (sea && land(...at(s, 0, 22).map((v, i) => v + (i ? b.z : b.x))) < 2) continue;
    for (const t of [-11.5, 11.5]) {
      const [x, z] = at(s, t, 16.45);
      add(b, 'lamp', x, z, [-PI / 2, 0, PI / 2, PI][s]);
    }
    if (sea) continue;
    if (s < 2)
      for (const t of [-7.5, 7.5]) {
        const [x, z] = at(s, t, 16.15);
        add(b, 'tree', x, z, h01(b.i, b.j, s * 9 + t) * 6, s * 7 + (t > 0) + 60);
      }
    for (const [k, t] of [
      [0, -4],
      [1, 0],
      [2, 4],
    ]) {
      const lot = !b.i && b.j === -1; // 서커스 터: 앞뒤 문은 비워 두고 양옆만 막는다
      if (lot ? !(s & 1) : h01(b.i, b.j, 80 + s * 5 + k) > 0.62) {
        const r = h01(b.i, b.j, 704 + s * 5 + k),
          kind = !lot && EXTRA.find(([p]) => r < p)?.[1];
        if (kind === 'drum')
          for (const e of [-0.36, 0.3]) add(b, kind, ...at(s, t + e, 16.3 + e * 0.3), h01(b.i, b.j, s * 37 + e * 10) * 6);
        else if (kind) add(b, kind, ...at(s, t, kind === 'busstop' ? 15.75 : kind === 'subway' ? 16.14 : 16.3), face[s] + (kind === 'busstop' ? PI : 0)); // 정류장은 차도를 본다
        continue;
      }
      const kind = lot ? ['cone', 'barrier', 'cone'][k] : LINE[hash(b.i, b.j, 120 + s * 5 + k) % LINE.length],
        [x, z] = at(s, t),
        yaw = face[s];
      if (kind === 'cafe') {
        add(b, 'table', x, z, 0);
        for (const e of [-0.75, 0.75]) {
          const [X, Z] = at(s, t + e);
          add(b, 'chair', X, Z, Math.atan2(x - X, z - Z));
        }
      } else if (kind === 'cone' || kind === 'crate')
        for (const e of [-0.7, 0, 0.7]) {
          const [X, Z] = at(s, t + e);
          add(b, kind, X, Z, h01(b.i, b.j, s * 31 + e * 10) * 6);
        }
      else add(b, kind, x, z, yaw);
    }
  }
  if (parks.has((b.i + N) * SIDE + b.j + N)) {
    GROVE.forEach(([x, z], k) => add(b, 'tree', x, z, h01(b.i, b.j, k + 200) * 6, k + 210));
    for (const s of [0, 1, 2, 3]) {
      const a = PI / 4 + (s * PI) / 2;
      add(b, 'bench', sin(a) * 8.3, Math.cos(a) * 8.3, a + PI);
    }
  }
  lightKey = '';
}
function write(o) {
  if (o.fixed) {
    const a = o.wob * sin(o.wt * (o.t.key === 'tree' ? 9 : 17));
    _q.setFromAxisAngle(_t.set(o.dir.z, 0, -o.dir.x), a).multiply(_q2.setFromAxisAngle(UP, o.yaw));
    _p.set(0, o.t.half[1] * o.sc, 0)
      .applyQuaternion(_q)
      .add(o.home);
    _m.compose(_p, _q, _o.setScalar(o.sc));
    _o.setScalar(1);
  } else bodyMatrix(o.body, _m);
  o.t.slots.set(o.slot, _m);
}
const _q2 = new THREE.Quaternion();
// 고정된 물건을 뽑는다
function loosen(o, v, k) {
  if (!o.fixed || !o.t.snap) return;
  o.fixed = false;
  o.wob = 0;
  o.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  o.body.setLinvel({ x: v.x * k, y: 1.5 + Math.abs(v.y) * 0.2, z: v.z * k }, true);
  o.body.setAngvel({ x: v.z * k * 0.5, y: rv() * 2, z: -v.x * k * 0.5 }, true);
  clang(o.home.clone().setY(0.4), v, 8);
  sfx('wreck', o.home);
  if (o.t.jet) jets.push({ p: o.home.clone(), t: 14 });
  if (o.t.key === 'signal') lightKey = '';
}
function bump(o, v, k) {
  if (o.quiet > 0) return;
  o.quiet = 0.18;
  const s = clamp(k / 20, 0, 1),
    c = o.body.translation();
  _p.set(c.x, c.y, c.z);
  if (o.fixed) {
    o.dir.set(v.x, 0, v.z).normalize();
    if (!o.dir.lengthSq()) o.dir.set(1, 0, 0);
    shake(o, 0.02 + s * 0.1);
  }
  if (k < 1) return;
  sfx(o.t.mass > 10 ? 'clank' : 'thud', _p, 0.3 + s);
  if (o.t.mass > 10 && k > 5) clang(_p, v, k * 0.5);
  if (o.t.paper && k > 1.5)
    for (let i = 0; i < 9; i++)
      emit(_p, _v.set(v.x * 0.2 + rv() * 2, 2 + Math.random() * 3, v.z * 0.2 + rv() * 2), {
        c: 0xf3eee2,
        size: 0.2,
        life: 2.2,
        g: 2,
        drag: 1.6,
        a: 1,
      });
}
function shake(o, a) {
  if (o.t.still) return;
  o.wob = Math.min(0.16, o.wob + a);
  o.wt = 0;
  if (o.t.key === 'tree' && a > 0.02)
    for (let i = 0; i < a * 260; i++)
      emit(_v.set(o.home.x + rv() * 1.4, 2.8 + Math.random() * 1.6, o.home.z + rv() * 1.4), _p.set(rv() * 1.4, 0.3 + Math.random(), rv() * 1.4), {
        c: [0x3d6b3a, 0x5c8a48, 0x86a552][i % 3],
        size: 0.15,
        life: 2.4,
        g: 1.6,
        drag: 1.7,
        a: 1,
      });
}
function onShock(p, n, pow, r) {
  if (n.y < 0.5 && p.y > 8) return;
  for (const o of props) {
    const c = o.fixed ? o.home : o.body.translation(),
      dx = c.x - p.x,
      dz = c.z - p.z,
      d = Math.hypot(dx, dz);
    if (d > r || Math.abs(c.y - p.y) > 4) continue;
    const f = (1 - d / r) * pow,
      ux = dx / (d || 1),
      uz = dz / (d || 1);
    if (o.fixed) {
      o.dir.set(ux, 0, uz);
      if (o.t.snap && f > 1.05) loosen(o, _v.set(ux * 14, 6, uz * 14), 0.8);
      else shake(o, f * 0.09);
      continue;
    }
    const k = o.t.mass ** 0.8 * f * 9;
    o.body.applyImpulseAtPoint({ x: ux * k, y: k * 0.9, z: uz * k }, { x: c.x - ux * 0.1, y: c.y - 0.1, z: c.z - uz * 0.1 }, true);
  }
}
export function updateProps(dt, heroes) {
  pool.update(S.p.x, S.p.z, 1);
  for (const o of props) {
    o.quiet -= dt;
    if (o.fixed) {
      for (const h of heroes) {
        // 빠르게 다가오면 부딪히기 직전에 뽑아 관성이 이어지게 한다
        const sp = h.v.length();
        if (!o.t.snap || (sp < o.t.snap && !h.slam)) continue;
        const dx = o.home.x - h.p.x,
          dz = o.home.z - h.p.z,
          d = Math.hypot(dx, dz);
        if (sp >= o.t.snap && d < 0.8 + sp * 0.035 && h.p.y - HH < o.t.half[1] * 2 && dx * h.v.x + dz * h.v.z > 0 && Math.abs(dx * h.v.z - dz * h.v.x) / sp < 0.75) {
          loosen(o, h.v, 0.75);
          if (h === S) {
            S.v.multiplyScalar(0.9);
            G.shake = Math.max(G.shake, 0.5);
          }
        }
        // 강타로 내리꽂힐 때는 닿기 전에 옆으로 쳐 낸다(땅에서 터지는 충격이 어차피 뽑을 것들이다). 폭 18cm 가로등 꼭대기(5.8m)에 내려서면 강타가 그 높이에서 터져 바로 밑의 사람과 적에게 닿지 않았다
        else if (h.slam && d < 0.45 + Math.max(o.t.half[0], o.t.half[2]) && h.p.y - HH - o.t.half[1] * 2 < -h.v.y * 0.1) loosen(o, _v.set(d ? dx / d : 1, 0, d ? dz / d : 0).multiplyScalar(14).setY(6), 0.8);
      }
      if (o.wob > 0.0015) {
        o.wt += dt;
        o.wob *= Math.exp(-dt * 1.9);
        write(o);
      } else if (o.wob) {
        o.wob = 0;
        write(o);
      }
    } else if (!o.body.isSleeping()) write(o);
  }
  jets = jets.filter((j) => (j.t -= dt) > 0);
  for (const j of jets) {
    const k = Math.min(1, j.t / 3);
    for (let i = 0; i < 4; i++)
      emit(j.p, _v.set(rv() * 1.1, (9 + Math.random() * 3) * k, rv() * 1.1), {
        c: i ? 0xbfdcec : 0xffffff,
        size: 0.26,
        life: 1.5,
        g: 13,
        drag: 0.25,
        grow: 1.5,
        a: 0.5,
      });
  }
  const key = light(0) + light(1);
  if (key !== lightKey) {
    lightKey = key;
    let n = 0;
    const Y = { r: 3.92, y: 3.65, g: 3.38 },
      C = { r: 0xff4a3a, y: 0xffc23a, g: 0x5cff9a };
    for (const o of props)
      if (o.t.key === 'signal' && o.fixed)
        for (const ax of [0, 1])
          for (const s of [1, -1]) {
            const L = key[ax];
            lights.setMatrixAt(n, _m.makeTranslation(o.home.x + (ax ? s * 0.2 : 0), o.home.y + Y[L], o.home.z + (ax ? 0 : s * 0.2)));
            lights.setColorAt(n++, _col.setHex(C[L]));
          }
    lights.count = n;
    lights.instanceMatrix.needsUpdate = true;
    if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
  }
}
const _col = new THREE.Color();
export const propList = () => props;
