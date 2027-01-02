// 레이드 빌런 열 명의 기믹과 딜량 집계. 방장이 단계를 정해 상태를 통째로 알리고(bg), 맞았는지와 풀어냈는지는 각자 제 몸만 보고 알린다.
// GIM 표의 뜻: gap 다음까지 쉬는 초, start 방장이 시작, host 방장이 매 프레임, on 모두가 단계가 바뀔 때, show 모두가 매 프레임, win 풀었을 때 [빈틈 초, 글], fail 놓쳤을 때 모두의 화면
import * as THREE from 'three';
import { G, HH, PI, S, UP, V, cam, clamp, cos, keys, lerp, sin, wrap } from './core.js';
import { PITCH } from './city.js';
import { scene, warm } from './view.js';
import { NOISE, U as SURF } from './surface.js';
import { BOSS, bossRig, elFx } from './boss.js';
import { K, bend, burst, dust, emit, flash, line, ring, rv, smokeUp, spark, star, surface } from './fx.js';
import { box, cyl, join, orb, paint, ringG, turn } from './geo.js';
import { net } from './net.js';
import { sfx } from './audio.js';
import { alarm } from './events.js';
import { busy } from './combat.js';
import { releaseAll } from './moves.js';
import { keyName } from './input.js';
import { B, RAID, blow, body, hitMe, kneel, lane, mine, pound, road, tele, up } from './raid.js';

/* ───── 상태 ───── */
const ZERO = { n: 0, s: 0, u: 0, id: -1, v: 0, w: 0, g: 0, f: 0, inf: 0, got: 0 };
// n 몇 번째 기믹, s 단계(0 쉼), u 단계가 시작된 뒤 초, id 노리는 사람, v 게이지 0~1, w 갈래, g 풀어낸 수, f 놓친 수,
// inf 감염된 사람과 got 약병을 든 사람(번호를 비트로), p 자리 [{x, z, h 남은 내구}], tie 묶인 사람 → 남은 조임 1~0
export const M = { ...ZERO, p: [], tie: new Map() };
export const I = {}; // 내 몸만의 것: v 감염이나 추위 0~100, at 묶인 자리
const bad = new Set(), // 이번 기믹에 걸린 사람 (방장)
  tieT = new Map(),
  told = {}; // 이 싸움에서 이미 풀이를 알려 준 기믹
let next = 12,
  dirty = false,
  wait = 0,
  seen = false,
  fed = 0,
  depth = 0,
  kit = null;
const q0 = () => GIM[RAID.k],
  c0 = () => BOSS[RAID.k].c,
  host = () => !net.up,
  self = () => mine() && S.mode === 'play' && !busy(),
  feet = () => S.p.y - HH,
  dist = (a, b = S.p) => Math.hypot(a.x - b.x, a.z - b.z),
  live = () => [...RAID.who].filter((i) => up(body(i))),
  pick = () => live().sort(() => Math.random() - 0.5)[0] ?? -1,
  name = (i) => net.players.get(i)?.name || '동료',
  left = () => M.p.filter((p) => p.h > 0).length,
  any = () => true,
  _a = V(),
  _b = V(),
  _c = V();
const say = (k, long, short = long) => {
  if (mine()) alarm(told[k] ? short : long, 0xffe0b0);
  told[k] = 1;
};
const SAFE = 0x5dff9a; // 들어가면 사는 곳은 언제나 초록
const pose = (act, w) => Object.assign(B, { act, at: 0, w, long: 0.4, air: null });

/* ───── 방장: 시작, 단계, 끝 ───── */
const send = () => {
  dirty = false;
  wait = 0.1;
  G.tellAll?.(snap());
};
function stage(s, o) {
  Object.assign(M, { s, u: 0, ...o });
  onStage();
  send();
}
function begin(o) {
  bad.clear();
  Object.assign(M, { n: M.n + 1, w: 0, id: -1, v: 0, got: 0 });
  stage(1, o);
}
// r 0 그냥 끝남, 1 풀어냄, 2 놓침
function finish(r) {
  const q = q0();
  if (r === 1) {
    M.g++;
    won();
  }
  if (r === 2) {
    M.f++;
    q.fail?.();
  }
  Object.assign(M, { s: 0, u: 0, id: -1, got: 0 });
  if (!q.keep) M.p = [];
  if (!RAID.k) M.tie.clear();
  next = q.gap * (0.85 + Math.random() * 0.3);
  send();
}
function won() {
  const q = q0(),
    [sec, t] = q.win;
  q.burst?.();
  sfx('win');
  kneel(sec + (RAID.k === 9 && M.w ? 2 : 0), t);
  flash(_a.copy(B.p).setY(B.tall * 0.6), 0xffe6b0, 5);
  star(_a, 4, 0xffe6b0, 0.3);
}
const setH = (i, h) => {
  M.p[i].h = h;
  q0().mark?.(i, h);
  dirty = true;
};
// 선 사람의 반보다 적게 걸리면 풀어낸 것으로 친다. 혼자면 한 번도 걸리지 않아야 하고, 모두 쓰러졌으면 놓친 것이다
const passed = () => bad.size * 2 < live().length;
// 빌런 둘레의 길 위에서 서로 떨어진 자리 n 곳. 바깥쪽 그늘도 건물에 막히지 않는 곳만 고른다
function spots(n, r0, r1) {
  const L = [];
  for (let k = 0; L.length < n && k < 400; k++) {
    const a = Math.random() * PI * 2,
      r = r0 + Math.random() * (r1 - r0),
      free = (e) => {
        const p = V(B.p.x + sin(a) * (r + e), 0, B.p.z + cos(a) * (r + e)),
          g = road(p.clone());
        return g.distanceTo(p) < 0.3 ? g : null;
      },
      p = free(0);
    if (k < 300 && (!p || !free(2.6) || L.some((o) => dist(o, p) < 5))) continue;
    const g = p || road(V(B.p.x + sin(a) * r, 0, B.p.z + cos(a) * r));
    L.push({ x: +g.x.toFixed(1), z: +g.z.toFixed(1), h: 1 });
  }
  return L;
}
const NEED = { 0: 9, 3: 8, 4: 10 }; // 묶임을 푸는 데 드는 연타 수
function tieOn(id) {
  if (M.tie.has(id) || !NEED[RAID.k]) return;
  M.tie.set(id, 1);
  tieT.set(id, 0);
  dirty = true;
  if (!RAID.k) stage(2, { id });
}
function loosen(id, k) {
  if (!M.tie.has(id)) return;
  const l = M.tie.get(id) - k;
  dirty = true;
  if (l > 0.001) return M.tie.set(id, l);
  if (!RAID.k) return finish(1);
  M.tie.delete(id);
}

/* ───── 통신 ───── */
export const snap = () => ({ t: 'bg', n: M.n, s: M.s, u: +M.u.toFixed(2), i: M.id, v: +M.v.toFixed(3), w: M.w, g: M.g, f: M.f, p: M.p.map((p) => [p.x, p.z, p.h]), q: [...M.tie].map(([i, l]) => [i, +l.toFixed(2)]), b: [M.inf, M.got] });
const num = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b,
  int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b,
  rows = (L, max, f) => Array.isArray(L) && L.length <= max && L.every((r) => Array.isArray(r) && f(r));
export function gotGim(m) {
  if (!/fight|end/.test(RAID.st) || !m || typeof m !== 'object') return;
  if (m.w === 'd') {
    // 마지막 숫자는 끝났다는 소식보다 늦게 올 수 있다
    if (!num(m.u, 0, 1e5) || !rows(m.l, 5, (r) => r.length === 3 && int(r[0], 0, 4) && num(r[1], 0, 1e9) && num(r[2], 0, 1e9))) return;
    MT.t = m.u;
    for (const [i, d, h] of m.l) Object.assign(tally(i), { d, h });
    return;
  }
  if (RAID.st !== 'fight') return;
  if (!int(m.n, 0, 1e6) || !int(m.s, 0, 2) || !num(m.u, 0, 1e3) || !int(m.i, -1, 4) || !num(m.v, 0, 1) || !int(m.w, 0, 9) || !int(m.g, 0, 1e4) || !int(m.f, 0, 1e4)) return;
  if (!rows(m.p, 8, (r) => r.length === 3 && num(r[0], -1e4, 1e4) && num(r[1], -1e4, 1e4) && num(r[2], 0, 300))) return;
  if (!rows(m.q, 5, (r) => r.length === 2 && int(r[0], 0, 4) && num(r[1], 0, 1)) || !Array.isArray(m.b) || m.b.length !== 2 || !m.b.every((x) => int(x, 0, 31))) return;
  const old = { n: M.n, s: M.s, g: M.g, f: M.f, w: M.w, p: M.p };
  // 풀거나 놓친 장면은 옛 자리에서 일어난다. 도중에 들어온 사람에게 지난 일은 보이지 않는다
  if (seen && m.g > old.g) won();
  if (seen && m.f > old.f) q0().fail?.();
  seen = true;
  Object.assign(M, { n: m.n, s: m.s, id: m.i, v: m.v, w: m.w, g: m.g, f: m.f, inf: m.b[0], got: m.b[1], p: m.p.map(([x, z, h]) => ({ x, z, h })), tie: new Map(m.q) });
  if (m.n === old.n) M.p.forEach((p, i) => old.p[i] && p.h !== old.p[i].h && q0().mark?.(i, p.h));
  if (m.n !== old.n || m.s !== old.s || m.w !== old.w) {
    M.u = m.u;
    if (M.s) onStage();
  }
}
// 내가 한 일을 방장에게 알린다
const tell = (w, o) => (net.up ? G.tell({ t: 'bg', w, n: M.n, ...o }) : gimDo(net.id, { w, n: M.n, ...o }));
export function gimDo(id, m) {
  if (net.up || RAID.st !== 'fight' || !RAID.who.has(id) || !m || typeof m !== 'object') return;
  const q = q0(),
    bit = 1 << id,
    now = m.n === M.n && M.s > 0;
  if (m.w === 'me') num(m.v, 0, 1e9) && (tally(id).h = m.v);
  else if (m.w === 'tie') (RAID.k || (now && M.s === 1 && !M.w)) && up(body(id)) && tieOn(id);
  else if (m.w === 'pull') loosen(id, 1 / (NEED[RAID.k] || 9));
  else if (m.w === 'cut') int(m.i, 0, 4) && loosen(m.i, 0.2);
  else if (m.w === 'hit') now && int(m.i, 0, 7) && M.p[m.i]?.h > 0 && q.hit?.(m.i, id);
  else if (m.w === 'bad') now && bad.add(id) && q.miss?.(id);
  else if (m.w === 'ok') now && M.id === id && q.ok?.(m.i);
  else if (m.w === 'use' && M.got & bit) {
    M.got &= ~bit;
    dirty = true;
    if (m.b === 1 && now && !(B.down > 0)) finish(1); // 한 번 맞히면 남은 약병도 함께 깨진다
  } else if (m.w === 'inf') {
    M.inf = m.b ? M.inf | bit : M.inf & ~bit;
    dirty = true;
  }
}

