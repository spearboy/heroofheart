// 스킨 메시 캐릭터: Blender 로 만든 GLB 를 읽어 게임 관절에 연결한다. 만드는 법은 tools/char/README.md
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { G, Q, S as ME, V, cam, clamp, damp, lerp, sin } from './core.js';
import { camera, renderer, warm } from './view.js';
import { surf } from './surface.js';

const FILES = ['asher', 'kardon', 'zephyra', 'kazen', 'seleine']; // 영웅 번호 → assets/<이름>.glb. 파일이 없으면 예전 모델
const M = [],
  jobs = [];
export const bytes = async (n) => {
  const a = globalThis.__ASSETS?.[n]; // 파일 하나짜리 배포본은 안에 들어 있다
  if (!a) {
    const r = await fetch(`assets/${n}.glb?v=${__VER}`);
    if (!r.ok) throw new Error(`${n}.glb ${r.status}`);
    return r.arrayBuffer();
  }
  return typeof a === 'string' ? Uint8Array.from(atob(a), (c) => c.charCodeAt(0)).buffer : a;
};
export const loadModel = (i) =>
  (jobs[i] ??= (async () => {
    loadProps(); // 거리 물건도 첫 영웅과 나란히 읽기 시작한다
    try {
      M[i] = prepare(await new GLTFLoader().parseAsync(await bytes(FILES[i]), ''));
      G.onModel?.(i); // 기다리는 동안 예전 모델로 서 있던 영웅을 바꾼다
    } catch (e) {
      console.warn('모델을 읽지 못해 예전 모델을 씁니다', FILES[i], e.message);
    }
  })());
// 고른 영웅은 바로, 나머지는 시작한 뒤 하나씩 읽는다
export const loadRest = async () => {
  await Promise.all(dressing);
  for (let i = 0; i < 5; i++) await loadModel(i);
};
// 레이드 빌런은 10번부터. 레이드를 열 때만 읽고, 못 읽으면 null
export const loadBoss = async (k, id) => {
  FILES[10 + k] = 'boss_' + id;
  await loadModel(10 + k);
  return M[10 + k] ? 10 + k : null;
};
export const modelOf = (ci) => {
  if (G.classic) return false; // 예전 모델과 비교할 때
  if (!M[ci]) loadModel(ci);
  return M[ci];
};

/* 거리 물건과 건물 구조물(tools/props). 물건마다 가까운 모델과 먼 모델이 있고 재질은 모두 하나다.
   게임은 예전 도형으로 시작해 다 읽으면 겉모습만 바꾼다. 못 읽으면 예전 도형이 그대로 남는다 */
let propJob;
const dressing = [];
export const loadProps = () =>
  (propJob ??= (async () => {
    const geo = {};
    let mat;
    try {
      const g = await new GLTFLoader().parseAsync(await bytes('props'), '');
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const p = o.geometry.attributes.position,
          a = new Float32Array(p.count * 3); // 옮기고 늘일 수 있게 정수 좌표를 푼다
        for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) a[i * 3 + k] = p.getComponent(i, k) * o.scale.x;
        o.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3));
        geo[o.name] = o.geometry;
        mat = o.material;
      });
      mat.metalnessMap = mat.aoMap = null; // 거칠기 그림 한 장에 그늘(빨강)과 금속(파랑)도 들어 있어 한 번만 읽는다. 그늘 0 은 밤에 켜지는 유리
      mat.metalness = mat.roughness = 1;
      for (const k of ['map', 'normalMap', 'roughnessMap']) mat[k].anisotropy = Math.min(4, renderer.capabilities?.getMaxAnisotropy?.() || 1);
    } catch (e) {
      console.warn('물건 모델을 읽지 못해 예전 도형을 씁니다', e.message);
      return null;
    }
    mat.onBeforeCompile = (s) => {
      for (const [a, b] of [
        [
          'color_fragment', // 인스턴스 색(차양)은 금속 칸이 1 인 천에만 입힌다. 천 바탕이 어두운 만큼 두 배로 되돌린다
          `vec3 orm=texture2D(roughnessMap,vRoughnessMapUv).rgb;
#ifdef USE_COLOR
diffuseColor.rgb*=mix(vec3(1.),vColor.rgb*2.,orm.b);orm.b=0.;
#endif`,
        ],
        ['roughnessmap_fragment', 'float roughnessFactor=orm.g;'],
        ['metalnessmap_fragment', 'float metalnessFactor=orm.b;'],
        ['aomap_fragment', 'reflectedLight.indirectDiffuse*=orm.r;reflectedLight.indirectSpecular*=orm.r;'],
        [
          'emissivemap_fragment',
          `float wt=uWet*(.3+.7*smoothstep(-.2,.7,vWN.y)),lit=1.-smoothstep(.03,.1,orm.r);
orm.r=max(orm.r,lit);diffuseColor.rgb*=1.-.28*wt*(1.-metalnessFactor)*(1.-lit);roughnessFactor*=1.-.5*wt;totalEmissiveRadiance+=diffuseColor.rgb*lit*(1.-uDay)*(2.4-2.*metalnessFactor);metalnessFactor*=1.-lit;
#include <emissivemap_fragment>`,
        ],
      ])
        s.fragmentShader = s.fragmentShader.replace(`#include <${a}>`, b);
    };
    return { geo, mat: surf(mat, 'paint') };
  })());
