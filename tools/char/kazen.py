"""카젠(KAZEN): 전격 코일을 쓰는 가장 빠른 질주자. 신축 원단과 탄소섬유 수트, 근육 결을 따라 갈라진 흰 세라믹 장갑, 그 틈을 흐르는 라임 발광관"""
import numpy as np
from kit import *
import mh
W = .95; TAILS = []; BN = {}                              # BN: build 가 받은 뼈. 재질 계산이 쓴다
rgb = lambda *a: np.array(a, float)
LIME = rgb(.58, 1., .027); WHITE = rgb(.79, .81, .78); BLACK = rgb(.0105, .0115, .0150); GREY = rgb(.030, .034, .045)

def spec():
    """단거리 선수: 군살 없는 몸통, 발달한 허벅지와 종아리. 얼굴은 투구에 가리므로 귀와 코를 줄여 투구를 바짝 붙인다"""
    s = mh.macro(sex=1, muscle=.80, weight=.30, race=(.35, .65, 0), ideal=1)
    s.update({'torso/torso-vshape-incr': .12, 'torso/torso-scale-horiz-decr': .25, 'torso/torso-muscle-pectoral-incr': .20, 'stomach/stomach-tone-incr': .5, 'torso/measure-waist-circ-decr': .25,
              'buttocks/buttocks-volume-incr': .25, 'legs/measure-thigh-circ-incr': .22, 'legs/measure-calf-circ-incr': .25, 'legs/measure-knee-circ-decr': .2, 'feet/measure-ankle-circ-decr': .15,
              'head/head-oval': .3, 'head/head-fat-decr': .4, 'head/head-scale-horiz-decr': .2, 'chin/chin-width-decr': .2, 'chin/chin-prominent-decr': .2,
              'nose/nose-width2-decr': .3, 'nose/nose-scale-depth-decr': .8, 'eyebrows/eyebrows-angle-down': .3})
    for k, v in (('legs/*-upperleg-muscle-incr', .55), ('legs/*-lowerleg-muscle-incr', .60), ('eyes/*-eye-corner2-up', .35), ('hands/*-hand-scale-incr', .08), ('ears/*-ear-scale-decr', 1.), ('ears/*-ear-wing-decr', 1.)): s.update(mh.lr(k, v))
    return s

# ───────────────────────── 모양 도우미 ─────────────────────────
def fix(p, c=None):
    """겉이 바깥을 보게 한다. c 가 없으면 줄(고리)마다의 가운데를 기준으로. 게임은 뒷면을 그리지 않으므로 틀리면 사라진다"""
    if c is None:
        v = np.round(p.A['v'], 6); _, i = np.unique(v, return_inverse=True); n = np.bincount(i); c = np.stack([np.bincount(i, p.V[:, k]) / n for k in range(3)], 1)[i]
    if np.sum((p.V - c) * p.N) < 0: p.N = -p.N
    t = np.cross(p.V[p.F[:, 1]] - p.V[p.F[:, 0]], p.V[p.F[:, 2]] - p.V[p.F[:, 0]])
    if np.sum(t * p.N[p.F[:, 0]]) < 0: p.F = p.F[:, ::-1]
    return p
def loft(name, f, nu, vs, mat, W_, mod, dens=1., c=None): return fix(sheet(name, f, np.linspace(0, 1, nu), vs, mat, W_, mod, back=False, hem=(0, 0, 0, 0), dens=dens)[0], c)
def fin(name, root, tip, n, th, mat, W_, mod, nu=17, nv=7, thin=.30, dens=1., bend=0.):
    """날: 뿌리 곡선에서 끝 곡선으로 뻗는 유선형 단면. root, tip: 앞날 0 → 뒷날 1. u 는 단면을 한 바퀴 돈다"""
    n = unit(np.asarray(n, float)); bd = bend if callable(bend) else lambda c: np.zeros(3) + bend      # bend: 가운데를 이쪽으로 휜다. 앞날과 뒷날을 다르게 휘려면 함수
    def f(u, v):
        c = .5 - .5 * cos(2 * pi * u); h = th * lerp(1, thin, v) * np.sqrt(clamp(1 - v ** 8)) * sin(pi * clamp(c) ** .72) ** .8; R_, T_ = root(c), tip(c)
        return R_ + (T_ - R_) * v[..., None] + (4 * v * (1 - v))[..., None] * bd(c) + (np.sign(sin(2 * pi * u)) * h)[..., None] * n
    return loft(name, f, nu, np.linspace(0, 1, nv), mat, W_, mod, dens)
def tube(name, path, up, w, h, mat, W_, mod, n=24, k=9, taper=.0, dens=1.):
    """양 끝이 둥글게 닫힌 관. path, up: t(0~1) 의 함수. 단면은 폭 w 높이 h 의 타원"""
    q = path(np.linspace(0, 1, 60)); L = np.linalg.norm(np.diff(q, axis=0), axis=1).sum(); e = min(h / L * 1.2, .2)
    def f(u, v):
        p = path(v); d = unit(path(clamp(v + .004)) - path(clamp(v - .004))); U = up(v); U = unit(U - np.sum(U * d, -1, keepdims=True) * d); S = np.cross(d, U)
        s = np.sqrt(clamp(1 - (1 - clamp(np.minimum(v, 1 - v) / e)) ** 2)) * (1 - taper * abs(2 * v - 1) ** 3); a = 2 * pi * u; return p + S * (cos(a) * w / 2 * s)[..., None] + U * (sin(a) * h / 2 * s)[..., None]
    return loft(name, f, k, np.r_[.0004, e * .3, np.linspace(e, 1 - e, n), 1 - e * .3, .9996], mat, W_, mod, dens)
def on(surf, pts, off):
    """표면 위의 매끈한 길: pts (a, y) 를 지나고 off 만큼 뜬다. (길, 위 방향) 을 돌려준다"""
    c = np.array([(*q, 0) for q in pts], float); g = lambda t: spline(c, t); lift = off if callable(off) else lambda t: 0 * t + off
    return (lambda t: surf(g(t)[..., 0], g(t)[..., 1], lift(t))), (lambda t: surf(g(t)[..., 0], g(t)[..., 1], lift(t) + .02) - surf(g(t)[..., 0], g(t)[..., 1], lift(t)))
def frame(surf, a, y, off=0):
    a, y = np.array(float(a)), np.array(float(y)); o = surf(a, y, off); n = unit(surf(a, y, off + .02) - o); s = unit(np.cross([0, 1., 0], n)); return o, np.stack([s, n, np.cross(s, n)], 1)
def patch(dome, e0, e1, e2):
    """극점 없는 네모 좌표: 방향 e0 을 가운데로 p 는 e1, q 는 e2 쪽"""
    e0, e1, e2 = (unit(np.array(e, float)) for e in (e0, e1, e2))
    def f(p, q, o=0):
        p, q, o = np.broadcast_arrays(np.asarray(p, float), np.asarray(q, float), np.asarray(o, float)); d = unit(e0 + p[..., None] * e1 + q[..., None] * e2) @ dome.B
        return dome(np.arctan2(d[..., 0], -d[..., 2]), np.arccos(clamp(d[..., 1], -1, 1)), o)
    return f
smax = lambda a, b, k: k * np.logaddexp(a / k, b / k)

def helmet(b):
    """투구 바탕 곡면: 머리에서 잰 거리 + 여유와 뒤로 흐르는 물방울 모양 가운데 큰 쪽. f(a, t, o): a 0=앞 +=왼쪽, t 0=정수리"""
    c0 = np.array([0, .645, .030]); D = Dome(b.sub('head', 'neck', thr=.4), c0, (0, 1, 0), (0, 0, 1), .3, 2.75, 80, 120, smooth=(2, 1.5))
    a, t = np.meshgrid(np.arange(D.na) / D.na * 2 * pi, np.linspace(0, D.t1, D.nt)); d = D.dir(a, t); hd = D.r.copy()
    ax = np.stack([0 * a + .096, np.where(d[..., 1] > 0, .128, .150), np.where(d[..., 2] > 0, .140, .122)], -1); e = 1 / np.sqrt(((d / ax) ** 2).sum(-1))
    ang = np.arccos(clamp(d @ unit(rgb(0, .22, -1)), -1, 1)); e = e + .040 * np.exp(-(ang / .55) ** 2) - .006 * np.exp(-((abs(d[..., 0]) - .62) / .2) ** 2) * (d[..., 2] > 0) * ss(0, .5, -d[..., 1])
    hd = np.where(t < 2.64, hd, 0); r = smax(hd + .0125, e, .004); D.r = np.maximum(blur(r, 1.6, 1.6), hd + .0065); D.r[0] = D.r[0].mean(); f = lambda a_, t_, o=0: D(-np.asarray(a_, float), t_, o); f.D = D; f.c0 = c0
    return f

# 투구 가장자리 곡선(모두 a 의 함수): 바이저 위와 아래, 투구 밑단
VQ = 1.30
v_top = lambda a: 1.35 - .34 * clamp(abs(a) / VQ) + .33 * clamp(abs(a) / VQ) ** 3
v_bot = lambda a: 1.81 - .355 * clamp(abs(a) / VQ, 0, 1.3) ** .95
rim = lambda a: 2.10 + .42 * ((1 + cos(a)) / 2) ** .6

