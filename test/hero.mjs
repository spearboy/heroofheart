import {G, render, save, THREE, createCanvas} from './env.mjs';
const S = G.S, W = 300, H = 460, sh = createCanvas(W * 5, H * 2), g = sh.getContext('2d'); G.pause(true);
for (let c = 0; c < 5; c++) { G.setChar(c); G.start(); for (let i = 0; i < 60; i++) G.frame(1 / 60); const R = G.me; let tri = 0, dr = 0; R.root.traverse(m => { if (m.isMesh) { dr++; tri += m.geometry.attributes.position.count / 3; } }); console.log(G.CHARS[c].name, '삼각형', Math.round(tri), '그리기', dr);
  [[.5, 3.6], [Math.PI + .5, 3.6]].forEach(([a, d], r) => { const cam = new THREE.PerspectiveCamera(33, W / H, .05, 50); a += S.yaw; cam.position.set(S.p.x + Math.sin(a) * d, S.p.y + .3, S.p.z + Math.cos(a) * d); cam.lookAt(S.p.x, S.p.y - .03, S.p.z); g.drawImage(render([R.root, R.scarf], cam, W, H), c * W, r * H); }); }
save(sh, 'test/out/hero.png'); process.exit();
