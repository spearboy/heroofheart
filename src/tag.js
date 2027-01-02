// 술래잡기: 무작위 구역 하나, 술래 한 명, 3분. 혼자면 봇 셋과 겨룬다. 방장이 판정한다
import * as THREE from 'three';
import { $, G, HH, PI, S, UP, V, cam, sin, wrap } from './core.js';
import { drawTie, tie } from './bind.js';
import { startReel } from './motion.js';
import { setView } from './game.js';
import { N, PITCH, SIDE, ZONES, zoneAt, zoneOf, wet } from './city.js';
import { MAXP, gotState, drop, net, num, r2 } from './net.js';
import { alarm, resetEvents } from './events.js';
import { scene } from './view.js';
import { burst, dust, ring } from './fx.js';
import { sfx } from './audio.js';
import { aim, releaseAll, ropeSound } from './moves.js';
import { busy } from './combat.js';
import { cast } from './rays.js';

export const TAG = { on: false, zone: 0, it: 0, t: 0, out: new Set(), head: 0, over: 0, lost: 0, wait: false, bots: [], eye: null, eyeT: 0, near: false, fp: false, cd: 0, prey: null };
export const LIMIT_T = 180;
const REACH = 4.2, // 손이 닿는 거리. 스윙 속도에서는 2.4m 가 스쳐 지나갔다
  LUNGE = 17, // 이 안에서 도망자를 보고 있으면 술래가 줄을 당기듯 덮친다
  SNARE = 24; // 술래의 사슬 잡기(F)가 닿는 거리
export const SNARE_CD = 3; // 사슬 잡기를 다시 쓰기까지 초
const HEAD = 5,
  nameOf = (id) => (id === net.id ? '나' : net.players.get(id)?.name || '플레이어');
let wall = null;
const isId = (i) => Number.isInteger(i) && i >= 0 && i < MAXP;
const ids = () => [net.id, ...net.players.keys()];
const own = S.p; // 관전할 때 도시가 보는 사람을 따라가도록 S.p 를 잠시 바꾼다(loop.js). 판정은 늘 내 몸으로 한다
const rig = (id) => (id === net.id ? G.me : net.players.get(id)?.R);
const pos = (id) => (id === net.id ? own : net.players.get(id)?.R.S.p);

/* 속박: 나간 사람 목록에서 그대로 만든다. 늦게 들어온 참가자에게도 똑같이 보인다 */
const ties = new Map();
function bindAll(dt) {
  for (const [id, b] of ties)
    if (!TAG.on || !TAG.out.has(id) || rig(id) !== b.R) {
      b.free();
      b.R.S.bound = null;
      ties.delete(id);
      if (id === net.id && !TAG.out.has(id)) wake();
    }
  if (!TAG.on) return;
  for (const id of TAG.out) {
    const R = rig(id);
    if (!R) continue;
    let b = ties.get(id);
    if (!b) {
      const k = rig(TAG.it) || R;
      ties.set(id, (b = Object.assign(tie(k.ci), { R, t: 0, air: !R.S.ground })));
      if (k !== R && (!k.S.hook.on || k.S.hook.zip) && k.S.p.distanceTo(R.S.p) < 40) startReel(k, { la: R.S.p.clone(), lh: 'R', lt: 9 }); // 술래 손에서 나온 줄
      if (id === net.id) sleep();
    }
    const s = R.S;
    s.bound = b;
    b.t += dt;
    if (b.air && s.ground) {
      b.air = false;
      const f = s.p.clone().setY(s.p.y - HH + 0.05);
      dust(f, 16, 4, 0.3);
      ring(f, UP, 2.2, 0.35, G.me.ch.col[4]);
      if (id === net.id) G.shake = Math.max(G.shake, 0.5);
      sfx('land', f);
    }
    if (R.root.visible) drawTie(R, b, b.t);
  }
}
function sleep() {
  releaseAll();
  Object.assign(S, { trick: null, wall: null, slam: false, glide: false, dash: 0, zip: 0, jcOn: false, jc: 0, boost: false });
  S.v.set(S.v.x * 0.25, Math.min(S.v.y, 1), S.v.z * 0.25);
  TAG.fp = cam.fp;
  TAG.near = false;
  setView(false);
  TAG.eye = net.id;
  TAG.eyeT = 2.6; // 묶이는 모습을 보여 준 뒤 관전으로 넘어간다
}
function wake() {
  TAG.eye = null;
  setView(TAG.fp);
}

