// 탈것: 거리에 세워진 오토바이와 달리는 차의 지붕.
// S.ride = null | { i 오토바이 번호, t 탄 뒤 초, lean 기울기(왼쪽 양수), pit 앞이 들린 각, st 손잡이 -1~1, sk 미끄러짐 0~1 }. 다른 참가자의 상태에도 같은 모양으로 채운다(net.js).
// S.p 는 걸을 때처럼 '바닥 + HH' 다. 앉은 높이는 자세(rideSeat)에서만 만들므로 충돌과 통신이 그대로 맞는다
import * as THREE from 'three';
import { DT, FOOT, G, HH, PI, Q, S, SH, TH, V, cam, clamp, cos, damp, keys, lerp, sin, wrap } from './core.js';
import { BASES, PITCH, SEA, land, near, solid } from './city.js';
import { BRIDGES, N, drivable } from './land.js';
import { D } from './stats.js';
import { armIK, pair, set } from './motion.js';
import { spring } from './poseMove.js';
import { busy, hurt } from './combat.js';
import { strike } from './foes.js';
import { cars } from './cars.js';
import { collide, newTrick, releaseAll } from './moves.js';
import { dust, emit, rv, spark, splash, spray } from './fx.js';
import { sfx } from './audio.js';
import { msg } from './hud.js';
import { keyName } from './input.js';
import { net } from './net.js';
import { floorBelow } from './rays.js';
import { T as WX, night } from './time.js';
import { scene } from './view.js';
import { acc } from './loop.js';
import { Slots } from './pool.js';
import { cbox, finish, surf } from './surface.js';
import { join } from './geo.js';
import { fleet, glowMat, shades } from './vehicle.js';

const TOP = 30, // 최고 속도(m/s). 달아나는 차는 17
  FAST = 42, // 기력을 쓸 때
  SEAT = -0.28, // 앉는 자리(앞뒤)
  HIP = 0.8, // 앉았을 때 골반 높이
  AXLE = [0.82, -0.76], // 앞뒤 바퀴 축
  RAD = 0.34,
  GRIP = [0.34, 1.13, 0.26], // 손잡이. 앞 포크와 함께 돈다
  STEER = [0, 0.95, 0.42], // 손잡이가 도는 축
  RAKE = 0.5, // 앞 포크가 누운 각
  PEG = [0.25, 0.31, 0.3];
export const bikes = [];
const _a = V(),
  _b = V(),
  _c = V(),
  _f = V(),
  _p = V(),
  _q = Q(),
  _q2 = Q(),
  _m = new THREE.Matrix4(),
  _w = new THREE.Matrix4(),
  X1 = V(1, 0, 0),
  Z1 = V(0, 0, 1),
  ONE = V(1, 1, 1),
  FRAME = new THREE.Matrix4(); // 지금 그리는 오토바이의 자리
const _dim = new THREE.Color(0.22, 0.22, 0.22), // 꺼진 등
  _lit = new THREE.Color(1.6, 1.6, 1.6);
let body, fork, wheel, head, tail, stand, under, beam, pool, skids, skidN = 0;

/* ───── 세워 둔 자리 ─────
   표에서 정해지므로 모든 참가자가 같은 번호를 쓴다: 기지 앞, 다리 어귀, 큰길 */
function layout() {
  const put = (x, z, yaw, y = 0) => {
    if (land(x, z) !== 1 || near(x, z, x, z).some((b) => x > b.x0 - 0.6 && x < b.x1 + 0.6 && z > b.z0 - 0.6 && z < b.z1 + 0.6 && b.y1 > 0.3)) return;
    bikes.push({ i: bikes.length, home: { x, y, z, yaw }, p: V(x, y, z), v: V(), yaw, by: null, lean: 0, pit: 0, st: 0, roll: 0, spin: 0, sus: { x: 0, v: 0 }, fall: 0, idle: 0, m: new THREE.Matrix4() });
  };
  put(17.8, 8, 0); // 시작 옥상 바로 아래
  for (const b of BASES) put(b.x + 8, b.z + 13, 0, 0.12);
  for (const [ax, k, p, q] of BRIDGES)
    for (const [c, d] of [[p, 1], [q, -1]]) {
      const s = (c - d) * PITCH + d * 9,
        o = (k + 0.5) * PITCH + 4.2 * (ax ? d : -d); // 다리를 건너는 쪽 차로의 갓길
      ax ? put(s, o, (d * PI) / 2) : put(o, s, d > 0 ? 0 : PI);
    }
  for (let i = 4 - N; i < N; i += 6) for (let j = 5 - N; j < N; j += 6) if (drivable(0, (i + 0.5) * PITCH, j * PITCH)) put((i + 0.5) * PITCH - 4.2, j * PITCH + 6, 0);
}
// 뜀틀: 기지 광장마다 하나. 걷는 사람도 오를 수 있게 낮은 계단 여러 칸으로 받친다
const RAMP = { x: -12, z: -12.5, l: 7.5, h: 1.7, w: 2.6, n: 17 };
function ramps() {
  const { x, z, l, h, w, n } = RAMP,
    a = Math.atan(h / l),
    IRON = '#3d3f42',
    g = finish(
      join(
        cbox('#57504a', w, 0.1, l / cos(a), 0.02).rotateX(-a).translate(0, h / 2 - 0.03, l / 2),
        cbox('#b8872e', w, 0.02, 0.22, 0.006).rotateX(-a).translate(0, h, l - 0.14),
        [-1, 1].map((s) => [cbox(IRON, 0.08, 0.16, l / cos(a), 0.02).rotateX(-a).translate((s * w) / 2, h / 2 - 0.05, l / 2), [0.35, 0.68, 0.985].map((k) => cbox(IRON, 0.09, h * k, 0.09, 0.015, (s * (w - 0.1)) / 2, (h * k) / 2 - 0.05, l * k))]),
        cbox(IRON, w, 0.08, 0.08, 0.015, 0, h * 0.4, l * 0.985),
      ),
      { '#57504a': [0.85], '#b8872e': [0.6], [IRON]: [0.55, 1] },
      { cell: 0.08 },
    ),
    m = new THREE.InstancedMesh(g, surf(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 'shop'), BASES.length);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  const s = new Slots(m, true, 160);
  BASES.forEach((b, i) => {
    s.set(i, _m.makeTranslation(b.x + x, 0.12, b.z + z));
    for (let k = 0; k < n; k++) solid(b.x + x, b.z + z + ((k + 0.5) * l) / n, w, l / n, 0.12, (h * (k + 1)) / n);
  });
}
export function initRide() {
  layout();
  ramps();
  const n = bikes.length,
    glow = glowMat(),
    dark = () => _dim;
  body = fleet('bike', n, { size: [0.3, 1, 2], far: 'bike_far', reach: 150 }).slots;
  fork = fleet('bike_fork', n).slots;
  wheel = fleet('bike_wheel', n * 2).slots;
  head = fleet('bike_head', n, { reach: 150, glow, tint: dark }).slots;
  tail = fleet('bike_tail', n, { reach: 150, glow, tint: dark }).slots;
  stand = fleet('bike_stand', n).slots;
  under = shades(n);
  // 전조등: 진짜 조명 대신 더해 그리는 빛줄기와 바닥 빛. 조명을 켜고 끄면 재질을 모두 다시 엮느라 화면이 멈춘다
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0, 0.5);
  beam = new THREE.InstancedMesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      uniforms: { k: { value: 1 } },
      vertexShader: 'varying vec2 u; void main(){ u=vec2(position.x*2.,position.z); gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform float k; varying vec2 u; void main(){ float w=.16+u.y*.84, a=smoothstep(1.,.0,abs(u.x)/w)*smoothstep(0.,.12,u.y)*pow(max(0.,1.-u.y),1.6); gl_FragColor=vec4(vec3(1.,.86,.62)*a*k,1.); }',
    }),
    6,
  );
  beam.frustumCulled = false;
  beam.count = 0;
  skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.17, 1).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0x050506, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 320);
  skids.frustumCulled = false;
  skids.count = 0;
  scene.add(beam, skids);
  bikes.forEach(place);
}

