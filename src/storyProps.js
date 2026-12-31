// 이야기 임무의 소품 7종(tools/props/tale.py 가 만든 assets/story.glb). 다 읽기 전이나 못 읽었을 때는 단순한 도형으로 선다
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { cbox } from './surface.js';
import { cyl, join, orb, turn } from './geo.js';
import { canvasTex } from './city.js';
import { bytes, loadProps } from './models.js';
import { onGfx, renderer, warm } from './view.js';

const { PI } = Math,
  WOOD = '#6b4c30',
  IRON = '#26262b',
  RED = '#8a1f1a',
  crate = (h) => [cbox(WOOD, 0.95, h, 0.6, 0.02, 0, h / 2, 0), ...[-0.36, 0.36].map((x) => cbox(IRON, 0.05, h + 0.01, 0.62, 0.004, x, h / 2, 0))],
  sticks = (n, y, z, r = 0.018, l = 0.2) => Array.from({ length: n }, (_, i) => cyl(RED, r, r, l, 0, 0, 0, 8).rotateZ(PI / 2).translate(0, y, z + (i - (n - 1) / 2) * r * 2.05)),
  // 이름 → 단순한 도형
  PLAIN = {
    slamp: () => [
      ...[0, 1, 2].map((i) => cyl(IRON, 0.014, 0.014, 0.72, 0, 0, 0, 6).rotateX(-0.42).translate(0, 0.33, 0.17).rotateY((i * PI * 2) / 3)),
      turn(IRON, [[0.64, 0.02], [0.66, 0.13], [0.7, 0.13], [0.7, 0]]),
      turn('#3a0a08', [[0.7, 0.1], [0.94, 0.1]]),
      turn(IRON, [[0.94, 0.13], [0.98, 0.12], [1.06, 0.05], [1.1, 0.001]]),
    ],
    scrate: () => crate(0.6),
    sopen: () => [...crate(0.56), cbox('#a8875a', 0.86, 0.02, 0.5, 0.004, 0, 0.562, 0), ...sticks(6, 0.58, 0.05), cbox(WOOD, 0.95, 0.03, 0.6, 0.008).rotateX(-1.92).translate(0, 0.85, -0.4)],
    sledger: () => [cbox('#3a2018', 0.24, 0.045, 0.3, 0.006, 0, 0.023, 0), cbox('#c9b991', 0.2, 0.003, 0.28, 0.001, 0.13, 0.004, 0.02).rotateY(0.3)],
    sbomb: () => [cbox('#3a2216', 0.5, 0.22, 0.32, 0.03, 0, 0.11, 0), ...sticks(5, 0.24, 0), cyl('#d8cfb4', 0.06, 0.06, 0.03, 0, 0, 0, 16).rotateX(PI / 2).translate(0, 0.27, 0.1)],
    sradio: () => [cbox('#3c4232', 0.15, 0.24, 0.08, 0.01, 0, 0.12, 0), cyl(IRON, 0.004, 0.003, 0.11, 0.05, 0.295, 0, 6)],
    stable: () => [cbox(WOOD, 1.6, 0.04, 0.8, 0.01, 0, 0.76, 0), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => cbox(WOOD, 0.05, 1.02, 0.04, 0.006).rotateX(z * 0.72).translate(x * 0.66, 0.38, 0))), cbox('#b8a57c', 1.05, 0.004, 0.66, 0.001, -0.1, 0.782, 0), cyl('#d8cfb4', 0.014, 0.014, 0.14, 0.62, 0.85, -0.22, 8)],
  },
  // 빛나는 곳의 단순한 도형
  LIT = {
    slamp: () => turn('#fff', [[0.71, 0.102], [0.93, 0.102]]),
    sbomb: () => orb('#fff', 0.006, 0, 0.27, 0.118),
    sradio: () => orb('#fff', 0.005, -0.045, 0.245, 0),
    stable: () => orb('#fff', 0.012, 0.62, 0.94, -0.22, 1, 2),
  },
  POWER = { slamp: 14, sbomb: 1.4, sradio: 5, stable: 5 }, // 빛나는 세기
  PG = {},
  plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
  hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.06, 0.04) }),
  // 신호 등불 뒤의 붉은 빛무리. 먼 옥상에서도 보이고, 가까이 가면 옅어진다
  haloMat = new THREE.SpriteMaterial({
    map: canvasTex(64, 64, (g) => {
      const q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      for (const [t, a] of [[0, 1], [0.25, 0.42], [0.55, 0.1], [1, 0]]) q.addColorStop(t, `rgba(255,255,255,${a})`);
      g.fillStyle = q;
      g.fillRect(0, 0, 64, 64);
    }),
    color: new THREE.Color(0.9, 0.07, 0.04),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    fog: false,
  }),
  halo = () => {
    const h = new THREE.Sprite(haloMat);
    h.position.y = 0.83;
    h.scale.setScalar(1.5);
    return h;
  };

