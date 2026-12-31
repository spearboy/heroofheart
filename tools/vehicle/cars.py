"""도로의 차. 옛 범죄 영화풍의 둥근 어깨와 세운 그릴. 실제 차를 본뜨지 않는다. 앞이 +z, 땅이 y=0
치수(len, w, h, 바퀴 자리)는 src/cars.js 의 KINDS 와 같아야 한다"""
from shape import *

def arc(cx, cy, r, a, b, n): t = np.linspace(a, b, n); return np.stack([cx + cos(t) * r, cy + sin(t) * r], -1)
def lancet(w, h, n=5):
    """고딕 뾰족창 모양 다각형. 아래 가운데가 원점"""
    s = h - w * .866; R = arc(-w / 2, s, w, 0, pi / 3, n); return np.concatenate([[[-w / 2, 0], [w / 2, 0]], R, R[::-1][1:] * [-1, 1]])
def bump(e, r): return 0. if e >= r else r - np.sqrt(max(0, r * r - (r - e) ** 2))      # 끝에서 e 만큼 안쪽 → 둥글게 들어간 양

class Skin:
    """차체 겉면. 앞뒤로 달라지는 곡선(폭 W, 어깨 높이 ys, 가운데 높이 yc)에서 단면을 얻는다"""
    def __init__(s, z0, z1, W, ys, yc, low, wz, R=.41, rad=.34, tuck=.02, nose=.13):
        s.z0, s.z1, s.W, s.ys, s.yc, s.low, s.wz, s.R, s.rad, s.tuck, s.nose = z0, z1, crv(W), crv(ys), crv(yc), low, wz, R, rad, tuck, nose
    def cut(s, z):
        """z 자리의 반쪽 단면(바닥 → 어깨 → 가운데) 57점"""
        e = max(0, min(s.z1 - z, z - s.z0)); w = s.W(z) - bump(e, s.nose); d = bump(e, .07); yb = s.low + bump(e, .05); a, c = s.ys(z) - d, s.yc(z) - d; h = a - yb
        return spline([(w - .10, yb), (w - .03, yb + .03), (w - .006, yb + .13), (w, yb + h * .5), (w - s.tuck, yb + h * .8), (w - s.tuck - .022, a - .032), (w - s.tuck - .075, a), (w * .7, min(a, c) - .014), (w * .36, c - .012), (0, c)], 54)
    def side(s, z, y): P = s.cut(z)[:37]; return float(np.interp(y, P[:, 1], P[:, 0]))
    def top(s, z, x): P = s.cut(z)[34:][::-1]; return float(np.interp(x, P[:, 0], P[:, 1]))
    def arch(s, z, R=None):
        """바퀴 자리의 위쪽 높이. 아니면 0"""
        R = R or s.R; return max([s.rad + np.sqrt(R * R - (z - c) ** 2) if abs(z - c) < R else 0 for c in s.wz] + [0])
    def shell(s, m, mat=None):
        lo = m.lo; Z = set(np.linspace(s.z0, s.z1, 8 if lo else 17)); E = [0, .05, .2] if lo else [0, .008, .03, .07, .13, .22]
        Z = {z for z in Z if min(s.z1 - z, z - s.z0) > .28 and all(abs(z - c) > s.R + .04 for c in s.wz)} | {s.z0 + e for e in E} | {s.z1 - e for e in E}
        for c in s.wz: n = 5 if lo else 14; Z |= {c + s.R * cos(i / n * pi) for i in range(1, n)} | {c - s.R - .002, c + s.R + .002}
        Z = sorted(z for z in Z if s.z0 <= z <= s.z1); A = np.array([0, .12, .55, 1] if lo else [0, .05, .16, .36, .56, .76, .88, .95, 1]); B = [.4, 1] if lo else [.18, .45, .75, 1]; L = []
        for z in Z:
            P = s.cut(z); ya = s.arch(z); q = 0.
            if ya > P[0, 1]: q = float(np.interp(ya, P[:33, 1], np.arange(33)))
            t = np.r_[q + (36 - q) * A, 36 + 18 * np.array(B)]; i = np.minimum(t.astype(int), 53); f = (t - i)[:, None]; L.append(np.c_[P[i] * (1 - f) + P[i + 1] * f, np.full(len(t), z)])
        L = np.array(L); n = L.shape[1]; tab = [[(mat and mat((Z[i] + Z[i + 1]) / 2, L[i, j:j + 2, 1].mean(), j / (n - 1))) or 'paint' for j in range(n - 1)] for i in range(len(Z) - 1)]
        for g in m.both(): m.grid(np.array(tab), L, thr=38)
        for i, z in ((0, s.z0), (-1, s.z1)): p = np.r_[L[i, :, :2], L[i, ::-1, :2] * [-1, 1]]; m.add(np.c_[p, np.full(len(p), z)], fill([p]), 'paint')
        # 바퀴집과 바닥
        for g in m.both():
            for c in s.wz:
                n = 5 if lo else 10; t = np.linspace(0, pi, n + 1); r = s.R + .004; x0 = s.W(c) - .42; O = np.stack([np.full(n + 1, x0), s.rad + sin(t) * r, c + cos(t) * r], -1); X = O.copy(); X[:, 0] = [s.cut(z)[2, 0] - .012 for z in O[:, 2]]; m.grid('under', [O, X], flip=True); m.add(np.r_[O, [[x0, s.low - .02, c - r], [x0, s.low - .02, c + r]]], fill([np.r_[O[:, [2, 1]], [[c - r, s.low - .02], [c + r, s.low - .02]]]]), 'under')
        m.box('under', s.W(0) * 2 - .86, .06, s.z1 - s.z0 - .2, 0, s.low + .03, (s.z0 + s.z1) / 2, b=0, keep=True)
        for a, b in zip([s.z0 + .1] + [c + s.R for c in sorted(s.wz)], [c - s.R for c in sorted(s.wz)] + [s.z1 - .1]):
            if b > a: m.box('under', s.W(0) * 2 - .22, .05, b - a, 0, s.low + .035, (a + b) / 2, b=0, keep=True)
        if not lo:                                  # 바퀴 자리 테두리
            for g in m.both():
                for c in s.wz: t = np.linspace(-.12, pi + .12, 17); m.tube('paint', [(s.side(c + cos(a) * s.R, max(s.low + .06, s.rad + sin(a) * s.R)) + .002, s.rad + sin(a) * s.R, c + cos(a) * s.R) for a in t], .014, n=5, smooth=False)
    def line(s, m, mat, z0, z1, y, h, off=.004, bulge=0, n=None):
        """옆면을 따라 가는 띠. y 는 높이 또는 z → 높이"""
        f = y if callable(y) else lambda z: y; Z = np.linspace(z0, z1, n or max(2, int((z1 - z0) / .16) + 1)); rows = [(-.5, off), (0, off + bulge), (.5, off)] if bulge else [(-.5, off), (.5, off)]; m.grid(mat, [[(s.side(z, f(z) + h * r) + o, f(z) + h * r, z) for z in Z] for r, o in rows], thr=70)
    def seam(s, m, z, y0, w=.008, lean=0):
        """위로 가는 이음선. 어깨까지"""
        P = [p for p in s.cut(z)[:38] if p[1] > y0]; P = P[::4] + [P[-1]]; m.grid('seal', [[(p[0] + .0025, p[1], z + lean * (p[1] - y0) + a) for p in P] for a in (-w / 2, w / 2)])
    def hood(s, m, x, z0, z1, w=.008, front=True):
        """보닛이나 트렁크의 이음선"""
        Z = np.linspace(z0, z1, 7); m.grid('seal', [[(x + a, s.top(z, x + a) + .003, z) for z in Z] for a in (-w / 2, w / 2)])
        if front: X = np.linspace(0, x, 6); m.grid('seal', [[(q, s.top(z1 + a, q) + .003, z1 + a) for q in X] for a in (-w / 2, w / 2)])