def build(b):
    M, B = b.M, b.B; BN.update(B); P = []
    def add(*q): [P.extend(x if isinstance(x, list) else [x]) for x in q]
    def pair(*q):
        for x in q:
            for y in (x if isinstance(x, list) else [x]): P.extend([y, flip_x(y)])
    T, T2 = M['torso'], M['torso2']; bump = lambda u, v, c=.5, w=.06: np.exp(-((u - c) / w) ** 2)
    # ═════ 투구
    HS = helmet(b); HW = {'head': 1}; half = lambda u: u * pi; NK = Tube(b.sub('neck', 'head', 'chest', thr=.5), np.eye(3), np.zeros(3), .455, .60, .16, 30, 72, lambda y: (0 * y, 0 * y + .022), (3, 2))
    lip = np.zeros((len(b.V), 3))                                                     # 표정으로 턱이 벌어져도 투구를 뚫지 않는지 확인한다
    for race in ('caucasian', 'asian'): i, d = mh.target(f'expression/units/{race}/mouth-open'); lip[i] += d * .8 * .5 * b.H['s']
    k = np.unique(b.T); k = k[(b.V[k, 1] > .50) & (b.W[k][:, b.ix['head']] > .5)]
    for q in (b.V[k], b.V[k] + lip[k]):
        e = q - HS.c0; r = np.linalg.norm(e, axis=1); a = np.arctan2(e[:, 0], e[:, 2]); t = np.arccos(clamp(e[:, 1] / r, -1, 1)); m = t < rim(a); gap = np.linalg.norm(HS(a, t) - HS.c0, axis=1)[m] - r[m]; assert gap.min() > .003, f'머리가 투구를 뚫는다 {gap.min():.4f}'
    pair(loft('helm', lambda u, v: HS(half(u), lerp(.0, rim(half(u)), v), 0), 27, np.r_[.004, np.linspace(.07, .96, 16), 1], 'carbon', HW, 'mask', 1.25, HS.c0))
    neckin = lambda a: NK(a, .574 - .072 * ((1 + cos(a)) / 2) ** 2.5, .0068)             # 투구 안마개: 밑단에서 턱 밑을 따라 목싸개까지. 고개를 젖혀도 살이 보이지 않는다
    pair(loft('helmin', lambda u, v: lerp(HS(half(u), rim(half(u)), 0), neckin(half(u)), v[..., None]) - np.stack([0 * u, .009 * sin(pi * v), 0 * u], -1), 23, np.linspace(0, 1, 5), 'rubber', HW, 'mask', .6, HS.c0))
    qa = lambda u: abs(2 * u - 1); bow = lambda u: sin(pi * clamp(u))
    add(panel('visor', HS, -VQ, VQ, lambda u: v_bot((2 * u - 1) * VQ), lambda u: v_top((2 * u - 1) * VQ), .0030, .0055, .006, 30, 8, 'visor', HW, 'mask', dens=1.5, relief=lambda u, v, x, y: .0060 * sin(pi * clamp(v)) ** .8 * (1 - qa(u) ** 3) + .0022 * bump(u, v, .5, .03) * sin(pi * v)))
    V2 = VQ + .07; add(panel('vline', HS, -V2, V2, lambda u: v_bot((2 * u - 1) * V2) + .094 - .040 * qa(u), lambda u: v_bot((2 * u - 1) * V2) + .016, .0030, .0075, .004, 30, 3, 'lime', HW, 'mask', dens=1.3))
    A2 = 1.86; br_b = lambda a: v_top(a) - .018 - .50 * np.maximum(a - 1.0, 0) ** 1.3
    pair(panel('brow', HS, .034, A2, lambda u: br_b(lerp(.034, A2, u)), lambda u: .98 - .42 * u ** .75, .0045, .0070, .005, 17, 7, 'ceramic', HW, 'mask', dens=1.4, relief=lambda u, v, x, y: .0060 * np.exp(-((v - .34 - .20 * u) / .13) ** 2) * ss(0, .10, u) + .0040 * u - .0060 * ss(.86, 1, u)))
    pair(panel('rear', HS, 1.98, 3.00, lambda u: 1.12 + .44 * u ** 1.3, lambda u: .60 + .30 * u ** 1.4, .0040, .0065, .005, 11, 7, 'ceramic', HW, 'mask', dens=1.2, relief=lambda u, v, x, y: .0050 * np.exp(-((v - .45) / .16) ** 2) + .003 * (1 - u)))
    ch_t = lambda a: v_bot(a) + .112 - .02 * abs(a)
    add(panel('chin', HS, -.68, .68, lambda u: rim((2 * u - 1) * .40) - .050 - .16 * qa(u) ** 1.5, lambda u: ch_t((2 * u - 1) * .68), .0072, .0065, .005, 20, 9, 'ceramic', HW, 'mask', dens=1.4, warp=lambda a, t, u, v: (a * lerp(.50, 1., v ** .8), t), relief=lambda u, v, x, y: .0085 * np.exp(-((u - .5) / .060) ** 2) * (1 - .3 * v) + .0045 * np.exp(-((qa(u) - .62) / .15) ** 2) * bow(v) - .0030 * np.exp(-((qa(u) - .34) / .12) ** 2) * bow(v)))
    pair(panel('cheek', HS, .40, 1.74, lambda u: rim(lerp(.40, 1.74, u)) - .05 - .50 * u ** 1.7, lambda u: v_bot(lerp(.40, 1.74, u)) + .105 - .03 * u, .0025, .0055, .005, 14, 6, 'black', HW, 'mask', relief=lambda u, v, x, y: .0045 * np.exp(-((v - .5) / .22) ** 2) * ss(.2, .5, u) * ss(1, .8, u)))
    o, R_ = frame(HS, 1.66, 1.50, .001)
    pair(revolve('ear', [(.0290, -.002), (.0290, .005), (.0270, .0085), (.0215, .0095), (.0205, .0080), (.0160, .0080), (.0150, .0100), (.0090, .0115), (.0004, .0120)], o, R_, 'ceramic', HW, 'mask', 26), revolve('earl', [(.0207, .0078), (.0200, .0096), (.0168, .0096), (.0158, .0078)], o, R_, 'lime', HW, 'mask', 24))
    n_ = R_[:, 1]; q = o + n_ * .006; pair(fin('antenna', lambda c: q + np.outer(c.ravel(), rgb(-.004, -.012, -.052)).reshape(*c.shape, 3) + rgb(0, .008, .024), lambda c: q + rgb(.024, .160, -.138) + np.outer(c.ravel(), rgb(0, -.007, -.008)).reshape(*c.shape, 3), (1, .10, 0), .0052, 'ceramic', HW, 'mask', 17, 7, .28, bend=lambda c: c[..., None] * rgb(.003, -.010, .004)))
    def ridge(c, o=-.004): t_ = lerp(-.30, 1.36, c); return HS(np.where(t_ < 0, 0, pi), abs(t_), o)
    add(fin('crest', ridge, lambda c: ridge(lerp(.70, .84, c), .012) + (.86 + .14 * c)[..., None] * rgb(0, .058, -.080), (1, 0, 0), .0068, 'ceramic', HW, 'mask', 23, 7, .30, bend=lambda c: (1 - c)[..., None] * rgb(0, .009, .004) + c[..., None] * rgb(0, .010, .006)))
    # ═════ 목: 주름 고무 목싸개와 높은 칼라
    add(loft('neck', lambda u, v: NK(u * 2 * pi + pi, lerp(.462, .592, v), .0062 + .0016 * sin(v * 2 * pi * 6) + .0034 * (1 - ss(.35, .60, v))), 27, np.linspace(0, 1, 21), 'rubber', 'body', 'hood', .8))
    MT = M['mantle']
    def collar(u, v):
        a = lerp(.50, 2 * pi - .50, u); bk = .5 - .5 * cos(a); p = MT(-a, lerp(.40, .33, bk) + .02, .004); h = (.052 + .058 * bk ** 1.2) * (.55 + .45 * ss(0, .10, np.minimum(u, 1 - u)))
        q = np.stack([sin(a) * (.092 + .010 * v), 0 * a, -.004 + cos(a) * (.098 + .008 * v) - .010 * v * bk], -1); q[..., 1] = lerp(p[..., 1] - .004, 0 * a + .430 + h + .012, v); w = ss(0, .35, v)[..., None]; r = p * (1 - w) + q * w; r[..., 1] = q[..., 1]; return r
    lid = lambda a, v: lerp(np.array([0, .476, .022]), NK(a, .474 - ss(.6, 1, v) * lerp(.022, .009, ss(.2, .8, cos(a))), .002 + ss(.6, 1, v) * lerp(.013, .003, ss(.2, .8, cos(a)))), clamp(v / .7)[..., None])
    add(loft('necklid', lambda u, v: lid(u * 2 * pi + pi, v), 25, [.004, .4, .7, .85, 1], 'rubber', 'body', 'outfit', .4, (0, .30, .02)))                             # 1인칭에서는 투구와 목싸개가 숨으므로 목 자리를 막는다
    CW = {'chest': .8, 'neck': .2}
    add(sheet('collar', collar, np.linspace(0, 1, 41), np.r_[0, .12, .3, .5, .7, .88, .96, 1], 'black', CW, 'hood', .0055, back=True, hem=(1, 1, 0, 1)))
    pair(panel('gorget', lambda a, t, o: MT(-a, t, o), .05, pi - .05, lambda u: .70 + .14 * bow(u) ** 1.5 - .06 * u, .36, .0085, .0045, .004, 18, 5, 'carbon', 'body7', 'armor', gap=.012, relief=lambda u, v, x, y: .002 * np.exp(-((v - .12) / .08) ** 2) + .0065 * bow(u) ** 3 * (1 - v)))
    # ═════ 가슴: 탄소섬유 가슴판 위의 흰 V 장갑, 아래 모서리를 따라 흐르는 발광선
    CH = {'chest': 1}; pecr = lambda u, v, x, y: .0095 * sin(pi * clamp(v * 1.02)) * ss(0, .28, u) * (1 - .45 * u)
    pair(panel('pec', T2, .022, 1.26, lambda u: .232 + .054 * u ** 2, lambda u: .392 - .010 * u - .065 * u ** 3, .0095, .0050, .005, 13, 9, 'carbon', CH, relief=pecr))
    vb = lambda u: .236 + .116 * u ** .85; vh = lambda u: .032 + .022 * sin(pi * clamp(u * .9 + .1)) - .022 * u ** 3
    pair(panel('vplate', T2, .030, 1.10, vb, lambda u: vb(u) + vh(u), .0170, .0075, .005, 16, 6, 'ceramic', CH, dens=1.2, relief=lambda u, v, x, y: pecr(u, (vb(u) + v * vh(u) - .235) / .16, x, y) + .0045 * np.exp(-((v - .62) / .16) ** 2)))
    ln = lambda t: lerp(.026, 1.13, t); pth = lambda t: T2(ln(t), vb((ln(t) - .030) / 1.07 * (ln(t) > .03)) - .0085, .0190 + pecr(t, (vb(t) - .245) / .16, 0, 0)); pair(tube('vglow', pth, lambda t: T2(ln(t), vb(clamp(t)) - .0085, .06) - T2(ln(t), vb(clamp(t)) - .0085, .03), .0072, .0075, 'lime', CH, 'armor', 26, 9, .35))
    o, R_ = frame(T2, 0, .214, .0095)
    add(revolve('coreb', [(.0310, -.004), (.0310, .006), (.0285, .0100), (.0225, .0110), (.0215, .0070)], o, R_, 'ceramic', CH, 'armor', 6, sq=0), revolve('corec', [(.0222, .0050), (.0215, .0105), (.0185, .0125), (.0155, .0105), (.0150, .0060)], o, R_, 'coil', CH, 'armor', 24), revolve('corel', [(.0155, .0070), (.0130, .0100), (.0070, .0125), (.0004, .0130)], o, R_, 'lime', CH, 'armor', 18))
    # 배: 잘게 나뉜 검은 분절. 줄마다 척추 뼈를 섞어 숙일 때 겹치지 않는다
    for i, (y0, y1, w_) in enumerate(((.136, .182, {'spine': .70, 'chest': .30}), (.088, .132, {'spine': 1}), (.042, .084, {'spine': .55, 'pelvis': .45}))):
        pair(panel(f'abs{i}', T2, .018, .47 - .05 * i, lambda u, y0=y0: y0 + .012 * u, lambda u, y1=y1: y1 + .014 * u - .010 * u ** 4, .0085, .0060, .006, 7, 5, 'black', w_, 'armor', crown=.0050))
    # 옆구리: 앞톱니근 결을 따라 비스듬히 갈라진 세라믹 갈비
    for i in range(3):
        y = .205 - .044 * i; pair(panel(f'rib{i}', T2, .56 - .03 * i, 1.50 - .10 * i, lambda u, y=y: y + .070 * u ** 1.1, lambda u, y=y: y + .013 + .070 * u ** 1.1 + .017 * sin(pi * clamp(u * .85 + .1)), .0095 - .001 * i, .0065, .0045, 12, 4, 'ceramic', ({'chest': .85, 'spine': .15}, {'chest': .5, 'spine': .5}, {'chest': .15, 'spine': .85})[i], 'armor', relief=lambda u, v, x, z: .0025 * np.exp(-((v - .6) / .25) ** 2)))
    # ═════ 등: 어깨뼈 판, 넓은등근 판, 척추 마디, 추진기 둘, 등지느러미
    pair(panel('scap', T2, pi - .62, pi - 1.36, lambda u: .268 + .050 * u ** 1.3, lambda u: .392 - .008 * u - .050 * u ** 2.5, .0120, .0070, .005, 10, 8, 'ceramic', CH, 'armor', relief=lambda u, v, x, y: .0060 * sin(pi * clamp(v)) * sin(pi * clamp(u)) + .003 * np.exp(-((v - .35 - .3 * u) / .07) ** 2)))
    pair(panel('lat', T2, pi - .17, pi - 1.22, lambda u: .105 + .120 * u ** .9, lambda u: .245 + .045 * u, .0095, .0055, .005, 10, 7, 'carbon', {'chest': .75, 'spine': .25}, 'armor', relief=lambda u, v, x, y: .0050 * sin(pi * clamp(v)) * sin(pi * clamp(u))))
    pp, uu = on(T2, [(pi - lerp(.13, 1.25, x), .096 + .120 * x ** .9) for x in (0, .25, .5, .75, 1)], .0115); pair(tube('latglow', pp, uu, .0072, .0072, 'lime', {'chest': .75, 'spine': .25}, 'armor', 20, 8, .4))
    for i in range(5):
        y = .058 + i * .036; add(panel(f'vert{i}', T2, pi - .115 + .006 * i, pi + .115 - .006 * i, lambda u, y=y: y - .010 * (1 - qa(u)), lambda u, y=y: y + .030 - .010 * (1 - qa(u)), .0120, .0060, .004, 6, 3, 'ceramic', {'chest': 1} if y > .19 else {'spine': 1} if y > .09 else {'spine': .6, 'pelvis': .4}, 'armor', relief=lambda u, v, x, z: .006 * np.exp(-((u - .5) / .16) ** 2)))
    add(panel('yoke', T2, pi - .46, pi + .46, lambda u: .232 - .030 * (1 - qa(u)), lambda u: .405 - .010 * qa(u), .0100, .0070, .005, 14, 10, 'black', CH, 'armor', relief=lambda u, v, x, y: .010 * np.exp(-((u - .5) / .10) ** 2)))
    bz = lambda y: T2(np.array(pi), np.array(float(y)), np.array(.0))[2]
    pt = lambda t: np.stack([lerp(.052, .080, t), lerp(.402, .196, t), bz(.31) - .040 - .026 * t], -1); ax = unit(pt(np.array(1.)) - pt(np.array(0.))); sx = unit(np.cross(ax, [0, 0, 1.])); sz = np.cross(sx, ax)
    def pod(r, w=1.18):
        def f(u, v): a = 2 * pi * u; k = r(v); p = pt(v); e = 2.8; c, s = cos(a), sin(a); q = (abs(c) ** e + abs(s) ** e) ** (-1 / e); return p + (c * q * k * w)[..., None] * sx + (s * q * k)[..., None] * sz
        return f
    pr = lambda v: np.interp(v, [0, .012, .03], [.0170, .0205, .0225]) + .0100 * ss(.0, .34, v) - .0050 * ss(.40, .64, v)          # 위는 흡입구, 가운데가 부푼 엔진 덮개, 아래는 금속 노즐
    pair(loft('pod', pod(pr), 21, np.r_[0, .012, .03, .08, .16, .26, .38, .50, .58, .625, .632], 'ceramic', CH, 'armor', 1.2), loft('podn', pod(lambda v: np.interp(v, [.60, .64, .655, .70, .715, .75, .765, .80, .815, .90, .985, 1.0, 1.0001], [.0225, .0225, .0268, .0268, .0236, .0236, .0262, .0262, .0226, .0240, .0282, .0276, .0246]), 1.08), 21, np.array([.60, .64, .655, .70, .715, .75, .765, .80, .815, .86, .90, .945, .985, 1.0, 1.0001]), 'noz', CH, 'armor'))
    o, R_ = pt(np.array(0.)), np.stack([sx, -ax, np.cross(sx, -ax)], 1); pair(fix(revolve('podi', [(.0185, .001), (.0172, -.012), (.0120, -.014), (.0060, -.004), (.0004, .004)], o, R_, 'noz', CH, 'armor', 18), o - ax * -.05))
    ge = np.stack([sx, ax, sz], 1); pair(revolve('podg', [(.0256, .000), (.0230, -.010), (.0160, -.020), (.0004, -.022)], pt(np.array(1.)), ge, 'lime', CH, 'armor', 18)); fix(P[-2], pt(np.array(.8)) - ax * 9); P[-1] = flip_x(P[-2])
    pair(fin('podfin', lambda c: pt(lerp(.12, .60, c)) + sx * -.0 + unit(rgb(.75, .1, -.66)) * .022, lambda c: pt(lerp(.46, .72, c)) + unit(rgb(.75, .30, -.60)) * .098, unit(np.cross(ax, unit(rgb(.75, .1, -.66)))), .0042, 'ceramic', CH, 'armor', 15, 6, .35))
    dz = lambda y: rgb(0, y, bz(y)); add(fin('dorsal', lambda c: np.stack([0 * c, lerp(.400, .205, c), np.interp(lerp(.400, .205, c), [.2, .25, .3, .35, .4], [bz(y) for y in (.2, .25, .3, .35, .4)]) - .010], -1), lambda c: np.stack([0 * c, lerp(.345, .250, c), lerp(bz(.35) - .108, bz(.27) - .122, c)], -1), (1, 0, 0), .0058, 'ceramic', CH, 'armor', 17, 6, .32, bend=(0, .012, 0)))
    # ═════ 허리와 골반
    a = np.linspace(0, 2 * pi, 44, endpoint=False); y = .022 - .010 * cos(a); p = T2(a, y, .0070); PV = {'pelvis': 1}
    add(sweep('belt', p, rbar(.034, .0070, .35, 1), 'rubber', 'body7', 'outfit', up=T2(a, y, .03) - p, closed=True))
    add(panel('buckle', T2, -.30, .30, lambda u: -.016 + .024 * qa(u), lambda u: .036 - .010 * qa(u), .0125, .0065, .005, 12, 6, 'ceramic', PV, 'armor', relief=lambda u, v, x, y: .004 * np.exp(-((u - .5) / .10) ** 2)))
    pair(panel('hipp', T2, .92, 2.02, lambda u: .012 - .030 * u - .066 * bow(u ** 1.35) ** 1.2, lambda u: .042 - .014 * (1 - u) ** 2, .0120, .0065, .005, 13, 6, 'ceramic', {'pelvis': .7, 'hipUL': .3}, 'armor', relief=lambda u, v, x, y: .0050 * np.exp(-((v - .55 + .25 * u) / .13) ** 2) + .003 * u))
    for i, (a, w_, y0, y1, d_) in enumerate(((.60, .155, -.016, .050, .016), (pi - .58, .200, -.020, .052, .020))):               # 허리 도구함: 옆앞 하나, 뒤 하나
        pair(panel(f'wbox{i}', T2, a - w_, a + w_, y0, y1, .0100, .0060, .004, 8, 5, 'black', PV, 'armor', gap=.012, relief=lambda u, v, x, y, d_=d_: d_ * (ss(0, .16, u) * ss(1, .84, u) * ss(0, .18, v) * ss(1, .82, v)) ** .6))
        pair(panel(f'wlid{i}', T2, a - w_ * .86, a + w_ * .86, lambda u, y0=y0, y1=y1: lerp(y0, y1, .52) - .006 * (1 - qa(u)), y1 + .003, .0100 + d_ + .004, .0036, .003, 6, 3, 'ceramic', PV, 'armor', gap=.010))
    add(panel('wpack', T2, pi - .30, pi + .30, lambda u: -.010 - .012 * (1 - qa(u)), .046, .0110, .0060, .004, 10, 5, 'black', PV, 'armor', gap=.014, relief=lambda u, v, x, y: .015 * (ss(0, .14, u) * ss(1, .86, u) * ss(0, .18, v) * ss(1, .82, v)) ** .6))
    add(panel('cup', T2, -.36, .36, lambda u: -.128 + .085 * qa(u) ** 1.3, lambda u: -.022 + .018 * qa(u), .0075, .0050, .005, 12, 7, 'black', PV, 'armor', crown=.006))
    # ═════ 어깨: 뒤로 흐르는 세라믹 덮개와 탄소섬유 아랫단
    SH = patch(M['shoulder'], (.86, .50, 0), (0, 0, -1), (.50, -.86, 0))                 # p: 앞 → 뒤, q: 위 → 팔 아래
    pair(panel('cap', SH, -.98, 1.34, lambda u: .08 + .40 * bow(u) ** .9 - .30 * u ** 2, lambda u: -.40 - .44 * bow(u) ** .8 + .14 * u ** 3, .0165, .0080, .006, 16, 10, 'ceramic', {'shUL': .92, 'clL': .08}, 'armor', dens=1.2, crown=.014, relief=lambda u, v, x, y: .0065 * np.exp(-((v - .42 + .12 * u) / .12) ** 2) + .024 * ss(.50, 1, u) ** 1.4))
    pair(panel('cap2', SH, -.86, 1.04, lambda u: .42 + .52 * bow(u) ** .9 - .22 * u ** 2, lambda u: .02 + .28 * bow(u) - .14 * u ** 2, .0080, .0060, .005, 13, 6, 'carbon', {'shUL': 1}, 'armor', relief=lambda u, v, x, y: .003 * np.exp(-((v - .5) / .2) ** 2) + .004 * ss(.6, 1, u)))
    pp, uu = on(SH, [(-.84, .12), (-.45, .37), (.05, .50), (.52, .40), (.92, .18)], .0165); pair(tube('capl', pp, uu, .0065, .0065, 'lime', {'shUL': .96, 'clL': .04}, 'armor', 22, 9, .5))
    # ═════ 팔: 두 갈래 판 사이로 발광관이 흐르고 손목에 전격 코일이 감긴다
    U, F = M['uarm'], M['farm']; UW = {'shL': 1}; EW = {'elL': 1}
    pair(panel('bicf', U, .42, 1.34, lambda u: -.232 + .030 * (1 - u) ** 2, lambda u: -.128 - .030 * (1 - u) ** 1.5, .0060, .0055, .005, 8, 7, 'carbon', UW, 'arms', crown=.003))
    pair(panel('tric', U, 1.76, 2.92, lambda u: -.246 + .050 * u ** 2, lambda u: -.120 - .010 * u, .0065, .0065, .005, 10, 7, 'ceramic', UW, 'arms', crown=.004, relief=lambda u, v, x, y: .0040 * np.exp(-((u - .30 - .25 * v) / .10) ** 2)))
    ju = lambda t: np.where((t < .48)[..., None], U(1.55 + 0 * t, lerp(-.105, -.268, clamp(t / .48)), .0085), F(1.55 + .05 * sin(8 * t), lerp(-.012, -.176, clamp((t - .56) / .44)), .0095))
    ts = np.linspace(0, 1, 60); jp = blur(np.where(((ts > .48) & (ts < .56))[:, None], lerp(ju(np.array([.48])), ju(np.array([.56])), ((ts - .48) / .08)[:, None]), ju(ts)), 0, 1.6); oL = unit(np.cross(B['elL'].p - B['shL'].p, [0, 0, 1.])); oL = oL * np.sign(oL[0])
    pair(tube('armtube', lambda t: spline(jp, t), lambda t: np.broadcast_to(oL, (*np.shape(t), 3)), .0088, .0088, 'lime', 'body', 'arms', 34, 8))
    pair(panel('elbow', F, pi - 1.10, pi + 1.05, lambda u: -.060 + .040 * qa(u) ** 1.4, lambda u: .038 - .032 * qa(u) ** 1.6, .0065, .0065, .005, 10, 7, 'ceramic', {'elHL': 1}, 'arms', crown=.005, relief=lambda u, v, x, y: .004 * np.exp(-((u - .5) / .08) ** 2)))
    pair(panel('vamf', F, .10, 1.32, lambda u: -.186 + .012 * (1 - u), lambda u: -.040 - .050 * (1 - u) ** 1.6, .0080, .0065, .005, 10, 9, 'ceramic', EW, 'arms', dens=1.2, relief=lambda u, v, x, y: .0045 * np.exp(-((u - .55 + .15 * v) / .13) ** 2)))
    pair(panel('vamb', F, 1.78, 3.05, lambda u: -.186 + .014 * u, lambda u: -.062 - .018 * u, .0080, .0065, .005, 9, 7, 'carbon', EW, 'arms', crown=.003))
    pair(panel('vami', F, -1.55, -.06, lambda u: -.180 + .010 * (1 - u), lambda u: -.105 - .030 * (1 - u), .0060, .0050, .005, 8, 5, 'black', EW, 'arms'))
    CB = {'elL': .8, 'wrL': .2}; ring = lambda n, y, w_, h_, off, mt, wt=CB: sweep(n, F(np.linspace(0, 2 * pi, 26, endpoint=False), np.full(26, y), off), rbar(w_, h_, .4, 1), mt, wt, 'arms', up=F(np.linspace(0, 2 * pi, 26, endpoint=False), np.full(26, y), .05) - F(np.linspace(0, 2 * pi, 26, endpoint=False), np.full(26, y), .0), closed=True)
    pair(loft('coilc', lambda u, v: F(u * 2 * pi, lerp(-.252, -.198, v), .0050), 25, np.linspace(0, 1, 5), 'core', CB, 'arms'), ring('coila', -.255, .011, .0125, .0008, 'ceramic'), ring('coilb', -.196, .011, .0125, .0014, 'ceramic'))
    N_ = 5.0; hx = np.linspace(0, 1, 96); ha = hx * 2 * pi * N_ + pi; hy = lerp(-.2465, -.2045, hx); hp = F(ha, hy, .0076); pair(sweep('coil', hp, [(.0029 * cos(x), .0029 * sin(x)) for x in np.linspace(0, 2 * pi, 5, endpoint=False)], 'coil', CB, 'arms', up=F(ha, hy, .04) - hp))
    HD = M['hand']; pair(panel('handp', HD, pi / 2 - .95, pi / 2 + .82, lambda u: -.086 - .006 * bow(u), lambda u: -.022 + .010 * qa(u) ** 2, .0040, .0048, .004, 12, 8, 'ceramic', {'wrL': 1}, 'arms', dens=1.2, relief=lambda u, v, x, y: .0035 * abs(sin(u * 4 * pi)) ** .6 * (1 - ss(.08, .32, v)) + .0025 * np.exp(-((u - .5 - .12 * (v - .5)) / .10) ** 2) * ss(.3, .6, v)))
    # ═════ 허벅지: 넙다리근 결을 따라 갈라진 판
    G, K = M['thigh'], M['shin']; TW = {'hipL': .70, 'hipUL': .30}
    sw = lambda k: (lambda a, y, u, v: (a + k * (v - .5), y))
    pair(panel('quadf', G, -.50, .56, lambda u: -.338 + .055 * qa(u) ** 2, lambda u: -.120 - .060 * qa(u) ** 1.6, .0070, .0060, .005, 10, 9, 'carbon', TW, 'legs', crown=.004, warp=sw(.42)))
    pair(panel('quado', G, .70, 1.72, lambda u: -.372 + .100 * u ** 1.2, lambda u: -.150 + .030 * u, .0085, .0070, .005, 11, 10, 'ceramic', TW, 'legs', crown=.004, warp=sw(.46), relief=lambda u, v, x, y: .0050 * np.exp(-((u - .38 - .10 * v) / .10) ** 2)))
    pair(panel('ham', G, 2.36, 2.94, lambda u: -.318 + .070 * u ** 1.4, lambda u: -.150 - .055 * u ** 1.3, .0070, .0060, .005, 8, 8, 'ceramic', TW, 'legs', crown=.003, warp=sw(.35), relief=lambda u, v, x, y: .0040 * np.exp(-((u - .42 - .15 * v) / .13) ** 2)))
    pp, uu = on(G, [(.63 - .23, -.352), (.62 - .10, -.29), (.63, -.23), (.63 + .16, -.165), (.63 + .26, -.128)], .0100); pair(tube('thightube', pp, uu, .0078, .0078, 'lime', TW, 'legs', 22, 9, .4))
    # ═════ 무릎과 정강이
    pair(panel('kneeu', K, -.80, .80, .050, lambda u: .088 - .016 * qa(u), .0085, .0055, .004, 10, 3, 'black', {'hipL': 1}, 'legs'))
    pair(panel('knee', K, -1.30, 1.30, lambda u: -.058 + .054 * qa(u) ** 1.2, lambda u: .062 - .036 * qa(u) ** 1.3, .0080, .0075, .006, 14, 8, 'ceramic', {'knHL': 1}, 'legs', crown=.007, dens=1.1, relief=lambda u, v, x, y: .0060 * np.exp(-((u - .5) / .10) ** 2) * bow(v) + .002 * np.exp(-((v - .5) / .08) ** 2)))
    pair(panel('kneel', K, -.72, .72, lambda u: -.084 + .022 * qa(u), -.040, .0080, .0055, .004, 10, 3, 'black', {'knL': 1}, 'legs'))
    KW = {'knL': 1}
    pair(loft('sock', lambda u, v: K(u * 2 * pi + pi, lerp(-.418, -.100, v), .0052 + .0015 * ss(.96, 1, v)), 27, np.linspace(0, 1, 15), 'suit', 'body', 'legs', .8))
    pair(panel('shino', K, .075, 1.16, lambda u: -.352 + .070 * u ** 1.5, lambda u: -.098 + .020 * u, .0085, .0070, .005, 11, 10, 'ceramic', KW, 'legs', dens=1.1, relief=lambda u, v, x, y: .0050 * np.exp(-((u - .30) / .12) ** 2) + .003 * bow(v)))
    pair(panel('shini', K, -.075, -1.05, lambda u: -.340 + .080 * u ** 1.5, lambda u: -.098 + .010 * u, .0085, .0060, .005, 9, 9, 'carbon', KW, 'legs', crown=.003))
    pp, uu = on(K, [(0, -.348), (0, -.27), (0, -.19), (0, -.100)], .0115); pair(tube('shinl', pp, uu, .0085, .0070, 'lime', KW, 'legs', 20, 9, .4))
    pair(panel('calfo', K, 1.66, 2.78, lambda u: -.268 + .060 * abs(u - .55) ** 1.2, lambda u: -.062 - .030 * (1 - u) ** 2, .0070, .0060, .005, 10, 9, 'carbon', KW, 'legs', crown=.004))
    pair(panel('calfi', K, -2.85, -1.30, lambda u: -.262 + .060 * abs(u - .45) ** 1.2, lambda u: -.066 - .030 * u ** 2, .0065, .0055, .005, 9, 8, 'black', KW, 'legs', crown=.004))
    pp, uu = on(K, [(1.42, -.058), (1.40, -.14), (1.43, -.22), (1.50, -.29), (1.62, -.352)], .0110); pair(tube('calftube', pp, uu, .0098, .0098, 'lime', KW, 'legs', 24, 9))
    for i, y in enumerate((-.085, -.318)):
        o = pp(np.array((.10, .88)[i])); pair(tube(f'clip{i}', lambda t, y=y: K(lerp(1.24, 1.66, t), y - .012 * t, .0100 + .0080 * bow(t)), lambda t, y=y: K(lerp(1.24, 1.66, t), y, .04) - K(lerp(1.24, 1.66, t), y, .0), .0110, .0042, 'black', KW, 'legs', 9, 9))
    # 종아리 추진 날: 무릎을 끝까지 굽혀도 허벅지에 닿지 않는 높이에서 뒤로 뻗는다
    ko = unit(K(np.array(2.52), np.array(-.24), .1) - K(np.array(2.52), np.array(-.24), .0)); dn = K(np.array(2.42), np.array(-.24), 0.) - K(np.array(2.42), np.array(-.23), 0.); dn = unit(dn)
    for i, (y0, y1, yt, ln_, cw) in enumerate(((-.152, -.282, -.176, .112, .020), (-.286, -.338, -.296, .058, .012))): kt = K(np.array(2.42), np.array(yt), 0.) + ko * ln_; pair(fin(f'calfin{i}', lambda c, y0=y0, y1=y1: K(2.42 + 0 * c, lerp(y0, y1, c), .002), lambda c, kt=kt, cw=cw: kt + c[..., None] * (dn * cw + ko * .022), np.cross(ko, dn), .0062, 'ceramic', KW, 'legs', 17, 6, .34, bend=lambda c, cw=cw: dn * -.55 * cw * c[..., None]))
    pair(*shoe(b, K))
    b.worn = P; finish.b = b; return P

