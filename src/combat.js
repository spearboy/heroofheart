// 전투: 체력, 평타 연속기, 스킬 1~4, 사슬 잡기, 투사체, 익수와 쓰러짐
import * as THREE from 'three';
import { $, CALM, G, HH, PI, S, UP, V, cam, clamp, cos, lerp, sin, wrap } from './core.js';
import { D, me } from './stats.js';
import { aim, releaseAll, ropeSound } from './moves.js';
import { HC, castFx, dropFx, hitFx } from './heroFx.js';
import { K, burst, clearFx, dust, emit, fire, flash, ring, rv, slash, spark, star, surface } from './fx.js';
import { shock } from './impact.js';
import { noise, tone } from './audio.js';
import { msg } from './hud.js';
import { camera, scene } from './view.js';
import { cast } from './rays.js';
import { alive, strike, nearestFoe, wound } from './foes.js';
import { carry, crowd, holder, lead, leash, limp, sway, tie, toss } from './people.js';
import { walkers } from './cars.js';
import { before } from './physics.js';
import { SEA, shore } from './city.js';
import { jackCar, nearestBase, startTug } from './events.js';
import { skillAt } from './craft.js';

/* ───── 스킬 20종: 틀은 8가지, 수치와 연출은 영웅마다 다르다 ───── */
export const SK = [
  [
    { ko: '불사슬 휘감기', k: 'cone', r: 6.5, arc: 2.8, dmg: 1.7, kb: 6, cd: 5 },
    { ko: '화염 폭발', k: 'nova', r: 6.5, dmg: 2.3, up: 6, down: 1, cd: 9 },
    { ko: '작열 지대', k: 'zone', r: 5, t: 5, dmg: 0.55, cd: 14 },
    { ko: '업화 강림', k: 'rain', r: 13, n: 9, dmg: 1.7, cd: 30 },
  ],
  [
    { ko: '강철 어퍼', k: 'cone', r: 3.4, arc: 1.8, dmg: 2.4, kb: 4, up: 9, down: 1, cd: 6 },
    { ko: '지진 타격', k: 'nova', r: 8.5, dmg: 1.8, up: 3, stun: 1.6, cd: 10 },
    { ko: '증기 장갑', k: 'buff', t: 8, guard: 0.6, heal: 0.18, cd: 18 },
    { ko: '거신의 일격', k: 'cone', r: 10, arc: 1.3, dmg: 4.6, kb: 15, up: 6, down: 1, cd: 28 },
  ],
  [
    { ko: '칼날 바람', k: 'cone', r: 12, arc: 0.8, dmg: 2.5, kb: 7, cd: 5 },
    { ko: '회오리', k: 'zone', r: 5.5, t: 4, dmg: 0.75, pull: 9, cd: 12 },
    { ko: '순풍 베기', k: 'dash', d: 13, r: 2.2, dmg: 2.4, cd: 8 },
    { ko: '태풍의 눈', k: 'nova', r: 13, dmg: 4.4, up: 12, down: 1, cd: 27 },
  ],
  [
    { ko: '번개 질주', k: 'dash', d: 15, r: 2, dmg: 1.5, stun: 0.8, cd: 5 },
    { ko: '연쇄 방전', k: 'chain', r: 17, n: 5, dmg: 1.6, stun: 0.9, cd: 9 },
    { ko: '과부하', k: 'buff', t: 8, haste: 1.6, cd: 17 },
    { ko: '천둥 낙하', k: 'rain', r: 14, n: 11, dmg: 1.5, stun: 0.6, cd: 28 },
  ],
  [
    { ko: '별빛 창', k: 'cone', r: 22, arc: 0.3, dmg: 2.2, kb: 5, cd: 5 },
    { ko: '중력장', k: 'zone', r: 7, t: 3.5, dmg: 0.45, pull: 14, cd: 13 },
    { ko: '성좌 방패', k: 'buff', t: 7, guard: 0.5, heal: 0.3, cd: 19 },
    { ko: '유성우', k: 'rain', r: 16, n: 15, dmg: 1.3, cd: 30 },
  ],
];
// 평타 연속기: 영웅마다 손발 순서와 박자가 다르다. [동작, 시간, 배율, 사거리, 마무리]
export const COMBO = [
  [
    ['whipR', 0.42, 1, 3.4],
    ['whipL', 0.4, 1, 3.4],
    ['R', 0.34, 1.1, 2.4],
    ['spin', 0.62, 1.9, 3.6, 1],
  ],
  [
    ['R', 0.5, 1.15, 2.5],
    ['L', 0.48, 1.15, 2.5],
    ['upper', 0.58, 1.5, 2.5],
    ['slam', 0.78, 2.4, 3.6, 1],
  ],
  [
    ['kickR', 0.38, 1.1, 2.7],
    ['kickL', 0.36, 1.1, 2.7],
    ['spinK', 0.52, 1.5, 2.9],
    ['palm2', 0.56, 2, 3.2, 1],
  ],
  [
    ['L', 0.24, 0.75, 2.3],
    ['R', 0.22, 0.75, 2.3],
    ['L', 0.22, 0.75, 2.3],
    ['kickR', 0.32, 1, 2.6],
    ['spinK', 0.46, 1.7, 2.9, 1],
  ],
  [
    ['palmR', 0.4, 1, 3],
    ['palmL', 0.38, 1, 3],
    ['spinK', 0.5, 1.2, 2.8],
    ['palm2', 0.6, 1.8, 3.6, 1],
  ],
];
Object.assign(S, { iv: 0, sk: [0, 0, 0, 0], buff: null, atk: null, cast: null, combo2: 0, comboT: 0, dash: 0, down: 0, gasp: 0, flin: 0, tug: 0, hookT: 0, hold: null, tossT: 0 });
export const busy = () => S.down > 0 || S.gasp > 0;
const zones = [],
  rains = [],
  _d = V(),
  _p = V(),
  _w = V();
