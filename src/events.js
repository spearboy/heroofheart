// 기지, 퀘스트, 무작위 범죄, 치안. 방장이 진행하고 모두에게 알린다
import * as THREE from 'three';
import { $, G, HH, PI, S, UP, V, clamp, sin, cos } from './core.js';
import { BASES, EDGE, N, PITCH, ZONES, h01, shore, wet, zoneAt } from './city.js';
import { scene } from './view.js';
import { cars, evCar, freeCar, callCar } from './cars.js';
import { alive, clearFoes, foes, party, spawnFoe } from './foes.js';
import { FOE } from './foeKinds.js';
import { T as SKY, day, night } from './time.js';
import { D, gain, me, save } from './stats.js';
import { applaud, crowd, home, react } from './people.js';
import { CAST } from './jobs.js';
import { net } from './net.js';
import { msg } from './hud.js';
import { sfx } from './audio.js';
import { shock } from './impact.js';
import { burst, fire, flash, ring, smokeUp } from './fx.js';
import { box, cyl, join, orb, paint, rbox, ringG } from './geo.js';
import { hitFx } from './combat.js';
import { Slots } from './pool.js';
import { forEvent, forFoe, loot } from './craft.js';
import { RAID, raidPin } from './raid.js';
import { beamMat } from './orbs.js';
import { CLUE, partOf } from './story.js';
import { gotClue, next as chapter } from './tale.js';
import { enter, from, goalText, mark, next as stepOn, played, showMission, stepMission } from './mission.js';
export { goalText, played };

export const law = new Array(16).fill(70); // 구역별 치안 0~100
export const lawHere = () => law[zoneAt(S.p.x, S.p.z)];
export const EV = [];
export const KIND = {
  terror: { ko: '헬의 습격', c: 0xff4a3a, T: 170, xp: 70, up: 9, dn: 12 },
  jack: { ko: '헬의 차량 탈취', c: 0xffa23a, T: 200, xp: 80, up: 9, dn: 9 },
  raid: { ko: '헬 은신처 소탕', c: 0xff5f8a, T: 300, xp: 110, up: 7, dn: 2 },
  chase: { ko: '헬의 운반차 추격', c: 0xffa23a, T: 240, xp: 115, up: 7, dn: 2 },
  patrol: { ko: '옥상 순찰', c: 0x5ad0ff, T: 210, xp: 80, up: 5, dn: 1 },
  relief: { ko: '긴급 배달', c: 0x8dff9a, T: 80, xp: 70, up: 5, dn: 1 },
  story: { ko: '이야기 임무', c: 0xffd76a, T: 1200, xp: 130, up: 7, dn: 1 }, // 단계가 이어지는 임무. mission.js 가 진행한다
  // 거리의 작은 사건: 짧고 보상은 작지만 시민이 눈앞에서 고마워한다
  mug: { ko: '골목 강도', c: 0xff8a5a, T: 80, xp: 34, up: 4, dn: 4 }, // 졸개 둘이 시민을 둘러쌌다. 쓰러뜨리면 풀려난다
  lost: { ko: '놓친 풍선', c: 0xffd76a, T: 100, xp: 22, up: 3, dn: 0 }, // 아이가 놓친 풍선이 높이 걸렸다. 닿으면 되찾아 준다
};
// 단서 임무: 이야기에서 다음으로 쫓는 간부의 임무. cl = [간부, 몇째 조각]
export const clueOk = (c) => (Array.isArray(c) && c.length === 2 && Number.isInteger(c[0]) && Number.isInteger(c[1]) && CLUE[c[0]]?.q[c[1]] ? c : null),
  evName = (e) => (e.cl ? CLUE[e.cl[0]].q[e.cl[1]][1] : KIND[e.k].ko);
const QK = ['raid', 'chase', 'patrol', 'relief'];
let id = 1,
  next = 75,
  small = 40; // 작은 사건까지 남은 시간
export const conf = { crime: true }; // 점검에서 무작위 사건을 끌 수 있다
export const nearestBase = (p) => BASES.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a));
// 함께 하는 사람끼리 같은 자리에 겹쳐 서지 않게 참가 번호마다 옆으로 비키는 거리(혼자와 방장은 0)
export const aside = () => ((net.id + 1) >> 1) * (net.id & 1 ? 1.4 : -1.4);
// 기지마다 날마다 바뀌는 임무 세 가지
export const offers = (z) =>
  [0, 1, 2].map((i) => {
    const k = QK[(((h01(z, day(), 900) * 4) | 0) + i) % 4],
      lv = 1 + ((h01(z, day(), 910 + i) * 3) | 0);
    return { k, lv, xp: Math.round(KIND[k].xp * (0.7 + lv * 0.3)) };
  });
