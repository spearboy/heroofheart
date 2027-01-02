import { surf } from './surface.js';
// 시민: 보도를 걷고 신호를 지키며 길을 건너고, 주인공이 일으킨 일에 성격대로 반응한다
import * as THREE from 'three';
import { G, S, PI, UP, V, HH, clamp, damp, sin, cos, wrap } from './core.js';
import { PITCH, N, SIDE, h01, near, shore, wet, zoneAt } from './city.js';
import { law } from './events.js';
import { propList } from './props.js';
import { detailPlans } from './cityDetail.js';
import { vends } from './toys.js';
import { scene, camera } from './view.js';
import { FOES, PARTS, PEOPLE, DIM } from './peopleParts.js';
import { T as W, hour } from './time.js';
import { RAPIER, world, GROUP } from './physics.js';
import { listeners } from './impact.js';
import { walkers, cars } from './cars.js';
import { greenLeft } from './traffic.js';
import { dust, rv } from './fx.js';
import { sfx } from './audio.js';
import { RIGID, armShift, beginPeople, endPeople, liveFace, look, people, put, stagePeople } from './peopleSkin.js';
const AHEAD = [0, 0]; // 얼굴의 눈길: 고개가 향한 곳을 그대로 본다

export const COUNT = 200; // 100종이 두 명씩
const { TH, SH, UA } = DIM,
  NEAR = 105,
  MAXDOLL = 10,
  MAXALL = 18; // 적까지 합친 래그돌 한도
const JN = ['hips', 'chest', 'head', 'shL', 'elL', 'shR', 'elR', 'hipL', 'knL', 'anL', 'hipR', 'knR', 'anR'];
const REST = {
  hips: [null, 0, 0, 0],
  chest: ['hips', 0, 0.1, 0],
  head: ['chest', 0, 0.4, 0],
  shL: ['chest', 0.165, 0.305, 0],
  elL: ['shL', 0, -UA, 0],
  shR: ['chest', -0.165, 0.305, 0],
  elR: ['shR', 0, -UA, 0],
  hipL: ['hips', 0.086, -0.05, 0],
  knL: ['hipL', 0, -TH, 0],
  anL: ['knL', 0, -SH, 0],
  hipR: ['hips', -0.086, -0.05, 0],
  knR: ['hipR', 0, -TH, 0],
  anR: ['knR', 0, -SH, 0],
};
export const crowd = [],
  foes = [];
const parts = {},
  dolls = new Set(),
  CORNER = [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ];
const _eye = V(),
  _v = V(),
  _w = V(),
  _q = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _s = V(),
  _m = new THREE.Matrix4(),
  _e = new THREE.Euler(),
  rand = Math.random,
  ARM = { s: new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.22), e: new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.1) }; // 묶인 팔: 윗팔과 아랫팔이 가슴 기준으로 뒤로 기우는 각도

const UMB = ['#2b2f3a', '#a83c3c', '#2f5d8a', '#d9b54a', '#3f7a5a', '#7a4a86', '#e6e2da'];
function person(r, i) {
  const J = {},
    root = new THREE.Object3D();
  root.rotation.order = 'YXZ';
  for (const n of JN) {
    const [p, x, y, z] = REST[n],
      o = (J[n] = new THREE.Object3D());
    o.position.set(x, y, z);
    (p ? J[p] : root).add(o);
  }
  root.scale.setScalar(r.h);
  J.head.scale.setScalar(r.big);
  const has = (...k) => k.some((x) => r.items.includes(x));
  const p = {
    i,
    r,
    J,
    root,
    p: V(),
    v: V(),
    yaw: 0,
    y: 0,
    ph: rand() * 9,
    lane: 15,
    lu: rand(), // 띠 안에서 걷는 줄(0~1)
    st: 'walk',
    t: 0,
    cool: 0,
    T: new Float32Array(17),
    C: new Float32Array(17),
    kr: 9,
    mark: 0,
    scared: 0,
    hop: 0,
    hv: 0,
    delay: 0,
    todo: null,
    idle: 4 + rand() * 25,
    skip: i % 3,
    dt: 0,
    armR: has('phone', 'coffee') ? 'up' : has('shopping', 'cane', 'umbrella', 'balloon', 'flowers') ? 'down' : '',
    armL: has('suitcase', 'tote', 'board') ? 'down' : '',
    parcel: has('parcel'),
    pack: has('backpack') ? (r.parts.some(([k]) => k === 'top_puffer' || k === 'top_coat') ? 0.2 : r.parts.some(([k]) => k === 'top_hoodie') ? 0.16 : 0.14) : 0, // 배낭이 등 뒤로 나온 만큼. 사슬을 감을 때 그만큼 넓게 돈다(bind.js)
    hi: 3 + rand() * 25, // 영웅을 알아보고 다시 인사하기까지 남은 시간
    own: has('phone'), // 늘 전화기를 들고 다닌다
    phone: has('phone'), // 지금 전화기가 손에 보인다
    call: 0, // 통화가 끝나기까지 남은 시간
    ring: 30 + rand() * 150, // 다음 전화가 오기까지
    spot: null, // 맡아 둔 자리(의자, 가게 앞, 모임)
    pal: null, // 나란히 걷는 짝
    sit: 0, // 앉은 정도 0~1
    dy: 0,
    slots: [],
  };
  const col = new THREE.Color();
  for (const [k, c] of r.foe ? r.parts : [...r.parts, ['item_umbo', UMB[i % UMB.length]], ...(p.own ? [] : [['item_phone', '#17191f']])]) {
    const q = parts[k];
    p.slots.push([q, -1, J[q.joint], k, col.set(c).toArray(), RIGID.test(k)]);
  }
  p.look = look(r); // 스킨 메시가 있으면 입은 부품과 색표, 없으면 null
  return p;
}
export function initPeople() {
  const mat = surf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 }), 'paint'),
    col = new THREE.Color(),
    need = {};
  const all = [...Array.from({ length: COUNT }, (_, i) => PEOPLE[i % 100]), ...FOES];
  for (const r of all) for (const [k] of r.parts) need[k] = (need[k] || 0) + 1;
  need.item_umbo = need.item_phone = COUNT;
  for (const k in need) {
    const [joint, make, dy = 0] = PARTS[k],
      g = make().translate(0, dy, 0),
      m = new THREE.InstancedMesh(g, mat, need[k]);
    m.frustumCulled = false;
    m.castShadow = !/face|gasp|mark|cuff|glasses|shades|badge|hand|tie/.test(k);
    m.receiveShadow = true;
    m.instanceMatrix.array.fill(0);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m);
    parts[k] = {
      m,
      joint,
      live: 0,
      girth: joint !== 'head' && !/hand|shoe|boot|heel|umbo/.test(k),
      small: /face|cuff|badge|glasses|shades|beard|vshirt|tie|phones|hand/.test(k), // 멀리서는 그리지 않는 부품
    };
    m.setColorAt(0, col);
    m.count = 0;
  }
  stagePeople();
  all.forEach((r, i) => {
    const p = person(r, i);
    if (r.foe) {
      p.st = 'off';
      foes.push(p);
    } else {
      crowd.push(p);
      spawn(p, true);
    }
  });
  listeners.push((at, n, pow, r, scare) => {
    if (scare && (n.y > 0.5 || at.y < 14))
      for (const p of crowd) {
        const d = p.p.distanceTo(at);
        if (d < r * 1.7 + 3) react(p, at, clamp(pow * (1.25 - d / (r * 1.7 + 3)), 0.05, 1.6), pow);
      }
    if (scare) voice(at);
  });
}
/* ───── 이웃: 2m 칸에 나눠 담아 가까운 사람만 살핀다 ───── */
const GRID = Array.from({ length: 1024 }, () => []),
  used = [],
  cellAt = (x, z) => GRID[((x * 73856093) ^ (z * 19349663)) & 1023];
function grid() {
  for (const c of used) c.length = 0;
  used.length = 0;
  for (const p of crowd) {
    if (p.st === 'off') continue;
    const c = cellAt(Math.floor(p.p.x * 0.5), Math.floor(p.p.z * 0.5));
    if (!c.length) used.push(c);
    c.push(p);
  }
  // 자판기도 비켜 간다: 폭이 1m 라 두 점으로 넣는다
  for (const v of vends) {
    if (Math.abs(v.x - S.p.x) > NEAR || Math.abs(v.z - S.p.z) > NEAR) continue;
    for (const o of (v.dots ??= [-0.28, 0.28].map((a) => ({ st: 'prop', p: V(v.x + cos(v.yaw) * a, 0.12, v.z - sin(v.yaw) * a) })))) {
      const c = cellAt(Math.floor(o.p.x * 0.5), Math.floor(o.p.z * 0.5));
      if (!c.length) used.push(c);
      c.push(o);
    }
  }
}
// 둘레 3m 안팎의 사람마다 f 를 부른다(칸이 겹쳐 먼 사람이 섞일 수 있으니 거리는 f 가 잰다)
function around(p, f) {
  const x = Math.floor(p.p.x * 0.5),
    z = Math.floor(p.p.z * 0.5);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of cellAt(x + i, z + j)) if (q !== p) f(q);
}
// 앞을 막은 사람을 비켜 간다. 둘 다 제 오른쪽으로 비키므로 마주 오면 서로 반대쪽으로 갈라진다. 앞사람까지의 거리를 돌려준다
const shut = (x, z) => {
  const m = Math.max(Math.abs(x - Math.round(x / PITCH) * PITCH), Math.abs(z - Math.round(z / PITCH) * PITCH));
  return m < 14.78 || m > 16.9; // 벽 앞이나 찻길: 사람이 지나갈 틈이 없다
};
function sidestep(p, hx, hz, dt) {
  let f0 = 2.2,
    s0 = 0,
    o = null,
    push = 0;
  around(p, (q) => {
    const x = q.p.x - p.p.x,
      z = q.p.z - p.p.z,
      f = x * hx + z * hz,
      s = x * hz - z * hx;
    if (Math.abs(q.p.y - p.p.y) > 1 || q.st === 'doll') return;
    if (f > 0.05 && f < f0 && Math.abs(s) < 0.66) (f0 = f), (s0 = s), (o = q);
    if (x * x + z * z < 0.2) push += (s > 0 ? -1 : 1) * (0.46 - Math.hypot(x, z)) * 0.5; // 그래도 몸이 닿으면 옆으로만 물러난다(뒤로 밀리면 제자리걸음이 된다)
  });
  let dir = s0 > 0.03 ? -1 : 1; // 정면이면 왼쪽(보도 가운데 쪽)으로
  if (o && !p.cross && shut(o.p.x + hz * dir * 0.5, o.p.z - hx * dir * 0.5) && !shut(o.p.x - hz * dir * 0.5, o.p.z + hx * dir * 0.5)) dir = -dir; // 그쪽이 벽이나 찻길이면 반대쪽으로 돈다
  p.side = damp(p.side || 0, o ? dir * (1 - Math.abs(s0) / 0.66) * 1.3 : 0, o ? 9 : 3, dt);
  if (push) {
    p.p.x += hz * push;
    p.p.z -= hx * push;
    keepOut(p, hx, hz);
  }
  return o ? f0 : 9;
}
// 카메라에서 보이지 않는 자리: 사이를 건물이 가로막는다. 가까운 곳에 새로 세울 때 쓴다
function hidden(t) {
  const c = camera.position,
    n = Math.ceil(Math.hypot(t.x - c.x, t.z - c.z) / 3);
  for (let i = 1; i < n; i++) {
    const u = i / n,
      x = c.x + (t.x - c.x) * u,
      z = c.z + (t.z - c.z) * u,
      y = c.y + (1.6 - c.y) * u;
    for (const b of near(x, z, x, z)) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y0 < y && b.y1 > y) return true;
  }
  return false;
}
/* ───── 길 찾기 ───── */
const cx = (p) => p.bi * PITCH,
  cz = (p) => p.bj * PITCH;
