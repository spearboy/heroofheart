// 시민 모델 부품과 100명의 설정. 부품은 인스턴싱으로 그려 수백 명도 그리기 호출은 그대로다
import * as THREE from 'three';
import { PI, sin, cos } from './core.js';
import { box, rbox, cyl, orb, ringG, turn, join, paint } from './geo.js';

export const DIM = { TH: 0.43, SH: 0.42, UA: 0.28, hip: 0.93, foot: 0.08 }; // 키 약 1.75m 기준
const W = '#fff',
  K = '#16161b';
const headG = () => {
  // 턱, 광대, 코, 귀가 있는 머리
  const g = new THREE.SphereGeometry(0.105, 20, 16),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const d = Math.max(0, -y / 0.105);
    x *= 0.84 - d * d * 0.26;
    y *= 1.24;
    z *= z > 0 ? 1.0 - d * 0.1 : 1.06 - d * 0.42;
    if (z > 0.07 && Math.abs(x) < 0.02 && y > -0.04 && y < 0.025) z += 0.016 * (1 - Math.abs(x) / 0.02) * (1 - (y + 0.04) / 0.09);
    if (z > 0.05 && y > 0.005 && y < 0.04 && Math.abs(Math.abs(x) - 0.036) < 0.02) z -= 0.008; // 눈두덩
    p.setXYZ(i, x, y + 0.125, z);
  }
  g.computeVertexNormals();
  return join(
    paint(g, W),
    cyl(W, 0.05, 0.046, 0.11, 0, 0.0, -0.008, 12),
    [-1, 1].map((s) => orb(W, 0.024, s * 0.088, 0.118, -0.006, 0.45, 1.15, 0.8, 8, 6)),
  );
};
const beardG = () => {
  const g = new THREE.SphereGeometry(0.11, 18, 8, -0.15, PI + 0.3, PI * 0.63, PI * 0.37),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      z = p.getZ(i),
      d = Math.max(0, -y / 0.105);
    p.setXYZ(i, p.getX(i) * (0.86 - d * d * 0.24), y * 1.27 + 0.125, z * (1.03 - d * 0.06));
  }
  g.computeVertexNormals();
  return paint(g, W);
};
const faceG = () =>
  join(
    [-1, 1].flatMap((s) => [
      orb('#f6f3ee', 0.0145, s * 0.036, 0.137, 0.088, 1.15, 0.72, 0.6, 10, 8),
      orb('#3a2a20', 0.0078, s * 0.036, 0.137, 0.0955, 1, 1, 0.5, 8, 6),
      box('#2b2020', 0.034, 0.0055, 0.008, s * 0.037, 0.163, 0.094).rotateZ(0),
    ]),
    box('#9c4a48', 0.036, 0.007, 0.008, 0, 0.068, 0.089),
  );
