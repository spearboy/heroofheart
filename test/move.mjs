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
const off = () => { for (const k of ['KeyW', 'KeyA', 'KeyD', 'Space', 'ShiftLeft']) key(k, false); };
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
if (process.env.IMG) save(sh, 'test/out/A/move.png');
process.exit();