// list: [인스턴스 메시, 모델 이름, 위아래로 옮길 값, 남길 도형]. 남길 도형(잎, 진열창, 간판 글씨)이 있으면 그 메시는 그대로 두고 모델을 덧그린다
export const dress = (list) => {
  const job = (async () => {
    const P = await loadProps();
    if (!P) return;
    const todo = list.filter((q) => P.geo[q[1]]).map(([m, k, dy = 0, core]) => [m, k, dy, core, lod(m, P.geo[k].translate(0, dy, 0), P.mat, !core)]);
    await warm(new THREE.Group().add(...todo.map((q) => q[4]))); // 셰이더와 그림을 먼저 준비해 바꿀 때 멈추지 않게
    for (const [m, name, dy, core, near] of todo) {
      const far = P.geo[name + '_far'].translate(0, dy, 0);
      m.geometry.dispose();
      m.name = name;
      near.geometry.computeBoundingSphere();
      if (core) {
        m.geometry = core;
        const o = lod(m, far, P.mat, false);
        o.instanceMatrix = m.instanceMatrix; // 자리는 한 배열을 함께 쓴다
        o.castShadow = m.castShadow;
        m.add(o);
        split(m, near, o);
        continue;
      }
      m.geometry = far;
      m.material = P.mat;
      m.slots.c = near.geometry.boundingSphere.center.length();
      m.slots.r = near.geometry.boundingSphere.radius;
      split(m, near);
    }
  })();
  dressing.push(job);
  return job;
};
function lod(m, geo, mat, tint = true) {
  const n = new THREE.InstancedMesh(geo, mat, m.instanceMatrix.count);
  if (m.instanceColor && tint) n.instanceColor = m.instanceColor.clone();
  n.receiveShadow = true;
  n.frustumCulled = false;
  n.count = 0;
  return n;
}
/* cullSlots 가 보이는 것을 채우고 m.count 를 적는 순간 가까운 것과 먼 것을 나눈다. far 는 먼 것을 그리고 모두의 그림자를 드리운다.
   가까운 것은 배열 뒤쪽으로 옮기고 near 에도 적는다. 남길 도형이 없으면 m 이 곧 far 다 */
// dist: 자세한 모델로 그리는 거리(m)
export function split(m, near, far = m, dist = Math.min(20, 7 + near.geometry.boundingSphere.radius * 3.5)) {
  let all = 0,
    cut = 0,
    shade = false;
  m.add(near);
  const swap = (a, i, j, n) => {
      for (let k = 0; k < n; k++) [a[i * n + k], a[j * n + k]] = [a[j * n + k], a[i * n + k]];
    },
    pairs = [[m.instanceMatrix, near.instanceMatrix, 16], ...(m.instanceColor ? [[m.instanceColor, near.instanceColor, 3]] : [])]; // 덧그리는 모델은 색을 입히지 않는다
  Object.defineProperty(far, 'count', { configurable: true, get: () => (shade ? all : cut) });
  Object.defineProperty(m, 'count', {
    get: () => (shade || far !== m ? all : cut),
    set(v) {
      const A = m.instanceMatrix.array,
        C = camera.position;
      all = cut = v;
      for (let i = 0; i < cut; )
        if (Math.hypot(A[i * 16 + 12] - C.x, A[i * 16 + 13] - C.y, A[i * 16 + 14] - C.z) > dist) i++;
        else for (const [a, , n] of (cut--, pairs)) swap(a.array, i, cut, n);
      if (!(near.count = all - cut)) return;
      for (const [a, b, n] of pairs) {
        if (!b) continue;
        b.array.set(a.array.subarray(cut * n, all * n));
        b.clearUpdateRanges();
        b.addUpdateRange(0, near.count * n);
        b.needsUpdate = true;
      }
    },
  });
  far.onBeforeShadow = (...a) => {
    THREE.Object3D.prototype.onBeforeShadow(...a);
    shade = true;
  };
  far.onAfterShadow = () => (shade = false);
}

/* 부품(모듈)을 재질과 쓰임새별로 묶어 그리기 횟수를 줄인다. 어떤 부품을 입힐지는 이름으로 고른다 */
const FACE = /^(hood|mask|head|hair)/; // 1인칭에서 눈앞을 가리는 부품
function prepare(g) {
  const root = g.scene,
    parts = {},
    a = renderer.capabilities?.getMaxAnisotropy?.() || 1;
  root.traverse((o) => o.isSkinnedMesh && (parts[o.name.replace(/^m_/, '')] = o));
  const skel = parts.head.skeleton;
  const make = (name, list) => {
    if (!list.length) return;
    const o = new THREE.SkinnedMesh(list.length > 1 ? mergeGeometries(list.map((p) => p.geometry)) : list[0].geometry, list[0].material);
    o.name = 'm_' + name; // 뼈 이름과 겹치지 않게
    if (list[0].morphTargetInfluences) Object.assign(o, { morphTargetDictionary: list[0].morphTargetDictionary, morphTargetInfluences: list[0].morphTargetInfluences.slice() });
    o.bind(skel, list[0].bindMatrix);
    return o;
  };
  const far = (n) => n.endsWith('_far'),
    pick = (f) => Object.keys(parts).filter(f).map((n) => parts[n]),
    skin = (n) => /^(head|hair)/.test(n);
  const out = [
    make('arms', pick((n) => n === 'arms')),
    make('legs', pick((n) => n === 'legs')),
    make('body', pick((n) => !far(n) && !FACE.test(n) && n !== 'arms' && n !== 'legs')),
    make('hood', pick((n) => !far(n) && FACE.test(n) && !skin(n))),
    make('head', [parts.head]),
    make('hair', pick((n) => n === 'hair')),
    make('far', pick((n) => far(n) && !skin(n))),
    make('headfar', pick((n) => n === 'head_far')),
  ].filter(Boolean);
  const arm = parts.head.parent;
  for (const p of Object.values(parts)) p.removeFromParent();
  for (const o of out) {
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false; // ponytail: 영웅은 다섯 명까지라 늘 그린다. 수가 늘면 경계 구를 관절로 잡는다
    arm.add(o);
    for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (o.material[k]) o.material[k].anisotropy = Math.min(8, a);
  }
  return { root };
}