const cap = (y0, r = 0.112, back = 0.12, side = 0.1, top = 0.01) => {
  // 두피를 덮는 머리카락
  const g = new THREE.SphereGeometry(r, 20, 12, 0, PI * 2, 0, PI * 0.62),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * 0.86,
      y = p.getY(i) * 1.2 + 0.135 + top,
      z = p.getZ(i) * 1.05 - 0.004;
    const f = z > 0.03 ? 1 : 0;
    if (y < 0.17) y = f ? 0.172 + (y - 0.17) * 0.1 : Math.max(y, y0 + (z > -0.02 ? side : 0) * 0.6);
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  return paint(g, W);
};
const HAIR = {
  short: () => join(cap(0.09), orb(W, 0.052, 0, 0.214, 0.05, 1.45, 0.5, 0.9)),
  side: () => join(cap(0.08), orb(W, 0.055, 0.025, 0.222, 0.045, 1.35, 0.5, 1.1), orb(W, 0.04, -0.05, 0.2, 0.055, 0.8, 0.7, 1)),
  buzz: () => cap(0.09, 0.107, 0.1, 0.09, -0.004),
  bob: () =>
    join(
      cap(0.05),
      turn(
        W,
        [
          [0.0, 0.096],
          [0.03, 0.112],
          [0.12, 0.113],
          [0.17, 0.1],
        ],
        0.95,
        1.02,
        18,
      ).translate(0, 0, -0.022),
      orb(W, 0.06, 0, 0.205, 0.06, 1.35, 0.45, 0.8),
    ),
  long: () =>
    join(
      cap(0.04),
      turn(
        W,
        [
          [-0.2, 0.07],
          [-0.12, 0.1],
          [0.05, 0.112],
          [0.16, 0.104],
        ],
        1,
        0.72,
        18,
      ).translate(0, 0, -0.05),
      orb(W, 0.055, 0.03, 0.21, 0.058, 1.2, 0.5, 0.8),
    ),
  pony: () =>
    join(
      cap(0.08),
      orb(W, 0.03, 0, 0.19, -0.125, 1, 1, 1),
      turn(
        W,
        [
          [-0.24, 0.004],
          [-0.17, 0.026],
          [-0.05, 0.036],
          [0.0, 0.022],
        ],
        1,
        0.8,
        10,
      )
        .rotateX(0.28)
        .translate(0, 0.19, -0.13),
    ),
  bun: () => join(cap(0.08), orb(W, 0.05, 0, 0.245, -0.06, 1, 0.9, 1)),
  curl: () =>
    join(
      Array.from({ length: 26 }, (_, i) => {
        const y = 1 - (i / 25) * 1.1,
          r = Math.sqrt(Math.max(0, 1 - y * y)),
          a = i * 2.4,
          z = cos(a) * r;
        return orb(W, 0.04, sin(a) * r * 0.1, 0.15 + y * 0.1, z > 0.3 && y < 0.45 ? -0.02 : z * 0.1 - 0.012, 1, 1, 1, 7, 5);
      }),
    ),
  spike: () =>
    join(
      cap(0.09),
      Array.from({ length: 9 }, (_, i) =>
        cyl(W, 0.026, 0.002, 0.09, 0, 0.045, 0, 6)
          .rotateX(-0.5 + (i % 3) * 0.3)
          .rotateZ(((i / 3) | 0) * 0.45 - 0.45)
          .translate((((i / 3) | 0) - 1) * -0.04, 0.215, 0.04 - (i % 3) * 0.05),
      ),
    ),
  braid: () =>
    join(
      cap(0.07),
      [-1, 1].flatMap((s) =>
        Array.from({ length: 6 }, (_, i) =>
          orb(W, 0.024 - i * 0.0015, s * (0.088 + i * 0.002), 0.075 - i * 0.04, -0.02 + i * 0.006, 1, 1.05, 1, 7, 5),
        ),
      ),
    ),
};
const HAT = {
  cap: () =>
    join(
      turn(
        W,
        [
          [0.165, 0.114],
          [0.2, 0.113],
          [0.25, 0.08],
          [0.268, 0.02],
          [0.268, 0],
        ],
        0.88,
        1.05,
        18,
      ),
      rbox(W, 0.15, 0.012, 0.1, 0.005, 0, 0.172, 0.145),
    ),
  beanie: () =>
    join(
      turn(
        W,
        [
          [0.14, 0.114],
          [0.15, 0.12],
          [0.185, 0.12],
          [0.19, 0.114],
          [0.245, 0.092],
          [0.285, 0.03],
          [0.288, 0],
        ],
        0.9,
        1.05,
        18,
      ),
      orb(W, 0.026, 0, 0.3, 0, 1, 1, 1, 8, 6),
    ),
  sun: () =>
    join(
      turn(
        W,
        [
          [0.186, 0.1],
          [0.182, 0.24],
          [0.19, 0.235],
          [0.196, 0.12],
          [0.26, 0.105],
          [0.285, 0.06],
          [0.287, 0],
        ],
        0.95,
        1,
        22,
      ),
      ringG('#7a3d35', 0.117, 0.01, 0, 0.205, 0),
    ),
  hard: () =>
    join(
      turn(
        W,
        [
          [0.17, 0.128],
          [0.18, 0.125],
          [0.24, 0.1],
          [0.28, 0.05],
          [0.288, 0],
        ],
        0.92,
        1.08,
        18,
      ),
      rbox(W, 0.16, 0.012, 0.07, 0.005, 0, 0.172, 0.15),
      rbox(W, 0.03, 0.02, 0.2, 0.008, 0, 0.283, 0),
    ),
  chef: () =>
    join(
      turn(
        W,
        [
          [0.16, 0.11],
          [0.25, 0.112],
          [0.27, 0.15],
          [0.33, 0.16],
          [0.37, 0.1],
          [0.375, 0],
        ],
        0.92,
        1,
        16,
      ),
    ),
  beret: () =>
    join(
      turn(
        W,
        [
          [0.185, 0.1],
          [0.195, 0.14],
          [0.23, 0.13],
          [0.25, 0.05],
          [0.252, 0],
        ],
        0.95,
        1,
        18,
      )
        .rotateZ(-0.18)
        .translate(0.02, 0, 0),
      cyl(W, 0.006, 0.004, 0.03, 0.06, 0.255, 0, 6),
    ),
  helmet: () =>
    join(
      turn(
        W,
        [
          [0.13, 0.12],
          [0.19, 0.125],
          [0.25, 0.1],
          [0.285, 0.04],
          [0.29, 0],
        ],
        0.92,
        1.12,
        16,
      ),
      [-0.04, 0, 0.04].map((x) => box(K, 0.016, 0.02, 0.17, x, 0.272, 0)),
      box(K, 0.006, 0.16, 0.01, 0.098, 0.08, 0.01),
      box(K, 0.006, 0.16, 0.01, -0.098, 0.08, 0.01),
    ),
  fedora: () =>
    join(
      turn(
        W,
        [
          [0.186, 0.1],
          [0.182, 0.18],
          [0.19, 0.175],
          [0.195, 0.115],
          [0.275, 0.098],
          [0.285, 0.05],
          [0.275, 0],
        ],
        0.92,
        1.05,
        20,
      ),
      ringG(K, 0.115, 0.011, 0, 0.204, 0),
    ),
  nurse: () =>
    join(
      turn(
        W,
        [
          [0.19, 0.108],
          [0.25, 0.112],
          [0.275, 0.08],
          [0.28, 0],
        ],
        0.9,
        1,
        14,
      ),
    ),
  scarfHead: () =>
    join(
      turn(
        W,
        [
          [0.185, 0.116],
          [0.22, 0.108],
          [0.262, 0.07],
          [0.278, 0],
        ],
        0.92,
        1.06,
        20,
      ),
      paint(
        new THREE.LatheGeometry(
          [
            [-0.02, 0.085],
            [0.03, 0.105],
            [0.1, 0.12],
            [0.19, 0.117],
          ].map((q) => new THREE.Vector2(q[1], q[0])),
          18,
          1.0,
          PI * 2 - 2,
        ).scale(0.92, 1, 1.04),
        W,
      ),
      orb(W, 0.05, 0, -0.005, 0.035, 1.35, 0.6, 0.9),
    ),
};
// 몸통 앞면을 따라 휘는 천 조각. l, r 은 세로 위치 t(0 아래 ~ 1 위)에서의 왼쪽, 오른쪽 끝
const BODY = [
  [-0.4, 0.2],
  [-0.14, 0.165],
  [0, 0.152],
  [0.13, 0.153],
  [0.26, 0.168],
  [0.33, 0.15],
  [0.375, 0.09],
  [0.4, 0.06],
];
const girth = (y) => {
  let i = 1;
  while (i < BODY.length - 1 && y > BODY[i][0]) i++;
  const [a, b] = [BODY[i - 1], BODY[i]];
  return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
};
const drape = (c, y0, y1, l, r, f = 1.08, lift = 0.004) => {
  const g = new THREE.PlaneGeometry(1, 1, 8, 16),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5,
      y = y0 + (y1 - y0) * t,
      x = l(t) + (r(t) - l(t)) * (p.getX(i) + 0.5),
      R = girth(y) * f;
    p.setXYZ(i, x, y, 0.66 * R * Math.sqrt(Math.max(0, 1 - (x / (1.04 * R)) ** 2)) + lift);
  }
  g.computeVertexNormals();
  return paint(g, c);
};
const strip = (c, y0, y1, x0, x1, w, f, lift) =>
  drape(
    c,
    y0,
    y1,
    (t) => x0 + (x1 - x0) * t - w / 2,
    (t) => x0 + (x1 - x0) * t + w / 2,
    f,
    lift,
  );
const lapels = (y0, f) =>
  [-1, 1].map((s) => {
    const a = (t) => 0.004 + t * 0.045,
      b = (t) => a(t) + 0.012 + 0.045 * sin(Math.min(1, t * 1.25) * PI * 0.62);
    return drape('#c3c3c8', y0, 0.365, s > 0 ? a : (t) => -b(t), s > 0 ? b : (t) => -a(t), f, 0.011);
  });
// 상체: 어깨에서 허리로 이어지는 옷. f 는 넉넉함
const torso = (f, waist, hem = -0.09) =>
  turn(
    W,
    [
      [hem, 0.15 * f],
      [0, waist * f],
      [0.13, 0.152 * f],
      [0.26, 0.168 * f],
      [0.33, 0.15 * f],
      [0.375, 0.09],
      [0.4, 0.055],
    ],
    1.04,
    0.66,
    18,
  );
