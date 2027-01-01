// 이야기 연출: 배우와 서커스 터로 찍는 짧은 장면, 싸움 중 대사, 찢긴 문서. 글의 정본은 story.js
import { $, CALM, G, HH, PI, S, UP, V, cam, clamp, keys, sin } from './core.js';
import { BOSS, bossRig } from './boss.js';
import { manRig } from './cast.js';
import { CHARS, makeRig } from './rig.js';
import { feel, loadModel } from './models.js';
import { circus, house, shut, trapeze } from './circus.js';
import { clearCars } from './cars.js';
import { crowd, react } from './people.js';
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
import { fit, scene } from './view.js';
import { loadStory, storyProp } from './storyProps.js';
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
  if (t && w === G.me?.ci) G.me.say = [t, sec]; // 내 영웅이 말한다: 얼굴이 읽는 값(models.js 의 faceOf)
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
   say [초, 말하는 사람, 글], fx [초, 함수], role 인물 소개 [이름, 설명]
   props 샷에 세울 소품 [storyProps 의 이름, 자리, 향], empty 공연이 없는 날(객석이 빈다), fog 안개(0~1.4, 없으면 지금 날씨 그대로), cu: false 얼굴로 컷하지 않는다, open 처음 이 초 동안은 넓게(기본 2.3)
   cast 의 f 는 자세가 정해진 뒤에 불려 관절을 더 돌릴 수 있다(PHONE, HEART). hold: 오른손에 든 것이 있어 손짓은 왼손만 한다. 영웅이 서 있을 때의 버릇(기지개 등)은 이야기 장면에서 나오지 않는다 */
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
  for (let i = 0; i < n; i++) emit(C(rv() * 11, y0 + Math.random() * 3, rv() * 11), V(rv() * 0.35, 1.6 + Math.random() * 2.2, rv() * 0.35), { k: K.star, c: i % 3 ? 0xffd9a0 : 0xfff4e0, size: 0.34 + Math.random() * 0.3, life: 6, drag: 0.15, a: 1, swirl: 0.7 }); // 객석이 있던 자리에서 오른다
};
// 타는 천막 곁의 행인: 걷던 대로 지나가지 않고 서서 보거나 찍거나 달아난다. 반응이 끝나 다시 걷는 사람만 다시 놀란다
const CALMLY = new Set(['walk', 'wait', 'go', 'with', 'hang', 'chat', 'sit']),
  onlook = () => {
    const at = C(0, 4, 0);
    for (const p of crowd) {
      const d = p.p.distanceTo(at);
      if (d > 70) continue;
      if (p.fix && (p.st === 'gawk' || p.st === 'film')) p.stay = Math.max(p.stay, p.t + 2.5); // 불이 타는 동안은 계속 본다
      else if (CALMLY.has(p.st)) react(p, at, d < 30 ? 0.7 : 0.45, 0.5, 1);
    }
  };
// 등 뒤를 치는 아자르: 서막과 배신에서 다른 쪽에서 찍는다. 천막 뒷문 앞. 애셔는 천막을 보고 서 있고 아자르는 등 뒤에서 말한다. t 초에 베고 tail 초를 더 비춘다
const strike = (cam, t, say, tail = 1) => ({
  t: t + tail,
  set: 'lit',
  h: 20.9,
  cam,
  say,
  cast: [
    { w: 0, p: C(1.2, 0.14, -15.2), y: 0, s: (q) => (q > t ? { down: 3 } : {}) },
    { w: 16, p: C(2.5, 0.14, -18.2), y: -0.45, go: (q) => (q > t - 1.9 && q < t - 0.9 ? [-0.75, 1.6] : [0, 0]), act: 'sweep', a: t - 0.75, wt: 0.75 },
  ],
  fx: [
    [0, shut], // 막이 오른 뒤라 문에는 쇠사슬이 걸려 있다
    [t - 0.05, () => (flash(C(1.2, 1.2, -15.6), 0xffffff, 2.2), sfx('punchhard'), (G.shake = 0.5))],
    [t + 0.45, () => sfx('faint')],
  ],
});
const pair = (o, a, b) => ({ ...o, cast: [a, b, ...(o.cast || [])] });
// 천막이 타는 밤의 옥상: 지붕 끝을 넘어 오르는 불티, 얼굴을 잡을 때는 아래에서 올라오는 불빛(넓게 잡을 때는 천막 둘레를 밝히는 빛을 그대로 둔다)
const glow = (sh, q, dt) => {
  if (run.sp && run.t < run.spE) flash(F(-11.5, -3.4, -8.5), 0xff6a28, 2.15 + 0.2 * sin(q * 7.3) + 0.1 * sin(q * 12.9));
  if (Math.random() < dt * 22) emit(F(-11.5 + rv() * 6, -2.5, -6.5 - Math.random() * 4), V(rv() * 0.5, 3 + Math.random() * 3, 0.6 + rv() * 0.5), { k: 1, c: 0xff8a2a, size: 0.07, life: 2.8, drag: 0.5, g: -1, a: 1, swirl: 4 });
};
// 몸을 돌린다: t0 초부터 d 초 동안 a 에서 b 로
const turn = (a, b, q, t0, d = 0.8) => {
  const u = clamp((q - t0) / d, 0, 1);
  return a + (b - a) * u * u * (3 - 2 * u);
};
// 서 있는 동안의 버릇 동작(기지개, 주먹으로 손바닥 치기)은 대사와 맞지 않아 막는다. 3.5초 뒤부터 나오므로 그 앞에 묶어 둔다. 무게를 옮겨 싣는 흔들림은 남는다
const still = () => {
  for (const [a] of run.acts) if (a.R?.in) a.R.in.idle = Math.min(a.R.in.idle, 3.4);
};
const card = (i, end) => ({ t: 3.8, set: 'ruin', h: 22, black: true, role: [PART[i][0], end ? `${i + 1}장 끝` : `${i + 1}장. ${PART[i][3]}`] });
/* 대사를 차례로 늘어놓는다. 글 길이만큼 머물고 반 초를 쉰다. 줄 [누가, 글, 앞에서 더 쉬는 시간, 듣는 사람(없는 번호면 혼잣말), 듣는 얼굴(1 이 말 내내 듣는 사람을 비춘다, 0 긴 말이어도 말하는 사람만)]
   say(처음 시각, 줄…) 은 [초, 누가, 글] 로 바꾸고, shot(값, 줄…) 은 길이 t 를 대사에 맞춘 샷을 만든다 */
export const talkT = (s) => 1 + s.length * 0.125;
const say = (t, ...rows) =>
    rows.map(([w, s, gap = 0, to, re]) => {
      const at = (t += gap);
      t += talkT(s) + 0.5;
      return [+at.toFixed(2), w, s, to, re];
    }),
  shot = (o, ...rows) => {
    const L = say(o.at ?? 0.6, ...rows),
      [t, , s] = L.at(-1);
    return { ...o, say: L, t: o.t ?? +(t + talkT(s) + 0.9).toFixed(1) };
  };
// 옥상 끝에서 천막 터를 내려다본다. 처음에는 도시의 하늘을 보다가 아래로 내려간다. u 0 이면 처음부터 아래
const EDGE0 = F(-6.5, 0, -4.5),
  down = (u) => [F(-3.3, 3.7, -0.5), F(-4, 3.2, -1.5), F(-9.5, u ? 0 : -15, -30), F(-10, -17, -28), 50];
// 다섯이 선 자리
const five = (z, o = {}) => [0, 1, 2, 3, 4].map((i) => ({ w: i, p: C([0, 3, -3, 1.6, -1.6][i], 0.14, z + [0, -0.5, -0.5, 0.3, 0.3][i]), y: 0, ...o[i] }));
// 자주 쓰는 자리. 옥상에 마주 선 두 사람(a 가 왼쪽), 빗속 옥상의 두 사람, 천막 뒷문, 무대 한가운데, 천막 터. 뒷문과 무대는 g 를 주면 두 사람이 그만큼씩 물러선다(거인 둘)
const ROOF = (o, a, b) => pair({ cam: [F(1.9, 1.75, 0.2), F(1.6, 1.7, -0.3), F(-1.9, 1.35, 1.4), F(-1.9, 1.35, 1.4), 38], ...o }, { w: a, p: F(-2.7, 0, 0.9), y: 1.2 }, { w: b, p: F(-1, 0, 1.6), y: -1.95 }),
  WET = (o, a, b) => pair({ set: 'ruin', rain: 0.8, cam: [F(-5.7, 2.7, 3.3), F(-5.2, 2.4, 2.9), F(-2.45, 1.15, 0.25), F(-2.45, 1.2, 0.25), 42], ...o }, { w: a, p: F(-3.1, 0, -0.4), y: 0.7 }, { w: b, p: F(-1.8, 0, 0.9), y: PI + 0.7 }),
  GATE = (o, a, b, g = 0) => pair({ set: 'lit', cam: [C(-3, 1.5, -18), C(-2.4, 1.6, -17.2), C(0.7, 1.3, -14), C(0.7, 1.3, -14), 42], ...o }, { w: a, p: C(1.8 + g, 0.14, -13.8 + g * 0.28), y: PI + 1 }, { w: b, p: C(-0.3 - g, 0.14, -14.4 - g * 0.28), y: 1 }),
  RING = (o, a, b, g = 0) => pair({ set: 'lit', cam: [C(2.9, 1.7, 4.4), C(2.6, 1.6, 4), C(0, 1.4, 0), C(0, 1.4, 0), 42], ...o }, { w: a, p: C(-1 - g, 0.14, 0), y: 1.3 }, { w: b, p: C(0.9 + g, 0.14, -0.2), y: -1.2 }),
  LOT2 = (o, a, b) => pair({ set: 'ruin', cam: [C(3, 1.6, 7), C(2.6, 1.6, 6.6), C(0, 1.35, 3.6), C(0, 1.35, 3.6), 38], ...o }, { w: a, p: C(0.95, 0.14, 3.4), y: -1.4 }, { w: b, p: C(-0.95, 0.14, 3.8), y: 1.75 });