/* 관전: 남은 도망자, 술래, 묶인 내 몸 순서로 돈다 */
const seats = () => [...ids().filter((i) => i !== TAG.it && i !== net.id && !TAG.out.has(i)), TAG.it, net.id];
export function lookNext(d) {
  const L = seats(),
    i = L.indexOf(TAG.eye);
  TAG.eye = L[i < 0 ? 0 : (i + d + L.length) % L.length];
  TAG.eyeT = 0;
  sfx('click');
}
export const lookNear = () => (TAG.near = !TAG.near);
// 지금 카메라가 따라갈 사람. 내가 뛰는 중이면 null
export const watched = () => (S.bound && S.mode === 'play' && TAG.eye !== net.id && rig(TAG.eye)) || null;
function spectate(dt) {
  if (!S.bound) return;
  // 보던 사람이 잡히거나 나가면 잠시 뒤 다음 사람으로. 내 몸은 직접 골랐을 때만 계속 본다
  if (!seats().includes(TAG.eye) && !(TAG.eyeT > 0)) TAG.eyeT = rig(TAG.eye) ? 2.2 : 0.01;
  if (TAG.eyeT > 0 && (TAG.eyeT -= dt) <= 0 && !TAG.over) {
    TAG.eye = seats()[0];
    TAG.eyeT = 0;
  }
}
export const seat = () => (TAG.eye === net.id ? ['묶인 내 모습', ''] : [nameOf(TAG.eye), TAG.eye === TAG.it ? '술래' : TAG.out.has(TAG.eye) ? '잡힘' : '도망자']);
const roads = (z) => {
  // 구역 안의 교차로
  const L = [];
  for (let i = 0; i < SIDE - 1; i++)
    for (let j = 0; j < SIDE - 1; j++) if ([0, 1, SIDE, SIDE + 1].every((d) => zoneOf[i * SIDE + j + d] === z) && !wet(i - N, j - N) && !wet(i - N + 1, j - N) && !wet(i - N, j - N + 1) && !wet(i - N + 1, j - N + 1)) L.push([i - N, j - N]);
  return L;
};
const cross = ([i, j]) => V((i + 0.5) * PITCH, HH, (j + 0.5) * PITCH);
function fence(z) {
  if (wall) {
    scene.remove(wall);
    wall.geometry.dispose();
  }
  const P = [],
    U = [];
  const quad = (x0, z0, x1, z1) => {
    P.push(x0, 0, z0, x1, 0, z1, x1, 70, z1, x0, 0, z0, x1, 70, z1, x0, 70, z0);
    U.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };
  for (let i = 0; i < SIDE; i++)
    for (let j = 0; j < SIDE; j++) {
      if (zoneOf[i * SIDE + j] !== z) continue;
      const x = (i - N) * PITCH,
        y = (j - N) * PITCH,
        h = PITCH / 2;
      if (i === SIDE - 1 || zoneOf[(i + 1) * SIDE + j] !== z) quad(x + h, y - h, x + h, y + h);
      if (i === 0 || zoneOf[(i - 1) * SIDE + j] !== z) quad(x - h, y - h, x - h, y + h);
      if (j === SIDE - 1 || zoneOf[i * SIDE + j + 1] !== z) quad(x - h, y + h, x + h, y + h);
      if (j === 0 || zoneOf[i * SIDE + j - 1] !== z) quad(x - h, y - h, x + h, y - h);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  wall = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 u;varying vec3 w;uniform float t;void main(){float g=step(.94,fract(w.y*.25-t*.4))+step(.95,fract((w.x+w.z)*.25));float a=(1.-u.y)*(.05+.22*g);gl_FragColor=vec4(vec3(.25,.75,1.)*a,a);}',
    }),
  );
  wall.frustumCulled = false;
  scene.add(wall);
}
export function stopTag() {
  if (!TAG.on) return;
  TAG.on = TAG.wait = false;
  TAG.over = 0;
  G.mode = 'city';
  if (net.host) G.tellAll({ t: 'tagx' });
  for (const b of TAG.bots) drop(b.id, true);
  TAG.bots = [];
  TAG.out.clear();
  bindAll(0);
  if (wall) wall.visible = false;
  $('tag').textContent = '';
}
// 방장이 한 판을 시작한다
export function startTag() {
  if (net.up) return;
  if (!net.live && !TAG.bots.length)
    for (let i = 1; i < 4; i++) TAG.bots.push({ id: i, c: (G.me.ci + i) % 5, n: ['로크', '이리스', '베인'][i - 1], p: V(), v: V(), yaw: 0, u: 0, from: null, to: null, h: 0, sp: 0 });
  // 넓은 구역만 뽑는다
  const [z, L] = ZONES.map((_, k) => [k, roads(k)]).sort((a, b) => b[1].length - a[1].length)[(Math.random() * 8) | 0];
  for (const b of TAG.bots) {
    b.from = b.to = L[(Math.random() * L.length) | 0];
    b.p.copy(cross(b.from));
    b.u = 1;
    feed(b);
  }
  const all = ids(),
    it = all[TAG.it0 === undefined ? (Math.random() * all.length) | 0 : (all.indexOf(TAG.it0) + 1) % all.length];
  TAG.it0 = it;
  apply({ zone: z, it, t: LIMIT_T, out: [], head: HEAD, fresh: 1 });
  send(1);
}
const pack = (fresh) => ({ t: 'tag', zone: TAG.zone, it: TAG.it, t2: +TAG.t.toFixed(1), out: [...TAG.out], head: +TAG.head.toFixed(1), over: +TAG.over.toFixed(1), win: TAG.win, fresh });
const send = (f) => G.tellAll?.(pack(f));
export const tagHi = () => (TAG.on ? pack(1) : null);
export function gotTag(m) {
  if (!Number.isInteger(m.zone) || !ZONES[m.zone] || !roads(m.zone).length || !isId(m.it) || !Array.isArray(m.out) || !num(m.t2, LIMIT_T)) return;
  apply({ zone: m.zone, it: m.it, t: Math.max(0, m.t2), out: m.out.slice(0, MAXP).filter(isId), head: num(m.head, HEAD) ? m.head : 0, over: num(m.over, 10) ? Math.max(0, m.over) : 0, win: m.win === 'it' ? 'it' : 'run', fresh: !!m.fresh });
}
function apply(m) {
  const was = new Set(TAG.out),
    over = TAG.over,
    on = TAG.on;
  Object.assign(TAG, { on: true, zone: m.zone, it: m.it, t: m.t, head: m.head, over: m.over || 0, win: m.win });
  TAG.out = new Set(m.out);
  if (S.bound && !TAG.out.has(net.id)) bindAll(0); // 새 판이 시작되면 풀려난다
  const fresh = m.fresh || !on || !wall || G.mode !== 'tag';
  if (!on) resetEvents(); // 도시의 사건과 적을 치운다
  G.mode = 'tag';
  if (fresh) {
    fence(m.zone);
    place(roads(m.zone));
    // 술래잡기는 스윙 모드만 쓴다
    Object.assign(S, { swing: true, fight: false, tug: 0, hookT: 0, atk: null, cast: null, down: 0, gasp: 0, sink: 0, hp: S.hpMax });
    S.hook.on = false;
    TAG.cd = 0;
    G.panel = null;
    alarm(m.it === net.id ? '내가 술래! 모두 잡으세요' : `술래: ${nameOf(m.it)}  3분 동안 도망치세요`, m.it === net.id ? 0xff5a3c : 0x7fe9ff);
  } else {
    for (const i of TAG.out) if (!was.has(i)) caught(i);
    if (TAG.over && !over) result();
  }
  wall.visible = true;
}
const place = (L) => {
  const p = cross(L[(Math.random() * L.length) | 0]);
  releaseAll();
  S.p.copy(p);
  S.prev.copy(p);
  S.v.set(0, 0, 0);
  S.ground = true;
};
function caught(i) {
  const p = pos(i);
  if (p) {
    ring(p, UP, 4, 0.6, 0xff5a3c);
    burst(p, 34, { c: 0xff7a4a, sp: 7, size: 0.14, life: 0.9, add: 1 });
  }
  alarm(i === net.id ? '잡혔습니다! 술래의 줄에 묶였습니다' : `${nameOf(i)} 잡힘`, 0xff5a3c);
  sfx('grab', p);
  sfx('alert');
}
const result = () => alarm(TAG.win === 'it' ? `술래 승리! ${nameOf(TAG.it)}` : `도망자 승리! ${ids().filter((i) => i !== TAG.it && !TAG.out.has(i)).map(nameOf).join(', ')}`, 0xffd76a);

