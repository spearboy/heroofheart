// 이야기 상영: 장면표(scenes.js)를 배우와 무대로 튼다. 싸움 중 대사와 찢긴 문서도 여기서 띄운다. 글의 정본은 story.js
import { $, CALM, G, HH, PI, S, UP, V, cam, clamp, keys, lerp, sin } from './core.js';
import { BOSS, bossRig } from './boss.js';
import { manRig } from './cast.js';
import { loadHead } from './castHead.js';
import { handy, hangOn, perform, plan, settle, strikeSet, where } from './acting.js';
import { CHARS, makeRig } from './rig.js';
import { feel, loadModel } from './models.js';
import { circus, house, trapeze } from './circus.js';
import { CLUE, PART, partOf } from './story.js';
import { SCENE, onlook, talkT } from './scenes.js';
import { flash, rv } from './fx.js';
import { pose, updateRope, updateScarf } from './motion.js';
import { updateFx } from './heroFx.js';
import { newState } from './net.js';
import { streamStatics } from './physics.js';
import { streamCity } from './city.js';
import { lettering } from './letters.js';
import { initAudio, sfx } from './audio.js';
import { me } from './stats.js';
import { fit, scene, warm } from './view.js';
import { U as SURF } from './surface.js';
import { loadStory, storyProp } from './storyProps.js';
import { SHIP, loadShip, ship, shipOn } from './ship.js';
import { ROOM, isRoom, loadRoom, room } from './rooms.js';
import { T } from './time.js';

/* ───── 진행: 앞에서부터 이어서 쓰러뜨린 간부 수. 조각 셋을 모으면 다음 간부의 레이드가 열린다 ───── */
const ALL = location.hash === '#story'; // 점검용: 모든 레이드와 장면을 연다
export const next = () => {
    const i = me().won.findIndex((n) => !n);
    return i < 0 ? 10 : i;
  },
  opened = (k) => ALL || me().won[k] > 0 || (k === next() && me().clue[k] > 2),
  lead = () => {
    const k = next();
    return k < 10 && me().clue[k] < 3 ? { k, s: me().clue[k] } : null;
  };
// 단서 임무를 마쳤다. 같은 간부를 쫓는 사람은 함께 한 조각을 얻는다
export function gotClue(k) {
  if (k !== next() || !(me().clue[k] < 3)) return false;
  const n = ++me().clue[k];
  showDoc(k, n);
  return true;
}

/* ───── 화면 글: 대사, 인물 소개, 찢긴 문서 ───── */
const hex = (c) => '#' + c.toString(16).padStart(6, '0'),
  nameOf = (w) => (w == null ? '' : typeof w === 'string' ? w : w > 19 ? CHARS[w - 20].name : w > 9 ? BOSS[w - 10].ko : CHARS[w].name), // 20~24 는 사고 전의 영웅(20 + 영웅 번호)
  tint = (w) => typeof w === 'string' ? '#e6cfa0' : hex(w > 9 && w < 20 ? BOSS[w - 10].c : CHARS[w % 10].col[4]);
let sayT = 0;
export function talk(w, t, sec = 4.2) {
  const e = $('say');
  e.children[0].textContent = nameOf(w);
  e.children[1].textContent = t;
  if (w != null) e.style.setProperty('--c', tint(w));
  e.classList.toggle('who', w != null);
  e.classList.toggle('on', !!t);
  sayT = sec;
  if (t && w === G.me?.ci) G.me.say = [t, sec]; // 내 영웅이 말한다: 얼굴이 읽는 값(models.js 의 faceOf)
}
// 찢긴 금은 둘째 줄과 넷째 줄 아래의 빈 띠를 지난다(제목 41 + 줄마다 41, 종이 높이 349 기준). 글자 허리를 자르면 덜 그려진 화면처럼 보였다
const EDGE = [0, 38.9, 62.4, 100].map((y, k) => Array.from({ length: 17 }, (_, i) => [(i / 16) * 100, y + (y % 100 ? sin(i * 2.3 + k * 5) * 0.8 + sin(i * 5.1 + k) * 0.45 : 0)]));
const clip = (i) => `polygon(${[...EDGE[i], ...[...EDGE[i + 1]].reverse()].map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join()})`;
// n 조각까지 맞춘 문서. 조각마다 같은 종이를 찢긴 모양으로 오려 겹친다
export function docHtml(k, n) {
  const [title, rows, stamp] = CLUE[k].doc,
    body = `<h4>${title}</h4>${rows.map(([a, b, hot]) => `<p>${a ? `<span>${a}</span>` : ''}<b${hot ? ' class="hot"' : ''}>${b}</b></p>`).join('')}<em>${stamp}</em>`;
  // 아직 없는 조각은 빗금 친 빈자리와 글로 보인다: 비워 두면 덜 그려진 화면처럼 보였다
  return `<div class="doc${n > 2 ? ' full' : ''}">${[0, 1, 2].map((i) => `<div class="${i < n ? (i === n - 1 ? 'new' : '') : 'gap'}" style="clip-path:${clip(i)}"${i < n ? '' : ' aria-hidden="true"'}>${i < n ? body : `<i style="top:${[19, 51, 81][i]}%">아직 찾지 못한 조각</i>`}</div>`).join('')}</div>`;
}
let docT = 0;
export function showDoc(k, n) {
  $('doc').innerHTML = `${docHtml(k, n)}<div class="fact"><small>단서 ${n}/3</small><b>${CLUE[k].q[n - 1][2]}</b>${n > 2 ? `<strong>${CLUE[k].lead}</strong><small>기지에서 ${BOSS[k].ko} 레이드가 열렸습니다</small>` : ''}</div>`;
  $('doc').classList.toggle('on', true);
  docT = n > 2 ? 11 : 6.5;
  sfx('paper');
}
// 매 프레임: 대사와 문서를 제때 치운다
export function updateTale(dt) {
  if (sayT > 0 && (sayT -= dt) <= 0) $('say').classList.toggle('on', false);
  if (docT > 0 && (docT -= dt) <= 0) $('doc').classList.toggle('on', false);
}

