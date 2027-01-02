// 레이드 빌런 열 명: 수치, 공격, 몸짓. 모델은 assets/boss_<id>.glb (tools/char/boss_*.py), 진행은 raid.js
import * as THREE from 'three';
import { FOOT, G, PI, S, V, clamp, cos, damp, lerp, sin } from './core.js';
import { scene, warm } from './view.js';
import { loadBoss, modelBody } from './models.js';
import { scorch } from './rig.js';
import { blast, emit, fire, K, line as streak, rv, spark, splash, star, surface } from './fx.js';

/* 공격 틀. r 반경, w 예고 시간, d 피해(레벨 1 기준), n 개수, sp 개수 사이 간격, ps 몸짓
   circle 한 곳 / rain 여러 곳 / throw 던지기 / pool 남는 장판 / cone 부채꼴 / nova 둘레 / line 직선 / beam 도는 광선 / pull 끌어당김 뒤 폭발 / leap 뛰어내리기 / call 부하 */
const A = (k, ko, o) => ({ k, ko, w: 1.1, n: 1, sp: 0.16, ps: 'smash', ...o });
const circle = (ko, r, d, o) => A('circle', ko, { r, d, max: 16, ...o }),
  rain = (ko, n, r, d, o) => A('rain', ko, { n, r, d, ps: 'raise', hi: 1, max: 70, ...o }),
  cone = (ko, r, arc, d, o) => A('cone', ko, { r, arc, d, w: 0.95, ps: 'sweep', max: r * 0.9, ...o }),
  nova = (ko, r, d, o) => A('nova', ko, { r, d, w: 1.6, ps: 'stomp', max: r * 0.8, ...o }),
  line = (ko, r, len, d, o) => A('line', ko, { r, len, d, w: 1.15, ps: 'smash', max: len * 0.8, ...o }),
  beam = (ko, len, d, o) => A('beam', ko, { r: 1.5, len, d, w: 1.5, t: 2.6, turn: 1.9, ps: 'point', max: len * 0.8, ...o }),
  pool = (ko, n, r, d, o) => A('pool', ko, { n, r, d, t: 7, sp: 0.2, ps: 'raise', max: 26, hi: 1, ...o }),
  toss = (ko, n, r, d, o) => A('throw', ko, { n, r, d, w: 1.25, sp: 0.3, ps: 'toss', max: 70, min: 6, hi: 1, ...o }),
  pull = (ko, r, d, o) => A('pull', ko, { r, d, w: 2.2, ps: 'gather', max: r * 0.9, ...o }),
  leap = (ko, r, d, o) => A('leap', ko, { r, d, w: 1.35, ps: 'jump', min: 9, max: 80, hi: 1, ...o }),
  call = (ko, n) => A('call', ko, { n, w: 1.2, ps: 'roar', max: 90, r: 3 });
