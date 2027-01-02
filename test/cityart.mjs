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
// 가게 이름은 셰이더가 물건이 선 자리로 정한다(nameAt). 가게 칸마다 간판이 같은 자리에 있어야 하고, 세로 네온은 제 가게에서 1.95m 옆이어야 하며, 자리는 1/12m 눈금에 가까워 반올림이 흔들리지 않아야 한다
const names = new Map(); let shops = 0, blades = 0, odd = 0;
for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
  const L = plan(i, j), at = (k) => L.filter((q) => q[0] === k), key = (x, z) => x.toFixed(3) + ',' + z.toFixed(3), S = new Set(at('shop').map((q) => key(q[1], q[3]))), G2 = new Set(at('sign').map((q) => key(q[1], q[3])));
  for (const q of at('shop')) { shops++; const n = D.nameAt(q[1], q[3]); names.set(n, (names.get(n) || 0) + 1); if (!G2.has(key(q[1], q[3])) || [q[1], q[3]].some((v) => Math.abs(v * 12 - Math.round(v * 12)) > 0.1)) odd++; }
  for (const q of at('blade')) { blades++; if (!S.has(key(q[1] - 1.95 * Math.abs(Math.cos(q[4])), q[3] - 1.95 * Math.abs(Math.sin(q[4]))))) odd++; }
}
const many = [...names.values()];
ok(`가게 ${shops}칸과 세로 간판 ${blades}개의 이름이 서로 맞음, 어긋남 ${odd}, 이름 ${names.size}가지(${Math.min(...many)}~${Math.max(...many)}칸)`, shops > 5000 && blades > 500 && !odd && names.size === 18 && Math.max(...many) < Math.min(...many) * 1.5);
// 시작 옥상: 영웅이 서고 이야기의 배우와 카메라가 지나는 자리에는 아무것도 없다. 난간처럼 낮은 턱과 벽을 두른 띠는 뺀다
const KEEP = [[4, 14, -14, 0], [-3, 3, -14, -10]], inKeep = (x0, x1, z0, z1) => KEEP.some((k) => x1 > k[0] && x0 < k[1] && z1 > k[2] && z0 < k[3]);
const stray = [...plan(0, 0).filter((q) => q[2] > 31.9 && q[0] !== 'band' && inKeep(q[1] - 0.3, q[1] + 0.3, q[3] - 0.3, q[3] + 0.3)).map((q) => q[0]), ...[...new Set(KEEP.flatMap((k) => [...C.near(k[0], k[2], k[1], k[3])]))].filter((q) => q.y0 > 31.9 && q.y1 - q.y0 > 0.3 && inKeep(q.x0, q.x1, q.z0, q.z1)).map((q) => 'box ' + [q.x0, q.z0, q.y1])];
ok('시작 옥상에서 영웅이 서는 자리가 비어 있음 ' + stray.join(' '), !stray.length && plan(0, 0).filter((q) => q[2] > 31.9).length > 15);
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
/* 화면의 색과 빛(time.js 의 시간표와 look, post.js 가 읽는 G.look). 꺼지거나 예전 값으로 돌아가면 실패한다: 밤과 구름이 후처리에 실리고, 밤 안개는 어둡고 낮 안개는 차며, 밤에도 윤곽광이 남고 달빛이 하늘빛보다 세서 형태가 잡히고, 낮의 하늘빛은 그늘을 채울 만큼 세다 */
{ const M = G.mods.time, TT = M.T, at = (h, wx) => { const W = M.WX[wx]; TT.h = h; TT.wx = wx; TT.until = 1e9; for (const n of ['cloud', 'rain', 'snow', 'fog', 'leaf']) TT[n] = W[n] || 0; G.frame(1 / 60); const c = V.scene.fog.color; return { lk: (G.G.look || []).map((x) => +x.toFixed(2)), warm: +(c.r - c.b).toFixed(3), fog: +(c.r * 0.3 + c.g * 0.6 + c.b * 0.1).toFixed(3), hemi: +V.hemi.intensity.toFixed(2), key: +(V.sun.intensity / V.hemi.intensity).toFixed(2), rim: +V.rim.intensity.toFixed(2) }; };
  G.mods.tale.stopTale(); G.setChar(0); G.start(); G.mods.tale.stopTale(); G.pause(true);
  const n = at(22, 'clear'), d = at(13, 'clear'), c = at(13, 'cloudy');
  ok('화면의 색과 빛: 밤 ' + JSON.stringify(n) + ' 맑은 낮 ' + JSON.stringify(d) + ' 흐린 낮 ' + JSON.stringify(c), n.lk[0] === 1 && d.lk[0] === 0 && c.lk[1] > 0.7 && n.fog < 0.05 && d.warm < -0.02 && n.rim >= 0.6 && n.key > 1.15 && d.hemi > 1.4 && d.key > 2); // 맑은 낮은 햇빛 면과 그늘 면이 또렷이 갈린다
  /* 실내 무대(rooms.js)는 제 등으로 색을 맞추어 두었다: 도시의 색 보정이 실리지 않고, 한낮에 들어가든 밤에 들어가든 비치는 하늘이 같다 */
  const inn = (h) => { G.G.viewH = h; G.G.room = { light() {} }; const r = at(h, 'clear'); return [...G.G.look, ...['a', 'b', 'c0'].map((k) => V.sky.material.uniforms[k].value.getHex())].join(); }, [r1, r2] = [inn(13), inn(23)]; G.G.room = G.G.viewH = null;
  ok('실내 무대의 색 ' + r1, r1 === r2 && r1.startsWith('0,0,'));
  /* 먼 풍경: 밤길에서는 400m, 지붕 위로 오르면 두 배 가까이 트이되 하늘 지붕(800m) 안쪽. 안개 낀 날, 이야기 장면, 낮은 단계는 늘지 않는다. 먼 도시는 가까운 도시가 없는 칸에만 선다 */
  V.setGfx(3, true); const S = G.S, far = (y, h, wx) => { at(h, wx); for (let i = 0; i < 90; i++) { S.p.set(22, y, 6); S.prev.copy(S.p); S.v.set(0, 0, 0); TT.h = h; G.frame(1 / 20); } return Math.round(V.scene.fog.far); };
  const lo = far(1.1, 22, 'clear'), hi = far(90, 22, 'clear'), twin = [...C.distant].filter(([k, m]) => m.mesh.visible && C.chunks.has(k)).length, set = [...C.distant.values()].filter((m) => m.mesh.visible).length, mist = far(90, 22, 'fog');
  G.G.taleQ = S.p.clone(); G.G.tale = () => {}; G.G.viewH = 22; const tale = far(90, 22, 'clear'); G.G.tale = G.G.viewH = null; V.setGfx(1, true); const low = far(90, 22, 'clear'), none = C.distant.size; V.setGfx(3, true);
  ok(`먼 풍경: 길 ${lo} 하늘 ${hi} 안개 낀 날 ${mist} 이야기 ${tale} 낮은 단계 ${low}, 보이는 먼 도시 ${set}칸(겹침 ${twin}, 낮은 단계 ${none})`, lo === 400 && hi > 740 && hi <= 780 && mist < 200 && tale === 400 && low < 300 && set > 8 && !twin && !none);
  const sun = M.TABLE.map((t) => Math.round((t.clear * 100) / Object.values(t).reduce((x, y) => x + y)));
  ok('맑은 날은 드물다: 철마다 열에 둘 안팎 ' + sun, sun.every((p) => p >= 15 && p < 25)); }
process.exit();
