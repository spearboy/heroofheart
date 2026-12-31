// 재료 10종과 기술 강화. 재료는 각자의 캐릭터 칸에 저장된다
import { $, G, S, clamp } from './core.js';
import { SK } from './combat.js';
import { derive, me, save } from './stats.js';
import { KIND } from './events.js';

// [이름, 색, 얻는 곳, 24x24 그림]
export const MAT = [
  ['고철 조각', '#a9b4bb', '모든 범죄자', '<path d="M4 9l6-5 5 3 5-1-1 8-5 6-7-1-4-5z"/><path d="M10 4l1 7 8 2M11 11l-4 7" class="l"/>'],
  ['탄소 섬유', '#7f8fa6', '총을 든 범죄자', '<path d="M5 5h14v14H5z"/><path d="M5 9.7h14M5 14.3h14M9.7 5v14M14.3 5v14" class="l"/>'],
  ['회로 기판', '#4fd08a', '차량 탈취, 도주 차량 추격', '<path d="M4 6h16v12H4z"/><path d="M8 9h4v4H8zM12 11h4v4M16 9v0M7 16h6" class="l"/>'],
  ['강화 유리', '#8fd8ff', '옥상 순찰', '<path d="M6 3l8 2 5 6-3 9-9-1-3-9z"/><path d="M6 3l5 9 8-1M11 12l-4 7" class="l"/>'],
  ['의료 젤', '#ff9ab0', '긴급 배달', '<path d="M9 3h6v4l3 4v10H6V11l3-4z"/><path d="M12 12v6M9 15h6M9 7h6" class="l"/>'],
  ['화약 결정', '#ffb04a', '테러 발생, 은신처 소탕', '<path d="M12 2l4 7-4 13-4-13zM5 9l3 3-2 8-3-7zM19 9l-3 3 2 8 3-7z"/><path d="M8 9h8" class="l"/>'],
  ['네온 가스', '#c79bff', '도시의 등불', '<path d="M8 2h8v3H8zM7 6h10v13a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3z"/><path d="M10 10c4 1 0 4 4 5M10 15c3 0 1 3 4 3" class="l"/>'],
  ['티타늄 판', '#dfe6ea', '거구의 범죄자, 은신처 소탕', '<path d="M3 8l9-4 9 4-9 4zM3 12l9 4 9-4M3 16l9 4 9-4" /><path d="M3 12l9 4 9-4" class="l"/>'],
  ['심장 파편', '#ff5a4a', '모든 레이드', '<path d="M12 21C5 15 3 12 3 8a4.600 4.600 0 0 1 9-1.500A4.600 4.600 0 0 1 21 8c0 4-2 7-9 13z"/><path d="M12 7l-2 4 3 2-2 5" class="l"/>'],
  ['검은 심장', '#8a4dff', '레벨 10 이상 레이드', '<path d="M12 21C5 15 3 12 3 8a4.600 4.600 0 0 1 9-1.500A4.600 4.600 0 0 1 21 8c0 4-2 7-9 13z"/><path d="M12 10l2 2-2 3-2-3zM5 5L3 2M19 5l2-3M12 5V1" class="l"/>'],
];
export const matIcon = (i) => `<svg class="mat" viewBox="0 0 24 24" aria-hidden="true" style="color:${MAT[i][1]}">${MAT[i][3]}</svg>`;
export const MAXUP = 10;
// 기술마다 주로 쓰는 재료 둘. 다섯 번째는 고유 스킬
const USE = [
  [1, 5],
  [5, 2],
  [4, 3],
  [2, 6],
  [6, 1],
];
// n 단계에서 다음 단계로 가는 재료 [[번호, 개수]]
export function cost(i, n) {
  if (n >= MAXUP) return [];
  const [a, b] = USE[i],
    c = [
      [0, 6 + n * 4],
      [a, 3 + n * 2],
    ];
  if (n > 2) c.push([b, n * 2 - 3]);
  if (n > 3) c.push([7, n - 2]);
  if (n > 5) c.push([8, n - 5]);
  if (n > 7) c.push([9, n - 7]);
  return c;
}
export const lack = (i) => cost(i, me().up[i]).filter(([m, k]) => me().mat[m] < k);
export function upgrade(i) {
  const h = me(),
    n = h.up[i];
  if (!(n < MAXUP) || lack(i).length) return false;
  for (const [m, k] of cost(i, n)) h.mat[m] -= k;
  h.up[i]++;
  derive();
  save();
  return true;
}
// 강화가 반영된 기술의 사본. SK 는 모두가 함께 쓰므로 고치지 않는다
export function skillAt(i, n = me().up[i]) {
  const q = SK[G.me.ci][i];
  if (!q || !n) return q;
  const o = { ...q, cd: q.cd * (1 - 0.02 * n) },
    five = (n / 5) | 0;
  if (q.dmg) o.dmg = q.dmg * (1 + 0.08 * n);
  if (q.r) o.r = q.r * (1 + 0.02 * n);
  if (q.t) o.t = q.t * (1 + 0.04 * n);
  if (q.heal) o.heal = q.heal * (1 + 0.05 * n);
  if (q.guard) o.guard = Math.min(0.85, q.guard + 0.015 * n);
  if (q.haste) o.haste = q.haste + 0.03 * n;
  if (q.n) o.n = q.n + five * (q.k === 'rain' ? 3 : 1);
  return o;
}
export const gain5 = (i) => (i === 4 ? '재사용 대기 -3%' : SK[G.me.ci][i].k === 'buff' ? '지속 +4%, 효과와 재사용 대기 개선' : '피해 +8%, 범위 +2%, 재사용 대기 -2%');

