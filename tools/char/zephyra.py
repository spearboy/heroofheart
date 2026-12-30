"""제피라(ZEPHYRA): 바람 비단을 쓰는 떠돌이 검객. 겹겹의 비단, 뼈 옻칠 갑옷, 엮은 삿갓, 칼깃 날개"""
import numpy as np
from kit import *
import mats, mh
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

TAILS = []   # 옷자락 뼈: t0 t1 뒤, t2 t3 옆, t4 앞, t5 t6 삿갓 띠(머리에 달림)
EXTRA = [('wingL', 'chest', (.050, .392, -.128)), ('wingR', 'chest', (-.050, .392, -.128))]
HC = np.array([0, .698, .034]); HR = .292; TILT = .075          # 삿갓: 챙 중심, 반지름, 뒤로 젖힌 각
TIE = np.array([0, .560, -.072])                                 # 뒷머리를 묶은 자리
MINT = np.array([.055, 1., .42])

def build(b):
    from asher import foot
    M, B = b.M, b.B; P = []; TAILS.clear()
    # 삿갓 띠는 머리에 달린 자락 뼈로 흔든다. 공용 가중치 표에 그 뼈 자리를 더한다
    for n in [f't{i}_{k}' for i in (5, 6) for k in range(3)]:
        if n not in b.names: b.ix[n] = len(b.names); b.names.append(n)
    b.W = np.concatenate([b.W, np.zeros((len(b.W), len(b.names) - b.W.shape[1]))], 1)
    def add(*q):
        for x in q: P.extend(x if isinstance(x, list) else [x])
    def pair(q):
        for x in (q if isinstance(q, list) else [q]): P.extend([x, flip_x(x)])
    def twin(q, w):
        """좌우가 같은 그림을 쓰되 다른 자락 뼈에 달린 사본"""
        for x in q: y = flip_x(x); y.W = w; P.extend([x, y])
    def ring(name, S, y, off, w, h, mat, W, mod, n=20, tilt=0., dens=.8): a = np.linspace(0, 2 * pi, n, endpoint=False); yy = y + tilt * sin(a); p = S(a, yy, off); return sweep(name, p, [(w / 2, 0), (w / 2, h * .6), (w * .34, h), (-w * .34, h), (-w / 2, h * .6), (-w / 2, 0)], mat, W, mod, up=S(a, yy, off + .02) - p, closed=True, dens=dens)
    def bead(name, o, r, mat, W, first, mod='outfit'):
        k = np.linspace(-pi / 2, pi / 2, 5); q = revolve(name, [(max(r * cos(x), 2e-4), r * .94 * sin(x)) for x in k], o, np.eye(3), mat, W, mod, 7); q.mirror = first if first != name else None; return q
    def blade(name, root, L, p0, p1, w, th, mat, W, mod, z1=0., lead=.38, nv=13, ax=None, dens=.75, bend=1., n0=.35):
        """칼깃: 휘어진 심을 따라 렌즈꼴 단면이 뾰족하게 모인다. p0 p1: 뿌리와 끝의 각도(수평에서 위로)"""
        s = np.linspace(0, 1, 200); ph = lerp(p0, p1, s ** bend); q = np.cumsum(np.stack([cos(ph), sin(ph)], -1), 0) * L / 200; q -= q[0]; ax = np.eye(3) if ax is None else ax
        def f(u, v):
            c = cos(u * 2 * pi); a = lerp(p0, p1, v ** bend); X = np.stack([np.interp(v, s, q[:, 0]), np.interp(v, s, q[:, 1])], -1); wd = w * lerp(n0, 1, ss(-.05, .40, v)) * clamp(1 - v ** 3.0) ** .85 + .0004; side = np.where(c > 0, lead, 1 - lead) * wd * c
            z = th * np.sign(sin(u * 2 * pi)) * abs(sin(u * 2 * pi)) ** 1.2 * (.35 + .65 * clamp(1 - v ** 4)); return np.asarray(root) + np.stack([X[..., 0] - sin(a) * side, X[..., 1] + cos(a) * side, z + z1 * v ** 1.6], -1) @ ax.T
        return sheet(name, f, np.linspace(0, 1, 13), np.r_[0, np.linspace(.07, .93, nv - 3), .975, 1], mat, W, mod, .004, back=False, hem=(0, 0, 0, 0), dens=dens)
    T, T2, D = M['torso'], M['torso2'], M['mantle']; TC = T2.c
    tent = lambda u, n, p=.75: (1 - abs(2 * np.mod(u * n, 1) - 1)) ** p                                                    # 뾰족한 깃 끝 n 개

    # ───── 몸통: 어두운 비단 저고리, 엇갈린 옅은 깃 두 겹
    def vest(u, v):
        a = lerp(0, 2 * pi, u); sd = np.exp(-((np.minimum(abs(a - pi / 2), abs(a - 3 * pi / 2))) / .42) ** 2); y = lerp(.0, .405 - .178 * sd, v); return T(a, y, .0035 + .0060 * ss(.12, .17, y) * (1 - .55 * ss(.78, 1, v)) + .0016 * sin(a * 7 + y * 26) * (1 - ss(.2, .32, y)) + .0018 * sin(y * 52 + 3 * sin(a * 2)) * sd)
    add(sheet('vest', vest, np.linspace(0, 1, 49), np.linspace(0, 1, 13), 'silk', 'body', 'outfit', .003, back=False, hem=(0, 0, 0, 0), dens=.8))
    def strip(pts, hw, off, k=1.):
        """몸 표면을 따라가는 천 띠. pts (각도, 높이)를 지나는 가운데 선에서 양옆으로 hw"""
        pts = np.asarray(pts, float)
        def f(u, v):
            c = lambda t: (lambda q: T2(q[..., 0], q[..., 1], off))(spline(pts, t)); q = spline(pts, v); p = T2(q[..., 0], q[..., 1], off); lo = ss(.115, .165, q[..., 1]); n = unit(T2(q[..., 0], q[..., 1], off + .02) - p); t = unit(c(clamp(v + .01)) - c(clamp(v - .01))); s = unit(np.cross(n, t)); w = hw(v) if callable(hw) else hw
            p = p + s * ((2 * u - 1) * w)[..., None]; cx, cz = TC(p[..., 1]); return T2(np.arctan2(p[..., 0] - cx, p[..., 2] - cz), p[..., 1], lerp(.004, off, lo) + .0030 * sin(pi * u) + .0012 * sin(u * 9 + v * 4))
        g = f(np.array([.5, .55, .5]), np.array([.7, .7, .72])); q = spline(pts, np.array(.7)); o = T2(q[0], q[1], .05) - T2(q[0], q[1], .0)
        return f if np.cross(g[1] - g[0], g[2] - g[0]) @ o > 0 else lambda u, v: f(1 - u, v)
    lap = np.array([[pi + .14, .452], [2.35, .462], [1.72, .458], [1.05, .432], [.66, .385], [.42, .315], [.21, .245], [.02, .180], [-.16, .118]]); wl = lambda v: lerp(.020, .030, ss(.2, .75, v)); us, vs = np.r_[0, .1, .5, .9, 1], np.linspace(0, 1, 25)
    add(sheet('lapR', strip(lap * [-1, 1], wl, .0135), us, vs, 'silkw', 'body', 'outfit', .003, hem=(1, 1, 0, 0), dens=.9))
    add(sheet('lapL', strip(lap, wl, .0180), us, vs, 'silkw', 'body', 'outfit', .003, hem=(1, 1, 0, 0), dens=.9))
    # 어깨 덮개: 목에서 어깨 끝까지 이어지는 비단 한 겹
    add(sheet('yoke', lambda u, v: D(-u * 2 * pi, lerp(1.02 + .14 * abs(sin(u * 2 * pi)) ** 2 + .05 * tent(u + .5, 2, 1.5), .24, v), .0115 + .0035 * (1 - v) ** 3 + .0016 * sin(u * 2 * pi * 9 + v * 6) * (1 - v)), np.linspace(0, 1, 41), np.linspace(0, 1, 8), 'silk', 'body7', 'outfit', .003, back=False, hem=(0, 0, 1, 0)))
    # 저고리 밑단: 골반을 두르는 짧은 단
    def peplum(u, v): a = lerp(0, 2 * pi, u); y = lerp(-.135 + .022 * sin(a * 2) ** 2, .020, v); r = T2.rad(a, np.maximum(y, -.02)); d = .020 - y; q = r + .010 + .12 * d + .003 * sin(a * 14 + 2 * sin(a * 3)) * ss(0, .12, d); return np.stack([sin(a) * q, y, cos(a) * q + TC(y)[1]], -1)
    add(sheet('peplum', peplum, np.linspace(0, 1, 41), np.linspace(0, 1, 5), 'silk', 'body7', 'outfit', .003, back=False, hem=(0, 0, 1, 0), dens=.7))

    # ───── 넓은 허리띠(오비), 매듭 끈, 앞 장식
    obi = lambda a, y, o=0: T2(a, y, o + .0165 + .0055 * abs(sin((y - .012 + .006 * sin(a * 2 + 1)) / .125 * pi * 3.5)) ** .7 + .0015 * sin(a * 5 + y * 40))
    add(sheet('obi', lambda u, v: obi(u * 2 * pi, lerp(.008, .140, v) + .006 * sin(u * 2 * pi + .6)), np.linspace(0, 1, 37), np.linspace(0, 1, 9), 'sash', 'body7', 'outfit', .004, hem=(0, 0, 1, 1)))
    add(ring('obicord', T2, .070, .0245, .010, .007, 'cord', 'body7', 'outfit', 40, .006))
    add(panel('buckle', T2, -.30, .30, lambda u: .070 - .030 * (1 - abs(2 * u - 1) ** 1.5) - .006, lambda u: .070 + .030 * (1 - abs(2 * u - 1) ** 1.5) + .006, .0265, .006, .004, 14, 7, 'bone', 'body7', relief=lambda u, v, x, y: .004 * np.exp(-(((u - .5) / .2) ** 2 + ((v - .5) / .35) ** 2))))
    def gem(name, a, y, off, r, W, mod='armor'):
        o = T2(np.array(a), np.array(y), np.array(off)); n = unit(T2(np.array(a), np.array(y), np.array(off + .02)) - T2(np.array(a), np.array(y), np.array(off))); x = unit(np.cross([0, 1, 0], n)); R = np.stack([x, n, np.cross(x, n)], 1)
        add(revolve(name + 'set', [(r * 1.42, -.006), (r * 1.46, .002), (r * 1.32, .0052), (r * 1.12, .0060), (r * 1.0, .0035)], o, R, 'gold', W, mod, 18), revolve(name, [(r * 1.04, .002), (r * .96, .0058), (r * .74, .0098), (r * .42, .0125), (3e-4, .0135)], o, R, 'gem', W, mod, 16))
    gem('gem2', 0., .070, .0360, .0135, 'body7')

    # ───── 가슴: 날개처럼 펼친 뼈 옻칠 판 두 겹, 가운데 보석
    def crest(name, yc, ph, L, w, off, mat, a0=.0):
        """보석에서 바깥으로 뻗는 깃 모양 판. ph 는 수평에서 위로 연 각"""
        S_ = lambda p, q, o: T2(a0 + (cos(ph) * L * p - sin(ph) * q) / .128, yc + sin(ph) * L * p + cos(ph) * q + .85 * (L * p) ** 2 * cos(ph), o); wd = lambda u: w * ss(-.30, .36, u) * clamp(1 - u ** 1.9) ** .85 + .0010
        return panel(name, S_, .06, 1, lambda u: -.56 * wd(u), lambda u: .44 * wd(u), off, .0040, .0026, 10, 3, mat, {'chest': 1}, relief=lambda u, v, x, y: .0050 * np.exp(-((v - .56) / .16) ** 2) * (1 - .5 * u), dens=1.25)
    pair(panel('breast', T2, .028, 1.10, lambda u: .214 + .040 * u + .050 * u ** 3, lambda u: .352 + .040 * ss(0, .7, u) - .050 * u ** 5, .0165, .0055, .005, 12, 6, 'lacq', {'chest': 1}, relief=lambda u, v, x, y: .010 * sin(pi * clamp(v)) * ss(0, .25, u) * (1 - .45 * u)))
    for k, (ph, L, w, mt) in enumerate(((-.62, .112, .044, 'sage'), (-.22, .158, .048, 'bone'), (.20, .176, .050, 'sage'), (.66, .180, .050, 'bone'))): pair(crest(f'crest{k}', .288, ph, L, w, .0270 + .0028 * k, mt))
    gem('gem', 0., .288, .0420, .0190, {'chest': 1})
    # 목의 구슬 목걸이: 뼈, 옥, 금이 번갈아 꿰어 있다
    a = np.linspace(0, 2 * pi, 2000); ta = lambda a: lerp(.36, 1.06, ((1 + cos(a)) / 2) ** 2.0); q = D(a, ta(a), .029); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); n = int(L[-1] / .0205); first = {}
    for i in range(n):
        s = (i + .5) / n * L[-1]; o = np.array([np.interp(s, L, q[:, k]) for k in range(3)])
        mt = ('boneb', 'sage', 'gold')[i % 3]; nm = f'bead{i}'; add(bead(nm, o, .0098 if mt != 'gold' else .0078, mt, {'chest': 1}, first.setdefault(mt, nm)))

    # ───── 등: 척추 마디와 날개 뿌리
    for i in range(6):
        y = .150 + i * .047; w = .19 - .010 * i; add(panel(f'vert{i}', T2, pi - w, pi + w, lambda u, y=y: y - .008 - .016 * (1 - abs(2 * u - 1)), lambda u, y=y: y + .042 - .012 * (1 - abs(2 * u - 1)), .0190 + .0004 * i, .006, .003, 6, 2, 'sage' if i % 2 else 'bone', 'body7', relief=lambda u, v, x, z: .008 * np.exp(-((u - .5) / .12) ** 2)))
    # 접힌 날개 모양의 깃집: 등에 고정된 긴 깃 셋이 접힌 칼깃을 덮는다
    for i, (p0, p1, Lw, w, mt) in enumerate(((-1.02, -1.42, .315, .068, 'bonef'), (-1.26, -1.56, .365, .072, 'jadef'), (-1.50, -1.74, .340, .068, 'bonef'))): pair(blade(f'rest{i}', [.090 - .012 * i, .420, -.146 - .0085 * i], Lw, p0, p1, w, .0052, mt, {'chest': 1}, 'armor', z1=-.006, nv=11, n0=.6, dens=.9))
    def scap(u, v):
        X = 1 - 2 * u; y = lerp(.330, .486, v); hw = .054 * ss(-.10, .58, v) * clamp(1 - ss(.66, 1.05, v)) ** .55 + .0015; zb = np.interp(y, [.33, .40, .455, .49], [-.184, -.179, -.146, -.108]); return np.stack([lerp(.070, .088, v) + X * hw, y - .012 * X ** 2 * v, zb - .017 * (1 - abs(X) ** 2.2) * ss(-.15, .35, v) * (1 - .5 * ss(.75, 1, v)) - .006 * np.exp(-(X / .10) ** 2) * ss(0, .15, v)], -1)
    pair(sheet('scap', scap, np.r_[0, .05, np.linspace(.16, .84, 7), .95, 1], np.r_[0, .04, np.linspace(.14, .88, 7), .96, 1], 'bone', {'chest': 1}, 'armor', .005, hem=(1, 1, 1, 1), dens=1.1))
    WL = {'wingL': 1}; wp = np.array([.050, .392, -.128])
    for i, (Lw, p0, p1, w, bd) in enumerate(((.975, .36, -.56, .102, 1.15), (.835, -.02, -.84, .096, 1.1), (.690, -.42, -1.08, .088, 1.05), (.530, -.80, -1.30, .078, 1.0))):
        pair(blade(f'feather{i}', wp + [.004, -.012 - .020 * i, .010 - .011 * i], Lw, p0, p1, w, .0045, 'jadef' if i % 2 == 0 else 'bonef', WL, 'armor', z1=-.012, bend=bd, nv=15))
    for i in range(4): t = i / 3; pair(blade(f'covert{i}', wp + [.002, .004 - .025 * i, -.0325 - .0030 * (i % 2)], lerp(.34, .22, t), lerp(.42, -1.05, t), lerp(-.22, -1.38, t), .060, .0040, 'bonef' if i % 2 == 0 else 'sagef', WL, 'armor', nv=8, dens=.9))

    # ───── 자락: 뒤 둘(길다), 옆 둘, 앞 하나. 저마다 두 겹
    def cloth(a0, a1, y1, flare, seed, k, tip, off, hem, y0=.034, amp=1.):
        """허리에서 늘어진 비단 폭. tip: 뾰족한 끝의 가로 위치, hem: 끝이 뾰족한 정도(m)"""
        def f(u, v):
            a = lerp(a0, a1, u); e = abs(u - tip) / max(tip, 1 - tip); yb = y1 + hem * e ** 1.25; y = lerp(y0, yb, v); d = y0 - y; r0 = T2.rad(a, np.maximum(y, -.02)); fd = d ** .85 * .095 * amp * (.62 * sin((u * k + .25) * 2 * pi + seed) + .38 * sin((u * k * 1.7 + seed) * 2 * pi + d * 2.4)) * ss(.03, .35, d)
            r = r0 + .012 + (.004 + off) * ss(.0, .035, d) + .012 * ss(.01, .1, d) + flare * d ** 1.2 + fd * .5; aa = a + (u - .5) * .05 * d + .025 * sin(d * 6 + seed) * d; return np.stack([sin(aa) * r, y, cos(aa) * r * (1 - .06 * d) + TC(np.maximum(y, -.02))[1]], -1)
        return f
    def tail(t, name, f, nu, nv, mat, bone=True, mirror=None):
        q = f(np.array([.5, .5]), np.array([0, 1.]))
        if bone: TAILS.append((t, 'pelvis', q[0], q[1])); TAILS.append((mirror, 'pelvis', q[0] * [-1, 1, 1], q[1] * [-1, 1, 1])) if mirror else None
        s = sheet(name, f, np.linspace(0, 1, nu), np.r_[0, .03, np.linspace(.09, .97, nv - 3), 1], mat, 'tail:' + t, 'outfit', .0032, hem=(1, 1, 0, 1), dens=.8); twin(s, 'tail:' + mirror) if mirror else add(s)
    tail('t0', 'skirt_back', cloth(pi - .02, pi - .80, -.860, .20, .4, 1.6, .55, .004, .20), 17, 13, 'silkw', mirror='t1')
    tail('t0', 'skirt_back2', cloth(pi - .16, pi - 1.02, -.560, .235, 1.3, 1.5, .62, .013, .15), 17, 10, 'silk', bone=False, mirror='t1')
    tail('t2', 'skirt_side', cloth(2.10, 1.12, -.500, .20, 2.6, 1.5, .5, .004, .13), 15, 9, 'silk', mirror='t3')
    tail('t2', 'skirt_side2', cloth(1.92, 1.22, -.300, .24, 3.4, 1.3, .5, .013, .09), 13, 7, 'silkw', bone=False, mirror='t3')
    tail('t4', 'skirt_front', cloth(.30, -.30, -.560, .10, .2, .8, .5, .006, .10, amp=.7), 11, 11, 'silkw')
    tail('t4', 'skirt_front2', cloth(.20, -.20, -.330, .12, 1.0, .5, .5, .014, .08, amp=.4), 11, 7, 'silk', bone=False)
    for s in (1, -1):                                                                                                     # 앞 매듭 끈과 뼈 끝장식
        t = np.linspace(0, 1, 18); yy = lerp(.062, -.310, t); aa = s * (.34 + .20 * sin(pi * t ** .8)); rr = T2.rad(aa, np.maximum(yy, -.02)) + .036 + .15 * clamp(.045 - yy) ** 1.2 + .012 * ss(0, .1, t); q = np.stack([sin(aa) * rr, yy, cos(aa) * rr + TC(np.maximum(yy, -.02))[1]], -1); up = np.stack([sin(aa), 0 * aa, cos(aa)], -1)
        x = sweep(f'cord{s}', q, [(.0042 * cos(w), .0042 * sin(w)) for w in np.linspace(0, 2 * pi, 6, endpoint=False)], 'cord', 'tail:t4', 'outfit', up=up, dens=.9); y = revolve(f'tassel{s}', [(.0045, .012), (.0085, .006), (.0095, -.004), (.0080, -.030), (.0100, -.050), (.0040, -.062), (3e-4, -.066)], q[-1], np.eye(3), 'boneb', 'tail:t4', 'outfit', 10)
        if s < 0: x.mirror, y.mirror = 'cord1', 'tassel1'
        add(x, y)
    # 옆 허리 갑옷: 깃털처럼 겹친 비늘판 세 줄
    for i in range(3):
        n = 4; y0 = .010 - i * .052; pair(panel(f'tasset{i}', T2, .47 + .035 * i, 1.16 - .035 * i, lambda u, y0=y0, i=i: y0 - .058 - .022 * tent(u, n) + .010 * u, y0, .026 + .001 * i, .0045, .0030, 16, 3, 'bone', {'pelvis': (.55, .30, .10)[i], 'hipUL': (.45, .70, .90)[i]}, relief=lambda u, v, x, y, i=i: (.022 * (1 - v) + .012 * i) * ss(-.04, .16, np.minimum(u, 1 - u)) + .0042 * sin(pi * np.mod(u * n, 1)) ** .5))

    # ───── 다리: 무릎 아래에서 조인 풍성한 비단 바지
    G, K = M['thigh'], M['shin']
    def leg(a, s, o): k = ss(.35, .47, s)[..., None]; return G(a, -s, o) * (1 - k) + K(a, mh.TH - s, o) * k
    puff = lambda a, s: (.0085 + .032 * np.exp(-((s - .415) / .095) ** 2) * (1 - .78 * np.maximum(cos(a), 0)) + .010 * ss(.05, .25, s)) * (1 - .55 * ss(.47, .54, s))
    def pants(u, v):
        a = u * 2 * pi + pi; s = lerp(.545, .030, v); gat = ss(.40, .52, s); o = puff(a, s) + (.0055 * sin(a * 7 + 27 * s) + .0035 * sin(a * 12 - s * 22)) * ss(.08, .4, s) * (1 - .75 * np.maximum(cos(a), 0) * ss(.34, .42, s) * ss(.56, .50, s)) + .0050 * sin(s * 88 + 2.5 * sin(a * 2 + 1)) * gat * (1 - ss(.52, .545, s)) * (1 - .7 * np.maximum(cos(a), 0)); p = leg(a, s, o); p[..., 0] = np.maximum(p[..., 0], .003); return p
    pair(sheet('pants', pants, np.linspace(0, 1, 29), np.linspace(0, 1, 20), 'silkd', 'body7', 'legs', .003, back=False, hem=(0, 0, 0, 0), dens=.7))
    pair(panel('poleyn', lambda a, y, o: leg(a, mh.TH - y, o + puff(a, mh.TH - y) + .0020), -.80, .80, lambda u: .006 - .070 * (1 - abs(2 * u - 1)) - .009, lambda u: .006 + .066 * (1 - abs(2 * u - 1)) + .009, .004, .006, .004, 12, 7, 'sage', {'knHL': 1}, 'legs', crown=.010, relief=lambda u, v, x, y: .009 * np.exp(-((u - .5) / .08) ** 2)))
    kn = lambda a, y, o: leg(a, mh.TH - y, o + puff(a, mh.TH - y) + .0020); pair(panel('kneetop', kn, -.42, .42, lambda u: .006 - .036 * (1 - abs(2 * u - 1)) - .006, lambda u: .006 + .035 * (1 - abs(2 * u - 1)) + .006, .0225, .0045, .003, 6, 4, 'bone', {'knHL': 1}, 'legs', crown=.004, gap=.012, relief=lambda u, v, x, y: .004 * (1 - abs(2 * u - 1)), dens=1.3))
    ko = kn(np.array(0.), np.array(.006), np.array(.0330)); kx = unit(kn(np.array(0.), np.array(.006), np.array(.05)) - ko); kr = unit(np.cross([0, 1, 0], kx)); KR = np.stack([kr, kx, np.cross(kr, kx)], 1); pair(revolve('kneeset', [(.0105, -.004), (.0108, .0015), (.0092, .0034), (.0078, .0022)], ko, KR, 'gold', {'knHL': 1}, 'legs', 12)); pair(revolve('kneegem', [(.0080, .0015), (.0060, .0050), (.0004, .0068)], ko, KR, 'gem', {'knHL': 1}, 'legs', 10))
    pair(ring('kneestrap', K, -.108, .0150, .014, .005, 'strap', {'knL': 1}, 'legs'))
    pair(sheet('wrap', lambda u, v: K(u * 2 * pi + pi, lerp(-.418, -.095, v), .0080), np.linspace(0, 1, 21), np.linspace(0, 1, 14), 'wrap', 'body', 'legs', .003, back=False, hem=(0, 0, 0, 0), dens=.75))
    pair(panel('greave', K, -.98, .98, lambda u: -.375 + .045 * abs(2 * u - 1) ** 1.3, lambda u: -.082 - .070 * abs(2 * u - 1) ** 1.2, .0150, .006, .005, 12, 9, 'bone', {'knL': 1}, 'legs', relief=lambda u, v, x, y: .009 * np.exp(-((u - .5) / .07) ** 2)))
    for k, y in enumerate((-.165, -.325)): pair(ring(f'shinstrap{k}', K, y, .0118, .013, .004, 'strap', {'knL': 1}, 'legs'))
    def clasp(nm, S, a, y, off, w, W, mod, up=.02): o = S(np.array(a), np.array(y), np.array(off)); pair(strapbuckle(nm, o, S(np.array(a + .1), np.array(y), np.array(off)) - S(np.array(a - .1), np.array(y), np.array(off)), S(np.array(a), np.array(y), np.array(off + up)) - o, w, W, mod, 'gold', th=.0024))
    clasp('ckknee', K, 1.75, -.108, .0200, .014, {'knL': 1}, 'legs'); clasp('ckshin0', K, 1.75, -.165, .0158, .013, {'knL': 1}, 'legs'); clasp('ckshin1', K, 1.75, -.325, .0158, .013, {'knL': 1}, 'legs')
    ft = foot(b); fl = b.H['floor']; s_ = ft[1]; xz = s_.V[:, [0, 2]]; dv = np.linalg.svd(xz - xz.mean(0))[2][0]; dv = dv * np.sign(dv[1]); lt = np.array([dv[1], -dv[0]]); tv = .5 - .5 * cos(s_.A['u'] * 2 * pi); g_ = np.linspace(0, 1, 21); mid = np.array([(lambda z: (z.min() + z.max()) / 2)((xz @ lt)[abs(tv - g) < .06]) for g in g_])
    for q in ft:                                                                                                          # 공용 장화 발을 얇은 밑창의 가벼운 신으로 고친다
        h = q.V[:, 1] - fl; t = tv if q is s_ else q.A['v']; x_ = q.V[:, [0, 2]] @ lt; m_ = np.interp(t, g_, mid); k = .40 * ss(.70, 1, t) + .10; q.V[:, [0, 2]] += np.outer((m_ - x_) * k, lt); q.V[:, 1] = fl + np.where(h < .030, h * .5, h - .015) + .016 * ss(.80, 1, t) ** 2; q.dens = .8
    pair(ft); FT, Lt = bootmap(ft[0])
    for k, (t, w_) in enumerate(((.42, .015), (.56, .013))):
        a = np.linspace(-1.52, 1.52, 11); q = FT(a, Lt(t), lerp(.0020, -.0015, ss(1.2, 1.52, abs(a)))); up = FT(a, Lt(t), .03) - FT(a, Lt(t), 0); pair(sweep(f'bootstrap{k}', q, [(-w_ / 2, 0), (w_ / 2, 0), (w_ * .44, .003), (-w_ * .44, .003)], 'strap', 'foot', 'legs', up=up)); pair(strapbuckle(f'ckfoot{k}', q[3] + unit(up[3]) * .003, q[4] - q[2], up[3], w_, 'foot', 'legs', 'gold', th=.0024))

    # ───── 어깨: 깃털 모양으로 겹친 작은 뼈 갑옷, 위로 선 칼깃
    S = M['shoulder']; ctr = -pi / 2
    def plume(name, da, t1, w, off, mat):
        """어깨 꼭대기에서 팔 쪽으로 내려오는 깃 하나"""
        wd = lambda u: w * ss(-.35, .40, u) * clamp(1 - u ** 2.4) ** .85 + .0010; S_ = lambda p, q, o: S(ctr + da + q / (.118 * sin(lerp(.10, t1, p)) + .022), lerp(.10, t1, p), o); return panel(name, S_, .02, 1, lambda u: -.5 * wd(u), lambda u: .5 * wd(u), off, .0040, .0028, 10, 3, mat, {'clL': .42, 'shUL': .58}, relief=lambda u, v, x, y: .0050 * np.exp(-((v - .5) / .16) ** 2) * (1 - .5 * u), dens=1.2)
    for k, (da, t1, w, off, mt) in enumerate(((-1.18, .92, .058, .0200, 'bone'), (1.18, .92, .058, .0200, 'bone'), (-.62, 1.14, .062, .0250, 'sage'), (.62, 1.14, .062, .0250, 'sage'), (0., 1.30, .066, .0300, 'bone'))): pair(plume(f'plume{k}', da, t1, w, off, mt))
    pair(revolve('boss', [(.0300, -.022), (.0315, -.006), (.0290, .0005), (.0245, .0028), (.0225, .0015), (.0170, .0045), (.010, .0075), (3e-4, .0085)], S(np.array(0.), np.array(0.), np.array(.036)), S.B, 'bone', {'clL': .5, 'shUL': .5}, 'armor', 16)); pair(revolve('bossg', [(.0105, .0065), (.0095, .0100), (.0050, .0120), (3e-4, .0125)], S(np.array(0.), np.array(0.), np.array(.036)), S.B, 'gold', {'clL': .5, 'shUL': .5}, 'armor', 10))
    c = S(np.array(ctr), np.array(.22), np.array(.030)); ax = np.stack([unit(np.array([.50, 0, -.36])), [0, 1, 0], unit(np.array([.36, 0, .50]))], 1)
    pair(blade('fin0', c + [.000, -.012, -.010], .150, 1.00, 1.52, .036, .0038, 'bonef', {'clL': .65, 'shUL': .35}, 'armor', nv=9, ax=ax, dens=1., n0=.6)); pair(blade('fin1', c + [.022, -.018, -.018], .112, .66, 1.22, .030, .0036, 'jadef', {'clL': .65, 'shUL': .35}, 'armor', nv=8, ax=ax, dens=1., n0=.6))

    # ───── 팔: 겹소매, 팔꿈치 아래에서 묶은 비단 소매, 뼈 팔뚝 갑옷
    F, U = M['farm'], M['uarm']; o_ = pi / 2
    def arm(a, s, o): r = np.minimum(U.rad(a, -s), .058) + o; p = np.stack([sin(a) * r, -s + 0 * a, cos(a) * r], -1) @ U.R.T + U.p; k = ss(.23, .33, s)[..., None]; return p * (1 - k) + F(a, mh.UA - s, o) * k
    def sleeve(u, v):
        a = u * 2 * pi + pi; s = lerp(.375, .040, v); puff = .019 * np.exp(-((s - .285) / .070) ** 2) + .008 * ss(.04, .16, s); g_ = ss(.24, .36, s); o = (.0065 + puff) * (1 - .5 * ss(.33, .37, s)) + (.0042 * sin(a * 6 + s * 24) + .0028 * sin(a * 10 - s * 34)) * ss(.06, .2, s) + .0045 * sin(s * 105 + 2.5 * sin(a * 2)) * g_; return arm(a, s, o)
    pair(sheet('sleeve', sleeve, np.linspace(0, 1, 37), np.linspace(0, 1, 21), 'silkd', 'body7', 'arms', .003, back=False, hem=(0, 0, 0, 0), dens=.8))
    def cap(u, v): a = u * 2 * pi + pi; s = lerp(.165 + .050 * np.maximum(cos(a - o_), 0) ** 2, .035, v); return arm(a, s, .013 + .19 * (s - .035) * (.7 + .3 * cos(a - o_)) + (.0055 * sin(a * 7 + 1) + .0025 * sin(a * 12)) * ss(.05, .16, s))
    pair(sheet('sleevecap', cap, np.linspace(0, 1, 37), np.linspace(0, 1, 8), 'silkw', 'body7', 'arms', .003, hem=(0, 0, 1, 0), dens=.8))
    pair(ring('armband', F, -.080, .0120, .013, .005, 'strap', {'elL': 1}, 'arms', 16)); pair(ring('armcord', F, -.066, .0155, .006, .005, 'gold', {'elL': 1}, 'arms', 18, dens=.6))
    pair(sheet('armwrap', lambda u, v: F(u * 2 * pi + o_ + pi, lerp(-.262, -.070, v), .0062), np.linspace(0, 1, 19), np.linspace(0, 1, 9), 'wrap', {'elL': 1}, 'arms', .003, back=False, hem=(0, 0, 0, 0), dens=.8))
    pair(panel('vamb', F, o_ - 1.18, o_ + 1.18, lambda u: -.248 + .034 * abs(2 * u - 1) ** 1.3, lambda u: -.032 - .082 * abs(2 * u - 1) ** 1.05, .0125, .0055, .0045, 12, 8, 'bone', {'elL': 1}, 'arms', relief=lambda u, v, x, y: .007 * np.exp(-((u - .5) / .07) ** 2) + .0045 * ss(.42, .66, v)))
    w2 = o_ + .95; ax2 = np.stack([F.R[:, 1], F.R @ [sin(w2), 0, cos(w2)], F.R @ [-cos(w2), 0, sin(w2)]], 1); c = F(np.array(o_ + .95), np.array(-.190), np.array(.012)); pair(blade('armfin', c, .215, .10, .46, .056, .0036, 'bonef', {'elL': 1}, 'arms', nv=9, ax=ax2, dens=1.1, n0=.30))
    for q in P[-2:]: q.N = -q.N; q.F = q.F[:, ::-1]                                                                          # 왼손잡이 틀이라 앞뒤가 뒤집혀 속이 보였다
    HD = M['hand']; pair(panel('handplate', HD, o_ - .80, o_ + .72, lambda u: -.078 - .012 * sin(pi * u), lambda u: -.014 - .010 * abs(2 * u - 1), .0045, .0042, .003, 9, 5, 'bone', {'wrL': 1}, 'arms', relief=lambda u, v, x, y: .0030 * np.exp(-((u - .5) / .12) ** 2)))
    pair(ring('cuff', F, -.250, .0070, .016, .0045, 'strap', {'elL': .6, 'wrL': .4}, 'arms', 18))
    # 손목 구슬
    a = np.linspace(0, 2 * pi, 13, endpoint=False); q = F(a, 0 * a - .236, .0115 + .012 * (abs(a - o_) < 1.25)); w1 = None
    for i, o in enumerate(q):
        if abs(a[i] - o_) > 1.3: mt = ('boneb', 'gold')[i % 2]; x = bead(f'wbead{i}', o, .0062, mt, {'elL': 1}, first[mt], 'arms'); pair(x); P[-1].mirror = first[mt]

    # ───── 목깃: 세운 비단 깃과 뼈 날개깃
    def col(a, y, o): t = (np.asarray(y) - .455) / .085; f = np.exp(-(np.minimum(a % (2 * pi), 2 * pi - a % (2 * pi)) / .9) ** 2); r1, r2 = lerp(.086, .068, clamp(t) ** .7) + .010 * clamp(t) ** 3, lerp(.080, .066, clamp(t) ** .7) + .010 * clamp(t) ** 3 + .006 * f; return np.stack([sin(a) * (r1 + o), y + 0 * a, cos(a) * (r2 + o) - .002], -1)
    add(sheet('collar', lambda u, v: (lambda a: col(a, lerp(.440 + .026 * abs(sin(a)), .532 - .040 * np.exp(-((np.minimum(a, 2 * pi - a)) / .75) ** 2), v), .0015 * sin(a * 9)))(lerp(.26, 2 * pi - .26, u)), np.linspace(0, 1, 31), np.linspace(0, 1, 5), 'silk', {'neck': .35, 'chest': .65}, 'hood', .004, hem=(1, 1, 0, 1)))
    pair(panel('gorget', col, .50, 1.90, lambda u: .458 + .012 * u, lambda u: .486 + .066 * u ** 1.4 * (1 - .55 * ss(.90, 1, u)), .0065, .0045, .0035, 12, 6, 'bone', {'neck': .3, 'chest': .7}, 'hood', relief=lambda u, v, x, y: .010 * v ** 2))

    # ───── 얼굴 가리개: 콧등에서 목깃 속으로 늘어지는 비단
    hf = b.T[(b.V[b.T][:, :, 1] > .47).all(1)]; tr = bvh(b.V, hf); ys = np.linspace(.44, .74, 121); Ag = np.linspace(0, 2 * pi, 121); R0 = np.zeros((121, 121))
    for i, y in enumerate(ys):
        for j, q in enumerate(Ag): h = tr.ray_cast((sin(q) * .3, y, cos(q) * .3 + .035), (-sin(q), 0, -cos(q)), .3); R0[i, j] = 0 if h[0] is None or abs(q - pi) < .45 else .3 - h[3]
    R0 = np.maximum(R0, np.stack([M['mask'].rad(Ag, np.full(121, y)) for y in ys])); R1 = R0.copy()
    for j in range(119, -1, -1): R1[j] = np.maximum(R0[j], R1[j + 1] - .0025 * .55)                                       # 턱 밑은 살에 붙지 않고 비스듬히 떨어진다
    dl = np.max([np.roll(R0, (i, j), (0, 1)) for i in (-1, 0, 1) for j in (-1, 0, 1)], 0); R1 = blur(np.maximum(blur(R1, 3.0, 2.4), dl), 1.0, 1.0)
    def veil(u, v):
        a = lerp(-2.95, 2.95, u); e = abs(a) / 1.95; yt = .622 - .030 * sin(pi * clamp(e / .55)) ** 1.3 * (e < .55) + .004 * ss(.45, .7, e) - .052 * ss(.72, 1.25, e); yb = .462 + .040 * ss(.10, .5, e); y = lerp(yb, yt, v); i = clamp((y - .44) / .30) * 120; j = np.minimum(np.floor(i).astype(int), 119); f = i - j; A = (a % (2 * pi)) / (2 * pi) * 120; k = np.minimum(np.floor(A).astype(int), 119); g = A - k; g2 = lambda q: q[j, k] * (1 - g) + q[j, k + 1] * g; h = lambda q: g2(q)
        r = (R1[j, k] * (1 - g) + R1[j, k + 1] * g) * (1 - f) + (R1[j + 1, k] * (1 - g) + R1[j + 1, k + 1] * g) * f; lo = 1 - ss(.50, .59, y); r = r + .0065 + (.0040 * sin(y * 210 + 9 * cos(a * 1.0)) * ss(-.45, .3, 1 - e) + .0030 * sin(y * 120 + a * 5)) * lo + .0012 * sin(a * 7 + y * 90) * (1 - lo); return np.stack([sin(a) * r, y, cos(a) * r + .035], -1)
    v_ = sheet('veil', veil, np.linspace(0, 1, 39), np.r_[np.linspace(0, .94, 13), .975, 1], 'veil', None, 'mask', .0028, hem=(1, 1, 0, 1), dens=1.35)
    ix = b.names.index
    for q in v_: y = q.V[:, 1]; f_ = ss(.02, .09, q.V[:, 2]); k = ss(lerp(.482, .468, f_), lerp(.560, .522, f_), y); q.W = np.zeros((len(y), len(b.names))); q.W[:, ix('head')] = k; q.W[:, ix('neck')] = (1 - k) * .6; q.W[:, ix('chest')] = (1 - k) * .4
    add(v_)

    # ───── 삿갓: 엮은 겉과 안, 옻칠한 테두리, 꼭대기 장식, 빛나는 테와 양옆 띠
    ct, st = np.cos(TILT), np.sin(TILT); HRm = np.array([[1, 0, 0], [0, ct, st], [0, -st, ct]])                             # 앞 챙이 들린다
    hy = lambda r: .172 * (1 - clamp(r / HR)) ** 1.62 + .020 * (1 - clamp(r / HR)) - .010 * ss(.86, 1, r / HR)
    hp = lambda a, r, o=0: np.stack([sin(a) * r, hy(r) + o + .0025 * sin(a * 3 + 1) * (r / HR) ** 2, cos(a) * r], -1) @ HRm.T + HC
    hat = sheet('hat', lambda u, v: hp(u * 2 * pi, lerp(HR, .010, v)), np.linspace(0, 1, 49), np.r_[0, .05, .13, .25, .40, .56, .72, .87, 1], 'straw', {'head': 1}, 'hood', .0055, hem=(0, 0, 0, 0))
    for q in hat[:2]: X = (q.V - HC) @ HRm; q.uv = np.stack([X[:, 0], -X[:, 2]], -1) * 1.06; q.A['ang'] = q.A['u'] * 2 * pi; q.A['rad'] = np.hypot(X[:, 0], X[:, 2]); q.dens = .95 if q is hat[0] else .55
    for q in hat[2:]: q.A['ang'] = q.A['u'] * 2 * pi; q.A['rad'] = np.full(len(q.V), HR); q.dens = .3
    add(hat)
    hf = b.T[(b.V[b.T][:, :, 1] > .60).all(1)]; X = (b.V[np.unique(hf)] - HC) @ HRm; r = np.hypot(X[:, 0], X[:, 2]); gap = (hy(r) - .0055 - X[:, 1])[r < HR].min(); assert gap > .012, f'머리가 삿갓을 뚫는다 {gap:.4f}'
    a = np.linspace(0, 2 * pi, 48, endpoint=False); add(sweep('hatglow', hp(a, HR + .0005, -.0025), [(.0034, .0012), (.0018, .0058), (-.0018, .0058), (-.0034, .0012)], 'glow', {'head': 1}, 'hood', up=np.stack([sin(a), 0 * a, cos(a)], -1), closed=True, dens=.5))
    add(revolve('hattop', [(.030, -.020), (.0335, -.008), (.0310, -.002), (.0200, .006), (.0150, .010), (.0135, .016), (.0165, .022), (.0125, .031), (.0045, .038), (3e-4, .040)], hp(np.array(0.), np.array(0.)), HRm, 'bone', {'head': 1}, 'hood', 16))
    # 머리를 감싼 비단 두건: 삿갓은 그 위의 테에 얹힌다
    SK = M['skull']; band = lambda u, v: SK(-u * 2 * pi, lerp(1.04 + .10 * abs(sin(u * pi)), .02, v), .0125 + .0018 * sin(u * 2 * pi * 5 + v * 9) * (1 - v))
    add(sheet('hatband', band, np.linspace(0, 1, 29), np.linspace(0, 1, 6), 'silkd', {'head': 1}, 'hood', .003, back=False, hem=(0, 0, 1, 0), dens=.6))
    rr = .106; a = np.linspace(0, 2 * pi, 24, endpoint=False); add(sweep('hatrest', hp(a, rr, -.020), [(.015, 0), (.015, .005), (-.015, .005), (-.015, 0)], 'strap', {'head': 1}, 'hood', up=hp(a, rr + .02, -.020) - hp(a, rr, -.020) + [0, .004, 0], closed=True, dens=.5))
    # 턱끈
    for s in (1, -1):
        t = np.linspace(0, 1, 12); q = spline(np.array([[.085, .742, .040], [.093, .690, .060], [.092, .630, .072], [.080, .575, .085], [.048, .535, .118], [.0, .520, .134]]), t) * [s, 1, 1]; x = sweep(f'chin{s}', q, [(.0032 * cos(w), .0032 * sin(w)) for w in np.linspace(0, 2 * pi, 5, endpoint=False)], 'cord', {'head': 1}, 'hood', up=unit(q - [0, .62, .05]), dens=.8); x.mirror = None if s > 0 else 'chin1'; add(x)
    # 띠: 챙 안쪽에 묶여 늘어진 빛나는 비단
    ra, rb = 1.02, HR - .028; o = hp(np.array(ra), np.array(rb), -.006); yB = .375; ex = unit(np.array([cos(ra), 0, -sin(ra)]))
    def rib(u, v): y = lerp(o[1] - .004, yB + .030 * (1 - abs(2 * u - 1)) * -1, v); w = lerp(.0105, .0165, v); return np.stack([o[0] + ex[0] * (2 * u - 1) * w, y, o[2] + ex[2] * (2 * u - 1) * w], -1) + np.outer((.010 * sin(v * 7) * v).ravel(), [sin(ra), 0, cos(ra)]).reshape(u.shape + (3,))
    TAILS.append(('t5', 'head', o, o * [1, 0, 1] + [0, yB, 0])); TAILS.append(('t6', 'head', o * [-1, 1, 1], o * [-1, 0, 1] + [0, yB, 0]))
    r_ = sheet('ribbon', lambda u, v: rib(1 - u, v), np.linspace(0, 1, 5), np.linspace(0, 1, 13), 'glowsilk', None, 'hood', .0022, hem=(1, 1, 0, 1), dens=.8)
    for q in r_:
        k = clamp((o[1] - q.V[:, 1]) / (o[1] - yB)) * 3; s0 = ss(.0, .5, k); w0 = clamp(1 - ss(.55, 1.45, k)); w2 = ss(1.55, 2.45, k); q.W = np.zeros((len(k), len(b.names)))
        for n, w in zip(('head', 't5_0', 't5_1', 't5_2'), (1 - s0, s0 * w0, s0 * (1 - w0 - w2), s0 * w2)): q.W[:, ix(n)] = w
        z = flip_x(q); z.W = q.W.copy(); z.W[:, [ix(f't6_{i}') for i in range(3)]] = q.W[:, [ix(f't5_{i}') for i in range(3)]]; z.W[:, [ix(f't5_{i}') for i in range(3)]] = 0; add(q, z)
    pair(revolve('ribknot', [(3e-4, .012), (.008, .009), (.0115, .001), (.009, -.008), (3e-4, -.011)], o + [0, -.004, 0], np.eye(3), 'gold', {'head': 1}, 'hood', 8))
    add(revolve('hairtie', [(.0125, -.010), (.0165, -.008), (.0172, .0), (.0165, .008), (.0125, .010)], TIE, np.eye(3), 'gold', {'head': 1}, 'hood', 12))
    # ───── 점검: 자락 자리, ±1m, 긴 변
    TAILS.sort(key=lambda t: t[0])
    for n, par, a, z in TAILS: x = a[0] - (B[par].p[0]); assert (abs(x) >= .11) == (n in ('t2', 't3', 't5', 't6')), (n, a)
    for q in P:
        assert abs(q.V).max() < .995, f'{q.name} 가 1m 를 넘는다 {abs(q.V).max(0)}'
        e = max(np.linalg.norm(q.V[q.F[:, i]] - q.V[q.F[:, (i + 1) % 3]], axis=1).max() for i in range(3)); assert e < .22, f'{q.name} 변이 길다 {e:.2f}'
    b.worn = P; finish.b = b; return P