// 주먹을 쥐면 엄지가 검지와 중지 위로 감기는 각도(왼손, 손가락 굽힘 1 라디안당). 계산으로 맞춘 값
const THUMB = { a: [0.489, -0.246, 0.364], b: [-0.038, -0.006, -0.176], c: [0.362, -0.135, -0.351] };
const GHOST = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // 1인칭: 몸은 안 보여도 그림자는 남는다
const NAMES = 'pelvis spine chest neck head ' + ['L', 'R'].flatMap((s) => ['cl', 'sh', 'el', 'wr', 'hip', 'kn', 'an', 'to'].map((n) => n + s)).join(' ');
const _q = Q(),
  _r = Q(),
  _s = Q(),
  _v = V(),
  _w = V(),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1),
  ID = Q();

/* ───── 얼굴 ─────
   모양키(tools/char/build.py)를 그때그때 움직인다: 눈 깜빡임과 시선, 상태에 따른 표정, 말하는 입 모양.
   배우가 읽는 값 — R.say = [글, 초]: 말을 시작한다(자막을 띄우는 tale.js 가 넣는다). R.look = [좌우, 위아래]: 눈이 머리보다 더 돌아갈 각도(장면의 시선).
   R.feel = { 모양키: 값 }: 장면이 시키는 표정(smile, sad, squint, up, frown …). 모양키가 없는 모델은 건너뛰고, 얼굴이 안 보이는 1인칭과 먼 거리에서는 쉰다 */
/* 감정마다 얼굴에 얹는 값(R.feel 에 넣는다). lid 는 눈꺼풀을 더 내리고(음수면 치켜뜬다) lidR 은 오른쪽만 더 내린다.
   look 은 눈길을 아래로 떨구는 만큼(시선 모양키 단위, 음수가 아래), nod 는 얼굴이 아니라 고개를 숙이는 각(라디안)이고 부른 쪽이 돌린다(tale.js). 값은 클로즈업에서 찍어 보고 고른 것: 조금만 넘쳐도 만화가 된다 */
export const FEEL = {
  anger: { frown: 0.8, squint: 0.35, grit: 0.25, nod: 0.04 }, // 분노: 눈썹이 모이고 눈이 가늘어진다
  firm: { frown: 0.4, squint: 0.2, lid: 0.03, nod: 0.025 }, // 단호: 턱을 당기고 눈에 힘을 준다
  sad: { sad: 0.7, up: 0.1, lid: 0.12, look: -0.12, nod: 0.07 }, // 슬픔: 눈썹 안쪽이 올라가고 눈꺼풀이 내려온다
  guilt: { sad: 0.45, frown: 0.18, lid: 0.18, look: -0.3, nod: 0.09 }, // 죄책: 눈을 내리깔고 고개를 떨군다
  broken: { sad: 0.9, frown: 0.3, squint: 0.15, grit: 0.15, lid: 0.22, look: -0.2, nod: 0.12 }, // 무너짐: 슬픔에 힘이 들어간다
  shock: { up: 0.75, open: 0.14, lid: -0.14, nod: -0.05 }, // 놀람: 눈썹이 올라가고 눈을 다 뜬다
  wry: { squint: 0.35, smile: 0.14, frown: 0.15, sad: 0.12, lidR: 0.12, nod: -0.02 }, // 냉소: 한쪽 눈이 더 감기는 쓴웃음(웃음기가 많으면 비웃음이 된다)
  warm: { smile: 0.45, squint: 0.2, up: 0.06, lid: 0.04, nod: 0.01 }, // 다정: 눈이 먼저 웃는다
};
// 영웅마다 보이는 부위가 달라 세기를 달리한다: 가면 위로 눈만 보이는 애셔와 도자기 가면을 쓴 제피라는 눈썹과 눈으로만 말해서 더 쓰고, 투구를 쓴 카르돈과 제피라는 고개로 더 말한다.
// 애셔는 깊은 후드 때문에 조금만 숙여도 눈이 가려지고, 눈이 감기거나 눈길이 떨어지면 보이는 표정이 없어져서 고개와 눈꺼풀과 떨구는 눈길을 덜 쓴다
const SHOW = [1.3, 1, 1.15, 1, 1],
  NOD = [0.5, 1.7, 1.4, 1, 1],
  LID = [0.5, 1, 1, 1, 1];
// 감정 name 을 세기 k(0~1)로 out 에 채운다. ch 는 영웅 번호
export function feel(out, name, k = 1, ch = 0) {
  for (const i in out) out[i] = 0;
  const F = FEEL[name];
  for (const i in F) out[i] = F[i] * k * (i === 'nod' ? NOD[ch] || 1 : i === 'lid' || i === 'lidR' || i === 'look' ? LID[ch] || 1 : SHOW[ch] || 1);
  return out;
}
// 모음 스물하나(ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ)를 낼 때의 입: [벌림, 옆으로 당김, 오므림]
const VA = [0.5, 0.1, 0],
  VE = [0.27, 0.5, 0],
  VEO = [0.34, 0, 0.1],
  VO = [0.22, 0, 0.5],
  VWE = [0.25, 0.3, 0.2],
  VU = [0.12, 0, 0.62],
  VOW = [VA, VE, VA, VE, VEO, VE, VEO, VE, VO, [0.36, 0, 0.22], VWE, VWE, VO, VU, [0.28, 0, 0.28], VWE, [0.12, 0.3, 0.3], VU, [0.09, 0.45, 0], [0.09, 0.6, 0], [0.11, 0.8, 0]],
  LIP = [6, 7, 8, 17], // 첫소리 ㅁㅂㅃㅍ: 입술을 붙였다 뗀다
  LIPE = [16, 17, 18, 26]; // 받침 ㅁㅂㅄㅍ: 입술을 붙이며 끝난다
