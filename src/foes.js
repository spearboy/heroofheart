// 적: 시민과 같은 몸과 래그돌을 쓰고 판단만 다르다. 방장이 계산하고 참가자는 따라간다. 종류와 공격의 수치는 foeKinds.js
import * as THREE from 'three';
import { G, HH, PI, S, UP, V, cam, clamp, damp, sin, cos, wrap } from './core.js';
import { act, dollOff, dollStep, draw, foes, gait, holder, keepOut, knock, onRoad, pose, crowd, react } from './people.js';
import { cast } from './rays.js';
import { hurt, number, shoot } from './combat.js';
import { burst, dust, emit, flash, ring, spark, star } from './fx.js';
import { label, net } from './net.js';
import { BASES, N, PITCH, SIDE, near as boxesAt, parks, shore } from './city.js';
import { camera, scene } from './view.js';
import { sfx } from './audio.js';
import { COUNTER, FOE, MOVE, RALLY, calmDown, clang, glint, hits, initFires, lob, muzzle, posed, reachOf, stand, updateFires, wick } from './foeKinds.js';
import { EVID, tele } from './raid.js';

export { foes };
const _v = V(),
  _w = V(),
  _m = new THREE.Matrix4(),
  _c = new THREE.Color(),
  _q = new THREE.Quaternion(),
  FWD = V(0, 0, 1);
