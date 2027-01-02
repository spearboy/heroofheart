// 상태에 따른 몸짓과 발 붙임: 회피와 던진 뒤의 발, 싸울 자세의 뒷발, 지침, 눈, 높은 곳, 1인칭 손, 상대 화면
import { G, H, key, THREE } from './env.mjs';
const S = G.S, F = 1 / 60, P = G.mods.cityMod.PITCH, { foes: FO, time: TM } = G.mods, _v = new THREE.Vector3();
localStorage.heartTale2 = 'open hero0 hero1 hero2 hero3 hero4';
G.pause(true);
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
for (const q of G.cars) { q.off = true; q.nap = 1e9; q.b.setEnabled(false); }
for (const q of G.crowd) if (Math.hypot(q.p.x - P / 2, q.p.z + P * 2) < 40) q.p.x += 80;
const off = () => { for (const k of ['KeyW', 'KeyA', 'KeyD', 'KeyS', 'Space', 'ShiftLeft', 'KeyQ']) key(k, false); };
const tap = (k) => { key(k); key(k, false); }, click = (b) => H['el:mousedown'].forEach((f) => f({ button: b })), up = (b) => H.mouseup.forEach((f) => f({ button: b }));
const mode = (m) => { while ((S.swing ? 0 : S.fight ? 1 : 2) !== m) tap('KeyT'); };
const put = () => { S.p.set(P / 2, 0.98, -P * 2); S.prev.copy(S.p); S.v.set(0, 0, 0); S.yaw = S.face = G.cam.yaw = 0; S.ground = true; S.air = 0; S.land = 0; S.trick = null; };
const hero = (c) => { G.setChar(c); G.start(); off(); G.setSwing(true); put(); run(30); return G.CHARS[c].name; };
// 진짜 모델의 발: 발 뼈에 묶인 꼭짓점을 직접 움직여 발마다 가장 낮은 점을 땅에서 잰다(cm)
let footV = null, footR = null;
const soles = () => {
  const R = G.me, out = [1e9, 1e9];
  if (footR !== R) {
    footR = R; footV = [];
    R.root.traverse((m) => { if (!m.isSkinnedMesh || !m.visible) return; const si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, nm = m.skeleton.bones.map((b) => b.name);
      for (let i = 0; i < si.count; i++) { let b = 0, w = -1; for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > w) { w = sw.getComponent(i, k); b = si.getComponent(i, k); } if (/^(an|to)[LR]$/.test(nm[b])) footV.push([m, i, nm[b].endsWith('R') ? 1 : 0]); } });
  }
  R.root.updateMatrixWorld(true);
  for (const [m, i, X] of footV) { m.getVertexPosition(i, _v).applyMatrix4(m.matrixWorld); if (_v.y < out[X]) out[X] = _v.y; }
  return out.map((y) => (y - (S.p.y - 0.98)) * 100);
};
function run(n, each) { for (let i = 0; i < n; i++) { G.frame(F); each?.(i); } }
const cm = (x) => x.toFixed(1) + 'cm';