/* ───── 상영 ───── */
let run = null; // { shots, i, t, done, cast, was }
// 샷의 소품을 세운다. 샷이 바뀌거나 장면이 끝나면 치운다(도형과 재질은 storyProps 가 함께 쓰므로 버리지 않는다)
const dressed = [];
function dress(L = []) {
  for (const o of dressed.splice(0)) scene.remove(o);
  for (const [n, p, y = 0] of L) {
    const o = storyProp(n);
    o.position.copy(p);
    o.rotation.y = y;
    scene.add(o);
    dressed.push(o);
  }
}
const casts = {}; // 미리 불러 둔 배우. 장면이 끝나면 치운다
// 간부(10~19)는 조각을 받아 거인이 되기 전의 사람 모습(cast.js)으로 나온다. 샷에 now: 1 을 주면 그 샷에서는 지금의 모습
// 사고 전의 영웅(20~24)과 이름으로 부르는 조연도 사람 모습이다. 한 샷에 같은 이름이 여럿이면 이름#1, #2 로 다른 사람을 세운다
const castKey = (s, c) => {
  if (typeof c.w !== 'string') return c.w > 9 && c.w < 20 && s.now ? -c.w : c.w;
  const i = s.cast.filter((x) => x.w === c.w).indexOf(c);
  return i > 0 ? `${c.w}#${i}` : c.w;
};
const whoIn = (n) => [...new Set(SCENE[n].flatMap((s) => (s.cast || []).map((c) => castKey(s, c))).concat())];
export async function prep(n) {
  casts[n] ??= Promise.all(
    whoIn(n).map(async (w) => {
      if (typeof w === 'string' || w < 0 || w > 9) {
        const k = Math.abs(w) - 10,
          key = typeof w === 'string' || w > 19 ? w : k,
          m = !(w < 0) && (await loadHead(key), manRig(key));
        if (m) return [w, { boss: m, man: m.man }]; // man: 얼굴을 잡을 때 넓히는 배율
        if (!(k < 10)) return [w, null];
        const r = await bossRig(k);
        r?.root.scale.setScalar(1.07); // 조각을 받기 전에는 보통 사람 크기였다
        return [w, r && { boss: r }];
      }
      await loadModel(w);
      const s = newState(),
        R = makeRig(w, s);
      R.root.visible = R.scarf.visible = false;
      return [w, { R, s }];
    }),
  ).then(async (L) => {
    // 레이드의 두 배우는 셰이더까지 준비하고 넘긴다: 첫 레이드에서 대면의 첫 화면이 0.7~1.4초 멈췄다. 1.2초 넘게는 기다리지 않는다
    if (n === 'duel') await Promise.race([Promise.allSettled(L.map(([, a]) => a && warm((a.boss || a.R).root))), new Promise((r) => setTimeout(r, 1200))]);
    return new Map(L);
  });
  if (SCENE[n].some((s) => s.props)) await loadStory(); // 소품이 단순한 도형으로 먼저 보였다가 바뀌지 않게
  if (SCENE[n].some((s) => s.set === 'ship')) await loadShip();
  await loadRoom([...new Set(SCENE[n].map((s) => s.set).filter(isRoom))]);
  return casts[n];
}
const MID = V(6, 1, -30); // 도시를 채우는 가운데: 천막과 옥상 사이
// 무대를 바꾼다: 서커스 터의 세 모습, 또는 먼 바다의 감옥선 갑판('ship'). 갑판에서는 세계의 중심을 배로 옮겨 비와 그림자와 바다가 따라오게 하고, 돌아올 때는 화면이 검은 사이에 도시를 한 번에 다시 채운다
const stage = (k) => {
  const far = k === 'ship' ? SHIP : isRoom(k) ? ROOM : null; // 도시 밖에 따로 서는 무대의 한가운데
  ship(far === SHIP);
  room(far === ROOM ? k : null, next());
  circus(far ? 'ruin' : k);
  if (!far && G.taleP !== MID) streamCity(MID.x, MID.z, true);
  G.taleP = far || MID;
};
// 불러 둔 배우를 치운다
export const dismiss = (n) => {
  casts[n]?.then((c) => {
    for (const a of c.values()) a && (strikeSet(a), (a.boss || a.R).dispose());
  }, () => {});
  delete casts[n];
};
// n 장면을 튼다. 끝나거나 건너뛰면 done
// 레이드의 앞뒤 장면은 { here 싸우는 자리, clock 장면의 초를 돌려주는 함수, hint }를 준다: 지금 시각과 날씨 그대로 그 자리에서 레이드의 시계를 따라 돌고, 멈추고 배우를 치우는 일(dismiss)도 raid.js 가 한다
export async function play(n, done, { here, clock, hint } = {}) {
  stopTale();
  const me0 = (run = { n, shots: SCENE[n], i: -1, t: 1e9, wait: 0.5, done, clock, was: { rain: T.rain, wet: T.wet, cloud: T.cloud, fog: T.fog, near: SURF.uNear.value } });
  G.tale = film;
  G.taleP = here || MID;
  G.taleQ = _q;
  for (const k in keys) keys[k] = false;
  G.closePanel?.();
  if (S.mode === 'play') document.body.classList.add('cine');
  $('tale').className = 'on dark';
  $('skip').textContent = hint ?? (S.mode === 'play' ? 'Enter 키로 건너뛰기' : '아무 키나 누르면 건너뜁니다');
  if (navigator.userActivation?.hasBeenActive) initAudio();
  const c = await prep(n).catch(() => new Map());
  if (run !== me0) return;
  for (const k of new Set(SCENE[n].map((q) => q.set))) k && k !== 'ship' && !isRoom(k) && circus(k); // 화면이 검은 동안 무대를 미리 만들어 둔다(갑판은 prep 이 만든다)
  run.cast = c;
}
export function stopTale(skip) {
  if (!run || (skip && run.clock)) return; // 레이드의 장면을 넘기는 키는 raid.js 가 받는다(함께 할 때는 방장의 시계를 따른다)
  const r = run;
  run = null;
  G.tale = G.taleP = G.dof = G.rimAt = null;
  if (r.cut) SURF.uNear.value = r.was.near;
  delete r.was.near;
  if (!r.clock) Object.assign(T, r.was);
  G.viewH = null;
  if (!r.clock) dismiss(r.n);
  else for (const a of r.cast?.values() || []) a && ((a.boss || a.R).root.visible = false), a?.R && (a.R.scarf.visible = false);
  circus('ruin');
  ship(false);
  room(null);
  house(true);
  dress();
  trapeze.u = null;
  document.body.classList.remove('cine');
  $('tale').className = '';
  talk(null, '');
  if (G.me) G.me.scarf.visible = !!G.me.ch.ribbon && !(cam.fp && S.mode === 'play');
  if (S.mode === 'play' && !r.clock) {
    G.dark = 1;
    streamCity(S.p.x, S.p.z, true);
    streamStatics(true);
  }
  if (skip !== undefined) r.done?.(skip);
}
export const at = () => run && [run.i, run.t]; // 점검용
export const peek = () => run; // 점검용: 상영 중인 값(배우, 말하는 사람)
// 이 브라우저에서 처음일 때만 튼다. 예전 이야기(heartTale)를 본 사람도 새로 쓴 이야기는 한 번 본다
const log = () => {
  try {
    return (localStorage.heartTale2 || '').split(' ');
  } catch {
    return [];
  }
};
export function firstTime(n, done) {
  if (log().includes(n)) return false;
  try {
    localStorage.heartTale2 = [...log(), n].join(' ').trim();
  } catch {}
  play(n, done);
  return true;
}
const _p = V(),
  _v = V(),
  _k = V(),
  _q = V(),
  _h = V(),
  _l = V(),
  _d = V(),
  _s = V(),
  _m = V(),
  _f = V(),
  RIM = [V(), V(), 0];
