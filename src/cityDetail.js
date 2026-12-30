// 건물 세부: 1층 상가, 차양, 발코니, 실외기, 층 띠, 옥상 설비. 주인공 주변 블록에만 인스턴싱으로 붙인다
import * as THREE from 'three';
import { PI, S, UP, V } from './core.js';
import { N, SIDE, blocks, cells, h01, parks, styleOf } from './city.js';
import { scene } from './view.js';
import { crown, leafMaterial, surf } from './surface.js';
import { BlockPool, Slots } from './pool.js';
import { box, rbox, cyl, orb, ringG, turn, join, paint } from './geo.js';

const IR = '#33353f',
  GL = '#27324a',
  CONC = '#a59c9a',
  ST = '#8f949d',
  STONE = '#b3aa9e';
const T = {
  shop: {
    n: 56,
    geo: () =>
      join(
        box('#2c2a33', 4, 0.5, 0.2, 0, 0.25, 0.1),
        box(GL, 3.6, 2.1, 0.06, 0, 1.55, 0.09),
        [-1.92, 1.92].map((x) => rbox('#d8cbb8', 0.22, 3.5, 0.34, 0.03, x, 1.75, 0.13)),
        box('#d8cbb8', 4, 0.16, 0.3, 0, 2.7, 0.13),
        [-0.6, 0.6].map((x) => box(IR, 0.05, 2.1, 0.1, x, 1.55, 0.12)),
        rbox(IR, 1.05, 2.3, 0.08, 0.02, 0, 1.2, 0.13),
        box('#2f3a44', 0.82, 1.85, 0.04, 0, 1.32, 0.16),
        cyl('#d9b65a', 0.02, 0.02, 0.5, 0.36, 1.2, 0.2, 6),
        box('#ffdca0', 1.2, 0.12, 0.02, -1.25, 2.3, 0.13),
        [-1.25, 1.25].flatMap((x) => [
          box('#7d5c48', 0.9, 0.5, 0.25, x, 0.72, 0.02),
          orb('#c96a52', 0.13, x - 0.2, 1.08, 0.06, 1, 1.2, 0.6, 8, 6),
          box('#e8dcc2', 0.26, 0.4, 0.1, x + 0.2, 1.15, 0.06),
        ]),
      ),
  },
  shutter: {
    n: 40,
    geo: () => join(Array.from({ length: 13 }, (_, i) => box(i % 2 ? '#8b8f98' : '#777b85', 3.6, 0.19, 0.05, 0, 0.55 + i * 0.185, 0.2)), box('#5d606a', 3.6, 0.08, 0.09, 0, 0.42, 0.2)),
  },
  awning: {
    n: 56,
    tint: true,
    geo: () =>
      join(
        paint(
          new THREE.CylinderGeometry(1.25, 1.25, 3.7, 10, 1, true, 0, PI / 2.6)
            .rotateZ(PI / 2)
            .rotateX(-0.35)
            .translate(0, 1.72, 0.12),
          '#fff',
        ),
        Array.from({ length: 9 }, (_, i) => box(i % 2 ? '#fff' : '#cfc7bd', 0.4, 0.2, 0.02, -1.65 + i * 0.412, 2.32, 1.18)),
      ),
  },
  sign: {
    n: 56,
    tint: true,
    geo: () =>
      join(
        rbox('#fff', 3.3, 0.55, 0.12, 0.04, 0, 3.12, 0.24),
        Array.from({ length: 7 }, (_, i) => box('#f8f2e4', [0.2, 0.3, 0.16, 0.26, 0.3, 0.18, 0.24][i], 0.24, 0.03, -1.15 + i * 0.38, 3.12, 0.31)),
      ),
  },
  band: { n: 40, tint: true, geo: () => box('#fff', 1, 1, 1) },
  balcony: {
    n: 40,
    geo: () =>
      join(
        rbox(CONC, 3, 0.16, 1.15, 0.03, 0, 0, 0.57),
        Array.from({ length: 15 }, (_, i) => cyl(IR, 0.014, 0.014, 0.95, -1.4 + i * 0.2, 0.54, 1.08, 5)),
        [-1, 1].flatMap((s) => [0.3, 0.6, 0.85].map((z) => cyl(IR, 0.014, 0.014, 0.95, s * 1.42, 0.54, z, 5))),
        box(IR, 2.9, 0.05, 0.06, 0, 1.03, 1.08),
        [-1.42, 1.42].map((x) => box(IR, 0.05, 0.05, 1.1, x, 1.03, 0.55)),
        rbox('#8a5a44', 0.5, 0.22, 0.22, 0.03, -0.9, 0.2, 0.85),
        [0, 1, 2].map((i) => orb('#5f8f57', 0.13, -1.08 + i * 0.18, 0.42, 0.85, 1, 1, 1, 7, 5)),
      ),
  },
  ac: {
    n: 44,
    geo: () =>
      join(
        rbox('#d6d4d0', 0.82, 0.56, 0.34, 0.03, 0, 0, 0.22),
        cyl('#4a4c55', 0.21, 0.21, 0.02, 0, 0, 0, 16)
          .rotateX(PI / 2)
          .translate(0.14, 0, 0.395),
        [0.07, 0.13, 0.19].map((r) => paint(new THREE.TorusGeometry(r, 0.006, 4, 16).translate(0.14, 0, 0.41), '#c9c7c4')),
        [-0.3, 0.3].map((x) => box(IR, 0.04, 0.04, 0.4, x, -0.3, 0.2)),
        cyl('#8a8682', 0.015, 0.015, 0.5, 0.36, -0.4, 0.1, 5),
      ),
  },
  pipe: {
    n: 10,
    geo: () =>
      join(
        cyl('#7a7680', 0.06, 0.06, 1, 0, 0.5, 0.1, 8),
        [0, 0.5, 1].map((y) => ringG('#55525c', 0.068, 0.012, 0, y, 0.1)),
      ),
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
        [1.85, 2.6, 3.35].map((y) => ringG('#4a4048', 1.25, 0.025, 0, y, 0)),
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
        rbox('#b9b7b5', 2, 1.2, 1.6, 0.05, 0, 0.72, 0),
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
        rbox('#a5a3a2', 0.5, 0.5, 1.5, 0.03, 1.2, 0.5, 0),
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
        rbox(CONC, 2.5, 0.4, 1.8, 0.03, 0, 0.2, 0),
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
const AWN = ['#b5463c', '#2f6f6a', '#d9a441', '#3f5a8f', '#7a3f5f', '#4f7a48', '#e8ddc8'],
  SIGNC = ['#20242f', '#7a2a2a', '#1f4a48', '#c98a2f', '#2f3f7a', '#e3ddd2', '#5a2f5f'];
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
        for (const a of [-11, 11]) put('hedge', i * 44 + a, 0, j * 44 - a, 0, 1, 1, 1, '#5d7f45');
      }
      for (const [x, z, w, d, y0, h, color, win] of blocks[id]) {
        if (!win) continue;
        const kind = styleOf(x, z, y0),
          low = y0 === 0,
          top = y0 + h,
          covered = blocks[id].some((q) => q[7] && q[4] === top && q[0] === x && q[1] === z);
        FACE.forEach(([fx, fz, yaw]) => {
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
            if (low) {
              put('shop', px, 0.12, pz, yaw, st / 4);
              if (h01(Math.round(px * 3), Math.round(pz * 3), 700) < 0.62) put('shutter', px, 0.12, pz, yaw, st / 4);
              const c = (R() * 7) | 0;
              if (R() < 0.62) put('awning', px, 0.12, pz, yaw, st / 4, 1, 1, AWN[c]);
              put('sign', px, 0.12, pz, yaw, st / 4, 1, 1, SIGNC[(c + ((R() * 3) | 0)) % 7]);
            }
            for (let f = low ? 1 : 0; f < Math.min(h / 4, 11); f++) {
              const r = R();
              if (kind < 2 && r < 0.1) put('balcony', px, y0 + f * 4 + 0.5, pz, yaw, (st / 4) * 1.05);
              else if (kind < 3 && r > 0.93) put('ac', px + (fx ? 0 : 0.9), y0 + f * 4 + 0.45, pz + (fx ? 0.9 : 0), yaw);
            }
          }
          if (low && kind < 3 && R() < 0.5) {
            const t = len / 2 - 0.35;
            put('pipe', ox + (fx ? 0 : t), 0.1, oz + (fx ? t : 0), yaw, 1, h - 1, 1);
          }
        });
        if (kind < 3) {
          put('band', x, y0 + (low ? 4.05 : 0.1), z, 0, w + 0.5, 0.32, d + 0.5, '#e4d6c4');
          put('band', x, top - 1.5, z, 0, w + 0.7, 0.3, d + 0.7, '#e4d6c4');
          if (h > 24) put('band', x, y0 + Math.round(h / 8) * 4, z, 0, w + 0.36, 0.22, d + 0.36, '#d8cab9');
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
  const mat = surf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }), 'shop');
  for (const k in T) {
    const t = T[k],
      m = new THREE.InstancedMesh(t.geo(), k === 'sign' ? (signM = new THREE.MeshBasicMaterial({ vertexColors: true })) : (t.mat?.() ?? mat), t.n * 25);
    m.receiveShadow = true;
    m.castShadow = /awning|balcony|tank|hvac|garden|hedge/.test(k);
    if (t.tint) m.setColorAt(0, _c.set('#fff'));
    scene.add(m);
    t.slots = new Slots(m);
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
let signM;
// 밤에는 간판이 빛나고, 늦은 밤에는 상가 셔터가 내려온다
export function detailNight(k, h) {
  signM.color.setScalar(0.75 + k * 1.5);
  T.shutter.slots.mesh.visible = h >= 22 || h < 7;
}
export const updateDetail = () => pool.update(S.p.x, S.p.z, 1);
export const detailTypes = T,
  detailPlans = plans;
