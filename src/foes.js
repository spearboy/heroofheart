// 적: 시민과 같은 몸과 래그돌을 쓰고 판단만 다르다. 방장이 계산하고 참가자는 따라간다
import * as THREE from 'three';
import { G, HH, PI, S, V, clamp, damp, sin, cos, wrap } from './core.js';
import { act, dollOff, dollStep, draw, foes, gait, keepOut, knock, onRoad, pose, set, crowd, react } from './people.js';
import { cast } from './rays.js';
import { hurt, number, shoot } from './combat.js';
import { spark, ring, dust } from './fx.js';
import { net } from './net.js';
import { PITCH } from './city.js';
import { camera, scene } from './view.js';
import { noise } from './audio.js';
import { gain } from './stats.js';

export { foes };
const HP = [46, 36, 150],
  _v = V(),
  _w = V(),
  _m = new THREE.Matrix4(),
  _c = new THREE.Color();
export const party = () => 1 + net.players.size;
const targets = () => (G.boss ? [...foes, G.boss] : foes); // 레이드 보스는 시민의 몸을 쓰지 않는 큰 과녁이다 (raid.js)
const above = (f, y) => (f.big ? Math.max(0, y - f.p.y - f.tall, f.p.y - y) : Math.abs(f.p.y + 0.9 - y));
export const alive = (f) => f.st !== 'off' && f.st !== 'out' && f.hp > 0;
let barM;
export function initFoes() {
  barM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.09), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, fog: false }), foes.length * 2);
  barM.frustumCulled = false;
  barM.renderOrder = 8;
  barM.setColorAt(0, _c.set(0xffffff));
  barM.count = 0;
  scene.add(barM);
  G.foeTick = tick;
  foes.forEach((f, i) => Object.assign(f, { fi: i, hp: 0, max: 1, tp: V() }));
}
// type 별 빈자리를 찾아 내보낸다
export function spawnFoe(type, x, z, ev, lv = 1) {
  const f = foes.find((q) => q.st === 'off' && q.r.type === type) || foes.find((q) => q.st === 'off');
  if (!f) return null;
  Object.assign(f, { st: 'guard', t: 0, hp: 0, cool: 1 + Math.random(), stun: 0, mark: 0, scared: 0, hop: 0, hv: 0, todo: null, cross: null, ev, lv, umb: false, from: null, wake: false });
  f.max = f.hp = Math.round(HP[f.r.type] * (1 + (lv - 1) * 0.13) * (1 + (party() - 1) * 0.35));
  f.p.set(x, 0.12, z);
  f.v.set(0, 0, 0);
  f.y = 0.12;
  f.yaw = Math.random() * 6;
  f.C.fill(0);
  f.home = V(x, 0, z);
  keepOut(f);
  return f;
}
export function clearFoes(ev) {
  for (const f of foes)
    if (f.st !== 'off' && (!ev || f.ev === ev)) {
      if (f.B) dollOff(f);
      f.st = 'off';
    }
}
// 앞쪽을 우선해 가장 가까운 적
export function nearestFoe(p, dir, r, dot = 0, skip) {
  let b = null,
    bs = 1e9;
  for (const f of targets()) {
    if (!alive(f) || (skip?.has(f) && !f.big)) continue;
    const dx = f.p.x - p.x,
      dz = f.p.z - p.z,
      far = Math.hypot(dx, dz),
      l = Math.max(0, far - (f.rad || 0)),
      dy = above(f, p.y);
    if (l > r || dy > 5 + r * 0.3) continue;
    const a = dir && l > 0.8 ? (dx * dir.x + dz * dir.z) / far : 1;
    if (a < dot) continue;
    const s = l + dy * 0.5 + (1 - a) * 6 + (f.st === 'doll' ? 4 : 0);
    if (s < bs) {
      bs = s;
      b = f;
    }
  }
  return b;
}
/* 피해. 참가자는 방장에게 보낸다 */
let sid = 0;
export function strike(p, d, r, arc, dmg, o = {}) {
  let n = 0;
  sid++;
  for (const f of targets()) {
    if (!alive(f)) continue;
    const dx = f.p.x - p.x,
      dz = f.p.z - p.z,
      l = Math.hypot(dx, dz);
    if (l - (f.rad || 0) > r + 0.3 || above(f, p.y) > 2.6 + r * 0.15) continue;
    if (arc < 6 && l > 0.7 + (f.rad || 0) && Math.acos(clamp((dx * d.x + dz * d.z) / l, -1, 1)) > arc / 2) continue;
    if (o.once) {
      if (f.once === o.once) continue;
      f.once = o.once;
    }
    n++;
    const ux = l > 0.05 ? dx / l : d.x,
      uz = l > 0.05 ? dz / l : d.z,
      k = o.pull ? -Math.min(6, Math.hypot(o.pull.x - f.p.x, o.pull.z - f.p.z) * 2) : o.kb || 0;
    wound(f, dmg * (0.9 + Math.random() * 0.2), ux * k, o.up || 0, uz * k, o.down ? 1 : 0, o.stun || 0.25);
  }
  return n;
}
export function wound(f, dmg, kx, ky, kz, down, stun) {
  if (f.big) return G.bossHit(dmg, stun);
  number(f.p.clone().setY(f.p.y + 0.9), Math.round(dmg));
  if (net.up) return G.tell({ t: 'hit', i: f.fi, d: +dmg.toFixed(1), k: [kx, ky, kz].map((x) => +x.toFixed(1)), w: down, s: stun });
  harm(f, dmg, kx, ky, kz, down, stun);
}
export function harm(f, dmg, kx, ky, kz, down, stun) {
  if (!alive(f)) return;
  f.hp -= dmg;
  f.wake = true;
  if (f.hp <= 0) {
    f.hp = 0;
    f.gone = 5;
    G.foeDown?.(f);
  }
  if (f.st === 'doll') {
    f.B.chest.applyImpulse({ x: kx * 5, y: ky * 6, z: kz * 5 }, true);
    return;
  }
  if (f.hp <= 0 || (down && f.r.type < 2)) {
    f.stun = 0;
    knock(f, _w.set(kx + 0.01, Math.max(2.5, ky), kz));
    if (f.st !== 'doll' && f.hp <= 0) f.st = 'out';
    return;
  }
  f.v.x += kx;
  f.v.z += kz;
  if (f.r.type < 2 || down) {
    f.st = 'stun';
    f.t = 0;
    f.stun = stun;
  }
}
export function pull(f, to, dmg) {
  const dx = to.x - f.p.x,
    dz = to.z - f.p.z,
    l = Math.hypot(dx, dz) || 1,
    k = Math.max(0, l - 1.6) * 4.2;
  wound(f, dmg, (dx / l) * k, 0, (dz / l) * k, 0, 1.1);
}

