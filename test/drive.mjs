// 교통: 이음매에서 떨지 않는가, 교차로를 호로 도는가, 브레이크등과 방향지시등, 막히면 경적, 싸움판 앞에서 멈추기, 사고 난 차 피해 가기, 경광등, 카메라가 차에 가릴 때와 빠르게 날 때
// 쓰는 법: OUT=N node test/drive.mjs [seam|turn|horn|red|fight|wreck|roofturn|cop|cam|fast]
import { G } from './env.mjs';
const S = G.S, { carsMod: C, netMod: N, ride: R } = G.mods, T = 1 / 60, only = process.argv[2];
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; }, on = (k) => !only || only === k;
G.pause(true); G.conf.crime = false; G.setChar(0); G.start(); S.swing = true; R.off(); N.net.players.clear();
const hover = (x, z, y = 100) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = y < 1; },
  run = (s, f) => { for (let i = 0; i < s * 60; i++) { f?.(i); G.frame(T); } },
  at = (c) => c.b.translation(),
  kind = (k, n = 0) => C.cars.filter((c) => c.kind === k && !c.evc)[n],
  call = (c, x, z, dir, v) => { c.call([x, z, dir > 0 ? 0 : Math.PI], { axis: 0, dir, lane: 22 }, true); c.now = v; return c; }; // x = 22 인 길(z 방향)에 놓는다