/* ───── 연출: 대사마다 말하는 사람의 얼굴로 컷한다 ─────
   배우가 둘 이상이면 듣는 사람의 어깨 너머로, 혼자면 비스듬히 정면에서 잡는다. 카메라는 처음 잡은 쪽을 넘지 않는다(이야기하는 두 사람의 좌우가 바뀌지 않게).
   초점은 말하는 얼굴에 맞추고 배경을 흐리며, 얼굴 앞쪽에 따뜻한 빛, 등 뒤에 찬 윤곽 빛을 둔다. 샷에 cu: false 를 주면 끄고 넓게만 찍는다 */
const joint = (x, n) => (x[0].boss ? x[0].boss.J[n] : x[0].R[n]),
  faceR = (a) => a.R || a.boss?.face, // 얼굴이 읽는 값(say, look, feel)을 둘 곳: 영웅은 제 모델, 사람 모습의 간부는 cast.js 의 살아 있는 얼굴. 거인 간부는 없다
  headOf = (x, o) => joint(x, 'head').getWorldPosition(o),
  wrap = (a) => a - Math.round(a / (2 * PI)) * 2 * PI,
  yawOf = (x) => x[0].yaw ?? x[0].s?.yaw ?? x[1].y, // 샷 안에서 몸을 돌렸으면 돌린 방향
  find = (r, w) => (w == null ? null : r.acts.find((x) => x[1].w === w && !x[1].swing) || null), // 번호나 이름으로 배우를 찾는다
  near = (r, a) => r.acts.filter((x) => x !== a).sort((x, y) => x[2].distanceToSquared(a[2]) - y[2].distanceToSquared(a[2]))[0] || null,
  spanOf = (L) => L[8] ?? talkT(L[2]), // 줄을 말하는 초. 레이드의 대사(아홉째 값)는 싸움의 시계에 맞춰 조금 빨리 말한다
  beats = (text, q, D) => [q + 0.1, ...[...text].flatMap((ch, j) => (/[.,?!]/.test(ch) && j < text.length - 3 ? [q + ((D - 1) / text.length) * (j + 1) + 0.12] : []))]; // 말의 마디: 첫마디와 쉼표, 마침표 뒤
// i 번째 줄을 말할 사람에게 카메라가 간다. 듣는 사람은 바로 앞에 말한 사람, 없으면 가장 가까운 사람
const STRICT = /^(open|c[5-9])$/, // 이 장면들은 어깨 너머 컷을 더 가려서 쓴다(그렇게 찍어 확인한 장면들)
  HOOD = [0.4, -0.2], // 두건 쓴 얼굴을 혼자 잡을 때: 카메라가 옆으로 비켜서는 거리와 눈높이에서 내려가는 높이(m)
  LEAD = 0.28, // 말하는 사람이 바뀔 때 카메라는 이만큼 먼저 간다(입을 떼기 전의 얼굴)
  OPEN = 2.3; // 샷의 처음 이만큼은 넓은 화면으로 자리를 보여 준다
