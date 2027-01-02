import { cloth, metal } from './textures.js';
import { heroDetail } from './rigDetail.js';
import * as THREE from 'three';
import { ribbonMat } from './fx.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FA, PI, Q, S, SH, TH, UA, V, clamp, cos, lerp, sin } from './core.js';
import { h01 } from './city.js';
import { scene } from './view.js';
import { U as SURF, nearFade } from './surface.js';
import { modelBody, modelOf } from './models.js';

export const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, ...o });
export function add(parent, geo, m, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  o.castShadow = true;
  parent.add(o);
  return o;
}
// [높이, 반지름] 목록을 부드럽게 이어 근육 윤곽이 있는 회전체를 만든다 (아래에서 위로)
export const lathe = (...k) =>
  new THREE.LatheGeometry(
    new THREE.SplineCurve(k.map(([y, r]) => new THREE.Vector2(r, y))).getPoints(22).map((p) => ((p.x = Math.max(p.x, 0.0001)), p)),
    18,
  );
export const ball = (r) => new THREE.SphereGeometry(r, 18, 14);
/* 오리지널 캐릭터 다섯. 뼈대 길이는 같고 체형, 갑옷, 머리, 장비, 능력이 다르다 */
export const BASE = {
  run: 11.5,
  jump: 11,
  boost: 26,
  drain: 42,
  climb: 11,
  perfect: 1.15,
  trick: 1,
  trickXp: 1,
  scale: 1,
  w: 1,
  stretch: 1.6,
  spring: 95,
  reel: 9,
  range: 62,
  lift: 0,
  snap: 0,
};
// col: 속옷, 장갑판, 장식, 천과 부츠, 발광
export const CHARS = [
  {
    ...BASE,
    name: '애셔',
    en: 'ASHER',
    tag: '불탄 오른팔',
    past: '헬의 넘버 2였다. 빈 무기고인 줄 알고 폭탄 타이머를 켰다가, 위에 서커스가 있는 걸 알고 끄려 했다. 그 순간 동생처럼 키운 아자르에게 찔려 불 속에 버려졌다. 타이머를 켠 사람이 자신이라는 말을 아직 아무에게도 하지 못했다.',
    snap: 5,
    desc: '불씨 사슬. 채찍처럼 휘감겨 걸리는 순간 앞으로 낚아챕니다. 완벽한 타이밍에 줄을 놓으면 남들보다 크게 가속합니다.',
    skill: '잿불 질주',
    sd: '보는 방향으로 불길을 남기며 돌진',
    cd: 6,
    perfect: 1.3,
    ribbon: 'neck',
    col: [0x24222a, 0x3c3942, 0x9a8f88, 0x17151b, 0xff6a1c],
  },
  {
    ...BASE,
    name: '카르돈',
    en: 'KARDON',
    tag: '부러진 배지',
    past: '강력계 형사였다. 지원을 기다리라는 명령을 따르다 십이 분을 놓쳤고, 불 속에서 아이 셋을 안고 나왔다. 범인이 헬이라고 보고서에 썼다가 쫓겨났다. 압수 창고에서 추진기를 꺼내 입고 혼자 수사를 계속한다.',
    reel: 19,
    stretch: 0.7,
    spring: 190,
    desc: '추진기와 기관포. 줄 대신 하늘을 날며 싸웁니다. 왼쪽 버튼은 기관포, 오른쪽 버튼은 유도탄 여섯 발입니다. 20초 넘게 떠 있으면 엔진이 과열되니 틈틈이 내려서서 식히세요. 발은 느립니다.',
    fly: true,
    skill: '낙하 강타',
    sd: '공중에서 내리꽂아 충격파, 직후 점프는 두 배',
    cd: 5,
    run: 9.5,
    jump: 10,
    drain: 17,
    scale: 1.1,
    w: 1.2,
    col: [0x1c212d, 0x3b3f47, 0xa9b0b8, 0x12141a, 0x35e6c4],
  },
  {
    ...BASE,
    name: '제피라',
    en: 'ZEPHYRA',
    tag: '마지막 곡예사',
    past: '달무리 서커스의 공중그네 곡예사였다. 천막 밖으로 튕겨 나갔다가 짝 리오를 구하러 다시 들어갔다. 단원 가운데 혼자 살아남아, 그날 문을 밖에서 잠근 사람을 찾고 있다.',
    reel: 6,
    lift: 6.5,
    desc: '공중그네 줄과 불탄 천막. 바람이 몸을 받쳐 스윙이 가볍고 오래갑니다. 공중에서 스페이스를 누르고 있으면 천막 자락을 펼쳐 활공합니다.',
    skill: '상승 기류',
    sd: '돌풍을 타고 높이 솟구침',
    cd: 7,
    glide: true,
    w: 0.92,
    col: [0x17141a, 0xd8ccb4, 0xa08a62, 0x7c1f16, 0xffcf6a],
  },
  {
    ...BASE,
    name: '카젠',
    en: 'KAZEN',
    tag: '죽지 못한 사형수',
    past: '헬의 배선공이었다. 위에 아무도 없다는 말을 믿고 폭탄 배선을 했다가, 거기서 서커스를 한다는 걸 알고 불 속으로 뛰어들었다. 폭파범으로 몰려 재판도 없이 전기의자에 앉았지만 죽지 않았다.',
    reel: 11,
    desc: '전격 코일. 줄이 크게 늘어났다 튕기며, 가장 빨리 달리고 두 번 점프합니다.',
    skill: '오버드라이브',
    sd: '4초 동안 폭발적으로 빨라지고 기력이 줄지 않음',
    cd: 12,
    run: 15.5,
    jump: 12,
    dbl: true,
    stretch: 3,
    spring: 42,
    scale: 0.97,
    w: 0.95,
    col: [0x55565b, 0x2b2d33, 0xb06a3c, 0x2a2e3a, 0x7fc8ff],
  },
  {
    ...BASE,
    name: '셀레인',
    en: 'SELEINE',
    tag: '별을 읽는 사람',
    past: '네온하르트 천문대의 연구원이었다. 스승에게 받은 서커스 표 세 장을 남편과 두 아이에게 주었다. 그날 밤 아홉 시에 땅 밑에서 기록된 심장 박동이 무엇인지 쫓고 있다.',
    range: 84,
    desc: '별자리를 잇는 은빛 실. 가장 먼 곳까지 닿습니다. 기술이 더 빠르고 곡예 경험치를 1.5배로 받습니다.',
    skill: '위상 도약',
    sd: '보는 방향으로 순간 이동',
    cd: 5,
    trick: 1.35,
    trickXp: 1.5,
    scale: 1.01,
    w: 0.9,
    ribbon: 'head',
    col: [0x1e2026, 0x4a3426, 0xb8964e, 0x141a30, 0x9a8cff],
  },
];
/* 곡면 장갑판: 몸 표면 함수 위에 가장자리가 꺾인 판을 얹는다. bot, top 은 숫자나 u(0~1) 함수 */
export const val = (f, u) => (typeof f === 'function' ? f(u) : f);
export function patchGeo(sf, a0, a1, bot, top, off = 0.01, edge = -0.003, nu = 14, nv = 6) {
  const P = [],
    I = [],
    us = [0, 0.05, ...Array.from({ length: nu - 1 }, (_, i) => 0.05 + (0.9 * (i + 1)) / nu), 0.95, 1],
    vs = [0, 0.09, ...Array.from({ length: nv - 1 }, (_, i) => 0.09 + (0.82 * (i + 1)) / nv), 0.91, 1],
    W = us.length,
    H = vs.length;
  vs.forEach((v, j) =>
    us.forEach((u, i) => {
      const e = i === 0 || j === 0 || i === W - 1 || j === H - 1;
      P.push(...sf(lerp(a0, a1, u), lerp(val(bot, u), val(top, u), v), e ? edge : off));
    }),
  );
  for (let j = 0; j < H - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const a = j * W + i;
      I.push(a, a + 1, a + W + 1, a, a + W + 1, a + W);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
export const profile = (...k) => {
  const c = new THREE.SplineCurve(k.map(([y, q]) => new THREE.Vector2(y, q))).getPoints(48);
  return (y) => {
    let i = 1;
    while (i < 48 && c[i].x < y) i++;
    const a = c[i - 1],
      b = c[i];
    return lerp(a.y, b.y, clamp((y - a.x) / (b.x - a.x || 1), 0, 1));
  };
};
export const blade = (pts, th = 0.012) => {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
  return new THREE.ExtrudeGeometry(s, {
    depth: th,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
    steps: 1,
  }).translate(0, 0, -th / 2);
};
export const plate = (p, sf, m, a0, a1, b, t, off, edge, nu, nv) => add(p, patchGeo(sf, a0, a1, b, t, off, edge, nu, nv), m);
export const both = (p, sf, m, a0, a1, b, t, off, edge) => {
  plate(p, sf, m, a0, a1, b, t, off, edge);
  const f = (q) => (typeof q === 'function' ? (u) => q(1 - u) : q);
  plate(p, sf, m, -a1, -a0, f(b), f(t), off, edge);
};
// 얼굴: 턱으로 갈수록 좁아지는 두상
export const FACE = (a, y, o) => {
  const t = clamp((y - 0.125) / 0.142, -1, 1),
    q = 0.098 * Math.sqrt(1 - t * t * 0.9995) + o,
    n = t < 0 ? t * t : 0,
    c = cos(a);
  return [sin(a) * q * (0.93 - 0.3 * n), y, c * q * (c > 0 ? 1.08 : 1.12 - 0.45 * n) + n * 0.012];
};
export const HOODS = (a, y, o) => {
  const t = clamp((y - 0.1) / 0.2, -1, 1),
    q = 0.137 * Math.sqrt(1 - t * t * 0.9995) + o;
  return [sin(a) * q * (1 - Math.max(0, t) * 0.12), y, cos(a) * q * 1.12 + Math.max(0, t) * 0.02];
};
export const eyes = (h, m, y, tilt, w = 0.5, th = 0.013, off = 0.02) =>
  both(
    h,
    FACE,
    m,
    0.1,
    0.1 + w,
    (u) => y + u * tilt,
    (u) => y + th * (1 - u * 0.35) + u * tilt,
    off,
    0.002,
  );
export const HEADS = [
  (h, A, B, C, D, G) => {
    plate(h, FACE, D, -PI, PI, -0.016, 0.264, 0.001, 0.001, 20, 10); // 애셔: 뾰족한 두건, 강철 가면, 불타는 눈매
    plate(
      h,
      FACE,
      B,
      -0.95,
      0.95,
      (u) => -0.014 + Math.abs(2 * u - 1) * 0.045,
      (u) => 0.108 + Math.abs(2 * u - 1) * 0.03,
      0.013,
    );
    plate(h, FACE, C, -0.09, 0.09, 0, 0.15, 0.022);
    eyes(h, G, 0.124, 0.02, 0.52, 0.015);
    for (const s of [1, -1])
      for (let i = 0; i < 3; i++) {
        const a = s * (0.3 + i * 0.12);
        plate(h, FACE, D, a - 0.03, a + 0.03, 0.028, 0.07, 0.018);
      }
    plate(
      h,
      HOODS,
      D,
      -PI,
      PI,
      (u) => {
        const a = Math.abs(2 * u - 1) * PI;
        return lerp(0.182 + 0.03 * cos(a * 2.6), -0.075, clamp((a - 0.55) / 0.38, 0, 1));
      },
      0.2995,
      0,
      0,
      34,
      12,
    );
    plate(
      h,
      HOODS,
      G,
      -0.62,
      0.62,
      (u) => 0.186 + 0.012 * (1 - Math.abs(2 * u - 1)),
      (u) => 0.192 + 0.012 * (1 - Math.abs(2 * u - 1)),
      0.004,
      0.001,
    );
  },
  (h, A, B, C, D, G) => {
    plate(h, FACE, B, -PI, PI, -0.016, 0.264, 0.012, 0.012, 9, 4); // 카르돈: 각진 중장 투구
    plate(h, FACE, D, -1.1, 1.1, 0.108, 0.158, 0.018);
    plate(h, FACE, G, -0.82, 0.82, 0.126, 0.14, 0.024, 0.004);
    plate(
      h,
      FACE,
      C,
      -1.2,
      1.2,
      (u) => 0.152 + 0.012 * Math.abs(2 * u - 1),
      (u) => 0.182 + 0.02 * Math.abs(2 * u - 1),
      0.04,
      0.01,
    );
    plate(h, FACE, B, -1.05, 1.05, (u) => -0.03 + 0.04 * Math.abs(2 * u - 1), 0.104, 0.032, 0.004);
    for (const s of [1, -1]) {
      for (let i = 0; i < 3; i++) add(h, new THREE.BoxGeometry(0.009, 0.04, 0.012), D, s * (0.018 + i * 0.018), 0.05, 0.14 - i * 0.006);
      add(h, new THREE.CylinderGeometry(0.036, 0.042, 0.03, 6).rotateZ(PI / 2), C, s * 0.11, 0.12, -0.005);
      add(
        h,
        blade([
          [0, 0],
          [0.05, 0.02],
          [0.07, 0.13],
          [0.03, 0.08],
        ]),
        C,
        s * 0.12,
        0.13,
        -0.02,
      ).rotation.y = PI / 2;
    }
    add(
      h,
      blade(
        [
          [-0.12, 0],
          [0.1, 0],
          [0.06, 0.035],
          [-0.1, 0.05],
        ],
        0.02,
      ),
      C,
      0,
      0.25,
      0,
    ).rotation.y = -PI / 2;
  },
  (h, A, B, C, D, G) => {
    plate(h, FACE, D, -PI, PI, -0.016, 0.264, 0.002, 0.002, 20, 10); // 제피라: 칼날 삿갓과 상앗빛 반가면
    plate(
      h,
      FACE,
      B,
      -1.05,
      1.05,
      (u) => 0.07 + 0.045 * Math.abs(2 * u - 1) ** 1.5,
      (u) => 0.175,
      0.012,
    );
    eyes(h, G, 0.118, 0.026, 0.5, 0.011);
    both(h, FACE, G, 0.62, 0.72, 0.075, 0.112, 0.018, 0.002);
    const hat = new THREE.LatheGeometry(
      [
        [0.001, 0.305],
        [0.02, 0.298],
        [0.075, 0.25],
        [0.16, 0.212],
        [0.262, 0.192],
        [0.268, 0.186],
        [0.16, 0.196],
        [0.07, 0.215],
        [0.001, 0.225],
      ]
        .reverse()
        .map((p) => new THREE.Vector2(...p)),
      12,
    );
    add(h, hat, B).rotation.x = 0.07;
    add(h, new THREE.TorusGeometry(0.266, 0.0045, 5, 48).rotateX(PI / 2), G, 0, 0.19, 0).rotation.x = 0.07;
    for (const s of [1, -1])
      add(
        h,
        blade(
          [
            [0, 0],
            [0.012, 0],
            [0.02, -0.3],
            [0.006, -0.36],
            [-0.004, -0.28],
          ],
          0.003,
        ),
        G,
        s * 0.15,
        0.19,
        0.0,
      );
  },
  (h, A, B, C, D, G) => {
    plate(h, FACE, B, -PI, PI, -0.016, 0.264, 0.012, 0.012, 22, 10); // 카젠: 뒤로 뻗은 유선형 헬멧
    plate(
      h,
      FACE,
      D,
      -1.25,
      1.25,
      (u) => 0.07 + 0.035 * Math.abs(2 * u - 1),
      (u) => 0.175 + 0.012 * Math.abs(2 * u - 1),
      0.022,
      0.006,
    );
    plate(
      h,
      FACE,
      G,
      -1.25,
      1.25,
      (u) => 0.064 + 0.035 * Math.abs(2 * u - 1),
      (u) => 0.071 + 0.035 * Math.abs(2 * u - 1),
      0.025,
      0.008,
    );
    plate(h, FACE, C, -0.5, 0.5, (u) => -0.012 + 0.03 * Math.abs(2 * u - 1), 0.05, 0.024, 0.006);
    add(
      h,
      blade(
        [
          [-0.05, 0.0],
          [0.1, 0.0],
          [0.03, 0.035],
          [-0.2, 0.075],
          [-0.13, 0.02],
        ],
        0.014,
      ),
      C,
      0,
      0.245,
      0,
    ).rotation.y = -PI / 2;
    for (const s of [1, -1]) {
      const f = add(
        h,
        blade(
          [
            [0.05, -0.02],
            [0.03, 0.03],
            [-0.2, 0.085],
            [-0.1, 0.0],
          ],
          0.01,
        ),
        C,
        s * 0.104,
        0.14,
        -0.02,
      );
      f.rotation.set(0, -PI / 2, s * -0.18);
      const g = add(
        h,
        blade(
          [
            [0.04, -0.006],
            [0.03, 0.008],
            [-0.12, 0.034],
            [-0.06, 0.006],
          ],
          0.012,
        ),
        G,
        s * 0.112,
        0.135,
        -0.02,
      );
      g.rotation.set(0, -PI / 2, s * -0.18);
    }
  },
  (h, A, B, C, D, G) => {
    plate(h, FACE, D, -PI, PI, -0.016, 0.264, 0.004, 0.004, 20, 10); // 셀레인: 은빛 가면과 높이 묶은 머리
    plate(
      h,
      FACE,
      C,
      -0.92,
      0.92,
      (u) => -0.012 + 0.06 * Math.abs(2 * u - 1) ** 1.4,
      (u) => 0.176 - 0.02 * Math.abs(2 * u - 1),
      0.011,
    );
    eyes(h, G, 0.112, 0.03, 0.5, 0.011);
    plate(h, FACE, G, -0.018, 0.018, 0.02, 0.075, 0.016, 0.004);
    plate(
      h,
      FACE,
      D,
      -PI,
      PI,
      (u) => {
        const a = Math.abs(2 * u - 1) * PI;
        return lerp(0.178, 0.02, clamp((a - 0.7) / 0.5, 0, 1));
      },
      0.264,
      0.022,
      0.01,
      30,
      8,
    );
    add(h, new THREE.TorusGeometry(0.05, 0.006, 5, 24, PI * 1.15), G, 0, 0.215, 0.112).rotation.z = PI * 0.925;
    for (const s of [1, -1]) {
      const b = add(
        h,
        blade(
          [
            [0, 0],
            [0.028, -0.01],
            [0.024, -0.13],
            [0.004, -0.2],
            [-0.004, -0.1],
          ],
          0.006,
        ),
        D,
        s * 0.088,
        0.17,
        0.05,
      );
      b.rotation.y = s * 0.9;
      if (s < 0) ((b.scale.x = -1), (b.material = D));
    }
    add(h, new THREE.CylinderGeometry(0.03, 0.038, 0.05, 8), C, 0, 0.225, -0.115).rotation.x = -0.9;
  },
];
export const SC = 11, // 목도리 자락: 물리 점
  SR = 21, // 그리는 줄
  SW = 8; // 한 줄의 점
/* 캐릭터별 줄: core 심지 굵기, gap 고리 간격, wave 출렁임, link 고리 모양, tip 끝 장식 */
export const flat = (g, x, y, z) => g.scale(x, y, z),
  claw = (n) =>
    mergeGeometries(
      Array.from({ length: n }, (_, i) =>
        new THREE.ConeGeometry(0.05, 0.34, 6)
          .translate(0, 0.12, 0)
          .rotateX(0.75)
          .rotateY((i / n) * 2 * PI),
      ),
    );
// 별 매듭: 각진 알에서 가로세로로 뻗은 긴 빛살과 그 사이의 짧은 빛살. r 은 긴 빛살의 길이
export const spark8 = (r) => {
  const ray = (l, a, b) => new THREE.OctahedronGeometry(r).scale(l, 0.15, 0.15).rotateZ(a).rotateY(b);
  return mergeGeometries([new THREE.OctahedronGeometry(r * 0.36), ray(1, 0, 0), ray(1, PI / 2, 0), ray(1, 0, PI / 2), ray(0.5, PI / 4, 0), ray(0.5, -PI / 4, 0)]);
};
// 애셔의 사슬: 모난 쇠판을 따내고 미늘을 세운 고리. 바깥은 식은 쇠, 안쪽 모서리만 달아올라 있다
export const barb = () => {
    const P = (a) => a.map(([x, y]) => new THREE.Vector2(x, y)),
      half = [[0.03, 0.158], [0.068, 0.112], [0.056, 0.01], [0.104, -0.062], [0.064, -0.086], [0.062, -0.122], [0.028, -0.158]],
      hole = [[0.012, 0.112], [0.031, 0.086], [0.028, -0.092], [0.012, -0.112]],
      s = new THREE.Shape(P([...half, ...half.map(([x, y]) => [-x, y]).reverse()]));
    s.holes.push(new THREE.Path(P([...hole, ...hole.map(([x, y]) => [-x, y]).reverse()])));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelThickness: 0.011, bevelSize: 0.009, bevelOffset: -0.009, bevelSegments: 1 }).translate(0, 0, -0.01),
      p = g.attributes.position,
      c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)),
        y = Math.abs(p.getY(i)),
        hot = x < 0.045 && y < 0.126 ? 1 : 0;
      c.set([hot, hot, hot], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g.scale(1.15, 1.1, 1.3);
  },
  // 고리 재질. 꼭짓점 색이 있으면 색으로 쓰고, hot 이면 색이 밝은 곳만 달아오른다
  linkMat = (d, m) => {
    if (d.hot)
      m.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 color;varying float vHot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHot=color.r;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHot;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance*=.012+vHot*vHot*2.2;');
      };
    return m;
  };