const front = (o = _d) => o.set(sin(cam.yaw), 0, cos(cam.yaw)),
  col = () => G.me.ch.col[4];

export { hitFx };
const say = (i) => tone([130, 90, 420, 700, 560][G.me.ci] * (1 + i * 0.12), [60, 45, 210, 160, 900][G.me.ci], 0.12, ['sawtooth', 'square', 'sine', 'sawtooth', 'triangle'][G.me.ci], 0.08);

/* ───── 평타 ───── */
export function attack() {
  if (busy() || S.cast || S.tug || S.rope.on || full()) return;
  if (S.atk) {
    if (S.atk.t / S.atk.dur > 0.45) S.atk.queue = true;
    return;
  }
  const L = COMBO[G.me.ci],
    n = S.comboT > 0 ? S.combo2 % L.length : 0,
    [mv, dur, mul, reach, fin] = L[n],
    t = nearestFoe(S.p, front(), 7.5, 0.35);
  S.atk = { n, mv, t: 0, dur: dur / D.speed / (S.buff?.haste || 1), mul, reach, fin, hit: false };
  S.atkN = (S.atkN || 0) + 1;
  S.combo2 = n + 1;
  S.comboT = 1.1;
  const d = t ? _d.set(t.p.x - S.p.x, 0, t.p.z - S.p.z) : front(),
    l = d.length() || 1;
  S.face = Math.atan2(d.x, d.z);
  const go = t ? clamp((l - 1.35 - (t.rad || 0)) / 0.16, 0, 24) : 4;
  S.v.x = (d.x / l) * go;
  S.v.z = (d.z / l) * go;
  if (!S.ground) S.v.y = Math.max(S.v.y, t && !t.big ? clamp((t.p.y + HH - S.p.y) * 4, -6, 6) : 2);
  S.dash = 0.14;
  noise(0.1, 1500 + n * 300, 0.12);
}
function land(a) {
  a.hit = true;
  const d = _d.set(sin(S.face), 0, cos(S.face)),
    n = strike(S.p, d, a.reach, a.fin ? 2.6 : 1.7, D.dmg * a.mul, { kb: a.fin ? 9 : 2.6, up: a.fin ? 4.5 : 0, down: a.fin, stun: 0.35 });
  const p = V().copy(S.p).addScaledVector(d, 1.25);
  p.y += /kick|spinK/.test(a.mv) ? 0.25 : a.mv === 'slam' ? -HH + 0.15 : 0.5;
  if (n || a.fin) hitFx(G.me.ci, p, d, a.fin ? 2 : 1);
  if (a.mv === 'slam') shock(p, UP, 0.5);
  else if (n) shock(p, d, 0.14, false);
  if (n) {
    G.shake = Math.max(G.shake, a.fin ? 0.5 : 0.2);
    G.stop = a.fin ? 0.075 : 0.035; // 타격 순간 멈칫
    say(a.n);
    noise(0.12, a.fin ? 320 : 700, a.fin ? 0.6 : 0.35);
  }
}
export function dodge() {
  if (busy() || S.tug || !S.ground || (S.dodgeCd || 0) > 0 || S.hold?.spin) return;
  const d = S.wish.lengthSq() ? _d.copy(S.wish) : front().negate();
  S.atk = S.cast = null;
  S.v.x = d.x * 17;
  S.v.z = d.z * 17;
  S.dash = 0.2;
  S.iv = 0.38;
  S.roll = 0.42;
  S.dodgeCd = 0.75;
  dust(V(S.p.x, S.p.y - HH + 0.06, S.p.z), 8, 3, 0.25);
  noise(0.18, 1000, 0.2);
}

