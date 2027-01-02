// 날아다니는 영웅(카르돈): 추진 비행, 기관포, 유도탄. 피해는 쏜 사람의 화면만 계산하고 다른 화면에는 모습만 그린다
import * as THREE from 'three';
import { G, HH, S, SH, UP, V, cam, clamp, cos, damp, keys, sin } from './core.js';
import { D } from './stats.js';
import { K, after, burst, emit, fire, flash, line, mark, ring, rv, smokeUp, spark, star } from './fx.js';
import { shock } from './impact.js';
import { sfx } from './audio.js';
import { attack, busy, full } from './combat.js';
import { alive, foes, nearestFoe, strike, wound } from './foes.js';
import { camera, scene } from './view.js';
import { join } from './geo.js';
import { land } from './city.js';
import { cast } from './rays.js';
import { msg } from './hud.js';

const CRUISE = 23,
  BOOST = 54,
  CEIL = 230, // 가장 높은 건물보다 조금 위
  RATE = 0.085, // 한 발 간격(초)
  RANGE = 95,
  RELOAD = 6, // 유도탄 재장전(초)
  VOLLEY = 6,
  BURN = 20, // 떠 있을 수 있는 시간(초)
  REST = 5, // 가득 찬 열이 땅에서 다 식는 시간
  OUT = 10, // 과열되면 날 수 없는 시간
  // 뼈 기준 자리: 총구, 발사대, 분사구
  GUN = V(-0.078, -0.348, 0.01),
  POD = V(0.192, 0.149, 0.057),
  JETS = [
    ['chest', 0.18, -0.072, -0.289, 1],
    ['chest', -0.18, -0.072, -0.289, 1],
    ['knL', 0.007, -SH - 0.03, -0.1, 0.55], // 발목이 아니라 정강이를 따라 뿜는다
    ['knR', -0.007, -SH - 0.03, -0.1, 0.55],
  ];
const _a = V(),
  _b = V(),
  _d = V(),
  _w = V();
Object.assign(S, { fly: false, trig: false, gun: 0, gunT: 0, ap: 0, mcd: 0, mslN: 0, heat: 0, hot: 0, heatT: 0 });

/* ───── 비행 ───── */
// 보는 쪽으로 난다. 시선이 거의 수평이면 높이를 지킨다. 스페이스 상승, C 하강
export function flyStep(dt) {
  const v = S.v,
    W = S.wish,
    top = S.boost ? BOOST * (S.over > 0 ? 1.2 : 1) : CRUISE * (S.buff?.haste || 1),
    s = sin(cam.yaw),
    c = cos(cam.yaw),
    f = W.x * s + W.z * c,
    e = cam.pitch - 0.12,
    pit = clamp(Math.sign(e) * Math.max(0, Math.abs(e) - 0.1) * 1.15, -1.2, 1.2),
    up = (keys.Space ? 1 : 0) - (keys.KeyC ? 1 : 0),
    idle = !W.lengthSq() && !up;
  _w.set(W.x - s * f + s * cos(pit) * f, -sin(pit) * f, W.z - c * f + c * cos(pit) * f).multiplyScalar(top);
  _w.y += up * 15 + (idle ? sin(G.clock * 1.9) * 0.35 : 0);
  _w.clampLength(0, top);
  if (S.p.y > CEIL) _w.y = Math.min(_w.y, CEIL - S.p.y);
  const k = S.boost ? 2.8 : idle ? 1.7 : 2.1;
  v.set(damp(v.x, _w.x, k, dt), damp(v.y, _w.y, k + 0.6, dt), damp(v.z, _w.z, k, dt));
}

