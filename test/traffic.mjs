// 1분 동안 교통 흐름 점검
import {G} from './env.mjs';
const S = G.S, ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; }, run = n => { for (let i = 0; i < n; i++) G.frame(1 / 60); };
G.pause(true); G.setChar(0); G.start(); let nan = 0, dist = 0;
const warp = (x, y, z) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = false; run(1); };
G.start(); warp(22, 100, 22); let cr = 0, log = new Set(); for (let i = 0; i < 3600; i++) { S.p.set(22, 100, 22); S.prev.copy(S.p); S.v.set(0, 0, 0); G.frame(1 / 60); for (const c of G.cars) { const t = c.b.translation(); if (!Number.isFinite(t.x)) nan++; } for (const c of G.cars) dist += c.now / 60; if (i % 60 === 0) cr = Math.max(cr, G.cars.filter(c => c.hurt > 0).length); } ok('1분 교통: 사고 차량 최대 ' + cr + '대', cr <= 2); ok('비정상 값 없음', !nan);
console.log('움직이는 차 평균 속도', (G.cars.reduce((a, c) => a + c.now, 0) / 60).toFixed(1));
ok('차 한 대가 1분에 평균 ' + (dist / 60).toFixed(0) + 'm 이동', dist / 60 > 150);
// 젖은 길에서는 달리는 차의 뒷바퀴가 물을 튀긴다(cars.js 가 부르는 fx.js 의 spray). 마른 길에서는 튀지 않는다. 비는 그쳐 있어 빗방울이 섞이지 않는다
{ const W = G.mods.time.T, F = globalThis.__fx.fx, wet = (w, n) => { let top = 0; for (let i = 0; i < n && top < 6; i++) { W.rain = 0; W.wet = w; const t = G.cars.filter((c) => !c.off).sort((a, b) => b.now - a.now)[0].b.translation(); S.p.set(t.x, 60, t.z); S.prev.copy(S.p); S.v.set(0, 0, 0); G.frame(1 / 60); top = Math.max(top, F.drops()); } return top; }; // 한 자리에 서서 기다리면 40초 동안 빠른 차가 둘레를 지나지 않는 때가 있다(열두 번에 두 번꼴). 가장 빠른 차를 위에서 따라가며 센다: 물보라는 카메라와의 수평 거리만 본다
  F.clearFx(); run(60); const dry = wet(0, 600), on = wet(1, 2400); ok(`젖은 길의 물보라: 살아 있는 물방울이 마른 길에서 최대 ${dry}개, 젖은 길에서 ${on}개`, dry < 3 && on >= 6); }
process.exit();
