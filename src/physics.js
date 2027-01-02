// Rapier(WASM) 강체 세계. 건물은 고정, 물건·차·쓰러진 사람은 동적
// 주인공은 직접 만든 줄 물리를 쓰고, 여기서는 '대리 몸'으로 부딪혀 충격을 주고받는다
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { G, S, V, HH } from './core.js';
import { cells, SIDE, N } from './city.js';
import { DECKS, LAND, land, landMesh } from './land.js';
import { BlockPool } from './pool.js';
import { hit } from './moves.js';
import { roofCarry, roofOn } from './ride.js';

export { RAPIER };
export let world = null;
export const H = 1 / 60;
const FIXED = 1,
  DYN = 2,
  HERO = 4,
  TIED = 8;
const grp = (is, sees) => (is << 16) | sees;
export const GROUP = { fixed: grp(FIXED, DYN | TIED), dyn: grp(DYN, FIXED | DYN | HERO | TIED), body: grp(DYN, FIXED | DYN), tied: grp(TIED, FIXED | DYN), limb: grp(TIED, FIXED), hero: grp(HERO, DYN) }; // tied: 사슬에 묶인 몸. 제 팔다리끼리는 부딪히지 않는다
export const owners = new Map(); // 충돌체 번호 → 게임 물체
export const before = []; // 물리 단계 직전에 부를 함수들

let hero, heroCol, statics;
const last = V(),
  move = V(),
  dv = V(),
  fix = V(),
  ghosts = new Map();

export async function initPhysics() {
  await RAPIER.init();
  world = new RAPIER.World({ x: 0, y: -20, z: 0 });
  world.timestep = H;
  // 바닥은 이음매 없는 한 장의 그물이다. 상자를 맞붙이면 이음매의 세로 면에 차가 걸린다. 상자는 그물을 뚫고 떨어진 것만 받친다
  const fixed = (d) => world.createCollider(d.setFriction(0.9).setCollisionGroups(GROUP.fixed));
  fixed(RAPIER.ColliderDesc.trimesh(...landMesh(), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES));
  for (const [x0, x1, z0, z1] of [...LAND, ...DECKS]) fixed(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, 1, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, -1.4, (z0 + z1) / 2));
  const cap = () => RAPIER.ColliderDesc.capsule(0.6, 0.35).setFriction(0.15).setRestitution(0).setCollisionGroups(GROUP.hero);
  hero = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().lockRotations().setGravityScale(0).setCcdEnabled(true).setCanSleep(false));
  heroCol = world.createCollider(cap().setMass(350), hero);
  ghosts.make = () => {
    const b = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    world.createCollider(cap(), b);
    return b;
  };
  statics = new BlockPool(
    2,
    (b) => {
      b.cols = cells[(b.i + N) * SIDE + b.j + N].map((q) =>
        world.createCollider(
          RAPIER.ColliderDesc.cuboid((q.x1 - q.x0) / 2, (q.y1 - q.y0) / 2, (q.z1 - q.z0) / 2)
            .setTranslation((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2, (q.z0 + q.z1) / 2)
            .setFriction(0.8)
            .setCollisionGroups(GROUP.fixed),
        ),
      );
    },
    (b) => b.cols.forEach((c) => world.removeCollider(c, false)),
  );
  last.copy(S.p);
}
export const physStats = () => ({ bodies: world.bodies.len(), colliders: world.colliders.len(), joints: world.impulseJoints.len() });

// 다른 참가자의 몸: 위치만 따라가며 물건을 밀어낸다
export function syncGhosts(players) {
  for (const [id, b] of ghosts)
    if (!players.has(id)) {
      world.removeRigidBody(b);
      ghosts.delete(id);
    }
  for (const [id, q] of players) {
    let b = ghosts.get(id);
    const p = q.R.S.p;
    if (!b) {
      b = ghosts.make();
      ghosts.set(id, b);
      b.setTranslation(p, true);
    }
    const t = b.translation();
    // 순간 이동은 속도로 계산되지 않게 바로 옮긴다
    if (Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) > 3) b.setTranslation(p, true);
    else b.setNextKinematicTranslation(p);
  }
}
export function streamStatics(all) {
  statics.update(S.p.x, S.p.z, all ? 99 : 1);
}

export function physStep() {
  roofCarry(H);
  move.copy(S.p).sub(last);
  const jump = move.length() > 2.5; // R 키, 위상 도약 같은 순간 이동
  S.onBody = Math.max(0, (S.onBody || 0) - H);
  if (jump) {
    move.set(0, 0, 0);
    last.copy(S.p);
  }
  hero.setTranslation(last, true);
  move.divideScalar(H);
  hero.setLinvel(move, true);
  for (const f of before) f(H);
  world.step();
  const q = hero.translation(),
    w = hero.linvel();
  fix.set(q.x, q.y, q.z).sub(S.p);
  dv.set(w.x, w.y, w.z).sub(move);
  if (!jump && Number.isFinite(fix.x + fix.y + fix.z) && fix.length() < 2 && (fix.length() > 0.002 || dv.length() > 0.05)) {
    const up = dv.y > 0.02 && fix.y > 0.0005,
      fall = -S.v.y,
      k = dv.length();
    world.contactPairsWith(heroCol, (c) => owners.get(c.handle)?.onHero?.(S.v, k));
    S.p.add(fix);
    S.v.add(dv);
    if (up && fall > -1 && !S.rope.on) {
      if (!S.ground) hit(Math.max(0, fall));
      S.v.y = 0;
      S.ground = true;
      S.onBody = 0.05;
      world.contactPairsWith(heroCol, (c) => owners.get(c.handle)?.half && roofOn(owners.get(c.handle)));
    }
    if (k > 4) G.shake = Math.max(G.shake, Math.min(0.9, k * 0.05));
    if (S.p.y < HH && S.p.y > 0 && land(S.p.x, S.p.z)) S.p.y = HH;
  }
  last.copy(S.p);
}
const _q = new THREE.Quaternion(),
  _p = V(),
  _s = V(1, 1, 1);
export const bodyMatrix = (b, m) => {
  const t = b.translation(),
    r = b.rotation();
  return m.compose(_p.set(t.x, t.y, t.z), _q.set(r.x, r.y, r.z, r.w), _s);
};
