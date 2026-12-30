"""셀레인(SELEINE): 별자리 줄을 쓰는 밤하늘의 점성술사이자 결투가. 남보라 벨벳과 비단, 달빛 은 갑옷, 금세공, 등 뒤의 후광 고리"""
import copy
import numpy as np
from kit import *
import mh, skin
from asher import foot
W = .9
def spec():
    lr = mh.lr; s = mh.macro(sex=.18, muscle=.62, weight=.36, race=(.6, .4, 0), ideal=1)
    s.update({'neck/neck-scale-vert-incr': .15, 'neck/neck-scale-horiz-decr': .2, 'torso/measure-waist-circ-decr': .25, 'torso/torso-scale-depth-decr': .15,
              'head/head-oval': .4, 'head/head-fat-decr': .35, 'head/head-scale-horiz-decr': .15, 'chin/chin-width-decr': .25, 'chin/chin-prominent-incr': .55, 'chin/chin-prognathism-incr': .35, 'mouth/mouth-scale-depth-decr': 1.,
              'nose/nose-scale-horiz-decr': .8, 'nose/nose-scale-depth-decr': 1., 'nose/nose-volume-decr': .8, 'nose/nose-hump-decr': .6, 'eyebrows/eyebrows-angle-up': .1})
    s.update(lr('cheek/*-cheek-bones-incr', .3)); s.update(lr('eyes/*-eye-corner2-up', .35)); s.update(lr('eyes/*-eye-scale-incr', .1)); s.update(lr('ears/*-ear-wing-decr', .9)); s.update(lr('ears/*-ear-scale-decr', .5)); return s

TAILS = []                                        # 옷자락 뼈: 뒤 t0 t1, 옆 t2 t3, 앞 t4
EXTRA = [('lamp', 'pelvis', (-.135, .030, .085))]   # 허리의 아스트롤라베가 진자처럼 흔들린다
HAIR = (.0105, .0085, .026); IRIS = (.42, .33, 1.); SKIN = dict(tone=(.560, .375, .310), scar=0., beard=0., brow=0., lips=(.40, .16, .17)); EMIT = {'outfit': 2.4, 'skin': 3.2}
HALO = np.array([0, .55, -.235]); HR = .27        # 후광 중심과 반지름. 달릴 때 뒤로 젖힌 팔이 고리를 지나지 않는 높이로 잡았다
BB = {}
MQ = .094; EDGE = np.array([(0, .740), (.050, .741), (.104, .736), (.112, .700), (.111, .664), (.098, .630), (.076, .600), (.050, .577), (.024, .559), (.006, .5515), (0, .551)])     # 가면 가장자리(각도 x MQ, 높이)

# ───────────────────────── 이 캐릭터에만 쓰는 도구 ─────────────────────────
def taper(name, path, up, prof, sc, mat, W, mod, dens=1., closed=False):
    """굵기가 변하는 띠. sc: 점마다 단면 배율 (옆, 위). 끝을 0 가까이 두면 뾰족하게 닫힌다"""
    path = np.asarray(path, float); up = np.broadcast_to(np.asarray(up, float), path.shape); sc = np.asarray(sc, float); sc = np.maximum(np.stack([sc, sc], -1) if sc.ndim == 1 else sc, 2e-3)
    p = sweep(name, path, prof, mat, W, mod, up=up, closed=closed, dens=dens); t = unit(np.roll(path, -1, 0) - np.roll(path, 1, 0) if closed else np.gradient(path, axis=0)); u = unit(up - np.sum(up * t, -1, keepdims=True) * t); s = np.cross(t, u)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]); ds = np.gradient(sc, np.maximum(L, np.arange(len(L)) * 1e-7), axis=0) if not closed else sc * 0
    if closed: path, sc, ds, t, u, s = (np.concatenate([x, x[:1]]) for x in (path, sc, ds, t, u, s))
    m = len(path); V = p.V.reshape(m, -1, 3) - path[:, None]; N = p.N.reshape(m, -1, 3); q0, q1 = np.einsum('mkc,mc->mk', V, s), np.einsum('mkc,mc->mk', V, u); n0, n1 = np.einsum('mkc,mc->mk', N, s), np.einsum('mkc,mc->mk', N, u)
    a, b = sc[:, :1], sc[:, 1:]; V = path[:, None] + (q0 * a)[..., None] * s[:, None] + (q1 * b)[..., None] * u[:, None]
    N = unit((n0 * b)[..., None] * s[:, None] + (n1 * a)[..., None] * u[:, None] - (q0 * ds[:, :1] * n0 * b + q1 * ds[:, 1:] * n1 * a)[..., None] * t[:, None]); p.V, p.N = V.reshape(-1, 3), N.reshape(-1, 3); g = np.cross(p.V[p.F[:, 1]] - p.V[p.F[:, 0]], p.V[p.F[:, 2]] - p.V[p.F[:, 0]]); p.F = p.F if np.sum(g * p.N[p.F[:, 0]]) > 0 else p.F[:, ::-1]; return p
def blade(w, h): return [(-w, 0), (-.07 * w, .94 * h), (.07 * w, .94 * h), (w, 0), (.07 * w, -.94 * h), (-.07 * w, -.94 * h)]       # 능선이 선 칼날 단면
def rod(r, n=6): return [(r * cos(a), r * sin(a)) for a in np.linspace(0, 2 * pi, n, endpoint=False)]
def bar(w, h, c=.3): c *= h; return [(-w, -h + c), (-w, h - c), (-w + c, h), (w - c, h), (w, h - c), (w, -h + c), (w - c, -h), (-w + c, -h)]
def frame(surf, a, y, o=0.):
    """곡면 위 한 점과 그 자리의 틀(열: 옆, 위, 바깥)"""
    f = lambda a, y, o: surf(np.array(float(a)), np.array(float(y)), np.array(float(o))); e = .01; p = f(a, y, o); x = f(a + e, y, o) - f(a - e, y, o); u = f(a, y + e, o) - f(a, y - e, o); n = unit(np.cross(x, u)); n = n * np.sign(n @ (f(a, y, o + .01) - p)); x = unit(np.cross([0, 1., 0], n)); return p, np.stack([x, np.cross(n, x), n], 1)
def rv(R): return np.stack([R[:, 0], R[:, 2], -R[:, 1]], 1)     # frame → revolve 축(위 = 바깥)
def ring(name, O, R, r, th, mat, W, mod, n=28, k=6, sq=None):
    a = np.linspace(0, 2 * pi, n, endpoint=False); return sweep(name, O + r * (cos(a)[:, None] * R[:, 0] + sin(a)[:, None] * R[:, 1]), rod(th, k), mat, W, mod, up=np.repeat(R[:, 2][None], n, 0), closed=True, dens=.7)
def crescent(name, O, R, r, w, h, span, mat, W, mod, n=25, flip=1, dens=1.):
    """초승달: 바깥 원은 그대로, 안쪽 원이 끝에서 만난다. 뿔이 위로"""
    s = np.linspace(-1, 1, n); k = clamp(1 - abs(s) ** 2.1) ** .85; a = -pi / 2 + s * span; q = r - w * k; return taper(name, O + (q * cos(a))[:, None] * R[:, 0] + (q * sin(a) * flip)[:, None] * R[:, 1], R[:, 2], blade(w, h), np.stack([k, .35 * k ** .5 + .65 * k], -1), mat, W, mod, dens)
def share(name, L):
    """같은 그림을 나눠 쓰는 조각들을 부품 하나로"""
    r = L[0]; m = len(r.V); return Part(name, np.concatenate([x.V for x in L]), np.concatenate([x.F + i * m for i, x in enumerate(L)]), np.concatenate([r.uv] * len(L)), r.mat, r.W, r.mod, r.dens, None, {k: np.concatenate([x.A[k] for x in L]) for k in r.A}, np.concatenate([x.N for x in L]))
def facets(name, items, W, mod, table=0, mat='gem', dens=1.):
    """각진 보석. items: [(중심, 틀, (너비, 높이, 두께))]. table>0 이면 앞을 평평하게 깎은 물림 보석, 0 이면 팔면체 별"""
    if table: k = table; o = [(0, 1, 0), (1, 0, 0), (0, -1, 0), (-1, 0, 0)]; q = [(k, k, 1), (k, -k, 1), (-k, -k, 1), (-k, k, 1)]; T = [t for i in range(4) for t in ((o[i], q[i - 1], q[i]), (o[i], q[i], o[(i + 1) % 4]))] + [(q[0], q[3], q[1]), (q[3], q[2], q[1])]
    else: X, Y, Z = np.eye(3); T = [(Y * a, X * b, Z * c) for a in (1, -1) for b in (1, -1) for c in (1, -1)]
    T = np.array(T, float); V = []; N = []; uv = []
    for O, R, z in items:
        t = T * np.array(z); n = unit(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])); f = np.sum(n * (t.mean(1) - [0, 0, 0 if not table else -z[2]]), 1) < 0; t[f] = t[f][:, ::-1]; n[f] *= -1; V.append(t.reshape(-1, 3) @ np.asarray(R).T + O); N.append(np.repeat(n, 3, 0) @ np.asarray(R).T)
        if not uv:
            x0 = 0
            for tr in t: a, b, c = tr; e = unit(b - a); L = np.linalg.norm(b - a); x = (c - a) @ e; h = np.linalg.norm((c - a) - x * e); lo = min(0, x); uv += [(x0 - lo, 0), (x0 - lo + L, 0), (x0 - lo + x, h)]; x0 += max(L, x) - lo + .004
    m = len(items); n = len(T) * 3; k = np.tile(np.repeat(np.arange(len(T)), 3), m) / len(T); return Part(name, np.concatenate(V), np.arange(n * m).reshape(-1, 3), np.array(uv * m), mat, W, mod, dens, None, dict(d=np.full(n * m, .05), u=k, v=k), np.concatenate(N))
def gaps(tree, X):
    """면까지의 거리(속이면 음수)"""
    return np.array([(-1 if np.array(n) @ (np.array(h) - p) > 0 else 1) * k for p, (h, n, _, k) in ((p, tree.find_nearest(Vector(p))) for p in X)])
def hug(tree, t):
    """몸통 지도는 매끈하게 깎여 가슴이 높은 곳에서 살 속으로 들어간다. 모자란 만큼 부드럽게 부풀려 몸을 감싸게 한다"""
    t = copy.copy(t); t.r = t.r.copy(); ys = np.linspace(t.y0, t.y1, t.ny); j, i = np.meshgrid(np.where((ys > .06) & (ys < .40))[0], np.arange(t.na), indexing='ij'); a = i / t.na * 2 * pi
    for _ in range(4): X = t(a, ys[j], 0.); lack = np.zeros_like(t.r); lack[j, i] = np.where(abs(X[..., 0]) < .162, np.maximum(.0005 - gaps(tree, X.reshape(-1, 3)).reshape(i.shape), 0), 0); t.r = t.r + blur(np.maximum(lack, blur(lack, 1, 1)), 2, 2) * 1.2
    return t