const TOP = {
  tee: () => join(torso(1, 0.142), ringG(W, 0.06, 0.01, 0, 0.392, 0)),
  fem: () => join(torso(0.93, 0.118), orb(W, 0.1, 0, 0.225, 0.034, 1.3, 0.72, 0.86, 18, 12)),
  hoodie: () =>
    join(
      torso(1.12, 0.162, -0.11),
      ringG(W, 0.085, 0.035, 0, 0.375, -0.03),
      orb(W, 0.1, 0, 0.3, -0.125, 1.05, 1, 0.55),
      rbox(W, 0.2, 0.09, 0.02, 0.008, 0, 0.03, 0.112),
      [-1, 1].map((s) => cyl('#e9e6e0', 0.005, 0.005, 0.11, s * 0.035, 0.3, 0.118, 5)),
    ),
  shirt: () =>
    join(
      torso(1.02, 0.145),
      [-1, 1].map((s) => box(W, 0.06, 0.035, 0.012, s * 0.035, 0.385, 0.055).rotateZ(0)),
      box('#d8d4cc', 0.012, 0.42, 0.006, 0, 0.13, 0.112),
      [0, 1, 2, 3].map((i) => orb('#8a8580', 0.005, 0, 0.05 + i * 0.08, 0.118, 1, 1, 0.5, 6, 5)),
    ),
  suit: () =>
    join(
      torso(1.08, 0.15, -0.14),
      lapels(0.14, 1.08),
      [-1, 1].flatMap((s) => [rbox(W, 0.05, 0.014, 0.012, 0.004, s * 0.07, 0.02, 0.112)]),
      [0, 1].map((i) => orb(K, 0.007, 0, 0.06 + i * 0.08, 0.119, 1, 1, 0.5, 6, 5)),
      orb(W, 0.05, 0.15, 0.345, 0, 1.1, 0.5, 0.9),
      orb(W, 0.05, -0.15, 0.345, 0, 1.1, 0.5, 0.9),
    ),
  puffer: () =>
    join(
      [0, 1, 2, 3, 4, 5].map((i) =>
        turn(
          W,
          [0, 1, 2, 3, 4, 5, 6].map((k) => [-0.09 + i * 0.072 + k * 0.0122, [0.15, 0.146, 0.152, 0.16, 0.158, 0.132][i] + sin((k / 6) * PI) * 0.018]),
          1.06,
          0.78,
          16,
        ),
      ),
      turn(
        W,
        [
          [0.33, 0.13],
          [0.37, 0.1],
          [0.43, 0.085],
          [0.44, 0.07],
        ],
        1,
        0.9,
        14,
      ),
    ),
  coat: () =>
    join(
      torso(1.1, 0.152, -0.1),
      turn(
        W,
        [
          [-0.52, 0.215],
          [-0.3, 0.19],
          [-0.08, 0.165],
        ],
        1,
        0.72,
        18,
      ),
      lapels(0.13, 1.1),
      ringG(K, 0.158, 0.012, 0, 0.0, 0).scale(1.02, 1, 0.72),
      [0, 1, 2].flatMap((i) => [-1, 1].map((s) => orb(K, 0.008, s * 0.035, 0.1 - i * 0.11, 0.125, 1, 1, 0.5, 6, 5))),
    ),
};
const LOW = {
  skirt: () =>
    turn(
      W,
      [
        [-0.36, 0.2],
        [-0.34, 0.2],
        [-0.12, 0.165],
        [0.06, 0.125],
      ],
      1,
      0.78,
      20,
    ),
  pleat: () => {
    const g = new THREE.CylinderGeometry(0.13, 0.215, 0.4, 40, 1, true).translate(0, -0.13, 0),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++)
      if (p.getY(i) < -0.2) {
        const k = i % 2 ? 1.06 : 0.94;
        p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k * 0.85);
      }
    g.computeVertexNormals();
    return paint(g, W);
  },
  gown: () =>
    turn(
      W,
      [
        [-0.7, 0.24],
        [-0.68, 0.245],
        [-0.35, 0.19],
        [-0.05, 0.155],
        [0.06, 0.122],
      ],
      1,
      0.8,
      20,
    ),
};
const BASE = {
  pelvis: () =>
    join(
      turn(
        W,
        [
          [-0.13, 0.06],
          [-0.09, 0.13],
          [0, 0.152],
          [0.08, 0.138],
          [0.1, 0.13],
        ],
        1.04,
        0.74,
        16,
      ),
      ringG('#2a2422', 0.141, 0.011, 0, 0.075, 0).scale(1.02, 1, 0.74),
    ),
  upper: () =>
    join(
      orb(W, 0.06, 0, -0.012, 0, 1, 1.1, 1.05, 12, 9),
      turn(
        W,
        [
          [-0.28, 0.036],
          [-0.2, 0.043],
          [-0.08, 0.051],
          [0, 0.052],
        ],
        1,
        1,
        10,
      ),
    ),
  lower: () =>
    turn(
      W,
      [
        [-0.25, 0.027],
        [-0.18, 0.034],
        [-0.06, 0.043],
        [0.01, 0.038],
      ],
      1,
      1,
      10,
    ),
  cuff: () => ringG(W, 0.031, 0.008, 0, -0.235, 0),
  handL: () => hand(1),
  handR: () => hand(-1),
  thigh: () =>
    join(
      orb(W, 0.078, 0, -0.01, 0, 1, 1, 1, 10, 8),
      turn(
        W,
        [
          [-0.44, 0.053],
          [-0.3, 0.064],
          [-0.12, 0.079],
          [0, 0.078],
        ],
        1,
        1.02,
        12,
      ),
    ),
  shin: () =>
    turn(
      W,
      [
        [-0.41, 0.036],
        [-0.3, 0.043],
        [-0.12, 0.057],
        [0, 0.053],
        [0.02, 0.04],
      ],
      1,
      1.04,
      12,
    ),
  wide: () =>
    turn(
      W,
      [
        [-0.4, 0.075],
        [-0.2, 0.066],
        [0, 0.058],
        [0.02, 0.045],
      ],
      1,
      1.05,
      12,
    ),
  shoe: () =>
    join(
      orb(W, 0.046, 0, -0.03, 0.012, 0.92, 0.85, 1.35, 10, 8),
      orb(W, 0.042, 0, -0.042, 0.085, 1, 0.62, 1.35, 10, 8),
      rbox('#ece8e0', 0.086, 0.02, 0.235, 0.008, 0, -0.068, 0.045),
      box('#ddd', 0.03, 0.006, 0.05, 0, -0.006, 0.065),
    ),
  boot: () =>
    join(
      cyl(W, 0.046, 0.05, 0.17, 0, 0.06, 0, 12),
      orb(W, 0.046, 0, -0.035, 0.06, 1, 0.75, 1.7, 10, 8),
      rbox(K, 0.09, 0.024, 0.24, 0.008, 0, -0.068, 0.042),
    ),
  heel: () =>
    join(
      orb(W, 0.036, 0, -0.03, 0.03, 0.95, 0.55, 2.3, 10, 7),
      cyl(W, 0.008, 0.015, 0.065, 0, -0.045, -0.04, 7),
      orb(W, 0.03, 0, -0.018, -0.02, 1, 0.9, 1, 8, 6),
    ),
  gasp: () =>
    join(
      orb('#3a1416', 0.02, 0, 0.062, 0.086, 0.9, 1.35, 0.5, 10, 8),
      [-1, 1].map((s) => orb('#fbf8f4', 0.019, s * 0.036, 0.138, 0.087, 1, 1, 0.55, 10, 8)),
      [-1, 1].map((s) => orb('#20160f', 0.0065, s * 0.036, 0.138, 0.0975, 1, 1, 0.5, 7, 6)),
    ),
  mark: () => join(cyl('#ffd23c', 0.018, 0.045, 0.2, 0, 0.42, 0, 10), orb('#ffd23c', 0.028, 0, 0.27, 0)),
};
const hand = (s) =>
  join(
    orb(W, 0.034, 0, -0.045, 0, 0.55, 1.15, 0.95, 9, 7),
    [0, 1, 2, 3].map((i) => cyl(W, 0.0085, 0.0095, 0.06, 0, -0.105 + Math.abs(i - 1.4) * 0.005, 0.024 - i * 0.016, 6)),
    cyl(W, 0.009, 0.011, 0.05, 0, -0.02, 0, 6)
      .rotateX(-0.8)
      .translate(-s * 0.006, -0.03, 0.034),
  );
