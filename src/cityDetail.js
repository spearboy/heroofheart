// 건물 세부: 1층 상가, 차양, 발코니, 실외기, 층 띠, 옥상 설비. 주인공 주변 블록에만 인스턴싱으로 붙인다
import * as THREE from 'three';
import { HH, PI, S, UP, V, clamp } from './core.js';
import { LAMPC, N, SIDE, alleys, blocks, cells, h01, kindAt, land, parks, styleOf, wet } from './city.js';
import { gfx, onGfx, scene } from './view.js';
import { U, cbox, crown, finish, leafMaterial, surf } from './surface.js';
import { line } from './letters.js';
import { BlockPool, Slots } from './pool.js';
import { dress } from './models.js';
import { box, rbox, cyl, orb, ringG, turn, join, paint } from './geo.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const IR = '#33353f',
  GL = '#27324a',
  CONC = '#6e6866',
  ST = '#8f949d',
  STONE = '#746d65',
  CREAM = '#7d746a',
  BRASS = '#96793c',
  TAR = '#23242a',
  LAMP = '#ffd9a0', // 밤에 켜지는 전구와 등 유리
  // 색마다 [거칠기, 종류(1 금속, 3 밤에 빛남), 구석 그늘]. 진열창은 셰이더가 색으로 알아보므로 그늘을 넣지 않는다
  MATS = {
    [TAR]: [0.8], '#9a9a9c': [0.42, 1], '#b0aeac': [0.38, 1], '#7d7f86': [0.45, 1], '#4c5a55': [0.5], '#566660': [0.48], '#5a4638': [0.85, 2], '#6b523c': [0.85, 2], '#7a5f45': [0.82, 2], '#6b4a3c': [0.6, 1], '#8a8478': [0.95], '#ff8a3a': [0.9, 3, 0],
    [GL]: [0.07, 0, 0], [IR]: [0.42], [CONC]: [0.88], [ST]: [0.36, 1], [STONE]: [0.8], [CREAM]: [0.7], [BRASS]: [0.25, 1], '#2c2a33': [0.4], '#3b3844': [0.38], '#8b8f98': [0.55], '#5d606a': [0.45, 1], '#e8dcc2': [0.8], '#f1e9d8': [0.85],
    '#d6d4d0': [0.45], '#3a3c44': [0.6], '#4c4a4e': [0.5], '#3a2c1c': [0.3, 3], '#7a7680': [0.4, 1], '#55525c': [0.45, 1], '#8a6349': [0.8, 2], '#7a5540': [0.8, 2], '#b9b7b5': [0.5], '#1d2c55': [0.12], '#4a668c': [0.1], '#7d5c34': [0.35, 1], '#b98a3e': [0.28, 1], '#8a5a44': [0.75], [LAMP]: [0.3, 3, 0], '#9aa7a2': [0.5], '#74807b': [0.55], '#23232b': [0.5], '#0b0b0e': [0.8, 0, 0], '#1b1c20': [0.33], '#22242a': [0.36],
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
// 그 자리의 가게 이름 번호. 셰이더(surface.js 의 nameAt)와 같은 셈이다: 가로 간판, 세로 간판, 가게 안이 모두 이것으로 정해진다
export const nameAt = (x, z) => {
  let h = Math.imul(Math.round(x * 12), 374761393) ^ Math.imul(Math.round(z * 12), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) % 18;
};
// 큰 옥상 간판에 쓰는 이름
const BIGS = '그믐호텔 한밤은행 까마귀증권 하르트전력 부두해운 은하백화점 새벽일보 흑마보험 잿빛방송 별빛극장 막차운수 유리눈제약 쇠사슬중공업 외상금고 밤샘택배 붉은관 안개맥주 장물금융'.split(' ');
// up: 세로 간판용. 글자를 바로 세워 위에서 아래로 쌓는다. 가로 여섯 칸, 칸마다 세 이름. up 이 2 면 큰 옥상 간판용으로 칸을 따라 눕혀 쓴다
const signTex = (up, names = NAMES) => {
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
  names.forEach((t, i) => {
    g.fillStyle = ['#f00', '#0f0', '#00f'][i % 3];
    const at = (((i / 3) | 0) + 0.5) * (512 / 6);
    if (up === 2) {
      g.setTransform(0, 1, -1, 0, at, 256); // 시계 방향으로 90도 돌려 읽는 방향이 아래로 가게
      put(t, 0, 0, Math.min(0.74, 470 / line(t, 16).w));
      g.setTransform(1, 0, 0, 1, 0, 0);
    } else if (up) [...t].forEach((q, j) => put(q, at, (j + 0.5) * (512 / t.length), Math.min(0.68, 440 / t.length / 100)));
    else put(t, 256, 512 - at, Math.min(0.5, 440 / line(t, 16).w));
  });
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  return t;
};
// 네온 간판의 조각: 글씨 면은 uv 를 그대로, 관은 uv.x 를 -1 로 적어 셰이더가 알아보게 하고 나머지는 0
const neon = (g, u) => {
  const n = g.attributes.position.count;
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u || new Float32Array(n * 2), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [1, 1, 1, 0.5]).flat(), 4));
  return g;
};
// 옥상의 큰 네온 간판: 다리와 뒤 버팀대, 판, 테두리 관, 글씨 면. 폭 14.4m 를 기준으로 만들고 통째로 늘이고 줄여 쓴다
const bigGeo = () => {
  const W = 14.4,
    H = 2.8,
    Y = 1.3,
    frame = join(cbox('#fff', W, H, 0.3, 0.04, 0, Y + H / 2, 0), [-5.8, -1.95, 1.95, 5.8].flatMap((x) => [box('#fff', 0.14, Y, 0.14, x, Y / 2, 0), box('#fff', 0.1, 3.3, 0.1, 0, 0, 0).rotateX(0.42).translate(x, 1.5, -0.78)])),
    tubes = join([[W - 0.3, 0.06, 0, H / 2 - 0.15], [W - 0.3, 0.06, 0, 0.15 - H / 2], [0.06, H - 0.3, W / 2 - 0.15, 0], [0.06, H - 0.3, 0.15 - W / 2, 0]].map(([w, h, x, y]) => box('#fff', w, h, 0.06, x, Y + H / 2 + y, 0.17))),
    face = new THREE.PlaneGeometry(W - 0.8, H - 0.53).translate(0, Y + H / 2, 0.156).toNonIndexed(),
    uv = face.attributes.uv.array;
  for (let i = 0; i < uv.length; i += 2) [uv[i], uv[i + 1]] = [uv[i + 1], 1 - uv[i]]; // 그림의 칸은 세로로 길다
  return mergeGeometries([neon(frame), neon(tubes, new Float32Array(tubes.attributes.position.count * 2).fill(-1)), neon(face, uv)]);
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
    tint: true,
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
    n: 11,
    tint: true,
    mat: () => surf(new THREE.MeshStandardMaterial({ vertexColors: true, map: signTex(true) }), 'neon'),
    geo: () => {
      const frame = join(cbox('#fff', 0.16, 4.3, 0.95, 0.03, 0, 6.6, 0.85), [-1.6, 1.6].map((y) => box('#fff', 0.05, 0.05, 0.4, 0, 6.6 + y, 0.2))),
        tubes = join([-1, 1].flatMap((s) => [[4.1, 0.03, 0, -0.42], [4.1, 0.03, 0, 0.42], [0.03, 0.87, 2.05, 0], [0.03, 0.87, -2.05, 0]].map(([h, d, y, z]) => box('#fff', 0.03, h, d, s * 0.095, 6.6 + y, 0.85 + z)))),
        faces = [-1, 1].map((s) => new THREE.PlaneGeometry(0.78, 3.9).rotateY((s * PI) / 2).translate(s * 0.084, 6.6, 0.85).toNonIndexed());
      return mergeGeometries([neon(frame), neon(tubes, new Float32Array(tubes.attributes.position.count * 2).fill(-1)), ...faces.map((g) => neon(g, g.attributes.uv.array))]);
    },
  },
  // 주택 현관: 돌계단, 쇠 난간, 문과 위쪽 살창, 처마돌
  stoop: {
    n: 12,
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
    n: 0.28,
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
  hedge: { n: 0.56, tint: true, mat: () => leafMaterial(), geo: () => crown(120, 0.42, [1.8, 0.34, 0.52], 0.86) },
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
  // 옥상 작업등: 받침, 기둥, 아래를 보는 등갓과 유리. 빛은 셰이더(surface.js 의 roofLamp)가 지붕에 그린다
  rooflamp: {
    n: 4,
    geo: () =>
      join(
        cbox(CONC, 0.46, 0.14, 0.46, 0.02, 0, 0.07, 0),
        rod(ST, 0.032, 2.25, 0, 1.26, 0, 6),
        box(ST, 0.045, 0.045, 0.36, 0, 2.36, 0.15),
        cbox(IR, 0.36, 0.26, 0.15, 0.02, 0, 0, 0).rotateX(0.75).translate(0, 2.3, 0.36),
        flat(LAMP, 0.3, 0.2, 0, 0, 0.078).rotateX(0.75).translate(0, 2.3, 0.36),
      ),
  },
  // 옥상 계단실: 벽은 city.js 의 building 이 세운 상자(3 x 2.4 x 2.5m)다. 처마와 방수 밑단, 철문과 벽등, 통풍창, 옆 사다리를 덧댄다
  stairhead: {
    n: 2.4,
    far: 85,
    geo: () =>
      join(
        cbox(CONC, 3.5, 0.16, 2.95, 0.03, 0, 2.57, 0.04),
        box(IR, 3.54, 0.035, 2.99, 0, 2.5, 0.04),
        box(TAR, 3.06, 0.22, 2.46, 0, 0.11, 0),
        box('#4c5a55', 0.94, 2.02, 0.05, 0.6, 1.12, 1.215),
        [0.52, 1.14, 1.76].map((y) => cbox('#566660', 0.72, 0.48, 0.03, 0.012, 0.6, y, 1.245)),
        [0.08, 1.12].map((x) => box(IR, 0.1, 2.14, 0.12, x, 1.13, 1.23)),
        box(IR, 1.14, 0.1, 0.12, 0.6, 2.19, 1.23),
        rod(ST, 0.014, 0.3, 0.24, 1.14, 1.3, 5),
        cbox(CONC, 1.4, 0.13, 0.55, 0.02, 0.6, 0.065, 1.44),
        // 문 위의 벽등과 갓
        cyl(LAMP, 0.05, 0.065, 0.12, 0.6, 2.33, 1.33, 8),
        cyl(IR, 0.15, 0.03, 0.07, 0.6, 2.42, 1.33, 10),
        // 통풍창
        box('#1c1d22', 0.86, 0.56, 0.03, -0.75, 1.78, 1.205),
        Array.from({ length: 5 }, (_, i) => box('#5d606a', 0.84, 0.012, 0.11, 0, 0, 0).rotateX(0.6).translate(-0.75, 1.56 + i * 0.11, 1.235)),
        [-1.19, -0.31].map((x) => box(IR, 0.05, 0.62, 0.09, x, 1.78, 1.225)),
        // 배전함과 전선관
        cbox('#7a7680', 0.34, 0.46, 0.13, 0.015, -0.95, 0.86, 1.26),
        rod('#55525c', 0.018, 0.64, -0.95, 0.3, 1.24, 4),
        // 지붕으로 오르는 사다리
        [-0.22, 0.22].map((z) => rod('#55525c', 0.022, 3.2, -1.68, 1.6, z, 5)),
        Array.from({ length: 10 }, (_, i) => rod('#55525c', 0.014, 0.44, 0, 0, 0, 4).rotateX(PI / 2).translate(-1.68, 0.3 + i * 0.3, 0)),
      ),
  },
  // 승강기 기계실: building 이 세운 상자(2.2 x 2.2 x 3.4m)에 네 면의 통풍창과 처마, 지붕 위 환풍통을 덧댄다
  liftroom: {
    n: 1.4,
    far: 85,
    geo: () =>
      join(
        cbox(CONC, 2.62, 0.16, 2.62, 0.03, 0, 3.47, 0),
        box(TAR, 2.26, 0.22, 2.26, 0, 0.11, 0),
        [0, 1, 2, 3].flatMap((i) =>
          [
            box('#1c1d22', 1.3, 0.96, 0.02, 0, 2.5, 1.105),
            Array.from({ length: 7 }, (_, k) => box('#5d606a', 1.28, 0.012, 0.13, 0, 0, 0).rotateX(0.6).translate(0, 2.1 + k * 0.135, 1.135)),
            [-0.68, 0.68].map((x) => box(IR, 0.07, 1.04, 0.1, x, 2.5, 1.13)),
            [1.99, 3.01].map((y) => box(IR, 1.43, 0.07, 0.1, 0, y, 1.13)),
          ]
            .flat()
            .map((g) => g.rotateY((i * PI) / 2)),
        ),
        box('#4c5a55', 0.8, 1.5, 0.05, 0.3, 0.95, 1.12),
        [-0.14, 0.74].map((x) => box(IR, 0.07, 1.58, 0.1, x, 0.96, 1.13)),
        box(IR, 0.95, 0.07, 0.1, 0.3, 1.73, 1.13),
        [-0.55, 0.5].map((x) => [cyl(ST, 0.17, 0.17, 0.55, x, 3.8, -0.4, 10), turn(ST, [[0.5, 0.2], [0.6, 0.3], [0.74, 0.27], [0.84, 0]], 1, 1, 12).translate(x, 3.55, -0.4)]),
      ),
  },
  // 옥상 배관 한 토막(5m): 받침목 위를 지나는 굵고 가는 관, 이음 고리, 손잡이 달린 밸브, 끝의 통기관
  pipes: {
    n: 3.4,
    far: 60,
    geo: () => {
      const run = (c, r, l, x, y, z, n = 8) => paint(new THREE.CylinderGeometry(r, r, l, n, 1, true).rotateZ(PI / 2).translate(x, y, z), c);
      return join(
        run('#7a7680', 0.08, 5, 0, 0.23, -0.14),
        run('#6b4a3c', 0.05, 4.6, -0.2, 0.2, 0.12, 6),
        [-2, -0.7, 0.7, 2].map((x) => [cbox('#5a4638', 0.16, 0.13, 0.56, 0.015, x, 0.065, 0), box('#55525c', 0.05, 0.02, 0.5, x, 0.31, 0)]),
        [-1.35, 1.35].map((x) => run('#55525c', 0.108, 0.07, x, 0.23, -0.14)),
        // 아래로 꺾여 지붕으로 드는 끝과 방수 깃
        cyl('#7a7680', 0.08, 0.08, 0.3, -2.5, 0.15, -0.14, 8),
        cyl(TAR, 0.2, 0.12, 0.08, -2.5, 0.04, -0.14, 10),
        // 위로 오르는 통기관
        cyl('#7a7680', 0.08, 0.08, 0.95, 2.5, 0.62, -0.14, 8),
        cyl('#55525c', 0.15, 0.15, 0.05, 2.5, 1.14, -0.14, 10),
        cyl('#55525c', 0.03, 0.03, 0.1, 2.5, 1.08, -0.14, 5),
        cyl('#6b4a3c', 0.05, 0.05, 0.22, 2.1, 0.1, 0.12, 6),
        // 밸브
        cbox('#55525c', 0.16, 0.18, 0.18, 0.02, 0.1, 0.24, -0.14),
        rod('#55525c', 0.016, 0.16, 0.1, 0.4, -0.14, 5),
        ringG('#6e2a20', 0.09, 0.013, 0, 0, 0).rotateX(PI / 2).translate(0.1, 0.48, -0.14),
        box('#6e2a20', 0.17, 0.012, 0.016, 0.1, 0.48, -0.14),
      );
    },
  },
  // 바람길: 다리 위에 얹힌 네모난 함석 관. 끝이 꺾여 지붕으로 든다
  duct: {
    n: 2.4,
    solid: [2.3, 0.86, 0.4],
    geo: () =>
      join(
        cbox('#9a9a9c', 4.1, 0.44, 0.64, 0.015, -0.2, 0.6, 0),
        cbox('#9a9a9c', 0.62, 0.82, 0.64, 0.015, 1.95, 0.41, 0),
        [-2.24, -1.2, -0.16, 0.88].map((x) => box('#7d7f86', 0.045, 0.52, 0.72, x, 0.6, 0)),
        box('#7d7f86', 0.045, 0.52, 0.72, 1.62, 0.6, 0),
        box('#7d7f86', 0.7, 0.045, 0.72, 1.95, 0.3, 0),
        box(TAR, 0.86, 0.1, 0.88, 1.95, 0.05, 0),
        [-1.72, 0.36].flatMap((x) => [-0.28, 0.28].map((z) => box(IR, 0.05, 0.4, 0.05, x, 0.2, z))),
        [-1.72, 0.36].map((x) => box(IR, 0.05, 0.05, 0.66, x, 0.37, 0)),
        box('#1c1d22', 0.03, 0.36, 0.54, -2.26, 0.6, 0),
        Array.from({ length: 4 }, (_, i) => box('#7d7f86', 0.05, 0.012, 0.54, 0, 0, 0).rotateZ(0.5).translate(-2.28, 0.48 + i * 0.085, 0)),
        // 덧댄 자국
        box('#b0aeac', 0.5, 0.012, 0.36, -0.72, 0.823, 0.05),
      ),
  },
  // 텔레비전 안테나: 가는 기둥과 물고기 뼈 모양 살, 당김줄
  aerial: {
    n: 3.2,
    far: 75,
    geo: () =>
      join(
        rod('#7a7680', 0.02, 2.9, 0, 1.45, 0, 5),
        cyl('#55525c', 0.1, 0.06, 0.08, 0, 0.04, 0, 8),
        box('#8b8f98', 1.5, 0.022, 0.022, 0.15, 2.72, 0),
        Array.from({ length: 9 }, (_, i) => box('#8b8f98', 0.01, 0.01, 0.92 - i * 0.065, -0.56 + i * 0.175, 2.72, 0)),
        box('#8b8f98', 0.022, 0.022, 0.8, 0, 2.2, 0.16),
        Array.from({ length: 5 }, (_, i) => box('#8b8f98', 0.5 - i * 0.05, 0.01, 0.01, 0, 2.2, -0.2 + i * 0.18)),
        [0, 1, 2].map((i) => rod('#2c2a33', 0.005, 2.3, 0, 0, 0, 3).rotateZ(0.46).translate(0.5, 1.03, 0).rotateY(i * 2.09 + 0.3)),
      ),
  },
  // 공사하다 만 자재: 받침 판 위의 방수포 두루마리와 포대, 양동이, 각목
  junk: {
    n: 2.4,
    solid: [0.85, 0.42, 0.55],
    geo: () =>
      join(
        [-0.45, 0, 0.45].map((x) => box('#6b523c', 0.09, 0.09, 0.95, x, 0.045, 0)),
        [-0.4, -0.2, 0, 0.2, 0.4].map((z) => box('#7a5f45', 1.15, 0.022, 0.15, 0, 0.1, z)),
        [[-0.3, 0.22, TAR], [-0.07, 0.22, '#33353f'], [-0.185, 0.41, '#2b2d33']].map(([z, y, c]) => [cyl(c, 0.105, 0.105, 0.98, 0, 0, 0, 12).rotateZ(PI / 2).translate(-0.02, y, z), cyl('#8a7458', 0.035, 0.035, 1.0, 0, 0, 0, 8).rotateZ(PI / 2).translate(-0.02, y, z)]),
        orb('#8d8578', 0.3, -0.12, 0.2, 0.28, 1.25, 0.36, 0.7, 10, 7),
        orb('#857d70', 0.3, 0.1, 0.34, 0.27, 1.2, 0.34, 0.68, 10, 7),
        turn('#8b8f98', [[0, 0.11], [0.26, 0.15], [0.27, 0.165], [0.27, 0.14], [0.05, 0.1], [0.05, 0]], 1, 1, 14).translate(0.78, 0, 0.3),
        [0, 1, 2].map((i) => box(i & 1 ? '#8a6349' : '#7a5540', 1.9, 0.05, 0.1, 0.1, 0.03 + i * 0.05, -0.62 + (i & 1) * 0.06).rotateY(0.04 * i)),
      ),
  },
  // 빨랫줄: 기둥 둘 사이 두 줄에 널린 이불과 옷. 천은 앞뒤로 보이게 두 겹이다
  laundry: {
    n: 0.8,
    far: 75,
    geo: () => {
      const cloth = (c, w, h, x, z, k) => {
        const g = new THREE.PlaneGeometry(w, h, 6, 4).translate(x, 1.78 - h / 2, 0),
          p = g.attributes.position;
        for (let i = 0; i < p.count; i++) p.setZ(i, z + Math.sin(p.getX(i) * 9 + k) * 0.035 * (1.9 - p.getY(i)) + 0.02 * Math.sin(p.getY(i) * 7 + k));
        g.computeVertexNormals();
        return [paint(g.clone(), c), paint(g.index ? g.clone().setIndex([...g.index.array].reverse()) : g, c)].map((q, i) => (i && q.computeVertexNormals(), q));
      };
      return join(
        [-2.4, 2.4].flatMap((x) => [rod('#55525c', 0.032, 1.95, x, 0.97, 0, 6), box('#55525c', 0.05, 0.05, 0.9, x, 1.84, 0), cbox(CONC, 0.4, 0.14, 0.4, 0.02, x, 0.07, 0)]),
        [-0.38, 0.38].map((z) => box('#8d8578', 4.8, 0.008, 0.008, 0, 1.79, z)),
        cloth('#8a8478', 1.35, 1.25, -1.4, 0.38, 0),
        cloth('#5a6270', 0.62, 0.7, -0.2, 0.38, 2),
        cloth('#7a4a40', 0.55, 0.78, 0.55, 0.38, 4),
        cloth('#9a9488', 0.9, 0.55, 1.55, 0.38, 1),
        cloth('#4f5a4c', 1.2, 1.1, 1.3, -0.38, 3),
        cloth('#8d8578', 0.6, 0.72, -0.1, -0.38, 5),
        cloth('#6a5a6a', 0.58, 0.9, -1.1, -0.38, 6),
      );
    },
  },
  // 비둘기 집: 널빤지 벽과 함석 지붕, 철망 친 앞면, 둥지 칸
  coop: {
    n: 0.6,
    solid: [1.25, 1.95, 0.75],
    geo: () =>
      join(
        [-1.05, 1.05].flatMap((x) => [-0.52, 0.52].map((z) => box('#5a4638', 0.09, 1.9 - (z > 0 ? 0 : 0.22), 0.09, x, 0.95 - (z > 0 ? 0 : 0.11), z))),
        Array.from({ length: 11 }, (_, i) => box(i % 3 ? '#7a5540' : '#8a6349', 0.19, 1.34, 0.03, -1 + i * 0.2, 1.02, -0.56)),
        [-1.08, 1.08].flatMap((x) => Array.from({ length: 5 }, (_, i) => box(i % 2 ? '#7a5540' : '#8a6349', 0.03, 1.36, 0.2, x, 1.03, -0.44 + i * 0.22))),
        box('#5a4638', 2.2, 0.06, 1.1, 0, 0.36, 0),
        box('#26221f', 2.1, 1.3, 0.02, 0, 1.02, -0.5),
        [0.8, 1.22].map((y) => box('#6b523c', 2.1, 0.03, 0.34, 0, y, -0.34)),
        [-0.66, -0.22, 0.22, 0.66].map((x) => box('#6b523c', 0.03, 1.28, 0.34, x, 1.02, -0.34)),
        [[-0.44, 0.86], [0.44, 1.28], [0.86, 0.42]].map(([x, y]) => [orb('#8b8f98', 0.085, x, y + 0.06, -0.24, 1, 0.85, 1.5, 7, 5), orb('#5d606a', 0.045, x, y + 0.16, -0.12, 1, 1, 1, 6, 4)]),
        Array.from({ length: 14 }, (_, i) => rod('#55525c', 0.006, 1.4, -1 + i * 0.154, 1.1, 0.56, 3)),
        [0.6, 0.9, 1.2, 1.5].map((y) => box('#55525c', 2.1, 0.01, 0.01, 0, y, 0.56)),
        [0.4, 1.8].map((y) => box('#5a4638', 2.2, 0.08, 0.07, 0, y, 0.55)),
        cbox('#5d4a42', 2.6, 0.04, 1.5, 0.01, 0, 0, 0).rotateX(0.17).translate(0, 1.88, 0.02),
        Array.from({ length: 11 }, (_, i) => box('#6d574d', 0.05, 0.05, 1.5, -1.25 + i * 0.25, 0, 0).rotateX(0.17).translate(0, 1.905, 0.02)),
      ),
  },
  // 시작 옥상의 아지트: 낡은 소파, 궤짝 상과 등, 접의자, 불 피운 드럼통
  den: {
    n: 0.04,
    geo: () =>
      join(
        cbox('#4d3a34', 2.0, 0.26, 0.86, 0.04, 0, 0.27, -1.15),
        [-0.48, 0.48].map((x) => cbox('#5b453d', 0.92, 0.16, 0.74, 0.05, x, 0.47, -1.08)),
        [-0.48, 0.48].map((x) => cbox('#5b453d', 0.92, 0.5, 0.2, 0.06, x, 0.72, -1.46)),
        [-1.04, 1.04].map((x) => cbox('#4d3a34', 0.2, 0.52, 0.9, 0.06, x, 0.42, -1.15)),
        [-0.9, 0.9].flatMap((x) => [-1.5, -0.8].map((z) => cyl(IR, 0.03, 0.03, 0.15, x, 0.075, z, 6))),
        cbox('#5a6270', 0.5, 0.36, 0.1, 0.05, 0, 0, 0).rotateX(-0.35).translate(-0.62, 0.72, -1.3),
        // 궤짝 상
        [-0.3, 0.3].flatMap((x) => [-0.2, 0.2].map((z) => box('#6b523c', 0.06, 0.4, 0.06, x, 0.2, z))),
        [0.08, 0.21, 0.34].flatMap((y) => [-0.24, 0.24].map((z) => box(y > 0.2 ? '#7a5540' : '#8a6349', 0.72, 0.1, 0.022, 0, y, z))),
        [0.08, 0.21, 0.34].flatMap((y) => [-0.35, 0.35].map((x) => box(y > 0.2 ? '#8a6349' : '#7a5540', 0.022, 0.1, 0.48, x, y, 0))),
        box('#7a5540', 0.8, 0.025, 0.56, 0, 0.415, 0),
        // 등과 컵, 접어 둔 지도
        cyl('#55525c', 0.08, 0.08, 0.05, 0.2, 0.45, -0.08, 10),
        cyl(LAMP, 0.05, 0.065, 0.14, 0.2, 0.545, -0.08, 10),
        cyl('#55525c', 0.085, 0.03, 0.07, 0.2, 0.65, -0.08, 10),
        [[-0.2, 0.1], [0.02, 0.17]].map(([x, z]) => cyl('#8d8578', 0.032, 0.04, 0.09, x, 0.473, z, 8)),
        box('#e8dcc2', 0.34, 0.006, 0.24, -0.14, 0.431, -0.1).rotateY(0.1),
        // 드럼통 불
        cyl('#6a4436', 0.3, 0.3, 0.86, 2.0, 0.43, 0.5, 16),
        [0.03, 0.3, 0.57, 0.84].map((y) => paint(new THREE.TorusGeometry(0.303, 0.016, 5, 16).rotateX(PI / 2).translate(2.0, y, 0.5), '#5a382c')),
        cyl('#1c1d22', 0.28, 0.28, 0.02, 2.0, 0.85, 0.5, 14),
        orb('#ff8a3a', 0.2, 2.0, 0.84, 0.5, 1, 0.28, 1, 9, 5),
        [0, 1, 2, 3, 4].map((i) => box('#1c1d22', 0.05, 0.4, 0.05, 0, 0.1, 0).rotateZ(0.5).rotateY(i * 1.257).translate(2.0 - 0.12 * Math.cos(i * 1.257), 0.84, 0.5 + 0.12 * Math.sin(i * 1.257))),
        Array.from({ length: 6 }, (_, i) => box('#ff8a3a', 0.05, 0.05, 0.012, 0, 0.3, 0.301).rotateY(i * 1.047).translate(2.0, 0, 0.5)),
        // 접의자 둘
        [[-1.3, 0.75, 2.3], [0.5, 1.25, 3.3]].map(([x, z, r]) =>
          [
            box('#4c5a55', 0.42, 0.025, 0.4, 0, 0.44, 0),
            box('#4c5a55', 0.42, 0.22, 0.02, 0, 0.8, -0.24),
            [-0.21, 0.21].flatMap((a) => [box('#55525c', 0.025, 1.0, 0.025, 0, 0, 0).rotateX(-0.28).translate(a, 0.46, -0.1), box('#55525c', 0.025, 0.6, 0.025, 0, 0, 0).rotateX(0.55).translate(a, 0.23, 0.02)]),
          ]
            .flat(3)
            .map((g) => g.rotateY(r).translate(x, 0, z)),
        ),
      ),
  },
  // 골목 뒷문: 철문과 문틀, 문턱, 위에 철망을 씌운 벽등과 전선관
  backdoor: {
    n: 8,
    geo: () =>
      join(
        // 널 문: 눌린 판 위에 테두리와 가로대를 덧대고, 위 칸에는 철망 두른 작은 창
        box('#3a3c44', 0.98, 2.08, 0.05, 0, 1.12, 0.02),
        [-0.42, 0.42].map((x) => box('#4c4a4e', 0.14, 2.08, 0.05, x, 1.12, 0.034)),
        [[0.2, 0.24], [1.06, 0.16], [2.09, 0.14]].map(([y, h]) => box('#4c4a4e', 0.72, h, 0.05, 0, y, 0.034)),
        box('#4c4a4e', 0.07, 0.74, 0.05, 0, 0.66, 0.034),
        box('#3a2c1c', 0.5, 0.44, 0.02, 0, 1.68, 0.042),
        [-0.13, 0, 0.13].map((x) => box(IR, 0.018, 0.46, 0.03, x, 1.68, 0.05)),
        [-0.53, 0.53].map((x) => box(IR, 0.09, 2.16, 0.1, x, 1.12, 0.05)),
        box(IR, 1.15, 0.09, 0.1, 0, 2.2, 0.05),
        box(ST, 0.86, 0.24, 0.01, 0, 0.24, 0.058),
        box(ST, 0.035, 0.16, 0.05, 0.36, 1.1, 0.08),
        cbox(CONC, 1.3, 0.1, 0.45, 0.02, 0, 0.05, 0.22),
        box(IR, 0.2, 0.12, 0.09, 0, 2.74, 0.045),
        cyl(LAMP, 0.06, 0.05, 0.16, 0, 2.62, 0.1, 8),
        [2.56, 2.66].map((y) => hoop(IR, 0.078, 0.012, y, 8, 0.1)),
        [0, 1, 2, 3].map((i) => rod(IR, 0.006, 0.17, 0.078 * Math.cos((i * PI) / 2 + 0.8), 2.62, 0.1 + 0.078 * Math.sin((i * PI) / 2 + 0.8), 3)),
        rod('#55525c', 0.016, 1.3, 0.09, 3.45, 0.02, 4),
      ),
  },
  // 골목의 큰 쓰레기통: 바퀴 달린 쇠통에 비스듬한 뚜껑. 거리 물건(props.js)과 달리 움직이지 않고 상자 하나로 막는다
  dumpster: {
    n: 3,
    tint: true,
    geo: () =>
      join(
        cbox('#9aa7a2', 1.8, 0.92, 0.96, 0.03, 0, 0.6, 0),
        [-1, 1].map((s) => cbox('#74807b', 0.06, 0.5, 0.9, 0.01, s * 0.93, 0.62, 0)),
        [-0.45, 0.45].map((x) => box('#74807b', 0.05, 0.8, 0.02, x, 0.6, 0.49)),
        cbox('#23232b', 1.84, 0.05, 1.0, 0.012, 0, 0, 0).rotateX(-0.1).translate(0, 1.11, 0),
        box(ST, 1.7, 0.03, 0.03, 0, 1.1, -0.5),
        [-0.7, 0.7].flatMap((x) => [-0.36, 0.36].map((z) => cyl('#0b0b0e', 0.08, 0.08, 0.05, 0, 0, 0, 10).rotateZ(PI / 2).translate(x, 0.08, z))),
      ),
  },
  // 쓰레기 봉지 더미: 묶은 검은 봉지 셋
  bags: {
    n: 4,
    geo: () =>
      join(
        orb('#1b1c20', 0.34, -0.18, 0.25, 0.05, 1, 0.78, 1, 8, 6),
        orb('#1b1c20', 0.3, 0.3, 0.22, -0.06, 1.1, 0.76, 0.95, 8, 6),
        orb('#22242a', 0.27, 0.05, 0.5, 0, 1, 0.85, 1, 8, 6),
        [[-0.18, 0.54, 0.05], [0.3, 0.47, -0.06], [0.05, 0.75, 0]].map(([x, y, z]) => paint(new THREE.ConeGeometry(0.06, 0.13, 5).translate(x, y, z), '#1b1c20')),
      ),
  },
};
const AWN = ['#5a231f', '#1d3a37', '#5e4722', '#232f49', '#3f2434', '#2b3d2a', '#4a453e'],
  SIGNC = ['#14161c', '#3a1512', '#11282a', '#4a3110', '#161d3a', '#2a2622', '#2c1731'],
  NEON = ['#ff3b2a', '#ff8a2a', '#2ad4c8', '#ff3f86', '#ffc04a', '#58a6ff'],
  SHUT = ['#a9adb5', '#5d7a6c', '#9a6a4c', '#5a6a92', '#a39a84', '#4c4d52'], // 셔터 칠: 쇠, 초록, 녹, 남색, 크림, 짙은 회색
  DUMP = ['#3e6258', '#3b4a6b', '#7a4a35'];
