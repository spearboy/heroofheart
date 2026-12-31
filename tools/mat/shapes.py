"""타일마다의 입체. 벽은 창 2×2 칸, 칸 안 자리는 textures.js 와 같은 숫자(128 = 4m, 위에서부터)로 적는다"""
from bake import *
BASE, BODY, TRIM, FRAME, GLASS, METAL, DARK, PATCH, TAR, PAINT, GOLD, IRON = range(12)      # 재질 번호. skin.py 가 색을 정한다
U = 1 / 32
CELLS = [(i, j) for j in (0, 1) for i in (0, 1)]
def px(c, x, y, X, Y): i, j = c; return (i * 4 + x * U, j * 4 + 4 - Y * U, i * 4 + X * U, j * 4 + 4 - y * U)     # 칸 c 의 (x,y)-(X,Y) → m
def inside(x, y, a): u = x % 4 / U; v = (4 - y % 4) / U; return (u > a[0]) & (u < a[2]) & (v > a[1]) & (v < a[3])
def trim(R, holes):
    """창 구멍에 걸친 조각을 자르거나 뺀다 → 남은 조각, 번호"""
    out, idx = [], []
    for n, r in enumerate(R):
        r = list(r)
        for h in holes:
            for o in (-8, 0, 8):
                a, b = h[0] + o, h[2] + o
                if r[3] - h[1] < .02 or h[3] - r[1] < .02 or r[0] >= b or r[2] <= a: continue
                if r[0] < a and r[2] > b: r[2] = a
                elif r[0] < a: r[2] = a
                elif r[2] > b: r[0] = b
                else: r[2] = r[0]
        if r[2] - r[0] > .035: out.append(r); idx.append(n)
    return np.array(out, F4), np.array(idx)
