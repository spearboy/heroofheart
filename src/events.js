// 기지, 퀘스트, 무작위 범죄, 치안. 방장이 진행하고 모두에게 알린다
import * as THREE from 'three';
import { $, G, HH, PI, S, UP, V, clamp, sin, cos } from './core.js';
import { BASES, EDGE, N, PITCH, ZONES, h01, shore, wet, zoneAt } from './city.js';
import { scene } from './view.js';
import { cars, evCar, freeCar, callCar } from './cars.js';
import { alive, clearFoes, foes, party, spawnFoe } from './foes.js';
import { day, night } from './time.js';
import { D, gain, me, save } from './stats.js';
import { crowd, react } from './people.js';
import { net } from './net.js';
import { msg } from './hud.js';
import { noise, tone } from './audio.js';
import { shock } from './impact.js';
import { burst, fire, flash, ring, smokeUp } from './fx.js';
import { box, cyl, join, orb, paint, rbox, ringG } from './geo.js';
import { hitFx } from './combat.js';
import { Slots } from './pool.js';
import { forEvent, forFoe, loot } from './craft.js';
import { RAID, raidPin } from './raid.js';
import { beamMat } from './orbs.js';

export const law = new Array(16).fill(70); // 구역별 치안 0~100
export const lawHere = () => law[zoneAt(S.p.x, S.p.z)];
export const EV = [];
export const KIND = {
  terror: { ko: '테러 발생', c: 0xff4a3a, T: 170, xp: 70, up: 9, dn: 12 },
  jack: { ko: '차량 탈취', c: 0xffa23a, T: 200, xp: 80, up: 9, dn: 9 },
  raid: { ko: '은신처 소탕', c: 0xff5f8a, T: 300, xp: 110, up: 7, dn: 2 },
  chase: { ko: '도주 차량 추격', c: 0xffa23a, T: 240, xp: 115, up: 7, dn: 2 },
  patrol: { ko: '옥상 순찰', c: 0x5ad0ff, T: 210, xp: 80, up: 5, dn: 1 },
  relief: { ko: '긴급 배달', c: 0x8dff9a, T: 80, xp: 70, up: 5, dn: 1 },
};
const QK = ['raid', 'chase', 'patrol', 'relief'];
let id = 1,
  next = 75;
export const conf = { crime: true }; // 점검에서 무작위 사건을 끌 수 있다
export const nearestBase = (p) => BASES.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a));
// 기지마다 날마다 바뀌는 임무 세 가지
export const offers = (z) =>
  [0, 1, 2].map((i) => {
    const k = QK[(((h01(z, day(), 900) * 4) | 0) + i) % 4],
      lv = 1 + ((h01(z, day(), 910 + i) * 3) | 0);
    return { k, lv, xp: Math.round(KIND[k].xp * (0.7 + lv * 0.3)) };
  });