export const site = (p, r0, r1) => {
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
/* ───── 무리: 영웅들의 레벨과 사람 수로 종류, 수, 지원병을 정한다 ───── */
// 적의 레벨. 1 부터 13 쯤까지이고, 임무는 난이도 하나에 0.4 씩 더 세다
export const foeLv = (e) => {
  const L = [me().lv, ...[...net.players.values()].map((q) => q.lv || 1)];
  return 1 + (L.reduce((a, b) => a + b, 0) / L.length - 1) / 4 + (e.quest ? (e.lv - 1) * 0.4 : 0);
};
export const size = (L) => Math.min(9, 2.7 + Math.min(L, 6) * 0.25 + (party() - 1) * 1.7);
function pickKinds(L, n) {
  const fly = [G.me.ci, ...[...net.players.values()].map((q) => q.R.ci)].includes(1), // 나는 영웅이 있으면 쏘는 적이 는다
    cap = Math.max(1, Math.ceil(n / 3)),
    got = FOE.map(() => 0),
    out = [];
  while (out.length < n) {
    const w = FOE.map((k, i) => (k.min > L || got[i] >= (i === 6 ? 1 + (party() > 2) : i === 0 ? cap + 1 : cap) ? 0 : k.w * (k.far && fly ? 2 : 1)));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    const i = r > 0 ? w.findIndex((x) => (r -= x) < 0) : 0;
    got[Math.max(i, 0)]++;
    out.push(Math.max(i, 0));
  }
  return out;
}
// far 이면 길을 따라 떨어진 곳에서 한꺼번에 달려온다
export function gang(e, n, far = false) {
  const L = foeLv(e),
    K = pickKinds(L, Math.round(n)),
    dry = (x, z) => !wet(Math.round(x / PITCH), Math.round(z / PITCH)),
    way = (l) => {
      // 찻길 위의 자리. 네 방향 가운데 물이 아닌 쪽
      const q = (Math.random() * 4) | 0,
        cx = (Math.floor(e.p.x / PITCH) + 0.5) * PITCH,
        cz = (Math.floor(e.p.z / PITCH) + 0.5) * PITCH;
      for (let i = 0; i < 4; i++) {
        const a = ((q + i) * PI) / 2,
          s = Math.round(sin(a)),
          c = Math.round(cos(a)),
          p = s ? V(e.p.x + s * l, 0, cz) : V(cx, 0, e.p.z + c * l);
        if (dry(p.x, p.z)) return p;
      }
      return e.p.clone();
    },
    from = far && way(26);
  if (e.lead && (!e.late || !e.wv)) {
    K[0] = 7; // 행동대장은 사건에 하나. 처음부터 있거나 마지막 지원병과 함께 온다
    e.lead = false;
  }
  K.forEach((type, i) => {
    const a = (i / K.length) * PI * 2 + Math.random() * 0.5,
      r = far ? 1.5 + Math.random() * 3 : FOE[type].far ? 7 + Math.random() * 4 : 3 + Math.random() * 3,
      p = type === 6 ? way(27) : from || e.p,
      f = spawnFoe(type, p.x + sin(a) * (type === 6 ? 1.5 : r), p.z + cos(a) * (type === 6 ? 1.5 : r), e.id, L);
    if (f && far) f.wake = true;
  });
}
export const waves = (e) => {
  const L = foeLv(e);
  e.wv = 2 + (party() > 1) + (e.k === 'raid' && L >= 2); // 처음 만나는 소탕은 다른 싸움만큼만 길다
  e.late = Math.random() < 0.5;
  e.lead = L >= FOE[7].min && Math.random() < 0.35 + L * 0.06 + (party() - 1) * 0.15;
};
export function begin(k, p, z, lv = 1, quest = false, cl = null) {
  const q = KIND[k],
    solo = party() === 1,
    e = { id: id++, k, p: p.clone(), z, lv, quest, cl, T: q.T * (solo ? 1.15 : 0.9), t: 0, st: 'run', n: 0, pts: [], grip: 0, car: false };
  if (k === 'terror' || k === 'raid') {
    waves(e);
    gang(e, size(foeLv(e)));
    e.st = 'fight';
  }
  if (k === 'jack' || k === 'chase') {
    if (evCar().ev) return null;
    callCar(e.id, p);
    e.car = true;
    e.grip = 40;
  }
  if (k === 'story') {
    const o = EV.find((x) => x.id === evCar().ev); // 사건 차는 한 대뿐이라 이야기에 내준다
    if (o) (EV.splice(EV.indexOf(o), 1), clearFoes(o.id), freeCar());
    enter(e, from(cl));
  }
  if (k === 'patrol')
    for (let i = 0; i < 5; i++) {
      const s = site(i ? e.pts[i - 1] : p, 1, 2.4);
      e.pts.push(s.setY(8 + h01(i, e.id, 77) * 14));
    }
  if (k === 'relief') e.pts.push(site(p, 4, 7));
  if (k === 'mug') {
    // 졸개 둘이 시민을 마주 보고 선다. 지원병은 없다
    for (const s of [-1, 1]) {
      const f = spawnFoe(s < 0 ? 0 : 4, p.x + s * 1.25, p.z + 1.1, e.id, foeLv(e));
      if (f) f.yaw = Math.atan2(p.x - f.p.x, p.z - f.p.z);
    }
    e.st = 'fight';
  }
  if (k === 'lost') e.pts.push(p.clone().setY(7 + Math.random() * 6));
  if (e.pts.length) e.p.copy(e.pts[0]);
  EV.push(e);
  tell('new', e);
  return e;
}
const tell = (w, e, ok) => {
  note(w, e, ok);
  G.tellAll?.({ t: 'ev', w, id: e.id, k: e.k, z: e.z, lv: e.lv, q: +e.quest, ok: +!!ok, c: e.cl || 0 });
};
// 모든 참가자에게 같은 알림과 보상
export function note(w, e, ok) {
  const q = KIND[e.k];
  if (!q) return;
  if (w === 'more') {
    alarm('헬의 지원병이 몰려옵니다', 0xff7a3a);
    sfx('horn', null, 0.8, 0.75);
  } else if (w === 'new') {
    alarm(`${e.k === 'story' ? '이야기 임무 ' : e.cl ? '단서 임무 ' : ZONES[e.z]?.ko || ''} ${evName(e)}`, q.c);
    sfx(e.quest ? 'quest' : 'alert');
  } else if (ok) {
    const xp = Math.round(q.xp * (0.7 + e.lv * 0.3) * (lawHere() > 80 ? 1.15 : lawHere() < 30 ? 0.7 : 1)),
      up = gain(xp),
      a = ACT.get(e.id);
    if (a) a.ok = true;
    applaud(a?.at || e.p || EV.find((x) => x.id === e.id)?.p || S.p); // 지켜보던 시민들의 박수
    alarm(`${evName(e)} 해결  경험치 +${xp}`, 0x8dff9a);
    if (e.cl) gotClue(e.cl[0]);
    if (up) setTimeout(levelUp, 700);
    loot(forEvent(e.k, e.lv, e.quest));
    sfx('win');
    save();
  } else {
    alarm(`${evName(e)} 실패${e.k === 'story' ? (net.up ? '  방장이 다시 맡으면 이 대목부터 이어집니다' : '  기지에서 다시 맡으면 이 대목부터 이어집니다') : e.quest ? '' : '  치안이 떨어졌습니다'}`, 0xff4a3a);
    sfx('fail');
  }
}
export function levelUp() {
  alarm(`레벨 ${me().lv}  보너스 스탯을 얻었습니다`, 0xffd76a);
  sfx('level');
  ring(S.p, UP, 4, 0.8, 0xffd76a);
  for (let i = 0; i < 3; i++) burst(S.p, 16, { c: i ? 0xffd76a : 0xffffff, sp: 4 + i * 3, size: 0.12, life: 1, add: 1 });
}
let alT = 0;
export function alarm(t, c = 0xffffff) {
  $('alert').textContent = t;
  $('alert').style.color = '#' + c.toString(16).padStart(6, '0');
  $('alert').style.opacity = 1;
  $('zone').classList.toggle('on', false); // 구역 이름과 포개지지 않게 알림이 먼저다
  alT = 4.5;
}
export function finish(e, ok) {
  const q = KIND[e.k];
  if (e.k === 'story') mark(e, ok);
  EV.splice(EV.indexOf(e), 1);
  law[e.z] = clamp(law[e.z] + (ok ? q.up : -q.dn), 0, 100);
  if (evCar().ev === e.id) freeCar();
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
  sfx('bigboom', p, 1.4);
  G.shake = Math.max(G.shake, clamp(1.4 - p.distanceTo(S.p) / 90, 0, 1));
}
G.foeDown = (f) => {
  const w = { t: 'xp', x: Math.round(FOE[f.r.type].xp + f.lv * 1.2), y: f.r.type };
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
  sfx('hook' + G.me.ci);
  return true;
}
export function yank() {
  if (!S.tug) return;
  const a = 3.7 * D.tug * 0.6;
  S.yank = 0.16;
  if (net.up) G.tell({ t: 'tug', a: +a.toFixed(2) });
  else tugBy(a);
  sfx('reel' + G.me.ci, null, 1.5);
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
    sfx('snapoff');
    if (!net.up) e.grip = 40;
  }
}

