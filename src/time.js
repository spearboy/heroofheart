// 시간, 달력, 계절, 날씨. 현실 2분 = 게임 1시간
import * as THREE from 'three';
import { $, G, PI, S, V, clamp, damp, lerp, sin, cos } from './core.js';
import { U } from './surface.js';
import { Q, SUN, bakeEnv, camera, hemi, renderer, scene, sky, sun, rim } from './view.js';
import { cityMats, leafM, sea, setLeaves, streetMats, snowU } from './city.js';
import { propLeaves, bulbs } from './props.js';
import { detailNight } from './cityDetail.js';
import { emit, rv } from './fx.js';
import { noise, rainS } from './audio.js';
import { smoke } from './textures.js';

export const HOUR = 120, // 게임 1시간의 현실 초
  MONTH = 3; // 한 달의 날 수. 실제 달력대로면 한 달에 24시간을 플레이해야 해서 줄였다
export const T = { h: 8, wx: 'clear', until: 14, cloud: 0.15, rain: 0, snow: 0, fog: 0, wind: 0.2, leaf: 0, wet: 0, white: 0, flash: 0 };
const clock = () => T.h % 24;
export const hour = () => (G.viewH ?? T.h) % 24, // viewH: 메뉴와 이야기 장면의 시간대. 저장되는 도시 시간(T.h)은 그대로다
  day = () => Math.floor(T.h / 24),
  month = () => ((3 + Math.floor(day() / MONTH)) % 12) + 1,
  season = () => [3, 3, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3][month() - 1], // 봄 여름 가을 겨울
  night = () => {
    const h = hour();
    return h < 12 ? clamp((6.6 - h) / 1.2, 0, 1) : clamp((h - 17.8) / 1.2, 0, 1);
  };
export const WX = {
  clear: { ko: '맑음', cloud: 0.12 },
  cloudy: { ko: '흐림', cloud: 0.8, fog: 0.15 },
  rain: { ko: '비', cloud: 0.9, rain: 0.6, fog: 0.3, wind: 0.4 },
  storm: { ko: '뇌우', cloud: 1, rain: 1, fog: 0.45, wind: 1, thunder: 1 },
  fog: { ko: '안개', cloud: 0.6, fog: 1 },
  snow: { ko: '눈', cloud: 0.8, snow: 0.5, fog: 0.35 },
  blizzard: { ko: '눈보라', cloud: 1, snow: 1, fog: 0.75, wind: 1 },
  petal: { ko: '꽃바람', cloud: 0.2, leaf: 1, wind: 0.6 },
  heat: { ko: '폭염', cloud: 0.05, fog: 0.12 },
  leaf: { ko: '낙엽바람', cloud: 0.35, leaf: 1, wind: 0.8 },
};
const DOOM = { cloud: 1, fog: 0.22, wind: 0.9 };
export const TABLE = [
  { clear: 42, cloudy: 20, rain: 18, fog: 6, petal: 14 },
  { clear: 38, cloudy: 14, rain: 20, storm: 15, heat: 13 },
  { clear: 42, cloudy: 18, rain: 12, fog: 13, leaf: 15 },
  { clear: 34, cloudy: 22, snow: 27, blizzard: 9, fog: 8 },
];
export function rollWeather() {
  const t = TABLE[season()];
  let r = Math.random() * Object.values(t).reduce((a, b) => a + b);
  T.wx = Object.keys(t).find((k) => (r -= t[k]) < 0) || 'clear';
  T.until = T.h + 3 + Math.random() * 5;
}
export const label = () => {
  const h = clock() | 0;
  return `${month()}월 ${(day() % MONTH) + 1}일  ${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${String(((clock() % 1) * 6) | 0)}0  ${WX[T.wx].ko}`;
};