/* ───── 딜량 미터기 ───── */
export const MT = { t: 0, m: new Map() }; // t 싸운 초, m 번호 → { d 준 피해, h 맞은 피해, name, ci }
export function tally(id) {
  let r = MT.m.get(id);
  if (!r) MT.m.set(id, (r = { d: 0, h: 0 }));
  if (id === net.id) Object.assign(r, { name: G.me.ch.name, ci: G.me.ci });
  else if (net.players.has(id)) Object.assign(r, { name: name(id), ci: net.players.get(id).R.ci });
  return r;
}
export const board = () => {
  if (RAID.st === 'fight') for (const i of RAID.who) tally(i);
  return [...MT.m].map(([id, r]) => ({ id, ...r })).sort((a, b) => b.d - a.d).slice(0, 5);
};
const sendBoard = () => G.tellAll?.({ t: 'bg', w: 'd', u: +MT.t.toFixed(1), l: [...MT.m].slice(0, 5).map(([i, r]) => [i, Math.round(r.d), Math.round(r.h)]) });
let tick = 0,
  hp0 = 0;
function meter(dt) {
  if (S.hp < hp0 && mine()) I.hurt = (I.hurt || 0) + hp0 - S.hp;
  hp0 = S.hp;
  if (host()) MT.t += dt;
  if ((tick -= dt) > 0) return;
  tick = 0.5;
  if (mine()) tell('me', { v: Math.round(I.hurt || 0) });
  if (host()) sendBoard();
}

/* ───── 과녁: 꽃봉오리, 분신, 사슬, 묶인 동료. 보는 쪽에 가까운 하나가 G.boss(조준이 붙는 곳)이고, 때릴 수 있는 것은 MARK 전부다 ───── */
export const MARK = []; // 빌런과 부속. 범위 공격은 범위 안의 것을 모두 맞힌다
const PT = Array.from({ length: 12 }, () => ({ big: true, fi: -1, r: { type: 3 }, st: 'on', hp: 1, max: 1, p: V(), v: V(), rad: 1, tall: 2, i: -1, id: -1 }));
const score = (f) => {
  const dx = f.p.x - S.p.x,
    dz = f.p.z - S.p.z,
    s = sin(cam.yaw),
    c = cos(cam.yaw),
    far = Math.hypot(dx, dz);
  return Math.max(0, far - f.rad) * 0.15 + (dx * s + dz * c > 0 ? Math.max(0, Math.abs(dx * c - dz * s) - f.rad) : far + 4);
};
export function focus() {
  let n = 0;
  const put = (x, y, z, rad, tall, i, id = -1) => n < PT.length && Object.assign(PT[n++], { rad, tall, i, id }).p.set(x, y, z),
    part = q0().part;
  if (part && M.s) M.p.forEach((p, i) => p.h > 0 && (i || RAID.k !== 3) && put(p.x, 0, p.z, ...part, i));
  for (const id of M.tie.keys()) {
    const h = body(id);
    if (!h) continue;
    if (!RAID.k) {
      // 사슬: 나에게서 가장 가까운 마디를 때린다
      const u = clamp(((S.p.x - B.p.x) * (h.p.x - B.p.x) + (S.p.z - B.p.z) * (h.p.z - B.p.z)) / (dist(h.p, B.p) ** 2 || 1), 0.15, 1);
      put(lerp(B.p.x, h.p.x, u), Math.max(0, h.p.y - 1.5), lerp(B.p.z, h.p.z, u), 0.5, 3, -1, id);
    } else if (id !== net.id) put(h.p.x, h.p.y - HH, h.p.z, 1, 2.4, -1, id);
  }
  let best = hidden() ? null : B,
    s = best ? score(B) : 1e9;
  MARK.length = 0;
  if (best) MARK.push(B);
  for (let i = 0; i < n; i++) {
    MARK.push(PT[i]);
    const k = score(PT[i]);
    if (k < s) (s = k), (best = PT[i]);
  }
  return best;
}
// 부속은 피해량이 아니라 때린 횟수로 센다. 기관포와 주먹이 공평하도록 부속마다 간격을 둔다
export function partHit(f) {
  const T = (I.hit ||= {}),
    k = f.id < 0 ? f.i : 8 + f.id;
  if (G.clock - (T[k] ?? -9) < 0.24) return;
  T[k] = G.clock;
  spark(_a.set(f.p.x, f.p.y + f.tall * 0.5, f.p.z), 9, 6, null, c0());
  star(_a, 0.9, c0(), 0.1);
  sfx(RAID.k === 5 ? 'punch' : 'clank', _a, 0.9);
  if (f.id < 0) tell('hit', { i: f.i });
  else tell(f.id === net.id ? 'pull' : 'cut', { i: f.id });
}
// 빌런이 덜 아프게 맞는 때
export function guard() {
  const k = RAID.k,
    m = B.down > 0 ? 1 : k === 2 ? (M.s === 2 ? 1.15 : 0.45) : k === 5 && M.s && left() ? 0.4 : k === 9 && M.s ? 0.1 : 1;
  if (m < 1 && G.clock - (I.dull ?? -9) > 0.3) {
    I.dull = G.clock;
    spark(_a.set(lerp(S.p.x, B.p.x, 0.6), S.p.y + 0.6, lerp(S.p.z, B.p.z, 0.6)), 6, 5, null, k === 2 ? 0xc8ccd2 : c0());
    sfx('clank', _a, 0.7);
  }
  if (k === 1 && !(B.down > 0) && M.got & (1 << net.id) && G.clock - (I.used ?? -9) > 0.6) {
    // 든 약병을 빌런에게 던진다
    I.used = G.clock;
    line(S.p, _a.set(B.p.x, B.tall * 0.6, B.p.z), 0.4, 0xeaffb0, 0.25);
    sfx('glass', _a);
    tell('use', { b: 1 });
  }
  return m;
}
export const tookGim = (d) => {
  const k = RAID.k;
  if (k === 2 && M.s === 2) {
    M.v = Math.min(1, M.v + d / (B.max * 0.038));
    dirty = true;
    if (M.v >= 1) finish(1);
  }
  if ((k === 3 && M.s && M.u > 0.7) || (k === 6 && M.s === 2)) finish(1); // 진짜를 맞혔다, 칼을 휘두르기 전에 맞혔다
};
export const hidden = () => RAID.k === 6 && M.s === 1 && M.u > 0.2; // 모래폭풍 속
export const still = () => M.s > 0 && !!q0().still?.(); // 기믹에 매여 다른 공격을 하지 않는다
// 빌런의 공격에 맞을 때 덧붙는 것. 피해 배율을 돌려준다
export function stain(d, from) {
  if (S.iv > 0) return 1;
  if (RAID.k === 1) sick(d > 12 ? 24 : 9);
  if (RAID.k === 4) chill(d > 12 ? 28 : 12);
  if (RAID.k === 6 && Math.abs(wrap(Math.atan2(from.x - S.p.x, from.z - S.p.z) - cam.yaw)) > 2) return 1.35; // 등을 보이고 맞으면 더 아프다
  return 1;
}
const sick = (n) => {
  if (!(I.v > 0)) {
    tell('inf', { b: 1 });
    say('sick', '감염되었습니다! 체력이 서서히 닳고 가까운 동료에게 옮습니다', '감염되었습니다');
  }
  I.v = Math.min(100, (I.v || 0) + n);
};
const chill = (n) => {
  if (M.tie.has(net.id)) return;
  I.v = Math.min(100, (I.v || 0) + n);
  if (I.v < 100) return;
  I.v = 0;
  tell('tie');
};
const cure = () => {
  if (I.v > 0) tell('inf', { b: 0 });
  I.v = 0;
};
// 빌런과 나 사이에 가림돌이 있는가
const cover = () =>
  M.p.some((p) => {
    const l = dist(p, B.p) || 1,
      x = (p.x - B.p.x) / l,
      z = (p.z - B.p.z) / l,
      f = (S.p.x - p.x) * x + (S.p.z - p.z) * z;
    return f > -0.4 && f < 6 && Math.abs((S.p.x - p.x) * z - (S.p.z - p.z) * x) < 1.9;
  });
const shade = (u) => {
  // 숨을 자리: 가림돌 뒤의 초록 띠
  for (const p of M.p) {
    const y = Math.atan2(p.x - B.p.x, p.z - B.p.z);
    tele(1, p.x + sin(y) * 0.5, 0.18, p.z + cos(y) * 0.5, y, 1.8, 5.5, u, SAFE, 1);
  }
};