def under(b):
    import skin
    return skin.lean(b, [p for p in b.worn if p.name in ('sock', 'neck', 'anklec')])

def shoe(b, K):
    """달리기 부츠: 발 단면을 재서 휜 밑창, 직물 갑피, 앞코 덮개, 뒤꿈치 받침을 올린다"""
    an = b.B['anL'].p; V = b.V[:13380]; X = V[(V[:, 0] > 0) & (V[:, 1] < -.80)]; fl = b.H['floor']; low = X[X[:, 1] < b.H['low'] + .05]; c = low.mean(0); q = low[:, [0, 2]] - c[[0, 2]]; w, e = np.linalg.eigh(q.T @ q); d = e[:, 1] * np.sign(e[1, 1]); yaw = np.arctan2(d[0], d[1])
    R = np.array([[cos(yaw), 0, sin(yaw)], [0, 1, 0], [-sin(yaw), 0, cos(yaw)]]); Y = (X - [c[0], b.H['low'], c[2]]) @ R; z0, z1 = Y[Y[:, 1] < .05][:, 2].min() - .008, Y[:, 2].max() + .016; O = np.array([c[0], fl, c[2]]); zs = np.linspace(0, 1, 24); lo, hi, tp = [], [], []
    for t in zs:
        s = Y[abs(Y[:, 2] - lerp(z0, z1, t)) < .012]; s = s[s[:, 1] < .115]; f = s[s[:, 1] < .05]; lo.append(f[:, 0].min() if len(f) else np.nan); hi.append(f[:, 0].max() if len(f) else np.nan); tp.append(s[:, 1].max() if len(s) else np.nan)
    def sm(a): a = np.array(a); m = np.isnan(a); return blur(np.interp(zs, zs[~m], a[~m])[:, None], 0, 1.6)[:, 0]
    lo, hi, tp = sm(lo), sm(hi), sm(tp); W3 = lambda x, y, z: np.stack([x, y, z], -1) @ R.T + O
    def sec(t): k = np.maximum(np.sqrt(clamp(1 - (1 - clamp(np.minimum(t / .15, (1 - t) / .24))) ** 2.3)), .02); a, b_ = np.interp(t, zs, lo) - .004, np.interp(t, zs, hi) + .004; return (a + b_) / 2, (b_ - a) / 2 * (.10 + .90 * k), k
    yb = lambda t: .016 * (1 - ss(-.05, .16, t)) + .022 * ss(.76, 1.02, t) ** 1.6; ys = lambda t: .040 - .012 * ss(.25, .60, t) + .016 * ss(.78, 1.02, t) ** 1.6
    def upper(u, v):
        t = lerp(.0002, .9998, v); mx, h, k = sec(t); top = np.maximum(np.interp(t, zs, tp) + .010, .052) + .012; top = lerp(ys(t) - .002, top, k ** .48); top = np.where(t < .42, lerp(np.minimum(.112, top + .035), top, ss(.20, .46, t)), top); th = (u - .5) * pi
        x = np.sign(th) * abs(sin(th)) ** .82 * (v > 1e-6) * (v < 1 - 1e-6); y = cos(th) ** .74; return W3(mx + x * h * (1 - .13 * y * ss(0, .5, k)), ys(t) - .003 + y * (top - ys(t)), lerp(z0, z1, t))
    def US(a, t, o):
        a, t, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float), np.asarray(o, float)); e_ = 2e-3; n = unit(np.cross(upper(a + e_, t) - upper(a - e_, t), upper(a, t + e_) - upper(a, t - e_))); return upper(a, t) + n * (o * np.sign(np.sum(n * (upper(a, t) - W3(0 * t, 0 * t + .03, lerp(z0, z1, t))), -1)))[..., None]
    def side(u, v):                                                                     # 중창: 뒤꿈치가 꼬리처럼 뒤로 빠진다
        a = u * 2 * pi; t = .5 - .5 * cos(a); s = np.where(sin(a) >= 0, 1, -1); mx, h, k = sec(t * .996 + .002); tail = np.exp(-(t / .09) ** 2) * np.exp(-((v - .62) / .30) ** 2); z = lerp(z0 - .004, z1 + .006, t) - .022 * tail
        return W3(mx + s * (h + .0065 + .0035 * sin(pi * v) + .004 * ss(.35, 0, t)) * np.sqrt(clamp(k)) * (t > 1e-6) * (t < 1 - 1e-6), lerp(yb(t), ys(t) + .004, v), z)
    def bottom(u, v): t = lerp(.002, .998, v); mx, h, k = sec(t); return W3(mx + (u - .5) * 2 * (h + .0065 + .004 * ss(.35, 0, t)) * np.sqrt(clamp(k)), yb(t) + .006 * np.exp(-((t - .42) / .08) ** 2) * (1 - (2 * u - 1) ** 4), lerp(z0 - .004, z1 + .006, t))
    ctr = W3(np.array(0.), np.array(.03), np.array((z0 + z1) / 2)); up = loft('upper', upper, 21, np.r_[0, .004, .02, .05, np.linspace(.10, .88, 11), .925, .96, .985, .997, 1], 'mesh', 'foot', 'legs', 1.1, ctr)
    out = [up, loft('sole', side, 53, np.array([0, .10, .28, .5, .72, .9, 1]), 'sole', 'foot', 'legs', 1.1, ctr), loft('tread', bottom, 7, np.r_[0, .03, .1, .2, .30, .36, .42, .48, .55, .65, .8, .9, .97, 1], 'rubber', 'foot', 'legs', .8, ctr + rgb(0, .2, 0))]
    qa = lambda u: abs(2 * u - 1)
    out.append(panel('toecap', US, .06, .94, lambda u: .800 + .045 * (1 - qa(u)), .950, .0008, .0032, .003, 12, 4, 'black', 'foot', 'legs'))
    for i, (a0, a1) in enumerate(((.05, .36), (.95, .64))): out.append(panel(f'saddle{i}', US, a0, a1, lambda u: .40 - .10 * u, lambda u: .70 - .14 * u, .0008, .0036, .003, 7, 5, ('carbon', 'ceramic')[i], 'foot', 'legs'))
    out.append(panel('strap', US, .10, .90, lambda u: .455 + .02 * (1 - qa(u)), lambda u: .530 + .02 * (1 - qa(u)), .0040, .0036, .003, 12, 2, 'rubber', 'foot', 'legs'))
    HT = Tube(bvh(up.V, up.F), R, W3(np.array(0.), np.array(0.), np.array(z0 + .055)), .020, .150, .16, 40, 72, smooth=(1.5, 1.5)); AW = {'anL': 1}
    out.append(panel('heel', HT, pi - 1.30, pi + 1.30, lambda u: .038 + .014 * qa(u) ** 2, lambda u: .104 - .042 * qa(u) ** 1.1, .0008, .0042, .004, 14, 5, 'ceramic', AW, 'legs', relief=lambda u, v, x, y: .003 * np.exp(-((u - .5) / .10) ** 2)))
    hb = lambda y, o_: HT(np.array(pi), np.array(float(y)), np.array(float(o_))); out.append(fin('heelfin', lambda c: hb(.100, .001) * (1 - c[..., None]) + hb(.050, .003) * c[..., None], lambda c: hb(.108, .048) * (1 - c[..., None]) + hb(.088, .046) * c[..., None], R @ rgb(1, 0, 0), .0050, 'ceramic', AW, 'legs', 13, 5, .35))
    # 발목 띠: 갑피 입구를 덮는 고무 칼라
    f_ = lambda u, v: K(u * 2 * pi + pi, lerp(-.420, -.352, v) + .010 * cos(u * 2 * pi) * v, lerp(.0125, .0068, v) + .0022 * sin(pi * v) + .0010 * sin(v * 6 * pi)); out += [loft('anklec', f_, 27, np.linspace(0, 1, 12), 'rubber', 'body', 'legs')]
    return out