if (on('seam')) {
  // 바닥 그물의 이음매를 넘을 때 차가 한 걸음 덜 가면 떨려 보이고 지붕에 탄 사람의 속도가 어긋난다
  const w = G.world(), step0 = w.step.bind(w); let odd = 0, n = 0;
  w.step = (...a) => { const L = C.cars.filter((c) => !c.off && !(c.hurt > 0) && !c.arc).map((c) => [c, { ...at(c) }, { ...c.b.linvel() }]); step0(...a); for (const [c, p, v] of L) { const q = at(c), d = Math.hypot(q.x - p.x, q.z - p.z), want = Math.hypot(v.x, v.z) / 60; if (c.off || c.hurt > 0) continue; n++; if (want > 0.05 && d < want * 0.7) odd++; } };
  run(20, () => hover(22, 100)); w.step = step0;
  ok(`차가 물리 걸음마다 제 속도만큼 감: ${n}걸음 가운데 덜 간 걸음 ${odd}`, n > 5000 && odd === 0);
}
if (on('turn')) {
  let turns = [0, 0], hurt = 0, offArc = 0, offLane = 0, still = 0, noBlink = 0, dimStop = 0, litGo = 0; const arc = new Map(), was = new Map(), stop = new Map(), go = new Map();
  run(100, () => {
    hover(22, 100);
    for (const c of C.cars) {
      if (c.off) { arc.delete(c); was.delete(c); continue; }
      const t = at(c);
      if (c.hurt > 0 && !(was.get(c) > 0)) hurt++; was.set(c, c.hurt);
      if (c.arc) offArc = Math.max(offArc, Math.abs(Math.hypot(t.x - c.arc.x, t.z - c.arc.z) - c.arc.r));
      else if (arc.get(c) && !(c.hurt > 0)) { turns[arc.get(c) > 0 ? 0 : 1]++; offLane = Math.max(offLane, Math.abs((c.axis ? t.z : t.x) - (c.lane - c.dir * 2.2 * (c.axis ? -1 : 1)))); }
      arc.set(c, c.arc?.k || 0);
      if ((c.arc?.k || c.plan?.k || 0) !== (c.blink || 0) && c.plan?.U != null && !(c.hurt > 0)) noBlink++;
      const s = c.now < 0.05 ? (stop.get(c) || 0) + T : 0; stop.set(c, s); still = Math.max(still, s);
      if (s > 1 && c.brake < 0.9 && !(c.hurt > 0)) dimStop++;
      const g = c.now > 8 && !c.brk ? (go.get(c) || 0) + T : 0; go.set(c, g); if (g > 0.4 && c.brake > 0.1) litGo++;
    }
  });
  ok(`100초 동안 우회전 ${turns[0]}번, 좌회전 ${turns[1]}번, 사고 ${hurt}건`, turns[0] > 12 && turns[1] > 6 && hurt === 0);
  ok(`호에서 벗어난 거리 최대 ${offArc.toFixed(2)}m, 다 돌았을 때 새 차로에서 ${offLane.toFixed(2)}m`, offArc < 0.4 && offLane < 0.5);
  ok(`가장 오래 선 차 ${still.toFixed(0)}초(신호 한 바퀴 14초)`, still < 24);
  ok(`돌 차는 방향지시등을 켬(어긋난 프레임 ${noBlink}), 선 차는 브레이크등이 켜짐(${dimStop}), 달리는 차는 꺼짐(${litGo})`, noBlink === 0 && dimStop === 0 && litGo === 0);
}
if (on('horn')) {
  // 차로에 선 영웅 앞에서 멈추고, 오래 막히면 경적을 울린다
  hover(22, 100); run(1); C.clearCars(S.p, 90); const c = call(kind(0), 19.8, 70, 1, 8); c.plan = { U: 110, k: 0, t: 0 };
  let near = 99, hp = S.hp, t = 0; for (; t < 8 && !(c.toot > 0); t += 0.5) run(0.5, () => { hover(19.8, 92, 0.98); near = Math.min(near, 92 - at(c).z - c.half[1]); });
  ok(`영웅 앞 ${near.toFixed(1)}m 에 멈춤, 체력 그대로, ${t.toFixed(1)}초 만에 경적 ${c.toot > 0 ? '울림' : '없음'}`, near > 0.8 && near < 4 && c.now < 0.1 && S.hp === hp && !(c.hurt > 0) && c.toot > 0 && t < 6 && c.brake > 0.9);
  let top = 0; run(3, () => { hover(22, 100); top = Math.max(top, c.now); }); ok(`비키면 다시 감 ${top.toFixed(1)}m/s`, top > 3 && !c.wait);
}
if (on('red')) {
  // 빨간불에 정지선에 선 차는 앞을 건너는 사람에게 경적을 울리지 않고, 초록불이 되어도 막혀 있으면 울린다. 신호는 맞은편 정지선에 놓은 차(b)가 서 있는지로 안다
  hover(22, 100); run(1); C.clearCars(S.p, 90); run(0.1);
  const a = call(kind(0), 19.8, 99.4, 1, 0), b = call(kind(0, 1), 24.2, 120.6, -1, 0), me = () => hover(19.8, 103.4, 0.98);
  let red = 0, early = 0, t = 0, toot = 0;
  for (; t < 40 && !(red > 1 && b.now > 1); t += T) { me(); G.frame(T); if (b.now < 0.05) { red += T; if (red > 0.5 && (a.wait > 0 || a.toot > 0)) early++; } else if (red <= 1) { red = 0; call(b, 24.2, 120.6, -1, 0); } }
  for (; toot < 6 && !(a.toot > 0); toot += T) { me(); G.frame(T); }
  ok(`빨간불 ${red.toFixed(0)}초 동안 건너는 사람에게 경적을 울리지 않음(어긴 프레임 ${early}), 초록불이 되고 ${toot.toFixed(1)}초 뒤에 울림`, red > 1 && early === 0 && a.toot > 0 && a.now < 0.1);
}
if (on('fight')) {
  // 차로에서 싸움이 나면(악당이 서 있거나 쓰러져 있으면) 멀찍이 서고 경적을 울리지 않는다. 치워지면 다시 간다
  hover(22, 100); run(1); C.clearCars(S.p, 90); run(0.1);
  const F = G.mods.foes, f = F.spawnFoe(0, 19.8, 96, 999), c = call(kind(0), 19.8, 66, 1, 8); c.plan = { U: 110, k: 0, t: 0 };
  let near = 99; run(9, () => { hover(22, 100); f.p.set(19.8, 0.12, 96); f.v.set(0, 0, 0); near = Math.min(near, 96 - at(c).z - c.half[1]); });
  const stop = c.now, toot = c.toot || 0; F.clearFoes(999); let top = 0; run(3, () => { hover(22, 100); top = Math.max(top, c.now); });
  ok(`악당 앞 ${near.toFixed(1)}m 에 멈춤(속도 ${stop.toFixed(1)}), 경적 ${toot ? '울림' : '없음'}, 치워지면 다시 감 ${top.toFixed(1)}m/s`, near > 4 && near < 9 && stop < 0.1 && !toot && top > 3);
}
if (on('wreck')) {
  // 차로를 막은 사고 차: 맞은편이 비었으면 비켜 지나간다
  hover(22, 100); run(1); C.clearCars(S.p, 90); run(0.1);
  const w = call(kind(0, 1), 19.8, 124, 1, 0), f = call(kind(0, 2), 19.8, 84, 1, 8); f.plan = { U: 110, k: 0, t: 0 };
  let side = 0, t = 0; for (; t < 45 && at(f).z < 136; t += 0.1) run(0.1, () => { hover(22, 100); w.hurt = 9; w.b.setLinvel({ x: 0, y: 0, z: 0 }, true); w.b.setAngvel({ x: 0, y: 0, z: 0 }, true); side = Math.max(side, at(f).x - 19.8); if (f.plan?.U === 154) f.plan.k = 0; });
  ok(`사고 차를 ${t.toFixed(0)}초 만에 비켜 지나감: 옆으로 ${side.toFixed(1)}m, 부딪히지 않음`, at(f).z >= 136 && side > 2 && !(f.hurt > 0)); w.hurt = 0;
  run(4, () => hover(22, 100)); ok(`지나간 뒤 제 차로로 돌아옴 ${(at(f).x - (f.axis ? at(f).x : f.lane - f.dir * 2.2)).toFixed(2)}m`, f.axis === 1 || Math.abs(at(f).x - (f.lane - f.dir * 2.2)) < 0.5);
}
if (on('roofturn')) {
  // 지붕에 탄 채로 차가 모퉁이를 돌아도 실려 간다(차가 돈 만큼 몸과 시점도 돈다)
  for (const k of [1, -1]) {
    hover(22, 100); run(1); C.clearCars(S.p, 90); run(0.1);
    const c = call(kind(0), 19.8, 84, 1, 7); c.plan = { U: 110, k, t: 0 };
    const t = at(c); S.p.set(t.x, t.y + 2.4 + 0.98, t.z); S.prev.copy(S.p); S.v.set(0, -2, 7); S.ground = false; S.air = 1; run(0.5);
    const rel = () => { const p = at(c), q = c.b.rotation(), y = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), x = S.p.x - p.x, z = S.p.z - p.z; return [x * Math.cos(y) - z * Math.sin(y), x * Math.sin(y) + z * Math.cos(y)]; };
    const a = rel(), yaw0 = S.yaw; let on = S.roof === c, arced = false, n = 0;
    for (; n < 1800 && !(arced && !c.arc); n++) { G.frame(T); arced ||= !!c.arc; on &&= S.roof === c; } // 빨간불이면 기다렸다가 돈다
    const b = rel(), slip = Math.hypot(a[0] - b[0], a[1] - b[1]), turn = Math.abs(S.yaw - yaw0);
    ok(`${k > 0 ? '우' : '좌'}회전하는 차 지붕에서 ${(n / 60).toFixed(0)}초 실려 감: 밀림 ${slip.toFixed(2)}m, 몸이 돈 각 ${(turn * 57.3).toFixed(0)}도`, on && arced && c.axis === 1 && slip < 0.3 && Math.abs(turn - Math.PI / 2) < 0.2);
    S.roof = null;
  }
}
if (on('cop')) {
  hover(22, 100); run(1); C.clearCars(S.p, 90); run(0.1);
  const p = call(kind(4), 19.8, 84, 1, 0), w = call(kind(0, 1), 24.2, 124, -1, 0); run(3, () => { hover(22, 100); p.hurt = 0; }); const calm = p.cop || 0;
  run(2.5, () => { hover(22, 100); w.hurt = 9; }); const lit = p.cop; w.hurt = 0; run(4, () => hover(22, 100));
  ok(`경찰차 경광등: 평소 ${calm.toFixed(2)}, 가까이에서 사고가 나면 ${lit.toFixed(2)}, 풀리면 ${p.cop.toFixed(2)}`, calm < 0.1 && lit > 0.8 && p.cop < 0.2);
}
if (on('cam')) {
  // 서 있는 화물차 바로 앞에 서서 뒤를 보면 카메라가 짐칸 속으로 들어가지 않는다
  hover(22, 100); run(1); C.clearCars(S.p, 90); run(0.1); const c = call(kind(5), 19.8, 60, 1, 0); S.swing = false;
  run(1.5, () => { hover(19.8, 60 + c.half[1] + 1.3, 0.98); c.hurt = 9; c.b.setLinvel({ x: 0, y: 0, z: 0 }, true); G.cam.yaw = S.yaw = 0; G.cam.pitch = 0; G.cam.fp = false; });
  const d = C.carCast({ x: 19.8, y: 2, z: 66 }, { x: 0, y: 0, z: -1 }, 20), z = G.camera.position.z - at(c).z;
  ok(`광선이 화물차 운전칸에 닿는 거리 ${d.toFixed(2)}m`, Math.abs(d - (6 - 1.85)) < 0.2);
  ok(`카메라가 운전칸 속으로 들어가지 않음: 운전칸 앞에서 ${(z - 1.85).toFixed(2)}m`, z > 1.85 + 0.2); c.hurt = 0; S.swing = true;
}
if (on('fast')) {
  // 빠르게 날 때 건물 모서리가 카메라와 몸 사이로 끼어들어도 화면이 한 번에 당겨지지 않는다
  let a = null, b = null, worst = 0, cuts = 0, was = 9; G.setChar(1); G.start(); S.swing = true; // 카르돈
  for (let i = 0; i < 900; i++) {
    S.p.set(18, 14, -300 + i * 0.75); S.prev.copy(S.p).z -= 0.375; S.v.set(0, 0, 45); S.ground = false; S.air = 1; S.fly = true; S.energy = 100; S.heat = S.hot = 0; G.cam.yaw = 1.45; G.cam.pitch = 0.1; G.cam.fp = false; G.frame(T);
    const r = G.camera.position.clone().sub(G.me.root.position), v = b ? r.clone().sub(b) : null, len = r.length();
    if (a && v && i > 30) worst = Math.max(worst, v.clone().sub(a).length());
    if (len < 4 && was >= 4) cuts++; was = len; a = v; b = r;
  }
  ok(`초속 45m 로 건물 옆을 지날 때 카메라가 한 프레임에 튀는 거리 최대 ${(worst * 100).toFixed(0)}cm (가려진 횟수 ${cuts})`, cuts > 3 && worst < 0.9); // 미리 당겨 두기 전에는 163cm
}
process.exit();
