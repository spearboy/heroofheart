// 작은 지도, 전체 지도, 목적지와 길 안내
import * as THREE from 'three';
import { BASES, DECKS, DISTRICT, DNAME, EDGE, GROVE, LAND, N, PITCH, SIDE, ZONES, cellOf, cells, land, parks, wet, zoneAt, zoneOf } from './city.js';
import { $, G, PI, S, V, cam, clamp, cos, sin } from './core.js';
import { camera, scene } from './view.js';
import { net } from './net.js';
import { beamMat, orbs } from './orbs.js';
import { EV, homeBase, law, nearestBase, pins } from './events.js';
import { RAID, raidPin } from './raid.js';
import { TAG, tagColor } from './tag.js';
import { msg } from './hud.js';
import { sfx } from './audio.js';

const SEAC = '#122430',
  SHORE = '#4f8299',
  ROAD = '#3e454e',
  INK = '#0b0e12',
  BONE = '#e6e1d6',
  WAYC = '#8dff9a',
  TONE = ['212 15%', '34 10%', '354 13%', '176 15%'], // 도심, 주거, 구시가, 항만의 색과 채도
  font = (px, w = 700) => `${w} ${px}px "Malgun Gothic",sans-serif`;

/* ───── 도시 바닥: 1m 가 1 인 좌표로 그린다. 두 지도가 함께 쓴다 ───── */
const roofs = []; // 칸마다 지도에 보일 만한 지붕과 그 색. 낮은 것부터
const roof = (c) =>
  (roofs[c] ??= cells[c]
    .filter((b) => b.hook && (b.x1 - b.x0) * (b.z1 - b.z0) > 12)
    .sort((a, b) => a.y1 - b.y1)
    .map((b) => [b, `hsl(${TONE[DISTRICT[zoneOf[c]]]} ${24 + Math.min(b.y1 / 110, 1) * 38}%)`]));
function lotColor(i, j, c) {
  return parks.has(c) ? '#21402c' : !i && j === -1 ? '#4d2630' : `hsl(${TONE[DISTRICT[zoneOf[c]]]} 15%)`;
}
// 공원: 가운데 기념 기둥으로 모이는 길과 나무
function garden(g, x, z) {
  g.fillStyle = '#4b5647';
  g.fillRect(x - 1.6, z - 17, 3.2, 34);
  g.fillRect(x - 17, z - 1.6, 34, 3.2);
  for (const [c, r, s] of [['#0006', 3.6, 1.6], ['#3c7a4a', 3.3, 0]]) {
    g.fillStyle = c;
    for (const [u, v] of GROVE) g.beginPath(), g.arc(x + u - s, z + v - s, r, 0, 7), g.fill();
  }
}
// 달무리 서커스 터: 빛바랜 줄무늬 천막
function tent(g, x, z) {
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i & 1 ? '#a89a84' : '#8a2f2b';
    g.beginPath();
    g.moveTo(x, z);
    g.arc(x, z, 13, (i * PI) / 8, ((i + 1) * PI) / 8);
    g.fill();
  }
}
function paint(g, x0, z0, x1, z1, tall) {
  g.fillStyle = SEAC;
  g.fillRect(x0, z0, x1 - x0, z1 - z0);
  g.strokeStyle = SHORE;
  g.lineWidth = 7;
  for (const [a, b, c, d] of LAND) g.strokeRect(a, c, b - a, d - c); // 안쪽 선은 곧 땅이 덮어 물가만 남는다
  g.fillStyle = ROAD;
  for (const [a, b, c, d] of LAND) g.fillRect(a, c, b - a, d - c);
  g.fillStyle = '#8f948f';
  for (const [a, b, c, d] of DECKS) g.fillRect(a, c, b - a, d - c);
  for (let i = cellOf(x0) - N; i <= cellOf(x1) - N; i++)
    for (let j = cellOf(z0) - N; j <= cellOf(z1) - N; j++) {
      if (wet(i, j)) continue;
      const c = (i + N) * SIDE + j + N,
        L = roof(c);
      g.fillStyle = lotColor(i, j, c);
      g.fillRect(i * PITCH - 17, j * PITCH - 17, 34, 34);
      if (tall && parks.has(c)) garden(g, i * PITCH, j * PITCH);
      if (tall && !i && j === -1) tent(g, 0, -PITCH);
      if (tall) {
        // 왼쪽 위에서 비추는 빛: 높은 건물일수록 그림자가 길다
        g.fillStyle = '#0007';
        for (const [b] of L) {
          const s = Math.min(b.y1 * 0.14, 10);
          g.fillRect(b.x0 - s, b.z0 - s, b.x1 - b.x0, b.z1 - b.z0);
        }
      }
      for (const [b, q] of L) {
        g.fillStyle = q;
        g.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
      }
    }
}
// 구역이 갈리는 선
function borders(g, w) {
  g.strokeStyle = '#e6e1d688';
  g.lineWidth = w;
  g.setLineDash([w * 5, w * 4]);
  g.beginPath();
  for (let i = 0; i < SIDE; i++)
    for (let j = 0; j < SIDE; j++) {
      const z = zoneOf[i * SIDE + j],
        x = (i - N + 0.5) * PITCH,
        y = (j - N + 0.5) * PITCH;
      if (i < SIDE - 1 && zoneOf[(i + 1) * SIDE + j] !== z) g.moveTo(x, y - PITCH), g.lineTo(x, y);
      if (j < SIDE - 1 && zoneOf[i * SIDE + j + 1] !== z) g.moveTo(x - PITCH, y), g.lineTo(x, y);
    }
  g.stroke();
  g.setLineDash([]);
}