def rows(P, t): return spline(np.asarray(P, float), t)

# 머리카락 겉면: (높이, 옆, 앞, 뒤, 중심 z). 정수리에서 턱선까지
HROW = np.array([[.833, .001, .001, .001, .008], [.827, .040, .045, .050, .015], [.807, .070, .080, .086, .022], [.777, .089, .101, .111, .027], [.740, .098, .112, .123, .030], [.702, .102, .116, .128, .030], [.664, .104, .116, .126, .030], [.626, .104, .114, .117, .030], [.590, .101, .110, .100, .030], [.556, .096, .104, .084, .030], [.522, .090, .098, .072, .030]])
def HS(a, q, o=0.):
    a, q, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(q, float), np.asarray(o, float)); R = rows(HROW, q); c, s = cos(a), sin(a); o_ = o * ss(0, .14, q); k = (abs(c) ** 2.25 + abs(s) ** 2.25) ** (-1 / 2.25); return np.stack([s * k * (R[..., 1] + o_), R[..., 0] + o * (1 - ss(.0, .30, q)), R[..., 4] + c * k * (np.where(c > 0, R[..., 2], R[..., 3]) + o_)], -1)
HQ = lambda y: np.interp(-np.asarray(y, float), -HROW[:, 0], np.linspace(0, 1, len(HROW)))