/* ───── 열 가지 기믹 ───── */
const HOOKL = 30;
const GIM = [
  {
    // 볼가: 닻사슬로 낚아채 끌고 간다 / 밀물이 차오르고 해일이 두 번 지나간다
    gap: 11,
    win: [5.5, '볼가가 크게 휘청입니다. 지금 몰아치세요!'],
    still: () => !M.w,
    start: () => (M.n % 2 ? begin({ w: 1, v: Math.random(), p: [{ x: +B.p.x.toFixed(1), z: +B.p.z.toFixed(1), h: 1 }] }) : begin({ id: pick() })),
    host() {
      if (M.w) M.u > 12.4 && finish(passed() ? 1 : 2);
      else if (M.s === 1) M.u > 2 && finish(0);
      else if (!M.tie.size) finish(0);
      else if (M.u > 5.6) finish(2);
    },
    on() {
      I.yaw = null;
      if (M.w) {
        sfx('foghorn', null, 1.2);
        say('tide', '밀물이 차오릅니다! 물속에서는 느려집니다', '밀물이 차오릅니다');
      } else if (M.s === 1) {
        pose('toss', 1.3);
        sfx('spin', B.p, 1.6, 0.7);
        say('hook', '닻사슬이 날아옵니다! 옆으로 비켜서세요', '닻사슬! 옆으로 비켜서세요');
      } else {
        pose('drag', 6);
        sfx('grab', B.p, 1.4);
        if (M.id === net.id) say('drag', '사슬에 낚였습니다! 아무 키나 연타하거나 사슬을 때려 끊으세요', '연타해서 사슬을 끊으세요!');
        else say('drag2', `${name(M.id)} 님이 끌려갑니다! 사슬을 때려 끊어 주세요`);
      }
    },
    show(dt) {
      if (M.w) return tide(dt);
      const h = body(M.id),
        hand = _a.set(B.p.x + sin(B.yaw) * 1.6, B.tall * 0.5, B.p.z + cos(B.yaw) * 1.6);
      if (M.s === 2) return h && chain(hand, _b.copy(h.p).setY(h.p.y + (cam.fp && M.id === net.id ? -0.55 : 0.2)));
      if (h && (M.u < 0.8 || I.yaw == null)) {
        I.yaw = Math.atan2(h.p.x - B.p.x, h.p.z - B.p.z);
        I.ly = h.p.y;
        B.yaw += wrap(I.yaw - B.yaw) * (1 - Math.exp(-9 * dt));
      }
      if (I.yaw == null) return;
      if (M.u < 1.3) tele(1, B.p.x, 0.17, B.p.z, I.yaw, 1.7, HOOKL, M.u / 1.3, c0());
      const r = 3 + (HOOKL - 3) * clamp((M.u - 1.24) / 0.16, 0, 1) * (1 - clamp((M.u - 1.55) / 0.4, 0, 1));
      if (M.u > 1.24) chain(hand, _b.set(B.p.x + sin(I.yaw) * r, lerp(B.tall * 0.5, I.ly, Math.min(1, r / HOOKL)), B.p.z + cos(I.yaw) * r));
      if (M.u < 1.36 || I.done) return;
      I.done = true;
      sfx('clank', _b, 1.4);
      if (self() && !(S.iv > 0) && lane(S.p.x, S.p.z, B.p, I.yaw, HOOKL, 1.9) && Math.abs(S.p.y - I.ly) < 3.5) {
        hitMe(8, B.p, any, 1e3);
        tell('tie');
      }
    },
    fail() {
      const h = body(M.id);
      if (!h) return;
      blow(V(h.p.x, 0, h.p.z), 5, {});
      if (M.id === net.id) hitMe(27, B.p, any, 1e3); // 첫 빌런이라 조금 가볍다
    },
    burst: () => sfx('snapoff', B.p, 1.5),
  },
  {
    // 모르텐: 감염을 퍼뜨리고, 떨어진 해독 약병은 마시거나 던진다
    gap: 13,
    win: [5.5, '약병이 깨지며 모르텐이 괴로워합니다. 몰아치세요!'],
    still: () => M.s === 1,
    start: () => begin(),
    host() {
      if (M.s === 1) return M.u > 1.9 && stage(2, { p: spots(Math.min(6, 1 + live().length), 5, 12) });
      for (const id of live()) {
        const h = body(id),
          i = M.got & (1 << id) || h.p.y > 6 ? -1 : M.p.findIndex((p) => p.h > 0 && dist(p, h.p) < 2);
        if (i < 0) continue;
        M.got |= 1 << id;
        setH(i, 0);
      }
      if (!left() && !M.got) finish(0);
      else if (M.u > 16) finish(left() ? 2 : 0);
    },
    on() {
      if (M.s === 1) {
        pose('gather', 1.7);
        say('plague', '역병이 퍼집니다! 붉은 원 밖으로 벗어나세요', '역병! 멀리 벗어나세요');
      } else {
        sfx('glass', B.p);
        say('vial', `해독 약병! ${keyName('KeyF')} 키로 마시거나, 든 채로 빌런을 때려 던지세요`, '해독 약병이 떨어졌습니다');
      }
    },
    show() {
      const c = c0();
      if (M.s === 1) {
        if (M.u < 1.7) tele(0, B.p.x, 0.17, B.p.z, 0, 11, 0, M.u / 1.7, c);
        else if (!I.done) {
          I.done = true;
          surface(K.field, B.p, { size: 11, c, life: 3, ex: 0.4 });
          ring(_a.copy(B.p).setY(0.4), UP, 12, 0.7, c);
          for (let i = 0; i < 10; i++) elFx('poison', _a.set(B.p.x + sin(i * 0.63) * 7, 0.6, B.p.z + cos(i * 0.63) * 7), 0.8);
          pound(B.p, 6, 0.6);
          if (hitMe(12, B.p, (x, z) => Math.hypot(x - B.p.x, z - B.p.z) < 11, 6)) sick(40);
        }
      }
      M.p.forEach((p, i) => float(kit.vial[i], p, p.h > 0, 1.1, 0xc4ff5a));
      [...RAID.who].forEach((id, i) => {
        const h = body(id);
        float(kit.vial[7 + i], h?.p, h && M.got & (1 << id), h?.p.y + 1.7, 0);
      });
    },
    fail() {
      for (const p of M.p) if (p.h > 0) blow(V(p.x, 0, p.z), 4, { d: 14 });
    },
    burst() {
      if (mine() && dist(B.p) < 16) cure(); // 터진 해독약이 가까운 사람도 씻는다
      for (let i = 0; i < 6; i++) elFx('poison', _a.set(B.p.x + rv() * 2, B.tall * (0.3 + 0.1 * i), B.p.z + rv() * 2), 0.9);
    },
    mark: (i, h) => !h && burst(_a.set(M.p[i].x, 1, M.p[i].z), 18, { c: 0xc4ff5a, sp: 5, size: 0.12, life: 0.7, add: 1 }),
    hud: () => (M.got & (1 << net.id) ? [`해독 약병   ${keyName('KeyF')} 마시기   빌런을 때리면 던지기`] : I.v > 0 ? ['감염', I.v / 100] : null),
  },
  {
    // 바르곤: 닫힌 갑옷은 단단하다. 가슴이 열렸을 때 몰아쳐 과열시킨다
    gap: 8,
    win: [6, '용광로가 과열되어 터졌습니다. 지금 몰아치세요!'],
    still: any,
    start: () => begin({ p: [{ x: +(B.tgt ? Math.atan2(B.tgt.p.x - B.p.x, B.tgt.p.z - B.p.z) : B.yaw).toFixed(2), z: 0, h: 1 }] }),
    host() {
      if (M.s === 1) M.u > 1.5 && stage(2, { v: 0 });
      else if (M.u > 6.6) finish(2);
    },
    on() {
      if (M.s === 2) return sfx('fire', B.p, 1.5);
      pose('open', 8.6);
      sfx('ignite', B.p, 1.8, 0.7);
      say('forge', '가슴이 열립니다! 뜨거운 앞을 피해 옆에서 몰아쳐 과열시키세요', '용광로가 열립니다. 옆에서 몰아치세요!');
    },
    show(dt) {
      if (!M.p[0]) return;
      const u = M.s === 1 ? M.u / 1.5 : 1,
        y = (B.yaw = M.p[0].x + (M.s === 2 ? sin(M.u * 0.95) * 0.55 : 0)),
        x = sin(y),
        z = cos(y),
        at = _a.set(B.p.x + x * B.rad * 0.75, B.tall * 0.64, B.p.z + z * B.rad * 0.75);
      tele(2, B.p.x, 0.17, B.p.z, y, 9.5, 1.5, u, c0());
      // 벌어진 가슴에서 쏟아지는 쇳물 빛
      star(at, (1 + M.v * 1.4) * u * (0.9 + sin(G.clock * 23) * 0.12), 0xff8a2a, 0.06);
      flash(at, 0xff7a2a, 1.4 * u + M.v * 2);
      for (let i = 0; i < 2 + u * 3; i++) emit(at, _b.set(x * 15 + rv() * 5, -3 + rv() * 2.5, z * 15 + rv() * 5), { fire: 1, k: K.flame, size: 0.7 * u + 0.2, life: 0.6, drag: 0.8, a: 0.8 });
      if (Math.random() < dt * 30 * M.v) spark(at, 5, 8, null, 0xffd08a);
      if (M.s === 1) return;
      if (((M.u * 2) | 0) !== (((M.u - dt) * 2) | 0)) hitMe(8, B.p, (a, b) => Math.hypot(a - B.p.x, b - B.p.z) < 9.5 && Math.abs(wrap(Math.atan2(a - B.p.x, b - B.p.z) - y)) < 0.75, 7);
      if (M.u > 5.1) tele(0, B.p.x, 0.18, B.p.z, 0, 10.5, 0, (M.u - 5.1) / 1.5, c0()); // 식히지 못하면 둘레로 터뜨린다
    },
    fail() {
      blow(B.p.clone(), 10.5, { d: 26 });
      Object.assign(B, { act: 'stomp', at: 1, w: 1 });
    },
    burst() {
      for (let i = 0; i < 9; i++) elFx('fire', _a.set(B.p.x + rv() * 2, 1 + Math.random() * B.tall, B.p.z + rv() * 2), 1);
      sfx('boom', B.p, 1.6);
    },
    hud: () => (M.s === 2 ? ['용광로 과열', M.v] : null),
  },
  {
    // 벨라도르: 실에 매달린 인형 셋과 진짜 하나
    gap: 15,
    win: [6, '진짜 벨라도르를 찾아냈습니다. 몰아치세요!'],
    part: [1.3, 6],
    still: any,
    start: () => begin({ p: spots(4, 7, 13) }),
    host: () => M.u > 10 && finish(2),
    hit(i, id) {
      if (M.u < 0.7) return;
      setH(i, 0);
      tieOn(id);
    },
    on() {
      puff(B.p);
      M.p.forEach((p, i) => i && puff(p));
      sfx('cast', B.p, 1.4, 0.7);
      say('doll', '넷 중 셋은 인형입니다. 하늘의 실에 매달리지 않은 진짜를 찾으세요', '실에 매달리지 않은 진짜를 찾으세요');
    },
    show(dt) {
      if (!M.p[0]) return;
      B.p.set(M.p[0].x, 0, M.p[0].z);
      B.yaw = Math.atan2(S.p.x - B.p.x, S.p.z - B.p.z);
      for (let i = 1; i < 4; i++) {
        const p = M.p[i],
          r = kit.rigs[i - 1];
        if (r) r.root.visible = p?.h > 0;
        if (!(p?.h > 0)) continue;
        const sway = sin(G.clock * 1.3 + i * 2) * 0.12;
        r?.pose({ p: _c.set(p.x + sway, 0, p.z), yaw: Math.atan2(S.p.x - p.x, S.p.z - p.z), sp: 0, act: null, at: 9, w: 1, down: 0, hurt: B.ph > 1 ? 0.75 : 0.25 * (1 - B.hp / B.max) }, dt);
        // 머리, 두 어깨, 두 손에서 하늘로 뻗은 실
        for (const [x, y] of [[0, 1], [-1.5, 0.84], [1.5, 0.84], [-2.1, 0.55], [2.1, 0.55]]) {
          const a = Math.atan2(S.p.x - p.x, S.p.z - p.z);
          line(_a.set(p.x + sway + cos(a) * x, B.tall * y, p.z - sin(a) * x), _b.set(p.x + cos(a) * x * 0.5, B.tall + 15, p.z - sin(a) * x * 0.5), 0.2, y < 1 ? 0xff8fb0 : 0xffd0dd, 0.13);
        }
      }
    },
    mark(i, h) {
      if (h) return;
      const p = V(M.p[i].x, 0, M.p[i].z);
      puff(p);
      blow(p, 5.5, { d: 16 });
    },
    fail() {
      M.p.forEach((p, i) => i && p.h > 0 && (puff(p), blow(V(p.x, 0, p.z), 6.5, { d: 22 })));
      sfx('bigboom', B.p, 0.8);
      if (hitMe(10, B.p, (x, z) => Math.hypot(x - B.p.x, z - B.p.z) < 30, 1e3)) tell('tie'); // 찾지 못하면 실이 모두를 묶는다
    },
    burst: () => M.p.forEach((p, i) => i && p.h > 0 && puff(p)),
    hud: () => (M.s ? ['진짜를 찾으세요', 1 - M.u / 10] : null),
  },
  {
    // 그라흐: 언 바닥과 추위, 얼음 기둥 뒤에 숨는 눈보라
    gap: 14,
    win: [5.5, '눈보라를 버텼습니다. 그라흐가 숨을 고릅니다. 몰아치세요!'],
    still: any,
    start: () => begin({ p: spots(3, 7, 12) }),
    host: () => M.u > 6.8 && finish(passed() ? 1 : 2),
    on() {
      pose('raise', 3.8);
      I.ice = 17;
      (I.mid ||= V()).copy(B.p);
      surface(K.field, B.p, { size: 24, c: 0x9fe4ff, life: 17, a: 0.36 });
      sfx('gust', B.p, 1.5, 0.6);
      say('blizzard', '눈보라가 옵니다! 초록 띠가 있는 얼음 기둥 뒤에 숨으세요', '눈보라! 얼음 기둥 뒤로 숨으세요');
    },
    show(dt) {
      const k = clamp(M.u / 0.7, 0, 1);
      M.p.forEach((p, i) => {
        const o = kit.pillar[i],
          e = 1 - clamp((M.u - 6.4) / 0.4, 0, 1);
        o.visible = true;
        o.position.set(p.x, (k * (2 - k) * e - 1) * 4.4, p.z);
        o.rotation.y = i * 2.1;
        if (M.u < 0.7) dust(_a.set(p.x, 0.2, p.z), 2, 4, 0.5, 0xd8eef8);
      });
      if (M.u < 3.8) {
        tele(0, B.p.x, 0.17, B.p.z, 0, 22, 0, M.u / 3.8, c0());
        for (let i = 0; i < 3; i++) {
          const a = Math.random() * 6.28;
          emit(_a.set(B.p.x + sin(a) * 9, 1 + Math.random() * 6, B.p.z + cos(a) * 9), _b.set(-sin(a) * 11, 0.5, -cos(a) * 11), { k: K.streak, c: 0xdff6ff, size: 0.2, life: 0.8, drag: 0.2, a: 0.9 });
        }
      } else if (M.u < 6.4) {
        for (let i = 0; i < 16; i++) {
          const a = Math.random() * 6.28,
            r = 2 + Math.random() * 18,
            v = 24 + Math.random() * 10;
          emit(_a.set(B.p.x + sin(a) * r, 0.4 + Math.random() * 4.5, B.p.z + cos(a) * r), _b.set(sin(a) * v, rv(), cos(a) * v), i % 2 ? { k: K.streak, c: 0xeafaff, size: 0.22, life: 0.7, drag: 0.1, a: 0.95 } : { k: K.smoke, c: 0xdff0f8, size: 2.2, life: 0.9, grow: 2.2, drag: 0.3, a: 0.34 });
        }
        G.shake = Math.max(G.shake, 0.2);
        if (((M.u * 2) | 0) !== (((M.u - dt) * 2) | 0)) {
          sfx('gust', B.p, 1.4);
          if (self() && !cover()) {
            if (dist(B.p) < 45) hitMe(8, B.p, any, 1e3);
            if ((I.ex = (I.ex || 0) + 1) === 2) tell('bad');
          }
        }
      }
      if (M.u < 6.4) shade(M.u < 3.8 ? M.u / 3.8 : 1);
    },
    hud: () => (M.s && M.u < 6.4 ? ['얼음 기둥 뒤로 숨으세요', M.u / 6.4] : I.v > 5 ? ['추위', I.v / 100] : null),
  },
  {
    // 로젤린: 꽃봉오리 셋이 살아 있는 동안 회복하고 꽃잎 방패를 두른다
    gap: 14,
    win: [6, '꽃잎 방패가 깨졌습니다. 지금 몰아치세요!'],
    part: [1.1, 2.6],
    start() {
      fed = 0;
      const h = 4 + 2 * (live().length - 1);
      begin({ p: spots(3, 7, 14).map((p) => ({ ...p, h })) });
    },
    host(dt) {
      if (!left()) return finish(1);
      const k = Math.min(0.0011 * left() * dt, 0.04 - fed);
      if (k > 0) {
        fed += k;
        B.hp = Math.min(B.max, B.hp + B.max * k);
      }
      if (M.u > 20) finish(2);
    },
    hit: (i) => setH(i, M.p[i].h - 1),
    on() {
      I.top = Math.max(1, ...M.p.map((p) => p.h));
      sfx('rubble', B.p);
      M.p.forEach((p) => elFx('thorn', _a.set(p.x, 0.3, p.z), 1));
      say('bud', '꽃봉오리 셋을 모두 꺾으세요! 그동안 방패를 두르고 회복합니다', '꽃봉오리 셋을 모두 꺾으세요');
    },
    show(dt) {
      const c = c0(),
        grow = clamp(M.u / 0.8, 0, 1);
      M.p.forEach((p, i) => {
        const o = kit.bud[i];
        o.visible = p.h > 0;
        if (!o.visible) return;
        o.position.set(p.x, 0, p.z);
        o.scale.setScalar(grow * (0.75 + (0.25 * p.h) / (I.top || 1)) * (1 + sin(G.clock * 4 + i) * 0.03 + clamp((M.u - 16) / 4, 0, 1) * 0.35));
        // 꽃봉오리에서 빌런에게 흐르는 기운
        if (Math.random() < dt * 26) {
          _b.set(B.p.x - p.x, B.tall * 0.55 - 2, B.p.z - p.z);
          emit(_a.set(p.x, 2, p.z), _b, { k: K.shard, c: i % 2 ? 0xff8aa6 : 0xff3f6a, size: 0.22, life: 0.95, drag: 0, swirl: 3, a: 1 });
        }
        if (M.u > 17) tele(0, p.x, 0.17, p.z, 0, 6, 0, (M.u - 17) / 3, c);
      });
      if (left() && ((M.u / 0.9) | 0) !== (((M.u - dt) / 0.9) | 0)) surface(K.shell, _a.copy(B.p).setY(B.tall * 0.52), { size: B.tall * 0.62, c, life: 1.15, a: 0.8, on: B.p });
    },
    mark: (i, h) => !h && (elFx('thorn', _a.set(M.p[i].x, 1.2, M.p[i].z), 1.2), sfx('crash', _a, 0.8)),
    fail() {
      for (const p of M.p) if (p.h > 0) blow(V(p.x, 0, p.z), 6, { d: 24 });
      ring(_a.copy(B.p).setY(0.4), UP, 26, 0.8, c0()); // 피어난 가시가 바닥을 훑는다. 뛰면 피한다
      hitMe(16, B.p, (x, z) => Math.hypot(x - B.p.x, z - B.p.z) < 26, 1);
    },
    burst: () => burst(_a.copy(B.p).setY(B.tall * 0.55), 90, { k: K.shard, c: 0xff5f80, sp: 13, size: 0.3, life: 1.5, g: 5, drag: 1, a: 1 }),
    hud: () => (M.s ? [`남은 꽃봉오리 ${left()}송이`, 1 - M.u / 20] : null),
  },
  {
    // 아자르: 모래폭풍 속에서 등 뒤로 돌아와 벤다. 번쩍일 때 돌아보거나 회피하면 반격
    gap: 13,
    win: [5.5, '칼을 막아 냈습니다! 아자르가 휘청입니다'],
    still: any,
    start: () => begin(),
    host() {
      const h = body(M.id);
      if (M.s === 1) {
        if (M.u < (M.w ? 1 : 1.9)) return;
        const id = pick(),
          t = body(id);
        if (!t) return finish(0);
        const y = id === net.id ? cam.yaw : t.yaw,
          p = road(V(t.p.x - sin(y) * 9.5, 0, t.p.z - cos(y) * 9.5)), // 뒤에서 보는 화면을 가리지 않는 거리
          high = t.p.y - HH;
        return stage(2, { id, p: [{ x: +p.x.toFixed(2), z: +p.z.toFixed(2), h: high > 3 ? +Math.min(300, high).toFixed(1) : 0 }] });
      }
      if (M.u < 1.5) return;
      if (M.w < 2 && h) stage(1, { w: M.w + 1, id: -1 });
      else finish(bad.size ? 2 : 0);
    },
    ok: () => M.s === 2 && finish(1),
    on() {
      I.face = 0;
      if (M.s === 1) {
        B.p.y = 0;
        puff(B.p, 0xc9a25e);
        sfx('gust', null, 1.5, 0.8);
        if (!M.w) say('storm', '모래폭풍! 등 뒤에서 칼이 번쩍이면 돌아보거나 회피해 받아치세요', '모래폭풍! 등 뒤를 조심하세요');
        return;
      }
      const t = body(M.id),
        p = M.p[0];
      if (!p) return;
      B.p.set(p.x, p.h, p.z);
      B.tp.set(p.x, 0, p.z);
      if (t) B.yaw = Math.atan2(t.p.x - p.x, t.p.z - p.z);
      pose('stab', 1.05);
      _a.set(p.x, p.h + B.tall * 0.62, p.z);
      star(_a, 5, 0xffffff, 0.35);
      flash(_a, 0xffe9b0, 5);
      ring(_a, UP, 6, 0.4, 0xffe9b0);
      sfx('spin', _a, 2, 1.5);
      if (M.id === net.id && mine()) alarm('등 뒤!', 0xffffff);
    },
    show(dt) {
      if (M.s === 1 || M.u < 1) {
        // 둘레를 도는 모래
        for (let i = 0; i < 14; i++) {
          const a = Math.random() * 6.28,
            r = (i % 2 ? 4 : 8) + Math.random() * 14;
          emit(_a.set(S.p.x + sin(a) * r, feet() + 0.3 + Math.random() * 5, S.p.z + cos(a) * r), _b.set(cos(a) * 15, rv(), -sin(a) * 15), i % 2 ? { k: K.streak, c: 0xffdf9a, size: 0.2, life: 0.8, drag: 0.2, a: 0.9 } : { k: K.smoke, c: 0xb98f4e, size: 3.4, life: 1.2, grow: 2, drag: 0.4, a: 0.42 });
        }
      }
      const p = M.p[0];
      if (M.s === 1 || !p) return;
      const t = 1.05,
        me = M.id === net.id && self(),
        y = B.yaw,
        run = 17 * clamp((M.u - 0.82) / 0.42, 0, 1); // 달려들어 베고 지나간다
      B.p.set(p.x + sin(y) * run, 0, p.z + cos(y) * run);
      road(B.p).y = p.h;
      if (M.u < t) tele(1, p.x, p.h + 0.17, p.z, y, 2.6, 17, M.u / t, c0());
      if (I.done) return;
      if (me && M.u > 0.1 && M.u < t) {
        const d = Math.abs(wrap(Math.atan2(p.x - S.p.x, p.z - S.p.z) - cam.yaw));
        I.face = d < 0.9 ? I.face + dt : 0;
        if (I.face > 0.08 || (S.roll > 0 && S.iv > 0)) {
          I.done = true;
          S.iv = Math.max(S.iv, 0.5);
          star(_a.copy(S.p).setY(S.p.y + 0.7), 2.4, 0xffffff, 0.2);
          spark(_a, 16, 9, null, 0xfff0c0);
          sfx('clank', null, 1.6);
          return tell('ok');
        }
      }
      if (M.u < t) return;
      I.done = true;
      sfx('swing', B.p, 1.8);
      elFx('sand', _a.set(p.x + sin(y) * 9.5, p.h + 1, p.z + cos(y) * 9.5), 1);
      line(_a.set(p.x + sin(y) * 13 + cos(y) * 3, p.h + 2.6, p.z + cos(y) * 13 - sin(y) * 3), _b.set(p.x + sin(y) * 7 - cos(y) * 4, p.h + 0.6, p.z + cos(y) * 7 + sin(y) * 4), 0.8, 0xffe9b0, 0.25);
      if (hitMe(28, _a.set(p.x, p.h, p.z), (a, b) => lane(a, b, p, y, 17, 2.8), 4)) tell('bad');
    },
    burst: () => (B.p.y = 0),
  },
  {
    // 카이론: 유죄 표식을 피뢰침으로 끌고 간다. 셋을 채우면 전류가 되돌아온다
    gap: 7,
    keep: true, // 피뢰침은 다음 판결까지 남는다
    win: [6.5, '전류가 되돌아와 카이론이 마비되었습니다. 몰아치세요!'],
    start() {
      const n = M.p.filter((p) => p.h > 0).length;
      let p = M.p;
      if (!p.length || n > 2 || p.every((o) => dist(o, B.p) > 26)) p = spots(4, 7, 13).map((o, i) => ({ ...o, h: n < 3 && i < n ? 1 : 0 }));
      begin({ id: pick(), p });
    },
    host() {
      if (!up(body(M.id)) || M.u > 5.6) finish(0);
    },
    ok(i) {
      if (!int(i, 0, 3) || !M.p[i] || M.p[i].h) return;
      setH(i, 1);
      finish(left() > 2 ? 1 : 0);
    },
    miss: (id) => id === M.id && finish(2),
    on() {
      pose('judge', 4.4);
      sfx('thunder', B.p, 1.2);
      if (M.id === net.id) say('guilty', '유죄! 벼락이 떨어지기 전에 초록 고리가 있는 피뢰침으로 가세요', '유죄 표식! 피뢰침 곁으로 가세요');
      else say('guilty2', `${name(M.id)} 님에게 벼락이 떨어집니다. 멀리 떨어지세요`);
    },
    show(dt) {
      const c = c0();
      M.p.forEach((p, i) => {
        const o = kit.rod[i];
        if (!o) return;
        o.visible = true;
        o.position.set(p.x, 0, p.z);
        o.material.emissiveIntensity = p.h ? 0.5 + Math.random() * 0.25 : 0.06;
        if (p.h && Math.random() < dt * 12) line(_a.set(p.x, 6.6, p.z), _b.set(p.x + rv() * 1.6, 5 + rv() * 2, p.z + rv() * 1.6), 0.2, c, 0.12, 1);
      });
      const h = body(M.id);
      if (!M.s || !h) return;
      const o = kit.scale,
        near = M.p.find((p) => !p.h && dist(p, h.p) < 4.4);
      if (M.u < 4.4) {
        for (const p of M.p) if (!p.h) tele(0, p.x, 0.17, p.z, 0, 4.4, 0, 2, SAFE, 1);
        tele(0, h.p.x, Math.max(0.19, h.p.y - HH + 0.19), h.p.z, 0, 4, 0, M.u / 4.4, c);
        o.visible = true;
        o.position.set(h.p.x, h.p.y + 1.9 + sin(G.clock * 3) * 0.08, h.p.z);
        o.rotation.y = cam.yaw + PI;
        o.children[0].rotation.z = sin(G.clock * 2.4) * 0.22 * (1 - M.u / 4.4) - (M.u / 4.4) * 0.3;
        if (Math.random() < dt * (4 + M.u * 5)) line(_a.set(h.p.x, h.p.y + 14, h.p.z), _b.set(h.p.x + rv() * 2, h.p.y + 2, h.p.z + rv() * 2), 0.18, c, 0.1, 1);
        return;
      }
      if (I.done) return;
      I.done = true;
      const at = near ? V(near.x, 6.5, near.z) : V(h.p.x, h.p.y - HH, h.p.z);
      for (let i = 0; i < 3; i++) elFx('bolt', _a.copy(at), 1.4);
      flash(at, c, 6);
      ring(_a.copy(at).setY(near ? 0.3 : at.y + 0.3), UP, 7, 0.5, c);
      pound(_a, 4, 1);
      sfx('thunder', at, 1.8);
      if (M.id === net.id && self()) {
        if (near) tell('ok', { i: M.p.indexOf(near) });
        else {
          hitMe(34, B.p, any, 1e3);
          tell('bad');
        }
      } else if (!near) hitMe(16, at, (x, z) => Math.hypot(x - at.x, z - at.z) < 4, 4);
    },
    burst() {
      const c = c0();
      for (const p of M.p) for (let i = 0; i < 2; i++) line(_a.set(p.x, 6.6, p.z), _b.set(B.p.x, B.tall * 0.6, B.p.z), 0.9, i ? 0xffffff : c, 0.5, 1);
      for (let i = 0; i < 4; i++) elFx('bolt', _a.set(B.p.x + rv() * 2, 1 + i, B.p.z + rv() * 2), 1.2);
      sfx('zap', B.p, 1.8);
    },
    hud: () => (M.s && M.id === net.id ? ['유죄. 피뢰침 곁으로', 1 - M.u / 4.4] : left() && left() < 4 ? [`전류를 머금은 피뢰침 ${left()}/3`] : null),
  },
  {
    // 오르비아: 몸이 떠오르는 동안 별 조각이 떨어지고, 이어 가운데로 빨려 들며 초신성이 터진다
    gap: 13,
    win: [5.5, '초신성을 견뎠습니다. 오르비아의 빛이 꺼졌습니다. 몰아치세요!'],
    still: () => M.s === 2,
    start: () => begin({ p: spots(3, 7, 12) }),
    host() {
      if (M.s === 1) M.u > 6.6 && !(B.at < B.w + 0.3) && stage(2);
      else if (M.u > 5.2) finish(passed() ? 1 : 2);
    },
    on() {
      if (M.s === 1) {
        sfx('star', null, 1.4, 0.6);
        return say('float', '중력이 약해졌습니다. 떨어지는 별 조각의 자리를 봐 두세요', '중력이 약해졌습니다');
      }
      pose('gather', 4.7);
      sfx('warn', B.p, 1.8, 0.5);
      say('nova', '초신성이 터집니다! 별 조각 뒤 초록 그늘에 숨으세요', '초신성! 별 조각 뒤로 숨으세요');
    },
    show(dt) {
      const c = c0(),
        down = M.s === 2 ? 1 : clamp((M.u - 4.4) / 0.6, 0, 1);
      M.p.forEach((p, i) => {
        const o = kit.meteor[i];
        o.visible = down > 0;
        o.position.set(p.x + (1 - down) * 14, (1 - down) * 40, p.z);
        o.rotation.y = i * 2.3;
        if (M.s === 1 && M.u > 3.2 && M.u < 5) tele(0, p.x, 0.17, p.z, 0, 2.6, 0, (M.u - 3.2) / 1.8, c);
      });
      if (M.s === 1) {
        if (M.u > 5 && !I.done) {
          I.done = true;
          for (const p of M.p) blow(V(p.x, 0, p.z), 2.6, { d: 12 });
        }
        if (self() && !S.ground && !S.fly && !S.rope.on && M.u > 0.4) S.v.y += 15.5 * dt; // 떠 있는 시간이 길어진다
        for (let i = 0; i < 2; i++) emit(_a.set(S.p.x + rv() * 14, 0.2, S.p.z + rv() * 14), _b.set(rv(), 2.5 + Math.random() * 3, rv()), { k: i ? K.shard : K.streak, c: i ? 0x8a80a0 : c, size: 0.2, life: 1.8, drag: 0, g: -0.6, a: 0.95 });
        return;
      }
      const T = 4.7;
      if (M.u < T) {
        tele(0, B.p.x, 0.17, B.p.z, 0, 24, 0, M.u / T, c);
        shade(M.u / T);
        star(_a.copy(B.p).setY(B.tall * 0.6), 1 + M.u * 0.9, c, 0.06);
        flash(_a, c, M.u);
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * 6.28;
          emit(_a.set(B.p.x + sin(a) * 18, 0.5 + Math.random() * 6, B.p.z + cos(a) * 18), _b.set(-sin(a) * 24, 0.4, -cos(a) * 24), { k: K.streak, c: i ? c : 0xffffff, size: 0.3, life: 0.8, drag: 0.1, a: 0.95 });
        }
        const l = dist(B.p);
        if (self() && l < 34 && l > B.rad + 4) {
          const k = (cover() ? 1 : 3.4) * dt;
          const x = S.p.x + ((B.p.x - S.p.x) / l) * k,
            z = S.p.z + ((B.p.z - S.p.z) / l) * k,
            off = (a) => Math.abs(a - Math.round(a / PITCH) * PITCH);
          if (Math.max(off(x), off(z)) > 15) S.p.x = x, S.p.z = z; // 건물 벽으로는 끌려 들지 않는다
        }
        return;
      }
      if (I.done) return;
      I.done = true;
      surface(K.shell, _a.copy(B.p).setY(2), { size: 24, c, life: 0.9 });
      surface(K.column, B.p, { size: 3.5, x: V(0, 40, 0), c, life: 1.2 });
      for (let i = 0; i < 3; i++) ring(_a.copy(B.p).setY(0.5 + i), UP, 26, 0.7 + i * 0.15, i ? c : 0xffffff);
      star(_a, 9, 0xe6dcff, 0.4);
      bend(_a, 44, 1.8, 0.9);
      pound(B.p, 14, 1.6);
      sfx('bigboom', B.p, 1.6);
      if (self() && !cover()) {
        if (dist(B.p) < 45) hitMe(40, B.p, any, 1e3); // 멀리 달아나면 다치지는 않지만 버틴 것도 아니다
        tell('bad');
      }
    },
    hud: () => (M.s === 2 && M.u < 4.7 ? ['별 조각 뒤로 숨으세요', M.u / 4.7] : null),
  },
  {
    // 네크로스: 심장이 껍질을 두르면 빛나는 심장 조각을 모두 모아야 깨진다. 박동마다 고리가 번진다
    gap: 0,
    win: [6, '껍질이 깨졌습니다! 심장이 드러난 지금입니다'],
    due: () => B.hp < B.max * [0.7, 0.25][depth],
    start() {
      depth++;
      begin({ w: depth - 1, p: spots(depth > 1 ? 5 : 3, 7, depth > 1 ? 18 : 14) });
    },
    host() {
      for (const id of live()) {
        const h = body(id),
          i = h.p.y > 7 ? -1 : M.p.findIndex((p) => p.h > 0 && dist(p, h.p) < 2.4);
        if (i >= 0) setH(i, 0);
      }
      if (!left()) finish(1);
      else if (M.u > 36) finish(2);
    },
    on() {
      I.rings = [];
      surface(K.shell, _a.copy(B.p).setY(B.tall * 0.5), { size: B.tall * 0.9, c: c0(), life: 1.4 });
      sfx('roar', B.p, 1.4, 0.8);
      say('shell', '심장이 껍질을 둘렀습니다! 조각을 모두 모으고 고리는 뛰어넘으세요', '다시 껍질을 둘렀습니다! 심장 조각을 모두 모으세요');
    },
    show(dt) {
      const c = c0();
      M.p.forEach((p, i) => {
        float(kit.shard[i], p, p.h > 0, 1.5, 0xff5fd0);
        if (p.h > 0 && Math.random() < dt * 1.6) surface(K.column, _a.set(p.x, 0, p.z), { size: 0.5, x: V(0, 9, 0), c: 0xff5fd0, life: 1.4, a: 0.7 });
      });
      if (!M.s) return;
      const beat = 2.1;
      if (((M.u / beat) | 0) !== (((M.u - dt) / beat) | 0)) {
        I.rings.push({ x: B.p.x, z: B.p.z, r: 2 });
        sfx('heart', B.p, 2.4, 0.8);
        surface(K.shell, _a.copy(B.p).setY(B.tall * 0.5), { size: B.tall * 0.66, c, life: 1.9, on: B.p });
      }
      for (const o of (I.rings ||= [])) {
        const was = o.r,
          l = dist(o);
        o.r += 12 * dt;
        tele(0, o.x, 0.17, o.z, 0, o.r, 0, 2, c);
        if (was < l && o.r >= l && feet() < 0.7) hitMe(9, { x: o.x, y: 0, z: o.z }, any);
      }
      I.rings = I.rings.filter((o) => o.r < 26);
    },
    mark: (i, h) => !h && (burst(_a.set(M.p[i].x, 1.4, M.p[i].z), 34, { c: 0xff5fd0, sp: 8, size: 0.14, life: 0.9, add: 1 }), line(_a, _b.set(B.p.x, B.tall * 0.6, B.p.z), 0.5, 0xff5fd0, 0.4, 1), sfx('orb', null, 1.4)),
    fail() {
      blow(B.p.clone(), 14, { d: 30 });
      sfx('bigboom', B.p);
    },
    burst() {
      burst(_a.copy(B.p).setY(B.tall * 0.55), 110, { k: K.shard, c: 0xb060ff, sp: 15, size: 0.4, life: 1.6, g: 8, drag: 0.8, a: 1 });
      sfx('glass', B.p, 1.8);
      sfx('bigboom', B.p, 1.2);
    },
    hud: () => (M.s ? [`심장 조각 ${M.p.length - left()}/${M.p.length}`, 1 - left() / (M.p.length || 1)] : null),
  },
];
const puff = (p, c = 0x3a1a26) => {
  for (let i = 0; i < 9; i++) smokeUp(_a.set(p.x + rv() * 1.5, 0.5 + i * 0.7, p.z + rv() * 1.5), 2, c, 1.3);
  ring(_a.set(p.x, 0.4, p.z), UP, 5, 0.5, c0());
};
// 떠서 도는 물건
function float(o, p, on, y, c) {
  o.visible = !!on;
  if (!on) return;
  o.position.set(p.x, y + sin(G.clock * 2.6 + p.x) * 0.14, p.z);
  o.rotation.y = G.clock * 1.8;
  if (c && Math.random() < 0.12) emit(_a.set(p.x + rv() * 0.7, 0.1, p.z + rv() * 0.7), _b.set(0, 1.6, 0), { c, size: 0.16, life: 1.1, add: 1, a: 0.9 });
}
// 밀물과 해일
function tide(dt) {
  const o = M.p[0],
    u = M.u;
  if (!o) return;
  const h = 0.62 * clamp(u / 2, 0, 1) * clamp((12.4 - u) / 1.4, 0, 1);
  kit.water.visible = h > 0.01;
  kit.water.position.set(o.x, h, o.z);
  kit.sea.t.value = G.clock;
  if (self() && S.ground && feet() < h + 0.15) {
    S.p.x -= S.v.x * 0.4 * dt;
    S.p.z -= S.v.z * 0.4 * dt;
    if (Math.random() < dt * S.v.length() * 3) emit(_a.set(S.p.x + rv() * 0.4, h + 0.05, S.p.z + rv() * 0.4), _b.set(rv() * 2, 2.5, rv() * 2), { k: K.drop, c: 0xbfe8f2, size: 0.2, life: 0.6, g: 12, a: 0.9 });
  }
  kit.wave.forEach((m, k) => {
    const t = u - 2.4 - k * 4.4,
      a = M.v * 6.28 + k * 2.2,
      x = sin(a),
      z = cos(a),
      s = -48 + 19 * t;
    m.visible = t > 0 && t < 5.2;
    if (!m.visible) return;
    if (t - dt <= 0) {
      say('wave', '해일이 밀려옵니다! 닿는 순간 뛰어오르거나 하늘로 떠서 넘으세요', '해일! 뛰어올라 넘으세요');
      sfx('splash', null, 1.6, 0.6);
    }
    m.position.set(o.x + x * s, h * 0.5, o.z + z * s);
    m.rotation.y = a;
    m.scale.y = clamp(t / 0.7, 0, 1) * clamp((5.2 - t) / 0.6, 0, 1);
    for (let i = 0; i < 3; i++) {
      const e = rv() * 26;
      emit(_a.set(m.position.x + z * e + x * 1.5, h + 3 * m.scale.y, m.position.z - x * e + z * 1.5), _b.set(x * 16 + rv() * 3, 2 + Math.random() * 3, z * 16 + rv() * 3), i ? { k: K.drop, c: 0xdff6ff, size: 0.26, life: 0.7, g: 12, a: 0.9 } : { k: K.smoke, c: 0xbfe4ee, size: 1.3, life: 0.7, grow: 1.6, a: 0.35 });
    }
    const l = (S.p.x - o.x) * x + (S.p.z - o.z) * z;
    if (l <= s + 0.8 && l > s - 19 * dt - 0.8 && I.wet !== M.n * 2 + k && Math.abs((S.p.x - o.x) * z - (S.p.z - o.z) * x) < 32 && self()) {
      if (feet() > 1.1) return;
      I.wet = M.n * 2 + k;
      if (hitMe(24, _a.set(S.p.x - x * 3, feet(), S.p.z - z * 3), any)) tell('bad');
      S.v.addScaledVector(_b.set(x, 0.5, z), 10);
      sfx('splash', null, 1.6);
    }
  });
}
// 두 점 사이에 늘어뜨린 쇠사슬과 끝의 닻
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  Z = V(0, 0, 1);
function chain(a, b) {
  const o = kit.link,
    l = a.distanceTo(b),
    n = Math.min(o.instanceMatrix.count, Math.ceil(l / 0.42)),
    sag = M.s === 2 ? 0.15 : 0.5;
  _q.setFromUnitVectors(Z, _c.copy(b).sub(a).normalize());
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    _m.compose(_c.lerpVectors(a, b, u).setY(lerp(a.y, b.y, u) - sin(u * PI) * sag), _r.copy(_q).multiply(_roll[i % 2]), ONE);
    o.setMatrixAt(i, _m);
  }
  o.count = n;
  o.instanceMatrix.needsUpdate = o.visible = true;
  kit.anchor.visible = !(cam.fp && M.s === 2 && M.id === net.id); // 1인칭에서 내 눈앞을 가리지 않게
  kit.anchor.position.copy(b);
  kit.anchor.quaternion.copy(_q);
}
const ONE = V(1, 1, 1),
  _roll = [0, PI / 2].map((a) => new THREE.Quaternion().setFromAxisAngle(Z, a));

