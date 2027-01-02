import * as THREE from 'three';
import { $, CALM, DT, G, HH, PI, S, UP, cam, clamp, cos, damp, sin, wrap } from './core.js';
import { rollAwnings } from './toys.js';
import { U as SURF } from './surface.js';
import { net, netTick, updateRemote } from './net.js';
import { step } from './moves.js';
import { _t, pose, updateRope, updateScarf, updateWind } from './motion.js';
import { updateFx } from './heroFx.js';
import { rv, updateParticles } from './fx.js';
import { cast } from './rays.js';
import { SUN, aimSun, camera, draw, watchSpeed, rim, scene, sky, fit } from './view.js';
import { layTrees, streamCity, watchZone } from './city.js';
import { physStep, syncGhosts } from './physics.js';
import { updateWorld } from './world.js';
import { trackHold } from './combat.js';
import { updateTime } from './time.js';
import { cullSlots } from './pool.js';
import { fpEye, fpLook } from './fpHands.js';
import { orbs } from './orbs.js';
import { drawBig, drawMini, updateWay } from './map.js';
import { msg, updateHud } from './hud.js';
import { ambience } from './ambience.js';
import { menuView } from './ui.js';
import { updateTale } from './tale.js';
import { TAG, watched } from './tag.js';
import { rideEye, rideShift, roofLead } from './ride.js';
import { carCast } from './cars.js';

const _a = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _e = new THREE.Vector3(),
  THIN = 0.5; // 카메라가 건너뛰는 기둥의 굵기(rays.js 의 cast)

// 메뉴에서 영웅이 설 자리: 메뉴 오른쪽 끝(x)과 창 끝의 가운데.
// 카메라를 옮기지 않고 화면만 밀어서 벽에 끼거나 모습이 일그러지지 않는다
const menuShift = (x) => {
  const w = innerWidth,
    h = innerHeight;
  if (x) camera.setViewOffset(w, h, -x / 2, 0, w, h);
  else if (camera.view?.enabled) camera.clearViewOffset();
};
export let acc = 0;
export const since = () => acc + (tick ? 0 : DT); // 마지막 물리 단계 뒤로 흐른 시간
let tick = 0,
  free = 6,
  back = 4, // 카메라 거리
  aside = 0, // 어깨 너머로 비켜선 거리
  sideFree = 1, // 어깨 쪽으로 비켜설 수 있는 거리(벽까지)
  perch = 0, // 좁은 곳에서 어깨 위로 올린 높이
  wallWas = 9, // 지난 프레임에 뒤쪽 벽까지의 거리
  deep = 0, // 갑자기 끼어든 벽을 지나 당겨지는 동안 벽 속에 남은 깊이
  climb = 0, // 벽을 오르는 동안 1 로 간다: 카메라가 아래로 내려가 위를 올려다본다
  lift = 0, // 턱을 넘을 때 눈높이가 늦는 만큼
  eyY = 0;
