import { near } from './city.js';
import { HH, R } from './core.js';

export function rayBox(o, d, b, max) {
  let a = 0,
    z = max;
  for (const [p, q, l, h] of [
    [o.x, d.x, b.x0, b.x1],
    [o.y, d.y, b.y0, b.y1],
    [o.z, d.z, b.z0, b.z1],
  ]) {
    if (Math.abs(q) < 1e-8) {
      if (p < l || p > h) return Infinity;
      continue;
    }
    let t = (l - p) / q,
      u = (h - p) / q;
    if (t > u) [t, u] = [u, t];
    a = Math.max(a, t);
    z = Math.min(z, u);
    if (a > z) return Infinity;
  }
  return a;
}
export const cast = (o, d, max, skip) => {
  let m = max;
  for (const b of near(o.x, o.z, o.x + d.x * max, o.z + d.z * max)) if (b !== skip) m = Math.min(m, rayBox(o, d, b, m));
  return m;
};
export const floorBelow = (p) => {
  let y = 0;
  for (const b of near(p.x, p.z, p.x, p.z))
    if (p.x > b.x0 - R && p.x < b.x1 + R && p.z > b.z0 - R && p.z < b.z1 + R && b.y1 <= p.y - HH + 0.3) y = Math.max(y, b.y1);
  return y;
};