def under(b):
    import skin
    by = {p.name: p for p in b.worn}; return skin.lean(b, [by['vest'], by['pants'], by['wrap']], sleeve=[by['sleeve'], by['armwrap']])

# ───────────────────────── 재질 ─────────────────────────
HAIR = (.014, .017, .019); IRIS = (.10, .95, .46); SKIN = dict(scar=0., beard=0., brow=.92, strands=1., ring=.30, tone=(.520, .325, .240), lips=(.36, .15, .13))
SUIT = (.0115, .0175, .0175); GLOVE = (.016, .022, .021); EMIT = {'outfit': 2.2, 'skin': 2.6}
rgb = lambda *a: np.array(a, float)
TEAL, PALE, SAGE, BONE = rgb(.0115, .0235, .0245), rgb(.330, .350, .285), rgb(.155, .215, .165), rgb(.560, .535, .440)

def waves(x, y, R):
    """물결 비늘(청해파) 무늬: 겹친 동심원. 0~1 과 원 중심까지의 거리"""
    j = np.floor(y / (R * .5)); best = np.full(x.shape, 9.); done = np.zeros(x.shape, bool)
    for k in (-1, 0, 1, 2):
        r = j + 1 - k; cx = (np.round(x / (2 * R) - .5 * np.mod(r, 2)) + .5 * np.mod(r, 2)) * 2 * R; d = np.hypot(x - cx, y - (r - 1) * R * .5) / R; m = (d < 1) & ~done; best[m] = d[m]; done |= m
    best = np.where(done, best, 1.); return .5 + .5 * np.cos(best * 2 * pi * 3), best