/* ───── 스킬 ───── */
export function useSkill(i) {
  const q = skillAt(i);
  if (!q || busy() || S.cast || S.tug || S.mode !== 'play' || full()) return;
  if (S.sk[i] > 0) return msg(`${q.ko} ${Math.ceil(S.sk[i])}초 남음`);
  S.sk[i] = q.cd * D.cdr;
  S.atk = null;
  S.cast = { i, k: q.k, t: 0, dur: q.k === 'buff' ? 0.7 : i === 3 ? 0.95 : 0.55, hit: false };
  S.castN = (S.castN || 0) + 1;
  const t = nearestFoe(S.p, front(), 24, 0.2);
  S.face = t && q.k !== 'dash' ? Math.atan2(t.p.x - S.p.x, t.p.z - S.p.z) : cam.yaw;
  msg(q.ko);
  tone(200, 800, 0.35, 'sawtooth', 0.05);
}
const at = (p, y) => V(p.x, y ?? p.y, p.z);
function fire4(c) {
  c.hit = true;
  const q = skillAt(c.i),
    up = me().up[c.i],
    ci = G.me.ci,
    d = V(sin(S.face), 0, cos(S.face)),
    dmg = D.dmg * D.skill * q.dmg * (G.me.S.over > 0 ? 1.2 : 1),
    foot = at(S.p, S.p.y - HH + 0.08),
    big = c.i === 3;
  flash(S.p, col(), big ? 2 : 1.1);
  G.shake = Math.max(G.shake, big ? 0.8 : 0.35);
  noise(big ? 0.8 : 0.35, big ? 260 : 700, big ? 0.7 : 0.4);
  if (up) {
    // 강화할수록 기운이 크게 터진다
    burst(S.p, up * 5, { c: col(), sp: 3 + up * 0.6, size: 0.08 + up * 0.008, life: 0.7, drag: 2, add: 1 });
    if (up > 4) ring(foot, UP, 2 + up * 0.35, 0.45, up > 9 ? 0xffffff : col());
  }
  if (q.k === 'cone') {
    strike(S.p, d, q.r, q.arc, dmg, q);
    castFx(G.me, c.i, { q });
    shock(foot.addScaledVector(d, 1.6), UP, big ? 1.2 : 0.35);
  } else if (q.k === 'nova') {
    strike(S.p, d, q.r, 7, dmg, q);
    castFx(G.me, c.i, { q });
    shock(foot, UP, big ? 1.4 : 0.8);
    if (S.ground && q.up > 8) S.v.y = 9;
  } else if (q.k === 'dash') {
    const from = S.p.clone(),
      go = Math.min(q.d, cast(S.p, d, q.d + 1) - 0.8);
    S.v.set((d.x * go) / 0.22, Math.max(S.v.y, 0), (d.z * go) / 0.22);
    S.dash = 0.22;
    S.iv = 0.4;
    for (let u = 0; u <= go; u += 2) strike(from.clone().addScaledVector(d, u), d, q.r + 0.6, 7, dmg, { ...q, once: S.castN });
    castFx(G.me, c.i, { q, go });
  } else if (q.k === 'chain') {
    let p = S.p.clone();
    const hit = new Set(),
      hits = [];
    for (let i = 0; i < q.n; i++) {
      const t = nearestFoe(p, null, i ? 9 : q.r, 0, hit);
      if (!t) break;
      hit.add(t);
      const e = V(t.p.x, t.p.y + 1.1, t.p.z);
      strike(at(t.p, t.p.y + 1), d, 0.6, 7, dmg * 0.85 ** i, q);
      hits.push(e);
      p = e;
    }
    castFx(G.me, c.i, { q, hits });
  } else if (q.k === 'zone') {
    const t = nearestFoe(S.p, front(), 16, 0.2),
      p = t ? at(t.p, t.p.y) : at(S.p, foot.y).addScaledVector(d, 5);
    zones.push({ p, q, t: q.t, n: 0, dmg, ci });
    castFx(G.me, c.i, { q, at: p });
  } else if (q.k === 'rain') {
    const p = at(S.p, foot.y).addScaledVector(d, 6);
    rains.push({ p, q, n: q.n, t: 0, dmg, ci });
    castFx(G.me, c.i, { q, at: p });
  } else if (q.k === 'buff') {
    S.buff = { ...q, t: q.t };
    if (q.heal) S.hp = Math.min(S.hpMax, S.hp + S.hpMax * q.heal);
    castFx(G.me, c.i, { q });
  }
}

/* ───── 사슬 잡기 ───── */
export function throwHook() {
  if (S.hold) return windup(S, cam.yaw);
  if (busy() || S.cast || S.atk || S.hook.on || S.tug || S.rope.on || S.mode !== 'play') return;
  const d = front(),
    car = jackCar();
  let best = nearestFoe(S.p, d, D.grab, 0.55, { has: holder }),
    c = null;
  if (car) {
    const t = car.b.translation(),
      l = Math.hypot(t.x - S.p.x, t.z - S.p.z),
      a = ((t.x - S.p.x) * d.x + (t.z - S.p.z) * d.z) / (l || 1);
    if (l < D.grab + 12 && a > 0.6) c = car;
  }
  const h = S.hook;
  if (!best && !c && !G.boss) best = nearestFoe(S.p, d, D.grab, 0.55, { has: (p) => p.r.gentle || holder(p) }, crowd); // 적이 없으면 앞쪽 시민. 어린이와 어르신은 잡지 않는다
  h.on = true;
  h.zip = h.done = false;
  h.t = 0;
  h.hand = 'R';
  h.L = h.min = 1;
  S.hookT = 0.5;
  S.hookN = (S.hookN || 0) + 1;
  ropeSound();
  S.face = cam.yaw;
  if (c) {
    h.car = c;
    h.foe = null;
    const t = c.b.translation();
    h.a.set(t.x, t.y + 0.7, t.z);
    S.face = Math.atan2(t.x - S.p.x, t.z - S.p.z);
    return;
  }
  h.car = null;
  h.foe = best;
  if (best) {
    h.a.set(best.p.x, best.p.y + (best.big ? best.tall * 0.55 : 1.1), best.p.z);
    S.face = Math.atan2(best.p.x - S.p.x, best.p.z - S.p.z);
  } else {
    const a = aim();
    h.a.copy(S.p).addScaledVector(a, Math.min(D.grab, cast(S.p, a, D.grab)));
    h.a.y = Math.max(0.1, h.a.y);
  }
}
function hookStep(dt) {
  const h = S.hook;
  S.hookT = Math.max(0, S.hookT - dt);
  if (!h.on) return;
  h.t += dt;
  if (S.hold) return;
  if (h.car) {
    const t = h.car.b.translation();
    h.a.set(t.x, t.y + 0.7, t.z);
    if (!S.tug && h.t > 0.16 && !startTug(h.car)) S.hookT = 0;
    if (S.tug) S.hookT = 0.2;
  } else if (h.foe && h.t > 0.15) {
    if (!h.done) {
      h.done = true;
      const l = Math.hypot(h.foe.p.x - S.p.x, h.foe.p.z - S.p.z);
      _d.set(h.foe.p.x - S.p.x, 0, h.foe.p.z - S.p.z).divideScalar(l || 1);
      hitFx(G.me.ci, h.a.clone(), _d, 0.8);
      if (h.foe.big) {
        // 레이드 빌런에게는 내가 날아간다
        S.v.copy(_w.copy(h.a).sub(S.p)).multiplyScalar(3.4);
        S.v.y = Math.max(S.v.y, 3);
        S.dash = 0.24;
        S.ground = false;
        S.air = 1;
      } else if (seize(S, h.foe)) {
        S.hookT = 0;
        if (h.foe.r.foe) wound(h.foe, D.dmg * 0.6, 0, 0, 0, 0, 0);
        noise(0.25, 1900, 0.35);
      }
      G.shake = Math.max(G.shake, 0.25);
      if (S.hold) return;
    }
    h.a.set(h.foe.p.x, h.foe.p.y + (h.foe.big ? h.foe.tall * 0.55 : 1.1), h.foe.p.z);
  }
  if (S.hookT <= 0) {
    h.on = h.done = false;
    h.car = h.foe = null;
  }
}

