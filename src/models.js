// 스킨 메시 캐릭터: Blender 로 만든 GLB 를 읽어 게임 관절에 연결한다. 만드는 법은 tools/char/README.md
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { G, Q, S as ME, V, cam, clamp, damp, lerp, sin } from './core.js';
import { camera, renderer } from './view.js';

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
    try {
      M[i] = prepare(await new GLTFLoader().parseAsync(await bytes(FILES[i]), ''));
      G.onModel?.(i); // 기다리는 동안 예전 모델로 서 있던 영웅을 바꾼다
    } catch (e) {
      console.warn('모델을 읽지 못해 예전 모델을 씁니다', FILES[i], e.message);
    }
  })());
// 고른 영웅은 바로, 나머지는 시작한 뒤 하나씩 읽는다
export const loadRest = async () => {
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
  return { root, clips: g.animations };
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
  const mixer = new THREE.AnimationMixer(body),
    clip = Object.fromEntries(src.clips.map((c) => [c.name, mixer.clipAction(c)]));
  let face = '',
    lamp = 0,
    lampV = 0;
  mixer.update(Math.random() * 5);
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
    const S = R.S;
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
    const hurt = S.hp / (S.hpMax || 1) < 0.3 || S.gasp > 0 || S.down > 0 || S.flin > 0, // 방금 맞았거나 크게 다쳤다
      want = hurt ? 'face_hurt' : S.atk || S.cast || S.fight ? 'face_fight' : S.rope?.on || S.boost || S.charge > 0 ? 'face_strain' : 'face_idle';
    if (want !== face && clip[want]) {
      clip[want].reset().play();
      if (clip[face]) clip[want].crossFadeFrom(clip[face], 0.25, false);
      face = want;
    }
    const fp = R === G.spy || (mine && cam.fp && !cam.dist && ME.mode === 'play'), // G.spy: 관전 중 눈높이로 보는 사람
      d = camera.position.distanceTo(root.position) / Math.max(1, root.scale.x * 0.8), // 큰 빌런은 멀리서도 자세한 모델로
      near = fp || d < (mesh.far.visible ? 13 : 15);
    if (near) mixer.update(dt);
    for (const n in mesh) {
      const o = mesh[n],
        f = n === 'far' || n === 'headfar';
      o.visible = f ? !near : near && !(fp && n === 'hair');
      if (!f) o.material = fp && (FACE.test(n) || (R.bare && n !== 'arms')) ? GHOST : o.userData.mat; // R.bare: 구르거나 쓰러질 때는 팔만
    }
    if (mesh.hair && d > 8) mesh.hair.visible = false;
  }
  return { root, J, cur, fingers, head: J.head, neck: J.neck, wings: [B.wingL, B.wingR].filter(Boolean), tails, dmg, drive, mats: [...mats.values()] };
}
const _e = new THREE.Euler();