def silk(c, m, tint, rough=.40, R=.030, fig=1., band=None, bw=.011):
    """비단: 결이 고운 광택, 광택 차이로만 보이는 물결 무늬, 가장자리의 다른 색 단"""
    P, d, ao = c['P'], c['d'], c['ao']; T = np.asarray(tint, float); a, b = c['su'], c['sv']; n1 = fbm(P, 9, 3, 2); slub = noise(np.stack([a * 90, b * 1100, 0 * a], -1), 1, 4); warp = noise(np.stack([a * 1300, b * 60, 0 * a], -1), 1, 5); w, dist = waves(a, np.where(P[..., 1] < .045, -b, b), R); worn = ss(.30, .55, fbm(P, 14, 3, 9)); f = ss(.25, .75, w) * fig * (.35 + .65 * worn)
    col = T * (.72 + .46 * n1 + .16 * (slub - .5) + .10 * (warp - .5) + .50 * f)[..., None]; crease = ss(.60, .92, 1 - abs(fbm(P * [1, .38, 1], 17, 3, 12) * 2 - 1)); r = rough + .10 * (n1 - .5) + .10 * (slub - .5) - .15 * f + .06 * crease
    fold = 1 - abs(fbm(P * [1, .30, 1], 11, 2, 23) * 2 - 1); h = .00007 * (slub + warp) + .00013 * f + .0030 * (fbm(P * [1, .35, 1], 15, 3, 3) - .5) + .0009 * crease + .0030 * ss(.55, 1, fold); col = col * (.86 + .24 * ss(.4, 1, fold))[..., None]
    if band is not None:
        e = ss(bw + .0006, bw - .0006, d); col = m.mix(col, np.asarray(band, float) * (.75 + .4 * n1 + .2 * (slub - .5))[..., None], e); h += .0006 * e - .0005 * np.exp(-((d - bw) / .0011) ** 2); r = lerp(r, .46, e)
    inn = c['inn'][..., None]; col = col * (1 - .35 * inn); col = col * (.34 + .66 * ss(.10, .85, ao))[..., None]; dust = ss(-.55, -.95, P[..., 1]) * (.2 + .8 * n1); col = m.mix(col, rgb(.075, .072, .060), clamp(dust * .28)); return dict(col=np.maximum(col, 0), rough=clamp(r + .2 * dust, .22, 1), metal=0 * d, h=h)

