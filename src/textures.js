// 코드로 그리는 재질. 색, 요철(노멀), 거칠기를 한 번에 만든다. 외부 이미지 파일이 필요 없다
import * as THREE from 'three';
import { sin } from './core.js';
import { Q } from './view.js';

const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
const wrapTex = (c, srgb) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = Q.aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
let sd = 77;
const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
export function normalFrom(c, k = 2) {
  // 높이 그림 → 노멀맵
  const w = c.width,
    h = c.height,
    a = c.getContext('2d').getImageData(0, 0, w, h).data,
    o = canvas(w, h),
    g = o.getContext('2d'),
    im = g.createImageData(w, h),
    d = im.data,
    H = (x, y) => a[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const nx = (H(x - 1, y) - H(x + 1, y)) * k,
        ny = (H(x, y + 1) - H(x, y - 1)) * k,
        l = Math.hypot(nx, ny, 1),
        i = (y * w + x) * 4;
      d[i] = ((nx / l) * 0.5 + 0.5) * 255;
      d[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
      d[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  g.putImageData(im, 0, 0);
  return wrapTex(o, false);
}
// 색·높이·거칠기를 같은 좌표로 그리는 붓
function layers(n, m = n) {
  const z = Q.tex, // 그래픽 등급에 따른 해상도 배율. 그리는 좌표는 n 그대로
    C = canvas(n * z, n * z),
    Hc = canvas(m * z, m * z),
    Rc = canvas(m * z, m * z),
    c = C.getContext('2d'),
    h = Hc.getContext('2d'),
    r = Rc.getContext('2d'),
    k = m / n;
  for (const g of [c, h, r]) g.scale(z, z);
  const rect = (x, y, w, hh, col, ht, rough, metal = 0) => {
    if (col) {
      c.fillStyle = col;
      c.fillRect(x, y, w, hh);
    }
    if (ht != null) {
      h.fillStyle = `rgb(${ht},${ht},${ht})`;
      h.fillRect(x * k, y * k, w * k, hh * k);
    }
    if (rough != null) {
      r.fillStyle = `rgb(0,${rough},${metal})`;
      r.fillRect(x * k, y * k, w * k, hh * k);
    }
  };
  const speck = (cnt, lo, hi, s, al) => {
    for (let i = 0; i < cnt; i++) {
      const v = (lo + rnd() * (hi - lo)) | 0,
        x = rnd() * n,
        y = rnd() * n,
        q = rnd() * s + 1;
      c.fillStyle = `rgba(${v},${v},${v},${al})`;
      c.fillRect(x, y, q, q);
      h.fillStyle = `rgba(${v},${v},${v},${al * 0.6})`;
      h.fillRect(x * k, y * k, q * k, q * k);
    }
  };
  return { C, Hc, Rc, c, h, r, k, rect, speck, done: (b) => ({ map: wrapTex(C, true), normalMap: normalFrom(Hc, b), rm: wrapTex(Rc, false) }) };
}
/* 외벽 4종: 벽돌, 석재, 콘크리트, 유리. 창 한 칸 = 4m = 128px */
const LIT = ['#ffb45e', '#ffdf9e', '#ffcf86', '#ffe9c4', '#cfe2ff'];
function facade(kind) {
  const L = layers(1024),
    { c, rect } = L,
    E = canvas(512 * Q.tex, 512 * Q.tex),
    e = E.getContext('2d');
  e.scale(Q.tex, Q.tex);
  e.fillStyle = '#000';
  e.fillRect(0, 0, 512, 512);
  if (kind === 0) {
    rect(0, 0, 1024, 1024, '#c9bab0', 90, 235);
    for (let y = 0; y < 64; y++)
      for (let x = -1; x < 32; x++) {
        const v = (205 + rnd() * 50) | 0;
        const o = rnd() < 0.07 ? 0.72 : rnd() < 0.08 ? 1.08 : 1,
          X = x * 32 + (y & 1) * 16 + 1,
          Y = y * 16 + 1;
        rect(X, Y, 30, 14, `rgb(${Math.min(255, v * o) | 0},${(v * 0.9 * o) | 0},${(v * 0.84 * o) | 0})`, (150 + rnd() * 40) | 0, 205 + rnd() * 30);
        rect(X, Y, 30, 1.2, 'rgba(255,240,225,.28)');
        rect(X, Y + 12.8, 30, 1.2, 'rgba(40,20,20,.28)');
      }
  } else if (kind === 1) {
    rect(0, 0, 1024, 1024, '#cfc8be', 80, 220);
    for (let y = 0; y < 16; y++)
      for (let x = -1; x < 8; x++) {
        const v = (226 + rnd() * 26) | 0;
        rect(x * 128 + (y & 1) * 64 + 2, y * 64 + 2, 124, 60, `rgb(${v},${v - 5},${v - 14})`, 160 + rnd() * 24, 205);
        rect(x * 128 + (y & 1) * 64 + 2, y * 64 + 2, 124, 2, 'rgba(255,255,255,.4)');
        rect(x * 128 + (y & 1) * 64 + 2, y * 64 + 59, 124, 3, 'rgba(60,50,50,.3)');
      }
    L.speck(5000, 150, 255, 4, 0.13);
  } else if (kind === 2) {
    rect(0, 0, 1024, 1024, '#e4e2e0', 150, 225);
    L.speck(14000, 120, 255, 5, 0.1);
    for (let i = 0; i < 8; i++) {
      rect(0, i * 128 + 122, 1024, 5, '#a9a5a3', 60, 235);
      rect(i * 128 - 2, 0, 4, 1024, '#b7b3b1', 90, 235);
    }
    for (let i = 0; i < 40; i++) {
      const x = rnd() * 1024,
        y = ((rnd() * 8) | 0) * 128 + 104;
      c.fillStyle = 'rgba(70,60,70,.12)';
      c.fillRect(x, y, 3 + rnd() * 9, 50 + rnd() * 60);
    }
  } else rect(0, 0, 1024, 1024, '#c6ccd4', 170, 90, 170);
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 8; i++) {
      const X = i * 128,
        Y = j * 128,
        on = rnd() < 0.34,
        lit = LIT[(rnd() * LIT.length) | 0],
        gl = ['#2b3450', '#333d5c', '#27304a', '#3a4566'][(rnd() * 4) | 0];
      const pane = (x, y, w, h) => {
        rect(X + x, Y + y, w, h, gl, 40, 14, 60);
        const g = c.createLinearGradient(X + x, Y + y, X + x + w, Y + y + h);
        g.addColorStop(0, 'rgba(190,200,235,.38)');
        g.addColorStop(0.45, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(X + x, Y + y, w, h);
        const bl = rnd();
        if (bl < 0.28) {
          // 블라인드
          const hh = h * (0.2 + rnd() * 0.45),
            cc = rnd() < 0.5 ? '#d9d0c4' : '#9a95a2';
          rect(X + x, Y + y, w, hh, cc, 44, 190);
          for (let q = 2; q < hh; q += 3) rect(X + x, Y + y + q, w, 0.9, 'rgba(50,44,56,.5)');
        } else if (bl < 0.45) {
          // 커튼
          const cw = w * (0.16 + rnd() * 0.16),
            cc = ['#cfc3b4', '#a8685c', '#7f8ca0', '#d9d4cc'][(rnd() * 4) | 0];
          for (const X0 of [X + x, X + x + w - cw]) {
            rect(X0, Y + y, cw, h, cc, 44, 200);
            for (let q = 1.5; q < cw; q += 3) rect(X0 + q, Y + y, 1, h, 'rgba(40,30,40,.28)');
          }
        }
        // 창틀 그늘
        const sg = c.createLinearGradient(0, Y + y, 0, Y + y + 9);
        sg.addColorStop(0, 'rgba(8,8,18,.6)');
        sg.addColorStop(1, 'rgba(8,8,18,0)');
        c.fillStyle = sg;
        c.fillRect(X + x, Y + y, w, 9);
        rect(X + x, Y + y, 1.4, h, 'rgba(8,8,18,.4)');
        if (on) {
          e.fillStyle = lit;
          e.fillRect((X + x) / 2, (Y + y) / 2, w / 2, h / 2);
          e.fillStyle = 'rgba(0,0,0,.45)';
          if (rnd() < 0.5) e.fillRect((X + x + rnd() * w * 0.6) / 2, (Y + y + h * 0.45) / 2, w * 0.16, h * 0.28);
        }
      };
      if (kind === 0) {
        rect(X + 22, Y + 14, 84, 96, '#e9e2d8', 205, 190);
        rect(X + 28, Y + 24, 72, 80, '#8d8078', 70, 200);
        pane(X * 0 + 30, 26, 68, 36);
        pane(30, 66, 68, 36);
        rect(X + 16, Y + 104, 96, 9, '#efe8dd', 240, 190);
        rect(X + 62, Y + 26, 4, 76, '#efe9e0', 120, 180);
      } else if (kind === 1) {
        rect(X + 26, Y + 10, 76, 104, '#f2ece0', 225, 190);
        rect(X + 32, Y + 20, 64, 88, '#6d6560', 60, 200);
        pane(34, 22, 29, 40);
        pane(65, 22, 29, 40);
        pane(34, 66, 29, 40);
        pane(65, 66, 29, 40);
        rect(X + 20, Y + 6, 88, 9, '#f7f1e6', 250, 190);
        rect(X + 20, Y + 108, 88, 8, '#f7f1e6', 245, 190);
      } else if (kind === 2) {
        rect(X + 10, Y + 26, 108, 72, '#77727a', 60, 200);
        pane(13, 29, 48, 66);
        pane(65, 29, 50, 66);
        rect(X + 8, Y + 96, 112, 7, '#d8d4d0', 220, 200);
      } else {
        pane(3, 3, 122, 88);
        rect(X + 3, Y + 94, 122, 31, '#59627a', 90, 60, 120);
        rect(X + 63, Y, 2, 128, '#aeb6c2', 220, 80, 200);
      }
    }
  if (kind < 3)
    for (let i = 0; i < 90; i++) {
      const x = ((rnd() * 8) | 0) * 128 + 14 + rnd() * 100,
        y = ((rnd() * 8) | 0) * 128 + 116,
        l = 14 + rnd() * 60,
        g = c.createLinearGradient(0, y, 0, y + l);
      g.addColorStop(0, 'rgba(52,42,48,.3)');
      g.addColorStop(1, 'rgba(52,42,48,0)');
      c.fillStyle = g;
      c.fillRect(x, y, 1.5 + rnd() * 5, l);
    }
  return { ...L.done((kind === 0 ? 2.2 : 3) * (Q.tex < 1 ? 0.7 : 1)), em: wrapTex(E, true) };
}
export const facades = () => {
  sd = 77;
  return [0, 1, 2, 3].map(facade);
};
/* 아스팔트: 블록 하나(44m) 단위 */
export function road(PITCH) {
  const n = 2048,
    m = n / PITCH,
    L = layers(n, Q.tex > 1 ? 2048 : 1024),
    { c, rect } = L;
  rect(0, 0, n, n, '#4b4b4e', 128, 225);
  L.speck(Q.tex > 1 ? 170000 : 60000, 35, 130, Q.tex > 1 ? 1.1 : 3, 0.17);
  for (const q of [1.6, 3.4, 40.6, 42.4])
    for (const v of [0, 1]) {
      const g = v ? c.createLinearGradient((q - 0.5) * m, 0, (q + 0.5) * m, 0) : c.createLinearGradient(0, (q - 0.5) * m, 0, (q + 0.5) * m);
      g.addColorStop(0, 'rgba(24,22,30,0)');
      g.addColorStop(0.5, 'rgba(24,22,30,.26)');
      g.addColorStop(1, 'rgba(24,22,30,0)');
      c.fillStyle = g;
      v ? c.fillRect((q - 0.5) * m, 0, m, n) : c.fillRect(0, (q - 0.5) * m, n, m);
    }
  for (let i = 0; i < 34; i++) {
    const a = rnd() < 0.5,
      u = rnd() * 4.6 * m + (rnd() < 0.5 ? 0 : 39 * m),
      v = rnd() * n,
      x = a ? u : v,
      y = a ? v : u,
      q = 8 + rnd() * 26,
      g = c.createRadialGradient(x, y, 0, x, y, q);
    g.addColorStop(0, 'rgba(18,16,24,.5)');
    g.addColorStop(1, 'rgba(18,16,24,0)');
    c.fillStyle = g;
    c.fillRect(x - q, y - q, q * 2, q * 2);
  }
  for (let i = 0; i < 26; i++) {
    const v = (58 + rnd() * 26) | 0;
    c.fillStyle = `rgba(${v},${v},${v + 2},.5)`;
    const a = rnd() < 0.5,
      x = rnd() * 4 * m + (rnd() < 0.5 ? 0 : 39 * m),
      y = rnd() * n;
    a ? c.fillRect(x, y, 40 + rnd() * 90, 60 + rnd() * 160) : c.fillRect(y, x, 60 + rnd() * 160, 40 + rnd() * 90);
  }
  const line = (x, y, w, h, col = '#e6dfd2') => {
    rect(x * m, y * m, w * m, h * m, col, 140, 170);
  };
  for (let i = 9.5; i < 34.5; i += 4)
    for (const q of [0, 43.93]) {
      line(i, q, 2.2, 0.07, '#edbe5a');
      line(q, i, 0.07, 2.2, '#edbe5a');
    } // 중앙선
  for (const a of [5.9, 36.0])
    for (let i = 0; i < 5; i++)
      for (const b of [0, 39]) {
        line(b + i + 0.2, a, 0.55, 2.1);
        line(a, b + i + 0.2, 2.1, 0.55);
      } // 횡단보도
  for (const [x, y] of [
    [2.4, 14],
    [41.5, 27],
    [18, 41.6],
    [29, 2.2],
  ]) {
    c.fillStyle = '#35333f';
    c.beginPath();
    c.arc(x * m, y * m, 0.42 * m, 0, 7);
    c.fill();
    c.strokeStyle = '#6a6775';
    c.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(x * m, y * m, (0.1 + i * 0.1) * m, 0, 7);
      c.stroke();
    }
  }
  c.strokeStyle = 'rgba(28,26,36,.6)';
  for (let i = 0; i < 22; i++) {
    let x = rnd() * n,
      y = rnd() * n;
    c.lineWidth = 1 + rnd() * 2;
    c.beginPath();
    c.moveTo(x, y);
    for (let k = 0; k < 7; k++) c.lineTo((x += (rnd() - 0.5) * 70), (y += (rnd() - 0.5) * 70));
    c.stroke();
  }
  rect(5 * m, 5 * m, 34 * m, 34 * m, '#a09a96', 150, 215);
  return L.done(1.6);
}
/* 보도블록 4m */
export function paving() {
  const L = layers(512),
    { rect } = L;
  rect(0, 0, 512, 512, '#6f6a69', 70, 235);
  for (let y = 0; y < 8; y++)
    for (let x = -1; x < 4; x++) {
      const v = (138 + rnd() * 34) | 0;
      rect(x * 128 + (y & 1) * 64 + 2, y * 64 + 2, 124, 60, `rgb(${v},${v - 5},${v - 10})`, (165 + rnd() * 24) | 0, 205);
    }
  L.speck(9000, 80, 235, 2.4, 0.18);
  for (let i = 0; i < 26; i++) {
    L.c.fillStyle = `rgba(40,36,44,${0.15 + rnd() * 0.3})`;
    L.c.beginPath();
    L.c.arc(rnd() * 512, rnd() * 512, 1 + rnd() * 3.5, 0, 7);
    L.c.fill();
  }
  for (const [g, w, col] of [[L.c, 1.3, 'rgba(50,44,54,.7)'], [L.h, 1.8, 'rgba(20,20,20,.8)']]) {
    const keep = sd;
    g.strokeStyle = col;
    g.lineWidth = w;
    for (let i = 0; i < 7; i++) {
      let x = rnd() * 512,
        y = rnd() * 512;
      g.beginPath();
      g.moveTo(x, y);
      for (let q = 0; q < 6; q++) g.lineTo((x += (rnd() - 0.5) * 34), (y += (rnd() - 0.5) * 34));
      g.stroke();
    }
    sd = keep;
  }
  return L.done(2);
}
/* 주인공용 천과 금속 */
export function cloth() {
  const c = canvas(128, 128),
    g = c.getContext('2d');
  for (let y = 0; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const v = (((x + y) % 4 < 2 ? 175 : 95) + rnd() * 25) | 0;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x * 4, y * 4, 4, 4);
    }
  return normalFrom(c, 0.9);
}
export function metal() {
  const c = canvas(512, 512),
    g = c.getContext('2d');
  g.fillStyle = 'rgb(0,190,235)';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 240; i++) {
    const x = rnd() * 512,
      y = rnd() * 512,
      a = rnd() * 6.3,
      l = 8 + rnd() * 60;
    g.strokeStyle = `rgba(0,${rnd() < 0.5 ? 255 : 90},235,${0.15 + rnd() * 0.4})`;
    g.lineWidth = 0.6 + rnd() * 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + sin(a) * l);
    g.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 512,
      y = rnd() * 512,
      r = 15 + rnd() * 50,
      d = g.createRadialGradient(x, y, 0, x, y, r);
    d.addColorStop(0, 'rgba(0,255,150,.35)');
    d.addColorStop(1, 'rgba(0,255,150,0)');
    g.fillStyle = d;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return wrapTex(c, false);
}
/* 연기 덩어리 */
export function smoke() {
  const c = canvas(128, 128),
    g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.3,
      q = rnd() ** 0.6 * 36,
      x = 64 + Math.cos(a) * q,
      y = 64 + sin(a) * q,
      r = 9 + rnd() * 17,
      d = g.createRadialGradient(x, y, 0, x, y, r);
    d.addColorStop(0, 'rgba(255,255,255,.3)');
    d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, 128, 128);
  }
  return wrapTex(c, false);
}

/* 물결 */
export function waves() {
  const c = canvas(256, 256),
    g = c.getContext('2d'),
    im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const u = (x / 256) * Math.PI * 2,
        v = (y / 256) * Math.PI * 2,
        h = sin(u * 3 + sin(v * 2) * 1.6) + sin(v * 5 + sin(u * 3) * 1.3) * 0.6 + sin(u * 9 + v * 7) * 0.3 + sin(u * 4 - v * 11) * 0.25,
        k = (h / 4.3 + 0.5) * 255;
      im.data.set([k, k, k, 255], (y * 256 + x) * 4);
    }
  g.putImageData(im, 0, 0);
  return normalFrom(c, 7);
}
