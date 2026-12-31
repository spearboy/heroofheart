// 이야기 임무의 진행. 방장이 단계를 넘기고, 인물과 물건, 대사는 사람마다 자기 화면에 그린다. 대본은 jobs.js
import { G, HH, S, UP, V, cam, clamp, cos, keys, sin } from './core.js';
import { CAST, PLAY } from './jobs.js';
import { EV, alarm, boom, finish, foeLv, gang, site, size, waves } from './events.js';
import { PITCH, near, wet } from './city.js';
import { callCar, evCar } from './cars.js';
import { cast as see } from './rays.js';
import { alive, foes } from './foes.js';
import { crowd, dollOff, home } from './people.js';
import { hurt } from './combat.js';
import { net } from './net.js';
import { scene } from './view.js';
import { sfx } from './audio.js';
import { talk } from './tale.js';
import { burst, flash, ring, smokeUp } from './fx.js';
import { storyProp } from './storyProps.js';

const steps = (e) => PLAY[e.cl[0]]?.[e.cl[1]],
  stepOf = (e) => e.k === 'story' && e.cl && steps(e)?.[e.n],
  bits = (c) => (c ? (c & 1) + bits(c >> 1) : 0),
  secs = (t) => clamp(1.2 + (Array.isArray(t) ? Math.max(...t.map((x) => x.length)) : t.length) * 0.09, 2.2, 5.4),
  // 말마다 [시작, 끝, 사람, 글]. 사람마다 글이 달라도 시각은 같다
  lines = (q) =>
    (q.tl ??= (q.say || []).reduce((L, [w, t, s]) => [...L, [s ?? (L.at(-1)?.[1] ?? 0.3), (s ?? (L.at(-1)?.[1] ?? 0.3)) + secs(t), w, t]], [])),
  who = () => [S, ...[...net.players.values()].map((p) => p.R.S)];
export const played = (cl) => !!PLAY[cl[0]]?.[cl[1]];
// 실패한 단계에서 다시 시작한다
let stop = { key: '', n: 0 };
export const mark = (e, ok) => (stop = { key: ok ? '' : e.cl.join(), n: e.n });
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
  else if (q.who) e.pts = [q.do === 'talk' && n && steps(e)[n - 1].who === q.who ? at : curb(site(at, 0.5, 1.8))];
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
const say = (w, t) => talk(w === 'me' ? G.me.ci : w, Array.isArray(t) ? t[G.me.ci] : t, secs(t) + 0.2);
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
/* 대화 장면: 말하는 사람을 상대의 어깨 너머로 번갈아 잡는다. 두 사람을 잇는 선의 한쪽에서만 찍는다 */
let chat = null, // { side 어느 쪽에서 찍나, fp 1인칭이었나, me 내가 말하는 중, t }
  skip = ''; // 건너뛴 단계
const _a = V(),
  _b = V(),
  _d = V();
const shot = (c, side, mine) => {
  const A = _a.set(S.p.x, S.p.y + 0.66, S.p.z),
    B = _b.set(npc.p.x, npc.y + 1.55 * npc.r.h, npc.p.z),
    a = Math.atan2(B.x - A.x, B.z - A.z),
    f = mine ? B : A,
    k = mine ? 0.75 : -0.75;
  c.set(f.x + sin(a) * k + cos(a) * 0.52 * side, f.y + 0.06, f.z + cos(a) * k - sin(a) * 0.52 * side);
  return mine ? A : B;
};
function film(c, dt) {
  if (!npc) return;
  chat.t += dt;
  const to = shot(c.position, chat.side, chat.me);
  c.lookAt(to.x, to.y - 0.1, to.z);
  flash(_d.copy(c.position).lerp(to, 0.6).setY(to.y - 1), 0xffe2c4, 0.2); // 얼굴을 살리는 약한 빛
  c.fov = 36 - Math.min(3, chat.t * 0.35); // 말이 이어지는 동안 아주 천천히 다가간다
}
function setChat(e, on) {
  if (on) {
    for (const k in keys) keys[k] = false;
    S.face = Math.atan2(npc.p.x - S.p.x, npc.p.z - S.p.z);
    cam.yaw = S.face;
  }
  if (on === !!chat) return;
  document.body.classList.toggle('cine', on);
  document.body.classList.toggle('chat', on);
  if (on) {
    // 벽이나 차양에 덜 가리는 쪽을 고른다
    const room = (s) =>
      [0, 1].reduce((r, m) => {
        const to = shot(_d, s, m),
          l = _d.distanceTo(to);
        return r + Math.min(l, see(to, _d.sub(to).divideScalar(l), l));
      }, 0);
    chat = { side: room(1) >= room(-1) ? 1 : -1, fp: cam.fp, me: false, t: 0 };
    cam.fp = false;
    G.cine = film;
    G.chat = () => (net.up ? (skip = now.key) : (e.t = 999)); // 참가자는 자기 화면만 건너뛴다
  } else {
    cam.fp = chat.fp;
    chat = G.cine = G.chat = null;
  }
}
export function showMission(dt) {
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
    if (!q?.who) free();
    now = e && { key, q, p: e.p.clone() };
    line = -1;
    got = 0;
    goalT = e?.n ? 0.01 : 3; // 첫 단계는 임무 이름을 먼저 보여 준다
    if (q?.prop) objs = (e.pts.length ? e.pts : [e.p]).map((p) => put(q.prop, p));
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
  if (i >= 0 && i !== line) say(L[i][2], L[i][3]);
  line = i;
  if (npc) npc.say = i >= 0 && L[i][2] === q.who;
  setChat(e, !!npc && q.do === 'talk' && !!e.c && skip !== key && !G.raidP && !(S.down > 0) && S.p.distanceTo(npc.p) < 9);
  if (chat && i >= 0) chat.me = L[i][2] === 'me';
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
    if (q.got) say(null, q.got[n - 1]);
  }
  got = n;
  // 아직 찾지 않은 물건 둘레에 고리가 번진다
  if ((ringT -= dt) < 0 && q.do === 'find') {
    ringT = 1.5;
    e.pts.forEach((p, k) => e.c >> k & 1 || ring(p, UP, 2.2, 0.9, 0xffd76a));
  }
}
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