def lacquer(c, m, tint, rough=.27, crack=1., border=True, under=(.060, .050, .036)):
    """뼈에 올린 옻칠: 잔금, 모서리에서 벗겨진 바탕, 홈에 고인 때"""
    P, d, ao = c['P'], c['d'], c['ao']; T = np.asarray(tint, float); n1 = fbm(P, 16, 4, 1); n3 = fbm(P, 210, 2, 8); grain = noise(P * [420, 60, 420], 1, 3); big = np.minimum(c['L'], c['H']) > .040
    col = T * (.80 + .30 * n1 + .10 * (grain - .5) + .06 * (n3 - .5))[..., None]; cr = ss(.955, .995, 1 - abs(fbm(P, 46, 3, 15) * 2 - 1)) * ss(.42, .62, fbm(P, 13, 3, 6)) * crack; col = m.mix(col, T * rgb(.30, .25, .20), cr * .75)
    chip = ss(.0024, .0004, d + (n1 - .5) * .0045) * ss(.3, .6, ao); col = m.mix(col, rgb(*under) * (.7 + .6 * n3)[..., None], clamp(chip * .9)); dirt = clamp((.74 - ao) * 1.7) * (.55 + .7 * n1); col = m.mix(col, T * rgb(.20, .18, .14), clamp(dirt)); st = ss(.60, .80, fbm(P * [1, .5, 1], 28, 3, 22)) * .16; col = m.mix(col, T * rgb(.62, .52, .36), st)
    r = rough + .10 * (n1 - .5) + .10 * (n3 - .5) + .30 * chip + .30 * clamp(dirt) + .2 * cr; h = .00030 * (n1 - .5) - .00025 * cr - .00040 * chip + .00005 * grain
    if border: g_ = m.g(d, .0072, .0009) * big; h -= .0007 * g_; col = m.mix(col, T * rgb(.16, .20, .17), clamp(g_ * .85)); r = r + .2 * g_
    return dict(col=np.maximum(col, 0), rough=clamp(r, .12, 1), metal=0 * d, h=h)