/* ───── 타고 내리기 ─────
   몸의 동작은 R.seat 의 w 가 정한다: 0(땅)에서 1(안장)로 갔다가, 내릴 때 같은 길을 되돌아온다. s.ride 가 생기고 없어진 것만 보므로 남의 화면에서도 똑같이 보인다.
   몸은 오토바이 옆을 지나 뛰어오르고 바깥 다리가 꽁무니를 넘어 발판에 놓인다 */
const shift = V(), // 타고 내리며 S.p 가 한 번에 건너뛴 만큼. 카메라에서 부드럽게 푼다
  lives = (b) => b.by && !(b.on < 0.8), // 앉아서 시동이 걸렸다
  ss = THREE.MathUtils.smoothstep,
  side = (p, b) => (p.x - b.p.x) * cos(b.yaw) - (p.z - b.p.z) * sin(b.yaw); // 오토바이의 왼쪽이면 양수
function climbOn(R, b) {
  const p = R.root.position.clone(),
    l = Math.hypot(p.x - b.p.x, p.z - b.p.z),
    at = (n) => R.J[n].getWorldPosition(V());
  b.lean = b.roll; // 받침대에 기댄 채로 시작해 앉으며 바로 선다
  R.fw = 0; // 땅을 디디던 발은 놓는다(poseMove.js 의 footLock)
  return (R.seat = { i: b.i, w: l > 3 ? 1 : 0, T: 0.3 + 0.05 * l, side: side(p, b) < 0 ? -1 : 1, out: 0.55 + 0.4 * Math.min(1.5, Math.abs((p.x - b.p.x) * sin(b.yaw) + (p.z - b.p.z) * cos(b.yaw))), p, q: R.root.quaternion.clone(), L: at('anL'), R: at('anR'), at: b.p.clone(), yaw: b.yaw });
}
export const canRide = () => S.mode === 'play' && !G.panel && !G.tale && G.mode !== 'tag' && !G.raidP && !busy() && !(S.sink > 0) && !S.bound && !S.tug && !S.hold && !S.cast && !S.rope.on;
export const nearBike = () => {
  let best = null,
    d = 2.4;
  for (const b of bikes) {
    if (b.by || b.wet || Math.abs(b.p.y - (S.p.y - HH)) > 1.6) continue;
    const l = Math.hypot(b.p.x - S.p.x, b.p.z - S.p.z);
    if (l < d) (d = l), (best = b);
  }
  return best;
};
export function mount(b) {
  releaseAll();
  roofOff(false);
  climbOn(G.me, b);
  shift.copy(S.p);
  S.p.set(b.p.x + sin(b.yaw) * SEAT, b.p.y + HH, b.p.z + cos(b.yaw) * SEAT);
  shift.sub(S.p);
  S.prev.copy(S.p);
  S.v.set(0, 0, 0);
  Object.assign(S, { ride: { i: b.i, t: 0, lean: 0, pit: 0, st: 0, sk: 0, hop: -1, rest: 2, cy: cam.yaw, rise: 0, dead: 0, seen: V() }, yaw: b.yaw, jcOn: false, jc: 0, trick: null, queue: null, wall: null, slam: false, atk: null, roll: 0, land: 0, ground: true, air: 0 });
  S.hook.on = false;
  b.by = S;
  try {
    if (!localStorage.heartRide) {
      localStorage.heartRide = 1;
      msg(`${keyName('KeyW')} 가속   ${keyName('KeyS')} 브레이크   ${keyName('ShiftLeft')} 전력   ${keyName('Space')} 앞바퀴 들고 뛰기   ${keyName('KeyF')} 내리기   마우스 버튼 뛰어내려 줄 걸기`);
    }
  } catch {}
}
// how: 0 내리기, 1 뛰어내리기(속도를 그대로 이어 간다), 2 튕겨 나감
export function off(how = 0) {
  const r = S.ride;
  if (!r) return;
  const b = bikes[r.i],
    v = S.v,
    sp = Math.hypot(v.x, v.z);
  S.ride = null;
  adrift(b, S, how === 2);
  if (how === 0 && sp < 7 && S.ground) {
    _a.set(cos(S.yaw), 0, -sin(S.yaw)); // 왼쪽으로 내려선다. 막혀 있으면 오른쪽
    const l = near(S.p.x + _a.x, S.p.z + _a.z, S.p.x, S.p.z).some((q) => S.p.x + _a.x > q.x0 - 0.3 && S.p.x + _a.x < q.x1 + 0.3 && S.p.z + _a.z > q.z0 - 0.3 && S.p.z + _a.z < q.z1 + 0.3 && q.y1 > S.p.y) ? -1 : 1;
    S.p.addScaledVector(_a, 0.75 * l);
    shift.copy(_a).multiplyScalar(-0.75 * l);
    S.prev.copy(S.p);
    v.set(0, 0, 0);
    return;
  }
  S.ground = false;
  S.onBody = 0;
  S.air = 1;
  if (how === 2) {
    v.multiplyScalar(0.45).y = 7;
    S.trick = newTrick('auto');
    S.iv = 0;
    hurt(S.hpMax * 0.05, null);
    G.shake = Math.max(G.shake, 0.8);
  } else v.y = Math.max(v.y, how ? 7 : 4);
}
// 주인을 잃은 오토바이는 제 속도로 굴러가다 선다
function adrift(b, s, crash) {
  b.by = null;
  b.idle = 0;
  b.v.copy(s.v);
  b.yaw = s.yaw;
  b.p.set(s.p.x - sin(s.yaw) * SEAT, s.p.y - HH, s.p.z - cos(s.yaw) * SEAT);
  b.fall = crash ? (Math.random() < 0.5 ? 1 : -1) : 0;
}
// 타고 있거나 탈 수 있을 때만 키를 가로챈다. 참이면 다른 동작으로 넘기지 않는다
export function rideKey(code) {
  const r = S.ride;
  if (!r) {
    const b = code === 'KeyF' && canRide() && S.ground && nearBike();
    if (b) mount(b);
    return !!b;
  }
  if (code === 'KeyF') off();
  else if (code === 'Space') r.hop = S.ground ? 0 : -1;
  else if (code === 'KeyE' || code === 'KeyR') return off(1);
  else return /^(Digit\d|Key[QCXGTZ])$/.test(code);
  return true;
}
export function rideUp(code) {
  const r = S.ride;
  if (code !== 'Space' || !r) return;
  if (r.hop >= 0 && S.ground) {
    S.v.y = 5.2 + 5.5 * Math.min(1, r.hop / 0.6);
    S.ground = false;
    S.air = 0.1;
    sfx('jump');
  }
  r.hop = -1;
}

