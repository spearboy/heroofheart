// 이야기 장면의 배치 검사: 숨은 크롬 없이, 대사마다 카메라와 배우의 자리를 숫자로 본다(얼굴이 화면에 있는지, 남의 몸에 가리는지, 뒤통수를 찍는지, 컷 사이 크기 차이, 잘리는 대사).
// OUT=N node test/talecam.mjs [c0 c1 …]   장면 이름이 없으면 전부. ALL=1 이면 경고 없는 줄도 찍는다
import { G, THREE } from './env.mjs';
const A = G.mods.tale, cam = G.camera, V = () => new THREE.Vector3(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const headJ = (x) => (x[0].boss ? x[0].boss.J.head : x[0].R.head), rootOf = (x) => (x[0].boss || x[0].R).root, faceR = (a) => a.R || a.boss?.face; // faceR: 얼굴이 읽는 값(say, look, feel)이 놓이는 곳. 사람 모습의 간부는 cast.js 의 살아 있는 얼굴
const name = (w) => (typeof w === 'string' ? w : w == null ? '해설' : w > 19 ? G.CHARS[w - 20].name : w > 9 ? G.mods.boss.BOSS[w - 10].ko : G.CHARS[w].name);
// 두 선분 사이의 가장 가까운 거리
function segDist(p1, q1, p2, q2) {
  const d1 = V().subVectors(q1, p1), d2 = V().subVectors(q2, p2), r = V().subVectors(p1, p2), a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0, t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
  return [V().copy(p1).addScaledVector(d1, s).distanceTo(V().copy(p2).addScaledVector(d2, t)), s];
}
let warn = 0, faces = 0; const HOOD = 42, hood = [];
const men = { blink: 0, talk: 0, feel: 0, n: 0 }; // 사람 모습의 간부 얼굴: 감은 눈, 말하는 입, 표정이 한 번이라도 실제 모양키 값으로 나갔는지
for (const n of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(A.SCENE)) {
  // 대사가 다음 대사나 샷 끝에 잘리지 않는지(읽을 시간 talkT)
  A.SCENE[n].forEach((s, i) => (s.say || []).forEach(([t, , x], k) => { const nx = s.say[k + 1]?.[0] ?? s.t - 0.3; if (t + A.talkT(x) > nx + 0.01) { warn++; console.log(`${n} 샷${i} ${t}초 [${x.slice(0, 14)}…]\n   경고: 읽을 시간 ${A.talkT(x).toFixed(1)}초인데 ${(nx - t).toFixed(1)}초 뒤에 ${s.say[k + 1] ? '다음 말' : '샷 끝'}`); } }));
  A.play(n, () => {}); await A.prep(n); await wait(40);
  const marks = A.SCENE[n].map((s) => [...((s.cast || []).length > 1 || s.cu === false ? [[Math.min(1.6, s.t * 0.4), 'M', '']] : []), ...(s.say || [])].flatMap(([t, w, text]) => { if (w === 'M') return [[t, w, text]]; const D = A.talkT(text); return [[Math.max(t + Math.min(1.2, D * 0.5), t < 2.3 ? Math.min(2.5, t + D) : 0), w, text], ...(D > 5.2 ? [[t + D * 0.46 + 0.7, w, text]] : [])]; }).sort((a, b) => a[0] - b[0]));
  let k = 0, last = -1; const bait = [];
  for (let f = 0; f < 60 * 400 && A.at(); f++) {
    G.frame(1 / 30);
    const r = A.peek(); if (!r || !r.acts || r.i < 0) continue;
    for (const x of r.acts) { const f = x[0].boss?.p?.look.f; if (f) { men.n++; men.blink = Math.max(men.blink, f[0]); men.talk = Math.max(men.talk, f[9], f[10], f[11]); men.feel = Math.max(men.feel, f[4], f[5], f[6], f[8]); } } // 모양키 순서: 눈 깜빡임 0·1, 눈길 2·3, 찌푸림 4, 치켜뜸 5, 슬픔 6, 가늘게 7, 웃음 8, 입 벌림 9, 옆으로 10, 오므림 11
    // 감정이 실린 얼굴은 곁의 적이나 행인을 쳐다보지 않는다: 앞 프레임에 놓아 둔 미끼(가까운 적)를 장면이 치웠는지
    for (const [a, who] of bait.splice(0)) { const I = a.R.in; if (a.fe && I.see) { warn++; console.log(`${n} 샷${r.i} ${r.t.toFixed(1)}초\n   경고: 감정이 실린 ${who}가 곁의 다른 것을 쳐다봄`); } I.see = null; I.scan = 0; }
    if (r.i !== last) { last = r.i; k = 0; for (const x of r.acts) if (faceR(x[0])?.feel) { warn++; console.log(`${n} 샷${r.i} 시작\n   경고: ${name(x[1].w)}의 얼굴에 앞 샷의 표정이 남음`); } }
    const m = marks[r.i]?.[k]; if (!m || r.t < m[0]) continue; k++; if (r.cut) continue; // 장면표가 정해 둔 컷은 얼굴을 찍지 않아도 된다
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const rows = r.acts.map((x) => { const h = headJ(x).getWorldPosition(V()), ndc = h.clone().project(cam), ft = rootOf(x).getWorldPosition(V()); return { x, h, ndc, ft, d: h.distanceTo(cam.position), big: x[0].boss && !x[0].man ? 0.55 : 0.3 }; });
    const sh = r.shots[r.i], u = r.t - r.spT, w0 = r.spD * 0.46, re = !!r.ls && (r.rev || (r.rev !== 0 && r.spD > 5.2 && u > w0 && u < w0 + Math.min(2, r.spD * 0.3))) && !r.ls[1].swing && !(r.ls[0].s?.down > 0);
    const cu = !!r.sp && r.t < r.spE && sh.cu !== false && !(r.t >= sh.aim) && r.t >= (sh.open ?? 2.3), sp = rows.find((o) => o.x === (cu && re ? r.ls : r.sp)), W = [];
    if (m[1] === 'M' && cu) continue; // 처음부터 얼굴을 잡는 샷에는 넓은 화면이 없다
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
      const y = (sp.x[0].yaw ?? sp.x[0].s?.yaw ?? sp.x[1].y) + (sp.x[0].gy || 0) * 0.85, // 샷 안에서 몸을 돌렸으면 돌린 방향
         dir = V().subVectors(cam.position, sp.h).setY(0).normalize(), dot = Math.sin(y) * dir.x + Math.cos(y) * dir.z;
      if (cu && dot < 0.15) W.push(`말하는 사람의 옆이나 뒤를 찍음(${dot.toFixed(2)})`);
      // 두건을 쓴 애셔의 클로즈업: 챙과 입가리개 사이로 눈만 보인다. 옆으로 돈 각도 + 2.5 × 눈높이보다 3° 아래에서 위로 올라간 각도가 HOOD 를 넘으면 눈이 두건에 가린다(숨은 크롬에서 옆 0~52°, 위 -11~14° 로 찍어 정한 범위: 눈높이 아래에서는 옆 40°까지, 6° 위에서는 20°까지 보였고, 아래에서 올려 볼수록 챙이 덜 가려 11° 아래에서는 옆 52°에서도 한쪽 눈이 보였다)
      if (cu && sp.x[1].w === 0) { const az = Math.acos(Math.max(-1, Math.min(1, dot))) * 57.3, el = (Math.atan2(cam.position.y - sp.h.y, Math.hypot(cam.position.x - sp.h.x, cam.position.z - sp.h.z)) - (sp.x[0].gp || 0) * 0.8) * 57.3; hood.push(az + 2.5 * Math.max(0, el + 3) - 1.25 * Math.max(0, -3 - el)); if (hood.at(-1) > HOOD) W.push(`두건 속 눈이 안 보이는 각도(옆 ${az.toFixed(0)}° 위 ${el.toFixed(0)}°)`); }
      const size = 0.24 / (2 * sp.d * Math.tan((cam.fov * Math.PI) / 360)); // 머리 높이가 화면 높이에서 차지하는 몫
      const hands = (r.med?.[+!!re] || 1) > 1.3; // 적어 둔 몸짓을 허리까지 담는 컷
      if (cu && (size < (hands ? 0.07 : 0.1) || size > 0.42)) W.push(`얼굴 크기 ${size.toFixed(2)}`);
      if (cu && sh.cam) { // 넓은 화면과 클로즈업의 크기 차이가 작으면 컷이 튄다
        const e = Math.min(1, r.t / sh.t), k = e * e * (3 - 2 * e), m = sh.cam[0].clone().lerp(sh.cam[1], k), ms = 0.24 / (2 * m.distanceTo(sp.h) * Math.tan((G.mods.viewMod.fit(sh.cam[4] || 46) * Math.PI) / 360));
        if ((size * (r.med?.[+!!re] || 1)) / ms < 1.7) W.push(`넓은 화면과 크기 차이가 작음(${ms.toFixed(2)} → ${size.toFixed(2)})`);
      }
    }
    // 감정을 붙인 줄: 말하는 얼굴과 듣는 얼굴에 표정 값이 실렸는지
    const F = m[1] !== 'M' && sh.say.find((x) => x[2] === m[2])?.[5];
    if (F) for (const [who, mood] of [[r.sp, F[0]], [r.sp ? r.ls : r.acts[0], F[1]]]) if (mood && who && faceR(who[0])) { faces++; if (!Object.values(faceR(who[0]).feel || {}).some((v) => Math.abs(v) > 0.05)) W.push(`${name(who[1].w)}의 얼굴에 ${mood} 표정이 실리지 않음`); if (who[0].R && !who[1].swing && !(who[0].s?.down > 0)) { Object.assign(who[0].R.in, { see: { st: 'on', hp: 1, p: rootOf(who).position.clone().add(V().set(3, 0, 0)) }, scan: 9 }); bait.push([who[0], name(who[1].w)]); } }
    for (const o of rows) { const [d] = segDist(cam.position, cam.position, o.ft, o.h); if (d < o.big + 0.12) W.push(`카메라가 ${name(o.x[1].w)}의 몸에 붙음(${d.toFixed(2)}m)`); }
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) if (rows[i].ft.distanceTo(rows[j].ft) < rows[i].big + rows[j].big - 0.05) W.push(`${name(rows[i].x[1].w)}와 ${name(rows[j].x[1].w)}가 겹침`);
    if (A.shipOn() !== (sh.set === 'ship')) W.push(`무대가 샷과 다름(샷은 ${sh.set}, 감옥선 갑판은 ${A.shipOn() ? '켜짐' : '꺼짐'})`); // 감옥선 샷에서만 갑판이 선다
    warn += W.length;
    if (W.length || process.env.ALL) console.log(`${n} 샷${r.i} ${r.t.toFixed(1)}초 ${cu ? '클로즈업' : '넓게'} 화각${cam.fov.toFixed(0)} ${cu && re ? '(듣는 얼굴) ' : ''}[${m[1] === 'M' ? '자리' : name(m[1])}] ${m[2].slice(0, 18)}… | ${rows.map(fmt).join(' ')}${W.length ? '\n   경고: ' + W.join(' / ') : ''}`);
  }
  A.stopTale();
  if (A.shipOn()) { warn++; console.log(`${n}\n   경고: 장면이 끝났는데 감옥선 갑판이 남음`); }
}
if (men.n && !process.argv[2] && !(men.blink > 0.8 && men.talk > 0.15 && men.feel > 0.15)) { warn++; console.log(`사람 모습의 간부 얼굴\n   경고: 감은 눈, 말하는 입, 표정 가운데 나오지 않은 것이 있음(눈 ${men.blink.toFixed(2)}, 입 ${men.talk.toFixed(2)}, 표정 ${men.feel.toFixed(2)})`); }
if (hood.length) console.log(`애셔의 클로즈업 ${hood.length}번: 두건 각도 값 가장 크게 ${Math.max(...hood).toFixed(0)} (한도 ${HOOD})`);
console.log(warn ? `실패 장면 배치 경고 ${warn}개` : `통과 장면 배치 경고 없음(표정이 실린 얼굴 ${faces}번, 사람 모습의 간부 얼굴 ${men.n}프레임에서 감은 눈 ${men.blink.toFixed(2)} 말하는 입 ${men.talk.toFixed(2)} 표정 ${men.feel.toFixed(2)})`); process.exit();
