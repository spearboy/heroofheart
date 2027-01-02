// 영웅 스탯, 레벨, 저장
import { G, S, clamp } from './core.js';
import { CHARS } from './rig.js';
import { T, WX, resetTime } from './time.js';
import { law } from './events.js';

export const STAT = [
  ['힘', '평타 피해, 힘겨루기'],
  ['민첩', '달리기, 공격 속도'],
  ['체력', '최대 체력'],
  ['기술', '스킬 피해, 재사용 대기'],
  ['사슬', '줄 길이, 잡기 거리, 힘겨루기'],
];
const BASE = [
  [6, 6, 5, 7, 6],
  [9, 3, 9, 4, 5],
  [4, 7, 4, 8, 7],
  [6, 10, 4, 6, 4],
  [4, 5, 5, 9, 7],
];
export const MAXLV = 50;
const fresh = (c) => ({ c, lv: 1, xp: 0, add: [0, 0, 0, 0, 0], mat: Array(10).fill(0), up: [0, 0, 0, 0, 0], won: Array(10).fill(0), clue: Array(10).fill(0), made: Date.now(), play: 0 }); // mat: 재료, up: 기술 강화(다섯째는 고유 스킬), won: 레이드 격파, clue: 간부마다 모은 단서 조각 0~3
let hero = fresh(0), // 지금 쓰는 캐릭터. 칸을 고르지 않았으면 저장하지 않는 임시 캐릭터
  cur = null; // 고른 칸 { k: 'solo' | 'multi', i }
export const me = () => hero,
  need = (lv) => 60 + (lv - 1) * 35,
  points = (h = hero) => h.lv - 1 - h.add.reduce((a, b) => a + b, 0),
  total = (i) => BASE[hero.c][i] + hero.add[i];
export const D = {}; // 스탯에서 계산한 전투 수치
// CHARS 는 다른 참가자와 함께 쓰므로 건드리지 않고 내 캐릭터의 사본에만 반영한다
export function derive(fill) {
  const ci = G.me.ci,
    c = CHARS[ci],
    h = hero,
    [str, agi, vit, tec, rop] = BASE[ci].map((_, i) => total(i)),
    a = h.add;
  Object.assign(D, {
    dmg: 6 + str * 1.5 + (h.lv - 1) * 0.6,
    speed: 1 + (agi - 5) * 0.035,
    skill: 1 + tec * 0.09,
    cdr: 1 / (1 + tec * 0.022),
    grab: 17 + rop * 1.2,
    tug: 1 + (str + rop) * 0.06,
  });
  G.me.ch = { ...c, run: c.run * (1 + a[1] * 0.012), range: c.range + a[4] * 1.5, reel: c.reel + a[4] * 0.15, cd: c.cd * (1 - 0.03 * h.up[4]) };
  const m = 70 + vit * 10 + (h.lv - 1) * 6,
    was = S.hpMax || m;
  S.hpMax = m;
  S.hp = fill || S.hp == null ? m : clamp(S.hp + Math.max(0, m - was), 0, m);
}
export function gain(x) {
  const h = me();
  if (h.lv >= MAXLV) return 0;
  h.xp += Math.round(x);
  let up = 0;
  while (h.lv < MAXLV && h.xp >= need(h.lv)) {
    h.xp -= need(h.lv++);
    up++;
  }
  if (up) {
    derive();
    S.hp = S.hpMax;
  }
  return up;
}
export function spend(i) {
  if (points() < 1 || !STAT[i]) return false;
  me().add[i]++;
  derive();
  save();
  return true;
}
// 곡예 경험치: 0.1/초로 차고 12까지만 모여 제자리에서 반복해도 이득이 작다
let flair = 12,
  flairT = 0;
export function trickXp(x) {
  flair = Math.min(12, flair + Math.max(0, G.clock - flairT) * 0.1);
  flairT = G.clock;
  const n = Math.floor(Math.min(flair, x));
  flair -= n;
  return n;
}
/* ───── 저장: 솔로 3칸(도시 상태 포함)과 멀티 3칸. 망가진 값은 버린다 ───── */
const KEY = 'neonhartSlots',
  V1 = 'neonhartSave',
  KINDS = ['solo', 'multi'],
  n = (x, a, b) => typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b,
  int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b,
  blank = () => ({ v: 2, solo: [null, null, null], multi: [null, null, null], sel: { solo: null, multi: null }, tab: 'solo' });