def feather(c, m, tint, glow=0.):
    """칼깃: 심에서 비스듬히 갈라지는 깃가지를 새긴 얇은 날. glow 면 가장자리와 심이 빛난다"""
    q = lacquer(c, m, tint, .24, .6, border=False); th = c['u'] * 2 * pi; x = cos(th); v = c['v']; e = 1 - abs(x); barb = np.mod((c['sv'] - abs(x) * .030) / .0092, 1); ln = np.exp(-((barb - .5) / .10) ** 2) * ss(.08, .22, abs(x)) * ss(.02, .10, e); ra = np.exp(-(x / .055) ** 2); vane = np.floor((c['sv'] - abs(x) * .030) / .0092); tone = np.random.default_rng(5).random(4096)[vane.astype(int) & 4095]
    q['col'] = q['col'] * (.86 + .24 * tone)[..., None]; q['col'] = m.mix(q['col'], np.asarray(tint) * .28, clamp(ln * .75)); q['h'] += -.0005 * ln + .0009 * ra; q['rough'] += .15 * ln
    q['col'] = q['col'] * lerp(.62, 1.05, ss(0, .35, v))[..., None]
    if glow: n = fbm(c['P'], 26, 3, 4); k = ss(.10, .0, e) * 1.0 + .55 * np.exp(-(x / .035) ** 2) + .16 * ln; q['emi'] = MINT * (glow * (k * (.55 + .6 * n) + .018 + .07 * ss(.5, 1, v)) * ss(.02, .22, v))[..., None]
    return q