/* ───── 달리기(120Hz) ───── */
export function rideStep(dt) {
  const r = S.ride,
    v = S.v,
    p = S.p,
    ok = S.mode === 'play' && !G.panel && !(G.me.seat?.w < 1), // 다 앉아야 몬다
    turn = ok ? (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0) : 0,
    gas = ok ? (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) : 0,
    fast = ok && gas > 0 && (keys.ShiftLeft || keys.ShiftRight) && S.energy > (S.boost ? 0 : 12);
  S.wish.set(0, 0, 0); // 턱 넘기와 걸음이 끼어들지 않게
  S.cd = Math.max(0, S.cd - dt);
  S.over = Math.max(0, S.over - dt);
  S.glide = S.fly = S.slide = false;
  S.boost = !!fast;
  S.energy = clamp(S.energy + (fast ? -16 : 9) * dt, 0, 100);
  r.t += dt;
  // 물리 단계가 바꾼 속도: 차나 큰 물건에 부딪혔다
  if (r.t > 0.3 && Math.hypot(r.seen.x - v.x, r.seen.z - v.z) > 9 && r.seen.length() > 12) return off(2);
  let fw = v.x * sin(S.yaw) + v.z * cos(S.yaw);
  r.st = damp(r.st, turn, turn ? 7 : 10, dt);
  let om = 0;
  if (S.ground) {
    const top = fast ? FAST : TOP,
      drift = turn && fw > 9 && (keys.KeyZ || gas < 0);
    r.sk = damp(r.sk, +!!drift, drift ? 7 : 3.5, dt);
    if (keys.KeyZ && ok && !drift) fw -= Math.sign(fw) * Math.min(Math.abs(fw), 20 * dt);
    else if (gas > 0) fw += (fast ? 24 : 16) * (1 - Math.max(0, fw / top) ** 2) * dt;
    else if (gas < 0) fw = Math.max(-4.5, fw - (drift ? 6 : fw > 0 ? 24 : 6) * dt);
    else fw *= 1 - 0.4 * dt;
    if (r.hop >= 0) r.hop += dt;
    om = r.st * Math.sign(fw) * Math.min(Math.abs(fw) / 3, 25 / Math.max(6, Math.abs(fw))) * (1 + 0.75 * r.sk);
    let sd = v.x * cos(S.yaw) - v.z * sin(S.yaw); // 왼쪽으로 흐르는 몫
    S.yaw += om * dt;
    const c = cos(om * dt),
      s = sin(om * dt),
      sp2 = fw * fw + sd * sd;
    [fw, sd] = [fw * c + sd * s, sd * c - fw * s];
    sd = damp(sd, 0, lerp(11, 1.5, r.sk), dt);
    fw = Math.sign(fw) * Math.sqrt(Math.max(0, sp2 * (1 - 0.5 * r.sk * dt) - sd * sd)); // 도는 동안 속력은 거의 잃지 않는다
    v.x = sin(S.yaw) * fw + cos(S.yaw) * sd;
    v.z = cos(S.yaw) * fw - sin(S.yaw) * sd;
    r.pit = damp(r.pit, r.hop > 0.12 ? Math.min(0.62, (r.hop - 0.12) * 1.5) : clamp(r.rise / Math.max(6, fw), -0.4, 0.4) + (gas > 0 && fw < 9 ? 0.07 : 0), r.hop > 0.12 ? 7 : 14, dt);
  } else {
    // 공중: 몸으로 앞뒤를 가누고 살짝 돌린다. 속도는 그대로다
    om = r.st * 0.9;
    S.yaw += om * dt;
    r.hop = -1;
    r.sk = damp(r.sk, 0, 4, dt);
    r.pit = damp(r.pit, clamp(v.y * 0.03, -0.45, 0.45) - gas * 0.35, 3.5, dt);
  }
  v.y -= 22 * dt;
  cam.yaw += om * dt;
  r.cy += om * dt;
  r.lean = damp(r.lean, clamp(Math.atan((om * Math.abs(fw)) / 17), -0.9, 0.9) + (S.ground ? 0 : r.st * 0.3), 7, dt);
  p.addScaledVector(v, dt);
  const was = S.ground,
    y0 = S.prev.y,
    vy = v.y;
  if (!nose(dt)) return;
  _a.copy(v);
  let g = collide();
  const im = Math.hypot(v.x - _a.x, v.z - _a.z) / 1.2; // 벽에 부딪힌 속력
  S.wall = null;
  S.roll = S.land = 0;
  if (im > 2 && !bang(im)) return;
  g ||= S.onBody > 0;
  const up = (p.y - y0) / dt;
  if (g) {
    r.rise = damp(r.rise, clamp(up, -8, 14), 12, dt);
    const h = Math.hypot(v.x, v.z);
    if (!was && vy < -3) {
      sfx('land', null, clamp(-vy * 0.05, 0.2, 1), 0.8);
      if (vy < -9) dust(_c.copy(p).setY(p.y - HH + 0.05), 12, 4, 0.3);
      G.shake = Math.max(G.shake, clamp(-vy * 0.018, 0, 0.5));
    } else if (was && p.y - y0 > 0.115 && p.y - y0 < 0.3 && h > 14) {
      // 턱을 빠르게 넘으면 살짝 뜬다
      v.y = Math.min(3.4, h * 0.11);
      g = false;
    }
    if (!was) bikes[r.i].sus.v -= clamp(-vy * 0.35, 0, 6);
  } else if (was && r.rise > 1.2) {
    v.y = Math.max(v.y, r.rise * 0.95); // 경사 끝에서 그 기울기대로 날아오른다
    r.rise = 0;
  } else r.rise = 0;
  S.ground = g;
  S.air = g ? 0 : S.air + dt;
  if (g) S.jumped = false;
  // 앞길의 적을 들이받는다
  if (fw > 12 && G.clock > (r.hitT || 0)) {
    r.hitT = G.clock + 0.1;
    if (G.clock - (r.once?.t ?? -9) > 1.2) r.once = { t: G.clock };
    if (strike(p, _f.set(sin(S.yaw), 0, cos(S.yaw)), 1.7, 1.6, D.dmg * (0.7 + fw * 0.04), { kb: 6 + fw * 0.3, up: 4, down: 1, once: r.once })) {
      sfx('body');
      G.shake = Math.max(G.shake, 0.35);
    }
  }
  r.seen.copy(v);
}
// 들이받았다. 세면 튕겨 나가고 거짓을 돌려준다
function bang(k) {
  _c.copy(S.p).addScaledVector(_f.set(sin(S.yaw), 0, cos(S.yaw)), 1.1).y -= 0.45;
  if (k > 4) {
    sfx(k > 13 ? 'crash' : 'clank', null, clamp(k * 0.06, 0.2, 1));
    spark(_c, Math.min(20, k | 0), 4);
    G.shake = Math.max(G.shake, Math.min(0.7, k * 0.04));
  }
  if (k <= 15) return true;
  off(2);
  return false;
}
// 앞바퀴가 벽이나 차에 박히지 않게 코끝을 따로 본다
function nose() {
  const p = S.p,
    v = S.v,
    x = p.x + sin(S.yaw) * 1.3,
    z = p.z + cos(S.yaw) * 1.3,
    push = (nx, nz, d, vx = 0, vz = 0, c) => {
      p.x += nx * d;
      p.z += nz * d;
      const im = -((v.x - vx) * nx + (v.z - vz) * nz);
      if (im <= 0) return true;
      v.x += nx * im * 1.15;
      v.z += nz * im * 1.15;
      const side = sin(S.yaw) * nz - cos(S.yaw) * nx; // 비스듬히 닿으면 앞머리가 벽을 따라 돌아간다
      if (Math.abs(sin(S.yaw) * nx + cos(S.yaw) * nz) < 0.93) S.yaw += Math.sign(side) * Math.min(0.12, im * 0.02) * -1;
      if (c) {
        c.onHero(S.v, im);
        c.b.applyImpulse({ x: -nx * im * 220, y: 0, z: -nz * im * 220 }, true);
      }
      return bang(im);
    };
  for (const b of near(x, z, x, z)) {
    const e = 0.14;
    if (x < b.x0 - e || x > b.x1 + e || z < b.z0 - e || z > b.z1 + e || b.y1 - (p.y - HH) < 0.45 || b.y0 > p.y + 0.3) continue;
    const ox = p.x < (b.x0 + b.x1) / 2 ? b.x0 - e - x : b.x1 + e - x,
      oz = p.z < (b.z0 + b.z1) / 2 ? b.z0 - e - z : b.z1 + e - z,
      ix = p.x > b.x0 && p.x < b.x1,
      iz = p.z > b.z0 && p.z < b.z1;
    if (ix && iz) continue; // 몸이 이미 안이면 collide 가 맡는다
    if (!(iz || (!ix && Math.abs(ox) < Math.abs(oz))) ? !push(0, Math.sign(oz), Math.abs(oz)) : !push(Math.sign(ox), 0, Math.abs(ox))) return false;
  }
  for (const c of cars) {
    if (c.off) continue;
    const t = c.b.translation();
    if (Math.abs(t.x - x) > 5 || Math.abs(t.z - z) > 5 || p.y - HH > t.y + 1.2) continue;
    const q = c.b.rotation(),
      [w, l] = c.half;
    _q.set(q.x, q.y, q.z, q.w);
    _a.set(x - t.x, 0, z - t.z).applyQuaternion(_q2.copy(_q).invert());
    const ox = w + 0.1 - Math.abs(_a.x),
      oz = l + 0.1 - Math.abs(_a.z);
    if (ox <= 0 || oz <= 0) continue;
    ox < oz ? _b.set(Math.sign(_a.x), 0, 0) : _b.set(0, 0, Math.sign(_a.z));
    _b.applyQuaternion(_q).setY(0).normalize();
    const cv = c.b.linvel();
    if (!push(_b.x, _b.z, Math.min(ox, oz), cv.x, cv.z, c)) return false;
  }
  return true;
}

