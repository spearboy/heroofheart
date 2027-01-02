// 빠르게 떨어지거나 스윙할 때 화면이 끊기지 않는지: 카메라와 영웅 사이 거리가 프레임마다 튀는 정도를 잰다
import { G, key } from './env.mjs';
const S = G.S, V = S.p.constructor, only = process.argv[2];
let bad = 0;
const ok = (n, c, d = '') => { console.log(c ? '통과' : '실패', n, d); if (!c) { bad++; process.exitCode = 1; } };
G.pause(true);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// 실제 화면처럼 프레임 간격이 조금씩 흔들린다
const steps = { '60프레임': () => 1 / 60, '45프레임 흔들림': () => (rnd() < 0.35 ? 1 / 30 : 1 / 60) };
function watch(n, dtf, each) {
  let a = null, b = null, worst = 0, sum = 0, cnt = 0, top = 0, at = 0, ins = 0, most = 0;
  for (let i = 0; i < n; i++) {
    each?.(i);
    const dt = dtf();
    G.frame(dt);
    const r = G.camera.position.clone().sub(G.me.root.position), v = b ? r.clone().sub(b).divideScalar(dt) : null;
    if (a && v) { const j = v.clone().sub(a).length() * dt; if (i > 20) { sum += j; cnt++; if (j > worst) { worst = j; at = i; } if (process.env.LOG && j > 0.08) console.log(i, 'j', (j * 100).toFixed(0), 'r', r.length().toFixed(2), 'v', S.v.length().toFixed(1), S.rope.on ? 'rope' : '', S.ground ? 'ground' : '', 'p', S.p.toArray().map((x) => x.toFixed(1)).join(',')); } }
    a = v; b = r; top = Math.max(top, S.v.length()); const p = G.camera.position; ins = G.near(p.x, p.z, p.x, p.z).some((q) => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1 && p.y > q.y0 && p.y < q.y1) ? ins + 1 : 0; most = Math.max(most, ins);
  }
  return { worst, mean: sum / cnt, top, at, most };
}
const say = (r) => `평균 ${(r.mean * 100).toFixed(1)}cm, 최대 ${(r.worst * 100).toFixed(0)}cm, 최고 속도 ${r.top.toFixed(0)}m/s (${r.at})`;
for (const [n, f] of Object.entries(steps)) {
  if (!only || only === 'fall') {
    G.setChar(0); G.start(); const z = G.zoneMid ? G.near : 0;
    S.p.set(51 * 0.5 * 1, 420, 0); S.prev.copy(S.p); S.v.set(0, -20, 0); S.ground = false; G.setSwing(true); G.cam.pitch = 0.2;
    const r = watch(260, f);
    ok(`낙하 ${n}`, r.worst < 0.12, say(r));
  }
  if (!only || only === 'swing') {
    G.setChar(2); G.start(); S.p.y = 60; S.prev.copy(S.p); S.ground = false; G.setSwing(true); key('KeyW', true);
    const r = watch(900, f, (i) => { if (i % 95 === 5) G.grab(); if (i % 95 === 70) G.releaseAll(); G.cam.yaw = 0; });
    key('KeyW', false); G.releaseAll();
    ok(`스윙 ${n}`, r.mean < 0.02 && r.most < 9, `${say(r)}, 카메라가 이어서 벽 속에 든 프레임 ${r.most}`);
  }
}
// 줄 던지기: 손이 뒤로 갔다가 던지고, 줄이 걸린 뒤에 몸이 끌려가며, 손과 몸의 방향이 한 프레임에 튀지 않는다
if (!only || only === 'throw') for (const c of [0, 2, 3, 4]) { // 카르돈은 줄을 타지 않는다 (flyer.mjs)
  G.setChar(c); G.start(); S.p.set(22, 40, -300); S.prev.copy(S.p); S.v.set(0, -6, 16); S.ground = false; S.air = 1; G.setSwing(true); key('KeyW', true); G.cam.pitch = 0.1;
  const h = { L: null, R: null }, vel = { L: null, R: null }, up = new V(), was = new V(0, 1, 0); let jump = 0, kink = 0, spin = 0, n = 0, back = 0, early = 0, fwd = 0, skip = 9;
  for (let i = 0; i < 420; i++) {
    const k = i % 70; if (k === 6) G.grab(); if (k === 52) G.releaseAll(); G.cam.yaw = 0; S.hp = S.hpMax; G.frame(1 / 60);
    const R = G.me, r = S.rope; if (S.ground || S.wall) { h.L = h.R = vel.L = vel.R = null; skip = 3; continue; }
    if (r.on && r.t < 0.175 && r.tension > 0) early++; // 가장 빠른 카젠의 줄이 0.18초에 걸린다
    up.set(0, 1, 0).applyQuaternion(R.root.quaternion); if (--skip < 0) spin = Math.max(spin, up.angleTo(was)); was.copy(up);
    for (const X of ['L', 'R']) {
      const p = R.J['wr' + X].getWorldPosition(new V()).sub(R.root.position);
      if (r.on && r.hand === X && k > 6) { const z = p.x * Math.sin(S.yaw) + p.z * Math.cos(S.yaw); if (r.t < 0.12) back = Math.min(back, z); else if (r.t < 0.35) fwd = Math.max(fwd, z); }
      if (h[X] && i > 10) { const d = p.clone().sub(h[X]); jump = Math.max(jump, d.length()); if (vel[X]) { kink = Math.max(kink, d.clone().sub(vel[X]).length()); n++; } vel[X] = d; } h[X] = p;
    }
  }
  key('KeyW', false); G.releaseAll();
  ok(`${G.CHARS[c].name} 줄 던지기`, jump < 0.4 && kink < 0.3 && spin < 0.35 && !early && n > 200, `손 한 프레임 최대 ${(jump * 100).toFixed(0)}cm, 갑자기 꺾임 ${(kink * 100).toFixed(0)}cm, 몸 회전 최대 ${(spin * 57.3).toFixed(0)}도, 뒤 ${back.toFixed(2)}m 앞 ${fwd.toFixed(2)}m, 걸리기 전에 당김 ${early}`);
}
process.exit(process.exitCode);