// 소지품: [관절, 모양]
const ITEM = {
  backpack: [
    'chest',
    () =>
      join(
        rbox(W, 0.27, 0.34, 0.13, 0.04, 0, 0.17, -0.17),
        rbox(W, 0.2, 0.14, 0.05, 0.02, 0, 0.1, -0.25),
        box(K, 0.16, 0.008, 0.004, 0, 0.17, -0.276),
        [-1, 1].map((s) => strip(K, 0.04, 0.36, s * 0.115, s * 0.08, 0.03, 1.15, 0.006)),
      ),
  ],
  suitcase: [
    'elL',
    () =>
      join(
        rbox(W, 0.1, 0.28, 0.38, 0.02, 0, -0.52, 0),
        box(K, 0.02, 0.06, 0.1, 0, -0.35, 0),
        [-1, 1].map((s) => box('#c8a95a', 0.104, 0.03, 0.03, 0, -0.41, s * 0.12)),
      ),
  ],
  tote: [
    'elL',
    () =>
      join(
        rbox(W, 0.09, 0.26, 0.3, 0.02, 0, -0.5, 0),
        paint(new THREE.TorusGeometry(0.09, 0.008, 5, 14, PI).rotateY(PI / 2).translate(0, -0.37, 0), K),
      ),
  ],
  shopping: [
    'elR',
    () =>
      join(
        box(W, 0.12, 0.28, 0.26, 0, -0.5, 0),
        box('#fff', 0.122, 0.1, 0.12, 0, -0.49, 0),
        paint(new THREE.TorusGeometry(0.07, 0.005, 5, 12, PI).rotateY(PI / 2).translate(0, -0.36, 0), K),
        box('#e8a7b5', 0.06, 0.07, 0.12, 0.02, -0.35, 0.03),
      ),
  ],
  phone: ['elR', () => join(rbox(K, 0.075, 0.15, 0.011, 0.005, 0, -0.34, 0.05), box('#9fd4ff', 0.064, 0.13, 0.002, 0, -0.34, 0.043))],
  coffee: [
    'elR',
    () =>
      join(
        cyl('#f3efe8', 0.026, 0.034, 0.1, 0, -0.32, 0.045, 12),
        cyl('#6b4a35', 0.034, 0.036, 0.045, 0, -0.32, 0.045, 12),
        cyl('#3a2a24', 0.037, 0.036, 0.012, 0, -0.265, 0.045, 12),
      ),
  ],
  camera: [
    'chest',
    () =>
      join(
        rbox(K, 0.13, 0.085, 0.06, 0.012, 0, 0.12, 0.16),
        cyl('#26262c', 0.036, 0.036, 0.06, 0, 0, 0, 14)
          .rotateX(PI / 2)
          .translate(0, 0.12, 0.21),
        cyl('#5a7fa8', 0.026, 0.026, 0.004, 0, 0, 0, 14)
          .rotateX(PI / 2)
          .translate(0, 0.12, 0.242),
        [-1, 1].map((s) => strip('#8a5a35', 0.14, 0.38, s * 0.055, s * 0.05, 0.014, 1.12, 0.008)),
      ),
  ],
  vshirt: [
    'chest',
    () =>
      drape(
        '#f3f1ec',
        0.15,
        0.37,
        (t) => -0.004 - t * 0.05,
        (t) => 0.004 + t * 0.05,
        1.08,
        0.006,
      ),
  ],
  tie: [
    'chest',
    () =>
      join(
        drape(
          W,
          0.13,
          0.35,
          (t) => -0.021 + t * 0.009,
          (t) => 0.021 - t * 0.009,
          1.08,
          0.009,
        ),
        rbox(W, 0.03, 0.028, 0.02, 0.006, 0, 0.36, 0.08),
      ),
  ],
  scarf: ['chest', () => join(ringG(W, 0.075, 0.032, 0, 0.4, 0.01), strip(W, 0.1, 0.38, 0.06, 0.045, 0.07, 1.14, 0.012))],
  apron: [
    'chest',
    () =>
      join(
        drape(
          W,
          -0.4,
          0.3,
          (t) => -0.15 + 0.06 * Math.max(0, t * 2 - 1),
          (t) => 0.15 - 0.06 * Math.max(0, t * 2 - 1),
          1.13,
          0.012,
        ),
        [-1, 1].map((s) => strip(W, 0.29, 0.38, s * 0.083, s * 0.055, 0.016, 1.13, 0.012)),
        ringG(W, 0.166, 0.008, 0, -0.03, 0).scale(1.04, 1, 0.7),
        strip('#b9b3aa', -0.17, -0.165, 0, 0, 0.16, 1.13, 0.014),
      ),
  ],
  vest: [
    'chest',
    () =>
      join(
        turn(
          W,
          [
            [-0.08, 0.158],
            [0, 0.155],
            [0.13, 0.163],
            [0.26, 0.178],
            [0.34, 0.155],
          ],
          1.05,
          0.7,
          18,
        ),
        [0.05, 0.19].map((y) => ringG('#f3f3e6', 0.162, 0.013, 0, y, 0).scale(1.06, 1.6, 0.73)),
      ),
  ],
  guitar: [
    'chest',
    () =>
      join(
        orb('#1d1b22', 0.15, 0, 0.02, -0.18, 1.05, 1.1, 0.4, 14, 10),
        orb('#1d1b22', 0.115, 0, 0.2, -0.18, 1, 1, 0.42, 12, 9),
        rbox('#1d1b22', 0.08, 0.5, 0.07, 0.02, 0, 0.48, -0.18),
        box(K, 0.035, 0.46, 0.01, 0, 0.18, 0.11).rotateZ(0.55),
      ),
  ],
  cane: [
    'elR',
    () =>
      join(
        cyl('#6d4a33', 0.011, 0.013, 0.78, 0, -0.68, 0.04, 8),
        paint(new THREE.TorusGeometry(0.045, 0.012, 6, 12, PI).rotateY(PI / 2).translate(0, -0.29, 0.0), '#6d4a33'),
      ),
  ],
  balloon: [
    'elR',
    () =>
      join(
        [
          [0, 1.02, '#e0524d'],
          [0.2, 1.18, '#4d8fe0'],
          [-0.18, 1.22, '#f0c23c'],
        ].flatMap(([x, y, c]) => [
          orb(c, 0.15, x, y - 0.28, 0, 1, 1.18, 1, 14, 10),
          cyl('#ddd', 0.002, 0.002, y - 0.15, x * 0.5, (y - 0.15) / 2 - 0.28, 0, 4),
        ]),
      ),
  ],
  umbrella: ['elR', () => join(cyl(W, 0.032, 0.008, 0.62, 0, -0.62, 0.04, 10), cyl(K, 0.008, 0.008, 0.85, 0, -0.62, 0.04, 6))],
  board: [
    'elL',
    () =>
      join(
        rbox(W, 0.025, 0.2, 0.74, 0.01, 0.05, -0.2, 0),
        [-0.24, 0.24].flatMap((z) =>
          [-0.07, 0.07].map((y) =>
            cyl('#eee', 0.026, 0.026, 0.03, 0, 0, 0, 10)
              .rotateZ(PI / 2)
              .translate(0.08, -0.2 + y, z),
          ),
        ),
      ),
  ],
  flowers: [
    'elR',
    () =>
      join(
        turn(
          '#e9dcc3',
          [
            [-0.42, 0.02],
            [-0.24, 0.075],
          ],
          1,
          1,
          10,
        ).translate(0, 0, 0.06),
        Array.from({ length: 9 }, (_, i) =>
          orb(
            ['#e06a86', '#f2c14e', '#fff', '#b06ad0'][i % 4],
            0.032,
            sin(i * 2.4) * 0.055,
            -0.21 + (i % 3) * 0.02,
            0.06 + cos(i * 2.4) * 0.055,
            1,
            1,
            1,
            7,
            5,
          ),
        ),
      ),
  ],
  umbo: [
    'chest',
    () =>
      join(
        cyl(K, 0.008, 0.008, 0.85, -0.22, 0.52, 0.27, 6),
        turn(
          W,
          [
            [0.8, 0.56],
            [0.88, 0.44],
            [0.95, 0.22],
            [0.98, 0],
          ],
          1,
          1,
          9,
        ).translate(-0.19, 0, 0.22),
        turn(
          W,
          [
            [0.79, 0],
            [0.799, 0.56],
          ],
          1,
          1,
          9,
        ).translate(-0.19, 0.002, 0.22),
      ),
  ],
  bat: [
    'elR',
    () =>
      cyl('#5a5f6a', 0.02, 0.036, 0.8, 0, 0, 0, 10)
        .rotateX(PI / 2)
        .translate(0, -0.3, 0.32),
  ],
  gun: [
    'elR',
    () =>
      join(
        rbox('#17181d', 0.05, 0.62, 0.09, 0.012, 0, -0.42, 0.03),
        cyl('#2b2d35', 0.016, 0.016, 0.34, 0, -0.86, 0.045, 8),
        rbox('#26262c', 0.04, 0.09, 0.17, 0.01, 0, -0.36, -0.08),
        box('#ff3b2e', 0.012, 0.02, 0.012, 0, -0.7, 0.085),
      ),
  ],
  hammer: [
    'elR',
    () =>
      join(
        cyl('#4a3a32', 0.022, 0.022, 1.1, 0, 0, 0, 8)
          .rotateX(PI / 2)
          .translate(0, -0.3, 0.35),
        rbox('#565c68', 0.2, 0.36, 0.2, 0.03, 0, -0.3, 0.86),
      ),
  ],
  plate: [
    'chest',
    () =>
      join(
        rbox(W, 0.34, 0.34, 0.09, 0.03, 0, 0.17, 0.1),
        rbox(W, 0.34, 0.34, 0.08, 0.03, 0, 0.17, -0.12),
        [-1, 1].map((s) => orb(W, 0.1, s * 0.2, 0.34, 0, 1, 0.75, 1, 12, 8)),
        box('#ff3b2e', 0.1, 0.03, 0.01, 0, 0.26, 0.15),
      ),
  ],
  hood: [
    'head',
    () =>
      join(
        turn(
          '#1a1b21',
          [
            [-0.02, 0.09],
            [0.05, 0.112],
            [0.16, 0.12],
            [0.24, 0.09],
            [0.275, 0],
          ],
          0.9,
          1.06,
          16,
        ),
        [-1, 1].map((s) => box('#ff5a3c', 0.034, 0.012, 0.012, s * 0.036, 0.142, 0.115)),
      ),
  ],
  parcel: ['chest', () => join(rbox('#b98d5e', 0.4, 0.3, 0.3, 0.01, 0, 0.08, 0.34), box('#d9c39a', 0.06, 0.302, 0.304, 0, 0.08, 0.34))],
  phones: [
    'head',
    () =>
      join(
        paint(new THREE.TorusGeometry(0.108, 0.012, 6, 18, PI).translate(0, 0.15, 0), W),
        [-1, 1].map((s) =>
          cyl(W, 0.036, 0.036, 0.03, 0, 0, 0, 12)
            .rotateZ(PI / 2)
            .translate(s * 0.1, 0.13, 0),
        ),
      ),
  ],
  glasses: [
    'head',
    () =>
      join(
        [-1, 1].flatMap((s) => [
          paint(new THREE.TorusGeometry(0.021, 0.003, 5, 14).translate(s * 0.036, 0.137, 0.103), W),
          box(W, 0.003, 0.004, 0.1, s * 0.073, 0.14, 0.055),
        ]),
        box(W, 0.024, 0.004, 0.004, 0, 0.141, 0.106),
      ),
  ],
  shades: [
    'head',
    () =>
      join(
        [-1, 1].flatMap((s) => [rbox(K, 0.05, 0.032, 0.01, 0.004, s * 0.034, 0.136, 0.103), box(K, 0.003, 0.006, 0.1, s * 0.073, 0.14, 0.055)]),
        box(K, 0.03, 0.005, 0.006, 0, 0.146, 0.106),
      ),
  ],
  beard: ['head', () => join(beardG(), box(W, 0.05, 0.012, 0.012, 0, 0.082, 0.092))],
  mask: ['head', () => join(orb('#dfeaf2', 0.058, 0, 0.066, 0.046, 1.05, 0.8, 0.85, 14, 9))],
  badge: [
    'chest',
    () => join(rbox('#d9b64a', 0.035, 0.045, 0.008, 0.004, 0.075, 0.26, 0.117), rbox('#e9ecef', 0.05, 0.012, 0.006, 0.003, -0.075, 0.27, 0.117)),
  ],
};
// 부품 목록: 이름 → [관절, 만들기]
export const PARTS = {
  pelvis: ['hips', BASE.pelvis],
  head: ['head', headG],
  face: ['head', faceG],
  gasp: ['head', BASE.gasp],
  mark: ['head', BASE.mark],
  ...Object.fromEntries(
    ['L', 'R'].flatMap((s) => [
      ['upper' + s, ['sh' + s, BASE.upper]],
      ['lower' + s, ['el' + s, BASE.lower]],
      ['cuff' + s, ['el' + s, BASE.cuff]],
      ['hand' + s, ['el' + s, BASE['hand' + s], -0.25]],
      ['thigh' + s, ['hip' + s, BASE.thigh]],
      ['shin' + s, ['kn' + s, BASE.shin]],
      ['wide' + s, ['kn' + s, BASE.wide]],
      ['shoe' + s, ['an' + s, BASE.shoe]],
      ['boot' + s, ['an' + s, BASE.boot]],
      ['heel' + s, ['an' + s, BASE.heel]],
    ]),
  ),
  ...Object.fromEntries(Object.entries(TOP).map(([k, f]) => ['top_' + k, ['chest', f]])),
  ...Object.fromEntries(Object.entries(LOW).map(([k, f]) => ['low_' + k, ['hips', f]])),
  ...Object.fromEntries(Object.entries(HAIR).map(([k, f]) => ['hair_' + k, ['head', f]])),
  ...Object.fromEntries(Object.entries(HAT).map(([k, f]) => ['hat_' + k, ['head', f]])),
  ...Object.fromEntries(Object.entries(ITEM).map(([k, f]) => ['item_' + k, f])),
};

