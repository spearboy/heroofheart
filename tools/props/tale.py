"""이야기 임무의 소품 7종. 마피아 '헬'의 물건이라 낙인은 금 간 심장이다. 원점은 바닥 가운데, 앞은 +z. src/storyProps.js 가 꺼내 쓴다.
먼 모델은 만들지 않고 그 자리(m.far)에 빛나는 껍데기를 담는다(build.py story 가 <이름>_glow 로 낸다)"""
from forge import *
from street import IRON, STEEL, BRASS, Q4, four
PINE, PINE2, OLD, RED, CREAM = ('#8d6a45', .78), ('#7c5a3a', .8), ('cast', '#3b3835', .55), ('brand', '#6d100d', .6), ('paper', '#cbb98f', .8)

def new(name, dens, K=1, thick=.02):
    """K: 이만큼 키워서 굽는다. 모서리 닳음과 녹의 크기가 작은 물건에 맞게 잘아진다"""
    m = Model(name, dens, thick=thick * K); m.M, m.K, m.nofar = S(K), K, True; return m
def shine(m, *ks, d=.0012):
    """표시한 자리(mark)의 도형을 법선 쪽으로 d 만큼 띄워 빛나는 껍데기로 담는다"""
    for a, b in ks: m.far += [dict(e, P=e['P'] + e['N'] * d * m.K) for e in m.low[a[0]:b[0]]]
def heart(s):
    """금 간 심장의 두 쪽. src/peopleParts.js 의 heart 와 같은 모양"""
    z = lambda *p: [(1 - t) ** 3 * np.array(p[0]) + 3 * t * (1 - t) ** 2 * np.array(p[1]) + 3 * t * t * (1 - t) * np.array(p[2]) + t ** 3 * np.array(p[3]) for t in np.linspace(0, 1, 13)[1:]]
    return [s * np.array([(x + d * .06, y) for x, y in ((.05, .42), (-.14, .16), (.13, -.06), (-.1, -.34), (.03, -.62))] + [(d * .06, -.98)] + z((d * .06, -.98), (d * .5, -.55), (d * 1.12, -.1), (d * 1.05, .42)) + z((d * 1.05, .42), (d, .95), (d * .3, 1.02), (.05 + d * .06, .42))[:-1]) for d in (-1, 1)]
def clip(p, lo, hi):
    """다각형에서 lo < y < hi 인 부분"""
    for c, g in ((lo, 1), (hi, -1)):
        out = []
        for a, b in zip(p, np.roll(p, -1, 0)):
            u, v = (a[1] - c) * g, (b[1] - c) * g
            if u >= 0: out.append(a)
            if u * v < 0: out.append(a + (b - a) * u / (u - v))
        p = np.array(out)
        if len(p) < 3: return None
    return p
def ink(m, f, polys):
    """면 위의 무늬. f(u, v, 높이) → 자리. u 는 오른쪽, v 는 위"""
    for p in polys:
        p = np.asarray(p, float); F = fill([p]); a = p[F]; z = (a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0]); F[z < 0] = F[z < 0][:, ::-1]; m._hi(f(p[:, 0], p[:, 1], .0005), F)
