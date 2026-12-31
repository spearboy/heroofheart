// 건물 세부: 1층 상가, 차양, 발코니, 실외기, 층 띠, 옥상 설비. 주인공 주변 블록에만 인스턴싱으로 붙인다
import * as THREE from 'three';
import { PI, S, UP, V } from './core.js';
import { N, SIDE, blocks, cells, h01, kindAt, parks, styleOf } from './city.js';
import { scene } from './view.js';
import { cbox, crown, finish, leafMaterial, surf } from './surface.js';
import { line } from './letters.js';
import { BlockPool, Slots } from './pool.js';
import { dress } from './models.js';
import { box, rbox, cyl, orb, ringG, turn, join, paint } from './geo.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const IR = '#33353f',
  GL = '#27324a',
  CONC = '#6e6866',
  ST = '#8f949d',
  STONE = '#746d65',
  CREAM = '#7d746a',
  BRASS = '#96793c',
  // 색마다 [거칠기, 종류(1 금속), 구석 그늘]. 진열창은 셰이더가 색으로 알아보므로 그늘을 넣지 않는다
  MATS = {
    [GL]: [0.07, 0, 0], [IR]: [0.42], [CONC]: [0.88], [ST]: [0.36, 1], [STONE]: [0.8], [CREAM]: [0.7], [BRASS]: [0.25, 1], '#2c2a33': [0.4], '#3b3844': [0.38], '#8b8f98': [0.42, 1], '#5d606a': [0.45, 1], '#e8dcc2': [0.8], '#f1e9d8': [0.85],
    '#d6d4d0': [0.45], '#3a3c44': [0.6], '#7a7680': [0.4, 1], '#55525c': [0.45, 1], '#8a6349': [0.8, 2], '#7a5540': [0.8, 2], '#b9b7b5': [0.5], '#1d2c55': [0.12], '#4a668c': [0.1], '#7d5c34': [0.35, 1], '#b98a3e': [0.28, 1], '#8a5a44': [0.75],
  };
