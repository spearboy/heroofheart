// 이야기 임무의 소품: 큰 것 일곱(tools/props/tale.py 가 만든 assets/story.glb)과 책상 위의 작은 것 다섯, 천문대의 망원경(tools/props/roomprops.py 의 assets/story2.glb). 다 읽기 전이나 못 읽었을 때는 단순한 도형으로 선다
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
    sopen: () => [...crate(0.56), cbox('#a8875a', 0.86, 0.02, 0.5, 0.004, 0, 0.562, 0), cbox(WOOD, 0.95, 0.03, 0.6, 0.008).rotateX(-1.92).translate(0, 0.85, -0.4)],
    sledger: () => [cbox('#3a2018', 0.24, 0.045, 0.3, 0.006, 0, 0.023, 0), cbox('#c9b991', 0.2, 0.003, 0.28, 0.001, 0.13, 0.004, 0.02).rotateY(0.3)],
    sbomb: () => [cbox('#3a2216', 0.5, 0.22, 0.32, 0.03, 0, 0.11, 0), ...sticks(5, 0.24, 0), cyl('#d8cfb4', 0.06, 0.06, 0.03, 0, 0, 0, 16).rotateX(PI / 2).translate(0, 0.27, 0.1)],
    sradio: () => [cbox('#3c4232', 0.15, 0.24, 0.08, 0.01, 0, 0.12, 0), cyl(IRON, 0.004, 0.003, 0.11, 0.05, 0.295, 0, 6)],
    stable: () => [cbox(WOOD, 1.6, 0.04, 0.8, 0.01, 0, 0.76, 0), ...[-1, 1].flatMap((x) => [-1, 1].map((z) => cbox(WOOD, 0.05, 1.02, 0.04, 0.006).rotateX(z * 0.72).translate(x * 0.66, 0.38, 0))), cbox('#b8a57c', 1.05, 0.004, 0.66, 0.001, -0.1, 0.782, 0), cyl('#d8cfb4', 0.014, 0.014, 0.14, 0.62, 0.85, -0.22, 8)],
    sfile: () => [cbox('#a8864a', 0.235, 0.014, 0.315, 0.002, 0, 0.007, 0)],
    sphoto: () => [cbox('#5d5040', 0.148, 0.001, 0.104, 0.0004, 0, 0.001, 0)],
    sbadge: () => [cbox('#1d1512', 0.092, 0.008, 0.118, 0.002, 0, 0.004, 0), cyl('#a8823c', 0.03, 0.03, 0.004, 0, 0.01, 0, 10)],
    sticket: () => [cbox('#d9c9a0', 0.172, 0.001, 0.082, 0.0004, 0, 0.001, 0)],
    scup: () => [turn('#cfc8b8', [[0.002, 0.03], [0.015, 0.071], [0.008, 0.02], [0.01, 0.021], [0.027, 0.036], [0.06, 0.043], [0.045, 0.001]])],
    sscope: () => [
      cyl('#8f6a2e', 0.05, 0.04, 1.1, 0, 0, 0, 12).rotateX(0.96).translate(0, 1.67, 0.03),
      ...[0, 1, 2].map((i) => cyl(WOOD, 0.016, 0.022, 1.52, 0, 0, 0, 6).rotateX(-0.27).translate(0, 0.74, 0.26).rotateY((i * PI * 2) / 3)),
      cyl(IRON, 0.057, 0.05, 0.18, 0, 1.52, 0, 12),
      cbox(WOOD, 0.33, 0.02, 0.37, 0.004, 0.66, 0.43, -0.6),
      ...[-1, 1].map((i) => cbox('#3b4a43', 0.03, 0.43, 0.34, 0.004, 0.66 + i * 0.15, 0.215, -0.6)),
      cyl('#2b4a3c', 0.036, 0.036, 0.23, 0.74, 0.55, -0.48, 10),
    ],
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
        geo = {},
        lit = {},
        skin = {}; // 이름 → 재질(파일마다 하나)
      if (!P) return null;
      let mat;
      for (const f of ['story2', 'story']) {
        const g = await new GLTFLoader().parseAsync(await bytes(f), '');
        g.scene.traverse((o) => {
          if (!o.isMesh) return;
          const p = o.geometry.attributes.position,
            a = new Float32Array(p.count * 3); // 셰이더의 얼룩이 m 단위 좌표를 쓰므로 정수 좌표를 푼다
          for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) a[i * 3 + k] = p.getComponent(i, k) * o.scale.x;
          o.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3));
          o.geometry.computeBoundingSphere();
          geo[o.name] = o.geometry;
          skin[o.name] = mat = o.material;
        });
        const m = mat;
        m.metalnessMap = m.aoMap = null;
        m.metalness = m.roughness = 1;
        for (const k of ['map', 'normalMap', 'roughnessMap']) m[k].anisotropy = Math.min(4, renderer.capabilities?.getMaxAnisotropy?.() || 1);
        m.onBeforeCompile = P.mat.onBeforeCompile;
        m.customProgramCacheKey = P.mat.customProgramCacheKey;
        const set = () => {
          m.defines = { ...P.mat.defines };
          m.needsUpdate = true;
        };
        set();
        onGfx(set);
      }
      // 빛나는 곳은 유리 바로 바깥의 얇은 껍데기다. 정면이 밝고 가장자리로 갈수록 어두워 속에 불이 든 것처럼 보인다
      for (const k in POWER) {
        const m = (lit[k] = new THREE.MeshStandardMaterial({ color: 0, roughness: 0.35, normalMap: mat.normalMap, emissive: '#fff', emissiveMap: mat.map, emissiveIntensity: POWER[k] }));
        m.onBeforeCompile = (s) => (s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat fc=saturate(dot(normal,normalize(vViewPosition)));totalEmissiveRadiance*=.18+1.3*fc*fc*fc;totalEmissiveRadiance+=dot(totalEmissiveRadiance,vec3(.4))*vec3(1.,.5,.28)*pow(fc,9.);'));
        m.customProgramCacheKey = () => 'storylit';
      }
      await warm(new THREE.Group().add(halo(), ...Object.keys(PLAIN).map((k) => new THREE.Mesh(geo[k], skin[k])), ...Object.keys(lit).map((k) => new THREE.Mesh(geo[k + '_glow'], lit[k]))));
      return { geo, skin, lit };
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
    [body.geometry, body.material] = [A.geo[name], A.skin[name]];
    if (glow) [glow.geometry, glow.material] = [A.geo[name + '_glow'], A.lit[name]];
  });
  return o;
}