// el 속성, tall 키(m), rad 몸 반경, sp 걷는 속도, way 등장 방식, st 서 있는 자세, fav 주로 주는 재료, last 는 체력 절반부터 쓰는 공격
export const BOSS = [
  { id: 'volga', ko: '볼가', sub: '부두의 밀수선장', lv: 1, el: 'sea', c: 0x4fc3d9, tall: 6.5, rad: 1.9, sp: 3.4, hp: 0.9, way: 'rise', st: 'brute', fav: [0, 3], text: '일 년 전 서커스 밑으로 폭약 서른 상자를 실어 나른 밀수선장. 가라앉은 배의 닻을 한 손으로 휘두릅니다.', atk: [cone('닻 휘두르기', 10, 2.5, 22), circle('닻 내려찍기', 5.5, 26), line('갑판 가르기', 3, 36, 20)], last: rain('폭뢰 투하', 5, 3.8, 18) },
  { id: 'morten', ko: '모르텐', sub: '네크로스의 주치의', lv: 3, el: 'poison', c: 0x9fd84a, tall: 6.6, rad: 1.5, sp: 3.8, hp: 0.85, way: 'portal', st: 'stoop', fav: [4, 1], text: '불이 나기 하루 전에 사망 진단서를 미리 써 둔 의사. 구급차로 골목을 막아 소방차가 들어오지 못하게 했습니다. 싸울 때는 독이 섞인 공기를 조심하세요.', atk: [pool('역병 웅덩이', 3, 4, 5), cone('독 안개 분무', 13, 1.1, 20), toss('약병 투척', 3, 3.6, 18)], last: call('감염된 하수인', 3) },
  { id: 'vargon', ko: '바르곤', sub: '제련소 주인', lv: 5, el: 'fire', c: 0xff7a2a, tall: 6.8, rad: 2.1, sp: 3, hp: 1.1, way: 'fall', st: 'brute', fav: [0, 5], text: '천막 기둥이 안쪽으로 쓰러지도록 폭탄을 만든 기술자. 지금은 세 배로 큰 폭탄을 새로 만들고 있습니다. 가슴에 용광로를 달고 싸웁니다.', atk: [circle('용광 망치', 6.2, 30, { w: 1.3 }), rain('쇳물 비', 6, 3.4, 17), nova('모루 지진', 12, 28)], last: beam('불길 가르기', 26, 10) },
  { id: 'belador', ko: '벨라도르', sub: '달무리 서커스 단장', lv: 8, el: 'string', c: 0xff5f8a, tall: 6.4, rad: 1.3, sp: 4.4, hp: 0.9, way: 'portal', st: 'royal', fav: [1, 6], text: '빚을 갚고 새 극장을 받는 대가로 천막 문 여섯 개를 밖에서 잠근 단장. 하나 남은 곡예사 제피라를 일곱 살 때부터 키운 사람이기도 합니다.', atk: [line('실 칼날', 1.5, 34, 19, { n: 3, fan: 0.42, ps: 'sweep' }), pull('실타래', 17, 26), call('인형 소환', 3)], last: beam('단두대의 실', 30, 11, { turn: 2.5 }) },
  { id: 'grach', ko: '그라흐', sub: '감옥선 빙하호 선장', lv: 10, el: 'ice', c: 0x9fe4ff, tall: 7.2, rad: 2.2, sp: 2.9, hp: 1.15, way: 'fall', st: 'brute', fav: [3, 7], text: '증언하려던 유가족 열아홉 명과 가시회 조직원 마흔 명을 태우고 나가 빈 배로 돌아온 선장. 재판도 받지 않은 카젠을 전기의자에 앉힌 사람입니다.', atk: [line('빙하 균열', 2.6, 40, 24), cone('서리 숨', 14, 1.2, 24, { w: 1.2, ps: 'roar' }), rain('고드름 낙하', 7, 3.2, 18)], last: leap('빙산 낙하', 9.5, 34) },
  { id: 'roselin', ko: '로젤린', sub: '가시회의 두목', lv: 13, el: 'thorn', c: 0xff3f6a, tall: 6.6, rad: 1.6, sp: 3.8, hp: 0.95, way: 'rise', st: 'royal', fav: [4, 5], text: '빚을 없애 준다는 말에 서커스 자리와 부하 마흔 명을 헬에 넘긴 두목. 온실의 가시덩굴을 손발처럼 부립니다.', atk: [line('가시 뿌리', 1.8, 32, 21, { n: 4, fan: 0.5, ps: 'raise' }), pool('가시밭', 3, 4.6, 8), cone('덩굴 채찍', 13, 1.5, 24)], last: rain('장미 창', 9, 3, 20) },
  { id: 'azar', ko: '아자르', sub: '헬의 새 넘버 2', lv: 16, el: 'sand', c: 0xffc862, tall: 6.4, rad: 1.5, sp: 5.4, hp: 0.95, way: 'rise', st: 'lean', fav: [1, 0], text: '애셔가 동생처럼 가르친 칼잡이. 그날 밤 애셔의 등을 찌르고 다음 날 그 자리에 앉았습니다. 모래 속에서 튀어나오니 발밑을 보세요.', atk: [cone('모래칼 난무', 8.5, 2.8, 22, { w: 0.7 }), leap('모래 도약', 6.5, 26, { w: 1.1 }), pool('모래 늪', 2, 5.5, 7, { suck: 5 })], last: line('모래바람 가르기', 1.6, 26, 22, { n: 6, fan: 1.047, w: 1.35, ps: 'sweep' }) },
  { id: 'kairon', ko: '카이론', sub: '경찰청장', lv: 20, el: 'bolt', c: 0xffe95a, tall: 7, rad: 1.8, sp: 3.8, hp: 0.9, way: 'fall', st: 'royal', fav: [2, 6], text: '카르돈의 지원 요청을 묵살하고 카젠을 범인으로 만든 경찰청장. 헬에서 돈을 받으면서 헬의 약점도 금고에 모아 두었습니다. 벼락을 부립니다.', atk: [rain('심판의 벼락', 8, 3.2, 22, { w: 0.95 }), line('뇌창', 2, 44, 27, { ps: 'toss' }), nova('방전', 13, 30)], last: beam('전류 채찍', 30, 13, { turn: -2.6 }) },
  { id: 'orbia', ko: '오르비아', sub: '천문대장', lv: 25, el: 'star', c: 0xb08aff, tall: 6.8, rad: 1.6, sp: 4, hp: 1, way: 'portal', st: 'royal', float: 0.9, fav: [6, 3], text: '땅 밑의 검은 돌을 찾아 네크로스에게 알려 준 천문대장이자 셀레인의 스승. 모자란 스무 명을 채우려고 제자에게 서커스 표를 주었습니다.', atk: [pull('중력 붕괴', 20, 32), toss('건물 잔해 투척', 4, 4.4, 24), rain('별똥별', 8, 3.4, 22)], last: line('별자리 가르기', 1.7, 34, 28, { n: 8, fan: 0.785, w: 1.7, ps: 'raise' }) },
  { id: 'necros', ko: '네크로스', sub: '헬의 보스', lv: 30, el: 'void', c: 0xa02cff, tall: 7.8, rad: 2, sp: 4.2, hp: 1.3, way: 'portal', st: 'royal', fav: [9, 8], text: '죽는 것이 무서워 이백열두 명을 죽인 헬의 보스. 검은 돌을 심장 자리에 넣었지만 다섯 조각이 빠져 자꾸 멎습니다. 애셔를 아들처럼 키운 사람입니다.', atk: [cone('수확의 낫', 11, 2.7, 30), line('그림자 균열', 1.7, 38, 24, { n: 5, fan: 0.42 }), pull('심장 박동', 18, 34), rain('검은 비', 9, 3.4, 22)], last: beam('종말의 시선', 34, 15, { turn: 3 }) },
];
// 멀거나 높은 상대를 뛰어서 쫓는 도약. 누구나 쓴다
export const HOP = { k: 'leap', ko: '추격', r: 5, d: 20, w: 1.3, n: 1, sp: 0, ps: 'jump' };
// 공격 번호: 0부터 atk 와 last, 5 추격. 네크로스는 6부터 쓰러진 간부 아홉의 마지막 기술을 그 속성과 색 그대로 쓴다
BOSS.forEach((b) => {
  b.all = [...b.atk, b.last];
  b.all[5] = HOP;
});
BOSS[9].all.push(...BOSS.slice(0, 9).map((b) => ({ ...b.last, el: b.el, c: b.c })));