// 조절 손잡이. hp 레벨 하나에 늘어나는 체력, crew 사람 하나에 늘어나는 체력, hit 피해 배율, rise 레벨 하나에 늘어나는 피해
export const TUNE = { hp: 0.37, crew: 0.5, hit: 0.43, rise: 0.19 };
export const FRESH = { st: 'guard', t: 0, stun: 0, mark: 0, scared: 0, hop: 0, hv: 0, todo: null, cross: null, umb: false, from: null, wake: false, aimAt: null, fell: false, dead: false, wince: 0, jolt: 0, ohp: 0, h: null, hT: 0, mv: 0, pick: -1, n: 0, step: 0, len: 0, jabs: 0, jabT: 0, pz: 0, numb: 0, tough: 0, buf: 0, rage: false, low: false, bare: false, back: 0, stuck: 0, rallyT: 5, spot: null, seeT: 0, see: false, once: null, prey: null, bit: 0.8 };
export const party = () => 1 + net.players.size;
const targets = () => (G.boss ? [...foes, ...G.marks] : foes); // 레이드 빌런과 그 부속은 시민의 몸을 쓰지 않는 큰 과녁이다 (gimmick.js 의 MARK)
const above = (f, y) => (f.big ? Math.max(0, y - f.p.y - f.tall, f.p.y - y) : Math.abs(f.p.y + 0.9 - y));
export const alive = (f) => f.st !== 'off' && f.st !== 'out' && f.hp > 0;
// 기지 광장, 공원, 서커스 터는 열린 블록이다. 안으로 들어가 싸우고, 서 있는 높이에 걸친 상자만 비킨다 (f.wall 방금 밀어낸 상자, f.wx 그 면이 x 쪽인지)
const openAt = (x, z, i = Math.round(x / PITCH), j = Math.round(z / PITCH)) => (!i && j === -1) || parks.has((i + N) * SIDE + j + N) || BASES.some((b) => b.i === i && b.j === j);
function fence(f) {
  f.wall = null;
  if (!(f.open = openAt(f.p.x, f.p.z))) return keepOut(f);
  shore(f.p, 0.9);
  for (const b of boxesAt(f.p.x, f.p.z, f.p.x, f.p.z)) {
    const x = Math.min(f.p.x - b.x0, b.x1 - f.p.x) + 0.65,
      z = Math.min(f.p.z - b.z0, b.z1 - f.p.z) + 0.65,
      k = Math.min(x, z) - 0.2; // 0.2m 안쪽부터 밀어내고, 그 띠에 있는 동안은 벽을 따라 돈다 (go)
    if (x <= 0 || z <= 0 || b.y1 < 0.6 || b.y0 > 1.6) continue;
    f.wall = b;
    f.wx = x < z;
    if (k > 0) f.wx ? (f.p.x += f.p.x * 2 < b.x0 + b.x1 ? -k : k) : (f.p.z += f.p.z * 2 < b.z0 + b.z1 ? -k : k);
  }
}
let barM, laserM;
export function initFoes() {
  barM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.09), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, fog: false }), foes.length * 2);
  barM.frustumCulled = false;
  barM.renderOrder = 8;
  barM.setColorAt(0, _c.set(0xffffff));
  barM.count = 0;
  scene.add(barM);
  // 조준선: 총마다 가는 빛줄기 하나
  laserM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5),
    new THREE.MeshBasicMaterial({ color: 0xff2a18, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    foes.length,
  );
  laserM.frustumCulled = false;
  laserM.count = 0;
  scene.add(laserM);
  initFires();
  G.foeTick = tick;
  foes.forEach((f, i) => Object.assign(f, { fi: i, hp: 0, max: 1, tp: V() }));
}
// 그 종류의 빈자리가 없으면 돌격수로, 그것도 없으면 아무나 내보낸다. lv 는 1 부터이고 소수도 된다
export function spawnFoe(type, x, z, ev, lv = 1) {
  const free = (t) => foes.find((q) => q.st === 'off' && (t < 0 || q.r.type === t)),
    f = free(type) || free(0) || free(-1);
  if (!f) return null;
  Object.assign(f, FRESH, { cool: 0.8 + Math.random() * 1.4, ev, lv, lit: false, ang: Math.random() * 6.28 });
  f.max = f.hp = Math.round(FOE[f.r.type].hp * (ev === EVID ? 0.52 * (1 + (lv - 1) * 0.13) * (1 + (party() - 1) * 0.35) : (1 + (lv - 1) * TUNE.hp) * (1 + (party() - 1) * TUNE.crew))); // 빌런이 부른 부하는 예전 체력 그대로
  f.p.set(x, 0.12, z);
  f.v.set(0, 0, 0);
  f.y = 0.12;
  f.yaw = Math.random() * 6;
  f.C.fill(0);
  f.home = V(x, 0, z);
  fence(f);
  return f;
}
export function clearFoes(ev) {
  for (const f of foes)
    if (f.st !== 'off' && (!ev || f.ev === ev)) {
      if (f.B) dollOff(f);
      f.st = 'off';
    }
  if (!ev) calmDown();
}
// 앞쪽을 우선해 가장 가까운 적. folk 를 주면 그 시민들 가운데서 고른다
export function nearestFoe(p, dir, r, dot = 0, skip, folk) {
  let b = null,
    bs = 1e9;
  for (const f of folk || targets()) {
    if ((folk ? f.st === 'off' : !alive(f)) || (skip?.has(f) && !f.big)) continue;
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
/* 피해. 참가자는 방장에게 보낸다. o.jab 1 평타, 2 총알: 막히거나 빗나갈 수 있다 */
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
    const ux = l > 0.05 ? dx / l : d.x,
      uz = l > 0.05 ? dz / l : d.z,
      k = o.pull ? -Math.min(6, Math.hypot(o.pull.x - f.p.x, o.pull.z - f.p.z) * 2) : o.kb || 0;
    if (wound(f, dmg * (0.9 + Math.random() * 0.2), ux * k, o.up || 0, uz * k, o.down ? 1 : 0, o.stun || 0.25, o.jab, p) !== false) n++;
  }
  return n;
}
// 0 맞음, 1 막음, 2 피함. 때린 사람의 화면에서 정한다
function guarded(f, jab, from) {
  if (!/guard|chase|aim|swing|block|dodge/.test(f.st)) return 0;
  const dx = from.x - f.p.x,
    dz = from.z - f.p.z,
    l = Math.hypot(dx, dz),
    face = (dx * sin(f.yaw) + dz * cos(f.yaw)) / (l || 1) > 0.25 && from.y - f.p.y < 2.5 + l * 1.2; // 앞쪽 75도. 머리 바로 위는 못 막는다
  if (f.r.type === 3 && !f.bare && !(f.st === 'swing' && f.mv !== 8)) return +face; // 곤봉을 휘두를 때는 방패가 벌어진다
  if (jab === 1 && f.st === 'block') return +face;
  return jab === 1 && f.st === 'dodge' ? 2 : 0;
}
export function wound(f, dmg, kx, ky, kz, down, stun, jab = 0, from = S.p) {
  if (f.big) return G.bossHit(dmg, stun, f);
  const g = jab ? guarded(f, jab, from) : 0;
  if (g === 1) clang(f, kx, kz);
  else if (g) sfx('whoosh', f.p, 0.8, 1.3);
  else number(f.p.clone().setY(f.p.y + 0.9), Math.round(dmg));
  if (net.up) G.tell({ t: 'hit', i: f.fi, d: +dmg.toFixed(1), k: [kx, ky, kz].map((x) => +x.toFixed(1)), w: down, s: stun, ...(jab && { j: jab, b: g }) });
  else harm(f, dmg, kx, ky, kz, down, stun, jab, g);
  if (g) return false;
}
// 경직이 쌓이면 잠시 버틴다. 여럿이 번갈아 때려도 끝없이 굳지 않는다
function stagger(f, s) {
  if (f.numb > 0) return;
  if ((f.pz += s) > (FOE[f.r.type].heavy ? 1 : 1.5)) {
    f.pz = 0;
    f.numb = 2.6;
  }
  Object.assign(f, { st: 'stun', t: 0, stun: s, pick: -1 });
  f.cool = Math.max(f.cool, 0.25);
}
function begin(f, mv) {
  Object.assign(f, { st: MOVE[mv].shots ? 'aim' : 'swing', mv, t: 0, n: 0, did: false, pick: -1, jabs: 0, step: 0 });
}
export function harm(f, dmg, kx, ky, kz, down, stun, jab = 0, g = 0) {
  if (!alive(f)) return;
  const type = f.r.type,
    K = FOE[type];
  f.wake = true;
  if (jab) {
    f.jabs += jab === 2 ? 0.1 : 1;
    f.jabT = 1.1;
  } else f.jabs = 0;
  if (g) {
    f.v.x += kx * 0.4;
    f.v.z += kz * 0.4;
    // 막은 채로 두 번 더 맞으면 되받아친다
    if (g === 1 && jab === 1 && f.jabs >= 2 && f.st !== 'swing' && (f.st !== 'block' || f.t > 0.15)) begin(f, COUNTER);
    return;
  }
  f.hp -= dmg;
  if (f.hp <= 0) {
    f.hp = 0;
    f.gone = 5;
    fallen(f);
    G.foeDown?.(f);
  } else if (!f.low && f.hp < f.max * 0.3) {
    // 얼마 남지 않으면 앞줄은 격분하고 뒷줄은 물러난다
    f.low = true;
    if (K.far || type === 4) f.back = 2.2;
    else f.rage = true;
  }
  if (f.st === 'doll') {
    f.B.chest.applyImpulse({ x: kx * 5, y: ky * 6, z: kz * 5 }, true);
    return;
  }
  if (f.hp <= 0 || (down && !K.heavy && !(f.tough > 0))) {
    f.stun = 0;
    f.pick = -1;
    knock(f, _w.set(kx + 0.01, Math.max(2.5, ky), kz));
    if (f.st !== 'doll' && f.hp <= 0) f.st = 'out';
    return;
  }
  f.v.x += kx;
  f.v.z += kz;
  const m = MOVE[f.mv],
    set = f.st === 'swing' && (m.red || f.mv === COUNTER); // 평타로는 끊기지 않는 공격
  if (jab !== 2 && (K.heavy ? !jab && (down || stun >= 0.5 || (f.st === 'swing' && f.mv === RALLY)) : !(jab && set))) stagger(f, type === 3 && !f.bare && !jab ? Math.max(stun, 1.1) : K.heavy ? stun * 0.7 : stun);
  // 같은 평타만 이어 맞으면 읽고 막거나 빠져나간다
  if (jab && !set && f.jabs >= (f.lv < 1.8 ? 5 : f.lv < 4 ? 4 : 3) - (type === 4) && type !== 2) {
    const back = jab === 2 || K.far || type === 4;
    Object.assign(f, { st: back ? 'dodge' : 'block', t: 0, pick: -1, jabs: 0 });
    if (back) {
      const a = f.yaw + (jab === 2 ? (f.fi % 2 ? 1.5 : -1.5) : PI + (f.fi % 2 ? 0.6 : -0.6));
      f.v.set(sin(a) * 9, 0, cos(a) * 9);
      f.cool = Math.min(f.cool, 0.35);
    }
  }
}
// 동료가 쓰러지면: 대장이면 모두 흔들리고 독려가 풀린다. 아니면 앞줄은 달려들고 뒷줄은 물러난다
function fallen(f) {
  for (const o of foes) {
    if (o === f || o.ev !== f.ev || !alive(o) || o.p.distanceTo(f.p) > 16) continue;
    if (f.r.type === 7) {
      o.buf = 0;
      if (/guard|chase|block/.test(o.st)) Object.assign(o, { st: 'stun', t: 0, stun: 1.3, pick: -1 });
    } else if (FOE[o.r.type].far) o.back = Math.max(o.back, 1);
    else o.cool = Math.min(o.cool, 0.4);
  }
}

