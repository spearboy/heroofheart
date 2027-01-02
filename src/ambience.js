// 둘레 소리: 비, 바람, 거리, 바다가 자리와 날씨와 속도에 따라 섞이고, 가끔 먼 데서 사이렌이나 뱃고동이 들린다.
// 물가에서는 물이 둑을 치고 항만에서는 매어 둔 배가 삐걱거린다. 천막이 타는 동안에는 불길이 우르릉거리고 나무가 터진다.
// 거리에서는 가까이 나와 있는 시민이 많을수록 말소리가 깔리고, 구경꾼이 모이면 웅성거린다.
// 이야기 장면의 샷에 amb: { 이름: 세기(0~1) } 를 적으면 그 샷 동안 바탕이 깔린다.
//   deck 배 갑판(뭍의 소리는 멀어지고 파도, 삐걱임, 뱃전의 물)  fair 서커스 터의 북적임  house 객석의 말소리  panic 갇힌 객석의 아우성  hush 실내의 술렁임  murmur 구경꾼  chatter 거리의 말소리
import { G, S, V, clamp, damp } from './core.js';
import { hum, sfx } from './audio.js';
import { T, night } from './time.js';
import { EDGE, SEA, kindAt, land } from './city.js';
import { engine } from './ride.js';
import { LOT, ablaze } from './circus.js';
import { peek } from './tale.js';
import { camera } from './view.js';
import { crowd } from './people.js';
const FAR = [['siren', 'heli', 'siren'], ['siren', 'train'], ['siren', 'twohorn'], ['foghorn', 'buoy', 'twohorn', 'train']]; // 도심, 주거, 구시가, 항만
let next = 12,
  sea = 0,
  scan = 0,
  pop = 0,
  quay = 5,
  folk = 0,
  gawk = 0;
const NONE = {},
  MUTE = new Set(['off', 'doll', 'getup', 'flinch', 'flee', 'cower']); // 말소리를 내지 않는 시민: 자리에 없거나, 쓰러졌거나, 놀라 달아나는 사람
