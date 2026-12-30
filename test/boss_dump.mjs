// 레이드 빌런의 몸짓을 게임 코드로 계산해 파일로 뽑는다. 그림은 tools/char/bossview.py 가 그린다
//   OUT=V node build.mjs                      (src/ 가 바뀌었을 때만)
//   node test/boss_dump.mjs 0 [--fast]        번호는 BOSS 표의 순서. --fast 는 test/out/boss_<id>.glb 를 쓴다 → test/out/boss_pose0.json
import fs from 'fs';
process.env.OUT ??= 'V';
const k = +(process.argv[2] || 0), game = `test/out/${process.env.OUT}/game.mjs`, src = fs.readFileSync(game, 'utf8');
if (src.includes('/^spin/.test')) { console.log('주의: boss.js 의 /^spin/ 이 spine 뼈까지 돌린다. 이 묶음에서만 /^spin[A-Z]/ 로 고쳐 읽는다'); fs.writeFileSync(game, src.replaceAll('/^spin/.test', '/^spin[A-Z]/.test')); }
const { G, THREE } = await import('./env.mjs'), { BOSS, bossRig } = G.mods.boss, q = BOSS[k], file = (process.argv.includes('--fast') ? 'test/out/' : 'assets/') + `boss_${q.id}.glb`;
globalThis.__ASSETS['boss_' + q.id] = new Uint8Array(fs.readFileSync(file)).buffer;
G.pause(true);
const r = await bossRig(k); if (!r) { console.log('모델을 읽지 못함', file); process.exit(1); }
const f4 = (m) => Array.from(m.elements, (x) => +x.toFixed(5)), out = {}, dt = 1 / 60;
const base = new THREE.Matrix4().makeScale(q.tall / 1.82, q.tall / 1.82, q.tall / 1.82).invert(); // 땅이 y=0, 사람 크기
const shot = (name) => { r.root.updateMatrixWorld(true); const o = (out[name] = {}); r.root.traverse((b) => b.isBone && (o[b.name] = f4(new THREE.Matrix4().multiplyMatrices(base, b.matrixWorld)))); };
const m = (o) => ({ p: new THREE.Vector3(), yaw: 0, sp: 0, act: null, at: 9, w: 1.2, down: 0, air: null, hurt: 0, ...o });
const calm = () => { for (let i = 0; i < 150; i++) r.pose(m(), dt); };
calm(); shot('stand');
for (let i = 0; i < 137; i++) r.pose(m({ sp: q.sp }), dt); shot('walk'); for (let i = 0; i < 24; i++) r.pose(m({ sp: q.sp }), dt); shot('walk2');
for (const act of ['smash', 'sweep', 'raise', 'toss', 'point', 'gather', 'stomp', 'jump', 'roar']) { // 예고(0)와 타격(1)
  calm(); const w = 1.2; let a = 0;
  for (let i = 0; i < 100; i++) { const at = i * dt; if (!a && at >= w * 0.82) { shot(act + '0'); a = 1; } if (at >= w + 0.15) { shot(act + '1'); break; } r.pose(m({ act, at, w }), dt); }
}
calm(); for (let i = 0; i < 150; i++) r.pose(m({ down: 1 }), dt); shot('kneel');
// 게임이 실제로 읽은 결과가 성한지: 스킨을 입힌 꼭짓점의 범위와 이상값
const box = new THREE.Box3(), v = new THREE.Vector3(); let bad = 0, tri = [0, 0]; calm(); r.root.updateMatrixWorld(true);
r.root.traverse((o) => { if (!o.isSkinnedMesh) return; const far = /far/.test(o.name); tri[+far] += o.geometry.index.count / 3; if (far) return; o.skeleton.update(); for (let i = 0; i < o.geometry.attributes.position.count; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); if (![v.x, v.y, v.z].every(Number.isFinite)) bad++; else box.expandByPoint(v); } });
console.log(q.ko, file, (fs.statSync(file).size / 1e6).toFixed(2) + 'MB', '삼각형 가까이/멀리', tri.join('/'), '선 자세 범위(m)', box.min.toArray().map((x) => x.toFixed(2)).join(' '), '~', box.max.toArray().map((x) => x.toFixed(2)).join(' '), '이상값', bad);
fs.writeFileSync(`test/out/boss_pose${k}.json`, JSON.stringify(out)); console.log(Object.keys(out).join(' ')); process.exit(bad ? 1 : 0);
