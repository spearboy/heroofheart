// 발 고정과 관절 연속성 점검
import { G, key, render, save, THREE, createCanvas } from './env.mjs';
const S = G.S, F = 1 / 60, P = G.mods.cityMod.PITCH;
G.pause(true);
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
const off = () => { for (const k of ['KeyW', 'KeyA', 'KeyD', 'KeyS', 'Space', 'ShiftLeft']) key(k, false); };
const W = 260, H = 300, sh = createCanvas(W * 9, H * 5), g = sh.getContext('2d');
const shot = (c, i, a = 1.57) => { if (!process.env.IMG) return; const R = G.me, cam = new THREE.PerspectiveCamera(36, W / H, 0.05, 50), p = S.p; a += S.yaw; cam.position.set(p.x + Math.sin(a) * 3.7, p.y + 0.3, p.z + Math.cos(a) * 3.7); cam.lookAt(p.x, p.y - 0.05, p.z); g.drawImage(render([R.root, R.scarf], cam, W, H), i * W, c * H); };
const ball = (X) => G.me.J['to' + X].getWorldPosition(new THREE.Vector3());
let prev = null, pv = null, worst = [], n0 = 0;
const track = (tag) => { // 관절 각속도가 한 프레임에 튀는 정도
  const q = {}; for (const n in G.me.J) q[n] = G.me.J[n].quaternion.clone();
  if (prev) { const w = {}; for (const n in q) { w[n] = q[n].angleTo(prev[n]) / F; if (pv) worst.push([Math.abs(w[n] - pv[n]), tag + ' ' + n, w[n]]); if (!Number.isFinite(w[n])) n0++; } pv = w; } prev = q;
};
const put = (yaw = 0) => { S.p.set(P / 2, 0.98, -P * 2); S.prev.copy(S.p); S.v.set(0, 0, 0); S.yaw = G.cam.yaw = yaw; S.ground = true; S.air = 0; S.land = 0; S.trick = null; prev = pv = null; };
const ms = [];
// 달리는 길이 찻길이라 지나가던 차에 받히면 발이 밀려 실패한다. 차는 traffic, life 검사가 따로 본다
for (const c of G.cars) { c.off = true; c.nap = 1e9; c.b.setEnabled(false); }
for (let c = 0; c < 5; c++) {
  G.setChar(c); G.start(); off(); const nm = G.CHARS[c].name;
  for (const [mode, tag] of [[false, '걷기'], [true, '달리기']]) {
    G.setSwing(mode); put(); for (let i = 0; i < 20; i++) G.frame(F); key('KeyW'); prev = pv = null;
    let slip = 0, dist = 0, sw = 0, last = {}, was = {};
    for (let i = 0; i < 150; i++) {
      const a = performance.now(); G.frame(F); track(nm + tag); if (mode && c === 0 && [2, 5, 9].includes(i)) shot(c, 0);
      if (i > 60) { dist += Math.hypot(S.v.x, S.v.z) * F; for (const X of 'LR') { const o = G.me.ft?.[X], b = ball(X), pl = o?.s === 'plant'; if (pl && was[X] && o.pit < 0.9) { slip += Math.hypot(b.x - last[X].x, b.z - last[X].z); n0 += 0; sw++; } was[X] = pl; last[X] = b; } }
      if (mode && i >= 100 && i < 116 && i % 4 === 0) shot(c, 1 + (i - 100) / 4);
    }
    const r = slip / Math.max(1, sw) / F / Math.hypot(S.v.x, S.v.z);
    ok(`${nm} ${tag} ${Math.hypot(S.v.x, S.v.z).toFixed(1)}m/s: 디딘 발 미끄러짐 ${(r * 100).toFixed(1)}% (${sw}프레임)`, sw > 14 && r < 0.1);
    if (mode) { off(); for (let i = 0; i < 14; i++) { G.frame(F); track(nm + '제동'); if (i === 6) shot(c, 5); } key('KeyW'); for (let i = 0; i < 50; i++) { G.frame(F); track(nm + '출발'); if (i === 5) shot(c, 6); } key('KeyW', false); key('KeyA'); for (let i = 0; i < 40; i++) { G.frame(F); track(nm + '방향 전환'); if (i === 8) shot(c, 7, 0); } off(); }
    off(); for (let i = 0; i < 90; i++) { G.frame(F); track(nm + '정지'); }
    const a = ball('L'), b = ball('R'); for (let i = 0; i < 40; i++) { G.frame(F); track(nm + '정지'); }
    const mvd = Math.max(a.distanceTo(ball('L')), b.distanceTo(ball('R')));
    ok(`${nm} ${tag} 뒤 서 있는 발 흔들림 ${(mvd * 100).toFixed(1)}cm`, mvd < 0.05);
  }
  for (let i = 0; i < 240; i++) { G.frame(F); track(nm + '버릇'); if (i === 175) shot(c, 8, 0.5); }
}
worst.sort((a, b) => b[0] - a[0]); console.log('가장 큰 각속도 변화', worst.filter((x, i) => i < 400 && worst.findIndex((y) => y[1] === x[1]) === i).slice(0, 8).map((x) => `${x[1]} ${x[0].toFixed(0)}`).join(' / '));
ok('관절 각속도 튐 ' + worst[0][0].toFixed(0) + ' rad/s', worst[0][0] < 45); { const m = worst.reduce((a, b) => (b[2] > a[2] ? b : a)); ok(`한 프레임에 가장 빨리 돈 관절 ${m[1]} ${((m[2] * F * 180) / Math.PI).toFixed(0)}도`, m[2] * F < 0.85); } ok('비정상 값 없음', !n0);
// 한 덩어리로 돌거나 움직이지 않는지: 돌아설 때 고개, 가슴, 골반, 손이 반을 지나는 때가 차례로 늦고, 걸을 때 디딘 쪽 골반이 들린 쪽보다 높다
for (let c = 0; c < 5; c++) {
  G.setChar(c); G.start(); off(); G.setSwing(false); put(); G.frame(F); Object.assign(G.me.in, { scan: 9, see: null, eye: null }); for (let i = 0; i < 60; i++) G.frame(F); // 지나가는 사람을 쳐다보지 않게 한다
  const J = G.me.J, v = new THREE.Vector3(), w = new THREE.Vector3(), q = new THREE.Quaternion(), yaw = (o) => (v.set(0, 0, 1).applyQuaternion(o.getWorldQuaternion(q)), Math.atan2(v.x, v.z)), hand = (X) => (J['wr' + X].getWorldPosition(v).sub(J.pelvis.getWorldPosition(w)), Math.atan2(v.x, v.z));
  const get = [() => yaw(J.head), () => yaw(J.chest), () => yaw(J.pelvis), () => hand('L'), () => hand('R')], a = get.map((f) => f()), sum = a.map(() => 0), t = a.map(() => 0);
  key('KeyA'); for (let i = 1; i <= 40; i++) { G.frame(F); get.forEach((f, k) => { const b = f(), d = Math.atan2(Math.sin(b - a[k]), Math.cos(b - a[k])); a[k] = b; if (!t[k] && sum[k] + d > Math.PI / 4) t[k] = ((i - 1 + (Math.PI / 4 - sum[k]) / d) / 60) * 1000; sum[k] += d; }); }
  let up = 0, n = 0; for (let i = 0; i < 150; i++) { G.frame(F); const s = Math.cos(S.phase); if (Math.abs(s) > 0.8) { up += (J.hipL.getWorldPosition(v).y - J.hipR.getWorldPosition(w).y) * -Math.sign(s); n++; } } off();
  const [h, b, p, l, r] = t; ok(`${G.CHARS[c].name} 옆으로 돌아설 때 반을 지나는 때: 고개 ${h.toFixed(0)}, 가슴 ${b.toFixed(0)}, 골반 ${p.toFixed(0)}, 손 ${l.toFixed(0)}/${r.toFixed(0)}ms(가슴보다 ${(Math.max(l, r) - b).toFixed(0)} 늦음). 걸을 때 디딘 쪽 골반이 ${((up / n) * 100).toFixed(1)}cm 높다`, h && b > h + 2 && p > b + 5 && Math.max(l, r) > b + 3 && up / n > 0.003);
}
// 높은 데서 내려서면 앞발이 곧 땅에 닿고 떠 있지 않다(카르돈은 떠서 내려온다)
for (const c of [0, 2, 3, 4]) { G.setChar(c); G.start(); off(); G.setSwing(false); put(); for (let i = 0; i < 40; i++) G.frame(F); const y = () => G.me.J.toL.getWorldPosition(new THREE.Vector3()).y, y0 = y(); S.p.y = 16; S.prev.copy(S.p); S.ground = false; for (let i = 0; i < 300 && !S.ground; i++) G.frame(F); let m = 0; for (let i = 0; i < 24; i++) { G.frame(F); if (i > 7) m = Math.max(m, y() - y0); } ok(`${G.CHARS[c].name} 내려선 뒤 앞발이 땅에서 뜬 높이 ${(m * 100).toFixed(1)}cm`, m < 0.05); }
// 빠른 전진 착지, 연석, 스윙 무게
for (let c = 0; c < 5; c++) { G.setChar(c); G.start(); G.setSwing(true); put(); S.p.y = 7; S.prev.copy(S.p); S.ground = false; S.air = 1; S.v.set(0, -10, 15); key('KeyW'); let roll = 0, lo = 99; for (let i = 0; i < 70; i++) { G.frame(F); roll += S.roll > 0; if (i > 25) lo = Math.min(lo, Math.hypot(S.v.x, S.v.z)); } off(); ok(`${G.CHARS[c].name} 달리며 착지: 구르기 ${roll}프레임, 속도 최저 ${lo.toFixed(1)}`, c === 1 || c === 2 ? !roll : roll > 15 && lo > 7); }
{ G.setChar(0); G.start(); G.setSwing(false); S.p.set(P / 2, 0.98, 0); S.prev.copy(S.p); S.ground = true; S.yaw = G.cam.yaw = Math.PI / 2; for (let i = 0; i < 30; i++) G.frame(F); key('KeyW'); let y = null, j = 0, h = 0; for (let i = 0; i < 200; i++) { G.frame(F); const q = G.me.J.pelvis.getWorldPosition(new THREE.Vector3()).y; if (y !== null) j = Math.max(j, Math.abs(q - y)); y = q; h = Math.max(h, S.p.y); } off(); ok(`연석 오르기: 높이 ${(h - 0.98).toFixed(2)}m, 골반 프레임당 최대 ${(j * 100).toFixed(1)}cm`, h > 1.05 && j < 0.035); }
// 시민 걸음: 디딘 발 미끄러짐
{ G.setChar(0); G.start(); for (let i = 0; i < 60; i++) G.frame(F); let s = 0, d = 0; const L = G.crowd.filter((p) => p.st === 'walk' && p.p.distanceTo(S.p) < 50); const old = new Map();
  for (let i = 0; i < 90; i++) { G.frame(F); for (const p of L) { if (p.st !== 'walk' || p.v.length() < 0.6) { old.delete(p); continue; } const q = ['anL', 'anR'].map((n) => new THREE.Vector3().setFromMatrixPosition(p.J[n].matrixWorld)), k = q[0].y < q[1].y ? 0 : 1, o = old.get(p); if (o && o.k === k) { s += Math.hypot(q[k].x - o.q[k].x, q[k].z - o.q[k].z); d += p.v.length() * F; } old.set(p, { q, k }); } }
  ok(`시민 ${L.length}명 디딘 발 미끄러짐 ${((s / d) * 100).toFixed(0)}%`, s / d < 0.3); }
