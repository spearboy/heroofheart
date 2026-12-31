// 둘레 소리: 비, 바람, 거리, 바다가 자리와 날씨와 속도에 따라 섞이고, 가끔 먼 데서 사이렌이나 뱃고동이 들린다
import { G, S, V, clamp, damp } from './core.js';
import { hum, sfx } from './audio.js';
import { T, night } from './time.js';
import { SEA, kindAt, wet } from './city.js';
import { engine } from './ride.js';
const FAR = [['siren', 'heli', 'siren'], ['siren', 'train'], ['siren', 'twohorn'], ['foghorn', 'buoy', 'twohorn', 'train']]; // 도심, 주거, 구시가, 항만
let next = 12,
  sea = 0,
  scan = 0;
const m = {};
export function ambience(dt, sp) {
  const p = S.p,
    play = S.mode === 'play' ? 1 : 0.45, // 차림표에서는 낮게 깔린다
    up = clamp(p.y / 120, 0, 1),
    n = night(),
    kind = kindAt(p.x, p.z);
  if ((scan -= dt) < 0) {
    // 둘레 여덟 곳 가운데 물이 많을수록 바다 소리가 커진다
    scan = 0.5;
    let k = 0;
    for (let i = 0; i < 8; i++) for (const r of [30, 70]) k += wet(p.x + Math.sin(i * 0.785) * r, p.z + Math.cos(i * 0.785) * r) ? (r < 50 ? 2 : 1) : 0;
    sea = clamp(k / 12, 0, 1);
  }
  const want = {
    rain: T.rain * 0.75 * (1 - up * 0.3),
    wind: 0.1 + up * 0.5 + (S.mode === 'play' ? clamp((sp - 9) / 40, 0, 1) * 0.9 : 0),
    city: 0.5 * (1 - up * 0.6) * (0.35 + n * 0.65) * (1 - sea * 0.5),
    traffic: [0.55, 0.3, 0.3, 0.2][kind] * (1 - up * 0.7) * (1 - n * 0.55) * (1 - sea * 0.6),
    vent: kind === 3 ? 0.35 * (1 - up) : 0,
    sea: sea * 0.55 * (1 - up * 0.8),
  };
  for (const k in want) hum(k, (m[k] = damp(m[k] || 0, want[k] * play, k === 'wind' ? 6 : 1.2, dt)), k === 'wind' ? 0.85 + clamp(sp / 60, 0, 1) * 0.5 : 1);
  const s = G.me?.S;
  const [e, er] = engine(),
    j = G.me?.ch.fly ? (G.me.jetK || 0) * 0.55 : 0;
  hum('jet', Math.max(e * play, j), e > j ? er : 0.75 + (G.me?.jetK || 0) * 0.5);
  hum('flame', s && G.me.ci === 0 && s.boost && !s.ride ? 0.7 : 0, 1.2);
  if (S.mode !== 'play' || G.raidP || (next -= dt) > 0) return;
  next = 28 + Math.random() * 40;
  const L = FAR[kind],
    a = Math.random() * 6.28;
  sfx(L[(Math.random() * L.length) | 0], V(p.x + Math.sin(a) * 45, p.y + 10, p.z + Math.cos(a) * 45), 1.6);
}