/* 하늘 색: [시각, 지평선, 중간, 천정, 해 주변, 안개, 햇빛 색, 세기, 하늘빛, 땅빛, 세기, 창문 불빛, 환경 반사] */
const K = [
  [0, 0x1c2140, 0x131a36, 0x080c1f, 0x8fa6d8, 0x171c30, 0x9db4f0, 0.7, 0x5a6ca6, 0x262233, 0.75, 0.55, 0.14],
  [5, 0x2c2c50, 0x1a2145, 0x0c1230, 0x8fa6d8, 0x23263e, 0x9db4f0, 0.6, 0x5a6ca6, 0x262233, 0.75, 0.5, 0.15],
  [6.2, 0xf2a588, 0x8f82b4, 0x3a4a86, 0xffb878, 0xc9a09c, 0xffb68c, 1.6, 0xd8b8c4, 0x4c3f5c, 0.9, 0.5, 0.4],
  [8, 0xcfe0ea, 0x93bfe2, 0x447fc0, 0xfff0c8, 0xc2d2dc, 0xffefd8, 3.0, 0xdcebff, 0x6b6470, 1.15, 0.08, 0.62],
  [12, 0xc8deec, 0x82b6e3, 0x3272bf, 0xfff8e4, 0xbfd3e0, 0xfffaf0, 3.5, 0xe2efff, 0x77706f, 1.25, 0.04, 0.68],
  [16, 0xe6d8c6, 0x96b3d4, 0x4573b0, 0xffe4b0, 0xd0c8c4, 0xffe6bc, 3.2, 0xe6e4ee, 0x72666a, 1.15, 0.12, 0.62],
  [18.2, 0xf08f70, 0x9e5c8f, 0x332e6b, 0xff9940, 0xdf9a86, 0xffb478, 2.6, 0xffd9c4, 0x54407a, 1.1, 0.9, 0.5],
  [19.6, 0x7a4a6c, 0x43376a, 0x1a1c44, 0xb87090, 0x4c3d5c, 0xa8a8d8, 0.7, 0x8a7cb0, 0x322a48, 0.85, 1.15, 0.25],
  [21, 0x232648, 0x151b3a, 0x090d22, 0x8fa6d8, 0x1b2036, 0x9db4f0, 0.7, 0x5a6ca6, 0x262233, 0.75, 1.1, 0.15],
  [24, 0x1c2140, 0x131a36, 0x080c1f, 0x8fa6d8, 0x171c30, 0x9db4f0, 0.7, 0x5a6ca6, 0x262233, 0.75, 0.55, 0.14],
];
const RAW = THREE.LinearSRGBColorSpace,
  A = new THREE.Color(),
  B = new THREE.Color(),
  mix = (o, a, b, t, raw) => o.setHex(a, raw ? RAW : undefined).lerp(raw ? B.setHex(b, RAW) : B.setHex(b), t);
let baked = -9,
  leafKey = '';

/* 비, 눈, 꽃잎: 카메라를 따라다니는 상자 안에서 순환 */
const RN = 1100,
  SN = 900,
  BOX = 34,
  rp = new Float32Array(RN * 3).map(() => Math.random()),
  sp = new Float32Array(SN * 3).map(() => Math.random()),
  rG = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(RN * 6), 3)),
  sG = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(SN * 3), 3));
const rainL = new THREE.LineSegments(rG, new THREE.LineBasicMaterial({ color: 0xb8cce0, transparent: true, opacity: 0.32, depthWrite: false })),
  snowP = new THREE.Points(
    sG,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.13, map: smoke(), alphaMap: smoke(), transparent: true, depthWrite: false, opacity: 0.95 }),
  );
rainL.frustumCulled = snowP.frustumCulled = false;
rainL.visible = snowP.visible = false;
scene.add(rainL, snowP);
const m1 = (x) => x - Math.floor(x),
  off = V();
