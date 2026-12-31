// 날아다니는 영웅(카르돈): 이륙, 정지 비행, 순항, 가속, 착지, 기관포, 유도탄, 다른 화면에 보이는 모습
import { G, key } from './env.mjs';
const S = G.S, M = G.mods, F = 1 / 60, ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
const run = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); S.hp = S.hpMax; G.frame(F); } }, off = () => { for (const k in G.keys) G.keys[k] = false; };
const put = (y, sky) => { S.p.set(22, y, -300); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = !sky; S.air = sky ? 1 : 0; S.energy = 100; G.cam.yaw = S.yaw = 0; G.cam.pitch = 0.12; };
G.pause(true); G.setChar(1); G.start(); M.foes.clearFoes(); put(0.98); run(20);
ok('땅에서는 추진기가 꺼져 있다', !S.fly && S.ground);
G.jump(0); run(120); const y = S.p.y; run(120);
ok(`뛰어오르면 그 자리에 떠 있다: 높이 ${y.toFixed(1)}m, 2초 동안 ${Math.abs(S.p.y - y).toFixed(2)}m 흔들림`, S.fly && y > 1.6 && Math.abs(S.p.y - y) < 0.6 && S.v.length() < 1);
G.grab(0); ok('줄은 걸리지 않는다', !S.rope.on);
key('Space'); run(60); key('Space', false); ok(`스페이스로 상승 ${(S.p.y - y).toFixed(1)}m`, S.p.y > y + 8);
const y1 = S.p.y; key('KeyW'); run(120); ok(`순항 ${S.v.length().toFixed(1)}m/s, 높이 유지 ${(S.p.y - y1).toFixed(1)}m`, S.v.length() > 20 && S.v.length() < 25 && Math.abs(S.p.y - y1) < 7);
G.cam.pitch = -0.7; const y2 = S.p.y; run(60); ok(`위를 보면 올라간다 ${(S.p.y - y2).toFixed(1)}m`, S.p.y > y2 + 6); G.cam.pitch = 0.12;
const e = S.energy; key('ShiftLeft'); run(60); ok(`가속 ${S.v.length().toFixed(1)}m/s, 기력 ${e.toFixed(0)}→${S.energy.toFixed(0)}`, S.boost && S.v.length() > 42 && S.energy < e - 10);
run(400); ok(`기력이 다하면 순항으로 돌아온다 ${S.v.length().toFixed(1)}m/s`, S.v.length() < 40); off();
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
ok('값이 모두 정상', [S.p, S.v].every((v) => Number.isFinite(v.x + v.y + v.z)) && Object.values(G.me.J).every((o) => Number.isFinite(o.rotation.x)));
process.exit(process.exitCode);