def cabin(m, belt, top, h, back, front, xb, xt, pill, glass, body='paint', roof='paint', bow=.09, rc=(.16, .2), blind=()):
    """유리 집. back, front: 창턱과 지붕의 z. pill: 옆 기둥 자리(뒤 0 ~ 앞 1)와 두께. blind: 유리 대신 막을 옆 칸 번호. 바뀌는 자리를 돌려준다"""
    lo = m.lo; cols = []                            # (종류, 값, 다음 칸의 재질)
    F = [0, .5, 1] if lo else [0, .3, .6, .85, 1]
    cols += [('f', q, glass) for q in F[:-1]] + [('f', 1, 'seal' if not lo else body)] + [('fc', .3, body), ('fc', .7, body)] + ([] if lo else [('fc', .9, 'seal')])
    E = [1 - .0] + [p for p, _ in pill] + [0]; k = 0
    cols.append(('s', .985, glass if 0 not in blind else body))
    for i, (p, w) in enumerate(pill): cols += [('s', p + w / 2, body), ('s', p - w / 2, glass if i + 1 not in blind else body)]
    cols += [('s', .015, 'seal' if not lo and len(pill) not in blind else body), ('bc', .1, body), ('bc', .7, body)] + [('b', q, glass if 'b' not in blind else body) for q in F[::-1][:-1]] + [('b', 0, '')]
    def pt(c, f):
        k, v, _ = c; X = xb + (xt - xb) * f + .035 * 4 * f * (1 - f); z0, z1 = (back[0] + (back[1] - back[0]) * f - .03 * 4 * f * (1 - f), front[0] + (front[1] - front[0]) * f + .03 * 4 * f * (1 - f)); r1, r0 = rc; a1, a0 = z1 - bow, z0 + bow * .6
        if k == 'f': x = (X - r1) * v; z = z1 - bow * (x / (X - r1 + 1e-9)) ** 2
        elif k == 'fc': x, z = X - r1 + r1 * sin(v * pi / 2), a1 - r1 + r1 * cos(v * pi / 2)
        elif k == 'bc': x, z = X - r0 + r0 * cos(v * pi / 2), a0 + r0 - r0 * sin(v * pi / 2)
        elif k == 'b': x = (X - r0) * v; z = z0 + bow * .6 * v * v
        else: x = X; z = a0 + r0 + (a1 - r1 - a0 - r0) * v
        return x, belt - .03 + (top - belt + .03) * f, z
    rows = [0, .1, .5, .9, 1] if lo else [0, .075, .1, .3, .5, .7, .9, .925, 1]; e = (1, 1) if lo else (2, 2); L = np.array([[pt(c, f) for c in cols] for f in rows]); n = len(rows) - 1
    tab = [[(c[2] if c[2] == body else body if r < e[0] - (0 if lo else 1) or r >= n - (1 if lo else 1) else c[2] if lo or e[0] <= r < n - 2 else 'seal' if c[2] in (glass, 'seal') else c[2]) for c in cols[:-1]] for r in range(n)]
    tab = [[roof if r >= n - (1 if lo else 2) and q == body and roof != body else q for q in t] for r, t in enumerate(tab)]
    zc = (back[1] + front[1]) / 2; ring = lambda q, y: np.array([((p[0]) * q, y, zc + (p[2] - zc) * q) for p in L[-1]]); K = [(1, top), (.9, top + (h - top) * .55), (.5, h), (0, h)] if lo else [(1, top), (1.004, top + .012), (.975, top + (h - top) * .42), (.9, top + (h - top) * .72), (.72, top + (h - top) * .93), (.4, h), (0, h + .002)]; H = np.array([ring(*q) for q in K])
    for g in m.both(): m.grid(np.array(tab), L, thr=36, keep=True); m.grid(roof, H, thr=50, keep=True)
    if not lo:                                      # 창틀 크롬과 물받이
        def loop(a, b, y0=.1, y1=.9):
            ia, ib = [next(i for i, c in enumerate(cols) if c[:2] == q) for q in (a, b)]; S_ = cols[ia:ib + 1]; q = np.linspace(y0, y1, 5); P = [pt(c, y0) for c in S_] + [pt(S_[-1], f) for f in q[1:-1]] + [pt(c, y1) for c in S_[::-1]] + [pt(S_[0], f) for f in q[1:-1][::-1]]; return P + P[:1]
        ends = [('s', .985)] + [v for p, w in pill for v in (('s', p + w / 2), ('s', p - w / 2))] + [('s', .015)]
        for g in m.both():
            for i in range(0, len(ends), 2):
                if i // 2 not in blind: m.tube('chrome', loop(ends[i], ends[i + 1]), .0075, n=4, smooth=False, cap=False)
            m.tube('chrome', [np.array(pt(c, .985)) + [.006, .004, 0] for c in cols if c[0] in ('s', 'fc', 'bc')], .009, n=4, smooth=False)
            for z, q in (('f', .1), ('f', .9)) + ((('b', .1), ('b', .9)) if 'b' not in blind else ()): m.tube('chrome', [np.array(pt(c, q)) + [0, 0, .003 if z == 'f' else -.003] for c in cols if c[0] == z], .008, n=4, smooth=False)
    return pt