def build(b):
    M, B = b.M, b.B; BB.update(B); P = []; TAILS.clear(); add = lambda *q: [P.extend(x if isinstance(x, list) else [x]) for x in q] and None
    def pair(q):
        for x in (q if isinstance(q, list) else [q]): P.extend([x, flip_x(x)])
    sk = bvh(b.V, b.T); T, T2 = hug(sk, M['torso']), hug(sk, M['torso2']); I = np.eye(3); peak = lambda u, p=1.3: (1 - abs(2 * u - 1)) ** p; vee = lambda u, p=1.3: abs(2 * u - 1) ** p; bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
    loop = lambda n: np.linspace(0, 1, n); CH = {'chest': 1}
    # ───── 몸통: 몸에 맞춘 벨벳 상의
    def bodice(u, v):
        a = pi + u * 2 * pi; side = np.maximum(bump(np.mod(a, 2 * pi), pi / 2, .42), bump(np.mod(a, 2 * pi), 1.5 * pi, .42)); y = lerp(.078, .412 - .182 * side, v); return T(a, y, .0118 + .0012 * sin(y * 55 + 3 * sin(a * 2)) * side)
    add(sheet('bodice', bodice, loop(49), loop(13), 'velvet', 'body', 'outfit', .004, back=False, hem=(0, 0, 0, 1), dens=.75))
    # ───── 흉갑: 밤하늘 칠보에 금테. 가슴 가운데 능선, 아래는 뾰족하게
    def cui(u, v, x, y): return .0055 * bump(u, .5, .035) * (1 - .6 * v) + .004 * (bump(u, .27, .13) + bump(u, .73, .13)) * sin(pi * clamp(v * 1.1))
    add(panel('cuirass', T2, -1.08, 1.08, lambda u: .142 + .085 * vee(u, 1.2), lambda u: .372 + .012 * sin(2 * pi * abs(2 * u - 1)) - .075 * ss(.62, 1, abs(2 * u - 1)), .019, .008, .006, 30, 12, 'enamel', CH, relief=cui, dens=1.9))
    add(panel('plack', T2, -.80, .80, lambda u: .098 + .045 * vee(u, 1.2), lambda u: .175 + .050 * vee(u, 1.2), .0145, .006, .004, 22, 4, 'silver', {'spine': .6, 'chest': .4}, relief=lambda u, v, x, y: .004 * bump(u, .5, .04)))
    s = np.linspace(-1, 1, 33); k = clamp(1 - abs(s) ** 2.4) ** .8; pt = lambda o: T2(s * .86, .262 + .108 * abs(s) ** 1.7, o)          # 보석을 받치는 큰 초승달
    add(taper('moon', pt(.0325), pt(.06) - pt(.0325), blade(.0165, .0065), np.stack([k, .4 * k ** .4 + .6 * k], -1), 'silver', CH, 'armor'))
    O, R = frame(T2, 0, .318, .028); add(revolve('mount', [(.0325, -.010), (.0325, .0035), (.0295, .0055), (.0250, .0045), (.0225, .0015), (.0004, .0010)], O, rv(R), 'silver', CH, 'armor', 24), ring('mountring', O + R[:, 2] * .0045, R, .0335, .0030, 'gold', CH, 'armor', 30))
    g_ = np.array([(0, 1), (1, 0), (0, -1), (-1, 0)]) * [.0170, .0300]; q = np.concatenate([lerp(g_[i], g_[(i + 1) % 4], np.linspace(0, 1, 5)[:-1, None]) for i in range(4)])
    add(sweep('bezel', O + R[:, 2] * .004 + q @ R[:, :2].T, rod(.0022, 5), 'gold', CH, 'armor', up=np.repeat(R[:, 2][None], len(q), 0), closed=True, dens=.7), facets('gem', [(O + R[:, 2] * .004, R, (.0165, .0295, .0115))], CH, 'armor', .42, dens=1.6))
    # ───── 등: 칠보 등판, 달의 위상이 새겨진 척추판
    add(panel('backplate', T2, pi - 1.02, pi + 1.02, lambda u: .150 + .085 * vee(u, 1.2), lambda u: .378 - .070 * ss(.55, 1, abs(2 * u - 1)), .0165, .007, .006, 28, 11, 'enamel', CH, dens=1.8, relief=lambda u, v, x, y: .004 * (bump(u, .26, .14) + bump(u, .74, .14)) * sin(pi * v)))
    add(panel('spinal', T2, pi - .150, pi + .150, lambda u: .035 + .016 * vee(u, 1), lambda u: .275 - .012 * vee(u, 1), .0225, .006, .004, 7, 14, 'enamel', None, dens=1.8, relief=lambda u, v, x, y: .004 * (1 - vee(u, 2)))); P[-1].W = 'spine3'
    # ───── 후광: 등판의 원반에서 뻗은 은 가지가 고리를 받친다
    O, R = frame(T2, pi, .322, .021); hub = O + R[:, 2] * .010
    add(revolve('hub', [(.0470, -.012), (.0470, .0030), (.0430, .0070), (.0370, .0070), (.0345, .0040), (.0265, .0040), (.0235, .0110), (.0170, .0150), (.0120, .0155)], O, rv(R), 'silver', CH, 'armor', 28), ring('hubring', O + R[:, 2] * .0065, R, .0305, .0034, 'gold', CH, 'armor', 28), facets('hubgem', [(np.array([0, .318, -.1530]), R, (.0125, .0190, .0075))], CH, 'armor', .5))
    # 여기부터는 1인칭에서 눈앞을 지날 수 있어(싸울 때, 위를 보며 스윙할 때) 머리 장식과 함께 숨는 묶음에 둔다
    pol = lambda r, th, z=0.: HALO + np.stack(np.broadcast_arrays(r * cos(th), r * sin(th), z), -1); th = np.radians(np.linspace(-46, 226, 73)); e = abs(np.linspace(-1, 1, 73)); w = (1 - .55 * e ** 2.2) * np.sqrt(clamp((1 - e) / .035))
    add(taper('halo', pol(HR, th), [0, 0, 1.], bar(.0135, .0058), np.stack([w, .25 + .75 * w], -1) * clamp((1 - e) / .004)[:, None], 'silver', CH, 'hood', 1.4))
    x = np.linspace(-1, 1, 41); k = abs(x); p0 = pol(HR, np.radians(-46.)); c = np.stack([x * p0[0], .318 + (p0[1] - .318) * k ** 2.2, -.146 + (HALO[2] + .146) * ss(.08, .92, k)], -1); add(taper('cradle', c, [0, 0, -1.], blade(.0215, .0080), np.stack([1 - .62 * k ** 1.2, 1 - .25 * k], -1), 'silver', CH, 'hood'))
    zz = lambda x, y: np.interp(np.hypot(x, y - HALO[1]), [0, .19, .245, HR], [-.215, -.205, -.228, HALO[2]]); at = lambda x, y: np.array([x, y, zz(x, y)]); rg = lambda t: pol(HR - .006, np.radians(float(t))); SN = [np.array([0, .345, -.150]), at(.082, .452), at(.150, .560), at(.062, .668), at(-.098, .438), at(-.074, .585), rg(38), rg(168), rg(118), rg(4), rg(74)]
    rods = [(0, 1), (1, 2), (2, 6), (2, 3), (0, 4), (4, 7), (4, 5), (5, 8), (1, 9), (3, 10)]
    for i, j_ in rods: q = lerp(SN[i], SN[j_], np.linspace(0, 1, 3)[:, None]); add(sweep('strut', q, rod(.0030, 5), 'gold', CH, 'hood', up=np.repeat([[0, .1, 1.]], 3, 0), dens=.6))
    needles = [(np.radians(x), L) for x, L in ((-18, .105), (36, .122), (90, .150), (144, .122), (198, .105))]; sp = np.array([0, .05, .13, .22, .45, .72, .92, 1]); sw = np.array([.55, .55, 1, .92, .66, .36, .10, .0]); NL = []
    for i, (t, L) in enumerate(needles): NL.append(taper('needle', pol(HR + .009 + sp * L, t), [0, 0, 1.], blade(.0098, .0066), sw, 'silver', CH, 'hood'))
    add(share('needle', NL), share('collet', [revolve('collet', [(.0082, -.007), (.0098, -.003), (.0062, 0), (.0098, .003), (.0068, .008)], pol(HR + .013, t), np.array([[sin(t), cos(t), 0], [-cos(t), sin(t), 0], [0, 0, 1.]]), 'gold', CH, 'hood', 10) for t, L in needles]))
    st = [(SN[i], I, (z * .62, z, z * .5)) for i, z in ((1, .017), (2, .024), (3, .016), (4, .022), (5, .017))] + [(pol(HR, np.radians(x)), I, (.010, .017, .008)) for x in (-46, 226)]; add(facets('halostar', st, CH, 'hood'))
    # ───── 어깨 덧깃과 세운 깃, 목
    D = M['mantle']
    def yoke(u, v): a = pi + u * 2 * pi; t = lerp(.30 + .04 * cos(a), .80 + .05 * abs(cos(a)) + .11 * np.exp(-(np.minimum(np.mod(a, 2 * pi), 2 * pi - np.mod(a, 2 * pi)) / .42) ** 2), v); return D(a, t, .0135 + .0045 * sin(pi * v) + .004 * v)
    add(sheet('yoke', yoke, loop(49), np.r_[0, .1, .28, .46, .64, .82, .94, 1], 'velvet', 'body7', 'outfit', .0045, back=True, hem=(0, 0, 0, 1)))
    def collar(u, v): a = lerp(.46, 2 * pi - .46, u); c = cos(a); y = lerp(.446 - .012 * c, .546 - .016 * c + .012 * bump(abs(2 * u - 1), 1, .16), v); rx = lerp(.070, .082, v ** 1.4) + .010 * v ** 2 * bump(abs(2 * u - 1), 1, .22); return np.stack([sin(a) * rx, y, lerp(-.022, -.006, v) + c * rx * (1.02 - .16 * (c < 0) * (1 - v) ** 1.5)], -1)
    add(sheet('collar', collar, loop(33), np.r_[0, .15, .35, .55, .75, .92, 1], 'velvet', {'chest': .6, 'neck': .4}, 'hood', .0045, back=True, hem=(1, 1, 0, 1)))
    def bare(f):                                                                            # 가면 밖으로 드러나는 목과 턱 밑. 가면 가장자리 안쪽 4mm 까지만 들어간다
        x, y, z = b.V[f].mean(0); n = np.cross(b.V[f][1] - b.V[f][0], b.V[f][2] - b.V[f][0]); p = np.array([abs(np.arctan2(x, z - .035)) * MQ, y]); e = np.roll(EDGE, -1, 0) - EDGE; inn = ((e[:, 0] * (p[1] - EDGE[:, 1]) - e[:, 1] * (p[0] - EDGE[:, 0])) / np.linalg.norm(e, axis=1))[:-1].max() < -.004
        return (.478 if z < -.03 else .418 if z > .02 else .440) < y < .632 and abs(x) < .10 and (not inn or (n[1] < -.45 * np.linalg.norm(n) and y < .60 and z < .112))
    q = skin.cut(b, bare, .0035, 'silk', 'hood', 'coif', relax=2, dens=.7); jaw = np.zeros_like(b.V)
    for t in ('caucasian', 'asian'): i, d = mh.target(f'expression/units/{t}/mouth-open'); jaw[i] += d * .4 * b.H['s']
    q.V += q.N * np.maximum(np.sum(jaw[q.src] * q.N, -1), 0)[:, None] * .55 + q.N * .002 * ss(.53, .49, q.V[:, 1:2])                     # 다친 표정(face_hurt)은 입을 .45 까지 벌린다. 턱이 내려와도 살이 나오지 않게 미리 띄운다
    add([q, skin.flip(q, b)])
    # ───── 허리: 비단 띠, 금 끈, 초승달 걸쇠
    add(sheet('sash', lambda u, v: T2(pi + u * 2 * pi, lerp(.045, .112, v) - .006 * cos(u * 2 * pi), .0135 + .0055 * sin(pi * v) ** .7 + .0016 * sin(v * 21 + 1.3 * sin(u * 4 * pi))), loop(49), loop(9), 'silk', 'body7', 'outfit', .004, back=False, hem=(0, 0, 0, 0)))
    for i, (y, o) in enumerate(((.040, .0165), (.117, .0140))): a = np.linspace(0, 2 * pi, 44, endpoint=False); p = T2(a, 0 * a + y + .006 * cos(a), o); add(sweep(f'cord{i}', p, rod(.0036, 6), 'cord', 'body7' if i else {'pelvis': 1}, 'outfit', up=T2(a, 0 * a + y, o + .03) - p, closed=True, dens=.8))
    O, R = frame(T2, 0, .066, .024); add(crescent('buckle', O, R, .034, .0125, .0070, 2.25, 'silver', {'pelvis': .7, 'spine': .3}, 'armor'), facets('bucklestar', [(O + R[:, 1] * .006 + R[:, 2] * .001, R, (.0085, .0150, .0070))], {'pelvis': .7, 'spine': .3}, 'armor'))
    # ───── 자락: 뒤는 제비 꼬리 둘(가장자리를 접어 안감이 보인다), 옆은 짧은 꽃잎, 앞은 좁은 띠
    def tail(name, f, us, vs, mirror=None):
        t = f(np.array([.45, .45]), np.array([0, 1.])); TAILS.append((name, 'pelvis', t[0], t[1])); s = sheet('skirt_' + name, f, us, vs, 'velvet', 'tail:' + name, 'outfit', .0045, back=True); s[0].dens, s[1].dens = .85, .75; add(s)
        if mirror:
            TAILS.append((mirror, 'pelvis', t[0] * [-1, 1, 1], t[1] * [-1, 1, 1]))
            for q in s: x = flip_x(q, q.name.replace(name, mirror)); x.W = 'tail:' + mirror; P.append(x)
    vs = np.r_[0, .03, np.linspace(.09, .93, 13), .97, 1]
    def back(u, v):                                                                          # 양쪽 가장자리를 되접어 별이 뜬 안감을 보인다
        ui, uo = .16, .84; ti, to = clamp((ui - u) / ui), clamp((u - uo) / (1 - uo)); w = .012 + .30 * v ** 1.35; fold = lambda t: clamp((t - .12) / .88); s = np.where(u < ui, w * .80 * fold(ti), np.where(u > uo, 1 - w * fold(to), (u - ui) / (uo - ui))); up_ = .0115 * (1 - cos(clamp(np.maximum(ti, to) / .12) * pi)) / 2
        y0 = .043; hem = -.815 + .150 * abs(s - .46) ** 1.25 * 2; y = lerp(y0, hem, v); d = y0 - y; a = lerp(pi - .03, pi - .98, s) - .13 * d * (1 - s); r = T2.rad(a, np.maximum(y, -.045)) + .020 + .012 * ss(0, .1, d) + .195 * d ** 1.12
        pl = .052 * d ** .85 * sin((s * 2.1 + .02) * 2 * pi + .5 * d) * ss(.03, .35, d); r = r + pl * .55 + up_; return np.stack([sin(a) * r, y, cos(a) * r * (1 - .10 * d)], -1)
    e_ = .16 * np.array([1, .8, .55, .3, .12, .05]); tail('t0', back, np.r_[.16 - e_, np.linspace(.16, .84, 16), .84 + e_[::-1]], vs, 't1')
    def side(u, v): a = lerp(2.10, 1.27, u); y0 = .040; y = lerp(y0, -.365 + .15 * vee(u, 1.25), v); d = y0 - y; r = T2.rad(a, np.maximum(y, -.045)) + .0165 + .012 * ss(0, .1, d) + .20 * d ** 1.15 + .020 * d ** .9 * sin(u * 3 * 2 * pi + 1); return np.stack([sin(a) * r, y, cos(a) * r], -1)
    tail('t2', side, loop(17), np.r_[0, .05, np.linspace(.15, .92, 7), .97, 1], 't3')
    def front(u, v):
        s = 1 - 2 * u; y0 = .042; y = lerp(y0, -.655 + .115 * abs(s) ** 1.2, v); d = y0 - y; hw = .050 + .038 * ss(0, .6, d); x = s * hw; z = np.interp(y, [-.70, -.45, -.25, -.10, -.03, .042], [.176, .166, .154, .138, .125, .112]); return np.stack([x, y, z - 3.2 * x ** 2 + .007 * ss(.05, .4, d) * cos(s * 2.5 * pi)], -1)
    tail('t4', front, loop(15), vs)
    # 허리 옆 갑옷: 은 덮개와 칠보 꽃잎
    TW = {'pelvis': .55, 'hipUL': .45}
    pair(panel('tassetA', T2, .50, 1.25, lambda u: -.185 + .095 * vee(u, 1.4), -.020, .0235, .006, .005, 12, 8, 'enamel', TW, 'armor', relief=lambda u, v, x, y: .016 * (1 - v) + .005 * bump(u, .5, .07)))
    pad_ = lambda q: pair([q, padding(q, mat='silk')])
    pad_(panel('tassetB', T2, .44, 1.29, lambda u: -.078 + .050 * vee(u, 1.4), .030, .0300, .006, .005, 16, 6, 'silver', TW, 'armor', relief=lambda u, v, x, y: .009 * (1 - v) + .005 * bump(u, .5, .06)))
    # 허리에 매단 아스트롤라베
    LW = {'lamp': 1}; O, R = frame(T2, 2 * pi - 1.0, -.085, .070); add(revolve('astro', [(.0004, -.003), (.030, -.003), (.0315, .0), (.0300, .0035), (.0262, .0035), (.0250, .0018), (.0004, .0018)], O, rv(R), 'gold', LW, 'outfit', 26), crescent('astromoon', O + R[:, 2] * .0035, R, .0225, .0070, .0022, 2.2, 'silver', LW, 'outfit', 17))
    q = O + R[:, 2] * .005; add(sweep('astropin', q + np.outer(np.linspace(-.027, .027, 5), unit(R[:, 0] * .5 + R[:, 1])), rod(.0014, 4), 'gold', LW, 'outfit', up=np.repeat(R[:, 2][None], 5, 0), dens=.6), ring('astroloop', O + R[:, 1] * .038, np.stack([R[:, 0], R[:, 1], R[:, 2]], 1), .0065, .0016, 'gold', LW, 'outfit', 12, 5)); top = np.array(EXTRA[0][2]); c = O + R[:, 1] * .044; add(sweep('astrochain', lerp(c, top, np.linspace(0, 1, 9)[:, None]), rod(.0022, 5), 'cord', LW, 'outfit', up=np.repeat(R[:, 2][None], 9, 0), dens=.6))
    # ───── 어깨: 은 갓, 칠보 갓, 은 갓. 바깥으로 뾰족한 꽃잎
    S = M['shoulder']; S_ = lambda a, t, o: S(a - pi / 2, t, o)
    def lame(name, t0, t1, h, off, bone, mat, bow, nu, nv, ridge=.006): return panel(name, S_, -h, h, lambda u: t1 + bow * peak(u, 1.5), lambda u: t0 + bow * .3 * peak(u, 1.5), off, .006, .005, nu, nv, mat, bone, relief=lambda u, v, x, y: ridge * bump(u, .5, .035) * (1 - .8 * v) + .0030 * (1 - v) ** 2, gap=.011)
    pair(lame('paulA', .02, .56, pi, .0360, {'clL': .60, 'shUL': .40}, 'silver', .20, 28, 7)); pair(lame('paulB', .42, .84, 2.10, .0315, {'shUL': .68, 'clL': .32}, 'enamel', .17, 20, 5))
    O = S(np.array(0.), np.array(0.), .0420); R = np.stack([S.B[:, 0], np.cross(S.B[:, 1], S.B[:, 0]), S.B[:, 1]], 1); CW = {'clL': .65, 'shUL': .35}
    pair(revolve('paulboss', [(.0190, -.004), (.0190, .0025), (.0165, .0050), (.0135, .0050), (.0120, .0025), (.0004, .0020)], O, S.B, 'gold', CW, 'armor', 18)); pair(facets('paulgem', [(O + S.B[:, 1] * .0025, R, (.0105, .0105, .0075))], CW, 'armor', .45))
    # ───── 팔: 주름 소매, 긴 장갑, 은 팔뚝 갑옷
    F, U, HD = M['farm'], M['uarm'], M['hand']; o_ = pi / 2
    pair(panel('paulC', U, o_ - 1.75, o_ + 1.75, lambda u: -.080 - .044 * peak(u, 1.4), lambda u: -.024 + .006 * peak(u), .0228, .0055, .005, 20, 5, 'silver', {'shUL': .9, 'clL': .1}, 'armor', relief=lambda u, v, x, y: .006 * bump(u, .5, .035) * (1 - ss(.10, .42, v)) + .006 * (1 - v) ** 1.5 - .010 * ss(.30, .7, v), gap=.010))
    pair(sheet('sleeve', lambda u, v: U(u * 2 * pi - pi / 2, lerp(-.182, -.045, v), .0075 - .0145 * ss(.72, .97, v) + .0175 * sin(pi * clamp(v / .66) ** .9) ** .8 + .0032 * sin(u * 2 * pi * 13) * sin(pi * clamp(v / .66)) ** .5), loop(53), np.r_[0, .06, .16, .30, .46, .62, .80, 1], 'silk', 'body7', 'arms', .004, back=False, hem=(0, 0, 0, 0)))
    def band(name, surf, y, o, r, W, mod, mat='gold', n=22, tilt=0.): a = np.linspace(0, 2 * pi, n, endpoint=False); y = y + tilt * cos(a); p = surf(a, y, o); return sweep(name, p, rod(r, 5), mat, W, mod, up=surf(a, y, o + .03) - p, closed=True, dens=.7)
    pair(band('armband', U, -.186, .0085, .0034, {'shL': 1}, 'arms'))
    pair(sheet('glovecuff', lambda u, v: U(u * 2 * pi - pi / 2, lerp(-.268, -.208 + .016 * cos(u * 2 * pi - pi), v), .0062 + .0060 * clamp(v / .97) ** 2 - .010 * ss(.97, 1, v)), loop(25), np.r_[0, .3, .6, .88, .97, 1], 'glove', {'shL': 1}, 'arms', .003, back=False, hem=(0, 0, 0, 1)))
    pair(panel('vamb', F, o_ - 1.30, o_ + 1.30, lambda u: -.222 - .022 * peak(u), lambda u: -.082 + .052 * peak(u, 1.5), .0100, .0055, .0045, 14, 9, 'silver', {'elL': 1}, 'arms', relief=lambda u, v, x, y: .0060 * bump(u, .5, .05) + .0030 * bump(v, .22 + .10 * abs(2 * u - 1), .035) + .0030 * bump(v, .78 - .16 * abs(2 * u - 1), .035)))
    pair(panel('couter', F, o_ + .60, o_ + 2.50, lambda u: -.048 + .034 * vee(u), lambda u: .042 - .038 * vee(u, 1.4), .0105, .006, .005, 10, 7, 'silver', {'elHL': 1}, 'arms', crown=.007, relief=lambda u, v, x, y: .006 * bump(u, .5, .07)))
    pair(sheet('cuff', lambda u, v: F(u * 2 * pi - pi / 2, lerp(-.274, -.222, v), lerp(.0052, .0095, v)), loop(23), loop(4), 'glove', {'elL': .55, 'wrL': .45}, 'arms', .004, back=False, hem=(0, 0, 1, 0))); pair(band('wristband', F, -.232, .0102, .0030, {'elL': .7, 'wrL': .3}, 'arms')); pair(panel('handplate', HD, o_ - .85, o_ + .80, lambda u: -.080 - .012 * peak(u), -.012, .0045, .0038, .003, 8, 6, 'silver', {'wrL': 1}, 'arms', relief=lambda u, v, x, y: .0025 * bump(u, .5, .10)))
    t = np.linspace(0, 1, 15); y = lerp(-.215, -.020, t); of = .0150 + .010 * t ** 1.8; p = F(o_, np.minimum(y, .0), of) + np.outer(np.maximum(y, 0), B['elL'].R[:, 1]); up = F(o_, np.minimum(y, 0), of + .03) - F(o_, np.minimum(y, 0), of); pair(taper('fin', p, up, blade(.0050, .0130), np.stack([np.interp(t, [0, .1, .6, 1], [.02, .7, 1, .02]), np.interp(t, [0, .15, .6, 1], [.02, .55, 1, .02])], -1), 'silver', {'elL': 1}, 'arms'))
    # ───── 다리: 칠보 허벅지판, 마름모 무릎, 긴 장화와 은 정강이
    G, K = M['thigh'], M['shin']; f_ = .42; LG = {'hipL': 1}
    pair(panel('cuisse', G, f_ - .86, f_ + .86, lambda u: -.350 + .060 * vee(u), lambda u: -.205 + .055 * peak(u), .0105, .0055, .005, 12, 8, 'enamel', LG, 'legs', crown=.004, relief=lambda u, v, x, y: .005 * bump(u, .5, .06)))
    pair(band('garter', G, -.130, .0070, .0032, LG, 'legs', n=26, tilt=.012))
    pair(panel('poleyn', K, -.98, .98, lambda u: -.082 + .074 * vee(u, 1.05), lambda u: .086 - .070 * vee(u, 1.05), .0150, .007, .005, 13, 9, 'silver', {'knHL': 1}, 'legs', crown=.012, relief=lambda u, v, x, y: .006 * bump(u, .5, .06) + .005 * bump(v, .5, .05)))
    O, R = frame(K, 0, .002, .042); pair(facets('kneegem', [(O, R, (.0090, .0140, .0075))], {'knHL': 1}, 'legs', .45))
    def boot(u, v): a = u * 2 * pi + pi; y = lerp(-.415, -.100 + .030 * clamp(cos(a)) ** 2, v); return K(a, y, .0080 + .0065 * clamp(v / .985) ** 7 - .013 * ss(.985, 1, v) + .0026 * sin(y * 95 + 2 * sin(a)) * ss(-.30, -.40, y))
    pair(sheet('boot', boot, loop(29), np.r_[np.linspace(0, .93, 11), .985, 1], 'boot', 'body', 'legs', .0045, back=False, hem=(0, 0, 0, 1)))
    pair(panel('greave', K, -.74, .74, lambda u: -.392 + .045 * vee(u), lambda u: -.118 + .030 * peak(u), .0125, .0055, .0045, 10, 12, 'silver', {'knL': 1}, 'legs', relief=lambda u, v, x, y: .0075 * bump(u, .5, .07)))
    pair(band('bootband', K, -.335, .0105, .0030, {'knL': 1}, 'legs', n=22))
    q = foot(b); fl = min(x.V[:, 1].min() for x in q)
    for x in q: h = x.V[:, 1] - fl; x.V[:, 1] = fl + np.where(h < .030, h * .5, h - .015 * (1 - ss(.030, .10, h)))     # 두꺼운 고무창을 얇은 가죽창으로
    for x in q[1:]: x.V[:, [0, 2]] = q[0].V[:, [0, 2]].mean(0) + (x.V[:, [0, 2]] - q[0].V[:, [0, 2]].mean(0)) * .968
    pair(q); X = q[0].V; lo = X[X[:, 1] < X[:, 1].min() + .05][:, [0, 2]]; c = lo.mean(0); e, ev = np.linalg.eigh((lo - c).T @ (lo - c)); d = ev[:, 1] * np.sign(ev[1, 1]); d = np.array([d[0], 0, d[1]]); r = (X - [c[0], 0, c[1]]) @ d; FT = Tube(bvh(q[0].V, q[0].F), np.stack([np.cross(d, [0, 1, 0]), d, [0, 1., 0]], 1), np.array([c[0], X[:, 1].min() + .012, c[1]]), r.min(), r.max(), .16, 60, 72, smooth=(1.5, 1.5)); L = lambda t: lerp(r.min(), r.max(), t)
    pair(panel('toecap', FT, -1.35, 1.35, lambda u: L(.700) - .010 * peak(u), L(.988), .0010, .0042, .004, 12, 6, 'silver', 'foot', 'legs', relief=lambda u, v, x, y: .0030 * bump(u, .5, .05))); pair(panel('instep', FT, -1.05, 1.05, lambda u: L(.50) - .035 * peak(u), lambda u: L(.735) - .012 * peak(u), .0038, .0036, .0035, 10, 4, 'silver', 'foot', 'legs', relief=lambda u, v, x, y: .0030 * bump(u, .5, .06)))
    head(b, add); b.worn = P; finish.b = b; return P