// 떠 있는 동안 열이 차고 내려서야 식는다. 가득 차면 추진기가 꺼지고, S.hot 초 동안 날 수 없다
export function heatStep(dt) {
  if (S.hot > 0) {
    S.hot = Math.max(0, S.hot - dt);
    S.heat = S.hot / OUT;
    if (S.hot) return;
    msg('추진기가 다시 켜집니다');
    sfx('ignite', null, 0.6, 1.3);
  } else if (S.fly) {
    S.heat += dt / BURN;
    S.heatT = Math.min(S.heatT, 0) - dt;
    // 75%부터 점점 잦게 울린다
    if (S.heat > 0.75 && S.heatT < (S.heat - 1) * 2.4 - 0.2) {
      S.heatT = 0;
      sfx('click', null, 1.8, 1.7);
    }
    if (S.heat < 1) return;
    S.hot = OUT;
    S.fly = S.boost = false;
    msg(`엔진 과열! ${OUT}초 동안 날 수 없습니다`);
    sfx('snapoff');
  } else if (!S.ground) S.heatT = 0;
  else if ((S.heatT = Math.max(0, S.heatT) + dt) > 0.5) S.heat = Math.max(0, S.heat - dt / REST); // 내려서서 잠깐 뒤부터 식는다
}

/* ───── 기관포 ───── */
const ready = () =>
  G.me.ch.fly && !S.ride && S.mode === 'play' && G.mode !== 'tag' && !G.panel && (S.swing || S.fight) && !busy() && !S.cast && !S.tug && !S.bound && !S.slam && !(S.sink > 0) && !(S.roll > 0);
// 화면 한가운데로 나가는 선. t0 는 카메라에서 몸까지의 거리라 그 앞의 것은 맞지 않는다
function sight() {
  camera.getWorldDirection(_d);
  const o = camera.position,
    t0 = Math.max(0, _a.copy(S.p).sub(o).dot(_d));
  let far = t0 + RANGE;
  if (_d.y < 0 && land(o.x, o.z)) far = Math.min(far, -o.y / _d.y);
  return { o, d: _d, t0, far: cast(o, _d, far) };
}
const body = (f) => _b.set(f.p.x, f.p.y + (f.big ? f.tall * 0.55 : 1.05), f.p.z);
function shootOne() {
  const { o, d, t0, far } = sight();
  d.x += rv() * 0.007;
  d.y += rv() * 0.007;
  d.z += rv() * 0.007;
  let t = far,
    hit = null;
  for (const f of G.boss ? [...foes, ...G.marks] : foes) {
    if (!alive(f)) continue;
    const l = _a.set(f.p.x - o.x, 0, f.p.z - o.z).dot(_w.set(d.x, 0, d.z)) / (d.x * d.x + d.z * d.z || 1e-6);
    if (l < t0 - 0.5 || l > t + 1.5) continue;
    const y = o.y + d.y * l,
      dy = y - clamp(y, f.p.y + 0.2, f.p.y + (f.big ? f.tall : 1.75));
    // 멀수록 판정을 넉넉하게 준다
    if (Math.hypot(o.x + d.x * l - f.p.x, dy, o.z + d.z * l - f.p.z) > 0.5 + (f.rad || 0) + (l - t0) * 0.014) continue;
    t = l;
    hit = f;
  }
  const end = V().copy(o).addScaledVector(d, t);
  if (hit) {
    const k = D.dmg * 0.17 * (1 - 0.5 * clamp((t - t0 - 30) / 65, 0, 1));
    wound(hit, k * (0.9 + Math.random() * 0.2), d.x * 0.7, 0.2, d.z * 0.7, 0, 0.12, 2);
  }
  gunFx(G.me, end, hit ? 1 : t >= t0 + RANGE - 0.1 ? 0 : 2);
  G.shake = Math.max(G.shake, 0.16);
}
// kind: 0 허공, 1 몸, 2 벽이나 바닥
function gunFx(R, end, kind) {
  sfx('gun', R.S.p, R === G.me ? 1 : 0.8);
  const m = R.J.elR.localToWorld(V().copy(GUN)),
    n = V().subVectors(m, end).normalize();
  const far = m.distanceTo(end);
  m.addScaledVector(R.S.v, 0.02); // 빛이 남아 있는 동안 몸이 앞서 가는 만큼
  star(m, 0.34 + Math.random() * 0.16, 0xffc070, 0.05);
  flash(m, 0xffb060, 0.3);
  line(V().copy(m).addScaledVector(n, -Math.min(0.8, far * 0.3)), end, 0.05, 0xffd9a0, 0.05, 0, 0.85);
  R.shots = (R.shots || 0) + 1;
  if (R.shots % 2) emit(m, _w.set(cos(R.S.yaw) * -2.4 + rv() * 0.4 + R.S.v.x, 2 + Math.random(), sin(R.S.yaw) * 2.4 + rv() * 0.4 + R.S.v.z), { k: K.shard, c: 0xd9a24a, size: 0.05, life: 0.7, g: 14, drag: 0.4, a: 1 }); // 탄피
  if (R.shots % 5 === 0) emit(m, _w.copy(R.S.v).multiplyScalar(0.7).setY(R.S.v.y * 0.7 + 0.6), { k: K.smoke, c: 0x8a8d92, size: 0.12, life: 0.45, grow: 1.5, drag: 1.5, a: 0.22 });
  if (!kind) return;
  spark(end, kind > 1 ? 4 : 6, 4, _w.copy(n).multiplyScalar(14), 0xffc27a);
  if (kind > 1 && R.shots % 2) emit(end, _w.copy(n).multiplyScalar(1.4), { k: K.smoke, c: 0x9a9094, size: 0.2, life: 0.5, grow: 1.8, drag: 2, a: 0.35 });
}