def bumper(m, sk, end, y, h=.115, out=.09, back=.42, mat='chrome', horns=.42):
    """모서리를 감싸는 범퍼. end 1 앞, -1 뒤"""
    F = sk.z1 if end > 0 else sk.z0; w = sk.side(F - end * .3, y) + .035; P = fillet(np.array([(0, F + end * (out + .03)), (w * .62, F + end * (out + .016)), (w, F + end * out * .55), (w + .004, F - end * back)]), .2, 5)
    c = np.array([(-.5, -.01), (-.42, .3), (-.1, .5), (.1, .5), (.42, .3), (.5, -.01), (.3, -.25), (-.3, -.25)]) * [h, .055] if not m.lo else np.array([(-.5, 0), (0, .5), (.5, 0)]) * [h, .055]
    for g in m.both():
        o = unit(np.gradient(P, axis=0))[:, ::-1] * [1, -1] * end; L = [[(p[0] + q[0] * b, y + a, p[1] + q[1] * b) for a, b in c] for p, q in zip(P, o)]; m.grid(mat, L, close=not m.lo, thr=60, keep=True)
        if horns and not m.lo: m.ball(mat, .05, w * horns, y + .02, F + end * (out + .045), n=10, sq=(.62, 1.9, .8))
    if not m.lo:
        for g in m.both(): m.box('iron', .06, .05, .2, w * .45, y, F + end * .02)

