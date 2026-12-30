// 사슬 잡기: 묶어서 끌기, 돌려 던지기, 시민, 잡은 채 왼손 스윙, 놓아지는 경우, 방장과 참가자 동기화. 묶음 이름을 주면 그것만: foe folk swing wall off net
import { fork } from 'child_process'; import { fileURLToPath } from 'url';
const ME = fileURLToPath(import.meta.url), role = process.argv[2] || '', ROLE = /^(host|guest)$/.test(role), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const { G, H, key, E } = await import('./env.mjs');
const { S, net, crowd, mods: { foes: F, combat: C, peopleMod: P, events: V, stats: X, tag, raid: R } } = G, foes = F.foes;
G.pause(true);
const ok = (n, c, d = '') => { console.log(c ? '통과' : '실패', ROLE ? `[${role}]` : '', n, d); if (!c) process.exitCode = 1; }, on = (n) => !role || role === n;
const run = (n, f) => { for (let i = 0; i < n; i++) { G.frame(1 / 60); f?.(i); } }, click = (b) => H['el:mousedown'].forEach((f) => f({ button: b })), up = (b) => H.mouseup.forEach((f) => f({ button: b })), tap = (c) => { key(c); key(c, false); };
const X0 = 22, put = (x = X0, z = 0, y = 0.98) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = y < 2; S.air = S.ground ? 0 : 1; S.yaw = G.cam.yaw = 0; G.cam.pitch = 0.18; };
const mode = (m) => { while ((S.swing ? 0 : S.fight ? 1 : 2) !== m) tap('KeyT'); };
const home = (m = 1) => { F.clearFoes(); for (const k in G.keys) G.keys[k] = false; Object.assign(S, { atk: null, cast: null, down: 0, gasp: 0, sink: 0, hp: S.hpMax, iv: 1e9, energy: 100, trick: null, wall: null }); C.loose(S); G.releaseAll(); mode(m); put(); run(2); };
const chest = (p) => { const t = p.B.chest.translation(); return S.p.clone().set(t.x, t.y, t.z); }, gap = (p) => chest(p).distanceTo(S.p), speed = (p) => { const v = p.B.chest.linvel(); return Math.hypot(v.x, v.y, v.z); };
const stretch = (p) => { const a = p.B.chest.translation(); return Math.max(...Object.values(p.B).map((b) => { const t = b.translation(); return Math.hypot(t.x - a.x, t.y - a.y, t.z - a.z); })) / p.r.h; }, finite = (p) => Object.values(p.B || {}).every((b) => { const t = b.translation(); return Number.isFinite(t.x + t.y + t.z); });
const catchFoe = (type, d) => { const f = F.spawnFoe(type, X0, d, 0); f.wake = false; f.home.copy(f.p); click(2); run(16); return f; };
const near = (d) => { const p = crowd.find((q) => !q.r.gentle && q.st === 'walk'); p.p.set(X0, 0.12, d); p.root.position.copy(p.p); for (const q of crowd) if (q !== p && Math.hypot(q.p.x - S.p.x, q.p.z - S.p.z) < 30) q.p.x += 60; return p; };

