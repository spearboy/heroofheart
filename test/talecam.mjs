// 이야기 장면의 배치 검사: 숨은 크롬 없이, 대사마다 카메라와 배우의 자리를 숫자로 본다(얼굴이 화면에 있는지, 남의 몸에 가리는지, 뒤통수를 찍는지, 컷 사이 크기 차이, 잘리는 대사).
// OUT=N node test/talecam.mjs [c0 c1 …]   장면 이름이 없으면 전부. ALL=1 이면 경고 없는 줄도 찍는다
import { G, THREE } from './env.mjs';
const A = G.mods.tale, cam = G.camera, V = () => new THREE.Vector3(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const headJ = (x) => (x[0].boss ? x[0].boss.J.head : x[0].R.head), rootOf = (x) => (x[0].boss || x[0].R).root;
const name = (w) => (typeof w === 'string' ? w : w == null ? '해설' : w > 9 ? G.mods.boss.BOSS[w - 10].ko : G.CHARS[w].name);
// 두 선분 사이의 가장 가까운 거리
function segDist(p1, q1, p2, q2) {
  const d1 = V().subVectors(q1, p1), d2 = V().subVectors(q2, p2), r = V().subVectors(p1, p2), a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0, t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
  return [V().copy(p1).addScaledVector(d1, s).distanceTo(V().copy(p2).addScaledVector(d2, t)), s];
}
let warn = 0, faces = 0;
// 표정 표(ACTING)의 앞머리가 모두 실제 대사에 맞는지: 대사를 고치고 표를 잊으면 그 줄의 얼굴이 조용히 굳는다
for (const n in A.ACTING) for (const k in A.ACTING[n]) if (!A.SCENE[n].some((s) => (s.say || []).some((x) => x[2].startsWith(k)))) { warn++; console.log(`${n} 표정 표의 [${k}]\n   경고: 맞는 대사가 없음`); }
for (const n of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(A.SCENE)) {
  // 대사가 다음 대사나 샷 끝에 잘리지 않는지(읽을 시간 talkT)
  A.SCENE[n].forEach((s, i) => (s.say || []).forEach(([t, , x], k) => { const nx = s.say[k + 1]?.[0] ?? s.t - 0.3; if (t + A.talkT(x) > nx + 0.01) { warn++; console.log(`${n} 샷${i} ${t}초 [${x.slice(0, 14)}…]\n   경고: 읽을 시간 ${A.talkT(x).toFixed(1)}초인데 ${(nx - t).toFixed(1)}초 뒤에 ${s.say[k + 1] ? '다음 말' : '샷 끝'}`); } }));
  A.play(n, () => {}); await A.prep(n); await wait(40);
  const marks = A.SCENE[n].map((s) => [...((s.cast || []).length > 1 || s.cu === false ? [[Math.min(1.6, s.t * 0.4), 'M', '']] : []), ...(s.say || [])].flatMap(([t, w, text]) => { if (w === 'M') return [[t, w, text]]; const D = A.talkT(text); return [[Math.max(t + Math.min(1.2, D * 0.5), t < 2.3 ? Math.min(2.5, t + D) : 0), w, text], ...(D > 5.2 ? [[t + D * 0.46 + 0.7, w, text]] : [])]; }).sort((a, b) => a[0] - b[0]));
  let k = 0, last = -1; const bait = [];
  for (let f = 0; f < 60 * 400 && A.at(); f++) {
    G.frame(1 / 30);
    const r = A.peek(); if (!r || !r.acts || r.i < 0) continue;
    // 감정이 실린 얼굴은 곁의 적이나 행인을 쳐다보지 않는다: 앞 프레임에 놓아 둔 미끼(가까운 적)를 장면이 치웠는지
    for (const [a, who] of bait.splice(0)) { const I = a.R.in; if (a.fe && I.see) { warn++; console.log(`${n} 샷${r.i} ${r.t.toFixed(1)}초\n   경고: 감정이 실린 ${who}가 곁의 다른 것을 쳐다봄`); } I.see = null; I.scan = 0; }
    if (r.i !== last) { last = r.i; k = 0; for (const x of r.acts) if (x[0].R?.feel) { warn++; console.log(`${n} 샷${r.i} 시작\n   경고: ${name(x[1].w)}의 얼굴에 앞 샷의 표정이 남음`); } }
    const m = marks[r.i]?.[k]; if (!m || r.t < m[0]) continue; k++;
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const rows = r.acts.map((x) => { const h = headJ(x).getWorldPosition(V()), ndc = h.clone().project(cam), ft = rootOf(x).getWorldPosition(V()); return { x, h, ndc, ft, d: h.distanceTo(cam.position), big: x[0].boss && !x[0].man ? 0.55 : 0.3 }; });
    const sh = r.shots[r.i], u = r.t - r.spT, w0 = r.spD * 0.46, re = !!r.ls && (r.rev || (r.rev !== 0 && r.spD > 5.2 && u > w0 && u < w0 + Math.min(2, r.spD * 0.3))) && !r.ls[1].swing && !(r.ls[0].s?.down > 0);
    const cu = !!r.sp && r.t < r.spE && sh.cu !== false && !(r.t >= sh.aim) && r.t >= (sh.open ?? 2.3), sp = rows.find((o) => o.x === (cu && re ? r.ls : r.sp)), W = [];
    const fmt = (o) => `${name(o.x[1].w)}(${o.ndc.x.toFixed(2)},${o.ndc.y.toFixed(2)} ${o.d.toFixed(1)}m${o.ndc.z > 1 ? ' 뒤' : ''})`;
    // 화면에서 다른 배우의 머리나 가슴이 이 얼굴에 겹치는지: 공을 화면에 비춘 타원끼리 잰다
    const tn = Math.tan((cam.fov * Math.PI) / 360), rad = (d, m) => [m / (d * tn * cam.aspect), m / (d * tn)];
    const hid = (sp) => rows.flatMap((o) => (o === sp ? [] : [[0, 0.125 * (o.big > 0.4 ? 1.5 : 1), '머리'], [-0.38, 0.25 * (o.big > 0.4 ? 1.6 : 1), '어깨']].flatMap(([dy, m, what]) => {
      const c = o.h.clone().setY(o.h.y + dy), d = c.distanceTo(cam.position), q = c.clone().project(cam), [rx, ry] = rad(d, m), [sx, sy] = rad(sp.d, 0.11);
      return q.z < 1 && d < sp.d && ((sp.ndc.x - q.x) / (rx + sx)) ** 2 + ((sp.ndc.y - q.y) / (ry + sy)) ** 2 < 1 ? [`${name(o.x[1].w)}의 ${what}가 ${name(sp.x[1].w)}의 얼굴을 가림`] : [];
    })));
    if (m[1] === 'M') { // 넓은 화면: 서 있는 배우는 모두 얼굴이 보여야 한다
      for (const o of rows) if (!o.x[1].go && !o.x[1].swing && rootOf(o.x).visible && !(o.x[0].s?.down > 0)) {
        if (o.ndc.z > 1 || Math.abs(o.ndc.x) > 0.95 || Math.abs(o.ndc.y) > 0.92) W.push(`넓은 화면에 ${name(o.x[1].w)}의 얼굴이 없음`);
        W.push(...hid(o));
      }
    } else if (sp) {
      const lim = cu ? 0.62 : 0.92;
      if (sp.ndc.z > 1 || Math.abs(sp.ndc.x) > lim || sp.ndc.y > 0.86 || sp.ndc.y < (cu ? -0.1 : -0.9)) W.push('말하는 얼굴이 화면 밖이나 가장자리');
      W.push(...hid(sp));
      // 말하는 사람이 보는 쪽과 카메라 쪽: 뒤통수를 찍고 있지 않은지
      const y = (sp.x[0].s?.yaw ?? sp.x[1].y) + (sp.x[0].gy || 0) * 0.85, // 샷 안에서 몸을 돌렸으면 돌린 방향
         dir = V().subVectors(cam.position, sp.h).setY(0).normalize(), dot = Math.sin(y) * dir.x + Math.cos(y) * dir.z;
      if (cu && dot < 0.15) W.push(`말하는 사람의 옆이나 뒤를 찍음(${dot.toFixed(2)})`);
      const size = 0.24 / (2 * sp.d * Math.tan((cam.fov * Math.PI) / 360)); // 머리 높이가 화면 높이에서 차지하는 몫
      if (cu && (size < 0.1 || size > 0.42)) W.push(`얼굴 크기 ${size.toFixed(2)}`);
      if (cu && sh.cam) { // 넓은 화면과 클로즈업의 크기 차이가 작으면 컷이 튄다
        const e = Math.min(1, r.t / sh.t), k = e * e * (3 - 2 * e), m = sh.cam[0].clone().lerp(sh.cam[1], k), ms = 0.24 / (2 * m.distanceTo(sp.h) * Math.tan((G.mods.viewMod.fit(sh.cam[4] || 46) * Math.PI) / 360));
        if (size / ms < 1.7) W.push(`넓은 화면과 크기 차이가 작음(${ms.toFixed(2)} → ${size.toFixed(2)})`);
      }
    }
    // 감정을 붙인 줄: 말하는 얼굴과 듣는 얼굴에 표정 값이 실렸는지
    const F = m[1] !== 'M' && sh.say.find((x) => x[2] === m[2])?.[5];
    if (F) for (const [who, mood] of [[r.sp, F[0]], [r.sp ? r.ls : r.acts[0], F[1]]]) if (mood && who?.[0].R) { faces++; if (!Object.values(who[0].R.feel || {}).some((v) => Math.abs(v) > 0.05)) W.push(`${name(who[1].w)}의 얼굴에 ${mood} 표정이 실리지 않음`); if (!who[1].swing && !(who[0].s?.down > 0)) { Object.assign(who[0].R.in, { see: { st: 'on', hp: 1, p: rootOf(who).position.clone().add(V().set(3, 0, 0)) }, scan: 9 }); bait.push([who[0], name(who[1].w)]); } }
    for (const o of rows) { const [d] = segDist(cam.position, cam.position, o.ft, o.h); if (d < o.big + 0.12) W.push(`카메라가 ${name(o.x[1].w)}의 몸에 붙음(${d.toFixed(2)}m)`); }
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) if (rows[i].ft.distanceTo(rows[j].ft) < rows[i].big + rows[j].big - 0.05) W.push(`${name(rows[i].x[1].w)}와 ${name(rows[j].x[1].w)}가 겹침`);
    warn += W.length;
    if (W.length || process.env.ALL) console.log(`${n} 샷${r.i} ${r.t.toFixed(1)}초 ${cu ? '클로즈업' : '넓게'} 화각${cam.fov.toFixed(0)} ${cu && re ? '(듣는 얼굴) ' : ''}[${m[1] === 'M' ? '자리' : name(m[1])}] ${m[2].slice(0, 18)}… | ${rows.map(fmt).join(' ')}${W.length ? '\n   경고: ' + W.join(' / ') : ''}`);
  }
  A.stopTale();
}
console.log(warn ? `실패 장면 배치 경고 ${warn}개` : `통과 장면 배치 경고 없음(표정이 실린 얼굴 ${faces}번)`); process.exit();