/* 봇: 도로를 따라 줄을 갈아타며 움직인다 */
const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
function botStep(b, dt) {
  const it = b.id === TAG.it,
    foes = ids().filter((i) => (it ? i !== TAG.it && !TAG.out.has(i) : i === TAG.it)),
    goal = foes.map(pos).filter(Boolean).sort((p, q) => p.distanceTo(b.p) - q.distanceTo(b.p))[0];
  if (TAG.out.has(b.id) || TAG.over || (it && TAG.head > 0)) {
    b.v.set(0, b.p.y > HH + 0.01 ? b.v.y - 24 * dt : 0, 0);
    b.p.y = Math.max(HH, b.p.y + b.v.y * dt);
    b.a = null;
    return;
  }
  const d = goal ? goal.distanceTo(b.p) : 1e9;
  if (b.u >= 1) {
    b.last = b.from;
    b.from = b.to;
    const opt = DIRS.map(([x, y]) => [b.from[0] + x, b.from[1] + y]).filter(([i, j]) => roadIn(i, j));
    const score = (q) => {
      const c = cross(q),
        s = goal ? Math.hypot(c.x - goal.x, c.z - goal.z) : 0;
      return (it ? s : -s) + Math.random() * 26 + (b.last && q[0] === b.last[0] && q[1] === b.last[1] ? 18 : 0);
    };
    b.to = opt.map((q) => [score(q), q]).sort((p, q) => p[0] - q[0])[0]?.[1] || b.from;
    b.u = 0;
    b.side = Math.random() < 0.5 ? 1 : -1;
    b.sw = d < 90 || Math.random() < 0.7;
  }
  const A = cross(b.from),
    B = cross(b.to),
    max = it ? 20 : 14.5;
  b.sp += ((d < 60 ? max : max * 0.8) - b.sp) * Math.min(1, dt * 1.2);
  b.u = Math.min(1, b.u + (b.sp * dt) / PITCH);
  const old = b.p.clone(),
    arc = b.sw ? 13 - 7 * sin(b.u * PI) : 0;
  _t.lerpVectors(A, B, b.u);
  // 옥상으로 피한 사람도 따라 올라간다. 봇은 길 위로만 다녀서 그냥 두면 옥상이 안전지대가 된다
  _t.y = HH + arc + (it && goal && d < 80 ? Math.max(0, goal.y - 12) : 0);
  // 술래는 가까우면 직접 덮친다
  if (it && goal && d < LUNGE && cast(b.p, _u.copy(goal).sub(b.p).normalize(), d) >= d - 0.5) {
    b.p.addScaledVector(_u, Math.min(d, 25 * dt));
  } else {
    const l = _t.distanceTo(b.p),
      k = Math.min(1, (Math.max(b.sp * 1.7, 8) * dt) / (l || 1));
    b.p.lerp(_t, k);
  }
  b.v.copy(b.p).sub(old).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 40);
  if (Math.hypot(b.v.x, b.v.z) > 1) b.yaw += wrap(Math.atan2(b.v.x, b.v.z) - b.yaw) * Math.min(1, dt * 8);
  b.a = b.sw && b.u > 0.08 && b.u < 0.9 ? V().lerpVectors(A, B, 0.75).add(_u.set((B.z - A.z) / PITCH, 0, (B.x - A.x) / PITCH).multiplyScalar(8 * b.side)).setY(34) : null;
}
const _t = V(),
  _u = V();