const wallN = new THREE.Vector3(); // 오르는(방금까지 오르던) 벽이 바라보는 쪽
export const eye = new THREE.Vector3();
export let last = performance.now();
export function frame(dt) {
  const root = G.me.root,
    real = dt; // 화면의 시간
  let live = 1;
  if (G.fin > 0) (G.fin -= dt), (dt *= G.finK + (1 - G.finK) * (1 - clamp(G.fin / 0.12, 0, 1)) ** 2); // 마지막 일격의 느린 화면(combat.js 의 finish). 끝의 0.12초에 걸쳐 제 빠르기로 풀린다: 한 프레임에 세 배로 뛰면 날아가던 적이 튀어 보인다
  if (G.stop > 0) {
    G.stop -= dt;
    dt *= 0.05;
    live = 20;
  } // 타격 순간 멈칫. 이펙트는 굳지 않는다(아래 updateParticles)
  if (G.slow > 0) dt *= 1 - 0.75 * Math.min(1, (G.slow -= dt) / 0.35); // 레이드의 마지막 일격: 느려졌다가 끝에서 제 빠르기로 풀린다
  G.clock += dt;
  for (const q of net.players.values()) updateRemote(q, dt);
  acc += dt;
  syncGhosts(net.players);
  while (acc >= DT) {
    if (!G.tale || S.mode !== 'play') step(DT); // 이야기 장면을 보는 동안 내 몸은 그 자리에 멈춘다
    acc -= DT;
    if ((tick ^= 1)) physStep();
  } // 주인공 120Hz, 세계 60Hz
  trackHold();
  root.position.lerpVectors(S.prev, S.p, acc / DT);
  if (S.roof) roofLead(root.position, since());
  // 카메라는 발 접지 보정 전 위치를 쓴다. 땅에서는 턱만 부드럽게 넘고, 공중에서는 몸과 똑같이 움직인다.
  // 공중에서도 늦게 따라가게 하면 빠르게 떨어질 때 뒤처졌다 따라붙기를 되풀이해 화면이 끊겨 보인다
  rideShift(eye.copy(root.position), dt); // 오토바이에 타고 내리며 건너뛴 만큼은 천천히 따라간다
  const ey = eye.y;
  const rise = S.ground || S.trick?.hop ? ey - eyY : 0; // 짚고 넘을 때도 몸이 솟는 만큼을 부드럽게 따라간다
  eyY = ey;
  lift = Math.abs(rise) > 1.2 ? 0 : damp(clamp(lift - rise, -1.2, 1.2), 0, 14, dt);
  eye.y = ey + lift;
  const hs = Math.hypot(S.v.x, S.v.z);
  let want = S.yaw;
  if (S.gun > 0 || (cam.fp && S.mode === 'play')) want = cam.yaw;
  else if (S.wall?.up) want = Math.atan2(-S.wall.n.x, -S.wall.n.z); // 벽을 마주 본다
  else if (S.ground && S.wish.lengthSq()) want = Math.atan2(S.wish.x, S.wish.z);
  else if (hs > 2 && !(S.ground && (S.flin > 0 || S.roll > 0))) want = Math.atan2(S.v.x, S.v.z); // 맞고 밀려날 때는 등을 돌리지 않는다
  const act = !S.hook.zip && (S.atk || S.cast || S.tug || S.hookT > 0 || S.hold?.spin); // 공격 중에는 상대를 본다
  if (act && !cam.fp) want = S.face ?? want;
  if (G.chat) want = S.face; // 이야기 임무의 대화 상대를 본다
  if (S.down > 0 || S.sink > 0 || (S.gasp > 0.5 && !cam.fp) || S.ride) want = S.yaw;
  if (S.roll > 0 && !cam.fp && S.v.x * sin(S.yaw) + S.v.z * cos(S.yaw) < -2) want = S.yaw; // 뒤로 피할 때는 앞을 본 채 물러난다
  let dy = wrap(want - S.yaw) * (1 - Math.exp(-(act || S.gun > 0 ? 20 : S.ground || S.wall?.up ? 11 : 5) * dt));
  if (S.ground && !act && !cam.fp && !(S.gun > 0)) dy = clamp(dy, -13 * dt, 13 * dt); // 반 바퀴도 발을 디디며 돈다
  S.yaw += dy;
  S.yawRate = damp(S.yawRate, dy / Math.max(dt, 0.001), 10, dt);
  pose(G.me, dt);
  updateRope(G.me, dt);
  updateScarf(G.me, dt);
  updateFx(G.me, dt);
  updateParticles(dt * live); // 멈칫하는 동안에도 섬광, 고리, 불똥은 제 빠르기로 터진다. 몸과 함께 굳히면 막 태어난 크기로 멎어 있다가 풀린 뒤에야 번쩍여, 가장 힘줘 보여 주는 프레임에 타격 이펙트가 없다
  // 카메라. 관전 중이면 보는 사람을 따라간다
  const spy = watched(),
    H = spy ? spy.S : S,
    first = spy ? TAG.near : cam.fp,
    mine = S.p;
  if (G.spy !== (spy && first ? spy : null)) {
    if (G.spy) G.spy.head.visible = G.spy.neck.visible = true;
    G.spy = spy && first ? spy : null;
    if (G.spy) spy.head.visible = spy.neck.visible = false;
  }
  if (spy) {
    eye.copy(H.p);
    if (first) cam.yaw += wrap(H.yaw - cam.yaw) * (1 - Math.exp(-5 * dt));
  }
  const sp = (G.rush = H.v.length()),
    menu = S.mode === 'menu' && cam.dist == null;
  if (!menu && !G.tale) G.viewH = null;
  const M = menu && menuView(dt),
    up = H.wall?.up && !menu && !cam.dist,
    look = (climb = damp(climb, up ? 1 : 0, up ? (first ? 7 : 3.5) : 2.5, dt)), // 벽을 오를 때: 낮은 곳에서 비스듬히 올려다보아 두 손과 사슬, 갈 곳이 함께 보인다. 1인칭은 고개만 든다
    yaw = menu ? M.yaw : cam.yaw + (first ? 0 : 0.38 * look),
    pit = menu ? M.pit : Math.max(Math.min(cam.pitch, -1.2), cam.pitch - (first ? 0.85 : 0.55) * look),
    far = cam.dist ?? (menu ? M.D : H.ride ? (H.ride.t < 0.4 ? 4.6 : 3.5 + sp * 0.03) : up ? 3.9 : H.swing ? 5.6 + sp * 0.06 : S.tug ? 6.4 : S.fight ? 4.7 : 3.8);
  // 줄을 걸고 놓을 때마다 속도가 바뀌므로 거리는 천천히 따라가게 한다
  const D = (back = menu || cam.dist ? far : damp(back, far, 4, dt));
  _a.copy(eye);
  _a.y += menu || cam.dist ? 0 : 0.85 - 0.5 * look;
  {
    menuShift(menu && !G.tale ? M.x : 0);
    let o = (aside = menu || cam.dist ? 0 : damp(aside, H.fly || H.gun > 0 ? -0.85 : H.swing || up ? 0 : -0.6, 6, dt));
    if (o && !first) {
      // 어깨 쪽에 벽이 있으면 그 앞 0.7m 까지만 비켜선다(벽을 그만큼 부풀려 본다). 보는 점이 벽 속에 들면 카메라도 벽 속에 놓여 건물 안이 비치고,
      // 벽에 바짝 붙여 두면 벽을 따라 걸을 때 벽에서 튀어나온 기둥과 문틀이 나를 가린다
      const room = cast(_a, _e.set(-cos(yaw), 0, sin(yaw)), 0.9, null, THIN, 0.7);
      sideFree = damp(Math.min(sideFree, 1), room, room < sideFree ? 26 : 6, dt);
      o = -Math.min(-o, sideFree);
    }
    _a.x += cos(yaw) * o;
    _a.z -= sin(yaw) * o;
    if (up) wallN.copy(H.wall.n);
    _a.addScaledVector(wallN, 0.5 * look); // 몸은 벽에서 그만큼 나와 있다
  } // 일반 모드는 어깨 너머 시점
  _c.set(-sin(yaw) * cos(pit), sin(pit), -cos(yaw) * cos(pit));
  // 벽과 차. 벽은 0.2m 부풀려 본다: 벽을 비스듬히 스칠 때도 카메라가 벽에서 그만큼 떨어져, 화면 가장자리로 벽 속이 비치지 않는다.
  // 벽을 등지면 카메라는 보는 점 0.2m 뒤까지 당겨지고(더 두면 벽 속에 놓인다), 그만큼 붙은 내 몸은 비워진다(surface.js 의 nearFade). 가는 기둥은 당기지 않는다
  const wall = Math.max(0.2, cast(_a, _c, D + 0.4, null, THIN, 0.2)),
    hitD = Math.min(wall, Math.max(0.2, carCast(_a, _c, D + 0.4) - 0.4));
  // 벽에 가릴 때는 빠르게, 풀릴 때는 천천히. 모서리를 스칠 때 화면이 튀지 않게 한다. 차츰 다가오는 벽에는 그 자리에서 밀린다(벽을 등지고 물러서거나 카메라를 돌릴 때 벽 속이 비치지 않게).
  // 모서리가 갑자기 끼어들었을 때만 deep 만큼 벽을 지나 당겨진다: 줄을 탈 때 한 프레임에 몇 미터를 건너뛰면 화면이 끊겨 보인다
  deep = wall < wallWas - 0.5 ? Math.max(0, free - wall) : damp(deep, 0, 26, dt);
  free = Math.min(damp(Math.min(free, D + 0.5), hitD, hitD < free ? 26 : 6, dt), wall + deep);
  wallWas = wall;
  // 빠르게 날 때는 0.4초 앞까지 갈 자리에서도 가려지는지 미리 보고, 가려질 때가 가까울수록 더 당겨 둔다. 벽이 끼어드는 순간 한 번에 당겨져 화면이 튀지 않게.
  // 줄을 탈 때는 갈 자리를 맞히지 못해 괜히 당겼다 놓게 되므로(평균 떨림이 는다) 나는 영웅에게만 쓴다
  if (sp > 12 && H.fly && !menu && !cam.dist)
    for (let i = 1; i <= 5; i++) {
      const h = Math.max(0.6, cast(_e.copy(_a).addScaledVector(H.v, i / 12), _c, D + 0.4) - 0.4),
        to = h + (D - h) * Math.max(0, (i - 2) / 4);
      if (h > 0.6 && to < free) free = damp(free, to, 10, dt); // h 가 바닥값이면 갈 자리가 벽 속이다(곧 부딪힌다): 당기지 않는다
    }
  const over = !(first || menu || G.cine || G.tale || (cam.dist && cam.dist < 2)), // 뒤에서 따라가며 보는 중(가까이 찍으려고 거리를 2m 안으로 고정한 촬영은 뺀다)
    boom = Math.min(D, free),
    // 땅에 서서 벽에 몰리면 카메라를 어깨 위로 올린다: 1.5m 에서 오르기 시작해 0.6m 에서 0.3m. 내 몸이 화면 아래로 내려가며 비워진다(머리 위가 막혀 있으면 그 밑까지만)
    raise = over && !cam.dist && H.ground && !H.ride && boom < 1.5 ? Math.min(0.3 * clamp((1.5 - boom) / 0.9, 0, 1), Math.max(0, cast(_a, UP, 0.6, null, THIN) - 0.3)) : 0;
  perch = damp(perch, raise, 8, dt);
  _a.y += perch;
  camera.position.copy(_a).addScaledVector(_c, boom);
  camera.position.y = Math.max(camera.position.y, 0.35);
  SURF.uNear.value = over ? (S.fight ? 1.5 : 1) : 0; // 카메라에 바짝 붙은 몸은 비운다(surface.js 의 nearFade)
  if (first && !menu && !cam.dist) {
    if (spy) spy.J.head.localToWorld(camera.position.set(0, 0.09, 0)).add(_e.set(sin(yaw) * 0.16, 0, cos(yaw) * 0.16));
    else fpEye(camera.position);
    camera.position.addScaledVector(wallN, 0.42 * look); // 벽에 코를 박고 오르지 않게
    if (!spy && G.me.seat) rideEye(camera.position, G.me.seat);
    _a.copy(camera.position).sub(_c);
  } // 눈 위치
  camera.lookAt(_a);
  if (cam.fp && !menu && !cam.dist) {
    camera.rotateX(-fpLook.x);
    camera.rotateZ(fpLook.z);
  }
  root.visible = true;
  if (cam.fp && S.trick && !cam.dist && !CALM) {
    camera.rotateX(-_t.x);
    camera.rotateZ(-_t.z);
  }
  G.cine?.(camera, dt); // 레이드 등장 장면
  // 카메라를 가리는 차양은 말아 올린다(toys.js). 연출 카메라(대화, 장면, 마지막 일격)는 제 자리에 놓인 뒤에 보고, 그때는 카메라가 밑에 든 차양만 걷는다
  rollAwnings(real, menu || cam.dist || (first && !G.cine) ? null : camera.position, G.cine || first ? null : _a, H.p.y - HH);
  G.camRoll = damp(G.camRoll, menu || CALM || H.hold?.spin ? 0 : H.ride ? H.ride.lean * (first ? 0.4 : 0.2) : H.ground ? 0 : clamp(H.yawRate * 0.035, -0.13, 0.13), 4, dt);
  camera.rotateZ(G.camRoll);
  G.shake = Math.max(0, G.shake - (G.fin > 0 ? real : dt) * 2.6); // 마지막 일격의 느린 화면에서는 제 시간으로 잦아든다: 느려진 시간으로 세면 0.4초 내내 화면이 떨려 날아가는 적이 읽히지 않는다
  if (!CALM && !menu) {
    const k = G.shake * G.shake * 0.5 + (S.boost ? 0.018 : 0),
      w = first && !cam.dist ? 0.03 : 0.5; // 1인칭에서는 눈앞의 손이 널뛰지 않게 자리 대신 고개만 떤다
    camera.position.x += rv() * k * w;
    camera.position.y = Math.max(0.3, camera.position.y + rv() * k * w);
    if (w < 0.1) camera.rotateX(rv() * k * 0.025);
    camera.rotateZ(rv() * k * 0.06);
  }
  updateWind();
  const fov = G.cine ? 48 : cam.dist ? 45 : first ? 78 : 65 + clamp(sp - 10, 0, 30) * 0.55;
  camera.fov = damp(camera.fov, fit(fov), 4, dt);
  G.tale?.(camera, dt); // 이야기 장면
  updateTale(dt);
  camera.updateProjectionMatrix();
  const at = (S.p = G.taleP || H.p); // 도시는 카메라가 있는 곳을 채운다
  streamCity(S.p.x, S.p.z);
  layTrees(S.p.x, S.p.z);
  sky.position.copy(camera.position);
  aimSun(at);
  // 윤곽 빛. 이야기 장면은 배우 등 뒤로 옮겨 놓는다
  rim.target.position.copy(G.rimAt ? G.rimAt[1] : at);
  if (G.rimAt) rim.position.copy(G.rimAt[0]);
  else rim.position.copy(at).add(_e.set(-SUN.x * 20, 9, -SUN.z * 20));
  updateTime(dt, !net.up);
  updateWorld(dt);
  orbs.forEach((o, i) => {
    o.rotation.y = G.clock + i;
    o.scale.setScalar(G.raidP || G.tale ? 0.001 : 1 + sin(G.clock * 3 + i) * 0.06); // 레이드와 이야기 장면 동안은 등불을 감춘다
  });
  $('rush').style.opacity = CALM ? 0 : damp(+$('rush').style.opacity || 0, S.boost ? 1 : clamp((sp - 32) / 40, 0, 0.4), 8, dt);
  if (S.mode === 'play') {
    if (!G.tale) watchZone(dt);
    updateWay();
    drawMini();
    if (!$('map').hidden) drawBig();
    updateHud(dt);
  }
  if (G.msgT > 0 && (G.msgT -= dt) <= 0) $('msg').style.opacity = 0;
  ambience(dt, sp);
  cullSlots(S.p);
  S.p = mine;
  if (!hide) draw();
}
/* 창을 내리거나 다른 탭을 보면 브라우저가 화면 갱신을 멈춘다. 함께 하는 방에서는 그리지 않고 진행만 계속한다.
   일꾼(Worker)의 시계는 숨은 창에서도 느려지지 않는다 */
