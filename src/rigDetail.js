// 주인공 세부 장식: 봉제선, 리벳, 벨트 주머니, 척추판과 캐릭터 고유 장비. 만든 뒤 관절별로 합쳐져 그리기 횟수는 늘지 않는다
import * as THREE from 'three';
import { PI, V, cos, sin } from './core.js';

const cylG = (r, h, n = 10, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n),
  tor = (r, t, arc = PI * 2, n = 22) => new THREE.TorusGeometry(r, t, 6, n, arc),
  bx = (...a) => new THREE.BoxGeometry(...a),
  orbG = (r, a = 10, b = 8) => new THREE.SphereGeometry(r, a, b);
const tube = (pts, r, n = 20) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, 7);
export function heroDetail(ci, k) {
  const { J, add, plate, both, ps, ss, cs, as, fs, ts, ks, w, blade, SUIT, SUIT2, CREAM, DARK, AMBER, GOLD } = k,
    heavy = ci === 1;
  const on = (f, a, y, o) => {
    const [x, Y, z] = f(a, y, o);
    return [x, Y, z];
  };
  const rivet = (p, f, a, y, o, m = GOLD, r = 0.0055) => add(p, orbG(r, 8, 6), m, ...on(f, a, y, o));
  // 공통: 벨트 버클과 주머니
  add(J.pelvis, bx(0.05, 0.042, 0.012), GOLD, 0, 0.06, 0.118 * w);
  add(J.pelvis, tor(0.017, 0.004), AMBER, 0, 0.06, 0.128 * w);
  for (const s of [1, -1]) {
    for (const a of [0.62, 0.98]) {
      const [x, y, z] = on(ps, s * a, 0.05, 0.028),
        g = add(J.pelvis, bx(0.045, 0.055, 0.026), DARK, x, y, z);
      g.rotation.y = s * a;
      const f = add(J.pelvis, bx(0.047, 0.02, 0.029), SUIT2, x, y + 0.02, z);
      f.rotation.y = s * a;
      add(J.pelvis, orbG(0.004, 6, 5), GOLD, ...on(ps, s * a, 0.06, 0.046));
    }
  }
  // 등 척추판
  for (let i = 0; i < 6; i++) {
    const g = add(
      J.chest,
      blade(
        [
          [-0.02, 0],
          [0.02, 0],
          [0.013, 0.024],
          [-0.013, 0.024],
        ],
        0.014,
      ),
      i % 2 ? SUIT2 : CREAM,
      0,
      -0.02 + i * 0.037,
      -(cs(PI, -0.02 + i * 0.037, 0.04)[2] * -1) - 0.001,
    );
    g.rotation.x = -0.12;
  }
  // 가슴판 리벳과 옆구리 조임끈
  for (const s of [1, -1]) {
    for (const [a, y] of [
      [0.16, 0.085],
      [0.6, 0.1],
      [1.0, 0.115],
      [0.2, 0.19],
    ])
      rivet(J.chest, cs, s * a, y, heavy ? 0.034 : 0.022);
    for (let i = 0; i < 4; i++) {
      const y = 0.0 + i * 0.035,
        [x, Y, z] = on(cs, s * 1.55, y, 0.012),
        g = add(J.chest, cylG(0.004, 0.05, 6), DARK, x, Y, z);
      g.rotation.x = PI / 2 + (i % 2 ? 0.4 : -0.4);
    }
    plate(J.spine, ss, GOLD, s * 0.56 - 0.012, s * 0.56 + 0.012, -0.03, 0.17, 0.014, 0.008, 3, 8);
  }
  for (const X of ['L', 'R']) {
    const s = X === 'L' ? 1 : -1,
      out = (s * PI) / 2,
      sh = J['sh' + X],
      el = J['el' + X],
      hip = J['hip' + X],
      kn = J['kn' + X],
      an = J['an' + X],
      wr = J['wr' + X];
    plate(sh, as, DARK, -PI, PI, -0.225, -0.212, 0.013, 0.004, 18, 3);
    plate(sh, as, GOLD, out - 0.16, out + 0.16, -0.229, -0.208, 0.017, 0.008, 4, 3); // 팔 끈과 버클
    const cap = add(el, new THREE.SphereGeometry(0.036, 14, 8, 0, PI * 2, 0, PI * 0.5), CREAM, 0, 0, -0.018, 1.05, 1, 0.9);
    cap.rotation.x = -PI / 2; // 팔꿈치 보호대
    for (let i = 0; i < 3; i++) rivet(el, fs, out + (i - 1) * 0.55, -0.205, heavy ? 0.042 : 0.027);
    add(wr, tor(0.03, 0.005), GOLD, 0, -0.004, 0).rotation.x = PI / 2;
    for (let i = 0; i < 4; i++) add(wr, bx(0.014, 0.016, 0.013), CREAM, s * 0.014, -0.082, 0.027 - i * 0.018); // 손등 마디
    plate(hip, ts, GOLD, s * 0.5 - 0.1, s * 0.5 + 0.1, -0.195, -0.16, 0.022, 0.012, 4, 3);
    for (const y of [-0.12, -0.27]) for (const a of [-0.8, 0.8]) rivet(hip, ts, s * 0.55 + a, y, heavy ? 0.026 : 0.016);
    add(kn, cylG(0.013, 0.014, 10).rotateX(PI / 2), GOLD, 0, -0.004, 0.068 + (heavy ? 0.012 : 0));
    for (const y of [-0.13, -0.36]) for (const a of [-0.95, 0.95]) rivet(kn, ks, a, y, heavy ? 0.03 : 0.018);
    for (const y of [-0.3, -0.35]) {
      plate(kn, ks, DARK, -PI, PI, y, y + 0.014, 0.017, 0.006, 18, 3);
      plate(kn, ks, GOLD, out - 0.14, out + 0.14, y - 0.002, y + 0.016, 0.021, 0.01, 3, 3);
    } // 부츠 끈
    for (let i = 0; i < 6; i++) add(an, bx(0.082, 0.012, 0.016), DARK, 0, -0.084, -0.05 + i * 0.034);
    add(an, bx(0.05, 0.008, 0.05), GOLD, 0, -0.008, 0.062).rotation.x = 0.35; // 밑창 홈
    // 고유 장비: 팔다리
    if (ci === 0) {
      for (let i = 0; i < 5; i++) {
        const t = add(el, tor(0.0135, 0.0036, PI * 2, 10), GOLD, ...on(fs, out + 1.1, -0.08 - i * 0.022, 0.02));
        t.rotation.set(i % 2 ? 0 : PI / 2, 0, 0.3);
      }
    }
    if (heavy) {
      // 유압 실린더
      for (const [j, y, L, x, z] of [
        [sh, -0.16, 0.15, s * 0.075, -0.03],
        [hip, -0.22, 0.2, s * 0.1, -0.03],
        [kn, -0.2, 0.2, s * 0.07, -0.045],
      ]) {
        add(j, cylG(0.013, L, 10), DARK, x, y, z);
        add(j, cylG(0.0075, L * 1.55, 8), CREAM, x, y, z);
        add(j, orbG(0.016), GOLD, x, y + L * 0.78, z);
        add(j, orbG(0.016), GOLD, x, y - L * 0.78, z);
      }
      for (let i = 0; i < 3; i++) add(kn, bx(0.012, 0.03, 0.012), AMBER, s * 0.062, -0.16 - i * 0.045, 0.012);
    }
    if (ci === 2) {
      for (let i = 0; i < 6; i++) {
        const t = add(el, tor(0.041 - i * 0.0012, 0.0048), i % 3 ? CREAM : AMBER, 0, -0.075 - i * 0.021, 0);
        t.rotation.set(PI / 2 + 0.12, 0, 0);
      }
      for (let i = 0; i < 5; i++) {
        const f = add(
          sh,
          blade(
            [
              [0, 0],
              [0.018, -0.03],
              [0.01, -0.15],
              [-0.004, -0.17],
              [-0.014, -0.04],
            ],
            0.004,
          ),
          i % 2 ? SUIT2 : CREAM,
          s * 0.068,
          0.0 - i * 0.004,
          0.05 - i * 0.026,
        );
        f.rotation.set(0, PI / 2, s * (0.28 - i * 0.02));
      }
    }
    if (ci === 3) {
      for (let i = 0; i < 4; i++) add(el, tor(0.05, 0.0055), i % 2 ? AMBER : GOLD, 0, -0.1 - i * 0.03, 0).rotation.x = PI / 2;
      add(
        sh,
        tube(
          [
            [s * 0.045, -0.03, -0.045],
            [s * 0.062, -0.13, -0.05],
            [s * 0.035, -0.25, -0.045],
          ],
          0.0065,
        ),
        AMBER,
      );
      add(
        kn,
        tube(
          [
            [s * 0.05, -0.03, -0.04],
            [s * 0.072, -0.18, -0.055],
            [s * 0.035, -0.36, -0.05],
          ],
          0.0065,
        ),
        AMBER,
      );
      for (let i = 0; i < 3; i++) {
        const f = add(
          kn,
          blade(
            [
              [0, 0],
              [0.07, 0.05],
              [0.02, -0.05],
            ],
            0.006,
          ),
          SUIT2,
          s * 0.035,
          -0.12 - i * 0.06,
          -0.05,
        );
        f.rotation.y = PI / 2;
      }
    }
    if (ci === 4) {
      for (const y of [-0.07, -0.2]) add(el, tor(0.043, 0.004), GOLD, 0, y, 0).rotation.x = PI / 2 + 0.15;
      add(el, new THREE.OctahedronGeometry(0.012).scale(0.7, 1.5, 0.7), AMBER, ...on(fs, out, -0.13, 0.032));
      add(hip, tor(0.083, 0.003), GOLD, 0, -0.11, 0).rotation.x = PI / 2 + s * 0.12;
      add(sh, new THREE.OctahedronGeometry(0.022).scale(0.6, 1.7, 0.6), AMBER, s * 0.095, 0.105, -0.02);
      add(sh, new THREE.OctahedronGeometry(0.013).scale(0.6, 1.7, 0.6), CREAM, s * 0.125, 0.07, -0.05);
    }
  }
  // 고유 장비: 몸통
  if (ci === 0) {
    // 어깨에 두른 사슬과 허리 등불
    for (let i = 0; i < 26; i++) {
      const u = i / 25,
        a = -1.05 + u * 2.1,
        t = add(J.chest, tor(0.0125, 0.0038, PI * 2, 10), GOLD, ...on(cs, a, 0.205 - u * 0.2, 0.04));
      t.scale.set(1, 1.5, 1);
      t.rotation.set(0, a + (i % 2 ? PI / 2 : 0), -0.75);
    }
    for (const s of [1, -1])
      for (let i = 0; i < 3; i++) {
        const g = add(J.chest, bx(0.05, 0.008, 0.01), AMBER, s * 0.075, 0.06 + i * 0.03, -0.128 + i * 0.003);
        g.rotation.z = s * 0.35;
      }
    add(J.pelvis, cylG(0.022, 0.05, 8), GOLD, -0.17 * w, -0.06, 0.03);
    add(J.pelvis, cylG(0.017, 0.042, 8), AMBER, -0.17 * w, -0.06, 0.03, 1.16, 1, 1.16);
    add(J.pelvis, tor(0.014, 0.003), GOLD, -0.17 * w, -0.022, 0.03);
    add(J.pelvis, cylG(0.026, 0.008, 8), DARK, -0.17 * w, -0.034, 0.03);
  }
  if (heavy) {
    for (const s of [1, -1]) {
      for (let i = 0; i < 4; i++) add(J.chest, bx(0.055, 0.009, 0.02), DARK, s * 0.1, 0.165 + i * 0.015, 0.118 - i * 0.012).rotation.x = -0.5;
      add(
        J.chest,
        tube(
          [
            [s * 0.1, 0.04, -0.16],
            [s * 0.19, 0.1, -0.12],
            [s * 0.15, 0.2, -0.05],
          ],
          0.011,
        ),
        DARK,
      );
      add(
        J.spine,
        tube(
          [
            [s * 0.06, -0.02, -0.09],
            [s * 0.12, 0.08, -0.1],
            [s * 0.1, 0.19, -0.12],
          ],
          0.012,
        ),
        SUIT2,
      );
    }
    add(J.chest, cylG(0.04, 0.03, 20).rotateX(PI / 2), GOLD, 0, 0.025, 0.145);
    add(J.chest, cylG(0.029, 0.034, 20).rotateX(PI / 2), AMBER, 0, 0.025, 0.146);
    add(J.chest, tor(0.04, 0.005), CREAM, 0, 0.025, 0.162);
    for (let i = 0; i < 8; i++) add(J.chest, orbG(0.005, 6, 5), CREAM, cos((i * PI) / 4) * 0.035, 0.025 + sin((i * PI) / 4) * 0.035, 0.163);
  }
  if (ci === 2) {
    for (let i = 0; i < 17; i++) {
      const a = -1.1 + (i / 16) * 2.2;
      add(J.chest, orbG(i === 8 ? 0.016 : 0.0095, 10, 8), i === 8 ? AMBER : i % 2 ? GOLD : CREAM, ...on(cs, a, 0.185 - cos(a) * 0.055, 0.035));
    }
    for (const s of [1, -1]) {
      add(
        J.pelvis,
        tube(
          [
            [s * 0.05, 0.06, 0.13],
            [s * 0.09, -0.06, 0.16],
            [s * 0.07, -0.26, 0.15],
          ],
          0.008,
        ),
        AMBER,
      );
      add(J.pelvis, cylG(0.012, 0.07, 8, 0.004), CREAM, s * 0.07, -0.29, 0.15);
    }
    add(J.pelvis, orbG(0.026, 12, 8), AMBER, 0, 0.06, 0.125, 1.5, 0.8, 0.7);
  }
  if (ci === 3) {
    add(J.chest, cylG(0.034, 0.02, 24).rotateX(PI / 2), GOLD, 0, 0.085, 0.124);
    add(J.chest, cylG(0.022, 0.024, 24).rotateX(PI / 2), AMBER, 0, 0.085, 0.125);
    for (let i = 0; i < 3; i++) add(J.chest, bx(0.003, 0.052, 0.006), CREAM, 0, 0.085, 0.138).rotation.z = (i * PI) / 3;
    for (const s of [1, -1]) {
      add(
        J.chest,
        tube(
          [
            [s * 0.03, 0.08, 0.125],
            [s * 0.1, 0.06, 0.115],
            [s * 0.165, 0.1, 0.03],
            [s * 0.1, 0.1, -0.13],
          ],
          0.006,
          26,
        ),
        AMBER,
      );
      add(
        J.spine,
        tube(
          [
            [s * 0.03, 0, -0.085],
            [s * 0.07, 0.1, -0.095],
            [s * 0.062, 0.2, -0.12],
          ],
          0.008,
        ),
        DARK,
      );
    }
  }
  if (ci === 4) {
    add(J.chest, new THREE.OctahedronGeometry(0.026).scale(0.75, 1.25, 0.5), AMBER, 0, 0.15, 0.127);
    add(J.chest, tor(0.036, 0.0036), GOLD, 0, 0.15, 0.126);
    const star = [
      [0.35, 0.11],
      [0.55, 0.16],
      [0.8, 0.12],
      [0.62, 0.06],
      [0.95, 0.06],
    ];
    for (const s of [1, -1]) {
      star.forEach(([a, y]) => add(J.chest, new THREE.OctahedronGeometry(0.0075), AMBER, ...on(cs, s * a, y, 0.031)));
      for (const [p, q] of [
        [0, 1],
        [1, 2],
        [1, 3],
        [2, 4],
      ])
        add(
          J.chest,
          tube(
            [star[p], star[q]].map(([a, y]) => on(cs, s * a, y, 0.028)),
            0.0018,
            3,
          ),
          GOLD,
        );
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * PI * 2;
      add(J.pelvis, orbG(0.0058, 6, 5), i % 4 ? GOLD : AMBER, ...on(ps, a, 0.02 - Math.abs(sin(a * 4)) * 0.022, 0.024));
    }
  }
}
