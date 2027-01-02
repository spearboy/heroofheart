// 벽 오르기: 달리기 키를 누른 채 건물로 달리면 사슬을 번갈아 걸며 꼭대기까지 달려 올라가 옥상에 선다
import { G, key, THREE } from './env.mjs';
const S = G.S, F = 1 / 60;
G.pause(true); G.start(); G.frame(F);
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
const off = () => { for (const k of ['KeyW', 'KeyA', 'KeyD', 'KeyS', 'Space', 'ShiftLeft']) key(k, false); };
const inBox = (p) => G.near(p.x, p.z, p.x, p.z).some((q) => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1 && p.y > q.y0 && p.y < q.y1);
// 길에서 바로 달려 붙을 수 있는 면: 바깥 3m 까지 비어 있고 땅에서 시작하는 높은 상자
const faces = [];
for (const b of new Set(G.near(-330, -330, 330, 330))) if (b.hook && b.y0 < 0.5 && b.y1 > 8) for (const [ax, n] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]]) {
  const o = ax === 'x' ? 'z' : 'x', f = n > 0 ? b[ax + 1] : b[ax + 0], u = b[o + 0] + (b[o + 1] - b[o + 0]) * (0.3 + 0.4 * ((faces.length * 0.618) % 1)), p = { [ax]: f + n * 2.6, [o]: u };
  const lane = { x0: Math.min(p.x, ax === 'x' ? f + n * 0.05 : p.x) - 0.5, x1: Math.max(p.x, ax === 'x' ? f + n * 0.05 : p.x) + 0.5, z0: Math.min(p.z, ax === 'z' ? f + n * 0.05 : p.z) - 0.5, z1: Math.max(p.z, ax === 'z' ? f + n * 0.05 : p.z) + 0.5 };
  if (b[o + 1] - b[o + 0] < 4 || G.near(lane.x0, lane.z0, lane.x1, lane.z1).some((q) => q !== b && q.x0 < lane.x1 && q.x1 > lane.x0 && q.z0 < lane.z1 && q.z1 > lane.z0 && q.y1 > 0.5)) continue;
  faces.push({ b, ax, n, p });
}
const put = (q) => { off(); G.releaseAll(); S.wall = S.trick = null; S.wallCd = S.dash = S.zip = S.kick = S.roll = S.land = 0; S.p.set(q.p.x, 1.15, q.p.z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = true; S.air = 0; S.energy = 60; G.cam.yaw = S.yaw = q.ax === 'x' ? (-q.n * Math.PI) / 2 : q.n > 0 ? Math.PI : 0; G.cam.pitch = 0.18; };
const N = +(process.argv[2] || 120), pick = faces.filter((_, i) => i % Math.max(1, Math.floor(faces.length / N)) === 0).slice(0, N), bad = [], why = {};
let tot = 0, up = 0, vm = 0, shut = 0, hops = 0, clip = 0;
const { jut } = G.mods.cityDetail;
G.setChar(0); G.start(); G.setSwing(true);
for (const q of pick) {
  put(q); key('KeyW'); key('ShiftLeft'); let t = 0, y = 0, stall = 0, most = 0, ins = 0, went = 0; const top0 = S.p.y;
  for (; t < 60 * 30; t++) { G.frame(F); if (S.wall?.up) { went = 1; stall = S.p.y - y < 0.02 ? stall + 1 : 0; most = Math.max(most, stall); vm += S.v.y; up++; const d = jut(S.p, S.wall.n, 0.35 + S.wall.out, 0); if (d > 0.9) { hops++; if (S.wall.out < d - 0.4) clip++; } } y = S.p.y; ins += inBox(S.p); if (went && S.ground && S.p.y > q.b.y1) break; if (!went && t > 90) break; }
  off(); tot += t; const h = S.p.y - 0.98, r = !went ? '' : ins ? '상자 속' : most > 20 ? '벽에서 멈춤' : h < q.b.y1 - 1 ? '옥상에 못 섬' : '';
  if (!went) { shut++; continue; } // 길에 선 차나 물건에 막혀 벽까지 못 갔다
  if (r) bad.push(`${r} 자리 ${q.p.x.toFixed(0)},${q.p.z.toFixed(0)} 면 ${q.ax}${q.n} 건물 ${q.b.y1.toFixed(0)}m 지금 ${h.toFixed(1)}m 멈춤 ${most} ${(t / 60).toFixed(1)}초`), (why[r] = (why[r] || 0) + 1);
}
ok(`건물 면 ${faces.length}곳 가운데 ${pick.length}곳: 땅에서 옥상까지 달려 올라가 섬(길이 막혀 못 간 곳 ${shut}, 평균 ${(tot / pick.length / 60).toFixed(1)}초, 오르는 빠르기 ${(vm / up).toFixed(1)}m/s)${bad.length ? ' 문제 ' + bad.length + ' ' + JSON.stringify(why) + '\n  ' + bad.slice(0, 14).join('\n  ') : ''}`, pick.length > 60 && shut < pick.length * 0.03 && !bad.length);
ok(`발코니, 비상계단, 세로 간판을 지나는 장면 ${hops}: 몸이 뚫고 지난 장면 ${clip}`, hops > 200 && clip < hops * 0.04);
// 영웅 다섯, 모드 셋: 두 손이 번갈아 걸고, 기운을 쓰지 않고, 꼭대기를 넘는다
const q = faces.find((f) => f.b.y1 > 30 && f.b.y1 < 50 && (put(f), key('KeyW'), key('ShiftLeft'), run(40), S.wall?.up)), NAME = ['애셔', '카르돈', '제피라', '카젠', '셀레인'];
function run(n, f) { for (let i = 0; i < n; i++) { G.frame(F); f?.(i); } }
const go = (ci, m = 0) => { G.setChar(ci); G.start(); G.mods.game.setMode(m); put(q); key('KeyW'); key('ShiftLeft'); };
const odd = [];
for (let ci = 0; ci < 5; ci++) for (let m = 0; m < 3; m++) {
  go(ci, m); let hands = '', was = null, top = 0, lowE = 99; const e0 = S.energy;
  run(330, () => { if (S.wall?.up && S.rope.on && S.rope.a.y !== was) (was = S.rope.a.y), (hands += S.rope.hand); if (S.wall?.up) lowE = Math.min(lowE, S.energy); top ||= S.p.y - 0.98 > q.b.y1 - 0.1 && !S.wall ? 1 : 0; });
  if (hands.length < 4 || /LL|RR/.test(hands) || !top || lowE < e0 - 0.5) odd.push(`${NAME[ci]} ${m} 손 ${hands} 꼭대기 ${top} 기운 ${lowE.toFixed(0)}`);
}
ok(`영웅 다섯 × 모드 셋: 두 손을 번갈아 걸며 꼭대기를 넘고 기운은 그대로${odd.length ? '\n  ' + odd.join('\n  ') : ''}`, !odd.length);
const out = () => S.v.x * n0.x + S.v.z * n0.z; let n0, y0;
const mid = (ci = 0, m = 0) => { go(ci, m); run(75); n0 = S.wall?.n.clone() ?? new THREE.Vector3(); return !!S.wall?.up; };
let was = mid(); key('ShiftLeft', false); run(50); ok('달리기 키를 놓으면 벽에서 떨어진다', was && !S.wall && S.v.y < -3 && !S.rope.on && !S.rope2.on);
was = mid(); key('KeyW', false); run(40); y0 = S.p.y; run(40); ok('방향을 놓으면 사슬에 매달려 멈추고, 다시 밀면 이어 오른다', was && S.wall?.up && Math.abs(S.p.y - y0) < 0.3 && S.rope.on && (key('KeyW'), run(30), S.p.y > y0 + 3));
was = mid(); key('Space'); run(2); ok('스페이스: 벽을 차고 튀어 나간다', was && !S.wall && out() > 9 && S.v.y > 4 && !S.rope.on); key('Space', false);
was = mid(); G.grab(0); run(3); ok('줄을 걸면 벽을 차고 나가 스윙으로 잇는다', was && !S.wall?.up && S.rope.on && S.rope.btn === 0 && out() > 5); G.releaseAll();
was = mid(0, 1); G.mods.combat.attack(); run(4); ok('전투 모드에서 오르다 공격하면 벽을 놓고 친다', was && !S.wall?.up && !S.rope.on);
was = mid(0, 1); G.mods.combat.throwHook(); run(6); ok('전투 모드에서 오르다 사슬 잡기를 던지면 벽을 놓고 던진다', was && S.hook.on && !S.wall?.up && !S.rope.on); run(60); S.hook.on = false;
// 줄을 타고 날아와 벽에 부딪힐 때: 똑바로면 그대로 달려 오르고(줄을 쥔 단추를 떼어도 이어 오른다), 비스듬하면 옆으로 벽을 달린다
const fly = (deg) => {
  for (const f of faces.filter((f) => f.b.y1 > 30).sort((a, b) => Math.hypot(a.p.x, a.p.z) - Math.hypot(b.p.x, b.p.z)).slice(0, 40)) {
    G.setChar(0); G.start(); G.setSwing(true); put(f); key('KeyW'); key('ShiftLeft');
    const d = new THREE.Vector3(f.ax === 'x' ? -f.n : 0, 0, f.ax === 'z' ? -f.n : 0), a = (deg * Math.PI) / 180;
    S.p.addScaledVector(d, -9).setY(17); d.applyAxisAngle(new THREE.Vector3(0, 1, 0), a); S.prev.copy(S.p); S.ground = false; S.v.copy(d).multiplyScalar(15); G.cam.yaw = S.yaw = Math.atan2(d.x, d.z); G.grab(0);
    if (!S.rope.on) continue; // 걸 곳이 없는 자리
    for (let t = 0; t < 90 && !S.wall && S.rope.on; t++) G.frame(F);
    if (S.wall) return S.wall;
  }
};
let w = fly(0); const up0 = w?.up; run(20); G.letGo(0); y0 = S.p.y; run(30); ok('줄을 타고 똑바로 부딪히면 그대로 달려 오르고, 줄을 쥔 단추를 떼어도 이어 오른다', up0 && S.wall?.up && S.p.y > y0 + 4);
w = fly(57); ok('비스듬히 스치면 오르지 않고 옆으로 벽을 달린다', w && !w.up && S.v.length() > 6); G.releaseAll();
go(0); key('ShiftLeft', false); run(90); ok('달리기 키 없이 걸어 부딪히면 오르지 않는다', !S.wall && S.p.y < 2);
go(0); G.setView(true); let trick = 0, fp = 0; run(330, () => { trick ||= +!!S.trick; fp ||= S.p.y > q.b.y1 ? 1 : 0; }); ok('1인칭으로도 오르고 꼭대기에서 화면이 돌지 않는다', fp && !trick); G.setView(false);
// 다른 사람 화면: 오르는 중인 것과 두 손의 사슬이 그대로 간다
mid(3); G.netTest.gotState(3, { ...G.netTest.pack(), id: 3, c: 3 }); const r = G.mods.netMod.net.players.get(3)?.R.S;
ok('다른 사람 화면에도 벽을 달려 오르는 것과 던진 손이 보인다', r?.wall?.up === 1 && r.rope.on && r.rope.hand === S.rope.hand && Math.abs(r.rope.a.y - S.rope.a.y) < 0.02);
off();
process.exit();