let hide = false,
  bg = null;
function away() {
  if (!document.hidden || !net.live || G.paused) return;
  const n = performance.now();
  let dt = Math.min((n - last) / 1000, 0.5);
  last = n;
  net.now = n / 1000;
  net.real = true;
  hide = true;
  for (; dt > 0.001; dt -= 0.05) frame(Math.min(dt, 0.05));
  hide = false;
  netTick();
}
addEventListener('visibilitychange', () => {
  if (!document.hidden || bg || typeof Worker === 'undefined') return;
  try {
    bg = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' })));
    bg.onmessage = away;
  } catch {}
}, true);
export function loop(n) {
  if (!G.paused) watchSpeed(n - last);
  const dt = Math.min((n - last) / 1000, 0.05);
  last = n;
  net.now = n / 1000;
  net.real = true; // 화면이 실제 시계로 돈다: 묶음이 닿은 때를 실제 시계로 잰다(net.js 의 heard)
  if (!G.paused)
    try {
      frame(Math.max(dt, 0));
    } catch (e) {
      oops(e);
    }
  requestAnimationFrame(loop);
}
// 프레임 안에서 오류가 나도 게임은 이어진다. 전에는 오류 한 번에 화면이 영영 멈췄다(3.1.1 의 레이드).
// 같은 오류는 한 번만 알리고, 그리다 만 화면은 마저 그린다
let said = '';
const HOME = S.p;
function oops(e) {
  const t = String(e?.message || e);
  if (t !== said) {
    console.error(e);
    msg(`오류가 났습니다. 이 글을 알려 주세요: ${t}`);
    G.msgT = 15;
  }
  said = t;
  S.p = HOME; // 이야기 장면이나 관전 중에 바꿔 끼운 자리를 되돌린다
  try {
    draw();
  } catch {}
}
