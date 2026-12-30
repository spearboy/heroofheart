// 시민과 적을 여러 자세로 세워 스키닝한 결과를 파일로 뽑는다:  OUT=P node test/people_dump.mjs 나올파일 이름1,이름2... 거리
// 이름은 '시민번호:자세' 또는 'f종류:자세'. 그림은 tools/char/people.py show 가 그린다
import fs from 'fs'; import { G, THREE } from './env.mjs'; import { skin } from './skinned.mjs';
const [, , out, list, dist = '5', classic] = process.argv, P = G.mods.peopleMod; G.pause(true); G.start(); const S = G.S; S.p.set(0, 60, 0);
const POSE = { stand: [], walk: [.05,0,0,-.45,.06,-.35,.4,-.06,-.25,.42,-.38,.15,.55,.06,0,.02], run: [.22,0,0,-1.1,.12,-1.5,.75,-.12,-1.5,-1.15,.55,1.0,1.25,.12,0,.02], cower: [.62,.45,0,-2.45,.28,-2.2,-2.45,-.28,-2.2,-1.75,-1.35,2.15,2.1,0,0,.12], flee: [.2,-.1,0,-2.6,.3,-.4,-2.9,-.3,-.4,-.9,.5,.9,1.1,.1,0,.03], sit: [.1,0,0,-.5,.1,-.8,-.5,-.1,-.8,-1.5,-1.5,1.5,1.5,0,0,.06], cheer: [-.05,-.2,0,-2.7,.25,-.3,-2.7,-.25,-.3,0,0,0,0,0,0,.06], hold: [0,.2,.2,-.2,.08,-.3,-.9,-.05,-1.6,0,0,0,0,0,0,.04] };
const items = list.split(','), W = G.frame; if (classic === 'old') G.classic(true);
const all = [...G.crowd, ...G.foes ?? P.foes]; for (const p of all) { p.home = p.p.clone(); if (p.B) P.dollOff(p); p.st = 'off'; p.nap = 1e9; }
const res = [], buf = []; let off = 0; const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); buf.push(b); const o = off; off += b.length; return [o, a.length]; };
const cam = G.camera ?? G.mods.view?.camera; const kit = P.skinKit?.();
const X0 = 0, Z0 = 0, Y0 = 60; let doll = null;
for (const [i, it] of items.entries()) {
  const [who, po] = it.split(':'), p = who[0] === 'f' ? P.foes.find((q) => q.r.type === +who[1]) : G.crowd[+who];
  p.p.set(X0, Y0, Z0); p.y = Y0; p.yaw = 0; p.hop = p.hv = 0; p.mark = 0; p.v.set(0, 0, 0); p.umb = false;
  if (po.startsWith('doll')) { const a = p.home; p.p.copy(a); p.y = a.y; P.set(p.T, ...POSE.walk); p.kr = 1e4; P.pose(p, 1); p.st = 'walk'; p.r.gentle = false; const h = () => { S.p.set(a.x + 9, 30, a.z); S.prev.copy(S.p); S.v.set(0, 0, 0); }; h(); G.frame(1 / 60); P.knock(p, new THREE.Vector3(3, 4, 5)); for (let k = 0; k < +(po.slice(4) || 40); k++) { h(); G.frame(1 / 60); } p.look.gasp = 1; }
  else { p.st = po === 'cower' || po === 'flee' ? po : 'walk'; P.set(p.T, ...POSE[po]); p.kr = 1e4; P.pose(p, 1); if (p.look) p.look.gasp = po === 'cower' || po === 'flee' ? 1 : 0; }
  cam.position.set(p.p.x, p.p.y + 1, p.p.z + +dist); 
  p.st = p.st === 'off' ? 'walk' : p.st; P.testDraw(p); const o = { name: it, meshes: [], rigid: [], at: [p.p.x, po.startsWith('doll') ? .12 : p.p.y, p.p.z] };
  if (kit && !classic) for (const k in kit.M) { const q = kit.M[k]; for (let j = 0; j < q.live; j++) { const r = skin(kit, q, j), g = q.geo.attributes, n = r.on.length, C = new Float32Array(n * 12), ao = new Float32Array(n); for (let v = 0; v < n; v++) { const s = g.aSlot.getX(v), id = [s % 16, s >> 4, g.aSlot.getY(v)]; id.forEach((c, m) => { for (let e = 0; e < 4; e++) C[v * 12 + m * 4 + e] = r.D[r.col + c * 4 + e]; }); ao[v] = g.aSlot.getW(v) / 255; }
    const uv = new Float32Array(n * 2); for (let v = 0; v < n; v++) { uv[v * 2] = g.uv.getX(v); uv[v * 2 + 1] = g.uv.getY(v); } for (let v = 0; v < n; v++) for (let e = 0; e < 3; e++) r.P[v * 3 + e] -= o.at[e]; const F = []; const ix = q.geo.index; for (let t = 0; t < ix.count; t += 3) if (r.on[ix.getX(t)]) F.push(ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)); o.meshes.push({ k, P: put(r.P), N: put(r.N), uv: put(uv), C: put(C), ao: put(ao), F: put(Uint32Array.from(F)) }); } }
  for (const s of p.slots) { const [q, n] = s; if (n < 0) continue; const g = q.m.geometry, A = q.m.instanceMatrix.array, m = new THREE.Matrix4().fromArray(A, n * 16), a = g.attributes, c = s[4], V = new Float32Array(a.position.count * 3), col = new Float32Array(a.position.count * 3), v = new THREE.Vector3(); for (let i = 0; i < a.position.count; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(m); V.set([v.x - o.at[0], v.y - o.at[1], v.z - o.at[2]], i * 3); col.set([a.color.getX(i) * c[0], a.color.getY(i) * c[1], a.color.getZ(i) * c[2]], i * 3); } const F = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: a.position.count }, (_, i) => i); o.rigid.push({ k: s[3], P: put(V), C: put(col), F: put(F) }); }
  res.push(o); if (p.B) P.dollOff(p); p.st = 'off';
}
fs.writeFileSync(out + '.bin', Buffer.concat(buf)); fs.writeFileSync(out + '.json', JSON.stringify(res)); console.log(res.map((r) => r.name + ' ' + r.meshes.reduce((a, m) => a + m.F[1] / 3, 0) + '+' + r.rigid.length).join(' | ')); process.exit();
