// 레이드: 모집, 등장 연출, 빌런의 판단과 공격, 도시 파괴, 보상.
// 방장이 진행하고 모두에게 알린다. 공격은 각자 화면에서 예고를 보고, 맞았는지는 자기 몸만 스스로 판정한다
import * as THREE from 'three';
import { $, CALM, G, HH, PI, S, UP, V, cam, clamp, cos, damp, lerp, sin, wrap } from './core.js';
import { BASES, N, PITCH, ZONES, canvasTex, near, shore, snowU } from './city.js';
import { cast, floorBelow } from './rays.js';
import { propList } from './props.js';
import { scene } from './view.js';
import { LINE } from './story.js';
import { dismiss, next, peek, play, prep, stopTale, talk } from './tale.js';
import { SCENE, duel, farewell } from './scenes.js';
import { BOSS, bossRig, elFx } from './boss.js';
import { alarm, law, levelUp, resetEvents } from './events.js';
import { alive, clearFoes, foes, spawnFoe } from './foes.js';
import { busy, hurt, number } from './combat.js';
import { forBoss, loot } from './craft.js';
import { K, bend, dust, emit, fire, flash, line, mark, ring, rv, slash, smokeUp, star, surface } from './fx.js';
import { glass, shock } from './impact.js';
import { gain, me, save } from './stats.js';
import { net } from './net.js';
import { clearCars } from './cars.js';
import { sfx } from './audio.js';
import { releaseAll } from './moves.js';
import { lettering } from './letters.js';
import { raidResult } from './hud.js';
import { M, MARK, closeGim, focus, gimPins, gotGim, guard, hidden, openGim, partHit, snap, stain, stepGim, still, tally, tookGim } from './gimmick.js';
export * as gimmick from './gimmick.js'; // 점검용

export const EVID = 999999; // 빌런이 부른 부하의 사건 번호
export const LIVES = 3; // 참가자 모두 합쳐서 이만큼 쓰러지면 실패
const MAXN = 5,
  LOBBY = 120,
  INTRO = 6.2,
  FALL = 2.9; // 등장 연출에서 땅에 닿는 순간
export const RAID = { st: 'off', k: 0, lv: 1, by: 0, who: new Set(), z: 0, p: V(), t: 0, h: 0, wreck: 0, falls: 0, ok: false }; // h 는 싸우기 전에 사람의 몸으로 마주 서서 말하는 초. 그동안 t 는 -h 에서 0 으로 간다
export const B = { big: true, fi: -1, r: { type: 3 }, st: 'off', p: V(), v: V(), tp: V(), yaw: 0, ty: 0, hp: 0, max: 1, rad: 2, tall: 6, ph: 1, down: 0, poise: 0, cool: 0, tgt: null, tgtT: 0, seq: 0, turn: 0, end: V(), fly: V() }; // end 쓰러진 사람의 자리, fly 그 가슴에서 날아가는 조각의 자리
export const mine = () => RAID.who.has(net.id);
const nameOf = (i) => (i === net.id ? '나' : net.players.get(i)?.name || '참가자');
export const body = (i) => (i === net.id ? S : net.players.get(i)?.R.S);
const heroOf = (i) => (i === net.id ? G.me?.ci : net.players.get(i)?.R.ci) ?? 0;
const members = () => [...RAID.who].map(body).filter(Boolean);
export const up = (h) => h && !(h.down > 0) && !(h.gasp > 0) && !(h.sink > 0) && h.hp > 0;
const col = () => BOSS[RAID.k].c;
export const raidLv = (k) => {
  const L = [me().lv, ...[...net.players.values()].map((q) => q.lv || 1)];
  return Math.max(BOSS[k].lv, Math.round(L.reduce((a, b) => a + b, 0) / L.length));
};

/* ───── 모집 ───── */
export const ask = (w, k = RAID.k) => (net.up ? G.tell({ t: 'rq', w, k }) : request(net.id, w, k));
export function request(id, w, k) {
  if (net.up || G.mode === 'tag' || !Number.isInteger(k) || !BOSS[k]) return;
  if (w === 'open' || w === 'now') {
    if (RAID.st !== 'off') return id === net.id && alarm('이미 진행 중인 레이드가 있습니다', 0xffa23a);
    const p = body(id)?.p;
    if (!p) return;
    const b = BASES.reduce((a, q) => (Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? q : a));
    Object.assign(RAID, { st: 'lobby', k, by: id, who: new Set([id]), z: b.zone, t: 0, h: 0, wreck: 0, falls: 0, lv: raidLv(k) });
    RAID.p.copy(plaza(b));
    if (w === 'now' || !net.live) return begin();
    share();
  } else if (w === 'join') {
    if (!/lobby|intro|fight/.test(RAID.st) || RAID.who.has(id) || RAID.who.size >= MAXN) return;
    RAID.who.add(id);
    if (RAID.st === 'fight') {
      // 늦게 온 사람만큼 빌런도 버틴다
      const m = maxHp();
      B.hp *= m / B.max;
      B.max = m;
    }
    if (RAID.st === 'lobby' && RAID.who.size === Math.min(MAXN, 1 + net.players.size)) return begin();
    share();
  } else if (w === 'leave') {
    RAID.who.delete(id);
    if (!RAID.who.size || (RAID.st === 'lobby' && id === RAID.by)) return stopRaid();
    share();
  } else if (w === 'go' && RAID.st === 'lobby' && id === RAID.by) begin();
}
// 기지에서 한 블록 떨어진 넓은 교차로
function plaza(b) {
  const at = (x) => clamp(Math.floor(x / PITCH) + 0.5, 1.5 - N, N - 1.5) * PITCH,
    c = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, j]) => V(at(b.x + 1 + i * PITCH), 0, at(b.z + 1 + j * PITCH)));
  return c.sort((p, q) => Math.abs(Math.hypot(p.x - b.x, p.z - b.z) - 50) - Math.abs(Math.hypot(q.x - b.x, q.z - b.z) - 50))[0];
}
// 레벨에 맞는 영웅이 쉬지 않고 때리면 2분쯤, 피하면서 싸우면 3~4분 걸리는 체력
const maxHp = () => Math.round(400 * (15 + (RAID.lv - 1) * 1.15) * BOSS[RAID.k].hp * (1 + 0.75 * (RAID.who.size - 1)));
function begin() {
  resetEvents(true);
  RAID.lv = raidLv(RAID.k);
  RAID.h = +Math.max(...[...RAID.who].map((i) => speech(heroOf(i)).h)).toFixed(2);
  RAID.t = -RAID.h - (mine() ? LOAD : 1.5); // 방장이 참가하지 않았으면 배우가 왔는지 모르니 짧게만 기다린다
  RAID.st = 'intro';
  RAID.falls = 0;
  fellAt.clear();
  B.seq = 0;
  enter();
  share();
}
const pack = () => ({ t: 'ra', st: RAID.st, k: RAID.k, lv: RAID.lv, by: RAID.by, who: [...RAID.who], z: RAID.z, p: [RAID.p.x, RAID.p.z], t2: +RAID.t.toFixed(2), h: RAID.h, wreck: +RAID.wreck.toFixed(1), f: RAID.falls, ok: +RAID.ok, sd: +(B.side || 0).toFixed(3), hp: Math.ceil(B.hp), max: B.max, gm: RAID.st === 'fight' ? snap() : 0 });
const share = () => G.tellAll?.(pack());
export const raidHi = () => (RAID.st === 'off' ? null : pack());
const num = (x, m = 1e9) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= m,
  int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
export function gotRaid(m) {
  if (!['off', 'lobby', 'intro', 'fight', 'end'].includes(m?.st) || !int(m.k, 0, BOSS.length - 1) || !int(m.lv, 1, 99) || !int(m.by, 0, 4) || !int(m.z, 0, ZONES.length - 1)) return;
  if (!Array.isArray(m.who) || !Array.isArray(m.p) || m.p.length !== 2 || !m.p.every((x) => num(x, 1e4)) || !num(m.t2, 1e5) || !num(m.wreck, 200) || !int(m.f, 0, LIVES)) return;
  const was = RAID.st,
    old = RAID.who;
  if (m.st === 'off') return was !== 'off' && clearRaid();
  Object.assign(RAID, { k: m.k, lv: m.lv, by: m.by, who: new Set(m.who.slice(0, MAXN).filter((i) => int(i, 0, 4))), z: m.z, t: Math.max(m.st === 'intro' ? -35 : 0, m.t2), h: num(m.h, 30) ? Math.max(0, m.h) : 0, wreck: m.wreck });
  if (m.f > RAID.falls && was === 'fight' && m.st === 'fight') fellMsg(m.f, m.fi);
  RAID.falls = was === 'fight' && m.st === 'fight' ? Math.max(RAID.falls, m.f) : m.f;
  RAID.p.set(m.p[0], 0, m.p[1]);
  RAID.st = m.st;
  if (num(m.hp) && num(m.max) && m.max > 0) Object.assign(B, { hp: Math.max(0, m.hp), max: m.max });
  if (m.st === 'lobby' && (was !== 'lobby' || old.size !== RAID.who.size)) invite();
  if (m.st === 'intro' && was !== 'intro') enter();
  if (m.st === 'fight' && was !== 'fight') {
    if (was !== 'intro') enter(); // 싸우는 중인 방에 들어왔다
    fight();
  }
  if (m.st === 'fight' && m.gm) gotGim(m.gm);
  if (m.st === 'end' && was !== 'end' && was !== 'off') {
    const own = m.ok && num(m.sd, 10); // 쓰러지는 자리(p)와 찍는 쪽(sd)은 방장의 것을 쓴다. sd 를 안 보내는 예전 판의 방장이면 저마다 고른다
    if (own) B.p.copy(RAID.p);
    finale(!!m.ok, own ? m.sd : undefined);
  }
}
const invite = () => {
  if (RAID.who.has(net.id)) return;
  alarm(`${nameOf(RAID.by)} 님이 레이드를 모집합니다: ${BOSS[RAID.k].ko}`, col());
  sfx('alert');
};

/* ───── 등장 ───── */
let rig = null,
  rigK = -1,
  wait = null;
// 평타가 겨눌 자리(combat.js 의 lunge): 치는 손발의 높이 h 에서 간부 몸(다리나 옷자락) 가운데 p 에 가장 가까운 점. 거인이라 몸 가운데를 겨누면 주먹이 다리 사이 허공에 멎는다.
// 처음 맞을 때 땅에서 0.3~1.8m 에 있는 메시 꼭짓점을 골라 두고(셋에 하나), 달려드는 동안 프레임마다 그것들만 지금 자세로 다시 잰다(한 번에 0.1~0.4밀리초)
let skin = null,
  slack = 0;
