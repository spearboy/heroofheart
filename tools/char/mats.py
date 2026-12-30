"""재질: 텍셀 값 c(위치 P, 법선 N, u v su sv 가장자리 거리 d, ao) → 색, 거칠기, 금속, 높이(m), 발광"""
import numpy as np
from kit import *
rgb = lambda *c: np.array(c, float)
mix = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]
g = lambda x, c, w: np.exp(-((x - c) / w) ** 2)

def stitch(s, d, at, period=.0085, w=.0011):
    f = np.mod(s / period, 1); return ss(.12, .22, f) * ss(.88, .78, f) * g(d, at, w)
def along(c):
    """가장자리를 따라 잰 길이"""
    a = np.minimum(c['su'], c['L'] - c['su']); b = np.minimum(c['sv'], c['H'] - c['sv']); return np.where(a < b, c['sv'], c['su'])
def rivets(c, inset, step, r):
    """가장자리 안쪽에 고르게 박힌 못까지의 거리"""
    best = np.full(c['su'].shape, 9.)
    for x, y, L, H in ((c['su'], c['sv'], c['L'], c['H']), (c['sv'], c['su'], c['H'], c['L'])):
        n = np.maximum(np.round((L - 2 * inset) / step), 1); st = (L - 2 * inset) / n; k = clamp(np.round((x - inset) / np.maximum(st, 1e-6)), 0, n); dx = x - inset - k * st
        dy = np.minimum(abs(y - inset), abs(H - inset - y)); best = np.minimum(best, np.hypot(dx, dy))
    return best
def scratch(P, seed, n=3):
    r = 0
    for i in range(n):
        q = np.random.default_rng(seed + i).normal(size=(3, 3)); q, _ = np.linalg.qr(q); X = P @ q; r = np.maximum(r, ss(.80, .90, noise(X * [9, 900, 900], 1, seed + i)) * ss(.5, .7, noise(X * [6, 30, 30], 1, seed + 9 + i)))
    return r

def steel(c, base=.20, light=.62, warm=(1, .965, .92), border=True, soot=1.):
    P, d, ao = c['P'], c['d'], c['ao']; n1 = fbm(P, 38, 4, 1); n2 = fbm(P, 11, 3, 5); n3 = fbm(P, 260, 2, 8); s = scratch(P, 3)
    wear = clamp(ss(.0052, .0004, d + (n1 - .5) * .010) + .55 * ss(.62, .80, n1 * .6 + n3 * .4)) * ss(.25, .6, ao)
    v = base * (.62 + .75 * n2); col = v[..., None] * rgb(*warm); col = mix(col, light * rgb(1, .97, .93), clamp(wear * .85 + s * .30))
    dark = clamp((.72 - ao) * 1.9) * (.6 + .8 * n1) * soot; col = mix(col, rgb(.030, .025, .021), clamp(dark))
    rust = ss(.56, .84, fbm(P, 24, 4, 21)) * ss(.85, .35, ao) * .40; col = mix(col, rgb(.115, .050, .022), rust)
    rough = .40 + .20 * (n1 - .5) + .10 * (n3 - .5) - .13 * wear - .06 * s + .38 * clamp(dark) + .35 * rust; metal = 1 - .75 * clamp(dark) - .6 * rust
    h = .00045 * (fbm(P, 60, 3, 2) - .5) + .00012 * (n3 - .5) - .00010 * s - .00035 * ss(.72, .86, fbm(P, 70, 2, 33))
    if border:
        big = (np.minimum(c['L'], c['H']) > .045); gr = g(d, .0105, .0010) * big; h -= .0011 * gr; col = mix(col, rgb(.03, .026, .024), clamp(gr * .75)); rough += .3 * gr
        r = rivets(c, .0065, .042, 0); rv = ss(.0034, .0026, r) * big; h += .0016 * np.sqrt(clamp(1 - (r / .0034) ** 2)) * big; col = mix(col, rgb(.46, .30, .17), rv * .9); rough = lerp(rough, .34, rv); ring = g(r, .0040, .0008) * big; col = mix(col, rgb(.025, .02, .018), clamp(ring * .8))
    return dict(col=col, rough=rough, metal=metal, h=h)
