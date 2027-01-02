// 이야기 장면의 사람들: 조각을 받아 거인이 되기 전(일 년 전의 회상)의 간부 열 명, 사고 전의 다섯 영웅(20~24), 이름으로 부르는 조연과 임무의 인물(jobs.js).
// 시민의 몸(peopleSkin.js)에 옷을 입히고 소지품을 관절에 붙인다. 새 모델 파일은 없다. 몸짓은 acting.js 가 얹는다.
// bossRig 와 같은 모양({ root, J, pose, dispose })이라 장면 엔진(tale.js)이 간부 배우와 똑같이 다룬다
import * as THREE from 'three';
import { G, PI, clamp, sin } from './core.js';
import { scene } from './view.js';
import { BOSS } from './boss.js';
import { CAST } from './jobs.js';
import { PARTS, PEOPLE } from './peopleParts.js';
import { gait, person, pose } from './people.js';
import { RIGID, armShift, liveFace, look, people, put } from './peopleSkin.js';
import { wearHead } from './castHead.js';
import { box, cyl, join, orb, rbox, ringG, turn } from './geo.js';
import { finish, surf, tube } from './surface.js';

/* ───── 소지품 ─────
   관절 기준 자리(people.glb 를 잰 값, 키 1 일 때). 머리 관절은 목 밑이다: 턱 0.02, 입 0.068, 윗입술 0.075, 코밑 0.08~0.09(앞 0.15), 코끝 0.10(앞 0.16), 눈 0.14, 이마 0.18(앞 0.15), 정수리 0.26.
   머리통은 너비 0.17, 앞뒤 0.21 이고 가운데가 관절보다 0.035 앞이다. 가슴 관절 기준으로 외투 앞면은 깊이 0.16~0.18, 어깨 윗면은 높이 0.42(목)에서 0.33(어깨 끝 0.24).
   손은 팔꿈치 관절에서 0.28 아래 */
const GOLD = '#c8a95a',
  STEEL = '#c9ccd2',
  IRON = '#5a5f6a',
  WOOD = '#6b4630',
  INK = '#16161b',
  FELT = '#15151a', // 모자 천. 가죽(INK)처럼 매끈하면 얼굴 조명을 받은 챙이 하얗게 탄다
  PAPER = '#f7f4ee',
  // 색마다 [거칠기, 종류(1 쇠, 2 나무)]. surface.js 의 finish 가 꼭짓점 색의 알파에 담는다
  MATS = { [GOLD]: [0.3, 1], [STEEL]: [0.26, 1], [IRON]: [0.42, 1], [WOOD]: [0.55, 2], [INK]: [0.5], [FELT]: [0.96], '#111014': [0.96], [PAPER]: [0.85], '#b39b6b': [0.92], '#9c8557': [0.92], '#ff8a2a': [0.08], '#9fd84a': [0.1], '#b3122a': [0.55], '#8f0e22': [0.6], '#7d0c1c': [0.6], '#2f6b3a': [0.7], '#d9557c': [0.5], '#1b2a4a': [0.8], '#1c2836': [0.8], '#4a2e1f': [0.6], '#1d1b22': [0.7], '#24181a': [0.7], '#e9e6de': [0.7], '#cfccc2': [0.85], '#111014': [0.92], '#33283f': [0.6] };
const made = (...g) => finish(join(...g), MATS, { floor: false, ao: 0.5 });
// 앞(+z)을 보는 원기둥
const lens = (c, r, h, x, y, z, n = 14) => cyl(c, r, r, h, 0, 0, 0, n).rotateX(PI / 2).translate(x, y, z);
// 머리에 얹는 것: 밑동(높이 0.17)을 축으로 뒤(back)와 옆(side)으로 기울여 머리통 가운데에 놓는다
const don = (g, back = 0, side = 0) => join(g).translate(0, -0.17, 0).rotateX(-back).rotateZ(side).translate(0, 0.17, 0.035),
  HAT = (c, pts) => turn(c, pts, 0.92, 1.1, 24);
// 챙 달린 제모: 띠, 위로 퍼진 윗판, 앞챙, 모표
const peaked = (c, band, mark) =>
  don(
    [
      HAT(c, [[0.178, 0.1], [0.214, 0.103], [0.258, 0.14], [0.27, 0.13], [0.274, 0]]),
      HAT(band, [[0.183, 0.1025], [0.21, 0.1052]]),
      cyl(INK, 0.085, 0.085, 0.006, 0, 0, 0, 20).scale(0.95, 1, 1).rotateX(0.22).translate(0, 0.176, 0.085),
      mark,
    ],
    0.1,
  );
// 손잡이가 달린 지팡이. 끝이 땅에 닿는 길이
const cane = (c, knob) => join(cyl(c, 0.009, 0.0115, 0.84, 0, -0.71, 0.045, 8), cyl(GOLD, 0.0125, 0.0125, 0.02, 0, -0.31, 0.045, 8), knob, cyl(INK, 0.011, 0.009, 0.03, 0, -1.14, 0.045, 8));
// 오른 어깨에서 왼 허리로 외투 위에 두른 밧줄 타래(가슴 관절 기준, 몸을 한 바퀴 돈다)
const ROPE = [[-0.13, 0.415, 0], [-0.1, 0.33, 0.13], [-0.01, 0.17, 0.192], [0.1, 0, 0.152], [0.215, -0.1, 0.03], [0.17, -0.05, -0.085], [0.02, 0.15, -0.135], [-0.1, 0.32, -0.125]],
  rope = () => [0, 1, 2, 3].map((j) => tube(j % 2 ? '#9c8557' : '#b39b6b', [...ROPE, ROPE[0]].map(([x, y, z]) => [x + (j - 1.5) * 0.017, y + (j - 1.5) * 0.011, z + (j % 2) * 0.006]), 0.0105, 48, 6));