const _hv = V();
B.edge = (p, h, out) => {
  if (!rig || p.y < B.p.y || p.y - B.p.y > 1.7) return null; // 뛰어올라 몸통을 칠 때는 예전처럼 몸 가운데를 본다
  rig.root.updateMatrixWorld(true);
  const at = (m, i) => m.getVertexPosition(i, _hv).applyMatrix4(m.matrixWorld).sub(B.p);
  // 같은 간부라도 레이드를 다시 열면 몸을 새로 만든다
  if (skin?.rig !== rig) {
    skin = { rig, m: [], i: [] };
    rig.root.traverse((m) => {
      if (!m.isSkinnedMesh || !m.visible) return;
      for (let i = 0, n = m.geometry.attributes.position.count; i < n; i += 3) if (at(m, i).y > 0.3 && _hv.y < 1.8) skin.m.push(m), skin.i.push(i);
    });
  }
  let best = 1e9;
  for (let k = 0; k < skin.i.length; k++) {
    const { x, y, z } = at(skin.m[k], skin.i[k]);
    if (Math.abs(y - h) > 0.18 || x * x + z * z > B.rad * B.rad * 0.72) continue; // 길게 뻗은 팔이나 무기 끝은 몸이 아니다: 그것을 겨누면 몸에서 멀리 선다
    const d = (B.p.x + x - p.x) ** 2 + (B.p.z + z - p.z) ** 2;
    if (d < best) (best = d), out.set(B.p.x + x, B.p.y, B.p.z + z);
  }
  return best < 1e9 ? out : null;
};
const need = (k) => {
  if (rigK === k) return;
  rig?.dispose();
  rig = null;
  rigK = k;
  wait = bossRig(k).then((r) => {
    if (rigK !== k) return r?.dispose();
    rig = r;
  });
};
export const ready = () => wait; // 점검용
function enter() {
  const q = BOSS[RAID.k];
  need(RAID.k);
  clearDuo(); // 지난 레이드의 배우
  acts.length = burns.length = 0;
  Object.assign(B, { st: 'off', rad: q.rad, tall: q.tall, yaw: 0, ph: 1, down: 0, act: null, at: 9, w: 1, air: null, cool: 2, tgt: null, bossT: 0, death: 0, landed: false, gate: false, roar: false, said: 0, cut: 0, hold: 0, pow: 0, mid: 0, calm: 0, surge: 0, fall: 0, duo: 0, dry: 0, man: null, swap: 0, won: '', loot: null, tale: null, crit: 1.3, odd: 0, heir: 0, q: [] });
  B.p.copy(RAID.p);
  B.tp.copy(B.p);
  B.v.set(0, 0, 0);
  if (!net.up) B.hp = B.max = maxHp();
  B.poise = B.max * 0.2;
  G.doomC = q.c;
  openGim();
  clearCars(B.p, 62);
  B.in = false;
}
// 내 영웅을 길 위에 세우고 a 쪽을 보게 한다
function stand(x, z, a) {
  releaseAll();
  S.p.set(x, HH, z);
  S.prev.copy(S.p);
  S.v.set(0, 0, 0);
  Object.assign(S, { ground: true, down: 0, gasp: 0, sink: 0, atk: null, cast: null, tug: 0, hookT: 0 });
  S.hook.on = false;
  S.yaw = cam.yaw = a;
}
// 참가자는 교차로 네 갈래 길에 모인다. 싸움 도중에 참가한 사람도 이때 옮겨진다
function join() {
  if (G.tale) return stopTale(); // 이야기 장면이 도는 프레임에는 S.p 가 무대 자리로 바뀌어 있어(loop.js) 옮겨도 제자리였다. 장면을 끄고 다음 프레임에 옮긴다
  B.in = true;
  const i = [...RAID.who].sort().indexOf(net.id),
    a = (i % 4) * (PI / 2);
  stand(RAID.p.x + sin(a) * 25 + (i > 3 ? 3 : 0), RAID.p.z + cos(a) * 25, a + PI);
  Object.assign(S, { swing: false, fight: true, hp: S.hpMax, heat: 0, hot: 0 });
  B.side = a;
  B.show = speech(G.me?.ci ?? 0);
  B.cut = RAID.st === 'intro' && RAID.t < SAY ? cutAt() : 0; // 내 화면의 연출이 끝나는 때. 늦게 온 사람에게는 연출이 없다
  // 대면과 마지막 말에 나올 두 배우를 화면이 어두운 동안 부른다
  SCENE.duel = [meet()];
  prep('duel').catch(() => {});
  cam.pitch = 0.1;
  G.dark = 1;
  G.closePanel?.();
  if (RAID.st === 'intro' && !RAID.h) alarm('경고: 거대한 생체 반응이 다가옵니다', 0xff4a3a);
}
function intro(dt) {
  const q = BOSS[RAID.k],
    t = RAID.t,
    p = RAID.p;
  if (t < 0) return; // 아직 사람의 몸으로 말하는 동안이다
  if (B.man && t > CINE && t < FALL) change(t, p, q, dt);
  if (t < FALL) {
    if (Math.random() < dt * 5) G.shake = Math.max(G.shake, 0.25 + t * 0.12);
    if (!B.siren || G.clock > B.siren) {
      B.siren = G.clock + 9;
      sfx('twohorn');
    }
    tele(0, p.x, 0.16, p.z, 0, q.rad * 4 + 3, 0, t / FALL, q.c);
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * PI * 2,
        r = 2 + Math.random() * 11;
      emit(_a.set(p.x + sin(a) * r, 0.2, p.z + cos(a) * r), _b.set(-sin(a) * 3, 3 + t * 5, -cos(a) * 3), { c: i ? q.c : 0xffffff, size: 0.2, life: 1.2, add: 1, drag: 0.6, a: 0.9 });
    }
    if (q.way === 'fall' && t > 2.2) {
      B.p.y = lerp(120, 0, ((t - 2.2) / (FALL - 2.2)) ** 2);
      fire(_a.copy(B.p).setY(B.p.y + 3), 6, 3, 2, 8);
      smokeUp(_a, 2, 0x2a2228, 2);
    } else if (q.way === 'rise') B.p.y = -q.tall - 1;
  } else if (!B.landed) {
    B.landed = true;
    B.p.copy(p);
    pound(p, 12, 1.8);
    for (let i = 0; i < 3; i++) setTimeout(() => ring(_c.copy(p).setY(0.3), UP, 16 + i * 14, 1.1 + i * 0.3, i ? q.c : 0xffffff), i * 140);
    for (let i = 0; i < 8; i++) elFx(q.el, _a.set(p.x + sin(i * 0.785) * 4, 0.4, p.z + cos(i * 0.785) * 4), 1.5);
    for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) smash(_a.set(p.x + i * 6, 0, p.z + j * 6), 12, 2);
    flash(_a.copy(p).setY(3), q.c, 6);
    star(_a, 5, q.c, 0.3);
    surface(K.column, p, { size: 2.6, x: V(0, 26, 0), c: q.c, life: 1.5 });
    surface(K.field, p, { size: 15, c: q.c, life: 4.5, ex: 0.3 });
    mark(p, 9, q.c, UP, 9);
    bend(_a, 30, 1.6, 0.9);
    sfx('bigboom', p, 1.6);
    sfx('collapse', p, 1.2);
    G.shake = 1.5;
    const d = S.p.distanceTo(p);
    if (d < 34 && !S.wall) {
      S.v.addScaledVector(_a.copy(S.p).sub(p).setY(0).normalize(), 9);
      S.dash = 0.25;
    }
  }
  if (q.way === 'rise' && t >= FALL - 0.35) {
    B.p.y = lerp(-q.tall - 1, 0, clamp((t - FALL + 0.35) / 0.7, 0, 1) ** 0.6);
    if (t < FALL + 0.5) elFx(q.el, _a.copy(p).setY(0.4), 1.2);
  }
  if (q.way === 'portal' && t > (B.man ? 1.9 : 1.1) && !B.gate) {
    B.gate = true;
    surface(K.field, p, { size: 8, c: q.c, life: 3, ex: 2.4 });
    surface(K.shell, _a.copy(p).setY(q.tall * 0.55), { size: q.tall * 0.75, c: q.c, life: 2.2 });
    surface(K.column, p, { size: 3, x: V(0, 40, 0), c: q.c, life: 2.4 });
  }
  if (q.way === 'portal' && t > (B.man ? 1.9 : 1.2) && t < FALL + 0.4)
    for (let i = 0; i < 6; i++) {
      const a = t * 9 + i * 1.05;
      emit(_a.set(p.x + sin(a) * 5, 0.5 + i * 1.3, p.z + cos(a) * 5), _b.set(cos(a) * 8, 1, -sin(a) * 8), { c: i % 2 ? q.c : 0x1a0a24, size: 0.7, life: 0.8, drag: 1.5, add: i % 2, a: 0.9 });
    }
  if (t > ROAR && !B.roar) {
    B.roar = true;
    Object.assign(B, { act: 'roar', at: 0, w: 0.45 });
    setTimeout(() => {
      sfx('roar', p, 2);
      ring(_c.copy(p).setY(q.tall * 0.8), UP, 30, 1, q.c);
      bend(_c, 26, 1.2, 0.8);
      G.shake = Math.max(G.shake, 0.9);
    }, 420);
  }
  banner(t > 3.2);
  // 빌런이 떨어지는 동안 시선이 저절로 향한다. 연출이 끝나 조작 화면으로 돌아올 때도 빌런을 보고 있다
  if (mine() && t > 1.6) {
    const y = Math.atan2(p.x - S.p.x, p.z - S.p.z),
      k = 1 - Math.exp(-5 * dt);
    cam.yaw += wrap(y - cam.yaw) * k;
    if (t > FALL + 0.6 && !S.wish.lengthSq()) S.yaw += wrap(y - S.yaw) * k; // 충격에 밀려 돌아선 영웅도 다시 빌런을 마주 본다
    cam.pitch = lerp(cam.pitch, t < FALL ? -0.32 : -0.06, k);
  }
}
/* ───── 등장 연출: 화면마다 따로 돈다 ─────
   방장의 진행은 그대로다(INTRO 초에 싸움이 시작된다). 카메라만 빌런의 첫마디와 영웅의 대답이 끝날 때까지 이어 가고,
   싸움이 시작된 뒤에는 아무 키나 누르거나 빌런이 공격을 시작하면 조작 화면으로 돌아온다 */
const LOAD = 3, // 사람 모습의 배우를 읽는 것을 기다리는 가장 긴 초. 이 안에 못 오면 대면 없이 거인으로 나온다
  GRIP = 0.9, // 대면의 끝에 조각을 꺼내 가슴에 대기까지. 레이드의 시계가 0 일 때 닿는다
  CINE = 1.2, // 연출 카메라가 시작되는 때
  ROAR = 3.75, // 일어서며 포효하는 때
  SAY = 4.6, // 대면이 없었을 때 첫마디가 시작되는 때. 대면이 있었으면 여기서 조작 화면으로 돌아온다
  OUT = 0.5, // 조작 화면으로 돌아오는 데 걸리는 초
  ease = (x) => (x = clamp(x, 0, 1)) * x * (3 - 2 * x),
  read = (s, a, b) => clamp(0.8 + s.length * 0.085, a, b),
  DOF = [0, 0, 0],
  RIM = [V(), V(), 0.9],
  EYE = V(),
  HEAD = V(),
  _p = V(),
  _l = V(),
  _r = new THREE.Quaternion(),
  dof = (f, k, w) => ((DOF[0] = f), (DOF[1] = k), (DOF[2] = w), (G.dof = DOF));
// 간부마다 다른 첫마디 장면: [몸짓, 카메라 거리와 높이(키의 배수), 옆으로 비낀 각, 화면 기울임, 화각, 몸짓 끝에 터지는 힘]
const SHOW = [
  ['point', 0.95, 0.12, 0.4, 0, 40, 1], // 볼가: 발치에서 올려다본 닻
  ['gather', 0.9, 0.25, -0.3, 0.05, 34, 0.6], // 모르텐: 굽힌 얼굴 아래 앞에서 모자챙 밑을 올려다본다(옆이나 얼굴 높이에서는 모자가 얼굴을 가린다)
  ['stomp', 1.1, 0.1, -0.35, 0, 42, 1.5], // 바르곤: 땅을 구르는 발 앞
  ['open', 1.05, 0.45, 0, 0, 36, 0.7], // 벨라도르: 정면에서 받는 무대 인사
  ['smash', 1.25, 0.55, 0.4, 0, 42, 1.5], // 그라흐: 내려찍는 두 주먹 앞(발치에서는 젖힌 가슴이 머리를 가린다)
  ['raise', 1, 0.4, 0.3, 0, 36, 1], // 로젤린: 두 팔을 들면 가시가 솟는다
  ['stab', 0.8, 0.35, 0.6, -0.16, 38, 0.8], // 아자르: 기운 화면에 비껴 선 칼(두건 속 얼굴이 보일 만큼만 비낀다)
  ['judge', 1.1, 0.22, 0, 0, 36, 1.3], // 카이론: 정면 아래에서 보는 판결
  ['gather', 1, 0.7, -0.4, 0, 34, 0.8], // 오르비아: 떠 있는 눈높이
  ['open', 1.08, 0.2, 0, 0, 38, 1.4], // 네크로스: 가슴의 심장을 열어 보인다
];
/* 폭주 컷과 처치 연출. 때는 모든 화면에서 같고(대사 길이로만 정해진다) 카메라만 화면마다 따로 돈다 */
const HALF = 2.5, // 폭주 컷의 길이
  KO = 1, // 마지막 일격의 느린 화면이 지나고 무너지기 시작하는 때
  DROP = 1.5, // 거인의 몸이 무너지는 데 걸리는 초
  WORD = 0.8, // 마지막 말의 장면이 시작되고 입을 떼기까지
  REST = 3.5, // 장면이 끝난 뒤 결과를 보는 시간
  words = () => [LINE[RAID.k].end].flat().map((s) => [s, read(s, 2.6, 6)]), // 마지막 말의 마디와 읽는 초
  last = () => words().reduce((a, [, s]) => a + s, 0),
  fallAt = () => KO + DROP, // 거인의 몸이 무너진 때
  talkAt = () => fallAt() + 0.6, // 그 자리에 남은 사람을 보기 시작하는 때
  flyAt = () => talkAt() + WORD + last(), // 말을 마치고 조각이 날아오르는 때
  see = () => ((s) => s && [s, read(s, 2.6, 4)])(LINE[RAID.k].see), // 그것을 본 영웅의 혼잣말
  endAt = () => flyAt() + (see() ? 1.5 + see()[1] : 1.7);
// 간부마다 다른 최후: [무너지는 방식, 그 직전의 몸짓]. sink 제 속성 속으로 가라앉는다, burst 안에서부터 터진다, fold 한 점으로 오그라든다
const FALLS = [
  ['sink'], // 볼가: 무릎 꿇은 채 제 밀물 속으로 가라앉는다
  ['fold', 'gather'], // 모르텐: 제 독 안개 속으로 오그라든다
  ['burst', 'open'], // 바르곤: 열어젖힌 가슴의 용광로가 터진다
  ['burst', 'raise'], // 벨라도르: 실에 매달린 두 팔이 들렸다가 실이 끊긴다
  ['burst', 'roar'], // 그라흐: 포효한 채 얼어붙어 깨진다
  ['sink'], // 로젤린: 시든 덩굴처럼 땅으로 돌아간다
  ['sink'], // 아자르: 모래로 흩어져 내린다
  ['burst', 'judge'], // 카이론: 마지막 판결을 내리려 든 손에 제 벼락이 떨어진다
  ['fold', 'gather'], // 오르비아: 제 중력에 한 점으로 무너진다
  ['fold', 'open'], // 네크로스: 가슴을 연 채 심장이 멎는다
];
// 그 영웅이 듣는 첫마디와 대답, 읽는 초, 모두 끝나는 때
function speech(ci) {
  const { in: any, to, re } = LINE[RAID.k],
    a = to[ci] || any,
    b = re[ci],
    T = read(a, 2.6, 6),
    U = read(b, 2.2, 4);
  return { a, b, T, U, end: SAY + T + 0.2 + U, h: T + U + 1 + GRIP };
}
const cutAt = () => (RAID.h ? SAY : B.show.end + 0.3),
  alone = () => !net.up && RAID.who.size < 2;
/* ───── 사람의 몸으로 마주 서는 두 장면: 싸우기 전의 대면과 쓰러진 뒤의 마지막 말 ─────
   이야기 장면의 장치(tale.js)가 레이드의 시계를 따라 튼다. 배우 둘은 대면 때 불러 레이드가 치워질 때까지 쓰고, 제때 오지 않으면 기다리지 않고 거인의 몸과 자막으로 잇는다(dry) */
