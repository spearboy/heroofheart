import { shock } from './impact.js';
import * as THREE from 'three';
import { G, HH, PI, R, S, UP, V, cos, sin } from './core.js';
import { burst, dust, emit, fire, flash, ring, rv, smokeUp, spark } from './fx.js';
import { noise } from './audio.js';
import { ROPES } from './rig.js';

const _c = new THREE.Vector3(),
  _e = new THREE.Vector3(),
  _f = new THREE.Vector3();

export function skillFx(R) {
  flash(R.S.p, R.ch.col[4], 1.6);
  if (R.ci === 0) {
    fire(R.S.p, 40, 5, 0.7);
    smokeUp(R.S.p, 6);
  }
  if (R.ci === 3) bolt(R.S.p, R.ch.col[4], 7);
  const S = R.S,
    c = R.ch.col[4],
    p = S.p,
    n = V().copy(S.v).normalize();
  if (n.lengthSq() < 0.5) n.copy(UP);
  if (R.ci === 2) {
    for (let i = 0; i < 70; i++) {
      const a = i * 0.5,
        k = 0.6 + i * 0.03;
      emit(_f.set(p.x + sin(a) * k, p.y - HH + i * 0.05, p.z + cos(a) * k), _e.set(cos(a) * 3, 9 + Math.random() * 6, -sin(a) * 3), {
        c: i % 3 ? c : 0xffffff,
        size: 0.3,
        life: 0.8,
        drag: 1.2,
        add: 1,
      });
    }
    ring(p, UP, 5, 0.5, c);
    ring(p, UP, 3, 0.35, 0xffffff);
    return;
  }
  burst(p, R.ci === 0 ? 60 : 36, { c, sp: R.ci === 0 ? 12 : 9, size: 0.45, life: 0.7, add: 1 });
  ring(p, n, 4.5, 0.45, c);
  ring(p, n, 2.6, 0.3, 0xffffff);
}
// 줄이 걸리는 순간: 화염, 파편, 돌풍, 방전, 별무리
export function hookFx(R, r) {
  const p = r.a,
    c = R.ch.col[4],
    n = V().copy(R.S.p).sub(p).normalize();
  spark(p, R.ci === 1 ? 26 : 10, 6, n, c);
  if (R.ci === 0) {
    fire(p, 14, 2.4, 0.5);
    smokeUp(p, 3);
  }
  if (R.ci === 3) bolt(p, c, 3);
  if (R.ci === 0) {
    burst(p, 40, { c: 0xff7a1c, sp: 7, size: 0.13, life: 0.6, g: -4, add: 1 });
    burst(p, 12, { c: 0xffd27a, sp: 9, size: 0.14, life: 0.8, g: 14, add: 1, a: 1 });
  } else if (R.ci === 1) {
    dust(p, 16, 5, 0.3);
    burst(p, 16, { c: 0x9a9298, sp: 8, size: 0.16, life: 0.9, g: 20, a: 1, drag: 0.4 });
    ring(p, n, 2.6, 0.3, 0xd8dde2);
    if (R === G.me) G.shake = Math.max(G.shake, 0.28);
  } else if (R.ci === 2) {
    for (let i = 0; i < 22; i++) {
      const a = i * 0.6;
      emit(_f.copy(p), _e.set(sin(a) * 4, cos(a) * 4, cos(a * 1.3) * 4), { c: i % 2 ? c : 0xffffff, size: 0.24, life: 0.9, drag: 1.4, add: 1 });
    }
    ring(p, n, 3.2, 0.7, c);
  } else if (R.ci === 3) {
    burst(p, 34, { c, sp: 17, size: 0.15, life: 0.28, add: 1, a: 1, drag: 5 });
    burst(p, 3, { c: 0xffffff, sp: 0.3, size: 1.3, life: 0.1, add: 1, a: 0.6 });
  } else {
    burst(p, 22, { c: 0xffffff, sp: 4, size: 0.2, life: 1.1, drag: 3, add: 1, a: 1 });
    ring(p, n, 2.2, 0.7, c);
    ring(p, n, 1.2, 0.9, 0xffffff);
  }
}
// 내 캐릭터와 다른 참가자 모두 상태 변화만 보고 같은 효과를 낸다
export function updateFx(R, dt) {
  const S = R.S,
    mine = R === G.me,
    c = R.ch.col[4],
    hs = Math.hypot(S.v.x, S.v.z),
    sp = S.v.length(),
    foot = _c.copy(S.p);
  foot.y -= HH - 0.08;
  if (S.ground && !R.wg && S.landPow > 0.05) {
    const k = S.landPow;
    shock(foot.clone().setY(foot.y - 0.06), UP, R.wslam ? 1.8 : k);
    dust(foot, (8 + k * 30) | 0, 3 + k * 8, 0.18 + k * 0.26);
    if (k > 0.3) {
      smokeUp(foot, (k * 9) | 0, 0xb9a79e, 0.5);
      flash(foot, c, k * 0.9);
      spark(foot, (k * 26) | 0, 5 + k * 6, null, c);
    }
    if (k > 0.45 && R.ci === 0) fire(foot, (k * 34) | 0, 4, 0.26);
    if (k > 0.45 && R.ci === 3) bolt(foot, c, 5);
    ring(foot, UP, 1.6 + k * 5, 0.35 + k * 0.25, 0xffe2c0);
    if (k > 0.45) {
      ring(foot, UP, 1 + k * 2.6, 0.3, c);
      for (let i = 0; i < k * 30; i++)
        emit(foot, _e.set(rv() * 6, 2 + Math.random() * 7 * k, rv() * 6), { c: i % 2 ? 0x8d7a80 : 0xb8a8a4, size: 0.06, life: 0.9, g: 20, drag: 0.4, a: 1 });
    }
    if (mine) {
      G.shake = Math.max(G.shake, k * 0.9);
      noise(0.35, 260 + k * 300, 0.25 + k * 0.5);
    }
  }
  chargeFx(R, foot, c, dt);
  wallFx(R, c, hs, dt);
  if (!S.ground && R.wg && S.v.y > 4) dust(foot, 9, 3, 0.3);
  if (S.slide) {
    for (let i = 0; i < 2; i++)
      emit(foot, _e.set(S.v.x * 0.3 + rv(), 0.8 + Math.random(), S.v.z * 0.3 + rv()), {
        c: 0xd9c2b4,
        size: 0.22,
        life: 0.7,
        grow: 2.4,
        drag: 3,
        a: 0.4,
      });
    if (sp > 20)
      emit(foot, _e.set(S.v.x * 0.5 + rv() * 3, 2 + Math.random() * 3, S.v.z * 0.5 + rv() * 3), {
        c: 0xffc060,
        size: 0.12,
        life: 0.4,
        g: 14,
        add: 1,
        a: 1,
      });
  } else if (S.ground && (hs > 6 || (S.jc > 0.02 && hs > 1))) {
    const n = Math.floor(S.phase / PI);
    if (n !== R.stepN) {
      R.stepN = n;
      R.J[n & 1 ? 'toR' : 'toL'].getWorldPosition(_f);
      foot.x = _f.x;
      foot.z = _f.z; // 실제로 디딘 발 자리
      if (R.ci === 1) {
        dust(foot, 7, 2.4, 0.2);
        if (R === G.me) {
          noise(0.12, 160, 0.3);
        }
      } else if (R.ci === 3 && hs > 12) burst(foot, 7, { c, sp: 4, size: 0.07, life: 0.25, add: 1, a: 1 });
      else if (R.ci === 2) emit(foot, _e.set(0, 0.8, 0), { c, size: 0.1, life: 0.6, add: 1, a: 0.5 });
      else dust(foot, 3, 1.2, 0.12);
    }
  }
  for (const r of [S.rope, S.rope2]) {
    if (!r.on) r.hit = false;
    else if (!r.hit && r.t >= ROPES[R.ci].fly) {
      r.hit = true;
      hookFx(R, r);
    }
  }
  if (S.boost && !R.wb) {
    flash(S.p, c, 1);
    spark(S.p, 16, 7, S.v, c);
    ring(S.p, _e.copy(S.v).normalize().clone(), 3.4, 0.4, c);
    burst(S.p, 18, { c, sp: 8, size: 0.35, life: 0.5, add: 1 });
    if (mine) {
      G.shake = Math.max(G.shake, 0.3);
      noise(0.5, 1400, 0.22);
    }
  }
  if (S.skN !== R.skN) {
    if (R.skN !== undefined) skillFx(R);
    R.skN = S.skN;
  }
  const trail = S.boost || S.over > 0 || S.slam ? 1 : S.trick ? 0.6 : sp > 27 ? 0.28 : 0; // 손발에서 이어지는 빛 궤적
  if (trail)
    for (const n of ['wrL', 'wrR', 'toL', 'toR']) {
      R.J[n].getWorldPosition(_f);
      const m = S.boost ? 3 : 2;
      for (let i = 0; i < m; i++) {
        _f.addScaledVector(S.v, -dt / m);
        emit(_f, _e.copy(S.v).multiplyScalar(0.06), { c, size: S.boost ? 0.2 : 0.16, life: S.boost ? 0.5 : 0.34, drag: 1, add: 1, a: trail * 0.38 });
      }
    }
  if (S.perfect) {
    S.perfect = false;
    const n = _e.copy(S.v).normalize().clone();
    ring(S.p, n, 5.5, 0.5, 0xffffff);
    ring(S.p, n, 3.2, 0.6, c);
    burst(S.p, 34, { c, sp: 13, size: 0.4, life: 0.7, add: 1 });
  }
  if (S.bump) {
    const { p, n, k } = S.bump;
    S.bump = null;
    shock(p, n, k * 0.9);
    dust(p, (6 + k * 16) | 0, 3 + k * 4, 0.4);
    ring(p, n, 1 + k * 3, 0.35, 0xffe2c0);
    if (mine) {
      G.shake = Math.max(G.shake, k * 0.6);
      noise(0.25, 420, 0.2 + k * 0.35);
    }
  }
  if (S.glide && Math.random() < 0.5) {
    R.J[Math.random() < 0.5 ? 'wrL' : 'wrR'].getWorldPosition(_f);
    emit(_f, _e.set(0, 0, 0), { c: 0xffffff, size: 0.16, life: 0.7, add: 1, a: 0.35 });
  }
  // 고유 기운: 불티, 증기, 바람결, 방전, 별가루
  if (S.over > 0 && R.ci === 3 && Math.random() < 0.25) bolt(S.p, c, 1);
  if (R.ci === 0 && (S.boost || sp > 24)) {
    R.J.chest.getWorldPosition(_f);
    _f.addScaledVector(S.v, -0.02);
    fire(_f, S.boost ? 3 : 1, 0.7, 0.34, 0.6);
  } else if (R.ci === 1 && S.boost)
    for (const s of [1, -1]) {
      R.J.chest.localToWorld(_f.set(s * 0.12, 0.32, -0.26));
      emit(_f, _e.set(-S.v.x * 0.12 + rv() * 0.5, 1.4 + Math.random(), -S.v.z * 0.12 + rv() * 0.5), {
        c: 0xd9dde2,
        size: 0.4,
        life: 0.9,
        grow: 2.6,
        drag: 1.6,
        a: 0.4,
      });
    }
  R.wg = S.ground;
  R.wslam = S.slam;
  R.wb = S.boost;
}

