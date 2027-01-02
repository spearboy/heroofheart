// 탈것: 오토바이, 차 지붕, 통신. 묶음 이름을 주면 그것만: bike off net
import { G, key } from './env.mjs';
const S = G.S, { ride: R, netMod: N, carsMod: C, cityMod: Y } = G.mods, only = process.argv[2], T = 1 / 60;
G.pause(true);
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; },
  inside = (p) => G.near(p.x, p.z, p.x, p.z).some((q) => q.y1 > p.y - 0.6 && q.y0 < p.y && p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1),
  on = (n) => !only || only === n,
  run = (s, f) => { for (let i = 0; i < s * 60; i++) { G.frame(T); f?.(i); } },
  put = (x, z, y = 0.98) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = true; },
  sp = () => Math.hypot(S.v.x, S.v.z),
  // 번호 i 를 (x, z) 에 yaw 로 놓고 탄다. 둘레의 차는 치운다
  take = (x, z, yaw = 0, i = 0) => { R.off(); S.sink = S.down = S.gasp = 0; S.hp = S.hpMax; const b = R.bikes[i]; b.by = null; b.fall = 0; b.wet = false; b.v.set(0, 0, 0); b.p.set(x, 0, z); b.yaw = yaw; put(x + Math.cos(yaw), z - Math.sin(yaw)); run(0.1); C.clearCars(S.p, 400); key('KeyF'); key('KeyF', false); return b; };
