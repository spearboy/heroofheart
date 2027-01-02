// 살아 있는 시민: 서로 겹치지 않는지, 앉고 모이고 나란히 걷는지, 영웅을 알아보는지. OUT=N node test/crowd.mjs [묶음]
import { G } from './env.mjs';
const S = G.S, P = G.mods.peopleMod, K = P.lifeKit, EVM = G.mods.events, T = G.mods.time.T, only = process.argv[2], on = (n) => !only || only === n;
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
const hold = (x, y, z) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); };
const run = (sec, f) => { for (let i = 0; i < sec * 60; i++) { f?.(i); G.frame(1 / 60); } };
const clock = (h, rain = 0) => { T.h = Math.floor(T.h / 24) * 24 + h; T.wx = rain ? 'rain' : 'clear'; T.until = T.h + 99; T.rain = rain; };
const out = () => G.crowd.filter((p) => p.st !== 'off'), tally = (L = out()) => JSON.stringify(L.reduce((a, p) => ((a[p.st] = (a[p.st] || 0) + 1), a), {}));
const num = (st) => G.crowd.filter((p) => p.st === st).length, bad = () => G.crowd.filter((p) => !Number.isFinite(p.p.x + p.p.y + p.p.z + p.yaw)).length;
G.pause(true); G.setChar(0); G.start(); G.conf.crime = false;
if (on('walk')) {
  // 걷는 동안 몸이 겹치는 쌍과 건물 침범. 영웅은 높은 곳에 세워 시민이 반응하지 않게 한다
  clock(13); let pairs = 0, n = 0, inB = 0, tm = [], seen = {};
  run(45, (i) => { hold(44, 120, 44);
    if (i > 600 && i % 12 === 0) { const L = out().filter((p) => p.st !== 'doll' && Math.hypot(p.p.x - 44, p.p.z - 44) < 70); n++;
      for (const p of out()) seen[p.st] = Math.max(seen[p.st] || 0, num(p.st));
      for (let a = 0; a < L.length; a++) { const p = L[a], x = p.p.x - Math.round(p.p.x / 44) * 44, z = p.p.z - Math.round(p.p.z / 44) * 44; if (Math.abs(x) < 14.3 && Math.abs(z) < 14.3) inB++;
        for (let b = a + 1; b < L.length; b++) if (Math.hypot(p.p.x - L[b].p.x, p.p.z - L[b].p.z) < 0.42) pairs++; } } });
  for (let i = 0; i < 300; i++) { hold(44, 120, 44); const a = performance.now(); G.frame(1 / 60); tm.push(performance.now() - a); } tm.sort((a, b) => a - b);
  console.log('상태', tally(), '가장 많았을 때', JSON.stringify(seen), '프레임 중앙', tm[150].toFixed(2), 'ms');
  ok(`한낮 45초: 밖에 ${out().length}명, 겹친 쌍 평균 ${(pairs / n).toFixed(2)}, 건물 침범 ${inB}, 좌표 이상 ${bad()}`, pairs / n < 0.8 && !inB && out().length > 110 && !bad());
  ok(`앉음 ${seen.sit | 0}, 서서 쉼 ${seen.hang | 0}, 모여 이야기 ${seen.chat | 0}, 나란히 걷기 ${seen.with | 0}`, seen.sit > 0 && seen.hang > 2 && seen.chat > 1 && seen.with > 3);
  const sit = G.crowd.filter((p) => p.st === 'sit' && p.t > 1 && p.t < p.stay), off = sit.map((p) => Math.hypot(p.p.x - p.spot.x, p.p.z - p.spot.z)), hy = sit.map((p) => p.J.hips.matrixWorld.elements[13] - 0.12);
  ok(`앉은 ${sit.length}명: 자리에서 벗어남 최대 ${Math.max(0, ...off).toFixed(3)}m, 엉덩이 높이 ${Math.min(...hy).toFixed(2)}~${Math.max(...hy).toFixed(2)}m`, sit.length > 0 && Math.max(...off) < 0.02 && Math.min(...hy) > 0.5 && Math.max(...hy) < 0.6);
  const walk = G.crowd.filter((p) => p.st === 'walk' || p.st === 'wait').length; ok(`걷는 사람이 여전히 많다: ${walk}/${out().length}`, walk > out().length * 0.55);
}
if (on('fire')) {
  // 이야기 장면에서 천막이 타면 곁의 행인은 걷던 대로 지나가지 않는다(tale.js 의 onlook)
  const A = G.mods.tale, CALM = ['walk', 'wait', 'go', 'with', 'hang', 'chat', 'sit']; clock(21); run(20, () => hold(0, 120, -20));
  A.stopTale(); A.play('hero3', () => {}); await A.prep('hero3'); await new Promise((r) => setTimeout(r, 40));
  let f = 0, near = [], calm = 0, n = 0, see = 0, to = 0; const burn = () => A.at() && A.peek().shots[A.at()[0]]?.set === 'burn';
  while (A.at() && f++ < 9000) { G.frame(1 / 30); if (burn() && A.at()[1] > 2.5 && f % 15 === 0) { near = out().filter((p) => Math.hypot(p.p.x, p.p.z + 44) < 60); calm += near.filter((p) => CALM.includes(p.st)).length; n += near.length;
    for (const p of near) if ((p.st === 'gawk' || p.st === 'film') && p.t > 1.5) { const d = Math.hypot(p.p.x, p.p.z + 44); see++; if ((Math.sin(p.yaw) * -p.p.x + Math.cos(p.yaw) * (-44 - p.p.z)) / d > 0.7) to++; } } }
  A.stopTale();
  ok(`타는 천막 곁 60m 의 행인 연인원 ${n}명 가운데 걷던 대로 지나가는 사람 ${calm}명, 서서 보는 ${see}명 가운데 불 쪽을 보는 ${to}명`, n > 20 && calm < n * 0.25 && see > 5 && to > see * 0.8);
}
if (on('seat')) {
  // 의자가 밀리면 앉은 사람이 일어난다. 자리는 다음 사람에게 빈다
  clock(13); run(30, () => hold(44, 120, 44));
  let p = G.crowd.find((q) => q.st === 'sit' && !q.spot.o.fixed && q.t > 1 && q.stay - q.t > 6);
  if (!p) { const o = [...G.propList()].find((q) => q.t.key === 'bench' && Math.hypot(q.home.x - 44, q.home.z - 44) < 90 && K.intact(q)); p = G.crowd.find((q) => q.st === 'walk' && !q.cross && !q.pal && !q.parcel); const s = K.seats(o)[0]; p.p.set(s.x + Math.sin(s.yaw) * 0.6, 0.12, s.z + Math.cos(s.yaw) * 0.6); K.take(p, s, 60); run(3, () => hold(44, 120, 44)); }
  const s = p.spot, o = s.o, was = p.st; o.body.wakeUp(); o.body.setLinvel({ x: 2.2, y: 0.5, z: 0.6 }, true); run(2.5, () => hold(44, 120, 44));
  ok(`앉아 있던 ${p.r.job}(${was}): 의자가 밀린 뒤 ${p.st}, 자리 비움 ${s.use !== p}, 의자 온전함 ${K.intact(o)}`, was === 'sit' && p.st !== 'sit' && s.use !== p && !K.intact(o) && !bad());
}
if (on('hero')) {
  // 영웅을 알아본다: 치안이 높으면 손을 흔들거나 반기고, 낮으면 경계한다. 사건이 풀리면 박수
  const L = EVM.law, at = () => { const c = G.crowd.filter((p) => p.st === 'walk' && !p.cross && !p.r.gentle); let b, n = -1; for (const p of c) { const k = c.filter((q) => q.p.distanceTo(p.p) < 7).length; if (k > n) (n = k), (b = p); } return b.p.clone(); };
  const stand = (rep) => { L.fill(rep); clock(13); run(6, () => hold(44, 120, 44)); for (const p of G.crowd) p.hi = 0, p.wave = p.nod = p.wary = 0; const a = at(); let w = 0, n = 0, y = 0, f = 0;
    hold(a.x + 1.2, 1.12, a.z + 0.6); run(3.5, () => { w = Math.max(w, G.crowd.filter((q) => q.wave > 0).length); n = Math.max(n, G.crowd.filter((q) => q.nod > 0).length); y = Math.max(y, G.crowd.filter((q) => q.wary > 0).length); f = Math.max(f, G.crowd.filter((q) => (q.st === 'cheer' || q.st === 'film') && q.p.distanceTo(S.p) < 9).length); });
    return { w, n, y, f }; };
  const hi = stand(92), lo = stand(18);
  ok(`치안 92: 손 흔듦 ${hi.w}, 고개 인사 ${hi.n}, 반김·촬영 ${hi.f}, 경계 ${hi.y}`, hi.w + hi.f > 0 && !hi.y);
  ok(`치안 18: 손 흔듦 ${lo.w}, 경계 ${lo.y}`, !lo.w && lo.y > 0);
  L.fill(70); run(8, () => hold(44, 120, 44)); const c = at(); P.applaud(c); run(0.5, () => hold(c.x, 60, c.z));
  const cl = G.crowd.filter((p) => p.st === 'clap').length, ch = G.crowd.filter((p) => p.st === 'cheer').length; ok(`사건이 풀리면 박수 ${cl}명, 환호 ${ch}명`, cl > 1 && cl + ch > 3);
  run(7, () => hold(c.x, 60, c.z)); ok(`박수 뒤 제 갈 길로: 박수 ${G.crowd.filter((p) => p.st === 'clap').length}, 상태 ${tally()}`, !G.crowd.some((p) => p.st === 'clap' || p.st === 'cheer') && !bad());
}
if (on('rain')) {
  // 비: 우산이 없으면 지붕(차양, 정류장) 아래에서 비를 긋고, 젖은 의자에는 앉지 않는다. 밤에는 사람이 줄고 덜 쉰다
  clock(13, 0.9); let dry = 0, wetSit = 0; run(40, (i) => { hold(44, 120, 44); if (i % 30 === 0) T.rain = 0.9; if (i > 180 && i % 30 === 0) { dry = Math.max(dry, G.crowd.filter((p) => (p.st === 'hang' || p.st === 'sit') && p.soak && p.spot?.dry).length); wetSit += G.crowd.filter((p) => p.st === 'sit' && !p.spot.dry && p.t < p.stay).length; } });
  console.log('비 상태', tally()); ok(`비: 지붕 아래에서 비를 긋는 사람 ${dry}, 젖은 의자에 앉은 사람 ${wetSit}, 우산 ${G.crowd.filter((p) => p.st !== 'off' && p.umb).length}`, dry > 1 && !wetSit && !bad());
  T.rain = 0; clock(13); run(45, () => hold(44, 120, 44)); const day = out().length, dayRest = G.crowd.filter((p) => K.CALM.has(p.st) && p.st !== 'with').length;
  clock(2); run(45, (i) => { hold(44, 120, 44); if (i % 60 === 0) clock(2); }); const night = out().length, nightRest = G.crowd.filter((p) => K.CALM.has(p.st) && p.st !== 'with').length;
  ok(`낮 ${day}명(쉬는 사람 ${dayRest}) / 새벽 2시 ${night}명(쉬는 사람 ${nightRest})`, night < day * 0.75 && nightRest < dayRest * 0.7);
}
if (on('event')) {
  // 작은 사건: 강도는 졸개를 쓰러뜨리면, 풍선은 닿으면 풀린다. 붙잡힌 시민과 아이는 풀려나 고마워한다
  const F = G.mods.foes, V3 = S.p.constructor, find = (k) => EVM.EV.find((e) => e.k === k);
  clock(13); run(2, () => hold(44, 120, 44));
  const e = EVM.begin('mug', new V3(59.4, 0.12, 59.4), 0, 1); run(1, () => hold(44, 120, 44));
  const mine = () => F.foes.filter((f) => f.ev === e.id && F.alive(f)), vic = G.crowd.find((p) => p.st === 'cast' && p.fear), n0 = mine().length;
  ok(`골목 강도: 졸개 ${n0}명, 붙잡힌 시민 ${vic ? vic.r.job : '없음'} (${vic ? vic.p.distanceTo(e.p).toFixed(1) : '-'}m)`, n0 === 2 && !!vic && vic.p.distanceTo(new V3(59.4, 0.12, 59.4)) < 0.5);
  const by = G.crowd.filter((p) => p.st === 'walk' && !p.cross && !p.pal && p !== vic).slice(0, 3); const stand = () => by.forEach((p, i) => (p.st === 'walk' || p.st === 'wait') && p.p.set(59.4 + i * 0.25, 0.12, 55 - i * 1.5)); run(1.8, (i) => { hold(44, 120, 44); if (i < 50) stand(); }); /* 셋을 0.8초 동안 강도 곁(4~7m)에 세워 둔다: 알림은 0.8초마다 9.5m 안의 사람에게 가는데, 옮겨 놓은 사람이 제 갈 길로(뛰는 사람은 초속 3.3m) 떠나 첫 알림 전에 10m 밖으로 나간 적이 있다 */
  ok(`강도 옆 행인 셋: ${by.map((p) => p.st)}`, by.every((p) => ['flinch', 'flee', 'cower', 'film'].includes(p.st)));
  for (const f of mine()) f.hp = 0, f.st = 'out'; run(1.5, () => hold(59.4, 40, 66)); ok(`졸개를 쓰러뜨리면 해결: 사건 ${find('mug') ? '남음' : '끝'}, 시민 ${vic.st}`, !find('mug') && vic.st === 'cheer' && !vic.fear);
  run(6, () => hold(59.4, 40, 66)); ok(`풀려난 시민은 제 갈 길로: ${vic.st}`, vic.st === 'walk' || vic.st === 'wait' || K.CALM.has(vic.st));
  const kids = () => { for (const p of G.crowd) if (p.r.gait === 'kid' && p.st !== 'off' && p.st !== 'cast') K.leave(p); }; /* 놓친 풍선은 꺼져 있거나 혼자 걷는 아이만 데려온다(어른과 걷는 아이를 떼어 오지 않는다). 아이는 200명 가운데 10명이고 셋에 둘은 짝지어 걸어서 그런 아이가 하나도 없는 때가 있었다(그때는 아이 없이 풍선만 걸려 있다가 나중에 온다). 아이들을 제 갈 길로 보내 놓고 사건을 연다 */ kids(); const law0 = EVM.law[0], b = EVM.begin('lost', new V3(59.4, 0.12, 59.4), 0, 1), top = b.pts[0].clone(); run(1, () => hold(44, 120, 44));
  const kid = G.crowd.find((p) => p.st === 'cast' && p.up); ok(`놓친 풍선: 높이 ${top.y.toFixed(1)}m, 올려다보는 아이 ${kid ? kid.r.job : '없음'}`, top.y >= 7 && top.y <= 13 && !!kid && kid.r.gait === 'kid');
  run(1, () => hold(top.x + 1, top.y + 0.5, top.z)); ok(`풍선에 닿으면 해결: 사건 ${find('lost') ? '남음' : '끝'}, 아이 ${kid.st}, 치안 ${law0}→${EVM.law[0]}`, !find('lost') && kid.st === 'cheer' && EVM.law[0] > law0);
  kids(); const t = EVM.begin('lost', new V3(59.4, 0.12, 59.4), 0, 1); run(1, () => hold(44, 120, 44)); const k2 = G.crowd.find((p) => p.st === 'cast' && p.up); t.t = t.T + 1; run(1, () => hold(44, 120, 44)); ok(`시간이 지나면 실패: 아이 ${k2?.st}`, !find('lost') && !!k2 && k2.st !== 'cast');
  // 레이드를 치르는 동안에는 기지 단말이 열리지 않는다
  const R = G.mods.raid?.RAID, base = G.mods.cityMod.BASES[0]; if (R) { S.p.set(base.x, 0.6, base.z + 9.2); S.ground = true; const open = !!EVM.atBase(); Object.assign(R, { st: 'fight' }); R.who.add(G.net.id); const shut = !EVM.atBase(); R.st = 'lobby'; const lobby = !!EVM.atBase(); R.st = 'off'; R.who.clear(); ok(`기지 단말: 평소 ${open}, 레이드 전투 중 숨김 ${shut}, 대기실에서는 열림 ${lobby}`, open && shut && lobby); }
}
process.exit();