// 자세 덧칠(cast 의 f): [관절, 축, 각] 만큼 더 돌린다(k 0~1). 값은 실제 모델의 클로즈업에서 바꿔 가며 찍어 고른 것이다
const paint = (L) => (a, k = 1) => L.forEach(([j, ax, v]) => a.R.J[j]['rotate' + ax](v * k)),
  PHONE = paint([['shR', 'X', -1.15], ['shR', 'Z', 0.4], ['shR', 'Y', 0.2], ['elR', 'X', -2.5], ['head', 'Z', 0.1]]), // 전화기를 귀에 댄 오른손, 그쪽으로 기운 고개
  HEART = paint([['shR', 'X', -0.7], ['shR', 'Y', 0.9], ['elR', 'X', -1.6], ['head', 'X', 0.22]]), // 쥔 오른손을 가슴에 대고 고개를 숙인다
  ease = (x) => x * x * (3 - 2 * x);
// 뒷문 옆에 부려 놓은 '얼음' 상자
const CRATES = [[3.5, 0, -14.4, 0.5], [4.45, 0, -14.75, 0.42], [5.4, 0, -15.1, 0.5], [3.95, 0.6, -14.55, 0.38], [4.95, 0.6, -14.9, 0.55], [4.4, 1.2, -14.75, 0.3], [2.6, 0, -15.5, -0.5], [6, 0, -13.9, 1.3]].map(([x, y, z, a]) => ['scrate', C(x, 0.14 + y, z), a]);
export const SCENE = {
  /* 서막. 아홉 시 */
  open: [
    ROOF(
      shot(
        { set: 'lit', h: 20.2, role: ['애셔', '헬의 넘버 2'] },
        [19, '휴전 문서다. 가시회의 여왕이 먼저 서명했더구나.'],
        [0, '영감님 서명만 남았습니다.'],
        [19, '그 전에 하나만 하자. 베스페라 뒷골목에 가시회 강경파의 얼음 창고가 있다. 오늘 밤 아홉 시에 태워라.'],
        [0, '휴전하는 날에 불을 지릅니까.'],
        [19, '그래야 다음 십 년이 조용하지. 네 손으로 해라. 네 손이어야 저쪽이 알아듣는다.'],
        [0, '사람은 없는 겁니까.', 0.5],
        [19, '빈 창고라고 하지 않았나.'],
      ),
      19,
      0,
    ),
    { ...shot({ set: 'lit', h: 20.8, aim: 0, cam: [C(3.6, 9.4, 2.6), C(4.2, 8.6, 3.4), C(0, 6.6, 0), C(0, 6.6, 0), 52] }, [13, '신사 숙녀 여러분. 달무리 서커스의 마지막 밤에 오신 것을 환영합니다.'], [13, '오늘 밤에는 베스페라의 이웃을 한 분도 빠짐없이 모셨습니다.']), cast: [{ w: 2, p: C(0, 8.5, 0), y: 0, swing: 1 }] },
    (() => {
      const L = say(
        0.6,
        [N, '밤 여덟 시 오십일 분. 천막 뒤쪽.'],
        [0, '음악 소리가 난다.'],
        [16, '서커스입니다. 그 창고 바로 위에 천막을 쳤거든요.'],
        [0, '위에 사람이 있다는 말은 듣지 못했다.'],
        [16, '오늘이 마지막 공연이랍니다. 동네 사람을 전부 불렀다더군요.'],
        [0, '접는다. 선부터 끊어. 영감님께는 내가 말한다.', 0.6],
        [16, '보스는 형님이 그 말을 할 줄 아셨습니다.', 0.4],
      ),
        t = L.at(-1)[0] + 5.2; // 말이 끝나면 넓은 화면으로 돌아오고, 다가와 베는 모습이 거기서 다 보인다
      return strike([C(-1.4, 1.75, -12.6), C(-1, 1.6, -12.9), C(1.9, 1.35, -16.6), C(1.6, 1.2, -16), 36], t, [...L, [t + 1.6, 16, '형님 심장도 셈에 들어 있답니다.']], 5.4);
    })(),
    { t: 5.6, set: 'lit', h: 21, cam: [C(15, 5, 27), C(16.5, 7.5, 29), C(0, 6, 2), C(0, 8, 2), 52], say: [[0.5, N, '밤 아홉 시.']], fx: [[0, shut], [2, blast]] },
    // 쓰러졌던 뒷문 앞. 밖에서 잠긴 문의 달궈진 쇠사슬을 맨손으로 당긴다(힘겨루기 자세를 빌린다: 두 손으로 쥐고 뒤로 누워 버틴다)
    (() => {
      const pull = [1.2, 2.25, 3.3, 4.35, 5.4],
        heave = () => {
          sfx('clank', null, 0.9, 0.7);
          G.shake = 0.22;
          for (let i = 0; i < 7; i++) emit(C(0, 1.03, -11.9), V(rv() * 2, 0.5 + Math.random() * 2, -0.6 - Math.random() * 1.6), { k: 1, c: 0xffc070, size: 0.05, life: 0.45, drag: 1, g: 5, a: 1 }); // 문고리에서 튀는 불똥
        };
      let hook; // 문고리에 걸린 사슬. 처음 쓸 때 만든다. 이미 걸려 있는 줄이라 던지는 효과는 나지 않는다
      return {
        t: 6.8, set: 'burn', h: 21, cu: false, cam: [C(2.5, 1.55, -15.3), C(1.9, 1.2, -14.2), C(0, 1.15, -12.3), C(0.05, 1.05, -12.2), 40],
        say: [[0.8, N, '문은 밖에서 쇠사슬로 잠겨 있었다.']],
        cast: [{ w: 0, p: C(0.1, 0.14, -13), y: 0, s: (q) => ({ tug: 1, hp: 30, hook: (hook ??= Object.assign(newState().hook, { on: true, was: true, shot: true, t: 1, lt: 1, a: C(0, 1.03, -11.86) })), yank: 0.09 * Math.max(0, ...pull.map((t) => (q >= t ? 1 - (q - t) * 3.5 : 0))) }) }],
        // 줄이 짧아 줄의 불티가 한 덩어리로 몰리므로 끄고, 달궈진 사슬에서 오르는 불티를 성기게 따로 뿌린다
        fx: [[0, () => ((v) => (v.d = { ...v.d, fx: null }))(run.acts[0][0].R.ropeV[2])], ...pull.map((t) => [t, heave])],
        each: (sh, q, dt) => Math.random() < dt * 16 && emit(C(0.05 + rv() * 0.1, 1.05, -12.05 - Math.random() * 0.35), V(rv() * 0.5, 1.6 + Math.random() * 1.6, rv() * 0.5), { c: 0xff8a2a, size: 0.07, life: 0.42, add: 1, a: 0.75, drag: 1 }),
      };
    })(),
    // 뜯겨 열린 문 안. 이미 늦었다
    { t: 9.4, set: 'burn', h: 21, cu: false, cam: [C(3.4, 0.5, 6.4), C(2.6, 0.9, 5.6), C(0, 0.6, 1.6), C(0, 1.3, 1.6), 44], say: [[0.6, N, '그 밤, 이백열두 개의 심장이 멎었다.'], [5, N, '멎지 않은 심장이 다섯 있었다.']], cast: [{ w: 0, p: C(0, 0.14, 1.6), y: 0.5, s: (q) => (q < 3.6 ? { down: 3 } : { hp: 30 }) }], fx: [[0, () => shut(false)], [3.7, () => (fire(C(0, 0.4, 1.6), 22, 4, 1.1, 7), flash(C(0, 1.2, 2), 0xff7a2a, 2.4), sfx('fire'), sfx('heart'))], [5, () => sfx('heart')], [6.1, () => sfx('heart')], [7.2, () => sfx('heart')]] },
    { t: 8.4, set: 'ruin', h: 23, black: true, five: true, say: [[0.6, N, '일 년 뒤.'], [3.2, N, '헬은 도시를 가졌다. 다섯은 아직 서로의 이름도 몰랐다.']] },
    { t: 3.4, set: 'ruin', h: 18.45, me: true, end: true, cam: [F(9, 3.4, -10), F(5.4, 1.9, -6.6), F(0, 1.1, 0), F(0, 1.1, 0), 46] },
  ],
  /* 애셔. 가방을 든 손 */
  hero0: [
    { ...shot({ set: 'ruin', h: 22, rain: 0.4, cam: [C(1.2, 0.9, 18), C(2, 1.15, 17), C(4.3, 1.1, 13.4), C(4.4, 1.25, 13.4), 44] }, [N, '달무리 참사 일 년. 정문 앞 추모의 벽에는 이름이 이백열두 개 붙어 있다.'], [0, '이백열둘.', 0.4], [0, '끝까지 읽는 데 십일 분이 걸린다. 매일 밤 읽는다.']), cast: [{ w: 0, p: C(4.45, 0.14, 14.9), y: PI - 0.05 }] },
    { ...shot({ set: 'ruin', h: 22, rain: 0.7, cu: false, cam: down(0) }, [0, '영감은 내가 그 불 속에서 죽은 줄 안다. 죽은 사람은 잃을 것이 없지.'], [0, '가방을 든 손은 내 손이었다. 그러니 끝내는 것도 내 손이다.', 0.5]), cast: [{ w: 0, p: EDGE0, y: PI }] },
  ],
  /* 카르돈. 지워야 했던 문장 */
  hero1: [
    ROOF(
      shot(
        { set: 'ruin', h: 22, rain: 0.5, role: ['카르돈', '강력계 형사'] },
        [1, '사십팔 시간 만에 쓴 보고서입니다. 폭약의 낙인, 구급차 출동 시각, 쇠사슬이 걸린 문. 전부 헬을 가리킵니다.'],
        [17, '잘 썼군. 자네가 쓴 것 가운데 제일이야.'],
        [17, '가스 사고였네. 수사는 끝났어.', 0.5],
        [1, '문이 밖에서 잠겨 있었습니다, 청장님.'],
        [17, '그 문장은 지우게. 배지를 지키고 싶다면.'],
        [1, '그날 밤 저는 천막 안에 있었습니다. 제 손으로 꺼낸 아이가 셋입니다. 넷째는 못 꺼냈습니다.', 0.5],
        [17, '그래서 하는 말이야, 카르돈. 그만 내려놓게.'],
      ),
      17,
      1,
    ),
    { ...shot({ set: 'ruin', h: 22, aim: 0, cu: false, t: 10.5, cam: [F(-5.4, 1.2, 4.4), F(-6, 2.6, 5), F(-2, 1.2, 0.6), F(-2, 1.2, 0.6), 50] }, [N, '이튿날 그의 이름은 수배 명단에 올랐다.'], [1, '배지는 두고 간다. 사건은 들고 간다.']), cast: [{ w: 1, p: F(-2, 0, 0.6), y: PI, s: (q) => (q > 7.4 ? { fly: true, ground: false, ap: -0.5 } : {}), go: (q) => (q > 7.4 ? [0, -(q - 7.4) * 1.6, (q - 7.4) * 2.2] : [0, 0]) }], fx: [[7.4, () => (sfx('ignite', null, 1.3), smokeUp(F(-2, 0.2, 0.6), 10, 0x8a8480, 1.6), (G.shake = 0.4))]] },
  ],
  /* 제피라. 놓지 않는 손 */
  hero2: [
    { ...shot({ set: 'lit', h: 20.9, aim: 0, cam: [C(-3.6, 7, 2.6), C(-3.2, 7.8, 3.2), C(0, 8, 0), C(0, 8, 0), 46] }, [13, '자, 우리 제피라가 날아오릅니다! 한 번도 손을 놓친 적 없는 아이지요!'], [2, '받는 사람은 놓지 않는다. 공중그네의 첫째 규칙이야.']), cast: [{ w: 2, p: C(0, 8.5, 0), y: 0, swing: 1 }] },
    { t: 4.4, set: 'lit', h: 21, aim: 1.8, cam: [C(9, 4, 26), C(10, 5, 28), C(0, 7, 6), C(2, 5, 12), 46], say: [[0.4, N, '밤 아홉 시.']], fx: [[0, shut], [1.7, blast]], cast: [{ w: 2, p: C(0, 9, 6), y: 0, a0: 1.75, go: (q) => [1.4, 5.4, 7.5 - (q - 1.75) * 7.2], s: (q) => ({ ground: false, air: 1, trick: { ...TRICKS.KeyX, t: ((q - 1.75) * 0.7) % TRICKS.KeyX.dur } }) }] },
    { ...shot({ set: 'ruin', h: 5.2, cam: [C(2.6, 0.8, 16.4), C(2.1, 1, 15.8), C(0, 0.9, 12.6), C(0, 1, 12.6), 42] }, [N, '그녀는 천막에서 삼십 미터 떨어진 곳에서 발견되었다. 짝의 장갑을 쥔 채였다.'], [2, '놓지 않았어, 리오. 끝까지.', 0.5], [2, '문을 잠근 사람을 찾을 때까지, 막은 내리지 않아.']), cast: [{ w: 2, p: C(0, 0.14, 12.8), y: 0.7, hold: 1, f: (a, q) => HEART(a, ease(clamp((q - 7.5) / 0.8, 0, 1) * clamp((11.9 - q) / 0.9, 0, 1))) }] }, // 짝의 장갑을 쥔 손을 가슴에 댔다가, 다짐하는 말에 고개를 든다
  ],
  /* 카젠. 팔 분 */
  hero3: [
    GATE(shot({ h: 11.2, empty: true, role: ['카젠', '헬의 배선공'] }, [12, '얼음 창고다. 선 여섯 가닥. 정오에 잇고, 돈 받고, 잊어라.'], [3, '시계에 맞물리는 배선인데요. 뭘 태우는 겁니까.'], [12, '빈 창고.'], [3, '위에는 뭐가 있습니까.'], [12, '네가 신경 쓸 위는 없다.']), 3, 12, 0.2),
    shot({ set: 'burn', h: 21.13, cu: false, t: 5.6, cam: [C(5.4, 1.1, 27.8), C(4.6, 1.3, 26.2), C(0.5, 4.2, 12), C(0.5, 4.8, 11), 54] }, [N, '그날 저녁, 그는 길모퉁이에서 포스터를 보았다.']),
    { ...shot({ set: 'burn', h: 21.13, t: 10.6, cam: [C(-3.87, 1.25, 19), C(-3.6, 1.3, 19.02), C(34.9, 1.2, 21.5), C(34.9, 1.2, 21.5), 22] }, [N, '달무리 서커스 마지막 공연, 오늘 밤. 빈 창고가 아니었다.'], [3, '아니야. 아니야, 아니야.', 0.7]), cast: [{ w: 3, p: C(34.9, 0, 21.5), y: PI, go: (q) => [-5.75, -0.37].map((v) => v * clamp((6 - q) / 0.6, 0, 1)), s: (q) => ({ yaw: -1.635 - 1.507 * clamp((q - 5.3) / 0.8, 0, 1) ** 2, flin: q > 6 && q < 6.5 ? 0.3 : 0 }) }], fx: [[0, () => clearCars(C(16, 0, 21), 42)]] }, // 길의 차를 치우고, 길을 따라 달려와 천막 앞에서 멈춰 선다. 카메라는 그 길의 끝에서 긴 렌즈로 마주 본다
    { ...shot({ set: 'ruin', h: 2, rain: 0.9, fog: 1.3, cu: false, cam: [F(-4.4, 0.9, -3.2), F(-4.1, 1.1, -2.4), F(-2, 1, 0.4), F(-2, 1, 0.4), 42] }, [N, '그는 팔 분 늦었다. 그리고 범인이 되었다.'], [N, '감옥선의 전기의자는 재판보다 이레 빨랐다.']), cast: [{ w: 3, p: F(-2, 0, 0.4), y: 0.6 + PI, s: (q) => (q > 5.6 ? { flin: 0.3 } : {}) }], fx: [5.6, 6.1, 6.8, 7.2, 7.8].map((q) => [q, () => bolt(F(-2, 1.2, 0.4))]) },
    { ...shot({ set: 'ruin', h: 2.4, rain: 0.4, cam: [F(0.9, 0.7, 2.9), F(0.5, 0.9, 2.6), F(-2, 1.25, 0.4), F(-2, 1.3, 0.4), 40] }, [3, '전기는 나를 죽이지 못했어.', 0.4], [3, '이제 어느 선을 끊을지는 내가 골라.']), cast: [{ w: 3, p: F(-2, 0, 0.4), y: 0.6, s: () => ({ over: 1 }) }] },
  ],
  /* 셀레인. 초대권 세 장 */
  hero4: [
    { ...shot({ set: 'lit', h: 20.8, role: ['셀레인', '네온하르트 천문대 연구원'], cam: [F(0.9, 1.3, -3.1), F(0.3, 1.45, -2.5), F(-2.2, 1.5, 1), F(-2.2, 1.6, 1), 40] }, ['미아', '엄마! 이제 그네 타는 언니가 나온대. 아빠가 솜사탕도 사 줬어.'], [4, '엄마는 오늘 별 보는 날이잖아. 끝나면 무슨 별이 떴는지 말해 줄게.'], ['미아', '응. 아홉 시에 제일 멋진 게 나온대. 끊을게!'], [4, '표는 선생님이 주셨어. 세 장이나.', 0.6]), cast: [{ w: 4, p: F(-2.2, 0, 1), y: PI - 0.5, hold: 1, f: (a, q) => PHONE(a, ease(clamp((17.9 - q) / 0.7, 0, 1))) }] }, // 미아가 끊으면 손을 내린다
    { t: 6.4, set: 'lit', h: 21, cu: false, cam: down(0), say: [[0.4, N, '밤 아홉 시.']], cast: [{ w: 4, p: EDGE0, y: PI, s: (q) => (q > 2.1 && q < 2.7 ? { flin: 0.4 } : {}) }], fx: [[2, blast]] },
    { ...shot({ set: 'ruin', h: 5.4, cam: [C(-2.6, 1, 16.6), C(-2.1, 1.2, 16), C(0, 1.1, 12.8), C(0, 1.2, 12.8), 42] }, [N, '그녀는 언덕길 육 킬로미터를 달려 내려왔다. 찾은 것은 이름 셋뿐이었다.'], [4, '별은 떨어지지 않았어요. 누가 깨운 거예요.', 0.5], [4, '끝까지 볼게요. 누가, 왜 그랬는지.']), cast: [{ w: 4, p: C(0, 0.14, 12.8), y: -0.7 }] },
  ],
  /* 볼가를 쓰러뜨린 뒤: 얼음 서른 상자 */
  c0: [GATE(shot({ h: 19.6, props: CRATES }, [N, '마지막 공연 열흘 전. 달무리 서커스 뒷문.'], [11, '스물아홉. 서른. 맞군.'], [10, '얼음 서른 상자. 얼음치고는 갑절이 무겁소.'], [11, '마지막 밤에는 손님이 많을 걸세.'], [10, '손님이 몇이나 온다는 거요.'], [11, '객석이 가득 찰 만큼. 한 명도 빠지지 않고.'], [10, '나는 실어 나르기만 하오.', 0.7], [11, '그래서 자네를 쓰는 걸세.', 0.4]), 10, 11, 0.45)],
  /* 모르텐을 쓰러뜨린 뒤: 인쇄된 명단 */
  c1: [RING(shot({ h: 20, empty: true }, [N, '폭발 하루 전. 빈 객석.'], [13, '초대권은 모두 나갔습니다, 선생님. 이름도 다 받아 두었고요.'], [11, '단원 명부도 주게. 명단은 오늘 인쇄하지.'], [13, '무슨 명단 말씀이십니까.', 0.5], [11, '자네는 문만 잠그면 돼. 세는 것은 내 일이야.']), 13, 11, 0.5)],
  /* 바르곤을 쓰러뜨린 뒤: 빈 창고라고 전할 것 */
  c2: [
    RING(shot({ h: 20.4, empty: true, props: [['scrate', C(-0.1, 0.14, -1.5), 0.3], ['sbomb', C(-0.1, 0.74, -1.5), 0.3]] }, [N, '폭발 사흘 전. 공연이 끝난 천막.'], [12, '아홉 시 정각. 일 초도 틀리지 않습니다. 밖으로 터지지 않고 안으로 탑니다.'], [19, '배선공과 운반책에게는.'], [12, '빈 창고라고 해 두었습니다.'], [19, '좋아. 객석이 가득 찼을 때 울려라.']), 12, 19, 0.5),
    WET(shot({ h: 22.5, cam: [F(-0.6, 1.8, 4.4), F(-0.9, 1.8, 3.8), F(-2.6, 1.2, 0), F(-2.6, 1.2, 0), 44] }, [3, '설계도에서 운반한 사람의 이름은 긁혀 있더군요. 저는 가는 선을 읽는 게 일입니다.', 0.6, undefined, 0], [3, '애셔. 형님 이름이었습니다.', 0.3, undefined, 1], [0, '너는 팔 분 늦었다고 들었다.', 0.5], [3, '형님은 제시간에 거기 있었고요. 그래도 터졌습니다.'], [0, '그래. 그래도 터졌다.', 0.5]), 0, 3),
    WET(shot({ h: 22.5 }, [3, '헬을 무너뜨릴 거면 저도 끼워 주십시오. 선을 이은 손이 끊는 법도 압니다.'], [0, '천막에서 살아 나온 사람들이 있다. 곧 만나게 될 거다.'], [0, '우리가 한 일은 네 입으로 말하지 마라. 내가 말한다. 때가 되면.', 0.4], [3, '그 때라는 게 오기는 합니까.', 0.6]), 0, 3),
    card(0, 1),
    card(1),
  ],
  /* 벨라도르를 쓰러뜨린 뒤: 쇠사슬 */
  c3: [
    { ...shot({ set: 'lit', h: 19.9, cu: false, cam: [C(3, 1.2, 19.9), C(1.5, 1.45, 16.9), C(0, 1.5, 13.6), C(0, 1.66, 13.6), 42] }, [N, '막이 오르기 오 분 전.'], [13, '신사 숙녀 여러분. 오늘 밤은 끝까지 자리를 지켜 주십시오.'], [13, '막이 내릴 때까지는, 아무도 나가실 수 없습니다.']), cast: [{ w: 13, p: C(0, 0.14, 13.6), y: 0.5, act: 'raise', a: 4, wt: 1.4 }] },
    { t: 2.9, set: 'lit', h: 19.9, black: true, fx: [[0.5, () => sfx('clank', null, 1.6)], [1.3, () => sfx('clank', null, 1.2)]] }, // 어둠 속에서 쇠사슬이 걸린다
    LOT2(shot({ h: 5.6 }, [2, '단장님은 나를 일곱 살에 거두었어요. 그네 잡는 법도, 인사하는 법도 그 사람한테 배웠고.'], [1, '그런 사람이 문에 쇠사슬을 걸었군.'], [2, '빚이 있었대요. 비가 새지 않는 극장이 갖고 싶었고. 이백열두 명 값으로는 싸죠.'], [1, '문 앞에서 본 사람들이 있을 거다. 증언하겠다고 나선 사람들. 그들이 어디로 갔는지부터 찾지.', 0.5]), 2, 1),
  ],
  /* 그라흐를 쓰러뜨린 뒤: 재판보다 이레 먼저 */
  c4: [
    pair({ ...shot({ set: 'ruin', h: 1.5, rain: 0.9, fog: 1.3, t: 19.5, cam: [F(0.7, 1.5, 3.4), F(0.4, 1.5, 2.8), F(-2, 1.2, 0.2), F(-2, 1.2, 0.2), 42] }, [N, '감옥선 빙하호. 삼월 이일 새벽.'], [14, '413번. 마지막으로 할 말은.'], [3, '재판은 언제 합니까.'], [14, '이레 뒤다.'], [3, '그럼 저는 그때 뭘 합니까.', 0.4], [14, '유죄를 받지.']), fx: [[2.6, () => (T.flash = 1)], [18.6, () => bolt(F(-1.3, 1.2, 0.6))]] }, { w: 14, p: F(-3, 0, -0.4), y: 1.1 }, { w: 3, p: F(-1.3, 0, 0.6), y: -2 }),
    LOT2(shot({ h: 4.6, rain: 0.6 }, [2, '그 배에 탄 증인이 열아홉이었대. 우리 관객의 가족들.'], [3, '한 명도 못 내렸습니다. 나는 자루에 담겨 내렸고.'], [2, '신문에는 당신이 범인이라고 났어. 선을 이은 손이라고.', 0.5, undefined, 1], [3, '이은 건 맞습니다. 빈 창고라는 말을 믿었고요. 그 말은 신문에 안 났습니다.'], [2, '그 말을 한 입부터 찾자. 당신 손은 그다음이야.', 0.6]), 2, 3),
  ],
  /* 로젤린을 쓰러뜨린 뒤: 땅 밑을 다오 */
  c5: [
    ROOF(shot({ set: 'lit', h: 20 }, [N, '폭발 사흘 전.'], [15, '천막 자리와 내 사람 마흔. 그 값으로 가시회의 빚을 전부 지워 준다고.'], [19, '땅 위의 것은 필요 없다. 밑을 다오.'], [15, '밑에 뭐가 있는데.'], [19, '네가 알 필요 없는 것.'], [15, '넘긴 내 사람들은 어떻게 되지.', 0.5], [19, '아무도 모르게 된다.'], [15, '그럼 됐어.', 0.4]), 19, 15),
    { ...shot({ set: 'ruin', h: 22, rain: 0.7, at: 1.7, cam: [C(0.7, 1.7, 10.4), C(0.4, 1.6, 9.6), C(-0.2, 1.3, 4.6), C(-0.2, 1.3, 4.6), 40] }, [1, '구역 싸움은 없었다. 싸울 상대를 이틀 전에 가둬 놓고 시작한 전쟁이야.'], [4, '땅을 샀어요. 천막이 아니라 그 밑을. 그런데 왜 하필 객석이 가득 찼을 때였을까요.'], [2, '그건 산 놈한테 물어봐야지. 아직 몇 남았잖아.']), cast: [{ w: 1, p: C(0.95, 0.14, 5.25), y: -2.09 }, { w: 2, p: C(-1.35, 0.14, 5.25), y: 2.09 }, { w: 4, p: C(-0.2, 0.14, 3.4), y: 0 }], each: still }, // 셋이 마주 보고 선다
    // 다섯이 처음 모인다. 넷은 둥글게 서고 애셔만 한 걸음 떨어져 있다
    (() => {
      const s = shot({ set: 'ruin', h: 22, rain: 0.7, at: 2.2, cam: [C(0.4, 2.5, 13.4), C(0.3, 1.9, 11), C(0.3, 1.2, 4), C(0.3, 1.4, 4), 44] }, [1, '다섯이군. 그날 밤 죽었어야 할 사람이.', 0, -1], [3, '죽은 사람치고는 다들 바쁘시네요.'], [2, '당신은 말이 없네, 애셔. 헬에 있었다면서.', 0.4, 0], [0, '있었다. 그래서 길을 안다.'], [1, '길만 아는 건지는 두고 보지.', 0.5]);
      return { ...s, t: s.t + 1.8, cast: [{ w: 1, p: C(-2.17, 0.14, 4.62), y: 1.4 }, { w: 2, p: C(-1.41, 0.14, 3.31), y: 0.7 }, { w: 4, p: C(0, 0.14, 2.8), y: 0 }, { w: 3, p: C(1.41, 0.14, 3.31), y: -0.7 }, { w: 0, p: C(3, 0.14, 5), y: -1.45 }], each: still };
    })(),
    card(1, 1),
    card(2),
  ],
  /* 아자르를 쓰러뜨린 뒤: 가방을 든 손 */
  c6: [
    // 그 밤을 아자르의 등 뒤에서 다시 본다: 불 켜진 천막을 보고 선 애셔의 등
    { ...strike([C(5.2, 1.6, -19.6), C(4.7, 1.55, -19), C(1.4, 1.4, -15.6), C(1.4, 1.25, -15.6), 38], 7, [[0.5, N, '그날 밤, 천막 뒷문.'], [3.1, 16, '보스는 형님이 그 말을 할 줄 아셨습니다.']], 1.8), cu: false },
    LOT2(
      shot(
        { h: 23, rain: 0.9 },
        [2, '가방을 든 손이, 당신이었어?', 0.4],
        [0, '그래. 나였다.', 0.5],
        [2, '언제부터 알고 있었는데.'],
        [0, '처음부터.'],
        [2, '일 년을 찾았어. 그 손이 내 옆에서 같이 싸우고 있었네.', 0.4],
        [0, '빈 창고라고 들었다. 음악 소리를 듣고 멈추려 했다. 변명이 안 된다는 건 안다.'],
        [2, '문 앞에서 멈췄다고 하면, 리오가 돌아와?', 0.6],
      ),
      2,
      0,
    ),
    (() => {
      const s = shot(
          { set: 'ruin', h: 23, rain: 0.9, at: 2, cam: [C(0.6, 1.55, 9.4), C(0.2, 1.5, 8.6), C(-0.3, 1.3, 3.2), C(-0.9, 1.3, 3), 40] },
          [4, '명단 둘째 장, 셋째 줄부터 다섯째 줄. 당신이 든 가방이 쓴 이름이에요.', 0, 0],
          [0, '안다.', 0.5],
          [1, '나는 놀라지 않았다. 그날 밤 네 차를 미행한 게 나였으니까.', 3.4],
          [0, '그런데 왜 나를 잡지 않았지.', 0.4],
          [1, '너는 문으로 나오지 않았어. 범인은 불 속에 남지 않아.'],
          [1, '하지만 저 둘한테는 네가 갚아야 한다. 내가 대신 못 해.', 0.5],
        ),
        w = s.say[1][0] + 1.6, // 애셔가 대답하고 나면 두 사람이 돌아서 정문 쪽으로 걸어 나간다. 말이 없는 동안 넓은 화면에 그 모습이 잡힌다
        v = s.say[3][0] - 1; // 카르돈의 말에 애셔가 돌아선다
      // 오른쪽에 두 사람, 가운데 애셔, 왼쪽 뒤에 떨어져 선 카르돈. 두 사람이 나가면 화면 오른쪽이 빈다
      return {
        ...s,
        t: s.t + 2.2,
        cast: [
          { w: 2, p: C(1.1, 0.14, 4.9), y: -2.22, s: (q) => ({ yaw: turn(-2.22, 0.43, q, w) }), go: (q) => (q > w + 0.6 && q < w + 5.6 ? [0.6, 1.3] : [0, 0]) },
          { w: 0, p: C(-0.6, 0.14, 3.6), y: 1.42, s: (q) => ({ yaw: turn(1.42, 3.3, q, v, 1.1) }) },
          { w: 4, p: C(2.4, 0.14, 2.5), y: -1.22, s: (q) => ({ yaw: turn(-1.22, 0.33, q, w + 1) }), go: (q) => (q > w + 1.6 && q < w + 7 ? [0.45, 1.3] : [0, 0]) },
          { w: 1, p: C(-3.2, 0.14, 2.2), y: 1.21 },
        ],
        each: still,
      };
    })(),
  ],
  /* 카이론을 쓰러뜨린 뒤: 범인을 줘라 */
  c7: [
    // 옥상 끝에서 타는 천막을 내려다보는 두 사람. 얼굴에 불빛이 어린다
    { ...shot({ set: 'burn', h: 23, at: 1.2, cam: [F(-11.5, 4.9, -2.3), F(-11.5, 4.3, -2.8), C(0, 0, 0.8), C(0, 0, 0.8), 50] }, [N, '그날 밤 열한 시. 천막은 아직 타고 있었다.'], [17, '이백 명이 넘게 죽었소. 가스 사고라는 말이 며칠이나 버티겠소.'], [19, '버티는 데까지 버텨라. 무너지면 범인을 줘라. 도시는 범인만 있으면 잠든다.'], [17, '그때는 비상 치안령을 내리겠소. 재판은 짧게. 그 대신 밑에서 나온 그것, 나도 한 조각 받겠소.', 0.5], [19, '돌이 뛰기 시작했다, 청장. 조각은 넉넉하다.']), cast: [{ w: 19, p: F(-10.05, 0, -4.3), y: PI + 0.1 }, { w: 17, p: F(-12.95, 0, -4.3), y: PI - 0.1 }], fx: [[0, () => circus('burn', 40)]], each: glow }, // 지붕 끝에 나란히 서서 불을 본다. 카메라는 둘 사이 위에서 천막을 내려다보고, 얼굴은 안쪽에서 잡는다(네크로스의 지팡이가 얼굴을 가리지 않는 쪽)
    WET(shot({ h: 23, rain: 0.5 }, [1, '네 체포 영장을 신청한 사람이 나다. 지문이 나왔으니까.'], [3, '압니다. 수갑을 느슨하게 채워 준 것도 형사님이었죠.'], [1, '그 덕에 달아났어야지.'], [3, '달아나면 진짜 범인이 되잖습니까. 재판에서 말하려고 했습니다. 재판이 있을 줄 알고.'], [1, '이번에는 내가 끝까지 간다. 범인 칸에 적힌 네 이름은 내 손으로 지운다.', 0.6]), 1, 3),
  ],
  /* 오르비아를 쓰러뜨린 뒤: 이백이라는 숫자 */
  c8: [
    ROOF(shot({ set: 'lit', h: 20.5 }, [N, '참사 한 달 전.'], [18, '그것은 곁에서 심장이 멎을 때마다 한 번씩 뜁니다. 쥐 한 마리에 한 번. 사람 하나에 한 번.'], [19, '깨우려면.'], [18, '이백. 한꺼번에. 그러면 스스로 뛰기 시작합니다.'], [19, '내 심장은 석 달 남았다더군, 박사. 이백이면 싼 값이야.', 0.5], [18, '객석이 모자라면 제 쪽에서 보태지요. 천문대 직원의 가족들에게 초대권을 돌리겠습니다.', 0.6]), 19, 18),
    {
      t: 12.6, set: 'burn', h: 21, cam: [C(20, 13, 29), C(22, 19, 32), C(0, 7, 0), C(0, 11, 0), 50],
      say: [[0.5, N, '깨어난 심장은 곁의 박동을 모두 삼켰다.'], [4.6, N, '삼키지 못한 것이 다섯 있었다. 제 목숨이 아니라 남의 목숨 때문에 뛰던 심장이었다.']],
      fx: [[1.2, () => (surface(K.column, C(0, 0, 0), { size: 4, x: V(0, 60, 0), c: 0xa02cff, life: 9 }), surface(K.column, C(0, 0, 0), { size: 1.5, x: V(0, 60, 0), c: 0xe8d0ff, life: 9 }), flash(C(0, 5, 0), 0xa050ff, 9), sfx('star', null, 1.4), sfx('heart', null, 1.6), (G.shake = 0.8))], ...[0, 1, 2, 3, 4].map((i) => [2.6 + i * 0.35, (sh) => ((sh.shards ??= []).push({ p: C(0, 8, 0), v: V(sin(i * 1.257) * 11, 9, Math.cos(i * 1.257) * 11 + 6), c: CHARS[i].col[4] }), sfx('orb', null, 1.2, 0.8 + i * 0.12))])],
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
    { ...shot({ set: 'ruin', h: 4.6, cam: [C(3.2, 1.5, 8.6), C(2.8, 1.6, 8.2), C(-0.2, 1.3, 4), C(-0.2, 1.3, 4), 42] }, [4, '우리 안의 조각은 그가 삼키지 못한 다섯 박자예요. 그 다섯이 없으면 그의 심장은 오래 못 버텨요.'], [4, '그러니 하나씩 찾아올 거예요. 흩어져 있으면 하나씩 빼앗기고요.']), cast: [{ w: 4, p: C(1.6, 0.14, 4.6), y: -1.2 }, { w: 0, p: C(-0.7, 0.14, 3.6), y: 1 }, { w: 1, p: C(-2.6, 0.14, 5), y: 1.6 }, { w: 3, p: C(-0.9, 0.14, 5.4), y: 1.7 }], each: still }, // 카르돈은 카젠의 왼쪽 옆: 넓은 화면에서 카젠 뒤에 가려지지 않게
    { ...shot({ set: 'ruin', h: 4.8, at: 1.4, cam: [C(-2.2, 1.6, 7.8), C(-1.9, 1.6, 7.4), C(0.6, 1.4, 4.2), C(0.4, 1.4, 4.2), 40] }, [2, '용서한 거 아니야.'], [0, '안다.'], [2, '리오는 내 손을 놓지 않았어. 나도 이 일을 놓지 않을 거고. 그뿐이야.'], [0, '끝나면 내 발로 가겠다. 네가 정하는 곳으로.', 0.5], [2, '끝나고 말해.', 0.5]), cast: [{ w: 2, p: C(2.9, 0.14, 5.4), y: -1.8, go: (q) => (q < 1.3 ? [-1.2, -0.5] : [0, 0]) }, { w: 0, p: C(-0.6, 0.14, 3.8), y: 1.45 }] },
    card(2, 1),
    card(3),
  ],
  /* 네크로스를 쓰러뜨린 뒤: 아무도 앉지 않는 자리 */
  c9: [
    { t: 8, set: 'ruin', h: 5.4, cam: [C(-3, 2.4, 21), C(-4, 5, 24), C(0, 4, 0), C(0, 13, 0), 50], say: [[0.6, N, '검은 심장이 멎었다.'], [3.6, N, '이백열두 개의 박동이 제자리로 돌아갔다.']], fx: [[0.3, () => (flash(C(0, 3, 0), 0xffe0b0, 9), sfx('star', null, 1.2))], ...Array.from({ length: 10 }, (_, i) => [0.5 + i * 0.55, () => souls(i < 9 ? 21 : 23)])] }, // 모두 이백열둘
    // 무릎 꿇은 왕과 그 앞에 선 애셔. 처음에는 둘을 넓게 보고, 네크로스는 앞에서 혼자 잡는다(애셔의 어깨 너머로는 낮은 얼굴이 가린다)
    pair(shot({ set: 'ruin', now: 1, h: 5.6, at: 2.4, cam: [C(3, 1.4, 7), C(2.6, 1.35, 6.6), C(0, 1.15, 3.6), C(0, 1.15, 3.6), 38] }, [19, '다섯 박자. 고작 다섯 박자가 모자랐구나.', 0, -1], [0, '남을 위해 뛰는 심장은 삼킬 수 없답니다. 영감님의 박사가 그렇게 적었더군요.'], [19, '내가 가면 그 자리가 빈다. 헬은 누가 잇느냐.', 0.6, -1], [0, '그 자리에는 이제 아무도 앉지 않습니다, 영감님.']), { w: 0, p: C(0.95, 0.14, 3.4), y: -1.4 }, { w: 19, p: C(-0.95, 0.14, 3.8), y: 1.75, down: 1, hurt: 1 }),
    // 촛불 앞에 선 다섯. 저마다 죽은 이에게 말한다(듣는 사람 없음). 카젠만 카르돈을 본다. 마지막 말 뒤에 넓은 화면으로 돌아와 다섯을 한 번 더 본다
    { ...((s) => ({ ...s, t: s.t + 2 }))(shot({ set: 'ruin', h: 7.6, at: 2.4, cam: [C(0.9, 1.5, 17), C(0.4, 1.55, 16.2), C(0, 1.3, 11), C(0, 1.3, 11), 40] }, [2, '막을 내릴게, 모두들. 오래 기다렸지.', 0, -1], [4, '둘째 장, 셋째 줄부터 다섯째 줄. 이제 그만 읽어도 되겠어요.', 0, -1], [1, '보고서를 새로 써야겠군. 이번에는 지울 문장이 없다.', 0, -1], [3, '제 이름은 산 사람 쪽에 적어 주십시오, 형사님.', 0, 1])), cast: five(11, { 1: { y: -1 }, 3: { p: C(1.4, 0.14, 10.9), y: 1.05 }, 4: { y: 0.2 } }), each: still },
    LOT2(shot({ h: 7.9 }, [0, '약속대로다. 어디로 가면 되지.'], [2, '옥상. 이 도시에는 아직 잠긴 문이 많아. 여는 손이 모자라.', 0.8]), 2, 0),
    { t: 9.4, set: 'ruin', h: 8.1, cu: false, cam: [F(-0.2, 1.8, 7), F(-0.4, 2.6, 8.4), F(-2.6, 1.2, -6), F(-2.6, 1.6, -6), 46], say: [[0.6, N, '네온하르트의 밤에는 이제 주인이 없다.'], [4.8, N, '지키는 사람이 다섯 있을 뿐이다.']], cast: [0, 1, 2, 3, 4].map((i) => ({ w: i, p: F(-2.4 + [0, 2.1, -2.1, 1, -1][i], 0, 1 + [0, 0.5, 0.5, 0.2, 0.2][i]), y: PI })) },
    { t: 5.4, set: 'ruin', h: 6.6, black: true, role: ['HEART OF HERO', '남을 위해 뛰는 심장은 멎지 않는다'] },
  ],
};
/* 표정: 대사에 실린 감정(models.js 의 FEEL). 장면 → 대사의 앞머리 → [말하는 얼굴, 듣는 얼굴]. 영웅의 얼굴만 움직이고(간부의 말과 해설에는 듣는 얼굴만 적는다. 해설을 듣는 얼굴은 그 샷의 첫 배우), 감정이 실린 줄에만 붙인다.
   대사를 고치면 앞머리도 맞춘다(어긋난 앞머리는 test/talecam.mjs 가 잡는다). 줄의 여섯째 값으로 들어간다 */
export const ACTING = {
  open: { '휴전하는 날에': ['firm'], '음악 소리가 난다': ['shock'], '위에 사람이 있다는': ['anger'], '접는다. 선부터': ['firm'] },
  hero0: { '달무리 참사 일 년': [, 'sad'], '이백열둘.': ['sad'], '끝까지 읽는 데': ['guilt'], '영감은 내가': ['wry'], '가방을 든 손은': ['firm'] },
  hero1: { '문이 밖에서 잠겨': ['firm'], '그날 밤 저는 천막': ['sad'], '배지는 두고': ['firm'] },
  hero2: { '그녀는 천막에서': [, 'broken'], '놓지 않았어, 리오': ['broken'], '문을 잠근 사람을': ['firm'] },
  hero3: { '달무리 서커스 마지막 공연': [, 'shock'], '아니야. 아니야': ['shock'], '전기는 나를': ['firm'], '이제 어느 선을': ['anger'] },
  hero4: { '엄마! 이제 그네': [, 'warm'], '엄마는 오늘 별': ['warm'], '응. 아홉 시에': [, 'warm'], '표는 선생님이': ['warm'], '그녀는 언덕길': [, 'broken'], '별은 떨어지지': ['sad'], '끝까지 볼게요': ['firm'] },
  c2: { '설계도에서 운반한': ['firm', 'guilt'], '애셔. 형님 이름': ['anger', 'guilt'], '너는 팔 분': ['firm', 'sad'], '형님은 제시간에': ['wry', 'guilt'], '그래. 그래도 터졌다': ['guilt'], '헬을 무너뜨릴': ['firm'], '우리가 한 일은': ['firm'], '그 때라는 게': ['wry'] },
  c3: { '단장님은 나를': ['sad'], '그런 사람이 문에': ['firm'], '빚이 있었대요': ['wry'] },
  c4: { '그럼 저는 그때': ['shock'], '유죄를 받지': [, 'broken'], '그 배에 탄 증인이': ['sad', 'guilt'], '한 명도 못 내렸습니다': ['broken'], '신문에는 당신이': ['firm', 'guilt'], '이은 건 맞습니다': ['guilt'], '그 말을 한 입부터': ['firm'] },
  c5: { '그건 산 놈한테': ['anger'] },
  c6: {
    '가방을 든 손이': ['shock', 'guilt'], '그래. 나였다': ['guilt', 'broken'], '언제부터 알고': ['anger', 'guilt'], '처음부터.': ['guilt', 'anger'], '일 년을 찾았어': ['anger', 'guilt'], '빈 창고라고 들었다': ['broken'], '문 앞에서 멈췄다고': ['broken', 'broken'],
    '명단 둘째 장': ['sad', 'guilt'], '안다.': ['guilt'], '나는 놀라지 않았다': ['firm'], '하지만 저 둘한테는': ['firm', 'guilt'],
  },
  c7: { '압니다. 수갑을': ['wry'], '달아나면 진짜': ['sad'], '이번에는 내가': ['firm'] },
  c8: { '우리 안의 조각은': ['firm'], '용서한 거 아니야': ['firm', 'guilt'], '안다.': ['guilt'], '리오는 내 손을': ['sad', 'guilt'], '끝나면 내 발로': ['firm'], '끝나고 말해': ['firm'] },
  c9: { '남을 위해 뛰는 심장은': ['firm'], '그 자리에는 이제': ['firm'], '막을 내릴게': ['sad'], '둘째 장, 셋째 줄': ['sad'], '보고서를 새로': ['firm'], '제 이름은 산 사람': ['warm'], '약속대로다': ['guilt'], '옥상. 이 도시에는': ['warm', 'shock'] },
};
for (const n in ACTING) for (const k in ACTING[n]) for (const s of SCENE[n]) for (const L of s.say || []) if (L[2].startsWith(k)) L[5] = ACTING[n][k];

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
const castKey = (s, c) => (c.w > 9 && s.now ? -c.w : c.w);
const whoIn = (n) => [...new Set(SCENE[n].flatMap((s) => (s.cast || []).map((c) => castKey(s, c))).concat())];
export async function prep(n) {
  casts[n] ??= Promise.all(
    whoIn(n).map(async (w) => {
      if (w < 0 || w > 9) {
        const k = Math.abs(w) - 10,
          m = w > 0 && manRig(k);
        if (m) return [w, { boss: m, man: m.man }]; // man: 얼굴을 잡을 때 넓히는 배율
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
  ).then((L) => new Map(L));
  if (SCENE[n].some((s) => s.props)) await loadStory(); // 소품이 단순한 도형으로 먼저 보였다가 바뀌지 않게
  return casts[n];
}
const MID = V(6, 1, -30); // 도시를 채우는 가운데: 천막과 옥상 사이
// n 장면을 튼다. 끝나거나 건너뛰면 done
export async function play(n, done) {
  stopTale();
  const me0 = (run = { n, shots: SCENE[n], i: -1, t: 1e9, wait: 0.5, done, was: { rain: T.rain, wet: T.wet, cloud: T.cloud, fog: T.fog } });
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
  G.tale = G.taleP = G.dof = G.rimAt = null;
  Object.assign(T, r.was);
  G.viewH = null;
  casts[r.n]?.then((c) => {
    for (const a of c.values()) a && (a.boss || a.R).dispose();
  });
  delete casts[r.n];
  circus('ruin');
  house(true);
  dress();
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
export const peek = () => run; // 점검용: 상영 중인 값(배우, 말하는 사람)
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
  headOf = (x, o) => joint(x, 'head').getWorldPosition(o),
  wrap = (a) => a - Math.round(a / (2 * PI)) * 2 * PI,
  yawOf = (x) => x[0].s?.yaw ?? x[1].y; // 샷 안에서 몸을 돌렸으면 돌린 방향
// i 번째 줄을 말할 사람에게 카메라가 간다. 듣는 사람은 바로 앞에 말한 사람, 없으면 가장 가까운 사람
const STRICT = /^(open|c[5-9])$/, // 이 장면들은 어깨 너머 컷을 더 가려서 쓴다(그렇게 찍어 확인한 장면들)
  LEAD = 0.28, // 말하는 사람이 바뀔 때 카메라는 이만큼 먼저 간다(입을 떼기 전의 얼굴)
  OPEN = 2.3; // 샷의 처음 이만큼은 넓은 화면으로 자리를 보여 준다
function cue(r, s, i) {
  const [q, w, text, to] = s.say[i],
    sp = typeof w === 'number' ? r.acts.find((x) => x[1].w === w && !x[1].swing) || null : null,
    D = talkT(text),
    end = q + D + 0.3;
  if (sp && sp !== r.sp) r.ls = r.sp || r.acts.filter((x) => x !== sp).sort((a, b) => a[2].distanceToSquared(sp[2]) - b[2].distanceToSquared(sp[2]))[0] || null;
  if (to !== undefined) r.ls = r.acts.find((x) => x[1].w === to) || null; // 줄에 듣는 사람을 적었으면 그 사람을 본다(없는 번호면 혼잣말)
  r.sp = sp;
  r.spT = q;
  r.spD = D;
  r.rev = s.say[i][4];
  r.spE = (s.say[i + 1]?.[0] ?? s.t) - end > 1.3 ? end : 1e9; // 말이 끝나고 틈이 길면 넓은 화면으로 돌아간다
  r.beat = sp ? [q + 0.1, ...[...text].flatMap((ch, j) => (/[.,?!]/.test(ch) && j < text.length - 3 ? [q + 0.125 * (j + 1) + 0.12] : []))] : []; // 말의 마디: 첫마디와 쉼표, 마침표 뒤
}
// 카메라가 서는 쪽(_s 의 어느 편인가): 넓은 화면의 카메라(_m)가 있는 쪽으로 처음 한 번 정하고, 같은 자리의 같은 사람들에게는 장면이 끝날 때까지 넘지 않는다
function side(r, a, b, o) {
  const k = [a, b].filter(Boolean).map((x) => `${x[1].w}:${x[2].x.toFixed(0)},${x[2].z.toFixed(0)}`).sort().join('|'),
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
    eye.position.y = big ? H.y + 0.04 + clamp((L.y - H.y) * 0.5, -0.45, 0.35) : Math.max(L.y, H.y - 0.25) + 0.1; // 곁에서 잡을 때는 듣는 사람의 눈높이 쪽으로: 큰 사람은 올려다보고 작은 사람은 내려다본다
    _q.copy(H).addScaledVector(_s, -sg * 0.12);
  } else {
    // 혼자 말할 때는 얼굴 앞에서 비스듬히
    _s.set(_f.z, 0, -_f.x);
    sg = side(r, sp, null, H);
    eye.position.copy(H).addScaledVector(_f, 1.75).addScaledVector(_s, sg * 0.75);
    eye.position.y = H.y + 0.03;
    _q.copy(H);
  }
  _q.y = H.y + (sp[0].boss ? 0.02 : -0.04); // 간부는 머리 위에 솟은 것(굴뚝, 왕관)이 잘리지 않게 위를 더 둔다
  eye.position.lerp(H, Math.min(0.07, u * 0.009)); // 말하는 동안 아주 천천히 다가간다
  if (!CALM) eye.position.add(_p.set(sin(G.clock * 1.1) * 0.006, sin(G.clock * 1.7 + 1) * 0.005, 0));
  eye.lookAt((G.taleQ = _q));
  // 어깨 너머는 긴 렌즈로 당겨 마주 보는 두 컷의 얼굴 크기를 맞춘다(멀리 선 사람은 더 당긴다). 간부는 모자와 뿔까지 담기게 가까울수록 넓게 잡는다(물러서면 듣는 사람의 몸이 화면을 가린다)
  const far = eye.position.distanceTo(H),
    giant = sp[0].boss && !sp[0].man; // 사람 모습의 간부는 스스로 빛나는 거인이 아니라 보통 사람처럼 잡고 얼굴 빛을 준다
  eye.fov = fit(Math.max(L && !big ? clamp(Math.atan(0.53 / far) * 114.6, 15, 22) : 33 * (sp[0].man || 1), giant ? Math.atan(0.64 / far) * 114.6 : 0)); // 사람 모습의 간부가 혼자 말할 때는 cast.js 의 man 값만큼 넓게 잡는다
  G.dof = [far, 0.013, 0.3];
  _d.subVectors(eye.position, H).setY(0).normalize();
  if (s.set !== 'burn' && !giant) flash(_k.copy(_d).applyAxisAngle(UP, -sg * 0.8).multiplyScalar(1.9).add(H).setY(H.y - 0.4), 0xffe2c4, 0.3); // 간부는 스스로 빛나서 더하면 하얗게 날아간다
  RIM[0].copy(_d).applyAxisAngle(UP, sg * 0.55).multiplyScalar(-10).add(H).setY(H.y + 6);
  RIM[1].copy(H);
  RIM[2] = giant ? 0.8 : 2.1;
  G.rimAt = RIM;
}
// 시선: 말하는 사람은 듣는 사람을, 나머지는 말하는 사람을 본다. 말하는 동안에는 고개가 조금씩 움직이고, 듣는 사람은 마디가 끝날 때마다 한 박자 늦게 조금 끄덕인다
function gaze(x, r, q, dt) {
  const [a, c] = x,
    head = joint(x, 'head'),
    to = r.sp === x ? r.ls : r.sp;
  if (!head || c.swing || a.s?.down > 0) return;
  let gy = 0,
    gp = 0;
  if (to && to !== x) {
    headOf(to, _l);
    head.getWorldPosition(_h);
    gy = wrap(Math.atan2(_l.x - _h.x, _l.z - _h.z) - yawOf(x));
    gp = clamp(Math.atan2(_l.y - _h.y, Math.hypot(_l.x - _h.x, _l.z - _h.z)), -0.4, 0.4);
    if (Math.abs(gy) > 1.9) gy = gp = 0; // 등 뒤는 돌아보지 않는다
    gy = clamp(gy, -1.15, 1.15);
  }
  const k = 1 - Math.exp(-5 * dt),
    ut = q - r.spT;
  a.gy = (a.gy || 0) + (gy - (a.gy || 0)) * k;
  a.gp = (a.gp || 0) + (gp - (a.gp || 0)) * k;
  if (a.R) a.R.look = to && to !== x ? [gy - a.gy * 0.85, gp - a.gp * 0.8] : null; // 고개가 돌고 남은 각도는 눈이 마저 본다(models.js 의 faceOf)
  if (to && to !== x) head.rotation.y *= 0.25; // 마주 선 사람이 있으면 서 있을 때의 두리번거림을 줄인다
  joint(x, 'neck')?.rotateY(a.gy * 0.35);
  head.rotateY(a.gy * 0.5);
  head.rotateX(-a.gp * 0.8 + (r.sp === x && ut > 0 ? sin(ut * 6.3) * 0.016 + sin(ut * 9.7 + 1) * 0.01 + 0.05 * Math.min(1.2, r.beat.reduce((m, t) => m + bump(q - t), 0)) : r.ls === x ? 0.04 * Math.min(1.2, r.beat.reduce((m, t, i) => m + (i ? bump(q - t - 0.4) : 0), 0)) : 0));
}
/* 몸짓: 자세 위에 얹는다. 말하는 사람은 듣는 사람 쪽으로 조금 기울며 말의 마디마다 손과 고개가 따라 움직인다. 간부는 무게를 천천히 옮겨 싣는다 */
const GEST = [0.5, 0.4, 1, 0.9, 0.6], // 애셔와 카르돈은 손을 아끼고 제피라와 카젠은 손이 먼저 나간다
  bump = (u) => (u > 0 ? (u / 0.24) * Math.exp(1 - u / 0.24) : 0); // 0.24초에 가장 크고 천천히 가라앉는다
function body(x, r, q, dt) {
  const [a, c] = x,
    J = a.boss ? a.boss.J : a.R.J,
    st = a.s || {};
  if (a.man || c.swing || st.down > 0 || st.fly || st.trick || st.over || (c.act && q > c.a - 0.2) || (st.v && st.v.lengthSq() > 0.04)) return; // 사람 모습의 간부는 제 몸짓을 스스로 한다(cast.js)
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
  const [q, , text, , , F] = s.say[i];
  if (!F) return;
  const ls = r.sp ? r.ls : r.acts[0]; // 해설이 흐르는 동안에는 화면의 첫 배우가 듣는 얼굴을 한다
  if (F[0] && r.sp) r.sp[0].fe = [F[0], q + talkT(text), 1];
  if (F[1] && ls) ls[0].fe = [F[1], q + talkT(text), 0.8];
}
// 말하는 동안은 온전히, 말이 끝나면 천천히 풀려 옅게 남는다(같은 자리의 대화가 이어지는 동안). 고개도 감정만큼 숙이거나 든다
function mien(x, q, dt) {
  const [a, c] = x,
    f = a.fe;
  if (!a.R) return;
  a.R.feel = f ? feel((a.ff ??= {}), f[0], f[2] * (1 - 0.6 * clamp((q - f[1]) / 1.6, 0, 1)), c.w) : null;
  a.nod += ((f ? a.ff.nod : 0) - a.nod) * (1 - Math.exp(-4 * dt));
  if (!c.swing && !(a.s?.down > 0)) a.R.head.rotateX(a.nod);
}
function film(eye, dt) {
  const r = run,
    ov = $('tale').classList;
  G.me.root.visible = G.me.scarf.visible = false;
  G.dof = G.rimAt = null;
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
      if (r.acts?.length && _k.length() < 14) G.dof = [eye.position.distanceTo(_q), 0.0055, 1.2]; // 넓게 찍을 때도 먼 배경은 조금 흐린다
      if (r.sp && r.t < r.spE && s.cu !== false && !(r.t >= s.aim) && r.t >= (s.open ?? OPEN)) close(eye, r, s, e);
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
    r.fx = r.say = r.cue = 0;
    r.sp = r.ls = null;
    r.beat = [];
    const s = r.shots[r.i];
    s.shards = null;
    if (r.set !== s.set) circus((r.set = s.set));
    house(!s.empty);
    dress(s.props);
    r.acts = (s.cast || []).map((c) => {
      const a = r.cast.get(castKey(s, c));
      if (a?.s) Object.assign(a.s, newState(), { swing: false });
      if (a) (a.gy = a.gp = a.nod = 0), (a.fe = null);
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
  T.fog = s.fog ?? r.was.fog;
  while (s.fx && r.fx < s.fx.length && q >= s.fx[r.fx][0]) s.fx[r.fx++][1](s);
  s.each?.(s, q, dt);
  if (s.set === 'burn' && (r.gawk = (r.gawk || 0) - dt) < 0) (r.gawk = 1), onlook();
  while (s.say && r.say < s.say.length && q >= s.say[r.say][0]) {
    const [t0, w, text] = s.say[r.say++],
      nx = s.say[r.say];
    talk(w, text, Math.min((nx ? nx[0] - (nx[1] !== w ? LEAD : 0) : s.t - 0.35) - t0, talkT(text) + 0.35)); // 다 읽을 만큼만 띄운다. 말이 없는 동안은 자막도 없다
    const who = typeof w === 'number' ? r.acts.find((x) => x[1].w === w && !x[1].swing) : null;
    if (who?.[0].R) who[0].R.say = [text, talkT(text)]; // 말하는 배우의 얼굴이 읽는 값(models.js 의 faceOf). 카메라는 먼저 가도 입은 자막과 함께 뗀다
  }
  while (s.say && r.cue < s.say.length && q >= s.say[r.cue][0] - (r.cue && s.say[r.cue][1] !== s.say[r.cue - 1][1] ? LEAD : 0)) cue(r, s, r.cue), mood(r, s, r.cue++); // 카메라는 말보다 한 박자 먼저 간다. 표정도 입을 떼기 전에 잡힌다
  for (const [w, a] of r.cast) {
    if (!a) continue;
    const on = r.acts.find((x) => x[0] === a);
    (a.boss || a.R).root.visible = !!on && q >= (on[1].a0 || 0);
    if (a.R) a.R.scarf.visible = a.R.root.visible && !!a.R.ch.ribbon;
    if (on) act(a, on[1], q, dt, on[2]);
  }
  for (const x of r.acts) body(x, r, q, dt), gaze(x, r, q, dt), x[1].f?.(x[0], q), mien(x, q, dt);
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
    const k = BOSS[c.w - 10],
      L = a.man && run?.shots[run.i]?.say?.findLast((x) => x[0] <= q); // 사람 모습은 제 대사 동안 입과 손이 움직인다
    a.boss.pose({ p: at, yaw: c.y, sp: (v.length() * k.tall) / 1.9, act: c.act && q > c.a ? c.act : null, at: q - (c.a || 0), w: c.wt || 1, down: c.down || 0, air: 0, hurt: c.hurt || 0, say: !!L && L[1] === c.w && q < L[0] + talkT(L[2]) }, dt); // down 무릎 꿇음, hurt 부서진 정도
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
  if (R.in) R.in.idle = Math.min(R.in.idle, 3.4); // 서 있을 때의 버릇(가면을 짚고, 기지개를 켜는)은 대화 한가운데에 나오면 안 된다
  pose(R, dt);
  updateRope(R, dt);
  updateScarf(R, dt);
  if (q > 0) updateFx(R, dt);
}
export const sceneName = (n) => (n === 'open' ? '서막. 아홉 시' : n[0] === 'h' ? CHARS[n[4]].name : BOSS[n[1]].ko);
// 다시 볼 수 있는 장면: 서막과 영웅의 과거, 쓰러뜨린 간부까지
export const seen = (n, won) => ALL || n[0] !== 'c' || +n[1] < won;
export const part = () => PART[Math.max(0, partOf(Math.min(9, next())))];
export { manRig }; // 점검과 촬영에서 쓴다
