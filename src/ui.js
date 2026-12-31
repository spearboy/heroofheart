// 메뉴 화면: 불러오기 → 이야기(처음 한 번) → 타이틀 → 메인 메뉴 → 캐릭터 칸, 영웅 선택, 설정, 조작법
import * as THREE from 'three';
import { $, CALM, G, PI, S, clamp, cos, damp, sin } from './core.js';
import { lettering } from './letters.js';
import { SK } from './combat.js';
import { CHARS } from './rig.js';
import { tone } from './audio.js';
import { T } from './time.js';

const all = (q, r = document) => [...(r.querySelectorAll?.(q) || [])],
  hex = (c) => '#' + c.toString(16).padStart(6, '0');

/* ───── 스킬 그림: 종류 7가지와 고유 스킬 5가지 ───── */
const star = (n, r, q) =>
  'M' + Array.from({ length: n * 2 }, (_, i) => [12 + sin((i * PI) / n) * (i % 2 ? q : r), 12 - cos((i * PI) / n) * (i % 2 ? q : r)].map((v) => v.toFixed(1)).join(' ')).join('L') + 'z';
const ICON = {
  cone: 'M2 21L8 3l3 1.2L5.500 22zM9 21.500L15.500 2l3 1.200L12.500 22.500zM16.500 21L20.500 8l2.500 1-3.500 13z',
  nova: star(8, 11.5, 4.8),
  zone: 'M8 1h8l7 7v8l-7 7H8l-7-7V8zM9.300 4L4 9.300v5.400L9.300 20h5.400l5.300-5.300V9.300L14.700 4zM12 7l5 5-5 5-5-5z',
  rain: 'M5.500 2l3 9-3 7-3-7zM13 6l3 9-3 8-3-8zM20 1l2.500 8-2.500 7-2.500-7z',
  dash: 'M1 5h6l6 7-6 7H1l6-7zM11 5h6l6 7-6 7h-6l6-7z',
  buff: 'M12 1l10 3.500V12c0 5.500-4.500 9.500-10 11.500C6.500 21.500 2 17.500 2 12V4.500zM12 5v14.500c3.600-1.600 6.300-4.200 6.300-7.700V7.200z',
  chain: 'M14 0L4 13.500h6.500L7.500 24 20 9.500h-7z',
};
const OWN = [
  'M12 1c1 5 7.500 7 7.500 14.500A7.500 7.500 0 014.500 15.500c0-3.500 1.700-5.500 3.200-7 0 2.200.8 3.300 2 3.700C9.500 8 10 4 12 1z',
  'M8.500 1h7v8H21l-9 10-9-10h5.500zM1 20.500h22V24H1z',
  'M12 1l9 10h-5.500v6h-7v-6H3zM3 17l9 5 9-5v3l-9 4-9-4z',
  'M16 0L8 12h5l-2.500 12L22 9h-6.500L19 0zM1 5h7v2.500H1zM0 10.700h6v2.500H0zM1 16.500h6V19H1z',
  star(4, 11.500, 3.2),
];
export const HOOK = 'M7 1h5a5 5 0 010 10h-1.500V8.300H12a2.300 2.300 0 000-4.600H7A2.300 2.300 0 007 8.300V11A5 5 0 017 1zM12 8.500h1.500v2.700H12a2.300 2.300 0 000 4.600h5a2.300 2.300 0 000-4.600V8.500a5 5 0 010 10h-5a5 5 0 010-10zM3 14l5 5-4.500 4.500L1 21l2-2-2-2z'; // 사슬 고리
export const icon = (d) => `<path fill-rule="evenodd" d="${d}"/>`;
export const skillIcons = (ci) => [...SK[ci].map((k) => icon(ICON[k.k])), icon(OWN[ci])];

/* ───── 화면 전환 ───── */
const BACK = { play: 'main', set: 'main', help: 'main', make: 'play' };
let from = null; // 화면을 떠날 때 고르고 있던 단추
export function go(name) {
  const old = G.scr;
  G.scr = name;
  $('menu').dataset.scr = name;
  if (name !== 'story') {
    G.shot = null;
    $('menu').classList.remove('end', 'dark');
  }
  if (name === 'set') $('opt').ontoggle?.();
  if (old === name || S.mode === 'play') return;
  if (!old) from = null;
  if (old === 'main') from = document.activeElement?.dataset?.go || null;
  setTimeout(() => {
    if (G.scr !== name || S.mode === 'play') return;
    const L = stops();
    (L.find((e) => (name === 'main' ? from && e.dataset.go === from : e.checked || e.ariaPressed === 'true')) || L.find((e) => e.id !== 'bk' && e.role !== 'tab'))?.focus({ preventScroll: true });
  }, 60);
}
export const back = () => {
  if (G.scr === 'make') return $('cancel').onclick();
  if (BACK[G.scr]) go(BACK[G.scr]);
};
const stops = () =>
  all(`#s-${G.scr} :is(button,input,[tabindex])`)
    .concat(BACK[G.scr] ? [$('bk')] : [])
    .filter((e) => !e.disabled && e.getClientRects().length && (e.type !== 'radio' || e.checked || !e.name));