/* ───── 시민 100종: 직업 20가지 × 서로 다른 5명 ───── */
const SKIN = ['#f3cfb3', '#e6b48f', '#cf9468', '#a56a45', '#7a4a30', '#573322', '#f7ddc8'],
  HAIRC = ['#1b1614', '#3b2618', '#6b4226', '#a8713a', '#d9b26a', '#8d8a88', '#5f3428', '#24252e'],
  WHITE = '#efebe3';
const BRIGHT = ['#84483f', '#3d5468', '#a08a62', '#58634a', '#4c4a58', '#a08886', '#465f61', '#cbc4b6', '#363c48', '#ab977c'],
  MUTE = ['#3a4152', '#5a4a42', '#6e7264', '#2d3038', '#7d6a58', '#44566a', '#8a8580'],
  DENIM = ['#3d5878', '#2a3a55', '#6d88a5', '#24262d'];
const M = ['short', 'side', 'buzz', 'spike', 'curl'],
  F = ['bob', 'long', 'pony', 'bun', 'braid', 'curl'];
// kind: 걸음새와 성격. nerve 가 높을수록 도망 대신 구경한다
const JOBS = [
  {
    job: '회사원',
    top: ['suit'],
    tc: ['#2b3346', '#3b3b42', '#4a4038', '#26384a', '#5a5f68'],
    pants: 'same',
    shoe: 'shoe',
    sc: ['#1d1a1a', '#4a2f22'],
    items: ['tie', 'suitcase'],
    pace: 1.5,
    nerve: 0.4,
  },
  {
    job: '학생',
    top: ['hoodie', 'tee', 'shirt'],
    tc: BRIGHT,
    pants: DENIM,
    low: [null, 'pleat', null, 'pleat', null],
    shoe: 'shoe',
    sc: [WHITE, '#84483f', '#23252c'],
    items: ['backpack'],
    more: ['phones', null, 'glasses', null, 'phone'],
    h: [0.93, 1.0],
    pace: 1.35,
    nerve: 0.7,
  },
  {
    job: '조깅하는 사람',
    top: ['tee', 'fem'],
    tc: ['#a25a42', '#42686a', '#9c9a68', '#7d5365', '#4a5a80'],
    pants: ['#1f2126', '#2d3350'],
    shorts: true,
    shoe: 'shoe',
    sc: ['#aeab70', WHITE, '#a25a42'],
    items: ['phones'],
    hat: [null, 'cap', null, null, 'beanie'],
    gait: 'jog',
    pace: 3.1,
    nerve: 0.5,
  },
  {
    job: '관광객',
    top: ['shirt', 'tee'],
    tc: BRIGHT,
    pants: ['#c8b48a', '#8f9a7a', '#d8d0c0'],
    shorts: [true, false, true, false, true],
    shoe: 'shoe',
    sc: ['#8a6a4a', WHITE],
    items: ['camera'],
    more: ['shades', 'backpack', 'glasses', 'tote', 'shades'],
    hat: ['sun', 'cap', 'sun', null, 'sun'],
    pace: 1.0,
    nerve: 0.95,
  },
  {
    job: '요리사',
    top: ['shirt'],
    tc: [WHITE, '#f4f4f4', '#2a2a30', WHITE, '#d8d8dc'],
    pants: ['#2c2c33', '#50535c'],
    shoe: 'shoe',
    sc: ['#1c1c20'],
    items: ['apron'],
    ic: [WHITE, '#7c3c37', '#33475c', '#465c49', '#222'],
    hat: ['chef'],
    hc: [WHITE],
    pace: 1.3,
    nerve: 0.3,
  },
  {
    job: '현장 기술자',
    top: ['shirt', 'hoodie'],
    tc: ['#4a5a72', '#7d674f', '#6a6a70', '#80583f'],
    pants: ['#3a4152', '#6b5a44'],
    shoe: 'boot',
    sc: ['#8a5f35', '#2a2422'],
    items: ['vest'],
    ic: ['#d07c30', '#bcc04c', '#c4602f', '#c4a83c', '#b04a34'],
    hat: ['hard'],
    hc: ['#c9a43c', '#e2ddd2', '#ad5f34', '#40648a', '#93403a'],
    beard: 0.5,
    w: [1.05, 1.2],
    pace: 1.2,
    nerve: 0.75,
  },
  {
    job: '어르신',
    top: ['shirt', 'coat', 'fem'],
    tc: MUTE,
    pants: MUTE,
    low: [null, null, 'skirt', null, 'gown'],
    shoe: 'shoe',
    sc: ['#4a382c', '#2a2a30'],
    items: ['cane'],
    more: ['glasses', null, 'glasses', 'glasses', null],
    hat: ['fedora', null, null, 'beret', 'scarfHead'],
    hair: '#b9b6b2',
    gait: 'old',
    h: [0.88, 0.95],
    pace: 0.7,
    nerve: 0.2,
    gentle: true,
  },
  {
    job: '어린이',
    top: ['tee', 'hoodie', 'puffer'],
    tc: BRIGHT,
    pants: DENIM,
    low: [null, 'pleat', null, 'skirt', null],
    shoe: 'shoe',
    sc: BRIGHT,
    items: ['balloon', 'backpack'],
    one: true,
    h: [0.62, 0.76],
    w: [0.98, 1.08],
    big: 1.28,
    gait: 'kid',
    pace: 1.5,
    nerve: 0.9,
    gentle: true,
  },
  {
    job: '거리 음악가',
    top: ['tee', 'hoodie', 'suit'],
    tc: ['#2a2a30', '#5c3638', '#3f4a3a', '#443f54', '#74623f'],
    pants: ['#24262d', '#3d5878'],
    shoe: 'boot',
    sc: ['#1c1a1a', '#6b4530'],
    items: ['guitar'],
    more: ['shades', null, 'scarf', null, 'glasses'],
    hat: ['fedora', null, 'beanie', null, 'beret'],
    beard: 0.4,
    gait: 'sway',
    pace: 1.1,
    nerve: 0.85,
  },
  {
    job: '보드 타는 청년',
    top: ['hoodie', 'tee'],
    tc: BRIGHT,
    pants: ['#5a5f45', '#3a3f55', '#24262d'],
    wide: true,
    shoe: 'shoe',
    sc: [WHITE, '#1c1c22', '#84483f'],
    items: ['board'],
    hat: ['beanie', 'cap', 'beanie', 'cap', 'helmet'],
    gait: 'sway',
    pace: 1.4,
    nerve: 0.95,
  },
  {
    job: '배달원',
    top: ['puffer', 'tee', 'hoodie'],
    tc: ['#873c33', '#40594d', '#9c7444', '#3b4a6c', '#4a4255'],
    pants: ['#23252c', '#3a4152'],
    shoe: 'shoe',
    sc: ['#1c1c22', WHITE],
    items: ['parcel'],
    hat: ['cap', 'helmet', 'cap', 'helmet', 'cap'],
    hc: 'top',
    pace: 1.8,
    nerve: 0.4,
  },
  {
    job: '간호사',
    top: ['tee', 'fem'],
    tc: ['#6c8d95', '#74839c', '#839a8b', '#937d88', '#58707f'],
    pants: 'same',
    shoe: 'shoe',
    sc: [WHITE],
    items: ['badge'],
    more: ['mask', 'coffee', null, 'mask', 'coffee'],
    hat: [null, 'nurse', null, 'nurse', null],
    hc: 'top',
    pace: 1.5,
    nerve: 0.6,
  },
  {
    job: '펑크 로커',
    top: ['suit', 'tee', 'fem'],
    tc: ['#1d1b20', '#5a1f28', '#26262c'],
    pants: ['#1d1b20', '#3a2f45', '#5a2030'],
    shoe: 'boot',
    sc: ['#15141a'],
    items: ['shades'],
    more: [null, 'phones', 'scarf', 'guitar', null],
    hairs: ['spike'],
    hairc: ['#a84a6e', '#4c8d84', '#64509a', '#b5a452', '#a85a3e'],
    gait: 'sway',
    pace: 1.3,
    nerve: 1,
  },
  {
    job: '등산객',
    top: ['puffer', 'shirt'],
    tc: ['#985838', '#48625a', '#40597a', '#93804a', '#6c434c'],
    pants: ['#5a5548', '#3f4a4a'],
    shoe: 'boot',
    sc: ['#7a5232', '#4a4a45'],
    items: ['backpack'],
    more: ['shades', 'umbrella', 'glasses', 'camera', 'shades'],
    hat: ['sun', 'beanie', 'cap', 'sun', 'beanie'],
    pace: 1.4,
    nerve: 0.7,
  },
  {
    job: '임원',
    top: ['suit', 'coat'],
    tc: ['#553439', '#2a2a33', '#b9b0a2', '#414e4d', '#403a49'],
    fem: true,
    low: ['skirt'],
    shoe: 'heel',
    sc: ['#1c1a1c', '#7c3d3b', '#b89f86'],
    items: ['tote'],
    more: ['phone', 'shades', 'phone', 'glasses', 'coffee'],
    gait: 'model',
    pace: 1.45,
    nerve: 0.45,
  },
  {
    job: '패션 모델',
    top: ['coat', 'puffer', 'fem'],
    tc: ['#b9a07f', '#d8ccbe', '#7f3d43', '#3a3a42', '#65726a'],
    pants: ['#23232a', WHITE, '#8a6a4a'],
    low: [null, 'gown', null, 'skirt', null],
    shoe: 'heel',
    sc: ['#23232a', '#7f3d43', WHITE],
    items: ['shades'],
    more: ['shopping', 'tote', 'shopping', 'umbrella', 'scarf'],
    hat: [null, 'sun', 'beret', null, 'fedora'],
    h: [1.04, 1.1],
    w: [0.88, 0.94],
    gait: 'model',
    pace: 1.3,
    nerve: 0.55,
  },
  {
    job: '화가',
    top: ['shirt', 'coat', 'tee'],
    tc: ['#d8d2c4', '#4b5e70', '#846352', '#626a50', '#6a5765'],
    pants: ['#4a4a55', '#8a7a5a'],
    wide: true,
    shoe: 'shoe',
    sc: ['#5a4032', '#a08a58'],
    items: ['scarf'],
    more: ['tote', 'glasses', 'flowers', 'tote', 'coffee'],
    hat: ['beret'],
    hc: ['#6c383c', '#23232a', '#a08a58', '#37475a', '#4e5f50'],
    beard: 0.4,
    pace: 0.95,
    nerve: 0.9,
  },
  {
    job: '경비원',
    top: ['shirt', 'suit'],
    tc: ['#2f4060', '#3a4a3f', '#25272e'],
    pants: ['#1f2430', '#2a2a30'],
    shoe: 'boot',
    sc: ['#17161a'],
    items: ['badge'],
    hat: ['cap'],
    hc: 'top',
    more: ['shades', null, 'glasses', null, 'shades'],
    w: [1.08, 1.22],
    h: [1.0, 1.08],
    pace: 1.1,
    nerve: 0.9,
  },
  {
    job: '꽃집 주인',
    top: ['fem', 'shirt', 'tee'],
    tc: ['#bda3a2', '#929f8a', '#c0b698', '#98919f', '#919fa6'],
    pants: DENIM,
    low: ['gown', null, 'skirt', null, 'gown'],
    shoe: 'shoe',
    sc: ['#8a6a4a', WHITE],
    items: ['flowers', 'apron'],
    ic: ['#5a6e5a', '#7c5a4d', '#4a566c'],
    hat: ['sun', null, 'scarfHead', null, null],
    pace: 1.0,
    nerve: 0.5,
  },
  {
    job: '장 보는 사람',
    top: ['puffer', 'coat', 'tee', 'fem'],
    tc: BRIGHT,
    pants: MUTE,
    low: [null, 'skirt', null, 'gown', null],
    shoe: 'shoe',
    sc: ['#4a3a32', WHITE],
    items: ['shopping', 'tote'],
    ic: ['#8f5a4b', '#4c6876', '#776450', '#a08656', '#5f7264'],
    more: ['glasses', null, null, 'scarf', null],
    w: [1.02, 1.2],
    pace: 1.05,
    nerve: 0.35,
  },
];
const OWN = new Set(['balloon', 'flowers', 'camera', 'coffee', 'phone', 'parcel', 'cane', 'guitar', 'badge']); // 제 색을 가진 소지품
export const PEOPLE = [];
let sd = 4242;
const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647,
  pick = (a) => a[(rnd() * a.length) | 0];
