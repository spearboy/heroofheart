// 이야기의 실내 무대(assets/room_*.glb) 점검: 약속한 높이, 배우가 설 자리가 비었는지, 움직이는 조각의 이름, 크기와 면 수. 게임 쪽은 읽기에 실패해도 장면이 멈추지 않는지.
// node test/rooms.mjs 로 파일만, OUT=N 을 주면 src/rooms.js 까지 본다
import fs from 'fs';
import zlib from 'zlib';
import assert from 'assert';
const read = (n) => {
  const b = zlib.gunzipSync(fs.readFileSync(`assets/room_${n}.glb`)),
    jl = b.readUInt32LE(12),
    j = JSON.parse(b.subarray(20, 20 + jl)),
    bin = b.subarray(28 + jl),
    tri = [];
  for (const q of j.nodes) {
    const p = j.meshes[q.mesh].primitives[0],
      A = j.accessors[p.attributes.POSITION],
      va = j.bufferViews[A.bufferView],
      I = j.accessors[p.indices],
      vi = j.bufferViews[I.bufferView],
      M = q.matrix,
      at = (i) => {
        const o = va.byteOffset + i * 8,
          [x, y, z] = [0, 2, 4].map((k) => bin.readInt16LE(o + k) / 32767);
        return [0, 1, 2].map((k) => M[k] * x + M[4 + k] * y + M[8 + k] * z + M[12 + k]);
      };
    for (let i = 0; i < I.count; i += 3) tri.push([0, 1, 2].map((k) => at(I.componentType === 5125 ? bin.readUInt32LE(vi.byteOffset + (i + k) * 4) : bin.readUInt16LE(vi.byteOffset + (i + k) * 2))));
  }
  return { j, tri, live: new Set(j.nodes.filter((q) => q.extras?.live).map((q) => q.name)), kb: fs.statSync(`assets/room_${n}.glb`).size / 1024 };
};
// (x, z) 를 지나는 수직선이 top 아래에서 처음 만나는 높이
const drop = (R, x, z, top) => {
  let y = -9;
  for (const [a, b, c] of R.tri) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d,
      v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const h = a[1] * u + b[1] * v + c[1] * (1 - u - v);
    if (h < top && h > y) y = h;
  }
  return y;
};
const WANT = {
    // [이름, x, z, 높이, 이 높이 아래에서 찾는다]
    cellar: { live: ['bulb', 'lid'], h: [['폭탄 상자', 0.9, -0.83, 0.6, 1], ['열리는 상자', 3.16, -2.11, 0.6, 1], ['왼쪽 앞 더미', -1, -2.1, 1.8, 2], ['계단 끝', -3.8, -1.8, 2.2, 2.5]], clear: [[3.16, -1.54], [0, 0.6], [-1, 0.3], [-2.2, 0]] },
    study: { live: [], h: [['안락의자', -2.35, -0.55, 0.49, 0.55], ['빈 의자', -0.6, 0.6, 0.47, 0.55], ['책상', 1.3, -1.35, 0.76, 0.8]], clear: [[-1.3, -0.4], [0.3, 0], [1.2, 0.3], [-1.6, 1]] },
    office: { live: ['blinds'], h: [['책상', 0.2, -1.5, 0.76, 0.79], ['의자', 0, -2.15, 0.49, 0.55]], clear: [[0, 0.6], [1, 0.3], [-0.9, 0.5]] },
    den: { live: ['lamp', 'board'], h: [['작업대', 0.1, 0.45, 0.78, 0.83]], clear: [[0, 1.05], [0.9, 1], [-0.7, 1], [0, -0.9], [2.4, 1]] },
    pit: { live: [], h: [['돌', 0.03, -0.79, -0.58, 0]], clear: [[0, 0.9], [-1.9, 0.4], [1.9, 0.4]] },
  },
  size = [];
for (const n in WANT) {
  const R = read(n),
    w = WANT[n];
  for (const k of w.live) assert(R.live.has(k), `${n}: 움직이는 조각 ${k} 이 없다`);
  for (const [what, x, z, y, top] of w.h) {
    const h = drop(R, x, z, top);
    assert(Math.abs(h - y) < 0.045, `${n}: ${what} 의 높이가 ${h.toFixed(3)} (약속 ${y})`);
  }
  for (const [x, z] of w.clear) {
    const bad = R.tri.find((t) => t.some(([a, b, c]) => b > 0.12 && b < 1.8 && Math.hypot(a - x, c - z) < 0.24));
    assert(!bad, `${n}: 배우가 설 자리 (${x}, ${z}) 가 막혔다 ${JSON.stringify(bad?.[0].map((v) => +v.toFixed(2)))}`);
  }
  assert(R.tri.length < 120000, `${n}: 면 ${R.tri.length}`);
  size.push(R.kb);
}
const all = (size.reduce((a, b) => a + b) + ['rooms', 'story2'].reduce((a, n) => a + fs.statSync(`assets/${n}.glb`).size / 1024, 0)) / 1024;
assert(all < 6, `무대 파일이 모두 ${all.toFixed(2)}MB`);
console.log(`통과 실내 무대 다섯: 높이, 설 자리, 움직이는 조각, 모두 ${all.toFixed(2)}MB`);
if (process.env.OUT) {
  const { G } = await import('./env.mjs'),
    { rooms, tale } = G.mods,
    I = rooms.IN;
  tale.SCENE._r = Object.keys(WANT).map((set) => ({ set, h: 21, rain: 0.5, t: 0.5, cam: [I(1, 1.6, 3), I(1, 1.6, 3), I(0, 1, 0), I(0, 1, 0), 40] }));
  tale.play('_r', () => {});
  await tale.prep('_r');
  await new Promise((r) => setTimeout(r, 60));
  const seen = new Set();
  for (let i = 0; i < 400 && tale.at(); i++) {
    G.frame(1 / 30);
    const k = rooms.roomOn();
    if (k && !seen.has(k)) seen.add(k), rooms.dust(), rooms.lid(), rooms.beat(), rooms.board(4);
  }
  tale.stopTale();
  for (let i = 0; i < 5; i++) G.frame(1 / 30);
  assert.deepEqual([...seen].sort(), Object.keys(WANT).sort());
  assert(!rooms.roomOn() && !G.room, '장면이 끝났는데 무대가 남았다');
  console.log('통과 무대 다섯을 차례로 켜고 끔');
}
process.exit(0);