/* 글 → 입 모양 시간표 [초, 벌림, 옆으로, 오므림, 눈썹]. 한글을 첫소리, 모음, 받침으로 풀어 모음에서 입을 열고 ㅁㅂㅍ 에서 입술을 붙인다.
   낱말의 첫 글자는 또렷하게, 쉼표와 문장 끝에서는 다물고 쉰다. 물음표에서 눈썹이 올라가고(눈썹 +), 느낌표로 끝나는 문장은 크게 벌리며 눈썹을 모은다(눈썹 -).
   sec(자막이 떠 있는 시간) 안에 말을 마치도록 빠르기를 맞춘다 */
export function speech(text, sec) {
  const K = [[0, 0, 0, 0, 0]],
    key = (d, o = 0, w = 0, r = 0, b = 0) => K.push([(t += d), o, w, r, b]);
  let t = 0.1,
    loud = 1,
    word = true,
    first = true;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i],
      c = ch.charCodeAt(0) - 0xac00;
    if (c >= 0 && c < 11172) {
      if (first) loud = /^[^.?…]*!/.test(text.slice(i)) ? 1.3 : 1;
      const v = VOW[((c % 588) / 28) | 0],
        e = c % 28,
        k = loud * (word ? 1 : 0.72 + ((c * 7) % 10) * 0.026),
        b = loud > 1 ? -0.6 : first ? 0.3 : 0;
      if (LIP.includes((c / 588) | 0)) key(0.035, 0, 0, 0, b);
      key(0.07, v[0] * k, v[1], v[2], b);
      key(0.09, LIPE.includes(e) ? 0 : v[0] * k * (e ? 0.45 : 0.75), v[1] * 0.75, v[2] * 0.75, loud > 1 ? b : 0);
      word = first = false;
    } else if ('.!?…'.includes(ch)) {
      if (!first) key(0.09, 0, 0, 0, ch === '?' ? 0.9 : 0), key(0.3, 0, 0, 0, ch === '?' ? 0.45 : 0);
      word = first = true;
    } else if (',:;—-~'.includes(ch)) key(0.08), key(0.14), (word = true);
    else if (ch === ' ') word = true;
    else if (ch > ' ') key(0.07, 0.3, 0.2), key(0.07, 0.15, 0.1), (word = first = false); // 숫자와 영문은 모양을 몰라 가볍게 여닫는다
  }
  key(0.12);
  const k = Math.min(1, Math.max(0.4, sec - 0.2) / t);
  for (const q of K) q[0] *= k;
  return K;
}
// 표정마다 모양키의 바탕값 a, 숨 쉬듯 오가며 더해지는 값 b, 그 주기 T(초). lid 는 두 눈꺼풀, lidR 은 오른쪽이 더 감기는 만큼
const MOOD = {
    idle: { a: { lid: 0.14 }, b: { lid: 0.05 }, T: 6 }, // 윗눈꺼풀이 눈동자 위쪽을 살짝 덮는다(다 뜨면 놀란 눈이 된다)
    fight: { a: { frown: 1, grit: 0.4, squint: 0.4, lid: 0.12 }, b: { grit: 0.2, lid: 0.08 }, T: 2.4 },
    hurt: { a: { frown: 0.9, grit: 1, open: 0.2, lid: 0.55, lidR: 0.15 }, b: { frown: 0.1, open: 0.25, lid: 0.25 }, T: 1.4 },
    strain: { a: { frown: 0.7, grit: 0.8, up: 0.1, squint: 0.3, lid: 0.12 }, b: { frown: 0.1, grit: 0.2, up: -0.1, lid: 0.08 }, T: 1.6 },
  },
  KEYS = ['frown', 'up', 'grit', 'sad', 'squint', 'smile', 'open', 'wide', 'round'],
  TALK = { open: 0, wide: 1, round: 2 }; // 말할 때 움직이는 키 → 시간표의 칸