# ───────────────────────── 색과 재질 ─────────────────────────
HAIR = (.012, .011, .012); IRIS = (.45, .95, .10); EMIT = {'outfit': 2.4, 'skin': 3.5}
MATS = ('suit', 'glove', 'carbon', 'ceramic', 'black', 'rubber', 'mesh', 'sole', 'visor', 'lime', 'core', 'coil', 'noz')

def hexa(x, y, s):
    """벌집 무늬: 칸 가운데 0 → 모서리 1"""
    p = np.stack([x, y], -1) / s; r = rgb(1, 3 ** .5); a = np.mod(p, r) - r / 2; b = np.mod(p - r / 2, r) - r / 2; q = abs(np.where(((a ** 2).sum(-1) < (b ** 2).sum(-1))[..., None], a, b)); return clamp(np.maximum(q[..., 0], .5 * q[..., 0] + .8660254 * q[..., 1]) * 2)
def twill(x, y, T=.0042):
    """능직 탄소섬유: (가로 가닥이 위인가, 가닥 가운데 높이)"""
    i, j = np.floor(x / T), np.floor(y / T); o = np.mod(i + j, 4) < 2; fx, fy = np.mod(x / T, 1), np.mod(y / T, 1); return o, np.where(o, sin(pi * fy), sin(pi * fx)) ** .5