/* ───── 매 프레임 ───── */
const who = () => [S, ...[...net.players.values()].map((q) => q.R.S)];
export function updateEvents(dt) {
  if (alT > 0 && (alT -= dt) <= 0) $('alert').style.opacity = 0;
  tugStep(dt);
  marks(dt);
  showMission(dt);
  actors();
  if (net.up || (S.mode !== 'play' && !net.live)) return;
  // 무작위 범죄: 혼자면 드물고, 여럿이면 잦다. 밤과 치안이 낮은 곳에서 늘어난다
  const solo = party() === 1,
    calm = G.tale || (me().tut != null && me().play < 240); // 이야기 장면이 도는 동안과, 새 칸에서 첫 임무를 맡기 전(길어도 4분)에는 사건을 띄우지 않는다: 장면이 끝나자마자 알림이 구역 이름과 겹쳐 떴다
  if (conf.crime && !calm && RAID.st === 'off' && !EV.some((e) => e.k === 'story') && (small -= dt * (1 + night() * 0.3)) <= 0) {
    // 작은 사건은 큰 사건이 없을 때 가까운 곳에서. 풍선은 맑은 낮에만
    small = 75 + Math.random() * 70;
    if (!EV.some((e) => !e.quest)) {
      const p = site(who()[(Math.random() * party()) | 0].p, 0.9, 1.8);
      begin(night() < 0.25 && SKY.rain < 0.2 && Math.random() < 0.5 ? 'lost' : 'mug', p, zoneAt(p.x, p.z), 1 + (((me().lv - 1) / 4) | 0));
    }
  }
  if (conf.crime && !calm && RAID.st === 'off' && !EV.some((e) => e.k === 'story') && (next -= dt * (1 + night() * 0.35 + (lawHere() < 40 ? 0.3 : 0))) <= 0) {
    next = (solo ? 170 : 105 - party() * 7) * (0.8 + Math.random() * 0.5);
    if (EV.filter((e) => !e.quest).length < (solo ? 1 : 2)) {
      const h = who()[(Math.random() * party()) | 0],
        p = site(h.p, 1.6, 3.2);
      begin(Math.random() < 0.5 && !evCar().ev ? 'jack' : 'terror', p, zoneAt(p.x, p.z), 1 + (((me().lv - 1) / 4) | 0));
    }
  }
  for (const e of [...EV]) {
    e.t += dt;
    if (e.k === 'story' && stepMission(e, dt)) {
      if (e.t > e.T && EV.includes(e)) finish(e, false);
      continue;
    }
    const mine = foes.filter((f) => f.ev === e.id && alive(f));
    if (e.st === 'fight') {
      if (mine.length && !e.pts.length) e.p.copy(mine[0].p);
      if (e.wv > 0 && mine.length <= 1 + (party() > 1) && e.t > 0.5) {
        e.wv--;
        e.t = Math.min(e.t, Math.max(1, e.T - 100));
        gang(e, size(foeLv(e)), true);
        tell('more', e);
      } else if (!mine.length && e.t > 0.5) {
        e.k === 'story' ? stepOn(e) : finish(e, true);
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
        const L = foeLv(e),
          yaw = Math.atan2(v.x, v.z);
        waves(e);
        pickKinds(L, Math.round(size(L))).forEach((type, i) => {
          const f = spawnFoe(type, t.x + (i % 2 ? 2 : -2) * cos(yaw) + rnd1(), t.z + (i % 2 ? 2 : -2) * sin(yaw) + i * 0.6, e.id, L);
          if (f) f.wake = true;
        });
        alarm('차가 멈췄습니다! 일당이 내립니다', 0xffd76a);
        G.tellAll?.({ t: 'stop' });
      }
    }
    if (e.pts.length && e.k !== 'story') {
      const g = e.pts[e.n];
      e.p.copy(g);
      if (who().some((h) => h.p.distanceTo(g) < (e.k === 'patrol' ? 7 : 4))) {
        ring(g, UP, 5, 0.6, KIND[e.k].c);
        burst(g, 26, { c: KIND[e.k].c, sp: 6, size: 0.14, life: 0.8, add: 1 });
        sfx('orb', null, 1, 1 + e.n * 0.12);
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

/* ───── 사건 속 시민: 시민은 화면마다 따로 걸으므로, 화면마다 보이지 않는 시민 하나를 데려와 세운다 ───── */
const ACT = new Map(), // 사건 번호 → { p 시민, at 자리, ok }
  KEEP = new Set(Object.values(CAST)); // 이야기 임무의 인물은 쓰지 않는다
function actors() {
  for (const [i, a] of ACT)
    if (!EV.some((e) => e.id === i)) {
      // 끝났다: 구해 줬으면 뛰며 고마워하고, 놓쳤으면 제 갈 길을 간다
      ACT.delete(i);
      if (a.p.st !== 'cast') continue;
      a.p.fear = a.p.up = false;
      a.ok ? Object.assign(a.p, { st: 'cheer', t: 0, stay: 3.6 }) : home(a.p);
    }
  for (const e of EV) {
    if ((e.k !== 'mug' && e.k !== 'lost') || ACT.has(e.id)) continue;
    const kid = e.k === 'lost',
      L = crowd.filter((p) => (p.st === 'off' || (p.st === 'walk' && !p.pal && p.p.distanceTo(S.p) > 50)) && !KEEP.has(p.i % 100) && (p.r.gait === 'kid') === kid && (kid || (!p.r.gentle && !p.parcel))),
      p = L.find((q) => q.st === 'off') || L[0];
    if (!p) continue;
    Object.assign(p, { st: 'cast', t: 0, y: 0.12, todo: null, cross: null, umb: false, from: null, say: false, run: false, fear: !kid, up: kid });
    p.p.set(e.p.x, 0.12, e.p.z);
    p.v.set(0, 0, 0);
    ACT.set(e.id, { p, at: p.p.clone(), ok: false });
  }
  // 강도 옆을 태연히 지나가지 않는다: 가까운 행인은 놀라 달아나거나 움츠린다(풀리면 돌아보며 박수를 친다)
  if (((G.clock * 1.25) | 0) !== spook) {
    spook = (G.clock * 1.25) | 0;
    for (const [i, a] of ACT) if (EV.some((e) => e.id === i && e.k === 'mug')) for (const p of crowd) if (p !== a.p && p.st !== 'off' && p.p.distanceToSquared(a.at) < 90) react(p, a.at, 0.62);
  }
  const e = EV.find((x) => x.k === 'lost');
  balloon.visible = !!e;
  if (e) {
    balloon.position.copy(e.pts[0] || e.p).y += sin(G.clock * 1.3) * 0.12;
    balloon.rotation.set(sin(G.clock * 0.9) * 0.1, G.clock * 0.3, cos(G.clock * 0.7) * 0.1);
  }
}
/* ───── 기지 ───── */
export const atBase = () => {
  if (/intro|fight/.test(RAID.st) && RAID.who.has(net.id)) return null; // 레이드를 치르는 동안에는 F 가 기지 창이 아니라 옆돌기다
  const b = nearestBase(S.p);
  return S.ground && Math.hypot(b.x - S.p.x, b.z + 9.2 - S.p.z) < 4.2 && S.p.y < 3 ? b : null;
};
export function accept(b, i, cl = null) {
  if (EV.some((e) => e.quest)) return msg('이미 진행 중인 임무가 있습니다');
  if (RAID.st !== 'off') return msg('레이드가 끝난 뒤에 맡을 수 있습니다');
  if (net.up) return G.tell({ t: 'q', z: b.zone, i, c: cl || 0 });
  const o = cl ? { k: played(cl) ? 'story' : CLUE[cl[0]].q[cl[1]][0], lv: 1 + partOf(cl[0]) } : offers(b.zone)[i];
  if (!o) return;
  const p = site(V(b.x, 0, b.z), 1.5, 3),
    e = begin(o.k, p, b.zone, o.lv, true, cl);
  if (!e) msg('지금은 그 임무를 맡을 수 없습니다');
}
let beams = [],
  balloon,
  spook = 0;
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
  balloon = new THREE.Mesh(join(orb('#e8483f', 0.3, 0, 0, 0, 1, 1.2, 1), cyl('#e8483f', 0.03, 0.05, 0.05, 0, -0.37, 0, 8), cyl('#efe9dc', 0.005, 0.005, 1.3, 0, -1.04, 0, 4)), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }));
  balloon.visible = false;
  scene.add(m, h, balloon);
  beams = Array.from({ length: 5 }, () => {
    const q = new THREE.Group(),
      ring = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    q.add(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 130, 18, 1, true).translate(0, 65, 0), beamMat(0xffffff, 130)), new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.05, 6, 48).rotateX(PI / 2), ring));
    q.visible = false;
    scene.add(q);
    return q;
  });
}
// 맡은 임무가 없는 동안에는 이야기가 이어지는 곳, 가장 가까운 기지의 단말기 앞에 임무와 같은 빛기둥과 고리를 세운다(다섯째 기둥). 가까이 갈수록 옅어진다
const homeP = V();
export const homeBase = () => (G.mode === 'city' && S.mode === 'play' && !G.tale && RAID.st === 'off' && chapter() < 10 && !EV.some((e) => e.quest) ? nearestBase(S.p) : null);
function marks() {
  const home = homeBase();
  beams.forEach((b, i) => {
    const e = EV[i] || (i === 4 && home ? { k: 'story', p: homeP.set(home.x, 0.1, home.z + 9.2), home } : null);
    b.visible = !!e;
    if (!e) return;
    b.position.copy(e.p);
    b.children[0].material.uniforms.c.value.set(KIND[e.k].c).multiplyScalar(e.home ? clamp((e.p.distanceTo(S.p) - 16) / 44, 0.3, 1) : 1);
    b.children[1].material.color.set(KIND[e.k].c);
    b.children[0].visible = e.k !== 'story' || e.p.distanceToSquared(S.p) > 260; // 가까이 가면 물건과 사람을 가리지 않는다
    b.children[1].visible = !G.chat;
    b.children[1].scale.setScalar(e.k === 'patrol' ? 3.2 : 1 + sin(G.clock * 4) * 0.12);
  });
}
// 지도 표식
export const pins = () => [
  ...BASES.map((b) => ({ p: b, c: '#7fe9ff', n: '기지', base: true })),
  ...raidPin(),
  ...EV.map((e) => ({ p: e.p, c: '#' + KIND[e.k].c.toString(16).padStart(6, '0'), n: evName(e) })),
];
// keep: 레이드가 시작될 때는 사건만 치운다
export const resetEvents = (keep) => {
  if (!keep) G.raidStop?.();
  for (const e of EV) clearFoes(e.id);
  EV.length = 0;
  showMission(0);
  clearFoes();
  freeCar();
  next = 75;
  small = 40;
};
export const evState = () => ({ next, small, id });
/* 치안이 낮으면 지나가던 시민이 돌을 던진다 */
let grudge = 3;
export function updateLaw(dt) {
  const L = lawHere();
  if (S.mode !== 'play' || (grudge -= dt) > 0) return;
  grudge = 1;
  if (L >= 45 || S.gasp > 0 || S.down > 0) return; // 치안이 높은 곳의 반가움은 시민이 스스로 알아보고 인사한다(people.js greet)
  const C = crowd.filter((q) => !q.r.gentle && !q.parcel && (q.st === 'walk' || q.st === 'idle' || q.st === 'gawk') && q.p.distanceTo(S.p) < 17 && q.p.distanceTo(S.p) > 2.5);
  if (!C.length || Math.random() > (0.5 - L / 100) * 0.9 + 0.08) return;
  const p = C[(Math.random() * C.length) | 0];
  Object.assign(p, { st: 'throw', t: 0, thrown: false, cross: null });
  p.v.set(0, 0, 0);
}