export function faceOf(m) {
  const D = m?.morphTargetDictionary,
    I = m?.morphTargetInfluences;
  if (!D) return () => {};
  const now = { lid: 0, lidR: 0, lookX: 0, lookY: 0, grit: 0 },
    put = (k, v) => D[k] !== undefined && (I[D[k]] = v),
    mouth = D.wide !== undefined, // 입이 드러난 얼굴만 말할 때 입을 움직인다. 가면과 투구 속의 턱은 그대로 둔다
    sp = [0, 0, 0, 0];
  let t = Math.random() * 9,
    blink = 0.5 + Math.random() * 3,
    shut = 0,
    dart = 0,
    gx = 0,
    gy = 0,
    lx = 0,
    aim = false,
    said,
    K,
    ki = 0,
    kt = 0;
  return (R, on, dt) => {
    const S = R.S;
    t += dt;
    if (R.say !== said) (said = R.say), (K = said && speech(said[0], said[1])), (ki = kt = 0);
    sp.fill(0);
    if (K) {
      kt += dt;
      while (ki < K.length - 2 && kt > K[ki + 1][0]) ki++;
      const a = K[ki],
        b = K[ki + 1],
        u = clamp((kt - a[0]) / (b[0] - a[0] || 1), 0, 1),
        e = u * u * (3 - 2 * u);
      for (let i = 0; i < 4; i++) sp[i] = lerp(a[i + 1], b[i + 1], e);
      if (kt > b[0]) K = null;
    }
    if (!on) return;
    const hurt = S.hp / (S.hpMax || 1) < 0.3 || S.gasp > 0 || S.down > 0 || S.flin > 0, // 방금 맞았거나 크게 다쳤다
      calm = !hurt && !(S.atk || S.cast || S.fight),
      M = MOOD[hurt ? 'hurt' : !calm ? 'fight' : S.rope?.on || S.boost || S.charge > 0 ? 'strain' : 'idle'],
      w = 0.5 - 0.5 * Math.cos((t / M.T) * 6.283),
      F = R.feel,
      L = R.look;
    // 눈 깜빡임: 60ms 에 감고 140ms 에 뜬다. 가끔 두 번 잇달아, 눈을 크게 돌릴 때도 한 번
    if ((blink -= dt) < 0) (blink = (K ? 1.5 : 2.2) + Math.random() * 3.8), (shut = Math.random() < 0.15 ? 0.4 : 0.2);
    // 시선: 볼 사람이 있으면 그 얼굴의 두 눈과 입을 오가고, 없으면 앞을 보다가 이따금 곁을 살핀다
    if (!!L !== aim) (aim = !!L), (dart = 0); // 볼 사람이 생기거나 없어지면 곁눈질을 그만둔다
    if ((dart -= dt) < 0) {
      const far = !L && !F && calm && !K && Math.random() < 0.4, // 말하는 동안에도, 장면이 표정을 시킨 동안에도 한눈팔지 않는다(슬픈 얼굴이 곁을 살피면 딴생각하는 얼굴이 된다)
        x = (Math.random() - 0.5) * (far ? 0.9 : 0.14);
      dart = L ? 0.5 + Math.random() * 1.2 : far ? 0.7 + Math.random() * 1.5 : 1 + Math.random() * 2.6;
      if (Math.abs(x - gx) > 0.3 && shut <= 0) shut = 0.2;
      gx = x;
      gy = far ? Math.random() * 0.3 - 0.2 : Math.random() < 0.3 ? -0.1 : 0.03;
    }
    if (L && Math.abs(L[0] - lx) > 0.25 && shut <= 0) shut = 0.2; // 보던 사람이 바뀌었다
    lx = L ? L[0] : 0;
    shut = Math.max(0, shut - dt);
    const p = (shut % 0.2) / 0.2,
      bl = shut > 0 ? Math.min(1, p > 0.7 ? (1 - p) / 0.3 : p / 0.7) : 0;
    put('lookX', (now.lookX = damp(now.lookX, clamp((L ? L[0] / 0.38 : 0) + gx, -1, 1), 30, dt))); // 모양키 1 이 0.38 라디안
    put('lookY', (now.lookY = damp(now.lookY, clamp((L ? L[1] / 0.38 : hurt ? -0.25 : 0) + gy + (F?.look || 0), -0.8, 0.7), 30, dt)));
    now.lid = damp(now.lid, S.down > 0 ? 0.95 : clamp(M.a.lid + (M.b.lid || 0) * w + Math.max(0, -now.lookY) * 0.3 + (F?.lid || 0), 0, 1), 10, dt); // 쓰러지면 눈을 감는다. 아래를 보면 눈꺼풀이 따라 내려온다
    now.lidR = damp(now.lidR, Math.min(1, now.lid + (M.a.lidR || 0) + (F?.lidR || 0)), 10, dt);
    put('blinkL', now.lid + (1 - now.lid) * bl);
    put('blinkR', now.lidR + (1 - now.lidR) * bl);
    for (const k of KEYS) {
      let v = (M.a[k] || 0) + (M.b[k] || 0) * w + (F?.[k] || 0);
      if (k in TALK) v = (mouth ? Math.max(v, sp[TALK[k]]) : v) - (k === 'wide' ? now.grit * 0.8 : 0); // 이를 악문 입은 이미 옆으로 당겨져 있다
      else if (k === 'up') v += Math.max(0, sp[3]);
      else if (k === 'frown') v = Math.max(v, -sp[3]);
      put(k, (now[k] = damp(now[k] || 0, clamp(v, 0, 1), k in TALK ? 34 : 10, dt)));
    }
  };
}
/* 카르돈의 얼굴가리개: 투구 속 얼굴은 보이지 않으니 가리개의 빛이 표정을 맡는다. 장면이 시킨 표정(R.feel, 위의 FEEL 과 같은 값)과 몸 상태를 읽어
   빛의 모양(눈꺼풀처럼 위아래에서 닫히고, 화나면 위 가운데가 내려앉고, 슬프면 양 끝이 처지고, 웃으면 아래 가운데가 솟는다), 빛깔, 밝기, 떨림으로 옮긴다.
   투구(m_hood)에서 빛나는 곳은 가리개뿐이어서 그 메시의 재질만 따로 떼어 발광을 다시 칠한다. 좌표는 rig.js scorch 의 vDmg(관절 기준 자리 × 11): 가리개는 x ±0.089, y 0.620~0.665.
   겹칠 때의 순서: 쓰러짐(꺼진다) > 장면의 표정 > 과열(주황 경고) > 싸움(좁고 밝게) > 평소. 크게 다쳤을 때의 깜빡임은 어느 것 위에나 얹힌다 */
