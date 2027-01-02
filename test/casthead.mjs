// 이야기 배우의 얼굴(castHead.js, assets/cast) 검사: 파일 크기와 삼각형, 표정 모프 열셋, 시민의 머리가 꺼지는지, 표정이 얼굴까지 이어지는지, 치울 때 남는 것이 없는지
// OUT=N node test/casthead.mjs
import fs from 'node:fs';
import { G, THREE } from './env.mjs';
const T = G.mods.tale, V = THREE.Vector3, WHO = [13, 14, 15, 10, 11, 12, 16, 17, 18, 19, 20, 21, 22, 23, 24, '리오', '오딜', '미아', '아이'],
  KEYS = ['blinkL', 'blinkR', 'lookX', 'lookY', 'frown', 'up', 'sad', 'squint', 'smile', 'open', 'wide', 'round', 'grit'];
let bad = 0, n = 0;
const ok = (c, s) => { n++; if (!c) bad++, console.log('실패', s); else if (process.env.ALL) console.log('통과', s); };
for (const f of fs.readdirSync('assets/cast')) { const k = fs.statSync('assets/cast/' + f).size / 1024; ok(k <= 600, `${f} ${k.toFixed(0)}KB`); }
ok(fs.readdirSync('assets/cast').length === WHO.length, '배우 수와 파일 수');
// 한 장면에 모두 세워 한 번에 읽는다
T.SCENE.x_all = [{ set: 'ruin', h: 12, cu: false, t: 9, cam: [new V(0, 2, -24), new V(0, 2, -24), new V(0, 1, -34), new V(0, 1, -34), 40], cast: WHO.map((w, i) => ({ w, p: new V((i - 9) * 1.1, 0.14, -34), y: 0 })) }];
const warn = []; const w0 = console.warn; console.warn = (...a) => warn.push(a.join(' '));
T.play('x_all', () => {}); await T.prep('x_all'); await new Promise((r) => setTimeout(r, 40));
console.warn = w0; ok(!warn.some((x) => /배우 머리/.test(x)), '읽기 경고: ' + warn.join(' / '));
for (let i = 0; i < 400 && !T.peek()?.acts; i++) { G.frame(1 / 60); if (i % 20 === 19) await new Promise((r) => setTimeout(r, 20)); }
for (let i = 0; i < 20; i++) G.frame(1 / 60);
const acts = T.peek().acts; ok(acts.length === WHO.length, '배우 ' + acts.length);
const look = [];
for (const [i, a] of acts.entries()) {
  const b = a[0].boss, M = []; b.root.traverse((o) => o.isMesh && ['face', 'brow', 'hair', 'beard'].includes(o.name) && M.push(o));
  ok(M.every((o) => o.castShadow === !o.material.transparent), i + ': 그림자'); const face = M.find((o) => o.name === 'face'), by = (k) => M.find((o) => o.name === k), nm = String(WHO[i]);
  ok(face && by('brow') && by('hair'), nm + ': 얼굴, 눈썹, 머리카락이 붙었다'); if (!face) continue;
  const tri = M.filter((o) => o.castShadow || o.name === 'brow').reduce((s, o) => s + o.geometry.index.count / 3, 0); ok(tri < 19000, `${nm}: 삼각형 ${tri}`);
  ok(KEYS.every((k) => face.morphTargetDictionary[k] !== undefined), nm + ': 표정 모프 열셋');
  ok(M.every((o) => [...o.geometry.attributes.position.array].every(Number.isFinite)), nm + ': 숫자가 아닌 좌표가 없다');
  // 눈의 높이가 카메라가 얼굴을 찾는 자리(eye)와 맞는가
  const eye = b.J.head.getWorldPosition(new V()), top = new THREE.Box3().setFromObject(by('hair')); ok(eye.y < top.max.y && eye.y > top.max.y - 0.36 * (b.p.J.head.scale.y || 1), `${nm}: 눈 ${eye.y.toFixed(3)} 머리 위 ${top.max.y.toFixed(3)}`);
  // 대사와 눈 깜박임이 모프까지 간다
  const I = b.p.look.f, t0 = b.face.tick; b.face.tick = () => {}; I.fill(0); I[9] = 0.6; I[0] = I[1] = 1; b.draw(); const q = face.morphTargetInfluences, d = face.morphTargetDictionary;
  ok(Math.abs(q[d.open] - 0.6 - (b.p.look.rest?.[9] || 0)) < 1e-6 && q[d.blinkL] > 0.99, nm + ': 입과 눈꺼풀이 따라 움직인다'); b.face.tick = t0; look.push(face);
}
T.stopTale(); await new Promise((r) => setTimeout(r, 20)); // 배우는 약속(promise) 안에서 치운다
ok(look.every((o) => { let r = o; while (r.parent) r = r.parent; return !r.isScene; }), '장면이 끝나면 얼굴이 남지 않는다');
console.log(bad ? `배우 얼굴 ${bad}곳 실패` : `배우 얼굴 모두 통과 (${n}곳)`); process.exit(bad ? 1 : 0);
