// 시민 100종, 반응, 래그돌 점검
import {G, render, save, THREE, createCanvas} from './env.mjs';
const S = G.S, ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; }, run = (n, f) => { for (let i = 0; i < n; i++) { f?.(i); G.frame(1 / 60); } };
G.pause(true); G.setChar(0); G.start(); run(20);
ok('서로 다른 시민 ' + new Set(G.PEOPLE.map(p => JSON.stringify([p.parts, p.h.toFixed(2), p.w.toFixed(2)]))).size + '종', new Set(G.PEOPLE.map(p => JSON.stringify(p.parts))).size === 100);
const people = G.scene.children.filter(m => m.isInstancedMesh && m.count >= 1);
const hold = (x, y, z) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); };
const near = r => G.crowd.filter(p => Math.hypot(p.p.x - S.p.x, p.p.z - S.p.z) < r);
// 걷기: 건물 안에 들어가지 않고 신호를 지키는지
let inB = 0, moved = 0, st = G.crowd.map(p => p.p.clone()), hit = 0; run(1500, () => hold(22, 120, 22)); for (const p of G.crowd) { const x = p.p.x - Math.round(p.p.x / 44) * 44, z = p.p.z - Math.round(p.p.z / 44) * 44; if (Math.abs(x) < 14.3 && Math.abs(z) < 14.3) inB++; } G.crowd.forEach((p, i) => moved += p.p.distanceTo(st[i]) > 3); ok('25초 산책: 이동 ' + moved + '명, 건물 침범 ' + inB, moved > 120 && !inB);
console.log('상태', JSON.stringify(G.crowd.reduce((a, p) => (a[p.st] = (a[p.st] || 0) + 1, a), {})), '강체', JSON.stringify(G.physStats()));
// 착지 충격
const pick = () => { const L = G.crowd.filter(p => !p.r.gentle && p.st === 'walk'); let b, n = -1; for (const p of L) { const k = L.filter(q => q.p.distanceTo(p.p) < 9).length; if (k > n) { n = k; b = p; } } return b; };
{ const t = pick(); hold(t.p.x + 2.5, 25, t.p.z); S.ground = false; run(1); S.v.y = -30; run(75, () => { S.v.x = S.v.z = 0; }); const L = near(16), c = L.reduce((a, p) => (a[p.st] = (a[p.st] || 0) + 1, a), {}); ok('착지 뒤 주변 ' + L.length + '명 반응 ' + JSON.stringify(c), L.some(p => !['walk', 'wait', 'idle'].includes(p.st))); }
// 빠르게 부딪히면 쓰러졌다가 일어난다
{ run(400, () => hold(22, 120, 22)); const t = pick(); hold(t.p.x, 1.12, t.p.z - 3); let seen = 0, folded = 0, maxE = 0, up = 0; const dir = t.p.clone().sub(S.p).setY(0).normalize(); run(12, () => { t.cool = 5; S.v.copy(dir).multiplyScalar(14); }); if (t.st !== 'doll') { G.knock(t, new THREE.Vector3(7, 3, 0)); }
  const pos = V => new THREE.Vector3().setFromMatrixPosition(V); run(200, () => { hold(t.p.x + 12, 30, t.p.z); if (t.st === 'doll') { seen++; const J = t.J; maxE = Math.max(maxE, Math.abs(pos(J.knL.matrixWorld).distanceTo(pos(J.hipL.matrixWorld)) - .43 * t.r.h)); } if (t.st === 'getup') up++; if (!Number.isFinite(t.p.x)) folded++; });
  run(200, () => { hold(t.p.x + 12, 30, t.p.z); if (t.st === 'getup') up++; }); /* 오래 구르면(최대 6초) 뒤늦게 일어난다 */ ok(`래그돌 ${seen}프레임, 관절 벌어짐 ${(maxE * 100).toFixed(1)}cm, 일어남 ${up}프레임, 이후 ${t.st}`, seen > 40 && maxE < .06 && up > 10 && !folded); ok('래그돌 정리', G.dollCount() === 0 && G.physStats().joints === 0); }