JOBS.forEach((j, a) => {
  for (let v = 0; v < 5; v++) {
    const at = (x, d = null) => (Array.isArray(x) ? x[v % x.length] : (x ?? d)),
      fem = j.fem ?? v % 2 === 1,
      P = [],
      put = (k, c = W) => P.push([k, c]);
    let top = at(j.top);
    if (fem && top === 'tee') top = 'fem';
    if (!fem && top === 'fem') top = 'tee';
    const low = fem ? at(j.low) : null,
      tc = j.tc[(v + a) % j.tc.length],
      pc = j.pants === 'same' ? tc : (at(j.pants) ?? tc),
      skin = SKIN[(v * 3 + a) % SKIN.length],
      shorts = at(j.shorts),
      hat = at(j.hat);
    const hc = j.hairc ? j.hairc[v] : (j.hair ?? HAIRC[(v * 5 + a * 3) % HAIRC.length]),
      hair = j.hairs ? j.hairs[0] : (fem ? F : M)[(v + a * 2) % (fem ? F : M).length],
      sleeve = !['tee', 'fem'].includes(top);
    put('top_' + top, tc);
    if (top === 'suit') put('item_vshirt');
    put('pelvis', low ? tc : pc);
    if (low) put('low_' + low, top === 'fem' && v % 4 === 1 ? tc : pc);
    put('head', skin);
    put('face');
    put('gasp');
    put('mark');
    // 모자를 쓰면 짧은 머리로 눌러 준다. 긴 머리는 그대로 둔다
    if (hat !== 'scarfHead') put('hair_' + (hat && !['long', 'pony', 'braid', 'bob'].includes(hair) ? 'buzz' : hair), hc);
    if (hat) put('hat_' + hat, j.hc === 'top' ? tc : j.hc ? at(j.hc) : pick([...MUTE, ...BRIGHT]));
    if (!fem && rnd() < (j.beard ?? 0.15) && j.job !== '어린이') put('item_beard', hc);
    for (const s of ['L', 'R']) {
      put('upper' + s, tc);
      put('lower' + s, sleeve ? tc : skin);
      if (sleeve) put('cuff' + s, tc);
      put('hand' + s, skin);
      const bare = !!low || shorts;
      put('thigh' + s, low ? skin : pc);
      put((j.wide && !bare ? 'wide' : 'shin') + s, bare ? skin : pc);
      put(at(j.shoe) + s, j.sc[(v + a) % j.sc.length]);
    }
    const items = j.one ? [at(j.items)] : [...j.items];
    const m = at(j.more);
    if (m) items.push(m);
    for (const it of new Set(items))
      if (it !== 'tie' || top === 'suit') put('item_' + it, OWN.has(it) ? W : j.ic ? at(j.ic) : pick([...BRIGHT, ...MUTE]));
    const [h0, h1] = j.h ?? (fem ? [0.92, 1] : [0.97, 1.07]),
      [w0, w1] = j.w ?? [0.9, 1.14];
    PEOPLE.push({
      id: a * 5 + v,
      job: j.job,
      fem,
      parts: P,
      items,
      h: h0 + (h1 - h0) * ((v * 0.37 + a * 0.19) % 1),
      w: w0 + (w1 - w0) * ((v * 0.61 + a * 0.23) % 1),
      big: j.big ?? 1,
      pace: j.pace * (0.88 + rnd() * 0.24),
      nerve: j.nerve,
      gentle: !!j.gentle,
      gait: j.gait ?? (fem ? 'fem' : 'walk'),
    });
  }
});

