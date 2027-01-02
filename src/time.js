// 시간, 달력, 계절, 날씨. 현실 2분 = 게임 1시간
import * as THREE from 'three';
import { $, G, PI, S, V, clamp, damp, lerp, sin, cos } from './core.js';
import { U } from './surface.js';
import { Q, SUN, bakeEnv, camera, hemi, renderer, scene, sky, sun, rim } from './view.js';
import { cityMats, leafM, sea, setLeaves, streetMats, snowU } from './city.js';
import { propLeaves, bulbs } from './props.js';
import { detailNight } from './cityDetail.js';
import { bridgeNight } from './bridge.js';
import { emit, rv, streaks } from './fx.js';
import { sfx } from './audio.js';
import { smoke } from './textures.js';

export const HOUR = 120, // 게임 1시간의 현실 초
  MONTH = 3; // 한 달의 날 수. 실제 달력대로면 한 달에 24시간을 플레이해야 해서 줄였다
export const T = { h: 20, wx: 'cloudy', until: 23, cloud: 0.7, rain: 0, snow: 0, fog: 0, wind: 0.2, leaf: 0, wet: 0, white: 0, flash: 0 };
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
  { clear: 19, cloudy: 28, rain: 28, storm: 10, fog: 15 },
  { clear: 21, cloudy: 22, rain: 25, storm: 22, fog: 10 },
  { clear: 17, cloudy: 26, rain: 23, fog: 18, leaf: 16 },
  { clear: 17, cloudy: 26, snow: 30, blizzard: 12, fog: 15 },
]; // 늘 흐리고 젖은 도시. 맑은 날이 드물다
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
  [0, 0x72583f, 0x263248, 0x162034, 0xa8bce0, 0x32363f, 0xa6bfe8, 1.7, 0x7a90a8, 0x4c3e36, 1.5, 0.7, 0.3],
  [5, 0x6a605c, 0x2c384c, 0x182438, 0xa8bce0, 0x363a44, 0xa6bfe8, 1.5, 0x7a90a8, 0x4c3e36, 1.45, 0.65, 0.3],
  [6.4, 0xa5806c, 0x6a6266, 0x38425a, 0xe0b080, 0x847670, 0xe8b890, 1.5, 0x9a9498, 0x463c3a, 1.0, 0.5, 0.34],
  [8, 0xb0b4b0, 0x6888a6, 0x36587e, 0xe0d8c4, 0x82909e, 0xffdcb4, 3.2, 0xa8bccc, 0x4e4a48, 1.6, 0.22, 0.72],
  [12, 0xa8b6c0, 0x5c86b2, 0x28528a, 0xece4d0, 0x8496aa, 0xffeccc, 4.3, 0xb0c4d8, 0x5a524c, 1.75, 0.16, 0.82],
  [16, 0xbeb298, 0x708aa4, 0x385880, 0xf0c890, 0x989486, 0xffd8a4, 3.6, 0xaab0bc, 0x524844, 1.6, 0.24, 0.72],
  [18.2, 0xc26a40, 0x6e4044, 0x2a2630, 0xff8a3c, 0x85574a, 0xffa060, 2.2, 0xb48e84, 0x40303a, 0.95, 0.85, 0.42],
  [19.6, 0x8a5e4c, 0x3c3c50, 0x1a2238, 0xb07860, 0x584a46, 0xa9b4d4, 1.3, 0x868a9e, 0x4c3e38, 1.35, 1.0, 0.32],
  [21, 0x7e6448, 0x2a364c, 0x182238, 0xa8bce0, 0x383c46, 0xa6bfe8, 1.7, 0x7a90a8, 0x4c3e36, 1.5, 0.95, 0.3],
  [24, 0x72583f, 0x263248, 0x162034, 0xa8bce0, 0x32363f, 0xa6bfe8, 1.7, 0x7a90a8, 0x4c3e36, 1.5, 0.7, 0.3],
];
const BAND = 0.16; // 맑은 낮, 해 쪽 지평선에 서는 밝은 띠의 세기
const RAW = THREE.LinearSRGBColorSpace,
  A = new THREE.Color(),
  B = new THREE.Color(),
  mix = (o, a, b, t, raw) => o.setHex(a, raw ? RAW : undefined).lerp(raw ? B.setHex(b, RAW) : B.setHex(b), t);