// 대면. 남보다 말이 짧으면 남는 초를 말의 앞과 뒤로 나눈다: 조각은 모두 같은 때에 쓴다
function meet() {
  const { a, b, T, U, h } = B.show,
    t = 0.5 + Math.max(0, RAID.h - h) / 2;
  return duel(RAID.k, G.me?.ci ?? 0, RAID.p, B.side, RAID.k % 2 ? -1 : 1, [[t, a, T], [t + T + 0.25, b, U]], RAID.h, BOSS[RAID.k].c);
}
// 마지막 말. 카메라는 찻길이 넓게 남은 쪽에 선다
function bye() {
  const s = see(),
    a = B.side,
    deep = (k) => Math.max(midOff(B.end.x + cos(a) * k), midOff(B.end.z - sin(a) * k));
  let t = WORD;
  return farewell(RAID.k, G.me.ci, B.end, a, deep(4) < deep(-4) ? -1 : 1, words().map(([x, d]) => [(t += d) - d, x, d]), WORD + last(), s && [WORD + last() + 1.1, ...s], B.fly);
}
// 장면 동안 곁에 선 동료의 몸은 감춘다: 싸우던 자리에 그대로 서 있어서 두 배우와 겹친다
const veil = (p) => {
  for (const { R } of net.players.values()) {
    R.root.visible = !(p && R.S.p.distanceTo(p) < 9);
    R.scarf.visible = R.root.visible && !!R.ch.ribbon;
  }
};
const duoOn = () => mine() && S.mode === 'play' && !B.dry && (RAID.st === 'intro' ? RAID.h > 0 && RAID.t < CINE : RAID.st === 'end' && RAID.ok && RAID.t > talkAt() && RAID.t < B.cut);
function duo() {
  const end = RAID.st === 'end',
    at = end ? B.end : RAID.p;
  if (!G.tale) {
    if (end) {
      // 장면이 끝나면 쓰러진 간부 앞에 그대로 서 있다. 함께 이겼으면 부채꼴로 나눠 선다
      const a = B.side + ([...RAID.who].sort().indexOf(net.id) - (RAID.who.size - 1) / 2) * 0.55;
      stand(at.x + sin(a) * 1.95, at.z + cos(a) * 1.95, a + PI);
      if (!(S.hp > 0)) S.hp = S.hpMax;
      clearCars(at, 30);
    }
    SCENE.duel = [end ? bye() : meet()];
    play('duel', null, { here: at.clone().setY(HH), clock: end ? () => RAID.t - talkAt() : () => RAID.t + RAID.h, hint: end || alone() ? undefined : '' });
    Object.assign(B, { duo: 1, duoT: RAID.t });
  }
  veil(at);
  const c = peek().cast,
    m = c?.get(RAID.k + 10);
  if (m?.man && c.get(G.me.ci)) {
    B.man = m.boss;
    // 배우가 다 왔다. 함께 할 때는 다른 화면도 배우를 부를 틈을 1초 준다
    if (!end && !net.up && RAID.t < -RAID.h && (alone() || RAID.t > 1 - RAID.h - LOAD)) (RAID.t = -RAID.h), share();
  } else if (c || RAID.t > Math.max(B.duoT + 1.5, end ? 0 : (net.up ? 1.5 : 0) - RAID.h)) dry();
}
function dry() {
  const t = RAID.t,
    { a, b, T, U } = B.show;
  let at = t;
  B.dry = 1;
  if (RAID.st === 'end') B.q = [...words().map(([x, d]) => [(at += d) - d, RAID.k + 10, x, d]), ...(see() ? [[flyAt() + 1.1, G.me.ci, ...see()]] : [])];
  else if (net.up) B.q = [[t, RAID.k + 10, a, T], [t + T + 0.2, G.me.ci, b, U]];
  else (RAID.h = RAID.t = 0), share();
  hush();
}
function hush() {
  B.duo = 0;
  stopTale();
  veil();
  if (RAID.st === 'intro') {
    B.cut = cutAt();
    if (RAID.h && RAID.t >= CINE) return void (B.man && (B.man.root.visible = true)); // 사람의 몸은 레이드의 카메라 앞에서 사라진다
  }
  G.dark = 1;
}
function clearDuo() {
  if (B.duo) hush();
  if (B.man) B.man.root.visible = false; // 장면이 끝나고 레이드의 카메라 앞에서 사라지던 중일 수도 있다
  B.man = null;
  dismiss('duel');
}
// 조각을 가슴에 댄 사람의 몸이 사라진다: 제 속성 속으로 가라앉거나, 빛기둥을 타고 솟구치거나, 구체에 삼켜진다
function change(t, p, q, dt) {
  const m = B.man.root,
    sink = q.way === 'rise',
    fall = q.way === 'fall',
    u = clamp((t - (fall ? 1.4 : 1.5)) / (sink ? 1 : fall ? 0.8 : 0.6), 0, 1),
    a = Math.random() * PI * 2;
  if (!(m.visible &&= u < 1)) return;
  m.position.y = sink ? -2.3 * u * u : fall ? 1.2 * ease(u * 2.2) + 70 * Math.max(0, (u - 0.45) / 0.55) ** 3 : 0; // 몸이 먼저 떠올랐다가 쏘아 올려진다
  if (!B.swap) {
    B.swap = 1;
    if (sink) surface(K.field, _a.copy(p).setY(0.05), { size: 4, c: q.c, life: 1.8, ex: 0.3 });
    else if (fall) surface(K.column, p, { size: 1.3, x: V(0, 70, 0), c: q.c, life: 1.1 });
    else surface(K.shell, _a.copy(p).setY(1.1), { size: 1.9, c: q.c, life: 1.1 });
    ring(_a.copy(p).setY(0.2), UP, 5, 0.6, q.c);
    sfx(sink ? 'rubble' : 'warn', p, 1.1);
  }
  const y = Math.max(0, m.position.y);
  flash(_a.copy(p).setY(y + 0.8), q.c, 0.8 + (sink ? 0.5 : 2) * u);
  for (let i = 0; i < 3; i++) emit(_a.set(p.x + sin(a + i * 2) * 0.9, y + 0.15, p.z + cos(a + i * 2) * 0.9), _b.set(-sin(a + i * 2) * 1.5, 2 + u * 9, -cos(a + i * 2) * 1.5), { c: i ? q.c : 0xffffff, size: 0.14 + y * 0.02, life: 0.7, add: 1, drag: 0.6, a: 0.9 });
  if (sink && Math.random() < dt * 9) elFx(q.el, _a, 0.3);
}
// 빌런의 첫마디와 몸짓, 내 영웅의 대답. 싸움이 시작된 뒤까지 이어진다. 늦게 온 사람은 듣지 않는다
function lines() {
  const t = RAID.t,
    q = BOSS[RAID.k];
  if (B.pow && B.act && B.at >= B.w) {
    // 몸짓이 끝나는 순간 제 속성의 힘이 발 앞에서 터진다. 가까운 화면에서 얼굴을 덮지 않게 화면의 빈 쪽으로 비켜서
    const sk = SHOW[RAID.k][3],
      a = B.side + sk + (Math.sign(sk) || 1) * 0.9;
    _a.set(B.p.x + sin(a) * (q.rad + 2.6), 0, B.p.z + cos(a) * (q.rad + 2.6));
    if (/stomp|smash/.test(B.act)) pound(_a, 5, B.pow * 0.7);
    elFx(q.el, _a.setY(0.5), B.pow);
    ring(_a, UP, 8 * B.pow, 0.6, q.c);
    G.shake = Math.max(G.shake, 0.3 * B.pow);
    B.pow = 0;
  }
  if (RAID.h || B.said > 1 || t < SAY) return; // 사람의 몸으로 벌써 말했다
  const s = speech(G.me?.ci ?? 0);
  if (!B.said) {
    if ((B.said = mine() && t < SAY + 1 ? 1 : 2) > 1) return;
    voice(RAID.k + 10, s.a, s.T);
    const [act, , , , , , pow] = SHOW[RAID.k];
    Object.assign(B, { act, at: -0.5, w: clamp(s.T - 1.5, 1.2, 2.6), pow });
  } else if (t > SAY + s.T + 0.2) {
    B.said = 2;
    voice(G.me.ci, s.b, s.U);
  }
}
// 싸우다 시작하는 컷(폭주, 처치)의 기준 방향: 간부가 선 찻길을 따라 내 영웅에 가까운 쪽(교차로에서는 네 갈래 가운데). 처치 컷은 방장이 고른 것을 모두가 쓴다(finale).
// 영웅 쪽을 그대로 쓰면 길 건너편에 섰을 때 카메라가 벽 앞 인도에 놓여 상가 차양 천이나 가로수가 화면을 덮었다
const midOff = (v) => Math.abs(v - Math.round(v / PITCH) * PITCH); // 구역 가운데에서 떨어진 거리. 17 밖이 찻길
function roadSide() {
  const a0 = Math.atan2(S.p.x - B.p.x, S.p.z - B.p.z),
    [x, z] = [midOff(B.p.x), midOff(B.p.z)],
    q = x > 17 && z > 17 ? PI / 2 : PI,
    o = q < PI || x > z ? 0 : PI / 2, // 남북 길(x 가 크다)은 0 과 π, 동서 길은 ±π/2
    a = o + Math.round((a0 - o) / q) * q,
    // 가로수는 인도 끝에 서지만 잎이 찻길 위로 나온다: 간부 바로 옆, 카메라가 설 쪽에 있으면 가까운 화면에서 얼굴을 덮었다. 그때는 길의 반대쪽에서 잡는다
    leafy = (a) => [...propList()].some((o) => o.fixed && o.t.key === 'tree' && (o.home.x - B.p.x) * sin(a) + (o.home.z - B.p.z) * cos(a) > 0.3 && Math.hypot(o.home.x - B.p.x, o.home.z - B.p.z) < 5.5);
  return leafy(a) && !leafy(a + PI) ? a + PI : a;
}
const across = () => (Math.abs(sin(B.side || 0)) > 0.5 ? 'z' : 'x'); // 연출의 기준 방향(B.side)과 직각인 축
function cine(c, dt) {
  const q = BOSS[RAID.k],
    t = RAID.t,
    s = B.show,
    [, far, high, skew, roll, fov] = SHOW[RAID.k],
    P = RAID.st === 'intro' ? RAID.p : B.p,
    dir = RAID.k % 2 ? -1 : 1,
    out = ease((t - B.cut) / OUT), // 0 연출, 1 조작 화면
    // 0 등장, 1 첫마디, 2 대답(대면이 없었을 때만), 3 폭주, 4 마지막 일격, 5 최후
    shot = RAID.st === 'end' ? (t < KO ? 4 : 5) : B.mid ? 3 : RAID.h || t < SAY ? 0 : t < SAY + s.T + 0.2 ? 1 : 2,
    // 싸우던 자리는 길가일 수 있다: 간부에게서 카메라 자리까지 막힌 것이 있으면 그 앞까지만 물러난다
    open = (a, d, y) => Math.min(d, Math.max(d * 0.45, cast(_a.set(P.x, y, P.z), _b.set(sin(a), 0, cos(a)), d + 0.6) - 0.6)),
    // 찻길로 당길 때는 길의 옆으로만(간부가 보는 쪽과 직각) 민다: 가까운 축으로 밀면 모퉁이에서 컷 도중에 미는 쪽이 바뀌어 카메라가 튀었다
    lat = across(),
    // 가까운 화면: 비낀 각 a, 거리 d, 눈높이 y 인 자리에서 머리를 잡는다. 뒤에서 윤곽 빛이 몸을 떼어 낸다
    tight = (a, d, y, fv, sk, rl, hold = 0.6) => {
      c.position.set(P.x + sin(a) * d, y, P.z + cos(a) * d);
      if (shot > 2) road(c.position, 19, lat); // 싸우다 시작한 컷: 비껴 선 카메라가 인도(차양 밑, 가로수와 가로등 뒤)에 놓이면 찻길 가운데 띠로 당긴다
      if (rig) rig.J.head.getWorldPosition(_l);
      else _l.set(P.x, q.tall * 0.88, P.z);
      _l.y -= Math.tan((fv * PI) / 360) * d * 0.3; // 목을 화면 가운데보다 조금 위에 둔다: 얼굴과 가슴이 함께 든다
      if (B.shot !== shot) EYE.copy(HEAD.copy(_l));
      c.lookAt(EYE.lerp(_l.lerp(HEAD, hold), 1 - Math.exp((-3 / hold) * dt))); // 몸짓은 화면 안에서 보이게 머리를 조금만 따라간다(hold 가 클수록 덜, 느리게)
      c.rotateY(-Math.sign(sk) * 0.1); // 비껴 선 쪽을 비운다. 왼쪽 아래에는 이름이 뜬다
      c.rotateZ(rl);
      c.fov = fv;
      dof(c.position.distanceTo(EYE), 0.011, q.rad * 1.6);
      flash(_a.copy(c.position).lerp(EYE, 0.4).setY(EYE.y + 1), 0xffe8d8, 1.2); // 얼굴과 가슴을 살리는 약한 빛
      RIM[0].set(P.x - sin(a - 0.6 * dir) * 9, q.tall + 6, P.z - cos(a - 0.6 * dir) * 9);
      RIM[1].copy(EYE);
      G.rimAt = RIM;
    },
    // 넓은 화면: 몸 전체를 올려다본다. 찻길 안에, 차 지붕과 사람 머리보다 높이 서서 가로등, 가로수, 서 있는 차가 앞을 가리지 않게 한다. a 에서 k 만큼 비껴 선다
    wide = (a, k, d, fv, y = 2.6) => {
      // 간부가 길가에 섰으면 한쪽 대각선은 건물에 막혀 카메라가 바짝 붙는다(같은 장면이 화면마다 가깝고 멀었다). 컷이 바뀔 때 트인 쪽을 고른다
      // 둘 다 트였으면(네거리 모퉁이) 찻길 안쪽에 서는 쪽을 고른다: 모퉁이 인도를 가로질러 보면 신호등, 가로등이 간부 앞에 끼었다
      const fit = (s, e = open(a + s * k, d, y)) => e + 0.1 * Math.max(midOff(P.x + sin(a + s * k) * e), midOff(P.z + cos(a + s * k) * e));
      if (B.shot !== shot) B.lean = fit(-1) > fit(1) ? -1 : 1;
      a += k * B.lean;
      d = open(a, d, y);
      road(c.position.set(P.x + sin(a) * d, y, P.z + cos(a) * d), 19, lat); // 찻길 가운데 띠에 선다: 인도 끝에 서면 가로등, 신호등의 기둥이 렌즈 바로 앞을 가렸다
      flash(_a.set(P.x + sin(a - 0.5) * d * 0.55, q.tall * 0.95, P.z + cos(a - 0.5) * d * 0.55), 0xfff0e0, 2.2); // 밤에도 몸이 보이게 앞에서 비춘다
      c.lookAt(P.x, q.tall * 0.48, P.z);
      c.fov = fv;
      dof(Math.hypot(c.position.x - P.x, c.position.z - P.z), 0.006, q.tall);
    };
  _p.copy(c.position);
  _r.copy(c.quaternion);
  G.rimAt = null;
  if (!shot) {
    // 등장: 찻길 안에서 낮게 돌며 올려다본다(더 크게 돌면 가로수에 묻힌다). 솟는 간부는 가까이에서 물러나며 키를 보여 주고, 떨어지는 간부는 하늘에서부터 따라간다.
    // 대면이 있었으면 사람의 몸이 사라지는 것을 곁에서 본 다음(w 0) 거인이 설 만큼 물러난다(w 1)
    const u = (t - CINE) / (SAY - CINE),
      w = B.man ? ease((t - 1.9) / 0.9) : 1,
      a = B.side + dir * (u - 0.45) * 0.55,
      d = lerp(4.4, q.tall * (q.way === 'rise' ? 1.7 + 0.55 * ease((t - FALL + 0.3) / 1.3) : 2.2 - 0.3 * u), w),
      y = lerp(1.2, q.tall * (t < FALL ? 0.42 : 0.6), w),
      up = t < 2.2 && B.man ? B.man.root.position.y + 1.1 : B.p.y * 0.85;
    B.look = damp(B.look, t < FALL && q.way === 'fall' ? clamp(up, y, 60) : y, 14, dt);
    c.position.set(P.x + sin(a) * d, (q.way === 'portal' ? 1.3 : 0.7) + u * q.tall * 0.24, P.z + cos(a) * d);
    if (t > FALL) flash(_a.set(P.x + sin(a + 0.5 * dir) * d * 0.55, q.tall * 0.95, P.z + cos(a + 0.5 * dir) * d * 0.55), 0xfff0e0, 2.2);
    c.lookAt(P.x, B.look, P.z);
    c.fov = t > FALL ? 48 - 5 * Math.exp((FALL - t) * 2.5) : 48; // 땅에 닿는 순간 훅 당겼다가 풀린다
    if (t > FALL + 0.6) dof(d, 0.006, q.tall);
    else G.dof = null;
  } else if (shot === 1) {
    // 첫마디: 간부의 성격대로 잡은 가까운 화면. 말하는 동안 아주 천천히 다가간다
    const u = clamp((t - SAY) / s.T, 0, 1);
    tight(B.side + skew * (1 - 0.15 * u), q.tall * far * (1 - 0.1 * u), Math.max(0.45, q.tall * high), fov, skew, roll);
  } else if (shot === 2) {
    // 대답: 영웅의 어깨 너머로 거대한 간부를 올려다본다. 말을 떼면 초점이 영웅에게서 간부에게로 넘어간다
    const u = clamp((t - SAY - s.T - 0.2) / s.U, 0, 1),
      dx = B.p.x - S.p.x,
      dz = B.p.z - S.p.z,
      l = Math.hypot(dx, dz) || 1,
      fx = dx / l,
      fz = dz / l,
      k = ease((u - 0.15) / 0.3);
    _l.set(S.p.x, S.p.y + 0.45, S.p.z);
    c.position.set(-fx * 3.4 + fz * 1.15 * dir, -0.1, -fz * 3.4 - fx * 1.15 * dir).multiplyScalar(1 + 0.1 * u); // 긴 렌즈로 멀리서 당겨 간부가 크게 다가온다
    const back = c.position.length();
    c.position.multiplyScalar(Math.max(0.5, cast(_l, _a.copy(c.position).divideScalar(back), back + 0.3) - 0.3) / back).add(_l); // 벽에 묻히지 않게
    c.lookAt(B.p.x - fz * l * 0.06 * dir, q.tall * 0.5, B.p.z + fx * l * 0.06 * dir);
    c.fov = 25;
    dof(lerp(back, l + back, k), 0.009, lerp(0.9, q.rad * 2, k));
    flash(_a.set(B.p.x - fx * q.rad * 2.4, q.tall, B.p.z - fz * q.rad * 2.4), 0xfff0e0, 2 * k); // 초점과 함께 간부의 앞이 밝아진다
  } else if (shot === 3) {
    // 폭주: 첫마디와 반대쪽 낮은 자리에서 포효하는 얼굴로 밀고 들어간다
    const u = ease(((t - B.mid) / HALF) * 1.5),
      sk = -(skew || 0.45 * dir) * 1.1,
      y = Math.max(0.45, q.tall * Math.min(high, 0.3));
    tight(B.side + sk, open(B.side + sk, q.tall * far * (0.95 - 0.15 * u), y), y, fov + 2, sk, -roll, 0.2); // 포효로 젖혀지는 머리를 놓치지 않게 바짝 따라간다
  } else if (shot === 4) {
    // 마지막 일격: 조작 화면에서 곧바로 간부 앞으로 빨려 들어가 젖혀지는 몸을 올려다본다
    wide(B.side, 0.35, q.tall * 1.5, 44 - 4 * ease(t / KO));
    const w = 1 - ease(t / 0.3);
    c.position.lerp(_p, w);
    c.quaternion.slerp(_r, w);
  } else {
    // 최후: 반대쪽으로 물러나 무너지는 몸 전체를 본다
    wide(B.side, 0.5, q.tall * (1.55 + 0.3 * clamp((t - KO) / (DROP + 0.9), 0, 1)), 42);
  }
  B.shot = shot;
  if (out > 0) {
    c.position.lerp(_p, out);
    c.quaternion.slerp(_r, out);
    c.fov = lerp(c.fov, 62, out);
    DOF[1] *= 1 - out;
  }
}
cine.clear = true; // 카메라 앞을 지나는 행인을 그리지 않는다(people.js 의 draw)
// on 연출 카메라, bars 위아래 검은 띠. 조작 화면으로 섞여 돌아오는 동안에는 띠가 먼저 걷힌다
function setCine(on, bars = on) {
  if (!!B.bars !== bars) document.body.classList.toggle('cine', (B.bars = bars));
  if ((G.cine === cine) === on) return;
  if (on) {
    B.fp = cam.fp; // 1인칭이어도 어깨 너머 화면에는 영웅의 몸이 보여야 한다
    cam.fp = false;
    B.look = B.man ? 1.2 : 12;
    B.shot = -1;
    G.cine = cine;
  } else {
    if (B.fp) cam.fp = true;
    G.cine = G.dof = G.rimAt = null;
  }
}
// 싸움이 시작된 뒤에는 무엇이든 누르면 곧바로 조작 화면으로 돌아온다
// 폭주 컷과 처치 연출은 한창 두드리는 중에 시작되므로 처음 잠깐은 받지 않는다
// 대면과 마지막 말은 이야기 장면처럼 Enter 로만 넘긴다: 싸우며 두드리던 키에 말이 사라지지 않게.
// 대면은 혼자일 때만 넘긴다: 남은 말을 건너뛰고 조각을 쓰는 순간으로 간다. 혼자면 시계를 옮기고, 함께면 마지막 말은 제 화면에서만 걷는다
const skip = (e) => {
  const t = RAID.t;
  if (RAID.st !== 'fight' && !/^(Enter|NumpadEnter|Escape)$/.test(e.code)) return;
  if (RAID.st === 'intro') {
    const r = B.duo && alone() && t > 1 - RAID.h && t < -GRIP && peek();
    if (!r?.acts) return;
    r.sp = null;
    talk(null, '');
    RAID.t = 0.01 - GRIP;
    share();
  } else if (B.cut > t && (RAID.st === 'fight' ? t > B.mid + 1.2 : RAID.st === 'end' && t > talkAt() + 0.6)) RAID.st === 'end' && alone() ? ((RAID.t = B.cut), share()) : (B.cut = t);
};
addEventListener('keydown', (e) => e.repeat || skip(e));
addEventListener('mousedown', skip);
function banner(on) {
  const q = BOSS[RAID.k],
    e = $('enter');
  if (on && e.dataset.k !== String(RAID.k)) {
    e.dataset.k = RAID.k;
    e.children[0].textContent = q.sub;
    e.children[1].innerHTML = lettering(q.ko);
    e.style.setProperty('--b', '#' + q.c.toString(16).padStart(6, '0'));
  }
  if (B.ban !== on) e.classList.toggle('on', (B.ban = on));
}
function fight() {
  RAID.st = 'fight';
  B.st = 'on';
  B.p.y = 0;
  B.roar = B.gate = false;
  banner(false);
  if (net.up) return;
  // 대면이 없었으면 첫마디와 대답이 끝날 때까지 빌런은 서서 말한다. 그 전에 맞으면 곧바로 덤빈다 (takeHit)
  const h = members().sort((a, b) => a.p.distanceTo(B.p) - b.p.distanceTo(B.p))[0];
  if (h) B.yaw = Math.atan2(h.p.x - B.p.x, h.p.z - B.p.z);
  B.hold = RAID.h ? 0 : Math.max(0, ...[...RAID.who].map((i) => speech(heroOf(i)).end)) + 0.5;
  share();
}

