"""애셔(ASHER): 마피아 조직 '헬'의 넘버 2 였다. 등을 베여 불 속에 던져졌지만 불은 애셔를 태우지 못했다.
그을린 강철 겹판, 재가 앉은 두꺼운 천, 닳은 가죽, 끝이 타들어 간 붉은 목도리. 등에는 비껴 벤 자국, 왼가슴에는 뜯어낸 문장 자리"""
import numpy as np
import hero0
from kit import *
import mh
W = 1.0
def spec():
    """얼굴과 체형은 hero0 그대로. 허리를 조이고 눈매만 가늘게"""
    s = hero0.spec(); s.update({'torso/measure-waist-circ-decr': .38}); s.update(hero0.lr('eyes/*-eye-height2-decr', .42)); return s
CUT = np.array([[.094, .394], [-.150, .146]])      # 등의 베인 자국: 뒤에서 본 (x, y) 두 끝. 왼 어깨에서 오른 허리로
def slash(P):
    """베인 선까지의 거리(m)와 선을 따라 잰 0~1"""
    t = CUT[1] - CUT[0]; L = np.linalg.norm(t); t = t / L; q = P[..., :2] - CUT[0]; return q[..., 0] * t[1] - q[..., 1] * t[0], (q @ t) / L
def pull(P):
    """두건의 당김 주름: 여민 자리에서 본 각도와 거리"""
    y, z = P[..., 1] - .455, P[..., 2] - .125; return np.arctan2(y, -z), np.hypot(y, z)
def lined(name, fn, us, vs, *a, step=2, inner=None, **k):
    """sheet 와 같지만 안감은 성긴 눈금으로 짠다. 주름이 깊은 천은 안감이 뚫고 나오지 않게 inner 로 주름 없는 곡면을 준다"""
    ix = lambda x: x[np.unique(np.r_[np.arange(0, len(x), step), len(x) - 1])]; us, vs = np.asarray(us, float), np.asarray(vs, float); q = sheet(name, fn, us, vs, *a, **k); q[1] = sheet(name, inner or fn, ix(us), ix(vs), *a, **k)[1]; return q
def solo(q):
    """그림을 함께 쓰지 않는 반대쪽 사본"""
    x = flip_x(q); x.mirror = None; return x
S_ = {}      # build 가 finish 에 넘기는 자리 값
TAILS = []   # 옷자락 뼈: (이름, 부모, 시작점, 끝점)

