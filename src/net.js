import * as THREE from 'three';
import { $, G, R, S, V, clamp, damp, lerp, newRope, wrap } from './core.js';
import { orbs, placeOrb } from './orbs.js';
import { scene, lock } from './view.js';
import { msg } from './hud.js';
import { CHARS, makeRig } from './rig.js';
import { modelOf } from './models.js';
import { TRICKS, newTrick } from './moves.js';
import { COMBO, SK, hitFx, hurt, loose, seize, shoot, windup } from './combat.js';
import { EV, KIND, accept, boom, clueOk, law, levelUp, note, resetEvents, tugBy } from './events.js';
import { FRESH, alive, foes, harm, okFoe, packFoe, unpackFoe } from './foes.js';
import { FOE, lob } from './foeKinds.js';
import { COUNT, crowd, dollOff, holder, knock } from './people.js';
import { callCar, evCar, freeCar } from './cars.js';
import { BASES, ZONES } from './city.js';
import { T, WX } from './time.js';
import { MAXLV, gain, load, me, save } from './stats.js';
import { claim, gotTag, startTag, stopTag, tagHi } from './tag.js';
import { pose, updateRope, updateScarf } from './motion.js';
import { skillFx, updateFx } from './heroFx.js';
import { ELEM, initAudio, sfx } from './audio.js';
import { forFoe, loot } from './craft.js';
import { EVID, bossWire, gotAct, gotBoss, gotRaid, kneel, mine, raidHi, rage, request, takeHit, raidFall, RAID } from './raid.js';
import { gimDo, gotGim } from './gimmick.js';
import { rideIn, rideNo, rideOut, rideTaken, roofIn, roofLead, roofOut } from './ride.js';

const _a = new THREE.Vector3();

// ponytail: 레벨과 위치는 서로 믿는다. 경쟁 순위가 필요해지면 서버 판정으로 교체
export const MAXP = 5,
  PRE = 'heartofhero-v12-', // 주고받는 내용이 바뀌면 올린다. 예전 파일과 섞이지 않는다
  net = { peer: null, up: null, host: false, id: 0, code: '', live: false, conns: new Map(), players: new Map(), fast: new Map(), fastUp: null, now: 0, ping: 0, again: null }; // now: 이 화면의 시계(초), fast: 순서를 기다리지 않는 두 번째 통로
export const stat = (t) => ($('nstat').textContent = t),
  myName = () => ($('nick').value.trim() || '플레이어').slice(0, 10);
export let peerLib;
export const loadPeer = () =>
  (peerLib ??= new Promise((ok, no) => {
    const e = document.createElement('script');
    e.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
    e.onload = () => ok(window.Peer);
    e.onerror = () => {
      peerLib = null;
      no();
    };
    document.head.append(e);
  }));
export const num = (x, m = 1e4) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= m,
  vec = (a) => Array.isArray(a) && a.length === 3 && a.every((x) => num(x));
export const r2 = (a) => [a.x, a.y, a.z].map((x) => +x.toFixed(2)),
  orbList = () => orbs.map((o) => r2(o.position));
// 위치(s)와 세계(w)는 늦으면 쓸모없다. 빠른 통로로 보내고, 밀려 있으면 이번 것은 건너뛴다
const LIVE = /^(s|w|pi|po)$/;
export const send = (c, m, f) => {
  const q = LIVE.test(m.t) && f?.open ? f : c;
  if (q?.open && !(LIVE.test(m.t) && q.dataChannel?.bufferedAmount > 12000)) q.send(m);
};
export const toAll = (m, not) => {
  for (const [id, c] of net.conns) if (id !== not) send(c, m, net.fast.get(id));
};
const f2 = (x) => +x.toFixed(2),
  int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b,
  TIMER = { kick: 0.6, zip: 0.6, roll: 0.6, flin: 0.5, down: 4, gasp: 4, sink: 1, brake: 0.3, hot: 10 }; // 남은 시간으로 보내는 동작과 상한