def limb(X, b): q = (X - b.p) @ b.R; return np.arctan2(q[..., 0], q[..., 2]), q[..., 1], np.hypot(q[..., 0], q[..., 2])

def carbon_(c, x, y, m):
    P, d, ao = c['P'], c['d'], c['ao']; o, h = twill((x + y) * .7071, (x - y) * .7071); n = fbm(P, 9, 3, 2); v = np.where(o, .040, .0125) * (.55 + .45 * h) * (.75 + .5 * n); col = v[..., None] * rgb(.93, 1., 1.16)
    return dict(col=col, rough=np.where(o, .27, .36) + .06 * (n - .5), metal=np.where(o, .35, .15), h=.00016 * h)

def material(mt, c, m):
    P, d, ao = c['P'], c['d'], c['ao']; g, mix = m.g, m.mix; Z = np.zeros(d.shape); d = c['d'] = np.where((d > 0) & (d < .5), np.minimum(np.minimum(c['su'], c['L'] - c['su']), np.minimum(c['sv'], c['H'] - c['sv'])), d); n1 = fbm(P, 16, 3, 2); n3 = fbm(P, 300, 2, 8); big = np.minimum(c['L'], c['H']) > .030; edge = ss(.0024, .0, d + (fbm(P, 130, 3, 4) - .5) * .003)
    if mt == 'ceramic':                                       # 매끈한 흰 세라믹: 유약 광택, 가장자리 안쪽의 가는 홈, 모서리 이 빠짐
        s = m.scratch(P, 31, 2); dirt = clamp((.50 - ao) * 1.3)
        col = WHITE * (.93 + .12 * n1)[..., None]; col = mix(col, rgb(.30, .32, .31), clamp(dirt * .75)); col = mix(col, WHITE * .72, s * .25); gr = g(d, .0072, .0007) * big; col = mix(col, rgb(.055, .060, .062), clamp(gr * .9))
        return dict(col=col, rough=.13 + .06 * n1 + .10 * s + .25 * dirt + .3 * gr, metal=Z, h=-.0007 * gr + .00012 * (fbm(P, 45, 2, 3) - .5))
    if mt == 'carbon':
        q = carbon_(c, c['su'], c['sv'], m); f = ss(.0052, .0044, d) * big; q['col'] = mix(q['col'], BLACK * (1.2 + .5 * n1[..., None]), f); q['rough'] = lerp(q['rough'], .50, f); q['metal'] *= 1 - f; q['h'] = q['h'] * (1 - f) + .0004 * f - .0005 * g(d, .0050, .0006) * big; q['col'] = mix(q['col'], rgb(.10, .105, .115), edge * .5) * (.5 + .5 * ss(.1, .8, ao))[..., None]; return q
    if mt == 'black':                                         # 무광 검정 복합재
        gr = g(d, .0068, .0008) * big; col = GREY * (.62 + .40 * n1 + .25 * (n3 - .5))[..., None]; col = mix(col, rgb(.085, .090, .10), edge * .55); col = mix(col, BLACK * .5, clamp(gr * .9)) * (.45 + .55 * ss(.1, .8, ao))[..., None]; inn = c['inn']; return dict(col=col * (1 - .5 * inn)[..., None], rough=.47 + .10 * (n3 - .5) - .08 * edge + .2 * gr + .4 * inn, metal=Z, h=-.0006 * gr + .00010 * (n3 - .5))
    if mt == 'rubber':
        tr = c['mat_part'] > .5; x, y = c['su'], c['sv']; e = hexa(x, y, .011); col = rgb(.0125, .0125, .0135) * (.75 + .5 * n1)[..., None]; col = mix(col, rgb(.055, .054, .050), tr * ss(.45, .7, fbm(P, 60, 3)) * .5) * (.5 + .5 * ss(.1, .8, ao))[..., None]; return dict(col=col, rough=.80 + .10 * (n3 - .5), metal=Z, h=np.where(tr, .0016 * ss(.92, .74, e), .00010 * n3))
    if mt == 'mesh':                                          # 신발 갑피: 벌집 짜임
        e = hexa(c['su'], c['sv'], .0062); t = ss(.35, .80, e); col = mix(BLACK * .55 + 0 * P, GREY * 1.35 + 0 * P, t) * (.75 + .5 * n1)[..., None] * (.45 + .55 * ss(.1, .8, ao))[..., None]; return dict(col=col, rough=.86 - .08 * t, metal=Z, h=.0004 * t)
    if mt == 'sole':                                          # 흰 발포 중창, 탄소 판, 발광선, 검은 겉창
        v = c['v']; foam = WHITE * (.88 + .10 * n1 + .10 * (n3 - .5))[..., None]; pl = ss(.030, .022, abs(v - .30)); bk = ss(.17, .14, v); li = ss(.075, .055, abs(v - .52)); col = mix(foam, BLACK * 1.4, clamp(pl + bk)); col = mix(col, LIME * .5, li); low = ss(.6, 0, v) * ss(.4, .7, fbm(P, 50, 3, 7)); col = mix(col, rgb(.17, .165, .15), low * .35 * (1 - li)); return dict(col=col, rough=.52 + .25 * bk, metal=Z, h=-.0008 * li + .0005 * pl + .00012 * (n3 - .5), emi=LIME * (li * .85)[..., None])
    if mt == 'visor':                                         # 짙은 유리: 아래쪽 발광선의 빛이 안으로 번진다
        u, v = c['u'], c['v']; e = hexa(c['su'], c['sv'], .0075); q = abs(2 * u - 1); gl = np.exp(-v / .15) * .10; eye = .42 * ss(.050, .030, abs(v - .30 - .10 * q)) * ss(.93, .80, q) * ss(.10, .16, q); col = rgb(.0045, .0060, .0062) + 0 * P; return dict(col=col, rough=Z + .045, metal=Z, h=Z, emi=LIME * ((gl + eye) * (.55 + .45 * ss(.95, .7, e)))[..., None])
    if mt == 'lime': f = .90 + .20 * (n1 - .5); return dict(col=LIME * .42 + 0 * P, rough=Z + .25, metal=Z, h=Z, emi=LIME * f[..., None])
    if mt == 'core': f = .55 + .45 * ss(.35, .65, fbm(P * [1, 1, 1], 70, 3, 5)); return dict(col=LIME * .20 + 0 * P, rough=Z + .5, metal=Z, h=Z, emi=LIME * f[..., None])
    if mt == 'coil': col = mix(rgb(.70, .66, .56) + 0 * P, rgb(.10, .095, .085) + 0 * P, clamp((.62 - ao) * 1.6)); return dict(col=col * (.85 + .3 * n1)[..., None], rough=.24 + .10 * n3, metal=Z + 1, h=.00008 * (n3 - .5))
    if mt == 'noz': t = c['v']; hot = ss(.55, 1, t); col = mix(rgb(.16, .165, .18) + 0 * P, rgb(.30, .20, .34), hot * .6); col = mix(col, rgb(.36, .27, .15), ss(.80, 1, t) * .5) * (.7 + .5 * n1)[..., None]; return dict(col=col, rough=.34 + .1 * n3, metal=Z + 1, h=-.0004 * (abs(np.mod(c['su'] / .012, 1) - .5) < .10) * (t < .5))
    if mt == 'glove':                                         # 손등은 원단, 마디는 고무
        X = P.copy(); X[..., 0] = abs(X[..., 0]); wv = .5 + .5 * sin(P[..., 0] * 2 * pi / .0042) * sin((P[..., 1] - P[..., 2]) * 2 * pi / .0042); col = BLACK * (.9 + .5 * n1 + .35 * (wv - .5))[..., None]; h = .00012 * wv; pad = Z.copy()
        for i in range(5):
            for k in 'abc': b = BN[f'f{i}{k}L']; q = (X - b.p) @ b.R; r = np.linalg.norm(q, axis=-1); j = ss(.0125, .0095, r); pad = np.maximum(pad, j); h = h + j * .0005 * sin(q[..., 1] / .0036 * 2 * pi)
        col = mix(col, GREY * .8, pad * .8) * (.45 + .55 * ss(.1, .85, ao))[..., None]; return dict(col=col, rough=.80 - .18 * pad, metal=Z, h=h)
    if mt == 'suit': return suit(c, m, n1, n3)
    raise ValueError(mt)