def lamp(m, L, mat, x, y, z, r, end=1, ring='chrome', deep=.05):
    """둥근 등: 크롬 테와 볼록한 유리. 유리는 켜지는 등(L)에 담는다"""
    with m.at(T(x, y, z), S(1, 1, end)): m.lathe(ring, [(-deep, r * 1.02), (0, r * 1.22), (.012, r * 1.2), (.016, r * 1.06), (.004, r * .98)], 20, axis='z', keep=True)
    with L.at(T(x, y, z), S(1, 1, end)): L.lathe(mat, [(.003, r), (.017, r * .8), (.026, r * .45), (.029, 0)], 14, axis='z', keep=True)
def plate(m, y, z, end, w=.42, h=.13):
    with m.at(T(0, y, z), S(1, 1, end)):
        m.box('ink', w + .04, h + .04, .014); m.box('plate', w, h, .012, 0, 0, .006, b=0)
        for i, x in enumerate((-.14, -.045, .04, .125)): m.box('ink', .035 if i else .06, .065, .004, x, 0, .0135, b=0)
def handle(m, sk, z, y): x = sk.side(z, y); m.tube('chrome', [(x - .004, y, z - .075), (x + .028, y, z - .06), (x + .03, y, z + .055), (x - .004, y, z + .075)], .0085, n=6, k=8); m.lathe('steel', [(0, .016), (.006, .012), (.006, 0)], 8, x=x, y=y, z=z + .105)
def mirror(m, x, y, z, r=.062): m.tube('chrome', [(x - .03, y - .06, z), (x + .03, y - .02, z + .005), (x + .075, y + .03, z)], .007, n=5, k=4); m.lathe('chrome', [(.045, 0), (.04, r * .55), (.018, r * .95), (-.004, r), (-.004, r * .9)], 14, axis='z', x=x + .08, y=y + .055, z=z); m.lathe('glass', [(-.003, r * .9), (-.0035, 0)], 14, axis='z', x=x + .08, y=y + .055, z=z)
def grille(m, y, h, w, z, side=.0, bars=7, sy=None, sh=.2):
    """가운데 뾰족한 방패 그릴과 양옆 가로살"""
    if side:
        for g in m.both():
            a, b = w / 2 - .02, side; m.box('seal', b - a, sh, .012, (a + b) / 2, sy, z + .002, b=0, keep=True)
            for i in range(4): m.box('chrome', b - a, .014, .024, (a + b) / 2, sy - sh / 2 + (i + .5) * sh / 4, z + .012, b=.004)
            if not m.lo: P = [(a, sy - sh / 2), (b, sy - sh / 2), (b, sy + sh / 2), (a, sy + sh / 2)]; m.tube('chrome', [(*p, z + .012) for p in fillet(np.array(P), .05, 3)], .011, n=5, smooth=False)
    P = lancet(w, h, 6); Q = inset(P if np.cross(np.r_[P[1] - P[0], 0], np.r_[P[2] - P[1], 0])[2] > 0 else P[::-1], .028)
    m.plate('chrome', P, .075, 0, y, z + .02, b=.014, hole=None if m.lo else Q, keep=True); m.plate('seal', Q * .99, .02, 0, y, z + (.05 if m.lo else .012), b=0, keep=True)
    for i in range(bars):
        x = (i - (bars - 1) / 2) * (w - .07) / bars; top = np.interp(abs(x), *zip(*sorted((abs(a), b) for a, b in Q if b > .1))) if abs(x) > 1e-3 else h - .035
        m.box('chrome', .012, top - .03, .022, x, y + (top + .03) / 2, z + .035, b=.004)

def rear(m, L, sk, x, y, w=.105, h=.26):
    """뾰족창 모양의 세로 꼬리등"""
    for g in m.both(): m.plate('chrome', lancet(w + .036, h + .045), .05, x, y - .018, sk.z0 - .008, b=.008, keep=True)
    for g in L.both(): L.plate('tail', lancet(w, h), .02, x, y, sk.z0 - .032, b=.006, keep=True); L.box('tail2', w * .8, .012, .012, x, y + h * .36, sk.z0 - .044, b=0)
def wipers(m, y, z, w=.6):
    for x in (-.3, .22): m.tube('trim', [(x, y, z + .03), (x + .05, y + .02, z + .018), (x + w * .55, y + .075, z - .05)], .006, n=4, k=4)

