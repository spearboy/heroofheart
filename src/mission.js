// 이야기 임무의 진행. 방장이 단계를 넘기고, 인물과 물건, 대사는 사람마다 자기 화면에 그린다. 대본은 jobs.js
import { G, HH, PI, S, UP, V, cam, clamp, cos, keys, sin, wrap } from './core.js';
import { CAST, PLAY } from './jobs.js';
import { EV, alarm, begin, boom, finish, foeLv, gang, site, size, waves } from './events.js';
import { PITCH, near, wet } from './city.js';
import { callCar, evCar } from './cars.js';
import { buried, cast as ray, floorBelow } from './rays.js';
import { land } from './land.js';
import { RAPIER, world } from './physics.js';
import { releaseAll } from './moves.js';
import { off } from './ride.js';
import { alive, foes } from './foes.js';
import { crowd, dollOff, home } from './people.js';
import { hurt } from './combat.js';
import { net } from './net.js';
import { fit, scene } from './view.js';
import { sfx } from './audio.js';
import { talk } from './tale.js';
import { RAID } from './raid.js';
import { burst, flash, ring, smokeUp } from './fx.js';
import { storyProp } from './storyProps.js';
import { furl } from './toys.js';

const steps = (e) => PLAY[e.cl[0]]?.[e.cl[1]],
  stepOf = (e) => e.k === 'story' && e.cl && steps(e)?.[e.n],
  bits = (c) => (c ? (c & 1) + bits(c >> 1) : 0),
  secs = (t) => clamp(1.2 + (Array.isArray(t) ? Math.max(...t.map((x) => x.length)) : t.length) * 0.09, 2.2, 6.6),
  // 말마다 [시작, 끝, 사람, 글]. 사람마다 글이 달라도 시각은 같다
  lines = (q) =>
    (q.tl ??= (q.say || []).reduce((L, [w, t, s]) => [...L, [s ?? (L.at(-1)?.[1] ?? 0.3), (s ?? (L.at(-1)?.[1] ?? 0.3)) + secs(t), w, t]], [])),
  who = () => [S, ...[...net.players.values()].map((p) => p.R.S)];
export const played = (cl) => !!PLAY[cl[0]]?.[cl[1]];
// 실패한 단계에서 다시 시작한다
let stop = { key: '', n: 0 },
  again = null; // 방금 실패한 임무. 기지로 돌아가지 않고 그 자리에서 다시 맡을 수 있는 동안 { cl, p, z, lv, t 남은 초, tell 알림을 바꿀 차례 }
export const mark = (e, ok) => {
  stop = { key: ok ? '' : e.cl.join(), n: e.n };
  again = ok || !e.p ? null : { cl: e.cl, p: e.p.clone(), z: e.z, lv: e.lv, t: 25, tell: 1 };
};
// 방장(과 혼자 하는 사람)만 다시 맡는다. 참가자는 방장이 맡으면 따라온다
export const canRetry = () => !net.up && S.ground && !(S.down > 0) && RAID.st === 'off' && !EV.some((e) => e.quest) && again;
export function retry() {
  const a = again;
  again = null;
  begin('story', S.p.distanceTo(a.p) > 60 ? site(V(S.p.x, 0, S.p.z), 0.5, 1.5) : a.p, a.z, a.lv, true, a.cl); // 놓친 차나 달아난 사람을 따라 멀리 와 있으면 내가 선 곳 둘레에서 다시 벌어진다
}
export function from(cl) {
  if (stop.key !== cl.join()) return 0;
  let n = stop.n;
  while (PLAY[cl[0]][cl[1]][n].on === 'car') n--; // 세워 둔 차는 사라졌으니 추격부터
  return n;
}