flat = lambda w, h: [(-w / 2, 0), (w / 2, 0), (w * .44, h), (-w * .44, h)]      # 얇은 끈 단면. 밑면은 안 보인다
def build(b):
    M, B = b.M, b.B; P = []; add = lambda *q: [P.extend(x if isinstance(x, list) else [x]) for x in q] and None
    def pair(q):
        for x in (q if isinstance(q, list) else [q]): P.extend([x, flip_x(x)])
    S_.clear(); T, T2 = M['torso'], M['torso2']; val = lambda f, u: f(u) if callable(f) else np.full_like(u, f, float)
    # ───── 몸통: 두꺼운 천 조끼(외투 윗부분). 앞은 열려 있다
    def vest(u, v):
        a = lerp(.30, 2 * pi - .30, u); side = np.exp(-((np.minimum(abs(a - pi / 2), abs(a - 3 * pi / 2))) / .42) ** 2); top = .375 - .15 * side; bot = .035
        y = lerp(bot, top, v); fold = .0016 * sin(a * 9 + y * 22) * (1 - ss(.05, .2, y)) + .002 * sin(y * 60 + 4 * sin(a * 2)) * side; return T(a, y, .0088 + fold + .003 * (1 - v))
    add(sheet('vest', vest, np.linspace(0, 1, 49), np.linspace(0, 1, 13), 'vest', 'body', 'outfit', .004, back=False))
    # ───── 가슴 갑옷: 얇은 판을 겹친다. 가슴판, 그 위를 덮는 날개판, 배 겹판 넷
    def pec(u, v, x, y): return .0062 * sin(pi * clamp(v * 1.05)) * ss(0, .3, u) * (1 - .4 * u) - .0012 * np.exp(-((x - .012) / .003) ** 2)
    pair(panel('breast', T2, .040, 1.10, lambda u: .200 + .040 * u ** 1.5, lambda u: .392 - .02 * u - .10 * u ** 3, .0150, .0050, .004, 15, 10, 'steel', {'chest': 1}, relief=pec))
    wing = panel('wing', T2, .052, .86, lambda u: .296 + .046 * u ** 1.4 - .010 * sin(pi * u), lambda u: .399 - .015 * u - .036 * u ** 3, .0215, .0036, .003, 13, 7, 'steel', {'chest': 1}, relief=lambda u, v, x, y: pec(u * .75, .5 + v * .5, x, y) + .0030 * np.exp(-((v - .06) / .07) ** 2), dens=2.6); add(wing, solo(wing)); S_['emb'] = (.43, .339)
    for i in range(4):
        w = .70 - .055 * i; top = .216 - i * .0415; k_ = {0: .2, 1: .6, 2: .85, 3: 1.}[i]
        add(panel(f'lame{i}', T2, -w, w, lambda u, t=top: t - .057 - .015 * (1 - abs(2 * u - 1)) ** 1.2, lambda u, t=top: t - .010 * (1 - abs(2 * u - 1)) ** 1.2, .0165 - i * .0015, .0036, .003, 18, 3, 'steel', {'spine': k_, 'chest': 1 - k_}, relief=lambda u, v, x, y: .0036 * np.exp(-((u - .5) / .045) ** 2) + .0024 * (1 - v)))
    # 등판: 베인 선에서 위아래로 갈라졌다. 틈 밑에는 아직 식지 않은 숯불
    def yc(a):
        y = .25 + 0 * a
        for _ in range(6): y = CUT[0, 1] + (T2(a, clamp(y, .05, .42), .02)[..., 0] - CUT[0, 0]) * (CUT[1, 1] - CUT[0, 1]) / (CUT[1, 0] - CUT[0, 0])
        return y
    pT = lambda a: .388 - .03 * abs(a - pi) / 1.05 - .08 * (abs(a - pi) / 1.05) ** 3; pB = lambda a: .128 + .092 * (abs(a - pi) / 1.05) ** 1.1; wd = lambda a: .0078 * np.sqrt(clamp(1 - ((a - pi) / 1.0) ** 2)) + .0012
    jag = lambda a: .0016 * sin(a * 41 + 1) + .0011 * sin(a * 87); A = np.linspace(pi - 1.05, pi + 1.05, 400); hi = A[pT(A) - yc(A) > .020]; lo = A[yc(A) - pB(A) > .020]
    bulge = lambda a, y: .0050 * sin(pi * clamp((y - .13) / .26)) * sin(pi * clamp(abs(a - pi) / 1.05 * 1.1))
    curl = lambda t: .0058 * (1 - ss(0, .020, t)) * (.55 + .45 * sin(t * 0 + 1))                                           # 칼이 지나며 말려 올라온 입술
    aa, ab = hi.min(), hi.max(); add(panel('bkU', T2, aa, ab, lambda u: yc(lerp(aa, ab, u)) + wd(lerp(aa, ab, u)) + jag(lerp(aa, ab, u)), lambda u: pT(lerp(aa, ab, u)), .0165, .0050, .0035, 20, 9, 'steel', {'chest': 1}, relief=lambda u, v, x, y: bulge(lerp(aa, ab, u), lerp(yc(lerp(aa, ab, u)), pT(lerp(aa, ab, u)), v)) + curl(y) * (.5 + .5 * sin(u * 17)) * ss(1, .85, u)))
    ba, bb = lo.min(), lo.max(); add(panel('bkL', T2, ba, bb, lambda u: pB(lerp(ba, bb, u)), lambda u: yc(lerp(ba, bb, u)) - wd(lerp(ba, bb, u)) + jag(lerp(ba, bb, u)), .0165, .0050, .0035, 20, 9, 'steel', {'chest': 1}, relief=lambda u, v, x, y: bulge(lerp(ba, bb, u), lerp(pB(lerp(ba, bb, u)), yc(lerp(ba, bb, u)), v)) + .7 * curl(y.max() - y) * (.5 + .5 * sin(u * 23 + 2))))
    add(panel('rift', T2, max(aa, ba) + .03, min(ab, bb) - .03, lambda u: yc(lerp(max(aa, ba) + .03, min(ab, bb) - .03, u)) - .019, lambda u: yc(lerp(max(aa, ba) + .03, min(ab, bb) - .03, u)) + .019, .0128, .0022, .002, 14, 3, 'ember', {'chest': 1}))
    for i in (0, 1, 2, 4, 5, 6):                                                                                          # 셋째 마디는 칼에 떨어져 나갔다
        y = .085 + i * .045; k_ = 1 + .16 * sin(pi * i / 6); add(panel(f'vert{i}', T2, pi - .128 * k_, pi + .128 * k_, lambda u, y=y: y - .002 - .020 * (1 - abs(2 * u - 1)) ** 1.3, lambda u, y=y: y + .040 - .016 * abs(2 * u - 1) ** 1.2, .0205 + .0006 * i, .0045, .003, 8, 3, 'steel2', {'chest': 1} if y > .2 else {'spine': 1}, warp=lambda a, y, u, v: (pi + (a - pi) * (1.06 - .42 * v), y), relief=lambda u, v, x, z: .0100 * np.exp(-((u - .5) / .10) ** 2) * (1 - .75 * v) + .0030 * (1 - v)))
    # ───── 허리띠 둘
    def belt(name, y0, tilt, off, w, h, bone='pelvis', n=42, a0=0):
        a = np.linspace(0, 2 * pi, n, endpoint=False); y = y0 + tilt * sin(a + a0); p = T2(a, y, off); up = T2(a, y, off + .02) - p; add(sweep(name, p, flat(h, w), 'strap', {bone: 1}, 'outfit', up=up, closed=True))
    belt('belt', .050, 0, .0125, .0055, .038); belt('belt2', -.008, .022, .0165, .0045, .026, a0=.4)
    add(panel('buckle', T2, -.19, .19, .026, .078, .021, .006, .004, 8, 5, 'bronze', {'pelvis': 1}, relief=lambda u, v, x, y: -.005 * ss(.0, .003, np.minimum(np.minimum(x, x.max() - x), np.minimum(y, y.max() - y)) - .009) + .006 * np.exp(-(((x - x.max() / 2) / .010) ** 4 + ((y - y.max() / 2) / .010) ** 4))))
    # 주머니
    def pouch(name, a, y, w, h, dp, flap=.45):
        def f(u, v): return None
        q = lambda aa, yy, o: T2(aa, yy, o); da = w / 2 / .15
        fat = lambda u, v, x, z: dp * (sin(pi * clamp(u * .92 + .04)) ** .45) * (sin(pi * clamp(v * .9 + .05)) ** .5) * (.8 + .35 * (1 - v))
        add(panel(name, q, a - da, a + da, y - h, y, .019, .004, .004, 9, 9, 'leather', {'pelvis': .75, 'hipU' + ('L' if sin(a) > 0 else 'R'): .25}, 'outfit', relief=fat, rnd=1))
        add(panel(name + '_f', q, a - da * 1.06, a + da * 1.06, lambda u: y - h * flap - .010 * sin(pi * u), y + .006, .0235, .003, .003, 9, 5, 'leather', {'pelvis': .75, 'hipU' + ('L' if sin(a) > 0 else 'R'): .25}, 'outfit', relief=lambda u, v, x, z: dp * 1.06 * (sin(pi * clamp(u * .92 + .04)) ** .45) * (1 - .92 * ss(.55, 1, v))))
    pouch('pouch1', 1.10, .03, .054, .070, .019); pouch('pouch2', 1.62, .028, .050, .062, .018); pouch('pouch3', 2 * pi - 1.00, .03, .046, .060, .016)
    # ───── 외투 자락: 옆 둘, 뒤 둘. 골반 둘레에서 퍼지며 주름진다
    def skirt(name, a0, a1, y1, flare, seed, k):
        ac = (a0 + a1) / 2; L = -.0 - y1
        def f(u, v):
            a = lerp(a0, a1, u); y = lerp(.045, y1, v); d = (.045 - y); r0 = T2.rad(a, np.maximum(y, -.03)); cx = 0
            hip = .012 * ss(0, .12, d); fl = flare * d ** 1.15; fd = (d ** .9) * .085 * (sin((u * k + .25) * 2 * pi + seed) * .6 + .4 * sin((u * k * 1.9 + seed) * 2 * pi + d * 3)) * ss(.02, .3, d)
            r = r0 + .021 + hip + fl + fd * .55; aa = a + (u - .5) * .10 * d + .03 * sin(d * 7 + seed); rag = np.random.default_rng(int(seed * 10)).uniform(0, 1, 29) * np.tile([1, .25, .8, .1], 8)[:29]; hem = (-.02 * sin(u * 9 + seed) + .105 * np.interp(u, np.linspace(0, 1, 29), rag) - .03) * v ** 7
            p = np.stack([sin(aa) * r, y + hem, cos(aa) * r * (1 - .1 * d)], -1); return p
        t = f(np.array([.5, .5]), np.array([0, 1.])); TAILS.append((name, 'pelvis', t[0], t[1]))
        add(lined('skirt_' + name, f, np.linspace(0, 1, 29), np.r_[0, .03, np.linspace(.08, .94, 12), .975, 1], 'coat', 'tail:' + name, 'outfit', .0045, back=True, hem=(1, 1, 0, 0), two=False))
    skirt('t0', pi - .02, pi - 1.02, -.62, .25, .3, 2.2); skirt('t1', pi + 1.02, pi + .02, -.60, .25, 1.7, 2.2); skirt('t2', 2.02, .98, -.50, .19, 2.9, 1.8); skirt('t3', 2 * pi - .98, 2 * pi - 2.02, -.52, .19, 4.1, 1.8)
    pair(panel('tasset', T2, .13, .80, lambda u: -.198 + .110 * abs(2 * u - 1) ** 1.25 + .018 * u, .018, .0215, .0040, .003, 9, 9, 'leather', {'pelvis': .55, 'hipUL': .45}, 'outfit', relief=lambda u, v, x, y: .019 * (1 - v)))
    for i in range(3): pair(panel(f'tl{i}', T2, .165 + .042 * i, .765 - .058 * i, lambda u, i=i: -.050 - .043 * i - .034 * (1 - abs(2 * u - 1)) ** 1.15 + .012 * u, lambda u, i=i: .014 - .043 * i - .014 * (1 - abs(2 * u - 1)) ** 1.15 + .012 * u, .0268 - .0022 * i, .0034, .0028, 8, 2, 'steel', {'pelvis': .55, 'hipUL': .45}, 'armor', relief=lambda u, v, x, y, i=i: .0062 * (i + 1 - v) + .0034 * np.exp(-((u - .5) / .06) ** 2)))
    # 가슴 화로: 두 가슴판 사이로 새는 불씨
    add(panel('core', T2, -.085, .085, .190, .400, .0118, .003, .003, 4, 10, 'ember', {'chest': 1}, 'armor'))
    # 어깨에서 허리로 비껴 멘 가죽띠와 사슬
    a = np.linspace(0, 2 * pi, 48, endpoint=False); y = .205 - .150 * sin(a + .25); lift = np.where(y > .19, .0305, .0260); p = T2(a, clamp(y, .045, .352), lift); up = T2(a, clamp(y, .045, .352), lift + .02) - p; add(sweep('bandolier', p, flat(.034, .0045), 'strap', 'spine3', 'outfit', up=up, closed=True))
    for nm, j in (('bkA', 27), ('bkB', 5)): add(strapbuckle(nm, p[j] + unit(up[j]) * .0045, p[j + 1] - p[j - 1], up[j], .034, 'spine3', 'outfit'))
    add(chain('bchain', lambda t: T2(lerp(-1.02, .98, t), lerp(.318, .062, t) - .016 * sin(pi * t), .044 - .006 * t), lambda t: T2(lerp(-1.02, .98, t), lerp(.318, .062, t), .09) - T2(lerp(-1.02, .98, t), lerp(.318, .062, t), .04), .0215, 'spine3', 'outfit', 1.32))
    # 허리 등불
    o = T2(np.array(-1.52), np.array(-.075), np.array(.055)); I = np.eye(3); LW = {'lamp': 1}
    add(revolve('lampb', [(.0005, -.044), (.017, -.044), (.0205, -.041), (.0205, -.036), (.0175, -.033)], o, I, 'bronze', LW, 'outfit', 12), revolve('lampg', [(.0165, -.034), (.0180, -.020), (.0180, .000), (.0155, .014)], o, I, 'ember', LW, 'outfit', 12), revolve('lampt', [(.0165, .012), (.0215, .013), (.0205, .018), (.012, .028), (.006, .031), (.006, .036), (.0004, .037)], o, I, 'bronze', LW, 'outfit', 12))
    for k in range(4): a = k * pi / 2 + pi / 4; q = o + np.array([sin(a), 0, cos(a)]) * .0188; add(sweep(f'lampr{k}', q + np.array([[0, y, 0] for y in np.linspace(-.036, .014, 3)]), rbar(.004, .003, .3, 1), 'bronze', LW, 'outfit', up=np.repeat([[sin(a), 0, cos(a)]], 3, 0), dens=.6))
    add(chain('lchain', lambda t: o + np.stack([0 * t, lerp(.036, .082, t), 0 * t], -1), lambda t: np.stack([0 * t + 1, 0 * t, 0 * t], -1), .013, LW, 'outfit', .75))
    # ───── 어깨 덮개(망토 깃)와 두건
    D = M['mantle']
    def mantle(u, v):
        a = lerp(.16, 2 * pi - .16, u); sd = abs(sin(a)); t0 = .30 + .04 * cos(a); t1 = lerp(.98, 1.20, sd ** 1.5) - .20 * np.exp(-((a - pi) / .9) ** 2) * 0 + .05 * cos(a) ; t = lerp(t0, t1, v)
        f = (.0045 * sin(a * 11 + 3 * sin(a * 3)) + .003 * sin(a * 23 + v * 5)) * ss(.15, .9, v) + .006 * v * sin(a * 5 + 1); drape = .017 + .008 * sin(pi * v) + .006 * v; t = t + (.050 * np.interp(u, np.linspace(0, 1, 41), np.random.default_rng(5).uniform(-.6, 1, 41)) * v ** 6)
        p = D(a, t, drape + f); return p
    add(lined('mantle', mantle, np.linspace(0, 1, 51), np.r_[0, .06, np.linspace(.15, .96, 9), 1], 'coat', 'body7', 'outfit', .005, back=True, hem=(1, 1, 0, 1)))
    prof = np.array([[.714, .184], [.764, .146], [.792, .074], [.796, -.010], [.768, -.094], [.706, -.138], [.644, -.154], [.572, -.142], [.492, -.110], [.420, -.112]])   # 정수리선 (y, z)
    base = np.array([[.050, .420, .070], [.078, .424, .060], [.098, .430, .034], [.106, .434, -.004], [.096, .428, -.038], [.074, .424, -.064], [.054, .422, -.084], [.036, .422, -.103], [.016, .420, -.108], [.003, .420, -.110]])
    wid = np.array([.080, .099, .111, .114, .109, .097, .085, .073, .047, .009])
    hf = b.T[(b.V[b.T][:, :, 1] > .52).all(1)]; skull = bvh(b.V, hf); c0 = np.array([0, .62, .02])
    def clear(p):
        """머리 표면에서 떨어진 거리(가운데에서 바깥으로 잰다). 머리가 없는 방향은 9"""
        q = p.reshape(-1, 3); r = np.linalg.norm(q - c0, axis=1); n = (q - c0) / r[:, None]; h = [skull.ray_cast((c0 + d * .5).tolist(), (-d).tolist(), .5)[3] for d in n]; return np.array([9. if x is None else k - (.5 - x) for k, x in zip(r, h)]).reshape(p.shape[:-1])
    def hood(u, v, o=1.):
        t = v; top = spline(prof, t); bs = spline(base, t); w = spline(wid[:, None], t)[..., 0]; s = np.sign(u - .5) + (u == .5); q = 1 - abs(2 * u - 1)          # q 0=밑단 1=정수리
        T0 = np.stack([0 * w, top[..., 0], top[..., 1]], -1); k = lambda x, y: np.stack([w * x, lerp(bs[..., 1], top[..., 0], y), lerp(bs[..., 2], top[..., 1], y)], -1)
        dz = lambda y: np.stack([0 * w, 0 * w, -.034 * y * (1 - ss(0, .30, t))], -1)
        ctl = np.stack([bs, k(1.05, .28) + dz(1.), k(1.05, .60) + dz(.8), k(.80, .895), T0 + [0, -.004, 0] * 1, ], 0); n = 4; x = q * n; i = np.minimum(np.floor(x).astype(int), n - 1); f = (x - i)[..., None]
        g = lambda j: np.take_along_axis(ctl, clamp(j, 0, n).astype(int)[None, ..., None].repeat(3, -1), 0)[0]
        a_, b_, c_, d_ = g(i - 1), g(i), g(i + 1), g(i + 2); d_ = np.where((i == n - 1)[..., None], np.stack([-g(i)[..., 0], g(i)[..., 1], g(i)[..., 2]], -1) * .75 + c_ * .25, d_)
        p = .5 * (2 * b_ + (c_ - a_) * f + (2 * a_ - 5 * b_ + 4 * c_ - d_) * f ** 2 + (3 * b_ - a_ - 3 * c_ + d_) * f ** 3); p[..., 0] = np.maximum(p[..., 0], 0) * s
        n_ = unit(p - c0); lo = 1 - q
        rg = lambda x: (.5 + .5 * sin(x)) ** 1.7 - .38; nz = noise(np.stack([t * 4.2, q * 3.1, s * lo * 1.9 + 3], -1)); fi, rr = pull(p); side = ss(.16, .46, lo) * ss(.08, .24, t); y_ = p[..., 1]        # 좁은 등성이와 넓은 골
        fold = .0290 * (.35 + 1.2 * noise(np.stack([fi * 2.6, s * 1.7 + 5, 0 * fi], -1))) * rg(fi * 13.5 + s * .9 + 1.6 * nz) * side * ss(-.125, -.050, p[..., 2]) * ss(1.50, 1.12, fi) * ss(.07, .17, rr) * ss(.80, .72, y_)                                                                              # 여민 턱 밑에서 뒤통수로 뻗는 당김 주름
        fold += .0225 * rg(y_ * 62 - 260. * p[..., 0] ** 2 + 5 * p[..., 0] + 2.3) * ss(.745, .670, y_) * ss(.44, .60, t) * ss(.115, .070, abs(p[..., 0]))                                                       # 뒤통수에서 처져 목덜미에 겹겹이 쌓인 천
        fold += -.0060 * np.exp(-((q - .80) / .10) ** 2) * ss(.14, .34, t) * (1 - ss(.60, .8, t)) * (.4 + 1.2 * nz) + .0040 * np.exp(-((q - 1) / .05) ** 2) * ss(.05, .2, t) * ss(.60, .45, t)      # 정수리 솔기 양옆이 꺼진다
        fold += .0060 * np.exp(-((t - .014) / .016) ** 2) + .0022 * sin(q * 17 + 2 * s * lo) * ss(.10, .02, t); fold = fold * o * lerp(1, ss(-.03, .16, q), ss(.05, .2, t)) - (.0030 + .0110 * ss(.05, .2, t)) * (1 - o)                                 # 말아 접은 앞단
        p = p + n_ * fold[..., None]; gap = .0125 - clear(p); return p + n_ * (np.where(gap > -.02, .004 * np.log1p(np.exp(np.minimum(gap / .004, 30))), 0) * ss(.10, .3, t))[..., None]     # 뒤통수가 두건을 뚫지 않게 부드럽게 밀어낸다
    add(lined('hood', hood, np.linspace(0, 1, 49), np.r_[0, .014, .032, np.linspace(.072, .97, 24), .995], 'coat', 'hood', 'hood', .006, back=True, hem=(0, 0, 1, 0), inner=lambda u, v: hood(u, v, 0.)))
    hp = next(x for x in P if x.name == 'hood_in'); m_ = clear(hp.V)[hp.V[:, 2] < .02].min(); assert m_ > .003, f'머리가 두건을 뚫는다 {m_:.4f}'
    # ───── 목도리: 두 겹으로 감은 천
    rg = lambda x, p=2.: (.5 + .5 * sin(x)) ** p - .36
    def scarf(r0, y0, h, dip, seed, lo_):
        def f(u, v, k=1.):
            a = u * 2 * pi; nz = noise(np.stack([sin(a) * 1.6, cos(a) * 1.6, 0 * a + seed], -1)); p0 = lo_ + .75 * (nz - .5); ph = lerp(p0, 2.25, v)                               # 단면: 아랫단은 밖으로 들리고 윗단은 목 안으로 말려 든다
            rr = np.interp(cos(a), [-1, 0, 1], [.138, .121, .106]) + r0; yy = y0 + .010 * sin(a + seed) - .024 * ss(-.2, 1, cos(a)) * dip; w = .026 * (1 + .16 * sin(a * 2 + seed))
            fd = .0085 * rg(ph * 4.6 + 1.5 * sin(a + seed) + .9 * sin(a * 3 + seed * 2)) + .0045 * rg(ph * 9.5 - a * 2 + seed, 2.6) + .0040 * rg(a * 7 + ph * 2 + 3 * nz, 3) * ss(.3, 1, v) + .0050 * ss(.16, 0, v)
            fd = fd * k - .0045 * (1 - k); x = rr + w * cos(ph) + fd * cos(ph * .8); y = yy + h * sin(ph) + fd * sin(ph) * .8; return np.stack([sin(a) * x, y, cos(a) * x + .010], -1)
        return f
    for i, (r0, y0, h, dp, sd, lo_, w_) in enumerate(((.016, .450, .040, 1.25, 3.1, -1.15, {'neck': .2, 'chest': .8}), (.002, .490, .034, .9, .5, -.95, {'neck': .45, 'chest': .55}))): f_ = scarf(r0, y0, h, dp, sd, lo_); add(lined(f'scarf{i}', f_, np.linspace(0, 1, 39), np.linspace(0, 1, 13), 'scarf', w_, 'hood', .0035, dens=1.5, hem=(0, 0, 1, 0), inner=lambda u, v, f_=f_: f_(u, v, 0.)))
    rag = np.random.default_rng(9).uniform(0, 1, 15)
    def fend(u, v):
        a = lerp(-.60, -.20, u) + .05 * (1 - v) * sin(3 * v + 1); y = lerp(.262 + .040 * np.interp(u, np.linspace(0, 1, 15), rag) * 1.0, .447, v); fd = .0075 * rg(u * 13 + 2.5 * v) * ss(1.1, .5, v) + .004 * rg(u * 24 - 3 * v); return T2(a, y, .037 + .016 * ss(.55, 1, v) + fd + .004 * (1 - v))
    add(lined('scarfend', fend, np.linspace(0, 1, 15), np.r_[0, .05, np.linspace(.14, 1, 8)], 'scarf', {'chest': 1}, 'hood', .0032, dens=1.5, hem=(1, 1, 1, 0)))
    # ───── 가면: 콧등부터 턱까지 덮는 강철
    H2 = M['head2']
    keel = lambda x, w: clamp(1 - abs(x) / w); mt_ = lambda u: .641 - .024 * np.sin(pi * clamp(abs(2 * u - 1) / .62)) ** 1.2; mb_ = lambda u: .503 + .078 * abs(2 * u - 1) ** 1.6
    face = lambda u, v, x, y: .0052 * keel(u - .5, .085) * ss(.10, .5, v) + .0058 * keel(abs(u - .5) - .150 - .045 * v, .055) ** .8 * sin(pi * v) ** .7 - .0022 * ss(.27, .31, abs(u - .5)) * sin(pi * v)      # 콧날, 광대의 꺾인 모서리, 그 뒤로 꺼진 볼
    add(panel('mask', M['mask'], -1.42, 1.42, mb_, mt_, .0065, .0032, .0026, 34, 13, 'steel', {'head': 1}, 'mask', relief=face, dens=2.))
    uj = lambda u: .5 + (u - .5) * .66
    add(panel('jaw', M['mask'], -.94, .94, lambda u: mb_(uj(u)) - .0035, lambda u: .556 + .030 * abs(2 * u - 1) ** 1.3 - .012 * (1 - abs(2 * u - 1)) ** 2, .0104, .0030, .0024, 20, 5, 'steel2', {'head': 1}, 'mask', relief=lambda u, v, x, y: face(uj(u), v * .42, x, y) + .0030 * keel(u - .5, .16) * (1 - .5 * v), dens=2.))
    add(panel('bridge', M['mask'], -.30, .30, lambda u: .592 + .026 * abs(2 * u - 1), lambda u: mt_(.5 + (u - .5) * .21) + .0022, .0106, .0026, .0022, 8, 4, 'steel2', {'head': 1}, 'mask', relief=lambda u, v, x, y: face(.5 + (u - .5) * .21, .60 + .4 * v, x, y) + .0014 * keel(u - .5, .2), dens=2.))
    # ───── 어깨 갑옷: 왼쪽은 크고 겹겹, 오른쪽은 가죽
    S = M['shoulder']
    boss = lambda n, off, m, w: revolve(n, [(.0265, -.004), (.0265, .004), (.024, .0065), (.019, .0065), (.0175, .0045), (.0150, .0045), (.0130, .0065), (.007, .0095), (.0004, .0100)], S(np.array(0.), np.array(0.), off), S.B, m, w, 'armor', 18)
    def lame(name, t0, t1, a0, a1, off, th, bone, mat='steel', crown=0, nu=18, nv=5, rel=None, bow=0.): return panel(name, lambda a, t, o: S(a, t, o), a0, a1, lambda u: t1 + bow * (1 - abs(2 * u - 1)) ** 1.2, lambda u: t0 + bow * .45 * (1 - abs(2 * u - 1)) ** 1.2, off, th, .0032, nu, nv, mat, bone, relief=rel, crown=crown)
    edge = lambda u, v, x, y: .0016 * np.exp(-(((y - .0065) / .003) ** 2)) + .0095 * clamp(1 - abs(u - .5) / .15) * (1 - .45 * v) + .0022 * (1 - v)
    sh = {'shUL': .62, 'clL': .38}
    for nm, t0, t1, w, off, th, bow, bn, nu, nv in (('paul0', .02, .47, pi, .0235, .0042, .15, {'clL': .7, 'shUL': .3}, 28, 5), ('paul1', .40, .70, 2.10, .0212, .0038, .25, sh, 20, 3), ('paul2', .63, .92, 1.85, .0182, .0038, .27, sh, 18, 3), ('paul3', .85, 1.13, 1.62, .0150, .0036, .28, {'shUL': .85, 'clL': .15}, 16, 3), ('paul4', 1.05, 1.31, 1.38, .0120, .0036, .20, {'shUL': 1}, 14, 3)): add(lame(nm, t0, t1, -w, w, off, th, bn, 'steel', nu=nu, nv=nv, rel=edge, bow=bow))
    lr_ = lambda u, v, x, y: .0016 * np.exp(-(((y - .009) / .003) ** 2)) + .0020 * (1 - v)
    r0 = lame('rp0', .02, .56, -pi, pi, .0195, .0045, {'clL': .65, 'shUL': .35}, 'leather', nu=24, nv=6, rel=lr_); r1 = lame('rp1', .47, .88, -2.1, 2.1, .0160, .0045, sh, 'leather', nu=19, nv=4, bow=.10, rel=lr_); r2 = lame('rp2', .78, 1.18, -1.8, 1.8, .0125, .0042, {'shUL': .85, 'clL': .15}, 'leather', nu=17, nv=4, bow=.13, rel=lr_)
    for q in (r0, r1, r2): x = flip_x(q); x.mirror = None; x.name = q.name; P.append(x)
    add(*[padding(q) for q in P if q.name in ('paul0', 'paul1', 'paul2', 'paul3', 'paul4', 'rp0', 'rp1', 'rp2')])
    add(boss('boss', .0285, 'bronze', {'clL': .7, 'shUL': .3})); x = flip_x(boss('bossR', .0245, 'bronze', {'clL': .65, 'shUL': .35})); x.mirror = None; P.append(x)
    add(lame('under', .25, 1.40, -pi, pi, .012, .004, {'shUL': .8, 'clL': .2}, 'leather', nu=24, nv=6))
    # 왼 어깨의 부러진 뿔날: 납작하고 뒤로 휜다. 끝은 그을려 떨어져 나갔다
    def horn(u, v):
        a = u * 2 * pi; r = .0250 * (1 - .66 * v) * (1 + .30 * np.exp(-(v / .07) ** 2)); rr = r * (1 - .28 * abs(sin(a * 2)) ** .8); c = B['shL'].p + np.stack([.034 + .034 * v + .020 * v ** 2, .026 + .080 * v - .012 * v ** 2, -.010 - .010 * v - .040 * v ** 2], -1); ax = unit(np.stack([.034 + .040 * v, .080 - .024 * v, -.010 - .080 * v], -1)); sd = unit(np.cross(ax, [0, 0, 1.])); t = np.cross(sd, ax)
        return c + (cos(a) * rr * .62)[..., None] * sd + (sin(a) * rr * 1.20)[..., None] * t + (.010 * v ** 8 * sin(a * 2 + 1) + .006 * v ** 8 * sin(a * 3))[..., None] * ax
    add(sheet('horn', horn, np.linspace(0, 1, 13), np.r_[0, .05, .10, np.linspace(.22, .9, 6), .97, 1], 'steel2', {'clL': .7, 'shUL': .3}, 'armor', .004, back=False, hem=(0, 0, 0, 0))); q = P[-1]; q.N = -q.N; q.F = q.F[:, ::-1]
    tip = q.V[-13:-1]; o = tip.mean(0) - q.N[-13:-1].mean(0) * 0 - [0, .004, .004]; F_ = np.stack([np.arange(12), (np.arange(12) + 1) % 12, np.full(12, 12)], 1); n_ = np.cross(tip[1] - tip[0], o - tip[0]); F_ = F_ if n_ @ [.4, .5, -.7] > 0 else F_[:, ::-1]; add(Part('hornc', np.r_[tip, [o]], F_, np.r_[np.stack([cos(np.arange(12) * pi / 6), sin(np.arange(12) * pi / 6)], -1) * .006, [[0, 0]]], 'steel2', {'clL': .7, 'shUL': .3}, 'armor', 1., None, dict(d=np.full(13, .001))))      # 부러진 단면
    # ───── 팔: 가죽 토시 위 강철 팔뚝 갑옷, 팔꿈치 덮개, 감긴 사슬
    F, U = M['farm'], M['uarm']; o_ = pi / 2
    pair(sheet('bracer', lambda u, v: F(u * 2 * pi + o_ + pi, lerp(-.245, -.045, v), .0085 + .0015 * sin(v * 40)), np.linspace(0, 1, 25), np.linspace(0, 1, 9), 'leather', {'elL': 1}, 'arms', .004, back=False))
    pair(panel('vamb', F, o_ - 1.28, o_ + 1.28, -.232, lambda u: -.062 + .022 * sin(pi * u), .0135, .006, .005, 16, 12, 'steel', {'elL': 1}, 'arms', relief=lambda u, v, x, y: .006 * np.exp(-((u - .5) / .07) ** 2) + .0022 * (np.exp(-((v - .12) / .022) ** 2) + np.exp(-((v - .86) / .022) ** 2))))
    pair(panel('couter', lambda a, y, o: F(a, y, o), o_ + .55, o_ + 2.6, lambda u: -.055 + .03 * abs(2 * u - 1), lambda u: .045 - .035 * abs(2 * u - 1) ** 2, .013, .007, .005, 14, 9, 'steel', {'elHL': 1}, 'arms', crown=.012, relief=lambda u, v, x, y: .006 * np.exp(-((v - .5) / .10) ** 2)))
    for k, y in enumerate((-.175, -.235)): a = np.linspace(0, 2 * pi, 18, endpoint=False); p = U(a, 0 * a + y, .0055); up = U(a, 0 * a + y, .03) - p; pair(sweep(f'armstrap{k}', p, flat(.016, .0035), 'strap', {'shL': 1}, 'arms', up=up, closed=True, dens=.8)); pair(strapbuckle(f'bkarm{k}', p[1] + unit(up[1]) * .0035, p[2] - p[0], up[1], .016, {'shL': 1}, 'arms', th=.0024))
    for i in (1, 0): w = .84 - .13 * i; pair(panel(f'hardplate{i}', U, o_ - w, o_ + w, lambda u, i=i: -.176 - .040 * i - .026 * (1 - abs(2 * u - 1)) ** 1.15, lambda u, i=i: -.132 - .044 * i - .012 * (1 - abs(2 * u - 1)) ** 1.15, .0100 - .0024 * i, .0036, .003, 10, 3, 'steel', {'shL': 1}, 'arms', warp=lambda a, y, u, v: (o_ + (a - o_) * (.80 + .20 * v), y), relief=lambda u, v, x, y: .0058 * clamp(1 - abs(u - .5) / .16) + .0022 * (1 - v)))
    pair(chain('fchain', lambda t: F(o_ + t * 2 * pi * 2.3, lerp(-.215, -.090, t),   .0140 + .0098 * ss(-.35, .35, cos(t * 2 * pi * 2.3))), lambda t: F(o_ + t * 2 * pi * 2.3, lerp(-.222, -.085, t), .06) - F(o_ + t * 2 * pi * 2.3, lerp(-.222, -.085, t), .02), .0195, {'elL': 1}, 'arms', 1.12))
    HD = M['hand']; pair(panel('handplate', HD, o_ - .95, o_ + .85, lambda u: -.088 - .006 * sin(pi * u), -.012, .0045, .0045, .0035, 14, 9, 'steel', {'wrL': 1}, 'arms', relief=lambda u, v, x, y: .0035 * (abs(sin(u * 4 * pi)) ** .6) * (1 - ss(.08, .30, v)) + .002 * np.exp(-((v - .42) / .05) ** 2)))
    for i in range(4): fs, L = fingermap(b, i, 'a'); pair(panel(f'knuckle{i}', fs, o_ - 1.0, o_ + 1.0, -L * .95, lambda u: -L * .04 - .004 * abs(2 * u - 1), .0026, .0034, .0026, 3, 1, 'steel', {f'f{i}aL': 1}, 'arms', relief=lambda u, v, x, y: .0022 * np.exp(-((u - .5) / .16) ** 2), gap=.003, dens=1.3))
    pair(sheet('cuff', lambda u, v: F(u * 2 * pi + o_ + pi, lerp(-.272, -.226, v), lerp(.0050, .0100, v)), np.linspace(0, 1, 23), np.linspace(0, 1, 4), 'leather', {'elL': .6, 'wrL': .4}, 'arms', .004, back=False))
    # ───── 다리: 허벅지 판, 무릎, 정강이
    G, K = M['thigh'], M['shin']; f_ = .42
    for i in range(4): w = .86 - .105 * i; c_ = .74 - .055 * i; pair(panel(f'cu{i}', G, c_ - w, c_ + w, lambda u, i=i: -.168 - .053 * i - .034 * (1 - abs(2 * u - 1)) ** 1.15, lambda u, i=i: -.092 - .053 * i - .014 * (1 - abs(2 * u - 1)) ** 1.15, .0128 - .0014 * i, .0036, .003, 11, 3, 'steel', {'hipL': 1}, 'legs', relief=lambda u, v, x, y: .0040 * np.exp(-((u - .5) / .05) ** 2) + .0024 * (1 - v)))
    for k, y in enumerate((-.165, -.275)): a = np.linspace(0, 2 * pi, 22, endpoint=False); p = G(a, 0 * a + y, .008); up = G(a, 0 * a + y, .03) - p; pair(sweep(f'legstrap{k}', p, flat(.022, .004), 'strap', {'hipL': 1}, 'legs', up=up, closed=True, dens=.8)); pair(strapbuckle(f'bkleg{k}', p[7] + unit(up[7]) * .004, p[8] - p[6], up[7], .022, {'hipL': 1}, 'legs'))
    pair(panel('polU', K, -.85, .85, .052, lambda u: .088 - .012 * abs(2 * u - 1), .016, .005, .004, 12, 3, 'steel2', {'hipL': 1}, 'legs'))
    pair(panel('poleyn', K, -1.12, 1.12, lambda u: -.058 + .045 * abs(2 * u - 1) ** 1.4, lambda u: .066 - .030 * abs(2 * u - 1) ** 1.6, .0165, .008, .006, 16, 11, 'steel', {'knHL': 1}, 'legs', crown=.010, relief=lambda u, v, x, y: .011 * np.exp(-((u - .5) / .09) ** 2) * sin(pi * clamp(v)) + .003 * np.exp(-((v - .5) / .06) ** 2)))
    pair(panel('polL', K, -.80, .80, lambda u: -.088 + .020 * abs(2 * u - 1), -.040, .0145, .005, .004, 12, 3, 'steel2', {'knL': 1}, 'legs'))
    pair(sheet('boot', lambda u, v: K(u * 2 * pi + pi, lerp(-.415, -.105, v), .0085 + .0035 * v ** 6 + (.0035 * sin(v * 34 + 2 * sin(u * 2 * pi)) * (1 - ss(.0, .34, v)))), np.linspace(0, 1, 29), np.r_[np.linspace(0, .94, 13), 1], 'boot', 'body', 'legs', .005, back=False))
    pair(panel('greave', K, -1.0, 1.0, lambda u: -.372 + .03 * abs(2 * u - 1), lambda u: -.095 - .035 * abs(2 * u - 1), .0145, .006, .005, 14, 14, 'steel', {'knL': 1}, 'legs', relief=lambda u, v, x, y: .008 * np.exp(-((u - .5) / .06) ** 2) + .0022 * (np.exp(-((v - .08) / .016) ** 2) + np.exp(-((v - .92) / .016) ** 2))))
    for k, y in enumerate((-.155, -.315)): a = np.linspace(0, 2 * pi, 22, endpoint=False); p = K(a, 0 * a + y, .0125); up = K(a, 0 * a + y, .04) - p; pair(sweep(f'shinstrap{k}', p, flat(.018, .004), 'strap', {'knL': 1}, 'legs', up=up, closed=True, dens=.8)); pair(strapbuckle(f'bkshin{k}', p[6] + unit(up[6]) * .004, p[7] - p[5], up[6], .018, {'knL': 1}, 'legs', th=.0026))
    q = foot(b); pair(q); FT, L = bootmap(q[0])
    pair(panel('toe', FT, -1.42, 1.42, lambda u: L(.735) - .014 * sin(pi * u), L(.985), .0012, .0040, .0035, 10, 5, 'steel', 'foot', 'legs', relief=lambda u, v, x, y: .0022 * np.exp(-((u - .5) / .05) ** 2)))
    for k, (t, w) in enumerate(((.46, .020), (.60, .017))):
        a = np.linspace(-1.56, 1.56, 13); p = FT(a, L(t - .03 * sin((a + 1.6) * .98) * k), lerp(.0024, -.0015, ss(1.25, 1.56, abs(a)))); up = FT(a, L(t), .03) - FT(a, L(t), 0); pair(sweep(f'bootstrap{k}', p, flat(w, .0036), 'strap', 'foot', 'legs', up=up, dens=1.)); pair(strapbuckle(f'bkfoot{k}', p[3] + unit(up[3]) * .0036, p[4] - p[2], up[3], w, 'foot', 'legs', th=.0026))
    b.worn = P; finish.b = b; return P

