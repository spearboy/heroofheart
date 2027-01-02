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
{ const X = globalThis.__fx.fx, land = (h, vz = 0) => { off(); G.setChar(0); G.start(); G.setSwing(true); go(P / 2, 0.98, 0, 0, 0, 0, 0); S.ground = true; fr(30); X.clearFx(); if (h) go(P / 2, 0.98 + h, 0, 0, 0, vz, 0); else G.jump(); fr(3); let n = 0; while (!S.ground && n++ < 900) fr(1); fr(2); return [S.landPow, X.live(3).filter((q) => q.size > 0.095 && q.p.distanceTo(S.p) < 3).length, Object.values(X.K).reduce((s, k) => s + X.live(k).length, 0), S.slide]; }, lo = land(0), hi = land(30), skim = land(1.2, 24);
  ok(`제자리 뛰기 착지(세기 ${lo[0].toFixed(2)})는 파편 없이 잔먼지 ${lo[2]}개뿐이고, 30m 낙하(세기 ${hi[0].toFixed(2)})에는 파편 ${hi[1]}개와 알갱이 ${hi[2]}개가 난다`, lo[0] > 0.05 && lo[0] < 0.3 && !lo[1] && lo[2] > 0 && lo[2] < 12 && hi[0] > 0.9 && hi[1] > 3 && hi[2] > lo[2] * 3);
  ok(`빠르게 스치듯 내려서면(미끄러짐 ${skim[3]}, 자세용 세기 ${skim[0].toFixed(2)}) 파편이 튀지 않는다: ${skim[1]}개`, skim[3] && skim[0] >= 0.65 && !skim[1]); }