// 방향키: 지금 단추에서 그쪽으로 가장 가까운 단추로 옮긴다
export function menuKey(e) {
  const at = document.activeElement,
    d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.code];
  if (G.scr === 'title' || G.scr === 'story') return /^(Tab|Shift|Control|Alt|Meta|F\d)/.test(e.code) ? undefined : (e.preventDefault(), any());
  if (e.code === 'Escape') return back();
  if (!d || (d[0] && /^(text|range|radio)$/.test(at?.type || ''))) return;
  const L = stops(),
    box = (q) => (q.type === 'radio' ? q.parentNode : q).getBoundingClientRect(),
    a = L.includes(at) ? box(at) : null;
  e.preventDefault();
  if (!a) return L[0]?.focus();
  let best = null,
    far = 1e9;
  for (const q of L) {
    if (q === at) continue;
    const b = box(q),
      x = b.left + b.width / 2 - a.left - a.width / 2,
      y = b.top + b.height / 2 - a.top - a.height / 2,
      f = d[0] ? x * d[0] : y * d[1],
      s = d[0] ? Math.max(0, Math.abs(y) - (a.height + b.height) / 2) : Math.max(0, Math.abs(x) - (a.width + b.width) / 2);
    if (f > 4 && f + s * 3 < far) {
      far = f + s * 3;
      best = q;
    }
  }
  best?.focus();
}
function any() {
  if (G.scr === 'story') endStory();
  else if (G.scr === 'title') go('main');
}
$('menu').onpointerdown = () => any();
$('nav').onclick = (e) => {
  const k = e.target.closest('[data-go]')?.dataset.go;
  if (!k) return;
  if (k === 'story') return story();
  if (k !== 'solo' && k !== 'multi') return go(k);
  $('t' + k).onclick();
  go('play');
};
$('bk').onclick = back;
// 단추 소리. 게임을 한 번 시작하기 전에는 소리 장치가 꺼져 있어 조용하다
let was = null;
const tick = (e) => {
  const b = e.target.closest?.('.plate,.card,.pic,.lite');
  if (b && b !== was) tone(190, 120, 0.05, 'triangle', 0.05);
  was = b;
};
$('menu').onpointerover = tick;
$('menu').onfocusin = tick;
$('menu').onclick = (e) => e.target.closest?.('button') && (tone(130, 48, 0.16, 'square', 0.05), tone(900, 420, 0.09, 'triangle', 0.04));

/* ───── 영웅 소개 ───── */
let shown = -1;
export function showHero(ci, lv, text) {
  const q = CHARS[ci];
  $('wtext').textContent = `레벨 ${lv}  ${q.skill}`;
  $('cdesc').textContent = text;
  if (shown === ci) return;
  shown = ci;
  document.body.style?.setProperty('--acc', hex(q.col[4]));
  $('wname').innerHTML = $('mname').innerHTML = lettering(q.name);
  $('past').textContent = q.past;
  const I = skillIcons(ci);
  I.forEach((h, i) => ($(i < 4 ? 'kv' + i : 'skv').innerHTML = h));
  $('mskill').innerHTML = [4, 0, 1, 2, 3].map((i) => `<div><i><svg viewBox="0 0 24 24" aria-hidden="true">${I[i]}</svg></i>${i < 4 ? SK[ci][i].ko : q.skill}</div>`).join('');
}

/* ───── 메뉴 카메라: 화면마다 거리와 각도가 다르고 부드럽게 옮겨 간다 ───── */
const VIEWS = { title: [5.6, -0.95, 0.02, 700], main: [3.5, -0.55, 0.05, 500], play: [3.5, -0.5, 0.05, 780], make: [2.9, -0.28, 0.03, 780], set: [4.6, -0.8, 0.08, 880], help: [4.6, -0.8, 0.08, 880] };
const v = [6, -1, 0.02, 700];
export function menuView(dt) {
  if (!G.shot) G.viewH = $('back').hidden && !G.live ? 17.5 : null; // 쉬는 동안이 아니면 해 질 녘을 배경으로 쓴다
  const w = VIEWS[G.scr] || VIEWS.title,
    p = clamp(Math.min(innerWidth / 1280, innerHeight / 720), 0.6, 2);
  for (let i = 0; i < 4; i++) v[i] = damp(v[i], w[i], 3.2, dt);
  return { D: v[0], yaw: S.yaw + PI + v[1] + sin(G.clock * 0.25) * 0.12, pit: v[2], x: Math.min(v[3] * p, innerWidth * 0.8) };
}