def under(b):
    import skin
    by = {p.name: p for p in b.worn}; q = by['vest']; return skin.lean(b, [pick(q, q.F[(q.A['v'][q.F] < .70).all(1)]), by['boot']], sleeve=[by['bracer']])      # 조끼 윗단으로 들여다보이는 속옷은 남긴다

def chain(name, path, up, pitch, W, mod, k=1.):
    """고리를 길을 따라 하나씩 세우고 눕혀 꿴다"""
    t = np.linspace(0, 1, 200); p = path(t); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); n = max(2, int(L[-1] / pitch)); c = np.interp((np.arange(n) + .5) / n * L[-1], L, t)
    out = []; O = path(c); D = unit(path(clamp(c + .004)) - path(clamp(c - .004))); U = up(c); U = unit(U - np.sum(U * D, -1, keepdims=True) * D); S = np.cross(D, U); a = np.linspace(0, 2 * pi, 8, endpoint=False)
    for i in range(n):
        f = np.radians(38 if i % 2 else -38); s_ = S[i] * cos(f) + U[i] * sin(f); nn = np.cross(D[i], s_); w, h = .0062 * k, .0118 * k; e = .55
        q = O[i] + np.outer(np.sign(sin(a)) * abs(sin(a)) ** e * w, s_) + np.outer(np.sign(cos(a)) * abs(cos(a)) ** e * h, D[i]); out.append(sweep(name, q, [(.0025 * k * cos(x), .0025 * k * sin(x)) for x in np.linspace(0, 2 * pi, 4, endpoint=False) + pi / 4], 'chain', W, mod, up=np.repeat(nn[None], len(a), 0), closed=True, dens=.7))
    # 모든 고리는 같은 그림을 쓴다
    r = out[0]; m = len(r.V); return Part(name, np.concatenate([x.V for x in out]), np.concatenate([x.F + i * m for i, x in enumerate(out)]), np.concatenate([r.uv] * n), 'chain', W, mod, .7, None, {k_: np.concatenate([v_] * n) for k_, v_ in r.A.items()}, np.concatenate([x.N for x in out]))

