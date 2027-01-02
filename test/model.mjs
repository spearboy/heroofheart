// 스킨 메시 영웅: 뼈 연결, 가중치, 관절을 굽혔을 때 찢어짐, 1인칭과 거리별 표시, 예전 모델로 되돌리기
import { G, THREE } from './env.mjs';
const CI = +(process.argv[2] || 0); // node test/model.mjs 2 → 제피라
G.pause(true); G.setChar(CI); G.start();
const S = G.S, ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; }, R = () => G.me, run = (n) => { for (let i = 0; i < n; i++) G.frame(1 / 60); };
const mesh = {}; R().root.traverse((o) => o.isSkinnedMesh && (mesh[o.name.slice(2)] = o));
ok('묶음: ' + Object.keys(mesh).join(' '), ['arms', 'legs', 'body', 'hood', 'head', 'far', 'headfar'].every((n) => mesh[n]));
const tri = Object.fromEntries(Object.entries(mesh).map(([n, o]) => [n, o.geometry.index.count / 3])); console.log(JSON.stringify(tri));
ok('가까이 9만, 멀리 2만 5천 삼각형 이하', Object.entries(tri).reduce((a, [n, t]) => a + (/far/.test(n) ? 0 : t), 0) < 90000 && tri.far + tri.headfar < 25000);
for (const [n, o] of Object.entries(mesh)) { const w = o.geometry.attributes.skinWeight; let bad = 0; for (let i = 0; i < w.count; i++) if (Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) > 0.02) bad++; if (bad) ok(`${n} 가중치 합 ${bad}`, false); }
for (const n of ['shL', 'elL', 'wrL', 'hipL', 'knL', 'anL', 'toL', 'head']) if (!R().J[n]) ok('관절 ' + n, false);
// 변이 원래 길이의 몇 배로 늘어나는지: 달리기, 전투, 스윙 자세를 지나며 잰다
const v = new THREE.Vector3(), stretch = (o, cap) => { const g = o.geometry, ix = g.index, p = g.attributes.position, P = []; o.skeleton.update(); for (let i = 0; i < p.count; i++) P.push(o.getVertexPosition(i, new THREE.Vector3())); const a = new THREE.Vector3(), b = new THREE.Vector3(); let n = 0, m = 0, far = 0; for (let i = 0; i < ix.count; i += 3) for (let k = 0; k < 3; k++) { const s = ix.getX(i + k), t = ix.getX(i + (k + 1) % 3), d0 = a.fromBufferAttribute(p, s).distanceTo(b.fromBufferAttribute(p, t)), d = P[s].distanceTo(P[t]); m++; if (d > d0 * 2.2 + 0.012) n++; far = Math.max(far, d); } return [n / m, far]; };
R().root.updateMatrixWorld(true);
const check = (name) => { R().root.updateMatrixWorld(true); for (const n of ['arms', 'legs', 'body', 'hood']) { const [r, far] = stretch(mesh[n]); ok(`${name} ${n}: 심하게 늘어난 변 ${(r * 100).toFixed(2)}%, 가장 긴 변 ${far.toFixed(2)}m`, r < 0.02 && far < 0.35); } };
run(30); check('서 있기'); S.v.set(0, 0, 11); S.yaw = 0; for (let i = 0; i < 50; i++) { S.v.set(0, 0, 11); G.frame(1 / 60); } check('달리기');
S.v.set(0, 0, 0); S.fight = true; S.swing = false; G.mods.combat.attack(); run(9); check('공격'); S.fight = false; S.swing = true; run(40);
S.p.set(22, 60, -22); S.prev.copy(S.p); S.v.set(0, 0, 18); S.ground = false; run(4); G.grab(0); run(40); check('스윙');
const seen = () => Object.keys(mesh).filter((n) => mesh[n].visible && mesh[n].material.colorWrite).sort().join(' '), view = (name, want) => ok(`${name}: ${seen()}`, seen() === want);
S.mode = 'play'; S.p.set(22, 1, -22); S.prev.copy(S.p); S.v.set(0, 0, 0); G.setView(true); run(5); view('1인칭 이동', 'arms body legs');
S.fight = true; S.swing = false; run(5); G.mods.combat.attack(); run(6); view('1인칭 공격', 'arms body legs'); S.atk = null; S.gasp = 1; run(3); view('1인칭 쓰러짐은 팔만', 'arms'); S.gasp = 0;
G.setView(false); run(5); view('3인칭', Object.keys(mesh).filter((n) => !/far/.test(n) && (n !== 'hair' || mesh.hair.visible)).sort().join(' '));
// 표정: 상태에 맞는 표정이 실제 얼굴 모양에 닿는가
const face = (name, set, key, min) => { S.hp = S.hpMax; S.fight = false; G.red = 0; set(); for (let i = 0; i < 40; i++) { set(); G.frame(1 / 60); } const m = mesh.head, v = m.morphTargetInfluences[m.morphTargetDictionary[key]]; ok(`표정 ${name}: ${key} ${v.toFixed(2)}`, min < 0 ? v < -min : v > min); };
face('평소', () => (S.rope.on = S.rope2.on = false), 'frown', -0.25); face('전투', () => (S.fight = true), 'frown', 0.8); face('맞음', () => (S.flin = 0.3), 'grit', 0.8); S.flin = 0; face('크게 다침', () => (S.hp = S.hpMax * 0.2), 'grit', 0.8); S.hp = S.hpMax; S.fight = false;
// 얼굴: 눈을 깜빡이고, 시선 값을 따라 눈이 돌고, 말하는 글대로 입이 열렸다 닫힌다(입이 드러난 영웅만. 쉼표, 받침 ㅁ, 문장 끝에서 다문다)
{ const m = mesh.head, K = m.morphTargetDictionary, v = (k) => m.morphTargetInfluences[K[k]] ?? 0; let lo = 9, hi = 0; for (let i = 0; i < 900; i++) { G.frame(1 / 60); lo = Math.min(lo, v('blinkL')); hi = Math.max(hi, v('blinkL')); } ok(`눈 깜빡임: 눈꺼풀 ${lo.toFixed(2)}~${hi.toFixed(2)}`, lo < 0.3 && hi > 0.9);
  R().look = [0.3, -0.1]; run(20); ok(`시선: 좌우 ${v('lookX').toFixed(2)} 위아래 ${v('lookY').toFixed(2)}`, v('lookX') > 0.5 && v('lookY') < -0.1); R().look = null;
  // 장면이 시키는 표정(R.feel): 모양키에 닿고, 눈꺼풀도 따라 내려오거나 치켜뜨이고, 비우면 풀린다(이야기 장면의 감정 연기가 이 값을 쓴다)
  { const lid = () => { run(30); let lo = 9; for (let i = 0; i < 40; i++) { G.frame(1 / 60); lo = Math.min(lo, v('blinkL')); } return lo; }, l0 = lid(); R().feel = { frown: 0.8, lid: 0.45 }; const l1 = lid(), f1 = v('frown'); R().feel = { lid: -0.45 }; const l2 = lid(); R().feel = null; run(60);
    ok(`장면 표정: 찡그림 ${f1.toFixed(2)}, 눈꺼풀 평소 ${l0.toFixed(2)} 내리면 ${l1.toFixed(2)} 치켜뜨면 ${l2.toFixed(2)}, 비우면 찡그림 ${v('frown').toFixed(2)}`, f1 > 0.7 && l1 > l0 + 0.25 && l2 < 0.03 && v('frown') < 0.05); }
  { R().feel = { sad: 0.5 }; run(200); let far = 0; for (let i = 0; i < 1500; i++) { G.frame(1 / 60); far = Math.max(far, Math.abs(v('lookX'))); } R().feel = null; ok(`표정이 실린 동안에는 곁눈질하지 않는다: 눈길 좌우 최대 ${far.toFixed(2)}`, far < 0.15); }
  if (K.wide !== undefined) { R().say = ['아 이 우, 엄마.', 4]; let o = 0, w = 0, r = 0, dips = 0, up = false; for (let i = 0; i < 240; i++) { G.frame(1 / 60); const a = v('open'); o = Math.max(o, a); w = Math.max(w, v('wide')); r = Math.max(r, v('round')); if (a > 0.2) up = true; else if (a < 0.04 && up) { dips++; up = false; } } ok(`말하기: 벌림 ${o.toFixed(2)} 옆으로 ${w.toFixed(2)} 오므림 ${r.toFixed(2)} 다문 횟수 ${dips} 끝 ${v('open').toFixed(2)}`, o > 0.3 && w > 0.5 && r > 0.4 && dips >= 3 && v('open') < 0.02); } }
