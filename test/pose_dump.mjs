// 게임이 계산한 자세를 파일로 뽑는다(브라우저 없이 예전/새 모델 비교 그림을 만들 때). 결과: test/out/poses<영웅 번호>.json
import fs from 'fs'; import { G, THREE } from './env.mjs';
G.pause(true); const S = G.S, out = {}, f4 = (a) => Array.from(a, (x) => +x.toFixed(5)); const ci = +(process.argv[2] || 0);
const act = {
  idle() { S.v.set(0, 0, 0); S.swing = true; S.fight = false; S.yaw = 0; G.cam.yaw = 0; run(60); },
  run() { for (let i = 0; i < 53; i++) { S.v.set(0, 0, 11); S.yaw = 0; G.frame(1 / 60); } },
  fight() { S.fight = true; S.swing = false; run(40); G.mods.combat.attack(); run(9); },
  skill() { S.fight = true; S.swing = false; run(40); S.iv = 60; G.mods.combat.useSkill(0); run(20); },
  charge() { S.v.set(0, 0, 0); S.charge = 0.9; for (let i = 0; i < 25; i++) { S.charge = 0.9; G.frame(1 / 60); } },
  swing() { S.p.set(22, 60, -22); S.prev.copy(S.p); S.v.set(0, 0, 18); S.ground = false; run(4); G.grab(0); run(38); },
  bend() { // 관절을 끝까지 굽힌 자세
    run(30); const J = G.me.J, r = { shL: [-2.6, 0, 0.25], elL: [-0.5, 0, 0], shR: [-1.2, 0, -0.3], elR: [-2.2, 0, 0], hipL: [-1.7, 0, 0.1], knL: [2, 0, 0], hipR: [0.35, 0, -0.1], knR: [0.6, 0, 0], spine: [0.15, 0.2, 0], chest: [0.1, 0.25, 0], head: [0, 0.3, 0] };
    for (const n in r) J[n].rotation.set(...r[n]); G.me.drive(G.me, 1 / 60);
  },
  fp() { S.fight = true; S.swing = false; G.cam.pitch = 0.1; G.cam.fp = true; run(45); G.mods.combat.attack(); run(8); },
  air() { S.p.set(22, 70, -22); S.prev.copy(S.p); S.v.set(0, 9, 14); S.ground = false; run(22); },
};
const run = (n) => { for (let i = 0; i < n; i++) G.frame(1 / 60); };
const pose = {};
for (const k in act) for (const old of [false, true]) {
  G.cam.fp = false; G.classic(old); G.start(); G.setChar(ci); if (!old) { run(20); let sd = 5; Math.random = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); act[k](); } const R = G.me; if (!old) { pose.J = {}; for (const n in R.J) pose.J[n] = [R.J[n].quaternion.clone(), R.J[n].position.clone()]; pose.root = [R.root.position.clone(), R.root.quaternion.clone()]; pose.tails = R.tails.map((t) => [t.side, t.g.quaternion.clone()]); pose.f = ['L', 'R'].map((X) => R.fingers[X].map((f) => f.rotation.z)); } else { for (const n in pose.J) if (R.J[n]) { R.J[n].quaternion.copy(pose.J[n][0]); if (n === 'pelvis') R.J[n].position.copy(pose.J[n][1]); } R.root.position.copy(pose.root[0]); R.root.quaternion.copy(pose.root[1]); for (const t of R.tails) { const s = pose.tails.find((x) => x[0] === t.side); if (s) t.g.quaternion.copy(s[1]); } ['L', 'R'].forEach((X, i) => R.fingers[X].forEach((f, j) => (f.rotation.z = pose.f[i][j]))); } R.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().compose(R.root.position, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), S.yaw), new THREE.Vector3(1, 1, 1)).invert(), o = (out[k] ??= {});
  if (k === 'fp') { const c = G.camera; c.updateMatrixWorld(true); o.cam = f4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld).elements); o.fov = c.fov; o.see = []; R.root.traverse((m) => m.isSkinnedMesh && m.visible && m.material.colorWrite && o.see.push(m.name)); }
  if (!old) { o.bones = {}; R.root.traverse((b) => b.isBone && (o.bones[b.name] = f4(new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld).elements))); }
  else { o.old = []; R.root.traverseVisible((m) => { if (!m.isMesh) return; const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)); const c = m.material; o.old.push({ p: f4(g.attributes.position.array), n: f4(g.attributes.normal.array), c: c.color.toArray(), r: c.roughness, m: c.metalness, e: c.emissive.toArray().map((x) => x * c.emissiveIntensity) }); }); }
}
fs.writeFileSync(`test/out/poses${ci}.json`, JSON.stringify(out)); console.log(Object.keys(out).join(' '), (fs.statSync(`test/out/poses${ci}.json`).size / 1e6).toFixed(1) + 'MB'); process.exit();
