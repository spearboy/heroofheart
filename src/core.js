import * as THREE from 'three';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  Q = () => new THREE.Quaternion();
export const { clamp, lerp } = THREE.MathUtils,
  $ = (id) => document.getElementById(id);
export const UP = V(0, 1, 0),
  PI = Math.PI,
  sin = Math.sin,
  cos = Math.cos;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = (a) => Math.atan2(sin(a), cos(a));
export const rnd = () => {
  G.seed = (G.seed * 16807) % 2147483647;
  return G.seed / 2147483647;
};
export const UA = 0.29,
  FA = 0.26,
  TH = 0.43,
  SH = 0.42,
  FOOT = 0.08;
export const LEG = 0.05 + TH + SH + FOOT,
  HH = LEG,
  R = 0.35; // 골반에서 발바닥까지 = 충돌 상자 반높이
export const newRope = () => ({ on: false, a: V(), phys: V(), L: 0, min: 0, t: 0, held: 0, tension: 0, hand: 'R', btn: 0 });
export const S = {
  hp: 100,
  hpMax: 100,
  p: V(),
  prev: V(),
  v: V(),
  yaw: 0,
  yawRate: 0,
  ground: true,
  phase: 0,
  land: 0,
  landPow: 0,
  air: 0,
  trick: null,
  queue: null,
  lastTrick: '',
  energy: 100,
  boost: false,
  rope: newRope(),
  rope2: newRope(),
  swing: true,
  fight: false,
  hook: newRope(),
  wall: null,
  zip: 0,
  charge: 0,
  swapT: 0,
  cd: 0,
  skN: 0,
  over: 0,
  quake: 0,
  slam: false,
  jc: 0,
  jcOn: false,
  mode: 'menu',
  combo: 0,
  wish: V(),
};
export const cam = { yaw: 0, pitch: 0.18, dist: null, fp: false };
export const keys = {};
export const FWD = V(0, 0, 1);
export const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const DT = 1 / 120;
// 여러 파일이 함께 바꾸는 값
export const G = { me: null, shake: 0, clock: 0, camRoll: 0, curZone: -1, nextZone: -1, msgT: 0, seed: 7, paused: false, locked: false, mode: 'city' };
