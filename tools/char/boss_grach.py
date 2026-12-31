"""그라흐 '만년설의 폭군': 얼어붙은 감옥선의 선장이자 간수장. 입을 열 사람은 모두 이 배에 갇혔다. 허리에 감방 열쇠 꾸러미와 끊어진 족쇄. 털 망토와 짙은 남색 외투, 얼음에 덮인 삼각모와 고드름 수염, 왼쪽 어깨 뒤로 솟은 빙산, 등에 얼어붙은 타륜, 얼음이 자란 도끼.
얼음은 berg(면마다 각이 선 조각), 털은 fur(잎 모양 털뭉치를 줄지어 심기)로 만든다"""
import numpy as np
import bosskit as K
from bosskit import axes, bump, frame, lin, loft, loop, oval, ring, rod, rv, shell, turn
from kit import *
from kit import _h
import skin as skinlib
spec, W, BONES = K.shape('brute')
SIZE, SKINSIZE, HALF, WEBP = 1536, 64, ('orm',), 71
ACC = lin(0x9fe4ff); DEEP = lin(0x2a9cf0); TAILS = []; HAIR = (.02, .02, .02); IRIS = (.3, .6, .8); EMIT = {'outfit': 2., 'skin': 1}; LOOSE = ('cloth_', 'lamp', 'key', 'shk', 'hem', 'trim'); FAR = .17; PORTRAIT = (.66, 20, -.10, 21, .6)
S = {}
FROST = np.array([.60, .72, .82])

def face(b): return K.noface(b)
def under(b):
    s, g = K.thick(b, .020, relax=22, mat='coat', fold=.022, k=.34), K.mitts(b, .0065, .28)
    j = b.B['shL']; arm = lambda V: (V[:, 0] > .20) & (((V - j.p) @ j.R)[:, 1] < .02); k = K.cull(s[0], S['cover'], .12, arm); s[1].F = k.F[:, ::-1].copy(); K.tally(S['P'] + s + g); return s + g

# ───────────────────────── 얼음과 털 ─────────────────────────
def berg(name, items, W, seed=0, n=6, tip=.30, mat='ice', dens=.8, lean=.30):
    """빙산 조각: 굵기가 고르지 않은 각기둥과 비스듬히 깎인 끝. items: [(밑, 틀, (너비, 높이, 두께))]. 첫 조각의 크기로 그림을 펴고 나머지는 나눠 쓴다. 면마다 법선이 갈라진다"""
    g = np.random.default_rng(seed); sz = np.ones(3) * np.asarray(items[0][2], float); a = (np.arange(n) + g.uniform(-.28, .28, n)) / n * 2 * pi; r = g.uniform(.78, 1.12, n); ys = [-.10, g.uniform(.30, .45), 1 - tip]; rk = [.80, 1.0, .74]; jit = g.uniform(-.05, .05, (3, n)); T = np.array([g.uniform(-lean, lean), 1., g.uniform(-lean, lean)]) * [.5, 1, .5]
    top = 1 - tip + g.uniform(-.10, .10, n); q = lambda k, i: np.array([sin(a[i % n]) * r[i % n] * rk[k] * .5, top[i % n] if k == 2 else ys[k] + jit[k, i % n], cos(a[i % n]) * r[i % n] * rk[k] * .5]); V, N, uv, fa, eu, x = [], [], [], [], [], 0.
    for i in range(n):
        A = [q(0, i), q(0, i + 1), q(1, i), q(1, i + 1), q(2, i), q(2, i + 1), T]; w = max(np.linalg.norm((A[3] - A[2]) * sz), .004); y = [0] + list(np.cumsum([np.linalg.norm(((A[2] + A[3]) - (A[0] + A[1])) / 2 * sz), np.linalg.norm(((A[4] + A[5]) - (A[2] + A[3])) / 2 * sz), np.linalg.norm((T - (A[4] + A[5]) / 2) * sz)])); U = [(x, y[0]), (x + w, y[0]), (x, y[1]), (x + w, y[1]), (x, y[2]), (x + w, y[2]), (x + w / 2, y[3])]
        side_ = unit(np.cross(A[3] + A[5] - A[2] - A[4], A[4] + A[5] - A[0] - A[1]))      # 옆면은 위아래가 법선을 나눠 써 꼭짓점을 아낀다
        for t in ((0, 1, 3), (0, 3, 2), (2, 3, 5), (2, 5, 4), (4, 5, 6)):
            p = [A[k] for k in t]; m = side_ if t[2] != 6 else unit(np.cross((p[1] - p[0]), (p[2] - p[0]))); V += p; N += [m] * 3; uv += [U[k] for k in t]; fa += [g.uniform() if t in ((0, 1, 3), (4, 5, 6)) else fa[-1]] * 3; eu += [0. if k in (0, 2, 4) else 1. if k in (1, 3, 5) else .5 for k in t]
        x += w + .006
    V, N, uv = np.array(V), np.array(N), np.array(uv); f = np.sum(N * (V - [0, .4, 0]), 1) < 0; ix = np.arange(len(V)).reshape(-1, 3); fl = f.reshape(-1, 3)[:, 0]; ix[fl] = ix[fl][:, ::-1]; N[f] *= -1
    fa, eu = np.array(fa), np.array(eu); _, f0, iv = np.unique(np.round(np.c_[V, N, uv, fa] * 1e5).astype(np.int64), axis=0, return_index=True, return_inverse=True); V, N, uv, fa, eu, ix = V[f0], N[f0], uv[f0], fa[f0], eu[f0], iv.ravel()[ix]
    p = Part(name, V, ix, uv, mat, W, 'outfit', dens, None, dict(d=np.full(len(V), .05), u=eu, v=V[:, 1].copy(), fac=fa), N); return K.scatter(name, p, [(O, R, np.ones(3) * s) for O, R, s in items])
def cluster(name, O, n, out, W, rng, size, spread=.7, m=3, side=(0, 0, 1), **k):
    """한 자리에서 부채처럼 퍼지는 조각들. size: [(너비, 높이)] 큰 것부터. m 종류의 모양을 돌려 쓴다"""
    out = unit(np.asarray(out, float)); s = unit(np.asarray(side, float) - (np.asarray(side, float) @ out) * out); t = np.cross(out, s); L = [[] for _ in range(m)]
    for i, (w, h) in enumerate(size): f = i * 2.4 + rng.uniform(-.4, .4); rr = 0 if i == 0 else spread * (.35 + .65 * (i / len(size)) ** .6); d = unit(out + rr * (cos(f) * s + sin(f) * t)); L[i % m].append((np.asarray(O) + n * rr * (cos(f) * s + sin(f) * t), axes(d, s, rng.uniform(0, 6)), (w, h, w * rng.uniform(.7, 1.))))
    return [berg(f'{name}{i}', q, W, seed=i * 7 + len(name), **k) for i, q in enumerate(L) if q]