// 허리 앞에 찬 열쇠 꾸러미(골반 관절 기준). side: 왼쪽 1, 오른쪽 -1
const keys = (n, side) => join(ringG(IRON, 0.03, 0.004, 0, 0, 0).rotateX(PI / 2), Array.from({ length: n }, (_, i) => join(cyl(IRON, 0.0035, 0.0035, 0.07, 0, -0.064, 0, 6), box(IRON, 0.018, 0.013, 0.004, 0.007, -0.092, 0), ringG(IRON, 0.01, 0.003, 0, -0.024, 0).rotateX(PI / 2)).rotateZ((i - (n - 1) / 2) * 0.3))).translate(side * 0.12, -0.04, 0.154);
// 꽃잎이 두 겹인 장미. 앞(+z)을 본다
const rose = () =>
  join(
    orb('#7d0c1c', 0.011, 0, 0, 0.004, 1, 1, 0.8, 7, 5),
    [0, 1, 2, 3, 4].map((i) => orb('#b3122a', 0.013, Math.cos(i * 1.2566) * 0.012, sin(i * 1.2566) * 0.012, 0, 1, 1, 0.55, 7, 5)),
    [0, 1, 2, 3, 4].map((i) => orb('#8f0e22', 0.016, Math.cos(i * 1.2566 + 0.63) * 0.021, sin(i * 1.2566 + 0.63) * 0.021, -0.005, 1, 1, 0.45, 7, 5)),
    [0.6, 2.7].map((a) => orb('#2f6b3a', 0.02, 0.034, 0, -0.011, 1.3, 0.5, 0.2, 6, 4).rotateZ(a)),
  );

/* ───── 열 명. h 키, w 몸집, old 나이 든 얼굴(0~1), 옷은 시민 부품 이름과 색
   stand 서 있는 버릇(자세 번호 → 값. people.js 의 pose 가 쓰는 17개: 0 상체 숙임, 1 고개 숙임, 3·6 어깨 앞뒤, 4·7 어깨 벌림, 5·8 팔꿈치),
   talk 말할 때의 손짓(자세 번호 → [값, 흔들림, 빠르기]), gear 소지품 [관절, 모양, 보이는 몸짓] ───── */
