"""셀레인(SELEINE): 별을 쫓는 천문학자. 밤하늘빛 긴 외투의 등에 그날 밤의 성도(오리온, 북두칠성, 카시오페이아)를 은빛 선으로 이어 달았다.
흰 셔츠와 먹색 조끼, 가슴의 관측 기구 말이띠, 허리 뒤의 혼천의와 망원경과 아스트롤라베, 이마의 별 보는 렌즈, 아홉 시에 멈춘 회중시계
taper blade rod frame rv ring share facets gaps hug stars 는 빌런 파일들도 가져다 쓴다. 이름과 동작을 바꾸지 않는다"""
import copy
import numpy as np
from kit import *
import mh, skin
from asher import foot
W = .9
BONES = {}                                        # 뼈 길이는 그대로. 이 이름이 있으면 build.py 가 눈썹과 입술을 이 얼굴의 눈 높이에 맞춰 칠한다
def spec():
    lr = mh.lr; s = mh.macro(sex=.18, muscle=.62, weight=.36, race=(.6, .4, 0), ideal=1)
    s.update({'neck/neck-scale-vert-incr': .15, 'neck/neck-scale-horiz-decr': .2, 'torso/measure-waist-circ-decr': .25, 'torso/torso-scale-depth-decr': .15,
              'head/head-oval': .75, 'head/head-fat-decr': .55, 'head/head-scale-horiz-decr': .15, 'chin/chin-width-decr': .62, 'chin/chin-prominent-incr': .15, 'chin/chin-bones-decr': .3,
              'nose/nose-scale-horiz-decr': .62, 'nose/nose-width2-decr': .4, 'nose/nose-point-width-decr': .45, 'nose/nose-hump-decr': .2, 'nose/nose-scale-depth-decr': .25,
              'mouth/mouth-lowerlip-volume-incr': .35, 'mouth/mouth-upperlip-volume-incr': .25, 'mouth/mouth-scale-horiz-decr': .60, 'mouth/mouth-angles-down': .05, 'chin/chin-jaw-drop-decr': .2, 'head/head-age-decr': .3})
    s.update(lr('cheek/*-cheek-bones-incr', .45)); s.update(lr('cheek/*-cheek-volume-decr', .35)); s.update(lr('eyes/*-eye-corner2-up', .30)); s.update(lr('eyes/*-eye-scale-incr', .45)); s.update(lr('eyes/*-eye-height2-incr', .08)); s.update(lr('eyes/*-eye-height1-incr', .08)); s.update(lr('ears/*-ear-wing-decr', .9)); s.update(lr('ears/*-ear-scale-decr', .5)); return s

TAILS = []                                        # 옷자락 뼈: 뒤 t0 t1, 옆과 앞섶 t2 t3, 조끼 앞자락 t4, 별을 꿴 은줄 t5 t6
EXTRA = [('lamp', 'pelvis', (-.140, .030, .090))]   # 멈춘 회중시계가 진자처럼 흔들린다
HAIR = (.0095, .0095, .0115); IRIS = (.21, .23, .30); EMIT = {'outfit': 2.4, 'skin': .55}; MOUTH = True     # 입이 드러나 있어 이와 혀, 말하는 입 모양을 만든다
SKIN = dict(tone=(.585, .440, .400), scar=0., beard=0., brow=.82, strands=1., ring=.55, lips=(.270, .085, .098))
LOOSE = ('strand',)
BB = {}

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
def hoop(name, O, R, r, w, h, mat, W, n=26, a0=0., a1=None, dens=1.2):
    """모난 단면의 고리. R 의 셋째 열이 축이고 w 는 축 방향, h 는 반지름 방향 반폭. a1 을 주면 호"""
    a = np.linspace(0, 2 * pi, n, endpoint=False) if a1 is None else np.linspace(a0, a1, n); d = cos(a)[:, None] * R[:, 0] + sin(a)[:, None] * R[:, 1]; return sweep(name, O + r * d, bar(w, h), mat, W, 'armor', up=d, closed=a1 is None, dens=dens)
def starlet(name, mat, W, long=1., short=.50, waist=.20, h=.34):
    """깎은 여덟 갈래 별(빛살 길이 1). 가운데가 솟고 옆면에 두께가 있다. 세로축이 바깥"""
    a = np.arange(16) * pi / 8; r = np.where(np.arange(16) % 4 == 0, long, np.where(np.arange(16) % 2 == 0, short, waist)); o = np.stack([sin(a) * r, 0 * a + .05, cos(a) * r], -1); s = o * [1.06, 0, 1.06] + np.stack([sin(a) * .03, 0 * a - .10, cos(a) * .03], -1); V, N, uv, v = [], [], [], []
    for i in range(16):
        j = (i + 1) % 16
        for t, q in ((((0, h, 0), o[i], o[j]), (1., .2, .2)), ((o[i], s[i], s[j]), (.2, 0, 0)), ((o[i], s[j], o[j]), (.2, 0, .2))): t = np.array(t, float); n = unit(np.cross(t[1] - t[0], t[2] - t[0])); V.append(t); N.append(np.repeat(n[None], 3, 0)); uv.append(t[:, [0, 2]]); v += q
    V, N, uv = np.concatenate(V), np.concatenate(N), np.concatenate(uv); m = len(V); assert np.sum(N * (V - [0, -.5, 0]), 1).min() > 0; return Part(name, V, np.arange(m).reshape(-1, 3), uv, mat, W, 'armor', 3., None, dict(d=np.full(m, .05), u=np.zeros(m), v=np.array(v)), N)
def rows(P, t): return spline(np.asarray(P, float), t)

# 등의 성도: (옆, 높이, 빛살 길이, 밝기 등급 2 밝음 1 보통 0 어두움, 붉은 별인지). 뒤에서 보면 x+ 가 화면 왼쪽이라 실제 하늘과 같은 방향이다. 게임이 다는 띠가 등 가운데(|x| < .09)를 덮으므로 큰 별은 양옆에 온다
NODES = [(.138, .380, .037, 2, 1), (-.130, .366, .021, 1, 0), (.040, .243, .017, 1, 0), (.003, .256, .019, 1, 0), (-.034, .269, .015, 1, 0), (.094, .136, .017, 0, 0), (-.104, .162, .037, 2, 0), (.012, .205, .009, 0, 0), (.005, .176, .012, 0, 0),      # 오리온
         (.168, -.112, .020, 1, 0), (.128, -.186, .022, 1, 0), (.114, -.264, .026, 1, 0), (.122, -.346, .014, 0, 0), (.196, -.390, .018, 1, 0), (.186, -.520, .021, 1, 0), (.098, -.494, .036, 2, 0), (.150, -.168, .008, 0, 0),                      # 북두칠성(손잡이가 위)
         (-.098, -.128, .018, 1, 0), (-.186, -.222, .034, 2, 0), (-.110, -.330, .023, 1, 0), (-.200, -.432, .018, 1, 0), (-.126, -.548, .013, 0, 0), (-.160, -.330, .008, 0, 0), (-.205, -.590, .010, 0, 0)]                                       # 카시오페이아
LINKS = [(0, 1), (0, 2), (1, 4), (2, 3), (3, 4), (2, 5), (4, 6), (5, 6), (3, 7), (7, 8), (9, 10), (10, 11), (11, 12), (12, 13), (13, 14), (14, 15), (15, 12), (17, 18), (18, 19), (19, 20), (20, 21)]
def ARC(x, y, z): return np.arctan2(x, BB['zc'] - z) * RB(y)                              # 자락은 몸을 감싸므로 옆 자리를 둘레 길이로 잰다
def RB(y): return BB['rb'] + .185 * np.maximum(.045 - y, 0) ** 1.12
def lin(h): c = np.array([h >> 16 & 255, h >> 8 & 255, h & 255]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
LILAC = lin(0x9a8cff)

# 머리카락 겉면: (높이, 옆, 앞, 뒤, 중심 z). 정수리에서 턱선까지
HROW = np.array([[.833, .001, .001, .001, .008], [.827, .040, .045, .050, .015], [.807, .070, .080, .086, .022], [.777, .087, .100, .110, .027], [.740, .095, .110, .121, .030], [.702, .098, .114, .125, .030], [.664, .099, .114, .122, .030], [.626, .098, .112, .113, .030], [.590, .095, .108, .098, .030], [.556, .091, .103, .084, .030], [.522, .086, .098, .072, .030]])
def HS(a, q, o=0.):
    a, q, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(q, float), np.asarray(o, float)); R = rows(HROW, q); c, s = cos(a), sin(a); o_ = o * ss(0, .14, q); k = (abs(c) ** 2.25 + abs(s) ** 2.25) ** (-1 / 2.25); return np.stack([s * k * (R[..., 1] + o_), R[..., 0] + o * (1 - ss(.0, .30, q)), R[..., 4] + c * k * (np.where(c > 0, R[..., 2], R[..., 3]) + o_)], -1)
HQ = lambda y: np.interp(-np.asarray(y, float), -HROW[:, 0], np.linspace(0, 1, len(HROW)))
def face_out(q):
    """천 묶음(겉, 안, 단)의 겉이 세로축 바깥을 보게 한다(boss_morten 과 같은 방법)"""
    m = q[0]
    if np.sum(m.V * [1, 0, 1] * m.N) >= 0: return q
    if len(q) == 1: m.N = -m.N; m.F = m.F[:, ::-1]; return q
    a, i = q[0], q[1]; a.V, i.V = i.V.copy(), a.V.copy(); a.N, i.N = i.N.copy(), a.N.copy(); a.F, i.F = a.F[:, ::-1].copy(), i.F[:, ::-1].copy(); return q
def split(p, k, name, mod=None):
    """면을 k(면마다 참거짓)로 골라 떼어 낸 조각"""
    q = pick(p, p.F[k]); q.name = name; q.mod = mod or p.mod; return q
def alone(p, name):
    """좌우가 다른 그림을 갖는 오른쪽 사본"""
    p.mirror = None; p.name = name; p.split = True; return p

