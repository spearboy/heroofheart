// 이야기 임무: 단계가 차례로 이어지는지, 실패와 다시 시작, 참가자 전달. 묶음 이름을 주면 그것만: k0 k1 k2 … (간부 번호) re0 re1 … fail site speed run net
import { G, key } from './env.mjs';
const S = G.S, { events: V, foes: F, stats: X, carsMod: K, mission: M, jobs: J } = G.mods, only = process.argv[2];
G.pause(true);
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; },
  on = (n) => !only || only === n,
  put = (p, y = 0) => { S.p.set(p.x, (p.y || 0.12) + 0.86 + y, p.z); S.prev.copy(S.p); S.v.set(0, 0, 0); },
  step = (s, f) => { for (let i = 0; i < s * 60; i++) { if (f && f(i) === false) return i / 60; S.hp = S.hpMax; G.frame(1 / 60); } return -1; };
G.setChar(0); G.start(); X.wipe(); V.conf.crime = false; X.derive(true);
const film = () => document.getElementById('hint').textContent.startsWith('Enter'); // 대화 장면이 떠 있나
const texts = []; { const o = document.getElementById('say').children[1]; let v = ''; Object.defineProperty(o, 'textContent', { configurable: true, get: () => v, set: (x) => { v = x; if (x) texts.push(x); } }); }
const begin = (k, s) => { X.me().clue[k] = s; put(V.nearestBase(S.p)); V.accept(V.nearestBase(S.p), 0, [k, s]); return V.EV.find((e) => e.k === 'story'); };
// 한 단계를 사람처럼 푼다. 풀린 시간(초)을 돌려준다
const inside = (p) => +G.near(p.x, p.z, p.x, p.z).some((b) => p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1 && p.y > b.y0 && p.y < b.y1 - 0.3);
function solve(e, lim = 90) {
  let far = 0, in_ = 0;
  const n = e.n, q = J.PLAY[e.cl[0]][e.cl[1]][n], here = () => V.EV.includes(e) && e.n === n;
  return step(lim, (i) => {
    if (!here()) return false;
    if (q.do === 'talk' && e.pts[0]) put(e.pts[0].clone().setX(e.pts[0].x + 1.6));
    else if (q.do === 'find') { const p = e.pts.find((_, k) => !(e.c >> k & 1)) || e.pts[0]; if (i % 30 === 0) put(p); }
    else if (q.do === 'tail') { const t = K.evCar().b.translation(); put({ x: t.x + 12, y: 34, z: t.z + 20 }); }
    else if (q.do === 'chase' && e.st === 'run') { const t = K.evCar().b.translation(); put({ x: t.x + 5, y: 0, z: t.z }); S.tug = 1; if (i % 7 === 0) V.yank(); }
    else if (q.do === 'run') { if (i < 540) { put({ x: e.p.x + 42, y: 70, z: e.p.z }); far = Math.max(far, e.p.distanceTo(e.pts[0])); in_ += inside(e.p); } else put(e.p.clone().setX(e.p.x + 1.5)); if (i === 540) ok(`  옥상 ${e.pts.length}곳을 뛰어 ${far.toFixed(0)}m 달아남, 건물 속 ${in_}번`, far > 12 /* 옥상 자리는 서로 14m 넘게 떨어져 있고(mission.js roofs 의 gap) 첫 뜀은 늦어도 8.1초(처음 쉼 2.5초 + 78m / 초속 14m)에 끝나므로, 움직이기만 하면 14m 는 멀어진다. 그보다 큰 기준은 우연에 기댄다: 가까운 옥상부터 잇는 길이라 첫 옥상 둘레를 맴돌면 19m 쯤에 그친다 */ && !in_ && e.pts.length > 3); }
    else if (q.do === 'escape') i > 30 && put({ x: e.p.x + 60, y: 0, z: e.p.z }); // 사람은 반 초 안에 벗어나지 못한다: 시작하자마자 나오는 말을 듣는다
    else if (i % 15 === 0) for (const f of F.foes) if (f.ev === e.id && F.alive(f) && (q.do !== 'guard' || i > 120)) F.harm(f, 9999, 1, 3, 1, 1, 0.3);
  });
}
const play = (k, s) => {
  const e = begin(k, s), L = J.PLAY[k][s], t = [], name = G.mods.tale.docHtml && V.evName(e);
  ok(`${name}: 이야기 임무로 시작`, !!e && e.k === 'story');
  while (V.EV.includes(e) && t.length < L.length) { const n = e.n, w = solve(e); t.push(`${L[n].do} ${w.toFixed(0)}초`); if (w < 0) { ok(`${name}: ${n + 1}단계 ${L[n].do} 가 끝나지 않음 ` + M.goalText(e).replace(/\n/g, ' '), false); V.resetEvents(); return; } }
  ok(`${name}: ${t.join(', ')}`, t.length === L.length && !V.EV.length);
  ok(`${name}: 단서 조각을 얻음`, X.me().clue[k] === s + 1);
  step(1); ok(`${name}: 인물과 사건 차가 돌아감`, !G.crowd.some((p) => p.st === 'cast') && !K.evCar().ev);
  const say = L.flatMap((q) => [...(q.say || []).map(([w, x]) => (Array.isArray(x) ? x[0] : x)), ...(q.got || [])]).filter((x) => !texts.includes(x));
  ok(`${name}: 대사가 모두 나옴${say.length ? ' 빠짐 ' + say.join(' / ') : ''}`, !say.length);
};
for (const k in J.PLAY) if (on('k' + k)) { X.me().won.fill(0); for (let i = 0; i < k; i++) X.me().won[i] = 1; for (const s in J.PLAY[k]) play(+k, +s); }
if (on('fail')) {
  let e = begin(0, 0); solve(e); ok('뒤따르기 단계', J.PLAY[0][0][e.n].do === 'tail');
  const t = K.evCar().b.translation(), v0 = K.evCar().now, w = step(9, () => { const c = K.evCar().b.translation(); put({ x: c.x + 6, y: 0, z: c.z }); return e.n === 1 ? undefined : false; });
  ok(`가까이 가면 들켜서 바로 추격 ${w.toFixed(1)}초`, w > 1 && e.n === 2 && !K.evCar().won);
  e.t = e.T + 1; step(0.1); ok('시간이 지나면 실패', !V.EV.length && X.me().clue[0] === 0);
  e = begin(0, 0); ok('다시 맡으면 실패한 대목부터', e.n === 2); V.resetEvents(); ok('치우면 인물도 돌아감', !G.crowd.some((p) => p.st === 'cast'));
  e = begin(0, 2); V.EV.length = 0; V.EV.push(e); M.enter(e, 2); step(0.2); ok('지키는 사람의 체력은 막대로도 보임', !document.getElementById('gauge').hidden && document.getElementById('gaugei').style.transform === `scaleX(${(e.grip / 100).toFixed(3)})`); const g = e.grip, m = step(45, () => { put(e.pts[0].clone().setX(e.pts[0].x + 300)); return V.EV.includes(e) ? undefined : false; });
  ok(`지키지 않으면 실패 ${g} → ${e.grip} ${m.toFixed(0)}초`, m > 3 && !V.EV.length);
  // 기지로 돌아가지 않고 그 자리에서 다시 맡는다
  const was = e.pts[0].clone(), txt = (id) => document.getElementById(id).textContent; put(was.clone().setX(was.x + 3)); step(0.4);
  ok('실패하면 그 자리에서 다시 할 수 있음: ' + txt('hint'), !!M.canRetry() && txt('hint').includes('다시 하기') && txt('alert').includes('다시 합니다'));
  key('KeyF'); step(0.2); e = V.EV.find((x) => x.k === 'story');
  ok(`다시 하면 실패한 대목부터, 실패한 자리에서 ${e ? e.p.distanceTo(was).toFixed(0) : '-'}m`, e?.n === 2 && e.cl.join() === '0,2' && e.p.distanceTo(was) < 165 /* 다시 벌어지는 곳은 실패한 자리(영웅이 60m 안에 있을 때)에서 시작하고, 지킬 사람은 거기서 두 칸 안의 모퉁이에 새로 선다(mission.js enter 의 curb(site(at, 0.5, 1.8))). 가로 88 + 30.8, 세로 88 + 18.8 이라 가장 멀면 160m 다. 예전 기준 130 은 그 안쪽이어서, 두 칸씩 어긋나는 2% 쯤에서 138m 같은 값으로 깨졌다 */ && !M.canRetry());
  V.resetEvents(); step(0.1); M.mark({ cl: [0, 2], n: 2, p: was, z: 0, lv: 1 }, false); G.net.up = { open: true, send() {} }; const guest = M.canRetry(); G.net.up = null;
  ok('참가자는 다시 맡지 못하고 방장만', !guest && !!M.canRetry()); G.net.up = { open: true, send() {} }; V.note('end', { k: 'story', cl: [0, 2], z: 0, lv: 1 }, false); G.net.up = null; ok('참가자의 실패 알림은 방장이 다시 맡는다고 알림: ' + txt('alert'), txt('alert').includes('방장이 다시 맡으면')); step(0.2); ok('다시 하기는 처음 20초만 아래 안내 줄에 크게: ' + txt('hint'), txt('hint').includes('다시 하기') && document.getElementById('hint').classList.s.has('big') && !txt('track').includes('다시 하기')); step(20.3); ok('그 뒤에는 목표 글 끝에 작게 남고 안내 줄은 비켜 줌: ' + txt('track').split('\n').pop(), !!M.canRetry() && !txt('hint').includes('다시 하기') && !document.getElementById('hint').classList.s.has('big') && txt('track').includes('실패한 임무 다시 하기')); step(5.5); ok('25초가 지나면 다시 하기가 사라짐', !M.canRetry() && !txt('track').includes('다시 하기') && document.getElementById('gauge').hidden);
  // 놓친 차나 달아난 사람을 따라 멀리 와 있으면 내가 선 곳 둘레에서 다시 벌어진다
  { const b = G.mods.cityMod.BASES.reduce((a, c) => (Math.hypot(c.x - was.x, c.z - was.z) > Math.hypot(a.x - was.x, a.z - was.z) ? c : a)), far = V.site(new S.p.constructor(b.x, 0, b.z), 1.5, 3);
    V.resetEvents(); step(0.1); M.mark({ cl: [0, 2], n: 2, p: was, z: 0, lv: 1 }, false); put(far); step(0.4); key('KeyF'); step(0.2); e = V.EV.find((x) => x.k === 'story');
    const d = e ? Math.hypot(e.p.x - S.p.x, e.p.z - S.p.z) : 999;
    ok(`멀리서 다시 하면 내가 선 곳 둘레에서 시작: 나에게서 ${d.toFixed(0)}m`, d < 170 && e.p.distanceTo(was) > 200); V.resetEvents(); }
}
if (on('fail')) { // 쓰러져 있는 동안 이야기 장면이 시작돼도 깨어나면 기지 앞에 선다: 장면이 도는 프레임에는 S.p 가 무대 자리라(loop.js) 무대가 대신 옮겨지고 몸은 쓰러진 곳에 남았다
  G.start(); V.resetEvents(); const b = V.nearestBase(S.p); put({ x: b.x + 60, z: b.z + 90 }); step(0.3); S.hpMax = S.hp = 50; S.iv = 0; G.mods.combat.hurt(1e6, S.p); G.frame(1 / 60); const down = S.down > 0;
  G.mods.tale.play('c0'); G.frame(1 / 60); const stage = G.G.taleP?.clone(); step(9);
  const near = V.nearestBase(S.p), d = Math.hypot(S.p.x - near.x, S.p.z - (near.z + 11.5)), slid = stage && G.G.taleP ? stage.distanceTo(G.G.taleP) : 0;
  ok(`쓰러진 채 이야기 장면이 시작돼도 깨어나면 기지 앞: ${d.toFixed(1)}m, 무대가 밀린 거리 ${slid.toFixed(1)}m`, down && !!stage && d < 3 && slid < 1);
  G.mods.tale.stopTale(); G.start(); X.derive(true); step(0.2);
}
if (on('site')) {
  // 모든 의뢰 장소에서 옥상과 모퉁이가 모자라지 않고, 달아나는 길이 건물을 뚫지 않는다
  const e = begin(3, 0), bad = { 옥상: [], 모퉁이: [], 길: [], 뚫림: [] }, o = e.p.clone(); let ms = 0, len = 99;
  const at = (b, k, s, n) => { e.p.set(b.x, 0.12, b.z); e.cl = [k, s]; const t = performance.now(); M.enter(e, n); ms = Math.max(ms, performance.now() - t); return e.pts; };
  const B = G.mods.cityMod.BASES, spots = B.flatMap((b) => [b, { x: b.x + 140, z: b.z }, { x: b.x - 140, z: b.z }, { x: b.x, z: b.z + 140 }, { x: b.x, z: b.z - 140 }]);
  for (const b of spots) {
    const w = `${b.x.toFixed(0)},${b.z.toFixed(0)}`;
    if (at(b, 3, 2, 0).length < 3) bad.옥상.push(w);
    if (at(b, 0, 1, 3).length < 3 || at(b, 1, 1, 1).length < 3) bad.모퉁이.push(w);
    for (let i = 0; i < 3; i++) { const P = at(b, 3, 0, 1); len = Math.min(len, P.length); if (P.length < 4) bad.길.push(w); for (let j = 1; j < P.length; j++) for (let u = 0.02; u < 0.99; u += 0.01) if (inside(M.HOP(P[j - 1], P[j], u, o))) { bad.뚫림.push(w); break; } }
  }
  for (const k in bad) ok(`의뢰 장소와 둘레 ${spots.length}곳 ${k}: ${bad[k].length ? '문제 ' + [...new Set(bad[k])].join(' / ') : '이상 없음'}`, !bad[k].length);
  ok(`가장 짧은 길 ${len}곳, 가장 오래 걸린 준비 ${ms.toFixed(0)}ms`, ms < 60); V.resetEvents();
}
// 122단계 하나하나에서 실패했다가 다시 맡아도 그 대목이 풀린다. re0 … re9 (간부 번호)
for (const k in J.PLAY) if (on('re' + k)) {
  X.me().won.fill(0); for (let i = 0; i < k; i++) X.me().won[i] = 1;
  const bad = []; let N = 0;
  for (const s in J.PLAY[k]) J.PLAY[k][s].forEach((q, n) => {
    if (n === 0) return; // 처음부터는 위의 k 묶음이 본다
    N++; V.resetEvents(); step(0.1); M.mark({ cl: [+k, +s], n }, false); const e = begin(+k, +s), want = q.on === 'car' ? n - 1 : n;
    if (e?.n !== want) return bad.push(`${s}-${n} ${q.do} 시작 ${e?.n}`);
    while (V.EV.includes(e) && e.n <= n) if (solve(e) < 0) { bad.push(`${s}-${n} ${q.do} 안 풀림`); break; }
    if (V.EV.includes(e) ? e.n <= n : X.me().clue[k] !== +s + 1) bad.push(`${s}-${n} ${q.do} 실패로 끝남`);
  });
  V.resetEvents(); ok(`간부 ${k}: ${N}단계에서 다시 시작${bad.length ? ' 문제 ' + bad.join(' / ') : ''}`, !bad.length);
}
if (on('speed')) {
  // 옥상으로 달아나는 사람을 실제 빠르기로 뒤쫓으면 몇 초 걸리나 (직선으로 따라가는 셈이라 줄타기보다 단순하다)
  for (const v of [16, 20, 25]) { const T = []; for (let r = 0; r < 6; r++) { V.resetEvents(); const e = begin(3, 0), b = V.nearestBase(S.p), h = new S.p.constructor(b.x, 25, b.z), d = h.clone(); M.enter(e, 1); T.push(step(170, () => { d.copy(e.p).setY(e.p.y + 0.86).sub(h); h.addScaledVector(d, Math.min(1, v / 60 / d.length())); S.p.copy(h); S.prev.copy(h); S.v.set(0, 0, 0); S.ground = false; return e.n === 1 && V.EV.includes(e) ? undefined : false; })); }
    const t = T.map((x) => (x < 0 ? 999 : x)).sort((a, b) => a - b); ok(`초속 ${v}m 로 뒤쫓으면 ${t.map((x) => x.toFixed(0)).join(' ')}초 (제한 170초)`, t[5] < 170); }
  V.resetEvents();
}
if (on('run')) {
  // 옥상 추격을 방장이 돌리고, 보낸 것만으로 참가자 화면을 다시 그린다
  const N = G.net, wire = () => JSON.parse(JSON.stringify(N.world())), P = S.p.constructor, e = begin(3, 0); M.enter(e, 1); const base = G.netTest.pack(), W = []; put(e.p.clone().setX(e.p.x + 60), 10); const far = S.p.clone();
  step(14, (i) => { S.p.copy(far); S.prev.copy(far); S.v.set(0, 0, 0); if (i % 6 === 0) W.push([wire(), e.p.clone()]); });
  const go = W.reduce((m, w) => Math.max(m, w[1].distanceTo(W[0][1])), 0);
  // 방장은 멀리 있고 참가자가 붙잡는다
  // 참가자는 40m 밖에서 0.15초 늦은 자리를 보고 초속 20m 로 따라가고, 그 자리는 다시 0.1초 늦게 방장에게 온다
  const seen = [], n0 = N.now || 0, q = e.p.clone().setX(e.p.x + 40), d = new P(); e.rest = 0; const w = step(60, (i) => {
    seen.push(e.p.clone()); N.now = n0 + i / 60; d.copy(seen[Math.max(0, seen.length - 10)]).sub(q); q.addScaledVector(d, Math.min(1, 20 / 60 / (d.length() || 1)));
    if (i % 3 === 0) G.netTest.gotState(3, { ...base, id: 3, c: 1, p: [q.x, q.y + 0.86, q.z], v: [0, 0, 0], ts: Math.round((100 + i / 60) * 1000) });
    const o = N.players.get(3); if (o) G.netTest.updateRemote ? G.netTest.updateRemote(o, 1 / 60) : 0; S.p.copy(far); S.prev.copy(far); return e.n === 1 ? undefined : false; });
  ok(`지연이 있는 참가자가 붙잡아도 다음 단계 ${w.toFixed(1)}초`, w >= 0 && e.n === 2);
  G.netTest.drop(3, true); V.resetEvents(); step(0.2); N.up = { open: true, send() {} };
  let jump = 0, gap = 0, lost = 0, old = null, pts = 0; const at = new P();
  W.forEach(([w, p], i) => { G.mods.netMod.gotWorld(w); for (let f = 0; f < 6; f++) { S.p.copy(far); S.prev.copy(far); G.frame(1 / 60); const n = G.crowd.find((q) => q.st === 'cast'); if (!n) { if (i > 1) lost++; continue; } at.copy(n.p); if (old && i > 1) jump = Math.max(jump, at.distanceTo(old)); old = at.clone(); if (f === 5 && i > 1) gap = Math.max(gap, at.distanceTo(p)); } pts = V.EV[0]?.pts.length || 0; });
  ok(`참가자 화면의 추격: 방장이 ${go.toFixed(0)}m 달리는 동안 한 프레임에 많아야 ${jump.toFixed(2)}m, 어긋남 ${gap.toFixed(1)}m, 길 ${pts}곳, 사라진 프레임 ${lost}`, go > 20 && jump < 0.9 && gap < 3 && pts === W[0][0].e[0][9].length && !lost); N.up = null; V.resetEvents();
}
if (on('net')) {
  // 방장의 세계 상태를 그대로 받아 참가자처럼 그린다
  const N = G.net, wire = () => JSON.parse(JSON.stringify(N.world())), e = begin(0, 2);
  let w = wire(); V.resetEvents(); N.up = { open: true, send() {} };
  N.gotWorld ? N.gotWorld(w) : G.mods.netMod.gotWorld(w); let q = V.EV[0];
  ok('참가자에게 단계와 자리 전달', q?.k === 'story' && q.n === 0 && q.cl.join() === '0,2' && q.pts.length === 3 && q.c === 0);
  w.e[0][14] = 5; G.mods.netMod.gotWorld(w); step(0.2); ok('찾은 표시 전달', M.goalText(q).includes('2/3'));
  w.e[0][8] = 3; w.e[0][9] = [[S.p.x + 2, 0.12, S.p.z]]; w.e[0][14] = 1; w.e[0][6] = 1; G.mods.netMod.gotWorld(w); step(0.3);
  ok('참가자 화면에도 인물과 대화 장면', G.crowd.some((p) => p.st === 'cast') && film() && texts.at(-1) === J.PLAY[0][2][3].say[0][1]);
  key('Enter'); step(0.2); ok('참가자는 자기 화면만 건너뜀', !film() && V.EV[0].n === 3);
  for (const bad of ['x', -1, 999, null, {}, 1.5]) { w.e[0][14] = bad; w.e[0][8] = 9; G.mods.netMod.gotWorld(w); step(0.05); }
  ok('이상한 값에도 멈추지 않음', V.EV[0].c === 0); w.e = []; G.mods.netMod.gotWorld(w); step(0.2); ok('임무가 끝나면 인물도 돌아감', !G.crowd.some((p) => p.st === 'cast'));
}
if (on('shot')) {
  // 대화 장면: 어느 쪽에서 다가가도 영웅이 인물 앞에 서고, 카메라가 건물 속에 들어가거나 두 사람을 건물이 가리지 않는다
  const C = G.mods.viewMod.camera, B = G.mods.cityMod.BASES, P = S.p.constructor, bad = []; let N = 0, moved = 0;
  const AW = G.mods.cityDetail.detailTypes.awning.slots, awn = (p, r) => { let up = 0, down = 0; for (const i of AW.used) if (Math.hypot(AW.src[i * 16 + 12] - p.x, AW.src[i * 16 + 14] - p.z) < r) AW.src[i * 16 + 5] ? up++ : down++; return [up, down]; }; let furl = 0, kept = 0; // 차양 자리의 세로 크기가 0 이면 걷힌 것
  const cut = (a, b) => { for (let u = 0.04; u < 1; u += 0.04) if (inside(new P().lerpVectors(a, b, u))) return 1; return 0; };
  let ends = 0; const tight = [], blind = [], RY = G.mods.rays, UN = G.mods.surface.U.uNear; // 대화가 끝나 조작으로 돌아온 첫 화면
  for (let r = 0; r < 24; r++) {
    V.resetEvents(); step(0.1); put(B[r % B.length]); const e = begin(0, 0), a = r * 1.31, at = e.pts[0];
    step(3, () => { put({ x: at.x + Math.sin(a) * 3.4, y: at.y, z: at.z + Math.cos(a) * 3.4 }); return e.c ? false : undefined; });
    step(0.4); const n = G.crowd.find((p) => p.st === 'cast'), w = `${at.x.toFixed(0)},${at.z.toFixed(0)} ${(a % 6.28).toFixed(1)}`;
    if (!n || !film()) { bad.push(w + ' 장면 없음'); continue; }
    N++; if (Math.abs(Math.hypot(S.p.x - at.x, S.p.z - at.z) - 1.7) < 0.05) moved++; else bad.push(w + ' 제자리 ' + Math.hypot(S.p.x - at.x, S.p.z - at.z).toFixed(2));
    if (inside(S.p)) bad.push(w + ' 영웅이 건물 속');
    { const [up, down] = awn(n.p, 6.9); kept += up; furl += down; }
    step(60, (i) => { if (!film()) return false; if (i % 12) return; const h = new P(S.p.x, S.p.y + 0.66, S.p.z), m = new P(n.p.x, n.y + 1.55 * n.r.h, n.p.z);
      if (UN.value) { if (i < 60) return bad.push(w + ' 대화 장면에서 가까운 몸을 비움'), false; return; } // 장면이 끝나고 안내 글이 바뀌기까지 몇 프레임은 이미 뒤따르는 카메라다
      if (inside(C.position) || cut(C.position, h) || cut(C.position, m)) { bad.push(w + ' 가림'); return false; } });
    if (!film()) { step(0.4); ends++; const a = G.cam.yaw; if (Math.hypot(C.position.x - S.p.x, C.position.z - S.p.z) < 2.5) tight.push(w); if (RY.cast({ x: S.p.x, y: S.p.y + 0.85, z: S.p.z }, { x: Math.sin(a), y: 0, z: Math.cos(a) }, 8, null, 0.5) < 8) blind.push(w); }
  }
  V.resetEvents(); ok(`대화 장면 ${N}번: 인물 앞에 선 것 ${moved}번${bad.length ? ' 문제 ' + bad.join(' / ') : ''}`, N === 24 && !bad.length);
  ok(`대화가 끝난 첫 화면 ${ends}번: 카메라가 뒤에서 막혀 당겨진 곳 ${tight.length}, 앞이 8m 안에서 벽에 막힌 곳 ${blind.length}${tight.length + blind.length ? ' 문제 ' + [...tight.map((x) => x + ' 뒤'), ...blind.map((x) => x + ' 앞')].join(' / ') : ''}`, ends > 20 && tight.length + blind.length < 2); // 컨테이너 사이처럼 어느 쪽도 트이지 않은 자리가 가끔 걸린다
  // 차양: 가게 쪽을 찍으면 화면 위쪽을 덮으므로 대화 동안에는 인물 둘레의 것을 걷고, 끝나면 도로 편다(toys.js 의 furl)
  { const fp = G.cam.fp; G.cam.fp = true; step(0.1); ok(`대화 동안 인물 둘레 7m 의 차양: 걷힌 것 ${furl}장, 남은 것 ${kept}장, 대화가 끝난 뒤에도 걷혀 있는 것 ${awn(S.p, 1e9)[1]}장`, furl > 0 && !kept && !awn(S.p, 1e9)[1]); G.cam.fp = fp; } /* 어깨 너머 카메라로 돌아오면 그 카메라가 밑에 든 차양은 말려 있는 것이 맞다(toys.js 의 rollAwnings). 대화 때문에 걷힌 것이 남았는지만 보려고 1인칭으로 센다 */
  // 옥상에서 붙잡은 사람을 지킬 때: 바로 아래 보도로 함께 내려온다
  const bad2 = []; let far = 0, R = 0;
  for (const [k, s] of [[5, 1], [8, 1]]) for (let r = 0; r < 5; r++) {
    X.me().won.fill(0); for (let i = 0; i < k; i++) X.me().won[i] = 1;
    V.resetEvents(); step(0.1); put(B[(r * 5 + k) % B.length]); const e = begin(k, s); solve(e); const top = e.p.clone(); solve(e); step(0.1);
    const g = e.pts[0], n = G.crowd.find((p) => p.st === 'cast'), d = Math.hypot(g.x - top.x, g.z - top.z), w = `${k}-${s} ${top.x.toFixed(0)},${top.z.toFixed(0)}`;
    if (e.n !== 2 || top.y < 5) { bad2.push(w + ' 단계 ' + e.n); continue; }
    R++; far = Math.max(far, d);
    if (g.y > 1 || d > 34 || inside(g) || !n || n.p.distanceTo(g) > 0.1) bad2.push(w + ` 인물 자리 ${d.toFixed(0)}m`);
    if (Math.hypot(S.p.x - g.x, S.p.z - g.z) > 2.5 || S.p.y > 2.5 || inside(S.p)) bad2.push(w + ' 영웅이 곁에 없음 ' + Math.hypot(S.p.x - g.x, S.p.z - g.z).toFixed(1));
  }
  V.resetEvents(); ok(`옥상에서 붙잡은 사람 지키기 ${R}번: 가장 멀리 ${far.toFixed(0)}m 옆 보도로 함께 내려옴${bad2.length ? ' 문제 ' + bad2.join(' / ') : ''}`, R === 10 && !bad2.length);
  { X.me().won.fill(0); for (let i = 0; i < 3; i++) X.me().won[i] = 1; step(0.1); put(B[0]); const e = begin(3, 0); solve(e); step(0.2); const n = G.crowd.filter((p) => p.st === 'cast');
    ok('사람이 바뀌는 단계에서는 새 인물이 나옴', e.n === 1 && n.length === 1 && n[0] === G.crowd[J.CAST.악사]); V.resetEvents(); }
  // 혼자 증거를 살피며 하는 말: 선 자리에서 카메라가 얼굴을 잡고, 말이 끝나면 임무가 이어진다
  let solo = 0; const bad3 = [];
  for (let r = 0; r < 12; r++) {
    V.resetEvents(); step(0.1); const e = begin(0, 0); step(0.3); const at = S.p.clone(), w = `${at.x.toFixed(0)},${at.z.toFixed(0)}`; M.enter(e, 4); step(0.3);
    if (!film()) continue; // 둘레가 막힌 자리에서는 자막으로만 듣는다
    solo++; if (S.p.distanceTo(at) > 0.6) bad3.push(w + ' 자리가 바뀜');
    step(20, (i) => { if (!film() || UN.value) return false; /* uNear 가 켜졌으면 장면은 끝났고 안내 글만 몇 프레임 늦다 */ if (i % 12) return; const h = new P(S.p.x, S.p.y + 0.66, S.p.z), d = C.position.distanceTo(h);
      if (inside(C.position) || cut(C.position, h) || d > 3.6 || d < 0.7) { bad3.push(`${w} 가림 ${inside(C.position)}${cut(C.position, h)} ${d.toFixed(1)}m`); return false; } });
    step(0.3); if (V.EV.includes(e) || film()) bad3.push(w + ' 안 끝남');
  }
  V.resetEvents(); ok(`혼자 살피는 장면 12번 가운데 ${solo}번 찍음${bad3.length ? ' 문제 ' + bad3.join(' / ') : ''}`, solo >= 8 && !bad3.length);
  // 내가 말하는 컷: 머리뼈가 화면 가운데 둘레에 있고, 머리가 내려가면(턱을 오르는 중, 숙인 자세) 카메라가 따라 내려간다
  { const hb = G.me.J.head, f0 = hb.localToWorld; let off = 9, drop = 0;
    for (let r = 0; r < 12 && off > 8; r++) { V.resetEvents(); step(0.1); put(B[r % B.length]); const e = begin(0, 0); step(0.3); M.enter(e, 4); step(0.3); if (!film()) continue;
      step(1); off = 0; step(1.5, () => { C.updateMatrixWorld(); C.matrixWorldInverse.copy(C.matrixWorld).invert(); const q = f0.call(hb, new P(0, 0.1, 0)).project(C); off = Math.max(off, Math.abs(q.x), Math.abs(q.y)); });
      const y0 = C.position.y; hb.localToWorld = (v) => { f0.call(hb, v); v.y -= 0.4; return v; }; step(0.3); drop = y0 - C.position.y; delete hb.localToWorld; }
    ok(`내가 말하는 컷에서 머리뼈가 화면 가운데에서 ${off.toFixed(2)} 안, 머리가 0.4m 내려가면 카메라도 ${drop.toFixed(2)}m 내려감`, off < 0.45 && drop > 0.2 && drop < 0.62); V.resetEvents(); }
  // 듣던 인물은 내 말이 끝날 즈음 한 번 끄덕인다(말하는 동안에는 아니다)
  { step(0.1); put(B[0]); const e = begin(0, 0), at = e.pts[0], mine = J.PLAY[0][0][0].say.filter(([w]) => w === 'me').length; let nods = 0, was = false, both = 0;
    step(3, () => { put({ x: at.x + 2, y: at.y, z: at.z }); return e.c ? false : undefined; }); step(0.4); const n = G.crowd.find((p) => p.st === 'cast');
    step(60, () => { if (!film()) return false; const now = n.nod > 0 && n.nod < 0.63; if (now && !was) nods++; if (now && n.say) both++; was = now; });
    ok(`듣던 인물이 내 대사 ${mine}줄의 끝마다 끄덕임 ${nods}번`, mine > 0 && nods === mine && !both); V.resetEvents(); }
  // 이야기하는 동안에는 서 있을 때의 버릇(카젠의 기지개 같은 것)이 나오지 않는다
  { G.setChar(3); step(0.1); put(B[0]); const e = begin(0, 0), at = e.pts[0]; let hab = 0, n = 0; step(3, () => { put({ x: at.x + 2, y: at.y, z: at.z }); return e.c ? false : undefined; });
    step(0.4); step(9, () => { if (!film()) return false; n++; hab = Math.max(hab, G.me.in.hab || 0); }); e.t = 999; step(2.5, () => { hab = Math.max(hab, G.me.in.hab || 0); });
    ok(`대화 ${(n / 60).toFixed(0)}초와 끝난 뒤 2.5초 동안 버릇 몸짓 ${hab.toFixed(2)}`, n > 270 && hab < 0.01 && !film()); G.setChar(0); V.resetEvents(); }
  // 함께 온 참가자(번호가 앞선 사람)와 겹쳐 서지 않는다
  // 번호가 앞선 사람이 다가온 쪽(3번, 3.2m)과 먼저 와서 자리를 잡고 선 사람 쪽(6번, 1.7m)
  for (const [id, r] of [[1, 3.2], [3, 1.7]]) { let least = 9; const N = G.net, id0 = N.id, base = G.netTest.pack();
    for (let k = 0; k < 6; k++) { V.resetEvents(); step(0.1); put(B[k]); const e = begin(0, 0), at = e.pts[0]; N.id = 2; put({ x: at.x + 30, y: at.y, z: at.z });
      G.netTest.gotState(id, { ...base, id, c: 1, p: [at.x + r, at.y + 0.98, at.z + 0.3], v: [0, 0, 0], ts: 1 }); const o = N.players.get(id).R.S.p; step(0.5);
      step(3, () => { put({ x: at.x + 3.4, y: at.y, z: at.z }); return e.c ? false : undefined; }); step(0.4);
      const a = Math.atan2(S.p.x - at.x, S.p.z - at.z), b = Math.atan2(o.x - at.x, o.z - at.z); if (film()) least = Math.min(least, Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))); G.netTest.drop(id, true); N.id = id0; }
    ok(`함께 온 참가자(${id}번, ${r}m)와 적어도 ${(least * 57.3).toFixed(0)}도 비켜 섬`, least > 0.75 && least < 9); V.resetEvents(); }
}
process.exit();
