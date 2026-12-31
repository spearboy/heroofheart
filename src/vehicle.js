// 차와 오토바이의 겉모습(tools/vehicle 이 만든 assets/vehicle.glb). 그림 없이 꼭짓점마다 재질 번호와 그늘만 담겨 있고 색과 거칠기는 표에서 고른다
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bytes, split } from './models.js';
import { Slots } from './pool.js';
import { cbox, finish, surf } from './surface.js';
import { scene } from './view.js';

const geo = {};
export const loadVehicles = async () => {
  try {
    const { scene: g } = await new GLTFLoader().parseAsync(await bytes('vehicle'), ''),
      pal = g.userData.pal;
    g.traverse((o) => {
      if (!o.isMesh) return;
      const { position: p, _mat: m } = o.geometry.attributes,
        P = new Float32Array(p.count * 3),
        C = new Float32Array(p.count * 4);
      for (let i = 0; i < p.count; i++) {
        const k = m.getX(i),
          c = pal[k],
          ao = m.getY(i) / 255;
        for (let j = 0; j < 3; j++) (P[i * 3 + j] = p.getComponent(i, j) * o.scale.x), (C[i * 4 + j] = c[j] * ao);
        C[i * 4 + 3] = k < 2 ? c[3] : -c[3]; // 앞의 둘은 칠: 인스턴스 색을 입고 광택막이 덮인다. 나머지는 음수로 가른다
      }
      o.geometry.setAttribute('position', new THREE.BufferAttribute(P, 3)).setAttribute('color', new THREE.BufferAttribute(C, 4)).deleteAttribute('_mat');
      geo[o.name] = o.geometry;
    });
  } catch (e) {
    console.warn('탈것 모델을 읽지 못해 상자로 그립니다', e.message);
  }
};
const part = (n, [w, h, d] = [0.1, 0.1, 0.1]) => geo[n] ?? finish(cbox('#ffffff', w, h, d, 0.05, 0, h / 2 + (d > 2 ? 0.25 : 0), 0), { '#ffffff': [0.4] }, { ao: 0 });
let paint;
const mat = () => {
  if (paint) return paint;
  paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, clearcoat: 1, clearcoatRoughness: 0.08 });
  paint.onBeforeCompile = (s) => (s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=step(0.,vColor.a);'));
  return surf(paint, 'car');
};
export const glowMat = () => new THREE.MeshBasicMaterial({ vertexColors: true });
const NEAR = 24; // 이보다 가까우면 자세한 모델과 구르는 바퀴를 그린다(m)
// 같은 모양 n 개. far 가 있으면 멀리서는 바퀴까지 붙은 한 덩어리로 바뀐다. tint: 처음 색
export function fleet(name, n, { size, far, reach = far ? 260 : NEAR + 3, tint, glow } = {}) {
  const make = (g) => {
      const m = new THREE.InstancedMesh(g, glow || mat(), n);
      m.instanceMatrix.array.fill(0);
      if (tint) for (let i = 0; i < n; i++) m.setColorAt(i, tint(i));
      m.receiveShadow = !glow;
      m.frustumCulled = false;
      return m;
    },
    m = make(part(far || name, size));
  m.name = name;
  m.castShadow = !!far;
  scene.add(m);
  new Slots(m, true, reach);
  if (far && geo[name]) {
    const near = make(geo[name]);
    near.count = 0;
    split(m, near, m, NEAR);
  }
  return m;
}
// 바퀴 사이로 스민 어둠: 탈것 밑 바닥에 까는 흐린 판. 행렬의 y 배율이 0 이면(뜨거나 뒤집힘) 그리지 않는다
export function shades(n) {
  const m = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.05, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 u;void main(){u=abs(position.xz)*2.;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.)*step(.01,abs(instanceMatrix[1].y));}',
      fragmentShader: 'varying vec2 u;void main(){vec2 a=1.-smoothstep(vec2(.62,.8),vec2(1.),u);gl_FragColor=vec4(0.,0.,0.,a.x*a.y*.8);}',
    }),
    n,
  );
  m.instanceMatrix.array.fill(0);
  scene.add(m);
  return new Slots(m, true, 60);
}