/* 속성 효과 */
const _p = V(),
  _v = V();
// 속성별 터짐. k 크기(0.2 아래는 장판 위에 흩날리는 잔결), hold 조각이 남는 시간의 배율
export function elFx(el, p, k = 1, hold = 1) {
  const n = (x) => Math.max(1, (x * k) | 0),
    big = k > 0.5,
    up = (m, c, size, sp, h, o) => {
      for (let i = 0; i < n(m); i++) emit(p, _v.set(rv() * sp, h * (0.4 + Math.random()), rv() * sp), { c: Array.isArray(c) ? c[i % c.length] : c, size, drag: 1, a: 0.95, ...o, life: (o.life || 1) * hold });
    },
    pillar = (h, c, life = 0.55, w = 0.9) => big && surface(K.column, p, { size: w * (0.6 + k * 0.5), x: V(0, h * (0.6 + k * 0.4), 0), c, life, a: 0.9 });
  if (el === 'fire') {
    fire(p, n(9), 2 + k * 2, 0.8 + k * 0.45, 5);
    spark(p, n(8), 7, null, 0xffa04a);
    pillar(5, 0xff6a1a);
  } else if (el === 'sea') {
    if (big) splash(p, 1.3 + k * 1.5);
    up(big ? 8 : 16, [0x9fd8e8, 0xe8fbff, 0x4fc3d9], 0.3, 4 * k + 1, 9, { k: K.drop, g: 15, drag: 0.4 });
    pillar(6, 0x4fc3d9, 0.6, 1.3);
  } else if (el === 'poison') {
    up(6, [0x7fae32, 0x55801f], 1.3, 1.6, 2.4, { k: K.smoke, grow: 1.7, life: 1.7, a: 0.55 });
    up(10, 0xc4ff5a, 0.26, 3.5, 5, { k: K.drop, g: 9 });
    pillar(3.4, 0x9fd84a, 0.7, 1.2);
  } else if (el === 'ice') {
    up(14, [0xe8faff, 0x8fd8ff, 0xc6f0ff], 0.2 + k * 0.14, 4.5, 7, { k: K.shard, g: 14, drag: 0.3 });
    if (big) up(3, 0xd8eef8, 1.4, 2.4, 1.4, { k: K.smoke, grow: 2, a: 0.45 });
    pillar(4.5, 0x9fe4ff, 0.7);
  } else if (el === 'thorn') {
    up(16, [0xff3f6a, 0xc01f44, 0xff8aa6], 0.26, 3.6, 5.5, { k: K.shard, g: 4, drag: 1.6, life: 1.7, swirl: 5 });
    // 땅에서 솟는 가시 줄기
    for (let i = 0; i < (big ? 5 : 0); i++) streak(p, _p.set(p.x + rv() * 1.6 * k, p.y + 1.5 + Math.random() * 3.4 * k, p.z + rv() * 1.6 * k).clone(), 0.34, i % 2 ? 0x2f7a3c : 0xa8234a, 0.6);
  } else if (el === 'sand') {
    up(8, [0xd8b070, 0xb98f55], 1.5, 4.5, 2.6, { k: K.smoke, grow: 1.9, drag: 1.8, a: 0.5, swirl: 5 });
    up(12, [0xffdf9a, 0xe0b060], 0.05, 7, 5, { k: K.streak, drag: 1.4, life: 0.8, swirl: 7 });
    pillar(5, 0xe0b060, 0.8, 1.5);
  } else if (el === 'bolt') {
    if (big) {
      _p.set(p.x + rv() * 3, p.y + 34, p.z + rv() * 3);
      streak(_p, p, 0.75, 0xffe95a, 0.24, 1);
      streak(_p, p, 0.3, 0xffffff, 0.16, 1);
      star(p, 1.2 + k * 0.8, 0xffe95a);
    } else streak(p, _p.set(p.x + rv() * 2, p.y + Math.random() * 1.6, p.z + rv() * 2), 0.22, 0xffe95a, 0.16, 1);
    spark(p, n(9), 9, null, 0xfff2a0);
  } else if (el === 'string') {
    for (let i = 0; i < (big ? 6 : 1); i++) {
      _v.set(rv(), Math.random() * 0.9, rv()).normalize().multiplyScalar(2 + 4 * k);
      streak(_p.copy(p).sub(_v).clone(), V().copy(p).add(_v), 0.07, i % 2 ? 0xffc0d2 : 0xff5f8a, 0.4);
    }
    if (big) star(p, 0.7 + k * 0.5, 0xff5f8a);
    up(9, [0xff8fb0, 0xff5f8a], 0.05, 5, 4, { k: K.streak, life: 0.6 });
  } else {
    const v = el === 'void',
      c = v ? 0x9a3aff : 0xb08aff;
    up(9, [c, v ? 0x5a1ab0 : 0xe6dcff], 0.06, 6, 5, { k: K.streak, life: 0.8, swirl: 5 });
    if (v) {
      up(4, 0x8a2cff, 0.6 + k * 0.5, 2.4, 4, { k: K.flame, life: 0.8, grow: 0.5, swirl: 2 });
      if (big) blast(p, 1 + k * 0.9, 0x8a2cff); // 보랏빛 힘이 터져 검은 연기로 식는다
    } else {
      up(8, [0xffffff, 0xcbb6ff], 0.24, 3.6, 4.5, { k: K.shard, g: -2, drag: 1.6, life: 1.3, swirl: 4 });
      if (big) star(p, 0.9 + k * 0.6, c);
    }
    pillar(6, c, 0.6);
  }
}