const site = (p, r0, r1) => {
  // 플레이어 근처 블록의 모서리 보도
  for (let k = 0; k < 40; k++) {
    const i = clamp(Math.round(p.x / PITCH) + Math.round((Math.random() * 2 - 1) * r1), -N, N),
      j = clamp(Math.round(p.z / PITCH) + Math.round((Math.random() * 2 - 1) * r1), -N, N),
      x = i * PITCH + (Math.random() < 0.5 ? 15.4 : -15.4),
      z = j * PITCH + (Math.random() < 0.5 ? 15.4 : -15.4),
      d = Math.hypot(x - p.x, z - p.z);
    if (d > r0 * PITCH && !wet(i, j)) return V(x, 0.12, z);
  }
  const v = V(Math.round(p.x / PITCH) * PITCH + 15.4, 0.12, Math.round(p.z / PITCH) * PITCH + 15.4);
  shore(v);
  return v;
};
const gang = (e, n) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2,
      type = i === 0 && n >= 5 ? 2 : i % 2;
    spawnFoe(type, e.p.x + sin(a) * (1.4 + n * 0.2), e.p.z + cos(a) * (1.4 + n * 0.2), e.id, e.lv);
  }
};
export function begin(k, p, z, lv = 1, quest = false) {
  const q = KIND[k],
    solo = party() === 1,
    e = { id: id++, k, p: p.clone(), z, lv, quest, T: q.T * (solo ? 1.15 : 0.9), t: 0, st: 'run', n: 0, pts: [], grip: 0, car: false };
  if (k === 'terror' || k === 'raid') {
    gang(e, (solo ? 3 : 3 + party()) + (k === 'raid' ? 1 : 0) + ((lv / 2) | 0));
    e.st = 'fight';
  }
  if (k === 'jack' || k === 'chase') {
    if (evCar().ev) return null;
    callCar(e.id, p);
    e.car = true;
    e.grip = 40;
  }
  if (k === 'patrol')
    for (let i = 0; i < 5; i++) {
      const s = site(i ? e.pts[i - 1] : p, 1, 2.4);
      e.pts.push(s.setY(8 + h01(i, e.id, 77) * 14));
    }
  if (k === 'relief') e.pts.push(site(p, 4, 7));
  if (e.pts.length) e.p.copy(e.pts[0]);
  EV.push(e);
  tell('new', e);
  return e;
}
const tell = (w, e, ok) => {
  note(w, e, ok);
  G.tellAll?.({ t: 'ev', w, id: e.id, k: e.k, z: e.z, lv: e.lv, q: +e.quest, ok: +!!ok });
};
// 모든 참가자에게 같은 알림과 보상
export function note(w, e, ok) {
  const q = KIND[e.k];
  if (!q) return;
  if (w === 'new') {
    alarm(`${ZONES[e.z]?.ko || ''} ${q.ko}`, q.c);
    tone(e.quest ? 520 : 760, e.quest ? 780 : 380, 0.4, 'triangle', 0.14);
    if (!e.quest) setTimeout(() => tone(760, 380, 0.4, 'triangle', 0.14), 450);
  } else if (ok) {
    const xp = Math.round(q.xp * (0.7 + e.lv * 0.3) * (lawHere() > 80 ? 1.15 : lawHere() < 30 ? 0.7 : 1)),
      up = gain(xp);
    alarm(`${q.ko} 해결  경험치 +${xp}`, 0x8dff9a);
    if (up) setTimeout(levelUp, 700);
    loot(forEvent(e.k, e.lv, e.quest));
    tone(523, 1046, 0.35, 'triangle', 0.14);
    save();
  } else {
    alarm(`${q.ko} 실패${e.quest ? '' : '  치안이 떨어졌습니다'}`, 0xff4a3a);
    tone(300, 90, 0.6, 'sawtooth', 0.1);
  }
}
export function levelUp() {
  alarm(`레벨 ${me().lv}  보너스 스탯을 얻었습니다`, 0xffd76a);
  tone(660, 1320, 0.5, 'triangle', 0.14);
  ring(S.p, UP, 4, 0.8, 0xffd76a);
  for (let i = 0; i < 3; i++) burst(S.p, 16, { c: i ? 0xffd76a : 0xffffff, sp: 4 + i * 3, size: 0.12, life: 1, add: 1 });
}
let alT = 0;
export function alarm(t, c = 0xffffff) {
  $('alert').textContent = t;
  $('alert').style.color = '#' + c.toString(16).padStart(6, '0');
  $('alert').style.opacity = 1;
  alT = 4.5;
}
function finish(e, ok) {
  const q = KIND[e.k];
  EV.splice(EV.indexOf(e), 1);
  law[e.z] = clamp(law[e.z] + (ok ? q.up : -q.dn), 0, 100);
  if (e.car && evCar().ev === e.id) freeCar();
  if (!ok && e.k === 'terror') {
    // 폭발
    shock(e.p, UP, 1.8);
    boom(e.p);
    G.tellAll?.({ t: 'boom', p: e.p.toArray() });
  }
  if (!ok || e.k !== 'terror') clearFoes(e.id);
  tell('end', e, ok);
}
export function boom(p) {
  fire(p, 70, 8, 1.1, 9);
  smokeUp(p, 26, 0x3a363e, 1.8);
  flash(p, 0xff9040, 4);
  ring(p, UP, 14, 0.8, 0xffb070);
  noise(1.6, 160, 0.9);
  G.shake = Math.max(G.shake, clamp(1.4 - p.distanceTo(S.p) / 90, 0, 1));
}
G.foeDown = (f) => {
  const w = { t: 'xp', x: [9, 10, 28][f.r.type] + f.lv * 2, y: f.r.type };
  if (gain(w.x)) levelUp();
  loot(forFoe(w.y));
  G.tellAll?.(w);
};