/* ───── 바닥 예고 ───── */
const TN = 26,
  teles = [];
let teleN = 0;
export function initRaid() {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2);
  for (let i = 0; i < TN; i++) {
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -6,
        polygonOffsetUnits: -6,
        uniforms: { k: { value: 0 }, u: { value: 0 }, c: { value: new THREE.Color() }, arc: { value: 1 }, t: { value: 0 }, w: { value: 1 }, g: { value: 0 }, sn: snowU },
        vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        /* k 0 원, 1 직선(위에서 아래로 차오름), 2 부채꼴. 꽉 찬 붉은 판이 아니라 또렷한 테두리 선과 옅은 안쪽으로 그린다:
           남은 시간은 가운데(직선은 시작점)에서 번져 나가는 물결의 앞선으로 보이고, 앞선이 테두리에 닿으면 터진다. 끝이 가까우면 테두리가 떨린다.
           물결은 앞선 바로 뒤만 짙고 지나간 자리는 바닥이 비친다. 안쪽은 어두운 색이라 여러 장이 겹쳐도 길이 빨갛게 타지 않고, 선만 밝다. 선 굵기는 멀어도 한 화소 밑으로 내려가지 않는다 */
        fragmentShader: `varying vec2 q;uniform float k,u,arc,t,w,g,sn;uniform vec3 c;
void main(){float d,s,px=min(.1,.032/w);
if(k<.5||k>1.5){float r=length(q);d=1.-r;s=r;if(k>1.5)d=min(d,(arc-abs(atan(q.x,-q.y)))*r);}
else{d=min(1.-abs(q.x),(1.-abs(q.y))*arc);s=q.y*-.5+.5;}
float fw=fwidth(d),fs=fwidth(s)+1e-4;if(d<0.)discard; // 기울기는 버리기 전에 잰다
float th=max(px,fw*1.2),e=1.-smoothstep(th,th*2.2+fw,d),rim=1.-smoothstep(0.,.42,d),on=step(u,1.),
fl=on*(1.-smoothstep(u-fs*1.5,u,s)),l=on*(1.-smoothstep(fs*1.2,fs*3.,abs(s-u)))*step(.02,u),hot=on*smoothstep(.72,1.,u),fr=fl*exp((s-u)*5.);
float a=max(e*.92,on*(.03+.1*sn+rim*rim*(.1+.18*sn+.1*hot)+fl*.05+fr*(.17+.2*sn)+l*.6)); // 터진 뒤(u>1)에는 테두리만 남는다. 눈 덮인 흰 길(sn)에서는 밝은 선이 묻히므로 선은 짙게, 안쪽은 진하게 한다
vec3 D=mix(mix(vec3(1.,.2,.07),c,.35),c,g),o=mix(D*(.34+.42*fr+.2*hot),D*(1.25+hot*(.45+.3*sin(t*26.)))*(1.-.5*sn),max(e,l));
gl_FragColor=vec4(o,min(a,.92));}`,
      }),
    );
    m.visible = false;
    m.frustumCulled = false;
    m.renderOrder = 3;
    scene.add(m);
    teles.push(m);
  }
  initHoles();
  initChunks();
  G.bossHit = bossHit;
  G.marks = MARK;
  G.raidStop = clearRaid;
}
// kind 0 원(r), 1 직선(r 반폭, len), 2 부채꼴(r, len=각도). safe: 들어가야 하는 곳은 붉은 기 없이 제 색으로
export function tele(kind, x, y, z, yaw, r, len, u, c, safe = 0) {
  const m = teles[teleN++];
  if (!m) return;
  const q = m.material.uniforms;
  m.visible = true;
  q.k.value = kind;
  q.u.value = clamp(u, 0, 2);
  q.w.value = r;
  q.c.value.setHex(c);
  q.t.value = G.clock;
  q.g.value = safe;
  if (kind === 1) {
    m.scale.set(r * 2, 1, len);
    m.position.set(x + sin(yaw) * len * 0.5, y, z + cos(yaw) * len * 0.5);
    q.arc.value = len / (2 * r); // 길이÷폭: 끝 테두리를 옆 테두리와 같은 굵기로 긋는 데 쓴다
  } else {
    m.scale.set(r * 2, 1, r * 2);
    m.position.set(x, y, z);
    q.arc.value = len / 2;
  }
  m.rotation.y = yaw;
}

/* ───── 공격 ───── */
const acts = [],
  _a = V(),
  _b = V(),
  _c = V();
