// 효과음: 쓰는 이름이 묶음에 모두 있는지, 묶음에 안 쓰는 것이 없는지, 실제 동작마다 맞는 소리가 나는지, 거리와 방향, 동시에 나는 수
import fs from 'fs';
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
const raw = fs.readFileSync('assets/sound.bin'), n = raw.readUInt32LE(0), I = JSON.parse(raw.subarray(4, 4 + n)), body = raw.subarray(4 + n), H = new Map();
for (const k in I) for (const [o, l] of I[k].slice(2)) H.set(body.subarray(o, o + l).toString('latin1').slice(-300) + l, k);
/* 1. 이름 */
const src = fs.readdirSync('src').filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync('src/' + f, 'utf8')).join('\n'), used = new Set();
for (const m of src.matchAll(/\b(?:sfx|hum)\(((?:[^()']|'[^']*'|\([^()]*\))*)/g)) { const a = m[1].split(/,(?![^\[]*\])/)[0]; for (const q of a.matchAll(/'(\w+)'( \+ )?/g)) q[2] ? [0, 1, 2, 3, 4].forEach((i) => used.add(q[1] + i)) : used.add(q[1]); }
for (const m of src.matchAll(/(?:ELEM|FAR) = (\[.*\]);/g)) for (const q of m[1].matchAll(/'(\w+)'/g)) used.add(q[1]);
for (const m of src.matchAll(/const want = \{([\s\S]*?)\};/g)) for (const q of m[1].matchAll(/^ {4}(\w+):/gm)) if (I[q[1]]) used.add(q[1]);
const miss = [...used].filter((k) => !I[k]), idle = Object.keys(I).filter((k) => !used.has(k));
ok(`코드가 부르는 소리 ${used.size}가지가 모두 묶음에 있다 ${miss}`, used.size > 60 && !miss.length); ok(`묶음에 안 쓰는 소리가 없다 ${idle}`, !idle.length);
ok(`묶음 크기 ${(raw.length / 1e6).toFixed(2)}MB`, raw.length < 4.5e6); ok('합성음이 남아 있지 않다', !/createOscillator|\b(tone|noise)\(/.test(src.replace(/`[^`]*`/g, '')));
/* 2. 가짜 소리 장치로 실제 게임을 돌린다 */
const log = []; let now = 0, live = 0; const nodes = []; const P = () => ({ value: 1, setTargetAtTime(v) { this.value = v; } });
class Node { constructor(k) { this.k = k; this.gain = P(); this.pan = P(); this.frequency = P(); this.playbackRate = P(); for (const x of ['threshold', 'ratio', 'attack', 'release']) this[x] = P(); this.to = []; } connect(o) { this.to.push(o); return o; } disconnect() {} start() { log.push(this); live++; this.at = now; } }
globalThis.AudioContext = class { sampleRate = 8000; destination = new Node('out'); get currentTime() { return now; } resume() {} createGain() { return new Node('gain'); } createBiquadFilter() { return new Node('lp'); } createStereoPanner() { return new Node('pan'); } createConvolver() { return new Node('hall'); } createDynamicsCompressor() { return new Node('lim'); } createBufferSource() { return new Node('src'); } createBuffer(c, l) { const d = Array.from({ length: c }, () => new Float32Array(l)); return { getChannelData: (i) => d[i] }; }
  async decodeAudioData(b) { const k = H.get(Buffer.from(b).toString('latin1').slice(-300) + b.byteLength); if (!k) throw new Error('모르는 소리'); return { duration: 1, k }; } };
const { G, key } = await import('./env.mjs'); if (!process.env.HTML) globalThis.__ASSETS.sound = raw.toString('base64');
const S = G.S, M = G.mods, F = 1 / 60, V = S.p.constructor, tick = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => setImmediate(r)); };
M.audio.initAudio(); for (let i = 0; i < 400 && !(await tick(), M.audio.sfx('click'), await tick(), log.length); i++) now += 0.05; ok(`소리를 풀었다`, log.length === 1);
const chain = (s) => { const o = {}; const go = (q) => { for (const x of q.to || []) { o[x.k] ??= x; if (!['hall', 'lim', 'out'].includes(x.k)) go(x); } }; go(s); return o; };
const run = async (n, f) => { const a = log.length; for (let i = 0; i < n; i++) { f?.(i); S.hp = S.hpMax; now += F; G.frame(F); for (const s of log) if (s.onended && !s.ended && now - s.at > 1) (s.ended = 1, s.onended()); if (i % 4 === 0) await tick(); } await tick(); return new Set(log.slice(a).map((s) => s.buffer.k)); };
const has = (q, ...L) => L.filter((k) => !q.has(k)), t = (n, q, ...L) => { const m = has(q, ...L); ok(`${n}: ${[...q].join(' ')}${m.length ? '  (빠짐 ' + m + ')' : ''}`, !m.length); };
G.pause(true); G.setChar(0); G.start(); G.setSwing(true); M.foes.clearFoes(); const put = (x, y, z) => { S.p.set(x, y, z); S.prev.copy(S.p); S.v.set(0, 0, 0); S.ground = y < 1; S.air = S.ground ? 0 : 1; S.rope.on = S.rope2.on = false; }; put(22, 0.98, -300);
t('거리의 둘레 소리', await run(120), 'city', 'wind', 'traffic'); t('뛰고 내린다', await run(90, (i) => i === 1 && G.jump(0)), 'jump', 'land'); key('KeyW'); t('걷는다', await run(60), 'step'); key('KeyW', false);
for (const ci of [0, 2, 3, 4]) { G.setChar(ci); G.setSwing(true); put(0, 60, -200); S.v.set(0, 0, 20); G.cam.yaw = 0; let h = null; const q = await run(200, (i) => { if (!S.rope.on && i < 120) { S.p.y = Math.max(S.p.y, 50); G.grab(0); } if (i === 150) G.releaseAll?.(); }); t(`영웅 ${ci} 의 줄`, q, 'throw' + ci, 'hook' + ci); }
G.setChar(0); put(22, 0.98, -300); G.setSwing(false); const foe = M.foes.spawnFoe(2, 22, -298.3, 0); foe.st = 'guard'; await run(4); G.cam.yaw = 0; let q = new Set(); for (let i = 0; i < 6; i++) { M.combat.attack(); for (const k of await run(24, () => { foe.hp = 999; })) q.add(k); } t('주먹', q, 'swing', 'punch', 'acc0'); M.foes.clearFoes(); t('기술', await run(80, (i) => i === 20 && ((S.sk[0] = 0), M.combat.useSkill(0))), 'cast', 'fire'); M.foes.clearFoes();
G.setChar(1); G.setSwing(true); put(22, 20, -300); t('비행과 기관포', await run(60, (i) => i === 20 && ((S.trig = true), (S.energy = 100))), 'jet', 'gun'); S.trig = false; t('유도탄', await run(160, (i) => i === 1 && ((S.mcd = 0), M.flyer.volley())), 'missile', 'boom');
t('알림', await run(10, (i) => i === 1 && (M.events.note('new', { k: 'patrol', z: 0, lv: 1 }), M.events.levelUp())), 'alert', 'level');
/* 3. 거리, 방향, 동시에 나는 수 */
await run(60); const one = async (at, ...a) => { now += 1; const n0 = log.length; M.audio.sfx('horn', at, ...a); await tick(); const s = log.slice(n0).find((s) => s.buffer.k === 'horn'); return s && { g: chain(s).gain.gain.value, pan: chain(s).pan?.pan.value || 0, lp: chain(s).lp?.frequency.value }; }; G.cam.yaw = 0;
const w = (x, z) => new V(S.p.x + x, S.p.y, S.p.z + z), a = await one(w(0, 3)), b = await one(w(0, 40)), far = await one(w(0, 2000)), R = await one(w(-20, 0)), L = await one(w(20, 0));
ok(`멀수록 작고 먹먹하다 ${a.g.toFixed(3)} → ${b.g.toFixed(3)} (${b.lp | 0}Hz), 아주 멀면 없다`, a.g > b.g * 3 && b.lp < 9000 && !far); ok(`오른쪽은 오른쪽에서 ${R.pan.toFixed(2)}, 왼쪽은 ${L.pan.toFixed(2)}`, R.pan > 0.3 && L.pan < -0.3);
now += 1; const n1 = log.length; for (let i = 0; i < 80; i++) { now += 0.031; M.audio.sfx('punch'); } await tick(); ok(`한꺼번에 나는 소리는 막힌다 ${log.length - n1}`, log.length - n1 <= 32 && log.length - n1 > 10);
process.exit(process.exitCode);
