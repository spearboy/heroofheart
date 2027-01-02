import { lettering } from './letters.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { baked, facades, paving, road } from './textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { $, G, PI, Q, R, S, clamp, lerp, rnd } from './core.js';
import { Q as GQ, hemi, onGfx, renderer, scene, sky, sun } from './view.js';
import { U, crown, leafMaterial, surf } from './surface.js';
import { BANKS, BRIDGES, DECKS, EDGE, LAND, N, PITCH, SEA, SIDE, cellOf, land, wet } from './land.js';
import { buildBridges } from './bridge.js';
import { circusLot } from './circus.js';
export { EDGE, LAND, DECKS, N, PITCH, SEA, SIDE, cellOf, drivable, land, shore, wet } from './land.js';

export const boxes = [],
  blocks = [],
  cells = [];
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
// 부딪히고 줄이 걸리는 상자만 놓는다
export function solid(x, z, w, d, y0, h, hook = false) {
  const b = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1: y0 + h, hook };
  boxes.push(b);
  for (let i = cellOf(b.x0); i <= cellOf(b.x1); i++) for (let j = cellOf(b.z0); j <= cellOf(b.z1); j++) cells[i * SIDE + j].push(b);
}
export function box(x, z, w, d, y0, h, color, hard = true, win = false, hookable = win) {
  recs.push([x, z, w, d, y0, h, color, win]);
  if (hard) solid(x, z, w, d, y0, h, hookable);
}
// 그 자리의 칸에 이어서 짓는다
export const into = (x, z) => (recs = blocks[cellOf(x) * SIDE + cellOf(z)]);
// 상자가 아닌 모양(다리의 케이블과 석탑)
const extras = new Map();
export const extra = (x, z, g) => {
  const id = cellOf(x) * SIDE + cellOf(z);
  extras.get(id)?.push(g) ?? extras.set(id, [g]);
};
// 위로 갈수록 좁아지는 지붕. tx, tz 는 꼭대기에 남는 비율(한쪽만 0 이면 박공지붕). 밟는 면은 세 층 계단으로 맞춘다
export const spire = (x, z, w, d, y0, h, color, tx = 0.04, tz = tx) => recs.push([x, z, w, d, y0, h, color, false, tx, tz]);
function roof(x, z, w, d, y0, h, color, tx, tz) {
  spire(x, z, w, d, y0, h, color, tx, tz);
  for (let k = 0; k < 3; k++) solid(x, z, w * lerp(1, tx, (k + 0.5) / 3), d * lerp(1, tz, (k + 0.5) / 3), y0 + (h * k) / 3, h / 3);
}
export function boxGeo([x, z, w, d, y0, h, color, win, tx, tz, cap]) {
  const g = new THREE.BoxGeometry(w, h, d),
    uv = g.attributes.uv,
    c = new THREE.Color(color),
    col = new Float32Array(72),
    v = Math.round(h / 4) / 8;
  if (tx != null) {
    // 위로 갈수록 좁아지는 첨탑
    const p = g.attributes.position;
    for (let i = 0; i < 24; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * tx, p.getY(i), p.getZ(i) * tz);
    g.computeVertexNormals();
  }
  if (cap != null) {
    // 난간의 윗면은 안쪽으로 조금 기운다: 빗물이 지붕으로 흐르고, 벽 셰이더가 지붕 마감 대신 돌 이음매를 그린다
    const p = g.attributes.position;
    for (let i = 0; i < 24; i++) if (p.getY(i) > 0 && p.getComponent(i, cap & 2) * (cap & 1 ? 1 : -1) > 0) p.setY(i, h / 2 - 0.07);
    g.computeVertexNormals();
    g.setIndex([...g.index.array].filter((_, i) => (i < 18 || i > 23) && !(cap & 2 && i < 12))); // 보이지 않는 밑면과, 옆 난간에 맞닿은 두 끝은 뺀다
  }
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
const TRIM = '#6b645c',
  SLATE = '#24272c';
// 지붕 둘레의 낮은 돌난간. 0.3m 보다 낮아 뛰다 걸리지 않고 저절로 딛고 넘는다(moves.js 의 collide). 마지막 칸은 윗면이 기우는 안쪽(0 -x, 1 +x, 2 -z, 3 +z)
function rim(x, z, w, d, y) {
  for (const s of [0, 1]) {
    const e = s ? -1 : 1;
    box(x + (e * (w - 0.35)) / 2, z, 0.35, d, y, 0.28, TRIM);
    recs.at(-1)[10] = s;
    box(x, z + (e * (d - 0.35)) / 2, w - 0.7, 0.35, y, 0.28, TRIM);
    recs.at(-1)[10] = s + 2;
  }
}
// crown: 뾰족한 첨탑을 올릴 확률
export function building(x, z, w, d, h, crown = 0) {
  const c = TINT[(rnd() * TINT.length) | 0],
    q = h01(Math.round(x), Math.round(z), 77);
  h = Math.round(h / 4) * 4;
  box(x, z, w, d, 0, h, c, true, true);
  box(x, z, w + 0.5, d + 0.5, h - 0.8, 0.78, TRIM, false);
  rim(x, z, w, d, h);
  // 계단실과 기계실. 문과 처마는 cityDetail.js 의 dressRoof 가 입힌다. 위에 탑이나 한 단 물러선 층이 서는 지붕에서는 그 속에 묻히거나 벽으로 삐져나오므로 난수만 쓰고 세우지 않는다
  const step = h > 48 && q > 0.45,
    X = x + (rnd() - 0.5) * w * 0.5,
    Z = z + (rnd() - 0.5) * d * 0.5,
    lift = rnd() < 0.5;
  if (q >= crown && !step) {
    box(X, Z, 3, 2.4, h, 2.5, '#5d5953');
    if (lift) box(x - w * 0.3, z + d * 0.28, 2.2, 2.2, h, 3.4, '#55514c');
  }
  if (q < crown) crownTop(x, z, w, d, h, c);
  else if (step) {
    // 한 단 물러선 옥상층과 안테나
    const k = 8 + ((q * 97) % 3 | 0) * 4;
    box(x, z, w * 0.66, d * 0.66, h, k, c, true, true);
    box(x, z, w * 0.66 + 0.5, d * 0.66 + 0.5, h + k - 0.8, 0.78, TRIM, false);
    rim(x, z, w * 0.66, d * 0.66, h + k);
    if (q > 0.75) box(x, z, 0.5, 0.5, h + k, 16, '#3a3d42');
  }
}
// 구시가 건물의 꼭대기: 한 단 물러선 탑, 가파른 슬레이트 지붕, 네 귀퉁이의 작은 첨탑
function crownTop(x, z, w, d, y, c) {
  const a = w * 0.62,
    b = d * 0.62,
    t = Math.min(a, b) * (1.1 + h01(Math.round(x), Math.round(z), 78));
  box(x, z, a, b, y, 8, c, true, true);
  box(x, z, a + 0.7, b + 0.7, y + 7.5, 0.8, TRIM, false);
  roof(x, z, a, b, y + 8.3, t, SLATE, 0.04, 0.04);
  spire(x, z, 0.3, 0.3, y + 8 + t * 0.93, 5, SLATE, 0.1);
  for (const e of [-1, 1])
    for (const f of [-1, 1]) {
      const X = x + e * (w / 2 - 0.75),
        Z = z + f * (d / 2 - 0.75);
      box(X, Z, 1.25, 1.25, y, 2.3, TRIM);
      spire(X, Z, 1.6, 1.6, y + 2.3, 4.2, SLATE);
    }
}
export function tower(x, z) {
  let y = 0,
    w = 28;
  const c = TINT[(rnd() * TINT.length) | 0];
  for (let k = 0; k < 4; k++) {
    const h = [52, 40, 32, 24][k] + ((rnd() * 4) | 0) * 4;
    box(x, z, w, w, y, h, c, true, true);
    box(x, z, w + 0.5, w + 0.5, y + h - 0.8, 0.78, TRIM, false);
    rim(x, z, w, w, y + h);
    for (const e of [-1, 1]) for (const f of [-1, 1]) spire(x + e * (w / 2 - 0.8), z + f * (w / 2 - 0.8), 1.7, 1.7, y + h, 6.5, SLATE);
    y += h;
    w -= 6;
  }
  box(x, z, 1.6, 1.6, y, 26, SLATE, true, false, true);
  recs.pop();
  spire(x, z, 7, 7, y, 34, SLATE, 0.02);
} // 멀리서도 보이는 랜드마크
// 멀리서도 보이는 랜드마크
export const parks = new Set(), // 공원 블록 번호 (i + N) * SIDE + j + N
  GROVE = [[-12.5, -5.5], [-12.5, 5.5], [12.5, -5.5], [12.5, 5.5], [-5.5, 12.5], [5.5, -12.5], [-11.6, -11.6], [11.6, 11.6]]; // 공원 안 나무 자리
export function park(x, z) {
  parks.add(cellOf(x) * SIDE + cellOf(z));
  box(x, z, 33, 33, 0, 0.14, '#4c6349', false);
  box(x, z, 7, 7, 0, 3.2, '#6d665f');
  // 기념 기둥. 둥근 겉모습과 화단은 cityDetail.js 의 garden 이 가까이에서 덧씌운다
  box(x, z, 1.6, 1.6, 3.2, 30, '#77716a', true, false, true);
  recs[recs.length - 1].splice(2, 2, 0.9, 0.9);
  for (const a of [-11, 11]) box(x + a, z - a, 4, 1.2, 0, 0.7, '#5f5a55');
}
// 지역 성격: 0 도심 1 주거 2 구시가 3 항만. ZONES 순서를 따른다
export const DISTRICT = [3, 1, 2, 1, 0, 0, 1, 2, 0, 0, 2, 3, 1, 0, 1, 3],
  DNAME = ['도심', '주거 구역', '구시가', '항만 구역'],
  // 구역 성격별 가로등 빛깔(선형 RGB): 도심은 찬 흰빛, 주거는 따뜻한 흰빛, 구시가는 호박색, 항만은 수은등의 푸르스름한 초록
  LAMPC = [[0.78, 0.92, 1], [1, 0.8, 0.55], [1, 0.62, 0.27], [0.66, 1, 0.84]],
  kindAt = (x, z) => DISTRICT[zoneAt(x, z)];
const pick = (L) => L[(rnd() * L.length) | 0];
// 한 변을 따라 늘어놓는 배치. u 는 길 방향, v 는 깊이 방향
const plot = (x, z, turn) => (f, u, v, w, d, ...a) => (turn ? f(x + v, z + u, d, w, ...a) : f(x + u, z + v, w, d, ...a));
const BRICK = ['#5e3a30', '#6b4a3a', '#4f3a38', '#6e5a48', '#57504a', '#5a4238'],
  ROOFS = ['#24272c', '#2b2624', '#30292a', '#23282a'],
  RUST = ['#5a2f22', '#2f3d45', '#4a4238', '#3a4436', '#6a3a24', '#34404c'];
// 주거: 앞뒤 두 줄로 붙은 벽돌집과 가운데 마당의 급수탑. 모퉁이에는 낮은 아파트
function rowHouses(x, z) {
  const turn = rnd() < 0.5,
    P = plot(x, z, turn),
    flat = rnd() < 0.75 ? (rnd() * 4) | 0 : -1;
  for (const s of [0, 1]) {
    const v = s ? 9 : -9;
    for (let k = 0; k < 4; k++) {
      const e = k >> 1;
      if (flat === s * 2 + e) {
        if (!(k & 1)) P(building, (e - 0.5) * 14, v, 14, 10, 20 + ((rnd() * 3) | 0) * 4);
        continue;
      }
      const h = rnd() < 0.6 ? 12 : 8,
        u = (k - 1.5) * 7,
        r = rnd(),
        c = pick(ROOFS);
      P(box, u, v, 7, 10, 0, h, pick(BRICK), true, true);
      P(box, u, v, 7.05, 10.5, h - 0.45, 0.45, TRIM, false);
      // 박공지붕이거나 다락이 있는 꺾인 지붕
      const R = (w, d, y, t, a, b) => P((X, Z, W, D) => roof(X, Z, W, D, y, t, c, turn ? b : a, turn ? a : b), u, v, w, d);
      if (r < 0.62) R(7, 10.6, h, 3.2 + r * 2, 1, 0.02);
      else {
        R(7, 10.4, h, 2.8, 0.94, 0.7);
        R(6.6, 7.3, h + 2.8, 1.1, 1, 0.1);
      }
      P(box, u + 2.7, v + (r - 0.3) * 4, 0.9, 1.3, h, 5.4, '#4a3830');
    }
  }
  waterTower(x + (rnd() - 0.5) * 6 * turn, z + (rnd() - 0.5) * 6 * !turn);
  for (let k = 0; k < 3; k++) P(box, (k - 1) * 9 + rnd() * 2, (rnd() - 0.5) * 3, 2.4, 1.9, 0, 2.1, '#3a332e');
}
function waterTower(x, z) {
  for (const e of [-2, 2]) for (const f of [-2, 2]) box(x + e, z + f, 0.34, 0.34, 0, 17, '#2d2a29');
  for (const y of [6, 12]) for (const e of [-2, 2]) {
    box(x + e, z, 0.16, 4, y, 0.2, '#2d2a29', false);
    box(x, z + e, 4, 0.16, y, 0.2, '#2d2a29', false);
  }
  box(x, z, 5, 5, 17, 6, '#4a372a', true, false, true);
  for (const y of [18, 20, 22]) box(x, z, 5.12, 5.12, y, 0.14, '#24211f', false);
  roof(x, z, 5.6, 5.6, 23, 2.4, '#2a2523', 0.05, 0.05);
}
// 주거: 가운데 마당을 낀 오래된 연립
function walkups(x, z) {
  const P = plot(x, z, rnd() < 0.5),
    h = 20 + ((rnd() * 4) | 0) * 4;
  P(building, 0, -9, 28, 10, h);
  P(building, 0, 9, 28, 10, h + (rnd() < 0.5 ? 4 : -4));
  P(building, rnd() < 0.5 ? -9.5 : 9.5, 0, 9, 8, h - 4);
}
// 성당: 버팀벽이 늘어선 몸채와 종탑
export const BELLS = []; // 종탑 가운데 {x, z}. toys.js 가 종을 울린다
const STAIN = '#3b2a55'; // 색유리. 표면 셰이더가 이 색을 찾아 밤에 빛나게 한다
function church(x, z) {
  const turn = rnd() < 0.5,
    P = plot(x, z, turn),
    c = '#5f5850',
    R = (u, v, w, d, y, t, a, b) => P((X, Z, W, D) => roof(X, Z, W, D, y, t, SLATE, turn ? b : a, turn ? a : b), u, v, w, d);
  P(box, 3, 0, 21, 13, 0, 13, c, true, false, true);
  R(3, 0, 21.6, 14, 13, 9, 1, 0.02);
  for (let k = 0; k < 5; k++)
    for (const e of [-1, 1]) {
      P(box, -5.5 + k * 4.3, e * 7.3, 1.1, 1.8, 0, 10.5, TRIM);
      P(spire, -5.5 + k * 4.3, e * 7.3, 1.2, 1.9, 10.5, 3.4, SLATE);
      if (k < 4) P(box, -3.35 + k * 4.3, e * 6.52, 1.5, 0.12, 3.5, 6, STAIN, false);
    }
  // 뒷벽: 긴 창 셋과 가운데 기둥
  for (const [v, h] of [[-4, 6], [0, 9], [4, 6]]) {
    P(box, 13.52, v, 0.12, 1.9, 3, h, STAIN, false);
    P(box, 13.56, v, 0.3, 2.5, 2.6, 0.4, TRIM, false);
    P(spire, 13.5, v, 0.3, 2.3, 3 + h, 1.6, TRIM);
  }
  for (const v of [-6.2, -2, 2, 6.2]) {
    P(box, 13.8, v, 1.2, 0.9, 0, 11, TRIM);
    P(spire, 13.8, v, 1.3, 1, 11, 2.6, SLATE);
  }
  P(box, -10.5, 0, 8, 8, 0, 30, c, true, false, true);
  P((X, Z) => BELLS.push({ x: X, z: Z }), -10.5, 0);
  for (const y of [10, 20, 29.4]) P(box, -10.5, 0, 8.6, 8.6, y, 0.6, TRIM, false);
  for (const e of [-1, 1]) {
    P(box, -10.5, e * 4.02, 2.2, 0.12, 22, 5.6, STAIN, false);
    P(box, -10.5 + e * 4.02, 0, 0.12, 2.2, 22, 5.6, STAIN, false);
    for (const f of [-1, 1]) P(spire, -10.5 + e * 3.5, f * 3.5, 1.4, 1.4, 30, 6, SLATE);
  }
  R(-10.5, 0, 7.4, 7.4, 30, 17, 0.03, 0.03);
  P(box, -14.6, 0, 0.3, 3, 0, 5, '#241c18', false);
}
// 항만: 박공 창고, 컨테이너 야적장과 문형 크레인, 굴뚝 공장
function docks(x, z) {
  const k = rnd(),
    turn = rnd() < 0.5,
    P = plot(x, z, turn),
    R = (u, v, w, d, y, t, c) => P((X, Z, W, D) => roof(X, Z, W, D, y, t, c, turn ? 0.02 : 1, turn ? 1 : 0.02), u, v, w, d),
    stack = (u, v, h) => {
      P(box, u, v, 3, 3, 0, h, '#54463f', true, false, true);
      P(box, u, v, 3.5, 3.5, h - 1.6, 1, TRIM, false);
      P(box, u, v, 3.5, 3.5, h * 0.62, 0.5, '#33302e', false);
    };
  if (k < 0.4) {
    for (const e of [-7.2, 7.2]) {
      const c = pick(RUST);
      P(box, 0, e, 28, 13, 0, 9, c, true, false, true);
      R(0, e, 28.4, 13.6, 9, 3.6, pick(ROOFS));
      for (let u = -10.5; u <= 10.5; u += 7) P(box, u, e + Math.sign(e) * 6.52, 4.4, 0.14, 0, 4.8, '#1d1f22', false);
      for (let u = -13; u <= 13; u += 3.25) P(box, u, e + Math.sign(e) * 6.55, 0.3, 0.3, 0, 9, '#26282b', false);
    }
    stack(rnd() < 0.5 ? -9 : 9, 0, 26 + rnd() * 10);
  } else if (k < 0.76) {
    for (let v = -11; v <= 11; v += 3.6)
      for (const u of [-7, 7]) {
        const n = (rnd() * 4.6) | 0;
        for (let y = 0; y < n; y++) P(box, u + (rnd() - 0.5) * 0.8, v, 12.2, 2.5, y * 2.6, 2.56, pick(RUST));
      }
    for (const u of [-13.6, 13.6]) {
      for (const v of [-6, 6]) P(box, u, v, 1, 1, 0, 22, '#6b4a1e', true, false, true);
      P(box, u, 0, 0.8, 13, 21, 1, '#6b4a1e', true, false, true);
      P(box, u, 0, 0.5, 12, 8, 0.5, '#6b4a1e', false);
    }
    for (const v of [-2, 2]) P(box, 0, v, 33, 1, 22, 1.6, '#6b4a1e', true, false, true);
    P(box, rnd() * 14 - 7, 0, 3.4, 5, 19.4, 2.6, '#2b2d30');
  } else {
    P(building, 0, -6, 28, 16, 16);
    for (let u = -10.5; u <= 10.5; u += 7) P((X, Z, W, D) => roof(X, Z, W, D, 16, 3.4, '#2a2d30', turn ? 1 : 0.02, turn ? 0.02 : 1), u, -6, 7, 16);
    stack(-8, 8, 36 + rnd() * 10);
    stack(0, 8, 30 + rnd() * 10);
    P(box, 9.5, 8.5, 7, 7, 0, 14, '#4b4a48', true, false, true);
    P(spire, 9.5, 8.5, 7, 7, 14, 2.4, '#33302e', 0.3);
  }
}
export function cityBlock(x, z) {
  const D = kindAt(x, z),
    q = rnd();
  if (D === 1) return q < 0.09 ? park(x, z) : q < 0.15 ? church(x, z) : q < 0.38 ? walkups(x, z) : rowHouses(x, z);
  if (D === 3 && q < 0.86) return docks(x, z);
  if (D === 2 && q < 0.05) return church(x, z);
  if (D === 0 && q < 0.028) return tower(x, z);
  if (rnd() < 0.045) return park(x, z);
  const H = () => (D ? 16 + zone * 16 + rnd() * rnd() * 34 : 32 + zone * zone * 52 + rnd() * rnd() * (36 + zone * 62) + (rnd() < 0.1 ? 24 : 0)),
    k = rnd() + (D ? 0.22 : 0),
    c = D ? 0.42 : 0.1;
  if (k < 0.35) building(x, z, 28, 28, H(), c);
  else if (k < 0.7) {
    const s = rnd() < 0.5;
    for (const e of [-7.5, 7.5]) s ? building(x + e, z, 13, 28, H(), c) : building(x, z + e, 28, 13, H(), c);
  } else for (const a of [-7.5, 7.5]) for (const b of [-7.5, 7.5]) building(x + a, z + b, 13, 13, H(), c);
}
// 강과 바다의 안벽, 난간벽, 기둥
function quay() {
  for (const [ax, c, a, b, e] of BANKS)
    for (let p = a; p < b - 0.01; p = Math.min(b, p + PITCH)) {
      const q = Math.min(b, p + PITCH),
        near = (s) => BRIDGES.some(([bx, k]) => bx !== ax && Math.abs((k + 0.5) * PITCH - s) < 5.1 && land(ax ? (k + 0.5) * PITCH : c + e, ax ? c + e : (k + 0.5) * PITCH) === 2),
        s0 = p + 3.8 * near(p), // 다리 보도가 만나는 자리는 튼다
        s1 = q - 3.8 * near(q),
        put = (m, l, o, w, y, h, col, hard) => {
          const x = ax ? m : c + e * o,
            z = ax ? c + e * o : m;
          into(x, z);
          box(x, z, ax ? l : w, ax ? w : l, y, h, col, hard);
        };
      put((p + q) / 2, q - p, 0, 0.8, SEA - 1.5, 1.46 - SEA, '#4a4641', false);
      put((s0 + s1) / 2, s1 - s0, -0.1, 0.42, 0, 0.9, '#5b554e', true);
      put((s0 + s1) / 2, s1 - s0, -0.1, 0.62, 0.9, 0.14, TRIM, false);
      for (let s = s0 + 0.4; s <= s1; s += 11) put(s, 0.8, -0.1, 0.8, 0, 1.3, TRIM, false);
    }
}
export const CITY = {
  name: '네온하르트 시티',
  en: 'NEONHART CITY',
  seed: 7,
  sky: [0xf08f70, 0x9e5c8f, 0x332e6b, 0xff9940],
  fog: 0xe79a86,
  sun: [0xffc48a, 3.2],
  hemi: [0xffd9c4, 0x54407a, 1.9],
  tint: ['#6e4a40', '#77726e', '#857662', '#59636a', '#5c423b', '#827c75', '#77624b', '#4b484d', '#8c8478'],
};
// 건물 사이 골목: 블록 (i, j) 의 가운데에서 네 쪽(0 +z, 1 +x, 2 -z, 3 -x)으로 난 폭 2m 틈. 있는 쪽을 비트로 돌려준다
export function alleys(i, j) {
  const R = blocks[(i + N) * SIDE + j + N],
    at = (a, b) => R.some((q) => q[7] && !q[4] && Math.abs(i * PITCH + a - q[0]) < q[2] / 2 && Math.abs(j * PITCH + b - q[1]) < q[3] / 2);
  // 팔을 따라 네 군데에서: 가운데 1.7m 폭에는 건물이 없고 그 바로 밖에는 양쪽 다 벽이 선다
  return [[0, 1], [1, 0], [0, -1], [-1, 0]].reduce((m, [fx, fz], s) => m | ([3, 5.6, 9.8, 12.5].every((l) => [-1, 1].every((e) => !at(fx * l + fz * e * 0.85, fz * l + fx * e * 0.85) && at(fx * l + fz * e * 1.15, fz * l + fx * e * 1.15))) << s), 0);
}
export const styleOf = (x, z) => (h01(Math.round(x), Math.round(z), 41) > 0.86 && !kindAt(x, z) ? 3 : hash(Math.round(x), Math.round(z), 42) % 3); // 외벽: 벽돌, 석재, 콘크리트, 유리
export const snowU = U.uSnow;
const wallMaps = (m, f) => {
  for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) m[k]?.dispose();
  Object.assign(m, { map: f.map, normalMap: f.normalMap, roughnessMap: f.rm, metalnessMap: f.em && f.rm, emissiveMap: f.em ?? null });
};
// 외벽: 벽돌, 석재, 콘크리트, 유리. 그림은 아래 dress 가 입힌다. half 는 창 가운데에서 유리 끝까지(칸의 비율)
export const cityMats = [0.27, 0.235, 0.41, 0.48].map((half) => surf(new THREE.MeshStandardMaterial({ emissive: 0xffffff, emissiveIntensity: 0.95, vertexColors: true, roughness: 1, metalness: 1, map: canvasTex(1, 1, () => {}), emissiveMap: canvasTex(1, 1, () => {}), userData: { half } }), 'wall'));
const preM = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
export const CH = 5,
  chunks = new Map(), // 구역 = 5x5 블록. 가까운 구역만 메시로 만든다
  distant = new Map(); // 그 밖은 벽과 큰 지붕만 남긴 가벼운 메시(상자 수가 1/4). 가까운 메시가 서면 감춘다