const MEN = [
  {
    // 볼가, 헬의 뱃사공: 청록 털모자는 잠수 투구의 유리 빛, 어깨에 두른 밧줄은 닻줄이 된다
    h: 1.05, w: 1.2, old: 0.35, skin: '#b8835e', hair: ['buzz', '#4a4038'], top: ['coat', '#1f2c36'], shirt: '#3a4a52', leg: '#1d2127', shoe: ['boot', '#14110f'], hat: ['beanie', '#2a7f8c'], wear: [['beard']],
    stand: { 3: 0.1, 6: 0.1, 4: 0.12, 7: -0.12, 5: -0.5, 8: -0.5 },
    talk: { 6: [-0.35, 0.08, 2.3], 7: [-0.3, 0, 0], 8: [-1.1, 0.14, 3.4] },
    gear: () => [['chest', made(rope())]],
  },
  {
    // 모르텐, 검시관: 흰 가운과 명단을 끼운 판. 가슴 주머니의 풀빛 약병이 역병 의사의 약병이 된다
    h: 1.01, w: 0.9, old: 0.5, skin: '#e9c9ad', hair: ['side', '#8d8a88'], top: ['coat', '#e4e1d8'], shirt: '#3a4038', tie: '#6f9a2e', leg: '#2a2d33', shoe: ['boot', '#1a1716'], wear: [['glasses', '#2a2a2e']],
    stand: { 0: 0.1, 1: 0.06, 3: -0.28, 4: -0.06, 5: -1.5 },
    talk: { 6: [-0.5, 0.05, 2.1], 7: [0.1, 0, 0], 8: [-1.45, 0.1, 5.2] },
    gear: () => [
      ['handL', made(rbox(WOOD, 0.19, 0.008, 0.26, 0.004, 0, 0, 0), box(PAPER, 0.168, 0.003, 0.225, 0, 0.006, -0.008), rbox(STEEL, 0.07, 0.012, 0.02, 0.004, 0, 0.01, 0.118), [0, 1, 2, 3, 4, 5, 6].map((i) => box(IRON, 0.13 - (i % 3) * 0.02, 0.0005, 0.005, -0.008, 0.0082, 0.08 - i * 0.026))).rotateX(-0.55).translate(0, -0.29, 0.1)],
      ['chest', made(box('#cfccc2', 0.066, 0.005, 0.004, 0, 0, 0), cyl('#9fd84a', 0.008, 0.008, 0.04, 0.01, 0.018, 0, 8), cyl(INK, 0.0085, 0.0085, 0.01, 0.01, 0.043, 0, 8), cyl(INK, 0.004, 0.004, 0.05, -0.012, 0.022, 0.001, 6)).rotateX(-0.2).translate(0.082, 0.25, 0.167)],
    ],
  },
  {
    // 바르곤, 제련장: 가죽 앞치마와 이마에 올린 용접 안경. 주황 유리는 가슴의 용광로가 된다. 손에는 아홉 시에 맞춘 시계
    h: 1.12, w: 1.32, old: 0.25, skin: '#a56a45', hair: ['buzz', '#2a211c'], top: ['tee', '#3b342f'], leg: '#2b2622', shoe: ['boot', '#15120f'], wear: [['apron', '#4a2e1f'], ['beard']],
    stand: { 3: -0.18, 4: -0.04, 5: -1.3, 7: -0.2, 8: -0.18 },
    talk: { 5: [-1.55, 0.05, 2.2], 1: [0.12, 0, 0] },
    gear: () => [
      ['head', made(don([ringG('#1d1b22', 0.1, 0.008, 0, 0, 0).scale(0.86, 1.8, 1.1).translate(0, 0.18, 0), [-1, 1].map((s) => [lens(GOLD, 0.027, 0.03, s * 0.036, 0.18, 0.116), lens('#ff8a2a', 0.021, 0.004, s * 0.036, 0.18, 0.1325), lens('#1d1b22', 0.0225, 0.002, s * 0.036, 0.18, 0.1318)]), box('#1d1b22', 0.02, 0.012, 0.012, 0, 0.18, 0.118)], 0.25))],
      ['handL', made(lens(GOLD, 0.031, 0.012, 0, 0, 0, 18), lens(PAPER, 0.026, 0.002, 0, 0, 0.0062, 18), box(INK, 0.002, 0.018, 0.001, 0, 0.008, 0.0078), box(INK, 0.013, 0.002, 0.001, -0.006, 0, 0.0078), ringG(GOLD, 0.008, 0.002, 0, 0.038, 0)).rotateX(-1.1).translate(0.005, -0.315, 0.04)],
    ],
  },
  {
    // 벨라도르, 서커스 단장: 붉은 연미복과 실크해트, 흰 장갑. 허리의 열쇠는 그날 문에 건 자물쇠의 열쇠
    h: 1.06, w: 0.98, old: 0.3, brim: 0.3, skin: '#e6b48f', hair: ['buzz', '#24181a'], top: ['coat', '#8e1f2c'], shirt: '#f0ece2', tie: '#d9557c', leg: '#1d1a20', shoe: ['boot', '#121012'], glove: '#f2efe8', armR: 'down',
    stand: { 0: -0.04, 1: -0.05, 3: 0.3, 4: -0.2, 5: -0.2 },
    talk: { 3: [-0.75, 0.16, 2.4], 4: [0.3, 0.05, 1.7], 5: [-0.95, 0.22, 3.3] },
    gear: () => [
      ['head', made(don([HAT(FELT, [[0.176, 0.1], [0.172, 0.168], [0.18, 0.164], [0.184, 0.105], [0.3, 0.1], [0.372, 0.109], [0.378, 0.1], [0.378, 0]]), HAT('#d9557c', [[0.187, 0.1075], [0.222, 0.1055]])], 0.07, -0.07), [-1, 1].map((s) => [0, 1, 2].map((i) => tube('#24181a', [[s * 0.001, 0.0885 - i * 0.0022, 0.1525], [s * 0.014, 0.0875 - i * 0.0026, 0.1505], [s * 0.029, 0.0835 - i * 0.0014, 0.143], [s * (0.04 - i * 0.002), 0.0862 + i * 0.0006, 0.1355], [s * (0.047 - i * 0.003), 0.0945 - i * 0.002, 0.13]], 0.0031, 18, 6, (u) => 0.16 + 0.84 * Math.pow(1 - u, 0.75)))))],
      ['handR', made(cane(INK, orb(GOLD, 0.022, 0, -0.285, 0.045, 1, 0.9, 1, 10, 8)))],
      ['hips', made(keys(1, 1))],
    ],
  },
  {
    // 그라흐, 감옥선 선장: 남색 외투와 선장 모자, 허연 수염은 뒷날 그대로 얼어붙는다. 허리에는 감방 열쇠 꾸러미
    h: 1.1, w: 1.26, old: 0.7, brim: 0.35, skin: '#e0b49a', hair: ['buzz', '#c9ced2'], top: ['coat', '#1c2836'], shirt: '#27323f', scarf: '#7fa9bd', leg: '#181c24', shoe: ['boot', '#101014'], wear: [['beard']],
    stand: { 0: -0.03, 3: -0.5, 4: -0.28, 5: -1.75, 6: 0.05, 7: -0.12, 8: -0.12 },
    talk: { 1: [0.05, 0.03, 2.2] },
    gear: () => [
      ['head', made(peaked('#1c2836', INK, join(orb(GOLD, 0.014, 0, 0.238, 0.133, 1, 1, 0.4, 8, 6), box(GOLD, 0.046, 0.005, 0.004, 0, 0.222, 0.124))))],
      ['hips', made(keys(4, -1))],
    ],
  },
  {
    // 로젤린, 가시회의 여왕: 검붉은 긴 외투와 검은 장갑, 틀어 올린 머리의 장미. 깃의 가시 브로치가 뒷날의 왕관이 된다
    h: 1.0, w: 0.9, old: 0.22, fem: true, gait: 'model', bare: true, skin: '#f3d6c2', lip: '#8e1525', hair: ['bob', '#1a1216'], top: ['coat', '#7a1022'], shirt: '#15121a', leg: '#15121a', shoe: ['heel', '#3a0a12'], glove: '#15121a',
    stand: { 3: -0.22, 6: -0.22, 4: -0.2, 7: 0.2, 5: -0.78, 8: -0.78 },
    talk: { 6: [-0.42, 0.06, 2], 7: [-0.12, 0.05, 1.3], 8: [-1.25, 0.16, 2.9] },
    gear: () => [
      ['head', made(rose().rotateY(1.1).translate(0.094, 0.185, 0.05))],
      ['chest', made(ringG(GOLD, 0.017, 0.0035, 0, 0, 0).rotateX(PI / 2), [0, 1, 2, 3, 4, 5].map((i) => cyl(GOLD, 0.0035, 0.0004, 0.016, 0, 0.025, 0, 5).rotateZ((i * PI) / 3)), orb('#b3122a', 0.008, 0, 0, 0.002, 1, 1, 0.6, 7, 5)).translate(0.08, 0.27, 0.166)],
    ],
  },
  {
    // 아자르, 애셔의 제자: 검은 양복에 모래빛 목도리. 등 뒤에 감춘 휜 칼은 뒷날의 모래칼과 같은 칼이다
    h: 1.02, w: 0.92, old: 0, skin: '#cf9468', hair: ['spike', '#17120f'], top: ['suit', '#16161c'], shirt: '#2a2a30', scarf: '#c9a45e', leg: '#16161c', shoe: ['boot', '#0f0e10'],
    stand: { 1: 0.06, 6: 0.5, 7: 0.22, 8: -0.12 },
    talk: { 1: [0.02, 0.04, 1.8] },
    gear: () => [['handR', PARTS.item_knifeR[1](), 'sweep']],
  },
  {
    // 카이론, 경찰청장: 금빛 견장의 남색 정복. 모표의 번개와 흰 머리는 뒷날의 벼락과 법관의 가발이 된다
    h: 1.07, w: 1.1, old: 0.55, brim: 0.35, skin: '#e6b48f', hair: ['buzz', '#d9d6cf'], top: ['suit', '#1b2a4a'], shirt: '#e9e6de', tie: '#10182c', leg: '#1b2a4a', shoe: ['boot', '#0e0e12'], wear: [['badge']],
    stand: { 0: -0.05, 1: -0.04, 3: 0.04, 6: 0.04, 4: 0.05, 7: -0.05, 5: -0.1, 8: -0.1 },
    talk: { 1: [0.04, 0.03, 2.4] },
    gear: () => [
      ['head', made(peaked('#1b2a4a', GOLD, join(box(GOLD, 0.011, 0.026, 0.004).rotateZ(0.35).translate(0.004, 0.247, 0.138), box(GOLD, 0.011, 0.026, 0.004).rotateZ(0.35).translate(-0.004, 0.229, 0.13))))],
      ['chest', made([-1, 1].map((s) => [join(rbox('#a8822f', 0.085, 0.012, 0.06, 0.005, 0, 0, 0), rbox('#1b2a4a', 0.081, 0.032, 0.056, 0.005, 0, -0.02, 0)).rotateZ(-s * 0.5).translate(s * 0.185, 0.382, 0), orb(GOLD, 0.009, s * 0.155, 0.402, 0, 1, 0.6, 1, 7, 5)]), [0, 1, 2].map((i) => box(['#b3122a', '#e9e6de', GOLD][i], 0.015, 0.02, 0.004, 0.058 + i * 0.016, 0.255, 0.1615)), [0.1, 0.03].map((y) => orb(GOLD, 0.008, 0, y, 0.164, 1, 1, 0.5, 8, 6)))],
    ],
  },
  {
    // 오르비아, 천문대장: 쪽빛 외투와 별무늬 치마, 품에는 관측 일지. 깃의 혼천의 고리가 뒷날 몸을 도는 고리가 된다
    h: 0.94, w: 0.92, old: 0.85, fem: true, skin: '#f0d2bc', hair: ['bun', '#dedbe0'], top: ['coat', '#2c2450'], shirt: '#d8d4e6', low: ['gown', '#241d42'], scarf: '#8f78c9', shoe: ['boot', '#1a1720'], wear: [['glasses', '#8a7a4a']],
    stand: { 0: 0.05, 3: -0.3, 6: -0.3, 4: -0.26, 7: 0.26, 5: -1.22, 8: -1.22 },
    talk: { 6: [-0.42, 0.05, 1.9], 7: [0.05, 0.05, 1.1], 8: [-1.5, 0.1, 2.6] },
    gear: () => [
      ['chest', made(ringG(GOLD, 0.02, 0.003, 0, 0, 0).rotateX(PI / 2), ringG(GOLD, 0.02, 0.003, 0, 0, 0).rotateX(PI / 2).rotateY(1.15), ringG(GOLD, 0.023, 0.003, 0, 0, 0).rotateZ(0.4), orb(GOLD, 0.007, 0, 0, 0)).translate(0.1, 0.268, 0.172)],
      ['handL', made(rbox('#4a2e1f', 0.13, 0.03, 0.18, 0.006, 0, 0, 0), box(PAPER, 0.122, 0.022, 0.172, 0.003, 0, 0), box(GOLD, 0.03, 0.001, 0.03, 0, 0.0155, 0)).rotateX(-0.35).translate(-0.04, -0.3, 0.06)],
    ],
  },
  {
    // 네크로스, 헬의 주인: 심장이 석 달 남은 노인. 은빛 해골 손잡이의 지팡이가 뒷날의 낫이 되고, 보랏빛 목도리는 검은 심장의 빛이다
    h: 1.0, w: 0.86, old: 1, brim: 0.55, skin: '#d2bdae', hair: ['buzz', '#a8a29c'], top: ['coat', '#141217'], shirt: '#3a3440', scarf: '#5b2a86', leg: '#121015', shoe: ['boot', '#0c0b0d'], armR: 'down',
    stand: { 0: 0.17, 1: -0.1, 9: -0.06, 10: -0.06, 11: 0.12, 12: 0.12, 4: -0.05, 5: -0.25 },
    talk: { 3: [-0.3, 0.05, 1.5], 4: [-0.28, 0, 0], 5: [-1.75, 0.06, 1.9] },
    // 중절모: 넓은 챙이 끝에서 살짝 처지고, 위로 갈수록 좁아지는 춤의 꼭대기 가운데가 눌려 있다. 시민 부품의 모자는 둥글어서 따로 깎는다
    gear: () => [['head', made(don([HAT('#111014', [[0.176, 0.1], [0.167, 0.178], [0.174, 0.175], [0.185, 0.106], [0.262, 0.095], [0.281, 0.083], [0.277, 0.06], [0.259, 0.03], [0.256, 0]]), HAT('#33283f', [[0.187, 0.1079], [0.212, 0.1048]])], 0.06, 0))], ['handR', made(cane(INK, join(orb(STEEL, 0.024, 0, -0.282, 0.045, 0.9, 1, 1.05, 10, 8), box(STEEL, 0.026, 0.014, 0.024, 0, -0.302, 0.052), [-1, 1].map((s) => orb(INK, 0.0065, s * 0.009, -0.28, 0.066, 1, 1, 0.5, 6, 4)))))]],
  },
];
/* ───── 사고 전의 다섯 영웅(20 + 영웅 번호)과 이름으로 부르는 조연. iris 눈동자, big 머리 크기(아이), hold 늘 들고 있는 것(acting.js 의 물건 이름), bust 여자 몸의 세기(0~1), lid 쉬는 눈꺼풀이 내려온 만큼, mood 가만있을 때의 얼굴 { 모양키 번호: 세기 } ───── */
const TRIM = '#c8a95a',
  // 허리띠와 주머니: 공구를 꽂은 카젠
  toolBelt = () => [
    ['hips', made(ringG('#4a2e1f', 0.15, 0.017, 0, 0, 0, PI * 2).scale(1, 1.5, 0.86).translate(0, 0.045, 0.004), rbox('#4a2e1f', 0.05, 0.11, 0.09, 0.012, -0.165, -0.01, 0.03), rbox('#4a2e1f', 0.05, 0.09, 0.08, 0.012, 0.163, 0, 0.03), cyl(WOOD, 0.011, 0.012, 0.13, -0.17, 0.05, 0.02, 7), box(STEEL, 0.026, 0.026, 0.085, -0.17, 0.12, 0.02), cyl('#b3122a', 0.011, 0.012, 0.07, 0.165, 0.06, 0.045, 7), cyl('#c8a95a', 0.011, 0.012, 0.06, 0.168, 0.055, 0.012, 7), cyl(STEEL, 0.004, 0.004, 0.06, 0.165, 0.1, 0.045, 5), rbox(GOLD, 0.045, 0.034, 0.01, 0.004, 0, 0.045, 0.137))],
  ];