/* ───── 유도탄 ───── */
const MN = 40,
  msl = []; // { R, p, v, t, foe, at, dmg }
let mM;
export function initFlyer() {
  // 뭉툭한 탄두, 몸통, 꼬리 날개 넷
  const fin = (a) => new THREE.BoxGeometry(0.006, 0.09, 0.1).translate(0, 0.05, -0.12).rotateZ(a),
    P = [[0, 0.19], [0.022, 0.17], [0.034, 0.11], [0.034, -0.13], [0.024, -0.17], [0, -0.165]].reverse(),
    g = join(new THREE.LatheGeometry(P.map((p) => new THREE.Vector2(...p)), 10).rotateX(Math.PI / 2), [0, 1, 2, 3].map((i) => fin((i * Math.PI) / 2)));
  mM = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0x6d685c, roughness: 0.5, metalness: 0.7, emissive: 0x1c130c }), MN);
  mM.frustumCulled = false;
  mM.count = 0;
  scene.add(mM);
}
export function volley() {
  if (!ready() || full()) return;
  if (S.mcd > 0) return msg(`유도탄 장전 중 ${Math.ceil(S.mcd)}초`);
  S.mcd = RELOAD * D.cdr;
  S.mslN = (S.mslN + 1) % 1e6;
  S.face = cam.yaw;
  S.gun = Math.max(S.gun, 0.3);
  const { o, d, far } = sight();
  launch(G.me, d.clone(), V().copy(o).addScaledVector(d, far), D.dmg * D.skill * 0.5);
}
// 보는 쪽에 가까운 적부터 나눠 겨눈다. 적이 없으면 보는 곳으로 간다
function launch(R, d, at, dmg) {
  const L = [];
  for (const f of G.boss ? [...foes, ...G.marks] : foes) {
    if (!alive(f)) continue;
    const l = body(f).sub(R.S.p).length(),
      a = _b.dot(d) / (l || 1);
    if (l < 85 && a > 0.72) L.push([a - l * 0.002, f]);
  }
  L.sort((a, b) => b[0] - a[0]);
  for (let i = 0; i < VOLLEY; i++)
    after(i * 0.075, () => {
      if (msl.length >= MN) return;
      const p = (R.J.clL || R.J.chest).localToWorld(V().copy(POD)),
        side = (i % 2 ? 1 : -1) * (2 + Math.random() * 3);
      msl.push({ R, p, v: V(d.x * 9 + cos(R.S.yaw) * side, 8 + Math.random() * 4, d.z * 9 - sin(R.S.yaw) * side).addScaledVector(R.S.v, 0.8), t: 0, foe: L.length ? L[i % L.length][1] : null, at: V(at.x + rv() * 2, at.y, at.z + rv() * 2), dmg });
      star(p, 0.7, 0xffb060, 0.1);
      smokeUp(p, 2, 0xb9bcc2, 0.35);
      sfx('missile', p);
      if (R === G.me) G.shake = Math.max(G.shake, 0.25);
    });
}
function boom(m) {
  const p = m.p;
  star(p, 1.7, 0xffc27a, 0.14);
  flash(p, 0xff9a4a, 1.2);
  fire(p, 7, 3.4, 0.7, 2.6);
  smokeUp(p, 3, 0x3a3634, 0.8);
  burst(p, 8, { k: K.shard, c: 0x6a625c, sp: 9, size: 0.1, life: 0.8, g: 14, a: 1 });
  ring(p, UP, 2.6, 0.3, 0xffb060);
  if (p.y < 0.6) mark(_a.copy(p).setY(0.05), 1.5, 0xff7a2a);
  const near = clamp(1 - p.distanceTo(S.p) / 80, 0, 1);
  G.shake = Math.max(G.shake, near * 0.45);
  sfx('boom', p, 0.9);
  if (!m.dmg) return;
  shock(p, UP, 0.4);
  strike(p, UP, 3, 7, m.dmg, { kb: 6, up: 4, down: 1, stun: 0.5 });
}
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  Z = V(0, 0, 1);
function missiles(dt) {
  for (let i = msl.length; i--; ) {
    const m = msl[i];
    m.t += dt;
    if (m.foe && alive(m.foe)) m.at.copy(body(m.foe));
    _a.copy(m.at).sub(m.p);
    const l = _a.length(),
      go = Math.min(64, 16 + m.t * 62);
    m.v.lerp(_a.multiplyScalar(go / (l || 1)), 1 - Math.exp(-(0.8 + m.t * 9) * dt));
    const step = m.v.length() * dt;
    _d.copy(m.v).normalize();
    const wall = m.t > 0.12 && cast(m.p, _d, step + 0.1) < step;
    if (l < Math.max(1, step) || wall || m.p.y + m.v.y * dt < 0.05 || m.t > 4) {
      if (l < step) m.p.copy(m.at);
      msl.splice(i, 1);
      boom(m);
      continue;
    }
    m.p.addScaledVector(m.v, dt);
    if (camera.position.distanceTo(m.p) < 1.8) continue;
    emit(_a.copy(m.p).addScaledVector(_d, -0.2), _w.set(rv() * 0.3, 0.3, rv() * 0.3), { k: K.smoke, c: 0xa9a6a4, size: 0.2, life: 0.75, grow: 1.6, drag: 1, a: 0.34 });
    emit(_a, _w.copy(m.v).multiplyScalar(0.75), { k: K.flame, x: _d.clone().negate(), c: 0xff8a3a, size: 0.16, life: 0.1, drag: 0, a: 0.9 });
  }
  mM.count = msl.length;
  // 눈앞을 지나는 탄은 1인칭 화면을 가리므로 멀어지면서 커진다
  msl.forEach((m, i) => mM.setMatrixAt(i, _m.compose(m.p, _q.setFromUnitVectors(Z, _d.copy(m.v).normalize()), _w.setScalar(clamp((camera.position.distanceTo(m.p) - 1.5) / 2, 0, 1)))));
  mM.instanceMatrix.needsUpdate = true;
}
export const clearFlyer = () => {
  msl.length = 0;
  S.trig = false;
  S.gun = 0;
};

