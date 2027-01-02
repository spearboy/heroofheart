import { initDetail, updateDetail } from './cityDetail.js';
// 살아 있는 도시: 물리, 물건, 자동차, 시민을 한 번에 시작하고 갱신한다
import { G, S } from './core.js';
import { initShots, updateCombat } from './combat.js';
import { initFoes } from './foes.js';
import { initEvents, updateEvents, updateLaw } from './events.js';
import { updateTag } from './tag.js';
import { net } from './net.js';
import { streamStatics } from './physics.js';
import { initRubble, updateRubble } from './impact.js';
import { initProps, updateProps } from './props.js';
import { initPeople, updatePeople } from './people.js';
import { initCars, updateCars, walkers } from './cars.js';
import { initRaid, updateRaid } from './raid.js';
import { updateLoot } from './craft.js';
import { initCircus, updateCircus } from './circus.js';
import { initRide, updateRide } from './ride.js';
import { initToys, updateToys } from './toys.js';

export function initWorld() {
  initDetail();
  initRubble();
  initProps();
  initCars();
  initPeople();
  initFoes();
  initShots();
  initEvents();
  initRaid();
  initCircus();
  initRide();
  initToys();
}
const own = S.p; // 내 몸의 자리. 이야기 장면이나 관전 중에는 loop.js 가 S.p 를 화면이 보는 곳으로 바꿔 끼운다(tag.js 와 같다)
export function updateWorld(dt) {
  const heroes = (walkers.heroes = [S, ...[...net.players.values()].map((q) => q.R.S)]);
  streamStatics();
  const calm = !(G.stop > 0),
    at = S.p;
  S.p = own; // 내 몸의 일(쓰러짐, 물에 빠짐, 기지로 옮기기)은 내 자리로 한다: 이야기 무대나 보던 사람의 자리가 대신 옮겨졌다
  updateCombat(dt);
  S.p = at;
  if (calm && G.stop > 0) dt *= 0.05; // 이번 프레임에 타격이 들어갔다: 맞은 상대는 다음 프레임이 아니라 지금부터 멈칫한다. 한 프레임 먼저 밀려나면 닿아 있던 손발과 그만큼 떨어진다
  if (G.mode === 'tag') updateTag(dt);
  else {
    updateEvents(dt);
    updateLaw(dt);
  }
  updateRaid(dt);
  updateLoot(dt);
  updateDetail();
  updateProps(dt, heroes);
  updatePeople(dt, heroes);
  updateCars(dt);
  updateRide(dt);
  updateToys(dt, heroes);
  updateRubble(dt);
  updateCircus(dt);
}
