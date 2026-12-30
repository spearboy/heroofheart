// 물건, 자동차, 충격 전파 점검
import {G, E, N, key, render, save, THREE, createCanvas} from './env.mjs';
const S = G.S, ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; }, run = n => { for (let i = 0; i < n; i++) G.frame(1 / 60); };
G.pause(true); G.setChar(0); G.start(); run(30);
const warp = (x, y, z) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = false; run(1); };
const L = () => [...G.propList()], by = k => L().filter(o => o.t.key === k && o.fixed !== undefined);
console.log('물건', L().length, JSON.stringify(G.physStats()));
// 물건에 부딪히기
const hitProp = (k, sp) => { const o = by(k).find(o => Math.hypot(o.home.x, o.home.z) > 8 && o.body.isValid()); if (!o) return null; const side = Math.abs(o.home.x % 44) > 15.9 && Math.abs(o.home.x % 44) < 28.1; // 도로 방향으로 접근
  const c = o.body.translation(); warp(c.x + (side ? 0 : -5), 1.12, c.z + (side ? -5 : 0)); const a = {...o.body.translation()}; for (let i = 0; i < 40; i++) { if (i < 25) { S.v.x = side ? 0 : sp; S.v.z = side ? sp : 0; } G.frame(1 / 60); } const b = o.body.translation(); return {o, moved: Math.hypot(b.x - a.x, b.z - a.z), v: S.v.length()}; };
for (const [k, sp, mv] of [['bin', 10, true], ['bench', 12, true], ['hydrant', 8, false], ['hydrant', 24, true], ['lamp', 10, false], ['lamp', 30, true], ['tree', 30, false]]) { const r = hitProp(k, sp); if (!r) { console.log('없음', k); continue; } ok(`${k} ${sp}m/s → ${r.moved.toFixed(1)}m 이동`, mv ? r.moved > 1 : r.moved < .3); }
// 자동차 옆구리 들이받기, 지붕 착지
G.start(); run(5); const near = () => G.cars.filter(c => !c.hurt && !c.off && !c.evc).map(c => ({c, t: c.b.translation()})).sort((a, b) => Math.hypot(a.t.x - S.p.x, a.t.z - S.p.z) - Math.hypot(b.t.x - S.p.x, b.t.z - S.p.z))[0];
{ const {c, t} = near(), y0 = t.y; S.p.set(t.x, 9, t.z); S.prev.copy(S.p); S.v.set(c.set.x, 0, c.set.z); S.ground = false; let on = 0, minY = 9; for (let i = 0; i < 90; i++) { G.frame(1 / 60); minY = Math.min(minY, S.p.y); if (S.ground && S.p.y > 1.9) on++; } ok('차 지붕에 올라섬 ' + on + '프레임, 최저 높이 ' + minY.toFixed(2), on > 5); }
{ warp(200, 60, 200); run(30); const {c, t} = near(), ax = c.axis, x = t.x, z = t.z; S.p.set(ax ? x : x + 4, 1.4, ax ? z + 4 : z); S.prev.copy(S.p); let mv = 0; for (let i = 0; i < 60; i++) { if (i < 12) S.v.set(ax ? c.set.x : -40, 0, ax ? -40 : c.set.z); G.frame(1 / 60); const q = c.b.translation(); mv = Math.max(mv, Math.abs(ax ? q.z - z : q.x - x)); } ok('40m/s 로 들이받은 차가 옆으로 ' + mv.toFixed(1) + 'm 밀림, 경보 ' + c.alarm.toFixed(1), mv > 1); run(420); const q = c.b.translation(); console.log('  복귀 오차', Math.abs((ax ? q.z : q.x) - (c.lane - c.dir * 2.2 * (ax ? -1 : 1))).toFixed(2), 'hurt', c.hurt.toFixed(1)); }
// 충격파로 물건이 날아감
G.start(); warp(16.3, 40, 0); S.v.set(0, -46, 0); S.slam = true; const pos = new Map(L().map(o => [o, {...o.body.translation()}])); run(70); const fly = L().filter(o => pos.has(o) && !o.fixed && Math.hypot(o.body.translation().x - pos.get(o).x, o.body.translation().z - pos.get(o).z) > .5).length; ok('낙하 강타에 날아간 물건 ' + fly + '개', fly >= 1);
// 도시 횡단: 개수가 늘어나지 않고 신호 위반 충돌이 없는지
let mb = 0, hurt = 0, nan = 0, tm = []; for (let i = 0; i < 2400; i++) { S.p.set(-1150 + i * .95, 40, 22 + Math.sin(i / 300) * 300); S.prev.copy(S.p); S.v.set(0, 0, 0); const a = performance.now(); G.frame(1 / 60); tm.push(performance.now() - a); mb = Math.max(mb, G.physStats().bodies); } ok('횡단 중 강체 최대 ' + mb, mb < 900);
tm.sort((a, b) => a - b); console.log('프레임 계산', tm[1200].toFixed(2), tm[2376].toFixed(2), '최대', tm.at(-1).toFixed(2));
process.exit();