/* ───── 매 프레임 ───── */
export function updateRide(dt) {
  if (S.ride && (S.mode !== 'play' || G.mode === 'tag' || G.raidP || busy() || S.sink > 0 || S.bound || S.tug || G.tale)) {
    const how = S.sink > 0 || S.down > 0 ? 1 : 0;
    off(how);
    if (how) S.v.y = Math.min(S.v.y, 0);
  }
  const riders = [S];
  for (const q of net.players.values()) riders.push(q.R.S);
  for (const b of bikes)
    if (b.by && (b.by.ride?.i !== b.i || !riders.includes(b.by))) adrift(b, b.by, false); // 남이 내렸거나 나갔다
  let lit = 0;
  for (const s of riders) {
    const b = s.ride && bikes[s.ride.i];
    if (!b) continue;
    if (b.by && b.by !== s) {
      if (s === S) off(); // 한 대에 두 사람이면 먼저 탄 사람의 것
      continue;
    }
    b.by = s;
    b.idle = 0;
    b.fall = b.roll = 0;
    trail(b, s, dt);
    if (lit < 6 && lives(b)) {
      _w.copy(b.m).setPosition(_a.set(0, 0, 1.2).applyMatrix4(b.m).setY(s.p.y - HH + 0.05));
      _m.makeRotationY(b.yaw).scale(_b.set(9, 1, 17)).setPosition(_a);
      beam.setMatrixAt(lit++, _m);
    }
  }
  beam.count = lit;
  beam.visible = lit > 0;
  beam.material.uniforms.k.value = 0.12 + night() * 0.5;
  if (lit) beam.instanceMatrix.needsUpdate = true;
  for (const b of bikes) if (!b.by && (b.live || b.v.lengthSq() > 0.01 || b.idle >= 0)) roll(b, dt);
  // 마우스를 쉬면 카메라가 뒤로 돌아온다
  const r = S.ride;
  if (r) {
    r.rest = Math.abs(cam.yaw - r.cy) > 1e-4 ? 0 : r.rest + dt;
    if (r.rest > 1.1 && Math.hypot(S.v.x, S.v.z) > 3) cam.yaw += wrap(S.yaw - cam.yaw) * (1 - Math.exp(-2.4 * dt));
    r.cy = cam.yaw;
  }
}
// 주인 없는 오토바이: 구르다 서고, 물에 빠지거나 오래 버려지면 제자리로 돌아간다
// ponytail: 버려진 자리는 화면마다 따로 굴러 조금 다르고, 늦게 들어온 사람에게는 제자리에 보인다. 어긋남이 거슬리면 방장이 자리를 보내게 한다
function roll(b, dt) {
  const p = b.p,
    v = b.v,
    sp = Math.hypot(v.x, v.z),
    H = b.home;
  b.idle += dt;
  const away = Math.hypot(p.x - H.x, p.z - H.z) > 1;
  if ((b.wet && b.idle > 3) || (away && b.idle > 45 && Math.hypot(p.x - S.p.x, p.z - S.p.z) > 50)) {
    p.set(H.x, H.y, H.z);
    v.set(0, 0, 0);
    Object.assign(b, { yaw: H.yaw, fall: 0, wet: false, idle: -1, roll: 0, pit: 0 });
    return place(b);
  }
  if (!away && sp < 0.05 && !v.y && Math.abs(b.roll - 0.17) < 0.01) {
    if (b.idle > 1) b.idle = -1; // 다 멈췄으면 더 셈하지 않는다
    return;
  }
  const fl = land(p.x, p.z) ? floorBelow(_a.set(p.x, p.y + HH, p.z)) : SEA - 3;
  p.addScaledVector(v, dt);
  for (const q of near(p.x, p.z, p.x, p.z))
    if (p.x > q.x0 - 0.5 && p.x < q.x1 + 0.5 && p.z > q.z0 - 0.5 && p.z < q.z1 + 0.5 && q.y1 > p.y + 0.35 && q.y0 < p.y + 1) {
      p.addScaledVector(v, -dt);
      if (sp > 4) sfx('clank', p, 0.6), spark(p, 8, 4);
      v.multiplyScalar(-0.25);
      break;
    }
  if (p.y <= fl + 0.01) {
    p.y = damp(p.y, fl, 20, dt);
    if (v.y < 0) v.y = 0;
    const k = b.fall ? 3.2 : 1.1 + 3 / (1 + sp);
    v.x = damp(v.x, 0, k, dt);
    v.z = damp(v.z, 0, k, dt);
    if (b.fall && sp > 3 && Math.random() < 0.5) spark(_a.copy(p).setY(p.y + 0.1), 2, 2);
  } else v.y -= 20 * dt;
  if (!b.wet && p.y < SEA) {
    splash(_a.copy(p).setY(SEA), 1.6);
    sfx('splash', p);
    b.wet = true;
    b.idle = 0;
  }
  b.spin += (sp * dt) / RAD;
  b.roll = damp(b.roll, b.fall ? b.fall * 1.32 : 0.17 * clamp(1.5 - sp, 0, 1), 7, dt); // 받침대에 기대선다
  b.pit = damp(b.pit, 0, 8, dt);
  b.st = damp(b.st, sp < 1 ? 0.55 : 0, 4, dt);
  place(b);
}
// 자국, 배기, 소리
function trail(b, s, dt) {
  const r = s.ride,
    sp = Math.hypot(s.v.x, s.v.z);
  _p.set(0, 0, AXLE[1]).applyMatrix4(b.m);
  if (s.ground && (r.sk > 0.35 || (keys.KeyZ && s === S && sp > 8))) {
    if (b.last && _p.distanceTo(b.last) > 0.25) {
      const l = _p.distanceTo(b.last);
      if (l < 3) {
        _a.copy(_p).add(b.last).multiplyScalar(0.5).y = s.p.y - HH + 0.03;
        _m.makeRotationY(Math.atan2(_p.x - b.last.x, _p.z - b.last.z)).scale(_b.set(1, 1, l * 1.05)).setPosition(_a);
        skids.setMatrixAt(skidN++ % 320, _m);
        skids.count = Math.min(320, skidN);
        skids.instanceMatrix.needsUpdate = true;
      }
      b.last.copy(_p);
      if (Math.random() < 0.6) emit(_p, _b.set(rv(), 0.6, rv()), { c: 0x8d8a90, size: 0.45, life: 0.9, grow: 2.2, drag: 2, a: 0.3 });
      if ((b.skT = (b.skT || 0) - l) < 0) (b.skT = 5), sfx('scrape', s === S ? null : s.p, 0.35, 1.3);
    } else b.last ??= _p.clone();
  } else b.last = null;
  if (s.ground && sp > 5 && Math.max(WX.rain, WX.wet * 0.5) > 0.3) spray(_a.set(0, 0.05, AXLE[1] - 0.3).applyMatrix4(b.m), s.v, clamp((sp - 4) / 12, 0, 1), dt); // 젖은 길에서는 뒷바퀴가 물안개를 끌고 간다(cars.js 와 같다)
  if (lives(b) && (b.puff = (b.puff || 0) - dt) < 0) {
    b.puff = s.boost ? 0.03 : 0.11;
    _a.set(-0.2, 0.3, -0.95).applyMatrix4(b.m);
    _b.set(-sin(b.yaw), 0.25, -cos(b.yaw)).multiplyScalar(1.6).addScaledVector(s.v, 0.75);
    emit(_a, _b, { c: 0x6f6b74, size: 0.16, life: 0.55, grow: 1.6, drag: 1.6, a: s.boost ? 0.3 : 0.22 });
  }
}
// 엔진 소리: ambience.js 가 제트 소리와 함께 섞는다. 가장 크게 들리는 한 대만 낸다
export function engine() {
  let k = 0,
    n = 1;
  for (const b of bikes) {
    if (!lives(b)) continue;
    const sp = Math.hypot(b.by.v.x, b.by.v.z),
      v = (0.3 + Math.min(1, sp / 30) * 0.3 + (b.by.boost ? 0.15 : 0)) / (1 + (b.p.distanceTo(S.p) / 14) ** 2);
    if (v < k) continue;
    k = v;
    n = 0.42 + ((sp / 11) % 1) * 0.28 + Math.min(4, (sp / 11) | 0) * 0.09; // 단이 오를 때마다 회전수가 떨어진다
  }
  return [k, n];
}