/* ───── 힘겨루기 ───── */
export const jackCar = () => (evCar().ev && !evCar().won ? evCar() : null);
export function startTug(c) {
  if (!c.ev || c.won) return false;
  S.tug = 1;
  alarm('마우스 왼쪽 버튼을 연타해 차를 멈추세요', 0xffa23a);
  noise(0.3, 400, 0.5);
  return true;
}
export function yank() {
  if (!S.tug) return;
  const a = 3.7 * D.tug * 0.6;
  S.yank = 0.16;
  if (net.up) G.tell({ t: 'tug', a: +a.toFixed(2) });
  else tugBy(a);
  noise(0.08, 900, 0.25);
  tone(180, 120, 0.08, 'square', 0.05);
}
export const tugBy = (a) => {
  const e = EV.find((q) => q.car);
  if (e && e.st === 'run') e.grip = Math.min(100, e.grip + a);
};
function tugStep(dt) {
  if (!S.tug) return;
  const c = jackCar(),
    e = EV.find((q) => q.car);
  S.yank = Math.max(0, (S.yank || 0) - dt);
  if (!c || !e) {
    S.tug = 0;
    return;
  }
  if (S.down > 0 || S.sink > 0) {
    S.tug = 0;
    return;
  }
  const t = c.b.translation(),
    dx = t.x - S.p.x,
    dz = t.z - S.p.z,
    l = Math.hypot(dx, dz) || 1;
  S.face = Math.atan2(dx, dz);
  // 사슬이 팽팽해지면 끌려가며 발로 버틴다
  const v = c.b.linvel(),
    k = l > 7.5 ? 1 : 0;
  S.v.x += ((dx / l) * Math.max(Math.hypot(v.x, v.z), (l - 7.5) * 4) * k - S.v.x) * Math.min(1, dt * 7);
  S.v.z += ((dz / l) * Math.max(Math.hypot(v.x, v.z), (l - 7.5) * 4) * k - S.v.z) * Math.min(1, dt * 7);
  S.dash = 0.05;
  S.drag = Math.hypot(S.v.x, S.v.z);
  G.shake = Math.max(G.shake, 0.12 + S.yank);
  if (e.grip <= 0 || l > 60) {
    S.tug = 0;
    alarm('사슬이 끊어졌습니다. 다시 던지세요', 0xff4a3a);
    noise(0.3, 1600, 0.5);
    if (!net.up) e.grip = 40;
  }
}