const roadIn = (i, j) => {
  const a = i + N,
    b = j + N;
  return a >= 0 && b >= 0 && a < SIDE - 1 && b < SIDE - 1 && [0, 1, SIDE, SIDE + 1].every((d) => zoneOf[a * SIDE + b + d] === TAG.zone);
};
const feed = (b) => gotState(b.id, { n: b.n, c: b.c, p: r2(b.p), v: r2(b.v), y: +wrap(b.yaw).toFixed(2), g: +(b.p.y < HH + 0.15), r: b.a ? r2(b.a) : 0, q: 0, h: b.side > 0 ? 'L' : 'R', k: 0, kt: 0, l: 0, lp: 0, lv: 1, hp: 1 });

const WAIT = '술래잡기: 다른 참가자를 기다리는 중입니다';
// 잡았는지는 술래의 화면에서 정한다. 닿은 것이 보이면 잡히므로 지연 때문에 억울한 일이 없다
function lunge(dt) {
  if (!chase()) return;
  const [, q] = nearest(true);
  if (!q || seen(q, LUNGE) < 0.6) return;
  S.v.lerp(_u.multiplyScalar(Math.max(24, Math.min(S.v.length(), 34))), 1 - Math.exp(-5 * dt));
  if (S.ground) S.v.y = Math.max(S.v.y, 5); // 땅에서는 뛰어올라 덮친다
}
export const tagger = () => TAG.on && TAG.it === net.id;
const chase = () => tagger() && !(TAG.head > 0) && !TAG.over && !TAG.wait;
// far 안에 가리는 것 없이 보이면 보는 방향과 얼마나 맞는지(-1~1), 아니면 -2. 방향은 _u 에 남긴다
function seen(q, far) {
  const d = _u.copy(q).sub(S.p).length();
  return d < far && cast(S.p, _u.divideScalar(d || 1), d) >= d - 0.8 ? _u.dot(aim()) : -2;
}
/* 사슬 잡기(F): 손이 닿지 않는 거리의 도망자를 사슬로 묶는다. 줄을 타는 중에는 빈손으로 던진다 */
export function snareAt() {
  let best = 0.85, // 보는 방향에서 약 30도까지
    id = null;
  if (chase())
    for (const i of net.players.keys()) {
      const c = TAG.out.has(i) ? -2 : seen(pos(i), SNARE);
      if (c > best) (best = c), (id = i);
    }
  return id;
}
export function snare() {
  const h = S.hook;
  if (!chase() || TAG.cd > 0 || busy() || S.sink > 0 || (h.on && !h.zip)) return;
  TAG.prey = snareAt();
  TAG.cd = SNARE_CD;
  S.rope2.on = false;
  S.trick = S.queue = null;
  Object.assign(h, { on: true, zip: false, done: false, t: 0, hand: S.rope.on && S.rope.hand === 'R' ? 'L' : 'R', L: 1, min: 1, car: null, foe: null });
  const a = aim();
  h.a.copy(S.p).addScaledVector(a, cast(S.p, a, SNARE));
  h.a.y = Math.max(0.1, h.a.y);
  S.hookT = 0.5;
  S.hookN = (S.hookN || 0) + 1;
  S.face = cam.yaw;
  ropeSound();
}
function snareStep(dt) {
  TAG.cd = Math.max(0, TAG.cd - dt);
  const h = S.hook,
    q = TAG.prey !== null && pos(TAG.prey);
  if (!q || !h.on || h.zip || !chase()) return (TAG.prey = null);
  h.a.copy(q).y += 0.3; // 사슬 끝이 도망자를 따라간다
  S.face = Math.atan2(q.x - S.p.x, q.z - S.p.z);
  if (h.done || h.t < 0.15) return;
  h.done = true;
  if (seen(q, SNARE + 4) < -1) return (TAG.prey = null); // 그 사이 벽 뒤로 숨거나 벗어났다
  net.up ? G.tell({ t: 'tc', i: TAG.prey }) : claim(net.id, TAG.prey);
  S.hookT = 0.35;
  G.shake = Math.max(G.shake, 0.25);
  sfx('grab');
}
// 가장 가까운 상대: 술래에게는 도망자, 도망자에게는 술래
function nearest(it) {
  let d = 1e9,
    q = null;
  for (const i of ids()) {
    if (i === net.id || (it ? TAG.out.has(i) : i !== TAG.it)) continue;
    const l = pos(i)?.distanceTo(own);
    if (l < d) (d = l), (q = pos(i));
  }
  return [d, q];
}
const told = new Set();
let touchT = 0;
function touch(dt) {
  if (TAG.it !== net.id || TAG.head > 0 || (touchT -= dt) > 0) return;
  for (const i of ids())
    if (i !== TAG.it && !TAG.out.has(i) && pos(i)?.distanceTo(own) < REACH) {
      G.tell({ t: 'tc', i });
      touchT = 0.15;
    }
}
// 방장: 말이 되는 거리일 때만 받아들인다
export function claim(id, i) {
  if (!TAG.on || TAG.it !== id || TAG.head > 0 || TAG.over || i === id || !ids().includes(i) || TAG.out.has(i)) return;
  if (pos(i)?.distanceTo(pos(id)) < SNARE + 12) told.add(i);
}
let sendT = 0,
  feedT = 0;