let db = blank();
const goodHero = (q, c = q?.c) => {
  if (!q || !int(c, 0, CHARS.length - 1) || !int(q.lv, 1, MAXLV) || !n(q.xp, 0, 1e6) || !Array.isArray(q.add) || q.add.length !== 5) return null;
  if (!q.add.every((x) => int(x, 0, MAXLV)) || q.add.reduce((a, b) => a + b, 0) > q.lv - 1) return null;
  return {
    c,
    lv: q.lv,
    xp: Math.min(q.xp, need(q.lv) - 1),
    add: [...q.add],
    // 재료가 없던 때의 저장은 0 으로 채운다
    mat: Array.from({ length: 10 }, (_, i) => (int(q.mat?.[i], 0, 9999) ? q.mat[i] : 0)),
    up: Array.from({ length: 5 }, (_, i) => (int(q.up?.[i], 0, 10) ? q.up[i] : 0)),
    won: Array.from({ length: 10 }, (_, i) => (int(q.won?.[i], 0, 1e6) ? q.won[i] : 0)),
    clue: Array.from({ length: 10 }, (_, i) => (int(q.clue?.[i], 0, 3) ? q.clue[i] : 0)),
    made: n(q.made, 1, 8e15) ? q.made : Date.now(),
    play: n(q.play, 0, 1e10) ? q.play : 0,
    ...(int(q.tut, 0, 5) ? { tut: q.tut } : {}), // 새 칸의 첫 걸음(hud.js 의 firstSteps). 첫 임무를 맡으면 지워진다. 예전 저장과 임시 캐릭터에는 없다
  };
};
const goodCity = (o) => {
  const c = {};
  if (n(o?.h, 0, 1e7)) {
    c.h = o.h;
    if (n(o.until, 0, 1e7)) c.until = Math.min(o.until, o.h + 9);
    if (Object.hasOwn(WX, o.wx)) c.wx = o.wx;
    if (n(o.white, 0, 1)) c.white = o.white;
  }
  c.law = Array.from({ length: 16 }, (_, i) => (n(o?.law?.[i], 0, 100) ? o.law[i] : 70));
  return c;
};
const parse = (k) => {
  try {
    return JSON.parse(localStorage[k] || 'null');
  } catch {
    return null;
  }
};
function read() {
  const o = parse(KEY),
    d = blank();
  if (o?.v === 2) {
    for (const k of KINDS) {
      for (let i = 0; i < 3; i++) {
        const h = (d[k][i] = goodHero(o[k]?.[i]));
        if (h && k === 'solo') h.city = goodCity(o[k][i].city);
      }
      const s = o.sel?.[k];
      if (int(s, 0, 2) && d[k][s]) d.sel[k] = s;
    }
    if (KINDS.includes(o.tab)) d.tab = o.tab;
    return d;
  }
  // 예전 저장: 성장한 영웅을 레벨 높은 순으로 솔로 칸에 옮긴다. 원본은 지우지 않는다
  const p = parse(V1);
  if (p?.v === 1 && Array.isArray(p.heroes)) {
    p.heroes
      .slice(0, 5)
      .map((q, c) => goodHero(q, c))
      .filter((h) => h && (h.lv > 1 || h.xp > 0))
      .sort((a, b) => b.lv - a.lv || b.xp - a.xp)
      .slice(0, 3)
      .forEach((h, i) => (d.solo[i] = Object.assign(h, { city: goodCity(i ? null : p) })));
    if (d.solo[0]) d.sel.solo = 0;
  }
  return d;
}
// 다른 창에서 바꾼 칸을 덮어쓰지 않게 저장 직전에 다시 읽고 필요한 곳만 고친다
function edit(f) {
  if (parse(KEY)?.v === 2) db = read();
  f(db);
  try {
    localStorage[KEY] = JSON.stringify(db);
  } catch {}
}
function setCity(c) {
  resetTime();
  law.fill(70);
  if (!c) return;
  const { law: L, ...t } = c;
  Object.assign(T, t);
  L.forEach((x, i) => (law[i] = x));
}
export const slots = (k) => db[k],
  picked = () => cur,
  sel = (k) => db.sel[k],
  tab = () => db.tab,
  setTab = (k) => edit((d) => (d.tab = k));
export function save() {
  if (!cur) return;
  const { k, i } = cur;
  if (k === 'solo') hero.city = { h: T.h, wx: T.wx, until: T.until, white: T.white, law: law.map((x) => Math.round(x * 10) / 10) };
  edit((d) => {
    if (d[k][i]?.made === hero.made) d[k][i] = hero;
  });
}
export function load() {
  db = read();
  const h = cur && db[cur.k][cur.i];
  if (h) hero = h;
  else cur = null;
  setCity(h?.city); // 멀티 칸과 임시 캐릭터의 도시는 늘 4월 1일 8시부터
}
export function pick(k, i) {
  save();
  if (!db[k]?.[i]) return false;
  cur = null;
  edit((d) => (d.sel[k] = i));
  cur = { k, i };
  load();
  return !!cur;
}
export function create(k, i, c) {
  if (db[k][i] || !CHARS[c]) return false;
  edit((d) => {
    d[k][i] ??= { ...fresh(c), tut: 0 };
    if (k === 'solo') d[k][i].city ??= goodCity();
  });
  return true;
}
// 칸을 떠나 임시 캐릭터가 된다
export function detach(c = hero.c) {
  save();
  cur = null;
  hero = fresh(c);
}
export function erase(k, i) {
  if (cur?.k === k && cur.i === i) {
    cur = null;
    hero = fresh(hero.c);
  }
  edit((d) => {
    d[k][i] = null;
    if (d.sel[k] === i) d.sel[k] = null;
  });
}
// 임시 캐릭터와 새 도시 (점검용)
export function wipe() {
  detach();
  setCity();
  derive(true);
}
