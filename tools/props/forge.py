"""거리 물건과 건물 구조물 만들기 도구. 한 번의 명령으로 높은 면수(hi), 가까운 모델(low), 먼 모델(far)을 함께 만든다.
좌표는 게임과 같다: x 오른쪽, y 위, z 앞, 단위 m. 펼친 그림(UV)도 m 로 적고 굽기 직전에 밀도(dens, m 당 픽셀)를 곱한다"""
import json, os, sys
from functools import reduce
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.append(os.path.join(ROOT, 'tools', 'char'))
from kit import noise, fbm, ss, lerp, clamp          # 잡음과 보간은 캐릭터 도구의 것을 그대로 쓴다
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
sin, cos, pi = np.sin, np.cos, np.pi
WORDS = json.load(open(os.path.join(HERE, 'words.json'), encoding='utf-8'))
KIND = {k: i for i, k in enumerate('paint cast steel brass woodx woody woodz stone cloth plain ink glow glass leaf zinc card shop leather paper rope dust brand'.split())}   # 차례가 굽기 자료에 남으므로 새것은 맨 뒤에 붙인다

def lin(c):
    c = np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def T(x=0, y=0, z=0): M = np.eye(4); M[:3, 3] = (x, y, z); return M
def S(x, y=None, z=None): return np.diag([x, x if y is None else y, x if z is None else z, 1.])
def _r(a, i, j): M = np.eye(4); M[i, i] = M[j, j] = cos(a); M[i, j] = -sin(a); M[j, i] = sin(a); return M
RX = lambda a: _r(a, 1, 2)
RY = lambda a: _r(a, 2, 0)
RZ = lambda a: _r(a, 0, 1)
FX = S(-1, 1, 1)                                     # 좌우 뒤집기
ap = lambda M, P: P @ M[:3, :3].T + M[:3, 3]
size = lambda v: np.linalg.norm(v, axis=-1)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
run = lambda P: np.r_[0, np.cumsum(size(np.diff(P, axis=0)))]                       # 길을 따라 잰 길이
fill = lambda p: np.array([list(x) for x in tessellate_polygon([[Vector((*q, 0)) for q in L] for L in p])])   # 다각형(뒤의 것은 구멍) → 삼각형

def corner_n(V, F, thr):
    """모서리마다의 법선: 꺾인 각이 thr 도 안인 이웃 면만 넓이로 섞는다"""
    a = V[F]; f = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); u = unit(f); N = np.repeat(u[:, None], 3, 1); c = cos(np.radians(thr)); near = {}
    key = np.unique(np.round(V, 5), axis=0, return_inverse=True)[1].ravel()[F]      # 자리가 같은 꼭짓점은 한 점으로 본다
    for i, q in enumerate(key):
        for k in q: near.setdefault(int(k), []).append(i)
    for i, q in enumerate(key):
        for j, k in enumerate(q): L = np.array(near[int(k)]); N[i, j] = f[L[u[L] @ u[i] > c]].sum(0)
    return unit(N)
def fillet(P, r, n=3, closed=False):
    """꺾은선의 모서리를 둥글린다"""
    P = np.asarray(P, float); out = []; K = len(P)
    for i in range(K):
        if not closed and i in (0, K - 1): out.append(P[i]); continue
        b = P[i]; u, v = P[i - 1] - b, P[(i + 1) % K] - b; lu, lv = size(u), size(v); d = min(r, lu * .45, lv * .45)
        if min(lu, lv) < 1e-6 or (not closed and u @ v / lu / lv < -.985): out.append(b); continue
        p, q = b + u / lu * d, b + v / lv * d; out += [(1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q for t in np.linspace(0, 1, n + 1)]
    return np.array(out)
def circle(r, n, r2=None): t = np.arange(n) / n * 2 * pi; return np.stack([cos(t) * r, sin(t) * (r if r2 is None else r2)], -1)
def rect(w, h): return np.array([[-w, -h], [w, -h], [w, h], [-w, h]]) / 2
def inset(P, d):
    """닫힌 다각형(반시계)을 안으로 d 만큼 줄인다"""
    a = unit(P - np.roll(P, 1, 0)); b = unit(np.roll(P, -1, 0) - P); na, nb = np.stack([-a[:, 1], a[:, 0]], -1), np.stack([-b[:, 1], b[:, 0]], -1); m = unit(na + nb); return P + m * d / np.maximum((m * na).sum(1, keepdims=True), .5)
def spline(pts, n):
    """점들을 부드럽게 지나는 길 위의 n+1 점"""
    P = np.asarray(pts, float); K = len(P) - 1
    if K == 1: return P[0] + (P[1] - P[0]) * np.linspace(0, 1, n + 1)[:, None]
    Q = np.concatenate([[2 * P[0] - P[1]], P, [2 * P[-1] - P[-2]]]); out = []
    for t in np.linspace(0, K, n + 1): i = min(int(t), K - 1); f = t - i; a, b, c, d = Q[i:i + 4]; out.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - 3 * c + d - a) * f ** 3))
    return np.array(out)
