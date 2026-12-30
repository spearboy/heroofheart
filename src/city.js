import { lettering } from './letters.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { facades, paving, road, waves } from './textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { $, G, PI, Q, R, S, clamp, lerp, rnd } from './core.js';
import { Q as GQ, hemi, onGfx, renderer, scene, sky, sun } from './view.js';
import { U, crown, leafMaterial, surf } from './surface.js';

export const PITCH = 44,
  N = 29,
  SIDE = 2 * N + 1,
  EDGE = PITCH * (N + 0.5), // 육지 끝. 그 밖은 바다
  LIMIT = PITCH * (N - 0.6),
  boxes = [],
  blocks = [],
  cells = [];
export const cellOf = (v) => clamp(Math.round(v / PITCH), -N, N) + N;
// 좌표 범위에 걸친 블록의 상자만 돌려준다
export function near(x0, z0, x1, z1) {
  const a = cellOf(Math.min(x0, x1) - R),
    b = cellOf(Math.max(x0, x1) + R),
    c = cellOf(Math.min(z0, z1) - R),
    d = cellOf(Math.max(z0, z1) + R);
  if (a === b && c === d) return cells[a * SIDE + c];
  const o = [];
  for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const q of cells[i * SIDE + j]) o.push(q);
  return o;
}
export const hash = (i, j, k) => {
  let h = Math.imul(i + 101, 374761393) ^ Math.imul(j + 211, 668265263) ^ Math.imul(k + 7, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) % 2147483646) + 1;
};
export const h01 = (i, j, k) => hash(i, j, k) / 2147483647,
  sm = (t) => t * t * (3 - 2 * t);