/* ───── 그리기 ───── */
// 몸체, 앞 포크, 두 바퀴의 자리를 b 의 값으로 정한다
function place(b) {
  const M = b.m.makeRotationY(b.yaw).setPosition(b.p.x, b.p.y, b.p.z);
  M.multiply(_w.makeRotationZ(-(b.by ? b.lean : b.roll)));
  if (b.pit > 0) M.multiply(_w.makeTranslation(0, 0, AXLE[1])).multiply(_w.makeRotationX(-b.pit)).multiply(_w.makeTranslation(0, 0, -AXLE[1])); // 뒷바퀴를 축으로 앞이 들린다
  else if (b.pit < 0) M.multiply(_w.makeTranslation(0, HIP * 0.6, 0)).multiply(_w.makeRotationX(-b.pit)).multiply(_w.makeTranslation(0, -HIP * 0.6, 0));
  const y = b.sus.x;
  _m.copy(M).multiply(_w.makeTranslation(0, y, 0));
  for (const q of [body, tail]) q.set(b.i, _m);
  forkM(_m, M, b, y);
  for (const q of [fork, head]) q.set(b.i, _m);
  for (const q of [head, tail]) q.tint(b.i, lives(b) ? _lit : _dim);
  if (lives(b)) _m.makeScale(0, 0, 0);
  else _m.copy(M);
  stand.set(b.i, _m); // 받침다리는 세워 두었을 때만 내린다
  under.set(b.i, _m.copy(M).scale(_a.set(0.7, b.by && !b.by.ground ? 0 : 1, 2.3)));
  for (const k of [0, 1]) {
    if (k) _m.copy(M).multiply(_w.makeTranslation(0, RAD, AXLE[1]));
    else forkM(_m, M, b, 0).multiply(_w.makeTranslation(0, RAD - STEER[1], AXLE[0] - STEER[2]));
    wheel.set(b.i * 2 + k, _m.multiply(_w.makeRotationX(b.spin)));
  }
}
const _k = V(),
  forkM = (o, M, b, y) => o.copy(M).multiply(_w.makeTranslation(STEER[0], STEER[1] + y, STEER[2])).multiply(_w.makeRotationAxis(_k.set(0, cos(RAKE), -sin(RAKE)), b.st * 0.42));

