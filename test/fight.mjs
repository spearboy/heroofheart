// 인자: tp(3인칭 자세) fp(1인칭 자세) hit(타격, 줄 발사와 회수). 없으면 모두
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
if (part !== 'hit') ok('자세 값과 관절 범위', !bad.size, [...bad].slice(0, 8).join(', ')); if (on('fp')) ok('1인칭 손이 화면 안', !Object.keys(fpBad).length, Object.keys(fpBad).join(' '));
if (on('hit')) {
// 실제 타격
G.setChar(1); G.start(); G.setView(false); home(true); const f = M.foes.spawnFoe(2, 11.5, -38.4, 0), h0 = f.hp; M.combat.attack(); for (let i = 0; i < 40; i++) step('타격'); ok('평타가 적 체력을 깎음', f.hp < h0, `${h0} → ${f.hp.toFixed(0)}`);
const h1 = f.hp; f.p.set(11.5, .12, -37.6); S.sk.fill(0); S.atk = null; M.combat.useSkill(1); for (let i = 0; i < 40; i++) step('스킬'); ok('스킬이 적 체력을 깎음', f.hp < h1, `${h1.toFixed(0)} → ${f.hp.toFixed(0)}`);
S.hp = 1; S.iv = 0; S.down = S.gasp = 0; M.combat.hurt(50, f.p); ok('체력 0에서 쓰러짐', S.down > 0);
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
if (IMG && shots.length) { const n = Math.max(...shots.filter(Boolean).map(r => r.length)); for (const [k, rs] of [['tp', shots.slice(0, 5)], ['fp', shots.slice(5)]]) { if (!rs.length) continue; const sh = createCanvas(n * 190, 1250), g = sh.getContext('2d'); rs.forEach((r, y) => r.forEach((q, x) => g.drawImage(q, x * 190, y * 250))); save(sh, `${out}/fight_${k}.png`); } }
process.exit();