// 곡예사의 짧은 재킷: 앞이 벌어진 조끼에 금빛 테를 두르고 허리에 띠를 맸다
const bolero = (c, trim, sash) => {
  const P = [[0.045, 0.176], [0.13, 0.186], [0.2, 0.2], [0.27, 0.196], [0.345, 0.163]],
    gap = (y) => 0.72 - (y - 0.045) * 1.15, // 앞섶이 벌어진 각(한쪽)
    on = (a, r, y) => [sin(a) * r * 1.02, y, Math.cos(a) * r * 0.8],
    g = turn(c, P, 1.02, 0.8, 44),
    p = g.attributes.position,
    keep = [];
  for (let i = 0; i < p.count; i += 3) {
    const m = (k) => (p.getComponent(i, k) + p.getComponent(i + 1, k) + p.getComponent(i + 2, k)) / 3;
    if (Math.abs(Math.atan2(m(0) / 1.02, m(2) / 0.8)) > gap(m(1))) keep.push(i, i + 1, i + 2);
  }
  for (const n in g.attributes) {
    const { array: a, itemSize: k } = g.attributes[n];
    g.setAttribute(n, new THREE.BufferAttribute(a.constructor.from(keep.flatMap((i) => [...a.subarray(i * k, i * k + k)])), k));
  }
  const a0 = gap(0.045);
  return () => [
    ['chest', made(g, [1, -1].map((s) => tube(trim, P.map(([y, r]) => on(s * gap(y), r + 0.003, y)), 0.0055, 12, 6)), tube(trim, Array.from({ length: 25 }, (_, i) => on(a0 + ((2 * PI - 2 * a0) * i) / 24, 0.179, 0.045)), 0.0055, 48, 6))],
    ['hips', made(ringG(sash, 0.137, 0.021, 0, 0, 0).scale(1, 1.7, 0.86).translate(0, 0.06, 0.004), rbox(trim, 0.05, 0.05, 0.012, 0.005, 0, 0.06, 0.134))],
  ];
};
const FOLK = {
  // 애셔: 서른두 살의 이인자. 검은 양복과 검은 셔츠, 진홍 목도리
  20: { h: 1.03, w: 0.96, lid: 0.24, mood: { 4: 0.1, 7: 0.12 }, skin: '#cd9f81', hair: ['short', '#15110f'], top: ['suit', '#131317'], shirt: '#0d0d10', scarf: '#8a1222', leg: '#131317', shoe: ['boot', '#0d0c0d'], iris: '#6a3312', lip: '#a8685a' },
  // 카르돈: 마흔셋의 형사. 구겨진 갈색 외투, 느슨한 넥타이, 수염 자국, 허리의 배지
  21: { h: 1.07, w: 1.12, old: 0.42, lid: 0.3, mood: { 4: 0.14, 6: 0.14, 7: 0.14 }, skin: '#bd9073', hair: ['side', '#2a211c'], top: ['coat', '#6a4c33'], shirt: '#cfc9bd', tie: '#4a2a30', leg: '#2b2a2e', shoe: ['boot', '#1f1712'], iris: '#31504c', stubble: 1, gear: () => [['hips', made(cyl(TRIM, 0.026, 0.026, 0.006, 0, 0, 0, 7).rotateX(PI / 2), orb(STEEL, 0.011, 0, 0, 0.003, 1, 1, 0.35, 8, 6), rbox(INK, 0.06, 0.066, 0.006, 0.004, 0, 0, -0.005)).translate(0.1, 0.035, 0.152)]] },
  // 제피라: 스물다섯의 곡예사. 진홍 공연복과 짧은 검은 재킷, 높이 묶은 붉은 머리
  22: { h: 0.97, w: 0.88, fem: true, gait: 'fem', bust: 0.8, lid: 0.15, mood: { 8: 0.14, 5: 0.08 }, skin: '#cfa58c', lip: '#a8323a', hair: ['pony', '#8e2c1b'], top: ['fem', '#8a1a2a'], leg: '#1c1920', shoe: ['boot', '#2a1518'], gear: bolero('#1b1820', TRIM, '#3a2a5a'), iris: '#7a4a14' },
  // 카젠: 스물여덟의 정비공. 회색 작업복과 공구 벨트
  23: { h: 1.03, w: 0.93, lid: 0.17, mood: { 8: 0.08, 7: 0.1 }, skin: '#c4987b', hair: ['spike', '#15151a'], top: ['shirt', '#6b7077'], leg: '#5f646b', shoe: ['boot', '#2a211a'], iris: '#23506e', gear: toolBelt },
  // 셀레인: 서른다섯의 천문학자이자 엄마. 크림색 카디건과 긴 치마, 남색 머리
  24: { h: 0.99, w: 0.9, fem: true, gait: 'fem', bust: 0.35, lid: 0.22, mood: { 8: 0.1, 6: 0.06 }, skin: '#d8b7a8', lip: '#a9605f', hair: ['bob', '#1b2547'], top: ['suit', '#e5dac2'], shirt: '#8c93ab', low: ['gown', '#474d68'], shoe: ['boot', '#3a2c26'], iris: '#414a66' },
  리오: { h: 1.02, w: 0.94, lid: 0.16, mood: { 8: 0.18 }, skin: '#cb9a78', hair: ['curl', '#33201a'], top: ['tee', '#8a1a2a'], leg: '#1c1920', shoe: ['boot', '#2a1518'], gear: bolero('#1b1820', TRIM, '#3a2a5a'), iris: '#4a3018' },
  미아: { h: 0.7, w: 0.98, big: 1.2, fem: true, gait: 'kid', lid: 0.06, mood: { 8: 0.12 }, skin: '#dfbfae', lip: '#c07a76', hair: ['pony', '#1d2646'], top: ['hoodie', '#c96a7a'], low: ['skirt', '#3b4570'], shoe: ['shoe', '#e6e0d6'], iris: '#414a66' },
  할머니: { h: 0.9, w: 1.02, old: 1, fem: true, gait: 'old', bust: 0.3, lid: 0.34, mood: { 6: 0.2, 7: 0.16 }, skin: '#d2ad96', lip: '#a06a62', hair: ['bun', '#cfccc8'], hat: ['scarfHead', '#5c4a63'], top: ['coat', '#4a3f45'], low: ['gown', '#33303a'], shirt: '#b9b0a4', shoe: ['boot', '#241c1a'], hold: 'flower' },
  아이: { h: 0.64, w: 1, big: 1.24, gait: 'kid', lid: 0.05, mood: { 5: 0.08 }, skin: '#d9b294', lip: '#c07e72', hair: ['short', '#3a2619'], top: ['hoodie', '#3f6d8a'], leg: '#3b3a44', shoe: ['shoe', '#c9483a'] },
  // 토비, 오딜의 일곱 살 손주: 털모자와 노란 외투, 하얀 새 신발
  토비: { h: 0.6, w: 1, big: 1.27, gait: 'kid', lid: 0.05, mood: { 8: 0.12 }, skin: '#d9b294', lip: '#c07e72', hair: ['short', '#3a2619'], hat: ['beanie', '#e8dfc8'], top: ['puffer', '#c8922c'], leg: '#2f3648', shoe: ['shoe', '#f6f3ec'] },
  경찰: { h: 1.03, w: 1.02, brim: 0.3, lid: 0.2, mood: { 4: 0.08 }, skin: '#cc9d7a', hair: ['buzz', '#2a201b'], top: ['shirt', '#2c3b58'], tie: '#141a29', leg: '#1b2236', shoe: ['boot', '#101013'], wear: [['badge']], gear: () => [['head', made(peaked('#1f2b45', INK, orb(GOLD, 0.013, 0, 0.238, 0.133, 1, 1, 0.4, 8, 6)))], ['hips', made(ringG(INK, 0.15, 0.016, 0, 0, 0).scale(1, 1.5, 0.86).translate(0, 0.045, 0.004), rbox(GOLD, 0.045, 0.034, 0.01, 0.004, 0, 0.045, 0.137), rbox(INK, 0.045, 0.13, 0.06, 0.012, -0.168, -0.02, 0.02), rbox(INK, 0.04, 0.06, 0.05, 0.01, 0.165, 0.03, 0.03))]] },
  조직원: { h: 1.05, w: 1.06, lid: 0.3, mood: { 4: 0.24, 7: 0.2 }, skin: '#c29170', hair: ['side', '#171311'], top: ['suit', '#17171c'], shirt: '#2c2b31', tie: '#7a1218', leg: '#17171c', shoe: ['boot', '#0e0d0f'] },
};
// 같은 이름이 한 샷에 여럿이면 머리와 살빛과 키가 조금씩 다르다
const TWIN = [{}, { hair: ['buzz', '#2b211c'], skin: '#b98360', h: 1.09, w: 1.14 }, { hair: ['short', '#0f0e10'], skin: '#e0b795', h: 1, w: 0.96 }, { hair: ['spike', '#3a2a1f'], skin: '#a8714c', h: 1.06, w: 1.02 }];
// 시민 부품 목록(peopleSkin.js 의 look 이 읽는 모양). 치마를 입었거나 bare 면 종아리는 맨살
const wear = (m) => {
  const P = [['top_' + m.top[0], m.top[1]], ['head', m.skin], ['hair_' + m.hair[0], m.hair[1]]];
  if (m.low) P.push(['low_' + m.low[0], m.low[1]]);
  if (m.hat) P.push(['hat_' + m.hat[0], m.hat[1]]);
  if (m.shirt) P.push(['item_vshirt', m.shirt]);
  if (m.tie) P.push(['item_tie', m.tie]);
  if (m.scarf) P.push(['item_scarf', m.scarf]);
  for (const s of 'LR') P.push(['hand' + s, m.glove || m.skin], ['thigh' + s, m.low ? m.skin : m.leg], ['shin' + s, m.low || m.bare ? m.skin : m.leg], [m.shoe[0] + s, m.shoe[1]]);
  for (const [k, c = '#fff'] of m.wear || []) P.push(['item_' + k, c]);
  return P;
};