def frames(P, side=None):
    """길을 따라 비틀리지 않는 두 축"""
    t = unit(np.gradient(P, axis=0)); e = np.zeros_like(t); a = np.array(side if side is not None else (1, 0, 0) if abs(t[0][0]) < .8 else (0, 0, 1), float)
    for i in range(len(P)):
        if side is not None: a = np.array(side, float)
        a = unit(a - t[i] * (a @ t[i])); e[i] = a
    return e, np.cross(t, e)
def simplify(p, tol):
    """옆모습에서 눈에 덜 띄는 줄을 뺀다(더글러스 포이커). 남길 줄 번호"""
    keep = {0, len(p) - 1}
    def go(a, b):
        if b - a < 2: return
        d = p[b] - p[a]; l = size(d); q = p[a + 1:b] - p[a]; e = abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / l if l > 1e-9 else size(q); i = int(e.argmax())
        if e[i] > tol: keep.add(a + 1 + i); go(a, a + 1 + i); go(a + 1 + i, b)
    go(0, len(p) - 1); return sorted(keep)
def quads(R, C, close):
    i, j = (x.ravel() for x in np.meshgrid(np.arange(R - 1), np.arange(C if close else C - 1), indexing='ij')); k = (j + 1) % C; a, b, c, d = i * C + j, i * C + k, (i + 1) * C + k, (i + 1) * C + j
    return np.stack([a, b, c, a, c, d], -1).reshape(-1, 3), i, j
def lid(p, top, like=None):
    """고리 p 를 막는 면 (삼각형, 그림 좌표, 틀). 그림은 가장 긴 변을 가로로 눕힌다. like: 이미 만든 틀(먼 모델, 뒷면)에 맞춘다"""
    c = p.mean(0); n = unit(np.cross(p - c, np.roll(p, -1, 0) - c).sum(0))
    if like is None: e = np.roll(p, -1, 0) - p; a = unit(e[np.argmax(np.round(size(e), 5))]); b = np.cross(n if top else -n, a); like = [c, a, b]; q = np.stack([(p - c) @ a, (p - c) @ b], -1); like[0] = c + a * q[:, 0].min() + b * q[:, 1].min()
    o, a, b = like; q = np.stack([(p - o) @ a, (p - o) @ b], -1); f = fill([q]); A = p[f]; z = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]) @ (n if top else -n); f[z < 0] = f[z < 0][:, ::-1]; return f, q, like

