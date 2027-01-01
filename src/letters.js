// 하트오브히어로 전용 글자: 한글 자모를 두꺼운 사선 절단 획으로 직접 그린다(글꼴 파일 없음).
// glyphs('글자') → [{w, h, paths:[[ [x,y],… ],…]}] 형태의 다각형. SVG 와 로고 렌더링(forge.py)이 함께 쓴다
const CUT = 0.42; // 획 끝을 비스듬히 자르는 정도(획 두께 대비)
// 가로획: 오른쪽 끝을 칼날처럼 자른다. 세로획: 아래 끝을 자른다
const H = (x0, x1, y, t, c = CUT) => [[x0, y], [x1, y], [x1 - t * c, y + t], [x0 + t * c * 0.5, y + t]];
const V = (x, y0, y1, t, c = CUT) => [[x, y0], [x + t, y0 + t * c * 0.5], [x + t, y1 - t * c], [x, y1]];
const L = (x0, y0, x1, y1, t) => { // 빗금 획(가로로 잰 두께 t)
  return [[x0, y0], [x0 + t, y0], [x1 + t, y1], [x1, y1]];
};
const ring = (x0, y0, x1, y1, t, tv = t) => { // 모서리를 깎은 고리(ㅇ). 안쪽은 반대 방향으로 돌아 구멍이 된다
  const o = (a, b, c, d, k) => {
    const w = (c - a) * k, h = (d - b) * k;
    return [[a + w, b], [c - w, b], [c, b + h], [c, d - h], [c - w, d], [a + w, d], [a, d - h], [a, b + h]];
  };
  return [o(x0, y0, x1, y1, 0.3), o(x0 + t, y0 + tv, x1 - t, y1 - tv, 0.3).reverse()];
};
// 닿소리: 상자(x0,y0,x1,y1) 안에 그린다. t 세로획 두께, u 가로획 두께
const C = {
  ㄱ: (a, b, c, d, t, u) => [H(a, c, b, u, 0), [[c - t, b], [c, b], [c, d - t * 0.4], [c - t, d]]],
  ㄴ: (a, b, c, d, t, u) => [V(a, b, d, t, 0), H(a, c, d - u, u)],
  ㄷ: (a, b, c, d, t, u) => [H(a, c, b, u), V(a, b, d, t, 0), H(a, c, d - u, u)],
  ㄹ: (a, b, c, d, t, u) => { const m = (b + d - u) / 2; return [H(a, c, b, u, 0), V(c - t, b, m + u, t, 0), H(a, c, m, u, 0), V(a, m, d, t, 0), H(a, c, d - u, u)]; },
  ㅁ: (a, b, c, d, t, u) => [H(a, c, b, u, 0), V(a, b, d, t, 0), V(c - t, b, d, t, 0), H(a, c, d - u, u, 0)],
  ㅂ: (a, b, c, d, t, u) => [V(a, b, d, t, 0), V(c - t, b, d, t, 0), H(a, c, b + (d - b - u) * 0.46, u, 0), H(a, c, d - u, u, 0)],
  ㅅ: (a, b, c, d, t) => { const m = (a + c) / 2; return [[[m - t * 0.5, b], [m + t * 0.5, b], [m + t * 0.42, b + (d - b) * 0.38], [a + t * 0.95, d], [a - t * 0.05, d], [m - t * 0.5, b + (d - b) * 0.4]], [[m - t * 0.1, b + (d - b) * 0.3], [m + t * 0.5, b + (d - b) * 0.26], [c + t * 0.05, d], [c - t * 0.95, d]]]; },
  ㅇ: (a, b, c, d, t, u) => ring(a, b, c, d, t, u),
  ㅈ: (a, b, c, d, t, u) => [H(a, c, b, u), ...C.ㅅ(a, b + u * 0.6, c, d, t, u)],
  ㅊ: (a, b, c, d, t, u) => { const h = (d - b) * 0.2; return [H((a + c) / 2 - t * 0.9, (a + c) / 2 + t * 0.9, b, Math.min(u, h * 0.85)), ...C.ㅈ(a, b + h, c, d, t, u)]; },
  ㅋ: (a, b, c, d, t, u) => [...C.ㄱ(a, b, c, d, t, u), H(a, c - t * 0.5, b + (d - b - u) * 0.5, u, 0)],
  ㅌ: (a, b, c, d, t, u) => [...C.ㄷ(a, b, c, d, t, u), H(a, c - t * 0.25, (b + d - u) / 2, u)],
  ㅍ: (a, b, c, d, t, u) => { const w = c - a; return [H(a, c, b, u), V(a + w * 0.2, b, d, t * 0.9, 0), V(c - w * 0.2 - t * 0.9, b, d, t * 0.9, 0), H(a, c, d - u, u)]; },
  ㅎ: (a, b, c, d, t, u) => { const h = d - b, m = (a + c) / 2, q = Math.min(u, h * 0.19); return [H(m - (c - a) * 0.22, m + (c - a) * 0.22, b, q), H(a, c, b + h * 0.24, q), ...ring(a + (c - a) * 0.08, b + h * 0.48, c - (c - a) * 0.08, d, t * 0.95, q)]; },
};
for (const [k, v] of Object.entries({ ㄲ: 'ㄱ', ㄸ: 'ㄷ', ㅃ: 'ㅂ', ㅆ: 'ㅅ', ㅉ: 'ㅈ' }))
  C[k] = (a, b, c, d, t, u) => { const m = (a + c) / 2; return [...C[v](a, b, m - 1.5, d, t * 0.72, u), ...C[v](m + 1.5, b, c, d, t * 0.72, u)]; };