def build(b):
    import bosskit as K
    K.tailbones(b, 7); M, B = b.M, b.B; BB.update(B); P = []; TAILS.clear(); add = lambda *q: [P.extend(x if isinstance(x, list) else [x]) for x in q] and None
    def pair(*q):
        for y in q:
            for x in (y if isinstance(y, list) else [y]): P.extend([x, flip_x(x)])
    T, T2 = hug(bvh(b.V, b.T), M['torso']), hug(bvh(b.V, b.T), M['torso2']); I = np.eye(3); loop = lambda n: np.linspace(0, 1, n); bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2); mid = lambda u: abs(2 * u - 1)
    CH, PV, SP = {'chest': 1}, {'pelvis': 1}, {'pelvis': .55, 'spine': .45}; TC = T2.c; g = globals()
    # ───── 외투 윗부분: 몸에서 뜬 한 벌. 어깨와 소매가 이어져 팔을 들어도 벌어지지 않는다. 등은 좌우 그림이 다르다
    s = K.thick(b, .0130, relax=18, mat='navy', foot_=1.012, fold=.0060, top=.535, dens=1.25, k=1.)[0]; X = s.V; e = B['shL']; r = (X - e.p) @ e.R; arm = X[:, 0] > .17
    X = X + s.N * (.0030 * np.exp(-(np.linalg.norm(X - (e.p + [-.012, .045, 0]), axis=1) / .075) ** 2) + .0100 * ss(-.10, -.26, r[:, 1]) * arm + .0045 * sin(r[:, 1] / .034 * 2 * pi + 2.2 * r[:, 0] / .05 + 1.2 * sin(r[:, 2] / .02)) * ss(-.10, -.20, r[:, 1]) * arm + 0. * ss(-.05, -.15, r[:, 1]) * arm)[:, None]; X = X + s.N * (.0042 * sin((X[:, 1] * .9 + .55 * X[:, 0] + .02 * sin(X[:, 2] * 40)) / .046 * 2 * pi) * (np.exp(-((X[:, 1] - .115) / .055) ** 2) + .8 * np.exp(-(np.linalg.norm(X - (e.p + [-.045, -.075, 0]), axis=1) / .06) ** 2)) * ss(.0, .05, X[:, 0]))[:, None]; X = X + s.N * (.0100 * ss(.128, .084, X[:, 1]) * ss(.056, .080, X[:, 1]))[:, None]; X[:, 1] += .003 * np.exp(-(np.linalg.norm(X - (e.p + [-.005, .05, 0]), axis=1) / .055) ** 2); s.V = X; s.N = K._smooth(s)
    f = X[s.F].mean(1); rf = (f - e.p) @ e.R; an = abs(np.arctan2(f[:, 0], f[:, 2] - .012)); OPEN = lambda y: np.interp(y, [.02, .10, .24, .34, .47], [.50, .54, .72, .80, .86]); body = ~((f[:, 0] > .19) & (rf[:, 1] < -.252)) & ~((f[:, 1] > .42) & (np.hypot(f[:, 0], f[:, 2] + .014) < .083)) & ~((an < OPEN(f[:, 1])) & (f[:, 2] > 0)); sl = body & (f[:, 0] > .20) & (rf[:, 1] < -.055)
    kv = np.zeros(len(X), bool); kv[s.F[body]] = True; q = X[:, [0, 2]] - [0, .012]; R_ = np.hypot(*q.T); A_ = np.arctan2(q[:, 0], q[:, 1]); o_ = OPEN(X[:, 1]); m = kv & (A_ < o_) & (X[:, 2] > 0); X[m, 0], X[m, 2] = (R_ * sin(o_))[m], (.012 + R_ * cos(o_))[m]
    q = X[:, [0, 2]] + [0, .014]; R_ = np.hypot(*q.T); m = kv & (X[:, 1] > .40) & (R_ < .086); X[m, 0] *= (.086 / R_)[m]; X[m, 2] = (q[:, 1] * .086 / R_ - .014)[m]; r = (X - e.p) @ e.R; m = kv & (X[:, 0] > .19) & (r[:, 1] < -.250); r[m, 1] = -.250; X[m] = (r @ e.R.T + e.p)[m]; s.V = X; s.N = K._smooth(s)
    m = abs(X[:, 0]) < 1e-4; sw = [b.ix.get(n[:-1] + {'L': 'R', 'R': 'L'}.get(n[-1], n[-1]), i) for i, n in enumerate(b.names)]; s.W[m] = (s.W[m] + s.W[m][:, sw]) / 2      # 등솔기의 가중치를 좌우 같게 한다
    cL = split(s, body & ~sl, 'coat'); cR = alone(skin.flip(cL, b), 'coatr'); slv = split(s, sl, 'coatsleeve', 'arms'); P += [cL, cR, slv, skin.flip(slv, b)]
    U, F = M['uarm'], M['farm']; pair(face_out_at(sheet('cuff', lambda u, v: U(u * 2 * pi - pi / 2, lerp(-.292, -.222, v), .0270 + .0080 * (1 - v) ** 1.5 + .003 * sin(u * 4 * pi) + .0025 * sin(u * 10 * pi + 7 * v)), loop(27), np.r_[0, .06, .3, .7, .94, 1], 'navy', {'shL': 1}, 'arms', .005, back=True, hem=(0, 0, 1, 1), dens=.9), B['shL'].p + B['shL'].R @ [0, -.22, 0]))
    # 깃: 접은 옷깃과 뒤로 선 높은 깃
    def lapel(u, v): y = lerp(.060, .456, v); a0 = OPEN(y) - .10; w = np.interp(v, [0, .30, .66, .74, .78, 1], [.13, .30, .52, .56, .36, .28]); return T(a0 + u * w, y - .012 * u * ss(.5, .74, v), .0225 + .010 * bump(y, .20, .07) * (1 - u) + .0085 * sin(pi * clamp(u * 1.05)) * ss(0, .3, v))
    pair(face_out(sheet('lapel', lapel, loop(8), np.r_[0, .03, np.linspace(.12, .70, 9), .745, .785, .9, 1], 'navy', 'body', 'outfit', .005, back=True)))
    ua = np.linspace(0, 1, 71); tr = bvh(cL.V, cL.F); by = []                                      # 깃이 앉을 자리: 어깨 위에서 내려다보며 외투 겉면의 높이를 잰다
    for a in lerp(.70, 2 * pi - .70, ua): h = tr.ray_cast(Vector((max(abs(sin(a)) * .092, .002), .60, -.016 + cos(a) * .090)), Vector((0, 0 - 1., 0)), .25)[0]; y0 = .428 + .004 * cos(a) - .034 * ss(.72, 1, mid(np.array((a - .70) / (2 * pi - 1.40)))); by.append(lerp(y0, (h[1] if h else y0) - .003, ss(1.02, 1.30, min(a, 2 * pi - a))))
    by = np.array(by, float); by = np.convolve(np.pad(by, 3, 'edge'), np.ones(7) / 7, 'valid')
    def collar(u, v): a = lerp(.70, 2 * pi - .70, u); c = cos(a); e_ = mid(u); y = lerp(np.interp(u, ua, by), .578 - .012 * c - .060 * ss(.55, 1, e_), v); rx = lerp(.0915, .104, v ** 1.2) + .007 * ss(.85, 1, v) + .016 * ss(.74, 1, e_) * (1 - v); return np.stack([sin(a) * rx, y, lerp(-.016, -.014, v) + c * rx * lerp(.98, 1.02, v)], -1)
    add(face_out(sheet('collar', collar, loop(35), np.r_[0, .12, .35, .6, .82, .95, 1], 'navy', {'chest': .72, 'neck': .28}, 'hood', .006, back=True)))
    # ───── 조끼, 셔츠 깃, 타이
    y_ = lambda u, v: lerp(-.045, .318 + .115 * clamp(abs(lerp(-1.02, 1.02, u)) / .62) ** .8, v)
    add(face_out(sheet('vest', lambda u, v: (lambda a: T(a, lerp(-.045, .318 + .115 * clamp(abs(a) / .62) ** .8, v), .0078 + .0012 * bump(u, .5, .03) + .0105 * bump(y_(u, v), .300, .045) * bump(abs(a), .55, .34)))(lerp(-1.02, 1.02, u)), loop(25), loop(13), 'vest', 'body', 'outfit', .003, back=False, hem=(0, 0, 0, 1), dens=1.2)))
    def shirt(u, v): a = lerp(.10, 2 * pi - .10, u); c = cos(a); rx = lerp(.064, .0595, v) + .003 * ss(.9, 1, v); return np.stack([sin(a) * rx, lerp(.440 - .010 * c, .551 - .015 * c, v), lerp(-.020, .006, v) + c * rx * 1.02], -1)
    add(face_out(sheet('neck', shirt, loop(31), np.r_[0, .3, .6, .9, 1], 'shirt', {'chest': .45, 'neck': .55}, 'hood', .004, back=True)))
    pt = T(0 * loop(9), lerp(.452, .300, loop(9)), .0125); add(sweep('tie', pt, [(-.0115, 0), (-.0095, .0045), (0, .0068), (.0095, .0045), (.0115, 0)], 'tie', CH, 'outfit', up=np.repeat([[0, .15, 1.]], 9, 0)))
    t = np.linspace(0, 2 * pi, 30, endpoint=False); q = np.stack([sin(t) * .066, .487 - .012 * cos(t), -.006 + cos(t) * .068], -1); add(sweep('tieband', q, [(-.0085, -.001), (-.007, .004), (.007, .004), (.0085, -.001)], 'tie', {'chest': .5, 'neck': .5}, 'hood', up=q - [0, .487, -.006], closed=True, dens=.8), facets('tieknot', [(np.array([0, .470, .067]), I, (.0165, .017, .012))], {'chest': .6, 'neck': .4}, 'hood', .55, 'tie'))
    yb = np.array([.268, .232, .196, .160, .124]); add(K.studs('vbutton', T(0 * yb, yb, .0085), np.repeat([[0, .05, 1.]], 5, 0), .0062, 'silver', {'chest': .5, 'spine': .5}))
    ch = lambda t: (lambda t: (lambda a: T2(a, .118 - .030 * (1 - (2 * t - 1) ** 2), .0185))(lerp(-.50, .50, t)))(np.asarray(t, float)); add(K.links('fob', ch, lambda t: (lambda a: np.stack([sin(a), 0 * a, cos(a)], -1))(lerp(-.50, .50, np.asarray(t))), .0115, {'spine': .6, 'chest': .4}, .58, 'silver')); P[-1].mod = 'armor'
    o, r_ = frame(T, 0., .372, .0185); add(K.scatter('starpin', starlet('starpin', 'star', CH), [(o, rv(r_) @ np.diag([1., 1, 1]), .0150)]))
    # ───── 허리띠(외투를 조인다)와 앞치마
    a = np.linspace(0, 2 * pi, 46, endpoint=False); y = .046 - .010 * cos(a); p = T2(a, y, .0300); add(sweep('belt', p, rbar(.044, .0062, .3, 1), 'hide', PV, 'outfit', up=T2(a, y, .05) - p, closed=True)); add(strapbuckle('beltk', p[0] + [0, 0, .0062], p[1] - p[-1], np.array([0, 0, 1.]), .044, PV, 'outfit', mat='silver', th=.0036, strap='hide'))
    def apron(u, v): s_ = 1 - 2 * u; y = lerp(.040, -.300 + .035 * abs(s_) ** 4, v); d = .040 - y; x = s_ * lerp(.090, .112, ss(0, .7, v)); z = np.interp(y, [-.45, -.25, -.10, -.03, .012, .042], [.186, .174, .156, .143, .127, .112]); return np.stack([x, y, z - 3.4 * x ** 2 + .006 * ss(.05, .3, d) * cos(s_ * 2.2 * pi)], -1)
    q = face_out(sheet('apron', apron, loop(13), np.r_[0, .04, np.linspace(.15, .9, 7), .96, 1], 'apron', 'tail:t4', 'outfit', .005, back=True, hem=(1, 1, 0, 1)))
    # ───── 자락: 뒤는 가운데가 갈라져 안감이 접혀 보이고, 앞섶은 다리를 따라간다
    def sk(a, y, o=0.):
        a, y, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float), np.asarray(o, float)); d = np.maximum(.045 - y, 0); r = T2.rad(a, np.maximum(y, -.045)) + .0205 + .012 * ss(0, .1, d) + .185 * d ** 1.12 + o; return r, d
    def put_(a, r, y, d): return np.stack([sin(a) * r, y, TC(np.maximum(y, -.045))[1] + cos(a) * r * (1 - .09 * d)], -1)
    def back(u, v, sd=0., sg=1):
        ui = .13; ti = clamp((ui - u) / ui); w = .02 + .17 * v ** 1.3; s_ = np.where(u < ui, w * .85 * clamp((ti - .12) / .88), (u - ui) / (1 - ui)); y = lerp(.045, -.712 + .035 * s_ ** 1.5, v); a = pi - .015 - 1.12 * s_; r, d = sk(a, y); a = a - .11 * d * (1 - s_)
        r = r + (.036 * sin((s_ * 1.9 + .06) * 2 * pi + .6 * d + sd) + .013 * sin((s_ * 4.3 + .3) * 2 * pi - .9 * d + 2 * sd)) * d ** .85 * ss(.03, .35, d) * ss(0, .12, s_) + .0125 * (1 - cos(clamp(ti / .12) * pi)) / 2 + .008; return put_(a, r, y, d) * [sg, 1, 1]
    def side(u, v, sd=0., sg=1): a = lerp(2.28, .50, u); y = lerp(.045, -.672, v); r, d = sk(a, y, .013 * ss(.01, -.06, y) * ss(-.34, -.18, y) * ss(1.9, 1.0, a)); a = a + .17 * d * ss(.70, 1, u); r = r + (.028 * sin(u * 2.1 * 2 * pi + 1. + sd) + .011 * sin(u * 5.2 * 2 * pi + sd * 3 + d)) * d ** .85 * ss(.03, .35, d) + .10 * d ** 1.3 * ss(.80, 1, u) ** 1.5; return put_(a, r, y, d) * [sg, 1, 1]
    vs = np.r_[0, .03, np.linspace(.09, .93, 13), .97, 1]; e_ = .13 * np.array([1, .85, .6, .3, .12, .05]); us = np.r_[.13 - e_, np.linspace(.13, 1, 22)]; skirts = {}
    for nm, fn, S, sg, sd, uu, lo, hi in (('t0', back, 'L', 1, 0., us, .28, .50), ('t1', back, 'R', -1, .8, us, .28, .50), ('t2', side, 'L', 1, 0., loop(25), .52, .96), ('t3', side, 'R', -1, .5, loop(25), .52, .96)):
        fx = lambda u, v, fn=fn, sd=sd, sg=sg: fn(u, v, sd, sg); m = fx(np.array([.42, .42]), np.array([0, 1.])); TAILS.append((nm, 'pelvis', m[0], np.array([m[1][0], fx(np.array([.5]), np.array([1.]))[0, 1] - .03, m[1][2]]))); x = face_out(sheet('skirt_' + nm, fx, uu, vs, 'navy', None, 'outfit', .006, back=True, dens=1.15 if fn is back else .9, hem=(1, 1, 0, 1))); x[1].dens *= .8
        K.drape(b, x, TAILS[-1], S, lambda V, lo=lo, hi=hi: lerp(lo, hi, ss(-.18, .10, V[:, 2]))); add(x); skirts[nm] = x
    m = apron(np.array([.5, .5]), np.array([0, 1.])); TAILS.append(('t4', 'pelvis', m[0], m[1])); K.drape(b, q, TAILS[-1], 'L', lambda V: 0 * V[:, 0])
    for x in q: k = b.ix['pelvis']; s_ = ss(-.005, .46, (m[0][1] - x.V[:, 1]) / (m[0][1] - m[1][1])); W_ = x.W; W_[:, k] = 0; W_ *= (s_ / np.maximum(W_.sum(1), 1e-6))[:, None]; W_[:, k] = 1 - W_.sum(1)
    add(q); vb = np.array([.16, .36, .56]); pb = apron(0 * vb + .5, vb); iw = [int(np.argmin(np.linalg.norm(q[0].V - z, axis=1))) for z in pb]; bt = K.studs('vbutton2', pb + [0, 0, .0005], np.repeat([[0, .05, 1.]], 3, 0), .0068, 'silver', PV)[0]; bt.W = np.repeat(q[0].W[iw], len(bt.V) // 3, 0); add(bt)
    BB['zc'] = float(TC(np.array(-.045))[1]); BB['rb'] = float(sk(pi - .5, -.045)[0]) - .185 * .09 ** 1.12
    # ───── 관측 기구: 허리 뒤 가죽 받침에 혼천의, 접는 망원경, 말아 둔 성도, 아스트롤라베
    fr = lambda a, y, o=0.: np.stack([sin(a) * (.150 + o), y + 0 * a, .006 + cos(a) * (.148 + o)], -1); RW = {'pelvis': .6, 'spine': .4}; Z3 = np.zeros(3)
    add(panel('rack', fr, pi - .96, pi + .96, lambda u: -.012 + .010 * mid(u) ** 2, lambda u: .106 - .012 * mid(u) ** 2, -.004, .007, .005, 16, 5, 'hide', RW, 'outfit', gap=.012, dens=1.1))
    up_ = lambda a: np.stack([[cos(a), 0, -sin(a)], [0, 1, 0], [sin(a), 0, cos(a)]], 1)
    def tilt(R, a, b=0.): c, s = cos(a), sin(a); e, f = cos(b), sin(b); return R @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]]) @ np.array([[1, 0, 0], [0, e, -f], [0, f, e]])
    # 혼천의: 지평환, 자오환, 기운 적도환과 넓은 황도대, 극축, 가운데 빛나는 별
    O, R = fr(pi, .052, .070), up_(pi); lev = R[:, [0, 2, 1]] * [1, -1, 1]; ax = tilt(R, .50, .32); eq = ax[:, [0, 2, 1]] * [1, -1, 1]; ec = eq @ np.array([[1, 0, 0], [0, cos(.41), -sin(.41)], [0, sin(.41), cos(.41)]]); mer = ax[:, [1, 2, 0]]; mer2 = ax[:, [1, 0, 2]] * [1, 1, -1]
    add(hoop('arhor', O, lev, 0.0580, 0.0019, .0046, 'scale', RW, 30), hoop('armer', O, mer, 0.0516, 0.0035, .0014, 'brass', RW, 28), hoop('armer2', O, mer2, 0.0481, 0.0019, .0012, 'silver', RW, 26), hoop('areq', O, eq, 0.0464, 0.0026, .0012, 'silver', RW, 26), hoop('arecl', O, ec, 0.0438, 0.0077, .0011, 'scale', RW, 28))
    add(revolve('arax', [(.0004, -.0650), (.0034, -.0615), (.0034, -.0570), (.0015, -.0545), (.0014, .0545), (.0034, .0570), (.0034, .0615), (.0004, .0675)], O, ax, 'brass', RW, 'armor', 7), revolve('arsun', [(max(.0135 * cos(t), 3e-4), .0135 * sin(t)) for t in np.linspace(-pi / 2, pi / 2, 8)], O, ax, 'glow', RW, 'armor', 14))
    for s in (1, -1):      # 지평환을 받치는 두 팔과 받침대
        q = [fr(pi - s * .13, -.004, .004), O + R @ [s * .022, -.062, -.034], O + R @ [s * .053, -.046, -.014], O + R @ [s * .058, -.0035, -.004]]; add(taper(f'ararm{s}', spline(np.array(q), loop(10)), R[:, 2], rbar(.0080, .0042, .3, 1), np.interp(loop(10), [0, .7, 1], [1.25, .9, .6]), 'brass', RW, 'armor', .9))
    add(K.bricks('arfoot', [(fr(pi, -.002, .002), R, (.058, .015, .0085))], 'brass', RW, .22)); P[-1].mod = 'armor'
    def lash(nm, O, R, r, y, w=.0125):      # 기구를 받침에 묶는 가죽 고리
        a = np.linspace(-.42, pi + .42, 13); d = cos(a)[:, None] * R[:, 0] + sin(a)[:, None] * R[:, 2]; return sweep(nm, O + R[:, 1] * y + d * r, rbar(w, .0030, .3, 1), 'hide', RW, 'armor', up=d, dens=1.1)
    def scope(nm, O, R, k, W, wrap='hide'):
        """접은 망원경: 가죽을 감은 몸통, 톱니를 낸 놋쇠 테, 두 단으로 밀어 넣은 통, 접안구와 앞 유리. 길이 .17k"""
        f = lambda s, pr, mat, n=16, d=1.4: revolve(nm + s, [(r * k, y * k) for r, y in pr], O, R, mat, W, 'armor', n, dens=d)
        return [f('a', [(.0166, -.050), (.0170, -.0495), (.0170, .0295), (.0166, .030)], wrap), f('b', [(.0140, -.0690), (.0178, -.0690), (.0188, -.0680), (.0188, -.0620), (.0180, -.0610), (.0180, -.0530), (.0188, -.0520), (.0188, -.0490), (.0166, -.0480)], 'knurl'),
                f('c', [(.0168, .0285), (.0184, .0295), (.0186, .0390), (.0174, .0405), (.0142, .0408), (.0138, .0412), (.0138, .0555), (.0148, .0560), (.0150, .0620), (.0140, .0632), (.0112, .0636), (.0108, .0640), (.0108, .0760), (.0118, .0768), (.0146, .0800), (.0148, .0860), (.0136, .0875), (.0070, .0880), (.0066, .0850), (.0004, .0845)], 'knurl', 16, 1.3),
                K.disc(nm + 'g', O - R[:, 1] * .0675 * k, np.stack([R[:, 0], R[:, 2], -R[:, 1]], 1) * [-1, 1, 1] * [1, 1, 1] if 0 else np.stack([-R[:, 0], R[:, 2], -R[:, 1]], 1) * [-1, 1, 1], .0142 * k, -.0030, 'lens2', W, 14)]
    a_ = pi + .62; O, R = fr(a_, .040, .0200), tilt(up_(a_), .10); add(scope('scope', O, R, 1., RW), lash('lash0', O, R, .0190, -.034), lash('lash1', O, R, .0190, .014))
    a_ = pi + .885; O, R = fr(a_, .044, .0140), tilt(up_(a_), -.06); r = .0125; add(revolve('chart', [(.0004, -.0585), (.0060, -.0590), (.0064, -.0572), (.0090, -.0574), (.0094, -.0600), (r, -.0598), (r + .0004, -.0585), (r, -.030), (r, .030), (r + .0004, .0585), (r, .0598), (.0094, .0600), (.0090, .0574), (.0064, .0572), (.0060, .0590), (.0004, .0585)], O, R, 'paper', RW, 'armor', 14, dens=1.5), lash('lash2', O, R, .0142, -.004, .0150))
    # 아스트롤라베: 눈금 테, 새긴 판, 치우친 황도 고리와 별 바늘, 회전 자, 매다는 고리
    a_ = pi - .66; O, R = fr(a_, .036, .0120), tilt(up_(a_), -.10, -.05); ro = .0430; n = R[:, 2]; at = lambda x, y, z: O + R @ np.array([x, y, z])
    add(revolve('aslimb', [(ro - .002, -.0040), (ro, -.0030), (ro, .0052), (ro - .0010, .0062), (ro - .0088, .0062), (ro - .0096, .0052), (ro - .0098, .0014)], O, rv(R), 'limb', RW, 'armor', 36, dens=1.8), K.disc('asplate', at(0, 0, .0012), R, ro - .0094, .0004, 'plate', RW, 28, 2.)); P[-1].mod = 'armor'
    add(hoop('asecl', at(0, .0095, .0042), R, .0205, .0009, .0017, 'brass', RW, 22), hoop('asrim', at(0, 0, .0042), R, .0318, .0009, .0013, 'brass', RW, 26), taper('asbar', [at(-.0315, .0095, .0042), at(0, .0110, .0042), at(.0315, .0095, .0042)], n, bar(.0014, .0009), [1, 1.3, 1], 'brass', RW, 'armor'))
    st = [(x, y, k) for x, y, k in ((-.021, -.014, .0062), (.017, -.019, .0052), (.002, -.026, .0045), (.026, .004, .0046), (-.026, .010, .0040))]; add(K.scatter('starrete', starlet('starrete', 'star', RW), [(at(x, y, .0040), rv(R), k) for x, y, k in st]), share('asneedle', [taper('asn', [at(x * 1.42, y * 1.42 if x * x + y * y < 6e-4 else y * 1.15, .0040), at(x, y, .0042)], n, bar(.0010, .0007), [1, .7], 'brass', RW, 'armor') for x, y, k in st]))
    t = .62; add(taper('asrule', [at(-cos(t) * .0405, -sin(t) * .0405, .0074), at(-cos(t) * .030, -sin(t) * .030, .0076), at(0, 0, .0078), at(cos(t) * .030, sin(t) * .030, .0076), at(cos(t) * .0405, sin(t) * .0405, .0074)], n, bar(.0034, .0011), [.30, .85, 1.25, .85, .30], 'silver', RW, 'armor', 1.3), revolve('aspin', [(.0050, .0070), (.0052, .0098), (.0036, .0112), (.0030, .0138), (.0004, .0146)], O, rv(R), 'brass', RW, 'armor', 10))
    add(K.bricks('asthrone', [(at(0, ro + .0035, -.0020), R, (.0200, .0120, .0066))], 'brass', RW, .28)); P[-1].mod = 'armor'; add(ring('asring', at(0, ro + .0150, .0014), R, .0072, .0017, 'brass', RW, 'armor', 14, 6), lash('lash3', at(0, ro + .0190, -.0030), R, .0070, 0., .0100))
    # ───── 별을 꿴 은줄: 갈라진 뒷자락 사이로 늘어진다
    for nm, a_ in (('t5', pi - .50), ('t6', pi + .50)): r0, d0 = sk(a_, .02); r1, d1 = sk(a_, -.46); TAILS.append((nm, 'pelvis', put_(a_, r0, .02, d0), put_(a_, r1, -.46, d1)))
    def strand(nm, a0, a1, y0, y1, tail, bow, sz, o=.026, r=.0015):
        def at(t): a_ = lerp(a0, a1, t) + bow * sin(pi * t); y = lerp(y0, y1, t ** .9); q, d = sk(a_, y, o + .010 * (1 - t) ** 2 + .012 * ss(.15, 0, t)); return put_(a_, q, y, d), np.stack([sin(a_), 0 * t, cos(a_)], -1)
        t = np.linspace(0, 1, 13); p, u = at(t); tl = 'tail:' + tail; k = np.linspace(.26, 1., len(sz)); q, n = at(k); return [sweep(nm, p, rod(r, 5), 'silver', tl, 'outfit', up=u, dens=.8), K.scatter(nm + 's', starlet(nm + 's', 'star', tl), [(x, K.axes(m, roll=.3 * i), z) for i, (x, m, z) in enumerate(zip(q, n, sz))])]
    add(strand('strand0', pi - .05, pi - .22, -.004, -.530, 't5', .08, (.012, .019, .014, .027)), strand('strand1', pi + .07, pi + .28, -.004, -.400, 't6', -.10, (.016, .012, .022)))
    # ───── 성도: 깎은 별을 외투 위에 박고 은선으로 잇는다. 별과 선은 닿은 천의 가중치를 그대로 따른다
    on = [cL, cR, skirts['t0'][0], skirts['t1'][0]]; trees = [bvh(q.V, q.F) for q in on]
    def cast(x, y):
        th = x / RB(y); O_, D_ = ((0, y, BB['zc']), (sin(th), 0, -cos(th))) if y < 0 else ((x, y, -1.), (0, 0, 1.)); h = [(t_.ray_cast(Vector(O_), Vector(D_), 2.), j) for j, t_ in enumerate(trees)]; h = [(z[3], z, j) for z, j in h if z[0] is not None]; _, z, j = min(h, key=lambda v: v[0]); f = on[j].F[z[2]]; k = 1 / (np.linalg.norm(on[j].V[f] - np.array(z[0]), axis=1) + 1e-5); k /= k.sum(); return np.array(z[0]), unit(k @ on[j].N[f]), k @ on[j].W[f]
    for tier, am in ((2, 0), (2, 1), (1, 0), (0, 0)):
        it, ws = [], []
        for x, y, r, t_, a_ in NODES:
            if (t_, a_) != (tier, am): continue
            p, n0, w = cast(x, y); e = r * .62; q = [cast(x + dx, y + dy)[0] for dx, dy in ((e, 0), (-e, 0), (0, e), (0, -e))]; n = unit(np.cross(q[1] - q[0], q[2] - q[3])); n = n * np.sign(n @ n0); sag = max(0., max((z - p) @ n for z in q)); it.append((p + n * (.0016 + min(sag, .007) * .9), K.axes(n, roll=.10 * sin(x * 90)), r)); ws.append(w)
        base = [starlet('star', 'starb' if tier == 2 else 'star', PV)]
        if tier: g_ = (.205, .200)[tier == 1]; m_ = ('glow', 'glowa')[am] if tier == 2 else 'glowd'; base += [revolve('star', [(g_ * 1.42, .10), (g_ * 1.46, .24), (g_ * 1.20, .33), (g_, .34)], Z3, I, 'silver', PV, 'armor', 12, dens=3.), revolve('star', [(g_ * 1.04, .32), (g_ * .86, .46), (g_ * .50, .54), (.004, .55)], Z3, I, m_, PV, 'armor', 8, dens=3.)]
        for k, q in enumerate(base): z = K.scatter(f'star{tier}{am}{k}', q, it); z.W = np.repeat(np.array(ws), len(q.V), 0); add(z)
    for i, j in LINKS:
        a, b_ = np.array(NODES[i][:2]), np.array(NODES[j][:2]); L_ = np.linalg.norm(b_ - a); e = (b_ - a) / L_; s0, s1 = NODES[i][2] * .30, L_ - NODES[j][2] * .30; q = [cast(*(a + e * s)) for s in np.linspace(s0, s1, max(4, int((s1 - s0) / .0135) + 1))]; pp = np.array([z[0] for z in q]); nn = np.array([z[1] for z in q]); x = sweep(f'link{i}_{j}', pp + nn * .0014, [(-.0034, -.0012), (-.0022, .0016), (0, .0026), (.0022, .0016), (.0034, -.0012)], 'link', PV, 'armor', up=nn, dens=1.1); x.W = np.repeat(np.array([z[2] for z in q]), len(x.V) // len(q), 0); add(x)
    # ───── 가슴의 말이띠: 작은 망원경, 컴퍼스, 손잡이 렌즈 셋, 눈금자. KIT: (각, 이름, 고리가 부푸는 높이, 반폭)
    yr = lambda a: .200 + .034 * a; f = lambda a, y, o=0.: T2(a, y, .0095 + o); add(panel('roll', f, -.62, .82, lambda u: yr(lerp(-.62, .82, u)) - .037, lambda u: yr(lerp(-.62, .82, u)) + .034, .002, .006, .004, 26, 5, 'hide', 'spine3', 'outfit', dens=1.4, relief=lambda u, v, x, y: .0035 * ss(.0, .2, 1 - mid(u))))
    TW = {'chest': .55, 'spine': .45}; KIT = ((-.50, 'loupe2', .0095, .028), (-.265, 'scope', .0245, .080), (-.045, 'rule', .0050, .040), (.165, 'dividers', .0095, .092), (.40, 'loupe0', .0095, .028), (.61, 'loupe1', .0095, .028)); a = np.linspace(-.61, .81, 88); o = .0095 + np.max([z * ss(w_ + .038, w_, abs(a - x)) for x, _, z, w_ in KIT], 0); p = f(a, yr(a) + .004, o); add(sweep('rollloop', p, rbar(.022, .0028, .3, 1), 'hide', 'spine3', 'outfit', up=f(a, yr(a), .06) - f(a, yr(a), 0), dens=1.1))
    def tool(a_, k):
        O, R = frame(f, a_, yr(a_), .0115); at = lambda y, x=0., z=0.: O + R @ np.array([x, y, z]); n = R[:, 2]
        if k == 'scope': return scope('spy', at(.004, 0, .0085), R, .62, TW, 'boot')
        if k == 'rule': return [taper('rule', [at(-.060), at(-.058), at(.064), at(.066)], n, bar(.0052, .0011), [.7, 1, 1, .7], 'scale', TW, 'armor', 1.5), revolve('rulek', [(.0021, .0004), (.0036, .0014), (.0030, .0026), (.0004, .0030)], at(.057), rv(R), 'silver', TW, 'armor', 8)]
        if k == 'dividers':
            L = [revolve('dvhub', [(.0074, -.0030), (.0080, -.0010), (.0080, .0034), (.0066, .0046), (.0036, .0048), (.0030, .0066), (.0004, .0072)], at(.052, 0, .003), rv(R), 'knurl', TW, 'armor', 14, dens=1.6), revolve('dvknob', [(.0022, .056), (.0022, .061), (.0042, .063), (.0042, .072), (.0026, .0745), (.0004, .075)], O, R, 'knurl', TW, 'armor', 10, dens=1.5)]
            for s in (1, -1): L += [taper(f'dvleg{s}', [at(.052, s * .0010, .003), at(.040, s * .0042, .003), at(.004, s * .0088, .003), at(-.026, s * .0126, .003), at(-.031, s * .0130, .003)], n, bar(.0036, .0020), [.8, 1.15, 1, .72, .9], 'brass', TW, 'armor', 1.3), taper(f'dvtip{s}', [at(-.030, s * .0129, .003), at(-.040, s * .0140, .003), at(-.062, s * .0158, .003)], n, rod(.0018, 5), [1, .85, .06], 'silver', TW, 'armor')]
            return L + [hoop('dvarc', at(.052, 0, .003), R, .0420, .0012, .0018, 'scale', TW, 9, -pi / 2 - .30, -pi / 2 + .30)]
        r, y, z = {'loupe0': (.0195, .054, .006), 'loupe1': (.0140, .046, .005), 'loupe2': (.0165, .050, .005)}[k]
        return [hoop(k + 'r', at(y, 0, z), R, r, .0030, .0017, 'brass', TW, 24), K.disc(k + 'g', at(y, 0, z), R, r * .97, .0028, 'lens2', TW, 18, 1.8), K.disc(k + 'b', at(y, 0, z - .0004), R * [-1, 1, -1], r * .97, .0016, 'lens2', TW, 14, .7), taper(k + 'h', [at(y - r + .0008, 0, z), at(y - r - .005, 0, z), at(y - r - .007, 0, z - .001), at(-.036, 0, .0025), at(-.052, 0, .002), at(-.056, 0, .002)], n, rod(.0030, 7), [.7, .8, 1.25, 1.05, 1.30, .3], 'knurl', TW, 'armor', 1.1)]
    add(*[tool(x, k) for x, k, *_ in KIT])
    for q in P:
        if q.name.startswith(('spy', 'loupe')): q.mod = 'armor'
    # ───── 회중시계: 폭발이 있던 아홉 시 정각에 멈춰 있다
    LW = {'lamp': 1}; O, R = frame(T2, 2 * pi - 1.0, -.080, .084); add(revolve('watch', [(.0004, -.007), (.024, -.006), (.0300, -.001), (.0305, .003), (.0285, .0058), (.0255, .0050)], O, rv(R), 'silver', LW, 'outfit', 24), K.disc('dial', O + R[:, 2] * .0040, R, .0258, .0022, 'dial', LW, 22)); add(revolve('watchk', [(.0045, 0), (.0062, .004), (.0062, .010), (.0004, .012)], O + R[:, 1] * .029, R, 'silver', LW, 'outfit', 8), ring('watchr', O + R[:, 1] * .047, R, .0075, .0018, 'silver', LW, 'outfit', 12, 5)); top = np.array(EXTRA[0][2]); c = O + R[:, 1] * .053; add(K.links('watchc', lambda t: lerp(c, top, np.asarray(t)[..., None]), lambda t: np.repeat(R[:, 2][None], len(t), 0), .0125, LW, .62, 'silver'))
    # ───── 팔: 장갑 끝의 눈금 고리, 소매 고무줄
    def band(name, surf, y, o, prof, W, mat, n=22, tilt=0.): a = np.linspace(0, 2 * pi, n, endpoint=False); y = y + tilt * cos(a); p = surf(a, y, o); return sweep(name, p, prof, mat, W, 'arms', up=surf(a, y, o + .03) - p, closed=True, dens=.7)
    pair(band('gloveroll', F, -.052, .0046, rbar(.0150, .0036, .3, 1), {'elL': 1}, 'scale', 24, .006), band('garter', U, -.270, .0095, rbar(.011, .0026, .3, 1), {'shL': .85, 'elHL': .15}, 'silver'))
    # ───── 다리: 무릎 아래까지 오는 장화와 버클
    KN = M['shin']
    def boot(u, v): a = u * 2 * pi + pi; y = lerp(-.415, -.068 + .030 * clamp(cos(a)) ** 2, v); return KN(a, y, .0085 + .0060 * clamp(v / .985) ** 7 - .013 * ss(.985, 1, v) + .0028 * sin(y * 85 + 2 * sin(a)) * ss(-.30, -.40, y))
    pair(sheet('boot', boot, loop(29), np.r_[np.linspace(0, .93, 11), .985, 1], 'boot', 'body', 'legs', .0045, back=False, hem=(0, 0, 0, 1)))
    for i, y in enumerate((-.140, -.404)): a = np.linspace(0, 2 * pi, 22, endpoint=False); p = KN(a, 0 * a + y, .0115); up = KN(a, 0 * a + y, .04) - p; pair(sweep(f'bstrap{i}', p, rbar(.019, .0036, .3, 1), 'boot', {'knL': 1}, 'legs', up=up, closed=True, dens=.7)); pair(strapbuckle(f'bk{i}', p[5] + unit(up[5]) * .0036, p[6] - p[4], up[5], .017, {'knL': 1}, 'legs', mat='silver', th=.0024, strap='boot'))
    q = foot(b); fl = min(x.V[:, 1].min() for x in q)
    for x in q: h = x.V[:, 1] - fl; x.V[:, 1] = fl + np.where(h < .030, h * .62, h - .0114 * (1 - ss(.030, .10, h)))
    for x in q[1:]: x.V[:, [0, 2]] = q[0].V[:, [0, 2]].mean(0) + (x.V[:, [0, 2]] - q[0].V[:, [0, 2]].mean(0)) * .972
    pair(q); head(b, add, K); b.worn = P; b.cover = [cL, next(x for x in P if x.name == 'vest'), next(x for x in P if x.name == 'boot')]; finish.b = b; b.K = K; return P

def face_out_at(q, c):
    for x in q: x.V = x.V - c
    q = face_out3(q)
    for x in q: x.V = x.V + c
    return q
def face_out3(q):
    m = q[0]
    if np.sum(m.V * m.N) < 0: a, i = q[0], q[1]; a.V, i.V = i.V.copy(), a.V.copy(); a.N, i.N = i.N.copy(), a.N.copy(); a.F, i.F = a.F[:, ::-1].copy(), i.F[:, ::-1].copy()
    return q

def under(b):
    arm, _, body, _ = skin.suit(b); body = tuck(body, b.cover); gl = b.K.thin(skin.glove(b)[0], .8); return [arm, skin.flip(arm, b), body, skin.flip(body, b), gl, skin.flip(gl, b)]

def head(b, add, K):
    HW = {'head': 1}; I = np.eye(3)
    # ───── 단발: 속 덩어리 위에 결이 선 가닥을 겹친다. 가르마는 왼쪽 눈 위
    part = .36
    def hem(a): x = abs(np.mod(a + pi, 2 * pi) - pi); return lerp(.722, np.interp(x, [.9, 1.2, 1.6, 2.3, pi], [.612, .596, .598, .610, .618]), ss(.70, .95, x))
    add(sheet('hairshell', lambda u, v: HS(pi + u * 2 * pi, lerp(HQ(hem(pi + u * 2 * pi)), .004, v), -.0065), np.linspace(0, 1, 43), np.r_[0, .06, np.linspace(.18, 1, 6)], 'hairmass', HW, 'hood', .005, back=True, dens=.5, hem=(0, 0, 0, 0)))
    rng = np.random.default_rng(5); prof = [(-1, 0), (-.5, .82), (.12, 1), (.62, .72), (1, 0), (.4, -.55), (-.4, -.55)]
    def lock(a0, y0, a1, y1, w, h, o=0., curl=-.010, n=10, pw=1.5, mat='hairmass'):
        s = np.r_[np.linspace(0, .88, n - 2), .965, 1]; q = lerp(HQ(y0), HQ(y1), s); a = a0 + (a1 - a0) * s ** pw; l = o + curl * ss(.62, 1, s) ** 1.4 + .003 * sin(pi * s); p = HS(a, q, l); k = np.interp(s, [0, .12, .35, .62, .84, .965, 1], [.02, .66, 1, 1, .96, .80, .05])
        return taper('lock', p, HS(a, q, l + .02) - p, np.array(prof) * [w, h], np.stack([k, .35 * k + .65 * k ** .5], -1), mat, HW, 'hood', .8)
    A, D_ = [], []; j = lambda s: rng.uniform(-s, s); tip = lambda x: np.interp(abs(x), [.85, 1.15, 1.6, 2.4, pi], [.560, .568, .582, .600, .606])
    for a in np.linspace(1.12, 2 * pi - 1.12, 19): x = np.mod(a + pi, 2 * pi) - pi; A.append(lock(x + j(.03), .826, x + j(.04), tip(x) + j(.003), .0225, .0070, -.001))
    for a in np.linspace(1.02, 2 * pi - 1.02, 22): x = np.mod(a + pi, 2 * pi) - pi; A.append(lock(x + j(.04), .829, x + j(.06), tip(x) + .006 + j(.005), .0150, .0056, .0036))
    for a in np.linspace(.95, 2 * pi - .95, 12): x = np.mod(a + pi, 2 * pi) - pi; A.append(lock(x + j(.06), .8322, x + j(.08), .64 + j(.02), .0115, .0040, .0066, curl=-.004))
    for a, y, w, o in ((1.02, .556, .0155, .004), (.92, .566, .0115, .0062)): A.append(lock(a + .10, .826, a, y, w, .0060, o, curl=-.004))                          # 왼쪽은 렌즈 뒤로 넘긴다
    for a0, a1, y, w, o in ((.30, -1.10, .562, .0150, .0050), (.26, -.98, .553, .0145, .0072), (.33, -.90, .560, .0110, .0092), (.20, -1.22, .570, .0150, .0085), (.34, -.80, .600, .0075, .0104)): D_.append(lock(a0, .822, a1, y, w, .0060, o, curl=.001, pw=.50))      # 오른쪽으로 흘러내린 앞머리
    for a0, a1, y, w, o in ((.40, .95, .640, .0120, .0040), (.42, 1.20, .620, .0135, .0062), (.38, 1.45, .600, .0130, .0080)): D_.append(lock(a0, .822, a1, y, w, .0058, o, curl=-.004, pw=.55))
    FL = []
    for a in np.r_[np.linspace(-.92, .28, 12), np.linspace(.44, .95, 5)]: FL.append(lock(.36 + (a - .36) * .25, .829, a + j(.02), np.interp(a, [-.9, -.2, .15, .45, .95], [.690, .704, .722, .722, .706]) + j(.004), .0150, .0056, .0015 + j(.0012), curl=-.002, pw=.75, n=7))
    for a in np.linspace(-.80, .85, 6): FL.append(lock(.36 + (a - .36) * .22, .831, a + j(.05), .716 + j(.006), .0085, .0030, .0040, curl=-.004, pw=.75, n=7))
    add(share('lockF', FL), share('lockA', A), share('lockD', D_), share('lockW', [lock(.41, .824, .93, .553, .0062, .0052, .0100, curl=.001, pw=.52, mat='hairwhite'), lock(.40, .824, 1.02, .566, .0040, .0044, .0112, curl=.0, pw=.55, mat='hairwhite'), lock(.42, .824, .86, .580, .0028, .0040, .0108, curl=.002, pw=.50, mat='hairwhite')]))
    # ───── 이마띠: 앞은 은, 뒤는 천을 감아 묶은 매듭(게임이 다는 띠가 여기서 나온다)
    yb = lambda a: .762 - .030 * cos(a); BA = lambda a, o: HS(a, HQ(yb(a)), o)
    a = np.linspace(-1.55, 1.55, 33); p = BA(a, .0150); add(sweep('browband', p, [(-.0080, 0), (-.0068, .0030), (.0068, .0030), (.0080, 0)], 'scales', HW, 'mask', up=BA(a, .04) - p, dens=1.3))
    a = np.linspace(1.45, 2 * pi - 1.45, 29); p = BA(a, .0135); add(sweep('strapband', p, [(-.0105, 0), (-.0085, .0036), (.0085, .0036), (.0105, 0)], 'band', HW, 'hood', up=BA(a, .04) - p, dens=.9))
    O = np.array([0, .794, -.100]); t = np.linspace(0, 1, 11); add(revolve('knot', [(.0004, -.0165), (.0105, -.0135), (.0150, -.005), (.0150, .005), (.0105, .0135), (.0004, .0165)], O - [0, 0, .010], np.stack([[0, 1., 0], [1., 0, 0], [0, 0, -1.]], 1), 'band', HW, 'hood', 12))
    for s in (1, -1): add(taper(f'bow{s}', O + np.stack([s * (.030 - .034 * t), .006 * s * cos(pi * t) + .003, .006 - .024 * sin(pi * t * .8)], -1), [0, .2, -1.], [(-.0125, 0), (-.004, .0040), (.004, .0040), (.0125, 0), (0, -.003)], np.interp(t, [0, .3, .7, 1], [.8, 1, .9, .5]), 'band', HW, 'hood', .9))
    for s, L in ((1, .064), (-1, .046)): t = np.linspace(0, 1, 7); add(taper(f'end{s}', O + np.stack([s * (.003 + .010 * t), -.006 - L * t, -.010 + .010 * t ** 2], -1), [0, 0, -1.], [(-.0085, 0), (0, .0022), (.0085, 0), (0, -.0022)], np.interp(t, [0, .3, .9, 1], [.5, .9, 1.1, 1.0]), 'band', HW, 'hood', .9))
    # ───── 별 보는 렌즈: 경첩에서 뻗은 팔에 렌즈 셋. 눈앞의 것은 테만 있어 눈이 보인다
    def fr(n, up=(0, 1, 0)): n = unit(np.asarray(n, float)); x = unit(np.cross(up, n)); return np.stack([x, np.cross(n, x), n], 1)
    H = BA(np.array(.50), .0165); RH = fr([.42, .10, 1]); add(K.bricks('hinge', [(H - RH[:, 2] * .004, RH, (.026, .021, .013))], 'silver', HW, .22)); P1 = H + RH[:, 2] * .013; L = []
    def lens(nm, O, R, r, mat, th=.0026):
        L.append(ring(nm + 'r', O, R, r, th, 'silver', HW, 'mask', 24, 6)); L.append(ring(nm + 'r2', O + R[:, 2] * .0035, R, r * 1.02, th * .62, 'silver', HW, 'mask', 24, 5))
        if mat: L.append(K.disc(nm + 'g', O, R, r * .99, .0030, mat, HW, 20, 1.8)); L.append(K.disc(nm + 'k', O, R * [1, -1, -1], r * .99, .0016, mat, HW, 16, .9))
    e = b_eye(b); R1 = fr([.06, .05, 1]); O1 = e + [.002, .000, .050]; R2 = fr([.16, .42, 1]); O2 = np.array([.047, .742, .168]); R3 = fr([.75, .20, 1]); O3 = np.array([.083, .716, .138]); lens('len1', O1, R1, .0190, None); lens('len2', O2, R2, .0205, 'lens', .0030); lens('len3', O3, R3, .0135, 'lens2', .0022)
    def arm(nm, pts, r=.0022): q = np.asarray(pts, float); t = np.linspace(0, 1, 9); p = spline(q, t); L.append(sweep(nm, p, rod(r, 5), 'silver', HW, 'mask', up=np.repeat([[.3, .1, 1.]], 9, 0), dens=.8))
    arm('arm1', [P1, P1 + [.010, -.008, .004], O1 + R1[:, 0] * .024 + R1[:, 1] * .010, O1 + R1[:, 0] * .0195]); arm('arm2', [P1, P1 + [0, .002, .008], O2 - R2[:, 1] * .0205]); arm('arm3', [P1, P1 + [.012, -.002, -.002], O3 - R3[:, 0] * .0135])
    L += [revolve('pivot', [(.0060, -.004), (.0068, 0), (.0060, .004), (.0004, .005)], P1, rv(RH), 'silver', HW, 'mask', 10)]
    for x in L + [q for q in []]: x.mod = 'mask'
    add(L)
def b_eye(b): ids = np.unique(np.concatenate([b.H['F'][i] for i, q in enumerate(b.H['FG']) if q == 'helper-l-eye'])); return b.V[ids].mean(0)

def hair(b):
    """단발 덩어리 위의 잔머리와 끝단"""
    rng = np.random.default_rng(12); out = []; tip = lambda x: np.interp(abs(x), [.85, 1.15, 1.6, 2.4, pi], [.560, .568, .582, .600, .606])
    def put(a, y, o, L, w, fl): r = HS(np.array(a), HQ(y), np.array(o)); n = unit(HS(np.array(a), HQ(y), np.array(o + .02)) - r); t = unit(HS(np.array(a), HQ(y - .05), np.array(o)) - r); out.append((r, unit(t + n * .10), unit(t + n * fl), L, w, np.cross(t, n), int(rng.integers(4)), 6))
    for x in np.concatenate([rng.uniform(1.0, 1.35, 7), -rng.uniform(1.0, 1.35, 9), rng.uniform(1.35, 2 * pi - 1.35, 40)]): x = np.mod(x + pi, 2 * pi) - pi; cy = .762 - .030 * cos(x); put(x, cy, .0115, cy - tip(x) + rng.uniform(-.040, .010), rng.uniform(.011, .018), rng.uniform(-.20, -.10))
    return out

# ───────────────────────── 재질 ─────────────────────────
HALF = ('orm',); WEBP = 82      # 거칠기 그림은 반 크기로도 차이가 안 보인다
MATS = ('skin', 'navy', 'shirt', 'vest', 'tie', 'apron', 'hide', 'silver', 'scales', 'brass', 'scale', 'knurl', 'limb', 'plate', 'star', 'starb', 'link', 'paper', 'dial', 'lens', 'lens2', 'glow', 'glowa', 'glowd', 'hairmass', 'hairwhite', 'band', 'boot', 'rubber', 'suit', 'glove')
C3 = lambda *a: np.array(a, float); MOON = C3(.66, .69, .76); NAVY = C3(.0092, .0138, .0400); GLOVE = C3(.062, .036, .024); BRASS = C3(.520, .325, .120); AMBER = lin(0xffb060)
def stars(x, y, cell, seed, r0=.0010, r1=.0026, p=.55):
    """평면 좌표에 흩뿌린 별. 큰 별은 네 갈래로 빛난다"""
    out = np.zeros(np.shape(x)); i0, j0 = np.floor(x / cell), np.floor(y / cell); h = lambda i, j, k: np.mod(sin(i * 127.1 + j * 311.7 + k * 74.7 + seed * 53.3) * 43758.5453, 1)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1): i, j = i0 + di, j0 + dj; X = x - (i + .15 + .7 * h(i, j, 1)) * cell; Y = y - (j + .15 + .7 * h(i, j, 2)) * cell; b = h(i, j, 3); on = h(i, j, 4) < p; r = r0 + (r1 - r0) * b ** 3; D = np.hypot(X, Y); s = ss(r * 1.6, r * .4, D) * (.35 + .65 * b); s = np.maximum(s, (b > .82) * .8 * ss(1, .2, abs(X) / (r * .45) + abs(Y) / (r * 4.2)) + 0); s = np.maximum(s, (b > .82) * .8 * ss(1, .2, abs(Y) / (r * .45) + abs(X) / (r * 4.2))); out = np.maximum(out, s * on)
    return out