function visorOf(o, prep) {
  const m = (o.material = o.userData.mat = o.material.clone()),
    A = new THREE.Vector4(-1.4, 1.4, 0, 0), // 아래 끝, 위 끝(가리개 높이의 절반이 1. ±1.4 면 다 열린 것), 기울기, 아래 가운데가 솟는 만큼
    B = new THREE.Vector4(0, 0, 1, 0), // 위 가운데가 내려앉는 만큼, 위 양 끝이 처지는 만큼, 밝기, 물드는 정도
    C = new THREE.Vector3(1, 1, 1), // 물드는 빛깔
    now = [-1.4, 1.4, 0, 0, 0, 0, 1, 0, 1, 1, 1],
    to = now.slice();
  prep(m);
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    Object.assign(s.uniforms, { visA: { value: A }, visB: { value: B }, visC: { value: C } });
    s.fragmentShader = s.fragmentShader.replace('uniform float dmg, uDay;', 'uniform float dmg, uDay;\nuniform vec4 visA, visB;\nuniform vec3 visC;').replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
{
  vec2 vp = vec2(vDmg.x / 0.979, (vDmg.y - 7.0675) / 0.2475);
  float vx = vp.x * vp.x, vy = vp.y - visA.z * vp.x;
  float vm = smoothstep(-0.16, 0.16, vy - visA.x - visA.w * (1.0 - vx)) * (1.0 - smoothstep(-0.16, 0.16, vy - visA.y + visB.x * (1.0 - vx) + visB.y * vx));
  float vl = max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b));
  totalEmissiveRadiance = mix(totalEmissiveRadiance, visC * vl, visB.w) * visB.z * vm;
}`,
    );
  };
  m.customProgramCacheKey = () => 'dmg-visor';
  m.userData.visor = { A, B, C };
  let t = Math.random() * 9,
    fl = 1,
    flT = 0;
  return (R, on, dt) => {
    if (!on) return;
    const S = R.S,
      F = R.feel,
      hurt = S.hp / (S.hpMax || 1) < 0.3 || S.gasp > 0 || S.flin > 0;
    let bk = 0;
    t += dt;
    to.splice(0, 11, -1.4, 1.4, 0, 0, 0, 0, 1, 0, 1, 1, 1);
    if (S.down > 0) (to[1] = -0.9), (to[6] = 0.12); // 눈을 감듯 위에서 닫히며 꺼진다
    else if (F) {
      const sad = F.sad || 0,
        grit = F.grit || 0,
        sq = F.squint || 0,
        an = clamp((F.frown || 0) + grit * 0.8 - sad * 0.6, 0, 1), // 화
        sd = clamp(sad * 1.1 + (F.lid || 0) * 0.8, 0, 1), // 슬픔과 죄책
        sh = clamp((F.up || 0) * 1.2 - sad, 0, 1), // 놀람
        wm = clamp(((F.smile || 0) - (F.frown || 0)) * 2, 0, 1), // 다정함
        w = an + sd + sh + wm || 1;
      bk = clamp(sad * grit * 8, 0, 1); // 무너짐: 슬픔에 힘이 들어가면 빛이 끊긴다
      to[0] = -1.16 + 0.55 * sq + 0.35 * wm; // ±1.16 이 가리개의 끝(그 밖은 다 열린 것과 같다). 얼굴의 하나뿐인 표정이라 크게 움직인다
      to[1] = 1.16 - 0.6 * an - 0.5 * sq - 0.5 * sd + 1.2 * (F.look || 0) + (an > 0.5 ? sin(t * 31) * 0.12 * grit : 0); // 이를 악문 화는 가늘게 떤다
      to[2] = (F.lidR || 0) * 2.4; // 한쪽 눈이 더 감기는 쓴웃음은 비스듬히
      to[3] = 1.05 * wm;
      to[4] = 0.8 * an; // 화는 가늘게 감기보다 가운데가 깊이 내려앉은 모양으로 읽힌다(가늘기만 하면 멀리서 꺼진 것처럼 보였다)
      to[5] = 0.85 * sd;
      to[6] = 1 + 0.9 * an + 0.9 * sh - 0.42 * sd + 0.1 * wm + sin(t * 1.6) * 0.07 * sd; // 슬픔은 어둡게 숨 쉬듯 오르내린다
      to[7] = clamp(0.85 * an + 0.5 * sd + 0.6 * sh + 0.3 * wm, 0, 0.88);
      // 빛깔: 화는 달아오른 호박빛, 슬픔은 식은 푸른빛, 놀람은 흰빛, 다정함은 따뜻한 연둣빛
      to[8] = (an + sd * 0.32 + sh + wm * 0.8) / w;
      to[9] = (an * 0.7 + sd * 0.6 + sh + wm) / w;
      to[10] = (an * 0.28 + sd + sh + wm * 0.62) / w;
    } else if (S.hot > 0 || S.heat > 0.75) {
      // 과열: 식는 동안에는 주황빛이 천천히 오르내리고, 뜬 채로 한계가 가까우면 빠르게 깜빡인다
      to.splice(6, 5, S.hot > 0 ? 0.8 + 0.3 * sin(t * 5) : sin(t * 19) > 0 ? 1.3 : 0.5, 0.9, 1, 0.5, 0.12);
      to[1] = 0.8;
    } else if (S.atk || S.cast || S.fight) (to[1] = 0.75), (to[4] = 0.3), (to[6] = 1.2); // 싸울 때는 눈에 힘을 준다
    // 깜빡임: 크게 다쳤거나 무너진 얼굴은 빛이 불규칙하게 끊긴다
    const k = Math.max(hurt && !(S.down > 0) ? 0.7 : 0, bk * 0.6);
    if ((flT -= dt) < 0) (flT = 0.04 + Math.random() * 0.09), (fl = !k ? 1 : Math.random() < k * 0.5 ? 0.25 + Math.random() * 0.3 : 1 - Math.random() * 0.2 * k);
    for (let i = 0; i < 11; i++) now[i] = damp(now[i], to[i], i === 6 ? 14 : i > 6 ? 6 : 9, dt);
    A.set(now[0], now[1], now[2], now[3]);
    B.set(now[4], now[5], now[6] * fl, now[7]);
    C.set(now[8], now[9], now[10]);
  };
}
/* 머리 재질(살갗, 눈, 이)의 빛: 플라스틱처럼 매끈하게 빛나지 않게 한다.
   눈구멍, 콧방울, 입술 사이 같은 좁은 틈에는 곧은 빛도 덜 들고(구운 차폐 그림을 곧은 빛에도 쓴다), 빛과 그늘의 경계에는 살 속에서 번진 붉은 빛이 돈다.
   윤곽에 얹는 달빛(rig.js 의 scorch)은 살에서는 줄이고, 눈(거칠기 그림에서 아주 매끈한 곳)에는 반사광을 하나 찍는다 */
export function skinLook(m) {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    s.fragmentShader = s.fragmentShader
      .replace('mix(0.62, 0.12, uDay);', 'mix(0.62, 0.12, uDay) * 0.45;')
      .replace(
        '#include <lights_physical_pars_fragment>',
        `#include <lights_physical_pars_fragment>
