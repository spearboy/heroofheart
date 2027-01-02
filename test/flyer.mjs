// 날아다니는 영웅(카르돈): 이륙, 정지 비행, 순항, 가속, 착지, 기관포, 유도탄, 다른 화면에 보이는 모습
import { E, G, key } from './env.mjs';
const S = G.S, M = G.mods, F = 1 / 60, ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
const run = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); S.hp = S.hpMax; G.frame(F); } }, off = () => { for (const k in G.keys) G.keys[k] = false; };
const put = (y, sky) => { S.p.set(22, y, -300); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = !sky; S.air = sky ? 1 : 0; S.energy = 100; S.heat = S.hot = 0; G.cam.yaw = S.yaw = 0; G.cam.pitch = 0.12; };
G.pause(true); G.setChar(1); G.start(); M.foes.clearFoes(); put(0.98); run(20);
ok('땅에서는 추진기가 꺼져 있다', !S.fly && S.ground);
G.jump(0); run(120); const y = S.p.y; run(120);
ok(`뛰어오르면 그 자리에 떠 있다: 높이 ${y.toFixed(1)}m, 2초 동안 ${Math.abs(S.p.y - y).toFixed(2)}m 흔들림`, S.fly && y > 1.6 && Math.abs(S.p.y - y) < 0.6 && S.v.length() < 1);
G.grab(0); ok('줄은 걸리지 않는다', !S.rope.on);
key('Space'); run(60); key('Space', false); ok(`스페이스로 상승 ${(S.p.y - y).toFixed(1)}m`, S.p.y > y + 8);
const y1 = S.p.y; key('KeyW'); run(120); ok(`순항 ${S.v.length().toFixed(1)}m/s, 높이 유지 ${(S.p.y - y1).toFixed(1)}m`, S.v.length() > 20 && S.v.length() < 25 && Math.abs(S.p.y - y1) < 7);
G.cam.pitch = -0.7; const y2 = S.p.y; run(60); ok(`위를 보면 올라간다 ${(S.p.y - y2).toFixed(1)}m`, S.p.y > y2 + 6); G.cam.pitch = 0.12;
const e = S.energy; key('ShiftLeft'); run(60); ok(`가속 ${S.v.length().toFixed(1)}m/s, 기력 ${e.toFixed(0)}→${S.energy.toFixed(0)}`, S.boost && S.v.length() > 42 && S.energy < e - 10);
{ const L = globalThis.__fx.fx.live(6).map((q) => q.p.distanceTo(S.p)), far = Math.max(...L); ok(`가속 중 손발의 빛 궤적은 몸 뒤 ${far.toFixed(1)}m 에서 끝난다(조각 ${L.length}개)`, L.length > 8 && far > 1.5 && far < 6); }
{ let n = 0; while (S.boost && n++ < 1500) run(1); run(60); /* 정해진 400프레임 뒤에 재면 가는 길에 빛 구슬(기력 +30)을 하나 먹었을 때 아직 가속 중(53.2m/s)이었다. 가속이 꺼진 때부터 1초 뒤를 잰다(기력이 15로 다시 차 가속이 켜지기 전) */ ok(`기력이 다하면 순항으로 돌아온다 ${S.v.length().toFixed(1)}m/s (가속 ${n}프레임 더)`, n < 1500 && !S.boost && S.v.length() < 40); } off();
for (let i = 0; i < 40; i++) { put(200, true); G.cam.pitch = -1; key('KeyW'); key('Space'); run(8); } S.p.y = 232; run(120); ok(`지붕 높이 한계 ${S.p.y.toFixed(0)}m`, S.p.y < 236); off();
put(9, true); key('KeyC'); run(140); off(); ok('C 로 내려와 선다', S.ground && !S.fly && S.p.y < 1.2);
// 사격: 화면 가운데의 적만 맞고 벽 뒤는 맞지 않는다
const aim = (p) => { const c = G.camera.position; G.cam.yaw = Math.atan2(p.x - c.x, p.z - c.z); G.cam.pitch = -Math.atan2(p.y + 1 - c.y, Math.hypot(p.x - c.x, p.z - c.z)); };
put(9, true); const a = M.foes.spawnFoe(2, 22, -272, Math.PI), b = M.foes.spawnFoe(2, 34, -272, Math.PI); for (const f of [a, b]) f.st = 'guard'; run(40, () => aim(a.p)); const [ha, hb] = [a.hp, b.hp];
S.trig = true; run(45, () => aim(a.p)); S.trig = false; ok(`기관포 ${ha.toFixed(0)}→${a.hp.toFixed(0)}, 옆 적 ${hb.toFixed(0)}→${b.hp.toFixed(0)}`, a.hp < ha - 10 && b.hp === hb && S.gun > 0);
{ const w = G.near(22, -300, 60, -250).find((q) => q.y1 > 20 && q.y0 < 1); M.foes.clearFoes(); const c = M.foes.spawnFoe(2, (w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2, 0); c.st = 'guard'; const h = c.hp; S.energy = 100; S.trig = true; run(30, () => aim(c.p)); S.trig = false; ok('건물 안쪽의 적은 맞지 않는다', c.hp === h); }
M.foes.clearFoes(); put(9, true); const T = [-3, 0, 3].map((x) => M.foes.spawnFoe(2, 22 + x, -270, Math.PI)); for (const f of T) f.st = 'guard'; const h0 = T.map((f) => f.hp); run(30, () => aim(T[1].p)); const n = S.mslN; M.flyer.volley(); M.flyer.volley();
run(150); ok(`유도탄 여섯 발이 셋을 나눠 때린다 ${T.map((f, i) => `${h0[i].toFixed(0)}→${f.hp.toFixed(0)}`).join(', ')}`, S.mslN === n + 1 && T.every((f, i) => f.hp < h0[i]) && S.mcd > 2);
S.energy = 0; S.trig = true; run(3); ok('기력이 없으면 쏘지 못한다', !S.trig && !(S.gunT > 0)); S.trig = false;
// 고유 스킬은 비행 중에도 내리꽂는다
M.foes.clearFoes(); put(30, true); run(20); S.cd = 0; G.skill(); run(4); ok('낙하 강타로 추진기를 끄고 떨어진다', S.slam && !S.fly && S.v.y < -30); run(80); ok('착지', S.ground && !S.slam);
// 다른 화면
put(20, true); run(20); key('KeyW'); S.trig = true; S.energy = 100; run(20); S.mcd = 0; M.flyer.volley(); const m = JSON.parse(JSON.stringify({ ...M.netMod.pack(), id: 2 })); S.trig = false; off(); m.mn = 0; M.netMod.gotState(2, m); const q = M.netMod.net.players.get(2); run(10, () => { M.netMod.gotState(2, { ...m, ts: ++m.ts }); });
ok('다른 화면에도 비행과 사격이 보인다', q.R.S.fly && q.R.S.gun > 0 && q.R.jets?.some((o) => o.visible) && q.R.shots > 0); M.netMod.gotState(2, { ...m, mn: 1, ts: ++m.ts }); run(30); ok('다른 화면의 유도탄은 피해를 주지 않는다', q.R.mslN === 1); M.netMod.drop?.(2);
// 엔진 과열: 20초 떠 있으면 꺼지고 10초 동안 날 수 없다. 그 전에 내려서면 식는다
const until = (f, max) => { let i = 0; while (!f() && i < max) { run(1); i++; } return i * F; };
for (const fast of [0, 1]) { M.foes.clearFoes(); off(); put(200, true); if (fast) { key('KeyW'); key('ShiftLeft'); } const t = until(() => S.hot > 0, 1500); off(); ok(`${fast ? '가속하며' : '떠서'} ${t.toFixed(1)}초 뒤 과열`, t > 19 && t < 21); }
{ put(200, true); S.heat = 0.999; run(20); const t0 = S.hot, tip = E('heatt').textContent; S.hp = S.hpMax; const hp = S.hp; let i = 0; for (; i < 600 && !S.ground; i++) { key('Space'); key('Space', false); G.frame(F); } ok(`과열되면 떨어진다 ${(i * F).toFixed(1)}초, 체력 ${hp.toFixed(0)}→${S.hp.toFixed(0)}, 추진기 ${G.me.jetK.toFixed(2)}, 표시 ${tip}`, t0 > 9 && tip === '과열 10' && !E('heat').hidden && S.ground && !S.fly && S.hp === hp && G.me.jetK < 0.1);
  M.foes.clearFoes(); const f = M.foes.spawnFoe(2, S.p.x, S.p.z + 14, Math.PI); f.st = 'guard'; run(30, () => aim(f.p)); const h = f.hp, mn = S.mslN; S.trig = true; run(30, () => aim(f.p)); S.trig = false; S.mcd = 0; M.flyer.volley(); const gun = f.hp < h && S.mslN > mn; M.foes.clearFoes();
  S.jumped = false; G.jump(0); run(40); const hop = !S.fly && S.hot > 0; const rest = until(() => !(S.hot > 0), 700); run(60); const zero = S.heat; G.jump(0); run(30); ok(`과열 중 기관포와 유도탄은 되고 뛰어도 날지 못하며, 열 ${zero.toFixed(2)}에서 다시 난다`, gun && hop && rest > 0 && zero < 0.05 && S.fly); }
{ put(34, true); S.hot = 10; let hang = 0; for (let i = 0; i < 6; i++) { key('KeyZ'); run(15, () => { hang += S.brake > 0; }); key('KeyZ', false); run(5); } ok(`과열 중에는 Z 를 되풀이해도 매달리지 못한다 ${S.p.y.toFixed(1)}m`, !hang && S.p.y < 3); }
{ put(200, true); run(30); S.heat = 0.8; G.setMode?.(1); S.swing = false; run(60); const drop = S.heat; S.swing = true; S.fight = false; put(0.98); run(2); S.heat = 0.8; run(24); const wait = S.heat; const t = until(() => S.heat === 0, 600); ok(`떨어지는 동안은 식지 않고(${drop.toFixed(2)}), 내려서면 ${(t + 0.43).toFixed(1)}초에 다 식는다`, Math.abs(drop - 0.8) < 0.01 && wait > 0.79 && t > 3 && t < 5); }
{ put(200, true); S.heat = 0.5; key('KeyZ'); run(90); ok('급정지로 떠 있어도 열이 찬다', S.fly && S.heat > 0.55); S.heat = 0.999; run(30); ok('급정지 중 과열되면 떨어진다', S.hot > 0 && S.v.y < -3 && !(S.brake > 0)); off(); run(5);
  const m = JSON.parse(JSON.stringify({ ...M.netMod.pack(), id: 2 })); M.netMod.gotState(2, m); const q = M.netMod.net.players.get(2); run(60, () => M.netMod.gotState(2, { ...m, hot: 9, ts: ++m.ts })); const seen = m.hot > 8 && q.R.S.hot > 8 && q.R.hot && !q.R.jets.some((o) => o.visible); M.netMod.gotState(2, { ...m, hot: 1e9, ts: ++m.ts }); const cap = q.R.S.hot <= 10; M.netMod.gotState(2, { ...m, hot: 'x', ts: ++m.ts }); ok('다른 화면에도 과열이 보이고 잘못된 값은 거른다', seen && cap && q.R.S.hot === 0); M.netMod.drop?.(2);
  G.start(); const a = S.hot + S.heat; S.heat = S.hot = 5; G.setChar(1); ok('시작과 영웅 변경에서 열이 0', a === 0 && S.hot + S.heat === 0); }
{ const X = globalThis.__fx.fx, hit = (sp) => { off(); put(24, true); run(30); X.clearFx(); for (let n = 0; n < 240; n++) { S.v.set(sp, 0, 0); run(1); if (S.v.x < sp * 0.5) break; } run(1); return [X.live(3).filter((q) => q.size > 0.095).length, X.live(1).length, S.p.x]; }, lo = hit(10), hi = hit(34);
  ok(`벽을 느리게 스치면(초속 10m, x ${lo[2].toFixed(1)}) 파편 없이 불꽃 ${lo[1]}개뿐이고, 세게 박으면(초속 34m) 파편 ${hi[0]}개가 튄다`, !lo[0] && lo[1] > 3 && hi[0] > 3); }
{ const X = globalThis.__fx.fx; off(); put(0.98); run(60); X.clearFx(); key('KeyW'); key('ShiftLeft'); G.jump(0); let top = 0, went = 0; run(60, () => { top = Math.max(top, X.live(-1).length); went ||= S.fly && S.boost; }); off(); ok(`달리다 뛰어 곧바로 가속하며 날면 점화의 고리 하나만 난다: ${top}개`, went && top === 1); }
ok('값이 모두 정상', [S.p, S.v].every((v) => Number.isFinite(v.x + v.y + v.z)) && Object.values(G.me.J).every((o) => Number.isFinite(o.rotation.x)));
process.exit(process.exitCode);