export function field(x, y, k) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = sm(x - i),
    v = sm(y - j);
  return lerp(lerp(h01(i, j, k), h01(i + 1, j, k), u), lerp(h01(i, j + 1, k), h01(i + 1, j + 1, k), u), v);
} // 부드러운 지역 차이
// 부드러운 지역 차이
export let zone = 0.5,
  recs;
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export let TINT = ['#c98a7a', '#8f86b8', '#d8b08c', '#6f8fa6', '#b7788f', '#a9a0c0', '#cfa27a'];
export function box(x, z, w, d, y0, h, color, solid = true, win = false, hookable = win) {
  recs.push([x, z, w, d, y0, h, color, win]);
  if (solid) {
    const b = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1: y0 + h, hook: hookable };
    boxes.push(b);
    for (let i = cellOf(b.x0); i <= cellOf(b.x1); i++) for (let j = cellOf(b.z0); j <= cellOf(b.z1); j++) cells[i * SIDE + j].push(b);
  }
}
export function boxGeo([x, z, w, d, y0, h, color, win]) {
  const g = new THREE.BoxGeometry(w, h, d),
    uv = g.attributes.uv,
    c = new THREE.Color(color),
    col = new Float32Array(72),
    v = Math.round(h / 4) / 8;
  for (let i = 0; i < 24; i++) {
    const f = i >> 2,
      side = f !== 2 && f !== 3;
    if (side && win) uv.setXY(i, (uv.getX(i) * Math.round((f < 2 ? d : w) / 4)) / 8, uv.getY(i) * v);
    else uv.setXY(i, 0.002, 0.998);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g.translate(x, y0 + h / 2, z);
}
export function building(x, z, w, d, h) {
  const c = TINT[(rnd() * TINT.length) | 0];
  h = Math.round(h / 4) * 4;
  box(x, z, w, d, 0, h, c, true, true);
  box(x, z, w + 0.5, d + 0.5, h - 0.8, 0.78, '#b9aa98', false);
  box(x + (rnd() - 0.5) * w * 0.5, z + (rnd() - 0.5) * d * 0.5, 3, 2.4, h, 1.8, '#8d8f90');
  if (rnd() < 0.5) box(x - w * 0.3, z + d * 0.28, 2.2, 2.2, h, 3.4, '#6b6663');
}
export function tower(x, z) {
  let y = 0,
    w = 28;
  const c = TINT[(rnd() * TINT.length) | 0];
  for (let k = 0; k < 4; k++) {
    const h = [52, 40, 32, 24][k] + ((rnd() * 4) | 0) * 4;
    box(x, z, w, w, y, h, c, true, true);
    box(x, z, w + 0.5, w + 0.5, y + h - 0.8, 0.78, '#b9aa98', false);
    y += h;
    w -= 6;
  }
  box(x, z, 1.6, 1.6, y, 26, '#b9bcbe', true, false, true);
} // 멀리서도 보이는 랜드마크
// 멀리서도 보이는 랜드마크
export const parks = new Set(), // 공원 블록 번호 (i + N) * SIDE + j + N
  GROVE = [[-12.5, -5.5], [-12.5, 5.5], [12.5, -5.5], [12.5, 5.5], [-5.5, 12.5], [5.5, -12.5], [-11.6, -11.6], [11.6, 11.6]]; // 공원 안 나무 자리
export function park(x, z) {
  parks.add(cellOf(x) * SIDE + cellOf(z));
  box(x, z, 33, 33, 0, 0.14, '#6f9a72', false);
  box(x, z, 7, 7, 0, 3.2, '#a89f95');
  // 기념 기둥. 둥근 겉모습과 화단은 cityDetail.js 의 garden 이 가까이에서 덧씌운다
  box(x, z, 1.6, 1.6, 3.2, 30, '#b5aea4', true, false, true);
  recs[recs.length - 1].splice(2, 2, 0.9, 0.9);
  for (const a of [-11, 11]) box(x + a, z - a, 4, 1.2, 0, 0.7, '#9a938a');
}
export function cityBlock(x, z) {
  if (rnd() < 0.012) return tower(x, z);
  if (rnd() < 0.045) return park(x, z);
  const H = () => 20 + zone * zone * 44 + rnd() * rnd() * (30 + zone * 52) + (rnd() < 0.1 ? 24 : 0),
    k = rnd();
  if (k < 0.35) building(x, z, 28, 28, H());
  else if (k < 0.7) {
    const s = rnd() < 0.5;
    for (const e of [-7.5, 7.5]) s ? building(x + e, z, 13, 28, H()) : building(x, z + e, 28, 13, H());
  } else for (const a of [-7.5, 7.5]) for (const b of [-7.5, 7.5]) building(x + a, z + b, 13, 13, H());
}
export const CITY = {
  name: '네온하르트 시티',
  en: 'NEONHART CITY',
  seed: 7,
  sky: [0xf08f70, 0x9e5c8f, 0x332e6b, 0xff9940],
  fog: 0xe79a86,
  sun: [0xffc48a, 3.2],
  hemi: [0xffd9c4, 0x54407a, 1.9],
  tint: ['#b0715f', '#a39c98', '#c9b196', '#7e8b94', '#8e6258', '#bcb4ac', '#b8946f', '#6f6a70', '#d3c8b8'],
};
export const styleOf = (x, z, y0) => (y0 > 0 || h01(Math.round(x), Math.round(z), 41) > 0.82 ? 3 : hash(Math.round(x), Math.round(z), 42) % 3); // 외벽: 벽돌, 석재, 콘크리트, 유리
export const snowU = U.uSnow;
const wallMaps = (m, f) => {
  for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) m[k]?.dispose();
  Object.assign(m, { map: f.map, normalMap: f.normalMap, roughnessMap: f.rm, metalnessMap: f.rm, emissiveMap: f.em });
};
export const cityMats = facades().map((f) => {
  const m = new THREE.MeshStandardMaterial({ emissive: 0xffffff, emissiveIntensity: 0.95, vertexColors: true, roughness: 1, metalness: 1 });
  wallMaps(m, f);
  return surf(m, 'wall');
});
const preM = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
export const CH = 5,
  chunks = new Map(); // 구역 = 5x5 블록. 가까운 구역만 메시로 만든다