/* ───── 자세 ─────
   숙임 [허리 가슴 목], 팔꿈치가 벌어지는 정도, 무릎 벌림, 몸으로 기우는 몫 */
const STYLE = [
  { b: [0.2, 0.12, -0.12], el: 0.55, kn: 0.16, in: 0.12 }, // 애셔: 어깨를 웅크리고 앞을 노려본다
  { b: [0.02, 0.02, 0], el: 1.1, kn: 0.42, in: -0.1 }, // 카르돈: 등을 세우고 팔꿈치와 무릎을 벌려 버틴다
  { b: [0.1, -0.06, -0.08], el: 0.35, kn: 0.08, in: 0.3 }, // 제피라: 굽이마다 몸을 안쪽으로 던진다
  { b: [0.42, 0.24, -0.45], el: 0.75, kn: 0.1, in: 0.2 }, // 카젠: 연료통에 엎드린다
  { b: [0.06, -0.02, 0.02], el: 0.2, kn: 0.02, in: 0.05 }, // 셀레인: 곧고 가지런하다
];
// 관절 목표. 다른 자세를 모두 정한 뒤에 덮어쓴다
export function rideT(R, dt, K) {
  const s = R.S,
    hop = sin(PI * (R.seat?.w ?? 1)), // 올라타는 동안 손잡이 위로 숙인다
    r = s.ride,
    C = STYLE[R.ci],
    air = s.ground ? 0 : 1,
    sp = Math.hypot(s.v.x, s.v.z),
    low = clamp(sp / 34, 0, 1) * 0.16 + (s.boost ? 0.14 : 0), // 빠를수록 숙인다
    q = sin(R.clock * 23) * 0.008 * clamp(sp / 12, 0.3, 1); // 엔진 떨림
  R.rideL = damp(R.rideL || 0, r.lean, 6, dt);
  const l = R.rideL;
  set('pelvis', -0.12, 0, 0);
  set('spine', C.b[0] + low + r.pit * 0.4 + q + hop * 0.35, -r.st * 0.08, -l * C.in);
  set('chest', C.b[1] + low * 0.5, -r.st * 0.1, -l * C.in * 0.5);
  set('neck', C.b[2] * 0.5 - low * 0.5, r.st * 0.12, l * 0.2);
  set('head', C.b[2] * 0.5 - low * 0.6 - r.pit * 0.4, r.st * 0.22, l * 0.38); // 눈은 지평선에 맞춘다
  for (const X of ['L', 'R']) {
    pair('cl', X, 0, 0, 0.02);
    pair('sh', X, -0.9, 0, 0.25);
    set('el' + X, -0.7);
    set('wr' + X, 0.25);
    pair('hip', X, -1.2, 0, C.kn);
    set('kn' + X, 1.2);
    set('an' + X, 0);
    set('to' + X, 0);
    R.grip[X] = 0.92;
  }
  K.leg = K.arm = K.body = 13;
  K.pitch = K.roll = 0;
  R.up = damp(R.up || 0, air || r.pit > 0.25 ? 1 : 0, 9, dt); // 공중에서는 엉덩이를 든다
}
// 몸을 안장에 앉히고 발과 손을 붙인다. 오토바이의 자리도 여기서 정해 몸과 한 프레임도 어긋나지 않는다
export function rideSeat(R, dt) {
  const s = R.S,
    r = s.ride,
    b = bikes[r ? r.i : R.seat.i],
    C = STYLE[R.ci],
    sc = R.ch.scale,
    root = R.root;
  if (b.by && b.by !== s) return void (r || (R.seat = null));
  if (!r) return stepOff(R, b, dt);
  const m = R.seat?.i === r.i ? R.seat : climbOn(R, b),
    was = m.w,
    w = (m.w = b.on = Math.min(1, was + dt / m.T)),
    k = s === S && w === 1 ? 1 : 1 - Math.exp(-14 * dt),
    k0 = ss(w, 0.6, 1);
  if (was < 0.8 && w >= 0.8) (b.sus.v -= 1.4), sfx('ignite', s === S ? null : s.p, 0.5, 0.6); // 털썩 앉으며 시동
  if (s === S) _p.lerpVectors(s.prev, s.p, acc / DT);
  else _p.copy(s.p);
  b.yaw = m.yaw + wrap(s.yaw - m.yaw) * k0; // 남의 자리와 방향은 조금 늦게 온다: 앉기 전까지 오토바이는 세워 둔 그대로다
  // 턱과 경사의 작은 단차는 타이어가 삼킨다
  const y = _p.y - HH,
    d = y - (b.y ?? y);
  b.y = y;
  b.sink = s.ground && Math.abs(d) < 0.32 ? (b.sink || 0) - d : b.sink || 0;
  b.sink *= Math.exp(-20 * dt);
  b.p.set(_p.x - sin(s.yaw) * SEAT, y + b.sink, _p.z - cos(s.yaw) * SEAT);
  if (w < 1) b.p.lerpVectors(m.at, b.p, k0);
  for (const n of ['lean', 'pit', 'st']) b[n] = lerp(b[n], r[n], k);
  const fw = s.v.x * sin(s.yaw) + s.v.z * cos(s.yaw);
  b.spin += (fw * dt) / RAD;
  if (s !== S && s.ground && b.air) b.sus.v -= 2.5;
  b.air = !s.ground;
  spring(b.sus, s.ground ? -0.02 + clamp(-r.pit, 0, 0.1) : 0.07, 16, dt, 0.35);
  b.sus.x = clamp(b.sus.x, -0.13, 0.08);
  b.by = s;
  place(b);
  sit(R, b);
}
// 안장에서 옆으로 내려선다. 돌아갈 자리는 지금 땅에 선 몸이다. 뛰어내렸거나 쓰러졌거나 오토바이가 멀면 동작 없이 놓는다
function stepOff(R, b, dt) {
  const s = R.S,
    m = R.seat,
    o = side(R.root.position, b);
  m.w -= dt / 0.34;
  if (m.w <= 0 || s.air > 0.3 || s.v.y > 3 || Math.hypot(s.v.x, s.v.z) > 7 || s.down > 0 || G.tale || R.root.position.distanceTo(b.p) > 2.5) return void (R.seat = null);
  if (Math.abs(o) > 0.15) m.side = Math.sign(o);
  m.out = 0.55;
  m.p.copy(R.root.position);
  m.q.copy(R.root.quaternion);
  for (const X of ['L', 'R']) R.J['an' + X].getWorldPosition(m[X]);
  sit(R, b);
}
const arc = (o, a, c, e) => o.multiplyScalar(e * e).addScaledVector(a, (1 - e) * (1 - e)).addScaledVector(c, 2 * e * (1 - e)), // a 에서 c 쪽으로 휘어 o 로
  _e = V();