// path(o,u,len,t,r,A,B): 직선에서 벗어나는 모양. slide: 고리가 손 쪽으로 감기는 속도
export const bow = (o, u, k) => {
    o.y -= sin(u * PI) * k;
  },
  jag = (i, t, k) => h01(i, Math.floor(t * 22), k) - 0.5;
// wind: 손을 뒤로 젖히는 시간, fly: 줄이 날아가는 시간. 둘이 지나야 줄이 걸려 몸을 당긴다
export const ROPES = [
  {
    core: 0,
    gap: 0.235,
    color: 0x77706f,
    glow: 0xff5a14,
    gi: 1,
    metal: 0.8,
    hot: 1,
    wind: 0.14,
    fly: 0.16,
    link: barb,
    turn: (i) => ((i % 2) * PI) / 2 + PI / 4,
    // 창날 하나에 뒤로 꺾인 미늘 넷
    tip: () =>
      mergeGeometries([
        new THREE.OctahedronGeometry(0.1).scale(1, 3.4, 0.42).translate(0, 0.2, 0),
        ...[0, 1, 2, 3].map((i) =>
          new THREE.OctahedronGeometry(0.05)
            .scale(0.8, 4.2, 0.5)
            .translate(0, -0.16, 0)
            .rotateX(-0.75)
            .translate(0, 0.2, 0)
            .rotateY(((i + 0.5) * PI) / 2),
        ),
      ]),
    fx: [0xff6a18, 0xffb22e, 0xe8401a],
    path(o, u, L, t, r, A, B) {
      const w = 1.5 * Math.exp(-5 * r.t) * u,
        q = u * 9 - r.t * 26;
      o.addScaledVector(A, sin(q) * w).addScaledVector(B, cos(q) * w);
      bow(o, u, Math.max(0, 0.028 * L - (r.tension || 0) * 0.004) + 0.05 * sin(t * 6 + u * 8) * sin(u * PI));
    },
  }, // 채찍처럼 감기며 날아가 처진다
  {
    core: 0.021,
    wire: 0x35e6c4, // 강철 가닥 사이로 비치는 심
    metal: 0.75,
    gap: 0.34,
    color: 0xc3cbd3,
    glow: 0x35e6c4,
    gi: 0.02,
    wind: 0.15,
    fly: 0.12,
    slide: 1,
    // 세 가닥을 꼰 강철 밧줄. 한 마디에 120도 돌아 다음 마디와 이어진다
    link: () =>
      mergeGeometries(
        [0, 1, 2].map((i) => {
          const L = Array.from({ length: 6 }, (_, k) => {
            const u = k / 5,
              a = ((i + u) * 2 * PI) / 3;
            return new THREE.Vector3(sin(a) * 0.03, (u - 0.5) * 0.35, cos(a) * 0.03);
          });
          return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L), 5, 0.024, 5);
        }),
      ),
    turn: () => 0,
    tip: () =>
      mergeGeometries(
        [claw(4).scale(1.9, 1.9, 1.9), new THREE.CylinderGeometry(0.11, 0.15, 0.3, 8).toNonIndexed().translate(0, -0.15, 0)].map((g) =>
          g.index ? g.toNonIndexed() : g,
        ),
      ),
    path(o, u, L, t, r, A) {
      o.addScaledVector(A, sin(u * PI) * 0.03 * sin(t * 70) * Math.min(1, (r.tension || 0) * 0.012));
    },
  }, // 곧게 꽂히고 팽팽하게 떤다
  {
    core: 0,
    gap: 0.26,
    color: 0xc4ad82,
    glow: 0x2a140a,
    gi: 0.5,
    wind: 0.15,
    fly: 0.18,
    taper: 1,
    // 불탄 천막 줄: 붉은 폭과 크림색(color) 폭이 비스듬히 번갈아 온다. 양 끝단은 톱니로 찢기고 그을렸다
    link: () => {
      let g = new THREE.PlaneGeometry(0.3, 0.28, 12, 2);
      const e = g.attributes.position;
      for (let i = 0; i < e.count; i++) {
        const x = e.getX(i) / 0.15;
        e.setZ(i, sin(x * 8.5) * 0.017 * (1.15 - x * x * 0.5));
        if (Math.abs(x) > 0.99 && Math.abs(e.getY(i)) < 0.01) e.setX(i, x * 0.127);
        e.setY(i, e.getY(i) + x * 0.05);
      }
      g.computeVertexNormals();
      g = g.toNonIndexed(); // 면마다 칠해 줄무늬 경계를 또렷하게 한다
      const p = g.attributes.position,
        c = new Float32Array(p.count * 3),
        q = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const f = Math.floor(i / 6), // 네모 칸 번호: 가로 열둘, 세로 둘
          x = p.getX(i) / 0.15,
          e = Math.min(f % 12, 11 - (f % 12)); // 끝단에서 몇 칸 안쪽인가
        q.set(e ? (f < 12 ? 0xb5362c : 0xffffff) : 0x2a1d17).multiplyScalar((0.6 + 0.4 * cos(x * 8.5) ** 2) * (e === 1 ? 0.45 : 0.72 + 0.28 * h01(f, 3, 7)));
        q.toArray(c, i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return g;
    },
    turn: (i, t) => 0.7 * sin(i * 0.07 - t * 3) + i * 0.02,
    tip: () => new THREE.OctahedronGeometry(0.2).scale(1, 1.7, 0.25),
    fx: [0xffe6b0, 0xffcf6a],
    path(o, u, L, t, r, A, B) {
      const e = sin(u * PI) * (0.42 + 0.9 * Math.exp(-3 * r.t));
      o.addScaledVector(A, e * sin(u * 7 - t * 4)).addScaledVector(B, e * 0.7 * sin(u * 4.3 - t * 2.7));
    },
  }, // 느긋하게 물결치는 천막 줄
  {
    core: 0.017,
    gap: 0.6,
    color: 0xc8e8ff,
    glow: 0x4aa8ff,
    gi: 1.4,
    wind: 0.1,
    fly: 0.08,
    zig: 1,
    link: () => new THREE.TorusGeometry(0.1, 0.011, 5, 10).rotateX(PI / 2 - 0.4),
    turn: (i, t) => i * 2.4 + t * 14,
    // 손안에서 사방으로 튀는 방전: 작은 알맹이와 길이가 제각각인 가는 가시 일곱
    tip: () => mergeGeometries([new THREE.IcosahedronGeometry(0.045, 1), ...[0.26, 0.17, 0.22, 0.13, 0.24, 0.15, 0.19].map((l, i) => new THREE.OctahedronGeometry(l).scale(1, 0.07, 0.07).rotateZ(i * 0.9).rotateY(i * 2.4))]),
    fx: [0x8fd0ff, 0xffffff],
    path(o, u, L, t, r, A, B) {
      const i = Math.round(u * 20),
        e = u < 0.02 || u > 0.98 ? 0 : 0.5 + 0.7 * Math.exp(-4 * r.t);
      o.addScaledVector(A, jag(i, t, 3) * e).addScaledVector(B, jag(i, t, 8) * e);
    },
  }, // 매 순간 꺾임이 바뀌는 번개
  {
    core: 0.009,
    gap: 0.9,
    color: 0xe6e8f4,
    glow: 0x9a8cff,
    gi: 0.7,
    wind: 0.14,
    fly: 0.14,
    // 별자리 줄: 한 마디에 큰 별 하나와 작은 별 하나
    link: () => mergeGeometries([spark8(0.15), spark8(0.07).rotateY(0.8).translate(0, 0.27, 0)]),
    turn: (i, t) => i * 0.7 + t * 1.5,
    // 별 갈고리: 큰 별에서 뒤로 휜 발톱 넷
    tip: () => mergeGeometries([spark8(0.34).translate(0, 0.12, 0), claw(4).toNonIndexed().rotateX(PI).scale(1.25, 1.1, 1.25).translate(0, 0.16, 0)]),
    fx: [0xcfc6ff, 0xffffff],
    path() {},
  },
]; // 팽팽한 은빛 선에 크고 작은 별 매듭이 이어진다
export const RSEG = 20,
  RMAX = 320;