/* ───── 자리 고르기 ───── */
// 모퉁이에서 조금 비켜 선 보도. 신호등 기둥을 피한다
const curb = (p) => {
  const cz = Math.round(p.z / PITCH) * PITCH;
  return V(p.x, 0.12, cz + Math.sign(p.z - cz || 1) * 9.4); // 가로등(11.5)과 가로수(7.5) 사이
};
// 그 자리 둘레의 옥상 가장자리 n 곳
function roofs(at, n, gap = 42, R = 130) {
  const B = near(at.x - R, at.z - R, at.x + R, at.z + R),
    out = [];
  for (const b of B.filter((q) => q.hook && q.y1 > 13 && q.y1 < 62 && q.x1 - q.x0 > 7 && q.z1 - q.z0 > 7).sort(() => Math.random() - 0.5)) {
    const x = b.x1 - 1.7,
      z = b.z0 + (b.z1 - b.z0) * 0.64, // 모서리에는 석상과 첨탑이 선다
      p = V(x, b.y1, z),
      l = Math.hypot(x - at.x, z - at.z);
    if (l > R || l < 24 || out.some((o) => Math.hypot(o.x - x, o.z - z) < gap)) continue;
    if (B.some((o) => o !== b && o.y1 > b.y1 + 0.2 && x > o.x0 - 1.2 && x < o.x1 + 1.2 && z > o.z0 - 1.2 && z < o.z1 + 1.2)) continue;
    out.push(p);
    if (out.length === n) break;
  }
  return out.length < n && R < 500 ? roofs(at, n, gap, R * 1.6) : out; // 공원이나 바닷가에서는 더 멀리 찾는다
}
// 옥상에서 옥상으로 이어지는 길. 뛰어넘는 사이에 다른 건물이 막지 않는 곳만 잇는다
export const HOP = (a, b, u, o) => o.lerpVectors(a, b, u).setY(a.y + (b.y - a.y) * u + (3 + a.distanceTo(b) * 0.1) * 4 * u * (1 - u));
function trail(at, n, m = 40) {
  const all = roofs(at, m, 14),
    open = (a, b) => {
      const B = near(a.x, a.z, b.x, b.z);
      const k = 0.7 / a.distanceTo(b);
      for (let u = k; u < 1 - k; u += k) {
        HOP(a, b, u, _d);
        if (B.some((q) => _d.x > q.x0 - 0.5 && _d.x < q.x1 + 0.5 && _d.z > q.z0 - 0.5 && _d.z < q.z1 + 0.5 && _d.y < q.y1 && _d.y + 1.7 > q.y0)) return false;
      }
      return true;
    };
  let best = [];
  for (const s of all) {
    const L = [s];
    while (L.length < n) {
      const a = L.at(-1),
        b = all.filter((p) => !L.includes(p) && a.distanceTo(p) < 78 && Math.abs(p.y - a.y) < Math.min(26, 9 + a.distanceTo(p) * 0.3)).sort((p, q) => a.distanceTo(p) - a.distanceTo(q)).find((p) => open(a, p));
      if (!b) break;
      L.push(b);
    }
    if (L.length > best.length) best = L;
    if (best.length === n) break;
  }
  return best.length < 4 && m < 160 ? trail(at, n, m * 2) : best;
}
// 가까운 네거리의 모퉁이
function corners(at, n) {
  // 물가라 모퉁이가 모자라면 옆 네거리까지 본다
  return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0, 2], [0, -2]]
    .flatMap(([i, j]) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => V((Math.floor(at.x / PITCH) + 0.5 + i) * PITCH + a * 6.7, 0.12, (Math.floor(at.z / PITCH) + 0.5 + j) * PITCH + b * 12.6)))
    .filter((p) => !wet(Math.round(p.x / PITCH), Math.round(p.z / PITCH)))
    .slice(0, n);
}

