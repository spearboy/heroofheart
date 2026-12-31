"""제피라(ZEPHYRA): 폭파된 달무리 서커스에서 혼자 살아남은 공중 곡예사. 동료 광대의 금 간 도자기 가면, 몸에 두른 불탄 천막(붉은색과 바랜 크림색 줄무늬), 등의 삼베 밧줄과 공중그네 도르래"""
import numpy as np
from kit import *
import mats, mh
from bosskit import tailbones, drape, scatter, axes
W = .92

def spec():
    lr = mh.lr; s = mh.macro(sex=.12, muscle=.68, weight=.36, race=(.35, .65, 0), ideal=1)
    s.update({'breast/female-young-averagemuscle-averageweight-mincup-averagefirmness': .75, 'torso/torso-vshape-incr': .25, 'torso/torso-muscle-dorsi-incr': .15, 'neck/neck-scale-horiz-decr': .15, 'buttocks/buttocks-volume-decr': .3, 'hip/hip-scale-horiz-decr': .25,
              'torso/torso-scale-vert-decr': .45, 'neck/neck-scale-vert-decr': .40, 'head/head-trans-down': .02, 'head/head-trans-forward': .62,   # 눈과 어깨 높이를 공용 피부 그림(눈썹, 볼)의 좌표에 맞춘다
              # 얼굴: 갸름한 턱, 높은 광대, 치켜 올라간 눈
              'head/head-oval': .45, 'head/head-scale-horiz-decr': .38, 'head/head-invertedtriangular': .25, 'head/head-fat-decr': .35, 'head/head-back-scale-depth-incr': .15, 'chin/chin-width-decr': .25, 'chin/chin-height-incr': .1,
              'nose/nose-width2-decr': .3, 'nose/nose-width1-decr': .25, 'nose/nose-point-width-decr': .3, 'nose/nose-hump-incr': .08, 'nose/nose-nostrils-width-decr': .25,
              'eyebrows/eyebrows-angle-up': .55, 'eyebrows/eyebrows-trans-down': .20, 'eyebrows/eyebrows-trans-forward': .10})
    for k, w in {'cheek/*-cheek-bones-incr': .35, 'cheek/*-cheek-inner-decr': .2, 'eyes/*-eye-corner1-up': 1.0, 'eyes/*-eye-eyefold-angle-down': .5, 'eyes/*-eye-height2-decr': .45, 'eyes/*-eye-height1-decr': .30, 'eyes/*-eye-height3-decr': .20, 'eyes/*-eye-scale-incr': .18, 'eyes/*-eye-corner2-down': .35, 'hands/*-hand-scale-decr': .05}.items(): s.update(lr(k, w))
    return s

TAILS = []                                        # 옷자락 뼈: t0 왼뒤, t1 오른뒤, t2 왼옆(길다), t3 오른옆(짧다), t4 가운데 밧줄
WP = np.array([.050, .392, -.128])                # 접힌 막이 펴지는 뼈
EXTRA = [('wingL', 'chest', tuple(WP)), ('wingR', 'chest', tuple(WP * [-1, 1, 1]))]
LOOSE = ('fan',)                                  # 활짝 편 막의 그늘을 몸에 굽지 않는다
GLOW = np.array([1., .624, .145])                 # 천막 알전구의 연한 금빛 (0xffcf6a)
# 가면의 깨진 자리와 금: (가로 = 각도 × .112, 높이) 미터
MR = .112
HOLE = np.array([(.013, .650), (.021, .662), (.030, .672), (.046, .670), (.058, .660), (.067, .644), (.058, .632), (.053, .617), (.043, .601), (.036, .613), (.024, .619), (.012, .634)])
CRACK = [[(.030, .672), (.025, .686), (.033, .699), (.026, .716), (.031, .745)], [(.033, .699), (.046, .709), (.050, .722)], [(.043, .601), (.048, .588), (.041, .573), (.047, .556), (.039, .541), (.043, .520)], [(.048, .588), (.061, .580), (.066, .566)], [(.012, .634), (.004, .630), (-.003, .621)], [(.067, .644), (.080, .649), (.092, .643)], [(.021, .662), (.010, .673), (.006, .688)]]

def seg(x, y, pts):
    """꺾은선까지의 거리와 선을 따라간 위치 0~1"""
    best = np.full(np.shape(x), 9.); at = np.zeros(np.shape(x)); n = len(pts) - 1
    for i in range(n):
        a, b = np.array(pts[i]), np.array(pts[i + 1]); d = b - a; t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d)); q = np.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1]); m = q < best; best = np.where(m, q, best); at = np.where(m, (i + t) / n, at)
    return best, at
def inside(x, y, pts):
    """다각형까지의 부호 있는 거리(밖이 양수)"""
    p = np.asarray(pts); q = np.roll(p, -1, 0); d, _ = seg(x, y, list(p) + [p[0]]); c = np.zeros(np.shape(x), bool)
    for a, b in zip(p, q): c ^= ((a[1] > y) != (b[1] > y)) & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
    return np.where(c, -d, d)
def rag(x, seed, n=23):
    """찢긴 밑단의 들쭉날쭉한 값 0~1"""
    r = np.random.default_rng(seed); return np.interp(x, np.linspace(0, 1, n), r.uniform(.2, 1, n) * np.resize([1, .22, .7, .10, .85, .35], n))

def torn(name, fn, us, vs, cut, mat, W, mod, th=.004, dens=.8, inn=None, wrap=False):
    """찢긴 천(또는 깨진 도자기): cut(A) > 0 인 곳만 남긴다(A 는 u v su sv L H, 값은 미터). 구멍과 찢긴 가장자리에도 두께와 단면이 생긴다"""
    s = sheet(name, fn, us, vs, mat, W, mod, th, dens, back=False)[0]; f = np.asarray(cut(s.A), float).ravel(); f = np.where(abs(f) < 4e-4, 4e-4, f)
    chan = [s.V, s.N, s.uv] + [s.A[k][:, None] for k in s.A]; X = np.concatenate(chan, 1); rows = list(X); key = {}; F = []
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in key: t = clamp(f[a] / (f[a] - f[b]), .03, .97); key[k] = len(rows); rows.append(X[a] * (1 - t) + X[b] * t)
        return key[k]
    for t in s.F:
        p = f[t] > 0
        if p.all(): F.append(tuple(t)); continue
        if not p.any(): continue
        q = []
        for i in range(3):
            a, b = t[i], t[(i + 1) % 3]
            if p[i]: q.append(a)
            if p[i] != p[(i + 1) % 3]: q.append(mid(a, b))
        F += [(q[0], q[i], q[i + 1]) for i in range(1, len(q) - 1)]
    F = np.array(F); u_, inv = np.unique(F, return_inverse=True); F = inv.reshape(-1, 3); R = np.array(rows)[u_]; V, N, uv = R[:, :3], unit(R[:, 3:6]), R[:, 6:8]; A = {k: R[:, 8 + i].copy() for i, k in enumerate(s.A)}
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); have = set(map(tuple, E)); B = [(a, b) for a, b in E if (b, a) not in have and not (wrap and abs(A['u'][a] - A['u'][b]) < 1e-9 and A['u'][a] in (0., 1.))]
    nx = dict(B); heads = [a for a in nx if a not in set(nx.values())]; todo = dict(nx); loops = []
    while todo:
        a = next((h for h in heads if h in todo), None); a = next(iter(todo)) if a is None else a; L = [a]
        while L[-1] in todo: L.append(todo.pop(L[-1]))
        loops.append(L)
    ed = np.unique(np.array(B)); d = np.full(len(V), 9.)
    for i in range(0, len(V), 512): d[i:i + 512] = np.linalg.norm(V[i:i + 512, None] - V[None, ed], axis=2).min(1)
    A['d'] = d; A['inn'] = np.zeros(len(V)); out = [Part(name, V, F, uv, mat, W, mod, dens, None, A, N), Part(name + '_in', V - N * th, F[:, ::-1], uv.copy(), inn or mat, W, mod, dens * .45, None, {**{k: a.copy() for k, a in A.items()}, 'inn': np.ones(len(V))}, -N)]
    VV, NN, UU, FF, AA = [], [], [], [], {k: [] for k in A}; o = 0; row = 0.                      # 단면
    for L in loops:
        closed = L[0] == L[-1]; P = V[L]; t = np.roll(P[:-1], -1, 0) - np.roll(P[:-1], 1, 0) if closed else np.gradient(P, axis=0); t = np.concatenate([t, t[:1]]) if closed else t; oo = unit(np.cross(unit(t), N[L])); s_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); i0 = 0
        while i0 < len(L) - 1:
            i1 = max(i0 + 1, int(np.searchsorted(s_, s_[i0] + .5)) - 1); i1 = min(i1, len(L) - 1); I = np.array(L[i0:i1 + 1]); k = len(I); on = oo[i0:i1 + 1]
            VV += [V[I], V[I] + on * th * .25 - N[I] * th * .5, V[I] - N[I] * th]; NN += [unit(on + N[I] * .5), on, unit(on - N[I] * .5)]
            for j in range(3): UU.append(np.stack([s_[i0:i1 + 1] - s_[i0], np.full(k, row + j * th * .7)], -1)); [AA[q].append(np.zeros(k) if q == 'd' else A[q][I]) for q in A]
            g = grid(3, k); FF.append(g + o); o += 3 * k; row += th * 1.4 + .004; i0 = i1
    r = Part(name + '_hem', np.concatenate(VV), np.concatenate(FF), np.concatenate(UU), mat, W, mod, dens, None, {k: np.concatenate(z) for k, z in AA.items()}, np.concatenate(NN)); f0 = r.F; gn = np.cross(r.V[f0[:, 1]] - r.V[f0[:, 0]], r.V[f0[:, 2]] - r.V[f0[:, 0]])
    if (gn * r.N[f0[:, 0]]).sum() < 0: r.F = r.F[:, ::-1]
    return out + [r]

flat = lambda w, h: [(-w / 2, 0), (w / 2, 0), (w * .44, h), (-w * .44, h)]
circ = lambda r, n=7: [(r * cos(a), r * sin(a)) for a in np.linspace(0, 2 * pi, n, endpoint=False)]