def under(b):
    by = {p.name: p for p in b.worn}; q = by['bodice']; by['bodice'] = pick(q, q.F[(q.A['v'][q.F] < .80).all(1)])                    # 소매 구멍과 목둘레로 들여다보이는 속옷은 남긴다
    return skin.lean(b, [by[n] for n in ('bodice', 'sash', 'boot')])                 # 소매와 장갑 목은 속옷과 가중치가 달라 굽힐 때 벌어지므로 덮개로 치지 않는다

def head(b, add):
    M = b.M; HW = {'head': 1}
    # ───── 가면: 눈구멍 둘레로 짠 면. 콧날과 광대만 남긴 매끈한 자기
    mk = copy.copy(M['mask']); hr = M['head'].r; ly = np.linspace(mk.y0, mk.y1, mk.ny)[:, None]; mk.r = blur(hr, 3.0, 2.6); mk.r = (mk.r + np.roll(mk.r[:, ::-1], 1, 1)) / 2; Q = MQ; ex, ey = .0325, .6835
    def smooth(a, y):
        """매끈한 광택 면이라 칸 사이를 3차 곡선으로 잇는다(직선으로 이으면 빛이 꺾여 보인다)"""
        A, Y = np.broadcast_arrays(np.asarray(a, float) / (2 * pi) * mk.na % mk.na, clamp((np.asarray(y, float) - mk.y0) / (mk.y1 - mk.y0)) * (mk.ny - 1)); i, j = np.floor(A).astype(int), np.floor(Y).astype(int); cr = lambda t: (-.5 * t + t ** 2 - .5 * t ** 3, 1 - 2.5 * t ** 2 + 1.5 * t ** 3, .5 * t + 2 * t ** 2 - 1.5 * t ** 3, -.5 * t ** 2 + .5 * t ** 3); wa, wy = cr(A - i), cr(Y - j)
        return sum(wy[m] * wa[n] * mk.r[clamp(j + m - 1, 0, mk.ny - 1).astype(int), (i + n - 1) % mk.na] for m in range(4) for n in range(4))
    def face(a, y, o=0.):
        x = abs(a) * Q; yq = .606 + .5 * (y - .606 + np.sqrt((y - .606) ** 2 + .006 ** 2)); t = np.maximum(.592 - y, 0); r = smooth(a, yq) - .45 * t * t / (t + .008) + .0055     # 입술 아래는 살을 따라가지 않고 한 곡선으로 빚는다
        E = lambda px, py, wx, wy: np.exp(-((x - px) / wx) ** 2 - ((y - py) / wy) ** 2); f = np.interp(y, [.632, .6365, .642, .650, .668, .686, .700, .716], [0, .0060, .0125, .0128, .0088, .0052, .0036, 0]); w = np.interp(y, [.636, .644, .665, .690, .71], [.0095, .0086, .0062, .0058, .009])   # 콧날
        r = r + f * np.exp(-(x / w) ** 1.7) + .0024 * E(.0092, .6405, .0042, .0046) - .0034 * E(.031, .688, .017, .011) + .0026 * np.exp(-((y - .7045 - .08 * x) / .0055) ** 2) * ss(.006, .022, x) + .0034 * E(.057, .656, .017, .012) - .0022 * E(.050, .616, .018, .018)
        r = r - .0014 * E(0, .5985, .014, .0055) + .0050 * E(0, .5770, .0220, .0160) + .0020 * E(0, .6125, .017, .009) + o     # 입술은 텍스처 굴곡으로 새긴다
        return np.stack([sin(a) * r, y + 0 * r, .035 + cos(a) * r], -1)
    hf = b.T[(b.V[b.T][:, :, 1] > .56).all(1)]; skull = bvh(b.V, hf)
    gap = lambda X: gaps(skull, X)     # 얼굴 살과의 거리
    i, j = np.meshgrid(np.where((ly[:, 0] > .57) & (ly[:, 0] < .74))[0], np.arange(-30, 31) % mk.na, indexing='ij')
    for _ in range(4): lack = np.zeros_like(mk.r); lack[i, j] = np.maximum(.0042 - gap(face(j / mk.na * 2 * pi, ly[i, 0]).reshape(-1, 3)), 0).reshape(i.shape); lack = np.maximum(lack, np.roll(lack[:, ::-1], 1, 1)); mk.r = mk.r + blur(np.maximum(lack, blur(lack, 1, 1)), 1.2, 1.2) * 1.3     # 살이 비치는 곳만 부드럽게 밀어낸다
    mk.r = blur(mk.r, 2.2, 2.2) + .0010                                                          # 밀어낸 자국이 광택에 얼룩으로 비치지 않게
    edge = EDGE
    def outer(ph):
        d = np.stack([cos(ph), sin(ph)], -1); best = np.full(np.shape(ph), 9.)
        for p, q in zip(edge, np.roll(edge, -1, 0)): e = q - p; w = p - [ex, ey]; D = d[..., 0] * e[1] - d[..., 1] * e[0]; D = np.where(abs(D) < 1e-12, 1e-12, D); t = (w[0] * e[1] - w[1] * e[0]) / D; k = (w[0] * d[..., 1] - w[1] * d[..., 0]) / D; best = np.where((t > 0) & (k >= -1e-9) & (k <= 1 + 1e-9) & (t < best), t, best)
        return best[..., None] * d + [ex, ey]
    def hole(ph): c, s = cos(ph), sin(ph); return np.stack([ex + .0182 * c, ey + .0088 * np.sign(s) * abs(s) ** 1.15 * np.where(s > 0, 1.05, .85) + .0030 * c], -1)
    def plane(u, v): ph = -2 * pi * u; return lerp(hole(ph), outer(ph), v[..., None])
    cor = np.array([np.arctan2(y - ey, x - ex) for x, y in edge]); us = np.unique(np.round(np.concatenate([[0, 1], np.mod(-cor / (2 * pi), 1), np.linspace(0, 1, 41), np.mod(-np.arctan2(np.linspace(.555, .705, 46) - ey, -ex) / (2 * pi), 1)]), 5)); us = us[np.r_[True, np.diff(us) > .0011]]; us[-1] = 1; vs = np.r_[0, .035, .10, .22, .36, .48, .58, .67, .75, .82, .88, .94, 1]
    f = lambda u, v: (lambda q: face(q[..., 0] / Q, q[..., 1]))(plane(u, v)); L = sheet('mask', f, us, vs, 'porcelain', HW, 'mask', .0032, back=True, dens=1.7); u, v = np.meshgrid(us, vs); q = plane(u, v); seg = lambda p, a, c: np.linalg.norm(p - a - clamp(((p - a) @ (c - a)) / ((c - a) @ (c - a)))[..., None] * (c - a), axis=-1)
    d = np.minimum.reduce([seg(q, edge[i], edge[i + 1]) for i in range(len(edge) - 1)] + [seg(q, *hole(np.array([t, t + pi / 24]))) for t in np.linspace(0, 2 * pi, 48, endpoint=False)])
    for p in L[:2]: p.uv = q.reshape(-1, 2) * [1, 1]; p.A['d'] = d.ravel().copy(); m = q.reshape(-1, 2)[:, 0] < 1e-6; p.N[m, 0] = 0; p.N[m] = unit(p.N[m])
    e = .0030; a_, y_ = q[..., 0] / Q, q[..., 1]; nn = unit(np.cross(face(a_, y_ + e) - face(a_, y_ - e), face(a_ + e / Q, y_) - face(a_ - e / Q, y_))).reshape(-1, 3); nn = nn * np.sign(np.sum(nn * L[0].N, -1, keepdims=True)); L[0].N = unit(lerp(L[0].N, nn, ss(.0020, .0060, d.ravel())[:, None]))
    g_ = gap(L[0].V[L[0].V[:, 1] > .575]).min(); print('  가면과 얼굴 사이', f'{g_ * 1000:.1f}mm'); assert g_ > .0015, '얼굴이 가면을 뚫는다'
    m = L[2]; m.F = m.F[~(m.V[m.F][:, :, 0] < .003).all(1)]                                       # 가운데 이음매에는 단이 필요 없다
    for p in (L[0], L[2]): add(p, flip_x(p))                       # 안쪽 면은 얼굴에 가려 보이지 않는다
    # ───── 단발: 속 덩어리 위에 결이 선 가닥을 겹친다
    def hem(a): x = abs(np.mod(a + pi, 2 * pi) - pi); return lerp(.728, np.interp(x, [.9, 1.2, 1.6, 2.3, pi], [.606, .590, .590, .606, .616]), ss(.64, .90, x))
    add(sheet('hairshell', lambda u, v: HS(pi + u * 2 * pi, lerp(HQ(hem(pi + u * 2 * pi)), .004, v), -.0065), np.linspace(0, 1, 43), np.r_[0, .06, np.linspace(.18, 1, 6)], 'hairmass', HW, 'hood', .005, back=True, dens=.5, hem=(0, 0, 0, 0)))
    rng = np.random.default_rng(5); prof = [(-1, 0), (-.5, .82), (.12, 1), (.62, .72), (1, 0), (.4, -.55), (-.4, -.55)]
    def lock(a0, y0, a1, y1, w, h, o=0., curl=-.010, n=10, pw=1.5):
        s = np.r_[np.linspace(0, .86, n - 2), .945, 1]; q = lerp(HQ(y0), HQ(y1), s); a = a0 + (a1 - a0) * s ** pw; l = o + curl * ss(.62, 1, s) ** 1.4 + .003 * sin(pi * s); p = HS(a, q, l); k = np.interp(s, [0, .12, .35, .62, .80, .945, 1], [.02, .66, 1, .97, .72, .28, .02])
        return taper('lock', p, HS(a, q, l + .02) - p, np.array(prof) * [w, h], np.stack([k, .35 * k + .65 * k ** .5], -1), 'hairmass', HW, 'hood', .8)
    A, C_, D_ = [], [], []; j = lambda s: rng.uniform(-s, s); tip = lambda x: np.interp(abs(x), [.85, 1.15, 1.6, 2.4, pi], [.545, .562, .578, .597, .606])
    for a in np.linspace(1.12, 2 * pi - 1.12, 17): x = np.mod(a + pi, 2 * pi) - pi; A.append(lock(x + j(.03), .826, x + j(.06), tip(x) + j(.007), .0235, .0072, -.001))
    for a in np.linspace(1.02, 2 * pi - 1.02, 18): x = np.mod(a + pi, 2 * pi) - pi; A.append(lock(x + j(.05), .829, x + j(.10), tip(x) + .016 + j(.012), .0165, .0060, .0038))
    for a in np.linspace(.95, 2 * pi - .95, 12): x = np.mod(a + pi, 2 * pi) - pi; C_.append(lock(x + j(.06), .8322, x + j(.10), .668 + j(.026), .0125, .0044, .0070, curl=-.004))
    for s in (1, -1):
        for a, y, w, o in ((.98, .536, .0165, .004), (.86, .552, .0125, .0065), (.77, .600, .0085, .0060), (1.08, .548, .0150, .0085)): A.append(lock(s * (a + .10), .826, s * a, y + j(.004), w, .0066, o, curl=.001 if a < 1 else -.006))
    for a, y in zip(np.linspace(-.72, .72, 10), (.690, .704, .708, .703, .710, .707, .702, .709, .703, .688)): D_.append(lock(.16 + (a - .16) * .55, .826, a, y + j(.003), .0148, .0058, .0015, curl=-.003, pw=1.2))
    for a, y in zip(np.linspace(-.62, .64, 8), (.712, .701, .715, .706, .714, .700, .712, .704)): D_.append(lock(.16 + (a - .16) * .50, .831, a + j(.03), y, .0088, .0046, .0065, curl=-.003, pw=1.2))
    add(share('lockA', A), share('lockC', C_), share('lockD', D_))
    # 정수리 뒤의 작은 쪽머리와 은비녀(게임이 달아 주는 머리띠 끝이 여기서 나온다)
    ax = unit(np.array([0, .30, -1.])); e1 = np.array([1., 0, 0]); e2 = np.cross(ax, e1); O = np.array([0, .797, -.076]); t = np.linspace(0, 1, 27); an = t * 2 * pi * 2.1; ro = lerp(.0215, .003, t ** 1.2); c = O + (ro * cos(an))[:, None] * e1 + (ro * sin(an))[:, None] * e2 + np.outer(.004 + .026 * t ** 1.3, ax)
    add(taper('bun', c, ax, rod(.014, 7), np.interp(t, [0, .08, .6, 1], [.4, 1, .9, .3]), 'hairmass', HW, 'hood', .8), ring('clasp', O + ax * .002, np.stack([e1, e2, ax], 1), .0315, .0042, 'silver', HW, 'hood', 24)); t = np.linspace(-1, 1, 13); r_ = unit(e1 + e2 * .28); add(taper('pin', O + ax * .017 + np.outer(t * .088, r_), ax, rod(.0030, 6), np.interp(t, [-1, -.9, .7, 1], [.8, .8, .8, .02]), 'silver', HW, 'hood'), facets('pinstar', [(O + ax * .017 - r_ * .094, np.stack([np.cross(r_, ax), r_, ax], 1), (.0085, .0150, .0070))], HW, 'hood'))
    # ───── 머리띠와 이마의 초승달
    a = np.linspace(0, 2 * pi, 48, endpoint=False); y = .752 + .012 * cos(a); p = HS(a, HQ(y), .0125); add(sweep('circlet', p, [(-.0045, 0), (-.0032, .0050), (.0032, .0050), (.0045, 0)], 'silver', HW, 'hood', up=HS(a, HQ(y), .04) - p, closed=True, dens=.9))
    n = unit(np.array([0, .30, 1.])); x = np.array([1., 0, 0]); R = np.stack([x, np.cross(n, x), n], 1); O = HS(np.array(0.), HQ(.764), np.array(.0165)) + R[:, 1] * .030; add(crescent('brow', O, R, .046, .0125, .0062, 2.15, 'silver', HW, 'hood', 31, dens=1.5), facets('browgem', [(O - R[:, 1] * .0165, R, (.0068, .0125, .0062))], HW, 'hood'))