// 몸과 손발을 m.w 만큼 안장으로 옮긴다
function sit(R, b) {
  const s = R.S,
    m = R.seat,
    C = STYLE[R.ci],
    sc = R.ch.scale,
    w = m.w,
    e = w * w * (3 - 2 * w),
    M = FRAME.copy(b.m),
    root = R.root;
  _q.setFromRotationMatrix(M);
  _a.set(0, HIP + b.sus.x + 0.02 * sc + (R.up || 0) * 0.13, SEAT + (R.up || 0) * 0.08).applyMatrix4(M);
  root.position.copy(w < 1 ? arc(_a, m.p, _b.set(m.out * m.side, 1.3 * sc, SEAT).applyMatrix4(M), e) : _a);
  root.quaternion.copy(w < 1 ? _q2.copy(m.q).slerp(_q, ss(w, 0, 0.7)) : _q);
  root.updateMatrixWorld(true);
  const { J } = R;
  for (const X of ['L', 'R']) {
    const g = X === 'L' ? 1 : -1,
      far = g !== m.side;
    _a.set(PEG[0] * g, PEG[1] + FOOT * sc + b.sus.x, PEG[2]).applyMatrix4(M);
    if (w < 1) {
      // 바깥 다리는 절반에서 꽁무니 위를 지난다
      if (far) _e.set(0, 1.12, -0.8).applyMatrix4(M).multiplyScalar(2).addScaledVector(_a, -0.5).addScaledVector(m[X], -0.5);
      else _e.set(0.5 * m.side, 0.6, 0.1).applyMatrix4(M);
      arc(_a, m[X], _e, e);
    }
    legTo(R, X, _a, C.kn * g, ss(w, 0, 0.3));
    const hand = far ? ss(w, 0.4, 0.85) : ss(w, 0.05, 0.45); // 가까운 손이 먼저 잡고 나중에 놓는다
    if (G.me === R && s.bound) continue;
    forkM(_m, M, b, b.sus.x);
    _a.set(GRIP[0] * g, GRIP[1] - STEER[1], GRIP[2] - STEER[2]).applyMatrix4(_m);
    _b.set(g * C.el, -0.75, -0.35).applyQuaternion(_q); // 팔꿈치가 향할 쪽
    const h = _a.clone();
    armIK(R, X, h, hand, true, 0, _c.copy(_b));
    // 손등은 앞을 향하고 손가락이 손잡이를 감는다
    const wr = J['wr' + X];
    _m.extractRotation(J['el' + X].matrixWorld);
    _q2.setFromRotationMatrix(_m).invert();
    wr.quaternion.slerp(_q2.multiply(_q).multiply(_qh.setFromAxisAngle(X1, -1.15)), hand * 0.85);
    wr.updateMatrixWorld(true);
  }
}
const _qh = Q(),
  _hx = V(),
  _hy = V(),
  _hz = V(),
  _hb = V(),
  _hd = V();
// 발목을 그 자리에 놓는다. 무릎은 앞쪽 위로 굽힌다
function legTo(R, X, at, out, w) {
  const { J } = R,
    sc = R.ch.scale,
    A = TH * sc,
    B = SH * sc,
    hip = J['hip' + X],
    kn = J['kn' + X],
    an = J['an' + X];
  _hd.copy(at).sub(_hb.setFromMatrixPosition(hip.matrixWorld));
  const l = clamp(_hd.length(), 0.25 * sc, (A + B) * 0.99),
    c = clamp((A * A + l * l - B * B) / (2 * A * l), -1, 1);
  _hd.normalize();
  _hb.set(out * 1.6, 0.8, 1).applyQuaternion(_q);
  _hb.addScaledVector(_hd, -_hb.dot(_hd)).normalize();
  _hy.copy(_hd).multiplyScalar(-c).addScaledVector(_hb, -Math.sqrt(1 - c * c));
  _hx.crossVectors(_hb, _hd).normalize();
  _hz.crossVectors(_hx, _hy);
  _q2.setFromRotationMatrix(_m.makeBasis(_hx, _hy, _hz));
  _qh.setFromRotationMatrix(_m.extractRotation(hip.parent.matrixWorld)).invert();
  hip.quaternion.slerp(_qh.multiply(_q2), w);
  kn.rotation.set(lerp(kn.rotation.x, PI - Math.acos(clamp((A * A + B * B - l * l) / (2 * A * B), -1, 1)), w), 0, 0);
  hip.updateMatrixWorld(true);
  _q2.setFromRotationMatrix(_m.extractRotation(kn.matrixWorld)).invert();
  an.quaternion.slerp(_q2.multiply(_q), w);
  an.updateMatrixWorld(true);
}
// 1인칭 눈: 몸이 기울고 들리는 만큼 함께 움직인다
export const rideEye = (o, { i, w }) => o.lerp(_a.set(0, 1.46 + bikes[i].sus.x, -0.24).applyMatrix4(bikes[i].m), ss(w, 0, 1));
export const rideShift = (o, dt) => shift.lengthSq() > 1e-5 && o.add(shift.multiplyScalar(Math.exp(-7 * dt)));

