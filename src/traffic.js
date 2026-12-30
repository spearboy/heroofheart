// 신호등 주기: 0번 축은 z 방향 차로, 1번 축은 x 방향 차로
import { G } from './core.js';
const PHASE = 14,
  GREEN = 10,
  YELLOW = 1.6;
const local = (axis) => (G.clock + (axis ? PHASE : 0)) % (PHASE * 2);
export const light = (axis) => {
  const t = local(axis);
  return t < GREEN ? 'g' : t < GREEN + YELLOW ? 'y' : 'r';
};
export const greenLeft = (axis) => Math.max(0, GREEN - local(axis));