/* ───── 이야기: 실제 도시를 비추는 짧은 장면들. 시간은 게임 화면이 그려질 때만 흐른다 ───── */
const A = (x, y, z) => new THREE.Vector3(x, y, z);
const TALE = [
  [5.2, 8.6, 0, '네온하르트 시티. 밤에도 문을 잠그지 않던 도시였다.', A(-150, 88, -170), A(-95, 78, -120), A(40, 18, 60), A(50, 22, 60)],
  [5.2, 18.5, 0, '어느 날부터 범죄가 늘었다. 골목에서 거리로, 거리에서 도시 전체로.', A(25.5, 2.1, -66), A(25.5, 2.6, -40), A(25.5, 3.6, 20), A(25.5, 4.6, 40)],
  [5.0, 22.5, 0.75, '경찰이 밀려났고, 국가도 더는 버티지 못했다.', A(-25.5, 3, -30), A(-25.5, 9, -22), A(-6, 46, 34), A(4, 52, 34)],
  [6.4, 20.2, 0, '그때, 다섯 사람이 나타났다.', A(70, 60, -80), A(60, 56, -70), A(0, 30, 0), A(0, 30, 0)],
  [3.4, 18.45, 0, '', A(34, 41, -40), A(30, 39, -36), A(11.5, 33, -9), A(11.5, 33, -9)],
];
let cut = -1,
  ct = 0;
const _p = A(0, 0, 0),
  _q = A(0, 0, 0);
export function story() {
  cut = -1;
  ct = 1e9;
  go('story');
  $('menu').classList.add('dark');
  G.shot = shot;
}
function shot(cam, dt) {
  ct += dt;
  if (cut < 0 || ct > TALE[cut][0]) {
    if (++cut >= TALE.length) return endStory();
    ct = 0;
  }
  const [len, h, rain, text, a, b, c, d] = TALE[cut],
    u = ct / len,
    e = u * u * (3 - 2 * u),
    m = $('menu').classList;
  G.viewH = h;
  T.rain = rain;
  T.wet = rain ? 1 : 0;
  T.cloud = rain ? 0.55 : 0.15;
  cam.position.copy(_p.lerpVectors(a, b, CALM ? 0.5 : e));
  cam.lookAt(_q.lerpVectors(c, d, CALM ? 0.5 : e));
  cam.fov = 48;
  m.toggle('dark', ct > len - 0.75 || ct < 0.15); // 장면 사이는 어두워졌다 밝아진다
  m.toggle('end', cut === 4);
  $('cap').classList.toggle('on', !!text && ct > 0.7 && ct < len - 0.9);
  if (text && $('cap').textContent !== text) $('cap').textContent = text;
  all('#five div').forEach((x, i) => x.classList.toggle('on', cut === 3 && ct > 0.5 + i * 0.45));
}
function endStory() {
  try {
    localStorage.heartStory = 1;
  } catch {}
  T.rain = T.wet = 0;
  go('title');
}

/* ───── 불러오기 ───── */
export const load = (t, u) => {
  $('desc').textContent = t;
  $('loadi').style.transform = `scaleX(${u})`;
  $('logo').style.setProperty?.('--u', u); // 불러올수록 심장이 달아오른다
  return new Promise((ok) => setTimeout(ok, 16));
};
// 들어오면 먼저 전체 화면을 권한다. 이미 전체 화면이거나 지원하지 않는 곳에서는 묻지 않는다
function askFull(next) {
  const d = $('full');
  if (!d.showModal || document.fullscreenElement || !document.fullscreenEnabled) return next();
  $('fully').onclick = () =>
    document.documentElement
      .requestFullscreen()
      .then(() => navigator.keyboard?.lock?.(['Escape'])) // Esc 는 게임 메뉴에 쓰고, 길게 누르면 전체 화면이 풀린다
      .catch(() => {});
  d.onclose = next;
  d.showModal();
}
export function begin(again) {
  $('logo').classList.remove('lit');
  if (S.mode === 'play' || (G.scr !== 'boot' && !again)) return;
  let seen;
  try {
    seen = localStorage.heartStory;
  } catch {}
  askFull(() => (seen ? go('title') : story()));
}
G.scr = 'boot';
export function initUi() {
  $('logo').classList.add('lit');
  all('[data-let]').forEach((e) => (e.innerHTML = lettering(e.textContent)));
  CHARS.forEach((q, i) => document.documentElement?.style.setProperty('--c' + i, hex(q.col[4])));
  $('embers').innerHTML = Array.from({ length: 16 }, () => {
    const r = Math.random;
    return `<i style="--x:${(r() * 100) | 0}%;--z:${(2 + r() * 3).toFixed(1)}px;--t:${(7 + r() * 9).toFixed(1)}s;--d:${(-r() * 14).toFixed(1)}s;--dx:${((r() - 0.3) * 260) | 0}px"></i>`;
  }).join('');
}