// 기회 세 번을 나눠 쓰므로 사람이 많을수록 한 대가 조금 가볍다
const scale = () => (1 + (RAID.lv - 1) * 0.05) * 0.5 * (1 - 0.06 * (RAID.who.size - 1));
const feet = () => S.p.y - HH;
// 내 몸이 맞았는지. 바닥 공격은 뛰어올라 피할 수 있다
export function hitMe(d, from, test, tallOk = 2.4) {
  if (!mine() || S.mode !== 'play' || busy()) return false;
  if (Math.abs(feet() - from.y) > tallOk || !test(S.p.x, S.p.z)) return false;
  return hurt(d * scale() * (B.ph > 1 ? 1.12 : 1) * stain(d, from), from, { kb: Math.min(14, 4 + d * 0.3), iv: 0.35 });
}
export function launch(i, seq, pts, yaw) {
  const q = BOSS[RAID.k],
    d = q.all[i];
  if (!d || RAID.st !== 'fight') return;
  B.seq = seq;
  skip();
  Object.assign(B, { act: d.ps, at: 0, w: d.w, pow: 0 });
  if (i > 5 && mine()) alarm(`${BOSS[i - 6].ko}의 심장이 깨어납니다. ${d.ko}`, d.c);
  if (d.k === 'leap') B.air = { from: B.p.clone(), to: pts[0].clone().setY(0) };
  acts.push({ d, pts, yaw, t: 0, from: B.p.clone(), n: 0, ticks: 0, el: d.el || q.el, c: d.c || q.c });
  sfx('warn', B.p, 1.4, clamp(0.9 / d.w, 0.6, 1.4)); // 차오르는 소리가 예고 시간에 맞는다
}
// 큰 충격: 균열, 파편, 자동차와 물건, 먼지, 흔들림
export function pound(p, r, pow = 1) {
  shock(_c.copy(p), UP, clamp(pow, 0.3, 1.8));
  dust(_c, 16, r * 0.9, 1.1, 0x9a8f8c);
  G.shake = Math.max(G.shake, clamp(pow * 1.1 - p.distanceTo(S.p) / 60, 0, 1.2));
  sfx(pow > 0.8 ? 'slam' : 'stomp', p, 0.8 + pow * 0.6);
}
export function blow(p, r, d, { el, c } = BOSS[RAID.k]) {
  elFx(el, _b.copy(p).setY(p.y + 0.4), 0.6 + r * 0.14);
  ring(_b.copy(p).setY(p.y + 0.12), UP, r * 1.15, 0.5, c);
  mark(p, r * 0.75, c, UP, 5);
  if (r > 4.5) {
    star(_b.setY(p.y + 1), r * 0.45, c, 0.2);
    bend(_b, r * 2, 0.8);
  }
  pound(p, r, 0.35 + r * 0.09);
  smash(p, r, r > 5 ? 2 : 1);
  if (d.d) hitMe(d.d, p, (x, z) => Math.hypot(x - p.x, z - p.z) < r);
}
function step(a, dt) {
  const { d, pts, yaw, el, c } = a,
    was = a.t;
  a.t += dt;
  const at = (s) => was < s && a.t >= s,
    gy = 0.17;
  if (d.k === 'circle' || d.k === 'rain' || d.k === 'throw') {
    pts.forEach((p, i) => {
      const h = d.w + i * d.sp;
      if (a.t < h) tele(0, p.x, p.y + gy, p.z, 0, d.r, 0, a.t / h, c);
      if (d.k === 'throw' && a.t > d.w * 0.86 + i * d.sp - 0.1 && a.t < h + 0.55) {
        const u = clamp((a.t - (d.w * 0.86 + i * d.sp)) / 0.6, 0, 1);
        chunk(i, _a.lerpVectors(_b.copy(a.from).setY(B.tall), p, u).setY(lerp(B.tall, p.y + 0.5, u) + sin(u * PI) * 6), 0.7 + d.r * 0.14);
      }
      if (d.k === 'rain' && a.t > h - 0.26 && a.t < h) {
        const u = (h - a.t) / 0.26;
        line(_a.set(p.x, p.y + u * 34 + 9, p.z), _b.set(p.x, p.y + u * 34, p.z), 0.5, c, 0.06);
        line(_a, _b, 0.18, 0xffffff, 0.06);
      }
      if (at(d.k === 'throw' ? h + 0.35 : h)) blow(p, d.r, d, a);
    });
    return a.t > d.w + pts.length * d.sp + 0.7;
  }
  if (d.k === 'pool') {
    pts.forEach((p, i) => {
      const h = d.w + i * d.sp;
      tele(0, p.x, p.y + gy, p.z, 0, d.r, 0, a.t < h ? a.t / h : 2, c); // 터진 뒤에는 테두리만 남긴다
      if (at(h)) {
        elFx(el, _b.copy(p).setY(p.y + 0.4), 1);
        surface(K.field, p, { size: d.r, c, life: Math.max(1, d.t - i * d.sp), ex: d.suck ? 2 : 0 });
      }
      if (a.t > h) {
        if (Math.random() < dt * 9) {
          const w = Math.random() * 6.28,
            r = Math.sqrt(Math.random()) * d.r;
          elFx(el, _b.set(p.x + sin(w) * r, p.y + 0.2, p.z + cos(w) * r), 0.12);
        }
        const l = Math.hypot(S.p.x - p.x, S.p.z - p.z);
        if (d.suck && mine() && l < d.r && l > 0.4 && S.ground) {
          S.v.x += ((p.x - S.p.x) / l) * d.suck * dt * 6;
          S.v.z += ((p.z - S.p.z) / l) * d.suck * dt * 6;
        }
        if (Math.floor(a.t * 2) !== Math.floor(was * 2)) hitMe(d.d, p, (x, z) => Math.hypot(x - p.x, z - p.z) < d.r, 1.4);
      }
    });
    return a.t > d.w + d.t;
  }
  if (d.k === 'cone') {
    if (a.t < d.w) tele(2, a.from.x, gy, a.from.z, yaw, d.r, d.arc, a.t / d.w, c);
    if (at(d.w)) {
      _a.set(sin(yaw), 0, cos(yaw));
      slash(_b.copy(a.from).setY(1.5), _a, { r: d.r, w: d.r * 0.5, arc: d.arc + 0.2, c, life: 0.6, up: 1.2 });
      slash(_b.setY(2.6), _a, { r: d.r * 0.7, w: d.r * 0.3, arc: -d.arc, c: 0xffffff, a: 0.6, life: 0.45, roll: 0.12, wait: 0.05 });
      const n = 8;
      for (let i = 0; i < n; i++) {
        const w = yaw + (i / (n - 1) - 0.5) * d.arc,
          r = d.r * (0.5 + 0.45 * ((i * 0.618) % 1));
        elFx(el, _b.set(a.from.x + sin(w) * r, 0.6, a.from.z + cos(w) * r), 0.45);
      }
      _a.set(a.from.x + sin(yaw) * d.r * 0.6, 0, a.from.z + cos(yaw) * d.r * 0.6);
      pound(_a, d.r * 0.6, 0.7);
      smash(_a, d.r * 0.6, 2);
      hitMe(d.d, a.from, (x, z) => {
        const l = Math.hypot(x - a.from.x, z - a.from.z);
        return l < d.r && (l < B.rad + 0.6 || Math.abs(wrap(Math.atan2(x - a.from.x, z - a.from.z) - yaw)) < d.arc / 2);
      }, 4);
    }
    return a.t > d.w + 0.5;
  }
  if (d.k === 'nova' || d.k === 'pull') {
    if (!was) {
      surface(K.field, a.from, { size: d.r, c, life: d.w, ex: d.k === 'pull' ? 2.6 : 0.6, a: 0.7 });
      surface(K.shell, _b.copy(a.from).setY(B.tall * 0.5), { size: B.tall * 0.62, c, life: d.w, a: 0.6 });
    }
    if (a.t < d.w) {
      tele(0, a.from.x, gy, a.from.z, 0, d.r, 0, a.t / d.w, c);
      if (d.k === 'pull') {
        for (let i = 0; i < 3; i++) {
          const w = Math.random() * 6.28;
          emit(_a.set(a.from.x + sin(w) * d.r, 0.4 + Math.random() * 5, a.from.z + cos(w) * d.r), _b.set(-sin(w) * d.r * 1.3, 0.5, -cos(w) * d.r * 1.3), { c: i ? c : 0xffffff, size: 0.35, life: 0.7, add: 1, drag: 0.2, a: 0.9 });
        }
        const l = Math.hypot(S.p.x - a.from.x, S.p.z - a.from.z);
        if (mine() && up(S) && l < d.r * 1.15 && l > B.rad + 1.5 && a.t > 0.4) {
          // 달리면 벗어날 수 있을 만큼만 끌어당긴다
          S.p.x -= ((S.p.x - a.from.x) / l) * 5.2 * dt;
          S.p.z -= ((S.p.z - a.from.z) / l) * 5.2 * dt;
        }
      }
    }
    if (at(d.w)) {
      const r = d.k === 'pull' ? d.r * 0.55 : d.r;
      surface(K.shell, a.from, { size: r, c, life: 0.7 });
      surface(K.column, a.from, { size: B.rad * 1.3, x: V(0, 22, 0), c, life: 0.9 });
      mark(a.from, r * 0.9, c, UP, 6);
      bend(_b.copy(a.from).setY(2), r * 2.4, 1.5, 0.7);
      for (let i = 0; i < 9; i++) elFx(el, _b.set(a.from.x + sin(i * 0.698) * r * 0.75, 0.5, a.from.z + cos(i * 0.698) * r * 0.75), 0.6);
      ring(_b.copy(a.from).setY(0.4), UP, r * 1.2, 0.6, c);
      ring(_b, UP, r * 0.8, 0.5, 0xffffff, 0.08);
      flash(_b.setY(3), c, 3);
      pound(a.from, r, 1.4);
      smash(a.from, r, 3);
      hitMe(d.d, a.from, (x, z) => Math.hypot(x - a.from.x, z - a.from.z) < r, 4.5);
    }
    return a.t > d.w + 0.5;
  }
  if (d.k === 'line') {
    const L = d.n,
      run = clamp((a.t - d.w) / 0.5, 0, 1);
    for (let i = 0; i < L; i++) {
      const w = yaw + (i - (L - 1) / 2) * (d.fan || 0);
      if (a.t < d.w) tele(1, a.from.x, gy, a.from.z, w, d.r, d.len, a.t / d.w, c);
      else if (a.t < d.w + 0.55) {
        const r = run * d.len;
        elFx(el, _b.set(a.from.x + sin(w) * r, 0.3, a.from.z + cos(w) * r), 0.35 + d.r * 0.12);
        if (((a.t * 12) | 0) !== ((was * 12) | 0)) pound(_a.set(_b.x, 0, _b.z), d.r * 2, 0.42);
      }
      if (at(d.w + 0.12)) hitMe(d.d, a.from, (x, z) => lane(x, z, a.from, w, d.len, d.r + 0.4));
    }
    if (at(d.w)) smash(_a.set(a.from.x + sin(yaw) * d.len * 0.6, 0, a.from.z + cos(yaw) * d.len * 0.6), 9, 2);
    return a.t > d.w + 0.7;
  }
  if (d.k === 'beam') {
    const u = clamp((a.t - d.w) / d.t, 0, 1),
      w = yaw - d.turn / 2 + d.turn * u;
    if (a.t < d.w) tele(2, a.from.x, gy, a.from.z, yaw, d.len, Math.abs(d.turn) + 0.15, a.t / d.w, c);
    else {
      B.yaw = w;
      // 가슴에서 땅으로 내리꽂혀 바닥을 가르며 나아간다
      const zap = el === 'bolt' ? 1 : 0,
        near = _a.set(a.from.x + sin(w) * B.rad * 0.6, B.tall * 0.68, a.from.z + cos(w) * B.rad * 0.6),
        hit = _b.set(a.from.x + sin(w) * d.len * 0.5, 0.5, a.from.z + cos(w) * d.len * 0.5);
      line(near, hit, d.r * 1.7, c, 0.05, zap);
      line(near, hit, d.r * 0.6, 0xffffff, 0.05, zap);
      star(near, 1.3, c, 0.05);
      line(hit, _c.set(a.from.x + sin(w) * d.len, 0.5, a.from.z + cos(w) * d.len), d.r * 1.7, c, 0.05, zap);
      line(hit, _c, d.r * 0.6, 0xffffff, 0.05, zap);
      tele(1, a.from.x, gy, a.from.z, w, d.r * 0.6, d.len, 1, c);
      if (((a.t * 9) | 0) !== ((was * 9) | 0)) {
        const r = d.len * (0.45 + Math.random() * 0.5);
        elFx(el, _b.set(a.from.x + sin(w) * r, 0.4, a.from.z + cos(w) * r), 0.5);
        if (Math.random() < 0.4) smash(_a.set(_b.x, 0, _b.z), 9, 1);
        sfx('zap', _b, 0.6);
        G.shake = Math.max(G.shake, 0.22);
      }
      if (((a.t * 4) | 0) !== ((was * 4) | 0)) hitMe(d.d, a.from, (x, z) => lane(x, z, a.from, w, d.len, d.r + 0.3), 3);
    }
    return a.t > d.w + d.t;
  }
  if (d.k === 'leap') {
    const p = pts[0];
    if (a.t < d.w) {
      tele(0, p.x, gy, p.z, 0, d.r, 0, a.t / d.w, c);
      const u = clamp((a.t - d.w * 0.35) / (d.w * 0.65), 0, 1);
      if (B.air) B.p.lerpVectors(B.air.from, B.air.to, u).setY(sin(u * PI) * Math.max(9, B.air.from.distanceTo(B.air.to) * 0.35));
      if (at(d.w * 0.35)) pound(a.from, 5, 0.8);
    }
    if (at(d.w)) {
      B.p.copy(p).setY(0);
      B.air = null;
      blow(p.clone().setY(0), d.r, d, a);
      pound(p, d.r, 1.5);
    }
    return a.t > d.w + 0.5;
  }
  // call
  if (at(d.w)) {
    ring(_b.copy(a.from).setY(0.5), UP, 16, 0.8, c);
    pts.forEach((p) => {
      elFx(el, _b.copy(p).setY(p.y + 0.6), 1);
      if (!net.up) Object.assign(spawnFoe(Math.random() < 0.25 ? 2 : 0, p.x, p.z, EVID, Math.max(1, RAID.lv >> 2)) || {}, { wake: true });
    });
  }
  return a.t > d.w + 0.4;
}
export const lane = (x, z, o, w, len, r) => {
  const dx = x - o.x,
    dz = z - o.z,
    f = dx * sin(w) + dz * cos(w);
  return f > -0.5 && f < len && Math.abs(dx * cos(w) - dz * sin(w)) < r;
};