/* ───── 사슬로 묶어 끌고, 돌리고, 던지기 ─────
   s.hold = null | { p 잡힌 사람, t 잡은 뒤 초, spin 0(끌기) 또는 돌리기 진행도 0~1 }. 다른 참가자의 상태에도 같은 모양으로 채운다(net.js).
   몸의 움직임은 화면마다 따로 계산하고, 피해는 잡은 사람의 화면만 계산한다 */
const CHAIN = 3.2, // 사슬 길이(m)
  flung = [], // 던져져 날아가는 사람들
  heavy = (p) => p.r.type === 2;
// 잡고 있어 다른 것을 쓸 수 없으면 알려 준다
export const full = () => !!S.hold && (msg('사슬로 잡고 있습니다. 오른쪽 버튼으로 던지세요'), true);
export function seize(s, p) {
  const l = Math.hypot(p.p.x - s.p.x, p.p.z - s.p.z) || 1,
    m = p.r.foe ? 30 : 12; // 시민은 화면마다 다른 곳에 있어, 남이 잡은 시민은 그 사람 곁으로 옮긴다. 적은 자리가 같으니 보이는 대로 끌려온다
  if (holder(p) || (p.r.foe && !alive(p)) || !limp(p, _w.set(((s.p.x - p.p.x) / l) * 3, 3, ((s.p.z - p.p.z) / l) * 3))) return false;
  if (s !== S && (l > m || Math.abs(p.p.y - s.p.y) > m)) carry(p, _w.copy(s.p).setY(s.p.y + 0.5).addScaledVector(_p.set(sin(s.yaw), 0, cos(s.yaw)), -2));
  s.hold = { p, t: 0, spin: 0, L: Math.max(CHAIN, s.p.distanceTo(p.B.chest.translation())) };
  s.tossT = 0;
  return true;
}
export function loose(s) {
  if (s.hold) tie(s.hold.p, false);
  s.hold = null;
  if (s !== S) return;
  s.hook.on = s.hook.done = false;
  s.hook.foe = null;
  s.hookT = 0;
}
// 돌리기 시작: 한 바퀴를 넘겨 많게는 1.9바퀴. 되도록 던질 방향으로 튀어 나가는 자리에서 끝난다
export function windup(s, yaw) {
  const h = s.hold;
  if (h.spin || !h.p.B || (s === S && busy())) return;
  const c = h.p.B.chest.translation(),
    x = c.x - s.p.x,
    z = c.z - s.p.z;
  h.a = Math.atan2(x, z);
  h.r = clamp(Math.hypot(x, z), 1.4, 5);
  h.y = clamp(c.y - s.p.y, -3, 1);
  h.turn = PI * 2 + wrap(yaw - PI / 2 - h.a);
  h.turn = Math.max(h.turn < 5.7 ? h.turn + PI * 2 : h.turn, 6.7);
  h.spin = 0.001;
  h.p.once = h; // 도는 몸에 맞는 것은 다른 적뿐이고 한 번씩만 맞는다
  if (s === S) noise(0.7, 800, 0.3);
}
const span = (h) => (heavy(h.p) ? 1 : 0.7),
  turned = (h) => h.a + h.turn * h.spin * (0.7 + 0.3 * h.spin);