/* ───── 매 프레임 ───── */
export function updateFlyer(dt) {
  S.ap = cam.pitch;
  S.gun = Math.max(0, S.gun - dt);
  S.mcd = Math.max(0, S.mcd - dt);
  if (S.trig && ready() && !S.hold) {
    // 바로 앞의 적은 주먹으로 친다
    if (S.fight && (S.atk || nearestFoe(S.p, _a.set(sin(cam.yaw), 0, cos(cam.yaw)), 2.7, 0.3))) attack();
    else if (S.energy < 2) {
      S.trig = false;
      msg('기력이 모자랍니다');
      sfx('deny');
    } else {
      S.gun = 0.22;
      S.face = cam.yaw;
      for (S.gunT -= dt; S.gunT <= 0; S.gunT += RATE) {
        shootOne();
        S.energy = Math.max(0, S.energy - 1.5);
      }
    }
  } else S.gunT = 0;
  missiles(dt);
}
// 분사 불꽃. 몸에 붙은 원뿔이라 뒤로 흘러 화면을 가리지 않는다
const jetU = { t: { value: 0 } },
  jetG = new THREE.CylinderGeometry(1, 1, 1, 14, 10, true).translate(0, -0.5, 0),
  jetMat = () =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { t: jetU.t, k: { value: 0 }, c: { value: new THREE.Color(0x35e6c4) } },
      vertexShader: `varying float y;varying float f;uniform float t,k;
void main(){y=-position.y;float w=mix(1.,.12,smoothstep(.1,1.,y))*(1.+.35*sin(min(1.,y*6.)*3.1416)*k)*(1.+.08*sin(y*22.-t*60.));vec3 p=vec3(position.x*w,position.y,position.z*w);
vec4 m=modelViewMatrix*vec4(p,1.);vec3 n=normalize(normalMatrix*vec3(position.x,.0,position.z));f=abs(dot(n,normalize(-m.xyz)));gl_Position=projectionMatrix*m;}`,
      // 도형 가장자리의 화소는 보간값이 범위를 조금 벗어난다. 음수를 거듭제곱하면 그 화소가 검은 점이 되어 불꽃 둘레에 줄지어 박혔다
      fragmentShader: `varying float y;varying float f;uniform float t,k;uniform vec3 c;
void main(){float d=.72+.28*sin(y*26.-t*70.)*(1.-y),a=pow(max(0.,f),1.6)*pow(max(0.,1.-y),1.5)*d*(.85+.15*sin(t*83.));
vec3 o=mix(c*1.6,vec3(1.,1.,.96)*2.6,smoothstep(.45,1.1,a*(1.5-y)));gl_FragColor=vec4(o*a*min(1.,k*2.5),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    });
// 모든 화면에서 영웅마다: 분사 불꽃과 다른 참가자의 사격
export function flyerFx(R, dt) {
  const s = R.S;
  if (R === G.me) jetU.t.value = (jetU.t.value + dt) % 600;
  if (!R.jets) {
    const m = jetMat();
    R.jetK = 0;
    R.jets = JETS.map(([n, x, y, z, w]) => {
      const o = new THREE.Mesh(jetG, m);
      o.position.set(x, y, z);
      o.rotation.x = n === 'chest' ? 0.3 : 0.2;
      o.userData.w = w;
      o.frustumCulled = false;
      o.renderOrder = 4;
      R.J[n].add(o);
      return o;
    });
  }
  const sp = s.v.length(),
    want = !s.fly ? (s.jc > 0.1 && s.ground ? 0.25 * s.jc : 0) : s.boost ? 1 : s.brake > 0 ? 0.4 + Math.min(0.6, sp * 0.06) : 0.38 + Math.min(0.3, sp * 0.012) + (s.v.y > 4 ? 0.12 : 0);
  if (want > 0.3 && R.jetK < 0.05 && dt > 0) {
    // 점화
    const f = V(s.p.x, s.p.y - HH + 0.1, s.p.z);
    flash(s.p, 0x35e6c4, 0.45);
    ring(f, UP, 1.8, 0.3, 0x9ff2e2);
    smokeUp(f, 5, 0xb9bcc2, 0.5);
    sfx('ignite', f);
  }
  R.jetK = s.hot > OUT - 0.6 ? (Math.random() < 0.4 ? 0.6 : 0.08) : damp(R.jetK, want, want > R.jetK ? 9 : 6, dt); // 과열되면 푸덕이다 꺼진다
  // 과열: 흰 김이 터져 나오고 검은 연기가 이어진다
  if (s.hot > 0 && dt > 0) {
    const first = !R.hot;
    for (const o of R.jets.slice(0, 2)) {
      o.getWorldPosition(_a);
      if (first) burst(_a, 14, { k: K.shard, c: 0xffa040, sp: 7, size: 0.05, life: 0.6, g: 12, add: 1 });
      // 몸을 거의 따라와야 떨어지는 동안에도 보이고 화면을 가리지 않는다
      for (let n = first ? 5 : Math.random() < dt * (s.hot > OUT - 3 ? 34 : 9) ? 1 : 0; n--; )
        emit(_a, _w.copy(s.v).multiplyScalar(0.88).add(_d.set(rv() * 0.7, 1.3 + Math.random(), rv() * 0.7)), { k: K.smoke, c: first || Math.random() < 0.3 ? 0xd4dade : 0x24211f, size: 0.16, life: 0.8, grow: 2, drag: 0.3, a: first ? 0.35 : 0.5 });
    }
    if (first) sfx('gust', s.p, 0.8, 1.4);
  }
  R.hot = s.hot > 0;
  // 쏘는 동안 총열이 돌고, 놓으면 천천히 멎는다
  if (R.barrel === undefined) R.barrel = R.root.getObjectByName('spinA') || null;
  R.spin = damp(R.spin || 0, s.gun > 0 ? 34 : 0, s.gun > 0 ? 14 : 2.2, dt);
  if (R.spin > 0.1) R.barrel?.rotateZ(R.spin * dt);
  for (const o of R.jets) {
    o.visible = R.jetK > 0.03;
    const w = o.userData.w;
    o.scale.set(0.075 * w * (0.7 + R.jetK * 0.6), (0.25 + R.jetK * 1.5) * w, 0.075 * w * (0.7 + R.jetK * 0.6));
    o.material.uniforms.k.value = R.jetK;
  }
  if (R !== G.me && s.boost && s.fly && Math.random() < dt * 26) {
    // 내 연기는 카메라 앞을 가리므로 다른 사람의 것만 그린다
    R.J.chest.localToWorld(_a.set(Math.random() < 0.5 ? 0.17 : -0.17, -0.5, -0.4));
    emit(_a, _w.copy(s.v).multiplyScalar(0.55), { k: K.smoke, c: 0xaeb4ba, size: 0.2, life: 0.35, grow: 2, drag: 1, a: 0.18 });
  }
  if (R === G.me) return;
  if (s.gun > 0) {
    s.gun -= dt;
    for (R.gunT = (R.gunT || 0) - dt; R.gunT <= 0; R.gunT += RATE) {
      const d = V(sin(s.yaw) * cos(s.ap), -sin(s.ap), cos(s.yaw) * cos(s.ap)),
        far = cast(s.p, d, d.y < 0 ? Math.min(RANGE, s.p.y / -d.y) : RANGE);
      gunFx(R, V().copy(s.p).addScaledVector(d, far), far < RANGE - 0.1 ? 2 : 0);
    }
  }
  if (s.mslN !== R.mslN) {
    const d = V(sin(s.yaw) * cos(s.ap || 0), -sin(s.ap || 0), cos(s.yaw) * cos(s.ap || 0));
    if (R.mslN !== undefined) launch(R, d, V().copy(s.p).addScaledVector(d, 45), 0);
    R.mslN = s.mslN;
  }
}