// 구역 = 5x5 블록. 가까운 구역만 메시로 만든다
export function streamCity(x, z, all) {
  const n = Math.ceil(SIDE / CH),
    want = [];
  const dist = (a, b) => {
    const x0 = (a * CH - N - 0.5) * PITCH,
      z0 = (b * CH - N - 0.5) * PITCH,
      w = CH * PITCH;
    return Math.hypot(Math.max(x0 - x, 0, x - x0 - w), Math.max(z0 - z, 0, z - z0 - w));
  };
  for (const [k, m] of chunks)
    if (dist(m.a, m.b) > GQ.view + 120) {
      scene.remove(m.mesh);
      m.mesh.children.forEach((o) => o.geometry.dispose());
      chunks.delete(k);
    }
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) {
      const q = dist(a, b);
      if (q < GQ.view && !chunks.has(a * n + b)) want.push([q, a, b]);
    }
  want.sort((p, q) => p[0] - q[0]);
  for (const [, a, b] of all ? want : want.slice(0, 1)) {
    const by = [[], [], [], []];
    for (let i = a * CH; i < Math.min(SIDE, a * CH + CH); i++)
      for (let j = b * CH; j < Math.min(SIDE, b * CH + CH); j++)
        for (const q of blocks[i * SIDE + j]) by[q[7] ? styleOf(q[0], q[1], q[4]) : 2].push(boxGeo(q));
    const mesh = new THREE.Group();
    by.forEach((G, i) => {
      if (!G.length) return;
      const o = new THREE.Mesh(mergeGeometries(G), cityMats[i]);
      G.forEach((g) => g.dispose());
      o.castShadow = o.receiveShadow = true;
      // 벽 무늬 계산이 비싸 깊이만 먼저 그려 두고 보이는 벽만 칠한다
      const pre = new THREE.Mesh(o.geometry, preM);
      pre.renderOrder = -2;
      mesh.add(o, pre);
    });
    scene.add(mesh);
    chunks.set(a * n + b, { a, b, mesh });
  }
}
export let treeAt = '';
let leafPal = ['#5f8f7a'];
export const setLeaves = (p) => {
  leafPal = p;
  treeAt = '';
};
export function layTrees(x, z) {
  const ci = Math.round(x / PITCH),
    cj = Math.round(z / PITCH),
    key = ci + ',' + cj;
  // 도로판과 보도판은 육지 밖으로 나가지 않는다
  ground.position.set(clamp(ci, 10 - N, N - 10) * PITCH, 0, clamp(cj, 10 - N, N - 10) * PITCH);
  walk.position.set(clamp(ci, 4 - N, N - 4) * PITCH, 0, clamp(cj, 4 - N, N - 4) * PITCH);
  sea.position.set(ci * PITCH, SEA, cj * PITCH);
  if (key === treeAt) return;
  treeAt = key;
  let n = 0;
  const C = leafPal;
  for (let i = ci - TR; i <= ci + TR; i++)
    for (let j = cj - TR; j <= cj + TR; j++)
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) > 2 && Math.abs(i) <= N && Math.abs(j) <= N)
        for (let k = 0; k < 4; k++) {
          const s = k & 1 ? 7.5 : -7.5,
            X = i * PITCH + (k < 2 ? s : 16.15),
            Z = j * PITCH + (k < 2 ? 16.15 : s),
            q = 0.8 + h01(i, j, k) * 0.5;
          trunkM.setMatrixAt(n, M4.makeTranslation(X, 1.2, Z));
          leafM.setMatrixAt(n, M4.makeScale(q, q * 1.2, q).setPosition(X, 3.2, Z));
          leafM.setColorAt(n, _tc.set(C[hash(i, j, k + 9) % 5]));
          n++;
        }
  // 먼 공원의 나무
  for (const id of parks) {
    const i = ((id / SIDE) | 0) - N,
      j = (id % SIDE) - N,
      d = Math.max(Math.abs(i - ci), Math.abs(j - cj));
    if (d < 3 || d > TR) continue;
    GROVE.forEach(([x0, z0], k) => {
      if (n >= CAP) return;
      const q = 0.95 + h01(i, j, k + 40) * 0.4,
        X = i * PITCH + x0,
        Z = j * PITCH + z0;
      trunkM.setMatrixAt(n, M4.makeTranslation(X, 1.2, Z));
      leafM.setMatrixAt(n, M4.makeScale(q, q * 1.2, q).setPosition(X, 3.2, Z));
      leafM.setColorAt(n++, _tc.set(C[hash(i, j, k + 9) % 5]));
    });
  }
  trunkM.count = leafM.count = n;
  trunkM.instanceMatrix.needsUpdate = leafM.instanceMatrix.needsUpdate = leafM.instanceColor.needsUpdate = true;
}
export const TR = 6,
  CAP = 13 * 13 * 4 + 160;
export const _tc = new THREE.Color();
/* 지역: 도시를 16개 구로 나눈다. 경계는 항상 도로를 따라간다 */
export const ZN = 4,
  ZONES =
    '벨카란 BELKARAN,오르페온 ORPHEON,카셀른 KASSELN,루멘하임 LUMENHEIM,발테리아 VALTERIA,세라핀 SERAPHIN,아스테르 ASTER,모르간트 MORGANT,실버레인 SILVERLANE,헬리오스 HELIOS,베스페라 VESPERA,테네브리 TENEBRI,아르젠트 ARGENT,코르바스 CORVAS,엘드리온 ELDRION,옵시디안 OBSIDIAN'
      .split(',')
      .map((q) => {
        const [ko, en] = q.split(' ');
        return { ko: ko + '구', en };
      });
