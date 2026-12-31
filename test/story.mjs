// 이야기 임무: 단계가 차례로 이어지는지, 실패와 다시 시작, 참가자 전달. 묶음 이름을 주면 그것만: k0 k1 k2 … (간부 번호) fail site net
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
    else if (q.do === 'run') { if (i < 540) { put({ x: e.p.x + 42, y: 70, z: e.p.z }); far = Math.max(far, e.p.distanceTo(e.pts[0])); in_ += inside(e.p); } else put(e.p.clone().setX(e.p.x + 1.5)); if (i === 540) ok(`  옥상 ${e.pts.length}곳을 뛰어 ${far.toFixed(0)}m 달아남, 건물 속 ${in_}번`, far > 20 && !in_ && e.pts.length > 3); }
    else if (q.do === 'escape') put({ x: e.p.x + 60, y: 0, z: e.p.z });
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
  e = begin(0, 2); V.EV.length = 0; V.EV.push(e); M.enter(e, 2); step(0.2); const g = e.grip, m = step(45, () => { put(e.pts[0].clone().setX(e.pts[0].x + 300)); return V.EV.includes(e) ? undefined : false; });
  ok(`지키지 않으면 실패 ${g} → ${e.grip} ${m.toFixed(0)}초`, m > 3 && !V.EV.length);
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
if (on('net')) {
  // 방장의 세계 상태를 그대로 받아 참가자처럼 그린다
  const N = G.net, wire = () => JSON.parse(JSON.stringify(N.world())), e = begin(0, 2);
  let w = wire(); V.resetEvents(); N.up = { open: true, send() {} };
  N.gotWorld ? N.gotWorld(w) : G.mods.netMod.gotWorld(w); let q = V.EV[0];
  ok('참가자에게 단계와 자리 전달', q?.k === 'story' && q.n === 0 && q.cl.join() === '0,2' && q.pts.length === 3 && q.c === 0);
  w.e[0][14] = 5; G.mods.netMod.gotWorld(w); step(0.2); ok('찾은 표시 전달', M.goalText(q).includes('2/3'));
  w.e[0][8] = 3; w.e[0][9] = [[S.p.x + 2, 0.12, S.p.z]]; w.e[0][14] = 1; w.e[0][6] = 1; G.mods.netMod.gotWorld(w); step(0.3);
  ok('참가자 화면에도 인물과 대화 장면', G.crowd.some((p) => p.st === 'cast') && film() && texts.at(-1)?.startsWith('이 서명입니다'));
  key('Enter'); step(0.2); ok('참가자는 자기 화면만 건너뜀', !film() && V.EV[0].n === 3);
  for (const bad of ['x', -1, 999, null, {}, 1.5]) { w.e[0][14] = bad; w.e[0][8] = 9; G.mods.netMod.gotWorld(w); step(0.05); }
  ok('이상한 값에도 멈추지 않음', V.EV[0].c === 0); w.e = []; G.mods.netMod.gotWorld(w); step(0.2); ok('임무가 끝나면 인물도 돌아감', !G.crowd.some((p) => p.st === 'cast'));
}
process.exit();