/* ───── 방장: 단계 ───── */
export function enter(e, n, grip = 40) {
  const q = steps(e)[n],
    at = e.p.clone(),
    c = evCar();
  Object.assign(e, { n, c: 0, t: 0, t0: 0, far: 0, T: q.T || 1200, st: 'run', pts: [], grip: q.do === 'guard' ? 100 : q.do === 'tail' ? 0 : grip, car: q.do === 'chase' });
  if ((q.do === 'tail' || q.do === 'chase') && c.ev !== e.id) callCar(e.id, site(at, 1.2, 2.4));
  if (q.do === 'run') Object.assign(e, { pts: trail(at, 8), leg: 0, u: 0, rest: 2.5, way: 1 });
  else if (q.who) {
    // 방금 이야기하던 사람은 그 자리에 그대로 있다. 옥상에서 붙잡은 사람만 지킬 때 바로 아래 보도로 데리고 내려온다(적은 길로만 다닌다)
    const same = n && steps(e)[n - 1].who === q.who,
      cx = Math.round(at.x / PITCH) * PITCH;
    e.pts = [!same ? curb(site(at, 0.5, 1.8)) : q.do === 'talk' || at.y < 1 ? at : curb(V(cx + Math.sign(at.x - cx || 1) * 15.4, 0.12, at.z))];
  }
  if (q.do === 'find') e.pts = q.on === 'car' ? [V().copy(c.b.translation()).setY(0.12)] : q.on === 'roof' ? roofs(at, q.n) : corners(at, q.n);
  if (e.pts[0]) e.p.copy(e.pts[0]);
  if (q.do === 'fight' || q.do === 'guard') {
    if (!e.pts.length) e.p.copy(site(at, 0.5, 1.6));
    waves(e);
    e.wv = q.wv ?? e.wv;
    gang(e, size(foeLv(e)) * (q.k || 1), q.do === 'guard');
    e.st = 'fight';
  }
}
export const next = (e) => (e.n + 1 < steps(e).length ? enter(e, e.n + 1) : finish(e, true));
// 이 단계를 여기서 다 처리했으면 true, 싸움과 추격처럼 events.js 가 이어서 처리할 것이면 false
export function stepMission(e, dt) {
  const q = stepOf(e),
    H = who().filter((h) => !(h.down > 0)),
    at = (p, r, y = 3.5) => H.some((h) => Math.hypot(h.p.x - p.x, h.p.z - p.z) < r && Math.abs(h.p.y - HH - p.y) < y),
    end = lines(q).at(-1)?.[1] ?? 0;
  if (q.do === 'talk') {
    if (e.c) e.t > end && next(e);
    else if (!q.who || at(e.pts[0], 4.2)) Object.assign(e, { c: 1, t: 0 });
    return true;
  }
  if (q.do === 'find') {
    const all = (1 << e.pts.length) - 1;
    e.pts.forEach((p, i) => {
      if (!(e.c >> i & 1) && at(p, q.on === 'car' ? 5.5 : 3)) Object.assign(e, { c: e.c | (1 << i), t0: e.t });
    });
    if (e.c === all) e.t > e.t0 + (q.got ? secs(q.got.at(-1)) - 0.6 : 0.5) && next(e);
    else e.p.copy(e.pts.find((p, i) => !(e.c >> i & 1)));
    return true;
  }
  if (q.do === 'run') {
    const P = e.pts,
      l = Math.min(...H.map((h) => h.p.distanceTo(e.p) - (h === S ? 0 : 3)), 999); // 참가자의 자리는 회선만큼 늦게 온다
    if (l < 3.8) {
      if (e.u > 0) e.p.copy(P[e.u > 0.5 ? e.leg + e.way : e.leg]); // 뛰는 중에 잡히면 가까운 옥상에 내려선다
      next(e);
      return true;
    }
    if ((e.rest -= dt * (l < 22 ? 1.6 : l > 75 ? 0.25 : 1)) > 0) return true;
    if (!P[e.leg + e.way]) e.way *= -1; // 길 끝에서는 되돌아온다
    const a = P[e.leg],
      b = P[e.leg + e.way];
    if (!b) return true;
    e.u += (dt * (l < 22 ? 17 : l > 75 ? 8 : 14)) / a.distanceTo(b);
    HOP(a, b, Math.min(1, e.u), e.p);
    if (e.u >= 1) Object.assign(e, { leg: e.leg + e.way, u: 0, rest: 0.7 + Math.random() * 0.8 });
    return true;
  }
  if (q.do === 'tail') {
    const c = evCar(),
      t = c.b.translation(),
      D = H.map((h) => Math.hypot(h.p.x - t.x, h.p.z - t.z));
    e.p.set(t.x, 0.1, t.z);
    c.pull = 0.42; // 쫓기는 줄 모르는 차는 천천히 달린다
    const hot = Math.max(0, ...H.map((h, i) => (Math.hypot(D[i], h.p.y - 1) < 13 ? 1.3 : h.p.y < 9 && D[i] < 30 ? 1.2 - D[i] / 38 : 0)));
    e.grip = clamp(e.grip + (hot ? 34 * hot : -10) * dt, 0, 100);
    e.far = Math.min(...D) > 115 ? e.far + dt : 0;
    if (e.far > 9) finish(e, false);
    else if (e.grip >= 100 || H.some((h) => h.tug)) enter(e, e.n + 1);
    else if (e.t > e.T) enter(e, e.n + 1, 100); // 끝까지 들키지 않았다: 차가 스스로 멈춘다
    return true;
  }
  if (q.do === 'escape') {
    if (e.t < e.T - 1 && !at(e.p, 44, 60)) e.t = e.T - 1; // 모두 벗어나면 기다리지 않고 터진다
    if (e.t > e.T) {
      boom(e.p);
      G.tellAll?.({ t: 'boom', p: e.p.toArray() });
      next(e);
    }
    return true;
  }
  if (q.do === 'guard') {
    // 다섯에 둘은 맞기 전까지 영웅 대신 지킬 사람을 노린다
    for (const f of foes) if (f.ev === e.id && alive(f)) f.prey ??= f.fi % 5 < 2 ? e.pts[0] : 0;
    G.bite = () => (e.grip -= 4);
    if (e.grip <= 0) {
      finish(e, false);
      return true;
    }
  }
  return false;
}

/* ───── 저마다: 인물, 물건, 대사, 목표 ───── */
let now = null, // 보고 있는 단계 { key, q, p }
  npc = null,
  objs = [],
  line = -1,
  got = 0,
  goalT = 0,
  ringT = 0;
// air: 무전으로 듣는 말. 이름에 표시하고 무전기가 딸깍 열린다
const say = (w, t, air) => {
  if (air) sfx('click', null, 0.5, 1.5);
  talk(w === 'me' ? G.me.ci : air ? w + ' (무전)' : w, Array.isArray(t) ? t[G.me.ci] : t, secs(t) + 0.2);
};
// 말의 결에 맞춘 내 영웅의 표정(models.js 의 faceOf 가 읽는다). 다그치면 찌푸리고, 잃은 것을 말할 때는 눈썹이 처지고, 달랠 때는 풀린다. 듣는 동안(t 없음)에는 눈을 가늘게 뜨고 새겨듣는다
const feel = (t) =>
  !t ? { squint: 0.25, frown: 0.12 } : /!/.test(t) ? { frown: 0.7, squint: 0.3 } : /고마|괜찮|천천히|미안|금방/.test(t) ? { up: 0.3, smile: 0.45, sad: 0.15 } : /죽|잃|불 속|아이|두드리|태웠|묻혔/.test(t) ? { sad: 0.6, frown: 0.2 } : { frown: 0.3, squint: 0.12 };