// 시간대와 날씨에 따라 거리로 나올 확률
const DAY = {
  회사원: [7, 9.5, 1, 12, 13.5, 0.9, 18, 20, 1, 0.3],
  학생: [7.5, 9, 1, 15, 18, 1, 18, 21, 0.6, 0.12],
  '조깅하는 사람': [5, 9, 1, 17, 22, 1, 0, 0, 0, 0.35],
  관광객: [9, 21, 1, 0, 0, 0, 0, 0, 0, 0.05],
  어르신: [5, 11, 1, 14, 17, 0.8, 0, 0, 0, 0.25],
  어린이: [8, 18.5, 0.9, 0, 0, 0, 0, 0, 0, 0],
  '거리 음악가': [14, 24, 1, 0, 2, 0.8, 0, 0, 0, 0.1],
  '펑크 로커': [16, 24, 1, 0, 4, 1, 0, 0, 0, 0.15],
  경비원: [0, 24, 0.9, 0, 0, 0, 0, 0, 0, 0.9],
  '장 보는 사람': [9, 20, 1, 0, 0, 0, 0, 0, 0, 0.08],
};
export function outside(p) {
  const h = hour(),
    d = DAY[p.r.job] || [6.5, 21, 0.95, 21, 24, 0.45, 0, 0, 0, 0.1];
  let w = d[9];
  for (let i = 0; i < 9; i += 3) if (h >= d[i] && h < d[i + 1]) w = Math.max(w, d[i + 2]);
  if (h > 9.5 && h < 17 && w < 0.55 && w > 0) w = 0.55;
  w *= 1 - W.rain * 0.45 - (W.snow > 0.7 ? 0.45 : 0) - (W.fog > 0.8 ? 0.15 : 0);
  return w;
}
const away = (p) => {
  p.st = 'off';
  p.nap = 6 + rand() * 14;
};
function spawn(p, first) {
  if (p.r.foe) {
    p.st = 'off';
    return;
  }
  p.off = false;
  p.st = 'walk';
  p.todo = p.cross = null;
  drop(p);
  p.call = p.sit = 0;
  p.mark = p.scared = p.hop = p.hv = 0;
  p.v.set(0, 0, 0);
  const ci = Math.round(S.p.x / PITCH),
    cj = Math.round(S.p.z / PITCH);
  for (let k = 0; k < 14; k++) {
    p.bi = clamp(ci + ((rand() * 5) | 0) - 2, -N, N);
    p.bj = clamp(cj + ((rand() * 5) | 0) - 2, -N, N);
    if (wet(p.bi, p.bj)) continue;
    p.k = (rand() * 4) | 0;
    p.dir = rand() < 0.5 ? 1 : -1;
    p.lane = laneOf(p);
    const [a, b] = CORNER[p.k],
      [c, d] = CORNER[(p.k + 4 - p.dir) % 4],
      u = rand();
    p.p.set(cx(p) + (a + (c - a) * u) * p.lane, 0.12, cz(p) + (b + (d - b) * u) * p.lane);
    const q = Math.hypot(p.p.x - S.p.x, p.p.z - S.p.z);
    if (q < NEAR - 4 && (first || q > 55)) break;
  }
  if (wet(p.bi, p.bj)) return away(p);
  goal(p);
  p.yaw = Math.atan2(p.gx - p.p.x, p.gz - p.p.z);
  p.C.fill(0);
  if (rand() > outside(p)) away(p);
  else if (rand() < (p.r.gait === 'kid' ? 0.65 : 0.12)) pair(p, first);
}
// 오른쪽으로 다닌다: 시계 방향(dir 1)은 차도 쪽 띠, 반대 방향은 건물 쪽 띠. 마주 오는 흐름이 서로 비껴 지나간다
const laneOf = (p) => (p.dir > 0 ? 15.25 : 14.7) + p.lu * 0.5;
// 목표와 그쪽 방향. 목표를 지났는지는 이 방향으로 잰다(모서리를 안쪽으로 질러가지 않게)
function aim(p, x, z) {
  const d = Math.hypot(x - p.p.x, z - p.p.z) || 1;
  p.lx = (x - p.p.x) / d;
  p.lz = (z - p.p.z) / d;
  p.gx = x;
  p.gz = z;
}
function goal(p) {
  p.lane = laneOf(p);
  const [a, b] = CORNER[p.k];
  aim(p, cx(p) + a * p.lane, cz(p) + b * p.lane);
}
function arrive(p) {
  if (p.cross) {
    p.cross = null;
  }
  const [a, b] = CORNER[p.k];
  if (rand() < 0.4) {
    // 길을 건넌다: 신호를 기다렸다가 맞은편 모서리로
    const ax = rand() < 0.5 ? 0 : 1,
      ni = p.bi + (ax ? 0 : a),
      nj = p.bj + (ax ? b : 0);
    if (Math.abs(ni) <= N && Math.abs(nj) <= N && !wet(ni, nj)) {
      p.st = 'wait';
      p.t = 0;
      // 건널목 앞에 흩어져 선다: 건너는 쪽으로 세 줄, 횡단보도 폭(1.5m) 안에서 옆으로. 모서리의 신호등 기둥 자리는 비운다
      // 건널목(폭 2.1m) 앞에 세 줄로 선다. 앞줄부터, 남이 선 자리는 피하고, 다 찼으면 뒤에 붙는다
      // 나란히 걷던 짝은 왼쪽 옆 칸(px, pz)에 세운다
      let x, z, px, pz;
      const c0 = (rand() * 3) | 0,
        dc = p.pal ? (ax ? a * b : -a * b) : 0,
        at = (row, col) => [cx(p) + a * (ax ? col : row), cz(p) + b * (ax ? row : col)],
        open = (x, z) => !crowd.some((q) => q !== p && q.st === 'wait' && q.cross && (Math.abs(q.cross.x - x) + Math.abs(q.cross.z - z) < 0.4 || Math.abs(q.cross.px - x) + Math.abs(q.cross.pz - z) < 0.4));
      for (let n = 0; n < 13; n++) {
        const k = (n + c0) % 3,
          row = n < 12 ? 16.75 - ((n / 3) | 0) * 0.53 : 14.9,
          col = n < 12 ? 14.75 + k * 0.55 + rv() * 0.02 : 14.7 + rand() * 1.2;
        [x, z] = at(row, col);
        px = undefined;
        if (n === 12) break;
        if (dc && (k + dc < 0 || k + dc > 2)) continue;
        if (dc) [px, pz] = at(row, col + dc * 0.55);
        if (open(x, z) && (!dc || open(px, pz))) break;
      }
      p.cross = {
        ax,
        ni,
        nj,
        k: CORNER.findIndex(([x, z]) => x === (ax ? a : -a) && z === (ax ? -b : b)),
        yaw: ax ? (b > 0 ? 0 : PI) : (a * PI) / 2,
        x,
        z,
        px,
        pz,
      };
      return;
    }
  }
  if (rand() < 0.1) p.dir *= -1;
  p.k = (p.k + p.dir + 4) % 4;
  goal(p);
}
function home(p) {
  // 놀란 뒤 가장 가까운 보도로 돌아간다
  p.bi = clamp(Math.round(p.p.x / PITCH), -N, N);
  p.bj = clamp(Math.round(p.p.z / PITCH), -N, N);
  if (wet(p.bi, p.bj)) {
    // 강변로 건너편 뭍의 칸으로
    const q = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [p.bi + a, p.bj + b]).filter(([a, b]) => Math.abs(a) <= N && Math.abs(b) <= N && !wet(a, b));
    if (!q.length) return away(p);
    [p.bi, p.bj] = q.sort((a, b) => Math.hypot(a[0] * PITCH - p.p.x, a[1] * PITCH - p.p.z) - Math.hypot(b[0] * PITCH - p.p.x, b[1] * PITCH - p.p.z))[0];
  }
  const x = p.p.x - cx(p),
    z = p.p.z - cz(p),
    sx = x < 0 ? -1 : 1,
    sz = z < 0 ? -1 : 1;
  const o = Math.abs(x) > Math.abs(z) ? [sx, rand() < 0.5 ? 1 : -1] : [rand() < 0.5 ? 1 : -1, sz];
  p.k = CORNER.findIndex((c) => c[0] === o[0] && c[1] === o[1]);
  p.cross = null;
  p.st = 'walk';
  p.t = 0;
  goal(p);
}
function keepOut(p, hx, hz) {
  // 물과 건물 안으로 들어가지 않는다. 걷는 사람은 가는 방향(hx, hz)의 옆으로 밀어내야 모서리에 걸려 서지 않는다
  shore(p.p, 0.9);
  const x = p.p.x - Math.round(p.p.x / PITCH) * PITCH,
    z = p.p.z - Math.round(p.p.z / PITCH) * PITCH,
    L = 14.55;
  if (Math.abs(x) < L && Math.abs(z) < L) {
    if (hx === undefined ? L - Math.abs(x) < L - Math.abs(z) : Math.abs(hz) > Math.abs(hx)) p.p.x += (x < 0 ? -1 : 1) * (L - Math.abs(x));
    else p.p.z += (z < 0 ? -1 : 1) * (L - Math.abs(z));
  }
}
const onRoad = (p) => {
  const x = Math.abs(p.p.x - Math.round(p.p.x / PITCH) * PITCH),
    z = Math.abs(p.p.z - Math.round(p.p.z / PITCH) * PITCH);
  return x > 17 || z > 17;
};

