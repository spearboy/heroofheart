import { $, DT, G, HH, PI, R, S, UP, V, cam, clamp, cos, damp, keys, sin } from './core.js';
import { burst, dust, ring } from './fx.js';
import { sfx } from './audio.js';
import { EDGE, SEA, land, near } from './city.js';
import { drown, full } from './combat.js';
G.drown = () => drown();
import { buried, cast, floorBelow, rayBox } from './rays.js';
import { owners, world } from './physics.js';
import { msg } from './hud.js';
import { gain, trickXp } from './stats.js';
import { levelUp } from './events.js';
import { orbs } from './orbs.js';
import { ROPES } from './rig.js';
import { flyStep, heatStep } from './flyer.js';
import { rideStep } from './ride.js';
import { railStep } from './toys.js';
import { jut } from './cityDetail.js';

// c: 0~1 차지. 가득 모으면 약 16m
export function jump(c = 0) {
  if (S.lockT > 0 || S.down > 0 || S.gasp > 0.6 || S.tug || S.bound) return;
  if (S.brk && !S.brk.done) {
    if (fling()) return;
    unbrake();
  }
  if (S.wall) return wallKick();
  if (S.trick?.hop) S.trick = null; // 넘던 중에 뛰면 그대로 뛰어오른다
  S.onBody = 0;
  if (S.fly) return; // 날고 있으면 누르는 동안 떠오른다 (flyer.js)
  if ((S.rope.on || (S.swing && !S.ground && S.air > 0.15 && !G.me.ch.glide && !G.me.ch.fly && !(G.me.ch.dbl && !S.jumped))) && zipLine()) return;
  if (S.rope.on) {
    releaseAll();
    S.v.y = Math.max(S.v.y + 5, 10);
  } else if (S.ground || S.air < 0.1 || (G.me.ch.dbl && !S.jumped)) {
    if (!S.ground && S.air >= 0.1) {
      S.jumped = true;
      ring(S.p.clone().setY(S.p.y - HH), UP, 2.2, 0.35, G.me.ch.col[4]);
    }
    S.v.y = Math.min(40, G.me.ch.jump * (1 + 1.75 * c) * (S.quake > 0 ? 2 : 1));
    if (c > 0.25) {
      const f = S.p.clone();
      f.y -= HH - 0.08;
      S.leap = c;
      ring(f, UP, 2 + c * 5, 0.45, G.me.ch.col[4]);
      dust(f, (10 + c * 22) | 0, 4 + c * 7, 0.26);
      burst(f, (c * 34) | 0, { c: G.me.ch.col[4], sp: 6 + c * 6, size: 0.09, life: 0.7, add: 1 });
      G.shake = Math.max(G.shake, c * 0.5);
      sfx('leap', null, 0.4 + c * 0.7);
    }
    S.quake = 0;
    S.ground = false;
    S.air = 1;
    sfx('jump');
  }
}
// 벽을 차고 반대쪽으로 튕겨 나간다
export function wallKick() {
  const n = S.wall.n;
  S.rope.on = S.rope2.on = false;
  S.v.addScaledVector(n, 12.5);
  S.v.x *= 1.06;
  S.v.z *= 1.06;
  S.v.y = Math.max(S.v.y, 0) * 0.4 + G.me.ch.jump * 0.92;
  S.wall = null;
  S.wallCd = 0.35;
  S.kick = 0.45;
  S.jumped = false;
  S.air = 1;
  S.energy = Math.min(100, S.energy + 10);
  S.queue = null;
  S.trick = !cam.fp && TRICKS['k' + G.me.ci] ? newTrick('k' + G.me.ci) : null;
  G.shake = Math.max(G.shake, 0.22);
  sfx('heavy');
  sfx('whoosh');
}
// 스윙 중 공중 점프: 앞쪽 벽에 줄을 걸어 몸을 앞으로 쏜다
export function zipLine() {
  if (S.ground || S.zipCd > 0 || S.energy < 12 || S.hold) return false; // 오른손이 사람을 잡고 있으면 쏠 손이 없다
  const h = findAnchor();
  if (!h) return false;
  const sp = Math.min(50, Math.max(30, S.v.length() + 12)),
    hand = S.rope.hand === 'L' ? 'R' : 'L';
  releaseAll();
  _d.copy(h.q).sub(S.p).normalize();
  _d.y = 0;
  _d.normalize().multiplyScalar(0.25).add(h.f).normalize();
  S.v.set(_d.x * sp, Math.max(S.v.y * 0.3, 5.5), _d.z * sp);
  S.zip = 0.42;
  S.zipCd = 0.9;
  S.zipN = (S.zipN || 0) + 1;
  S.energy -= 12;
  S.trick = S.queue = null;
  S.jumped = false;
  S.air = 1;
  Object.assign(S.hook, { on: true, t: 0, hand, L: 1, min: 1, car: null, foe: null, zip: true });
  S.hook.a.copy(h.q);
  S.hookT = 0.34;
  ropeSound();
  sfx('whoosh', null, 1.3);
  return true;
}
export const _a = V();
export const _b = V();
export const _c = V();
export const _d = V();
export function findAnchor(only, to) {
  const far = G.me.ch.range; // 진행 방향 앞쪽 위, 실제 건물 표면에서 가장 좋은 지점
  const f = V(-sin(cam.yaw), 0, -cos(cam.yaw)).negate();
  if (to) f.copy(to);
  else if (S.wish.lengthSq()) f.copy(S.wish);
  const side = V(f.z, 0, -f.x);
  let best = null,
    bs = 1e9;
  for (const s of only ? [only] : [-9, 9]) {
    const ideal = S.p.clone().addScaledVector(f, 17).addScaledVector(side, s);
    ideal.y += 20;
    for (const b of near(S.p.x - far, S.p.z - far, S.p.x + far, S.p.z + far)) {
      if (!b.hook || b.y1 < S.p.y + 6) continue;
      const q = V(clamp(ideal.x, b.x0, b.x1), clamp(ideal.y, b.y0 + 0.3, b.y1 - 0.4), clamp(ideal.z, b.z0, b.z1));
      if (q.distanceToSquared(ideal) > 45 * 45) continue;
      _a.copy(q).sub(S.p);
      const d = _a.length();
      _a.divideScalar(d);
      const t = rayBox(S.p, _a, b, d + 1);
      if (t === Infinity) continue;
      q.copy(S.p).addScaledVector(_a, t); // 보이는 면으로 당김
      if (t < 7 || t > far || q.y < S.p.y + 5 || _a.dot(f) < -0.1) continue;
      const score = q.distanceTo(ideal) + ((S.rope.hand === 'L') === s > 0 ? 3 : 0); // 방금 쓴 손의 반대쪽을 먼저 고른다
      if (score < bs && cast(S.p, _a, t, b) >= t - 0.01) {
        bs = score;
        best = { q, b, s, f, side };
      }
    }
  }
  return best;
}
export function attach(r, h, hand, btn) {
  r.on = true;
  r.t = r.held = r.tension = 0;
  r.btn = btn;
  r.a.copy(h.q);
  // 도로 한가운데로 시원하게 흔들리도록 물리 고정점은 옆 방향 치우침을 줄인다
  const lat = _a.copy(h.q).sub(S.p).dot(h.side);
  r.phys.copy(h.q).addScaledVector(h.side, -lat * 0.7);
  r.hand = hand || (lat > 0 ? 'L' : 'R');
  r.L = S.p.distanceTo(r.phys);
  r.min = Math.max(5, Math.min(r.L * 0.86, r.phys.y - HH - 4.5)); // 최저점이 땅 위에 남도록
  if (S.ground) {
    S.v.y = Math.max(S.v.y, 9);
    S.ground = false;
    S.air = 1;
  }
  S.trick = S.queue = null;
  S.flipT = 0;
  if (G.me.ch.snap) S.v.addScaledVector(_a.copy(h.f).setY(0.15), G.me.ch.snap);
  ropeSound();
}
export const ropeSound = (vol) => sfx('throw' + G.me.ci, null, vol);
export function grab(btn = 0) {
  if (S.down > 0 || S.gasp > 0 || S.sink > 0 || S.tug || S.bound) return;
  if (!S.swing || S.mode !== 'play' || G.me.ch.fly) return;
  const up = S.wall?.up && S.wall.n; // 벽을 오르던 중이면 벽을 차고 떨어지며 길 쪽에 건다
  if (up) wallKick();
  if (S.rope2.on) return;
  if (!S.rope.on) {
    const h = (S.hold && findAnchor(9)) || findAnchor(null, up);
    if (h) attach(S.rope, h, S.hold && 'L', btn); // 사람을 잡고 있으면 왼손으로만 건다
    else {
      msg('줄을 걸 만한 높은 곳이 없어요');
      sfx('deny');
    }
    return;
  }
  if (S.rope.btn === btn || S.hold) return;
  const H = S.rope.hand === 'L' ? 'R' : 'L',
    h = findAnchor(H === 'L' ? 9 : -9);
  if (h) {
    attach(S.rope2, h, H, btn);
    S.charge = 0;
  }
} // 반대 손으로 두 번째 줄
// 반대 손으로 두 번째 줄
export function letGo(btn) {
  if (S.rope2.on && S.rope2.btn === btn) {
    S.rope2.on = false;
    S.swapT = 0.25;
  } else if (S.rope.on && S.rope.btn === btn) release();
}
export function releaseAll() {
  S.rope2.on = false;
  release();
}
export function release() {
  const r = S.rope;
  if (!r.on) return;
  r.on = false;
  if (r.btn < 0) return; // 벽을 오르던 사슬은 놓아도 힘을 보태지 않는다
  if (S.rope2.on) {
    [S.rope, S.rope2] = [S.rope2, S.rope];
    S.swapT = 0.25;
    return;
  } // 남은 손의 줄로 갈아탄다
  S.air = 1;
  if (S.swapT > 0 && S.charge > 0.4) {
    S.v.multiplyScalar(1 + 0.28 * S.charge);
    S.perfect = true;
    msg('양손 발사!');
    sfx('leap');
    S.charge = S.swapT = 0;
    S.v.y += 3;
    return;
  }
  const sp = S.v.length(),
    up = S.v.y / (sp || 1);
  if (S.v.y > 3) {
    S.v.multiplyScalar(1.05);
    S.v.y += 3.5;
    if (r.held > 0.5 && sp > 16 && up > 0.35 && up < 0.8) {
      S.v.multiplyScalar(G.me.ch.perfect);
      S.perfect = true;
      S.energy = Math.min(100, S.energy + 25);
      msg('완벽한 타이밍!');
      sfx('leap', null, 0.8, 1.15);
      sfx('orb');
    } else if (sp > 17 && !cam.fp) S.flipT = 0.32; // 바로 다음 줄을 걸면 돌지 않는다
  }
}
// 곡예: 축별 회전 수(x 앞돌기, y 비틀기, z 옆돌기), 시간, 자세
export const TRICKS = {
  // 벽을 찰 때의 회전. 카르돈은 돌지 않고 묵직하게 민다
  k0: { x: 0, y: 0, z: 1, dur: 0.62, star: 1 },
  k2: { x: 0, y: 1, z: 0, dur: 0.8, star: 1 },
  k3: { x: -1, y: 0, z: 0, dur: 0.5, tuck: 1 },
  k4: { x: 0, y: 2, z: 0, dur: 0.85, slim: 1 },
  auto: { x: 1, y: 0, z: 0, dur: 0.77, tuck: 1 },
  KeyQ: { name: '뒤돌기', x: -1, y: 0, z: 0, dur: 0.75, tuck: 1, xp: 2 },
  KeyF: { name: '옆돌기', x: 0, y: 0, z: 1, dur: 0.7, star: 1, xp: 2 },
  KeyC: { name: '회오리 비틀기', x: 1, y: 2, z: 0, dur: 1.05, slim: 1, xp: 3 },
  KeyX: { name: '두 바퀴 앞돌기', x: 2, y: 0, z: 0, dur: 1.1, tuck: 1, xp: 3 },
  v: { x: 1, y: 0, z: 0, dur: 0.55, tuck: 1 }, // 벽을 다 오르고 난간을 넘는 공중제비
  h: { x: 0, y: 0, z: 0, dur: 0.6, over: [0.32, 0.62], hand: 1 }, // 낮은 것을 짚고 넘기. over 는 짚는 때와 다 넘은 때(dur 의 비율), hand 는 짚는 손(1 왼손, -1 오른손). 자세는 poseMove.js 의 vault
};
export const newTrick = (c, k = G.me.ch.trick) => ({ ...TRICKS[c], dur: TRICKS[c].dur / k, code: c, t: 0 });
export function trick(c) {
  if (!S.swing || S.ground || S.rope.on || (c === 'KeyC' && G.me.ch.fly)) return;
  const t = S.trick;
  if (!t || !t.name) {
    S.trick = newTrick(c);
    sfx('flip');
  } else if (t.t / t.dur > 0.5) S.queue = c;
}
export function trickDone(t) {
  if (t.name) {
    S.combo++;
    const xp = trickXp((S.lastTrick === t.code ? 0.5 : 1) * t.xp * G.me.ch.trickXp);
    S.lastTrick = t.code;
    S.energy = Math.min(100, S.energy + 22);
    msg(t.name + (xp ? `  경험치 +${xp}` : ''));
    if (xp && gain(xp)) levelUp();
    sfx('xp');
  }
  S.trick = S.queue ? newTrick(S.queue) : null;
  S.queue = null;
}
// 고유 스킬: 순서는 CHARS 와 같다. false 를 돌려주면 재사용 대기를 쓰지 않는다
export const aim = () => V(sin(cam.yaw) * cos(cam.pitch), -sin(cam.pitch), cos(cam.yaw) * cos(cam.pitch));
const _to = V();
export const SKILLS = [
  () => {
    releaseAll();
    const f = aim(),
      sp = Math.max(38, Math.min(56, S.v.length() + 14));
    if (S.ground) f.y = Math.max(f.y, 0.12);
    S.v.copy(f.normalize()).multiplyScalar(sp);
  },
  () => {
    if (S.ground) {
      msg('공중에서 써야 합니다');
      return false;
    }
    releaseAll();
    S.v.set(S.v.x * 0.2, -46, S.v.z * 0.2);
    S.slam = true;
  },
  () => {
    releaseAll();
    S.v.y = Math.max(S.v.y, 0) + 25;
    S.jumped = false;
  },
  () => {
    S.over = 4;
    S.energy = 100;
  },
  () => {
    const f = aim(),
      far = f.y < 0 ? Math.min(22, (S.p.y - HH - 0.1) / -f.y) : 22;
    let d = Math.min(20, cast(S.p, f, far) - 1.4);
    while (d >= 2 && buried(_to.copy(S.p).addScaledVector(f, d)).length) d -= 0.5;
    if (d < 2) {
      msg('앞이 막혀 있습니다');
      return false;
    }
    releaseAll();
    const sp = Math.max(12, S.v.length());
    S.p.addScaledVector(f, d);
    S.prev.copy(S.p);
    S.v.copy(f).multiplyScalar(sp);
  },
];
export function skill() {
  if (S.mode !== 'play' || S.cd > 0 || full()) return;
  const from = S.p.clone();
  S.trick = S.queue = null;
  if (SKILLS[G.me.ci]() === false) return;
  if (S.wall) (S.wall = null), (S.wallCd = 0.3); // 벽에 붙는 힘이 기술의 힘을 지우지 않게
  if (S.brk && !S.brk.done) unbrake();
  S.cd = G.me.ch.cd;
  S.skN++;
  if (G.me.ci !== 1 && G.me.ci !== 3) {
    S.ground = false;
    S.air = 1;
  }
  if (G.me.ci === 4) burst(from, 30, { c: G.me.ch.col[4], sp: 7, size: 0.4, life: 0.6, add: 1 });
  sfx('leap');
  sfx(['fire', 'ignite', 'gust', 'zap', 'star'][G.me.ci]);
}
export function collide() {
  let g = false;
  const p = S.p,
    v = S.v;
  for (let pass = 0; pass < 3; pass++)
    for (const b of near(p.x, p.z, p.x, p.z)) {
      const ox = Math.min(p.x + R - b.x0, b.x1 - p.x + R),
        oz = Math.min(p.z + R - b.z0, b.z1 - p.z + R),
        top = b.y1 - (p.y - HH);
      if (ox <= 0 || oz <= 0 || top <= 0 || p.y + HH * 0.88 <= b.y0) continue;
      if (S.prev.y - HH >= b.y1 - 0.06 || (top < 0.3 && v.y <= 0)) {
        p.y = b.y1 + HH;
        if (v.y <= 0) {
          g = true;
          hit(-v.y);
          v.y = 0;
        }
        continue;
      }
      const up = S.wall?.up && S.wall;
      if (up) {
        // 벽을 오르는 중: 난간, 층이 진 면, 얕은 처마는 바깥으로 비켜 넘는다. 깊은 처마에 머리가 닿으면 손을 놓는다
        const a = up.n.x ? 'x' : 'z',
          out = up.n[a] > 0 ? b[a + 1] - p[a] + R : p[a] + R - b[a + 0];
        if (out < 0.9) {
          p[a] += up.n[a] * Math.min(out, 8 * DT);
          if (v[a] * up.n[a] < 0) v[a] = 0;
          up.touch = 0.12;
          up.y1 = Math.max(up.y1, b.y1);
          continue;
        }
        if (S.prev.y + HH * 0.88 <= b.y0 + 0.06) (S.wall = null), (S.wallCd = 0.9);
      }
      if (S.prev.y + HH * 0.88 <= b.y0 + 0.06) {
        p.y = b.y0 - HH * 0.88;
        v.y = Math.min(v.y, 0);
        continue;
      } // 들보 밑면에 머리가 닿음
      if (pass > 1) {
        // 두 번 밀어내도 남았으면 몸보다 좁은 틈이다. 들어오기 전 자리로 돌린다
        if (Math.min(ox, oz) < 0.01) continue;
        p.x = S.prev.x;
        p.z = S.prev.z;
        v.x = v.z = 0;
        break;
      }
      const ax = ox < oz ? 'x' : 'z',
        n = p[ax] > (b[ax + 0] + b[ax + 1]) / 2 ? 1 : -1;
      p[ax] += n * (ax === 'x' ? ox : oz);
      const into = S.wish[ax] * n < -0.3;
      const im = -v[ax] * n;
      if (S.wish[ax] * n < (up ? -0.8 : -0.7) && b.hook && top > 2.6 && canClimb()) {
        climbUp(ax, n, im, b.y1);
        g = false; // 인도에 디딘 것을 방금 셌어도 이제 벽이다
        continue;
      }
      // 비스듬히 스치면 튕기지 않고 벽을 타고 달린다
      const o = ax === 'x' ? 'z' : 'x',
        tan = Math.abs(v[o]);
      if (!S.ground && !S.fly && !S.ride && b.hook && top > 2.6 && !(S.wallCd > 0) && !S.slam && !S.dash && tan > 6 && im < tan * 1.5 && (S.wall || im > 0.4) && v.y > -26 && S.mode === 'play') {
        if (!S.wall) {
          S.wall = { n: V(ax === 'x' ? n : 0, 0, ax === 'z' ? n : 0), t: 0, dir: Math.sign(v[o]) };
          v[o] = S.wall.dir * Math.min(30, Math.hypot(tan, Math.max(0, im) * 0.6));
          v.y = clamp(v.y, -4, S.rope.on ? 5 : 3.5);
          S.trick = S.queue = null;
          sfx('scrape');
        }
        S.wall.n.set(ax === 'x' ? n : 0, 0, ax === 'z' ? n : 0);
        S.wall.touch = 0.12;
        v[ax] = 0;
        continue;
      }
      if (im > 0) {
        if (im > 7) {
          S.bump = {
            p: p.clone().setComponent(ax === 'x' ? 0 : 2, p[ax] - n * R),
            n: V(ax === 'x' ? n : 0, 0, ax === 'z' ? n : 0),
            k: clamp(im / 30, 0.15, 1),
          };
          v.multiplyScalar(0.93);
        }
        v[ax] = im > 5 ? im * 0.2 * n : 0;
      } // 반발과 마찰
      if (S.rope.on && !S.wall && !(S.brake > 0) && v.y < G.me.ch.climb) v.y = Math.min(G.me.ch.climb, v.y + 70 * DT); // 줄을 당겨 벽을 타고 오름
      if (into && top < 2.4 && !S.rope.on) v.y = Math.max(v.y, 7.5);
    } // 옥상 턱 넘기
  let dry = land(p.x, p.z);
  if (dry && p.y < -0.4 && !land(S.prev.x, S.prev.z)) {
    // 물 쪽에서 안벽이나 다리 밑에 부딪혔다
    p.x = S.prev.x;
    p.z = S.prev.z;
    v.x = v.z = 0;
    dry = 0;
  }
  if (!dry && p.y < SEA + 0.7) {
    p.y = Math.max(p.y, SEA - 2.2);
    v.multiplyScalar(0.94);
    G.drown?.();
  }
  if (dry && p.y <= HH) {
    p.y = HH;
    if (v.y <= 0) {
      g = true;
      hit(-v.y);
      v.y = 0;
    }
  }
  return g;
}
export function hit(sp) {
  if (S.ground) return;
  if (S.slam) {
    S.slam = false;
    S.quake = 1.5;
    S.trick = null;
    const f = S.p.clone();
    f.y -= HH - 0.08;
    ring(f, UP, 12, 0.6, G.me.ch.col[4]);
    ring(f, UP, 8, 0.45, 0xffffff);
    dust(f, 54, 15, 0.45);
    burst(f, 60, { c: G.me.ch.col[4], sp: 14, size: 0.12, life: 0.7, g: 16, add: 1 });
    G.shake = 1.2;
    sfx('slam', f);
  }
  S.landPow = clamp((sp - 5) / 22, 0, 1);
  S.land = S.landPow > 0.05 ? 0.28 + S.landPow * 0.4 : 0;
  if (S.trick?.name) {
    S.landPow = 1;
    S.land = 0.75;
    S.v.x *= 0.3;
    S.v.z *= 0.3;
    msg('착지 실패! 기술을 끝내고 내려오세요');
  }
  else if (S.landPow > 0.25 && S.quake <= 0 && Math.hypot(S.v.x, S.v.z) > 9 && S.mode === 'play') {
    // 빠른 전진 착지: 멈추지 않고 구르거나(애셔, 카젠, 셀레인) 가볍게 내달린다. 카르돈은 미끄러지며 버틴다
    if (G.me.ci !== 1) S.land = G.me.ci === 2 ? 0.14 : 0;
    if (G.me.ci !== 1 && G.me.ci !== 2) S.roll = 0.42;
  } else if (S.trick?.over && S.landPow < 0.3) S.land = Math.min(S.land, 0.14); // 넘고 내려선 걸음은 그대로 달린다
  S.trick = S.queue = null;
}
const CATCH = 240; // 줄이 몸을 잡아채는 최대 세기(m/s²)
export function pull(r, dt) {
  const v = S.v,
    p = S.p,
    ch = G.me.ch;
  r.t += dt;
  r.held = r.t;
  _a.copy(p).sub(r.phys);
  const d = _a.length(),
    q = ROPES[G.me.ci];
  if (r.t < q.wind + q.fly) r.L = Math.max(r.L, Math.min(d, r.phys.y - HH - 4.5)); // 줄이 날아가 걸리기 전에는 몸을 당기지 않는다
  else r.L = Math.max(r.min, r.L - ch.reel * dt);
  r.tension = 0;
  if (d <= r.L) return;
  _a.divideScalar(d);
  const ext = d - r.L,
    o = v.dot(_a);
  // 끝까지 늘어나기 전에 고르게 멈춰 세운다. 그래도 모자라면 한순간에 꺾지 않고 줄을 조금 풀어 준다.
  // 속도가 한 프레임 만에 꺾이면 화면이 끊겨 보인다
  const stop = o > 0 ? Math.min((o * o) / (2 * Math.max(ch.stretch - ext, 0.04)), o / dt) : 0;
  r.tension = clamp(Math.max(ext * ch.spring + o * 12, stop), 0, CATCH);
  v.addScaledVector(_a, -r.tension * dt); // 탄성 줄: 용수철과 감쇠
  if (ext > ch.stretch) r.L = d - ch.stretch;
}
/* 방향 틀기: 새 힘을 주지 않고 지금 속도를 누른 쪽으로 돌린다. 줄에 매달리면 줄을 축으로, 공중에서는 수평으로만 돈다.
   거의 반대쪽(130도부터)은 돌리지 않으므로 뒤로 가려면 급정지나 뒤 키로 속도를 죽여야 한다. 순서는 CHARS 와 같다 */
