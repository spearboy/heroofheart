// 이야기 연출: 배우와 서커스 터로 찍는 짧은 장면, 싸움 중 대사, 찢긴 문서. 글의 정본은 story.js
import { $, CALM, G, HH, PI, S, UP, V, cam, clamp, keys, sin } from './core.js';
import { BOSS, bossRig } from './boss.js';
import { CHARS, makeRig } from './rig.js';
import { loadModel } from './models.js';
import { circus, trapeze } from './circus.js';
import { CLUE, PART, partOf } from './story.js';
import { K, bend, emit, fire, flash, line, ring, rv, smokeUp, surface } from './fx.js';
import { shock } from './impact.js';
import { pose, updateRope, updateScarf } from './motion.js';
import { updateFx } from './heroFx.js';
import { TRICKS } from './moves.js';
import { newState } from './net.js';
import { streamStatics } from './physics.js';
import { streamCity } from './city.js';
import { lettering } from './letters.js';
import { initAudio, sfx } from './audio.js';
import { me } from './stats.js';
import { fit } from './view.js';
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
  nameOf = (w) => (w == null ? '' : typeof w === 'string' ? w : w > 9 ? BOSS[w - 10].ko : CHARS[w].name),
  tint = (w) => typeof w === 'string' ? '#e6cfa0' : hex(w > 9 ? BOSS[w - 10].c : CHARS[w].col[4]);
let sayT = 0;
export function talk(w, t, sec = 4.2) {
  const e = $('say');
  e.children[0].textContent = nameOf(w);
  e.children[1].textContent = t;
  if (w != null) e.style.setProperty('--c', tint(w));
  e.classList.toggle('who', w != null);
  e.classList.toggle('on', !!t);
  sayT = sec;
}
const EDGE = [0, 35, 65, 100].map((y, k) => Array.from({ length: 17 }, (_, i) => [(i / 16) * 100, y + (y % 100 ? sin(i * 2.3 + k * 5) * 1.5 + sin(i * 5.1 + k) * 0.9 : 0)]));
const clip = (i) => `polygon(${[...EDGE[i], ...[...EDGE[i + 1]].reverse()].map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join()})`;
// n 조각까지 맞춘 문서. 조각마다 같은 종이를 찢긴 모양으로 오려 겹친다
export function docHtml(k, n) {
  const [title, rows, stamp] = CLUE[k].doc,
    body = `<h4>${title}</h4>${rows.map(([a, b, hot]) => `<p>${a ? `<span>${a}</span>` : ''}<b${hot ? ' class="hot"' : ''}>${b}</b></p>`).join('')}<em>${stamp}</em>`;
  return `<div class="doc${n > 2 ? ' full' : ''}">${[0, 1, 2].map((i) => `<div class="${i < n ? (i === n - 1 ? 'new' : '') : 'gap'}" style="clip-path:${clip(i)}"${i < n ? '' : ' aria-hidden="true"'}>${i < n ? body : ''}</div>`).join('')}</div>`;
}
let docT = 0;
export function showDoc(k, n) {
  $('doc').innerHTML = `${docHtml(k, n)}<div class="fact"><small>단서 ${n}/3</small><b>${CLUE[k].q[n - 1][2]}</b>${n > 2 ? `<strong>${CLUE[k].lead}</strong><small>기지에서 ${BOSS[k].ko} 레이드가 열렸습니다</small>` : ''}</div>`;
  $('doc').classList.toggle('on', true);
  docT = n > 2 ? 11 : 6.5;
}
// 매 프레임: 대사와 문서를 제때 치운다
export function updateTale(dt) {
  if (sayT > 0 && (sayT -= dt) <= 0) $('say').classList.toggle('on', false);
  if (docT > 0 && (docT -= dt) <= 0) $('doc').classList.toggle('on', false);
}

/* ───── 장면표 ─────
   C 천막 가운데 기준(정문 +z 12, 뒷문 -z -12), F 시작 옥상 기준(천막 쪽이 -z). cam [처음 자리, 끝 자리, 처음 보는 곳, 끝 보는 곳, 화각]
   cast 배우 { w 0~4 영웅, 10~19 간부, p 자리, y 향, go 걷는 속도 [x, z], s 상태 값, act 간부 몸짓, a t 초부터, f(배우, t) 매 프레임 }
   aim 이 초부터 카메라가 첫 배우를 좇는다
   say [초, 말하는 사람, 글], fx [초, 함수], role 인물 소개 [이름, 설명] */
const C = (x, y, z) => V(x, y, z - 44), // circus.js 의 LOT 자리
  F = (x, y, z) => V(11.5 + x, 32 + y, -9 + z),
  N = null;