// 평소와 다른 값만 보낸다
const extra = () => {
  const o = {};
  if (S.fight || !S.swing) o.md = S.fight ? 1 : 2;
  const hp = clamp(Math.round((S.hp / S.hpMax) * 100), 0, 100);
  if (hp < 100) o.hp = hp;
  for (const k in TIMER) if (S[k] > 0) o[k] = f2(Math.min(S[k], TIMER[k]));
  if (S.ride) o.rd = rideOut();
  if (S.roof) (o.rf = roofOut()), (o.v = r2(roofLead(V().copy(S.v), 1)));
  if (S.wall) o.w = [Math.round(S.wall.n.x), Math.round(S.wall.n.z), S.wall.dir < 0 ? -1 : 1];
  if (S.wall?.up) o.wu = 1; // 달려 오르는 중
  if (S.hook.on) o.hk = [...r2(S.hook.a), +(S.hook.hand === 'L')];
  if (S.tug) o.tg = 1;
  if (S.fly) o.fy = 1;
  if (S.gun > 0) o.gn = 1;
  if (S.fly || S.gun > 0) o.ap = f2(S.ap);
  if (S.mslN) o.mn = S.mslN;
  if (S.hold) o.hd = [S.hold.p.i, f2(S.hold.spin)]; // 사슬로 잡은 사람의 번호와 돌리며 모은 힘
  else if (S.tossT > 0) o.th = S.tossed; // 던진 자리와 속도. 하나를 놓쳐도 되게 0.5초 동안 되풀이해 보낸다
  if (S.atk) o.at = [S.atk.n, f2(S.atk.t), f2(S.atk.dur), f2(S.face || 0)];
  if (S.cast) o.ca = [S.cast.i, f2(S.cast.t), f2(S.cast.dur), f2(S.face || 0)];
  return o;
};
export const pack = () => ({
  t: 's',
  id: net.id,
  ts: Math.round(net.now * 1000),
  pg: net.ping,
  n: myName(),
  c: G.me.ci,
  p: r2(S.p),
  v: r2(S.v),
  y: +wrap(S.yaw).toFixed(2),
  g: +S.ground,
  r: S.rope.on ? r2(S.rope.a) : 0,
  q: S.rope2.on ? r2(S.rope2.a) : 0,
  h: S.rope.hand,
  k: S.trick?.code || 0,
  kt: +(S.trick?.t || 0).toFixed(2),
  l: +S.land.toFixed(2),
  lp: +S.landPow.toFixed(2),
  b: +S.boost,
  gl: +!!S.glide,
  sl: +!!S.slide,
  sm: +!!S.slam,
  jc: +(S.jc || 0).toFixed(2),
  ov: +(S.over > 0),
  sn: S.skN,
  lv: me().lv,
  ...extra(),
});
let tick = 0;
export function netTick() {
  if (!net.live) return;
  net.now = Math.max(net.now, performance.now() / 1000 - 0.1); // 화면이 멈춰 있어도 시각은 흐른다
  const m = pack();
  net.host ? toAll(m) : send(net.up, m, net.fastUp);
  if (net.host && ++tick % 2 && net.conns.size) toAll({ ...world(), ts: Math.round(net.now * 1000) });
  if (net.up && ++tick % 20 === 0) send(net.up, { t: 'pi', s: Math.round(performance.now()) }, net.fastUp);
  const now = performance.now();
  for (const [id, q] of net.players)
    if (now - q.seen > (id ? 15000 : 9000)) {
      if (net.up && !id) return lost(); // 방장 소식이 끊겼다
      net.conns.get(id)?.close();
      drop(id);
    }
  board();
}
setInterval(netTick, 50);
export function board() {
  const L = [[myName() + ' (나)', me().lv, S, net.ping], ...[...net.players.values()].map((q) => [q.name, q.lv, q.R.S, q.ping])].sort((a, b) => b[1] - a[1]);
  const t = net.live
    ? `방 코드 ${net.code}  ${L.length}/${MAXP}명\n` +
      L.map(([n, l, s, g]) => `${n}  레벨 ${l}  체력 ${Math.round(clamp((s.hp ?? 1) / (s.hpMax || 1), 0, 1) * 100)}%${g ? `  지연 ${g}ms` : ''}`).join('\n')
    : '';
  if ($('board').textContent !== t) $('board').textContent = t;
}
export function label(name, c) {
  const w = document.createElement('canvas');
  w.width = 256;
  w.height = 64;
  const g = w.getContext('2d');
  g.font = '700 34px "Malgun Gothic",sans-serif';
  g.textAlign = 'center';
  g.lineWidth = 8;
  g.strokeStyle = '#0b0e12';
  g.strokeText(name, 128, 44);
  g.fillStyle = '#' + c.toString(16).padStart(6, '0');
  g.fillText(name, 128, 44);
  const m = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(w), sizeAttenuation: false, depthTest: false, transparent: true, fog: false }),
  );
  m.scale.set(0.2, 0.05, 1);
  m.renderOrder = 9;
  scene.add(m);
  return m;
}
export const newState = () => ({
  p: V(),
  prev: V(),
  v: V(),
  yaw: 0,
  yawRate: 0,
  ground: true,
  phase: 0,
  land: 0,
  landPow: 0,
  trick: null,
  boost: false,
  wish: V(),
  rope: newRope(),
  rope2: newRope(),
  hook: newRope(),
  swing: true,
  fight: false,
  hp: 100,
  hpMax: 100,
  wall: null,
  atk: null,
  atkN: 0,
  cast: null,
  castN: 0,
  hold: null,
  tossT: 0,
  tug: 0,
  air: 0,
  jc: 0,
  kick: 0,
  zip: 0,
  roll: 0,
  flin: 0,
  down: 0,
  gasp: 0,
  sink: 0,
  brake: 0,
  hot: 0,
});
export function drop(id, quiet) {
  const q = net.players.get(id);
  net.conns.delete(id);
  net.fast.get(id)?.close?.();
  net.fast.delete(id);
  if (!q) return;
  loose(q.R.S);
  q.R.dispose();
  scene.remove(q.tag);
  q.tag.material.map.dispose();
  q.tag.material.dispose();
  net.players.delete(id);
  if (!quiet) msg(q.name + ' 님이 나갔어요');
}
// 묶음이 닿은 때는 실제 시계로 잰다. net.now 는 프레임이 시작한 때라, 그것으로 재면 화면이 한 번 멈칫할 때마다 그 사이에 닿은 묶음이
// 일찍 온 것으로 적혀 기준(q.off)이 내려앉고, 뒤의 묶음이 모두 늦은 것으로 읽혀 재생이 0.25초까지 늦어졌다
// (net.real 은 화면이 돌 때 loop.js 가 켠다. 점검은 흉내 시계 net.now 로만 돈다)
const heard = () => (net.real ? performance.now() / 1000 : net.now);
export function gotState(id, m) {
  if (!Number.isInteger(id) || id < 0 || id >= MAXP || id === net.id || !vec(m.p) || !vec(m.v) || !num(m.y) || !int(m.c, 0, CHARS.length - 1))
    return false;
  const name = (typeof m.n === 'string' && m.n.slice(0, 10)) || '플레이어';
  let q = net.players.get(id);
  const ts = num(m.ts, 1e12) ? m.ts / 1000 : net.now;
  if (q && ts <= q.ts && ts > q.ts - 5) return false; // 늦게 도착한 옛 위치
  if (q && (q.R.ci !== m.c || q.name !== name || (!q.R.drive && modelOf(m.c)))) {
    q.R.dispose();
    scene.remove(q.tag);
    q.R = makeRig(m.c, q.R.S);
    q.tag = label(name, CHARS[m.c].col[4]);
    q.name = name;
  }
  if (!q) {
    const st = newState();
    st.p.fromArray(m.p);
    q = { R: makeRig(m.c, st), tag: label(name, CHARS[m.c].col[4]), name, tp: V(), tv: V(), ty: 0, buf: [], late: [], off: 1e9, jit: 0.02, r: -1e9 };
    net.players.set(id, q);
    msg(name + ' 님이 왔어요');
  }
  const s = q.R.S;
  q.tp.fromArray(m.p);
  q.tv.fromArray(m.v);
  q.ty = m.y;
  q.age = 0;
  q.seen = performance.now();
  q.ping = int(m.pg, 1, 5000) ? m.pg : 0;
  // 보낸 시각 순서로 쌓아 두고 조금 늦춰 사이를 이어 그린다. 늦추는 폭은 회선의 흔들림에 맞춘다
  const d = heard() - ts;
  if (Math.abs(d - q.off) > 2 || ts < q.ts - 5) Object.assign(q, { buf: [], late: [] }); // 처음이거나 시계가 바뀌었다
  q.late.push(d);
  if (q.late.length > 40) q.late.shift();
  q.off = Math.min(...q.late); // 최근 2초 가운데 가장 빨리 온 것이 기준
  const e = Math.max(0, net.now - ts - q.off); // 늦은 폭은 마지막 프레임이 시작한 때까지만 센다: 내 화면을 계산하느라 늦게 읽은 만큼은 회선이 늦은 것이 아니다
  q.jit += (e - q.jit) * (e > q.jit ? 0.25 : 0.02);
  q.ts = ts;
  q.buf.push({ t: ts, p: V(...m.p), v: V(...m.v), y: m.y });
  if (q.buf.length > 12) q.buf.shift();
  q.lv = int(m.lv, 1, MAXLV) ? m.lv : 1;
  s.landPow = num(m.lp) ? clamp(m.lp, 0, 1) : 0;
  s.land = num(m.l) ? clamp(m.l, 0, 1) : 0;
  s.ground = !!m.g;
  s.boost = !!m.b;
  s.glide = !!m.gl;
  s.fly = !!m.fy;
  s.gun = m.gn ? 0.25 : 0;
  s.ap = num(m.ap) ? clamp(m.ap, -1.2, 1.3) : 0;
  s.mslN = int(m.mn, 0, 1e6) ? m.mn : 0;
  s.slide = !!m.sl;
  s.slam = !!m.sm;
  s.jc = num(m.jc) ? clamp(m.jc, 0, 1) : 0;
  s.over = m.ov ? 1 : 0;
  s.skN = num(m.sn, 1e9) ? m.sn : 0;
  gotMoves(s, m);
  gotHold(s, m, m.c);
  const sync = (r, a, hand) => {
      const on = vec(a);
      if (on) {
        if (!r.on || r.a.distanceToSquared(_a.fromArray(a)) > 1) {
          r.t = 0;
          r.hit = false;
        }
        r.a.fromArray(a);
        r.hand = hand;
      }
      r.on = on;
    },
    H = m.h === 'L' ? 'L' : 'R';
  if (vec(m.r) && s.rope.hand !== H) [s.rope, s.rope2] = [s.rope2, s.rope]; // 손마다 제 줄을 잇는다: 놓은 손, 번갈아 거는 손이 바뀌어도 걸려 있던 줄은 다시 던져지지 않는다
  sync(s.rope, m.r, H);
  sync(s.rope2, vec(m.r) ? m.q : 0, H === 'L' ? 'R' : 'L');
  if (typeof m.k !== 'string' || !Object.hasOwn(TRICKS, m.k)) s.trick = null;
  else if (s.trick?.code !== m.k || (num(m.kt) && m.kt < s.trick.t - 0.3)) s.trick = { ...newTrick(m.k, CHARS[m.c].trick), t: num(m.kt) ? m.kt : 0 };
  return true;
}
function gotMoves(s, m) {
  s.swing = !m.md;
  s.fight = m.md === 1;
  s.jcOn = s.jc > 0;
  s.hp = num(m.hp) ? clamp(m.hp, 0, 100) : 100;
  s.hpMax = 100;
  s.tug = +!!m.tg;
  rideIn(s, m.rd);
  roofIn(s, m.rf, m.v);
  for (const k in TIMER) s[k] = num(m[k]) ? clamp(m[k], 0, TIMER[k]) : 0;
  const w = m.w;
  if (Array.isArray(w) && w.length === 3 && w.every((x) => int(x, -1, 1)) && Math.abs(w[0]) + Math.abs(w[1]) === 1 && w[2]) {
    s.wall ??= { n: V(), dir: 1, t: 0 };
    s.wall.n.set(w[0], 0, w[1]);
    s.wall.dir = w[2];
    s.wall.up = m.wu ? 1 : 0;
  } else s.wall = null;
  const h = s.hook,
    a = m.hk;
  if (Array.isArray(a) && a.length === 4 && vec(a.slice(0, 3))) {
    if (!h.on) h.t = 0;
    h.on = true;
    if (!s.hold) h.a.set(a[0], a[1], a[2]); // 잡고 있으면 이 화면의 잡힌 사람을 따라간다
    h.hand = a[3] ? 'L' : 'R';
    h.L = h.min = 1;
    h.zip = s.brake > 0; // 급정지 줄은 끝까지 쥐고 있다
  } else h.on = false;
  // 새 동작이면 처음부터, 같은 동작이면 받은 시각이 크게 어긋날 때만 맞춘다
  const move = (key, d, max, make) => {
    if (!Array.isArray(d) || d.length !== 4 || !int(d[0], 0, max) || !num(d[1], 3) || !num(d[2], 3) || d[1] < 0 || d[2] < 0.05 || !num(d[3], 100))
      return (s[key] = null);
    const o = s[key];
    if (!o || o.n !== d[0] || d[1] < o.t - 0.15) {
      s[key] = { ...make(d[0]), n: d[0], t: d[1], dur: d[2], hit: d[1] > d[2] * 0.6 };
      s[key + 'N'] = (s[key + 'N'] || 0) + 1;
    }
    s.face = d[3];
  };
  move('atk', m.at, COMBO[m.c].length - 1, (n) => ({ mv: COMBO[m.c][n][0], fin: COMBO[m.c][n][4] }));
  move('cast', m.ca, 3, (i) => ({ i, k: SK[m.c][i].k }));
}
/* 사슬로 잡힌 사람. 적은 방장이 정하고, 시민은 화면마다 따로 걸어 다니므로 같은 번호의 시민을 잡은 사람 곁으로 옮겨 묶는다.
   몸은 화면마다 따로 흔들리고, 던지는 순간의 자리와 속도만 맞춘다 */