void RE_Direct_Skin(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  IncidentLight l = directLight;
#ifdef USE_AOMAP
  float ao = texture2D(aoMap, vAoMapUv).r;
  l.color *= mix(1.0, ao, 0.5) * mix(smoothstep(-0.2, 0.5, dot(l.direction, geometryViewDir)), 1.0, smoothstep(0.25, 0.6, ao)); // 그림자 없는 윤곽 빛은 뒤에서 온다. 벌린 입 안, 콧구멍, 귓속처럼 움푹한 곳에는 들지 않는다(이와 혀가 푸르게 빛났다)
#endif
  RE_Direct_Physical(l, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float d = dot(geometryNormal, l.direction);
  reflectedLight.directDiffuse += l.color * material.diffuseColor * RECIPROCAL_PI * vec3(1.0, 0.4, 0.27) * smoothstep(-0.4, 0.12, d) * (1.0 - smoothstep(0.12, 0.6, d)) * 0.13;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Skin`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
if (roughnessFactor < 0.12) reflectedLight.directSpecular += vec3(1.0, 0.96, 0.9) * smoothstep(0.955, 0.985, dot(reflect(-geometryViewDir, geometryNormal), normalize(vec3(-0.3, 0.36, 0.88)))) * mix(0.55, 1.0, uDay);`,
      );
  };
  m.customProgramCacheKey = () => 'dmg-skin';
}
/* 머리카락의 빛: 띠마다 가장자리가 하얗게 뜨던 윤곽 달빛은 줄이고, 매끈한 반사 대신 올을 가로질러 흐르는 윤기 두 줄을 얹는다
   (흰 줄 하나, 머리 색을 띤 넓은 줄 하나. 올마다 자리가 조금씩 어긋난다). 올 방향은 결 그림의 좌표가 세로로 흐르는 쪽이다(tools/char/hair.py 의 card) */
export function hairLook(m) {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base(s, r);
    s.fragmentShader = s.fragmentShader
      .replace('mix(0.62, 0.12, uDay);', 'mix(0.62, 0.12, uDay) * 0.55;')
      .replace(
        '#include <lights_physical_pars_fragment>',
        `#include <lights_physical_pars_fragment>
vec3 hairT, hairC;
float hairS;
void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 sp = reflectedLight.directSpecular;
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  vec3 H = normalize(directLight.direction + geometryViewDir);
  float a = dot(normalize(hairT + geometryNormal * (hairS - 0.1)), H), b = dot(normalize(hairT + geometryNormal * (hairS + 0.24)), H);
  reflectedLight.directSpecular = sp + directLight.color * smoothstep(-0.25, 0.5, dot(geometryNormal, directLight.direction)) * (vec3(0.045) * pow(max(0.0, 1.0 - a * a), 60.0) + hairC * 0.06 * pow(max(0.0, 1.0 - b * b), 9.0));
}
#undef RE_Direct
#define RE_Direct RE_Direct_Hair`,
      )
      .replace(
        '#include <lights_fragment_begin>',
        `vec3 hairD = dFdx(vViewPosition) * dFdy(vMapUv).x - dFdy(vViewPosition) * dFdx(vMapUv).x;
hairT = dot(hairD, hairD) > 0.0 ? normalize(hairD) : vec3(0.0, 1.0, 0.0);
hairS = (dmgN(vec3(vMapUv.x * 90.0, vMapUv.y * 3.0, 5.0)) - 0.5) * 0.5;
hairC = mix(vec3(1.0), diffuseColor.rgb / max(0.02, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))), 0.6);
#include <lights_fragment_begin>`,
      );
  };
  m.customProgramCacheKey = () => 'dmg-hair';
}