/* ───── 길 안내: 교차로를 이어 목적지까지. 물은 다리로만 건너고, 꺾을 때마다 조금 손해로 쳐 계단처럼 꺾이지 않게 한다 ───── */
const W = 2 * N, // 한 줄의 교차로 수
  at = (u) => (u - N + 0.5) * PITCH,
  cross = (v) => clamp(Math.round(v / PITCH + N - 0.5), 0, W - 1),
  TURN = [[1, 0], [0, 1], [-1, 0], [0, -1]];
let tree = { goal: -1 };
// 목적지에서 도시 전체로 퍼뜨려 두면, 내가 움직여도 다시 찾지 않고 가장 가까운 교차로부터 따라가면 된다
function spread(goal) {
  const from = new Int32Array(W * W * 4).fill(-1), // (교차로, 들어온 쪽)마다 목적지 쪽의 다음 자리
    first = new Int32Array(W * W).fill(-1), // 교차로마다 가장 빠른 것
    Q = [TURN.map((_, d) => [goal * 4 + d, goal * 4 + d])];
  for (let c = 0; c < Q.length; c++)
    for (const [s, f] of Q[c] || []) {
      if (from[s] >= 0) continue;
      from[s] = f;
      const d = s & 3,
        n = s >> 2,
        u = (n / W) | 0,
        v = n % W;
      if (first[n] < 0) first[n] = s;
      TURN.forEach(([x, z], e) => {
        const a = u + x,
          b = v + z;
        if (a < 0 || b < 0 || a >= W || b >= W || (c && e === (d ^ 2)) || !land(at(u) + (x * PITCH) / 2, at(v) + (z * PITCH) / 2)) return;
        (Q[c + (!c || e === d ? 2 : 3)] ??= []).push([(a * W + b) * 4 + e, s]);
      });
    }
  return { goal, from, first };
}
export function route(p, q) {
  const goal = cross(q.x) * W + cross(q.z);
  if (tree.goal !== goal) tree = spread(goal);
  const L = [];
  for (let k = tree.first[cross(p.x) * W + cross(p.z)]; k >= 0; k = tree.from[k]) {
    L.push({ x: at(((k >> 2) / W) | 0), z: at((k >> 2) % W) });
    if (tree.from[k] === k) break;
  }
  // 첫 교차로와 마지막 교차로가 되돌아가는 쪽이면 뺀다. 길이 없으면(물 위) 빈 목록이라 곧장 잇는다
  const back = (o, e, i) => e && (e.x - o.x) * (i.x - o.x) + (e.z - o.z) * (i.z - o.z) > 0;
  if (back(L[0], L[1], p)) L.shift();
  if (L.length > 1 && back(L.at(-1), L.at(-2), q)) L.pop();
  return L;
}
export const MAP = { x: 0, z: 0, k: 1.5, cx: 0, cy: 0, way: null }; // 보는 자리, 배율(1m 의 점 수), 가리키는 점, 찍은 목적지
const WAY = { n: '목적지', c: WAYC, way: true };
const HOME = { n: '기지', c: '#ffd76a', p: V() };
let path = [],
  pkey = '';