// 점프를 모으며 움직이면 쪼그려 걷지 않는다: 골반 높이가 달릴 때와 비슷하고, 멈추면 앉는다
for (let c = 0; c < 5; c++) {
  G.setChar(c); G.start(); off(); G.setSwing(true); put(); key('Space', false); const hip = (n) => { let y = 0; for (let i = 0; i < n; i++) { G.frame(F); y += (G.me.J.pelvis.getWorldPosition(new THREE.Vector3()).y - S.p.y) / n; } return y; };
  key('KeyW'); hip(60); const run = hip(60); S.jcOn = true; S.jc = 0; hip(50); const mv = hip(60), sp = Math.hypot(S.v.x, S.v.z); key('KeyW', false); hip(50); const st = hip(20); S.jcOn = false; S.jc = 0;
  ok(`${G.CHARS[c].name} 모으며 이동 골반 ${mv.toFixed(2)} (달리기 ${run.toFixed(2)}, 멈춰 앉기 ${st.toFixed(2)}, 초속 ${sp.toFixed(1)}m)`, mv > run - 0.09 && st < run - 0.08 && sp > 4);
}
{ const R = G.me, t = []; key('KeyW'); for (let i = 0; i < 400; i++) { G.frame(F); const a = performance.now(); G.pose(R, 0); t.push(performance.now() - a); } t.sort((a, b) => a - b); console.log('영웅 자세 계산 중앙값', t[200].toFixed(3), 'ms'); }
if (process.env.IMG) save(sh, 'test/out/A/gait.png');
process.exit();