G.setChar(0); G.start(); S.swing = true;
if (on('bike')) {
  ok('세워 둔 오토바이 ' + R.bikes.length + '대, 땅 위', R.bikes.length > 40 && R.bikes.every((b) => Y.land(b.p.x, b.p.z) === 1));
  const h = R.bikes[1]; put(h.p.x + 1, h.p.z); run(0.2); ok('기지 앞 오토바이는 단말과 겹치지 않음', !G.mods.events.atBase() && R.nearBike() === h);
  let b = take(22, 60); ok('F 로 탐', S.ride?.i === 0 && b.by === S);
  key('KeyW'); run(3); ok(`3초 가속 ${sp().toFixed(1)}m/s, 달아나는 차(17)보다 빠름`, sp() > 22 && sp() < 31 && S.ride);
  key('ShiftLeft'); const e = S.energy; run(2); ok(`전력 ${sp().toFixed(1)}m/s, 기력 ${e.toFixed(0)} → ${S.energy.toFixed(0)}`, sp() > 33 && S.energy < e - 20); key('ShiftLeft', false);
  key('KeyW', false); key('KeyS'); run(2.6); ok('브레이크 뒤 후진 ' + (S.v.z).toFixed(1), S.v.z < -2 && S.v.z > -5); key('KeyS', false);
  b = take(22, 60); key('KeyW'); run(1.2); const y0 = S.yaw; key('KeyA'); let lean = 0; run(0.8, () => (lean = Math.max(lean, S.ride?.lean || 0))); key('KeyA', false); key('KeyW', false);
  ok(`왼쪽으로 꺾기 ${(S.yaw - y0).toFixed(2)}rad, 기울기 ${lean.toFixed(2)}`, S.yaw - y0 > 0.6 && lean > 0.35);
  b = take(22, 60); key('KeyW'); run(1.6); key('Space'); run(0.5); const pit = S.ride.pit; key('Space', false); let top = 0; run(1.4, () => (top = Math.max(top, S.p.y))); key('KeyW', false); ok(`앞바퀴 들기 ${pit.toFixed(2)}, 뛰기 ${(top - 0.98).toFixed(2)}m, 다시 땅`, pit > 0.2 && top > 2 && S.ground && S.ride);
  take(22, 60); key('KeyF'); key('KeyF', false); run(0.2); ok('제자리에서 내림', !S.ride && sp() < 1 && S.ground && !R.bikes[0].by);
  // 타고 내리는 동작: 몸이 한 번에 건너뛰지 않고, 바깥쪽 발이 꽁무니를 넘는다. 앞뒤와 오른쪽에서 타도 같다
  { const P = S.p.clone(), me = G.G.me, foot = (X) => me.J['an' + X].getWorldPosition(P).y, slow = [];
    for (const [fx, fz] of [[1, 0], [-1, 0.3], [0, 2], [0.2, -2]]) {
      const b = take(22, 60); G.frame(T); key('KeyF'); key('KeyF', false); run(0.5); put(22 + fx, 60 + fz); run(0.4); b.p.set(22, 0, 60); b.yaw = 0;
      const go = (n) => { const last = me.root.position.clone(), was = last.clone(); let jump = 0, hi = 0, far = 0, i = 0; key('KeyF'); key('KeyF', false); for (; i < 60; i++) { G.frame(T); jump = Math.max(jump, me.root.position.distanceTo(last)); last.copy(me.root.position); hi = Math.max(hi, foot('L'), foot('R')); far = last.distanceTo(was); if (n ? me.seat?.w === 1 : !me.seat) break; } return { jump, hi, t: (i + 1) / 60, far }; };
      const a = go(1), on = S.ride && !me.seat.p.equals(me.root.position); run(0.3); const c = go(0); run(0.2);
      if (!on || S.ride || a.jump > 0.25 || c.jump > 0.15 || a.hi < 1 || c.hi < 1 || a.t < 0.3 || a.t > 0.5 || c.t < 0.3 || c.t > 0.45 || !S.ground) slow.push(`${fx},${fz} 타기 ${a.t.toFixed(2)}초 한 장면 ${a.jump.toFixed(2)}m 발 ${a.hi.toFixed(2)} 내리기 ${c.t.toFixed(2)}초 ${c.jump.toFixed(2)}m 발 ${c.hi.toFixed(2)}`); }
    ok('타고 내리는 동작: 0.3~0.5초에 걸쳐 바깥 다리가 꽁무니를 넘는다' + (slow.length ? '\n  ' + slow.join('\n  ') : ''), !slow.length); }
  // 뛰어내려 줄타기로
  take(22, 60); key('KeyW'); run(3); const v0 = sp(), r = G.mods; key('KeyE'); const v1 = S.v.z; run(0.35); ok(`뛰어내려 줄: 속도 ${v0.toFixed(1)} → ${v1.toFixed(1)}, 줄 ${S.rope.on}`, !S.ride && v1 > v0 * 0.95 && S.rope.on); run(0.6); ok('줄에 매달려 속도 유지 ' + S.v.length().toFixed(1), S.v.length() > 14); key('KeyE', false); key('KeyW', false); G.releaseAll?.();
  // 벽
  b = take(22, 0, Math.PI / 2); key('KeyW'); S.v.x = 24; let crash = 0, hp = S.hp; run(2.5, () => { if (!S.ride && !crash) crash = S.p.x; }); key('KeyW', false); ok(`벽에 세게 부딪혀 튕겨 나감, 체력 ${hp.toFixed(0)} → ${S.hp.toFixed(0)}`, crash && S.hp < hp && S.hp > hp * 0.8 && !inside(S.p));
  run(3); ok('버려진 오토바이가 서 있음', b.v.length() < 0.1 && !G.near(b.p.x, b.p.z, b.p.x, b.p.z).some((q) => q.y1 > 1 && b.p.x > q.x0 && b.p.x < q.x1 && b.p.z > q.z0 && b.p.z < q.z1));
  // 물
  take(22, 60); S.p.set(Y.EDGE + 20, 6, 0); S.prev.copy(S.p); run(2); ok('바다에 빠지면 내려짐, 오토바이는 제자리로', !S.ride); run(5); ok('물에 빠진 오토바이 회수 ' + b.wet, !b.wet && Math.abs(b.p.x - b.home.x) < 0.1);
  // 카르돈
  G.setChar(1); take(22, 60); key('KeyW'); run(1); key('Space'); let fly = 0; run(0.6, () => (fly += +!!S.fly)); key('Space', false); run(0.4, () => (fly += +!!S.fly)); key('KeyW', false); ok('카르돈이 타는 중에는 날지 않음', S.ride && !fly); G.setChar(0);
}
if (on('off')) {
  const t = (n, f) => { take(22, 60); const had = !!S.ride; f(); run(0.1); ok(n + ' 때 내려짐', had && !S.ride && !R.bikes[0].by); };
  t('기절', () => { S.iv = 0; G.mods.combat.hurt(9999, null); }); S.down = 0; S.hp = S.hpMax; run(0.2);
  t('메뉴', () => G.mods.game.toMenu()); G.start(); S.mode = 'play'; S.swing = true;
  t('묶임', () => (S.bound = true)); S.bound = false;
  t('레이드', () => { G.mods.raid.RAID.st = 'fight'; }); G.mods.raid.stopRaid(); G.mods.raid.clearRaid?.(); run(0.1);
  t('술래잡기', () => { N.net.live = true; N.net.host = true; try { G.mods.tag.startTag(); } catch {} G.mode = 'tag'; }); G.mods.tag.stopTag(); G.mode = 'city'; N.net.live = N.net.host = false;
}
if (on('net')) {
  let ts = 1000; const P = N.net.players, m0 = JSON.parse(JSON.stringify(N.pack())), say = (id, o) => N.gotState(id, { ...m0, id, ts: (ts += 50), n: '손님' + id, ...o });
  R.off(); run(0.1); const p = R.bikes[3], at = [p.p.x, 0.98 + p.p.y, p.p.z];
  say(2, { p: at, rd: [3, 0.2, 0, 0.1, 0] }); run(0.3); const s = P.get(2).R.S; ok('다른 사람이 타는 모습', s.ride?.i === 3 && p.by === s);
  { // 다른 사람이 타고 내리는 모습: 몸은 걸음마다 이어지고, 앉을 때까지 오토바이는 세워 둔 자리에 있다
    const q = P.get(2).R, go = (o, sec) => { const last = q.root.position.clone(); let jump = 0, slip = 0, lo = 9, hi = 0; for (let i = 0; i < sec * 20; i++) { say(2, o); for (let k = 0; k < 3; k++) { G.frame(T); jump = Math.max(jump, q.root.position.distanceTo(last)); last.copy(q.root.position); slip = Math.max(slip, Math.hypot(p.p.x - at[0], p.p.z - at[2])); hi = Math.max(hi, q.seat ? Math.max(...['anL', 'anR'].map((n) => q.J[n].getWorldPosition(last.clone()).y - p.p.y)) : 0); } } return { jump, slip, hi }; };
    say(2, { p: at, rd: undefined }); run(0.5); const side = [at[0] + 1, at[1], at[2] - 0.28], seat = [at[0] - 0, at[1], at[2] - 0.28]; p.p.set(at[0], at[1] - 0.98, at[2]); p.yaw = 0; go({ p: side, y: 0, rd: undefined }, 1); const a = go({ p: seat, y: 0, rd: [3, 0, 0, 0, 0] }, 0.8), sat = q.S.ride && q.seat?.w === 1, c = go({ p: side, y: 0, rd: undefined }, 0.8);
    ok(`다른 사람 화면에서도 올라타고 내려선다: 한 장면에 ${a.jump.toFixed(2)}m, ${c.jump.toFixed(2)}m, 발 ${a.hi.toFixed(2)}, ${c.hi.toFixed(2)}, 오토바이 밀림 ${a.slip.toFixed(2)}m`, sat && !q.seat && a.jump < 0.25 && c.jump < 0.25 && a.hi > 0.9 && c.hi > 0.9 && a.slip < 0.1); say(2, { p: at, rd: [3, 0.2, 0, 0.1, 0] }); run(0.6); }
  put(at[0] + 1, at[2]); S.p.y = S.prev.y = at[1]; run(0.1); key('KeyF'); key('KeyF', false); ok('남이 탄 오토바이는 못 탐', !S.ride);
  ok('방장이 늦은 쪽을 거절', R.rideTaken(null, [3, 0, 0, 0, 0]) && !R.rideTaken(s, [3, 0, 0, 0, 0]));
  for (const bad of [5, 'x', [], [1], [999, 0, 0, 0, 0], [-1, 0, 0, 0, 0], [1.5, 0, 0, 0, 0], [3, NaN, 0, 0, 0], [3, 9, 0, 0, 0], [3, '1', 0, 0, 0], { 0: 3 }, null]) { say(2, { p: at, rd: bad }); if (s.ride) ok('이상한 값 무시: ' + JSON.stringify(bad), false); run(1 / 60); }
  ok('이상한 값은 모두 내린 것으로', !s.ride && !p.by && Number.isFinite(p.p.x + p.yaw));
  say(2, { p: at, rd: [3, 0, 0, 0, 0] }); run(0.1); N.drop(2); run(0.1); ok('나간 사람의 오토바이가 풀림', !p.by);
  take(22, 60); R.rideNo(5); ok('다른 번호의 거절은 무시', !!S.ride); R.rideNo(0); ok('거절되면 내림', !S.ride);
  take(22, 60); const o = N.pack(); ok('보내는 값 ' + JSON.stringify(o.rd), R.rideOk(o.rd)); R.off(); ok('내리면 보내지 않음', !N.pack().rd);
}
if (on('roof')) {
  // 달리는 차 지붕: 실려 가는가, 뛰면 차 속도가 한 번만 더해지는가
  R.off(); put(22, 60); G.frame(T); N.net.players.clear(); run(3);
  const pick = (k) => C.cars.filter((c) => !c.off && !c.evc && c.now > 6 && !(c.hurt > 0) && (k == null || c.kind === k)).sort((a, b) => a.b.translation().z - b.b.translation().z)[0],
    car = (k) => { let q; for (let i = 0; i < 40 && !(q = pick(k)); i++) run(1); return q; }, // 모두 신호에 서 있으면 기다린다
    land = (c, h = c.kind === 5 ? 3.4 : 2.4) => { const t = c.b.translation(), v = c.b.linvel(); S.p.set(t.x, t.y + h + 0.98, t.z - 0.3 * Math.sign(v.z)); S.prev.copy(S.p); S.v.set(v.x, -2, v.z); S.ground = false; S.air = 1; },
    rel = (c) => { const t = c.b.translation(), q = c.b.rotation(), y = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), x = S.p.x - t.x, z = S.p.z - t.z; return [x * Math.cos(y) - z * Math.sin(y), x * Math.sin(y) + z * Math.cos(y)]; };
  for (let i = 0; i < 40 && !pick(); i++) run(1); for (const q of C.cars) if (q.plan?.k) { if (G.mods.cityMod.drivable(q.axis, q.lane, (q.plan.U + 22) * q.dir)) q.plan.k = 0; else q.now = 0; } // 이 장면은 곧게 달리는 차로 잰다: 고를 차가 생길 때까지 기다린 뒤, 교차로에서 돌려던 차는 곧장 가게 하고 막다른 길이라 꼭 돌아야 하는 차는 고르지 않게 잠깐 세운다. 돌려고 마주 오는 차를 기다리는 차를 고르면 5초에 15m 를 못 간다(도는 차의 지붕은 drive.mjs 가 본다)
  let c, a, b, move = 0, legs = 0; const from = S.p.clone();
  for (let i = 0; i < 4 && move <= 15; i++) { /* 고른 차가 길이 막혀 서면 다른 차로 다시 잰다 */ if (c) { S.roof = null; put(22, 60); run(2); } c = car(); land(c); run(1); const on = S.roof === c && S.ground, t0 = c.b.translation(); a = rel(c); legs = 0; run(5, () => { legs = Math.max(legs, sp()); }); b = rel(c); const t1 = c.b.translation(); move = Math.hypot(t1.x - t0.x, t1.z - t0.z); if (move > 15 || i === 3) ok('지붕에 내려섬', on); }
  ok(`5초 동안 ${move.toFixed(0)}m 실려 가며 지붕에서 ${Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(2)}m 밀림, 다리 속도 ${legs.toFixed(2)}`, S.roof === c && move > 15 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.4 && legs < 0.6);
  ok('내려섰다고 차가 사고 나지 않음', !(c.hurt > 0));
  for (let i = 0; i < 40 && c.now < 5; i++) run(0.5); const cv = c.b.linvel(), was = `지붕 ${S.roof === c}, 땅 ${S.ground}, 벽 ${!!S.wall}, 체력 ${S.hp.toFixed(0)}, 사고 ${c.hurt.toFixed(1)}`; G.jump(0); run(0.1); ok(`뛰면 차 속도가 한 번 더해짐: 차 ${Math.hypot(cv.x, cv.z).toFixed(1)}, 나 ${sp().toFixed(1)} (${was})`, !S.roof && Math.hypot(cv.x, cv.z) > 4 && Math.abs(sp() - Math.hypot(cv.x, cv.z)) < 1.6);
  for (const [k, n, top] of [[5, '화물차', 2.92], [3, '승합차', 2.1]]) { put(22, 60); run(3); const q = car(k); if (!q) { ok(n + ' 를 만나지 못함', false); continue; } land(q, 4); run(1.6); ok(`${n} 지붕 높이 ${(S.p.y - 0.98 - q.b.translation().y).toFixed(2)}`, S.roof === q && Math.abs(S.p.y - 0.98 - q.b.translation().y - top) < 0.12); S.roof = null; }
  put(22, 60); run(3); G.cam.yaw = -Math.PI / 4; // 마지막 장면은 시작 자리 둘레의 차를 골라 남서쪽(뭍 쪽)으로 비스듬히 걸어 내려온다: 앞 장면의 차를 따라 북쪽으로 옮겨 가면 강 위 다리의 차를 골랐고, 탄 차가 교차로에서 돌면 시점도 같이 돌아 강 쪽으로 걷거나 차의 길이 방향으로 걸어 보닛에 내려서느라 1.5초를 넘겼다
  run(2); c = car(); land(c); run(0.6); key('KeyW'); run(1.5, () => { if (!S.roof && S.ground) key('KeyW', false); }); key('KeyW', false); /* 땅에 닿는 대로 걸음을 멈춘다: 1.5초를 다 걸으면 인도까지 가서 자판기를 타 넘고 차양에 튀어 오르는 자리가 있었다(1초 뒤에도 공중) */ ok('지붕에서 걸어 내려오면 떨어짐', !S.roof); run(1); ok(`땅에 섬, 정상 값 (높이 ${(S.p.y - 0.98).toFixed(2)}, 땅 ${S.ground}, 벽 ${!!S.wall}, 줄 ${S.rope.on}, 전선 ${!!S.rail}, 쓰러짐 ${S.down > 0}, 자리 ${S.p.x.toFixed(0)} ${S.p.z.toFixed(0)})`, S.ground && Number.isFinite(S.p.x + S.v.x));
  // 통신: 남이 탄 차
  const m0 = JSON.parse(JSON.stringify(N.pack())); let ts = 5000; const p = [22 + 2.2, 0.98 + 1.4, 100]; for (let i = 0; i < 40; i++) { N.gotState(2, { ...m0, id: 2, n: '손님', ts: (ts += 50), p: [p[0], p[1], p[2] + i * 0.5], v: [0, 0, 10], rf: [0, 0, 1, 0, 0, 0.3, 0] }); run(0.05); }
  const s = N.net.players.get(2).R.S, g = C.cars.find((q) => q.guest === s), gt = g?.b.translation(); ok(`남이 올라탄 차가 그 밑에서 달림 ${gt && Math.hypot(gt.x - s.p.x, gt.z - s.p.z).toFixed(2)}m`, gt && Math.hypot(gt.x - s.p.x, gt.z - s.p.z) < 1.6 && s.v.length() < 0.1);
  for (const bad of [1, 'x', [1], [0, 0, 1, 0, 0, NaN, 0], [99, 0, 1, 0, 0, 0, 0], [0, 7, 1, 0, 0, 0, 0], [0, 0, 1, 1e6, 0, 0, 0], { length: 7 }]) { N.gotState(2, { ...m0, id: 2, n: '손님', ts: (ts += 50), p, rf: bad }); run(0.03); } run(1); ok('이상한 지붕 값 뒤에도 정상, 차가 풀림', !g?.guest && C.cars.every((q) => q.off || Number.isFinite(q.b.translation().x))); N.drop(2);
}
if (on('toys')) {
  const { toys: X, events: V, peopleMod: P } = G.mods; R.off(); G.cars.forEach((c) => 0);
  // 뜀틀
  const B = Y.BASES[2]; take(B.x - 12, B.z - 15.5); R.bikes[0].p.y = 0.12; key('KeyW'); S.v.z = 14; let top = 0, air = 0; run(1.6, () => { top = Math.max(top, S.p.y - 0.98); air += !S.ground; }); key('KeyW', false); ok(`뜀틀에서 ${top.toFixed(2)}m 까지 오르고 ${(air / 60).toFixed(2)}초 뜸`, S.ride && top > 1.8 && air > 25); R.off();
  // 차양
  let A; for (const L of Y.detailPlans ?? G.plans ?? X.plans()) if ((A = (L || []).find((q) => q[0] === 'awning'))) break;
  put(A[1] + Math.sin(A[4]) * 0.7, A[3] + Math.cos(A[4]) * 0.7, 14); S.ground = false; S.swing = false; let vy = 0; run(1.6, () => (vy = Math.max(vy, S.v.y))); ok('차양에서 튀어 오름 ' + vy.toFixed(1), vy > 9); S.swing = true;
  { const AW = G.mods.cityDetail.detailTypes.awning.slots, tall = () => { for (const i of AW.used) if (Math.abs(AW.src[i * 16 + 12] - A[1]) + Math.abs(AW.src[i * 16 + 14] - A[3]) < 0.01) return AW.src[i * 16 + 5]; return -1; }, yaw0 = G.cam.yaw, fp0 = G.cam.fp;
    put(A[1] + Math.sin(A[4]) * 1.0, A[3] + Math.cos(A[4]) * 1.0); S.swing = false; G.cam.fp = false; G.cam.yaw = A[4]; run(0.6, () => put(A[1] + Math.sin(A[4]) * 1.0, A[3] + Math.cos(A[4]) * 1.0)); const up = tall(); G.cam.fp = true; run(0.6, () => put(A[1] + Math.sin(A[4]) * 1.0, A[3] + Math.cos(A[4]) * 1.0)); const fp = tall(); G.cam.fp = false; G.cam.yaw = A[4] + Math.PI; run(0.6, () => put(A[1] + Math.sin(A[4]) * 6, A[3] + Math.cos(A[4]) * 6)); const out = tall();
    ok(`카메라가 차양 밑에 들면 말려 올라감: 밑에서 세로 크기 ${up}, 1인칭 ${fp}, 길에서 벽을 보면 ${out}`, up === 0 && fp === 1 && out === 1); G.cam.yaw = yaw0; G.cam.fp = fp0; S.swing = true; }
  // 물기둥
  put(22, 100); X.jets().push({ p: S.p.clone().setY(0.1), t: 14 }); let hi = 0; run(3, () => (hi = Math.max(hi, S.p.y))); ok('물기둥이 떠받침 ' + hi.toFixed(1) + 'm', hi > 3.5 && hi < 9); X.jets().length = 0; put(60, 100); run(1);
  // 종
  const b = Y.BELLS[0]; ok('성당 ' + Y.BELLS.length + '곳', Y.BELLS.length > 5); put(b.x + 14, b.z, 27); S.ground = false; run(0.05); S.p.y = S.prev.y = 27; S.v.set(-22, 4, 0); run(0.8); ok('종탑을 들이받으면 울림', b.next > 0 && b.toll < 3); run(3);
  // 자판기
  const v = X.vends[0]; ok('자판기 ' + X.vends.length + '대, 벽에 파묻히지 않음', X.vends.length > 20 && X.vends.every((q) => !Y.near(q.x, q.z, q.x, q.z).some((w) => w.y1 > 2.2 && w.y0 < 1 && q.x > w.x0 - 0.2 && q.x < w.x1 + 0.2 && q.z > w.z0 - 0.2 && q.z < w.z1 + 0.2)));
  put(v.x + Math.sin(v.yaw) * 1.1, v.z + Math.cos(v.yaw) * 1.1, 1.1); S.yaw = v.yaw + Math.PI; S.hp = S.hpMax * 0.5; S.fight = true; S.swing = false; G.cam.yaw = S.yaw; run(0.1); const h0 = S.hp; G.mods.combat.attack(); run(4); ok(`자판기 음료로 회복 ${h0.toFixed(0)} → ${S.hp.toFixed(0)}`, S.hp > h0 + S.hpMax * 0.1); S.fight = false; S.swing = true;
  // 전선
  const W = X.wires; ok('전선 ' + W.length + '가닥', W.length > 30); const w = W[3], at = w.a.clone().addScaledVector(w.d, 3); put(at.x, at.z, at.y + 0.98 + 1.2); S.ground = false; S.v.copy(w.d).multiplyScalar(6); run(0.7); ok('전선에 올라탐', !!S.rail && S.slide); const s0 = S.rail?.s, i0 = S.p.clone(); run(0.5); ok(`미끄러짐 ${(S.rail?.s - s0).toFixed(1)}m, 속도 ${sp().toFixed(1)}`, S.rail ? S.rail.s > s0 + 3 : i0.distanceTo(S.p) > 3);
  if (S.rail) { key('Space'); key('Space', false); run(0.1); ok(`뛰면 속도를 이어 감 ${S.v.length().toFixed(1)}`, !S.rail && S.v.y > 5 && sp() > 8); }
  let bad = 0; for (const q of W.filter((_, i) => i % 19 === 0)) { put(q.a.x + q.d.x * 2, q.a.z + q.d.z * 2, q.a.y + q.d.y * 2 + 1.6); S.ground = false; S.v.set(0, -1, 0); G.railT = S.railT = 0; let t = 0; for (; t < 900 && (t < 40 || S.rail); t++) G.frame(T); if (t >= 900 || !Number.isFinite(S.p.x) || inside(S.p)) bad++; S.rail = null; } ok("전선 열다섯 가닥의 끝까지 가서 벽에 박히지 않음, 문제 " + bad, !bad);
}
process.exit();
