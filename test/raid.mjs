// 재료, 기술 강화, 레이드. 묶음 이름을 주면 그것만: craft first5 last5 gim0~gim9 dmg flow show fin half
import { G, key } from './env.mjs';
const S = G.S, { raid: R, craft: C, boss: Q, stats: X, combat: K, foes: F, events: E, tag: T } = G.mods, only = process.argv[2], on = (x) => !only || only === x;
G.pause(true);
const ok = (n, c, d = '') => { console.log(c ? '통과' : '실패', n, d); if (!c) process.exitCode = 1; },
  run = (t, f, dt = 1 / 30) => { for (let i = 0; i < t / dt; i++) { G.frame(dt); if (f?.()) return i * dt; } return t; },
  give = (n) => X.me().mat.fill(n),
  TL = G.mods.tale, nap = (ms = 20) => new Promise((r) => setTimeout(r, ms)), $t = (i) => document.getElementById(i).children[1].textContent,
  toFight = () => { run(40, () => R.RAID.st !== 'intro'); run(0.4); }, // 대면과 등장을 지나 싸움이 시작되고 0.4초 뒤
  cast = async () => { G.frame(1 / 30); await TL.prep('duel'); await nap(); }, // 레이드에 들어서는 첫 프레임에 배우를 부른다. 다 올 때까지 기다린다
  talk = () => { const r = TL.peek(); return r && r.acts && r.i >= 0 ? r : null; };
if (on('craft')) {
  G.setChar(0); G.start();
  const k = 'neonhartSlots';
  localStorage[k] = JSON.stringify({ v: 2, solo: [{ c: 0, lv: 4, xp: 3, add: [1, 1, 1, 0, 0], made: 5, play: 9 }, null, null], multi: [null, null, null], sel: { solo: 0, multi: null }, tab: 'solo' });
  X.load(); X.pick('solo', 0);
  ok('재료가 없던 때의 저장을 그대로 읽음', X.me().lv === 4 && X.me().mat.length === 10 && !X.me().mat.some(Boolean) && X.me().up.join() === '0,0,0,0,0');
  const base = { ...C.skillAt(0) };
  ok('재료가 모자라면 강화되지 않음', !C.upgrade(0) && X.me().up[0] === 0 && C.lack(0).length > 0);
  give(500); const want = C.cost(0, 0);
  ok('강화하면 정해진 만큼만 재료가 줄어듦', C.upgrade(0) && want.every(([m, n]) => X.me().mat[m] === 500 - n));
  ok('강화한 기술은 더 세고 빨리 돌아옴', C.skillAt(0).dmg > base.dmg && C.skillAt(0).cd < base.cd && K.SK[0][0].dmg === base.dmg);
  X.save(); X.load(); X.pick('solo', 0);
  ok('다시 불러와도 재료와 강화가 남음', X.me().up[0] === 1 && X.me().mat[1] === 500 - want.find(([m]) => m === 1)[1]);
  give(9999); for (let i = 0; i < 5; i++) for (let j = 0; j < 12; j++) C.upgrade(i);
  ok('최고 10단계에서 멈춤', X.me().up.every((u) => u === 10) && !C.upgrade(4) && G.me.ch.cd < G.CHARS[0].cd);
  const got = new Set(); for (const l of [...['terror', 'jack', 'raid', 'chase', 'patrol', 'relief'].map((q) => C.forEvent(q, 1)), ...[0, 1, 2].map(C.forFoe), C.forBoss(10, [0]), [[6, 1]]]) for (const [m] of l) got.add(m);
  ok('재료 10종을 모두 얻을 수 있음', got.size === 10);
  let bad = 0; for (let i = 0; i < 5; i++) for (let n = 0; n < 10; n++) for (const [m, q] of C.cost(i, n)) if (!(q > 0) || !C.MAT[m]) bad++;
  ok('강화 재료 표에 빈 값이 없음', !bad); X.wipe();
}
for (let k = 0; k < 10; k++) {
  if (!on(k < 5 ? 'first5' : 'last5')) continue;
  G.setChar(k % 5); G.start(); run(0.2); S.hpMax = S.hp = 1e6; G.view = 0;
  const nm = Q.BOSS[k].ko, won = X.me().won[k], used = new Set(); let core = X.me().mat[8], nan = 0, out = 0;
  R.request(0, 'now', k); await R.ready(); await cast();
  const b = R.B, du = { from: 9, say: 0, gap: 0, man: -9, both: 0 }, see = () => { const r = talk(), t = R.RAID.t; if (r) { const [a, h] = r.acts.map(([x]) => x.B.root.position); du.from = Math.min(du.from, t + R.RAID.h); du.say = Math.max(du.say, r.say); if (t > -2) du.gap = Math.hypot(a.x - h.x, a.z - h.z); } if (b.man?.root.visible) t > 2.9 ? du.both++ : (du.man = t); };
  run(40, () => (see(), R.RAID.st !== 'intro')); run(0.4);
  ok(`${nm}: 사람의 몸으로 마주 서서 말을 주고받고, 조각을 쓴 몸이 사라진 다음에 거인이 나옴`, du.from < 0.1 && du.say === 2 && du.gap > 2 && du.gap < 2.6 && du.man > 1.9 && du.man < 2.9 && !du.both && !G.G.tale && b.hold === 0, `말 ${du.say}, 사이 ${du.gap.toFixed(2)}m, 사람 ${du.man.toFixed(2)}초까지`);
  const st = R.RAID.st, on1 = G.mods.raid.B.st, seq = R.B.seq;
  for (const h of [0, 1]) { if (h) R.takeHit(R.B.max * 0.55); run(h ? 34 : 26, () => { S.hp = 1e6; S.p.set(R.RAID.p.x + 9, 0.98, R.RAID.p.z); S.v.set(0, 0, 0); if (R.B.at < 0.05 && R.B.act) used.add(R.B.act); if (![R.B.p.x, R.B.p.y, R.B.p.z, R.B.yaw, S.hp].every(Number.isFinite)) nan++; const x = R.B.p.x - Math.round(R.B.p.x / 44) * 44, z = R.B.p.z - Math.round(R.B.p.z / 44) * 44; if (!R.B.air && Math.max(Math.abs(x), Math.abs(z)) < 14.6) out++; R.RAID.wreck = 5; }, 1 / 20); }
  const ph = R.B.ph; for (let i = 0; i < 40 && R.RAID.st === 'fight'; i++) R.takeHit(R.B.max / 20); run(0.3);
  const end = R.RAID.st, fa = { from: 99, say: 0, want: 0, low: 9, near: 0 };
  for (let i = 0; i < 60 && R.RAID.st === 'end'; i++) { run(0.5, () => { const r = talk(); if (!r) return; const [a, h] = r.acts.map(([x]) => x.B); fa.from = Math.min(fa.from, R.RAID.t); fa.say = Math.max(fa.say, r.say); fa.want = TL.SCENE.duel[0].say.length; fa.low = Math.min(fa.low, a.hd.getWorldPosition(S.p.clone()).y); fa.near = Math.hypot(a.root.position.x - h.root.position.x, a.root.position.z - h.root.position.z); }); await nap(1); } // 처치 연출(마지막 말의 길이만큼)과 결과를 보는 시간. 길어도 30초
  ok(`${nm}: 거인이 무너진 자리에 사람이 주저앉아 마지막 말을 하고, 끝나면 무대가 비워짐`, fa.from > 2.5 && fa.from < 3.7 && fa.say === fa.want && fa.want > 0 && fa.low < 1.35 && fa.near > 1.5 && fa.near < 2.4 && TL.peek()?.n === (k ? undefined : 'c0') && !b.man, `말 ${fa.say}/${fa.want}, ${fa.from.toFixed(2)}초부터, 머리 높이 ${fa.low.toFixed(2)}m, 사이 ${fa.near.toFixed(2)}m`);
  ok(`${nm}: 등장, 공격 ${R.B.seq}번, 폭주, 격파, 보상`, st === 'fight' && on1 === 'on' && R.B.seq - seq > 6 && ph === 2 && end === 'end' && R.RAID.st === 'off' && X.me().won[k] === won + 1 && X.me().mat[8] > core && !nan && !out && !G.boss, `${st} ${end} ${R.RAID.st} 이상값 ${nan} 건물 속 ${out}`);
}
// 기믹: 빌런마다 풀면 큰 빈틈, 놓치면 벌, 가만히 있어도 끝남. 다른 공격은 막아 두고 기믹만 본다
const Gm = R.gimmick, M = Gm.M, B = R.B, sum = () => [...Gm.MT.m.values()].reduce((a, r) => a + r.d, 0);
const go = (t, f) => run(t, () => { now += 1 / 30; B.cool = 99; return f?.(); }),
  put = (x, z, y = 0.98) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); },
  look = (p) => (G.cam.yaw = Math.atan2(p.x - S.p.x, p.z - S.p.z)),
  tap = (k) => { key(k); G.frame(1 / 30); key(k, false); G.frame(1 / 30); },
  hit = (p) => { look(p); G.frame(1e-4); F.strike(S.p, { x: Math.sin(G.cam.yaw), y: 0, z: Math.cos(G.cam.yaw) }, 1.5, 4, 10, {}); go(0.3); },
  strike = (d) => F.strike(S.p, { x: Math.sin(G.cam.yaw), y: 0, z: Math.cos(G.cam.yaw) }, 3, 9, d, {}),
  mash = () => { let n = 0; while (M.tie.has(0) && n < 40) { tap(n++ % 2 ? 'Space' : 'KeyA'); go(0.05); } return n; },
  hide = () => { const p = M.p[0], l = Math.hypot(p.x - B.p.x, p.z - B.p.z); put(p.x + ((p.x - B.p.x) / l) * 2.6, p.z + ((p.z - B.p.z) / l) * 2.6); },
  bare = () => { for (let a = 0; a < 6.3; a += 0.3) if (M.p.every((p) => Math.cos(Math.atan2(p.x - B.p.x, p.z - B.p.z) - a) < 0.6)) return put(B.p.x + Math.sin(a) * 9, B.p.z + Math.cos(a) * 9); }, // 아무것도 가리지 않는 자리
  // 시작부터 끝까지. f 는 매 프레임 할 일. 돌려주는 값: 푼 수, 놓친 수, 잃은 체력, 빈틈, 걸린 시간
  play = (w, f, z = 10, max = 45) => { go(8, () => !(B.down > 0)); put(B.p.x, B.p.z + z); S.hp = 1e6; S.iv = 0; look(B.p); const g = M.g, n = M.f, h0 = S.hp; B.at = 99; B.air = null; Gm.startGim(w); let low = S.hp; const t = go(max, () => { low = Math.min(low, S.hp); f?.(); low = Math.min(low, S.hp); return !M.s && !M.tie.size && !(M.got & 1); }); return { g: M.g - g, f: M.f - n, hurt: h0 - low, down: B.down, t }; };