def bronze(c):
    q = steel(c, .34, .60, (1.0, .62, .31), border=False); q['col'] = q['col'] * rgb(1, .80, .56); return q
def chain(c):
    """그을린 청동 사슬. 군데군데 아직 달아올라 있다"""
    q = steel(c, .30, .74, (1, .68, .36), border=False, soot=.9); heat = ss(.56, .74, fbm(c['P'], 30, 3, 4)); q['col'] = mix(q['col'], rgb(.20, .055, .02), heat * .6); q['emi'] = rgb(1., .24, .025) * (heat * .55)[..., None]; return q

def cloth(c, tint, weave=.0034, rough=.88, amp=.00020, dust=1., hem=True, warp=1.):
    P, d, ao = c['P'], c['d'], c['ao']; n1 = fbm(P, 16, 4, 2); n2 = fbm(P, 90, 3, 6); n3 = fbm(P, 420, 2, 9); a, b = c['su'], c['sv']
    tw = .5 + .5 * sin((a + b) * 2 * pi / weave + 1.2 * n2); th = .5 + .5 * sin((a - b) * 2 * pi / (weave * .52)); w = tw * (.6 + .4 * th)
    col = np.asarray(tint) * (.70 + .55 * n1 + .22 * (w - .5) + .30 * (n3 - .5))[..., None]; crease = ss(.55, .75, 1 - abs(fbm(P * [1, .55, 1], 26, 3, 12) * 2 - 1))
    h = amp * w + .0022 * (fbm(P * [1, .5, 1], 20, 3, 3) - .5) + .0006 * crease + .00025 * (n3 - .5); col = col * (1 + .28 * crease[..., None] * (n2 - .2)[..., None])
    e = ss(.012, .0, d + (n2 - .5) * .016) * hem; col = mix(col, np.asarray(tint) * 2.4 + rgb(.03, .026, .022), clamp(e * .42))
    r = np.full(d.shape, rough) - .10 * crease
    if hem:
        s = along(c); st = stitch(s, d, .0125); h += .0007 * st - .0011 * g(d, .0125, .0026) + .0009 * ss(.0125, .009, d); col = mix(col, np.asarray(tint) * 3.4 + .045, clamp(st * .8))
    low = ss(-.25, -.62, P[..., 1]) * dust * (.35 + .9 * n1); col = mix(col, rgb(.115, .092, .070), clamp(low * .55)); col = col * (.45 + .55 * ss(.15, .85, ao))[..., None]
    return dict(col=col, rough=r, metal=np.zeros(d.shape), h=h)

def leather(c, tint=(.050, .031, .023), rough=.48, st=True, grain=1.):
    P, d, ao = c['P'], c['d'], c['ao']; n1 = fbm(P, 20, 4, 4); n2 = fbm(P, 120, 3, 7); T = np.asarray(tint)
    cell = abs(noise(P, 330, 1) - .5) + abs(noise(P, 410, 2) - .5); pore = ss(.22, .05, cell); crk = ss(.80, .97, 1 - abs(fbm(P, 34, 4, 15) * 2 - 1)) * ss(.45, .7, n1)
    col = T * (.60 + .85 * n1 - .35 * pore + .15 * (n2 - .5))[..., None]; wear = clamp(ss(.0065, .0, d + (n2 - .5) * .009) + .6 * ss(.66, .80, fbm(P, 30, 4, 18))); col = mix(col, T * 2.7 + rgb(.030, .018, .010), wear * .62); col = mix(col, T * .35, crk * .7)
    h = -.00022 * pore * grain - .00045 * crk + .0012 * (fbm(P, 22, 3, 5) - .5); r = rough + .16 * (n1 - .5) + .14 * pore - .10 * wear + .18 * crk
    if st: s = along(c); q = stitch(s, d, .0068, .0075, .00095); h += .0008 * q - .0010 * g(d, .0068, .0022); col = mix(col, rgb(.30, .205, .125), clamp(q * .85)); r = r + .2 * q
    dirt = clamp((.65 - ao) * 1.6); col = mix(col, T * .22, dirt); low = ss(-.62, -.95, P[..., 1]) * (.3 + n1); col = mix(col, rgb(.105, .085, .066), clamp(low * .42)); r = r + .25 * low
    return dict(col=col, rough=r, metal=np.zeros(d.shape), h=h)
