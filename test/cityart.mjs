// 도시 세부 점검: 종류별 용량, 골목과 뒷문, 옥상 작업등과 큰 간판의 자리. OUT=N node test/cityart.mjs
import { G } from './env.mjs';
const C = G.mods.cityMod, D = G.mods.cityDetail, N = C.N, SIDE = C.SIDE, T = D.detailTypes, ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
const plan = (i, j) => D.detailPlans[(i + N) * SIDE + j + N] || [], cnt = new Map(), near = (v, ...L) => L.some((q) => Math.abs(v - q) < 1e-6);
for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { const o = {}; for (const q of plan(i, j)) o[q[0]] = (o[q[0]] || 0) + 1; cnt.set(i * 1000 + j, o); }
// 주인공 둘레 5x5 블록을 한꺼번에 올리므로 어느 창에서도 용량(n*25)을 넘지 않아야 물건이 빠지지 않는다
const over = [];
for (let i = -N + 2; i <= N - 2; i++) for (let j = -N + 2; j <= N - 2; j++) {
  const s = {};
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const [k, v] of Object.entries(cnt.get((i + a) * 1000 + j + b))) s[k] = (s[k] || 0) + v;
  for (const [k, v] of Object.entries(s)) if (v > T[k].n * 25 && !over.includes(k)) over.push(k);
}
ok('세부 물건이 어느 5x5 창에서도 용량을 넘지 않음 ' + over.join(','), !over.length);
// 골목: 난 쪽마다 뒷문이 둘이고, 셰이더(surface.js 의 alleyLamp)가 빛을 그리는 자리(가로 ±1, 세로 5.6 과 9.8)에 선다
let arms = 0, doors = 0, bad = 0, lamps = 0, off = 0;
for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
  const al = C.alleys(i, j);
  for (let s = 0; s < 4; s++) arms += (al >> s) & 1;
  for (const [k, x, y, z] of plan(i, j)) {
    const a = x - i * 44, b = z - j * 44;
    if (k === 'backdoor') { doors++; if (!(near(Math.abs(a), 1) && near(Math.abs(b), 5.6, 9.8)) && !(near(Math.abs(b), 1) && near(Math.abs(a), 5.6, 9.8))) bad++; }
    // 옥상 작업등은 블록을 넷으로 나눈 자리(roofLamp 와 같은 자리)에만, 10m 보다 높은 지붕에
    if (k === 'rooflamp') { lamps++; if (!(near(a, -2.7, 12.3) && near(b, -7.2, 7.8) && y >= 10)) off++; }
  }
}
ok(`골목 ${arms}갈래에 뒷문 ${doors}개, 자리 어긋남 ${bad}`, arms > 500 && doors === arms * 2 && !bad);
ok(`옥상 작업등 ${lamps}개, 자리 어긋남 ${off}`, lamps > 500 && !off);
ok(`큰 옥상 간판 ${D.detailBigs.length}개가 모두 28m 보다 높은 지붕에`, D.detailBigs.length > 100 && D.detailBigs.every((b) => b[1] >= 28));
// 자리 번호는 정수여야 한다: 용량이 0.28 * 25 처럼 정수가 아니면 번호가 소수가 되어 그 종류가 통째로 그려지지 않고 추림(pool.js)도 느려진다
if (!T.shop.slots) G.start();
const frac = Object.keys(T).filter((k) => ![...T[k].slots.used, ...T[k].slots.free].every(Number.isInteger));
ok('세부 종류의 자리 번호가 모두 정수 ' + frac.join(','), !frac.length);
// 그래픽 단계가 바뀌면 밤거리 빛의 범위(view.js 의 night)가 벽과 길 재질에 바로 실린다. 느려서 저절로 내려갈 때도, 설정에서 고를 때도
const V = G.mods.viewMod, night = () => [...new Set([...C.cityMats, ...C.streetMats].map((m) => m.defines.NIGHT))].join('');
V.setGfx(2, true);
const got = [night()];
V.setGfx(1, true, { night: 11 }); got.push(night()); // 지금은 어느 등급도 빛을 빼지 않으므로 값을 넣어 스위치가 재질까지 닿는지 본다
for (let i = 0; i < 4000 && V.gfx() > 0; i++) V.watchSpeed(40); got.push(V.gfx() + ':' + night());
V.setGfx(4); got.push(night());
ok('밤거리 빛의 범위가 재질에 실린다(넣어 본 11, 자동 낮춤 1→0, 고르기 4) ' + got.join(' '), got.join(' ') === '31 11 0:31 31');
process.exit();