// [z, y] 길을 x 방향으로 넓힌 접힌 판. 앞(+z)을 본다
const fold = (c, pts, x0, x1) => {
    const P = [];
    for (let i = 1; i < pts.length; i++) {
      const [[z0, y0], [z1, y1]] = [pts[i - 1], pts[i]];
      P.push(x0, y0, z0, x1, y0, z0, x1, y1, z1, x0, y0, z0, x1, y1, z1, x0, y1, z1);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.computeVertexNormals();
    return paint(g, c);
  },
  flat = (c, w, h, x, y, z) => paint(new THREE.PlaneGeometry(w, h).translate(x, y, z), c),
  // 뚜껑 없는 가는 봉
  rod = (c, r, h, x, y, z, n = 4) => paint(new THREE.CylinderGeometry(r, r, h, n, 1, true).translate(x, y, z), c),
  hoop = (c, r, h, y, n = 8, z = 0) => paint(new THREE.CylinderGeometry(r, r, h, n, 1, true).translate(0, y, z), c);
// 간판 이름 열여덟 개를 그림 한 장에: 여섯 줄, 줄마다 빨강 초록 파랑 채널에 하나씩
const NAMES = '까마귀주점 별빛서점 흑마전당포 장물시계 새벽약국 부두횟집 외상상회 한밤식당 막차국수 은하사진관 그믐여관 폐점책방 잿빛세탁소 붉은이발소 식은빵집 밤샘분식 유리눈안경 쇠사슬철물'.split(' ');
// up: 세로 간판용. 글자를 바로 세워 위에서 아래로 쌓는다. 가로 여섯 칸, 칸마다 세 이름
const signTex = (up) => {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 512);
  g.globalCompositeOperation = 'lighter';
  const put = (t, x, y, k) => {
    const { w, polys } = line(t, 16);
    g.beginPath();
    for (const q of polys) q.forEach(([a, b], j) => g[j ? 'lineTo' : 'moveTo'](x + (a - w / 2) * k, y + (b - 50) * k));
    g.fill();
  };
  NAMES.forEach((t, i) => {
    g.fillStyle = ['#f00', '#0f0', '#00f'][i % 3];
    const at = (((i / 3) | 0) + 0.5) * (512 / 6);
    if (up) [...t].forEach((q, j) => put(q, at, (j + 0.5) * (512 / t.length), Math.min(0.68, 440 / t.length / 100)));
    else put(t, 256, 512 - at, Math.min(0.5, 440 / line(t, 16).w));
  });
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  return t;
};
const T = {
  // geo(true): 블렌더 모델을 덧그릴 때 남길 것(진열창과 안내 쪽지)
  shop: {
    n: 56,
    model: 'shopfront',
    geo: (core) =>
      join(
        box(GL, 3.7, 2.2, 0.06, 0, 1.6, 0.06),
        core ? [] : [
        // 아래 벽: 굽도리와 도드라진 판, 창턱
        [-1, 1].flatMap((s) => [
          box('#2c2a33', 1.3, 0.5, 0.18, s * 1.2, 0.25, 0.09),
          cbox('#3b3844', 1.0, 0.28, 0.03, 0.014, s * 1.2, 0.29, 0.19),
          cbox(CREAM, 1.34, 0.055, 0.25, 0.012, s * 1.2, 0.525, 0.12),
          // 기둥: 받침, 몸, 머리
          cbox(CREAM, 0.27, 0.42, 0.37, 0.02, s * 1.92, 0.21, 0.14),
          box(CREAM, 0.21, 2.9, 0.3, s * 1.92, 1.8, 0.13),
          cbox(CREAM, 0.29, 0.13, 0.39, 0.02, s * 1.92, 3.36, 0.14),
          // 창틀
          box(IR, 0.055, 2.1, 0.1, s * 1.79, 1.6, 0.12),
          box(IR, 0.055, 2.65, 0.12, s * 0.56, 1.33, 0.13),
          box(IR, 1.2, 0.05, 0.09, s * 1.18, 0.58, 0.12),
          // 유리문 두 짝의 틀과 손잡이
          box(IR, 0.05, 2.1, 0.05, s * 0.5, 1.08, 0.115),
          box(IR, 0.035, 2.1, 0.05, s * 0.026, 1.08, 0.115),
          rod(BRASS, 0.013, 0.62, s * 0.075, 1.15, 0.185, 5),
          box(BRASS, 0.02, 0.02, 0.06, s * 0.075, 1.4, 0.16),
          box(BRASS, 0.02, 0.02, 0.06, s * 0.075, 0.9, 0.16),
        ]),
        box(IR, 1.0, 0.24, 0.05, 0, 0.14, 0.115),
        box(IR, 3.6, 0.05, 0.1, 0, 2.16, 0.12),
        box(IR, 3.6, 0.05, 0.1, 0, 2.6, 0.12),
        cbox(CREAM, 4.02, 0.16, 0.3, 0.02, 0, 2.72, 0.13),
        cbox(CREAM, 4.02, 0.1, 0.42, 0.02, 0, 3.47, 0.16),
        ],
        flat('#e8dcc2', 0.24, 0.16, 0.28, 1.62, 0.15),
        flat('#b5463c', 0.18, 0.03, 0.28, 1.65, 0.152),
        flat('#3a3c44', 0.14, 0.014, 0.28, 1.6, 0.152),
      ),
  },
  shutter: {
    n: 40,
    // 창턱과 문손잡이 앞으로 바닥까지 내려오는 셔터. 살마다 얕은 홈이 있다
    geo: () => join(fold('#8b8f98', Array.from({ length: 26 }, (_, i) => [[0.262, i], [0.275, i + 0.12], [0.275, i + 0.88], [0.262, i + 1]]).flat().map(([z, n]) => [z, 0.06 + n * 0.0995]), -1.81, 1.81), box('#5d606a', 3.62, 0.07, 0.04, 0, 0.035, 0.262), box(IR, 0.3, 0.025, 0.03, 0, 0.2, 0.285)),
  },
  awning: {
    n: 56,
    tint: true,
    geo: () => {
      const arc = Array.from({ length: 6 }, (_, i) => [0.12 + Math.sin((i / 5) * 1.06) * 1.25, 1.72 + Math.cos((i / 5) * 1.06) * 1.25]).reverse(), // 앞 끝 → 벽
        [ez, ey] = arc[0],
        w = 3.7 / 8,
        back = (g) => {
          const q = g.clone(),
            p = q.attributes.position.array;
          for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]];
          q.computeVertexNormals();
          return q;
        },
        side = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(arc.slice(1).flatMap((p, i) => [1.85, ey, 0.12, 1.85, p[1], p[0], 1.85, arc[i][1], arc[i][0]]), 3));
      side.computeVertexNormals();
      const cap = paint(side, '#ffffff');
      return join(
        Array.from({ length: 8 }, (_, i) => {
          const c = i % 2 ? '#8d8578' : '#ffffff',
            x = -1.85 + i * w,
            // 앞 드리개: 아래가 둥글게 마감된 조각
            v = paint(new THREE.ShapeGeometry(new THREE.Shape([[0, 0], [0, -0.17], [w * 0.2, -0.225], [w * 0.5, -0.245], [w * 0.8, -0.225], [w, -0.17], [w, 0]].map((p) => new THREE.Vector2(...p)))).translate(x, ey, ez), c);
          return [fold(c, arc, x, x + w), v, back(v)];
        }),
        back(fold('#ffffff', arc.map(([z, y]) => [z - 0.012, y - 0.02]), -1.85, 1.85)),
        cap,
        back(cap),
        cap.clone().translate(-3.7, 0, 0),
        back(cap).translate(-3.7, 0, 0),
        // 받치는 팔
        [-1, 1].map((s) => box(IR, 0.03, 0.03, 1.2, 0, 0, 0).rotateX(-0.32).translate(s * 1.8, 2.5, 0.66)),
        box(IR, 3.7, 0.03, 0.03, 0, ey, ez - 0.02),
      ).translate(0, -0.14, 0); // 간판 글자를 가리지 않게
    },
  },
  sign: {
    n: 56,
    tint: true,
    model: 'signframe', // 글씨판은 남기고 테와 등만 덧그린다
    mat: () => surf(new THREE.MeshStandardMaterial({ vertexColors: true, map: signTex() }), 'sign'),
    geo: (core) => {
      const g = finish(
          join(
            cbox('#ffffff', 3.3, 0.55, 0.12, 0.02, 0, 3.12, 0.26),
            core ? [] : [-1, 1].map((s) => box(BRASS, 3.2, 0.014, 0.012, 0, 3.12 + s * 0.235, 0.322)),
            // 간판을 비추는 굽은 등
            core ? [] : [-1.05, 0, 1.05].flatMap((x) => [
              fold(IR, [[0.76, 3.62], [0.7, 3.7], [0.52, 3.72], [0.3, 3.56]], x - 0.012, x + 0.012),
              paint(new THREE.ConeGeometry(0.085, 0.13, 7, 1, true).rotateX(0.5).translate(x, 3.6, 0.72), IR),
            ]),
          ),
          MATS,
          { floor: false, ao: 0.4 },
        ),
        n = g.attributes.position.count,
        q = new THREE.PlaneGeometry(3.24, 0.54).translate(0, 3.12, 0.3215).toNonIndexed();
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
      q.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 6 }, () => [1, 1, 1, 0.5]).flat(), 4));
      return mergeGeometries([g, q]);
    },
  },
  // 벽에서 튀어나온 세로 네온 간판. 관은 uv.x 를 -1 로 적어 셰이더가 알아본다
  blade: {
    n: 5,
    tint: true,
    mat: () => surf(new THREE.MeshStandardMaterial({ vertexColors: true, map: signTex(true) }), 'neon'),
    geo: () => {
      const put = (g, u) => {
          const n = g.attributes.position.count;
          g.setAttribute('uv', new THREE.Float32BufferAttribute(u || new Float32Array(n * 2), 2));
          g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 1, 1, 0.5]).flat(), 4));
          return g;
        },
        frame = join(cbox('#fff', 0.16, 4.3, 0.95, 0.03, 0, 6.6, 0.85), [-1.6, 1.6].map((y) => box('#fff', 0.05, 0.05, 0.4, 0, 6.6 + y, 0.2))),
        tubes = join([-1, 1].flatMap((s) => [[4.1, 0.03, 0, -0.42], [4.1, 0.03, 0, 0.42], [0.03, 0.87, 2.05, 0], [0.03, 0.87, -2.05, 0]].map(([h, d, y, z]) => box('#fff', 0.03, h, d, s * 0.095, 6.6 + y, 0.85 + z)))),
        faces = [-1, 1].map((s) => new THREE.PlaneGeometry(0.78, 3.9).rotateY((s * PI) / 2).translate(s * 0.084, 6.6, 0.85).toNonIndexed());
      return mergeGeometries([put(frame), put(tubes, new Float32Array(tubes.attributes.position.count * 2).fill(-1)), ...faces.map((g) => put(g, g.attributes.uv.array))]);
    },
  },
  // 주택 현관: 돌계단, 쇠 난간, 문과 위쪽 살창, 처마돌
  stoop: {
    n: 7,
    geo: () =>
      join(
        [0, 1, 2, 3].map((i) => box(STONE, 1.9, 0.2, 1.75 - i * 0.42, 0, 0.1 + i * 0.2, (1.75 - i * 0.42) / 2)),
        [-0.98, 0.98].map((x) => cbox(STONE, 0.22, 1.05, 0.3, 0.03, x, 0.52, 1.6)),
        [-0.98, 0.98].flatMap((x) => [
          box(IR, 0.05, 0.05, 1.5, 0, 0, 0).rotateX(0.46).translate(x, 1.42, 0.85),
          [0.25, 0.65, 1.05, 1.45].map((z) => box(IR, 0.03, 0.72, 0.03, x, 1.1 + (1.5 - z) * 0.45, z)),
        ]),
        box('#3a2a22', 1.05, 2.15, 0.08, 0, 1.88, 0.08),
        [-0.24, 0.24].flatMap((x) => [cbox('#4a3429', 0.34, 0.8, 0.04, 0.02, x, 1.45, 0.13), cbox('#4a3429', 0.34, 0.8, 0.04, 0.02, x, 2.4, 0.13)]),
        orb(BRASS, 0.045, 0.42, 1.85, 0.16),
        box(GL, 1.05, 0.42, 0.05, 0, 3.2, 0.07),
        [-0.64, 0.64].map((x) => cbox(CREAM, 0.24, 2.85, 0.2, 0.03, x, 2.22, 0.1)),
        cbox(CREAM, 1.75, 0.26, 0.42, 0.04, 0, 3.72, 0.18),
        cbox(CREAM, 1.5, 0.14, 0.3, 0.03, 0, 3.53, 0.12),
      ),
  },
  // 옥상 모서리에 웅크린 석상
  gargoyle: {
    n: 7,
    geo: () => {
      const c = '#4a4744',
        wing = (s) => {
          const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0.18, 1.15, -0.2, 1.05, 2.1, -0.75, 0.95, 1.25, -0.85, 0.18, 1.15, -0.2, 0.95, 1.25, -0.85, 0.7, 0.75, -0.7, 0.18, 1.15, -0.2, 0.7, 0.75, -0.7, 0.2, 0.5, -0.5].map((v, i) => (i % 3 ? v : v * s)), 3)),
            b = g.clone(),
            p = b.attributes.position.array;
          for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]];
          for (const q of [g, b]) q.computeVertexNormals();
          return [paint(g, c), paint(b, c)];
        };
      return join(
        box(c, 1.1, 0.35, 1.3, 0, 0.17, -0.1),
        orb(c, 0.42, 0, 0.85, -0.12, 0.85, 1.05, 1.1, 9, 6),
        orb(c, 0.24, 0, 1.33, 0.38, 0.85, 0.95, 1.2, 8, 6),
        cbox(c, 0.2, 0.14, 0.26, 0.03, 0, 1.24, 0.66),
        [-1, 1].flatMap((s) => [
          paint(new THREE.ConeGeometry(0.06, 0.4, 5).rotateX(-0.5).rotateZ(-s * 0.35).translate(s * 0.15, 1.66, 0.24), c),
          orb(c, 0.26, s * 0.34, 0.58, 0.08, 0.7, 1.1, 1.5, 7, 5),
          cyl(c, 0.08, 0.11, 0.72, s * 0.24, 0.68, 0.46, 6),
          box(c, 0.2, 0.1, 0.34, s * 0.24, 0.38, 0.55),
          wing(s),
        ]),
      ).scale(1.35, 1.35, 1.35);
    },
  },
  // 건물을 두르는 띠: 세 겹으로 턱이 진다
  band: { n: 40, tint: true, geo: () => join(box('#ffffff', 0.978, 0.4, 0.978, 0, -0.3, 0), box('#ffffff', 0.99, 0.3, 0.99, 0, 0.05, 0), box('#ffffff', 1, 0.32, 1, 0, 0.34, 0)) },
  balcony: {
    n: 40,
    geo: () =>
      join(
        cbox(CONC, 3, 0.14, 1.15, 0.02, 0, 0, 0.57),
        cbox(CONC, 2.86, 0.08, 1.0, 0.02, 0, -0.1, 0.5),
        [-1, 1].map((s) => cbox(CONC, 0.16, 0.26, 0.5, 0.04, s * 1.1, -0.22, 0.25)),
        Array.from({ length: 17 }, (_, i) => rod(IR, 0.011, 0.9, -1.4 + i * 0.175, 0.54, 1.08, 3)),
        [-1, 1].flatMap((s) => [
          [0.2, 0.42, 0.64, 0.86].map((z) => rod(IR, 0.011, 0.9, s * 1.42, 0.54, z, 3)),
          box(IR, 0.05, 1.02, 0.05, s * 1.42, 0.55, 1.08),
          box(IR, 0.055, 0.04, 1.08, s * 1.42, 1.02, 0.55),
          box(IR, 0.03, 0.025, 1.08, s * 1.42, 0.16, 0.55),
        ]),
        cbox(IR, 2.9, 0.045, 0.07, 0.012, 0, 1.03, 1.08),
        box(IR, 2.84, 0.025, 0.03, 0, 0.16, 1.08),
        // 난간에 건 화분
        box('#8a5a44', 0.7, 0.18, 0.18, -0.85, 0.82, 1.2),
        Array.from({ length: 7 }, (_, i) => orb(['#5f8f57', '#47733f', '#c96a72'][i % 3], i % 3 === 2 ? 0.05 : 0.11, -1.14 + i * 0.097, 0.95 + (i % 2) * 0.04, 1.2 + (i % 3) * 0.03, 1, 0.9, 1, 5, 3)),
        // 작은 원탁
        cyl('#d6d4d0', 0.26, 0.26, 0.025, 0.85, 0.7, 0.52, 14),
        rod('#d6d4d0', 0.018, 0.62, 0.85, 0.38, 0.52, 5),
        cyl('#d6d4d0', 0.15, 0.03, 0.03, 0.85, 0.085, 0.52, 10),
      ),
  },
  // 벽에 붙은 비상계단 한 층. 여러 층을 쌓아 쓴다
  escape: {
    n: 22,
    geo: () =>
      join(
        box(IR, 3, 0.03, 0.5, 0, 0, 0.33),
        box(IR, 1.55, 0.03, 0.5, 0.72, 0, 0.83),
        [0.5, 0.98].map((y) => box(IR, 3, 0.035, 0.04, 0, y, 1.08)),
        [-1.48, 1.48].flatMap((x) => [box(IR, 0.04, 1, 0.04, x, 0.49, 1.08), box(IR, 0.035, 0.035, 1.06, x, 0.98, 0.55)]),
        [0.64, 1.04].map((z) => box(IR, 0.15, 4.65, 0.022, 0, 0, 0).rotateZ(0.54).translate(0.05, 2, z)),
        Array.from({ length: 15 }, (_, i) => box(IR, 0.2, 0.022, 0.4, 1.13 - i * 0.15, 0.2 + i * 0.25, 0.84)),
      ),
  },
  ac: {
    n: 44,
    geo: () =>
      join(
        cbox('#d6d4d0', 0.82, 0.56, 0.32, 0.02, 0, 0, 0.23),
        paint(new THREE.CircleGeometry(0.225, 14).translate(-0.13, 0, 0.392), '#3a3c44'),
        // 날개와 앞 그릴
        [0, 1, 2].map((i) => paint(new THREE.CircleGeometry(0.2, 3, (i * PI * 2) / 3, 1.2).translate(-0.13, 0, 0.394), '#8f949d')),
        [0.075, 0.15, 0.225].map((r) => paint(new THREE.RingGeometry(r - 0.006, r + 0.006, 12, 1).translate(-0.13, 0, 0.402), '#d6d4d0')),
        [0, 1].map((i) => flat('#d6d4d0', 0.45, 0.012, 0, 0, 0).rotateZ((i * PI) / 2 + 0.4).translate(-0.13, 0, 0.401)),
        Array.from({ length: 7 }, (_, i) => flat('#3a3c44', 0.18, 0.018, 0.27, -0.17 + i * 0.055, 0.392)),
        flat('#5d606a', 0.1, 0.03, 0.27, 0.215, 0.392),
        [-0.3, 0.3].flatMap((x) => [box(IR, 0.035, 0.035, 0.42, x, -0.3, 0.21), box(IR, 0.03, 0.03, 0.42, 0, 0, 0).rotateX(-0.62).translate(x, -0.42, 0.17)]),
        rod('#f1e9d8', 0.02, 0.55, 0.36, -0.5, 0.06, 5),
        rod('#7a7680', 0.012, 0.4, 0.31, -0.42, 0.06, 4),
      ),
  },
  pipe: {
    n: 10,
    // 세로로 늘려 쓰므로 이음 고리는 아주 얇게 만든다
    geo: () => join(hoop('#7a7680', 0.06, 1, 0.5, 8, 0.1), [0.02, 0.26, 0.5, 0.74, 0.98].map((y) => [hoop('#55525c', 0.074, 0.005, y, 8, 0.1), box('#55525c', 0.16, 0.002, 0.03, 0, y, 0.03)])),
  },
  tank: {
    n: 4,
    solid: [1.35, 4.1],
    geo: () =>
      join(
        [0, 1, 2, 3].map((i) => box(IR, 0.12, 1.7, 0.12, i & 1 ? 0.85 : -0.85, 0.85, i & 2 ? 0.85 : -0.85)),
        [0, 1, 2, 3].map((i) =>
          box(IR, 2.4, 0.05, 0.05, 0, 0, 0)
            .rotateZ(0.75)
            .translate(0, 0.85, 0.86)
            .rotateY((i * PI) / 2),
        ),
        Array.from({ length: 22 }, (_, i) => box(i % 2 ? '#8a6349' : '#7a5540', 0.35, 1.9, 0.08, 0, 2.65, 1.2).rotateY((i / 22) * PI * 2)),
        [1.85, 2.25, 2.7, 3.2, 3.5].map((y) => hoop('#4a4048', 1.262, 0.05, y, 22)),
        Array.from({ length: 8 }, (_, i) => box(IR, 0.4, 0.025, 0.025, 1.36, 1.75 + i * 0.26, 0)),
        [-0.2, 0.2].map((z) => box(IR, 0.03, 2.2, 0.03, 1.4, 2.65, z)),
        turn(
          '#5a4a4a',
          [
            [3.58, 1.38],
            [4.25, 0.12],
            [4.32, 0],
          ],
          1,
          1,
          22,
        ),
        cyl(IR, 0.06, 0.06, 1.7, 0.3, 0.85, 0.3, 8),
      ),
  },
  hvac: {
    n: 8,
    solid: [1.05, 1.35],
    geo: () =>
      join(
        cbox('#b9b7b5', 2, 1.2, 1.6, 0.03, 0, 0.72, 0),
        box(IR, 2.05, 0.1, 1.65, 0, 0.06, 0),
        [-0.48, 0.48].flatMap((x) => [
          cyl('#3b3d46', 0.4, 0.4, 0.08, x, 1.35, 0, 20),
          [0, 1, 2, 3].map((i) =>
            box('#777a84', 0.74, 0.02, 0.09, 0, 0, 0)
              .rotateY((i * PI) / 4)
              .translate(x, 1.4, 0),
          ),
        ]),
        Array.from({ length: 7 }, (_, i) => box('#8d8b8a', 1.7, 0.05, 0.03, 0, 0.32 + i * 0.12, 0.81)),
        cbox('#a5a3a2', 0.5, 0.5, 1.5, 0.03, 1.2, 0.5, 0),
      ),
  },
  vent: {
    n: 10,
    geo: () =>
      join(
        cyl(ST, 0.16, 0.16, 0.7, 0, 0.35, 0, 12),
        turn(
          ST,
          [
            [0.68, 0.2],
            [0.76, 0.27],
            [0.92, 0.27],
            [1.0, 0.14],
            [1.02, 0],
          ],
          1,
          1,
          14,
        ),
        Array.from({ length: 10 }, (_, i) => box('#6a6e78', 0.03, 0.16, 0.06, 0, 0.84, 0.265).rotateY((i / 10) * PI * 2)),
      ),
  },
  mast: {
    n: 3,
    geo: () =>
      join(
        cyl(ST, 0.06, 0.03, 7, 0, 3.5, 0, 8),
        [2.5, 4, 5.4].map((y, i) => box(ST, 1.6 - i * 0.4, 0.04, 0.04, 0, y, 0)),
        [-0.6, -0.3, 0.3, 0.6].map((x) => cyl(ST, 0.012, 0.012, 0.6, x, 2.5, 0, 5)),
        orb('#ff4a3a', 0.08, 0, 7.05, 0),
        paint(new THREE.SphereGeometry(0.55, 16, 8, 0, PI * 2, 0, 1.0).rotateX(PI / 2.4).translate(0.3, 1.6, 0.5), '#dcd9d4'),
      ),
  },
  solar: {
    n: 8,
    geo: () =>
      join(
        box('#1d2c55', 1.9, 0.05, 1.1, 0, 0, 0).rotateX(0.42).translate(0, 0.55, 0),
        [-0.63, 0, 0.63].map((x) => box('#c9ccd4', 0.02, 0.055, 1.1, 0, 0, 0).rotateX(0.42).translate(x, 0.552, 0)),
        box('#c9ccd4', 1.9, 0.055, 0.02, 0, 0.552, 0),
        [-0.8, 0.8].map((x) => box(ST, 0.05, 0.8, 0.05, x, 0.4, -0.42)),
      ),
  },
  // 공원 가운데 기념 기둥: 계단 받침, 처마돌, 청동판, 둥근 기둥, 꼭대기의 하트
  garden: {
    n: 0.2,
    geo: () => {
      const heart = new THREE.Shape().moveTo(0, -1.15).bezierCurveTo(-0.5, -0.65, -1.35, -0.1, -1.35, 0.5).bezierCurveTo(-1.35, 1.25, -0.4, 1.4, 0, 0.72).bezierCurveTo(0.4, 1.4, 1.35, 1.25, 1.35, 0.5).bezierCurveTo(1.35, -0.1, 0.5, -0.65, 0, -1.15);
      return join(
        rbox(STONE, 7.9, 0.34, 7.9, 0.05, 0, 0.17, 0),
        rbox(STONE, 7.45, 0.3, 7.45, 0.05, 0, 0.45, 0),
        rbox(STONE, 7.2, 0.16, 7.2, 0.05, 0, 2.78, 0),
        rbox(STONE, 7.5, 0.26, 7.5, 0.07, 0, 3.08, 0),
        [0, 1, 2, 3].flatMap((i) =>
          [
            rbox('#5a4028', 3, 1.3, 0.1, 0.03, 0, 1.68, 3.52),
            rbox('#7d5c34', 2.76, 1.06, 0.12, 0.03, 0, 1.68, 3.53),
            [0, 1, 2].map((k) => box('#4a3420', 2.1 - k * 0.35, 0.09, 0.02, 0, 1.95 - k * 0.24, 3.6)),
            rbox(STONE, 0.5, 2.2, 0.16, 0.03, -3.1, 1.6, 3.5),
            rbox(STONE, 0.5, 2.2, 0.16, 0.03, 3.1, 1.6, 3.5),
          ].flat().map((g) => g.rotateY((i * PI) / 2)),
        ),
        turn(STONE, [[3.2, 1.35], [3.45, 1.35], [3.5, 1.2], [3.62, 1.24], [3.72, 1.05], [3.85, 0.88], [4.2, 0.84], [16, 0.78], [28.2, 0.68], [28.4, 0.78], [28.55, 0.72], [28.9, 1.05], [29.15, 1.2], [29.35, 1.2], [29.4, 0]], 1, 1, 24),
        Array.from({ length: 12 }, (_, i) => cyl('#9d968c', 0.075, 0.06, 23.5, 0, 16.2, 0.77, 5).rotateY((i / 12) * PI * 2)),
        [9, 22].map((y) => ringG('#7d5c34', 0.86, 0.06, 0, y, 0)),
        paint(new THREE.ExtrudeGeometry(heart, { depth: 0.36, bevelSize: 0.12, bevelThickness: 0.14, bevelSegments: 3, curveSegments: 12 }).translate(0, 30.75, -0.18), '#b98a3e'),
      );
    },
  },
  hedge: { n: 0.4, tint: true, mat: () => leafMaterial(), geo: () => crown(120, 0.42, [1.8, 0.34, 0.52], 0.86) },
  skylight: {
    n: 4,
    solid: [1.3, 0.9],
    geo: () =>
      join(
        cbox(CONC, 2.5, 0.4, 1.8, 0.03, 0, 0.2, 0),
        paint(
          new THREE.CylinderGeometry(0, 1.55, 0.5, 4, 1)
            .rotateY(PI / 4)
            .scale(1.05, 1, 0.75)
            .translate(0, 0.65, 0),
          '#4a668c',
        ),
      ),
  },
};
const AWN = ['#5a231f', '#1d3a37', '#5e4722', '#232f49', '#3f2434', '#2b3d2a', '#4a453e'],
  SIGNC = ['#14161c', '#3a1512', '#11282a', '#4a3110', '#161d3a', '#2a2622', '#2c1731'],
  NEON = ['#ff3b2a', '#ff8a2a', '#2ad4c8', '#ff3f86', '#ffc04a', '#58a6ff'];