// 방장이 보낸 기믹 소식을 적어 두었다가, 참가자가 되어 같은 때에 받아 본다
const N = G.mods.netMod, net = N.net;
let now = 0, tape = null;
const record = (f) => { tape = []; net.host = true; net.conns.set(4, { open: true, send: (m) => m.t === 'bg' && tape.push([now, JSON.parse(JSON.stringify(m))]) }); now = 0; const r = f(); net.conns.delete(4); net.host = false; return [r, tape]; },
  replay = (L) => {
    const sent = []; let i = 0, down = 0, tied = false, bad = 0; net.up = { open: true, send: (m) => m.t === 'bg' && sent.push(m) }; B.down = 0; B.tp.copy(B.p); B.air = null; Gm.openGim(); put(B.p.x, B.p.z + 10); look(B.p); S.hp = 1e6; now = L[0][0];
    go(L.at(-1)[0] - now + 0.3, () => { while (L[i]?.[0] <= now) N.fromHost(L[i++][1]); down = Math.max(down, B.down); tied ||= M.tie.size > 0; if (![S.p.x, S.p.y, S.p.z, S.hp, B.p.x, B.p.y, B.p.z, B.yaw].every(Number.isFinite)) bad++; });
    const end = L.filter(([, m]) => m.w !== 'd').at(-1)[1], r = { same: ['n', 's', 'g', 'f'].every((k) => M[k] === end[k]), down, tied, want: L.some(([, m]) => m.q?.length), bad, me: sent.some((m) => m.w === 'me'), sum: sum(), late: false };
    // 도중에 들어온 사람: 진행 중인 상태 하나만 받는다
    const mid = L.filter(([, m]) => m.s > 0); Gm.openGim(); const m = mid[mid.length >> 1][1]; Gm.gotGim(m); go(1); r.late = M.n === m.n && M.s === m.s && B.down < down + 0.01 && M.g === m.g;
    // 첫 소식만 받고 가만히 있으면 내 몸이 맞은 것을 스스로 알린다
    sent.length = 0; Gm.openGim(); put(B.p.x, B.p.z + 10); S.iv = 0; Gm.gotGim(mid[0][1]); go(1.8); r.told = sent.map((q) => q.w);
    net.up = null; B.down = 0; Gm.openGim(); return r;
  };
