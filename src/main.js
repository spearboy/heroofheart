// 시작 순서: 도시 → 지도 → 캐릭터 → 반복
import './input.js';
import { buildCity, dressed } from './city.js';
import { planCity } from './cityDetail.js';
import { initLook } from './view.js';
import { drawBase } from './map.js';
import { boot, firstHero, reset } from './game.js';
import { initPhysics, streamStatics } from './physics.js';
import { initWorld } from './world.js';
import { G } from './core.js';
import { loop } from './loop.js';
import { begin, initUi, load } from './ui.js';
import { selfTest } from './test.js';
import { loadModel, loadRest } from './models.js';
import { loadPeople } from './peopleSkin.js';
import { loadStory } from './storyProps.js';
import { loadVehicles } from './vehicle.js';

G.ready = (async () => {
  initUi();
  await load('도시를 세우는 중', 0.08);
  buildCity();
  await load('거리를 꾸미는 중', 0.3);
  planCity();
  drawBase();
  await load('하늘과 빛을 준비하는 중', 0.5);
  initLook();
  await load('영웅을 부르는 중', 0.65);
  await Promise.all([initPhysics(), loadModel(firstHero()), loadPeople(), loadVehicles(), dressed]);
  await load('시민과 차를 내보내는 중', 0.85);
  initWorld();
  reset();
  streamStatics(true);
  boot();
  (G.models = loadRest()).then(loadStory); // 이야기 소품은 영웅 다음에 미리 읽어 둔다
  requestAnimationFrame(loop);
  await load('', 1);
  begin();
  if (location.hash === '#test') selfTest();
})().catch((e) => {
  console.error(e);
  document.getElementById('desc').textContent = '게임을 시작하지 못했습니다. 최신 Chrome이나 Edge에서 열어 주세요. (' + e.message + ')';
});