def hair(b):
    """단발 덩어리 위의 잔머리와 끝단"""
    rng = np.random.default_rng(12); out = []; tip = lambda x: np.interp(abs(x), [.85, 1.15, 1.6, 2.4, pi], [.545, .562, .578, .597, .606])
    def put(a, y, o, L, w, fl): r = HS(np.array(a), HQ(y), np.array(o)); n = unit(HS(np.array(a), HQ(y), np.array(o + .02)) - r); t = unit(HS(np.array(a), HQ(y - .05), np.array(o)) - r); out.append((r, unit(t + n * .10), unit(t + n * fl), L, w, np.cross(t, n), int(rng.integers(4)), 6))
    # 모두 머리띠 밑에서 시작해 잘린 윗단이 보이지 않는다
    for x in np.concatenate([rng.uniform(.86, 1.25, 9), -rng.uniform(.86, 1.25, 9), rng.uniform(1.25, 2 * pi - 1.25, 42)]): x = np.mod(x + pi, 2 * pi) - pi; cy = .752 + .012 * cos(x); put(x, cy, .0125, cy - tip(x) + rng.uniform(-.045, .016), rng.uniform(.011, .019), rng.uniform(-.20, -.10))
    for a in np.linspace(-.68, .68, 17): put(a + rng.uniform(-.03, .03), .763, .0125, rng.uniform(.054, .070), rng.uniform(.007, .011), -.14)
    return out

