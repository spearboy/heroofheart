// 진짜 방 만들기와 들어가기 코드를 세 프로세스에서 돌린다. 신호 서버와 회선은 부모가 흉내 낸다(한 방향 35ms, 흔들림 20ms).
// 숨은 창, 두 번째 통로, 5명까지의 레이드 참가, 끊김 뒤 재접속, 방장이 나갔을 때 이어받기를 확인
import { fork } from 'child_process'; import { fileURLToPath } from 'url';
const ME = fileURLToPath(import.meta.url), role = process.argv[2], wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (!role) {
  const ps = ['host', 'one', 'two'].map((r) => fork(ME, [r])), ids = new Map(), links = new Map(); let n = 0, code = '', bytes = [0, 0, 0], t0 = Date.now();
  const late = (f) => setTimeout(f, 35 + Math.random() * 20), kill = setTimeout(() => { console.log('실패 시간 초과'); ps.forEach((p) => p.kill()); process.exit(1); }, 150000), say = (o, k, ...a) => o?.connected && o.send([k, ...a]);
  ps.forEach((p, i) => {
    p.on('message', ([k, ...a]) => {
      if (k === 'reg') { const [ref, id] = a, name = id || 'g' + ++n; if (ids.get(name)?.connected) return late(() => say(p, 'err', ref, 'unavailable-id')); ids.set(name, p); p.names = [...(p.names || []), name]; late(() => say(p, 'reg', ref, name)); }
      if (k === 'con') { const [ref, from, to, link, label] = a, q = ids.get(to); if (!q?.connected) return late(() => say(p, 'err', ref, 'peer-unavailable')); links.set(link, [p, q]); late(() => { say(q, 'in', to, from, link, label); late(() => { say(q, 'open', link); say(p, 'open', link); }); }); }
      if (k === 'dat') { const [link, m] = a, L = links.get(link); if (L) { bytes[i] += JSON.stringify(m).length; const o = L[0] === p ? L[1] : L[0]; late(() => say(o, 'dat', link, m)); } }
      if (k === 'cls') { const L = links.get(a[0]); links.delete(a[0]); if (L) late(() => L.forEach((o) => say(o, 'cls', a[0]))); }
      if (k === 'des') ids.delete(a[0]);
      if (k === 'all') ps.forEach((o) => o !== p && say(o, 'cue', ...a));
      if (k === 'rate') { const s = (Date.now() - t0) / 1000; console.log('  초당 보낸 양(KB): ' + bytes.map((b) => (b / 1024 / s).toFixed(1)).join(', ')); }
      if (k === 'bad') setTimeout(() => { ps.forEach((o) => o.kill()); process.exit(1); }, 4000); // 앞 단계가 틀리면 뒤는 의미가 없다
      if (k === 't0') { t0 = Date.now(); bytes = [0, 0, 0]; }
    });
    p.on('exit', (c) => { if (c) process.exitCode = 1; for (const [l, L] of links) if (L.includes(p)) { links.delete(l); late(() => L.forEach((o) => say(o, 'cls', l))); } if (ps.every((o) => o.exitCode !== null)) clearTimeout(kill); });
  });
} else {
  const on = () => { const h = {}; return { on(k, f) { (h[k] ??= []).push(f); }, emit(k, ...a) { (h[k] || []).forEach((f) => f(...a)); } }; }, peers = new Map(), conns = new Map(), cues = [], tell = (...a) => process.connected && process.send(a); let refs = 0;
  const conn = (id, peer, label) => { const c = Object.assign(on(), { id, peer, label, open: false, send: (m) => c.open && tell('dat', id, m), close() { if (c.open) tell('cls', id); } }); conns.set(id, c); return c; };
  class Peer { constructor(id) { Object.assign(this, on(), { ref: process.pid + '-' + ++refs, dead: false }); peers.set(this.ref, this); tell('reg', this.ref, id); } connect(to, o = {}) { const l = this.ref + '/' + ++refs, c = conn(l, to, o.label || l); tell('con', this.ref, this.id, to, l, c.label); return c; } reconnect() {} get destroyed() { return this.dead; } destroy() { this.dead = true; if (this.id) tell('des', this.id); for (const c of conns.values()) if (c.mine === this || c.id.startsWith(this.ref + '/')) c.close(); peers.delete(this.ref); } }
  process.on('message', ([k, ...a]) => {
    const p = peers.get(a[0]), c = conns.get(a[0]);
    if (k === 'reg' && p) { p.id = a[1]; p.emit('open', a[1]); }
    if (k === 'err') p?.emit('error', { type: a[1] });
    if (k === 'in') { const q = [...peers.values()].find((x) => x.id === a[0]); if (q) { const d = conn(a[2], a[1], a[3]); d.mine = q; q.emit('connection', d); } }
    if (k === 'open' && c) { c.open = true; c.emit('open'); }
    if (k === 'dat') c?.open && c.emit('data', a[1]);
    if (k === 'cls' && c) { conns.delete(a[0]); if (c.open) { c.open = false; c.emit('close'); } }
    if (k === 'cue') cues.push(a);
  });
  globalThis.Worker = class { constructor() { setInterval(() => this.onmessage?.({}), 50); } };
  const { G, H } = await import('./env.mjs'), { S, net } = G, { raid: R, netMod: M, time, tag, foes: F } = G.mods; G.pause(true); process.on('uncaughtException', (e) => { console.log('실패 예외', role, e.stack); process.exit(1); });
  document.head.append = (e) => { globalThis.Peer = Peer; setTimeout(() => e.onload?.(), 5); };
  let hidden = false, off = false; document.hidden = false; G.shake = 0;
  let last = performance.now(); setInterval(() => { const n = performance.now(), dt = Math.min((n - last) / 1000, 0.05); last = n; if (!hidden && !off) { const w = net.now; G.frame(dt); net.now = n / 1000; } }, 16);
  const ok = (n, c, d = '') => { console.log(c ? '통과' : '실패', `[${role}]`, n, d); if (!c) { process.exitCode = 1; tell('bad'); } }, till = async (f, ms = 9000) => { for (const e = Date.now() + ms; Date.now() < e; await wait(25)) if (f()) return true; return false; }, cue = async (k, ms = 40000) => { let g; await till(() => (g = cues.find((c) => c[0] === k)), ms); return g?.[1]; };
  const others = () => net.players.size;
  if (role === 'host') {
    G.mods.stats.create('multi', 0, 0); G.mods.stats.pick('multi', 0); M.host(); if (!(await till(() => net.live, 4000))) { console.log(globalThis.Peer?.name, net.peer, document.getElementById('back').hidden, JSON.stringify(G.mods.stats.slots('multi')).slice(0, 200), ['desc','stat','say','roomstat'].map((k) => document.getElementById(k).textContent)); ok('방 만들기'); process.exit(1); } ok('방 만들기', net.host && net.code.length === 6); tell('all', 'code', net.code);
    ok('두 사람이 들어옴', await till(() => others() === 2)); ok('빠른 통로가 사람 수로 세어지지 않음', await till(() => net.fast.size === 2) && net.conns.size === 2);
    await wait(2500); tell('all', 'ping'); await wait(1500);
    // 창을 숨긴다: 화면 갱신은 멈추고 일꾼 시계만 돈다
    hidden = document.hidden = true; G.pause(false); H.visibilitychange.forEach((f) => f({})); const t = time.T.h; tell('all', 'hid'); await wait(3500); ok('숨은 창에서도 시간이 흐름', time.T.h > t); hidden = document.hidden = false; G.pause(true); tell('t0'); tell('all', 'raid');
    ok('참가자가 연 레이드에 모두 참가해 싸움이 시작됨', await till(() => R.RAID.st === 'fight' && R.RAID.who.size === 2, 30000)); R.ask('join'); await wait(600); ok('방장도 도중에 참가', R.mine() && S.p.distanceTo(R.B.p) < 60);
    const h = R.B.hp; await cue('hit'); ok('참가자의 공격이 빌런 체력에 반영', await till(() => R.B.hp < h)); tell('all', 'pos', [R.B.p.x, R.B.p.z, R.B.hp / R.B.max]); await wait(1500); tell('rate');
    const Gm = R.gimmick; if (!Gm.M.s) Gm.startGim(); G.frame(1 / 60); tell('all', 'gim', [Gm.M.n, Gm.board().reduce((a, r) => a + r.d, 0)]); await wait(1200);
    tell('all', 'fall'); ok('참가자들이 쓰러진 횟수가 합쳐짐', await till(() => R.RAID.falls === 2, 4000), R.RAID.falls); await wait(600); tell('all', 'fell');
    R.takeHit(1e9); await wait(1500); tell('all', 'won', Gm.board().reduce((a, r) => a + r.d, 0)); ok('레이드 정리(처치 연출이 끝난 뒤)', await till(() => R.RAID.st === 'off', 30000));
    await cue('back', 15000); tell('all', 'die'); await wait(700); ok('끝까지 두 사람이 남아 있음', others() === 2); process.exit();
  }
  const code = await cue('code', 12000), me = role === 'one' ? 1 : 2; if (me === 2) await wait(900); G.mods.stats.create('multi', 0, me); G.mods.stats.pick('multi', 0); document.getElementById('code').value = code; M.join();
  ok('방에 들어감', (await till(() => net.live)) && net.id === me && !net.host, `번호 ${net.id}`); ok('서로 보임', await till(() => others() === 2)); ok('빠른 통로 열림', await till(() => net.fastUp?.open));
  await cue('ping'); ok('지연 표시', await till(() => net.ping > 60 && net.ping < 220), net.ping + 'ms');
  await cue('hid'); await wait(600); let n = 0, w0 = net.wts; const s0 = net.players.get(0).ts; await wait(2000); ok('방장 창이 숨어도 소식이 옴', net.wts - w0 > 1200 && net.players.get(0).ts - s0 > 1.2, `${(net.wts - w0).toFixed(0)}ms`);
  await cue('raid'); S.hpMax = S.hp = 1e6; const won = G.mods.stats.me().won[2], core = G.mods.stats.me().mat[8];
  if (me === 1) { R.ask('open', 2); await till(() => R.RAID.st === 'lobby'); ok('모집 창', R.lobbyText('J').includes('1/5')); await till(() => R.RAID.who.has(2)); await wait(200); R.ask('go'); }
  else { ok('모집 알림이 옴', await till(() => R.RAID.st === 'lobby')); R.raidKey(); }
  ok('등장 연출이 함께 시작', await till(() => R.RAID.st === 'intro') && (await till(() => R.B.in && S.p.distanceTo(R.RAID.p) < 40, 1500)));
  const T = G.mods.tale; ok('사람의 몸으로 마주 서는 장면이 이 화면에도 나옴', await till(() => T.peek()?.acts && T.peek().say > 0 && R.RAID.t < 0), `${R.RAID.t.toFixed(1)}초, 전체 ${R.RAID.h}초`);
  if (me === 1) { await wait(800); tell('all', 'clk', [Date.now(), R.RAID.t]); } else { const [d, t] = await cue('clk'), gap = R.RAID.t - t - (Date.now() - d) / 1000; ok('대면의 시계가 두 화면에서 같음', Math.abs(gap) < 0.4, `${gap.toFixed(2)}초 차이`); }
  ok('싸움 시작', (await till(() => R.RAID.st === 'fight', 30000)) && !T.peek()); setInterval(() => (S.hp = 1e6), 50); const t0 = Date.now(); ok('빌런의 공격 예고가 이 화면에도 나옴', await till(() => R.B.seq > 0, 16000), `싸움이 시작되고 ${((Date.now() - t0) / 1000).toFixed(1)}초`);
  await wait(1500); if (me === 1) { const b = R.B.p; for (let i = 0; i < 6; i++) F.strike({ x: b.x + R.B.rad + 1, y: 1, z: b.z }, { x: -1, y: 0, z: 0 }, 2, 7, 60, {}); tell('all', 'hit'); } const pos = await cue('pos'); await wait(150); ok('빌런 위치와 체력이 같음', Math.hypot(R.B.p.x - pos[0], R.B.p.z - pos[1]) < 14 && Math.abs(R.B.hp / R.B.max - pos[2]) < 0.03, Math.hypot(R.B.p.x - pos[0], R.B.p.z - pos[1]).toFixed(1) + 'm');
  const gm = await cue('gim'), Gm = R.gimmick; ok('기믹과 딜량이 이 화면에도 같음', await till(() => Gm.M.n === gm[0] && Gm.M.s > 0 && Gm.M.p.length > 0 && Math.abs(Gm.board().reduce((a, r) => a + r.d, 0) - gm[1]) < 3, 3000) && Gm.board()[0].id === 1 && Gm.board()[0].d > 0 && Gm.board().length === 3, `${Gm.M.n}/${gm[0]} ${Gm.board().map((r) => `${r.name} ${r.d}`).join(', ')}`);
  await cue('fall'); S.iv = S.gasp = S.down = 0; S.hp = 50; G.mods.combat.hurt(1e6, R.B.p); await cue('fell'); ok('남은 기회가 모두에게 같음', R.RAID.falls === 2 && R.RAID.st === 'fight', R.RAID.falls);
  const dealt = await cue('won'); ok('마지막 딜량까지 방장과 같음', Math.abs(Gm.board().reduce((a, r) => a + r.d, 0) - dealt) < 3, dealt.toFixed(0)); ok('보상은 각자 한 번(재료는 처치 연출이 끝나 화면이 돌아올 때)', G.mods.stats.me().won[2] === won + 1 && (await till(() => G.mods.stats.me().mat[8] > core, 30000)));
  await wait(500); if (me === 2) { net.up.close(); ok('내 연결만 끊기면 다시 이어짐', await till(() => net.again, 3000) && (await till(() => net.live && !net.host && others() === 2, 12000))); tell('all', 'back'); } else ok('끊긴 사람이 돌아온 것이 보임', await cue('back', 25000).then(() => till(() => others() === 2, 5000)));
  await cue('die'); ok('방장이 사라진 것을 앎', await till(() => net.again, 12000)); const t1 = Date.now(); ok(me === 1 ? '번호가 앞선 사람이 같은 코드로 이어받음' : '새 방장의 방에 다시 들어감', await till(() => net.live && others() === 1, 20000) && net.host === (me === 1) && net.code === code, `${((Date.now() - t1) / 1000).toFixed(1)}초`);
  await wait(2500); ok('이어받은 뒤에도 서로 움직임이 보임', others() === 1 && [...net.players.values()][0].age < 0.5 && S.mode === 'play'); await wait(1000); process.exit(); // 상대가 아직 확인 중일 수 있다
}
