import { $, G, HH, S, cam, keys } from './core.js';
import { releaseAll } from './moves.js';
import { closePanel, msg } from './hud.js';
import { resetEvents } from './events.js';
import { clearFight, loose } from './combat.js';
import { startTag, stopTag } from './tag.js';
import { keyName } from './input.js';
import { showMap } from './map.js';
import { streamCity } from './city.js';
import { orbs, placeOrb } from './orbs.js';
import { CHARS, makeRig } from './rig.js';
import { create, derive, detach, erase, load, me, pick, picked, save, sel, setTab, slots, tab } from './stats.js';
import { leaveNet, net } from './net.js';
import { lettering } from './letters.js';
import { go, showHero } from './ui.js';
import { firstTime, stopTale } from './tale.js';

const $q = (s) => document.querySelector(s);

export function setView(fp) {
  cam.fp = fp;
  if (S.mode !== 'play') fp = false; // 메뉴에서는 늘 온몸이 보인다
  G.me.head.visible = G.me.neck.visible = !fp;
  G.me.scarf.visible = !fp && !!G.me.ch.ribbon;
}
// 0 스윙: 줄과 곡예, 1 전투: 마우스와 Q, 1~4 가 공격, 2 일반: 천천히 걷는 산책
export function setMode(m) {
  if (G.mode === 'tag') return;
  S.swing = !m;
  S.fight = m === 1;
  if (m) releaseAll();
  if (m !== 1) dropFight(S.hold); // 사슬로 잡은 사람은 모드를 바꿔도 놓지 않는다
} // 모드 이름은 화면 가운데(영웅의 몸, 적의 얼굴, 피해 숫자 위)에 띄우지 않는다. 왼쪽 아래 모드 표시가 알린다(hud.js)
export const setSwing = (on) => setMode(on ? 0 : 2),
  nextMode = () => setMode(S.swing ? 1 : S.fight ? 2 : 0);
const dropFight = (keep) => {
  Object.assign(S, { atk: null, cast: null, tug: 0, hookT: 0 });
  if (keep) return;
  loose(S);
  S.hook.on = S.hook.done = false;
  S.hook.car = S.hook.foe = null;
};
export function toMenu() {
  if (S.mode !== 'play') return;
  stopTale();
  S.mode = 'menu';
  releaseAll();
  dropFight();
  closePanel();
  showMap(false);
  save();
  document.exitPointerLock?.();
  document.body.classList.remove('play');
  $('back').hidden = false;
  setView(cam.fp);
  renderMenu();
  go('main');
}
export function reset() {
  streamCity(11.5, -9, true);
  S.p.set(11.5, 32 + HH, -9);
  S.prev.copy(S.p);
  S.v.set(0, 0, 0);
  S.yaw = 0.4;
  S.ground = true;
  S.rope.on = S.rope2.on = false;
  S.trick = S.queue = null;
  S.energy = 100;
  S.heat = S.hot = 0;
  S.cd = S.over = S.quake = 0;
  S.slam = S.jcOn = false;
  S.jc = S.land = 0;
  Object.assign(S, { wall: null, zip: 0, dash: 0, down: 0, gasp: 0, sink: 0, soak: 0, flin: 0, buff: null });
  dropFight();
  G.dark = G.red = G.grey = 0;
  cam.yaw = 0.4;
  cam.pitch = 0.18;
}
export function start(keep) {
  // 참가자(keep)는 방장이 알려 주는 방식과 시간, 사건을 따른다
  closePanel();
  stopTale();
  stopTag();
  resetEvents();
  clearFight();
  G.mode = 'city';
  G.curZone = G.nextZone = -1;
  for (const k in keys) keys[k] = false;
  reset();
  if (keep === true) S.prev.copy(S.p.setX(S.p.x - 1.6 * net.id)); // 참가자는 방장의 왼쪽으로 한 걸음씩 비켜 선다: 모두 같은 자리에서 시작해 몸이 겹쳐 보였다
  if (!(S.hp > 0)) S.hp = S.hpMax;
  S.mode = 'play';
  go('');
  setView(cam.fp);
  S.combo = 0;
  if (keep !== true) orbs.forEach((o) => placeOrb(o, S.p));
  document.body.classList.add('play');
  document.activeElement?.blur();
  if (keep !== true && $q('[name=gm]:checked')?.value === 'tag') startTag();
  else if (me().tut == null) msg(G.me.ch.fly ? '뛰어오르면 추진기가 켜집니다' : '건물 사이로 뛰어내려 줄을 거세요'); // 새 칸에서는 첫 걸음 안내가 차례로 알려 준다(hud.js)
  if (G.mode === 'city') firstTime('hero' + G.me.ci); // 처음 나서는 영웅은 자기 과거를 본다
}
// 키 이름이 바뀌면 다시 쓴다
export function setCharText() {
  const i = G.me.ci;
  showHero(i, me().lv, `${CHARS[i].desc.replace('스페이스를', '점프 키를')}\n고유 스킬 ${keyName('KeyG')}: ${CHARS[i].skill}. ${CHARS[i].sd}.`);
}
export function setChar(i) {
  if (me().c !== i) detach(i); // 칸의 영웅은 바꿀 수 없다. 다른 영웅은 임시 캐릭터로 보여 준다
  G.me?.dispose();
  G.me = makeRig(i, S);
  S.heat = S.hot = 0;
  setCharText();
  derive(true);
  setView(cam.fp);
}

/* ───── 메뉴: 혼자 하기와 함께 하기 탭, 캐릭터 3칸 ───── */
let making = -1,
  sure = '',
  sureT = 0;