flat = lambda u, v, h: np.stack([u, v, u * 0 + h], -1)
bar2 = lambda u0, v0, u1, v1: [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
def brand(m, s, rows=((-9, 9),), ring_=True):
    """낙인: 그을린 테두리와 붉은 심장, 둘레의 톱니 고리. rows: 널빤지마다의 [아래, 위]"""
    put = lambda L: [ink(m, flat, [q]) for p in L for r in rows for q in [clip(np.asarray(p), *r)] if q is not None]
    m.use('brand', '#1d120c', .85); put([p * 1.09 for p in heart(s)]); arc = lambda a, b, r0, r1: [(cos(t) * r0, sin(t) * r0) for t in np.linspace(a, b, 4)] + [(cos(t) * r1, sin(t) * r1) for t in np.linspace(b, a, 4)]
    if ring_: put([arc(i * pi / 14 + .02, i * pi / 14 + .2, s * 1.42, s * (1.60 if i % 2 else 1.52)) for i in range(28)])
    m.use(*RED)
    with m.at(T(0, 0, .0003)): put(heart(s))
def rope(m, path, r, k=8, n=5, cap=(0, 0)):
    """세 가닥으로 꼰 밧줄"""
    def rings(k, c, f): P = spline(path, k); e, g = frames(P); s = run(P); t = np.arange(c) / c * 2 * pi; w = np.array([f(t, q) for q in s]); return P, P[:, None] + e[:, None] * (cos(t) * w)[..., None] + g[:, None] * (sin(t) * w)[..., None]
    P, L = rings(k, n, lambda t, s: t * 0 + r); H = rings(k * 12, 24, lambda t, s: r * (.74 + .30 * abs(cos(1.5 * (t - s / r * .9)))))[1]; m.stack(L, H, np.linspace(0, 2 * pi * r, n + 1), run(P), True, cap)
def nail(m, x, y, z, n=(0, 0, 1), r=.0052):
    c = m.mat; m.use('cast', '#4a443e', .5); m.dome(x, y, z, r, n, k=12, h=r * .3); m.mat = c
def stick(m, *Ms, L=.2, r=.0165, c='#86301f', n=6):
    """폭약 한 자루: 초 먹인 종이로 말고 양 끝을 접었다. 밝은 띠에는 톱니 무늬"""
    with m.at(*Ms):
        m.use('paper', c, .5); m.lathe([[0, r * .72], [.005, r], [L - .005, r], [L, r * .72]], n, b=.003, cap=(1, 1), mod=lambda t, y: 1 + .02 * sin(t * 3 + y * 40))
        with m.on(only=True):
            m.use('paper', '#c9b385', .7); m.lathe([[L * .36, r * 1.0], [L * .36 + .0006, r * 1.045], [L * .64 - .0006, r * 1.045], [L * .64, r]], cap=(0, 0), b=.0003); m.use('ink', '#2a1512', .6)
            for i in range(14): a = i / 14 * 2 * pi; m.plate([(-r * .2, -.007), (r * .2, -.007), (0, .007)], .0006, x=sin(a) * r * 1.05, y=L * .5, z=cos(a) * r * 1.05, R=RY(a), b=.0001)
            for y in (L * .40, L * .60): m.lathe([[y - .001, r * 1.05], [y - .001, r * 1.06], [y + .001, r * 1.06], [y + .001, r * 1.05]], cap=(0, 0), b=.0001)
            m.use('paper', '#6b2417', .6)
            for y, g in ((0, -1), (L, 1)): [m.box(.0016, .0014, r * 1.1, x=sin(a) * r * .35, y=y + g * .0006, z=cos(a) * r * .35, R=RY(a), b=.0004) for a in np.arange(7) / 7 * 2 * pi]

def crate_body(m, r, open_):
    """상자 몸: 널빤지 네 장씩, 옆면 덧대, 받침목, 쇠띠, 밧줄 손잡이. open_: 안쪽도 보인다"""
    y0 = [.036 + i * .136 for i in range(4)]; H = .129; rows = [(y - .3, y + H - .3) for y in y0]; m.use('woodz', *PINE2); k = m.mark(); m.box(.07, .036, .56, x=.30, y=.018, b=.005); m.again(k, [FX]); k = m.mark()
    for i, y in enumerate(y0):                                                  # 앞뒤 널빤지
        z = .279 + r.uniform(-.0022, .0022); m.use('woodx', *(PINE if i % 2 else PINE2)); m.box(.905 + r.uniform(-.006, .006), H, .021, x=r.uniform(-.002, .002), y=y + H / 2, z=z, b=.004, cham=not open_, rep=1 if open_ and i in (1, 2) else 2)
        for x in (-.437, .437): [nail(m, x + r.uniform(-.004, .004), y + H * q + r.uniform(-.006, .006), z + .0106) for q in (.24, .78)]
        with m.on(only=True), m.at(T(0, .3, z + .0107)): brand(m, .112, rows[i:i + 1])
    m.use(*OLD); m.box(.044, .545, .004, x=.285, y=.309, z=.2935, b=.0012, cap=(0, 0))
    with m.on(only=True):
        [m.dome(.285, y + H * .5, .2955, .0085, k=12) for y in y0]; m.box(.052, .05, .003, x=.285, y=.47, z=.2965, b=.001); [m.box(.056, .004, .004, x=.285, y=.47 + q, z=.297, b=.0015) for q in (-.014, 0, .014)]
    j = len(m.low) - 1; m.again((j, 0), [T(-.57)]); m.again(k, [RY(pi)]); k = m.mark()
    for i, y in enumerate(y0): x = .439 + r.uniform(-.002, .002); m.use('woodz', *(PINE2 if i % 2 else PINE)); m.box(.021, H, .535, x=x, y=y + H / 2, b=.004, rep=2, cap=(2, 1))
    m.use('woody', *PINE2)
    for s in (-1, 1):
        m.box(.022, .54, .074, x=.4605, y=.306, z=s * .226, b=.004, cham=not open_, cap=(0, 1)); [nail(m, .4717, y + H * q, s * .226 + (q - .5) * .05, (1, 0, 0)) for y in y0 for q in (.26, .74)]
    m.use('woodz', *PINE); m.box(.026, .07, .372, x=.4625, y=.435, b=.005, cham=not open_, cap=(0, 1)); [nail(m, .4757, .435 + a, b, (1, 0, 0)) for a, b in four(.02, .165)]
    with m.on(only=True): m.use('plain', '#0b0806', .9); [m.lathe([[0, .017], [.0012, .017], [.0014, 0]], x=.4752, y=.435, z=z, R=RZ(-pi / 2)) for z in (-.105, .105)]
    m.use('rope', '#a3875a', .92); rope(m, [(.468, .435, .105), (.492, .430, .108), (.512, .385, .092), (.518, .335, .045), (.518, .330, -.045), (.511, .382, -.092), (.492, .431, -.107), (.468, .435, -.105)], .0125, 10, 5); m.again(k, [RY(pi)])

def lid(m, r, open_):
    """뚜껑. 원점은 뒤쪽 아래 모서리이고 닫혔을 때 +z 로 누워 있다"""
    w = .1475
    for i in range(4):
        z = .001 + w / 2 + i * w; y = .0115 + r.uniform(-.0015, .0015); m.use('woodx', *(PINE2 if i % 2 else PINE)); m.box(.952 + r.uniform(-.008, .008), .022, w - .007, x=r.uniform(-.004, .004), y=y, z=z, b=.004, cham=True, cap=(1, 2) if open_ else (2, 1))
        if open_: continue
        for x in (-.437, -.33, .33, .437): [nail(m, x + r.uniform(-.004, .004), y + .0112, z + q + r.uniform(-.006, .006), (0, 1, 0)) for q in (-.04, .04)]
        with m.on(only=True), m.at(T(0, y + .0113, .296), RX(-pi / 2)): brand(m, .105, [(.296 - z - w / 2 + .002, .296 - z + w / 2 - .002)])

def scrate():
    """못질한 폭약 상자"""
    m = new('scrate', 340, 2); r = np.random.default_rng(3)
    with m.on(dens=12): m.use('plain', '#080605', .95); m.box(.86, .52, .53, y=.31, b=.004)
    crate_body(m, r, False)
    with m.at(T(0, .577, -.296)): lid(m, r, False)
    m.use(*OLD); k = m.mark(); m.box(.044, .004, .594, x=.285, y=.6035, b=.0012)
    with m.on(only=True): [m.dome(.285, .6055, z, .0085, (0, 1, 0), k=12) for z in (-.22, -.075, .075, .22)]
    m.again(k, [T(-.57)]); return m

def bundle(m, k0=None, turn_=0):
    """일곱 자루 가운데 톱밥 위로 보이는 다섯 자루와 묶은 끈"""
    r = .0165; at = [(0, 0)] + [(cos(a) * 2.03 * r, sin(a) * 2.03 * r) for a in (0, pi / 3, 2 * pi / 3, pi)]; k = m.mark(); stick(m, T(-.1, 0, 0), RZ(-pi / 2)); e = m.mark(); stick(m, T(-.098, at[2][1], at[2][0]), RZ(-pi / 2), RY(2.2), c='#7a2a1c'); e2 = m.mark(); X = T(-.1) @ RZ(-pi / 2); I = np.linalg.inv(X)
    m.again(k, [T(.004, at[1][1], at[1][0]) @ X @ RY(1.1) @ I, T(-.005, at[4][1], at[4][0]) @ X @ RY(4) @ I], to=e); m.again(e, [T(.003, 0, at[3][0] - at[2][0]) @ X @ RY(3) @ I], to=e2)
    m.use('rope', '#b59a6a', .9); j = m.mark(); R = r * 3.12; rope(m, [(.045 + .002 * sin(a * 3), sin(a) * R * .96, cos(a) * R) for a in np.linspace(-.25, pi + .25, 8)], .0032, 5, 3); m.again(j, [T(-.09)])

def sopen():
    """같은 상자를 뜯어 뚜껑이 뒤로 젖혀진 모습. 톱밥에 폭약 다발이 묻혀 있다"""
    m = new('sopen', 310, 2); r = np.random.default_rng(3)
    with m.on(dens=12): m.use('plain', '#080605', .95); m.box(.86, .34, .53, y=.22, b=.004)
    crate_body(m, r, True); top = lambda x, z: .462 + .05 * (fbm(np.stack([x * 1., x * 0, z * 1.], -1), 5, 2, 4) - .5) + .035 * np.exp(-((x + .3) ** 2 + (z + .15) ** 2) / .012) + .03 * np.exp(-((x - .33) ** 2 + (z - .12) ** 2) / .01)
    def bed(nx, nz, f=0): X, Z = np.meshgrid(np.linspace(-.43, .43, nx), np.linspace(.27, -.27, nz)); q = np.stack([X, top(X, Z) + f * (fbm(np.stack([X, X * 0, Z], -1), 60, 3, 6) - .5), Z], -1); return q
    m.use('dust', '#9c8258', .95); m.sheet(bed(12, 8), bed(260, 160, .014), two=False)
    with m.on(only=True):                                                       # 대팻밥
        for i in range(170):
            x, z, a, R, c = r.uniform(-.41, .41), r.uniform(-.25, .25), r.uniform(0, 6.3), r.uniform(.005, .012), r.uniform(1.6, 2.9); m.use('dust', ['#cdb383', '#b39464', '#dcc69a'][i % 3], .9); t = np.linspace(c, 0, 9)
            with m.at(T(x, float(top(np.array(x), np.array(z))) + .002, z), RY(a), RZ(r.uniform(-.4, .4))): m.sheet(np.array([[(cos(q) * R, sin(q) * R * .6, w) for w in (-.006, .006)] for q in t]))
    k = m.mark(); y = lambda x, z: float(top(np.array(x), np.array(z)))
    with m.at(T(.17, y(.17, .06) + .012, .07), RY(.28), RX(.1), S(1.15)): bundle(m)
    e = m.mark(); X = T(.17, y(.17, .06) + .012, .07) @ RY(.28) @ RX(.1) @ S(1.15); I = np.linalg.inv(X); m.again(k, [T(-.14, y(-.14, .10) + .014, .10) @ RY(-.35) @ RZ(.08) @ S(1.2) @ I, T(.05, y(.05, -.13) + .010, -.14) @ RY(.05) @ RX(-.15) @ S(1.12) @ I, T(-.27, y(-.27, -.09) + .012, -.08) @ RY(1.2) @ RX(.2) @ S(1.15) @ I], to=e)
    stick(m, T(.20, y(.28, -.12) + .012, -.10), RY(.5), RZ(-pi / 2 + .1))
    A = T(0, .572, -.288) @ RX(-1.92); W = '#5f5a52'
    with m.at(A):
        lid(m, r, True); m.use('woody', *PINE2); k = m.mark(); m.box(.062, .02, .50, x=.355, y=-.011, z=.30, b=.004, cham=True); [nail(m, .355 + (q - .5) * .03, -.0212, z, (0, -1, 0)) for z in (.07, .2, .33, .46) for q in (0, 1)]; m.again(k, [T(-.71)]); m.use('cast', W, .45); k = m.mark(); m.tube([(.437, .002, .035), (.437, -.022, .036), (.436, -.040, .041)], .0024, 3, 2, cap=(0, 1), scale=lambda t: 1.1 - .75 * t); m.again(k, [T(x, 0, z) for x, z in ((-.874, .02), (.004, .20), (-.87, .28), (0, .46), (-.87, .50))])
    m.use(*OLD); k = m.mark(); t = np.linspace(0, 1, 5); q = lambda *p: tuple((A @ np.r_[p, 1])[:3]); m.bar([(.285, .50, -.2965), (.285, .585, -.2975), q(.285, .030, .035), q(.285, .0265, .15), q(.285, .0265, .592)], .044, .004, 7, smooth=True); m.bar([(.285, .565, .2935), (.285, .600, .300), (.286, .628, .326), (.288, .625, .362), (.290, .600, .374)], .044, .0035, 6); m.again(k, [T(-.57)]); return m

def slamp():
    """옥상의 붉은 신호 등불: 세 다리, 줄무늬 유리, 비스듬히 열린 고리 셔터"""
    m = new('slamp', 430, 2, .016); FR, HD = ('paint', '#2d2c2b', .52), ('paint', '#4a2d25', .5); m.use(*FR); R3 = [RY(i * 2 * pi / 3) for i in (1, 2)]; k = m.mark()
    m.bar([(0, .640, .046), (0, .285, .190)], .030, .012, 1); m.tube([(0, .345, .1655), (0, .022, .296)], .0085, 6, 1, cap=(0, 0)); m.box(.044, .034, .034, y=.292, z=.187, R=RX(-.385), b=.005); m.lathe([[0, .026], [.010, .026], [.020, .012], [.034, .011]], 7, z=.297, cap=(0, 0))
    with m.on(only=True): m.lathe([[0, .012], [.012, .012], [.016, .007], [.03, .006]], y=.292, z=.204, R=RX(pi / 2 - .385)); m.box(.034, .012, .005, y=.300, z=.232, b=.002)
    m.bar([(0, .205, .012), (0, .262, .196)], .016, .006, 1); m.again(k, R3)
    m.lathe([[.155, .002], [.17, .011], [.195, .012], [.20, .024], [.222, .024], [.228, .011], [.57, .011], [.60, .030], [.612, .058], [.648, .060], [.655, .036]], 9, cap=(0, 0), b=.003)
    m.use(*HD); m.lathe([[.652, .05], [.660, .118], [.668, .132], [.706, .134], [.716, .122], [.722, .100]], 18, cap=(0, 0), b=.005, hi=[[.652, .05], [.660, .118], [.668, .132], [.674, .136], [.680, .132], [.700, .132], [.706, .136], [.712, .130], [.716, .118], [.722, .100]])
    with m.on(only=True): m.use(*BRASS); m.box(.062, .026, .004, y=.690, z=.1335, b=.0015); m.use('ink', '#2a1a10', .6); [m.box(.040 - i * .008, .0022, .001, y=.697 - i * .006, z=.1357, b=.0002) for i in range(3)]; m.use(*BRASS); m.lathe([[0, .010], [.012, .009], [.014, 0]], x=.075, y=.712, z=-.075, cap=(0, 0))
    g0 = m.mark(); m.use('glass', '#5c0b08', .16); rib = [[.722 + i * .0245 + dy, .094 + dr] for i in range(9) for dy, dr in ((.001, 0), (.012, .0075), (.0235, 0))]; m.lathe([[.722, .097], [.944, .097]], 18, cap=(0, 0), rep=2, hi=rib, b=.002); g1 = m.mark(); shine(m, (g0, g1), d=.0016)
    m.use(*FR); k = m.mark(); m.lathe([[.7490, .1105], [.7425, .1345], [.7405, .1342], [.7470, .1090]], 18, cap=(0, 0), rep=3, b=.0006); m.again(k, [T(0, i * .0465) for i in range(1, 5)])       # 셔터 날
    k = m.mark(); m.tube([(.0987, .705, .0987), (.0987, .948, .0987)], .0052, 5, 1, cap=(0, 0)); m.again(k, [RY(i * pi / 2) for i in (1, 2, 3)])
    k = m.mark(); m.tube([(.1465, .70, 0), (.1465, .945, 0)], .0034, 4, 1, cap=(0, 0))                 # 날을 한꺼번에 움직이는 막대와 손잡이
    with m.on(only=True): [m.box(.012, .009, .010, x=.143, y=.7375 + i * .0465, b=.002) for i in range(5)]
    m.tube([(.146, .705, 0), (.162, .694, .012), (.180, .690, .040)], .0045, 4, 3, cap=(0, 0)); m.use('plain', '#17120f', .35); m.lathe([[0, .005], [.006, .0115], [.018, .0125], [.026, .004]], 7, x=.180, y=.690, z=.036, R=RX(pi / 2), cap=(0, 1), b=.003)
    m.use(*HD); m.lathe([[.940, .100], [.946, .146], [.958, .149], [.972, .128], [1.000, .108], [1.006, .066], [1.028, .060], [1.034, .078], [1.044, .074], [1.054, .030], [1.061, .0005]], 18, cap=(0, 0), b=.004, mod=lambda t, y: 1 - (.10 * (abs(cos(t * 9)) > .72) if 1.008 < y < 1.027 else 0))
    with m.on(only=True): [m.dome(sin(a) * .137, .9665, cos(a) * .137, .005, (sin(a) * .5, 1, cos(a) * .5), k=12) for a in np.arange(8) / 8 * 2 * pi]
    m.use(*FR); m.tube([(-.030, 1.050, 0), (-.034, 1.072, 0), (-.020, 1.094, 0), (0, 1.0965, 0), (.020, 1.094, 0), (.034, 1.072, 0), (.030, 1.050, 0)], .0042, 5, 9, cap=(0, 0)); return m

def curl(w, h, amp=.012, seed=0, y=.0008):
    """종이의 휜 면: f(u, v, 높이). 네 귀가 조금씩 들린다"""
    r = np.random.default_rng(seed); q = r.uniform(.3, 1, 4)
    def f(u, v, e=0): a, b = np.asarray(u, float) / w * 2, np.asarray(v, float) / h * 2; z = y + amp * sum(q[i] * (np.clip(sx * a, 0, 1.2) * np.clip(sy * b, 0, 1.2)) ** 2.6 for i, (sx, sy) in enumerate(((1, 1), (1, -1), (-1, 1), (-1, -1)))); return np.stack([a * w / 2, z + e, -b * h / 2], -1)
    return f
def page(m, f, w, h, nx=5, ny=4, two=True, k=9):
    g = lambda a, b: f(*np.meshgrid(np.linspace(-w / 2, w / 2, a), np.linspace(-h / 2, h / 2, b)), 0); m.sheet(g(nx, ny), g(nx * k, ny * k), two=two)
def scribble(m, f, w, h, rows, seed, top=.40, c='#241c1a'):
    """글자가 아닌 글줄 무늬: 길이가 저마다 다른 짧은 획"""
    r = np.random.default_rng(seed); m.use('ink', c, .7); dy = h * .74 / rows
    for i in range(rows):
        x, y, end = -w * .41, h * top - i * dy, w * (.41 if i % 5 < 4 else r.uniform(-.2, .2))
        while x < end: l = r.uniform(.003, .013); ink(m, f, [[(x, y), (min(x + l, end), y), (min(x + l, end), y + dy * r.uniform(.32, .5)), (x, y + dy * .36)]]); x += l + .0022

def sledger():
    """가죽 서류철 위의 쇠 모서리 장부, 흩어진 서류 석 장, 만년필. 길바닥 그림이 부딪히는 바닥보다 5mm 높아 종이는 모두 서류철 위로 띄운다"""
    m = new('sledger', 780, 3, .010); sh = (('#c9b78f', .150, .212, T(.105, 0, .010) @ RY(-.22), 3), ('#bda983', .148, .205, T(.120, 0, -.030) @ RY(.30), 5), ('#cdbd98', .120, .165, T(-.075, 0, .075) @ RY(.62), 8))
    with m.at(T(.018, 0, .006) @ RY(-.05)):
        m.use('leather', '#2b2a22', .55); m.box(.366, .0085, .272, y=.00425, b=.002, cham=True, cap=(0, 1))
        with m.on(only=True): m.use('cloth', '#8d7a55', .8); [m.box(.006, .0008, .0011, x=x, y=.0085, z=z * .130, b=.0003) for x in np.arange(-.172, .173, .0095) for z in (-1, 1)]
        m.use(*BRASS); k = m.mark(); m.plate([(0, 0), (-.026, 0), (0, .026)], .0095, x=.1838, y=.00475, z=.1368, R=RX(-pi / 2), b=.001, cap=(0, 1)); m.again(k, [S(1, 1, -1), FX, S(-1, 1, -1)])
    for i, (c, w, h, X, sd) in enumerate(sh):
        f = curl(w, h, .007 + .003 * i, sd, .0098 + .0012 * i)
        with m.at(X):
            m.use('paper', c, .82); page(m, f, w, h)
            with m.on(only=True):
                scribble(m, f, w, h, (17, 15, 13)[i], sd); m.use('ink', '#241c1a', .7); ink(m, f, [bar2(-w * .41, h * .44, w * .41, h * .4425)])
                if i == 1: a = m.M; m.use('ink', '#7a1512', .6); ink(m, lambda u, v, e: f(u + w * .22, v - h * .30, e + .0002), heart(.017)); ink(m, lambda u, v, e: f(u + w * .22, v - h * .30, e + .0002), [[(cos(t) * r_, sin(t) * r_) for t, r_ in ((q, .0265), (q + .16, .0265), (q + .16, .0285), (q, .0285))] for q in np.arange(24) / 24 * 2 * pi])
                if i == 0:                                                        # 갈겨쓴 서명
                    t = np.linspace(0, 1, 60); P = np.stack([-w * .02 + t * w * .36, -h * .41 + .008 * sin(t * 26) * (1 - .6 * t) + .004 * sin(t * 9)], -1); d = unit(np.gradient(P, axis=0))[:, ::-1] * [-1, 1] * .0005; m.use('ink', '#1a1c33', .5); ink(m, f, [[P[j] - d[j], P[j + 1] - d[j + 1], P[j + 1] + d[j + 1], P[j] + d[j]] for j in range(59)])
    LE, LE2 = ('leather', '#3f1d14', .55), ('leather', '#2a140e', .6); W, D, H = .205, .285, .050
    with m.at(T(-.060, .0088, -.012), RY(.13)):
        m.use('paper', '#c2ad82', .85); m.box(W - .012, H - .008, D - .014, x=-.001, y=H / 2, b=.0012, cap=(0, 0))
        with m.on(only=True):                                                     # 종이 낱장의 결
            r = np.random.default_rng(2)
            for i in range(22): y = .0062 + i * .00175; m.use('paper', '#8f7a52' if i % 3 else '#6f5c3c', .9); e = r.uniform(0, .0011); m.box(W - .0125 + e, .0006, D - .0145 + e, x=-.001, y=y, b=.0002)
        m.use(*LE)
        for y in (.0022, H - .0022): m.box(W, .0044, D, x=.002, y=y, b=.0016, cham=True)
        with m.on(only=True), m.at(T(.004, H + .0001, 0), RX(-pi / 2)):
            m.use(*LE2); z = [.078, .118]; [ink(m, flat, [bar2(a, b, c, d)]) for a, b, c, d in ((-z[0], z[1], z[0], z[1] + .0022), (-z[0], -z[1] - .0022, z[0], -z[1]), (-z[0], -z[1], -z[0] + .0022, z[1]), (z[0] - .0022, -z[1], z[0], z[1]))]
            brand(m, .034)
        m.use(*LE); a = np.linspace(pi / 2, 3 * pi / 2, 6); hb = np.linspace(pi / 2, 3 * pi / 2, 14); zz = lambda q, zs, k=lambda z: 1.: np.array([[(-W / 2 + .003 + cos(t) * .0105 * k(z), H / 2 - sin(t) * -H / 2 * 1.0, z) for z in zs] for t in q])[:, ::-1]
        m.sheet(zz(a, (-D / 2, D / 2)), zz(hb, np.linspace(-D / 2, D / 2, 90), lambda z: 1 + .5 * max(ss(.007, .004, abs(z - q)) for q in (-.10, -.035, .035, .10))))
        for g in (1, -1): m.use('leather', '#241009', .7); m.plate([(-W / 2 + .003 + cos(t) * .010, H / 2 + sin(t) * H / 2) for t in a] , .001, z=g * (D / 2 - .0008), b=.0002)
        m.use('cast', '#4a453f', .45); k = m.mark(); c = .040                     # 쇠 모서리
        with m.at(T(W / 2 + .003, H - .001, D / 2 + .001)):
            m.plate([(0, 0), (-c, 0), (-c * .80, .008), (-.013, c * .75), (-.006, c), (0, c)], .0022, y=.0014, R=RX(-pi / 2), b=.0007, cap=(0, 1)); m.box(c * .96, .0062, .0014, x=-c * .48, y=-.0014, z=.0002, b=.0004, cap=(1, 0)); m.box(.0014, .0062, c * .96, x=.0002, y=-.0014, z=-c * .48, b=.0004, cap=(1, 0))
            with m.on(only=True): m.g -= 2; [m.dome(x, .0025, z, .0026, (0, 1, 0), k=12) for x, z in ((-.028, -.0042), (-.0045, -.028), (-.0085, -.0085))]; m.g += 2
        m.again(k, [S(1, 1, -1)]); e = m.mark(); j = m.mark(); m.again(k, [T(0, H) @ S(1, -1, 1)], to=e)
        m.use('cast', '#55504a', .45)
        for x in (-W / 2 + .018,): k2 = m.mark(); m.box(.030, .0062, .0016, x=x, y=H - .0024, z=D / 2 + .0006, b=.0005); m.again(k2, [S(1, 1, -1)])
        m.bar([(W / 2 - .040, H + .0012, 0), (W / 2 + .003, H + .0012, 0), (W / 2 + .0072, H - .004, 0), (W / 2 + .0072, .004, 0)], .021, .0022, 6, side=(0, 0, 1), cap=(1, 1))   # 걸쇠
        with m.on(only=True): m.dome(W / 2 - .032, H + .0022, 0, .0036, (0, 1, 0), k=12)
        m.use(*BRASS); m.box(.0062, .019, .026, x=W / 2 + .0098, y=H * .52, b=.002, cham=True)
        with m.on(only=True): m.use('plain', '#080605', .9); m.box(.001, .008, .0028, x=W / 2 + .0131, y=H * .50, b=.0002); m.lathe([[0, .0026], [.0006, .0026], [.0007, 0]], x=W / 2 + .0128, y=H * .60, R=RZ(-pi / 2), cap=(0, 0))
        m.use('cloth', '#6b1512', .8, 0); t = np.linspace(0, 1, 6); m.sheet(np.array([[(x + .004 * sin(q * 5), H * (1 - .93 * ss(0, .45, q)) * (q > 0) + (q == 0) * H * .94, D / 2 - .010 + q * .062 - .014 * ss(0, .4, q) * 0) for x in (-.030, -.022)] for q in t[::-1]]))
    with m.at(T(.128, .0190, .066), RY(.42), RZ(-pi / 2 - .035)):                  # 만년필
        m.use('plain', '#0f0d10', .22); m.lathe([[-.066, .0022], [-.0645, .0044], [-.012, .0058], [-.0105, .0064], [.050, .0060], [.0585, .0048], [.061, .0018]], 8, b=.0008)
        with m.on(only=True): m.use(*BRASS); [m.lathe([[a, .006], [a, .0070], [a + b, .0070], [a + b, .006]], cap=(0, 0), b=.0002) for a, b in ((-.0125, .0025), (-.007, .001), (.0495, .002))]
        m.use(*BRASS); m.box(.0024, .040, .0014, y=.034, z=.0078, b=.0005)
        m.use('steel', '#b9a36a', .28, 1); m.plate([(-.0026, 0), (.0026, 0), (.0022, .008), (0, .016), (-.0022, .008)], .0008, y=-.066, z=-.0005, R=RZ(pi), b=.0002)
    return m

def rrect(w, d, r, y, n=2, wob=lambda t: 0.):
    q = fillet(rect(w, d), r, n, True); return np.stack([q[:, 0], np.full(len(q), y) + np.array([wob(a) for a in q]), -q[:, 1]], -1)

def sbomb():
    """시한폭탄: 입을 벌린 왕진 가방, 세워 묶은 폭약, 건전지, 두 종이 달린 태엽 시계"""
    m = new('sbomb', 500, 2.5, .016); L, L2 = ('leather', '#4c2b1b', .5), ('leather', '#301b11', .55); dip = lambda k: lambda a: -.030 * k * ss(.20, .05, abs(a[0])) * (a[1] < 0) - .012 * k * ss(.20, .05, abs(a[0])) * (a[1] > 0)      # 앞쪽 입이 처져 속이 보인다
    P = [(.440, .240, .05, .004, 0), (.476, .280, .06, .020, 0), (.500, .312, .075, .080, 0), (.488, .296, .08, .150, .3), (.462, .262, .08, .205, 1), (.448, .246, .075, .216, 1), (.440, .236, .072, .213, 1), (.448, .244, .07, .150, .4)]
    lo = np.stack([rrect(w, d, r, y, 2, dip(k)) for w, d, r, y, k in P]); q = np.linspace(0, len(P) - 1, 57); hp = [tuple(np.interp(t, np.arange(len(P)), [p[i] for p in P]) for i in range(5)) for t in q]; H = np.stack([rrect(w, d, r, y, 8, dip(k)) for w, d, r, y, k in hp]); C = H.shape[1]
    c = H.mean(1, keepdims=True); n = unit((H - c) * [1, 0, 1]); w = (fbm(H.reshape(-1, 3) * [1, .55, 1], 24, 3, 5).reshape(H.shape[:2]) - .5) * .012 * np.clip(1 - abs(q - 3) / 3.2, 0, 1)[:, None]; H = H + n * w[..., None]
    m.use(*L); su = np.r_[0, np.cumsum(size(np.roll(lo[2], -1, 0) - lo[2]))]; m.stack(lo, H, su, run(np.array([(p[1] / 2, p[3]) for p in P])), True, (0, 0))
    with m.on(only=True):                                                         # 바닥 덧댄 가죽과 박음질
        m.use(*L2)
        for s in (-1, 1):
            for z in (-1, 1): m.box(.085, .06, .03, x=s * .222, y=.033, z=z * .134, b=.012, R=RY(s * z * .7))
        m.use('cloth', '#a08a62', .8)
        for x in np.arange(-.19, .191, .0125): [m.box(.0075, .0018, .0022, x=x, y=.046, z=z * .1535 , b=.0006) for z in (-1, 1)]
    m.use('cloth', '#3c1512', .9)
    with m.on(dens=220): xx, zz = np.meshgrid(np.linspace(-.222, .222, 5), np.linspace(.12, -.12, 4)); f = lambda X, Z, a: np.stack([X, .152 + a * (fbm(np.stack([X, X * 0, Z], -1), 20, 2, 3) - .5), Z], -1); m.sheet(f(xx, zz, .02), f(*np.meshgrid(np.linspace(-.222, .222, 60), np.linspace(.12, -.12, 40)), .035), two=False)
    m.use(*BRASS); r = rrect(.455, .254, .075, .2165, 3, dip(1)); r = np.vstack([r, r[:1]]); m.bar([tuple(p) for p in r], .0075, .0055, len(r) - 1, side=(0, 1, 0), smooth=False, cap=(0, 0), b=.0015)       # 쇠테
    m.use(*L2); k = m.mark(); m.tube([(-.074, .150, .154), (-.076, .118, .172), (-.045, .082, .178), (0, .072, .178), (.045, .082, .178), (.076, .118, .172), (.074, .150, .154)], .0082, 5, 8, cap=(1, 1)); m.use(*BRASS); j = m.mark(); m.box(.030, .032, .008, x=.074, y=.156, z=.151, R=RX(-.12), b=.003); m.again(j, [T(-.148)])
    with m.on(only=True): m.dome(-.074 + .148, .150, .1555, .004, k=12)
    m.again(k, [RY(pi)]); m.use(*L2); k = m.mark(); m.bar([(.165, .020, .142), (.165, .080, .1585), (.165, .150, .1510), (.165, .196, .1345)], .024, .0045, 5); m.use(*BRASS); m.box(.034, .026, .006, x=.165, y=.108, z=.1605, b=.002)
    with m.on(only=True): m.use(*L2); m.box(.022, .014, .0075, x=.165, y=.108, z=.1605, b=.002)
    m.again(k, [T(-.33)])
    r = .0178; k = m.mark(); st = lambda x, z, y, a, b, t: T(x, y, z) @ RZ(a) @ RX(b) @ RY(t); A = st(-.056, -.030, .098, .02, .02, .3); stick(m, A, L=.200, r=r); e = m.mark(); B = st(-.019, -.030, .106, 0, -.02, 2.); stick(m, B, L=.200, r=r, c='#752819'); e2 = m.mark(); IA, IB = np.linalg.inv(A), np.linalg.inv(B)            # 폭약 여덟 자루
    m.again(k, [st(.018, -.031, .100, -.01, 0, 1.4) @ IA, st(-.038, -.062, .108, .01, -.02, 2.9) @ IA, st(.037, -.063, .102, -.03, -.03, 4.1) @ IA], to=e); m.again(e, [st(.055, -.029, .104, -.03, .01, .9) @ IB, st(-.001, -.063, .112, 0, -.03, 3.) @ IB, st(-.074, -.061, .102, .04, -.02, 5.) @ IB], to=e2)
    m.use('rope', '#b59a6a', .9); j = m.mark(); rope(m, [(x, .238, z) for x, z in ((-.0, -.0105), (.056, -.010), (.0755, -.032), (.056, -.080), (0, -.0835), (-.075, -.081), (-.096, -.060), (-.076, -.0115), (0, -.0105))], .0034, 12, 3); m.again(j, [T(.001, .0075)])
    with m.at(T(.146, .148, -.018), RZ(-.06)):                                      # 건전지
        m.use('paint', '#2c3a44', .5); m.lathe([[0, .036], [.128, .036]], 10, cap=(0, 0), b=.002); m.use('zinc', '#8a8d92', .4, .8); m.lathe([[.128, .0375], [.133, .0375], [.133, .030], [.131, 0]], 10, cap=(0, 0), b=.001); m.use(*BRASS)
        with m.on(only=True): m.g -= 1; m.use('ink', '#b08a3a', .6); m.lathe([[.030, .0361], [.0302, .0366], [.0958, .0366], [.096, .0361]], cap=(0, 0), b=.0001); m.use('ink', '#6a1512', .6); [m.plate([(0, .012), (-.009, 0), (0, -.012), (.009, 0)], .001, x=sin(a) * .0368, y=.063, z=cos(a) * .0368, R=RY(a), b=.0002) for a in np.arange(8) / 8 * 2 * pi]; m.g += 1
        for x in (-.014, .014): m.use(*BRASS); m.lathe([[.131, .0052], [.146, .0045]], 5, x=x, cap=(0, 1))
    m.use('rope', '#8d7a55', .85); j = m.mark(); t = np.linspace(0, 2 * pi, 9); rope(m, [(-.158 + cos(a) * .040, .172 + .006 * sin(a * 2), .010 + sin(a) * .050) for a in t], .0062, 8, 4); m.again(j, [T(-.158, .009, .01) @ RY(.5) @ S(.92, 1, .9) @ T(.158, 0, -.01), T(-.158, .018, .012) @ RY(1.3) @ S(.95, 1, .84) @ T(.158, 0, -.01)])
    X = T(-.004, .243, .052) @ RX(-.20); R, ST = .0600, ('steel', '#9a958a', .34, 1)
    with m.at(X):                                                                 # 태엽 시계
        with m.at(RX(pi / 2)): m.use(*ST); m.lathe([[-.030, .030], [-.028, R * .86], [-.022, R * .97], [.012, R], [.016, R * 1.06], [.021, R * 1.06], [.0235, R * .96], [.019, R * .90]], 18, cap=(1, 0), b=.0016, far=False)
        g0 = m.mark(); m.use('paper', '#d3c6a2', .55); m.lathe([[.0190, R * .915], [.0192, .0005]], 20, R=RX(pi / 2), cap=(0, 0), hi=[[.0190, R * .915], [.0192, .0005]], b=0)
        with m.on(only=True):
            for i in range(60): a = i * pi / 30; b = i % 5 == 0; m.use('ink', '#1b1512', .6); m.box(.0024 if b else .0008, .0090 if b else .0038, .0004, x=sin(a) * R * (.76 if b else .81), y=cos(a) * R * (.76 if b else .81), z=.0194, R=RZ(-a), b=.0001)
            m.use('ink', '#6a1512', .6); ink(m, lambda u, v, e: np.stack([u, v - .021, u * 0 + .0195], -1), heart(.0065))
        def hand(a, l, w): return [np.array(p) @ np.array([[cos(a), -sin(a)], [sin(a), cos(a)]]) for p in ((-w * .7, -l * .22), (w * .7, -l * .22), (w, l * .55), (0, l), (-w, l * .55))]
        k = m.mark(); m.use('ink', '#7fa36a', .5); m.plate(hand(-.045, .031, .0030), .0012, z=.0215, b=.0003, cap=(0, 1)); m.plate(hand(-.52, .043, .0021), .0012, z=.0232, b=.0003, cap=(0, 1)); e = m.mark(); shine(m, (k, e), d=.0003); m.use(*BRASS); m.lathe([[.019, .004], [.0255, .0036], [.0262, 0]], 6, R=RX(pi / 2), cap=(0, 0))
        m.use(*BRASS); k = m.mark(); bl = T(-.031, .0605, 0) @ RZ(.42)
        with m.at(bl): m.lathe([[0, .0035], [.007, .0035], [.0075, .0205], [.019, .0190], [.0265, .010], [.0285, .001]], 8, cap=(0, 0), b=.001)
        m.again(k, [FX]); m.use(*ST); m.box(.0045, .026, .0045, y=.070, b=.001); m.box(.016, .008, .007, y=.0845, b=.002); m.tube([(-.030, .092, 0), (-.016, .101, 0), (.016, .101, 0), (.030, .092, 0)], .0020, 4, 5, cap=(0, 0)); k = m.mark(); m.lathe([[0, .004], [.020, .003], [.024, .0055], [.028, .003]], 6, x=.034, y=-.050, R=RZ(pi + .5), cap=(0, 0)); m.again(k, [FX])
        k = m.mark(); m.use(*BRASS); m.lathe([[-.046, .0035], [-.028, .0035]], 5, R=RX(pi / 2), cap=(0, 0)); m.box(.030, .012, .0025, z=-.046, b=.001)
    W = lambda c, *p, r=.0024: (m.use('plain', c, .38), m.tube(p, r, 3, 11, cap=(0, 0)))
    W('#8c1712', (.028, .222, .030), (.052, .232, .028), (.078, .262, .018), (.066, .316, -.004), (.040, .330, -.030), (.036, .306, -.060)); W('#15120f', (.030, .214, .030), (.078, .214, .040), (.118, .246, .040), (.150, .306, .012), (.134, .312, -.012), (.132, .292, -.018)); W('#b08a35', (.160, .292, -.018), (.166, .322, -.034), (.120, .342, -.070), (.050, .336, -.070), (.004, .330, -.066), (-.001, .312, -.064)); W('#8c1712', (-.036, .216, .030), (-.070, .226, .034), (-.098, .262, .016), (-.090, .318, -.012), (-.066, .322, -.028), (-.057, .300, -.030))
    m.use('zinc', '#9a9ea4', .35, .8)
    for x, y, z in ((.0365, .300, -.060), (-.001, .308, -.064), (-.0585, .294, -.030)): m.lathe([[0, .0046], [.014, .0046], [.0155, .003]], 6, x=x, y=y, z=z, cap=(0, 1))
    return m

def sradio():
    """군용 휴대 무전기"""
    m = new('sradio', 900, 2.4, .010); G, G2 = ('paint', '#444830', .5), ('paint', '#34382a', .52); w, h, d = .108, .218, .074; m.use(*G); m.box(w, h, d, y=.010 + h / 2, b=.010, cham=True, cap=(0, 1))
    y1 = .010 + h
    with m.on(only=True):
        m.use(*G2); m.box(.090, .100, .003, y=.112, z=d / 2, b=.002); m.use(*G); m.box(.082, .092, .004, y=.112, z=d / 2, b=.003)       # 앞판
        m.use(*STEEL); [m.dome(x, .112 + y, d / 2 + .0018, .0030, k=12) for x, y in four(.036, .041)]; m.use('ink', '#b9ae8a', .6)
        for i in range(3): m.box(.030 - i * .007, .0022, .0006, x=-.012 + i * -.0035, y=.142 - i * .0065, z=d / 2 + .0022, b=.0002)                                                # 글자 대신 눈금과 줄무늬
        a_ = np.linspace(-1.1, 1.1, 9); m.use('plain', '#101010', .5); m.lathe([[0, .0215], [.0012, .0215], [.0014, 0]], x=.013, y=.100, z=d / 2 + .0015, R=RX(pi / 2)); m.use('ink', '#b9ae8a', .6); [m.box(.0010, .0045 if i % 2 else .007, .0006, x=.013 + sin(a) * .0170, y=.100 + cos(a) * .0170, z=d / 2 + .0032, R=RZ(-a), b=.0001) for i, a in enumerate(a_)]
        for s in (-1, 1): m.use(*G2); m.box(.003, .150, .040, x=s * w / 2, y=.112, b=.002); m.use(*G); m.box(.004, .140, .031, x=s * w / 2, y=.112, b=.002)
        m.use(*G2); m.box(.084, .160, .003, y=.112, z=-d / 2, b=.002); [m.box(.070, .004, .005, y=.060 + i * .013, z=-d / 2, b=.0015) for i in range(9)]
    m.use(*G2); m.box(w + .006, .015, d + .006, y=.0075, b=.004, cham=True, cap=(0, 1)); m.box(w + .006, .013, d + .006, y=y1 - .002, b=.004, cham=True, cap=(0, 1)); BK = ('plain', '#141315', .42)
    with m.on(only=True): m.use(*STEEL); [m.dome(x, y1 + .0045, z, .0032, (0, 1, 0), k=12) for x, z in four(.049, .032)]
    with m.at(T(0, .192, d / 2 - .001), RX(pi / 2)):                                 # 듣는 곳
        m.use(*BK); m.lathe([[0, .0285], [.010, .0285], [.0145, .0245], [.0145, .0205], [.0115, .019], [.0118, 0]], 14, cap=(0, 0), b=.0015)
        with m.on(only=True): m.use('plain', '#030303', .9); [m.lathe([[.0117, .0016], [.0122, .0016], [.0123, 0]], x=sin(a) * q, z=cos(a) * q, hn=10, cap=(0, 0), b=0) for q, n in ((0, 1), (.0055, 6), (.0110, 11), (.0160, 16)) for a in np.arange(n) / n * 2 * pi]
    with m.at(T(0, .043, d / 2 - .002), RX(pi / 2 - .28)):                            # 말하는 곳
        m.use(*BK); m.lathe([[-.006, .021], [.012, .022], [.024, .0265], [.030, .0265], [.030, .0225], [.020, .0185], [.020, 0]], 14, cap=(0, 0), b=.0015)
        with m.on(only=True): m.use('steel', '#5e636b', .45, .8); [m.box(.034, .0010, .0011, y=.0206, z=q * .0042, b=.0003) for q in range(-4, 5)]; [m.box(.0011, .0010, .034, y=.0206, x=q * .0042, b=.0003) for q in range(-4, 5)]
    m.use(*BK); m.box(.0095, .064, .020, x=w / 2 + .0045, y=.128, z=.010, b=.003, cham=True)                                                       # 누르고 말하는 단추
    with m.on(only=True): [m.box(.0100, .0018, .016, x=w / 2 + .0046, y=.104 + i * .008, z=.010, b=.0006) for i in range(7)]
    g0 = m.mark(); m.use('glass', '#7a2a08', .18); m.lathe([[0, .0062], [.004, .0058], [.0068, .0030], [.0074, .0002]], 8, x=-.036, y=.158, z=d / 2 + .0035, R=RX(pi / 2), cap=(0, 0), b=.001); g1 = m.mark(); shine(m, (g0, g1), d=.0006); m.use(*STEEL); m.lathe([[0, .0090], [.0036, .0086], [.0040, .0062]], 8, x=-.036, y=.158, z=d / 2 + .001, R=RX(pi / 2), cap=(0, 0), b=.0008)
    m.use(*BK); k = m.mark(); m.lathe([[0, .0125], [.004, .0130], [.006, .0112], [.0155, .0100], [.017, .008]], 9, x=-.034, y=y1 + .0045, z=.004, cap=(0, 1), b=.001, mod=lambda t, y: 1 - .10 * (abs(cos(t * 7)) > .7) * (.006 < y < .016)); m.again(k, [T(.030, 0, -.004) @ T(-.034, 0, .004) @ S(.82, .9, .82) @ T(.034, 0, -.004) @ T(0, 0, 0)])
    m.use(*BK); m.lathe([[0, .0135], [.006, .0135], [.010, .0090], [.018, .0082]], 9, x=.034, y=y1 + .0045, z=-.008, cap=(0, 0), b=.001); m.use('steel', '#a9aaa8', .3, 1); m.lathe([[.016, .0048], [.048, .0048], [.049, .0037], [.082, .0037], [.083, .0027], [.112, .0027], [.1125, .0042], [.1165, .0042], [.118, .001]], 6, x=.034, y=y1 + .0045, z=-.008, cap=(0, 0), b=.0004)
    m.use(*STEEL); k = m.mark(); m.tube([(-w / 2 - .001, .182, -.013), (-w / 2 - .011, .186, -.013), (-w / 2 - .011, .186, .013), (-w / 2 - .001, .182, .013)], .0018, 4, 3, cap=(0, 0), smooth=False); m.again(k, [T(0, .034 - .182, 0)])
    m.use('cloth', '#6a6242', .88); q = [(-.0635, .186), (-.070, .196), (-.080, .188), (-.0885, .150), (-.098, .100), (-.112, .045), (-.128, .010), (-.140, .004), (-.146, .007), (-.138, .012), (-.112, .014), (-.088, .024), (-.0700, .038), (-.0635, .034)]; P = spline([(x, y, .004 * sin(i * .9) + (.018 * sin((i - 4) / 7 * pi) if 4 < i < 11 else 0)) for i, (x, y) in enumerate(q)], 18); PH = spline([(x, y, .004 * sin(i * .9) + (.018 * sin((i - 4) / 7 * pi) if 4 < i < 11 else 0)) for i, (x, y) in enumerate(q)], 90); m.sheet(np.stack([P + [0, 0, -.0095], P + [0, 0, .0095]], 1), np.stack([PH + [0, 0, z] for z in np.linspace(-.0095, .0095, 7)], 1)); return m

def stable():
    """접이식 작업대: 펼친 도시 지도, 세 갈래 촛대, 권총집, 술잔과 병"""
    m = new('stable', 250, 1.6, .02); r = np.random.default_rng(6); Y = .762; k = m.mark()
    for i in range(5): m.use('woodx', *(('#5f4029', .6) if i % 2 else ('#6b4a30', .58))); m.box(.797, .026, .157, x=.400, y=Y + r.uniform(-.001, .001) - .013, z=-.32 + i * .16, b=.005, cap=(2, 1)); [nail(m, x, Y, -.32 + i * .16 + z, (0, 1, 0)) for x in (.10, .70) for z in (-.045, .045)]
    m.use('woodz', '#54371f', .66); m.box(.055, .036, .74, x=.10, y=Y - .044, b=.005, cap=(1, 0)); m.box(.055, .036, .74, x=.70, y=Y - .044, b=.005, cap=(1, 0)); m.again(k, [RY(pi)])
    m.use(*OLD); k = m.mark(); m.box(.075, .0035, .036, y=Y + .0015, z=.33, b=.001)
    with m.on(only=True): [m.dome(x, Y + .003, .33 + z, .0042, (0, 1, 0), k=12) for x, z in four(.027, .011)]
    m.again(k, [T(0, 0, -.66)]); m.use('woody', '#5a3c25', .66); k = m.mark(); L = lambda s: ((0, .010, -s * .335), (0, Y - .050, s * .315))
    for s, x in ((1, .612), (-1, .642)): a, b = (np.array(p) for p in L(s)); c = (a + b) / 2; an = np.arctan2(b[2] - a[2], b[1] - a[1]); m.box(.028, size(b - a) + .03, .046, x=x, y=c[1], z=c[2], R=RX(an), b=.005, cham=True)
    m.use(*OLD); m.lathe([[-.030, .012], [-.026, .014], [.026, .014], [.030, .012]], 7, x=.627, y=Y / 2 - .02, R=RZ(pi / 2)); m.again(k, [FX]); m.use('woodx', '#54371f', .66); k = m.mark(); m.box(1.21, .040, .022, y=.165, z=-.243, b=.005, rep=2); m.again(k, [T(0, 0, .486)])
    # 지도
    w, h = 1.02, .64; r = np.random.default_rng(11)
    with m.at(T(-.13, Y + .001, .03), RY(.07)), m.on(dens=600):
        f0 = curl(w, h, .030, 4); fold = lambda u, v: .0035 * (1 - abs(((np.asarray(u) / w * 4) % 1) * 2 - 1)) + .003 * (1 - abs(((np.asarray(v) / h * 2) % 1) * 2 - 1)); f = lambda u, v, e=0: f0(u, v, fold(u, v) + e); m.use('paper', '#b5a27e', .84); g = lambda a, b: f(*np.meshgrid(np.linspace(-w / 2, w / 2, a), np.linspace(-h / 2, h / 2, b))); m.sheet(g(9, 7), g(97, 65))
        with m.on(only=True):
            I = lambda c, L, e=0, k='ink': (m.use(k, c, .75), ink(m, lambda u, v, q: f(u, v, q + e), L)); X, Z = .465, .285; I('#5b4a33', [bar2(-X, Z, X, Z + .002), bar2(-X, -Z - .002, X, -Z), bar2(-X, -Z, -X + .002, Z), bar2(X - .002, -Z, X, Z), bar2(-X - .008, Z + .008, X + .008, Z + .009), bar2(-X - .008, -Z - .009, X + .008, -Z - .008)])
            riv = lambda x: .055 + .075 * sin(x * 6.5 + .4) + .02 * sin(x * 17); t = np.linspace(-X + .003, X - .003, 60); I('#75796a', [[(t[i], riv(t[i]) - .030), (t[i + 1], riv(t[i + 1]) - .030), (t[i + 1], riv(t[i + 1]) + .030), (t[i], riv(t[i]) + .030)] for i in range(59)]); I('#4d5a5a', [[(t[i], riv(t[i]) + a), (t[i + 1], riv(t[i + 1]) + a), (t[i + 1], riv(t[i + 1]) + a + .0016), (t[i], riv(t[i]) + a + .0016)] for i in range(59) for a in (-.031, .030)], .0002)
            px, pz = .046, .040; dark, mid, park = [], [], []
            for i in range(-10, 10):
                for j in range(-7, 7):
                    x, z = i * px + .004, j * pz + .004; a, b = x + px - .008 - (.006 if i % 4 == 3 else 0), z + pz - .008 - (.006 if j % 3 == 2 else 0); cx, cz = (x + a) / 2, (z + b) / 2
                    if abs(cx) > X - .022 or abs(cz) > Z - .02 or abs(cz - riv(cx)) < .056 or np.hypot(cx - .20, cz + .13) < .062: continue
                    u = r.uniform()
                    if u < .07: park.append(bar2(x, z, a, b)); continue
                    q = r.uniform(.3, .7); (dark if u < .35 else mid).extend([bar2(x, z, x + (a - x) * q - .0012, b), bar2(x + (a - x) * q + .0012, z, a, b)] if u < .75 else [bar2(x, z, a, z + (b - z) * q - .001), bar2(x, z + (b - z) * q + .001, a, b)])
            I('#a08b62', mid); I('#907a54', dark); I('#85855c', park); ringp = lambda x, z, a, b, n=28: [[(x + cos(t) * q, z + sin(t) * q) for t, q in ((c_, a), (c_ + 2 * pi / n, a), (c_ + 2 * pi / n, b), (c_, b))] for c_ in np.arange(n) / n * 2 * pi]
            I('#6d5a3c', ringp(.20, -.13, .030, .046)); I('#8d7852', ringp(.20, -.13, .001, .016)); I('#5b4a33', ringp(-.40, -.215, .030, .0315) + [[(-.40 + sin(a) * .036, -.215 + cos(a) * .036), (-.40 + sin(a + 1.2) * .007, -.215 + cos(a + 1.2) * .007), (-.40 + sin(a - 1.2) * .007, -.215 + cos(a - 1.2) * .007)] for a in np.arange(4) * pi / 2], .0002)   # 방위 무늬
            red = '#8a1712'; P = [(-.33, .19), (-.20, -.06), (.02, -.17), (.20, -.13), (.36, .17)]; I(red, sum([ringp(x, z, .0215, .0245) for x, z in P], []) + [[(x + a * .009 - .0018, z - .009), (x + a * .009 + .0018, z - .009), (x - a * .009 + .0018, z + .009), (x - a * .009 - .0018, z + .009)] for x, z in (P[0], P[4]) for a in (-1, 1)], .0004)
            for a, b in zip(P, P[1:]): a, b = np.array(a), np.array(b); n = int(size(b - a) / .016); d = unit(b - a); q = np.array([-d[1], d[0]]) * .0014; I(red, [[a + (b - a) * (i / n) - q, a + (b - a) * ((i + .6) / n) - q, a + (b - a) * ((i + .6) / n) + q, a + (b - a) * (i / n) + q] for i in range(2, n - 1)], .0004)
            m.use('ink', '#7a1512', .6); ink(m, lambda u, v, e: f(u + .20, v - .13, e + .0008), heart(.015)); cup = ringp(.30, .015, .034, .0365); I('#5d4224', cup[2:23], .0003)
        k = m.mark(); m.use('plain', '#8a1712', .3); m.lathe([[.008, .001], [.012, .0055], [.016, .0055], [.019, .001]], 6, x=-.33, z=-.19, y=.004, cap=(0, 0), b=.001); m.again(k, [T(.13, 0, .25), T(.35, 0, .36), T(.53, 0, .32), T(.69, 0, .02)])
    # 촛대
    with m.at(T(.60, Y, -.20), RY(.35)), m.on(dens=420):
        m.use('brass', '#80622f', .38, 1); m.lathe([[0, .066], [.008, .068], [.014, .056], [.024, .030], [.040, .013], [.060, .018], [.074, .010], [.130, .0085], [.146, .017], [.158, .010], [.176, .009]], 11, cap=(0, 0), b=.003); k = m.mark(); m.tube([(.006, .146, 0), (.036, .118, 0), (.074, .122, 0), (.086, .160, 0)], .0056, 5, 7, cap=(0, 0))
        m.lathe([[0, .006], [.004, .021], [.008, .022], [.010, .012], [.026, .0125]], 9, x=.086, y=.158, cap=(0, 0), b=.001); m.again(k, [FX]); m.lathe([[0, .006], [.004, .021], [.008, .022], [.010, .012], [.026, .0125]], 9, y=.176, cap=(0, 0), b=.001)
        for x, y, l in ((.086, .182, .062), (0, .200, .088), (-.086, .182, .036)):
            m.use('plain', '#cdbd98', .45); m.lathe([[0, .0118], [l - .003, .0105], [l, .0085], [l - .002, .002]], 8, x=x, y=y, cap=(0, 0), b=.001, mod=lambda t, q, l=l, x=x: 1 + .20 * np.maximum(0, sin(t * 2 + x * 30)) ** 6 * (q > l * .30) + .16 * np.maximum(0, sin(t * 3 + 1 + x * 50)) ** 8 * (q > l * .55))
            g0 = m.mark(); m.use('glass', '#ffb347', .4); m.lathe([[l + .001, .0012], [l + .008, .0052], [l + .016, .0043], [l + .031, .0002]], 6, x=x, y=y, cap=(0, 0), b=.002); shine(m, (g0, m.mark()), d=.0004)
    # 권총집과 허리띠
    LE, LE2 = ('leather', '#6a3c25', .48), ('leather', '#3f2316', .5)
    with m.at(T(.42, Y + .003, .20), RY(-.35), S(1.12)), m.on(dens=440):
        c = [(.150, -.012, .024, .010), (.140, -.012, .031, .015), (.100, -.010, .037, .019), (.030, -.004, .044, .022), (-.030, .006, .052, .022), (-.075, .012, .052, .018), (-.080, .012, .046, .012)]; sec = lambda x, z, a, b, n: np.array([(x, b + .001 + sin(t) * b * (1 if sin(t) > 0 else .95), z - cos(t) * a) for t in np.arange(n) / n * 2 * pi]); hi_ = [tuple(np.interp(t, range(7), [q[i] for q in c]) for i in range(4)) for t in np.linspace(0, 6, 40)]
        m.use(*LE); lo = np.stack([sec(*q, 10) for q in c]); m.stack(lo, np.stack([sec(*q, 40) for q in hi_]), np.linspace(0, .22, 11), run(np.array([(q[0], q[3]) for q in c])), True, (1, 0)); m.use(*LE2); m.bar([(-.020, .005, .058), (-.022, .030, .055), (-.022, .0475, .012), (-.022, .044, -.028), (-.020, .010, -.048)], .022, .004, 7, side=(1, 0, 0), cap=(0, 0))
        with m.on(only=True): m.use(*BRASS); m.dome(-.022, .0485, .020, .0055, (0, 1, .2), k=12)
        m.use('steel', '#5d6068', .34, 1); m.box(.046, .024, .034, x=-.092, y=.020, z=.010, b=.006, cham=True); m.box(.022, .009, .009, x=-.120, y=.021, z=-.012, R=RY(.5), b=.003); m.tube([(-.082, .020, .024), (-.086, .020, .046), (-.106, .020, .048), (-.114, .020, .034)], .0028, 4, 5, cap=(0, 0)); m.use('woodx', '#7a4426', .4); m.bar([(-.106, .020, .010), (-.138, .020, .030), (-.160, .020, .070), (-.156, .020, .092)], .025, .036, 5, side=(0, 1, 0), b=.007)
    with m.at(T(.30, Y, .345)), m.on(dens=420):                                   # 흩어진 탄알
        c = lambda *M: (m.use(*BRASS), m.lathe([[0, .0062], [.028, .0056], [.041, .0012]], 5, b=.0006, cap=(1, 0), R=M[0], hi=[[0, .0066], [.0022, .0066], [.003, .0056], [.026, .0056], [.030, .0052], [.041, .0012]])); k = m.mark(); c(np.eye(4)); m.again(k, [T(.022, 0, -.012), T(.052, .0066, -.004) @ RY(.6) @ RX(pi / 2), T(-.034, .0066, -.030) @ RY(2.2) @ RX(pi / 2), T(.085, .0066, -.022) @ RY(1.3) @ RX(pi / 2)])
    # 술잔과 병
    with m.at(T(.565, Y, .235)), m.on(dens=420):
        m.use('glass', '#8a4a14', .10); m.lathe([[0, .031], [.004, .034], [.034, .036]], 10, cap=(0, 0), b=.002, mod=lambda t, y: 1 - .05 * abs(cos(t * 5)) * (y > .006)); m.use('glass', '#9a9a90', .10); m.lathe([[.034, .036], [.082, .0385], [.0825, .036], [.036, .0335]], 10, cap=(0, 0), b=.001, mod=lambda t, y: 1 - .05 * abs(cos(t * 5)) * (y < .066)); m.use('glass', '#7a3c0e', .08); m.lathe([[.036, .0338], [.0362, .0004]], 10, cap=(0, 0), b=0)
    with m.at(T(.70, Y, .05)), m.on(dens=380):
        m.use('glass', '#1d2413', .10); m.lathe([[0, .034], [.004, .038], [.135, .038], [.158, .030], [.176, .0145], [.232, .0130]], 11, cap=(0, 0), b=.004); m.lathe([[.228, .0155], [.240, .0155], [.241, .010], [.236, .002]], 8, cap=(0, 0), b=.001); m.use('paper', '#b5a27a', .8); m.g -= 1
        with m.on(only=True): m.lathe([[.036, .0381], [.0362, .0388], [.1118, .0388], [.112, .0381]], cap=(0, 0), b=.0001); m.use('ink', '#5a1713', .6); [m.lathe([[y, .0386], [y, .0391], [y + .003, .0391], [y + .003, .0386]], cap=(0, 0), b=.0001) for y in (.042, .103)]; [ink(m, lambda u, v, e, a=a: np.stack([sin(a + u / .039) * .0392, v + .075, cos(a + u / .039) * .0392], -1), heart(.013)) for a in (0, pi)]
        m.g += 1
    return m

ALL = {f.__name__: f for f in (slamp, scrate, sopen, sledger, sbomb, sradio, stable)}
