// 멀티 지연 점검: 지연, 흔들림, 손실이 있는 회선을 흉내 내 다른 사람의 움직임이 얼마나 늦고 튀는지 잰다
import { G, THREE } from './env.mjs';
const N = G.mods.net || {}, { gotState } = G.netTest, S = G.S, up = N.updateRemote || G.netTest.updateRemote;
G.pause(true); G.start(); G.frame(1 / 60);
const base = G.netTest.pack(), P = new THREE.Vector3(), W = new THREE.Vector3();
// 실제 스윙과 비슷한 길: 앞으로 18m/s, 위아래로 크게 흔들리고 이따금 방향을 꺾는다
const path = (t, p, v) => { const w = 2 * Math.PI / 2.4, x = 18 * t, y = 20 + 7 * Math.cos(w * t), z = 6 * Math.sin(t * 0.9); p?.set(x, y, z); v?.set(18, -7 * w * Math.sin(w * t), 5.4 * Math.cos(t * 0.9)); };
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// 실제 화면처럼 돈다: 묶음은 프레임 사이에 읽히고(그때 net.now 는 앞 프레임이 시작한 때다), 닿은 때는 실제 시계(performance.now)로 잰다.
// send [가장 짧은, 가장 긴 한 장의 초]: 보내는 쪽 화면이 그 사이에서 들쭉날쭉하다. 게임은 한 장에 0.05초까지만 나아가고(loop.js), 묶음은 그 장을 다 그린 뒤에야 그 장이 시작한 시각을 달고 나간다.
// view { lo, hi, stall: [몇 초마다, 몇 초] }: 보는 쪽 화면의 한 장 길이와 이따금의 멈칫. 화면을 계산하는 동안 닿은 묶음은 계산이 끝나야 읽힌다
function run(name, { lat, jit, loss, ordered, send, view }) {
  G.netTest.drop(3, true); seed = 5; const q = [], v = new THREE.Vector3(), p = new THREE.Vector3(); let next = 0, lastAt = 0, now0 = G.net.now || 0, last = null, lv = null, wall = now0;
  const err = [], jerk = [], late = [], mail = (sent, ts, g) => { path(g, p, v); let at = sent + lat + rnd() * jit; if (rnd() < loss) { if (ordered) at += 0.2 + lat; else at = 1e9; } if (ordered) at = lastAt = Math.max(at, lastAt); q.push([at, { ...base, id: 3, c: 1, p: p.toArray().map((x) => +x.toFixed(2)), v: v.toArray().map((x) => +x.toFixed(2)), y: 1.2, g: 0, ts: Math.round((100 + ts) * 1000) }]); };
  let t = 0, n = 0, stall = view?.stall?.[0] ?? 1e9, f0 = 0, f1 = 0.05, was = 0.05, g = 0, shown = 0, due = 0;
  const clock = performance.now; performance.now = () => wall * 1000; G.net.real = true;
  while (t < 22) {
    let dt = view ? view.lo + rnd() * (view.hi - view.lo) : 1 / 60; if (t >= stall) dt += view.stall[1], stall += view.stall[0];
    const t0 = t; t = view ? t + dt : ++n / 60; // t0 에 시작한 장을 계산하고 t 에 다음 장이 시작한다
    if (send) for (; f1 <= t; f0 = f1, f1 += was = send[0] + rnd() * (send[1] - send[0])) { if (due <= f1) mail(f1, f0, g), due = (Math.floor(f1 / 0.05) + 1) * 0.05; shown = g; g += Math.min(was, 0.05); } // 장 [f0, f1) 을 다 그렸다: f0 까지 나아간 모습이 화면에 나오고 묶음으로 나간다
    else for (; next <= t; next += 0.05) mail(next, next, next);
    q.sort((a, b) => a[0] - b[0]); while (q.length && q[0][0] <= t) { wall = now0 + (view ? t : q[0][0]); G.net.now = now0 + t0; gotState(3, q.shift()[1]); }
    G.net.now = wall = now0 + t;
    const o = G.net.players.get(3); if (!o) continue; up(o, Math.min(dt, 0.05)); if (t < 2) { last = null; continue; }
    // 보이는 위치가 실제 길(보내는 쪽 화면에 지금 보이는 자리)의 몇 초 전 위치와 가장 가까운지
    const T0 = send ? shown : t; let bd = 1e9, bt = 0; for (let s = -0.05; s < 0.6; s += 0.005) { path(T0 - s, P); const d = P.distanceTo(o.R.S.p); if (d < bd) bd = d, bt = s; } err.push(bd); late.push(bt);
    if (last) { W.copy(o.R.S.p).sub(last).divideScalar(dt); if (lv) jerk.push(W.distanceTo(lv)); lv = W.clone(); } last = o.R.S.p.clone();
  }
  performance.now = clock; G.net.real = false;
  const m = (a, k) => [...a].sort((x, y) => x - y)[Math.floor(a.length * k)]; console.log(`${name}: 보이는 지연 ${(m(late, 0.5) * 1000).toFixed(0)}ms(상위 10% ${(m(late, 0.9) * 1000).toFixed(0)}ms), 길에서 벗어남 95% ${m(err, 0.95).toFixed(2)}m, 한 프레임 속도 튐 99% ${m(jerk, 0.99).toFixed(1)}m/s 최대 ${Math.max(...jerk).toFixed(1)}`);
  return { late: m(late, 0.5), late9: m(late, 0.9), err: m(err, 0.95), jerk: m(jerk, 0.99) };
}
const wifi = run('국내 와이파이(30ms, 흔들림 15ms, 손실 1%)', { lat: 0.03, jit: 0.015, loss: 0.01, ordered: process.env.OLD });
const bad = run('나쁜 회선(90ms, 흔들림 50ms, 손실 5%)', { lat: 0.09, jit: 0.05, loss: 0.05, ordered: process.env.OLD });
const slow = run('보내는 쪽 화면이 초당 20장쯤으로 들쭉날쭉(한 장 35~65ms), 국내 와이파이', { lat: 0.03, jit: 0.015, loss: 0.01, send: [0.035, 0.065] });
const view = run('보는 쪽 화면이 초당 20장쯤(한 장 35~65ms)이고 2초마다 0.15초씩 멈칫, 국내 와이파이', { lat: 0.03, jit: 0.015, loss: 0.01, view: { lo: 0.035, hi: 0.065, stall: [2, 0.15] } });
if (!process.env.OLD) { const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; }; ok('보내는 쪽 화면이 느리고 들쭉날쭉해도 지연이 0.2초를 넘지 않음', slow.late < 0.2 && slow.late9 < 0.26); ok('보는 쪽 화면이 느리거나 멈칫해도 지연이 늘지 않음', view.late < wifi.late + 0.03 && view.late9 < wifi.late + 0.06); ok('국내 회선에서 매끄럽게 보임', wifi.jerk < 2.5 && wifi.err < 0.25 && wifi.late < 0.16); ok('나쁜 회선에서도 끊기지 않음', bad.jerk < 5 && bad.err < 0.8 && bad.late < 0.32); }
{ /* 다른 사람의 평타가 내 화면에서 오류 없이 터진다: 방향 없이 이펙트를 불러 그 프레임이 통째로 버려졌었다(4.2.0~4.5.2) */ const o = G.net.players.get(3), a = o.R.S.atk = { n: 0, mv: 'R', t: 0.2, dur: 0.3, mul: 1, reach: 2, fin: 1, hit: false }; let e = ''; try { up(o, 1 / 60); } catch (x) { e = x.message; } console.log(!e && a.hit ? '통과' : '실패', '다른 사람의 평타 이펙트가 내 화면에서 오류 없이 터짐', e); if (e || !a.hit) process.exitCode = 1; }
process.exit();