// 찍은 목적지가 먼저고, 없으면 맡은 임무나 모이는 레이드
const target = () => {
  if (TAG.on) return null;
  if (MAP.way) return Object.assign(WAY, { p: MAP.way });
  const e = EV.find((e) => e.quest);
  if (e) return pins().find((q) => q.p === e.p);
  if (RAID.st === 'lobby') return raidPin()[0];
  const b = homeBase(); // 맡은 임무가 없으면 이야기가 이어지는 기지
  return b ? Object.assign(HOME, { p: HOME.p.set(b.x, 0, b.z + 9.2) }) : null;
};
function way(g, t, w) {
  const p = t.p,
    key = [cross(S.p.x), cross(S.p.z), cross(p.x), cross(p.z)].join();
  if (key !== pkey) path = route(S.p, p), (pkey = key);
  g.lineJoin = g.lineCap = 'round';
  g.beginPath();
  for (const q of [S.p, ...path, p]) g.lineTo(q.x, q.z);
  g.strokeStyle = '#0b0e12c0';
  g.lineWidth = w * 1.9;
  g.stroke();
  g.strokeStyle = t.c;
  g.lineWidth = w;
  g.stroke();
}
const gap = (p) => Math.hypot(p.x - S.p.x, p.z - S.p.z),
  meters = (d) => (d < 1000 ? `${Math.round(d)}m` : `${(d / 1000).toFixed(1)}km`);
/* 찍은 목적지에 서는 빛기둥. 닿으면 사라진다 */
let beam;
export function initWay() {
  beam = new THREE.Group();
  beam.add(
    new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 130, 18, 1, true).translate(0, 65, 0), beamMat(WAYC, 130)),
    new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.05, 6, 48).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: WAYC, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })),
  );
  beam.visible = false;
  scene.add(beam);
}
export function updateWay() {
  const w = MAP.way;
  if (w && gap(w) < 12) {
    MAP.way = null;
    msg('목적지에 도착했습니다');
    sfx('click', null, 0.8, 1.3);
  }
  beam.visible = !!MAP.way && !TAG.on && !G.tale && !G.chat;
  if (MAP.way) beam.position.copy(MAP.way);
  sign();
}
/* 화면에 뜨는 목표: 마름모와 거리. 화면 밖이면 그쪽 가장자리에 붙는다 */
const _v = V();
function sign() {
  const t = target(),
    e = $('goal'),
    on = !!t && gap(t.p) > 25 && !G.tale && !G.chat && !G.panel && !G.cine && $('map').hidden;
  if (e.hidden === on) e.hidden = !on;
  if (!on) return;
  _v.set(t.p.x, t.p.y + 3, t.p.z).project(camera);
  const back = _v.z > 1 ? -1 : 1, // 등 뒤에 있으면 뒤집혀 나온다
    far = Math.max(Math.abs(_v.x) / 0.88, Math.abs(_v.y) / 0.62),
    k = back / (back < 0 || far > 1 ? far : 1);
  e.style.transform = `translate(${((_v.x * k * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((0.5 - _v.y * k * 0.5) * innerHeight).toFixed(1)}px) translate(-50%,-50%)`;
  const s = meters(gap(t.p));
  if ($('goalt').textContent !== s) $('goalt').textContent = s;
  if (e.dataset.c !== t.c) e.style.setProperty('--g', (e.dataset.c = t.c));
}