/* ───── 매 프레임 ───── */
function onStage() {
  I.done = false;
  I.ex = 0;
  q0().on?.();
}
export function stepGim(dt) {
  const q = q0();
  hush();
  M.u += dt;
  meter(dt);
  if (host()) {
    if (M.s) q.host(dt);
    else if (!(B.down > 0) && (q.due ? q.due() : (next -= dt) <= 0)) !(B.at < B.w + (B.long || 0.5)) && !B.air && live().length && q.start(); // 하던 공격은 마치고 시작한다
    for (const [id] of M.tie) {
      tieT.set(id, (tieT.get(id) || 0) + dt);
      if (!up(body(id)) || (RAID.k && tieT.get(id) > 5)) M.tie.delete(id), (dirty = true); // 5초면 저절로 풀린다. 볼가의 사슬은 끝까지 끌고 간다
    }
    if (dirty && (wait -= dt) <= 0) send();
  }
  if (RAID.st !== 'fight') return;
  if (RAID.k === 6 && !M.s && !B.air) B.p.y = 0; // 옥상까지 쫓아갔다가 돌아온다
  if (M.s || q.keep || (RAID.k === 1 && M.got)) q.show(dt);
  own(dt);
}
const hush = () => kit?.all.forEach((o) => (o.visible = false));
// 묶임, 감염, 추위, 미끄러운 바닥처럼 내 몸에 남는 것
function own(dt) {
  const k = RAID.k,
    c = c0();
  for (const id of M.tie.keys()) {
    const h = body(id);
    if (!h || !k) continue;
    if (k === 4) {
      const o = kit.ice[id];
      if (id === net.id && cam.fp) continue; // 눈앞을 가리지 않게
      o.visible = true;
      o.position.set(h.p.x, h.p.y - HH, h.p.z);
      o.scale.setScalar(0.85 + 0.15 * M.tie.get(id));
    } else
      for (let i = 0; i < 4; i++) {
        const a = G.clock * 2 + i * 1.57;
        line(_a.set(h.p.x + sin(a) * 0.45, h.p.y - 0.5 + i * 0.3, h.p.z + cos(a) * 0.45), _b.set(h.p.x - sin(a) * 0.45, h.p.y - 0.3 + i * 0.3, h.p.z - cos(a) * 0.45), 0.09, c, 0.1);
        line(_a, _b.set(h.p.x + sin(a) * 5, h.p.y + 9, h.p.z + cos(a) * 5), 0.07, 0xffc0d2, 0.1);
      }
  }
  if (!mine()) return;
  const tied = M.tie.has(net.id) && up(S);
  if (!tied) I.at = null;
  else {
    if (!I.at) {
      I.at = S.p.clone();
      releaseAll();
      S.cast = null;
      sfx('grab');
      if (k === 3) say('string', '실에 묶였습니다! 아무 키나 연타해 끊으세요', '실에 묶였습니다. 연타하세요!');
      if (k === 4) say('ice', '얼음에 갇혔습니다! 아무 키나 연타해 깨세요', '얼음에 갇혔습니다. 연타하세요!');
    }
    const l = dist(B.p, I.at);
    if (!k && l > B.rad + 2.4) {
      I.at.x += ((B.p.x - I.at.x) / l) * 4.4 * dt;
      I.at.z += ((B.p.z - I.at.z) / l) * 4.4 * dt;
      road(I.at);
      if (I.at.y > HH + 0.1) I.at.y = Math.max(HH, I.at.y - 6 * dt);
      dust(_a.set(I.at.x, feet() + 0.05, I.at.z), 1, 1.5, 0.3);
    }
    if (k) {
      S.iv = Math.max(S.iv, 0.1); // 묶인 동안 다른 공격은 비켜 가지만 천천히 닳는다
      if (S.hp > 1 && !G.cine) S.hp = Math.max(1, S.hp - S.hpMax * 0.025 * dt); // 연출 카메라가 도는 동안(폭주 컷과 돌아오는 0.5초)에는 닳지 않는다
    }
    S.p.copy(I.at);
    S.prev.copy(I.at);
    S.v.set(0, 0, 0);
    S.dash = 0.05;
    S.rope.on = S.rope2.on = false;
  }
  // 연타: 이동 키와 점프 키가 눌리는 순간을 센다. 마우스는 아래에서 받는다
  for (const n of ['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF']) {
    const on = !!keys[n];
    if (on && !I['k' + n]) {
      if (tied) mash();
      else if (n === 'KeyF' && k === 1 && M.got & (1 << net.id) && G.clock - (I.used ?? -9) > 0.6) {
        I.used = G.clock;
        cure();
        S.hp = Math.min(S.hpMax, S.hp + S.hpMax * 0.2);
        burst(S.p, 24, { c: 0xd8ff9a, sp: 4, size: 0.12, life: 0.9, add: 1 });
        sfx('orb');
        tell('use', { b: 0 });
      }
    }
    I['k' + n] = on;
  }
  if (k === 1 && I.v > 0) {
    // 감염: 오래될수록 빨리 닳는다. 가까운 감염자는 더 깊어지게 한다
    if (S.hp > S.hpMax * 0.05 && !G.cine) S.hp -= S.hpMax * (0.003 + I.v * 0.00006) * dt;
    S.calm = Math.max(S.calm || 0, 1);
    I.v -= 2.2 * dt;
    if (I.v <= 0) cure();
  }
  if (k === 1) {
    for (const id of RAID.who) {
      const h = M.inf & (1 << id) && body(id);
      if (!h) continue;
      if (Math.random() < dt * 9) emit(_a.set(h.p.x + rv() * 0.4, h.p.y + rv() * 0.7, h.p.z + rv() * 0.4), _b.set(rv() * 0.5, 1.1, rv() * 0.5), { k: K.smoke, c: 0x86b832, size: 0.5, life: 1, grow: 1.6, a: 0.4 });
      if (id !== net.id && self() && h.p.distanceTo(S.p) < 4 && Math.random() < dt * 1.2) sick(12);
    }
  }
  if (k === 4) {
    I.v = Math.max(0, (I.v || 0) - 3.5 * dt);
    I.sl ||= V();
    if ((I.ice = Math.max(0, (I.ice || 0) - dt)) > 0 && S.ground && !(S.dash > 0) && !tied && dist(I.mid) < 24) {
      // 언 바닥: 속도가 늦게 바뀐다
      I.sl.lerp(S.v, 1 - Math.exp(-24 * dt));
      S.v.x = I.sl.x;
      S.v.z = I.sl.z;
    } else I.sl.copy(S.v);
  }
}
export function mash() {
  if (RAID.st !== 'fight' || !mine() || !M.tie.has(net.id) || G.clock - (I.mash ?? -9) < 0.07) return;
  I.mash = G.clock;
  G.shake = Math.max(G.shake, 0.18);
  spark(S.p, 4, 4, null, c0());
  sfx('clank', null, 0.5, 1.3);
  tell('pull');
}
addEventListener('mousedown', mash);