def strap(c):
    w = np.maximum(abs(c['q0']).max(), 1e-3); c = dict(c); top = c['q1'] > c['q1'].max() * .5; hw = c['hw']; e = hw - abs(c['q0']); q = leather(c, (.078, .044, .027), .46, st=False); P = c['P']
    t = stitch(c['sv'], e, .0042, .0075, .00095) * top; q['h'] += .0008 * t - .0008 * g(e, .0042, .0018) * top; q['col'] = mix(q['col'], rgb(.34, .24, .15), clamp(t * .85)); wear = ss(.0035, .0, e + (fbm(P, 90, 3) - .5) * .004); q['col'] = mix(q['col'], rgb(.27, .16, .095), clamp(wear * .5)); return q
def rubber(c):
    P = c['P']; n = fbm(P, 60, 3); tr = ss(.35, .5, abs(np.mod(c['sv'] / .016, 1) - .5) * 2) * (c['mat_part'] == 1); col = rgb(.040, .036, .033) * (.7 + .8 * n)[..., None]; col = mix(col, rgb(.13, .11, .088), clamp(ss(.45, .7, n) * .7)); return dict(col=col, rough=.86 - .1 * n, metal=0 * n, h=.0025 * tr + .0006 * n)

def suit(c, B, tint=(.027, .026, .032)):
    """활동복: 굽는 곳은 가로 골, 나머지는 촘촘한 직물에 봉제선"""
    P, ao = c['P'], c['ao']; rib = np.zeros(P.shape[:-1]); wr = rib.copy(); seam = rib.copy(); X = P.copy(); X[..., 0] = abs(X[..., 0])
    for bone, rng in (('elL', .085), ('knL', .10)):
        b = B[bone]; q = (X - b.p) @ b.R; y = q[..., 1]; m = np.exp(-(y / rng) ** 4); a = np.arctan2(q[..., 0], q[..., 2]); near = np.hypot(q[..., 0], q[..., 2]) < .13; m = m * near; rib = np.maximum(rib, m)
        wr += m * sin(y / .0125 * 2 * pi + .8 * sin(a * 2) + 2 * noise(P, 18)) * .5
    for bone, L in (('shL', .29), ('elL', .26), ('hipL', .43)):
        b = B[bone]; q = (X - b.p) @ b.R; y = q[..., 1]; a = np.arctan2(q[..., 0], q[..., 2]); rr = np.hypot(q[..., 0], q[..., 2]); m = ss(.02, -.02, y) * ss(-L - .02, -L + .02, y) * (rr < .13); seam = np.maximum(seam, m * g(abs(np.mod(a - 1.2 + pi, 2 * pi) - pi) * rr, 0, .0016)); seam = np.maximum(seam, m * g(abs(np.mod(a + 1.7 + pi, 2 * pi) - pi) * rr, 0, .0016))
    n1 = fbm(P, 18, 4, 3); n3 = fbm(P, 380, 2, 5); w = .5 + .5 * sin(P[..., 1] * 2 * pi / .0036 + n1) * sin((P[..., 0] + P[..., 2]) * 2 * pi / .0036)
    fold = 1 - abs(fbm(P * [1, 1.8, 1], 13, 3, 8) * 2 - 1); h = .0011 * wr * rib + .00016 * w * (1 - rib) - .0012 * seam + .0030 * ss(.5, .95, fold) * (1 - .6 * rib)
    col = rgb(*tint) * (.62 + .75 * n1 + .22 * (w - .5) + .35 * (n3 - .5))[..., None]; col = mix(col, rgb(*tint) * 1.08, rib * .55); col = col * (1 + .5 * (wr * rib))[..., None]; col = mix(col, rgb(*tint) * .44, clamp(seam)); col = col * (.45 + .55 * ss(.1, .85, ao))[..., None]
    return dict(col=np.maximum(col, 0), rough=.84 - .16 * rib + .08 * (n3 - .5), metal=0 * n1, h=h)