def foot(b):
    """장화 발: 발 단면을 재서 구두골처럼 이어 붙인다"""
    an = b.B['anL'].p; V = b.V[:13380]; m = (V[:, 0] > 0) & (V[:, 1] < b.H['floor'] + .18); X = V[m]; fl = b.H['floor']; low = X[X[:, 1] < b.H['low'] + .05]; c = low.mean(0); q = low[:, [0, 2]] - c[[0, 2]]; w, e = np.linalg.eigh(q.T @ q); d = e[:, 1] * np.sign(e[1, 1]); yaw = np.arctan2(d[0], d[1])
    R = np.array([[cos(yaw), 0, sin(yaw)], [0, 1, 0], [-sin(yaw), 0, cos(yaw)]]); Y = (X - [c[0], b.H['low'], c[2]]) @ R; z0, z1 = Y[Y[:, 1] < .05][:, 2].min() - .008, Y[:, 2].max() + .012; ank = (an - [c[0], b.H['low'], c[2]]) @ R
    zs = np.linspace(0, 1, 24); lo, hi, tp = [], [], []
    for t in zs:
        z = lerp(z0, z1, t); s = Y[abs(Y[:, 2] - z) < .012]; s = s[s[:, 1] < .115]; f = s[s[:, 1] < .05] if len(s) else s
        lo.append(f[:, 0].min() if len(f) else np.nan); hi.append(f[:, 0].max() if len(f) else np.nan); tp.append(s[:, 1].max() if len(s) else np.nan)
    fix = lambda a: blur(np.interp(zs, zs[~np.isnan(a)], np.array(a)[~np.isnan(a)])[:, None], 0, 1.6)[:, 0]; lo, hi, tp = fix(np.array(lo)), fix(np.array(hi)), fix(np.array(tp)); O = np.array([c[0], fl, c[2]]); L = z1 - z0
    end = lambda t: np.sqrt(clamp(1 - (1 - clamp(np.minimum(t / .16, (1 - t) / .20))) ** 2.2))                       # 앞코와 뒤꿈치를 둥글게
    def sec(t): k = np.maximum(end(t), .02); a, b_ = np.interp(t, zs, lo) - .006, np.interp(t, zs, hi) + .006; m_ = (a + b_) / 2; h = (b_ - a) / 2; return m_ + .0 * t, h * (.12 + .88 * k), k
    sole = lambda t: .030 - .010 * ss(.30, .42, t) * (1 - 0) - .002 * ss(.8, 1, t) + .010 * ss(.86, 1, t) ** 2
    def vamp(u, v):
        t = lerp(.0002, .9998, v); mx, h, k = sec(t); top = np.maximum(np.interp(t, zs, tp) + .012, .058) + .012; top = lerp(sole(t) - .002, top, k ** .55); top = np.where(t < .42, lerp(np.minimum(.135, top + .05), top, ss(.22, .46, t)), top); th = (u - .5) * pi; x = np.sign(th) * abs(sin(th)) ** .80; y = cos(th) ** .72
        cr = .0022 * np.exp(-((t - .66) / .035) ** 2) * sin((t - .66) * 260) * y; ins = 1 - .10 * y * ss(.0, .5, k)
        x = x * (v > 1e-6) * (v < 1 - 1e-6); return np.stack([mx + x * h * ins, sole(t) - .002 + y * (top - sole(t)) + cr, lerp(z0, z1, t)], -1) @ R.T + O
    parts = [x for x in sheet('vamp', vamp, np.linspace(0, 1, 21), np.r_[0, .004, .02, .05, np.linspace(.10, .88, 13), .925, .96, .985, .997, 1], 'boot', 'foot', 'legs', .004, back=False)]
    def side(u, v):                                                                                                        # 밑창 옆면
        a = u * 2 * pi; t = .5 - .5 * cos(a); s = np.where(sin(a) >= 0, 1, -1); mx, h, k = sec(t * .996 + .002); z = lerp(z0 - .004, z1 + .005, t); heel = np.where(t < .34, 0, np.where(t < .37, .010, .0)); y = lerp(heel + .010 * ss(.86, 1, t) ** 2, sole(t) + .003, v)
        return np.stack([mx + s * (h + .006) * np.sqrt(clamp(k)) * (t > 1e-6) * (t < 1 - 1e-6), y, z], -1) @ R.T + O
    s = sheet('sole', side, np.linspace(0, 1, 57), np.array([0, .12, .85, 1]), 'rubber', 'foot', 'legs', .004, back=False)
    def bottom(u, v):
        t = lerp(.002, .998, v); mx, h, k = sec(t); y = np.where(t < .34, 0, np.where(t < .37, .010, 0)) + .010 * ss(.86, 1, t) ** 2; return np.stack([mx + (u - .5) * 2 * (h + .006) * np.sqrt(clamp(k)), y, lerp(z0 - .004, z1 + .005, t)], -1) @ R.T + O
    bt = sheet('tread', bottom, np.linspace(0, 1, 5), np.r_[0, .03, .1, .2, .335, .365, .5, .65, .8, .9, .97, 1], 'rubber', 'foot', 'legs', .004, back=False)
    for q, c_ in ((parts[0], O + R @ [0, .02, (z0 + z1) / 2]), (s[0], O + R @ [0, .02, (z0 + z1) / 2]), (bt[0], O + [0, .1, 0])):
        if np.sum((q.V - c_) * q.N) < 0: q.N *= -1; q.F = q.F[:, ::-1]
        g = np.cross(q.V[q.F[:, 1]] - q.V[q.F[:, 0]], q.V[q.F[:, 2]] - q.V[q.F[:, 0]])
        if np.sum(g * q.N[q.F[:, 0]]) < 0: q.F = q.F[:, ::-1]
    return parts + s + bt