/* 몸짓. p 골반 s 허리 c 가슴 h 머리 [앞뒤, 좌우], L R 팔 [어깨 앞뒤, 벌림, 팔꿈치], l r 다리 [엉덩이, 벌림, 무릎]. 앞으로 드는 쪽이 음수 */
const STAND = {
  brute: { p: [0.1, 0], s: [0.2, 0], c: [0.16, 0], h: [-0.3, 0], L: [0.02, 0.5, -0.55], R: [0.02, 0.5, -0.55], l: [-0.32, 0.2, 0.5], r: [-0.22, 0.2, 0.42] },
  lean: { p: [0.04, 0.1], s: [0.14, 0], c: [0.1, 0.08], h: [-0.1, -0.12], L: [-0.25, 0.2, -0.75], R: [-0.1, 0.28, -0.5], l: [-0.26, 0.1, 0.34], r: [0.04, 0.12, 0.2] },
  stoop: { p: [0.1, 0.08], s: [0.28, 0], c: [0.22, 0.06], h: [-0.32, -0.1], L: [-0.55, 0.22, -1.0], R: [-0.3, 0.3, -0.6], l: [-0.36, 0.1, 0.5], r: [-0.06, 0.12, 0.36] },
  royal: { p: [-0.02, 0], s: [-0.04, 0], c: [-0.06, 0], h: [0.08, 0], L: [-0.15, 0.38, -0.5], R: [-0.3, 0.34, -0.85], l: [-0.1, 0.07, 0.14], r: [0.06, 0.07, 0.12] },
};
const ACT = {
  smash: [
    { p: [-0.12, 0], s: [-0.34, 0], c: [-0.3, 0], h: [0.1, 0], L: [-2.75, 0.1, -0.9], R: [-2.75, 0.1, -0.9], l: [-0.45, 0.2, 0.7], r: [0.2, 0.2, 0.5] },
    { p: [0.4, 0], s: [0.5, 0], c: [0.4, 0], h: [-0.5, 0], L: [-0.95, 0.02, -0.15], R: [-0.95, 0.02, -0.15], l: [-1.15, 0.24, 1.25], r: [-0.1, 0.24, 0.9] },
  ],
  sweep: [
    { p: [0.06, -0.5], s: [0.05, -0.5], c: [0, -0.5], h: [0, 1], L: [-0.6, 0.9, -1.1], R: [-0.7, 1.45, -0.7], l: [-0.5, 0.25, 0.7], r: [0.1, 0.25, 0.4] },
    { p: [0.14, 0.55], s: [0.16, 0.5], c: [0.1, 0.5], h: [-0.1, -0.7], L: [0.3, 0.8, -0.4], R: [-1.35, -0.45, -0.1], l: [-0.2, 0.28, 0.5], r: [-0.55, 0.28, 0.8] },
  ],
  raise: [
    { p: [-0.05, 0], s: [-0.12, 0], c: [-0.18, 0], h: [-0.25, 0], L: [-0.6, 0.5, -1.5], R: [-0.6, 0.5, -1.5], l: [-0.2, 0.16, 0.34], r: [0.08, 0.16, 0.26] },
    { p: [-0.08, 0], s: [-0.2, 0], c: [-0.28, 0], h: [-0.35, 0], L: [-2.7, 0.75, -0.3], R: [-2.7, 0.75, -0.3], l: [-0.1, 0.18, 0.18], r: [0.05, 0.18, 0.14] },
  ],
  toss: [
    { p: [-0.05, -0.45], s: [-0.2, -0.4], c: [-0.15, -0.4], h: [0.1, 0.9], L: [-1.4, 0.35, -0.3], R: [-2.2, 0.9, -1.7], l: [-0.6, 0.15, 0.6], r: [0.25, 0.15, 0.5] },
    { p: [0.24, 0.45], s: [0.35, 0.4], c: [0.25, 0.4], h: [-0.3, -0.6], L: [0.4, 0.4, -0.7], R: [-1.25, 0.02, -0.12], l: [-0.95, 0.16, 0.95], r: [0.4, 0.16, 0.3] },
  ],
  point: [
    { p: [0, -0.3], s: [0, -0.2], c: [0, -0.2], h: [0, 0.6], L: [-0.5, 0.4, -1.8], R: [-1.0, 1.15, -1.3], l: [-0.35, 0.15, 0.5], r: [0.15, 0.15, 0.4] },
    { p: [0.08, 0.1], s: [0.1, 0.1], c: [0.05, 0.05], h: [-0.1, -0.15], L: [-1.5, 0.2, -0.3], R: [-1.55, 0.04, -0.05], l: [-0.5, 0.16, 0.65], r: [0.2, 0.16, 0.35] },
  ],
  gather: [
    { p: [-0.08, 0], s: [-0.22, 0], c: [-0.25, 0], h: [-0.1, 0], L: [-1.2, 1.35, -0.3], R: [-1.2, 1.35, -0.3], l: [-0.12, 0.18, 0.2], r: [0.06, 0.18, 0.18] },
    { p: [0.3, 0], s: [0.4, 0], c: [0.35, 0], h: [0.1, 0], L: [-1.3, -0.3, -1.3], R: [-1.3, -0.3, -1.3], l: [-0.8, 0.22, 1.1], r: [-0.5, 0.22, 0.9] },
  ],
  stomp: [
    { p: [-0.1, 0], s: [-0.16, 0], c: [-0.1, 0], h: [0.15, 0], L: [-0.6, 1.1, -1.2], R: [-0.6, 1.1, -1.2], l: [-1.7, 0.2, 1.9], r: [0, 0.14, 0.3] },
    { p: [0.3, 0], s: [0.35, 0], c: [0.25, 0], h: [-0.35, 0], L: [-0.4, 0.9, -0.5], R: [-0.4, 0.9, -0.5], l: [-0.9, 0.28, 1.2], r: [-0.4, 0.28, 0.95] },
  ],
  jump: [
    { p: [0.1, 0], s: [0.1, 0], c: [-0.2, 0], h: [-0.1, 0], L: [-2.5, 0.35, -0.9], R: [-2.5, 0.35, -0.9], l: [-1.2, 0.2, 1.8], r: [-0.4, 0.2, 1.5] },
    { p: [0.45, 0], s: [0.45, 0], c: [0.3, 0], h: [-0.5, 0], L: [-0.8, 0.35, -0.2], R: [-0.85, 0.5, -0.75], l: [-1.45, 0.3, 1.9], r: [-0.9, 0.3, 1.8] },
  ],
  // 닻사슬을 두 손으로 감아 당긴다
  drag: [
    { p: [0.3, 0.2], s: [0.35, 0.15], c: [0.25, 0.1], h: [-0.4, -0.3], L: [-1.45, 0.05, -0.2], R: [-1.35, 0.05, -0.3], l: [-1.0, 0.22, 1.0], r: [0.35, 0.2, 0.4] },
    { p: [-0.2, -0.25], s: [-0.2, -0.2], c: [-0.15, -0.2], h: [0.15, 0.4], L: [-0.7, 0.25, -1.7], R: [-0.4, 0.4, -1.9], l: [-0.8, 0.26, 0.9], r: [-0.1, 0.26, 0.8] },
  ],
  // 가슴을 열어젖힌다
  open: [
    { p: [-0.12, 0], s: [-0.24, 0], c: [-0.32, 0], h: [-0.2, 0], L: [0.35, 0.95, -1.1], R: [0.35, 0.95, -1.1], l: [-0.5, 0.32, 0.75], r: [-0.2, 0.32, 0.6] },
    { p: [0.35, 0], s: [0.4, 0], c: [0.35, 0], h: [0.1, 0], L: [-0.9, 0.3, -1.5], R: [-0.9, 0.3, -1.5], l: [-0.8, 0.28, 1.1], r: [-0.4, 0.28, 0.9] },
  ],
  // 한 손을 높이 들어 판결을 내린다
  judge: [
    { p: [0, -0.15], s: [-0.06, -0.1], c: [-0.12, -0.1], h: [0.12, 0.3], L: [-1.1, 0.5, -0.4], R: [-3.0, 0.15, -0.12], l: [-0.25, 0.12, 0.3], r: [0.12, 0.12, 0.2] },
    { p: [0.14, 0.2], s: [0.2, 0.15], c: [0.15, 0.1], h: [-0.1, -0.2], L: [-0.2, 0.5, -0.8], R: [-1.3, 0.05, -0.05], l: [-0.55, 0.14, 0.6], r: [0.15, 0.14, 0.3] },
  ],
  // 낮게 숨었다가 찌른다
  stab: [
    { p: [0.3, -0.5], s: [0.35, -0.3], c: [0.2, -0.3], h: [-0.55, 0.8], L: [-0.7, 0.5, -1.2], R: [0.5, 0.35, -1.9], l: [-1.1, 0.25, 1.5], r: [0.1, 0.25, 1.0] },
    { p: [0.3, 0.5], s: [0.25, 0.35], c: [0.15, 0.3], h: [-0.4, -0.7], L: [0.5, 0.5, -0.6], R: [-1.6, 0.02, -0.05], l: [-1.2, 0.16, 1.0], r: [0.7, 0.16, 0.25] },
  ],
  roar: [
    { p: [0.15, 0], s: [0.3, 0], c: [0.3, 0], h: [0.25, 0], L: [-0.7, 0.2, -1.8], R: [-0.6, 0.6, -1.45], l: [-0.6, 0.22, 0.9], r: [-0.4, 0.22, 0.8] },
    { p: [-0.06, 0], s: [-0.12, 0], c: [-0.2, 0], h: [0.02, 0], L: [-0.25, 1.2, -0.65], R: [-0.25, 1.2, -0.65], l: [-0.35, 0.28, 0.5], r: [-0.2, 0.28, 0.45] },
  ],
  // 마지막 일격: 뒤로 젖혀졌다가 앞으로 고꾸라진다. 이어서 무릎을 꿇는다
  reel: [
    { p: [-0.2, 0.14], s: [-0.4, 0.12], c: [-0.36, 0.14], h: [-0.5, 0.25], L: [0.55, 0.95, -0.45], R: [0.3, 1.15, -0.35], l: [0.18, 0.22, 0.3], r: [-0.5, 0.24, 0.8] },
    { p: [0.24, -0.1], s: [0.32, 0], c: [0.28, 0], h: [0.3, 0.1], L: [-0.35, 0.5, -0.6], R: [-0.65, 0.32, -0.5], l: [-1.25, 0.2, 1.35], r: [-0.3, 0.2, 1.15] },
  ],
  kneel: [
    { p: [0.35, 0], s: [0.4, 0], c: [0.3, 0], h: [0.4, 0.1], L: [-0.45, 0.25, -0.5], R: [-0.9, 0.15, -0.35], l: [-1.85, 0.2, 1.6], r: [-0.3, 0.16, 1.7] },
    { p: [0.22, 0], s: [0.14, 0], c: [0.04, 0], h: [0.1, 0.1], L: [-0.45, 0.25, -0.5], R: [-0.55, 0.2, -0.45], l: [-1.3, 0.2, 2], r: [-0.17, 0.16, 1.7] }, // 고개를 든다(up): 마지막 말을 할 때. 세운 무릎과 무기 든 손은 얼굴을 가리지 않게 내린다
  ],
};
const KEYS = Object.keys(STAND.brute),
  smooth = (x) => x * x * (3 - 2 * x);