function fall(dt) {
  off.x += T.wind * 5 * dt;
  off.z += T.wind * 3 * dt;
  const c = camera.position;
  rainL.visible = T.rain > 0.03;
  if (rainL.visible) {
    const a = rG.attributes.position.array,
      n = Math.min(RN, (RN * T.rain) | 0),
      wx = T.wind * 0.12;
    for (let i = 0; i < n; i++) {
      rp[i * 3 + 1] = m1(rp[i * 3 + 1] - (dt * 26) / BOX);
      const x = c.x + (m1(rp[i * 3] - (c.x - off.x * 3) / BOX) - 0.5) * BOX,
        z = c.z + (m1(rp[i * 3 + 2] - (c.z - off.z * 3) / BOX) - 0.5) * BOX,
        y = c.y + (rp[i * 3 + 1] - 0.4) * BOX * 0.7;
      a[i * 6] = x;
      a[i * 6 + 1] = y;
      a[i * 6 + 2] = z;
      a[i * 6 + 3] = x - wx;
      a[i * 6 + 4] = y + 0.75;
      a[i * 6 + 5] = z - wx * 0.6;
    }
    rG.setDrawRange(0, n * 2);
    rG.attributes.position.needsUpdate = true;
    for (let i = 0; i < T.rain * 3; i++)
      if (c.y < 12) {
        _p.set(c.x + rv() * 12, 0.04, c.z + rv() * 12);
        emit(_p, off0.set(0, 1.2, 0), { c: 0xcfdfec, size: 0.09, life: 0.18, g: 6, a: 0.5 });
      }
  }
  const s = Math.max(T.snow, T.leaf * 0.35);
  snowP.visible = s > 0.03;
  if (snowP.visible) {
    const a = sG.attributes.position.array,
      n = (SN * s) | 0,
      leafy = T.leaf > T.snow;
    for (let i = 0; i < n; i++) {
      sp[i * 3 + 1] = m1(sp[i * 3 + 1] - (dt * (leafy ? 1.1 : 1.7 + T.wind * 2)) / BOX);
      const w = sin(G.clock * 1.3 + i) * 0.6;
      a[i * 3] = c.x + (m1(sp[i * 3] - (c.x - off.x * (leafy ? 1 : 1.6)) / BOX) - 0.5) * BOX + w;
      a[i * 3 + 1] = c.y + (sp[i * 3 + 1] - 0.45) * BOX * 0.8;
      a[i * 3 + 2] = c.z + (m1(sp[i * 3 + 2] - (c.z - off.z * (leafy ? 1 : 1.6)) / BOX) - 0.5) * BOX + w * 0.7;
    }
    sG.setDrawRange(0, n);
    sG.attributes.position.needsUpdate = true;
    snowP.material.size = leafy ? 0.2 : 0.15;
    snowP.material.color.set(leafy ? (season() === 2 ? 0xd9782c : 0xffb7cf) : 0xffffff);
  }
}
const _p = V(),
  off0 = V();

export function updateTime(dt, mine = true) {
  if (S.mode === 'play' || !mine || G.live) T.h += dt / HOUR;
  if (mine && (T.h > T.until || !(T.wx in TABLE[season()]))) rollWeather();
  const w = G.doom > 0.3 ? DOOM : WX[T.wx], // 레이드 동안은 하늘이 검붉게 덮인다. 저장되는 날씨는 그대로다
    k = 1 - Math.exp(-dt * 0.22);
  for (const n of ['cloud', 'rain', 'snow', 'fog', 'leaf']) T[n] += ((w[n] || 0) - T[n]) * k;
  T.wind += ((w.wind ?? 0.15) - T.wind) * k;
  T.wet = clamp(T.wet + (T.rain > 0.15 ? 0.05 : -0.012) * dt, 0, 1);
  T.white = clamp(T.white + (T.snow > 0.15 ? 0.03 : season() === 3 ? -0.002 : -0.03) * dt, 0, 1);
  look(dt, w);
  fall(dt);
  if (rainS) rainS.gain.value = damp(rainS.gain.value, S.mode === 'play' ? T.rain * 0.16 : 0, 2, dt);
}
const _red = new THREE.Color(0.45, 0.05, 0.03),
  _dc = new THREE.Color();
