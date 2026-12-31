// 벽과 길의 재질. 블렌더로 구운 그림(assets/mat, tools/mat 에서 만든다)을 쓰고, 읽지 못하면 코드로 그린 그림을 쓴다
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
    q = k / 255;
  for (let y = 0; y < h; y++) {
    const up = ((y + h - 1) % h) * w,
      dn = ((y + 1) % h) * w;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4,
        nx = (a[(y * w + (x ? x - 1 : w - 1)) * 4] - a[(y * w + (x < w - 1 ? x + 1 : 0)) * 4]) * q,
        ny = (a[(dn + x) * 4] - a[(up + x) * 4]) * q,
        l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
      d[i] = nx * l + 127.5;
      d[i + 1] = ny * l + 127.5;
      d[i + 2] = l + 127.5;
      d[i + 3] = 255;
    }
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
// 실금: 한 방향으로 나아가며 잘게 떨고, 끝으로 갈수록 가늘어지고, 이따금 갈라진다
function crack(gs, x, y, a, len, w, fork = 2) {
  const n = 14;
  for (let i = 0; i < n; i++) {
    const X = x + (Math.cos(a) * len) / n,
      Y = y + (sin(a) * len) / n;
    for (const g of gs) {
      g.lineWidth = w * (1 - i / n) + 0.25;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(X, Y);
      g.stroke();
    }
    if (fork && rnd() < 0.12) crack(gs, X, Y, a + (rnd() < 0.5 ? 0.8 : -0.8), len * 0.35, w * 0.6, --fork);
    [x, y] = [X, Y];
    a += (rnd() - 0.5) * 0.75;
  }
}
/* 구운 재질: c 색, n 요철, m 그늘(R)과 거칠기(G)와 때(B). 그림의 첫 줄이 아래쪽이라 뒤집지 않는다. 낮은 등급은 절반 크기로 줄여 올린다 */
export const baked = (name, keys = 'cnm') =>
  Promise.all(
    [...keys].map(async (k) => {
      const n = `mat/${name}_${k}`,
        e = globalThis.__ASSETS?.[n],
        b = e ? Uint8Array.from(atob(e), (q) => q.charCodeAt(0)) : await fetch(`assets/${n}.webp?v=${__VER}`).then((q) => (q.ok ? q.arrayBuffer() : Promise.reject(new Error(n + ' ' + q.status)))),
        o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
      let im = await createImageBitmap(new Blob([b], { type: 'image/webp' }), o);
      if (Q.tex < 2) {
        const big = im;
        im = await createImageBitmap(big, { ...o, resizeWidth: big.width >> 1, resizeHeight: big.height >> 1, resizeQuality: 'high' });
        big.close();
      }
      return Object.assign(wrapTex(im, k === 'c'), { flipY: false });
    }),
  );