/* ───── 판단 (방장) ───── */
export const road = (p, h = 14.7 + B.rad, ax) => {
  // 건물 구역을 피해 차도 위로 옮긴다. h 는 구역 가운데에서 비킬 거리(인도 끝이 17). ax 를 주면 그 축('x', 'z')으로만 민다
  const x = p.x - Math.round(p.x / PITCH) * PITCH,
    z = p.z - Math.round(p.z / PITCH) * PITCH,
    L = (N - 0.6) * PITCH;
  if (Math.abs(x) < h && Math.abs(z) < h) {
    if (ax ? ax === 'x' : Math.abs(x) > Math.abs(z)) p.x += Math.sign(x || 1) * (h - Math.abs(x));
    else p.z += Math.sign(z || 1) * (h - Math.abs(z));
  }
  p.x = clamp(p.x, -L, L);
  p.z = clamp(p.z, -L, L);
  shore(p, 2.4);
  return p;
};
function think(dt) {
  const q = BOSS[RAID.k],
    live = members().filter(up);
  if (RAID.t < Math.max(B.hold, B.calm)) {
    B.cool = 1; // 말을 마치고 한 박자 뒤에 첫 공격을 시작한다
    B.v.multiplyScalar(Math.exp(-8 * dt));
    return;
  }
  B.cool -= dt;
  if ((B.tgtT -= dt) <= 0 || !up(B.tgt)) {
    B.tgtT = 5 + Math.random() * 3;
    const close = live.filter((h) => h.p.distanceTo(B.p) < 60);
    B.tgt = close.length ? close[(Math.random() * close.length) | 0] : live.sort((a, b) => a.p.distanceTo(B.p) - b.p.distanceTo(B.p))[0] || null;
  }
  const h = B.tgt,
    busyNow = B.at < B.w + (B.long || 0.5);
  if (!h || busyNow || B.down > 0 || still()) {
    B.v.multiplyScalar(Math.exp(-8 * dt));
    if (!h || B.down > 0 || still()) return;
    if (B.at < B.w * 0.55 && !B.air && !B.long) face(h, dt, 4);
    return;
  }
  const dx = h.p.x - B.p.x,
    dz = h.p.z - B.p.z,
    far = Math.hypot(dx, dz),
    l = Math.max(0, far - B.rad),
    high = h.p.y - HH > 5;
  if (B.cool <= 0) {
    // 폭주한 네크로스는 한 번 걸러 한 번씩 쓰러진 간부의 마지막 기술을 차례로 꺼낸다
    if (q.all[6] && B.ph > 1 && (B.odd ^= 1)) {
      const i = 6 + (B.heir++ % 9),
        d = q.all[i];
      if (l <= (d.max ?? 99) && !(d.k === 'call' && foes.some((f) => f.ev === EVID && alive(f)))) return use(i, h);
    }
    const L = q.all.map((d, i) => [d, i]).filter(([d, i]) => (B.ph > 1 || i < 3) && i < 6 && l <= (d.max ?? 99) && l >= (d.min || 0) && (!high || d.hi) && i !== B.lastA && !(d.k === 'call' && foes.filter((f) => f.ev === EVID && alive(f)).length > 2));
    const any = L.length ? L[(Math.random() * L.length) | 0] : null;
    if (any) return use(any[1], h);
    if (l > 26 || high) return use(-1, h); // 멀거나 높으면 뛰어서 따라간다
  }
  if (l > 2.2) {
    // 모서리를 돌아 쫓는다
    let mx = dx / far,
      mz = dz / far;
    const x = B.p.x - Math.round(B.p.x / PITCH) * PITCH,
      z = B.p.z - Math.round(B.p.z / PITCH) * PITCH,
      e = 14.9 + B.rad;
    if (Math.abs(x) < e && Math.abs(z) < e && far > 5) {
      if (Math.abs(x) > Math.abs(z)) [mx, mz] = [0, (B.way2 ||= Math.sign(dz) || 1)];
      else [mx, mz] = [(B.way2 ||= Math.sign(dx) || 1), 0];
    } else B.way2 = 0;
    const sp = q.sp * (B.ph > 1 ? 1.25 : 1) * (l > 18 ? 1.5 : 1);
    B.v.lerp(_a.set(mx * sp, 0, mz * sp), 1 - Math.exp(-4 * dt));
    B.yaw += wrap(Math.atan2(B.v.x, B.v.z) - B.yaw) * (1 - Math.exp(-4 * dt));
  } else {
    B.v.multiplyScalar(Math.exp(-6 * dt));
    face(h, dt, 4);
  }
}
const face = (h, dt, k) => (B.yaw += wrap(Math.atan2(h.p.x - B.p.x, h.p.z - B.p.z) - B.yaw) * (1 - Math.exp(-k * dt)));
function use(i, h) {
  const q = BOSS[RAID.k];
  if (i < 0) i = 5; // 추격 도약
  const d = q.all[i],
    ground = (x, z, y) => V(x, floorBelow({ x, y: y + 0.3, z }), z),
    aimAt = (o, k = 0.35) => ground(o.p.x + o.v.x * k, o.p.z + o.v.z * k, o.p.y),
    pts = [],
    yaw = Math.atan2(h.p.x + h.v.x * 0.3 - B.p.x, h.p.z + h.v.z * 0.3 - B.p.z);
  if (d.k === 'circle') pts.push(aimAt(h, 0.5));
  else if (d.k === 'leap') pts.push(road(aimAt(h, 0.4).setY(0)));
  else if (/rain|throw|pool/.test(d.k)) {
    const live = members().filter(up);
    live.forEach((o) => pts.length < d.n && pts.push(aimAt(o)));
    while (pts.length < d.n) {
      const o = live[(Math.random() * live.length) | 0] || h,
        w = Math.random() * 6.28,
        r = d.r * (1.2 + Math.random() * 2.4);
      pts.push(ground(o.p.x + sin(w) * r, o.p.z + cos(w) * r, o.p.y));
    }
  } else if (d.k === 'call')
    for (let j = 0; j < d.n + ((RAID.who.size - 1) >> 1); j++) {
      const w = B.yaw + (j - 1) * 0.8;
      pts.push(road(V(B.p.x + sin(w) * 5, 0.05, B.p.z + cos(w) * 5)));
    }
  B.yaw = yaw;
  B.lastA = i;
  B.long = d.k === 'beam' ? d.t + 0.3 : 0.6;
  B.cool = d.w + B.long + (B.ph > 1 ? 0.45 : 1.0) + Math.random() * 0.5;
  RAID.wreck = Math.min(100, RAID.wreck + (d.k === 'call' ? 0 : 0.65)); // 공격할 때마다 도시가 무너진다
  G.tellAll?.({ t: 'ba', i, s: ++B.seq, p: pts.map((p) => [p.x, p.y, p.z].map((x) => +x.toFixed(2))), y: +yaw.toFixed(3) });
  launch(i, B.seq, pts, yaw);
}
export function gotAct(m) {
  if (!BOSS[RAID.k].all[int(m.i, 0, 20) ? m.i : 20] || !int(m.s, 1, 1e6) || !num(m.y, 10) || !Array.isArray(m.p) || m.p.length > 12 || !m.p.every((p) => Array.isArray(p) && p.length === 3 && p.every((x) => num(x, 1e4)))) return;
  const q = BOSS[RAID.k];
  if (/leap|circle/.test(q.all[m.i].k) && !m.p.length) return;
  B.yaw = m.y;
  launch(m.i, m.s, m.p.map((p) => V(...p)), m.y);
}