// 번개 가지: 짧게 번쩍이는 꺾인 빛 알갱이
export function bolt(p, c, n) {
  for (let i = 0; i < n; i++) {
    _f.copy(p);
    const a = Math.random() * 6.3;
    for (let k = 0; k < 13; k++) {
      _f.x += Math.sin(a) * 0.2 + rv() * 0.17;
      _f.y += rv() * 0.16 + 0.05;
      _f.z += Math.cos(a) * 0.2 + rv() * 0.17;
      emit(_f, _e.set(0, 0, 0), { c: k % 3 ? c : 0xffffff, size: 0.15, life: 0.13, add: 1, a: 1 });
    }
  }
  flash(p, c, 0.5);
}

/* 차지 3단계: 모이는 실먼지 → 원소가 피어남 → 가득 차면 발밑이 떨린다 */
function chargeFx(R, foot, c, dt) {
  const S = R.S,
    j = S.ground ? S.jc || 0 : 0,
    was = R.jcF || 0;
  R.jcF = j;
  if (j < 0.04) return;
  for (const at of [0.5, 1])
    if (was < at && j >= at) {
      ring(foot, UP, 0.9 + at * 1.3, 0.4, at === 1 ? 0xffffff : c);
      burst(foot, 14 * at, { c, sp: 2.5 + at * 2, size: 0.06, life: 0.6, add: 1, a: 1 });
      if (at === 1) flash(S.p, c, 0.5);
    }
  // 초당 개수로 뿌려 프레임 속도와 무관하게
  R.jcE = Math.min(6, (R.jcE || 0) + dt * (30 + j * 90));
  while (R.jcE > 1) {
    R.jcE--;
    const a = Math.random() * 2 * PI,
      q = 0.7 + Math.random() * (0.5 + j),
      x = sin(a),
      z = cos(a);
    _f.set(foot.x + x * q, foot.y + 0.02 + Math.random() * 0.1, foot.z + z * q);
    if (Math.random() < 0.4) {
      emit(_f, _e.set(-x * q * 2.6, 0.35, -z * q * 2.6), { c: 0xcbb8ac, size: 0.09, life: 0.45, grow: 1.4, drag: 0.8, a: 0.3 });
      continue;
    }
    if (R.ci === 0) {
      _f.y += Math.random() * 0.5;
      emit(_f, _e.set(-x * 1.6, 1.4 + j * 2, -z * 1.6), { c: 0xffffff, fire: 1, size: 0.07 + j * 0.05, life: 0.55, drag: 0.8, add: 1, swirl: 5 });
    } else if (R.ci === 1) {
      const up = Math.random() < 0.5 * j; // 잔돌이 떠오르고 등에서 김이 샌다
      if (up) emit(_f, _e.set(0, 0.9 + j, 0), { c: 0x7e7076, size: 0.07, life: 0.7, g: 1.2, drag: 0.4, a: 1, swirl: 0 });
      else {
        R.J.chest.localToWorld(_f.set(x > 0 ? 0.12 : -0.12, 0.3, -0.24));
        emit(_f, _e.set(rv() * 0.4, 1.5 + j, rv() * 0.4), { c: 0xd9dde2, size: 0.12, life: 0.6, grow: 2.2, drag: 1.4, a: 0.25 });
      }
    } else if (R.ci === 2) {
      _f.y += Math.random() * 1.2;
      emit(_f, _e.set(z * 3.4 - x * 1.4, 0.8 + j, -x * 3.4 - z * 1.4), { c: Math.random() < 0.3 ? 0xffffff : c, size: 0.06, life: 0.6, drag: 0.4, add: 1, a: 0.8 });
    } else if (R.ci === 3) {
      emit(_f, _e.set(rv() * 3, Math.random() * 3 * j, rv() * 3), { c: Math.random() < 0.4 ? 0xffffff : c, size: 0.055, life: 0.16, drag: 0, add: 1, a: 1, swirl: 60 });
      if (Math.random() < 0.03 * j) bolt(_f, c, 1);
    } else {
      _f.y += Math.random() * 1.5;
      emit(_f, _e.set(z * 1.1 - x * 0.7, 0.15, -x * 1.1 - z * 0.7), { c: Math.random() < 0.5 ? 0xffffff : c, size: 0.05, life: 1, drag: 0.3, add: 1, a: 1, swirl: 0.6 });
    }
  }
  if (j >= 1 && R === G.me) G.shake = Math.max(G.shake, 0.14);
}
/* 원소별 잔입자: 불티, 돌가루, 바람결, 방전, 별가루 */
function grit(R, p, n, k, c) {
  const { ci } = R;
  if (ci === 0) {
    spark(p, (k * 5) | 0, 2.5, n, 0xffa040);
    for (let i = 0; i < k * 3; i++) emit(p, _e.copy(n).multiplyScalar(1 + Math.random()).add(_b.set(rv(), 0.8 + Math.random(), rv())), { c: 0xffffff, fire: 1, size: 0.09, life: 0.4, drag: 1.5, add: 1 });
  } else if (ci === 1) {
    for (let i = 0; i < k * 6; i++)
      emit(p, _e.copy(n).multiplyScalar(1.5 + Math.random() * 2.5).add(_b.set(rv() * 1.6, Math.random() * 1.5, rv() * 1.6)), { c: i % 2 ? 0x8d8288 : 0xb5aaa8, size: 0.06, life: 0.8, g: 14, drag: 0.4, a: 1 });
    dust(p, (k * 3) | 0, 1.4, 0.16);
  } else if (ci === 2) {
    for (let i = 0; i < k * 4; i++) emit(p, _e.copy(n).multiplyScalar(1.2).add(_b.set(rv() * 1.4, rv() * 1.4, rv() * 1.4)), { c: i % 2 ? 0xffffff : c, size: 0.06, life: 0.7, drag: 1.5, add: 1, swirl: 8 });
  } else if (ci === 3) burst(p, (k * 8) | 0, { c, sp: 5, size: 0.055, life: 0.18, add: 1, a: 1, swirl: 40 });
  else for (let i = 0; i < k * 4; i++) emit(p, _e.copy(n).multiplyScalar(0.7).add(_b.set(rv() * 0.8, rv() * 0.8, rv() * 0.8)), { c: i % 2 ? 0xffffff : c, size: 0.055, life: 1.1, drag: 1.2, add: 1, a: 1, swirl: 0.5 });
}
const _b = new THREE.Vector3(),
  _w = new THREE.Vector3();
