"""머리카락: 두피에서 자라는 카드 다발과 투명 결 그림"""
import numpy as np
from kit import *
from PIL import Image, ImageDraw

def texture(path, col, n=4, size=512):
    """세로로 흐르는 가닥 다발 n 가지"""
    rng = np.random.default_rng(3); S = size * 2; A = Image.new('L', (S, S), 0); L = Image.new('L', (S, S), 90); da, dl = ImageDraw.Draw(A), ImageDraw.Draw(L); w = S / n
    for k in range(n):
        for i in range(150):
            x0 = rng.normal(0, .19); x1 = x0 * rng.uniform(.25, .95) + rng.normal(0, .05); e = rng.uniform(.62, 1.0) if abs(x0) < .3 else rng.uniform(.35, .8); t = np.linspace(0, e, 26); x = (k + .5 + (x0 + (x1 - x0) * t ** 1.4 + .02 * np.sin(t * 7 + i)) * .92) * w; x = np.clip(x, k * w + 6, (k + 1) * w - 6); v = int(rng.uniform(45, 235))
            for j in range(25): wd = max(1, int((1 - t[j] / e * .8) * 6)); p = [x[j], t[j] * S, x[j + 1], t[j + 1] * S]; da.line(p, 255, wd); dl.line(p, v, wd)
    A = A.resize((size, size), Image.LANCZOS); L = np.asarray(L.resize((size, size), Image.LANCZOS), float) / 255; c = np.asarray(col) * (0.55 + 2.0 * L[..., None]) + .012 * L[..., None] ** 3; c = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
    Image.fromarray(np.dstack([(clamp(c) * 255).astype(np.uint8), np.asarray(A)])).save(path); return path

def card(root, d0, d1, length, width, side, var, seg=6, curl=0.):
    t = np.linspace(0, 1, seg + 1); P = [np.array(root, float)]
    for a in t[1:]: d = unit(lerp(d0, d1, a ** .8)); P.append(P[-1] + d * length / seg)
    P = np.array(P); T = unit(np.gradient(P, axis=0)); S = unit(side - np.sum(side * T, -1, keepdims=True) * T); N = np.cross(S, T); w = width * (1 - .55 * t ** 2)[:, None] / 2; mid = P + N * (.16 * w)
    V = np.stack([P - S * w, mid, P + S * w], 1).reshape(-1, 3); nn = np.stack([unit(N - S * .5), N, unit(N + S * .5)], 1).reshape(-1, 3); uv = np.stack([np.tile([(var + .02) / 4, (var + .5) / 4, (var + .98) / 4], seg + 1), np.repeat(t * .985 + .005, 3)], -1); return V, grid(seg + 1, 3), uv, nn

def build(b, C):
    if not hasattr(C, 'hair'): return []
    V, F, U, N, o = [], [], [], [], 0
    for args in C.hair(b):
        v, f, u, n = card(*args); V.append(v); F.append(f + o); U.append(u); N.append(n); o += len(v)
    p = Part('hair', np.concatenate(V), np.concatenate(F), np.concatenate(U), 'hair', {'head': 1}, 'hair', N=np.concatenate(N)); p.px = p.uv.copy(); return [p]