const TURN = [1.45, 0, 1.85, 2, 1.6], // 1초에 도는 각도(rad)
  BITE = [0.03, 0, 0.045, 0.045, 0.04]; // 꺾을 때 잃는 속력. 애셔는 무겁게 돌고 힘을 덜 잃는다
function steer(dt, W, taut) {
  const v = S.v,
    n = taut ? _a.copy(S.p).sub(S.rope.phys).normalize() : _a.copy(UP);
  if (n.y < 0) n.negate();
  _b.copy(v).addScaledVector(n, -v.dot(n));
  _c.copy(W).setY(-W.dot(n) / Math.max(n.y, 0.25)); // 줄이 기울어도 위에서 본 방향이 누른 쪽과 같게
  const sp = _b.length(),
    a = W.lengthSq() && sp > 0.5 ? Math.atan2(_d.crossVectors(_b, _c).dot(n), _b.dot(_c)) : 0,
    b = Math.abs(a),
    top = TURN[G.me.ci] * clamp(sp / 7, 0, 1) * clamp((2.88 - b) / 0.6, 0, 1);
  S.turn = damp(S.turn || 0, clamp(a * 6, -top, top), 11, dt); // 서서히 감아 돌아 무게가 남는다
  const t = S.turn * dt;
  v.addScaledVector(_b, -1).addScaledVector(_b.applyAxisAngle(n, t), 1 - Math.abs(t) * (BITE[G.me.ci] + 0.04 * b));
}
/* ───── 급정지(KeyZ) ─────
   S.brk = { t 누른 뒤 초, sp 직전의 속력, lim 줄 없이 버티는 시간, low 남는 속력 비율, hook, done }.
   끝나도 키를 뗄 때까지 지우지 않으므로 누르고만 있으면 다시 걸리지 않는다.
   S.brake 는 멈추는 동안 0.3초로 채우는 남은 시간이다. 자세와 다른 참가자의 화면은 이것만 본다 */