/* ───── 매 프레임 ───── */
const who = () => [S, ...[...net.players.values()].map((q) => q.R.S)];
export function updateEvents(dt) {
  if (alT > 0 && (alT -= dt) <= 0) $('alert').style.opacity = 0;
  tugStep(dt);
  marks(dt);
  if (net.up || (S.mode !== 'play' && !net.live)) return;
  // 무작위 범죄: 혼자면 드물고, 여럿이면 잦다. 밤과 치안이 낮은 곳에서 늘어난다
  const solo = party() === 1;
  if (conf.crime && RAID.st === 'off' && (next -= dt * (1 + night() * 0.35 + (lawHere() < 40 ? 0.3 : 0))) <= 0) {
    next = (solo ? 170 : 105 - party() * 7) * (0.8 + Math.random() * 0.5);
    if (EV.filter((e) => !e.quest).length < (solo ? 1 : 2)) {
      const h = who()[(Math.random() * party()) | 0],
        p = site(h.p, 1.6, 3.2);
      begin(Math.random() < 0.5 && !evCar().ev ? 'jack' : 'terror', p, zoneAt(p.x, p.z), 1 + (((me().lv - 1) / 4) | 0));
    }
  }
  for (const e of [...EV]) {
    e.t += dt;
    const mine = foes.filter((f) => f.ev === e.id && alive(f));
    if (e.st === 'fight') {
      if (mine.length) e.p.copy(mine[0].p);
      if (!mine.length && e.t > 0.5) {
        finish(e, true);
        continue;
      }
    }
    if (e.car && e.st === 'run') {
      const c = evCar(),
        t = c.b.translation(),
        v = c.b.linvel(),
        pulled = S.tug || [...net.players.values()].some((q) => q.R.S.tug);
      e.p.set(t.x, 0.1, t.z);
      e.z = zoneAt(t.x, t.z);
      if (e.grip >= 100);
      else if (pulled) e.grip -= dt * (9 + e.lv * 1.6) * (solo ? 1 : 1.35);
      else e.grip += (40 - e.grip) * Math.min(1, dt);
      c.pull = pulled ? clamp(e.grip / 100, 0, 1) : 0;
      if (e.grip >= 100) {
        // 멈춘 차에서 일당이 내린다
        e.st = 'fight';
        e.t = Math.min(e.t, e.T - 80);
        c.won = true;
        c.alarm = 6;
        c.smoke = 12;
        S.tug = 0;
        shock(e.p, UP, 0.7);
        const n = solo ? 3 : 2 + party(),
          yaw = Math.atan2(v.x, v.z);
        for (let i = 0; i < n; i++) spawnFoe(i === 2 && e.lv > 1 ? 2 : i % 2, t.x + (i % 2 ? 2 : -2) * cos(yaw) + rnd1(), t.z + (i % 2 ? 2 : -2) * sin(yaw) + i * 0.6, e.id, e.lv).wake = true;
        alarm('차가 멈췄습니다! 일당이 내립니다', 0xffd76a);
        G.tellAll?.({ t: 'stop' });
      }
    }
    if (e.pts.length) {
      const g = e.pts[e.n];
      e.p.copy(g);
      if (who().some((h) => h.p.distanceTo(g) < (e.k === 'patrol' ? 7 : 4))) {
        ring(g, UP, 5, 0.6, KIND[e.k].c);
        burst(g, 26, { c: KIND[e.k].c, sp: 6, size: 0.14, life: 0.8, add: 1 });
        tone(600 + e.n * 90, 1100 + e.n * 90, 0.2, 'triangle', 0.12);
        if (++e.n >= e.pts.length) {
          finish(e, true);
          continue;
        }
      }
    }
    if (e.t > e.T) finish(e, false);
  }
}
const rnd1 = () => (Math.random() - 0.5) * 0.6;