HAIR = (.018, .013, .012); IRIS = (.80, .27, .035)
EXTRA = [('lamp', 'pelvis', (-.17, .010, .02))]
SUIT = (.015, .015, .020); GLOVE = (.034, .025, .021)      # 속옷은 가장 어둡게 두어 겉옷과 갑옷이 떠오르게 한다
EMIT = {'outfit': 2.4, 'skin': 2.3}
MATS = ('steel', 'steel2', 'leather', 'ember', 'coat', 'vest', 'boot', 'scarf', 'skin')
rgb3 = lambda *a: np.array(a, float)

def ash(q, c, m, amt=.5, tint=(.17, .160, .150)):
    """위를 보는 면에 내려앉은 재"""
    P = c['P']; k = ss(.25, .95, c['N'][..., 1]) * ss(.35, .70, m.fbm(P, 26, 4, 51)) * amt; q['col'] = m.mix(q['col'], rgb3(*tint) * (.7 + .6 * m.fbm(P, 150, 2, 5))[..., None], clamp(k)); q['rough'] = clamp(q['rough'] + .25 * k, .05, 1); q['metal'] = q['metal'] * (1 - .8 * k); return q
def material(mt, c, m):
    P, z = c['P'], 0 * c['d']
    if mt in ('steel', 'steel2'):                        # 불에 그을린 강철: 검은 산화막이 얼룩지고 모서리는 닳아 밝다
        q = m.steel(c, *((.215, .64, (.95, .97, 1.)) if mt == 'steel' else (.250, .70, (1, .97, .92))), border=False, soot=1.15); n = m.fbm(P, 9, 4, 31); k = ss(.47, .60, n + .10 * (m.fbm(P, 60, 3, 7) - .5)); w = m.g(n, .465, .022) * .55
        q['col'] = m.mix(q['col'], q['col'] * rgb3(.30, .28, .29), k * .85); q['col'] = m.mix(q['col'], rgb3(.20, .115, .055), w * .5); q['rough'] = clamp(q['rough'] + .20 * k, .05, 1); q['h'] += .00025 * k * (m.fbm(P, 180, 2, 3) - .5); return ash(q, c, m, .28)
    if mt == 'leather': return ash(m.leather(c, (.092, .047, .027), .50), c, m, .30)
    if mt == 'boot': return m.leather(c, (.050, .032, .024), .48)
    if mt == 'vest': return m.cloth(c, (.040, .029, .023), .0052, .88, .00024, dust=.4)
    if mt == 'coat':                                     # 재가 앉은 두꺼운 외투천. 안감은 검붉다
        q = m.cloth(c, (.034, .032, .034), .0058, .94, .00032); inn = c['inn'][..., None]; n = m.fbm(P, 7, 4, 13); q['col'] = q['col'] * (.70 + .62 * n)[..., None]; q['col'] = q['col'] * (1 - inn) + rgb3(.050, .010, .009) * (.5 + n)[..., None] * inn; return ash(q, c, m, .20)
    if mt == 'scarf':                                    # 굵은 실로 성기게 짠 천: 날실과 씨실이 번갈아 떠오른다
        a, b, d = c['su'], c['sv'], c['d']; p = .0046; w = m.fbm(P, 40, 2, 3) * .0022; i_, j_ = np.floor((a + w) / p), np.floor((b + w) / p); x, y = np.mod((a + w) / p, 1) - .5, np.mod((b + w) / p, 1) - .5; o = np.mod(i_ + j_, 2); wa, we = np.sqrt(clamp(1 - (x / .47) ** 2)), np.sqrt(clamp(1 - (y / .47) ** 2)); hi = np.where(o > .5, wa * (.55 + .45 * cos(y * pi)), we * (.55 + .45 * cos(x * pi)))
        tw = .5 + .5 * sin(np.where(o > .5, (b + a * .5), (a + b * .5)) / .0013 * pi); yarn = _h1(np.where(o > .5, i_, j_ + 977)); n = m.fbm(P, 14, 4, 2); fuzz = m.fbm(P, 500, 2, 9)
        col = rgb3(.180, .021, .011) * (.42 + .62 * hi + .30 * (yarn - .5) + .35 * (n - .5) + .16 * (tw - .5) + .25 * (fuzz - .5))[..., None]; col = m.mix(col, rgb3(.235, .070, .042), clamp(ss(.55, .80, m.fbm(P, 22, 4, 8)) * .45 * hi)); col = m.mix(col, rgb3(.030, .010, .008), clamp((.70 - c['ao']) * 1.1, 0, .62)); q = dict(col=np.maximum(col, 0), rough=z + .96, metal=z, h=.00075 * hi + .0001 * tw + .0012 * (m.fbm(P * [1, .6, 1], 24, 3, 3) - .5)); return ash(q, c, m, .22)
    if mt == 'ember': q = m.leather(c, (.012, .010, .010), .9, st=False); q['emi'] = np.zeros(P.shape); return q      # 빛은 finish 의 coal 이 넣는다
    if mt == 'skin':                                     # 그을음이 눈가와 입가리개 둘레에 앉은 살빛
        b = finish.b; X = P * [1, 1, 1]; r = np.linalg.norm(P - np.where(P[:, :1] > 0, b.eye, b.eye * [-1, 1, 1]), axis=1); c = {**c, 'lid': ss(.0182, .0164, r)}; a = np.arctan2(abs(P[:, 0]), P[:, 2] - .03); hl = np.interp(a, [0, .55, .95, 1.35, 1.6, 2.1, pi], [.708, .712, .690, .640, .640, .605, .570]); c['scalp'] = ss(-.004, .010, P[:, 1] - hl + (noise(P, 320) - .5) * .012)
        q = m.skin(c, b, HAIR, tone=(.395, .225, .160), beard=1., brow=1.12, strands=1., ring=1.7); n = m.fbm(P, 34, 4, 5); n2 = m.fbm(P * [1, .35, 1], 60, 3, 9); ey = np.exp(-(((abs(P[:, 0]) - .034) / .034) ** 2 + ((P[:, 1] - .640) / .016) ** 2)) * (P[:, 2] > .06); k = clamp((.85 * ey + .8 * ss(.632, .606, P[:, 1]) * ss(.02, .06, P[:, 2]) + .35 * ss(.675, .70, P[:, 1])) * ss(.30, .62, .5 * n + .5 * n2)) * (1 - c['lid'])
        q['col'] = m.mix(q['col'], rgb3(.030, .024, .022), k * .72); q['rough'] = clamp(q['rough'] + .18 * k - .10 * ss(.60, .75, m.fbm(P, 90, 3, 2)) * (1 - k), .05, 1); return q
    raise ValueError(mt)