/* ───── 피해 ───── */
function bossHit(d, stun, f = G.boss) {
  if (!mine() || RAID.st !== 'fight' || !(d > 0)) return;
  if (f && f !== B) return partHit(f); // 맞은 것이 부속이면 그 부속만
  d *= guard(); // 갑옷, 방패, 껍질. 때린 사람의 화면에서 깎아야 숫자와 미터기가 맞는다
  _a.copy(S.p).sub(B.p).setY(0).normalize().multiplyScalar(B.rad * 0.8).add(B.p);
  number(_a.setY(clamp(S.p.y - 0.2, 0.6, B.tall)), Math.round(d * soft()));
  if (net.up) G.tell({ t: 'bh', d: +d.toFixed(1) });
  else takeHit(d);
}
const soft = () => (B.down > 0 ? B.crit : 1); // 빈틈에는 더 아프다. 기믹을 풀어 만든 빈틈이면 더욱
export function takeHit(d, id = net.id) {
  if (RAID.st !== 'fight' || net.up) return;
  d *= soft();
  B.hold = 0;
  tally(id).d += Math.min(d, B.hp);
  B.hp -= d;
  tookGim(d);
  if (!(B.down > 0) && !still() && RAID.t > B.calm && (B.poise -= d) <= 0) {
    // 많이 맞으면 무릎을 꿇는다. 이때가 기회다
    B.poise = B.max * 0.24;
    acts.length = 0;
    B.air = null;
    B.p.y = 0;
    G.tellAll?.({ t: 'bd' });
    kneel();
  }
  if (B.hp <= 0) {
    B.hp = 0;
    win(true);
  }
}
export function kneel(sec = 4.2, t = '빌런이 무릎을 꿇었습니다. 지금 몰아치세요!') {
  acts.length = 0;
  B.p.y = 0;
  Object.assign(B, { down: sec, crit: sec > 4.2 ? 1.6 : 1.3, act: null, at: 9, air: null });
  pound(B.p, 5, 0.9);
  alarm(t, 0xffd76a);
}
/* ───── 쓰러짐: 참가자 모두가 기회 세 번을 나눠 쓴다 ───── */
G.fell = () => {
  if (RAID.st !== 'fight' || !mine()) return;
  if (net.up) G.tell({ t: 'bf' });
  else raidFall(net.id);
};
const fellAt = new Map(); // 한 번 쓰러진 사람이 두 번 세어지지 않게
export function raidFall(id) {
  if (net.up || RAID.st !== 'fight' || !RAID.who.has(id) || G.clock - (fellAt.get(id) ?? -9) < 3) return;
  fellAt.set(id, G.clock);
  RAID.falls++;
  fellMsg(RAID.falls, id);
  G.tellAll?.({ ...pack(), fi: id });
  if (RAID.falls >= LIVES) win(false); // 마지막으로 쓰러진 것도 모두의 결과 판에 센 뒤에
}
const fellMsg = (n, id) => {
  if (RAID.who.has(id)) tally(id).f = (tally(id).f || 0) + 1; // 결과 판에 사람마다 쓰러진 횟수를 적는다
  const who = id === net.id ? '' : (net.players.get(id)?.name || '동료') + ' 님이 ';
  alarm(`${who}쓰러졌습니다. 남은 기회 ${LIVES - n}번`, 0xff4a3a);
};
function win(ok) {
  RAID.ok = ok;
  if (ok) RAID.p.set(B.p.x, 0, B.p.z); // 끝 메시지의 p 는 쓰러지는 자리다
  law[RAID.z] = clamp(law[RAID.z] + (ok ? 22 : -26), 0, 100);
  finale(ok);
  share();
}
// 모두의 화면에서 한 번씩 일어나는 마무리. 보상도 여기서 한 번만 준다.
// side: 처치 컷을 찍는 쪽. 방장이 고른 것을 끝 메시지로 받아 모두가 한 장면을 본다. 저마다 고르면 간부의 양쪽에 선 두 사람이 서로 반대편에서 찍힌 장면을 봤다
function finale(ok, side) {
  Object.assign(RAID, { st: 'end', t: 0, ok });
  B.st = 'off';
  G.boss = null;
  acts.length = 0;
  closeGim();
  clearFoes(EVID);
  const q = BOSS[RAID.k];
  if (ok) {
    // 처치 연출: 거인의 몸이 젖혀졌다가 무너지고(ending), 그 자리에 남은 사람이 마지막 말을 한다. 알림과 재료는 화면이 돌아올 때 보여 준다
    Object.assign(B, { down: 0, act: 'reel', at: 0, w: 0.5, air: null, mid: 0, cut: 0, fall: 0, dry: 0, won: `${q.ko} 격파!`, side: side ?? roadSide() });
    B.p.y = 0;
    road(B.end.copy(B.p), 19, across()); // 사람은 찻길 가운데 띠에 쓰러진다: 거인이 벽이나 인도 곁에서 무너졌어도 차양과 가로수가 얼굴을 가리지 않는다
    shock(B.p.clone(), UP, 1.5, false); // 마지막 일격의 충격: 간부 곁(6미터 안)의 가로등, 신호등이 뽑혀 나간다. 서 있으면 컷의 카메라와 간부 사이에 기둥이 끼었다
    if (mine()) {
      if (RAID.k === next()) B.tale = 'c' + RAID.k; // 이야기 순서대로 처음 쓰러뜨렸다. 마무리가 끝나면 장면을 튼다
      const h = me(),
        first = !h.won[RAID.k];
      h.won[RAID.k]++;
      B.loot = forBoss(RAID.lv, q.fav, first ? 4 : 0);
      const xp = 220 + RAID.lv * 45,
        lvUp = gain(xp);
      B.won += `  경험치 +${xp}`;
      B.xp = xp;
      B.lvUp = lvUp;
      save();
      if (S.mode === 'play') {
        B.cut = endAt();
        G.slow = 0.8;
      }
    }
  } else {
    Object.assign(B, { act: 'roar', at: 0, w: 0.5, lose: mine() });
    alarm(`${RAID.falls >= LIVES ? `모두 합쳐 ${LIVES}번 쓰러졌습니다` : '도시를 지키지 못했습니다'}. 레이드 실패`, 0xff4a3a);
    sfx('fail', null, 1.3);
  }
}
function ending(dt) {
  const q = BOSS[RAID.k],
    t = RAID.t;
  if (RAID.ok) {
    const f = fallAt(),
      [way, pose] = FALLS[RAID.k],
      u = clamp((t - f) / DROP + 1, 0, 1), // 무너지는 동안 0 → 1
      boom = way === 'burst',
      pw = boom ? 1 : way === 'fold' ? 0.7 : 0.45;
    if (t > KO * 0.6 && !u && !B.down && !pose) B.down = 99; // 가라앉을 간부는 젖혀졌던 몸이 무릎을 꿇는다
    if (!B.death && Math.random() < dt * (t < KO ? 6 : 2.5 + u * 9)) {
      // 몸 곳곳에서 조각의 힘이 샌다. 끝이 가까울수록 잦아진다
      _a.set(B.p.x + rv() * q.rad, B.p.y + Math.random() * q.tall * 0.6 + 0.5, B.p.z + rv() * q.rad);
      elFx(q.el, _a, t < KO ? 0.45 : 0.35 + u * 0.4, 0.5); // 젖혀지는 몸을 가리지 않게 작게. 거인의 꽃잎과 얼음이 사람이 나오는 컷까지 남아 카메라 앞을 막지 않게 짧게
      if (t < KO || u > 0) flash(_a, q.c, 1.6);
      sfx('boom', _a, t < KO ? 0.5 : 0.25);
      G.shake = Math.max(G.shake, t < KO ? 0.35 : 0.1 + u * 0.22);
    }
    if (rig) rig.J.chest.getWorldPosition(_c);
    else _c.copy(B.p).setY(q.tall * 0.55);
    if (u > 0 && !B.death) {
      if (!B.fall) {
        B.fall = 1;
        if (pose) Object.assign(B, { down: 0, act: pose, at: 0, w: /open|judge/.test(pose) ? DROP / 0.8 : DROP * 0.55 }); // 가슴을 열거나 손을 든 채로, 나머지는 몸짓을 마친 채로 끝을 맞는다
        ring(_a.copy(B.p).setY(0.3), UP, q.rad * 6, DROP * 0.6, q.c);
        if (way === 'sink') surface(K.field, _a.setY(0.05), { size: q.rad * 3.4, c: q.c, life: DROP + 1.4, ex: 0.3 });
        sfx(boom ? 'warn' : 'rubble', B.p, 1.1);
      }
      if (way === 'sink') {
        // 발치에서 제 속성이 차올라 몸을 삼킨다
        B.p.y = -q.tall * 1.02 * u * u;
        const a = Math.random() * PI * 2;
        emit(_a.set(B.p.x + sin(a) * q.rad * 1.3, 0.2, B.p.z + cos(a) * q.rad * 1.3), _b.set(sin(a) * 2, 2 + u * 4, cos(a) * 2), { c: q.c, size: 0.3, life: 0.9, add: 1, drag: 0.8, a: 0.85 });
        if (Math.random() < dt * 9) elFx(q.el, _a, 0.45, 0.5);
      } else if (way === 'fold') {
        // 둘레의 빛이 가슴으로 빨려 들며 몸이 한 점으로 오그라든다
        const k = 1 - 0.94 * u ** 3;
        rig?.root.scale.setScalar((q.tall / 1.82) * k);
        B.p.y = q.tall * 0.5 * (1 - k);
        for (let i = 0; i < 2; i++) {
          _b.set(rv(), rv() * 0.7, rv()).normalize().multiplyScalar(q.tall * 0.9);
          emit(_a.copy(_c).add(_b), _b.multiplyScalar(-2.2), { c: i ? q.c : 0xffffff, size: 0.28, life: 0.42, add: 1, a: 0.9 });
        }
      } else {
        // 가슴 속의 빛이 커지며 틈마다 새어 나온다
        emit(_a.copy(_c).add(_b.set(rv() * q.rad * 0.6, rv() * q.rad * 0.6, rv() * q.rad * 0.6)), _b.set(rv() * 3, 3 + u * 7, rv() * 3), { c: Math.random() < 0.5 ? q.c : 0xffffff, size: 0.3 + u * 0.4, life: 0.7, add: 1, drag: 1, a: 0.9 });
        flash(_c, q.c, 1.5 + u * 5);
      }
    }
    // 입막음으로 받은 조각은 주인에게 돌아간다: 말을 마친 사람의 가슴에서 떠올라 지붕 위로 솟은 다음 멀리 날아간다
    const y = t - flyAt(),
      h = Math.max(0, y - 0.5) ** 2,
      g = Math.max(0, y - 1.4) ** 2;
    B.fly.set(B.end.x + sin(B.side) * 0.4 + g * 4, 0.8 + Math.max(0, y) * 1.1 + h * 12, B.end.z + cos(B.side) * 0.4 - g * 14);
    if (y > 0 && y < 3.4 && RAID.k < 9) {
      emit(B.fly, _b.set(rv() * 0.5, rv() * 0.5, rv() * 0.5), { c: 0x8a4dff, size: 0.2 + h * 0.3, life: 1.2, add: 1, a: 0.9 });
      emit(B.fly, _b.set(0, 0, 0), { c: 0xffffff, size: 0.1 + h * 0.16, life: 0.2, add: 1 });
    }
    if (t > f && !B.death) {
      B.death = 1;
      _a.copy(B.p).setY(way === 'sink' ? 0.6 : _c.y);
      for (let i = 0; i < 160 * pw; i++) emit(_b.set(_a.x + rv() * q.rad, _a.y + rv() * q.tall * 0.4 * pw, _a.z + rv() * q.rad), _c.set(rv() * 9, 4 + Math.random() * 12, rv() * 9).multiplyScalar(0.5 + pw * 0.5), { c: i % 3 ? q.c : 0xffffff, size: 0.5, life: 2, add: 1, drag: 1, a: 1 });
      flash(_a, q.c, 7 * pw);
      if (way !== 'sink') star(_a, 7 * pw, q.c, 0.35);
      if (boom) surface(K.column, B.p, { size: 3.4, x: V(0, 44, 0), c: q.c, life: 2.2 });
      if (way !== 'sink') surface(K.shell, _a, { size: q.tall * 1.3 * pw, c: q.c, life: 1 });
      else for (let i = 0; i < 6; i++) elFx(q.el, _b.set(B.p.x + sin(i * 1.05) * q.rad * 1.5, 0.4, B.p.z + cos(i * 1.05) * q.rad * 1.5), 1.4, 0.5);
      _b.copy(B.p).setY(0);
      mark(_b, 9 * pw, q.c, UP, 9);
      bend(_a, 34, 1.8 * pw, 1);
      if (boom) pound(_b, 10, 1.6);
      for (let i = 0; i < 3; i++) ring(_c.copy(_b).setY(0.4 + i * 2 * pw), UP, (18 + i * 9) * (0.5 + pw * 0.5), 0.7, i ? q.c : 0xffffff); // 사람이 나오는 컷에 옆으로 누운 줄로 남지 않게 짧게
      G.shake = Math.max(G.shake, 0.5 + pw);
      sfx(boom ? 'bigboom' : 'collapse', _b, 1.2);
      sfx('clear');
      if (rig) rig.root.visible = false;
    }
    if (B.won && t >= (mine() ? B.cut : f)) {
      // 화면이 돌아오면 알림과 재료를 보여 준다. 참가하지 않은 사람은 무너지는 때에 알림만 본다
      if (B.loot && mine()) raidResult(B.xp, B.loot); // 참가자는 가운데 결과 판으로 본다
      else alarm(B.won, 0xffd76a);
      B.won = '';
      pay();
    }
  } else if (t > 1.6 && !B.death) {
    B.death = 1;
    for (let i = 0; i < 12; i++) smokeUp(_a.copy(B.p).setY(i * 0.6), 5, 0x1c1620, 2.2);
    elFx(q.el, _a.copy(B.p).setY(1), 2);
    if (rig) rig.root.visible = false;
  } else if (t > 4.2 && B.lose) (B.lose = false), raidResult(); // 마지막으로 쓰러진 사람도 기지에서 눈을 뜬 뒤다
  if (t > (RAID.ok ? endAt() + REST : 7)) net.up ? clearRaid() : stopRaid();
}
// 미뤄 둔 재료를 준다. 연출 도중에 레이드가 치워지거나 놀이를 멈추거나 창을 닫아도 잃지 않는다
function pay() {
  if (!B.loot) return;
  loot(B.loot);
  B.loot = null;
  if (B.lvUp) setTimeout(levelUp, 1000);
  save();
}
addEventListener('pagehide', pay);
export function stopRaid() {
  if (RAID.st === 'off') return;
  clearRaid();
  if (!net.up) G.tellAll?.({ ...pack(), st: 'off' });
}
export function clearRaid() {
  clearDuo();
  RAID.st = 'off';
  RAID.who = new Set();
  B.st = 'off';
  G.boss = null;
  acts.length = 0;
  closeGim();
  clearFoes(EVID);
  banner(false);
  setCine(false);
  pay();
  B.won = '';
  G.raidP = null;
  rig?.dispose();
  rig = null;
  rigK = -1;
  teles.forEach((m) => (m.visible = false));
  chunks.forEach((m) => (m.visible = false));
  const n = B.tale;
  B.tale = null;
  if (n && S.mode === 'play') play(n);
}

/* ───── 도시 파괴: 외벽의 구멍, 불길, 연기 ───── */
const HN = 40,
  holes = [],
  burns = [];
let holeM,
  hi = 0;
function initHoles() {
  const rnd = (s) => Math.abs(Math.sin(s * 127.1) * 43758.5) % 1;
  const draw = (glow) =>
    canvasTex(512, 512, (g) => {
      g.clearRect(0, 0, 512, 512);
      const edge = (k, r0) => {
        g.beginPath();
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * PI * 2,
            r = r0 * (0.72 + rnd(i + 3) * 0.34 + sin(a * 3) * 0.05) * k;
          g[i ? 'lineTo' : 'moveTo'](256 + cos(a) * r, 256 + sin(a) * r * 0.92);
        }
        g.closePath();
      };
      if (glow) {
        g.fillStyle = '#000';
        g.fillRect(0, 0, 512, 512);
        // 달아오른 가장자리는 군데군데만 남는다
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 150; i++) {
          const a = rnd(i + 11) * PI * 2,
            j = ((a / (PI * 2)) * 40) | 0,
            r = 196 * (0.72 + rnd(j + 3) * 0.34 + sin(a * 3) * 0.05) * (0.93 + rnd(i + 31) * 0.05),
            k = Math.max(0, sin(a * 2 + 1) * 0.6 + rnd(i + 71) * 0.7 + (sin(a) > 0 ? 0.25 : -0.2));
          g.fillStyle = `rgba(255,${(70 + rnd(i) * 80) | 0},18,${Math.min(0.8, k * 0.6)})`;
          g.beginPath();
          g.ellipse(256 + cos(a) * r, 256 + sin(a) * r * 0.92, 3 + rnd(i + 5) * 9, 1.5 + rnd(i + 6) * 3, a + PI / 2, 0, PI * 2);
          g.fill();
        }
        for (let i = 0; i < 26; i++) {
          const x = 130 + rnd(i) * 250,
            y = 250 + rnd(i + 50) * 140,
            q = g.createRadialGradient(x, y, 0, x, y, 8 + rnd(i + 9) * 34);
          q.addColorStop(0, 'rgba(255,120,30,.8)');
          q.addColorStop(1, 'rgba(255,60,0,0)');
          g.fillStyle = q;
          g.fillRect(x - 50, y - 50, 100, 100);
        }
        return;
      }
      // 그을음 → 깨진 벽돌 단면 → 어두운 안쪽과 끊어진 층, 철근
      const s = g.createRadialGradient(256, 256, 120, 256, 256, 256);
      s.addColorStop(0, 'rgba(12,9,10,.95)');
      s.addColorStop(1, 'rgba(12,9,10,0)');
      g.fillStyle = s;
      g.fillRect(0, 0, 512, 512);
      edge(1.08, 196);
      g.fillStyle = '#7a6c66';
      g.fill();
      edge(1, 196);
      g.fillStyle = '#3a3130';
      g.fill();
      g.save();
      edge(0.93, 196);
      g.clip();
      const d = g.createLinearGradient(0, 80, 0, 430);
      d.addColorStop(0, '#0b090b');
      d.addColorStop(1, '#1d1512');
      g.fillStyle = d;
      g.fillRect(0, 0, 512, 512);
      for (const y of [190, 318]) {
        g.fillStyle = '#5b5250';
        g.fillRect(60, y, 390, 20);
        g.fillStyle = '#2c2625';
        g.fillRect(60, y + 20, 390, 9);
        g.strokeStyle = '#8a6a50';
        g.lineWidth = 3;
        for (let i = 0; i < 9; i++) {
          const x = 90 + i * 40;
          g.beginPath();
          g.moveTo(x, y + 6);
          g.quadraticCurveTo(x + 10, y + 40, x + (rnd(i + y) - 0.5) * 50, y + 36 + rnd(i) * 42);
          g.stroke();
        }
      }
      g.fillStyle = '#463c39';
      for (let i = 0; i < 26; i++) g.fillRect(90 + rnd(i + 70) * 320, 380 + rnd(i + 90) * 60, 14 + rnd(i) * 40, 10 + rnd(i + 5) * 22);
      g.restore();
    });
  holeM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: draw(0), emissiveMap: draw(1), emissive: 0xffffff, emissiveIntensity: 1.6, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), HN);
  holeM.instanceMatrix.array.fill(0);
  holeM.frustumCulled = false;
  scene.add(holeM);
  for (let i = 0; i < HN; i++) holes.push(0);
}
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = V(),
  _n = V(),
  _z = V(0, 0, 1);