/* ───── 통신 ───── */
export const rideOut = () => [S.ride.i, +S.ride.lean.toFixed(2), +S.ride.pit.toFixed(2), +S.ride.st.toFixed(2), +S.ride.sk.toFixed(1)];
export const rideOk = (a) => Array.isArray(a) && a.length === 5 && Number.isInteger(a[0]) && !!bikes[a[0]] && a.slice(1).every((x) => Number.isFinite(x) && Math.abs(x) <= 1.2);
export function rideIn(s, a) {
  if (!rideOk(a) || G.mode === 'tag') return void (s.ride = null);
  if (s.ride?.i !== a[0]) s.ride = { i: a[0] };
  [, s.ride.lean, s.ride.pit, s.ride.st, s.ride.sk] = a;
}
// 방장: 이미 누가 타고 있는 오토바이면 늦은 쪽을 거절한다
export const rideTaken = (s, a) => rideOk(a) && s?.ride?.i !== a[0] && !!bikes[a[0]].by && bikes[a[0]].by !== s;
export const rideNo = (i) => S.ride && S.ride.i === i && (off(), msg('다른 사람이 먼저 탔습니다'));

/* ───── 차 지붕 타기 ─────
   S.roof = 딛고 선 차. 그동안 S.v 는 차에서 본 속도이고, 자리는 물리 한 걸음마다 차가 움직이고 돈 만큼 옮긴다.
   떠나는 순간 차의 속도(roofV)를 한 번만 더한다. 다른 참가자의 상태에서는 참/거짓이다 */
const roofV = V(),
  roofP = V(),
  roofQ = Q();
let roofY = 0,
  roofT = -9; // 마지막으로 차를 딛고 있던 때
const heading = (q) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
export function roofOn(c) {
  if (S.roof === c || S.ride || !c.half || S.p.y - HH < c.b.translation().y + 0.7) return; // 보닛과 짐칸 덮개(0.88)도 딛는 자리다
  roofOff(false);
  const v = c.b.linvel();
  S.roof = c;
  if (G.clock - roofT > 0.25) sfx('roof', null, 0.6); // 내려설 때 한 번. 딛고 선 동안 닿음이 잠깐 끊겼다 붙는 것은 치지 않는다
  S.v.x -= v.x;
  S.v.z -= v.z;
  S.roll = 0; // 차에서 굴러떨어지지 않게
  roofV.set(v.x, 0, v.z);
  roofP.copy(c.b.translation());
  roofQ.copy(c.b.rotation());
  roofY = heading(roofQ);
}
export function roofOff(keep = true) {
  if (!S.roof) return;
  S.roof = null;
  roofT = G.clock;
  if (keep) S.v.add(roofV);
}
// 물리 단계 직전: 지난 걸음에 차가 간 만큼 나도 옮긴다
export function roofCarry(H) {
  const c = S.roof;
  if (!c) return;
  if (c.off) return roofOff(false);
  const t = c.b.translation();
  _q.copy(c.b.rotation());
  _a.copy(S.p).sub(roofP).applyQuaternion(_q2.copy(roofQ).invert()).applyQuaternion(_q).add(t).sub(S.p);
  if (_a.length() > 2) return roofOff(false); // 차가 순간 이동했다
  S.p.add(_a);
  S.prev.add(_a);
  roofV.copy(_a).divideScalar(H).y = 0;
  // 떠나는 걸음에도 옮긴 뒤에 놓는다. 안 그러면 짐이나 짐칸 벽이 등을 쳐 차 속도가 두 번 붙는다
  if (!(S.onBody > 0) || S.v.y > 3 || S.rope.on || S.ride || S.sink > 0) return roofOff();
  roofP.copy(t);
  roofQ.copy(_q);
  const d = wrap(heading(_q) - roofY);
  roofY += d;
  S.yaw += d;
  cam.yaw += d;
}
// 물리는 60Hz 라 화면 사이의 몫을 차의 속도로 메운다. 나와 차에 똑같이 더해야 발이 미끄러져 보이지 않는다
export const roofLead = (o, s) => o.addScaledVector(roofV, s);
/* 거리의 차는 화면마다 따로 다니므로, 남이 올라탄 차는 이 화면의 먼 차 하나를 같은 종류로 불러와 그 자리를 달리게 한다 */
export const roofOut = () => {
  const c = S.roof,
    t = c.b.translation();
  return c.evc ? 0 : [c.kind, c.axis, c.dir, Math.round(c.lane / PITCH - 0.5), ...[t.x - S.p.x, t.z - S.p.z, wrap(heading(c.b.rotation()))].map((x) => +x.toFixed(2))];
};
export function roofIn(s, a, v) {
  s.roof = a === 0 || (Array.isArray(a) && a.length === 7);
  if (!s.roof || !a) return;
  const [kind, axis, dir, lane, x, z, yaw] = a;
  if (!a.every(Number.isFinite) || ![0, 1].includes(axis) || Math.abs(dir) !== 1 || !Number.isInteger(lane) || Math.abs(lane) > N + 1 || Math.hypot(x, z) > 5 || Math.abs(yaw) > 4) return;
  let c = s.lift;
  if (c?.kind !== kind || c.guest !== s) c = cars.filter((q) => q.kind === kind && !q.evc && !q.guest && S.roof !== q && (q.off || q.b.translation() && Math.hypot(q.b.translation().x - S.p.x, q.b.translation().z - S.p.z) > 60))[0];
  if (!c) return;
  const at = [s.p.x + x, s.p.z + z, yaw, clamp(v[0], -40, 40), clamp(v[2], -40, 40)],
    fresh = c.guest !== s;
  s.lift = c;
  Object.assign(c, { guest: s, net: at, netT: 0.6 });
  c.call(at, { axis, dir, lane: (lane + 0.5) * PITCH }, fresh);
}