export const zoneOf = new Uint8Array(SIDE * SIDE),
  zoneMid = [],
  BASES = []; // 구역마다 기지 하나
export function layZones(sd) {
  const c = [];
  for (let a = 0; a < ZN; a++)
    for (let b = 0; b < ZN; b++)
      c.push([((a + 0.5 + (h01(a, b, sd + 31) - 0.5) * 0.75) * SIDE) / ZN, ((b + 0.5 + (h01(a, b, sd + 57) - 0.5) * 0.75) * SIDE) / ZN]);
  const sum = c.map(() => [0, 0, 0]);
  for (let i = 0; i < SIDE; i++)
    for (let j = 0; j < SIDE; j++) {
      let best = 0,
        bd = 1e9;
      c.forEach(([x, y], k) => {
        const q = (x - i - 0.5) ** 2 + (y - j - 0.5) ** 2;
        if (q < bd) {
          bd = q;
          best = k;
        }
      });
      zoneOf[i * SIDE + j] = best;
      const m = sum[best];
      m[0] += i;
      m[1] += j;
      m[2]++;
    }
  sum.forEach((m, k) => (zoneMid[k] = [(m[0] / m[2] - N) * PITCH, (m[1] / m[2] - N) * PITCH]));
}
export const zoneAt = (x, z) => zoneOf[cellOf(x) * SIDE + cellOf(z)];
export let zoneT = 0;
export let zoneWait = 0;
// 경계에서 이름이 깜빡이지 않도록 잠깐 머문 뒤에 바꾼다
export function watchZone(dt) {
  const k = zoneAt(S.p.x, S.p.z);
  if (k !== G.nextZone) {
    G.nextZone = k;
    zoneWait = G.curZone < 0 ? 0 : 0.35;
  }
  if (k !== G.curZone && (zoneWait -= dt) <= 0) {
    G.curZone = k;
    const q = ZONES[k],
      e = $('zone');
    e.children[0].innerHTML = lettering(q.ko);
    e.children[1].textContent = q.en;
    e.classList.toggle('on', true);
    zoneT = 2.8;
  }
  if (zoneT > 0 && (zoneT -= dt) <= 0) $('zone').classList.toggle('on', false);
}
export function buildCity() {
  const m = CITY,
    raw = THREE.LinearSRGBColorSpace,
    u = sky.material.uniforms;
  TINT = m.tint;
  boxes.length = 0;
  treeAt = '';
  for (let i = 0; i < SIDE * SIDE; i++) {
    blocks[i] = [];
    cells[i] = [];
  }
  for (const c of chunks.values()) {
    scene.remove(c.mesh);
    c.mesh.children.forEach((o) => o.geometry.dispose());
  }
  chunks.clear();
  parks.clear();
  layZones(m.seed);
  BASES.length = 0;
  zoneMid.forEach(([x, z], k) => {
    let best = null,
      bd = 1e9;
    for (let i = 1 - N; i < N; i++)
      for (let j = 1 - N; j < N; j++) {
        const d = Math.hypot(i * PITCH - x, j * PITCH - z);
        if (d < bd && (i || j) && zoneOf[(i + N) * SIDE + j + N] === k) {
          bd = d;
          best = { i, j, x: i * PITCH, z: j * PITCH, zone: k };
        }
      }
    BASES.push(best);
  });
  G.curZone = G.nextZone = -1;
  for (let i = -N; i <= N; i++)
    for (let j = -N; j <= N; j++) {
      const x = i * PITCH,
        z = j * PITCH;
      recs = blocks[(i + N) * SIDE + j + N];
      G.seed = hash(i, j, m.seed);
      zone = field(i / 6, j / 6, m.seed);
      const bz = BASES.find((b) => b.i === i && b.j === j);
      if (bz) {
        // 기지: 낮은 본부 건물과 광장
        box(x, z, 33, 33, 0, 0.14, '#8f8a96', false);
        box(x, z, 12, 12, 0, 7, '#6d7690', true, true, false);
        box(x, z + 8.9, 1.5, 0.7, 0, 1.2, '#23252f');
      } else if (i || j) cityBlock(x, z);
      else building(x, z, 28, 28, 32);
      cells[(i + N) * SIDE + j + N].push({ x0: x - 17, x1: x + 17, z0: z - 17, z1: z + 17, y0: -0.2, y1: 0.12, hook: false });
    }
  ['a', 'b', 'c0', 'g'].forEach((n, i) => u[n].value.setHex(m.sky[i], raw));
  scene.fog.color.set(m.fog);
  sun.color.set(m.sun[0]);
  sun.intensity = m.sun[1];
  hemi.color.set(m.hemi[0]);
  hemi.groundColor.set(m.hemi[1]);
  hemi.intensity = m.hemi[2];
}
export const M4 = new THREE.Matrix4();
const walk = new THREE.Group();
const flat = (m, make, n) => {
  // 길과 보도의 그림을 (다시) 입힌다
  const t = make();
  for (const k of ['map', 'normalMap', 'roughnessMap']) m[k]?.dispose();
  for (const q of [t.map, t.normalMap, t.rm]) q.repeat.set(n, n);
  return Object.assign(m, { map: t.map, normalMap: t.normalMap, roughnessMap: t.rm, roughness: 1 });
};
export const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(PITCH * 21, PITCH * 21),
  flat(new THREE.MeshStandardMaterial(), () => road(PITCH), 21),
);
// 가까운 보도는 연석이 있는 실제 두께로 (멀리서는 도로 그림의 보도 색이 대신한다)
{
  const top = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(33.5, 33.5).rotateX(-PI / 2).translate(0, 0.125, 0),
    flat(new THREE.MeshStandardMaterial(), paving, 8.4),
    81,
  );
  const L = [];
  for (let s = 0; s < 4; s++) L.push(new RoundedBoxGeometry(34, 0.16, 0.27, 1, 0.03).translate(0, 0.045, 16.865).rotateY((s * PI) / 2));
  const curb = new THREE.InstancedMesh(mergeGeometries(L), new THREE.MeshStandardMaterial({ color: 0x8f8a88, roughness: 0.8 }), 81);
  for (let i = 0; i < 81; i++) {
    M4.makeTranslation(((i % 9) - 4) * PITCH, 0, (((i / 9) | 0) - 4) * PITCH);
    top.setMatrixAt(i, M4);
    curb.setMatrixAt(i, M4);
  }
  for (const m of [top, curb]) {
    m.receiveShadow = true;
    m.frustumCulled = false;
    walk.add(m);
  }
  scene.add(walk);
}
export const streetMats = [ground.material, ...walk.children.map((m) => m.material)];
streetMats.forEach((m) => surf(m, 'street'));
// 등급이 바뀌면 그림을 새 해상도로 다시 그린다
let texAt = GQ.tex;
onGfx(() => {
  if (texAt === GQ.tex) return;
  texAt = GQ.tex;
  facades().forEach((f, i) => wallMaps(cityMats[i], f));
  flat(ground.material, () => road(PITCH), 21);
  flat(walk.children[0].material, paving, 8.4);
});
// 바다와 방파제
export const SEA = -1.6;
export const sea = new THREE.Mesh(
  new THREE.PlaneGeometry(2400, 2400).rotateX(-PI / 2),
  new THREE.MeshStandardMaterial({ color: 0x1b4a5c, roughness: 0.16, metalness: 0.1, normalMap: waves() }),
);
sea.material.normalMap.repeat.set(150, 150);
sea.position.y = SEA;
scene.add(sea);
{
  const L = [],
    w = 2 * EDGE;
  for (let s = 0; s < 4; s++) {
    L.push(new THREE.BoxGeometry(w + 1.2, 7, 1.2).translate(0, -3.38, EDGE + 0.1).rotateY((s * PI) / 2));
    L.push(new THREE.BoxGeometry(w + 0.6, 0.06, 0.08).translate(0, 1.02, EDGE).rotateY((s * PI) / 2));
    for (let i = -58; i <= 58; i++) L.push(new THREE.BoxGeometry(0.09, 0.95, 0.09).translate(i * 22, 0.55, EDGE).rotateY((s * PI) / 2));
  }
  const m = new THREE.Mesh(mergeGeometries(L), new THREE.MeshStandardMaterial({ color: 0x8d8790, roughness: 0.9 }));
  m.receiveShadow = true;
  scene.add(m);
}
ground.rotation.x = -PI / 2;
ground.receiveShadow = true;
ground.renderOrder = 1;
for (const m of walk.children) m.renderOrder = 1;
scene.add(ground);
export let trunkM, leafM;
// 가로수와 자동차
{
  const n = CAP;
  trunkM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.18, 2.4, 6), new THREE.MeshStandardMaterial({ color: 0x6b4a52 }), n);
  leafM = new THREE.InstancedMesh(crown(26, 1.7), leafMaterial(), n);
  trunkM.frustumCulled = leafM.frustumCulled = false;
  leafM.castShadow = true;
  scene.add(trunkM, leafM);
}
