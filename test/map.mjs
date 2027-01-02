// 지도: 길 안내가 땅과 다리로만 이어지는지, 목적지를 찍고 지우고 닿는 것, 확대와 옮기기
import { G, key } from './env.mjs';
const S = G.S, F = 1 / 60, M = G.mapMod, MAP = M.MAP, run = (n) => { for (let i = 0; i < n; i++) G.frame(F); };
let bad = 0;
const ok = (t, v) => { console.log(v ? '통과' : '실패', t); bad += !v; };
G.pause(true); G.start(); run(30);
const P = 44, E = P * 29, land = G.mods.cityMod.land, rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
// 땅 위의 아무 두 곳 200쌍: 교차로끼리는 곧게 이어지고, 그 사이 어디에도 물이 없다
let pairs = 0, wet = 0, skew = 0, none = 0, cross = 0, long = 0; const ms = [];
while (pairs < 200) {
  const [p, q] = [0, 1].map(() => ({ x: (rnd() * 2 - 1) * E, z: (rnd() * 2 - 1) * E }));
  if (land(p.x, p.z) !== 1 || land(q.x, q.z) !== 1 || Math.hypot(p.x - q.x, p.z - q.z) < 200) continue;
  pairs++;
  const t = performance.now(), L = M.route(p, q); ms.push(performance.now() - t);
  if (!L.length) { none++; continue; }
  let len = 0;
  for (let i = 1; i < L.length; i++) {
    const a = L[i - 1], b = L[i]; len += Math.hypot(a.x - b.x, a.z - b.z);
    if (Math.abs(a.x - b.x) > 1 && Math.abs(a.z - b.z) > 1) skew++;
    for (let u = 0; u <= 1; u += 0.1) { const k = land(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u); if (!k) wet++; if (k === 2) cross++; }
  }
  if (len > 2.6 * (Math.abs(p.x - q.x) + Math.abs(p.z - q.z)) + 300) long++;
}
const mid = ms.sort((a, b) => a - b)[100]; // 다른 점검과 함께 돌면 가끔 한 번이 크게 늦어서 가운데 값으로 본다
ok(`길 안내 ${pairs}쌍: 길 없음 ${none}, 물 위를 지나는 점 ${wet}, 비스듬한 토막 ${skew}, 터무니없이 도는 길 ${long}, 다리를 지난 점 ${cross}, 계산 시간 가운데 값 ${mid.toFixed(1)}ms, 가장 오래 ${ms[199].toFixed(1)}ms`, !none && !wet && !skew && cross > 50 && long < 10 && mid < 60);
// 지도를 펴면 가운데가 나이고, 휠로 확대해도 가리키는 자리는 그대로다
G.showMap(true); run(2); const c = { x: MAP.x, z: MAP.z };
ok('지도를 펴면 내가 가운데에 있다', Math.hypot(c.x - S.p.x, c.z - S.p.z) < 200);
M.panMap(150, -90); const at = () => [MAP.x - (MAP.cx - 800) / MAP.k, MAP.z - (MAP.cy - 800) / MAP.k]; const a0 = at(); M.zoomMap(-1); const a1 = at(); M.zoomMap(-1); M.zoomMap(1); run(2);
ok('휠로 확대해도 가리키는 자리는 그대로다', Math.hypot(a0[0] - a1[0], a0[1] - a1[1]) < 1);
for (let i = 0; i < 30; i++) M.zoomMap(1); const k0 = MAP.k; for (let i = 0; i < 30; i++) M.zoomMap(-1); ok(`배율은 도시 전체 ${k0.toFixed(2)} 에서 골목 ${MAP.k.toFixed(2)} 까지`, k0 > 0.3 && k0 < 1 && MAP.k > 3);
for (let i = 0; i < 200; i++) M.panMap(400, 0); ok('도시 밖으로는 더 밀리지 않는다', Math.abs(MAP.x) < E + 100);
// 목적지 찍기 → 빛기둥 → 닿으면 사라진다
G.showMap(false); G.showMap(true); MAP.k = 1.5; M.panMap(180, 0); M.pickMap(0); run(2); const w = MAP.way?.clone(); ok('왼쪽 단추로 목적지를 찍는다', w && Math.hypot(w.x - S.p.x, w.z - S.p.z) > 40);
M.pickMap(0); ok('같은 자리를 다시 찍으면 지워진다', !MAP.way); M.pickMap(0); M.pickMap(2); ok('오른쪽 단추로 지운다', !MAP.way); M.pickMap(0); G.showMap(false);
const sign = document.getElementById('goal'); run(3); const shown = !sign.hidden && /m$/.test(document.getElementById('goalt').textContent); G.showMap(true); run(1); const hid = sign.hidden; G.showMap(false); ok('화면에 목표까지의 거리가 뜨고 지도를 펴면 감춘다', shown && hid);
run(5); S.p.set(MAP.way.x, 1.2, MAP.way.z); S.prev.copy(S.p); run(3); ok('목적지에 닿으면 사라진다', !MAP.way);
// 임무를 맡으면 그 자리까지 길이 이어진다(지도를 그려도 오류가 없다)
G.showMap(true); run(3); G.showMap(false); process.exit(bad ? 1 : 0);
