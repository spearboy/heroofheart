// 재료, 기술 강화, 레이드. 묶음 이름을 주면 그것만: craft first5 last5 flow
import { G, key } from './env.mjs';
const S = G.S, { raid: R, craft: C, boss: Q, stats: X, combat: K, foes: F, events: E, tag: T } = G.mods, only = process.argv[2], on = (x) => !only || only === x;
G.pause(true);
const ok = (n, c, d = '') => { console.log(c ? '통과' : '실패', n, d); if (!c) process.exitCode = 1; },
  run = (t, f, dt = 1 / 30) => { for (let i = 0; i < t / dt; i++) { G.frame(dt); if (f?.()) return i * dt; } return t; },
  give = (n) => X.me().mat.fill(n);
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
  R.request(0, 'now', k); await R.ready(); run(6.6);
  const st = R.RAID.st, on1 = G.mods.raid.B.st, seq = R.B.seq;
  for (const h of [0, 1]) { if (h) R.takeHit(R.B.max * 0.55); run(h ? 34 : 26, () => { S.hp = 1e6; S.p.set(R.RAID.p.x + 9, 0.98, R.RAID.p.z); S.v.set(0, 0, 0); if (R.B.at < 0.05 && R.B.act) used.add(R.B.act); if (![R.B.p.x, R.B.p.y, R.B.p.z, R.B.yaw, S.hp].every(Number.isFinite)) nan++; const x = R.B.p.x - Math.round(R.B.p.x / 44) * 44, z = R.B.p.z - Math.round(R.B.p.z / 44) * 44; if (!R.B.air && Math.max(Math.abs(x), Math.abs(z)) < 14.6) out++; R.RAID.wreck = 5; }, 1 / 20); }
  const ph = R.B.ph; for (let i = 0; i < 40 && R.RAID.st === 'fight'; i++) R.takeHit(R.B.max / 20); run(0.3);
  const end = R.RAID.st; run(7);
  ok(`${nm}: 등장, 공격 ${R.B.seq}번, 폭주, 격파, 보상`, st === 'fight' && on1 === 'on' && R.B.seq - seq > 8 && ph === 2 && end === 'end' && R.RAID.st === 'off' && X.me().won[k] === won + 1 && X.me().mat[8] > core && !nan && !out && !G.boss, `${st} ${end} ${R.RAID.st} 이상값 ${nan} 건물 속 ${out}`);
}
if (on('flow')) {
  G.setChar(0); G.start(); run(0.2);
  R.request(0, 'now', 0); run(6.6); const m = R.B.max;
  let hp = R.B.hp; S.p.set(R.B.p.x + R.B.rad + 1.2, 0.98, R.B.p.z); S.prev.copy(S.p); G.cam.yaw = -Math.PI / 2; K.attack(); run(0.5); ok('평타가 큰 빌런에게 맞음', R.B.hp < hp, (hp - R.B.hp).toFixed(0));
  hp = R.B.hp; F.strike(S.p, { x: -1, y: 0, z: 0 }, 1, 7, 10, {}); ok('바로 앞 타격 판정', R.B.hp < hp);
  hp = R.B.hp; F.strike({ x: R.B.p.x + 30, y: 1, z: R.B.p.z }, { x: -1, y: 0, z: 0 }, 3, 7, 10, {}); ok('먼 타격은 맞지 않음', R.B.hp === hp);
  // 실제 조작처럼 때리면서 이길 수 있는지: 전투 모드로 달려가 평타와 기술을 쓰고 가끔 피하는 서툰 영웅. 세 번 쓰러지면 진다
  const tries = [];
  for (let n = 0; n < 3 && !tries.some((x) => x.ok); n++) {
    if (n) { R.stopRaid(); run(1); R.request(0, 'now', 0); run(6.6); }
    S.hp = S.hpMax;
    const t = run(420, () => { while (!S.fight && !S.down && !S.gasp) { key('KeyT'); key('KeyT', false); } const b = R.B, dx = b.p.x - S.p.x, dz = b.p.z - S.p.z, l = Math.hypot(dx, dz); G.cam.yaw = Math.atan2(dx, dz); const danger = b.act && b.at > b.w * 0.45 && b.at < b.w && !(b.down > 0); key('ShiftLeft', l > b.rad + 3 || danger); key('KeyW', !danger && l > b.rad + 1.6); key('KeyS', danger && l < 9); if (danger) { if (S.ground && Math.random() < 0.08) K.dodge(); } else if (l < b.rad + 3) { K.attack(); if (Math.random() < 0.05) K.useSkill((Math.random() * 4) | 0); } return R.RAID.st !== 'fight'; });
    for (const q of ['KeyW', 'KeyS', 'ShiftLeft']) key(q, false);
    tries.push({ ok: R.RAID.ok && R.RAID.falls < 3 && t > 60 && t < 420, s: `${t.toFixed(0)}초, 쓰러짐 ${R.RAID.falls}번, 파괴 ${R.RAID.wreck.toFixed(0)}%, 남은 체력 ${((R.B.hp / R.B.max) * 100).toFixed(0)}%` });
  }
  ok('레벨 1 혼자서 이길 수 있는 난이도(세 번 안에)', tries.some((x) => x.ok), tries.map((x) => x.s).join(' / '));
  run(7);
  R.request(0, 'now', 9); run(6.6); const law = E.law[R.RAID.z]; R.RAID.wreck = 99.99; run(1); ok('파괴도가 차면 실패하고 치안이 떨어짐', R.RAID.st === 'end' && !R.RAID.ok && E.law[R.RAID.z] < law - 20); run(7); ok('실패 뒤 정리', R.RAID.st === 'off' && !G.boss);
  R.request(0, 'now', 9); run(6.6); const law3 = E.law[R.RAID.z], left = [];
  for (let i = 0; i < 3; i++) { Object.assign(S, { iv: 0, gasp: 0, down: 0, hp: 50 }); K.hurt(1e6, R.B.p); left.push(R.RAID.falls + R.RAID.st); if (i < 2) run(4); }
  ok('합쳐서 세 번 쓰러지면 실패', left.join() === '1fight,2fight,3end' && !R.RAID.ok && E.law[R.RAID.z] < law3, left.join()); run(8);
  R.request(0, 'now', 0); ok('다음 레이드는 기회가 다시 세 번', R.RAID.falls === 0); R.stopRaid();
  G.start(); R.request(0, 'now', 1); run(2); G.start(); ok('다시 시작하면 레이드도 치워짐', R.RAID.st === 'off'); T.startTag(); R.request(0, 'now', 1); ok('술래잡기 중에는 시작되지 않음', R.RAID.st === 'off'); T.stopTag();
}
process.exit();