const folk = (i) => (i < COUNT ? crowd[i] : foes[i - COUNT]),
  caught = (m) => (Array.isArray(m.hd) && m.hd.length === 2 && int(m.hd[0], 0, COUNT + foes.length - 1) && num(m.hd[1], 1) && m.hd[1] >= 0 && G.mode !== 'tag' ? folk(m.hd[0]) : null);
function gotHold(s, m, ci) {
  const p = caught(m),
    h = s.hold;
  s.hd = p ? p.i : -1;
  if (h && h.p !== p) {
    const q = m.th;
    if (!p && Array.isArray(q) && q.length === 7 && q[0] === h.p.i && q.every((x) => num(x)) && Math.hypot(q[4], q[5], q[6]) < 70 && Math.hypot(q[1] - s.p.x, q[2] - s.p.y, q[3] - s.p.z) < 25 && h.p.B) {
      windup(s, s.yaw, ci); // 돌린다는 소식을 놓쳤을 때
      h.out = q; // 이 화면에서 도는 몸이 그 자리를 지날 때 던진다(combat.js holdStep). 바로 던지면 원 반대편에서 순간이동한다
    }
    if (h.out && !p) s.hook.on = true;
    else loose(s);
  }
  if (!p || (!p.r.foe && (p.r.gentle || Math.hypot(s.p.x - S.p.x, s.p.z - S.p.z) > 85))) return; // 멀리 있는 시민은 그리지 않는다
  if (!s.hold && !seize(s, p)) return;
  const spin = m.hd[1];
  if (!spin || s.hold.p !== p) return;
  windup(s, s.yaw, ci);
  const o = s.hold;
  if (!o.spin || !p.B) return;
  o.spin = spin;
  if (!s.hook.on) return;
  // 도는 자리를 보낸 화면의 사슬 끝에 맞춘다. 어긋날수록 놓는 순간이 늦게 보인다
  const c = p.B.chest.translation();
  o.a += 0.6 * wrap(Math.atan2(m.hk[0] - m.p[0], m.hk[2] - m.p[2]) - Math.atan2(c.x - s.p.x, c.z - s.p.z));
}
// 방장: 두 사람이 같은 사람을 잡으면 먼저 잡은 쪽만 인정한다
const refuse = (id, m) => {
  const p = caught(m),
    s = net.players.get(id)?.R.S;
  if (!p || s?.hd === p.i) return false;
  const h = holder(p);
  return (h && h !== s) || p.r.gentle || (p.r.foe && (!alive(p) || Math.hypot(p.p.x - m.p[0], p.p.z - m.p[2]) > 45)) || [...net.players.values()].some((q) => q.R.S !== s && q.R.S.hd === p.i);
};
export function updateRemote(q, dt) {
  const R = q.R,
    s = R.S;
  q.age += dt;
  // 재생 시계: 화면 시계(net.now)로 흐른 만큼 간다. 게임 시간(dt)으로 돌리면 타격 멈칫이나 느린 화면(dt 가 줄거나 잘린다)에서 남의 모습이 뒤처졌다가 빨리 감겼다.
  // 이 프레임은 한 프레임 뒤에야 화면에 나오므로 그만큼(0.05초까지) 앞을 겨눈다. 목표 시각에는 빠르기를 8%(많이 어긋나면 50%) 안에서만 바꿔 맞춰 튀지 않게 한다
  const real = clamp(net.now - (q.now ?? net.now), 0, 0.5);
  q.now = net.now;
  const want = net.now + Math.min(real, 0.05) - q.off - clamp(0.056 + q.jit * 1.25, 0.06, 0.25);
  const gap = want - q.r - real,
    most = Math.abs(gap) > 0.12 ? 0.5 : 0.08;
  q.r = Math.abs(gap) < 0.5 ? q.r + real * (1 + clamp(gap * 2, -most, most)) : want;
  const B = q.buf,
    r = q.r;
  while (B.length > 2 && B[1].t <= r) B.shift();
  const [a, b] = B;
  if (b && r >= a.t) {
    // 두 위치 사이를 속도까지 맞춰 잇고, 다음 것이 늦으면 잠깐 이어서 나아간다
    const h = b.t - a.t,
      u = (r - a.t) / h;
    if (u <= 1 && a.p.distanceToSquared(b.p) < 900) {
      const u2 = u * u,
        u3 = u2 * u;
      _a.copy(a.p).multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(a.v, (u3 - 2 * u2 + u) * h).addScaledVector(b.p, 3 * u2 - 2 * u3).addScaledVector(b.v, (u3 - u2) * h);
      s.v.lerpVectors(a.v, b.v, u);
    } else {
      _a.copy(b.p).addScaledVector(b.v, clamp(r - b.t, 0, 0.25));
      s.v.copy(b.v);
    }
    q.ty = b.y;
  } else {
    _a.copy(q.tp);
    s.v.copy(q.tv);
  }
  const jump = s.p.distanceToSquared(_a);
  // 이어 그린 길을 바로 따르고, 어긋남이 생긴 순간만 짧게 풀어 준다
  q.err ??= V();
  if (jump > 225) q.err.set(0, 0, 0);
  else {
    q.pred = (q.pred || V()).copy(s.p).addScaledVector(s.v, dt);
    if (Math.abs(q.pred.distanceTo(_a) - q.err.length()) > 0.12) q.err.copy(q.pred).sub(_a);
    q.err.multiplyScalar(Math.exp(-9 * dt));
  }
  s.p.copy(_a).add(q.err);
  if (s.roof) s.v.set(0, s.v.y, 0); // 차에 실려 가는 동안 다리는 서 있다
  const dy = wrap(q.ty - s.yaw) * (1 - Math.exp(-12 * dt));
  s.yaw += dy;
  s.yawRate = damp(s.yawRate, dy / Math.max(dt, 0.001), 10, dt);
  s.rope.t += dt;
  s.rope2.t += dt;
  s.land = Math.max(0, s.land - dt);
  if (s.trick) s.trick.t = Math.min(s.trick.t + dt, s.trick.dur);
  for (const k in TIMER) s[k] = Math.max(0, s[k] - dt);
  s.air = s.ground ? 0 : s.air + dt;
  s.hook.t += dt;
  s.tossT = Math.max(0, s.tossT - dt);
  if (s.wall) s.wall.t += dt;
  for (const k of ['atk', 'cast']) {
    const o = s[k];
    if (!o) continue;
    o.t = Math.min(o.t + dt, o.dur);
    if (o.hit || o.t < o.dur * 0.45) continue;
    o.hit = true; // 피해는 보낸 쪽이 계산하고 여기서는 보이기만 한다
    sfx(k === 'cast' ? ELEM[R.ci] : 'swing', s.p, 0.8);
    if (k === 'cast') skillFx(R);
    else {
      const d = V(Math.sin(s.face), 0, Math.cos(s.face)); // 때린 쪽. 이것 없이 부르면 이펙트가 방향을 못 잡아 오류가 나고 그 프레임이 통째로 버려졌다(4.2.0~4.5.2)
      hitFx(R.ci, V(s.p.x + d.x * 1.25, s.p.y + 0.4, s.p.z + d.z * 1.25), d, o.fin ? 1.6 : 0.6);
    }
  }
  R.root.position.copy(s.p);
  pose(R, dt);
  updateRope(R, dt);
  updateScarf(R, dt);
  updateFx(R, dt);
  q.tag.position.copy(s.p);
  q.tag.position.y += 1.35;
  q.tag.visible = !(G.tale || G.cine); // 연출 카메라가 도는 동안에는 이름표를 그리지 않는다: 깊이를 보지 않는 글자라 간부의 얼굴 위에 떴다
}
export const setOrb = (i, p) => {
  if (int(i, 0, orbs.length - 1) && vec(p)) {
    orbs[i].position.fromArray(p);
    orbs[i].visible = true;
  }
};
// 모두에게서 멀어진 등불은 누군가의 근처로 옮긴다
setInterval(() => {
  if (net.up) return;
  const who = [S.p, ...[...net.players.values()].map((q) => q.R.S.p)];
  orbs.forEach((o, i) => {
    if (who.some((p) => Math.hypot(p.x - o.position.x, p.z - o.position.z) < 400)) return;
    placeOrb(o, who[(Math.random() * who.length) | 0]);
    if (net.host) toAll({ t: 'o', i, p: r2(o.position) });
  });
}, 1000);
export function takeOrb(i) {
  loot([[6, 1 + ((Math.random() * 2) | 0)]]);
  if (net.up) {
    orbs[i].visible = false;
    send(net.up, { t: 'c', i });
    return;
  }
  placeOrb(orbs[i], S.p);
  if (net.host) toAll({ t: 'o', i, p: r2(orbs[i].position) });
}
// 연결만 닫는다. 게임은 그대로 둔다
function shut() {
  const p = net.peer;
  clearTimeout(net.timer);
  net.peer = net.up = net.fastUp = null;
  net.host = false;
  net.id = net.ping = 0;
  for (const id of [...net.players.keys()]) drop(id, true);
  net.conns.clear();
  net.fast.clear();
  p?.destroy();
}
/* 방장과 끊겼다: 남은 사람 가운데 번호가 가장 작은 사람이 같은 코드로 방을 이어받고, 나머지는 그 방에 다시 들어간다.
   내 인터넷만 잠깐 끊긴 것이면 방이 살아 있으므로 이어받기가 거절되고 원래 방으로 돌아간다 */
