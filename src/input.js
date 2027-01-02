import { $, G, S, cam, clamp, keys } from './core.js';
import { TRICKS, grab, jump, letGo, releaseAll, skill, trick } from './moves.js';
import { enter, nextMode, reset, setCharText, setView, start, toMenu } from './game.js';
import { attack, busy, dodge, letFly, throwHook, useSkill } from './combat.js';
import { volley } from './flyer.js';
import { atBase, yank } from './events.js';
import { canRetry, retry } from './mission.js';
import { closePanel, openPanel, panelKey, panelPage, panelTab } from './hud.js';
import { stopTale } from './tale.js';
import { raidKey } from './raid.js';
import { panMap, pickMap, showMap, zoomMap } from './map.js';
import { GFX, gfx, lock, renderer, setGfx } from './view.js';
import { initAudio, volume } from './audio.js';
import { menuKey } from './ui.js';
import { leaveNet } from './net.js';
import { lookNear, lookNext, snare, tagger } from './tag.js';
import { off, rideKey, rideUp } from './ride.js';

/* ───── 키 설정: 실제 키를 표준 키로 바꿔 넘기므로 다른 파일은 표준 키만 안다 ───── */
const ACTS = {
    KeyW: '앞으로',
    KeyS: '뒤로',
    KeyA: '왼쪽',
    KeyD: '오른쪽',
    Space: '점프, 벽 차기, 상승',
    ShiftLeft: '가속, 달리기, 벽 오르기',
    KeyE: '줄 걸기, 유도탄',
    KeyT: '모드 전환',
    KeyQ: '뒤돌기, 전투 회피',
    KeyF: '옆돌기, 기지 이용, 오토바이 타기, 술래의 사슬 잡기',
    KeyC: '비틀기, 하강',
    KeyX: '앞돌기',
    KeyZ: '급정지',
    KeyG: '고유 스킬',
    Digit1: '스킬 1',
    Digit2: '스킬 2',
    Digit3: '스킬 3',
    Digit4: '스킬 4',
    Tab: '상태창',
    KeyM: '지도',
    KeyJ: '레이드 참가',
    KeyV: '시점',
    KeyR: '처음 위치',
  },
  KEYSAVE = 'neonhartKeys',
  bind = {};
let back = {},
  sens = 1,
  wait = '',
  eat = '';
const std = (c) => back[c] || (Object.hasOwn(bind, c) ? '' : c),
  valid = (c) => typeof c === 'string' && /^[A-Za-z][A-Za-z0-9]{1,24}$/.test(c) && c !== 'Escape';