SEDAN = dict(z0=-2.32, z1=2.3, low=.27, wz=(1.4, -1.36), W=[(-2.32, .80), (-1.9, .895), (-.8, .92), (.8, .92), (1.7, .905), (2.3, .845)],
             ys=[(-2.32, .93), (-2.0, .985), (-1.3, .985), (-.6, .95), (.6, .95), (1.3, .965), (1.95, .955), (2.3, .90)], yc=[(-2.32, .86), (-2.1, .93), (-1.6, .965), (-.8, .97), (.9, .98), (1.5, 1.0), (2.0, .97), (2.3, .91)])
def sedan(m, L, kind='sedan'):
    taxi, cop, wagon = kind == 'taxi', kind == 'police', kind == 'wagon'; D = dict(SEDAN)
    if wagon: D.update(ys=[(-2.32, .97), (-1.3, .985), (-.6, .955), (.6, .95), (1.3, .965), (1.95, .955), (2.3, .90)], yc=[(-2.32, .97), (-.8, .97), (.9, .98), (1.5, 1.0), (2.0, .97), (2.3, .91)])
    sk = Skin(**D); z0, z1 = sk.z0, sk.z1; door = lambda z: -.93 < z < .86
    def coat(z, y, j):
        if cop and door(z) and j < .72 and y > .36: return 'white'
        if wagon and z < .82 and .44 < y < .8: return 'canvas'
        if y < .325 and j < .3: return 'trim'
    sk.shell(m, coat); belt = .955; glass = 'glass_wagon' if wagon else 'glass_car'
    if wagon: pt = cabin(m, belt, 1.5, 1.57, (-2.22, -2.08), (1.02, .30), .80, .665, [(.62, .035), (.33, .035)], glass, rc=(.16, .12))
    else: pt = cabin(m, belt, 1.42, 1.5, (-1.66, -1.04), (1.02, .30), .79, .635, [(.5, .035)], glass, roof='white' if cop else 'paint', rc=(.16, .24))
    # 앞
    twin = kind in ('sedan', 'police'); Y = .735
    for g in (1, -1):
        for x in ((.70, .53) if twin else (.655,)): lamp(m, L, 'head', x * g, Y, z1 + .015, .068 if twin else .098)
    grille(m, .5, .47, .36, z1, side=.43 if twin else .5, sy=.67, sh=.2)
    bumper(m, sk, 1, .43); bumper(m, sk, -1, .45); plate(m, .43, z1 + .15, 1)
    for g in m.both(): m.lathe('amber', [(0, .036), (.012, .03), (.018, 0)], 12, axis='z', x=.66, y=.56, z=z1 + .006); m.lathe('chrome', [(-.01, .044), (.008, .044), (.008, .034)], 12, axis='z', x=.66, y=.56, z=z1 + .006)
    # 뒤
    rear(m, L, sk, .66, .60); plate(m, .66, z0 - .02, -1)
    if not m.lo:
        for g in m.both():
            sk.seam(m, -.02, .33); sk.seam(m, .84, .33); sk.seam(m, -.93, .8 if not wagon else .33, lean=0)
            for a, b, y in ((.84, -.93, .335),): sk.line(m, 'seal', b, a, y, .008, .003)
            sk.line(m, 'chrome', -2.12, 1.98, .80 if not wagon else .815, .026, .003, .011); sk.line(m, 'chrome', -.92, .96, .30, .035, .004, .008)
            if wagon: sk.line(m, 'chrome', -1.8, .8, .8, .02, .004, .008)
            handle(m, sk, .14, .87); handle(m, sk, -.78, .87); sk.hood(m, .60, 1.06, 2.16)
            if not wagon: sk.hood(m, .58, -1.72, -2.2)
            mirror(m, sk.side(.72, .93) - .06, 1.0, .74); m.lathe('steel', [(0, .05), (.004, .046), (.004, 0)], 14, x=sk.side(-1.95, .74), y=.72, z=-1.95) if g > 0 else None
            m.tube('steel', [(.42, .3, z0 + .5), (.42, .27, z0 + .1), (.42, .26, z0 - .04)], .028, n=10, k=4); m.lathe('seal', [(0, .022), (.001, 0)], 10, axis='z', x=.42, y=.26, z=z0 - .043)
        wipers(m, 1.0, 1.0); m.tube('chrome', [(.72, .96, 1.18), (.74, 1.3, 1.12), (.76, 1.75, 1.02)], .004, n=4, k=3); m.box('chrome', .16, .03, .03, 0, .80, z0 - .02)
        m.tube('chrome', [(0, sk.top(1.15, 0) + .004, 1.15), (0, sk.top(1.8, 0) + .008, 1.8), (0, sk.top(2.2, 0) + .012, 2.22)], .009, n=5, k=6); m.plate('chrome', [(-.05, 0), (.05, 0), (.012, .05), (0, .10), (-.012, .05)], .014, 0, .925, 2.2, R=RX(-1.1))
    if taxi:
        n = 24
        for r in (0, 1):
            for g in m.both():
                for i in range(n if not m.lo else 0):
                    a = -.9 + i * 1.72 / n
                    if (i + r) % 2: sk.line(m, 'seal', a, a + 1.72 / n, .70 + r * .055, .055, .0035, n=2)
        if m.lo:
            for g in m.both(): sk.line(m, 'trim', -.9, .82, .727, .11, .006, n=4)
        m.box('trim', .62, .03, .2, 0, 1.51, -.3, keep=True); L.box('sign', .5, .13, .13, 0, 1.59, -.3, b=.03, seg=2, keep=True); m.box('chrome', .54, .02, .16, 0, 1.53, -.3)
        for g in m.both(): m.box('trim', .02, .16, .15, .262, 1.595, -.3, keep=True)
    if cop:
        m.box('trim', 1.0, .035, .2, 0, 1.515, -.3, keep=True); m.box('steel', .16, .09, .16, 0, 1.57, -.3, b=.02)
        for x, c in ((.29, 'red'), (-.29, 'blue')): m.lathe(c, [(-.19, 0), (-.18, .06), (-.13, .075), (.13, .075), (.18, .06), (.19, 0)], 14, x=x, y=1.575, z=-.3, keep=True)
        for g in m.both():
            x = sk.side(-.02, .6) + .004; star = [(sin(a) * r, cos(a) * r) for i in range(14) for a, r in [(i * pi / 7, .125 if i % 2 == 0 else .085)]]
            with m.at(T(sk.side(.42, .62) + .004, .6, .42), RY(pi / 2)): m.plate('brass', star, .008, b=.002, keep=True); m.plate('ink', circle(.062, 16), .008, z=.004, b=.001); m.plate('brass', lancet(.05, .085), .008, y=-.042, z=.008, b=.001)
            m.lathe('chrome', [(-.05, 0), (-.04, .05), (.02, .068), (.026, .06)], 14, axis='z', x=.86, y=1.05, z=.92); m.lathe('glass', [(.022, .06), (.03, 0)], 14, axis='z', x=.86, y=1.05, z=.92); m.tube('chrome', [(.80, .99, .84), (.86, 1.05, .9)], .008, n=5, k=2)
            for q in (-.2, 0, .2): m.tube('iron', [(q, .36, z1 + .15), (q, .7, z1 + .16)], .014, n=6, smooth=False)
        for y in (.52, .68): m.tube('iron', [(-.26, y, z1 + .16), (.26, y, z1 + .16)], .014, n=6, smooth=False)
        m.tube('chrome', [(-.6, .93, -2.0), (-.61, 1.4, -2.06), (-.62, 2.0, -2.2)], .005, n=4, k=3)
    if wagon:
        for g in m.both(): m.tube('chrome', [(.55, 1.53, .1), (.55, 1.60, .02), (.55, 1.60, -1.8), (.55, 1.54, -1.9)], .013, n=6, k=10); [m.tube('chrome', [(.55, 1.53, z), (.55, 1.6, z)], .011, n=5, smooth=False) for z in (-.55, -1.2)]
        for z in (-.1, -.65, -1.2, -1.7): m.tube('chrome', [(-.55, 1.605, z), (.55, 1.605, z)], .009, n=5, smooth=False)
        m.box('canvas', .7, .2, .85, .06, 1.7, -.95, b=.05, seg=2, keep=True); m.box('leather', .5, .15, .34, -.02, 1.88, -.86, b=.035, seg=2)
        for z in (-1.2, -.7): m.tube('leather', [(.42, 1.6, z), (.42, 1.80, z), (-.30, 1.80, z), (-.30, 1.6, z)], .011, n=5, smooth=False)