/* ───── 판단 ───── */
const say = (f, i, d) => G.tellAll?.({ t: 'fx', i: f.fi, k: i, d });
function think(f, dt, heroes) {
  f.t += dt;
  f.cool -= dt;
  let h = null,
    hd = 1e9;
  for (const q of heroes) {
    if (q.down > 0 || q.gasp > 0 || q.hidden) continue;
    const d = Math.hypot(q.p.x - f.p.x, q.p.z - f.p.z) + Math.max(0, q.p.y - HH - 4) * 0.5;
    if (d < hd) {
      hd = d;
      h = q;
    }
  }
  const T = f.T,
    type = f.r.type,
    face = (k = 9) => h && (f.yaw += wrap(Math.atan2(h.p.x - f.p.x, h.p.z - f.p.z) - f.yaw) * (1 - Math.exp(-k * dt)));
  f.kr = 13;
  const stop = (k = 9) => f.v.multiplyScalar(Math.exp(-k * dt));
  const go = (tx, tz, sp) => {
    let dx = tx - f.p.x,
      dz = tz - f.p.z;
    const l = Math.hypot(dx, dz) || 1,
      x = f.p.x - Math.round(f.p.x / PITCH) * PITCH,
      z = f.p.z - Math.round(f.p.z / PITCH) * PITCH;
    dx /= l;
    dz /= l;
    // 건물에 막히면 가까운 모서리로 돌아간다
    if (Math.abs(x) < 14.7 && Math.abs(z) < 14.7) {
      const ax = Math.abs(x) > Math.abs(z);
      if (ax && dx * x < 0 && l > 3) {
        dx = Math.sign(x) * 0.1;
        dz = (f.turn ??= Math.sign(dz) || 1);
      } else if (!ax && dz * z < 0 && l > 3) {
        dz = Math.sign(z) * 0.1;
        dx = (f.turn ??= Math.sign(dx) || 1);
      } else f.turn = null;
    } else f.turn = null;
    // 동료와 겹치지 않게 벌린다
    for (const o of foes)
      if (o !== f && alive(o)) {
        const ox = f.p.x - o.p.x,
          oz = f.p.z - o.p.z,
          q = Math.hypot(ox, oz);
        if (q < 1.3 && q > 0.01) {
          dx += (ox / q) * (1.3 - q);
          dz += (oz / q) * (1.3 - q);
        }
      }
    f.v.lerp(_v.set(dx * sp, 0, dz * sp), 1 - Math.exp(-7 * dt));
    f.yaw += wrap(Math.atan2(f.v.x, f.v.z) - f.yaw) * (1 - Math.exp(-9 * dt));
  };
  const guardArms = () => {
    if (type === 1) {
      T[6] = -0.85;
      T[7] = 0.25;
      T[8] = -0.9;
      T[3] = -1.0;
      T[4] = -0.35;
      T[5] = -0.9;
    } else {
      T[6] = -0.6;
      T[8] = -1.3;
      T[3] = -0.5;
      T[5] = -1.4;
    }
  };
  switch (f.st) {
    case 'guard':
      stop();
      gait(f, 0, dt);
      guardArms();
      T[2] = sin(f.t * 0.8 + f.fi) * 0.7;
      if (h && (f.wake || hd < 26)) {
        f.st = 'chase';
        f.t = 0;
        f.mark = 1;
        for (const o of foes) if (o.ev === f.ev) o.wake = true;
      }
      break;
    case 'chase': {
      if (!h || hd > 90) {
        go(f.home.x, f.home.z, 2.2);
        gait(f, f.v.length(), dt);
        if (Math.hypot(f.home.x - f.p.x, f.home.z - f.p.z) < 1.5) {
          f.st = 'guard';
          f.wake = false;
        }
        break;
      }
      const high = h.p.y - HH - f.p.y > 3;
      if (type === 1) {
        const see = f.cool <= 0 && hd < 34 && clear(f, h);
        if (see) {
          f.st = 'aim';
          f.t = 0;
          break;
        }
        if (hd < 7) go(2 * f.p.x - h.p.x, 2 * f.p.z - h.p.z, 3);
        else if (hd > 17 || !clear(f, h)) go(h.p.x, h.p.z, 4);
        else {
          const s = f.fi % 2 ? 1 : -1;
          go(f.p.x + (h.p.z - f.p.z) * s, f.p.z - (h.p.x - f.p.x) * s, 1.8);
          face(12);
        }
      } else {
        if (hd < (type === 2 ? 2.4 : 1.7) && !high && f.cool <= 0) {
          f.st = 'swing';
          f.t = 0;
          f.did = false;
          break;
        }
        if (hd > 1.4) go(h.p.x, h.p.z, hd < 3.4 && f.cool > 0.4 ? 0.8 : type === 2 ? 3.3 : 4.9);
        else stop();
      }
      gait(f, f.v.length(), dt);
      if (f.v.length() < 3) guardArms();
      break;
    }
    case 'aim':
      // 조준선이 보이는 0.8초 동안 피할 수 있다
      stop();
      face(f.t < 0.6 ? 12 : 1.5);
      gait(f, 0, dt);
      T[13] = -0.3;
      T[6] = -1.5;
      T[7] = 0.1;
      T[8] = -0.08;
      T[3] = -1.35;
      T[4] = -0.5;
      T[5] = -0.55;
      f.aimAt = h ? (f.t < 0.6 ? (f.aimAt || V()).set(h.p.x, h.p.y + 0.1, h.p.z) : f.aimAt) : f.aimAt;
      if (f.t > 0.85 && f.aimAt) {
        const o = V(f.p.x + sin(f.yaw) * 0.75, f.p.y + 1.32 * f.r.h, f.p.z + cos(f.yaw) * 0.75),
          v = f.aimAt.clone().sub(o).normalize();
        v.x += (Math.random() - 0.5) * 0.05;
        v.z += (Math.random() - 0.5) * 0.05;
        v.multiplyScalar(44);
        const d = 7 + f.lv * 0.7;
        shoot(o, v, 0, d);
        G.tellAll?.({ t: 'sh', p: o.toArray().map((x) => +x.toFixed(2)), v: v.toArray().map((x) => +x.toFixed(2)), d });
        f.shots = (f.shots || 0) + 1;
        f.t = 0.6;
        if (f.shots >= 2) {
          f.shots = 0;
          f.st = 'chase';
          f.cool = 1.9 + Math.random() * 1.5;
        }
      }
      break;
    case 'swing': {
      const w = type === 2 ? 0.75 : 0.45;
      stop();
      if (f.t < w * 0.7) face(12);
      gait(f, 0, dt);
      f.kr = 22;
      if (f.t < w) {
        T[0] = -0.18;
        T[13] = -0.45;
        T[6] = -2.7;
        T[7] = -0.3;
        T[8] = -1.2;
        if (type === 2) T[3] = -2.6;
      } else {
        T[0] = type === 2 ? 0.7 : 0.35;
        T[13] = 0.45;
        T[6] = -0.9;
        T[7] = 0.35;
        T[8] = -0.15;
        if (type === 2) T[3] = -0.9;
        T[9] = -0.5;
        T[11] = 0.5;
      }
      if (f.t > w + 0.05 && !f.did) {
        f.did = true;
        const R = type === 2 ? 3.1 : 2.2,
          d = (type === 2 ? 17 : 8) + f.lv * 0.8;
        noise(0.12, 900, 0.18);
        if (type === 2) {
          G.slamFx?.(f);
          say(f, 'slam');
        }
        for (const q of heroes) {
          const dx = q.p.x - f.p.x,
            dz = q.p.z - f.p.z,
            l = Math.hypot(dx, dz);
          if (l > R || q.p.y - HH - f.p.y > 1.9 || (l > 0.6 && (dx * sin(f.yaw) + dz * cos(f.yaw)) / l < (type === 2 ? -0.2 : 0.35))) continue;
          if (q === S) hurt(d, f.p, { kb: type === 2 ? 11 : 4 });
          else G.tellOne?.(q, { t: 'hurt', d, p: [f.p.x, f.p.y, f.p.z].map((x) => +x.toFixed(2)), k: type === 2 ? 11 : 4 });
        }
      }
      if (f.t > w + 0.5) {
        f.st = 'chase';
        f.cool = (type === 2 ? 1.6 : 0.9) + Math.random() * 0.9;
      }
      break;
    }
    case 'stun':
      stop(4);
      f.kr = 24;
      set(T, -0.25, -0.3, 0.3, -0.5, 0.7, -0.9, -0.3, -0.8, -0.9, -0.35, 0.25, 0.6, 0.25, -0.3, 0, 0.1);
      if (f.t > f.stun) f.st = 'chase';
      break;
    case 'getup':
      act(f, 0, h);
  }
}
const clear = (f, h) => {
  _w.set(f.p.x, f.p.y + 1.4, f.p.z);
  _v.set(h.p.x, h.p.y + 0.1, h.p.z).sub(_w);
  const l = _v.length();
  return cast(_w, _v.divideScalar(l || 1), l) >= l - 0.6;
};
const mimic = (f, dt) => {
  // 참가자 화면: 방장이 알려준 상태의 자세만 재현
  f.t += dt;
  const T = f.T,
    st = f.st;
  f.kr = 15;
  gait(f, st === 'chase' || st === 'guard' ? f.v.length() : 0, dt);
  if (st === 'aim') {
    T[6] = -1.5;
    T[8] = -0.08;
    T[3] = -1.35;
    T[4] = -0.5;
    T[5] = -0.55;
    T[13] = -0.3;
  } else if (st === 'swing') {
    const u = f.t < (f.r.type === 2 ? 0.75 : 0.45);
    T[6] = u ? -2.7 : -0.9;
    T[8] = u ? -1.2 : -0.15;
    T[13] = u ? -0.45 : 0.45;
    T[0] = u ? -0.18 : 0.4;
  } else if (st === 'stun') set(T, -0.25, -0.3, 0.3, -0.5, 0.7, -0.9, -0.3, -0.8, -0.9, -0.35, 0.25, 0.6, 0.25, -0.3, 0, 0.1);
};
const laser = new THREE.LineSegments(
  new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(20 * 6), 3)),
  new THREE.LineBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }),
);
laser.frustumCulled = false;
scene.add(laser);
let scare = 0;
function tick(dt, heroes) {
  let bars = 0,
    las = 0;
  const L = laser.geometry.attributes.position,
    guest = !!net.up;
  scare -= dt;
  for (const f of foes) {
    if (f.st === 'off') continue;
    const dist = Math.hypot(f.p.x - S.p.x, f.p.z - S.p.z);
    if (f.st === 'doll') {
      dollStep(f, dt);
      if (f.st === 'doll') {
        draw(f, dt, dist);
        if (f.hp <= 0 && !guest && (f.gone -= dt) <= 0) {
          dollOff(f);
          f.st = 'off';
        }
        continue;
      }
    }
    if (f.st === 'out') {
      f.st = 'off';
      dust(f.p, 8, 1.4, 0.5, 0x8a8490);
      continue;
    }
    if (guest) {
      f.p.addScaledVector(f.v, dt);
      f.p.lerp(f.tp, 1 - Math.exp(-7 * dt));
      f.yaw += wrap(f.ty - f.yaw) * (1 - Math.exp(-10 * dt));
      if (f.st === 'getup') act(f, dt, null);
      else mimic(f, dt);
    } else {
      if (f.st === 'getup') act(f, dt, null);
      else think(f, dt, heroes);
      f.p.addScaledVector(f.v, dt);
      keepOut(f);
      f.y = damp(f.y, onRoad(f) ? 0 : 0.12, 14, dt);
      f.p.y = f.y;
      if (dist > 420) f.st = 'off';
    }
    // 빠르게 들이받기
    const hs = Math.hypot(S.v.x, S.v.z);
    if (hs > 12 && !(S.dash > 0) && dist < 0.8 && Math.abs(S.p.y - HH - f.p.y) < 1.5 && alive(f) && !(f.ram > 0)) {
      f.ram = 0.6;
      wound(f, hs * 0.9, S.v.x * 0.6, 3, S.v.z * 0.6, 1, 0.5);
      spark(f.p, 8, 4, S.v);
    } else if (dist < 0.75 && dist > 0.01 && Math.abs(S.p.y - HH - f.p.y) < 1.5) {
      const o = (0.75 - dist) / dist;
      f.p.x += (f.p.x - S.p.x) * o;
      f.p.z += (f.p.z - S.p.z) * o;
    }
    f.ram = Math.max(0, (f.ram || 0) - dt);
    pose(f, dt);
    draw(f, dt, dist);
    if (f.st === 'aim' && f.t < 0.9 && (f.aimAt || guest) && las < 20) {
      const a = f.aimAt || S.p;
      L.setXYZ(las * 2, f.p.x + sin(f.yaw) * 0.8, f.p.y + 1.32 * f.r.h, f.p.z + cos(f.yaw) * 0.8);
      L.setXYZ(las++ * 2 + 1, a.x, a.y, a.z);
    }
    if (f.hp > 0 && f.hp < f.max && dist < 60) {
      const y = f.p.y + 2.05 * f.r.h,
        bs = clamp(camera.position.distanceTo(f.p) / 9, 0.22, 1),
        u = clamp(f.hp / f.max, 0, 1);
      for (const [w, c, o] of [
        [1.04, 0x16121c, 0],
        [u, 0xff5a3c, ((u - 1) / 2) * bs],
      ]) {
        _m.makeRotationFromQuaternion(camera.quaternion);
        _v.set(o, 0, w > 1 ? 0 : 0.01).applyQuaternion(camera.quaternion);
        _m.scale(_w.set(w * bs, (w > 1 ? 1.4 : 1) * bs, 1)).setPosition(f.p.x + _v.x, y + _v.y, f.p.z + _v.z);
        barM.setMatrixAt(bars, _m);
        barM.setColorAt(bars++, _c.setHex(c));
      }
    }
    if (scare <= 0 && f.st !== 'guard')
      for (const p of crowd) if (p.st === 'walk' || p.st === 'idle' || p.st === 'wait') if (p.p.distanceToSquared(f.p) < 260) react(p, f.p, 0.62);
  }
  if (scare <= 0) scare = 1.2;
  barM.count = bars;
  barM.instanceMatrix.needsUpdate = true;
  barM.instanceColor.needsUpdate = true;
  laser.geometry.setDrawRange(0, las * 2);
  L.needsUpdate = true;
}
G.slamFx = (f) => {
  _w.set(f.p.x + sin(f.yaw) * 1.4, f.p.y + 0.06, f.p.z + cos(f.yaw) * 1.4);
  ring(_w, V(0, 1, 0), 3, 0.4, 0xffa060);
  dust(_w, 14, 5, 0.5);
  noise(0.4, 220, 0.6);
};