/* ───── 몸짓: 장면표의 act 이름. u 는 예고 시간 대비 지난 비율(1 에서 맞는다) ───── */
const ACT = {
  // 칼을 머리 위로 들었다가 비스듬히 내리긋는다
  sweep(T, u, p) {
    const hi = u < 0.8,
      e = clamp((u - 1.9) / 0.8, 0, 1);
    p.kr = hi ? 9 : 26;
    T[6] = hi ? -2.55 : -0.5 + e * 0.55;
    T[7] = hi ? -0.3 : 0.12;
    T[8] = hi ? -0.95 : -0.3;
    T[13] = (hi ? -0.38 : 0.42) * (1 - e);
    T[0] = (hi ? -0.08 : 0.26) * (1 - e) + 0.02;
    T[1] = hi ? -0.05 : 0.2;
    T[3] = 0.25;
    T[5] = -0.5;
  },
  // 두 팔을 높이 벌린다
  raise(T, u) {
    const e = clamp(u, 0, 1),
      k = e * e * (3 - 2 * e);
    for (const [i, v] of [[3, -2.45], [4, 0.55], [5, -0.28], [6, -2.45], [7, -0.55], [8, -0.28], [1, -0.18], [0, -0.06]]) T[i] += (v - T[i]) * k;
  },
};

