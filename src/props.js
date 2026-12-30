// 거리 물건: 모두 Rapier 강체. 무거운 것은 바닥에 고정돼 있다가 세게 맞으면 뽑힌다
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U as SURF, crown, leafMaterial, surf } from './surface.js';
import { G, S, PI, UP, V, HH, clamp, damp, sin } from './core.js';
import { GROVE, N, SIDE, h01, hash, canvasTex, parks } from './city.js';
import { camera, scene } from './view.js';
import { BlockPool, Slots } from './pool.js';
import { box, rbox, cyl, orb, ringG, turn, paint, join } from './geo.js';
import { RAPIER, world, GROUP, owners, bodyMatrix } from './physics.js';
import { listeners, clang, shock } from './impact.js';
import { emit, burst, rv } from './fx.js';
import { noise, tone } from './audio.js';
import { light } from './traffic.js';

const IRON = '#3a3d46',
  STEEL = '#8b9099',
  WOOD = '#8a5f42',
  WOOD2 = '#7a5239',
  RED = '#b8342e',
  DARK = '#23232b';
const leaves = (() => {
  // 잔가지가 있는 줄기와 여러 덩어리 잎
  const T = [
    turn(
      '#6a4c40',
      [
        [0, 0.24],
        [0.12, 0.16],
        [1.2, 0.12],
        [2.5, 0.09],
        [2.9, 0.05],
      ],
      1,
      1,
      9,
    ),
  ];
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4;
    T.push(
      cyl('#6a4c40', 0.055, 0.02, 1.2, 0, 0.6, 0, 6)
        .rotateX(0.75)
        .rotateY(a)
        .translate(0, 2 + i * 0.13, 0),
    );
  }
  return T;
})();