const PAIR = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄶ: 'ㄴㅎ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅀ: 'ㄹㅎ', ㅄ: 'ㅂㅅ' };
for (const [k, v] of Object.entries(PAIR)) C[k] = (a, b, c, d, t, u) => { const m = (a + c) / 2; return [...C[v[0]](a, b, m - 1.5, d, t * 0.75, u), ...C[v[1]](m + 1.5, b, c, d, t * 0.75, u)]; };
const CHO = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'], JUNG = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'], JONG = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ'];
const TALL = { ㅏ: 'r', ㅐ: 'r|', ㅑ: 'rr', ㅒ: 'rr|', ㅓ: 'l', ㅔ: 'l|', ㅕ: 'll', ㅖ: 'll|', ㅣ: '' }, WIDE = { ㅗ: 'u', ㅛ: 'uu', ㅜ: 'd', ㅠ: 'dd', ㅡ: '' };
const MIX = { ㅘ: 'ㅗㅏ', ㅙ: 'ㅗㅐ', ㅚ: 'ㅗㅣ', ㅝ: 'ㅜㅓ', ㅞ: 'ㅜㅔ', ㅟ: 'ㅜㅣ', ㅢ: 'ㅡㅣ' };
export function syllable(ch, T = 16, U = 13.5) {
  const n = ch.charCodeAt(0) - 0xac00;
  if (n < 0 || n > 11171) return null;
  const c = CHO[(n / 588) | 0], v = JUNG[((n % 588) / 28) | 0], j = JONG[n % 28], out = [];
  const [w, tall] = MIX[v] ? [...MIX[v]] : v in TALL ? [null, v] : [v, null];
  const yb = j ? 60 : 100, t = T * (j ? 0.94 : 1), u = U * (j ? 0.8 : 1);
  let xr = 92;
  if (tall) { // 오른쪽 홀소리 기둥
    const s = TALL[tall], two = s.includes('|'), k = t * (two ? 0.8 : 1), dir = s.replace('|', ''), arm = two ? 9 : 12;
    const x = 92 - k, x0 = two ? x - k - 5 : x;
    if (dir[0] === 'r') { // ㅏ 계열
      const bar = two ? x0 : x - arm;
      out.push(V(bar, -2, yb + (j ? 0 : 3), k));
      const ys = dir.length > 1 ? [0.3, 0.56] : [0.43];
      for (const q of ys) out.push(H(bar + k * 0.9, two ? x + 1 : bar + k + arm + 1, yb * q, u, two ? 0 : CUT));
      if (two) out.push(V(x, -2, yb + (j ? 0 : 3), k));
      xr = bar - 5;
    } else {
      out.push(V(x0, -2, yb + (j ? 0 : 3), k));
      if (two) out.push(V(x, -2, yb + (j ? 0 : 3), k));
      const ys = dir.length > 1 ? [0.3, 0.56] : dir ? [0.43] : [];
      for (const q of ys) out.push([[x0 - arm, yb * q], [x0 + 1, yb * q], [x0 + 1, yb * q + u], [x0 - arm + u * CUT, yb * q + u]]);
      xr = x0 - (dir ? arm * 0.62 : 6);
    }
  }
  const x0 = 6, x1 = xr;
  if (w) { // 아래 홀소리
    const s = WIDE[w], h = s ? (j ? 20 : 30) : 0, y = s[0] === 'd' ? yb - u - h * 0.8 : yb - u, cx = (2 + x1 + (tall ? 0 : 6)) / 2;
    const e = tall ? x1 + 2 : 100;
    out.push(H(0, e, y, u));
    const xs = s.length > 1 ? [cx - 17, cx + 17] : s ? [cx] : [];
    for (const x of xs) out.push(s[0] === 'u' ? [[x - t / 2, y - h * 0.62], [x + t / 2, y - h * 0.62 + t * 0.2], [x + t / 2, y + 1], [x - t / 2, y + 1]] : V(x - t / 2, y + u - 1, yb + 2, t));
    const cy = s[0] === 'u' ? y - h * 0.5 : y - 5;
    const pad = tall ? 0 : 8;
    out.push(...C[c](x0 + pad, 0, x1 - pad + (tall ? 0 : 2), cy, t * (cy < 45 ? 0.95 : 1), Math.min(u, cy * 0.24)));
  } else out.push(...C[c](x0 - 2, j ? 2 : 6, x1, yb - (j ? 5 : 8), t, u * (j ? 0.95 : 1)));
  if (j) out.push(...C[j](14, 66, 92, 101, t, Math.min(u, 9.6)));
  return out;
}
/* ───── 로마자 대문자: 한글과 같은 굵기, 같은 사선 절단. 높이 100, 폭은 글자마다 다르다 ─────
   둥근 글자는 ㅇ 처럼 모서리를 깎은 팔각이다. band 는 팔각 테두리에서 고른 조각만 돌려준다
   (0 위, 1 오른쪽 위 모서리, 2 오른쪽, 3 오른쪽 아래, 4 아래, 5 왼쪽 아래, 6 왼쪽, 7 왼쪽 위). 모든 조각은 시계 방향이라 겹쳐도 구멍이 나지 않는다 */