def straw(c, m):
    """엮은 삿갓: 반지름이 커질수록 갈라지는 날줄과 위아래로 엇갈리는 씨줄"""
    P, ao, r, a = c['P'], c['ao'], c['rad'], c['ang']; w = .0100; N = 20 * 2 ** np.clip(np.floor(np.log2(np.maximum(r, .004) * 2 * pi / (20 * .0088))), 0, 3); i = a / (2 * pi) * N; j = r / w; ii, jj = np.floor(i), np.floor(j); fi, fj = i - ii, j - jj; over = np.mod(ii + jj, 2); T = np.random.default_rng(9).random(8192); hr = T[(ii * 31 + N * 7).astype(int) & 8191]; hc = T[(jj * 57 + np.floor(i / 7 + T[jj.astype(int) & 8191] * 9) * 13 + 991).astype(int) & 8191]
    bump = lambda f, k: np.sin(pi * clamp(f)) ** .55 * (.62 + .38 * k); radial = bump(fi, sin(pi * fj)) * over; circ = bump(fj, sin(pi * fi)) * (1 - over); top = np.where(over > 0, radial, circ); tone = np.where(over > 0, hr, hc); fib = noise(np.stack([np.where(over > 0, fi, fj) * 9, np.where(over > 0, r * 60, a * 14), tone * 50], -1), 1); n = fbm(P, 9, 3, 3)
    col = m.mix(rgb(.330, .262, .150) + 0 * P, rgb(.600, .520, .350), clamp(.30 + .55 * (tone - .3) + .3 * (n - .5))) * (.72 + .35 * fib)[..., None]; gapk = ss(.42, .10, top); col = m.mix(col, rgb(.050, .036, .020), gapk * .92); wet = ss(.55, .75, fbm(P, 7, 3, 8)); col = col * (1 - .28 * wet)[..., None]
    h = .0011 * top + .0001 * fib; rough = .62 + .18 * gapk - .12 * fib * (1 - gapk)
    rb = ss(HR - .0150, HR - .0142, r); lac = rgb(*TEAL) * 1.2 * (.8 + .4 * n)[..., None]; col = m.mix(col, lac, rb); rough = lerp(rough, .25, rb); h = lerp(h, .0016, rb); sp = np.exp(-(np.minimum(np.mod(a / (2 * pi) * 24, 1), 1 - np.mod(a / (2 * pi) * 24, 1)) / 24 * 2 * pi * r / .0016) ** 2) * ss(HR - .024, HR - .021, r); col = m.mix(col, rgb(.42, .30, .13), clamp(sp)); h += .0006 * sp    # 테두리 옻칠과 감친 실
    inn = c['inn']; spoke = np.exp(-((np.minimum(np.mod(a / (2 * pi) * 12, 1), 1 - np.mod(a / (2 * pi) * 12, 1)) / 12 * 2 * pi * r) / .0030) ** 2) * inn; col = m.mix(col * (1 - .45 * inn)[..., None], rgb(.10, .070, .035), clamp(spoke)); h += .0016 * spoke; col = col * (.45 + .55 * ss(.1, .85, ao))[..., None]; return dict(col=col, rough=clamp(rough), metal=0 * r, h=h)