// 시민(peopleParts.js 의 PEOPLE)의 손에 든 단단한 물건을 소지품으로 옮긴다
const civKit = (r) => ({
  old: undefined,
  top: [Object.keys(Object.fromEntries(r.parts)).find((q) => q.startsWith('top_'))?.slice(4)],
  gear: () => r.parts.filter(([q]) => RIGID.test(q) && !/^(mark|item_(cane|phone|coffee))$/.test(q) && PARTS[q]).map(([q]) => { const [j, make, dy = 0] = PARTS[q]; return [j.replace('el', 'hand'), make().translate(0, dy, 0)]; }),
});
/* 지팡이를 짚은 손: 서면 오른발 곁에, 앉으면 두 무릎 사이에 세운다. 걸으면 왼발과 함께 앞으로 나간다. 지팡이를 그 자리에 세우고 손이 갈 자리를 돌려준다 */
const _k = new THREE.Vector3(),
  _u = new THREE.Vector3(0, 1, 0),
  _side = new THREE.Vector3(1, 0.02, 0.25).normalize(),
  _v = new THREE.Vector3(),
  CANE = 0.87;
function stick(me, o, s, stride, mv) {
  const sit = clamp(s.d / 0.41, 0, 1),
    flat = s.flat || 0,
    x = -(0.235 * (1 - sit) + 0.02 * sit),
    z = (0.1 + s.d) * (1 - sit) + (s.d + 0.02) * sit,
    sw = stride * mv;
  // root 좌표: 골반 아래가 0. 손잡이와 끝
  _k.set(x, CANE - 0.004 + Math.abs(sw) * 0.02, z + sw * 0.16);
  _v.set(x - 0.02 * (1 - sit), Math.max(0, Math.abs(sw) * 0.05 * mv), z + sw * 0.42);
  _v.subVectors(_k, _v).normalize();
  const low = (n) => +/slump|sag|knees/.test(n),
    lay = Math.max(flat, low(s.was) + (low(s.n) - low(s.was)) * s.e); // 눕거나 주저앉거나 두 무릎을 꿇으면 곁의 바닥에 놓인다
  if (lay > 0) _v.lerp(_side, lay).normalize(), _k.lerp(_side.clone().multiplyScalar(0.45).add(new THREE.Vector3(-0.62, 0.005, 0.1)), lay);
  o.position.copy(_k);
  o.quaternion.setFromUnitVectors(_u, _v);
  me.root.updateWorldMatrix(true, false);
  return lay > 0.3 ? null : { a: 'W', at: me.root.localToWorld(_k.clone()), p: [0, 0, 0], f: [sit ? -0.5 : -0.12, -0.28, 1], n: [0, -1, 0.05], k: 0.075, m: 0.016, g: [0.95, 1.1], e: [0.8, -0.35, -0.55] };
}