class Model:
    def __init__(s, name, dens=200, floor=1, wall=0, thick=.03):
        """dens: m 당 픽셀. floor, wall: 굽는 동안 바닥(y=0)이나 벽(z=0)이 가린다. thick: 굽는 빛줄기가 겉면에서 떠나는 거리. 덧붙인 장식의 높이보다 커야 한다"""
        s.name, s.dens, s.floor, s.wall, s.thick = name, dens, floor, wall, thick; s.M = np.eye(4); s.low, s.far, s.hi, s.isl = [], [], [], []; s.g = -1; s.only = s.nofar = False; s.mat = None; s.thr = 50
    def on(s, **k):
        """잠깐 바꿔 쓰는 값: only=1(높은 면수에만 넣는다), nofar=1(먼 모델에서 뺀다), dens=…, thr=…"""
        m = s
        class With:
            def __enter__(q): q.o = {a: getattr(m, a) for a in k}; [setattr(m, a, v) for a, v in k.items()]
            def __exit__(q, *a): [setattr(m, a, v) for a, v in q.o.items()]
        return With()
    def at(s, *Ms): return s.on(M=reduce(np.matmul, Ms, s.M))
    def use(s, kind, color, rough=.5, metal=0): s.mat = np.r_[lin(color), rough, metal, KIND[kind]]; return s
    # ── 바탕: 삼각형 묶음을 넣는다
    def _add(s, L, V, F, uv, isl, dup):
        V = ap(s.M, V)
        if np.linalg.det(s.M[:3, :3]) < 0: F, uv = F[:, ::-1], uv[:, ::-1]
        ok = size(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])) > 1e-8; F = F[ok]; L.append(dict(P=V[F], N=corner_n(V, F, s.thr), T=uv[ok], i=isl[ok], d=dup[ok], g=np.full(len(F), s.g)))
    def _hi(s, V, F):
        V = ap(s.M, V); s.hi.append(dict(V=V, F=F[:, ::-1] if np.linalg.det(s.M[:3, :3]) < 0 else F, m=np.tile(s.mat, (len(F), 1)), g=s.g))
    def _isl(s, w, h): s.isl.append((w, h, s.dens)); return len(s.isl) - 1
    def _grid(s, L, P, su, sv, isl, close, caps, rep):
        R, C = P.shape[:2]; F, i, j = quads(R, C, close); w = su[-1] / rep; o = np.floor(su[j] / w + 1e-6) * w; u0, u1, v0, v1 = su[j] - o, su[j + 1] - o, sv[i], sv[i + 1]
        uv = np.stack([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], -1).reshape(-1, 3, 2); A = [(F, uv, np.full(len(F), isl), np.repeat(o > 1e-9, 2))]
        for e, k in enumerate(caps):
            if k: f, q, _ = lid(P[-e], e, k[1]); A.append((f + (R - 1) * C * e, q[f], np.full(len(f), k[0]), np.full(len(f), k[2])))
        s._add(L, P.reshape(-1, 3), *(np.concatenate(x) for x in zip(*A)))
    def stack(s, lo, hi, su, sv, close=True, cap=(1, 1), far=None, rep=1):
        """고리를 쌓은 모양. lo, hi (줄, 칸, 3): 줄은 위로, 칸은 밖에서 볼 때 오른쪽으로. far: (격자, su, sv). rep: 둘레에 그림을 몇 번 되풀이할지. cap 2: 맞은편 뚜껑의 그림을 나눠 쓴다"""
        lo, hi = np.asarray(lo, float), np.asarray(hi, float); cap = [c and size(np.ptp(lo[-e], 0)) > .004 and c for e, c in enumerate(cap)]
        if not s.only:
            s.g += 1; a = s._isl(su[-1] / rep, sv[-1]); K = [None, None]
            for e in sorted((0, 1), key=lambda e: cap[e] == 2):
                if cap[e] == 1: _, q, k = lid(lo[-e], e); K[e] = (s._isl(*np.ptp(q, 0)), k, False)
                elif cap[e]: K[e] = (*K[1 - e][:2], True)
            s._grid(s.low, lo, su, sv, a, close, K, rep)
            if far is not None and not s.nofar: s._grid(s.far, np.asarray(far[0], float), far[1], far[2], a, close, K, rep)
        n = hi.shape[0] - 1, hi.shape[1]; s._hi(hi.reshape(-1, 3), np.concatenate([quads(*hi.shape[:2], close)[0]] + [lid(hi[-e], e)[0] + n[0] * n[1] * e for e in (0, 1) if cap[e]]))
    # ── 도형
    def box(s, w, h, d, x=0, y=0, z=0, b=.008, cham=False, cap=(1, 1), far=True, rep=1, R=np.eye(4)):
        """모서리를 둥글린 상자. cham: 가까운 모델에서도 모서리를 깎는다. rep=2 면 앞뒤, 좌우가 그림을 나눠 쓴다"""
        b = min(b, w * .45, h * .45, d * .45); ring = lambda q, y0: np.stack([q[:, 0], np.full(len(q), y0), -q[:, 1]], -1); r = lambda i, k, n: fillet(rect(w - 2 * i, d - 2 * i), max(k - i, 1e-4), n, True)
        P0 = np.stack([ring(rect(w, d), -h / 2), ring(rect(w, d), h / 2)]); P, su, sv = P0, np.r_[0, np.cumsum([w, d, w, d])], np.r_[0, h]; fu = su
        if cham:
            k = b * .6; P = np.stack([ring(r(k - 1e-4, k, 1), -h / 2), ring(r(0, k, 1), -h / 2 + k), ring(r(0, k, 1), h / 2 - k), ring(r(k - 1e-4, k, 1), h / 2)]); su = np.r_[0, np.cumsum(size(np.roll(P[1], -1, 0) - P[1]))]; fu = (su[:-1:2] + su[1::2]) / 2; fu = np.r_[0, fu[1:], su[-1]]; sv = np.cumsum([0, k * 1.4, h - 2 * k, k * 1.4])
        t = np.linspace(0, pi / 2, 4); E = [(b * (1 - sin(a)), b * (1 - cos(a))) for a in t]; H = [ring(r(i, b, 3), -h / 2 + q) for i, q in E] + [ring(r(i, b, 3), h / 2 - q) for i, q in E[::-1]]
        with s.at(T(x, y, z), R): s.stack(P, H, su, sv, True, cap, (P0, fu, sv[[0, -1]]) if far else None, rep)
    def lathe(s, prof, n=12, x=0, y=0, z=0, cap=(1, 1), far=True, rep=1, b=.004, hi=None, hn=48, fn=None, R=np.eye(4), turn=0., mod=None):
        """[높이, 반지름] 을 돌린다. hi: 더 자세한 옆모습. far: 먼 모델에 남길 줄 번호 목록(True 면 저절로). mod(각, 높이): 높은 면수의 반지름 배율(세로 홈)"""
        p = np.asarray(prof, float); H = fillet(np.asarray(prof if hi is None else hi, float), b); hn = 96 if mod else hn - hn % rep
        def ring(q, k, f=lambda t, y: 1.): t = turn + np.arange(k) / k * 2 * pi; return np.stack([np.stack([sin(t) * w, np.full(k, y0), cos(t) * w], -1) for y0, r in q for w in [max(r, 1e-4) * f(t, y0)]])
        c = 2 * pi * (p[:, 1].max() * .6 + p[:, 1].mean() * .4); sv = run(p); m = fn or (n // 2 if n % 2 == 0 and n > 7 else max(3, n - 1)); k = simplify(p, p[:, 1].max() * .06 + .004) if far is True else far
        with s.at(T(x, y, z), R): s.stack(ring(p, n), ring(H, hn, mod) if mod else ring(H, hn), np.linspace(0, c, n + 1), sv, True, cap, (ring(p[k], m), np.linspace(0, c, m + 1), sv[k]) if far else None, rep)
    def sweep(s, path, sec, hsec=None, k=8, side=None, cap=(1, 1), far=True, smooth=True, scale=None):
        """단면을 길을 따라 민다. sec (칸, 2) 반시계. scale: 길 비율(0~1) → 굵기"""
        def rings(n, c): P = spline(path, n) if smooth else np.asarray(path, float); e, f = frames(P, side); w = np.array([1. if scale is None else scale(t) for t in np.linspace(0, 1, len(P))]); return P, P[:, None] + (e[:, None] * c[None, :, :1] + f[:, None] * c[None, :, 1:]) * w[:, None, None]
        c = np.asarray(sec, float); P, L = rings(k, c); su = np.r_[0, np.cumsum(size(np.roll(c, -1, 0) - c))]; sv = run(P); f = None
        if far: r = np.unique(np.r_[np.arange(0, len(P), 2 if smooth and len(P) > 4 else 1), len(P) - 1]); j = np.arange(0, len(c), 2 if len(c) > 5 else 1); f = (L[r][:, j], np.r_[su[j], su[-1]], sv[r])
        s.stack(L, rings(k * 3, c if hsec is None else hsec)[1], su, sv, True, cap, f)
    def tube(s, path, r, n=6, k=8, **a): s.sweep(path, circle(r, n), circle(r, 16), k, **a)
    def bar(s, path, w, t, k=8, side=(1, 0, 0), b=.003, **a): s.sweep(path, rect(w, t), fillet(rect(w, t), b, 2, True), k, side=side, **a)
    def plate(s, poly, t, b=.004, cap=(2, 1), far=True, x=0, y=0, z=0, R=np.eye(4)):
        """xy 다각형을 z 로 밀어낸 판. 뒷면은 앞면 그림을 나눠 쓴다"""
        p = np.asarray(poly, float); q = np.roll(p, -1, 0); p = p if (p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]).sum() > 0 else p[::-1]; put = lambda q, z: np.c_[q, np.full(len(q), z)]; b = min(b, t * .45); P = np.stack([put(p, -t / 2), put(p, t / 2)]); su = np.r_[0, np.cumsum(size(np.roll(p, -1, 0) - p))]; sv = np.r_[0, t]; E = [(b * (1 - sin(a)), b * (1 - cos(a))) for a in np.linspace(0, pi / 2, 3)]
        with s.at(T(x, y, z), R): s.stack(P, [put(inset(p, i), -t / 2 + q) for i, q in E] + [put(inset(p, i), t / 2 - q) for i, q in E[::-1]], su, sv, True, cap, (P, su, sv) if far else None)
    def sheet(s, P, hi=None, two=True, far=(2, 2)):
        """얇은 천이나 판. P (줄, 칸, 3). two: 뒷면도 보인다(그림은 앞면 것)"""
        P = np.asarray(P, float); H = P if hi is None else np.asarray(hi, float); R, C = P.shape[:2]; su = run_mean(P, 1); sv = run_mean(P, 0)
        if not s.only:
            s.g += 1; i = s._isl(su[-1], sv[-1]); J = [(s.low, P, su, sv)]
            if far and not s.nofar: r, c = (np.unique(np.r_[np.arange(0, a, k), a - 1]) for a, k in zip((R, C), far)); J.append((s.far, P[r][:, c], su[c], sv[r]))
            for L, *q in J:
                s._grid(L, *q, i, False, (0, 0), 1)
                if two: e = L[-1]; L.append(dict(P=e['P'][:, ::-1], N=-e['N'][:, ::-1], T=e['T'][:, ::-1], i=e['i'], d=np.ones(len(e['i']), bool), g=e['g']))
        s._hi(H.reshape(-1, 3), quads(*H.shape[:2], False)[0])
    # ── 높은 면수에만 있는 장식. 바로 앞에 만든 도형에 붙는다
    def dome(s, x, y, z, r=.012, n=(0, 0, 1), k=6, h=None):
        """볼트 머리. n 방향으로 솟는다"""
        h = h or r * .7; n = unit(np.array(n, float)); a = unit(np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0))); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = a, n, np.cross(a, n), (x, y, z)
        with s.on(only=True), s.at(M): s.lathe([[-.002, r], [h * .55, r], [h, r * .72], [h, 0]] if k == 6 else [[-.002, r], [h * .5, r * .9], [h * .85, r * .55], [h, 0]], hn=k if k == 6 else 16, b=.001, cap=(0, 0), far=False)
    def text(s, w, h, M=np.eye(4), t=.0015):
        """글씨. 가운데 정렬, 높이 h, +z 를 본다"""
        W = WORDS[w]; A = lambda q: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1])); L = []
        for q in W['polys']:
            p = [((a - W['w'] / 2) * h / 100, (50 - b) * h / 100) for a, b in q]
            if L and A(q) < 0: L[-1].append(p)                                       # 거꾸로 도는 것은 앞 도형의 구멍
            else: L.append([p])
        for c in L:
            V = np.array([(*p, t) for q in c for p in q]); F = fill(c); a = V[F]; z = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0])[:, 2]; F[z < 0] = F[z < 0][:, ::-1]
            with s.at(M): s._hi(V, F)
    # ── 되풀이
    def mark(s): return len(s.low), len(s.far)
    def again(s, mk, Ms, far=True, to=(None, None)):
        """mk 뒤에(to 앞까지) 만든 것을 옮겨 되풀이한다. 그림은 처음 것을 나눠 쓴다"""
        I = np.linalg.inv(s.M); src = s.low[mk[0]:to[0]], s.far[mk[1]:to[1]] if far else []
        for M in Ms:
            W = s.M @ M @ I; r = slice(None, None, -1) if np.linalg.det(W[:3, :3]) < 0 else slice(None); k = np.linalg.inv(W[:3, :3])
            for L, A in zip((s.low, s.far), src): L += [dict(P=ap(W, e['P'])[:, r], N=unit(e['N'] @ k)[:, r], T=e['T'][:, r], i=e['i'], d=np.ones(len(e['i']), bool), g=e['g']) for e in A]
    def count(s): return sum(len(e['P']) for e in s.low), sum(len(e['P']) for e in s.far)
def run_mean(P, ax): return np.r_[0, np.cumsum(size(np.diff(P, axis=ax)).mean(1 - ax))]