def van(m, L):
    sk = Skin(-2.45, 2.42, [(-2.45, .90), (-2.0, .965), (0, .99), (1.7, .975), (2.42, .86)], [(-2.45, 1.10), (1.3, 1.12), (2.0, 1.10), (2.42, .98)], [(-2.45, 1.10), (1.4, 1.14), (2.0, 1.14), (2.42, 1.02)], .3, (1.55, -1.5), nose=.24)
    sk.shell(m, lambda z, y, j: 'trim' if y < .36 and j < .3 else None); z0, z1 = sk.z0, sk.z1
    pt = cabin(m, 1.11, 1.98, 2.1, (-2.4, -2.3), (2.14, 1.5), .92, .80, [(.80, .03), (.6, .04), (.3, .02)], 'glass_van', bow=.13, rc=(.2, .12), blind=(2, 3))
    for g in (1, -1): lamp(m, L, 'head', .62 * g, .80, z1 + .0, .1); lamp(m, L, 'sign', .62 * g, .62, z1 + .004, .034)
    grille(m, .54, .5, .42, z1, bars=7); bumper(m, sk, 1, .44, mat='chrome', horns=0); bumper(m, sk, -1, .44, horns=0, mat='steel'); plate(m, .44, z1 + .15, 1); rear(m, L, sk, .74, .72, .09, .24); plate(m, .66, z0 - .02, -1)
    if m.lo: return
    for g in m.both():
        sk.seam(m, 1.02, .36); sk.seam(m, .12, .36); sk.line(m, 'seal', .12, 1.02, .365, .008, .003); sk.line(m, 'chrome', -2.2, 2.1, .93, .028, .003, .011); handle(m, sk, .24, 1.02); mirror(m, .93, 1.12, 1.5, .075)
        for f in (.42, .56, .70): [sk.line(m, 'paint', a, b, f, .02, .001, .009) for a, b in ((-1.02, 0), (-2.3, -1.98))]
        for a in (1.02, .12): m.tube('seal', [np.array(pt(('s', (a + 2.35) / 4.4, ''), f)) + [.003, 0, 0] for f in (.0, .5, .94)], .004, n=4, k=3)
        for f in (.25, .5, .75): m.tube('paint', [np.array(pt(('s', q, ''), f)) + [.002, 0, 0] for q in (.57, .3, .06)], .011, n=5, k=3)
        m.tube('seal', [(.012, .5, z0 - .004), (.012, 1.1, z0 - .004)], .004, n=4, smooth=False); m.box('chrome', .02, .14, .03, .05, .98, z0 - .015)
    wipers(m, 1.18, 2.1, .7)
    for x in (.45, -.45): m.box('trim', .035, .06, 3.0, x, 2.11, -.7, b=.008)
    for z in (.5, -.5, -1.5): m.tube('steel', [(-.62, 2.16, z), (.62, 2.16, z)], .016, n=6, smooth=False)
    for x in (.2, -.24): m.tube('steel', [(x, 2.19, .9), (x, 2.19, -1.95)], .02, n=6, smooth=False)
    for z in np.linspace(.75, -1.8, 9): m.tube('steel', [(.2, 2.19, z), (-.24, 2.19, z)], .012, n=5, smooth=False)

