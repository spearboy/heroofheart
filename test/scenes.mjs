// 확인용 그림: base foes rain
import { G, render, save, THREE } from './env.mjs';
const S = G.S, { events: V, foes: F, time: T, cityMod: C } = G.mods, w = process.argv[2], O = 'test/out/'; G.pause(true); G.setChar(0); G.start();
const hold = (x, y, z) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); };
const view = (p, t, f = 55) => { const c = new THREE.PerspectiveCamera(f, 16 / 9, .2, 200); c.position.set(...p); c.lookAt(...t); c.updateMatrixWorld(); return render(G.scene.children.filter((o) => o.visible && !o.isLight && !o.isPoints && !o.isLineSegments && !o.isSprite && !o.material?.isShaderMaterial), c, 960, 540, '#8fa6c0'); };
if (w === 'base') { const b = C.BASES[3]; for (let i = 0; i < 60; i++) { hold(b.x + 2, 1.1, b.z + 12); G.frame(1 / 60); } save(view([b.x + 9, 4.5, b.z + 22], [b.x, 3, b.z + 4]), O + 'base.png'); }
if (w === 'foes') { hold(15.4, 1.1, 15.4); for (let i = 0; i < 5; i++) F.spawnFoe([0, 1, 2, 0, 1][i], 12.5 + i * 1.4, 19.5, 99); for (let i = 0; i < 34; i++) { hold(15.4, 1.1, 14.5); G.cam.yaw = 0; G.frame(1 / 60); } save(view([15.4, 1.9, 13], [15.4, 1.1, 19.5], 60), O + 'foes.png'); }
if (w === 'rain') { T.T.wx = 'rain'; T.T.until = 1e6; for (let i = 0; i < 1500; i++) { if (i % 60 === 0) T.T.h = 8.4; hold(16, 1.1, 17); G.cam.yaw = 0.8; G.frame(1 / 60); } const p = G.crowd.filter((q) => q.st === 'walk' && q.umb).sort((a, b) => a.p.distanceTo(S.p) - b.p.distanceTo(S.p))[0].p; const m = Math.sign(p.x - Math.round(p.x / 44) * 44), n = Math.sign(p.z - Math.round(p.z / 44) * 44); save(view([p.x + m * 3.4, 2, p.z + n * 3.4], [p.x, 1.1, p.z]), O + 'rain.png'); }
process.exit();