def navy(c, m, tint=NAVY):
    """밤하늘빛 모직 외투: 촘촘한 능직, 눌린 보풀, 접힌 등의 바랜 결, 자락에 묻은 새벽이슬과 흙먼지"""
    P, N, ao = c['P'], c['N'], c['ao']; n1 = m.fbm(P, 8, 4, 2); n2 = m.fbm(P, 55, 3, 5); n3 = m.fbm(P, 380, 2, 8); s = np.where(abs(N[..., 0]) > .7, P[..., 2], P[..., 0]); w = .5 + .5 * sin((s + P[..., 1]) * 2 * pi / .0052 + 1.4 * n2); fold = 1 - abs(m.fbm(P * [1, 1.5, 1], 10, 3, 9) * 2 - 1); cr = ss(.80, .98, fold) * ss(.38, .66, n2)
    col = tint * (.70 + .40 * n1 + .22 * (w - .5) + .26 * (n3 - .5))[..., None]; col = m.mix(col, tint * C3(2.2, 2.0, 1.6) + .003, cr * .38); low = ss(-.46, -.74, P[..., 1]) * (.2 + n1); col = m.mix(col, C3(.066, .064, .072), clamp(low * .26)); col = col * (.42 + .58 * ss(.12, .85, ao))[..., None]
    return dict(col=col, rough=clamp(.80 + .08 * (n1 - .5) - .08 * cr + .06 * (n3 - .5), .4, 1), metal=0 * n1, h=.0015 * fold + .0006 * (n2 - .5) + .00022 * w + .00012 * n3)
