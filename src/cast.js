// 간부의 사람 모습: 조각을 받아 거인이 되기 전(일 년 전의 회상)의 간부 열 명.
// 시민의 몸(peopleSkin.js)에 옷을 입히고 소지품을 관절에 붙인다. 새 모델 파일은 없다.
// bossRig 와 같은 모양({ root, J, pose, dispose })이라 장면 엔진(tale.js)이 간부 배우와 똑같이 다룬다
import * as THREE from 'three';
import { G, PI, clamp, sin } from './core.js';
import { scene } from './view.js';
import { BOSS } from './boss.js';
import { PARTS } from './peopleParts.js';
import { gait, person, pose } from './people.js';
import { armShift, liveFace, look, people, put } from './peopleSkin.js';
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
  PAPER = '#f7f4ee',
  // 색마다 [거칠기, 종류(1 쇠, 2 나무)]. surface.js 의 finish 가 꼭짓점 색의 알파에 담는다
  MATS = { [GOLD]: [0.3, 1], [STEEL]: [0.26, 1], [IRON]: [0.42, 1], [WOOD]: [0.55, 2], [INK]: [0.5], [PAPER]: [0.85], '#b39b6b': [0.92], '#9c8557': [0.92], '#ff8a2a': [0.08], '#9fd84a': [0.1], '#b3122a': [0.55], '#8f0e22': [0.6], '#7d0c1c': [0.6], '#2f6b3a': [0.7], '#d9557c': [0.5], '#1b2a4a': [0.8], '#1c2836': [0.8], '#4a2e1f': [0.6], '#1d1b22': [0.7], '#24181a': [0.7], '#e9e6de': [0.7], '#cfccc2': [0.85], '#111014': [0.92], '#33283f': [0.6] };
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
      ['head', made(don([HAT(INK, [[0.176, 0.1], [0.172, 0.168], [0.18, 0.164], [0.184, 0.105], [0.3, 0.1], [0.372, 0.109], [0.378, 0.1], [0.378, 0]]), HAT('#d9557c', [[0.187, 0.1075], [0.222, 0.1055]])], 0.07, -0.07), [-1, 1].map((s) => [0, 1, 2].map((i) => tube('#24181a', [[s * 0.001, 0.0885 - i * 0.0022, 0.1525], [s * 0.014, 0.0875 - i * 0.0026, 0.1505], [s * 0.029, 0.0835 - i * 0.0014, 0.143], [s * (0.04 - i * 0.002), 0.0862 + i * 0.0006, 0.1355], [s * (0.047 - i * 0.003), 0.0945 - i * 0.002, 0.13]], 0.0031, 18, 6, (u) => 0.16 + 0.84 * Math.pow(1 - u, 0.75)))))],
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
      ['chest', made([-1, 1].map((s) => [rbox(GOLD, 0.085, 0.012, 0.06, 0.005, 0, 0, 0).rotateZ(-s * 0.5).translate(s * 0.185, 0.384, 0), orb(GOLD, 0.009, s * 0.155, 0.404, 0, 1, 0.6, 1, 7, 5)]), [0, 1, 2].map((i) => box(['#b3122a', '#e9e6de', GOLD][i], 0.015, 0.02, 0.004, 0.058 + i * 0.016, 0.255, 0.1615)), [0.1, 0.03].map((y) => orb(GOLD, 0.008, 0, y, 0.164, 1, 1, 0.5, 8, 6)))],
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

/* ───── 배우 ───── */
let mat;
const live = new Set(),
  GEAR = [];
// 시민과 적을 그리는 사이에 함께 목록에 넣는다(people.js 의 updatePeople 이 부른다)
G.castTick = () => {
  for (const a of live) if (a.root.visible) a.draw();
};
export function manRig(k) {
  if (!people()) return null; // 사람 모델을 읽지 못했으면 부른 쪽이 예전처럼 간부 모델을 쓴다
  const m = MEN[k],
    r = { id: k, h: m.h, w: m.w, big: 1, fem: !!m.fem, gait: m.gait || 'walk', parts: wear(m), items: [] },
    p = person({ ...r, parts: [] }, 300 + k),
    L = (p.look = look(r)),
    face = liveFace(L), // 눈 깜빡임, 눈길, 표정, 말하는 입(영웅과 같은 얼굴 연기). 장면 엔진이 face.say, look, feel 을 넣는다
    { J, root } = p,
    eye = new THREE.Object3D(),
    hand = {},
    shown = [];
  L.old = m.old;
  L.brim = m.brim; // 모자챙이 이마와 눈에 드리우는 그늘(0~1)
  if (m.lip) L.C.set(new THREE.Color(m.lip).toArray(), 52); // 입술 색(색표의 열세 번째 칸)
  p.armR = m.armR || '';
  // 장면 엔진은 머리 관절로 얼굴을 찾고 고개를 돌린다. 시민의 머리 관절은 목에 있어서 얼굴 자리를 따로 내주고, 돌리는 것은 목으로 넘긴다
  eye.position.set(0, 0.125, 0.05);
  eye.rotateY = (a) => J.head.rotateY(a * 1.5); // 간부 모델은 목도 함께 돌린다. 그만큼 더 돌린다
  eye.rotateX = (a) => J.head.rotateX(a);
  J.head.add(eye);
  // 손에 든 것: 메시의 팔은 관절보다 어깨 폭만큼 바깥에 있다(armShift). 가슴 밑에 두고 팔꿈치 자리를 매번 옮겨 적는다
  for (const s of 'LR') {
    hand[s] = new THREE.Object3D();
    hand[s].matrixAutoUpdate = false;
    J.chest.add(hand[s]);
  }
  mat ??= surf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 }), 'paint');
  for (const [at, g, when] of (GEAR[k] ??= m.gear())) {
    const o = new THREE.Mesh(g, mat);
    g.boundingSphere || g.computeBoundingSphere();
    o.receiveShadow = true;
    o.castShadow = g.boundingSphere.radius > 0.09; // 열쇠, 약병, 브로치처럼 작은 것은 그림자가 보이지 않고 그리기 호출만 늘린다
    if (at === 'chest' || at === 'hips') o.scale.set(L.w, 1, L.w); // 몸통은 몸집만큼 넓다
    (hand[at.slice(4)] || J[at]).add(o);
    if (when) shown.push([o, when]);
  }
  root.visible = false;
  scene.add(root);
  let t = k * 1.7,
    say = 0;
  const me = {
    man: 1.1, // 얼굴을 잡을 때 화각을 넓히는 배율(tale.js 의 close). 시민의 얼굴은 영웅보다 단순해서 조금 넓게 잡는다
    face,
    root,
    J: { head: eye },
    p,
    // o: { p, yaw, sp 속도(간부 키에 맞춘 값), act, at, w, say 말하는 중 }
    pose(o, dt) {
      const T = p.T,
        sp = (o.sp * 1.9) / BOSS[k].tall,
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
      if (face) face.tick(dt);
      else L.gasp = say * clamp(0.1 + 0.1 * sin(t * 11.3) + 0.07 * sin(t * 17.9 + 1), 0, 0.26); // 모양키가 없는 옛 모델 파일: 놀란 얼굴로 입만 여닫는다
    },
    draw() {
      for (const s of 'LR') {
        const e = hand[s].matrix.multiplyMatrices(J['sh' + s].matrix, J['el' + s].matrix).elements;
        e[12] += armShift(L, s === 'L' ? 1 : -1);
      }
      root.updateMatrixWorld(true);
      put(p, L, false, 0);
    },
    dispose() {
      live.delete(me);
      scene.remove(root);
    },
  };
  live.add(me);
  return me;
}
