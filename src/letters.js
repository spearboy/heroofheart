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
// 한 줄로 늘어놓기. 빈칸과 한글 아닌 글자는 건너뛴다. ox 는 글자 사이
export function line(text, gap = 7, T, U) {
  const polys = [];
  let x = 0;
  for (const ch of text) {
    const s = syllable(ch, T, U);
    if (s) { for (const p of s) polys.push(p.map(([a, b]) => [+(a + x).toFixed(1), +b.toFixed(1)])); x += 100 + gap; }
    else x += 36;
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
