"""구운 입체에 색과 때를 입혀 그림으로 낸다. 색은 선형 값으로 다룬다. 건물 색은 게임이 곱하므로 밝은 무채색에 가깝게 둔다"""
from bake import *
from shapes import BASE, BODY, TRIM, FRAME, GLASS, METAL, DARK, PATCH, TAR, PAINT, GOLD, IRON, U
from PIL import Image
C = lambda *a: np.array(a, F4); mix = lambda a, b, t: a + (b - a) * np.clip(t, 0, 1)[..., None]
def blur(a, r):
    """이어 붙는 흐리기(상자 세 번)"""
    for ax in (0, 1):
        for _ in range(3): c = np.cumsum(np.concatenate([a.take(range(-r - 1, 0), ax), a, a.take(range(r), ax)], ax), ax, dtype=np.float64); n = a.shape[ax]; a = ((c.take(range(2 * r + 1, 2 * r + 1 + n), ax) - c.take(range(0, n), ax)) / (2 * r + 1)).astype(F4)
    return a
class Q:
    """타일 하나: 좌표, 높이, 재질 자리, 위에서 드리우는 그늘, 빗물이 흐른 자국"""
    def __init__(s, name):
        d = np.load(os.path.join(CACHE, name + '.npz')); s.W, s.H = float(d['W']), float(d['H']); s.z = d['z']; s.mat = d['mat']; s.rnd = d['rnd'].astype(F4); s.N = d['nor'].astype(F4) * 2 - 1; s.ao = clamp(d['ao'].astype(F4)); s.E = clamp((1 - d['edge'].astype(F4)) / .22); h, w = s.z.shape; s.pm = w / s.W; s.x, s.y = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); s.x = s.x.astype(F4); s.y = s.y.astype(F4); s.h = np.zeros_like(s.z); s.up = clamp(s.N[..., 1])
    def is_(s, *m): return np.isin(s.mat, m)
    def f(s, a, b=None, o=4, seed=0): return fbm(s.x, s.y, a, b, o, seed)
    def shade(s):
        q = np.zeros_like(s.z)
        for k in (2, 4, 8, 16, 32, 64, 110): q = np.maximum(q, clamp((np.roll(s.z, -k, 0) - s.z) * s.pm / k * 1.1 - .1))
        return blur(q, 2)
    def flow(s, L=1.1, seed=1):
        lane = ss(.42, .75, fbm(s.x[0], s.x[0] * 0, 170, 1, 3, seed)) * .8 + .2; src = clamp((np.roll(s.z, -4, 0) - s.z) / .07) * lane; src = np.maximum(src, clamp((s.z - np.roll(s.z, 4, 0)) / .07) * lane * .8); dec = np.exp(-1 / (L * s.pm * (.35 + lane))); f = np.zeros(s.z.shape[1], F4); o = np.zeros_like(s.z)
        for _ in (0, 1):
            for r in range(len(s.z) - 1, -1, -1): f = np.maximum(f * dec, src[r]); o[r] = f
        return blur(o, 1) * (.55 + .9 * s.f(40, 5, 3, 21))
    def out(s, col, r, dirt, k=1, a=None):
        """k 배로 줄여 색, 법선, 그늘 그림으로"""
        dx = (np.roll(s.h, -1, 1) - np.roll(s.h, 1, 1)) * s.pm / 2; dy = (np.roll(s.h, -1, 0) - np.roll(s.h, 1, 0)) * s.pm / 2; n = s.N / np.maximum(s.N[..., 2:], .25); n = np.stack([n[..., 0] - dx, n[..., 1] - dy, np.ones_like(dx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); dn = lambda q: q.reshape(q.shape[0] // k, k, q.shape[1] // k, k, *q.shape[2:]).mean((1, 3)); n = dn(n); n /= np.linalg.norm(n, axis=-1, keepdims=True); o = dict(c=dn(clamp(col)), n=n, r=dn(clamp(r)), ao=dn(clamp(s.ao)), d=dn(clamp(dirt)))
        if a is not None: o['a'] = dn(clamp(a))
        return o
def level(col, m, target, pull=1.):
    """m 자리의 평균 색을 예전 그림에 맞춰 도시의 밝기를 지킨다"""
    return np.where(m[..., None], col * (C(*target) / col[m].mean(0)) ** pull, col)
def glassy(s, col, r, tint=(.026, .035, .066)):
    g = s.is_(GLASS); v = (.75 + .5 * s.rnd) * (1 + .5 * (s.f(5, 3, 2, 31) - .5)); col = np.where(g[..., None], C(*tint) * v[..., None], col); s.h = np.where(g, .0016 * s.f(14, 9, 2, 33) + .004 * s.f(5, 5, 1, 34), s.h); return col, np.where(g, .008, r)
def grime(s, m=1.): f = s.flow(); ledge = blur(clamp(s.up * 1.4) * (s.z > .01), 3); return clamp(.95 * f * (s.z < .06) + .85 * ss(.95, .35, s.ao) + .5 * ledge) * ~s.is_(GLASS) * m, f

def brick():
    s = Q('brick'); b, t, f = s.is_(BODY), s.is_(TRIM), s.is_(FRAME); n1, n2, n3 = s.f(24, seed=1), s.f(150, o=3, seed=2), s.f(420, o=2, seed=3); k = s.rnd * 997 % 1; k2 = s.rnd * 331 % 1
    pal = np.array([(1.02, .80, .70), (1.12, .86, .70), (.88, .68, .62), (1.1, .95, .80), (.60, .52, .53), (.97, .74, .64)], F4)[np.searchsorted([.30, .52, .70, .82, .91], k)]; v = .70 + .56 * k2 + .22 * (n1 - .5) + .55 * (n2 - .5); col = pal * v[..., None]; col = mix(col, col * 1.25 + .05, s.E * .5); pit = ss(.66, .76, n3 * .6 + n2 * .45) * b; col = mix(col, col * .55, pit * .6); lime = ss(.60, .78, s.f(18, 30, 4, 7)) * ss(.4, .7, n2); col = mix(col, C(.95, .92, .88), lime * .22)
    mor = C(.86, .84, .80) * (.72 + .5 * n2)[..., None]; s.ao = np.where(s.is_(BASE), .35 + .65 * s.ao, s.ao); col = np.where(b[..., None], col, mor); col = level(col, b | s.is_(BASE), (.46, .335, .275)); st = C(.80, .75, .68) * (.80 + .16 * s.rnd + .3 * (n1 - .5) + .3 * (n2 - .5))[..., None]; st = mix(st, st * 1.15 + .02, s.E * .5); st = mix(st, st * .6, ss(.62, .7, n3 * .5 + n2 * .55) * .5); col = np.where(t[..., None], st, col)
    pt = C(.27, .22, .19) * (.8 + .45 * s.f(60, 500, 2, 9))[..., None]; peel = ss(.62, .68, n2 * .7 + s.f(30, 90, 3, 10) * .4 + s.E * .06); pt = mix(pt, C(.40, .34, .27), peel * .6); col = np.where(f[..., None], pt, col); col = np.where(s.is_(DARK)[..., None], .02, col)
    r = np.where(b, .86 + .1 * (n2 - .5), np.where(t, .76, np.where(f, .6 + .2 * peel, .92))); s.h += b * (.0011 * (n2 - .5) - .0011 * pit + .0004 * (n3 - .5)) + t * (.0009 * (n2 - .5) + .0003 * (n3 - .5)) + s.is_(BASE) * .0014 * (n3 - .5) - f * .0006 * peel; d, fl = grime(s); s.ao *= 1 - .5 * s.shade(); col, r = glassy(s, col, r); return s.out(col, r, d)

def stone():
    s = Q('stone'); b, t, f = s.is_(BODY), s.is_(TRIM), s.is_(FRAME); n1, n2, n3 = s.f(16, seed=1), s.f(110, o=3, seed=2), s.f(400, o=2, seed=3); k = s.rnd * 733 % 1; bed = s.f(6, 130, 4, 5); pit = ss(.66, .76, s.f(110, 300, 3, 15)) * ss(.40, .62, s.f(20, seed=8))
    v = .74 + .44 * k + .34 * (n1 - .5) + .34 * (n2 - .5) + .30 * (bed - .5); hue = lerp(C(1.0, .955, .87), C(.97, .97, .95), (s.rnd * 211 % 1)[..., None]); col = hue * v[..., None]; col = mix(col, col * 1.12 + .03, s.E * .55); col = mix(col, col * .5, pit * .7); iron = ss(.60, .74, s.f(9, 12, 4, 12)) * ss(.45, .7, bed); col = mix(col, col * C(1.0, .80, .58), iron * .45); col = np.where(s.is_(BASE)[..., None], C(.42, .39, .35) * (.7 + .6 * n2)[..., None], col); col = level(col, b | s.is_(BASE), (.70, .665, .60))
    st = C(.88, .85, .77) * (.82 + .16 * s.rnd + .3 * (n1 - .5) + .26 * (n2 - .5))[..., None]; st = mix(st, st * 1.1 + .02, s.E * .5); st = mix(st, st * .6, ss(.62, .7, n3 * .5 + n2 * .55) * .5); col = np.where(t[..., None], st, col); pt = C(.15, .135, .12) * (.75 + .5 * s.f(60, 400, 2, 9))[..., None]; col = np.where(f[..., None], pt, col); col = np.where(s.is_(DARK)[..., None], .02, col)
    r = np.where(b, .80 + .1 * (n2 - .5), np.where(t, .745, np.where(f, .5, .9))); s.h += b * (.0022 * (n2 - .5) + .0008 * (bed - .5) - .003 * pit + .0004 * (n3 - .5)) + t * (.0010 * (n2 - .5) + .0003 * (n3 - .5)); d, fl = grime(s); s.ao *= 1 - .5 * s.shade(); col, r = glassy(s, col, r); return s.out(col, r, d)

def conc():
    s = Q('conc'); b, t, m = s.is_(BODY), s.is_(TRIM), s.is_(METAL); n1, n2, n3 = s.f(10, seed=1), s.f(120, o=3, seed=2), s.f(420, o=2, seed=3); y = s.y * 8 / .125; bd = np.random.default_rng(4).random(64, F4)[np.floor(y).astype(int) % 64]; gr = s.f(8, 380, 3, 5); d1, _, dk = cells(s.x, s.y, 210, 3); bug = ss(.34, .16, d1) * (dk > .82)
    v = .74 + .30 * bd + .50 * (n1 - .5) + .24 * (n2 - .5) + .26 * (gr - .5); col = C(1., .985, .96) * v[..., None]; col = mix(col, col * .45, bug * .75); lime = ss(.62, .78, s.f(30, 5, 4, 7)); col = mix(col, C(1., .99, .97), lime * .25); a = s.x * 256 % 128; w = 128 - s.y * 256 % 128; hole = 0; run = 0
    for i, j in ((16, 111), (64, 111), (112, 111), (16, 14), (64, 14), (112, 14)): e = np.hypot(a - i, w - j) * U; hole = np.maximum(hole, ss(.034, .024, e)); dy = (w - j) % 128 * U; run = np.maximum(run, ss(.03, .0, abs(a - i) * U + .012 * (n2 - .5)) * np.exp(-dy / .22) * (dy < 1.2))
    col = mix(col, col * .3, hole * .8); col = mix(col, col * C(.75, .52, .36), run * .55 * ss(.3, .6, n2)); col = level(col, b, (.70, .69, .67)); st = C(.80, .79, .76) * (.82 + .34 * (n1 - .5) + .3 * (n2 - .5))[..., None]; col = np.where(t[..., None], mix(st, st * 1.1, s.E * .5), col); mt = C(.085, .08, .078) * (.8 + .4 * n2)[..., None]; col = np.where(m[..., None], mix(mt, mt * 2.2, s.E * .5), col); col = np.where(s.is_(DARK)[..., None], .02, col)
    r = np.where(b, .87 + .1 * (n2 - .5), np.where(t, .8, .42)); s.h += b * (.0008 * (n2 - .5) - .0026 * bug + .0004 * (gr - .5)) + t * .0009 * (n2 - .5); d, fl = grime(s); s.ao *= 1 - .5 * s.shade(); col, r = glassy(s, col, r); return s.out(col, r, d)

def glass():
    s = Q('glass'); f, m, p = s.is_(FRAME), s.is_(METAL), s.is_(PATCH); n1, n2 = s.f(12, seed=1), s.f(140, o=3, seed=2); br = s.f(400, 6, 2, 4); col = C(.40, .42, .455) * (.86 + .2 * (n1 - .5) + .16 * (br - .5))[..., None]; col = mix(col, col * 1.35, s.E * .6); col = np.where(p[..., None], C(.10, .122, .175) * (.75 + .3 * s.rnd + .3 * (n1 - .5) + .1 * (n2 - .5))[..., None], col); col = np.where(m[..., None], C(.16, .165, .175) * (.8 + .4 * n2)[..., None], col); col = np.where(s.is_(DARK)[..., None], .012, col)
    r = np.where(f, .34 + .2 * (n2 - .5), np.where(p, .30 + .2 * (n1 - .5), .5)); d, fl = grime(s, .8); s.ao *= 1 - .45 * s.shade(); col, r = glassy(s, col, r, (.022, .032, .062)); return s.out(col, r, d)

def pave():
    s = Q('pave'); b = s.is_(BODY); n1, n2, n3 = s.f(9, seed=1), s.f(70, o=4, seed=2), s.f(400, o=2, seed=3); d1, _, dk = cells(s.x, s.y, 330, 3); ag = ss(.42, .22, d1); pit = ss(.62, .72, n2 * .8 + n3 * .3); g = np.random.default_rng(8)
    v = .84 + .34 * (s.rnd * 733 % 1) + .5 * (n1 - .5) + .5 * (n2 - .5); hue = lerp(C(1.03, .98, .90), C(.97, 1., 1.02), (s.rnd * 211 % 1)[..., None]); col = hue * v[..., None]; col = col * (1 + ag * (dk - .45) * .9)[..., None]; col = mix(col, col * .6, pit * .55); col = mix(col, col * 1.3, s.E * .5); st = ss(.60, .72, s.f(7, seed=11)); col = mix(col, col * .72, st * .6); col = np.where(b[..., None], col, C(.36, .33, .29) * (.6 + .8 * n2)[..., None])
    for x, y, r in zip(g.random(26), g.random(26), g.uniform(.009, .021, 26)): e = np.hypot((s.x - x + .5) % 1 - .5, (s.y - y + .5) % 1 - .5) * 4; col = mix(col, C(.30, .29, .28), ss(r, r * .7, e + .006 * (n3 - .5)) * .8)      # 눌어붙은 껌
    col = level(col, b | ~b, (.155, .143, .129)); r = np.where(b, .80 + .12 * (n2 - .5), .95); s.h += b * (.0010 * (n2 - .5) - .0010 * pit + .0005 * ag * (dk - .4)); d = clamp(.9 * ss(.95, .4, s.ao) + 1.2 * (~b) + .35 * st + .4 * pit); s.ao *= 1; return s.out(col, r, d, 2)

def cobble():
    s = Q('cobble'); b = s.is_(BODY); n1, n2, n3 = s.f(9, seed=1), s.f(80, o=4, seed=2), s.f(420, o=2, seed=3); k = s.rnd * 733 % 1; top = ss(-.016, .004, s.z); v = .62 + .75 * k + .4 * (n1 - .5) + .5 * (n2 - .5); hue = np.array([(1., .97, .93), (.92, .97, 1.05), (1.08, .96, .86), (.9, .9, .92)], F4)[(s.rnd * 211 % 1 * 4).astype(int)]; col = hue * v[..., None] * (.62 + .5 * top)[..., None]; col = mix(col, col * 1.35, clamp(s.E * .3 + ss(.55, .75, n3) * .25)); col = np.where(b[..., None], col, C(.40, .37, .31) * (.5 + .8 * n2)[..., None]); col = level(col, b | ~b, (.150, .140, .128))
    r = np.where(b, .82 - .22 * top + .12 * (n2 - .5), .95); s.h += b * (.0014 * (n2 - .5) + .0005 * (n3 - .5)); d = clamp(1.1 * ss(.9, .35, s.ao) + .9 * (~b)); return s.out(col, r, d, 2)

def road():
    s = Q('road'); b = s.is_(BODY); n1, n2, n3 = s.f(5, seed=1), s.f(60, o=3, seed=2), s.f(400, o=2, seed=3); k = s.rnd * 733 % 1; pal = np.array([(.75, .74, .72), (1.15, 1.13, 1.08), (.5, .5, .52), (1.7, 1.66, 1.56), (.95, .86, .76)], F4)[np.searchsorted([.42, .70, .86, .94], k)]; expo = ss(.40, .62, n2 * .7 + n1 * .3 + .12 * k); col = pal * (.8 + .4 * n3)[..., None]; bit = C(.42, .42, .43) * (.8 + .4 * n3)[..., None]; col = np.where(b[..., None], mix(bit * 1.1, col, .25 + .75 * expo), bit); col = level(col * (.86 + .28 * n1)[..., None], b | ~b, (.044, .044, .045))
    wx, wy = s.x + .034 * (s.f(16, o=5, seed=5) - .5), s.y + .034 * (s.f(16, o=5, seed=6) - .5); d1, d2, _ = cells(wx % 1, wy % 1, 11, 4); e1, e2, _ = cells((wx + .006 * n3) % 1, wy % 1, 5, 9); w = ss(.075, .0, d2 - d1) * ss(.3, .6, s.f(7, seed=15)); w = np.maximum(w, ss(.05, 0, e2 - e1)); s.h += b * .0002 * (n3 - .5); return s.out(col, np.where(b, .86, .9) + .1 * (n2 - .5), w, 2)

def lay():
    s = Q('lay'); X = s.x * 44; t = abs(s.y * 11 - 5.5); n1, n2 = s.f(24, 6, 4, 1), s.f(260, 65, 4, 2); is_ = s.is_; col = np.full((*s.z.shape, 3), .012, F4); a = np.zeros_like(s.z); r = np.full_like(a, .85)
    trk = sum(np.exp(-((t - q) / .42) ** 2) for q in (1.55, 3.35)) * (.10 + .22 * n1); oil = np.exp(-((t - 2.45) / .5) ** 2) * ss(.50, .72, s.f(60, 15, 4, 3)) * .5; gut = ss(4.3, 4.95, t + .5 * (n1 - .5)) * (.35 + .5 * n2); a = np.maximum(trk, oil); col = mix(col, C(.026, .021, .016), gut * 2); a = np.maximum(a, gut * .8); r = r - .25 * (oil > gut) * oil
    def put(m, c, al, ro): nonlocal col, a, r; al = al * m; col = mix(col, np.broadcast_to(np.asarray(c, F4), col.shape), al > .01); a = lerp(a, 1, al) if np.ndim(al) else a; r = np.where(m, ro, r)
    p = is_(PATCH); g = blur(p.astype(F4), 1); seam = clamp(g * (1 - g) * 5) * ss(.2, .55, n1 * .6 + n2 * .4); tone = (s.rnd * 97 % 1)[..., None]; put(p, lerp(C(.020, .020, .022), C(.060, .060, .061), tone) * (.8 + .4 * n2)[..., None], .60 + .15 * n2, .84); a = np.maximum(a, seam * .75); col = mix(col, C(.010, .010, .011), seam * .9); r = lerp(r, .7, seam * .6)
    put(is_(TAR), C(.011, .011, .012), .86, .68); put(is_(DARK), C(.007, .007, .007), .82, .9); wear = 1 - .55 * ss(.52, .72, s.f(90, 22, 4, 7) * .6 + n2 * .4) - .25 * trk * 3; put(is_(PAINT), C(.40, .375, .335) * (.8 + .3 * n1)[..., None], .95 * wear, .66); put(is_(GOLD), C(.36, .20, .048) * (.8 + .3 * n1)[..., None], .95 * wear, .66); put(is_(IRON), C(.085, .080, .076) * (.7 + .5 * n2 + .6 * s.E)[..., None], 1., .5)
    s.ao = np.where(is_(IRON, DARK), s.ao, 1); col = col * (.35 + .65 * s.ao)[..., None]; o = s.out(col, r, a * 0, 1, a); w = o['a'][..., None] ** 1.5 + 1e-4; f = np.stack([blur((o['c'] * w)[..., i], 3) for i in range(3)], -1) / blur(w[..., 0], 3)[..., None]; o['c'] = mix(f, o['c'], ss(.0, .05, o['a'])); return o
ALL = dict(brick=brick, stone=stone, conc=conc, glass=glass, pave=pave, cobble=cobble, road=road, lay=lay)
QUAL = dict(brick=(80, 80, 72), stone=(78, 80, 72), conc=(76, 78, 72), glass=(74, 82, 74), pave=(78, 78, 66), cobble=(78, 78, 66), road=(72, 72, 60), lay=(80, 82, 0))      # 색, 요철, 그늘 그림의 webp 품질

srgb = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055); u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
def look(o, f, tint=(.16, .08, .065), rep=1):
    """해와 하늘빛으로 비춰 본 그림(위가 위로 오게 뒤집는다)"""
    n = o['n']; L = C(-.55, .62, .56); L = L / np.linalg.norm(L); sun = clamp(n @ L)[..., None] * C(3., 2.6, 2.1); c = o['c'] * C(*tint) if tint else o['c']; dk = ss(.2, .9, o['d'])[..., None] * (0 if 'a' in o else .6); c = c * (1 - dk) + C(.012, .011, .010) * dk
    if 'a' in o: c = lerp(C(.044, .044, .045), c, o['a'][..., None])
    h = L + C(0, 0, 1); h /= np.linalg.norm(h); g = 2 / np.maximum(o['r'], .08) ** 4; sp = (clamp(n @ h) ** g * np.minimum(g, 60) / 60 * .6)[..., None]; v = c * (sun * o['ao'][..., None] ** .5 + C(.9, 1., 1.2) * (.35 + .65 * o['ao'][..., None]) * o['ao'][..., None]) + sp * .04; v = v * 2.2 if not tint else v * 4; v = v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14); im = np.tile(u8(srgb(clamp(v)))[::-1], (rep, rep, 1)); Image.fromarray(im).save(f, quality=90)
def pack(names):
    os.makedirs(OUT, exist_ok=True); tot = 0
    for n in names or [k for k in ALL if os.path.exists(os.path.join(CACHE, k + '.npz'))]:
        o = ALL[n](); c = u8(srgb(o['c'])); m = u8(np.stack([o['ao'], o['r'], o['d']], -1)); nn = u8(o['n'] * .5 + .5); q = QUAL[n]; look(o, os.path.join(CACHE, n + '.jpg'), None if n in ('pave', 'cobble', 'road', 'lay') else (.16, .08, .065) if n == 'brick' else (.19, .17, .15))
        if n == 'lay': nn[..., 2] = m[..., 1]; nn = np.asarray(Image.fromarray(nn).resize((2048, 512), Image.BOX)); pic = dict(c=np.dstack([c, u8(o['a'])]), n=nn)
        else: pic = dict(c=c, n=nn, m=m)
        if n == 'cobble': del pic['m']      # 공원 돌길은 색과 요철만 쓴다
        sz = []
        for (k, a), qq in zip(pic.items(), q):
            f = os.path.join(OUT, f'{n}_{k}.webp'); im = Image.fromarray(a); im = im.resize((im.width // 2, im.height // 2), Image.BOX) if k == 'm' else im; im.save(f, quality=qq, method=6, exact=True, alpha_quality=80); sz.append(os.path.getsize(f) // 1024)
        g = o['r'] < .012; b = np.asarray(Image.open(os.path.join(OUT, f'{n}_m.webp')).convert('RGB')) if 'm' in pic else None
        if g.any(): v = b[..., 1][g[::2, ::2] & g[1::2, 1::2]]; assert np.percentile(v, 97) <= 20, f'유리 거칠기가 번졌다: {np.percentile(v, 97)}'      # 창문 안쪽 방은 거칠기 0.07 아래에서만 보인다
        print(f"{n}: {o['c'].shape[1]}x{o['c'].shape[0]} 색 {sz[0]}KB 요철 {sz[1]}KB 그늘 {sz[2] if len(sz) > 2 else 0}KB, 평균 색 {np.round(o['c'].mean((0, 1)), 3)}, 유리 {g.mean():.0%}", flush=True)
    al = [os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)]; print(f'assets/mat 모두 {sum(al) / 1048576:.2f}MB, {len(al)}장')
