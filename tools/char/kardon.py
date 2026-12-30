"""카르돈(KARDON): 강철 윈치를 쓰는 거구의 중장갑 기사 겸 기계공. 청회색 판금, 유압 피스톤, 감긴 강철 케이블, 청록 동력로"""
import numpy as np
import mh
from kit import *
from asher import flat, foot
W = 1.2
def spec():
    lr = mh.lr; s = mh.macro(sex=1, muscle=.96, weight=.60, race=(.75, .15, .10), ideal=.9)
    s.update({'torso/torso-vshape-incr': .55, 'torso/torso-muscle-pectoral-incr': .5, 'torso/torso-muscle-dorsi-incr': .6, 'torso/torso-scale-horiz-incr': .45, 'torso/torso-scale-depth-incr': .35, 'torso/measure-shoulder-dist-incr': .5,
              'neck/neck-scale-horiz-incr': .5, 'neck/neck-scale-depth-incr': .4, 'hip/hip-scale-horiz-incr': .35,
              # 얼굴: 네모난 턱, 넓은 코, 두꺼운 눈썹뼈. 투구 안에 들어가므로 귀는 붙인다
              'head/head-square': .4, 'head/head-scale-vert-decr': .5, 'head/head-scale-horiz-decr': .5, 'head/head-scale-depth-decr': .7, 'head/head-age-incr': .35, 'chin/chin-width-incr': .4, 'chin/chin-bones-incr': .4, 'nose/nose-width2-incr': .3, 'nose/nose-hump-incr': .3, 'eyebrows/eyebrows-trans-down': .4, 'eyebrows/eyebrows-angle-down': .3})
    for k, w in (('arms/*-upperarm-muscle-incr', .5), ('arms/*-upperarm-shoulder-muscle-incr', .4), ('arms/*-lowerarm-muscle-incr', .5), ('legs/*-upperleg-muscle-incr', .4), ('legs/*-lowerleg-muscle-incr', .4), ('hands/*-hand-scale-incr', .35), ('hands/*-hand-fingers-diameter-incr', .5), ('ears/*-ear-scale-decr', .6), ('ears/*-ear-wing-decr', 1.)): s.update(lr(k, w))
    return s

# ───────────── 갑옷 전용 곡면과 부품 도우미
I3 = np.eye(3); val = lambda f, u: f(u) if callable(f) else np.full_like(u, f, float); bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
def rows(R, n=240, s=6):
    r = np.array(R, float); y = np.linspace(r[0, 0], r[-1, 0], n); return y, blur(np.stack([np.interp(y, r[:, 0], r[:, k]) for k in range(1, r.shape[1])], -1), 0, s)
def oval(R_, n=2.4, R=I3, p=np.zeros(3), c=None, body=None, pad=.008):
    """갑옷의 부피: 높이마다 (바깥, 안, 앞, 뒤) 반지름을 주면 초타원으로 잇는다. body 를 주면 어디서나 몸보다 pad 이상 바깥"""
    y_, q = rows(R_)
    def rad(a, y):
        s, k = sin(a), cos(a); w = [np.interp(y, y_, q[:, i]) for i in range(4)]; r = (abs(s / np.where(s > 0, w[0], w[1])) ** n + abs(k / np.where(k > 0, w[2], w[3])) ** n) ** (-1 / n)
        if body is not None: d = r - body.rad(a, y) - pad; r = r - d + .004 * np.logaddexp(0, d / .004)
        return r
    def f(a, y, o=0):
        a, y, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float), np.asarray(o, float)); r = rad(a, y) + o; cx, cz = c(y) if c else (0, 0); return np.stack([cx + sin(a) * r, y, cz + cos(a) * r], -1) @ R.T + p
    f.rad = rad; return f
def inside(q):
    """안벽이 더 긴 돌림 모양은 revolve 가 앞뒤를 거꾸로 잡는다. 되돌린다"""
    q.N = -q.N; q.F = q.F[:, ::-1]; return q
def turn(q, c):
    """바깥을 보게: c(정점마다의 안쪽 점)에서 멀어지는 쪽"""
    if np.sum((q.V - c) * q.N) < 0: q.N = -q.N; q.F = q.F[:, ::-1]
    g = np.cross(q.V[q.F[:, 1]] - q.V[q.F[:, 0]], q.V[q.F[:, 2]] - q.V[q.F[:, 0]])
    if np.sum(g * q.N[q.F[:, 0]]) < 0: q.F = q.F[:, ::-1]
    return q