def suit(c, m, n1, n3):
    """몸에 붙는 신축 원단: 굽는 곳은 벌집 골, 근육 결을 따라 붙인 띠, 띠 사이는 밝기가 다른 두 원단. 무늬는 뼈에서 잰 각도와 높이로 그린다"""
    P, ao = c['P'], c['ao']; g, mix = m.g, m.mix; X = P.copy(); X[..., 0] = abs(X[..., 0]); wrap = lambda a: np.mod(a + pi, 2 * pi) - pi; Z = np.zeros(P.shape[:-1]); D = Z + 9.; E = Z + 9.; zone = Z.copy(); rib = Z.copy(); flex = Z.copy(); S = Z.copy(); H = P[..., 1].copy(); done = Z > 1
    TB = {'shL': (.29, .085, -.05, [([-.29, -.17, -.05], [.10, .25, .0]), ([-.29, -.17, -.05], [-2.6, -2.3, -2.7])], 0), 'elL': (.27, .075, .0, [([-.27, -.12, 0], [-.35, .0, .10]), ([-.27, -.12, 0], [-2.5, -2.4, -2.6])], 0),
          'hipL': (.43, .150, -.06, [([-.43, -.30, -.15, -.02], [-1.05, -.80, -.30, .55]), ([-.43, -.25, -.05], [2.0, 2.12, 2.45]), ([-.43, -.25, -.08], [-2.35, -2.2, -2.0])], 1), 'knL': (.42, .130, .0, [([-.42, -.25, -.02], [-1.0, -1.2, -1.1]), ([-.42, -.25, -.02], [1.2, 1.42, 1.30])], 1)}          # 첫 선에서 둘째 선까지가 밝은 원단, 둘째 선에는 라임 띠
    a = np.arctan2(X[..., 0], P[..., 2] - .015); tz = ss(1.23, 1.29, a) * ss(2.18, 2.12, a)                                                          # 몸통의 밝은 옆구리
    for n, (L, R, y0, lines, leg) in TB.items():
        a, y, r = limb(X, BN[n]); k = (y < y0) & (y > -L) & (r < R) & ((P[..., 1] < -.06) if leg else (X[..., 0] > .24)) & ~done; done |= k; S = np.where(k, a * np.clip(r, .02, .09), S); H = np.where(k, y, H)
        for ys, av in lines: D = np.where(k, np.minimum(D, abs(wrap(a - np.interp(y, ys, av))) * r), D)
        a0, a1 = (np.interp(y, *q) for q in lines[:2]); rib = np.where(k & (n == 'hipL'), np.mod(a - a0, 2 * pi) >= np.mod(a1 - a0, 2 * pi), rib); zone = np.where(k, lerp(tz, np.mod(a - a0, 2 * pi) < np.mod(a1 - a0, 2 * pi), ss(y0, y0 - .05, y) if n in ('shL', 'hipL') else 1.), zone); E = np.where(k & (n == 'hipL') & (y > -.345), abs(wrap(a - a1)) * r, E)
    a = np.arctan2(X[..., 0], P[..., 2] - .015); t = ~done; S = np.where(t, a * .13, S); y = P[..., 1]; q = lambda ys, av: abs(a - np.interp(y, ys, av)) * .13 / np.sqrt(1 + ((np.interp(y + .02, ys, av) - np.interp(y - .02, ys, av)) / .04 * .13) ** 2); D = np.where(t, np.minimum(np.minimum(D, q([-.10, .05, .16, .30, .42], [.95, .62, .52, 1.20, .9])), q([-.10, .06, .20, .40], [2.3, 2.35, 1.95, 2.2])), D); zone = np.where(t, tz, zone)
    E = np.where(t & (y < .03), q([-.12, -.11, -.06, .0, .03], [1.978, 1.994, 2.10, 2.27, 2.36]), E); pip = ss(.0026, .0016, E)
    for n, w in (('elL', .060), ('knL', .070)): _, y, r = limb(X, BN[n]); flex = np.maximum(flex, np.exp(-(y / w) ** 4) * (r < .12))
    flex = np.maximum(flex, np.exp(-((P[..., 1] + .07) / .035) ** 4) * (X[..., 0] < .25) * .9)
    e = hexa(S, H, .0085); hx = ss(.55, .90, e); kn = .5 + .5 * sin((S + H) * 2 * pi / .0072) * sin((S - H) * 2 * pi / .0072); tp = ss(.0056, .0046, D); eg = g(D, .0056, .0008); wr = 1 - abs(fbm(P * [1, 1.7, 1], 12, 3, 8) * 2 - 1); wr = ss(.72, .98, wr) * (1 - tp)
    col = lerp(BLACK, GREY * 1.55, zone[..., None]) * (.72 + .50 * n1 + .30 * (kn - .5) + .25 * (n3 - .5))[..., None]; col = mix(col, GREY * (.45 + .75 * hx)[..., None], clamp(flex)); col = mix(col, BLACK * .9 + .004, tp * .85); col = mix(col, BLACK * .25, clamp(eg * .8)) * (.45 + .55 * ss(.1, .85, ao))[..., None]
    e2 = hexa(S, H, .0125); R = .88 * ss(.062, .009, D) * (1 - clamp(flex)) * (1 - tp); dot = lerp(ss(R + .05, R - .05, e2), ss(.30, .60, .5 + .5 * sin(H * 2 * pi / .0125)), rib) * ss(.10, .20, R); col = mix(col, lerp(GREY * 1.25, BLACK * 1.1, zone[..., None]) * (.75 + .5 * n1)[..., None], dot * .85); sm = g(D, .0118, .0007) * (1 - clamp(flex)); col = mix(col, col * .25, clamp(sm * .8))
    col = mix(col, LIME * .55, pip)
    return dict(col=np.maximum(col, 0), rough=.84 - .24 * dot - .22 * tp + .06 * (n3 - .5) - .08 * flex * hx, metal=Z, emi=LIME * (pip * .30)[..., None], h=.00012 * kn * (1 - flex) * (1 - tp) + .0007 * hx * flex + .0004 * tp - .0005 * eg + .0016 * wr * (1 - .6 * dot) + .0003 * dot - .0004 * sm)