def satin(c, m, tint=C3(.030, .024, .115)): P, ao = c['P'], c['ao']; n1 = m.fbm(P * [1, 2., 1], 13, 4, 6); f = 1 - abs(m.fbm(P * [1, 2.2, 1], 16, 3, 9) * 2 - 1); return dict(col=tint * (.50 + .75 * n1 + .25 * f)[..., None] * (.45 + .55 * ss(.1, .8, ao))[..., None], rough=.42 + .16 * (n1 - .5), metal=0 * n1, h=.0012 * ss(.5, .95, f))
def silver(c, m, tint=MOON, rough=.24, worn=(.92, .93, .96)):
    """은: 손이 닿는 곳만 밝고 구석은 검게 변했다"""
    P, d, ao = c['P'], c['d'], c['ao']; n1 = m.fbm(P, 26, 4, 3); n2 = m.fbm(P, 120, 3, 7); s = m.scratch(P, 40, 2); dk = clamp((.66 - ao) * 1.8 + .30 * ss(.50, .72, n1)); col = m.mix(tint * (.78 + .34 * n1)[..., None], C3(.060, .056, .064), clamp(dk * .9)); e = ss(.0028, .0, d) * (abs(d - .01) > 1e-5); col = m.mix(col, C3(*worn), e * .5)
    return dict(col=col, rough=rough + .20 * (n1 - .5) + .10 * (n2 - .5) - .05 * s + .32 * clamp(dk), metal=1 - .30 * clamp(dk), h=.00016 * (n2 - .5) - .00005 * s)