const bolt = (p) => {
  let a = p.clone().add(V(rv() * 3, 26, rv() * 3));
  for (let i = 1; i <= 7; i++) {
    const b = i < 7 ? a.clone().lerp(p, 1 / (8 - i)).add(V(rv() * 1.6, 0, rv() * 1.6)) : p;
    line(a, b, 0.16, 0xbfe0ff, 0.22);
    a = b;
  }
  flash(p, 0x9fcfff, 5);
  T.flash = 1;
  sfx('zap', null, 1.2);
};
const blast = () => {
  circus('burn');
  for (const [x, y, z] of [[0, 4, 0], [-6, 3, 4], [6, 3, 3], [2, 9, -3], [0, 3, 9]]) {
    fire(C(x, y, z), 60, 11, 1.8, 13);
    smokeUp(C(x, y + 2, z), 14, 0x221c20, 3);
  }
  flash(C(0, 6, 0), 0xffa040, 12);
  flash(C(0, 4, 12), 0xff7020, 8);
  surface(K.shell, C(0, 5, 0), { size: 17, c: 0xffb070, life: 0.7 });
  for (let i = 0; i < 3; i++) ring(C(0, 0.6 + i, 0), V(0, 1, 0), 24 + i * 12, 1 + i * 0.3, i ? 0xff8a40 : 0xffffff);
  bend(C(0, 5, 0), 40, 2, 1);
  shock(C(0, 0.1, 10), V(0, 1, 0), 1.8);
  sfx('bigboom', null, 1.8);
  sfx('collapse', null, 1.2);
  G.shake = 1.5;
};
const souls = (n, y0 = 0.5) => {
  for (let i = 0; i < n; i++) emit(C(rv() * 20, y0 + Math.random() * 3, rv() * 20), V(rv() * 0.5, 2 + Math.random() * 3, rv() * 0.5), { c: i % 3 ? 0xffd9a0 : 0xffffff, size: 0.22, life: 4.5, add: 1, drag: 0.2, a: 1 });
};
// 등 뒤를 치는 아자르: 서막과 배신에서 다른 쪽에서 찍는다
const strike = (cam, t, say) => ({
  t,
  set: 'lit',
  h: 21,
  cam,
  say,
  cast: [
    { w: 0, p: C(1.2, 0.14, 15.2), y: PI, s: (q) => (q > t - 1 ? { down: 3 } : {}) },
    { w: 16, p: C(3.4, 0.14, 21), y: PI + 0.4, go: (q) => (q < t - 2.4 ? [-0.95 * (4.2 / (t - 2.4)) * 0.4, -4.2 / (t - 2.4)] : [0, 0]), act: 'sweep', a: t - 1.75, wt: 0.75 },
  ],
  fx: [
    [t - 1.05, () => (flash(C(1.2, 1.2, 15.6), 0xffffff, 2.2), sfx('punchhard'), (G.shake = 0.5))],
    [t - 0.55, () => sfx('faint')],
  ],
});
const pair = (o, a, b) => ({ ...o, cast: [a, b, ...(o.cast || [])] });
const card = (i, end) => ({ t: 3.6, set: 'ruin', h: 22, black: true, role: [PART[i][0], end ? `${i + 1}장 끝` : `${i + 1}장. ${PART[i][3]}`] });
// 옥상 끝에서 천막 터를 내려다본다. 처음에는 도시의 하늘을 보다가 아래로 내려간다. u 0 이면 처음부터 아래
const EDGE0 = F(-6.5, 0, -4.5),
  down = (u) => [F(-3.3, 3.7, -0.5), F(-4, 3.2, -1.5), F(-9.5, u ? 0 : -15, -30), F(-10, -17, -28), 50];
