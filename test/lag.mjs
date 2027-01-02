// 멀티 지연 점검: 지연, 흔들림, 손실이 있는 회선을 흉내 내 다른 사람의 움직임이 얼마나 늦고 튀는지 잰다
import { G, THREE } from './env.mjs';
const N = G.mods.net || {}, { gotState } = G.netTest, S = G.S, up = N.updateRemote || G.netTest.updateRemote;
G.pause(true); G.start(); G.frame(1 / 60);
const base = G.netTest.pack(), P = new THREE.Vector3(), W = new THREE.Vector3();
// 실제 스윙과 비슷한 길: 앞으로 18m/s, 위아래로 크게 흔들리고 이따금 방향을 꺾는다
const path = (t, p, v) => { const w = 2 * Math.PI / 2.4, x = 18 * t, y = 20 + 7 * Math.cos(w * t), z = 6 * Math.sin(t * 0.9); p?.set(x, y, z); v?.set(18, -7 * w * Math.sin(w * t), 5.4 * Math.cos(t * 0.9)); };
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function run(name, { lat, jit, loss, ordered }) {
  G.netTest.drop(3, true); seed = 5; const q = [], v = new THREE.Vector3(), p = new THREE.Vector3(); let next = 0, lastAt = 0, now0 = G.net.now || 0, last = null, lv = null;
  const err = [], jerk = [], late = [];
  for (let i = 0; i < 60 * 22; i++) {
    const t = i / 60; if (G.net.now !== undefined) G.net.now = now0 + t;
    if (t >= next) { next += 0.05; path(t, p, v); let at = t + lat + rnd() * jit; if (rnd() < loss) { if (ordered) at += 0.2 + lat; else at = 1e9; } if (ordered) at = lastAt = Math.max(at, lastAt); q.push([at, { ...base, id: 3, c: 1, p: p.toArray().map((x) => +x.toFixed(2)), v: v.toArray().map((x) => +x.toFixed(2)), y: 1.2, g: 0, ts: Math.round((100 + t) * 1000) }]); }
    q.sort((a, b) => a[0] - b[0]); while (q.length && q[0][0] <= t) gotState(3, q.shift()[1]);
    const o = G.net.players.get(3); if (!o) continue; up(o, 1 / 60); if (t < 2) { last = null; continue; }
    // 보이는 위치가 실제 길의 몇 초 전 위치와 가장 가까운지
    let bd = 1e9, bt = 0; for (let s = -0.05; s < 0.6; s += 0.005) { path(t - s, P); const d = P.distanceTo(o.R.S.p); if (d < bd) bd = d, bt = s; } err.push(bd); late.push(bt);
    if (last) { W.copy(o.R.S.p).sub(last).multiplyScalar(60); if (lv) jerk.push(W.distanceTo(lv)); lv = W.clone(); } last = o.R.S.p.clone();
  }
  const m = (a, k) => [...a].sort((x, y) => x - y)[Math.floor(a.length * k)]; console.log(`${name}: 보이는 지연 ${(m(late, 0.5) * 1000).toFixed(0)}ms, 길에서 벗어남 95% ${m(err, 0.95).toFixed(2)}m, 한 프레임 속도 튐 99% ${m(jerk, 0.99).toFixed(1)}m/s 최대 ${Math.max(...jerk).toFixed(1)}`);
  return { late: m(late, 0.5), err: m(err, 0.95), jerk: m(jerk, 0.99) };
}
const wifi = run('국내 와이파이(30ms, 흔들림 15ms, 손실 1%)', { lat: 0.03, jit: 0.015, loss: 0.01, ordered: process.env.OLD });
const bad = run('나쁜 회선(90ms, 흔들림 50ms, 손실 5%)', { lat: 0.09, jit: 0.05, loss: 0.05, ordered: process.env.OLD });
if (!process.env.OLD) { const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; }; ok('국내 회선에서 매끄럽게 보임', wifi.jerk < 2.5 && wifi.err < 0.25 && wifi.late < 0.16); ok('나쁜 회선에서도 끊기지 않음', bad.jerk < 5 && bad.err < 0.8 && bad.late < 0.32); }
{ /* 다른 사람의 평타가 내 화면에서 오류 없이 터진다: 방향 없이 이펙트를 불러 그 프레임이 통째로 버려졌었다(4.2.0~4.5.2) */ const o = G.net.players.get(3), a = o.R.S.atk = { n: 0, mv: 'R', t: 0.2, dur: 0.3, mul: 1, reach: 2, fin: 1, hit: false }; let e = ''; try { up(o, 1 / 60); } catch (x) { e = x.message; } console.log(!e && a.hit ? '통과' : '실패', '다른 사람의 평타 이펙트가 내 화면에서 오류 없이 터짐', e); if (e || !a.hit) process.exitCode = 1; }
process.exit();
