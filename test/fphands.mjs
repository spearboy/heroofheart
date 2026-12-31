// 1인칭 손: 다섯 영웅이 온갖 상황을 잇달아 겪는 동안 손이 튀지 않는지, 화면 안에 보이는지, 조준점을 가리지 않는지. LOG=1 이면 상황마다 값을 찍는다
import { G, key } from './env.mjs';
const S = G.S, V = S.p.constructor, C = G.mods.combat, Q = G.me.root.quaternion.constructor, only = process.argv[2];
const ok = (n, c, d = '') => { console.log(c ? '통과' : '실패', n, d); if (!c) process.exitCode = 1; };
G.pause(true);
const p = new V(), q = new Q(), cq = new Q();
let st = {}, was = {}, name = '', gap = 0;
// 한 프레임 돌리고 카메라 기준 손목 이동(cm), 손목 회전(rad), 화면 자리를 적는다
const run = (n, each) => {
  for (let i = 0; i < n; i++) {
    each?.(i);
    G.frame(1 / 60);
    if (gap) { gap--; was = {}; continue; }
    const cam = G.camera; cam.updateMatrixWorld();
    const o = (st[name] ??= { n: 0, mv: 0, at: 0, rot: 0, see: [0, 0], mid: 0, bad: 0 });
    o.n++;
    ['R', 'L'].forEach((X, j) => {
      const w = G.me.J['wr' + X];
      w.getWorldPosition(p).applyMatrix4(cam.matrixWorldInverse); w.getWorldQuaternion(q).premultiply(cq.copy(cam.quaternion).invert());
      if (!Number.isFinite(p.x + q.w)) o.bad++;
      const u = was[X];
      if (u) { const d = p.distanceTo(u.p) * 100; if (d > o.mv) (o.mv = d), (o.at = `${X}${o.n}`); o.rot = Math.max(o.rot, q.angleTo(u.q)); }
      was[X] = { p: p.clone(), q: q.clone() };
      // 손목이나 손가락 뿌리가 화면 안에 있으면 보이는 것
      let see = 0; // 셋째 점은 손끝. 주먹을 쥐면 손등까지
      for (const y of [0, -0.1, -0.1 - 0.08 * (1 - Math.min(1, G.me.fp?.h?.[j][6].x ?? 1))]) { w.localToWorld(p.set(0, y, 0)).project(cam); if (Math.abs(p.x) < 0.98 && Math.abs(p.y) < 0.98 && p.z < 1) see = 1; if (Math.hypot(p.x * cam.aspect, p.y) < 0.13) o.mid++; }
      o.see[j] += see;
    });
  }
};
const until = (f, m = 300) => { while (!f() && m--) run(1); if (m < 0) console.log('  기다리다 멈춤', name); };
const at = (n, y = 0.98, z = -300, x = 22) => {
  for (const k in G.keys) G.keys[k] = false;
  G.releaseAll(); C.loose(S); G.mods.foes.clearFoes();
  Object.assign(S, { atk: null, cast: null, down: 0, gasp: 0, sink: 0, flin: 0, roll: 0, hp: S.hpMax, iv: 1e9, energy: 100, trick: null, wall: null, fight: false, land: 0, jc: 0, jcOn: false, trig: false, gun: 0, slam: false, heat: 0, hot: 0, tossT: 0, zip: 0, hookT: 0, sk: [0, 0, 0, 0], comboT: 0 });
  S.hook.on = false; S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = y < 2; S.air = S.ground ? 0 : 1; G.cam.yaw = S.yaw = 0; G.cam.pitch = 0.02;
  name = n; gap = 2; // 순간 이동한 프레임은 뺀다
};
const tap = (c) => { key(c); key(c, false); }, CALMLY = /서기|걷기|달리기|모으기|공중|싸울 자세|둘러보기|비행|활공/;
const tour = (ci) => {
  G.setSwing(true); at('서기'); run(20); G.me.in.idle = 3.4; run(160);
  G.setSwing(false); at('걷기'); key('KeyW'); run(120); key('KeyW', false); run(30); G.setSwing(true);
  at('달리기'); run(30); key('KeyW'); run(150); name = '급정지'; key('KeyW', false); key('KeyZ'); run(40); key('KeyZ', false); run(30);
  at('점프 모으기'); run(20); key('Space'); run(70); name = '뛰어오름'; key('Space', false); run(30); name = '공중'; run(60); G.setSwing(ci !== 1); name = '착지'; until(() => S.ground); run(40); G.setSwing(true);
  at('모으며 달리기'); key('KeyW'); run(60); key('Space'); run(60); key('Space', false); run(20); key('KeyW', false);
  G.setSwing(ci !== 1); at('떨어짐', 60); S.v.y = -8; run(70); at('큰 착지', 14); S.v.y = -16; until(() => S.ground); run(50); G.setSwing(true);
  at('싸울 자세'); S.fight = true; run(90); name = '이동하며 싸울 자세'; key('KeyW'); run(60); key('KeyW', false);
  at('평타'); S.fight = true; run(20); for (let i = 0; i < 10; i++) { C.attack(); run(9); C.attack(); run(9); } run(40);
  at('기술'); S.fight = true; run(20); for (let i = 0; i < 4; i++) { S.sk = [0, 0, 0, 0]; C.useSkill(i); until(() => !S.cast); run(20); }
  at('회피'); S.fight = true; run(20); for (const k of ['KeyW', 'KeyS', 'KeyA']) { key(k); run(8); S.dodgeCd = 0; C.dodge(); run(30); key(k, false); run(20); }
  at('맞음'); S.fight = true; run(20); S.hurtYaw = 1; S.flin = 0.32; run(40); S.hurtYaw = -2; S.flin = 0.32; run(40);
  at('헐떡임'); S.gasp = 2.2; run(170);
  at('잡고 던지기'); S.fight = true; run(20); const f = G.mods.foes.spawnFoe(0, 22, -294, 0); f.wake = false; C.throwHook(); run(60); key('KeyW'); run(60); key('KeyW', false); if (S.hold) { C.throwHook(); run(70); C.letFly(); run(90); }
  at('헛던지기'); S.fight = true; run(20); C.throwHook(); run(70);
  at('둘러보기'); run(60); for (let i = 0; i < 6; i++) { run(5, () => { G.cam.yaw += i % 2 ? 0.22 : -0.22; G.cam.pitch += i % 2 ? 0.04 : -0.04; }); run(25); }
  at('곡예', 60); S.v.set(0, 9, 8); run(5); for (const k of ['KeyQ', 'KeyF', 'KeyC']) { S.v.y = 9; S.p.y = 60; G.trick(k); run(80); }
  at('벽 달리기', 20, -13, 14.6); run(4); S.v.set(-3, 2, 14); key('KeyW'); let k = 0; while (!S.wall && k++ < 40) run(1); const wall = !!S.wall; run(35); name = '벽 차기'; if (S.wall) G.jump(0); run(40); key('KeyW', false);
  at('공중 급정지', 60); run(4); S.v.set(0, -4, 24); key('KeyZ'); run(60); key('KeyZ', false); run(40);
  if (ci === 1) {
    at('비행', 40); run(40); key('KeyW'); run(80); key('ShiftLeft'); run(60); key('ShiftLeft', false); key('KeyA'); run(40); key('KeyA', false);
    name = '기관포'; S.trig = true; run(50); S.trig = false; run(30); name = '과열'; S.heat = 0.995; run(90); at('내리찍기', 40); run(10); S.cd = 0; G.skill(); run(20); until(() => S.ground); run(60);
  } else {
    at('줄타기', 60); S.v.set(0, -4, 14); key('KeyW'); let ropes = 0; for (let i = 0; i < 6; i++) { run(12); G.grab(0); ropes += S.rope.on; run(55); if (i % 3 === 1) { key('ShiftLeft'); run(20); key('ShiftLeft', false); } if (i % 3 === 2) { G.grab(2); run(30); } G.releaseAll(); run(18); if (S.p.y < 25) { S.p.y = 70; S.prev.copy(S.p); gap = 2; } }
    name = '가속 줄'; S.p.set(22, 60, -300); S.prev.copy(S.p); S.v.set(0, -4, 14); gap = 2; run(6); S.zipCd = 0; S.jumped = true; tap('Space'); run(50); key('KeyW', false);
    if (!ropes) ok(`${G.CHARS[ci].name} 줄을 걸 곳`, false);
    if (ci === 2) { at('활공', 80); run(20); S.v.set(0, -6, 18); S.jumped = true; key('Space'); run(120); key('Space', false); run(30); }
  }
  return wall || ci === 1; // 카르돈은 벽을 달리지 않고 난다
};
G.cam.fp = true;
for (const ci of only ? [+only] : [0, 1, 2, 3, 4]) {
  G.setChar(ci); G.start(); G.setView(true); G.camera.aspect = 16 / 9; st = {}; gap = 2;
  const wall = tour(ci), L = Object.entries(st), n = G.CHARS[ci].name, hard = /평타|기술|던지기|줄|급정지|과열|내리찍기/, top = (f, k) => L.filter(([a]) => f(a)).reduce((m, [a, o]) => (o[k] > m[0] ? [o[k], a, o.at] : m), [0]);
  if (process.env.LOG) for (const [a, o] of L) console.log('  ', a, `이동 ${o.mv.toFixed(1)}cm(${o.at}/${o.n}) 회전 ${o.rot.toFixed(2)} 보임 ${o.see.map((x) => ((x / o.n) * 100) | 0)}% 가림 ${o.mid}`);
  const a = top((x) => !hard.test(x), 'mv'), b = top((x) => hard.test(x), 'mv'), r = top(() => 1, 'rot'), hid = L.filter(([x, o]) => CALMLY.test(x) && Math.min(...o.see) < o.n * 0.97).map(([x]) => x), mid = L.filter(([x, o]) => CALMLY.test(x) && o.mid).map(([x]) => x);
  ok(`${n} 손이 튀지 않음`, a[0] < 6 && b[0] < 14 && r[0] < 0.75 && !L.some(([, o]) => o.bad), `한 프레임 최대: 이동 ${a[0].toFixed(1)}cm(${a[1]}), 싸움과 줄 ${b[0].toFixed(1)}cm(${b[1]}), 손목 회전 ${(r[0] * 57.3).toFixed(0)}도(${r[1]})`);
  ok(`${n} 손이 보이고 조준점은 비어 있음`, !hid.length && !mid.length && wall, [hid.length && '안 보임: ' + hid, mid.length && '가림: ' + mid, !wall && '벽 달리기를 못 함'].filter(Boolean).join(' / '));
}
// 화면비가 달라도 두 손이 보이고 조준점을 가리지 않는다
for (const [n, a] of [['21:9', 21 / 9], ['4:3', 4 / 3]]) {
  const bad = [];
  for (const ci of [0, 1, 2, 3, 4]) {
    G.setChar(ci); G.start(); G.setView(true); G.camera.aspect = a; st = {};
    G.setSwing(true); at('자리 잡기'); run(90); at('서기'); run(200); at('달리기'); key('KeyW'); run(120); at('싸울 자세'); S.fight = true; run(60); at('공중', 60); run(50);
    for (const [x, o] of Object.entries(st)) if (x !== '자리 잡기' && (Math.min(...o.see) < o.n * 0.95 || o.mid)) bad.push(`${G.CHARS[ci].name} ${x}${o.mid ? ' 가림 ' + o.mid : ''}`);
  }
  ok(`${n} 화면에서도 두 손이 보이고 조준점은 비어 있음`, !bad.length, bad.join(', '));
}
// 3인칭으로 돌아가면 어깨가 제자리로 오고 1인칭의 팔 비틀림이 남지 않는다
G.setView(false); G.frame(1 / 60); ok('3인칭으로 돌아가면 팔이 제자리', ['L', 'R'].every((X) => Math.abs(G.me.J['el' + X].rotation.y) + Math.abs(G.me.J['el' + X].rotation.z) < 0.01 && Math.abs(Math.abs(G.me.J['cl' + X].position.x) - 0.06) < 1e-6 && G.me.fpw[X] === 0));
process.exit(process.exitCode);