def material(mt, c, m):
    if mt == 'silk': return silk(c, m, TEAL, .60, band=TEAL * 2.6 + .010)
    if mt == 'silkd': return silk(c, m, rgb(.0150, .0270, .0265), .60, R=.026, fig=.8)
    if mt == 'silkw': return silk(c, m, PALE, .52, fig=.7, band=TEAL * 1.5)
    if mt == 'sash': return silk(c, m, SAGE * .80, .52, R=.018, fig=1., band=TEAL * 1.6, bw=.009)
    if mt == 'veil': return silk(c, m, PALE * rgb(.86, .90, .92), .52, R=.014, fig=.45, band=SAGE * .55, bw=.0075)
    if mt in ('bone', 'boneb'): return lacquer(c, m, BONE, border=mt == 'bone')
    if mt == 'sage': return lacquer(c, m, SAGE, .24, under=(.32, .30, .24), crack=.5)
    if mt == 'lacq': return lacquer(c, m, rgb(.0125, .0235, .0230), .20, under=(.16, .15, .11), crack=.4)
    if mt == 'gold': q = m.steel(c, .50, .80, (1, .70, .32), border=False, soot=.75); q['rough'] -= .06; return q
    if mt == 'bonef': return feather(c, m, BONE * .96)
    if mt == 'sagef': return feather(c, m, SAGE)
    if mt == 'jadef': return feather(c, m, rgb(.045, .300, .175), 1.)
    if mt == 'boot': q = m.leather(c, (.017, .022, .021), .42); return q
    if mt == 'straw': return straw(c, m)
    P, ao = c['P'], c['ao']; n = fbm(P, 60, 3, 2)
    if mt == 'wrap':                                                                                                      # 감은 아마 띠: 겹친 줄마다 그늘, 굵은 올
        a, b = c['su'], c['sv']; w = .5 + .5 * sin(a * 2 * pi / .0042) * sin(b * 2 * pi / .0042); n1 = fbm(P, 14, 4, 5); y = c['v'] * c['H'] + .009 * sin(c['u'] * 2 * pi); per = c['H'] / np.maximum(np.round(c['H'] / .0235), 1); f = np.mod(y / per, 1); ed = np.exp(-(np.minimum(f, 1 - f) / .07) ** 2); T = rgb(.105, .125, .108); col = T * (.68 + .5 * n1 + .28 * (w - .5) + .25 * (n - .5))[..., None]; col = m.mix(col, T * .22, clamp(ed * .85)); low = ss(-.55, -.93, P[..., 1]) * (.3 + n1); col = m.mix(col, rgb(.085, .075, .058), clamp(low * .4)); col = col * (.40 + .60 * ss(.1, .85, ao))[..., None]; return dict(col=col, rough=.82 - .06 * w, metal=0 * n, h=.00028 * w - .0010 * ed + .0012 * (fbm(P, 24, 3, 3) - .5))
    if mt == 'cord': t = np.mod(c['sv'] / .0085 + c['u'] * 2, 1); k = abs(sin(t * pi)); col = m.mix(rgb(.045, .080, .065) + 0 * P, rgb(.40, .47, .37), k * (.6 + .4 * n)); return dict(col=col * (.4 + .6 * ao)[..., None], rough=.52 + 0 * n, metal=0 * n, h=.0010 * k)
    if mt == 'glow': return dict(col=rgb(.10, .42, .27) + 0 * P, rough=.4 + 0 * n, metal=0 * n, h=0 * n, emi=MINT * (.62 + .35 * n)[..., None])
    if mt == 'glowsilk': q = silk(c, m, rgb(.045, .170, .115), .46, R=.010, fig=.8); e = np.minimum(c['su'], c['L'] - c['su']); q['emi'] = MINT * ((.13 + .62 * ss(.0052, .0022, e) + .28 * ss(.80, 1, c['v'])) * (.8 + .4 * n))[..., None]; return q
    if mt == 'gem': v = c['v']; s = ss(.55, .9, fbm(P, 130, 3, 6)); return dict(col=rgb(.04, .30, .18) + 0 * P, rough=.08 + 0 * n, metal=0 * n, h=0 * n, emi=MINT * (.26 + .75 * ss(.35, 1, v) + .35 * s)[..., None])
    raise ValueError(mt)

def _skin(c, b, *a, **k):
    """공용 피부 그림에서 제피라 얼굴에 맞지 않는 뺨의 주근깨 얼룩을 덜어낸다"""
    P = c['P']; x = abs(P[..., 0]); q = _skin0(c, b, *a, **k)
    X = P.copy(); X[..., 0] = x; f = .35 * ss(.72, .80, noise(P, 260, 11)) * np.exp(-(((X - [.03, .61, .14]) / [.05, .03, .05]) ** 2).sum(-1)); ao = (.62 + .38 * ss(.05, .8, c['ao']))[..., None]; q['col'] = np.maximum((q['col'] / ao - rgb(.30, .14, .09) * f[..., None]) / (1 - f[..., None]), 0) * ao; return q
_skin0, mats.skin = mats.skin, _skin