const FACE = [
  [0, 1, 0],
  [1, 0, PI / 2],
  [0, -1, PI],
  [-1, 0, -PI / 2],
]; // 바깥 방향과 회전
const plans = [],
  bigs = [], // 큰 옥상 간판: [x, y, z, 방향, 크기, 빛깔]
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _p = V(),
  _s = V(),
  _c = new THREE.Color();

/* 밤거리 빛 지도(surface.js 의 uZone, uBay). 셰이더가 이것을 읽어 먼 곳까지 가로등, 네온, 상가 불빛을 바닥과 벽에 그린다.
   bay: 블록의 면(0 +z, 1 +x, 2 -z, 3 -x)마다 2m 칸 14개와 양 끝 여백 한 칸씩. rgb 네온 빛깔, a 상가 불빛 */
const BW = SIDE * 16,
  BH = SIDE * 4;
let bay,
  info; // 블록마다 다섯 칸: 골목이 난 쪽(비트 넷), 옥상 작업등 넷의 높이(1.25m 단위)
const cellAt = (i, j, s, c) => (((j + N) * 4 + s) * BW + (i + N) * 16 + 1 + c) * 4;
/* 먼 불빛: 가로등, 옥상 작업등, 골목 벽등, 높은 건물의 붉은 경고등을 점으로 찍어 도시 전체를 한 번에 그린다.
   점마다 자리 셋, 빛깔 셋, 지름(m), 종류(0 늘 켜짐, 1 느리게 깜빡임, 2 가까이에서는 진짜 전구가 대신하므로 꺼짐), 깜빡임 박자 */