# ───────────────────────── 재질 ─────────────────────────
MATS = ('velvet', 'silk', 'enamel', 'silver', 'gold', 'cord', 'porcelain', 'gem', 'hairmass', 'boot', 'rubber', 'suit', 'glove')
C3 = lambda *a: np.array(a, float); LILAC = C3(.36, .29, 1.); GOLD = C3(.80, .53, .20); MOON = C3(.70, .735, .86)
def stars(x, y, cell, seed, r0=.0010, r1=.0026, p=.55):
    """평면 좌표에 흩뿌린 별. 큰 별은 네 갈래로 빛난다"""
    out = np.zeros(np.shape(x)); i0, j0 = np.floor(x / cell), np.floor(y / cell); h = lambda i, j, k: np.mod(sin(i * 127.1 + j * 311.7 + k * 74.7 + seed * 53.3) * 43758.5453, 1)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1): i, j = i0 + di, j0 + dj; X = x - (i + .15 + .7 * h(i, j, 1)) * cell; Y = y - (j + .15 + .7 * h(i, j, 2)) * cell; b = h(i, j, 3); on = h(i, j, 4) < p; r = r0 + (r1 - r0) * b ** 3; D = np.hypot(X, Y); s = ss(r * 1.6, r * .4, D) * (.35 + .65 * b); s = np.maximum(s, (b > .82) * .8 * ss(1, .2, abs(X) / (r * .45) + abs(Y) / (r * 4.2)) + 0); s = np.maximum(s, (b > .82) * .8 * ss(1, .2, abs(Y) / (r * .45) + abs(X) / (r * 4.2))); out = np.maximum(out, s * on)
    return out
def sky(x, y, P, m):
    n = m.fbm(P, 7, 4, 31); k = m.fbm(P, 16, 4, 33); col = m.mix(C3(.010, .013, .050) + 0 * P, C3(.060, .030, .150), ss(.35, .75, n)); s = np.maximum(stars(x, y, .030, 1), .55 * stars(x, y, .014, 2, .0007, .0013, .5)); neb = ss(.52, .80, k) * ss(.35, .7, n)
    return dict(col=m.mix(col, C3(.75, .75, .95), s * .8), rough=.62 - .1 * s, metal=0 * s, h=.00010 * sin((x + y) * 2 * pi / .004), emi=LILAC * (.10 * neb)[..., None] + C3(.62, .60, 1.) * (s * .85)[..., None])
def metalrim(q, m, c, d0, w, col, rough=.30, h=.0009):
    """가장자리에서 d0 안쪽에 폭 w 의 돋은 금속 테"""
    k = ss(w * .62, w * .38, abs(c['d'] - d0)); rd = np.sqrt(clamp(1 - ((c['d'] - d0) / (w * .55)) ** 2)); n = m.fbm(c['P'], 60, 3, 3); q['col'] = m.mix(q['col'], np.asarray(col) * (.80 + .35 * n)[..., None], k); q['metal'] = lerp(q['metal'], 1., k); q['rough'] = lerp(q['rough'], rough, k); q['h'] = q['h'] + h * rd * k - .0006 * m.g(c['d'], d0 + w * .75, w * .14); return q
def silver(c, m, tint=MOON, engr=True):
    """달빛 은: 매끈하게 닦고 홈에만 푸른 그늘이 남았다. 넓은 판에는 테두리 선과 덩굴 새김"""
    P, d, ao = c['P'], c['d'], c['ao']; n1 = m.fbm(P, 9, 4, 3); n2 = m.fbm(P, 60, 3, 7); n3 = m.fbm(P, 300, 2, 9); s = m.scratch(P, 40, 2); dk = clamp((.70 - ao) * 1.7) * (.6 + .6 * n1)
    col = tint * (.80 + .28 * n1 + .06 * (n2 - .5))[..., None]; rough = .20 + .16 * (n1 - .5) + .07 * (n2 - .5) - .04 * s; h = .00010 * (n3 - .5) - .00005 * s; met = np.ones(d.shape); PAT = C3(.050, .050, .095); e = ss(.0035, .0, d); col = m.mix(col, C3(.93, .94, .98), e * .6); rough = rough - .06 * e
    if engr:
        pl = abs(d - .01) > 1e-5                                                             # 띠와 회전체에는 가장자리 거리가 없다
        big = np.minimum(c['L'], c['H']) > .034; L_ = m.along(c); g1 = m.g(d, .0062, .00085) * big; wide = np.minimum(c['L'], c['H']) > .070; vine = m.g(d, .0135 + .0030 * sin(L_ * 2 * pi / .026), .00085) * wide; leaf = ss(1.15, .75, np.hypot((np.mod(L_ / .013, 1) - .5) * .013, d - .0135 + .0026 * sin(L_ * 2 * pi / .026)) / .0017) * wide; g2 = m.g(d, .0205, .0008) * wide; k = clamp(g1 + .85 * vine + .7 * g2 + .55 * leaf) * pl; h = h - .0008 * k; col = m.mix(col, PAT, clamp(k * .82)); rough = rough + .22 * k
    col = m.mix(col, PAT * .8, clamp(dk)); return dict(col=col, rough=rough + .30 * clamp(dk), metal=met - .35 * clamp(dk), h=h)
def gold(c, m):
    P, ao = c['P'], c['ao']; n1 = m.fbm(P, 40, 3, 3); dk = clamp((.62 - ao) * 1.6); return dict(col=m.mix(GOLD * (.85 + .35 * n1)[..., None], C3(.10, .045, .016), dk), rough=.27 + .14 * (n1 - .5) + .25 * dk, metal=np.ones(ao.shape), h=.00012 * (n1 - .5))
def velvet(c, m, tint=C3(.054, .043, .152)):
    P, ao = c['P'], c['ao']; n1 = m.fbm(P * [1, .6, 1], 9, 4, 2); n2 = m.fbm(P * [1, .35, 1], 55, 3, 5); n3 = m.fbm(P, 520, 2, 8); nap = ss(.35, .75, n1 * .65 + n2 * .35); col = tint * (.52 + .85 * nap + .25 * (n3 - .5))[..., None]; col = col * (.40 + .60 * ss(.15, .85, ao))[..., None]
    return dict(col=col, rough=.93 - .16 * nap, metal=0 * n1, h=.0012 * (m.fbm(P * [1, .5, 1], 24, 3, 4) - .5) + .00022 * (n3 - .5))
def braid(q, m, c, at=.0085, w=.0072):
    """금실로 꼰 가장자리 장식"""
    d = c['d']; s = m.along(c); k = ss(w * .60, w * .42, abs(d - at)); tw = .5 + .5 * sin((s + (d - at) * 1.0) * 2 * pi / .0062); q['col'] = m.mix(q['col'], GOLD * (.35 + .75 * tw)[..., None], k); q['metal'] = lerp(q['metal'], .92, k); q['rough'] = lerp(q['rough'], .40, k); q['h'] = q['h'] + k * (.0007 + .0005 * tw); l = m.g(d, at + .0088, .0010); q['col'] = m.mix(q['col'], GOLD * .85, clamp(l * .9)); q['metal'] = np.maximum(q['metal'], .9 * clamp(l)); q['rough'] = lerp(q['rough'], .42, clamp(l)); return q