export function lost() {
  if (net.again || !net.live || net.host) return;
  const ids = [...net.players.keys()].filter((i) => i > 0);
  net.again = { code: net.code, n: 0, rank: ids.filter((i) => i < net.id).length, raid: mine(), tag: G.mode === 'tag', end: performance.now() + 30000 };
  net.live = false; // 다시 이어질 때까지 보내지 않는다
  stopTag();
  resetEvents();
  S.tug = 0;
  shut();
  msg('방장과 연결이 끊겨 다시 잇는 중입니다');
  retry();
}
function retry(ms = 0) {
  const q = net.again;
  if (!q) return;
  clearTimeout(net.timer);
  if (performance.now() > q.end) {
    net.live = G.live = true; // leaveNet 이 게임까지 마무리하게 한다
    leaveNet();
    stat('다시 연결하지 못했습니다. 방 코드로 다시 들어가세요.');
    return msg('다시 연결하지 못했습니다');
  }
  net.timer = setTimeout(() => {
    if (net.again !== q) return;
    // 첫 번째 사람은 바로, 다음 사람은 앞사람도 없을 때를 위해 조금 뒤부터 방을 열어 본다
    const k = q.n++ - q.rank * 3;
    k >= 0 && k % 2 === 0 ? openRoom(q.code) : enterRoom(q.code);
  }, ms);
}
export function leaveNet() {
  const was = net.live;
  net.live = G.live = false;
  stopTag();
  resetEvents();
  S.tug = 0;
  clearTimeout(net.timer);
  net.again = null;
  shut();
  if (G.guest) {
    // 남의 방의 시간과 치안을 버리고 내 것으로 되돌린다
    save();
    G.guest = false;
    load();
  }
  orbs.forEach((o) => (o.visible = true));
  $('board').textContent = '';
  busy(false);
  if (was) G.leave();
}
export const busy = (b) => ($('mk').disabled = $('jn').disabled = b);
export const NETERR = '연결하지 못했습니다. 인터넷이나 회사, 학교 방화벽을 확인하세요.';
export async function open(id, ready) {
  if (net.again) shut();
  else {
    leaveNet();
    lock();
  }
  busy(true);
  try {
    const P = await loadPeer(),
      p = (net.peer = id ? new P(id) : new P());
    p.on('open', () => net.peer === p && ready(p));
    p.on('disconnected', () => {
      if (net.peer === p && !p.destroyed) p.reconnect();
    });
    p.on('error', (e) => {
      if (net.peer !== p) return;
      if (net.live) return;
      if (net.again) return retry(1200);
      if (e.type === 'unavailable-id') return host();
      const t = e.type === 'peer-unavailable' ? '그 코드의 방이 없습니다. 코드를 다시 확인하세요.' : NETERR;
      leaveNet();
      stat(t);
    });
  } catch {
    if (net.again) return retry(2000);
    leaveNet();
    stat(NETERR);
  }
}
/* ───── 메시지 처리. 상대가 보낸 값은 모두 확인하고 쓴다 ───── */
G.tell = (m) => send(net.up, m);
G.tellAll = (m) => net.host && toAll(m);
G.tellOne = (s, m) => {
  for (const [id, q] of net.players) if (q.R.S === s) send(net.conns.get(id), m);
};
const isObj = (m) => m && typeof m === 'object' && !Array.isArray(m),
  far = (id, p, r) => {
    const q = net.players.get(id)?.R.S.p;
    return !q || Math.hypot(q.x - p.x, q.z - p.z) > r;
  };