def finish(out, c, pid, parts, m):
    """부품 고유의 그림: 발광 홈, 숨구멍, 날 끝의 발광선"""
    c = {k: np.nan_to_num(z) for k, z in c.items()}; name = [p.name for p in parts]; g, mix = m.g, m.mix; u, v, su, sv, L, H = (c[k] for k in ('u', 'v', 'su', 'sv', 'L', 'H'))
    def sel(*pre): return np.isin(pid, [i for i, n in enumerate(name) if n.startswith(pre)])
    def cut(k, s, lit=0.):                                                              # 파낸 홈. lit>0 이면 안쪽이 빛난다
        s = np.where(k, s, 0); f = ss(.45, .75, s); out['h'] -= .0016 * f; out['col'] = mix(out['col'], LIME * .35 if lit else rgb(.008, .009, .010), f); out['metal'] *= 1 - f; out['rough'] = lerp(out['rough'], .5, f); out['emi'] += LIME * (f * lit)[..., None] if lit else 0
    bar = lambda x, y, w, h: ss(1.25, .75, (x / w) ** 4 + (y / h) ** 4)                 # 모서리가 둥근 막대
    for i in range(2): cut(sel('chin'), bar(abs(u - .5) - .155 - .060 * i - .06 * (v - .45), v - .44 + .06 * i, .014, .22 - .04 * i))
    cut(sel('brow'), bar(v - .30, u - .68, .042, .19), .9); cut(sel('rear'), np.maximum.reduce([bar(v - .30 - .20 * i + .10 * u, u - .50, .045, .24) for i in range(3)]), .75)
    k = np.where(sel('podg'), 1., 0); out['emi'] *= (1 - k * (1 - ss(.15, .95, v) * (.55 + .45 * ss(-.3, .3, sin(v * 26)))))[..., None]                             # 노즐 속: 가운데로 갈수록 밝다
    cut(sel('podn'), np.maximum(ss(.016, .011, abs(v - .733)), ss(.016, .011, abs(v - .858))), .85)                                                               # 노즐 목의 코일 틈
    ch = .5 - .5 * cos(2 * pi * u); f = sel('antenna', 'crest', 'dorsal', 'podfin', 'calfin', 'heelfin'); k = np.where(f, ss(.655, .670, ch), 0); out['col'] = mix(out['col'], GREY * .8, k); out['rough'] = lerp(out['rough'], .42, k); out['h'] -= .0005 * k      # 날: 흰 앞쪽, 발광선, 검은 뒷날
    cut(f, ss(.050, .036, abs(ch - .625)) * ss(.06, .12, v) * ss(.95, .90, v), .95)
    k = np.where(sel('pod') & ~sel('podn', 'podg', 'podfin', 'podi'), 1., 0); cut(k > 0, ss(.0075, .0055, abs(np.mod(u + .5, 1) - .5) * .19) * ss(.24, .28, v) * ss(.88, .84, v), .9); gr = np.maximum(g(sv, .036, .0009), g(sv, .108, .0009)) * k; out['h'] -= .0008 * gr; out['col'] = mix(out['col'], rgb(.05, .055, .06), clamp(gr))
    cut(sel('scap'), np.maximum(bar(v - .36 - .30 * (u - .5), u - .52, .032, .30), bar(v - .52 - .30 * (u - .5), u - .60, .026, .20)), .9); cut(sel('hipp'), bar(v - .74, u - .52, .050, .26), .9)
    cut(sel('cap') & ~sel('cap2', 'capl'), np.maximum(bar(u - .70 + .22 * (v - .4), v - .40, .012, .20), bar(u - .755 + .22 * (v - .4), v - .40, .012, .16))); cut(sel('buckle'), bar((u - .5) * L, (v - .58) * H, .015, .0036), .95); cut(sel('quado'), bar(u - .72 + .12 * (v - .5), v - .56, .028, .22)); cut(sel('shino'), np.maximum.reduce([bar(u - .66, v - .60 - .07 * i + .25 * (u - .66), .13, .012) for i in range(4)])); cut(sel('vamf'), np.maximum.reduce([bar(u - .28, v - .34 - .075 * i, .10, .014) for i in range(4)]))
    cut(sel('heel') & ~sel('heelfin'), bar(abs(u - .5) - .24, v - .50, .11, .06), .9); cut(sel('knee') & ~sel('kneeu', 'kneel'), bar(abs(u - .5) - .20, v - .52 - .25 * (abs(u - .5) - .2), .020, .20)); cut(sel('handp'), bar(u - .5, v - .66, .055, .12), .9)
    k = sel('collar'); cut(k & ~sel('collar_in', 'collar_hem'), g(H - sv, .012, .0035) * ss(.03, .08, u) * ss(.97, .92, u), .9)
    k = sel('belt'); s = np.mod(sv / .024, 1); out['h'] += np.where(k, .0007 * ss(.12, .2, s) * ss(.88, .8, s), 0)
    k = sel('neck'); out['h'] += np.where(k, .0002 * sin(su * 2 * pi / .005), 0)
    # ── 마감: 유광 테와 무광 안쪽, 판 가름선, 나사, 부품 표기, 봉제선
    of = lambda *q: sel(*q).astype(float); x, y = (u - .5) * L, (v - .5) * H; DK = (.10, .105, .115)
    white = of('cap', 'quado', 'shino', 'vamf', 'tric', 'ham', 'scap', 'hipp', 'vplate', 'brow', 'rear', 'chin', 'elbow', 'knee', 'heel', 'handp', 'rib', 'wlid') - of('cap2', 'capl', 'kneeu', 'kneel', 'heelfin'); m.trimmed(out, c, white, rim=.0056, drop=.0008, field=.83, rough=.24, line=0, light=(.90, .92, .89), lit=.5, dark=.75)
    m.trimmed(out, c, of('abs', 'cup', 'calfi', 'vami', 'yoke', 'cheek', 'toecap', 'wbox', 'wpack') - of('calfin'), rim=.0052, drop=.0008, field=.80, rough=.12, line=0, light=(.12, .125, .14), lit=.8)
    e = hexa(x, y, .0088); k = (of('cup', 'calfi', 'vami', 'yoke', 'wpack', 'cheek') - of('calfin')) * ss(.0105, .0125, c['d']); out['h'] -= .0006 * ss(.80, .95, e) * k; out['col'] = mix(out['col'], out['col'] * .45, clamp(ss(.80, .95, e) * k))
    def cutline(q, d, near): k = of(*q) * (near if near is not None else 1.); m.groove(out, c, k, d, .0012, .0011, .85, .25)
    cap = of('cap') - of('cap2', 'capl'); m.groove(out, c, cap * (u < .66), y - .012 - .022 * sin(pi * u), .0012, .0011, .85, .25); m.bolts(out, c, cap, x, y, [(-.050, .020), (-.050, -.014)], .0030, DK)
    cutline(('quado',), y + .050 + .45 * x, None); cutline(('quado',), x + .012 - .10 * y, y > -.045 - .45 * x); m.bolts(out, c, of('quado'), x, y, [(-.030, .070), (.022, -.082)], .0030, DK)
    cutline(('shino',), y + .040 - .35 * x, None); cutline(('shino',), x - .012, y < -.040 + .35 * x); m.bolts(out, c, of('shino'), x, y, [(-.022, .098), (.018, .098), (-.018, -.060)], .0028, DK)
    cutline(('vamf',), y - .030 + .30 * x, None); m.bolts(out, c, of('vamf'), x, y, [(-.018, .052), (.020, -.050)], .0026, DK); cutline(('tric',), y + .008 - .5 * x, None); m.bolts(out, c, of('tric'), x, y, [(-.022, .040), (.020, -.036)], .0026, DK)
    cutline(('ham',), y - .5 * x + .012, None); cutline(('hipp',), x + .030 - .4 * y, None); m.bolts(out, c, of('hipp'), x, y, [(-.045, .012), (.048, .008)], .0028, DK); cutline(('scap',), x + .034 + .3 * y, None); m.bolts(out, c, of('scap'), x, y, [(-.044, .030), (-.040, -.026)], .0028, DK)
    cutline(('vplate',), y + .004, (u > .10) & (u < .80)); m.bolts(out, c, of('rib'), x, y, [(-.040, -.001)], .0022, DK); cutline(('elbow',), abs(x) - .026, None)
    k = of('pod') - of('podn', 'podg', 'podfin', 'podi'); m.bolts(out, c, k, np.mod(su, .036) - .018, sv, [(0, .044), (0, .100)], .0024, DK)
    def mark(q, x0, y0, w=.020, h=.0052): k = of(*q); a, b_ = x - x0, y - y0; i = (a > 0) & (a < w); f = np.floor(a / .0016); on_ = i & (abs(b_) < h / 2) & (np.mod(sin(f * 12.9898) * 43758.5453, 1) > .42); ln = i & (abs(b_ + h * .85) < .0008); out['col'] = mix(out['col'], rgb(.10, .105, .11), np.where((on_ | ln) & (k > 0), .8, 0))
    mark(('quado',), -.010, .052); mark(('shino',), -.012, -.078, .016); mark(('scap',), -.020, -.034); mark(('vamf',), -.010, -.030, .014)
    k = of('wlid'); m.bolts(out, c, k, abs(x), y, [(.012, -.003)], .0024, DK); cut(sel('wpack'), bar(abs(x) - .022, y - .004, .013, .0030), .9)
    k = of('strap'); m.seam(out, c, k, abs(v - .5) * H - .0085, su, .0001, (.12, .13, .13), .006, 0, .001); k = of('upper'); m.seam(out, c, k, abs(u - .5) * L - .052, sv, .0040, (.13, .14, .13), .0075); m.seam(out, c, k * (v > .5), sv - .70 * H, su, 0)
    m.gloved(out, c, of('glove'), finish.b.B, (.11, .13, .10), (.026, .029, .037))