export function hurl(s, p, v, ci) {
  loose(s);
  if (!p.B) return;
  toss(p, v);
  const o = { p, ci, mine: s === S, v: V().copy(v), t: 0, wait: 0, n: 0 };
  p.once = o;
  flung.push(o);
}
function throwHeld(h) {
  const { p } = h,
    c = p.B.chest.translation(),
    sp = heavy(p) ? 16 : 24,
    t = nearestFoe(S.p, front(), 26, 0.93, { has: (f) => f === p }),
    d = aim();
  if (t) {
    // 보는 쪽에 적이 있으면 그 적에게 떨어지게 던진다
    d.set(t.p.x - c.x, 0, t.p.z - c.z);
    const T = clamp(d.length() / sp, 0.1, 1.6);
    d.normalize().multiplyScalar(sp).setY(clamp((t.p.y + (t.big ? t.tall * 0.5 : 0.9) - c.y) / T + 10 * T, -30, 14));
  } else {
    d.y = Math.max(d.y + 0.15, S.ground ? 0.14 : -1); // 살짝 위로
    d.normalize().multiplyScalar(16).add(S.p).sub(_w.set(c.x, c.y, c.z)); // 몸이 옆에서 떠나도 보는 곳으로 모인다
    d.normalize().multiplyScalar(sp);
    if (!S.ground) d.addScaledVector(S.v, 0.7);
  }
  d.clampLength(0, 60);
  S.tossed = [p.i, c.x, c.y, c.z, d.x, d.y, d.z].map((x) => +x.toFixed(2)); // 다른 화면에 알릴 내용 (net.js)
  hurl(S, p, d, G.me.ci);
  S.tossT = 0.5;
  S.face = cam.yaw;
  S.hookT = 0.25;
  G.shake = Math.max(G.shake, 0.3);
  ropeSound();
  noise(0.3, 1200, 0.4);
}
// 던져진 몸이 무엇에 세게 부딪힘. n: 튕겨 나온 방향, k: 세기 0~1
function crash(o, n, k) {
  const { p } = o,
    c = p.B.chest.translation(),
    at = V(c.x, c.y, c.z).addScaledVector(n, -0.2);
  o.n++;
  o.wait = 0.25;
  hitFx(o.ci, at.clone(), n, 0.6 + k * 1.4);
  shock(at, n, k * 0.9);
  if (!o.mine) return;
  G.shake = Math.max(G.shake, k * 0.7 * clamp(1 - at.distanceTo(S.p) / 50, 0.2, 1));
  noise(0.3, 260, 0.3 + k * 0.4);
  if (p.r.foe && alive(p)) wound(p, D.dmg * 2.4 * k, 0, 0, 0, 0, 0);
  strike(at, n, 1.9, 7, D.dmg * 1.5 * k, { kb: 5, up: 3.5, down: 1, stun: 0.6, once: o });
}
// 물리 단계마다: 묶인 몸을 당기고, 던져진 몸이 갑자기 멈추면 부딪힌 것으로 본다
function chainStep(H) {
  for (const s of walkers.heroes || []) {
    const h = s.hold;
    if (!h?.p.B || !s.hook.on) continue;
    if (h.spin) {
      const a = turned(h),
        r = lerp(h.r, 2.3, Math.min(1, h.spin * 3)),
        w = (r * h.turn * (0.7 + 0.6 * h.spin)) / span(h);
      lead(h.p, _w.set(s.p.x + sin(a) * r, s.p.y + lerp(h.y, 0.9, h.spin), s.p.z + cos(a) * r), _p.set(cos(a) * w, 0, -sin(a) * w).add(s.v));
    } else {
      if (!s.ground) sway(h.p, _w.set(s.p.x - s.v.x * 0.035, s.p.y - 2.7, s.p.z - s.v.z * 0.035), s.v, H);
      leash(h.p, _w.set(s.p.x - cos(s.yaw) * 0.3, s.p.y + 0.25, s.p.z + sin(s.yaw) * 0.3), s.v, h.L, h.L > CHAIN);
    }
  }
  for (let i = flung.length; i--; ) {
    const o = flung[i],
      B = o.p.B;
    if (!B || holder(o.p) || (o.t += H) > 4 || o.n > 2) {
      flung.splice(i, 1);
      continue;
    }
    const a = B.chest.linvel(),
      b = B.hips.linvel();
    _w.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    const n = _w.clone().sub(o.v),
      k = n.length();
    o.v.copy(_w);
    if ((o.wait -= H) <= 0 && k > 6 && o.t > 0.04) crash(o, n.divideScalar(k), clamp(k / 20, 0.3, 1));
  }
}
// 사슬 끝은 잡힌 사람의 가슴. 물리 뒤, 줄을 그리기 전에 맞춘다
export function trackHold() {
  for (const s of walkers.heroes || []) if (s.hold?.p.B) s.hook.a.copy(s.hold.p.B.chest.translation());
}
function holdStep(dt) {
  S.tossT = Math.max(0, S.tossT - dt);
  for (const s of walkers.heroes || []) {
    const h = s.hold;
    if (!h) continue;
    const { p } = h,
      mine = s === S,
      c = p.B?.chest.translation(),
      far = c && s.p.distanceTo(c);
    if (!c || (mine ? !S.hook.on || S.down > 0 || S.sink > 0 || S.gasp > 0 || S.bound || (h.t > 1.5 && far > 14) : !p.r.foe && s.p.distanceTo(S.p) > 95)) {
      loose(s);
      continue;
    }
    h.t += dt;
    h.L = Math.max(CHAIN, h.L - Math.min(24, (h.L - CHAIN) * 5 + 1) * dt); // 처음에는 사슬을 감아 끌어온다
    if (!mine && far > 10 && h.t > 1.5) carry(p, _w.copy(s.p).setY(s.p.y + 0.5)); // 이 화면에서만 어딘가에 걸렸다
    if (h.spin) {
      h.spin = Math.min(1, h.spin + dt / span(h));
      if (s.ground && Math.random() < dt * 40) dust(_p.set(s.p.x + rv() * 0.5, s.p.y - HH + 0.05, s.p.z + rv() * 0.5), 1, 2.5, 0.22);
      if (!mine) continue;
      S.face = turned(h);
      strike(_p.set(c.x, c.y, c.z), _d.set(sin(S.face), 0, cos(S.face)), 1.1, 7, D.dmg * 0.9, { kb: 7, up: 4, down: 1, stun: 0.6, once: h });
      if (h.spin >= 1) throwHeld(h);
    } else if (s.ground && Math.hypot(s.v.x, s.v.z) > 6 && c.y < s.p.y - 0.3) {
      // 빠르게 끌면 바닥에 긁힌다
      if (Math.random() < dt * 30) dust(_p.set(p.p.x, s.p.y - HH + 0.06, p.p.z), 2, 1.6, 0.28);
      if (mine && p.r.foe && alive(p) && (h.rub = (h.rub || 0) + dt) > 0.5) {
        h.rub = 0;
        wound(p, D.dmg * 0.08, 0, 0, 0, 0, 0);
        noise(0.12, 500, 0.2);
      }
    }
  }
  for (const o of flung) {
    // 서 있는 적은 강체가 없어 날아가는 몸 둘레를 직접 살핀다
    if (!o.mine || !o.p.B || o.v.length() < 8) continue;
    const c = o.p.B.chest.translation();
    if (!strike(_p.set(c.x, c.y, c.z), _d.copy(o.v).normalize(), 1.1, 7, D.dmg * 1.6, { kb: 7, up: 3.5, down: 1, stun: 0.6, once: o })) continue;
    crash(o, _d.clone().negate(), 0.7);
    toss(o.p, o.v.multiplyScalar(0.45));
  }
}