// far: 먼 도시용
function chunkMesh(a, b, far) {
  const by = [[], [], [], [], []], // 벽 네 가지와, 가까이에서만 그리는 지붕 난간
    mesh = new THREE.Group();
  for (let i = a * CH; i < Math.min(SIDE, a * CH + CH); i++)
    for (let j = b * CH; j < Math.min(SIDE, b * CH + CH); j++) {
      for (const q of blocks[i * SIDE + j]) if (!far || (q[10] == null && (q[7] || (Math.min(q[2], q[3]) > 3 && q[5] > 3)))) by[q[10] != null ? 4 : q[7] ? styleOf(q[0], q[1]) : 2].push(boxGeo(q));
      for (const g of extras.get(i * SIDE + j) || []) by[2].push(g.clone());
    }
  by.forEach((G, i) => {
    if (!G.length) return;
    const o = new THREE.Mesh(mergeGeometries(G), cityMats[i] ?? cityMats[2]);
    G.forEach((g) => g.dispose());
    o.castShadow = o.receiveShadow = !far;
    mesh.add(o);
    if (i > 3) mesh.userData.rim = o;
    if (far || i > 3) return;
    // 벽 무늬 계산이 비싸 깊이만 먼저 그려 두고 보이는 벽만 칠한다
    const pre = new THREE.Mesh(o.geometry, preM);
    pre.renderOrder = -2;
    mesh.add(pre);
  });
  return mesh;
}
export function streamCity(x, z, all) {
  const n = Math.ceil(SIDE / CH);
  const dist = (a, b) => {
    const x0 = (a * CH - N - 0.5) * PITCH,
      z0 = (b * CH - N - 0.5) * PITCH,
      w = CH * PITCH;
    return Math.hypot(Math.max(x0 - x, 0, x - x0 - w), Math.max(z0 - z, 0, z - z0 - w));
  };
  for (const [map, R] of [[chunks, GQ.view], [distant, GQ.far || -200]]) {
    const want = [];
    for (const [k, m] of map)
      if (dist(m.a, m.b) > R + 120) {
        scene.remove(m.mesh);
        m.mesh.children.forEach((o) => o.geometry.dispose());
        map.delete(k);
      }
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++) {
        const q = dist(a, b);
        if (q < R && !map.has(a * n + b)) want.push([q, a, b]);
      }
    want.sort((p, q) => p[0] - q[0]);
    for (const [, a, b] of all ? want : want.slice(0, 1)) {
      const mesh = chunkMesh(a, b, map === distant);
      scene.add(mesh);
      map.set(a * n + b, { a, b, mesh });
    }
  }
  for (const m of chunks.values()) if (m.mesh.userData.rim) m.mesh.userData.rim.visible = dist(m.a, m.b) <= Math.max(0, (GQ.view - 300) * 0.8); // 난간은 한 뼘 높이라 멀리서는 보이지 않는다
  for (const [k, m] of distant) m.mesh.visible = !chunks.has(k) && dist(m.a, m.b) < scene.fog.far;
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
  sea.position.set(ci * PITCH, SEA, cj * PITCH);
  if (key === treeAt) return;
  treeAt = key;
  for (let i = 0; i < 81; i++) {
    const a = ci + (i % 9) - 4,
      b = cj + ((i / 9) | 0) - 4,
      on = Math.abs(a) <= N && Math.abs(b) <= N && !wet(a, b);
    M4.makeScale(+on, +on, +on).setPosition(a * PITCH, 0, b * PITCH);
    for (const m of walk.children) m.setMatrixAt(i, M4);
  }
  for (const m of walk.children) m.instanceMatrix.needsUpdate = true;
  let n = 0;
  const C = leafPal;
  for (let i = ci - TR; i <= ci + TR; i++)
    for (let j = cj - TR; j <= cj + TR; j++)
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) > 2 && Math.abs(i) <= N && Math.abs(j) <= N && !wet(i, j))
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
  trunkM.instanceMatrix.needsUpdate = leafM.instanceMatrix.needsUpdate = true;
  if (leafM.instanceColor) leafM.instanceColor.needsUpdate = true; // 나무가 한 그루도 없는 먼 바다(감옥선 장면)에서 처음 불리면 색 버퍼가 아직 없다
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
    e.children[1].textContent = DNAME[DISTRICT[k]]; // 제목 말고는 영어를 쓰지 않는다
    e.classList.toggle('on', true);
    zoneT = 2.8;
  }
  if (zoneT > 0 && (zoneT -= dt) <= 0) $('zone').classList.toggle('on', false);
}
// 기지 둘레 두 칸 안에는 물이 없어야 되살아날 자리와 레이드 광장이 땅 위에 있다
const dryNear = (i, j) => {
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (wet(i + a, j + b)) return false;
  return true;
};
export function buildCity() {
  const m = CITY,
    raw = THREE.LinearSRGBColorSpace,
    u = sky.material.uniforms;
  TINT = m.tint;
  boxes.length = BELLS.length = 0;
  treeAt = '';
  for (let i = 0; i < SIDE * SIDE; i++) {
    blocks[i] = [];
    cells[i] = [];
  }
  for (const c of [...chunks.values(), ...distant.values()]) {
    scene.remove(c.mesh);
    c.mesh.children.forEach((o) => o.geometry.dispose());
  }
  chunks.clear();
  distant.clear();
  parks.clear();
  extras.clear();
  layZones(m.seed);
  BASES.length = 0;
  zoneMid.forEach(([x, z], k) => {
    let best = null,
      bd = 1e9;
    for (let i = 1 - N; i < N; i++)
      for (let j = 1 - N; j < N; j++) {
        const d = Math.hypot(i * PITCH - x, j * PITCH - z);
        if (d < bd && (i || j) && zoneOf[(i + N) * SIDE + j + N] === k && dryNear(i, j)) {
          bd = d;
          best = { i, j, x: i * PITCH, z: j * PITCH, zone: k };
        }
      }
    BASES.push(best);
  });
  G.curZone = G.nextZone = -1;
  for (let i = -N; i <= N; i++)
    for (let j = -N; j <= N; j++) {
      if (wet(i, j)) continue;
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
      } else if (!i && j === -1) circusLot(); // 시작 옥상 앞의 서커스 터
      else if (i || j) cityBlock(x, z);
      else building(x, z, 28, 28, 32);
      cells[(i + N) * SIDE + j + N].push({ x0: x - 17, x1: x + 17, z0: z - 17, z1: z + 17, y0: -0.2, y1: 0.12, hook: false });
    }
  quay();
  buildBridges();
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
const flat = (m, t, n) => {
  // 길과 보도의 그림을 (다시) 입힌다
  for (const k of ['map', 'normalMap', 'roughnessMap']) m[k]?.dispose();
  for (const q of [t.map, t.normalMap, t.rm]) q.repeat.set(n, n);
  return Object.assign(m, { map: t.map, normalMap: t.normalMap, roughnessMap: t.rm, roughness: 1 });
};
// 바닥은 도시 전체를 덮는 몇 개의 큰 네모다. 다리 위는 횡단보도가 그려지지 않은 가운데 토막만 되풀이한다
export const ground = new THREE.Mesh(
  (() => {
    const P = [],
      T = [],
      put = (x0, x1, z0, z1, u0, u1, v0, v1) => {
        P.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0);
        T.push(u0, v0, u0, v1, u1, v1, u0, v0, u1, v1, u1, v0);
      },
      U0 = (x) => x / PITCH + 0.5,
      V0 = (z) => 0.5 - z / PITCH,
      h = 11 / PITCH;
    for (const [x0, x1, z0, z1] of LAND) put(x0, x1, z0, z1, U0(x0), U0(x1), V0(z0), V0(z1));
    for (const [x0, x1, z0, z1] of DECKS) {
      const along = x1 - x0 > z1 - z0,
        a = along ? x0 : z0,
        n = Math.round((along ? x1 - x0 : z1 - z0) / 22),
        l = (along ? x1 - x0 : z1 - z0) / n;
      for (let i = 0; i < n; i++)
        if (along) put(a + i * l, a + i * l + l, z0, z1, 0.5 - h, 0.5 + h, V0(z0), V0(z1));
        else put(x0, x1, a + i * l, a + i * l + l, U0(x0), U0(x1), 0.5 + h, 0.5 - h);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => +(i % 3 === 1)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
    return g;
  })(),
  new THREE.MeshStandardMaterial(),
);
// 가까운 보도는 연석이 있는 실제 두께로 (멀리서는 도로 그림의 보도 색이 대신한다)
{
  const top = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(33.5, 33.5).rotateX(-PI / 2).translate(0, 0.125, 0),
    new THREE.MeshStandardMaterial(),
    81,
  );
  const L = [];
  for (let s = 0; s < 4; s++) L.push(new RoundedBoxGeometry(34, 0.16, 0.27, 1, 0.03).translate(0, 0.045, 16.865).rotateY((s * PI) / 2));
  const curb = new THREE.InstancedMesh(mergeGeometries(L), new THREE.MeshStandardMaterial({ color: 0x5c5957, roughness: 0.8 }), 81);
  for (const m of [top, curb]) {
    m.receiveShadow = true;
    m.frustumCulled = false;
    walk.add(m);
  }
  scene.add(walk);
}
export const streetMats = [ground.material, ...walk.children.map((m) => m.material)];
streetMats.forEach((m) => surf(m, 'street'));
// 벽과 길에 그림을 입힌다. 구운 그림이 모두 읽혔을 때만 쓰고, 하나라도 없으면 코드로 그린다. 등급이 바뀌면 새 크기로 다시 입힌다
let texAt;
async function dress() {
  if (texAt === GQ.tex) return;
  if (texAt === GQ.tex) return;
  const at = (texAt = GQ.tex),
    G = [ground.material, walk.children[0].material];
  let L;
  if (renderer.isWebGLRenderer)
    try {
      L = await Promise.all([...['brick', 'stone', 'conc', 'glass', 'road', 'pave'].map((n) => baked(n)), baked('cobble', 'cn'), baked('lay', 'cn'), baked('shop', 'c')]);
    } catch (e) {
      console.warn('구운 재질을 읽지 못해 예전 그림으로 그립니다', e.message);
    }
  if (at !== texAt) return L?.flat().forEach((t) => t.dispose()); // 읽는 사이에 등급이 또 바뀌었다
  const T = L?.map(([map, normalMap, rm]) => ({ map, normalMap, rm }));
  (T?.slice(0, 4) ?? facades()).forEach((f, i) => wallMaps(cityMats[i], f));
  flat(G[0], T?.[4] ?? road(PITCH), T ? 16 : 1);
  flat(G[1], T?.[5] ?? paving(), 8.4);
  if (T) {
    for (const f of T.slice(0, 4)) for (const t of [f.map, f.normalMap, f.rm]) t.repeat.set(4, 4); // 타일 하나가 창 2×2 칸
    T[8].map.anisotropy = 4; // 가게 안은 유리 너머로 작게 보인다
    [T[6].map, T[6].normalMap, T[7].map, T[7].normalMap, T[8].map].forEach((t, i) => {
      const u = U[['uCob', 'uCobN', 'uLay', 'uLayN', 'uRoom'][i]];
      u.value?.dispose();
      u.value = t;
    });
  }
  cityMats.forEach((m, i) => (m.metalness = T ? (i === 3 ? 0.6 : 0) : 1)); // 구운 그림은 금속 자리에 때를 담는다
  for (const m of [...cityMats, ...G]) {
    for (const k of ['BAKED', 'LAY']) delete m.defines[k];
    if (T) m.defines.BAKED = 1;
    if (T && m === G[0]) m.defines.LAY = 1;
    m.needsUpdate = true;
  }
}
export const dressed = dress(); // 시작할 때 main.js 가 기다린다
onGfx(dress);
// 강과 바다
export const sea = new THREE.Mesh(
  new THREE.PlaneGeometry(2400, 2400).rotateX(-PI / 2),
  surf(new THREE.MeshStandardMaterial({ color: 0x0d1a1f, roughness: 0.3, metalness: 0.1 }), 'sea'),
);
sea.position.y = SEA;
scene.add(sea);
ground.receiveShadow = true;
ground.renderOrder = 1;
for (const m of walk.children) m.renderOrder = 1;
scene.add(ground);
export let trunkM, leafM;
// 가로수와 자동차
{
  const n = CAP;
  trunkM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.21, 2.4, 6), new THREE.MeshStandardMaterial({ color: 0x40362e }), n);
  leafM = new THREE.InstancedMesh(crown(26, 1.7), leafMaterial(), n);
  trunkM.frustumCulled = leafM.frustumCulled = false;
  leafM.castShadow = true;
  scene.add(trunkM, leafM);
}
