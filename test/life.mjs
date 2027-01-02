// 시간과 계절, 시민 일과, 바다, 치안, 테러, 차량 탈취. 묶음 이름을 주면 그것만: time sea law jack
import { G, key } from './env.mjs';
const S = G.S, { events: V, foes: F, stats: X, time: T, carsMod: K, cityMod: C } = G.mods, only = process.argv[2];
G.pause(true);
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; },
  run = (s) => { for (let i = 0; i < s * 60; i++) G.frame(1 / 60); },
  put = (x, z, y = 0.98) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = true; },
  on = (n) => !only || only === n;
G.setChar(0); G.start(); X.wipe();
if (on('time')) {
  ok('시작은 4월 1일 오후 8시: ' + T.label(), T.month() === 4 && T.day() === 0 && T.hour() === 20);
  const h = T.T.h; run(12); ok('현실 2분 = 1시간 ' + ((T.T.h - h) * 10).toFixed(3), Math.abs((T.T.h - h) * 10 - 1) < 0.01);
  const seen = {}; for (let m = 0; m < 12; m++) { T.T.h = m * 72 + 12; const s = T.season(); seen[s] ??= new Set(); for (let i = 0; i < 60; i++) { T.rollWeather(); seen[s].add(T.T.wx); } }
  console.log(Object.entries(seen).map(([s, w]) => s + ':' + [...w].join(',')).join(' '));
  const out = (hh) => { T.T.h = hh; T.T.wx = 'clear'; T.T.until = hh + 9; T.T.rain = 0; let n = 0; for (const p of G.crowd) n += G.mods.peopleMod.outside(p); return n; };
  const d = out(8.5), n = out(27); ok(`거리 인원 기대값 낮 ${d.toFixed(0)} 새벽 ${n.toFixed(0)}`, n < d * 0.45);
  X.load();
}
if (on('sea')) {
  X.derive(true); put(C.EDGE - 3, 57.75, 6); S.ground = false; S.v.set(16, 6, 0); const hp = S.hp; let dark = 0, gasp = 0;
  for (let i = 0; i < 360; i++) { G.frame(1 / 60); dark = Math.max(dark, G.dark()); gasp = Math.max(gasp, S.gasp); }
  ok(`바다: 체력 ${hp} → ${S.hp.toFixed(0)}, 어두움 ${dark.toFixed(2)}, 헐떡임 ${gasp.toFixed(1)}초`, S.hp < hp * 0.85 && dark > 0.9 && gasp > 3 && Math.abs(S.p.x) < C.EDGE && S.p.y < 1.2);
  run(1); const x = S.p.x; ok('육지 위', !G.near(x, S.p.z, x, S.p.z).some((b) => x > b.x0 && x < b.x1 && S.p.z > b.z0 && S.p.z < b.z1 && b.y1 > 1));
  X.derive(true); S.iv = 0; S.gasp = 0; G.mods.combat.hurt(999, null); run(1); const g = G.G, d0 = [!!g.cine, g.grey > 0.8, S.down > 0]; run(2.3); const d1 = g.dark > 0.9; run(3.5); ok('쓰러지는 연출: 카메라가 떠나고 색이 빠졌다가, 검은 화면을 지나 모두 제자리로', d0.join() === 'true,true,true' && d1 && !g.cine && g.grey < 0.1 && !g.dark, `${d0} ${d1} ${g.grey.toFixed(2)}`); const b = V.nearestBase(S.p); ok('쓰러지면 기지에서 회복 ' + S.hp.toFixed(0), S.hp > 0 && Math.hypot(b.x - S.p.x, b.z - S.p.z) < 14 && S.down === 0);
}
// 지원병까지 모두 쓰러뜨린다
const clean = (e, s) => { for (let i = 0; i < s * 60 && V.EV.includes(e); i++) { if (i % 20 === 0) for (const f of F.foes) if (f.ev === e.id && F.alive(f)) F.harm(f, 9999, 1, 3, 1, 1, 0.3); G.frame(1 / 60); } };
if (on('law')) {
  ok('구역마다 기지 하나', C.BASES.length === 16 && new Set(C.BASES.map((b) => b.zone)).size === 16);
  const b = C.BASES[3]; put(b.x, b.z - 0 + 9.4 + 1.6); run(0.6); ok('기지 단말 앞', V.atBase() === b);
  const z = C.zoneAt(S.p.x, S.p.z), p = S.p.clone(); p.x += 60; let e = V.begin('terror', p, z);
  const n0 = V.law[z]; e.T = 2; run(3); ok(`테러 방치: 치안 ${n0} → ${V.law[z]}`, V.law[z] === n0 - 12 && !V.EV.length);
  e = V.begin('terror', S.p.clone().setX(S.p.x + 8), z); run(0.5); const L = F.foes.filter((f) => f.ev === e.id && F.alive(f)); X.derive(true); let got = 0;
  for (let i = 0; i < 600; i++) { G.frame(1 / 60); got = Math.max(got, S.hpMax - S.hp); if (S.down > 0) break; }
  ok(`적 ${L.length}명이 공격해 체력 -${got.toFixed(0)}`, L.length >= 3 && got > 5);
  const xp = X.me().xp + X.me().lv * 1000; clean(e, 1.5); ok('첫 무리를 줄이면 지원병이 옴', F.foes.some((f) => f.ev === e.id && !L.includes(f)) || F.foes.filter((f) => f.ev === e.id).length > L.length || e.wv < 2); clean(e, 14); ok('모두 쓰러뜨리면 해결, 경험치', !V.EV.length && X.me().xp + X.me().lv * 1000 > xp);
  run(5); V.law.fill(8); X.derive(true); S.gasp = S.down = 0; put(11.5, -9); let th = 0; for (let i = 0; i < 2400 && !th; i++) { if (i % 300 === 0) { S.hp = S.hpMax; const q = G.crowd.find((c) => !c.r.gentle && !c.parcel && c.st === 'walk'); put(q.p.x + 5, q.p.z); } G.frame(1 / 60); th += G.crowd.some((q) => q.thrown); } ok('치안이 낮으면 돌을 던짐', th > 0); V.law.fill(70);
}
if (on('jack')) {
  let e; put(57.75, 57.75); e = V.begin('jack', S.p.clone(), C.zoneAt(57, 57)); const c = K.evCar(); let far = 0, px = null, in_ = 0;
  for (let i = 0; i < 1500; i++) { G.frame(1 / 60); const t = c.b.translation(); if (px) far += Math.hypot(t.x - px.x, t.z - px.z); px = { x: t.x, z: t.z }; if (G.near(t.x, t.z, t.x, t.z).some((b) => t.x > b.x0 && t.x < b.x1 && t.z > b.z0 && t.z < b.z1 && b.y1 > 2)) in_++; }
  ok(`탈취 차량 25초 주행 ${far.toFixed(0)}m, 건물 안 ${in_}, 사고 ${c.hurt.toFixed(1)}`, far > 180 && !in_);
  const t = c.b.translation(); X.derive(true); put(t.x + 6, t.z + 6); S.swing = false; S.fight = true; G.cam.yaw = Math.atan2(t.x - S.p.x, t.z - S.p.z); G.mods.combat.throwHook(); run(0.4); ok('사슬이 차를 잡음', S.tug === 1);
  let i = 0; for (; i < 1200 && e.st === 'run'; i++) { S.hp = S.hpMax; if (i % 9 === 0) V.yank(); G.frame(1 / 60); } ok(`초당 6.7회 연타로 ${(i / 60).toFixed(1)}초 만에 멈춤`, e.st === 'fight'); const fs = F.foes.filter((f) => f.ev === e.id && F.alive(f)); ok('일당이 내림 ' + fs.length, fs.length >= 3);
  run(2); const v = c.b.linvel(); ok('차가 서 있음 ' + Math.hypot(v.x, v.z).toFixed(1), Math.hypot(v.x, v.z) < 1); clean(e, 14); run(0.5); ok('해결 후 차량 회수', !V.EV.length && !c.ev);
}
process.exit();