/* ───── 피해와 쓰러짐 ───── */
export function hurt(d, from, o = {}) {
  if (S.mode !== 'play' || S.iv > 0 || busy() || !(d > 0)) return false;
  d *= 1 - (S.buff?.guard || 0);
  S.hp -= d;
  S.calm = 6;
  S.iv = o.iv ?? 0.25;
  if (!S.buff?.guard && d > S.hpMax * 0.05) {
    S.flin = 0.32;
    if (S.cast && !S.cast.hit && d > S.hpMax * 0.12) S.cast = null;
  }
  const c = _p.copy(S.p);
  c.y += 0.4;
  if (S.buff?.guard) surface(K.shell, S.p, { size: 1.6, c: col(), life: 0.3, on: S.p }); // 막아낸 순간 껍질이 번쩍인다
  spark(c, 8, 4, from && _w.copy(S.p).sub(from).setY(0).normalize().multiplyScalar(8), 0xffd0a0);
  dust(c, 2, 1, 0.2, 0x6d6470);
  if (from && o.kb) {
    _d.copy(S.p).sub(from).setY(0).normalize();
    S.v.addScaledVector(_d, o.kb);
    S.dash = Math.max(S.dash, 0.1);
  }
  if (from) S.hurtYaw = wrap(Math.atan2(from.x - S.p.x, from.z - S.p.z) - cam.yaw);
  G.shake = Math.max(G.shake, clamp(d / S.hpMax, 0.03, 0.2) * 4);
  G.red = clamp((G.red || 0) + 0.35 + (d / S.hpMax) * 2, 0, 1);
  noise(0.16, 380, 0.4);
  number(S.p, Math.max(1, Math.round(d)), 1);
  if (S.hp <= 0) faint();
  return true;
}
function faint() {
  S.hp = 0;
  releaseAll();
  Object.assign(S, { down: 3.2, atk: null, cast: null, tug: 0, hookT: 0, buff: null, trick: null, slam: false, jcOn: false, jc: 0 });
  S.hook.on = false;
  msg('쓰러졌습니다. 가까운 기지로 옮겨집니다');
  tone(220, 60, 0.9, 'sawtooth', 0.12);
  G.fell?.();
}
// 바다에 빠짐: 물보라 → 어두워짐 → 가까운 육지에서 헐떡이다가 자세를 잡는다
export function drown() {
  if (S.sink || S.down > 0 || S.mode !== 'play') return;
  releaseAll();
  const p = V(S.p.x, SEA + 0.2, S.p.z);
  ring(p, UP, 5, 0.9, 0xdff2ff);
  ring(p, UP, 2.6, 0.6, 0xffffff);
  for (let i = 0; i < 60; i++) emit(p, _w.set(rv() * 4, 4 + Math.random() * 9, rv() * 4), { c: i % 3 ? 0xbfdfee : 0xffffff, size: 0.2, life: 1.3, g: 15, drag: 0.4, a: 0.75 });
  noise(1.1, 700, 0.7);
  Object.assign(S, { sink: 0.9, atk: null, cast: null, tug: 0, trick: null, slam: false, jcOn: false, jc: 0 });
  S.hook.on = false;
}
function ashore() {
  S.sink = 0;
  // 가장 가까운 강변이나 바닷가 길 위. 길이라 건물과 겹치지 않는다
  const wx = S.p.x,
    wz = S.p.z;
  shore(S.p, 2.4);
  S.p.y = HH;
  S.prev.copy(S.p);
  S.v.set(0, 0, 0);
  S.ground = true;
  S.yaw = cam.yaw = Math.atan2(S.p.x - wx, S.p.z - wz);
  S.hp = Math.max(1, S.hp - S.hpMax * 0.2);
  S.gasp = 3.6;
  S.soak = 12;
  S.calm = 6;
  msg('물에 빠졌습니다. 체력 -20%');
}