def shell(name, surf, a0, a1, bot, top, off, th, bev, nu, nv, mat, W, mod='armor', gap=.006, **k):
    """판금 + 안쪽 면. 몸에서 뜬 판은 뒤집어 봐도 속이 비지 않는다"""
    p = panel(name, surf, a0, a1, bot, top, off, th, bev, nu, nv, mat, W, mod, gap=gap, **k); f = lambda u, v, o=off - gap * .9: surf(lerp(a0, a1, u), lerp(val(bot, u), val(top, u), v), o + 0 * u)
    q = sheet(name + '_lin', f, np.linspace(0, 1, max(nu * 2 // 3, 4) + 1), np.linspace(0, 1, max(nv // 2, 2) + 1), 'liner', W, mod, back=False, hem=(0, 0, 0, 0), dens=.3)[0]; q.name = name + '_in'; out = f(q.A['u'], q.A['v'], off + .03); return [p, turn(q, out)]
def loft(name, pts, rad, mat, W, mod, nu=12, nv=12, up=(0, 0, 1), sq=2., flat=1., dens=1., vs=None, rib=None):
    """길을 따라 굵기가 변하는 관, 뿔, 호스. rad(v), flat 은 위쪽 두께 비율, sq 는 단면의 네모난 정도"""
    P = np.asarray(pts, float); U = np.asarray(up, float); r_ = rad if callable(rad) else (lambda v: rad + 0 * v)
    def f(u, v):
        c = spline(P, v); t = unit(spline(P, clamp(v + .01)) - spline(P, clamp(v - .01))); s = unit(np.cross(t, U)); w = np.cross(s, t); a = u * 2 * pi; k = (abs(cos(a)) ** sq + abs(sin(a)) ** sq) ** (-1 / sq); r = r_(v) + (rib(v) if rib else 0); return c + (cos(a) * k * r)[..., None] * s + (sin(a) * k * r * (flat(v) if callable(flat) else flat))[..., None] * w
    q = sheet(name, f, np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1) if vs is None else vs, mat, W, mod, back=False, hem=(0, 0, 0, 0), dens=dens)[0]; return turn(q, spline(P, q.A['v']))
def along(a, b, front=(0, 0, 1)):
    """a→b 를 세로축으로 하는 회전"""
    y = unit(np.asarray(b, float) - a); x = unit(np.cross(y, front)); return np.stack([x, y, np.cross(x, y)], 1)
def piston(name, a, b, r, W, mod, k=.52):
    """유압 피스톤: 황동 눈고리, 검은 실린더, 빛나는 로드"""
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); R = along(a, b); eye = [(.0004, -r * 1.15), (r * .8, -r * .85), (r * 1.12, 0), (r * .8, r * .85), (r * .5, r * 1.15)]; m = L * k
    return [revolve(name + 'e0', eye, a, R, 'bronze', W, mod, 10), revolve(name + 'c', [(r * .6, r), (r * 1.0, r * 1.25), (r * 1.0, r * 2.0), (r * .9, r * 2.2), (r * .9, m - r * .9), (r * 1.06, m - r * .7), (r * 1.06, m), (r * .5, m + r * .15)], a, R, 'gunr', W, mod, 12), revolve(name + 'r', [(r * .48, m), (r * .48, L - r)], a, R, 'steel2r', W, mod, 10), revolve(name + 'e1', [(x, -y) for x, y in eye][::-1], b, R, 'bronze', W, mod, 10)]

def build(b):
    M, B = b.M, b.B; P = []; add = lambda *q: [P.extend(x if isinstance(x, list) else [x]) for x in q] and None
    def pair(q):
        for x in (q if isinstance(q, list) else [q]): P.extend([x, flip_x(x)])
    T, T2 = M['torso'], M['torso2']; TC = T2.c; Rz = np.array([[1., 0, 0], [0, 0, -1], [0, 1, 0]]); Rx = np.array([[0, 1., 0], [-1, 0, 0], [0, 0, 1]])     # 돌림축을 앞(z), 옆(x)으로
    # ───── 누비 받침옷. 겨드랑이 쪽은 낮춘다
    def gamb(u, v): a = u * 2 * pi + pi; sd = np.exp(-((np.minimum(abs(a - 3 * pi / 2), abs(a - 5 * pi / 2))) / .55) ** 2); y = lerp(-.05, .385 - .15 * sd, v); return T(a, y, .007 + .0022 * abs(sin(a * 14)) ** .6 + .016 * bump(y, .052, .030))      # 띠 밑은 도톰하게 채운다
    add(sheet('gamb', gamb, np.linspace(0, 1, 43), np.r_[0, .15, .21, .27, .33, .45, .62, .8, 1], 'gamb', 'body', 'outfit', .004, back=False, hem=(0, 0, 0, 0), dens=.75))
    # ───── 흉갑: 술통 같은 부피에서 잘라 낸다
    CU = oval([(-.02, .178, .178, .132, .122), (.05, .160, .160, .134, .112), (.10, .158, .158, .140, .114), (.16, .174, .174, .156, .126), (.22, .194, .194, .176, .138), (.28, .206, .206, .188, .146), (.34, .204, .204, .178, .145), (.40, .174, .174, .142, .128), (.44, .135, .135, .105, .110)], 2.35, c=TC, body=T2)
    top = lambda a: .404 - .034 * bump(a, 0, .42) - .105 * ss(.76, 1.30, abs(a)); lo = lambda a: .170 - .022 * bump(a, 0, .5) + .022 * ss(.5, 1.3, abs(a)); A = 1.28; ua = lambda f, a0, a1: (lambda u: f(lerp(a0, a1, u)))
    pec = lambda a, y: .010 * bump(abs(a), .64, .40) * bump(y, .305, .075)
    CP = lambda a, y, o: CU(a, y, o + pec(a, y))
    add(shell('cuirass', CP, -A, A, ua(lo, -A, A), ua(top, -A, A), .010, .009, .007, 30, 16, 'steel', {'chest': 1}, relief=lambda u, v, x, z: .004 * bump(v, 0, .04)))
    add(shell('plack', CP, -A - .01, A + .01, ua(lambda a: lo(a) - .004, -A, A), ua(lambda a: .222 + .052 * ss(.15, 1.2, abs(a)) + .020 * bump(abs(a), .55, .22), -A, A), .0205, .006, .005, 28, 5, 'steel', {'chest': 1}, relief=lambda u, v, x, z: .004 * ss(.80, .95, v)))
    a = np.linspace(-A, A, 37); of = .0185 - .030 * ss(1.14, A, abs(a)); p = CP(a, top(a) - .004, of); add(sweep('chroll', p, [(.0085 * cos(t), .0085 * sin(t)) for t in np.linspace(0, 2 * pi, 8, endpoint=False)], 'steel2r', {'chest': 1}, 'armor', up=CP(a, top(a) - .004, of + .03) - p))
    add(panel('rframe', CU, -.34, .34, lambda u: .186 + .020 * abs(2 * u - 1), lambda u: .392 - .032 * abs(2 * u - 1) ** 2, .0225, .009, .006, 10, 8, 'gun', {'chest': 1}, dens=1.5, warp=lambda a, y, u, v: (a * (1 - .36 * v), y), relief=lambda u, v, x, z: .004 * bump(abs(u - .5), .5, .10)))
    rc = CU(0., .222, .030)
    add(revolve('rhouse', [(.030, .000), (.060, -.014), (.064, .003), (.062, .014), (.057, .019), (.050, .019), (.047, .014), (.045, .004)], rc, Rz, 'steel2r', {'chest': 1}, 'armor', 28, dens=1.4), inside(revolve('rring', [(.047, .008), (.045, .0135), (.040, .0135), (.037, .008), (.037, .003)], rc, Rz, 'bronze', {'chest': 1}, 'armor', 24)), revolve('rlens', [(.038, .003), (.034, .0075), (.025, .0115), (.012, .0140), (.0003, .0145)], rc, Rz, 'glow', {'chest': 1}, 'armor', 24, dens=2.2))
    gc = CP(-.70, .322, .0170); gn = unit(CP(-.70, .322, .05) - gc); GF = finish.G = along(gc, gc + gn, (0, 1, 0))                      # 오른 가슴의 압력계
    add(revolve('gauge', [(.014, -.006), (.0265, -.006), (.0265, .0050), (.0235, .0085), (.0200, .0080), (.0190, .0045)], gc, GF, 'bronze', {'chest': 1}, 'armor', 20, dens=1.4), revolve('gface', [(.0205, .0046), (.0003, .0046)], gc, GF, 'visor', {'chest': 1}, 'armor', 20, dens=2.4))
    for i in range(3):                                              # 옆구리 판
        y = .300 - i * .050; pair(panel(f'flank{i}', CU, 1.20 - i * .03, 2.02, lambda u, y=y: y - .058 + .008 * u, lambda u, y=y: y + .006 * u, .0085 - .0028 * i, .005, .004, 5, 1, 'gun', {'chest': 1} if i < 2 else {'chest': .6, 'spine': .4}))
    pair(shell('bplate', CU, pi - 1.18, pi - .02, lambda u: .150 + .02 * (1 - u), lambda u: .400 - .09 * (1 - u) ** 2.2, .012, .008, .006, 10, 7, 'steel', {'chest': 1}, relief=lambda u, v, x, z: .010 * bump(u, .45, .3) * sin(pi * v)))
    for i in range(4):                                              # 배 비늘판
        w = {'spine': [.35, .75, .9, .5][i], 'chest': [.65, .25, 0, 0][i], 'pelvis': [0, 0, .1, .5][i]}
        add(panel(f'lame{i}', CU, -.98 + i * .04, .98 - i * .04, lambda u, i=i: .140 - i * .030 - .014 * (1 - abs(2 * u - 1) ** 1.6), lambda u, i=i: .186 - i * .030 - .010 * (1 - abs(2 * u - 1) ** 1.6), .0135 - i * .0026, .0055, .004, 14, 2, 'steel' if i % 2 == 0 else 'gun', w, relief=lambda u, v, x, z: .005 * bump(u, .5, .05)))
    for k, a in enumerate((1.20, 1.52)):                             # 허리의 주름 호스
        y = np.linspace(.066, .200, 7); pair(loft(f'hose{k}', CU(np.full(7, a), y, .001 + .013 * sin(np.linspace(0, pi, 7)) ** .7), .0150, 'rubber', 'spine3', 'outfit', 9, 28, up=(sin(a), 0, cos(a)), rib=lambda v: .0030 * cos(v * 2 * pi * 8)))
    # ───── 골반: 넓은 가죽띠, 넙다리 드리개, 엉덩이 비늘판
    HP = oval([(-.24, .240, .240, .175, .165), (-.12, .220, .220, .168, .158), (-.04, .198, .198, .156, .140), (.03, .170, .170, .140, .118), (.09, .154, .154, .134, .108)], 2.3, c=TC, body=T2)
    a = np.linspace(0, 2 * pi, 40, endpoint=False); p = HP(a, 0 * a + .050, .014); add(sweep('belt', p, rbar(.058, .008, .35, 1), 'strap', {'pelvis': 1}, 'outfit', up=HP(a, 0 * a + .050, .034) - p, closed=True))
    bc = HP(0., .050, .020); add(panel('buckle', HP, -.30, .30, lambda u: .014 + .012 * abs(2 * u - 1), lambda u: .086 - .012 * abs(2 * u - 1), .022, .008, .005, 8, 3, 'steel2', {'pelvis': 1}), revolve('bring', [(.017, .004), (.030, .008), (.030, .014), (.026, .017), (.021, .017), (.019, .012)], bc, Rz, 'bronze', {'pelvis': 1}, 'armor', 18), revolve('blens', [(.020, .010), (.014, .0145), (.0003, .0155)], bc, Rz, 'glow', {'pelvis': 1}, 'armor', 16, dens=1.8))
    add(shell('crotch', HP, -.34, .34, lambda u: -.165 + .125 * abs(2 * u - 1) ** 1.3, .030, .012, .007, .005, 8, 7, 'steel', {'pelvis': 1}, relief=lambda u, v, x, z: .007 * bump(u, .5, .07)))
    pair(shell('tasA', HP, .30, 1.10, lambda u: -.085 + .020 * abs(2 * u - 1) ** 2, .036, .020, .007, .005, 9, 5, 'steel', {'pelvis': .70, 'hipUL': .30}, relief=lambda u, v, x, z: .006 * sin(pi * u) + .003 * bump(v, .1, .05)))
    pair(shell('tasB', HP, .33, 1.08, lambda u: -.190 + .060 * abs(2 * u - 1) ** 2, -.062, .012, .007, .005, 9, 5, 'steel', {'pelvis': .40, 'hipUL': .60}, relief=lambda u, v, x, z: .006 * sin(pi * u) + .003 * bump(v, .1, .05)))
    pair(shell('hipA', HP, 1.17, 1.98, lambda u: -.125 + .035 * abs(2 * u - 1) ** 3, .030, .018, .009, .007, 9, 6, 'steel', {'pelvis': .75, 'hipUL': .25}, relief=lambda u, v, x, z: .012 * ss(0, .22, u) * ss(1, .78, u) * ss(0, .25, v) * ss(1.05, .6, v)))
    for i in range(3): add(shell(f'culet{i}', HP, pi - .98 + .10 * i, pi + .98 - .10 * i, lambda u, i=i: -.018 - .046 * i - .012 * sin(pi * u), lambda u, i=i: .036 - .046 * i - .008 * sin(pi * u), .017 - .004 * i, .006, .005, 18, 2, 'steel' if i % 2 == 0 else 'gun', {'pelvis': 1}, relief=lambda u, v, x, z: .004 * ss(.25, 0, v)))
    def pouch(name, a, y, w, h, dp):                                 # 가죽 공구 주머니
        da = w / .36; W_ = {'pelvis': .85, 'hipUL': .15}; fat = lambda u, v, x, z: dp * sin(pi * clamp(u * .92 + .04)) ** .42 * sin(pi * clamp(v * .9 + .05)) ** .42
        pair([panel(name, HP, a - da, a + da, y - h, y, .030, .004, .004, 6, 5, 'leather', W_, 'outfit', relief=fat, gap=.012), panel(name + 'f', HP, a - da * 1.07, a + da * 1.07, lambda u: y - h * .50 - .010 * sin(pi * u), y + .008, .0345, .003, .003, 6, 3, 'leather', W_, 'outfit', relief=lambda u, v, x, z: dp * 1.05 * sin(pi * clamp(u * .92 + .04)) ** .42 * (1 - .9 * ss(.6, 1, v)))])
    pouch('pouchA', .66, .074, .070, .088, .024); pouch('pouchB', 2.02, .070, .060, .080, .022)
    # ───── 목: 주름관, 목가리개, 어깨 멍에
    nt = Tube(b.sub('neck', 'head', 'chest', 'cl', 'spine', 'sh'), I3, np.zeros(3), .40, .57, .3, 18, 72, smooth=(3, 7))      # 목덜미 살을 주름관이 덮는지는 직접 재서 정한다
    NK = oval([(.40, .118, .118, .100, .105), (.44, .104, .104, .094, .094), (.48, .090, .090, .092, .080), (.52, .086, .086, .096, .074), (.56, .080, .080, .092, .070)], 2.1, body=nt, pad=.008)
    GO = oval([(.36, .150, .150, .120, .125), (.40, .138, .138, .112, .118), (.44, .126, .126, .110, .110), (.475, .118, .118, .116, .106), (.505, .127, .127, .130, .115)], 2.2)
    def GR(a, y): g_ = GO.rad(a, y); return g_ + np.maximum(nt.rad(a, np.maximum(y, .462)) + .026 - g_, 0) * ss(.395, .455, y)       # 목가리개는 승모근 바깥으로 돌아간다
    around = lambda f: lambda a, y, o=0: (lambda a, y, o: np.stack([sin(a) * (f(a, y) + o), y, cos(a) * (f(a, y) + o)], -1))(*np.broadcast_arrays(*(np.asarray(q, float) for q in (a, y, o))))
    GP = around(GR); BP = around(lambda a, y: np.minimum(NK.rad(a, y), GR(a, y) - .017))
    add(turn(sheet('bellow', lambda u, v: BP(u * 2 * pi, lerp(.42, .540, v), .003 * cos(v * 2 * pi * 6)), np.linspace(0, 1, 25), np.linspace(0, 1, 19), 'rubber', 'hood', 'hood', back=False, hem=(0, 0, 0, 0))[0], np.array([0, .48, 0])))
    add(shell('gorget', GP, -pi, pi, lambda u: .400 + 0 * u, lambda u: .492 - .018 * bump(u, .5, .12) + .012 * bump(abs(2 * u - 1), 1, .3), .0, .007, .005, 28, 6, 'steel', {'chest': .85, 'neck': .15}, 'hood', relief=lambda u, v, x, z: .004 * ss(.88, 1, v)))
    D = M['mantle']; pair(panel('yoke', D, .05, pi - .05, lambda u: 1.04 + .20 * sin(pi * u), lambda u: .60 + .08 * sin(pi * u), .022, .007, .005, 16, 4, 'gun', 'body7', 'outfit', relief=lambda u, v, x, z: .004 * ss(.85, 1, v)))
    # ───── 투구
    HR = np.array([[.502, .064, .097, .078], [.535, .075, .121, .091], [.571, .083, .130, .099], [.613, .0875, .129, .104], [.653, .0885, .125, .107], [.692, .0835, .116, .103], [.727, .069, .095, .088], [.751, .045, .060, .060], [.762, .004, .004, .004]]); ZC = .032
    def h0(a, t):
        q = spline(HR, clamp(t / 8, 0, .997)); s, k = sin(a), cos(a); n = 2.25; r = (abs(s / q[..., 1]) ** n + abs(k / np.where(k > 0, q[..., 2], q[..., 3])) ** n) ** (-1 / n); r = r + .013 * np.exp(-(np.arctan2(s, k) / .20) ** 2) * ss(0, 1, t) * ss(3.6, 2.2, t); return np.stack([s * r, q[..., 0], ZC + k * r], -1)
    def HS(a, t, o=0):
        a, t, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float), np.asarray(o, float)); t = clamp(t, .02, 7.9); e = 2e-2; n = unit(np.cross(h0(a + e, t) - h0(a - e, t), h0(a, t + e) - h0(a, t - e))); return h0(a, t) + n * o[..., None] * np.sign(np.sum(n * (h0(a, t) - [0, .63, ZC]), -1, keepdims=True))
    HW = {'head': 1}; sk = lambda u: abs(lerp(-pi, pi, u))
    add(shell('helm', HS, -pi, pi, lambda u: lerp(4.15, 2.1, ss(1.12, 1.42, sk(u))), 7.85, .004, .006, .005, 38, 10, 'steel', HW, 'hood', dens=1.5))
    add(panel('visor', HS, -1.34, 1.34, 2.6, 4.4, -.008, .003, .003, 18, 2, 'visor', HW, 'hood', dens=2.))
    add(shell('brow', HS, -1.42, 1.42, lambda u: 3.98 - .20 * bump(u, .5, .10) + .16 * abs(2 * u - 1) ** 2, lambda u: 4.86 + .42 * bump(u, .5, .09) - .25 * abs(2 * u - 1) ** 2, .012, .008, .005, 26, 4, 'steel2', HW, 'hood', relief=lambda u, v, x, z: .006 * bump(u, .5, .05) + .005 * (1 - v), dens=1.6))
    add(shell('jaw', HS, -1.40, 1.40, lambda u: .12 + 1.0 * abs(2 * u - 1) ** 2.2, lambda u: 2.92 - .16 * bump(u, .5, .10), .006, .006, .005, 30, 10, 'steel', HW, 'hood', relief=lambda u, v, x, z: .0030 * bump(abs(u - .5), .36 - .04 * v, .035) + .003 * ss(.90, .97, v), dens=2.))
    for i in range(3): add(shell(f'nape{i}', HS, pi - 1.62 + .05 * i, pi + 1.62 - .05 * i, lambda u, i=i: 1.55 - .62 * i + .12 * (1 - sin(pi * u)), lambda u, i=i: 2.45 - .62 * i, .010 + .005 * i, .005, .004, 18, 1, 'gun' if i % 2 else 'steel', {'head': 1 - .22 * i, 'neck': .22 * i}, 'hood'))
    ec = HS(pi / 2, 3.35, .004)
    pair([revolve('ear', [(.032, -.008), (.036, .000), (.036, .008), (.032, .012), (.025, .012), (.023, .008), (.017, .008), (.016, .016), (.012, .019), (.0003, .020)], ec, Rx, 'steel2r', HW, 'hood', 18, dens=1.4), revolve('earglow', [(.0235, .0095), (.0165, .0095)], ec, Rx, 'glow', HW, 'hood', 18)])
    e0 = ec + [.009, 0, 0]; pair(loft('horn', e0 + np.array([[0, .000, .006], [.008, .045, -.002], [.010, .092, -.018], [.004, .135, -.044], [-.008, .172, -.080]]), lambda v: .027 * (1 - v) ** .62 * (1 + .20 * bump(v, .22, .18)) + .0008, 'steel2r', HW, 'hood', 10, 10, up=(1, 0, 0), flat=.34, sq=1.4))
    cp = blur(np.concatenate([HS(0., np.linspace(4.7, 7.85, 21), .004)[:-1], HS(pi, np.linspace(7.85, 2.6, 21), .004)]), 0, 1.2)
    def comb(u, v): c = spline(cp, v); n = unit(c - [0, .62, .02]); x = (u - .5) * 2; hh = .008 + .028 * ss(.0, .52, v) * ss(1., .70, v) ** 1.3; return c + n * (hh * (1 - abs(x) ** 1.7) - .003)[..., None] + np.array([1., 0, 0]) * (x * (.013 * (1 - .4 * v)))[..., None]
    add(turn(sheet('comb', comb, np.linspace(0, 1, 9), np.linspace(0, 1, 27), 'steel2r', HW, 'hood', back=False, hem=(0, 0, 0, 0))[0], np.array([0, .62, .02])))
    # ───── 어깨: 관절을 중심으로 한 동심구라 팔을 들어도 서로 뚫지 않는다. 세운 날은 쇄골에 붙어 목을 지킨다
    sc = B['shL'].p + [.004, -.004, 0]; ax = unit(np.array([.55, .835, 0])); xb = unit(np.cross([0, 0, 1.], ax)); SB = np.stack([xb, ax, np.cross(xb, ax)], 1); rr = np.array([.158, .138, .158])
    sr = lambda d: (abs(d / rr) ** 2.25).sum(-1) ** (-1 / 2.25)
    def SH(a, t, o=0): a, t, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float), np.asarray(o, float)); d = np.stack([sin(a) * sin(t), cos(t), -cos(a) * sin(t)], -1) @ SB.T; return sc + d * (sr(d) + o)[..., None]
    lim = lambda a: 1.14 - .17 * sin(a); a0, a1 = pi / 2 - 2 * pi, pi / 2; SW = {'shUL': 1}      # 목 쪽은 짧고 바깥은 깊게
    pl = lambda name, k0, k1, off, mat, nu, nv, rel: shell(name, SH, a0, a1, lambda u: lim(lerp(a0, a1, u)) * k1, lambda u: lim(lerp(a0, a1, u)) * k0, off, .008, .006, nu, nv, mat, SW, relief=rel)
    lip = lambda u, v, x, z: .008 * ss(.026, .003, z) + .003 * bump(z, .040, .005)
    pair(pl('paulA', .015, .80, .012, 'steel', 28, 9, lip)); pair(pl('paulB', .72, 1.04, .000, 'steel2', 26, 2, lip))
    pair(turn(sheet('upad', lambda u, v: M['shoulder'](u * 2 * pi + pi / 2, lerp(.30, 1.42 - .22 * sin(u * 2 * pi + pi / 2), v), .010 + .004 * abs(sin(u * 14 * pi)) ** .6 + .006 * sin(pi * v)), np.linspace(0, 1, 29), np.r_[0, .3, .6, .9, 1], 'pad', {'shUL': .8, 'clL': .2}, 'outfit', back=False, hem=(0, 0, 0, 1))[0], M['shoulder'].c0))
    pair(revolve('boss', [(.040, -.006), (.040, .004), (.036, .009), (.027, .009), (.025, .005), (.020, .005), (.018, .011), (.010, .015), (.0004, .016)], SH(0., 0., .018), SB, 'bronze', SW, 'armor', 18))
    pair(panel('plamp', SH, -pi / 2 - .30, -pi / 2 + .30, .84, .52, .021, .009, .005, 6, 3, 'gun', SW, dens=1.6))
    fq = blur(np.interp(np.linspace(0, 1, 101), [0, .10, .26, .55, .85, 1], [.12, .62, 1, .66, .42, .12])[:, None], 0, 3)[:, 0]; FP = lambda u: np.interp(u, np.linspace(0, 1, 101), fq)
    def fin(u, v): f = lerp(-.95, .95, u); d = unit(np.stack([-.16 + 0 * f, cos(f), sin(f)], -1)); g_ = unit(d * .55 + np.array([-.22, .9, -.34])); h = .105 * v * FP(u); return sc + d * (sr(d) + .010)[..., None] + g_ * h[..., None]
    pair(sheet('fin', fin, np.linspace(0, 1, 15), np.r_[0, .3, .65, .92, 1], 'steel2', {'clL': 1}, 'armor', .008, hem=(1, 1, 0, 1)))
    # ───── 팔: 피스톤, 팔꿈치, 케이블 드럼이 달린 굵은 팔뚝 갑옷
    F, U0 = M['farm'], M['uarm']; o_ = pi / 2; RF = B['elL'].R; RU, PU = B['shL'].R, B['shL'].p
    def U(a, y, o=0): a, y, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float), np.asarray(o, float)); r = np.minimum(U0.rad(a, y), .060 + .018 * ss(-.24, -.10, y)) + o; return np.stack([sin(a) * r, y, cos(a) * r], -1) @ RU.T + PU
    pair(shell('rere', U, o_ - 1.25, o_ + 1.05, lambda u: -.242 + .020 * abs(2 * u - 1) ** 2, -.085, .011, .007, .005, 10, 6, 'steel', {'shL': 1}, 'arms', relief=lambda u, v, x, z: .005 * bump(u, .5, .07)))
    pair(piston('parm', U(o_ + 1.45, -.080, .020), U(o_ + 1.30, -.262, .026), .0115, {'shL': 1}, 'arms'))
    for k, y in enumerate((-.150, -.222)): a = np.linspace(0, 2 * pi, 16, endpoint=False); p = U(a, 0 * a + y, .0055); up = U(a, 0 * a + y, .03) - p; pair(sweep(f'armstrap{k}', p, flat(.018, .004), 'strap', {'shL': 1}, 'arms', up=up, closed=True, dens=.8)); pair(strapbuckle(f'bkarm{k}', p[15] + unit(up[15]) * .004, p[0] - p[14], up[15], .018, {'shL': 1}, 'arms', 'steel2r', th=.0026))
    pair(shell('couter', F, o_ + .30, o_ + 2.75, lambda u: -.050 + .025 * abs(2 * u - 1), lambda u: .050 - .030 * abs(2 * u - 1) ** 2, .015, .008, .006, 10, 6, 'steel2', {'elHL': 1}, 'arms', crown=.010, relief=lambda u, v, x, z: .005 * bump(v, .5, .10)))
    GA = oval([(-.290, .042, .038, .046, .044), (-.250, .055, .046, .057, .055), (-.215, .060, .050, .062, .060), (-.150, .075, .058, .073, .071), (-.090, .086, .062, .078, .078), (-.020, .088, .058, .070, .080)], 2.5, RF, B['elL'].p, body=F, pad=.010)
    ft = lambda a: -.020 - .052 * bump(np.mod(a + pi, 2 * pi) - pi, -.35, .9)                                  # 팔을 굽힐 때 걸리는 앞쪽은 낮게
    def bracer(u, v): a = u * 2 * pi - o_; y = lerp(-.272, ft(a) + .004, v); k = np.maximum(ss(.86, 1, v), ss(.14, 0, v)); return lerp(GA(a, y, -.004), F(a, y, .0045), k[..., None])
    pair(sheet('bracer', bracer, np.linspace(0, 1, 23), np.array([0, .05, .14, .5, .86, .95, 1]), 'leather', {'elL': 1}, 'arms', .004, back=False))
    pair(shell('vamb', GA, o_ - 1.62, o_ + 1.62, lambda u: -.150 + .006 * abs(2 * u - 1), ua(ft, o_ - 1.62, o_ + 1.62), .004, .009, .007, 20, 8, 'steel', {'elL': 1}, 'arms', relief=lambda u, v, x, z: .007 * bump(v, .96, .06) + .004 * bump(v, .05, .05) + .004 * bump(abs(u - .5), .20, .03) * sin(pi * v), dens=1.3))
    pair(panel('vslot', GA, o_ - .34, o_ + .34, -.140, -.038, .017, .008, .005, 5, 4, 'gun', {'elL': 1}, 'arms', dens=1.6))
    pair(turn(sheet('fdrum', lambda u, v: GA(u * 2 * pi - o_, lerp(-.211, -.155, v), .002 + .0045 * abs(sin(v * pi * 5)) ** .6), np.linspace(0, 1, 21), np.linspace(0, 1, 16), 'cable', {'elL': 1}, 'arms', back=False, hem=(0, 0, 0, 0))[0], B['elL'].p + RF @ [0, -.18, 0]))
    pair(shell('fcuff', GA, o_ - pi, o_ + pi, -.262, lambda u: -.208 + 0 * u, .004, .007, .005, 20, 2, 'steel2', {'elL': .85, 'wrL': .15}, 'arms', relief=lambda u, v, x, z: .004 * bump(v, .95, .10)))
    HD = M['hand']; pair(panel('handplate', HD, o_ - 1.0, o_ + .92, lambda u: -.088 - .010 * sin(pi * u), -.006, .006, .006, .0045, 10, 5, 'steel', {'wrL': 1}, 'arms', relief=lambda u, v, x, z: .004 * sin(pi * u) * sin(pi * v) + .004 * bump(v, .20, .07) - .002 * bump(v, .34, .05)))
    for i in range(4):
        for k, n in zip('ab', 'bc'):
            q0, q1 = B[f'f{i}{k}L'], B[f'f{i}{n}L']; L = np.linalg.norm(q1.p - q0.p); fs = lambda a, y, o, q0=q0: np.stack(np.broadcast_arrays(sin(a) * (.0122 + o), y, cos(a) * (.0112 + o)), -1) @ q0.R.T + q0.p; pair(panel(f'fing{i}{k}', fs, o_ - 1.15, o_ + 1.15, -L * .92, -L * .10, .0010, .0028, .0022, 3, 1, 'steel2' if k == 'a' else 'steel', {f'f{i}{k}L': 1}, 'arms', gap=.003))
    # ───── 다리
    G, K = M['thigh'], M['shin']; RT, RS = B['hipL'].R, B['knL'].R; f_ = .55
    TG = oval([(-.40, .086, .06, .094, .070), (-.30, .102, .06, .127, .078), (-.18, .110, .06, .140, .084), (-.06, .108, .06, .136, .090)], 2.4, RT, B['hipL'].p, body=G, pad=.010)
    pair(shell('cuisse', TG, f_ - 1.08, f_ + 1.40, lambda u: -.350 + .040 * abs(2 * u - 1) ** 2, lambda u: -.150 + .015 * abs(2 * u - 1), .004, .008, .006, 17, 8, 'steel', {'hipL': 1}, 'legs', relief=lambda u, v, x, z: .006 * bump(u, .40, .05) + .004 * bump(v, .06, .04) + .006 * sin(pi * u) * sin(pi * v)))
    pair(panel('cslot', TG, 1.32, 1.76, -.305, -.180, .015, .008, .005, 4, 4, 'gun', {'hipL': 1}, 'legs', dens=1.5))
    pair(piston('pleg', TG(2.25, -.105, .012), TG(2.25, -.375, .014), .0145, {'hipL': 1}, 'legs'))
    for k, y in enumerate((-.185, -.300)): a = np.linspace(0, 2 * pi, 20, endpoint=False); p = G(a, 0 * a + y, .008); up = G(a, 0 * a + y, .03) - p; pair(sweep(f'legstrap{k}', p, flat(.026, .005), 'strap', {'hipL': 1}, 'legs', up=up, closed=True, dens=.8)); pair(strapbuckle(f'bkleg{k}', p[10] + unit(up[10]) * .005, p[11] - p[9], up[10], .026, {'hipL': 1}, 'legs', 'steel2r', th=.0032))
    KN = oval([(-.12, .074, .058, .066, .08), (-.05, .080, .062, .082, .08), (0, .083, .066, .088, .08), (.06, .080, .064, .086, .08), (.10, .076, .06, .080, .08)], 2.3, RS, B['knL'].p, body=K, pad=.008)
    pair(shell('polU', K, -1.05, 1.05, .044, lambda u: .086 - .012 * abs(2 * u - 1), .014, .006, .005, 8, 1, 'gun', {'hipL': 1}, 'legs')); pair(shell('polL', K, -1.05, 1.05, lambda u: -.100 + .020 * abs(2 * u - 1), -.036, .014, .006, .005, 8, 1, 'gun', {'knL': 1}, 'legs'))
    pair(shell('poleyn', KN, -1.30, 1.30, lambda u: -.062 + .040 * abs(2 * u - 1) ** 1.6, lambda u: .070 - .030 * abs(2 * u - 1) ** 1.8, .008, .009, .007, 16, 8, 'steel2', {'knHL': 1}, 'legs', crown=.012, relief=lambda u, v, x, z: .010 * bump(u, .5, .09) * sin(pi * v)))
    pair(panel('polC', KN, -.46, .46, lambda u: -.044 + .026 * abs(2 * u - 1), lambda u: .060 - .030 * abs(2 * u - 1) ** 1.4, .0320, .006, .0045, 6, 4, 'steel', {'knHL': 1}, 'legs', warp=lambda a, y, u, v: (a * (.62 + .38 * v), y), relief=lambda u, v, x, z: .009 * (1 - abs(2 * u - 1)) * ss(0, .3, v) * ss(1, .7, v), dens=1.2, gap=.014))
    pair(revolve('kdisc', [(.0004, -.010), (.032, -.010), (.036, .000), (.036, .007), (.032, .011), (.023, .011), (.021, .007), (.015, .007), (.013, .013), (.0004, .015)], KN(1.62, .004, .010), RS @ Rx, 'bronze', {'knHL': 1}, 'legs', 16))
    pair(sheet('boot', lambda u, v: K(u * 2 * pi + pi, lerp(-.415, -.105, v), .0085 + (.0035 * sin(v * 34 + 2 * sin(u * 2 * pi)) * (1 - ss(.0, .34, v)))), np.linspace(0, 1, 23), np.linspace(0, 1, 9), 'boot', 'body', 'legs', .005, back=False))
    SG = oval([(-.400, .074, .064, .086, .082), (-.350, .068, .058, .072, .078), (-.280, .070, .056, .066, .086), (-.180, .083, .060, .068, .108), (-.100, .086, .062, .073, .114), (-.060, .082, .062, .074, .104)], 2.4, RS, B['knL'].p, body=K, pad=.010)
    pair(shell('greave', SG, -1.85, 1.85, lambda u: -.388 + .03 * abs(2 * u - 1) ** 2, lambda u: -.090 - .022 * abs(2 * u - 1), .002, .009, .007, 21, 9, 'steel', {'knL': 1}, 'legs', relief=lambda u, v, x, z: .006 * bump(v, .03, .04) + .005 * bump(v, .97, .04) + .003 * bump(abs(u - .5), .24, .03)))
    pair(shell('calf', SG, 1.95, 2 * pi - 1.95, lambda u: -.340 - .012 * sin(pi * u), lambda u: -.120 - .030 * sin(pi * u), -.002, .007, .006, 10, 6, 'gun', {'knL': 1}, 'legs', relief=lambda u, v, x, z: .005 * bump(u, .5, .07)))
    pair(panel('gslot', SG, -.40, .40, lambda u: -.330 + .012 * abs(2 * u - 1), lambda u: -.135 - .015 * abs(2 * u - 1), .013, .008, .006, 6, 4, 'steel2', {'knL': 1}, 'legs', warp=lambda a, y, u, v: (a * (.78 + .22 * v), y), dens=1.4))
    pair(piston('pshin', SG(2.20, -.100, .018), SG(2.25, -.345, .018), .0130, {'knL': 1}, 'legs'))
    # 발: 장화 위에 강철 발등 비늘과 앞코
    ft_ = foot(b); pair(ft_); vm = next(q for q in ft_ if q.name == 'vamp'); X = vm.V; c = X.mean(0); w_, e_ = np.linalg.eigh(np.cov((X - c)[:, [0, 2]].T)); d = np.array([e_[0, 1], 0, e_[1, 1]]) * np.sign(e_[1, 1]); Rf = np.stack([np.cross(d, [0, 1, 0]), d, [0, 1, 0]], 1); O = np.array([c[0], b.H['floor'] + .040, c[2]]); Y = (X - O) @ Rf; y0, y1 = Y[:, 1].min(), Y[:, 1].max()
    ftub = Tube(bvh(vm.V, vm.F), Rf, O, y0 + .002, y1 - .002, .2, 60, 72, smooth=(2, 1)); ff = lambda a, y, o: (lambda r: np.stack(np.broadcast_arrays(sin(a) * r, y, cos(a) * r), -1) @ Rf.T + O)(ftub.rad(a, y0 + (y - y0) * (y1 - y0) / (y1 - y0 + .010)) + o); Lf = y1 - y0 + .010; at = lambda t: y0 + Lf * t
    m_ = len(vm.V) // 21; rw = np.arange(m_)[vm.A['v'].reshape(m_, 21)[:, 0] > .66]; Vt, Nt = vm.V.reshape(m_, 21, 3)[rw], vm.N.reshape(m_, 21, 3)[rw]; Nt[-1] = d; h_ = np.r_[-.001, .0075, .0095, np.full(len(rw) - 1, .0070)]; ix_ = np.r_[0, 0, 0, np.arange(1, len(rw))]; Xt = Vt[ix_] + Nt[ix_] * h_[:, None, None] + d * np.r_[0, 0, .003, np.zeros(len(rw) - 1)][:, None, None]
    xs = np.cumsum(np.r_[0, np.linalg.norm(np.diff(Xt[2], axis=0), axis=1)]); ys = np.cumsum(np.r_[0, np.linalg.norm(np.diff(Xt[:, 10], axis=0), axis=1)]); Us, Vs = np.meshgrid(xs - xs[-1] / 2, ys); sh_ = (.25 + .75 * np.linalg.norm(Xt[:, 0] - Xt[:, -1], axis=-1) / np.linalg.norm(Xt[2, 0] - Xt[2, -1]))[:, None]; d_ = np.minimum(Vs, 9.); z_ = np.zeros(Us.size)
    pair(turn(Part('toecap', Xt.reshape(-1, 3), grid(len(ys), 21), np.stack([Us * sh_, Vs], -1).reshape(-1, 2), 'steel2', 'foot', 'legs', 1.1, None, dict(u=(Us / xs[-1] + .5).ravel(), v=(Vs / ys[-1]).ravel(), su=Us.ravel() + xs[-1] / 2, sv=Vs.ravel(), d=d_.ravel(), L=z_ + xs[-1], H=z_ + ys[-1] + .02)), X.mean(0)))
    for i in range(3): pair(panel(f'sab{i}', ff, -1.62 + .06 * i, 1.62 - .06 * i, at(.62 - .105 * i), at(.76 - .105 * i), .0075 + .0035 * i, .005, .004, 10, 1, 'steel' if i % 2 else 'gun', 'foot', 'legs', relief=lambda u, v, x, z: .003 * bump(u, .5, .08)))
    # ───── 등: 윈치 배낭
    CW = {'chest': 1}; ZP = -.214
    PK = oval([(.165, .124, .124, .070, .072), (.185, .136, .136, .076, .082), (.290, .140, .140, .076, .088), (.395, .130, .130, .076, .078), (.417, .118, .118, .070, .066)], 5.5, c=lambda y: (0 * y, 0 * y + ZP))
    add(shell('pack', PK, 0, 2 * pi, .167, .414, .0, .006, .006, 36, 6, 'steel', CW, relief=lambda u, v, x, z: .004 * bump(v, .06, .03) + .004 * bump(v, .94, .03)))
    deck = lambda x, z, o: np.stack(np.broadcast_arrays(x, .414 - .75 * np.asarray(x) ** 2 + o, ZP - z), -1); add(panel('deck', deck, -.122, .122, -.064, .066, .0, .008, .006, 8, 3, 'gun', CW))
    hx = np.array([-.044, -.044, -.030, .030, .044, .044]); hy = np.array([.408, .428, .440, .440, .428, .408]); add(sweep('handle', np.stack([hx, hy, 0 * hx + ZP], -1), [(.0065 * cos(t), .0065 * sin(t)) for t in np.linspace(0, 2 * pi, 6, endpoint=False)], 'rubber', CW, 'armor', up=np.repeat([[0, 0, 1.]], 6, 0), dens=.8))
    under = lambda x, z, o: np.stack(np.broadcast_arrays(x, .170 - o + 0 * x, ZP - z), -1); add(panel('under', under, -.124, .124, -.064, .070, .0, .004, .004, 2, 1, 'gun', CW, dens=.5))
    add(shell('pdoor', PK, pi - .90, pi + .90, lambda u: .200 + .010 * abs(2 * u - 1) ** 4, lambda u: .392 - .012 * abs(2 * u - 1) ** 4, .010, .009, .007, 16, 7, 'steel2', CW, dens=1.5))
    # 드럼: 강철 케이블이 감긴 원통, 양쪽 테와 받침팔
    dc = np.array([0, .118, -.232]); w = .092; add(revolve('drum', [(.056 + .0035 * (k % 2), -w + 2 * w * k / 32) for k in range(33)], dc, Rx, 'cable', CW, 'armor', 20))
    dr = revolve('flange', [(.050, -.001), (.072, -.001), (.077, .003), (.077, .010), (.072, .013), (.040, .013), (.036, .018), (.0004, .018)], dc + [w, 0, 0], Rx, 'steel2r', CW, 'armor', 26, dens=1.3); add(dr, flip_x(dr))
    arm = lambda z, y, o: np.stack(np.broadcast_arrays(w + .021 + o, y, z), -1); pair(panel('pbrace', arm, dc[2] - .036, dc[2] + .036, lambda u: dc[1] - .036 * np.sqrt(clamp(1 - (2 * u - 1) ** 2)) - .002, .215, .0, .010, .005, 7, 4, 'hazard', CW, gap=.010, dens=1.3)); pair(revolve('axle', [(.022, -.002), (.022, .006), (.018, .009), (.010, .009), (.009, .014), (.0004, .015)], dc + [w + .031, 0, 0], Rx, 'bronze', CW, 'armor', 14))
    # 배기관: 배낭 옆에서 솟아 어깨 너머로 벌어진다
    pp = np.array([[.150, .205, -.236], [.163, .275, -.244], [.162, .355, -.248], [.155, .440, -.254], [.162, .520, -.270], [.180, .580, -.292]])
    ring = lambda v: .0045 * (ss(.10, .115, v) * ss(.18, .165, v) + ss(.52, .535, v) * ss(.60, .585, v) + ss(.93, .945, v)); vs = np.unique(np.r_[np.linspace(0, 1, 11), .10, .116, .164, .18, .52, .536, .584, .60, .93, .946])
    pair(loft('pipe', pp, lambda v: .024 + .011 * ss(.55, 1, v), 'gunr', CW, 'armor', 14, up=(0, 0, 1), vs=vs, rib=ring)); tip = pp[-1]; Rp = along(pp[-2], tip); pair([inside(revolve('pipein', [(.0335, -.004), (.0400, -.001), (.0395, .003), (.0320, .003), (.0290, -.004), (.0280, -.030)], tip, Rp, 'steel2r', CW, 'armor', 14)), revolve('pglow', [(.0285, -.020), (.014, -.016), (.0003, -.015)], tip, Rp, 'glow', CW, 'armor', 14)]); pair(revolve('pipeb', [(.0003, -.006), (.020, -.003), (.026, .006)], pp[0], along(pp[0], pp[1]), 'bronze', CW, 'armor', 12))
    # 드럼에서 풀려 내려온 케이블 끝의 갈고리: 달리면 뒤로 날린다
    ho = TAILS[0][2]; LW = {'t0_0': 1}; hk = lambda *q: ho + np.array(q, float)
    add(loft('hcable', hk([0, .022, .012], [0, .004, .002], [0, -.018, 0], [0, -.036, 0], [0, -.052, 0]), .0050, 'cable', LW, 'armor', 7, 6, up=(1, 0, 0)))
    add(revolve('block', [(.0004, -.014), (.021, -.014), (.025, -.011), (.025, -.006), (.019, -.003), (.019, .003), (.025, .006), (.025, .011), (.021, .014), (.0004, .014)], ho + [0, -.064, 0], Rx, 'bronze', LW, 'armor', 16))
    add(loft('hook', hk([0, -.084, 0], [0, -.100, 0], [0, -.114, -.014], [0, -.134, -.028], [0, -.160, -.025], [0, -.177, -.004], [0, -.170, .019], [0, -.149, .031]), lambda v: .0100 * (1 - .15 * v) * (1 - ss(.80, 1, v) * .9), 'steel2r', LW, 'armor', 9, 16, up=(1, 0, 0)))
    # 머리가 투구를 뚫지 않는지 확인
    hd = bvh(b.V, b.T[(b.V[b.T][:, :, 1] > .53).all(1)]); mn = min((hd.find_nearest(Vector(x))[3] * (1 if (x - np.array(hd.find_nearest(Vector(x))[0])) @ np.array(hd.find_nearest(Vector(x))[1]) > 0 else -1), q.name) for q in P if q.name in ('helm', 'jaw', 'visor', 'brow') for x in q.V[::3]); print('투구와 머리 사이 최소', mn); assert mn[0] > .002
    b.worn = P; finish.b = b; return P

