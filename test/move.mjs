// 이동 점검: 벽 달리기, 벽 차기, 가속 줄, 차지 걸음, 카메라 흔들림. IMG=1 이면 그림도 뽑는다
import { G, key, render, save, THREE, createCanvas } from './env.mjs';
const S = G.S, F = 1 / 60, P = G.mods.cityMod.PITCH;
G.pause(true);
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
const W = 300, H = 380, sh = createCanvas(W * 5, H * 7), g = sh.getContext('2d'), names = ['차지 정지', '차지 걸음', '차지 걸음2', '벽+줄', '벽 맨몸', '벽 차기', '가속 줄'];
const shot = (c, r, yaw, up = 0.4) => {
  if (!process.env.IMG) return;
  const R = G.me, cam = new THREE.PerspectiveCamera(36, W / H, 0.05, 50), p = R.root.position;
  cam.position.set(p.x + Math.sin(yaw) * 3.7, p.y + up, p.z + Math.cos(yaw) * 3.7);
  cam.lookAt(p);
  g.drawImage(render([R.root, R.scarf], cam, W, H), c * W, r * H);
  g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(names[r], c * W + 8, r * H + 20);
};
const J = (n) => G.me.J[n].getWorldPosition(new THREE.Vector3()), fin = () => Object.values(G.me.J).every((o) => Number.isFinite(o.rotation.x + o.rotation.z)) && Number.isFinite(S.p.x + S.p.y + S.p.z);
const off = () => { for (const k of ['KeyW', 'KeyA', 'KeyD', 'KeyZ', 'Space', 'ShiftLeft']) key(k, false); };
const go = (x, y, z, vx, vy, vz, yaw) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(vx, vy, vz); S.yaw = G.cam.yaw = yaw; S.ground = false; S.air = 1; S.wall = null; S.trick = null; S.rope.on = S.rope2.on = false; S.wallCd = S.zip = S.zipCd = S.kick = S.dash = 0; S.energy = 100; };
// 도로를 따라 긴 벽: 주변에서 높고 넓은 면을 고른다
let wall = null;
G.start(); G.frame(F);
for (const b of G.near(-150, -150, 150, 150)) if (b.hook && b.y1 > 40 && b.y0 < 1 && b.z1 - b.z0 > 18 && Math.abs(b.x0) > 8) { const free = !G.near(b.x1 + 1, b.z0, b.x1 + 2, b.z1).some((q) => q !== b && q.x0 < b.x1 + 2 && q.x1 > b.x1 && q.y1 > 12); if (free && (!wall || b.z1 - b.z0 > wall.z1 - wall.z0)) wall = b; }
ok('긴 벽 찾음 ' + (wall && (wall.z1 - wall.z0).toFixed(0)), wall);
const poses = {}, sig = (n) => (poses[n] ??= []).push(Object.entries(G.me.J).flatMap(([, o]) => [o.rotation.x, o.rotation.z]));
let nan = 0;
for (let c = 0; c < 5; c++) {
  G.setChar(c); G.start(); off();
  // 차지: 가만히, 그리고 걸으며
  go(P / 2, 0.98, 0, 0, 0, 0, 0); S.ground = true; key('Space');
  for (let i = 0; i < 50; i++) G.frame(F);
  sig('stand'); shot(c, 0, 0.9);
  key('KeyW');
  let slip = 0, n = 0, sw = 0, last = '', o = null, cy = [1e9, -1e9];
  for (let i = 0; i < 90; i++) {
    G.frame(F); nan += !fin();
    // 달리면 두 발이 다 뜨는 때가 있으니 디딘 발만 잰다
    const low = ['L', 'R'].find((X) => G.me.ft?.[X]?.s === 'plant' && G.me.ft[X].pit < 0.9) || '', q = low && J('to' + low);
    if (i > 30 && low) { if (last === low) { slip += Math.hypot(q.x - o.x, q.z - o.z); n++; } else sw++; }
    last = low; o = q;
    if (i === 50) { sig('walk'); shot(c, 1, 1.57); } if (i === 57) shot(c, 2, 0.9);
  }
  const ratio = slip / n / F / Math.hypot(S.v.x, S.v.z);
  ok(`${G.CHARS[c].name} 차지 걸음: 1초에 발 ${sw}번 교대, 디딘 발 미끄러짐 ${(ratio * 100).toFixed(0)}%, 속도 ${Math.hypot(S.v.x, S.v.z).toFixed(1)}`, sw >= 3 && n > 10 && ratio < 0.12);
  off(); S.jcOn = false; S.jc = 0;
  if (G.CHARS[c].fly) continue; // 나는 영웅의 줄 없는 움직임은 flyer.mjs 에서 본다
  // 벽: 줄을 잡고, 그다음 맨몸, 그다음 차기
  const run = (rope) => {
    go(wall.x1 + 0.8, 22, wall.z0 + 2, -5, 0, 14, 0); G.cam.pitch = 0;
    key('KeyW'); if (rope) { G.grab(0); }
    let t = 0, y = [], hook = 0, gap = 9, out = 0;
    for (let i = 0; i < 75; i++) { G.frame(F); nan += !fin(); if (S.wall) { t++; y.push(S.p.y); hook += S.rope.on; } if (S.wall && i > 25 && i < 50) gap = Math.min(gap, J('toL').x - wall.x1, J('toR').x - wall.x1); if (i === 45) { out = J('head').x - Math.min(J('toL').x, J('toR').x); sig(rope ? 'rope' : 'bare'); shot(c, rope ? 3 : 4, Math.PI * 0.72, 1.2); } if (S.p.z > wall.z1 - 2) break; }
    return { t, y, hook, gap, out };
  };
  const a = run(1), b = run(0);
  ok(`${G.CHARS[c].name} 벽 자세: 발이 벽에서 ${a.gap.toFixed(2)}m, 머리가 발보다 ${a.out.toFixed(2)}m 바깥`, Math.abs(a.gap) < 0.12 && a.out > 0.5 && b.out > 0.3);
  ok(`${G.CHARS[c].name} 줄 잡고 벽 ${a.t}프레임(줄 ${a.hook}) 높이 ${(a.y.at(-1) - a.y[0]).toFixed(1)}m, 맨몸 ${b.t}프레임 ${(b.y.at(-1) - b.y[0]).toFixed(1)}m`, a.t > 35 && a.hook > 25 && b.t > 35 && b.y.at(-1) < b.y[0] - 1 && a.y.at(-1) > b.y.at(-1));
  go(wall.x1 + 0.8, 22, wall.z0 + 2, -5, 0, 14, 0); for (let i = 0; i < 20; i++) G.frame(F);
  const on = !!S.wall; key('Space'); key('Space', false);
  const vx = S.v.x; for (let i = 0; i < 9; i++) G.frame(F); sig('kick'); shot(c, 5, Math.PI * 0.72); for (let i = 0; i < 20; i++) G.frame(F);
  ok(`${G.CHARS[c].name} 벽 차기: 벽 반대로 ${vx.toFixed(1)}m/s, ${(S.p.x - wall.x1).toFixed(1)}m 떨어짐`, on && vx > 8 && S.p.x > wall.x1 + 3 && !S.wall);
  off();
  go(P / 2, 26, -P / 2 + 10, 0, 0, 16, 0); G.grab(0); for (let i = 0; i < 12; i++) G.frame(F);
  const had = S.rope.on, v0 = Math.hypot(S.v.x, S.v.z); key('Space'); key('Space', false);
  const z = S.zip, v1 = Math.hypot(S.v.x, S.v.z); for (let i = 0; i < 12; i++) { G.frame(F); nan += !fin(); } sig('zip'); shot(c, 6, 1.9);
  ok(`${G.CHARS[c].name} 가속 줄: ${v0.toFixed(0)} → ${v1.toFixed(0)}m/s`, had && z > 0 && v1 > v0 + 5 && !S.rope.on);
}
for (const [k, L] of Object.entries(poses)) { let m = 1e9; for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) m = Math.min(m, Math.hypot(...L[i].map((x, q) => x - L[j][q]))); ok(`자세가 서로 다름: ${k} 최소 차이 ${m.toFixed(2)}`, m > 0.6); }
ok('비정상 값 없음', !nan);
for (const swing of [true, false]) {
  G.setChar(0); G.start(); G.setSwing(swing); go(P / 2, 0.98, -P, 0, 0, 0, 0); S.ground = true; key('KeyW');
  let lo = 1e9, hi = -1e9, jerk = 0, py = null;
  for (let i = 0; i < 300; i++) { G.frame(F); if (i > 60) { const y = G.camera.position.y; lo = Math.min(lo, y); hi = Math.max(hi, y); if (py !== null) jerk = Math.max(jerk, Math.abs(y - py)); py = y; } }
  ok(`${swing ? '달리기' : '걷기'} 카메라 높이 변동 ${(hi - lo).toFixed(3)}m, 프레임당 최대 ${jerk.toFixed(4)}m`, hi - lo < 0.06); off();
}
// 방향 틀기와 급정지(Z). 건물보다 높은 하늘에 줄을 걸어 벽 없이 잰다
const deg = () => (Math.atan2(S.v.x, S.v.z) * 180) / Math.PI, fr = (n) => { for (let i = 0; i < n; i++) { G.frame(F); nan += !fin(); } };
const sky = (rope, y = 330) => { off(); G.releaseAll(); fr(2); S.brakeCd = S.turn = 0; go(22, y, -300, 0, 0, 24, 0); G.cam.pitch = 0.2; if (rope) { Object.assign(S.rope, { on: true, t: 1, L: 45, min: 38, hand: 'R', btn: 0 }); S.rope.a.set(22, y + 41, -283); S.rope.phys.copy(S.rope.a); } };
for (let c = 0; c < 5; c++) {
  G.setChar(c); G.start(); G.setSwing(true); const nm = G.CHARS[c].name, fly = c === 1, Y = fly ? 200 : 330, T = [];
  if (!fly) for (const rope of [1, 0]) { sky(rope); key('KeyA'); fr(60); T.push(deg(), S.v.length()); }
  if (!fly) ok(`${nm} 옆키 1초: 줄 ${T[0].toFixed(0)}도 ${T[1].toFixed(0)}m/s, 공중 ${T[2].toFixed(0)}도 ${T[3].toFixed(0)}m/s`, T[0] > 55 && T[0] < 110 && T[2] > 55 && T[2] < 110 && T[1] > 20 && T[3] > 20);
  sky(!fly, Y); fr(6); const v0 = S.v.length(); let n = 0, kink = 0, h = null, d = null;
  // 손이 한 프레임에 튀지 않는지도 함께 본다
  const watch = (k) => { for (let i = 0; i < k; i++) { fr(1); const p = J('wrL').sub(G.me.root.position).toArray().concat(J('wrR').sub(G.me.root.position).toArray()), e = h && p.map((x, j) => x - h[j]); if (e && d) kink = Math.max(kink, Math.hypot(...e.map((x, j) => x - d[j]).slice(0, 3)), Math.hypot(...e.map((x, j) => x - d[j]).slice(3))); h = p; d = e; } };
  watch(5); key('KeyZ'); while (S.v.length() > 0.5 && n < 60) { watch(1); n++; } const at = S.p.clone(); watch(60); const still = S.p.distanceTo(at);
  key('KeyZ', false); watch(1); const calm = S.v.length(); watch(20);
  sky(!fly, Y); fr(6); const v1 = S.v.length(); key('KeyZ'); fr(30); key('KeyA'); fr(1); key('KeyZ', false); fr(1); const side = S.v.length() / v1, a = deg();
  sky(!fly, Y); fr(6); const v2 = S.v.length(); key('KeyZ'); fr(30); G.cam.yaw = Math.PI; key('Space'); key('Space', false); fr(2); const jmp = S.v.length() / v2, b = Math.abs(deg()); fr(8);
  ok(`${nm} 급정지 ${v0.toFixed(0)}m/s → ${(n * F).toFixed(2)}초, 1초 동안 ${still.toFixed(2)}m 흐름, 그냥 놓으면 ${calm.toFixed(1)}m/s, 손 꺾임 ${(kink * 100).toFixed(0)}cm`, n * F < 0.4 && still < 0.05 && calm < 2 && kink < 0.3);
  ok(`${nm} 튀어 나가기: 옆키 놓기 ${(side * 100).toFixed(0)}% ${a.toFixed(0)}도, 뒤를 보고 점프 ${(jmp * 100).toFixed(0)}% ${b.toFixed(0)}도, 누른 채여도 다시 멈추지 않음`, side > 0.58 && side < 0.78 && Math.abs(a - 90) < 6 && jmp > 0.58 && jmp < 0.78 && b > 172 && S.v.length() > 5 && !(S.brake > 0) && !S.rope.on);
}
{ G.setChar(0); G.start(); G.setSwing(true); sky(0, 400); S.energy = 100; key('KeyZ'); fr(3); const e = S.energy; fr(177); ok(`공중에서 3초 누르고 있어도 떨어진다 ${(400 - S.p.y).toFixed(0)}m, 쓴 기력 ${(100 - e).toFixed(0)}`, S.p.y < 375 && e < 90); off(); fr(2);
  const N = G.netTest; sky(1); key('KeyZ'); fr(12); const m = JSON.parse(JSON.stringify({ ...N.pack(), id: 2 })); off(); N.gotState(2, m); const q = G.net.players.get(2).R; ok('다른 화면에 급정지 전달', m.brake > 0 && q.S.brake > 0); fr(3); const w = q.bkW; N.gotState(2, { ...m, ts: m.ts + 50, brake: 'x' }); ok('자세가 섞이고 잘못된 값은 무시', w > 0.3 && q.S.brake === 0); N.drop(2);
  G.setSwing(true); go(P / 2, 0.98, 0, 0, 0, 0, 0); S.ground = true; key('KeyW'); fr(50); const v = Math.hypot(S.v.x, S.v.z); key('KeyZ'); fr(24); ok(`땅에서 ${v.toFixed(0)}m/s → 0.4초 뒤 ${Math.hypot(S.v.x, S.v.z).toFixed(1)}m/s`, v > 8 && Math.hypot(S.v.x, S.v.z) < 2.5 && S.ground); off(); }
ok('비정상 값 없음(급정지)', !nan);
if (process.env.IMG) save(sh, 'test/out/A/move.png');
process.exit();