def truck(m, L):
    """보닛이 나온 화물차. 짐칸은 칠하지 않은 함석"""
    sk = Skin(.62, 3.12, [(.62, .96), (1.4, .98), (2.2, .98), (2.8, .955), (3.12, .88)], [(.62, 1.16), (1.5, 1.16), (2.0, 1.10), (2.6, 1.10), (3.12, .98)], [(.62, 1.30), (1.6, 1.33), (2.3, 1.34), (2.8, 1.30), (3.12, 1.22)], .42, (2.32,), R=.52, rad=.44, nose=.2)
    sk.shell(m, lambda z, y, j: 'trim' if y < .48 and j < .3 else None); z1 = sk.z1; pt = cabin(m, 1.30, 2.10, 2.2, (.70, .74), (1.86, 1.52), .90, .80, [], 'glass', bow=.08, rc=(.14, .08), blind=('b',))
    for g in (1, -1): lamp(m, L, 'head', .69 * g, .92, z1 + .015, .105); L.box('sign', .1, .035, .03, .5 * g, 2.24, 1.4, b=.008, keep=True)
    L.box('sign', .1, .035, .03, 0, 2.25, 1.42, b=.008); grille(m, .60, .66, .62, z1 + .0, bars=9); bumper(m, sk, 1, .5, h=.2, mat='steel', horns=0, back=.3); plate(m, .5, z1 + .15, 1)
    # 뼈대와 짐칸
    B0, B1, W, Y0, Y1 = -3.16, .50, 1.05, .98, 2.92; c = (B0 + B1) / 2; d = B1 - B0
    for g in m.both(): m.box('iron', .1, .16, 3.9, .42, .74, -1.2, b=.01, keep=True); m.box('under', .34, .12, d - .1, .6, .90, c, b=0, keep=True)
    m.box('box', W * 2, Y1 - Y0, d, 0, (Y0 + Y1) / 2, c, b=.03, keep=True, lit=True)
    for y in (Y0 + .03, Y1 - .03):
        for g in m.both(): m.box('steel', .05, .09, d + .05, W, y, c, b=.01, keep=True)
        for z in (B0, B1): m.box('steel', W * 2 + .05, .09, .05, 0, y, z, b=.01, keep=True)
    for g in m.both():
        for z in (B0, B1): m.box('steel', .07, Y1 - Y0, .07, W - .01, (Y0 + Y1) / 2, z, b=.012, keep=True)
        for z in np.arange(B0 + .42, B1 - .2, .42): m.box('box', .03, Y1 - Y0 - .1, .05, W + .008, (Y0 + Y1) / 2, z, b=.008, lit=True)
        with m.at(T(W + .018, 1.98, c), RY(pi / 2)): m.plate('canvas', lancet(1.0, 1.15, 6) - [0, .55], .012, b=.002, keep=True); m.plate('box', lancet(.84, .98, 6) - [0, .47], .006, z=.006, b=.001); m.plate('canvas', lancet(.3, .62, 5) - [0, .38], .006, z=.01, b=.001)
        L.plate('tail', lancet(.09, .2), .02, .82, .72, B0 - .02, b=.004, keep=True); m.plate('steel', lancet(.12, .24), .04, .82, .70, B0 + .005, b=.006); L.box('tail', .07, .035, .02, .9, Y1 - .1, B0 - .035, b=.006, keep=True)
        m.box('iron', .5, .02, .05, .7, .60, B0 + .06, b=0); m.box('rubber', .36, .42, .018, .76, .42, -2.54, b=0, keep=True); m.lathe('steel', [(-.38, 0), (-.37, .16), (-.33, .19), (.33, .19), (.37, .16), (.38, 0)], 16, axis='z', x=.78, y=.66, z=-.62, keep=True); [m.box('iron', .02, .4, .05, .97, .66, z, b=0) for z in (-.85, -.4)]
        sk.seam(m, .76, .5); sk.seam(m, 1.66, .8); handle(m, sk, .92, 1.08) if not m.lo else None; m.box('steel', .16, .035, .5, .98, .47, 1.24, b=.01); mirror(m, .90, 1.42, 1.72, .085) if not m.lo else None
        if not m.lo: sk.line(m, 'chrome', 1.75, 2.85, 1.02, .026, .003, .01)
        m.tube('iron', [(.36, .42, -1.9), (.9, .42, -1.9)], .06, n=8, smooth=False); m.box('iron', .07, .05, 1.1, .5, .56, -1.9, b=.01); m.box('iron', .07, .04, .7, .5, .52, -1.9, b=.01)
    m.lathe('iron', [(-.16, .02), (-.12, .15), (.12, .15), (.16, .02)], 12, x=0, y=.42, z=-1.9); m.box('iron', W * 1.9, .12, .06, 0, .56, B0 + .03, b=.01, keep=True)
    # 뒷문: 말아 올리는 셔터
    if not m.lo:
        for y in np.linspace(Y0 + .16, Y1 - .2, 11): m.box('box', W * 1.74, .12, .02, 0, y, B0 - .012, b=.012, lit=True)
        m.box('steel', .3, .04, .04, 0, Y0 + .1, B0 - .035); wipers(m, 1.36, 1.86); m.tube('steel', [(-.88, .8, .56), (-.95, 1.0, .56), (-.95, 2.35, .56), (-.95, 2.55, .48)], .05, n=10, k=10); m.tube('chrome', [(-.95, 1.2, .56), (-.95, 2.1, .56)], .066, n=12, smooth=False)
        m.tube('chrome', [(0, 1.335, 2.2), (0, 1.30, 2.85), (0, 1.235, 3.1)], .012, n=5, k=6); m.plate('chrome', [(-.06, 0), (.06, 0), (.014, .06), (0, .12), (-.014, .06)], .016, 0, 1.22, 3.06, R=RX(-1.0))
    plate(m, .56, B0 - .012, -1)