/* ───── 배우 ───── */
let mat;
const live = new Set(),
  GEAR = [];
// 시민과 적을 그리는 사이에 함께 목록에 넣는다(people.js 의 updatePeople 이 부른다)
G.castTick = () => {
  for (const a of live) if (a.root.visible) a.draw();
};
// 간부 열 명의 쉬는 눈꺼풀과 가만있을 때의 얼굴(모양키 4 찌푸림, 5 놀람, 6 슬픔, 7 가늘게 뜬 눈, 8 웃음)
const LID = [0.26, 0.3, 0.28, 0.2, 0.34, 0.24, 0.2, 0.26, 0.34, 0.4],
  MOOD = [{ 4: 0.12 }, { 4: 0.1, 7: 0.16 }, { 4: 0.2, 7: 0.12 }, { 8: 0.24, 7: 0.1 }, { 4: 0.22, 6: 0.08 }, { 8: 0.12, 7: 0.14 }, { 7: 0.14 }, { 4: 0.16 }, { 6: 0.16, 7: 0.12 }, { 4: 0.1, 7: 0.24 }],
  HAND = 0.2, // 팔꿈치에서 손목까지
  NUM = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
// key: 0~9 간부, 20~24 사고 전의 영웅, 이름(조연이나 jobs.js 의 CAST. 한 샷에 여럿이면 이름#1, #2)
export function manRig(key) {
  if (!people()) return null; // 사람 모델을 읽지 못했으면 부른 쪽이 예전처럼 간부 모델을 쓴다
  const [nm, twin = 0] = String(key).split('#'),
    k = typeof key === 'number' ? key : 100 + (NUM(nm) % 800) + +twin, // 걸음과 숨의 어긋남을 정하는 번호
    civ = CAST[nm] !== undefined && !FOLK[nm] ? PEOPLE[CAST[nm]] : null, // 게임에서 만나는 그 시민의 차림 그대로
    m = civ ? civKit(civ) : typeof key === 'number' && key < 10 ? MEN[key] : { ...(FOLK[nm] || FOLK.조직원), ...(+twin ? TWIN[twin % 4] : {}) },
    r = civ ? { ...civ, id: k } : { id: k, h: m.h, w: m.w, big: m.big || 1, fem: !!m.fem, gait: m.gait || 'walk', parts: wear(m), items: [] },
    p = person({ ...r, parts: [], items: [] }, 300 + (k % 100)),
    L = (p.look = look(r)),
    face = liveFace(L), // 눈 깜빡임, 눈길, 표정, 말하는 입(영웅과 같은 얼굴 연기). 장면 엔진이 face.say, look, feel 을 넣는다
    { J, root } = p,
    eye = new THREE.Object3D(),
    hand = {},
    palm = {},
    wrist = {},
    busy = {},
    own = {},
    cane = {},
    shown = [];
  L.old = m.old ?? L.old;
  L.brim = m.brim; // 모자챙이 이마와 눈에 드리우는 그늘(0~1)
  if (m.iris && face) L.C.set(new THREE.Color(m.iris).multiplyScalar(1.15).toArray(), 48); // 영웅과 같은 눈동자 빛깔
  if (m.bust !== undefined) L.fem = m.bust;
  L.lid = m.lid ?? LID[k] ?? 0.2; // 눈을 부릅뜬 인형처럼 보이지 않게 쉬는 눈꺼풀이 눈동자 위를 덮는다
  L.rest = m.mood ?? MOOD[k];
  if (m.lip) L.C.set(new THREE.Color(m.lip).toArray(), 52); // 입술 색(색표의 열세 번째 칸)
  const cap = wearHead(key, p, L); // 가까이 잡는 얼굴과 머리카락(castHead.js). 미리 읽어 둔 사람만
  p.armR = m.armR || '';
  // 장면 엔진은 머리 관절로 얼굴을 찾고 고개를 돌린다. 시민의 머리 관절은 목에 있어서 얼굴 자리를 따로 내주고, 돌리는 것은 목으로 넘긴다
  eye.position.set(0, 0.125, 0.05);
  eye.rotateY = (a) => J.head.rotateY(a * 1.5); // 간부 모델은 목도 함께 돌린다. 그만큼 더 돌린다
  eye.rotateX = (a) => J.head.rotateX(a);
  J.head.add(eye);
  // 손에 든 것: 메시의 팔은 관절보다 어깨 폭만큼 바깥에 있다(armShift). 가슴 밑에 두고 팔꿈치 자리를 매번 옮겨 적는다
  // 손목: 팔꿈치에서 0.2 아래에서 돈다. 살갗의 손목 뼈(J.wr)는 팔꿈치 자리를 기준으로 묶여 있어서 그만큼 되돌린 자리를 준다
  for (const s of 'LR') {
    const w = (wrist[s] = J['wp' + s] = new THREE.Object3D()),
      b = (J['wr' + s] = new THREE.Object3D());
    w.position.y = -HAND;
    b.position.y = HAND;
    J['el' + s].add(w.add(b));
    for (const o of [(hand[s] = new THREE.Object3D()), (palm[s] = new THREE.Object3D())]) {
      o.matrixAutoUpdate = false;
      J.chest.add(o);
    }
  }
  mat ??= surf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide }), 'paint'); // 모자 안쪽이 비치지 않게 양면으로
  for (const [at, g, when] of (GEAR[nm] ??= m.gear?.() || [])) {
    const o = new THREE.Mesh(g, mat);
    g.boundingSphere || g.computeBoundingSphere();
    o.receiveShadow = true;
    o.castShadow = g.boundingSphere.radius > 0.09; // 열쇠, 약병, 브로치처럼 작은 것은 그림자가 보이지 않고 그리기 호출만 늘린다
    if (at === 'chest' || at === 'hips') o.scale.set(L.w, 1, L.w); // 몸통은 몸집만큼 넓다
    (hand[at.slice(4)] || J[at]).add(o);
    if (when) shown.push([o, when]);
    else if (hand[at.slice(4)]) (busy[at.slice(4)] = true), (own[at.slice(4)] ??= []).push(o); // 늘 들고 있는 것이 있는 손은 몸짓을 하지 않는다
    if (m.armR && at === 'handR') {
      // 지팡이: 손이 아니라 땅에 선다. 손은 그 손잡이를 짚는다(acting.js)
      const c = (cane.o = new THREE.Group());
      o.position.set(0, 0.285, -0.045);
      c.add(o);
      root.add(c);
    }
  }
  root.visible = false;
  scene.add(root);
  let t = k * 1.7,
    say = 0;
  // 서 있는 버릇의 팔(자세 번호 3~5 왼팔, 6~8 오른팔) → acting.js 가 읽는 [앞, 벌림, 굽힘]
  const st = m.stand || {},
    rest = {};
  for (const [s, i] of [['L', 3], ['R', 6]]) if ([i, i + 1, i + 2].some((j) => st[j] !== undefined) && !(cane.o && s === 'R')) rest[s] = [-(st[i] ?? 0), (i > 3 ? -1 : 1) * (st[i + 1] ?? 0) + 0.04, -(st[i + 2] ?? -0.2)];
  const me = {
    fa: HAND,
    shift: (s) => armShift(L, s === 'L' ? 1 : -1),
    wrist,
    palm,
    busy,
    own,
    rest,
    cane: cane.o && { R: (A, X, stride, mv, s) => stick(me, cane.o, s, stride, mv) },
    hold: m.hold,
    fingers: (L.fingers = { L: [0.3, 0.4], R: [0.3, 0.4] }), // 손가락 굽힘 [검지, 나머지](peopleSkin.js 가 가까운 손에 쓴다)
    wide: (L.w - 1) * 0.09 + (L.bulk = /coat|puffer/.test(m.top?.[0]) ? 0.02 : 0),
    man: cap ? 1 : 1.1, // 얼굴을 잡을 때 화각을 넓히는 배율(tale.js 의 close). 시민의 얼굴은 영웅보다 단순해서 조금 넓게 잡는다
    face,
    root,
    J: { head: eye },
    p,
    // o: { p, yaw, sp 속도(간부 키에 맞춘 값), act, at, w, say 말하는 중 }
    pose(o, dt) {
      const T = p.T,
        sp = (o.sp * 1.9) / (BOSS[key]?.tall ?? 1.9),
        still = 1 - clamp(sp / 0.5, 0, 1),
        jump = p.p.distanceToSquared(o.p) > 0.3;
      t += dt;
      say += ((o.say ? 1 : 0) - say) * (1 - Math.exp(-7 * dt));
      p.p.copy(o.p);
      p.y = o.p.y;
      p.yaw = o.yaw;
      p.kr = 9;
      gait(p, sp, dt);
      for (const i in m.stand) T[i] += (m.stand[i] - T[i]) * still;
      T[0] += sin(t * 1.5) * 0.012; // 숨
      T[14] += sin(t * 0.45) * 0.03 * still; // 짝다리
      for (const i in m.talk) T[i] += (m.talk[i][0] + m.talk[i][1] * sin(t * m.talk[i][2] + +i) - T[i]) * say * still;
      if (o.act && ACT[o.act]) ACT[o.act](T, o.at / o.w, p);
      for (const [g, when] of shown) g.visible = o.act === when;
      if (jump) p.C.set(T); // 컷이 바뀌어 자리를 옮겼으면 자세도 바로 맞춘다
      pose(p, dt);
      for (const s of 'LR') wrist[s].quaternion.identity(), J['sh' + s].position.set(s === 'L' ? 0.165 : -0.165, 0.305, 0); // 몸짓 층(acting.js)이 움직인 손목과 어깨를 제자리로
      J.hips.position.x = J.hips.position.z = 0;
      if (face) face.tick(dt);
      else L.gasp = say * clamp(0.1 + 0.1 * sin(t * 11.3) + 0.07 * sin(t * 17.9 + 1), 0, 0.26); // 모양키가 없는 옛 모델 파일: 놀란 얼굴로 입만 여닫는다
    },
    sync() {
      root.updateMatrixWorld(true);
      for (const s of 'LR') {
        const e = palm[s].matrix.multiplyMatrices(J['sh' + s].matrix, J['el' + s].matrix).multiply(wrist[s].matrix).elements;
        e[12] += armShift(L, s === 'L' ? 1 : -1);
        hand[s].matrix.copy(palm[s].matrix).multiply(J['wr' + s].matrix);
        palm[s].updateMatrixWorld(true), hand[s].updateMatrixWorld(true);
      }
    },
    draw() {
      me.sync();
      cap?.tick();
      put(p, L, false, 0);
    },
    dispose() {
      live.delete(me);
      cap?.dispose();
      scene.remove(root);
    },
  };
  live.add(me);
  return me;
}