export function modelBody(ci, scorch, glow) {
  const src = M[ci],
    root = new THREE.Group(),
    body = clone(src.root),
    B = {},
    J = {},
    cur = {},
    mesh = {},
    dmg = { value: 0 },
    mats = new Map();
  root.add(body);
  body.traverse((o) => {
    if (o.isBone) B[o.name] = o;
    if (!o.isSkinnedMesh) return;
    mesh[o.name.slice(2)] = o;
    if (!mats.has(o.material)) {
      const m = o.material.clone();
      if (m.name === 'hair') m.alphaToCoverage = true;
      scorch(m, dmg, glow);
      if (m.name === 'skin') skinLook(m);
      if (m.name === 'hair' && m.map) hairLook(m);
      mats.set(o.material, m);
    }
    o.material = o.userData.mat = mats.get(o.material);
  });
  const rest = {};
  for (const n in B) rest[n] = B[n].quaternion.clone();
  for (const n of NAMES.split(' ')) {
    J[n] = B[n];
    J[n].rotation.set(0, 0, 0);
    cur[n] = [0, 0, 0];
  }
  // 손가락: 자세 계산은 마디 두 개만 안다. 대리 물체에 받아 진짜 마디 셋과 엄지로 나눈다
  const fingers = { L: [], R: [] };
  for (const X of ['L', 'R']) for (let i = 0; i < 8; i++) fingers[X].push({ rotation: { z: 0 } });
  // 옷자락: 첫 마디는 자세 계산이 돌리고 나머지는 늦게 따라온다
  const tails = [],
    lag = [];
  for (let i = 0; B[`t${i}_0`]; i++) {
    const b = [0, 1, 2].map((k) => B[`t${i}_${k}`]),
      p = b[0].position;
    tails.push({ g: b[0], side: Math.abs(p.x) < 0.11 ? (p.z > 0 ? 2 : 0) : Math.sign(p.x) });
    lag.push({ b, x: [0, 0], z: [0, 0], vx: [0, 0], vz: [0, 0], px: 0, pz: 0 });
  }
  const face = faceOf(mesh.head),
    visor = ci === 1 && mesh.hood ? visorOf(mesh.hood, (m) => scorch(m, dmg, glow)) : null; // 카르돈
  let lamp = 0,
    lampV = 0;
  // 위팔과 허벅지: 뼈 축을 도는 비틀림을 빼고 일부만 남긴다. 어깨와 엉덩이 살이 꼬이지 않는다
  const untwist = (b, u, keep) => {
    const q0 = rest[u];
    _q.copy(J[b].quaternion).multiply(_r.copy(q0).invert()); // 바인드 → 지금
    _v.set(0, -1, 0).applyQuaternion(q0); // 뼈가 향한 쪽
    const d = _v.x * _q.x + _v.y * _q.y + _v.z * _q.z;
    _r.set(_v.x * d, _v.y * d, _v.z * d, _q.w);
    if (_r.lengthSq() < 1e-6) _r.identity();
    else _r.normalize();
    _s.copy(_q).multiply(_r.clone().invert()); // 흔들림만
    B[u].quaternion.copy(_s).multiply(_r.slerp(ID, 1 - keep)).multiply(q0);
  };
  function drive(R, dt) {
    for (const X of ['L', 'R']) {
      const s = X === 'L' ? -1 : 1;
      untwist('sh' + X, 'shU' + X, 0.3);
      untwist('hip' + X, 'hipU' + X, 0.3);
      B['elH' + X].quaternion.slerpQuaternions(rest['el' + X], J['el' + X].quaternion, 0.5);
      B['knH' + X].quaternion.slerpQuaternions(rest['kn' + X], J['kn' + X].quaternion, 0.5);
      for (let i = 0; i < 4; i++) {
        const a = Math.abs(fingers[X][i * 2].rotation.z),
          b = Math.abs(fingers[X][i * 2 + 1].rotation.z);
        for (const [k, g] of [['a', a * 0.95 - 0.1], ['b', b * 1.05], ['c', b * 0.7]]) {
          const n = `f${i}${k}${X}`;
          B[n].quaternion.setFromAxisAngle(Z, s * g).multiply(rest[n]);
        }
      }
      const g = Math.min(Math.abs(fingers[X][0].rotation.z), 1.5);
      for (const k in THUMB) B[`f4${k}${X}`].quaternion.setFromEuler(_e.set(THUMB[k][0] * g, -s * THUMB[k][1] * g, -s * THUMB[k][2] * g)).multiply(rest[`f4${k}${X}`]);
    }
    for (const t of lag) {
      const r = t.b[0].rotation,
        w = 95,
        h = Math.min(dt, 0.033);
      for (let k = 0; k < 2; k++) {
        const gx = (r.x - t.px) * -5 * (k + 1) + r.x * 0.22,
          gz = (r.z - t.pz) * -5 * (k + 1) + r.z * 0.22;
        t.vx[k] += ((clamp(gx, -0.8, 0.8) - t.x[k]) * w - t.vx[k] * 9) * h;
        t.vz[k] += ((clamp(gz, -0.8, 0.8) - t.z[k]) * w - t.vz[k] * 9) * h;
        t.b[k + 1].rotation.set((t.x[k] += t.vx[k] * h), 0, (t.z[k] += t.vz[k] * h));
      }
      t.px = r.x;
      t.pz = r.z;
    }
    if (B.lamp) {
      // 허리 등불은 진자처럼 흔들린다
      const a = clamp((R.tl.z || 0) * 0.9, -0.9, 0.9);
      lampV += ((a - lamp) * 60 - lampV * 3.2) * Math.min(dt, 0.033);
      lamp += lampV * Math.min(dt, 0.033);
      B.lamp.rotation.set(lamp, 0, lampV * 0.03);
    }
    const mine = R === G.me;
    const fp = R === G.spy || (mine && cam.fp && !cam.dist && ME.mode === 'play'), // G.spy: 관전 중 눈높이로 보는 사람
      d = camera.position.distanceTo(root.position) / Math.max(1, root.scale.x * 0.8), // 큰 빌런은 멀리서도 자세한 모델로
      near = fp || d < (mesh.far.visible ? 13 : 15);
    face(R, near && !fp, dt);
    visor?.(R, near && !fp, dt);
    for (const n in mesh) {
      const o = mesh[n],
        f = n === 'far' || n === 'headfar';
      o.visible = f ? !near : near && !(fp && n === 'hair');
      if (!f) o.material = fp && (FACE.test(n) || (R.bare && (n !== 'arms' || R.seat))) ? GHOST : o.userData.mat; // R.bare: 구르거나 쓰러질 때는 팔만. 탈것에서 내리는 동안은 팔도
    }
    if (mesh.hair && d > 8) mesh.hair.visible = false;
  }
  return { root, J, cur, fingers, head: J.head, neck: J.neck, wings: [B.wingL, B.wingR].filter(Boolean), tails, dmg, drive, mats: [...mats.values()] };
}
const _e = new THREE.Euler();