def face_(c, m):
    """공용 살갗 붓에서 주근깨만 끄고, 속눈썹 자리와 잠 못 잔 눈 밑을 더한다. 눈 높이를 애셔 자리로 옮기는 것은 build.py 와 같다"""
    b = finish.b; e0 = b.eye; dv = [0, .6394, .1219] - e0 * [0, 1, 1]; t = {**c, 'P': c['P'] + dv}; b.eye = e = e0 + dv; X = t['P'].copy(); X[..., 0] = abs(X[..., 0]); r = np.linalg.norm(X - e, axis=-1); t['lid'] = ss(.0182, .0164, r); t['scalp'] = 0 * r; old = m.noise; m.noise = lambda P, f=1., seed=0, *a: old(P, f, seed, *a) * ((f, seed) != (260, 11))
    try: q = m.skin(t, b, HAIR, **SKIN)
    finally: m.noise = old; b.eye = e0
    y = X[..., 1] - e[1]; fr = ss(.0, .004, X[..., 2] - e[2]); up = ss(.0212, .0188, r) * ss(.0015, .0055, y) * fr; dn = ss(.0205, .0185, r) * ss(-.0015, -.006, y) * fr; bag = np.exp(-((y + .0165) / .0055) ** 2 - ((X[..., 0] - e[0] + .003) / .014) ** 2) * fr
    q['col'] = m.mix(m.mix(q['col'], q['col'] * C3(.74, .66, .78), clamp(.60 * bag + .55 * dn)), C3(.020, .015, .018), clamp(.86 * up)); q['h'] = q['h'] * .5; return q
