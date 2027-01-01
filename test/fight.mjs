// 인자: tp(3인칭 자세) fp(1인칭 자세) hit(타격, 줄 발사와 회수) foe(적의 종류와 규칙). 없으면 모두
// 전투 자세 점검: 비정상 값, 관절 범위, 타격 판정, 1인칭 손이 화면 안에 있는지. IMG=1 이면 그림도 저장
import { G, THREE, render, save, createCanvas } from './env.mjs';
const S = G.S, M = G.mods, V = new THREE.Vector3(), IMG = process.env.IMG, out = 'test/out/' + (process.env.OUT || '');
const ok = (n, c, d = '') => { console.log(c ? '통과' : '실패', n, d); if (!c) process.exitCode = 1; };
const bad = new Set, shots = []; let fpBad = {};
const vis = X => { G.me.J['wr' + X].localToWorld(V.set(0, -.05, 0)); G.camera.updateMatrixWorld(); V.project(G.camera); return V.z < 1 && Math.abs(V.x) < 1 && Math.abs(V.y) < 1; };
const step = tag => { G.frame(1 / 60); const R = G.me; for (const n in R.J) { const r = R.J[n].rotation; if (![r.x, r.y, r.z, R.root.position.y, R.root.quaternion.w].every(Number.isFinite)) bad.add(tag + ' 숫자 ' + n); if (/^kn/.test(n) && (r.x < 0 || r.x > 2.6)) bad.add(tag + ' 무릎'); if (/^el/.test(n) && (r.x > .001 || r.x < -2.95)) bad.add(tag + ' 팔꿈치'); } };
const snap = (row, d = 3.4) => { if (!IMG) return; const R = G.me, W = 190, H = 250; let cam = G.camera, c; if (G.cam.fp) { cam = cam.clone(); cam.aspect = W * 1.4 / H; cam.updateProjectionMatrix(); } else { cam = new THREE.PerspectiveCamera(36, W / H, .05, 50); const a = S.yaw + .75; cam.position.set(S.p.x + Math.sin(a) * d, S.p.y + .5, S.p.z + Math.cos(a) * d); cam.lookAt(S.p.x, S.p.y - .1, S.p.z); } (shots[row] ??= []).push(render([R.root, R.scarf, ...R.ropeV.flatMap(q => q.all).filter(o => o.visible)], cam, W, H)); };
const home = fight => { M.foes.clearFoes(); Object.assign(S, { atk: null, cast: null, down: 0, sink: 0, gasp: 0, roll: 0, flin: 0, tug: 0, hookT: 0, hp: S.hpMax, swing: false, fight, comboT: 0, dodgeCd: 0, mode: 'play', iv: 0 }); S.hook.on = false; S.sk.fill(0); S.p.set(11.5, 1, -40); S.prev.copy(S.p); S.v.set(0, 0, 0); S.wish.set(0, 0, 0); S.ground = true; G.cam.yaw = S.yaw = 0; G.cam.pitch = .1; };
G.pause(true);
const part = process.argv[2] || 'all', on = x => part === 'all' || part === x;
for (const fp of [false, true].filter(f => on(f ? 'fp' : 'tp'))) for (let c = 0; c < 5; c++) {
  G.setChar(c); G.start(); G.setView(fp); home(true); for (let i = 0; i < 40; i++) step('대기'); const row = c + (fp ? 5 : 0); snap(row);
  for (let n = 0; n < M.combat.COMBO[c].length; n++) { S.atk = null; S.combo2 = n; S.comboT = 1; M.combat.attack(); const mv = S.atk.mv; let seen = false; while (S.atk) { step(mv); if (fp && S.atk && S.atk.t / S.atk.dur > .4 && S.atk.t / S.atk.dur < .7 && (vis('R') || vis('L'))) seen = true; if (S.atk && !S.atk.sn && S.atk.t / S.atk.dur > .5) { S.atk.sn = 1; snap(row); } } if (fp && !seen) fpBad[c + mv] = 1; }
  for (let i = 0; i < 4; i++) { home(true); M.combat.useSkill(i); let sn = false, seen = false; while (S.cast) { step('스킬' + i); if (!S.cast) break; const u = S.cast.t / S.cast.dur; if (u > .5 && u < .7 && (vis('R') || vis('L'))) seen = true; if (!sn && u > .56) { sn = true; snap(row); } } if (fp && !seen) fpBad[c + '스킬' + i] = 1; }
  home(true); S.wish.set(0, 0, 1); M.combat.dodge(); for (let i = 0; i < 26; i++) { step('회피'); if (i === 9) snap(row); }
  home(true); const f = M.foes.spawnFoe(0, 11.5, -33, 0); f.st = 'guard'; for (let i = 0; i < 2; i++) step(''); M.combat.throwHook(); for (let i = 0; i < 30; i++) { step('잡기'); if (i === 7) snap(row); } M.foes.clearFoes();
  home(true); S.flin = .32; for (let i = 0; i < 20; i++) { step('피격'); if (i === 7) snap(row); }
  home(false); S.hp = S.hpMax * .12; for (let i = 0; i < 40; i++) step('빈사'); snap(row);
  home(false); S.gasp = 3.6; for (let i = 0; i < 230; i++) { step('헐떡임'); if (fp && i === 60 && !vis('R')) fpBad[c + '헐떡임'] = 1; if (i === 60 || i === 145) snap(row); }
  home(false); S.sink = .9; for (let i = 0; i < 20; i++) { S.p.set(11.5, 6, -40); S.ground = false; step('익수'); } snap(row);
  home(false); S.down = 3.2; for (let i = 0; i < 100; i++) { step('쓰러짐'); if (i === 85) snap(row); }
}
if (!['hit', 'foe'].includes(part)) ok('자세 값과 관절 범위', !bad.size, [...bad].slice(0, 8).join(', ')); if (on('fp')) ok('1인칭 손이 화면 안', !Object.keys(fpBad).length, Object.keys(fpBad).join(' '));
if (on('hit')) {
// 실제 타격
G.setChar(1); G.start(); G.setView(false); home(true); const f = M.foes.spawnFoe(2, 11.5, -38.4, 0), h0 = f.hp; M.combat.attack(); for (let i = 0; i < 40; i++) step('타격'); ok('평타가 적 체력을 깎음', f.hp < h0, `${h0} → ${f.hp.toFixed(0)}`);
const h1 = f.hp; f.p.set(11.5, .12, -37.6); S.sk.fill(0); S.atk = null; M.combat.useSkill(1); for (let i = 0; i < 40; i++) step('스킬'); ok('스킬이 적 체력을 깎음', f.hp < h1, `${h1.toFixed(0)} → ${f.hp.toFixed(0)}`);
S.hp = 1; S.iv = 0; S.down = S.gasp = 0; M.combat.hurt(50, f.p); ok('체력 0에서 쓰러짐', S.down > 0);
{ // 타격의 무게: 잽, 강타, 마무리 순으로 오래 멈칫하고 크게 흔들리고 멀리 민다. 마지막 적을 마무리로 쓰러뜨리면 잠깐 느려졌다가 제 빠르기로 돌아온다
  const F = M.foes, IG = globalThis.__fx.G, r = [];
  for (const n of [0, 2, 3]) { home(true); const q = F.spawnFoe(2, 11.5, -38.2, 0, 9); q.hp = q.max = 1e5; Object.assign(q, { st: 'stun', t: 1, stun: 9, cool: 99 }); q.v.set(0, 0, 0); S.combo2 = n; S.comboT = 1; IG.shake = 0; M.combat.attack(); let stop = 0, sh = 0, kb = 0; for (let i = 0; i < 300 && S.atk; i++) { step('무게'); stop = Math.max(stop, IG.stop || 0); sh = Math.max(sh, IG.shake); kb = Math.max(kb, q.v.length()); } r.push([stop, sh, kb]); }
  ok('타격의 무게가 잽, 강타, 마무리 순으로 커진다', [0, 1, 2].every((k) => r[0][k] > 0 && r[0][k] < r[1][k] && r[1][k] < r[2][k]), r.map((x) => x.map((v) => v.toFixed(2)).join('/')).join(' < '));
  home(true); const q = F.spawnFoe(0, 11.5, -38.4, 0, 1); q.hp = 1; q.cool = 99; S.combo2 = 3; S.comboT = 1; M.combat.attack(); let slow = 0, cine = false, i = 0; for (; i < 300 && (S.atk || IG.fin > 0); i++) { step('마지막 일격'); slow = Math.max(slow, IG.fin || 0); cine ||= !!IG.cine; }
  ok('마지막 적을 마무리로 쓰러뜨리면 잠깐 느려지고 카메라가 다가섰다가 돌아온다', slow > 0.2 && cine && !IG.cine && !(IG.fin > 0) && i < 120, `느린 화면 ${slow.toFixed(2)}초, ${i}프레임 만에 끝`);
  home(true); const a = F.spawnFoe(0, 11.5, -38.4, 0, 1), b = F.spawnFoe(0, 14, -34, 0, 1); a.hp = 1; a.cool = b.cool = 99; S.combo2 = 3; S.comboT = 1; IG.fin = 0; M.combat.attack(); for (let k = 0; k < 60; k++) step('남은 적'); ok('적이 남아 있으면 느려지지 않는다', !(IG.fin > 0) && a.hp <= 0 && b.hp > 0); F.clearFoes();
}
// 손상 셰이더 치환이 모두 실제로 들어갔는지
{ let m; G.me.root.traverse(o => { if (o.isMesh && o.material.onBeforeCompile && o.material.customProgramCacheKey() === 'dmg') m = o.material; }); const s = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; m.onBeforeCompile(s); ok('손상 셰이더 치환', /vDmg = position/.test(s.vertexShader) && /dmgH\(vec3/.test(s.fragmentShader) && /dmgA = smooth/.test(s.fragmentShader) && /dmgC \* dmgK/.test(s.fragmentShader)); }
// 줄 발사와 회수: 끝이 손에서 나가 닿고, 놓으면 끊김 없이 손까지 돌아온다
const seq = [];
for (let c = 0; c < 5; c++) { G.setChar(c); G.start(); G.setView(false); home(false); S.swing = true; const R = G.me; S.p.set(22, 40, -22); S.prev.copy(S.p); S.ground = false; S.v.set(0, 0, 14); const r = S.rope, out1 = [], back = [];
  Object.assign(r, { on: true, t: 0, L: 30, min: 5, hand: 'R', btn: 0 }); r.a.set(28, 62, 2); r.phys.copy(r.a);
  const pic = () => { if (!IMG) return; const cam = new THREE.PerspectiveCamera(50, 1, .05, 90); cam.position.set(S.p.x - 24, S.p.y + 9, S.p.z + 12); cam.lookAt(S.p.x + 2, S.p.y + 9, S.p.z + 10); (seq[c] ??= []).push(render([R.root, ...R.ropeV.flatMap(q => q.all).filter(o => o.visible)], cam, 260, 260)); };
  for (let i = 0; i < 24; i++) { S.p.set(22, 40, -22); S.v.set(0, 0, 14); step('발사'); out1.push(R.ropeV[0].reach); if (i === 3 || i === 7 || i === 23) pic(); }
  r.on = false; let k = 0; do { S.p.set(22, 40, -22); S.v.set(0, 0, 14); step('회수'); if (R.reel[0]) back.push(R.ropeV[3].reach); if ([3, 9, 15].includes(k)) pic(); } while (++k < 60 && R.reel.some(Boolean));
  const L = out1.at(-1), jump = Math.max(...back.slice(1).map((x, i) => back[i] - x)); ok(G.CHARS[c].name + ' 줄 발사와 회수', out1[0] < L * .5 && back[0] > L * .7 && back.at(-1) < L * .08 && back.every((x, i) => !i || x <= back[i - 1] + .6) && k > 12 && k < 32 && !R.ropeV[3].tip.visible && !bad.size, `길이 ${L.toFixed(0)}m, ${(k / 60).toFixed(2)}초, 한 프레임 최대 ${jump.toFixed(1)}m`); }
if (IMG) { const sh = createCanvas(6 * 260, 5 * 260), g = sh.getContext('2d'); seq.forEach((r, y) => r.forEach((q, x) => g.drawImage(q, x * 260, y * 260))); save(sh, out + '/ropes.png'); }
}
if (on('foe')) {
// 적의 종류마다 다른 규칙. dt 1/60, 영웅은 (22, -300) 에서 +z 를 본다
const F = M.foes, { FOE, MOVE } = F.kinds, E = M.events, dt = 1 / 60, go = (s, f) => { for (let i = 0; i < s * 60; i++) { f?.(i); G.frame(dt); } };
const set = (lv = 1) => { F.clearFoes(); E.resetEvents(true); home(true); S.p.set(22, 0.98, -300); S.prev.copy(S.p); E.conf.crime = false; M.stats.me().lv = lv; M.stats.derive(true); };
const put = (k, x, z, lv = 5, ev = 7) => { const f = F.spawnFoe(k, 22 + x, -300 + z, ev, lv); f.yaw = Math.PI; f.cool = 99; return f; }, jab = (f, from) => { const h = f.hp; F.strike(from, new THREE.Vector3(0, 0, Math.sign(f.p.z - from.z)), 3, 2, 5, { kb: 0, stun: 0.3, jab: 1 }); return h - f.hp; };
G.setChar(0); G.start(); G.setView(false); set();
let f = put(3, 0, 2); go(0.1); const at = (z) => new THREE.Vector3(f.p.x, 0.98, f.p.z + z); f.yaw = Math.PI;
ok('방패병: 앞에서 친 평타는 막고 뒤에서는 맞는다', jab(f, at(-1.5)) === 0 && jab(f, at(1.5)) > 3); f.st = 'chase'; f.yaw = Math.PI; { const h = f.hp; F.strike(at(-1.5), new THREE.Vector3(0, 0, 1), 3, 2, 5, { kb: 5, stun: 0.5 }); ok('방패병: 스킬은 앞에서도 통하고 방패가 무너진다', f.hp < h && f.st === 'stun' && f.stun >= 1); }
set(); f = put(3, 0, 5); go(0.1); M.combat.throwHook(); go(0.6); const tied = !!S.hold; go(0.1); ok('방패병: 사슬에 묶이면 방패를 잃는다', tied && f.bare); M.combat.clearFight(); S.hold && M.combat.loose(S);
set(); { const a = put(0, 0, 3), b = put(1, 1.5, 4), h = put(2, -2, 3); go(0.1); const T0 = a.T[0]; a.hp = a.max * 0.2; go(0.1); const T1 = a.T[0]; F.harm(h, 5, 0, 0, 0, 0, 0.3, 1); F.harm(b, 1e5, 1, 3, 0, 1, 0.3); go(2 / 60); ok('상태 반응: 다친 적은 몸을 굽히고, 버티는 파괴자는 맞으면 움찔하고, 동료가 쓰러지면 돌아본다', T1 > T0 + 0.1 && h.st !== 'stun' && h.jolt > 0 && a.wince > 0 && h.wince > 0 && !(b.wince > 0), `허리 ${T0.toFixed(2)} → ${T1.toFixed(2)}`); }
set(); f = put(0, 0, 1.6); go(0.1); let n = 0; for (; n < 9 && f.st !== 'block'; n++) { f.st = 'chase'; f.yaw = Math.PI; f.tough = 9; jab(f, at(-1.4)); f.hp = f.max; } const blocked = jab(f, at(-1.4)) === 0; f.yaw = Math.PI; go(0.3); jab(f, at(-1.4)); go(0.6); ok(`같은 평타만 ${n}번 이어 맞으면 막고 되받아친다`, n >= 3 && n <= 5 && blocked && (f.mv === F.kinds.COUNTER || S.hp < S.hpMax));
set(); f = put(6, 0, 24); f.cool = 0; f.wake = true; let t0 = -1, t1 = -1, hurt = -1; for (let i = 0; i < 900 && hurt < 0; i++) { S.iv = 0; G.frame(dt); if (t0 < 0 && f.st === 'aim') t0 = i; if (t0 >= 0 && t1 < 0 && f.n > 0) t1 = i; if (S.hp < S.hpMax) hurt = i; } ok(`저격수: 조준선 ${((t1 - t0) / 60).toFixed(2)}초 뒤에만 쏜다`, t0 >= 0 && t1 - t0 >= 60 && hurt >= t1);
set(); F.kinds.lob(new THREE.Vector3(22, 1.5, -290), new THREE.Vector3(22, 0, -300), 1, 2.4, 4); go(0.9); const dry = S.hp === S.hpMax; go(1.2); const burnt = S.hpMax - S.hp; go(F.kinds.BURN - 1.05); const h2 = S.hp; go(1.5, () => (S.calm = 9)); ok(`화염병: 떨어지기 전에는 안전하고 불은 ${F.kinds.BURN}초 뒤 꺼진다`, dry && burnt >= 8 && burnt <= 16 && S.hp >= h2 && !F.kinds.fires.length);
set(25); for (let i = 0; i < 9; i++) { f = put(i % 3 ? 0 : 4, Math.sin(i) * 4, Math.cos(i) * 4, 7); f.cool = 0; f.wake = true; } let most = 0, sum = 0; go(8, () => { S.hp = S.hpMax; const k = F.foes.filter((q) => F.alive(q) && (q.st === 'swing' || q.pick >= 0) && q.mv !== F.kinds.COUNTER).length; most = Math.max(most, k); sum += k; }); ok(`순번: 아홉이 둘러싸도 한꺼번에 덤비는 적은 많아야 ${most}`, most >= 2 && most <= 3 && sum > 60);
const crowd = (p) => { set(10); for (let i = 1; i < p; i++) G.netTest.gotState(i, { ...G.netTest.pack(), id: i, c: 0, lv: 10 }); const e = E.begin('terror', S.p.clone().setX(26), 2), L = F.foes.filter((q) => q.ev === e.id && F.alive(q)), r = [L.length, L.filter((q) => q.r.type === 0).map((q) => q.max)[0] || F.spawnFoe(0, 22, -290, e.id, L[0].lv).max, e.wv]; for (const i of [...G.net.players.keys()]) G.netTest.drop(i, true); return r; };
const one = crowd(1), four = crowd(4); ok(`사람 수: 혼자 ${one[0]}명 체력 ${one[1]}, 넷 ${four[0]}명 체력 ${four[1]}`, four[0] >= one[0] * 1.8 && four[1] > one[1] * 2 && four[2] >= one[2]);
set(25); f = put(7, 0, 9); const mate = put(0, 2, 8); f.rallyT = 0; f.cool = 0; f.wake = true; go(4, () => (S.hp = S.hpMax)); const up = mate.buf > 0; F.harm(f, 1e5, 0, 0, 0, 0, 0); ok('행동대장이 독려하면 부하가 세지고, 쓰러지면 풀리며 흔들린다', up && !(mate.buf > 0) && mate.st === 'stun');
set(25); f = put(7, 0, 1.6); go(0.1); f.yaw = 0; F.strike(at(-1.4), new THREE.Vector3(0, 0, 1), 3, 2, 5, { kb: 5, up: 4, down: 1, stun: 0.35, jab: 1 }); const firm = f.st !== 'doll' && f.st !== 'stun'; Object.assign(f, { st: 'swing', mv: F.kinds.RALLY, t: 0.2 }); F.strike(at(-1.4), new THREE.Vector3(0, 0, 1), 3, 7, 5, { stun: 0.1 }); ok('행동대장은 평타 막타에 넘어지지 않고, 독려는 약한 스킬로도 끊긴다', firm && f.st === 'stun');
{ // 방장이 보낸 세계를 참가자처럼 받아 같은 상태가 되는지
  set(25); f = put(3, 0, 6); put(7, 3, 9); go(0.1); Object.assign(f, { st: 'swing', mv: 7, t: 0, bare: true, rage: true, buf: 5, len: 9, h: S }); const net = G.net; net.host = true; const w = JSON.parse(JSON.stringify(net.world())); net.host = false; F.clearFoes(); net.up = { open: true, send() {} }; net.fromHost(w); G.frame(dt); const row = w.f.find((a) => a[0] === f.fi);
  ok('참가자 화면에도 공격, 잃은 방패, 독려, 격분이 그대로 전해진다', row.length === 12 && f.st === 'swing' && f.mv === 7 && f.bare && f.rage && f.buf && f.len === 9 && F.foes.filter((q) => q.st !== 'off').length === 2);
  net.fromHost({ t: 'mo', a: [22, 2, -290], b: [22, 0, -296], T: 1, d: 4 }); net.fromHost({ t: 'mo', a: [22, 2, -290], b: 'x', T: 1, d: 4 }); net.fromHost({ t: 'mo', a: [22, 2, -290], b: [1, 0, 1], T: 1e9, d: 4 }); const fires = F.kinds.fires.length; S.hp = S.hpMax; S.iv = 0; net.fromHost({ t: 'hurt', d: 5, p: [40, 0, -300], k: 1, r: 2 }); ok('참가자: 화염병은 올바른 것만 받고, 이미 벗어난 공격은 맞지 않는다', fires === 1 && S.hp === S.hpMax); 
  let died = ''; try { for (const st of [0, 1, 2, 3, 4, 5, 7, 8]) for (let mv = 0; mv < 32; mv++) { net.fromHost({ ...w, f: [[f.fi, st | (mv << 4) | (6 << 12), 50, 90, 22, 0, -294, 1, 0, 0, 7, 5]] }); for (let i = 0; i < 3; i++) G.frame(dt); } } catch (e) { died = e.stack.split('\n').slice(0, 2).join(' '); } ok('참가자: 어떤 상태와 공격 번호가 와도 화면이 멈추지 않는다', !died, died); net.up = null; F.kinds.fires.length = 0; }
ok('종류마다 체력, 공격, 보상이 있다', FOE.length === 8 && FOE.every((k, i) => k.hp > 0 && k.xp > 0 && k.mv.every((m) => MOVE[m]) && F.foes.some((q) => q.r.type === i) && M.craft.forFoe(i).length)); F.clearFoes();
}
if (IMG && shots.length) { const n = Math.max(...shots.filter(Boolean).map(r => r.length)); for (const [k, rs] of [['tp', shots.slice(0, 5)], ['fp', shots.slice(5)]]) { if (!rs.length) continue; const sh = createCanvas(n * 190, 1250), g = sh.getContext('2d'); rs.forEach((r, y) => r.forEach((q, x) => g.drawImage(q, x * 190, y * 250))); save(sh, `${out}/fight_${k}.png`); } }
process.exit();
