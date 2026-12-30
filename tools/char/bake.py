"""조각 배치(UV) → 텍셀마다 3차원 위치와 무늬 값을 구해 PBR 그림(색, 노멀, ORM, 발광)을 계산한다"""
import numpy as np
from kit import *

def islands(p):
    if not getattr(p, 'split', False): return [np.arange(len(p.V))]
    lab = np.arange(len(p.V))
    while True:
        m = np.minimum.reduce([lab[p.F[:, k]] for k in range(3)]); n = lab.copy()
        for k in range(3): np.minimum.at(n, p.F[:, k], m)
        if (n == lab).all(): break
        lab = n
    return [np.where(lab == u)[0] for u in np.unique(lab)]

def pack(parts, size, pad=4):
    """조각을 정사각 그림에 채운다. 대칭 사본은 원본과 같은 자리를 쓴다"""
    R = []; own = {p.name: p for p in parts if not p.mirror}
    for p in parts:
        if p.mirror: continue
        for I in islands(p):
            q = p.uv[I]; lo = q.min(0); wh = (q.max(0) - lo) * p.dens; R.append([p, I, lo, wh, wh[0] > wh[1]])
    R.sort(key=lambda r: -max(r[3])); W = np.array([min(r[3]) for r in R]); H = np.array([max(r[3]) for r in R])
    def fit(s):
        sky = np.zeros(size, int); pos = []
        for w, h in zip(np.ceil(W * s).astype(int) + 2 * pad, np.ceil(H * s).astype(int) + 2 * pad):
            if w > size: return None
            st = 4; xs = np.arange(0, size - w + 1, st); v = np.lib.stride_tricks.sliding_window_view(sky, w)[::st].max(1); i = v.argmin(); y = v[i]
            if y + h > size: return None
            sky[xs[i]:xs[i] + w] = y + h; pos.append((xs[i], y))
        return pos
    a, b = 50., 9000.
    for _ in range(22):
        m = (a + b) / 2
        if fit(m) is None: b = m
        else: a = m
    pos = fit(a)
    for (p, I, lo, wh, rot), (x, y) in zip(R, pos):
        if not hasattr(p, 'px'): p.px = np.zeros((len(p.V), 2)); p.chart = np.zeros(len(p.V), int)
        q = (p.uv[I] - lo) * p.dens * a
        if rot: q = np.stack([q[:, 1], wh[0] * a - q[:, 0]], -1)
        p.px[I] = q + [x + pad, y + pad]; p.chart[I] = id(I) & 0x7fffffff
    for p in parts:
        if p.mirror: p.px = own[p.mirror].px.copy()
    print(f'  배치 {len(R)}조각, 1m = {a:.0f} 텍셀'); return a

def raster(parts, size):
    """텍셀 → (부품, 삼각형 안 비율). 원본 부품만"""
    keys = sorted({k for p in parts for k in p.A}); ch = {k: np.zeros((size, size), np.float32) for k in keys}; ch['P'] = np.zeros((size, size, 3), np.float32); ch['N'] = np.zeros((size, size, 3), np.float32)
    pid = np.full((size, size), -1, np.int16); du = np.ones((size, size), np.float32)
    for n, p in enumerate(parts):
        if p.mirror: continue
        At = [(k, p.A.get(k, np.zeros(len(p.V)))) for k in keys]; X = p.px; seen = set()
        for f in p.F:
            a, b, c = X[f]; key = (round(a[0], 2), round(a[1], 2), round(b[0], 2), round(b[1], 2), round(c[0], 2), round(c[1], 2))
            if key in seen: continue
            seen.add(key); D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(D) < 1e-9: continue
            x0, y0 = np.floor(np.minimum(np.minimum(a, b), c) - 1.5).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c) + 1.5).astype(int); x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, size - 1), min(y1, size - 1)
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); w1 = ((gx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (gy - a[1])) / D; w2 = ((b[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b[1] - a[1])) / D; w0 = 1 - w1 - w2
            L = np.sqrt(abs(D)); e = 1.6 / max(L, 1); inn = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6); near = (w0 > -e) & (w1 > -e) & (w2 > -e) & (pid[y0:y1 + 1, x0:x1 + 1] < 0); m = inn | near
            if not m.any(): continue
            yy, xx = np.nonzero(m); w = np.stack([w0[m], w1[m], w2[m]], -1); yy += y0; xx += x0; pid[yy, xx] = n
            ch['P'][yy, xx] = w @ p.V[f]; ch['N'][yy, xx] = w @ p.N[f]
            for k, z in At: ch[k][yy, xx] = w @ z[f]
            A3 = np.linalg.norm(np.cross(p.V[f[1]] - p.V[f[0]], p.V[f[2]] - p.V[f[0]])); du[yy, xx] = max(np.sqrt(A3 / abs(D)), 4e-4)
    ch['N'] = unit(ch['N']); return pid, ch, du

def fill(img, mask, it=12):
    """조각 바깥을 가까운 색으로 채워 번짐을 막는다"""
    img = img.copy(); m = mask.copy(); im = img if img.ndim == 3 else img[..., None]
    for _ in range(it):
        S = np.zeros_like(im); c = np.zeros(m.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            q = np.roll(m, (dy, dx), (0, 1)); S += np.roll(im, (dy, dx), (0, 1)) * q[..., None]; c += q
        n = ~m & (c > 0); im[n] = S[n] / c[n, None]; m |= n
    return im if img.ndim == 3 else im[..., 0]

def normal_from_height(h, mask, du):
    g = fill(h, mask, 3); dx = (np.roll(g, -1, 1) - np.roll(g, 1, 1)) / (2 * du); dy = (np.roll(g, -1, 0) - np.roll(g, 1, 0)) / (2 * du)
    n = np.stack([-dx, dy, np.ones_like(dx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); n[~mask] = (0, 0, 1); return n * .5 + .5   # 위(-행)가 초록 +
