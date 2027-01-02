// 이야기 배우의 몸 검사(acting.js): 몸짓마다 관절이 움직였다가 돌아오는지, 발이 미끄러지지 않는지, 팔이 몸통을 뚫지 않는지, 관절이 한 프레임에 튀지 않는지, 이름으로 부른 배우의 얼굴을 찾는지.
// OUT=N node test/acting.mjs [move|feet|face …]   이름이 없으면 전부. ALL=1 이면 괜찮은 줄도 찍는다
import { G, THREE } from './env.mjs';
import { scenes } from './actscene.mjs';
const T = G.mods.tale, S = scenes(G), V = () => new THREE.Vector3(), only = process.argv.slice(2), want = (k) => !only.length || only.includes(k);
Object.assign(T.SCENE, S);
let bad = 0;
const ok = (c, s) => { if (!c) bad++; if (!c || process.env.ALL) console.log(c ? '통과' : '실패', s); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DT = 1 / 60;
async function run(n, each, lone) { // lone: 도시는 세워 두고 장면만 돌린다(빠르다)
  T.play(n, () => {}); await T.prep(n); await wait(40);
  for (let f = 0; f < 60 * 60 && T.at(); f++) { if (lone && T.peek()?.acts && G.tale) G.tale(G.camera, DT); else G.frame(DT); const r = T.peek(); if (r?.acts && r.i >= 0) each(r, f); }
}
const JT = ['shL', 'shR', 'elL', 'elR', 'chest', 'head'];
const wrist = (B) => 'LR'.split('').map((X) => (B.hero ? B.J['wr' + X] : B.man.wrist[X]).getWorldPosition(V()));
const nameOf = (w) => (typeof w === 'string' ? w : w > 19 ? G.CHARS[w - 20].name + '(사고 전)' : w > 9 ? G.mods.boss.BOSS[w - 10].ko : G.CHARS[w].name);
// 팔(팔꿈치에서 손목까지)이 몸통 타원 속으로 얼마나 들어갔나(m). 가슴 좌표
const deep = (B) => {
  B.ch.updateWorldMatrix(true, false);
  const inv = B.ch.matrixWorld.clone().invert(); let d = 0;
  for (const X of 'LR') {
    const e = B.J['el' + X].getWorldPosition(V()).applyMatrix4(inv), w = (B.hero ? B.J['wr' + X] : B.man.wrist[X]).getWorldPosition(V()).applyMatrix4(inv);
    if (!B.hero) for (const p of [e, w]) p.x += B.side(X);
    for (let i = 0; i <= 6; i++) { const p = e.clone().lerp(w, i / 6); if (p.y > B.mid || p.y < B.mid - 0.45) continue; const l = Math.hypot(p.x / B.rx, p.z / B.rz); if (l < 1) d = Math.max(d, (1 - l) * Math.min(B.rx, B.rz)); }
  }
  return d;
};
if (want('move')) {
  // 한 샷에 열두 명이 저마다 다른 몸짓을 한다: 1초에 시작해 끝난 뒤 처음 자세로 돌아오는지
  const M = (await import('node:fs')).readFileSync(new URL('../src/acting.js', import.meta.url), 'utf8').match(/const GEST = \{([\s\S]*?)\n\};/)[1].match(/^ {2}(\w+): \[/gm).map((x) => x.trim().slice(0, -3)).filter((k) => !/^t\d/.test(k));
  const C = (x, z) => new THREE.Vector3(x, 0.14, z - 44), END = new Set(['stabbed', 'fall']), FAST = /^(stabbed|fall|stab|pound|push|grab|flinch)$/, who = [0, 1, 2, 3, 4], men = [20, 13, '미아', 24, 19, '리오', 21];
  for (let i = 0; i * 5 < M.length; i++) {
    const g = [...who.map((w, j) => [w, M[i * 5 + j]]), ...men.map((w, j) => [w, M[i * 7 + j]])].filter((x) => x[1]);
    T.SCENE.x_one = [{ set: 'ruin', h: 12, cu: false, t: 7, cam: [C(0, 18), C(0, 18), C(0, 12), C(0, 12), 40], cast: g.map(([w, n], j) => ({ w, p: C(((j % 6) - 2.5) * 2.5, j < 6 ? 12 : 8), y: 0, do: [[1, n, 1, 1.6], [4.2, 'free']] })) }];
    const st = new Map();
    await run('x_one', (r) => r.acts.forEach((x, j) => {
      const B = x[0].B, q = JT.map((k) => B.J[k].quaternion.clone()), o = st.get(j) ?? st.set(j, { max: 0, sp: 0, in: 0, low: 1, at: '' }).get(j);
      for (const k of ['knL', 'knR', 'anL', 'anR']) o.low = Math.min(o.low, B.J[k].getWorldPosition(V()).y - 0.14); // 쓰러지는 다리가 땅속으로 들어가지 않는지
      if (r.t > 0.9 && !o.q0) o.q0 = q;
      if (o.q0 && r.t < 4) o.max = Math.max(o.max, ...q.map((a, k) => a.angleTo(o.q0[k])));
      if (o.last && r.t > 0.3) q.forEach((a, k) => { const v = a.angleTo(o.last[k]) / DT; if (v > o.sp) (o.sp = v), (o.at = JT[k] + ' ' + r.t.toFixed(2)); });
      o.last = q; o.end = o.q0 && Math.max(...q.map((a, k) => a.angleTo(o.q0[k])));
      if (r.t > 0.5 && !END.has(g[j][1])) { const d = deep(B); if (d > o.in) (o.in = d), (o.inT = r.t); }
    }), 1);
    g.forEach(([w, n], j) => { const o = st.get(j), k = `${nameOf(w)} ${n}`; if (!o) return ok(false, `${k}: 배우가 없음`);
      ok(o.max > 0.12 || n === 'away', `${k}: 움직인 각 ${o.max.toFixed(2)}`);
      if (!END.has(n)) ok(o.end < 0.35, `${k}: 끝나고 남은 각 ${o.end.toFixed(2)}`);
      ok(o.sp < (FAST.test(n) ? 22 : 14), `${k}: 가장 빠른 관절 ${o.sp.toFixed(1)} rad/s (${o.at})`);
      ok(o.low > 0.02, `${k}: 무릎이나 발목의 가장 낮은 높이 ${(o.low * 100).toFixed(1)}cm`);
      ok(o.in < 0.03, `${k}: 팔이 몸통에 ${(o.in * 100).toFixed(1)}cm 들어감 (${o.inT?.toFixed(2)}초)`); });
  }
}
if (want('feet')) for (const n of ['x_walk', 'x_st1', 'x_mv1', 'x_talk']) {
  // 디딘 발의 미끄러짐: 땅에 붙은 발목이 한 걸음 동안 옮겨 간 거리. 발목이 가려는 자리에 다리가 닿는지도 본다
  const F = new Map();
  await run(n, (r) => r.acts.forEach((x) => {
    const B = x[0].B; if (!B) return;
    for (const X of 'LR') {
      const p = B.J['an' + X].getWorldPosition(V()), k = nameOf(x[1].w) + X, o = F.get(k) ?? F.set(k, { slip: 0, air: 1, steps: 0 }).get(k), A = x[0].A, L = A.feet[X === 'L' ? 0 : 1], q = L.findLast((e) => e.a <= r.t) || L[0], down = r.t > q.b + 0.13 && !(L[L.indexOf(q) + 1]?.a - 0.22 < r.t);
      if (down && !(A.st.some((e) => r.t > e[0] && r.t < e[0] + 1.6))) { o.p ??= p.clone(); const d = Math.hypot(p.x - o.p.x, p.z - o.p.z); if (d > o.slip) (o.slip = d), (o.t = r.t); } else { if (o.p) o.steps++; o.p = null; }
    }
  }));
  for (const [k, o] of F) ok(o.slip < 0.03, `${n} ${k}: 디딘 발이 ${(o.slip * 100).toFixed(1)}cm 미끄러짐 (${o.t?.toFixed(2)}초, 걸음 ${o.steps})`);
}
if (want('face')) {
  // 이름으로 부른 배우가 말할 때 카메라가 그 얼굴을 잡고 입이 움직인다
  const seen = {};
  await run('x_talk', (r) => { const sp = r.sp, sh = r.shots[r.i]; if (!sp || r.t > r.spE || r.t < r.spT + 0.9 || r.t > r.spT + 1.8 || r.cut) return; G.camera.updateMatrixWorld(); const h = sp[0].B.hd.getWorldPosition(V()).setY(sp[0].B.hd.getWorldPosition(V()).y + 0.1 * sp[0].B.sc).project(G.camera), o = (seen[nameOf(sp[1].w)] ??= { on: 0, n: 0, mouth: 0 }); o.n++; if (h.z < 1 && Math.abs(h.x) < 0.75 && Math.abs(h.y) < 0.85) o.on++; const f = sp[0].boss?.p?.look.f; if (f) o.mouth = Math.max(o.mouth, f[9], f[10], f[11]); });
  for (const k of ['미아', '조직원', '카르돈(사고 전)']) { const o = seen[k] || { on: 0, n: 1, mouth: 0 }; ok(o.on / o.n > 0.9, `${k}의 얼굴이 화면에 ${((o.on / o.n) * 100).toFixed(0)}%`); ok(o.mouth > 0.1, `${k}의 입 ${o.mouth.toFixed(2)}`); }
}
console.log(bad ? `경고 ${bad}개` : '몸짓 점검 통과');
process.exit(bad ? 1 : 0);
