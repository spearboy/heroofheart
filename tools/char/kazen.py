"""카젠(KAZEN): 헬의 폭탄 배선공. 희생양이 되어 앉은 전기의자에서 살아남아 전기를 다룬다. 몸에 붙는 숯빛 가죽 재킷에 수감 번호 0413, 등뼈에 붙은 구리 코일, 가슴의 터진 구속 띠, 전극 건틀릿, 빛나는 번개 흉터, 스스로 지져 버린 헬의 심장 문신.
다른 영웅 파일은 함께 고쳐지는 중이라 도구는 이 파일 안에 둔다(애셔의 장화 발만 빌린다)"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from kit import *
import mats, mh, skin
W = .95; BB = {}
rgb = lambda *a: np.array(a, float)
ICE = rgb(.030, .215, .80)                                          # 게임의 0x7fc8ff. 밝게 하면 희게 날아가 한 단계 진하게 쓴다
COAL = rgb(.0300, .0315, .0365); ASH = rgb(.125, .127, .134); SLATE = rgb(.0290, .0330, .0440); TONE = (.470, .300, .228)      # 재킷, 셔츠, 바지, 살빛

def spec():
    """어깨가 넓고 허리가 가는 달리기꾼. 볼이 꺼졌지만 이목구비는 반듯한 청년"""
    lr = mh.lr; s = mh.macro(sex=1, muscle=.66, weight=.20, race=(.40, .60, 0), ideal=1)
    s.update({'torso/torso-vshape-incr': .55, 'torso/measure-shoulder-dist-decr': .15, 'torso/torso-scale-depth-decr': .10, 'torso/measure-waist-circ-decr': .45, 'neck/neck-scale-horiz-decr': .1, 'legs/measure-calf-circ-incr': .1,
              'head/head-oval': .15, 'head/head-invertedtriangular': .22, 'head/head-scale-horiz-decr': .85, 'head/head-fat-decr': 1., 'head/head-angle-in': .1, 'head/head-back-scale-depth-incr': .2,
              'chin/chin-bones-incr': .15, 'chin/chin-prominent-incr': .30, 'chin/chin-width-decr': .60, 'chin/chin-triangle': .35, 'chin/chin-height-incr': .1,
              'nose/nose-scale-vert-incr': .05, 'nose/nose-scale-horiz-decr': .30, 'nose/nose-width2-decr': .45, 'nose/nose-width1-decr': .30, 'nose/nose-point-width-decr': .35, 'nose/nose-hump-incr': .08, 'nose/nose-nostrils-width-decr': .35,
              'mouth/mouth-angles-up': .22, 'mouth/mouth-scale-horiz-decr': .04, 'mouth/mouth-lowerlip-volume-decr': .45, 'mouth/mouth-upperlip-volume-decr': .40, 'mouth/mouth-scale-depth-decr': .45, 'mouth/mouth-trans-backward': .35, 'mouth/mouth-scale-vert-decr': .15, 'eyebrows/eyebrows-trans-down': .22, 'eyebrows/eyebrows-trans-forward': .2, 'forehead/forehead-temple-decr': .1})
    for k, w in {'cheek/*-cheek-bones-incr': .65, 'cheek/*-cheek-inner-decr': .55, 'cheek/*-cheek-volume-decr': .65, 'eyes/*-eye-corner2-up': .42, 'eyes/*-eye-height2-decr': .26, 'eyes/*-eye-scale-incr': .24, 'ears/*-ear-wing-decr': .9, 'hands/*-hand-scale-incr': .06}.items(): s.update(lr(k, w))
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
        F = np.concatenate([[[4 * k, 4 * k + 1, 4 * k + 2], [4 * k, 4 * k + 2, 4 * k + 3]] for k in range(9)]); z_ = np.zeros(36); out.append(Part(name, np.concatenate(V) @ R.T + O, F, np.concatenate(uv), mat, W_, mod, dens, None, dict(d=z_ + .0075, u=z_ + .5, v=z_ + .5, su=z_, sv=z_, L=z_ + z[0], H=z_ + z[1]), np.array(N) @ R.T))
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
TAILS = []                                                        # 재킷 뒷자락의 뼈
LOOSE = ('loose',)                                                # 흔들리는 꼬리는 몸에 그늘을 굽지 않는다
SPINE = np.linspace(.092, .352, 6)                                # 등뼈 받침의 높이. 코일은 그 사이에 든다
OPEN = lambda y: np.interp(y, [.06, .14, .24, .33, .40, .46], [.050, .044, .046, .060, .080, .098])      # 재킷 앞이 열린 반폭
HEM = lambda a: .066 + .022 * ss(.0, .8, cos(a))                  # 재킷 밑단 높이. 앞이 조금 짧다
HAIRT = lambda a: np.interp(abs(a), [0, .5, .80, 1.05, 1.28, 1.50, 1.75, 2.0, 2.3, pi], [1.17, 1.19, 1.20, 1.34, 1.62, 1.44, 1.40, 1.72, 1.98, 2.04])      # 머리털이 난 자리의 가장자리. 구레나룻과 목덜미까지 내려온다

def drape(tree, pts, off, n=30):
    """옷 위에 끈을 얹는다: 대강 찍은 길을 옷 겉에 붙이고 off 만큼 띄운다. (길, 바깥 방향)"""
    q = spline(np.array(pts, float), loop(n)); h = [tree.find_nearest(Vector(x)) for x in q]; P, N = np.array([x[0] for x in h]), np.array([x[1] for x in h])
    for _ in range(4): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4; N = unit(np.r_[N[:1], (N[:-2] + 2 * N[1:-1] + N[2:]) / 4, N[-1:]])
    return P + N * np.broadcast_to(off, n)[:, None], N

def unfold(p, n=30):
    """줄이다가 뒤로 접힌 삼각형을 편다. 접힌 모서리 둘레의 점만 이웃 가운데로 옮긴다"""
    u, v = np.unique(np.round(p.V, 6), axis=0, return_inverse=True); v = v.ravel(); F = v[p.F]; e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); f = np.tile(np.arange(len(F)), 3); o = np.lexsort((e[:, 1], e[:, 0])); e, f = e[o], f[o]; s = np.flatnonzero((e[1:] == e[:-1]).all(1)); c = np.bincount(e.ravel(), minlength=len(u))[:, None]; rim = np.zeros(len(u), bool); one = np.ones(len(e), bool); one[s] = one[s + 1] = False; rim[e[one].ravel()] = True
    for _ in range(n):
        N = unit(np.cross(u[F[:, 1]] - u[F[:, 0]], u[F[:, 2]] - u[F[:, 0]])); bad = (N[f[s]] * N[f[s + 1]]).sum(1) < 0
        if not bad.any(): break
        hit = np.zeros(len(u), bool); hit[F[np.r_[f[s][bad], f[s + 1][bad]]].ravel()] = True; hit &= ~rim; t = np.zeros_like(u); np.add.at(t, e[:, 0], u[e[:, 1]]); np.add.at(t, e[:, 1], u[e[:, 0]]); u[hit] = (.5 * u + .5 * t / np.maximum(c, 1))[hit]
    w = np.zeros_like(u); fn = np.cross(u[F[:, 1]] - u[F[:, 0]], u[F[:, 2]] - u[F[:, 0]]); [np.add.at(w, F[:, i], fn) for i in range(3)]; p.V, p.N = u[v], unit(w)[v]; print('  펴기', p.name, '남은 접힘', int(bad.sum())); return p

def build(b):
    from asher import foot
    from bosskit import thin
    M, B = b.M, b.B; BB.update(B); P = []; TAILS.clear(); I = np.eye(3); fl = b.H['floor']
    def add(*q): [P.extend(x if isinstance(x, list) else [x]) for x in q if x is not None]
    def pair(*q): [P.extend([y, flip_x(y)]) for x in q for y in (x if isinstance(x, list) else [x])]
    def lone(*q):
        """오른쪽에만 두는 부품"""
        for x in q:
            for y in (x if isinstance(x, list) else [x]): z = flip_x(y); z.mirror = None; z.name = y.name; P.append(z)
    F, U, G, K, HD, H2, SH = (M[k] for k in ('farm', 'uarm', 'thigh', 'shin', 'hand', 'head2', 'shoulder')); o_ = pi / 2; CH = {'chest': 1}
    nm = b.H['names']; w = b.H['W']; ha = w[:, [i for i, n in enumerate(nm) if n[:2] == 'wr' or n[0] == 'f' and n[1].isdigit()]].sum(1); aw = w[:, [i for i, n in enumerate(nm) if n[:2] in ('sh', 'el', 'wr') or n[0] == 'f' and n[1].isdigit()]].sum(1); lw = w[:, [i for i, n in enumerate(nm) if n[:3] == 'hip' or n[:2] in ('kn', 'an', 'to')]].sum(1)
    foldn = lambda V, a, f=11: a * (fbm(V * [1, 1.7, 1], f, 2, 3) - .5); ang = lambda V: np.arctan2(V[:, 0], V[:, 2])
    neckr = lambda V, r: np.hypot(V[:, 0] * .96, (V[:, 2] + .002) * np.where(V[:, 2] > 0, .80, 1.)) - r
    # ═════ 죄수복: 소매를 뜯어낸 몸에 붙는 셔츠. 목이 깊이 찢겨 쇄골의 문신과 흉터가 드러난다
    def offS(V): y = V[:, 1]; an = ang(V); return .0048 + .0016 * sin(y * 130 + 2.2 * sin(an * 2 + .5)) * bump(y, .09, .05) + .0012 * sin(an * 14 + y * 40) * ss(.10, .03, y)
    def edgeS(V): x, y, z = V.T; vee = .386 + 1.7 * np.minimum(abs(x - .004), .060) + rag(V, .006, 70, 12); return np.minimum.reduce([y - .022, np.maximum(neckr(V, .078), np.where(z > 0, vee, .485) - y), .488 - y])
    s = garment(b, 'shirt', lambda f: aw[f].mean() < .55 and lw[f].mean() < .9 and -.06 < b.V[f][:, 1].mean() < .52, offS, 'knit', 'outfit', 8, dens=.8); s, _ = clip(s, edgeS, 1); shm = bvh(s.V, s.F); s = recut(pick(s, s.F[(abs(ang(s.V))[s.F].min(1) < 1.25) | (s.V[s.F][:, :, 1].min(1) < .105)]), lambda C: C[:, 2] < 0); add(s, lining(s, .012))
    # ═════ 재킷: 허리 위에서 끝나는 짧고 붙는 가죽. 깃을 세우고 앞을 열었다. 왼소매는 어깨 밑에서 뜯겼고 오른소매는 건틀릿 속까지 내려간다
    def offJ(V):
        y = V[:, 1]; an = ang(V); o = .0108 + .0040 * ss(.20, .33, y) + (1 - ss(.3, .6, aw)) * (.0030 * sin(y * 118 + 2.4 * sin(an * 2)) * bump(y, .118, .034) * ss(.3, .8, abs(sin(an))) + foldn(V, .003))
        for S in 'LR':
            q = local(B['el' + S], V); m = aw * (np.sign(V[:, 0]) == (1 if S == 'L' else -1)); y = q[:, 1]; t = np.arctan2(q[:, 0], q[:, 2]); s_ = -local(B['sh' + S], V)[:, 1]; o = o + m * .0050 * bump(s_, .035, .055)
            if S == 'R': o = o + m * (.0052 * np.exp(-(y / .085) ** 2) * sin(y / .030 * 2 * pi + 1.6 * sin(t)) + .0024 * sin(s_ / .046 * 2 * pi + 1.4 * sin(t * 2)) * ss(.09, .15, s_) - .0030 * ss(-.03, -.06, y))
        return o
    def edgeC(V):
        y = V[:, 1]; a = limb(b, V, 'sh', 'el', 'wr', 'f') > .5; L = V[:, 0] > 0; d = np.where(a & L, .112 + rag(V, .024) + local(B['shL'], V)[:, 1], 9.); d = np.where(a & ~L, np.minimum(d, local(B['elR'], V)[:, 1] + .080), d); return np.where(a, d, np.minimum(y - HEM(ang(V)), np.maximum(neckr(V, .080), lerp(.448, .490, ss(.0, -.04, V[:, 2])) - y)))
    edgeF = lambda V: np.where(V[:, 2] > .02, abs(V[:, 0]) - OPEN(V[:, 1]), 9.)
    j0 = garment(b, 'jacket', lambda f: ha[f].mean() < .6 and .02 < b.V[f][:, 1].mean() < .53 and (aw[f].mean() > .5 or lw[f].mean() < .5) or aw[f].mean() > .5 and ha[f].mean() < .6, offJ, 'jleather', 'outfit', 14, dens=1.12)
    jc, _ = clip(j0, edgeC, 1); tree = bvh(jc.V, jc.F); J = Tube(tree, I, np.zeros(3), .06, .44, .34, 100, 180, M['torso'].c, (2, 1.5))      # 앞을 자르기 전의 재킷: 띠와 장치를 얹을 곡면 지도
    j, _ = clip(j0, lambda V: np.minimum(edgeC(V), edgeF(V)), 1); m = limb(b, j.V, 'sh', 'el', 'wr', 'f')[j.F].mean(1) > .5; jb = pick(j, j.F[~m]); ja = pick(j, j.F[m]); ja.name, ja.mod = 'jacketarm', 'arms'
    jb = recut(jb, lambda C: (abs(np.arctan2(C[:, 0], C[:, 2])) > pi / 2) * (1 + (C[:, 0] > 0))); ja = recut(ja, lambda C: 2 * (C[:, 0] > 0) + (C[:, 2] < B['shL'].p[2] + .06 * ss(.42, .55, abs(C[:, 0])))); li = lining(jb, .050); C = li.V[li.F].mean(1); li.F = li.F[(C[:, 2] > .01) & (abs(C[:, 0]) < .135) & (C[:, 1] < .42)]; add(jb, ja, li); li = lining(ja, .040); li.F = li.F[li.V[li.F][:, :, 0].mean(1) > 0]; add(li)
    def lip(y):
        """앞섶이 열린 자리의 각도"""
        a = .5 + 0 * y
        for _ in range(8): a = np.arcsin(clamp(OPEN(y) / J.rad(a, y), 0, .98))
        return a
    y = np.linspace(.090, .418, 24)
    for s_ in (1, -1):
        a = lip(y); p = J(s_ * (a + .030), y, .0014); u = J(s_ * a, y, .03) - J(s_ * a, y, 0); add(sweep(f'ztape{s_}', p, flat(.015, .0040), 'jleather', 'body', 'outfit', up=u, dens=.9)); p = J(s_ * (a - .006), y, .0052); add(sweep(f'zip{s_}', p, [(-.0040, -.002), (.0040, -.002), (.0034, .0032), (-.0034, .0032)], 'copper', 'body', 'outfit', up=u, dens=.9))
        q = sheet(f'facing{s_}', lambda u, v, s_=s_: (lambda y: J(s_ * (lip(y) - lerp(.150, -.02, u)), y, -.0006 + .0016 * sin(pi * u)))(lerp(.084, .424, v)), [0, .5, 1], np.linspace(0, 1, 15), 'satin', 'body', 'outfit', .003, back=False, hem=(1, 1, 0, 0), dens=.9)[0]; add(turn(q, q.V * [0, 1, 0]))
        def lapel(u, v, s_=s_):
            y = lerp(.232, .424, v); wd = .066 * ss(0, .72, v) * (1 - .38 * ss(.80, .86, v)); a = lip(y) + .02 + wd * u / .115; return J(s_ * a, y + .020 * u * ss(.2, .8, v), .0060 + .0065 * sin(pi * clamp(u * .9)) + .002 * u)
        q = sheet(f'lapel{s_}', lapel, np.r_[0, .12, .35, .6, .85, 1], np.linspace(0, 1, 13), 'jleather', 'body', 'outfit', .0040, back=True, dens=1.); c0 = q[0].V.mean(0) * [1, 1, 0]
        if np.sum((q[0].V - c0) * q[0].N) < 0: q = [x for x in sheet(f'lapel{s_}', lambda u, v: lapel(1 - u, v), np.r_[0, .15, .4, .65, .88, 1], np.linspace(0, 1, 13), 'jleather', 'body', 'outfit', .0040, back=True, dens=1.)]
        add(q)
    a0 = float(lip(np.array(.09))) + .02; add(turn(sheet('jband', lambda u, v: J(lerp(a0, 2 * pi - a0, u), HEM(lerp(a0, 2 * pi - a0, u)) - .004 + .032 * v, .0030 + .0022 * sin(pi * clamp(v))), loop(45), [0, .1, .5, .9, 1], 'jleather', 'body', 'outfit', .004, back=False, dens=.9)[0], rgb(0, .08, 0)))
    # 어깨 덧댐: 겹친 가죽 골 셋. 어깨를 넓고 각지게 세운다
    for k, (t0, t1, aw_, W_) in enumerate(((.16, .50, 1.55, {'clL': .75, 'shUL': .25}), (.43, .78, 1.45, {'clL': .5, 'shUL': .5}), (.71, 1.05, 1.30, {'clL': .2, 'shUL': .8}))):
        pair(panel(f'shpad{k}', SH, -aw_, aw_, lambda u, t1=t1: t1 + .05 * sin(pi * u), lambda u, t0=t0: t0 + .03 * sin(pi * u), .0205 - .0015 * k, .0085, .007, 14, 3, 'jleather', W_, 'outfit', gap=.012, dens=.8))
    # ═════ 깃: 턱 밑까지 세운 가죽 깃. 1인칭에서는 머리와 함께 숨으므로 목 자리를 어두운 마개로 막는다
    MT = M['mantle']; ta = np.linspace(0, 2 * pi, 73); tg = np.linspace(.15, .80, 80); base = []
    for a in ta: q = MT(0 * tg - a, tg, .0140); base.append([np.interp(lerp(.088, .084, .5 - .5 * cos(a)) + .010 * abs(sin(a)), np.hypot(q[:, 0], q[:, 2] + .004), q[:, k]) for k in range(3)])      # 깃이 앉는 목둘레
    base = blur(np.array(base)[None, :72], 2, 0)[0]; base = np.r_[base, base[:1]]
    def collar(u, v):
        a = lerp(.46, 2 * pi - .46, u); bk = .5 - .5 * cos(a); lo = np.stack([np.interp(a, ta, base[:, k]) for k in range(3)], -1); e = np.minimum(u, 1 - u); h = lerp(.036, .042, bk) + .008 * ss(.10, .0, e); d = np.stack([sin(a), 0 * a, cos(a)], -1); fl_ = -.003 * sin(pi * clamp(v * 1.2)) + (.0120 + .0050 * (1 - bk)) * v ** 1.8 + .0012 * sin(a * 5 + 1) * v
        p = lo + d * fl_[..., None]; p[..., 1] = lo[..., 1] - .008 + (h + .008) * v; return p
    q = sheet('collar', collar, loop(35), np.r_[0, .15, .35, .6, .85, .96, 1], 'jleather', {'chest': .8, 'neck': .2}, 'hood', .0060, back=True, hem=(1, 1, 0, 1), dens=1.); add([setattr(x, 'mat', 'satin') or x if x.name.endswith('_in') else x for x in q])
    def lid(u, v): a = u * 2 * pi; bk = .5 - .5 * cos(a); return lerp(rgb(0, .425, 0), np.stack([sin(a) * .098, lerp(.364, .424, bk), -.004 + cos(a) * (.078 + .008 * cos(a))], -1), v[..., None])
    add(turn(sheet('necklid', lid, loop(25), [.004, .5, 1], 'liner', {'chest': .8, 'neck': .2}, 'outfit', back=False, hem=(0, 0, 0, 0), dens=.4)[0], rgb(0, .30, .01)))
    # ═════ 가슴의 X자 구속 띠: 어깨에서 내려와 터진 자물쇠에서 엇갈리고 옆구리를 돌아 등뼈 밑으로 들어간다
    for s_ in (1, -1):
        pts = [(s_ * .014, .388, -.100), (s_ * .046, .426, -.100), (s_ * .086, .466, -.060), (s_ * .102, .462, .0), (s_ * .100, .430, .050), (s_ * .074, .360, .095), (s_ * .036, .292, .115), (0, .228, .112), (-s_ * .050, .178, .100), (-s_ * .105, .135, .060), (-s_ * .130, .112, .0), (-s_ * .100, .098, -.060), (-s_ * .016, .092, -.085)]
        t = loop(40); p, u = drape(tree, pts, .0042 + .0100 * bump(t, .42, .11) + (s_ > 0) * .0024 * bump(t, .56, .08), 40); add(sweep(f'stx{s_}', p, flat(.030, .0046), 'strap', 'body', 'outfit', up=u, dens=1.)); i = 29; add(strapbuckle(f'bkx{s_}', p[i] + u[i] * .0046, p[i + 1] - p[i - 1], u[i], .030, 'body', 'outfit', 'iron', th=.0034))
    O, R = frame(J, 0., .228, .0125); add(box('lock', [(O, R, (.050, .044, .0125))], 'iron', CH, 'armor', .16, 1.8))
    a = np.linspace(.25, pi + .35, 12); add(sweep('shackleb', O + R[:, 2] * .006 + np.outer(cos(a) * .0150, R[:, 0]) + np.outer(.022 + sin(a) * .0190, R[:, 1]), rod(.0038, 6), 'iron', CH, 'armor', up=np.repeat(R[:, 2][None], 12, 0), dens=.9))
    # ═════ 등뼈 코일: 등에 납작하게 붙은 받침 여섯 사이로 구리 코일이 감기고 속이 빛난다
    at = lambda y: CH if y > .19 else {'chest': .45, 'spine': .55} if y > .13 else {'spine': 1}
    for i, y in enumerate(SPINE):
        k = 1 + .22 * sin(pi * i / 5); add(panel(f'plate{i}', J, pi - .235 * k, pi + .235 * k, lambda u, y=y: y - .0125 + .0075 * abs(2 * u - 1), lambda u, y=y: y + .0115 - .0030 * abs(2 * u - 1), .0035, .0125, .0045, 8, 3, 'iron', at(y), 'armor', relief=lambda u, v, x, z: .0070 * np.exp(-((u - .5) / .13) ** 2) * (1 - .4 * v), gap=.012, dens=1.1))
        if i == 5: break
        ym = (y + SPINE[i + 1]) / 2; O, R = frame(J, pi, ym); O = O + R[:, 2] * .0100; Rf = R * [1, 1, .60]; hh = SPINE[1] - SPINE[0] - .022; t = np.linspace(0, 3.5 * 2 * pi, 50); u = np.outer(sin(t), R[:, 0]) + np.outer(cos(t), R[:, 2]); p = O + np.outer(sin(t) * .0185, R[:, 0]) + np.outer(cos(t) * .0115, R[:, 2]) + np.outer((t / t[-1] - .5) * hh, R[:, 1])
        add(sweep(f'spcoil{i}', p, rod(.0027, 4), 'copper', at(ym), 'armor', up=u, dens=.9), revolve(f'spcore{i}', [(.0150, -hh / 2 - .004), (.0155, 0), (.0150, hh / 2 + .004)], O, Rf, 'glow', at(ym), 'armor', 12, dens=.8))
    O, R = frame(J, pi, SPINE[-1] + .026, .004); add(revolve('spcap', [(.0190, -.010), (.0200, .0), (.0180, .006), (.0100, .009), (.0080, .018), (.0100, .022), (.0004, .025)], O + R[:, 2] * .008, R * [1, 1, .65], 'copper', CH, 'armor', 14))
    # ═════ 바지: 다리에 붙는 수감복. 무릎에 골을 누빈 덧댐, 옆에 바랜 줄. 발목 부츠 속으로 들어간다
    def offT(V):
        X = np.c_[abs(V[:, 0]), V[:, 1:]]; q = local(B['knL'], X); y = q[:, 1]; cx, cz = np.interp(y, [-.30, -.1, 0], [.0125, .0145, -.002]), np.interp(y, [-.30, -.1, 0], [-.022, -.027, -.007]); tube = (np.interp(y, [-.33, -.29, -.22, -.12, 0, .06], [.050, .056, .0660, .0715, .0680, .062]) - np.hypot(q[:, 0] - cx, q[:, 2] - cz)) * ss(.08, -.03, y); return np.maximum(tube, .0085 + .0040 * ss(.02, .16, y) * ss(.10, .0, V[:, 1]))
    def folds(V):
        q = local(B['knL'], V); y = q[:, 1]; a = np.arctan2(q[:, 0], q[:, 2]); hy = V[:, 1]; n = noise(V, 14, 8) - .5; puff = lambda f: abs(sin(f * pi)) ** .8 - .45
        o = .0105 * np.exp(-((y + .215) / .065) ** 2) * puff(y / .046 + .55 * sin(a + .6) + 1.6 * n) + .0085 * np.exp(-((y + .01) / .085) ** 2) * ss(.35, -.45, cos(a)) * puff(y / .044 + .35 * sin(a * 2) + 1.2 * n)      # 종아리의 구김과 오금의 접힘
        o = o + .0060 * np.exp(-((y - .105) / .045) ** 2) * puff(y / .050 + .7 * cos(a) + n) * ss(-.9, .3, cos(a)) + .0065 * np.exp(-((hy + .105) / .050) ** 2) * puff(hy / .044 + V[:, 0] * 13 + n) * ss(-.02, .04, V[:, 2])      # 허벅지 아래와 사타구니에서 당긴 주름
        return o + .0050 * (fbm(V * [1, .5, 1], 13, 2, 3) - .5) + .0085 * bump(y, -.258, .024) - .0110 * ss(-.268, -.288, y)
    t = garment(b, 'pants', lambda f: aw[f].mean() < .3 and fl + .08 < b.V[f][:, 1].mean() < .07, offT, 'wool', 'legs', 12, half=True, dens=.9); t, _ = clip(t, lambda V: np.where((local(B['knL'], V)[:, 1] < .075) & (local(B['knL'], V)[:, 1] > -.300), .01, 1.), 1)
    t.V = t.V + t.N * (folds(t.V) * ss(0, .012, abs(t.V[:, 0])))[:, None]; u, i = np.unique(np.round(t.V, 5), axis=0, return_inverse=True); i = i.ravel(); N = normals(u, i[t.F]); N[abs(u[:, 0]) < 1e-5, 0] = 0; t.N = unit(N[i])
    t, _ = clip(t, lambda V: np.minimum(local(B['knL'], V)[:, 1] + .335, .046 - V[:, 1]), 1); hp, kn = B['hipL'], B['knL']; tr = bvh(t.V, t.F); KP = Tube(tr, kn.R, kn.p, -.30, .09, .16, 60, 60, smooth=(2, 2)); GP = Tube(tr, hp.R, hp.p, -.34, -.10, .2, 30, 60, smooth=(1, 2))
    t = recut(t, lambda C: np.arctan2(*(local(B['knL'], C)[:, [0, 2]] + [-.008, .015]).T) % (2 * pi) // pi); add(t, skin.flip(t, b))
    pair(panel('kneepad', KP, -.86, .86, lambda u: -.074 - .016 * sin(pi * u), lambda u: .058 + .012 * sin(pi * u), .0020, .0060, .0050, 10, 11, 'fgl', 'body', 'legs', relief=lambda u, v, x, y: .0050 * (abs(sin(v * 5 * pi)) ** .6 - .5) * ss(.06, .16, v) * ss(.94, .84, v) * ss(.07, .17, u) * ss(.93, .83, u), gap=.012, dens=1.))
    a = np.linspace(0, 2 * pi, 44, endpoint=False); y = .036 - .010 * cos(a) + .003 * sin(a * 2); T2 = M['torso']; PW = {'pelvis': .85, 'spine': .15}; p = T2(a, y, .0105); u = T2(a, y, .04) - p; add(sweep('stwaist', p, flat(.038, .0050), 'strap', PW, 'outfit', up=u, closed=True)); add(strapbuckle('bkwaist', p[1] + unit(u[1]) * .005, p[2] - p[0], u[1], .038, PW, 'outfit', 'iron', th=.0042))
    # 배선공의 연장: 오른쪽 허리의 공구집과 집게, 왼쪽 허리에 건 구리선 한 타래
    pw = {'pelvis': .7, 'hipUR': .3}; fat = lambda u, v, x, z: .020 * (sin(pi * clamp(u * .92 + .04)) ** .45) * (sin(pi * clamp(v * .9 + .05)) ** .5); add(panel('pouch', T2, -1.62, -1.12, -.070, .022, .0150, .004, .004, 8, 7, 'hide', pw, 'outfit', relief=fat), panel('pouch_f', T2, -1.64, -1.10, lambda u: -.022 - .010 * sin(pi * u), .030, .0195, .003, .003, 8, 4, 'hide', pw, 'outfit', relief=lambda u, v, x, z: .0215 * (sin(pi * clamp(u * .92 + .04)) ** .45) * (1 - .9 * ss(.55, 1, v))))
    for k, da in enumerate((-.045, .045)): c0, R = frame(T2, -1.90 + da, -.02, .018); q = np.array([c0 - R[:, 1] * .055 + R[:, 2] * .004, c0, c0 + R[:, 1] * .040 + R[:, 0] * (k * 2 - 1) * .004, c0 + R[:, 1] * .075 + R[:, 0] * (k * 2 - 1) * .013, c0 + R[:, 1] * .098 + R[:, 0] * (k * 2 - 1) * .011]); add(taper(f'plier{k}', spline(q, loop(8)), R[:, 2], rbar(.011, .008, .3, 1), np.r_[.6, .9, 1, 1, 1.05, 1.1, 1.05, .7], 'grip', pw, 'outfit', .9))
    O, R = frame(T2, -1.90, -.018, .024); add(panel('plloop', T2, -2.02, -1.78, -.030, -.006, .026, .0035, .003, 4, 2, 'hide', pw, 'outfit', gap=.012)); O, R = frame(T2, 1.42, -.030, .022); add(share('spool', [helix('spool', O + R[:, 2] * z, np.stack([R[:, 0], R[:, 2], -R[:, 1]], 1), r, .003, 1, .0026, 'copper', {'pelvis': .7, 'hipUL': .3}, 'outfit', 18, 5) for z, r in ((0, .030), (.005, .0315), (.010, .0295), (.0145, .0308))]))
    add(sweep('spooltie', np.array([O + R[:, 1] * .062 - R[:, 2] * .006, O + R[:, 1] * .040 + R[:, 2] * .010, O + R[:, 1] * .026 + R[:, 2] * .017, O + R[:, 1] * .022 - R[:, 2] * .004]), flat(.013, .003), 'hide', {'pelvis': .8, 'hipUL': .2}, 'outfit', up=np.array([R[:, 2], R[:, 2], R[:, 2] - R[:, 1], -R[:, 1]]), dens=.8))
    # ═════ 재킷 뒷자락: 허리띠 위로 갈라져 내려오는 짧은 제비꼬리. 뼈에 묶여 달리면 뒤로 날린다
    for i, s_ in enumerate((1, -1)):
        def tail(u, v, s_=s_):
            in_, out_ = lerp(.045, .54, v ** 1.7), lerp(1.02, .66, v ** 1.2); a = pi - s_ * lerp(in_, out_, u); y = .078 - v * (.158 + .098 * u ** 1.3); p = T2(a, np.maximum(y, -.062), .0250 + .0030 * sin(u * 9 + 1) * v); k = np.maximum(-.062 - y, 0); p[..., 1] = y; p[..., 2] -= k * .10; p[..., 0] += s_ * k * .10; return p
        q = sheet(f'loose{i}', tail, loop(8), loop(10), 'jleather', f'tail:t{i}', 'outfit', .0040, back=True, dens=1.)
        if np.sum((q[0].V - [0, 0, .02])[:, 2] * q[0].N[:, 2]) < 0: q = sheet(f'loose{i}', lambda u, v: tail(1 - u, v), loop(8), loop(10), 'jleather', f'tail:t{i}', 'outfit', .0040, back=True, dens=1.)
        for x in q: x.mat = 'satin' if x.name.endswith('_in') else x.mat
        p = tail(np.array([.6, .9]), np.array([.10, 1.])); TAILS.append((f't{i}', 'pelvis', p[0].copy(), p[1].copy())); add(q)
    # ═════ 맨살: 왼팔 전체와 두 손
    h = garment(b, 'hand', lambda f: ha[f].mean() > .45 and b.V[f][:, 0].mean() > .3, 0., 'flesh', 'arms', 0, half=True, dens=1.2)
    def bare(V):
        d = np.full(len(V), 9.)
        for i in range(5): d = np.where(limb(b, V, f'f{i}') > .5, np.minimum(d, (.046 if i == 4 else .023) + local(B[f'f{i}aL'], V)[:, 1]), d)      # 손가락 첫 마디에서 자른다
        return d
    gl = garment(b, 'fglove', lambda f: ha[f].mean() > .01 and b.V[f][:, 0].mean() > .3, .0022, 'fgl', 'arms', 3, half=True, dens=1.2); gl, _ = clip(gl, lambda V: np.minimum(bare(V), -.233 - local(B['elL'], V)[:, 1]), 1, .010); gl = unfold(thin(gl, .60)); h = tuck(h, [gl], .012); add(h, skin.flip(h, b), gl, skin.flip(gl, b))
    fa = garment(b, 'forearm', lambda f: ha[f].mean() <= .45 and aw[f].mean() > .5 and b.V[f][:, 0].mean() > .262, 0., 'flesh', 'arms', 0, half=True, dens=1.35); add(recut(fa, lambda C: C[:, 2] > lerp(.0, .09, ss(-.05, -.22, local(B['elL'], C)[:, 1])))); add(garment(b, 'wristR', lambda f: ha[f].mean() <= .45 and local(B['elR'], b.V[f])[:, 1].mean() < -.17 and b.V[f][:, 0].mean() < -.3, 0., 'flesh', 'arms', 0, dens=.8))
    pair(panel('hplate', HD, o_ - .60, o_ + .52, lambda u: -.074 - .009 * (1 - abs(2 * u - 1)), lambda u: -.030 + .007 * (1 - abs(2 * u - 1)), .0040, .0036, .0015, 6, 4, 'iron', {'wrL': 1}, 'arms', gap=.004, dens=1.6, rnd=.5))
    # ═════ 건틀릿: 팔뚝을 따라 가늘어지는 구리 코일(줄이 나오는 곳), 바깥쪽 전극 판, 끊어진 수갑
    EL = {'elL': 1}; flare = lambda v: .0095 + .0085 * ss(.80, 1, v); pair(sheet('bracer', lambda u, v: F(u * 2 * pi + o_ + pi, lerp(-.204, -.040, v), flare(v)), loop(23), np.r_[0, .08, .3, .55, .78, .88, .95, 1], 'hide', EL, 'arms', .004, back=True, hem=(0, 0, 1, 1), dens=.9))
    T = 8; t = np.linspace(0, T, T * 14 + 1); a = o_ + t * 2 * pi; y = lerp(-.168, -.076, t / T); cc = lambda y: np.mean([F(0 * y + q, y, 0) for q in np.arange(12) * pi / 6], 0); ce = cc(y); R_ = B['elL'].R; d = np.outer(sin(a), R_[:, 0]) + np.outer(cos(a), R_[:, 2]); p = ce + d * np.mean([np.linalg.norm(F(a + q, y, .0140) - ce, axis=-1) for q in np.linspace(-1.2, 1.2, 9)], 0)[:, None]; pair(sweep('fcoil', p, rod(.0034, 4), 'copper', EL, 'arms', up=d, dens=.9), sheet('fglow', lambda u, v: F(u * 2 * pi + o_ + pi, lerp(-.172, -.072, v), .0112), loop(19), loop(4), 'arcglow', EL, 'arms', .003, back=False, hem=(0, 0, 0, 0), dens=.7))
    for k, yy in enumerate((-.180, -.064)): pair(band(f'fend{k}', F, yy, .0100, [(-.0055, 0), (.0055, 0), (.0055, .0070), (.0035, .0095), (-.0035, .0095), (-.0055, .0070)], 'iron', EL, 'arms', 20))
    pair(panel('vamb', F, o_ - .50, o_ + .50, lambda u: -.200 + .016 * abs(2 * u - 1), lambda u: -.034 - .022 * abs(2 * u - 1), .0205, .0050, .0040, 10, 9, 'iron', EL, 'arms', relief=lambda u, v, x, y: .0045 * ss(.30, .22, abs(u - .5)) - .0040 * ss(.075, .055, abs(u - .5)) * ss(.12, .16, v) * ss(.88, .84, v), gap=.008, dens=1.2)); O, R = frame(F, o_, -.186, .0290); pair(revolve('fterm', [(.0085, -.006), (.0085, .003), (.0055, .0045), (.0045, .0100), (.0060, .0115), (.0050, .0150), (.0004, .0165)], O, rv(R), 'copper', EL, 'arms', 10))
    sh = [(-.0115, 0), (.0115, 0), (.0115, .0048), (.0088, .0066), (-.0088, .0066), (-.0115, .0048)]; CW = {'elL': .75, 'wrL': .25}
    pair(band('cuff', F, -.236, .0080, sh, 'iron', CW, 'arms', 20)); O, R = frame(F, o_ + 1.3, -.236, .0125); pair(box('cufflock', [(O, R, (.020, .030, .0100))], 'iron', CW, 'arms')); q = O + R[:, 2] * .008; pair(links('wchain', [q, q + R[:, 2] * .016 + rgb(.002, -.010, 0), q + R[:, 2] * .024 + rgb(.004, -.034, .003), q + R[:, 2] * .024 + rgb(.005, -.062, .004)], R[:, 0], 1.15, CW, 'arms'))
    # ═════ 발목 부츠: 발은 애셔의 구두골, 목은 발목 위까지. 끈과 띠 하나로 조였다
    ft = foot(b); [setattr(q, 'dens', .85) for q in ft]; pair(ft); FT, Lt = bootmap(ft[0]); up1 = lambda f, a, y: f(a, y, .03) - f(a, y, 0)
    BT = lambda a, y, o=0: K(a, y, .0105 + .0030 * ss(-.36, -.41, y) + .0040 * ss(-.305, -.290, y) + .0016 * sin(y * 90 + 1.5 * sin(a)) * ss(-.40, -.37, y) * ss(-.31, -.33, y) + o)
    pair(sheet('shaft', lambda u, v: BT(u * 2 * pi + pi, lerp(-.416, -.284, v)), loop(27), np.r_[np.linspace(0, .9, 7), .96, 1], 'boot', 'body', 'legs', .004, back=True, hem=(0, 0, 0, 1), dens=.9)); lace = []
    for i in range(4):
        for s_ in (1, -1): a = np.linspace(-.46, .46, 6) * s_; y = -.396 + i * .0235 + (a * s_ + .46) / .92 * .023; p = BT(a, y, .0030 + .0022 * (1 - abs(a) / .46) + (s_ > 0) * .0012); lace.append(sweep('lace', p, [(-.0024, -.001), (.0024, -.001), (.0016, .0020), (-.0016, .0020)], 'cord', 'body', 'legs', up=up1(BT, a, y), dens=.8))
    pair(share('lace', lace)); Lf = lambda a, t, o: FT(a, Lt(t), o); lace = []
    for i in range(3): a = np.linspace(-.62, .62, 6); lace.append(sweep('laceF', Lf(a, .47 + .062 * i + 0 * a, .0026 + 0 * a), [(-.0026, -.001), (.0026, -.001), (.0018, .0020), (-.0018, .0020)], 'cord', 'foot', 'legs', up=up1(Lf, a, .47 + .062 * i + 0 * a), dens=.8))
    pair(share('laceF', lace)); KL = {'knL': 1}; a = np.linspace(0, 2 * pi, 22, endpoint=False); y = -.303 + .006 * cos(a); p = BT(a, y, .0035); u = up1(BT, a, y); pair(sweep('stboot', p, flat(.022, .0042), 'strap', KL, 'legs', up=u, closed=True)); pair(strapbuckle('bkboot', p[5] + unit(u[5]) * .0042, p[6] - p[4], u[5], .022, KL, 'legs', 'iron', th=.0030))
    pair(panel('toe', FT, -1.42, 1.42, lambda u: Lt(.735) - .014 * sin(pi * u), Lt(.985), .0012, .0040, .0035, 10, 5, 'iron', 'foot', 'legs', relief=lambda u, v, x, y: .0022 * np.exp(-((u - .5) / .05) ** 2)))
    a = np.linspace(0, 2 * pi, 24, endpoint=False); y = -.190 - .012 * sin(a); p = GP(a, y, .0025); u = up1(GP, a, y); lone(sweep('stthigh', p, flat(.028, .0044), 'strap', {'hipL': 1}, 'legs', up=u, closed=True), strapbuckle('bkthigh', p[4] + unit(u[4]) * .0044, p[5] - p[3], u[4], .028, {'hipL': 1}, 'legs', 'iron', th=.0034))
    head_(b, add, H2)
    for i in range(5): z = B[f'f{i}cL']; X = b.V[b.main == b.ix[f'f{i}cL']]; NAIL[i] = -((X - z.p) @ z.R)[:, 1].min()
    for q in P: assert abs(q.V).max() < .995, q.name
    c = {}
    for q in P: n = q.name.rstrip('0123456789-').replace('_R', '').replace('_r', ''); c[n] = c.get(n, 0) + len(q.F)
    print('  부품', sum(c.values()), ' '.join(f'{k}:{v}' for k, v in sorted(c.items(), key=lambda x: -x[1])[:30])); b.worn = P; return P
def under(b): return []

def scalp(b):
    """두피 위의 점: 방향 d 와 띄우는 높이 o"""
    D = b.M['skull']; return lambda d, o=0.: D(-np.arctan2(d[..., 0], d[..., 2]), np.arccos(clamp(unit(d)[..., 1], -1, 1)), o)
def flow(r):
    """머리가 쓸리는 방향: 이마에서 뒤로, 옆은 귀 위를 지나 뒤로, 목덜미는 아래로 눕는다. 전체가 오른쪽으로 조금 기운다"""
    k = ss(-.35, -.95, r[2]); f = rgb(-.22 * ss(.2, .9, r[1]), lerp(-.10 * abs(r[0]), -.80, k), lerp(-1., -.30, k)); return unit(f - (f @ r) * r)
VOL = lambda d: .0040 + .0230 * ss(.15, .80, d[..., 1]) * (.75 + .25 * ss(-.6, .5, d[..., 2])) + .0110 * ss(-.1, -.8, d[..., 2]) * ss(-.50, .25, d[..., 1])      # 바탕 머리의 두께. 위가 두껍고 옆은 붙는다
def head_(b, add, H2):
    """뒤로 쓸려 솟은 거친 머리. 가는 다발이 두피를 따라 눕다가 끝만 뜬다. 앞머리 한쪽만 잿빛으로 타 바랬다"""
    HW = {'head': 1}; SK = scalp(b); rng = np.random.default_rng(33); dv = lambda a, t: rgb(sin(a) * sin(t), cos(t), cos(a) * sin(t)); C0 = rgb(0, .66, .03)
    def shell(u, v): a = u * 2 * pi; t = lerp(HAIRT(wrap(a)) + .06 * (noise(np.stack([sin(a), cos(a), 0 * a], -1), 7, 4) - .5), .004, v); d = np.stack([sin(a) * sin(t), cos(t), cos(a) * sin(t)], -1); return SK(d, .0008 + ss(0, .22, v) * (VOL(d) + .0055 * (noise(d * [15, 15, 2.2], 1, 4) - .5)))
    add(turn(sheet('hairshell', shell, loop(49), np.r_[0, .05, .11, np.linspace(.2, 1, 9)], 'hairbase', HW, 'hood', back=False, hem=(0, 0, 0, 0), dens=.7)[0], C0))
    prof = np.array([(-1, 0), (0, 1), (1, 0)]); L = {'locks': [], 'lockb': []}; S = loop(6)
    def lock(p, w, h, pale=False):
        o = unit(p - C0); q = taper('lock', p, o, prof * [w, h], np.interp(S, [0, .2, .5, .8, 1], [.70, 1, .90, .50, .03]), 'bleach' if pale else 'wethair', HW, 'hood', 4.); fn = np.cross(q.V[q.F[:, 1]] - q.V[q.F[:, 0]], q.V[q.F[:, 2]] - q.V[q.F[:, 0]]); q.F = q.F[np.argsort((unit(fn) * unit(q.V[q.F].mean(1) - C0)).sum(1) > .15, kind='stable')]; q.N = unit(q.N + 1.5 * unit(q.V - C0)); L['lockb' if pale else 'locks'].append(q)
    def clump(P, n, w, spread, pale=0):
        """한 뿌리에서 나와 끝이 모이는 가는 가닥 n 개"""
        T = unit(np.gradient(P, axis=0)); U = unit(P - C0); X = unit(np.cross(T, U))
        for k in range(n):
            e = (k - (n - 1) / 2) / max(n - 1, 1) * 2 + rng.normal(0, .15); j = lerp(1., .28, S)[:, None]; r = rng.uniform(.74, 1.06) if k else 1.; q = spline(P, np.minimum(S * r, 1)) if r < 1 else P + (P[-1] - P[-2]) * (r - 1) * 5 * (S ** 3)[:, None]
            lock(q + X * e * spread * j + U * (rng.uniform(-.0035, .0025) * j + (rng.normal(0, .0035) * S ** 2)[:, None]) + X * (rng.normal(0, .0050) * S ** 2)[:, None], w * rng.uniform(.75, 1.2), w * rng.uniform(.55, .8), k < pale)
    def swept(r, ln, lift, front=0.):
        q = [r]; j = rng.normal(0, .10)
        for i in range(5): c = q[-1]; f = flow(c); sd = np.cross(c, f); g = j + 1.5 * (noise(c[None], 2.6, 6)[0] - .5) + .10 * (-1) ** i; q.append(unit(c + (f * cos(g) + sd * sin(g)) * ln / .11 / 5))
        q = np.array(q); return SK(q, VOL(q) * lerp(.35, 1, ss(0, .30, S)) * lerp(1, ss(-.02, .30, S), front) + .0020 + lift * lerp(S ** 2.4, sin(S * pi * .62), front))
    roots = []
    for a in np.linspace(-1.04, 1.04, 13):                              # 이마 선: 섰다가 뒤로 넘어간다
        r = dv(a, float(HAIRT(a)) - .035); roots.append(r); clump(swept(r, rng.uniform(.090, .118) * (1 - .15 * abs(a)), (.0200 + .0060 * sin(a * 7 + 1)) * (1 - .45 * abs(a)), 1.), 5, .0042, .0098)
    for i in range(2600):
        a, t = rng.uniform(-pi, pi), np.arccos(rng.uniform(np.cos(2.05), 1)); r = dv(a, t)
        if t > HAIRT(a) - .06 or any(np.linalg.norm(r - q) < .285 for q in roots): continue
        roots.append(r); top = ss(.25, .85, r[1]); bk = ss(-.1, -.7, r[2]); clump(swept(r, lerp(.052, .088, top) * rng.uniform(.85, 1.15), lerp(.0075, .0250, top) * rng.uniform(.6, 1.3) + .007 * bk), 5, lerp(.0038, .0046, top), .0098)
    # 앞머리: 가르마(왼쪽)에서 오른쪽 눈썹 위로 흘러내린다. 바깥쪽 가닥은 탔다
    e = lambda a, y, o: H2(np.array(float(a)), np.array(float(y)), np.array(float(o)))
    for a0, a1, y1, n, pale in ((.16, .02, .688, 5, 0), (.05, -.12, .670, 6, 0), (-.06, -.28, .654, 6, 0), (-.18, -.46, .642, 6, 6), (-.30, -.64, .634, 6, 3), (-.42, -.84, .630, 6, 0), (-.56, -1.02, .628, 5, 0), (.26, .46, .684, 5, 0)):
        P = spline(np.array([SK(dv(a0, .90), .014), SK(dv(lerp(a0, a1, .25), 1.03), .026), e(lerp(a0, a1, .62), lerp(.706, y1, .30), .0195), e(a1, y1, .0080)]), S); clump(P, n, .0034, .0086, pale)
    for s_ in (1, -1):                                                  # 구레나룻
        for a, a1, t1 in ((1.10, 1.20, 1.66), (1.22, 1.36, 1.74)): q = np.array([dv(s_ * lerp(a, a1, k), lerp(1.22, t1, k)) for k in S]); clump(SK(q, .0050 - .0030 * S), 3, .0050, .0070)
    for k, q in L.items(): add(share(k, q))

def face(b):
    p = skin.cut(b, lambda f: b.V[f][:, 1].mean() > .352 and abs(b.V[f][:, 0]).mean() < .125 and (b.V[f][:, 1].mean() > .40 or b.V[f][:, 2].mean() > .03), 0, 'skin', 'head', 'head', half=False)
    V = p.V; i, d = mh.target('mouth/mouth-upperlip-volume-incr'); d = np.linalg.norm(d, axis=1); L = b.V[i[d > d.max() * .3]]; c = L[L[:, 0].argmax()]; g = lambda s, o=(0, 0, 0): np.exp(-(((V - c - o) / s) ** 2).sum(1))      # 왼쪽 입꼬리만 슬쩍 올린 웃음
    p.V = V + np.outer(g([.010, .008, .02]), [.0012, .0034, -.0010]) + np.outer(g([.016, .016, .03], (.012, .018, -.006)), [.0004, .0014, .0012]); u, i = np.unique(np.round(p.V, 6), axis=0, return_inverse=True); i = i.ravel(); N = normals(u, i[p.F])[i]; m = np.abs(p.V - V).sum(1) > 2e-4; p.N[m] = N[m]; return [p] + skin.eyes(b)
def hair(b):
    """바탕 위에 눕혀 결을 만드는 판과 흩어진 잔머리"""
    SK = scalp(b); rng = np.random.default_rng(8); out = []; roots = []
    for i in range(3000):
        a, t = rng.uniform(-pi, pi), np.arccos(rng.uniform(np.cos(2.0), 1)); r = rgb(sin(a) * sin(t), cos(t), cos(a) * sin(t))
        if t > HAIRT(a) - .02 or any(np.linalg.norm(r - q) < .150 for q in roots): continue
        roots.append(r); f = flow(r); g = rng.normal(0, .16) + 1.5 * (noise(r[None], 2.6, 6)[0] - .5); f = f * cos(g) + np.cross(r, f) * sin(g); top = ss(.2, .85, r[1]); ln = lerp(.055, .085, top) * rng.uniform(.8, 1.15); q = unit(r + np.outer([0, .45, 1.], f) * ln / .11); o = VOL(q) + .0032 + rgb(0, .001, .002 + .012 * top * rng.random()); p = SK(q, o)
        out.append((p[0], unit(p[1] - p[0]), unit(p[2] - p[1]), ln, rng.uniform(.018, .026), np.cross(f, r) + 1e-3, int(rng.integers(4)), 4))
    return out

# ───────────────────────── 재질 ─────────────────────────
HAIR = (.0085, .0085, .0105); IRIS = (.055, .200, .400); EMIT = {'outfit': 1.15, 'skin': 2.0}; MOUTH = True     # 입이 드러나 있어 이와 혀, 말하는 입 모양을 만든다
HALF = ('orm',)      # 거칠기 그림은 반 크기로도 차이가 안 보인다
SKIN = dict(tone=TONE, scar=0., beard=.30, brow=0., strands=1., ring=.62, lips=(.330, .150, .140))
MATS = ('jleather', 'knit', 'wool', 'strap', 'hide', 'grip', 'fgl', 'iron', 'copper', 'glow', 'arcglow', 'cable', 'cord', 'liner', 'satin', 'flesh', 'boot', 'hairbase', 'wethair', 'bleach')
FACE_SCAR = lambda: bolts((.30, .36), 5200, [(.112, .070, 1.95, .125, .0030), (.088, .160, 1.75, .090, .0025), (.095, .165, 2.55, .065, .0022), (.100, .150, 1.10, .115, .0022), (.140, .080, 1.60, .11, .0020), (.080, .080, 1.9, .08, .0019), (.084, .190, 2.0, .085, .0019), (.060, .060, 1.2, .07, .0020)], 14)      # (둘레 a*.075, y-.36)
ARM_SCAR = lambda: bolts((.24, .52), 4200, [(.06, .30, 1.45, .20, .0030), (.13, .31, 1.75, .19, .0026), (.19, .30, 1.60, .17, .0024), (.05, .20, -1.45, .14, .0026), (.11, .20, -1.70, .16, .0026), (.18, .20, -1.50, .13, .0021)], 5)
BACK_BURN = lambda: bolts((.40, .34), 2600, [(.20 + s * .012, y, pi / 2 - s * a, L, .0022) for s in (1, -1) for y, a, L in ((.05, 1.35, .10), (.10, 1.75, .13), (.16, 1.25, .15), (.22, 1.65, .13), (.27, 1.05, .12))], 23)      # 등뼈 코일에서 가죽으로 번진 번개 자국 (x+.20, y-.06)
_im = {}
def art(k, f):
    if k not in _im: _im[k] = f()
    return _im[k]
def scarred(q, trunk, fine, tone, glow=1.):
    """번개 흉터: 도드라진 분홍빛 살, 굵은 줄기 속이 빛난다"""
    T = np.asarray(tone); q['col'] = mats.mix(q['col'], T * rgb(.70, .36, .40), clamp(fine * .80)); q['col'] = mats.mix(q['col'], T * rgb(.95, 1.25, 1.55), clamp(trunk * .8)); q['h'] = q['h'] + .00045 * fine - .0002 * trunk; q['rough'] = q['rough'] - .10 * fine; e = ICE * (trunk ** 1.3 * 1.15 * glow + .10 * fine * glow)[..., None]; q['emi'] = q.get('emi', 0) + e; return q
def hellmark(q, P, x, y, r, m, tone):
    """헬의 문신: 번개처럼 갈라진 검은 심장. 그 위를 달군 쇠막대로 스스로 지져 도드라진 흉살이 비스듬히 가로지른다. x(보는 쪽 오른쪽), y(위)는 가운데에서 잰 미터, r 은 심장 반지름"""
    T = np.asarray(tone); n = m.fbm(P, 210, 3, 41); n2 = m.fbm(P, 700, 2, 43); X, Y = x / r + .05 * (n - .5), y / r + .05 * (n2 - .5); A, B = X * 1.12, Y * 1.08 + .08; on_ = np.hypot(X, Y) < 2.6
    f = (A * A + B * B - 1) ** 3 - A * A * np.maximum(B, 0) ** 3 + 0 * A; ink = ss(.02, -.07, f) * on_; z = X + .13 * np.sign(sin(Y * 8)) * abs((np.mod(Y * 8 / pi, 1) - .5) * 2) - .05; w = .088 * ss(-1.05, -.1, Y) * ss(.75, .15, Y) + 1e-4; side = m.g(Y - .55 * (X - .05) + .12, 0, .040) * (X > 0) * ss(.62, .2, X); ink = ink * (1 - ss(1.15, .75, abs(z) / w) * (Y < .70)) * (1 - clamp(side * 1.2)); ink = ink * (.80 + .20 * ss(.35, .55, n))
    a = -.52; t = X * cos(a) + Y * sin(a); d = -X * sin(a) + Y * cos(a) - .04 + .06 * sin(t * 2.3) + .12 * (n - .5); hw = .155 * (1 - .35 * ss(.9, 1.7, abs(t))) + .025 * sin(t * 7 + 1); ln = ss(1.80, 1.35, abs(t) + .3 * (n - .5)) * on_; sc = ss(hw * 1.10, hw * .78, abs(d)) * ln; halo = ss(hw * 2.0, hw, abs(d)) * ln; pk = .5 + .5 * sin(t * 21 + 6 * d + 7 * n)
    q['col'] = m.mix(q['col'], rgb(.0120, .0140, .0170), clamp(ink * (1 - .86 * sc) * .94)); q['col'] = m.mix(q['col'], T * rgb(.82, .40, .34), clamp(halo * (1 - sc) * .45)); q['col'] = m.mix(q['col'], T * m.mix(rgb(1.02, .50, .46) + 0 * P, rgb(1.32, .98, .92), pk * .55), clamp(sc * .84)); q['col'] = m.mix(q['col'], T * rgb(.50, .22, .18), clamp(m.g(abs(d), hw, .06) * ln * .60))
    q['h'] = q['h'] + .00085 * sc * (.55 + .45 * pk) - .00035 * m.g(abs(d), hw * 1.12, .09) * ln; q['rough'] = lerp(q['rough'], .30, sc * .75); return q
def _skin(c, b, *a, **k):
    P = c['P']; x = abs(P[..., 0]); my = .6585 + .0045 * ss(.012, .036, x) - .0070 * ss(.036, .060, x); Q = P.copy(); Q[..., 1] += .0012 * (abs(P[..., 1] - my) < .0006) * (x < .07) * (P[..., 2] > .07)      # brow=0 이어도 공용 피부가 눈썹 한가운데에 점선을 남긴다. 그 줄만 비켜 칠한다
    q = _skin0(dict(c, P=Q, lid=c['lid'] * np.where(P[..., 1] < b.eye[1] - .0015, .20, .70)), b, *a, **k); m = mats; x = abs(P[..., 0]); X = P.copy(); X[..., 0] = x; T = np.asarray(TONE)
    an = np.arctan2(P[..., 0], P[..., 2] - .035); u, v = an * .075, P[..., 1] - .36; t, g_ = art('face', FACE_SCAR); s = lambda im: sample(im, u / .30, 1 - v / .36) * ss(.45, .62, an)
    mid = .6560 + .0024 * ss(.012, .042, x) - .0044 * ss(.042, .060, x) + .0024 * ss(0, .02, P[..., 0]); dy = P[..., 1] - mid; wd = .0056 * ss(.004, .018, x) * lerp(1, .40, ss(.034, .062, x)) + 2e-4; fr_ = ss(.0105, .0190, x) * ss(.0590, .0490, x) * (P[..., 2] > .085) * (1 - .92 * m.g(P[..., 0] + .044 + dy * .5, 0, .0022))
    st = noise(np.stack([(x - dy * 1.1) * 560, dy * 60, 0 * x], -1), 1, 7); bw = ss(1.15, .30, abs(dy) / (wd * (.88 + .28 * st))) * fr_ * (.86 + .14 * ss(.25, .60, st)); q['col'] = m.mix(q['col'], rgb(*HAIR) * 1.5, clamp(bw * .88)); q['h'] = q['h'] + .00018 * bw
    q['col'] = q['col'] * (1 + .38 * m.g(x, 0, .0085) * m.g(P[..., 1], .655, .011) * (P[..., 2] > .07))[..., None]      # 미간: 가로등이 위에서 비추면 그늘 때문에 두 눈썹이 이어져 보인다
    hollow = np.exp(-(((X - [.052, .578, .105]) / [.016, .024, .05]) ** 2).sum(-1)); q['col'] = q['col'] * (1 - .30 * hollow)[..., None]                                          # 꺼진 볼
    w_ = (m.fbm(P, 95, 4, 9) - .5); r = np.hypot((abs(an) - .99) * .080, (P[..., 1] - .672) * .80) + w_ * .026; bn = ss(.0170, .0060, r); wr = 1 - abs(m.fbm(P * [1, 1.8, 1], 260, 3, 19) * 2 - 1); q['col'] = m.mix(q['col'], T * rgb(.86, .62, .57) * (.82 + .30 * wr)[..., None], bn * .70); q['col'] = m.mix(q['col'], T * rgb(1.12, 1.02, .98), clamp(bn * ss(.80, .95, wr) * .5)); q['h'] = q['h'] + bn * (.0008 * wr - .0007); q['rough'] = lerp(q['rough'], .40, bn * .6)      # 관자놀이의 전극 화상. 오래되어 쭈글쭈글하게 아물었다
    d = ss(.55, .80, fbm(P, 22, 4, 31)) * .16; q['col'] = m.mix(q['col'], q['col'] * rgb(.55, .50, .46), d)
    q = hellmark(q, P, P[..., 0] + .004, P[..., 1] - .4560, .0205, m, TONE) if (P[..., 1] < .52).any() else q; return scarred(q, s(t), s(g_), TONE, 1.25)
_skin0, mats.skin = mats.skin, _skin

def flesh(c, m):
    P, ao = c['P'], c['ao']; T = np.asarray(TONE); X = P.copy(); X[..., 0] = abs(X[..., 0]); n1 = m.fbm(P, 30, 4, 1); n2 = m.fbm(P, 300, 3, 4); vein = ss(.90, .99, 1 - abs(m.fbm(P * [1, 1, 1], 17, 3, 6) * 2 - 1)); col = T * (.84 + .28 * n1)[..., None]; h = .0003 * (n1 - .5) + .00010 * (n2 - .5) + .0004 * vein; r = .52 + .12 * (n2 - .5)
    col = m.mix(col, T * rgb(.72, .80, .98), vein * .30); wr = ss(.72, .95, 1 - abs(m.noise(P, 420, 2) * 2 - 1)); col = col * (1 - .10 * wr)[..., None]
    for i in range(5):                                                                                 # 마디 주름과 손톱
        for k in 'abc':
            z = BB[f'f{i}{k}L']; q = (X - z.p) @ z.R; j = np.exp(-(np.linalg.norm(q, axis=-1) / .011) ** 4); col = m.mix(col, T * rgb(1.0, .62, .60), clamp(j * .45 * (q[..., 0] > 0))); h = h - .0004 * j * (sin(q[..., 1] / .0030 * 2 * pi) > .3) * (q[..., 0] > 0)
            if k == 'c': tip = NAIL[i]; nl = np.sqrt(((q[..., 1] + tip * .66) / (tip * .30)) ** 2 + (q[..., 2] / .0046) ** 2); on_ = (q[..., 0] > .001) & (np.linalg.norm(q, axis=-1) < .035); nk = ss(1.05, .85, nl) * on_; col = m.mix(col, T * rgb(1.18, 1.02, 1.0), nk * .7); r = r - .22 * nk; h = h + .0003 * nk; col = m.mix(col, T * .25, clamp(m.g(nl, 1.08, .10) * on_ * .7))
    dirt = ss(.45, .75, m.fbm(P, 26, 4, 9)) * .45 + clamp((.62 - ao) * 1.2); col = m.mix(col, T * rgb(.26, .22, .20), clamp(dirt * .8)); col = col * (.55 + .45 * ss(.1, .85, ao))[..., None]; return dict(col=col, rough=r + .15 * dirt, metal=0 * n1, h=h)
NAIL = {}; MARK = (1.15, .2455)      # 팔 문신 자리: (둘레각, 어깨에서 잰 길이)
def armscar(P, m):
    """맨팔 흉터: 어깨에서 손끝까지 편 좌표(둘레, 길이)"""
    a = P[..., 0] > 0; u = BB['shL']; f = BB['elL']; q, r = (P - u.p) @ u.R, (P - f.p) @ f.R; s = np.where(r[..., 1] < 0, .29 - r[..., 1], -q[..., 1]); th = np.where(r[..., 1] < 0, np.arctan2(r[..., 0], r[..., 2]), np.arctan2(q[..., 0], q[..., 2])); x = np.mod(th + 1.2, 2 * pi) * .036; t, g_ = art('arm', ARM_SCAR); f_ = lambda im: sample(im, x / .24, clamp((s - .12) / .52, 0, 1)) * a; X_, Y_ = (th - MARK[0]) * .041, MARK[1] - s; k = 1 - .92 * np.exp(-(np.hypot(X_, Y_) / .030) ** 6); return f_(t) * k, f_(g_) * k, np.where(a, X_, 9.), Y_

def weave_(c, m, tint, f=.0034, amp=.00026):
    """능직 결과 잔주름"""
    P, N = c['P'], c['N']; n1 = m.fbm(P, 13, 4, 2); n2 = m.fbm(P, 80, 3, 6); n3 = m.fbm(P, 420, 2, 9); s = np.where(abs(N[..., 0]) > .7, P[..., 2], P[..., 0]); w = .5 + .5 * sin((s + P[..., 1]) * 2 * pi / f + 1.5 * n2) * (.7 + .3 * sin((s - P[..., 1]) * 2 * pi / (f * .55)))
    cr = ss(.66, .94, 1 - abs(m.fbm(P * [1, .62, 1], 19, 3, 12) * 2 - 1)); col = np.asarray(tint) * (.80 + .30 * n1 + .16 * (w - .5) + .16 * (n3 - .5) + .10 * cr)[..., None]
    return dict(col=col, rough=.86 - .05 * cr + .05 * (n3 - .5), metal=0 * n1, h=amp * w + .0014 * (m.fbm(P * [1, .55, 1], 17, 3, 3) - .5) + .0005 * cr + .0002 * (n3 - .5)), n1, n2, cr
def hideof(c, m, tint, rough, edge=1.):
    """몸에 붙는 가죽: 큰 얼룩 없이 결과 잔금, 닳아 밝아진 모서리만"""
    P, d, ao = c['P'], np.maximum(c['d'], 0), c['ao']; T = np.asarray(tint); n1 = m.fbm(P, 24, 4, 4); n2 = m.fbm(P, 120, 3, 7); cell = abs(noise(P, 330, 1) - .5) + abs(noise(P, 410, 2) - .5); pore = ss(.22, .05, cell); cr = ss(.82, .97, 1 - abs(m.fbm(P * [1, .7, 1], 30, 4, 15) * 2 - 1)); w = clamp(ss(.0060, .0, d + (n2 - .5) * .007) * edge + .35 * cr * ss(.4, .7, n1))
    col = T * (.78 + .44 * n1 - .28 * pore)[..., None]; col = m.mix(col, T * 2.6 + .018, w * .62); col = m.mix(col, T * .25, clamp((.62 - ao) * 1.5)); return dict(col=col, rough=rough + .12 * (n1 - .5) + .12 * pore + .08 * w, metal=0 * n1, h=-.00020 * pore - .00030 * cr + .0009 * (m.fbm(P * [1, .6, 1], 20, 3, 5) - .5))
def material(mt, c, m):
    P, d, ao = c['P'], c['d'], c['ao']; sh = (.42 + .58 * ss(.12, .88, ao))[..., None]; n = m.fbm(P, 40, 4, 14)
    if mt == 'jleather': return hideof(c, m, COAL, .40)
    if mt == 'knit':                                                    # 골지 셔츠. 죄수복의 굵은 가로줄이 옅게 남았다
        q, n1, n2, cr = weave_(c, m, ASH, .0030, .0001); s = np.arctan2(P[..., 0], P[..., 2]) * .13; rb = .5 + .5 * sin(s / .0052 * 2 * pi); q['h'] += .00050 * rb; q['col'] = q['col'] * (.80 + .28 * rb)[..., None]; bar = ss(-.25, .25, sin((P[..., 1] + .004 * sin(s * 30)) / .052 * 2 * pi)); q['col'] = m.mix(q['col'], ASH * .40, bar * .75); e = ss(.007, 0, d + (n2 - .5) * .008); q['col'] = m.mix(q['col'], ASH * 1.7, e * .5); q['col'] *= sh; return q
    if mt == 'wool': q, n1, n2, cr = weave_(c, m, SLATE, .0040, .0003); low = ss(-.62, -.86, P[..., 1]); q['col'] = m.mix(q['col'], SLATE * 1.8 + .006, cr * .30); q['col'] = m.mix(q['col'], rgb(.050, .044, .038), clamp(low * (.10 + .4 * n1))); q['col'] *= sh; return q
    if mt == 'strap': q = m.strap(c); q['col'] = q['col'] * rgb(1.75, 1.52, 1.40) + rgb(.006, .003, .002); q['rough'] = q['rough'] - .02; return q
    if mt == 'hide': return m.leather(c, (.034, .026, .022), .46)
    if mt == 'fgl': return hideof(c, m, (.024, .023, .025), .46)
    if mt == 'boot': return m.leather(c, (.023, .021, .021), .42)
    if mt == 'grip': k = ss(.44, .50, c['v']); q = m.steel(c, .16, .5, border=False); q['col'] = m.mix(q['col'], rgb(.020, .075, .190) * (.7 + .6 * n)[..., None], k); q['metal'] = q['metal'] * (1 - k); q['rough'] = lerp(q['rough'], .5, k); return q
    if mt == 'iron':
        q = m.steel(c, .105, .50, (.94, .97, 1.), border=False); r = ss(.60, .84, m.fbm(P, 60, 4, 21)); q['col'] = m.mix(q['col'], rgb(.110, .046, .020) * (.6 + .8 * n)[..., None], r * .45); q['metal'] = q['metal'] * (1 - .5 * r); q['rough'] = clamp(q['rough'] + .16 * r, .05, 1); return q
    if mt == 'copper':
        k = ss(.50, .80, m.fbm(P, 90, 3, 7)); v = clamp(ss(.62, .25, ao) * .6 + ss(.70, .86, m.fbm(P, 55, 4, 19)) * .35); col = m.mix(rgb(.70, .320, .165) + 0 * P, rgb(.26, .105, .055), k * .75); col = m.mix(col, rgb(.080, .150, .130) * (.6 + .7 * n)[..., None], v * .60); return dict(col=col, rough=.26 + .20 * k + .3 * v, metal=1 - .7 * v, h=.0002 * k)
    if mt == 'glow':
        a_ = c['u'] * 2 * pi; w_ = np.mod(a_ * 3 + 5.0 * m.fbm(P * [1, .5, 1], 55, 3, 3) * 2 + pi, 2 * pi) - pi; f = ss(.62, .10, abs(w_)); k = .45 + .55 * m.fbm(P, 60, 2, 3); return dict(col=rgb(.015, .03, .06) + 0 * P, rough=.30 + 0 * n, metal=0 * n, h=0 * n, emi=ICE * (.60 + 1.35 * k)[..., None] + rgb(.04, .20, .30) * f[..., None])
    if mt == 'arcglow':
        k = ss(.80, .97, 1 - abs(m.fbm(P, 60, 3, 8) * 2 - 1)); q = m.leather(c, (.030, .024, .022), .5, st=False); q['emi'] = ICE * (.45 + 1.15 * k)[..., None]; return q
    if mt == 'cable': b_ = .5 + .5 * sin((c['v'] * c['H'] / .0042 + c['u'] * 3) * 2 * pi) * sin((c['v'] * c['H'] / .0042 - c['u'] * 3) * 2 * pi); return dict(col=rgb(.026, .026, .030) * (.5 + .9 * b_)[..., None], rough=.7 + 0 * n, metal=0 * n, h=.0003 * b_)
    if mt == 'cord': b_ = .5 + .5 * sin((c['v'] * c['H'] / .005 + c['u'] * 2) * 2 * pi); return dict(col=rgb(.110, .100, .090) * (.45 + .8 * b_)[..., None] * sh, rough=.9 + 0 * n, metal=0 * n, h=.0004 * b_)
    if mt == 'satin': s = m.fbm(P * [1, .4, 1], 70, 3, 6); qx, qy = (P[..., 0] + P[..., 1]) / .016, (P[..., 0] - P[..., 1]) / .016; ql = np.minimum(abs(sin(qx * pi)), abs(sin(qy * pi))); return dict(col=rgb(.007, .036, .155) * (.55 + .75 * s)[..., None] * (.55 + .45 * ss(.02, .22, ql))[..., None], rough=.40 + .15 * s, metal=0 * s, h=.0012 * ql ** .5 + .0004 * s, emi=ICE * (.055 + .05 * s)[..., None])      # 누빈 짙은 전기 푸른 안감
    if mt == 'liner': return dict(col=rgb(.016, .014, .013) * (.6 + .8 * n)[..., None], rough=.95 + 0 * n, metal=0 * n, h=0 * n)
    if mt == 'flesh': q = flesh(c, m); q['emi'] = np.zeros(P.shape); t, g_, x, y = armscar(P, m); return scarred(hellmark(q, P, x, y, .0215, m, TONE), t, g_, TONE, 1.2)
    if mt == 'hairbase': s = m.noise(P * [420, 420, 34], 1, 3); return dict(col=rgb(*HAIR) * (.30 + 1.3 * s * s)[..., None], rough=.62 + .2 * s, metal=0 * s, h=.0016 * s)
    if mt in ('wethair', 'bleach'):
        s = m.noise(np.stack([c['u'] * 34, c['v'] * 1.5, 0 * n], -1), 1, 3); s2 = m.noise(np.stack([c['u'] * 90, c['v'] * 3, 0 * n], -1), 1, 5); k = .5 + 2.4 * s * s2; T = rgb(*HAIR) + 0 * P
        if mt == 'bleach': k = .55 + .9 * s * s2; T = m.mix(rgb(.110, .092, .074) + 0 * P, rgb(.400, .415, .430), ss(.10, .55, c['v'] + .10 * (s - .5)))      # 뿌리는 어둡고 끝으로 잿빛이 돈다
        return dict(col=T * k[..., None], rough=.62 + .24 * s2, metal=0 * s, h=.0026 * s + .0012 * s2)
    raise ValueError(mt)

def finish(out, c, pid, parts, m):
    """그림을 40만 텍셀씩 나눠 칠한다. 한꺼번에 칠하면 기억장치를 몇 GB 쓴다"""
    ix = np.flatnonzero(pid >= 0); flat = lambda a: a.reshape(pid.size, *a.shape[2:])
    for i in np.array_split(ix, max(1, len(ix) // 400000)):
        o = {k: flat(a)[i] for k, a in out.items()}; _finish(o, {k: flat(a)[i] for k, a in c.items()}, pid.ravel()[i], parts, m)
        for k, a in out.items(): flat(a)[i] = o[k]
def _finish(out, c, pid, parts, m):
    """부품 고유의 그림: 재단선과 박음질, 등의 수감 번호와 번개 자국, 지퍼 이, 바지 옆줄, 꼬리의 빛줄, 군화"""
    name = np.array([p.name for p in parts]); P = c['P']; d = c['d']; g = m.g; u, v, L, H, su, sv = (np.nan_to_num(c[k]) for k in ('u', 'v', 'L', 'H', 'su', 'sv')); n = m.fbm(P, 45, 3, 2)
    of = lambda *pre: np.isin(pid, [i for i, q in enumerate(name) if q.startswith(pre) and not q.endswith(('_in', '_hem'))]).astype(float); TH = (.085, .088, .098)
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; A = of('jacketarm'); J = of('jacket') - A; bk = ss(-.02, -.05, z); fr = ss(.02, .05, z); side = (1 - bk) * (1 - fr)
    # ── 재킷 재단선: 등 멍에와 옆판, 앞 옆판, 소매 둘레. 두 줄 박음질
    m.seam(out, c, J * bk, y - .388 + .10 * abs(x) ** 1.2, x, .0045, TH); m.seam(out, c, J * bk * (y < .384), abs(x) - .172 + .28 * abs(y - .30), y, .0045, TH); m.seam(out, c, J * fr * (y < .37), abs(x) - .118 + .10 * (y - .2), y, .0045, TH); m.seam(out, c, J * fr, y - .372 + .20 * abs(x), x, .0045, TH); m.seam(out, c, J * side * (y < .28), z - .005, y, .0040, TH)
    X = P.copy(); X[..., 0] = abs(X[..., 0]); q = (X - BB['shL'].p) @ BB['shL'].R; s_ = -q[..., 1]; m.seam(out, c, of('jacket') * (np.hypot(q[..., 0], q[..., 2]) < .13), s_ - .024, np.arctan2(q[..., 0], q[..., 2]) * .06, .0045, TH); e = (X - BB['elL'].p) @ BB['elL'].R; m.seam(out, c, A * ss(.05, .07, s_), np.where(s_ < .29, q[..., 2] + .012, e[..., 2] + .006) + 9 * (q[..., 0] > .02) * (s_ < .29) + 9 * (e[..., 0] > .02) * (s_ >= .29), s_, .0040, TH)
    eb = A * (x < 0) * bump(e[..., 1], .006, .040) ** .5 * ss(.010, -.012, e[..., 2]); out['h'] += .0022 * abs(sin(e[..., 1] / .0125 * pi)) * eb; out['col'] = m.mix(out['col'], out['col'] * .40, clamp(eb * ss(.45, .10, abs(sin(e[..., 1] / .0125 * pi))) * .8))      # 팔꿈치 누빔 골
    # ── 닳아 밝아진 가죽: 모서리, 어깨 솔기, 등 멍에
    wn = m.fbm(P, 75, 3, 81) - .5; w2 = m.fbm(P, 260, 2, 82); sh_ = of('jacket') * (np.hypot(q[..., 0], q[..., 2]) < .13); wr = np.maximum(of('jacket', 'shpad', 'lapel', 'collar', 'jband', 'loose') * ss(.0080, .0016, d + wn * .012), np.maximum(sh_ * ss(.0085, .0020, abs(s_ - .024) + wn * .014), J * bk * ss(.0060, .0010, abs(y - .388 + .10 * abs(x) ** 1.2) + wn * .014) * .8)) * clamp(.25 + 1.1 * w2); out['col'] = m.mix(out['col'], rgb(.265, .205, .150) * (.75 + .5 * w2)[..., None], clamp(wr * .80)); out['rough'] = lerp(out['rough'], .58, clamp(wr) * .7)
    # ── 가슴의 비스듬한 지퍼 주머니
    a_ = -.42; px, py = (x + .108) * cos(a_) + (y - .262) * sin(a_), -(x + .108) * sin(a_) + (y - .262) * cos(a_); k = J * fr * ss(.044, .042, abs(px)); m.groove(out, c, k, abs(py) - .0045, .0010, .0010, .7, .3); tk = k * ss(.0032, .0026, abs(py)) * (.45 + .55 * (np.mod(px / .0030, 1) > .45)); out['col'] = m.mix(out['col'], rgb(.62, .30, .16), clamp(tk * .85)); out['metal'] = lerp(out['metal'], 1., tk * .9); out['rough'] = lerp(out['rough'], .30, tk)
    zp = of('zip'); tk = zp * (.35 + .65 * (np.mod(sv / .0032, 1) > .42)); out['h'] += .0008 * tk; out['col'] = m.mix(out['col'] * .30, out['col'], np.where(zp > 0, tk, 1.))
    k = of('shpad'); m.seam(out, c, k, np.minimum(v, 1 - v) * H - .0075, su, 0, w=.0012); st = m.stitch(su, np.minimum(v, 1 - v) * H, .0105, .0080, .0010) * k; out['h'] += .0006 * st; out['col'] = m.mix(out['col'], rgb(*TH), clamp(st * .8))
    k = of('lapel', 'collar', 'jband', 'ztape'); st = m.stitch(m.along(c), d, .0065, .0080, .0010) * k; out['h'] += .0007 * st - .0007 * g(d, .0065, .0020) * k; out['col'] = m.mix(out['col'], rgb(*TH), clamp(st * .85)); k = of('lapel'); out['col'] = out['col'] * (1 + .35 * k)[..., None]
    # ── 등뼈 코일 둘레: 그을음과 가죽으로 번진 번개 자국. 코일 가까이만 아직 빛이 남았다
    t, f_ = art('back', BACK_BURN); w_ = lambda im: sample(im, (-x + .20) / .40, 1 - (y - .06) / .34) * J * bk; t, f_ = w_(t), w_(f_); so = J * bk * ss(.060, .018, abs(x) + (m.fbm(P, 30, 3, 71) - .5) * .05) * ss(.05, .09, y) * ss(.40, .36, y); out['col'] = m.mix(out['col'], rgb(.008, .007, .007), clamp(so * .75))
    def stamp(k, ch, X_, Y_, cx, cy, h, w, amt, col):
        i = sample(art('d' + ch, lambda: digit(ch)), (X_ - cx) / w + .5, .5 - (Y_ - cy) / h) * k; wn = clamp(ss(.30, .52, m.fbm(P, 58, 4, 51) + .12) * (1 - .60 * ss(.62, .72, m.fbm(P, 130, 3, 52))) * (1 - .55 * ss(.86, .97, 1 - abs(m.fbm(P, 34, 4, 15) * 2 - 1)))); out['col'] = m.mix(out['col'], rgb(*col) * (.82 + .36 * n)[..., None], clamp(i * amt * wn)); out['rough'] = lerp(out['rough'], .72, i * wn * .8); out['h'] += .00016 * i * wn
    for ch, cx in zip('0413', (-.142, -.078, .078, .142)): stamp(J * bk, ch, -x, y, cx, .262, .172, .058, .94, (.610, .590, .530))
    out['col'] = m.mix(out['col'], rgb(.150, .070, .040), clamp(f_ * .50)); out['h'] -= .0005 * f_; out['emi'] += ICE * (t ** 1.2 * ss(.135, .030, abs(x)) * 1.25)[..., None]
    out['col'] = m.mix(out['col'], out['col'] * .45, clamp(of('shirt') * ss(.055, .02, np.hypot(x, y - .228)) * .8))
    # ── 바지: 바랜 옆줄, 솔기, 무릎 누빔, 뒷주머니
    k = of('pants'); h_, kn = BB['hipL'], BB['knL']; q1, q2 = (X - h_.p) @ h_.R, (X - kn.p) @ kn.R; up = ss(-.42, -.40, q1[..., 1]); zz = q1[..., 2] * up + q2[..., 2] * (1 - up); xo = (q1[..., 0] * up + q2[..., 0] * (1 - up)) > 0; st = k * xo * ss(.0105, .0090, abs(zz + .004)); wn = .55 + .6 * m.fbm(P, 40, 4, 61); out['col'] = m.mix(out['col'], rgb(.300, .295, .275) * (.6 + .6 * n)[..., None], clamp(st * wn * .85)); m.seam(out, c, k * xo, abs(zz + .004) - .0105, y, 0, w=.0010); m.seam(out, c, k * (1 - xo), zz, y, .0040, TH)
    X_ = P.copy(); X_[..., 0] = x_ = abs(P[..., 0]); w1 = 1 - abs(m.fbm(X_ * [1, 1.9, 1], 34, 4, 77) * 2 - 1); cr = k * ss(.80, .96, w1) * ss(.25, -.05, q2[..., 1]); out['h'] += .0016 * cr; out['col'] = m.mix(out['col'], out['col'] * 1.55 + .004, cr * .45); kp = of('kneepad'); st = m.stitch(m.along(c), d, .0060, .0080, .0010) * kp; out['h'] += .0006 * st; out['col'] = m.mix(out['col'], rgb(*TH), clamp(st * .85)); rb = abs(sin(v * 5 * pi)); out['col'] = m.mix(out['col'], out['col'] * .40, clamp(kp * ss(.42, .08, rb) * ss(.06, .12, v) * ss(.94, .88, v) * .8))
    pk = k * (z < -.03); pd = np.minimum(.034 - abs(abs(x) - .072), np.minimum(-.018 - y, y + .098 - .20 * np.maximum(0, .010 - abs(abs(x) - .072)))); m.seam(out, c, pk * (pd > -.006), pd, x + y, .0040, TH)
    # ── 가죽띠 구멍과 꼬리의 빛줄
    k = of('st') * (c['hw'] > .008); top = c['q1'] > .002; r = np.hypot(np.mod(sv, .030) - .015, c['q0']); k = k * (v > .84); ho = k * top * ss(.0032, .0024, r); out['col'] = m.mix(out['col'], rgb(.010, .007, .005), ho); out['h'] -= .0012 * ho; rr = k * top * g(r, .0044, .0008); out['col'] = m.mix(out['col'], rgb(.50, .25, .13), rr * .8); out['metal'] = lerp(out['metal'], 1., rr * .8)
    k = of('loose'); st = m.stitch(m.along(c), d, .0085, .0080, .0010) * k; out['h'] += .0007 * st - .0007 * g(d, .0085, .0020) * k; out['col'] = m.mix(out['col'], rgb(*TH), clamp(st * .85)); eg = k * ss(.0022, .0010, abs(d - .0040)) * ss(.25, .95, v) * (.45 + .55 * noise(P * [0, 1, 0], 70, 3)); out['emi'] += ICE * (eg * .55)[..., None]
    # ── 전극 판의 홈과 나사
    k = of('vamb'); sl = k * ss(.060, .040, abs(u - .5)) * ss(.13, .18, v) * ss(.87, .82, v); out['emi'] += ICE * (sl * (.55 + .5 * noise(P, 160, 3)))[..., None]; out['col'] = m.mix(out['col'], rgb(.02, .04, .08), sl); m.bolts(out, c, k, u, v, [(a, b_) for a in (.16, .84) for b_ in (.16, .84)], .035, (.55, .28, .15)); k = of('hplate'); m.groove(out, c, k, d - .0042, .0008, .0008); cs = k * ss(.0022, .0014, abs((u - .5) * L)) * ss(.0075, .0095, d); out['emi'] += ICE * (cs * .8)[..., None]; cu = k * ss(.0052, .0044, abs((u - .5) * L)) * ss(.0055, .0070, d); out['col'] = m.mix(out['col'], rgb(.56, .27, .145), cu * (1 - cs)); k = of('plate'); m.bolts(out, c, k, (u - .5) * L, (v - .5) * H, [(.019, 0), (-.019, 0)], .0030, (.60, .30, .16))
    k = of('lock') * (c['N'][..., 2] > .8) * (P[..., 2] > .10); lx, ly = x, y - .228; kr = np.hypot(lx, ly + .001); slot = np.minimum(np.maximum(abs(lx) - .0016, abs(ly + .0065) - .0060), kr - .0036); es = kr - .0125; out['col'] = m.mix(out['col'], rgb(.50, .235, .12), k * ss(.0006, -.0006, es)); out['h'] += .0009 * k * ss(.0006, -.0008, es); m.groove(out, c, k, es, .0009, .0008); ho = k * ss(.0005, -.0005, slot); cr = k * ss(.0011, .0004, abs(lx - .0035 - .62 * np.maximum(ly, 0) - .0022 * (abs(np.mod(ly / .0075, 1) - .5) * 4 - 1))) * (ly > .003); out['col'] = m.mix(out['col'], rgb(.004, .004, .005), clamp(ho + cr)); out['h'] -= .0025 * clamp(ho + cr); m.bolts(out, c, k, lx, ly, [(a, b_) for a in (-.0195, .0195) for b_ in (-.0165, .0165)], .0026, (.55, .28, .15))
    k = of('fglove') * g(d, .0040, .0009); out['h'] -= .0007 * k; out['col'] = m.mix(out['col'], out['col'] * .40, clamp(k * .8))      # 장갑 구멍의 눌린 단
    # ── 부츠
    k = of('shaft'); m.seam(out, c, k * ss(.0, .02, v), np.minimum(abs(u - .27), abs(u - .73)) * L, sv, .0040, TH); tg = k * ss(.024, .022, abs(u - .5) * L) * ss(0, .02, v); out['col'] = m.mix(out['col'], out['col'] * .45, tg * .8); out['h'] -= .0010 * tg; m.bolts(out, c, k, (u - .5) * L, sv, [(s * .0265, .022 + i * .0235) for s in (1, -1) for i in range(4)], .0034, (.42, .24, .15))
    k = of('vamp'); e_ = np.minimum(su, L - su); m.seam(out, c, k, e_ - .0085, sv, 0); m.seam(out, c, k * ss(.02, .03, e_), sv - .115, su, .0042, TH); out['col'] = m.mix(out['col'], out['col'] * .55, clamp(k * ss(.016, .003, e_)))
    k = of('sole'); s_ = u * L; lug = ss(.30, .42, abs(np.mod(s_ / .0165, 1) - .5)); out['h'] -= .0030 * lug * k * ss(.62, .48, v); out['col'] = m.mix(out['col'], out['col'] * .35, clamp(lug * k * ss(.62, .48, v) * .8))