export function updateTag(dt) {
  if (!TAG.on || (S.mode !== 'play' && !net.live)) return; // 혼자 할 때 메뉴를 열면 멈춘다
  wall.material.uniforms.t.value = G.clock;
  if (S.mode !== 'play' && !net.live) return; // 혼자면 메뉴에서 멈춘다
  const seen = S.p;
  S.p = own; // 관전 중에는 S.p 가 보는 사람의 자리다(loop.js). 구역 벽은 내 몸에만 친다: 보던 사람의 자리를 되밀었다
  // 구역 밖으로 나가지 못하게 부드럽게 되민다
  if (zoneAt(S.p.x, S.p.z) === TAG.zone || S.sink > 0) TAG.lost = 0;
  else {
    const ox = zoneAt(S.prev.x, S.p.z) === TAG.zone,
      oz = zoneAt(S.p.x, S.prev.z) === TAG.zone,
      was = zoneAt(S.prev.x, S.prev.z) === TAG.zone;
    if (ox) {
      S.p.x = S.prev.x;
      S.v.x *= -0.6;
    } else if (oz) {
      S.p.z = S.prev.z;
      S.v.z *= -0.6;
    } else if (was) {
      S.p.copy(S.prev);
      S.v.multiplyScalar(-0.6);
    } else if ((TAG.lost += dt) > 0.15) {
      // R 키나 바다에서 돌아온 경우: 구역에서 가장 가까운 교차로로
      place(
        roads(TAG.zone)
          .sort((a, b) => cross(a).distanceTo(S.p) - cross(b).distanceTo(S.p))
          .slice(0, 1),
      );
      TAG.lost = 0;
    }
    if (!(TAG.hit > 0)) {
      TAG.hit = 0.4;
      ring(S.p, _u.set(S.v.x || 0.01, 0, S.v.z).normalize().clone(), 3, 0.4, 0x7fd0ff);
      sfx('flip');
    }
  }
  S.p = seen;
  TAG.hit = Math.max(0, (TAG.hit || 0) - dt);
  if (TAG.it === net.id && TAG.head > 0) S.v.x = S.v.z = 0;
  lunge(dt);
  snareStep(dt);
  if (!net.up) {
    if (ids().length < 2) {
      TAG.wait = true;
      TAG.out.clear(); // 혼자 남으면 묶인 채로 기다리지 않는다
      bindAll(dt);
      if ($('tag').textContent !== WAIT) $('tag').textContent = WAIT;
      return;
    }
    if (TAG.wait) {
      TAG.wait = false;
      return startTag();
    }
    for (const b of TAG.bots) botStep(b, dt);
    if ((feedT -= dt) <= 0) {
      feedT = 0.05;
      TAG.bots.forEach(feed);
    }
    if (!ids().includes(TAG.it)) return startTag(); // 술래가 나감
    if (TAG.over > 0) {
      if ((TAG.over -= dt) <= 0) startTag();
    } else {
      if (TAG.head > 0) TAG.head -= dt;
      else TAG.t -= dt;
      const p = pos(TAG.it),
        far = TAG.it !== net.id && !TAG.bots.some((b) => b.id === TAG.it); // 술래가 다른 컴퓨터면 그 화면의 판정을 받는다
      let ch = false;
      if (TAG.head <= 0)
        for (const i of ids())
          if (i !== TAG.it && !TAG.out.has(i) && (told.has(i) || (!far && pos(i)?.distanceTo(p) < REACH))) {
            TAG.out.add(i);
            caught(i);
            ch = true;
          }
      told.clear();
      const left = ids().filter((i) => i !== TAG.it && !TAG.out.has(i));
      if (!left.length || TAG.t <= 0) {
        TAG.win = left.length ? 'run' : 'it';
        TAG.over = 8;
        result();
        ch = true;
      }
      if (ch) send(0);
    }
    if ((sendT -= dt) <= 0) {
      sendT = 0.5;
      send(0);
    }
  } else if (!TAG.over) {
    TAG.head > 0 ? (TAG.head -= dt) : (TAG.t = Math.max(0, TAG.t - dt));
    touch(dt);
  }
  bindAll(dt);
  spectate(dt);
  const s = Math.max(0, Math.ceil(TAG.t)),
    left = ids().filter((i) => i !== TAG.it && !TAG.out.has(i)).length,
    [d] = S.bound ? [1e9] : nearest(TAG.it === net.id),
    t = `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}  ${ZONES[TAG.zone].ko}\n${TAG.it === net.id ? '내가 술래' : '술래 ' + nameOf(TAG.it)}   남은 도망자 ${left}명${d < 1e4 ? `\n${TAG.it === net.id ? '가까운 도망자' : '술래와의 거리'} ${d | 0}m` : ''}${TAG.head > 0 ? `\n${Math.ceil(TAG.head)}초 뒤 추격 시작` : ''}`;
  if ($('tag').textContent !== t) $('tag').textContent = t;
}
export const tagColor = (id) => (!TAG.on ? null : id === TAG.it ? '#ff4a3a' : TAG.out.has(id) ? '#8a8490' : '#7fe9ff');
