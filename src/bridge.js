// 대교: 고딕 석탑 현수교와 강철 아치교. 상자는 구역 메시에 섞여 함께 그려지고 줄도 걸린다. 케이블과 석탑은 따로 만든 모양이다
import * as THREE from 'three';
import { BRIDGES, N, PITCH, SEA } from './land.js';
import { box, extra, into, solid, spire } from './city.js';
import { scene } from './view.js';

const STONE = '#6a625a',
  IRON = '#2b3534',
  GIRD = '#39403f';
const paint = (g, c) => {
  const k = new THREE.Color(c),
    n = g.attributes.position.count;
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [k.r, k.g, k.b][i % 3]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2).map((_, i) => (i & 1 ? 0.998 : 0.002)), 2));
  if (!g.index) g.setIndex([...Array(n).keys()]);
  return g;
};
const lamps = [],
  beacons = [];
export function buildBridges() {
  lamps.length = beacons.length = 0;
  for (const [ax, k, p, q, big] of BRIDGES) {
    const C = (k + 0.5) * PITCH,
      A = p * PITCH - 17,
      B = q * PITCH + 17,
      mid = (A + B) / 2,
      at = (s, t) => (ax ? [mid + s, C + t] : [C + t, mid + s]), // s 다리 길이 방향, t 폭 방향
      put = (s, t, l, w, y, h, c, hard = true, hook = false) => {
        const [x, z] = at(s, t);
        into(x, z);
        box(x, z, ax ? l : w, ax ? w : l, y, h, c, hard, false, hook);
      },
      mesh = (g, s, t, c) => {
        // 만든 모양은 x 가 폭, z 가 길이 방향
        const [x, z] = at(s, t);
        if (ax) g.rotateY(Math.PI / 2);
        extra(x, z, paint(g.translate(x, 0, z), c));
      },
      half = (B - A) / 2,
      tube = (f, s0, s1, r, n, m) => {
        for (const t of [-8.9, 8.9]) {
          const L = [];
          for (let i = 0; i <= n; i++) {
            const s = s0 + ((s1 - s0) * i) / n;
            L.push(new THREE.Vector3(0, f(s), ax ? -s : s));
          }
          mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L), n * 2, r, m), 0, t, IRON);
        }
      };
    // 바닥판, 보도, 난간을 겸한 옆 보
    for (let s = -half; s < half - 0.1; s += half / 3) {
      const m = s + half / 6,
        l = half / 3;
      put(m, 0, l, 17.4, -1.7, 1.64, GIRD);
      for (const t of [-7, 7]) put(m, t, l, 3.8, -0.06, 0.2, '#4c4947');
      for (const t of [-8.95, 8.95]) put(m, t, l, 0.3, -1.9, 3.05, IRON);
    }
    for (let s = -half + 2; s < half; s += 4) for (const t of [-9.15, 9.15]) put(s, t, 0.34, 0.24, -1.9, 3.2, IRON, false);
    const hang = (f, s0, s1) => {
      for (let s = s0; s <= s1; s += 4)
        for (const t of [-8.9, 8.9]) {
          const y = f(s);
          if (y > 2) put(s, t, 0.11, 0.11, 1, y - 1, IRON, false);
        }
    };
    if (big) {
      const T = 36,
        top = 44,
        low = 13,
        cable = (s) => (Math.abs(s) <= T ? low + (top - low) * (s / T) ** 2 : top - ((Math.abs(s) - T) / (half - T)) * (top - 1.3));
      tube(cable, -T, T, 0.3, 20, 6);
      tube(cable, T, half, 0.3, 4, 6);
      tube(cable, -half, -T, 0.3, 4, 6);
      hang(cable, -half + 2, half - 2);
      for (let s = -half + 3; s < half; s += 6) for (const t of [-8.9, 8.9]) lamps.push([...at(s, t), cable(s) + 0.45]);
      for (const s of [-T, T]) {
        // 석탑: 차도 위의 뾰족 아치와 그 위의 쌍둥이 창
        const O = new THREE.Shape([[-9.6, -1], [9.6, -1], [9.3, 20], [9.3, 46], [-9.3, 46], [-9.3, 20]].map(([x, y]) => new THREE.Vector2(x, y))),
          arch = (x, w, y0, y1, y2) => O.holes.push(new THREE.Path().moveTo(x - w, y0).lineTo(x - w, y1).quadraticCurveTo(x - w * 0.86, y2 - (y2 - y1) * 0.25, x, y2).quadraticCurveTo(x + w * 0.86, y2 - (y2 - y1) * 0.25, x + w, y1).lineTo(x + w, y0));
        arch(0, 5.3, -0.5, 9, 15.5);
        arch(-3.4, 2.1, 21, 32, 37);
        arch(3.4, 2.1, 21, 32, 37);
        mesh(new THREE.ExtrudeGeometry(O, { depth: 4.6, bevelSize: 0.22, bevelThickness: 0.3, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -2.3), s, 0, STONE);
        put(s, 0, 7.4, 21.4, SEA - 2, 1 - SEA, STONE); // 물속 받침
        for (const t of [-7.5, 7.5]) {
          const [x, z] = at(s, t);
          solid(x, z, ax ? 5 : 4.2, ax ? 4.2 : 5, 0, 46, true);
          put(s, t * 1.22, 3, 1.1, 0, 30, STONE, false); // 버팀벽
        }
        {
          const [x, z] = at(s, 0);
          solid(x, z, ax ? 5 : 15, ax ? 15 : 5, 15.5, 5.5, true);
          solid(x, z, ax ? 5 : 2.4, ax ? 2.4 : 5, 21, 25, true);
          solid(x, z, ax ? 5 : 15, ax ? 15 : 5, 37, 9, true);
        }
        put(s, 0, 6.4, 20.4, 18, 0.9, STONE, false);
        put(s, 0, 6.6, 20.6, 40.4, 0.9, STONE, false);
        put(s, 0, 7, 21, 46, 1.2, STONE);
        for (const t of [-8.9, 0, 8.9]) {
          const [x, z] = at(s, t);
          into(x, z);
          spire(x, z, t ? 2.4 : 4, t ? 2.4 : 4, 47.2, t ? 7 : 11, '#24272c');
          beacons.push([x, z, t ? 54.6 : 58.6]);
        }
      }
      for (const s of [-50, -18, 0, 18, 50]) gate(s, 12.5);
    } else {
      const rise = 19,
        arc = (s) => 1 + rise * (1 - (s / half) ** 2);
      tube(arc, -half, half, 0.62, 14, 5);
      hang(arc, -half + 3, half - 3);
      for (let i = 0; i < 13; i++) {
        // 줄이 걸리는 상자는 아치를 토막 내어 따라간다
        const s = -half + ((i + 0.5) * 2 * half) / 13,
          a = arc(s - half / 13),
          b = arc(s + half / 13);
        for (const t of [-8.9, 8.9]) {
          const [x, z] = at(s, t);
          solid(x, z, ax ? (2 * half) / 13 : 0.9, ax ? 0.9 : (2 * half) / 13, Math.min(a, b) - 0.5, Math.abs(a - b) + 1, true);
          lamps.push([x, z, (a + b) / 2 + 0.9]);
        }
        if (Math.min(a, b) > 9) put(s, 0, 0.7, 17.4, (a + b) / 2 - 0.4, 0.8, IRON, true, true);
      }
      beacons.push([...at(0, -8.9), rise + 2.2], [...at(0, 8.9), rise + 2.2]);
    }
    // 차도 위를 가로지르는 강철 문틀. 다리를 건너며 줄을 걸 자리다
    function gate(s, h) {
      for (const t of [-8.9, 8.9]) put(s, t, 0.7, 0.7, 0, h, IRON, true, true);
      put(s, 0, 0.7, 18.4, h, 0.6, IRON, true, true);
      put(s, 0, 0.7, 18.4, h + 1.4, 0.4, IRON, true, true);
      for (let t = -8; t <= 8; t += 2) put(s, t, 0.3, 0.3, h + 0.5, 1, IRON, false);
    }
  }
  place(lampM, lamps, 1);
  place(beaconM, beacons, 1);
}
const dot = (r, n, c) => {
  const m = new THREE.InstancedMesh(new THREE.OctahedronGeometry(r, 1), new THREE.MeshBasicMaterial({ color: c }), n);
  m.frustumCulled = false;
  scene.add(m);
  return m;
};
const lampM = dot(0.3, 420, 0xffc98a),
  beaconM = dot(0.55, 48, 0xff2a1a),
  _m = new THREE.Matrix4();
function place(m, L) {
  m.count = Math.min(L.length, m.instanceMatrix.count);
  for (let i = 0; i < m.count; i++) m.setMatrixAt(i, _m.makeTranslation(L[i][0], L[i][2], L[i][1]));
  m.instanceMatrix.needsUpdate = true;
}
// 케이블을 따라 달린 전구와 꼭대기의 붉은 경고등
export function bridgeNight(k, t) {
  lampM.visible = k > 0.1;
  lampM.material.color.setRGB(5 * k, 3.3 * k, 1.6 * k);
  beaconM.material.color.setRGB(0.25 + 9 * k * Math.max(0, Math.sin(t * 2.2)) ** 3, 0.02, 0.01);
}
