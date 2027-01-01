// 이펙트 조명: 타는 불은 스스로 빛나 주변을 밝히고, 약한 순간 조명은 센 것을 덮지 못하며, 지우면 빛과 아지랑이도 꺼진다
//   OUT=N node test/fx.mjs   (src/test.js 가 여는 __fx 창구를 쓴다. 셰이더는 가짜 렌더러라 여기서 보지 못한다)
import { G } from './env.mjs';
const F = globalThis.__fx.fx, H = globalThis.__fx.G, ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
const lamp = G.scene.children.find((o) => o.isPointLight && o.decay === 1.6), run = (s) => { for (let i = 0; i < Math.round(s * 60); i++) G.frame(1 / 60); };
G.pause(true); G.setChar(0); G.start(); G.mods.tale?.stopTale?.(); G.mods.foes.clearFoes(); G.S.p.set(20.4, 1.1, -300); G.S.prev.copy(G.S.p); run(0.5);
const p = G.S.p.clone().add({ x: 0, y: 0, z: -8 }), q = p.clone().add({ x: 6, y: 0, z: 0 });
F.clearFx(); run(1.5); ok(`이펙트가 없으면 등이 꺼져 있다 ${lamp.intensity.toFixed(3)}`, lamp.intensity < 0.05 && !H.fxHeat.on);
F.blast(p, 2); run(0.1); const a = lamp.intensity; run(0.5); const b = lamp.intensity, far = lamp.position.distanceTo(p); run(3.5); const c = lamp.intensity;
ok(`폭발은 터진 뒤에도 타는 동안 주변을 밝힌다: 0.1초 ${a.toFixed(1)}, 0.6초 ${b.toFixed(1)}, 4.1초 ${c.toFixed(2)}`, a > 5 && b > 1 && c < 0.2 && far < 6);
F.clearFx(); run(1.5); F.flash(p, 0xff8a2a, 3); F.flash(q, 0x4fc3d9, 0.5); run(1 / 60);
ok(`약한 순간 조명은 센 것을 덮지 못한다 ${lamp.position.distanceTo(p).toFixed(1)}m`, lamp.position.distanceTo(p) < 1 && lamp.intensity > 1); // 등은 터진 자리보다 0.8m 위에 놓인다
run(1); ok(`순간 조명은 곧 꺼진다 ${lamp.intensity.toFixed(3)}`, lamp.intensity < 0.05);
for (let i = 0; i < 30; i++) { F.fire(p, 1, 0.6, 0.75, 2.2); run(1 / 60); } ok(`모닥불이 타는 동안 빛과 아지랑이가 켜진다 ${lamp.intensity.toFixed(1)}`, lamp.intensity > 1 && H.fxHeat.on && lamp.position.distanceTo(p) < 4);
F.clearFx(); run(1.5);
const hold = (k, s, at) => { for (let i = 0; i < Math.round(s * 60); i++) { F.flash(at, 0x4fc3d9, k); F.fire(p, 1, 0.6, 0.75, 2.2); G.frame(1 / 60); } }, away = p.clone().add({ x: 0, y: 0, z: 30 }), up = { x: 0, y: 0.8, z: 0 };
hold(0.1, 1, away); ok(`매 장면 켜 두는 빛은 약해도 멀리서 타는 불에 자리를 내주지 않는다 ${lamp.position.distanceTo(away.clone().add(up)).toFixed(1)}m, 밝기 ${lamp.intensity.toFixed(1)}`, lamp.position.distanceTo(away.clone().add(up)) < 0.1 && lamp.intensity < 3);
F.clearFx(); run(1.5); hold(0.1, 1, p); const weak = 0.1 * 60 * 0.315;
ok(`곁에서 불이 타면 약한 빛은 자리를 지킨 채 밝아진다 ${weak.toFixed(1)} → ${lamp.intensity.toFixed(1)}`, lamp.position.distanceTo(p.clone().add(up)) < 0.1 && lamp.intensity > weak * 1.5);
F.clearFx(); run(1.5); ok(`지우면 빛과 아지랑이도 꺼진다 ${lamp.intensity.toFixed(3)}`, lamp.intensity < 0.05 && !H.fxHeat.on);
process.exit();