ok('비정상 값 없음(급정지)', !nan);
// 벽 앞의 카메라(loop.js). 둘레 6m 에 다른 것이 없는 높고 넓은 건물의 +x 쪽 벽 앞에서 잰다
{
  G.setChar(0); G.start(); G.setSwing(false); off(); G.mods.tale.stopTale(); for (const q of G.crowd) q.p.y = -99;
  const C = G.camera.position, U = G.mods.surface.U.uNear, all = [...new Set(G.near(-300, -300, 300, 300))], mid = (b) => (b.z0 + b.z1) / 2 + 1.3;
  const b = all.find((b) => b.y0 <= 0.2 && b.y1 > 8 && b.x1 - b.x0 > 20 && b.z1 - b.z0 > 20 && !all.some((q) => q !== b && q.y1 > 0.3 && q.y0 < 5 && q.x0 < b.x1 + 6 && q.x1 > b.x1 + 0.1 && q.z0 < mid(b) + 6 && q.z1 > mid(b) - 6)), z = mid(b);
  const inBox = (p) => G.near(p.x, p.z, p.x, p.z).some((q) => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1 && p.y > q.y0 && p.y < q.y1);
  const hold = (x, y, z, n, f) => { for (let i = 0; i < n; i++) { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = true; S.air = 0; f?.(i); G.frame(F); } };
  G.cam.yaw = Math.PI / 2; G.cam.pitch = 0.15; hold(b.x1 + 0.6, 1.1, z, 90); const d1 = C.x - b.x1, up = C.y - S.p.y - 0.85, n1 = U.value; G.mods.game.setMode(1); hold(b.x1 + 0.6, 1.1, z, 2); const n2 = U.value; G.mods.game.setMode(2); G.setView(true); hold(b.x1 + 0.6, 1.1, z, 2); const n0 = U.value; G.setView(false);
  ok(`벽을 0.6m 뒤에 두면 카메라는 벽 앞 ${d1.toFixed(2)}m 에 서고 어깨 위로 ${up.toFixed(2)}m 오른다. 가까운 몸 비우기: 3인칭 ${n1}, 싸울 때 ${n2}, 1인칭 ${n0}`, d1 > 0.18 && d1 < 0.6 && up > 0.25 && n1 === 1 && n2 > 1 && n0 === 0);
  let ins = 0, out = 0, pb = null; hold(b.x1 + 0.45, 1.1, z, 60);
  hold(b.x1 + 0.45, 1.1, z, 361, (i) => { if (i) { const d = Math.hypot(C.x - S.p.x, C.z - S.p.z); ins += inBox(C); if (pb !== null) out = Math.max(out, d - pb); pb = d; } G.cam.yaw = Math.PI / 2 + (i / 180) * Math.PI; });
  ok(`벽에서 0.45m 에 서서 카메라를 두 바퀴 돌릴 때: 벽 속에 든 프레임 ${ins}, 한 프레임에 멀어지는 최대 ${out.toFixed(2)}m`, !ins && out < 0.45);
  const side = [0.45, 1, 2].map((g) => { G.cam.yaw = 0; hold(b.x1 + g, 1.1, z, 90); return +(C.x - b.x1).toFixed(2); }); // cam.yaw 0 이면 어깨 쪽이 벽이다
  ok(`벽을 어깨 쪽에 끼고 설 때 카메라와 벽 사이: 0.45m 에서 ${side[0]}, 1m 에서 ${side[1]}, 2m 에서 ${side[2]}`, side[0] > 0.43 && side[1] > 0.68 && Math.abs(side[2] - 1.4) < 0.03);
  const thin = all.filter((q) => Math.max(q.x1 - q.x0, q.z1 - q.z0) < 0.5 && q.y1 - q.y0 > 3).slice(0, 12); let clear = 0; G.cam.pitch = 0;
  for (const t of thin) { hold((t.x0 + t.x1) / 2 + 0.6, t.y0 + 1.1, t.z1 + 1.2, 40); clear += Math.hypot(C.x - S.p.x + 0.6, C.z - S.p.z) > 3.5; } // 보는 점과 카메라 사이에 기둥이 선다
  ok(`가는 기둥 ${thin.length}개를 1.2m 뒤에 두고 설 때 카메라가 당겨지지 않은 곳 ${clear}`, thin.length > 0 && clear > thin.length / 2);
}
// 짚고 넘기: 길에 세워 둔 차를 달려가 넘는다. 느려지지 않고, 짚은 손이 지붕에 닿는다. 걷거나, 뒤가 벽이나 강이면 넘지 않는다
{
  const C = G.mods.carsMod, N = G.mods.netMod, q = C.cars.find((q) => !q.off && !q.evc && q.kind === 0), v3 = new THREE.Vector3(), ROOF = 1.47, L = G.mods.cityMod;
  for (const o of C.cars) if (o !== q && !o.off) { o.off = true; o.b.setEnabled(false); o.b.setTranslation({ x: 0, y: -60, z: 0 }, false); }
  const at = { x: 22, z: -36, a: Math.PI / 4 }, zero = { x: 0, y: 0, z: 0 }, hold = () => { q.b.setTranslation({ x: at.x, y: -0.035, z: at.z }, true); q.b.setLinvel(zero, true); q.b.setAngvel(zero, true); q.b.setRotation({ x: 0, y: Math.sin(at.a), z: 0, w: Math.cos(at.a) }, true); q.now = 0; q.hurt = 9; };
  const go2 = (c, m, x, z, yaw, sec, f) => { G.setChar(c); G.start(); off(); G.mods.game.setMode(m); S.p.set(x, 0.98, z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = true; S.trick = S.wall = null; G.cam.yaw = S.yaw = yaw; G.cam.pitch = 0.1; for (let i = 0; i < 20; i++) { hold(); G.frame(F); } key('KeyW'); let n = 0; for (let i = 0; i < sec * 60; i++) { hold(); G.frame(F); n += !!S.trick?.over; if (f?.(i)) break; } key('KeyW', false); G.frame(F); return n; };
  for (let c = 0; c < 5; c++) {
    let slow = 99, hand = 9, top = 0, on = 0; const n = go2(c, 0, 22.4, -62, 0, 6, () => { const t = S.trick; if (t?.over) { on = 1; const w = G.me.J['wr' + (t.hand > 0 ? 'L' : 'R')].getWorldPosition(v3); if (Math.abs(w.z - at.z) < 0.95) hand = Math.min(hand, Math.abs(w.y - ROOF - 0.09)); } if (on) slow = Math.min(slow, Math.hypot(S.v.x, S.v.z)), top = Math.max(top, S.p.y - 0.98); return S.p.z > at.z + 8; });
    ok(`짚고 넘기 ${c}: ${n}장면, 높이 ${top.toFixed(2)}m, 가장 느릴 때 ${slow.toFixed(1)}m/s, 손과 지붕 ${hand.toFixed(2)}m`, n > 15 && S.p.z > at.z + 7 && top > 1.47 && top < 1.7 && slow > G.me.ch.run * 0.85 && (c === 4 || hand < 0.12) && fin());
  }
  at.a = 0; let up = 0; const n1 = go2(0, 0, 22, -62, 0, 6, () => { up = Math.max(up, S.p.y - 0.98); return S.p.z > at.z + 9; }); ok(`차의 길이 쪽으로 달리면 짐칸, 지붕, 보닛을 차례로 디디고 넘는다: 높이 ${up.toFixed(2)}m, 끝 ${(S.p.z - at.z).toFixed(1)}m`, n1 > 10 && up > 1.4 && S.p.z > at.z + 7); at.a = Math.PI / 4;
  ok('걸을 때는 넘지 않는다', !go2(0, 2, 22.4, -41, 0, 3));
  let jy = 0; go2(0, 0, 22.4, -62, 0, 6, () => { if (S.trick?.hop && !jy) { G.jump(0); jy = S.v.y; } return jy; }); ok(`넘기 시작할 때 뛰면 그대로 뛰어오른다 ${jy.toFixed(1)}`, jy > 8 && !S.trick?.over);
  // 강가: 차 너머가 물이면 넘지 않는다
  let shore = null; for (let x = -1200; x < 1200 && !shore; x += P) for (let z = -1200; z < 1200; z += 4) if (L.land(x + P / 2, z) && L.land(x + P / 2, z - 22) && !L.land(x + P / 2, z + 5) && !L.land(x + P / 2, z + 9) && !G.near(x + P / 2, z - 20, x + P / 2, z + 2).some((b) => Math.abs((b.x0 + b.x1) / 2 - x - P / 2) < 3 && b.y1 > 0.5)) { shore = [x + P / 2, z]; break; }
  if (shore) { [at.x, at.z] = shore; ok('강가에 선 차는 넘지 않는다', !go2(0, 0, at.x + 0.4, at.z - 20, 0, 3)); [at.x, at.z] = [22, -36]; }
  // 남의 화면: 곡예 코드만 오므로 발 높이를 윗면으로 보고 짚는다
  const m0 = JSON.parse(JSON.stringify(N.pack())); let ts = 9000, hand = 9; for (let i = 0; i < 30; i++) { N.gotState(2, { ...m0, id: 2, n: '손님', ts: (ts += 50), c: 0, p: [26, 0.98 + 1.5, -40 + i * 0.5], v: [0, 0, 10], y: 0, g: 0, k: 'h', kt: +(i * 0.05).toFixed(2) }); for (let k = 0; k < 3; k++) { G.frame(F); const R = N.net.players.get(2)?.R; if (R?.S.trick?.over) hand = Math.min(hand, Math.abs(R.J.wrL.getWorldPosition(v3).y - (R.S.p.y - 0.98) - 0.04)); } } N.drop(2); ok(`다른 사람이 넘는 모습: 손과 윗면 ${hand.toFixed(2)}m`, hand < 0.15);
}
if (process.env.IMG) save(sh, 'test/out/A/move.png');
process.exit();