/* ───── 판단 ───── */
const say = (f, i, d) => G.tellAll?.({ t: 'fx', i: f.fi, k: i, d });
const turns = new Map(); // 영웅마다 { n 붙어 덤비는 수, r 겨누는 수, t 다음 공격까지, k 맡은 적의 수 }
function countTurns(dt, heroes) {
  for (const k of turns.keys()) if (!heroes.includes(k)) turns.delete(k);
  for (const h of heroes) {
    const q = turns.get(h) || { t: 0 };
    turns.set(h, Object.assign(q, { n: 0, r: 0, k: 0, t: q.t - dt }));
  }
  for (const f of foes) {
    const q = alive(f) && turns.get(f.h);
    if (!q) continue;
    q.k++;
    if (f.pick >= 0 || f.st === 'swing' || f.st === 'aim') FOE[f.r.type].far ? q.r++ : q.n++;
  }
}
const fit = (q) => !(q.down > 0 || q.gasp > 0 || q.hidden),
  flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// 가까우면서 덜 몰린 사람을 고른다. 여럿이 와도 한 사람 앞의 압박이 줄지 않는다
function choose(f, heroes) {
  let b = null,
    bs = 1e9;
  for (const q of heroes) {
    if (!fit(q)) continue;
    const s = flat(q.p, f.p) + (turns.get(q)?.k || 0) * 4 - (q === f.h ? 7 : 0);
    if (s < bs) {
      bs = s;
      b = q;
    }
  }
  f.h = b;
  f.hT = 1.5 + Math.random();
}
const clear = (f, h, p = f.p) => {
  _w.set(p.x, f.p.y + 1.4, p.z);
  _v.set(h.p.x, h.p.y + 0.1, h.p.z).sub(_w);
  const l = _v.length();
  return cast(_w, _v.divideScalar(l || 1), l) >= l - 0.6;
};
// 숨을 자리: 가까운 곳 가운데 영웅이 보이지 않는 곳. 없으면 옆으로 옮길 자리
function hide(f, h) {
  const a = Math.atan2(f.p.x - h.p.x, f.p.z - h.p.z);
  let p;
  for (let i = 0; i < 6; i++) {
    const q = a + (i % 2 ? 1 : -1) * (0.7 + Math.random() * 0.9),
      l = 4 + Math.random() * 6;
    p = V(f.p.x + sin(q) * l, 0, f.p.z + cos(q) * l);
    if (!clear(f, h, p)) break;
  }
  return p;
}
// 화면 밖이면 드물게 덤빈다. 남의 카메라는 모르므로 몸이 보는 쪽으로 어림한다
const seen = (h, f) => Math.abs(wrap(Math.atan2(f.p.x - h.p.x, f.p.z - h.p.z) - (h === S ? cam.yaw : h.yaw))) < 1.1;
const power = (f, d) => d * (f.ev === EVID ? 0.9 + f.lv * 0.09 : TUNE.hit + f.lv * TUNE.rise) * (f.buf > 0 ? 1.25 : 1);
function go(f, tx, tz, sp, dt, look) {
  let dx = tx - f.p.x,
    dz = tz - f.p.z;
  const l = Math.hypot(dx, dz) || 1,
    x = f.p.x - Math.round(f.p.x / PITCH) * PITCH,
    z = f.p.z - Math.round(f.p.z / PITCH) * PITCH;
  dx /= l;
  dz /= l;
  // 건물에 막히면 가까운 모서리로 돌아간다
  const b = f.wall;
  if (b) {
    // 열린 블록의 상자: 가려는 쪽이 막혔으면 목표까지 덜 도는 모서리로 미끄러진다
    const [a, s, t] = f.wx ? ['x', 'z', tz] : ['z', 'x', tx],
      out = f.p[a] * 2 < b[a + 0] + b[a + 1] ? -1 : 1,
      lo = b[s + 0] - 0.8,
      hi = b[s + 1] + 0.8;
    if ((f.wx ? dx : dz) * out < 0) {
      f.turn ??= Math.abs(f.p[s] - lo) + Math.abs(t - lo) < Math.abs(f.p[s] - hi) + Math.abs(t - hi) ? -1 : 1;
      if (f.wx) (dx = 0), (dz = f.turn);
      else (dz = 0), (dx = f.turn);
    } else f.turn = null;
  } else if (!f.open && Math.abs(x) < 14.7 && Math.abs(z) < 14.7) {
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
      if (q < 1.6 && q > 0.01) {
        dx += (ox / q) * (1.6 - q);
        dz += (oz / q) * (1.6 - q);
      }
    }
  sp *= (f.buf > 0 ? 1.25 : 1) * (f.rage ? 1.15 : 1) * Math.min(1, l * 0.8);
  f.v.lerp(_v.set(dx * sp, 0, dz * sp), 1 - Math.exp(-7 * dt));
  if (!look) f.yaw += wrap(Math.atan2(f.v.x, f.v.z) - f.yaw) * (1 - Math.exp(-9 * dt));
}
// 지금 쓸 수 있는 공격. 차례가 아니면 -1
function decide(f, h, hd, high) {
  const K = FOE[f.r.type],
    q = turns.get(h),
    crowd = party() > 1,
    max = K.far ? 1 + (f.lv >= 4) + (high ? 1 : 0) + crowd : 1 + (f.lv >= 1.5) + (f.lv >= 5) + crowd;
  if (q.t > 0 || (K.far ? q.r : q.n) >= max) return -1;
  if (!seen(h, f) && Math.random() < 0.75) {
    f.cool = 0.5;
    return -1;
  }
  if (f.r.type === 7 && f.rallyT <= 0 && foes.some((o) => o !== f && o.ev === f.ev && alive(o) && o.p.distanceTo(f.p) < 15)) return RALLY;
  const L = K.mv.filter((i) => {
    const m = MOVE[i];
    if (m.stone) return (high || f.stuck > 0) && hd > 2.5 && hd < 32 && f.see;
    if (hd < (m.min || 0) || hd > (m.min || m.shots || m.toss ? m.to : K.far ? 3.5 : K.side + 3)) return false;
    return m.shots ? f.see : m.toss ? !high && f.see : !high && !(f.stuck > 0);
  });
  return L.length ? L[(Math.random() * L.length) | 0] : -1;
}
function land(f, m, heroes) {
  for (const q of heroes) {
    const dx = q.p.x - f.p.x,
      dz = q.p.z - f.p.z,
      l = Math.hypot(dx, dz),
      a = dx * sin(f.yaw) + dz * cos(f.yaw);
    // 달려드는 공격은 몸이 코앞에 올 때 맞힌다(닿는 거리에 들자마자 맞혀서 1.6m 앞에 멈춰 서고도 맞았다)
    if (!fit(q) || l > m.r - f.step || (m.go > 9 && a > 1.1) || q.p.y - HH - f.p.y > 1.9 || (l > 0.6 && a / l < m.f)) continue;
    f.did = true;
    const d = +power(f, m.d).toFixed(1);
    if (q === S) hurt(d, f.p, { kb: m.kb });
    else G.tellOne?.(q, { t: 'hurt', d, p: [f.p.x, f.p.y, f.p.z].map((x) => +x.toFixed(2)), k: m.kb, r: +(m.r - f.step).toFixed(2) });
  }
}
function fireShot(f, m, i) {
  const o = muzzle(f, f.mv === 15 && i % 2),
    v = f.aimAt.clone().sub(o).normalize(),
    a = m.fan ? (i - (m.shots - 1) / 2) * m.fan : 0,
    x = v.x;
  v.x = x * cos(a) + v.z * sin(a) + (m.lock ? 0 : (Math.random() - 0.5) * 0.05);
  v.z = v.z * cos(a) - x * sin(a) + (m.lock ? 0 : (Math.random() - 0.5) * 0.05);
  v.normalize().multiplyScalar(m.v);
  const d = +power(f, m.d).toFixed(1);
  shoot(o, v, 0, d);
  G.tellAll?.({ t: 'sh', p: o.toArray().map((x) => +x.toFixed(2)), v: v.toArray().map((x) => +x.toFixed(2)), d });
}
function hurl(f, m, h) {
  const o = f.J.elR.localToWorld(V(0, -0.3, 0.1));
  const d = +power(f, m.d).toFixed(1);
  if (m.stone) {
    const T = clamp(o.distanceTo(h.p) / 19, 0.3, 1.5),
      v = V((h.p.x - o.x) / T, (h.p.y - o.y) / T + 6 * T, (h.p.z - o.z) / T);
    shoot(o, v, 1, d);
    G.tellAll?.({ t: 'sh', p: o.toArray().map((x) => +x.toFixed(2)), v: v.toArray().map((x) => +x.toFixed(2)), d, k: 1 });
    return;
  }
  // 달리는 앞쪽을 반쯤 내다보고 던진다
  const T = clamp(flat(o, h.p) / 13, 0.95, 1.35),
    b = V(h.p.x + clamp(h.v.x, -9, 9) * T * 0.45, 0, h.p.z + clamp(h.v.z, -9, 9) * T * 0.45);
  b.y = onRoad({ p: b }) ? 0 : 0.12;
  lob(o, b, T, 2.4, d);
  G.tellAll?.({ t: 'mo', a: o.toArray().map((x) => +x.toFixed(2)), b: b.toArray().map((x) => +x.toFixed(2)), T: +T.toFixed(2), d });
  sfx('swing', f.p, 0.8, 0.9);
}
function think(f, dt, heroes) {
  const K = FOE[f.r.type],
    T = f.T,
    was = f.t;
  f.t += dt;
  f.cool -= dt * (f.buf > 0 ? 1.4 : 1) * (f.rage ? 1.5 : 1);
  f.rallyT -= dt;
  f.buf -= dt;
  f.numb -= dt;
  f.tough -= dt;
  f.stuck -= dt;
  f.pz = Math.max(0, f.pz - dt * 0.3);
  if ((f.jabT -= dt) <= 0) f.jabs = 0;
  if ((f.hT -= dt) <= 0 || !f.h || !fit(f.h) || !heroes.includes(f.h)) choose(f, heroes);
  const h = f.h,
    hd = h ? flat(h.p, f.p) : 1e9,
    face = (k = 9) => h && (f.yaw += wrap(Math.atan2(h.p.x - f.p.x, h.p.z - f.p.z) - f.yaw) * (1 - Math.exp(-k * dt))),
    stop = (k = 9) => f.v.multiplyScalar(Math.exp(-k * dt)),
    rest = () => {
      f.st = 'chase';
      f.cool = (K.heavy ? 1.5 : 1.1) * clamp(1.45 - f.lv * 0.07, 0.6, 1.4) + Math.random() * 0.8;
      if (K.far && h) f.spot = hide(f, h);
      if (f.r.type === 4) f.back = 0.6; // 베고 빠진다
    };
  f.kr = 13;
  switch (f.st) {
    case 'guard':
      stop();
      gait(f, 0, dt);
      stand(f, true);
      T[2] = sin(f.t * 0.8 + f.fi) * 0.7;
      if (h && (f.wake || hd + Math.max(0, h.p.y - HH - 4) * 0.5 < 26)) {
        f.st = 'chase';
        f.t = 0;
        f.mark = 1;
        for (const o of foes) if (o.ev === f.ev) o.wake = true;
      }
      break;
    case 'chase': {
      if (f.prey && f.hp === f.max) {
        // 이야기 임무: 맞기 전까지는 지킬 사람에게 달려가 때린다
        const d = flat(f.prey, f.p);
        if (d > 1.5) go(f, f.prey.x, f.prey.z, K.run * 0.75, dt);
        else stop();
        gait(f, f.v.length(), dt);
        if (d > 1.9) break;
        f.yaw += wrap(Math.atan2(f.prey.x - f.p.x, f.prey.z - f.p.z) - f.yaw) * (1 - Math.exp(-9 * dt));
        if ((f.bit -= dt) <= 0) (f.bit = 1.5), G.bite?.(), sfx('punch', f.p);
        T[6] = f.bit > 1.2 ? -1.6 : -0.5; // 내지르는 주먹
        T[8] = f.bit > 1.2 ? -0.1 : -1.9;
        break;
      }
      if (!h || hd > 90) {
        f.pick = -1;
        go(f, f.home.x, f.home.z, 2.2, dt);
        gait(f, f.v.length(), dt);
        if (flat(f.home, f.p) < 1.5) {
          f.st = 'guard';
          f.wake = false;
        }
        break;
      }
      const high = h.p.y - HH - f.p.y > 3;
      if ((f.seeT -= dt) <= 0) {
        f.seeT = 0.2;
        f.see = clear(f, h);
      }
      if (f.cool <= 0 && f.pick < 0 && !(f.back > 0) && (f.pick = decide(f, h, hd, high)) >= 0) {
        // 두 번 몰아치고 나면 숨을 고른다. 고른 박자로 끝없이 오는 것보다 밀물과 썰물이 읽히고, 썰물이 반격할 틈이다
        const q = turns.get(h);
        q.t = clamp(1.15 - f.lv * 0.07, 0.42, 1.1) * (party() > 1 ? 0.75 : 1) * ((q.c = (q.c || 0) + 1) % 3 ? 0.55 + 0.3 * Math.random() : 2);
        FOE[f.r.type].far ? q.r++ : q.n++;
        f.lim = 2.2;
      }
      if (f.pick >= 0) {
        // 차례를 얻었다: 닿는 거리까지 파고든다
        const m = MOVE[f.pick];
        if (m.shots || m.toss || m.stone || m.rally || (hd <= m.to && hd >= (m.min || 0) && !high)) {
          begin(f, f.pick);
          break;
        }
        if ((f.lim -= dt) <= 0 || high) {
          f.stuck = 4; // 기지 안마당처럼 들어갈 수 없는 곳에 있으면 잠시 돌을 던진다
          f.pick = -1;
          f.cool = 0.5;
        }
        go(f, h.p.x, h.p.z, K.run, dt);
      } else if (f.back > 0) {
        f.back -= dt;
        go(f, 2 * f.p.x - h.p.x, 2 * f.p.z - h.p.z, K.run * 0.9, dt);
      } else if (K.far) {
        const [a, b] = K.far;
        if (f.spot && (flat(f.spot, f.p) < 0.8 || f.cool < 0.2)) f.spot = null;
        if (hd < a * 0.7) go(f, 2 * f.p.x - h.p.x, 2 * f.p.z - h.p.z, K.run * 0.8, dt, true);
        else if (f.spot) go(f, f.spot.x, f.spot.z, K.run * 0.85, dt);
        else if (hd > b || !f.see) go(f, h.p.x, h.p.z, K.run, dt);
        else {
          const s = f.fi % 2 ? 1 : -1;
          go(f, f.p.x + (h.p.z - f.p.z) * s, f.p.z - (h.p.x - f.p.x) * s, 1.6, dt, true);
        }
      } else if (high) {
        // 닿지 않는 곳에서 쏘는 영웅: 숨어 있다가 때가 되면 나와 돌을 던진다
        const out = f.cool <= 0;
        if (!out && (!f.spot || flat(f.spot, f.p) < 0.8)) f.spot = f.see ? hide(f, h) : f.p.clone();
        if (out && !f.see) go(f, h.p.x, h.p.z, K.run, dt);
        else if (out) go(f, f.p.x + (h.p.z - f.p.z) * (f.fi % 2 ? 1 : -1), f.p.z - (h.p.x - f.p.x) * (f.fi % 2 ? 1 : -1), 2, dt, true);
        else go(f, f.spot.x, f.spot.z, K.run, dt);
      } else {
        // 차례를 기다리며 둘러싼다. 가까운 동료와 각을 벌리며 옆으로 돈다
        let a = Math.atan2(f.p.x - h.p.x, f.p.z - h.p.z),
          push = f.fi % 2 ? 0.3 : -0.3;
        for (const o of foes) {
          if (o === f || o.h !== h || !alive(o) || FOE[o.r.type].far) continue;
          const q = wrap(a - Math.atan2(o.p.x - h.p.x, o.p.z - h.p.z));
          if (Math.abs(q) < 1) push += (q < 0 ? -1 : 1) * (1 - Math.abs(q));
        }
        a += clamp(push, -1, 1) * 0.8;
        const r = K.side + (f.fi % 3) * 0.5,
          near = hd < r + 2.5;
        go(f, h.p.x + sin(a) * r, h.p.z + cos(a) * r, near ? 2.3 : K.run, dt, near);
      }
      const sp = f.v.length();
      gait(f, sp, dt);
      if (sp < 3.2) {
        face(11);
        stand(f, sp < 0.6);
      }
      break;
    }
    case 'aim': {
      const m = MOVE[f.mv],
        fix = m.w - (m.lock || 0.22);
      stop();
      face(f.t < fix ? 12 : 0);
      gait(f, 0, dt);
      posed(f);
      if (h && f.t < fix) (f.aimAt ||= V()).set(h.p.x, h.p.y + 0.1, h.p.z);
      if (f.aimAt && f.n < m.shots && f.t >= m.w + f.n * (m.gap || 0)) fireShot(f, m, f.n++);
      if (f.t > m.e || !f.aimAt) rest();
      break;
    }
    case 'swing': {
      const m = MOVE[f.mv],
        H = hits(m),
        dash = m.go > 9 ? m.w : m.w - 0.15,
        own = f.t > dash && f.t < dash + m.gt + (m.go > 9 ? 0.08 : 0) && !(f.did && m.go > 9) ? m.go : 0;
      stop(14);
      if (f.t < m.w * 0.75) {
        face(12);
        if (m.leap && h) f.len = clamp(hd, 2, m.to);
      } else if (!m.red && H.length > 1) face(4);
      if (m.leap) {
        if (f.t > m.w && f.t < H[0]) f.v.set(sin(f.yaw), 0, cos(f.yaw)).multiplyScalar(f.len / (H[0] - m.w));
        else if (was < H[0] && f.t >= H[0]) f.v.set(0, 0, 0);
      } else if (own) f.v.set(sin(f.yaw), 0, cos(f.yaw)).multiplyScalar(own);
      // 맞을 거리면 맞히기 전 0.2초 동안 무기 끝이 몸에 닿는 데까지 한 발 들어선다(제자리에서 휘둘러 1~2m 앞 허공을 치고도 맞았다). 들어선 만큼은 판정에서 빼서 피하기는 그대로다
      const left = H[f.n] - f.t,
        go = h && left > 0 && left < 0.2 && m.r && !m.leap && !(m.go > 9) && hd - own * left < m.r - f.step;
      if (go) f.v.set(sin(f.yaw), 0, cos(f.yaw)).multiplyScalar(clamp((hd - (K.near || 1)) / Math.max(left, dt), 0, 12));
      gait(f, m.go > 9 && f.t > m.w && f.t < m.w + m.gt ? m.go : 0, dt);
      posed(f);
      if (m.go > 9) {
        if (!f.did && f.t >= m.w && f.t < m.w + m.gt + 0.08) land(f, m, heroes);
      } else if (f.n < H.length && f.t >= H[f.n]) {
        f.n++;
        if (m.rally) {
          f.rallyT = 13;
          for (const o of foes) if (alive(o) && o.ev === f.ev && o.p.distanceTo(f.p) < 18) o.buf = 8;
        } else if (m.toss || m.stone) h && hurl(f, m, h);
        else land(f, m, heroes);
        if (m.slam) {
          G.slamFx?.(f);
          say(f, 'slam');
        }
      }
      if (go || f.step) f.step += (f.v.length() - own) * dt; // 이번 프레임에 움직일 몫은 다음 판정부터 센다
      if (f.t > m.e) rest();
      break;
    }
    case 'block':
      stop();
      face(8);
      gait(f, 0, dt);
      posed(f);
      if (f.t > 0.65) h && hd < 3 ? begin(f, COUNTER) : (f.st = 'chase');
      break;
    case 'dodge':
      stop(3);
      gait(f, 0, dt);
      posed(f);
      if (f.t > 0.42) f.st = 'chase';
      break;
    case 'stun':
      stop(4);
      posed(f);
      if (f.t > f.stun) f.st = 'chase';
      break;
    case 'getup':
      act(f, 0, h);
  }
}
// 참가자 화면: 방장이 알려준 상태의 자세만 재현한다
const mimic = (f, dt) => {
  f.t += dt;
  f.kr = 15;
  const sp = f.st === 'chase' || f.st === 'guard' ? f.v.length() : 0;
  gait(f, sp, dt);
  if (f.st !== 'chase' && f.st !== 'guard') posed(f);
  else if (sp < 3.2) stand(f, sp < 0.6);
  if (f.st === 'aim' && f.h && f.t < MOVE[f.mv].w - (MOVE[f.mv].lock || 0.22)) (f.aimAt ||= V()).set(f.h.p.x, f.h.p.y + 0.1, f.h.p.z);
};
/* 예고와 움직임의 연출. 상태와 시간만 보고 그리므로 모든 화면에서 같다 */
function show(f, was, dt) {
  const m = MOVE[f.mv];
  if (f.st === 'swing') {
    if (was < 0.04 && f.t >= 0.04) glint(f);
    if (m.leap) {
      const u = (f.t - m.w) / (m.hit[0] - m.w);
      f.hop = u > 0 && u < 1 ? 10 * u * (1 - u) : 0;
    }
    if (m.toss && f.t < m.w) wick(f, dt);
    for (const t of hits(m))
      if (was < t && f.t >= t) {
        if (m.rally) {
          ring(_w.set(f.p.x, f.p.y + 0.1, f.p.z), UP, 9, 0.7, 0xffa030);
          flash(_w, 0xffa030, 1.2);
          sfx('horn', f.p, 1, 0.8);
        } else sfx('swing', f.p, 0.9, m.red ? 0.75 : 1);
      }
    if (m.red && f.t < (m.leap ? m.hit[0] : m.w)) {
      const u = f.t / (m.leap ? m.hit[0] : m.w),
        l = m.leap ? f.len * (1 - clamp((f.t - m.w) / (m.hit[0] - m.w), 0, 1)) : 0,
        y = f.p.y + 0.05;
      if (m.go) tele(1, f.p.x, y, f.p.z, f.yaw, 1.3, m.go * m.gt + m.r, u, 0xff4a2a);
      else if (m.leap) tele(0, f.p.x + sin(f.yaw) * l, y, f.p.z + cos(f.yaw) * l, 0, m.r, 0, u, 0xff4a2a);
      else tele(2, f.p.x, y, f.p.z, f.yaw, m.r, 2 * Math.acos(m.f), u, 0xff4a2a);
    }
  }
  // 나를 노리는 공격이 화면 밖에서 오면 발밑에 그쪽을 가리키는 부채꼴이 뜬다
  if ((f.st === 'swing' || f.st === 'aim') && f.h === S && f.t < m.w && !m.rally && !seen(S, f)) tele(2, S.p.x, S.p.y - HH + 0.07, S.p.z, Math.atan2(f.p.x - S.p.x, f.p.z - S.p.z), 1.9, 0.8, f.t / m.w, 0xff5a3a);
  const on = f.buf > 0;
  if (on && !f.lit) star(_w.set(f.p.x, f.p.y + 1.9 * f.r.h, f.p.z), 0.45, 0xffb040, 0.3);
  f.lit = on;
  if (on && Math.random() < dt * 9) emit(_w.set(f.p.x + (Math.random() - 0.5) * 0.7, f.p.y + 0.3 + Math.random(), f.p.z + (Math.random() - 0.5) * 0.7), _v.set(0, 1.6, 0), { k: 1, c: 0xffa030, size: 0.05, life: 0.6, drag: 0.5, a: 1 });
  if (f.rage && Math.random() < dt * 7) emit(_w.set(f.p.x + (Math.random() - 0.5) * 0.5, f.p.y + 1.7 * f.r.h, f.p.z + (Math.random() - 0.5) * 0.5), _v.set(0, 1, 0), { k: 0, c: 0x7a1c14, size: 0.25, life: 0.6, grow: 1, drag: 1, a: 0.5 });
}
/* 모의 전투와 점검이 보는 값: 맞기까지 남은 초와 닿는 거리 */
export const tell = (f) => {
  const m = MOVE[f.mv];
  if (f.st === 'aim') return f.n < m.shots ? { left: m.w + f.n * (m.gap || 0) - f.t, r: 0, at: f.aimAt } : null;
  if (f.st !== 'swing' || !m.r) return null;
  const t = hits(m).find((x) => x > f.t);
  if (!t) return null;
  return { left: t - f.t, r: reachOf(m), at: m.leap ? V(f.p.x + sin(f.yaw) * f.len, 0, f.p.z + cos(f.yaw) * f.len) : null };
};
/* 통신: 상태 번호 뒤에 공격 번호, 깃발, 노리는 사람, 도약 거리를 한 정수로 묶는다 */
export const packFoe = (f, st) => {
  let who = 0;
  if (f.h && f.h !== S) for (const [id, q] of net.players) if (q.R.S === f.h) who = id;
  return st | (f.mv << 4) | ((f.bare ? 1 : 0) << 9) | ((f.buf > 0 ? 1 : 0) << 10) | ((f.rage ? 1 : 0) << 11) | (who << 12) | (Math.round(f.len) << 15);
};
// 휘두르는 상태(3)에는 몸짓이 있는 공격만 온다
export const okFoe = (n) => Number.isInteger(n) && n >= 0 && n < 1 << 19 && !!MOVE[(n >> 4) & 31] && ((n & 15) !== 3 || !!MOVE[(n >> 4) & 31].p);
export function unpackFoe(f, n) {
  const who = (n >> 12) & 7;
  f.mv = (n >> 4) & 31;
  f.bare = !!((n >> 9) & 1);
  f.buf = (n >> 10) & 1;
  f.rage = !!((n >> 11) & 1);
  f.h = who === net.id ? S : (net.players.get(who)?.R.S ?? null);
  f.len = n >> 15;
}
let scare = 0;
function tick(dt, heroes) {
  let bars = 0,
    las = 0;
  const guest = !!net.up;
  scare -= dt;
  if (!guest) countTurns(dt, heroes);
  updateFires(dt);
  for (const f of foes) {
    const lead = f.r.type === 7;
    if (f.tag) f.tag.visible = false;
    if (f.st === 'off') continue;
    if (f.hp < f.ohp) {
      // 깎인 체력은 모든 화면이 안다. 평타에 밀리지 않는 큰 적(파괴자, 행동대장)은 이 움찔이 맞았다는 유일한 표시라 더 크고 길며, 맞는 순간 절반은 바로 꺾인다
      const a = (f.jolt = FOE[f.r.type].heavy ? 0.34 : 0.2) / 0.2;
      if (f.st === 'stun') guest && (f.t = 0); // 참가자 화면: 굳은 채 다시 맞아도 자세가 새로 꺾인다(방장 화면은 stagger 가 시간을 되돌린다)
      else if (a > 1 && f.st !== 'getup' && f.st !== 'doll') (f.C[0] -= 0.07 * a), (f.C[1] -= 0.12 * a), (f.C[13] += (f.fi % 2 ? 0.14 : -0.14) * a);
    }
    f.ohp = f.hp;
    if (f.hp <= 0 && !f.dead) {
      // 쓰러지는 것을 본 둘레의 동료가 그쪽을 돌아보며 움찔한다. 자세만이고 판단은 fallen 이 한다. 체력은 모든 화면이 아는 값이라 참가자 화면에서도 같다
      f.dead = true;
      for (const o of foes) if (o !== f && alive(o) && o.ev === f.ev && o.p.distanceToSquared(f.p) < 120) (o.wince = 0.5 + (o.fi % 3) * 0.08), (o.wy = Math.atan2(f.p.x - o.p.x, f.p.z - o.p.z));
    }
    const dist = Math.hypot(f.p.x - S.p.x, f.p.z - S.p.z);
    if (f.st === 'doll') {
      if (f.r.type === 3 && !f.bare && holder(f)) {
        // 사슬에 묶이면 방패가 떨어져 나간다
        f.bare = true;
        burst(_w.set(f.p.x, f.p.y + 0.4, f.p.z), 10, { c: 0x8a3030, sp: 4, size: 0.1, life: 0.5, g: 12, a: 1 });
        sfx('clank', f.p, 1.4, 0.7);
      }
      dollStep(f, dt);
      if (f.st === 'doll') {
        draw(f, dt, dist);
        if (f.hp <= 0 && !guest && !holder(f) && (f.gone -= dt) <= 0) {
          dollOff(f);
          f.st = 'off';
        }
        continue;
      }
      f.tough = 3.5; // 일어난 뒤 잠시는 다시 넘어지지 않는다
    }
    if (f.st === 'out') {
      f.st = 'off';
      dust(f.p, 8, 1.4, 0.5, 0x8a8490);
      continue;
    }
    const was = f.t,
      st = f.st;
    if (guest) {
      f.p.addScaledVector(f.v, dt);
      f.p.lerp(f.tp, 1 - Math.exp(-7 * dt));
      f.y = f.p.y;
      f.yaw += wrap(f.ty - f.yaw) * (1 - Math.exp(-10 * dt));
      if (f.st === 'getup') act(f, dt, null);
      else mimic(f, dt);
    } else {
      if (f.st === 'getup') act(f, dt, null);
      else think(f, dt, heroes);
      f.p.addScaledVector(f.v, dt);
      fence(f);
      f.y = damp(f.y, onRoad(f) ? 0 : 0.12, 14, dt);
      f.p.y = f.y;
      if (dist > 420) f.st = 'off';
    }
    if (f.st !== 'swing' && f.hop > 0) f.hop = Math.max(0, f.hop - dt * 9);
    show(f, f.st === st ? was : 0, dt);
    // 빠르게 들이받기
    const hs = Math.hypot(S.v.x, S.v.z),
      near = Math.min(0.75, S.atk?.near || 0.75); // 평타가 닿는 자리가 더 가까우면(올려치기) 그만큼은 붙게 둔다
    if (hs > 12 && !(S.dash > 0) && dist < 0.8 && Math.abs(S.p.y - HH - f.p.y) < 1.5 && alive(f) && !(f.ram > 0)) {
      f.ram = 0.6;
      wound(f, hs * 0.9, S.v.x * 0.6, 3, S.v.z * 0.6, 1, 0.5);
      spark(f.p, 8, 4, S.v);
    } else if (dist < near && dist > 0.01 && Math.abs(S.p.y - HH - f.p.y - f.hop) < 1.5) {
      const o = (near - dist) / dist;
      f.p.x += (f.p.x - S.p.x) * o;
      f.p.z += (f.p.z - S.p.z) * o;
    }
    f.ram = Math.max(0, (f.ram || 0) - dt);
    if (f.jolt > 0 && ((f.jolt -= dt), f.st !== 'stun' && f.st !== 'getup')) {
      // 굳지 않고 버티는 적(파괴자, 붉은 공격을 하는 중)도 맞은 티는 난다: 고개가 젖혀지고 어깨가 돌아간다
      const k = Math.max(0, f.jolt) / 0.2,
        T = f.T;
      T[0] -= 0.14 * k;
      T[1] -= 0.25 * k;
      T[13] += (f.fi % 2 ? 0.28 : -0.28) * k;
    }
    if (f.wince > 0 && ((f.wince -= dt), f.st === 'chase' || f.st === 'guard')) {
      const k = Math.min(1, f.wince / 0.18),
        T = f.T;
      f.kr = 30; // 움찔은 빠르다
      T[0] -= 0.3 * k; // 허리가 뒤로 빠지고
      T[2] = clamp(wrap(f.wy - f.yaw), -1.2, 1.2) * k; // 쓰러진 쪽으로 고개가 돌고
      T[4] += 0.35 * k; // 어깨가 솟으며 팔꿈치가 벌어지고
      T[7] -= 0.35 * k;
      T[9] -= 0.22 * k; // 무릎이 움츠러든다
      T[10] -= 0.22 * k;
      T[11] += 0.45 * k;
      T[12] += 0.45 * k;
    }
    pose(f, dt);
    draw(f, dt, dist);
    if (f.st === 'aim' && f.aimAt && f.t < MOVE[f.mv].w) {
      const a = muzzle(f),
        far = f.mv === 13,
        u = f.t / MOVE[f.mv].w,
        l = _v.copy(f.aimAt).sub(a).length();
      _w.setScalar(far ? 0.035 + 0.05 * u * u : 0.022);
      _w.z = l;
      laserM.setMatrixAt(las++, _m.compose(a, _q.setFromUnitVectors(FWD, _v.divideScalar(l || 1)), _w));
      if (far && Math.random() < dt * 9) star(a, 0.3 + u * 0.5, 0xff3a20, 0.12); // 조준경이 번득인다
    }
    if (f.hp > 0 && (f.hp < f.max || lead) && dist < 60) {
      const y = f.p.y + f.hop + (lead ? 2.2 : 2.05) * f.r.h,
        bs = clamp(camera.position.distanceTo(f.p) / 9, 0.22, 1) * (lead ? 1.35 : 1),
        u = clamp(f.hp / f.max, 0, 1);
      for (const [w, c, o] of [
        [1.04, lead ? 0x6a4a12 : 0x16121c, 0],
        [u, f.buf > 0 ? 0xffa030 : f.rage ? 0xff2a18 : 0xff5a3c, ((u - 1) / 2) * bs],
      ]) {
        _m.makeRotationFromQuaternion(camera.quaternion);
        _v.set(o, 0, w > 1 ? 0 : 0.01).applyQuaternion(camera.quaternion);
        _m.scale(_w.set(w * bs, (w > 1 ? 1.4 : 1) * bs, 1)).setPosition(f.p.x + _v.x, y + _v.y, f.p.z + _v.z);
        barM.setMatrixAt(bars, _m);
        barM.setColorAt(bars++, _c.setHex(c));
      }
      if (lead) {
        f.tag ||= label(FOE[7].ko, 0xffc04a);
        f.tag.visible = true;
        f.tag.position.set(f.p.x, y + 0.2 * bs, f.p.z);
      }
    }
    if (scare <= 0 && f.st !== 'guard')
      for (const p of crowd) if (p.st === 'walk' || p.st === 'idle' || p.st === 'wait') if (p.p.distanceToSquared(f.p) < 260) react(p, f.p, 0.62);
  }
  if (scare <= 0) scare = 1.2;
  barM.count = bars;
  barM.instanceMatrix.needsUpdate = true;
  barM.instanceColor.needsUpdate = true;
  laserM.count = las;
  laserM.instanceMatrix.needsUpdate = true;
}
G.slamFx = (f) => {
  _w.set(f.p.x + sin(f.yaw) * 1.4, f.p.y + 0.06, f.p.z + cos(f.yaw) * 1.4);
  ring(_w, V(0, 1, 0), 3, 0.4, 0xffa060);
  dust(_w, 14, 5, 0.5);
  sfx('landhard', _w);
};
export * as kinds from './foeKinds.js'; // 점검용