/* ───── 반응 ───── */
const BUSY = new Set(['doll', 'getup', 'off', 'cast']); // cast: 이야기 임무의 인물(mission.js)
let _to; // 구경하는 사람이 볼 자리
// fix 를 주면 구경하는 사람이 영웅이 아니라 그 자리를 본다(불난 천막, 종탑)
export function react(p, at, k, pow = k, fix) {
  if (BUSY.has(p.st)) return;
  // 강한 충격은 이미 놀란 사람도 날린다
  if (k > 0.95 && !p.r.gentle && p.p.distanceTo(at) < 4.5) {
    const d = _v.copy(p.p).sub(at).setY(0).normalize();
    knock(
      p,
      _w
        .copy(d)
        .multiplyScalar(5 + pow * 3)
        .setY(4 + pow),
    );
    p.todo = null;
    return;
  }
  if (p.todo || (p.scared > 0 && k < p.scared + 0.25)) return;
  const nerve = p.r.nerve + rv() * 0.3;
  let next;
  if (k > 0.6) next = nerve > 0.95 ? 'film' : nerve > 0.45 ? 'flee' : 'cower';
  else if (k > 0.25) next = nerve > 0.8 ? 'film' : nerve > 0.55 ? 'gawk' : nerve > 0.3 ? 'flee' : 'cower';
  else next = nerve > 0.75 ? 'cheer' : 'gawk';
  p.scared = k;
  p.todo = { next, at: at.clone(), k, fix };
  p.delay = 0.03 + rand() * 0.22 + p.p.distanceTo(at) * 0.008; // 소리가 닿고 알아채는 시간
}
// 무리의 소리: 한 번의 충격에 여럿이 놀라면 달아나는 비명, 놀란 탄성, 감탄 가운데 하나가 난다. 녹음이 여럿의 목소리라 혼자 놀랄 때는 내지 않는다
let voiceT = -9;
function voice(at) {
  let run = 0,
    look = 0,
    top = 0;
  for (const p of crowd) if (p.todo?.at.equals(at)) (p.todo.next === 'flee' || p.todo.next === 'cower' ? run++ : look++), (top = Math.max(top, p.todo.k));
  const n = run + look,
    mild = top <= 0.25; // 가볍게 놀란 것이면 셋은 모여야 하고 자주 내지 않는다
  if (n < (mild ? 3 : 2) || G.clock - voiceT < (mild ? 9 : 3.5)) return;
  voiceT = G.clock;
  sfx(mild ? 'ooh' : top > 0.6 && run > 1 ? 'scream' : 'gasp', at, clamp(0.4 + n * 0.1, 0.6, 1.3));
}
function startle(p) {
  const { at, k } = p.todo;
  p.next = p.todo;
  p.todo = null;
  p.st = 'flinch';
  p.t = 0;
  p.mark = 1;
  p.hv = 1.4 + k * 2.2;
  p.cross = null;
  p.yaw = Math.atan2(at.x - p.p.x, at.z - p.p.z);
  p.v
    .set(p.p.x - at.x, 0, p.p.z - at.z)
    .normalize()
    .multiplyScalar(1.2 + k * 2);
}
function dodge(p, h) {
  // 옆으로 폴짝 비켜선다
  const s = (p.p.x - h.p.x) * h.v.z - (p.p.z - h.p.z) * h.v.x > 0 ? 1 : -1,
    l = Math.hypot(h.v.x, h.v.z) || 1;
  p.st = 'flinch';
  p.t = 0;
  p.mark = 1;
  p.hv = 2.4;
  p.scared = 0.5;
  p.cool = 2.5;
  p.cross = null;
  p.v.set((h.v.z / l) * s * 4.6, 0, (-h.v.x / l) * s * 4.6);
  p.yaw = Math.atan2(h.p.x - p.p.x, h.p.z - p.p.z);
  p.next = { next: p.r.nerve > 0.6 ? 'gawk' : 'cower', at: h.p.clone(), k: 0.4 };
  p.todo = null;
}
/* ───── 래그돌: 넘어지는 동안만 강체 11개와 관절 10개를 만든다 ───── */
const DOLL = {
  hips: [7, 0.11, 0.05, 12],
  chest: [0.13, 0.12, 0.17, 22],
  head: [0.0, 0.11, 0.12, 5],
  shL: [0.09, 0.045, -0.14, 2.5],
  elL: [0.1, 0.038, -0.14, 2],
  shR: [0.09, 0.045, -0.14, 2.5],
  elR: [0.1, 0.038, -0.14, 2],
  hipL: [0.14, 0.068, -0.21, 8],
  knL: [0.15, 0.05, -0.22, 5],
  hipR: [0.14, 0.068, -0.21, 8],
  knR: [0.15, 0.05, -0.22, 5],
};
DOLL.hips[0] = 0.04;
// must: 한도가 차도 쓰러뜨린다(사슬에 묶을 때)
export function knock(p, v, must) {
  if (BUSY.has(p.st)) return;
  if (p.r.gentle || (!must && dolls.size >= (p.r.foe ? MAXALL : MAXDOLL))) {
    if (p.r.foe) {
      p.v.set(v.x * 0.6, 0, v.z * 0.6);
      return;
    }
    p.st = 'flinch';
    p.t = 0;
    p.mark = 1;
    p.hv = 2.2;
    p.scared = 0.6;
    p.v.set(v.x * 0.3, 0, v.z * 0.3).clampLength(0, 3.5);
    p.next = { next: 'cower', at: p.p.clone().sub(v), k: 0.4 };
    return;
  }
  const h = p.r.h,
    B = (p.B = {});
  p.st = 'doll';
  p.t = 0;
  p.rest = 0;
  p.mark = 1;
  p.todo = null;
  p.cross = null;
  dolls.add(p);
  p.root.updateMatrixWorld(true);
  for (const n in DOLL) {
    const [hl, r, oy, mass] = DOLL[n];
    p.J[n].matrixWorld.decompose(_v, _q, _s);
    const b = (B[n] = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(_v.x, _v.y + 0.03, _v.z)
        .setRotation(_q)
        .setLinearDamping(0.15)
        .setAngularDamping(1.6)
        .setAdditionalSolverIterations(4)
        .setSoftCcdPrediction(n === 'hips' || n === 'chest' ? 1 : 0), // 빠르게 던져져도 땅과 벽을 뚫지 않게 1m 앞까지 미리 닿음을 본다. 움직임을 잘라 막는 setCcdEnabled 는 쓰지 않는다: 관절로 이어져 겹쳐 있는 제 허벅지와 팔에 걸려 엉덩이와 가슴만 프레임마다 멈춰 서고, 온몸이 공중에서 떨며 관절이 14cm 까지 벌어졌다
    ));
    const top = n === 'chest' || n === 'head' ? 1.15 : 0.85;
    b.setLinvel({ x: v.x * top + p.v.x + rv() * 0.4, y: v.y * top, z: v.z * top + p.v.z + rv() * 0.4 }, true);
    const side = n === 'hips' || n === 'chest',
      d = RAPIER.ColliderDesc.capsule(hl * h, r * h)
        .setTranslation(0, oy * h, 0)
        .setMass(mass)
        .setFriction(0.85)
        .setRestitution(0.08)
        .setCollisionGroups(GROUP.body);
    if (side) d.setRotation(_q2.setFromAxisAngle(_s.set(0, 0, 1), PI / 2));
    world.createCollider(d, b);
  }
  for (const n in DOLL) {
    const [par, x, y, z] = REST[n];
    if (!par) continue;
    const a = { x: x * h, y: y * h, z: z * h },
      o = { x: 0, y: 0, z: 0 };
    let j;
    if (/^(el|kn)/.test(n)) {
      j = world.createImpulseJoint(RAPIER.JointData.revolute(a, o, { x: 1, y: 0, z: 0 }), B[par], B[n], true);
      n[0] === 'e' ? j.setLimits(-2.3, -0.03) : j.setLimits(0.03, 2.3);
    } else {
      j = world.createImpulseJoint(RAPIER.JointData.spherical(a, o), B[par], B[n], true); // 근육 긴장: 목과 허리가 완전히 풀리지 않게
      const k = { chest: 160, head: 40 }[n] ?? 9;
      for (const ax of [RAPIER.JointAxis.AngX, RAPIER.JointAxis.AngY, RAPIER.JointAxis.AngZ]) j.configureMotorPosition?.(ax, 0, k, k * 0.12);
    }
    j.setContactsEnabled(false);
  }
}
function dollOff(p) {
  for (const n in p.B) world.removeRigidBody(p.B[n]);
  p.B = null;
  dolls.delete(p);
}
/* ───── 사슬에 묶인 사람: 래그돌인 채 잡은 영웅을 따라간다 (규칙은 combat.js) ───── */
// 묶였다는 표시는 영웅의 hold 하나뿐이다. 영웅이 놓거나 나가면 저절로 풀린다
export const holder = (p) => walkers.heroes?.find((h) => h.hold?.p === p);
export function limp(p, v) {
  if (p.st === 'getup' || p.st === 'off') {
    p.from = null;
    p.st = 'walk';
  }
  p.root.position.copy(p.p); // 아직 한 번도 그리지 않은 자리일 수 있다
  knock(p, v, true);
  tie(p, true);
  return p.st === 'doll';
}
// 묶인 몸은 제 팔다리끼리 부딪히지 않고 잘 미끄러져야 끌 때 경련하듯 떨지 않는다
export function tie(p, on) {
  for (const n in p.B) {
    const c = p.B[n].collider(0);
    c.setCollisionGroups(!on ? GROUP.body : LEAD[n] || n === 'head' ? GROUP.tied : GROUP.limb); // 팔다리는 건물과 땅에만 닿는다: 가로수나 가로등에 팔이 걸린 채 끌리면 몸이 늘어났다가 총알처럼 튀었다
    c.setFriction(on ? 0.3 : 0.85);
    p.B[n].setAngularDamping(on ? 3 : 1.6);
  }
}
const LEAD = { chest: 1, hips: 0.75 }, // 가슴이 먼저 끌리고 팔다리는 관절에 딸려 온다
  each = (p, f) => {
    for (const n in p.B) {
      const v = p.B[n].linvel();
      f(v, LEAD[n] ?? 0.4);
      p.B[n].setLinvel(v, true);
    }
  };