const STOP = 0.32, // 멈추는 데 걸리는 시간
  KEEP = 1.5, // 직전의 속력을 기억하는 시간. 누른 때부터 잰다
  FLING = [0.75, 0.66, 0.68, 0.72, 0.65]; // 튀어 나갈 때 돌려받는 몫. 순서는 CHARS 와 같다
function unbrake() {
  S.brk.done = true;
  S.brake = 0;
  S.brakeCd = 0.6;
  if (S.brk.hook && S.hook.zip) S.hookT = 0;
}
// 기억한 속력으로 보는 쪽(옆이나 뒤 키를 누르면 그쪽)으로 튀어 나간다
function fling() {
  const b = S.brk;
  if (b.t > KEEP || b.sp < 8) return false;
  const s = sin(cam.yaw),
    c = cos(cam.yaw),
    W = _d.copy(S.wish);
  if (!W.lengthSq()) W.set(s, 0, c);
  const f = Math.max(0, W.x * s + W.z * c),
    pit = cam.pitch - 0.2, // 카메라가 어깨 위에서 조금 내려다보는 만큼
    k = (cos(pit) - 1) * f;
  W.set(W.x + s * k, -sin(pit) * f, W.z + c * k).normalize();
  unbrake();
  S.charge = S.swapT = S.turn = 0; // 줄을 놓는 보너스와 겹치지 않는다
  S.v.set(0, 0, 0);
  releaseAll();
  S.v.copy(W).multiplyScalar(b.sp * FLING[G.me.ci]);
  S.air = 1;
  ring(S.p, W.clone(), 2.4, 0.32, G.me.ch.col[4]);
  sfx('leap', null, 0.7);
  sfx('whoosh');
  return true;
}
function brakeStep(dt, still) {
  const v = S.v,
    r = S.rope,
    fly = G.me.ch.fly,
    no = still || S.hot > 0 || S.mode !== 'play' || G.panel || S.lockT > 0 || S.dash > 0 || S.slam || S.atk || S.hold?.spin; // 과열되면 짧은 줄로도 버티지 못한다
  let b = S.brk;
  if (!b) {
    if (!keys.KeyZ) return;
    if (S.ground) S.brk = { done: true }; // 땅에서는 미끄러지며 멈추기만 한다
    if (S.ground || no || !S.swing || S.brakeCd > 0) return;
    b = S.brk = { t: 0, sp: v.length(), lim: 0, low: 0, hook: false, done: false };
    S.trick = S.queue = S.wall = null;
    S.flipT = S.zip = S.kick = 0;
    if (!r.on && !fly) {
      if (S.energy < 12) {
        b.done = true;
        msg('기력이 모자랍니다');
        return sfx('deny');
      }
      S.energy -= 12;
      // 뒤쪽 위에 짧은 줄을 걸어 몸을 붙든다. 걸 곳이 없으면 속력만 조금 줄인다
      const hs = Math.hypot(v.x, v.z),
        back = hs > 2 && findAnchor(0, V(-v.x / hs, 0, -v.z / hs)),
        h = (!S.hook.on || S.hook.zip) && (back && back.q.distanceTo(S.p) < 45 ? back : findAnchor() || back);
      b.lim = h ? 1.3 : 0.45;
      b.low = h ? 0 : 0.35;
      if (h) {
        b.hook = true;
        Object.assign(S.hook, { on: true, t: 0, hand: r.hand === 'L' ? 'R' : 'L', L: 1, min: 1, car: null, foe: null, zip: true });
        S.hook.a.copy(h.q);
        ropeSound();
      }
    }
    sfx(fly ? 'ignite' : 'whoosh', null, 0.8, 0.8);
  }
  if (b.done) {
    if (!keys.KeyZ) S.brk = null;
    return;
  }
  b.t += dt;
  if (no || S.ground || (!r.on && !fly && b.t > b.lim)) return unbrake();
  if (!keys.KeyZ && b.t > 0.18) {
    if (!S.wish.lengthSq() || !fling()) unbrake();
    return;
  }
  const left = (t) => Math.max(b.low, 1 - t / STOP);
  v.multiplyScalar(left(b.t) / (left(b.t - dt) || 1));
  S.brake = 0.3;
  S.wallCd = Math.max(S.wallCd, 0.1); // 멈추는 동안 벽 달리기가 시작되지 않게
  if (b.hook && S.hook.zip && !r.on) S.hookT = 0.1;
}
/* ───── 벽 오르기 ─────
   달리기 키를 누른 채 건물 쪽으로 달리면 양손으로 사슬을 번갈아 위로 던져 걸고, 당기며 벽을 뛰어 오른다. S.wall.up 이 1 이면 오르는 중이다.
   사슬은 스윙의 줄을 그대로 쓴다(S.rope 가 방금 던진 손, S.rope2 가 앞서 던져 아직 당기는 손). 팔, 줄, 이펙트, 다른 참가자의 화면이 모두 스윙과 같은 길로 돈다.
   마우스 단추로 쥔 줄이 아니라서 btn 은 -1 이다: 단추를 떼어도 놓이지 않고, 벽을 떠나면 step 이 걷는다 */