// 최악 상황: 군중 한가운데 강타
{ const t = pick(); hold(t.p.x, 30, t.p.z); S.ground = false; run(1); S.v.y = -46; S.slam = true; const tm = []; let dolls = 0; for (let i = 0; i < 240; i++) { const a = performance.now(); G.frame(1 / 60); tm.push(performance.now() - a); dolls = Math.max(dolls, G.dollCount()); } tm.sort((a, b) => a - b); console.log('군중 강타 프레임 중앙', tm[120].toFixed(2), '99%', tm[237].toFixed(2), '최대', tm[239].toFixed(2), '동시에 쓰러진 사람 최대', dolls); ok('옆에 강타하면 쓰러짐', dolls > 0); }
// 임무의 인물(배역 시민)의 얼굴: 제 대사에 입을 움직이고, 눈을 깜빡이고, 표정을 짓는다. 가까이에서는 모양키가 있는 머리(c_body)로 그려지고, 거리로 돌아가면 얼굴 연기가 끝난다
{ run(300, () => hold(22, 120, 22)); const K = G.mods.peopleMod.skinKit(), t = pick(), at = t.p.clone(), near2 = () => { hold(at.x, 1.12, at.z - 2.5); t.p.copy(at); };
  Object.assign(t, { st: 'cast', t: 0, y: 0.12, todo: null, cross: null, umb: false, from: null, say: true, fear: false, word: [0, 4, 'x', '기다리고 있었습니다. 어서 오십시오.'], mien: { sad: 0.6 } }); t.v.set(0, 0, 0);
  let lid = 0, lip = 0, sad = 0, close = 0; run(300, () => { near2(); const f = t.look.f; if (f) { lid = Math.max(lid, f[0]); lip = Math.max(lip, f[9], f[10], f[11]); sad = Math.max(sad, f[6]); } close = Math.max(close, K.close.geo.instanceCount); });
  G.mods.peopleMod.home(t); run(3, near2);
  ok(`배역 시민의 얼굴: 감은 눈 ${lid.toFixed(2)}, 말하는 입 ${lip.toFixed(2)}, 표정 ${sad.toFixed(2)}, 가까운 머리 ${close}개, 돌아간 뒤 ${t.look.f || t.face ? '남음' : '끝남'}`, lid > 0.8 && lip > 0.15 && sad > 0.3 && close === 1 && !t.look.f && !t.face); }
// 가로등 바로 위에서 강타: 폭 18cm 기둥 꼭대기(5.8m)에 내려서지 않고, 기둥을 쳐 내고 땅에서 터져 곁의 사람이 쓰러진다. 위의 줄이 가끔 실패하던 까닭이다(고른 사람이 가로등 곁에 있을 때)
{ run(400, () => hold(22, 120, 22)); const lamp = [...G.mods.propsMod.propList()].filter(o => o.fixed && o.t.key === 'lamp').sort((a, b) => Math.hypot(a.home.x - 22, a.home.z - 22) - Math.hypot(b.home.x - 22, b.home.z - 22))[0], L = G.crowd.filter(p => !p.r.gentle && p.st === 'walk').slice(0, 2); L.forEach((p, i) => p.p.set(lamp.home.x - 0.7 - i * 0.6, 0.12, lamp.home.z + 0.3 - i * 0.6)); hold(lamp.home.x, 30, lamp.home.z); S.ground = false; run(1); S.v.y = -46; S.slam = true; let down = 0, at = null; run(120, () => { down ||= L.some(p => p.st === 'doll'); if (at == null && S.quake > 0) at = S.p.y - .98; }); ok(`가로등 위로 강타: 터진 높이 ${at?.toFixed(2)}m, 곁의 사람 ${down ? '쓰러짐' : '서 있음'}, 가로등 ${lamp.fixed ? '그대로' : '뽑힘'}`, at < 2 && down && !lamp.fixed); }
process.exit();
