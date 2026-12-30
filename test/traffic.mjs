// 1분 동안 교통 흐름 점검
import {G} from './env.mjs';
const S = G.S, ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; }, run = n => { for (let i = 0; i < n; i++) G.frame(1 / 60); };
G.pause(true); G.setChar(0); G.start(); let nan = 0, dist = 0;
const warp = (x, y, z) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = false; run(1); };
G.start(); warp(22, 100, 22); let cr = 0, log = new Set(); for (let i = 0; i < 3600; i++) { S.p.set(22, 100, 22); S.prev.copy(S.p); S.v.set(0, 0, 0); G.frame(1 / 60); for (const c of G.cars) { const t = c.b.translation(); if (!Number.isFinite(t.x)) nan++; } for (const c of G.cars) dist += c.now / 60; if (i % 60 === 0) cr = Math.max(cr, G.cars.filter(c => c.hurt > 0).length); } ok('1분 교통: 사고 차량 최대 ' + cr + '대', cr <= 2); ok('비정상 값 없음', !nan);
console.log('움직이는 차 평균 속도', (G.cars.reduce((a, c) => a + c.now, 0) / 60).toFixed(1));
ok('차 한 대가 1분에 평균 ' + (dist / 60).toFixed(0) + 'm 이동', dist / 60 > 150);
process.exit();