function look(dt, w) {
  const h = hour();
  let i = 1;
  while (K[i][0] < h) i++;
  const a = K[i - 1],
    b = K[i],
    t = (h - a[0]) / (b[0] - a[0]),
    n = (j) => lerp(a[j], b[j], t),
    u = sky.material.uniforms,
    c = T.cloud * 0.85,
    dm = (G.doom || 0) * 0.85, // 레이드: 한낮도 밤처럼 어두워지고 등불이 켜진다
    nt = lerp(night(), 1, dm * 0.8),
    dim = 1 - T.cloud * 0.25;
  ['a', 'b', 'c0', 'g'].forEach((x, j) => {
    const o = mix(u[x].value, a[j + 1], b[j + 1], t, true),
      g = (o.r * 0.3 + o.g * 0.5 + o.b * 0.2) * dim;
    if (j < 3) o.lerp(A.setRGB(g * 0.97, g, g * 1.05), c);
    else o.multiplyScalar(1 - c * 0.9);
  });
  T.flash = Math.max(0, T.flash - dt * 5);
  if (w.thunder && T.rain > 0.5 && Math.random() < dt * 0.09) {
    T.flash = 1;
    setTimeout(() => noise(2.6, 130, 0.7), 500 + Math.random() * 1500);
  }
  if (dm > 0.01) {
    A.setHex(G.doomC || 0xff3020).lerp(_red, 0.55);
    u.a.value.lerp(_dc.copy(A).multiplyScalar(0.5), dm);
    u.b.value.lerp(_dc.copy(A).multiplyScalar(0.16), dm);
    u.c0.value.lerp(_dc.copy(A).multiplyScalar(0.05), dm);
    if (Math.random() < dt * 0.22) T.flash = 0.7;
  }
  u.st.value = nt * (1 - T.cloud);
  u.cl.value = T.cloud;
  u.tt.value = G.clock;
  const f = mix(scene.fog.color, a[5], b[5], t),
    g = (f.r + f.g + f.b) / 3;
  f.lerp(A.setRGB(g * 0.96, g, g * 1.05).multiplyScalar(dim), c);
  if (T.white > 0.2 || T.fog > 0.3) f.lerp(A.setRGB(g * 1.05, g * 1.08, g * 1.12), 0.3);
  if (dm > 0.01) f.lerp(A.setHex(G.doomC || 0xff3020).lerp(_red, 0.55).multiplyScalar(0.28), dm);
  scene.fog.far = (430 - T.fog * 300) * Math.min(1.2, Q.view / 460);
  scene.fog.near = (90 - T.fog * 82) * Math.min(1, Q.view / 460);
  // 해와 달
  const dayT = clamp((h - 5.4) / 13.6, 0, 1),
    isDay = h > 5.4 && h < 19,
    an = (isDay ? dayT : ((h + 5) % 24) / 10.4) * PI;
  SUN.set(-cos(an) * 0.8, Math.max(0.13, sin(an) * (isDay ? 0.95 : 0.8)), -0.5).normalize();
  const edge = clamp(sin(an) * 6, 0, 1);
  mix(sun.color, a[6], b[6], t);
  sun.intensity = n(7) * 1.08 * edge * (1 - T.cloud * 0.78) * (1 - dm * 0.45) + T.flash * 3;
  if (dm > 0.01) sun.color.lerp(A.setHex(G.doomC || 0xff3020).lerp(_red, 0.3), dm * 0.7);
  mix(hemi.color, a[8], b[8], t);
  mix(hemi.groundColor, a[9], b[9], t);
  for (const c of [hemi.color, hemi.groundColor]) c.lerp(A.setScalar(c.r * 0.35 + c.g * 0.45 + c.b * 0.2), 0.5);
  hemi.intensity = n(10) * 0.95 * (1 + T.cloud * 0.12) * (1 - dm * 0.55) + T.flash * 2.5;
  rim.intensity = 0.35 + 0.8 * (1 - nt);
  scene.environmentIntensity = n(12) * 0.75 * (1 - T.cloud * 0.25) * (1 - dm * 0.5);
  for (const m of cityMats) m.emissiveIntensity = lerp(n(11), 1, dm * 0.6) + T.cloud * 0.25 * (1 - nt);
  for (const m of streetMats) {
    m.roughness = 1 - T.wet * 0.5;
    m.color.setScalar(1 - T.wet * 0.38);
  }
  snowU.value = T.white;
  U.uWet.value = T.wet;
  U.uT.value = G.clock;
  U.uDay.value = 1 - nt;
  U.uShop.value = h >= 22 || h < 7 ? 0.03 : 0.22 + nt * 0.75;
  sea.material.color.setRGB(0.02, 0.075, 0.1).multiplyScalar(0.5 + (1 - nt) * 0.8);
  sea.material.normalMap?.offset.set(G.clock * 0.012, G.clock * 0.008);
  bulbs.night(nt, dt);
  detailNight(nt, h);
  const lk = season() + (month() === 5 ? 'm' : '');
  if (lk !== leafKey) {
    leafKey = lk;
    propLeaves(PAL[month() === 5 ? 4 : season()]);
    setLeaves(PAL[month() === 5 ? 4 : season()]);
  }
  if (Math.abs(T.h - baked) > 0.7) {
    baked = T.h;
    bakeEnv();
  }
}
// 봄(벚꽃) 여름 가을 겨울(눈 덮인 가지) 5월(신록)
const PAL = [
  ['#f3b6c8', '#f9cfdb', '#e893ae', '#f7dde4', '#c9d49a'],
  ['#3f7038', '#4f8544', '#5f9a4c', '#39632f', '#76a955'],
  ['#c9632a', '#dd8a32', '#b5402a', '#e3b045', '#8a5a2c'],
  ['#dfe6ee', '#c9d2dc', '#b9aea4', '#eef2f7', '#a59a90'],
  ['#6fa552', '#8cbf63', '#5b8f47', '#a5cf78', '#7fb25a'],
];
export const resetTime = () => {
  Object.assign(T, { h: 8, wx: 'clear', until: 14, cloud: 0.12, rain: 0, snow: 0, fog: 0, wind: 0.2, leaf: 0, wet: 0, white: 0 });
  baked = -9;
};