def under(b):
    import skin
    return skin.lean(b, [p for p in b.worn if p.name in ('gamb', 'boot')])

HAIR = (.020, .016, .014); IRIS = (.25, .55, .50); SKIN = dict(tone=(.42, .25, .175), scar=0., beard=1.)
STEEL = (.175, .55, (.80, .94, 1.12)); SUIT = (.018, .021, .026); GLOVE = (.052, .036, .026); TEAL = np.array([.012, .58, .39])
TAILS = [('t0', 'chest', np.array([.040, .122, -.2965]), np.array([.040, -.055, -.2965]))]       # 갈고리. 진자 뼈 lamp 는 옷자락 뼈가 없는 영웅에게는 움직임이 안 들어온다
MATS = ('pad', 'steel2', 'steel2r', 'gun', 'gunr', 'bronze', 'gamb', 'boot', 'cable', 'glow', 'liner', 'visor', 'rubber', 'hazard')

def material(mt, c, m):
    P, z = c['P'], np.zeros(c['d'].shape)
    if mt in ('steel2', 'steel2r'): return m.steel(c, .42, .78, (.91, .97, 1.04), border=mt == 'steel2')
    if mt in ('gun', 'gunr'): return m.steel(c, .050, .30, (.86, .96, 1.10), border=mt == 'gun')
    if mt == 'bronze': q = m.steel(c, .52, .80, (1., .70, .28), border=False); q['col'] = q['col'] * m.rgb(1, .86, .55); return q
    if mt == 'hazard':                                                                                       # 빛바랜 노랑 검정 경고 줄
        q = m.steel(c, .30, .62, (.9, .97, 1.05)); n = m.fbm(P, 70, 4, 7); s = ss(.46, .54, abs(np.mod((c['su'] + c['sv']) / .026, 1) - .5) * 2); pt = ss(.62, .50, n) * ss(.006, .010, c['d']); col = m.mix(m.rgb(.42, .24, .030) + 0 * P, m.rgb(.016, .016, .018), s) * (.65 + .6 * n)[..., None]; q['col'] = m.mix(q['col'], col, pt); q['metal'] = q['metal'] * (1 - .9 * pt); q['rough'] = lerp(q['rough'], .62, pt); return q
    if mt == 'pad': q = m.leather(c, (.040, .031, .026), .52, st=False); s = abs(sin(c['u'] * 14 * pi)) ** .6; q['h'] += .0012 * s; q['col'] = q['col'] * (.5 + .6 * s)[..., None]; return q
    if mt == 'gamb':                                                                                         # 세로로 누빈 두꺼운 천
        q = m.cloth(c, (.030, .034, .042), .0060, .9, .0003, hem=False); a = np.arctan2(P[..., 0], P[..., 2]); s = abs(sin(a * 14)) ** .6; q['h'] += .0016 * s; q['col'] = q['col'] * (.55 + .55 * s)[..., None]; return q
    if mt == 'rubber':                                                                                       # 검은 고무. 밑창에는 골을 판다
        n = m.fbm(P, 60, 3); tr = ss(.35, .5, abs(np.mod(c['sv'] / .016, 1) - .5) * 2) * (c['mat_part'] == 1); du = clamp(ss(.5, .75, n) * .5); col = m.mix(m.rgb(.017, .018, .020) * (.7 + .7 * n)[..., None], m.rgb(.075, .072, .066), du); return dict(col=col * (.4 + .6 * ss(.1, .8, c['ao']))[..., None], rough=.62 + .2 * n, metal=z, h=.0025 * tr + .0004 * n)
    if mt == 'boot': return m.leather(c, (.030, .027, .026), .5)
    if mt == 'cable':                                                                                        # 꼬인 강철 줄
        t = np.mod((c['su'] * .9 + c['sv'] * .55) / .0042, 1); s = sin(pi * t); q = m.steel(c, .27, .62, (.94, .98, 1.02), border=False); q['h'] = .0009 * s; q['col'] = q['col'] * (.35 + .75 * s)[..., None]; q['rough'] = q['rough'] + .08; return q
    if mt == 'glow': n = m.fbm(P, 120, 3, 2); return dict(col=TEAL * .35 + 0 * P, rough=z + .25, metal=z, h=z, emi=TEAL * (.70 + .45 * c['v'] + .2 * (n - .5))[..., None])
    if mt == 'liner': n = m.fbm(P, 60, 3); return dict(col=m.rgb(.016, .017, .019) * (.6 + .8 * n)[..., None], rough=z + .85, metal=z, h=.0004 * n)
    if mt == 'visor': return dict(col=m.rgb(.006, .008, .010) + 0 * P, rough=z + .22, metal=z + .2, h=z)
    raise ValueError(mt)