const TYPES = {
  tree: {
    n: 6, // 길가 넷, 공원 블록은 여덟 더
    half: [0.16, 1.5, 0.16],
    mass: 400,
    geo: () => {
        const t = join(leaves);
        // 줄기는 잎 그림의 불투명한 구석 칸을 쓴다
        t.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(t.attributes.position.count * 2).fill(0.015).map((x, i) => (i % 2 ? 0.985 : x)), 2));
        const c = crown(150, 0.92, [1.5, 1.2, 1.5], 3.55),
          g = mergeGeometries([t, c]);
        TYPES.tree.leaf = [t.attributes.position.count, g.attributes.position.count, c.attributes.color.array.slice()];
        return g;
      },
  },
  lamp: {
    n: 8,
    half: [0.09, 2.9, 0.09],
    mass: 120,
    snap: 21,
    geo: () =>
      join(
        turn(IRON, [
          [0, 0.2],
          [0.1, 0.2],
          [0.16, 0.13],
          [0.7, 0.1],
          [0.76, 0.13],
          [0.82, 0.08],
          [4.9, 0.055],
          [5, 0.08],
          [5.06, 0.05],
          [5.6, 0.04],
        ]),
        cyl(IRON, 0.03, 0.025, 1.1, 0, 0, 0, 8)
          .rotateZ(PI / 2)
          .translate(0.5, 5.45, 0),
        ringG(IRON, 0.28, 0.02, 0, 0, 0, PI / 2)
          .rotateX(PI / 2)
          .translate(0.03, 5.42, 0),
        turn(IRON, [
          [5.2, 0.22],
          [5.3, 0.2],
          [5.42, 0.07],
          [5.5, 0.02],
        ]).translate(1, 0, 0),
        orb('#fff2c8', 0.15, 1, 5.2, 0, 1, 0.7, 1),
      ),
  },
  signal: {
    n: 4,
    half: [0.08, 2.1, 0.08],
    mass: 110,
    snap: 20,
    geo: () =>
      join(
        turn(IRON, [
          [0, 0.17],
          [0.12, 0.17],
          [0.2, 0.08],
          [4.1, 0.055],
          [4.2, 0.02],
        ]),
        rbox(DARK, 0.3, 0.86, 0.3, 0.04, 0, 3.65, 0),
        [0, 1, 2].flatMap((i) =>
          [0, 1, 2, 3].map((k) =>
            cyl('#101014', 0.1, 0.1, 0.1, 0, 0, 0, 10)
              .rotateX(PI / 2)
              .translate(0, 3.92 - i * 0.27, 0.17)
              .rotateY((k * PI) / 2),
          ),
        ),
        rbox('#d9a93a', 0.16, 0.26, 0.12, 0.02, 0.1, 1.15, 0),
        rbox(DARK, 0.3, 0.3, 0.16, 0.03, 0, 2.55, 0),
      ),
  },
  hydrant: {
    n: 1,
    half: [0.17, 0.4, 0.17],
    mass: 70,
    snap: 13,
    jet: true,
    geo: () =>
      join(
        turn(RED, [
          [0, 0.19],
          [0.05, 0.19],
          [0.07, 0.13],
          [0.5, 0.125],
          [0.53, 0.17],
          [0.57, 0.17],
          [0.6, 0.13],
          [0.7, 0.09],
          [0.75, 0.03],
          [0.8, 0.03],
        ]),
        cyl('#d8c9a8', 0.04, 0.04, 0.06, 0, 0.79, 0, 6),
        [0, 1, 2].map((i) =>
          cyl('#d8c9a8', 0.065, 0.065, 0.1, 0, 0.19, 0, 8)
            .rotateX(PI / 2)
            .rotateY(((i - 1) * PI) / 2)
            .translate(0, 0.4, 0),
        ),
        ringG('#d8c9a8', 0.15, 0.012, 0, 0.05, 0),
      ),
  },
  bin: {
    n: 2,
    half: [0.24, 0.45, 0.24],
    mass: 9,
    paper: true,
    geo: () =>
      join(
        turn('#3f5a55', [
          [0, 0.2],
          [0.03, 0.22],
          [0.72, 0.26],
          [0.75, 0.28],
          [0.79, 0.28],
          [0.8, 0.25],
        ]),
        Array.from({ length: 12 }, (_, i) => box('#33494a', 0.03, 0.62, 0.02, 0, 0.4, 0.245).rotateY((i / 12) * PI * 2)),
        turn('#2b3b3c', [
          [0.8, 0.27],
          [0.86, 0.24],
          [0.9, 0.12],
          [0.9, 0],
        ]),
        box('#111', 0.26, 0.07, 0.05, 0, 0.84, 0.2),
      ),
  },
  bench: {
    n: 3,
    half: [0.75, 0.42, 0.26],
    mass: 42,
    geo: () =>
      join(
        [0, 1, 2, 3].map((i) => rbox(i % 2 ? WOOD : WOOD2, 1.5, 0.035, 0.09, 0.012, 0, 0.45, -0.14 + i * 0.11)),
        [0, 1, 2].map((i) => rbox(i % 2 ? WOOD : WOOD2, 1.5, 0.09, 0.03, 0.012, 0, 0.56 + i * 0.115, -0.23 - i * 0.018)),
        [-0.6, 0, 0.6].flatMap((x) => [
          box(IRON, 0.04, 0.44, 0.05, x, 0.22, 0.18),
          box(IRON, 0.04, 0.82, 0.05, x, 0.41, -0.23),
          box(IRON, 0.04, 0.04, 0.44, x, 0.42, -0.02),
          box(IRON, 0.06, 0.02, 0.5, x, 0.01, 0),
        ]),
      ),
  },
  cone: {
    n: 3,
    half: [0.16, 0.3, 0.16],
    mass: 2.5,
    geo: () =>
      join(
        rbox('#2a2a30', 0.36, 0.04, 0.36, 0.015, 0, 0.02, 0),
        turn('#e8622a', [
          [0.04, 0.13],
          [0.2, 0.1],
        ]),
        turn('#f4efe6', [
          [0.2, 0.1],
          [0.32, 0.076],
        ]),
        turn('#e8622a', [
          [0.32, 0.076],
          [0.42, 0.056],
        ]),
        turn('#f4efe6', [
          [0.42, 0.056],
          [0.5, 0.04],
        ]),
        turn('#e8622a', [
          [0.5, 0.04],
          [0.6, 0.022],
          [0.61, 0],
        ]),
      ),
  },
  mailbox: {
    n: 1,
    half: [0.24, 0.6, 0.22],
    mass: 45,
    snap: 12,
    geo: () =>
      join(
        [-1, 1].flatMap((x) => [-1, 1].map((z) => cyl('#28406b', 0.025, 0.025, 0.3, x * 0.18, 0.15, z * 0.15, 6))),
        rbox('#2f5597', 0.48, 0.62, 0.44, 0.03, 0, 0.58, 0),
        cyl('#2f5597', 0.22, 0.22, 0.48, 0, 0, 0, 16)
          .rotateZ(PI / 2)
          .translate(0, 0.89, 0),
        box('#16233c', 0.34, 0.03, 0.02, 0, 0.92, 0.215),
        box('#e7ecf5', 0.22, 0.12, 0.01, 0, 0.66, 0.225),
        rbox('#23406f', 0.36, 0.06, 0.04, 0.01, 0, 0.85, 0.22),
      ),
  },
  sign: {
    n: 2,
    half: [0.05, 1.3, 0.05],
    mass: 14,
    snap: 9,
    geo: () =>
      join(
        cyl(STEEL, 0.03, 0.03, 2.5, 0, 1.25, 0, 8),
        cyl(STEEL, 0.11, 0.11, 0.03, 0, 0.015, 0),
        cyl('#e9e9ee', 0.31, 0.31, 0.02, 0, 0, 0, 8)
          .rotateX(PI / 2)
          .translate(0, 2.3, 0.035),
        cyl('#c2352f', 0.29, 0.29, 0.022, 0, 0, 0, 8)
          .rotateX(PI / 2)
          .translate(0, 2.3, 0.037),
        box('#f4f0ee', 0.38, 0.07, 0.01, 0, 2.3, 0.055),
        rbox('#33684f', 0.7, 0.17, 0.02, 0.008, 0, 1.86, 0.035),
        box('#e8efe9', 0.54, 0.03, 0.01, 0, 1.86, 0.048),
      ),
  },
  table: {
    n: 1,
    half: [0.36, 0.37, 0.36],
    mass: 11,
    geo: () =>
      join(
        cyl('#d9cfc4', 0.36, 0.36, 0.03, 0, 0.73, 0, 24),
        ringG(STEEL, 0.36, 0.014, 0, 0.73, 0),
        cyl(IRON, 0.03, 0.03, 0.7, 0, 0.37, 0, 8),
        [0, 1, 2].map((i) => box(IRON, 0.05, 0.03, 0.34, 0, 0.02, 0.16).rotateY((i * PI * 2) / 3)),
        cyl('#f5f1ea', 0.03, 0.04, 0.08, 0.12, 0.785, 0.05),
        cyl('#f5f1ea', 0.07, 0.08, 0.01, 0.12, 0.75, 0.05),
      ),
  },
  chair: {
    n: 2,
    half: [0.22, 0.42, 0.22],
    mass: 4,
    geo: () =>
      join(
        rbox('#b5563f', 0.42, 0.03, 0.42, 0.012, 0, 0.45, 0),
        [-1, 1].flatMap((x) => [cyl(IRON, 0.014, 0.014, 0.45, x * 0.18, 0.225, 0.18, 6), cyl(IRON, 0.014, 0.014, 0.86, x * 0.18, 0.43, -0.19, 6)]),
        [0, 1, 2].map((i) => rbox('#b5563f', 0.4, 0.06, 0.02, 0.008, 0, 0.6 + i * 0.1, -0.19)),
      ),
  },
  news: {
    n: 1,
    half: [0.24, 0.55, 0.2],
    mass: 24,
    snap: 7,
    paper: true,
    geo: () =>
      join(
        box(IRON, 0.4, 0.05, 0.34, 0, 0.025, 0),
        cyl(IRON, 0.035, 0.035, 0.4, 0, 0.22, 0, 8),
        rbox('#c8913a', 0.48, 0.66, 0.4, 0.03, 0, 0.74, 0),
        box('#a9d0e0', 0.36, 0.3, 0.01, 0, 0.8, 0.205),
        box('#f2eee6', 0.3, 0.24, 0.01, 0, 0.79, 0.198),
        box('#30302f', 0.26, 0.03, 0.012, 0, 0.87, 0.2),
        rbox(STEEL, 0.14, 0.05, 0.03, 0.01, 0, 0.58, 0.21),
      ),
  },
  planter: {
    n: 2,
    half: [0.42, 0.36, 0.42],
    mass: 95,
    geo: () =>
      join(
        rbox('#a89a92', 0.84, 0.46, 0.84, 0.04, 0, 0.23, 0),
        rbox('#bcaea4', 0.92, 0.07, 0.92, 0.025, 0, 0.47, 0),
        box('#4a352b', 0.74, 0.03, 0.74, 0, 0.5, 0),
        Array.from({ length: 14 }, (_, i) => {
          const a = i * 2.4,
            r = 0.06 + i * 0.021;
          return orb(
            ['#5d8f57', '#74a663', '#d8697e', '#e9b64e'][i % 4 < 2 ? i % 2 : i % 4],
            i % 4 < 2 ? 0.14 : 0.055,
            sin(a) * r,
            0.58 + (i % 3) * 0.06,
            Math.cos(a) * r,
            1,
            0.8,
            1,
            7,
            5,
          );
        }),
      ),
  },
  crate: {
    n: 3,
    half: [0.22, 0.18, 0.28],
    mass: 4,
    geo: () =>
      join(
        rbox('#b98d5e', 0.44, 0.36, 0.56, 0.01, 0, 0.18, 0),
        box('#d9c39a', 0.1, 0.37, 0.565, 0, 0.182, 0),
        box('#8d6a45', 0.445, 0.02, 0.57, 0, 0.34, 0),
        box('#f0ece2', 0.005, 0.12, 0.18, 0.222, 0.2, 0.1),
      ),
  },
  barrier: {
    n: 1,
    half: [0.75, 0.5, 0.22],
    mass: 16,
    geo: () =>
      join(
        [-0.6, 0.6].flatMap((x) => [
          box('#d9d2c6', 0.06, 1, 0.05, x, 0.5, 0.1).rotateX(-0.18),
          box('#d9d2c6', 0.06, 1, 0.05, x, 0.5, -0.1).rotateX(0.18),
        ]),
        [0.58, 0.84].flatMap((y) =>
          Array.from({ length: 6 }, (_, i) => box(i % 2 ? '#f2ede4' : '#d9542c', 0.25, 0.18, 0.035, -0.625 + i * 0.25, y, 0)),
        ),
        [-0.6, 0.6].map((x) => orb('#ffb03a', 0.06, x, 1.02, 0)),
      ),
  },
};
const glowTex = canvasTex(128, 128, (g) => {
  const d = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  d.addColorStop(0, '#fff');
  d.addColorStop(0.5, '#555');
  d.addColorStop(1, '#000');
  g.fillStyle = d;
  g.fillRect(0, 0, 128, 128);
});
const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.12 }),
  leafMat = leafMaterial();