const oct8 = (a, b, c, d, k) => [[a + k, b], [c - k, b], [c, b + k], [c, d - k], [c - k, d], [a + k, d], [a, d - k], [a, b + k]];
const kin = (k, t, u) => Math.max(0, k - 0.293 * (t + u)); // 비스듬한 획의 굵기가 곧은 획과 같아지는 안쪽 깎기
const band = (a, b, c, d, t, u, k, on) => {
  const o = oct8(a, b, c, d, k), i = oct8(a + t, b + u, c - t, d - u, kin(k, t, u));
  return on.map((n) => [o[n], o[(n + 1) % 8], i[(n + 1) % 8], i[n]]);
};
const bowl = (b, c, d, t, u, k) => [H(0, c - k + 0.1, b, u, 0), ...band(0, b, c, d, t, u, k, [1, 2, 3]), H(0, c - k + 0.1, d - u, u, 0)]; // 기둥 오른쪽에 붙는 배(B D P R)
const KB = 24, M = 43.25; // 큰 모서리, 가운데 가로획의 윗선
const LAT = {
  A: (t, u) => [92, [L(38, 0, 0, 100, t), L(38, 0, 76, 100, t), H(22, 70, 60, u, 0)]],
  B: (t, u) => [82, [V(0, 0, 100, t, 0), ...bowl(0, 74, M + u, t, u, 16), ...bowl(M, 82, 100, t, u, 18)]],
  C: (t, u) => [80, [...band(0, 0, 80, 100, t, u, KB, [7, 6, 5]), H(KB, 80, 0, u), H(KB, 80, 100 - u, u)]],
  D: (t, u) => [84, [V(0, 0, 100, t, 0), ...bowl(0, 84, 100, t, u, KB)]],
  E: (t, u) => [70, [V(0, 0, 100, t, 0), H(0, 70, 0, u), H(0, 60, M, u), H(0, 70, 100 - u, u)]],
  F: (t, u) => [68, [V(0, 0, 100, t), H(0, 68, 0, u), H(0, 58, M, u)]],
  G: (t, u) => [84, [...band(0, 0, 84, 100, t, u, KB, [7, 6, 5, 3]), H(KB, 82, 0, u), H(KB, 84 - KB + 0.1, 100 - u, u, 0), [[84 - t, 50], [84, 50], [84, 100 - KB], [84 - t, 100 - u - kin(KB, t, u)]], H(46, 84, 50, u, 0)]],
  H: (t, u) => [84, [V(0, 0, 100, t, 0), V(84 - t, 0, 100, t), H(0, 84, M, u, 0)]],
  I: (t) => [t, [V(0, 0, 100, t)]],
  J: (t, u) => [64, [[[64 - t, 0], [64, 0], [64, 78], [64 - t, 100 - u - kin(22, t, u)]], ...band(0, 0, 64, 100, t, u, 22, [3, 5]), H(22, 42.1, 100 - u, u, 0), [[0, 60], [t, 63], [t, 100 - u - kin(22, t, u)], [0, 78]]]],
  K: (t) => [86, [V(0, 0, 100, t, 0), L(60, 0, 12, 56, 24), L(30, 40, 64, 100, 22)]],
  L: (t, u) => [66, [V(0, 0, 100, t, 0), H(0, 66, 100 - u, u)]],
  M: (t) => [106, [V(0, 0, 100, t, 0), V(106 - t, 0, 100, t), L(4, 0, 44, 78, t + 2), L(84, 0, 44, 78, t + 2)]],
  N: (t) => [86, [V(0, 0, 100, t, 0), V(86 - t, 0, 100, t), L(2, 0, 66, 100, t + 2)]],
  O: (t, u) => [86, [oct8(0, 0, 86, 100, KB), oct8(t, u, 86 - t, 100 - u, kin(KB, t, u)).reverse()]],
  P: (t, u) => [78, [V(0, 0, 100, t), ...bowl(0, 78, 58, t, u, 18)]],
  Q: (t, u) => [88, [oct8(0, 0, 86, 100, KB), oct8(t, u, 86 - t, 100 - u, kin(KB, t, u)).reverse(), [[48, 70], [64, 70], [90, 104], [74, 104]]]],
  R: (t, u) => [84, [V(0, 0, 100, t, 0), ...bowl(0, 78, 56, t, u, 18), L(34, 50, 62, 100, 22)]],
  S: (t, u) => [78, [H(17, 78, 0, u), ...band(0, 0, 78, M + u, t, u, 17, [7, 6, 5]), H(17, 61.1, M, u, 0), ...band(0, M, 78, 100, t, u, 17, [1, 2, 3]), [[u * CUT, 100 - u], [61.1, 100 - u], [61.1, 100], [0, 100]]]],
  T: (t, u) => [80, [H(0, 80, 0, u), V(32, 0, 100, t)]],
  U: (t, u) => [84, [[[0, 0], [t, 0], [t, 100 - u - kin(KB, t, u)], [0, 100 - KB]], ...band(0, 0, 84, 100, t, u, KB, [5, 3]), H(KB, 84 - KB + 0.1, 100 - u, u, 0), [[84 - t, 0], [84, 0], [84, 100 - KB], [84 - t, 100 - u - kin(KB, t, u)]]]],
  V: (t) => [88, [L(0, 0, 36, 100, t), L(72, 0, 36, 100, t)]],
  W: (t) => [112, [L(0, 0, 24, 100, t), L(48, 0, 24, 100, t), L(48, 0, 72, 100, t), L(96, 0, 72, 100, t)]],
  X: (t) => [84, [L(0, 0, 66, 100, t + 2), L(66, 0, 0, 100, t + 2)]],
  Y: (t) => [86, [L(0, 0, 34, 54, t + 2), L(68, 0, 34, 54, t + 2), V(35, 48, 100, t)]],
  Z: (t, u) => [78, [H(0, 78, 0, u, 0), [[56, u - 0.5], [78, u - 0.5], [22, 100 - u + 0.5], [0, 100 - u + 0.5]], H(0, 78, 100 - u, u)]],
  '-': (t, u) => [40, [H(0, 40, M, u, 0)]],
  '.': (t, u) => [t, [[[0, 100 - u - 2], [t, 100 - u - 2], [t, 100], [0, 100]]]],
  ':': (t, u) => [t, [[[0, 30], [t, 30], [t, 32 + u], [0, 32 + u]], [[0, 100 - u - 2], [t, 100 - u - 2], [t, 100], [0, 100]]]],
  "'": (t) => [t, [[[0, 0], [t, 0], [t * 0.55, 26], [0, 26]]]],
};
// 로마 숫자로 쓰지 못하는 곳을 위한 숫자. 1 은 기둥, 나머지는 팔각 조각으로 짠다
Object.assign(LAT, {
  0: LAT.O,
  1: (t, u) => [40, [V(40 - t, 0, 100, t), L(40 - t, 0, 0, 24, t)]],
  2: (t, u) => [76, [H(0, 59.1, 0, u, 0), ...band(0, 0, 76, M + u, t, u, 17, [1, 2, 3]), H(17, 59.1, M, u, 0), ...band(0, M, 76, 100, t, u, 17, [7, 6]), [[0, 83], [t, 100 - u - kin(17, t, u)], [t, 100 - u], [76, 100 - u], [76 - u * CUT, 100], [0, 100]]]],
  3: (t, u) => [76, [H(0, 59.1, 0, u, 0), ...band(0, 0, 76, M + u, t, u, 17, [1, 2, 3]), H(22, 59.1, M, u, 0), ...band(0, M, 76, 100, t, u, 17, [1, 2, 3]), H(0, 59.1, 100 - u, u, 0)]],
  4: (t, u) => [82, [V(82 - t - 12, 0, 100, t), L(54, 0, 0, 62, t), H(0, 82, 62, u, 0)]],
  5: (t, u) => [76, [H(0, 72, 0, u), V(0, 0, M + u, t, 0), H(0, 59.1, M, u, 0), ...band(0, M, 76, 100, t, u, 17, [1, 2, 3]), H(0, 59.1, 100 - u, u, 0)]],
  6: (t, u) => [78, [...band(0, 0, 78, 100, t, u, 20, [7, 6, 5]), H(20, 74, 0, u), H(t - 1, 58.1, M, u, 0), ...band(0, M, 78, 100, t, u, 20, [1, 2, 3]), H(20, 58.1, 100 - u, u, 0)]],
  7: (t, u) => [74, [H(0, 74, 0, u, 0), L(74 - t - 4, u - 1, 18, 100, t + 4)]],
  8: (t, u) => [78, [oct8(2, 0, 76, M + u, 17), oct8(2 + t, u, 76 - t, M, kin(17, t, u)).reverse(), oct8(0, M, 78, 100, 18), oct8(t, M + u, 78 - t, 100 - u, kin(18, t, u)).reverse()]],
  9: (t, u) => [78, [...band(0, 0, 78, M + u, t, u, 20, [7, 6, 5]), H(20, 58.1, 0, u, 0), H(20, 62, M, u, 0), ...band(0, 0, 78, 100, t, u, 20, [1, 2, 3]), H(4, 58.1, 100 - u, u, 0)]],
});
// 한 줄로 늘어놓기. 한글은 폭 100, 로마자와 숫자는 제 폭, 그 밖의 글자는 빈칸으로 둔다. gap 은 글자 사이
export function line(text, gap = 7, T = 16, U = 13.5) {
  const polys = [];
  let x = 0;
  for (const ch of text) {
    const s = syllable(ch, T, U),
      [w, P] = s ? [100, s] : LAT[ch]?.(T, U) || [36 - gap, []];
    for (const p of P) polys.push(p.map(([a, b]) => [+(a + x).toFixed(1), +b.toFixed(1)]));
    x += w + gap + (s ? 0 : 4); // 로마자는 곧은 기둥이 맞닿아 보여서 조금 더 띄운다
  }
  return { w: x - gap, polys };
}
// 화면에 넣을 그림 글자. 읽어 주는 프로그램을 위해 원래 글도 함께 둔다
const made = {};
export const lettering = (t) =>
  (made[t] ??= (() => {
    const l = line(t);
    return `<svg viewBox="-3 -5 ${l.w + 6} 110" aria-hidden="true"><path d="${svgPath(l.polys)}"/></svg><span class="sr">${t}</span>`;
  })());
export const svgPath = (polys) => polys.map((p) => 'M' + p.map((q) => q.join(' ')).join('L') + 'Z').join('');