def glove(c, B, tint=(.024, .021, .021)):
    q = leather({**c, 'd': np.full(c['d'].shape, .05)}, tint, .46, st=False); P = c['P']; X = P.copy(); X[..., 0] = abs(X[..., 0])
    for i in range(5):
        for k in 'abc':
            b = B[f'f{i}{k}L']; r = (X - b.p) @ b.R; y = r[..., 1]; m = np.exp(-(np.linalg.norm(r, axis=-1) / .016) ** 4); q['h'] += m * .0006 * sin(y / .0036 * 2 * pi); q['col'] = q['col'] * (1 - .25 * m * (sin(y / .0036 * 2 * pi) > .2))[..., None]
    return q

def ember(c):
    P = c['P']; n = fbm(P, 95, 4, 2); r = ss(.72, .98, 1 - abs(fbm(P, 60, 4, 6) * 2 - 1)); hot = clamp(r * 1.1 + ss(.5, .75, n) * .55); col = mix(rgb(.020, .014, .012) + 0 * P, rgb(.30, .08, .02), hot)
    return dict(col=col, rough=.75 - .2 * hot, metal=0 * n, h=.0016 * (n - .5) - .0008 * r, emi=mix(rgb(.16, .018, .002) + 0 * P, rgb(1., .34, .055), hot))