def fur(name, it, W, mat='fur', dens=2.6):
    """털뭉치: 한 뿌리에서 세 갈래로 갈라지는 뾰족한 털. it: [(밑, 끝 방향, 바깥 방향, 길이, 너비)]"""
    V = np.array([(-.40, 0, 0), (-.14, 0, .10), (.14, 0, .10), (.40, 0, 0), (-.52, .42, .16), (-.17, .50, .27), (.18, .46, .27), (.52, .40, .16), (-.50, .78, .05), (.02, 1.12, .03), (.66, .92, -.03)]); F = np.array([(0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (4, 5, 8), (5, 6, 9), (6, 7, 10)]); n = normals(V, F); n = unit(n + [0, 0, .25] + V * [.7, 0, 0])
    p = Part('t', V, F, V[:, :2] * [.075, .12], mat, W, 'outfit', dens, None, dict(u=V[:, 0] + .5, v=V[:, 1], d=np.full(11, .05)), n); L = []
    for O, d, o, l, w in it: d = unit(np.asarray(d, float)); o = unit(np.asarray(o, float) - (np.asarray(o, float) @ d) * d); L.append((O, np.stack([np.cross(d, o), d, o], 1), (w, l, l)))
    q = K.scatter(name, p, L); q.dens = dens * .8; return q                      # 가닥 결이 살게 scatter 의 상한보다 촘촘히
def furband(name, P, N, down, W, rng, l=.07, w=.05, tilt=.35, jit=.18, rows=1, dy=.03, close=True):
    """길 P(n,3) 을 따라 늘어선 털. N 바깥, down 아래 방향"""
    it = []; n = len(P); t = np.roll(P, -1, 0) - np.roll(P, 1, 0) if close else np.gradient(P, axis=0); t = unit(t)
    for r in range(rows):
        for i in range(n):
            o = unit(N[i]); d = unit(np.broadcast_to(down, P.shape)[i]); k = rng.normal(size=3) * jit; f = .5 * (r % 2); j = min(i + 1, n - 1) if not close else (i + 1) % n; O = lerp(P[i], P[j], f) + d * dy * r + o * (.004 + .004 * (rows - r)); it.append((O - d * l * .12, d + o * tilt + t[i] * k[0] + o * k[1] * .5, o, l * rng.uniform(.70, 1.35), w * rng.uniform(.70, 1.2)))
    return fur(name, it, W)

def build(b):
    K.tailbones(b, 6); M, B = b.M, b.B; TAILS.clear(); P, add, pair = K.bag(); rng = np.random.default_rng(12); S['b'] = b; I = np.eye(3); o_ = pi / 2; T = M['torso2']; CH, HD, PV, HR = {'chest': 1}, {'head': 1}, {'pelvis': 1}, {'wrR': 1}
    mid = lambda u: (2 * u - 1) ** 2; circ = lambda n: np.linspace(0, 2 * pi, n, endpoint=False); up_ = lambda f, a, y, o: f(a, y, o + .03) - f(a, y, o)
    # ───── 몸통: 흉갑과 앞이 열린 외투
    CU = oval([(-.12, .232, .232, .175, .165), (-.05, .230, .230, .180, .172), (.02, .228, .228, .190, .178), (.09, .232, .232, .204, .186), (.17, .246, .246, .222, .200), (.25, .262, .262, .234, .212), (.32, .268, .268, .228, .214), (.38, .256, .256, .204, .204), (.44, .226, .226, .170, .185), (.50, .19, .19, .14, .16)], 2.4, c=T.c, body=T, pad=.022); S['CU'] = CU
    plate = panel('plate', CU, -1.0, 1.0, lambda u: .070 - .020 * (1 - mid(u)), .430, -.002, .014, .008, 20, 9, 'steelf', CH, 'outfit', relief=lambda u, v, x, z: .022 * bump(2 * u - 1, 0, .22) * ss(0, .25, v) + .008 * ss(.030, .004, z)); add(plate); S['cover'] = [plate]
    for i in range(3): add(shell(f'lame{i}', CU, -1.02 + .03 * i, 1.02 - .03 * i, lambda u, i=i: .020 - .040 * i - .014 * (1 - mid(u)), lambda u, i=i: .078 - .040 * i - .010 * (1 - mid(u)) + .05 * (i == 0), -.006 - .004 * i, .010, .006, 9, 1, 'steelf', {'spine': [.8, .9, .5][i], 'chest': [.2, 0, 0][i], 'pelvis': [0, .1, .5][i]}, 'outfit', relief=lambda u, v, x, z: .007 * ss(.028, .004, z)))
    A1 = .74; open_ = lambda v: A1 - .20 * ss(.45, 1., v) + .10 * ss(.35, .0, v)      # 외투의 앞섶: 가슴에서 벌어지고 위로 모인다
    coat = sheet('coatb', lambda u, v: CU(lerp(open_(v), 2 * pi - open_(v), u), lerp(-.060, .455, v), .020 + .012 * sin(pi * v) + .006 * sin(u * 31 + 6 * v) * ss(.6, .0, v)), loop(37), loop(10), 'coat', {'chest': 1}, 'outfit', .012, hem=(1, 1, 1, 0)); yy = coat[0].V[:, 1]
    for q in coat:
        y = q.V[:, 1]; w = np.zeros((len(y), len(b.names))); c_ = ss(.10, .24, y); a_ = ss(-.02, .08, y); w[:, b.ix['chest']] = c_; w[:, b.ix['spine']] = a_ * (1 - c_); w[:, b.ix['pelvis']] = (1 - a_) * (1 - c_); q.W = w
    add(coat); S['cover'].append(coat[0]); v = np.linspace(.03, .93, 15)
    for s, nm in ((1, 'L'), (-1, 'R')):                                      # 앞섶을 두른 털
        a = s * open_(v); y = lerp(-.060, .455, v); p = CU(a, y, .030); add(furband('lapel' + nm, p, up_(CU, a, y, .03) + (CU(a - s * .2, y, .03) - p) * .3, (CU(a - s * .3, y - .05, .03) - p), {'chest': .7, 'spine': .3}, rng, .088, .066, .45, .22, rows=2, dy=.0, close=False))
    O, R = frame(CU, 0., .262, .036); add(revolve('hplate', [(.066, -.016), (.070, .002), (.066, .010), (.056, .011), (.052, .006), (.0004, .006)], O - R[:, 2] * .002, rv(R), 'steelf', CH, 'outfit', 18), K.heart('heart', O + R[:, 2] * .006, R, .048, CH, 'brass'))
    a = np.array([-.62, -.44, .44, .62]); add(K.studs('platenut', CU(a, 0 * a + .400, .014), up_(CU, a, 0 * a + .400, .014), .0115, 'brass', CH), K.studs('platenut2', CU(a, 0 * a + .100, .014), up_(CU, a, 0 * a + .100, .014), .0115, 'brass', CH))
    # 가슴을 가로지르는 언 밧줄과 허리띠
    for i in range(2): t = loop(26); a = lerp(-.95, 1.28, t); y = lerp(.330, .000, t) - .034 * i; add(loft(f'rope{i}', CU(a, y, .040 + .016 * bump(t, .0, .25) + .010 * bump(t, 1, .2)), .0165, 'ropef', {'chest': .75, 'spine': .25}, 'outfit', 7, 26, up=(0, 1, .2)))
    a = circ(36); y = -.036 - .010 * cos(a); p = CU(a, y, .032); add(sweep('belt', p, rbar(.078, .014, .35, 1), 'strap', PV, 'outfit', up=up_(CU, a, y, .032), closed=True)); O, R = frame(CU, 0., -.046, .042); add(K.bricks('buckle', [(O, R, (.150, .112, .018))], 'brass', PV, dens=.9, bev=.35), K.bricks('buckle2', [(O + R[:, 2] * .013, R, (.108, .074, .010))], 'steelf', PV, dens=.9, bev=.3), K.studs('bucknut', np.array([O + R[:, 0] * x + R[:, 1] * y + R[:, 2] * .017 for x in (-.063, .063) for y in (-.045, .045)]), np.repeat(R[:, 2][None], 4, 0), .0085, 'steelf', PV)); add(berg('bgem', [(O + R[:, 2] * .016 - R[:, 1] * .036, axes(R[:, 1], R[:, 2], .3), (.056, .080, .040))], PV, 5, 6))
    # ───── 털 망토: 목에서 어깨까지. 겹겹의 털뭉치. 수염 자리에는 윗줄을 비운다
    D, C0 = M['mantle'], np.array([0, .30, 0]); RC, YC = .150, .525; edge = lambda a: .98 + np.where(cos(a) > 0, -.02, .26) * abs(cos(a)) ** 1.6
    def Y(a, v, o=0.):
        a, v, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(v, float), np.asarray(o, float)); t = lerp(np.arctan2(RC, YC - .30), edge(a), v); d = np.stack([sin(a) * sin(t), cos(t), cos(a) * sin(t)], -1); body = np.linalg.norm(D(-a, t) - C0, axis=-1) + .030; h = C0 + d * body[..., None]; hr = np.linalg.norm(CU(a, np.minimum(h[..., 1], .46), .040) - C0, axis=-1); r = np.maximum(body, np.where(h[..., 1] < .46, np.minimum(hr, body + .09), 0)); r = lerp(np.hypot(RC, YC - .30), r, ss(0, .45, v)) + .022 * sin(pi * clamp(v * 1.1)) + o; return C0 + d * r[..., None]
    def cw(p): w = np.zeros((len(p.V), len(b.names))); k = ss(.19, .30, abs(p.V[:, 0])) * .5; w[:, b.ix['chest']] = 1 - k; w[:, b.ix['clL']] = k * (p.V[:, 0] > 0); w[:, b.ix['clR']] = k * (p.V[:, 0] <= 0); p.W = w; return p
    pelt = cw(turn(sheet('pelt', lambda u, v: Y(lerp(-pi, pi, u), v, .010 * sin(u * 57 + 9 * v)), loop(37), loop(8), 'pelt', CH, 'outfit', back=False, hem=(0, 0, 0, 0))[0], C0)); add(pelt); S['cover'].append(pelt)
    for i, (v, n, l, w) in enumerate(((.98, 46, .120, .066), (.74, 40, .110, .064), (.48, 34, .105, .060), (.20, 28, .100, .054))):
        a = circ(n) + .09 * i; a = a[(cos(a) < .85) | (i < 2)]; p = Y(a, 0 * a + v, .002); add(cw(furband(f'collar{i}', p, up_(Y, a, 0 * a + v, 0.), Y(a, 0 * a + v + .06, 0.) - Y(a, 0 * a + v - .06, 0.), CH, rng, l, w, .30, .24)))
    # ───── 머리: 얼음 가면이 된 얼굴, 빛나는 눈, 고드름 수염, 얼어붙은 삼각모
    HC = np.array([0, .628, .045]); K_ = 1.34; big = lambda X: HC + (X - HC) * K_ + [0, .008, .004]
    m = skinlib.cut(b, lambda f: (lambda c: c[2] > .015 and .520 < c[1] < .728 and abs(c[0]) < .08)(b.V[f].mean(0)), .003, 'mask', 'outfit', 'mask', half=False, dens=1.6); m = K.thin(m, .16); m.V = big(m.V); m.W = HD; m.uv = m.uv * K_; m.A['fz'] = m.V[:, 2].copy(); add(m); S['eye'] = big(b.V[np.unique(np.concatenate([b.H['F'][i] for i, q in enumerate(b.H['FG']) if q == 'helper-l-eye']))].mean(0))
    e = S['eye']; pair(K.scatter('eyeb', revolve('eyeb', [(max(cos(t), .02), sin(t)) for t in np.linspace(-.5, pi / 2, 6)], np.zeros(3), I, 'eyes', HD, 'outfit', 12, dens=.05), [(e + [.002, -.003, .003], axes([.22, 0, 1.], (0, 1, 0), -.16), (.031, .023, .0150))]))
    hs = lambda a, y, o=0.: np.stack(np.broadcast_arrays(sin(a) * (.112 + .02 * ss(.62, .52, y) + o), y, .036 + cos(a) * (.118 + .02 * ss(.62, .52, y) + o)), -1); add(turn(sheet('nape', lambda u, v: hs(lerp(.95, 2 * pi - .95, u), lerp(.500, .735, v)), loop(17), loop(4), 'pelt', HD, 'outfit', back=False, hem=(0, 0, 0, 0))[0], HC))      # 얼굴 둘레의 흰 머리
    for i, (y, n, l) in enumerate(((.625, 17, .150), (.690, 15, .130))): a = np.linspace(1.02, 2 * pi - 1.02, n); p = hs(a, 0 * a + y, .004); add(furband(f'hair{i}', p, p - HC * [0, 0, 1] - p * [0, 1, 0], np.array([[0, -1., 0]]), HD, rng, l, .062, .22, .14, close=False))
    ice = lambda nm, it, w=HD, **k: K.scatter(nm, loft('i', [[0, -.06, 0], [.02, .35, .02], [-.02, .7, 0], [.01, 1., -.01]], lambda v: .5 * (1 - v) ** .72 * (1 + .16 * sin(v * 17)) + .004, 'icicle', w, 'outfit', 5, 4, dens=1.), it, w)      # 고드름: 물결치는 가는 뿔
    def icic(nm, L, w=HD):                                                  # L: [(밑, 끝까지의 벡터, 굵기)]
        out = []
        for i in range(2):
            q = [(np.asarray(o, float), axes(d, (0, 0, 1), k * 1.7), (r, np.linalg.norm(d), r)) for k, (o, d, r) in enumerate(L) if k % 2 == i]
            if q: p = ice(f'{nm}{i}', q, w); s = np.array(q[0][2]); p.uv = p.uv * [s[0], s[1]]; out.append(p)
        return out
    J = lambda x, y, z: big(np.array([x, y, z])); L = []
    for x, y, z, l, sx, fz, r in ((0, .548, .130, .195, 0, .46, .046), (.022, .550, .126, .170, .10, .44, .042), (-.022, .550, .126, .180, -.08, .44, .042), (.040, .560, .110, .150, .22, .36, .038), (-.040, .560, .110, .140, -.24, .36, .038), (.056, .574, .086, .135, .34, .12, .034), (-.056, .574, .086, .145, -.32, .12, .034), (.012, .562, .134, .165, .05, .42, .034), (-.012, .562, .134, .150, -.05, .42, .034), (.034, .572, .122, .125, .28, .40, .030), (-.034, .572, .122, .130, -.26, .40, .030), (.062, .600, .062, .110, .42, .05, .030), (-.062, .600, .062, .100, -.42, .05, .030)): L.append((J(x, y, z), unit(np.array([sx, -1., fz])) * l, r))
    add(icic('beard', L), icic('stache', [(J(s * x, .5835, .136), unit(np.array([s * f, g, .25])) * l, r) for s in (1, -1) for x, f, g, l, r in ((.006, 1., -.55, .098, .030), (.016, 1., -.95, .080, .026))])); add(icic('brows', [(J(s * x, .652, .124), unit(np.array([s * 1., f, .25])) * l, r) for s in (1, -1) for x, f, l, r in ((.012, .10, .062, .022), (.024, .45, .052, .018))]))
    # 삼각모: 앞과 양 뒤로 뾰족하고 그 사이는 접혀 올라간다
    HY, HZ = .716, .030; cor = lambda a: np.maximum.reduce([bump(np.angle(np.exp(1j * (a - c))), 0, .52) for c in (0, 2.15, -2.15)]); r0 = lambda a: .128 + .012 * abs(cos(a))
    def brim(u, v):
        a = lerp(-pi, pi, u); k = cor(a); L = .112 + .095 * k; f = lerp(1.22, .10, k) * ss(-.1, .55, v); r = r0(a) - .012 + L * v * cos(f); y = HY + L * v * sin(f) * 1.02 - .012 * k * v + .006 * sin(a * 9 + 1); return np.stack([sin(a) * r, y, HZ + cos(a) * r], -1)
    add(sheet('brim', brim, loop(43), np.r_[0, .25, .5, .75, .93, 1], 'felt', HD, 'outfit', .011, hem=(0, 0, 0, 1), dens=1.1)); add(revolve('crown', [(.0005, .846), (.060, .842), (.100, .826), (.118, .796), (.126, .756), (.134, .712), (.120, .700)], np.array([0, 0, HZ]), I, 'felt', HD, 'outfit', 24, dens=1.1))
    u = loop(43)[:-1]; p = brim(u, 0 * u + .985); q = brim(u, 0 * u + .90); add(sweep('hattrim', p, rod(.0085, 5), 'brass', HD, 'outfit', up=np.repeat(I[1:2], 42, 0), closed=True, dens=.8)); add(sweep('hatband', np.stack([sin(circ(24)) * .132, 0 * circ(24) + .736, HZ + cos(circ(24)) * .132], -1), rbar(.030, .008, .3, 1), 'brass', HD, 'outfit', up=np.stack([sin(circ(24)), 0 * circ(24), cos(circ(24))], -1), closed=True))
    L = [(brim(np.array(x), np.array(.97)) - [0, .004, 0], np.array([.0, -l, .01]), r) for x, l, r in ((.5, .085, .024), (.47, .050, .018), (.53, .060, .018), (.445, .034, .014), (.56, .040, .015), (.158, .100, .026), (.19, .060, .018), (.125, .055, .018), (.842, .090, .026), (.81, .052, .018), (.875, .060, .018))]; add(icic('brimice', L))
    add(cluster('hatice', [-.070, .775, .050], .040, (-.55, .85, .20), HD, rng, [(.085, .21), (.060, .145), (.052, .120), (.045, .100), (.040, .085)], .75, 2), cluster('hatice2', [.075, .765, -.060], .030, (.5, .7, -.5), HD, rng, [(.055, .115), (.045, .085), (.038, .070)], .7, 1))
    # ───── 왼쪽 등 뒤로 솟은 빙산, 어깨의 얼음
    BW = {'chest': .6, 'clL': .4}; add(cluster('berg', [.215, .400, -.150], .110, (.42, .90, -.16), BW, rng, [(.200, .74), (.150, .56), (.150, .47), (.125, .42), (.120, .36), (.110, .33), (.095, .27), (.090, .24), (.080, .20), (.070, .17)], .72, 5, tip=.26))
    add(cluster('bergr', [-.190, .400, -.165], .070, (-.55, .72, -.40), {'chest': .6, 'clR': .4}, rng, [(.110, .30), (.085, .22), (.075, .18), (.060, .13)], .75, 2))
    sc = B['shL'].p + [.006, -.010, 0]; SB = axes([.60, .80, 0], (0, 0, -1)); rr = np.array([.176, .156, .180]); sr = lambda d: (abs(d / rr) ** 2.3).sum(-1) ** (-1 / 2.3); SW = {'shUL': .85, 'clL': .15}
    def SH(a, t, o=0.): a, t, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float), np.asarray(o, float)); d = np.stack([sin(a) * sin(t), cos(t), -cos(a) * sin(t)], -1) @ SB.T; return sc + d * (sr(d) + o)[..., None]
    lo = lambda a: 1.20 - .20 * sin(a); lim = lambda u: lo(lerp(pi / 2 - 2 * pi, pi / 2, u))
    q = turn(sheet('spelt', lambda u, v: SH(lerp(pi / 2 - 2 * pi, pi / 2, u), lerp(.03, 1.02, v) * lim(u), .004), loop(21), loop(6), 'pelt', SW, 'outfit', back=False, hem=(0, 0, 0, 0))[0], sc); pair(q)
    for i, (t, n, l, w) in enumerate(((1.0, 29, .130, .070), (.72, 24, .120, .068), (.42, 17, .110, .066), (.14, 8, .100, .064))): a = circ(n) + .13 * i; pair(furband(f'sfur{i}', SH(a, t * lo(a), .002), up_(SH, a, t * lo(a), 0.), SH(a, t * lo(a) + .08, 0.) - SH(a, t * lo(a) - .08, 0.), SW, rng, l, w, .30, .22))
    pl = shell('paul', SH, pi / 2 - 2 * pi, pi / 2, lambda u: lim(u) * .66, lambda u: lim(u) * .02, .044, .013, .008, 20, 4, 'steelf', SW, 'outfit', relief=lambda u, v, x, z: .014 * ss(.034, .004, z)); a = circ(9); p = SH(a, .52 * lo(a), .062); add(K.other(pl, K.studs('paulnut', p, SH(a, .52 * lo(a), .09) - p, .0135, 'brass', SW)))      # 오른쪽: 언 쇠 어깨판
    add(K.other(cluster('shard', SH(.0, .15, .035), .075, (.72, .66, .10), SW, rng, [(.110, .27), (.085, .20), (.080, .17), (.065, .14), (.060, .11), (.050, .09)], .85, 2)), cluster('shardl', SH(.5, .55, .02), .070, (.90, .36, .25), SW, rng, [(.120, .29), (.095, .22), (.085, .18), (.070, .14), (.060, .11), (.055, .10)], .75, 3))
    a = np.linspace(-2.6, -.5, 7); add(K.other(icic('paulice', [(SH(x, .68 * lo(x), .050), np.array([.02, -l, 0]), r) for x, l, r in zip(a, (.06, .10, .075, .13, .09, .11, .06), (.020, .028, .022, .030, .024, .026, .018))], SW)))
    # ───── 등: 얼어붙은 타륜
    WC = np.array([-.045, .175, -.262]); WN = unit(np.array([-.04, .10, -1.])); WR = axes(WN, (0, 1, 0), .16); X, Z = WR[:, 0], WR[:, 2]; RW = np.stack([X, Z, WN], 1); on = lambda a, r, o=0.: WC + np.multiply.outer(r * cos(a), X) + np.multiply.outer(r * sin(a), Z) + WN * o
    add(ring('wheel', WC, RW, .172, .0205, 'oak', CH, 'outfit', 26, 7), ring('wheelb', WC + WN * .013, RW, .172, .0085, 'brass', CH, 'outfit', 26, 4), revolve('hub', [(.052, -.02), (.054, .018), (.040, .030), (.030, .032), (.026, .046), (.0004, .050)], WC, np.stack([X, WN, Z], 1) if np.linalg.det(np.stack([X, WN, Z], 1)) > 0 else np.stack([-X, WN, Z], 1), 'brass', CH, 'outfit', 14))
    sp = revolve('spoke', [(.015, .03), (.021, .080), (.013, .115), (.017, .150), (.012, .205), (.020, .238), (.016, .275), (.0004, .287)], np.zeros(3), I, 'oak', CH, 'outfit', 6); add(K.scatter('spoke', sp, [(WC, axes(cos(x) * X + sin(x) * Z, WN), 1.) for x in np.arange(8) / 8 * 2 * pi + .2 if abs(x - 3.342) > .05]))
    add(cluster('wice', on(2.0, .165, .0), .040, tuple(unit(on(2.0, 1.) - WC) * .5 + WN * .9), CH, rng, [(.090, .20), (.070, .15), (.060, .12), (.050, .09)], .8, 2)); add(icic('wheelice', [(on(x, .172) - [0, .014, 0], np.array([0, -l, -.004]), r) for x, l, r in ((-1.1, .10, .026), (-1.4, .15, .032), (-1.75, .12, .028), (-2.05, .17, .034), (-2.4, .09, .024), (.4, .09, .024), (.75, .07, .020), (2.7, .08, .022))], CH))
    # ───── 외투 자락: 뒤 t0, 양옆 t1 t2, 앞의 털 앞가리개 t3
    rag = lambda u, s: .030 * sin(u * 13 + s) + .022 * sin(u * 31 + 2 * s) + .014 * sin(u * 67)
    skirt = {}; LEG = dict(t0=.72, t1=.45, t2=.45); legs = lambda nm, q: K.drape2(b, q, TAILS[int(nm[1])], lambda V: LEG[nm] + 0 * V[:, 0]) if nm in LEG else q
    def coatk(nm, a0, a1, top, dr, nu, seed, mat='coat', off=.030, **k): a = lambda u: lerp(a1, a0, u); q = K.hang(TAILS, nm, 'pelvis', lambda u: CU(a(u), top, off), lambda u: np.stack([sin(a(u)), 0 * u, cos(a(u))], -1), lambda u: dr + rag(u, seed), mat, nu, 9, k.get('flare', .20), k.get('fold', .034), k.get('waves', 2.), wide=k.get('wide', .10), seed=seed, th=.011); skirt[nm] = q[0]; add(legs(nm, q))
    coatk('t0', pi - .95, pi + .95, -.050, .60, 16, .6, waves=2.5); coatk('t1', .94, 2.16, -.050, .57, 11, 1.9, flare=.26); coatk('t2', -2.16, -.94, -.050, .57, 11, 3.1, flare=.26); coatk('t3', -.40, .40, -.075, .40, 7, 5., 'flap', .024, flare=.10, fold=.010, wide=.0)
    for nm, n in (('t0', 24), ('t1', 18), ('t2', 18), ('t3', 9)):            # 밑단에는 털과 고드름
        q = skirt[nm]; m = q.A['v'] > .999; X_, N_ = q.V[m], q.N[m]; s = np.linspace(0, len(X_) - 1.001, n); i = s.astype(int); f = (s - i)[:, None]; p = X_[i] * (1 - f) + X_[i + 1] * f; nn = N_[i]; nn = nn * np.sign(np.sum(nn * (p * [1, 0, 1]), 1))[:, None]; add(legs(nm, furband('hem' + nm, p + [0, .040, 0], nn, np.array([[0, -1., 0]]), 'tail:' + nm, rng, .092, .066, .16, .16, close=False)))
        if nm != 't3': add(legs(nm, icic('trim' + nm, [(x + [0, -.004, 0] - y * .006, np.array([0, -l, 0]), r) for x, y, l, r in zip(p[2::4], nn[2::4], rng.uniform(.06, .14, 9), rng.uniform(.020, .030, 9))], 'tail:' + nm)))
    # 허리의 등불 t4
    O = CU(1.02, -.050, .062); TAILS.append(('t4', 'pelvis', O, O - [0, .30, 0])); LW = 'tail:t4'; C = O - [0, .185, 0]; add(loft('lampr', [O + [0, .02, -.01], O - [0, .04, 0], O - [0, .085, 0]], .0075, 'ropef', LW, 'outfit', 6, 3), revolve('lampt', [(.0004, .100), (.012, .096), (.016, .078), (.046, .058), (.058, .046), (.056, .038)], C, I, 'brass', LW, 'outfit', 12), revolve('lampb', [(.054, -.052), (.062, -.060), (.062, -.078), (.0004, -.080)], C, I, 'brass', LW, 'outfit', 12), revolve('lampg', [(.040, -.056), (.047, -.02), (.047, .02), (.040, .046)], C, I, 'glow', LW, 'outfit', 12, dens=1.2)); add([loft(f'lampc{i}', [C + [sin(a) * .055, -.056, cos(a) * .055], C + [sin(a) * .062, 0, cos(a) * .062], C + [sin(a) * .053, .044, cos(a) * .053]], .0062, 'brass', LW, 'outfit', 5, 3, up=(sin(a), 0, cos(a))) for i, a in enumerate(circ(5))])
    # 오른쪽 앞허리의 감방 열쇠 꾸러미와 끊어진 족쇄 t5
    O, R = frame(CU, -.80, -.052, .046); X, n_ = R[:, 0], unit(R[:, 2] * [1, 0, 1]); Y = np.array([0, 1., 0]); TAILS.append(('t5', 'pelvis', O, O - [0, .36, 0])); KW = 'tail:t5'; KR = .066; C = O - Y * (KR + .030) + n_ * .014; F3 = np.stack([X, Y, np.cross(X, Y)], 1)
    add(K.bricks('keyh', [(O - Y * .010 - n_ * .004, R, (.040, .062, .020))], 'steelf', PV, bev=.25), K.studs('keyhn', np.array([O + n_ * .015 + Y * .008]), n_[None], .0100, 'brass', PV), ring('keyloop', C + Y * KR + Y * .010, np.stack([n_, Y, np.cross(n_, Y)], 1), .020, .0062, 'steelf', KW, 'outfit', 12, 5), ring('keyring', C, F3, KR, .0088, 'steelf', KW, 'outfit', 22, 6)); I0 = np.eye(3)
    for nm, mt, L in (('keya', 'brass', ((-1.02, 1.0, .010), (.12, 1.16, .017), (1.05, .92, .010))), ('keyb', 'steelf', ((-.45, 1.08, -.004), (.62, 1.06, -.003)))):      # (고리 위의 각, 크기, 앞뒤). 활, 대, 이빨
        it = []
        for a_, k, z in L: q = C + (X * sin(a_) - Y * cos(a_)) * KR + n_ * z; dn = unit(X * sin(a_) * .42 - Y); s_ = np.cross(-dn, n_); it.append((q, np.stack([unit(s_), -dn, np.cross(unit(s_), -dn)], 1), k))
        add(K.scatter(nm + 'r', ring('kr', np.array([0, -.022, 0]), I0, .0230, .0062, mt, KW, 'outfit', 10, 5), it), K.scatter(nm + 's', revolve('ks', [(.0004, -.160), (.0088, -.158), (.0088, -.066), (.0135, -.062), (.0135, -.054), (.0088, -.050), (.0088, -.042)], np.zeros(3), I0, mt, KW, 'outfit', 7), it), K.scatter(nm + 't', K.bricks('kt', [(np.array([.022, y, -.0055]), I0, (.034, h, .011)) for y, h in ((-.146, .014), (-.120, .018))], mt, KW, bev=.15), it))
    A = CU(-1.08, -.058, .066); m_ = unit(A * [1, 0, 1]); E = A - [0, .215, 0] + m_ * .012; add(K.studs('shkn', A[None] + Y * .012, m_[None], .0170, 'steelf', PV, 'nut'), K.links('shkc', lambda t: A + np.outer(t, E - A), lambda t: np.repeat(m_[None], len(t), 0), .046, KW, 2.45, mat='steelf'))
    f = np.stack([unit(np.cross(Y, m_)), Y, m_], 1); H = E - Y * .016; arc = lambda c, a: c + np.multiply.outer(cos(a), f[:, 0]) * .050 + np.multiply.outer(sin(a), f[:, 1]) * .050; c1 = H - Y * .050; a1, a2 = np.linspace(1.75, 4.55, 10), np.linspace(-1.55, 1.15, 10); c2 = c1 + f[:, 0] * .034 - Y * .014      # 벌어진 두 쪽
    for i, (c, a) in enumerate(((c1, a1), (c2, a2))): p = arc(c, a); add(sweep(f'shkb{i}', p, [(-.017, -.006), (.017, -.006), (.017, .004), (.013, .007), (-.013, .007), (-.017, .004)], 'steelf', KW, 'outfit', up=p - c, dens=.9), K.bricks(f'shkl{i}', [(p[k] - m_ * .021, (lambda t: np.stack([t, np.cross(m_, t), m_], 1))(unit(p[k] - c)), (.030, .022, .042)) for k in (0, -1)], 'steelf', KW, bev=.2))
    # ───── 다리: 무릎판, 긴 장화, 털 목, 발등의 얼음
    TG, SK = M['thigh'], M['shin']; KN = {'knL': 1}
    pair(shell('knee', SK, -1.2, 1.2, lambda u: -.090 + .034 * mid(u), lambda u: .092 - .040 * mid(u), .032, .012, .008, 11, 6, 'steelf', {'knHL': 1}, 'outfit', crown=.026, relief=lambda u, v, x, z: .010 * bump(2 * u - 1, 0, .16)))
    pair(sheet('shaft', lambda u, v: SK(u * 2 * pi + pi, lerp(-.350, -.120, v), lerp(.016, .040, v) + .006 * sin(v * 13 + 1.5 * sin(u * 2 * pi)) * (1 - v)), loop(21), loop(6), 'boot', 'body', 'outfit', back=False)); a = circ(18); pair(furband('bfur', SK(a, 0 * a - .125, .034), up_(SK, a, 0 * a - .125, .03), SK(a, 0 * a - .2, 0.) - SK(a, 0 * a - .1, 0.), KN, rng, .098, .068, .42, .20, rows=2, dy=.022))
    pair(shell('greave', SK, -.95, .95, lambda u: -.340 + .02 * mid(u), lambda u: -.185 - .012 * mid(u), .036, .012, .008, 9, 4, 'steelf', KN, 'outfit', relief=lambda u, v, x, z: .012 * bump(2 * u - 1, 0, .20) + .007 * ss(.028, .004, z))); q = K.boots(b, 1.44, 1.18, .055, cap='steelf'); pair(q)
    t_ = B['toL'].p; add(cluster('toeice', t_ + [.030, .020, -.02], .030, (.5, .8, .1), {'anL': 1}, rng, [(.070, .110), (.055, .085), (.050, .070)], .8, 1), K.other(cluster('toeice2', t_ + [.020, .030, -.05], .030, (.6, .7, -.1), {'anL': 1}, rng, [(.055, .085), (.045, .065)], .8, 1))); O, R = frame(SK, .75, -.235, .030); add(cluster('shinice', O, .050, tuple(R[:, 2] + R[:, 1] * .7), KN, rng, [(.075, .150), (.060, .115), (.055, .10), (.045, .08)], .8, 2))
    # ───── 팔: 오른팔은 쇠 토시와 털, 왼팔은 팔꿈치부터 얼음에 묻혔다
    F, U, HN = M['farm'], M['uarm'], M['hand']; LA = {'elL': 1}; a = circ(16)
    pair(furband('cuff', F(a, 0 * a - .235, .024), up_(F, a, 0 * a - .235, .02), F(a, 0 * a - .30, 0.) - F(a, 0 * a - .20, 0.), LA, rng, .080, .060, .50, .20, rows=2, dy=.018)); g_ = lambda y: .020 + .020 * ss(-.22, -.06, y); G = lambda a, y, o=0.: F(a, y, g_(np.asarray(y, float)) + o)
    pair(shell('vamb', G, o_ - 1.75, o_ + 1.75, -.236, lambda u: -.052 - .030 * mid(u), .0, .012, .008, 14, 5, 'steelf', LA, 'outfit', relief=lambda u, v, x, z: .010 * ss(.032, .004, z) + .010 * bump(2 * u - 1, 0, .12)))
    pair(shell('hand', HN, o_ - 1.0, o_ + .92, lambda u: -.092 - .008 * sin(pi * u), -.004, .010, .009, .006, 8, 4, 'steelf', {'wrL': 1}, 'outfit', relief=lambda u, v, x, z: .006 * abs(sin(u * 4 * pi)) ** .6 * (1 - ss(.10, .30, v))))
    for i, (x, y, w, h) in enumerate(((o_ - .1, -.085, .110, .30), (o_ + .75, -.110, .090, .22), (o_ - .95, -.120, .085, .19), (o_ + .25, -.170, .085, .19), (o_ - .60, -.200, .070, .13), (o_ + .9, -.205, .060, .11), (o_ + 1.35, -.150, .065, .13))): O, R = frame(F, x, y, .020); d = unit(R[:, 2] * .80 + B['elL'].R[:, 1] * .75); add(berg(f'armice{i}', [(O, axes(d, B['elL'].R[:, 0], i * 1.3), (w, h, w * .8))], LA, 30 + i))
    k = np.linspace(-.200, -.080, 3); add(K.other(K.studs('armnut', G(0 * k + o_ - .55, k, .014), up_(G, 0 * k + o_ - .55, k, .014), .0120, 'brass', LA)))
    # ───── 도끼: 부러진 돛대 자루, 쇠 머리, 부채처럼 자란 얼음 날
    O, R, r = K.grip(b, 'R', .1, -.05); q = -.25; R = R @ np.array([[cos(q), 0, sin(q)], [0, 1, 0], [-sin(q), 0, cos(q)]]); L_ = .580; at = lambda s, x=0., z=0.: O + R @ np.array([x, s, z]); add(K.haft('haft', O, R, -.172, L_ + .085, lambda v: .024 + .006 * bump(v, .0, .05) + .005 * v, HR, 'oak', wrap='ropef', n=9, bands=(-.150, .150, .400), band='steelf', hold=.085))
    HX = np.stack([R[:, 0], R[:, 1], R[:, 2]], 1); add(revolve('axeh', [(.040, -.075), (.052, -.068), (.056, -.030), (.056, .030), (.052, .068), (.040, .075)], at(L_), HX, 'steelf', HR, 'outfit', 12, sq=.35)); f = np.linspace(-1.02, 1.02, 13); arc = lambda f, r, x=0.: at(L_ - .015) + np.multiply.outer(r * sin(f), R[:, 1]) + np.multiply.outer(r * cos(f), R[:, 2]) + R[:, 0] * x
    def bladef(u, v): f = lerp(-1.02, 1.02, u); w = lerp(.32, 1., v ** 1.3); r = lerp(.040, .190, v); return at(L_ - .015) + (r * sin(f * w))[..., None] * R[:, 1] + (r * cos(f * w))[..., None] * R[:, 2]
    for s in (1, -1): add(turn(sheet('axeb%d' % (s > 0), lambda u, v, s=s: bladef(u, v) + R[:, 0] * (s * lerp(.026, .011, v))[..., None], loop(11), loop(4), 'steelf', HR, 'outfit', back=False, hem=(0, 0, 0, 1))[0], at(L_ - .015, -s * 9.)))
    for i, (x, w, h) in enumerate(((0., .140, .35), (.36, .120, .32), (-.36, .125, .33), (.72, .110, .28), (-.72, .110, .30), (1.06, .095, .235), (-1.06, .100, .26), (.18, .090, .28), (-.18, .090, .27), (.55, .080, .23), (-.55, .080, .24))): d = arc(np.array([x]), 1.)[0] - arc(np.array([x]), 0.)[0]; add(berg(f'axeice{i}', [(arc(np.array([x]), .115 if i < 7 else .150, 0 if i < 7 else .012 * (-1) ** i)[0], np.stack([np.cross(unit(d), R[:, 0]), unit(d), R[:, 0]], 1), (w, h, .046 if i < 7 else .052))], HR, 50 + i, n=6, tip=.36, lean=.5))
    add(K.horn('pick', [at(L_, 0, -.03), at(L_ + .004, 0, -.11), at(L_ - .012, 0, -.19), at(L_ - .055, 0, -.265)], .042, 'steelf', HR, 8, 7, up=R[:, 0], pw=.8), cluster('pickice', at(L_ + .02, 0, -.07), .030, tuple(R[:, 1] * .7 - R[:, 2] * .7), HR, rng, [(.055, .120), (.045, .09), (.040, .07)], .7, 1), berg('topice', [(at(L_ + .060), axes(R[:, 1], R[:, 2]), (.075, .150, .060))], HR, 77)); S['O'] = at(L_)
    S['P'] = P; return K.one(P)