function wallFx(R, c, hs, dt) {
  const S = R.S,
    w = S.wall,
    mine = R === G.me;
  if (w?.n && !S.ground) {
    (R.wN ??= V()).set(w.n.x, 0, w.n.z);
    const s = Math.floor(S.phase / PI),
      X = s & 1 ? 'R' : 'L';
    if (s !== R.wStep) {
      R.wStep = s;
      R.J['to' + X].getWorldPosition(_w);
      _w.addScaledVector(R.wN, 0.04);
      grit(R, _w, R.wN, 1, c);
      for (let i = 0; i < 3; i++) emit(_w, _e.copy(R.wN).multiplyScalar(0.8 + Math.random()).add(_b.set(rv() * 0.5, 0.2, rv() * 0.5)), { c: 0xcdbfb6, size: 0.12, life: 0.55, grow: 2, drag: 2.5, a: 0.28 });
      if (mine) noise(0.05, R.ci === 1 ? 220 : 700, 0.12);
    }
    // 줄 없이 미끄러지기 시작하면 발밑이 긁힌다
    if (!S.rope.on && S.v.y < -3 && Math.random() < dt * 60) {
      R.J['an' + X].getWorldPosition(_w);
      emit(_w, _e.set(S.v.x * 0.2 + rv() * 0.4, 0.6, S.v.z * 0.2 + rv() * 0.4), { c: 0xd9ccc2, size: 0.1, life: 0.6, grow: 2, drag: 2, a: 0.32 });
      if (Math.random() < 0.4) spark(_w, 1, 2, S.v, 0xffb45a);
    }
  }
  if ((S.kick || 0) > (R.wk || 0) + 0.05 && R.wN) {
    _w.copy(S.p).addScaledVector(R.wN, -0.33);
    _w.y -= 0.5;
    ring(_w, R.wN, 1.7, 0.32, c);
    grit(R, _w, R.wN, 4, c);
    dust(_w, 8, 2.6, 0.16);
  }
  R.wk = S.kick || 0;
  if ((S.zip || 0) > (R.wz || 0) + 0.05) {
    _e.copy(S.v).normalize();
    ring(S.p, _e.clone(), 1.9, 0.3, c);
    ring(S.p, _e.clone(), 1.1, 0.42, 0xffffff);
    grit(R, S.p, _w.copy(S.v).multiplyScalar(-0.08).clone(), 4, c);
  }
  R.wz = S.zip || 0;
  if (S.zip > 0)
    // 손끝과 발끝에서 실처럼 이어지는 궤적
    for (const n of ['wrL', 'wrR', 'toL', 'toR']) {
      R.J[n].getWorldPosition(_w);
      for (let i = 0; i < 4; i++) emit(_w.addScaledVector(S.v, -dt / 4), _e.copy(S.v).multiplyScalar(0.03), { c: i ? c : 0xffffff, fire: R.ci === 0 && i > 1 ? 1 : 0, size: 0.055, life: 0.45, drag: 1, add: 1, a: 0.75, swirl: [2, 0, 9, 30, 1][R.ci] });
    }
}