// 손(a, 속도 v)에서 L 보다 멀면 당긴다. 부위마다 모자란 속도만 채워야 몸이 튀어 나갔다 늘어지기를 되풀이하지 않는다.
// brake: 감아들이는 중이라 지나치게 빨리 오면 늦춘다
export function leash(p, a, v, L, brake) {
  const c = p.B.chest.translation(),
    d = _v.set(a.x - c.x, a.y - c.y, a.z - c.z).length();
  if (!(d > 0.01 && d < 200) || (d <= L && !brake)) return;
  _v.divideScalar(d);
  const want = v.dot(_v) + clamp((d - L) * 6, 0, 24);
  each(p, (q, w) => {
    let k = want - (q.x * _v.x + q.y * _v.y + q.z * _v.z);
    k = d > L && k > 0 ? Math.min(k, 40) * Math.max(w, Math.min(1, k / 12)) : brake ? Math.min(k, 0) * 0.2 : 0; // 세게 당길 때는 온몸을 함께 옮겨 관절이 늘어나지 않게 한다
    q.x += _v.x * k;
    q.y += _v.y * k;
    q.z += _v.z * k;
  });
}
// 공중에서는 영웅 아래(to)에 매달려 흔들린다. 이 힘이 없으면 줄 끝에서 영웅 둘레를 빙빙 돈다
export function sway(p, to, v, dt) {
  const c = p.B.chest.translation(),
    u = p.B.chest.linvel();
  _v.set((to.x - c.x) * 14 - (u.x - v.x) * 4, (to.y - c.y) * 14 - (u.y - v.y) * 4, (to.z - c.z) * 14 - (u.z - v.z) * 4).clampLength(0, 60).multiplyScalar(dt);
  if (Number.isFinite(_v.x + _v.y + _v.z))
    each(p, (q) => {
      q.x += _v.x;
      q.y += _v.y;
      q.z += _v.z;
    });
}
// 가슴을 to 로 이끈다. v 는 그 점이 움직이는 속도
export function lead(p, to, v) {
  const c = p.B.chest.translation();
  _v.set(to.x - c.x, to.y - c.y, to.z - c.z).multiplyScalar(12).clampLength(0, 16).add(v).clampLength(0, 60); // 가로수나 벽에 걸려 뒤처진 몸을 한꺼번에 끌어오면 풀리는 순간 총알처럼 튄다
  if (Number.isFinite(_v.x + _v.y + _v.z))
    each(p, (q, w) => {
      w = 0.6 + w * 0.4;
      q.x += (_v.x - q.x) * w;
      q.y += (_v.y - q.y) * w;
      q.z += (_v.z - q.z) * w;
    });
}
// 몸 전체를 옮긴다. 다른 화면에서 따로 움직이던 사람을 잡은 사람 곁에 맞출 때 쓴다
export function carry(p, to) {
  const c = p.B.chest.translation(),
    x = to.x - c.x,
    y = to.y - c.y,
    z = to.z - c.z;
  for (const n in p.B) {
    const t = p.B[n].translation();
    p.B[n].setTranslation({ x: t.x + x, y: t.y + y, z: t.z + z }, true);
  }
}
export function toss(p, v) {
  for (const n in p.B) {
    p.B[n].setLinvel(v, true);
    p.B[n].setAngvel({ x: rv() * 4, y: rv() * 4, z: rv() * 4 }, true);
  }
}
function dollStep(p, dt) {
  p.t += dt;
  const h = p.r.h;
  _s.setScalar(h);
  for (const n in p.B) {
    const t = p.B[n].translation(),
      r = p.B[n].rotation();
    p.J[n].matrixWorld.compose(_v.set(t.x, t.y, t.z), _q.set(r.x, r.y, r.z, r.w), n === 'head' ? _w.setScalar(h * p.r.big) : _s);
  }
  for (const s of ['L', 'R']) p.J['an' + s].matrixWorld.multiplyMatrices(p.J['kn' + s].matrixWorld, _m.makeTranslation(0, -SH, 0));
  // 묶인 동안에는 팔이 몸통 옆에 붙어 보인다. 물리 몸은 그대로 두고 그리는 행렬만 바꾼다
  p.bind = damp(p.bind || 0, holder(p) ? 1 : 0, 12, dt);
  if (p.bind > 0.01)
    for (const n of ['shL', 'elL', 'shR', 'elR']) {
      const [a, x, y, z] = REST[n];
      _q.copy(p.B[n].rotation()).slerp(_q2.copy(p.B.chest.rotation()).multiply(ARM[n[0]]), p.bind);
      p.J[n].matrixWorld.compose(_v.set(x, y, z).applyMatrix4(p.J[a].matrixWorld), _q, _s);
    }
  const c = p.B.hips.translation(),
    v = p.B.hips.linvel();
  p.p.set(c.x, c.y, c.z);
  p.rest = Math.hypot(v.x, v.y, v.z) < 0.5 ? p.rest + dt : 0;
  if (holder(p)) p.t = p.rest = 0; // 묶인 동안에는 일어나지 않는다
  if (!Number.isFinite(c.x) || c.y < -3) {
    dollOff(p);
    spawn(p);
    return;
  }
  if ((p.rest > 0.9 && p.t > 1.6) || p.t > 6) {
    // 쓰러진 자세를 기억해 두고 일어나는 자세로 섞는다
    _v.set(0, 1, 0).applyQuaternion(_q.set(...((r) => [r.x, r.y, r.z, r.w])(p.B.chest.rotation())));
    p.yaw = Math.atan2(_v.x, _v.z);
    p.from = {};
    for (const n of JN) p.from[n] = p.J[n].matrixWorld.clone();
    if (c.y > 3) p.from = null; // 옥상에 떨어졌으면 아래 길에서 일어난다. 자세를 섞으면 날아 내려오는 것처럼 보인다
    dollOff(p);
    p.st = p.r.foe && p.hp <= 0 ? 'out' : 'getup';
    p.t = 0;
    p.p.y = onRoad(p) ? 0 : 0.12;
    p.v.set(0, 0, 0);
    keepOut(p);
  }
}
/* ───── 자세 ───── 0 허리 1·2 고개 3-5 왼팔 6-8 오른팔 9·10 엉덩이 11·12 무릎 13 비틀기 14 골반 흔들기 15 벌림 */
const set = (T, ...v) => {
  for (let i = 0; i < 17; i++) T[i] = v[i] || 0;
};
const GAIT = {
  walk: [1, 0.55, 0.02, 0, 0.03],
  fem: [1, 0.5, 0.01, 0.06, 0.01],
  old: [0.55, 0.3, 0.3, 0.02, 0.05],
  kid: [1.1, 0.8, 0.02, 0.03, 0.04],
  jog: [1.15, 0.75, 0.16, 0.02, 0.02],
  sway: [0.95, 0.7, 0.04, 0.07, 0.07],
  model: [1.15, 0.45, -0.04, 0.13, -0.02],
};
// 디딤 구간에는 발이 땅과 같은 속도로 뒤로 간다
const LEGS = [0, 0, 0, 0];
function stepLeg(i, ph, half, run, k, h) {
  const duty = 0.62 - run * 0.28,
    u = (((ph / (2 * PI)) % 1) + 1) % 1,
    span = (duty * half * 2) / h;
  let z,
    up = 0;
  if (u < duty) z = (0.5 - u / duty) * span;
  else {
    const q = (u - duty) / (1 - duty),
      e = q * q * (3 - 2 * q);
    z = (e - 0.5) * span;
    up = sin(q * PI) * (0.1 + run * 0.26) * (1.15 - 0.4 * q);
  }
  z *= k;
  const y = (TH + SH) * (0.975 + 0.019 * (1 - k) - run * 0.05) - up * k, // 서 있을 때는 무릎을 거의 편다
    d = clamp(Math.hypot(z, y), 0.3, (TH + SH) * 0.995),
    a = Math.acos(clamp((TH * TH + d * d - SH * SH) / (2 * TH * d), -1, 1)),
    b = Math.acos(clamp((TH * TH + SH * SH - d * d) / (2 * TH * SH), -1, 1));
  LEGS[i] = -(Math.atan2(z, y) + a);
  LEGS[i + 1] = PI - b;
}
function gait(p, sp, dt) {
  const [amp, arm, lean, hip, abd] = GAIT[p.r.gait],
    run = clamp((sp - 2.2) / 2.2, 0, 1),
    k = clamp(sp / 0.5, 0, 1),
    T = p.T;
  const half = (0.72 + run * 0.62) * amp ** 0.4 * p.r.h, // 한 걸음 거리
    va = (p.i * 0.618) % 1,
    vb = (p.i * 0.383) % 1; // 사람마다 다른 팔, 비틀림, 골반
  p.ph += ((sp * dt) / half) * PI;
  const s = sin(p.ph),
    c = cos(p.ph),
    late = sin(p.ph - 0.8), // 팔꿈치는 어깨보다 늦게 굽었다 펴진다
    sw = arm * (0.75 + run * 0.8) * k * (0.7 + va * 0.6),
    acc = clamp((sp - (p.osp ?? sp)) / Math.max(dt, 0.008), -6, 6);
  p.osp = sp;
  p.ac = (p.ac || 0) + (acc - (p.ac || 0)) * Math.min(1, dt * 7);
  p.lk = k;
  stepLeg(0, p.ph - PI / 2, half, run, k, p.r.h);
  stepLeg(2, p.ph + PI / 2, half, run, k, p.r.h);
  set(
    T,
    lean + run * 0.16 + p.ac * 0.022,
    sin(p.ph * 2) * 0.015 * k,
    k > 0.5 ? clamp(sin(p.ph * 0.11 + p.i) * 1.6 - 1, 0, 0.5) * (p.i % 2 ? 1 : -1) : 0, // 가끔 옆을 둘러본다
    s * sw - va * 0.05,
    0.1 + run * 0.08 + vb * 0.04,
    -(0.16 + run * 1.3) - (1 - late) * 0.2 * k,
    -s * sw - va * 0.05,
    -0.1 - run * 0.08 - vb * 0.04,
    -(0.16 + run * 1.3) - (1 + late) * 0.2 * k,
    LEGS[0],
    LEGS[2],
    LEGS[1],
    LEGS[3],
    s * (0.09 + vb * 0.07) * k,
    -c * (hip + 0.035 + va * 0.03) * k, // 디딘 쪽 골반이 올라가고 들린 다리 쪽이 처진다
    abd + 0.02,
  );
  if (p.r.gait === 'old') {
    T[1] = -0.18;
    T[11] += 0.18;
    T[12] += 0.18;
  }
  hold(p, run);
}
function hold(p, run = 0) {
  const T = p.T;
  if (p.parcel) {
    T[3] = T[6] = -0.62;
    T[4] = 0.1;
    T[7] = -0.1;
    T[5] = T[8] = -1.2;
    return;
  }
  if (p.armR === 'up' && run < 0.3) {
    T[6] = -0.55;
    T[7] = 0.06;
    T[8] = -1.75;
  } else if (p.armR) {
    T[6] = T[6] * 0.25 - 0.12;
    T[8] = -0.22;
  }
  if (p.armL) {
    T[3] *= 0.25;
    T[4] = 0.16;
    T[5] = -0.1;
  }
  if (p.umb) grasp(T);
}
// 펼친 우산은 가슴에 붙어 있다(peopleParts umbo). 손잡이(앞 0.22, 어깨 아래 0.185)에 손이 닿는 두 관절의 각도
function grasp(T) {
  T[6] = 0.24;
  T[7] = 0.05;
  T[8] = -2.1;
}
const lookAt = (p, h, T, w = 1) => {
  const dx = h.x - p.p.x,
    dz = h.z - p.p.z,
    dy = h.y - p.p.y - 1.5;
  T[2] = clamp(wrap(Math.atan2(dx, dz) - p.yaw), -1.15, 1.15) * w;
  T[1] = clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.95, 0.35) * w;
};
// 출근길은 서두르고, 우산 없이 비를 맞으면 뛰고, 폭염에는 느려진다
function mood(p) {
  const h = hour();
  let k = 1;
  if ((p.r.job === '회사원' || p.r.job === '학생') && h > 7 && h < 9.2) k = 1.3;
  if (W.rain > 0.25 && !p.umb && p.r.gait !== 'old') k = Math.max(k, 3.2 / p.r.pace);
  if (W.wx === 'heat') k *= 0.8;
  if (W.white > 0.4) k *= 0.85;
  if (h >= 22 || h < 5) k *= 1.1; // 밤길은 서두른다
  if (p.wary > 0) k *= 1.3;
  return k;
}
function weatherArms(p, T) {
  if (p.parcel) return;
  if (p.umb) grasp(T);
  else if (W.rain > 0.25) {
    T[3] = -2.5;
    T[4] = -0.15;
    T[5] = -1.7;
    T[0] += 0.12;
    T[1] = 0.25;
  } else if (W.snow > 0.3 && p.i % 2) {
    T[3] = T[6] = -0.75;
    T[4] = -0.25;
    T[7] = 0.25;
    T[5] = T[8] = -1.95;
    T[0] += 0.1 + sin(p.t * 40) * 0.006;
  } else if (W.wx === 'heat' && p.i % 3 === 0) {
    T[6] = -1.2;
    T[7] = 0.1;
    T[8] = -1.9 + sin(G.clock * 14 + p.i) * 0.3;
  }
}
/* ───── 생활: 길가에 머물고, 앉고, 모여 이야기하고, 나란히 걷고, 영웅을 알아본다 ───── */
const CALM = new Set(['go', 'sit', 'hang', 'chat', 'with']); // 느긋한 상태. 놀라면 다른 상태로 넘어가고, 맡아 둔 자리는 저절로 빈다
// 거리 물건에 딸린 자리 [옆, 앞, 하는 일]. 물건의 앞은 +z
const SEAT = {
  bench: [[-0.4, -0.03, 'sit'], [0.4, -0.03, 'sit']],
  chair: [[0, -0.03, 'sit']],
  busstop: [[-0.82, 0.3, 'sit'], [-0.16, 0.3, 'sit'], [0.75, 0.55, 'stop'], [1.8, 0.45, 'stop']],
  news: [[0, 0.62, 'read']],
};
const SEATY = 0.55; // 앉았을 때 엉덩이 관절의 높이(의자 판 0.465 + 허벅지 두께)
const fronts = new Map(); // 블록 번호 → 가게 앞 자리
const intact = (o) => propList().has(o) && (o.fixed || (o.body.isSleeping() && Math.abs(o.body.translation().x - o.home.x) + Math.abs(o.body.translation().z - o.home.z) < 0.06)); // 밀리거나 넘어진 물건은 쓰지 않는다
const seats = (o) =>
  (o.seats ??= SEAT[o.t.key].map(([a, b, kind]) => ({ kind, o, x: o.home.x + a * cos(o.yaw) + b * sin(o.yaw), z: o.home.z - a * sin(o.yaw) + b * cos(o.yaw), yaw: kind === 'read' ? o.yaw + PI : o.yaw, dry: o.t.key === 'busstop' })));