/* ───── 화면 글과 지도 ───── */
export const gimText = () => (RAID.st !== 'fight' || !mine() ? null : M.tie.has(net.id) ? ['아무 키나 연타하세요', 1 - M.tie.get(net.id)] : q0().hud?.() || null);
// 지도: 모아야 하거나 부숴야 하는 것도 보인다. 벨라도르의 분신은 넷이 똑같이 보인다
export function gimPins(b) {
  if (RAID.st !== 'fight' || !M.s) return hidden() ? [] : [b];
  if (hidden()) return [];
  if (!/[134579]/.test(RAID.k)) return [b];
  return [...(RAID.k === 3 ? [] : [b]), ...M.p.filter((p) => (RAID.k === 7 ? !p.h : p.h > 0)).map((p) => (RAID.k === 3 ? { ...b, p } : { p, c: '#8fe8ff', n: '' }))];
}

/* ───── 물건 ───── */
const mat = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, ...o }),
  // 뾰족한 결정 다발: [반지름, 높이, x, z, 기운 정도]
  crystals = (c, L) =>
    join(
      L.map(([r, h, x, z, t], i) =>
        paint(
          new THREE.CylinderGeometry(r * 0.55, r, h * 0.72, 6, 1)
            .translate(0, h * 0.36, 0)
            .rotateY(i * 1.3)
            .rotateX(z * t)
            .rotateZ(-x * t)
            .translate(x, 0, z),
          c[i % c.length],
        ),
      ),
      L.map(([r, h, x, z, t], i) =>
        paint(
          new THREE.ConeGeometry(r * 0.55, h * 0.28, 6, 1)
            .translate(0, h * 0.86, 0)
            .rotateY(i * 1.3)
            .rotateX(z * t)
            .rotateZ(-x * t)
            .translate(x, 0, z),
          c[(i + 1) % c.length],
        ),
      ),
    );