export function makeRope(k) {
  const d = ROPES[k],
    m = mat(d.color, { emissive: d.glow, emissiveIntensity: d.gi, roughness: d.metal ? 0.32 : 0.4, metalness: d.metal ?? 0, side: THREE.DoubleSide }),
    geo = d.link(),
    lm = linkMat(d, d.hot ? m.clone() : geo.attributes.color ? Object.assign(m.clone(), { vertexColors: true, roughness: 0.5 }) : m);
  const core = new THREE.InstancedMesh(new THREE.CylinderGeometry(d.core || 0.01, d.core || 0.01, 1, 7).translate(0, 0.5, 0), d.wire ? mat(0x0b1a18, { emissive: d.wire, emissiveIntensity: 1.1 }) : m, RSEG),
    links = new THREE.InstancedMesh(geo, lm, RMAX),
    tip = new THREE.Mesh(d.tip(), m);
  for (const o of [core, links, tip]) {
    o.frustumCulled = false;
    o.visible = false;
    scene.add(o);
  }
  links.castShadow = true;
  return { d, core, links, tip, all: [core, links, tip] };
}
// 다친 만큼 그을음이 번지고 갈라진 틈이 빛난다. 좌표는 관절 기준이라 움직여도 무늬가 붙어 있다
export const scorch = (m, u, c, near = SURF.uNear) => {
  m.onBeforeCompile = (s) => {
    s.uniforms.dmg = u;
    s.uniforms.uNear = near;
    s.uniforms.uDay = SURF.uDay;
    s.uniforms.dmgC = { value: new THREE.Color(c) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDmg;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDmg = position * 11.0;');
    // 내 몸은 다른 사람보다 조금 더 가까이까지 남긴다: 벽 앞에서 1.5m 쯤 당겨진 카메라에는 온전히 보여야 한다
    s.fragmentShader = nearFade(s.fragmentShader, '.7', '1.3')
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vDmg;
uniform float dmg, uDay;
uniform vec3 dmgC;
float dmgH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float dmgN(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dmgH(i), dmgH(i + vec3(1.0, 0.0, 0.0)), f.x), mix(dmgH(i + vec3(0.0, 1.0, 0.0)), dmgH(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(dmgH(i + vec3(0.0, 0.0, 1.0)), dmgH(i + vec3(1.0, 0.0, 1.0)), f.x), mix(dmgH(i + vec3(0.0, 1.0, 1.0)), dmgH(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float dmgA = 0.0;
float dmgK = 0.0;
if (dmg > 0.01) {
  dmgA = smoothstep(0.85 - dmg * 0.6, 1.0 - dmg * 0.5, dmgN(vDmg + 40.0) * 0.7 + dmgN(vDmg * 2.7 + 40.0) * 0.3);
  dmgK = (1.0 - smoothstep(0.0, 0.035, abs(dmgN(vDmg * 0.8 + 90.0) - 0.5))) * smoothstep(0.62 - dmg * 0.35, 0.8 - dmg * 0.35, dmgN(vDmg * 0.45 + 70.0)) * dmg;
  diffuseColor.rgb *= 1.0 - 0.8 * dmgA;
}`,
      )
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += dmgC * dmgK * 2.2;
// 어두운 거리에서도 윤곽이 읽히도록 가장자리에 달빛과 제 색을 얹는다
totalEmissiveRadiance += (vec3(0.34, 0.42, 0.54) + dmgC * 0.16) * mix(vec3(1.0), diffuseColor.rgb / max(0.03, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))), 0.65) * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0) * (0.55 + 0.45 * normal.y) * mix(0.62, 0.12, uDay);`);
  };
  m.customProgramCacheKey = () => 'dmg';
};
const CLOTH = cloth(),
  METAL = metal();
// 애셔의 목도리 자락: 굵은 올, 끝으로 갈수록 숯이 되고 해진 끝에 옅은 불씨만 남는다
let burntTex;
function burnt() {
  if (burntTex) return burntTex;
  const W = 128, H = 512, C = new Uint8Array(W * H * 4), E = new Uint8Array(W * H * 4), st = THREE.MathUtils.smoothstep;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = (y * W + x) * 4, t = y / (H - 1), i = x >> 2, j = y >> 2, up = (i + j) & 1, // 올 하나가 네 칸
        n = 0.5 + 0.27 * sin(x * 0.075 + 2 * sin(y * 0.031)) + 0.23 * sin(y * 0.11 + x * 0.05 + 2 * sin(x * 0.045)),
        yarn = (0.5 + 0.5 * sin((((up ? x : y) & 3) + 0.5) * (PI / 4))) * (0.86 + 0.14 * h01(up ? i : 900, up ? 900 : j, 7)),
        burn = st(t + (n - 0.5) * 0.13, 0.74, 0.92), seam = st(1 - Math.abs(sin(y * 0.1 + 1.9 * sin(x * 0.085 + 1) + 1.1 * sin(x * 0.21 + y * 0.05))), 0.72, 1) * st(sin(x * 0.19 + y * 0.07) + 0.8 * sin(x * 0.07 - y * 0.12), -0.1, 0.9);
      C[k] = C[k + 1] = C[k + 2] = 255 * lerp(0.66 + 0.34 * yarn, 0.12, burn);
      C[k + 3] = t > 0.995 - 0.07 * h01(i, 0, 9) ** 2 ? 0 : 255;
      const e = 0.7 * burn * seam * st(t, 0.84, 0.94);
      E[k] = 255 * e;
      E[k + 1] = 96 * e;
      E[k + 2] = 16 * e;
    }
  return (burntTex = [C, E].map((d) => Object.assign(new THREE.DataTexture(d, W, H), { colorSpace: THREE.SRGBColorSpace, channel: 1, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4, needsUpdate: true })));
}
// 합친 모양에 상자 투영으로 무늬 좌표를 만든다
// 손발 끝 잔상 리본: 최근 8개 위치를 부드럽게 이어 두 줄까지 그린다
export const TN = 8,
  TS = 4;
function makeTrail(c) {
  const rows = (TN - 1) * TS + 1,
    g = new THREE.BufferGeometry(),
    ix = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rows * 12), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rows * 12), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from({ length: rows * 8 }, (_, i) => (i % 2 ? ((i >> 2) % rows) / (rows - 1) : (i >> 1) % 2 ? 0 : 1)), 2));
  for (let k = 0; k < 2; k++)
    for (let i = 0; i < rows - 1; i++) {
      const a = (k * rows + i) * 2;
      ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  g.setIndex(ix);
  const m = new THREE.Mesh(g, ribbonMat());
  m.frustumCulled = m.visible = false;
  scene.add(m);
  return { m, rows, c: new THREE.Color(c).multiplyScalar(1.5), p: [[], []], on: ['', ''] };
}
function boxUV(g, k) {
  const p = g.attributes.position,
    n = g.attributes.normal,
    u = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    let x = 0,
      y = 0,
      z = 0;
    for (let j = 0; j < 3; j++) {
      x += Math.abs(n.getX(i + j));
      y += Math.abs(n.getY(i + j));
      z += Math.abs(n.getZ(i + j));
    }
    for (let j = i; j < i + 3; j++) {
      const a = x > y && x > z ? [p.getZ(j), p.getY(j)] : y > z ? [p.getX(j), p.getZ(j)] : [p.getX(j), p.getY(j)];
      u[j * 2] = a[0] * k;
      u[j * 2 + 1] = a[1] * k;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
  return g;
}
// 예전 방식의 몸(도형 조립). 새 모델이 없는 영웅과 비교 화면에 쓴다
function classicBody(ci) {
  const ch = CHARS[ci],
    w = ch.w,
    [c1, c2, c3, c4, c5] = ch.col;
  const phys = (c, o) => new THREE.MeshPhysicalMaterial({ color: c, ...o }),
    SUIT = mat(c1, { roughness: 0.82, normalMap: CLOTH, normalScale: new THREE.Vector2(0.55, 0.55) }),
    SUIT2 = phys(c2, { roughness: 0.62, metalness: ci === 2 ? 0.25 : 0.78, roughnessMap: METAL, clearcoat: 0.45, clearcoatRoughness: 0.35 }),
    CREAM = phys(c3, { roughness: 0.5, metalness: ci === 2 ? 0.4 : 0.9, roughnessMap: METAL, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    DARK = mat(c4, { roughness: 0.72, normalMap: CLOTH, normalScale: new THREE.Vector2(0.8, 0.8), side: THREE.DoubleSide }),
    GOLD = phys([0xb87a3a, 0xd6a23a, 0xc9b26a, 0x2c2f36, 0xd8c48a][ci], { roughness: 0.35, metalness: 0.95, roughnessMap: METAL }),
    AMBER = mat(c5, { emissive: c5, emissiveIntensity: 2.1, roughness: 0.3 });
  const dmg = { value: 0 };
  for (const m of [SUIT, SUIT2, CREAM, DARK, GOLD]) scorch(m, dmg, ch.col[4]);
  const root = new THREE.Group();
  scene.add(root);
  const J = {},
    cur = {},
    tails = [];
  const joint = (name, parent, x, y, z) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    J[name] = g;
    cur[name] = [0, 0, 0];
    return g;
  };
  const lat = (...k) => lathe(...k.map(([y, q]) => [y, q * w])),
    bal = (q) => ball(q * w),
    surf =
      (f, flat = 1) =>
      (a, y, o) => {
        const q = f(y) * w + o;
        return [sin(a) * q, y, cos(a) * q * flat];
      };
  const heavy = ci === 1,
    coat = ci === 0;
  // 골반과 벨트
  const PK = [
      [-0.13, 0.03],
      [-0.09, 0.108],
      [-0.02, 0.15],
      [0.06, 0.13],
      [0.13, 0.116],
    ],
    ps = surf(profile(...PK), 0.76);
  const pelvis = joint('pelvis', root, 0, 0, 0);
  add(pelvis, lat(...PK), SUIT, 0, 0, 0, 1, 1, 0.76);
  plate(pelvis, ps, DARK, -PI, PI, 0.035, 0.085, 0.014, 0.004, 24);
  plate(pelvis, ps, CREAM, -0.24, 0.24, 0.03, 0.09, 0.024);
  plate(pelvis, ps, AMBER, -0.12, 0.12, 0.054, 0.066, 0.029, 0.02);
  plate(pelvis, ps, SUIT2, -0.42, 0.42, (u) => -0.115 + 0.1 * Math.abs(2 * u - 1), 0.03, 0.014);
  both(pelvis, ps, SUIT2, 0.75, 1.75, (u) => -0.1 + 0.05 * u, 0.03, heavy ? 0.03 : 0.016);
  for (const s of [1, -1]) add(pelvis, new THREE.BoxGeometry(0.035, 0.06, 0.055), DARK, s * 0.142 * w, 0.045, -0.05).rotation.y = s * 0.5;
  // 허리와 가슴: 역삼각형 상체
  const SK = [
      [-0.05, 0.112],
      [0.04, 0.113],
      [0.12, 0.13],
      [0.22, 0.155],
    ],
    ss = surf(profile(...SK), 0.7);
  const spine = joint('spine', pelvis, 0, 0.08, 0);
  add(spine, lat(...SK), SUIT, 0, 0, 0, 1, 1, 0.7);
  for (let i = 0; i < 3; i++) both(spine, ss, SUIT2, 0.05, 0.5 - i * 0.03, -0.02 + i * 0.058, 0.032 + i * 0.058, 0.011);
  both(spine, ss, DARK, 0.62, 1.5, (u) => -0.03 + u * 0.03, 0.19, 0.009);
  plate(spine, ss, SUIT2, PI - 0.2, PI + 0.2, -0.03, 0.2, 0.016);
  const CK = [
      [-0.05, 0.128],
      [0.03, 0.156],
      [0.12, 0.187],
      [0.19, 0.176],
      [0.235, 0.12],
      [0.29, 0.058],
    ],
    cs = surf(profile(...CK), 0.67);
  const chest = joint('chest', spine, 0, 0.16, 0);
  add(chest, lat(...CK), SUIT, 0, 0, 0, 1, 1, 0.67);
  both(
    chest,
    cs,
    SUIT2,
    0.05,
    1.12,
    (u) => 0.062 + 0.035 * u,
    (u) => 0.212 - 0.05 * u * u,
    heavy ? 0.03 : 0.018,
  );
  both(
    chest,
    cs,
    SUIT2,
    2.0,
    3.06,
    (u) => 0.0 + 0.05 * (1 - u),
    (u) => 0.17 + 0.04 * u,
    0.017,
  );
  both(chest, cs, DARK, 1.2, 1.9, -0.03, 0.13, 0.008);
  plate(chest, cs, CREAM, PI - 0.09, PI + 0.09, -0.04, 0.23, 0.028);
  plate(chest, cs, AMBER, PI - 0.025, PI + 0.025, -0.02, 0.2, 0.034, 0.026);
  both(
    chest,
    cs,
    CREAM,
    0.12,
    0.95,
    (u) => 0.198 - 0.03 * u,
    (u) => 0.222 - 0.045 * u,
    heavy ? 0.04 : 0.026,
  ); // 쇄골 장식
  if (ci === 0) {
    plate(chest, cs, AMBER, -0.022, 0.022, -0.03, 0.18, 0.024, 0.012);
    both(
      chest,
      cs,
      AMBER,
      0.3,
      0.85,
      (u) => 0.1 + 0.02 * u,
      (u) => 0.107 + 0.02 * u,
      0.024,
      0.012,
    );
  }
  if (ci === 1)
    for (let i = 0; i < 3; i++) plate(chest, cs, AMBER, -0.26 + i * 0.05, 0.26 - i * 0.05, 0.09 + i * 0.032, 0.106 + i * 0.032, 0.041, 0.02);
  if (ci === 2)
    both(
      chest,
      cs,
      AMBER,
      0.02,
      0.62,
      (u) => 0.03 + 0.12 * u,
      (u) => 0.04 + 0.12 * u,
      0.026,
      0.012,
    );
  if (ci === 3) {
    both(
      chest,
      cs,
      AMBER,
      0.04,
      1.0,
      (u) => 0.15 - 0.07 * u,
      (u) => 0.162 - 0.07 * u,
      0.026,
      0.014,
    );
    both(
      chest,
      cs,
      CREAM,
      0.5,
      1.05,
      (u) => 0.06 + 0.03 * u,
      (u) => 0.1 - 0.0 * u,
      0.028,
    );
  }
  if (ci === 4) {
    plate(
      chest,
      cs,
      AMBER,
      -0.05,
      0.05,
      (u) => 0.1 + 0.03 * Math.abs(2 * u - 1),
      (u) => 0.17 - 0.03 * Math.abs(2 * u - 1),
      0.03,
      0.012,
    );
    both(
      chest,
      cs,
      CREAM,
      0.1,
      0.8,
      (u) => 0.055 + 0.02 * u,
      (u) => 0.07 + 0.03 * u,
      0.026,
    );
  }
  const collar = (a, y, o) => {
    const q = 0.078 * w + (y - 0.2) * (coat ? 0.42 : 0.18) + o;
    return [sin(a) * q, y, cos(a) * q * 0.95 - 0.005];
  };
  plate(chest, collar, coat ? DARK : SUIT2, 0.6, 2 * PI - 0.6, 0.19, (u) => (coat ? 0.35 : 0.3) + 0.02 * sin(u * PI), 0.012, 0, 26);
  const neck = joint('neck', chest, 0, 0.265, 0);
  add(neck, lat([-0.03, 0.066], [0.04, 0.049], [0.12, 0.05]), SUIT);
  const head = joint('head', neck, 0, 0.085, 0.008);
  HEADS[ci](head, SUIT, SUIT2, CREAM, DARK, AMBER);
  const fingers = { L: [], R: [] };
  const AK = [
      [-UA, 0.036],
      [-0.21, 0.044],
      [-0.12, 0.055],
      [-0.03, 0.056],
      [0.02, 0.03],
    ],
    FK = [
      [-FA, 0.026],
      [-0.17, 0.037],
      [-0.07, 0.046],
      [0, 0.036],
    ],
    TK = [
      [-TH, 0.049],
      [-0.33, 0.058],
      [-0.17, 0.082],
      [-0.05, 0.09],
      [0.03, 0.05],
    ],
    KK = [
      [-SH, 0.033],
      [-0.3, 0.041],
      [-0.13, 0.061],
      [-0.04, 0.052],
      [0, 0.047],
    ];
  const as = surf(profile(...AK)),
    fs = surf(profile(...FK)),
    ts = surf(profile(...TK)),
    ks = surf(profile(...KK));
  for (const S of ['L', 'R']) {
    const s = S === 'L' ? 1 : -1,
      out = (s * PI) / 2;
    const cl = joint('cl' + S, chest, s * 0.06, 0.19, 0),
      sh = joint('sh' + S, cl, s * (0.132 + (w - 1) * 0.13), 0, 0);
    add(sh, bal(0.066), SUIT, 0, -0.008, 0, 1, 1.05, 0.95);
    add(sh, lat(...AK), SUIT);
    plate(sh, as, SUIT2, out - 1.15, out + 1.15, (u) => -0.2 - 0.03 * sin(u * PI), -0.1, 0.011);
    // 어깨 갑옷: 겹쳐진 비늘판
    const dome = (r, sy) => (a, y, o) => {
      const t = clamp(y, 0, 1),
        q = (r + o) * Math.sqrt(1 - t * t * 0.9995);
      return [sin(a) * q, y * (r + o) * sy, cos(a) * q];
    };
    const pauldron = (r, x, y, rz, m, cut = 0) => {
      const g = add(
        sh,
        patchGeo(dome(r, 0.8), -PI, PI, (u) => cut * (1 - Math.abs(sin(u * PI))), 1, 0, 0, heavy ? 9 : 20, 5),
        m,
        s * x,
        y,
        0,
      );
      g.rotation.z = -s * rz;
    };
    if (heavy) {
      pauldron(0.135, 0.035, -0.035, 0.5, SUIT2);
      pauldron(0.125, 0.03, 0.02, 0.42, CREAM);
      pauldron(0.1, 0.022, 0.062, 0.35, SUIT2);
      const e = add(
        sh,
        blade(
          [
            [-0.07, 0],
            [0.07, 0],
            [0.05, 0.1],
            [0, 0.15],
            [-0.05, 0.1],
          ],
          0.016,
        ),
        CREAM,
        s * 0.11,
        0.05,
        0,
      );
      e.rotation.set(0, PI / 2, -s * 0.45);
      add(sh, new THREE.BoxGeometry(0.012, 0.012, 0.12), AMBER, s * 0.158, -0.0, 0);
    } else if (ci === 0) {
      pauldron(0.088, 0.014, -0.03, 0.5, DARK);
      pauldron(0.08, 0.012, 0.008, 0.45, SUIT2);
      if (s > 0) {
        pauldron(0.098, 0.02, -0.012, 0.5, CREAM);
        const e = add(
          sh,
          blade(
            [
              [-0.05, 0],
              [0.05, 0],
              [0.0, 0.12],
            ],
            0.012,
          ),
          CREAM,
          0.095,
          0.03,
          0,
        );
        e.rotation.set(0, PI / 2, -0.7);
      }
    } else if (ci === 2) {
      pauldron(0.082, 0.014, -0.012, 0.55, SUIT2);
      const e = add(
        sh,
        blade(
          [
            [-0.04, 0],
            [0.045, 0],
            [-0.09, 0.13],
          ],
          0.008,
        ),
        SUIT2,
        s * 0.07,
        0.03,
        0,
      );
      e.rotation.set(0, PI / 2, -s * 0.8);
    } else if (ci === 3) {
      pauldron(0.076, 0.01, -0.008, 0.5, CREAM);
      add(sh, new THREE.TorusGeometry(0.056, 0.005, 5, 20).rotateX(PI / 2), AMBER, 0, -0.075, 0);
    } else {
      pauldron(0.08, 0.014, -0.02, 0.55, SUIT2);
      pauldron(0.068, 0.012, 0.014, 0.5, CREAM);
    }
    const el = joint('el' + S, sh, 0, -UA, 0);
    add(el, bal(0.038), SUIT);
    add(el, lat(...FK), SUIT);
    const bk = heavy ? 0.026 : 0.012;
    plate(el, fs, SUIT2, -PI, PI, -0.235, (u) => -0.075 + 0.025 * cos(u * 2 * PI - out), bk, 0, 20);
    plate(el, fs, CREAM, out - 0.7, out + 0.7, -0.215, (u) => -0.07 + 0.04 * sin(u * PI), bk + 0.012);
    plate(el, fs, AMBER, out - 0.08, out + 0.08, -0.2, -0.09, bk + 0.018, bk + 0.01);
    plate(el, fs, DARK, -PI, PI, -0.262, -0.232, 0.012, 0.004, 18);
    plate(el, as, SUIT2, PI - 0.8, PI + 0.8, -0.05, 0.035, 0.008);
    if (ci === 2 || ci === 4) {
      const b = add(
        el,
        blade(
          [
            [0, 0],
            [0.05, 0.03],
            [0.02, 0.2],
            [-0.01, 0.1],
          ],
          0.006,
        ),
        CREAM,
        s * 0.045,
        -0.2,
        -0.02,
      );
      b.rotation.y = s > 0 ? PI / 2.6 : PI - PI / 2.6;
    }
    const wr = joint('wr' + S, el, 0, -FA, 0);
    add(wr, bal(0.028), DARK);
    add(wr, ball(0.045), DARK, 0, -0.045, 0, 0.44, 1.05, 0.9);
    add(wr, new THREE.BoxGeometry(0.012, 0.05, 0.06), SUIT2, s * 0.018, -0.045, 0);
    for (let i = 0; i < 4; i++) {
      const len = [0.036, 0.042, 0.04, 0.032][i],
        a = new THREE.Group();
      a.position.set(0, -0.085, 0.027 - i * 0.018);
      wr.add(a);
      add(a, new THREE.CapsuleGeometry(0.0094, len, 3, 7), DARK, 0, -len / 2, 0);
      add(a, new THREE.BoxGeometry(0.008, 0.024, 0.014), SUIT2, s * 0.008, -0.012, 0);
      const b = new THREE.Group();
      b.position.y = -len;
      a.add(b);
      add(b, new THREE.CapsuleGeometry(0.0082, len * 0.8, 3, 7), DARK, 0, -len * 0.4, 0);
      fingers[S].push(a, b);
    }
    const th = new THREE.Group();
    th.position.set(-s * 0.008, -0.035, 0.035);
    th.rotation.x = -0.75;
    wr.add(th);
    add(th, new THREE.CapsuleGeometry(0.0105, 0.045, 3, 7), DARK, 0, -0.024, 0);
    // 다리: 허벅지 판, 뾰족한 무릎, 정강이 갑옷, 부츠
    const hip = joint('hip' + S, pelvis, s * 0.088 * w, -0.05, 0);
    add(hip, bal(0.084), SUIT, 0, -0.005, 0);
    add(hip, lat(...TK), SUIT);
    plate(
      hip,
      ts,
      SUIT2,
      s * 0.55 - 1.05,
      s * 0.55 + 1.05,
      (u) => -0.3 + 0.04 * Math.abs(2 * u - 1),
      (u) => -0.09 + 0.03 * Math.abs(2 * u - 1),
      heavy ? 0.022 : 0.012,
    );
    plate(hip, ts, DARK, -PI, PI, -0.19, -0.165, 0.016, 0.004, 20);
    if (ci === 3 || ci === 1) plate(hip, ts, AMBER, out - 0.05, out + 0.05, -0.27, -0.12, heavy ? 0.03 : 0.02, 0.01);
    const kn = joint('kn' + S, hip, 0, -TH, 0);
    add(kn, bal(0.051), SUIT);
    add(kn, lat(...KK), SUIT);
    plate(
      kn,
      ks,
      CREAM,
      -0.95,
      0.95,
      (u) => -0.085 + 0.06 * Math.abs(2 * u - 1),
      (u) => 0.075 - 0.06 * Math.abs(2 * u - 1),
      heavy ? 0.034 : 0.022,
    );
    const kb = heavy ? 0.024 : 0.013;
    plate(kn, ks, SUIT2, -1.25, 1.25, -0.385, (u) => -0.1 - 0.03 * Math.abs(2 * u - 1), kb);
    plate(kn, ks, CREAM, -0.22, 0.22, -0.37, -0.13, kb + 0.01);
    plate(kn, ks, AMBER, -0.035, 0.035, -0.35, -0.16, kb + 0.015, kb + 0.008);
    plate(kn, ks, DARK, -PI, PI, -0.42, (u) => -0.255 - 0.03 * cos(u * 2 * PI), 0.0095, 0.002, 20);
    both(kn, ks, DARK, 1.35, 2.9, -0.25, -0.09, 0.007);
    if (ci === 3) {
      const f = add(
        kn,
        blade(
          [
            [0, 0],
            [0.13, 0.1],
            [0.05, -0.12],
            [0, -0.1],
          ],
          0.008,
        ),
        CREAM,
        s * 0.02,
        -0.2,
        -0.045,
      );
      f.rotation.y = PI / 2;
      add(kn, new THREE.CylinderGeometry(0.018, 0.024, 0.07, 10), AMBER, 0, -0.33, -0.062);
    }
    const an = joint('an' + S, kn, 0, -SH, 0);
    add(an, bal(0.045), DARK);
    add(an, new THREE.CapsuleGeometry(0.041, 0.1, 6, 12).rotateX(PI / 2), DARK, 0, -0.036, 0.03, 0.95, 0.95, 1);
    add(an, new THREE.BoxGeometry(0.078, 0.02, 0.19), DARK, 0, -0.07, 0.028);
    add(
      an,
      blade(
        [
          [-0.04, 0],
          [0.09, -0.03],
          [0.09, -0.012],
          [0.0, 0.055],
          [-0.03, 0.05],
        ],
        0.066,
      ),
      SUIT2,
      0,
      -0.028,
      0.02,
    ).rotation.y = -PI / 2;
    add(an, new THREE.BoxGeometry(0.062, 0.05, 0.03), CREAM, 0, -0.045, -0.062);
    const to = joint('to' + S, an, 0, -0.045, 0.115);
    add(to, bal(0.04), DARK, 0, 0.002, 0.022, 0.98, 0.75, 1.15);
    add(to, new THREE.BoxGeometry(0.074, 0.02, 0.075), DARK, 0, -0.025, 0.028);
    add(
      to,
      blade(
        [
          [-0.01, -0.01],
          [0.066, -0.012],
          [0.05, 0.012],
          [-0.01, 0.03],
        ],
        0.05,
      ),
      SUIT2,
      0,
      0.004,
      0,
    ).rotation.y = -PI / 2;
  }
  // 옷자락: 골반에 매달려 바람에 날린다
  const tail = (a, wid, len, m, side, tip) => {
    const g = new THREE.Group(),
      z = -0.1 * w,
      f = (q, y, o) => {
        const r = 0.142 * w + (0.06 - y) * 0.13 + o;
        return [sin(q) * r, y - 0.05, cos(q) * r * 0.85 - z * Math.max(0, -cos(a))];
      };
    g.position.set(0, 0.05, z * Math.max(0, -cos(a)));
    pelvis.add(g);
    plate(g, f, m, a - wid, a + wid, (u) => -len + tip * Math.abs(2 * u - 1) + 0.035 * sin(u * 17), 0.06, 0.006, 0.004, 18, 8);
    if (ci !== 1) plate(g, f, AMBER, a - wid * 0.93, a - wid * 0.88, -len + tip, -0.02, 0.011, 0.005, 2, 6);
    tails.push({ g, side });
  };
  if (ci === 0)
    for (const s of [1, -1]) {
      tail(PI - s * 0.48, 0.44, 0.68, DARK, 0, 0.1);
      tail(s * 1.62, 0.5, 0.56, DARK, s, 0.08);
    }
  if (ci === 2)
    for (const s of [1, -1]) {
      tail(PI - s * 0.5, 0.4, 0.74, SUIT2, 0, -0.0);
      tail(s * 1.55, 0.42, 0.34, DARK, s, 0.12);
    }
  if (ci === 4) {
    for (const s of [1, -1]) {
      tail(PI - s * 0.62, 0.34, 0.7, SUIT2, 0, 0.2);
      tail(s * 1.5, 0.3, 0.4, DARK, s, 0.16);
    }
    tail(0, 0.3, 0.4, DARK, 2, 0.12);
  }
  if (ci === 0)
    both(
      chest,
      cs,
      DARK,
      0.42,
      1.9,
      (u) => -0.06,
      (u) => 0.215 - 0.09 * u,
      0.03,
      0.006,
    ); // 외투 앞섶
  // 등 장비
  const wings = [];
  if (ci === 1) {
    add(chest, new THREE.BoxGeometry(0.3, 0.26, 0.11), SUIT2, 0, 0.07, -0.19);
    add(chest, new THREE.BoxGeometry(0.2, 0.3, 0.05), CREAM, 0, 0.07, -0.25);
    for (const x of [-0.12, 0.12]) {
      const c = add(chest, new THREE.CylinderGeometry(0.034, 0.046, 0.3, 8), DARK, x, 0.2, -0.23);
      c.rotation.set(-0.35, 0, -x * 2);
      add(chest, new THREE.CylinderGeometry(0.027, 0.027, 0.302, 8), AMBER, x, 0.2, -0.23).rotation.copy(c.rotation);
    }
    for (let i = 0; i < 3; i++) add(chest, new THREE.BoxGeometry(0.12, 0.014, 0.01), AMBER, 0, 0.0 + i * 0.05, -0.278);
  }
  if (ci === 3) {
    for (const s of [1, -1]) {
      const c = add(chest, new THREE.CylinderGeometry(0.03, 0.042, 0.17, 10), SUIT2, s * 0.062, 0.08, -0.165);
      c.rotation.x = 0.25;
      add(chest, new THREE.CylinderGeometry(0.03, 0.02, 0.03, 10), AMBER, s * 0.062, -0.012, -0.19).rotation.x = 0.25;
      const f = add(
        chest,
        blade(
          [
            [0, 0],
            [0.02, 0.1],
            [-0.13, 0.17],
            [-0.06, 0.03],
          ],
          0.008,
        ),
        CREAM,
        s * 0.1,
        0.1,
        -0.13,
      );
      f.rotation.set(0, -PI / 2 + s * 0.35, 0);
    }
  }
  if (ci === 4) {
    const h = add(chest, new THREE.TorusGeometry(0.27, 0.0085, 6, 56, PI * 1.5), AMBER, 0, 0.16, -0.2);
    h.rotation.z = -PI * 0.25;
    for (let i = 0; i < 5; i++) {
      const a = PI * (-0.1 + i * 0.3),
        b = add(
          chest,
          blade(
            [
              [-0.014, 0],
              [0.014, 0],
              [0, 0.11],
            ],
            0.006,
          ),
          CREAM,
          cos(a) * 0.29,
          0.16 + sin(a) * 0.29,
          -0.2,
        );
      b.rotation.z = a - PI / 2;
    }
  }
  if (ci === 2)
    for (const s of [1, -1]) {
      const g = new THREE.Group();
      g.position.set(s * 0.05, 0.15, -0.14);
      chest.add(g); // 칼깃 날개
      for (let i = 0; i < 4; i++) {
        const L = 1.12 - i * 0.17,
          b = add(
            g,
            blade(
              [
                [0, -0.03],
                [L * 0.5, -0.075],
                [L, 0.03],
                [L * 0.45, 0.04],
                [0, 0.03],
              ]
                .map(([x, y]) => [s * x, y])
                .sort(() => 0),
              0.006,
            ),
            i % 2 ? SUIT2 : AMBER,
            0,
            -i * 0.05,
            -i * 0.008,
          );
        b.rotation.z = -s * (i * 0.33 - 0.12);
      }
      wings.push(g);
    }
  if (ch.ribbon === 'neck') add(neck, new THREE.TorusGeometry(0.064, 0.027, 8, 20).rotateX(PI / 2), mat(0x8a2a10), 0, 0.015, 0.004);
  heroDetail(ci, { J, add, plate, both, ps, ss, cs, as, fs, ts, ks, w, blade, SUIT, SUIT2, CREAM, DARK, AMBER, GOLD });
  // 같은 관절, 같은 재질끼리 합쳐 그리기 횟수를 줄인다
  const groups = [];
  root.traverse((g) => g.isMesh || groups.push(g));
  groups.forEach((g) => {
    const by = new Map();
    for (const m of g.children) if (m.isMesh) by.set(m.material, [...(by.get(m.material) || []), m]);
    for (const [mt, L] of by) {
      const G = L.map((m) => {
        m.updateMatrix();
        let q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        q.deleteAttribute('uv');
        if (m.matrix.determinant() < 0) {
          const p = q.attributes.position,
            n = q.attributes.normal;
          for (const a of [p, n])
            for (let i = 0; i < a.count; i += 3)
              for (let k = 0; k < 3; k++) {
                const t = a.array[i * 3 + k];
                a.array[i * 3 + k] = a.array[(i + 1) * 3 + k];
                a.array[(i + 1) * 3 + k] = t;
              }
        }
        q.applyMatrix4(m.matrix);
        m.geometry.dispose();
        g.remove(m);
        return q;
      });
      const o = new THREE.Mesh(boxUV(mergeGeometries(G), mt === SUIT || mt === DARK ? 9 : 2.2), mt);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
    }
  });
  head.scale.setScalar(ci === 1 ? 0.86 : 0.94);
  return { root, J, cur, fingers, head, neck, wings, tails, dmg };
}
export function makeRig(ci, state) {
  const ch = CHARS[ci],
    body = modelOf(ci) ? modelBody(ci, scorch, ch.col[4]) : classicBody(ci),
    { root, J, cur, fingers, head, neck, wings, tails, dmg } = body;
  scene.add(root);
  const sc = Array.from({ length: SC }, () => ({ p: V(), o: V() })),
    scG = new THREE.BufferGeometry();
  scG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SR * SW * 3), 3));
  scG.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: SR * SW }, (_, i) => [(i % SW) * 0.16, ((i / SW) | 0) * 0.35]).flat(), 2));
  {
    const ix = [];
    for (let i = 0; i < SR - 1; i++)
      for (let j = 0; j < SW - 1; j++) {
        const a = i * SW + j;
        ix.push(a, a + 1, a + SW, a + 1, a + SW + 1, a + SW);
      }
    scG.setIndex(ix);
  }
  const scarf = new THREE.Mesh(scG, mat(ch.ribbon === 'head' ? 0x15151b : body.drive ? 0x7a2a1c : 0x8a2a10, { side: THREE.DoubleSide, roughness: 0.92, normalMap: CLOTH }));
  if (ch.ribbon === 'neck') {
    const [map, emissiveMap] = burnt();
    scG.setAttribute('uv1', new THREE.Float32BufferAttribute(Array.from({ length: SR * SW }, (_, i) => [(i % SW) / (SW - 1), ((i / SW) | 0) / (SR - 1)]).flat(), 2));
    scarf.material.setValues({ map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.9, alphaTest: 0.5 });
  }
  scarf.material.onBeforeCompile = (s) => ((s.uniforms.uNear = SURF.uNear), (s.fragmentShader = nearFade(s.fragmentShader, '.7', '1.3'))); // 몸과 함께 비운다
  scarf.frustumCulled = false;
  scarf.castShadow = true;
  scarf.visible = !!ch.ribbon;
  scene.add(scarf);
  const ropeV = Array.from({ length: 5 }, () => makeRope(ci)), // 양손 줄, 잡기 사슬, 회수 중인 줄 둘
    trail = makeTrail(ch.col[4]);
  root.scale.setScalar(ch.scale);
  return {
    S: state,
    ci,
    ch,
    root,
    J,
    cur,
    fingers,
    head,
    neck,
    wings,
    tails,
    sc,
    scG,
    scarf,
    ropeV,
    trail,
    drive: body.drive, // 스킨 메시: 보조 뼈, 표정, 옷자락, 거리별 모델
    reel: [null, null],
    snap: { L: 9, R: 9, l: 9, r: 9 }, // 발사(L R)와 회수(l r) 뒤 지난 시간
    dmg,
    turn: V(),
    lift: null,
    fpw: { L: 0, R: 0 },
    clock: Math.random() * 9,
    runW: 0,
    ik: { L: 0, R: 0 },
    toss: { L: 9, R: 9 }, // 스윙 줄을 던진 뒤, 놓은 뒤 지난 시간
    let: { L: 9, R: 9 },
    keep: { L: { q: Q(), e: 0, f: Q(), g: 0, t: 9 }, R: { q: Q(), e: 0, f: Q(), g: 0, t: 9 } }, // 줄을 잡은 팔의 모양(q e)과 놓는 순간의 모양(f g)
    ahead: 0,
    tilt: Q(),
    pitchNow: 0,
    rollNow: 0,
    offY: 0,
    grip: { L: 0.4, R: 0.4 },
    wing: 0,
    tl: V(),
    lag: 0,
    lagV: 0,
    acc: 0,
    lastV: V(),
    wg: true,
    wr: false,
    wb: false,
    stepN: 0,
    dispose() {
      this.wrap?.free();
      for (const o of [root, scarf, trail.m, ...ropeV.flatMap((q) => q.all)]) {
        scene.remove(o);
        o.traverse((m) => {
          if (!m.isMesh) return;
          if (m.isSkinnedMesh) m.skeleton.dispose(); // 스킨 메시의 모양과 그림은 여러 명이 함께 쓴다
          else m.geometry.dispose();
          if (m.isInstancedMesh) m.dispose();
          (m.userData.mat || m.material).dispose();
        });
      }
    },
  };
}
