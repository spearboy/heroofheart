import { DECKS, DISTRICT, DNAME, LAND, N, PITCH, SIDE, ZONES, boxes, near, wet, zoneMid, zoneOf } from './city.js';
import { $, S, cam, clamp, cos, sin } from './core.js';
import { net } from './net.js';
import { orbs } from './orbs.js';
import { nearestBase, pins } from './events.js';
import { TAG, tagColor } from './tag.js';

const SEAC = '#1b3644';
// 기지는 네모, 사건은 마름모
function pin(g, x, y, q, r) {
  g.save();
  g.translate(x, y);
  if (!q.base) g.rotate(Math.PI / 4);
  g.fillStyle = q.c;
  g.strokeStyle = '#0b0e12';
  g.lineWidth = r * 0.45;
  g.strokeRect(-r, -r, r * 2, r * 2);
  g.fillRect(-r, -r, r * 2, r * 2);
  g.restore();
}
// 술래잡기: 구역 밖 블록을 어둡게 덮는다
function veil(g, i, j, x, y, w) {
  if (Math.abs(i) <= N && Math.abs(j) <= N && zoneOf[(i + N) * SIDE + j + N] !== TAG.zone) g.fillRect(x, y, w, w);
}

export const BIG = 1600,
  MW = PITCH * (2 * N + 1.4),
  mapBase = document.createElement('canvas');
mapBase.width = mapBase.height = BIG;
export const shade = (b) => {
    const h = clamp(b.y1 / 110, 0, 1);
    return `hsl(210 5% ${15 + h * 30}%)`;
  },
  lot = () => '#2c2f33',
  street = () => '#7d8288';
