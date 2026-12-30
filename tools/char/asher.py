"""애셔(ASHER): 불씨 사슬을 쓰는 방랑 기사. 그을린 강철, 기름 먹인 두꺼운 천, 가죽, 녹슨 붉은 목도리"""
import numpy as np
import hero0
from kit import *
import mh
spec = hero0.spec; W = 1.0
TAILS = []   # 옷자락 뼈: (이름, 부모, 시작점, 끝점)

flat = lambda w, h: [(-w / 2, 0), (w / 2, 0), (w * .44, h), (-w * .44, h)]      # 얇은 끈 단면. 밑면은 안 보인다
def build(b):
    M, B = b.M, b.B; P = []; add = lambda *q: [P.extend(x if isinstance(x, list) else [x]) for x in q] and None
    def pair(q):
        for x in (q if isinstance(q, list) else [q]): P.extend([x, flip_x(x)])
    T, T2 = M['torso'], M['torso2']; val = lambda f, u: f(u) if callable(f) else np.full_like(u, f, float)
    # ───── 몸통: 두꺼운 천 조끼(외투 윗부분). 앞은 열려 있다
    def vest(u, v):
        a = lerp(.30, 2 * pi - .30, u); side = np.exp(-((np.minimum(abs(a - pi / 2), abs(a - 3 * pi / 2))) / .42) ** 2); top = .375 - .15 * side; bot = .035
        y = lerp(bot, top, v); fold = .0016 * sin(a * 9 + y * 22) * (1 - ss(.05, .2, y)) + .002 * sin(y * 60 + 4 * sin(a * 2)) * side; return T(a, y, .0125 + fold + .003 * (1 - v))
    add(sheet('vest', vest, np.linspace(0, 1, 49), np.linspace(0, 1, 13), 'coat', 'body', 'outfit', .004, back=False))
    # ───── 가슴 갑옷: 좌우 가슴판, 배 비늘판 셋, 등판과 척추
    ribs = lambda u, v, x, y: .0022 * ss(.0, .004, y - .012) * (1 - ss(.0, .004, y - .019))
    def pec(u, v, x, y): return .010 * sin(pi * clamp(v * 1.05)) * ss(0, .3, u) * (1 - .4 * u) - .0022 * np.exp(-((v - .30 - .22 * u) / .035) ** 2) - .0015 * np.exp(-((x - .012) / .003) ** 2)
    pair(panel('breast', lambda a, y, o: T2(a, y, o), .035, 1.12, lambda u: .205 + .035 * u ** 1.5, lambda u: .392 - .02 * u - .10 * u ** 3, .020, .008, .006, 16, 12, 'steel', {'chest': 1}, relief=pec))
    for i in range(3):
        add(panel(f'lame{i}', lambda a, y, o, i=i: T2(a, y, o), -.80 + i * .06, .80 - i * .06, lambda u, i=i: .148 - i * .052 - .016 * (1 - abs(2 * u - 1) ** 1.6), lambda u, i=i: .222 - i * .052 - .010 * (1 - abs(2 * u - 1) ** 1.6), .0205 - i * .0022, .005, .004, 22, 4, 'steel', {'spine': .55 + .2 * i if i < 2 else 1, 'chest': .45 - .2 * i if i < 2 else 0}, relief=lambda u, v, x, y: .004 * np.exp(-((u - .5) / .05) ** 2)))
    pair(panel('backplate', lambda a, y, o: T2(a, y, o), pi - .07, pi - 1.05, lambda u: .15 + .10 * u, lambda u: .385 - .03 * u - .08 * u ** 3, .0165, .007, .005, 12, 12, 'steel', {'chest': 1}, relief=lambda u, v, x, y: .006 * sin(pi * v) * sin(pi * clamp(u * 1.1)) - .0022 * np.exp(-((v - .35 - .3 * u) / .03) ** 2)))
    for i in range(7):
        y = .085 + i * .045; k_ = 1 + .16 * sin(pi * i / 6); add(panel(f'vert{i}', lambda a, y, o: T2(a, y, o), pi - .150 * k_, pi + .150 * k_, lambda u, y=y: y - .002 - .020 * (1 - abs(2 * u - 1)) ** 1.3, lambda u, y=y: y + .040 - .016 * abs(2 * u - 1) ** 1.2, .0195 + .0006 * i, .0055, .0035, 8, 3, 'steel2', {'chest': 1} if y > .2 else {'spine': 1}, warp=lambda a, y, u, v: (pi + (a - pi) * (1.06 - .42 * v), y), relief=lambda u, v, x, z: .0125 * np.exp(-((u - .5) / .10) ** 2) * (1 - .75 * v) + .0030 * (1 - v)))
    # ───── 허리띠 둘
    def belt(name, y0, tilt, off, w, h, bone='pelvis', n=42, a0=0):
        a = np.linspace(0, 2 * pi, n, endpoint=False); y = y0 + tilt * sin(a + a0); p = T2(a, y, off); up = T2(a, y, off + .02) - p; add(sweep(name, p, flat(h, w), 'strap', {bone: 1}, 'outfit', up=up, closed=True))
    belt('belt', .052, 0, .0145, .006, .046); belt('belt2', -.012, .022, .0185, .005, .030, a0=.4)
    add(panel('buckle', T2, -.21, .21, .024, .084, .024, .006, .004, 8, 5, 'bronze', {'pelvis': 1}, relief=lambda u, v, x, y: -.005 * ss(.0, .003, np.minimum(np.minimum(x, x.max() - x), np.minimum(y, y.max() - y)) - .009) + .006 * np.exp(-(((x - x.max() / 2) / .010) ** 4 + ((y - y.max() / 2) / .010) ** 4))))
    # 주머니
    def pouch(name, a, y, w, h, dp, flap=.45):
        def f(u, v): return None
        q = lambda aa, yy, o: T2(aa, yy, o); da = w / 2 / .15
        fat = lambda u, v, x, z: dp * (sin(pi * clamp(u * .92 + .04)) ** .45) * (sin(pi * clamp(v * .9 + .05)) ** .5) * (.8 + .35 * (1 - v))
        add(panel(name, q, a - da, a + da, y - h, y, .019, .004, .004, 9, 9, 'leather', {'pelvis': .75, 'hipU' + ('L' if sin(a) > 0 else 'R'): .25}, 'outfit', relief=fat, rnd=1))
        add(panel(name + '_f', q, a - da * 1.06, a + da * 1.06, lambda u: y - h * flap - .010 * sin(pi * u), y + .006, .0235, .003, .003, 9, 5, 'leather', {'pelvis': .75, 'hipU' + ('L' if sin(a) > 0 else 'R'): .25}, 'outfit', relief=lambda u, v, x, z: dp * 1.06 * (sin(pi * clamp(u * .92 + .04)) ** .45) * (1 - .92 * ss(.55, 1, v))))
    pouch('pouch1', 1.02, .03, .062, .075, .026); pouch('pouch2', 1.56, .028, .055, .066, .024); pouch('pouch3', 2 * pi - .92, .03, .050, .062, .020)
    # ───── 외투 자락: 옆 둘, 뒤 둘. 골반 둘레에서 퍼지며 주름진다
    def skirt(name, a0, a1, y1, flare, seed, k):
        ac = (a0 + a1) / 2; L = -.0 - y1
        def f(u, v):
            a = lerp(a0, a1, u); y = lerp(.045, y1, v); d = (.045 - y); r0 = T2.rad(a, np.maximum(y, -.03)); cx = 0
            hip = .012 * ss(0, .12, d); fl = flare * d ** 1.15; fd = (d ** .9) * .085 * (sin((u * k + .25) * 2 * pi + seed) * .6 + .4 * sin((u * k * 1.9 + seed) * 2 * pi + d * 3)) * ss(.02, .3, d)
            r = r0 + .021 + hip + fl + fd * .55; aa = a + (u - .5) * .10 * d + .03 * sin(d * 7 + seed); rag = np.random.default_rng(int(seed * 10)).uniform(0, 1, 29) * np.tile([1, .25, .8, .1], 8)[:29]; hem = (-.02 * sin(u * 9 + seed) + .105 * np.interp(u, np.linspace(0, 1, 29), rag) - .03) * v ** 7
            p = np.stack([sin(aa) * r, y + hem, cos(aa) * r * (1 - .1 * d)], -1); return p
        t = f(np.array([.5, .5]), np.array([0, 1.])); TAILS.append((name, 'pelvis', t[0], t[1]))
        add(sheet('skirt_' + name, f, np.linspace(0, 1, 29), np.r_[0, .03, np.linspace(.08, .94, 12), .975, 1], 'coat', 'tail:' + name, 'outfit', .0045, back=True, hem=(1, 1, 0, 0), two=False))
    skirt('t0', pi - .02, pi - 1.02, -.62, .30, .3, 2.2); skirt('t1', pi + 1.02, pi + .02, -.60, .30, 1.7, 2.2); skirt('t2', 2.02, .98, -.50, .24, 2.9, 1.8); skirt('t3', 2 * pi - .98, 2 * pi - 2.02, -.52, .24, 4.1, 1.8)
    pair(panel('tasset', T2, .10, .78, lambda u: -.165 + .055 * abs(2 * u - 1) ** 1.6 + .02 * u, .020, .024, .005, .004, 9, 12, 'leather', {'pelvis': .55, 'hipUL': .45}, 'outfit', relief=lambda u, v, x, y: .018 * (1 - v) + .003 * np.exp(-((u - .5) / .08) ** 2)))
    pair(panel('tassetp', T2, .17, .71, lambda u: -.138 + .045 * abs(2 * u - 1) ** 1.6 + .02 * u, -.035, .0295, .005, .004, 9, 8, 'steel', {'pelvis': .55, 'hipUL': .45}, 'armor', relief=lambda u, v, x, y: .018 * (1 - v * .72) + .004 * np.exp(-((u - .5) / .08) ** 2)))
    # 가슴 화로: 두 가슴판 사이로 새는 불씨
    add(panel('core', T2, -.075, .075, .195, .400, .0165, .003, .003, 4, 10, 'ember', {'chest': 1}, 'armor'))
    # 어깨에서 허리로 비껴 멘 가죽띠와 사슬
    a = np.linspace(0, 2 * pi, 48, endpoint=False); y = .205 - .150 * sin(a + .25); lift = np.where(y > .19, .034, .030); p = T2(a, clamp(y, .045, .352), lift); up = T2(a, clamp(y, .045, .352), lift + .02) - p; add(sweep('bandolier', p, flat(.034, .0045), 'strap', 'spine3', 'outfit', up=up, closed=True))
    for nm, j in (('bkA', 27), ('bkB', 5)): add(strapbuckle(nm, p[j] + unit(up[j]) * .0045, p[j + 1] - p[j - 1], up[j], .034, 'spine3', 'outfit'))
    add(chain('bchain', lambda t: T2(lerp(-1.02, .98, t), lerp(.318, .062, t) - .016 * sin(pi * t), .048 - .006 * t), lambda t: T2(lerp(-1.02, .98, t), lerp(.318, .062, t), .09) - T2(lerp(-1.02, .98, t), lerp(.318, .062, t), .04), .0215, 'spine3', 'outfit', 1.32))
    # 허리 등불
    o = T2(np.array(-1.52), np.array(-.075), np.array(.055)); I = np.eye(3); LW = {'lamp': 1}
    add(revolve('lampb', [(.0005, -.044), (.017, -.044), (.0205, -.041), (.0205, -.036), (.0175, -.033)], o, I, 'bronze', LW, 'outfit', 12), revolve('lampg', [(.0165, -.034), (.0180, -.020), (.0180, .000), (.0155, .014)], o, I, 'ember', LW, 'outfit', 12), revolve('lampt', [(.0165, .012), (.0215, .013), (.0205, .018), (.012, .028), (.006, .031), (.006, .036), (.0004, .037)], o, I, 'bronze', LW, 'outfit', 12))
    for k in range(4): a = k * pi / 2 + pi / 4; q = o + np.array([sin(a), 0, cos(a)]) * .0188; add(sweep(f'lampr{k}', q + np.array([[0, y, 0] for y in np.linspace(-.036, .014, 3)]), rbar(.004, .003, .3, 1), 'bronze', LW, 'outfit', up=np.repeat([[sin(a), 0, cos(a)]], 3, 0), dens=.6))
    add(chain('lchain', lambda t: o + np.stack([0 * t, lerp(.036, .082, t), 0 * t], -1), lambda t: np.stack([0 * t + 1, 0 * t, 0 * t], -1), .013, LW, 'outfit', .75))
    # ───── 어깨 덮개(망토 깃)와 두건
    D = M['mantle']
    def mantle(u, v):
        a = lerp(.16, 2 * pi - .16, u); sd = abs(sin(a)); t0 = .30 + .04 * cos(a); t1 = lerp(.98, 1.20, sd ** 1.5) - .20 * np.exp(-((a - pi) / .9) ** 2) * 0 + .05 * cos(a) ; t = lerp(t0, t1, v)
        f = (.0045 * sin(a * 11 + 3 * sin(a * 3)) + .003 * sin(a * 23 + v * 5)) * ss(.15, .9, v) + .006 * v * sin(a * 5 + 1); drape = .020 + .010 * sin(pi * v) + .008 * v
        p = D(a, t, drape + f); return p
    add(sheet('mantle', mantle, np.linspace(0, 1, 51), np.r_[0, .06, np.linspace(.15, .96, 9), 1], 'coat', 'body7', 'outfit', .005, back=True, hem=(1, 1, 0, 1)))
    prof = np.array([[.722, .176], [.772, .136], [.803, .064], [.818, -.022], [.806, -.112], [.738, -.146], [.645, -.128], [.565, -.104], [.490, -.100], [.420, -.110]])   # 정수리선 (y, z)
    base = np.array([[.050, .420, .070], [.078, .424, .060], [.098, .430, .034], [.106, .434, -.004], [.100, .432, -.044], [.082, .428, -.074], [.060, .424, -.092], [.036, .422, -.103], [.016, .420, -.108], [.003, .420, -.110]])
    wid = np.array([.079, .097, .109, .110, .103, .088, .074, .064, .040, .008])
    hf = b.T[(b.V[b.T][:, :, 1] > .52).all(1)]; skull = bvh(b.V, hf); c0 = np.array([0, .62, .02])
    def clear(p):
        """머리 표면에서 떨어진 거리(가운데에서 바깥으로 잰다). 머리가 없는 방향은 9"""
        q = p.reshape(-1, 3); r = np.linalg.norm(q - c0, axis=1); n = (q - c0) / r[:, None]; h = [skull.ray_cast((c0 + d * .5).tolist(), (-d).tolist(), .5)[3] for d in n]; return np.array([9. if x is None else k - (.5 - x) for k, x in zip(r, h)]).reshape(p.shape[:-1])
    def hood(u, v, o=0):
        t = v; top = spline(prof, t); bs = spline(base, t); w = spline(wid[:, None], t)[..., 0]; s = np.sign(u - .5) + (u == .5); q = 1 - abs(2 * u - 1)          # q 0=밑단 1=정수리
        T0 = np.stack([0 * w, top[..., 0], top[..., 1]], -1); k = lambda x, y: np.stack([w * x, lerp(bs[..., 1], top[..., 0], y), lerp(bs[..., 2], top[..., 1], y)], -1)
        dz = lambda y: np.stack([0 * w, 0 * w, -.034 * y * (1 - ss(0, .30, t))], -1)
        ctl = np.stack([bs, k(1.03, .28) + dz(1.), k(1.02, .58) + dz(.8), k(.70, .87), T0 + [0, -.004, 0] * 1, ], 0); n = 4; x = q * n; i = np.minimum(np.floor(x).astype(int), n - 1); f = (x - i)[..., None]
        g = lambda j: np.take_along_axis(ctl, clamp(j, 0, n).astype(int)[None, ..., None].repeat(3, -1), 0)[0]
        a_, b_, c_, d_ = g(i - 1), g(i), g(i + 1), g(i + 2); d_ = np.where((i == n - 1)[..., None], np.stack([-g(i)[..., 0], g(i)[..., 1], g(i)[..., 2]], -1) * .75 + c_ * .25, d_)
        p = .5 * (2 * b_ + (c_ - a_) * f + (2 * a_ - 5 * b_ + 4 * c_ - d_) * f ** 2 + (3 * b_ - a_ - 3 * c_ + d_) * f ** 3); p[..., 0] = np.maximum(p[..., 0], 0) * s
        n_ = unit(p - c0); lo = 1 - q
        fold = .0085 * sin(t * 19 + lo * 4 * (1 + t)) * ss(.40, .95, lo) * ss(.04, .2, t) * (1 - ss(.9, 1, t)) + .0060 * sin(t * 13 - q * 8 + 1) * ss(.12, .35, t) * (1 - ss(.80, 1, q)) + .003 * sin(t * 37 + q * 4) * ss(.6, 1, lo) + .009 * sin(top[..., 0] * 62 + 2.2 * q) * ss(.52, .72, t) * (1 - ss(.93, 1, t)) * ss(.25, .8, q)
        fold += .0045 * np.exp(-((t - .012) / .014) ** 2)                                                                                                    # 말아 접은 앞단
        p = p + n_ * fold[..., None]; gap = .016 - clear(p); return p + n_ * (np.where(gap > -.02, .004 * np.log1p(np.exp(np.minimum(gap / .004, 30))), 0) * ss(.10, .3, t))[..., None]     # 뒤통수가 두건을 뚫지 않게 부드럽게 밀어낸다
    add(sheet('hood', hood, np.linspace(0, 1, 41), np.r_[0, .016, .036, np.linspace(.09, .97, 15), .995], 'coat', 'hood', 'hood', .006, back=True, hem=(0, 0, 1, 0)))
    hp = next(x for x in P if x.name == 'hood_in'); m_ = clear(hp.V)[hp.V[:, 2] < .02].min(); assert m_ > .003, f'머리가 두건을 뚫는다 {m_:.4f}'
    # ───── 목도리: 두 겹으로 감은 천
    def scarf(ph, r0, y0, amp, seed):
        def f(u, v):
            a = u * 2 * pi; c = v * 2 * pi; rr = np.interp(cos(a), [-1, 0, 1], [.140, .124, .104]) + r0; w = .025 * (1 + .18 * sin(a * 3 + seed)); h = .034 * (1 + .22 * sin(a * 2 + seed * 2)); yy = y0 + .012 * sin(a + ph) - .022 * ss(-.2, 1, cos(a)) * amp
            fd = 1 + .10 * sin(c * 5 + a * 3 + seed) + .07 * sin(c * 9 - a * 4) + .05 * sin(a * 13 + c * 2); x = rr + w * cos(c) * fd; return np.stack([sin(a) * x, yy + h * sin(c) * fd, cos(a) * x + .010], -1)
        return f
    for i, (ph, r0, y0, am, sd) in enumerate(((.4, .000, .486, .9, .5), (2.6, .014, .452, 1.3, 3.1))):
        f = scarf(ph, r0, y0, am, sd); us = np.linspace(0, 1, 37); vs = np.linspace(0, 1, 13)
        s = sheet(f'scarf{i}', f, us, vs, 'scarf', 'body7' if i else {'neck': .5, 'chest': .5}, 'hood', .003, back=False, hem=(0, 0, 0, 0)); s[0].W = {'neck': .45, 'chest': .55} if i == 0 else {'neck': .2, 'chest': .8}
        if np.sum((s[0].V - s[0].V.mean(0))[:, [0, 2]] * s[0].N[:, [0, 2]]) < 0: s[0].N *= -1; s[0].F = s[0].F[:, ::-1]
        add(s)
    # ───── 가면: 콧등부터 턱까지 덮는 강철
    H2 = M['head2']
    face = lambda u, v, x, y: .0070 * np.exp(-((u - .5) / .032) ** 2) * ss(.10, .5, v) * (1 - .3 * v) + .0045 * np.exp(-((abs(u - .5) - .105 - .05 * v) / .028) ** 2) * sin(pi * v) + .0018 * ss(.30, .27, abs(u - .5)) * ss(.13, .17, abs(u - .5)) * ss(.1, .2, v) * (1 - ss(.62, .72, v))
    add(panel('mask', M['mask'], -1.42, 1.42, lambda u: .503 + .078 * abs(2 * u - 1) ** 1.6, lambda u: .641 - .024 * np.sin(pi * clamp(abs(2 * u - 1) / .62)) ** 1.2, .0065, .0035, .003, 40, 18, 'steel', {'head': 1}, 'mask', relief=face, dens=1.9))
    # ───── 어깨 갑옷: 왼쪽은 크고 겹겹, 오른쪽은 가죽
    S = M['shoulder']
    boss = lambda n, off, m, w: revolve(n, [(.0265, -.004), (.0265, .004), (.024, .0065), (.019, .0065), (.0175, .0045), (.0150, .0045), (.0130, .0065), (.007, .0095), (.0004, .0100)], S(np.array(0.), np.array(0.), off), S.B, m, w, 'armor', 18)
    def lame(name, t0, t1, a0, a1, off, th, bone, mat='steel', crown=0, nu=18, nv=5, rel=None, bow=0.): return panel(name, lambda a, t, o: S(a, t, o), a0, a1, lambda u: t1 + bow * sin(pi * u), lambda u: t0 + bow * .6 * sin(pi * u), off, th, .005, nu, nv, mat, bone, relief=rel, crown=crown)
    edge = lambda u, v, x, y: .0028 * np.exp(-(((y - .010) / .0035) ** 2)) + .010 * np.exp(-((u - .5) / .045) ** 2) * (1 - v)
    sh = {'shUL': .62, 'clL': .38}
    add(lame('paul0', .02, .62, -pi, pi, .040, .008, {'clL': .7, 'shUL': .3}, 'steel', nu=30, nv=8, rel=edge), lame('paul1', .50, .92, -2.45, 2.45, .033, .007, sh, 'steel', nu=26, nv=5, rel=edge, bow=.05), lame('paul2', .82, 1.20, -2.2, 2.2, .026, .006, {'shUL': .85, 'clL': .15}, 'steel', nu=24, nv=5, rel=edge, bow=.07), lame('paul3', 1.10, 1.46, -1.95, 1.95, .020, .006, {'shUL': 1}, 'steel', nu=22, nv=5, rel=edge, bow=.09))
    r0 = lame('rp0', .02, .74, -pi, pi, .034, .006, {'clL': .65, 'shUL': .35}, 'leather', nu=26, nv=8, rel=lambda u, v, x, y: .002 * np.exp(-(((y - .010) / .003) ** 2))); r1 = lame('rp1', .64, 1.22, -2.1, 2.1, .026, .006, {'shUL': .85, 'clL': .15}, 'leather', nu=22, nv=6, bow=.08, rel=lambda u, v, x, y: .002 * np.exp(-(((y - .010) / .003) ** 2)))
    for q in (r0, r1): x = flip_x(q); x.mirror = None; x.name = q.name; P.append(x)
    add(*[padding(q) for q in P if q.name in ('paul0', 'paul1', 'paul2', 'paul3', 'rp0', 'rp1')])
    add(boss('boss', .0465, 'bronze', {'clL': .7, 'shUL': .3})); x = flip_x(boss('bossR', .0375, 'bronze', {'clL': .65, 'shUL': .35})); x.mirror = None; P.append(x)
    add(lame('under', .25, 1.40, -pi, pi, .012, .004, {'shUL': .8, 'clL': .2}, 'leather', nu=24, nv=6))
    # 왼 어깨의 목가리개와 뿔날
    def guard(u, v):
        a = lerp(-1.15, 1.15, u); r = .098 + .016 * v; h = .085 * v * (1 - .55 * abs(2 * u - 1) ** 2.2); p = np.stack([-.045 * cos(a) - .012 * v, .052 + h, sin(a) * r], -1); c = B['shL'].p + [-.005, -.012, 0]; return p + c
    add(sheet('guard', guard, np.linspace(0, 1, 19), np.r_[0, .08, .3, .55, .8, .95, 1], 'steel', {'clL': 1}, 'armor', .005))
    def horn(u, v):
        a = u * 2 * pi; r = .031 * (1 - v) ** .85 + .0006; rr = r * (1 - .30 * abs(sin(a * 2)) ** .8) * (1 + .22 * np.exp(-(v / .06) ** 2)); c = B['shL'].p + np.stack([.030 + .070 * v + .020 * v ** 2, .040 + .150 * v - .012 * v ** 2, -.012 - .030 * v ** 2], -1); ax = unit(np.array([.42, .90, -.12])); s = unit(np.cross(ax, [0, 0, 1.])); t = np.cross(s, ax)
        return c + (cos(a) * rr)[..., None] * s + (sin(a) * rr * 1.25)[..., None] * t
    add(sheet('horn', horn, np.linspace(0, 1, 13), np.r_[0, .04, .09, np.linspace(.2, .9, 6), .97, 1], 'steel2', {'clL': .7, 'shUL': .3}, 'armor', .004, back=False, hem=(0, 0, 1, 0))); q = P[-1]; q.N = -q.N; q.F = q.F[:, ::-1]      # 뿔이 안팎이 뒤집혀 게임에서 속이 보이던 것을 바로잡는다
    # ───── 팔: 가죽 토시 위 강철 팔뚝 갑옷, 팔꿈치 덮개, 감긴 사슬
    F, U = M['farm'], M['uarm']; o_ = pi / 2
    pair(sheet('bracer', lambda u, v: F(u * 2 * pi + o_ + pi, lerp(-.245, -.045, v), .0085 + .0015 * sin(v * 40)), np.linspace(0, 1, 25), np.linspace(0, 1, 9), 'leather', {'elL': 1}, 'arms', .004, back=False))
    pair(panel('vamb', F, o_ - 1.28, o_ + 1.28, -.232, lambda u: -.062 + .022 * sin(pi * u), .0135, .006, .005, 16, 12, 'steel', {'elL': 1}, 'arms', relief=lambda u, v, x, y: .006 * np.exp(-((u - .5) / .07) ** 2) + .0022 * (np.exp(-((v - .12) / .022) ** 2) + np.exp(-((v - .86) / .022) ** 2))))
    pair(panel('couter', lambda a, y, o: F(a, y, o), o_ + .55, o_ + 2.6, lambda u: -.055 + .03 * abs(2 * u - 1), lambda u: .045 - .035 * abs(2 * u - 1) ** 2, .013, .007, .005, 14, 9, 'steel', {'elHL': 1}, 'arms', crown=.012, relief=lambda u, v, x, y: .006 * np.exp(-((v - .5) / .10) ** 2)))
    for k, y in enumerate((-.175, -.235)): a = np.linspace(0, 2 * pi, 18, endpoint=False); p = U(a, 0 * a + y, .0055); up = U(a, 0 * a + y, .03) - p; pair(sweep(f'armstrap{k}', p, flat(.016, .0035), 'strap', {'shL': 1}, 'arms', up=up, closed=True, dens=.8)); pair(strapbuckle(f'bkarm{k}', p[1] + unit(up[1]) * .0035, p[2] - p[0], up[1], .016, {'shL': 1}, 'arms', th=.0024))
    pair(panel('hardplate', U, o_ - .95, o_ + .95, lambda u: -.222 + .02 * abs(2 * u - 1), lambda u: -.135 + .012 * abs(2 * u - 1), .0085, .005, .004, 12, 5, 'steel2', {'shL': 1}, 'arms', crown=.004))
    pair(chain('fchain', lambda t: F(o_ + t * 2 * pi * 2.3, lerp(-.215, -.090, t),   .0140 + .0098 * ss(-.35, .35, cos(t * 2 * pi * 2.3))), lambda t: F(o_ + t * 2 * pi * 2.3, lerp(-.222, -.085, t), .06) - F(o_ + t * 2 * pi * 2.3, lerp(-.222, -.085, t), .02), .0195, {'elL': 1}, 'arms', 1.12))
    HD = M['hand']; pair(panel('handplate', HD, o_ - .95, o_ + .85, lambda u: -.088 - .006 * sin(pi * u), -.012, .0045, .0045, .0035, 14, 9, 'steel', {'wrL': 1}, 'arms', relief=lambda u, v, x, y: .0035 * (abs(sin(u * 4 * pi)) ** .6) * (1 - ss(.08, .30, v)) + .002 * np.exp(-((v - .42) / .05) ** 2)))
    for i in range(4): fs, L = fingermap(b, i, 'a'); pair(panel(f'knuckle{i}', fs, o_ - 1.0, o_ + 1.0, -L * .95, lambda u: -L * .04 - .004 * abs(2 * u - 1), .0026, .0034, .0026, 3, 1, 'steel', {f'f{i}aL': 1}, 'arms', relief=lambda u, v, x, y: .0022 * np.exp(-((u - .5) / .16) ** 2), gap=.003, dens=1.3))
    pair(sheet('cuff', lambda u, v: F(u * 2 * pi + o_ + pi, lerp(-.272, -.226, v), lerp(.0050, .0100, v)), np.linspace(0, 1, 23), np.linspace(0, 1, 4), 'leather', {'elL': .6, 'wrL': .4}, 'arms', .004, back=False))
    # ───── 다리: 허벅지 판, 무릎, 정강이
    G, K = M['thigh'], M['shin']; f_ = .42
    pair(panel('cuisse', G, f_ - .95, f_ + .95, lambda u: -.325 + .035 * abs(2 * u - 1) ** 1.5, lambda u: -.135 + .035 * abs(2 * u - 1), .0125, .006, .005, 14, 10, 'steel', {'hipL': 1}, 'legs', crown=.004, relief=lambda u, v, x, y: .005 * np.exp(-((u - .5) / .06) ** 2) + .002 * np.exp(-((v - .10) / .02) ** 2)))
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
    by = {p.name: p for p in b.worn}; q = by['vest']; return skin.lean(b, [pick(q, q.F[(q.A['v'][q.F] < .70).all(1)]), by['boot']])      # 조끼 윗단으로 들여다보이는 속옷은 남긴다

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