/* ───── 표식 ───── */
// 기지는 지붕 모양, 사건과 임무는 마름모, 목적지는 물방울
function pin(g, x, y, q, r) {
  g.save();
  g.translate(x, y);
  g.beginPath();
  if (q.way) {
    g.arc(0, -r * 1.5, r, PI * 0.83, PI * 2.17);
    g.lineTo(0, 0);
  } else for (const [a, b] of q.base ? [[-1, 1], [-1, -0.3], [0, -1.15], [1, -0.3], [1, 1]] : [[0, -1.4], [1.4, 0], [0, 1.4], [-1.4, 0]]) g.lineTo(a * r, b * r);
  g.closePath();
  g.fillStyle = q.c;
  g.strokeStyle = INK;
  g.lineWidth = r * 0.5;
  g.lineJoin = 'round';
  g.stroke();
  g.fill();
  if (q.way) {
    g.fillStyle = INK;
    g.beginPath();
    g.arc(0, -r * 1.5, r * 0.38, 0, 7);
    g.fill();
  }
  g.restore();
}
// 술래잡기: 구역 밖 블록을 어둡게 덮는다
function veil(g, i, j, x, y, w) {
  if (Math.abs(i) <= N && Math.abs(j) <= N && zoneOf[(i + N) * SIDE + j + N] !== TAG.zone) g.fillRect(x, y, w, w);
}
export const hex = (c) => '#' + c.toString(16).padStart(6, '0');
function arrow(g, x, y, a, c, r) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  for (const [u, v] of [[0, -1], [0.72, 0.8], [0, 0.4], [-0.72, 0.8]]) g.lineTo(u * r, v * r);
  g.closePath();
  g.fillStyle = c;
  g.strokeStyle = INK;
  g.lineWidth = r * 0.22;
  g.stroke();
  g.fill();
  g.restore();
}
function label(g, t, x, y, c, px, w) {
  g.font = font(px, w);
  g.lineWidth = px * 0.24;
  g.strokeStyle = INK;
  g.strokeText(t, x, y);
  g.fillStyle = c;
  g.fillText(t, x, y);
}
export const folk = () => [
  ...[...net.players].map(([id, q]) => ({ p: q.R.S.p, yaw: q.R.S.yaw, c: tagColor(id) || hex(q.R.ch.col[4]), n: q.name })),
  { p: S.p, yaw: S.yaw, c: TAG.on && TAG.it === net.id ? tagColor(net.id) : '#fff', n: '나' },
];

/* ───── 작은 지도: 보는 방향이 항상 위, 반경 약 120m ───── */
export function drawMini() {
  const g = $('mini').getContext('2d'),
    C = 180,
    k = 1.5,
    a = cam.yaw,
    R = C / k + 6,
    t = target();
  g.clearRect(0, 0, 360, 360);
  g.save();
  g.beginPath();
  for (const [x, y] of [[0.3, 0], [0.7, 0], [1, 0.3], [1, 0.7], [0.7, 1], [0.3, 1], [0, 0.7], [0, 0.3]]) g.lineTo(x * 360, y * 360); // 테두리와 같은 팔각
  g.clip();
  g.translate(C, C);
  g.rotate(a);
  g.scale(-k, -k);
  g.translate(-S.p.x, -S.p.z);
  paint(g, S.p.x - R * 1.42, S.p.z - R * 1.42, S.p.x + R * 1.42, S.p.z + R * 1.42);
  if (t && gap(t.p) > 25) way(g, t, 4);
  if (TAG.on) {
    g.fillStyle = '#0d1a2ccc';
    const ci = Math.round(S.p.x / PITCH),
      cj = Math.round(S.p.z / PITCH);
    for (let i = ci - 3; i <= ci + 3; i++) for (let j = cj - 3; j <= cj + 3; j++) veil(g, i, j, (i - 0.5) * PITCH, (j - 0.5) * PITCH, PITCH);
  }
  g.restore();
  const at = (p) => {
    const x = -(p.x - S.p.x) * k,
      y = -(p.z - S.p.z) * k;
    let u = x * cos(a) - y * sin(a),
      v = x * sin(a) + y * cos(a);
    const d = Math.hypot(u, v),
      e = d > 164;
    if (e) {
      u *= 164 / d;
      v *= 164 / d;
    }
    return [C + u, C + v, e];
  };
  for (const o of orbs)
    if (o.visible) {
      const [x, y, e] = at(o.position);
      g.globalAlpha = e ? 0.45 : 1;
      g.fillStyle = '#ffc65c';
      g.beginPath();
      g.arc(x, y, e ? 4 : 7, 0, 7);
      g.fill();
    }
  g.globalAlpha = 1;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (!TAG.on)
    for (const q of MAP.way ? [...pins(), t] : pins()) {
      const [x, y, far] = at(q.p);
      if (!far || !q.base || q.p === nearestBase(S.p)) pin(g, x, y, q, far ? 7 : 10);
      if (t && q.p === t.p && far) label(g, meters(gap(q.p)), clamp(x, 52, 308), y + (y > C ? -26 : 26), q.c, 24, 800);
    }
  for (const f of folk()) {
    const [x, y, far] = at(f.p);
    if (!far) {
      arrow(g, x, y, a - f.yaw, f.c, 15);
      continue;
    }
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(x - C, C - y));
    g.beginPath();
    g.moveTo(0, -13);
    g.lineTo(15, 9);
    g.lineTo(-15, 9);
    g.closePath();
    g.fillStyle = f.c;
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.stroke();
    g.fill();
    g.restore();
  }
  g.font = font(24);
  g.fillStyle = BONE;
  g.fillText('북', C + sin(a) * 160, C - cos(a) * 160);
}