const CLIMB = [13, 10.5, 14, 16, 13.5], // 오르는 빠르기(m/s). 순서는 CHARS 와 같다
  runKey = () => keys.ShiftLeft || keys.ShiftRight;
const canClimb = () => runKey() && S.mode === 'play' && !(S.wallCd > 0) && !S.fly && !S.ride && !S.slam && !S.dash && !(S.brake > 0) && !S.hold && !S.hook.on && !S.atk && !S.cast;
export const HAUL = 6.6; // 사슬 한 번에 오르는 높이(m). 세 걸음이다(poseMove.js 의 ASCENT)
function climbUp(ax, n, im, y1) {
  const v = S.v;
  S.rope.on = S.rope2.on = S.jcOn = false;
  S.jc = S.flipT = S.zip = S.land = S.roll = 0;
  S.trick = S.queue = null;
  S.wall = { n: V(ax === 'x' ? n : 0, 0, ax === 'z' ? n : 0), t: 0, dir: 1, up: 1, out: 0, touch: 0.12, y1, gone: HAUL };
  v.y = v.y < -6 ? v.y * 0.35 : Math.min(20, Math.max(v.y, 7) + Math.max(0, im) * 0.4); // 달려온 힘을 위로 돌린다. 떨어지다 붙으면 조금 미끄러진 뒤 오른다
  v[ax] = 0;
  S.ground = false;
  S.air = 1;
  G.me.lastPh = S.phase = S.rope.hand === 'L' ? 0 : PI; // 던지는 손과 반대쪽 무릎이 함께 올라오게 걸음을 맞춘다
}
// 벽 앞에 쓰레기통 따위가 끼어 발이 묶이면 그것을 딛고 벽에 붙는다
let pinned = 0;
function mount(dt) {
  const p = S.p,
    W = S.wish,
    a = Math.abs(W.x) > Math.abs(W.z) ? 'x' : 'z',
    o = a === 'x' ? 'z' : 'x',
    n = -Math.sign(W[a]);
  pinned = S.ground && Math.abs(W[a]) > 0.8 && Math.hypot(S.v.x, S.v.z) < 1.5 && canClimb() ? pinned + dt : 0;
  if (pinned < 0.15) return;
  for (const b of near(p.x - W.x, p.z - W.z, p.x + W.x, p.z + W.z)) {
    const gap = (n > 0 ? p[a] - b[a + 1] : b[a + 0] - p[a]) - R;
    if (!b.hook || gap < 0 || gap > 1.1 || b.y0 > p.y || b.y1 - p.y < 2.6 - HH || p[o] < b[o + 0] || p[o] > b[o + 1]) continue;
    climbUp(a, n, 0, b.y1);
    S.wall.out = gap;
    return;
  }
}
// 다음 손의 사슬을 나아가는 쪽 위의 벽에 건다. 걸 벽이 없으면(꼭대기 가까이) 앞서 건 사슬을 끝까지 당긴다
function throwUp(w, sp) {
  const p = S.p,
    v = S.v,
    a = w.n.x ? 'x' : 'z',
    o = w.n.x ? 'z' : 'x',
    q = ROPES[G.me.ci],
    hand = S.rope.hand === 'L' ? 'R' : 'L',
    far = HAUL + sp * (q.wind + q.fly) + 1.2, // 다음 사슬이 걸려 이 손을 놓을 때까지 머리 위에 남는 거리
    l = Math.hypot(v.y, v[o]) || 1;
  _a[a] = p[a] - w.n[a] * (R + w.out + 0.15); // 벽면 바로 안쪽을 짚어 벽이 있는지 본다
  _a[o] = p[o] + (v[o] / l) * far + (w.n.x - w.n.z) * (hand === 'L' ? 0.45 : -0.45);
  for (_a.y = p.y + far * Math.max(0.35, v.y / l); ; _a.y -= 0.6) {
    if (_a.y < p.y + 1.8) return;
    if (near(_a.x, _a.z, _a.x, _a.z).some((b) => _a.x > b.x0 && _a.x < b.x1 && _a.z > b.z0 && _a.z < b.z1 && _a.y > b.y0 && _a.y < b.y1)) break;
  }
  _a[a] += w.n[a] * 0.17;
  [S.rope, S.rope2] = [S.rope2, S.rope];
  Object.assign(S.rope, { on: true, hit: false, t: 0, held: 0, tension: 0, hand, btn: -1, L: p.distanceTo(_a), min: 0 });
  S.rope.a.copy(_a);
  S.rope.phys.copy(_a);
  w.gone = 0;
  ropeSound(0.55);
}
function climb(dt, W, still) {
  const w = S.wall,
    v = S.v,
    n = w.n,
    a = n.x ? 'x' : 'z',
    o = n.x ? 'z' : 'x',
    into = -W.x * n.x - W.z * n.z;
  w.t += dt;
  if (!runKey() || still || into < -0.5 || S.dash > 0 || S.atk || S.hook.on || S.hold) {
    S.wall = null;
    S.wallCd = 0.25;
    v[a] += n[a] * 2.5;
    return;
  }
  const weak = S.hpMax ? clamp((0.42 - S.hp / S.hpMax) / 0.42, 0, 1) : 0,
    q = ROPES[G.me.ci],
    sp = CLIMB[G.me.ci] * (S.over > 0 ? 1.35 : 1) * (S.buff?.haste ? 1.2 : 1) * (1 - weak * 0.3),
    c = S.rope.on ? S.rope.t - q.wind - q.fly : 0,
    beat = c > 0 ? 0.9 + 0.5 * Math.exp(-c * 6) : 0.9; // 사슬이 걸린 직후에 확 당겨 오르고 조금씩 느려진다
  // 달리는 쪽을 놓으면 사슬에 매달려 멈춘다
  v.y = damp(v.y, Math.max(0, into) * sp * beat, 7, dt);
  v[o] = damp(v[o], W[o] * sp * 0.8, 6, dt);
  // 발코니, 간판, 띠 장식, 튀어나온 난간이 길을 막으면 벽을 차고 나와 사슬에 매달린 채 넘는다. out 은 벽에서 떨어져 나온 거리다
  const p = S.p;
  let to = jut(p, n, R + w.out, Math.max(0, v.y));
  for (const b of near(p.x - n.x, p.z - n.z, p.x, p.z)) {
    const d = (n[a] > 0 ? b[a + 1] - p[a] : p[a] - b[a + 0]) + R + w.out;
    if (d > to && d < 1.7 && b.y0 > p.y + HH * 0.8 && b.y0 < p.y + HH + 0.2 + v.y * (0.06 + d / 8) && p[o] + R > b[o + 0] && p[o] - R < b[o + 1]) to = d;
  }
  const was = w.out;
  w.out = Math.max(0, was + clamp(damp(was, to, 14, dt) - was, -7 * dt, 8 * dt));
  if (w.out < 0.01 && !to) w.out = 0;
  v[a] = n[a] * (w.out ? (w.out - was) / dt : -1.5); // 벽에 붙는 힘
  if (w.out && p.y - HH < w.y1 - 0.3) w.touch = 0.12;
  w.gone += Math.hypot(Math.max(0, v.y), v[o]) * dt;
  if (w.gone >= HAUL && v.y > 2) throwUp(w, sp);
  for (const r of [S.rope, S.rope2]) if (r.on) (r.t += dt), (r.tension = r.t > q.wind + q.fly ? 120 : 0);
  if (S.rope2.on && S.rope.t > q.wind + q.fly) S.rope2.on = false; // 새 사슬이 걸리면 앞 사슬을 놓는다
}
// 벽 달리기: 줄이 있으면 높이를 지키고, 없으면 점점 아래로 흐른다
function wallRun(dt, W, still) {
  if (S.wall.up) return climb(dt, W, still);
  const w = S.wall,
    v = S.v,
    n = w.n,
    o = n.x ? 'z' : 'x',
    a = n.x ? 'x' : 'z',
    ch = G.me.ch;
  w.t += dt;
  w.dir = Math.sign(v[o]) || w.dir;
  const want = W.x * (o === 'x' ? w.dir : 0) + W.z * (o === 'z' ? w.dir : 0),
    away = W.x * n.x + W.z * n.z,
    top = Math.max(ch.run * 1.25, 14);
  if (away > 0.75 || want < -0.5 || Math.abs(v[o]) < 4 || S.p.y < HH + 0.5) {
    S.wall = null;
    S.wallCd = 0.25;
    v[a] += n[a] * 2.5;
    return;
  }
  v[o] = damp(v[o], w.dir * Math.max(top, Math.abs(v[o]) * 0.99), want > 0.2 ? 2.2 : 0.4, dt);
  v[a] = -n[a] * 1.5; // 벽에 붙는 힘
  v.y = S.rope.on ? damp(v.y, want > 0.2 ? 1.6 : -0.6, 4, dt) : damp(v.y, -0.6 - w.t * w.t * 5.5, 5, dt);
}
/* ───── 넘기 ─────
   달리다 앞을 막는 낮은 것(차, 화분, 우체통, 난간, 담)은 멈추지 않고 손으로 짚고 넘는다. 몸은 물건의 높이를 따라 솟고, 다 넘으면 떨어진다.
   뒤쪽 끝이 멀면(차의 앞뒤, 단) 그 위에 올라선다. 상태는 곡예(S.trick 의 h)에 실려 있어 줄을 걸거나 벽에 붙거나 다른 곡예를 하면 저절로 끝나고, 남의 화면에서도 같은 자세로 보인다 */
