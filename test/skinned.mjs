// 시민과 적의 스키닝을 CPU 로 그대로 되풀이한다. 게임이 채운 텍스처와 정점 값만 읽는다(src/peopleSkin.js 의 셰이더와 같은 식)
const PER = 16, PX = 96;
export function skin(kit, q, inst) {
  const g = q.geo.attributes, D = kit.tex.image.data, row = q.row.array[inst], o0 = (((row / PER) | 0) * PER * PX + (row % PER) * PX) * 4, tx = (k) => o0 + k * 4, n = g.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), S = tx(75), M = tx(76), on = new Uint8Array(n);
  const at = (a, i) => (a ? [a.getX(i), a.getY(i), a.getZ(i)] : [0, 0, 0]);
  for (let i = 0; i < n; i++) {
    const pn = g.aSlot.getZ(i) - 1; if (!((D[M + (pn >> 4)] >> (pn % 16)) & 1)) { continue; } on[i] = 1;
    const p = at(g.position, i), u = at(g.normal, i), f = at(g.aFem, i), t = at(g.aFat, i), nf = at(g.aNFem, i), ga = at(g.aGasp, i), ol = at(g.aOld, i), k = new Float64Array(12); let ws = 0;
    for (let c = 0; c < 4; c++) { const w = g.aWgt.getComponent(i, c); if (w <= 0) continue; ws += w; const b = tx(g.aBone.getComponent(i, c) * 3); for (let j = 0; j < 12; j++) k[j] += w * D[b + j]; }
    const x = [0, 1, 2].map((j) => p[j] + f[j] * 0.125 * D[S] + t[j] * 0.04 * D[S + 1] + ga[j] * 0.04 * D[S + 3] + ol[j] * 0.04 * D[S + 2]), y = [0, 1, 2].map((j) => u[j] + nf[j] * 2 * D[S]), l = Math.hypot(...y) || 1;
    for (let r = 0; r < 3; r++) { P[i * 3 + r] = (k[r * 4] * x[0] + k[r * 4 + 1] * x[1] + k[r * 4 + 2] * x[2] + k[r * 4 + 3]) / ws; N[i * 3 + r] = (k[r * 4] * y[0] + k[r * 4 + 1] * y[1] + k[r * 4 + 2] * y[2]) / l; }
  }
  return { P, N, on, col: tx(77), D };
}