export function smash(p, r, n = 1) {
  const L = near(p.x - r - 5, p.z - r - 5, p.x + r + 5, p.z + r + 5);
  for (const b of L) {
    if (b.y1 - b.y0 < 7 || b.y0 > 3 || b.x1 - b.x0 < 6 || b.z1 - b.z0 < 6 || n <= 0) continue;
    const ox = Math.max(b.x0 - p.x, p.x - b.x1),
      oz = Math.max(b.z0 - p.z, p.z - b.z1),
      d = Math.max(ox, oz);
    if (d < 0 || d > r + 5 || Math.min(ox, oz) > 0 || Math.random() < 0.25) continue;
    n--;
    const w = 3 + Math.random() * 3.6,
      top = Math.min(b.y1 - w * 0.6, 17),
      y = clamp(2.6 + Math.random() * 12, w * 0.55, Math.max(w * 0.55, top));
    if (ox > oz) _n.set(p.x < b.x0 ? -1 : 1, 0, 0);
    else _n.set(0, 0, p.z < b.z0 ? -1 : 1);
    _s.set(ox > oz ? (p.x < b.x0 ? b.x0 : b.x1) : clamp(p.x + rv() * r * 0.6, b.x0 + w / 2, b.x1 - w / 2), y, ox > oz ? clamp(p.z + rv() * r * 0.6, b.z0 + w / 2, b.z1 - w / 2) : p.z < b.z0 ? b.z0 : b.z1);
    hi = (hi + 1) % HN;
    _q.setFromUnitVectors(_z, _n);
    const at = _s.clone();
    holeM.setMatrixAt(hi, _m.compose(_c.copy(at).addScaledVector(_n, 0.07 + (hi % 5) * 0.004), _q, _s.set(w, w * (0.85 + Math.random() * 0.4), 1)));
    holeM.instanceMatrix.needsUpdate = true;
    holes[hi] = 1;
    glass(at, _b.copy(_n).multiplyScalar(22), 22);
    shock(at, _n, 0.55, false);
    dust(at, 10, 4, 1.2, 0xa39a96);
    fire(at, 8, 3, 0.8, 3);
    burns.push({ p: at.addScaledVector(_n, 0.4), t: 45 + Math.random() * 25 });
    if (burns.length > 16) burns.shift();
  }
}
function burn(dt) {
  for (let i = burns.length; i--; ) {
    const q = burns[i];
    if ((q.t -= dt) <= 0) {
      burns.splice(i, 1);
      continue;
    }
    const d = q.p.distanceTo(S.p);
    if (d > 130) continue;
    if (Math.random() < dt * (d < 50 ? 9 : 4)) fire(q.p, 1, 0.6, 0.75, 2.6);
    if (Math.random() < dt * 2.2) emit(q.p, _a.set(rv() * 0.5, 2.4, rv() * 0.5), { c: 0x241e22, size: 1.5, life: 3.4, grow: 2.6, drag: 0.3, a: 0.34 });
  }
}
// 던지는 건물 잔해
const chunks = [];
function initChunks() {
  const g = new THREE.IcosahedronGeometry(1, 3),
    a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i),
      k = 0.8 + Math.round(sin(x * 3.1 + y * 2.3) * 2) * 0.09 + sin(z * 5.7 + x * 4.1) * 0.07 + sin(y * 11 + z * 9) * 0.03;
    a.setXYZ(i, x * k * 1.25, y * k * 0.85, z * k);
  }
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ color: 0x8a807c, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 6; i++) {
    const o = new THREE.Mesh(g, m);
    o.visible = false;
    o.castShadow = true;
    scene.add(o);
    chunks.push(o);
  }
}
const chunk = (i, p, s) => {
  const o = chunks[i % 6];
  o.visible = true;
  o.position.copy(p);
  o.scale.setScalar(s);
  o.rotation.set(G.clock * 4 + i, G.clock * 3, i);
  smokeUp(p, 1, 0x6a605c, 0.6);
};

/* ───── 매 프레임 ───── */
let beat = 0;
export function updateRaid(dt) {
  burn(dt);
  G.doom = damp(G.doom || 0, /intro|fight/.test(RAID.st) && RAID.t > 0 && S.p.distanceTo(B.p) < 400 ? 1 : 0, 1.1, dt);
  if (RAID.st === 'off' && holes.length && !burns.length && holes.some(Boolean)) {
    // 불이 모두 꺼지면 외벽도 복구된 것으로 친다
    holes.fill(0);
    holeM.instanceMatrix.array.fill(0);
    holeM.instanceMatrix.needsUpdate = true;
  }
  teles.forEach((m, i) => i < teleN && (m.visible = false));
  chunks.forEach((m) => (m.visible = false));
  teleN = 0;
  if (RAID.st === 'off' || (S.mode !== 'play' && !net.live)) return pay();
  RAID.t += dt;
  const q = BOSS[RAID.k];
  if (!net.up) {
    for (const i of RAID.who) if (i !== net.id && !net.players.has(i)) request(i, 'leave', RAID.k); // 나간 사람은 뺀다
    if (RAID.st === 'off') return;
    if (RAID.st === 'lobby' && RAID.t > LOBBY) begin();
    if (RAID.st === 'intro' && RAID.t > INTRO) fight();
    if (RAID.st === 'intro' && [1, 1 - RAID.h].some((x) => RAID.t > x && RAID.t - dt <= x)) share(); // 참가자는 간부를 불러오느라 첫 프레임이 길어 시계가 0.1~0.3초 뒤처진다. 대면이 시작되고 1초 뒤에, 그리고 연출이 시작되기(1.2초) 전에 한 번 더 맞춘다
  }
  if (RAID.st === 'lobby') return;
  const talking = duoOn();
  if (B.duo && !talking) hush(); // 아래의 setCine 보다 먼저: 장면을 끄면 검은 띠도 걷힌다
  const film = mine() && S.mode === 'play' && !talking && (RAID.st === 'end' ? RAID.ok && (B.dry || RAID.t <= talkAt()) : RAID.t > CINE);
  setCine(film && RAID.t < B.cut + OUT, film && RAID.t < B.cut);
  if (B.mid && RAID.t > B.cut + OUT) B.mid = 0; // 폭주 컷이 끝났다
  G.raidP = /intro|fight/.test(RAID.st) || talking ? B.p : null; // 차가 멀찍이 선다
  if (/intro|fight/.test(RAID.st) && mine() !== B.in) mine() ? join() : (B.in = false);
  if (talking && B.in) duo();
  if (RAID.st === 'intro') intro(dt);
  if (B.q?.length && RAID.t > B.q[0][0]) voice(...B.q.shift().slice(1)); // 차례를 기다리는 말 [때, 사람, 글, 초]
  if (/intro|fight/.test(RAID.st)) lines();
  if (RAID.st === 'fight') {
    B.st = 'on';
    G.boss = mine() ? focus() : null;
    if (B.down > 0) B.down = Math.max(0, B.down - dt);
    B.at += dt;
    if (!net.up) {
      if (B.ph < 2 && B.hp < B.max * 0.5 && !(B.down > 0) && !M.s) {
        // 무릎을 꿇었거나 기믹을 푸는 중이면 그것이 끝난 뒤에 폭주한다: 포효가 보이고, 컷이 기믹을 가리지 않는다
        G.tellAll?.({ t: 'bp' });
        rage();
      }
      think(dt);
      if (!B.air) {
        B.p.addScaledVector(B.v, dt);
        road(B.p);
      }
      RAID.wreck = Math.min(100, RAID.wreck + dt * 0.1);
      if (RAID.wreck >= 100) win(false);
    } else if (!B.air) {
      B.p.addScaledVector(B.v, dt);
      B.p.lerp(B.tp, 1 - Math.exp(-6 * dt));
      if (B.at > B.w + 0.6) B.yaw += wrap(B.ty - B.yaw) * (1 - Math.exp(-8 * dt));
    }
    if (B.surge && B.at >= B.w) surge();
    for (let i = acts.length; i--; ) if (RAID.st === 'fight' && acts[i] && step(acts[i], dt)) acts.splice(i, 1);
    // 몸에 부딪히면 밀려난다
    const dx = S.p.x - B.p.x,
      dz = S.p.z - B.p.z,
      l = Math.hypot(dx, dz) || 0.01,
      R0 = B.rad * 0.72 + 0.3 - (slack = S.atk?.tgt === B ? 1 : Math.max(0, slack - dt * 2.5)); // 평타로 다리를 치는 동안에는 닿는 데까지 들어서게 두고(combat.js 의 lunge), 끝나면 천천히 도로 밀어낸다
    if (l < R0 && feet() < B.p.y + B.tall * 0.9 && S.p.y > B.p.y) {
      S.p.x = B.p.x + (dx / l) * R0;
      S.p.z = B.p.z + (dz / l) * R0;
    }
    if (RAID.st === 'fight') stepGim(dt);
    if ((beat -= dt) <= 0 && mine()) {
      // 심장 소리: 빌런이 다칠수록 빨라진다
      beat = B.ph > 1 ? 0.62 : 0.95;
      sfx('heart', null, B.ph > 1 ? 1.3 : 0.9);
    }
  }
  if (RAID.st === 'end') {
    B.at += dt;
    ending(dt);
  }
  if (RAID.st === 'intro') B.at = (B.at || 0) + dt;
  if (rig && RAID.st !== 'off') {
    rig.root.visible = RAID.st === 'intro' ? (q.way === 'portal' ? RAID.t > FALL - 0.1 : q.way === 'rise' ? RAID.t > FALL - 0.35 : RAID.t > 2.2) : !B.death && !hidden();
    if (!rig.root.visible) return;
    const landing = RAID.st === 'intro' && RAID.t < ROAR,
      yaw = G.cine === cine ? B.yaw + wrap(B.side - B.yaw) * (1 - ease((RAID.t - B.cut) / OUT)) : B.yaw; // 연출 동안에는 카메라가 있는 쪽을 보고 말한다: 등장과 폭주는 화면마다 그 영웅 쪽, 처치는 모두 같은 쪽
    rig.pose({ p: B.p, yaw, sp: B.air ? 0 : Math.hypot(B.v.x, B.v.z), act: landing ? 'jump' : B.act, at: landing ? (RAID.t < FALL ? 0.3 : 0.62 + Math.max(0, RAID.t - 3.4) * 0.7) : B.at, w: landing ? 0.6 : B.w, down: B.down, hurt: RAID.st === 'end' ? (RAID.ok ? 0.75 + 0.25 * clamp((RAID.t - fallAt()) / DROP + 1, 0, 1) : 0.75) : B.ph > 1 ? 0.75 : 0.25 * (1 - B.hp / B.max) }, dt);
    if (rig.step && RAID.st === 'fight') {
      _a.copy(B.p);
      dust(_a, 5, 2, 0.6);
      shock(_a, UP, 0.24, false);
      G.shake = Math.max(G.shake, clamp(0.32 - _a.distanceTo(S.p) / 90, 0, 0.3));
      sfx('stomp', _a, 0.6);
    }
    if (Math.random() < dt * (B.ph > 1 ? 14 : 5)) {
      rig.J.chest.getWorldPosition(_a);
      emit(_a.add(_b.set(rv() * q.rad * 0.8, rv() * q.rad, rv() * q.rad * 0.8)), _b.set(0, 1.5, 0), { c: q.c, size: B.ph > 1 ? 0.4 : 0.22, life: 1.1, add: 1, a: 0.8 });
    }
  }
}
const voice = (w, t, s) => mine() && S.mode === 'play' && talk(w, t, s);
export function rage() {
  B.ph = 2;
  // 숨을 들이켰다가(1초) 포효한다. 컷이 도는 동안에는 공격도 기믹도 시작하지 않는다
  Object.assign(B, { act: 'roar', at: 0, w: 1, long: HALF - 0.8, calm: RAID.t + HALF, surge: 1, air: null, said: 2 });
  acts.length = 0;
  B.p.y = 0;
  shock(B.p.clone(), UP, 1.5, false); // 폭주의 충격: 곁의 가로등, 신호등이 뽑혀 나간다(가까운 화면에서 얼굴 앞에 기둥이 끼지 않게)
  if (mine() && S.mode === 'play') {
    // 폭주 컷: 내 화면에서만 간부를 가까이 잡는다. 그동안 나는 다치지 않는다
    Object.assign(B, { mid: RAID.t, cut: RAID.t + HALF, side: roadSide() });
    S.iv = Math.max(S.iv, HALF + OUT);
  }
  const { half, back, radio } = LINE[RAID.k],
    h = read(half, 3.4, 6);
  voice(RAID.k + 10, half, h);
  if (back) {
    const b = back[G.me.ci],
      u = read(b, 2.6, 6);
    B.q = [[RAID.t + h + 0.3, G.me.ci, b, u], [RAID.t + h + u + 0.9, ...radio, 4.5]];
  }
  alarm(`${BOSS[RAID.k].ko}의 심장이 폭주합니다`, col());
  sfx('warn', B.p, 1.2);
}
// 포효가 터지는 순간 제 속성의 힘이 몸에서 솟구친다
function surge() {
  B.surge = 0;
  ring(_c.copy(B.p).setY(2), UP, 26, 1, col());
  flash(_c, col(), 5);
  surface(K.shell, _c.setY(B.tall * 0.5), { size: B.tall * 0.85, c: col(), life: 1.1 });
  surface(K.column, B.p, { size: 2.4, x: V(0, 24, 0), c: col(), life: 1.4 });
  bend(_c, 24, 1.4, 0.8);
  sfx('roar', _c, 2, 0.9);
  G.shake = Math.max(G.shake, 0.9);
}
// 방장이 0.1초마다 보내는 위치와 체력
export const bossWire = () => (RAID.st === 'fight' ? [B.p.x, B.p.z, wrap(B.yaw), B.v.x, B.v.z, Math.ceil(B.hp), B.max, RAID.wreck, B.ph, B.down].map((x) => +x.toFixed(2)) : 0);
export function gotBoss(b) {
  if (RAID.st !== 'fight' || !Array.isArray(b) || b.length !== 10 || !b.every((x) => num(x)) || b[6] <= 0) return;
  B.tp.set(b[0], 0, b[1]);
  if (B.p.distanceTo(B.tp) > 30 && !B.air) B.p.copy(B.tp);
  B.ty = b[2];
  B.v.set(clamp(b[3], -20, 20), 0, clamp(b[4], -20, 20));
  Object.assign(B, { hp: clamp(b[5], 0, b[6]), max: b[6], ph: b[8] > 1 ? 2 : 1 });
  if (!(b[9] > 0)) B.down = 0;
  RAID.wreck = clamp(b[7], 0, 100);
}
// 지도와 화면 글
export const raidPin = () => (/lobby|intro|fight/.test(RAID.st) ? [{ p: RAID.st === 'fight' ? B.p : RAID.p, c: '#' + col().toString(16).padStart(6, '0'), n: BOSS[RAID.k].ko }] : []).flatMap(gimPins);
export const lobbyText = (key) =>
  RAID.st !== 'lobby'
    ? ''
    : `레이드 모집  ${BOSS[RAID.k].ko} 레벨 ${RAID.lv}\n${[...RAID.who].map(nameOf).join(', ')}  ${RAID.who.size}/${MAXN}명\n${RAID.by === net.id ? `${key} 바로 시작` : mine() ? `${key} 참가 취소` : `${key} 참가`}   ${Math.max(0, Math.ceil(LOBBY - RAID.t))}초 뒤 자동 시작`;
// 참가 키 하나로 상황에 맞는 일을 한다
export const raidKey = () => {
  if (RAID.st === 'lobby') ask(RAID.by === net.id ? 'go' : mine() ? 'leave' : 'join');
  else if (/intro|fight/.test(RAID.st) && !mine()) ask('join');
};
