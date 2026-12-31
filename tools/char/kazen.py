"""카젠(KAZEN): 전기의자에서 살아난 탈옥수. 끊어진 구속복, 풀려 펄럭이는 가죽띠, 등뼈에 박힌 구리 코일과 도자기 애자, 몸에 남은 번개 흉터.
다른 영웅 파일은 함께 고쳐지는 중이라 도구는 이 파일 안에 둔다(애셔의 장화 발만 빌린다)"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from kit import *
import mats, mh, skin
W = .95; BB = {}
rgb = lambda *a: np.array(a, float)
ICE = rgb(.030, .215, .80)                                          # 게임의 0x7fc8ff. 밝게 하면 희게 날아가 한 단계 진하게 쓴다
BONE = rgb(.480, .420, .320); SLATE = rgb(.050, .051, .054); HIDE = rgb(.122, .062, .035); TONE = (.470, .300, .228)

def spec():
    """마르고 날렵한 달리기꾼. 볼이 꺼졌지만 이목구비는 반듯한 청년"""
    lr = mh.lr; s = mh.macro(sex=1, muscle=.54, weight=.22, race=(.40, .60, 0), ideal=1)
    s.update({'torso/torso-vshape-incr': .10, 'torso/measure-shoulder-dist-decr': .25, 'torso/torso-scale-depth-decr': .15, 'torso/measure-waist-circ-decr': .2, 'neck/neck-scale-horiz-decr': .1, 'legs/measure-calf-circ-incr': .1,
              'head/head-oval': .30, 'head/head-scale-horiz-decr': .32, 'head/head-fat-decr': .55, 'head/head-angle-in': .1, 'head/head-back-scale-depth-incr': .2,
              'chin/chin-bones-incr': .25, 'chin/chin-prominent-incr': .20, 'chin/chin-width-decr': .38, 'chin/chin-height-incr': .1,
              'nose/nose-scale-vert-incr': .05, 'nose/nose-scale-horiz-decr': .30, 'nose/nose-width2-decr': .45, 'nose/nose-width1-decr': .30, 'nose/nose-point-width-decr': .35, 'nose/nose-hump-incr': .08, 'nose/nose-nostrils-width-decr': .35,
              'mouth/mouth-angles-down': .04, 'mouth/mouth-scale-horiz-decr': .15, 'mouth/mouth-lowerlip-volume-incr': .1, 'eyebrows/eyebrows-angle-down': .12, 'eyebrows/eyebrows-trans-down': .30, 'eyebrows/eyebrows-trans-forward': .2, 'forehead/forehead-temple-decr': .1})
    for k, w in {'cheek/*-cheek-bones-incr': .35, 'cheek/*-cheek-inner-decr': .40, 'cheek/*-cheek-volume-decr': .40, 'eyes/*-eye-corner2-up': .25, 'eyes/*-eye-height2-decr': .15, 'eyes/*-eye-scale-incr': .30, 'ears/*-ear-wing-decr': .5, 'hands/*-hand-scale-incr': .06}.items(): s.update(lr(k, w))
    return s

# ───────────────────────── 모양 도구 ─────────────────────────
loop = lambda n: np.linspace(0, 1, n)
rod = lambda r, n=6: [(r * cos(a), r * sin(a)) for a in np.linspace(0, 2 * pi, n, endpoint=False)]
flat = lambda w, h: [(-w / 2, 0), (w / 2, 0), (w * .44, h), (-w * .44, h)]
bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
wrap = lambda a: np.mod(a + pi, 2 * pi) - pi
def turn(q, c):
    """겉이 c(점마다의 안쪽 점)에서 먼 쪽을 보게 한다. 게임은 뒷면을 그리지 않는다"""
    if np.sum((q.V - c) * q.N) < 0: q.N = -q.N
    g = np.cross(q.V[q.F[:, 1]] - q.V[q.F[:, 0]], q.V[q.F[:, 2]] - q.V[q.F[:, 0]])
    if np.sum(g * q.N[q.F[:, 0]]) < 0: q.F = q.F[:, ::-1]
    return q
def frame(surf, a, y, o=0.):
    """곡면 위 한 점과 그 자리의 틀(열: 옆, 위, 바깥)"""
    f = lambda a, y, o: surf(np.array(float(a)), np.array(float(y)), np.array(float(o))); e = .01; p = f(a, y, o); n = unit(np.cross(f(a + e, y, o) - f(a - e, y, o), f(a, y + e, o) - f(a, y - e, o))); n = n * np.sign(n @ (f(a, y, o + .01) - p)); x = unit(np.cross([0, 1., 0], n)); return p, np.stack([x, np.cross(n, x), n], 1)
rv = lambda R: np.stack([R[:, 0], R[:, 2], -R[:, 1]], 1)           # frame → revolve 축(위 = 바깥)
def axes(y, out=(0, 0, 1)):
    """y 를 세로축으로 하는 틀. 셋째 열이 out 쪽"""
    y = unit(np.asarray(y, float)); z = np.asarray(out, float); z = unit(z - (z @ y) * y); return np.stack([np.cross(y, z), y, z], 1)
def band(name, S, y, o, prof, mat, W_, mod, n=24, dens=.8, a0=0., a1=None):
    """곡면을 도는 띠. y 는 숫자나 각도 함수"""
    a = np.linspace(0, 2 * pi, n, endpoint=False) if a1 is None else np.linspace(a0, a1, n); h = y(a) if callable(y) else 0 * a + y; p = S(a, h, o); return sweep(name, p, prof, mat, W_, mod, up=S(a, h, o + .02) - p, closed=a1 is None, dens=dens)
def helix(name, O, R, r, h, turns, wire, mat, W_, mod, seg=10, k=5):
    t = np.linspace(0, turns * 2 * pi, int(turns * seg) + 1); u = np.stack([sin(t), 0 * t, cos(t)], -1) @ R.T; return sweep(name, O + u * r + np.outer((t / t[-1] - .5) * h, R[:, 1]), rod(wire, k), mat, W_, mod, up=u, dens=.9)
def taper(name, path, up, prof, sc, mat, W_, mod, dens=1.):
    """굵기가 변하는 가닥. sc: 점마다 배율. 끝을 0 가까이 두면 뾰족하게 닫힌다"""
    path = np.asarray(path, float); up = np.broadcast_to(np.asarray(up, float), path.shape); sc = np.maximum(sc, 2e-3)[:, None]; p = sweep(name, path, prof, mat, W_, mod, up=up, dens=dens); V = p.V.reshape(len(path), -1, 3); p.V = (path[:, None] + (V - path[:, None]) * sc[..., None]).reshape(-1, 3); return p
def share(name, L):
    """같은 모양의 조각들을 부품 하나로. 그림은 나눠 쓴다"""
    r = L[0]; m = len(r.V); return Part(name, np.concatenate([x.V for x in L]), np.concatenate([x.F + i * m for i, x in enumerate(L)]), np.concatenate([r.uv] * len(L)), r.mat, r.W, r.mod, r.dens, None, {k: np.concatenate([x.A[k] for x in L]) for k in r.A}, np.concatenate([x.N for x in L]))
def box(name, items, mat, W_, mod, bev=.16, dens=1.):
    """모서리를 깎은 상자. items: [(뒷면 중심, 틀(옆, 위, 바깥), (너비, 높이, 두께))]"""
    out = []
    for O, R, z in items:
        w, h, d = z[0] / 2, z[1] / 2, z[2]; e = min(z) * bev; o = [(-w, -h), (w, -h), (w, h), (-w, h)]; i = [(x - np.sign(x) * e, y - np.sign(y) * e) for x, y in o]; q = [[(*p, d) for p in i]]
        for k in range(4): a, b_, c, f = o[k], o[(k + 1) % 4], i[k], i[(k + 1) % 4]; q += [[(*a, d - e), (*b_, d - e), (*f, d), (*c, d)], [(*a, 0), (*b_, 0), (*b_, d - e), (*a, d - e)]]
        V, N, uv, x0 = [], [], [], 0.
        for f in q: f = np.array(f); n = unit(np.cross(f[1] - f[0], f[2] - f[0])); u = unit(f[1] - f[0]); t = np.cross(n, u); p = np.stack([(f - f[0]) @ u, (f - f[0]) @ t], -1); p[:, 0] += x0 - p[:, 0].min(); x0 = p[:, 0].max() + .004; V.append(f); N += [n] * 4; uv.append(p)
        F = np.concatenate([[[4 * k, 4 * k + 1, 4 * k + 2], [4 * k, 4 * k + 2, 4 * k + 3]] for k in range(9)]); z_ = np.zeros(36); out.append(Part(name, np.concatenate(V) @ R.T + O, F, np.concatenate(uv), mat, W_, mod, dens, None, dict(d=z_ + .002, u=z_ + .5, v=z_ + .5, su=z_, sv=z_, L=z_ + z[0], H=z_ + z[1]), np.array(N) @ R.T))
    return share(name, out)
def links(name, P, up, k, W_, mod, mat='iron'):
    """각진 쇠사슬: 납작한 단면의 모난 고리를 길 P(점들) 위에 세우고 눕혀 꿴다. 고리 하나 64 삼각형"""
    P = np.asarray(P, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; pitch = .0185 * k; n = int(L[-1] / pitch); at = lambda s: np.stack([np.interp(s, L, P[:, i]) for i in range(3)], -1); out = []
    q = np.array([(-.0052, -.0125), (.0052, -.0125), (.0082, -.0070), (.0082, .0070), (.0052, .0125), (-.0052, .0125), (-.0082, .0070), (-.0082, -.0070)]) * k
    for i in range(n):
        O = at((i + .5) * pitch); D = unit(at((i + .9) * pitch) - at((i + .1) * pitch)); w = np.asarray(up(O) if callable(up) else up, float); U = unit(w - D * (D @ w)); S = np.cross(D, U); f = np.radians(45 if i % 2 else -45); s = S * cos(f) + U * sin(f); nn = np.cross(D, s)
        out.append(sweep(name, O + np.outer(q[:, 0], s) + np.outer(q[:, 1], D), [(-.0019 * k, -.0026 * k), (.0019 * k, -.0026 * k), (.0019 * k, .0026 * k), (-.0019 * k, .0026 * k)], mat, W_, mod, up=np.repeat(nn[None], 8, 0), closed=True, dens=.8))
    return share(name, out)

# ───────────────────────── 몸에서 떼어 낸 옷 ─────────────────────────
def garment(b, name, keep, off, mat, mod, relax=12, half=False, dens=1.):
    """몸 표면을 off(V, 뼈 무게) 만큼 띄운 옷. 가중치가 살과 같아 어떤 자세에서도 살이 뚫지 않는다"""
    o = off(b.V) if callable(off) else np.full(len(b.V), off); p = skin.cut(b, keep, o[:, None], mat, mod, name, half=half, relax=relax, dens=dens); p.V[abs(p.V[:, 0]) < .0015, 0] = 0
    u, i = np.unique(p.src, return_inverse=True); X = np.zeros((len(u), 3)); X[i] = p.V; N = normals(X, i[p.F])
    if half: N[abs(X[:, 0]) < 1e-6, 0] = 0
    p.N = unit(N[i]); return p
def clip(p, f, sub=2, band=.022):
    """f(V) > 0 인 쪽만 남긴다. 경계 둘레를 잘게 나눠 찢긴 선을 살리고, 경계까지의 거리를 d 에 남긴다. (남은 쪽, 떨어진 쪽)"""
    ks = list(p.A); X = np.concatenate([p.V, p.N, p.uv, p.W, *[p.A[k][:, None] for k in ks]], 1); F = p.F
    for _ in range(sub):
        d = f(X[:, :3]); s = (d[F].min(1) < band) & (d[F].max(1) > -band); key = {}; new = []; G = []
        def mid(a, c):
            k = (min(a, c), max(a, c))
            if k not in key: key[k] = len(X) + len(new); new.append((X[a] + X[c]) / 2)
            return key[k]
        for a, c, e in F[s]: x, y, z = mid(a, c), mid(c, e), mid(e, a); G += [(a, x, z), (x, c, y), (z, y, e), (x, y, z)]
        if G: X = np.concatenate([X, np.array(new)]); F = np.concatenate([F[~s], np.array(G)])
    d = f(X[:, :3]); d = np.where(abs(d) < 1e-6, 1e-6, d); key = {}; new = []; keep = [list(t) for t in F[(d[F] > 0).all(1)]]; drop = [list(t) for t in F[(d[F] < 0).all(1)]]
    def cut(a, c):
        k = (min(a, c), max(a, c))
        if k not in key: t = d[a] / (d[a] - d[c]); key[k] = len(X) + len(new); new.append(X[a] * (1 - t) + X[c] * t)
        return key[k]
    for t in F[(d[F] > 0).any(1) & (d[F] < 0).any(1)]:
        for sg, out in ((1, keep), (-1, drop)):
            q = []
            for i in range(3):
                a, c = t[i], t[(i + 1) % 3]
                if d[a] * sg > 0: q.append(a)
                if d[a] * d[c] < 0: q.append(cut(a, c))
            out += [[q[0], q[i], q[i + 1]] for i in range(1, len(q) - 1)]
    if new: X = np.concatenate([X, np.array(new)]); d = np.r_[d, np.zeros(len(new))]
    nb = p.W.shape[1]; r = []
    for G in (keep, drop):
        q = Part(p.name, X[:, :3], np.array(G, int).reshape(-1, 3), X[:, 6:8], p.mat, X[:, 8:8 + nb], p.mod, p.dens, None, {k: X[:, 8 + nb + i] for i, k in enumerate(ks)}, unit(X[:, 3:6])); q.A['d'] = np.minimum(abs(d), .2); q.split = True; r.append(pick(q, q.F) if len(G) else None)
    return r
def lining(p, reach=.024, th=.0028):
    """찢긴 가장자리에서 들여다보이는 안쪽 면. 그림은 겉과 나눠 쓴다"""
    d = p.A['d']; q = Part(p.name + '_in', p.V - p.N * (th * ss(0, .010, d))[:, None], p.F[(d[p.F] < reach).any(1)][:, ::-1], p.uv, p.mat, p.W, p.mod, p.dens, p.name, {k: a.copy() for k, a in p.A.items()}, -p.N); q.split = True; return q
def recut(p, lab):
    """그림 조각을 lab(면 가운데)에 따라 나누고 저마다 가장 꽉 차는 각도로 돌린다. 넓은 옷의 빈자리를 없애 텍셀을 아낀다"""
    from bake import islands
    l = np.asarray(lab(p.V[p.F].mean(1)), int); k, i = np.unique(np.stack([p.F.ravel(), np.repeat(l, 3)], 1), axis=0, return_inverse=True); s = k[:, 0]; q = Part(p.name, p.V[s], i.reshape(-1, 3), p.uv[s], p.mat, p.W[s], p.mod, p.dens, None, {a: z[s] for a, z in p.A.items()}, p.N[s]); q.split = True
    for I in islands(q):
        X = q.uv[I]; t = np.radians(np.arange(0, 90, 3)); Q = [np.stack([X[:, 0] * cos(a) - X[:, 1] * sin(a), X[:, 0] * sin(a) + X[:, 1] * cos(a)], -1) for a in t]; q.uv[I] = min(Q, key=lambda z: np.prod(np.ptp(z, axis=0)))
    return q
def limb(b, V, *pre):
    """가까운 살이 그 뼈들에 얼마나 붙어 있는지"""
    w = b.H['W'][:, [i for i, n in enumerate(b.H['names']) if n.startswith(pre)]].sum(1); return np.array([w[b.T[b.tree.find_nearest(Vector(v))[2]]].mean() for v in V])
local = lambda B, V: (V - B.p) @ B.R
rag = lambda V, a, f=42, seed=3: a * (abs(noise(V, f, seed) * 2 - 1) * 1.3 + .5 * noise(V, f * 3.1, seed + 1) - .55)      # 찢긴 가장자리의 들쭉날쭉함

# ───────────────────────── 그림: 수감 번호와 번개 흉터 ─────────────────────────
def digit(ch, h=256):
    """공판으로 찍은 숫자 한 자(0~1). 폭:높이 = 1:2"""
    w = h // 2; im = Image.new('L', (w, h), 0); D = ImageDraw.Draw(im); s = int(w * .27); g_ = int(w * .11); k = w // 2
    if ch == '0': D.rounded_rectangle((0, 0, w - 1, h - 1), int(w * .36), 255); D.rounded_rectangle((s, s, w - 1 - s, h - 1 - s), int(w * .14), 0); D.rectangle((k - g_ // 2, 0, k + g_ // 2, h), 0)
    if ch == '4': D.polygon([(int(w * .50), 0), (int(w * .80), 0), (int(w * .30), int(h * .56)), (0, int(h * .56))], 255); D.rectangle((0, int(h * .56), w, int(h * .56) + s), 255); D.rectangle((int(w * .56), int(h * .34), int(w * .56) + s, h), 255); D.rectangle((int(w * .56) - g_, int(h * .30), int(w * .56), h), 0)
    if ch == '1': D.rectangle((int(w * .40), 0, int(w * .40) + s, h), 255); D.polygon([(int(w * .06), int(h * .16)), (int(w * .40) - g_, 0), (int(w * .40) - g_, int(h * .17)), (int(w * .06), int(h * .30))], 255)
    if ch == '3': D.rounded_rectangle((-w // 2, 0, w - 1, int(h * .54)), int(w * .34), 255); D.rounded_rectangle((-w // 2, int(h * .46), w - 1, h - 1), int(w * .34), 255); D.rectangle((0, s, w - 1 - s, int(h * .5) - s // 2), 0); D.rectangle((0, int(h * .5) + s // 2, w - 1 - s, h - 1 - s), 0); D.rectangle((0, s, int(w * .12), h - 1 - s), 0); D.rectangle((int(w * .44), int(h * .4), int(w * .44) + g_, int(h * .6)), 0)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(h / 200)), float) / 255
def sample(im, x, y):
    """그림을 0~1 좌표(왼쪽 위가 0)로 읽는다. 밖은 0"""
    h, w = im.shape; X, Y = np.asarray(x) * w - .5, np.asarray(y) * h - .5; ok = (X > 0) & (Y > 0) & (X < w - 1.001) & (Y < h - 1.001); X, Y = np.where(ok, X, 0), np.where(ok, Y, 0); i, j = Y.astype(int), X.astype(int); a, b = Y - i, X - j
    return ok * ((im[i, j] * (1 - b) + im[i, j + 1] * b) * (1 - a) + (im[i + 1, j] * (1 - b) + im[i + 1, j + 1] * b) * a)
def bolts(size, px, roots, seed):
    """나뭇가지처럼 갈라지는 번개 흉터를 미터 좌표에 그린다. roots: [(x, y, 방향, 길이, 굵기)] → (굵은 줄기, 전체)"""
    rng = np.random.default_rng(seed); w, h = (int(s * px) for s in size); T, A = Image.new('L', (w, h), 0), Image.new('L', (w, h), 0); dt, da = ImageDraw.Draw(T), ImageDraw.Draw(A)
    def grow(x, y, an, L, wd, dep):
        s = 0; a = an
        while s < L:
            st = rng.uniform(.0022, .0050) * (1 if dep else 1.3); a = an + rng.normal(0, .42); x2, y2 = x + st * cos(a), y + st * sin(a); k = wd * (1 - .75 * s / L); q = (x * px, h - y * px, x2 * px, h - y2 * px); da.line(q, 255, max(1, int(k * px)))
            if dep == 0: dt.line(q, int(255 * (1 - .6 * s / L)), max(1, int(k * px * 1.1)))
            x, y = x2, y2; s += st; an += rng.normal(0, .06)
            if dep < 3 and rng.random() < (.50, .34, .22)[dep]: grow(x, y, an + rng.choice([-1, 1]) * rng.uniform(.45, 1.0), (L - s) * rng.uniform(.30, .62) + .004, wd * .62, dep + 1)
    for r in roots: grow(*r, 0)
    f = lambda im, s: np.asarray(im.filter(ImageFilter.GaussianBlur(s * px)), float) / 255
    return f(T, .0007), f(A, .0003)

# ───────────────────────── 부품 ─────────────────────────
TAILS = []                                                        # 풀린 가죽띠의 뼈
LOOSE = ('loose',)                                                # 흔들리는 띠는 등에 그늘을 굽지 않는다
# 띠: (붙은 자리 각도, 높이, 부모 뼈, 끝 높이, 끝에서 옆으로 나간 거리, 너비, 끝장식). |x| < .11 이면 뒤로, 아니면 옆으로 흔들린다
STRAPS = [(pi - 1.30, .262, 'chest', -.40, .060, .042, 'buckle'), (pi + 1.32, .240, 'chest', -.22, -.070, .038, 'torn'), (pi - .56, .168, 'chest', -.64, .035, .042, 'tip'), (pi + .60, .150, 'chest', -.47, -.030, .044, 'buckle'),
          (pi - 1.10, .040, 'pelvis', -.33, .050, .034, 'torn'), (pi + .72, .036, 'pelvis', -.70, -.045, .038, 'tip'), (.10, -.045, 'pelvis', -.33, .0, .034, 'torn')]
SPINE = [.088 + .066 * i for i in range(5)]                       # 등 코일의 높이

def build(b):
    from asher import foot
    M, B = b.M, b.B; BB.update(B); P = []; TAILS.clear(); I = np.eye(3); fl = b.H['floor']
    def add(*q): [P.extend(x if isinstance(x, list) else [x]) for x in q if x is not None]
    def pair(*q): [P.extend([y, flip_x(y)]) for x in q for y in (x if isinstance(x, list) else [x])]
    main = np.array(b.names)[b.main]; F, U, G, K, HD, H2, SKD = (M[k] for k in ('farm', 'uarm', 'thigh', 'shin', 'hand', 'head2', 'skull')); o_ = pi / 2
    w = b.H['W']; ha = w[:, [i for i, n in enumerate(b.H['names']) if n[:2] == 'wr' or n[0] == 'f' and n[1].isdigit()]].sum(1); nm = b.H['names']; aw = w[:, [i for i, n in enumerate(nm) if n[:2] in ('sh', 'el', 'wr') or n[0] == 'f' and n[1].isdigit()]].sum(1); lw = w[:, [i for i, n in enumerate(nm) if n[:3] == 'hip' or n[:2] in ('kn', 'an', 'to')]].sum(1)
    foldn = lambda V, a, f=11: a * (fbm(V * [1, 1.7, 1], f, 2, 3) - .5)
    # ═════ 구속복: 몸통과 두 소매가 이어진 한 벌. 왼소매는 팔꿈치 위에서 찢겼고 오른소매는 손목까지 너덜거린다
    def off(V):
        an = np.arctan2(V[:, 0], V[:, 2]); o = np.full(len(V), .0125) + .020 * ss(.05, -.07, V[:, 1]) + foldn(V, .012) + (1 - ss(.3, .6, aw)) * (.0045 * sin(an * 9 + V[:, 1] * 30) * ss(.24, .06, V[:, 1]) + .004 * sin(V[:, 1] * 95 + 3 * sin(an * 2)) * bump(V[:, 1], .10, .08))
        for S in 'LR':
            q = local(B['el' + S], V); m = aw * (np.sign(V[:, 0]) == (1 if S == 'L' else -1)); y = q[:, 1]
            if S == 'R': o += m * (.010 * bump(y, .015, .075) - .0055 * ss(-.045, -.070, y) * ss(-.205, -.180, y) + .55 * .012 * np.exp(-(y / .10) ** 2) * sin(y / .040 * 2 * pi + 1.6 * sin(np.arctan2(q[:, 0], q[:, 2]))))
            s = local(B['sh' + S], V)[:, 1]; o += m * (.0045 * sin(s / .043 * 2 * pi + 2 * V[:, 2] / .05) * ss(-.02, -.08, s) + (.010 if S == 'L' else .003) * ss(-.12, -.20, s) * ss(.05, .09, y))
        return o
    def edgeJ(V):
        a = limb(b, V, 'sh', 'el', 'wr', 'f') > .5; L = V[:, 0] > 0; s = -local(B['shL'], V)[:, 1]; y = local(B['elR'], V)[:, 1]
        d = np.where(a & L, .196 + rag(V, .030) - s, 9.); d = np.where(a & ~L, np.minimum(d, y + .212 + rag(V, .024, 60, 5)), d); fr = V[:, 2] > 0
        neck = np.maximum(np.hypot(V[:, 0] * .96, (V[:, 2] + .002) * np.where(V[:, 2] > 0, .70, 1.)) - .090, .424 + .058 * ss(.01, -.04, V[:, 2]) - ss(.0, .04, V[:, 2]) * (.010 - .50 * np.minimum(abs(V[:, 0] - .008), .055) + rag(V, .010, 70, 12)) - V[:, 1]); return np.where(a, d, np.minimum(V[:, 1] + .075 + rag(V, .022, 36, 8), neck))
    j = garment(b, 'jacket', lambda f: ha[f].mean() < .6 and -.16 < b.V[f][:, 1].mean() < .50 and (aw[f].mean() > .5 or lw[f].mean() < .9), off, 'canvas', 'outfit', 22, dens=1.12); j, _ = clip(j, edgeJ)
    arm = limb(b, j.V, 'sh', 'el', 'wr', 'f'); m = arm[j.F].mean(1) > .5; jb = pick(j, j.F[~m]); ja = pick(j, j.F[m]); jb.A['part'] = np.zeros(len(jb.V)); ja.A['part'] = np.ones(len(ja.V)); ja.name, ja.mod = 'jacketarm', 'arms'; jb = recut(jb, lambda C: (abs(np.arctan2(C[:, 0], C[:, 2])) > pi / 2) * (1 + (C[:, 0] > 0))); ja = recut(ja, lambda C: 2 * (C[:, 0] > 0) + (C[:, 2] < np.where(C[:, 0] > 0, local(B['shL'], C)[:, 2], local(B['shR'], C)[:, 2]) * 0 + B['shL'].p[2] + .06 * ss(.42, .55, abs(C[:, 0])))); add(jb, ja, lining(jb), lining(ja))
    J = Tube(bvh(jb.V, jb.F), I, np.zeros(3), -.055, .44, .34, 110, 180, M['torso'].c, (2, 1.5))                       # 옷 위에 띠와 장치를 얹을 곡면 지도
    # ═════ 바지: 헐렁한 수감복. 왼무릎은 찢겼고 오른무릎은 덧댔다. 군화 목 위에서 부풀어 접힌다
    def offT(V):
        X = np.c_[abs(V[:, 0]), V[:, 1:]]; q = local(B['knL'], X); y = q[:, 1]; cx, cz = np.interp(y, [-.25, -.1, 0], [.0125, .0145, -.002]), np.interp(y, [-.25, -.1, 0], [-.024, -.027, -.007]); r = np.hypot(q[:, 0] - cx, q[:, 2] - cz); a = np.arctan2(q[:, 0] - cx, q[:, 2] - cz)
        tube = np.interp(y, [-.26, -.232, -.212, -.190, -.165, -.12, 0, .10], [.070, .072, .0735, .080, .0825, .0770, .0725, .078]) - r; k = ss(.13, .04, y); base = .0060 + .0135 * ss(-.08, -.22, V[:, 1])
        fold = .0060 * np.exp(-(y / .12) ** 2) * sin(y / .050 * 2 * pi + 1.8 * sin(a) + .6) + .0055 * bump(y, -.170, .055) * sin(y / .030 * 2 * pi + 2.2 * sin(a * 2 + 1)) + .0035 * sin(a * 6 + y * 25) * ss(.30, .20, abs(y + .02)); return np.maximum(base * (1 - k) + np.maximum(tube, .0035) * k + fold * ss(-.212, -.190, y) + foldn(X, .010, 9), .0030)
    t = garment(b, 'pants', lambda f: lw[f].mean() > .05 and fl + .17 < b.V[f][:, 1].mean() < .06, offT, 'wool', 'legs', 12, half=True, dens=.80)
    t, _ = clip(t, lambda V: np.minimum(local(B['knL'], V)[:, 1] + .208 + .004 * sin(V[:, 0] * 90), .035 - V[:, 1]), 1)
    def hole(V): q = local(B['knL'], V); e = np.hypot((q[:, 0] - .006) / .034, (q[:, 1] - .006 - .12 * q[:, 0]) / .026) + .55 * (noise(V, 55, 9) - .5); return np.where(q[:, 2] > 0, (e - 1) * .028, 9.)
    t = recut(t, lambda C: np.arctan2(*(local(B['knL'], C)[:, [0, 2]] + [-.008, .015]).T) % (2 * pi) // pi); tl, bit = clip(t, hole); t2 = flip_x(t); t2.W = skin.flip(t, b).W; t2.name = 'pants_r'; t2.mirror = None; t2.split = True; tl.name = 'pants_l'; add(tl, lining(tl)); add(t2, lining(t2))
    kn = garment(b, 'kneeskin', lambda f: abs(local(B['knL'], b.V[f])[:, 1].mean()) < .07 and b.V[f][:, 0].mean() > 0 and local(B['knL'], b.V[f])[:, 2].mean() > .01, .0, 'flesh', 'legs', 0, half=True, dens=.6); add(kn)
    # ═════ 맨팔과 맨손
    h = garment(b, 'hand', lambda f: ha[f].mean() > .45 and b.V[f][:, 0].mean() > .3, 0., 'flesh', 'arms', 0, half=True, dens=1.2); hr = skin.flip(h, b); add(h, hr)
    fa = garment(b, 'forearm', lambda f: ha[f].mean() <= .45 and aw[f].mean() > .5 and b.V[f][:, 0].mean() > .3, 0., 'flesh', 'arms', 0, half=True, dens=1.35); add(recut(fa, lambda C: C[:, 2] > lerp(.0, .09, ss(-.05, -.22, local(B['elL'], C)[:, 1])))); hr2 = garment(b, 'wristR', lambda f: ha[f].mean() <= .45 and local(B['elR'], b.V[f])[:, 1].mean() < -.17 and b.V[f][:, 0].mean() < -.3, 0., 'flesh', 'arms', 0, dens=.8); add(hr2)
    # ═════ 군화: 발은 애셔의 구두골, 목은 정강이까지. 끈을 엇갈려 묶었다
    ft = foot(b); [setattr(q, 'dens', .85) for q in ft]; pair(ft); FT, Lt = bootmap(ft[0])
    BT = lambda a, y, o=0: K(a, y, .0105 + .0030 * ss(-.36, -.41, y) + .0022 * sin(y * 62 + 1.5 * sin(a)) * ss(-.40, -.34, y) * ss(-.24, -.30, y) + o)
    pair(sheet('shaft', lambda u, v: BT(u * 2 * pi + pi, lerp(-.416, -.192, v)), loop(27), np.r_[np.linspace(0, .94, 9), 1], 'boot', 'body', 'legs', .004, back=False, dens=.85))
    lace = []; La = lambda a, y, o: BT(a, y, o); up1 = lambda f, a, y: f(a, y, .03) - f(a, y, 0)
    for i in range(7):
        for s in (1, -1): a = np.linspace(-.46, .46, 6) * s; y = -.394 + i * .0275 + (a * s + .46) / .92 * .027; p = La(a, y, .0030 + .0022 * (1 - abs(a) / .46) + (s > 0) * .0012); lace.append(sweep('lace', p, [(-.0024, -.001), (.0024, -.001), (.0016, .0020), (-.0016, .0020)], 'cord', 'body', 'legs', up=up1(La, a, y), dens=.8))
    pair(share('lace', lace)); Lf = lambda a, t, o: FT(a, Lt(t), o); lace = []
    for i in range(3): a = np.linspace(-.62, .62, 6); p = Lf(a, .47 + .062 * i + 0 * a, .0026 + 0 * a); lace.append(sweep('laceF', p, [(-.0026, -.001), (.0026, -.001), (.0018, .0020), (-.0018, .0020)], 'cord', 'foot', 'legs', up=up1(Lf, a, .47 + .062 * i + 0 * a), dens=.8))
    pair(share('laceF', lace))
    # ═════ 등의 전극 장치: 등뼈를 따라 애자와 구리 코일이 번갈아 박히고 코일 속이 빛난다
    CH = {'chest': 1}; at = lambda y: {'chest': 1} if y > .19 else {'chest': .45, 'spine': .55} if y > .13 else {'spine': 1}
    pz = np.polyfit(SPINE, [frame(J, pi, y)[0][2] for y in SPINE], 2); bz = lambda y: np.polyval(pz, y); up_ = lambda y: unit(rgb(0, 1, np.polyval(np.polyder(pz), y)))
    ins = [(.0140, -.0105), (.0270, -.0090), (.0300, -.0060), (.0270, -.0030), (.0190, -.0010), (.0190, .0010), (.0270, .0030), (.0300, .0060), (.0270, .0090), (.0140, .0105)]
    for i, y in enumerate(SPINE):
        R = axes(up_(y), (0, 0, -1)); O = rgb(0, y, bz(y)) + R[:, 2] * .0320; w_ = at(y); n = R[:, 2]
        add(panel(f'plate{i}', lambda a, t, o: J(a, t, o), pi - .30, pi + .30, lambda u, y=y: y - .029 + .008 * abs(2 * u - 1), lambda u, y=y: y + .029 - .008 * abs(2 * u - 1), .0030, .0050, .0035, 6, 3, 'iron', w_, 'armor', gap=.010))
        add(helix(f'spcoil{i}', O + R[:, 1] * .0135, R, .0262, .034, 3, .0034, 'copper', w_, 'armor', 16), revolve(f'spcore{i}', [(.0150, -.024), (.0205, -.020), (.0215, .0), (.0205, .020), (.0150, .024)], O + R[:, 1] * .0135, R, 'glow', w_, 'armor', 14, dens=.8))
        add(revolve(f'spins{i}', ins, O - R[:, 1] * .0195, R, 'porcelain', w_, 'armor', 16, dens=1.1))
        for s in (1, -1): add(box(f'clamp{i}{s}', [(O - R[:, 1] * .0195 - n * .038 + R[:, 0] * s * .030, np.stack([R[:, 0], R[:, 1], n], 1), (.0065, .013, .042))], 'iron', w_, 'armor'))
    y = SPINE[-1] + .0385; R = axes(up_(y), (0, 0, -1)); O = rgb(0, y, bz(y)) + R[:, 2] * .0320; add(revolve('spcap', [(.0250, -.0060), (.0262, .0), (.0240, .0050), (.0130, .0070), (.0095, .0150), (.0110, .0190), (.0004, .0230)], O, R, 'copper', CH, 'armor', 16))
    # 어깨뼈 위로 비스듬히 솟은 애자 두 개: 멀리서도 보이는 윤곽
    for s in (1, -1):
        O, _ = frame(J, pi - s * .66, .390, -.006); ax = unit(rgb(s * .46, .84, -.40)); R = axes(ax, (0, 0, -1)); pr = [(.0230, -.008), (.0240, .012), (.0150, .017)]; w_ = {'chest': .75, 'cl' + 'RL'[s > 0]: .25}
        for k in range(4): z = .024 + .033 * k; r = .0375 - .0040 * k; pr += [(.0150, z), (r * .84, z + .0015), (r, z + .006), (r * .94, z + .0105), (.0150, z + .018)]
        add(revolve(f'horn{s}', pr, O, R, 'porcelain', w_, 'armor', 18, dens=.9), revolve(f'horncap{s}', [(.0140, .146), (.0175, .150), (.0175, .163), (.0085, .168), (.0080, .180), (.0135, .187), (.0135, .195), (.0004, .202)], O, R, 'copper', w_, 'armor', 12), revolve(f'hornbase{s}', [(.0330, -.014), (.0340, .005), (.0260, .012), (.0220, .012)], O, R, 'iron', w_, 'armor', 14))
        t = loop(16); c = O + ax * .156; e0 = rgb(s * .010, SPINE[-1] + .050, bz(SPINE[-1]) - .036); q = spline(np.array([c, c + rgb(-s * .030, .012, -.022), c + rgb(-s * .072, -.050, -.034), rgb(s * .046, .432, bz(.40) - .070), rgb(s * .030, .405, bz(.39) - .062), e0]), t); add(sweep(f'wire{s}', q, rod(.0040, 6), 'cable', CH, 'armor', up=rgb(0, 0, -1) + 0 * q, dens=.7))
    # ═════ 가죽띠: 가슴과 배를 가로지르다 끊겼다
    lft = lambda o: .0040 + o; prof = flat(.036, .0050)
    def strap(name, pts, w, end=None, o=.0030, n=26, hang=None, W_='spine3'):
        """몸을 도는 띠. pts (각도, 높이)를 지나고, hang 이 있으면 마지막 점에서 몸을 떠나 아래로 늘어진다"""
        c = spline(np.array([(*q, 0) for q in pts], float), loop(n)); p = J(c[:, 0], c[:, 1], o); u = J(c[:, 0], c[:, 1], o + .02) - p; out = []
        if hang:
            L, sw = hang; m = 9; e = unit(u[-1]); d0 = unit(p[-1] - p[-2]); s = loop(m + 1)[1:, None]; q = p[-1] + d0 * .026 * (1 - (1 - s) ** 2) + rgb(0, -1, 0) * L * s ** 1.35 + e * (.012 * sin(pi * s ** .7) + .010 * s) + rgb(sw, 0, 0) * s ** 2; p = np.r_[p, q]; u = np.r_[u, np.repeat(e[None], m, 0) + rgb(0, .8, 0) * sin(pi * s) * .4]
        out.append(sweep(name, p, flat(w, .0046), 'strap', W_, 'outfit', up=u, dens=.95))
        if end == 'buckle': d = unit(p[-1] - p[-3]); out += strapbuckle(name + 'bk', p[-1] + d * w * .30 + unit(u[-1]) * .003, -d, u[-1], w * 1.02, W_, 'outfit', 'iron', th=.0036)
        return out
    CW = {'chest': 1}
    add(strap('stchA', [(1.90, .262), (1.55, .257), (1.05, .248), (.55, .240), (.20, .232)], .036, 'buckle', hang=(.085, .010), W_=CW), strap('stchB', [(-1.90, .242), (-1.55, .248), (-1.05, .250), (-.62, .254)], .036, None, hang=(.060, -.012), W_=CW))
    add(strap('stblA', [(-2.6, .150), (-1.9, .140), (-1.1, .128), (-.45, .118), (.10, .112), (.42, .116)], .034, None, hang=(.050, .014)), strap('stblB', [(2.6, .150), (1.9, .140), (1.25, .130), (.86, .128)], .034, 'buckle', hang=(.075, .006)))
    a = np.linspace(0, 2 * pi, 44, endpoint=False); y = .036 - .012 * cos(a) + .004 * sin(a * 2); p = J(a, y, .0035); u = J(a, y, .03) - p; add(sweep('stwaist', p, flat(.040, .0050), 'strap', {'pelvis': .8, 'spine': .2}, 'outfit', up=u, closed=True)); add(strapbuckle('bkwaist', p[2] + unit(u[2]) * .005, p[3] - p[1], u[2], .040, {'pelvis': .8, 'spine': .2}, 'outfit', 'iron', th=.0040))
    a = 0 * loop(9) - .02; y = np.linspace(.052, .300, 9); p = J(a, y, .0075 + .004 * sin(loop(9) * pi)); add(sweep('stfront', p, flat(.030, .0042), 'strap', 'spine3', 'outfit', up=J(a, y, .04) - p, dens=.95))
    # ═════ 풀려서 펄럭이는 띠: 등과 허리의 쇠고리에서 늘어진다
    for i, (a, y, par, y1, dx, w_, end) in enumerate(STRAPS):
        O, R = frame(J, a, y, .004); s = np.sign(O[0]) or 1; back = O[2] < 0; W0 = CW if par == 'chest' else {'pelvis': 1}; tab = R @ np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1.]])
        add(box(f'tab{i}', [(O - R[:, 2] * .006 + R[:, 1] * .012, R, (w_ * 1.25, .052, .0115))], 'hide', W0, 'outfit', .10)); q0 = O + R[:, 2] * .0085 - R[:, 1] * .016
        ra = np.array([(-.62, .20), (.62, .20), (.62, -.12), (.34, -.40), (-.34, -.40), (-.62, -.12)]) * w_; add(sweep(f'dring{i}', q0 + np.outer(ra[:, 0], R[:, 0]) + np.outer(ra[:, 1], R[:, 1]), rod(.0030, 5), 'iron', W0, 'outfit', up=np.repeat(R[:, 2][None], 6, 0), closed=True))
        st = q0 - R[:, 1] * w_ * .30; L = st[1] - y1; n = 24; t = loop(n); v = t ** 1.0; out = unit(R[:, 2] * [1, 0, 1]); sg = -1 if back else 1
        z_hip = (-.150 if back else .158); d = st[1] - (st[1] - y1) * v; zz = st[2] + sg * (.010 * ss(0, .06, t)) + (np.where(back, np.minimum(z_hip - st[2], 0), np.maximum(z_hip - st[2], 0))) * ss(0, .45, t) + sg * (.045 * t ** 1.5 + .014 * sin(t * 9 + i * 1.7) * ss(.05, .3, t)); xx = st[0] + dx * t ** 1.2 + .012 * sin(t * 7.5 + i * 2.1) * ss(.05, .35, t)
        p = np.stack([xx, d, zz], -1); tw = (.55 * sin(t * 5 + i * 1.3) + .35 * sin(t * 11 + i)) * ss(.08, .4, t); f0 = lerp(np.arctan2(out[0], out[2]), pi * back, ss(0, .3, t)) if back and s > 0 else lerp(np.arctan2(out[0], out[2]), -pi * back, ss(0, .3, t)); u = np.stack([sin(f0 + tw), 0 * t, cos(f0 + tw)], -1)
        TAILS.append((f't{i}', par, p[0].copy(), p[-1].copy())); TW = f'tail:t{i}'; k = np.ones(n)
        if end == 'tip': k[-2:] = (.86, .42)
        if end == 'torn': k[-3:] = (.97, .80, .30)
        q = sweep(f'loose{i}', p, flat(w_, .0052), 'strap', TW, 'outfit', up=u, dens=1.); X = q.V.reshape(n, -1, 3); q.V = (p[:, None] + (X - p[:, None]) * k[:, None, None]).reshape(-1, 3); add(q)
        dd = unit(p[-1] - p[-3]); uu = u[-1]
        if end == 'buckle': add(strapbuckle(f'loosebk{i}', p[-1] + dd * w_ * .30 + unit(uu) * .003, -dd, uu, w_ * 1.06, TW, 'outfit', 'iron', th=.0044))
        if end == 'tip': R_ = np.stack([unit(np.cross(-dd, unit(uu - (uu @ dd) * dd))), -dd, unit(uu - (uu @ dd) * dd)], 1); add(box(f'loosetip{i}', [(p[-2] - R_[:, 2] * .0022, R_, (w_ * 1.04, .036, .0096))], 'iron', TW, 'outfit', .12))
    # ═════ 깃: 목에서 벌어진 천 깃과 풀린 목띠. 1인칭에서는 머리와 함께 숨으므로 목 자리를 어두운 마개로 막는다
    NK = Tube(b.sub('neck', 'head', 'chest', 'cl', thr=.5), I, np.zeros(3), .40, .56, .16, 34, 72, lambda y: (0 * y, 0 * y + .012), (3, 2))
    MT = M['mantle']
    def collar(u, v):
        a = lerp(.44, 2 * pi - .44, u); bk = .5 - .5 * cos(a); lo = MT(-a, lerp(.375, .325, bk) + .050, .0130 - .004 * bk); e = np.minimum(u, 1 - u); h = lerp(.036, .070, bk ** 1.1) * (.72 + .28 * ss(0, .06, e)); r = np.stack([sin(a) * .094, 0 * a, -.004 + cos(a) * .092], -1); up = r + np.stack([sin(a), 0 * a, cos(a)], -1) * (.014 * (1 - .4 * bk))[..., None]; up[..., 1] = lo[..., 1] + h
        k = ss(0, .8, v)[..., None]; p = lo * (1 - k) + up * k; p[..., 1] = lerp(lo[..., 1], up[..., 1], v); return p + np.stack([sin(a), 0 * a, cos(a)], -1) * ((.0045 * sin(a * 7 + 3 * v) + .0025 * sin(a * 15)) * v + .012 * v ** 3 * (1 - bk))[..., None]
    add(sheet('collar', collar, loop(33), np.r_[0, .2, .4, .6, .8, .95, 1], 'canvas', {'chest': .75, 'neck': .25}, 'hood', .0045, back=True, hem=(1, 1, 0, 1), dens=1.))
    a = np.linspace(.70, 2 * pi - .50, 34); k = (a - .44) / (2 * pi - .88); p = collar(k, 0 * a + .50); u = np.stack([sin(a), 0 * a + .05, cos(a)], -1); p = p + u * .0035; add(sweep('collarstrap', p, flat(.022, .0042), 'strap', {'chest': .7, 'neck': .3}, 'hood', up=u)); add(strapbuckle('bkcollar', p[0] + unit(u[0]) * .004, p[0] - p[1], u[0], .022, {'chest': .7, 'neck': .3}, 'hood', 'iron', th=.0032))
    lid = lambda a, v: lerp(np.array([0, .425, .0]), np.stack([sin(a) * .098, .402 + .022 * (.5 - .5 * cos(a)), -.004 + cos(a) * (.078 + .010 * cos(a))], -1), v[..., None]); add(turn(sheet('necklid', lambda u, v: lid(u * 2 * pi, v), loop(25), [.004, .5, 1], 'liner', {'chest': .8, 'neck': .2}, 'outfit', back=False, hem=(0, 0, 0, 0), dens=.4)[0], rgb(0, .30, .01)))
    # ═════ 팔뚝: 가죽 토시에 감긴 구리 코일(줄이 나오는 곳), 도자기 받침, 끊어진 족쇄
    EL = {'elL': 1}; pair(sheet('bracer', lambda u, v: F(u * 2 * pi + o_ + pi, lerp(-.188, -.058, v), .0100 + .0012 * sin(v * 40)), loop(21), loop(6), 'hide', EL, 'arms', .004, back=True, hem=(0, 0, 1, 1), dens=.8))
    t = np.linspace(0, 7, 7 * 16 + 1); a = o_ + t * 2 * pi; y = lerp(-.164, -.080, t / 7); ce = np.mean([F(0 * y + q, y, 0) for q in np.arange(12) * pi / 6], 0); R_ = B['elL'].R; p = np.outer(sin(a), R_[:, 0]) + np.outer(cos(a), R_[:, 2]); assert ((F(a, y, .0160) - ce) * p).sum(1).min() > 0; p = ce + p * np.mean([np.linalg.norm(F(a + q, y, .0160) - ce, axis=-1) for q in np.linspace(-1.2, 1.2, 9)], 0)[:, None]; pair(sweep('fcoil', p, rod(.0038, 5), 'copper', EL, 'arms', up=F(a, y, .04) - p, dens=.9))
    pair(sheet('fglow', lambda u, v: F(u * 2 * pi + o_ + pi, lerp(-.164, -.080, v), .0122), loop(21), loop(5), 'arcglow', EL, 'arms', .003, back=False, hem=(0, 0, 0, 0), dens=.7))
    for k, yy in enumerate((-.177, -.068)): pair(band(f'fend{k}', F, yy, .0135, [(-.0055, 0), (.0055, 0), (.0055, .0080), (.0025, .0105), (-.0025, .0105), (-.0055, .0080)], 'porcelain', EL, 'arms', 20))
    O, R = frame(F, o_ - .1, -.177, .022); pair(revolve('fterm', [(.0085, -.004), (.0085, .004), (.0055, .0055), (.0045, .0110), (.0062, .0125), (.0050, .0165), (.0004, .0180)], O, rv(R), 'copper', EL, 'arms', 10))
    sh = [(-.0125, 0), (.0125, 0), (.0125, .0048), (.0095, .0066), (-.0095, .0066), (-.0125, .0048)]
    pair(band('cuff', F, -.232, .0085, sh, 'iron', {'elL': .75, 'wrL': .25}, 'arms', 20)); O, R = frame(F, o_ + 1.3, -.232, .0130); pair(box('cufflock', [(O, R, (.020, .031, .0100))], 'iron', EL, 'arms')); a = o_ + 1.3 + np.r_[np.linspace(.35, 5.2, 24), 5.55, 5.85, 6.05]; y = np.r_[np.linspace(-.207, -.200, 24), -.216, -.240, -.268]; h = np.r_[np.full(24, .0085), .0170, .0215, .0190]      # 끊긴 사슬은 손목에 감겨 있어 어떤 자세에서도 뻣뻣하게 뜨지 않는다
    ce = np.mean([F(np.array(q), np.array(-.205), np.array(0.)) for q in np.arange(12) * pi / 6], 0); pair(links('wchain', F(a, y, h), lambda O: O - ce, 1.25, {'elL': .75, 'wrL': .25}, 'arms'))
    # 붕대: 오른손바닥
    hb = sheet('bandage', lambda u, v: HD(u * 2 * pi, lerp(-.066, -.014, v) + .004 * sin(u * 2 * pi + 1), .0026 + .0008 * sin(v * 25 + 2 * sin(u * 2 * pi))), loop(23), loop(5), 'gauze', {'wrL': 1}, 'arms', .002, back=False, hem=(0, 0, 1, 1), dens=.9)[0]; hb = flip_x(hb); hb.mirror = None; hb.name = 'bandage'; add(hb)
    # ═════ 발목 족쇄
    KL = {'knL': 1}; pair(band('shackle', BT, -.330, .0050, [(x * 1.35, z * 1.25) for x, z in sh], 'iron', KL, 'legs', 24)); O, R = frame(BT, 1.9, -.330, .0110); pair(box('shlock', [(O, R, (.026, .040, .0130))], 'iron', KL, 'legs')); O = O + R[:, 2] * .010 - R[:, 1] * .018; pair(links('achain', [O, O + rgb(.010, -.045, -.004), O + rgb(.014, -.118, -.012)], R[:, 2], 1.45, KL, 'legs'))
    head_(b, add, H2, SKD, B)
    for i in range(5): z = B[f'f{i}cL']; X = b.V[b.main == b.ix[f'f{i}cL']]; NAIL[i] = -((X - z.p) @ z.R)[:, 1].min()
    for q in P: assert abs(q.V).max() < .995, q.name
    c = {}
    for q in P: n = q.name.rstrip('0123456789-').replace('_R', '').replace('_r', ''); c[n] = c.get(n, 0) + len(q.F)
    print('  부품', sum(c.values()), ' '.join(f'{k}:{v}' for k, v in sorted(c.items(), key=lambda x: -x[1])[:26])); b.worn = P; return P
def under(b): return []

BANDY = lambda a: .694 + .008 * cos(a)                            # 전극 띠의 높이
def scalp(b):
    """두피 위의 점: 방향 d 와 띄우는 높이 o"""
    D = b.M['skull']; return lambda d, o=0.: D(-np.arctan2(d[..., 0], d[..., 2]), np.arccos(clamp(unit(d)[..., 1], -1, 1)), o)
def flow(r):
    """머리가 눕는 방향: 뒤통수 가마에서 앞으로, 이마에서는 오른쪽으로 쏠린다"""
    f = rgb(-.30 * ss(-.2, .8, r[2]), -.25, 1.) if r[2] > -.45 else rgb(0, -1., -.2); return unit(f - (f @ r) * r)
def head_(b, add, H2, SKD, B):
    HW = {'head': 1}; SK = scalp(b); rng = np.random.default_rng(21)
    # 낡은 쇠 전극 띠, 이마의 구리 전극, 끊긴 전선
    add(band('eband', H2, BANDY, .0070, [(-.0125, 0), (.0125, 0), (.0125, .0022), (.0105, .0036), (-.0105, .0036), (-.0125, .0022)], 'iron', HW, 'hood', 44, dens=1.3))
    O, R = frame(H2, .36, BANDY(.36), .0095); PAD = O; add(revolve('epad', [(.0190, -.004), (.0195, .0020), (.0175, .0040), (.0130, .0040), (.0118, .0026), (.0100, .0026), (.0090, .0062), (.0055, .0078), (.0004, .0082)], O, rv(R), 'copper', HW, 'hood', 20, dens=1.6), revolve('eglow', [(.0128, .0040), (.0112, .0050), (.0098, .0040)], O, rv(R), 'glow', HW, 'hood', 18, dens=1.4))
    for k, a in enumerate((1.25, -1.35, pi)):
        O, R = frame(H2, a, BANDY(a), .0095); add(box(f'elug{k}', [(O, R, (.017, .030, .0062))], 'iron', HW, 'hood', dens=1.3), revolve(f'escrew{k}', [(.0052, 0), (.0052, .0030), (.0036, .0046), (.0004, .0048)], O + R[:, 2] * .006, rv(R), 'copper', HW, 'hood', 8))
    def wire(name, pts, r=.0026, n=16):
        q = spline(np.asarray(pts, float), loop(n)); add(sweep(name, q, rod(r, 6), 'cable', HW, 'hood', up=q - rgb(0, .62, .02) + rgb(1e-3, 0, 0), dens=.9)); d = unit(q[-1] - q[-2])
        for j in range(4): e = unit(d + rng.normal(0, .35, 3)); s = loop(4); add(sweep(name + f's{j}', q[-1] - d * .002 + np.outer(s * .011, d) + np.outer(s ** 2 * .008, e), rod(.0006, 3), 'copper', HW, 'hood', up=np.cross(d, [.3, .5, .8]) + 0 * q[:4], dens=.7))
    e = lambda a, y, o: H2(np.array(float(a)), np.array(float(y)), np.array(float(o)))
    wire('ewireA', [e(.40, .700, .016), e(.58, .716, .021), e(.88, .713, .019), e(1.15, .700, .018), e(1.20, .676, .017), e(1.12, .645, .016), e(1.16, .618, .016)])
    wire('ewireB', [e(-1.35, .699, .017), e(-1.50, .720, .020), e(-1.75, .702, .024), e(-1.80, .672, .026), e(-1.74, .642, .026)], .0024, 13)
    z = lambda y, o: rgb(0, y, H2(np.array(pi), np.array(float(y)), np.array(0.))[2] - o); wire('ewireC', [z(.688, .017), z(.690, .040), z(.655, .052) + [.006, 0, 0], z(.605, .058) + [.016, 0, 0], z(.560, .072) + [.012, 0, 0]], .0042, 14)
    # 젖어서 뭉친 짧은 머리: 바탕 한 겹과 뾰족한 가닥들. 띠 아래는 바짝 민 자국(그림)
    def shell(u, v):
        a = u * 2 * pi; t = lerp(1.17, .004, v); d = np.stack([sin(a) * sin(t), cos(t), cos(a) * sin(t)], -1); return SK(d, .0015 + .0085 * ss(0, .35, v) + .0040 * (noise(d * [1.6, 1, .8], 9, 4) - .5) * ss(0, .3, v))
    add(turn(sheet('hairshell', shell, loop(41), np.linspace(0, 1, 11), 'wethair', HW, 'hood', back=False, hem=(0, 0, 0, 0), dens=.7)[0], rgb(0, .66, .03)))
    prof = np.array([(-1, 0), (-.45, .9), (.35, 1), (1, 0), (0, -.3)]); L = []; roots = []; KN = [0, .2, .6, .85, 1]
    def lock(P_, U_, w, h, s): return taper('lock', P_, U_, prof * [w, h], np.interp(s, KN, [.8, 1, 1, .80, .04]), 'wethair', HW, 'hood', .8)
    for i in range(1500):                                             # 뒤에서부터 앞으로 겹쳐 눕는다. 끝은 앞 가닥의 뿌리를 덮는다
        a, t = rng.uniform(-pi, pi), np.arccos(rng.uniform(np.cos(1.10), 1)); r = rgb(sin(a) * sin(t), cos(t), cos(a) * sin(t))
        if any(np.linalg.norm(r - q) < (.072 if abs(r[2] + .42) < .20 and r[1] > .5 else .092) for q in roots): continue
        roots.append(r); f = flow(r); sd = np.cross(r, f); g_ = rng.normal(0, .11) + .45 * (noise(r[None], 3.1, 6)[0] - .5); d1 = f * cos(g_) + sd * sin(g_); s = loop(6); ln = rng.uniform(.066, .098) * (.55 if r[2] < -.35 else 1.); q = unit(r[None] + d1[None] * (s * ln / .105)[:, None] + sd[None] * (rng.normal(0, .10) * s ** 2)[:, None]); o = .0085 + (.0025 + .0050 * rng.random()) * ss(0, .3, s)      # 바탕(약 1cm) 위로 뿌리부터 드러난다 
        o = o + rng.uniform(-.004, .002) * s ** 3
        q[:, 1] = np.maximum(q[:, 1], .34); p = SK(q, o)
        if np.linalg.norm(p - PAD, axis=1).min() < .026: continue                     # 이마 전극은 가리지 않는다
        L.append(lock(p, SK(q, o + .02) - p, rng.uniform(.0040, .0064), rng.uniform(.0016, .0025), s))
    for a, y0, a1, y1, w in ((.10, .728, -.06, .680, .0050), (-.02, .730, -.22, .664, .0062), (-.14, .730, -.36, .672, .0050), (-.24, .729, -.47, .655, .0066), (-.36, .727, -.62, .666, .0052), (-.48, .725, -.74, .652, .0060), (-.62, .722, -.88, .664, .0050), (.95, .722, .86, .684, .0045)):
        s = loop(6); aa = lerp(a, a1, s ** .8); yy = lerp(y0, y1, s); o = .010 + .008 * sin(pi * s ** .8) + .0010 * s; p = H2(aa, yy, o); L.append(lock(p, H2(aa, yy, o + .02) - p, w, .0032, s))
    add(share('locks', L))

def face(b):
    p = skin.cut(b, lambda f: b.V[f][:, 1].mean() > .392 and abs(b.V[f][:, 0]).mean() < .13, 0, 'skin', 'head', 'head', half=False); return [p] + skin.eyes(b)
def hair(b):
    """젖은 가닥 끝의 잔머리"""
    SK = scalp(b); rng = np.random.default_rng(8); out = []
    for i in range(110):
        a, t = rng.uniform(-pi, pi), np.arccos(rng.uniform(np.cos(1.08), 1)); r = rgb(sin(a) * sin(t), cos(t), cos(a) * sin(t)); f = flow(r); g_ = rng.normal(0, .4); s = np.cross(r, f); d = unit(f * cos(g_) + s * sin(g_)); front = r[2] > .55 and r[1] < .75
        out.append((SK(r, .008), unit(d + r * .35), unit(d + (rgb(0, -.55, 0) if front else r * -.15)), rng.uniform(.030, .048), rng.uniform(.010, .017), np.cross(d, r), int(rng.integers(4)), 4))
    return out

# ───────────────────────── 재질 ─────────────────────────
HAIR = (.0085, .0085, .0105); IRIS = (.045, .085, .120); EMIT = {'outfit': .95, 'skin': 2.0}
HALF = ('orm',)      # 거칠기 그림은 반 크기로도 차이가 안 보인다
SKIN = dict(tone=TONE, scar=0., beard=.45, brow=0., strands=1., ring=1.25, lips=(.330, .150, .140))
MATS = ('canvas', 'wool', 'strap', 'hide', 'iron', 'copper', 'porcelain', 'glow', 'arcglow', 'cable', 'cord', 'gauze', 'liner', 'flesh', 'boot', 'wethair')
FACE_SCAR = lambda: bolts((.30, .32), 5200, [(.112, .030, 1.95, .120, .0028), (.088, .120, 1.75, .085, .0023), (.095, .125, 2.55, .060, .0020), (.100, .110, 1.10, .110, .0020), (.140, .040, 1.60, .10, .0018), (.080, .040, 1.9, .07, .0017), (.084, .150, 2.0, .080, .0017)], 14)      # (둘레 a*.075, y-.40)
ARM_SCAR = lambda: bolts((.24, .52), 4200, [(.06, .30, 1.45, .17, .0026), (.13, .31, 1.75, .15, .0022), (.19, .30, 1.60, .13, .0020), (.05, .20, -1.45, .14, .0024), (.11, .20, -1.70, .16, .0024), (.18, .20, -1.50, .13, .0019)], 5)
_im = {}
def art(k, f):
    if k not in _im: _im[k] = f()
    return _im[k]
def scarred(q, trunk, fine, tone, glow=1.):
    """번개 흉터: 도드라진 분홍빛 살, 굵은 줄기 속만 옅게 빛난다"""
    T = np.asarray(tone); q['col'] = mats.mix(q['col'], T * rgb(.70, .36, .40), clamp(fine * .80)); q['col'] = mats.mix(q['col'], T * rgb(.95, 1.25, 1.55), clamp(trunk * .8)); q['h'] = q['h'] + .00045 * fine - .0002 * trunk; q['rough'] = q['rough'] - .10 * fine; e = ICE * (trunk ** 1.3 * .75 * glow)[..., None]; q['emi'] = q.get('emi', 0) + e; return q
def _skin(c, b, *a, **k):
    P = c['P']; x = abs(P[..., 0]); my = .6585 + .0045 * ss(.012, .036, x) - .0070 * ss(.036, .060, x); Q = P.copy(); Q[..., 1] += .0012 * (abs(P[..., 1] - my) < .0006) * (x < .07) * (P[..., 2] > .07)      # brow=0 이어도 공용 피부가 눈썹 한가운데에 점선을 남긴다. 그 줄만 비켜 칠한다
    q = _skin0(dict(c, P=Q), b, *a, **k); m = mats; x = abs(P[..., 0]); f = noise(P, 260, 11); X = P.copy(); X[..., 0] = x
    an = np.arctan2(P[..., 0], P[..., 2] - .035); u, v = an * .075, P[..., 1] - .40; t, g_ = art('face', FACE_SCAR); s = lambda im: sample(im, u / .30, 1 - v / .32) * ss(.45, .62, an)
    mid = .6545 + .0050 * ss(.012, .046, x) - .0030 * ss(.046, .062, x); dy = P[..., 1] - mid; wd = .0056 * ss(.004, .018, x) * lerp(1, .40, ss(.034, .062, x)) + 2e-4; fr_ = ss(.0070, .0170, x) * ss(.0650, .0540, x) * (P[..., 2] > .07)
    st = noise(np.stack([(x - dy * lerp(.35, 2.4, ss(.012, .045, x))) * 520, dy * 60, 0 * x], -1), 1, 7); bw = ss(1.15, .30, abs(dy) / (wd * (.88 + .28 * st))) * fr_ * (.64 + .36 * ss(.25, .60, st)); q['col'] = m.mix(q['col'], rgb(*HAIR) * 1.5, clamp(bw * .88)); q['h'] = q['h'] + .00018 * bw
    hollow = np.exp(-(((X - [.052, .578, .105]) / [.016, .024, .05]) ** 2).sum(-1)); q['col'] = q['col'] * (1 - .20 * hollow)[..., None]                                          # 꺼진 볼
    d = ss(.52, .78, fbm(P, 22, 4, 31)) * .28; q['col'] = m.mix(q['col'], q['col'] * rgb(.55, .50, .46), d); q['rough'] = q['rough'] - .06 * ss(.4, .7, fbm(P, 60, 2, 5))              # 때와 빗물
    return scarred(q, s(t), s(g_), TONE)
_skin0, mats.skin = mats.skin, _skin

def flesh(c, m):
    P, ao = c['P'], c['ao']; T = np.asarray(TONE); X = P.copy(); X[..., 0] = abs(X[..., 0]); n1 = m.fbm(P, 30, 4, 1); n2 = m.fbm(P, 300, 3, 4); vein = ss(.90, .99, 1 - abs(m.fbm(P * [1, 1, 1], 17, 3, 6) * 2 - 1)); col = T * (.84 + .28 * n1)[..., None]; h = .0003 * (n1 - .5) + .00010 * (n2 - .5) + .0004 * vein; r = .52 + .12 * (n2 - .5)
    col = m.mix(col, T * rgb(.72, .80, .98), vein * .30); wr = ss(.72, .95, 1 - abs(m.noise(P, 420, 2) * 2 - 1)); col = col * (1 - .10 * wr)[..., None]
    for i in range(5):                                                                                 # 마디 주름과 손톱
        for k in 'abc':
            z = BB[f'f{i}{k}L']; q = (X - z.p) @ z.R; j = np.exp(-(np.linalg.norm(q, axis=-1) / .011) ** 4); col = m.mix(col, T * rgb(1.0, .62, .60), clamp(j * .45 * (q[..., 0] > 0))); h = h - .0004 * j * (sin(q[..., 1] / .0030 * 2 * pi) > .3) * (q[..., 0] > 0)
            if k == 'c': tip = NAIL[i]; nl = np.sqrt(((q[..., 1] + tip * .66) / (tip * .30)) ** 2 + (q[..., 2] / .0046) ** 2); on_ = (q[..., 0] > .001) & (np.linalg.norm(q, axis=-1) < .035); nk = ss(1.05, .85, nl) * on_; col = m.mix(col, T * rgb(1.18, 1.02, 1.0), nk * .7); r = r - .22 * nk; h = h + .0003 * nk; col = m.mix(col, T * .25, clamp(m.g(nl, 1.08, .10) * on_ * .7))
    dirt = ss(.45, .75, m.fbm(P, 26, 4, 9)) * .45 + clamp((.62 - ao) * 1.2); col = m.mix(col, T * rgb(.26, .22, .20), clamp(dirt * .8)); col = col * (.55 + .45 * ss(.1, .85, ao))[..., None]; return dict(col=col, rough=r + .15 * dirt, metal=0 * n1, h=h)
NAIL = {}
def armscar(P, m):
    """맨팔 흉터: 어깨에서 손끝까지 편 좌표(둘레, 길이)"""
    a = P[..., 0] > 0; u = BB['shL']; f = BB['elL']; q, r = (P - u.p) @ u.R, (P - f.p) @ f.R; s = np.where(r[..., 1] < 0, .29 - r[..., 1], -q[..., 1]); th = np.where(r[..., 1] < 0, np.arctan2(r[..., 0], r[..., 2]), np.arctan2(q[..., 0], q[..., 2])); x = np.mod(th + 1.2, 2 * pi) * .036; t, g_ = art('arm', ARM_SCAR); f_ = lambda im: sample(im, x / .24, clamp((s - .12) / .52, 0, 1)) * a; return f_(t), f_(g_)

def weave_(c, m, tint, f=.0034, amp=.00026):
    """굵은 면: 능직 결, 구김, 땀과 물자국"""
    P, N, ao = c['P'], c['N'], c['ao']; n1 = m.fbm(P, 13, 4, 2); n2 = m.fbm(P, 80, 3, 6); n3 = m.fbm(P, 420, 2, 9); s = np.where(abs(N[..., 0]) > .7, P[..., 2], P[..., 0]); w = .5 + .5 * sin((s + P[..., 1]) * 2 * pi / f + 1.5 * n2) * (.7 + .3 * sin((s - P[..., 1]) * 2 * pi / (f * .55)))
    cr = ss(.62, .92, 1 - abs(m.fbm(P * [1, .62, 1], 19, 3, 12) * 2 - 1)); col = np.asarray(tint) * (.74 + .42 * n1 + .16 * (w - .5) + .20 * (n3 - .5) + .12 * cr)[..., None]
    return dict(col=col, rough=.90 - .05 * cr + .05 * (n3 - .5), metal=0 * n1, h=amp * w + .0024 * (m.fbm(P * [1, .55, 1], 17, 3, 3) - .5) + .0009 * cr + .0002 * (n3 - .5)), n1, n2, cr
def material(mt, c, m):
    P, d, ao = c['P'], c['d'], c['ao']; sh = (.42 + .58 * ss(.12, .88, ao))[..., None]; n = m.fbm(P, 40, 4, 14)
    if mt == 'canvas':
        q, n1, n2, cr = weave_(c, m, BONE); st = ss(.50, .78, m.fbm(P * [1, .45, 1], 9, 4, 41)); q['col'] = m.mix(q['col'], BONE * rgb(.52, .44, .34), st * .55); w2 = ss(.46, .60, m.fbm(P, 7, 4, 44)); q['col'] = m.mix(q['col'], BONE * rgb(.60, .47, .33), w2 * .45); q['h'] = q['h'] + .0050 * (m.fbm(P * [1, .5, 1], 10, 3, 77) - .5) + .0022 * ss(.70, .97, 1 - abs(m.fbm(P * [.8, .5, .8], 9, 3, 78) * 2 - 1))
        q['col'] = m.mix(q['col'], rgb(.075, .062, .050), clamp(ss(.10, -.09, P[..., 1]) * (.20 + .55 * n1) + (1 - ss(.0, .75, ao)) * .55)); f = ss(.012, 0, d + (n2 - .5) * .012); q['col'] = m.mix(q['col'], rgb(.060, .046, .034), f * .80); q['col'] = q['col'] * sh; return q
    if mt == 'gauze':
        q, n1, n2, cr = weave_(c, m, BONE * 1.05, .0022, .0003); y = np.mod(c['v'] * 4.4 + c['u'] * .8, 1); e = m.g(y, .02, .05); q['h'] += .0009 * ss(0, .12, y); q['col'] = m.mix(q['col'], rgb(.07, .05, .04), clamp(e * .6 + ss(.45, .7, n1) * .45)); q['col'] *= sh; return q
    if mt == 'wool':
        q, n1, n2, cr = weave_(c, m, SLATE, .0040, .0003); X = P.copy(); X[..., 0] = abs(X[..., 0]); low = ss(-.35, -.70, P[..., 1]); f = ss(.010, 0, d + (n2 - .5) * .010); q['col'] = m.mix(q['col'], SLATE * 2.4 + .015, clamp(f * .55 + cr * .16)); q['col'] = m.mix(q['col'], rgb(.085, .070, .054), clamp(low * (.15 + .6 * n1))); q['col'] *= sh; return q
    if mt == 'strap': q = m.strap(c); k = 2.3; q['col'] = q['col'] * rgb(k, k * .98, k * .95) + rgb(.010, .005, .003); q['rough'] = q['rough'] + .04; return q
    if mt == 'hide': return m.leather(c, tuple(HIDE * .62), .52)
    if mt == 'boot': return m.leather(c, (.030, .025, .022), .44)
    if mt == 'iron':
        q = m.steel(c, .13, .42, (1, .95, .88), border=False); r = ss(.42, .74, m.fbm(P, 60, 4, 21)); q['col'] = m.mix(q['col'], rgb(.120, .046, .018) * (.6 + .8 * n)[..., None], r * .75); q['metal'] = q['metal'] * (1 - .75 * r); q['rough'] = clamp(q['rough'] + .28 * r, .05, 1); q['h'] = q['h'] + .0004 * r * m.fbm(P, 300, 2, 3); return q
    if mt == 'copper':
        k = ss(.45, .75, m.fbm(P, 90, 3, 7)); v = clamp(ss(.80, .35, ao) * .75 + ss(.60, .80, m.fbm(P, 55, 4, 19)) * .55); col = m.mix(rgb(.56, .265, .140) + 0 * P, rgb(.17, .075, .040), k * .8); col = m.mix(col, rgb(.105, .245, .195) * (.6 + .7 * n)[..., None], v * .70); return dict(col=col, rough=.30 + .20 * k + .35 * v, metal=1 - .85 * v, h=.0002 * k)
    if mt == 'porcelain':
        cr = ss(.90, .985, 1 - abs(m.fbm(P, 70, 3, 5) * 2 - 1)); g_ = clamp((.74 - ao) * 1.5) + .45 * ss(.55, .8, n); col = rgb(.66, .635, .575) * (.86 + .22 * n)[..., None]; col = m.mix(col, rgb(.15, .10, .065), clamp(cr * .55 + g_ * .75)); return dict(col=col, rough=.16 + .45 * clamp(g_) + .2 * cr, metal=0 * n, h=-.0001 * cr)
    if mt == 'glow':
        a_ = c['u'] * 2 * pi; w_ = np.mod(a_ * 3 + 5.0 * m.fbm(P * [1, .5, 1], 55, 3, 3) * 2 + pi, 2 * pi) - pi; f = ss(.62, .10, abs(w_)); k = .45 + .55 * m.fbm(P, 60, 2, 3); return dict(col=rgb(.015, .03, .06) + 0 * P, rough=.30 + 0 * n, metal=0 * n, h=0 * n, emi=ICE * k[..., None] + rgb(.03, .13, .20) * f[..., None])
    if mt == 'arcglow':
        k = ss(.86, .97, 1 - abs(m.fbm(P * [1, 1, 1], 60, 3, 8) * 2 - 1)); q = m.leather(c, (.030, .024, .022), .5, st=False); q['emi'] = ICE * (.10 + .95 * k)[..., None]; return q
    if mt == 'cable': b_ = .5 + .5 * sin((c['v'] * c['H'] / .0042 + c['u'] * 3) * 2 * pi) * sin((c['v'] * c['H'] / .0042 - c['u'] * 3) * 2 * pi); return dict(col=rgb(.040, .030, .026) * (.5 + .9 * b_)[..., None], rough=.8 + 0 * n, metal=0 * n, h=.0003 * b_)
    if mt == 'cord': b_ = .5 + .5 * sin((c['v'] * c['H'] / .005 + c['u'] * 2) * 2 * pi); return dict(col=rgb(.150, .125, .090) * (.45 + .8 * b_)[..., None] * sh, rough=.9 + 0 * n, metal=0 * n, h=.0004 * b_)
    if mt == 'liner': return dict(col=rgb(.016, .014, .013) * (.6 + .8 * n)[..., None], rough=.95 + 0 * n, metal=0 * n, h=0 * n)
    if mt == 'flesh': q = flesh(c, m); q['emi'] = np.zeros(P.shape); return scarred(q, *armscar(P, m), TONE, .9)
    if mt == 'wethair':
        s = m.noise(np.stack([c['u'] * 34, c['v'] * 1.5, c['mat_part'] * 0], -1), 1, 3); s2 = m.noise(np.stack([c['u'] * 90, c['v'] * 3, 0 * s], -1), 1, 5); return dict(col=rgb(*HAIR) * (.5 + 1.5 * s * s2 * 1.6)[..., None], rough=.50 + .24 * s2, metal=0 * s, h=.0010 * s + .0005 * s2)
    raise ValueError(mt)

def finish(out, c, pid, parts, m):
    """그림을 40만 텍셀씩 나눠 칠한다. 한꺼번에 칠하면 기억장치를 몇 GB 쓴다"""
    ix = np.flatnonzero(pid >= 0); flat = lambda a: a.reshape(pid.size, *a.shape[2:])
    for i in np.array_split(ix, max(1, len(ix) // 400000)):
        o = {k: flat(a)[i] for k, a in out.items()}; _finish(o, {k: flat(a)[i] for k, a in c.items()}, pid.ravel()[i], parts, m)
        for k, a in out.items(): flat(a)[i] = o[k]
def _finish(out, c, pid, parts, m):
    """부품 고유의 그림: 재단선과 겹바느질, 수감 번호, 그을음, 바지 옆줄, 띠 구멍, 군화"""
    name = np.array([p.name for p in parts]); P = c['P']; d = c['d']; N = c['N']; g = m.g; u, v, L, H, su, sv = (np.nan_to_num(c[k]) for k in ('u', 'v', 'L', 'H', 'su', 'sv')); n = m.fbm(P, 45, 3, 2)
    of = lambda *pre: np.isin(pid, [i for i, q in enumerate(name) if q.startswith(pre) and not q.endswith(('_in', '_hem'))]).astype(float); TH = (.060, .046, .034)
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; J = of('jacket') * (c['part'] < .5); A = of('jacket') * (c['part'] > .5); bk = ss(-.02, -.05, z); fr = ss(.02, .05, z)
    # ── 구속복 재단선: 등 멍에, 앞뒤 세로선, 옆선, 소매 둘레. 모두 두 줄 겹바느질
    m.seam(out, c, J * bk, y - .392 - .10 * abs(x) ** 1.2, x, .0050, TH); m.seam(out, c, J * bk * ss(.385, .375, y), abs(x) - .034, y, .0045, TH); m.seam(out, c, J * bk * (y < .226), y - .218, x, .0045, TH)
    m.seam(out, c, J * fr * (y < .36), abs(x) - (.098 - .05 * ss(.10, -.05, y) * 0), y, .0050, TH); m.seam(out, c, J * fr, y - .358 + .25 * abs(x), x, .0050, TH); m.seam(out, c, J * (1 - bk) * (1 - fr) * (y < .28), z - .005, y, .0045, TH); m.seam(out, c, J, d - .016, x + z, .0, TH) if 0 else None
    X = P.copy(); X[..., 0] = abs(X[..., 0]); q = (X - BB['shL'].p) @ BB['shL'].R; s_ = -q[..., 1]; ar = of('jacket') * (np.hypot(q[..., 0], q[..., 2]) < .13); m.seam(out, c, ar, s_ - .028, np.arctan2(q[..., 0], q[..., 2]) * .06, .0050, TH); e = (X - BB['elL'].p) @ BB['elL'].R; m.seam(out, c, A * ss(.05, .07, s_), np.where(s_ < .29, q[..., 2] + .012, e[..., 2] + .006) + 9 * (q[..., 0] > .02) * (s_ < .29) + 9 * (e[..., 0] > .02) * (s_ >= .29), s_, .0045, TH)
    an = np.arctan2(x, z)                                             # 띠에 눌려 모인 주름
    for y0, wd in ((.036, .055), (.135, .045), (.252, .040)): t_ = y - y0; out['h'] += J * .0030 * sin(an * 17 + 3 * noise(P, 9, 5)) * np.exp(-abs(t_) / wd) * ss(.012, .022, abs(t_)); out['col'] = m.mix(out['col'], out['col'] * .55, clamp(J * .5 * m.g(abs(t_), .022, .007)))
    out['h'] += A * .0030 * sin(s_ * 95 + 9 * m.fbm(P, 9, 2, 95) + 2.5 * sin(np.arctan2(q[..., 0], q[..., 2]) * 2)) * ss(.05, .10, s_) * ss(.42, .62, m.fbm(P, 13, 2, 96))
    # ── 번호: 등의 큰 글씨와 왼가슴의 작은 도장. 물감이 갈라지고 바랬다
    def stamp(k, ch, X_, Y_, cx, cy, h, w, amt, col=(.030, .030, .034)):
        i = sample(art('d' + ch, lambda: digit(ch)), (X_ - cx) / w + .5, .5 - (Y_ - cy) / h) * k; wn = ss(.30, .58, m.fbm(P, 58, 4, 51) + .10) * (1 - .55 * ss(.60, .72, m.fbm(P, 130, 3, 52))); out['col'] = m.mix(out['col'], rgb(*col), clamp(i * amt * wn)); out['rough'] = out['rough'] - .10 * i * wn; out['h'] += .00012 * i
    for ch, cx in zip('0413', (-.143, -.079, .079, .143)): stamp(J * bk, ch, -x, y, cx, .277, .150, .062, 1.)
    for ch, cx in zip('0413', (.050, .073, .096, .119)): stamp(J * fr, ch, x, y, cx, .318, .038, .018, .85)
    # ── 때: 빗물에 번진 얼룩, 땀에 전 겨드랑이와 목, 세로로 흘러내린 녹물
    cv = clamp(J + A); st_ = ss(.52, .66, m.fbm(P, 6, 4, 91)); ed = m.g(m.fbm(P, 6, 4, 91), .535, .012); run_ = ss(.60, .80, m.noise(P * [46, 3.2, 46], 1, 93)) * ss(.40, .60, m.fbm(P, 9, 3, 94)); sw = m.g(np.hypot(abs(x) - .165, y - .235), 0, .060) + ss(.375, .425, y) * .7
    out['col'] = m.mix(out['col'], out['col'] * rgb(.50, .41, .33), clamp(cv * (.62 * st_ + .30 * ed + .50 * run_ + .60 * sw * (.6 + .8 * n)))); out['rough'] = out['rough'] - .12 * cv * st_
    # ── 전극 장치 둘레의 그을음
    so = J * bk * ss(.085, .020, abs(x) + (m.fbm(P, 24, 3, 71) - .5) * .06) * ss(.02, .07, y); out['col'] = m.mix(out['col'], rgb(.022, .018, .016), clamp(so * .75)); br = J * bk * ss(.13, .05, abs(x) + (m.fbm(P, 14, 4, 72) - .5) * .10); out['col'] = m.mix(out['col'], out['col'] * rgb(.62, .48, .34), clamp(br * .6))
    m.streaks(out, c, of('jacket'), .38, (.070, .052, .036), 30)
    # ── 바지: 바랜 옆줄, 솔기, 주머니
    k = of('pants_l', 'pants_r'); X = P.copy(); X[..., 0] = abs(x); h_, kn = BB['hipL'], BB['knL']; q1, q2 = (X - h_.p) @ h_.R, (X - kn.p) @ kn.R; up = ss(-.42, -.40, q1[..., 1]); zz = q1[..., 2] * up + q2[..., 2] * (1 - up); xo = (q1[..., 0] * up + q2[..., 0] * (1 - up)) > 0; st = k * xo * ss(.0165, .0145, abs(zz + .004)); wn = .55 + .6 * m.fbm(P, 40, 4, 61); out['col'] = m.mix(out['col'], rgb(.255, .240, .205) * (.6 + .6 * n)[..., None], clamp(st * wn * .85)); m.seam(out, c, k * xo, abs(zz + .004) - .0155, y, 0, w=.0010); m.seam(out, c, k * (1 - xo), zz, y, .0045, (.13, .13, .13)); hem_ = q2[..., 1] + .205; m.seam(out, c, k, hem_, zz + q2[..., 0], .0045, (.13, .13, .13))
    pt = k * (x < 0) * (q2[..., 2] > 0); m.patch(out, c, pt, q2[..., 0] - .004, q2[..., 1] - .008, .078, .086, (.120, .095, .070), (.36, .32, .24))
    # ── 가죽띠: 가운데 구멍 줄
    k = of('st', 'loose', 'collarstrap') * (c['hw'] > .008); top = c['q1'] > .002; r = np.hypot(np.mod(sv, .030) - .015, c['q0']); k = k * np.where(of('loose') > 0, v > .52, v > .80); ho = k * top * ss(.0034, .0026, r); out['col'] = m.mix(out['col'], rgb(.010, .007, .005), ho); out['h'] -= .0012 * ho; rr = k * top * g(r, .0046, .0008); out['col'] = m.mix(out['col'], rgb(.20, .16, .11), rr * .6); out['metal'] = lerp(out['metal'], .7, rr * .6)
    # ── 군화
    k = of('shaft'); m.seam(out, c, k * ss(.0, .02, v), np.minimum(abs(u - .27), abs(u - .73)) * L, sv, .0040, (.16, .12, .085)); m.seam(out, c, k, H - sv - .016, su, .0040, (.16, .12, .085)); m.bolts(out, c, k, (u - .5) * L, sv, [(s * .0265, .024 + i * .029) for s in (1, -1) for i in range(7)], .0036, (.32, .29, .24)); tg = k * ss(.024, .022, abs(u - .5) * L) * ss(0, .02, v); out['col'] = m.mix(out['col'], out['col'] * .45, tg * .8); out['h'] -= .0010 * tg
    k = of('vamp'); e_ = np.minimum(su, L - su); m.seam(out, c, k, e_ - .0085, sv, 0); m.seam(out, c, k * ss(.02, .03, e_), sv - .115, su, .0042, (.16, .12, .085)); out['col'] = m.mix(out['col'], out['col'] * .55, clamp(k * ss(.016, .003, e_))); wt = k * ss(.72, .92, v) * ss(.4, .7, n); out['col'] = m.mix(out['col'], rgb(.115, .092, .070), wt * .6)
    k = of('sole'); s_ = u * L; lug = ss(.30, .42, abs(np.mod(s_ / .0165, 1) - .5)); out['h'] -= .0030 * lug * k * ss(.62, .48, v); out['col'] = m.mix(out['col'], out['col'] * .35, clamp(lug * k * ss(.62, .48, v) * .8))