// 카르돈의 얼굴가리개: 투구 속 얼굴 대신 가리개의 빛이 표정을 말한다. 화에는 좁아지고 밝아지며 호박빛, 슬픔에는 어두워지며 푸른빛, 표정을 비우면 원래 모습, 쓰러지면 꺼진다(models.js 의 visorOf)
if (CI === 1) { const U = mesh.hood.userData.mat.userData.visor, get = (f, n = 90) => { R().feel = f; run(n); return [U.A.y - U.A.x, U.B.z, U.B.w, U.C.z / U.C.x]; }, z = get(null), a = get({ frown: 0.8, squint: 0.35, grit: 0.25 }), s = get({ sad: 0.7, up: 0.1, lid: 0.12, look: -0.12 }), b = get(null);
  S.down = 3; R().feel = { frown: 0.8 }; run(40); const d = U.B.z; S.down = 0; R().feel = null; run(90);
  const r = (v) => v.map((x) => x.toFixed(2)).join(' '); ok(`가리개의 표정 [열린 높이, 밝기, 물든 정도, 파랑÷빨강]: 평소 ${r(z)} / 화 ${r(a)} / 슬픔 ${r(s)} / 비운 뒤 ${r(b)} / 쓰러져 화난 얼굴의 밝기 ${d.toFixed(2)}`,
    Math.abs(z[0] - 2.8) < 0.02 && Math.abs(z[1] - 1) < 0.02 && z[2] < 0.02 && a[0] < 2.1 && a[1] > 1.25 && a[3] < 0.6 && s[1] < 0.8 && s[3] > 1.8 && Math.abs(b[0] - 2.8) < 0.05 && Math.abs(b[1] - 1) < 0.05 && b[2] < 0.03 && d < 0.3 && mesh.hood.material !== mesh.body.material); }
const t0 = performance.now(); for (let i = 0; i < 2000; i++) R().drive(R(), 1 / 60); console.log('보조 뼈 계산', ((performance.now() - t0) / 2000).toFixed(3), 'ms');
if (G.conf) { G.mods.stats && 0; } G.classic?.(true); G.setChar(CI); let old = 0; R().root.traverse((o) => o.isSkinnedMesh && old++); ok('비교용 예전 모델로 되돌리기', old === 0); run(5); G.classic?.(false); G.setChar(CI);
process.exit(process.exitCode || 0);