function shopsAt(i, j) {
  const id = (i + N) * SIDE + j + N;
  let L = fronts.get(id);
  if (!L) {
    const D = detailPlans[id] || [];
    L = D.filter((q) => q[0] === 'shop').map(([, x, , z, yaw]) => ({ kind: 'shop', x: x + sin(yaw) * 0.85, z: z + cos(yaw) * 0.85, yaw: yaw + PI, dry: D.some((q) => q[0] === 'awning' && q[1] === x && q[3] === z) }));
    fronts.set(id, L);
  }
  return L;
}
const taken = (s) => s.use && s.use.spot === s && CALM.has(s.use.st);
const stood = (s, p, r = 0.7) => crowd.some((q) => q !== p && q.spot && q.spot.use === q && CALM.has(q.st) && !(s.o && q.spot.o === s.o) && Math.abs(q.spot.x - s.x) + Math.abs(q.spot.z - s.z) < r); // 남이 서 있거나 가고 있는 자리 곁(같은 의자의 옆자리는 괜찮다)
const eyeOf = (q, p) => _eye.set(q.p.x, q.p.y + 1.5 + (q.r.h - p.r.h) * 1.55 + ((p.sit || 0) - (q.sit || 0)) * 0.42, q.p.z);
// 지금 선 보도: 블록과 어느 변인지. 같은 변의 자리까지는 곧장 걸어도 건물이나 찻길을 지나지 않는다
function sideOf(p) {
  const i = Math.round(p.p.x / PITCH),
    j = Math.round(p.p.z / PITCH),
    x = p.p.x - i * PITCH,
    z = p.p.z - j * PITCH,
    ew = Math.abs(x) > Math.abs(z),
    sg = (ew ? x : z) > 0 ? 1 : -1;
  return {
    i,
    j,
    ew,
    sg,
    at: (lat, along) => (ew ? [i * PITCH + sg * lat, along] : [along, j * PITCH + sg * lat]),
    has: (X, Z) => {
      const a = (ew ? X - i * PITCH : Z - j * PITCH) * sg,
        b = Math.abs(ew ? Z - j * PITCH : X - i * PITCH);
      return a > 14.62 && a < 17 && b < 16.6;
    },
  };
}
function drop(p) {
  if (p.spot?.use === p) p.spot.use = null;
  if (p.pal?.pal === p) p.pal.pal = null;
  p.spot = p.pal = null;
}
function take(p, s, stay) {
  drop(p);
  p.spot = s;
  s.use = p;
  p.st = 'go';
  p.t = 0;
  p.stay = stay;
  p.cross = null;
  const f = s.kind === 'sit' ? 0.46 : 0; // 의자는 앞에 가서 돌아앉는다
  p.ax = s.x + sin(s.yaw) * f;
  p.az = s.z + cos(s.yaw) * f;
}
function leave(p) {
  drop(p);
  p.idle = 20 + rand() * 38;
  home(p);
}
// 쉴 곳: 같은 보도의 빈자리 가운데 가까운 곳. 뛰는 사람과 배달원은 쉬지 않는다
function rest(p) {
  if (p.r.pace > 2.5 || p.parcel) return false;
  const here = sideOf(p),
    h = hour(),
    wetNow = W.rain > 0.25,
    soak = wetNow && !p.umb,
    open = h > 9 && h < 21.5;
  let best = null,
    bd = 17;
  const see = (s) => {
    if (taken(s) || !here.has(s.x, s.z) || stood(s, p)) return;
    if (soak ? !s.dry : wetNow && s.kind === 'sit' && !s.dry) return; // 젖은 의자에는 앉지 않고, 우산이 없으면 지붕 아래만 찾는다
    if (!soak && ((s.kind === 'shop' && !open) || (s.kind === 'read' && p.r.gait === 'kid'))) return;
    const d = Math.hypot(s.x - p.p.x, s.z - p.p.z) * (0.5 + rand());
    if (d < bd) (bd = d), (best = s);
  };
  for (const o of propList()) if (SEAT[o.t.key] && Math.abs(o.home.x - p.p.x) < 17 && Math.abs(o.home.z - p.p.z) < 17 && intact(o)) seats(o).forEach(see);
  shopsAt(here.i, here.j).forEach(see);
  if (!best) return false;
  take(p, best, soak ? 30 + rand() * 50 : { sit: 24 + rand() * 50, stop: 18 + rand() * 40, read: 6 + rand() * 7, shop: 6 + rand() * 11 }[best.kind]);
  p.soak = soak;
  return true;
}
// 마땅한 자리가 없으면 벽 앞으로 비켜서서 잠깐 쉰다
function aside(p) {
  const here = sideOf(p),
    [x, z] = here.at(14.8, (here.ew ? p.p.z : p.p.x) + Math.sign(here.ew ? p.v.z : p.v.x) * 1.1);
  if (stood({ x, z }, p)) return false;
  take(p, { kind: 'wall', x, z, yaw: (here.ew ? (here.sg * PI) / 2 : here.sg > 0 ? 0 : PI) + rv() * 0.5 }, 4 + rand() * 9);
  p.soak = false;
  return true;
}
// 근처를 걷던 사람 하나둘을 불러 길가에 모여 선다
function gather(p) {
  if (p.r.pace > 2.5 || p.parcel || W.rain > 0.25) return false;
  const here = sideOf(p),
    L = [];
  for (const q of crowd) {
    if (q === p || q.st !== 'walk' || q.cross || q.pal || q.r.pace > 2.5 || q.parcel || Math.abs(q.i - p.i) === 100 || !here.has(q.p.x, q.p.z)) continue;
    const d = Math.hypot(q.p.x - p.p.x, q.p.z - p.p.z);
    if (d < 11) L.push([d, q]);
  }
  if (!L.length) return false;
  const M = [p, ...L.sort((a, b) => a[0] - b[0]).slice(0, rand() < 0.35 ? 2 : 1).map((a) => a[1])],
    n = M.length,
    along = here.ew ? p.p.z : p.p.x;
  // 차도 쪽 물건 줄의 빈 데에 선다(걷는 길은 비워 둔다). 가로등이나 남이 선 자리와 겹치면 조금 옮겨 보고, 없으면 그만둔다
  let x, z;
  const P = [...propList()],
    d = [0, 1.7, -1.7, 3.4, -3.4].find((d) => (([x, z] = here.at(16.12, along + d)), here.has(x, z) && !stood({ x, z }, p, 1.5) && !P.some((o) => Math.abs(o.home.x - x) < 1.3 && Math.abs(o.home.z - z) < 1.3)));
  if (d === undefined) return false;
  const g = { m: M, x, z, who: 0, next: G.clock + 2.5, end: G.clock + 16 + rand() * 26, laugh: false },
    r = n > 2 ? 0.56 : 0.5,
    a0 = (here.ew ? 0 : PI / 2) + (n > 2 ? PI / 6 : 0);
  M.forEach((q, k) => {
    const a = a0 + (k * PI * 2) / n,
      X = x + sin(a) * r,
      Z = z + cos(a) * r;
    take(q, { kind: 'chat', g, x: X, z: Z, yaw: Math.atan2(x - X, z - Z) }, 99);
    q.soak = false;
  });
  return true;
}
// 나란히 걷는 짝: 이미 걷고 있는 사람의 왼쪽에 선다. 어린이는 어른 곁에
function pair(p, first) {
  const kid = p.r.gait === 'kid';
  if (p.r.pace > 2.5 || p.parcel) return;
  for (const q of crowd) {
    if (q === p || q.st !== 'walk' || q.cross || q.pal || q.r.gait === 'kid' || q.r.pace > 2.5 || q.parcel || Math.abs(q.i - p.i) === 100) continue;
    if (!kid && Math.abs(q.r.pace - p.r.pace) > 0.35 * p.r.pace) continue;
    const d = Math.hypot(q.p.x - S.p.x, q.p.z - S.p.z);
    if (d > NEAR - 6 || !(first || d > 55)) continue; // 보이지 않는 먼 곳에서만 짝을 짓는다
    p.pal = q;
    q.pal = p;
    p.st = 'with';
    p.t = 0;
    p.p.set(q.p.x + cos(q.yaw) * 0.62, q.p.y, q.p.z - sin(q.yaw) * 0.62);
    p.yaw = q.yaw;
    return;
  }
}
// 영웅을 알아본다. 치안이 곧 평판이다: 믿는 동네에서는 손을 흔들고, 아이는 뛰며 반기고, 관광객은 사진을 찍는다. 흉흉한 동네에서는 눈길을 피해 서두른다
function greet(p) {
  const rep = law[zoneAt(p.p.x, p.p.z)] ?? 70;
  p.hi = 30 + rand() * 50;
  if (rep < 40) p.wary = 3.5;
  else if (rep < 55 || rand() < 0.3) p.nod = 1.8;
  else if (p.st === 'walk' && !p.cross && !p.pal && !onRoad(p) && rep > 62 && (p.r.gait === 'kid' || p.r.nerve > 0.9)) {
    p.st = p.r.gait === 'kid' ? 'cheer' : 'film';
    p.fix = null;
    p.t = 0;
    p.stay = 2.4 + rand() * 2;
    p.v.set(0, 0, 0);
  } else p.wave = 2 + rand();
}
// 사건이 풀리면 지켜보던 사람들이 박수를 치고 환호한다
export function applaud(at, r = 28) {
  for (const p of crowd) {
    if (BUSY.has(p.st) || p.st === 'throw' || p.st === 'angry' || onRoad(p) || Math.hypot(p.p.x - at.x, p.p.z - at.z) > r) continue;
    drop(p);
    p.todo = p.cross = null;
    p.st = p.r.gait === 'kid' || p.r.nerve + rv() * 0.3 > 0.85 ? 'cheer' : 'clap';
    p.t = -rand() * 0.7;
    p.stay = 2.6 + rand() * 2.4;
    p.v.set(0, 0, 0);
  }
  const L = crowd.filter((p) => (p.st === 'cheer' || p.st === 'clap') && p.t <= 0 && Math.hypot(p.p.x - at.x, p.p.z - at.z) <= r); // 방금 손뼉을 치기 시작한 사람들
  if (L.length > 1) sfx(L.length > 5 ? 'ovation' : 'cheer', at, clamp(0.5 + L.length * 0.08, 0.7, 1.4)), L.some((p) => p.r.gait === 'kid') && sfx('giggle', at, 0.8);
}
export const lifeKit = { rest, gather, aside, pair, greet, take, leave, sideOf, shopsAt, seats, intact, CALM }; // 점검용
function act(p, dt, hero) {
  const T = p.T;
  p.t += dt;
  p.kr = 10;
  p.phone = p.own;
  let speed = 0;
  const face = (x, z, k = 8) => {
    p.yaw += wrap(Math.atan2(x - p.p.x, z - p.p.z) - p.yaw) * (1 - Math.exp(-k * dt));
  };
  switch (p.st) {
    case 'walk': {
      const dx = p.gx - p.p.x,
        dz = p.gz - p.p.z,
        d = Math.hypot(dx, dz);
      speed = p.r.pace * (p.cross ? Math.max(1, 1.9 / p.r.pace) : 1) * mood(p);
      if (p.pal && p.pal.st !== 'with') p.pal = null;
      if (p.pal) speed = Math.min(speed, p.pal.r.pace * (p.pal.r.gait === 'kid' ? 1.3 : 1.12)); // 짝의 걸음에 맞춘다
      if (d < 0.12 || dx * p.lx + dz * p.lz < 0.12) {
        arrive(p);
        break;
      }
      const hx = dx / d,
        hz = dz / d,
        gap = sidestep(p, hx, hz, dt);
      if (gap < 0.8) speed = Math.min(speed, 0.45 + gap); // 앞사람에 바짝 붙으면 늦춘다
      p.sv = Math.max(0, p.v.x * hx + p.v.z * hz);
      p.sv += (speed - p.sv) * (1 - Math.exp(-4.5 * dt)); // 출발과 멈춤에 가감속
      p.v.set(hx * p.sv + hz * p.side, 0, hz * p.sv - hx * p.side);
      face(p.p.x + p.v.x + hx, p.p.z + p.v.z + hz, 6);
      if (Math.abs(p.side) > 0.05) keepOut(p, hx, hz);
      gait(p, p.sv, dt);
      if (hero && p.i % 2 && hero.p.distanceToSquared(p.p) < 70) lookAt(p, hero.p, T, 0.65);
      weatherArms(p, T);
      if (p.pal) {
        // 짝과 이야기하며 걷는다. 아이의 손을 잡는다
        lookAt(p, eyeOf(p.pal, p), T, Math.floor(G.clock / 3.4 + p.pal.i) % 2 ? 0.3 : 0.7);
        if (p.pal.r.gait === 'kid' && !p.armL && !p.parcel) (T[3] = 0.05), (T[4] = 0.3), (T[5] = -0.1);
      } else if (!p.cross) {
        const soak = W.rain > 0.3 && !p.umb,
          h = hour();
        if (soak) {
          if (p.i % 5 < 3 && (p.roof = (p.roof ?? 1 + rand() * 4) - dt) < 0) (p.roof = 4 + rand() * 6), rest(p); // 우산이 없으면 열에 여섯은 지붕 아래를 찾고, 나머지는 그냥 뛴다
        } else if ((p.idle -= dt * (h >= 22 || h < 6 ? 0.45 : 1)) < 0) {
          p.idle = 20 + rand() * 38;
          const u = rand();
          (u < 0.27 && gather(p)) || (u < 0.8 && rest(p)) || aside(p);
        }
      }
      break;
    }
    case 'wait': {
      const c = p.cross,
        dx = c.x - p.p.x,
        dz = c.z - p.p.z,
        d = Math.hypot(dx, dz);
      if (d > 0.2 && p.t < 6) {
        // 건널목 앞 제 자리까지 걸어가 선다
        const sp = Math.min(p.r.pace, 0.3 + d * 2);
        p.v.set((dx / d) * sp, 0, (dz / d) * sp);
        face(c.x, c.z, 6);
      } else {
        p.v.multiplyScalar(Math.exp(-9 * dt));
        p.yaw += wrap(c.yaw - p.yaw) * (1 - Math.exp(-5 * dt));
      }
      gait(p, p.v.length(), dt);
      T[2] = sin(p.t * 0.9 + p.i) * 0.5;
      weatherArms(p, T);
      if (greenLeft(c.ax ? 0 : 1) > 6.5 && p.t > 0.3 + (p.i % 5) * 0.15) {
        p.bi = c.ni;
        p.bj = c.nj;
        p.k = c.k;
        goal(p);
        // 서 있던 줄 그대로 나란히 건넌다
        const far = 14.75 + rand() * 0.9;
        if (c.ax) aim(p, c.x, cz(p) + CORNER[p.k][1] * far);
        else aim(p, cx(p) + CORNER[p.k][0] * far, c.z);
        p.st = 'walk';
      }
      break;
    }
    case 'go': {
      // 맡아 둔 자리로 간다
      const s = p.spot;
      if (!s || s.use !== p || (s.o && !intact(s.o)) || p.t > 22) {
        leave(p);
        break;
      }
      const dx = p.ax - p.p.x,
        dz = p.az - p.p.z,
        d = Math.hypot(dx, dz);
      if (d < 0.14) {
        p.st = s.kind === 'sit' ? 'sit' : s.kind === 'chat' ? 'chat' : 'hang';
        p.t = 0;
        p.v.set(0, 0, 0);
        if (s.kind === 'sit') {
          // 키에 맞춰 앉는다: 큰 사람은 무릎이 올라오고 아이는 발이 뜬다
          const c = clamp((SEATY / p.r.h - 0.13 - SH) / TH, -0.12, 0.12);
          p.sa = Math.acos(c);
          p.dy = SEATY - p.r.h * (0.13 + SH + TH * c);
        }
        break;
      }
      const hx = dx / d,
        hz = dz / d,
        gap = d > 1.6 ? sidestep(p, hx, hz, dt) : ((p.side = damp(p.side || 0, 0, 6, dt)), 9); // 다 와서는 비켜 서지 않는다
      speed = Math.min(p.r.pace * mood(p), 0.4 + d * 1.5, gap < 0.8 ? 0.45 + gap : 9);
      p.sv = Math.max(0, p.v.x * hx + p.v.z * hz);
      p.sv += (speed - p.sv) * (1 - Math.exp(-4.5 * dt));
      p.v.set(hx * p.sv + hz * p.side, 0, hz * p.sv - hx * p.side);
      face(p.p.x + p.v.x + hx, p.p.z + p.v.z + hz, 6);
      gait(p, p.sv, dt);
      weatherArms(p, T);
      break;
    }
    case 'sit': {
      // 앉는 0.6초 동안 자리 위로 물러나 앉고, 일어날 때는 다시 앞으로 나온다
      const s = p.spot;
      if (!s || s.use !== p) {
        leave(p);
        break;
      }
      if (p.t < p.stay && (!intact(s.o) || (W.rain > 0.25 && !s.dry))) p.stay = p.t; // 의자가 밀리거나 비가 오면 일어난다
      const up = p.t >= p.stay,
        k = up ? 1 - clamp((p.t - p.stay) / 0.7, 0, 1) : clamp(p.t / 0.6, 0, 1),
        e = k * k * (3 - 2 * k),
        a = p.sa * e;
      if (up && k <= 0) {
        leave(p);
        break;
      }
      p.p.x = p.ax + (s.x - p.ax) * e;
      p.p.z = p.az + (s.z - p.az) * e;
      p.v.set(0, 0, 0);
      p.yaw += wrap(s.yaw - p.yaw) * (1 - Math.exp(-9 * dt));
      p.sit = e;
      p.kr = 8;
      set(T, -0.06 * e, 0, 0, -0.45 * e, 0.1, -0.8 * e, -0.45 * e, -0.1, -0.8 * e, -a, -a, a, a, 0, 0, 0.07);
      if (e > 0.9) {
        const nb = s.o.seats.find((q) => q !== s && q.kind === 'sit' && q.use?.spot === q && q.use.st === 'sit'),
          v = p.own ? 0 : p.armR === 'up' ? 5 : nb ? 4 : p.i % 4;
        if (v === 4) {
          // 옆 사람과 이야기
          const q = nb.use,
            my = Math.floor(G.clock / 3.1) % 2 === (p.i < q.i ? 0 : 1);
          lookAt(p, eyeOf(q, p), T, 0.75);
          if (my && !p.armR && !p.umb) (T[6] = -0.75 + sin(p.t * 3.1) * 0.2), (T[7] = -0.12), (T[8] = -1.35 + sin(p.t * 4.3) * 0.28);
          else T[1] += Math.max(0, sin(p.t * 2.3 + p.i)) ** 8 * 0.2;
        } else if (v === 0) {
          // 전화기를 들여다본다
          p.phone = true;
          (T[0] = 0.16), (T[1] = 0.42), (T[6] = -0.8), (T[7] = 0.1), (T[8] = -1.55);
        } else if (v === 1) {
          // 다리를 뻗고 팔짱을 낀다
          (T[11] = a - 0.5), (T[12] = a - 0.32), (T[0] = -0.12);
          (T[3] = -0.62), (T[4] = -0.5), (T[5] = -1.85), (T[6] = -0.55), (T[7] = 0.5), (T[8] = -1.95);
        } else if (v === 2) {
          // 지나가는 사람을 구경한다
          T[2] = sin(p.t * 0.33 + p.i) * 0.75;
          T[1] = 0.05;
        } else if (v === 3) {
          // 무릎에 팔꿈치를 얹고 숙인다
          (T[0] = 0.5), (T[1] = -0.3), (T[3] = T[6] = -0.95), (T[5] = T[8] = -1.0), (T[4] = -0.12), (T[7] = 0.12);
        } else {
          // 커피를 한 모금씩
          const sip = p.t % 9 > 7.4;
          (T[6] = sip ? -1.35 : -0.6), (T[7] = 0.1), (T[8] = sip ? -2.2 : -1.45);
          if (sip) T[1] = -0.18;
        }
        if (p.umb) grasp(T);
      }
      break;
    }
    case 'hang': {
      // 자리에 서서: 진열창 구경, 버스 기다리기, 신문 보기, 비 긋기, 벽 앞에서 쉬기
      const s = p.spot;
      if (!s || s.use !== p || (s.o && !intact(s.o)) || p.t > p.stay || (p.soak && W.rain < 0.15 && p.t > 4)) {
        leave(p);
        break;
      }
      p.v.multiplyScalar(Math.exp(-8 * dt));
      p.yaw += wrap(s.yaw - p.yaw) * (1 - Math.exp(-5 * dt));
      gait(p, p.v.length(), dt);
      T[14] = sin(p.t * 0.45 + p.i) * 0.05;
      const v = p.i % 3,
        right = !p.armR && !p.parcel && !p.umb,
        free = right && !p.armL,
        fold = () => ((T[3] = -0.62), (T[4] = -0.5), (T[5] = -1.85), (T[6] = -0.55), (T[7] = 0.5), (T[8] = -1.95));
      if (p.soak) {
        // 비를 긋는다: 팔을 감싸 쥐고 하늘을 살핀다
        if (!p.parcel) (T[3] = T[6] = -0.75), (T[4] = -0.25), (T[7] = 0.25), (T[5] = T[8] = -1.95);
        T[1] = p.t % 6 > 4.2 ? -0.5 : 0.05;
        T[2] = sin(p.t * 0.4 + p.i) * 0.5;
        T[0] += 0.08;
      } else if (s.kind === 'shop') {
        // 진열창을 천천히 훑어보다가 가리키거나 허리에 손을 얹는다
        T[2] = sin(p.t * 0.5 + p.i) * 0.5;
        T[1] = 0.14 + sin(p.t * 0.31 + p.i) * 0.1;
        T[0] += 0.06;
        if (v === 1 && right && p.t % 7 > 5) (T[6] = -1.2 + T[1]), (T[7] = -0.1), (T[8] = -0.3);
        else if (v === 2 && free) (T[3] = T[6] = 0.2), (T[4] = 0.75), (T[7] = -0.75), (T[5] = T[8] = -1.6);
      } else if (s.kind === 'stop') {
        // 차가 오는 쪽을 내다보고 이따금 손목시계를 본다
        T[2] = 0.35 + sin(p.t * 0.45 + p.i) * 0.55;
        if (!p.armL && !p.parcel && p.t % 11 > 9.2) (T[3] = -0.95), (T[4] = -0.4), (T[5] = -1.7), (T[1] = 0.42), (T[2] = 0.28);
      } else if (s.kind === 'read') {
        (T[1] = 0.5), (T[0] += 0.16), (T[2] = sin(p.t * 0.8) * 0.12);
      } else if ((p.own || v === 0) && (p.own || right)) {
        // 벽 앞에서 전화기를 본다
        p.phone = true;
        (T[6] = -0.55), (T[7] = 0.06), (T[8] = -1.9), (T[1] = 0.32), (T[2] = 0);
      } else if (v === 1 && right && p.r.gait !== 'kid') p.call = Math.max(p.call, 0.4); // 서서 통화한다
      else {
        T[2] = sin(p.t * 0.6 + p.i) * 0.7;
        if (free) fold();
      }
      if (p.umb) grasp(T);
      break;
    }
    case 'chat': {
      // 모여 선 이야기: 돌아가며 말하고, 듣는 사람은 끄덕이고 웃는다
      const s = p.spot,
        g = s?.g;
      let n = 0;
      if (g) for (const q of g.m) if (q.spot?.g === g && CALM.has(q.st)) n++;
      if (!g || s.use !== p || n < 2 || G.clock > g.end + g.m.indexOf(p) * 0.5) {
        leave(p);
        break;
      }
      if (G.clock > g.next) {
        g.who = (g.who + 1 + ((rand() * (g.m.length - 1)) | 0)) % g.m.length;
        g.next = G.clock + 2.2 + rand() * 3.6;
        g.laugh = rand() < 0.22;
      }
      p.v.multiplyScalar(Math.exp(-8 * dt));
      p.yaw += wrap(s.yaw - p.yaw) * (1 - Math.exp(-4 * dt));
      gait(p, p.v.length(), dt);
      T[14] = sin(p.t * 0.5 + p.i) * 0.05;
      const sp = g.m[g.who],
        v = p.i % 4,
        free = !p.parcel && !p.umb;
      if (G.clock > g.end - 1) {
        // 헤어지며 손을 든다
        if (free && !p.armR) (T[6] = -2.2), (T[7] = -0.3), (T[8] = -0.7 + sin(p.t * 10) * 0.3);
      } else if (sp === p) {
        // 말하는 사람: 손짓하며 듣는 사람을 번갈아 본다
        lookAt(p, eyeOf(g.m[(g.who + 1 + (((p.t / 2.6) | 0) % (g.m.length - 1))) % g.m.length], p), T, 0.8);
        T[1] += sin(p.t * 6.3) * 0.03;
        if (free && !p.armR) (T[6] = -0.7 + sin(p.t * 3.1) * 0.22), (T[7] = -0.14), (T[8] = -1.3 + sin(p.t * 4.3) * 0.3);
        if (free && !p.armL) (T[3] = -0.35 + sin(p.t * 2.3 + 1) * 0.18), (T[5] = -0.95);
      } else {
        if (sp.st === 'chat') lookAt(p, eyeOf(sp, p), T, 0.9);
        T[1] += Math.max(0, sin(p.t * 2.3 + p.i)) ** 8 * 0.22;
        if (g.laugh) (T[0] = -0.13 + sin(p.t * 19) * 0.035), (T[1] -= 0.22);
        else if (v === 0 && free && !p.armR && !p.armL) (T[3] = -0.62), (T[4] = -0.5), (T[5] = -1.85), (T[6] = -0.55), (T[7] = 0.5), (T[8] = -1.95);
        else if (v === 1 && free && !p.armL) (T[3] = 0.2), (T[4] = 0.75), (T[5] = -1.6);
        else if (v === 2 && free && !p.armR) (T[6] = -0.95), (T[7] = 0.25), (T[8] = -2.35); // 턱을 괸다
      }
      if (p.umb) grasp(T);
      break;
    }
    case 'with': {
      // 짝의 왼쪽 어깨 옆에서 발을 맞춘다
      const a = p.pal;
      if (!a || a.pal !== p || (a.st !== 'walk' && a.st !== 'wait')) {
        leave(p);
        break;
      }
      // 마주 오는 사람이 있거나 옆자리가 붐비면 짝의 뒤로 붙어 한 줄로 간다
      const fx = sin(a.yaw),
        fz = cos(a.yaw);
      let tight = false;
      around(p, (q) => {
        const x = q.p.x - a.p.x - fz * 0.62,
          z = q.p.z - a.p.z + fx * 0.62,
          f = x * fx + z * fz;
        if (q !== a && f > -0.5 && f < 2.8 && Math.abs(x * fz - z * fx) < 0.6) tight = true;
      });
      p.tuck = damp(p.tuck || 0, tight ? 1 : 0, tight ? 6 : 2.5, dt);
      const ls = 0.62 - p.tuck * 0.5,
        lb = p.tuck * 0.72,
        c = a.cross?.px === undefined ? null : a.cross; // 건널목에서는 짝 옆의 제 칸에 서고, 건널 때도 그 간격 그대로 간다
      p.v.set(a.v.x + (a.p.x + (c ? c.px - c.x : fz * ls - fx * lb) - p.p.x) * 3.5, 0, a.v.z + (a.p.z + (c ? c.pz - c.z : -fx * ls - fz * lb) - p.p.z) * 3.5);
      const ex = p.p.x - a.p.x,
        ez = p.p.z - a.p.z,
        ed = Math.hypot(ex, ez) || 1;
      if (ed < 0.5) p.v.addScaledVector(_v.set(ex / ed, 0, ez / ed), (0.5 - ed) * 14); // 자리를 바꿀 때 짝의 몸을 뚫고 지나가지 않는다
      const sp = Math.min(p.v.length(), 4.5),
        my = Math.floor(G.clock / 3.4 + p.i) % 2 === 0;
      p.v.setLength(sp);
      if (sp > 0.3) face(p.p.x + p.v.x, p.p.z + p.v.z, 6);
      else p.yaw += wrap(a.yaw - p.yaw) * (1 - Math.exp(-5 * dt));
      gait(p, sp, dt);
      weatherArms(p, T);
      lookAt(p, eyeOf(a, p), T, my ? 0.75 : 0.35);
      if (p.r.gait === 'kid' && !p.armR && !p.parcel) (T[6] = -0.1), (T[7] = -1.25), (T[8] = -0.15); // 손을 잡는다
      else if (my && sp < 3 && !p.armR && !p.parcel && !p.umb) (T[6] = -0.65 + sin(p.t * 3.1) * 0.2), (T[7] = -0.12), (T[8] = -1.3 + sin(p.t * 4.3) * 0.28);
      break;
    }
    case 'clap': {
      p.v.set(0, 0, 0);
      if (hero) face(hero.p.x, hero.p.z, 6);
      gait(p, 0, dt);
      if (hero) lookAt(p, hero.p, T);
      if (!p.parcel && !p.umb && !p.armR && !p.armL) {
        const c = sin(p.t * 20 + p.i) * 0.5 + 0.5;
        (T[3] = T[6] = -0.45), (T[4] = -0.38 + c * 0.2), (T[7] = 0.38 - c * 0.2), (T[5] = T[8] = -1.45); // 가슴 앞에서 손뼉
      } else T[1] += Math.max(0, sin(p.t * 5)) * 0.15;
      if (p.t > p.stay) home(p);
      break;
    }
    case 'flinch':
      p.v.multiplyScalar(Math.exp(-3.5 * dt));
      p.kr = 24;
      set(T, -0.24, -0.12, 0, -1.75, 0.3, -1.7, -1.6, -0.3, -1.85, -0.75, -0.25, 0.95, 0.6, 0, 0, 0.12);
      if (p.t > 0.55 + (p.i % 4) * 0.08) {
        p.st = p.next.next;
        p.at = p.next.at;
        p.fix = p.next.fix ? p.at : null;
        p.t = 0;
        p.stay = { flee: 2.6, cower: 2.2, film: 5, cheer: 2.6, gawk: 2.8 }[p.st] * (0.8 + rand() * 0.6);
      }
      break;
    case 'flee': {
      const dx = p.p.x - p.at.x,
        dz = p.p.z - p.at.z,
        l = Math.hypot(dx, dz) || 1;
      speed = p.r.gait === 'old' ? 1.9 : 4.4; // 벽을 따라 달아난다
      _v.set(dx / l, 0, dz / l);
      const x = p.p.x - Math.round(p.p.x / PITCH) * PITCH,
        z = p.p.z - Math.round(p.p.z / PITCH) * PITCH;
      if (Math.abs(x) > Math.abs(z)) _v.x *= 0.12;
      else _v.z *= 0.12;
      if (_v.length() < 0.35) _v.set(Math.abs(x) > Math.abs(z) ? 0 : 1, 0, Math.abs(x) > Math.abs(z) ? 1 : 0);
      _v.normalize();
      p.v.lerp(_v.multiplyScalar(speed), 1 - Math.exp(-6 * dt));
      face(p.p.x + p.v.x, p.p.z + p.v.z, 10);
      gait(p, p.v.length(), dt);
      p.kr = 18;
      if (p.i % 3 === 0 && !p.parcel) {
        T[3] = -2.6 + sin(p.t * 17) * 0.3;
        T[6] = -2.6 - sin(p.t * 17) * 0.3;
        T[4] = 0.35;
        T[7] = -0.35;
        T[5] = T[8] = -0.5;
      } else if (p.t % 1.1 < 0.4) T[2] = 1.1;
      if (p.t > p.stay) home(p);
      break;
    }
    case 'cower': {
      p.v.set(0, 0, 0);
      const q = sin(p.t * 31) * 0.02;
      set(T, 0.62 + q, 0.45, 0, -2.45, 0.28, -2.2, -2.45, -0.28, -2.2, -1.75, -1.35, 2.15, 2.1, 0, 0, 0.12);
      if (p.t > p.stay) home(p);
      break;
    }
    case 'film':
      p.v.set(0, 0, 0);
      if ((_to = p.fix || hero?.p)) face(_to.x, _to.z, 5);
      gait(p, 0, dt);
      if (_to) lookAt(p, _to, T);
      T[6] = -1.45 + T[1] * 0.7;
      T[7] = 0.12;
      T[8] = -0.35;
      if (p.i % 2) {
        T[3] = T[6];
        T[4] = -0.12;
        T[5] = -0.35;
      }
      if (p.t > p.stay) home(p);
      break;
    case 'cheer':
      p.v.set(0, 0, 0);
      if (hero) face(hero.p.x, hero.p.z, 6);
      gait(p, 0, dt);
      T[3] = -2.7 + sin(p.t * 11) * 0.25;
      T[6] = -2.7 - sin(p.t * 11) * 0.25;
      T[4] = 0.3;
      T[7] = -0.3;
      T[5] = T[8] = -0.4;
      T[1] = -0.3;
      if (p.hop <= 0 && p.i % 2) p.hv = 1.9;
      if (p.t > p.stay) home(p);
      break;
    case 'gawk':
      p.v.set(0, 0, 0);
      if ((_to = p.fix || hero?.p)) face(_to.x, _to.z, 3);
      gait(p, 0, dt);
      if (_to) lookAt(p, _to, T);
      if (p.i % 3 === 1 && !p.parcel) {
        T[6] = -1.75 + T[1] * 0.6;
        T[8] = -0.08;
        T[7] = -0.05;
      }
      T[0] = -0.08;
      if (p.t > p.stay) home(p);
      break;
    case 'throw':
      // 돌 던지기: 뒤로 젖혔다가 0.55초에 놓는다
      p.v.set(0, 0, 0);
      if (hero) face(hero.p.x, hero.p.z, 9);
      gait(p, 0, dt);
      p.kr = 20;
      if (p.t < 0.55) {
        T[6] = 0.7 - Math.min(1, p.t * 3) * 3.4;
        T[7] = -0.5;
        T[8] = -1.5;
        T[13] = -0.35;
        T[0] = -0.12;
      } else {
        T[6] = -1.0;
        T[8] = -0.1;
        T[13] = 0.4;
        T[0] = 0.28;
        if (!p.thrown) {
          p.thrown = true;
          G.rock?.(p, hero || S);
        }
      }
      if (p.t > 1.1) {
        p.st = 'angry';
        p.t = 0;
        p.stay = 1.6;
        p.thrown = false;
      }
      break;
    case 'angry':
      p.v.set(0, 0, 0);
      if (hero) face(hero.p.x, hero.p.z, 6);
      gait(p, 0, dt);
      T[6] = -1.9;
      T[7] = -0.25;
      T[8] = -1.5 + sin(p.t * 15) * 0.45;
      T[3] = 0.2;
      T[4] = 0.75;
      T[5] = -1.6;
      T[0] = 0.1;
      if (p.t > p.stay) home(p);
      break;
    case 'cast': {
      p.v.set(0, 0, 0);
      // 얼굴: 눈을 깜빡이고, 제 대사에 입을 움직이고, 말의 결에 맞는 표정을 짓는다(peopleSkin.js 의 liveFace). 말하는 줄(word)과 표정(mien)은 mission.js 가 넣는다
      const F = (p.face ??= liveFace(p.look));
      if (F) {
        if (p.word !== F.word) (F.word = p.word), (F.say = p.word ? [Array.isArray(p.word[3]) ? p.word[3][G.me.ci] : p.word[3], p.word[1] - p.word[0]] : null); // 영웅마다 글이 다른 줄은 내 영웅의 글
        F.feel = p.mien;
        F.look = hero ? AHEAD : null; // 마주 선 영웅의 얼굴을 본다(고개는 아래에서 돌린다)
        F.tick(dt);
      }
      if (p.run) {
        // 옥상을 뛰어넘으며 달아난다: 오를 때는 무릎을 당기고 내릴 때는 다리를 뻗는다
        const up = clamp(p.air / 9, -1, 1);
        face(p.p.x + sin(p.way), p.p.z + cos(p.way), 12);
        p.kr = 16;
        set(T, 0.35, -0.2, 0, -1.5 + up * 0.7, 0.35, -0.7, 0.9 - up * 0.5, -0.35, -0.8, -1.5 - up * 0.5, 0.55 + up * 0.35, 1.5 + up * 0.5, 0.7, 0, 0, 0.1);
        break;
      }
      if (hero) face(hero.p.x, hero.p.z, 4);
      gait(p, 0, dt);
      if (p.fear) set(T, 0.5 + sin(p.t * 27) * 0.02, 0.4, 0, -2.4, 0.28, -2.2, -2.4, -0.28, -2.2, -1.2, -0.95, 1.6, 1.5, 0, 0, 0.12);
      else if (p.up) {
        // 높이 걸린 것을 올려다보며 손을 뻗고 발을 구른다(놓친 풍선)
        (T[1] = -0.75), (T[6] = -2.75 + sin(p.t * 7) * 0.12), (T[7] = -0.2), (T[8] = -0.25), (T[3] = -0.4), (T[5] = -0.9);
        if (p.hop <= 0 && sin(p.t * 2.1) > 0.92) p.hv = 1.7;
      } else {
        if (hero) lookAt(p, _eye.copy(hero.p).setY(hero.p.y + 0.75), T);
        if (p.nod > 0 && p.nod < 0.63) T[1] += 0.24 * sin(p.nod * 5); // 영웅의 말이 끝날 즈음 한 번 끄덕인다(mission.js 가 대사 시간으로 센다: 모든 화면에서 같다)
        T[14] = sin(p.t * 0.6) * 0.045;
        if (p.say) {
          // 말하는 손짓
          T[6] = -0.7 + sin(p.t * 3.1) * 0.22;
          T[7] = -0.14;
          T[8] = -1.3 + sin(p.t * 4.3) * 0.3;
          T[3] = -0.35 + sin(p.t * 2.3 + 1) * 0.18;
          T[5] = -0.95;
        }
      }
      break;
    }
    case 'getup': {
      p.v.set(0, 0, 0);
      const u = clamp(p.t / 1.5, 0, 1),
        c = (1 - u) ** 1.2;
      p.kr = 30;
      set(
        T,
        0.75 * c,
        0.2 * c,
        0,
        -0.9 * c,
        0.3 * c + 0.08,
        -0.5,
        0.2 * c,
        -0.35 * c - 0.08,
        -0.5,
        -1.7 * c,
        -0.75 * c,
        2.1 * c + 0.05,
        2.2 * c + 0.05,
        0,
        0,
        0.06,
      );
      if (p.t > 1.6 && p.r.foe) {
        p.from = null;
        p.st = 'chase';
        p.t = 0;
      } else if (p.t > 1.6) {
        p.from = null;
        p.st = p.r.nerve > 0.55 ? 'angry' : 'flee';
        p.at = p.p.clone().add(_v.set(sin(p.yaw), 0, cos(p.yaw)));
        p.t = 0;
        p.stay = 2.4;
      }
    }
  }
  if (p.st === 'walk' || p.st === 'wait' || p.st === 'idle' || CALM.has(p.st)) {
    // 전화: 빈손이면 귀에 대고 통화한다
    const can = !p.parcel && !p.umb && (p.own || !p.armR) && p.st !== 'chat' && !p.pal && p.r.gait !== 'kid';
    if (p.call > 0 && can) {
      p.call -= dt;
      p.phone = true;
      (T[6] = -0.95), (T[7] = -0.5), (T[8] = -2.45), (T[2] += 0.12), (T[1] += sin(p.t * 5.7) * 0.025);
      if (!p.armL && sin(p.t * 0.7 + p.i) > 0.3) (T[3] = -0.3 + sin(p.t * 2.9) * 0.15), (T[5] = -0.9 + sin(p.t * 3.7) * 0.2);
    } else if (can && p.st !== 'sit' && (p.ring -= dt) < 0) (p.ring = 60 + rand() * 160), (p.call = 8 + rand() * 16);
    if (hero && (p.wave > 0 || p.nod > 0 || p.wary > 0)) {
      // 영웅에게: 손을 흔들거나, 고개로 인사하거나, 경계하며 힐끗 본다
      const e = _eye.copy(hero.p).setY(hero.p.y + 0.7 + (p.sit || 0) * 0.42);
      if (p.wave > 0) {
        p.wave -= dt;
        lookAt(p, e, T);
        if (!p.parcel && !p.umb && !(p.call > 0)) {
          const w = sin(p.t * 11) * 0.4;
          if (!p.armR && !p.phone) (T[6] = -2.2), (T[7] = -0.45), (T[8] = -0.85 + w);
          else if (!p.armL) (T[3] = -2.2), (T[4] = 0.45), (T[5] = -0.85 + w); // 전화기를 든 손은 그대로 두고 다른 손을 흔든다
        }
      } else if (p.nod > 0) {
        p.nod -= dt;
        lookAt(p, e, T, 0.85);
        T[1] += Math.max(0, sin(p.nod * 5.2)) * 0.22;
      } else {
        p.wary -= dt;
        lookAt(p, e, T, 0.55);
        T[0] += 0.07;
      }
    }
  }
  if ((p.st === 'walk' || p.st === 'wait' || p.st === 'idle' || CALM.has(p.st)) && hero && !hero.ground && hero.p.y > 4 && p.r.nerve > 0.3) {
    const d = Math.hypot(hero.p.x - p.p.x, hero.p.z - p.p.z);
    if (d < 26) lookAt(p, hero.p, T, 1 - d / 40);
  } // 머리 위로 지나가면 올려다본다
}
function pose(p, dt) {
  const T = p.T,
    C = p.C,
    J = p.J,
    k = 1 - Math.exp(-p.kr * dt),
    late = p.kr > 17 ? 1 : 0.75, // 팔은 몸통보다, 팔뚝과 고개는 팔보다 늦게 따라온다. 때리거나 움찔할 때는 함께 나간다
    ka = 1 - Math.exp(-p.kr * late * dt),
    ke = 1 - Math.exp(-p.kr * late * late * dt);
  const kl = p.lk > 0.05 ? 1 - Math.exp(-(p.kr + 34 * p.lk) * dt) : k; // 걷는 다리는 바짝 따라가야 발이 미끄러지지 않는다
  p.lk = 0;
  for (let i = 0; i < 17; i++) C[i] += (T[i] - C[i]) * (i > 8 && i < 13 ? kl : i === 1 || i === 2 || i === 5 || i === 8 ? ke : i > 2 && i < 8 ? ka : k);
  if (p.hv || p.hop > 0) {
    p.hop += p.hv * dt;
    p.hv -= 14 * dt;
    if (p.hop <= 0) p.hop = p.hv = 0;
  }
  const r = (o, x, y, z) => o.quaternion.setFromEuler(_e.set(x, y, z));
  r(J.hips, 0, -C[13] * 0.6, C[14]);
  r(J.chest, C[0], C[13] * 1.6, -C[14] * 1.2);
  r(J.head, C[1] - C[0] * 0.5, C[2] - C[13], 0);
  r(J.shL, C[3] - C[0] * 0.5, 0, C[4]);
  r(J.elL, C[5], 0, 0);
  r(J.shR, C[6] - C[0] * 0.5, 0, C[7]);
  r(J.elR, C[8], 0, 0);
  const side = C[14] * 1.47; // 골반이 기울고 옆으로 옮겨 가도 발은 그 자리를 디딘다
  J.hips.position.x = C[14] * 0.4;
  r(J.hipL, C[9], 0, C[15] - side);
  r(J.knL, C[11], 0, 0);
  r(J.hipR, C[10], 0, -C[15] - side);
  r(J.knR, C[12], 0, 0);
  r(J.anL, -(C[9] + C[11]) * 0.75, 0, 0);
  r(J.anR, -(C[10] + C[12]) * 0.75, 0, 0);
  J.hips.position.y = 0.13 + Math.max(TH * cos(C[9]) + SH * cos(C[9] + C[11]), TH * cos(C[10]) + SH * cos(C[10] + C[12])); // 디딘 발이 땅에 닿는 높이
  if (p.sit && p.st !== 'sit') p.sit = Math.max(0, p.sit - dt * 3);
  p.root.position.set(p.p.x, p.y + p.hop + p.sit * p.dy, p.p.z);
  p.root.rotation.y = p.yaw;
  p.root.updateMatrixWorld(true);
  if (p.st === 'getup' && p.from) {
    const u = clamp(p.t / 0.8, 0, 1),
      e = u * u * (3 - 2 * u);
    if (u < 1)
      for (const n of JN) {
        const M = J[n].matrixWorld;
        M.decompose(_v, _q, _s);
        p.from[n].decompose(_w, _q2, _s2);
        M.compose(_w.lerp(_v, e), _q2.slerp(_q, e), _s);
      }
  }
}
const _s2 = V();
const frus = new THREE.Frustum(),
  ball = new THREE.Sphere(V(), 1.7);
