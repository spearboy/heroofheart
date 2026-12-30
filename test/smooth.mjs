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
  let a = null, b = null, worst = 0, sum = 0, cnt = 0, top = 0, at = 0;
  for (let i = 0; i < n; i++) {
    each?.(i);
    const dt = dtf();
    G.frame(dt);
    const r = G.camera.position.clone().sub(G.me.root.position), v = b ? r.clone().sub(b).divideScalar(dt) : null;
    if (a && v) { const j = v.clone().sub(a).length() * dt; if (i > 20) { sum += j; cnt++; if (j > worst) { worst = j; at = i; } if (process.env.LOG && j > 0.08) console.log(i, 'j', (j * 100).toFixed(0), 'r', r.length().toFixed(2), 'v', S.v.length().toFixed(1), S.rope.on ? 'rope' : '', S.ground ? 'ground' : '', 'p', S.p.toArray().map((x) => x.toFixed(1)).join(',')); } }
    a = v; b = r; top = Math.max(top, S.v.length());
  }
  return { worst, mean: sum / cnt, top, at };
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
    ok(`스윙 ${n}`, r.mean < 0.02, say(r));
  }
}
process.exit(process.exitCode);