function cast(name, p) {
  const i = CAST[name],
    q = who().some((h) => h.hold?.p === crowd[i]) ? crowd[i + 100] : crowd[i];
  if (q.B) dollOff(q);
  Object.assign(q, { st: 'cast', t: 0, y: 0.12, todo: null, cross: null, umb: false, from: null, say: false, fear: false });
  q.p.copy(p);
  q.v.set(0, 0, 0);
  return q;
}
function free() {
  if (npc?.st === 'cast') {
    npc.y = npc.p.y = 0.12;
    home(npc);
  }
  npc = null;
}
const put = (name, p) => {
  const o = storyProp(name);
  o.position.copy(p);
  o.rotation.y = p.x * 7;
  scene.add(o);
  return o;
};
/* 대화 장면: 영웅을 인물 앞에 세우고 말하는 사람을 상대의 어깨 너머로 번갈아 잡는다. 같은 사람이 이어 말하면 얼굴 앞으로 다가간 컷을 섞는다.
   두 사람을 잇는 선의 한쪽에서만 찍는다 */
let chat = null, // { side 어느 쪽에서 찍나, fp 1인칭이었나, md 그때의 모드, me 내가 말하는 중, i 찍고 있는 말, n 같은 사람이 이어 말한 횟수, t 이 컷의 시간 }
  skip = ''; // 건너뛴 단계
const _a = V(),
  _b = V(),
  _d = V(),
  _u = V(),
  _w = V(),
  _h = V(),
  GAP = 1.7, // 마주 서는 거리
  SEE = 0xffff0003, // 눈길을 막는 것: 건물, 길가의 물건, 차
  THING = 0xffff0002, // 몸이 부딪히는 것: 길가의 물건, 차
  ROT = { x: 0, y: 0, z: 0, w: 1 },
  DOF = [0, 0.013, 0.3], // 대화 장면의 초점: 말하는 사람까지의 거리, 흐림 세기, 또렷한 폭
  RIM = [V(), V(), 2.1]; // 말하는 사람의 윤곽을 살리는 뒷빛