const SOLID = { value: 0 }; // rig.js 의 scorch 가 보는 uNear 자리에 늘 0 을 준다
export async function bossRig(k) {
  const q = BOSS[k],
    ci = await loadBoss(k, q.id);
  if (ci == null) return null;
  const b = modelBody(ci, (m, u, c) => scorch(m, u, c, SOLID), '#' + q.c.toString(16).padStart(6, '0')), // 보스는 카메라에 붙어도 비우지 않는다
    { root, J } = b,
    R = { S: { hp: 1, hpMax: 1, gasp: 0, down: 0, flin: 0, fight: true, atk: null, cast: null }, tl: V(), root },
    cur = Object.fromEntries(KEYS.map((n) => [n, [...STAND[q.st][n]]])),
    spin = [],
    _a = V();
  root.scale.setScalar(q.tall / 1.82); // 뼈대의 선 키 1.82m
  root.visible = false;
  scene.add(root);
  await warm(root).catch(() => {});
  const heart = root.getObjectByName('heart'); // 네크로스: 갈비뼈 안에서 뛰는 심장
  root.traverse((o) => /^spin[A-Z]/.test(o.name) && spin.push([o, o.quaternion.clone()])); // spin* 뼈: 늘 도는 장식(고리, 톱니)
  let ph = 0,
    off = 0,
    clock = 0,
    last = 0,
    sway = 0;
  return {
    root,
    J,
    b,
    step: false, // 이번 프레임에 발을 디뎠는지
    // m: { p, yaw, sp 속도, act, at 지난 시간, w 예고 시간, down, air, hurt 0~1 }
    pose(m, dt) {
      clock += dt;
      const base = STAND[q.st],
        fly = q.float || 0,
        g = clamp(m.sp / q.sp, 0, 1.2) * (fly ? 0.25 : 1),
        br = sin(clock * 1.7),
        T = {};
      ph += (m.sp * dt) / (0.33 * q.tall);
      for (const n of KEYS) T[n] = [...base[n]];
      // 걷기: 무거울수록 몸통이 크게 실린다
      const s = sin(ph * PI),
        c = cos(ph * PI),
        A = 0.5 * g;
      T.l[0] = lerp(T.l[0], -s * A - 0.12, g);
      T.r[0] = lerp(T.r[0], s * A - 0.12, g);
      T.l[2] = lerp(T.l[2], 0.22 + Math.max(0, c) * 0.95 * g, g);
      T.r[2] = lerp(T.r[2], 0.22 + Math.max(0, -c) * 0.95 * g, g);
      T.L[0] += s * 0.4 * g;
      T.R[0] -= (s * 0.22 + 0.12) * g; // 무기를 든 팔은 덜 흔들고 조금 벌려 다리에 걸리지 않게 한다
      T.R[1] += 0.16 * g;
      // 나간 다리 쪽 골반이 앞으로, 가슴은 나간 팔 쪽으로 돈다. 디딜 때마다 윗몸이 묵직하게 숙었다 펴진다
      T.p[1] -= s * 0.11 * g;
      T.s[1] += s * 0.06 * g;
      T.c[1] += s * 0.15 * g; // 더 돌면 늘어뜨린 무기가 배 앞을 쓸고 간다
      T.h[1] -= s * 0.1 * g;
      T.L[2] -= (1 - sin(ph * PI - 0.8)) * 0.2 * g; // 팔꿈치는 어깨보다 늦게 굽는다
      T.R[2] -= (1 + sin(ph * PI - 0.8)) * 0.07 * g;
      T.s[0] += br * 0.025 + g * (0.05 + 0.04 * cos(ph * 2 * PI + 0.6));
      T.c[0] += br * 0.03;
      T.L[1] += br * 0.03;
      T.R[1] += br * 0.03;
      if (fly) {
        T.l = [0.25 + br * 0.06, 0.05, 0.4];
        T.r = [0.05 - br * 0.05, 0.05, 0.55];
      }
      const act = m.down > 0 ? 'kneel' : m.act;
      let k = 7;
      if (act && ACT[act]) {
        const [a, z] = ACT[act],
          u = m.down > 0 ? 1 : clamp(m.at / m.w, 0, 1),
          hit = m.down > 0 ? 0 : smooth(clamp((m.at - m.w * 0.86) / (m.w * 0.14), 0, 1)),
          e = m.down > 0 ? 1 : smooth(clamp(u * 1.7, 0, 1)) * (1 - smooth(clamp((m.at - m.w - 0.55) / 0.6, 0, 1)));
        for (const n of KEYS) for (let i = 0; i < T[n].length; i++) T[n][i] = lerp(T[n][i], lerp(a[n][i], z[n][i], hit), e);
        k = hit > 0 && m.at < m.w + 0.3 ? 26 : 10;
      }
      const late = k > 20 ? 1 : 0.7; // 팔과 고개는 몸통보다 늦게 따라온다. 내려치는 순간에는 함께 나간다
      for (const n of KEYS) {
        const f = 1 - Math.exp(-k * (/[hLR]/.test(n) ? late : 1) * dt);
        for (let i = 0; i < T[n].length; i++) cur[n][i] += (T[n][i] - cur[n][i]) * f;
      }
      // 디딘 쪽 골반이 올라가고 몸이 그 발 위로 옮겨 간다. 어깨는 반대로 기운다
      sway = damp(sway, -c * 0.09 * g, 9, dt);
      J.pelvis.rotation.set(cur.p[0], cur.p[1], sway);
      J.spine.rotation.set(cur.s[0], cur.s[1], -sway * 0.75);
      J.chest.rotation.set(cur.c[0], cur.c[1], -sway * 0.7);
      J.neck.rotation.set(cur.h[0] * 0.4, cur.h[1] * 0.4, 0);
      J.head.rotation.set(cur.h[0] * 0.6, cur.h[1] * 0.6, 0);
      for (const X of ['L', 'R']) {
        const e = X === 'L' ? 1 : -1,
          a = cur[X],
          l = cur[X.toLowerCase()];
        J['sh' + X].rotation.set(a[0], 0, e * a[1]);
        J['cl' + X].rotation.set(0, sway * 0.6, e * clamp((a[1] - 0.8) * 0.4 + Math.max(0, -a[0] - 1.6) * 0.3, -0.1, 0.45));
        J['el' + X].rotation.set(Math.min(-0.03, a[2]), 0, 0);
        J['hip' + X].rotation.set(l[0], e * 0.08, e * l[1] - sway * 1.5);
        J['kn' + X].rotation.set(Math.max(0.03, l[2]), 0, 0);
        J['an' + X].rotation.set(clamp(-(l[0] + l[2] + cur.p[0]), -0.8, 0.7), 0, -e * l[1] * 0.7);
        for (let i = 0; i < 8; i++) b.fingers[X][i].rotation.z = (X === 'L' ? -1 : 1) * (X === 'L' && /raise|gather|point/.test(act) ? 0.35 : 0.85);
      }
      // 옷자락: 걸음과 움직임에 끌린다
      b.tails.forEach((t, i) => {
        const w = sin(clock * 2.1 + i * 1.3) * 0.05,
          kn = t.side === 0 ? Math.min(0, T.l[0], T.r[0]) * 0.2 : t.side === 2 ? Math.min(0, cur.l[0], cur.r[0]) * 0.8 : 0;
        t.g.rotation.set(w + kn + (t.side === 2 ? 0 : g * 0.25) - cur.p[0] * 0.6, 0, t.side === 0 || t.side === 2 ? w * 0.5 : t.side * 0.08);
      });
      heart?.scale.setScalar(1 + 0.13 * Math.max(0, sin(clock * (m.hurt > 0.6 ? 11 : 7))) ** 4);
      for (const [o, r0] of spin) o.quaternion.copy(r0).multiply(_q.setFromAxisAngle(_z.set(0, 0, 1), clock * (/B/.test(o.name) ? -0.9 : 0.55)));
      root.position.copy(m.p);
      root.position.x += cos(m.yaw) * sway * 0.45 * root.scale.x;
      root.position.z -= sin(m.yaw) * sway * 0.45 * root.scale.x;
      root.rotation.set(0, m.yaw, 0);
      root.updateMatrixWorld(true);
      // 가장 낮은 발이 땅에 닿게 한다
      let lo = 1e9;
      for (const X of ['L', 'R']) lo = Math.min(lo, J['an' + X].localToWorld(_a.set(0, -FOOT, -0.06)).y, J['to' + X].localToWorld(_a.set(0, -0.035, 0.06)).y, J['kn' + X].localToWorld(_a.set(0, 0, 0.07)).y); // 무릎 꿇을 때는 무릎
      off = m.p.y - lo;
      root.position.y += off + fly * (1 + br * 0.12) * (m.down > 0 ? 0.1 : 1);
      root.updateMatrixWorld(true);
      const foot = Math.floor(ph);
      this.step = !fly && g > 0.3 && foot !== last;
      last = foot;
      b.dmg.value = damp(b.dmg.value, m.hurt, 2, dt);
      R.S.hp = 1 - m.hurt * 0.7;
      R.S.flin = 0;
      b.drive(R, dt);
    },
    dispose() {
      scene.remove(root);
      for (const m of b.mats) m.dispose();
      root.traverse((m) => m.skeleton?.dispose());
    },
  };
}
const _q = new THREE.Quaternion(),
  _z = V();
