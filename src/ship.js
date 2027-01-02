// 감옥선 빙하호의 갑판: 이야기 장면(tale.js)의 무대 'ship'. 플레이어가 닿지 못하는 동쪽 먼 바다에 선다.
// 조각은 tools/props/ship.py 가 만든 assets/ship.glb 이고 여기서 늘어놓는다. 꺼져 있을 때는 scene 에 없어 장면 밖의 프레임 비용이 없다
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { G, PI, UP, V, sin } from './core.js';
import { EDGE, SEA } from './city.js';
import { flash } from './fx.js';
import { box, cyl, join } from './geo.js';
import { bytes, loadProps } from './models.js';
import { U } from './surface.js';
import { onGfx, renderer, scene, warm } from './view.js';

export const DECK = 0, // 갑판 높이: 도시의 땅과 같다(물 위 6m). 빗방울이 튀는 자리와 발밑 그늘이 땅 높이 0 에 놓이기 때문이다
  SHIP = V(EDGE + 330, DECK + 1, 80), // 갑판 한가운데. 장면 동안 세계의 중심(G.taleP)이 된다. 플레이어는 EDGE+160 에서 막혀 닿지 못한다
  DK = (x, y, z) => V(SHIP.x + x, DECK + y, SHIP.z + z); // 갑판 좌표(x 오른쪽, y 위, z 이물 쪽) → 세계 좌표

/* ───── 자리 ─────
   갑판은 x -6~6, z -22~22. 감방이 늘어선 선실은 x -3~3, z 3~15 이고 고물 쪽 벽(z 3)에 412, 413, 414 번 문이 있다.
   전기의자는 413번 문 앞에서 고물을 보고, 차단기 기둥은 그 오른쪽 앞에 선다. 줄마다 [x, y, z, 돌림, x 배율] */
const R2 = PI / 2,
  CHAIR = [0, 0, 0.9, PI],
  BOX = [-1.9, 0, -0.1, 2.11],
  TILT = 0.42, // 탐조등 통이 숙인 각(khead 모델과 같다)
  HEADS = [
    // [x, y, z, 가운데 방향, 흔드는 폭, 빠르기, 처음 위상]. 첫째는 고물의 철탑에서 의자 둘레를, 둘째는 조타실 지붕에서 고물 갑판을 훑는다
    [4.6, 4.24, -7.5, -0.63, 0.75, 0.45, 2.24],
    [1.9, 5.53, 5.1, -2.92, 0.55, 0.31, 0.6],
  ],
  LAMPS = [
    // 셰이더가 갑판과 벽에 비추는 등: [x, y, z, 세기, 색]. 문 위의 등 셋, 차단기의 붉은 등(자리는 아래에서 채운다), 이름판을 비추는 등
    [0, 2.47, 2.78, 2.6, [1, 0.78, 0.5]],
    [2, 2.47, 2.78, 2.6, [1, 0.78, 0.5]],
    [-2, 2.47, 2.78, 2.6, [1, 0.78, 0.5]],
    [0, 0, 0, 0.8, [1, 0.12, 0.07]],
    [0, 3.8, 2.1, 1.7, [0.86, 0.93, 1]],
  ],
  lay = () => {
    const L = { kdeck: [], krail: [], kcell: [], kwall: [], kbulb: [], kvent: [], kbitt: [], kring: [], kboat: [] };
    for (let i = 0; i < 3; i++) for (let j = 0; j < 11; j++) L.kdeck.push([i * 4 - 4, 0, j * 4 - 20, ((i * 7 + j * 3) % 4) * R2]);
    for (const x of [-1.5, 1.5]) for (const z of [5, 9, 13]) L.kdeck.push([x, 2.6, z, x > 0 ? PI : 0, 0.75]); // 선실 지붕
    for (let z = -22; z < 22; z += 2) L.krail.push([-5.92, 0, z, -R2], [5.92, 0, z, -R2]);
    for (let x = -6; x < 6; x += 2) L.krail.push([x, 0, -21.92, 0]);
    for (const x of [-3, -1, 1]) L.krail.push([x, 2.6, 3.06, 0]); // 지붕 끝
    for (const x of [2, 0, -2]) L.kcell.push([x, 0, 3, PI]), L.kbulb.push([x, 2.47, 3, PI]), L.kwall.push([x, 0, 15, 0]);
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++) {
        (i % 2 ? L.kcell : L.kwall).push([s * 3, 0, 4 + i * 2, s * R2]);
        if (i % 2) L.kbulb.push([s * 3, 2.47, 4 + i * 2, s * R2]);
      }
    L.kvent.push([2.2, 2.6, 13.6, 0], [-2.2, 2.6, 13.6, 0], [-4.9, 0, 2, PI], [4.9, 0, 2, PI]);
    L.kbitt.push([-5.1, 0, -5, R2], [5.1, 0, -5, R2], [-5.1, 0, -18.5, R2], [5.1, 0, -18.5, R2]);
    L.kring.push([1, 1.35, 2.93, PI], [-5.86, 0.62, -2, R2], [5.86, 0.62, -11, -R2]);
    L.kboat.push([-4.55, 0, 9, 0], [4.55, 0, 9, PI]);
    return { ...L, knum412: [[2, 2.3, 2.992, PI]], knum413: [[0, 2.3, 2.992, PI]], knum414: [[-2, 2.3, 2.992, PI]], kchair: [CHAIR], khatch: [[0, 0, -10.5, 0]], kcap: [[0, 0, -17, 0]], khouse: [[0, 2.6, 6.2, PI]], kfunnel: [[0, 2.6, 10.8, PI]], ktower: [[HEADS[0][0], 0, HEADS[0][2], 0]], kname: [[0, 3.12, 2.985, PI]] };
  };

