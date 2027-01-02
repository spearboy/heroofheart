// 효과음. 녹음을 다듬어 assets/sound.bin 하나로 묶어 둔 것(tools/sound/pack.py)을 풀어 쓴다
import { G, S, cam, clamp, cos, sin } from './core.js';
const { random } = Math;
let ac, out, hall, bin, idx,
  vol = 1;
const last = {}, // 이름마다 마지막으로 낸 때와 변주
  bufs = {},
  hums = {};
let voices = 0;
try {
  const v = parseFloat(localStorage.neonVol);
  if (v >= 0 && v <= 1) vol = v;
} catch {}
// 전체 소리 크기 0~1. 값을 주면 바꾸고 저장한다
export function volume(v) {
  if (v === undefined) return vol;
  vol = v;
  if (out) out.gain.value = v * v;
  try {
    localStorage.neonVol = v;
  } catch {}
}
export function initAudio() {
  if (ac) {
    ac.resume();
    return;
  }
  try {
    ac = new AudioContext();
    out = ac.createGain();
    out.gain.value = vol * vol;
    // 여러 소리가 겹쳐도 찢어지지 않게 마지막에 한 번 눌러 준다
    const lim = ac.createDynamicsCompressor();
    lim.threshold.value = -10;
    lim.ratio.value = 8;
    lim.attack.value = 0.002;
    lim.release.value = 0.18;
    out.connect(lim).connect(ac.destination);
    // 건물 사이에서 되돌아오는 울림
    const n = (ac.sampleRate * 1.7) | 0,
      ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        lp += (random() * 2 - 1 - lp) * (0.5 - 0.42 * t); // 늦게 오는 울림일수록 먹먹하다
        d[i] = i < ac.sampleRate * 0.02 ? 0 : lp * (1 - t) ** 3;
      }
    }
    hall = ac.createConvolver();
    hall.buffer = ir;
    hall.connect(out);
    load();
  } catch {
    ac = null;
  }
}
async function load() {
  try {
    const a = globalThis.__ASSETS?.sound;
    let b;
    if (a) b = Uint8Array.from(atob(a), (c) => c.charCodeAt(0)).buffer;
    else {
      const r = await fetch(`assets/sound.bin?v=${__VER}`);
      if (!r.ok) throw r.status;
      b = await r.arrayBuffer();
    }
    const n = new DataView(b).getUint32(0, true);
    bin = b.slice(4 + n);
    const q = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
    for (const k in q) for (let i = 2; i < q[k].length; i++) if (q[k][i][1] < 16000) await wave(q[k][i]); // 짧은 소리는 미리 풀어 둔다. 긴 것은 처음 쓸 때 푼다
    idx = q;
  } catch (e) {
    console.warn('소리를 읽지 못했습니다', e);
  }
}
export const ELEM = ['fire', 'shell', 'gust', 'zap', 'star']; // 영웅마다 기술에 섞이는 소리
const wave = ([o, l]) => (bufs[o] ??= ac.decodeAudioData(bin.slice(o, o + l)).then((b) => (bufs[o] = b)));

const WET = { boom: 0.5, bigboom: 0.6, cannon: 0.6, thunder: 0.5, gun: 0.22, gunfar: 0.5, collapse: 0.5, twohorn: 0.8, foghorn: 0.8, siren: 0.7, roar: 0.6, slam: 0.4, stomp: 0.35, clear: 0.5, horn: 0.4, toot: 0.4, crash: 0.4, door: 0.6, chain: 0.3, arc: 0.3, breaker: 0.4, finish: 0.35, cheer: 0.3, ovation: 0.3, ooh: 0.3, gasp: 0.3, scream: 0.35, hover: 0, click: 0 };
// name 소리를 낸다. at: 나는 자리(없으면 귀 옆), v: 세기, r: 빠르기
export function sfx(name, at, v = 1, r = 1) {
  if (!idx) return;
  const q = idx[name],
    now = ac.currentTime,
    p = (last[name] ??= { t: -1, i: 0 });
  if (!q || now - p.t < 0.03 || voices > 30) return;
  let g = v * 10 ** (q[0] / 20),
    d = 0,
    pan = 0;
  if (at) {
    const x = at.x - S.p.x,
      z = at.z - S.p.z;
    d = Math.hypot(x, at.y - S.p.y, z);
    g /= 1 + (d / 14) ** 1.6;
    pan = d > 1 ? clamp((-x * cos(cam.yaw) + z * sin(cam.yaw)) / d, -1, 1) * 0.7 * Math.min(1, d / 8) : 0;
  }
  if (g < 0.004) return;
  p.t = now;
  const n = q.length - 2;
  if (n > 1) p.i = (p.i + 1 + ((random() * (n - 1)) | 0)) % n; // 같은 변주를 이어 내지 않는다
  const w = q[2 + p.i],
    b = wave(w);
  if (b.then) b.then((b) => ac.currentTime - now < 0.25 && play(b, name, g, d, pan, r * (1 + (random() - 0.5) * 2 * q[1])));
  else play(b, name, g, d, pan, r * (1 + (random() - 0.5) * 2 * q[1]));
}
function play(b, name, g, d, pan, r) {
  const s = ac.createBufferSource(),
    a = ac.createGain();
  s.buffer = b;
  s.playbackRate.value = r;
  a.gain.value = g;
  let e = s;
  if (d > 12) {
    // 멀수록 높은 소리가 먼저 사라진다
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = clamp(16000 * Math.exp(-d / 55), 500, 16000);
    e = e.connect(f);
  }
  e = e.connect(a);
  if (pan) {
    const c = ac.createStereoPanner();
    c.pan.value = pan;
    e = e.connect(c);
  }
  e.connect(out);
  const wet = (WET[name] ?? 0.1) * (1 + Math.min(1.5, d / 40));
  if (wet) {
    const w = ac.createGain();
    w.gain.value = wet * 0.35;
    e.connect(w).connect(hall);
  }
  voices++;
  s.onended = () => (voices--, e.disconnect(), a.disconnect());
  s.start();
}
// 이어지는 소리: 매 프레임 세기 v 와 빠르기 r 을 알려 주면 부드럽게 따라간다
export function hum(name, v, r = 1) {
  if (!idx) return;
  let h = hums[name];
  if (!h) {
    if (v < 0.003) return;
    h = hums[name] = { v: -1, r: 0 };
    Promise.resolve(wave(idx[name][2])).then((b) => {
      h.s = ac.createBufferSource();
      h.s.buffer = b;
      h.s.loop = true;
      h.g = ac.createGain();
      h.g.gain.value = 0;
      h.s.connect(h.g).connect(out);
      h.s.start(0, random() * b.duration);
    });
  }
  if (!h.g || (Math.abs(v - h.v) < 0.004 && Math.abs(r - h.r) < 0.01)) return;
  h.g.gain.setTargetAtTime((h.v = v), ac.currentTime, 0.12);
  h.s.playbackRate.setTargetAtTime((h.r = r), ac.currentTime, 0.12);
}