let baked = -9,
  bakedC = 0, // 환경 반사를 구울 때의 시각과 구름
  rise = 0, // 먼지층 위로 올라온 정도
  leafKey = '';

/* 비, 눈, 꽃잎: 카메라를 따라다니는 상자 안에서 순환 */
const SN = 900,
  BOX = 34,
  sp = new Float32Array(SN * 3).map(() => Math.random()),
  sG = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(SN * 3), 3));
const RN = 3200,
  rainL = streaks(RN, [30, 22, 30], 0.0075),
  snowP = new THREE.Points(
    sG,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.13, map: smoke(), alphaMap: smoke(), transparent: true, depthWrite: false, opacity: 0.95 }),
  );
snowP.frustumCulled = snowP.visible = false;
scene.add(snowP);
const m1 = (x) => x - Math.floor(x),
  off = V();
function fall(dt) {
  if (G.room) return void (rainL.m.visible = snowP.visible = false); // 실내 무대(rooms.js)에는 비와 눈이 내리지 않는다
  off.x += T.wind * 5 * dt;
  off.z += T.wind * 3 * dt;
  const c = camera.position;
  if ((rainL.m.visible = T.rain > 0.03)) {
    const u = rainL.u;
    _p.set(T.wind * 4.5, -24, T.wind * 2.7);
    u.d.value.copy(_p).multiplyScalar(0.045);
    for (const k of ['x', 'y', 'z']) u.o.value[k] = (u.o.value[k] + _p[k] * dt) % u.B.value[k];
    u.c.value.copy(scene.fog.color).multiplyScalar(1.6).addScalar(0.05);
    u.a.value = 0.55;
    rainL.g.instanceCount = (RN * Math.min(1, T.rain)) | 0;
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
}
const _red = new THREE.Color(0.45, 0.05, 0.03),
  _dc = new THREE.Color();
function look(dt, w) {
  const h = G.room ? 17.5 : hour(); // 실내 무대(rooms.js)의 빛은 제 등이 정한다. 배우에게 어렴풋이 비치는 하늘만 여기서 오는데, 그 빛깔을 맞춘 때(시작 화면의 해 질 녘)로 묶어 어느 시각에 들어가도 같게 보인다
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
    if (j < 3) o.lerp(A.setRGB(g * 0.93, g, g * 1.1), c);
    else o.multiplyScalar(1 - c * 0.9);
  });
  T.flash = Math.max(0, T.flash - dt * 5);
  if (w.thunder && T.rain > 0.5 && Math.random() < dt * 0.09) {
    T.flash = 1;
    setTimeout(() => sfx('thunder', null, 0.4 + Math.random() * 0.6), 500 + Math.random() * 1500);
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
  f.lerp(A.setRGB(g * 0.92, g, g * 1.1).multiplyScalar(dim), c);
  if (T.white > 0.2 || T.fog > 0.3) f.lerp(A.setRGB(g * 1.05, g * 1.08, g * 1.12), 0.3);
  if (dm > 0.01) f.lerp(A.setHex(G.doomC || 0xff3020).lerp(_red, 0.55).multiplyScalar(0.28), dm);
  // 지붕 위로 오르면 먼지층을 벗어나 두 배 멀리 보이고, 맑은 낮에는 길에서도 더 멀리 트인다. 먼 도시를 세우는 단계에서만 그러고, 시작 화면과 이야기 장면과 레이드와 안개 낀 날은 그대로 둔다. 끝은 하늘 지붕(800m) 안쪽이어야 한다
  const open = G.viewH == null;
  rise = !open ? 0 : damp(rise, Q.far ? Math.max(clamp((camera.position.y - 15) / 35, 0, 1), 0.6 * (1 - nt) * (1 - T.cloud)) * (1 - T.fog) * (1 - dm) : 0, 1.6, dt);
  scene.fog.far = Math.min(770, (400 - T.fog * 270) * Math.min(1.2, Q.view / 460) * (1 + rise));
  scene.fog.near = (40 + (open ? 50 * (1 - T.cloud) : 0) + 90 * rise) * (1 - T.fog * 0.9) * Math.min(1, Q.view / 460);
  // 해와 달
  const dayT = clamp((h - 5.4) / 13.6, 0, 1),
    isDay = h > 5.4 && h < 19,
    an = (isDay ? dayT : ((h + 5) % 24) / 10.4) * PI;
  SUN.set(-cos(an) * 0.8, Math.max(0.13, sin(an) * (isDay ? 0.95 : 0.8)), -0.5).normalize();
  const edge = clamp(sin(an) * 6, 0, 1);
  mix(sun.color, a[6], b[6], t);
  u.bd.value.copy(sun.color).multiplyScalar(BAND * (1 - nt) * (1 - T.cloud) * (1 - dm) * clamp((SUN.y - 0.2) * 3, 0, 1)); // 맑은 낮에만 해 쪽 지평선이 밝다
  // 눈이 덮인 맑은 낮에는 해를 누른다: 하얀 눈밭의 결이 날아가지 않게
  sun.intensity = n(7) * 1.08 * edge * (1 - T.white * 0.35 * (1 - nt)) * (1 - T.cloud * lerp(0.93, 0.7, nt)) * (1 - dm * 0.45) + T.flash * 3;
  if (dm > 0.01) sun.color.lerp(A.setHex(G.doomC || 0xff3020).lerp(_red, 0.3), dm * 0.7);
  mix(hemi.color, a[8], b[8], t);
  mix(hemi.groundColor, a[9], b[9], t);
  for (const c of [hemi.color, hemi.groundColor]) c.lerp(A.setScalar(c.r * 0.35 + c.g * 0.45 + c.b * 0.2), 0.35 + T.cloud * 0.2);
  hemi.intensity = n(10) * 0.95 * (1 + T.cloud * 0.12 * nt) * (1 - dm * 0.55) + T.flash * 2.5;
  rim.intensity = G.rimAt ? G.rimAt[2] : 0.7 + 0.45 * (1 - nt);
  scene.environmentIntensity = n(12) * 0.75 * (1 - T.cloud * 0.25) * (1 - dm * 0.5);
  for (const m of cityMats) m.emissiveIntensity = lerp(n(11), 1, dm * 0.6) + T.cloud * 0.25 * (1 - nt);
  for (const m of streetMats) {
    m.roughness = 1 - T.wet * 0.5;
    m.color.setScalar((m.map ? 1 : 0.1) * (1 - T.wet * 0.38)); // 그림이 없는 재질은 연석뿐이다
  }
  snowU.value = T.white;
  U.uWet.value = T.wet;
  U.uT.value = G.clock;
  U.uDay.value = 1 - nt;
  U.uShop.value = h >= 22 || h < 7 ? 0.03 : 0.14 + nt * 0.5 + T.cloud * 0.4 * (1 - nt);
  G.look = G.room ? [0, 0] : [night(), T.cloud]; // 후처리의 색 보정과 빛 번짐이 읽는다(post.js): 밤인 정도, 구름. 실내 무대에는 더하지 않는다
  sea.material.color.setRGB(0.016, 0.03, 0.034).multiplyScalar(0.6 + (1 - nt) * 0.9);
  bulbs.night(nt, dt);
  detailNight(nt, h);
  bridgeNight(nt, G.clock);
  const lk = season() + (month() === 5 ? 'm' : '');
  if (lk !== leafKey) {
    leafKey = lk;
    propLeaves(PAL[month() === 5 ? 4 : season()]);
    setLeaves(PAL[month() === 5 ? 4 : season()]);
  }
  if (Math.abs(h - baked) > 0.7 || (!G.tale && Math.abs(T.cloud - bakedC) > 0.25)) {
    baked = h;
    bakedC = T.cloud;
    bakeEnv();
  }
  G.room?.light(dt, T); // 실내 무대에서는 방의 등이 해와 하늘빛을 대신한다
}
// 봄 여름 가을 겨울(눈 덮인 가지) 5월
const PAL = [
  ['#4b5240', '#565c48', '#3f4638', '#626650', '#50564a'],
  ['#2f4a30', '#3a5637', '#46613d', '#2a422a', '#54693f'],
  ['#7a3f22', '#8a5a2a', '#6b2f22', '#8f7038', '#5c4028'],
  ['#8f979e', '#7c858d', '#6f6a64', '#a3abb2', '#6b655f'],
  ['#46603a', '#52703f', '#3c5433', '#63794a', '#4d6640'],
];
export const resetTime = () => {
  Object.assign(T, { h: 20, wx: 'cloudy', until: 23, cloud: 0.7, rain: 0, snow: 0, fog: 0, wind: 0.2, leaf: 0, wet: 0, white: 0 });
  baked = -9;
};