def build(b):
    from asher import foot
    M, B = b.M, b.B; P = []; TAILS.clear(); tailbones(b, 5); T, T2, D = M['torso'], M['torso2'], M['mantle']; TC = T2.c; ix = b.names.index; loop = lambda n: np.linspace(0, 1, n); ac = lambda n: np.linspace(0, 2 * pi, n, endpoint=False)
    def add(*q):
        for x in q: P.extend(x if isinstance(x, list) else [x])
    def pair(q):
        for x in (q if isinstance(q, list) else [q]): P.extend([x, flip_x(x)])
    def other(q):
        """왼쪽에 만든 것을 오른쪽에만 둔다"""
        for x in (q if isinstance(q, list) else [q]): y = flip_x(x, x.name); y.mirror = None; P.append(y)
    def ring(name, S, y, off, w, h, mat, W, mod, n=20, tilt=0., dens=.8, ph=0.): a = ac(n); yy = y + tilt * sin(a + ph); p = S(a, yy, off); return sweep(name, p, flat(w, h), mat, W, mod, up=S(a, yy, off + .02) - p, closed=True, dens=dens)
    def cord(name, p, r, mat, W, mod, up=None, closed=False, n=7, dens=.8): p = np.asarray(p, float); return sweep(name, p, circ(r, n), mat, W, mod, up=np.repeat([[.31, .2, .93]], len(p), 0) if up is None else up, closed=closed, dens=dens)
    def frame(n, up=(0, 1, 0)): n = unit(np.asarray(n, float)); x = unit(np.cross(up, n)); return np.stack([x, n, np.cross(x, n)], 1)
    def stripes(q, n, sk=0., burn=0., a0=0.):
        """천막 줄무늬 좌표: 정수마다 붉은 폭과 크림색 폭이 바뀐다. burn 은 단이 탄 정도"""
        for x in q:
            x.A['stp'] = a0 + x.A['u'] * n + sk * x.A['v']; x.A['stw'] = np.maximum(x.A['L'] / n, .004)
            if burn: x.A['burn'] = burn * ss(.25, .80, x.A['v'])
        return q
    def valance(name, fn, h, W, seed, n, sk=0., a0=0., gone=.30, out=.004, mod='outfit'):
        """천막 처마처럼 줄무늬 한 폭마다 혀 모양으로 내려온 단. 군데군데 타서 짧아졌다"""
        nu = n * 4 + 1; r = np.random.default_rng(seed); g = r.uniform(0, 1, n + 2); e = 1e-3
        def f(u, v): p = fn(u, 0 * u + 1.); d = unit(p - fn(u, 0 * u + .96)); n_ = unit(np.cross(fn(clamp(u + e), 0 * u + 1.) - fn(clamp(u - e), 0 * u + 1.), d)); return p + n_ * out + unit(d * .35 + np.array([0, -1., 0])) * (h * v)[..., None]
        def cut(A): t = A['u'] * n + sk + a0; i = clamp(np.floor(t - a0 - sk + 1e-6), 0, n + 1).astype(int); return h * (.40 + .56 * abs(sin(pi * t)) ** .65) * np.where(g[i] < gone, .55, 1.) - h * .16 * rag(A['u'], seed + 1, nu) - A['sv']
        q = torn(name, f, loop(nu), np.array([0, .5, 1]), cut, 'tent', W, mod, .0028, .85)
        for x in q[:2]: x.A['d'] = np.maximum(cut(x.A), 0)                                     # 성긴 그물이라 단까지의 거리를 식으로 잰다
        for x in q: x.A['stp'] = a0 + sk + x.A['u'] * n; x.A['stw'] = np.maximum(x.A['L'] / n, .004); x.A['burn'] = np.where(g[clamp(np.floor(x.A['u'] * n + 1e-6), 0, n + 1).astype(int)] < gone, .75, .22)
        return q
    def eyelets(name, x, at, r=.0125):
        """천 가장자리에 박은 쇠고리 구멍. 가장 가까운 꼭짓점의 가중치를 그대로 따른다"""
        nn = normals(x.V, x.F); nn = nn * np.sign((nn * x.N).sum(1).sum()); k = [int(np.argmin((x.A['u'] - u) ** 2 + (x.A['v'] - v) ** 2)) for u, v in at]
        q = scatter(name, revolve(name, [(1.06, -.10), (1.02, .20), (.84, .30), (.62, .16), (.56, .02), (3e-4, .0)], np.zeros(3), np.eye(3), 'eyelet', 'body7', 'outfit', 9, dens=2.), [(x.V[i] + nn[i] * .0012, axes(nn[i]), r) for i in k]); q.W = x.W if isinstance(x.W, str) else np.repeat(x.W[k], len(q.V) // len(k), 0); return q
    # ───── 몸통: 낡은 검은 새틴 곡예복
    def vest(u, v):
        a = lerp(0, 2 * pi, u); sd = np.exp(-((np.minimum(abs(a - pi / 2), abs(a - 3 * pi / 2))) / .42) ** 2); y = lerp(.0, .405 - .178 * sd, v); return T(a, y, .0072 + .0012 * sin(a * 7 + y * 26) * (1 - ss(.2, .32, y)) + .0018 * sin(y * 52 + 3 * sin(a * 2)) * sd)
    add(sheet('vest', vest, loop(49), loop(13), 'satin', 'body', 'outfit', .003, back=False, hem=(0, 0, 0, 0), dens=.7))
    add(sheet('yoke', lambda u, v: D(-u * 2 * pi, lerp(1.04 + .14 * abs(sin(u * 2 * pi)) ** 2, .24, v), lerp(.0085, .0125, ss(0, .4, v)) + .0012 * sin(u * 2 * pi * 9 + v * 6) * (1 - v)), loop(41), loop(8), 'satin', 'body7', 'outfit', .003, back=False, hem=(0, 0, 0, 0), dens=.7))
    # 골반을 덮는 곡예복 아랫단: 옆이 높게 파였다
    add(sheet('brief', lambda u, v: T2(u * 2 * pi, lerp(-.118 + .085 * abs(sin(u * 2 * pi)) ** 1.6, .03, v), .0085 + .0012 * sin(u * 2 * pi * 9 + v * 6)), loop(41), loop(6), 'satin', 'body7', 'outfit', .003, hem=(0, 0, 1, 0), dens=.7)[:2])
    # 세운 깃
    def col(a, y, o): t = (np.asarray(y) - .455) / .085; f = np.exp(-(np.minimum(a % (2 * pi), 2 * pi - a % (2 * pi)) / .9) ** 2); r1, r2 = lerp(.084, .064, clamp(t) ** .7) + .006 * clamp(t) ** 3, lerp(.078, .062, clamp(t) ** .7) + .006 * clamp(t) ** 3 + .006 * f; return np.stack([sin(a) * (r1 + o), y + 0 * a, cos(a) * (r2 + o) - .002], -1)
    add(sheet('collar', lambda u, v: (lambda a: col(a, lerp(.440 + .026 * abs(sin(a)), .520 - .022 * np.exp(-((np.minimum(a, 2 * pi - a)) / .75) ** 2), v), 0 * a))(lerp(.10, 2 * pi - .10, u)), loop(31), loop(5), 'satin', {'neck': .35, 'chest': .65}, 'hood', .004, hem=(1, 1, 0, 1)))
    # ───── 허리를 조이는 가죽 코르셋: 앞과 뒤를 끈으로 엮었다
    co = lambda a, y, o: T2(a, y, o)
    pair(panel('corset', co, .085, pi - .10, lambda u: .020 - .022 * np.exp(-(u / .16) ** 2) + .010 * sin(pi * u), lambda u: .212 + .030 * np.exp(-((u - .30) / .20) ** 2) - .012 * ss(.6, 1, u), .0105, .0045, .004, 24, 7, 'corset', 'body7', 'outfit', relief=lambda u, v, x, y: .0032 * np.exp(-((np.mod(u * 7, 1) - .5) / .11) ** 2) * ss(0, .08, v) * ss(1, .92, v), dens=.9))
    def lace(name, a0, w, y0, y1, n, off, r=.0032):
        for s in (1, -1):
            t = loop(n * 2 + 1); k = np.arange(n * 2 + 1); a = a0 + s * w * np.where(k % 2, 1, -1); q = T2(a, lerp(y0, y1, t), off + 0 * t); q = np.concatenate([[q[i], (q[i] + q[i + 1]) / 2 + (s * (1 if i % 2 else -1) * .0016 + .0015) * unit(q[i] * [1, 0, 1])] for i in range(len(q) - 1)] + [q[-1:]]); x = cord(f'{name}{s}', q, r, 'cordw', 'body7', 'outfit', up=unit(q * [1, 0, 1]), n=5, dens=.7); add(x)
    lace('lacef', 0., .135, .030, .200, 6, .0165); lace('laceb', pi, .160, .040, .190, 5, .0165)

    # ───── 비스듬히 감은 천막 천: 오른 어깨 → 왼 골반
    yc = lambda a: .222 - .150 * sin(a) + .012 * cos(a)
    def swag(u, v):
        a = lerp(2 * pi, 0, u) + 1.2; k = v; w = .058 + .012 * sin(a + .6); y = yc(a) + (.5 - k) * 2 * w; fo = abs(sin(k * pi * 4.5 + .55 * sin(a * 2 + 1) + .5 * sin(a * 3))) ** .75; return T2(a, np.minimum(y, .405), .013 + .0145 * fo * ss(0, .12, k) + .004 * sin(a * 4 + k * 5) + .006 * k)
    q = sheet('swag', swag, loop(61), loop(16), 'tent', 'body7', 'outfit', .004, back=False, hem=(0, 0, 1, 1), dens=.75); add(stripes(q, 12, .55, .45))
    add(valance('fr_swag', swag, .036, 'body7', 3, 12, .55))
    # ───── 어깨 막: 목에서 갈라져 오른쪽은 팔까지 길게, 왼쪽은 짧게. 뒤에서는 두 번 늘어진 천막 자락이다
    A1 = np.array([[0, 1.20], [.45, 1.36], [1.0, 1.60], [1.57, 1.80], [2.2, 1.42], [2.65, 1.62], [3.14, 1.14], [3.65, 1.52], [4.15, 1.20], [4.71, 1.04], [5.2, .86], [5.72, .60]]); tb = lambda a: (lambda x: spline(A1[:, 1:], x)[..., 0])(np.interp(a, A1[:, 0], np.linspace(0, 1, len(A1))))
    def cape(u, v):
        a = lerp(.30, 5.72, u); t0 = .47 + .05 * cos(a); t1 = tb(a); t = lerp(t0, t1, v); bk = np.exp(-((a - pi) / 1.0) ** 2); g = np.exp(-((a - pi) / .16) ** 2) + np.exp(-((a - 4.45) / .22) ** 2) + np.exp(-((a - 1.95) / .24) ** 2)
        ra = (.0060 * sin(a * 13 + 2.5 * sin(a * 2)) + .0035 * sin(a * 23 + v * 3)) * ss(.0, .5, v); sw = .0095 * abs(sin(v * pi * 3.5 + .4 * sin(a * 3))) * ss(.02, .2, v) * clamp(.35 + bk)
        return D(a, t, .017 + .012 * v + .036 * bk * ss(.1, .75, v) + ra + sw - .012 * g * v)
    s = sheet('cape', cape, loop(75), np.r_[0, .04, np.linspace(.12, .97, 11), 1], 'tent', 'body7', 'outfit', .005, back=True, hem=(1, 1, 0, 1), dens=.75); s[1].mat = 'lining'; [x.uv.__setitem__((slice(None), 0), x.A['u'] * 1.05) for x in s[:2]]; add(stripes(s, 13, 0., .8)); add(valance('fr_cape', cape, .046, 'body7', 5, 13)); add(eyelets('eyecape', s[0], [((i + .5) / 13, .90) for i in (4, 6, 8)]))
    # ───── 활공할 때 펴지는 두 폭의 막: 등에서 부챗살로 퍼진다. 접히면(가로 .16배) 주름이 모여 늘어진 천막 자락이 된다. 주름 두 개가 줄무늬 한 폭이다
    NP = 8; Rf = lambda u: lerp(.905, .600, ss(.15, 1.05, u)) + .02 * sin(u * 9)
    def fan(u, v, o=0.):
        th = lerp(.13, -1.40, u); r = lerp(.055, 1, v) * Rf(u); k = r / .9; x = r * cos(th); y = r * sin(th) - .235 * (x / .9) ** 2; pl = 2 * abs(np.mod(u * NP + .5, 1) - .5) * 2 - 1; pl = pl * (1.35 - .35 * pl ** 2); return WP + np.stack([x, y, -.006 - .036 * sin(pi * clamp(k) ** .85 * .80) - (.004 + .014 * k) * pl - o], -1)
    fan_ = lambda u, v: fan(1 - u, v)                                                        # 천의 겉이 등 뒤쪽을 본다
    def fcut(A): A = {**A, 'u': 1 - A['u']}; return np.minimum.reduce([(1 - A['v']) * Rf(A['u']) * .945 - .010 - .055 * rag(A['u'], 11, 41) - .030 * (abs(np.mod(A['u'] * NP, 1) - .5) * 2) ** 2, *[inside(A['u'], A['v'], [(u0 + r * k * sin(t) / 1.0, v0 + r * k * cos(t) * 1.1) for t, k in zip(np.linspace(0, 2 * pi, 9, endpoint=False), np.random.default_rng(int(u0 * 100)).uniform(.55, 1.15, 9))]) * .8 for u0, v0, r in ((.30, .74, .045), (.62, .66, .040), (.80, .80, .034))]])
    s = torn('fan', fan_, loop(NP * 5 + 1), np.r_[0, .10, np.linspace(.24, .78, 5), np.linspace(.83, 1, 6)], fcut, 'tentf', {'wingL': 1}, 'armor', .004, .50, 'liningf')
    for q in s: q.A['burn'] = np.ones(len(q.V)); q.A['rdg'] = -(2 * abs(np.mod(q.A['u'] * NP + .5, 1) - .5) * 2 - 1); lin_ = q.A['inn'].max() > .5; e_ = ss(.07, .01, np.minimum(q.A['u'], 1 - q.A['u']))[:, None]; q.N = unit(q.N * lerp(.8, 1. if lin_ else 2.6, e_) ** [1, 0, 0] + [0, -.90 if lin_ else -.45, 0])         # 주름 옆면이 게임의 윤곽빛을 받아 줄무늬가 되지 않게 눕힌다. 명암은 그림이 맡는다
    pair(stripes(s, 4, 0., 0., 1.)); t = loop(26); e = fan(0 * t, lerp(.0, .985, t)) + [0, .006, -.004]; pair(cord('fanrope', e, .0085, 'rope', {'wingL': 1}, 'armor', dens=.7))
    for i, t in enumerate((.20, .38, .55, .71, .86)): o = fan(np.array(.004), np.array(t)) + [0, .002, -.004]; a = ac(9); x = cord(f'fanring{i}', o + np.stack([0 * a + .002 * sin(a), cos(a) * .017, sin(a) * .017], -1), .0032, 'brass', {'wingL': 1}, 'armor', up=np.repeat([[1., 0, 0]], 9, 0), closed=True, n=5, dens=.6); x.mirror = 'fanring0' if i else None; add(x); y = flip_x(x); y.mirror = 'fanring0'; add(y)
    # ───── 등 가운데: 도르래, 어깨에서 내려와 허리를 묶는 밧줄
    CW = {'chest': 1}; o = np.array([0, .228, -.152]); R = frame((0, 0, -1)); a = ac(28)
    add(revolve('wheel', [(.0070, .0085), (.0120, .0085), (.0140, .0045), (.0290, .0036), (.0325, .0070), (.0400, .0066), (.0350, .0), (.0400, -.0066), (.0325, -.0070), (.0100, -.006)], o, R, 'brass', CW, 'armor', 28, dens=1.4), revolve('axle', [(.0160, .0120), (.0160, .0160), (.0115, .0188), (3e-4, .0198)], o, R, 'gas', CW, 'armor', 12))
    def plate(name, w, h, y, z, th, nu, nv, rnd_=1.): S_ = lambda a, q, o_: np.stack(np.broadcast_arrays(a, o[1] + q, o[2] - z - o_), -1); add(panel(name, S_, -w, w, lambda u: y - h + .45 * w * abs(2 * u - 1) ** 2 * rnd_, lambda u: y + h - .45 * w * abs(2 * u - 1) ** 2 * rnd_, 0., th, .002, nu, nv, 'brass', CW, gap=.002, dens=1.3))
    plate('cheek', .0095, .050, .012, .0095, .0035, 5, 9)
    plate('yoket', .026, .0085, .064, -.004, .016, 6, 2, .3); add(cord('hook', o + np.stack([.013 * sin(a[:14]) * 1., .082 + .013 * cos(a[:14]) * 1., 0 * a[:14]], -1), .0038, 'brass', CW, 'armor', up=np.repeat([[0, 0, 1.]], 14, 0), n=6))
    # 도르래를 지나는 밧줄: 왼 어깨 → 바퀴 → 허리 매듭
    add(cord('ropeL', spline(np.array([[.150, .392, -.140], [.105, .345, -.158], [.070, .290, -.160], [.045, .255, -.154], [.0395, .225, -.153], [.026, .160, -.130], [.010, .090, -.122], [.004, .045, -.140]]), loop(26)), .0085, 'rope', 'spine3', 'armor', dens=.8), cord('ropeR', spline(np.array([[-.150, .392, -.140], [-.105, .345, -.158], [-.070, .290, -.160], [-.045, .255, -.154], [-.0395, .225, -.153], [-.026, .160, -.130], [-.010, .090, -.122], [-.004, .045, -.140]]), loop(26)), .0085, 'rope', 'spine3', 'armor', dens=.8))
    # 허리를 두 번 감은 밧줄
    for i, (y, tl, of, r) in enumerate(((.026, .012, .0185, .0095), (.048, -.010, .0200, .0090))): a = ac(42); yy = y + tl * sin(a + .5); p = T2(a, yy, of); add(cord(f'girdle{i}', p, r, 'rope', 'body7', 'outfit', up=T2(a, yy, of + .02) - p, closed=True, dens=.8))
    for i, (x, y, z, r) in enumerate(((.012, .050, -.142, .017), (-.014, .040, -.140, .016), (.002, .026, -.145, .015))): k = np.linspace(-pi / 2, pi / 2, 7); add(revolve(f'knot{i}', [(max(r * cos(t), 2e-4), r * .8 * sin(t)) for t in k], (x, y, z), frame((.4 - .5 * i, .9, .3 * i)), 'rope', 'body7', 'outfit', 10, dens=.8))

    # ───── 허리 아래로 갈라져 늘어진 찢어진 천막: 왼뒤는 길고 오른뒤는 짧다. 가운데는 천막 문처럼 벌어진다
    def drop(a0, a1, y1, flare, seed, k, off, part=0., amp=1., y0=.040):
        """허리에서 늘어진 무거운 막 한 폭. 세로로 굵은 주름. part: 내려갈수록 가운데 가장자리가 벌어지는 각"""
        def f(u, v):
            y = lerp(y0, y1, v); d = y0 - y; a = lerp(a0 + part * ss(.05, 1., d), a1, u); r0 = T2.rad(a, np.maximum(y, -.04)); x = u * k * 2 * pi + seed; w = cos(x + .5 * sin(d * 3 + seed)) + .35 * cos(2 * x + 1 + d * 2); fo = amp * .040 * ss(.06, .30, d) * (.55 + .7 * d) * w
            r = r0 + .010 + off + .014 * ss(0, .1, d) + flare * d ** 1.15 + fo * .72; aa = a + .02 * sin(d * 6 + seed) * d; return np.stack([sin(aa) * r, y, cos(aa) * r * (1 - .06 * d) + TC(np.maximum(y, -.02))[1]], -1)
        return f
    def tail(t, name, f, nu, nv, S, share, seed, tear=.12, holes=(), new=True, mat='tent', dens=.62, lin='lining'):
        q = f(np.array([.5, .5]), np.array([0, 1.])); TAILS.append((t, 'pelvis', q[0], q[1])) if new else None; row = next(x for x in TAILS if x[0] == t)
        cut = lambda A: np.minimum.reduce([(A['H'] - A['sv']) - tear * rag(A['u'], seed, 27) + .004, *[inside(A['su'] / 1. - A['L'] / 2, A['sv'], [(x0 + r * k * sin(z), y0 + r * 1.7 * k * cos(z)) for z, k in zip(ac(9), np.random.default_rng(int(abs(x0) * 1e3) + seed).uniform(.5, 1.2, 9))]) for x0, y0, r in holes]])
        s = torn(name, f, loop(nu), np.r_[0, .03, np.linspace(.09, .82, nv - 7), np.linspace(.86, 1, 5)], cut, mat, None, 'outfit', .0045, dens, lin)
        for x in s: x.A['burn'] = np.ones(len(x.V)); x.A['rdg'] = cos(x.A['u'] * f.k * 2 * pi + f.seed + .5 * sin(x.A['sv'] * 3 + f.seed)) * ss(.03, .2, x.A['sv'])
        for x in s[:2]: g = x.V - np.stack([0 * x.V[:, 0], 0 * x.V[:, 0], TC(np.maximum(x.V[:, 1], -.02))[1]], -1); g = unit(g * [1, 0, 1] + [0, .012, 0]); sg = np.sign((x.N * g).sum(1).mean()); x.N = unit(x.N * .6 + g * sg * .5 + (np.outer(np.maximum(-g[:, 2], 0), [0, 0, -.45]) + [0, -.25, 0] if sg > 0 else [0, -.55, -.25 * (t in ('t2', 't3'))]))     # 주름 옆면의 줄무늬 윤곽빛을 줄인다
        stripes(s, *NS[t]); drape(b, s, row, S, share); add(s); return s
    def mk(*a, **k): f = drop(*a, **k); f.k, f.seed = a[5], a[4]; return f
    NS = {'t0': (4, .35), 't1': (4, -.30, 0., 1.), 't2': (4, .25), 't3': (3, 0.)}
    sh = lambda V: .34 * ss(-.1, -.5, V[:, 1])
    q0 = tail('t0', 'tail_bl', mk(pi - .03, pi - 1.22, -.880, .175, .4, 2.6, .006, part=-.34), 29, 16, 'L', sh, 21, .15, ((.03, .60, .024), (-.09, .72, .018)))
    q1 = tail('t1', 'tail_br', mk(pi + 1.18, pi + .03, -.700, .185, 1.9, 2.4, .006, part=0.), 27, 15, 'R', sh, 34, .17, ((.05, .44, .022),))
    q2 = tail('t2', 'tail_sl', mk(2.02, .74, -.640, .165, 2.6, 2.3, .012), 25, 14, 'L', lambda V: .45 * ss(-.05, -.4, V[:, 1]), 47, .13, ((-.02, .42, .018),))
    tail('t3', 'tail_sr', mk(2 * pi - 1.00, 2 * pi - 1.98, -.420, .19, 3.7, 1.9, .012), 22, 11, 'R', lambda V: .45 * ss(-.05, -.4, V[:, 1]), 58, .12)
    add(eyelets('eyebl', q0[0], [(.94, .24), (.94, .42), (.94, .60), (.06, .30), (.06, .52)]), eyelets('eyebr', q1[0], [(.06, .24), (.06, .44), (.94, .34)]), eyelets('eyesl', q2[0], [(.10, .30), (.10, .52)]))
    # 허리 위에 덧두른 짧은 천막 처마: 두 번 늘어진 자락
    hb = lambda a: .155 + .050 * sin(a) + .060 * abs(sin((a - .3) * 1.5)) ** 1.2
    def pann(u, v): a = lerp(2 * pi - .95, .62, u); h = hb(a); y = .046 - h * v; r = T2.rad(a, np.maximum(y, -.04)); d = .046 - y; fo = abs(sin(v * pi * 3.2 + .5 * sin(a * 3))) ** .8; q = r + .029 + .21 * d + .012 * fo * ss(0, .1, v) + .005 * sin(a * 17 + 2 * sin(a * 3)) * ss(0, .08, d); return np.stack([sin(a) * q, y, cos(a) * q + TC(np.maximum(y, -.02))[1]], -1)
    s = sheet('pannier', pann, loop(63), np.r_[0, .05, np.linspace(.16, .96, 7), 1], 'tent', 'body7', 'outfit', .004, back=True, hem=(1, 1, 0, 1), dens=.7); s[1].mat = 'lining'; s[0].N = unit(s[0].N + np.outer(np.maximum(-s[0].N[:, 2], 0), [0, 0, -.35]) + [0, -.45, 0]); s[1].N = unit(s[1].N + [0, -.90, 0]); add(stripes(s, 11, 0., .8, 1.)); add(valance('fr_pann', pann, .046, 'body7', 9, 11, 0., 1.)); add(eyelets('eyepan', s[0], [((i + .5) / 11, .88) for i in (3, 4, 6, 7)]))
    # 가운데 뒤로 늘어진 밧줄 두 가닥. 끝은 풀려 헤졌다
    TAILS.append(('t4', 'pelvis', np.array([0, .040, -.150]), np.array([0, -.52, -.265])))
    def tassel(name, o, k, W, mod='outfit', d=(0, -1, 0)):
        R = frame(-np.asarray(d, float)); add(revolve(name + 'k', [(3e-4, .030 * k), (.0080 * k, .028 * k), (.0135 * k, .019 * k), (.0140 * k, .010 * k), (.0095 * k, .002 * k), (.0110 * k, -.002 * k), (.0115 * k, -.007 * k), (.0100 * k, -.010 * k)], o, R, 'rope', W, mod, 9), revolve(name + 's', [(.0095 * k, -.007 * k), (.0130 * k, -.026 * k), (.0175 * k, -.062 * k), (.0205 * k, -.088 * k), (.0100 * k, -.080 * k)], o, R, 'tassel', W, mod, 11, dens=1.1))
    for i, (x, y1) in enumerate(((.018, -.33), (-.020, -.21))): t = loop(16); add(cord(f'hang{i}', np.stack([x * (.4 + .6 * t) + .010 * sin(t * 5 + i), lerp(.036, y1, t), lerp(-.150, -.150 - .115 * (.036 - y1) / .56, t) - .012 * sin(t * pi)], -1), .0075, 'rope', 'tail:t4', 'outfit')); tassel(f'tas{i}', P[-1].V.reshape(16, -1, 3)[-1, :-1].mean(0) + [0, -.022, 0], 1.25, 'tail:t4')
    P[:] = [q for q in P]

    # ───── 다리: 새틴 타이츠, 종아리에 감은 색 바랜 비단 끈, 허벅지의 공중 곡예용 가죽띠
    G, K = M['thigh'], M['shin']
    def leg(a, s, o): k = ss(.35, .47, s)[..., None]; return G(a, -s, o) * (1 - k) + K(a, mh.TH - s, o) * k
    def pants(u, v):
        a = u * 2 * pi + pi; s = lerp(.560, .030, v); kn = np.exp(-((s - .43) / .06) ** 2); o = .0050 + .0040 * ss(.05, .25, s) + (.0016 * sin(a * 5 + 21 * s) + .0040 * kn * abs(sin(s * 70 + 1.3 * sin(a))) * (.5 - .5 * cos(a))) * (1 - .75 * ss(.450, .485, s)); p = leg(a, s, o); p[..., 0] = np.maximum(p[..., 0], .003); return p
    pair(sheet('pants', pants, loop(25), loop(20), 'satin', 'body7', 'legs', .003, back=False, hem=(0, 0, 0, 0), dens=.65))
    def wound(name, S, y0, y1, N, off, W, mod, nu=17, bump_=.0040, ph=0., dens=.9):
        """나선으로 감은 비단 끈: 감긴 줄마다 아랫줄을 덮는 턱이 진다"""
        rows = np.concatenate([np.arange(N)[:, None] + [.03, .5, .97]]).ravel() / N; rows = np.r_[0, rows, 1]; pitch = (y1 - y0) / N
        s = sheet(name, lambda u, v: S(u * 2 * pi + pi + ph, y0 + (y1 - y0) * v - (u - .5) * pitch * lerp(.2, 1, ss(0, .12, v) * ss(1, .88, v)), off + bump_ * np.mod(v * N, 1) + .0009 * sin(u * 13 + v * 40)), loop(nu), rows, 'wrap', W, mod, .003, back=False, hem=(0, 0, 0, 0), dens=dens); s[0].A['fv'] = np.mod(s[0].A['v'] * N, 1); s[0].A['fn'] = s[0].A['v'] * N; return s
    pair(wound('wrap', K, -.405, -.070, 11, .0072, 'body', 'legs'))
    def helix(name, S, a0, turns, y0, y1, off, w, W, mod, n=30, mat='ribbon', th=.0022): t = loop(n); a = a0 + turns * 2 * pi * t; y = lerp(y0, y1, t); p = S(a, y, off); return sweep(name, p, flat(w, th), mat, W, mod, up=S(a, y, off + .03) - p, dens=.9)
    pair(helix('xwrapA', K, .2, 1.5, -.395, -.085, .0125, .015, {'knL': 1}, 'legs')); pair(helix('xwrapB', K, -.2, -1.5, -.395, -.085, .0140, .015, {'knL': 1}, 'legs')); pair(ring('kneetie', K, -.080, .0130, .016, .0035, 'ribbon', {'knL': 1}, 'legs', 22, .004))
    def loose(name, o, L, w, dr, W, mod, seed=0., side=(0, 0, 1)):
        """끈의 풀린 끝"""
        dr = np.asarray(dr, float); side = np.asarray(side, float); f = lambda u, v: np.asarray(o) + (v * L)[..., None] * np.array([0, -1., 0]) + dr * (L * (.35 * v + .25 * v * v))[..., None] + side * ((u - .5) * w * (1 + .3 * v) + .010 * sin(v * 6 + seed) * v)[..., None] + dr * (.006 * sin(v * 9 + seed) * v)[..., None]
        return torn(name, f, loop(5), loop(8), lambda A: (1 - A['v']) * L - .025 * abs(A['u'] - .35), 'ribbon', W, mod, .0016, .8)
    ko = K(np.array(1.75), np.array(-.080), np.array(.0165)); pair(loose('ktail1', ko, .125, .016, (.45, 0, -.25), {'knL': 1}, 'legs')); pair(loose('ktail2', ko + [-.004, .002, -.010], .085, .015, (.30, 0, -.6), {'knL': 1}, 'legs', 2.))
    k = np.linspace(-pi / 2, pi / 2, 5); pair(revolve('kknot', [(max(.0105 * cos(t), 2e-4), .0085 * sin(t)) for t in k], ko + [.001, 0, 0], frame((1, .2, -.2)), 'ribbon', {'knL': 1}, 'legs', 9))
    ha = lambda nm, y, w, tl, ph: pair(ring(nm, G, y, .0105, w, .0040, 'strap', 'body7', 'legs', 26, tl, ph=ph)); ha('harn0', -.150, .024, .030, 1.2)
    p = np.stack([T2(np.array(1.25), lerp(.03, -.05, t), .020) if t < .5 else G(np.array(1.05), np.array(lerp(-.02, -.115, (t - .5) * 2)), np.array(.0135)) for t in loop(9)]); pair(sweep('harnv', p, flat(.020, .0038), 'strap', 'body7', 'legs', up=np.stack([p[:, 0] * 0 + 1, 0 * p[:, 0], 0 * p[:, 0] + .35], -1), dens=.8))
    ho = G(np.array(1.05), np.array(-.128), np.array(.0165)); hn = G(np.array(1.05), np.array(-.128), np.array(.04)) - ho; hR = frame(hn); a = ac(14); pair(cord('harnring', ho + np.outer(cos(a), hR[:, 0]) * .0175 + np.outer(sin(a), hR[:, 2]) * .0175, .0032, 'brass', 'body7', 'legs', up=np.repeat(unit(hn)[None], 14, 0), closed=True, n=6))
    # 얇은 가죽 곡예화: 공용 장화 발을 얇은 밑창으로 고친다
    ft = foot(b); fl = b.H['floor']; s_ = ft[1]; xz = s_.V[:, [0, 2]]; dv = np.linalg.svd(xz - xz.mean(0))[2][0]; dv = dv * np.sign(dv[1]); lt = np.array([dv[1], -dv[0]]); tv = .5 - .5 * cos(s_.A['u'] * 2 * pi); g_ = loop(21); mid = np.array([(lambda z: (z.min() + z.max()) / 2)((xz @ lt)[abs(tv - g) < .06]) for g in g_])
    for q in ft:
        h = q.V[:, 1] - fl; t = tv if q is s_ else q.A['v']; x_ = q.V[:, [0, 2]] @ lt; m_ = np.interp(t, g_, mid); k = .48 * ss(.62, 1, t) + .14; q.V[:, [0, 2]] += np.outer((m_ - x_) * k, lt); q.V[:, 1] = fl + np.where(h < .030, h * .42, h * .92 - .0150) + .008 * ss(.80, 1, t) ** 2; q.dens = .8
    pair(ft); FT, Lt = bootmap(ft[0])
    for k, (t0, t1) in enumerate(((.30, .60), (.62, .32))): a = np.linspace(-1.5, 1.5, 13) * (1 if k == 0 else -1); t = lerp(t0, t1, loop(13)); q = FT(a, Lt(t), .0016 - .003 * ss(1.2, 1.5, abs(a))); pair(sweep(f'shoerib{k}', q, flat(.012, .0024), 'ribbon', 'foot', 'legs', up=FT(a, Lt(t), .03) - FT(a, Lt(t), 0), dens=.9))
    a = ac(20); q = K(a, 0 * a - .402, .0120); pair(sweep('ankletie', q, flat(.016, .003), 'ribbon', {'knL': .6, 'anL': .4}, 'legs', up=K(a, 0 * a - .402, .03) - q, closed=True))

    # ───── 팔: 몸에 붙는 새틴 소매, 왼 어깨의 주름 잡은 소매 머리, 팔뚝과 손바닥에 감은 비단 끈
    F, U = M['farm'], M['uarm']; o_ = pi / 2
    def arm(a, s, o): r = np.minimum(U.rad(a, -s), .058) + o; p = np.stack([sin(a) * r, -s + 0 * a, cos(a) * r], -1) @ U.R.T + U.p; k = ss(.23, .33, s)[..., None]; return p * (1 - k) + F(a, mh.UA - s, o) * k
    def sleeve(u, v): a = u * 2 * pi + pi; s = lerp(.375, .040, v); e = np.exp(-((s - .29) / .06) ** 2); return arm(a, s, .0060 + .0020 * sin(a * 3 + s * 30) + .0045 * e * abs(sin(s * 80 + sin(a))) + .0030 * sin(s * 60 + 2 * sin(a * 2)) * ss(.2, .06, s) - .0045 * ss(.310, .335, s) - .0035 * e * ss(.310, .335, s))
    pair(sheet('sleeve', sleeve, loop(25), loop(20), 'satin', 'body7', 'arms', .003, back=False, hem=(0, 0, 0, 0), dens=.7))
    def puff(u, v): a = u * 2 * pi + pi; s = lerp(.150 + .020 * maxi(cos(a - o_)), .030, v); return arm(a, s, .012 + .024 * sin(pi * clamp(v * 1.02) ** .8) ** .8 + .0045 * sin(a * 12 + 2 * sin(a * 2)) * sin(pi * v) ** .5)
    maxi = lambda x: np.maximum(x, 0) ** 2
    pf = sheet('puff', puff, loop(49), loop(8), 'satin', 'body7', 'arms', .003, hem=(0, 0, 1, 0), dens=.8)[:2]; pf[0].N = unit(pf[0].N + [0, -.30, 0]); add(pf); add(ring('puffcord', lambda a, y, o: arm(a, -y, o), -.152, .0110, .010, .0065, 'rope', 'body7', 'arms', 24, .010, ph=1.57))
    pair(wound('armwrap', F, -.262, -.040, 8, .0062, {'elL': 1}, 'arms', 17, .0036, o_, 1.05)); pair(helix('xarm', F, .3, 1.6, -.250, -.052, .0112, .013, {'elL': 1}, 'arms', 28)); pair(ring('elbowtie', F, -.045, .0115, .014, .0032, 'ribbon', {'elL': 1}, 'arms', 18, .003))
    eo = F(np.array(o_ + .9), np.array(-.045), np.array(.0150)); pair(loose('atail1', eo, .095, .014, (.30, 0, -.5), {'elL': 1}, 'arms', 1., (1, 0, .2))); k = np.linspace(-pi / 2, pi / 2, 5); pair(revolve('aknot', [(max(.0090 * cos(t), 2e-4), .0075 * sin(t)) for t in k], eo, frame(F(np.array(o_ + .9), np.array(-.045), np.array(.05)) - eo), 'ribbon', {'elL': 1}, 'arms', 9))
    HD = M['hand']; pair(ring('palm0', HD, -.052, .0042, .018, .0022, 'ribbon', {'wrL': 1}, 'arms', 22, .008)); pair(ring('palm1', HD, -.030, .0046, .017, .0022, 'ribbon', {'wrL': 1}, 'arms', 22, -.010)); pair(ring('cuff', F, -.256, .0085, .020, .0032, 'ribbon', {'elL': .55, 'wrL': .45}, 'arms', 18, .004))

    # ───── 도자기 가면: 눈을 감은 고전 조각상의 얼굴. 왼쪽 눈 둘레 한 조각이 떨어져 나갔다
    f2 = {k: v for k, v in spec().items() if not k.startswith(('eyes/', 'nose/', 'eyebrows/', 'cheek/', 'chin/', 'head/head-in', 'head/head-fat'))}; f2.update({'nose/nose-width1-decr': .55, 'nose/nose-width2-decr': .55, 'nose/nose-width3-decr': .45, 'nose/nose-point-width-decr': .55, 'nose/nose-nostrils-width-decr': .5, 'mouth/mouth-lowerlip-volume-incr': .45, 'mouth/mouth-upperlip-volume-incr': .35, 'mouth/mouth-scale-horiz-decr': .25, 'mouth/mouth-cupidsbow-incr': .4, 'chin/chin-width-decr': .15}); V2 = mh.human(f2, W)['V'].copy()
    for t in ('eye-left-closure', 'eye-right-closure'):
        for race in ('caucasian', 'asian'): i, dl = mh.target(f'expression/units/{race}/{t}'); V2[i] += dl * .5 * b.H['s']
    hf = b.T[(b.V[b.T][:, :, 1] > .47).all(1)]; hf = hf[(abs(V2[hf][:, :, 0]) < .13).all(1)]; tr = bvh(V2, hf); nA, nY = 241, 201; Ag = np.linspace(-1.75, 1.75, nA); Ys = np.linspace(.47, .75, nY); R0 = np.full((nY, nA), .03)
    for i, y in enumerate(Ys):
        for j, q in enumerate(Ag): h = tr.ray_cast((sin(q) * .3, y, cos(q) * .3 + .035), (-sin(q), 0, -cos(q)), .3); R0[i, j] = R0[i, j] if h[0] is None else .3 - h[3]
    Rh = np.full((nY, nA), .03); th = bvh(b.V, hf)
    for i, y in enumerate(Ys):
        for j, q in enumerate(Ag): h = th.ray_cast((sin(q) * .3, y, cos(q) * .3 + .035), (-sin(q), 0, -cos(q)), .3); Rh[i, j] = Rh[i, j] if h[0] is None else .3 - h[3]
    dl = np.max([np.roll(Rh, (i, j), (0, 1)) for i in (-1, 0, 1) for j in (-1, 0, 1)], 0); R1 = blur(R0, .8, .8, False) + .0072; k_ = .0016; q = (blur(dl, 1.2, 1.2, False) + .0036 - R1) / k_; R1 = R1 + k_ * np.log1p(np.exp(np.minimum(q, 30)))
    # 코 옆과 눈두덩의 패임은 남기고 살결만 고른다. 턱 밑은 안으로 말리지 않고 떨어진다
    R2 = R1.copy()
    for j in range(nY - 2, -1, -1): R2[j] = np.maximum(R1[j], R2[j + 1] - .0011 * (1 + 1.6 * ss(.535, .505, Ys[j]))) if Ys[j] < .545 else R1[j]
    k_ = ss(.550, .530, Ys)[:, None]; R1 = R1 * (1 - k_) + blur(R2, 2.5, 5, False) * k_; cc = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
    def mrad(a, y):
        y, a = np.broadcast_arrays(np.asarray(y, float), np.asarray(a, float)); i = clamp((y - .47) / .28) * (nY - 1); A = clamp((a + 1.75) / 3.5) * (nA - 1); j, k = np.minimum(np.floor(i).astype(int), nY - 2), np.minimum(np.floor(A).astype(int), nA - 2); bs = lambda t: [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6]     # 매끈한 보간: 도자기에 각이 비치지 않는다
        return sum(p * q * R1[clamp(j + m - 1, 0, nY - 1).astype(int), clamp(k + n - 1, 0, nA - 1).astype(int)] for m, p in enumerate(bs(i - j)) for n, q in enumerate(bs(A - k)))
    e_ = V2[np.unique(np.concatenate([b.H['F'][i] for i, q in enumerate(b.H['FG']) if q == 'helper-l-eye']))].mean(0); finish.eye = np.arctan2(e_[0], e_[2] - .035) * MR, e_[1]; lp = []
    for t in ('upper', 'lower'): i, dl = mh.target(f'mouth/mouth-{t}lip-volume-incr'); w = np.linalg.norm(dl, axis=1); lp.append(np.average(V2[i][:, 1], weights=w ** 3))
    finish.lip = float(np.mean(lp)); print('눈', finish.eye, '입', lp)
    def mask(u, v):
        a = lerp(-1.46, 1.46, u); e = abs(a) / 1.46; yb = .511 + .070 * e ** 1.7; yt = .742 - .020 * e ** 2; y = lerp(yb, yt, v); r = mrad(a, y); return np.stack([sin(a) * r, y, cos(a) * r + .035], -1)
    a_ = lambda A: lerp(-1.46, 1.46, A['u']); y_ = lambda A: lerp(.511 + .070 * (abs(a_(A)) / 1.46) ** 1.7, .742 - .020 * (abs(a_(A)) / 1.46) ** 2, A['v']); us = np.unique(np.r_[np.linspace(0, .22, 6), np.linspace(.22, .56, 24), np.linspace(.56, .74, 15), np.linspace(.74, 1, 7)]); vs = np.unique(np.r_[np.linspace(0, .16, 6), np.linspace(.16, .72, 34), np.linspace(.72, 1, 7)])
    s = torn('mask', mask, us, vs, lambda A: inside(a_(A) * MR, y_(A), HOLE), 'porc', {'head': 1}, 'mask', .0034, 1.9, 'biscuit'); s[2].mat = 'biscuit'
    s[1] = pick(s[1], s[1].F[(s[1].A['d'][s[1].F] < .018).any(1)])                                  # 안쪽은 깨진 틈으로 보이는 데만
    for q in s: q.A['mx'] = a_(q.A) * MR; q.A['my'] = y_(q.A)
    add(s)

    # ───── 그을린 검붉은 두건: 머리에 느슨하게 감아 뒷덜미에서 묶은 천
    prof = np.array([[.732, .138], [.762, .110], [.782, .062], [.787, .004], [.776, -.056], [.744, -.102], [.696, -.128], [.645, -.134], [.598, -.124], [.566, -.106]]); base = np.array([[.056, .494, .092], [.074, .486, .070], [.086, .482, .034], [.090, .484, -.004], [.086, .488, -.040], [.074, .492, -.070], [.056, .500, -.094], [.038, .512, -.108], [.018, .530, -.112], [.004, .545, -.108]])
    wid = np.array([.0925, .100, .106, .108, .104, .094, .081, .063, .042, .012]); hs = bvh(b.V, b.T[(b.V[b.T][:, :, 1] > .52).all(1)]); c0 = np.array([0, .62, .02])
    def clear(p): q = p.reshape(-1, 3); r = np.linalg.norm(q - c0, axis=1); n = (q - c0) / r[:, None]; h = [hs.ray_cast((c0 + d * .5).tolist(), (-d).tolist(), .5)[3] for d in n]; return np.array([9. if x is None else k - (.5 - x) for k, x in zip(r, h)]).reshape(p.shape[:-1])
    def hood(u, v):
        t = v; top = spline(prof, t); bs = spline(base, t); w = spline(wid[:, None], t)[..., 0]; s = np.sign(u - .5) + (u == .5); q = 1 - abs(2 * u - 1); w = w * (1 + .05 * s * sin(pi * t))
        T0 = np.stack([0 * w, top[..., 0], top[..., 1]], -1); k = lambda x, y: np.stack([w * x, lerp(bs[..., 1], top[..., 0], y), lerp(bs[..., 2], top[..., 1], y)], -1); dz = lambda y: np.stack([0 * w, 0 * w, -.030 * y * (1 - ss(0, .30, t))], -1)
        ctl = np.stack([bs, k(1.02, .30) + dz(1.), k(1.0, .62) + dz(.8), k(.68, .90), T0], 0); n = 4; x = q * n; i = np.minimum(np.floor(x).astype(int), n - 1); f = (x - i)[..., None]; g = lambda j: np.take_along_axis(ctl, clamp(j, 0, n).astype(int)[None, ..., None].repeat(3, -1), 0)[0]
        a0, a1, a2, a3 = g(i - 1), g(i), g(i + 1), g(i + 2); a3 = np.where((i == n - 1)[..., None], np.stack([-g(i)[..., 0], g(i)[..., 1], g(i)[..., 2]], -1) * .75 + a2 * .25, a3); p = .5 * (2 * a1 + (a2 - a0) * f + (2 * a0 - 5 * a1 + 4 * a2 - a3) * f ** 2 + (3 * a1 - a0 - 3 * a2 + a3) * f ** 3); p[..., 0] = np.maximum(p[..., 0], 0) * s
        aq, yq = np.moveaxis(spline(np.array([[1.02, .492], [1.10, .528], [1.12, .572], [1.10, .620], [1.02, .666], [.80, .702], [.45, .722], [0., .727]]), q), -1, 0); aq = np.maximum(aq, 0); rq = np.logaddexp(mrad(aq, np.maximum(yq, .530)) / .004, .062 / .004) * .004 + .0070; E_ = np.stack([s * sin(aq) * rq, yq, cos(aq) * rq + .035], -1); p = p + (E_ - p) * (ss(.20, .0, t) ** .7)[..., None]
        n_ = unit(p - c0); z = u * 2 - 1; fo = .0085 * (abs(sin(z * 9.5 + 1.6 * t + .7)) ** .7 - .5) * ss(.10, .55, t) + .0050 * (abs(sin(z * 21 + 3 * t)) ** .8 - .5) * ss(.45, .95, t) + .0070 * abs(sin(t * 15 + 2.2 * z * z)) * np.exp(-((t - .34) / .22) ** 2) + .0060 * cc(t, .012, .016) + .0045 * sin(q * 14 + t * 5) * ss(.55, .1, q)
        p = p + n_ * fo[..., None]; gap = .014 - clear(p); return p + n_ * (np.where(gap > -.02, .004 * np.log1p(np.exp(np.minimum(gap / .004, 30))), 0) * ss(.06, .25, t))[..., None]
    s = sheet('hood', hood, loop(49), np.r_[0, .012, .035, np.linspace(.08, .97, 16), .995], 'scorch', 'hood', 'hood', .005, back=True, hem=(0, 0, 1, 0), dens=.9); s[1] = pick(s[1], s[1].F[(s[1].A['v'][s[1].F] < .30).all(1)]); add(s)
    KN = np.array([0, .553, -.116])
    for j, (us_, vs_, w0, o0) in enumerate((((.17, .20, .27, .38, .50, .63, .75, .82, .78, .64, .53), (.40, .22, .10, .055, .045, .055, .12, .30, .56, .82, .97), .021, .0065), ((.90, .84, .76, .64, .50, .36, .25, .20, .26, .38, .47), (.10, .13, .15, .15, .16, .20, .30, .46, .66, .86, .97), .024, .0035))):     # 이마를 지나 매듭으로 가는 납작한 천 두 폭
        def band(u, v, us_=us_, vs_=vs_, w0=w0, o0=o0, j=j):
            C_ = lambda t: (lambda g: hood(g[..., 0], g[..., 1]))(spline(np.stack([us_, vs_], -1), clamp(t))); p = C_(v); n = unit(p - c0); t = unit(C_(v + .012) - C_(v - .012)); sd = unit(np.cross(n, t)); x = 2 * u - 1; w = w0 * (.45 + .55 * ss(0, .18, v) * ss(1, .80, v)); q = p + sd * (x * w)[..., None]
            return c0 + unit(q - c0) * (np.linalg.norm(p - c0, axis=-1) + o0 * ss(-.05, .12, v) + .0035 * sin(pi * u) ** .5 + .0030 * abs(sin(x * 4.2 + 5 * v + j)) - .002)[..., None]
        q = band(np.array([.5, .55, .5]), np.array([.4, .4, .43])); fl_ = np.cross(q[1] - q[0], q[2] - q[0]) @ (q[0] - c0) < 0; add(sheet(f'roll{j}', (lambda u, v: band(1 - u, v)) if fl_ else band, loop(9), loop(34), 'scorch', {'head': 1}, 'hood', .003, hem=(1, 1, 1, 0), dens=.9)[::2])
    for i, (x, y, z, r) in enumerate(((0, .002, -.004, .021), (.016, -.004, .002, .016), (-.015, .003, .001, .017))): k = np.linspace(-pi / 2, pi / 2, 7); add(revolve(f'hknot{i}', [(max(r * cos(t), 2e-4), r * .85 * sin(t)) for t in k], KN + [x, y, z], frame((1. - i, .5 * i, .2)), 'scorch', {'head': .6, 'neck': .4}, 'hood', 10, dens=.9))
    for i, (sx, L, w, sd) in enumerate(((.030, .300, .060, 5), (-.028, .220, .050, 8))):                       # 묶고 남은 천 두 가닥
        f = lambda u, v, sx=sx, L=L, w=w: KN + np.stack([sx * (.4 + 1.5 * v) + (.5 - u) * w * (.45 + .8 * v), -.012 - L * v, -.010 - .050 * v ** .7 - .008 * cos((u - .5) * 7 + 4 * v + i) * (.3 + v) - .006 * sin(v * 8 + i)], -1)
        s = torn(f'htail{i}', f, loop(11), loop(13), lambda A, L=L, sd=sd: (1 - A['v']) * L - .06 * rag(A['u'], sd, 9), 'scorch', None, 'hood', .003, .9)
        for q in s: k = ss(.40, .56, q.V[:, 1]); q.W = np.zeros((len(k), len(b.names))); q.W[:, ix('head')] = k * .6; q.W[:, ix('neck')] = k * .4; q.W[:, ix('chest')] = 1 - k
        add(s)
    # 천막 자락을 물린 놋쇠 고리: 오른 어깨 앞과 왼 골반
    for nm, S, a, y, of, r, wt, md in (('clasp0', D, .62, .80, .034, .021, 'body7', 'armor'), ('clasp1', T2, 1.42, .070, .046, .019, 'body7', 'armor')): o1 = S(np.array(a), np.array(y), np.array(of)); n1 = S(np.array(a), np.array(y), np.array(of + .03)) - o1; add(revolve(nm, [(r * .9, -.008), (r, -.002), (r * .96, .003), (r * .80, .0045), (r * .66, .002), (r * .5, .004), (r * .25, .006), (3e-4, .0066)], o1, frame(n1), 'brass', wt, md, 20, dens=1.5))
    tassel('tasH', o1 + [.004, -.045, .004], 1.15, 'body7')
    # ───── 점검
    TAILS.sort(key=lambda t: t[0]); assert len(TAILS) == 5
    for n, par, a, z in TAILS: assert (abs(a[0]) >= .11) == (n in ('t2', 't3')), (n, a)
    for q in P:
        assert abs(q.V).max() < .995, f'{q.name} 가 1m 를 넘는다 {abs(q.V).max(0)}'
        e = max(np.linalg.norm(q.V[q.F[:, i]] - q.V[q.F[:, (i + 1) % 3]], axis=1).max() for i in range(3)); assert e < .22, f'{q.name} 변이 길다 {e:.2f}'
    n = {}
    for q in P: k = q.name.rstrip('0123456789').split('_')[0]; n[k] = n.get(k, 0) + len(q.F)
    print(sorted(n.items(), key=lambda x: -x[1])[:16], sum(n.values())); b.worn = P; finish.b = b; return P

def face(b):
    import skin
    h = skin.head(b); return [pick(h, h.F[((h.V[h.F][:, :, 2] > .030) | (h.V[h.F][:, :, 1] < .555)).any(1)])] + skin.eyes(b)

def under(b):
    import skin
    by = {p.name: p for p in b.worn}; q = skin.lean(b, [by['vest'], by['pants'], by['wrap']], sleeve=[by['sleeve'], by['armwrap']])
    for p in q[:4]: p.V = p.V - p.N * .0045                                                   # 겉옷 밑의 활동복은 살에 붙여 겉으로 비집고 나오지 않게 한다
    return q

# ───────────────────────── 재질 ─────────────────────────
HAIR = (.012, .010, .011); IRIS = (1., .60, .17); SKIN = dict(scar=0., beard=0., brow=.92, strands=1., ring=.8, tone=(.470, .300, .225), lips=(.36, .15, .13))
SUIT = (.0115, .0105, .0125); GLOVE = (.020, .016, .015); EMIT = {'outfit': 1.7, 'skin': 2.0}; WEBP = 82
rgb = lambda *a: np.array(a, float)
RED, CREAM, GOLD, HEMP, SILK = rgb(.158, .0130, .0105), rgb(.320, .250, .155), rgb(.390, .258, .098), rgb(.300, .215, .118), rgb(.440, .365, .270)
MATS = ('satin', 'tent', 'tentf', 'lining', 'liningf', 'corset', 'cordw', 'rope', 'tassel', 'brass', 'eyelet', 'gas', 'wrap', 'ribbon', 'porc', 'biscuit', 'scorch', 'boot')

def tent(c, m, back=False):
    """불탄 천막: 붉은 폭과 바랜 크림색 폭을 이어 박은 두꺼운 캔버스. 접힌 등은 볕에 바랬고, 연기와 물자국이 배었고, 찢긴 단은 타서 검고 재가 묻었다"""
    P, d, ao, stp, sw = c['P'], c['d'], c['ao'], c['stp'], np.maximum(c['stw'], .004); n1 = fbm(P, 11, 4, 2); n2 = fbm(P * [1, .40, 1], 46, 3, 5); fuzz = noise(P, 900, 3); rd = c['rdg']; burn = c['burn']; low = np.maximum(c['H'] - c['sv'], 0)
    cm = ss(.0011, -.0011, (abs(np.mod(stp, 2) - 1.5) - .5) * sw + (fuzz - .5) * .0012); T = m.mix(RED, CREAM, cm); jo = (np.mod(stp + .5, 1) - .5) * sw                                             # 크림색 폭, 이음매까지의 거리
    w = sin(c['su'] * 2 * pi / .0062) * sin(c['sv'] * 2 * pi / .0062); k = .56 + .50 * n1 + .34 * (n2 - .5) + .13 * w + .20 * (fuzz - .5); k = k * (1 + .42 * np.maximum(rd, 0) - .52 * np.maximum(-rd, 0)); col = T * k[..., None]
    cr = ss(.84, .985, 1 - abs(fbm(P * [1, .5, 1], 15, 3, 12) * 2 - 1)); col = m.mix(col, m.mix(rgb(.265, .070, .048), rgb(.150, .112, .072), cm), clamp(.34 * cr + .20 * ss(.3, 1, rd) * (1 - cm)))                 # 꺾인 자리: 붉은 폭은 바래고 크림색 폭은 때가 낀다
    f = fbm(P, 17, 3, 27); col = m.mix(col, T * rgb(.55, .40, .28), clamp(m.g(f, .56, .010) * .55 + .25 * ss(.56, .60, f)))                                                                                       # 물자국
    sm = ss(.47, .78, fbm(P * [1, .42, 1], 8, 4, 41) + .40 * burn * ss(.24, .0, low) + (.10 if back else 0)); col = m.mix(col, rgb(.026, .021, .019) * (.7 + .6 * n2)[..., None], sm * .74); col = m.mix(col, col * .30, clamp(m.g(jo, 0, .0013)))
    h = .0026 * (fbm(P * [1, .5, 1], 17, 3, 3) - .5) + .0012 * cr + .00022 * w + .0009 * ss(.0075, .0060, abs(jo))
    e = d + (fbm(P, 60, 3, 9) - .5) * .050; bw = .15 + .85 * clamp(burn); ch = ss(.044, .012, e / bw) * ss(0, .3, burn); col = m.mix(col, rgb(.095, .036, .014), clamp(ss(.085, .040, e / bw) * ss(0, .3, burn) * .72)); col = m.mix(col, rgb(.0075, .0062, .0062) * (.6 + .9 * n2)[..., None], clamp(ch * .97)); ash = ss(.0060, .0010, d + (n2 - .5) * .006) * burn; col = m.mix(col, rgb(.180, .165, .150) * (.5 + .7 * n1)[..., None], ash * .55); h -= .0010 * ch
    dust = ss(-.35, -.85, P[..., 1]) * (.25 + .9 * n1); col = m.mix(col, rgb(.085, .070, .060), clamp(dust * .30)); col = col * ((.35 + .65 * ss(.08, .80, ao)) * (.50 if back else 1))[..., None]; return dict(col=np.maximum(col, 0), rough=clamp(.90 - .06 * cr + .05 * sm, .3, 1), metal=0 * d, h=h)
def silk(c, m, tint, rough=.50, stain=1., wrap=False):
    """색 바랜 비단 끈: 올이 고운 천에 그을음과 물자국"""
    P, d, ao = c['P'], c['d'], c['ao']; T = np.asarray(tint, float); n1 = fbm(P, 15, 4, 5); n2 = fbm(P, 85, 3, 2); a, b = c['su'], c['sv']; w = .5 + .5 * sin(a * 2 * pi / .0030) * sin(b * 2 * pi / .0030); slub = noise(np.stack([a * 60, b * 900, 0 * a], -1), 1, 4)
    col = T * (.62 + .50 * n1 + .16 * (w - .5) + .24 * (slub - .5) + .22 * (n2 - .5))[..., None]; st = ss(.52, .74, fbm(P, 24, 4, 31)) * stain; col = m.mix(col, T * rgb(.42, .33, .27), st * .75); so = ss(.62, .80, fbm(P * [1, .6, 1], 13, 3, 44)) * stain; col = m.mix(col, rgb(.030, .025, .024), so * .6); h = .00020 * w + .0010 * (fbm(P, 30, 3, 3) - .5); r = rough + .16 * st + .2 * so
    if wrap: f = c['fv']; e = np.exp(-(np.minimum(f, 1 - f) / .075) ** 2); tone = np.random.default_rng(5).random(64)[np.floor(c['fn'] + 1e-4).astype(int) % 64]; col = col * (.74 + .42 * tone)[..., None]; col = m.mix(col, T * .16, clamp(e * .80)); h += -.0010 * e + .0006 * sin(f * pi * 3)
    low = ss(-.60, -.95, P[..., 1]) * (.3 + n1); col = m.mix(col, rgb(.075, .062, .052), clamp(low * .55)); return dict(col=col * (.38 + .62 * ss(.1, .85, ao))[..., None], rough=clamp(r, .2, 1), metal=0 * d, h=h)

def material(mt, c, m):
    P, d, ao = c['P'], c['d'], c['ao']; n = fbm(P, 60, 3, 2); n1 = fbm(P, 14, 4, 5); z = 0 * d
    if mt in ('tent', 'tentf'): return tent(c, m)
    if mt in ('lining', 'liningf'): return tent(c, m, True)
    if mt == 'satin':                                                                      # 낡은 검은 새틴: 잔주름이 빛을 잡고 접힌 데는 닳아 회색
        cr = ss(.55, .92, 1 - abs(fbm(P * [1, .55, 1], 24, 3, 12) * 2 - 1)); cr2 = ss(.62, .95, 1 - abs(fbm(P * [.6, 1, .6], 41, 3, 17) * 2 - 1)); w = noise(P * [900, 90, 900], 1, 3); worn = ss(.56, .74, fbm(P, 19, 4, 9)); col = rgb(.0145, .0125, .0150) * (.65 + .7 * n1 + .25 * (w - .5))[..., None]; col = m.mix(col, rgb(.052, .045, .048), clamp(.30 * cr + .35 * worn)); h = .0030 * (fbm(P * [1, .5, 1], 18, 3, 3) - .5) + .0011 * cr + .0007 * cr2 + .00006 * w; return dict(col=col * (.4 + .6 * ss(.1, .85, ao))[..., None], rough=clamp(.50 + .16 * (n1 - .5) + .22 * worn - .10 * cr + .1 * w, .2, 1), metal=z, h=h)
    if mt == 'corset': return m.leather(c, (.050, .030, .024), .44)
    if mt == 'boot': return m.leather(c, (.030, .022, .019), .46)
    if mt in ('wrap', 'ribbon'): return silk(c, m, SILK if mt == 'wrap' else SILK * rgb(1.12, .98, .90), .52, 1., mt == 'wrap')
    if mt in ('rope', 'cordw'):                                                            # 꼰 밧줄: 세 가닥이 비스듬히 돈다. 때가 끼어 골은 검다
        pt, T = (.0105, HEMP) if mt == 'rope' else (.0065, SILK * .8); t = np.mod(c['sv'] / pt / 1.6 + c['u'], 1) if mt == 'rope' else np.mod(c['sv'] / pt + c['u'], 1); k = abs(sin(t * pi)) ** .6; fib = noise(np.stack([t * 14, c['sv'] * 260, 0 * t], -1), 1, 3); col = T * (.55 + .6 * n1 + .35 * (fib - .5))[..., None]; tr = ss(.50, .72, fbm(P, 22, 4, 13)); col = m.mix(col, rgb(.105, .078, .042), tr * .65); col = m.mix(col, T * .07, clamp(1 - k) ** 1.2 * .95); return dict(col=col * (.4 + .6 * ao)[..., None], rough=.80 - .08 * k + .1 * tr, metal=z, h=.0016 * k + .0002 * fib)
    if mt == 'tassel':                                                                     # 풀려 헤진 밧줄 끝: 가닥마다 길이와 색이 다르고 끝이 그을렸다
        x = c['su'] / .0050; i = np.floor(x); f = np.mod(x, 1); k = sin(pi * f) ** .7; tone = np.random.default_rng(3).random(1024)[i.astype(int) & 1023]; tw = .5 + .5 * sin((c['sv'] / .0060 + f) * 2 * pi); col = HEMP * (.34 + .72 * tone + .16 * (tw - .5))[..., None]; col = m.mix(col, HEMP * .06, clamp(1 - k) * .95); col = m.mix(col, rgb(.014, .011, .010), ss(.55, 1., c['v'] + .3 * (tone - .5)) * .9); return dict(col=col * (.4 + .6 * ao)[..., None], rough=.88 + 0 * f, metal=z, h=.0012 * k)
    if mt in ('brass', 'eyelet'):
        q = m.steel(c, .36, .66, (1, .70, .34), border=False, soot=.9); v = ss(.50, .72, fbm(P, 34, 4, 27)); q['col'] = m.mix(q['col'], rgb(.055, .085, .062), v * .55); q['rough'] = q['rough'] + .22 * v; q['metal'] = q['metal'] * (1 - .6 * v)
        if mt == 'eyelet': o = ss(.60, .66, c['v']); q['col'] = m.mix(q['col'], rgb(.006, .005, .005), o); q['metal'] = q['metal'] * (1 - o); q['rough'] = lerp(q['rough'], .95, o)
        return q
    if mt == 'gas': return dict(col=rgb(.24, .15, .05) + 0 * P, rough=.2 + z, metal=z, h=z, emi=GLOW * (.45 + .5 * n)[..., None])
    if mt == 'scorch':                                                                      # 그을린 검붉은 두건: 성긴 천, 불에 탄 검은 얼룩
        q = m.cloth(c, (.062, .0125, .0115), .0060, .90, .00030, dust=0.); bu = ss(.50, .68, fbm(P, 12, 4, 33) + .10 * ss(.74, .80, P[..., 1])); q['col'] = m.mix(q['col'], rgb(.0100, .0085, .0085), bu * .85); q['col'] = m.mix(q['col'], rgb(.105, .040, .026), m.g(bu, .35, .22) * .30); e = ss(.020, .002, d + (n - .5) * .02) * (P[..., 1] < .54); q['col'] = m.mix(q['col'], rgb(.008, .007, .007), e * .9); return q
    if mt == 'biscuit': return dict(col=rgb(.46, .40, .34) * (.6 + .6 * n)[..., None], rough=.92 + z, metal=z, h=.0006 * n, emi=GLOW * (.045 * (c['inn'] < .5) * (.6 + .8 * n))[..., None])
    if mt == 'porc': return porcelain(c, m)
    raise ValueError(mt)

def porcelain(c, m):
    P, ao, x, y = c['P'], c['ao'], c['mx'], c['my']; n1 = fbm(P, 16, 4, 1); n2 = fbm(P, 90, 3, 4); z = 0 * x; b = finish.b; X = abs(x)
    col = rgb(.600, .525, .420) * (.82 + .36 * n1)[..., None]; h = .00025 * (n1 - .5); r = .27 + .12 * (n2 - .5)
    # 유약의 잔금(빙렬)과 틈에 밴 그을음
    q = P * 95 + 1.2 * np.stack([fbm(P, 60, 2, 3), fbm(P, 60, 2, 4), fbm(P, 60, 2, 5)], -1); i0 = np.floor(q); d1 = np.full(x.shape, 9.); d2 = d1.copy()
    for a in (-1, 0, 1):
        for e in (-1, 0, 1):
            for g in (-1, 0, 1):
                w = i0 + [a, e, g]; hs = np.stack([np.mod(np.sin(w @ v_) * 43758.5453, 1) for v_ in ([127.1, 311.7, 74.7], [269.5, 183.3, 246.1], [113.5, 271.9, 124.6])], -1); s = np.linalg.norm(w + hs - q, axis=-1); d2 = np.where(s < d1, d1, np.minimum(d2, s)); d1 = np.minimum(d1, s)
    cz = ss(.055, .012, d2 - d1) * (.25 + .75 * ss(.42, .62, n1)); col = m.mix(col, rgb(.200, .150, .105), cz * .60)
    # 눈꺼풀의 붓선, 바랜 볼연지와 입술
    ex, ey = finish.eye; lx = X - ex; lid = ey - .0062 - .0020 * (1 - (lx / .015) ** 2) + .16 * lx * 0; ln = np.where(x < 0, m.g(y, lid, .00105) * ss(.0185, .0150, abs(lx)), 0); lash = np.where(x < 0, ss(.0055, .0, lid - y) * (y < lid) * ss(.018, .012, abs(lx)) * (.4 + .6 * (np.mod((lx + (lid - y) * .4) / .0024, 1) < .35)), 0); col = m.mix(col, rgb(.016, .012, .012), clamp(ln * .95 + 0 * lash)); h -= .0005 * ln
    sh = np.exp(-((lx / .021) ** 2 + ((y - ey - .001) / .013) ** 2)); col = m.mix(col, rgb(.215, .130, .115), clamp(sh * .42 * (.6 + .6 * n2)))
    # 광대 화장의 흔적: 감은 눈 밑의 마름모와 눈물 점, 볼연지, 입술 밖까지 그린 입. 거의 닳았다
    wr = ss(.36, .60, fbm(P, 75, 4, 14) + .10 * n1); tx, ty = x + ex, y - (ey - .0265); te = np.maximum(ss(1.10, .92, abs(tx) / .0062 + abs(ty) / .0150), ss(.0031, .0025, np.hypot(tx, ty + .0215))); col = m.mix(col, rgb(.040, .058, .125) * (.7 + .6 * n2)[..., None], te * (.30 + .58 * wr)); rg = ss(.0165, .0125, np.hypot(X - ex - .019, y - finish.lip - .026)); col = m.mix(col, rgb(.420, .105, .080), rg * (.10 + .42 * wr)); my = y - finish.lip - 5.5 * X ** 2 + .0010; mo = ss(1.06, .94, np.hypot(X / .0385, my / .0150)); col = m.mix(col, rgb(.360, .052, .038), mo * (.08 + .50 * wr))
    ly = finish.lip; lp = np.exp(-(X / .0205) ** 4) * ss(.0105, .0078, abs(y - ly) + X * .17) ; col = m.mix(col, rgb(.185, .024, .022) * (.75 + .6 * n2)[..., None], clamp(lp * (.40 + .50 * wr))); ml = m.g(y - ly - .0012 * np.cos(X * 260) * ss(.02, .0, X), 0, .0008) * ss(.0225, .018, X); col = m.mix(col, rgb(.020, .008, .008), clamp(ml * .9)); h -= .0004 * ml
    bw = m.g(y, ey + .0215 + .0050 * ss(.0, .020, X - .010) - .010 * ss(.028, .056, X), .0013 * (1 + .4 * ss(.03, .01, X))) * ss(.011, .017, X) * ss(.056, .046, X); col = m.mix(col, rgb(.045, .030, .026), clamp(bw * .75))
    # 그을음: 이마 위와 깨진 쪽에서 번지고, 턱에서 핥아 오른다
    so = ss(.44, .80, fbm(P * [1, .55, 1], 19, 4, 23) + .34 * ss(.700, .745, y) + .30 * ss(.560, .505, y) + .16 * ss(.02, .085, x) - .10 * ss(.03, .0, X)); col = m.mix(col, rgb(.040, .033, .030), clamp(so * .80)); r = r + .42 * so; dr = clamp((.72 - ao) * 1.3); col = m.mix(col, rgb(.095, .072, .056), dr); r = r + .2 * dr
    rn = ss(.50, .68, fbm(np.stack([x * 1., y * .10, 0 * x], -1), 330, 2, 9)) * np.exp(-((lx + .001) / .0135) ** 4) * (x < 0) * ss(lid + .001, lid - .003, y) * ss(ly - .010, ey - .015, y); col = m.mix(col, rgb(.045, .034, .030), clamp(rn * .34)); r = r + .25 * rn          # 감은 눈 밑으로 흘러내린 검댕
    # 검은 금과 이 빠진 가장자리
    ck = z.copy(); hl = z.copy()
    for k, L in enumerate(CRACK):
        q, t = seg(x + (noise(P, 420, 5) - .5) * .0022, y + (noise(P, 420, 6) - .5) * .0022, L); w = lerp(.00165, .00055, t) * (1 if k in (0, 2) else .72); ck = np.maximum(ck, ss(w * 1.35, w * .65, q)); hl = np.maximum(hl, m.g(q, w * 2.0, w * .8))
    col = m.mix(col, rgb(.30, .24, .18), clamp(hl * .40)); col = m.mix(col, rgb(.006, .005, .005), ck); h -= .0009 * ck; r = lerp(r, .9, ck); hd = inside(x, y, HOLE); chip = ss(.0030, .0012, hd + (n2 - .5) * .003); col = m.mix(col, rgb(.44, .38, .32), chip); h -= .0005 * chip; r = lerp(r, .9, chip); jx, jy = x + (noise(P, 420, 5) - .5) * .0022, y + (noise(P, 420, 6) - .5) * .0022; q, t = seg(jx, jy, CRACK[0][:3]); q2, t2 = seg(jx, jy, CRACK[2][:3]); gl = np.maximum(ss(.0009, .0002, q) * (1 - t), ss(.0009, .0002, q2) * (1 - t2))     # 검은 금 한가운데로만 빛이 샌다
    return dict(col=np.maximum(col, 0) * (.62 + .38 * ss(.1, .8, ao))[..., None], rough=clamp(r, .12, 1), metal=z, h=h, emi=GLOW * (gl * .75)[..., None])

def _skin(c, b, *a, **k):
    """공용 피부 그림에서 뺨의 주근깨를 덜고, 깨진 가면 안의 눈 둘레에 불에 덴 자국을 남긴다"""
    P = c['P']; x = abs(P[..., 0]); q = _skin0(c, b, *a, **k)
    X = P.copy(); X[..., 0] = x; f = .35 * ss(.72, .80, noise(P, 260, 11)) * np.exp(-(((X - [.03, .61, .14]) / [.05, .03, .05]) ** 2).sum(-1)); ao = (.62 + .38 * ss(.05, .8, c['ao']))[..., None]; q['col'] = np.maximum((q['col'] / ao - rgb(.30, .14, .09) * f[..., None]) / (1 - f[..., None]), 0); bu = np.exp(-(((P - [.034, .640, .12]) / [.042, .040, .06]) ** 2).sum(-1)) * ss(.35, .65, fbm(P, 38, 4, 6)); q['col'] = mats.mix(q['col'], rgb(.105, .026, .022), bu * .85) * ao; q['h'] = q['h'] + .0009 * bu * fbm(P, 210, 3, 7); return q
_skin0, mats.skin = mats.skin, _skin

def finish(out, c, pid, parts, m):
    c = {k: np.nan_to_num(z) for k, z in c.items()}; name = np.array([p.name for p in parts]); u, v, d, P, su, sv, L, H = (c[k] for k in ('u', 'v', 'd', 'P', 'su', 'sv', 'L', 'H')); n = m.fbm(P, 40, 3, 2)
    of = lambda *pre: np.isin(pid, [i for i, q in enumerate(name) if q.startswith(pre) and not q.endswith(('_in', '_hem'))]).astype(float)
    def braid(k, x, s, w):
        """변색된 금실 장식줄. x 줄 가운데까지의 거리, s 줄을 따라 잰 길이"""
        e = ss(w * .5 + .0007, w * .5 - .0007, abs(x)) * k; t = abs(sin((s / .0075 + np.sign(x) * abs(x) / w * 1.2) * pi)); tn = ss(.52, .74, m.fbm(P, 24, 4, 51)); col = m.mix(GOLD * (.45 + .75 * t)[..., None], rgb(.085, .066, .038), tn * .6); out['h'] += .0014 * e * (.5 + .5 * t); out['col'] = m.mix(out['col'], col * (.5 + .5 * c['ao'])[..., None], e); out['metal'] = lerp(out['metal'], .35, e); out['rough'] = lerp(out['rough'], .56 + .2 * tn, e); out['h'] -= .0008 * m.g(abs(x), w * .5 + .001, .001) * k
    # ── 천막: 폭을 이어 박은 두 줄 바느질, 접어 박은 단, 단을 따라 박힌 쇠고리 구멍
    k = of('cape', 'swag', 'pannier', 'tail_', 'fan') - of('fanr'); jo = (np.mod(c['stp'] + .5, 1) - .5) * c['stw']; TC_ = (.070, .048, .032); m.seam(out, c, k * ss(.02, .04, sv), jo, sv, .0044, TC_, .0100, depth=0., w=.001)
    m.seam(out, c, of('cape', 'swag', 'pannier'), H - sv - .034, su, .0040, TC_, .0100, depth=.0006); e = np.minimum(su, L - su); m.seam(out, c, of('tail_') * ss(.055, .075, H - sv), e - .026, sv, .0040, TC_, .0100, depth=.0006); m.seam(out, c, k * of('fan'), (1 - v) * .85 - .115, su, .0044, TC_, .0120, depth=.0006)
    ge = lambda k, q, r=.0090: (out['col'].__setitem__(slice(None), m.mix(m.mix(out['col'], rgb(.30, .205, .095) * (.5 + .8 * n)[..., None], clamp(ss(r * 1.10, r, q) * k)), rgb(.006, .005, .005), ss(r * .58, r * .50, q) * k)), out['metal'].__setitem__(slice(None), lerp(out['metal'], .75, ss(r * 1.1, r, q) * ss(r * .5, r * .58, q) * k)), out['rough'].__setitem__(slice(None), lerp(out['rough'], .45, ss(r * 1.1, r, q) * k)), out['h'].__setitem__(slice(None), out['h'] + .0014 * m.g(q, r * .8, r * .25) * k - .0010 * ss(r * .6, r * .5, q) * k))
    fi = np.floor(c['stp']); ge(of('swag') + of('cape') * ~np.isin(fi, (4, 6, 8)) + of('pannier') * ~np.isin(fi, (4, 5, 7, 8)), np.hypot((np.mod(c['stp'], 1) - .5) * c['stw'], H - sv - .018)); ge(of('tail_s') * ss(.10, .12, H - sv) * (sv > .08), np.hypot(e - .013, (np.mod(sv / .120, 1) - .5) * .120)); ge(of('fan') - of('fanr'), np.hypot((np.mod(u * 8, 1) - .5) * L / 8, (1 - v) * .85 - .092), .0120)
    # ── 곡예복의 바랜 금박 별
    for nm, sd, pr, sc in (('vest', 3, .72, .066), ('yoke', 5, .60, .066), ('pants', 8, .50, .070), ('sleeve', 6, .50, .062), ('puff', 9, .7, .060)):
        k = of(nm); X, Y = (u - .5) * L / sc, sv / sc; j = np.floor(Y); X = X + .5 * np.mod(j, 2); i = np.floor(X); r_ = np.random.default_rng(sd).random((4, 64, 64)); a_, b_, g_, s_ = r_[:, i.astype(int) & 63, j.astype(int) & 63]; x = (X - i - .5 - .30 * (a_ - .5)) * sc; y = (Y - j - .5 - .30 * (b_ - .5)) * sc; t = .4 * (a_ - .5); x, y = x * cos(t) - y * sin(t), x * sin(t) + y * cos(t); R_ = .0080 + .0085 * s_ ** 2
        an = abs(np.mod(np.arctan2(x, -y) + pi / 5, 2 * pi / 5) - pi / 5); q = np.hypot(x, y); px, py = q * sin(an), q * cos(an); ix_, iy_ = .42 * R_ * sin(pi / 5), .42 * R_ * cos(pi / 5); ds = ((R_ - iy_) * px + ix_ * py - ix_ * R_) / np.hypot(R_ - iy_, ix_); lf = ss(.40, .56, m.fbm(P, 70, 4, 21 + sd) + .16 * ss(.45, .65, m.fbm(P, 12, 3, 30))); st = ss(.0006, -.0006, ds) * (g_ < pr) * k; m_ = clamp(st * (.12 + .88 * lf)); out['col'] = m.mix(out['col'], GOLD * (.55 + .7 * n)[..., None] * (.4 + .6 * c['ao'])[..., None], m_); out['metal'] = lerp(out['metal'], .65, m_); out['rough'] = lerp(out['rough'], .44, m_); out['h'] += .0005 * m_
    k = of('corset'); m.seam(out, c, k, (np.mod(u * 7, 1) - .5) * L / 7 - .0085, sv, 0, w=.0010, depth=.0005); m.seam(out, c, k, (np.mod(u * 7, 1) - .5) * L / 7 + .0085, sv, 0, w=.0010, depth=.0005)
    for x0 in (.0125,): e = np.minimum(su, L - su); hh = np.maximum(H, 1e-4) / 6.5; t = np.mod(sv / hh, 1) - .5; q = np.hypot(e - x0, t * hh); hl = ss(.0030, .0024, q) * k; rg = m.g(q, .0044, .0011) * k; out['col'] = m.mix(out['col'], rgb(.006, .005, .005), hl); out['col'] = m.mix(out['col'], rgb(.40, .27, .12), clamp(rg)); out['metal'] = lerp(out['metal'], .8, clamp(rg)); out['h'] += .0009 * rg - .001 * hl    # 끈 구멍
    k = of('vest'); a = abs(np.mod(u * 2 * pi + pi, 2 * pi) - pi)
    for a0 in (.34, .95, pi - .42): m.seam(out, c, k * (P[..., 1] > .19), (a - a0) * L / (2 * pi), sv, .0036, (.12, .10, .09), .006)
    k = of('pants'); a = abs(np.mod(u * 2 * pi + pi, 2 * pi) - pi / 2); m.seam(out, c, k, a * .075, sv, .0040, (.13, .10, .08), .007)
    k = of('collar'); braid(k, H - sv - .006, su, .0065)
    k = of('hood'); m.seam(out, c, k * ss(.04, .06, v), (u - .5) * L - .035, sv, .0048, (.20, .12, .08))
    m.patch(out, c, of('tail_br'), (u - .5) * L + .055, sv - .30, .070, .085, (.055, .020, .022), (.34, .25, .15)); m.patch(out, c, of('tail_sl'), (u - .5) * L - .030, sv - .24, .060, .070, (.030, .024, .026), (.34, .25, .15))
    k = of('vamp'); e = np.minimum(su, L - su); m.seam(out, c, k, e - .0085, sv, 0); m.seam(out, c, k * ss(.02, .03, e), (u - .5) * L, sv, .0036, (.24, .19, .13), .007); out['col'] = m.mix(out['col'], out['col'] * .5, clamp(k * ss(.014, .003, e)))
    m.gloved(out, c, of('glove'), finish.b.B, (.20, .15, .11), (.038, .028, .024))
    # 거친 천이 거리 불빛을 머금는 만큼: 제 색을 아주 약하게 띄워 그늘진 밤거리에서도 등이 검은 덩어리로 뭉치지 않는다. 밝은 크림색 폭은 덜 띄운다
    lift = {'tent': .10, 'tentf': .10, 'scorch': .08, 'rope': .06, 'tassel': .05}; out['emi'] += np.minimum(out['col'], .11) * rgb(1, .92, .62) * np.array([lift.get(p.mat, 0) for p in parts] + [0])[pid][..., None]

def hair(b):
    """두건 매듭 밑으로 묶어 내린 검은 머리와 관자놀이에서 빠져나온 몇 가닥"""
    rng = np.random.default_rng(4); out = []; O = np.array([0, .540, -.120])
    for i in range(30): t = i / 30 * 2 * pi; o = np.array([sin(t), .15, cos(t) * .5 - .45]); out.append((O + [sin(t) * .012, 0, cos(t) * .007], unit(o * [.5, 1, .8] + [0, -.7, 0]), unit(np.array([rng.normal(0, .12), -1., -.06 + rng.normal(0, .05)])), rng.uniform(.130, .235), rng.uniform(.022, .034), np.cross([0, 1, 0], o), int(rng.integers(4)), 7))
    for s in (1, -1):
        for i in range(5): z = rng.uniform(.050, .085); out.append((np.array([s * rng.uniform(.083, .090), rng.uniform(.660, .690), z]), unit(np.array([s * .25, -.9, .25])), unit(np.array([s * -.05, -1., .10])), rng.uniform(.10, .17), rng.uniform(.010, .016), np.array([.2, 0, 1.]), int(rng.integers(4)), 6))
    return out