const solid = (c) => {
    // 넘을 만한 것: 건물과 담, 땅에 박힌 물건, 차, 무거운 물건. 상자나 고깔은 걷어차고 쓰러진 사람은 지나간다
    const q = owners.get(c.handle),
      b = c.parent();
    return !b || b.isFixed() || (!!q && !(q.t?.mass < 20));
  },
  probe = (x, y, z, d, l) => world.castRay({ origin: { x, y, z }, dir: d }, l, true, undefined, 0xffff0003, undefined, undefined, solid)?.timeOfImpact ?? Infinity,
  DOWN = V(0, -1, 0),
  REACH = 2.05, // 이 높이에서 내려다보며 잰다
  LOW = 0.35,
  HIGH = 1.7;
function hurdle(W, dt) {
  const p = S.p,
    v = S.v,
    hs = Math.hypot(v.x, v.z),
    y = p.y - HH;
  if (!W.lengthSq() || !(S.swing || S.fight || runKey()) || S.fly || S.jcOn || S.roll > 0 || S.dash > 0 || S.atk || S.cast || S.hold || S.hook.on || S.gun > 0 || S.mode !== 'play') return;
  const d = hs > 3 ? _a.set(v.x / hs, 0, v.z / hs) : _a.copy(W);
  if (d.dot(W) < 0.7) return;
  const sp = Math.max(hs, 5.5),
    see = (h, l, o = 0) => probe(p.x + d.z * o, y + h, p.z - d.x * o, d, l), // o: 왼쪽으로 비켜선 만큼
    ahead = R + clamp(sp * 0.2, 0.7, 2.6),
    far = see(0.42, ahead);
  // 신호등, 가로등, 나무처럼 가는 기둥과 건물 모서리는 비켜 지나간다. 몸 너비의 절반 넘게 막혔으면 벽이다
  let n = 0,
    side = hurdles & 1 ? 0.1 : -0.1;
  for (let i = -3; i < 4; i++) if (see(1.2, ahead, i * 0.14) < Infinity) n++, (side += i);
  if (n && n < 4) v.addScaledVector(_b.set(d.z, 0, -d.x), (side > 0 ? -45 : 45) * dt);
  if (far === Infinity) return;
  let h = 0,
    L = 0; // 다 넘는 거리. 0 이면 뒤쪽 끝을 못 찾았다
  const top = [];
  for (let i = 0; i < 10 && !L; i++) {
    const s = far + 0.12 + i * 0.36,
      t = REACH - probe(p.x + d.x * s, y + REACH, p.z + d.z * s, DOWN, REACH);
    if (i && t < 0.3) L = s + R;
    else if (i ? t > HIGH && i < 4 : t > HIGH || t < LOW) return;
    else if (t > HIGH) break;
    else top.push(t);
  }
  const on = !L;
  if (on) top.length = 2;
  h = Math.max(...top);
  if (h > HIGH) return;
  L ||= far + 0.6;
  const room = L + (on ? 0.1 : 0.9);
  if (see(h + 0.5, room) < Infinity || see(h + 1.55, room) < Infinity) return; // 넘어갈 자리가 없다
  if (!on && y < 3 && !land(p.x + d.x * (L + 1.6), p.z + d.z * (L + 1.6))) return; // 강가의 난간은 넘지 않는다
  const D = Math.max(0.25, far - R - 0.05),
    fall = on ? 0.1 : Math.sqrt(h / 12),
    dur = clamp(L / sp + fall, 0.36, 0.95),
    shut = probe(p.x + d.x * far, y + h + 0.3, p.z + d.z * far, _b.set(d.z, 0, -d.x), 1) < 1; // 왼쪽이 막혔으면 오른손으로 짚는다
  S.trick = { ...newTrick('h'), dur, over: [clamp(D / sp / dur, 0.1, 0.5), clamp(L / sp / dur, 0.4, 0.9)], hand: shut ? -1 : hurdles++ & 1 ? 1 : -1, hop: { p: p.clone(), d: d.clone(), D, L, h: h + 0.07, sp } };
  S.queue = null;
  S.ground = false;
  S.land = 0;
  sfx('jump', null, 0.7);
}
let hurdles = 0;
function hopStep(q, dt) {
  const v = S.v,
    s = (S.p.x - q.p.x) * q.d.x + (S.p.z - q.p.z) * q.d.z,
    left = q.p.y + q.h * sin((clamp((s + q.sp * dt) / q.D, 0, 1) * PI) / 2) - S.p.y, // 한 걸음 앞의 높이. 지금 높이로 재면 첫 걸음에 땅을 디딘 것이 되어 끊긴다
    go = s > q.D - 0.08 && left > 0.12 ? 0 : q.sp; // 아직 덜 올랐으면 물건 앞에서 마저 오른다
  q.t = (q.t || 0) + dt;
  if (s >= q.L || q.t > q.L / q.sp + 0.4) return (S.trick.hop = null), false;
  v.set(q.d.x * go, clamp(left / dt, -5, 14), q.d.z * go);
  return true;
}
export function step(dt) {
  S.prev.copy(S.p);
  const v = S.v,
    p = S.p,
    r = S.rope;
  const mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0),
    mz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const fs = sin(cam.yaw),
    fc = cos(cam.yaw);
  S.wish.set(fs * mz - fc * mx, 0, fc * mz + fs * mx);
  const still = S.down > 0 || S.gasp > 0.5 || S.sink > 0 || S.tug || S.cast || S.bound;
  if (S.mode !== 'play' || still || G.panel) S.wish.set(0, 0, 0);
  for (const n of ['zip', 'zipCd', 'wallCd', 'kick', 'dash', 'lockT', 'brake', 'brakeCd']) S[n] = Math.max(0, (S[n] || 0) - dt);
  if (S.ride) return rideStep(dt);
  if (S.jcOn && S.rail) S.jc = Math.min(1, S.jc + dt / 0.95);
  if (S.rail && railStep(dt)) return;
  if (S.wish.lengthSq()) S.wish.normalize();
  brakeStep(dt, still);
  const ch = G.me.ch,
    hs = Math.hypot(v.x, v.z),
    W = S.wish,
    brake = S.brake > 0,
    skid = keys.KeyZ && S.ground && !still && !G.panel && S.mode === 'play';
  S.cd = Math.max(0, S.cd - dt);
  S.over = Math.max(0, S.over - dt);
  S.quake = Math.max(0, S.quake - dt);
  if (S.jcOn) {
    if (!S.ground && S.air > 0.12) {
      S.jcOn = false;
      S.jc = 0;
    } else S.jc = Math.min(1, S.jc + dt / 0.95);
  }
  const weak = S.hpMax ? clamp((0.42 - S.hp / S.hpMax) / 0.42, 0, 1) : 0, // 다치면 느려진다
    slow = S.jcOn && S.jc > 0.1 ? 0.6 : 1,
    top = ch.run * (S.over > 0 ? 1.8 : 1) * (S.buff?.haste ? 1.3 : 1) * slow * (1 - weak * 0.3);
  if (r.on) S.slam = false;
  S.glide = !!(ch.glide && !brake && keys.Space && !S.ground && !r.on && !S.trick && !S.wall && S.air > 0.25 && v.y < 2 && S.mode === 'play' && !S.bound);
  S.fly = !!(ch.fly && !(S.hot > 0) && S.swing && !S.ground && S.air > 0.2 && !S.slam && !S.wall && !(S.kick > 0) && S.mode === 'play' && !still);
  if (ch.fly && S.mode === 'play') heatStep(dt);
  S.slide = S.ground && hs > (skid ? 2.5 : top / slow + 2.5) && !(S.roll > 0); // 달리다 점프를 모아 느려지는 것은 미끄러짐이 아니다
  if (S.ground && !still && !r.on) hurdle(W, dt);
  let hop = false;
  if (S.slide) {
    S.land = Math.max(S.land, 0.26);
    S.landPow = Math.max(S.landPow, 0.65);
  } // 빠르게 내려오면 미끄러지며 멈춘다
  if (S.bound) {
    // 묶이면 그 자리에 멈추고, 공중이었으면 곧장 떨어진다
    v.x = damp(v.x, 0, 9, dt);
    v.z = damp(v.z, 0, 9, dt);
    S.roll = 0;
    S.slide = false;
  } else if (S.dash > 0 || brake);
  else if (S.trick?.hop && !r.on && !S.wall && hopStep(S.trick.hop, dt)) hop = true;
  else if (S.ground && !r.on) {
    const sp = skid ? 0 : S.land > 0.25 ? 4 : S.swing ? top : keys.ShiftLeft || keys.ShiftRight ? top * (S.fight ? 0.85 : 0.7) : (S.fight ? 6.4 : 2.6) * (1 - weak * 0.3),
      load = !S.hold ? 1 : S.hold.spin ? 0.4 : S.hold.p.r.type === 2 ? 0.55 : 0.8, // 사람을 끄는 만큼 느려진다
      k = skid ? 5 : S.slide ? 1.7 : W.lengthSq() ? 7 : 10;
    v.x = damp(v.x, W.x * sp * load, k, dt);
    v.z = damp(v.z, W.z * sp * load, k, dt);
  } else if (S.fly) flyStep(dt);
  else {
    // 미는 힘은 나아가는 쪽 몫만 준다. 옆으로 누른 몫은 힘을 보태지 않고 방향만 튼다
    const k = clamp((hs - 3) / 5, 0, 1),
      go = (r.on ? 13 : S.glide ? 17 : 11) * dt;
    _c.set(v.x, 0, v.z).multiplyScalar((W.x * v.x + W.z * v.z) / (hs * hs || 1));
    v.addScaledVector(W, go * (1 - k)).addScaledVector(_c, go * k);
    if (!S.wall && !(S.kick > 0) && !S.slam) steer(dt, W, r.on && r.tension > 0);
    else S.turn = 0;
  }
  if (S.wall) wallRun(dt, W, still);
  else if (!S.fly && !brake && !hop) v.y -= (24 - (r.on ? ch.lift : 0)) * dt * (S.zip > 0 ? 0.35 : 1);
  if (S.rope.btn < 0 && !S.wall?.up) (S.rope.on = S.rope2.on = false), (S.rope.btn = S.rope2.btn = 0); // 벽을 떠나면 오르던 사슬을 걷는다
  if (S.glide && v.y < -3.5) {
    const lift = v.y;
    v.y = damp(v.y, -3.5, 11, dt);
    const g = (v.y - lift) * 0.3;
    v.x += sin(S.yaw) * g;
    v.z += cos(S.yaw) * g;
  } // 하강 속도를 전진 속도로
  {
    const sp = v.length(),
      k = r.on ? 0.0022 : S.glide ? 0.011 : v.y < -15 ? 0.0055 : 0.0075;
    if (!S.fly) v.multiplyScalar(1 - Math.min(0.5, k * sp * dt)); // 속도 제곱에 비례하는 공기저항
    const cap = S.boost ? 60 : 50;
    if (sp > cap) v.setLength(Math.max(cap, sp - 30 * dt));
  }
  p.addScaledVector(v, dt);
  S.boost = !!(keys.ShiftLeft || keys.ShiftRight) && !brake && ((r.on && r.btn >= 0) || (S.fly && W.lengthSq())) && S.energy > (S.fly && !S.boost ? 15 : 0); // 날 때 기력이 바닥나면 조금 차야 다시 켜진다
  if (S.boost) {
    S.energy = Math.max(0, S.energy - (S.over > 0 ? 0 : ch.drain) * dt);
    const sp = v.length() || 1;
    if (!S.fly) v.multiplyScalar(1 + (ch.boost * (S.over > 0 ? 1.5 : 1) * dt) / sp);
  } else if (!brake || r.on || ch.fly) S.energy = Math.min(100, S.energy + 9 * dt);
  if (S.wall?.up); // 오르는 사슬은 climb 이 당긴다
  else if (r.on && brake) {
    // 그 자리에 매달린다. 줄은 지금 길이로 팽팽하게 둔다
    for (const q of [r, S.rope2]) if (q.on) (q.held = q.t += dt), (q.L = Math.max(q.min, p.distanceTo(q.phys))), (q.tension = 120);
  } else if (r.on && S.wall) {
    // 벽에서는 줄이 몸을 당기지 않고 받쳐 준다. 지나친 고정점은 앞쪽으로 다시 건다
    const w = S.wall;
    for (const q of [r, S.rope2]) if (q.on) (q.t += dt), (q.L = Math.max(q.min, p.distanceTo(q.phys)));
    if ((r.a.x - p.x) * w.n.z * w.n.z * w.dir + (r.a.z - p.z) * w.n.x * w.n.x * w.dir < -4 && r.t > 0.4) {
      const h = findAnchor();
      S.rope2.on = false;
      if (h && (h.q.x - p.x) * w.n.z * w.n.z * w.dir + (h.q.z - p.z) * w.n.x * w.n.x * w.dir > 3) attach(r, h, r.hand, r.btn);
      else r.on = false;
    }
    if (r.on && p.y > r.a.y - 1.5) r.on = S.rope2.on = false;
  } else if (r.on) {
    pull(r, dt);
    if (S.rope2.on) {
      pull(S.rope2, dt);
      S.charge = Math.min(1, S.charge + dt / 0.7);
      if (p.y > S.rope2.a.y - 1.5) S.rope2.on = false;
    }
    if (p.y > r.a.y - 1.5 && r.t > 0.3) release();
  }
  S.swapT = Math.max(0, S.swapT - dt);
  if (!S.rope2.on && !S.swapT) S.charge = 0;
  p.x = clamp(p.x, -EDGE - 160, EDGE + 160);
  p.z = clamp(p.z, -EDGE - 160, EDGE + 160);
  const g = collide() || S.onBody > 0;
  for (const q of [S.rope, S.rope2]) if (q.on) q.L = Math.max(q.L, p.distanceTo(q.phys) - ch.stretch); // 벽에 막히면 줄도 그만큼 풀린다
  if (g && S.rope.on && S.rope.t > 0.35) releaseAll();
  if (S.wall && (g || (S.wall.touch -= dt) <= 0)) S.wall = null;
  else if (S.wall?.up && S.wall.touch < 0.1 && p.y - HH > S.wall.y1 - 0.3 && p.y - HH - floorBelow(_b.copy(p).addScaledVector(S.wall.n, -R - S.wall.out - 0.6)) < 1) {
    // 벽이 끝났다: 난간을 넘어 옥상으로
    v.y = clamp(v.y * 0.55, 5, 7.5);
    v.addScaledVector(S.wall.n, -7.5);
    S.wall = null;
    S.wallCd = 0.2;
    S.jumped = false;
    S.trick = cam.fp || ch.fly ? null : newTrick('v');
    sfx('whoosh');
  }
  S.ground = g;
  mount(dt);
  S.air = S.ground ? 0 : S.air + dt;
  if (g || r.on) S.jumped = false;
  S.land = Math.max(0, S.land - dt);
  if (g) S.combo = 0;
  if (S.flipT > 0 && (S.flipT -= dt) <= 0 && !g && !r.on && !S.trick && !S.wall && !S.glide && v.y > 1) S.trick = newTrick('auto');
  if (S.trick && (S.trick.t += dt) >= S.trick.dur) trickDone(S.trick);
  if (S.mode === 'play')
    orbs.forEach((o, i) => {
      if (!o.visible || o.position.distanceToSquared(p) >= 3.4 * 3.4) return;
      S.combo++;
      if (gain(4)) levelUp();
      S.energy = Math.min(100, S.energy + 30);
      sfx('orb', null, 1.2, 2 ** (Math.min(S.combo, 10) / 12));
      burst(o.position, 26, { c: 0xffc65c, sp: 9, size: 0.5, life: 0.7, add: 1 });
      ring(o.position, _c.copy(v).normalize(), 4, 0.45, 0xffc65c);
      G.takeOrb(i);
    });
}
