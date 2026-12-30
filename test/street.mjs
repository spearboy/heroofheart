import {G, render, save, THREE, createCanvas, E} from './env.mjs';
const S = G.S; G.pause(true); G.setChar(0); G.start(); const hold = (x, y, z) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); };
for (let i = 0; i < 90; i++) { hold(18.5, 1.1, 30); G.frame(1 / 60); }
const view = (px, py, pz, tx, ty, tz, w, h, f, far = 150) => { const cam = new THREE.PerspectiveCamera(f, w / h, .2, 400); cam.position.set(px, py, pz); cam.lookAt(tx, ty, tz); cam.updateMatrixWorld(); const roots = G.scene.children.filter(o => o.visible && !o.isLight && !o.isPoints && !o.isLineSegments && !o.material?.isShaderMaterial); return render(roots, cam, w, h, '#c98a90'); };
const which = process.argv[2]; const W = 960, H = 540;
if (which === 'a') save(view(24.5, 2.6, 36, 17, 3.5, 6, W, H, 62), 'test/out/street_a.png');
if (which === 'b') save(view(24, 46, 52, 0, 12, 0, W, H, 55), 'test/out/street_b.png');
if (which === 'c') { const m = G.scene.children.find(o => o.geometry?.type === 'PlaneGeometry' && o.receiveShadow && !o.isInstancedMesh), g = new THREE.PlaneGeometry(44, 44, 22, 22), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 10) / 21, (uv.getY(i) + 10) / 21); const gm = []; for (const [x, z] of [[0, 0], [44, 0], [0, 44], [44, 44]]) { const q = new THREE.Mesh(g, m.material); q.rotation.x = -Math.PI / 2; q.position.set(x, -.01, z); gm.push(q); G.scene.add(q); } m.visible = false; save(view(27, 5.5, 44, 17, 1.2, 16, W, H, 58), 'test/out/street_c.png'); }
process.exit();