const inRoom = () => net.live || net.peer,
  say = (t) => ($('need').textContent = t),
  heroPick = () => +$q('[name=ch]:checked')?.value || 0;
const spent = (s) => (s < 60 ? '1분 미만' : `${s >= 3600 ? `${(s / 3600) | 0}시간 ` : ''}${((s / 60) | 0) % 60}분`);
export function renderMenu() {
  const k = tab();
  for (const q of ['solo', 'multi']) {
    $('t' + q).ariaSelected = String(q === k);
    $(q).hidden = q !== k;
  }
  $('maker').hidden = making < 0;
  $('leave').hidden = !net.live;
  $('btale').hidden = net.live || !$('back').hidden;
  if (making >= 0) go('make');
  else if (G.scr === 'make') go('play');
  if (G.me) setCharText();
  const d = document.activeElement?.dataset, // 칸을 다시 그려도 고르던 자리를 지킨다
    at = d?.a && `[data-a=${d.a}][data-i="${d.i}"]`;
  $('cards').innerHTML = slots(k)
    .map((s, i) =>
      s
        ? `<div style="--pic:var(--p${s.c});--c:var(--c${s.c})"><button type="button" class="card" data-a="pick" data-i="${i}" aria-pressed="${sel(k) === i}"><i class="lamp"></i><span class="txt"><span class="let">${lettering(CHARS[s.c].name)}</span><b>레벨 ${s.lv}</b><br>플레이 ${spent(s.play)}<br>${new Date(s.made).toLocaleDateString('ko-KR')} 생성</span></button><button type="button" class="del${sure === k + i ? ' sure' : ''}" data-a="del" data-i="${i}" aria-label="${CHARS[s.c].name} 삭제">${sure === k + i ? '한 번 더 누르면 삭제' : '✕'}</button></div>`
        : `<div><button type="button" class="card new" data-a="new" data-i="${i}" aria-pressed="false"><i class="plus"></i><span class="txt">새 캐릭터 만들기</span></button></div>`,
    )
    .join('');
  if (at) ($q('#cards ' + at) || $q('#cards button'))?.focus?.({ preventScroll: true });
}
// 고른 칸의 캐릭터로 바꾼다. 칸이 없으면 시작하지 못한다
export function enter(k) {
  making = -1;
  if (sel(k) === null || !pick(k, sel(k))) {
    renderMenu();
    say(
      k === 'solo'
        ? '먼저 싱글 플레이 칸에서 캐릭터를 고르거나 만드세요.'
        : '먼저 멀티 플레이 칸에서 캐릭터를 고르거나 만드세요. 싱글 플레이 캐릭터는 쓸 수 없습니다.',
    );
    return false;
  }
  setChar(me().c);
  $('back').hidden = true;
  say('');
  renderMenu();
  return true;
}
const choose = (k, i) => {
  if (picked()?.k === k && picked().i === i) return renderMenu();
  pick(k, i);
  enter(k);
};
const preview = () => {
  detach(heroPick());
  setChar(me().c);
  $('back').hidden = true;
  renderMenu();
};
$('cards').onclick = (e) => {
  const d = e.target.closest('button')?.dataset;
  if (!d) return;
  if (inRoom()) return say('방에 있는 동안에는 캐릭터를 바꿀 수 없습니다. 먼저 방에서 나가세요.');
  const k = tab(),
    i = +d.i,
    again = sure === k + i;
  say('');
  clearTimeout(sureT);
  sure = '';
  if (d.a === 'del') {
    if (again) {
      if (picked()?.k === k && picked().i === i) $('back').hidden = true;
      erase(k, i);
    } else {
      // 실수로 지우지 않게 두 번 눌러야 한다
      sure = k + i;
      sureT = setTimeout(() => {
        sure = '';
        renderMenu();
      }, 4000);
    }
    return renderMenu();
  }
  making = d.a === 'new' ? i : -1;
  d.a === 'pick' ? choose(k, i) : preview();
};
document.querySelectorAll('[name=ch]').forEach((e) => (e.onchange = preview));
$('make').onclick = () => {
  if (making < 0) return;
  const k = tab(),
    i = making;
  making = -1;
  create(k, i, heroPick());
  choose(k, i);
};
$('cancel').onclick = () => {
  making = -1;
  sel(tab()) === null ? renderMenu() : enter(tab());
};
for (const k of ['solo', 'multi'])
  $('t' + k).onclick = () => {
    making = -1;
    sure = '';
    say('');
    setTab(k);
    const p = picked();
    // 멈춘 게임이 없으면 이 탭에서 골라 둔 캐릭터를 바로 보여 준다
    if ($('back').hidden && !inRoom() && sel(k) !== null && (p?.k !== k || p.i !== sel(k))) enter(k);
    else renderMenu();
  };
$('leave').onclick = () => leaveNet();
// 새 모델을 다 읽으면 예전 모델로 서 있던 자리를 바꾼다
G.onModel = (i) => {
  if (G.me?.ci !== i || G.me.drive) return;
  G.me.dispose();
  G.me = makeRig(i, S);
  setView(cam.fp);
};
export function firstHero() {
  load();
  return slots(tab())[sel(tab())]?.c ?? 0;
}
export function boot() {
  load();
  if (sel(tab()) === null || !enter(tab())) setChar(0);
  renderMenu();
}
// 방에서 나오면 게임을 끝내고 메뉴로 간다. 멀티 캐릭터로 혼자 하기를 이어 갈 수 없다
G.leave = () => {
  toMenu();
  $('back').hidden = true;
  renderMenu();
};
addEventListener('pagehide', save);
G.enter = enter;
G.start = start;