// 1. 회피: 골반을 다리가 받아 줄 만큼만 낮추므로 발이 땅에 묻히지 않는다
for (const c of [1, 2]) {
  const nm = hero(c); mode(1); run(20);
  let lo = 1e9; tap('KeyQ'); run(80, () => { if (S.ground) lo = Math.min(lo, ...soles()); });
  ok(`${nm} 서서 회피: 가장 깊이 묻힌 발바닥 ${cm(lo)}`, footV.length > 50 && lo > -2);
  put(); run(20); key('KeyW'); run(30); lo = 1e9; tap('KeyQ'); run(80, () => { if (S.ground) lo = Math.min(lo, ...soles()); }); off();
  ok(`${nm} 달리다 회피: 가장 깊이 묻힌 발바닥 ${cm(lo)}`, lo > -4.5);
}
// 2. 던진 뒤: 뒤꿈치를 든 뒷발이 떠 있지 않다
for (const c of [0, 1]) {
  const nm = hero(c); mode(1); put(); run(5);
  const f = FO.spawnFoe(0, S.p.x, S.p.z + 6, 0); f.wake = false; f.home.copy(f.p);
  click(2); run(16); const held = !!S.hold; run(40); click(2); up(2); let k = 0; while (S.hold && k++ < 140) run(1);
  let n = 0; run(100, (i) => { if (i >= 10 && S.ground && Math.max(...soles()) > 8) n++; });
  ok(`${nm} 던진 뒤 1.5초: 발이 8cm 넘게 뜬 프레임 ${n}개${held ? '' : ' (잡기가 되지 않아 잴 수 없음)'}`, held && n < 10);
}
// 3. 싸울 자세: 뒤꿈치를 든 뒷발이 제자리에 붙어 있다
for (const c of [0, 3]) {
  const nm = hero(c); mode(1); run(150);
  let hi = 0; run(120, () => (hi = Math.max(hi, ...soles())));
  ok(`${nm} 싸울 자세 4초: 가장 높이 뜬 발 ${cm(hi)}`, hi < 3);
}
// 4. 지침: 오래 달리면 숨이 차고, 멈추면 숨을 고른 뒤 돌아온다. 갑옷이 일하는 카르돈은 거의 지치지 않는다
const headY = () => G.me.J.head.getWorldPosition(_v).y - S.p.y;
const sprint = (s) => { key('KeyW'); for (let i = 0; i < s; i++) { run(60); S.p.set(P / 2, S.p.y, -P * 2); S.prev.copy(S.p); } off(); };
{
  const nm = hero(0), I = G.me.in, h0 = headY(); mode(2); G.setSwing(true);
  sprint(26); const t = I.tire; run(90); const cb = I.cb, h1 = headY(); run(720);
  ok(`${nm} 26초 전력 질주: 숨참 ${t.toFixed(2)}, 멈춘 뒤 숨 고르기 ${cb.toFixed(2)}, 머리가 ${cm((h0 - h1) * 100)} 내려감, 12초 뒤 ${I.cb.toFixed(2)}`, t > 0.8 && cb > 0.5 && h0 - h1 > 0.08 && I.cb < 0.05);
  // 1인칭 손도 같은 상태를 따른다: 숨을 고를 때 오른손이 무릎으로 내려간다
  G.cam.fp = true; put(); run(60); const y0 = G.me.fp.h[0][1].x; I.tire = 1; run(90); const y1 = G.me.fp.h[0][1].x; G.cam.fp = false; I.tire = 0;
  ok(`${nm} 1인칭: 숨을 고를 때 오른손 높이 ${y0.toFixed(2)} → ${y1.toFixed(2)}`, y1 < y0 - 0.04);
  const k = hero(1), J = G.me.in; sprint(26); const tk = J.tire; run(90);
  ok(`${k} 26초 전력 질주: 숨참 ${tk.toFixed(2)}, 숨 고르기 ${J.cb.toFixed(2)}`, tk < 0.5 && J.cb < 0.05);
}
// 5. 눈: 맨몸은 팔짱을 끼고, 갑옷은 추위를 타지 않는다
{
  const snow = () => { TM.T.rain = 0; TM.T.snow = 0.9; }, gap = () => G.me.J.wrL.getWorldPosition(_v).distanceTo(G.me.J.chest.getWorldPosition(new THREE.Vector3()));
  const nm = hero(0); mode(2); const g0 = gap(); run(480, snow); const I = G.me.in, g1 = gap();
  ok(`${nm} 눈 속 8초: 추위 ${I.cold.toFixed(2)}, 팔짱 ${I.hug.toFixed(2)}, 손목과 가슴 사이 ${g0.toFixed(2)} → ${g1.toFixed(2)}m`, I.cold > 0.5 && I.hug > 0.5 && g1 < g0 - 0.15);
  const k = hero(1); mode(2); run(300, snow);
  ok(`${k} 눈 속 5초: 추위 ${G.me.in.cold.toFixed(2)}`, G.me.in.cold < 0.2);
  TM.T.snow = 0;
}
// 6. 높은 곳: 가만히 서면 내려다보는 자세가 나오고, 움직이면 바로 풀린다
{
  const nm = hero(3), b = G.mods.cityMod.boxes.filter((b) => b.y1 > 20 && b.x1 - b.x0 > 8 && b.z1 - b.z0 > 8).sort((a, b) => Math.hypot(a.x0, a.z0) - Math.hypot(b.x0, b.z0))[0];
  const hip = () => G.me.J.pelvis.getWorldPosition(_v).y - S.p.y;
  mode(2); S.p.set((b.x0 + b.x1) / 2, b.y1 + 0.98, (b.z0 + b.z1) / 2); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = true; run(20); const h0 = hip(); run(360, () => (TM.T.rain = TM.T.snow = 0));
  const ov = G.me.in.ov, h1 = hip(), lo = Math.min(...soles()); key('KeyW'); run(30); off();
  ok(`${nm} 옥상에 6초: 내려다보기 ${ov.toFixed(2)}, 골반 ${cm((h0 - h1) * 100)} 낮춤, 발바닥 ${cm(lo)}, 움직인 뒤 ${G.me.in.ov.toFixed(2)}`, ov > 0.8 && h0 - h1 > 0.25 && lo > -2 && G.me.in.ov < 0.1);
}
// 7. 상대 화면: 보내는 값(자리, 속도, 땅)만으로 같은 상태가 쌓인다
{
  const st = G.newState(), R = G.makeRig(0, st);
  st.p.set(P / 2, 0.98, -P * 2); st.ground = true; st.swing = true; R.root.position.copy(st.p);
  st.v.set(0, 0, R.ch.run); for (let i = 0; i < 26 * 60; i++) G.pose(R, F);
  const t = R.in.tire; st.v.set(0, 0, 0); for (let i = 0; i < 90; i++) G.pose(R, F);
  ok(`상대 화면의 애셔: 26초 달린 뒤 숨참 ${t.toFixed(2)}, 멈춘 뒤 숨 고르기 ${R.in.cb.toFixed(2)}`, t > 0.8 && R.in.cb > 0.5);
  const a = []; for (let i = 0; i < 400; i++) { const n = performance.now(); G.pose(R, 0); a.push(performance.now() - n); } a.sort((x, y) => x - y);
  console.log('숨 고르는 자세 계산 중앙값', a[200].toFixed(3), 'ms');
}
process.exit();