/* 외벽 4종: 벽돌, 석재, 콘크리트, 유리. 창 한 칸 = 4m = 128px */
const LIT = ['#ffab52', '#e8944a', '#ffc678', '#d9ae7c', '#8fb9c9'];
function facade(kind) {
  const L = layers(1024),
    { c, rect } = L,
    E = canvas(512 * Q.tex, 512 * Q.tex),
    e = E.getContext('2d');
  e.scale(Q.tex, Q.tex);
  e.fillStyle = '#000';
  e.fillRect(0, 0, 512, 512);
  if (kind === 0) {
    // 벽돌 한 줄 12.5cm. 줄눈은 가는 선으로만 긋고 벽돌마다 밝기를 조금씩 달리한다
    rect(0, 0, 1024, 1024, '#d9c6ba', 165, 220);
    for (let y = 0; y < 256; y++) {
      const o = (y & 1) * 6.4;
      for (let x = -1; x < 80; x++) {
        const v = 0.66 + rnd() * 0.44 - (rnd() < 0.06 ? 0.22 : 0);
        c.fillStyle = `rgb(${(232 * v) | 0},${(206 * v) | 0},${(190 * v) | 0})`;
        c.fillRect(x * 12.8 + o, y * 4, 12.8, 4);
        rect(x * 12.8 + o, y * 4, 0.8, 4, 'rgba(60,48,44,.55)', 80);
      }
      rect(0, y * 4, 1024, 0.9, 'rgba(60,48,44,.6)', 80);
    }
    L.speck(2600, 20, 120, 9, 0.07); // 그을음
  } else if (kind === 1) {
    rect(0, 0, 1024, 1024, '#cfc8be', 80, 220);
    for (let y = 0; y < 32; y++)
      for (let x = -1; x < 16; x++) {
        const v = (198 + rnd() * 50) | 0,
          X = x * 64 + (y & 1) * 32 + 1;
        rect(X, y * 32 + 1, 62.6, 30.6, `rgb(${v},${v - 5},${v - 14})`, 160 + rnd() * 24, 205);
        rect(X, y * 32 + 1, 62.6, 1.2, 'rgba(255,255,255,.3)');
        rect(X, y * 32 + 29.6, 62.6, 1.8, 'rgba(50,44,44,.35)');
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
        on = rnd() < 0.23,
        dimly = 0.22 + rnd() ** 2 * 0.78, // 방마다 밝기가 다르다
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
          e.globalAlpha = dimly;
          e.fillRect((X + x) / 2, (Y + y) / 2, w / 2, h / 2);
          e.globalAlpha = 1;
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
    for (let i = 0; i < 170; i++) {
      const x = ((rnd() * 8) | 0) * 128 + 14 + rnd() * 100,
        y = ((rnd() * 8) | 0) * 128 + 116,
        l = 20 + rnd() * 95,
        g = c.createLinearGradient(0, y, 0, y + l);
      g.addColorStop(0, 'rgba(26,22,24,.42)');
      g.addColorStop(1, 'rgba(26,22,24,0)');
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
  rect(0, 0, n, n, '#363637', 128, 225);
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
  const line = (x, y, w, h, col = '#a19c90') => {
    rect(x * m, y * m, w * m, h * m, col, 140, 170);
  };
  for (let i = 9.5; i < 34.5; i += 4)
    for (const q of [0, 43.93]) {
      line(i, q, 2.2, 0.07, '#9c7a38');
      line(q, i, 0.07, 2.2, '#9c7a38');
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
    // 맨홀: 테두리 틈과 무늬가 돋은 쇠뚜껑. 높이 그림에도 같이 그려 빛을 받게 한다
    const h = L.h,
      disk = (r, col, ht) => {
        for (const [g, f, k] of [[c, col, 1], [h, `rgb(${ht},${ht},${ht})`, L.k]]) {
          g.fillStyle = f;
          g.beginPath();
          g.arc(x * m * k, y * m * k, r * m * k, 0, 7);
          g.fill();
        }
      };
    disk(0.47, '#5b5a5e', 140);
    disk(0.4, '#1f1e23', 40);
    disk(0.375, '#46464b', 120);
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++)
        if (i * i + j * j < 11) rect((x + i * 0.095) * m - 1.4, (y + j * 0.095) * m - 1.4, 2.8, 2.8, '#62626a', 190);
  }
  c.strokeStyle = 'rgba(30,28,36,.55)';
  L.h.strokeStyle = 'rgba(60,60,60,.6)';
  for (let i = 0; i < 14; i++) crack([c], rnd() * n, rnd() * n, rnd() * 6.3, 70 + rnd() * 130, 1.3);
  rect(5 * m, 5 * m, 34 * m, 34 * m, '#67635f', 150, 215);
  return L.done(1.6);
}
/* 보도블록 4m */
export function paving() {
  const L = layers(512),
    { rect } = L;
  rect(0, 0, 512, 512, '#403d3c', 70, 235);
  for (let y = 0; y < 8; y++)
    for (let x = -1; x < 4; x++) {
      const v = (88 + rnd() * 34) | 0;
      rect(x * 128 + (y & 1) * 64 + 2, y * 64 + 2, 124, 60, `rgb(${v},${v - 5},${v - 10})`, (165 + rnd() * 24) | 0, 205);
    }
  L.speck(9000, 80, 235, 2.4, 0.18);
  for (let i = 0; i < 26; i++) {
    L.c.fillStyle = `rgba(40,36,44,${0.15 + rnd() * 0.3})`;
    L.c.beginPath();
    L.c.arc(rnd() * 512, rnd() * 512, 1 + rnd() * 3.5, 0, 7);
    L.c.fill();
  }
  // 모서리가 조금 깨진 판돌과 가는 실금
  for (let i = 0; i < 9; i++) {
    const x = ((rnd() * 4) | 0) * 128 + (rnd() < 0.5 ? 6 : 120),
      y = ((rnd() * 8) | 0) * 64 + (rnd() < 0.5 ? 5 : 59);
    rect(x - 3, y - 2, 3 + rnd() * 5, 2 + rnd() * 3, '#77716f', 90);
  }
  L.c.strokeStyle = 'rgba(58,52,58,.5)';
  L.h.strokeStyle = 'rgba(70,70,70,.6)';
  for (let i = 0; i < 3; i++) crack([L.c, L.h], rnd() * 512, rnd() * 512, rnd() * 6.3, 50 + rnd() * 50, 0.8, 1);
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
