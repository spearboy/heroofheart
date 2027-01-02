// 이야기 배우의 얼굴과 머리카락(assets/cast/<이름>.glb, 만드는 법은 tools/char/cast.py). 시민 몸(peopleSkin.js)의 머리 부품을 끄고 그 자리에 단다.
// 장면에 나오는 사람 것만 상영 준비(tale.js 의 prep) 때 읽는다. 읽지 못하면 시민의 머리가 그대로 나온다
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clamp, lerp } from './core.js';
import { bytes, hairLook, skinLook } from './models.js';
import { people } from './peopleSkin.js';
import { nearFade, surf } from './surface.js';
import { baked } from './textures.js';

// cast.js 의 manRig 가 받는 이름: 간부 0~9, 사고 전의 영웅 20~24, 조연의 이름
const FILE = { 0: 'volga', 1: 'morten', 2: 'vargon', 3: 'belador', 4: 'grach', 5: 'roselin', 6: 'azar', 7: 'kairon', 8: 'orbia', 9: 'necros', 리오: 'rio', 오딜: 'odil', 미아: 'mia', 아이: 'kid', 토비: 'kid', 20: 'asher', 21: 'kardon', 22: 'zephyra', 23: 'kazen', 24: 'seleine' },
  KEYS = ['blinkL', 'blinkR', 'lookX', 'lookY', 'frown', 'up', 'sad', 'squint', 'smile', 'open', 'wide', 'round', 'grit'], // liveFace 의 차례(peopleSkin.js)
  OFF = ['head', 'beard', 'short', 'side', 'spike', 'buzz', 'pony', 'bob', 'bun', 'curl', 'long', 'braid'], // 끄는 시민 부품
  KIT = {};