/* ───── 빛 ─────
   진짜 움직이는 등은 엔진에 하나뿐이라(fx.js 의 flash) 갑판과 벽은 셰이더에서 따로 밝힌다: 문 위의 등과 탐조등 둘.
   배우는 제 재질이라 이 빛을 받지 못하므로 빛다발이 곁을 지날 때만 flash 로 찬 빛을 준다 */
const LU = {
    uKL: { value: LAMPS.map(() => new THREE.Vector4()) }, // 등의 자리(세계)와 세기
    uKC: { value: LAMPS.map((l) => new THREE.Vector3(...l[4])) },
    uKS: { value: HEADS.flatMap(() => [new THREE.Vector4(), new THREE.Vector4()]) }, // 탐조등마다 [자리, 세기], [방향, 빛다발 가장자리의 코사인]
  },
  LIGHT = `{vec3 kn=inverseTransformDirection(normal,viewMatrix),kv=normalize(cameraPosition-vW),ks=vec3(0.),kf=mix(vec3(.04),diffuseColor.rgb,metalnessFactor),kd=diffuseColor.rgb*(1.-metalnessFactor);
float ka=max(roughnessFactor,.14);ka*=ka;float kp=2./(ka*ka)-2.;
for(int i=0;i<5;i++){vec3 d=uKL[i].xyz-vW;float r2=dot(d,d);ks+=uKC[i]*(uKL[i].w/(1.+r2*.6))*kLit(d*inversesqrt(r2),kn,kv,kd,kf,kp);}
for(int i=0;i<2;i++){vec3 d=uKS[i*2].xyz-vW;float r2=dot(d,d);vec3 l=d*inversesqrt(r2);vec4 e=uKS[i*2+1];ks+=vec3(.78,.88,1.)*(uKS[i*2].w/(1.+r2*.012))*smoothstep(e.w,mix(e.w,1.,.55),dot(-l,e.xyz))*kLit(l,kn,kv,kd,kf,kp);}
totalEmissiveRadiance+=ks;}`,
  BEAM = 16, // 탐조등이 갑판에 떨어뜨리는 빛의 세기
  _m = new THREE.Matrix4(),
  _p = V(),
  _s = V(),
  _q = new THREE.Quaternion(),
  rnd = (i) => ((sin(i * 127.1 + 311.7) * 43758.5453) % 1 + 1) % 1;

