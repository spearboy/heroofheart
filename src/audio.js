export let ac, wind, rainS;
let out,
  vol = 1;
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
    out.connect(ac.destination);
    const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = ac.createBufferSource(),
      f = ac.createBiquadFilter();
    wind = ac.createGain();
    wind.gain.value = 0;
    n.buffer = b;
    n.loop = true;
    f.type = 'bandpass';
    f.frequency.value = 500;
    f.Q.value = 0.6;
    n.connect(f).connect(wind).connect(out);
    const h = ac.createBiquadFilter();
    h.type = 'highpass';
    h.frequency.value = 1800;
    rainS = ac.createGain();
    rainS.gain.value = 0;
    n.connect(h).connect(rainS).connect(out);
    n.start();
  } catch {
    ac = null;
  }
}
export function tone(f0, f1, t, type = 'sine', vol = 0.12) {
  if (!ac) return;
  const o = ac.createOscillator(),
    g = ac.createGain(),
    n = ac.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(f0, n);
  o.frequency.exponentialRampToValueAtTime(f1, n + t);
  g.gain.setValueAtTime(vol, n);
  g.gain.exponentialRampToValueAtTime(0.001, n + t);
  o.connect(g).connect(out);
  o.start();
  o.stop(n + t);
}
export function noise(t, f, vol) {
  if (!ac) return;
  const b = ac.createBuffer(1, (ac.sampleRate * t) | 0, ac.sampleRate),
    d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const n = ac.createBufferSource(),
    q = ac.createBiquadFilter(),
    g = ac.createGain();
  n.buffer = b;
  q.type = 'lowpass';
  q.frequency.value = f;
  g.gain.value = vol;
  n.connect(q).connect(g).connect(out);
  n.start();
}