def brass(c, m, rough=.27):
    """놋쇠: 손때로 반들거리고 구석에는 검은 때와 푸른 녹"""
    P, ao = c['P'], c['ao']; q = silver(c, m, BRASS, rough, C3(.80, .60, .32)); v = ss(.50, .72, m.fbm(P, 40, 4, 27)) * ss(.98, .55, ao); q['col'] = m.mix(q['col'], C3(.060, .125, .095), v * .60); q['rough'] = q['rough'] + .25 * v; q['metal'] = q['metal'] * (1 - .55 * v); return q
def graded(q, m, t, on=1., deep=.0006):
    """새긴 눈금: t 는 눈금 단위로 잰 길이. 다섯째마다 굵다"""
    k = np.round(t); big = np.mod(k, 5) < .5; e = ss(.27, .13, abs(t - k)) * np.where(big, 1., .72) * on; q['col'] = m.mix(q['col'], C3(.018, .014, .012), clamp(e * .92)); q['h'] = q['h'] - deep * e; q['rough'] = q['rough'] + .3 * e; q['metal'] = q['metal'] * (1 - .8 * e); return q, big
def material(mt, c, m):
    import bosskit as K
    P, d, ao = c['P'], c['d'], c['ao']; z = 0 * d; n0 = m.fbm(P, 30, 3, 14)
    def both(q, s):
        i = c['inn'] > .5
        for k in q: q[k] = np.where(i[..., None] if q[k].ndim == 2 else i, s[k], q[k])
        return q
    if mt == 'skin': return face_(c, m)
    if mt == 'navy':                                                                             # 겉은 모직, 안감은 은실로 별을 뜬 새틴
        q = satin(c, m); s = np.maximum(stars(c['su'], c['sv'], .052, 3, .0034, .0085, .62), .75 * stars(c['su'] + .31, c['sv'] + .17, .030, 8, .0026, .0040, .40)); q['col'] = m.mix(q['col'], C3(.46, .49, .62), clamp(s)); q['emi'] = C3(.070, .068, .125) * s[..., None]; n = navy(c, m); n['emi'] = np.zeros(P.shape); return both(n, q)
    if mt == 'shirt': return K.cloth(c, C3(.400, .388, .365), rough=.86, amp=.35, thread=.35, hem=False)
    if mt == 'vest': q = m.cloth(c, (.046, .046, .053), .0030, .84, .00016, dust=0., hem=False); st = m.g(np.mod(P[..., 0] / .0165 + .5, 1) - .5, 0, .045); q['col'] = m.mix(q['col'], C3(.150, .150, .165), st * .55); return q
    if mt == 'tie': return satin(c, m, C3(.012, .012, .016))
    if mt == 'band': q = satin(c, m, C3(.030, .024, .046)); q['rough'] = q['rough'] + .2; return q
    if mt == 'apron': q = m.cloth(c, (.046, .046, .053), .0030, .84, .00016, dust=0., hem=False); st = m.g(np.mod(P[..., 0] / .0165 + .5, 1) - .5, 0, .045); q['col'] = m.mix(q['col'], C3(.150, .150, .165), st * .55); s = satin(c, m); return both(q, {k: s[k] for k in q})
    if mt == 'hide': q = m.leather({**c, 'd': np.where(abs(d - .01) < 1e-6, .05, d)}, (.105, .064, .040), .46, st=False); return q
    if mt == 'silver': return silver(c, m)
    if mt == 'brass': return brass(c, m)
    if mt in ('scale', 'scales'): return graded(brass(c, m) if mt == 'scale' else silver(c, m), m, c['sv'] / .0046)[0]
    if mt == 'knurl':                                                                            # 도드라진 테에만 미끄럼을 막는 톱니
        q = brass(c, m); w = m.fbm(c['P'], 30, 2, 3); t = .5 + .5 * sin(c['u'] * 2 * pi * 30); k = ss(.55, .80, ao) * .8 + .2; q['h'] = q['h'] + .0007 * t * k; q['col'] = q['col'] * (.62 + .38 * t)[..., None]; return q
    if mt == 'limb': q, big = graded(brass(c, m, .24), m, c['u'] * 72, ss(.40, .46, c['v']) * ss(.80, .74, c['v'])); return q
    if mt == 'plate':                                                                            # 새긴 고도선과 방위선
        x, y = c['px'], c['py']; r = np.hypot(x, y); q = brass(c, m, .34); q['col'] = q['col'] * .55; ln = np.max([m.g(r, a, .016) for a in (.40, .66, .93)] + [m.g(np.hypot(x, y - .92 * a) - .95 * a, 0, .014) for a in (.22, .36, .52, .70)], 0); ln = np.maximum(ln, np.maximum(m.g(x, 0, .012), m.g(y, 0, .012))); q['col'] = m.mix(q['col'], C3(.012, .010, .009), clamp(ln * .85)); q['h'] = q['h'] - .0004 * ln; return q
    if mt in ('star', 'starb'): q = silver(c, m, C3(.72, .75, .84), .20); k = (.060 + .34 * c['v'] ** 1.2) * (1 if mt == 'star' else 1.9); q['metal'] = q['metal'] * .75; q['emi'] = C3(.52, .55, .95) * k[..., None]; return q
    if mt == 'link':                                                                             # 꼰 은선
        t = .5 + .5 * sin((c['sv'] / .0052 + c['u']) * 2 * pi); q = silver(c, m, C3(.66, .69, .78), .26); q['col'] = q['col'] * (.55 + .5 * t)[..., None]; q['h'] = q['h'] + .0005 * t; q['metal'] = q['metal'] * .6; q['emi'] = C3(.026, .028, .052) * (.55 + .5 * t)[..., None]; return q
    if mt == 'paper':                                                                            # 말아 둔 성도: 누런 종이, 말린 끝의 겹, 비쳐 나온 먹선
        n = m.fbm(P, 40, 4, 3); st = ss(.52, .74, m.fbm(P, 24, 3, 8)); u, v = c['u'], c['v']; col = C3(.560, .470, .300) * (.70 + .42 * n)[..., None]; col = m.mix(col, C3(.250, .165, .085), st * .45); w = u + .012 * sin(v * 9); e = ss(.006, .0, abs(w - .30)); col = m.mix(col, C3(.060, .040, .025), e * .9); side = ss(.36, .40, v) * ss(.64, .60, v); ink = np.maximum(ss(.55, .85, stars(u * .078, v * .12, .016, 5, .0012, .0026, .7)), m.g(np.mod(u * 6 + v * 2, 1) - .5, 0, .03) * .6) * side; col = m.mix(col, C3(.045, .055, .120), clamp(ink * .8))
        return dict(col=col * (.45 + .55 * ao)[..., None], rough=.90 + z, metal=z, h=.0006 * n - .0012 * e)
    if mt == 'dial':                                                                             # 아홉 시 정각에 멈춘 바늘
        x, y = c['px'], c['py']; r = np.hypot(x, y); t = np.arctan2(x, y); tk = (abs(np.mod(t / (2 * pi) * 12 + .5, 1) - .5) < .075) * ss(.66, .70, r) * ss(.92, .88, r); tk = np.maximum(tk, (abs(np.mod(t / (2 * pi) * 60 + .5, 1) - .5) < .16) * ss(.84, .87, r) * ss(.95, .92, r)); tk = np.maximum(tk, (abs(np.mod(t / (2 * pi) * 4 + .5, 1) - .5) < .045) * ss(.50, .54, r) * ss(.92, .88, r)); hand = np.maximum(ss(.075, .050, K.stroke(x, y, [(.12, 0), (-.50, 0)])), ss(.050, .030, K.stroke(x, y, [(0, -.16), (0, .80)]))); tk = np.maximum(tk, np.maximum(hand, ss(.12, .10, r))); ck = ss(.022, .010, K.stroke(x, y, [(.95, .25), (.30, .10), (-.12, .42), (-.30, .95)], [(.30, .10), (.42, -.88)]))
        return dict(col=m.mix(m.mix(C3(.62, .59, .52) * (.85 + .3 * n0)[..., None], C3(.018, .017, .022), tk), C3(.16, .15, .14), ck), rough=.14 + .1 * n0, metal=z, h=-.0004 * ck)
    if mt in ('lens', 'lens2'):
        x, y = c['px'], c['py']; r = np.hypot(x, y); hi = ss(.30, .06, np.hypot(x + .36, y - .40)); rg = m.g(r, .62, .030) + m.g(r, .86, .045); gl = mt == 'lens'; e = (.20 + .52 * ss(1., .15, r) + .32 * rg) if gl else .035 * rg; return dict(col=m.mix(C3(.050, .042, .105) + 0 * P, C3(.55, .55, .70), hi * .8), rough=.06 + z, metal=z, h=z, emi=LILAC * e[..., None] + C3(.5, .5, .7) * (hi * (.35 if gl else .10))[..., None])
    if mt in ('glow', 'glowa', 'glowd'): T_ = {'glow': C3(.42, .44, 1.), 'glowa': AMBER * C3(1, .85, .6), 'glowd': C3(.30, .31, .62)}[mt]; return dict(col=T_ * .3 + 0 * P, rough=.10 + z, metal=z, h=z, emi=T_ * (.50 + .55 * c['v'])[..., None])
    if mt in ('hairmass', 'hairwhite'):
        x, y = c['su'], c['sv']; k = .5 * noise(np.stack([x * 520, y * 9, 0 * x], -1), 1, 2) + .3 * noise(np.stack([x * 1300, y * 20, 0 * x], -1), 1, 3) + .2 * noise(np.stack([x * 230, y * 5, 0 * x], -1), 1, 4); v = c['v']; g_ = ss(.36, .70, k); w = ss(.35, .39, v)[..., None] * (mt == 'hairwhite'); base = m.mix(C3(.0185, .0185, .0225) + 0 * P, C3(.56, .56, .58), w[..., 0])      # 흰 가닥은 이마띠 밑에서부터 희다. 정수리부터 희면 은띠와 겹쳐 십자가로 읽힌다
        return dict(col=base * (lerp(.30, .34, w) + lerp(1.45, .80, w) * g_[..., None]) * (.55 + .45 * ss(.0, .30, v))[..., None], rough=.42 - .14 * g_, metal=z, h=.0010 * g_)
    up = {**c, 'P': P + [0, 2., 0]}                                                              # 흙먼지가 묻지 않게 높이를 올려 계산한다
    if mt == 'boot': return m.leather(up, (.036, .029, .027), .36, st=False, grain=.6)
    if mt == 'rubber': q = m.rubber(up); q['h'] = q['h'] * .4; q['col'] = q['col'] * .7; return q
    if mt == 'glove': return kid(c, m)
    if mt == 'suit':                                                                             # 속옷 한 벌에 셔츠 소매, 긴 가죽 장갑, 바지를 나눠 칠한다
        q = K.cloth(c, C3(.044, .043, .050), rough=.88, amp=.5, thread=.5, hem=False, wear=.5); s = K.cloth(c, C3(.400, .388, .365), rough=.86, amp=.7, thread=.35, hem=False); s['col'] = s['col'] * (.80 + .20 * ss(.3, .7, m.fbm(P * [1, 1, 1], 26, 3, 7)))[..., None]; gl = kid(c, m); X = P.copy(); X[..., 0] = abs(X[..., 0]); b = BB['elL']; y = ((X - b.p) @ b.R)[..., 1]; far = X[..., 0] > .22; kg = ss(-.050, -.053, y) * far; ks = ss(-.02, .02, P[..., 1]) * (1 - kg)
        for n in ('col', 'rough', 'h'): f = (lambda A, B_, w: m.mix(A, B_, w)) if n == 'col' else lerp; q[n] = f(f(q[n], s[n], ks), gl[n], kg)
        return q
    raise ValueError(mt)