const glints = [],
  glint = (x, y, z, c, k, size, kind = 0, ph = 0) => glints.push(x, y, z, c[0] * k, c[1] * k, c[2] * k, size, kind, ph);
let glow;
function initGlints() {
  const a = new THREE.InterleavedBuffer(new Float32Array(glints), 9),
    g = new THREE.BufferGeometry(),
    m = new THREE.ShaderMaterial({
      uniforms: { uT: U.uT, uLamp: U.uLamp, vh: { value: 720 }, fog: { value: new THREE.Vector2(90, 430) } },
      // 화면에서 두 픽셀보다 작아지면 크기는 지키고 그만큼 어둡게 한다. 안개 속에서는 표면보다 조금 더 멀리까지 보인다
      vertexShader: `attribute vec3 color,glow;uniform float uT,uLamp,vh;uniform vec2 fog;varying vec4 c;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float d=length(mv.xyz),px=glow.x*projectionMatrix[1][1]*vh*.5/max(d,1.),s=clamp(px,2.,abs(glow.y-1.)<.5?9.:40.),f=smoothstep(fog.x,fog.y,d),k=uLamp*min(1.,px*px/(s*s))*(1.-f*f);
if(glow.y>1.5)k*=smoothstep(70.,115.,d);else if(glow.y>.5)k*=.3+.7*smoothstep(-.2,.6,sin(uT*2.1+glow.z));
c=vec4(color*k,min(1.,s/6.));gl_PointSize=s;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `varying vec4 c;void main(){vec2 q=gl_PointCoord*2.-1.;gl_FragColor=vec4(c.rgb*max(exp(-dot(q,q)*3.6*c.w)-.027*c.w,0.),1.);}`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(a, 3, 0));
  g.setAttribute('color', new THREE.InterleavedBufferAttribute(a, 3, 3));
  g.setAttribute('glow', new THREE.InterleavedBufferAttribute(a, 3, 6));
  glow = new THREE.Points(g, m);
  glow.frustumCulled = false;
  glow.visible = false;
  glow.onBeforeRender = (r, sc) => {
    m.uniforms.vh.value = r.getCurrentViewport(_v4).w;
    if (sc.fog) m.uniforms.fog.value.set(sc.fog.near, sc.fog.far);
  };
  scene.add(glow);
}
const _v4 = new THREE.Vector4();
// 면을 따라 t 자리(블록 가운데에서 잰 값)에 폭 w 인 진열창 불빛을 적는다
function shopLight(i, j, s, t, w) {
  for (let c = 0; c < 14; c++) {
    const o = cellAt(i, j, s, c) + 3,
      tc = c * 2 - 13;
    bay[o] = Math.max(bay[o], clamp((Math.min(t + w / 2, tc + 1) - Math.max(t - w / 2, tc - 1)) / 2, 0, 1));
  }
}
// 네온 빛깔을 가까운 두 칸에 나눠 적는다
function neonLight(i, j, s, t, col) {
  const x = (t + 13) / 2,
    c0 = Math.floor(x);
  _c.set(col);
  for (const [c, k] of [[c0, 1 - x + c0], [c0 + 1, x - c0]])
    if (c >= 0 && c < 14) {
      const o = cellAt(i, j, s, c);
      bay[o] += _c.r * k;
      bay[o + 1] += _c.g * k;
      bay[o + 2] += _c.b * k;
    }
}
function lightMaps() {
  const zone = new Uint8Array(SIDE * 180 * 4), // 세 단: 가로등 빛깔과 구역 성격, 골목, 옥상 작업등 높이
    b8 = new Uint8Array(bay.length);
  for (let i = -N; i <= N; i++)
    for (let j = -N; j <= N; j++) {
      const k = kindAt(i * 44, j * 44),
        id = ((i + N) * SIDE + j + N) * 5,
        o = ((j + N) * SIDE + i + N) * 4;
      zone.set([...LAMPC[k].map((v) => v * 255), k * 85], o);
      zone[o + SIDE * 240] = info[id] * 17;
      zone.set(info.subarray(id + 1, id + 5), o + SIDE * 480);
    }
  zone.copyWithin(SIDE * 236, SIDE * 232, SIDE * 236); // 첫 단의 끝줄을 여백 줄에 복사해 둘째 단이 번져 들어오지 않게 한다
  for (let o = 0; o < bay.length; o++) b8[o] = Math.min(255, bay[o] * 255);
  // 끝 칸을 여백에 복사해 이웃 블록의 빛이 번져 들어오지 않게 한다
  for (let o = 0; o < b8.length; o += 64) for (let q = 0; q < 4; q++) ((b8[o + q] = b8[o + 4 + q]), (b8[o + 60 + q] = b8[o + 56 + q]));
  for (const [u, d, w, h] of [[U.uZone, zone, SIDE, 180], [U.uBay, b8, BW, BH]]) {
    u.value.dispose();
    u.value = new THREE.DataTexture(d, w, h);
    u.value.minFilter = u.value.magFilter = THREE.LinearFilter;
    u.value.needsUpdate = true;
  }
}
/* 옥상 살림: 계단실과 기계실 상자(city.js 의 building)에 문과 처마를 입히고, 빈 자리에 바람길, 자재, 비둘기 집, 배관, 빨랫줄을 놓고 계단실 지붕에 안테나를 세운다.
   난수는 지붕 자리로만 정한다(planCity 의 R 차례를 건드리지 않는다). 막는 것은 가장자리에서 2.6m 안쪽에만 두어 뛰어드는 길과 전선(toys.js 의 layWires)과 임무 자리(mission.js 의 roofs)를 비운다 */
const WIDE = { tank: 1.35, hvac: 1.05, skylight: 1.35, solar: 1, vent: 0.4, mast: 0.6 },
  // 시작 옥상은 손으로 놓는다: [종류, x, z, 방향]. 영웅이 서는 x 4..14, z -14..0 과 아래를 내려다보는 x -3..3, z -14..-10 은 비운다(test/cityart.mjs 가 본다)
  START = [['tank', -9.6, -8.6, 0], ['hvac', -10, -2.2, 0], ['duct', -6.28, -2.2, 0], ['skylight', 8.6, 4.6, 0], ['junk', -1.9, 5.6, 0], ['coop', -11.2, 5.6, PI / 2], ['den', -0.6, 0.6, PI / 2], ['laundry', 5.6, 12.2, 0], ['pipes', -12.7, -1.5, PI / 2], ['pipes', -5.2, 12.8, 0], ['pipes', -8.6, -12.8, PI], ['pipes', 12.8, 8.4, PI / 2], ['aerial', -12.4, 11.6, 0.5], ['aerial', 12.2, 12.4, 2]],
  DEN = [[-1.75, 0.6, 0.5, 1.16, 0.95], [-0.6, 0.6, 0.28, 0.4, 0.43], [-0.1, -1.4, 0.3, 0.3, 0.88]]; // 소파, 궤짝, 드럼통이 막는 자리: x, z, 반 폭, 반 깊이, 높이
function dressRoof(id, L, x, z, w, d, top, D, lamps, start) {
  const on = (X, Z) => Math.abs(X - x) < w / 2 && Math.abs(Z - z) < d / 2,
    recs = blocks[id].filter((q) => q[4] === top && !q[7] && q[5] > 0.3 && on(q[0], q[1]));
  if (recs.some((q) => q[8] != null && q[2] > 5)) return; // 톱니 지붕을 인 공장
  let k = 760;
  const H = () => h01(Math.round(x * 3), Math.round(z * 3), k++),
    busy = [...recs.map((q) => [q[0], q[1], q[2] / 2, q[3] / 2]), ...L.filter((p) => WIDE[p[0]] && p[2] === top && on(p[1], p[3])).map((p) => [p[1], p[3], WIDE[p[0]], WIDE[p[0]]]), ...lamps.map(([X, Z]) => [X, Z, 0.4, 0.4])],
    block = (X, Z, hw, hd, h) => cells[id].push({ x0: X - hw, x1: X + hw, z0: Z - hd, z1: Z + hd, y0: top, y1: top + h, hook: false }),
    free = (X, Z, hw, hd, m) => Math.abs(X - x) + hw < w / 2 - m && Math.abs(Z - z) + hd < d / 2 - m && !busy.some((r) => Math.abs(r[0] - X) < r[2] + hw + 0.3 && Math.abs(r[1] - Z) < r[3] + hd + 0.3),
    // 놓을 수 있으면 놓는다. a 는 길이 방향, b 는 그 옆으로 잰 반 크기, m 은 가장자리에서 떨어질 거리
    lay = (t, X, Z, yaw, a, b, m, sx = 1) => {
      const q = T[t].solid,
        turn = Math.abs(Math.sin(yaw)) > 0.7,
        hw = turn ? b : a,
        hd = turn ? a : b;
      if (!free(X, Z, hw, hd, m)) return false;
      busy.push([X, Z, hw, hd]);
      L.push([t, X, top, Z, yaw, sx, 1, 1]);
      if (q) block(X, Z, turn ? q[2] : q[0], turn ? q[0] : q[2], q[1]);
      return true;
    },
    some = (t, a, b, m) => {
      for (let n = 0; n < 7; n++) if (lay(t, x + (H() - 0.5) * (w - 2 * m), z + (H() - 0.5) * (d - 2 * m), ((H() * 4) | 0) * (PI / 2), a, b, m)) return;
    };
  for (const q of recs) {
    const yaw = q[1] > z ? PI : 0; // 문은 지붕이 넓게 남은 쪽으로
    if (q[2] === 3 && q[3] === 2.4) {
      const e = yaw ? -1 : 1;
      L.push(['stairhead', q[0], top, q[1], yaw, 1, 1, 1]);
      busy.push([q[0] + e * 0.6, q[1] + e * 2.1, 0.8, 0.9]);
      if (H() < 0.75) L.push(['aerial', q[0] + (H() - 0.5) * 2, top + 2.65, q[1] + (H() - 0.5) * 1.4, H() * 6.28, 1, 1, 1]);
      if (!start && H() < 0.6) lay('junk', q[0] + (q[0] > x ? -2.8 : 2.8), q[1], yaw, 0.95, 0.75, 2.6);
    } else if (q[2] === 2.2 && q[3] === 2.2) L.push(['liftroom', q[0], top, q[1], yaw, 1, 1, 1]);
  }
  if (start) {
    for (const [t, X, Z, yaw] of START) {
      const q = T[t].solid,
        turn = yaw === PI / 2;
      L.push([t, X, top, Z, yaw, 1, 1, 1]);
      if (q) block(X, Z, turn ? q[2] : q[0], turn ? q[0] : (q[2] ?? q[0]), q[1]);
    }
    for (const q of DEN) block(...q);
    return;
  }
  for (const p of L.filter((p) => p[0] === 'hvac' && p[2] === top && on(p[1], p[3]))) if (H() < 0.8) lay('duct', p[1] + 3.72, p[3], 0, 2.35, 0.45, 2.4) || lay('duct', p[1] - 3.72, p[3], PI, 2.35, 0.45, 2.4);
  if ((D === 1 || D === 2) && H() < 0.3) some('coop', 1.35, 0.85, 2.6);
  FACE.forEach(([fx, fz, yaw]) => {
    const l = fx ? d : w,
      sx = 0.85 + H() * 0.4,
      t = (H() - 0.5) * (l - 5.4 * sx - 2);
    if (H() < 0.5) lay('pipes', x + (fx ? fx * (w / 2 - 1.15) : t), z + (fz ? fz * (d / 2 - 1.15) : t), fx ? PI / 2 : yaw, 2.65 * sx, 0.3, 0.45, sx);
  });
  if (D !== 3 && H() < (D ? 0.5 : 0.15)) some('laundry', 2.6, 0.6, 1);
  if (H() < 0.6) some('aerial', 0.3, 0.3, 0.9);
}
const lampAt = (X0, Z0, q) => [X0 + (q & 1 ? 12.3 : -2.7), Z0 + (q & 2 ? 7.8 : -7.2)]; // 블록을 넷으로 나눈 자리마다 옥상 작업등 하나
// 블록마다 붙일 물건을 정한다. 난수는 자리로 결정돼 모든 참가자가 같은 도시를 본다. 큰 옥상 설비는 충돌도 등록
export function planCity() {
  bay = new Float32Array(BW * BH * 4);
  info = new Uint8Array(SIDE * SIDE * 5);
  glints.length = bigs.length = 0;
  for (let i = -N; i <= N; i++)
    for (let j = -N; j <= N; j++) {
      const id = (i + N) * SIDE + j + N,
        L = (plans[id] = []),
        X0 = i * 44,
        Z0 = j * 44,
        sea = wet(i, j),
        al = (info[id * 5] = alleys(i, j));
      let k = 300;
      const R = () => h01(i, j, k++),
        put = (t, x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1, col) => L.push([t, x, y, z, yaw, sx, sy, sz, col]);
      FACE.forEach(([fx, fz], s) => {
        // 가로등 불빛: props.js 의 enter 가 가로등을 세우는 자리와 같다
        if (!(sea && land(X0 + fx * 22, Z0 + fz * 22) < 2)) for (const t of [-11.5, 11.5]) glint(X0 + (fx ? fx * 17.45 : t), 5.3, Z0 + (fz ? fz * 17.45 : t), LAMPC[kindAt(X0, Z0)], 2.4, 0.9, 2);
        if (!((al >> s) & 1)) return;
        const at2 = (l, a) => [X0 + fx * l + (fz ? a : 0), Z0 + fz * l + (fx ? a : 0)], // l 블록 가운데에서 골목을 따라 잰 거리, a 골목을 가로지르는 자리
          r = h01(i, j, 740 + s),
          // 골목 물건이 막는 자리. 시작 블록은 비워 둔다
          solid = (x, z, hl, ha, h) => (i || j) && cells[id].push({ x0: x - (fx ? hl : ha), x1: x + (fx ? hl : ha), z0: z - (fz ? hl : ha), z1: z + (fz ? hl : ha), y0: 0, y1: h, hook: false });
        // 골목 팔마다 뒷문 둘: 5.6m 에는 + 쪽 벽, 9.8m 에는 - 쪽 벽 (surface.js 의 alleyLamp 와 같은 자리)
        for (const [l, a] of [[5.6, 1], [9.8, -1]]) {
          const [x, z] = at2(l, a);
          put('backdoor', x, 0.12, z, fz ? (-a * PI) / 2 : a > 0 ? PI : 0);
          glint(x - (fz ? a * 0.14 : 0), 2.62, z - (fx ? a * 0.14 : 0), [1, 0.6, 0.28], 1.8, 0.5);
        }
        // 벽에 붙여 둔 큰 쓰레기통과 쓰레기 봉지 더미
        if (r < 0.6) {
          const [x, z] = at2(3.3, -0.5);
          put('dumpster', x, 0.12, z, fz ? PI / 2 : 0, 1, 1, 1, DUMP[((r * 50) % 3) | 0]);
          solid(x, z, 0.92, 0.5, 1.3);
        }
        for (const [p, l, a] of [[0.55, 7.9, 0.58], [0.35, 12.3, -0.6]])
          if (h01(i, j, 750 + s + l) < p) {
            const [x, z] = at2(l, a);
            put('bags', x, 0.12, z, r * 9 + l);
            solid(x, z, 0.45, 0.4, 0.55);
          }
      });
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
        // 큰 옥상 간판: 도심(과 가끔 구시가)의 높은 건물에서 길을 보는 가장자리에. 뾰족지붕을 인 건물은 뺀다
        if (low && top >= 28 && !(D & 1) && h01(Math.round(x), Math.round(z), 707) < (D ? 0.1 : 0.3) && !blocks[id].some((q) => q[8] != null && q[4] >= top - 1 && Math.abs(q[0] - x) < w / 2 && Math.abs(q[1] - z) < d / 2)) {
          const c = [0, 1, 2, 3].filter((s) => (FACE[s][0] ? Math.abs(x + (FACE[s][0] * w) / 2 - X0) : Math.abs(z + (FACE[s][1] * d) / 2 - Z0)) > 13.5);
          if (c.length) {
            const [fx, fz, yaw] = FACE[c[(h01(Math.round(x), Math.round(z), 708) * c.length) | 0]];
            bigs.push([x + fx * (w / 2 - 1), top, z + fz * (d / 2 - 1), yaw, (fx ? d : w) >= 20 ? 1.25 : 0.74, NEON[(h01(Math.round(x), Math.round(z), 709) * 6) | 0]]);
          }
        }
        FACE.forEach(([fx, fz, yaw], side) => {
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
              shopLight(i, j, side, fx ? pz - j * 44 : px - i * 44, st);
              put('shop', px, 0.12, pz, yaw, st / 4);
              if (h01(Math.round(px * 3), Math.round(pz * 3), 700) < 0.62) put('shutter', px, 0.12, pz, yaw, st / 4, 1, 1, SHUT[(h01(Math.round(px * 3), Math.round(pz * 3), 706) * 6) | 0]);
              const c = (R() * 7) | 0;
              if (R() < 0.62) put('awning', px, 0.12, pz, yaw, st / 4, 1, 1, AWN[c]);
              put('sign', px, 0.12, pz, yaw, st / 4, 1, 1, SIGNC[(c + ((R() * 3) | 0)) % 7]);
            }
            for (let f = low ? 1 : 0; f < Math.min(h / 4, 11); f++) {
              const r = R();
              if (kind < 2 && r < 0.1) put('balcony', px, y0 + f * 4 + 0.5, pz, yaw, (st / 4) * 1.05);
              else if (low && shops && f === 1 && r > (D === 2 ? 0.6 : 0.74)) {
                const col = NEON[(h01(Math.round(px * 3), Math.round(pz * 3), 701) * 6) | 0];
                put('blade', px + (fx ? 0 : 1.95), 0.3, pz + (fx ? 1.95 : 0), yaw, 1, 1, 1, col);
                neonLight(i, j, side, (fx ? pz - j * 44 : px - i * 44) + 1.95, col);
              }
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
        dressRoof(id, L, x, z, w, d, top, D, [0, 1, 2, 3].map((q) => lampAt(X0, Z0, q)), !i && !j);
      }
      // 옥상 작업등: 블록을 넷으로 나눈 자리마다, 그 자리에서 가장 높은 평지붕 위에 세운다 (surface.js 의 roofLamp 와 같은 자리)
      for (let q = 0; q < 4; q++) {
        const [X, Z] = lampAt(X0, Z0, q);
        let r = null;
        for (const b of blocks[id]) if (Math.abs(X - b[0]) < b[2] / 2 && Math.abs(Z - b[1]) < b[3] / 2 && (!r || b[4] + b[5] > r[4] + r[5])) r = b;
        const top = r ? r[4] + r[5] : 0;
        if (!r || r[8] != null || top < 10 || top > 300 || Math.min(r[2], r[3]) < 2.3 || h01(i, j, 720 + q) > 0.5) continue;
        if (L.some((p) => /tank|hvac|skylight|mast|vent|solar|gargoyle/.test(p[0]) && Math.abs(p[2] - top) < 0.5 && Math.hypot(p[1] - X, p[3] - Z) < 1.8)) continue;
        const yaw = Math.atan2(r[0] - X, r[1] - Z);
        put('rooflamp', X, top, Z, yaw);
        info[id * 5 + 1 + q] = Math.round(top / 1.25);
        glint(X + Math.sin(yaw) * 0.45, top + 2.2, Z + Math.cos(yaw) * 0.45, [1, 0.8, 0.55], 2, 0.7);
      }
      // 높은 건물과 굴뚝 꼭대기의 붉은 경고등: 위에 다른 것이 얹혀 있지 않은 꼭대기에만. 넓은 지붕은 마주 보는 두 귀퉁이, 첨탑과 안테나는 끝에 하나
      for (const r of blocks[id]) {
        const top = r[4] + r[5],
          m = Math.min(r[2], r[3]),
          tip = r[8] != null || (m < 4 && r[5] >= 10);
        if (top < (tip && r[8] == null && m >= 2.5 && r[5] >= 24 ? 24 : kindAt(X0, Z0) ? 80 : 58) || (!tip && m < 8)) continue;
        if (blocks[id].some((q) => q !== r && q[4] + q[5] > top + 0.01 && (Math.min(q[2], q[3]) >= 8 || q[8] != null || q[5] >= 10) && Math.abs(r[0] - q[0]) < q[2] / 2 && Math.abs(r[1] - q[1]) < q[3] / 2)) continue;
        const ph = h01(Math.round(r[0]), Math.round(r[1]), 730) * 6.283;
        for (const [a, b] of tip || m < 10 ? [[0, 0]] : [[1, 1], [-1, -1]]) glint(r[0] + a * (r[2] / 2 - 0.5), top + 0.4, r[1] + b * (r[3] / 2 - 0.5), [1, 0.1, 0.05], 4, 1.3, 1, ph);
      }
    }
  lightMaps();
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
      m = new THREE.InstancedMesh(mergeVertices(build(k)), t.mat?.() ?? mat, Math.round(t.n * 25)); // 0.28 * 25 는 7 이 아니다: 자리 번호가 정수가 아니면 그려지지 않는다
    m.receiveShadow = true;
    m.castShadow = /awning|balcony|tank|hvac|garden|hedge|gargoyle|escape|duct|coop|laundry/.test(k);
    if (t.tint) m.setColorAt(0, _c.set('#fff'));
    scene.add(m);
    t.slots = new Slots(m, false, t.far);
    t.slots.roof = /^(hvac|vent|solar|skylight|stairhead|liftroom|pipes|duct|junk|laundry|coop|den)$/.test(k);
  }
  const few = () => Object.values(T).forEach((t) => t.far && (t.slots.mesh.visible = gfx() > 1)); // far(보이는 거리 m)를 정한 것은 스스로 막지 않는 덧댐과 잔살림이라 낮은 단계에서는 그리지 않는다
  few();
  onGfx(few);
  dress(Object.keys(T).map((k) => [T[k].slots.mesh, T[k].model ?? k, 0, T[k].model && build(k, true)]));
  initGlints();
  if (bigs.length) {
    // 큰 옥상 간판은 멀리서도 보여야 하므로 블록 풀에 넣지 않고 전부 올려 둔다. 보이는 것만 그려진다(pool.js 의 cullSlots)
    const m = new THREE.InstancedMesh(bigGeo(), surf(new THREE.MeshStandardMaterial({ vertexColors: true, map: signTex(2, BIGS) }), 'neon'), bigs.length);
    m.setColorAt(0, _c.set('#fff'));
    scene.add(m);
    const sl = new Slots(m, true, 620);
    bigs.forEach(([x, y, z, yaw, s, col], n) => {
      sl.set(n, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, yaw), _s.setScalar(s)));
      sl.tint(n, _c.set(col));
    });
  }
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
// 벽을 달려 오르는 사람(p, 벽이 바라보는 쪽 n, 벽면까지 off, 오르는 빠르기 up)이 튀어나온 장식을 뚫지 않으려면 벽에서 얼마나(m) 나와야 하는가
const JUTS = new Set(['balcony', 'blade', 'escape', 'ac', 'band', 'sign']);
export function jut(p, n, off, up) {
  const X = p.x - n.x * off, // 벽면
    Z = p.z - n.z * off;
  let out = 0;
  for (const [k, x, y, z, yaw, sx, sy, sz] of plans[(Math.round((X - n.x) / 44) + N) * SIDE + Math.round((Z - n.z) / 44) + N] ?? []) {
    if (!JUTS.has(k)) continue;
    const g = T[k].slots.mesh.geometry,
      b = g.boundingBox ?? (g.computeBoundingBox(), g.boundingBox),
      f = (x - X) * n.x + (z - Z) * n.z, // 물건 자리가 벽면에서 나온 거리. 띠는 건물 한가운데에 놓인다
      ring = k === 'band',
      d = ring ? f + (n.x ? sx : sz) / 2 : f + b.max.z * sz;
    if (d < 0.05 || d > 1.7 || (!ring && (Math.abs(f) > 0.3 || Math.sin(yaw) * n.x + Math.cos(yaw) * n.z < 0.9))) continue;
    if (Math.abs((x - X) * n.z + (z - Z) * n.x) > (ring ? (n.x ? sz : sx) / 2 : b.max.x * sx) + 0.3) continue;
    if (p.y + HH + 0.2 + up * (0.06 + d / 8) > y + b.min.y * sy && p.y - HH < y + b.max.y * sy) out = Math.max(out, d);
  }
  return out;
}
// 늦은 밤에는 상가 셔터가 내려온다. 간판 불은 셰이더가 해를 보고 켠다
const LIT = [[0, 0.5], [2, 0.34], [5, 0.3], [7, 0.6], [17, 0.8], [19, 1], [21.5, 1], [24, 0.5]]; // 시각마다 불 켜진 창의 비율(초저녁이 1)
export function detailNight(k, h) {
  T.shutter.slots.mesh.visible = h >= 22 || h < 7;
  const i = LIT.findIndex((q) => q[0] > h),
    [a, b] = [LIT[i - 1], LIT[i]];
  U.uLit.value = a[1] + ((b[1] - a[1]) * (h - a[0])) / (b[0] - a[0]);
  U.uLamp.value = clamp((k - 0.2) / 0.25, 0, 1);
  if (glow) glow.visible = U.uLamp.value > 0.01;
}
export const updateDetail = () => pool.update(S.p.x, S.p.z, 1);
export const detailTypes = T,
  detailPlans = plans,
  detailBigs = bigs;
