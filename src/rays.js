import { near } from './city.js';
import { HH, R } from './core.js';

// pad: 상자를 사방으로 그만큼 부풀려 본다(굵기가 있는 광선)
export function rayBox(o, d, b, max, pad = 0) {
  let a = 0,
    z = max;
  for (const [p, q, l, h] of [
    [o.x, d.x, b.x0 - pad, b.x1 + pad],
    [o.y, d.y, b.y0 - pad, b.y1 + pad],
    [o.z, d.z, b.z0 - pad, b.z1 + pad],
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
  // 부풀린 자리 안에서 쏘면(벽에 바짝 붙었다): 벽 쪽으로는 0, 벽에서 멀어지는 쪽으로는 막히지 않은 것으로 친다
  return pad && !a ? (rayBox(o, d, b, max) < Infinity ? 0 : Infinity) : a;
}
// thin: 밑변이 두 쪽 다 이보다 가는 상자(급수탑 다리, 깃대)는 건너뛴다(얇은 담은 그대로 막는다). 카메라가 쓴다: 가는 기둥은 화면을 거의 가리지 않는데 그 뒤에 서면 카메라만 확 당겨진다
export const cast = (o, d, max, skip, thin = 0, pad = 0) => {
  let m = max;
  for (const b of near(o.x, o.z, o.x + d.x * max, o.z + d.z * max)) if (b !== skip && !(thin && Math.max(b.x1 - b.x0, b.z1 - b.z0) < thin)) m = Math.min(m, rayBox(o, d, b, m, pad));
  return m;
};
// 그 자리에 서면 몸이 벽이나 지붕에 파묻히는 상자들
export const buried = (p) =>
  near(p.x, p.z, p.x, p.z).filter(
    (b) =>
      p.x + R > b.x0 + 0.05 &&
      p.x - R < b.x1 - 0.05 &&
      p.z + R > b.z0 + 0.05 &&
      p.z - R < b.z1 - 0.05 &&
      p.y - HH < b.y1 - 0.31 &&
      p.y + HH * 0.88 > b.y0 + 0.05,
  );
export const floorBelow = (p) => {
  let y = 0;
  for (const b of near(p.x, p.z, p.x, p.z))
    if (p.x > b.x0 - R && p.x < b.x1 + R && p.z > b.z0 - R && p.z < b.z1 + R && b.y1 <= p.y - HH + 0.3) y = Math.max(y, b.y1);
  return y;
};