// c 에 카메라 자리를 적고 말하는 사람의 머리를 돌려준다. tight: 얼굴 앞으로 다가간 컷. hd: 머리뼈에서 읽은 내 영웅의 얼굴 자리(film). 설 자리를 고를 때는 아직 거기 서 있지 않으므로 키로 계산한다
const shot = (c, side, mine, tight, hd) => {
  const ch = G.me.ch,
    A = hd ? _a.copy(hd) : _a.set(S.p.x, S.p.y - HH + (HH + 0.66) * ch.scale, S.p.z), // 키가 큰 영웅은 머리도 높다
    B = _b.set(npc.p.x, npc.y + 1.55 * npc.r.h, npc.p.z),
    H = mine ? A : B,
    L = mine ? B : A,
    k = (mine ? side : -side) * (tight ? 0.55 : mine ? 0.7 : 0.7 * Math.max(1, ch.w) ** 2); // 누가 말하든 카메라는 선의 같은 쪽에 있다. 어깨가 넓은 영웅의 뒤에서는 더 비켜 선다
  _u.subVectors(L, H).setY(0).normalize(); // 말하는 사람이 보는 쪽
  tight ? c.copy(H).addScaledVector(_u, 1.05) : c.copy(L).addScaledVector(_u, 0.9);
  c.set(c.x + _u.z * k, tight ? H.y + (npc.solo ? -0.32 : 0.03) : Math.max(L.y, H.y - 0.25) + 0.1, c.z - _u.x * k); // 혼자 내려다보는 얼굴은 아래에서 올려 잡는다(위에서는 두건만 보인다)
  return H;
};
// a 에서 b 까지, 그리고 조금 더 뒤까지 막는 것이 없나
const open = (a, b) => {
  const l = a.distanceTo(b);
  return !world.castRay({ origin: a, dir: _w.subVectors(b, a).divideScalar(l) }, l + 0.3, true, undefined, SEE);
};
// 영웅이 설 자리: 인물 앞 GAP. 다가온 쪽부터 돌아가며 두 사람 사이와 카메라 넷의 눈길이 막히지 않는 곳을 찾아 세우고, 찍을 쪽을 돌려준다
function stage() {
  const N = npc.p,
    was = S.p.clone(),
    a0 = Math.atan2(was.x - N.x, was.z - N.z),
    body = new RAPIER.Capsule(0.6, 0.4),
    // 함께 온 참가자와 겹쳐 서지 않게, 이미 자리를 잡고 선 사람 쪽과 번호가 앞선 사람이 다가온 쪽은 비워 둔다. ponytail: 앞선 사람이 막혀서 다른 쪽에 서면 겹칠 수 있다. 자주 보이면 선 자리를 서로 알린다
    took = [...net.players]
      .map(([id, o]) => [id, o.R.S, Math.hypot(o.R.S.p.x - N.x, o.R.S.p.z - N.z)])
      .filter(([id, s, d]) => d < 9 && (id < net.id || (Math.abs(d - GAP) < 0.35 && s.v.lengthSq() < 0.3)))
      .map(([, s]) => Math.atan2(s.p.x - N.x, s.p.z - N.z));
  if (npc.solo) {
    // 혼자 살펴보는 장면: 선 자리에서 돌아서며 카메라의 눈길이 트인 쪽을 찾는다. 인물 자리는 내 앞의 손 높이, 곧 들여다보는 물건이다
    if (S.roof) return 0; // 차 지붕에서는 찍지 않고 자막으로만 듣는다: 차가 움직이면 찍던 자리가 뒤에 남는다. 상자나 다리 위처럼 높은 데서는 머리뼈를 따라가므로(film) 찍는다
    const l = Math.hypot(now.p.x - S.p.x, now.p.z - S.p.z),
      to = l > 0.8 && l < 7 ? Math.atan2(now.p.x - S.p.x, now.p.z - S.p.z) : S.yaw; // 방금 찾은 물건이 곁에 있으면 그쪽부터
    for (let i = 0; i < 12; i++) {
      const a = to + ((i + 1) >> 1) * (i & 1 ? 1 : -1) * (PI / 6);
      N.set(S.p.x + sin(a) * GAP, S.p.y, S.p.z + cos(a) * GAP);
      for (const s of [1, -1]) if ([0, 2].every((m) => open(shot(_d, s, 1, m), _d))) return s;
    }
    return 0;
  }
  for (const lv of [0.05, 0.3]) // 인물과 같은 바닥부터. 없으면 보도 턱 아래의 찻길도 본다
    for (let i = 0; i < 12; i++) {
      const a = a0 + ((i + 1) >> 1) * (i & 1 ? 1 : -1) * (PI / 6);
      if (took.some((t) => Math.abs(wrap(a - t)) < 0.8)) continue;
      S.p.set(N.x + sin(a) * GAP, npc.y + HH, N.z + cos(a) * GAP);
      const fl = floorBelow(S.p);
      if (Math.abs(fl - npc.y) > lv || (fl < 0.05 && !land(S.p.x, S.p.z)) || buried(S.p).length) continue;
      S.p.y = fl + HH;
      // 그 자리에도, 거기까지 가는 길에도 물건이 없어야 한다. 물리의 몸은 2.5m 안쪽을 순간 이동으로 치지 않고 밀고 가다 걸린다
      if (world.intersectionWithShape(S.p, ROT, body, undefined, THING) || (was.distanceTo(S.p) < 2.5 && world.castShape(was, ROT, _w.subVectors(S.p, was), body, 0, 1, false, undefined, THING))) continue;
      for (const s of [1, -1]) if ([0, 1, 2, 3].every((m) => open(shot(_d, s, m & 1, m & 2), _d)) && open(_a, _b)) return s;
    }
  S.p.copy(was);
  return 0;
}
function film(c, dt) {
  if (!npc) return;
  chat.t += dt;
  const nod = chat.t - chat.len + 1.1; // 듣는 동안에는 말이 끝날 즈음 고개를 한 번 끄덕인다
  cam.pitch = chat.pit + (!chat.me && nod > 0 && nod < 0.63 ? 0.45 * sin(nod * 5) : 0);
  for (const R of [G.me, ...[...net.players.values()].map((o) => o.R)]) if (R.in?.idle > 3) R.in.idle = 3; // 이야기하는 동안에는 서 있을 때의 버릇(기지개, 손목 돌리기)이 나오지 않는다(poseMove.js 의 idle 은 3.5초부터)
  // 내 영웅의 얼굴은 그 프레임의 머리뼈에서 읽는다: 숙였거나, 턱을 올라 몸이 늦게 따라올 때도 얼굴이 화면 가운데에 온다. 짝다리의 느린 흔들림은 따라가고 끄덕임 같은 빠른 움직임은 걸러 낸다.
  // 자리를 옮긴 첫 프레임처럼 뼈가 아직 옛 자리에 있으면 키로 계산한 자리를 쓴다
  const hd = G.me.J?.head?.localToWorld(_h.set(0, 0.1, 0));
  if (!hd || Math.hypot(hd.x - S.p.x, hd.z - S.p.z) > 0.5 || Math.abs(hd.y - S.p.y - 0.6) > 0.8) chat.hd = null;
  else if (chat.hd && chat.hd.distanceToSquared(hd) < 0.09) chat.hd.lerp(hd, 1 - Math.exp(-5 * dt));
  else chat.hd = hd.clone();
  const tight = chat.n & 1,
    H = shot(c.position, chat.side, chat.me, tight, chat.hd),
    k = chat.me ? chat.side : -chat.side,
    e = Math.exp(-4 * dt);
  c.position.lerp(H, Math.min(0.06, chat.t * 0.008)); // 말이 이어지는 동안 아주 천천히 다가간다
  if (tight) c.lookAt(H.x + _u.x * 0.1, H.y - 0.02, H.z + _u.z * 0.1); // 보는 쪽을 조금 비워 둔다
  else c.lookAt(H.x - _u.z * k * 0.1, H.y - 0.04, H.z + _u.x * k * 0.1); // 듣는 사람의 머리에 자리를 내준다
  DOF[0] = c.position.distanceTo(H);
  G.dof = DOF; // 말하는 사람만 또렷하게
  _d.subVectors(c.position, H).setY(0).normalize();
  flash(_w.copy(_d).applyAxisAngle(UP, -k * 0.8).multiplyScalar(1.9).add(H).setY(H.y - 0.4), 0xffe2c4, 0.3); // 얼굴을 살리는 빛
  RIM[0].copy(_d).applyAxisAngle(UP, k * 0.55).multiplyScalar(-10).add(H).setY(H.y + 6);
  RIM[1].copy(H);
  G.rimAt = RIM;
  c.fov = (fit(tight ? 33 : 30) - fit(48) * (1 - e)) / e; // loop.js 가 이 뒤에 48 쪽으로 당기는 만큼을 미리 뺀다
}
// 조작으로 돌아오는 첫 화면이 볼 쪽: to 에서 30도씩, 그리고 길이 난 동서남북(벽에 바짝 섰을 때는 벽과 나란한 쪽만 앞뒤가 함께 트인다) 가운데
// to 에 가까운 것부터, 카메라가 설 뒤쪽 4.2m 가 트이고(막히면 카메라가 뒤통수에 붙는다) 앞도 8m 넘게 트인 첫 각.
// 그런 데가 없으면 뒤만 트인 각, 그것도 없으면 to
function openYaw(to) {
  let back;
  const off = (a) => Math.abs(wrap(a - to)),
    eye = () => _h.copy(S.p).setY(S.p.y + 0.85);
  for (const a of Array.from({ length: 16 }, (_, i) => (i < 4 ? (i * PI) / 2 : to + ((i - 4) * PI) / 6)).sort((a, b) => off(a) - off(b))) {
    _w.set(-cos(a), 0, sin(a)); // 카메라는 어깨 쪽으로 0.6m 비켜서고, 그쪽에 벽이 있으면 벽 앞 0.7m 까지만 간다(loop.js 와 같은 셈)
    _h.addScaledVector(_w, Math.min(0.6, ray(eye(), _w, 0.9, null, 0.5, 0.7)));
    if (ray(_h, _w.set(-sin(a), 0, -cos(a)), 4.2, null, 0.5, 0.2) < 4.2) continue;
    if (ray(eye(), _w.negate(), 8, null, 0.5) >= 8) return a;
    back ??= a;
  }
  return back ?? to;
}
function setChat(e, on) {
  if (on) for (const k in keys) keys[k] = false;
  if (on === !!chat) return;
  let side = 0;
  if (on) {
    if (S.ride) off(); // 오토바이에서 내려서 선다
    if (!(side = stage())) return void (skip = now.key); // 설 자리가 없으면 장면 없이 자막으로만 듣는다
  }
  document.body.classList.toggle('cine', on);
  document.body.classList.toggle('chat', on);
  if (on) {
    releaseAll();
    S.prev.copy(S.p);
    S.v.set(0, 0, 0);
    Object.assign(S, { ground: true, fly: false, boost: false });
    S.yaw = S.face = cam.yaw = Math.atan2(npc.p.x - S.p.x, npc.p.z - S.p.z);
    npc.yaw = S.yaw + PI;
    chat = { side, fp: cam.fp, md: [S.swing, S.fight], pit0: cam.pitch, me: !!npc.solo, i: -1, n: 0, t: 0, len: 9 }; // 혼자 찍는 장면은 처음부터 나를 잡는다
    cam.fp = S.swing = S.fight = false; // 말을 나눌 때는 싸울 자세도 날 자세도 풀고 선다
    // 상대의 눈높이를 본다. 머리는 cam.pitch 를 따라 움직이고(poseMove.js 의 gaze) 눈은 상대의 얼굴에 머문다(models.js 의 faceOf)
    chat.pit = cam.pitch = 0.18 + clamp(-Math.atan2(npc.y + 1.55 * npc.r.h - (S.p.y - HH + (HH + 0.66) * G.me.ch.scale), GAP), -0.3, 0.4) / 0.6;
    G.me.look = [0, 0];
    S.atk = S.cast = null;
    G.cine = film;
    furl(npc.p); // 둘레의 차양이 화면 위쪽을 덮지 않게 걷어 둔다
    G.chat = () => (net.up ? (skip = now.key) : (e.t = 999)); // 참가자는 자기 화면만 건너뛴다
  } else {
    cam.fp = chat.fp;
    cam.pitch = chat.pit0;
    {
      // 조작으로 돌아오는 첫 화면은 벽이나 내 뒤통수가 아니라 다음 목표 쪽을 본다(목표가 없거나 바로 곁이면 보던 쪽에서 가장 가까운 길 쪽).
      // 뒤따를 차는 방금 불려 나왔고 e.p 는 다음 프레임에야 그 차로 옮겨지므로 차의 자리를 직접 본다
      const q = e && stepOf(e),
        c = evCar(),
        g = !q ? null : (q.do === 'tail' || q.do === 'chase') && c.ev === e.id ? c.b.translation() : e.pts[0] || e.p;
      cam.yaw = openYaw(g && Math.hypot(g.x - S.p.x, g.z - S.p.z) > 6 ? Math.atan2(g.x - S.p.x, g.z - S.p.z) : cam.yaw);
    }
    if (G.me.in) G.me.in.idle = 0; // 이야기가 끝나자마자 버릇 몸짓이 나오지 않게 처음부터 센다
    [S.swing, S.fight] = chat.md;
    furl();
    chat = G.cine = G.chat = G.dof = G.rimAt = G.me.look = G.me.feel = null;
  }
}
export function showMission(dt) {
  if (again && ((again.t -= dt) <= 0 || EV.some((x) => x.quest))) again = null;
  const e = EV.find(stepOf),
    q = e && stepOf(e),
    key = e ? e.id + ':' + e.n : '';
  if (key !== (now?.key ?? '')) {
    if (now?.q.do === 'escape' && e) {
      const d = S.p.distanceTo(now.p);
      if (d < 34) hurt(S.hpMax * 0.6 * (1 - d / 34) + 6, now.p, { kb: 15 });
    }
    objs.forEach((o) => scene.remove(o));
    objs = [];
    if (q?.who !== now?.q.who) free(); // 다른 사람이 나올 차례면 앞사람을 돌려보낸다
    if (npc?.solo) npc = null;
    now = e && { key, q, p: e.p.clone() };
    line = -1;
    got = 0;
    goalT = e?.n ? 0.01 : 3; // 첫 단계는 임무 이름을 먼저 보여 준다
    if (q?.prop) objs = (e.pts.length ? e.pts : [e.p]).map((p) => put(q.prop, p));
    // 붙잡은 사람을 데리고 길로 내려온다: 인물이 멀리 옮겨지는 단계는 화면을 끊고, 곁에 있던 나도 그 옆에 선다
    if (npc?.st === 'cast' && q?.who && q.do !== 'run' && e.pts[0] && npc.p.distanceTo(e.pts[0]) > 4) {
      const by = S.p.distanceTo(npc.p) < 16 && !(S.down > 0) && !G.raidP;
      npc.p.copy(e.pts[0]);
      npc.y = npc.p.y;
      if (by) {
        if (S.ride) off();
        releaseAll();
        const old = S.p.clone();
        S.p.set(npc.p.x + Math.sign(npc.p.x - Math.round(npc.p.x / PITCH) * PITCH) * 3, npc.y + HH, npc.p.z); // 적이 달려오는 찻길 쪽에 선다
        if (stage()) {
          S.prev.copy(S.p);
          S.v.set(0, 0, 0);
          Object.assign(S, { ground: true, fly: false, boost: false });
          S.yaw = cam.yaw = Math.atan2(npc.p.x - S.p.x, npc.p.z - S.p.z); // 인물을 마주 보고 선다. 카메라가 트인 찻길 쪽에 놓인다(건물 쪽에 두면 가게 차양이 화면을 가린다)
          cam.pitch = 0.18;
          if (chat) chat.pit0 = 0.18; // 이 뒤에 대화 장면이 꺼지며 되돌리는 값
          G.dark = 1;
        } else S.p.copy(old); // 설 자리가 없으면 옥상에 남는다
      }
    }
  }
  if (!q) return setChat(e, false);
  if (goalT > 0 && (goalT -= dt) <= 0) alarm(q.goal, 0xffd76a);
  if (q.who && e.pts[0]) {
    if (npc?.st !== 'cast') npc = cast(q.who, e.pts[0]);
    npc.fear = q.do === 'guard';
    npc.run = 0;
    if (q.do === 'run') {
      // 방장이 보낸 자리를 부드럽게 따라가며 달리는 쪽을 본다
      _d.copy(npc.p);
      npc.p.distanceTo(e.p) > 12 ? npc.p.copy(e.p) : npc.p.lerp(e.p, net.up ? 1 - Math.exp(-14 * dt) : 1);
      const v = Math.hypot(npc.p.x - _d.x, npc.p.z - _d.z) / (dt || 1);
      if (v > 1) Object.assign(npc, { run: v, way: Math.atan2(npc.p.x - _d.x, npc.p.z - _d.z), air: (npc.p.y - _d.y) / (dt || 1) });
    } else npc.p.copy(e.pts[0]);
    npc.y = npc.p.y;
  }
  // 대사
  const t = q.do === 'talk' && !e.c ? -1 : e.t,
    L = lines(q),
    i = L.findIndex(([a, b]) => t >= a && t < b);
  if (i >= 0 && i !== line) say(L[i][2], L[i][3], ((q.do === 'talk' && !q.who) || q.do === 'tail') && typeof L[i][2] === 'string' && L[i][2] !== 'me');
  line = i;
  if (npc) (npc.say = i >= 0 && L[i][2] === q.who), (npc.word = npc.say ? L[i] : null), (npc.mien = npc.say ? feel(Array.isArray(L[i][3]) ? L[i][3][G.me.ci] : L[i][3]) : null), (npc.nod = i >= 0 && L[i][2] === 'me' ? t - L[i][1] + 1.1 : 0); // word, mien: 말하는 줄과 그 결에 맞는 표정(people.js 의 cast 가 얼굴에 싣는다). nod: 내 말이 끝나기 1.1초 전부터 센다. 듣던 사람이 한 번 끄덕인다(people.js 의 cast)
  // 혼자 증거를 들여다보며 하는 말도 장면으로 찍는다. 무전으로 먼저 걸려 온 말은 움직이면서 듣는다
  if (!npc && q.do === 'talk' && !q.who && e.c && e.t < 1 && L[0] && (L[0][2] === 'me' || L[0][2] === null) && skip !== key && S.ground && S.v.lengthSq() < 9)
    npc = { solo: true, p: S.p.clone(), y: S.p.y - HH - 0.55, r: { h: ((HH + 0.66) * G.me.ch.scale) / 1.55 } };
  setChat(e, !!npc && q.do === 'talk' && !!e.c && skip !== key && !G.raidP && !(S.down > 0) && S.p.distanceTo(npc.p) < 9);
  if (chat && i >= 0 && i !== chat.i) {
    const mine = L[i][2] === 'me',
      me = mine || !!npc.solo; // 혼자 찍는 장면은 줄곧 나를 잡는다
    Object.assign(chat, { i, n: chat.i >= 0 && me === chat.me ? chat.n + 1 : 0, me, t: 0, len: L[i][1] - L[i][0] });
    G.me.feel = feel(mine && (Array.isArray(L[i][3]) ? L[i][3][G.me.ci] : L[i][3]));
  }
  // 찾은 물건
  const n = bits(e.c);
  if (q.do === 'find' && n > got) {
    e.pts.forEach((p, k) => {
      const o = objs[k];
      if (!(e.c >> k & 1) || o?.done) return;
      if (q.open && o) {
        scene.remove(o);
        objs[k] = put(q.open, p);
        objs[k].done = true;
        if (objs[k].userData.glow) objs[k].userData.glow.visible = false;
      } else if (o) o.done = true;
      burst(p, 18, { c: 0xffd76a, sp: 4, size: 0.1, life: 0.7, add: 1 });
      smokeUp(p, 4, 0x4a4650, 0.4);
    });
    sfx('orb', null, 1, 1 + n * 0.12);
    if (q.prop === 'slamp') sfx('breaker');
    if (q.got) say(null, q.got[n - 1]);
  }
  got = n;
  // 아직 찾지 않은 물건 둘레에 고리가 번진다
  if ((ringT -= dt) < 0 && q.do === 'find') {
    ringT = 1.5;
    e.pts.forEach((p, k) => e.c >> k & 1 || ring(p, UP, 2.2, 0.9, 0xffd76a));
  }
}
// 막대로도 보일 수치 [0~1, 찰수록 나쁜가]: 뒤따를 때의 들킬 위험, 지키는 사람의 체력. 없으면 null
export const gauge = (e) => ({ tail: [e.grip / 100, 1], guard: [e.grip / 100, 0] })[stepOf(e)?.do] || null;
// 화면 왼쪽 안내: 목표와 지금 형편
export function goalText(e) {
  const q = stepOf(e);
  if (!q) return '';
  const n = foes.filter((f) => f.ev === e.id && alive(f)).length,
    left = q.T ? `${Math.max(0, Math.ceil(e.T - e.t))}초` : '',
    d = Math.hypot(e.p.x - S.p.x, e.p.z - S.p.z),
    how = {
      tail: `${left}   ${d > 95 ? '너무 멉니다' : `들킬 위험 ${Math.round(e.grip)}%`}`,
      chase: n ? `적 ${n}명` : left,
      fight: `적 ${n}명`,
      guard: `적 ${n}명   ${q.who} 체력 ${Math.max(0, Math.round(e.grip))}%`,
      run: `${left}   ${d > 75 ? '멀어지고 있습니다' : '가까이 가서 붙잡으세요'}`,
      find: e.pts.length > 1 ? `${bits(e.c)}/${e.pts.length}` : '',
      escape: left,
    }[q.do];
  return `${q.goal}\n${q.do === 'escape' ? '' : `${Math.round(d)}m   `}${how || ''}`;
}