function cue(r, s, i) {
  const [q, w, text, to] = s.say[i],
    sp = find(r, w),
    D = spanOf(s.say[i]),
    end = q + D + 0.3;
  if (sp && sp !== r.sp) r.ls = r.sp || near(r, sp);
  if (to !== undefined) r.ls = r.acts.find((x) => x[1].w === to) || null; // 줄에 듣는 사람을 적었으면 그 사람을 본다(없는 번호면 혼잣말)
  r.sp = sp;
  r.spT = q;
  r.spD = D;
  r.rev = s.say[i][4];
  r.spE = (s.say[i + 1]?.[0] ?? s.t) - end > 1.3 ? end : 1e9; // 말이 끝나고 틈이 길면 넓은 화면으로 돌아간다
  r.beat = sp ? beats(text, q, D) : [];
  // 손이 보여야 하는 줄은 허리까지 담는다: 적어 둔 몸짓은 넉넉히, 저절로 나온 손짓은 조금만
  const lens = (x) => Math.max(1, ...(x?.[0].A?.L || []).filter((L) => handy(L.n) && L.t0 > q - 0.9 && L.t0 < q + D).map((L) => (/^t\d/.test(L.n) ? 1.12 : 1.55)));
  r.med = [lens(sp), lens(r.ls)];
}
// 샷의 대사를 배우마다 나눠 몸짓의 일정을 짠다(acting.js 의 plan): 말하는 줄과 듣는 줄. 줄의 일곱째 값이 말하는 사람의 몸짓, 여덟째 값이 듣는 사람의 몸짓
const HUNG = (c) => c.swing || /^hang/.test(c.st);
function rehearse(r, s) {
  const L = new Map(r.acts.map((x) => [x, []])),
    last = { sp: null, ls: null };
  for (const row of s.say || []) {
    const [t, w, text, to, rev, , g, h] = row,
      sp = find(r, w),
      D = spanOf(row);
    if (sp && sp !== last.sp) last.ls = last.sp || near(r, sp);
    if (to !== undefined) last.ls = find(r, to);
    last.sp = sp;
    if (sp) L.get(sp).push([t, D, beats(text, t, D), g, true, text, last.ls, rev]);
    const ls = sp ? last.ls : r.acts[0];
    if (ls) L.get(ls).push([t, D, [], sp ? h : h || g, false, text, sp, rev]);
  }
  for (const x of r.acts) {
    const [a, c] = x;
    if (c.swing || (a.boss && !a.man) || (a.man && HUNG(c))) a.A = a.yaw = null;
    else plan(a, c, s.t, L.get(x), r);
  }
}
// 카메라가 서는 쪽(_s 의 어느 편인가): 넓은 화면의 카메라(_m)가 있는 쪽으로 처음 한 번 정하고, 같은 자리의 같은 사람들에게는 장면이 끝날 때까지 넘지 않는다
function side(r, a, b, o) {
  const k = [a, b].filter(Boolean).map((x) => `${x[1].w}:${x[1].p.x.toFixed(0)},${x[1].p.z.toFixed(0)}`).sort().join('|'),
    n = ((r.side ??= {})[k] ??= _s.clone().multiplyScalar(_s.dot(_k.subVectors(_m, o)) < 0 ? -1 : 1));
  return _s.dot(n) < 0 ? -1 : 1;
}
function close(eye, r, s, e) {
  let u = Math.max(0, r.t - r.spT),
    sg = 1,
    big = 0,
    L = null;
  // 긴 말의 한가운데에서는 듣는 사람의 얼굴을 잠깐 본다(장면표가 고른 말은 처음부터 끝까지). 그동안에는 아래의 sp 가 듣는 사람이다
  const w = r.rev ? 0 : r.spD * 0.46,
    re = !!r.ls && (r.rev || (r.rev !== 0 && r.spD > 5.2 && u > w && u < w + Math.min(2, r.spD * 0.3))) && !r.ls[1].swing && !(r.ls[0].s?.down > 0),
    sp = re ? r.ls : r.sp,
    ls = re ? r.sp : r.ls,
    H = headOf(sp, _h),
    [a, b] = s.cam || r.shots.find((x) => x.cam).cam,
    y = yawOf(sp);
  if (re) u -= w;
  _m.lerpVectors(a, b, e);
  _f.set(sin(y), 0, Math.cos(y)); // 찍히는 사람이 보는 쪽
  if (ls) {
    L = headOf(ls, _l);
    const ly = yawOf(ls);
    if (_d.subVectors(L, H).setY(0).normalize().dot(_f) < 0.3 || (STRICT.test(r.n) && (_d.x * sin(ly) + _d.z * Math.cos(ly) > -0.2 || L.distanceTo(H) > 3.4))) L = null; // 등 뒤에 있는 사람에게 말할 때는 어깨 너머로 잡지 않는다. 서막과 3~4막은 듣는 사람이 나를 보고 있지 않거나 멀 때도 잡지 않는다
  }
  if (L) {
    // 듣는 사람 어깨 너머. 몸집이 크거나 등에 큰 것을 멘 사람은 곁에서 잡는다
    big = ls[0].boss && !ls[0].man ? 2 : ls[1].w === 1 || ls[1].w === 3 ? 1 : 0;
    _s.set(-_d.z, 0, _d.x);
    sg = side(r, sp, ls, L);
    eye.position.copy(L).addScaledVector(_d, [0.95, -0.25, -clamp(L.distanceTo(H) - 1.8, 0.7, 1.1)][big]).addScaledVector(_s, sg * [0.55, 0.55, 0.75][big]); // 간부 곁에서는 틈이 넉넉한 만큼 그 몸에서 더 떨어진다(가시와 무기가 화면에 걸리지 않게)
    eye.position.y = big ? H.y + 0.04 + clamp((L.y - H.y) * 0.5, -0.45, 0.35) - (big > 1 && sp[1].w === 0 ? 0.3 : 0) : Math.max(L.y, H.y - 0.25) + 0.1; // 곁에서 잡을 때는 듣는 사람의 눈높이 쪽으로: 큰 사람은 올려다보고 작은 사람은 내려다본다. 두건을 쓴 애셔가 간부 곁에서 잡힐 때는 옆으로 많이 비껴서므로 더 낮은 데서 올려 잡는다(챙 밑의 눈이 보이게)
    _q.copy(H).addScaledVector(_s, -sg * 0.12);
  } else {
    // 혼자 말할 때는 얼굴 앞에서 비스듬히. 두건을 쓴 애셔는 챙과 입가리개 사이로 눈만 보인다: 몸이 아니라 고개가 돌아갈 쪽(gaze 의 목표)의 앞에서, 덜 비스듬히, 눈높이 아래에서 잡아야 눈이 두건 그늘에 묻히지 않는다
    const hood = sp[1].w === 0,
      gy = hood && ls ? wrap(Math.atan2(_d.x, _d.z) - y) : 0;
    if (gy && Math.abs(gy) < 1.9) _f.set(sin(y + clamp(gy, -1.15, 1.15) * 0.85), 0, Math.cos(y + clamp(gy, -1.15, 1.15) * 0.85));
    _s.set(_f.z, 0, -_f.x);
    sg = side(r, sp, null, H);
    eye.position.copy(H).addScaledVector(_f, 1.75).addScaledVector(_s, sg * (hood ? HOOD[0] : 0.75));
    eye.position.y = H.y + (hood ? HOOD[1] : 0.03);
    _q.copy(H);
  }
  _q.y = H.y + (sp[0].boss ? 0.02 : -0.04); // 간부는 머리 위에 솟은 것(굴뚝, 왕관)이 잘리지 않게 위를 더 둔다
  eye.position.lerp(H, Math.min(0.07, u * 0.009)); // 말하는 동안 아주 천천히 다가간다
  if (!CALM) eye.position.add(_p.set(sin(G.clock * 1.1) * 0.006, sin(G.clock * 1.7 + 1) * 0.005, 0));
  const med = (r.med || [1, 1])[+re];
  _q.y -= (med - 1) * 0.36; // 손짓이 보이게 허리 쪽으로 내려 잡는다
  eye.lookAt((G.taleQ = _q));
  // 어깨 너머는 긴 렌즈로 당겨 마주 보는 두 컷의 얼굴 크기를 맞춘다(멀리 선 사람은 더 당긴다). 간부는 모자와 뿔까지 담기게 가까울수록 넓게 잡는다(물러서면 듣는 사람의 몸이 화면을 가린다)
  const far = eye.position.distanceTo(H),
    giant = sp[0].boss && !sp[0].man; // 사람 모습의 간부는 스스로 빛나는 거인이 아니라 보통 사람처럼 잡고 얼굴 빛을 준다
  eye.fov = fit(Math.max(L && !big ? clamp(Math.atan(0.53 / far) * 114.6, 15, 22) : 33 * (sp[0].man || 1), giant ? Math.atan(0.64 / far) * 114.6 : 0) * med); // 사람 모습의 간부가 혼자 말할 때는 cast.js 의 man 값만큼 넓게 잡는다
  G.dof = [far, 0.013, 0.3];
  _d.subVectors(eye.position, H).setY(0).normalize();
  if (s.set !== 'burn' && !giant) flash(_k.copy(_d).applyAxisAngle(UP, (L ? sg : -sg) * 0.8).multiplyScalar(1.35).add(H).setY(H.y - 0.4), G.room?.face ?? 0xffe2c4, G.room ? 0.17 : 0.24, 1); // 빛은 얼굴이 보는 쪽에서 온다(어깨 너머와 혼자는 sg 의 좌우가 반대다). 멀리 두면 마주 선 사람의 모자와 어깨에 더 가까워져 그쪽이 하얗게 탄다. 가까이 선 사람도 먼 사람과 같은 밝기로. 밤거리는 둘레에서 오는 빛이 없어 실내보다 밝게. 간부는 스스로 빛나서 더하면 하얗게 날아간다
  RIM[0].copy(_d).applyAxisAngle(UP, sg * 0.55).multiplyScalar(-10).add(H).setY(H.y + 6);
  RIM[1].copy(H);
  RIM[2] = giant ? 0.8 : 2.1;
  G.rimAt = RIM;
}
// 시선: 말하는 사람은 듣는 사람을, 나머지는 말하는 사람을 본다. 말하는 동안에는 고개가 조금씩 움직이고, 듣는 사람은 마디가 끝날 때마다 한 박자 늦게 조금 끄덕인다
function gaze(x, r, q, dt) {
  const [a, c] = x,
    head = joint(x, 'head'),
    eye = c.look?.findLast((e) => e[0] <= q)?.[1]; // 장면표가 정한 눈길: 배우 번호나 이름, 또는 자리
  let to = r.sp === x ? r.ls : r.sp;
  if (eye?.isVector3) to = eye;
  else if (eye != null) to = find(r, eye) || to;
  a.to = null;
  if (!head || c.swing || a.s?.down > 0) return;
  if (a.R?.in) (a.R.in.see = a.R.in.eye = null), (a.R.in.scan = 0.25); // 장면의 배우는 지나가는 사람이나 가까운 적을 쳐다보지 않는다(poseMove 의 눈길 찾기를 쉬게 한다): 독백의 고개가 볼 때마다 다른 데를 향했다
  let gy = 0,
    gp = 0;
  if (to && to !== x) {
    if (to.isVector3) _l.copy(to);
    else headOf(to, _l);
    (a.to = a.tov ??= V()).copy(_l);
    head.getWorldPosition(_h);
    gy = wrap(Math.atan2(_l.x - _h.x, _l.z - _h.z) - yawOf(x));
    gp = clamp(Math.atan2(_l.y - _h.y, Math.hypot(_l.x - _h.x, _l.z - _h.z)), -0.4, 0.4);
    if (Math.abs(gy) > 1.9) gy = gp = 0; // 등 뒤는 돌아보지 않는다
    gy = clamp(gy, -1.15, 1.15);
  }
  // 눈이 먼저 가고 고개는 천천히 떼어 둥글게 따라간다
  const h = Math.min(dt, 0.05);
  a.gvy = (a.gvy || 0) + ((gy - (a.gy || 0)) * 46 - (a.gvy || 0) * 13) * h;
  a.gvp = (a.gvp || 0) + ((gp - (a.gp || 0)) * 46 - (a.gvp || 0) * 13) * h;
  a.gy = (a.gy || 0) + a.gvy * h;
  a.gp = (a.gp || 0) + a.gvp * h;
  if (faceR(a)) faceR(a).look = to && to !== x ? [gy - a.gy * 0.85, gp - a.gp * 0.8] : null; // 고개가 돌고 남은 각도는 눈이 마저 본다(models.js 의 faceOf)
}
// 예전 자세(거인 간부, 특수한 상태)의 고개를 그 눈길로 돌린다. 나머지 배우는 acting.js 가 몸과 함께 돌린다
function turnHead(x, r, q) {
  const [a, c] = x,
    head = joint(x, 'head'),
    ut = q - r.spT;
  if (!head || c.swing || a.s?.down > 0 || a.wk === 1) return;
  if (a.to) head.rotation.y *= 0.25; // 마주 선 사람이 있으면 서 있을 때의 두리번거림을 줄인다
  joint(x, 'neck')?.rotateY(a.gy * 0.35);
  head.rotateY(a.gy * 0.5);
  head.rotateX(-a.gp * 0.8 + (r.sp === x && ut > 0 ? sin(ut * 6.3) * 0.016 + sin(ut * 9.7 + 1) * 0.01 + 0.05 * Math.min(1.2, r.beat.reduce((m, t) => m + bump(q - t), 0)) : r.ls === x ? 0.04 * Math.min(1.2, r.beat.reduce((m, t, i) => m + (i ? bump(q - t - 0.4) : 0), 0)) : 0));
}
/* 거인 간부의 몸짓: 자세 위에 얹는다. 말의 마디마다 손과 고개가 따라 움직이고 무게를 천천히 옮겨 싣는다. 사람 크기의 배우는 acting.js 가 맡는다 */
const GEST = [0.5, 0.4, 1, 0.9, 0.6], // 애셔와 카르돈은 손을 아끼고 제피라와 카젠은 손이 먼저 나간다
  bump = (u) => (u > 0 ? (u / 0.24) * Math.exp(1 - u / 0.24) : 0); // 0.24초에 가장 크고 천천히 가라앉는다