const m = {};
export function ambience(dt, sp) {
  const p = S.p,
    play = S.mode === 'play' ? 1 : 0.45, // 차림표에서는 낮게 깔린다
    up = clamp(p.y / 120, 0, 1),
    n = night(),
    kind = kindAt(p.x, p.z),
    r = peek(),
    amb = (r && r.shots[r.i]?.amb) || G.room?.amb || NONE, // 이 샷의 바탕. 적지 않았으면 실내 무대(rooms.js)의 것
    wall = G.room ? 0 : 1, // 방 안에서는 도시와 바다가 들리지 않고 빗소리만 벽 너머로 낮게 남는다
    deck = amb.deck || 0,
    inland = deck ? 0.15 : 1, // 갑판에서는 뭍의 소리가 멀다
    ear = G.tale ? camera.position : p, // 이야기 장면에서는 카메라가 귀다
    blaze = ablaze() ? clamp(1.25 - Math.hypot(ear.x - LOT.x, ear.y, ear.z - LOT.z) / 80, 0, 1) : 0; // 타는 천막에 가까울수록
  if ((scan -= dt) < 0) {
    // 둘레 여덟 곳 가운데 물이 많을수록 바다 소리가 커진다. 강은 바다보다 잔잔해 0.6 만 친다
    scan = 0.5;
    let k = 0;
    for (let i = 0; i < 8; i++)
      for (const r of [30, 70]) {
        const x = p.x + Math.sin(i * 0.785) * r,
          z = p.z + Math.cos(i * 0.785) * r;
        if (!land(x, z)) k += (r < 50 ? 2 : 1) * (Math.max(Math.abs(x), Math.abs(z)) < EDGE ? 0.6 : 1); // land 는 물이면 0 (wet 은 칸 번호를 받으므로 여기에 좌표를 넘기면 물가를 알아보지 못한다)
      }
    sea = clamp(k / 12, 0, 1) * wall;
    folk = gawk = 0; // 둘레 26m 안에 나와 있는 시민과 그 가운데 구경하거나 찍는 사람. 장면의 군중은 샷의 amb 가 정한다
    if (!G.tale) for (const c of crowd) if (!MUTE.has(c.st) && Math.hypot(c.p.x - p.x, c.p.z - p.z) < 26) folk++, (c.st === 'gawk' || c.st === 'film') && gawk++;
  }
  const want = {
    rain: T.rain * (wall ? 0.75 : 0.3) * (1 - up * 0.3),
    wind: 0.1 * wall + up * 0.5 + (S.mode === 'play' ? clamp((sp - 9) / 40, 0, 1) * 0.9 : 0),
    city: 0.5 * (1 - up * 0.6) * (0.35 + n * 0.65) * (1 - sea * 0.5) * inland * wall,
    traffic: [0.55, 0.3, 0.3, 0.2][kind] * (1 - up * 0.7) * (1 - n * 0.55) * (1 - sea * 0.6) * inland * wall,
    vent: amb.vent ?? (kind === 3 ? 0.35 * (1 - up) * wall : 0),
    sea: Math.max(sea, deck) * 0.55 * (1 - up * 0.8),
    moor: Math.max(deck, kind === 3 ? sea * 0.3 * (1 - up) : 0),
    blaze: Math.max(blaze * 0.8, amb.fire || 0), // 천막을 삼키는 불길, 벽난로와 난로
    fair: amb.fair || 0,
    house: amb.house || 0,
    panic: amb.panic || 0,
    hush: amb.hush || 0,
    murmur: Math.max(amb.murmur || 0, clamp((gawk - 1) / 5, 0, 1) * 0.45 * (1 - up)), // 구경꾼이 둘 넘게 모이면
    chatter: Math.max(amb.chatter || 0, clamp((folk - 3) / 12, 0, 1) * 0.28 * (1 - up)), // 가까이 나와 있는 시민이 많을수록
  };
  for (const k in want) hum(k, (m[k] = damp(m[k] || 0, want[k] * play, k === 'wind' ? 6 : 1.2, dt)), k === 'wind' ? 0.85 + clamp(sp / 60, 0, 1) * 0.5 : 1);
  const s = G.me?.S;
  const [e, er] = engine(),
    j = G.me?.ch.fly ? (G.me.jetK || 0) * 0.55 : 0;
  hum('jet', Math.max(e * play, j), e > j ? er : 0.75 + (G.me?.jetK || 0) * 0.5);
  const fl = s && G.me.ci === 0 && s.boost && !s.ride ? 0.7 : 0, // 애셔의 불길
    bz = m.blaze;
  hum('flame', Math.max(fl, bz), fl > bz ? 1.2 : 0.82); // 타는 천막 밑에는 낮은 울림이 깔린다
  if (bz > 0.04 && (pop -= dt) < 0) (pop = 0.1 + Math.random() * 0.5), sfx('crackle', V(LOT.x + (Math.random() - 0.5) * 18, 1 + Math.random() * 7, LOT.z + (Math.random() - 0.5) * 18), (0.6 + Math.random() * 0.9) * play); // 기둥과 객석이 타닥거리며 터진다
  if ((deck || (sea > 0.3 && S.mode === 'play' && !G.raidP)) && (quay -= dt) < 0) {
    quay = 0.3; // 고른 자리가 물이 아니면 곧 다시 고른다
    const a = Math.random() * 6.28,
      d = deck ? 3 + Math.random() * 6 : 10 + Math.random() * 16,
      x = p.x + Math.sin(a) * d,
      z = p.z + Math.cos(a) * d,
      ck = deck ? 0.5 : kind === 3 ? 0.35 : 0; // 삐걱임은 배가 있는 곳에서만
    if (deck || !land(x, z)) (quay = deck ? 1.5 + Math.random() * 2.5 : 4 + Math.random() * 7), sfx(Math.random() < ck ? 'creak' : 'lap', V(x, deck ? p.y : SEA, z), deck ? (0.6 + deck) * play : 1.5);
  }
  if (S.mode !== 'play' || G.raidP || (next -= dt) > 0) return;
  next = 28 + Math.random() * 40;
  const L = FAR[kind],
    a = Math.random() * 6.28;
  sfx(L[(Math.random() * L.length) | 0], V(p.x + Math.sin(a) * 45, p.y + 10, p.z + Math.cos(a) * 45), 1.6);
}