/* ───── 얻기 ───── */
const r = (a, b) => a + ((Math.random() * (b - a + 1)) | 0);
const EVENT = { terror: [[5, 4], [0, 4]], jack: [[2, 3], [0, 3]], raid: [[5, 3], [7, 2]], chase: [[2, 5], [0, 4]], patrol: [[3, 5]], relief: [[4, 5]], story: [[5, 3], [7, 2], [3, 2]] };
export const forEvent = (k, lv, quest) => (EVENT[k] || []).map(([m, n]) => [m, Math.round(n * (0.8 + lv * 0.25) * (quest ? 1.3 : 1))]);
// 적의 종류 번호(foeKinds.js)마다: 총을 든 적은 탄소 섬유, 투척병은 화약, 큰 적은 티타늄
export const forFoe = (type) => ({ 1: [[0, 1], [1, r(1, 2)]], 2: [[0, 3], [7, 1]], 5: [[0, 1], [5, 1]], 6: [[1, 2]], 7: [[0, 3], [7, 2]] })[type] || [[0, r(1, 2)]];
export const forBoss = (lv, fav, n = 0) => [
  [8, 2 + ((lv / 10) | 0)],
  ...(lv >= 10 ? [[9, 1 + ((lv / 15) | 0)]] : []),
  ...fav.map((m) => [m, 8 + ((lv / 3) | 0)]),
  [7, 3 + ((lv / 8) | 0) + n],
];
let shown = [];
export function loot(L) {
  const m = me().mat;
  for (const [i, k] of L) {
    if (!MAT[i] || !(k > 0)) continue;
    m[i] = Math.min(9999, m[i] + k);
    const o = shown.find((q) => q.i === i);
    o ? ((o.k += k), (o.t = 3.2)) : shown.push({ i, k, t: 3.2 });
  }
  shown = shown.slice(-6);
  drawLoot();
}
const drawLoot = () => ($('loot').innerHTML = shown.map((q) => `<p>${matIcon(q.i)}${MAT[q.i][0]} <b>+${q.k}</b></p>`).join(''));
export function updateLoot(dt) {
  if (!shown.length) return;
  const n = shown.length;
  shown = shown.filter((q) => (q.t -= dt) > 0);
  if (shown.length !== n) drawLoot();
}
G.loot = loot;