def silk(c, m, tint=C3(.105, .088, .270)):
    P, ao = c['P'], c['ao']; n1 = m.fbm(P * [1, 2.2, 1], 14, 4, 6); n2 = m.fbm(P, 380, 2, 4); f = 1 - abs(m.fbm(P * [1, 2.4, 1], 18, 3, 9) * 2 - 1); return dict(col=tint * (.55 + .70 * n1 + .25 * f)[..., None] * (.40 + .60 * ss(.1, .85, ao))[..., None], rough=.40 + .16 * (n1 - .5), metal=0 * n1 + .08, h=.0014 * ss(.5, .95, f) + .00010 * (n2 - .5) + .00006 * sin(P[..., 1] * 2 * pi / .0030))

def material(mt, c, m):
    P, d, ao = c['P'], c['d'], c['ao']; n0 = m.fbm(P, 30, 3, 14)
    if mt == 'velvet':
        q = braid(velvet(c, m), m, c); inn = c['inn']
        if (inn > .5).any():
            s = braid(sky(c['su'], c['sv'], P, m), m, c, .0060, .0050)
            for k in q: q[k] = np.where(inn[..., None] > .5 if q[k].ndim == 2 else inn > .5, s[k], q[k])
            q['emi'] = np.where(inn[..., None] > .5, s['emi'] * ss(.010, .016, d)[..., None], 0)
        return q
    if mt == 'silk': return silk(c, m)
    if mt == 'enamel':
        n1 = m.fbm(P, 13, 4, 6); big = np.minimum(c['L'], c['H']) > .03; col = m.mix(C3(.016, .018, .070) + 0 * P, C3(.052, .040, .175), ss(.30, .75, n1)); s = stars(c['su'], c['sv'], .016, 5, .0006, .0012, .45) * ss(.014, .022, d); col = m.mix(col, C3(.55, .55, .80), s * .55); dk = clamp((.6 - ao) * 1.5)
        return metalrim(dict(col=col * (1 - .7 * dk)[..., None], rough=.20 + .16 * (n0 - .5) + .3 * dk, metal=.30 + 0 * n1, h=.00025 * (n1 - .5)), m, c, .0042, .0074, GOLD)
    if mt == 'silver': return silver(c, m)
    if mt == 'gold': return gold(c, m)
    if mt == 'cord': q = gold(c, m); tw = .5 + .5 * sin((c['sv'] / .0085 + c['u']) * 2 * pi); q['col'] = q['col'] * (.40 + .70 * tw)[..., None]; q['h'] = q['h'] + .0010 * tw; q['rough'] = .42 + 0 * tw; return q
    if mt == 'porcelain':
        n1 = m.fbm(P, 12, 3, 4); col = C3(.735, .745, .830) * (.93 + .10 * n1)[..., None]; dk = clamp((.72 - ao) * 1.3); col = m.mix(col, C3(.24, .21, .40), dk); return metalrim(dict(col=col, rough=.205 + .10 * (n1 - .5) + .2 * dk, metal=.12 + 0 * n1, h=0 * n1), m, c, .0016, .0032, GOLD, h=.0005)
    if mt == 'gem': k = c['u']; f = np.mod(k * 7.31 + .13, 1); n1 = m.fbm(P, 130, 3, 3); e = .28 + .55 * f + .25 * n1; return dict(col=C3(.30, .24, .80) * (.6 + .5 * f)[..., None], rough=.07 + 0 * f, metal=0 * f, h=0 * f, emi=(LILAC * .75 + .25) * e[..., None])
    if mt == 'hairmass':
        x, y = c['su'], c['sv']; k = .5 * noise(np.stack([x * 520, y * 9, 0 * x], -1), 1, 2) + .3 * noise(np.stack([x * 1300, y * 20, 0 * x], -1), 1, 3) + .2 * noise(np.stack([x * 230, y * 5, 0 * x], -1), 1, 4); v = c['v']; g_ = ss(.36, .70, k)
        return dict(col=C3(.026, .021, .062) * (.30 + 1.55 * g_)[..., None] * (.55 + .45 * ss(.0, .30, v))[..., None], rough=.50 - .15 * g_, metal=0 * x, h=.0011 * g_)
    up = {**c, 'P': P + [0, 2., 0]}                                                              # 흙먼지가 묻지 않게 높이를 올려 계산한다
    if mt == 'boot': q = m.leather(up, (.030, .025, .072), .40, st=False, grain=.5); return braid(q, m, {**c, 'd': np.where(c['inn'] > .5, 9., c['d'])}, .0060, .0056) if c['d'].min() < .02 else q
    if mt == 'rubber': q = m.rubber(up); q['col'] = C3(.020, .018, .034) * (.8 + .5 * n0)[..., None]; q['h'] = q['h'] * .4; return q
    if mt == 'glove': q = m.leather({**up, 'd': np.full(d.shape, .05)}, (.036, .030, .090), .40, st=False, grain=.4); return metalrim(q, m, {**c, 'd': np.where(c['d'] == .05, 9., c['d'])}, .0030, .0046, GOLD)
    if mt == 'suit':                                                                             # 활동복. 허리 위는 비단 속셔츠, 팔꿈치 아래는 긴 장갑
        q = m.suit(c, BB, (.024, .020, .056)); X = P.copy(); X[..., 0] = abs(X[..., 0]); b = BB['shL']; r = (X - b.p) @ b.R; k = ss(-.246, -.252, r[..., 1]) * (np.hypot(r[..., 0], r[..., 2]) < .30) * (X[..., 0] > .22); g_ = m.leather({**up, 'd': np.full(d.shape, .05)}, (.036, .030, .090), .40, st=False, grain=.4)
        t_ = silk(c, m); k2 = ss(-.02, .02, P[..., 1]) * (1 - k)
        for n in ('col', 'rough', 'h'): f = (lambda A, B_, w: m.mix(A, B_, w)) if n == 'col' else lerp; q[n] = f(f(q[n], g_[n], k), t_[n], k2)
        return q
    raise ValueError(mt)