/* ───── 적: 몽둥이 돌격수, 총잡이, 중장갑 파괴자 ───── */
const foeOf = (type, v) => {
  const P = [],
    put = (k, c = W) => P.push([k, c]),
    coat = [
      ['#2a2c35', '#3a2f35', '#30343a'],
      ['#4a2226', '#2f3b46', '#3d3a30'],
      ['#3a3d47', '#4a3030', '#2f3a3a'],
    ][type][v % 3];
  put(['top_hoodie', 'top_coat', 'top_puffer'][type], coat);
  put('pelvis', '#1c1d24');
  put('head', '#3a3a40');
  put('item_hood');
  put('mark');
  for (const s of ['L', 'R']) {
    put('upper' + s, coat);
    put('lower' + s, coat);
    put('hand' + s, '#1b1b20');
    put('thigh' + s, '#23242c');
    put('shin' + s, '#23242c');
    put('boot' + s, '#101014');
  }
  put(['item_bat', 'item_gun', 'item_hammer'][type]);
  if (type) put('item_plate', type === 2 ? '#6d7480' : '#32353f');
  return {
    job: ['돌격수', '총잡이', '파괴자'][type],
    foe: true,
    type,
    fem: false,
    parts: P,
    items: [],
    h: [1, 1.02, 1.2][type],
    w: [1, 0.98, 1.32][type],
    big: 1,
    pace: [1.7, 1.5, 1.2][type],
    nerve: 1,
    gentle: false,
    gait: 'walk',
  };
};
export const MAXFOE = 20,
  FOES = Array.from({ length: MAXFOE }, (_, i) => foeOf([0, 1, 0, 1, 0, 1, 2][i % 7], i));