let strand; // 올 그림 하나를 모두가 함께 쓴다
// 비, 안개, 밤빛은 시민의 살갗과 같게(surf), 살과 머리카락의 빛은 영웅과 같게(models.js). surf 는 부를 때마다 등록되므로 파일마다 한 번만 만든다
function dress(m, k, map) {
  const hair = k !== 'face';
  m.onBeforeCompile = (s) => {
    s.fragmentShader = nearFade(s.fragmentShader);
    if (!hair) return;
    s.fragmentShader = s.fragmentShader
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '')) // 띠의 법선은 늘 머리 바깥을 본다. 뒷면이라고 뒤집지 않는다
      .replace('#include <map_fragment>', '#include <map_fragment>\n{vec2 q=vMapUv*vec2(1024.,512.);diffuseColor.a*=1.+.35*max(0.,.5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q)))));}'); // 멀어져 그림이 흐려져도 숱이 줄지 않게
  };
  if (hair) {
    Object.assign(m, { map, side: THREE.DoubleSide, roughness: 0.55, metalness: 0, alphaTest: 0.38 }, k === 'brow' || k.endsWith('Tip') ? { transparent: true, depthWrite: false, alphaTest: 0.02 } : {}); // 눈썹과 속눈썹은 몇 올뿐이라 잘라 내면 점으로 끊긴다. 살 위에 섞어 그린다
    m.color.multiplyScalar(2.2); // 결 그림의 평균 밝기가 0.45 다
    m.defines = { ...m.defines, dmgN: 'n3' };
    hairLook(m);
    const base = m.onBeforeCompile; // 방 안의 등은 거리보다 훨씬 세고 가깝다. 윤기를 그대로 두면 검은 머리가 하얗게 센다
    m.onBeforeCompile = (s, r) => (base(s, r), (s.fragmentShader = s.fragmentShader.replace('reflectedLight.directSpecular = sp + directLight', 'reflectedLight.directSpecular = sp; vec3 sh = directLight').replace('pow(max(0.0, 1.0 - b * b), 9.0));', 'pow(max(0.0, 1.0 - b * b), 9.0)); reflectedLight.directSpecular += sh * 0.5 / (1.0 + sh * 14.0);').replace('uDay) * 0.55;', 'uDay) * 0.3;')));
  } else skinLook(m);
  surf(m, 'paint');
  m.customProgramCacheKey = () => 'cast' + k;
  return m;
}
export const loadHead = (key) => {
  const n = FILE[String(key).split('#')[0]];
  KIT[n] ??= n && (async () => {
    try {
      const [g, map] = await Promise.all([bytes('cast/' + n).then((b) => new GLTFLoader().parseAsync(b, '')), (strand ??= baked('strand', 'm').then((t) => t[0]))]),
        H = {};
      g.scene.traverse((o) => o.isMesh && (H[o.name] = o));
      // 머리카락과 수염은 두 번 그린다: 잘라 낸 속(깊이를 남긴다) 위에 가는 끝을 섞어 얹어, 멀리서도 가장자리가 점으로 깨지지 않는다
      for (const k of ['hair', 'beard']) if (H[k]) (H[k + 'Tip'] = H[k].clone()).material = H[k].material.clone();
      for (const k in H) dress(H[k].material, k, map);
      KIT[n].H = H;
    } catch (e) {
      KIT[n] = strand = undefined; // 다음 장면에서 다시 읽어 본다
      console.warn('배우 머리를 읽지 못해 시민의 머리를 씁니다', n, e.message);
    }
  })();
  return Promise.race([KIT[n], new Promise((r) => setTimeout(r, 6000))]); // 느린 회선에서 이야기를 붙잡지 않는다. 늦게 온 머리는 다음 장면부터 쓴다
};
// p: people.js 의 person, L: peopleSkin.js 의 look. 돌려주는 tick 을 프레임마다 그리기 직전에 부른다
export function wearHead(key, p, L) {
  const H = KIT[FILE[String(key).split('#')[0]]]?.H;
  if (!H || !L.f) return null;
  const { J, root } = p,
    part = people().part,
    M = Object.values(H).map((o) => Object.assign(o.clone(), { castShadow: !o.material.transparent, receiveShadow: true, frustumCulled: false })),
    head = M.find((o) => o.isSkinnedMesh),
    lively = M.filter((o) => o.morphTargetDictionary), // 얼굴, 눈썹과 속눈썹, 수염
    B = { head: [J.head, new THREE.Matrix4()], chest: [J.chest, new THREE.Matrix4().makeScale(L.w, 1, L.w).multiply(new THREE.Matrix4().makeTranslation(0, 0.4, 0))] }, // 목 아래쪽은 시민의 몸통처럼 가슴을 따라가고 몸집만큼 넓다
    bones = H.face.skeleton.bones.map((b) => B[b.name]),
    at = lively.map((o) => KEYS.map((k) => o.morphTargetDictionary[k]));
  head.bind(new THREE.Skeleton(bones.map((b) => b[0]), bones.map((b) => b[1])), new THREE.Matrix4());
  root.add(head);
  for (const o of M) if (o !== head) J.head.add(o);
  for (const n of OFF) {
    const i = part[n];
    if (i !== undefined && (L.bit[i >> 4] >> (i & 15)) & 1) L.bit[i >> 4] -= 2 ** (i & 15);
  }
  return {
    tick() {
      for (let i = 0; i < 13; i++) {
        let v = L.f[i] + (L.rest?.[i] || 0);
        if (i < 2) v = lerp((L.lid || 0) * 0.4, 1, THREE.MathUtils.smoothstep(L.f[i], 0.14, 1)); // 쉬는 눈꺼풀(peopleSkin.js 의 put 과 같다). 이 얼굴은 눈꺼풀이 제 모양을 갖추고 있어 조금만 내린다. 깜박임은 끝까지 감고, 슬픈 표정이 반쯤 내린 눈꺼풀은 덜 내려 눈동자가 보이게
        if (i === 7) v *= 0.55; // 가늘게 뜬 눈
        if (L.mute && i > 7) v = 0;
        for (const [k, o] of lively.entries()) if (at[k][i] !== undefined) o.morphTargetInfluences[at[k][i]] = v;
      }
    },
    dispose() {
      head.skeleton.dispose();
      for (const o of M) o.geometry.dispose(); // 그래픽 카드의 기억만 비운다(한 사람에 약 17MB). 다음 장면에 또 나오면 저절로 다시 올라간다
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) head.material[k]?.dispose();
    },
  };
}