// 다섯이 선 자리
const five = (z, o = {}) => [0, 1, 2, 3, 4].map((i) => ({ w: i, p: C([0, 3, -3, 1.6, -1.6][i], 0.14, z + [0, -0.5, -0.5, 0.3, 0.3][i]), y: 0, ...o[i] }));
export const SCENE = {
  open: [
    { t: 7, set: 'lit', h: 20.7, cam: down(1), say: [[0.8, N, '이 도시의 밤에는 주인이 있었다.'], [4, N, '마피아 조직, 헬.']], cast: [{ w: 19, p: EDGE0, y: PI }] },
    pair({ t: 9.6, set: 'lit', h: 20.7, cam: [F(1.9, 1.75, 0.2), F(1.6, 1.7, -0.3), F(-1.9, 1.35, 1.4), F(-1.9, 1.35, 1.4), 38], say: [[0.5, 19, '가시회 구역에 빈 창고가 하나 있다. 아홉 시에 태워라.'], [4.6, 0, '사람은 없습니까.'], [6.8, 19, '빈 창고라고 하지 않았나.']], role: ['애셔', '헬의 넘버 2'] }, { w: 19, p: F(-2.7, 0, 0.9), y: 1.2 }, { w: 0, p: F(-1, 0, 1.6), y: -1.95 }),
    { t: 6.6, set: 'lit', h: 20.9, cam: [C(1.7, 1.9, 27), C(1.5, 2.4, 24), C(0, 3.4, 10), C(0, 5, 8), 46], say: [[1.2, N, '그러나 지도에 찍힌 곳은 창고가 아니었다.']], cast: [{ w: 0, p: C(0.4, 0.14, 24), y: PI, go: () => [0, -1.35] }] },
    { t: 6, set: 'lit', h: 20.9, aim: 0, cam: [C(3.6, 9.4, 2.6), C(4.2, 8.6, 3.4), C(0, 6.6, 0), C(0, 6.6, 0), 52], say: [[0.8, N, '달무리 서커스. 그날 밤 관객은 이백 명이 넘었다.']], cast: [{ w: 2, p: C(0, 8.5, 0), y: 0, swing: 1 }] },
    strike([C(-1.4, 1.75, 12.6), C(-1, 1.6, 12.9), C(1.9, 1.35, 16.6), C(1.6, 1.2, 16), 42], 7.4, [[0.5, 0, '작전은 중지다. 안에 아이들이 있어.'], [3.8, 16, '보스는 그 말을 할 줄 아셨습니다.']]),
    { t: 5.6, set: 'lit', h: 21, cam: [C(15, 5, 27), C(16.5, 7.5, 29), C(0, 6, 2), C(0, 8, 2), 52], say: [[0.5, N, '밤 아홉 시.']], fx: [[2, blast]] },
    { t: 7.4, set: 'burn', h: 21, cam: [C(3.4, 0.5, 6.4), C(2.6, 0.9, 5.6), C(0, 0.6, 1.6), C(0, 1.3, 1.6), 44], say: [[0.6, N, '애셔는 불 속에 던져졌다.'], [4, N, '불은 애셔를 태우지 못했다.']], cast: [{ w: 0, p: C(0, 0.14, 1.6), y: 0.5, s: (q) => (q < 3 ? { down: 3 } : { hp: 30 }) }], fx: [[3.1, () => (fire(C(0, 0.4, 1.6), 22, 4, 1.1, 7), flash(C(0, 1.2, 2), 0xff7a2a, 2.4), sfx('fire'), sfx('heart'))], [4.4, () => sfx('heart')], [5.4, () => sfx('heart')]] },
    { t: 7.6, set: 'ruin', h: 23, black: true, five: true, say: [[0.6, N, '그날 밤 모든 것을 잃은 사람은 하나가 아니었다.'], [4, N, '다섯 사람이 같은 이름을 쫓기 시작했다. 헬.']] },
    { t: 3.4, set: 'ruin', h: 18.45, me: true, end: true, cam: [F(9, 3.4, -10), F(5.4, 1.9, -6.6), F(0, 1.1, 0), F(0, 1.1, 0), 46] },
  ],
  hero0: [
    { t: 6, set: 'ruin', h: 22, rain: 0.7, cam: [C(3.2, 1.2, 8), C(2.6, 1.5, 7), C(0, 1.3, 2), C(0, 1.4, 2), 44], say: [[0.8, N, '헬은 애셔를 죽은 사람으로 적었다.']], cast: [{ w: 0, p: C(0, 0.14, 2), y: 0.35 }] },
    { t: 7.6, set: 'ruin', h: 22, rain: 0.7, cam: down(0), say: [[0.6, N, '가방을 들고 간 손은 아직도 뜨겁다.'], [4, 0, '이 불은 헬에게 돌려준다.']], cast: [{ w: 0, p: EDGE0, y: PI }] },
  ],
  hero1: [
    { t: 6.6, set: 'ruin', h: 23.4, rain: 0.9, cam: [C(-4, 1.1, 10), C(-3.2, 1.4, 9), C(0.4, 1.2, 4), C(0, 1.3, 3), 46], say: [[0.8, N, '사건을 맡은 형사는 카르돈이었다. 증거는 모두 헬을 가리켰다.']], cast: [{ w: 1, p: C(0.6, 0.14, 6), y: PI + 0.1, go: () => [0, -0.9] }] },
    pair({ t: 9, set: 'ruin', h: 22, rain: 0.5, cam: [F(1.7, 1.7, -0.6), F(1.5, 1.7, -0.9), F(-1.9, 1.35, 1.2), F(-1.9, 1.35, 1.2), 40], say: [[0.5, 1, '범인은 헬입니다. 증거도 있습니다.'], [3.4, 17, '가스 사고였네. 수사는 끝났어.'], [6.2, N, '경찰은 이미 헬의 것이었다.']], role: ['카이론', '경찰청장'] }, { w: 17, p: F(-2.8, 0, 0.8), y: 1.25 }, { w: 1, p: F(-0.9, 0, 1.6), y: -1.9 }),
    { t: 6.6, set: 'ruin', h: 22, aim: 0, cam: [F(-5.4, 1.2, 4.4), F(-6, 2.6, 5), F(-2, 1.2, 0.6), F(-2, 1.2, 0.6), 50], say: [[0.5, N, '배지를 버린 밤, 압수 창고의 문이 열렸다.']], cast: [{ w: 1, p: F(-2, 0, 0.6), y: PI, s: (q) => (q > 2.4 ? { fly: true, ground: false, ap: -0.5 } : {}), go: (q) => (q > 2.4 ? [0, -(q - 2.4) * 1.6, (q - 2.4) * 2.2] : [0, 0]) }], fx: [[2.4, () => (sfx('ignite', null, 1.3), smokeUp(F(-2, 0.2, 0.6), 10, 0x8a8480, 1.6), (G.shake = 0.4))]] },
  ],
  hero2: [
    { t: 6.4, set: 'lit', h: 20.9, aim: 0, cam: [C(-3.6, 7, 2.6), C(-3.2, 7.8, 3.2), C(0, 8, 0), C(0, 8, 0), 46], say: [[0.7, N, '천막은 집이었고, 단원들은 가족이었다.']], cast: [{ w: 2, p: C(0, 8.5, 0), y: 0, swing: 1 }] },
    { t: 5.8, set: 'lit', h: 21, aim: 1.8, cam: [C(9, 4, 26), C(10, 5, 28), C(0, 7, 6), C(2, 5, 12), 46], say: [[0.4, N, '폭발은 가장 높은 곳에 있던 한 사람만 밖으로 던졌다.']], fx: [[1.7, blast]], cast: [{ w: 2, p: C(0, 9, 6), y: 0, a0: 1.75, go: (q) => [1.4, 5.4, 7.5 - (q - 1.75) * 7.2], s: (q) => ({ ground: false, air: 1, trick: { ...TRICKS.KeyX, t: ((q - 1.75) * 0.7) % TRICKS.KeyX.dur } }) }] },
    { t: 7.4, set: 'ruin', h: 5.2, cam: [C(2.6, 0.8, 16.4), C(2.1, 1, 15.8), C(0, 0.9, 12.6), C(0, 1, 12.6), 42], say: [[0.6, N, '남은 것은 불탄 천막과 동료의 가면뿐이었다.'], [4.2, 2, '공연은 아직 끝나지 않았어.']], cast: [{ w: 2, p: C(0, 0.14, 12.8), y: 0.7 }] },
  ],
  hero3: [
    pair({ t: 8.4, set: 'lit', h: 20.5, cam: [C(-2.4, 1.6, -17.4), C(-2, 1.6, -17), C(0.8, 1.2, -14.2), C(0.8, 1.2, -14.2), 42], say: [[0.5, 12, '빈 창고야. 선만 이으면 된다.'], [3.6, 3, '사람은 없는 거죠?'], [5.8, 12, '없다니까.']], role: ['카젠', '헬의 배선공'] }, { w: 12, p: C(1.7, 0.14, -14), y: PI + 0.9 }, { w: 3, p: C(0, 0.14, -14.6), y: 0.9 }),
    { t: 7, set: 'ruin', h: 2, rain: 0.9, cam: [F(0.4, 0.9, 4), F(0.1, 1.1, 3.2), F(-2, 1, 0.4), F(-2, 1, 0.4), 42], say: [[0.5, N, '헬은 카젠을 범인으로 넘겼다. 사형은 재판보다 빨랐다.']], cast: [{ w: 3, p: F(-2, 0, 0.4), y: 0.6, s: (q) => (q > 4 ? { flin: 0.3 } : {}) }], fx: [4, 4.5, 5.2, 5.6, 6.2].map((q) => [q, () => bolt(F(-2, 1.2, 0.4))]) },
    { t: 7, set: 'ruin', h: 2.4, rain: 0.4, cam: [F(-0.2, 1.5, 2.6), F(-0.5, 1.6, 2.2), F(-2, 1.45, 0.4), F(-2, 1.5, 0.4), 36], say: [[0.5, N, '전기는 카젠을 죽이지 못했다.'], [3.4, 3, '이번에는 어느 선을 이을지 내가 고른다.']], cast: [{ w: 3, p: F(-2, 0, 0.4), y: 0.6, s: () => ({ over: 1 }) }] },
  ],
  hero4: [
    { t: 7, set: 'lit', h: 20.8, cam: [F(-0.4, 1.5, -1.4), F(-0.8, 1.6, -1), F(-2.2, 1.6, 1), F(-2.2, 1.7, 1), 40], say: [[0.6, N, '그날 밤 셀레인은 별을 보고 있었다. 가족 셋은 서커스를 보러 갔다.']], cast: [{ w: 4, p: F(-2.2, 0, 1), y: PI - 0.5 }] },
    { t: 6, set: 'lit', h: 21, cam: down(0), say: [[0.4, N, '별이 떨어지는 줄 알았다.']], cast: [{ w: 4, p: EDGE0, y: PI, s: (q) => (q > 2.1 && q < 2.7 ? { flin: 0.4 } : {}) }], fx: [[2, blast]] },
    { t: 7.4, set: 'ruin', h: 5.4, cam: [C(-2.6, 1, 16.6), C(-2.1, 1.2, 16), C(0, 1.1, 12.8), C(0, 1.2, 12.8), 42], say: [[0.6, N, '별은 떨어지지 않았다. 누군가 깨운 것이다.'], [4, 4, '끝까지 볼게요. 누가 그랬는지.']], cast: [{ w: 4, p: C(0, 0.14, 12.8), y: -0.7 }] },
  ],
  c0: [
    pair({ t: 9.4, set: 'lit', h: 19.6, cam: [C(-3, 1.5, -18), C(-2.4, 1.6, -17.2), C(0.7, 1.3, -14), C(0.7, 1.3, -14), 42], say: [[0.5, N, '공연 열흘 전. 폭약은 얼음 상자가 되어 천막 밑으로 들어갔다.'], [4.6, 10, '받는 사람은 몇이나 되나.'], [6.9, 11, '이백열두 명.']] }, { w: 10, p: C(1.8, 0.14, -13.8), y: PI + 1 }, { w: 11, p: C(-0.3, 0.14, -14.4), y: 1 }),
  ],
  c1: [
    { t: 8.4, set: 'lit', h: 20, cam: [C(3.4, 1.4, 4.6), C(2.8, 1.5, 4), C(0, 1.4, 0), C(0, 1.45, 0), 42], say: [[0.5, N, '폭발 하루 전, 모르텐은 객석을 세고 있었다.'], [4.4, 11, '이백열두. 종이가 모자라겠군.']], cast: [{ w: 11, p: C(0, 0.14, 0), y: 0.7, act: 'point', a: 1.6, wt: 1.2 }] },
  ],
  c2: [
    pair({ t: 7.4, set: 'lit', h: 20.4, cam: [C(2.9, 1.7, 4.4), C(2.6, 1.6, 4), C(0, 1.4, 0), C(0, 1.4, 0), 42], say: [[0.5, 12, '아홉 시 정각입니다.'], [3.2, 19, '객석이 가득 찼을 때 울려라.']] }, { w: 12, p: C(-1, 0.14, 0), y: 1.3 }, { w: 19, p: C(0.9, 0.14, -0.2), y: -1.2 }),
    pair({ t: 7, set: 'ruin', h: 22.5, rain: 0.8, cam: [F(-0.6, 1.8, 4.4), F(-0.9, 1.8, 3.8), F(-2.6, 1.2, 0), F(-2.6, 1.2, 0), 44], say: [[1.4, 3, '빈 창고라고 들었습니다.'], [4.2, 0, '나도 그랬다.']] }, { w: 0, p: F(-3.1, 0, -0.4), y: PI }, { w: 3, p: F(-1.3, 0, 2.2), y: PI + 0.5, go: (q) => (q < 1.1 ? [-0.5, -1.2] : [0, 0]) }),
    pair({ t: 11.6, set: 'ruin', h: 22.5, rain: 0.8, cam: [F(-5, 1.6, -1.8), F(-4.6, 1.6, -1.6), F(-2.4, 1.35, 0.4), F(-2.4, 1.35, 0.4), 38], say: [[0.4, 3, '헬을 무너뜨릴 거라면, 저도 데려가 주십시오.'], [4, 0, '천막에서 살아남은 사람이 있다.'], [7, 0, '우리가 한 일은 아직 말하지 마라. 내 입으로 말하겠다.']] }, { w: 0, p: F(-3.1, 0, -0.4), y: 0.7 }, { w: 3, p: F(-1.8, 0, 0.9), y: PI + 0.7 }),
    card(0, 1),
    card(1),
  ],
  c3: [
    { t: 9, set: 'lit', h: 20.8, cam: [C(2.4, 1.3, 18.4), C(1.9, 1.4, 17.6), C(0, 1.5, 13.6), C(0, 1.5, 13.6), 42], say: [[0.5, 13, '신사 숙녀 여러분. 오늘 밤은 아무도 나가실 수 없습니다.'], [5.2, N, '자물쇠 잠기는 소리는 박수에 묻혔다.']], cast: [{ w: 13, p: C(0, 0.14, 13.6), y: 0.5, act: 'raise', a: 1, wt: 1.4 }], fx: [[4.9, () => sfx('clank', null, 1.6)]] },
  ],
  c4: [
    pair({ t: 9.4, set: 'ruin', h: 1.5, rain: 0.9, cam: [F(0.7, 1.5, 3.4), F(0.4, 1.5, 2.8), F(-2, 1.2, 0.2), F(-2, 1.2, 0.2), 42], say: [[0.5, 14, '마지막으로 할 말은.'], [3, 3, '재판은 언제 합니까.'], [6, 14, '이레 뒤다.']], fx: [[2.6, () => (T.flash = 1)], [8.7, () => bolt(F(-1.3, 1.2, 0.6))]] }, { w: 14, p: F(-3, 0, -0.4), y: 1.1 }, { w: 3, p: F(-1.3, 0, 0.6), y: -2 }),
  ],
  c5: [
    pair({ t: 10, set: 'lit', h: 20, cam: [F(1.7, 1.7, -0.4), F(1.4, 1.7, -0.7), F(-1.9, 1.35, 1.2), F(-1.9, 1.35, 1.2), 40], say: [[0.5, 15, '갇힌 내 사람 마흔 명은 어떻게 되지.'], [3.8, 19, '아무도 모르게 된다.'], [6.8, 15, '그럼 됐어.']] }, { w: 19, p: F(-2.8, 0, 0.8), y: 1.25 }, { w: 15, p: F(-0.9, 0, 1.6), y: -1.9 }),
    { t: 8.4, set: 'ruin', h: 22, rain: 0.7, cam: [C(3.4, 1.5, 9.6), C(2.9, 1.6, 9), C(-0.4, 1.3, 5), C(-0.4, 1.3, 5), 42], say: [[0.5, 1, '구역 싸움이 아닙니다. 이건 살인입니다.'], [4.4, 2, '그럼 범인만 찾으면 되겠네.']], cast: [{ w: 1, p: C(1, 0.14, 5), y: -0.9 }, { w: 2, p: C(-1.2, 0.14, 5.4), y: 1.2 }, { w: 4, p: C(-0.9, 0.14, 3.6), y: 0.5 }] },
    { t: 9, set: 'ruin', h: 22, rain: 0.7, cam: [C(0, 2.4, 13), C(0, 1.9, 10.6), C(0, 1.2, 4), C(0, 1.4, 4), 44], say: [[0.6, N, '다섯은 처음으로 한자리에 섰다.'], [4.6, N, '그러나 애셔는 아직 말하지 못한 것이 있었다.']], cast: five(4) },
    card(1, 1),
    card(2),
  ],
  c6: [
    strike([C(4.4, 1.4, 12.8), C(3.9, 1.3, 13.2), C(1.6, 1.3, 16.4), C(1.4, 1, 15.6), 40], 6, [[0.6, 16, '보스는 그 말을 할 줄 아셨습니다.']]),
    pair({ t: 7.4, set: 'ruin', h: 23, rain: 0.9, cam: [C(3, 1.6, 7), C(2.6, 1.6, 6.6), C(0, 1.35, 3.6), C(0, 1.35, 3.6), 38], say: [[0.8, 2, '가방을 든 손이, 당신이었어?'], [4.6, 0, '그래. 나였다.']] }, { w: 2, p: C(0.95, 0.14, 3.4), y: -1.4 }, { w: 0, p: C(-0.95, 0.14, 3.8), y: 1.75 }),
    pair({ t: 8.6, set: 'ruin', h: 23, rain: 0.9, cam: [C(-3, 1.6, 6.8), C(-3.2, 1.7, 7.2), C(0.3, 1.35, 3.6), C(1.4, 1.3, 4), 40], say: [[0.4, 2, '문 앞에서 멈췄다고 하면, 내 가족이 돌아와?'], [5, N, '제피라가 떠났다. 셀레인도 뒤를 따랐다.']], cast: [{ w: 4, p: C(3, 0.14, 1.6), y: -1.9, go: (q) => (q > 5 ? [1.2, 0.8] : [0, 0]) }] }, { w: 2, p: C(0.95, 0.14, 3.4), y: -1.4, go: (q) => (q > 4 ? [1.4, 0.7] : [0, 0]) }, { w: 0, p: C(-0.95, 0.14, 3.8), y: 1.75 }),
  ],
  c7: [
    pair({ t: 7.6, set: 'burn', h: 23, cam: [F(1.7, 1.7, -0.4), F(1.4, 1.7, -0.7), F(-1.9, 1.35, 1.2), F(-1.9, 1.35, 1.2), 40], say: [[0.5, 19, '돌이 뛰기 시작했다.'], [3.4, 17, '보고서는 제가 태우겠습니다.']] }, { w: 19, p: F(-2.8, 0, 0.8), y: 1.25 }, { w: 17, p: F(-0.9, 0, 1.6), y: -1.9 }),
    pair({ t: 11.8, set: 'ruin', h: 23, rain: 0.5, cam: [F(-5, 1.7, -1.6), F(-4.6, 1.6, -1.4), F(-2.3, 1.35, 0.5), F(-2.3, 1.35, 0.5), 40], say: [[0.5, 1, '너를 잡아넣은 건 나다.'], [3.6, 3, '압니다. 수갑을 느슨하게 채워 준 것도요.'], [7.8, 1, '이번에는 끝까지 책임지겠다.']] }, { w: 1, p: F(-3.2, 0, -0.2), y: 0.75 }, { w: 3, p: F(-1.5, 0, 1.1), y: PI + 0.8 }),
  ],
  c8: [
    {
      t: 9.6, set: 'burn', h: 21, cam: [C(20, 13, 29), C(22, 19, 32), C(0, 7, 0), C(0, 15, 0), 50],
      say: [[0.5, N, '깨어난 심장에서 다섯 조각이 달아났다.'], [4.8, N, '조각은 살고 싶어 하는 심장을 찾아갔다.']],
      fx: [[1.2, () => (surface(K.column, C(0, 0, 0), { size: 4, x: V(0, 60, 0), c: 0xa02cff, life: 6 }), flash(C(0, 5, 0), 0xa050ff, 9), sfx('star', null, 1.4), sfx('heart', null, 1.6), (G.shake = 0.8))], ...[0, 1, 2, 3, 4].map((i) => [2.6 + i * 0.35, (sh) => ((sh.shards ??= []).push({ p: C(0, 8, 0), v: V(sin(i * 1.257) * 11, 9, Math.cos(i * 1.257) * 11 + 6), c: CHARS[i].col[4] }), sfx('orb', null, 1.2, 0.8 + i * 0.12))])],
      each(sh, q, dt) {
        for (const o of sh.shards || []) {
          const a = o.p.clone();
          o.v.y -= 5 * dt;
          o.p.addScaledVector(o.v, dt);
          line(a, o.p, 0.35, o.c, 0.9);
          emit(o.p, V(rv(), rv(), rv()), { c: o.c, size: 0.5, life: 0.9, add: 1, a: 1 });
        }
      },
    },
    { t: 7.6, set: 'ruin', h: 4.6, cam: [C(3.2, 1.5, 8.6), C(2.8, 1.6, 8.2), C(-0.2, 1.3, 4), C(-0.2, 1.3, 4), 42], say: [[0.8, 4, '흩어지면 하나씩 빼앗겨요. 네크로스가 바라는 게 그거예요.']], cast: [{ w: 4, p: C(1.6, 0.14, 4.6), y: -1.2 }, { w: 0, p: C(-0.7, 0.14, 3.6), y: 1 }, { w: 1, p: C(-2.2, 0.14, 4.4), y: 1.4 }, { w: 3, p: C(-0.9, 0.14, 5.4), y: 1.7 }] },
    { t: 10.6, set: 'ruin', h: 4.8, cam: [C(-2.2, 1.6, 7.8), C(-1.9, 1.6, 7.4), C(0.6, 1.4, 4.2), C(0.4, 1.4, 4.2), 40], say: [[1.4, 2, '용서한 거 아니야.'], [4.2, 0, '안다.'], [6.4, 2, '같은 곳을 보고 있을 뿐이야.']], cast: [{ w: 2, p: C(2.9, 0.14, 5.4), y: -1.8, go: (q) => (q < 1.3 ? [-1.2, -0.5] : [0, 0]) }, { w: 0, p: C(-0.6, 0.14, 3.8), y: 1.45 }] },
    card(2, 1),
    card(3),
  ],
  c9: [
    { t: 8, set: 'ruin', h: 5.4, cam: [C(-3, 2.4, 21), C(-4, 5, 24), C(0, 4, 0), C(0, 13, 0), 50], say: [[0.6, N, '검은 심장이 멎었다.'], [3.6, N, '이백열두 개의 빛이 하늘로 돌아갔다.']], fx: [[0.3, () => (flash(C(0, 3, 0), 0xffe0b0, 9), sfx('star', null, 1.2))], ...Array.from({ length: 10 }, (_, i) => [0.5 + i * 0.55, () => souls(21)])] },
    { t: 8, set: 'ruin', h: 7.6, cam: [C(0, 2.6, 21), C(0, 1.9, 18), C(0, 1.4, 11), C(0, 1.4, 11), 44], say: [[0.8, N, '일 년 만에, 베스페라에 아침이 왔다.'], [4.8, 2, '막을 내릴게, 모두들.']], cast: five(11) },
    { t: 10.4, set: 'ruin', h: 7.9, cam: [C(0.9, 1.5, 17), C(0.4, 1.55, 16.2), C(0, 1.3, 11), C(0, 1.3, 11), 40], say: [[0.5, 4, '셋째 줄부터 다섯째 줄. 이제 지워도 돼요.'], [4.4, 1, '보고서도 새로 써야겠군.'], [7.2, 3, '이번에는 산 사람 이름으로 부탁합니다.']], cast: five(11, { 1: { y: -0.9 }, 3: { y: 0.9 }, 4: { y: 0.5 } }) },
    { t: 9, set: 'ruin', h: 8.1, cam: [F(-0.2, 1.8, 7), F(-0.4, 2.6, 8.4), F(-2.6, 1.2, -6), F(-2.6, 1.6, -6), 46], say: [[0.6, N, '이 도시의 밤에는 이제 주인이 없다.'], [4.6, N, '지키는 사람들이 있을 뿐이다.']], cast: [0, 1, 2, 3, 4].map((i) => ({ w: i, p: F(-2.4 + [0, 2.1, -2.1, 1, -1][i], 0, 1 + [0, 0.5, 0.5, 0.2, 0.2][i]), y: PI })) },
    { t: 5, set: 'ruin', h: 6.6, black: true, role: ['HEART OF HERO', '불은 아직 꺼지지 않았다'] },
  ],
};