export const keyName = (k) => {
  const c = bind[k] || k;
  return (
    {
      Space: '스페이스',
      ShiftLeft: 'Shift',
      ShiftRight: '오른쪽 Shift',
      ControlLeft: 'Ctrl',
      AltLeft: 'Alt',
      ArrowUp: '↑',
      ArrowDown: '↓',
      ArrowLeft: '←',
      ArrowRight: '→',
      Backquote: '`',
      Minus: '-',
      Equal: '=',
      Comma: ',',
      Period: '.',
      Slash: '/',
      Semicolon: ';',
      Quote: "'",
      BracketLeft: '[',
      BracketRight: ']',
      Backslash: '\\',
    }[c] || c.replace(/^(Key|Digit)/, '')
  );
};
function showKeys(focus) {
  back = Object.fromEntries(Object.entries(bind).map(([k, c]) => [c, k]));
  $('keys').innerHTML = Object.entries(ACTS)
    .map(([k, n]) => `<button type="button" data-k="${k}"><span>${n}</span><kbd>${wait === k ? '새 키 입력' : keyName(k)}</kbd></button>`)
    .join('');
  if (focus) document.querySelector(`#keys [data-k="${focus}"]`)?.focus();
  document.querySelectorAll('[data-key]').forEach((e) => (e.textContent = keyName(e.dataset.key)));
  $('sens').value = sens;
  $('sensv').textContent = sens.toFixed(1);
  for (const k in keys) keys[k] = false;
  if (G.me) setCharText();
}
const keep = () => {
  try {
    localStorage[KEYSAVE] = JSON.stringify({ bind, sens });
  } catch {}
};
function assign(e) {
  e.preventDefault();
  const k = wait,
    c = e.code;
  if (c !== 'Escape' && !valid(c)) return;
  wait = '';
  if (c !== 'Escape') {
    const o = back[c];
    if (o) bind[o] = bind[k]; // 이미 쓰는 키면 서로 맞바꾼다
    bind[k] = c;
    eat = c;
    keep();
  }
  showKeys(k);
}
const defaults = () => Object.keys(ACTS).forEach((k) => (bind[k] = k));
export function loadKeys() {
  defaults();
  sens = 1;
  try {
    const o = JSON.parse(localStorage[KEYSAVE] || '{}'),
      used = new Set(Object.values(o.bind || {})),
      b = Object.keys(ACTS).map((k) => o.bind?.[k] ?? (used.has(k) ? 'Key' + [...'BNHYUIOPKL'].find((c) => !used.has('Key' + c)) : k)); // 나중에 생긴 동작은 기본 키로, 이미 다른 동작에 쓰고 있으면 빈 키로
    if (b.every(valid) && new Set(b).size === b.length) Object.keys(ACTS).forEach((k, i) => (bind[k] = b[i]));
    if (o.sens >= 0.2 && o.sens <= 3) sens = +o.sens;
  } catch {}
  showKeys();
}
$('keys').onclick = (e) => {
  const k = e.target.closest('button')?.dataset.k;
  if (!k) return;
  wait = wait === k ? '' : k;
  showKeys(k);
};
$('keyreset').onclick = () => {
  wait = '';
  sens = 1;
  defaults();
  keep();
  showKeys();
};
$('sens').oninput = () => {
  sens = clamp(+$('sens').value || 1, 0.2, 3);
  $('sensv').textContent = sens.toFixed(1);
  keep();
};
const showVol = () => {
  $('vol').value = $('volv').textContent = Math.round(volume() * 100);
};
showVol();
$('vol').oninput = () => {
  volume(clamp(+$('vol').value / 100 || 0, 0, 1));
  showVol();
};
// 느리면 화질이 저절로 내려가므로 설정을 열 때마다 현재 값을 다시 읽는다
const showGfx = () =>
  ($('gfx').innerHTML = GFX.map((n, i) => `<label><input type="radio" name="gfx" value="${i}"${i === gfx() ? ' checked' : ''}>${n}</label>`)
    .reverse()
    .join(''));
showGfx();
$('opt').ontoggle = showGfx;
$('gfx').onchange = (e) => setGfx(+e.target.value);
loadKeys();

