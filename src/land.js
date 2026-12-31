// 땅과 물. 44m 칸 격자에서 강이 지나는 칸을 파낸다. 판 칸 둘레의 도로는 강변로로 남고 대교가 놓인 길만 강을 건넌다.
// 주인공, 차, 시민, 적, 물리, 지도가 모두 이 표 하나로 땅과 물을 가른다
export const PITCH = 44,
  N = 29,
  SIDE = 2 * N + 1,
  EDGE = PITCH * (N + 0.5), // 육지 끝. 그 밖은 바다
  SEA = -6;
const clampN = (v) => Math.max(-N, Math.min(N, v));
export const cellOf = (v) => clampN(Math.round(v / PITCH)) + N;
const inside = (i, j) => Math.abs(i) <= N && Math.abs(j) <= N;

// 본류는 세 칸(122m), 서쪽 지류는 두 칸(78m) 폭. 두 번씩 꺾인다
export const wet = (i, j) =>
  inside(i, j) &&
  ((j < -9 && i >= 10 && i <= 12) ||
    (j >= -12 && j <= -10 && i >= 6 && i <= 12) ||
    (j >= -12 && j <= 16 && i >= 6 && i <= 8) ||
    (j >= 14 && j <= 16 && i >= 3 && i <= 8) ||
    (j >= 14 && i >= 3 && i <= 5) ||
    (i <= -11 && (j === -16 || j === -15)) ||
    ((i === -12 || i === -11) && j >= -16 && j <= -10) ||
    (i >= -12 && i <= 5 && (j === -11 || j === -10)));
// [x 로 달리는 길이면 1, 길 번호(그 칸과 다음 칸 사이), 물이 시작되는 칸, 끝나는 칸, 현수교면 1]
export const BRIDGES = [
  [1, 0, 6, 8, 1],
  [1, 9, 6, 8, 1],
  [1, -6, 6, 8, 1],
  [1, 22, 3, 5, 1],
  [1, -18, 10, 12, 1],
  [1, -25, 10, 12, 1],
  [0, 0, -11, -10, 0],
  [0, -7, -11, -10, 0],
  [0, -18, -16, -15, 0],
  [0, -25, -16, -15, 0],
];

/* 표: 한 칸을 길(폭 10m)과 터(폭 34m)로 나눈 119 x 119. 0 물, 1 땅, 2 다리 */
const D = 2 * SIDE + 1,
  M = new Uint8Array(D * D);
const cut = (v) => {
  const u = v / PITCH + N + 0.5,
    c = Math.floor(u),
    f = (u - c) * PITCH;
  return 2 * c + (f < 5 ? 0 : f < 39 ? 1 : 2);
};
const lo = (a) => Math.max(-EDGE, a & 1 ? ((a - 1) / 2 - N) * PITCH - 17 : (a / 2 - N) * PITCH - 27),
  hi = (a) => Math.min(EDGE, a & 1 ? ((a - 1) / 2 - N) * PITCH + 17 : (a / 2 - N) * PITCH - 17);
const cellsOf = (a) => (a & 1 ? [(a - 1) / 2] : [a / 2 - 1, a / 2]).filter((c) => c >= 0 && c < SIDE);
for (let a = 0; a < D; a++) for (let b = 0; b < D; b++) M[a * D + b] = +cellsOf(a).some((i) => cellsOf(b).some((j) => !wet(i - N, j - N)));
for (const [ax, k, p, q] of BRIDGES)
  for (let s = 2 * (p + N) + 1; s <= 2 * (q + N) + 1; s++) {
    const t = 2 * (k + N) + 2;
    M[ax ? s * D + t : t * D + s] = 2;
  }
export const land = (x, z) => {
  if (!(Math.abs(x) < EDGE && Math.abs(z) < EDGE)) return 0;
  return M[cut(x) * D + cut(z)];
};
// 그 길의 그 자리로 차가 다닐 수 있나 (axis 1: x 로 달린다)
export const drivable = (axis, lane, s) => (axis ? land(s, lane) : land(lane, s));

/* 같은 값의 네모를 크게 묶는다: 바닥 그림과 물리 바닥이 함께 쓴다 [x0, x1, z0, z1] */
const rects = (v) => {
  const L = [],
    used = new Uint8Array(D * D),
    ok = (a, b) => b < D && a < D && M[a * D + b] === v && !used[a * D + b];
  for (let a = 0; a < D; a++)
    for (let b = 0; b < D; b++) {
      if (!ok(a, b)) continue;
      let e = b,
        f = a;
      while (ok(a, e + 1)) e++;
      grow: for (; ; f++) for (let k = b; k <= e; k++) if (!ok(f + 1, k)) break grow;
      for (let i = a; i <= f; i++) used.fill(1, i * D + b, i * D + e + 1);
      L.push([lo(a), hi(f), lo(b), hi(e)]);
    }
  return L;
};
export const LAND = rects(1),
  DECKS = rects(2);
// 물리 바닥: 꼭짓점을 나눠 쓰는 그물 [꼭짓점, 번호]
export const landMesh = () => {
  const P = [],
    I = [],
    W = D + 1,
    at = (a) => (a < D ? lo(a) : EDGE);
  for (let a = 0; a < W; a++) for (let b = 0; b < W; b++) P.push(at(a), 0, at(b));
  for (let a = 0; a < D; a++)
    for (let b = 0; b < D; b++) {
      const v = a * W + b;
      if (M[a * D + b]) I.push(v, v + 1, v + W + 1, v, v + W + 1, v + W);
    }
  return [new Float32Array(P), new Uint32Array(I)];
};
// 땅과 물이 만나는 선 [가로로 놓이면 1, 고정 좌표, 시작, 끝, 물이 있는 쪽 부호]. 안벽과 난간이 선다
export const BANKS = [];
{
  const at = (ax, a, b) => (a < 0 || b < 0 || a >= D || b >= D ? 0 : M[ax ? b * D + a : a * D + b]);
  for (const ax of [0, 1])
    for (let a = 0; a < D; a++)
      for (const e of [-1, 1]) {
        let from = -1;
        for (let b = 0; b <= D; b++) {
          const on = at(ax, a, b) === 1 && at(ax, a + e, b) === 0;
          if (on && from < 0) from = b;
          if (!on && from >= 0) {
            BANKS.push([ax, e > 0 ? hi(a) : lo(a), lo(from), hi(b - 1), e]);
            from = -1;
          }
        }
      }
}
// 물 위면 가장 가까운 길 위로 옮긴다(가장자리에서 m 안쪽). 옮겼으면 참
export function shore(p, m = 1.6) {
  if (land(p.x, p.z)) return false;
  const c = (v) => Math.max(0, Math.min(D - 1, cut(v))),
    a = c(p.x),
    b = c(p.z),
    into = (v, k) => Math.max(Math.min(lo(k) + m, (lo(k) + hi(k)) / 2), Math.min(Math.max(hi(k) - m, (lo(k) + hi(k)) / 2), v));
  let bd = Infinity,
    X = p.x,
    Z = p.z;
  for (let r = 0, end = 12; r <= end && r < D; r++)
    for (let i = a - r; i <= a + r; i++)
      for (let j = b - r; j <= b + r; j++) {
        if (Math.max(Math.abs(i - a), Math.abs(j - b)) !== r || i < 0 || j < 0 || i >= D || j >= D || (i & j & 1) || M[i * D + j] !== 1) continue;
        const x = into(p.x, i),
          z = into(p.z, j),
          d = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d < bd) [bd, X, Z, end] = [d, x, z, Math.min(end, r + 2)];
      }
  p.x = X;
  p.z = Z;
  return true;
}