/* ───── 상영 ───── */
let run = null; // { shots, i, t, done, cast, was }
const casts = {}; // 미리 불러 둔 배우. 장면이 끝나면 치운다
const whoIn = (n) => [...new Set(SCENE[n].flatMap((s) => (s.cast || []).map((c) => c.w)).concat())];
export async function prep(n) {
  casts[n] ??= Promise.all(
    whoIn(n).map(async (w) => {
      if (w > 9) {
        const r = await bossRig(w - 10);
        r?.root.scale.setScalar(1.07); // 조각을 받기 전에는 보통 사람 크기였다
        return [w, r && { boss: r }];
      }
      await loadModel(w);
      const s = newState(),
        R = makeRig(w, s);
      R.root.visible = R.scarf.visible = false;
      return [w, { R, s }];
    }),
  ).then((L) => new Map(L));
  return casts[n];
}
const MID = V(6, 1, -30); // 도시를 채우는 가운데: 천막과 옥상 사이
// n 장면을 튼다. 끝나거나 건너뛰면 done
export async function play(n, done) {
  stopTale();
  const me0 = (run = { n, shots: SCENE[n], i: -1, t: 1e9, wait: 0.5, done, was: { rain: T.rain, wet: T.wet, cloud: T.cloud } });
  G.tale = film;
  G.taleP = MID;
  G.taleQ = _q;
  for (const k in keys) keys[k] = false;
  G.closePanel?.();
  if (S.mode === 'play') document.body.classList.add('cine');
  $('tale').className = 'on dark';
  $('skip').textContent = S.mode === 'play' ? 'Enter 키로 건너뛰기' : '아무 키나 누르면 건너뜁니다';
  if (navigator.userActivation?.hasBeenActive) initAudio();
  const c = await prep(n).catch(() => new Map());
  if (run !== me0) return;
  for (const k of new Set(SCENE[n].map((q) => q.set))) k && circus(k); // 화면이 검은 동안 무대를 미리 만들어 둔다
  run.cast = c;
}
export function stopTale(skip) {
  if (!run) return;
  const r = run;
  run = null;
  G.tale = G.taleP = null;
  Object.assign(T, r.was);
  G.viewH = null;
  casts[r.n]?.then((c) => {
    for (const a of c.values()) a && (a.boss || a.R).dispose();
  });
  delete casts[r.n];
  circus('ruin');
  trapeze.u = null;
  document.body.classList.remove('cine');
  $('tale').className = '';
  talk(null, '');
  if (G.me) G.me.scarf.visible = !!G.me.ch.ribbon && !(cam.fp && S.mode === 'play');
  if (S.mode === 'play') {
    G.dark = 1;
    streamCity(S.p.x, S.p.z, true);
    streamStatics(true);
  }
  if (skip !== undefined) r.done?.(skip);
}
export const at = () => run && [run.i, run.t]; // 점검용
// 이 브라우저에서 처음일 때만 튼다. 예전 이야기를 본 사람도 새 이야기는 한 번 본다
const log = () => {
  try {
    return (localStorage.heartTale || '').split(' ');
  } catch {
    return [];
  }
};
export function firstTime(n, done) {
  if (log().includes(n)) return false;
  try {
    localStorage.heartTale = [...log(), n].join(' ').trim();
  } catch {}
  play(n, done);
  return true;
}
const _p = V(),
  _k = V(),
  _q = V();