_h1 = lambda i: np.mod(sin(np.asarray(i, float) * 127.1 + 11.7) * 43758.5453, 1)

def finish(out, c, pid, parts, m):
    """부품 고유의 그림: 숯불이 새는 균열, 베인 자국, 뜯어낸 문장 자리, 봉제선"""
    name = np.array([p.name for p in parts]); g = m.g; c = {k: np.nan_to_num(z) for k, z in c.items()}
    def of(*pre): return np.isin(pid, [i for i, n in enumerate(name) if n.startswith(pre) and not n.endswith(('_in', '_hem'))]).astype(float)
    def own(*q): return np.isin(pid, [i for i, n in enumerate(name) if n in q]).astype(float)
    d, P = c['d'], c['P']; n = m.fbm(P, 45, 3, 2); nf = m.fbm(P, 150, 3, 17); u, v, L, H, su, sv = (c[k] for k in ('u', 'v', 'L', 'H', 'su', 'sv')); X = (u - .5) * L; Y = (v - .5) * H
    def tint(k, col, a=1.): out['col'] = m.mix(out['col'], rgb3(*col), clamp(k * a))
    seams = ss(.76, .97, 1 - abs(m.fbm(P, 52, 3, 71) * 2 - 1))                                                                # 숯덩이 사이의 갈라진 틈
    def coal(k, heat):
        """숯불 네 단계: 검은 숯 → 검붉음 → 주황 → 몇 점의 흰 불씨. k 자리, heat 0~1"""
        q = clamp(heat * (.22 + .75 * nf + .85 * seams)) * (k > .02); fl = ss(.60, .72, m.fbm(P, 210, 2, 23)); tint(k, (.009, .008, .008)); tint(k * fl * ss(.40, .15, q), (.10, .094, .088), .7); out['metal'] *= 1 - clamp(k); out['rough'] = lerp(out['rough'], .92, clamp(k))
        out['emi'] += (rgb3(.22, .012, .001) * ss(.12, .30, q)[..., None] + rgb3(.52, .098, .004) * ss(.44, .62, q)[..., None] + rgb3(.22, .30, .07) * ss(.80, .98, q)[..., None]) * (k * (1 - .75 * fl))[..., None]
    def temper(k, x, w):
        """달궈진 쇠의 빛깔: 틈에서 멀어지며 짚빛 → 자줏빛 → 푸른빛"""
        for a, col in ((1.7, (.30, .185, .070)), (2.7, (.145, .062, .085)), (3.8, (.060, .085, .135))): tint(g(abs(x), w * a, w * .55) * k, col, .50 * (.5 + n))
    def crack(k, x, y, w, heat, seed=0, wob=.012):
        """들쭉날쭉 갈라진 틈. x 선까지의 거리, y 선을 따라 잰 길이"""
        x = x + (m.fbm(P, 58, 3, 5 + seed) - .5) * wob; wv = w * (.30 + 1.25 * noise(P, 42, 9 + seed)); e = ss(1.12, .82, abs(x) / wv) * k; core = clamp(1 - abs(x) / wv); br = ss(.955, .990, 1 - abs(m.fbm(P, 40, 3, 61 + seed) * 2 - 1)) * g(x, 0, w * 5) * k * (1 - e)      # 곁가지 실금
        temper(k * (1 - e) * clamp(heat * 2), x, w); lip = g(abs(x), wv * 1.35, w * .30) * k; out['h'] += .0009 * lip - .0030 * e - .0011 * br; tint(lip, (.42, .37, .31), .40); tint(br, (.010, .009, .009), .9); coal(e, heat * (.35 + .80 * core ** .8)); out['emi'] += rgb3(.20, .014, .001) * (br * ss(.35, .7, heat))[..., None]
    def rivet(k, inset, step, r=.0030):
        k = k * (np.minimum(L, H) > inset * 2.4); q = m.rivets(c, inset, step, 0); e = ss(r * 1.05, r * .84, q) * k; out['h'] += .0015 * e * np.sqrt(clamp(1 - (q / r) ** 2 * .8)); tint(e, (.40, .33, .25), .7 * ss(.3, .6, n) + .15); tint(g(q, r * 1.35, r * .3) * k, (.012, .010, .009), .85)

    # ── 강철: 큰 판에만 테를 두르고, 겹판은 아랫단에 골 하나. 못은 실제로 물리는 자리에만
    m.dents(out, c, of('breast', 'wing', 'bk', 'cu', 'greave', 'poleyn', 'paul', 'lame', 'tl', 'mask', 'hardplate')); m.trimmed(out, c, of('breast', 'greave', 'vamb'), .0075, .0008, line=.0045, lit=.35); m.trimmed(out, c, of('polU', 'polL', 'vert', 'handplate', 'poleyn', 'couter'), .0055, .0007, line=0, lit=.35)
    k = of('paul', 'lame', 'cu', 'tl', 'wing', 'bkU', 'bkL', 'hardplate') - of('cuff'); m.groove(out, c, k, sv - .0068, .0011, .0009); tint(k * ss(.016, .0, H - sv), (.018, .016, .016), .55)      # 위판 밑으로 들어가는 자리는 그늘지고 때가 낀다
    rivet(of('breast', 'greave'), .0085, .085); rivet(of('vamb'), .0085, .060); k = of('paul1', 'paul2', 'paul3', 'paul4', 'lame', 'cu', 'tl', 'hardplate')
    pin = np.hypot(np.minimum(su, L - su) - .0095, sv - H * .55); e = ss(.0040, .0032, pin) * k; out['h'] += .0016 * e; tint(e, (.36, .29, .21), .75); tint(g(pin, .0050, .0010) * k, (.010, .009, .008), .85)                                  # 겹판을 꿰는 축못
    k = of('breast')
    for i in range(3): m.groove(out, c, k * ss(.10, .16, u) * ss(.80 - .10 * i, .72 - .10 * i, u), (v - (.16 + .12 * i) - .16 * u + .10 * u * u) * H, .0015, .0011)
    k = of('greave')
    for i in (-1, 1): m.groove(out, c, k * ss(.10, .16, v) * ss(.88, .82, v), X - i * .0185, .0014, .0012)
    m.gloved(out, c, of('glove'), finish.b.B); k = of('knuckle', 'toe'); m.dents(out, c, k, 120, .0004); m.trimmed(out, c, of('toe'), .008, .0009, line=.006); m.groove(out, c, of('toe') * ss(.10, .2, v), abs(X) - .020, .0013, .0010)

    # ── 왼가슴: 헬의 문장을 뜯어낸 자리. 심장 모양으로 패어 어둡고, 가장자리에 뜯기다 남은 쇳조각이 조금 붙어 있다
    tint(of('wing'), (.075, .073, .076), .25); k = own('wing'); a0, a1 = .052, .86; R_ = .0205; n2, n3 = m.fbm(P, 75, 3, 27), m.fbm(P, 160, 3, 12); hx, hy = ((u - (S_['emb'][0] - a0) / (a1 - a0)) * L + (n2 - .5) * .0050) / R_, (P[..., 1] - S_['emb'][1] + (n3 - .5) * .0030) / R_
    r2 = hx ** 2 + hy ** 2 - 1; f = r2 ** 3 - hx ** 2 * hy ** 3; gx, gy = 6 * hx * r2 ** 2 - 2 * hx * hy ** 3, 6 * hy * r2 ** 2 - 3 * hx ** 2 * hy ** 2; e_ = f / (np.hypot(gx, gy) + .12) * R_; i = ss(.0006, -.0008, e_) * k                                          # 심장 윤곽까지의 거리
    out['h'] -= .0021 * i; out['col'] = m.mix(out['col'], rgb3(.026, .022, .021) * (.45 + 1.1 * n3)[..., None], i * .94); out['rough'] = lerp(out['rough'], .90, i); out['metal'] = out['metal'] * (1 - .65 * i); tint(i * ss(.56, .66, n2), (.115, .080, .058), .55)              # 숨이 죽은 바닥과 녹
    an = np.arctan2(hy, hx); pc = (g(an, 2.55, .42) + g(an, -1.05, .30)) * i * ss(-.0052, -.0040, e_ + .0050 * (n3 - .5)); q = ss(.35, .55, pc); out['h'] += .0034 * q; tint(q, (.215, .205, .195), .9); out['metal'] = lerp(out['metal'], .85, q); out['rough'] = lerp(out['rough'], .50, q); tint(ss(.10, .30, pc) * (1 - q), (.004, .004, .004), .9)      # 남은 조각 둘
    lp = g(e_, .0011, .0007) * ss(.47, .60, n2) * k; out['h'] += .0014 * lp; tint(lp, (.36, .33, .30), .75); tint(g(e_, .0030, .0026) * (1 - lp) * k, (.022, .019, .018), .45)                                                                                             # 뜯기며 말려 올라온 가장자리
    for px, py, st_ in ((-.40, .38, 1.), (.55, .55, 1.9), (.22, -.42, 1.3)): q = np.hypot((hx - px) / st_, hy - py + .3 * (hx - px)) * R_; hl = ss(.0022, .0015, q + (n3 - .5) * .0014) * k; out['h'] -= .0032 * hl; tint(hl, (.002, .002, .002)); lp = g(q, .0028, .0006) * k * ss(.42, .55, n3); out['h'] += .0010 * lp; tint(lp, (.26, .235, .21), .7)      # 못이 뽑히며 찢긴 구멍
    for t0, off_, z0, z1 in ((.62, .0030, .010, .034), (.50, .0074, .013, .028), (.76, -.0010, .017, .030)): a, b = (hx * cos(t0) + hy * sin(t0)) * R_, (-hx * sin(t0) + hy * cos(t0)) * R_; z_ = g(b, off_ - .004, .0006) * ss(z0, z0 + .003, a) * ss(z1, z1 - .008, a) * k; out['h'] -= .0010 * z_; tint(z_, (.40, .375, .345), .8)      # 지렛대가 미끄러진 자국

    # ── 등: 비껴 벤 자국. 쇠는 말려 올라가 반짝이고 천은 갈라져 굵은 실로 꿰맸다
    sd, st = slash(P); bk = (P[..., 2] < -.02) * 1.; k = of('bk'); e = g(abs(sd), .0100, .0030) * k; tint(e, (.74, .70, .65), .85); out['rough'] = lerp(out['rough'], .30, e * .7); temper(k * ss(.02, .15, st) * ss(1., .85, st), abs(sd) - .004, .0062); tint(g(sd, 0, .0085) * k, (.030, .020, .016), .45)
    k = of('rift', 'core'); xr = np.where(of('rift') > 0, sd, X); coal(k, (.95 - .45 * ss(.001, .010, abs(xr))) * (.10 + 1.15 * ss(.22, .72, noise(P, 30, 6))) * np.where(of('rift') > 0, ss(-.02, .16, st) * ss(1.02, .80, st), ss(0, .22, v) * ss(1.05, .75, v) + .15)); out['h'] += k * (.0032 * (m.fbm(P, 120, 3, 4) - .5) - .0030 * seams)
    k = (of('vest') + of('mantle')) * bk * ss(-.16, -.13, st) * ss(1.16, 1.12, st); xs = sd + (n - .5) * .005; e = ss(.0042, .0028, abs(xs)) * k; coal(e * ss(1.2, 1.0, st), .55 + .5 * n); out['h'] -= .0024 * e - .0010 * g(abs(xs), .0055, .0020) * k; tint(g(abs(xs), .0048, .0014) * k, (.12, .10, .085), .6)
    ln = st * np.linalg.norm(CUT[1] - CUT[0]); w_ = (np.mod(ln / .0135, 1) - .5) * .0135 + sd * .28; th = g(w_, 0, .0011) * ss(.0125, .0110, abs(sd)) * k; out['h'] += .0014 * th; tint(th, (.36, .30, .22), .9); tint(g(abs(w_), .0024, .0010) * ss(.0125, .0110, abs(sd)) * k, (.010, .009, .009), .5)

    # ── 숯불이 새는 균열: 팔뚝, 정강이, 가슴판의 실금, 콧등을 비껴 간 금
    k = of('vamb'); crack(k * ss(.10, .20, v) * ss(.92, .82, v), X - .004, sv, .0052, (.18 + .85 * noise(P, 15, 3)) * ss(.08, .30, v) * ss(.95, .70, v))
    k = of('greave'); crack(k * ss(.08, .16, v) * ss(.90, .80, v), X + .003, sv, .0056, (.15 + .85 * noise(P, 13, 5)) * ss(.05, .30, v) * ss(.94, .66, v), 3)
    tint(of('mask', 'jaw', 'bridge'), (.030, .030, .032), .50); out['rough'] = clamp(out['rough'] + .10 * of('mask', 'jaw', 'bridge'), .05, 1)      # 얼굴의 쇠도 가슴판만큼 그을었다
    k = of('mask'); sl = np.zeros(d.shape); co = sl.copy()                                                              # 입가리개의 세 줄 숨구멍: 깊은 틈 속에서만 빛난다
    for i in range(3):
        for sg in (-1, 1): cu = .5 + sg * (.205 + .036 * i); cv = .47 + .035 * i; q = (abs(u - cu - sg * (v - cv) * .16) / .0092) ** 2 + (abs(v - cv) / (.165 - .022 * i)) ** 4; sl = np.maximum(sl, ss(1.25, .8, q) * k); co = np.maximum(co, ss(1., .1, q) * k)
    lp = ss(.02, .4, sl) * (1 - ss(.5, .95, sl)); out['h'] += .0011 * lp - .0036 * ss(.4, .9, sl); tint(lp, (.45, .42, .38), .5); coal(ss(.45, .85, sl), co * (.42 + .62 * n) * ss(.10, .55, 1 - v + .15)); tint(g(sl, .12, .12) * k, (.012, .010, .010), .5)
    crack(k * ss(.66, .74, v) * (u > .5), (u - .585) * L + .55 * (v - .86) * H, sv, .0017, .30 + 0 * d, 11, .009); m.groove(out, c, of('jaw', 'bridge'), d - .0048, .0009, .0007)
    q = np.abs(np.mod(X / .0105 + .5, 1) - .5) * .0105; e = own('jaw') * ss(.0016, .0009, q) * ss(.030, .026, abs(X)) * ss(.0105, .013, sv) * ss(.0095, .012, H - sv); out['h'] -= .0022 * e; tint(e, (.005, .005, .005)); out['metal'] *= 1 - e                                             # 턱판의 숨틈
    k = of('mask', 'jaw'); tint(k * ss(.50, .75, m.fbm(P * [1, .4, 1], 30, 4, 19)), (.016, .014, .014), .55)

    # ── 천: 조끼의 누빔, 두건 이음선, 자락의 덧댄 헝겊
    k = of('vest'); a = lerp(.30, 2 * pi - .30, u); r_ = L / (2 * pi - .60); sx = np.minimum(abs(a - pi / 2), abs(a - 3 * pi / 2)); m.seam(out, c, k * (a > 1.2) * (a < 5.1), (a - pi) * r_, sv)
    cut = (sx - .62 - .22 * (v - .4)) * r_; m.quilt(out, c, k * ss(.001, -.003, cut), (a - pi / 2) * r_, sv, .030, .0028); m.seam(out, c, k, cut, sv, .0048)
    k = of('hood'); fi, rr = pull(P); wv = 5. * m.fbm(P, 9, 3, 41); cr = lambda x, p: (.5 + .5 * sin(x)) ** p                                                                       # 두건의 잔주름: 골에는 때가, 등성이에는 닳은 빛
    a = cr(fi * 34 + wv, 2.6) * ss(.05, .13, rr) * (P[..., 2] > -.13) * ss(.80, .70, P[..., 1]) + .7 * cr(P[..., 1] * 165 - 690. * P[..., 0] ** 2 + .25 * wv, 2.6) * ss(.72, .60, P[..., 1]) * ss(-.02, -.09, P[..., 2]) + .6 * cr(abs(P[..., 0]) * 125 - P[..., 2] * 30 + 1.2 * wv, 2.4) * ss(.735, .775, P[..., 1]) * ss(.008, .025, abs(P[..., 0])) * (P[..., 2] > -.10); b_ = m.fbm(P * [1, .5, 1], 22, 3, 44)
    out['h'] += k * (.0024 * a + .0012 * b_) * ss(.03, .06, sv); out['col'] = out['col'] * (1 + k * ss(.03, .06, sv) * (.55 * clamp(a) + .5 * (b_ - .5) - .24))[..., None]
    k = of('hood'); th = (.17, .145, .118); m.seam(out, c, k * ss(.05, .08, v), X, sv, 0, th); m.seam(out, c, k * ss(.10, .13, v), abs(X) - (.125 - .030 * v), sv, .0046, th); m.seam(out, c, k * ss(.036, .044, sv), sv - .046, su, .0040, th)
    k = of('mantle'); m.seam(out, c, k * ss(.02, .03, d), H - sv - .034, su, 0)
    k = of('skirt_'); m.seam(out, c, k * ss(.0, .1, v), X + .012 * sin(v * 5), sv, .0046); m.seam(out, c, k, sv - .100, su, .0046)
    m.patch(out, c, of('skirt_t1'), X + .062, sv - .33, .072, .088); m.patch(out, c, of('skirt_t2'), X - .040, sv - .27, .060, .070, (.050, .052, .058)); m.patch(out, c, of('mantle'), X - .235, sv - .110, .052, .044)
    # ── 장화: 목 테, 옆 이음선, 밑창 박음질과 홈
    k = of('boot') - of('bootstrap'); m.seam(out, c, k, H - sv - .024, su, .0045, (.21, .15, .10)); m.seam(out, c, k * ss(.0, .02, H - sv - .024), np.minimum(abs(u - .27), abs(u - .73)) * L, sv, .0040, (.21, .15, .10))
    k = of('vamp'); e_ = np.minimum(su, L - su); m.seam(out, c, k, e_ - .0085, sv, 0); m.seam(out, c, k * ss(.02, .03, e_), sv - .115, su, .0042, (.21, .15, .10)); out['col'] = m.mix(out['col'], out['col'] * .55, clamp(k * ss(.016, .003, e_)))
    k = of('sole'); s_ = u * L; lug = ss(.30, .42, abs(np.mod(s_ / .0165, 1) - .5)); out['h'] -= .0030 * lug * k * ss(.62, .48, v); out['col'] = m.mix(out['col'], out['col'] * .35, clamp(lug * k * ss(.62, .48, v) * .8)); st_ = m.stitch(s_, (v - .80) * H, 0, .0085, .0013) * k; out['h'] += .0008 * st_ - .0012 * g((v - .60) * H, 0, .0013) * k; tint(st_, (.24, .185, .12), .9)

    # ── 타들어 간 천: 가장자리에서 숯이 되고, 군데군데만 아직 붉다
    def burn(k, t, reach, gate, seed, hot=1.):
        """t 타는 가장자리까지의 거리, reach 그을린 너비, gate 0~1 클수록 불씨가 드물다"""
        t = t + (m.fbm(P, 70, 3, 9 + seed) - .5) * reach * .7; ch = ss(reach, reach * .12, t) * k; tint(ch, (.007, .006, .006), .93); out['rough'] = lerp(out['rough'], .96, ch); tint(g(t, reach * 1.05, reach * .25) * k, (.075, .040, .022), .45)
        a = ss(gate - .07, gate + .12, m.fbm(P, 24, 3, 21 + seed)); coal(g(t, reach * .10, reach * .11) * k * ss(.05, .4, a), a * hot)
    allof = lambda pre: np.isin(pid, [i for i, q in enumerate(name) if q.startswith(pre) and not q.endswith('_in')]).astype(float)
    k = allof('skirt_'); burn(k, H - sv, .070, .52, 0); burn(k * ss(.10, .30, v), np.minimum(su, L - su), .018, .62, 4)
    for i, (a, top) in enumerate(((.22, .52), (.55, .66), (.83, .45))): crack(of('skirt_') * ss(top, top + .10, v), (u - a) * L + .010 * sin(sv * 23 + i * 2), sv, .0034, ss(top, 1., v) * (.12 + .85 * noise(P, 16, 30 + i)), 20 + i, .020)      # 자락을 타고 오르는 불
    burn(allof('hood') * (sv < .10), sv, .024, .58, 7, .66); burn(allof('scarfend'), d, .030, .50, 11); burn(allof('mantle') * (v > .5), H - sv, .020, .60, 13, .8); k = of('scarf0', 'scarf1'); burn(allof('scarf0') * (v < .4), sv, .010, .62, 15, .8)
    # ── 버클과 등불
    k = of('buckle'); rr = np.hypot(X, Y); e = g(rr, .0118, .0034) * k; out['h'] -= .0016 * e; coal(clamp(e * 1.3), .50 + .45 * n); coal(of('lampg'), .42 + .62 * noise(P, 60, 8))

def hair(b):
    """두건 밑으로 흘러내린 앞머리"""
    D = b.M['skull']; rng = np.random.default_rng(11); out = []
    for i in range(64):
        a = pi + rng.uniform(-.95, .95); t = rng.uniform(.42, .70); r = D(np.array(a), np.array(t), .003); s = np.sign(r[0] + .012); out_ = unit(r - D.c0); part = .55 * s + rng.normal(0, .22)
        d0 = unit(out_ * .30 + np.array([part * .35, .02, .75])); d1 = unit(np.array([part * .75 + s * .2, -1.0, -.02 + .15 * rng.random()])); L = rng.uniform(.095, .150) * (1.15 if abs(r[0]) > .04 else .85)
        if abs(r[0] + (d0[0] + d1[0]) * L * .5) > .080: continue
        out.append((r, d0, d1, L, rng.uniform(.013, .021), np.array([1., 0, 0]) * np.sign(1) + np.array([0, 0, -.5 * s]), int(rng.integers(4)), 6))
    return out