addEventListener('keydown', (e) => {
  if ($('full').open) return; // 전체 화면을 묻는 창이 먼저다
  if (wait) return assign(e);
  const code = std(e.code);
  if (code !== e.code || Object.hasOwn(bind, code)) if (S.mode === 'play' && !e.ctrlKey && !e.metaKey) e.preventDefault();
  if (e.repeat) return;
  if (S.mode !== 'play') return menuKey(e);
  if (G.tale) return /^(Enter|NumpadEnter|Escape)$/.test(e.code) ? stopTale(true) : undefined;
  if (G.chat) return /^(Enter|NumpadEnter|Escape)$/.test(e.code) ? G.chat() : undefined; // 이야기 임무의 대화
  keys[code] = true;
  const tag = G.mode === 'tag',
    n = +/^Digit([1-5])$/.exec(G.panel && !/^Digit/.test(code) ? e.code : code)?.[1] - 1;
  if (G.panel) {
    // 창이 열려 있으면 숫자와 닫기만 받는다
    if (code === 'Tab' || code === 'Escape' || code === 'KeyF') closePanel();
    else if (n >= 0) panelKey(n);
    else if (/^(ArrowRight|KeyD)$/.test(code)) panelTab(1);
    else if (/^(ArrowLeft|KeyA)$/.test(code)) panelTab(-1);
    else if (/^(ArrowDown|KeyS|ArrowUp|KeyW)$/.test(code)) panelPage(/Down|KeyS/.test(code) ? 1 : -1);
    return;
  }
  if (S.bound) {
    // 묶여 있을 때는 보는 사람만 바꾼다
    if (/^(ArrowRight|KeyD|KeyE|Space)$/.test(code)) lookNext(1);
    if (/^(ArrowLeft|KeyA|KeyQ)$/.test(code)) lookNext(-1);
    if (code === 'KeyV') lookNear();
    if (code === 'KeyM') showMap($('map').hidden);
    if (code === 'Escape') toMenu();
    return;
  }
  if (code === 'Tab') return openPanel('stat');
  if (code === 'KeyF' && !tag && atBase()) return openPanel('base', atBase());
  if (code === 'KeyF' && canRetry()) return retry(); // 방금 실패한 이야기 임무를 그 자리에서 다시
  if (rideKey(code)) return;
  if (S.fight) {
    if (n >= 0 && n < 4) useSkill(n);
    if (code === 'KeyQ') dodge();
  }
  if (code === 'Space') {
    if (S.ground && !S.rope.on) {
      S.jcOn = true;
      S.jc = 0;
    } else jump();
  }
  if (code === 'KeyE') G.me.ch.fly ? volley() : grab('E');
  if (code === 'KeyT') nextMode();
  if (code === 'KeyR' && !tag && !busy() && !S.sink) reset();
  if (code === 'Escape') toMenu();
  if (code === 'KeyF' && tagger()) snare();
  else if (TRICKS[code]) trick(code);
  if (code === 'KeyM') showMap($('map').hidden);
  if (code === 'KeyJ' && !tag) raidKey();
  if (code === 'KeyG' && !tag && !busy()) skill();
  if (code === 'KeyV') setView(!cam.fp);
});
addEventListener('keyup', (e) => {
  if (eat === e.code) {
    // 방금 지정한 스페이스가 버튼을 다시 누르지 않게 한다
    eat = '';
    e.preventDefault();
  }
  const code = std(e.code);
  keys[code] = false;
  rideUp(code);
  if (code === 'Space' && S.jcOn) {
    const c = S.jc;
    S.jcOn = false;
    S.jc = 0;
    if (S.mode === 'play') jump(c);
  }
  if (code === 'KeyE') letGo('E');
});
addEventListener('blur', () => {
  if (wait) {
    wait = '';
    showKeys();
  }
  for (const k in keys) keys[k] = false;
  S.jcOn = S.trig = false;
  S.jc = 0;
  letFly();
  releaseAll();
});
renderer.domElement.addEventListener('mousedown', (e) => {
  if (S.mode !== 'play') return;
  lock();
  if (G.panel || G.tale || G.chat) return;
  if (!$('map').hidden) return pickMap(e.button); // 지도를 펴면 마우스는 지도를 가리킨다
  off(1); // 오토바이에서 뛰어내리며 바로 줄이나 사슬을 던진다
  if (S.bound) lookNext(e.button === 2 ? -1 : 1);
  else if (S.tug) {
    if (e.button === 0) yank();
  } else if (S.hold && e.button === 2) throwHook(); // 어느 모드든 잡고 있으면 누르는 동안 돌리고 놓으면 던진다
  else if (G.me.ch.fly && (S.swing || (S.fight && e.button === 0))) e.button === 2 ? volley() : (S.trig = !e.button);
  else if (S.fight) {
    if (e.button === 0) attack();
    if (e.button === 2) throwHook();
  } else {
    if (e.button === 0) grab(0);
    if (e.button === 2) grab(2);
  }
});
addEventListener('mouseup', (e) => {
  if (!e.button) S.trig = false;
  if (e.button === 2) letFly();
  letGo(e.button);
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('wheel', (e) => S.mode === 'play' && !$('map').hidden && zoomMap(e.deltaY), { passive: true });
addEventListener('mousemove', (e) => {
  if (S.mode !== 'play') return;
  if (!$('map').hidden) return panMap(e.movementX, e.movementY);
  cam.yaw -= e.movementX * 0.0026 * sens;
  cam.pitch = clamp(cam.pitch + e.movementY * 0.0022 * sens, -1.1, 1.25);
});
document.addEventListener('pointerlockchange', () => {
  const was = G.locked;
  G.locked = document.pointerLockElement === renderer.domElement;
  if (was && !G.locked) !$('map').hidden ? showMap(false) : G.panel ? closePanel() : toMenu(); // 잠금 중 Esc 는 열린 지도와 창부터 닫는다
});
// 실패해도 마우스 이동만으로 회전
$('go').onclick = () => {
  initAudio();
  leaveNet();
  if (!enter('solo')) return;
  lock();
  start();
};
$('back').onclick = () => {
  initAudio();
  lock();
  S.mode = 'play';
  setView(cam.fp);
  document.body.classList.add('play');
  document.activeElement?.blur();
};