export function fromGuest(id, m) {
  if (!isObj(m)) return;
  if (m.t === 's') {
    m.id = id;
    if (vec(m.p) && refuse(id, m)) {
      send(net.conns.get(id), { t: 'hx', i: m.hd[0] });
      delete m.hd;
    }
    if (rideTaken(net.players.get(id)?.R.S, m.rd)) {
      send(net.conns.get(id), { t: 'rx', i: m.rd[0] });
      delete m.rd;
    }
    if (gotState(id, m)) toAll(m, id);
  } else if (m.t === 'c' && int(m.i, 0, orbs.length - 1)) {
    placeOrb(orbs[m.i], net.players.get(id)?.R.S.p || S.p);
    toAll({ t: 'o', i: m.i, p: r2(orbs[m.i].position) });
  } else if (m.t === 'hit') {
    // 피해량은 참가자를 믿되 터무니없는 값과 먼 적은 버린다
    if (!int(m.i, 0, foes.length - 1) || !num(m.d, 4000) || m.d <= 0 || !vec(m.k) || far(id, foes[m.i].p, 110)) return; // 유도탄은 85m 까지 간다
    harm(foes[m.i], m.d, ...m.k.map((x) => clamp(x, -60, 60)), +!!m.w, num(m.s) ? clamp(m.s, 0, 3) : 0.25, int(m.j, 1, 2) ? m.j : 0, int(m.b, 1, 2) ? m.b : 0);
  } else if (m.t === 'tug') {
    if (num(m.a, 20) && m.a > 0) tugBy(m.a);
  } else if (m.t === 'pi') {
    if (num(m.s, 1e12)) send(net.conns.get(id), { t: 'po', s: m.s }, net.fast.get(id));
  } else if (m.t === 'tc') {
    if (int(m.i, 0, MAXP - 1)) claim(id, m.i);
  } else if (m.t === 'rq') {
    if (typeof m.w === 'string') request(id, m.w, m.k);
  } else if (m.t === 'bh') {
    if (RAID.who.has(id) && num(m.d, 4000) && m.d > 0) takeHit(m.d, id);
  } else if (m.t === 'bg') {
    gimDo(id, m); // 레이드 기믹에서 그 사람이 한 일
  } else if (m.t === 'bf') {
    raidFall(id);
  } else if (m.t === 'q') {
    if (int(m.z, 0, BASES.length - 1) && int(m.i, 0, 2) && (!m.c || clueOk(m.c)) && G.mode !== 'tag' && !far(id, BASES[m.z], 30) && !EV.some((e) => e.quest))
      accept(BASES[m.z], m.i, m.c || null);
  }
}
const FST = ['guard', 'chase', 'aim', 'swing', 'stun', 'getup', 'doll', 'block', 'dodge'];
// 방장이 0.1초마다 보내는 세계 상태
export function world() {
  const m = { t: 'w', h: +T.h.toFixed(4), x: T.wx, u: f2(T.until), wh: f2(T.white), we: f2(T.wet), l: law.map(Math.round) };
  if (G.mode === 'tag') return m;
  const rb = bossWire();
  if (rb) m.b = rb;
  if (EV.length) m.e = EV.map((e) => [e.id, e.k, e.z, e.lv, +e.quest, f2(e.T), f2(e.t), e.st, e.n, e.pts.map(r2), f2(e.grip), r2(e.p), +e.car, e.cl || 0, e.c || 0]);
  const F = foes.filter((f) => FST.includes(f.st));
  if (F.length)
    m.f = F.map((f) => [f.fi, packFoe(f, FST.indexOf(f.st)), Math.ceil(f.hp), f.max, ...r2(f.p), f2(wrap(f.yaw)), f2(f.v.x), f2(f.v.z), f.ev || 0, Math.round(f.lv || 1)]);
  const c = evCar();
  if (c.ev) {
    const t = c.b.translation(),
      q = c.b.rotation(),
      v = c.b.linvel();
    m.c = [c.ev, +!!c.won, f2(t.x), f2(t.z), f2(2 * Math.atan2(q.y, q.w)), f2(v.x), f2(v.z)];
  }
  return m;
}
export function gotWorld(m) {
  if (!isObj(m) || !num(m.h, 1e7) || m.h < 0) return;
  if (Math.abs(T.h - m.h) > 0.02) T.h = m.h;
  if (typeof m.x === 'string' && Object.hasOwn(WX, m.x)) T.wx = m.x;
  if (num(m.u, 1e7)) T.until = m.u;
  if (num(m.wh) && Math.abs(m.wh - T.white) > 0.05) T.white = clamp(m.wh, 0, 1);
  if (num(m.we) && Math.abs(m.we - T.wet) > 0.05) T.wet = clamp(m.we, 0, 1);
  if (Array.isArray(m.l)) m.l.slice(0, 16).forEach((x, i) => num(x) && (law[i] = clamp(x, 0, 100)));
  if (m.b) gotBoss(m.b);
  const old = new Map(EV.map((e) => [e.id, e]));
  EV.length = 0;
  for (const a of Array.isArray(m.e) ? m.e.slice(0, 6) : []) {
    if (
      !Array.isArray(a) ||
      !int(a[0], 1, 1e9) ||
      typeof a[1] !== 'string' ||
      !Object.hasOwn(KIND, a[1]) ||
      !int(a[2], 0, ZONES.length - 1) ||
      !int(a[3], 1, 99)
    )
      continue;
    if (!num(a[5]) || !num(a[6]) || !int(a[8], 0, 9) || !Array.isArray(a[9]) || !num(a[10], 1e3) || !vec(a[11])) continue;
    const e = old.get(a[0]) || { id: a[0], p: V() };
    Object.assign(e, {
      k: a[1],
      z: a[2],
      lv: a[3],
      quest: !!a[4],
      T: a[5],
      t: a[6],
      st: a[7] === 'fight' ? 'fight' : 'run',
      n: a[8],
      grip: a[10],
      car: !!a[12],
      cl: clueOk(a[13]),
      c: int(a[14], 0, 255) ? a[14] : 0,
    });
    e.pts = a[9]
      .slice(0, 8)
      .filter(vec)
      .map((p) => V(...p));
    e.p.fromArray(a[11]);
    EV.push(e);
  }
  const seen = new Set();
  for (const a of Array.isArray(m.f) ? m.f.slice(0, foes.length) : []) {
    if (!Array.isArray(a) || a.length !== 12 || !a.every((x) => num(x, 1e9)) || !foes[a[0]] || !okFoe(a[1]) || !FST[a[1] & 15] || !vec(a.slice(4, 7)) || a[3] <= 0)
      continue;
    seen.add(a[0]);
    gotFoe(foes[a[0]], a);
  }
  for (const f of foes)
    if (!seen.has(f.fi) && f.st !== 'off' && !(f.st === 'doll' && f.hp <= 0)) {
      if (f.B) dollOff(f);
      f.st = 'off';
    }
  const c = evCar(),
    a = m.c;
  if (Array.isArray(a) && a.length === 7 && a.every((x) => num(x)) && int(a[0], 1, 1e9)) {
    if (c.ev !== a[0]) {
      callCar(a[0], { x: a[2], z: a[3] });
      c.b.setTranslation({ x: a[2], y: -0.035, z: a[3] }, true);
    }
    const t = c.b.translation();
    if (Math.hypot(t.x - a[2], t.z - a[3]) > 12 || t.y < -2) c.b.setTranslation({ x: a[2], y: -0.035, z: a[3] }, true);
    if (a[1] && !c.won) Object.assign(c, { alarm: 6, smoke: 12 });
    c.won = !!a[1];
    c.net = [a[2], a[3], a[4], clamp(a[5], -40, 40), clamp(a[6], -40, 40)];
  } else freeCar();
}
function gotFoe(f, [, sti, hp, max, x, y, z, yaw, vx, vz, ev, lv]) {
  const st = FST[sti & 15],
    fresh = f.st === 'off';
  if (fresh && hp <= 0) return; // 여기서는 이미 사라진 적
  if (fresh) {
    Object.assign(f, FRESH, { st: 'chase' });
    f.C.fill(0);
    f.p.set(x, y, z);
    f.y = y;
    f.yaw = yaw;
  }
  Object.assign(f, { hp: Math.max(0, hp), max, ev, lv, ty: yaw });
  const mv = f.mv;
  unpackFoe(f, sti);
  f.tp.set(x + vx * 0.1, y, z + vz * 0.1);
  if (holder(f)) {
    // 사슬에 묶인 적은 방장의 자리가 아니라 잡은 사람을 따라간다
    f.fell = true;
    return;
  }
  if (st === 'doll') {
    // 쓰러지는 순간에만 넘어뜨리고, 그 뒤는 이 화면의 물리에 맡긴다
    if (!f.fell && f.st !== 'getup') knock(f, V(vx * 1.2 + 0.01, 3, vz * 1.2));
    f.fell = true;
    return;
  }
  if (st !== 'getup') f.fell = false;
  f.v.set(clamp(vx, -30, 30), 0, clamp(vz, -30, 30));
  if (f.st === 'getup') return;
  if (f.st === 'doll') {
    if (st === 'getup') return;
    dollOff(f);
  }
  const s = st === 'getup' ? 'stun' : st;
  if (f.st !== s || f.mv !== mv) {
    f.st = s;
    f.t = 0;
    f.aimAt = null;
  }
}
export function fromHost(m, code = '') {
  if (!isObj(m)) return;
  switch (m.t) {
    case 's':
      gotState(m.id, m);
      break;
    case 'po':
      if (num(m.s, 1e12)) net.ping = clamp(Math.round(lerp(net.ping || performance.now() - m.s, performance.now() - m.s, 0.3)), 1, 5000);
      break;
    case 'w':
      if (num(m.ts, 1e12)) {
        if (m.ts <= net.wts && m.ts > net.wts - 5000) break; // 늦게 도착한 옛 소식
        net.wts = m.ts;
      }
      gotWorld(m);
      break;
    case 'bye':
      drop(m.id);
      break;
    case 'o':
      setOrb(m.i, m.p);
      break;
    case 'tag':
      gotTag(m);
      break;
    case 'ra':
      gotRaid(m);
      break;
    case 'ba':
      gotAct(m);
      break;
    case 'bg':
      gotGim(m);
      break;
    case 'bd':
      if (RAID.st === 'fight') kneel();
      break;
    case 'bp':
      if (RAID.st === 'fight') rage();
      break;
    case 'tagx':
      stopTag();
      break;
    case 'ev':
      if (
        ['new', 'more', 'end'].includes(m.w) &&
        typeof m.k === 'string' &&
        Object.hasOwn(KIND, m.k) &&
        int(m.z, 0, ZONES.length - 1) &&
        int(m.lv, 1, 99)
      )
        note(m.w, { k: m.k, z: m.z, lv: m.lv, quest: !!m.q, cl: clueOk(m.c) }, !!m.ok);
      break;
    case 'hurt':
      // 방장이 본 자리는 조금 늦다. 그새 닿지 않는 곳으로 벗어났으면 맞지 않는다
      if (num(m.d, 200) && vec(m.p) && !(num(m.r, 20) && Math.hypot(S.p.x - m.p[0], S.p.z - m.p[2]) > m.r + 0.4)) hurt(m.d, V(...m.p), { kb: num(m.k) ? clamp(m.k, 0, 20) : 0 });
      break;
    case 'sh':
      if (vec(m.p) && vec(m.v) && num(m.d, 200) && m.d > 0 && Math.hypot(...m.v) < 90 && Math.hypot(...m.v) > 1) shoot(V(...m.p), V(...m.v), +(m.k === 1), m.d);
      break;
    case 'mo': // 화염병
      if (vec(m.a) && vec(m.b) && num(m.T, 3) && m.T > 0.3 && num(m.d, 200) && m.d > 0) lob(V(...m.a), V(...m.b), m.T, 2.4, m.d);
      break;
    case 'fx':
      if (int(m.i, 0, foes.length - 1) && m.k === 'slam' && foes[m.i].st !== 'off') G.slamFx(foes[m.i]);
      break;
    case 'boom':
      if (vec(m.p)) boom(V(...m.p));
      break;
    case 'xp':
      if (num(m.x, 2000) && m.x > 0 && gain(m.x)) levelUp();
      if (int(m.y, 0, FOE.length - 1)) loot(forFoe(m.y));
      break;
    case 'stop':
      S.tug = 0;
      break;
    case 'rx':
      rideNo(m.i);
      break;
    case 'hx':
      if (S.hold && S.hold.p.i === m.i) {
        loose(S); // 다른 사람이 먼저 잡았거나 방장에게는 이미 없는 적이다
        msg('다른 사람이 먼저 잡았습니다');
      }
      break;
    case 'hi':
      if (!Array.isArray(m.orbs) || !int(m.id, 1, MAXP - 1)) return;
      if (!G.guest) save(); // 내 시간과 치안을 남겨 두고 방장의 것을 쓴다
      G.guest = true;
      net.id = m.id;
      net.live = G.live = true;
      net.code = code;
      busy(false);
      stat('방 코드 ' + code + '에 들어와 있습니다.');
      m.orbs.slice(0, orbs.length).forEach((p, i) => setOrb(i, p));
      net.wts = -1e9;
      if (!net.again) G.start(true);
      gotWorld(m.w);
      if (isObj(m.tag)) gotTag(m.tag);
      if (isObj(m.ra)) gotRaid(m.ra);
      if (net.again) {
        if (net.again.raid && isObj(m.ra)) G.tell({ t: 'rq', w: 'join', k: RAID.k }); // 싸우던 레이드로 돌아간다
        net.again = null;
        msg('방에 다시 연결됐습니다');
      }
      fastLane(code);
  }
}
Object.assign(net, { fromGuest, fromHost, world, lost }); // 점검용
// 순서를 기다리지 않는 통로를 하나 더 연다. 열리지 않으면 원래 통로만 쓴다
function fastLane(code) {
  const f = net.peer?.connect?.(PRE + code, { reliable: false, serialization: 'json', label: 'fast' });
  if (!f) return;
  const p = net.peer;
  f.on('open', () => net.peer === p && (net.fastUp = f));
  f.on('data', (m) => net.peer === p && net.up && LIVE.test(m?.t) && fromHost(m, code));
  const off = () => net.fastUp === f && (net.fastUp = null);
  f.on('close', off);
  f.on('error', off);
}
export function host() {
  if (!G.enter('multi')) return; // 함께 하기 칸의 캐릭터만 쓴다
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789',
    code = [...crypto.getRandomValues(new Uint32Array(6))].map((x) => A[x % A.length]).join('');
  stat('방을 만드는 중입니다…');
  openRoom(code);
}
function openRoom(code) {
  open(PRE + code, (p) => {
    if (net.live) return;
    net.host = net.live = G.live = true;
    net.code = code;
    busy(false);
    stat(`방 코드 ${code}. 친구에게 알려 주세요.`);
    if (net.again) {
      const q = net.again;
      net.again = null;
      msg('방장이 나가 이 방을 이어받았습니다');
      if (q.tag) startTag();
    } else {
      G.start(); // 술래잡기를 골랐으면 여기서 함께 시작한다
      msg('방 코드 ' + code);
    }
    p.on('connection', (c) => {
      if (c.label === 'fast') {
        // 이미 들어온 사람의 두 번째 통로. 새 참가자로 세지 않는다
        const id = [...net.conns].find(([, q]) => q.peer === c.peer)?.[0];
        if (!id) return c.close();
        c.on('open', () => net.conns.has(id) && net.fast.set(id, c));
        c.on('data', (m) => net.fast.get(id) === c && LIVE.test(m?.t) && fromGuest(id, m));
        c.on('close', () => net.fast.get(id) === c && net.fast.delete(id));
        c.on('error', () => {});
        return;
      }
      let id = 1;
      while (net.conns.has(id)) id++;
      if (id >= MAXP) {
        c.on('open', () => {
          c.send({ t: 'full' });
          setTimeout(() => c.close(), 800);
        });
        return;
      }
      net.conns.set(id, c);
      const gone = () => {
        if (net.conns.get(id) === c) {
          drop(id);
          toAll({ t: 'bye', id });
        }
      };
      const wait = setTimeout(() => {
        if (!c.open) {
          gone();
          c.close();
        }
      }, 15000);
      c.on('open', () => {
        clearTimeout(wait);
        send(c, { t: 'hi', id, orbs: orbList(), w: world(), tag: tagHi(), ra: raidHi() });
      });
      c.on('close', gone);
      c.on('error', gone);
      c.on('data', (m) => {
        if (net.conns.get(id) === c) fromGuest(id, m);
      });
    });
  });
}
export function join() {
  const code = $('code').value.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    stat('방 코드 6자리를 입력하세요.');
    $('code').focus();
    return;
  }
  if (!G.enter('multi')) return;
  stat('방에 들어가는 중입니다…');
  enterRoom(code);
}
function enterRoom(code) {
  open(null, (p) => {
    if (net.up) return;
    const c = (net.up = p.connect(PRE + code, { reliable: true, serialization: 'json' })),
      fail = (t) => {
        if (net.up !== c) return;
        if (net.live && !/가득/.test(t)) return lost();
        if (net.again) return retry(1500);
        leaveNet();
        stat(t);
      };
    net.timer = setTimeout(() => net.live || fail(NETERR), net.again ? 5000 : 15000);
    c.on('close', () => fail('방장과 연결이 끊겼습니다.'));
    c.on('error', () => fail(NETERR));
    c.on('data', (m) => {
      if (!m || net.up !== c) return;
      if (m.t === 'full') fail('방이 가득 찼습니다. 최대 5명입니다.');
      else fromHost(m, code);
    });
  });
}
$('mk').onclick = () => {
  initAudio();
  host();
};
$('jn').onclick = () => {
  initAudio();
  join();
};
$('code').onkeydown = (e) => {
  if (e.key === 'Enter') $('jn').click();
};
addEventListener('pagehide', () => net.peer?.destroy());
try {
  $('nick').value = localStorage.noeulNick || '';
} catch {}
$('nick').onchange = () => {
  try {
    localStorage.noeulNick = $('nick').value.trim();
  } catch {}
};
G.takeOrb = takeOrb;