function film(eye, dt) {
  const r = run,
    ov = $('tale').classList;
  G.me.root.visible = G.me.scarf.visible = false;
  if (S.mode === 'play') S.iv = Math.max(S.iv || 0, 0.4); // 보는 동안에는 맞지 않는다
  const s0 = r.shots[Math.max(0, r.i)],
    view = (s, e) => {
      const [a, b, c, d, fov] = s.cam || r.shots.find((q) => q.cam).cam;
      eye.position.lerpVectors(a, b, e);
      const k = CALM ? 0 : G.shake * G.shake * 0.25;
      eye.position.add(_p.set(rv() * k, rv() * k, rv() * k));
      _q.lerpVectors(c, d, e);
      if (r.t >= s.aim && r.acts?.[0]) _q.lerp(_k.copy(r.acts[0][0].s.p), clamp((r.t - s.aim) * 3, 0, 1));
      eye.lookAt((G.taleQ = _q));
      // 얼굴을 비추는 영화 조명: 보는 쪽에서 비스듬히
      _k.copy(eye.position).sub(_q);
      if (r.acts?.length && s.set !== 'burn' && _k.length() < 8) flash(_k.setY(0).normalize().applyAxisAngle(UP, 0.7).multiplyScalar(2.2).add(_q).setY(_q.y + 0.2), 0xffe8d0, 0.32);
      eye.fov = fit(fov || 46);
    };
  if (!r.cast || r.wait > 0) {
    // 배우와 도시가 준비될 때까지 어둡게 둔다
    if (r.cast) r.wait -= dt;
    G.viewH = s0.h;
    if (r.i < 0 && r.set !== s0.set) circus((r.set = s0.set));
    return view(s0, 0);
  }
  r.t += dt;
  if (r.i < 0 || r.t > s0.t) {
    if (++r.i >= r.shots.length) return stopTale(false);
    r.t = 0;
    trapeze.u = null;
    r.fx = r.say = 0;
    const s = r.shots[r.i];
    s.shards = null;
    if (r.set !== s.set) circus((r.set = s.set));
    r.acts = (s.cast || []).map((c) => {
      const a = r.cast.get(c.w);
      if (a?.s) Object.assign(a.s, newState(), { swing: false });
      if (a?.R) for (let i = 0; i < 20; i++) act(a, c, 0, 0.05); // 앞 장면의 자세와 옷자락을 지운다
      return a && [a, c, c.p.clone()];
    }).filter(Boolean);
    talk(null, '');
    $('role').classList.toggle('on', false);
    if (s.role) {
      $('role').children[0].innerHTML = lettering(s.role[0]);
      $('role').children[1].textContent = s.role[1];
    }
  }
  const s = r.shots[r.i],
    q = r.t,
    e = CALM ? 0.5 : clamp(q / s.t, 0, 1);
  G.viewH = s.h;
  T.rain = s.rain || 0;
  T.wet = s.rain ? 1 : 0.25;
  T.cloud = s.rain ? 0.6 : 0.2;
  while (s.fx && r.fx < s.fx.length && q >= s.fx[r.fx][0]) s.fx[r.fx++][1](s);
  s.each?.(s, q, dt);
  while (s.say && r.say < s.say.length && q >= s.say[r.say][0]) {
    const [t0, w, text] = s.say[r.say++];
    talk(w, text, (s.say[r.say]?.[0] ?? s.t - 0.35) - t0);
  }
  for (const [w, a] of r.cast) {
    if (!a) continue;
    const on = r.acts.find((x) => x[0] === a);
    (a.boss || a.R).root.visible = !!on && q >= (on[1].a0 || 0);
    if (a.R) a.R.scarf.visible = a.R.root.visible && !!a.R.ch.ribbon;
    if (on) act(a, on[1], q, dt, on[2]);
  }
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
function act(a, c, q, dt, at = _p.copy(c.p)) {
  const g = q >= (c.a0 || 0) && c.go ? c.go(q) : [0, 0],
    v = g.length > 2 ? V(g[0], g[2], g[1]) : V(g[0], 0, g[1]);
  at.addScaledVector(v, dt);
  if (a.boss) {
    const k = BOSS[c.w - 10];
    a.boss.pose({ p: at, yaw: c.y, sp: (v.length() * k.tall) / 1.9, act: c.act && q > c.a ? c.act : null, at: q - (c.a || 0), w: c.wt || 1, down: 0, air: 0, hurt: 0 }, dt);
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
  s.yaw = c.y;
  s.phase += Math.hypot(v.x, v.z) * dt * 2.6;
  s.land = 0;
  if (c.s) Object.assign(s, { down: 0, flin: 0 }, c.s(q));
  R.root.position.copy(s.p);
  pose(R, dt);
  updateRope(R, dt);
  updateScarf(R, dt);
  if (q > 0) updateFx(R, dt);
}
export const sceneName = (n) => (n === 'open' ? '서막. 붉은 천막의 밤' : n[0] === 'h' ? CHARS[n[4]].name : BOSS[n[1]].ko);
// 다시 볼 수 있는 장면: 서막과 영웅의 과거, 쓰러뜨린 간부까지
export const seen = (n, won) => ALL || n[0] !== 'c' || +n[1] < won;
export const part = () => PART[Math.max(0, partOf(Math.min(9, next())))];