/* ───── 기지 ───── */
export const atBase = () => {
  const b = nearestBase(S.p);
  return S.ground && Math.hypot(b.x - S.p.x, b.z + 9.2 - S.p.z) < 4.2 && S.p.y < 3 ? b : null;
};
export function accept(b, i) {
  if (EV.some((e) => e.quest)) return msg('이미 진행 중인 임무가 있습니다');
  if (RAID.st !== 'off') return msg('레이드가 끝난 뒤에 맡을 수 있습니다');
  if (net.up) return G.tell({ t: 'q', z: b.zone, i });
  const o = offers(b.zone)[i];
  if (!o) return;
  const p = site(V(b.x, 0, b.z), 1.5, 3),
    e = begin(o.k, p, b.zone, o.lv, true);
  if (!e) msg('지금은 그 임무를 맡을 수 없습니다');
}
let beams = [];
export function initEvents() {
  const g = join(
    rbox('#3b3f4e', 5.2, 0.22, 3.4, 0.05, 0, 0.1, 9.2),
    rbox('#23252f', 1.5, 1.05, 0.7, 0.06, 0, 0.7, 8.9),
    box('#7fe9ff', 1.3, 0.05, 0.55, 0, 1.24, 8.9),
    [-2.3, 2.3].flatMap((x) => [rbox('#d8dbe4', 0.28, 3.6, 0.28, 0.06, x, 1.8, 7.9), orb('#7fe9ff', 0.17, x, 3.75, 7.9)]),
    rbox('#d8dbe4', 5.2, 0.24, 1.6, 0.05, 0, 3.3, 7.9),
    ringG('#7fe9ff', 1.5, 0.05, 0, 0.24, 9.4),
    ringG('#8a90a2', 4.2, 0.09, 0, 7.1, 0),
    [0, 1, 2, 3].map((i) => box('#ffd76a', 0.25, 0.06, 1.6, sin((i * PI) / 2) * 3, 7.08, cos((i * PI) / 2) * 3)),
    cyl('#9aa0b0', 0.09, 0.05, 6, 4.6, 10, -3, 8),
    orb('#ff5a4a', 0.14, 4.6, 13.05, -3),
    [-8.5, 8.5].flatMap((x) => [rbox('#5a5566', 1.8, 0.5, 5, 0.06, x, 0.3, 0), orb('#4f8550', 0.75, x, 0.95, -1.4, 1, 0.8, 1), orb('#5f9a58', 0.65, x, 0.9, 1.2, 1, 0.8, 1)]),
    [-1, 1].flatMap((x) => Array.from({ length: 5 }, (_, i) => cyl('#c9ccd6', 0.07, 0.07, 0.8, x * (3 + i * 1.6), 0.5, 12.6, 8))),
  );
  const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 }), BASES.length),
    h = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.42).scale(0.8, 1.2, 0.8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 2, 2.4) }), BASES.length),
    M = new THREE.Matrix4();
  BASES.forEach((b, i) => {
    h.setMatrixAt(i, M.makeTranslation(b.x, 2.3, b.z + 8.9));
  });
  m.castShadow = m.receiveShadow = true;
  const s = new Slots(m, true, 450);
  BASES.forEach((b, i) => s.set(i, M.makeTranslation(b.x, 0.1, b.z)));
  h.frustumCulled = false;
  scene.add(m, h);
  beams = Array.from({ length: 4 }, () => {
    const q = new THREE.Group(),
      ring = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    q.add(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 130, 18, 1, true).translate(0, 65, 0), beamMat(0xffffff, 130)), new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.05, 6, 48).rotateX(PI / 2), ring));
    q.visible = false;
    scene.add(q);
    return q;
  });
}
function marks() {
  beams.forEach((b, i) => {
    const e = EV[i];
    b.visible = !!e;
    if (!e) return;
    b.position.copy(e.p);
    b.children[0].material.uniforms.c.value.set(KIND[e.k].c);
    b.children[1].material.color.set(KIND[e.k].c);
    b.children[1].scale.setScalar(e.k === 'patrol' ? 3.2 : 1 + sin(G.clock * 4) * 0.12);
  });
}
// 지도 표식
export const pins = () => [
  ...BASES.map((b) => ({ p: b, c: '#7fe9ff', n: '기지', base: true })),
  ...raidPin(),
  ...EV.map((e) => ({ p: e.p, c: '#' + KIND[e.k].c.toString(16).padStart(6, '0'), n: KIND[e.k].ko })),
];
// keep: 레이드가 시작될 때는 사건만 치운다
export const resetEvents = (keep) => {
  if (!keep) G.raidStop?.();
  for (const e of EV) clearFoes(e.id);
  EV.length = 0;
  clearFoes();
  freeCar();
  next = 75;
};
export const evState = () => ({ next, id });
/* 치안이 낮으면 지나가던 시민이 돌을 던진다 */
let grudge = 3;
export function updateLaw(dt) {
  const L = lawHere();
  if (S.mode !== 'play' || (grudge -= dt) > 0) return;
  grudge = 1;
  if (L > 80) {
    const p = crowd.find((q) => (q.st === 'walk' || q.st === 'idle') && q.p.distanceTo(S.p) < 12);
    if (p && Math.random() < 0.12) react(p, S.p, 0.05);
  }
  if (L >= 45 || S.gasp > 0 || S.down > 0) return;
  const C = crowd.filter((q) => !q.r.gentle && !q.parcel && (q.st === 'walk' || q.st === 'idle' || q.st === 'gawk') && q.p.distanceTo(S.p) < 17 && q.p.distanceTo(S.p) > 2.5);
  if (!C.length || Math.random() > (0.5 - L / 100) * 0.9 + 0.08) return;
  const p = C[(Math.random() * C.length) | 0];
  Object.assign(p, { st: 'throw', t: 0, thrown: false, cross: null });
  p.v.set(0, 0, 0);
}