haloMat.onBeforeCompile = (s) => {
  s.vertexShader = 'varying float vNear;\n' + s.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', 'vNear=mix(.16,1.,smoothstep(3.,18.,-mvPosition.z));mvPosition.z-=.35;gl_Position=projectionMatrix*mvPosition;');
  s.fragmentShader = 'varying float vNear;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a*=vNear;');
};

let job;
export const loadStory = () =>
  (job ??= (async () => {
    try {
      const P = await loadProps(), // 거리 물건의 셰이더를 함께 쓴다
        g = P && (await new GLTFLoader().parseAsync(await bytes('story'), '')),
        geo = {},
        lit = {};
      if (!g) return null;
      let mat;
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const p = o.geometry.attributes.position,
          a = new Float32Array(p.count * 3); // 셰이더의 얼룩이 m 단위 좌표를 쓰므로 정수 좌표를 푼다
        for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) a[i * 3 + k] = p.getComponent(i, k) * o.scale.x;
        o.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3));
        o.geometry.computeBoundingSphere();
        geo[o.name] = o.geometry;
        mat = o.material;
      });
      mat.metalnessMap = mat.aoMap = null;
      mat.metalness = mat.roughness = 1;
      for (const k of ['map', 'normalMap', 'roughnessMap']) mat[k].anisotropy = Math.min(4, renderer.capabilities?.getMaxAnisotropy?.() || 1);
      mat.onBeforeCompile = P.mat.onBeforeCompile;
      mat.customProgramCacheKey = P.mat.customProgramCacheKey;
      const set = () => {
        mat.defines = { ...P.mat.defines };
        mat.needsUpdate = true;
      };
      set();
      onGfx(set);
      // 빛나는 곳은 유리 바로 바깥의 얇은 껍데기다. 정면이 밝고 가장자리로 갈수록 어두워 속에 불이 든 것처럼 보인다
      for (const k in POWER) {
        const m = (lit[k] = new THREE.MeshStandardMaterial({ color: 0, roughness: 0.35, normalMap: mat.normalMap, emissive: '#fff', emissiveMap: mat.map, emissiveIntensity: POWER[k] }));
        m.onBeforeCompile = (s) => (s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat fc=saturate(dot(normal,normalize(vViewPosition)));totalEmissiveRadiance*=.18+1.3*fc*fc*fc;totalEmissiveRadiance+=dot(totalEmissiveRadiance,vec3(.4))*vec3(1.,.5,.28)*pow(fc,9.);'));
        m.customProgramCacheKey = () => 'storylit';
      }
      await warm(new THREE.Group().add(halo(), ...Object.keys(PLAIN).map((k) => new THREE.Mesh(geo[k], mat)), ...Object.keys(lit).map((k) => new THREE.Mesh(geo[k + '_glow'], lit[k]))));
      return { geo, mat, lit };
    } catch (e) {
      console.warn('이야기 소품을 읽지 못해 단순한 도형을 씁니다', e.message);
      return null;
    }
  })());

// 소품 하나. 부를 때마다 새 개체지만 도형과 재질은 함께 쓴다. 빛나는 메시는 userData.glow 에 있다(slamp, sbomb, sradio, stable)
export function storyProp(name) {
  const o = new THREE.Group(),
    body = new THREE.Mesh((PG[name] ??= join(PLAIN[name]())), plain),
    glow = LIT[name] && new THREE.Mesh((PG[name + '_glow'] ??= LIT[name]()), hot);
  o.name = name;
  body.castShadow = body.receiveShadow = true;
  o.add(body);
  if (glow) o.add((o.userData.glow = glow));
  if (name === 'slamp') glow.add(halo());
  loadStory().then((A) => {
    if (!A) return;
    [body.geometry, body.material] = [A.geo[name], A.mat];
    if (glow) [glow.geometry, glow.material] = [A.geo[name + '_glow'], A.lit[name]];
  });
  return o;
}