def panes(t, c, L, z, d, g):
    """유리와 둘레의 얇은 창살"""
    for k, (x, y, w, h) in enumerate(L):
        r = px(c, x, y, x + w, y + h); e = 1.4 * U; q = (r[0] - e, r[1] - e, r[2] + e, r[3] + e); zz = z - d * (k >= len(L) // 2)
        t.loft(q, [(0, zz - .05), (0, zz - .006), (.006, zz), (e - .012, zz), (e, zz - .02), (e, zz - .05)], FRAME, cap=False); t.loft(r, [(0, zz - .045)], GLASS, g.random())

def brick():
    t = Tile(8, 8); g = np.random.default_rng(3); H = (25, 13, 103, 106); ch = 1 / 12; j = .011; R, z = [], []
    t.loft((0, 0, 8, 8), [(0, -.5)], DARK); t.sheet(512, lambda x, y: np.where(inside(x, y, (26.5, 14.5, 101.5, 105)), -.45, -.009 + .005 * (fbm(x / 8, y / 8, 90, o=2) - .5)), BASE)
    for r in range(96):
        q = r % 48; w = .125 if r % 6 == 5 or q == 2 else .25; o = (r & 1) * w / 2     # 여섯 줄마다 마구리 줄, 층마다 내쌓은 띠
        for i in range(round(8 / w)): R.append((i * w + o + j / 2, r * ch + j / 2, (i + 1) * w + o - j / 2, (r + 1) * ch - j / 2)); z.append((.032 if q == 1 else .022 if q == 0 else .026 * (i & 1) if q == 2 else 0) + g.normal() * .0022 - .012 * (g.random() < .02))
    R, k = trim(R, [px(c, *H) for c in CELLS]); t.slabs(R, np.array(z)[k], -.05, .008, BODY, 13, 10, amp=.0022, f=170, rag=.0035, chip=.014, tilt=.014, seed=4)
    for c in CELLS:
        a = c[0] * 4; Y = lambda y: c[1] * 4 + 4 - y * U
        t.loft(px(c, 22, 14, 106, 105), [(0, -.05), (0, .04), (.012, .052), (.05, .052), (.062, .036), (.078, .036), (.092, .05), (.112, .05), (.13, .02), (.15, .012), (.156, -.02), ((.156, .06, .156, .156), -.3)], TRIM, g.random(), cap=False)
        t.box(*px(c, 17, 8, 111, 19), .072, TRIM, .012, rnd=g.random()); t.box(*px(c, 15, 6, 113, 9.4), .115, TRIM, .02, rnd=g.random())
        t.poly([(a + 59.5 * U, Y(21)), (a + 68.5 * U, Y(21)), (a + 71 * U, Y(5)), (a + 57 * U, Y(5))], -.05, .145, TRIM, .016, g.random()); t.domes([(a + 64 * U, Y(12.5))], .055, .04, TRIM, .14, 14)
        t.loft(px(c, 16, 104, 112, 113), [(0, -.05), (0, .085), (.014, .1), ((.03, .03, .03, .1), .125)], TRIM, g.random())
        for x in (23, 98): t.poly([(a + (x + 1.2) * U, Y(121)), (a + (x + 5.8) * U, Y(121)), (a + (x + 7) * U, Y(113)), (a + x * U, Y(113))], -.05, .085, TRIM, .014, g.random())
        t.loft(px(c, 26.6, 18.6, 101.4, 104), [(0, -.4), (0, -.075), (.01, -.062), (.04, -.062), (.052, -.08), ((.1, .06, .1, .225), -.08), ((.1, .06, .1, .225), -.2)], FRAME, cap=False)
        t.box(*px(c, 61.6, 26, 66.4, 104), -.055, FRAME, .012); t.box(*px(c, 28, 60.6, 100, 67.4), -.095, FRAME, .01)
        panes(t, c, [(30, 26, 32, 36), (66, 26, 32, 36), (30, 66, 32, 36), (66, 66, 32, 36)], -.1, .03, g)
    return t, 2048

def stone():
    t = Tile(8, 8); g = np.random.default_rng(5); H = (29, 11, 99, 110); j = .016; R = []
    t.loft((0, 0, 8, 8), [(0, -.5)], DARK); t.sheet(512, lambda x, y: np.where(inside(x, y, (30, 13, 98, 109)), -.45, -.022 + .006 * (fbm(x / 8, y / 8, 90, o=2) - .5)), BASE)
    for r in range(16):
        x = (r & 1) * .5
        for i in range(8):
            for a, b in ([(0, .5), (.5, 1)] if g.random() < .22 else [(0, 1)]): R.append((x + i + a + j / 2, r * .5 + j / 2, x + i + b - j / 2, r * .5 + .5 - j / 2))
    R, _ = trim(R, [px(c, *H) for c in CELLS]); t.slabs(R, g.normal(size=len(R)) * .004, -.08, .024, BODY, 40, 24, amp=.005, f=70, rag=.004, chip=.04, tilt=.006, seed=6, rz=.016)
    for c in CELLS:
        a = c[0] * 4; Y = lambda y: c[1] * 4 + 4 - y * U
        t.loft(px(c, 26, 10, 102, 110), [(0, -.05), (0, .06), (.014, .075), (.04, .075), (.052, .058), (.066, .058), (.078, .072), (.092, .06), (.108, .015), (.118, .015), (.13, -.03), (.15, -.045), ((.15, .06, .15, .15), -.3)], TRIM, g.random(), cap=False)
        t.box(*px(c, 23, 10.4, 105, 14), .1, TRIM, .012, rnd=g.random())
        for x in np.arange(23.5, 103, 4.06): t.box(*px(c, x, 8.2, x + 2.1, 11), .135, TRIM, .007)      # 처마 밑 이빨 장식
        t.loft(px(c, 19, 4, 109, 9), [(0, -.05), (0, .15), (.012, .165), (.03, .165), ((.05, .03, .05, .09), .2)], TRIM, g.random())
        t.poly([(a + 59 * U, Y(18)), (a + 69 * U, Y(18)), (a + 72 * U, Y(3)), (a + 56 * U, Y(3))], -.05, .22, TRIM, .02, g.random()); q = np.arange(8) * np.pi / 4; o = (a + 64 * U, Y(9.5))
        t.domes([o], .085, .045, TRIM, .215, 8); t.domes(np.c_[o[0] + .055 * np.cos(q), o[1] + .055 * np.sin(q)], .026, .03, TRIM, .235, 8)     # 이맛돌의 꽃
        t.loft(px(c, 20, 108, 108, 116), [(0, -.05), (0, .1), (.014, .115), ((.03, .02, .03, .09), .15)], TRIM, g.random())
        for x in (27, 94): t.poly([(a + (x + 1) * U, Y(124.5)), (a + (x + 6) * U, Y(124.5)), (a + (x + 7) * U, Y(116)), (a + x * U, Y(116))], -.05, .11, TRIM, .016, g.random()); t.domes([(a + (x + 3.5) * U, Y(120))], .06, .035, TRIM, .105, 12)
        t.loft(px(c, 30.4, 14.4, 97.6, 108.4), [(0, -.4), (0, -.085), (.01, -.072), (.04, -.072), (.05, -.09), ((.112, .07, .112, .235), -.09), ((.112, .07, .112, .235), -.2)], FRAME, cap=False)
        t.box(*px(c, 62.6, 22, 65.4, 107), -.06, FRAME, .012); t.box(*px(c, 32, 61.6, 96, 66.4), -.08, FRAME, .012)
        panes(t, c, [(34, 22, 29, 40), (65, 22, 29, 40), (34, 66, 29, 40), (65, 66, 29, 40)], -.105, 0, g)
    return t, 2048

HOLES = [(x, y) for y in (111, 14) for x in (16, 64, 112)]       # 거푸집을 죄던 구멍
def conc():
    t = Tile(8, 8, .4); g = np.random.default_rng(9); B = g.normal(size=(64, 4)).astype(F4)
    def f(x, y):
        u = x % 4 / U; v = (4 - y % 4) / U; k = np.floor(y / .125).astype(int) % 64; e = abs(y / .125 - np.floor(y / .125) - .5); jo = np.floor(x / 2 + k * .37).astype(int) % 4      # 널빤지 거푸집: 폭 12.5cm, 살짝 어긋난 높이와 나뭇결
        z = .0035 * B[k, jo] - .004 * ss(.43, .5, e) + .003 * (noise(x / 8, y / 8, 10, 420, 3) - .5) + .006 * (fbm(x / 8, y / 8, 12, o=3, seed=2) - .5)
        d = np.minimum(abs(v - 124.5), 128 - abs(v - 124.5)) * U; z -= .03 * ss(.085, .05, d); d = np.minimum(u, 128 - u) * U; z -= .014 * ss(.075, .04, d)
        for a, b in HOLES: d = np.hypot(u - a, v - b) * U; z -= .035 * ss(.034, .02, d) + .004 * ss(.05, .036, d)
        q = np.minimum(np.minimum(u - 9, 119 - u), np.minimum(v - 25, 97 - v)) * U; return np.where(q > 0, -.34 * ss(-.005, .035, q), z)
    t.loft((0, 0, 8, 8), [(0, -.6)], DARK); t.sheet(768 if FAST else 1280, f, BODY)
    for c in CELLS:
        t.loft(px(c, 7, 96, 121, 103), [(0, -.05), (0, .055), (.012, .07), ((.03, .02, .03, .08), .095)], TRIM, g.random())
        t.loft(px(c, 9.6, 25.6, 118.4, 97), [(0, -.5), (0, -.09), (.008, -.08), (.03, -.08), (.036, -.1), (.07, -.1), ((.1, .06, .1, .1), -.12), ((.1, .06, .1, .1), -.3)], METAL, cap=False)
        t.box(*px(c, 60.6, 28, 65.4, 96), -.07, METAL, .01); t.box(*px(c, 62, 28, 64, 96), -.05, METAL, .006)
        for x, w in ((13, 48), (65, 50)): t.loft(px(c, x, 29, x + w, 95), [(0, -.16)], GLASS, g.random())
        t.domes([px(c, x, y, x, y)[:2] for x in (11.6, 116.4) for y in (32, 62, 92)], .012, .006, METAL, -.079)
    return t, 2048

def glass():
    t = Tile(8, 8); g = np.random.default_rng(11); t.loft((0, 0, 8, 8), [(0, -.3)], DARK)
    for c in CELLS:
        for x in (3, 65):
            r = px(c, x, 3, x + 60, 91); t.loft(r, [(0, -.06)], GLASS, g.random()); t.loft((r[0] - .02, r[1] - .02, r[2] + .02, r[3] + .02), [(0, -.1), (0, -.02), (.014, -.02), (.02, -.05), (.02, -.1)], DARK, cap=False)
            if (*c, x) in ((1, 0, 65), (0, 1, 3)):      # 환기 살창
                for y in np.arange(96, 123.5, 2.5): t.box(*px(c, x + 1.5, y, x + 58.5, y + 1.5), -.012, METAL, .012)
            else:
                t.loft(px(c, x, 94, x + 60, 125), [(0, -.08), (.012, -.045), (.05, -.045), (.065, -.03)], PATCH, g.random())
                for X in np.arange(x + 6, x + 55, 5.9): t.box(*px(c, X, 97.5, X + 1.1, 121.5), -.014, PATCH, .008)
        for y0, y1, z, b in ((91, 94, .012, .008), (91.9, 93.1, .05, .006), (125, 131, .016, .01), (127, 129.4, .075, .01)): t.box(*px(c, -1, y0, 129, y1), z, FRAME, b)
        for x, w in ((0, 3), (64, 1.05)):
            t.box(*px(c, x - w, -1, x + w, 129), .03, FRAME, .01); t.box(*px(c, x - .5, -1, x + .5, 129), .12, FRAME, .006); t.box(*px(c, x - 1.5, -1, x + 1.5, 129), .15, FRAME, .01, .12); t.domes([px(c, x, y, x, y)[:2] for y in (88, 97, 123, 7)], .014, .008, METAL, .15)
    return t, 2048

def pave():
    t = Tile(4, 4, .12); g = np.random.default_rng(13); j = .012; R = []; t.sheet(400, lambda x, y: -.012 + .009 * (fbm(x / 4, y / 4, 40, o=3) - .5), BASE)
    for r in range(8):
        for i in range(4):
            for a, b in ([(0, .5), (.5, 1)] if g.random() < .12 else [(0, 1)]): R.append(((r & 1) * .5 + i + a + j / 2, r * .5 + j / 2, (r & 1) * .5 + i + b - j / 2, r * .5 + .5 - j / 2))
    t.slabs(R, g.normal(size=len(R)) * .0025, -.03, .009, BODY, 60, 34, amp=.0022, f=34, rag=.003, chip=.022, tilt=.006, seed=14); return t, 2048

def cobble():
    t = Tile(4, 4, .1); g = np.random.default_rng(17); R = []; n = 30; h = 4 / n; t.sheet(400, lambda x, y: -.03 + .014 * (fbm(x / 4, y / 4, 40, o=3) - .5), BASE)
    for r in range(n):
        w = g.uniform(.12, .215, 24); w *= 4 / w.sum(); x = np.cumsum(w) - w + g.random() * .2; R += [(a + .007, r * h + .006 + e, a + b - .007, r * h + h - .006 + e) for a, b, e in zip(x, w, g.normal(size=24) * .003)]
    t.slabs(R, g.normal(size=len(R)) * .004, -.06, .034, BODY, 16, 14, amp=.006, f=60, rag=.008, chip=.012, tilt=.06, seed=18, rz=.024); return t, 2048

def road():
    """역청에 박힌 자갈 6만 2천 개"""
    t = Tile(2.75, 2.75, .02); g = np.random.default_rng(19); W = t.W; t.sheet(700, lambda x, y: -.0022 + .003 * (fbm(x / W, y / W, 60, o=3) - .5), BASE); n = 62000; k = 7
    r = (g.random(n) ** 2 * .0055 + .0028).astype(F4)[:, None]; a = g.random((n, 1)) * 6.3 + np.arange(k) * 2 * np.pi / k; q = 1 + .35 * (g.random((n, k)) - .5); c = g.random((n, 2)) * W; z = (g.normal(size=(n, 1)) * .0007).clip(-.0016, .0014); cs, sn = np.cos(a) * q * r, np.sin(a) * q * r; tl = g.normal(size=(n, 2)) * .12
    ring = lambda m, d: np.stack([c[:, :1] + cs * m, c[:, 1:] + sn * m, z + d * r + (cs * tl[:, :1] + sn * tl[:, 1:]) * m], -1); V = np.concatenate([ring(1, -.9), ring(.96, -.22), ring(.72, 0)], 1); i = np.arange(k); i1 = (i + 1) % k
    F = np.concatenate([np.stack(f, -1) for e in (0, k) for f in ((e + i, e + i1, e + k + i1), (e + i, e + k + i1, e + k + i))] + [np.stack([0 * i[1:-1] + 2 * k, 2 * k + i[1:-1], 2 * k + i[1:-1] + 1], -1)])
    t.add(V, (F[None] + np.arange(n)[:, None, None] * 3 * k).reshape(-1, 3), BODY, np.repeat(g.random(n, F4), len(F)), True); return t, 2048

def lay():
    """길 한 토막(44×11m, 가운데가 네거리)에 얹는 것: 선, 땜질, 역청으로 메운 금, 맨홀, 빗물받이"""
    t = Tile(44, 11, .25); g = np.random.default_rng(23); t.loft((0, 0, 44, 11), [(0, 0)], BASE); X = lambda s: (s + 22) % 44; Y = lambda q: q + 5.5
    for e in (-1, 1):
        for i in range(-5, 5): a = min(X(e * 5.9), X(e * 8.)); t.loft((a, Y(i + .2), a + 2.1, Y(i + .75)), [(0, 0), (.004, .004)], PAINT, g.random())
    for k in range(7): a = X(9.5 + 4 * k); t.loft((a, Y(-.07), a + 2.2, Y(.07)), [(0, 0), (.004, .004)], GOLD, g.random())
    for n, (s, q, w, h) in enumerate(((12.2, 1.1, 5.4, 1.5), (-13.5, -4.2, 3.1, 1.9), (-19, 1.2, 2.2, 1.4), (9.5, -4.4, 1.7, 1.5), (-3.8, -1.1, 2.6, 2.1), (-10.6, .4, 7.5, .62), (17.6, -3.3, 4.2, .6))): t.slabs([(X(s), Y(q), X(s) + w, Y(q) + h)], .006, -.02, .03, PATCH, 80, 40, amp=.002, f=200, rag=.018, seed=40 + n, rz=.006)
    def walk(x, y, a, L, w, m):
        n = max(8, int(L / .12)); d = np.cumsum(g.normal(size=n) * .32); d = a + (d - d.mean()) * .7; P = np.stack([x + np.cumsum(np.cos(d)) * L / n, y + np.cumsum(np.sin(d)) * L / n], -1); t.ribbon(P, w * (.55 + .9 * g.random(n)) * np.minimum(1, np.minimum(np.arange(n) + 1, n - np.arange(n)) / 5), .004, m, .001)
        if L > 2.2: k = n // 2 + g.integers(-3, 4); walk(*P[k], d[k] + g.choice([-1, 1]) * g.uniform(.6, 1.2), L * g.uniform(.3, .5), w * .75, m)
    for s in (-20.6, -16.2, -11.4, -8.9, -1.6, 2.9, 10.2, 13.4, 16.5, 20.3): walk(X(s), Y(-5) if g.random() < .6 else Y(-1), np.pi / 2 + g.normal() * .12, g.uniform(4, 9), .05, TAR)
    for s, q, L in ((-21, -1.7, 9), (9, 2.9, 11), (-9.5, 3.4, 5), (12, -1.5, 7)): walk(X(s), Y(q), g.normal() * .03, L, .045, TAR)
    for _ in range(46): walk(g.uniform(0, 44), g.uniform(.6, 10.4), g.random() * 6.3, g.uniform(.6, 2.1), .016, DARK)
    for s, q in ((18, -2.4), (-15, 2.2)):
        c = (X(s), Y(q)); K = [(a, b) for a in range(-4, 5) for b in range(-4, 5) if a * a + b * b < 13]
        for r, h, m, z, n in ((.5, .006, PATCH, .004, 40), (.42, .012, IRON, .008, 40), (.36, .001, DARK, .021, 40), (.345, .003, IRON, .02, 40)): t.domes([c], r, h, m, z, n)
        t.domes([(c[0] + a * .085, c[1] + b * .085) for a, b in K], .026, .012, IRON, .024, 6)
    for s, q in ((14.6, 3.4), (-6.9, -3.2)):
        for r, h, m, z in ((.16, .008, IRON, .006), (.115, .002, DARK, .013), (.1, .003, IRON, .014)): t.domes([(X(s), Y(q))], r, h, m, z, 20)
    for s, q in ((9.9, 4.55), (-10.8, 4.55), (9.9, -4.98), (-10.8, -4.98)):
        x, y = X(s), Y(q); t.loft((x - .06, y - .04, x + .96, y + .47), [(0, 0), (.02, .012), (.06, .012), (.07, .002)], IRON); t.loft((x, y, x + .9, y + .43), [(0, .003)], DARK)
        for a in np.arange(.03, .88, .075): t.box(x + a, y + .01, x + a + .035, y + .42, .02, IRON, .006, 0)
    return t, 4096
ALL = dict(brick=brick, stone=stone, conc=conc, glass=glass, pave=pave, cobble=cobble, road=road, lay=lay)