/* ───── 선체와 먼바다의 그림자 ─────
   열린 세상에서도 동쪽 바다에 배가 떠 있다: 검은 선체, 선실과 굴뚝의 윤곽, 창의 불빛, 두 번씩 깜박이는 탐조등. 그려질 때만 값이 든다(메시 둘, 점 둘).
   장면의 무대가 켜지면 윤곽과 불빛은 숨고 그 자리에 진짜 갑판(root)이 선다 */
const dots = (L, size, color) => new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(L.flat()), 3)), new THREE.PointsMaterial({ size, sizeAttenuation: false, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })),
  hullM = new THREE.MeshStandardMaterial({ color: '#1b2128', roughness: 0.6, metalness: 0.2 }),
  base = new THREE.Group(),
  hull = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[-5, -25], [5, -25], [6, -21], [6, 21], [4.4, 28], [0, 35], [-4.4, 28], [-6, 21], [-6, -21]].map(([x, z]) => new THREE.Vector2(x, z))), { depth: DECK - SEA + 1.5, bevelEnabled: false }).rotateX(R2), hullM), // 갑판 아래로 물속까지. 이물은 뾰족하다
  shade = new THREE.Mesh(join(box('#000', 6, 2.6, 12, 0, 1.3, 9), box('#000', 5.4, 2.4, 3.4, 0, 3.8, 6.2), cyl('#000', 1.17, 1.02, 5.5, 0, 5.35, 10.8, 12), box('#000', 0.5, 3.8, 0.5, HEADS[0][0], 1.9, HEADS[0][2])), hullM),
  windows = dots([[-1.8, 4.1, 4.4], [-0.9, 4.1, 4.4], [0, 4.1, 4.4], [0.9, 4.1, 4.4], [1.8, 4.1, 4.4], [-2.8, 4.1, 5.5], [2, 2.5, 2.9], [0, 2.5, 2.9], [-2, 2.5, 2.9], [-3.1, 2.5, 6], [-3.1, 2.5, 10], [0, 8.4, 10.8]], 2, '#ffc980'),
  beacon = dots([[HEADS[0][0], HEADS[0][1], HEADS[0][2]]], 4, '#dcebff');
base.position.set(SHIP.x, DECK, SHIP.z);
hull.position.y = -0.03;
hull.receiveShadow = true;
hull.onBeforeRender = tick;
scene.add(base.add(hull, shade, windows, beacon));

let job, root, heads, arm, lamp3, t0 = 0, last = -1;
// 매 프레임(선체가 그려질 때만): 탐조등을 흔들고 차단기 손잡이를 옮긴다
function tick() {
  if (last === G.clock) return;
  const dt = Math.min(0.1, Math.abs(G.clock - last)),
    night = 1 - U.uDay.value,
    u = G.clock % 7;
  last = G.clock;
  windows.material.opacity = night * 0.8;
  beacon.material.opacity = night * (u < 0.3 || (u > 0.65 && u < 0.95) ? 1 : 0.1); // 등불 임무에서 바다 쪽에 두 번 깜박이던 그 불빛
  if (!root?.parent) return;
  heads.forEach((h, i) => {
    const [, , , y0, a, w, ph] = HEADS[i],
      y = (h.rotation.y = y0 + a * sin((G.clock - t0) * w + ph)),
      c = Math.cos(TILT);
    LU.uKS.value[i * 2].set(base.position.x + h.position.x, base.position.y + h.position.y, base.position.z + h.position.z, BEAM);
    LU.uKS.value[i * 2 + 1].set(sin(y) * c, -sin(TILT), Math.cos(y) * c, 0.9877);
    // 빛다발이 갑판에 닿는 자리가 배우 곁을 지나면 그쪽에서 찬 빛이 스친다(약하면 tale.js 의 얼굴 조명이 이긴다)
    const r = h.position.y / Math.tan(TILT),
      d = G.tale && G.taleQ ? Math.hypot(base.position.x + h.position.x + sin(y) * r - G.taleQ.x, base.position.z + h.position.z + Math.cos(y) * r - G.taleQ.z) : 9;
    if (d < 4.5) flash(_p.set(base.position.x + h.position.x + sin(y) * (r - 2.5), DECK + 2.2, base.position.z + h.position.z + Math.cos(y) * (r - 2.5)), 0xd8e6ff, 1.5 * (1 - d / 4.5) ** 2);
  });
  arm.rotation.x += (arm.userData.to - arm.rotation.x) * Math.min(1, dt * 16);
  LU.uKL.value[3].w = arm.userData.to ? 0.8 : 2.6; // 전기가 흐르면 붉은 등이 세진다
  lamp3.material.emissiveIntensity = arm.userData.to ? 2.2 : 6;
}

