// 술래의 사슬 잡기(F): 손은 안 닿고 사슬은 닿는 거리, 줄 타는 중, 벽 뒤, 너무 먼 곳, 재사용 대기, 참가자와 방장 사이
import { G, E, key } from './env.mjs';
const { S, net, mods: { tag } } = G, T = tag.TAG, V3 = S.p.constructor;
let bad = 0; const ok = (t, v) => { console.log(v ? '통과' : '실패', t); if (!v) bad++; };
const tap = (c) => { key(c); key(c, false); }, run = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); G.frame(1 / 60); } };
G.pause(true); G.start(); tag.startTag(); run(3);
let q = T.bots[0], at = new V3();
// 도망자 하나를 도로 위 공중에 세워 두고 나를 d 미터 뒤에 둔다. 나머지 둘은 멀리 치운다
const hold = (d, free) => {
  T.bots.forEach((b, i) => { b.p.copy(at); if (i) b.p.y += 400 + i * 50; const s = net.players.get(b.id).R.S; s.p.copy(b.p); });
  if (!free) { S.p.copy(at).add(new V3(0, 0, -d)); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = false; }
  const e = net.players.get(q.id).R.S.p.clone().sub(S.p); G.cam.yaw = Math.atan2(e.x, e.z); G.cam.pitch = -Math.atan2(e.y, Math.hypot(e.x, e.z));
};
// 봇 자리는 매번 다르다. 강가나 건물 옆이면 사슬 길이 막히고 구역 밖이면 되돌려지므로, 가까운 구역 안쪽 도로 위로 옮긴다
const C = G.mods.cityMod, inZone = (x, z) => C.land(x, z) === 1 && C.zoneAt(x, z) === T.zone;
const tower = () => G.boxes.find((b) => b.y0 < 1 && b.y1 > 20 && b.x1 - b.x0 > 8 && b.z1 - b.z0 < 19 && inZone(b.x0, b.z0 - 5) && inZone(b.x1, b.z1 + 5));
const spot = () => {
  const i = Math.floor(q.p.x / 44), j = Math.round(q.p.z / 44);
  for (let r = 0; r < 20; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
    at.set((i + a + 0.5) * 44, 14, (j + b) * 44);
    if ([5, 0, -20, -40].every((d) => inZone(at.x, at.z + d))) return;
  }
  throw new Error('구역 안에 도로가 없음');
};
const round = (it = 0) => { tag.startTag(); run(2); Object.assign(T, { it, head: 0, t: 170, cd: 0 }); T.out.clear(); q = T.bots[0]; spot(); run(30, () => hold(20)); }; // 옮긴 자리로 위치 보간이 따라올 때까지 기다린다
const go = (d, n = 40) => { run(2, () => hold(d)); tap('KeyF'); let hook = 0; run(n, () => { hold(d); if (S.hook.on && !S.hook.zip) hook++; }); return hook; };

round(); let h = go(20); ok(`20m 도망자를 F 로 잡음 (사슬 ${h}프레임)`, T.out.has(1) && h > 10 && h < 40 && net.players.get(1).R.S.bound);
ok('재사용 대기 표시', T.cd > 0 && !E('sk').hidden && E('skn').textContent === '사슬 잡기');
round(); run(30, () => hold(20)); ok('안내 문구, 누르지 않으면 안 잡힘', E('hint').textContent.includes('사슬') && !T.out.size); 
round(); go(30); ok('30m 는 닿지 않음', !T.out.size && T.cd > 0); const cd = T.cd; tap('KeyF'); run(1, () => hold(20)); ok('대기 중에는 다시 못 던짐', T.cd < cd && !S.hook.on); 
round(); run(200, () => hold(20)); tap('KeyF'); run(20, () => hold(20)); ok('대기가 끝나면 다시 던짐', T.out.has(1));
for (const H of ['L', 'R']) { round(); run(2, () => hold(18)); Object.assign(S.rope, { on: true, hand: H, btn: 0, t: 1, L: 30, min: 5 }); S.rope.a.copy(S.p).y += 25; S.rope.phys.copy(S.rope.a); S.rope2.on = true; tap('KeyF'); const o = S.hook.hand !== H && S.rope.on && !S.rope2.on; run(20, () => hold(18)); ok(`${H === 'L' ? '왼' : '오른'}손 줄을 탄 채 반대 손으로 잡음`, o && S.rope.on && T.out.has(1)); S.rope.on = false; }
{ // 건물 뒤
  round(); const b = tower();
  if (b) { at.set((b.x0 + b.x1) / 2, 14, b.z1 + 2); const d = b.z1 - b.z0 + 4; run(30, () => hold(d)); tap('KeyF'); run(30, () => hold(d)); ok(`건물 너머 ${d.toFixed(0)}m 는 안 잡힘`, !T.out.has(1)); } else ok('건물을 못 찾음', false);
}
round(1); T.head = 5; tap('KeyF'); ok('도망자는 F 로 던지지 못함', !S.hook.on && T.prey === null); 
round(); T.head = 3; run(2, () => hold(20)); tap('KeyF'); ok('추격 시작 전에는 못 던짐', !S.hook.on);
// 참가자가 술래: 방장에게 알리고, 방장은 말이 되는 거리만 받는다
round(); const sent = []; net.up = { open: true, send: (m) => sent.push(m) }; run(2, () => hold(20)); tap('KeyF'); run(30, () => hold(20)); net.up = null; const tc = sent.filter((m) => m.t === 'tc');
ok(`참가자 술래는 방장에게 한 번 알림 ${JSON.stringify(tc)}`, tc.length === 1 && tc[0].i === 1 && !T.out.size);
round(1); { const me = S.p, two = net.players.get(2).R.S.p; T.it = 1; const a = net.players.get(1).R.S.p;
  const put = (d) => { T.bots.forEach((b) => b.p.copy(at)); T.bots[1].p.x += d; T.bots[2].p.y += 400; T.bots.forEach((b) => net.players.get(b.id).R.S.p.copy(b.p)); me.copy(at).y += 300; };
  put(80); tag.claim(1, 2); run(1); const far = T.out.has(2); put(26); tag.claim(1, 2); run(1); ok('방장: 80m 주장은 버리고 26m 는 받음', !far && T.out.has(2)); }
// 가까이 가면 손으로도 잡힌다
round(); run(20, () => hold(3)); ok('3m 는 그냥 닿아서 잡힘', T.out.has(1));
console.log(bad ? `실패 ${bad}` : '모두 통과'); process.exit(bad ? 1 : 0);
