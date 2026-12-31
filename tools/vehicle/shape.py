"""탈것 도형 도구. 좌표는 게임과 같다: x 왼쪽, y 위, z 앞, 단위 m. 같은 함수가 가까운 모델과 먼 모델(lo)을 함께 만든다.
그림은 쓰지 않는다. 꼭짓점마다 재질 번호와 그늘만 담고 색과 거칠기는 PAL 에서 고른다"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.append(os.path.join(ROOT, 'tools', 'props'))
from functools import reduce
import bpy, bmesh
from mathutils.bvhtree import BVHTree
from forge import np, sin, cos, pi, lin, T, S, RX, RY, RZ, ap, size, unit, fill, corner_n, fillet, circle, inset, spline, frames, quads, Vector
# 이름: 색, 거칠기 + 종류(1 금속, 3 이상은 실내가 비치는 유리. src/surface.js 의 finish 와 같은 약속). 유리의 소수부는 창턱 높이 - 0.5
PAL = dict(paint=('#ffffff', .3), black=('#0d0d10', .24), chrome=('#bcc0c6', 1.22), steel=('#83868c', 1.38), iron=('#37383c', 1.5), brass=('#a8823f', 1.3), rubber=('#141416', .88), wall=('#c9c4b6', .62), trim=('#16171b', .55), seal=('#08080a', .45),
           under=('#060607', .95), leather=('#1a1110', .6), white=('#d8d5cc', .34), box=('#8d8a80', .62), canvas=('#4a463d', .85), plate=('#d9dbd6', .45), ink=('#20232a', .7), amber=('#c8761a', .2), blue=('#16309a', .16), red=('#9a1212', .16), disc=('#6d7078', 1.34),
           glass=('#1c2430', .05), glass_car=('#1c2430', 3.44), glass_wagon=('#1c2430', 4.44), glass_van=('#1c2430', 5.6), head=('#fff3d6', .1), tail=('#c4160c', .1), tail2=('#5a0a06', .1), sign=('#ffcf7a', .1))
KEYS = list(PAL); LAMP = {'head', 'tail', 'tail2', 'sign'}

def crv(keys):
    """점들을 넘치지 않게 부드럽게 잇는 곡선(단조 3차)"""
    x, y = (np.array(v, float) for v in zip(*keys)); h = np.diff(x); d = np.diff(y) / h; m = np.r_[d[0], [0 if a * b <= 0 else 3 * (p + q) / ((2 * q + p) / a + (q + 2 * p) / b) for a, b, p, q in zip(d, d[1:], h, h[1:])], d[-1]]
    def f(t): t = np.clip(t, x[0], x[-1]); i = np.clip(np.searchsorted(x, t) - 1, 0, len(h) - 1); u = (t - x[i]) / h[i]; return y[i] * (1 + 2 * u) * (1 - u) ** 2 + m[i] * h[i] * u * (1 - u) ** 2 + y[i + 1] * u * u * (3 - 2 * u) + m[i + 1] * h[i] * u * u * (u - 1)
    return f

class Model:
    def __init__(s, name, lo=False, mid=(0, .6, 0), reach=.5, ground=True, thin=.06): s.name, s.lo, s.mid, s.reach, s.ground, s.thin = name, lo, np.array(mid, float), reach, ground, thin; s.M = np.eye(4); s.parts = []; s.keep = False; s.least = .3 if lo else 0
    def at(s, *Ms):
        m = s
        class With:
            def __enter__(q): q.o = m.M; m.M = reduce(np.matmul, Ms, m.M)
            def __exit__(q, *a): m.M = q.o
        return With()
    def both(s):
        """좌우 한 번씩: for g in m.both(): … (g 는 1, -1)"""
        o = s.M
        for g in (1, -1): s.M = o @ S(g, 1, 1); yield g
        s.M = o
    def add(s, V, F, mat, thr=42, flip=False, keep=False, lit=False):
        """mat: 이름 하나 또는 면마다. 겉면 방향은 저절로 맞춘다(flip 이면 안쪽을 본다). 먼 모델에서 작은 것은 뺀다(keep 이면 남긴다). lit: 그늘을 재지 않는다(꼭짓점이 모서리에만 있는 넓은 판)"""
        V = ap(s.M, np.asarray(V, float)); F = np.asarray(F); a = V[F]; c = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); ok = size(c) > 1e-9; F, a, c = F[ok], a[ok], c[ok]
        if not len(F) or (not keep and size(np.ptp(V, 0)) < s.least): return
        ref = s.mid if abs(c.sum(0)).max() > 1e-5 * len(F) ** .5 else V.mean(0)
        if (((a.mean(1) - ref) * c).sum() < 0) != flip: F = F[:, ::-1]
        s.parts.append(dict(V=V, F=F, m=np.full(len(F), KEYS.index(mat)) if isinstance(mat, str) else np.array([KEYS.index(q) for q in np.asarray(mat)[ok]]), thr=thr, cast=np.sort(np.ptp(V, 0))[1] > s.thin, lit=lit))
    def grid(s, mat, P, close=False, **k):
        """점 격자 P (줄, 칸, 3). mat 은 (줄-1, 칸-1) 표도 된다"""
        P = np.asarray(P, float); F, i, j = quads(*P.shape[:2], close); s.add(P.reshape(-1, 3), F, mat if isinstance(mat, str) else np.repeat(np.asarray(mat)[i, j], 2), **k)
    def box(s, mat, w, h, d, x=0, y=0, z=0, b=.012, seg=1, R=np.eye(4), **k):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts: v.co = (v.co.x * w, v.co.y * h, v.co.z * d)
        b = min(b, w * .45, h * .45, d * .45)
        if b > .002 and not s.lo: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=.5, affect='EDGES')
        bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.verts.index_update(); V = [v.co[:] for v in bm.verts]; F = [[v.index for v in f.verts] for f in bm.faces]; bm.free()
        with s.at(T(x, y, z), R): s.add(V, F, mat, thr=50, **k)
    def lathe(s, mat, prof, n=16, x=0, y=0, z=0, axis='x', R=np.eye(4), **k):
        """[축 자리, 반지름] 을 돌린다. mat 은 마디마다 다르게 줄 수 있다"""
        n = max(6, n // 2) if s.lo else n; t = np.arange(n) / n * 2 * pi; P = np.stack([np.stack([np.full(n, a), cos(t) * max(r, 1e-4), sin(t) * max(r, 1e-4)], -1) for a, r in prof]); Q = dict(x=np.eye(4), y=RZ(pi / 2), z=RY(-pi / 2))[axis]
        with s.at(T(x, y, z), R, Q): s.grid(mat if isinstance(mat, str) else np.array(mat)[:, None].repeat(n, 1), P, True, **k)
    def ball(s, mat, r, x=0, y=0, z=0, n=10, sq=(1, 1, 1), half=False, **k):
        q = np.linspace(-pi / 2 if not half else 0, pi / 2, (3 if half else 5) if s.lo else (4 if half else 7))
        with s.at(T(x, y, z), S(*sq)): s.lathe(mat, [(sin(a) * r, cos(a) * r) for a in q], n, axis='z', **k)
    def tube(s, mat, path, r, n=8, k=8, smooth=True, scale=None, sec=None, side=None, cap=True, **kw):
        """단면(원 또는 sec)을 길을 따라 민다"""
        if s.lo: n, k = max(4, n // 2), max(2, k // 2)
        P = spline(path, k) if smooth and len(path) > 2 else np.asarray(path, float); e, f = frames(P, side); c = circle(r, n) if sec is None else np.asarray(sec, float); w = np.array([1. if scale is None else scale(t) for t in np.linspace(0, 1, len(P))])[:, None, None]
        L = P[:, None] + (e[:, None] * c[None, :, :1] + f[:, None] * c[None, :, 1:]) * w; C = len(c); F = [quads(len(L), C, True)[0]]
        if cap: g = fill([c]); F += [g[:, ::-1], g + (len(L) - 1) * C]
        s.add(L.reshape(-1, 3), np.concatenate(F), mat, **kw)
    def plate(s, mat, poly, t, x=0, y=0, z=0, b=.004, R=np.eye(4), hole=None, **k):
        """xy 다각형을 z 로 밀어낸 판(가운데가 z). hole 은 뚫린 자리"""
        def ccw(p): p = np.asarray(p, float); q = np.roll(p, -1, 0); return p if (p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]).sum() > 0 else p[::-1]
        b = 0 if s.lo else min(b, t * .45); L = [ccw(poly)] + ([ccw(hole)] if hole is not None else []); V, F, n = [], [], 0; ends = []
        for h, p in enumerate(L):
            C = len(p); g = 1 if not h else -1; R4 = [np.c_[inset(p, b * g), np.full(C, -t / 2)], np.c_[p, np.full(C, -t / 2 + b)], np.c_[p, np.full(C, t / 2 - b)], np.c_[inset(p, b * g), np.full(C, t / 2)]]
            if not b: R4 = R4[1:3]
            f = quads(len(R4), C, True)[0]; F.append((f if not h else f[:, ::-1]) + n); V += R4; ends.append((n, n + (len(R4) - 1) * C, C)); n += len(R4) * C
        V = np.concatenate(V); Q = fill([V[a:a + c, :2] for a, _, c in ends]); lo_ = np.concatenate([np.arange(a, a + c) for a, _, c in ends]); hi_ = np.concatenate([np.arange(a, a + c) for _, a, c in ends]); A = V[hi_][Q]; z_ = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0])[:, 2]; Q[z_ < 0] = Q[z_ < 0][:, ::-1]
        with s.at(T(x, y, z), R): s.add(V, np.concatenate(F + [hi_[Q], lo_[Q][:, ::-1]]), mat, **k)
    def done(s, rays=48):
        """겹친 꼭짓점을 합치고 그늘을 잰다 → 좌표, 법선, 재질, 그늘, 번호"""
        P = np.concatenate([p['V'][p['F']] for p in s.parts]); N = np.concatenate([corner_n(p['V'], p['F'], p['thr']) for p in s.parts]); m = np.repeat(np.concatenate([p['m'] + 100 * p['lit'] for p in s.parts]), 3)
        K = np.c_[np.round(P.reshape(-1, 3) * 5000), np.round(N.reshape(-1, 3) * 60), m].astype(np.int64); _, i, q = np.unique(K, axis=0, return_index=True, return_inverse=True); P1, N1, lit, m = P.reshape(-1, 3)[i], N.reshape(-1, 3)[i], m[i] > 99, m[i] % 100; F = q.ravel().reshape(-1, 3)
        solid = np.concatenate([np.full(len(p['F']), p['cast']) for p in s.parts]) & ~np.isin(m[F[:, 0]], [KEYS.index(k) for k in KEYS if 'glass' in k or k in LAMP]);   # 가는 장식은 그늘을 지우지 않는다
        tree = BVHTree.FromPolygons(P1.tolist(), F[solid].tolist()); g = np.arange(rays) + .5; r = np.sqrt(g / rays); t = g * 2.39996; D = np.c_[r * cos(t), r * sin(t), np.sqrt(1 - g / rays)]; ao = np.ones(len(P1))
        for j, (p, n) in enumerate(zip(P1, N1)):
            if lit[j]: continue
            a = unit(np.cross(n, (0, 1, 0) if abs(n[1]) < .8 else (1, 0, 0))); W = D @ np.stack([a, np.cross(n, a), n]); o = Vector(p + n * .004); hide = 0.
            for d in W:
                h = tree.ray_cast(o, Vector(d), s.reach)[3]; h = s.reach if h is None else h
                if s.ground and d[1] < 0: h = min(h, max(0, o.y / -d[1]))
                hide += (1 - h / s.reach) ** .7 if h < s.reach else 0
            ao[j] = 1 - .85 * hide / rays
        return P1, N1, m, ao, F