const solve = [
  () => { const a = play(0, () => M.tie.has(0) && mash()), b = play(1, () => put(B.p.x, B.p.z + 10, 9)); return [a, b]; },
  () => [play(0, () => (M.s === 1 ? put(B.p.x, B.p.z + 16) : M.got & 1 ? (put(B.p.x, B.p.z + B.rad + 1.4), hit(B.p)) : M.p.some((p) => p.h) && put(M.p.find((p) => p.h).x, M.p.find((p) => p.h).z)))],
  () => [play(0, () => { put(B.p.x - Math.sin(B.yaw) * 4, B.p.z - Math.cos(B.yaw) * 4); look(B.p); if (M.s === 2) strike(B.max * 0.004); })],
  () => [play(0, () => { if (M.u > 0.9 && M.s) { const p = M.p[0]; put(p.x, p.z + B.rad + 1.4); hit(p); } })],
  () => [play(0, () => M.s && hide())],
  () => [play(0, () => { const p = M.p.find((q) => q.h); if (p) { put(p.x, p.z + 2); hit(p); } })],
  () => [play(0, () => M.s === 2 && look(B.p))],
  () => [0, 1, 2].map(() => play(undefined, () => { const p = M.p.find((q) => !q.h); if (M.s && p) put(p.x + 2, p.z); })),
  () => [play(0, () => M.s === 2 && hide())],
  () => [play(0, () => { const p = M.p.find((q) => q.h); if (p) put(p.x, p.z, 1.9); })],
];
for (let k = 0; k < 10; k++) {
  if (!on('gim' + k)) continue;
  G.setChar(0); G.start(); run(0.2); S.hpMax = S.hp = 1e6;
  R.request(0, 'now', k); await R.ready(); toFight();
  const nm = Q.BOSS[k].ko, [a, L1] = record(solve[k]), z = a.at(-1), [idle, L2] = record(() => play(k === 7 ? undefined : 0, () => (k === 4 || k === 8) && M.p.length ? bare() : k === 6 && M.s === 2 && !Gm.I.done && (G.cam.yaw = Math.atan2(S.p.x - B.p.x, S.p.z - B.p.z)), k === 7 ? 34 : 10)), T0 = `${z.t.toFixed(1)}초`;
  ok(`${nm}: 풀면 큰 빈틈`, z.g === 1 && z.down > 4.5 && !M.s && a.every((x) => !x.f), `${T0} 빈틈 ${z.down.toFixed(1)}초 풂 ${z.g} 놓침 ${z.f} 단계 ${M.s}`);
  ok(`${nm}: 가만히 있으면 다치고 빈틈이 없음`, idle.g === 0 && idle.f > 0 && idle.hurt > 5 && idle.t < 45 && !M.s && !M.tie.size && S.hp > 0, `${idle.t.toFixed(1)}초 피해 ${idle.hurt.toFixed(0)}`);
  { go(8, () => !(B.down > 0)); const w = replay(L1), l = replay(L2); ok(`${nm}: 참가자 화면에서도 같은 기믹이 풀리고 놓쳐짐`, w.same && l.same && w.down > 4.5 && !(l.down > 0) && w.tied === w.want && l.tied === l.want && !w.bad && !l.bad && w.me && l.me && (k || l.told.includes('tie')), `빈틈 ${w.down.toFixed(1)}초, 소식 ${L1.length}+${L2.length}개, 묶임 ${w.tied}/${l.tied}, ${w.same}${l.same}`); ok(`${nm}: 기믹 도중에 들어와도 이어짐`, w.late && l.late); }
  if (k === 4) { let hurt = false; const w = play(0, () => { bare(); if (M.u > 4 && !hurt) (hurt = true), (S.hp = 1); }); ok('그라흐: 눈보라에 쓰러지면 버틴 것이 아님', R.RAID.falls === 1 && w.g === 0 && w.f === 1, `${w.g} ${w.f}`); go(9); }
  if (k === 0) { const w = play(1); ok('볼가: 해일을 넘지 못하면 맞음', w.g === 0 && w.hurt > 10, w.hurt.toFixed(0)); }
  if (k === 1) { play(0, () => M.s === 2 && !(M.got & 1) ? put(M.p.find((p) => p.h)?.x ?? 0, M.p.find((p) => p.h)?.z ?? 0) : M.got & 1 && tap('KeyF')); ok('모르텐: 약병을 마시면 감염이 나음', !(Gm.I.v > 0) && !(M.inf & 1)); }
  if (k === 2) { const d = () => { const h = B.hp; put(B.p.x, B.p.z + B.rad + 1.4); look(B.p); G.frame(1e-4); strike(100); return h - B.hp; }; go(8, () => !(B.down > 0)); const c = d(); ok('바르곤: 닫힌 갑옷은 피해를 크게 줄임', c > 20 && c < 60, c.toFixed(0)); }
  if (k === 3) { let n = 0; const w = play(0, () => { if (M.u > 0.9 && M.p[1]?.h && !n) { put(M.p[1].x, M.p[1].z + B.rad + 1.4); hit(M.p[1]); n = M.tie.has(0) ? mash() : -1; } }); ok('벨라도르: 가짜를 치면 터지고 실에 묶이며 연타로 풀림', n > 5 && w.hurt > 10, `연타 ${n}번`); }
  if (k === 5) { const h = (B.hp = B.max * 0.5); play(0); ok('로젤린: 회복은 한 번에 4%까지', B.hp > h && B.hp <= h + B.max * 0.0401, (((B.hp - h) / B.max) * 100).toFixed(1) + '%'); }
  if (k === 5) { go(8, () => !(B.down > 0)); Gm.startGim(0); go(1.2); const [a, b] = M.p.map((p, i) => [p, M.p[(i + 1) % 3]]).sort((x, y) => Math.hypot(x[0].x - x[1].x, x[0].z - x[1].z) - Math.hypot(y[0].x - y[1].x, y[0].z - y[1].z))[0], d = Math.hypot(a.x - b.x, a.z - b.z), h = [a.h, b.h]; put((a.x + b.x) / 2, (a.z + b.z) / 2); look(a); G.frame(1e-4); F.strike(S.p, { x: 0, y: 0, z: 1 }, d / 2, 9, 10, {}); go(0.2); ok('로젤린: 범위 공격은 범위 안의 꽃봉오리를 모두 맞힘', a.h === h[0] - 1 && b.h === h[1] - 1, `${h} → ${a.h},${b.h}`); go(25, () => !M.s); }
  if (k === 0 || k === 4) {
    // 묶인 동료를 때려서 풀어 준다
    go(9, () => !M.s && !(B.down > 0)); const at = [B.p.x, 0.98, B.p.z + 13], N = G.mods.netMod, st = { ...N.pack(), id: 1, c: 1, n: '동료', p: at, v: [0, 0, 0] }; let ts = 1; const stay = () => N.gotState(1, { ...st, ts: (ts += 25) });
    stay(); R.request(1, 'join', k); Gm.startGim(0); if (!k) M.id = 1; Gm.gimDo(1, { w: 'tie', n: M.n }); const tied = M.tie.has(1), g = M.g; let n = 0;
    go(4, () => { stay(); put(B.p.x + (k ? 2 : 1.5), B.p.z + (k ? 13 : 7)); look(k ? { x: at[0], z: at[2] } : { x: B.p.x, z: S.p.z }); if (n++ % 10 === 0) strike(10); return !M.tie.has(1); });
    ok(`${nm}: 묶인 동료를 때려서 풀어 줌`, tied && !M.tie.has(1) && n < 90 && (k || M.g === g + 1), `${(n / 30).toFixed(1)}초`); R.request(1, 'leave', k); N.drop(1);
    go(12, () => !M.s);
  }
  // 싸움 중에 망가진 메시지가 와도 상태가 그대로다. 제대로 된 상태는 그대로 옮겨진다
  go(8, () => !(B.down > 0)); put(B.p.x, B.p.z + 20); Gm.startGim(k ? undefined : 0); go(0.3);
  const was = JSON.stringify(Gm.snap()), junk = [null, NaN, -1, 1e99, 'x', [], {}, [[1]], [[NaN, 1, 1]], true];
  for (const x of junk) { for (const q of ['n', 's', 'u', 'i', 'v', 'w', 'g', 'f', 'p', 'q', 'b']) { const m = { ...JSON.parse(was), [q]: x }; if (!(q === 'i' && x === -1) && !(q === 'w' && x === 'd') && !(Array.isArray(x) && !x.length && 'pq'.includes(q))) Gm.gotGim(m); } Gm.gotGim(x); for (const w of ['me', 'tie', 'pull', 'cut', 'hit', 'bad', 'ok', 'use', 'inf']) { Gm.gimDo(3, { w, n: M.n, i: x, v: x, b: x }); Gm.gimDo(0, { w: x, n: x }); } Gm.gotGim({ t: 'bg', w: 'd', u: x, l: x }); }
  ok(`${nm}: 망가진 기믹 메시지를 견딤`, JSON.stringify(Gm.snap()) === was); Gm.gotGim(JSON.parse(was)); ok(`${nm}: 받은 상태가 보낸 상태와 같음`, JSON.stringify(Gm.snap()) === was);
  const $ = (id) => document.getElementById(id); run(0.4); const seen = !$('dps').hidden && $('dpsh').textContent === '딜량' && $('dpn0').textContent === G.CHARS[0].name && /^[\d.]+만?$/.test($('dpd0').textContent) && $('dp1').hidden === Gm.board().length < 2 && (!$('gim').hidden === !!Gm.gimText());
  R.takeHit(1e9); run(1.2); ok(`${nm}: 미터기가 화면에 나오고 끝나면 결과로 남음`, seen && !$('dps').hidden && $('dpsh').textContent === '전투 결과' && /가장 많이 준 사람 {2}\S+\n가장 많이 맞은 사람 {2}.+\n풀어낸 기믹 \d+번, 놓친 기믹 \d+번/.test($('dpsf').textContent), $('dpsf').textContent.replaceAll('\n', ' / ')); ok(`${nm}: 기믹 도중에 쓰러져도 정리됨`, R.RAID.st === 'end' && !M.s && !M.tie.size && !M.p.length && Gm.board()[0]?.d > 0); R.stopRaid(); run(0.2); if (!$('dps').hidden) ok(`${nm}: 미터기가 치워짐`, false);
}
if (on('dmg')) {
  // 피해의 갈래마다 미터기 합이 잃은 체력과 같다
  G.setChar(1); G.start(); run(0.2); R.request(0, 'now', 0); await R.ready(); toFight(); S.hpMax = S.hp = 1e6; const L = [];
  const by = (n, t, d, f, y = 0.98) => { const h = B.hp, m = sum(); go(t, () => { put(B.p.x, B.p.z + d, y); look(B.p); S.energy = 100; f?.(); }); L.push([n, h - B.hp, sum() - m]); };
  while (!S.swing) { key('KeyT'); key('KeyT', false); }
  by('기관포', 1, 14, () => (S.trig = true)); S.trig = false; S.mcd = 0; look(B.p); G.mods.flyer.volley(); by('유도탄', 3, 14);
  while (!S.fight) { key('KeyT'); key('KeyT', false); }
  for (let i = 0; i < 4; i++) { S.sk[i] = 0; S.cast = null; K.useSkill(i); by('스킬 ' + (i + 1), 2.5, B.rad + 1.6); }
  ok('기관포, 유도탄, 스킬이 모두 미터기에 잡힘', L.every(([n, h, m]) => (h > 0 || /스킬/.test(n)) && Math.abs(h - m) < 0.01) && L.filter((x) => x[1] > 0).length > 4, L.map(([n, h]) => `${n} ${h.toFixed(0)}`).join(', ')); R.stopRaid(); run(0.2);
}
if (on('flow')) {
  G.setChar(0); G.start(); run(0.2);
  R.request(0, 'now', 0); toFight(); const m = R.B.max;
  let hp = R.B.hp; S.p.set(R.B.p.x + R.B.rad + 1.2, 0.98, R.B.p.z); S.prev.copy(S.p); G.cam.yaw = -Math.PI / 2; K.attack(); run(0.5); ok('평타가 큰 빌런에게 맞음', R.B.hp < hp, (hp - R.B.hp).toFixed(0));
  hp = R.B.hp; F.strike(S.p, { x: -1, y: 0, z: 0 }, 1, 7, 10, {}); ok('바로 앞 타격 판정', R.B.hp < hp);
  hp = R.B.hp; F.strike({ x: R.B.p.x + 30, y: 1, z: R.B.p.z }, { x: -1, y: 0, z: 0 }, 3, 7, 10, {}); ok('먼 타격은 맞지 않음', R.B.hp === hp);
  // 실제 조작처럼 때리면서 이길 수 있는지: 전투 모드로 달려가 평타와 기술을 쓰고 가끔 피하는 서툰 영웅. 세 번 쓰러지면 진다
  const tries = [];
  for (let n = 0; n < 3 && !tries.some((x) => x.ok); n++) {
    if (n) { R.stopRaid(); run(1); R.request(0, 'now', 0); toFight(); }
    S.hp = S.hpMax;
    const t = run(420, () => { while (!S.fight && !S.down && !S.gasp) { key('KeyT'); key('KeyT', false); } const b = R.B, dx = b.p.x - S.p.x, dz = b.p.z - S.p.z, l = Math.hypot(dx, dz); G.cam.yaw = Math.atan2(dx, dz); const danger = b.act && b.at > b.w * 0.45 && b.at < b.w && !(b.down > 0); key('ShiftLeft', l > b.rad + 3 || danger); key('KeyW', !danger && l > b.rad + 1.6); key('KeyS', danger && l < 9); if (danger) { if (S.ground && Math.random() < 0.08) K.dodge(); } else if (l < b.rad + 3) { K.attack(); if (Math.random() < 0.05) K.useSkill((Math.random() * 4) | 0); } return R.RAID.st !== 'fight'; });
    for (const q of ['KeyW', 'KeyS', 'ShiftLeft']) key(q, false);
    tries.push({ ok: R.RAID.ok && R.RAID.falls < 3 && t > 60 && t < 420, s: `${t.toFixed(0)}초, 쓰러짐 ${R.RAID.falls}번, 파괴 ${R.RAID.wreck.toFixed(0)}%, 남은 체력 ${((R.B.hp / R.B.max) * 100).toFixed(0)}%` });
  }
  ok('딜량 미터기의 합이 빌런이 잃은 체력과 같음', Math.abs(sum() - (R.B.max - Math.max(0, R.B.hp))) < 1 && Gm.board()[0].name === G.CHARS[0].name && Gm.MT.t > 60, `${sum().toFixed(0)} / ${R.B.max.toFixed(0)}, ${Gm.MT.t.toFixed(0)}초`);
  ok('레벨 1 혼자서 이길 수 있는 난이도(세 번 안에)', tries.some((x) => x.ok), tries.map((x) => x.s).join(' / '));
  run(40, () => R.RAID.st === 'off');
  R.request(0, 'now', 9); toFight(); const law = E.law[R.RAID.z]; R.RAID.wreck = 99.99; run(1); ok('파괴도가 차면 실패하고 치안이 떨어짐', R.RAID.st === 'end' && !R.RAID.ok && E.law[R.RAID.z] < law - 20); run(7); ok('실패 뒤 정리', R.RAID.st === 'off' && !G.boss);
  R.request(0, 'now', 9); toFight(); const law3 = E.law[R.RAID.z], left = [];
  for (let i = 0; i < 3; i++) { Object.assign(S, { iv: 0, gasp: 0, down: 0, hp: 50 }); K.hurt(1e6, R.B.p); left.push(R.RAID.falls + R.RAID.st); if (i < 2) run(4); }
  ok('합쳐서 세 번 쓰러지면 실패', left.join() === '1fight,2fight,3end' && !R.RAID.ok && E.law[R.RAID.z] < law3, left.join()); run(8);
  R.request(0, 'now', 0); ok('다음 레이드는 기회가 다시 세 번', R.RAID.falls === 0); R.stopRaid();
  G.start(); R.request(0, 'now', 1); run(2); G.start(); ok('다시 시작하면 레이드도 치워짐', R.RAID.st === 'off'); T.startTag(); R.request(0, 'now', 1); ok('술래잡기 중에는 시작되지 않음', R.RAID.st === 'off'); T.stopTag();
}
if (on('show')) {
  // 배우를 제때 읽지 못했을 때(배우를 기다려 주지 않고 프레임만 넘긴다): 대면 없이 등장 → 거인의 첫마디(가까운 화면과 몸짓) → 내 영웅의 대답(어깨 너머)까지 이어지고, 그동안 빌런은 공격하지 않는다. 싸움이 시작된 뒤에는 아무 키나 누르면 곧 조작 화면으로 돌아온다
  const cm = G.camera, b = R.B, $ = (i) => document.getElementById(i), away = () => Math.hypot(cm.position.x - S.p.x, cm.position.z - S.p.z), till = (t) => run(30, () => { S.hp = 1e6; return R.RAID.t >= t; }), open = async (k, c) => { R.stopRaid(); G.setChar(c); G.start(); run(0.2); S.hpMax = S.hp = 1e6; R.request(0, 'now', k); await R.ready(); run(0.1); };
  { /* 이야기 장면을 보던 중에 레이드가 시작돼도 교차로로 옮겨진다: 장면이 도는 프레임에는 S.p 가 무대 자리라 제자리에 남았었다 */ R.stopRaid(); G.setChar(0); G.start(); run(0.2); G.mods.tale.play('c0'); run(0.5); const on0 = !!G.G.tale; R.request(0, 'now', 0); await R.ready(); run(0.3); const d = Math.hypot(S.p.x - R.RAID.p.x, S.p.z - R.RAID.p.z); ok('연출: 이야기 장면 도중에 시작해도 그 장면이 꺼지고 교차로로 옮겨짐', on0 && TL.peek()?.n === 'duel' && Math.abs(d - 25) < 1.5, `장면 ${on0}, 간부에게서 ${d.toFixed(1)}m`); }
  await open(0, 0); const sh = b.show; till(3); const s0 = [b.bars, b.shot, away() > 6]; till(5.4); const s1 = [b.bars, b.shot, b.said, b.act]; till(sh.end - 0.6); const s2 = [b.bars, b.shot, b.said, R.RAID.st, cm.fov < 40];
  ok('연출: 등장, 첫마디, 대답으로 이어짐', s0.join() === 'true,0,true' && s1.join() === 'true,1,1,point' && s2.join() === 'true,2,2,fight,true' && sh.a.length > 5 && sh.b.length > 5 && b.cut > sh.end, [s0, s1, s2].join(' / ') + ` 끝 ${b.cut.toFixed(1)}초`);
  const q0 = b.seq; till(b.hold - 0.1); const q1 = b.seq; till(b.cut + 0.8); const back = [b.bars, away() < 7, cm.fov > 55]; run(8, () => { S.hp = 1e6; return b.seq > q1; });
  ok('연출: 말이 끝날 때까지 공격하지 않다가 끝나면 조작 화면으로 돌아오고 싸움이 시작됨', q1 === q0 && back.join() === 'false,true,true' && b.seq > q1, `공격 ${q0} → ${q1} → ${b.seq}, ${back}`);
  await open(1, 0); till(6.6); const mid = [R.RAID.st, b.bars, b.cut > R.RAID.t + 2]; key('KeyX'); key('KeyX', false); const cut = b.cut - R.RAID.t; run(0.8); ok('연출: 싸움이 시작된 뒤 키를 누르면 곧 돌아옴', mid.join() === 'fight,true,true' && Math.abs(cut) < 0.05 && !b.bars && away() < 7, `${mid} ${cut.toFixed(2)} ${away().toFixed(1)}m`);
  await open(2, 0); till(6.6); const h0 = b.hold; R.takeHit(10); ok('연출: 말하는 도중에 맞으면 곧 공격함', h0 > R.RAID.t + 2 && b.hold === 0, `${h0.toFixed(1)} → ${b.hold}`);
  R.stopRaid(); run(0.1); ok('연출: 도중에 레이드가 치워지면 화면도 돌아옴', !b.bars && R.RAID.st === 'off');
  let quiet = null; for (let k = 0; k < 10 && !quiet; k++) for (let c = 0; c < 5 && !quiet; c++) { await open(k, c); if (!b.show.b) quiet = [k, c]; }
  if (quiet) { till(b.cut + 0.8); ok('연출: 따로 받는 말이 없는 영웅도 첫마디를 듣고 돌아옴', !b.bars && b.said === 2 && away() < 7 && b.cut < 13, `빌런 ${quiet[0]} 영웅 ${quiet[1]} 끝 ${b.cut.toFixed(1)}초`); } else ok('연출: 모든 영웅이 따로 받는 말이 있음', true);
  G.cam.fp = true; await open(3, 1); till(5); const fp = [G.cam.fp, b.bars]; till(b.cut + 0.8); ok('연출: 1인칭은 연출 동안만 3인칭이 되었다가 돌아옴', fp.join() === 'false,true' && G.cam.fp === true && !b.bars, fp.join()); G.cam.fp = false;
  R.stopRaid(); G.start();
}
if (on('show')) {
  // 대면: 레이드의 시계가 음수인 동안 사람의 몸으로 마주 서서 말을 주고받고, 0초에 조각을 가슴에 댄다. 배우는 이야기 장면의 장치가 레이드의 시계를 따라 움직인다
  const b = R.B, cm = G.camera, T0 = () => R.RAID.t, till = (t) => run(60, () => { S.hp = 1e6; return T0() >= t; }), $ = (i) => document.getElementById(i), tapX = (k = 'Enter') => { key(k); key(k, false); }, away = () => Math.hypot(cm.position.x - S.p.x, cm.position.z - S.p.z), N = G.mods.netMod, net = N.net,
    open = async (k, c = 0) => { R.stopRaid(); G.setChar(c); G.start(); run(0.2); S.hpMax = S.hp = 1e6; R.request(0, 'now', k); await R.ready(); await cast(); run(0.1); },
    top = G.me.root.parent, bare = () => !TL.peek() && ['tale', 'taleP', 'cine', 'dof', 'rimAt', 'raidP'].every((n) => !G.G[n]) && !b.man && !b.bars;
  await open(0); const h = R.RAID.h, t0 = T0(), d0 = [R.RAID.st, !!talk(), t0 < 0.2 - h, $t('say') === ''], hero = Math.hypot(S.p.x - G.G.taleP.x, S.p.z - G.G.taleP.z);
  till(1 - h); const d1 = [$t('say') === b.show.a, $('say').children[0].textContent]; till(0.6 - h + b.show.T + 0.5); const d2 = [$t('say') === b.show.b, $('say').children[0].textContent]; till(-0.4); const d3 = [!!talk()?.acts[0][0].kept?.R, $t('say') === '' || !b.show.b];
  till(0.02); const d4 = [!!talk(), b.man.root.visible]; till(1.3); const d5 = [!TL.peek(), b.bars, b.shot, b.man.root.visible, b.cut]; till(2.85); const d6 = b.man.root.visible; till(4.6); const d7 = [b.said, b.act !== 'point']; till(5.2); const d8 = [b.bars, away() < 7, cm.fov > 55]; till(6.3); const q0 = b.seq, t1 = T0(); run(8, () => { S.hp = 1e6; return b.seq > q0; });
  ok('대면: 시계가 음수에서 시작하고 첫마디, 대답, 조각을 쥐는 순간으로 이어짐', d0.join() === 'intro,true,true,true' && h > 6 && h < 13 && d1.join() === 'true,볼가' && d2.join() === 'true,애셔' && d3[0], `${[d0, d1, d2, d3].join(' / ')}, ${h}초`);
  ok('대면: 조각을 대면 레이드의 카메라로 넘어가 사람이 사라지고, 포효 뒤에 곧 조작 화면과 싸움이 시작됨', d4.join() === 'true,true' && d5.join() === 'true,true,0,true,4.6' && !d6 && !d7[0] && d8.join() === 'false,true,true' && R.RAID.st === 'fight' && T0() - t1 < 4, `${[d4, d5, d6, d7, d8].join(' / ')}, 첫 공격 ${(T0()).toFixed(1)}초`);
  // 건너뛰기: 혼자면 조각을 쓰는 순간으로, 함께면 그대로
  await open(3, 1); tapX(); const e0 = T0(); till(2 - R.RAID.h); tapX('KeyW'); const eW = T0(); tapX(); const e1 = T0(); run(0.1); const e2 = [!!talk(), $t('say')]; till(3); ok('대면: 혼자면 Enter 로 조각을 쓰는 순간으로 넘어감(처음 1초는 받지 않고, 다른 키로는 넘어가지 않음)', e0 < 0.3 - R.RAID.h && eW < 2.1 - R.RAID.h && Math.abs(e1 + 0.9) < 0.05 && e2.join() === 'true,' && b.landed, `${e0.toFixed(2)} → ${e1.toFixed(2)}, ${e2}`);
  { await open(3, 1); const st = { ...N.pack(), id: 1, c: 0, n: '동료', p: [S.p.x + 3, 0.98, S.p.z], v: [0, 0, 0] }; let ts = 1; const stay = () => void N.gotState(1, { ...st, ts: (ts += 33) }); stay(); R.request(1, 'join', 3); run(2, stay); const t = T0(); tapX(); run(0.1, stay); const held = T0() - t; run(40, () => (stay(), (S.hp = 1e6), R.RAID.st === 'fight')); for (let i = 0; i < 30 && R.RAID.st === 'fight'; i++) R.takeHit(b.max / 5); st.p = [b.end.x + 4, 0.98, b.end.z]; const mate = net.players.get(1).R.root, go = (x) => run(40, () => (stay(), T0() >= x)); go(3.2); await nap(); go(4.2); const hid = [!!talk(), mate.visible], c0 = b.cut; tapX(); const c1 = [b.cut < c0, T0() < 5]; run(1, stay); const c2 = [b.bars, R.RAID.st, !!TL.peek(), mate.visible];
    ok('대면: 함께면 넘겨지지 않고, 마지막 말은 제 화면에서만 걷히며, 배우와 겹칠 동료의 몸은 그동안만 가려짐', held < 0.2 && hid.join() === 'true,false' && c1.join() === 'true,true' && c2.join() === 'false,end,false,true', `${held.toFixed(2)} / ${hid} / ${c1} / ${c2}`); R.request(1, 'leave', 3); N.drop(1); }
  // 도중에 치워지면 몸, 무대, 카메라가 남지 않는다
  await open(8, 2); R.stopRaid(); run(0.3); const n0 = top.children.length, left = [], two = () => [...(TL.peek()?.cast?.values() ?? [])].map((a) => (a.boss || a.R).root), gone = (L) => L.length === 2 && L.every((o) => !o.visible) && top.children.length === n0; /* 간부의 몸은 다음에 또 쓰려고 감춰만 둔다 */
  for (const t of [-5, -0.5, 0.5, 1.7, 2.5, 3.5]) { await open(8, 2); const L = two(); till(t); R.stopRaid(); const now = bare(); run(0.3); left.push(now && bare() && gone(L) && R.RAID.st === 'off' && away() < 7); }
  for (const t of [1.8, 3.2, 5]) { await open(8, 2); const L = two(); tapX(); toFight(); for (let i = 0; i < 9 && R.RAID.st === 'fight'; i++) R.takeHit(b.max / 5); till(Math.min(t, 3.2)); await nap(); till(t); R.stopRaid(); const now = bare(); run(0.3); left.push(now && bare() && gone(L)); }
  ok('대면: 말하는 중, 조각을 쓰는 중, 거인이 나오는 중, 무너지는 중, 마지막 말 중 언제 그만둬도 몸과 무대와 카메라가 남지 않음', left.every(Boolean), left.join());
  await open(8, 2); G.start(); ok('대면: 다시 시작해도 남지 않음', bare() && R.RAID.st === 'off'); run(0.3);
  // 손님: 방장의 시계를 그대로 따르고, 이상한 값은 걸러 낸다. 늦게 들어왔으면 지난 말은 듣지 않고 이어서 본다
  await open(2, 3); const m = JSON.parse(JSON.stringify(R.raidHi())), H0 = R.RAID.h; R.stopRaid(); G.start(); run(0.2); net.up = { open: true, send() {} };
  const got = async (q) => { R.gotRaid({ ...m, st: 'off' }); run(0.1); R.gotRaid({ ...m, ...q }); await R.ready(); await cast(); run(0.1); };
  await got({ t2: -3 }); const g0 = [T0() > -3 && T0() < -2.6, R.RAID.h === H0, !!talk(), $t('say') !== b.show.a]; tapX(); const g1 = T0() < -2.5; R.gotRaid({ ...m, t2: -1 }); const g2 = Math.abs(T0() + 1) < 0.01; till(1.5); const g3 = b.man?.root.visible;
  const odd = []; for (const q of [{ h: NaN }, { h: 'x' }, { h: -4 }, { h: 1e9 }, { h: undefined }, { t2: -1e4 }]) { await got(q); odd.push(R.RAID.h >= 0 && R.RAID.h <= 30 && T0() >= -35 && Number.isFinite(T0())); }
  await got({ st: 'fight', t2: 20 }); const late = [!!TL.peek(), b.bars]; R.gotRaid({ ...m, st: 'off' }); run(0.1); net.up = null; G.start(); run(0.2);
  ok('대면: 손님은 방장의 시계를 따르고, 늦게 오면 지난 말을 건너뛰며, 이상한 값은 걸러짐', g0.join() === 'true,true,true,true' && g1 && g2 && g3 && odd.every(Boolean) && late.join() === 'false,false' && bare(), `${g0} ${g1} ${g2} ${g3} / ${odd} / ${late}`);
}
if (on('fin') || on('half')) {
  const cm = G.camera, b = R.B, $ = (i) => document.getElementById(i), away = () => Math.hypot(cm.position.x - S.p.x, cm.position.z - S.p.z), till = (t) => run(40, () => { S.hp = 1e6; return R.RAID.t >= t; }), tapX = (k = 'KeyX') => { key(k); key(k, false); }, all = () => X.me().mat.reduce((a, x) => a + x, 0),
    open = async (k, c = 0) => { R.stopRaid(); G.setChar(c); G.start(); run(0.2); S.hpMax = S.hp = 1e6; R.request(0, 'now', k); await R.ready(); toFight(); tapX(); run(0.8); S.p.set(b.p.x + b.rad + 6, 0.98, b.p.z); S.prev.copy(S.p); S.v.set(0, 0, 0); }, // 등장 연출은 건너뛰고 싸움부터
    kill = () => { for (let i = 0; i < 30 && R.RAID.st === 'fight'; i++) R.takeHit(b.max / 5); G.frame(1 / 30); };
  if (on('fin')) {
    // 처치 연출: 마지막 일격의 느린 화면 → 간부마다 다르게 무너지는 거인 → 그 자리에 남은 사람의 마지막 말(이야기 장면의 카메라) → 조작 화면과 보상. 결과와 보상은 그대로다
    await open(0); const won = X.me().won[0], mat = all(); kill(); const a0 = [R.RAID.st, b.act, X.me().won[0] - won, !!b.loot];
    run(0.5); const slow = R.RAID.t; till(0.9); const a1 = [b.bars, b.shot, b.down > 0]; till(2.2); const a2 = [b.bars, b.shot, b.fall, b.death, b.p.y < -1]; till(2.6); const a3 = [b.death, b.bars, b.shot];
    till(3.2); await nap(); till(5); const M0 = talk(), a5 = [M0?.n, M0?.acts[0][1].w, b.man?.root.visible, $t('say') === M0?.shots[0].say[0][2], Math.abs(Math.hypot(S.p.x - b.end.x, S.p.z - b.end.z) - 1.95) < 0.1 || !!G.G.taleP];
    till(b.cut + 0.9); const a4 = [b.bars, cm.fov > 55, away() < 7, !b.loot, all() > mat, R.RAID.st], rs = ['rsh', 'rst', 'rsn0', 'rsf0'].map((i) => $(i).textContent); ok('이긴 결과 판: 이름, 걸린 시간, 사람, 얻은 것', /격파$/.test(rs[0]) && /걸린 시간 \d+:\d\d +레벨/.test(rs[1]) && rs[2] === '애셔' && rs[3] === '쓰러짐 0번' && /경험치 <b>\+\d+/.test($('rsg').innerHTML), rs.join(' | ')); const left = run(8, () => R.RAID.st === 'off');
    ok('처치 연출: 느린 화면, 마지막 말, 최후, 조작 화면과 보상으로 이어짐', a0.join() === 'end,reel,1,true' && slow < 0.3 && a1.join() === 'true,4,true' && a2.join() === 'true,5,1,0,true' && a3.join() === '1,true,5' && a5.join() === 'duel,10,true,true,true' && a4.join() === 'false,true,true,true,true,end' && R.RAID.st === 'off' && left > 2 && !G.boss, [a0, a1, a2, a3, a5, a4].join(' / ') + ` 느린 0.5초 동안 ${slow.toFixed(2)}초, 결과 ${left.toFixed(1)}초`);
    await open(1); kill(); const c0 = b.cut; run(0.4); tapX('Enter'); till(2.2); tapX('Enter'); const early = b.cut === c0 && R.RAID.t < 2.3, fold = [b.act, b.p.y > 0.5, b.death]; till(3.2); await nap(); till(3.9); tapX(); const cX = R.RAID.t < 4.1; tapX('Enter'); const c1 = [cX && b.cut === c0, Math.abs(R.RAID.t - c0) < 0.05]; run(0.8); const sk = [b.bars, away() < 7, !b.loot, R.RAID.st, !!TL.peek()]; const rest = run(8, () => R.RAID.st === 'off');
    ok('처치 연출: 거인이 무너질 때까지는 건너뛰지 않고, 사람이 말하는 동안 Enter 를 누르면 곧 결과로 넘어감(다른 키로는 넘어가지 않음)', early && c1.join() === 'true,true' && sk.join() === 'false,true,true,end,false' && fold.join() === 'gather,true,0' && rest > 2 && rest < 4 && R.RAID.st === 'off', `${early} ${c1} ${sk} / ${fold} / ${rest.toFixed(1)}초`);
    const ways = []; for (let k = 2; k < 10; k++) { await open(k, k % 5); kill(); let lo = 0, hi = 0, bad = 0; run(30, () => { lo = Math.min(lo, b.p.y); hi = Math.max(hi, b.p.y); if (![b.p.x, b.p.y, b.p.z, cm.position.x, cm.position.y, cm.position.z, cm.fov].every(Number.isFinite)) bad++; return R.RAID.st === 'off'; }); ways.push((lo < -1 ? 'sink' : hi > 0.5 ? 'fold' : 'burst') + (bad || R.RAID.st !== 'off' ? '!' : '')); }
    ok('처치 연출: 간부마다 최후가 다름(터짐, 가라앉음, 오그라듦)', ways.join() === 'burst,burst,burst,sink,sink,burst,fold,fold', ways.join());
    G.cam.fp = true; await open(0); kill(); till(1.5); const fp = [G.cam.fp, b.bars]; till(b.cut + 0.9); ok('처치 연출: 1인칭은 연출 동안만 3인칭이 되었다가 돌아옴', fp.join() === 'false,true' && G.cam.fp === true && !b.bars, fp.join()); G.cam.fp = false;
    await open(5); b.hp = b.max * 0.4; run(0.6); const m0 = b.mid > 0; kill(); run(2.2); ok('처치 연출: 폭주 컷 도중에 쓰러뜨려도 처치 연출로 넘어감', m0 && !b.mid && b.bars && b.shot === 5 && R.RAID.st === 'end', `${m0} ${b.mid} ${b.shot}`);
    await open(0); R.RAID.wreck = 99.99; run(1); const lose = [R.RAID.st, R.RAID.ok, b.bars]; run(5); ok('진 결과 판: 남은 체력을 알려 준다', /토벌 실패$/.test($('rsh').textContent) && /남은 체력 \d+%$/.test($('rst').textContent) && !/경험치/.test($('rsg').innerHTML), $('rsh').textContent + ' | ' + $('rst').textContent); run(2.5); ok('실패는 연출 없이 그대로 7초 뒤에 정리됨', lose.join() === 'end,false,false' && R.RAID.st === 'off', lose.join());
  }
  if (on('fin')) { /* 처치 컷의 넓은 화면: 간부가 길가에 섰을 때 영웅이 길의 어느 쪽에 있든 같은 거리, 찻길 가운데 띠에서 잡는다(한쪽 화면만 건물에 막혀 바짝 붙고, 인도 끝에 선 카메라 앞을 가로등 기둥이 가렸다). 가로수가 간부 옆에 있으면 두 쪽 다 나무를 등지게 잡는다 */
    const off = (v) => Math.abs(v - Math.round(v / 44) * 44), at = () => [Math.hypot(cm.position.x - b.p.x, cm.position.z - b.p.z) / b.tall, Math.max(off(cm.position.x), off(cm.position.z))], got = [], PL = Object.values(G.mods).find((m) => m.propList).propList, poles = () => [...PL()].filter((o) => o.fixed && o.t.snap && Math.hypot(o.home.x - b.p.x, o.home.z - b.p.z) < 5).length;
    for (const [bz, hz] of [[27.4, -3.5], [16.6, 3.5]]) for (const hx of [8, -8]) { await open(4); const x = Math.floor(b.p.x / 44) * 44 + 9.3, z = Math.floor(b.p.z / 44) * 44 + bz; b.p.set(x, 0, z); S.p.set(x + hx, 0.98, z + hz); S.prev.copy(S.p); const n0 = poles(); kill(); till(0.9); const w4 = at(), n1 = poles(); till(2.45); const w5 = [...at(), b.shot]; till(3.2); await cast(); till(5); const r = talk(), H = r.acts[0][0].B.hd.getWorldPosition(S.p.clone()), c = cm.position, L = H.distanceTo(c), shut = G.mods.cityMod.near(c.x, c.z, H.x, H.z).some((o) => o.y1 > 3 && [0, 0.3, 0.6, 1].some((u) => { const x = c.x + (H.x - c.x) * u, z = c.z + (H.z - c.z) * u; return x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1; })), pole = [...PL()].some((o) => o.fixed && !o.gone && o.t.snap && [0.1, 0.4, 0.7, 1].some((u) => Math.hypot(o.home.x - c.x - (H.x - c.x) * u, o.home.z - c.z - (H.z - c.z) * u) < 0.3)); got.push([...w4, ...w5, Math.sin(b.side), n0, n1, Math.max(off(b.end.x), off(b.end.z)), L, shut || pole]); }
    ok('처치 컷: 마지막 일격의 충격으로 간부 곁(5미터 안)에 서 있던 가로등 같은 소품이 뽑혀, 카메라와 간부 사이에 기둥이 남지 않음', got.some((g) => g[6] > 0) && got.every((g) => g[7] === 0), got.map((g) => g[6] + '→' + g[7]).join(' '));
    ok('마지막 말: 길가에서 쓰러져도 사람은 찻길 가운데 띠에 남고, 얼굴을 잡는 카메라 앞을 벽이나 기둥이 막지 않음', got.every((g) => g[8] > 18.9 && g[9] > 0.8 && g[9] < 3.5 && !g[10]), got.map((g) => `${g[8].toFixed(1)} ${g[9].toFixed(2)} ${g[10]}`).join(' / '));
    ok('처치 컷: 간부가 길가에 서도 넓은 화면이 어느 쪽에서든 같은 거리, 찻길 가운데 띠에서 잡힘', got.every((g) => g[0] > 1.4 && g[1] > 18.9 && g[2] > 1.6 && g[3] > 18.9 && g[4] === 5), got.map((g) => g.slice(0, 4).map((x) => x.toFixed(1)).join(' ')).join(' / '));
    ok('처치 컷: 가로수가 간부 옆에 있으면 나무를 등지는 쪽에서 잡고, 없으면 영웅 쪽에서 잡음', got[0][5] * got[1][5] < -0.9 && got[2][5] * got[3][5] > 0.9 && got[2][5] > 0.9, got.map((g) => g[5].toFixed(1)).join(' '));
    /* 두 사람이 간부의 양쪽에 서 있어도 한 장면을 본다: 방장이 보낸 끝 메시지를 반대편에 선 손님이 받는다. 손님 화면의 간부 자리는 늘 조금(0.3m 까지) 다르다 */
    const pair = []; let end; for (const hx of [9, -9]) { await open(4); const x = Math.floor(b.p.x / 44) * 44 + 43, z = Math.floor(b.p.z / 44) * 44 + 22; b.p.set(x, 0, z + hx / 60); S.p.set(x + hx, 0.98, z); S.prev.copy(S.p); if (end) R.gotRaid(end); else { kill(); end = JSON.parse(JSON.stringify(R.raidHi())); } till(b.cut - 0.5); pair.push([R.RAID.ok, b.side, cm.position.clone()]); }
    ok('처치 컷: 간부의 양쪽에 선 방장과 손님이 같은 쪽에서 찍은 한 장면을 봄', end.st === 'end' && pair.every((q) => q[0]) && Math.abs(pair[0][1] - pair[1][1]) < 0.01 && pair[0][2].distanceTo(pair[1][2]) < 0.5, `쪽 ${pair.map((q) => q[1].toFixed(2)).join(' ')}, 두 카메라 사이 ${pair[0][2].distanceTo(pair[1][2]).toFixed(2)}m`);
  }
  if (on('half')) {
    // 폭주 컷: 체력이 절반 아래로 내려가면 짧게(2.5초) 간부를 가까이 잡는다. 그동안 나는 다치지 않고 간부는 공격하지 않는다
    await open(0); const q0 = b.seq; b.poise = 1e9; R.takeHit(b.max * 0.51); run(0.1);
    const h0 = [b.ph, b.bars, b.shot, b.act, S.iv > 2.4, b.calm > R.RAID.t + 2.3, b.surge], len = b.cut - b.mid; S.hp = 100; K.hurt(50, b.p); const safe = S.hp === 100;
    till(b.mid + 1.15); const h1 = [b.surge, b.bars, cm.fov < 46]; till(b.calm - 0.05); const q1 = b.seq; till(b.cut + 0.9); const h2 = [b.bars, b.mid, cm.fov > 55, away() < 7]; run(8, () => { S.hp = 1e6; return b.seq > q1; });
    ok('폭주 컷: 포효와 함께 가까이 잡고, 그동안 다치지도 공격받지도 않다가 돌아와 싸움이 이어짐', h0.join() === '2,true,3,roar,true,true,1' && len > 2 && len < 3 && safe && h1.join() === '0,true,true' && q1 === q0 && h2.join() === 'false,0,true,true' && b.seq > q1, `${h0} / ${h1} / ${h2}, 길이 ${len.toFixed(1)}초, 공격 ${q0} → ${q1} → ${b.seq}`);
    await open(2); R.kneel(2); b.hp = b.max * 0.4; run(1); const d0 = [b.ph, b.down > 0]; run(1.3); const d1 = [b.ph, b.mid > 0]; ok('폭주 컷: 무릎 꿇은 동안에는 미뤘다가 일어나면 시작함', d0.join() === '1,true' && d1.join() === '2,true', `${d0} / ${d1}`);
    await open(3); b.hp = b.max * 0.4; run(0.5); tapX(); const e0 = b.cut > R.RAID.t + 1; till(b.mid + 1.3); tapX(); const e1 = Math.abs(b.cut - R.RAID.t) < 0.05; run(0.8); ok('폭주 컷: 처음 잠깐은 건너뛰지 않고, 그 뒤에는 키를 누르면 곧 돌아옴', e0 && e1 && !b.bars && away() < 7, `${e0} ${e1} ${b.bars}`);
    await open(4); Gm.startGim(0); b.hp = b.max * 0.4; run(1); const g0 = [b.ph, M.s > 0]; run(120, () => { S.hp = 1e6; return b.ph === 2; }); ok('폭주 컷: 기믹을 푸는 동안에는 미뤘다가 끝나면 시작함', g0.join() === '1,true' && b.ph === 2 && !M.s && !(b.down > 0), `${g0} → ${b.ph} ${M.s}`);
  }
  if (on('half')) { /* 얼음이나 실에 묶인 채 폭주 컷이 시작돼도, 그사이 굴러도 카메라가 돌아올 때까지(컷 + 0.5초) 체력이 줄지 않는다: 묶인 동안 닳는 체력은 무적을 거치지 않았고 구르기는 긴 무적을 0.38초로 줄였다 */
    await open(4); Gm.M.tie.set(0, 1); b.poise = 1e9; R.takeHit(b.max * 0.51); run(0.1); const m0 = b.mid > 0; S.hp = 5e5; let low = S.hp, tied = 0;
    run(9, () => { Gm.M.tie.has(0) ? tied++ : Gm.M.tie.set(0, 1); K.dodge(); K.hurt(50, b.p); low = Math.min(low, S.hp); return R.RAID.t > b.cut + 0.4; });
    ok('폭주 컷: 묶여 있거나 굴러도 카메라가 돌아올 때까지 체력이 줄지 않음', m0 && tied > 20 && low >= 5e5, `${m0}, 가장 낮은 체력 ${Math.round(low)}, 묶인 프레임 ${tied}`); Gm.M.tie.clear();
  }
  if (on('half')) { /* 벽 쪽에 서 있어도 폭주 컷의 카메라가 상가 차양 밑(벽 앞)에 서지 않는다: 손님 화면이 차양 천으로 덮였었다 */
    await open(4); const near = G.mods.cityMod.near, D = b.tall * 1.25, inBox = (x, z, m = 0) => near(x, z, x, z).some((o) => o.y1 > 3 && x > o.x0 - m && x < o.x1 + m && z > o.z0 - m && z < o.z1 + m);
    const wall = (x, z) => { for (let i = 0; i < 63; i++) if (inBox(x + Math.sin(i / 10) * D, z + Math.cos(i / 10) * D)) return i / 10; return -1; }, at = [[20, 0], [-20, 0], [0, 20], [0, -20]].map(([x, z]) => [b.p.x + x, b.p.z + z]).find(([x, z]) => !inBox(x, z, 2.3) && wall(x, z) >= 0) || [b.p.x, b.p.z]; /* 교차로에서 길 안쪽으로 옮겨 벽을 곁에 둔다 */
    b.p.set(at[0], 0, at[1]); const a = wall(...at);
    S.p.set(b.p.x + Math.sin(a), 0.98, b.p.z + Math.cos(a)); S.prev.copy(S.p); b.poise = 1e9; R.takeHit(b.hp - b.max * 0.49); run(0.1); till(b.mid + 1.2);
    const off = (v) => Math.abs(v - Math.round(v / 44) * 44); ok('폭주 컷: 벽 쪽에 서 있어도 카메라가 인도(차양 밑, 가로수 뒤)가 아니라 찻길 가운데 띠에 섬', a >= 0 && b.shot === 3 && Math.max(off(cm.position.x), off(cm.position.z)) > 18.99 && Math.hypot(cm.position.x - b.p.x, cm.position.z - b.p.z) > b.tall * 0.8, `벽 쪽 각 ${a}, 카메라 ${cm.position.x.toFixed(1)},${cm.position.z.toFixed(1)}`);
  }
  if (on('half')) { /* 평타가 겨누는 자리(raid.js 의 B.edge)는 지금 그려지는 몸이다. 같은 간부의 레이드를 다시 열면 몸이 새로 만들어지는데, 지워진 옛 몸을 겨눠 주먹이 0.6m 떨어진 허공에 멎었다 */
    const E = S.p.clone(); let off = 0, n = 0, top = G.me.root; while (top.parent) top = top.parent;
    for (let again = 0; again < 2; again++) { await open(8); run(0.5 + again); const L = []; top.updateMatrixWorld(true); top.traverse((m) => { if (m.isSkinnedMesh && m.visible && /^boss_/.test(m.parent?.name)) for (let i = 0; i < m.geometry.attributes.position.count; i++) L.push(m.getVertexPosition(i, S.p.clone()).applyMatrix4(m.matrixWorld)); });
      for (const a of [0, 1.6, 3.1, 4.7]) { S.p.set(b.p.x + Math.sin(a) * 4, b.p.y + 0.98, b.p.z + Math.cos(a) * 4); if (b.edge(S.p, 1.15, E)) n++, off = Math.max(off, L.reduce((d, q) => Math.min(d, Math.hypot(q.x - E.x, q.z - E.z)), 9)); } }
    ok('평타가 겨누는 자리는 그려지는 간부의 몸 위: 같은 간부의 레이드를 다시 열어도', n === 8 && off < 0.02, `${n}곳, 가장 먼 것 ${off.toFixed(3)}m`); }
  R.stopRaid(); G.start();
}
process.exit();