export function drawBase() {
  const g = mapBase.getContext('2d'),
    k = BIG / MW,
    X = (x) => (MW / 2 - x) * k;
  g.fillStyle = SEAC;
  g.fillRect(0, 0, BIG, BIG);
  g.fillStyle = street();
  for (const [x0, x1, z0, z1] of [...LAND, ...DECKS]) g.fillRect(X(x1), X(z1), (x1 - x0) * k, (z1 - z0) * k);
  g.fillStyle = lot();
  for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) if (!wet(i, j)) g.fillRect(X(i * PITCH + 17), X(j * PITCH + 17), 34 * k, 34 * k);
  for (const b of [...boxes].sort((a, b) => a.y1 - b.y1)) {
    g.fillStyle = shade(b);
    g.fillRect(X(b.x1), X(b.z1), (b.x1 - b.x0) * k, (b.z1 - b.z0) * k);
  }
  g.fillStyle = '#a4a39b';
  for (const [x0, x1, z0, z1] of DECKS) g.fillRect(X(x1), X(z1), (x1 - x0) * k, (z1 - z0) * k);
  g.strokeStyle = '#e6e1d6';
  g.lineWidth = 3;
  g.beginPath();
  for (let i = 0; i < SIDE; i++)
    for (let j = 0; j < SIDE; j++) {
      const z = zoneOf[i * SIDE + j],
        x = X((i - N + 0.5) * PITCH),
        y = X((j - N + 0.5) * PITCH),
        w = PITCH * k; // 구 경계
      if (i < SIDE - 1 && zoneOf[(i + 1) * SIDE + j] !== z) {
        g.moveTo(x, y);
        g.lineTo(x, y + w);
      }
      if (j < SIDE - 1 && zoneOf[i * SIDE + j + 1] !== z) {
        g.moveTo(x, y);
        g.lineTo(x + w, y);
      }
    }
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.strokeStyle = '#0b0e12';
  zoneMid.forEach(([x, z], i) => {
    const q = ZONES[i];
    for (const [t, f, c, dy] of [
      [q.ko, 40, '#e6e1d6', -52],
      [DNAME[DISTRICT[i]], 22, '#ffb07c', -20],
    ]) {
      g.font = `800 ${f}px "Malgun Gothic",sans-serif`;
      g.lineWidth = f * 0.24;
      g.strokeText(t, X(x), X(z) + dy);
      g.fillStyle = c;
      g.fillText(t, X(x), X(z) + dy);
    }
  });
}
export const hex = (c) => '#' + c.toString(16).padStart(6, '0');
export function arrow(g, x, y, a, c, r) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.moveTo(0, -r);
  g.lineTo(r * 0.72, r * 0.8);
  g.lineTo(0, r * 0.4);
  g.lineTo(-r * 0.72, r * 0.8);
  g.closePath();
  g.fillStyle = c;
  g.strokeStyle = '#0b0e12';
  g.lineWidth = r * 0.22;
  g.stroke();
  g.fill();
  g.restore();
}
export const folk = () => [
  ...[...net.players].map(([id, q]) => ({ p: q.R.S.p, yaw: q.R.S.yaw, c: tagColor(id) || hex(q.R.ch.col[4]), n: q.name })),
  { p: S.p, yaw: S.yaw, c: TAG.on && TAG.it === net.id ? tagColor(net.id) : '#fff', n: '나' },
];
export function drawMini() {
  const g = $('mini').getContext('2d'),
    C = 180,
    k = 1.5,
    a = cam.yaw,
    W = C / k + 6; // 보는 방향이 항상 위, 반경 약 120m
  g.clearRect(0, 0, 360, 360);
  g.save();
  g.beginPath();
  for (const [x, y] of [[0.3, 0], [0.7, 0], [1, 0.3], [1, 0.7], [0.7, 1], [0.3, 1], [0, 0.7], [0, 0.3]]) g.lineTo(x * 360, y * 360); // 테두리와 같은 팔각
  g.clip();
  g.fillStyle = SEAC;
  g.fillRect(0, 0, 360, 360);
  g.translate(C, C);
  g.rotate(a);
  g.scale(-k, -k);
  g.translate(-S.p.x, -S.p.z);
  g.fillStyle = street();
  for (const [x0, x1, z0, z1] of [...LAND, ...DECKS]) g.fillRect(x0, z0, x1 - x0, z1 - z0);
  g.fillStyle = lot();
  const ci = Math.round(S.p.x / PITCH),
    cj = Math.round(S.p.z / PITCH);
  for (let i = ci - 3; i <= ci + 3; i++)
    for (let j = cj - 3; j <= cj + 3; j++) if (Math.abs(i) <= N && Math.abs(j) <= N && !wet(i, j)) g.fillRect(i * PITCH - 17, j * PITCH - 17, 34, 34);
  g.strokeStyle = '#0008';
  g.lineWidth = 0.6;
  for (const b of near(S.p.x - W, S.p.z - W, S.p.x + W, S.p.z + W).sort((p, q) => p.y1 - q.y1)) {
    g.fillStyle = shade(b);
    g.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
    g.strokeRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
  }
  if (TAG.on) {
    g.fillStyle = '#0d1a2ccc';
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
  if (!TAG.on)
    for (const q of pins()) {
      const [x, y, far] = at(q.p);
      if (!far || !q.base || q.p === nearestBase(S.p)) pin(g, x, y, q, far ? 7 : 10);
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
    g.strokeStyle = '#0b0e12';
    g.lineWidth = 4;
    g.stroke();
    g.fill();
    g.restore();
  }
  g.font = '700 24px "Malgun Gothic",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#e6e1d6';
  g.fillText('북', C + sin(a) * 160, C - cos(a) * 160);
}
export function drawBig() {
  const g = $('big').getContext('2d'),
    k = BIG / MW,
    X = (x) => (MW / 2 - x) * k;
  g.drawImage(mapBase, 0, 0);
  if (TAG.on) {
    g.fillStyle = '#0d1a2ccc';
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) veil(g, i, j, X((i + 0.5) * PITCH), X((j + 0.5) * PITCH), PITCH * k + 0.5);
  }
  g.font = '700 30px "Malgun Gothic",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  for (const o of orbs)
    if (o.visible) {
      g.fillStyle = '#ffc65c33';
      g.beginPath();
      g.arc(X(o.position.x), X(o.position.z), 20, 0, 7);
      g.fill();
      g.fillStyle = '#ffc65c';
      g.beginPath();
      g.arc(X(o.position.x), X(o.position.z), 9, 0, 7);
      g.fill();
    }
  if (!TAG.on)
    for (const q of pins()) {
      const x = X(q.p.x),
        y = X(q.p.z);
      pin(g, x, y, q, q.base ? 9 : 13);
      if (q.base) continue;
      g.lineWidth = 7;
      g.strokeStyle = '#0b0e12';
      g.strokeText(q.n, x, y - 28);
      g.fillStyle = q.c;
      g.fillText(q.n, x, y - 28);
    }
  for (const f of folk()) {
    const x = X(f.p.x),
      y = X(f.p.z);
    arrow(g, x, y, -f.yaw, f.c, 24);
    g.lineWidth = 7;
    g.strokeStyle = '#0b0e12';
    g.strokeText(f.n, x, y - 34);
    g.fillStyle = f.c;
    g.fillText(f.n, x, y - 34);
  }
}
export function showMap(on) {
  $('map').hidden = !on;
  if (on) drawBig();
}