/* ───── 매 프레임 ───── */
export function updateCombat(dt) {
  for (const n of ['iv', 'comboT', 'flin', 'dodgeCd', 'roll', 'gasp', 'soak', 'calm']) S[n] = Math.max(0, (S[n] || 0) - dt);
  for (let i = 0; i < 4; i++) S.sk[i] = Math.max(0, S.sk[i] - dt);
  if (S.buff && (S.buff.t -= dt) <= 0) S.buff = null;
  if (S.hp > 0 && !S.calm && S.hp < S.hpMax && S.mode === 'play') S.hp = Math.min(S.hpMax, S.hp + S.hpMax * 0.012 * dt);
  // 화면 가림
  const dark = S.sink > 0 ? clamp((0.9 - S.sink) / 0.45, 0, 1) : S.down > 0 ? clamp((1.1 - S.down) / 0.6, 0, 1) : 0;
  G.dark = Math.max(dark, (G.dark || 0) - dt * 1.3);
  if (S.sink > 0 && (S.sink -= dt) <= 0) ashore();
  if (S.down > 0 && (S.down -= dt) <= 0) {
    S.down = 0;
    const b = nearestBase(S.p);
    S.p.set(b.x, HH + 0.12, b.z + 11.5);
    S.prev.copy(S.p);
    S.v.set(0, 0, 0);
    S.ground = true;
    S.hp = S.hpMax * 0.7;
    S.iv = 2;
    S.gasp = 2.2;
    cam.yaw = S.yaw = PI;
  }
  if (S.gasp > 0 && Math.random() < dt * 3) {
    G.me.head.getWorldPosition(_p);
    emit(_p, _w.set(sin(S.yaw) * 0.8, 0.1, cos(S.yaw) * 0.8), { c: 0xe8eef2, size: 0.16, life: 0.8, grow: 2, a: 0.3 });
  }
  if (S.soak > 0 && Math.random() < dt * 24) emit(_p.set(S.p.x + rv() * 0.25, S.p.y + rv() * 0.5, S.p.z + rv() * 0.25), _w.set(0, -0.5, 0), { c: 0xaed4e8, size: 0.05, life: 0.6, g: 9, a: 0.8 });
  if (S.atk) {
    const a = S.atk;
    a.t += dt;
    if (!a.hit && a.t > a.dur * 0.42) land(a);
    if (a.t >= a.dur) {
      S.atk = null;
      if (a.queue) attack();
    }
  }
  if (S.cast) {
    const c = S.cast;
    c.t += dt;
    if (!c.hit && c.t > c.dur * 0.5) fire4(c);
    if (c.hit && c.k === 'dash' && !c.end && !(S.dash > 0)) {
      // 돌진은 정해진 거리에서 멈춘다. 그대로 두면 그만큼 더 미끄러져 적에게서 멀어진다
      c.end = true;
      const l = Math.hypot(S.v.x, S.v.z);
      if (l > 8) (S.v.x *= 8 / l), (S.v.z *= 8 / l);
    }
    if (c.t >= c.dur) S.cast = null;
  }
  hookStep(dt);
  holdStep(dt);
  for (const z of zones) {
    z.t -= dt;
    for (let n = dt * [60, 0, 55, 0, 60][z.ci]; n > 0; n--) {
      if (Math.random() > n) break;
      const a = Math.random() * 6.3,
        r = Math.sqrt(Math.random()) * z.q.r,
        x = sin(a),
        y = cos(a);
      _p.set(z.p.x + x * r, z.p.y + 0.1, z.p.z + y * r);
      if (z.ci === 0) Math.random() < 0.12 ? emit(_p, _w.set(0, 1.8, 0), { k: K.smoke, c: 0x36302f, size: 0.9, life: 1.5, grow: 2, drag: 0.8, a: 0.4 }) : fire(_p, 1, 0.4, 0.5 + Math.random() * 0.5, 2.2);
      else if (z.ci === 2) Math.random() < 0.3 ? emit(_p, _w.set(y * 7, 1.5, -x * 7), { k: K.smoke, c: 0xb9b2a4, size: 0.6, life: 0.9, grow: 2, drag: 1, a: 0.35 }) : emit(_p.setY(z.p.y + Math.random() * 4), _w.set(y * 8 - x * 2, 3.5, -x * 8 - y * 2), { k: K.shard, c: Math.random() < 0.3 ? 0xe9f7ec : 0x8fdcb4, size: 0.15, life: 1, g: 0.6, drag: 0.8, a: 1, swirl: 9 });
      // 가장자리에서 감기며 빨려 든다
      else emit(_p.set(z.p.x + x * z.q.r, z.p.y + 0.3 + Math.random() * 2.6, z.p.z + y * z.q.r), _w.set(y * 6 - x * z.q.r * 1.9, 0, -x * 6 - y * z.q.r * 1.9), { k: K.streak, c: Math.random() < 0.3 ? 0xf2ecff : 0xb3a6ff, size: 0.16, life: 0.5, drag: 0, a: 1, swirl: 0 });
    }
    flash(z.p, HC[z.ci], 0.4); // 장판이 켜져 있는 동안 둘레를 은은히 비춘다
    if ((z.n -= dt) <= 0) {
      z.n = 0.5;
      strike(z.p.clone().setY(z.p.y + 1), UP, z.q.r, 7, z.dmg, { pull: z.q.pull ? z.p : null, stun: z.q.pull ? 0.5 : 0.1, kb: 0 });
      if (z.ci === 2) slash(at(z.p, z.p.y + 0.3 + Math.random() * 0.6), front(), { r: z.q.r * 0.75, w: 1.1, arc: 5.6, c: 0x7df5c0, life: 0.6, up: 0.6 });
      else if (z.ci === 4) ring(z.p, UP, z.q.r, 0.55, 0xb3a6ff).grow = -1; // 안으로 모여드는 고리
      else surface(K.column, _p.set(z.p.x + rv() * z.q.r * 0.6, z.p.y, z.p.z + rv() * z.q.r * 0.6), { size: 0.7, x: V(0, 2.6, 0), c: 0xff7a2a, life: 0.6, ex: 0.5 });
    }
  }
  for (const q of rains) {
    if ((q.t -= dt) > 0) continue;
    q.t = 0.13;
    q.n--;
    const t = nearestFoe(q.p, null, q.q.r, 0, q.used?.size > 3 ? null : (q.used ??= new Set())),
      p = t ? at(t.p, t.p.y + 0.05) : at(q.p).add(_w.set(rv() * q.q.r * 0.7, 0, rv() * q.q.r * 0.7)).clone();
    if (t) q.used.add(t);
    dropFx(q.ci, p);
    strike(p.clone().setY(p.y + 0.8), UP, 2.6, 7, q.dmg, q.q);
    shock(p, UP, 0.4, false);
  }
  for (const L of [zones, rains]) for (let i = L.length; i--; ) if (L === zones ? L[i].t <= 0 : L[i].n <= 0) L.splice(i, 1);
  shots(dt);
  numbers(dt);
}
export const clearFight = () => {
  zones.length = rains.length = 0;
  clearFx();
  for (const s of shot) s.t = 0;
};