def kid(c, m):
    """긴 가죽 장갑: 무광의 부드러운 염소 가죽. 손목과 팔꿈치에 당긴 주름"""
    P = c['P']; X = P.copy(); X[..., 0] = abs(X[..., 0]); n1 = m.fbm(P, 22, 3, 2); w = 0 * n1
    for J, r in (('elL', .075), ('wrL', .050)): b = BB[J]; q = (X - b.p) @ b.R; w = w + np.exp(-(q[..., 1] / r) ** 2) * (.5 + .5 * sin(q[..., 1] / .0125 * 2 * pi + 3.0 * sin(np.arctan2(q[..., 0], q[..., 2]) * 2 + 1) + 14 * (n1 - .5))) ** 3 * ss(.38, .60, m.fbm(P, 34, 2, 9))
    q = m.leather({**c, 'd': np.full(P.shape[:-1], .05)}, tuple(GLOVE), .56, st=False, grain=.7); q['col'] = q['col'] * (.85 + .6 * w)[..., None]; q['h'] = q['h'] + .0009 * w; return q
def finish(out, c, pid, parts, m):
    """부품 고유의 그림: 등의 성도 바탕, 외투의 이음매, 앞자락과 말이띠의 박음질"""
    for k in c: c[k] = np.nan_to_num(c[k])
    name = np.array([p.name for p in parts]); P, u, v, d = c['P'], c['u'], c['v'], c['d']; sel = lambda *pre: np.isin(pid, [i for i, n in enumerate(name) if n in pre]); of = lambda *q: sel(*q).astype(float); su, sv, L, H = (c[k] for k in ('su', 'sv', 'L', 'H')); x, y = P[..., 0], P[..., 1]; n = m.fbm(P, 45, 3, 2)
    # ── 외투: 등 가운데 솔기, 옆 솔기, 자락 단의 두 줄 박음질과 덧댄 테이프
    TH = (.046, .052, .088); k = of('coat', 'coatr') * (c['N'][..., 2] < -.2); m.seam(out, c, k, x, y, .0062, TH, .011); m.seam(out, c, k, y - (.402 - .9 * x ** 2), x, .0050, TH, .011)
    k = of('coat', 'coatr', 'coatsleeve'); X = P.copy(); X[..., 0] = abs(x); r = (X - BB['shL'].p) @ BB['shL'].R; m.seam(out, c, k * (X[..., 0] > .15), r[..., 1] + .040, np.arctan2(r[..., 0], r[..., 2]) * .06, .0050, TH, .011)
    k = of('skirt_t0', 'skirt_t1', 'skirt_t2', 'skirt_t3', 'lapel', 'collar', 'cuff'); m.seam(out, c, k, d - .0145, m.along(c), .0040, TH, .011); out['rough'] = out['rough'] - .06 * k * ss(.0145, .012, d)
    k = sel('skirt_t0', 'skirt_t1', 'skirt_t2', 'skirt_t3', 'collar', 'lapel') & (c['inn'] < .5); e = ss(.0060, .0005, d + (n - .5) * .006) * k; out['col'] = m.mix(out['col'], C3(.135, .138, .150), clamp(e * .55))
    k = of('skirt_t2', 'skirt_t3') * (c['inn'] < .5); X_, Y_ = (u - .66) * L, (v - .20) * H; pk = np.maximum(abs(X_) - .066, abs(Y_ + .16 * X_) - .026); m.seam(out, c, k, pk + .006, X_ + Y_, .0, TH); i = ss(.0012, -.0012, pk) * k; out['h'] += .0030 * i; out['col'] = m.mix(out['col'], out['col'] * .25, clamp(.9 * m.g(pk, .0020, .0022) * k)); out['col'] = m.mix(out['col'], out['col'] * 1.35 + .004, clamp(.8 * m.g(pk, -.0012, .0014) * k))
    # ── 성도 바탕: 은실로 뜬 눈금 원과 극을 도는 별 자국, 별마다 번지는 빛, 선이 눌러 생긴 골
    sk_ = sel('skirt_t0', 'skirt_t1'); k = (sel('coat', 'coatr') & (c['N'][..., 2] < -.12)) | (sk_ & (c['inn'] < .5)); idx = np.nonzero(k); s_ = sk_[idx]; X, Y = np.where(sk_, ARC(x, y, P[..., 2]), x)[idx], y[idx]; Q = P[idx]; halo = np.zeros((len(X), 3)); pull = np.zeros(len(X)); chart = pull.copy()
    D = np.hypot(X, Y - .256); A = np.arctan2(X, Y - .256); g = lambda v, w: np.exp(-(v / w) ** 2); tk = ss(.17, .10, abs(np.mod(A * 180 / pi / 5 + .5, 1) - .5)) * ss(.1530, .1545, D) * ss(.1665, .1650, D); chart = np.max([g(D - .083, .0012), g(D - .152, .0014), .9 * g(D - .168, .0012), .8 * tk, .45 * g(np.mod(A + .26, pi / 3) - pi / 6, .0012 / np.maximum(D, .03)) * (D < .152) * (D > .083)], 0) * ~s_
    r_ = np.random.default_rng(11); D = np.hypot(X, Y - .07); A = np.arctan2(X, .07 - Y)
    for q in np.linspace(.20, .77, 15) + r_.uniform(-.012, .012, 15):
        for sd in (1, -1): a0 = r_.uniform(.10, .42); a1 = a0 + r_.uniform(.22, .55); chart = np.maximum(chart, r_.uniform(.35, .95) * g(D - q, .0015) * ss(a0, a0 + .10, A * sd) * ss(a1, a1 - .015, A * sd) * s_)
    chart = chart * (.55 + .45 * sin((X + Y) / .0042 * 2 * pi)) * ss(.30, .50, m.fbm(Q, 26, 3, 71))
    for i, j in LINKS: a, b_ = np.array(NODES[i][:2]), np.array(NODES[j][:2]); e = b_ - a; Lg = np.hypot(*e); e = e / Lg; s = clamp((X - a[0]) * e[0] + (Y - a[1]) * e[1], 0, Lg); q = np.hypot(X - a[0] - s * e[0], Y - a[1] - s * e[1]); pull = np.maximum(pull, g(q, .0075)); halo += LILAC * (.011 * g(q, .0085))[:, None]
    for px, py, z, tier, am in NODES:
        D = np.hypot(X - px, Y - py); dx, dy = abs(X - px), abs(Y - py); T_ = AMBER if am else C3(.42, .44, 1.); ray = np.maximum(np.exp(-dy / .0022) * np.exp(-dx / (z * .75)), np.exp(-dx / .0022) * np.exp(-dy / (z * .75))); halo += T_ * ((.05, .11, .25)[tier] * g(D, z * .72) + (0, .008, .022)[tier] * g(D, z * 1.6) + (0, .10, .26)[tier] * ray)[:, None]; pull = np.maximum(pull, g(D, z * .55))
    small = stars(X, Y, .034, 21, .0014, .0030, .42) * (1 - ss(.2, .8, pull)); G = lambda key, val: out[key].__setitem__(idx, val); cs = clamp(.42 * chart + .7 * small)
    G('h', out['h'][idx] - .0016 * pull + .0008 * cs); G('col', m.mix(out['col'][idx] * (1 - .35 * pull)[..., None], C3(.42, .45, .56), cs)); G('metal', lerp(out['metal'][idx], .25, cs)); G('rough', lerp(out['rough'][idx], .42, cs)); G('emi', out['emi'][idx] + halo + C3(.022, .023, .040) * chart[..., None] * .5 + C3(.075, .078, .130) * small[..., None])
    # ── 조끼 앞자락: 가운데 여밈과 단
    TL = (.30, .235, .165); k = of('apron') * (c['inn'] < .5); m.seam(out, c, k, d - .0095, m.along(c), .0036, (.11, .11, .13)); m.seam(out, c, k * (v < .72), (u - .5) * L + .017, sv, .0036, (.11, .11, .13)); out['h'] += .0014 * k * ss(-.0185, -.0165, (u - .5) * L) * (v < .72)
    # ── 가죽 띠: 가장자리 박음질과 닳은 모서리
    k = of('roll', 'rack'); st = m.stitch(m.along(c), d, .0060, .0080, .0011) * k; out['col'] = m.mix(out['col'], C3(*TL), clamp(st * .85)); out['h'] += .0008 * st - .0008 * m.g(d, .0060, .0020) * k; k = sel('belt', 'rollloop', 'rollstrap0', 'rollstrap1', 'bstrap0', 'bstrap1', 'bstrap2', 'lash0', 'lash1', 'lash2', 'lash3') & (c['q1'] > .002); e_ = c['hw'] - abs(c['q0']); st = m.stitch(sv, e_, .0040, .0078, .0010) * k; out['col'] = m.mix(out['col'], C3(*TL), clamp(st * .85)); out['h'] += .0008 * st; w = ss(.0030, .0, e_ + (n - .5) * .003) * k; out['col'] = m.mix(out['col'], C3(.24, .155, .10), clamp(w * .5))
    # ── 조끼: 앞단과 옆 주름선, 셔츠 깃 박음질
    k = of('vest'); X_ = (u - .5) * L; m.seam(out, c, k, X_ + .013, sv, 0); m.seam(out, c, k, abs(X_) - .062, sv, .0035, (.10, .10, .115), .008); k = of('neck'); m.seam(out, c, k, H - sv - .006, su, 0)
    # ── 장화: 뒤축 솔기와 목
    k = of('boot'); GT = (.16, .13, .11); m.seam(out, c, k, (v - .90) * H, su, .0046, GT, .0085); m.seam(out, c, k * (v < .9), np.minimum(su, L - su), sv, .0046, GT, .0085); k = of('vamp'); e_ = np.minimum(su, L - su); m.seam(out, c, k, e_ - .0085, sv, 0); m.seam(out, c, k * ss(.02, .03, e_), sv - .110, su, .0042, GT, .0085)
    m.gloved(out, c, of('glove'), BB, (.23, .16, .105), (.078, .046, .030))
    # 머리 가닥은 같은 그림을 나눠 쓰므로 차폐 대신 뿌리 쪽 그늘을 준다
    k = np.isin(pid, [i for i, q in enumerate(name) if q.startswith('lock')]); c['ao'][k] = (.45 + .55 * ss(.05, .45, v))[k]
    k = np.isin(pid, [i for i, q in enumerate(name) if q.startswith(('star', 'link', 'strand', 'len'))]); c['ao'][k] = np.maximum(c['ao'][k], .75)
