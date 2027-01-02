"""실내 무대의 재질 칸. 512픽셀 칸을 세로로 쌓은 그림 한 장(색)과 또 한 장(법선 xy, 거칠기)을 만든다.
앞의 16칸은 어느 쪽으로도 이어지는 되풀이 무늬(색은 회색에 맞춰 두고 꼭짓점 색으로 물들인다), 뒤의 8칸은 한 번만 쓰는 그림이다"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); R_ = HERE
while not os.path.exists(os.path.join(R_, 'tools/props/forge.py')): R_ = os.path.dirname(R_)
sys.path[:0] = [os.path.join(R_, 'tools/props')]
ASSET = os.path.join(HERE, '..', '..', 'assets'); N = 512
LAY = 'brick flag board fine plaster cloth leather metal paper earth conc marble cork rock ice parq'.split()
PIC = 'crate poster photos portrait rug spines crest misc'.split()
TILE = dict(brick=1.04, flag=2.0, board=.9, fine=1.1, plaster=1.8, cloth=.5, leather=.45, metal=.8, paper=.5, earth=1.2, conc=1.6, marble=1.5, cork=.6, rock=.7, ice=.8, parq=1.2)   # 한 칸이 몇 m 인가
WORDS = json.load(open(os.path.join(HERE, 'roomwords.json'), encoding='utf-8')) if os.path.exists(os.path.join(HERE, 'roomwords.json')) else {}
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * (t[..., None] if np.ndim(t) == 2 and np.ndim(a) + np.ndim(b) > 0 and (np.ndim(a) == 3 or np.ndim(b) == 3 or np.ndim(a) == 1) else t)
rgb = lambda *c: np.array(c, float)
Y, X = np.mgrid[0:N, 0:N] / N

def gn(beta=2., ax=1., ay=1., seed=0, lo=0, hi=1e9, n=N):
    """이어지는 잡음(평균 0, 표준편차 1). beta 가 클수록 덩어리가 크고, ax/ay 를 키우면 그 방향으로 길어진다"""
    f = np.fft.fft2(np.random.RandomState(seed).randn(n, n)); k1 = np.fft.fftfreq(n) * n; kx, ky = np.meshgrid(k1, k1); k = np.hypot(kx * ax, ky * ay); r = np.hypot(kx, ky); k[0, 0] = 1
    a = k ** (-beta / 2) * (r >= lo) * (r <= hi); a[0, 0] = 0; g = np.real(np.fft.ifft2(f * a)); return (g - g.mean()) / g.std()
def blur(a, s):
    k = np.fft.fftfreq(a.shape[0]) * 2 * np.pi; g = np.exp(-(k[:, None] ** 2 + k[None] ** 2) * s * s / 2); return np.real(np.fft.ifft2(np.fft.fft2(a) * g))
def cells(pts, p=2, jitter=None):
    """가장 가까운 점까지의 거리 둘과 번호(이어진다)"""
    d1 = np.full((N, N), 9.); d2 = d1.copy(); w = np.zeros((N, N), int)
    for i, (x, y) in enumerate(pts):
        dx = abs(X - x); dx = np.minimum(dx, 1 - dx); dy = abs(Y - y); dy = np.minimum(dy, 1 - dy); d = (dx ** p + dy ** p) ** (1 / p); m = d < d1
        d2 = np.where(m, d1, np.minimum(d2, d)); w = np.where(m, i, w); d1 = np.where(m, d, d1)
    return d1, d2, w
def normal(h, ppm):
    """높이(m) → 법선의 xy"""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * ppm / 2; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * ppm / 2; l = np.sqrt(1 + dx * dx + dy * dy); return -dx / l, -dy / l
def tile(name, col, h, rough):
    """색(선형)을 평균 회색 0.5 로 맞추고 법선과 거칠기를 묶는다"""
    col = np.clip(col, 1e-3, None) * np.ones((N, N, 3)); col = col / col.reshape(-1, 3).mean(0).mean() * .5 if name else col
    nx, ny = normal(h, N / TILE[name]); return np.clip(col, 0, 1), np.stack([nx * .5 + .5, ny * .5 + .5, np.clip(rough * np.ones((N, N)), 0, 1)], -1)
g1 = lambda g: g[..., None]

def brick():
    r, c = 13, 4; row = np.floor(Y * r); off = (row % 2) * .5; x = X * c + off; i = np.floor(x) % c; fx, fy = x - np.floor(x), Y * r - row; w = gn(2.4, seed=1, lo=6) * .035
    bw, bh = N / c, N / r; ex = np.minimum(fx, 1 - fx) * bw + w * 30; ey = np.minimum(fy, 1 - fy) * bh + np.roll(w, 77, 0) * 30; e = np.minimum(ex, ey); m = ss(2.2, 5.5, e)   # 1 벽돌, 0 줄눈
    k = (row * 7 + i * 31).astype(int); rs = np.random.RandomState(5); t = rs.rand(400); v = t[k % 400]; u = t[(k * 3 + 9) % 400]; d = gn(1.6, seed=2, lo=4); f = gn(.6, seed=3, lo=30)
    b = mix(rgb(.62, .48, .40), rgb(.46, .30, .24), v); b = mix(b, rgb(.30, .22, .19), ss(.72, .95, u) * .9); b = b * g1(.86 + .13 * d + .05 * f); mo = rgb(.46, .44, .40) * g1(.8 + .14 * d + .1 * f)
    chip = ss(1.1, 1.7, gn(1.5, seed=4, lo=10)); b = mix(b, b * 1.35 + .03, chip * .5); eff = ss(.5, 1.9, gn(2.6, seed=6, lo=2)); col = mix(mo, b, m); col = mix(col, rgb(.66, .64, .60) * g1(1 + .1 * f), eff * .38)
    return tile('brick', col, m * (.009 + .003 * v) + .0011 * d + .0006 * f - .002 * chip * m, .86 - .1 * m + .04 * f)
def flag():
    rs = np.random.RandomState(8); pts = [((i + .5 + rs.uniform(-.28, .28) + .5 * (j % 2)) / 4 % 1, (j + .5 + rs.uniform(-.24, .24)) / 5) for j in range(5) for i in range(4)]
    wx, wy = gn(2.6, seed=11, lo=3) * .006, gn(2.6, seed=12, lo=3) * .006; d1, d2, w = cells(pts, 3.2); e = d2 - d1 + wx * 1.6 + wy; m = ss(.006, .024, e); v = rs.rand(20)[w]; d = gn(1.8, seed=13, lo=3); f = gn(.7, seed=14, lo=24); tilt = (rs.rand(20)[w] - .5) * X * .012 + (rs.rand(20)[w] - .5) * Y * .012
    st = rgb(.50, .47, .43) * g1(.72 + .42 * v + .12 * d + .05 * f); st = mix(st, rgb(.30, .30, .27), ss(.4, 1.6, d) * .5); col = mix(rgb(.16, .145, .125) * g1(1 + .2 * f), st, m)
    return tile('flag', col, m * .012 + .0016 * d + .0006 * f + tilt * 0, .78 - .14 * m * ss(-.5, 1.2, d) + .05 * f)
def grain(seed, rings=9., fine_=1., knots=2):
    """나뭇결: 결은 가로(u)로 흐른다"""
    wv = gn(3., 6, 1, seed=seed, lo=1) * .05 + gn(2.4, 3, 1, seed=seed + 1, lo=2) * .012; y = Y + wv
    for i in range(knots):
        rs = np.random.RandomState(seed + 50 + i); cx, cy = rs.rand(2); dx = X - cx; dx -= np.round(dx); dy = Y - cy; dy -= np.round(dy); y = y + .05 * np.exp(-(dx * dx * 60 + dy * dy * 900)) * np.sign(dy + 1e-9) * (1 - np.exp(-dy * dy * 9e3))
    r = .5 + .5 * np.sin(2 * np.pi * (y * rings + .35 * gn(2.2, 10, 1, seed=seed + 2, lo=1))); pores = gn(.9, 26, 1, seed=seed + 3, lo=12); long = gn(1.5, 30, 1, seed=seed + 4, lo=3); return r, pores, long
def board():
    r, p, l = grain(21, 8, knots=3); d = gn(2.2, seed=27, lo=2); crack = ss(1.9, 2.5, gn(1.2, 34, 1, seed=28, lo=4)); saw = .5 + .5 * np.sin(2 * np.pi * (X * 46 + .2 * d)); v = .62 + .25 * r ** 2 + .11 * p + .13 * l + .10 * d; col = mix(rgb(.60, .47, .34), rgb(.55, .50, .44), ss(-.6, 1.4, d)) * g1(v) * g1(1 - .7 * crack) * g1(.97 + .04 * saw)
    return tile('board', col, .0009 * r + .0005 * p + .0006 * l - .003 * crack + .00025 * saw, .74 + .08 * p * .5 - .05 * d + .2 * crack)
def fine():
    r, p, l = grain(41, 5, knots=1); fl = gn(1.6, 5, 1, seed=47, lo=3); v = .74 + .20 * r ** 1.5 + .07 * p + .10 * l + .05 * fl; col = mix(rgb(.56, .42, .32), rgb(.48, .30, .20), 1 - r) * g1(v); return tile('fine', col, .00012 * p + .00008 * r, .32 + .05 * p * .5 + .07 * ss(0, 2, gn(2.4, seed=48)))
def plaster():
    d = gn(2.8, seed=51, lo=1); f = gn(1.4, seed=52, lo=16); tr = gn(2., 1, 3, seed=53, lo=5); crack = np.ones((N, N)); d1, d2, _ = cells(np.random.RandomState(54).rand(5, 2)); crack = ss(.0045, .0005, abs(d2 - d1 + .012 * gn(2., seed=55, lo=4))) * ss(.1, 1.2, gn(2.6, seed=56, lo=1))
    return tile('plaster', rgb(.5, .5, .5) * g1(.98 + .06 * d + .02 * f) * g1(1 - .55 * crack), .0011 * tr + .0004 * f - .002 * crack, .82 + .05 * f)
def cloth():
    w = 64; a, b = np.sin(2 * np.pi * X * w), np.sin(2 * np.pi * Y * w); ck = np.sin(np.pi * X * w) * np.sin(np.pi * Y * w) > 0; h = np.where(ck, abs(a), abs(b)); d = gn(2.4, seed=61, lo=1); f = gn(.8, seed=62, lo=40); return tile('cloth', rgb(.5, .5, .5) * g1(.78 + .26 * h + .07 * d + .05 * f), .0004 * h + .0008 * gn(2.6, seed=63, lo=3, hi=16), .9 + .04 * f)
def leather():
    rs = np.random.RandomState(71); d1, d2, w = cells(rs.rand(520, 2)); m = ss(.0, .014, d2 - d1); d = gn(2.4, seed=72, lo=2); cr = ss(1.5, 2.3, gn(1.6, 4, 1, seed=73, lo=4)); col = mix(rgb(.44, .36, .30), rgb(.56, .46, .38), ss(-1, 1.5, d)) * g1(.72 + .28 * m) * g1(1 - .45 * cr); return tile('leather', col, .0005 * m - .0008 * cr + .0008 * gn(2.6, seed=74, lo=2, hi=12), .42 + .1 * (1 - m) + .1 * d * .5 + .2 * cr)
def metal():
    d = gn(2., seed=81, lo=2); f = gn(.8, seed=82, lo=30); sc = np.zeros((N, N)); rs = np.random.RandomState(83); im = Image.new('L', (N, N)); g = ImageDraw.Draw(im)
    for _ in range(130): x, y, a, l = rs.rand() * N, rs.rand() * N, rs.rand() * 6.3, rs.rand() ** 2 * 70 + 6; [g.line([x + ox, y + oy, x + ox + np.cos(a) * l, y + oy + np.sin(a) * l], fill=int(60 + 150 * rs.rand())) for ox in (-N, 0, N) for oy in (-N, 0, N)]
    sc = np.asarray(im) / 255; ru = ss(1.2, 2.0, d + .5 * gn(1.4, seed=84, lo=8)); col = rgb(.5, .5, .5) * g1(.95 + .07 * d + .03 * f + .3 * sc); col = mix(col, rgb(.42, .25, .14) * g1(1 + .15 * f), ru * .8); return tile('metal', col, .00012 * f - .00015 * sc + .0003 * ru * f, .44 + .07 * d - .1 * sc + .35 * ru)
def paper():
    d = gn(2.6, seed=91, lo=1); f = gn(1., seed=92, lo=20); cr = gn(2.2, seed=93, lo=4); cz = abs(cr); return tile('paper', rgb(.53, .50, .43) * g1(.94 + .05 * d + .03 * f - .05 * ss(.1, 0, cz)), .0012 * np.minimum(cz, 1.2), .84 + .03 * f)
def earth():
    d = gn(2., seed=101, lo=2); f = gn(1., seed=102, lo=14); rs = np.random.RandomState(103); d1, d2, w = cells(rs.rand(260, 2)); sz = rs.rand(260)[w]; p = ss(.017 * sz ** 2 + .002, .017 * sz ** 2 - .005, d1 + .004 * gn(2., seed=104, lo=4)); col = mix(rgb(.47, .38, .29) * g1(.8 + .16 * d + .09 * f), rgb(.50, .46, .41) * g1(.5 + .5 * rs.rand(260)[w]), p); return tile('earth', col, .006 * d * .5 + .002 * f + .012 * p * (1 - (d1 / (.017 * sz ** 2 + .004)) ** 2).clip(0), .93 - .08 * p)
def conc():
    d = gn(2.2, seed=111, lo=1); f = gn(.3, seed=112, lo=40); sp = ss(2.3, 2.9, gn(.6, seed=113, lo=40)); return tile('conc', rgb(.5, .5, .49) * g1(.96 + .07 * d + .04 * f + .10 * sp), .0002 * f - .0004 * sp, .55 + .1 * d * .6)
def marble():
    w = gn(2.6, seed=121, lo=1); v = np.zeros((N, N))
    for i in range(4): v = np.maximum(v, ss(.09 + .02 * i, 0, abs(gn(5., 1 + i * .5, 1, seed=122 + i, lo=1, hi=18) + .12 * gn(2.4, seed=140 + i, lo=3))) * (1 - .18 * i))
    f = gn(1.2, seed=127, lo=10); col = rgb(.5, .49, .47) * g1(1 + .09 * w + .03 * f); return tile('marble', mix(col, rgb(.85, .82, .76), v * .55), 0 * w, .22 + .04 * f)
def cork():
    rs = np.random.RandomState(131); d1, d2, w = cells(rs.rand(900, 2)); v = rs.rand(900)[w]; f = gn(1., seed=132, lo=20); return tile('cork', mix(rgb(.60, .44, .28), rgb(.34, .22, .13), ss(.55, 1, v)) * g1(.85 + .25 * v * .6 + .07 * f), .0012 * ss(0, .01, d2 - d1) + .0005 * f, .92)
def rock():
    """검은 돌: 깨진 면과 그 사이의 금. 금(맥)은 색의 푸른 칸이 아니라 거칠기 0 으로 표시한다(셰이더가 보랏빛을 넣는다)"""
    rs = np.random.RandomState(141); wx, wy = gn(2.4, seed=142, lo=2) * .012, gn(2.4, seed=143, lo=2) * .012; d1, d2, w = cells(rs.rand(26, 2), 1.4); e = d2 - d1 + wx; ve = ss(.012, .002, abs(e)) * ss(-.3, .5, gn(2.6, seed=144, lo=1)); a = rs.rand(26) * 6.3; fac = (np.cos(a)[w] * X + np.sin(a)[w] * Y); f = gn(1.6, seed=145, lo=6); return tile('rock', rgb(.5, .5, .52) * g1(.9 + .25 * f * .5) * g1(1 - .6 * ve), ((np.cos(a)[w] * (X * N % 90) + np.sin(a)[w] * (Y * N % 90)) * 0 + .0015 * f - .004 * ve), np.where(ve > .35, .0, .20 + .05 * f))
def ice():
    f = gn(2.2, seed=151, lo=3); d1, d2, w = cells(np.random.RandomState(152).rand(14, 2)); cr = ss(.006, 0, abs(d2 - d1 + .02 * gn(2., seed=153, lo=3))); bub = ss(1.6, 2.4, gn(.9, 3, 1, seed=154, lo=20)); col = mix(rgb(.45, .50, .54) * g1(1 + .08 * f), rgb(.75, .78, .80), np.maximum(cr * .7, bub * .6)); return tile('ice', col, .0016 * gn(2.8, seed=155, lo=2, hi=12) - .001 * cr, .10 + .12 * cr + .04 * ss(0, 2, f))
def parq():
    """헤링본 마루: 칸 하나 10 x 50cm"""
    m = 12; x, y = X * m, Y * m; i, j = np.floor(x), np.floor(y); k = (i - j) % 10; hor = k < 5; along = np.where(hor, k + x - i, (4 - (k - 5)) + 1 - (y - j) if False else (9 - k) + (y - j)); across = np.where(hor, y - j, x - i); idr = np.where(hor, (i - k) * 13 + j * 7, (j - (9 - k)) * 29 + i * 11).astype(int) % 997
    rs = np.random.RandomState(161); v = rs.rand(997)[idr]; oy = rs.randint(0, N, 997)[idr]; ox = rs.randint(0, N, 997)[idr]; g, p, l = grain(165, 6, knots=0); tab = .74 + .20 * g ** 1.5 + .07 * p + .10 * l
    gx = ((along * 42).astype(int) + ox) % N; gy = ((across * 42).astype(int) + oy) % N; w = tab[gy, gx]; e = np.minimum(np.minimum(across, 1 - across), np.minimum(along, 5 - along) ) * (N / m); s = ss(.2, 1.3, e); col = mix(rgb(.58, .42, .30), rgb(.44, .28, .18), v) * g1(w) * g1(.45 + .55 * s); d = gn(2.4, seed=169, lo=1)
    return tile('parq', col * g1(1 + .05 * d), .0006 * s + (v - .5) * .0002, .30 + .06 * d + .25 * (1 - s))

# ── 한 번만 쓰는 그림
def word(w, h, t=1.):
    """글씨 가림막(0~1). h: 글자 높이 픽셀. 게임 글자(src/letters.js)의 도형이다"""
    W = WORDS[w]; k = h * 4 / 100; im = Image.new('L', (int(W['w'] * k) + 8, int(h * 4) + 8)); area = lambda q: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(q, q[1:] + q[:1]))
    for q in W['polys']: ImageDraw.Draw(im).polygon([(a * k + 4, b * k + 4) for a, b in q], fill=255 if area(q) > 0 else 0)
    return im.resize((max(1, im.width // 4), max(1, im.height // 4)), Image.BOX)
def put(im, w, h, cx, cy, col, a=1., ang=0):
    m = word(w, h)
    if ang: m = m.rotate(ang, expand=True, resample=Image.BICUBIC)
    m = m.point(lambda v: int(v * a)); im.paste(Image.new('RGB', m.size, col), (int(cx - m.width / 2), int(cy - m.height / 2)), m)
lin_ = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
srgb = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055)
age = lambda a, k=.12, s=0: np.clip(a * g1(1 + k * gn(2.2, seed=900 + s, lo=2) * .5 + k * .35 * gn(.8, seed=901 + s, lo=30)), 0, 1)
K = 4                                                                                 # 그림은 네 배로 그려 줄인다(가장자리가 매끈하다)
class Pad:
    """네 배 크기의 종이. 좌표는 줄인 뒤의 픽셀"""
    def __init__(s, w=N, h=N, col=(0, 0, 0)): s.im = Image.new('RGB', (w * K, h * K), col); s.g = ImageDraw.Draw(s.im)
    def poly(s, p, col): s.g.polygon([(x * K, y * K) for x, y in p], fill=col)
    def box(s, x0, y0, x1, y1, col, line=None, w=1): s.g.rectangle([x0 * K, y0 * K, x1 * K - 1, y1 * K - 1], fill=col, outline=line, width=int(w * K))
    def oval(s, x, y, rx, ry, col, line=None, w=1): s.g.ellipse([(x - rx) * K, (y - ry) * K, (x + rx) * K, (y + ry) * K], fill=col, outline=line, width=int(w * K))
    def limb(s, pts, r, col):
        """굵기가 변하는 팔다리. pts [(x, y)], r 마디마다의 반지름"""
        for (a, b), (c, d), q, t in zip(pts, pts[1:], r, r[1:]):
            n = int(max(2, np.hypot(c - a, d - b) * K / 2)); [s.g.ellipse([(a + (c - a) * u) * K - (q + (t - q) * u) * K, (b + (d - b) * u) * K - (q + (t - q) * u) * K, (a + (c - a) * u) * K + (q + (t - q) * u) * K, (b + (d - b) * u) * K + (q + (t - q) * u) * K], fill=col) for u in np.linspace(0, 1, n)]
    def line(s, pts, col, w=1): s.g.line([(x * K, y * K) for x, y in pts], fill=col, width=int(w * K), joint='curve')
    def text(s, t, h, x, y, col, ang=0): put(s.im, t, h * K, x * K, y * K, col, 1, ang)
    def done(s): return s.im.resize((s.im.width // K, s.im.height // K), Image.LANCZOS)
arr = lambda im: np.asarray(im.convert('RGB')) / 255.
def worn(a, k=.10, s=0, tint=(1, .95, .84)):
    """바랜 종이: 얼룩, 접힌 자국, 잔무늬"""
    h, w = a.shape[:2]; d = gn(2.4, seed=300 + s, lo=1)[:h, :w]; f = gn(.7, seed=301 + s, lo=30)[:h, :w]; return np.clip(a * rgb(*tint) * g1(1 + k * d + k * .35 * f) + .02 * g1(ss(1, 2.4, d)), 0, 1)

def crate():
    """상자 옆면 둘(위, 아래 반칸씩): 가로 널 석 장에 찍은 글씨와 불에 지진 금 간 심장"""
    from tale import heart
    bd = srgb(TEX('board')[0]); out = np.zeros((N, N, 3)); rs = np.random.RandomState(4)
    for j in (0, 1):
        for i in range(3):
            y0, y1 = [(0, 84), (86, 169), (171, 256)][i]; r = np.roll(np.roll(bd, rs.randint(N), 1), rs.randint(N), 0)[y0:y1]; out[j * 256 + y0:j * 256 + y1] = r * rs.uniform(.86, 1.06) * rgb(1, .97, .92)
    im = Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)); ink = Image.new('L', (N, N)); g = Image.new('RGB', (N, N)); pad = Pad(N, N)
    pad.text('얼음', 118, 172, 128, (255, 255, 255)); [pad.poly(q * [1, -1] + [408, 118], (255, 0, 0)) for q in heart(44)]
    pad.text('얼음 상자', 50, 150, 256 + 82, (255, 255, 255)); pad.text('취급주의', 44, 150, 256 + 172, (255, 255, 255)); [pad.poly(q * [1, -1] + [410, 256 + 124], (255, 0, 0)) for q in heart(44)]
    for x in (300, 332): pad.poly([(x, 256 + 62), (x + 13, 256 + 84), (x + 5, 256 + 84), (x + 5, 256 + 118), (x - 5, 256 + 118), (x - 5, 256 + 84), (x - 13, 256 + 84)], (255, 255, 255))
    m = np.asarray(pad.done()) / 255.; w = ss(-1.5, -.2, gn(1.3, seed=211, lo=8)) * .9; t = m[..., 1] * w; a = np.asarray(im) / 255.; a = mix(a, rgb(.10, .13, .20), t * .86); b_ = np.clip(m[..., 0] - m[..., 1], 0, 1); hal = np.asarray(Image.fromarray((b_ * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))) / 255.; a = mix(a, a * rgb(.55, .36, .24), hal * .8); a = mix(a, rgb(.055, .035, .03) * g1(1 + .5 * gn(1., seed=212, lo=10)), b_ * .95)
    for y in (85, 170, 256, 341, 426): a[max(0, y - 1):y + 2] *= .25
    return a

def poster():
    """공중그네를 타는 두 사람: 옛 석판 인쇄풍. 왼쪽 366픽셀이 포스터(가로세로 1.5 x 2.1m), 오른쪽은 작은 전단 둘"""
    p = Pad(N, N, (22, 26, 44)); W = 366; cx = W / 2
    for i in range(28):                                                          # 꼭대기에서 퍼지는 천막 줄무늬
        a, b = (i / 28 - .5) * 3.3, ((i + 1) / 28 - .5) * 3.3; p.poly([(cx, 84), (cx + np.sin(a) * 700, 84 + np.cos(a) * 700), (cx + np.sin(b) * 700, 84 + np.cos(b) * 700)], (96, 26, 30) if i % 2 else (52, 22, 40))
    for x0, x1, c in ((40, 214, (176, 120, 62)), (330, 168, (196, 142, 78))): p.poly([(x0, 512), (x0 + 6, 512), (x1 + 118, 150), (x1 - 92, 150)], c)   # 조명 두 줄기
    p.oval(cx, 262, 128, 128, (226, 178, 96)); p.oval(cx, 262, 118, 118, (238, 204, 138))
    skin, sk2, red, wht, dk = (232, 176, 138), (196, 128, 96), (186, 34, 34), (244, 234, 214), (40, 24, 34)
    # 왼쪽 사람: 그네에 무릎을 걸고 거꾸로 매달려 두 팔을 뻗는다
    p.line([(112, 96), (126, 178)], dk, 2); p.line([(176, 96), (166, 178)], dk, 2); p.line([(118, 179), (174, 179)], dk, 5)
    p.limb([(140, 226), (134, 184), (162, 168)], [11, 9, 6], red); p.limb([(152, 228), (150, 186), (172, 172)], [11, 9, 6], (150, 24, 28)); p.limb([(146, 224), (152, 262)], [14, 17], red); p.limb([(152, 262), (153, 268)], [17, 15], wht)
    p.limb([(142, 268), (164, 296), (196, 312)], [6, 5, 4], skin); p.limb([(163, 264), (184, 290), (206, 304)], [6, 5, 4], sk2); p.oval(156, 287, 10, 12, skin); p.oval(156, 293, 11, 9, dk)
    # 오른쪽 사람: 몸을 길게 펴고 날아온다
    p.limb([(206, 308), (232, 292), (252, 276)], [4, 5, 6], skin); p.limb([(200, 314), (230, 302), (256, 288)], [4, 5, 6], sk2); p.oval(244, 262, 10, 11, skin); p.poly([(240, 250), (262, 246), (276, 236), (262, 258), (252, 268)], dk)
    p.limb([(258, 280), (284, 262)], [15, 11], wht); p.limb([(282, 263), (300, 252)], [12, 13], red); p.poly([(284, 250), (306, 226), (318, 250), (304, 270)], red); p.limb([(300, 250), (326, 226), (346, 196)], [10, 7, 4], wht); p.limb([(302, 256), (334, 240), (358, 216)], [10, 7, 4], (212, 200, 180)); p.line([(298, 120), (312, 200)], dk, 1.6); p.line([(344, 120), (342, 200)], dk, 1.6); p.line([(306, 200), (348, 200)], dk, 4)
    for x, y, r in ((60, 150, 3), (82, 210, 2), (300, 320, 3), (70, 330, 2.4), (318, 372, 2), (104, 366, 2)): p.poly([(x + np.cos(k * .785) * (r * 2.4 if k % 2 == 0 else r), y + np.sin(k * .785) * (r * 2.4 if k % 2 == 0 else r)) for k in range(8)], (250, 226, 160))
    p.poly([(0, 0), (W, 0), (W, 88), (cx, 104), (0, 88)], (120, 20, 24)); p.text('달무리 서커스', 50, cx, 46, (246, 226, 176)); p.poly([(0, 400), (cx, 388), (W, 400), (W, 512), (0, 512)], (24, 20, 34)); p.text('하늘을 나는 두 사람', 30, cx, 424, (246, 226, 176)); p.text('오늘 밤 아홉 시', 36, cx, 470, (226, 96, 60))
    p.box(0, 0, W, 512, None, (238, 214, 160), 5); p.box(8, 8, W - 8, 504, None, (238, 214, 160), 1.2)
    p.box(366, 0, 512, 512, (214, 196, 156)); p.box(374, 8, 504, 248, (206, 186, 142), (110, 28, 28), 2); p.text('달무리', 26, 439, 34, (110, 28, 28)); p.text('서커스', 26, 439, 66, (110, 28, 28)); p.oval(439, 128, 40, 40, (110, 28, 28)); p.oval(450, 120, 34, 34, (206, 186, 142)); p.text('초대권', 30, 439, 200, (40, 30, 34))   # 초대권
    p.box(374, 264, 504, 504, (196, 178, 136), (40, 30, 34), 2); p.text('공중그네', 25, 439, 292, (40, 30, 34)); p.line([(439, 320), (400, 470)], (60, 40, 40), 2); p.line([(439, 320), (478, 470)], (60, 40, 40), 2); p.oval(439, 400, 30, 30, (170, 60, 44)); p.text('12', 30, 439, 400, (236, 216, 170))
    a = arr(p.done()); a[:, :366] = worn(a[:, :366], .13, 1, (1, .94, .82)); a[:, 366:] = worn(a[:, 366:], .1, 2)
    for y in (128, 256, 384): a[y - 1:y + 1, :366] = a[y - 1:y + 1, :366] * .8 + .10                                                               # 접힌 자국
    a[:, 182:184] = a[:, 182:184] * .82 + .09; sc = ss(1.7, 2.1, gn(1.5, 1, 2, seed=311, lo=6))[:, :366]; a[:, :366] = mix(a[:, :366], rgb(.72, .66, .54), sc * .75); return a

FACE = os.path.join(HERE, 'faces')                                                   # 간부 열 명의 사람 모습(게임 화면에서 찍은 것)
def face(k, w, h):
    f = os.path.join(FACE, f'face{k}.jpg'); im = Image.open(f if os.path.exists(f) else os.path.join(ASSET, f'ui/b{k}.webp')).convert('RGB'); c = min(im.width, im.height * w // h); return im.crop(((im.width - c) // 2, 0, (im.width + c) // 2, c * h // w)).resize((w, h), Image.LANCZOS)
def photos():
    """증거판에 붙는 것 열여섯 칸(128픽셀): 간부 사진 열 장, 신문 오린 것 셋, 불탄 천막 사진, 지도 조각, 손글씨"""
    a = np.zeros((N, N, 3)); cell = lambda i: (i % 4 * 128, i // 4 * 128)
    for i in range(10):
        x, y = cell(i); g = np.asarray(face(i, 112, 104).convert('L')) / 255.; lo, hi = np.percentile(g, [2, 98]); g = np.clip((g - lo) / (hi - lo), 0, 1) ** 1.1; c = np.ones((128, 128, 3)) * rgb(.86, .83, .75); c[7:111, 8:120] = g1(g * .86 + .05 + .05 * np.random.RandomState(i).randn(104, 112)) * rgb(1, .96, .88); a[y:y + 128, x:x + 128] = worn(np.clip(c, 0, 1), .05, 20 + i)
    ink, pp = (34, 30, 30), (208, 198, 170)
    for i, (h1, h2) in enumerate((('참사', '이백 명'), ('속보', '천막 불타다'), ('하트일보', '도시가 울다'))):
        p = Pad(128, 128, pp); rs = np.random.RandomState(i); big = [34, 26, 24][i]; p.text(h1, big, 64, 22, ink); p.text(h2, 17, 64, 50, ink)
        for x0 in (8, 48, 88):
            for y in range(64 if x0 != 48 or i == 0 else 100, 122, 5): p.box(x0, y, x0 + 32 - (rs.rand() > .8) * 12, y + 2, (96, 90, 84))
        if i: p.box(46, 64, 84, 96, (70, 64, 62)); p.poly([(48, 95), (62, 70), (68, 80), (76, 68), (83, 95)], (160, 150, 136))
        x, y = cell(10 + i); a[y:y + 128, x:x + 128] = worn(arr(p.done()), .1, 40 + i, (1, .94, .80))
    p = Pad(128, 128, (222, 214, 196)); p.box(7, 7, 121, 113, (30, 28, 30)); [p.oval(40 + 9 * k, 44 - 5 * k, 20 + 4 * k, 14 + 3 * k, (66 + 12 * k,) * 3) for k in range(5)]; p.poly([(7, 113), (7, 92), (28, 84), (46, 58), (52, 78), (64, 50), (74, 80), (92, 62), (104, 88), (121, 92), (121, 113)], (8, 8, 9)); [p.line([(46 + d, 58 + abs(d)), (46 + d * 1.6, 112)], (120, 116, 108), 1.2) for d in (-8, 2, 12, 30)]; x, y = cell(13); a[y:y + 128, x:x + 128] = worn(arr(p.done()), .06, 50)
    p = Pad(128, 128, (206, 200, 176)); [p.line([(0, 12 + 17 * k + (k % 3) * 3), (128, 6 + 18 * k)], (150, 140, 118), 3 if k % 3 == 0 else 1.4) for k in range(8)]; [p.line([(8 + 19 * k, 0), (14 + 18 * k, 128)], (150, 140, 118), 3 if k % 2 else 1.4) for k in range(7)]; p.oval(72, 60, 24, 21, None, (176, 26, 26), 3); p.line([(62, 50), (82, 72)], (176, 26, 26), 3); p.line([(82, 49), (61, 71)], (176, 26, 26), 3); x, y = cell(14); a[y:y + 128, x:x + 128] = worn(arr(p.done()), .08, 51)
    p = Pad(128, 128, (226, 210, 120)); p.text('누가', 30, 40, 34, (30, 34, 60), 8); p.text('왜', 44, 86, 76, (150, 24, 24), -7); p.line([(20, 104), (104, 98)], (30, 34, 60), 2.4); x, y = cell(15); a[y:y + 128, x:x + 128] = worn(arr(p.done()), .05, 52); return a

def portrait():
    """왼쪽 384픽셀: 낡은 유화 초상(네크로스의 젊은 날). 오른쪽: 표창장 둘과 작은 풍경화"""
    im = face(9, 384, 512).filter(ImageFilter.ModeFilter(5)).filter(ImageFilter.MedianFilter(5)); a = arr(im); l = a.mean(2); lo, hi = np.percentile(l, [1, 99]); l = np.clip((l - lo) / (hi - lo), 0, 1); yy, xx = np.mgrid[0:512, 0:384]; vg = ss(1.25, .35, np.hypot((xx - 192) / 200, (yy - 230) / 290)); q = a / np.maximum(a.mean(2, keepdims=True), .02); col = g1(l ** 1.25) * (rgb(1, .80, .55) * .72 + q * rgb(.9, .8, .62) * .28); col = mix(rgb(.055, .038, .024) * np.ones_like(col), col, .18 + .82 * vg); br = gn(1.9, 3, 1, seed=321, lo=10)[:, :384]; d1, d2, _ = cells(np.random.RandomState(322).rand(420, 2)); cr = ss(.0035, .0004, d2 - d1)[:, :384]; col = np.clip(col * g1(1 + .07 * br) * g1(1 - .35 * cr), 0, 1); out = np.zeros((N, N, 3)); out[:, :384] = col
    p = Pad(128, 512, (30, 26, 22)); p.box(0, 0, 128, 170, (226, 216, 188), (150, 116, 50), 5); p.text('표창장', 20, 64, 30, (60, 40, 20)); [p.box(18 + (k % 2) * 4, 52 + k * 11, 110 - (k % 3) * 8, 55 + k * 11, (140, 128, 104)) for k in range(7)]; p.oval(64, 146, 12, 12, (170, 36, 30)); p.box(0, 171, 128, 341, (220, 212, 190), (60, 60, 66), 4); p.text('경찰', 22, 64, 204, (30, 40, 80)); [p.box(18, 226 + k * 11, 110 - (k % 3) * 12, 229 + k * 11, (140, 134, 120)) for k in range(6)]; p.oval(64, 316, 11, 11, (180, 150, 60)); p.box(0, 342, 128, 512, (74, 88, 96)); p.poly([(0, 430), (30, 410), (64, 428), (100, 404), (128, 424), (128, 512), (0, 512)], (40, 48, 44)); p.oval(92, 376, 12, 12, (222, 200, 150)); out[:, 384:] = worn(arr(p.done()), .08, 9); return out

def rug():
    """페르시아 양탄자: 네 귀가 대칭인 무늬. 가운데 메달, 덩굴, 세 겹 테두리"""
    h = N; y, x = np.mgrid[0:h, 0:h]; u, v = abs(x - h / 2 + .5) / (h / 2), abs(y - h / 2 + .5) / (h / 2); red, navy, cream, gold, grn = rgb(.34, .055, .05), rgb(.055, .075, .16), rgb(.66, .55, .40), rgb(.52, .34, .12), rgb(.10, .17, .13); c = np.ones((h, h, 3)) * red; U, V_ = u * 1.5, v
    def dots(c, per, r, col, off=0, amp=0): a = (U * per + off + amp * np.sin(V_ * per * 3.1)) % 1 - .5; b = (V_ * per + off) % 1 - .5; return mix(c, col, ss(r + .05, r, np.hypot(a, b)))
    th = np.arctan2(V_, U); q = np.hypot(U, V_); c = mix(c, navy, ss(.02, -.02, abs(((th * 4 / np.pi * 2 + q * 2.4) % 1) - .5) - .07) * .0); c = dots(c, 9, .20, rgb(.45, .12, .08)); c = dots(c, 9, .09, cream); c = dots(c, 9, .22, navy, .5); c = dots(c, 9, .12, gold, .5); c = dots(c, 18, .10, grn, .25)
    md = U * .8 + V_ * 1.05 + .03 * np.sin(th * 16); c = mix(c, cream, ss(.56, .55, md)); c = mix(c, navy, ss(.535, .525, md)); pet = .33 + .07 * np.cos(th * 8); c = np.where(g1((md < .5)), dots(c, 14, .14, gold, .2), c); c = mix(c, red, ss(pet + .01, pet, q)); c = mix(c, cream, ss(.012, .004, abs(q - pet))); c = mix(c, gold, ss(.16 + .03 * np.cos(th * 8), .15 + .03 * np.cos(th * 8), q)); c = mix(c, navy, ss(.085, .075, q)); c = mix(c, cream, ss(.035, .025, q))
    cn = (1 - u) * 1.5 + (1 - v) * 1.; c = mix(c, navy, ss(.62, .61, cn)); c = np.where(g1(cn < .6), dots(c, 12, .17, rgb(.5, .2, .12), .1), c)
    b = np.minimum((1 - u) * 1.5, 1 - v); s = np.where((1 - u) * 1.5 < (1 - v), V_, U)                                                              # 테두리
    c = np.where(g1(b < .25), navy, c); w = ((s * 11) % 1) - .5; c = mix(c, red, (b < .25) * ss(.34, .30, np.hypot(w, (b - .145) * 8))); c = mix(c, gold, (b < .25) * ss(.22, .17, np.hypot(w, (b - .145) * 9))); c = mix(c, cream, (b < .25) * ss(.09, .05, np.hypot(w, (b - .145) * 9)))
    for lo, hi, k in ((.235, .25, cream), (.215, .225, gold), (.055, .065, cream), (.035, .05, red), (0, .022, navy)): c = np.where(g1((b >= lo) & (b < hi)), k, c)
    wear = ss(.2, 2., gn(2.6, seed=331, lo=1)); c = c * g1(1 + .16 * gn(.8, 1, 9, seed=332, lo=8)); c = mix(c, c * .6 + .10, wear * .55); c = mix(c, g1(c.mean(2)) * rgb(1.08, .98, .86), .30) * .8; return srgb(np.clip(c, 0, 1))

def spines():
    """책등 열여섯 권(32픽셀씩)"""
    p = Pad(N, N); rs = np.random.RandomState(12); cols = [(74, 26, 22), (30, 44, 38), (26, 30, 52), (66, 46, 26), (40, 24, 20), (52, 54, 50), (84, 60, 32), (44, 18, 28)]; au = (196, 156, 84)
    for i in range(16):
        x = i * 32; c = cols[rs.randint(8)]; f = rs.uniform(.7, 1.15); c = tuple(int(min(255, v * f)) for v in c); p.box(x, 0, x + 32, 512, c); k = i % 4
        for y in ([40, 130, 330, 452] if k == 0 else [60, 440] if k == 1 else [24, 36, 470, 482] if k == 2 else [90, 170, 250, 330, 410]): p.box(x + 2, y, x + 30, y + (4 if k != 2 else 2), au if k != 3 else tuple(int(v * .6) for v in c))
        if k != 1: y = 62 if k == 0 else 110 if k == 2 else 184; p.box(x + 4, y, x + 28, y + 56, tuple(int(v * .5) for v in c)); [p.box(x + 8, y + 10 + 11 * j, x + 24 - (j % 2) * 4, y + 13 + 11 * j, au) for j in range(4)]
        if k == 1: [p.box(x + 11, 150 + 22 * j, x + 21, 164 + 22 * j, au) for j in range(7)]
    a = arr(p.done()); xs = (np.arange(N) % 32 - 15.5) / 16; return np.clip(a * g1((1 - .55 * abs(xs) ** 3)[None] * np.ones((N, 1))) * g1(1 + .10 * gn(1.8, seed=341, lo=3) + .05 * gn(.8, seed=342, lo=30)), 0, 1)

def crest():
    """왼쪽 위 경찰 문장(256), 오른쪽 위 깃발(256x170), 왼쪽 아래 도시 지도(256), 오른쪽 아래 사건 서류 겉장과 달력"""
    p = Pad(N, N, (150, 148, 138)); navy, au, dk = (28, 38, 74), (206, 168, 84), (18, 22, 40)
    def badge(cx, cy, r, bg):
        star = lambda q, m: [(cx + np.sin(k * np.pi / 8) * (q if k % 2 == 0 else m), cy - np.cos(k * np.pi / 8) * (q if k % 2 == 0 else m)) for k in range(16)]
        p.poly(star(r, r * .78), au); p.poly(star(r * .95, r * .75), (150, 116, 50)); p.oval(cx, cy, r * .66, r * .66, au); p.oval(cx, cy, r * .62, r * .62, navy); p.oval(cx, cy, r * .46, r * .46, None, au, r * .02)
        for s in (-1, 1): [p.oval(cx + s * np.sin(t) * r * .54, cy + np.cos(t) * r * .54, r * .055, r * .03, au) for t in np.linspace(.35, 2.5, 11)]
        p.poly([(cx, cy - r * .36), (cx + r * .24, cy - r * .22), (cx + r * .21, cy + r * .08), (cx, cy + r * .24), (cx - r * .21, cy + r * .08), (cx - r * .24, cy - r * .22)], au); p.poly([(cx, cy - r * .29), (cx + r * .18, cy - r * .18), (cx + r * .155, cy + r * .05), (cx, cy + r * .17), (cx - r * .155, cy + r * .05), (cx - r * .18, cy - r * .18)], (130, 30, 32)); p.text('경찰', r * .17, cx, cy + r * .36, (240, 224, 180))
    p.box(0, 0, 256, 256, (60, 58, 56)); badge(128, 128, 124, None); p.box(256, 0, 512, 170, navy); p.box(256, 0, 512, 9, au); p.box(256, 161, 512, 170, au); badge(384, 85, 66, navy)
    p.box(0, 256, 256, 512, (196, 190, 166)); rs = np.random.RandomState(7); p.poly([(0, 420), (60, 436), (120, 410), (190, 452), (256, 440), (256, 512), (0, 512)], (128, 152, 158)); p.poly([(0, 256), (26, 256), (60, 340), (48, 436), (0, 424)], (128, 152, 158))
    [p.line([(30 + 15 * k, 262), (34 + 15 * k, 430)], (150, 142, 118), 2.6 if k % 4 == 0 else 1) for k in range(15)]; [p.line([(44, 270 + 13 * k), (252, 266 + 13 * k)], (150, 142, 118), 2.6 if k % 4 == 1 else 1) for k in range(13)]; [p.oval(70 + rs.rand() * 160, 280 + rs.rand() * 120, 3, 3, (170, 40, 36)) for _ in range(9)]; p.text('도시 지도', 15, 196, 484, (60, 54, 44)); p.box(0, 256, 256, 512, None, (70, 50, 34), 5)
    p.box(256, 170, 384, 340, (176, 146, 96)); p.text('사건', 30, 320, 206, (40, 30, 24)); p.text('413', 26, 320, 244, (40, 30, 24)); p.box(270, 276, 370, 278, (90, 70, 44)); p.box(270, 290, 350, 292, (90, 70, 44)); p.text('기밀', 24, 342, 316, (170, 30, 26), 9); p.box(384, 170, 512, 340, (176, 146, 96)); p.text('미해결', 24, 448, 210, (40, 30, 24)); [p.box(400, 240 + 14 * k, 496 - (k % 3) * 14, 243 + 14 * k, (100, 80, 52)) for k in range(6)]
    p.box(256, 340, 384, 512, (232, 226, 210)); p.box(256, 340, 384, 372, (150, 32, 30)); p.text('12 월', 18, 320, 356, (240, 230, 210)); [p.box(264 + 16 * (k % 7), 384 + 21 * (k // 7), 275 + 16 * (k % 7), 395 + 21 * (k // 7), (190, 60, 56) if k % 7 == 0 else (120, 116, 108)) for k in range(33)]
    p.box(384, 340, 512, 512, (40, 30, 24)); p.box(390, 380, 506, 420, (196, 156, 84)); p.text('경찰청장', 24, 448, 400, (30, 22, 18)); p.box(390, 430, 506, 506, (222, 214, 190)); p.text('기밀', 20, 448, 448, (170, 30, 26)); [p.box(398, 466 + 9 * k, 498 - (k % 2) * 20, 468 + 9 * k, (120, 112, 96)) for k in range(4)]
    return worn(arr(p.done()), .06, 60, (1, .98, .92))

def misc():
    """잡것 열여섯 칸(128픽셀): 시계 글자판, 약병 딱지 둘, 산소통 딱지, 전화 다이얼, 압력 눈금, 신문 앞장(2x2 칸), 전단, 천막 줄무늬"""
    p = Pad(N, N, (60, 58, 54)); pp, ink = (226, 216, 190), (34, 28, 26)
    p.box(0, 0, 128, 128, (70, 48, 26)); p.oval(64, 64, 62, 62, (230, 222, 198)); [p.line([(64 + np.sin(k * np.pi / 6) * 50, 64 - np.cos(k * np.pi / 6) * 50), (64 + np.sin(k * np.pi / 6) * 58, 64 - np.cos(k * np.pi / 6) * 58)], ink, 4 if k % 3 == 0 else 2) for k in range(12)]; [p.text(t, 15, 64 + x * 39, 64 + y * 39, ink) for t, x, y in (('12', 0, -1), ('3', 1, 0), ('6', 0, 1), ('9', -1, 0))]; p.line([(64, 64), (34, 64)], ink, 5); p.line([(64, 66), (64, 18)], ink, 3); p.oval(64, 64, 4, 4, ink)   # 아홉 시를 가리킨다
    p.box(128, 0, 256, 128, pp, (40, 70, 90), 5); p.text('진정제', 34, 192, 50, (30, 54, 74)); [p.box(146, 82 + 10 * k, 238 - 14 * (k % 2), 85 + 10 * k, (120, 130, 136)) for k in range(3)]
    p.box(256, 0, 384, 128, pp, (150, 36, 30), 5); p.text('심장약', 34, 320, 50, (140, 30, 26)); [p.box(274, 82 + 10 * k, 366 - 14 * (k % 2), 85 + 10 * k, (140, 126, 120)) for k in range(3)]
    p.box(384, 0, 512, 128, (40, 92, 76)); p.text('산소', 62, 448, 64, (236, 232, 214))
    p.box(0, 128, 128, 256, (22, 22, 24)); p.oval(64, 192, 58, 58, (52, 52, 56)); [p.oval(64 + np.sin(a) * 42, 192 - np.cos(a) * 42, 9.5, 9.5, (8, 8, 9)) for a in np.linspace(-.3, 4.9, 10)]; p.oval(64, 192, 22, 22, (200, 190, 164)); p.text('12', 14, 64, 192, ink)
    p.box(128, 128, 256, 256, (30, 30, 32)); p.oval(192, 192, 58, 58, (224, 220, 206)); [p.line([(192 + np.sin(a) * 42, 192 - np.cos(a) * 42), (192 + np.sin(a) * 52, 192 - np.cos(a) * 52)], ink, 3) for a in np.linspace(-2.2, 2.2, 9)]; p.line([(192, 192), (164, 168)], (170, 30, 26), 4); p.oval(192, 192, 6, 6, ink)
    for x0 in range(256, 512, 32): p.box(x0, 128, x0 + 32, 256, (150, 30, 32) if x0 // 32 % 2 else (222, 206, 172))                                  # 천막 줄무늬
    p.box(0, 256, 256, 512, (214, 206, 180)); p.text('하트일보', 40, 128, 284, ink); p.box(8, 308, 248, 311, ink); p.text('이백 명', 46, 128, 342, ink); p.text('그날 밤', 22, 60, 384, ink); p.box(112, 372, 248, 450, (54, 50, 50)); p.poly([(112, 450), (134, 404), (150, 424), (176, 388), (196, 426), (226, 402), (248, 450)], (150, 142, 130)); [p.box(8 + 82 * (k % 3), 404 + 8 * (k // 3), 8 + 82 * (k % 3) + 72, 407 + 8 * (k // 3), (112, 106, 98)) for k in range(39) if not (k % 3 and k // 3 < 6)]
    p.box(256, 256, 384, 384, (236, 230, 214)); [p.box(266, 268 + 9 * k, 374 - (k * 7 % 23), 271 + 9 * k, (110, 106, 110)) for k in range(12)]; p.box(384, 256, 512, 384, (20, 20, 22)); p.oval(448, 320, 50, 50, (70, 66, 60)); p.oval(448, 320, 42, 42, (24, 24, 26))
    p.box(256, 384, 384, 512, (232, 200, 120)); p.text('열쇠', 40, 320, 448, ink); p.box(384, 384, 512, 512, (120, 24, 24)); p.text('석유', 46, 448, 448, (236, 220, 180)); return worn(arr(p.done()), .05, 70, (1, .98, .93))
_memo = {}
def TEX(k):
    if k not in _memo: _memo[k] = globals()[k]()
    return _memo[k]
PICS = [globals()[k] for k in PIC]
TILES = [globals()[k] for k in LAY]
if __name__ == '__main__':
    out = sys.argv[1]; T = [TEX(k) for k in LAY]
    sheet = Image.new('RGB', (N * 4, N * 4)); nm = Image.new('RGB', (N * 4, N * 4))
    for i, (c, n) in enumerate(T):
        sheet.paste(Image.fromarray((srgb(c) * 255).astype(np.uint8)), (i % 4 * N, i // 4 * N)); nm.paste(Image.fromarray((n * 255).astype(np.uint8)), (i % 4 * N, i // 4 * N))
    sheet.resize((1400, 1400)).save(out, quality=88); nm.resize((1400, 1400)).save(out.replace('.jpg', '_n.jpg'), quality=88)
    q = Image.new('RGB', (N * 4, N * 2))
    for i, k in enumerate(PIC): q.paste(Image.fromarray((TEX(k) * 255).astype(np.uint8)), (i % 4 * N, i // 4 * N))
    q.save(out.replace('.jpg', '_p.jpg'), quality=90)