surf(mat, 'paint');
const BR = 2,
  BLOCKS = (2 * BR + 1) ** 2;
let pool,
  props = new Set(),
  jets = [],
  lights,
  lightKey = '';
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _v = V(),
  _p = V(),
  _o = V(1, 1, 1),
  _t = V();

export function initProps() {
  for (const k in TYPES) {
    const t = TYPES[k],
      m = new THREE.InstancedMesh(t.geo().translate(0, -t.half[1], 0), k === 'tree' ? leafMat : mat, t.n * BLOCKS);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    t.slots = new Slots(m);
    t.key = k;
  }
  lights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff }), 4 * 2 * 2 * BLOCKS);
  lights.frustumCulled = false;
  lights.count = 0;
  bulbs.init();
  scene.add(lights);
  pool = new BlockPool(BR, enter, (b) => {
    b.items.forEach(drop);
    lightKey = '';
  });
  listeners.push(onShock);
}
// 계절에 따라 잎 색을 바꾼다
export function propLeaves(pal) {
  const g = TYPES.tree.slots.mesh.geometry,
    c = g.attributes.color,
    k = new THREE.Color(),
    w = pal.map((q) => new THREE.Color(q));
  const [a, b, sh] = TYPES.tree.leaf;
  for (let i = a, n = 0; i < b; i += 6, n++) {
    k.copy(w[(n * 7) % 5]);
    for (let j = i; j < i + 6; j++) {
      const q = sh[(j - a) * 3];
      c.setXYZ(j, k.r * q, k.g * q, k.b * q);
    }
  }
  c.needsUpdate = true;
}
// 가로등: 전구, 빛기둥, 바닥 빛은 모두 그리고 실제 조명은 가까운 네 개만 켠다 (조명 수가 변하면 셰이더를 다시 만들어야 하므로 고정)
const shaftMat = new THREE.ShaderMaterial({
  uniforms: { k: { value: 0 } },
  vertexShader: `varying vec3 n,e;varying float y;void main(){vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalMatrix*normal;e=p.xyz;y=-position.y/5.1;gl_Position=projectionMatrix*p;}`,
  fragmentShader: `varying vec3 n,e;varying float y;uniform float k;void main(){float f=abs(dot(normalize(n),normalize(e)));f*=f;
gl_FragColor=vec4(vec3(1.,.72,.38)*f*f*k*pow(max(0.,1.-y),1.6)*smoothstep(0.,.04,y)*smoothstep(1.5,7.,-e.z),1.);}`,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
export const bulbs = { key: 1, t: 0 };
bulbs.init = () => {
  const n = 8 * BLOCKS;
  bulbs.m = [
    new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 8, 5).scale(1, 0.7, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), n),
    new THREE.InstancedMesh(new THREE.ConeGeometry(2.6, 5.1, 24, 1, true).translate(0, -2.55, 0), shaftMat, n),
    new THREE.InstancedMesh(
      new THREE.CircleGeometry(3.4, 24).rotateX(-PI / 2).translate(0, -5.12, 0),
      new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffb866, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      n,
    ),
  ];
  for (const m of bulbs.m) {
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
  }
  bulbs.L = Array.from({ length: 4 }, () => {
    const l = new THREE.PointLight(0xffc27a, 0, 17, 1.5);
    scene.add(l);
    return l;
  });
};
bulbs.night = (k, dt) => {
  const on = k > 0.25;
  for (const m of bulbs.m) m.visible = on;
  bulbs.m[0].material.color.setRGB(2.6 * k, 2.1 * k, 1.35 * k);
  shaftMat.uniforms.k.value = 0.16 * k * (1 + SURF.uWet.value); // 비 오는 밤에는 빛줄기가 더 뚜렷하다
  bulbs.m[2].material.opacity = 0.26 * k;
  if (!on) {
    for (const l of bulbs.L) l.intensity = 0;
    return;
  }
  if ((bulbs.t -= dt) > 0) return;
  bulbs.t = 0.35;
  let n = 0;
  const near = [];
  for (const o of props) {
    if (o.t.key !== 'lamp' || !o.fixed) continue;
    const x = o.home.x + Math.cos(o.yaw),
      z = o.home.z - sin(o.yaw);
    _m.makeTranslation(x, 5.3, z);
    for (const m of bulbs.m) m.setMatrixAt(n, _m);
    if (Math.hypot(x - camera.position.x, z - camera.position.z) < 5) bulbs.m[1].setMatrixAt(n, _m.makeScale(0, 0, 0)); // 빛기둥 안에 들어가면 화면이 뿌예진다
    n++;
    near.push([(x - S.p.x) ** 2 + (z - S.p.z) ** 2, x, z]);
  }
  for (const m of bulbs.m) {
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  }
  near.sort((a, b) => a[0] - b[0]);
  bulbs.L.forEach((l, i) => {
    if (!near[i]) return (l.intensity = 0);
    l.position.set(near[i][1], 4.9, near[i][2]);
    l.intensity = 17 * k;
  });
};
function add(b, key, x, z, yaw, seedK) {
  const t = TYPES[key],
    slot = t.slots.take();
  if (slot < 0) return;
  const fixed = !!t.snap || key === 'tree',
    D = fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic();
  const body = world.createRigidBody(
    D.setTranslation(b.x + x, 0.12 + t.half[1], b.z + z)
      .setRotation(_q.setFromAxisAngle(UP, yaw))
      .setAngularDamping(0.6)
      .setLinearDamping(0.1)
      .setCcdEnabled(t.mass < 20)
      .setSleeping(!fixed),
  );
  const col = world.createCollider(
    RAPIER.ColliderDesc.cuboid(...t.half)
      .setMass(t.mass)
      .setFriction(0.7)
      .setRestitution(0.25)
      .setCollisionGroups(GROUP.dyn),
    body,
  );
  const o = {
    t,
    slot,
    body,
    col: col.handle,
    fixed,
    home: V(b.x + x, 0.12, b.z + z),
    yaw,
    wob: 0,
    wt: 0,
    dir: V(1, 0, 0),
    sc: key === 'tree' ? 0.85 + h01(b.i, b.j, seedK) * 0.4 : 1,
    quiet: 0,
  };
  o.onHero = (v, k) => bump(o, v, k);
  owners.set(o.col, o);
  props.add(o);
  b.items.push(o);
  write(o);
}
const drop = (o) => {
  owners.delete(o.col);
  world.removeRigidBody(o.body);
  o.t.slots.give(o.slot);
  props.delete(o);
};
const LINE = ['bin', 'bench', 'hydrant', 'mailbox', 'sign', 'news', 'planter', 'crate', 'cone', 'cafe', 'barrier'];
function enter(b) {
  // 보도 바깥쪽 한 줄에 놓는다. 사람은 안쪽으로 걷는다
  b.items = [];
  const at = (side, t, d = 16.3) =>
      [
        [t, d],
        [d, t],
        [t, -d],
        [-d, t],
      ][side],
    face = [PI, -PI / 2, 0, PI / 2];
  [
    [15.95, 15.95],
    [-15.95, 15.95],
    [15.95, -15.95],
    [-15.95, -15.95],
  ].forEach(([x, z]) => add(b, 'signal', x, z, 0));
  for (let s = 0; s < 4; s++) {
    for (const t of [-11.5, 11.5]) {
      const [x, z] = at(s, t, 16.45);
      add(b, 'lamp', x, z, [-PI / 2, 0, PI / 2, PI][s]);
    }
    if (s < 2)
      for (const t of [-7.5, 7.5]) {
        const [x, z] = at(s, t, 16.15);
        add(b, 'tree', x, z, h01(b.i, b.j, s * 9 + t) * 6, s * 7 + (t > 0) + 60);
      }
    for (const [k, t] of [
      [0, -4],
      [1, 0],
      [2, 4],
    ]) {
      if (h01(b.i, b.j, 80 + s * 5 + k) > 0.62) continue;
      const kind = LINE[hash(b.i, b.j, 120 + s * 5 + k) % LINE.length],
        [x, z] = at(s, t),
        yaw = face[s];
      if (kind === 'cafe') {
        add(b, 'table', x, z, 0);
        for (const e of [-0.75, 0.75]) {
          const [X, Z] = at(s, t + e);
          add(b, 'chair', X, Z, Math.atan2(x - X, z - Z));
        }
      } else if (kind === 'cone' || kind === 'crate')
        for (const e of [-0.7, 0, 0.7]) {
          const [X, Z] = at(s, t + e);
          add(b, kind, X, Z, h01(b.i, b.j, s * 31 + e * 10) * 6);
        }
      else add(b, kind, x, z, yaw);
    }
  }
  if (parks.has((b.i + N) * SIDE + b.j + N)) {
    GROVE.forEach(([x, z], k) => add(b, 'tree', x, z, h01(b.i, b.j, k + 200) * 6, k + 210));
    for (const s of [0, 1, 2, 3]) {
      const a = PI / 4 + (s * PI) / 2;
      add(b, 'bench', sin(a) * 8.3, Math.cos(a) * 8.3, a + PI);
    }
  }
  lightKey = '';
}
function write(o) {
  if (o.fixed) {
    const a = o.wob * sin(o.wt * (o.t.key === 'tree' ? 9 : 17));
    _q.setFromAxisAngle(_t.set(o.dir.z, 0, -o.dir.x), a).multiply(_q2.setFromAxisAngle(UP, o.yaw));
    _p.set(0, o.t.half[1] * o.sc, 0)
      .applyQuaternion(_q)
      .add(o.home);
    _m.compose(_p, _q, _o.setScalar(o.sc));
    _o.setScalar(1);
  } else bodyMatrix(o.body, _m);
  o.t.slots.set(o.slot, _m);
}
const _q2 = new THREE.Quaternion();
// 고정된 물건을 뽑는다
function loosen(o, v, k) {
  if (!o.fixed || !o.t.snap) return;
  o.fixed = false;
  o.wob = 0;
  o.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
  o.body.setLinvel({ x: v.x * k, y: 1.5 + Math.abs(v.y) * 0.2, z: v.z * k }, true);
  o.body.setAngvel({ x: v.z * k * 0.5, y: rv() * 2, z: -v.x * k * 0.5 }, true);
  clang(o.home.clone().setY(0.4), v, 8);
  noise(0.3, 900, 0.4);
  tone(320, 70, 0.25, 'square', 0.06);
  if (o.t.jet) jets.push({ p: o.home.clone(), t: 14 });
  if (o.t.key === 'signal') lightKey = '';
}
function bump(o, v, k) {
  if (o.quiet > 0) return;
  o.quiet = 0.18;
  const s = clamp(k / 20, 0, 1),
    c = o.body.translation();
  _p.set(c.x, c.y, c.z);
  if (o.fixed) {
    o.dir.set(v.x, 0, v.z).normalize();
    if (!o.dir.lengthSq()) o.dir.set(1, 0, 0);
    shake(o, 0.02 + s * 0.1);
  }
  if (k < 1) return;
  noise(0.12 + s * 0.15, o.t.mass > 30 ? 380 : 1100, 0.12 + s * 0.3);
  if (o.t.mass > 10 && k > 5) clang(_p, v, k * 0.5);
  if (o.t.paper && k > 1.5)
    for (let i = 0; i < 9; i++)
      emit(_p, _v.set(v.x * 0.2 + rv() * 2, 2 + Math.random() * 3, v.z * 0.2 + rv() * 2), {
        c: 0xf3eee2,
        size: 0.2,
        life: 2.2,
        g: 2,
        drag: 1.6,
        a: 1,
      });
}
function shake(o, a) {
  o.wob = Math.min(0.16, o.wob + a);
  o.wt = 0;
  if (o.t.key === 'tree' && a > 0.02)
    for (let i = 0; i < a * 260; i++)
      emit(_v.set(o.home.x + rv() * 1.4, 2.8 + Math.random() * 1.6, o.home.z + rv() * 1.4), _p.set(rv() * 1.4, 0.3 + Math.random(), rv() * 1.4), {
        c: [0x3d6b3a, 0x5c8a48, 0x86a552][i % 3],
        size: 0.15,
        life: 2.4,
        g: 1.6,
        drag: 1.7,
        a: 1,
      });
}
function onShock(p, n, pow, r) {
  if (n.y < 0.5 && p.y > 8) return;
  for (const o of props) {
    const c = o.fixed ? o.home : o.body.translation(),
      dx = c.x - p.x,
      dz = c.z - p.z,
      d = Math.hypot(dx, dz);
    if (d > r || Math.abs(c.y - p.y) > 4) continue;
    const f = (1 - d / r) * pow,
      ux = dx / (d || 1),
      uz = dz / (d || 1);
    if (o.fixed) {
      o.dir.set(ux, 0, uz);
      if (o.t.snap && f > 1.05) loosen(o, _v.set(ux * 14, 6, uz * 14), 0.8);
      else shake(o, f * 0.09);
      continue;
    }
    const k = o.t.mass ** 0.8 * f * 9;
    o.body.applyImpulseAtPoint({ x: ux * k, y: k * 0.9, z: uz * k }, { x: c.x - ux * 0.1, y: c.y - 0.1, z: c.z - uz * 0.1 }, true);
  }
}
export function updateProps(dt, heroes) {
  pool.update(S.p.x, S.p.z, 1);
  for (const o of props) {
    o.quiet -= dt;
    if (o.fixed) {
      for (const h of heroes) {
        // 빠르게 다가오면 부딪히기 직전에 뽑아 관성이 이어지게 한다
        const sp = h.v.length();
        if (!o.t.snap || sp < o.t.snap) continue;
        const dx = o.home.x - h.p.x,
          dz = o.home.z - h.p.z,
          d = Math.hypot(dx, dz);
        if (d < 0.8 + sp * 0.035 && h.p.y - HH < o.t.half[1] * 2 && dx * h.v.x + dz * h.v.z > 0 && Math.abs(dx * h.v.z - dz * h.v.x) / sp < 0.75) {
          loosen(o, h.v, 0.75);
          if (h === S) {
            S.v.multiplyScalar(0.9);
            G.shake = Math.max(G.shake, 0.5);
          }
        }
      }
      if (o.wob > 0.0015) {
        o.wt += dt;
        o.wob *= Math.exp(-dt * 1.9);
        write(o);
      } else if (o.wob) {
        o.wob = 0;
        write(o);
      }
    } else if (!o.body.isSleeping()) write(o);
  }
  jets = jets.filter((j) => (j.t -= dt) > 0);
  for (const j of jets) {
    const k = Math.min(1, j.t / 3);
    for (let i = 0; i < 4; i++)
      emit(j.p, _v.set(rv() * 1.1, (9 + Math.random() * 3) * k, rv() * 1.1), {
        c: i ? 0xbfdcec : 0xffffff,
        size: 0.26,
        life: 1.5,
        g: 13,
        drag: 0.25,
        grow: 1.5,
        a: 0.5,
      });
  }
  const key = light(0) + light(1);
  if (key !== lightKey) {
    lightKey = key;
    let n = 0;
    const Y = { r: 3.92, y: 3.65, g: 3.38 },
      C = { r: 0xff4a3a, y: 0xffc23a, g: 0x5cff9a };
    for (const o of props)
      if (o.t.key === 'signal' && o.fixed)
        for (const ax of [0, 1])
          for (const s of [1, -1]) {
            const L = key[ax];
            lights.setMatrixAt(n, _m.makeTranslation(o.home.x + (ax ? s * 0.2 : 0), o.home.y + Y[L], o.home.z + (ax ? 0 : s * 0.2)));
            lights.setColorAt(n++, _col.setHex(C[L]));
          }
    lights.count = n;
    lights.instanceMatrix.needsUpdate = true;
    if (lights.instanceColor) lights.instanceColor.needsUpdate = true;
  }
}
const _col = new THREE.Color();
export const propList = () => props;