def skin(c, b, hair=(.016, .013, .013), tone=(.500, .300, .218), scar=1., beard=1., brow=1., lips=(.360, .130, .115)):
    """tone 살빛, scar 오른눈 흉터, beard 수염 자국, brow 눈썹 굵기, lips 입술색"""
    k_scar, k_beard, k_brow = scar, beard, brow
    P, ao = c['P'], c['ao']; X = P.copy(); X[..., 0] = abs(X[..., 0]); n1 = fbm(P, 45, 4, 1); n2 = fbm(P, 300, 3, 4); n3 = fbm(P, 900, 2, 6); blob = lambda x, y, z, r: np.exp(-(((X - [x, y, z]) / r) ** 2).sum(-1))
    col = rgb(*tone) * (.90 + .20 * n1)[..., None]; e = b.eye                                       # 살빛
    red = .55 * blob(0, .600, .165, [.017, .020, .03]) + .50 * blob(.050, .598, .125, [.024, .022, .04]) + .55 * blob(.080, .625, .03, [.015, .04, .03]) + .25 * blob(0, .545, .14, [.03, .02, .03]); col = mix(col, rgb(*tone) * rgb(1.08, .67, .69), clamp(red * .60 + .10 * (n1 - .5)))
    lip = c['lip']; col = mix(col, rgb(*lips), lip * .75)
    eyer = blob(e[0], e[1] - .003, e[2] + .012, [.024, .017, .03]); col = mix(col, rgb(*tone) * rgb(.54, .43, .50), clamp(eyer * .55)); lid = c['lid']; col = mix(col, rgb(.055, .030, .026), clamp(lid * .9))
    beard = ss(.605, .560, P[..., 1]) * ss(.02, .09, P[..., 2]) * (1 - lip) * ss(.50, .515, P[..., 1]) * k_beard; stub = ss(.55, .75, noise(P, 700, 3)); col = mix(col, rgb(.150, .105, .092), clamp(beard * (.22 + .22 * stub)))
    freck = ss(.72, .80, noise(P, 260, 11)) * blob(.03, .61, .14, [.05, .03, .05]); col = mix(col, rgb(.30, .14, .09), freck * .35)
    scar = g((X - [0, 0, 0])[..., 0] * 0 + (P[..., 0] + .030 + (P[..., 1] - .655) * .28), 0, .0011) * ss(.612, .622, P[..., 1]) * ss(.690, .680, P[..., 1]) * (P[..., 2] > .08) * k_scar; col = mix(col, rgb(*tone) * rgb(1.24, 1.23, 1.38), clamp(scar * .75))   # 오른눈을 지나는 흉터
    # 눈썹: 바깥으로 누운 털
    x = X[..., 0]; mid = .6585 + .0045 * ss(.012, .036, x) - .0070 * ss(.036, .060, x); th = .0052 * k_brow * ss(.009, .020, x) * ss(.062, .040, x) + 1e-4; hairn = noise(np.stack([x * 260 + (P[..., 1] - mid) * 700, (P[..., 1] - mid) * 1500 - x * 420, P[..., 2] * 60], -1)); br = ss(1.25, .35, abs(P[..., 1] - mid) / th) * (P[..., 2] > .07); brow = br * ss(.008, .015, x) * ss(.12, .42, hairn + .42 * br) * (1 - clamp(scar * 1.4)); col = mix(col, rgb(*hair) * 1.3, clamp(brow * .92))
    # 두피와 구레나룻
    hl = c['scalp']; col = mix(col, rgb(*hair) * (1 + n2)[..., None], clamp(hl * .96))
    pore = ss(.60, .80, noise(P, 620, 5)); h = -.00010 * pore - .00006 * (n3 - .5) + .0003 * (n1 - .5) + .00016 * brow + .0002 * hl * noise(P * [1, .2, 1], 900) + .0004 * scar - .00025 * lip * ss(.4, .7, noise(P * [3, .5, 1], 300))
    oil = blob(0, .610, .165, [.02, .04, .04]) + .6 * blob(0, .690, .14, [.05, .025, .04]); r = .56 - .13 * clamp(oil) + .10 * (n2 - .5) - .18 * lip + .25 * hl + .12 * beard; col = col * (.62 + .38 * ss(.05, .8, ao))[..., None]
    return dict(col=np.maximum(col, 0), rough=r, metal=0 * n1, h=h)
def eye(c, iris=(.85, .34, .05)):
    a, t = c['ang'], c['tha']; P = c['P']; n = noise(np.stack([cos(t) * 14, sin(t) * 14, a * 9], -1), 1); fib = noise(np.stack([cos(t) * 34, sin(t) * 34, a * 3], -1), 1); R = .40; pu = .155
    wh = rgb(.66, .60, .56) * (1 - .30 * ss(.6, 1.2, a))[..., None]; v = ss(.60, .72, noise(np.stack([cos(t) * 9 + a * 5, sin(t) * 9 - a * 4, a * 12], -1), 1)) * ss(.5, 1., a); wh = mix(wh, rgb(.55, .16, .12), v * .5)
    k = a / R; ir = np.asarray(iris) * (.40 + 1.0 * fib * n + .5 * ss(.75, .45, k))[..., None]; ir = mix(ir, rgb(.10, .02, .005), ss(.80, 1.0, k) * .9); col = mix(ir, wh, ss(R * .97, R * 1.05, a)); col = mix(rgb(.004, .003, .003) + 0 * P, col, ss(pu * .9, pu * 1.1, a))
    glow = ss(pu, pu * 1.4, a) * ss(R * 1.0, R * .80, a); return dict(col=col, rough=np.full(a.shape, .06), metal=0 * a, h=0 * a, emi=(ir * 1.0) * glow[..., None])