/* ───── 투사체: 총알과 돌 ───── */
const SN = 48,
  shot = Array.from({ length: SN }, () => ({ p: V(), v: V(), t: 0, k: 0, d: 0 }));
let si = 0,
  shotM,
  rockM;
export function initShots() {
  before.push(chainStep);
  shotM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.035, 0.9), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.3, 0.5) }), SN);
  rockM = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.085, 0), new THREE.MeshStandardMaterial({ color: 0x8f8890, roughness: 1 }), SN);
  for (const m of [shotM, rockM]) {
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
  }
}
export function shoot(p, v, k, d) {
  const s = shot[(si = (si + 1) % SN)];
  s.p.copy(p);
  s.v.copy(v);
  s.k = k;
  s.d = d;
  s.t = k ? 3 : 1.6;
  if (!k) {
    spark(p, 5, 3, v.clone().multiplyScalar(0.2), 0xffd27a);
    star(p, 0.45, 0xffc070, 0.07); // 총구 섬광
    flash(p, 0xffc070, 0.35);
    const l = p.distanceTo(S.p);
    noise(0.14, 2400, 0.35 * clamp(1 - l / 70, 0, 1));
  }
}
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s1 = V(1, 1, 1),
  Z = V(0, 0, 1);
function shots(dt) {
  let a = 0,
    b = 0;
  for (const s of shot) {
    if (s.t <= 0) continue;
    s.t -= dt;
    if (s.k) s.v.y -= 12 * dt;
    const l = s.v.length() * dt;
    _d.copy(s.v).normalize();
    // 이번 프레임에 지나간 선분과 몸통의 거리
    _w.copy(S.p).setY(S.p.y + 0.1).sub(s.p);
    const u = clamp(_w.dot(_d), 0, l);
    _w.addScaledVector(_d, -u);
    if (Math.hypot(_w.x, _w.z) < 0.42 && Math.abs(_w.y) < 0.95) {
      if (hurt(s.d, s.p, { kb: s.k ? 1.5 : 1, iv: 0.12 }) || !S.iv) s.t = 0;
      if (s.k && s.t === 0) burst(s.p, 6, { c: 0x8f8890, sp: 3, size: 0.1, life: 0.5, g: 12, a: 1 });
    } else if (cast(s.p, _d, l + 0.05) < l || s.p.y + s.v.y * dt < 0.02) {
      s.t = 0;
      s.k ? dust(s.p, 3, 1, 0.15) : spark(s.p, 6, 3, null);
    }
    s.p.addScaledVector(s.v, dt);
    if (s.t <= 0) continue;
    _m.compose(s.p, _q.setFromUnitVectors(Z, _d), _s1);
    s.k ? rockM.setMatrixAt(b++, _m) : shotM.setMatrixAt(a++, _m);
  }
  shotM.count = a;
  rockM.count = b;
  shotM.instanceMatrix.needsUpdate = rockM.instanceMatrix.needsUpdate = true;
}
// 시민이 던지는 돌: 거리에 맞춰 포물선으로
G.rock = (p, h) => {
  const t = V(h.p.x - p.p.x, h.p.y + 0.2 - p.p.y - 1.5, h.p.z - p.p.z),
    l = Math.hypot(t.x, t.z),
    T = clamp(l / 15, 0.25, 1.3);
  shoot(V(p.p.x, p.p.y + 1.65, p.p.z), V(t.x / T + rv() * 0.8, t.y / T + 6 * T, t.z / T + rv() * 0.8), 1, 3);
};

/* ───── 피해 숫자 ───── */
const nums = [];
let ni = 0;
export function number(p, t, mine) {
  const L = $('nums').children;
  if (!L?.length) return;
  const e = L[(ni = (ni + 1) % L.length)];
  e.textContent = t;
  e.className = mine ? 'me' : '';
  nums.push({ e, p: V(p.x + rv() * 0.3, p.y + 1, p.z + rv() * 0.3), t: 0 });
}
function numbers(dt) {
  for (let i = nums.length; i--; ) {
    const n = nums[i];
    n.t += dt;
    n.p.y += dt * 1.4;
    _p.copy(n.p).project(camera);
    if (n.t > 0.8 || _p.z > 1 || CALM) {
      if (n.e.style) n.e.style.opacity = 0;
      nums.splice(i, 1);
      continue;
    }
    if (n.e.style) {
      n.e.style.opacity = 1 - (n.t / 0.8) ** 3;
      n.e.style.transform = `translate(${((_p.x + 1) / 2) * innerWidth}px,${((1 - _p.y) / 2) * innerHeight}px) scale(${1 + Math.max(0, 0.15 - n.t) * 4})`;
    }
  }
}