const MAKE = {
  0() {
    const steel = mat({ roughness: 0.42, metalness: 0.75 }),
      link = new THREE.InstancedMesh(paint(new THREE.TorusGeometry(0.18, 0.055, 6, 12).scale(0.75, 1, 1).rotateX(PI / 2).scale(1, 1, 1.7), '#8a8f94'), steel, 90),
      hook = (s) => paint(new THREE.ConeGeometry(0.24, 0.6, 4).scale(1, 1, 0.5).rotateX(-PI / 2).rotateY(-s * 0.25).translate(s * 0.82, 0, 0.02), '#7c868a'),
      anchor = new THREE.Mesh(join(paint(new THREE.CylinderGeometry(0.1, 0.13, 1.7, 10).rotateX(PI / 2).translate(0, 0, 0.15), '#5f676b'), paint(new THREE.CylinderGeometry(0.07, 0.07, 1.2, 8).rotateX(0).translate(0, 0, -0.45), '#5f676b'), paint(new THREE.TorusGeometry(0.2, 0.05, 6, 14).translate(0, 0, -0.85), '#8a8f94'), paint(new THREE.TorusGeometry(0.8, 0.11, 8, 18, PI).rotateX(PI / 2).translate(0, 0, 0.2), '#5f676b'), hook(1), hook(-1)), steel),
      sea = { t: { value: 0 } },
      wet = (body) =>
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { t: sea.t, uN: SURF.uN },
          vertexShader: 'varying vec3 p;varying vec2 q;void main(){q=uv;vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
          fragmentShader: `${NOISE}
varying vec3 p;varying vec2 q;uniform float t;
void main(){float a;vec3 o;${body}
gl_FragColor=vec4(o,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
        });
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(100, 100).rotateX(-PI / 2),
      wet(`float n=n3(vec3(p.xz*.22,t*.35))*.6+n3(vec3(p.xz*.8+t*.5,t*.6))*.4,f=smoothstep(.03,.0,abs(n-.46))*.9+smoothstep(.55,.72,n)*.4;
o=mix(vec3(.006,.04,.055),vec3(.03,.2,.26),n*n*1.6)+f*vec3(.3,.55,.6);a=(.66+f*.3)*smoothstep(50.,34.,length(q*100.-50.));`),
    );
    // 말려 올라가는 물마루
    const g = new THREE.PlaneGeometry(64, 1, 40, 18),
      P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const v = P.getY(i) + 0.5,
        x = P.getX(i),
        k = (1 - Math.abs(x / 32) ** 5) * (0.92 + sin(x * 0.7) * 0.08),
        a = clamp((v - 0.55) / 0.45, 0, 1) * 2.7;
      const e = Math.min(1, v / 0.55);
      P.setXYZ(i, x, (v < 0.55 ? 3.1 * e * e * (3 - 2 * e) : 2.2 + cos(a) * 0.9) * k, v < 0.55 ? -4.5 + 4.5 * e : sin(a) * 1.1 + a * 0.12);
    }
    const crest = wet(`float n=n3(vec3(p.x*.35+p.z*.35,q.y*5.-t*2.2,t*.4))*.6+n3(vec3(q.x*90.,q.y*14.-t*5.,t))*.4,f=smoothstep(.55,.95,q.y+(n-.5)*.5)+smoothstep(.04,.0,abs(n-.5))*.6;
o=mix(vec3(.01,.06,.09),vec3(.06,.3,.36),q.y)+min(f,1.)*vec3(.6,.85,.9);a=clamp(.8+f*.3,0.,.96)*smoothstep(0.,.08,q.y);`);
    return { link, anchor, water, sea, wave: [0, 1].map(() => new THREE.Mesh(g, crest)) };
  },
  1() {
    const g = join(turn('#b8ff4a', [[-0.34, 0.02], [-0.33, 0.26], [-0.1, 0.32], [0.08, 0.24], [0.14, 0.1]]), turn('#dff5d0', [[0.13, 0.11], [0.34, 0.1], [0.36, 0.15], [0.4, 0.15], [0.41, 0.02]]), cyl('#7a4a24', 0.09, 0.08, 0.16, 0, 0.47, 0, 10), ringG('#c9a24a', 0.33, 0.025, 0, -0.1, 0)),
      m = mat({ roughness: 0.15, emissive: 0x5a9a1a, emissiveIntensity: 0.3 });
    const vial = Array.from({ length: 12 }, () => new THREE.Mesh(g, m)); // 앞의 일곱은 바닥, 뒤의 다섯은 든 사람 머리 위
    vial.forEach((o, i) => o.scale.setScalar(i > 6 ? 0.55 : 1.15));
    return { vial };
  },
  4() {
    const m = mat({ roughness: 0.12, metalness: 0.1, flatShading: true, emissive: 0x3f8fb8, emissiveIntensity: 0.28 }),
      ice = mat({ roughness: 0.08, flatShading: true, emissive: 0x4fa8d0, emissiveIntensity: 0.25, transparent: true, opacity: 0.62, depthWrite: false }),
      P = ['#cfeefc', '#8fc8e6', '#e8faff', '#6fb0d4'];
    return {
      pillar: Array.from({ length: 3 }, () => new THREE.Mesh(crystals(P, [[1.25, 4.6, 0, 0, 0], [0.8, 3.5, 0.95, 0.3, 0.16], [0.75, 3.1, -0.95, 0.35, 0.18], [0.6, 2.4, 0.3, 1.05, 0.25], [0.55, 2.1, -0.4, -1, 0.28], [0.4, 1.4, 1.5, -0.5, 0.3], [0.35, 1.2, -1.5, -0.4, 0.34]]), m)),
      ice: Array.from({ length: 5 }, () => new THREE.Mesh(crystals(P, [[0.62, 2.5, 0, 0, 0], [0.42, 2, 0.42, 0.2, 0.2], [0.4, 1.8, -0.42, 0.25, 0.22], [0.36, 1.5, 0.1, 0.5, 0.3], [0.34, 1.4, -0.1, -0.5, 0.3]]), ice)),
    };
  },
  5() {
    const petal = (a, r, h, c, t) => paint(new THREE.SphereGeometry(0.5, 10, 8).scale(0.95, h, 0.36).translate(0, h * 0.42, r).rotateX(t).rotateY(a).translate(0, 0.75, 0), c),
      thorn = (a, y) => paint(new THREE.ConeGeometry(0.07, 0.4, 5).rotateX(PI / 2).translate(0, y, 0.24).rotateY(a), '#d8c49a'),
      root = (a) => paint(new THREE.CylinderGeometry(0.05, 0.16, 1.8, 6).translate(0, 0.9, 0).rotateX(1.35).rotateY(a).translate(0, 0.12, 0), '#24432a');
    return {
      bud: Array.from({ length: 3 }, () => new THREE.Mesh(join(turn('#2c5a34', [[0, 0.34], [0.4, 0.2], [0.85, 0.3], [1, 0.42]]), orb('#ffd08a', 0.34, 0, 2.05, 0, 1, 1.3, 1), Array.from({ length: 6 }, (_, i) => petal(i * 1.047, 0.36, 1.75, i % 2 ? '#c01f44' : '#ff3f6a', -0.06)), Array.from({ length: 6 }, (_, i) => petal(i * 1.047 + 0.52, 0.6, 1.2, i % 2 ? '#8a1433' : '#a8203f', 0.16)), Array.from({ length: 5 }, (_, i) => petal(i * 1.256, 0.72, 0.62, '#2f6a3a', 0.42)), Array.from({ length: 7 }, (_, i) => root(i * 0.9)), Array.from({ length: 6 }, (_, i) => thorn(i * 1.9, 0.2 + (i % 3) * 0.24))), mat({ roughness: 0.55, emissive: 0x5a0a1c, emissiveIntensity: 0.22 }))),
    };
  },
  7() {
    const g = join(cyl('#3a3f46', 0.75, 0.6, 0.35, 0, 0.17, 0, 8), cyl('#565d66', 0.42, 0.3, 0.5, 0, 0.55, 0, 8), cyl('#8a929a', 0.13, 0.08, 5.6, 0, 3.4, 0, 10), Array.from({ length: 9 }, (_, i) => ringG(i % 3 ? '#c07a3a' : '#e0a050', 0.24 - i * 0.011, 0.045, 0, 1.2 + i * 0.36, 0)), orb('#e8ecf0', 0.3, 0, 6.45, 0), Array.from({ length: 4 }, (_, i) => paint(new THREE.ConeGeometry(0.05, 0.7, 6).rotateX(0.6).translate(0, 6.85, 0.28).rotateY(i * 1.57), '#d8dde2'))),
      gold = mat({ roughness: 0.28, metalness: 0.7, emissive: 0xffc23a, emissiveIntensity: 0.75 }),
      scale = new THREE.Group(),
      pan = (x) => [cyl('#ffdf8a', 0.012, 0.012, 0.42, x, -0.21, 0, 5), turn('#ffd05a', [[-0.5, 0.01], [-0.48, 0.12], [-0.4, 0.2]]).translate(x, 0, 0)];
    scale.add(new THREE.Mesh(join(box('#ffd76a', 1, 0.05, 0.05), orb('#fff0b0', 0.07), pan(0.46), pan(-0.46)), gold), new THREE.Mesh(join(cyl('#ffd76a', 0.03, 0.025, 0.75, 0, -0.36, 0, 8), cyl('#e0a83a', 0.2, 0.05, 0.08, 0, -0.76, 0, 10)), gold));
    return { rod: Array.from({ length: 4 }, () => new THREE.Mesh(g, mat({ roughness: 0.35, metalness: 0.6, emissive: 0xffe95a, emissiveIntensity: 0.06 }))), scale };
  },
  8() {
    const m = mat({ roughness: 0.25, metalness: 0.2, flatShading: true, emissive: 0x5a3ab0, emissiveIntensity: 0.4 });
    return { meteor: Array.from({ length: 3 }, () => new THREE.Mesh(join(crystals(['#2a2238', '#8a6ad8', '#3a2f52', '#cbb6ff'], [[1.4, 4.2, 0, 0, 0.1], [0.9, 3.4, 1, 0.2, 0.2], [0.85, 2.9, -1, 0.4, 0.22], [0.7, 2.2, 0.2, 1.2, 0.3], [0.6, 1.8, -0.3, -1.1, 0.3]]), paint(new THREE.IcosahedronGeometry(1.7, 1).scale(1.2, 0.42, 1.2), '#1e1a28')), m)) };
  },
  9() {
    const g = join(paint(new THREE.OctahedronGeometry(0.42).scale(0.8, 1.7, 0.8), '#ff5fd0'), paint(new THREE.OctahedronGeometry(0.24).scale(0.8, 1.8, 0.8).rotateZ(0.5).translate(0.3, -0.1, 0.06), '#c03aff'), paint(new THREE.OctahedronGeometry(0.22).scale(0.8, 1.7, 0.8).rotateZ(-0.6).translate(-0.28, 0.05, -0.05), '#ff8ae0'));
    return { shard: Array.from({ length: 5 }, () => new THREE.Mesh(g, mat({ roughness: 0.15, flatShading: true, emissive: 0xc02a90, emissiveIntensity: 0.55 }))) };
  },
};
/* ───── 열고 닫기 ───── */
export function openGim() {
  closeGim();
  for (const k in I) delete I[k];
  for (const k in told) delete told[k];
  Object.assign(M, ZERO, { p: [], tie: new Map() });
  Object.assign(MT, { t: 0, m: new Map() });
  bad.clear();
  next = 12;
  depth = 0;
  seen = dirty = false;
  hp0 = S.hp;
  const o = MAKE[RAID.k]?.() || {},
    g = new THREE.Group(),
    my = (kit = { ...o, g, rigs: [], all: Object.values(o).flat().filter((x) => x.isObject3D) });
  for (const x of my.all) {
    x.frustumCulled = false;
    x.castShadow = !x.material?.transparent;
    g.add(x);
  }
  scene.add(g);
  warm(g).catch(() => {}).then(() => kit === my && RAID.st !== 'fight' && hush()); // 싸움 전에 미리 준비해 두어 처음 보일 때 멈칫하지 않는다
  hush();
  if (RAID.k === 3)
    for (let i = 0; i < 3; i++)
      bossRig(3).then((r) => {
        if (kit !== my) return r?.dispose();
        if (r) my.rigs.push(r), my.all.push(r.root);
      });
}
export function closeGim() {
  if (RAID.st === 'end' && host() && MT.t) sendBoard(); // 마지막 숫자까지 맞춘다
  Object.assign(M, { s: 0, id: -1, p: [], inf: 0, got: 0 });
  M.tie.clear();
  I.at = null;
  if (!kit) return;
  scene.remove(kit.g);
  kit.rigs.forEach((r) => r.dispose());
  kit.g.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
  });
  kit = null;
}
export const startGim = (w) => (w === undefined || (M.n = w), q0().due && (B.hp = Math.min(B.hp, B.max * 0.69)), q0().start()); // 점검용
