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
export function updateWorld(dt) {
  const heroes = (walkers.heroes = [S, ...[...net.players.values()].map((q) => q.R.S)]);
  streamStatics();
  updateCombat(dt);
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