def finish(out, c, pid, parts, m):
    """부품 고유의 그림: 비단 가장자리의 빛, 가슴의 V 홈, 팔뚝과 정강이의 홈, 가리개의 두 줄"""
    c = {k: np.nan_to_num(z) for k, z in c.items()}; name = np.array([p.name for p in parts]); u, v, d, P = c['u'], c['v'], c['d'], c['P']; n = m.fbm(P, 40, 3, 2); sel = lambda pre: np.isin(pid, [i for i, q in enumerate(name) if q.startswith(pre) and not q.endswith(('_in', '_hem'))])
    def groove(k, x, w, lo, hi, t, e=1.):
        """폭 w 의 빛나는 홈. x 홈 가운데까지의 거리, t 길이 방향 위치(lo~hi)"""
        end = ss(lo - .015, lo + .015, t) * ss(hi + .015, hi - .015, t); gl = np.where(k, ss(1.25, .75, (x / w) ** 2) * end, 0); lip = np.where(k, m.g(abs(x), w * 1.7, w * .32) * end, 0)
        out['h'] += .0007 * lip - .0018 * gl; out['col'] = m.mix(out['col'], out['col'] * .35, clamp(lip * .7)); out['col'] = m.mix(out['col'], rgb(.03, .16, .10), gl); out['rough'] = lerp(out['rough'], .35, gl); out['emi'] += MINT * (gl * (.62 + .5 * n) * e)[..., None]
    x = (u - .5) * c['L']
    groove(sel('crest3'), (v - .56) * c['H'] * (1.1 - .5 * u), .0024, .10, .86, u, 1.15); groove(sel('vamb') & ~sel('vamb2'), x, .0030, .16, .84, v); groove(sel('greave') & ~sel('greave2'), x, .0034, .14, .84, v)
    for pre, at in (('skirt_back', .0165), ('skirt_front', .0150), ('skirt_side', .0150)):                               # 자락 가장자리를 따라 흐르는 빛
        k = sel(pre); hem = np.minimum(np.minimum(c['su'], c['L'] - c['su']), c['H'] - c['sv']); e = np.where(k, m.g(hem, at, .0016) * ss(.06, .16, c['sv']), 0) * (.55 + .8 * ss(.30, .65, n)); out['h'] += .0005 * e; out['col'] = m.mix(out['col'], rgb(.10, .40, .26), clamp(e)); out['emi'] += MINT * (e * .85)[..., None]
    for pre in ('lapR', 'lapL'): k = sel(pre); e = np.where(k, m.g(d, .0140, .0010), 0); out['col'] = m.mix(out['col'], rgb(.36, .26, .11), clamp(e * .8))
    k = sel('veil'); a = lerp(-2.95, 2.95, u); y = P[..., 1]                                                               # 가리개: 뺨의 송곳니 무늬 두 쌍
    for ctr, y0, y1, w in ((.64, .604, .566, .0034), (.80, .600, .574, .0026)): t = clamp((y0 - y) / (y0 - y1)); xx = (abs(a) - ctr + .10 * t) * .10; gl = np.where(k, ss(1.2, .7, (xx / (w * (1 - .75 * t) + 2e-4)) ** 2) * ss(y1 - .002, y1 + .002, y) * ss(y0 + .002, y0 - .001, y), 0); out['col'] = m.mix(out['col'], rgb(.06, .30, .19), gl); out['emi'] += MINT * (gl * .8)[..., None]
    k = sel('vamp') ; q = v + .05 * abs(2 * u - 1) ** 2; e = np.where(k, ss(.775, .785, q), 0); out['col'] = m.mix(out['col'], rgb(.014, .026, .025) * (.8 + .4 * n)[..., None], e); out['rough'] = lerp(out['rough'], .38, e); ln = np.where(k, m.g(q, .780, .0075), 0); out['h'] += .0009 * e + .0008 * ln; out['col'] = m.mix(out['col'], SAGE * 1.3, clamp(ln * .95))   # 신코: 옻칠 덧댐
    k = sel('vamp') & (v > .79); e = np.where(k, m.g((u - .36) * c['L'], 0, .0022), 0); out['h'] -= .0022 * e; out['col'] = m.mix(out['col'], rgb(.006, .008, .008), clamp(e * .9))                                                       # 엄지가 갈라진 신코
    k = sel('pants'); a = abs(np.mod(u * 2 * pi + pi, 2 * pi) - pi / 2); w = a * .072; e = np.where(k, ss(.0118, .0108, w), 0); l1 = np.where(k, m.g(w, .0118, .0011), 0); dm = np.where(k, ss(.9, .6, abs(w) / .0075 + abs(np.mod(c['sv'] / .030, 1) - .5) * 2), 0); out['col'] = m.mix(out['col'], SAGE * (.55 + .5 * n)[..., None], e * .9); out['col'] = m.mix(out['col'], PALE * 1.05, clamp(dm * .85)); out['col'] = m.mix(out['col'], rgb(.36, .25, .10), clamp(l1 * .9)); out['h'] += .0005 * e + .0004 * l1   # 바지 옆선의 무늬 단
    k = sel('tasset'); f = np.mod(u * 4, 1); gap = np.minimum(f, 1 - f) * c['L'] / 4; gl = np.where(k & (u > .06) & (u < .94), m.g(gap, 0, .0014), 0); out['h'] -= .0016 * gl; out['col'] = m.mix(out['col'], rgb(.020, .026, .022), clamp(gl * 1.1))          # 비늘 사이의 틈과 꿰맨 끈
    for dx in (-.0065, .0065): lc = np.where(k, ss(.0030, .0020, abs((f - .5) * c['L'] / 4 - dx)) * ss(.0095, .0085, abs(c['H'] * (1 - v) - .013)), 0); out['h'] += .0011 * lc; out['col'] = m.mix(out['col'], rgb(.045, .135, .095) * (.5 + .7 * abs(np.sin(c['sv'] / .0052 * pi)))[..., None], lc); out['rough'] = lerp(out['rough'], .7, lc)
    k = sel('crest') | sel('plume'); ct = np.where(sel('crest'), .56, .5); y_ = abs(v - ct) * c['H']; bp = np.mod((c['su'] - y_ * 1.1) / .0088, 1); ln = np.where(k, m.g(bp, .5, .11) * ss(.0028, .0050, y_) * ss(.0030, .0055, d), 0); out['h'] -= .0005 * ln; out['col'] = m.mix(out['col'], out['col'] * .30, clamp(ln * .8))      # 깃 모양 판에 새긴 깃가지
    for pre, st in (('vamb', .0135), ('greave', .0170), ('poleyn', .0125), ('handplate', .0090)): k = sel(pre); y_ = abs(u - .5) * c['L']; bp = np.mod((c['sv'] - y_ * .9) / st, 1); ln = np.where(k, m.g(bp, .5, .07) * np.where(pre == 'handplate', ss(.0015, .0030, y_) * ss(.0030, .0045, d), ss(.0085, .0110, y_) * ss(.0085, .0105, d) * ss(.024, .030, np.minimum(c['sv'], c['H'] - c['sv']))), 0); out['h'] -= .0006 * ln; out['col'] = m.mix(out['col'], out['col'] * .32, clamp(ln * .8))
    k = sel('breast'); e = np.where(k, m.g(d, .0068, .0013), 0); out['h'] += .0007 * e; out['col'] = m.mix(out['col'], rgb(.42, .29, .12), clamp(e)); out['metal'] = lerp(out['metal'], 1., clamp(e)); out['rough'] = lerp(out['rough'], .34, clamp(e))                                                                                  # 가슴판의 금선
    # ── 마감: 금실 자수, 금줄 상감, 봉제선, 신과 장갑
    of = lambda *pre: sum(sel(q).astype(float) for q in pre); su, sv, L, H = c['su'], c['sv'], c['L'], c['H']; gold = (.44, .30, .12); hem = H - sv
    for pre, hh, R in (('skirt_back2', .200, .034), ('skirt_side', .150, .036), ('skirt_back', .160, .036), ('skirt_front', .110, .036)):
        k = of(pre) - (of('skirt_back2') if pre == 'skirt_back' else 0) - (of('skirt_side2') if pre == 'skirt_side' else 0); ed = np.minimum(np.minimum(su, L - su), hem); m.waveband(out, c, k * ss(.0215, .0235, ed) * ss(hh, hh * .55, hem + .03 * (n - .5)), x, hem, R, gold if pre in ('skirt_back2', 'skirt_side') else (.16, .22, .16), metal=.6 if pre in ('skirt_back2', 'skirt_side') else 0); m.seam(out, c, k * ss(.05, .08, sv), ed - .0225, np.where(hem < np.minimum(su, L - su), su, sv), 0, w=.0011, depth=.0006)
    k = of('sleevecap'); m.waveband(out, c, k * ss(.0135, .0150, hem * 0 + sv) * ss(.050, .036, sv), x, sv, .022, (.17, .24, .17), metal=0); m.seam(out, c, k * (sv > .014), sv - .053, su, .0040, (.25, .20, .10), .007)
    k = of('sleeve') - of('sleevecap'); a = abs(np.mod(u * 2 * pi + pi, 2 * pi) - pi / 2); w = a * .062; e = k * ss(.0098, .0088, w); dm = k * ss(.9, .6, abs(w) / .0062 + abs(np.mod(sv / .026, 1) - .5) * 2); out['col'] = m.mix(out['col'], SAGE * (.50 + .5 * n)[..., None], e * .85); out['col'] = m.mix(out['col'], PALE, clamp(dm * .8)); m.inlay(out, c, k, w - .0100, .0009)                                      # 소매 옆선의 무늬 단
    k = of('vest'); m.seam(out, c, k * (P[..., 1] < .24), abs(abs(u - .5) - .16) * L, sv, .0042, (.10, .14, .12), .007); m.seam(out, c, k * (v < .8), abs(u - .5) * L * 1. - .0, sv, .0042, (.10, .14, .12), .007)
    for pre, at in (('vamb', .0112), ('greave', .0118), ('gorget', .0100), ('poleyn', .0112), ('kneetop', .0065), ('buckle', .0085), ('tasset', .0060), ('scap', .0065), ('breast', .0120)): m.inlay(out, c, of(pre), d - at, .0010)
    k = of('vamp'); e_ = np.minimum(su, L - su); m.seam(out, c, k * (v < .77), e_ - .0085, sv, 0); m.seam(out, c, k * ss(.02, .03, e_) * (v < .77), sv - .100, su, .0040, (.20, .17, .10), .007); out['col'] = m.mix(out['col'], out['col'] * .5, clamp(k * ss(.014, .003, e_)))
    k = of('sole'); s_ = u * L; lug = ss(.30, .42, abs(np.mod(s_ / .0135, 1) - .5)) * ss(.55, .42, v) * k; out['h'] -= .0018 * lug; out['col'] = m.mix(out['col'], out['col'] * .3, clamp(lug * .8)); m.inlay(out, c, k, (v - .78) * H, .0010, (.40, .30, .16))
    m.gloved(out, c, of('glove'), finish.b.B, (.20, .24, .17), (.030, .042, .036))
    k = sel('scap'); X = 2 * u - 1
    for x0 in (-.55, .55): e = np.where(k, m.g((X - x0 * ss(-.1, .6, v)) * c['L'] / 2, 0, .0015) * ss(.12, .24, v) * ss(.90, .80, v), 0); out['h'] -= .0010 * e; out['col'] = m.mix(out['col'], BONE * rgb(.10, .13, .11), clamp(e * .9))
    groove(k, X * c['L'] / 2, .0022, .18, .70, v)

def hair(b):
    """삿갓 밑으로 흘러내린 머리: 옆머리, 앞의 몇 가닥, 목덜미"""
    D = b.M['skull']; rng = np.random.default_rng(4); out = []
    def lock(a, t, L, w, fwd, var=.2, down=1., seg=6):
        r = D(np.array(a), np.array(t), .006); o = unit(r - D.c0); s = np.sign(r[0]) or 1.; d0 = unit(o * .36 + [0, -.85, 0] + rng.normal(0, .06, 3)); d1 = unit(np.array([s * fwd[0], -down, fwd[1]]) + rng.normal(0, .05, 3)); side = np.cross([0, 1, 0], o); out.append((r, d0, d1, L, w, side if side @ side > 1e-6 else [1, 0, 0], int(rng.integers(4)), seg))
    for s in (1, -1):
        for i in range(16): lock(-s * rng.uniform(.95, 1.55), rng.uniform(1.04, 1.20), rng.uniform(.100, .165), rng.uniform(.028, .038), (-.20, .16))          # 옆머리: 뺨을 따라 앞으로
        for i in range(5): lock(-s * rng.uniform(.35, .85), rng.uniform(1.00, 1.08), rng.uniform(.045, .075), rng.uniform(.013, .019), (.60, .05))             # 이마 옆으로 넘긴 가닥
        for i in range(15):                                                                                                                                     # 뒤로 모아 묶은 머리
            r = D(np.array(-s * rng.uniform(1.45, pi)), np.array(rng.uniform(.95, 1.38)), .005); q = TIE + [0, .004, .004] - r; o = unit(r - D.c0); w = unit(q); out.append((r, unit(w + .45 * o), unit(w - .45 * o), np.linalg.norm(q) * 1.10, rng.uniform(.030, .042), np.cross(w, o), int(rng.integers(4)), 6))
    for i in range(16): th = i / 16 * 2 * pi; o = np.array([sin(th), 0, cos(th)]); out.append((TIE + o * .007 + [0, -.002, 0], unit(o * .25 + [0, -1., -.45]), unit(o * .10 + [0, -1., .02]), rng.uniform(.095, .150), rng.uniform(.020, .028), np.cross([0, 1, 0], o), int(rng.integers(4)), 5))
    return out