def finish(out, c, pid, parts, m):
    """부품 고유의 그림: 별자리, 후광의 빛줄과 눈금, 달의 위상, 가면의 빛 선"""
    for k in c: c[k] = np.nan_to_num(c[k])
    name = np.array([p.name for p in parts]); P, u, v, d = c['P'], c['u'], c['v'], c['d']; sel = lambda *pre: np.isin(pid, [i for i, n in enumerate(name) if n in pre]); n = m.fbm(P, 45, 3, 2)
    def inlay(k, col, emi=None, metal=1., rough=.3, h=0.): out['col'] = m.mix(out['col'], np.broadcast_to(col, P.shape), clamp(k)); out['metal'] = lerp(out['metal'], metal, clamp(k)); out['rough'] = lerp(out['rough'], rough, clamp(k)); out['h'] += h * k; out['emi'] += 0 if emi is None else np.asarray(emi) * k[..., None]
    def glow(k, e=.9): out['emi'] *= 1 - clamp(k)[..., None]; inlay(k, LILAC * .5, (LILAC * .72 + .20) * e, 0., .35, -.0006)
    def line(x, y, a, b, w): a, b = np.array(a[:2], float), np.array(b[:2], float); e = b - a; t = clamp(((x - a[0]) * e[0] + (y - a[1]) * e[1]) / (e @ e)); D = np.hypot(x - a[0] - e[0] * t, y - a[1] - e[1] * t); return ss(w * 1.25, w * .70, D)
    def constel(k, x, y, pts, seg, w=.0011, r=.0032):
        ln = np.zeros(d.shape); nd = ln.copy(); rm = ln.copy()
        for i, j in seg: ln = np.maximum(ln, line(x, y, pts[i], pts[j], w))
        for px, py, z in pts: D = np.hypot(x - px, y - py); q = r * z; nd = np.maximum(nd, np.maximum(ss(q * 1.05, q * .75, D), np.maximum(ss(1, .5, abs(x - px) / (q * .42) + abs(y - py) / (q * 2.6)), ss(1, .5, abs(y - py) / (q * .42) + abs(x - px) / (q * 2.1))))); rm = np.maximum(rm, m.g(D, q * 1.65, .0009))
        inlay(np.maximum(ln, rm) * k * (1 - nd), GOLD, None, 1., .3, .0007); glow(nd * k, 1.)
    line3 = lambda pts: [(*p[:2], p[2] if len(p) > 2 else 1.) for p in pts]
    # ── 마감: 두 단으로 깎은 은 판과 별 새김, 금줄, 벨벳의 무늬, 봉제선과 누빔
    of = lambda *q: sel(*q).astype(float); su, sv, L, H = (c[k] for k in ('su', 'sv', 'L', 'H')); GT = (.42, .29, .12); k = sel('toecap', 'instep')
    if k.any():                                                                              # 발등의 은은 새김이 뭉개져 번들거렸다. 덜 닦은 은에 겹친 마디만 남긴다
        q = silver(c, m, engr=False); fr = np.mod((v + .14 * abs(2 * u - 1)) * np.where(sel('toecap'), 3, 2), 1)
        for z in ('col', 'rough', 'metal', 'h'): out[z] = np.where(k[..., None] if out[z].ndim > k.ndim else k, q[z] + (.15 if z == 'rough' else 0), out[z])
        out['h'] += .0012 * fr * k; m.groove(out, c, k * (d > .004), np.minimum(fr, 1 - fr) * H / 3, .0011, .0010)
    k = of('tassetB', 'vamb', 'greave', 'poleyn', 'paulA'); m.trimmed(out, c, k, rim=.0215, drop=.0010, field=.62, rough=.13, line=0, light=(.90, .92, .98), lit=.55, dark=.6); q = stars(su, sv, .019, 9, .0011, .0019, .6) * ss(.0255, .0290, d) * k; out['h'] -= .0005 * q; out['col'] = m.mix(out['col'], out['col'] * .28, clamp(q * .85))
    k2 = of('paulC', 'handplate', 'couter', 'plack'); m.trimmed(out, c, k2, rim=.0090, drop=.0008, field=.74, rough=.10, line=0, light=(.90, .92, .98), lit=.5, dark=.6); m.inlay(out, c, k + k2, d - .0062, .0010, GOLD)
    k = (of('bodice', 'yoke', 'collar', 'skirt_t2') + .7 * of('skirt_t0', 'skirt_t4')) * ss(.022, .028, np.where(sel('bodice'), H - sv, d)); w = .052; row = np.floor(sv / (w / 2)); turn = sel('bodice', 'yoke'); N = np.maximum(np.round(L / w), 1); px, py = (np.mod(np.where(turn, u * N, su / w) + .5 * np.mod(row, 2), 1) - .5) * np.where(turn, np.hypot(P[..., 0], P[..., 2]) * 2 * pi / N, w), (np.mod(sv / (w / 2), 1) - .5) * w / 2; st = np.maximum(ss(1, .55, abs(px) / .0030 + abs(py) / .0110), ss(1, .55, abs(py) / .0030 + abs(px) / .0085)); mo = ss(.0078, .0068, np.hypot(px, py)) * ss(.0056, .0066, np.hypot(px, py - .0030)); mot = np.where(np.mod(row, 4) < 2, st, mo) * k
    out['col'] = m.mix(out['col'], out['col'] * 1.9 + C3(.010, .008, .026), clamp(mot * .60)); out['rough'] = out['rough'] - .24 * mot; out['h'] += .0003 * mot
    k = sel('sleeve') | (sel('suit_arm', 'suit_body') & (P[..., 1] > .10)); f = lambda a: .40 + .60 * ss(.1, .85, a); a = np.maximum(c['ao'], .78); out['col'] = np.where(k[..., None], out['col'] * (f(a) / f(c['ao']))[..., None], out['col']); c['ao'][k] = a[k]     # 겨드랑이 그늘이 구워져 팔을 들면 검은 톱니로 보였다
    k = of('bodice')
    for a in (.165, .365): m.seam(out, c, k, (abs(u - .5) - a) * L, sv, .0046, GT, .0085)
    for z in (.0100, .0135): m.inlay(out, c, of('sash'), np.minimum(sv, H - sv) - z, .0009, GOLD)
    k = of('boot'); m.quilt(out, c, k * ss(.485, .495, v) * ss(.93, .92, v), su, sv, .038, .0017, GT); m.seam(out, c, k, (v - .48) * H, su, .0046, GT, .0085); m.seam(out, c, k * (v < .48), np.minimum(su, L - su), sv, .0046, GT, .0085)
    k = of('vamp'); e_ = np.minimum(su, L - su); m.seam(out, c, k * (v < .70), e_ - .0085, sv, 0); m.seam(out, c, k * ss(.02, .03, e_) * (v < .5), sv - .100, su, .0042, GT, .0075)
    k = of('glovecuff'); m.seam(out, c, k, (v - .22) * H, su, .0046, GT, .0085); inlay(ss(1, .75, abs(np.mod(su / .024, 1) - .5) * .024 / .0048 + abs(v - .56) * H / .0080) * k, GOLD, None, 1., .34, .0006); m.gloved(out, c, of('glove'), finish.b.B, GT, (.050, .042, .120))
    # 흉갑의 별자리: 왼쪽은 거문고, 오른쪽은 백조
    k = sel('cuirass').astype(float); x = np.arctan2(P[..., 0], P[..., 2] - .014) * .125; y = P[..., 1]
    constel(k * (x > 0), x, y, line3([(.034, .196), (.052, .224, 1.3), (.079, .213), (.070, .250), (.098, .262, 1.4), (.104, .232), (.118, .290)]), [(0, 1), (1, 2), (1, 3), (2, 4), (3, 4), (2, 5), (4, 6)])
    constel(k * (x < 0), x, y, line3([(-.038, .190), (-.060, .222, 1.35), (-.080, .250), (-.106, .284, 1.2), (-.090, .212), (-.112, .220), (-.046, .246)]), [(0, 1), (1, 2), (2, 3), (1, 4), (4, 5), (1, 6)])
    # 등판: 원반 둘레로 도는 궤도와 별
    k = sel('backplate').astype(float); r = np.hypot(P[..., 0], P[..., 1] - .322); a = np.arctan2(P[..., 1] - .322, P[..., 0]); inlay(np.maximum(ss(.0014, .0007, abs(r - .064)), ss(.0014, .0007, abs(r - .090))) * k, GOLD, None, 1., .3, .0006); tk = ss(.5, .3, abs(np.mod(a / (2 * pi) * 72, 1) - .5) * 5) * (r > .066) * (r < .0725); inlay(tk * k, GOLD, None, 1., .3, .0005)
    for i, (rr, t) in enumerate(((.064, 200), (.064, 325), (.090, 215), (.090, 305), (.090, 350), (.090, 165), (.064, 260))): t = np.radians(t); D = np.hypot(P[..., 0] - rr * cos(t), P[..., 1] - .322 - rr * sin(t)); inlay(ss(.0062, .0050, D) * k * (D > .0030), GOLD, None, 1., .3, .0007); glow(ss(.0036, .0026, D) * k)
    # 척추판: 달의 위상
    k = sel('spinal').astype(float); x = P[..., 0]
    for i, ph in enumerate((-.9, -.45, 0, .45, .9)):
        cy = .072 + i * .0415; R = .0112; D = np.hypot(x, y - cy); disc = ss(R + .0006, R - .0006, D); w = np.sqrt(clamp(R ** 2 - (y - cy) ** 2)); lit = disc if ph == 0 else disc * (ss(-.0008, .0008, x - w * (1 - 2 * (1 - abs(ph)))) if ph < 0 else ss(-.0008, .0008, -x - w * (1 - 2 * (1 - abs(ph))))); inlay(ss(.0012, .0006, abs(D - R - .0018)) * k, GOLD, None, 1., .3, .0006); inlay(disc * k * (1 - lit), C3(.008, .009, .030), None, .3, .3); glow(lit * k, .62)
    # 후광: 앞뒤 면 가운데의 빛줄, 안쪽 눈금
    k = sel('halo') & (abs(c['q1']) > .0050); q = c['q0'] / .0135; s = c['sv']; f = k * ss(.02, .05, v) * ss(.98, .95, v); glow(f * ss(.26, .16, abs(q)), 1.); out['h'] += .0006 * f * m.g(abs(q), .36, .06); tk = ss(.5, .28, abs(np.mod(s / .0212, 1) - .5) * 6) * (q > .48) * (q < .86); tk = np.maximum(tk, ss(.5, .28, abs(np.mod(s / .0106, 1) - .5) * 3) * (q > .66) * (q < .86)); inlay(tk * f, C3(.045, .042, .09), None, .7, .5, -.0005); inlay(f * m.g(q, -.68, .10), GOLD, None, 1., .3, .0003)
    # 빛 홈: 정강이, 팔뚝, 바늘 능선
    for nm, w_, v0, v1 in (('greave', .0021, .12, .80), ('vamb', .0019, .30, .70)):
        x = (u - .5) * c['L']; x = abs(x) - .0150 if nm == 'vamb' else x; k = sel(nm); gl = k * ss(1.25, .75, (x / w_) ** 2) * ss(v0 - .02, v0 + .01, v) * ss(v1 + .02, v1 - .01, v); inlay(k * m.g(abs(x), w_ * 2.1, .0011) * ss(v0 - .04, v0 - .01, v) * ss(v1 + .04, v1 + .01, v), GOLD, None, 1., .3, .0008); glow(gl, .95)
    # 가면: 이마에서 콧날, 입술 아래로 흐르는 선과 눈꼬리의 빛
    k = sel('mask').astype(float); x = abs(P[..., 0]); gl = line(x, y, (0, .5985), (0, .566), .0012) * ss(.564, .574, y); eye = np.zeros(d.shape)
    for a, b, w in (((.0545, .6885), (.074, .7010), .0010), ((.047, .6690), (.060, .6400), .0010)): eye = np.maximum(eye, line(x, y, a, b, w))
    X3 = np.exp(-(x / .0142) ** 4); up = np.exp(-((y - .6172 + .0016 * np.exp(-(x / .0024) ** 2) + .20 * np.maximum(x - .005, 0)) / .0028) ** 2) * X3; lo = np.exp(-((y - .6093 - .10 * np.maximum(x - .004, 0)) / .0034) ** 2) * np.exp(-(x / .0122) ** 4); cut_ = m.g(y, .6135 - .06 * x + .0008 * np.exp(-(x / .004) ** 2), .0007) * (x < .0150)
    out['h'] += k * (.0011 * up + .0014 * lo - .0007 * cut_ - .0005 * np.exp(-(x / .0021) ** 2 - ((y - .6265) / .0048) ** 2)); lp = k * ss(.30, .62, np.maximum(up, lo)); out['col'] = m.mix(m.mix(out['col'], C3(.36, .25, .50), lp * .80), C3(.10, .06, .17), clamp(cut_ * k * .8)); glow(np.maximum(gl, eye) * k, .9); lid = ss(.010, .0, d) * ss(.035, .025, np.hypot((x - .0325), (y - .6835) * 1.6)) * k; out['col'] = m.mix(out['col'], C3(.085, .070, .190), lid * .55)
    for px, py, z in ((.060, .6335, 1.), (.0640, .6250, .6)): D = np.hypot(x - px, y - py); glow(ss(.0019 * z, .0011 * z, D) * k, .8)
    # 앞자락과 뒷자락 아래쪽: 금실 별자리와 초승달
    k = (sel('skirt_t4') * (c['inn'] < .5)).astype(float); x = P[..., 0]; D1, D2 = np.hypot(x, y + .475), np.hypot(x, y + .461); inlay(k * ss(.0265, .0255, D1) * ss(.0215, .0225, D2), GOLD, None, .95, .38, .0007)
    constel(k, x, y, line3([(.0, -.462, 1.2), (.022, -.395), (-.018, -.350, 1.1), (.012, -.300), (-.010, -.245), (.016, -.195, 1.1)]), [(1, 2), (2, 3), (3, 4), (4, 5)], .0010, .0030)
    k = (sel('skirt_t0') * (c['inn'] < .5)).astype(float); constel(k * (u > .17) * (u < .83), P[..., 0], y, line3([(.112, -.665, 1.2), (.148, -.600), (.108, -.545, 1.1), (.152, -.490, 1.3), (.122, -.415), (.152, -.350), (.112, -.290, .8)]), [(0, 1), (1, 2), (1, 3), (3, 4), (4, 5), (5, 6)], .0012, .0036)
    # 머리 가닥은 같은 그림을 나눠 쓰므로 차폐 대신 뿌리 쪽 그늘을 준다
    k = np.isin(pid, [i for i, q in enumerate(name) if q.startswith('lock')]); c['ao'][k] = (.45 + .55 * ss(.05, .45, v))[k]
    k = sel('sole') * ss(.62, .70, v); inlay(k, GOLD * .9, None, 1., .34)
    for nm in ('needle', 'collet', 'halostar'): k = sel(nm); c['ao'][k] = 1.