function body(x, r, q, dt) {
  const [a, c] = x,
    J = a.boss ? a.boss.J : a.R.J,
    st = a.s || {};
  if (!a.boss || a.man || c.swing || st.down > 0 || st.fly || st.trick || st.over || (c.act && q > c.a - 0.2) || (st.v && st.v.lengthSq() > 0.04)) return; // 사람 모습의 간부는 제 몸짓을 스스로 한다(cast.js)
  const on = r.sp === x && q > r.spT && q < r.spT + r.spD - 0.7 ? 1 : 0,
    sw = a.boss ? sin(q * 0.5 + c.w * 1.9) * 0.014 : 0, // 영웅은 서 있는 자세가 스스로 짝다리를 짚는다(poseMove 의 idle)
    gain = a.boss ? 0.5 : GEST[c.w];
  let gL = 0,
    gR = 0;
  if (r.sp === x) r.beat.forEach((t, i) => ((i + c.w) % 2 && !a.boss && !c.hold ? (gR += bump(q - t)) : (gL += bump(q - t)))); // 간부의 오른손은 무기를 쥐고 있다. 영웅도 든 것이 있으면(hold) 왼손만 쓴다
  a.sk = (a.sk || 0) + (on - (a.sk || 0)) * (1 - Math.exp(-4 * dt));
  J.pelvis.rotateZ(sw);
  J.hipL.rotateZ(-sw);
  J.hipR.rotateZ(-sw);
  J.spine.rotateZ(-sw * 0.7);
  J.spine.rotateX(0.03 * a.sk);
  J.chest.rotateX(0.02 * a.sk + 0.012 * Math.min(1.2, gL + gR));
  for (const [X, g] of [['L', gL], ['R', gR]]) {
    const k = Math.min(1.2, g) * gain;
    if (k < 0.01) continue;
    J['sh' + X].rotateX(-0.14 * k);
    J['el' + X].rotateX(-0.5 * k);
  }
}
// 표정: 카메라가 말하는 사람에게 갈 때 그 줄의 감정을 말하는 얼굴과 듣는 얼굴에 싣는다 [감정, 말이 끝나는 때, 세기]
function mood(r, s, i) {
  const [q, , , , , F] = s.say[i],
    end = q + spanOf(s.say[i]);
  if (!F) return;
  const ls = r.sp ? r.ls : r.acts[0]; // 해설이 흐르는 동안에는 화면의 첫 배우가 듣는 얼굴을 한다
  if (F[0] && r.sp) r.sp[0].fe = [F[0], end, 1];
  if (F[1] && ls) ls[0].fe = [F[1], end, 0.8];
}
// 말하는 동안은 온전히, 말이 끝나면 천천히 풀려 옅게 남는다(같은 자리의 대화가 이어지는 동안). 고개도 감정만큼 숙이거나 든다
function mien(x, q, dt) {
  const [a, c] = x,
    f = a.fe,
    R = faceR(a);
  if (!R) return;
  R.feel = f ? feel((a.ff ??= {}), f[0], f[2] * (1 - 0.6 * clamp((q - f[1]) / 1.6, 0, 1)), c.w) : null;
  a.nod += ((f ? a.ff.nod : 0) - a.nod) * (1 - Math.exp(-4 * dt));
}
function film(eye, dt) {
  const r = run,
    ov = $('tale').classList;
  G.me.root.visible = G.me.scarf.visible = false;
  G.dof = G.rimAt = null;
  if (S.mode === 'play') S.iv = Math.max(S.iv || 0, 0.4); // 보는 동안에는 맞지 않는다
  const s0 = r.shots[Math.max(0, r.i)],
    view = (s, e) => {
      // 장면표가 정해 둔 컷(소품이나 손을 크게): 그동안에는 얼굴 컷 대신 이 카메라를 쓴다 [초, 길이, 눈 처음, 눈 끝, 보는 곳 처음, 보는 곳 끝, 화각, 비추는 빛(기본 0.3)]
      const cut = r.acts && s.cuts?.find(([t, l]) => r.t >= t && r.t < t + l);
      if (cut) {
        const [t, l, p0, p1, q0, q1, f = 30, k = 0.3] = cut,
          u = CALM ? 0.5 : (r.t - t) / l;
        eye.position.lerpVectors(p0, p1 || p0, u * u * (3 - 2 * u));
        if (!CALM) eye.position.add(_p.set(sin(G.clock * 1.1) * 0.004, sin(G.clock * 1.7 + 1) * 0.0035, 0));
        eye.lookAt((G.taleQ = _q.lerpVectors(q0, q1 || q0, u * u * (3 - 2 * u))));
        eye.fov = fit(f);
        G.dof = eye.position.distanceTo(_q) < 8 ? [eye.position.distanceTo(_q), 0.016, 0.12] : null; // 먼 곳을 보는 컷은 흐리지 않는다
        flash(_k.subVectors(eye.position, _q).setY(0).normalize().applyAxisAngle(UP, 0.9).multiplyScalar(1.3).add(_q).setY(_q.y + 0.5), 0xffe2c4, k);
        SURF.uNear.value = 0; // 손과 물건이 카메라에 가까워도 비우지 않는다
        r.cut = true;
        return;
      }
      if (r.cut) (r.cut = false), (SURF.uNear.value = r.was.near);
      const [a, b, c, d, fov] = s.cam || r.shots.find((q) => q.cam).cam;
      eye.position.lerpVectors(a, b, e);
      const k = CALM ? 0 : G.shake * G.shake * 0.25;
      eye.position.add(_p.set(rv() * k, rv() * k, rv() * k));
      _q.lerpVectors(c, d, e);
      if (r.t >= s.aim && r.acts?.[0]) _q.lerp(_k.copy(r.acts[0][0].s.p), clamp((r.t - s.aim) * 3, 0, 1));
      eye.lookAt((G.taleQ = _q));
      // 얼굴을 비추는 영화 조명: 보는 쪽에서 비스듬히. 얼굴을 잡을 때는 close 가 켠다(빛은 가장 센 것 하나만 남아서, 둘을 켜면 얼굴 빛이 진다)
      const face = r.sp && r.t < r.spE && s.cu !== false && !(r.t >= s.aim) && r.t >= (s.open ?? OPEN);
      _k.copy(eye.position).sub(_q);
      if (!face && r.acts?.length && s.set !== 'burn' && _k.length() < 8) flash(_k.setY(0).normalize().applyAxisAngle(UP, 0.7).multiplyScalar(2.2).add(_q).setY(_q.y + 0.2), G.room?.face ?? 0xffe8d0, 0.32);
      eye.fov = fit(fov || 46);
      if (r.acts?.length && _k.length() < 14) G.dof = [eye.position.distanceTo(_q), 0.0055, 1.2]; // 넓게 찍을 때도 먼 배경은 조금 흐린다
      if (face) close(eye, r, s, e);
    };
  if (r.clock) r.wait = -r.clock();
  if (!r.cast || r.wait > 0) {
    // 배우와 도시가 준비될 때까지 어둡게 둔다
    if (r.cast) r.wait -= dt;
    G.viewH = s0.h;
    if (r.i < 0 && r.set !== s0.set) stage((r.set = s0.set));
    return view(s0, 0);
  }
  r.t += dt;
  if (r.i < 0 || r.t > s0.t) {
    if (++r.i >= r.shots.length) return stopTale(false);
    r.t = 0;
    trapeze.u = null;
    r.fx = r.say = r.cue = 0;
    r.sp = r.ls = null;
    r.beat = [];
    const s = r.shots[r.i];
    s.shards = null;
    if (r.set !== s.set) stage((r.set = s.set));
    house(!s.empty);
    dress(s.props);
    for (const a of r.cast.values()) a && strikeSet(a);
    r.acts = (s.cast || []).map((c) => {
      const a = r.cast.get(castKey(s, c));
      if (a?.s) Object.assign(a.s, newState(), { swing: false });
      if (a) (a.gy = a.gp = a.gvy = a.gvp = a.nod = 0), (a.fe = a.to = null);
      return a && [a, c, c.p.clone()];
    }).filter(Boolean);
    rehearse(r, s);
    for (let i = 0; i < 20; i++) for (const x of r.acts) gaze(x, r, 0, 0.05), (x[0].R || i > 16) && act(x, r, 0, 0.05); // 앞 장면의 자세와 옷자락을 지우고, 보던 곳을 보며 시작한다
    for (const x of r.acts) x[2].copy(x[1].p);
    talk(null, '');
    $('role').classList.toggle('on', false);
    if (s.role) {
      $('role').children[0].innerHTML = lettering(s.role[0]);
      $('role').children[1].textContent = s.role[1];
    }
  }
  const s = r.shots[r.i];
  if (r.clock) {
    // 늦게 들어온 사람도, 시계가 다시 맞춰진 사람도 모두와 같은 데를 본다. 벌써 끝난 말은 띄우지 않는다
    r.t = r.clock();
    while (r.say < s.say.length && r.t > s.say[r.say][0] + spanOf(s.say[r.say])) r.cue = Math.max(r.cue, ++r.say);
  }
  const q = r.t,
    e = CALM ? 0.5 : clamp(q / s.t, 0, 1);
  G.viewH = s.h;
  if (!r.clock) {
    T.rain = s.rain || 0;
    T.wet = s.rain ? 1 : 0.25;
    T.cloud = s.rain ? 0.6 : 0.2;
    T.fog = s.fog ?? r.was.fog;
  }
  while (s.fx && r.fx < s.fx.length && q >= s.fx[r.fx][0]) s.fx[r.fx++][1](s, r);
  s.each?.(s, q, dt, r);
  if (s.set === 'burn' && (r.gawk = (r.gawk || 0) - dt) < 0) (r.gawk = 1), onlook();
  while (s.say && r.say < s.say.length && q >= s.say[r.say][0]) {
    const [t0, w, text] = s.say[r.say],
      D = spanOf(s.say[r.say++]),
      nx = s.say[r.say];
    talk(w, text, Math.min((nx ? nx[0] - (nx[1] !== w ? LEAD : 0) : s.t - 0.35) - t0, D + 0.35)); // 다 읽을 만큼만 띄운다. 말이 없는 동안은 자막도 없다
    const who = find(r, w);
    if (who && faceR(who[0])) faceR(who[0]).say = [text, D]; // 말하는 배우의 얼굴이 읽는 값(models.js 의 faceOf). 카메라는 먼저 가도 입은 자막과 함께 뗀다
  }
  while (s.say && r.cue < s.say.length && q >= s.say[r.cue][0] - (r.cue && s.say[r.cue][1] !== s.say[r.cue - 1][1] ? LEAD : 0)) cue(r, s, r.cue), mood(r, s, r.cue++); // 카메라는 말보다 한 박자 먼저 간다. 표정도 입을 떼기 전에 잡힌다
  for (const [w, a] of r.cast) {
    if (!a) continue;
    const on = r.acts.find((x) => x[0] === a);
    (a.boss || a.R).root.visible = !!on && q >= (on[1].a0 || 0);
    if (a.R) a.R.scarf.visible = a.R.root.visible && !!a.R.ch.ribbon;
    if (on) gaze(on, r, q, dt), mien(on, q, dt), act(on, r, q, dt);
  }
  for (const x of r.acts) settle(x[0], dt);
  G.me.root.visible = !!s.me;
  G.me.scarf.visible = !!s.me && !!G.me.ch.ribbon;
  view(s, e * e * (3 - 2 * e));
  ov.toggle('dark', !!s.black || q < 0.18 || q > s.t - 0.3);
  ov.toggle('end', !!s.end);
  $('role').classList.toggle('on', !!s.role && q > 0.5 && q < s.t - 0.4 && (!!s.black || q < 4));
  $('role').classList.toggle('mid', !!s.black);
  $('five').querySelectorAll?.('div').forEach((x, i) => x.classList.toggle('on', !!s.five && q > 0.4 + i * 0.4));
}
// 배우 한 명을 한 프레임 움직인다
function act(x, r, q, dt) {
  const [a, c, at] = x,
    v = _v;
  if (a.A) {
    // 미리 훑어 둔 길(acting.js)
    const y = where(a.A, q + 0.02, v);
    a.yaw = (where(a.A, q - 0.02, at) + y) / 2;
    v.sub(at).multiplyScalar(25);
    where(a.A, q, at);
  } else {
    const g = q >= (c.a0 || 0) && c.go ? c.go(q) : [0, 0];
    at.addScaledVector(v.set(g[0], g[2] || 0, g[1]), dt);
  }
  const over = (free) => {
    turnHead(x, r, q);
    body(x, r, q, dt);
    if (a.A) perform(a, q, dt, { gy: a.gy, gp: a.gp, nod: a.nod, to: a.to, say: +(r.sp === x && q > r.spT && q < r.spT + r.spD - 0.5), listen: (a.ls = lerp(a.ls || 0, +(r.ls === x && !!r.sp), Math.min(1, dt * 3))), free });
    else if (!c.swing) joint(x, 'head')?.rotateX(a.nod);
    c.f?.(a, q);
  };
  if (a.boss) {
    const k = (c.w > 9 && c.w < 20 && BOSS[c.w - 10]) || { tall: 1.9 },
      L = a.man && r.shots[r.i]?.say?.findLast((x) => x[0] <= q); // 사람 모습은 제 대사 동안 입과 손이 움직인다
    a.boss.pose({ p: at, yaw: a.yaw ?? c.y, sp: (v.length() * k.tall) / 1.9, act: c.act && q > c.a ? c.act : null, at: q - (c.a || 0), w: c.wt || 1, down: c.down || 0, air: 0, hurt: c.hurt || 0, say: !!L && L[1] === c.w && q < L[0] + spanOf(L) }, dt); // down 무릎 꿇음, hurt 부서진 정도
    if (a.man && HUNG(c)) {
      const u = c.swing ? sin(q * 1.75) * 0.75 : 0.03 * sin(q * 1.1); // 아래 영웅의 그네와 같은 흔들림. 막대는 줄 끝(4.7m)에 있다
      if (c.swing) (trapeze.u = -u), v.set(at.x, 13.2 - Math.cos(u) * 4.7, at.z + sin(u) * 4.7);
      hangOn(a, c, c.swing ? v : at, u, c.swing ? Math.cos(q * 1.75) * 1.3 : 0, q);
    } else over(c.f || (c.act && q > c.a - 0.3 && q < c.a + (c.wt || 1) * 3) ? 0 : 1);
    return;
  }
  const { R, s } = a;
  s.p.copy(at);
  if (c.swing) {
    // 공중그네: 꼭대기에 맨 줄 끝에서 앞뒤로 흔들린다
    const u = sin(q * 1.75) * 0.75;
    trapeze.u = -u;
    s.p.set(at.x, 13.2 - Math.cos(u) * 5.62, at.z + sin(u) * 5.62);
    Object.assign(s, { ground: false, swing: true, air: 1 });
    for (const [rp, x] of [[s.rope, -0.3], [s.rope2, 0.3]]) Object.assign(rp, { on: true, hand: x < 0 ? 'R' : 'L', L: 1, t: 9, tension: 1 }), rp.a.set(at.x + x, 13.2 - Math.cos(u) * 4.7, at.z + sin(u) * 4.7);
    v.set(0, 0, Math.cos(q * 1.75) * 7);
  } else {
    s.p.y += HH;
    s.ground = true;
  }
  s.v.copy(v);
  s.yaw = a.yaw ?? c.y;
  s.land = 0;
  if (c.s) Object.assign(s, { down: 0, flin: 0 }, c.s(q));
  R.root.position.copy(s.p);
  if (R.in) R.in.idle = Math.min(R.in.idle, 3.4); // 서 있을 때의 버릇(가면을 짚고, 기지개를 켜는)은 대화 한가운데에 나오면 안 된다
  pose(R, dt);
  over(c.f || c.swing || s.ground === false || s.down > 0 || s.flin > 0 || s.roll > 0 || s.atk || s.cast || s.tug || s.trick || s.fly || s.charge > 0 || s.dash > 0 || s.hook?.on ? 0 : 1); // 옛 몸짓과 특수한 상태에서는 게임의 자세 그대로
  updateRope(R, dt);
  updateScarf(R, dt);
  if (q > 0) updateFx(R, dt);
}
export const sceneName = (n) => (n === 'open' ? '서막. 아홉 시' : n[0] === 'h' ? CHARS[n[4]].name : BOSS[n[1]].ko);
// 다시 볼 수 있는 장면: 서막과 영웅의 과거, 쓰러뜨린 간부까지
export const seen = (n, won) => ALL || n[0] !== 'c' || +n[1] < won;
export const part = () => PART[Math.max(0, partOf(Math.min(9, next())))];
export { manRig, shipOn }; // 점검과 촬영에서 쓴다
export { SCENE, talkT } from './scenes.js';