function draw(p, dt, dist = 0) {
  if ((G.tale || G.cine?.clear) && (camera.position.distanceToSquared(p.p) < 90 || (G.tale && G.taleQ.distanceToSquared(p.p) < 40))) return; // 이야기 장면과 레이드 연출의 배우를 가로막지 않는다
  if (G.chat && p.st !== 'cast' && camera.position.distanceToSquared(p.p) < 14) return;
  p.mark = Math.max(0, p.mark - dt * 1.1);
  p.scared = Math.max(0, p.scared - dt * 0.3);
  const w = p.r.w,
    wide = p.st === 'flinch' || p.st === 'cower' || p.st === 'flee' || p.st === 'doll';
  ball.center.set(p.p.x, p.p.y + 1, p.p.z);
  const see = dist < 16 || frus.intersectsSphere(ball); // 가까운 사람은 화면 밖이어도 그림자가 보인다
  const skin = people() && p.look; // 몸, 머리, 옷은 스킨 메시로, 손에 든 물건과 느낌표만 아래 방식으로
  if (p.face && p.st !== 'cast') p.face = p.word = p.mien = skin.f = null; // 임무의 인물이 거리로 돌아가면 얼굴 연기도 끝난다(가까이 잡는 머리를 더 쓰지 않는다)
  if (skin && see) put(p, skin, wide, dt);
  for (const s of p.slots) {
    const [q, , o, k, c] = s;
    s[1] = -1;
    if ((skin && !s[5]) || !see || (dist > 38 && q.small) || (k === 'gasp' && !wide) || (k === 'mark' && p.mark <= 0) || (k === 'item_umbo' && !p.umb) || (k === 'item_phone' && !p.phone) || (k === 'item_shield' && p.bare)) continue;
    const n = (s[1] = q.live++),
      A = q.m.instanceMatrix.array,
      b = n * 16;
    A.set(o.matrixWorld.elements, b);
    q.m.instanceColor.array.set(c, n * 3);
    if (skin && /^(el|sh)/.test(q.joint)) {
      // 새 몸은 어깨가 조금 넓어서 손에 든 것도 그만큼 옮긴다
      const e = p.J.chest.matrixWorld.elements,
        d = armShift(skin, q.joint.endsWith('L') ? 1 : -1);
      for (let i = 0; i < 3; i++) A[b + 12 + i] += e[i] * d;
    }
    if (q.girth && !skin) for (const i of [0, 1, 2, 8, 9, 10]) A[b + i] *= w;
    else if (k === 'mark') {
      const m = Math.min(1, (1 - p.mark) * 9) * Math.min(1, p.mark * 4);
      for (let i = 0; i < 11; i++) A[b + i] *= m;
    }
  }
}
export function updatePeople(dt, heroes) {
  walkers.list.length = 0;
  const frame = (updatePeople.f = (updatePeople.f || 0) + 1),
    wet = W.rain > 0.25;
  grid();
  for (const k in parts) parts[k].live = 0;
  beginPeople();
  camera.updateMatrixWorld(); // 연출 카메라(G.cine, G.tale)는 이 프레임에 막 놓였다. 지난 방향으로 가려내면 화면 안의 사람이 빠진다
  frus.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const p of crowd) {
    const dist = Math.hypot(p.p.x - S.p.x, p.p.z - S.p.z);
    if (p.st === 'off') {
      if ((p.nap -= dt) < 0) spawn(p);
      continue;
    }
    if (dist > NEAR && p.st !== 'doll' && p.st !== 'cast') {
      spawn(p);
      if (p.st === 'off') continue;
    } else if (p.st === 'walk' && !p.pal && rand() < dt * 0.05 && outside(p) < 0.4 && (dist > 60 || (dist > 14 && hidden(p.p)))) {
      away(p);
      continue;
    } // 귀가
    if (p.umb !== wet) p.umb = wet && p.i % 3 > 0 && !p.parcel && !p.armR;
    if (p.st === 'doll') {
      dollStep(p, dt);
      if (p.st === 'doll') {
        if (dist > NEAR && S.hold?.p !== p) {
          // 내가 붙잡고 있으면 순간이동해도 사라지지 않는다(dist 는 옮기기 전 거리)
          dollOff(p);
          spawn(p);
        } else {
          draw(p, dt, dist);
          if (onRoad(p) && p.p.y < 3) walkers.list.push(p.p);
          continue;
        }
      }
    }
    p.cool -= dt;
    p.dt += dt;
    let hero = null,
      hd = 1e9;
    for (const h of heroes) {
      const dx = p.p.x - h.p.x,
        dz = p.p.z - h.p.z,
        d = Math.hypot(dx, dz),
        low = h.p.y - HH - p.y;
      if (d < hd) {
        hd = d;
        hero = h;
      }
      if (d > 9 || low > 5 || BUSY.has(p.st)) continue;
      const sp = h.v.length(),
        hs = Math.hypot(h.v.x, h.v.z),
        to = dx * h.v.x + dz * h.v.z;
      if (d < 0.62 && low < 1.6 && low > -0.6) {
        // 몸이 부딪힘
        if (hs > 6.5 && to > 0) {
          knock(p, _w.set(h.v.x * 0.72, 2.2 + hs * 0.09, h.v.z * 0.72));
          if (h === S) {
            S.v.x *= 0.86;
            S.v.z *= 0.86;
            G.shake = Math.max(G.shake, 0.22 + hs * 0.008);
            sfx('body');
          }
          dust(p.p, 6, 2, 0.3);
          break;
        }
        const o = (0.62 - d) / (d || 1);
        p.p.x += dx * o;
        p.p.z += dz * o;
        if (p.cool <= 0 && hs > 1.5 && p.st !== 'flinch') {
          p.cool = 3;
          p.todo = { next: p.r.nerve > 0.6 ? 'angry' : 'gawk', at: h.p.clone(), k: 0.15 };
          startle(p);
          p.stay = 1.6;
        }
      } else if (p.cool <= 0 && sp > 8 && to > 0 && low < 2 && d < 1.2 + sp * 0.22 && Math.abs(dx * h.v.z - dz * h.v.x) / (hs || 1) < 1.3) {
        p.cool = 2.5;
        if (p.r.gentle || rand() < 0.55) dodge(p, h);
      } // 달려오는 것을 보고 피한다
      else if (p.cool <= 0 && !h.ground && sp > 15 && d < 6.5) {
        p.cool = 5;
        react(p, h.p, 0.2 + sp * 0.008);
      } // 바로 위로 스쳐 지나감
    }
    if (p.st === 'doll') continue;
    for (const c of cars)
      if ((c.hurt > 0 || c.ev) && !c.off) {
        const v = c.b.linvel(),
          t = c.b.translation(),
          s = Math.hypot(v.x, v.z);
        if (s > 3 && Math.hypot(t.x - p.p.x, t.z - p.p.z) < 2.3) {
          knock(p, _w.set(v.x * 0.8, 3, v.z * 0.8));
          break;
        }
      }
    if (p.st === 'doll') continue;
    if ((p.hi -= dt) < 0 && hero && hd < 7.5 && hero.ground && hero.v.lengthSq() < 50 && Math.abs(hero.p.y - HH - p.y) < 1.5 && (p.st === 'walk' || CALM.has(p.st))) greet(p);
    if (CALM.has(p.st) && (frame + p.i) % 24 === 0)
      for (const f of foes)
        if (f.st !== 'off' && f.st !== 'out' && f.st !== 'guard' && f.hp > 0 && f.p.distanceToSquared(p.p) < 260) {
          react(p, f.p, 0.62);
          break;
        } // 앉거나 이야기하던 사람도 헬의 무리를 보면 놀란다(걷는 사람은 foes.js 가 알린다)
    if (p.todo && (p.delay -= dt) <= 0) startle(p);
    p.p.addScaledVector(p.v, dt);
    if (p.st !== 'walk' && p.st !== 'cast') keepOut(p);
    const road = onRoad(p);
    if (p.st !== 'cast') p.p.y = p.y = damp(p.y, road ? 0 : 0.12, 14, dt); // 임무의 인물은 옥상에도 선다
    if (road) walkers.list.push(p.p);
    if (dist < 55 || (frame + p.skip) % 3 === 0) {
      act(p, p.dt, hero);
      pose(p, p.dt);
      p.dt = 0;
    } // 멀리 있는 사람은 세 프레임에 한 번만 관절을 계산
    draw(p, dt, dist);
  }
  G.foeTick?.(dt, heroes);
  G.castTick?.(); // 이야기 장면의 사람 배우(cast.js)도 같은 목록에 넣는다
  endPeople();
  for (const k in parts) {
    const q = parts[k];
    q.m.count = q.live;
    q.m.visible = q.live > 0;
    if (!q.live) continue;
    for (const a of [q.m.instanceMatrix, q.m.instanceColor]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, q.live * a.itemSize);
      a.needsUpdate = true;
    }
  }
}
export { act, dollOff, dollStep, draw, gait, home, keepOut, lookAt, onRoad, pose, set };
export const dollCount = () => dolls.size;
// 점검용: 한 사람만 그릴 목록에 넣는다
export const testDraw = (p) => {
  for (const k in parts) parts[k].live = 0;
  beginPeople();
  draw(p, 0, 0);
  endPeople();
};
export { people as skinKit, armShift } from './peopleSkin.js'; // 점검용
export const isPart = (m) => Object.values(parts).some((q) => q.m === m);
export { person }; // 이야기 장면의 배우(cast.js)가 같은 뼈대를 쓴다