def wheel(m, heavy=False):
    """바깥이 +x. 반지름 .34, 크롬 덮개와 가는 흰 테"""
    m.mid = np.array([0., 0, 0]); n = 26
    m.lathe('rubber', [(-.1, .215), (-.108, .25), (-.1, .315), (-.082, .336), (-.03, .34), (-.027, .332), (-.018, .332), (-.015, .34), (.015, .34), (.018, .332), (.027, .332), (.03, .34), (.082, .336), (.1, .315), (.106, .29)], n)
    m.lathe('wall', [(.106, .29), (.1085, .266)], n, keep=True); m.lathe('rubber', [(.1085, .266), (.106, .235), (.09, .222)], n)
    m.lathe('chrome', [(.085, .226), (.1, .216), (.094, .2), (.06, .19), (.06, .226), (.085, .226)], n); m.lathe('black', [(.06, .19), (.05, .15), (.066, .125)], n); m.lathe('chrome', [(.066, .13), (.084, .118), (.094, .08), (.102, .03), (.103, 0)], n, keep=True); m.lathe('under', [(-.06, .22), (-.06, 0)], n)
    m.lathe('disc', [(-.07, .15), (-.05, .15)], 14)
    for i in range(8):
        a = i * pi / 4
        with m.at(RX(a)): m.box('seal', .006, .018, .045, .056, .168, 0, b=0); m.box('chrome', .012, .05, .009, .094, .075, 0, b=.003)