/* ───── 전체 지도: 북쪽이 위. 마우스로 가리키고 휠로 확대한다 ───── */
const big = () => $('big'),
  fitK = () => big().height / (PITCH * (SIDE + 0.5)),
  base = document.createElement('canvas'); // 도시 바닥은 보는 자리나 배율이 바뀔 때만 다시 그린다
let seen = '',
  follow = true, // 옮기기 전까지는 나를 따라간다
  moved = false; // 마우스를 움직이기 전에는 가리키는 표시를 감춘다(나와 겹친다)
const point = () => V(MAP.x - (MAP.cx - big().width / 2) / MAP.k, 0, MAP.z - (MAP.cy - big().height / 2) / MAP.k); // 가리키는 자리
function hold() {
  // 도시 밖만 보이지 않게
  const fit = (v, px) => clamp(v, -Math.max(0, EDGE + 60 - px / 2 / MAP.k), Math.max(0, EDGE + 60 - px / 2 / MAP.k));
  MAP.x = fit(MAP.x, big().width);
  MAP.z = fit(MAP.z, big().height);
}
export function panMap(dx, dy) {
  const { width: w, height: h } = big(),
    m = 70,
    u = w / (big().clientWidth || w),
    x = MAP.cx + dx * u,
    y = MAP.cy + dy * u;
  moved = true;
  MAP.cx = clamp(x, m, w - m);
  MAP.cy = clamp(y, m, h - m);
  if (x === MAP.cx && y === MAP.cy) return;
  follow = false;
  MAP.x -= (x - MAP.cx) / MAP.k; // 가장자리로 밀면 지도가 따라 움직인다
  MAP.z -= (y - MAP.cy) / MAP.k;
  hold();
}
export function zoomMap(d) {
  const p = point();
  MAP.k = clamp(MAP.k * (d < 0 ? 1.25 : 0.8), fitK(), 3.4);
  const q = point();
  MAP.x += p.x - q.x; // 가리키는 자리는 그대로 둔다
  MAP.z += p.z - q.z;
  follow = false;
  hold();
}
// 왼쪽 단추는 목적지를 찍고(다시 찍으면 지우고), 오른쪽 단추는 지운다
export function pickMap(b) {
  if (TAG.on) return;
  const p = point(),
    near = (q) => Math.hypot(q.x - p.x, q.z - p.z) * MAP.k < 26,
    off = b === 2 || (MAP.way && near(MAP.way));
  const t = !off && pins().find((q) => near(q.p)); // 표식 가까이를 누르면 그 표식에 붙는다
  MAP.way = off ? null : t ? V(t.p.x, 0.1, t.p.z) : V(clamp(p.x, -EDGE, EDGE), 0.1, clamp(p.z, -EDGE, EDGE));
  sfx(off ? 'hover' : 'click', null, 0.8);
}
export function drawBig() {
  const c = big(),
    g = c.getContext('2d'),
    { width: w, height: h } = c;
  if (follow) (MAP.x = S.p.x), (MAP.z = S.p.z), hold();
  const k = MAP.k,
    X = (x) => w / 2 - (x - MAP.x) * k,
    Y = (z) => h / 2 - (z - MAP.z) * k,
    rw = w / 2 / k,
    rh = h / 2 / k,
    key = [MAP.x.toFixed(1), MAP.z.toFixed(1), k].join(),
    world = (g) => g.setTransform(-k, 0, 0, -k, w / 2 + MAP.x * k, h / 2 + MAP.z * k);
  if (key !== seen) {
    seen = key;
    if (base.width !== w || base.height !== h) (base.width = w), (base.height = h);
    const b = base.getContext('2d');
    world(b);
    paint(b, MAP.x - rw, MAP.z - rh, MAP.x + rw, MAP.z + rh, true);
    borders(b, 1.6 / k);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(base, 0, 0);
  if (TAG.on) {
    g.fillStyle = '#0d1a2ccc';
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) veil(g, i, j, X((i + 0.5) * PITCH), Y((j + 0.5) * PITCH), PITCH * k + 0.5);
  }
  const t = target();
  if (t) {
    world(g);
    way(g, t, 6 / k);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  for (const b of BASES) {
    const v = Math.round(law[b.zone]);
    label(g, ZONES[b.zone].ko, X(b.x), Y(b.z) - 68, BONE, 36, 800); // 구역 이름은 그 구역의 기지 위에
    label(g, `${DNAME[DISTRICT[b.zone]]}   치안 ${v}`, X(b.x), Y(b.z) - 35, v < 45 ? '#ff8a6a' : '#ffcf9a', 23);
  }
  for (const o of orbs)
    if (o.visible) {
      g.fillStyle = '#ffc65c33';
      g.beginPath();
      g.arc(X(o.position.x), Y(o.position.z), 16, 0, 7);
      g.fill();
      g.fillStyle = '#ffc65c';
      g.beginPath();
      g.arc(X(o.position.x), Y(o.position.z), 7, 0, 7);
      g.fill();
    }
  const p = point();
  if (!TAG.on)
    for (const q of MAP.way ? [...pins(), t] : pins()) {
      const x = X(q.p.x),
        y = Y(q.p.z),
        mine = t && q.p === t.p;
      pin(g, x, y, q, q.base ? 13 : 15);
      if (!q.base || Math.hypot(q.p.x - p.x, q.p.z - p.z) * k < 26) label(g, q.base ? `${ZONES[zoneAt(q.p.x, q.p.z)].ko} 기지` : mine ? `${q.n}  ${meters(gap(q.p))}` : q.n, x, y + 36, q.c, 27, 800);
    }
  for (const f of folk()) {
    arrow(g, X(f.p.x), Y(f.p.z), -f.yaw, f.c, 24);
    label(g, f.n, X(f.p.x), Y(f.p.z) - 36, f.c, 27, 800);
  }
  // 가리키는 자리
  const { cx, cy } = MAP;
  g.strokeStyle = INK;
  for (const lw of moved ? [7, 3] : []) {
    g.lineWidth = lw;
    g.beginPath();
    for (const [u, v] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) g.moveTo(cx + u * 9, cy + v * 9), g.lineTo(cx + u * 24, cy + v * 24);
    g.stroke();
    g.strokeStyle = '#fff';
  }
  // 아래 띠: 가리키는 구역과 표식 풀이
  g.fillStyle = '#0b0e12d8';
  g.fillRect(0, h - 58, w, 58);
  const z = zoneAt(p.x, p.z),
    dry = land(p.x, p.z);
  g.textAlign = 'left';
  label(g, `${dry ? ZONES[z].ko : '물 위'}${moved ? `   ${meters(Math.hypot(p.x - S.p.x, p.z - S.p.z))}` : ''}`, 60, h - 28, BONE, 27, 800);
  let x = w - 60;
  g.textAlign = 'right';
  for (const [n, q] of [['목적지', WAY], ['사건과 임무', { c: '#ffd76a' }], ['기지', { c: '#7fe9ff', base: true }]]) {
    label(g, n, x, h - 28, BONE, 23);
    x -= g.measureText(n).width + 22;
    pin(g, x, h - 28 + (q.way ? 13 : 0), q, 10);
    x -= 46;
  }
  label(g, '등불', x, h - 28, BONE, 23);
  g.fillStyle = '#ffc65c';
  g.beginPath();
  g.arc(x - g.measureText('등불').width - 20, h - 28, 7, 0, 7);
  g.fill();
}
export function showMap(on) {
  $('map').hidden = !on;
  if (!on) return;
  follow = true;
  moved = false;
  seen = '';
  MAP.cx = big().width / 2;
  MAP.cy = big().height / 2;
  drawBig();
}