def finish(out, c, pid, parts, m):
    """부품 고유의 그림: 청록 발광 홈, 동력로 날개, 투구 숨구멍, 볼트"""
    c = {k: np.nan_to_num(z) for k, z in c.items()}; name = np.array([p.name for p in parts]); u, v = c['u'], c['v']; x, y = (u - .5) * c['L'], (v - .5) * c['H']; n = m.fbm(c['P'], 90, 3, 2)
    sel = lambda *pre: np.isin(pid, [i for i, q in enumerate(name) if q in pre])
    box = lambda px, py, hw, hh, r: (lambda qx, qy: np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r)(abs(px) - hw + r, abs(py) - hh + r)
    def slot(k, cx, cy, hw, hh, r=.0025, e=1., deep=.0022):
        """둥근 사각 홈. 바닥이 빛나고 둘레에 턱이 있다"""
        d = box(x - cx, y - cy, hw, hh, r); gl = np.where(k, ss(.0004, -.0006, d), 0); lp = np.where(k, m.g(d, .0022, .0011), 0); edge = np.where(k, ss(.0045, .001, d) * (1 - gl), 0); core = clamp(-d / max(min(hw, hh), 1e-4))
        out['h'] += .0009 * lp - deep * gl; out['col'] = m.mix(out['col'], m.rgb(.012, .014, .016), clamp(edge * .8 + gl)); out['metal'] *= 1 - gl; out['rough'] = lerp(out['rough'], .35, gl); out['emi'] += TEAL * (gl * e * (.55 + .65 * core + .25 * (n - .5)))[..., None]
    def dark(k, cx, cy, hw, hh, r=.002, tilt=0, deep=.0030, e=0, d=None):
        """뚫린 구멍"""
        d = box(x - cx - tilt * (y - cy), y - cy, hw, hh, r) if d is None else d; gl = np.where(k, ss(.0004, -.0006, d), 0); lp = np.where(k, m.g(d, .0018, .0010), 0)
        out['h'] += .0009 * lp - deep * gl; out['col'] = m.mix(out['col'], m.rgb(.006, .007, .008), gl); out['metal'] *= 1 - gl; out['rough'] = lerp(out['rough'], .8, gl); out['emi'] += TEAL * (gl * e)[..., None]
    # ── 판금: 두 단 테, 판 나눔 선, 나사, 기름때
    of = lambda *q: sel(*q).astype(float); P = c['P']; d, H, L, sv, su = c['d'], c['H'], c['L'], c['sv'], c['su']; r_ = lambda px, py, hw, hh, r=.004: box(px, py, hw, hh, r); TR = lambda *q, **k: m.trimmed(out, c, of(*q), light=(.56, .60, .65), **k)
    TR('cuirass', 'plack', 'bplate', 'cuisse', 'greave', 'vamb', 'hipA', 'tasA', 'tasB', 'crotch', 'poleyn', 'calf', 'rere', 'couter', 'yoke', 'jaw', 'helm', 'fcuff'); TR('polC', 'handplate', 'polU', 'polL', 'culet0', 'culet1', 'culet2', 'lame0', 'lame1', 'lame2', 'lame3', 'flank0', 'flank1', 'flank2', 'brow', 'sab0', 'sab1', 'sab2', rim=.0072, drop=.0009, line=0)
    k = of('cuirass') * (1 - (x > 0) * (np.minimum(r_(x - .158, y - .056, .030, .019), r_(x - .150, y - .016, .026, .017)) < .006)); ax = abs(x); m.groove(out, c, k * (v > .42), ax - .105 - .10 * (v - .4) * (v > .4), .0016, .0014); m.groove(out, c, k * (ax > .105) * (v > .3), (v - .52 - .5 * (ax - .1)) * H, .0015, .0012)
    k = of('cuirass') * (x > 0); hd = r_(x - .158, y - .056, .030, .019); m.groove(out, c, k, hd, .0015, .0015); out['h'] += .0009 * ss(.001, -.001, hd) * k; m.bolts(out, c, k, x, y, [(.158 + a * .0235, .056 + b * .0125) for a in (-1, 1) for b in (-1, 1)], .0032)      # 왼 가슴 정비 덮개
    k = of('bplate'); m.groove(out, c, k, (v - .46) * H + .10 * (u - .5) * L, .0015, .0013); m.groove(out, c, k * (v > .5), x - .012, .0014, .0012)
    k = of('greave'); ax = abs(x); m.groove(out, c, k, ax - .058, .0016, .0015); m.groove(out, c, k * (ax > .058), abs(y - .035) - .0, .0014, .0012)
    for i in range(4): cy = -.030 - .016 * i; dark(sel('greave'), .080, cy, .012, .0036); dark(sel('greave'), -.080, cy, .012, .0036)                                       # 종아리 옆 숨구멍
    m.bolts(out, c, of('greave'), ax, y, [(.080, .085), (.080, .055), (.058 - .010, -.108), (.058 - .010, .108)], .0036)
    k = of('cuisse'); m.groove(out, c, k, (v - .30) * H + .05 * abs(2 * u - 1) ** 2 * H, .0018, .0018); m.groove(out, c, k * (v > .32), abs(x + .022) - .046, .0014, .0012); m.bolts(out, c, k, abs(x + .022), y, [(.060, .055), (.060, .010)], .0036)
    k = of('vamb'); m.groove(out, c, k, abs(x) - .056, .0015, .0014); m.bolts(out, c, k, abs(x), y, [(.070, .022), (.070, -.022)], .0036)
    k = of('hipA'); m.groove(out, c, k, (v - .5) * H - .02 * sin(pi * u), .0015, .0013)
    k = of('helm'); m.groove(out, c, k * (v > .15) * (v < .9), abs(abs(u - .5) - .30) * L, .0014, .0012)
    k = of('pack'); m.groove(out, c, k, abs(v - .5) * H - .070, .0016, .0014); m.groove(out, c, k, abs(np.mod(u * 4 + .5, 1) - .5) / 4 * L - .062, .0015, .0013)
    k = of('poleyn'); m.groove(out, c, k, abs(x) - .046 + .06 * (v - .5) * H, .0015, .0014)
    m.dents(out, c, of('cuirass', 'greave', 'cuisse', 'hipA', 'tasA', 'tasB', 'paulA', 'paulB', 'vamb', 'pack', 'bplate'), 48, .0006); m.streaks(out, c, of('cuirass', 'plack', 'greave', 'cuisse', 'vamb', 'paulA', 'paulB', 'pack', 'pdoor', 'bplate', 'tasA', 'tasB', 'hipA', 'fcuff', 'poleyn', 'brow'))
    # 흰 부대 번호 07 (왼 가슴 아래판)
    k = sel('cuirass'); px, py = x - .150, y - .016; sg = np.minimum(np.where(abs(px + .011) < .02, abs(r_(px + .011, py, .0065, .0125, .003)) - .0021, 9), np.minimum(r_(px - .011, py - .0105, .0085, .0021, .0004), abs((px - .0135) * .93 - (py + .001) * .36) - .0021 + 9 * (abs(py) > .0125))); bd = np.where(k, ss(.0006, -.0006, sg), 0) * ss(.80, .66, m.fbm(P, 60, 4, 15)); out['col'] = m.mix(out['col'], m.rgb(.46, .47, .44), bd * .85); out['metal'] *= 1 - .9 * bd; out['rough'] = lerp(out['rough'], .6, bd)
    # 배기관: 방열판 구멍, 용접 줄, 열에 달아오른 빛깔과 그을음
    k = of('pipe'); per = ss(.62, .645, v) * ss(.90, .875, v) * k; q = .0112; row = np.floor(sv / q); hx = (np.mod(su / q + .5 * np.mod(row, 2), 1) - .5) * q; hy = (np.mod(sv / q, 1) - .5) * q; hole = ss(.0040, .0032, np.hypot(hx, hy)) * per; tube = m.mix(m.rgb(.20, .20, .205) + 0 * P, m.rgb(.40, .27, .13), ss(.45, .72, v)); tube = m.mix(tube, m.rgb(.17, .12, .24), ss(.66, .80, v)); tube = m.mix(tube, m.rgb(.07, .12, .22), ss(.78, .90, v)); tube = m.mix(tube, m.rgb(.020, .018, .017), ss(.88, .99, v + .10 * (n - .5)))
    out['col'] = m.mix(out['col'], tube * (.55 + .8 * m.fbm(P, 44, 4, 5))[..., None], .82 * k); out['col'] = m.mix(out['col'], m.rgb(.008, .008, .008), hole); out['h'] -= .0028 * hole; out['metal'] *= 1 - hole; out['rough'] = lerp(out['rough'], .36 + .3 * ss(.88, 1, v), .7 * k); m.groove(out, c, k, abs(np.minimum(abs(v - .62), abs(v - .90)) * H), .0014, .0012)
    # 장화와 장갑, 허벅지 뒤 누빔, 어깨 멍에
    k = of('boot'); m.seam(out, c, k, H - sv - .022, su, .0045, (.20, .15, .10)); m.seam(out, c, k * (H - sv > .024), np.minimum(u, 1 - u) * L - .012, sv, 0)
    k = of('vamp'); e_ = np.minimum(su, L - su); hl = np.minimum((.215 - v) * H, .070 - e_ + .10 * v); m.plated(out, c, k * (e_ > .001), np.minimum(hl, e_ - .004), (.22, .235, .255)); m.seam(out, c, k * (hl < -.004), e_ - .0085, sv, 0)
    k = of('sole'); s_ = u * L; lug = ss(.30, .42, abs(np.mod(s_ / .0190, 1) - .5)) * ss(.62, .48, v) * k; out['h'] -= .0032 * lug; out['col'] = m.mix(out['col'], out['col'] * .3, clamp(lug * .8)); out['h'] -= .0012 * m.g((v - .62) * H, 0, .0014) * k
    m.gloved(out, c, of('glove'), finish.b.B, (.24, .17, .10), (.030, .023, .019))
    b_ = finish.b.B['hipL']; q = (np.stack([abs(P[..., 0]), P[..., 1], P[..., 2]], -1) - b_.p) @ b_.R; th = np.arctan2(q[..., 0], q[..., 2]); rr = np.hypot(q[..., 0], q[..., 2]); bk = of('suit_body') * ss(-.10, -.12, q[..., 1]) * ss(-.40, -.38, q[..., 1]); dt = abs(np.mod(th - 3.3 + pi, 2 * pi) - pi) * rr - .062; m.quilt(out, c, bk * ss(.001, -.002, dt), q[..., 1] * 1.0, (th - 3.3) * rr, .034, .0026); m.seam(out, c, bk, dt, q[..., 1], .0046, (.075, .085, .10))
    k = of('gface'); q = P - (P[sel('gface')].mean(0) if sel('gface').any() else 0); G_ = finish.G; qx, qy = q @ G_[:, 0], q @ G_[:, 2]; rr = np.hypot(qx, qy); th = np.arctan2(qx, qy); sc = abs(th) < 2.3; tick = ss(.16, .08, abs(np.mod(th / .46 + .5, 1) - .5)) * (rr > .0128) * (rr < .0172) * sc; ne = ss(.0012, .0006, abs(qx * cos(.9) - qy * sin(.9))) * (qx * sin(.9) + qy * cos(.9) > -.004) * (rr < .0145); hub = ss(.0030, .0024, rr); out['emi'] += (TEAL * (1.1 * tick + .10 * (rr < .018))[..., None] + m.rgb(1., .32, .05) * (1.2 * ne * (1 - hub))[..., None]) * k[..., None]; out['col'] = m.mix(out['col'], m.rgb(.45, .32, .12), hub * k)
    k = sel('paulA'); ln = np.where(k, np.maximum(m.g(c['sv'], .050, .0011), m.g(c['sv'], .0565, .0008)), 0); out['h'] -= .0010 * ln; out['col'] = m.mix(out['col'], m.rgb(.02, .022, .026), clamp(ln * .75))
    k = sel('cuisse')
    for i in range(3): cy = -.050 + .017 * i; bd = np.where(k, ss(.0008, -.0008, abs(y - cy - abs(x + .022) * .55) - .0042) * ss(.030, .029, abs(x + .022)), 0) * ss(.63, .50, m.fbm(c['P'], 60, 4, 15)); out['col'] = m.mix(out['col'], m.rgb(.46, .47, .44), bd * .85); out['metal'] *= 1 - .9 * bd; out['rough'] = lerp(out['rough'], .6, bd)
    k = sel('rframe')
    for i, w in enumerate((.044, .037, .029)): slot(k, 0, .020 + .027 * i, w * (1 + .36 * (.60 + .13 * i)), .0052)
    k = sel('pdoor')
    for i in range(3): slot(k, 0, .038 - .030 * i, .052, .0056)
    for i in range(5):
        for s in (-1, 1): dark(k, s * .082, .040 - .018 * i, .014, .0045)
    slot(sel('vslot'), 0, 0, .0085, .036); slot(sel('cslot'), 0, 0, .0085, .044); slot(sel('gslot'), 0, -.002, .0065, .070); slot(sel('plamp'), 0, 0, .030, .0085, .004); slot(sel('visor'), 0, .002, .070, .0062, .004, 1.2, 0)
    k = sel('jaw')
    for s in (-1, 1):
        for i in range(4): dark(k, s * (.028 + .0160 * i), -.006 + .004 * i, .0034, .024 - .0025 * i, .003, s * .10, .0032)
    # 동력로 테의 볼트, 드럼 테의 구멍, 렌즈 속 날개
    k = sel('rhouse'); a = u * 2 * pi; rd = np.hypot(c['P'][..., 0], c['P'][..., 1] - .222); st = pi / 4; q = np.hypot((np.mod(a + st / 2, st) - st / 2) * .0535, rd - .0535); rb = .0034; bl = np.where(k, ss(rb * 1.05, rb * .85, q), 0); out['h'] += .0014 * bl * np.sqrt(clamp(1 - (q / rb) ** 2)); out['col'] = m.mix(out['col'], m.rgb(.62, .42, .14), bl * .9); out['col'] = m.mix(out['col'], m.rgb(.02, .02, .02), clamp(np.where(k, m.g(q, rb * 1.25, .0007), 0) * .8))
    k = sel('flange'); rd = np.hypot(c['P'][..., 1] - .118, c['P'][..., 2] + .232); st = pi / 3; dark(k & (abs(c['N'][..., 0]) > .7), 0, 0, 0, 0, d=np.hypot((np.mod(a + st / 2, st) - st / 2) * .056, rd - .056) - .0095)
    for nm, R0 in (('rlens', .037), ('blens', .0195)):
        k = sel(nm); q = c['P'] - (c['P'][k].mean(0) if k.any() else 0); r = np.hypot(q[..., 0], q[..., 1]) / R0; t = np.arctan2(q[..., 0], q[..., 1]); bl = abs(np.mod(t / (2 * pi) * 12 + r * .9, 1) - .5) * 2; f = 1.7 * ss(.30, .20, r) + .85 * ss(.42, .46, r) * ss(.90, .86, r) * ss(.10, .28, bl) + 1.1 * ss(.92, .95, r) + .05; out['emi'][k] = (TEAL * f[..., None] + np.array([.35, .45, .42]) * (ss(.26, .0, r))[..., None])[k]
