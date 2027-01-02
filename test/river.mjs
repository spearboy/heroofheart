// 강, 대교, 구역: 물에 빠지면 뭍으로, 다리에서 줄이 걸리고, 차와 시민이 물에 들어가지 않는다
import { G } from './env.mjs';
const S = G.S, { cityMod: C, events: V, tag, viewMod } = G.mods, P = C.PITCH;
G.pause(true); G.setChar(0); G.start();
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; },
  put = (x, y, z, v = [0, 0, 0]) => { S.rope.on = S.rope2.on = false; S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(...v); S.ground = y < 1.2; },
  run = (s, f) => { for (let i = 0; i < s * 60; i++) { f?.(i); G.frame(1 / 60); } };
ok('기지 열여섯 곳이 모두 물에서 두 칸 넘게 떨어져 있다', C.BASES.length === 16 && C.BASES.every((b) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (C.wet(b.i + i, b.j + j)) return false; return true; }));
ok('네 가지 구역이 모두 있다', new Set(C.DISTRICT).size === 4 && C.DISTRICT.length === 16);
{ let bad = 0; for (let i = 0; i < 4000; i++) { const p = { x: (Math.random() - 0.5) * 2900, z: (Math.random() - 0.5) * 2900 }; if (!C.shore(p)) continue; if (!C.land(p.x, p.z) || C.near(p.x, p.z, p.x, p.z).some((b) => b.y1 > 1.2 && b.y0 < 1 && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1)) bad++; } ok('물에서 옮긴 자리는 늘 건물 밖 땅 ' + bad, bad === 0); }
// 강 한가운데로 떨어지기
for (const [n, x, z] of [['본류', 308, 110], ['지류', -100, -462], ['꺾이는 곳', 480, -480]]) {
  put(x, 40, z, [6, 0, 0]); G.setChar(0); let drowned = 0, was = 0; S.hp = S.hpMax;
  run(9, () => { if (S.sink > 0 && !was) drowned++; was = S.sink > 0; });
  ok(`${n}에 빠지면 한 번만 허우적대고 뭍으로 (${S.p.x | 0}, ${S.p.z | 0})`, drowned === 1 && C.land(S.p.x, S.p.z) === 1 && S.p.y < 1.3 && S.ground);
}
// 다리 밑과 안벽에서는 위로 솟지 않는다
put(308, -3, 40, [0, 0, -12]); let top = -9; run(0.6, () => { top = Math.max(top, S.p.y); }); ok('물 쪽에서 다리 밑에 부딪혀도 위로 튀지 않음 ' + top.toFixed(1), top < 0);
run(6);
// 다리 위: 걸어서 건너고, 어디서든 줄이 걸린다
for (const [n, ax, line, a, b] of [['현수교', 1, 22, 240, 376], ['아치교', 0, 22, -508, -416]]) {
  const yaw = ax ? Math.PI / 2 : 0; let hit = 0, all = 0;
  for (let s = a; s <= b; s += 6) for (const y of [1, 8]) { ax ? put(s, y, line) : put(line, y, s); G.cam.yaw = yaw; S.wish.set(0, 0, 0); all++; if (G.findAnchor()) hit++; }
  ok(`${n} 위에서 줄 걸 자리 ${hit}/${all}`, hit > all * 0.85);
  ax ? put(a, 0.98, line) : put(line, 0.98, a); G.cam.yaw = yaw; S.swing = false; G.keys.KeyW = G.keys.ShiftLeft = true; let low = 9; run(24, () => { G.cam.yaw = yaw; low = Math.min(low, S.p.y); }); G.keys.KeyW = G.keys.ShiftLeft = false; S.swing = true;
  const went = (ax ? S.p.x : S.p.z) - a; ok(`${n}를 걸어서 건넘 ${went.toFixed(0)}m, 최저 ${low.toFixed(2)}`, went > 60 && low > 0.9);
}
// 강가에서 40초: 차는 물에 들어가지 않고 다리와 강변로를 달린다. 몇 대는 다리로 가는 길에 세워 둔다
const three = G.cars.filter((c) => !c.off && !c.evc).slice(0, 3); three.forEach((c, i) => { c.call([160 + i * 22, 22, 0], { axis: 1, dir: 1, lane: 22 }, true); G.mods.carsMod.place(c); }); // 길을 옮길 때는 게임의 길(c.call → regroup)로: 값만 바꾸면 무리에는 옛 길로 남아, 그 차가 교차로에서 돌 때 무리를 찾다 죽는다
put(242, 0.98, 100); S.hp = S.hpMax; let wetCar = 0, deck = 0, move = 0, wetMan = 0;
run(40, (i) => { S.p.set(242, 0.98, 66 + 44 * Math.sin(i / 400)); S.prev.copy(S.p); S.v.set(0, 0, 0); S.hp = S.hpMax; for (const c of three) if (c.plan?.k && !c.arc) c.plan.k = 0; /* 세워 둔 셋은 교차로 둘(198, 242)에서 돌지 않고 다리로 간다: 셋 다 돌아 나가면 다리 위의 차가 0 이었다 */ if (i < 240 || i % 6) return;
  for (const c of G.cars) if (!c.off && !c.evc) { const t = c.b.translation(), l = C.land(t.x, t.z); if (t.y > -3 && !l) wetCar++; if (l === 2) deck++; if (c.now > 3) move++; }
  for (const p of G.crowd) if (p.st !== 'off' && p.st !== 'doll' && !C.land(p.p.x, p.p.z)) wetMan++; });
ok(`강가의 차: 물 위 ${wetCar}, 다리 위 ${deck}, 달린 횟수 ${move}`, wetCar === 0 && deck > 0 && move > 300); ok('시민은 물에 들어가지 않는다 ' + wetMan, wetMan === 0);
// 지도 자리
{ const o = []; for (let i = 0; i < 300; i++) { G.orbs[0].position.set(0, 0, 0); G.mods.orbsMod.placeOrb(G.orbs[0], S.p); o.push(G.orbs[0].position.clone()); } ok('빛 구슬은 땅이나 다리 위에만', o.every((p) => C.land(p.x, p.z))); }
console.log('끝'); process.exit();
