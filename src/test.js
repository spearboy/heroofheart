import * as game from './game.js';
import * as uiMod from './ui.js';
import * as raid from './raid.js';
import * as netMod from './net.js';
import * as craft from './craft.js';
import * as bossMod from './boss.js';
import * as viewMod from './view.js';
import * as input from './input.js';
import * as peopleMod from './people.js';
import * as events from './events.js';
import * as mission from './mission.js';
import * as jobs from './jobs.js';
import * as foes from './foes.js';
import * as combat from './combat.js';
import * as stats from './stats.js';
import * as tag from './tag.js';
import * as rooms from './rooms.js';
import * as tale from './tale.js';
import * as flyer from './flyer.js';
import * as audio from './audio.js';
import * as time from './time.js';
import * as cityMod from './city.js';
import * as carsMod from './cars.js';
import * as orbsMod from './orbs.js';
import * as circus from './circus.js';
import * as ride from './ride.js';
import * as toys from './toys.js';
import * as pool from './pool.js';
import { crowd, react, knock, dollCount } from './people.js';
import { PEOPLE } from './peopleParts.js';
import { physStats, world } from './physics.js';
import { cars, meshes, wheelM } from './cars.js';
import { propList } from './props.js';
import { shock } from './impact.js';
import * as fxMod from './fx.js';
import * as heroFxMod from './heroFx.js';
globalThis.__fx = { fx: fxMod, heroFx: heroFxMod, G }; // 이펙트 촬영용 창구
import { DT, G, HH, S, cam, keys } from './core.js';
import { reset, setChar, setSwing, setView, start, toMenu } from './game.js';
import { drop, gotState, pack, net, newState, stat, updateRemote } from './net.js';
import { findAnchor, grab, jump, letGo, release, releaseAll, skill, step, trick } from './moves.js';
import { RUN, pose, updateRope, updateScarf } from './motion.js';
import { buried } from './rays.js';
import { ZONES, boxes, buildCity, chunks, near, streamCity, zoneAt, zoneMid, zoneOf } from './city.js';
import * as mapMod from './map.js';
import { camera, scene } from './view.js';
import { CHARS, makeRig } from './rig.js';
import { frame } from './loop.js';
import { orbs } from './orbs.js';

export function selfTest(n = 9000) {
  const { root, J } = G.me;
  S.swing = true;
  G.paused = true;
  start();
  const bad = [],
    stat = { swing: 0, air: 0, ground: 0, grabs: 0, maxSpeed: 0, minSwingY: 1e9 };
  let pick = 0;
  for (let i = 0; i < n && bad.length < 5; i++) {
    if (i % 150 === 0) {
      pick = Math.random();
      keys.KeyW = pick < 0.9;
      keys.KeyA = pick < 0.15;
      keys.KeyD = pick > 0.8;
      cam.yaw += (Math.random() - 0.5) * 0.9;
    }
    if (i % 140 === 20) {
      const b = S.rope.on;
      grab();
      if (!b && S.rope.on) stat.grabs++;
    }
    if (i % 140 === 60) grab(2);
    if (i % 140 === 95) letGo(i % 280 < 140 ? 0 : 2);
    if (i % 140 === 125) releaseAll();
    if (i % 333 === 0) jump();
    if (i % 410 === 5) {
      S.cd = 0;
      skill();
    }
    keys.ShiftLeft = i % 400 < 200;
    keys.KeyZ = i % 530 > 450;
    if (i % 47 === 0) trick(['KeyQ', 'KeyF', 'KeyC', 'KeyX'][i % 4]);
    step(DT);
    if (i % 2 === 0) {
      root.position.copy(S.p);
      S.yaw = Math.atan2(S.v.x, S.v.z);
      pose(G.me, DT * 2);
    }
    const p = S.p,
      r = S.rope;
    stat[r.on ? 'swing' : S.ground ? 'ground' : 'air']++;
    stat.maxSpeed = Math.max(stat.maxSpeed, S.v.length());
    if (r.on) stat.minSwingY = Math.min(stat.minSwingY, p.y - HH);
    if (![p.x, p.y, p.z, S.v.x, S.v.y, S.v.z, root.quaternion.w].every(Number.isFinite)) bad.push('NaN ' + i);
    if (r.on && p.distanceTo(r.phys) > r.L + G.me.ch.stretch + 0.05) bad.push('줄 길이 ' + i);
    for (const _ of buried(p)) bad.push('건물 침투 ' + i);
    for (const X of ['L', 'R']) {
      if (J['el' + X].rotation.x > 0 || J['el' + X].rotation.x < -2.6) bad.push('팔꿈치 ' + i);
      if (J['kn' + X].rotation.x < 0 || J['kn' + X].rotation.x > 2.6) bad.push('무릎 ' + i);
    }
  }
  for (const k in keys) keys[k] = false;
  S.rope.on = S.rope2.on = false;
  G.paused = false;
  start();
  console.log('자가 점검', bad.length ? '실패' : '통과', JSON.stringify({ bad, stat }));
  return { bad, stat };
}
window.__game = {
  mods: { ui: uiMod, netMod, raid, craft, boss: bossMod, viewMod, peopleMod, events, mission, jobs, foes, combat, flyer, audio, stats, tag, tale, time, input, game, cityMod, carsMod, orbsMod, circus, ride, toys, pool, rooms },
  conf: events.conf,
  classic: (v) => (G.classic = v), // 예전 도형 모델과 비교
  G, // 촬영과 점검에서 연출 카메라(G.cine)와 상태를 직접 쓴다
  dark: () => G.dark || 0,
  crowd,
  react,
  knock,
  dollCount,
  PEOPLE,
  get carMeshes() {
    return meshes;
  },
  wheelM: () => wheelM,
  ready: () => G.ready.then(() => G.models), // 점검은 모든 영웅 모델을 다 읽고 시작한다
  physStats,
  world: () => world,
  cars,
  propList,
  shock,
  netTest: { gotState, pack, drop, updateRemote },
  ZONES,
  zoneAt,
  zoneOf,
  zoneMid,
  near,
  chunks,
  streamCity,
  skill,
  showMap: mapMod.showMap,
  mapMod,
  scene,
  camera,
  pose,
  updateRope,
  updateScarf,
  makeRig,
  newState,
  trick,
  setSwing,
  letGo,
  releaseAll,
  net,
  setChar,
  CHARS,
  toMenu,
  get me() {
    return G.me;
  },
  buildCity,
  RUN,
  boxes,
  S,
  setView,
  cam,
  keys,
  frame: (dt) => {
    net.now += dt; // 점검에서는 화면 시계도 함께 돌린다
    frame(dt);
  },
  start,
  grab,
  release,
  jump,
  selfTest,
  findAnchor,
  orbs,
  pause: (v) => (G.paused = v),
};
import * as cityDetail from './cityDetail.js';
import * as propsMod from './props.js';
import * as rays from './rays.js';
import * as surface from './surface.js';
Object.assign(window.__game.mods, { cityDetail, propsMod, rays, surface }); // 도시 세부와 거리 물건, 카메라 점검용
window.__game.core = G; // 자유 카메라(G.cine)로 도시를 찍을 때 쓴다