const FACE = [
  [0, 1, 0],
  [1, 0, PI / 2],
  [0, -1, PI],
  [-1, 0, -PI / 2],
]; // 바깥 방향과 회전
const plans = [],
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _p = V(),
  _s = V(),
  _c = new THREE.Color();

// 블록마다 붙일 물건을 정한다. 난수는 자리로 결정돼 모든 참가자가 같은 도시를 본다. 큰 옥상 설비는 충돌도 등록
export function planCity() {
  for (let i = -N; i <= N; i++)
    for (let j = -N; j <= N; j++) {
      const id = (i + N) * SIDE + j + N,
        L = (plans[id] = []);
      let k = 300;
      const R = () => h01(i, j, k++),
        put = (t, x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1, col) => L.push([t, x, y, z, yaw, sx, sy, sz, col]);
      if (parks.has(id)) {
        put('garden', i * 44, 0.14, j * 44);
        for (const a of [-11, 11]) put('hedge', i * 44 + a, 0, j * 44 - a, 0, 1, 1, 1, '#34452b');
      }
      for (const [x, z, w, d, y0, h, color, win] of blocks[id]) {
        if (!win) continue;
        const kind = styleOf(x, z),
          low = y0 === 0,
          top = y0 + h,
          D = kindAt(x, z),
          house = D === 1 && h < 18,
          shops = D === 1 ? !house && h01(Math.round(x), Math.round(z), 703) < 0.4 : D !== 3,
          covered = blocks[id].some((q) => q[4] === top && q[0] === x && q[1] === z && q[2] > 5);
        FACE.forEach(([fx, fz, yaw]) => {
          const from = L.length;
          const len = fx ? d : w,
            n = Math.round(len / 4),
            st = len / n,
            ox = x + (fx * w) / 2,
            oz = z + (fz * d) / 2;
          const street = fx ? Math.abs(ox - i * 44) > 13.5 : Math.abs(oz - j * 44) > 13.5;
          if (!street) return;
          for (let a = 0; a < n; a++) {
            const t = (a + 0.5) * st - len / 2,
              px = ox + (fx ? 0 : t),
              pz = oz + (fx ? t : 0);
            if (low && house && !(a & 1) && d !== w) put('stoop', px, 0.12, pz, yaw);
            if (low && shops) {
              put('shop', px, 0.12, pz, yaw, st / 4);
              if (h01(Math.round(px * 3), Math.round(pz * 3), 700) < 0.62) put('shutter', px, 0.12, pz, yaw, st / 4);
              const c = (R() * 7) | 0;
              if (R() < 0.62) put('awning', px, 0.12, pz, yaw, st / 4, 1, 1, AWN[c]);
              put('sign', px, 0.12, pz, yaw, st / 4, 1, 1, SIGNC[(c + ((R() * 3) | 0)) % 7]);
            }
            for (let f = low ? 1 : 0; f < Math.min(h / 4, 11); f++) {
              const r = R();
              if (kind < 2 && r < 0.1) put('balcony', px, y0 + f * 4 + 0.5, pz, yaw, (st / 4) * 1.05);
              else if (low && shops && f === 1 && r > (D === 2 ? 0.6 : 0.74)) put('blade', px + (fx ? 0 : 1.95), 0.3, pz + (fx ? 1.95 : 0), yaw, 1, 1, 1, NEON[(h01(Math.round(px * 3), Math.round(pz * 3), 701) * 6) | 0]);
              else if (kind < 3 && r > 0.93) put('ac', px + (fx ? 0 : 0.9), y0 + f * 4 + 0.45, pz + (fx ? 0.9 : 0), yaw);
            }
          }
          // 비상계단: 발코니나 네온 간판이 없는 칸을 골라 층마다 쌓는다
          if (kind < 3 && h >= 12 && h01(Math.round(ox * 3), Math.round(oz * 3), 705) < 0.2)
            for (let a = 1; a < n - 1; a++) {
              const t = (a + 0.5) * st - len / 2,
                px = ox + (fx ? 0 : t),
                pz = oz + (fx ? t : 0);
              if (L.slice(from).some((q) => /balcony|blade|ac$/.test(q[0]) && Math.hypot(q[1] - px, q[3] - pz) < 2.6)) continue;
              for (let f = low ? 1 : 0; f < Math.min(Math.floor(h / 4), 9); f++) put('escape', px, y0 + f * 4 + 0.5, pz, yaw);
              break;
            }
          if (low && kind < 3 && R() < 0.5) {
            const t = len / 2 - 0.35;
            put('pipe', ox + (fx ? 0 : t), 0.1, oz + (fx ? t : 0), yaw, 1, h - 1, 1);
          }
        });
        if (kind < 3) {
          put('band', x, y0 + (low ? 4.05 : 0.1), z, 0, w + 0.5, 0.32, d + 0.5, '#7f766c');
          put('band', x, top - 1.5, z, 0, w + 0.7, 0.3, d + 0.7, '#7f766c');
          if (h > 20 && low && D !== 3) for (const a of [-1, 1]) for (const b of [-1, 1]) if (h01(Math.round(x + a * 5), Math.round(z + b * 5), 702) < 0.42) put('gargoyle', x + a * (w / 2 - 0.3), top - (covered ? -2.3 : 0), z + b * (d / 2 - 0.3), Math.atan2(a, b));
          if (h > 24) put('band', x, y0 + Math.round(h / 8) * 4, z, 0, w + 0.36, 0.22, d + 0.36, '#746b62');
        }
        if (covered || h < 12) continue;
        const big = Math.min(w, d); // 옥상
        const roof = (t, a, b, yaw = 0) => {
          const X = x + (a * (w - 3)) / 2,
            Z = z + (b * (d - 3)) / 2,
            q = T[t].solid;
          if (!i && !j && q) return;
          put(t, X, top, Z, yaw);
          if (q) cells[id].push({ x0: X - q[0], x1: X + q[0], z0: Z - q[0], z1: Z + q[0], y0: top, y1: top + q[1], hook: false });
        };
        const r = R();
        if (r < 0.32) roof('tank', 0.62, -0.62);
        else if (r < 0.55) roof('mast', 0.7, -0.7);
        else if (big > 20 && r < 0.75) roof('skylight', 0.5, -0.5);
        if (R() < 0.6) roof('hvac', -0.6, -0.62);
        if (big > 20 && R() < 0.6) roof('hvac', -0.6, 0.1);
        for (let v = 0; v < 2; v++) if (R() < 0.7) roof('vent', 0.2 + v * 0.5, 0.72);
        if (R() < 0.3) for (let v = 0; v < 3; v++) roof('solar', -0.75 + v * 0.3, 0.8);
      }
    }
}
let pool;
export function initDetail() {
  const mat = surf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }), 'shop'),
    build = (k, core) => {
      const g = T[k].geo(core);
      return T[k].mat ? g : finish(g, MATS, { floor: false, ao: k === 'garden' ? 0 : 0.8, cell: k === 'shop' && !core ? 0.09 : 0 });
    };
  for (const k in T) {
    const t = T[k],
      m = new THREE.InstancedMesh(build(k), t.mat?.() ?? mat, t.n * 25);
    m.receiveShadow = true;
    m.castShadow = /awning|balcony|tank|hvac|garden|hedge|gargoyle|escape/.test(k);
    if (t.tint) m.setColorAt(0, _c.set('#fff'));
    scene.add(m);
    t.slots = new Slots(m);
  }
  dress(Object.keys(T).map((k) => [T[k].slots.mesh, T[k].model ?? k, 0, T[k].model && build(k, true)]));
  pool = new BlockPool(
    2,
    (b) => {
      b.items = [];
      for (const [k, x, y, z, yaw, sx, sy, sz, col] of plans[(b.i + N) * SIDE + b.j + N]) {
        const t = T[k],
          n = t.slots.take();
        if (n < 0) continue;
        b.items.push([t, n]);
        t.slots.set(n, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.set(sx, sy, sz)));
        if (t.tint) {
          t.slots.tint(n, _c.set(col));
        }
      }
    },
    (b) => b.items.forEach(([t, n]) => t.slots.give(n)),
  );
}
// 늦은 밤에는 상가 셔터가 내려온다. 간판 불은 셰이더가 해를 보고 켠다
export function detailNight(k, h) {
  T.shutter.slots.mesh.visible = h >= 22 || h < 7;
}
export const updateDetail = () => pool.update(S.p.x, S.p.z, 1);
export const detailTypes = T,
  detailPlans = plans;