HAIR = (.018, .013, .012); IRIS = (.95, .34, .045)
STEEL = (.135, .56, (1, .955, .90))                       # 불에 그을려 검게 뜬 강철, 모서리만 닳아 밝다
EXTRA = [('lamp', 'pelvis', (-.17, .010, .02))]

def material(mt, c, m):
    if mt == 'coat':                                     # 기름 먹인 두꺼운 천. 안감은 더 어둡고 붉다
        q = m.cloth(c, (.021, .019, .023), .0078, .86, .00022); inn = c['inn'][..., None]; q['col'] = q['col'] * (1 - inn) + q['col'] * rgb3(1.25, .62, .55) * .75 * inn; return q
    if mt == 'boot': return m.leather(c, (.026, .022, .021), .46)
    if mt == 'scarf': q = m.cloth(c, (.255, .040, .020), .0085, .92, .00045, dust=.3); return q
    raise ValueError(mt)
rgb3 = lambda *a: np.array(a, float)

def finish(out, c, pid, parts, m):
    """부품 고유의 그림: 불씨 자수, 가면 숨구멍, 등판의 달아오른 틈"""
    name = np.array([p.name for p in parts]); g = m.g; c = {k: np.nan_to_num(z) for k, z in c.items()}
    def of(*pre): return np.isin(pid, [i for i, n in enumerate(name) if n.startswith(pre) and not n.endswith(('_in', '_hem'))]).astype(float)
    def sel(pre): return np.isin(pid, [i for i, n in enumerate(name) if n.startswith(pre) and not n.endswith(('_in', '_hem'))])
    d, P = c['d'], c['P']; n = m.fbm(P, 45, 3, 2); u, v, L, H, su, sv = (c[k] for k in ('u', 'v', 'L', 'H', 'su', 'sv')); X = (u - .5) * L
    # ── 강철: 두 단 테, 망치 자국, 판마다 다른 새김
    big = of('breast', 'backplate', 'cuisse', 'greave', 'vamb', 'poleyn', 'paul', 'lame', 'couter', 'hardplate', 'tassetp', 'guard'); m.trimmed(out, c, big); m.dents(out, c, of('breast', 'backplate', 'cuisse', 'greave', 'poleyn', 'paul', 'lame', 'tassetp'))
    k = of('breast')
    for i in range(3): m.groove(out, c, k * ss(.10, .16, u) * ss(.80 - .10 * i, .72 - .10 * i, u), (v - (.50 + .13 * i) - .16 * u + .10 * u * u) * H, .0016, .0013)          # 가슴판의 부챗살 골
    k = of('cuisse'); ln = (v - .36 + .16 * abs(2 * u - 1) ** 1.5) * H; m.groove(out, c, k, ln, .0019, .0020); out['h'] += .0012 * ss(0, .003, ln) * k * ss(.0125, .016, d)                                  # 허벅지: 위판이 아래판을 덮는다
    for i in (-1, 1): m.groove(out, c, k * ss(.44, .50, v) * ss(.90, .82, v), X - i * (.024 + .010 * (v - .5)), .0014, .0011)
    k = of('greave')
    for i in (-1, 1): m.groove(out, c, k * ss(.10, .16, v) * ss(.88, .82, v), X - i * .0165, .0014, .0012); m.groove(out, c, k * ss(.013, .017, d), (v - .30 - i * 0 - abs(X) * 3.2) * H, .0015, .0012) if i > 0 else None
    k = of('vamb')
    for i in (-1, 1): m.groove(out, c, k * ss(.20, .26, v) * ss(.80, .74, v), X - i * .0150, .0013, .0011)
    k = of('paul'); m.groove(out, c, k * (H > .035), sv - .0165, .0012, .0009)
    m.trimmed(out, c, of('polU', 'polL', 'vert', 'handplate'), .0065, .0008, line=0); m.gloved(out, c, of('glove'), finish.b.B)
    k = of('knuckle', 'toe'); m.dents(out, c, k, 120, .0004); m.trimmed(out, c, of('toe'), .008, .0009, line=.006)
    k = of('toe'); m.groove(out, c, k * ss(.10, .2, v), abs(X) - .020, .0013, .0010)
    # ── 천: 조끼의 재단선과 옆구리 누빔, 두건 이음선, 자락의 덧댄 헝겊
    k = of('vest'); a = lerp(.30, 2 * pi - .30, u); r_ = L / (2 * pi - .60); sd = np.minimum(abs(a - pi / 2), abs(a - 3 * pi / 2)); m.seam(out, c, k * (a > 1.2) * (a < 5.1), (a - pi) * r_, sv)
    cut = (sd - .50 - .22 * (v - .4)) * r_; m.quilt(out, c, k * ss(.001, -.003, cut), (a - pi / 2) * r_, sv, .036, .0026); m.seam(out, c, k, cut, sv, .0048)
    k = of('hood'); m.seam(out, c, k * ss(.04, .06, v), X, sv); m.seam(out, c, k * ss(.10, .13, v), abs(X) - (.125 - .030 * v), sv, .0046); m.seam(out, c, k * ss(.052, .06, abs(X) * 0 + sv), sv - .062, su, .0046)
    k = of('mantle'); m.seam(out, c, k * ss(.02, .03, d), H - sv - .034, su, 0); m.seam(out, c, k * ss(.10, .15, v) * ss(.0130, .02, H - sv), np.abs(np.mod(u * 6 + .5, 1) - .5) / 6 * L, sv, 0, w=.0018)
    k = of('skirt_'); m.seam(out, c, k * ss(.0, .1, v), X + .012 * sin(v * 5), sv, .0046); m.seam(out, c, k, sv - .100, su, .0046)
    m.patch(out, c, of('skirt_t1'), X + .062, sv - .33, .072, .088); m.patch(out, c, of('skirt_t2'), X - .040, sv - .27, .060, .070, (.030, .034, .040)); m.patch(out, c, of('mantle'), X - .235, sv - .110, .052, .044)
    # ── 장화: 목 테, 옆 이음선, 밑창 박음질과 홈
    k = of('boot') - of('bootstrap'); m.seam(out, c, k, H - sv - .024, su, .0045, (.21, .15, .10)); m.seam(out, c, k * ss(.0, .02, H - sv - .024), np.minimum(abs(u - .27), abs(u - .73)) * L, sv, .0040, (.21, .15, .10)); out['h'] += .0014 * ss(.0225, .0245, H - sv) * 0
    k = of('vamp'); e_ = np.minimum(su, L - su); m.seam(out, c, k, e_ - .0085, sv, 0); m.seam(out, c, k * ss(.02, .03, e_), sv - .115, su, .0042, (.21, .15, .10)); out['col'] = m.mix(out['col'], out['col'] * .55, clamp(k * ss(.016, .003, e_)))
    k = of('sole'); s_ = u * L; lug = ss(.30, .42, abs(np.mod(s_ / .0165, 1) - .5)); out['h'] -= .0030 * lug * k * ss(.62, .48, v); out['col'] = m.mix(out['col'], out['col'] * .35, clamp(lug * k * ss(.62, .48, v) * .8)); st = m.stitch(s_, (v - .80) * H, 0, .0085, .0013) * k; out['h'] += .0008 * st - .0012 * g((v - .60) * H, 0, .0013) * k; out['col'] = m.mix(out['col'], rgb3(.24, .185, .12), clamp(st * .9))
    s = sel('skirt_')
    e = np.zeros(d.shape); side = np.minimum(c['su'], c['L'] - c['su']); e[s] = (g(side, .026, .0017) * ss(.05, .12, c['sv']))[s] * ss(.28, .5, n[s])
    ed = sel('hood'); e[ed] = (g(c['sv'], .021, .0014))[ed] * ss(.25, .45, n[ed])
    out['col'] = m.mix(out['col'], rgb3(.62, .20, .045), clamp(e * .9)); out['emi'] += rgb3(1., .26, .03) * (e * 1.0)[..., None]; out['h'] += .0008 * e
    k = sel('mask'); sl = np.zeros(d.shape)
    for i in range(3):
        for sg in (-1, 1): cu = .5 + sg * (.165 + .040 * i); cv = .42 + .03 * i; sl = np.maximum(sl, np.where(k, ss(1.25, .8, (abs(u - cu - sg * (v - cv) * .12) / .0085) ** 2 + (abs(v - cv) / (.17 - .02 * i)) ** 4), 0))
    rim = np.where(k, 0, 0) + ss(.02, .4, sl) * (1 - ss(.5, .95, sl)); out['h'] += .0012 * rim - .0026 * ss(.4, .9, sl); out['col'] = m.mix(out['col'], rgb3(.012, .008, .007), ss(.45, .8, sl)); out['metal'] *= 1 - ss(.45, .8, sl); out['emi'] += rgb3(1., .22, .02) * (ss(.6, 1, sl) * (.25 + .9 * n) * .75)[..., None]
    for pre, w_, v0, v1 in (('vamb', .0040, .16, .86), ('greave', .0046, .14, .84)):                                        # 팔뚝과 정강이 갑옷의 달아오른 홈
        k = sel(pre); x = X; gl = np.where(k, ss(1.25, .85, (x / w_) ** 2) * ss(v0 - .02, v0 + .01, v) * ss(v1 + .02, v1 - .01, v), 0); lip_ = np.where(k, g(abs(x), w_ * 1.6, .0014) * ss(v0 - .03, v0, v) * ss(v1 + .03, v1, v), 0)
        out['h'] += .0014 * lip_ - .0032 * gl; out['col'] = m.mix(out['col'], rgb3(.42, .30, .20), clamp(lip_ * .35)); m.coals(out, gl, clamp(1 - abs(x) / w_), n)
    k = sel('buckle'); rr = np.hypot((u - .5) * c['L'], (v - .5) * c['H']); gl = np.where(k, g(rr, .0125, .0032), 0); out['h'] -= .0014 * gl; out['col'] = m.mix(out['col'], rgb3(.05, .015, .008), gl); out['metal'] *= 1 - gl; out['emi'] += rgb3(1., .27, .035) * (gl * (.7 + .5 * n))[..., None]
    k = np.isin(pid, [i for i, q in enumerate(name) if q.startswith('skirt_')]); t_ = c['H'] - c['sv'] + (m.fbm(P, 70, 3, 9) - .5) * .030; ch = np.where(k, ss(.050, .004, t_), 0); hot = np.where(k, g(t_, .002, .0030) * ss(.50, .68, m.fbm(P, 32, 3, 21)), 0)
    out['col'] = m.mix(out['col'], rgb3(.006, .005, .005), ch * .92); out['rough'] = lerp(out['rough'], .95, ch); out['emi'] += rgb3(1., .22, .02) * (hot * .6)[..., None]
    k = sel('backplate'); bs = np.zeros(d.shape)
    for i in range(3): vv = v - (.44 + .15 * i) - (u - .3) * .38; bs = np.maximum(bs, np.where(k, ss(1.2, .8, (vv / .026) ** 2 + ((u - .36) / .20) ** 6), 0))
    out['h'] -= .0030 * bs; m.coals(out, bs, ss(.55, 1., bs), n)

def hair(b):
    """두건 밑으로 흘러내린 앞머리"""
    D = b.M['skull']; rng = np.random.default_rng(11); out = []
    for i in range(64):
        a = pi + rng.uniform(-.95, .95); t = rng.uniform(.42, .70); r = D(np.array(a), np.array(t), .003); s = np.sign(r[0] + .012); out_ = unit(r - D.c0); part = .55 * s + rng.normal(0, .22)
        d0 = unit(out_ * .30 + np.array([part * .35, .02, .75])); d1 = unit(np.array([part * .75 + s * .2, -1.0, -.02 + .15 * rng.random()])); L = rng.uniform(.075, .125) * (1.15 if abs(r[0]) > .04 else .9)
        if abs(r[0] + (d0[0] + d1[0]) * L * .5) > .080: continue
        out.append((r, d0, d1, L, rng.uniform(.013, .021), np.array([1., 0, 0]) * np.sign(1) + np.array([0, 0, -.5 * s]), int(rng.integers(4)), 6))
    return out