MATS = K.MATS + ('ice', 'icicle', 'fur', 'pelt', 'coat', 'steelf', 'ropef', 'mask', 'eyes', 'felt', 'oak', 'flap')
def frost(c, q, amt=1., hem=.0):
    """윗면과 가장자리에 앉은 서리와 눈"""
    P = c['P']; f = 1 - abs(fbm(P, 34, 3, 53) * 2 - 1); n = .70 * fbm(P, 13, 4, 51) + .30 * f; g = fbm(P, 90, 3, 52); k = amt * clamp(ss(.45, .85, c['N'][..., 1] + 1.3 * (n - .55)) + .80 * ss(.66, .74, n) + hem * ss(.62, .74, n + .30 * ss(.050, .0, c['d']))); k = clamp(k * (.60 + .8 * g)); k = .55 * k + .45 * ss(.25, .70, k) * amt; q['col'] = K.mix(q['col'], FROST * (.78 + .44 * g)[..., None], k); q['rough'] = lerp(q['rough'], .80 - .35 * ss(.5, .8, g), k); q['metal'] = q['metal'] * (1 - .9 * k); q['h'] = q['h'] + .0030 * k + .0010 * k * g; return q
def material(mt, c, m):
    P, z = c['P'], 0 * c['d']
    if mt == 'ice':                                                         # 깊은 속은 짙은 푸른빛, 모서리와 끝은 희다. 금 간 결이 속에서 비친다
        v, eu, fa = clamp(c['v']), np.minimum(c['u'], 1 - c['u']), c['fac']; n = fbm(np.stack([c['u'] * 3.2 + fa * 40, v * 2.6, fa * 17], -1), 1., 4, 3); vein = ss(.07, .010, abs(fbm(np.stack([c['u'] * 1.6 + fa * 23, v * 4.2, fa * 9], -1), 1., 3, 9) - .5)); e = ss(.13, .0, eu + .05 * (n - .5)); t = clamp(.04 + .42 * fa + .50 * v ** 1.6 + .9 * (n - .5)); col = K.mix(K.rgb(.010, .045, .125) + 0 * P, K.rgb(.24, .42, .54), t); col = K.mix(col, K.rgb(.74, .86, .91), np.maximum(.80 * e, np.maximum(.55 * vein, .75 * ss(.62, 1., v + .25 * (n - .5))))); sn = ss(.18, .02, v + .16 * (n - .5)); sn = np.maximum(sn, .8 * ss(.55, .9, c['N'][..., 1]) * ss(.45, .62, n)); col = K.mix(col, FROST, sn * .85)
        return dict(col=col, rough=clamp(.07 + .20 * e + .60 * sn + .10 * n), metal=z, h=.0025 * vein + .004 * e + .003 * sn * n, emi=DEEP * ((1 - .7 * e) * (1 - sn) * (.012 + .16 * ss(.70, .10, v) * ss(.40, .68, n) + .02 * fa) + .03 * vein)[..., None])
    if mt == 'icicle': n = fbm(P, 34, 3, 3); v = c['v']; col = K.mix(K.rgb(.16, .33, .47) + 0 * P, K.rgb(.74, .85, .91), clamp(.42 + 1.1 * (n - .4) + .35 * ss(.3, .0, v))); return dict(col=col, rough=.10 + .30 * ss(.45, .7, n), metal=z, h=.003 * n, emi=DEEP * (.01 + .05 * ss(.2, 1., v))[..., None])
    if mt == 'fur':                                                         # 결은 길이 방향. 뿌리는 어둡고 끝에는 서리
        x, v = c['u'], c['v']; s = fbm(np.stack([x * 6, v * 1.6, 0 * x], -1), 1., 3, 5); q = (x + .10 * (s - .5) * (1 + v)) * 17; i = np.floor(q); a = _h(i.astype(np.int64), 0 * i.astype(np.int64), 3); s2 = 1 - abs(np.mod(q, 1) - .5) * 2; s2 = s2 ** .7      # 가닥마다 밝기와 시작 자리가 다르다
        t = clamp(-.10 + 1.02 * v + .55 * (a - .5) + .25 * (s2 - .5)); col = K.mix(K.rgb(.016, .020, .032) + 0 * P, K.rgb(.20, .225, .26), ss(.0, .55, t)); col = K.mix(col, K.rgb(.74, .79, .83), ss(.50, 1., t)); return dict(col=col * (.45 + .55 * ss(.0, .45, s2))[..., None], rough=.82 + .1 * a, metal=z, h=.0032 * s2 + .0012 * a)
    if mt == 'pelt': s = fbm(P * [60, 9, 60], 1., 3, 4); n = fbm(P, 12, 3, 5); t = clamp(.25 + .8 * (s - .5) + .8 * (n - .4)); col = K.mix(K.rgb(.050, .064, .088) + 0 * P, K.rgb(.42, .47, .52), t); return dict(col=col * (.35 + .65 * c['ao'])[..., None], rough=.92 + z, metal=z, h=.005 * s)
    if mt in ('coat', 'felt'):                                              # 짙은 남색 두꺼운 모직. 단에는 서리
        q = K.cloth(c, (.017, .036, .088), .88); q['col'] = q['col'] * 1.12; d, (s, L) = c['d'], K.border(c); big = (np.minimum(c['L'], c['H']) > .20) * (L > .10); y = abs(d - .052); t = abs(np.mod(s / .030, 1) - .5) * .030; br = np.maximum(ss(.0036, .0018, y - .0085 * abs(sin(s / .030 * pi))) * ss(-.0036, -.0010, y - .0085 * abs(sin(s / .030 * pi))), ss(.0044, .0024, np.hypot(t, y))) * big; br = np.maximum(br, ss(.0036, .0018, abs(d - .034)) * big); br = np.maximum(br, ss(.0036, .0018, abs(d - .070)) * big)
        q['col'] = K.mix(q['col'], K.rgb(.42, .265, .085) * (.5 + .8 * fbm(P, 60, 2, 3))[..., None], br); q['metal'] = np.maximum(q['metal'], .7 * br); q['rough'] = lerp(q['rough'], .42, br); q['h'] = q['h'] + .0024 * br
        if mt == 'coat': K.tailor(q, c, S['b'], (.017, .036, .088))
        return frost(c, q, .58 if mt == 'coat' else .50, .8)
    if mt == 'steelf': q = K.metal(c, base=.20, tint=(.80, .93, 1.12), edge=.75, rough=.34, rust=.16, dent=1.6, rivet=.070); return frost(c, q, .50, .55)
    if mt == 'ropef': q = K._rope(c); q['col'] = q['col'] * .85; n = fbm(P, 30, 3, 7); k = ss(.42, .66, n + .20 * (c['N'][..., 1])); q['col'] = K.mix(q['col'], FROST, k * .85); q['rough'] = lerp(q['rough'], .5, k); return q
    if mt == 'mask':                                                        # 얼음이 된 얼굴: 움푹한 곳은 짙고 튀어나온 곳은 희다
        n = fbm(P, 24, 4, 3); e = S['eye']; X = P * [1, 1, 1]; X[..., 0] = abs(X[..., 0]); r = np.linalg.norm((X - e) * [1, 1.35, .6], axis=-1); so = ss(.052, .026, r); vein = ss(.07, .012, abs(fbm(P, 17, 3, 9) - .5)); t = clamp(.10 + 1.0 * (n - .4) + 1.5 * (c['ao'] - .50)); col = K.mix(K.rgb(.020, .070, .150) + 0 * P, K.rgb(.42, .58, .68), t); col = K.mix(col, K.rgb(.75, .86, .92), .55 * vein); col = K.mix(col, K.rgb(.004, .012, .030), so); core = ss(.022, .008, np.linalg.norm((X - e) * [1, 1.9, .5], axis=-1)); return dict(col=col, rough=.14 + .25 * n, metal=z, h=.003 * vein + .002 * n, emi=DEEP * (.015 + .05 * vein * (1 - so) + .16 * so)[..., None] + ACC * [.8, 1, 1] * core[..., None])
    if mt == 'eyes': t = clamp(c['v']); return dict(col=K.rgb(.3, .6, .8) + 0 * P, rough=z + .15, metal=z, h=z, emi=K.mix(DEEP + 0 * P, ACC * [.75, 1, 1], ss(.35, .8, t)) * (.55 + .45 * t)[..., None])
    if mt == 'glow': n = fbm(P * [1, .5, 1], 26, 3, 2); return dict(col=DEEP * .25 + 0 * P, rough=z + .12, metal=z, h=z, emi=(lambda k: K.mix(DEEP * .28 + 0 * P, ACC * [.75, 1, 1], k) * (.40 + .75 * k)[..., None])(clamp(bump(c['v'], .42, .42) * (.45 + 1.1 * n))))
    if mt == 'heart': return K._heartmat(c, DEEP * 1.)
    if mt == 'brass': return frost(c, K.material(mt, c, ACC, base=.42, tint=(1, .66, .30), verd=0.), .45, .15)
    if mt == 'oak': g = fbm(P * 1., 20, 4, 4); w = abs(np.mod(fbm(P * [26, 26, 26], 1., 3, 6) * 4, 1) - .5) * 2; col = K.rgb(.120, .075, .048) * (.35 + .8 * g + .35 * w)[..., None]; return frost(c, dict(col=col, rough=.78 + .1 * g, metal=z, h=.0022 * w), .75, 0)
    if mt == 'strap': return frost(c, K.material(mt, c, ACC, tint=(.050, .036, .032)), .45)
    if mt == 'boot': return frost(c, K.material(mt, c, ACC, tint=(.050, .036, .030)), .42)
    if mt == 'flap': return frost(c, K.tanned(c, (.090, .060, .048), .5), .55, .5)
    if mt == 'glove': return frost(c, K.material(mt, c, ACC, tint=(.052, .038, .032)), .25)
    if mt == 'lead': return K.material(mt, c, ACC)
    return K.material(mt, c, ACC)

def finish(out, c, pid, parts, m):
    """털과 얼음은 사본끼리 그늘을 나눠 쓰므로 묻힌 사본 때문에 검어지지 않게 그늘의 바닥값을 올린다"""
    k = np.isin(pid, [i for i, p in enumerate(parts) if p.mat in ('fur', 'ice', 'icicle')]); c['ao'] = np.where(k, np.maximum(c['ao'], .72), c['ao'])