export const loadShip = () =>
  (job ??= (async () => {
    try {
      const P = await loadProps(), // 거리 물건의 셰이더(녹, 젖은 쇠, 밤에 빛나는 유리)를 함께 쓴다
        g = P && (await new GLTFLoader().parseAsync(await bytes('ship'), '')),
        geo = {};
      if (!g) return;
      let mat;
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const p = o.geometry.attributes.position,
          a = new Float32Array(p.count * 3); // 셰이더의 얼룩이 m 단위 좌표를 쓰므로 정수 좌표를 푼다
        for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) a[i * 3 + k] = p.getComponent(i, k) * o.scale.x;
        o.geometry.setAttribute('position', new THREE.BufferAttribute(a, 3));
        geo[o.name] = o.geometry;
        mat = o.material;
      });
      mat.metalnessMap = mat.aoMap = null;
      mat.metalness = mat.roughness = 1;
      for (const k of ['map', 'normalMap', 'roughnessMap']) mat[k].anisotropy = Math.min(8, renderer.capabilities?.getMaxAnisotropy?.() || 1);
      mat.onBeforeCompile = (s, r) => {
        P.mat.onBeforeCompile(s, r);
        Object.assign(s.uniforms, LU);
        s.fragmentShader = 'uniform vec4 uKL[5],uKS[4];uniform vec3 uKC[5];vec3 kLit(vec3 l,vec3 n,vec3 v,vec3 kd,vec3 kf,float kp){return max(dot(n,l),0.)*(kd+kf*pow(max(dot(n,normalize(l+v)),1e-4),kp)*(kp+8.)*.04);}\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + LIGHT);
      };
      mat.customProgramCacheKey = () => 'ship' + P.mat.customProgramCacheKey();
      const set = () => {
        mat.defines = { ...P.mat.defines, NIGHT: 0 }; // 바다 위에는 가로등과 골목 등이 없다
        mat.needsUpdate = true;
      };
      set();
      onGfx(set);
      // 빛나는 곳은 유리 바로 바깥의 얇은 껍데기다(storyProps.js 와 같은 방식)
      const shell = (k) => {
          const m = new THREE.MeshStandardMaterial({ color: 0, roughness: 0.35, emissive: '#fff', emissiveMap: mat.map, emissiveIntensity: k });
          m.onBeforeCompile = (s) => (s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat fc=saturate(dot(normal,normalize(vViewPosition)));totalEmissiveRadiance*=.25+1.2*fc*fc;'));
          m.customProgramCacheKey = () => 'shiplit';
          return m;
        },
        lit = { kbulb: shell(3.2), kbox: shell(2.2), khead: shell(9) },
        solid = (o) => ((o.castShadow = o.receiveShadow = true), o),
        put = (n, L, m = mat) => {
          const o = new THREE.InstancedMesh(geo[n], m, L.length);
          L.forEach(([x, y, z, ry = 0, sx = 1], i) => o.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, ry), _s.set(sx, 1, 1))));
          return m === mat ? solid(o) : o;
        };
      root = new THREE.Group();
      const L = lay();
      for (const n in L) root.add(put(n, L[n]));
      root.add(put('kbulb_glow', L.kbulb, lit.kbulb));
      // 차단기 기둥과 칼날 손잡이
      const box = new THREE.Group();
      box.position.set(BOX[0], BOX[1], BOX[2]);
      box.rotation.y = BOX[3];
      arm = solid(new THREE.Mesh(geo.klever, mat));
      arm.position.set(-0.1, 1.18, 0.118);
      arm.rotation.x = arm.userData.to = 1.05;
      box.add(solid(new THREE.Mesh(geo.kbox, mat)), (lamp3 = new THREE.Mesh(geo.kbox_glow, lit.kbox)), arm);
      root.add(box);
      LAMPS[3].splice(0, 3, BOX[0], 1.9, BOX[2]);
      LAMPS.forEach(([x, y, z, k], i) => LU.uKL.value[i].set(SHIP.x + x, DECK + y, SHIP.z + z, k));
      // 탐조등: 머리와 안개 속의 빛다발
      const ray = new THREE.CylinderGeometry(4.7, 0.28, 34, 28, 1, true).rotateX(R2).translate(0, 0, 17.27),
        rayM = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          vertexShader: 'varying vec3 vN,vV;varying float vZ;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalMatrix*normal;vV=-mv.xyz;vZ=position.z;gl_Position=projectionMatrix*mv;}',
          fragmentShader: 'varying vec3 vN,vV;varying float vZ;void main(){float f=abs(dot(normalize(vN),normalize(vV)));gl_FragColor=vec4(vec3(.7,.83,1.)*pow(f,2.4)*exp(-vZ*.07)*.2,1.);}',
        });
      heads = HEADS.map(([x, y, z]) => {
        const h = new THREE.Group(),
          b = new THREE.Mesh(ray, rayM);
        h.position.set(x, y, z);
        b.rotation.x = TILT;
        h.add(solid(new THREE.Mesh(geo.khead, mat)), new THREE.Mesh(geo.khead_glow, lit.khead), b);
        root.add(h);
        return h;
      });
      // 안개 너머의 도시(서쪽): 낮게 깔린 불빛과 하늘에 번진 빛. 진짜 도시는 안개에 가려 보이지 않는다
      const n = 240,
        fp = new Float32Array(n * 3),
        fc = new Float32Array(n * 3),
        far = new THREE.BufferGeometry();
      for (let i = 0; i < n; i++) {
        const az = (rnd(i) - 0.5) * 2.1,
          d = 620 + rnd(i + 0.3) * 150,
          r = rnd(i + 0.9),
          b = 0.35 + 0.65 * rnd(i + 1.3);
        fp.set([-Math.cos(az) * d, SEA - DECK + 1 + rnd(i + 0.6) ** 2.5 * 70, sin(az) * d], i * 3);
        fc.set((r < 0.62 ? [1, 0.78, 0.5] : r < 0.86 ? [0.8, 0.9, 1] : [1, 0.25, 0.18]).map((v) => v * b), i * 3);
      }
      far.setAttribute('position', new THREE.BufferAttribute(fp, 3));
      far.setAttribute('color', new THREE.BufferAttribute(fc, 3));
      root.add(
        new THREE.Points(far, new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.5, fog: false, depthWrite: false, blending: THREE.AdditiveBlending })),
        new THREE.Mesh(
          new THREE.PlaneGeometry(1500, 120).rotateY(R2).translate(-700, SEA - DECK + 56, 0),
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
            fragmentShader: 'varying vec2 vU;void main(){float a=pow(max(1.-vU.y,0.),2.6)*smoothstep(0.,.25,vU.x)*smoothstep(1.,.75,vU.x);gl_FragColor=vec4(vec3(1.,.56,.3)*a*.1,1.);}',
          }),
        ),
      );
      await warm(root);
    } catch (e) {
      root = null;
      console.warn('감옥선을 읽지 못해 빈 바다에서 찍습니다', e.message);
    }
  })());

// 무대를 켜고 끈다. 다 읽기 전이면 아무 일도 하지 않는다
export function ship(on) {
  if (!root || on === !!root.parent) return;
  if (on) (t0 = G.clock), (arm.userData.to = 1.05), base.add(root);
  else base.remove(root);
  shade.visible = windows.visible = beacon.visible = !on;
}
export const shipOn = () => !!root?.parent; // 점검용
// 차단기의 칼날 손잡이: on 이면 세워서 잇는다
export const lever = (on) => arm && (arm.userData.to = on ? 0 : 1.05);