if (!ROLE) {
  G.setChar(0); G.start(); X.wipe();
  if (on('foe')) for (const [type, d] of [[0, 8], [1, 20], [2, 8]]) {
    home(); const f = catchFoe(type, d), n = ['돌격수', '총잡이', '파괴자'][type];
    ok(`${n} ${d}m 묶기`, S.hold?.p === f && f.st === 'doll' && S.hold.spin === 0 && S.hook.on && S.hook.hand === 'R');
    let far = 0, st = 0, bad = 0; const sp = []; run(90); const h0 = f.hp; G.keys.KeyW = true; const z0 = S.p.z; run(480, (i) => { if (bad || !f.B) return void bad++; far = Math.max(far, gap(f)); st = Math.max(st, stretch(f)); bad += !finite(f) || f.st !== 'doll' || S.hold?.p !== f || S.hook.a.distanceTo(chest(f)) > 0.5; if (i > 200) { const v = f.B.hips.linvel(); sp.push(Math.hypot(v.x, v.z)); } });
    const w = Math.hypot(S.v.x, S.v.z); ok(`끌기: 거리 최대 ${far.toFixed(1)}m, 몸 길이 최대 ${st.toFixed(2)}, 걷는 속도 ${w.toFixed(1)}, 끌리는 속도 ${Math.min(...sp).toFixed(1)}~${Math.max(...sp).toFixed(1)}`, far < 4.6 && st < 1.75 && !bad && Math.abs(w - 6.4 * (type === 2 ? 0.55 : 0.8)) < 0.4);
    G.keys.ShiftLeft = true; run(180); G.keys.KeyW = G.keys.ShiftLeft = false; if (type < 2) ok(`달리며 끌면 긁혀 체력 ${h0.toFixed(0)} → ${f.hp.toFixed(0)}`, f.hp < h0 && f.hp > 0);
    { const I = f.J.chest.matrixWorld.clone().invert(), at = (n, y = 0) => S.p.clone().set(0, y, 0).applyMatrix4(f.J[n].matrixWorld).applyMatrix4(I), q = ['L', 'R'].flatMap((e) => [at('el' + e), at('el' + e, -0.2)]); ok('묶인 팔이 몸통 옆에 붙어 보임', q.every((v) => Math.abs(v.x) < 0.2 && v.z < 0.02 && v.z > -0.2 && v.y < 0.1), q.map((v) => v.toArray().map((x) => x.toFixed(2)).join()).join(' / ')); }
    { const L = []; for (let y = -3.1; y < 3.2; y += 0.1) { S.hold.spin = 0; C.windup(S, y); L.push(S.hold.turn / 6.283); } S.hold.spin = 0; ok(`어느 쪽을 봐도 한 바퀴 이상 ${Math.min(...L).toFixed(2)}~${Math.max(...L).toFixed(2)}`, Math.min(...L) > 1.03 && Math.max(...L) < 1.95); }
    put(); P.carry(f, S.p.clone().add({ x: 0, y: 0, z: -2 })); run(40); f.hp = f.max = 400; const other = F.spawnFoe(0, X0 + 2.3, 0, 0), t = F.spawnFoe(0, X0, 13, 0); for (const q of [other, t]) { q.hp = q.max = 500; q.cool = 99; }
    const a0 = Math.atan2(chest(f).x - S.p.x, chest(f).z - S.p.z); let turn = 0, a = a0, top = -9, k = 0; click(2); const plan = (S.hold.turn / 6.283).toFixed(2); while (S.hold && k++ < 120) { run(1); if (!f.B) break; const c = chest(f), b = Math.atan2(c.x - S.p.x, c.z - S.p.z); if (S.hold) { turn += Math.atan2(Math.sin(b - a), Math.cos(b - a)); top = Math.max(top, c.y - S.p.y); a = b; } if (k < 20) { other.p.x = X0 + 2.3; other.p.z = 0; } }
    const v = speed(f), dir = f.B.chest.linvel(); ok(`돌리기 ${(k / 60).toFixed(2)}초, 계획 ${plan}, ${(turn / 6.283).toFixed(2)}바퀴, 높이 ${top.toFixed(1)}m`, Math.abs(k / 60 - (type === 2 ? 1 : 0.7)) < 0.06 && turn > 6.28 && turn < 12.2 && top > 0.4);
    ok(`던진 속도 ${v.toFixed(0)}m/s, 앞으로 ${dir.z.toFixed(0)}, 위로 ${dir.y.toFixed(1)}`, Math.abs(v - (type === 2 ? 16 : 24)) < 3 && dir.z > v * 0.8 && dir.y > 0 && !S.hook.on && !S.hold);
    ok('돌리는 몸에 맞은 적이 넘어짐', other.hp < 500 && other.st === 'doll'); let hit = 0; run(90, () => (hit ||= t.st === 'doll')); ok(`던져 맞힌 적도 넘어짐, 던져진 적 체력 ${f.hp.toFixed(0)}/400`, hit && t.hp < 500 && f.hp < 400);
    let rise = 0; run(480, () => (rise ||= f.st === 'getup' || f.st === 'chase')); ok('던져진 뒤 다시 일어남', rise && Math.hypot(f.p.x, f.p.y, f.p.z) < 200);
  }
  if (on('foe')) { // 쓰러진 적, 일어나는 적, 묶인 채 죽은 적
    home(); let f = F.spawnFoe(0, X0, 6, 0); f.st = 'getup'; f.t = 0; click(2); run(16); ok('일어나는 중인 적도 묶임', S.hold?.p === f); f.hp = 1; F.harm(f, 50, 0, 0, 0, 0, 0); run(420); ok('묶인 채 쓰러진 적은 사라지지 않음', S.hold?.p === f && f.B && f.hp === 0); click(2); run(60 * 9); ok('던지면 사라짐', f.st === 'off');
    home(); f = catchFoe(0, 6); const n = S.atkN; click(0); tap('Digit1'); S.cd = 0; tap('KeyG'); ok('잡고 있으면 평타와 스킬이 나가지 않음', S.atkN === n && !S.atk && !S.cast && !(S.cd > 0) && E('msg').textContent.includes('던지세요')); tap('KeyQ'); ok('회피는 됨', S.roll > 0); run(50); key('Space'); key('Space', false); run(2); ok('점프는 됨', S.v.y > 4 && S.hold);
    home(); S.hook.zip = true; f = catchFoe(0, 6); ok('가속 줄을 쓴 뒤에도 잡기 자세', S.hold && !S.hook.zip);
  }
  if (on('folk')) {
    home(); const g = crowd.find((q) => q.r.gentle); g.st = 'walk'; for (const q of crowd) if (q !== g && Math.hypot(q.p.x - X0, q.p.z) < 32) q.p.x += 60; g.p.set(X0, 0.12, 4); console.log('  ', g.r.job, g.st); click(2); run(16); ok('어린이와 어르신은 잡히지 않음', !S.hold && g.st !== 'doll', S.hold?.p.r.job || ''); run(30);
    const p = near(7); click(2); run(16); ok('시민 묶기', S.hold?.p === p && p.st === 'doll'); run(240); ok('4초 끌어도 일어나지 않음', p.st === 'doll' && gap(p) < 4.6);
    const f = F.spawnFoe(0, X0, 12, 0); f.hp = f.max = 500; click(2); let k = 0; while (S.hold && k++ < 80) run(1); ok(`시민 던지기 ${speed(p).toFixed(0)}m/s`, !S.hold && speed(p) > 20); let hit = 0, rise = 0; run(420, () => { hit ||= f.hp < 500; rise ||= p.st === 'getup'; }); ok('시민에 맞은 적이 다치고, 시민은 스스로 일어남', hit && rise && p.hp === undefined);
    home(); const q = near(5), e = F.spawnFoe(0, X0 + 3, 9, 0); click(2); run(16); ok('적이 있으면 적을 먼저', S.hold?.p === e && q.st !== 'doll');
  }
  if (on('swing')) for (const who of ['foe', 'folk']) {
    home(); const p = who === 'foe' ? catchFoe(0, 6) : (near(6), click(2), run(16), S.hold.p); mode(0); ok('모드를 바꿔도 놓지 않음', S.hold?.p === p && S.hook.on && S.swing);
    put(X0, -60, 40); P.carry(p, S.p.clone().add({ x: 0, y: -3, z: 0 })); S.v.set(0, 0, 18); let two = 0, right = 0, far = 0, st = 0, bad = 0, zip = 0, below = 0, n = 0, sum = 0, ropes = 0, top = 0;
    for (let i = 0; i < 60 * 14 && !bad; i++) { if (S.ground || i % 90 === 0) { click(0); ropes += S.rope.on; } if (i % 90 === 20) { G.grab('E'); G.grab(2); } if (i % 90 === 60) up(0); if (i % 90 === 70) { const z = S.zipN; key('Space'); key('Space', false); zip += (S.zipN || 0) !== (z || 0); } run(1); two += S.rope2.on; right += S.rope.on && S.rope.hand !== 'L'; bad += S.hold?.p !== p || !finite(p); if (bad) break; far = Math.max(far, gap(p)); st = Math.max(st, stretch(p)); if (S.rope.on) { n++; below += chest(p).y < S.p.y; } sum += S.v.length(); top = Math.max(top, S.v.length()); if (Math.abs(S.p.z) > 150 || Math.abs(S.p.x) > 150) { const d = chest(p).sub(S.p); put(X0, -100, 45); S.v.set(0, 0, 18); P.carry(p, S.p.clone().add(d)); } }
    ok(`${who === 'foe' ? '적' : '시민'} 잡고 왼손 스윙: 줄 ${ropes}번, 평균 ${(sum / 840).toFixed(0)}m/s 최고 ${top.toFixed(0)}, 거리 최대 ${far.toFixed(1)}m, 몸 길이 ${st.toFixed(2)}, 아래에 매달림 ${Math.round((below / n) * 100)}%`, !bad && ropes > 4 && !two && !right && !zip && far < 14 && below / n > 0.6, bad ? '놓침' : '');
    put(X0, -60, 50); P.carry(p, S.p.clone().add({ x: 0, y: -3, z: 0 })); S.v.set(0, 0, 15); run(10); click(2); let k = 0; while (S.hold && k++ < 90) run(1); ok(`공중에서 던지기 ${speed(p).toFixed(0)}m/s`, !S.hold && speed(p) > 20 && !S.rope2.on); run(60 * 9); ok('그 뒤 정상', p.st !== 'doll' || p.t < 7, p.st);
  }
  if (on('wall')) {
    // 건물 바로 옆에서: 어디에 부딪혀도 값이 튀지 않고 건물 안에 남지 않는다
    home(); put(18, -11); S.yaw = G.cam.yaw = -Math.PI / 2; G.keys.KeyW = true; run(150); G.keys.KeyW = false; const face = S.p.x; ok('건물 벽 앞', face > 13 && face < 15.5, face.toFixed(1));
    const inside = (v) => Math.abs(v.x) < face - 0.9 && Math.abs(v.z) < face - 0.9;
    for (const type of [0, 2]) for (const [n, yaw] of [['벽 따라', 0], ['벽 쪽으로', -Math.PI / 2], ['길 쪽으로', Math.PI / 2]]) {
      home(); put(face + 1.1, -11); const f = F.spawnFoe(type, face + 1.4, -6, 0); f.hp = f.max = 1e4; click(2); run(70); const had = S.hold?.p === f; G.cam.yaw = yaw; click(2); let top = 0, bad = 0, k = 0, up = 0; const see = () => { if (!f.B) return; top = Math.max(top, speed(f)); bad += !finite(f); };
      while (S.hold && k++ < 90) run(1, see); run(600, () => { see(); up ||= f.st === 'getup' || f.st === 'chase'; }); ok(`${['돌격수', , '파괴자'][type]} 벽 옆에서 돌려 ${n} 던지기, 최고 ${top.toFixed(0)}m/s`, had && !S.hold && !bad && top < 65 && up && !inside(f.p) && Math.hypot(f.p.x, f.p.z) < 90, [had, k, up, f.st, f.p.toArray().map((x) => x.toFixed(1))].join(' '));
    }
    home(); put(face + 0.4, face - 6); const f = F.spawnFoe(0, face + 0.6, face - 2, 0); f.hp = f.max = 1e4; click(2); run(60); let far = 0, top = 0, bad = 0, deep = 0; const see = () => { if (!f.B) return void bad++; far = Math.max(far, gap(f)); top = Math.max(top, speed(f)); bad += !finite(f); deep += inside(chest(f)); };
    G.keys.KeyW = true; while (S.p.z < face + 1 && top < 1e3) run(1, see); S.yaw = G.cam.yaw = -Math.PI / 2; run(240, see); G.keys.KeyW = false; ok(`건물 모퉁이를 돌아 끌기: 거리 최대 ${far.toFixed(1)}m, 최고 ${top.toFixed(0)}m/s`, S.hold?.p === f && !bad && !deep && far < 8 && top < 40, [bad, deep, S.p.x.toFixed(1)].join(' '));
  }
  if (on('off')) {
    const t = (n, f, after = 3) => { home(); const p = near(6); click(2); run(20); const was = S.hold?.p === p; f(p); run(after); ok('놓아짐: ' + n, was && !S.hold && !S.hook.on && !P.holder(p), was ? '' : '잡히지 않음'); S.down = S.sink = S.gasp = 0; };
    t('쓰러짐', () => { S.iv = 0; S.hold && C.hurt(1e6, null); }); t('바다', () => C.drown()); t('처음 위치', () => tap('KeyR')); t('속박', () => { S.bound = 1; }); S.bound = 0; t('메뉴', () => G.toMenu()); G.start(); t('멀어짐', () => { S.hold.t = 2; S.p.x += 30; S.prev.copy(S.p); }); t('대상이 사라짐', (p) => { P.dollOff(p); p.st = 'walk'; }); t('레이드 시작', () => { R.ask('now', 0); run(60 * 5); }); R.stopRaid(); G.start(); run(5); t('술래잡기', () => tag.startTag()); click(2); run(30); ok('술래잡기에서는 잡히지 않음', !S.hold && S.swing); tag.stopTag(); G.start();
    home(); const f = catchFoe(0, 6); F.clearFoes(); run(2); ok('놓아짐: 적이 치워짐', f.st === 'off' && !S.hold && !S.hook.on);
    // 레이드: 빌런에게는 예전처럼 날아가고, 시민은 잡지 않고, 졸개는 잡아서 빌런에게 던질 수 있다
    home(); R.ask('now', 0); for (let i = 0; i < 60 * 20 && R.RAID.st !== 'fight'; i++) run(1); const B = R.B, face = (d) => { S.p.set(B.p.x, 0.98, B.p.z - d); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = true; S.yaw = G.cam.yaw = 0; S.atk = S.cast = null; S.down = S.gasp = 0; S.hp = S.hpMax = 1e6; };
    run(60); face(12); C.loose(S); click(2); run(13); ok('빌런에게는 내가 날아감', R.RAID.st === 'fight' && !S.hold && S.v.z > 8, S.v.z.toFixed(0)); run(40); face(40); const c = near(0); c.p.set(S.p.x, 0.12, S.p.z + 5); click(2); run(16); ok('레이드에서는 시민을 잡지 않음', !S.hold);
    const m = F.spawnFoe(0, S.p.x - 1, S.p.z - 3, 0); m.hp = m.max = 1e4; C.seize(S, m); S.hook.on = true; run(20); for (let i = 0; i < 900 && (B.p.y > 0.3 || B.act); i++) run(1); face(12); P.carry(m, S.p.clone().add({ x: 0, y: 0, z: -2 }));
    const b0 = B.hp, held = S.hold?.p === m; click(2); for (let i = 0; i < 150 && B.hp === b0; i++) run(1); ok(`던진 졸개가 빌런에게 맞음 ${b0.toFixed(0)} → ${B.hp.toFixed(0)}`, held && B.hp < b0, B.p.toArray().map((x) => x.toFixed(0)) + ' / ' + S.p.toArray().map((x) => x.toFixed(0))); R.stopRaid(); G.start(); run(3);
  }
  if (on('net')) {
    const a = fork(ME, ['host']), b = fork(ME, ['guest']); a.on('message', (m) => b.connected && b.send(m)); b.on('message', (m) => a.connected && a.send(m));
    const kill = setTimeout(() => { console.log('실패 시간 초과'); a.kill(); b.kill(); process.exit(1); }, 90000); let n = 0; for (const x of [a, b]) x.on('exit', (c) => { if (c) process.exitCode = 1; if (++n === 2) { clearTimeout(kill); process.exit(); } });
  } else process.exit();
}
/* ───── 두 프로세스: 방장과 참가자 ───── */
const say = (m) => process.connected && process.send(JSON.parse(JSON.stringify(m))), conn = { open: true, send: say };
if (role === 'host') {
  G.setChar(0); G.start(); net.host = net.live = true; mode(1); put(X0 + 4, -4); S.iv = 1e9; let f, q = null, g = false, top = 0, spin = 0, near = 99;
  const rs = () => net.players.get(1)?.R.S, see = () => { const h = rs()?.hold, p = f; return { st: p.st, hp: p.hp, held: h?.p.i ?? -1, spin, top, gap: h?.p.B ? chest(h.p).distanceTo(rs().p) : -1, hook: h?.p.B ? rs().hook.a.distanceTo(chest(h.p)) : -1, near, mine: S.hold?.p.i ?? -1, toss: rs()?.tossT, at: p.p.toArray(), z: S.p.z }; };
  const ask = { spawn: () => { F.clearFoes(); f = F.spawnFoe(0, X0, 9, 0); f.cool = 99; f.hp = f.max = 300; }, clear: () => { top = spin = 0; near = 99; }, folk: (m) => { f = crowd[m.i]; }, take: () => { ok('방장이 먼저 잡음', C.seize(S, f)); S.hook.on = true; S.hook.hand = 'R'; }, walk: (m) => { G.keys.KeyS = m.on; }, spin: () => click(2), drop: () => { const h = rs()?.hold; const p = h?.p; G.netTest.drop(1, true); run(1); ok('잡은 사람이 나가면 풀림', p && !P.holder(p) && p.st === 'doll'); } };
  process.on('message', (m) => { if (m.t === 'ready') { net.conns.set(1, conn); say({ t: 'hi', id: 1, orbs: [], w: net.world(), tag: null }); g = true; return; } if (m.t === 'done') return setTimeout(() => process.exit(), 50); if (m.t === 'ask') { ask[m.k]?.(m); say({ t: 'ans', n: m.n, ...see() }); return; } net.fromGuest(1, m); });
  let was = null; while (1) { if (g) run(2, () => { const s = rs(); if (!s) return; if (s.hold) { was = s.hold.p; spin = Math.max(spin, s.hold.spin); } else if (was?.B) top = Math.max(top, speed(was)); }); await wait(12); }
}
if (role === 'guest') {
  G.setChar(1); G.start(); net.up = conn; const ans = new Map(); let n = 0; process.on('message', (m) => { if (m.t === 'ans') return ans.set(m.n, m); net.fromHost(m, 'AAAAAA'); }); say({ t: 'ready' });
  const pump = async (c, ms = 6000) => { for (const e = Date.now() + ms; Date.now() < e; ) { run(1); if (await c?.()) return true; await wait(12); } return false; }, ask = async (k, o = {}) => { const i = ++n; say({ t: 'ask', k, n: i, ...o }); await pump(() => ans.has(i)); return ans.get(i); }, till = async (c, ms = 5000) => { let r; const e = Date.now() + ms; do { await pump(null, 60); r = await ask('see'); if (c(r)) return r; } while (Date.now() < e); console.log('  ', JSON.stringify(r)); return null; };
  await pump(() => net.live && net.players.size === 1); S.iv = 1e9; mode(1); put(X0, 3); await ask('spawn'); await pump(() => foes.some(F.alive)); const f = foes.find(F.alive);
  await pump(null, 300); put(X0, f.p.z - 18); S.p.x = S.prev.x = f.p.x; await pump(null, 400); click(2); await pump(() => S.hold, 1500); const G0 = []; for (let i = 0; i < 25; i++) { await pump(null, 30); const r = await ask('see'); if (r.held === f.i) G0.push(r.gap); } ok('참가자가 적을 묶음', S.hold?.p === f && f.st === 'doll'); ok('방장 화면에서도 같은 적이 묶임', await till((r) => r.held === f.i && r.st === 'doll')); ok('방장 화면에서도 먼 곳에서 끌려옴', G0[0] > 8 && G0.at(-1) < 5, G0.filter((_, i) => i % 4 === 0).map((x) => x.toFixed(1)).join(' '));
  G.keys.KeyS = true; let gone = 0; await pump(() => { gone += !S.hold; }, 3000); G.keys.KeyS = false; const d = await ask('see'); ok(`3초 끌기: 방장 화면의 거리 ${d.gap.toFixed(1)}m, 사슬 끝 오차 ${d.hook.toFixed(2)}m`, !gone && d.gap > 0 && d.gap < 6 && d.hook < 0.5 && f.st === 'doll');
  await ask('clear'); const hp = f.hp; G.cam.yaw = Math.PI; await pump(null, 300); click(2); ok('참가자가 던짐', await pump(() => !S.hold, 3000)); const r = await till((r) => r.held === -1 && r.top > 15); ok(`방장 화면에서도 돌리고(${r?.spin.toFixed(2)}) 날아감 ${r?.top.toFixed(0)}m/s`, r && r.spin > 0.6 && r.top < 32);
  ok('부딪힌 피해가 방장에게 전달', await till((r) => r.hp < hp - 5)); ok('일어난 뒤 같은 자리', await pump(() => f.st === 'chase' && f.p.distanceTo(f.tp) < 2, 12000));
  // 동시에 잡기
  put(X0, f.p.z - 3); S.p.x = S.prev.x = f.p.x; say({ t: 'ask', k: 'take', n: ++n }); C.seize(S, f); S.hook.on = true; ok('동시에 잡으면 방장 쪽만 남음', S.hold?.p === f && (await pump(() => !S.hold && net.players.get(0).R.S.hold?.p === f, 4000)) && (await ask('see')).mine === f.i);
  const h = net.players.get(0).R.S, G1 = [gapTo(h, f)]; ok('방장이 잡은 적이 이 화면에서도 끌림', (await pump(() => (G1.push(gapTo(h, f)), G1.at(-1) < 4), 5000)) && h.hold?.p === f && f.st === 'doll', G1.filter((_, i) => i % 20 === 0).map((x) => x.toFixed(1)).join(' ')); click(2); await pump(null, 400); ok('남이 잡은 적은 못 잡음', S.hold?.p !== f); if (S.hold) C.loose(S);
  let sp = 0, top = 0; await ask('spin'); await pump(() => { sp = Math.max(sp, h.hold?.spin || 0); if (!h.hold && f.B) top = Math.max(top, speed(f)); return top > 15 && !h.hold; }, 4000); ok(`방장이 던지는 것도 보임 ${sp.toFixed(2)}, ${top.toFixed(0)}m/s`, sp > 0.3 && top > 15);
  // 시민
  await pump(null, 800); put(X0, 30); const p = near(0); p.p.z = 36; p.p.x = X0; for (const q of crowd) if (q !== p && Math.hypot(q.p.x - X0, q.p.z - 30) < 30) q.p.x += 60; for (const q of foes) if (F.alive(q)) q.p.z += 0; await ask('folk', { i: p.i }); await ask('clear'); S.hook.on = true; ok('참가자가 시민을 묶음', C.seize(S, p)); S.hook.hand = 'R'; const c = await till((r) => r.held === p.i && r.gap < 6); ok('방장 화면에서도 같은 시민이 잡은 사람 곁에 묶임', c && c.st === 'doll'); click(2); await pump(() => !S.hold, 3000); ok('시민 던지기가 방장 화면에 보이고 스스로 일어남', (await till((r) => r.held === -1 && r.top > 15)) && (await till((r) => /getup|flee|angry|walk|off/.test(r.st), 9000)));
  // 이상한 값
  const base = { ...G.netTest.pack(), id: 2, c: 2, n: '시험' }, J = [null, NaN, -1, 1e9, 0.5, 'x', {}, [], [1], [5, 0.5], [219, 1], [0, -1], [0, 2], [0, NaN], [1e9, 0], [5, 0, 0], ['5', 0], [5, 1e9, 0, 0, 0, 0, 0], [5, 0, 0, 0, NaN, 0, 0], Array(7).fill('x')]; let err; try { for (let i = 0; i < 1500; i++) { G.netTest.gotState(2, { ...base, ts: Math.round(net.now * 1000) + i, hd: J[(i * 7) % J.length], th: J[(i * 3) % J.length] }); net.fromHost({ t: 'hx', i: J[i % J.length] }); if (i % 10 === 0) run(1); } } catch (e) { err = e; console.log(e.stack); } ok('이상한 잡기 메시지를 견딤', !err && [...crowd, ...foes].every((q) => Number.isFinite(q.p.x + q.p.y + q.p.z) && finite(q))); G.netTest.drop(2, true); run(2);
  const q = near(0); put(X0, 30); q.p.z = 34; q.p.x = X0; C.seize(S, q); S.hook.on = true; await till((r) => r.held === q.i); await ask('drop'); say({ t: 'done' }); process.exit();
}
function gapTo(s, p) { return chest(p).distanceTo(s.p); }
