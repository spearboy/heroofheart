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

def skin(c, b, hair=(.016, .013, .013), tone=(.500, .300, .218), scar=1., beard=1., brow=1., lips=(.360, .130, .115), strands=0., ring=1.):
    """tone 살빛, scar 오른눈 흉터, beard 수염 자국, brow 눈썹 굵기, lips 입술색, strands 눈썹과 머리선을 한 올씩 그린다(0 이면 예전 그림), ring 눈두덩 그늘의 세기"""
    k_scar, k_beard, k_brow = scar, beard, brow
    P, ao = c['P'], c['ao']; X = P.copy(); X[..., 0] = abs(X[..., 0]); n1 = fbm(P, 45, 4, 1); n2 = fbm(P, 300, 3, 4); n3 = fbm(P, 900, 2, 6); blob = lambda x, y, z, r: np.exp(-(((X - [x, y, z]) / r) ** 2).sum(-1))
    col = rgb(*tone) * (.90 + .20 * n1)[..., None]; e = b.eye                                       # 살빛
    red = .55 * blob(0, .600, .165, [.017, .020, .03]) + .50 * blob(.050, .598, .125, [.024, .022, .04]) + .55 * blob(.080, .625, .03, [.015, .04, .03]) + .25 * blob(0, .545, .14, [.03, .02, .03]); col = mix(col, rgb(*tone) * rgb(1.08, .67, .69), clamp(red * .60 + .10 * (n1 - .5)))
    lip = c['lip']; col = mix(col, rgb(*lips), lip * .75)
    eyer = blob(e[0], e[1] - .003, e[2] + .012, [.024, .017, .03]); col = mix(col, rgb(*tone) * rgb(.54, .43, .50), clamp(eyer * .55 * ring)); lid = c['lid']; col = mix(col, rgb(.055, .030, .026), clamp(lid * .9))
    beard = ss(.605, .560, P[..., 1]) * ss(.02, .09, P[..., 2]) * (1 - lip) * ss(.50, .515, P[..., 1]) * k_beard; stub = ss(.55, .75, noise(P, 700, 3)); col = mix(col, rgb(.150, .105, .092), clamp(beard * (.22 + .22 * stub)))
    freck = ss(.72, .80, noise(P, 260, 11)) * blob(.03, .61, .14, [.05, .03, .05]); col = mix(col, rgb(.30, .14, .09), freck * .35)
    scar = g((X - [0, 0, 0])[..., 0] * 0 + (P[..., 0] + .030 + (P[..., 1] - .655) * .28), 0, .0011) * ss(.612, .622, P[..., 1]) * ss(.690, .680, P[..., 1]) * (P[..., 2] > .08) * k_scar; col = mix(col, rgb(*tone) * rgb(1.24, 1.23, 1.38), clamp(scar * .75))   # 오른눈을 지나는 흉터
    # 눈썹: 바깥으로 누운 털
    x = X[..., 0]; mid = .6585 + .0045 * ss(.012, .036, x) - .0070 * ss(.036, .060, x); th = .0052 * k_brow * ss(.009, .020, x) * ss(.062, .040, x) + 1e-4; hairn = noise(np.stack([x * 260 + (P[..., 1] - mid) * 700, (P[..., 1] - mid) * 1500 - x * 420, P[..., 2] * 60], -1)); br = ss(1.25, .35, abs(P[..., 1] - mid) / th) * (P[..., 2] > .07); brow = br * ss(.008, .015, x) * ss(.12, .42, hairn + .42 * br) * (1 - clamp(scar * 1.4)); col0 = col; col = mix(col, rgb(*hair) * 1.3, clamp(brow * .92))
    if strands:                                                                                      # 한 올씩: 안쪽은 위로 서고 바깥으로 갈수록 눕는다
        col = col0; dy = P[..., 1] - mid; an = lerp(1.15, .10, ss(.010, .040, x)) * np.where(dy > .001, .8, 1.); wd = .0050 * k_brow * ss(.006, .020, x) * lerp(1, .42, ss(.034, .060, x)) + 2e-4; den = ss(1.15, .30, abs(dy) / wd) * ss(.0075, .0150, x) * ss(.0630, .0520, x) * (P[..., 2] > .07); st = noise(np.stack([(-sin(an) * x + cos(an) * dy) * 1150, (cos(an) * x + sin(an) * dy) * 110, 0 * x], -1), 1, 7); brow = ss(.34, .62, st * .75 + den * .62) * den ** .6 * (1 - clamp(scar * 1.4)) * strands; col = mix(col, rgb(*hair) * 1.2, clamp(brow * .94))
    # 두피와 구레나룻
    hl = c['scalp']
    if strands: a_ = np.arctan2(x, P[..., 2] - .03); ln = np.interp(a_, [0, .55, .95, 1.35, 1.6, 2.1, pi], [.708, .712, .690, .640, .640, .605, .570]); hl = ss(-.010, .016, P[..., 1] - ln + (noise(P * [900, 70, 900], 1, 5) - .5) * .022) * strands
    col = mix(col, rgb(*hair) * (1 + n2)[..., None], clamp(hl * .96))
    pore = ss(.60, .80, noise(P, 620, 5)); h = -.00010 * pore - .00006 * (n3 - .5) + .0003 * (n1 - .5) + .00016 * brow + .0002 * hl * noise(P * [1, .2, 1], 900) + .0004 * scar - .00025 * lip * ss(.4, .7, noise(P * [3, .5, 1], 300))
    oil = blob(0, .610, .165, [.02, .04, .04]) + .6 * blob(0, .690, .14, [.05, .025, .04]); r = .56 - .13 * clamp(oil) + .10 * (n2 - .5) - .18 * lip + .25 * hl + .12 * beard; col = col * (.62 + .38 * ss(.05, .8, ao))[..., None]
    return dict(col=np.maximum(col, 0), rough=r, metal=0 * n1, h=h)
def oral(q, c):
    """입 안과 콧구멍 속: 살빛 대신 젖은 검붉은 살. 빛나는 무늬도 지운다"""
    k = clamp(c['oral']); n = fbm(c['P'], 240, 2, 21); q = dict(q); q['col'] = mix(q['col'], rgb(.105, .022, .026) * (.8 + .4 * n)[..., None], k); q['rough'] = lerp(q['rough'], .34, k); q['h'] = q['h'] * (1 - k)
    if 'emi' in q: q['emi'] = q['emi'] * (1 - k)[..., None]
    return q
def teeth(c):
    """이: 세로 틈과 잇몸"""
    a, h = abs(c['arc']), c['crown']; n = fbm(c['P'], 300, 2, 31); gap = g(np.mod(a + .0042, .0084) - .0042, 0, .00045); gum = ss(.0068, .0085, h + .0006 * sin(a / .0084 * 2 * pi))
    col = rgb(.58, .545, .47) * ((.88 + .2 * n) * (1 - .25 * ss(.02, .03, a)))[..., None]; col = mix(col, rgb(.12, .09, .07), clamp(gap * .85)); col = mix(col, rgb(.30, .075, .08), gum)
    return dict(col=col, rough=lerp(.2, .42, gum), metal=0 * h, h=-.00025 * gap + .0002 * gum)
def tongue(c):
    n = fbm(c['P'], 180, 3, 33); return dict(col=rgb(.36, .10, .105) * (.8 + .4 * n)[..., None], rough=.40 + .1 * n, metal=0 * n, h=.00012 * (n - .5))
def eye(c, iris=(.85, .34, .05), ey=None):
    """ey: 눈 중심의 높이. 주면 윗눈꺼풀이 드리우는 그늘을 눈알 위쪽에 칠한다(눈이 얼굴에 박혀 보인다)"""
    a, t = c['ang'], c['tha']; P = c['P']; n = noise(np.stack([cos(t) * 14, sin(t) * 14, a * 9], -1), 1); fib = noise(np.stack([cos(t) * 34, sin(t) * 34, a * 3], -1), 1); R = .40; pu = .155
    wh = rgb(.62, .565, .53) * (1 - .30 * ss(.6, 1.2, a))[..., None]; v = ss(.60, .72, noise(np.stack([cos(t) * 9 + a * 5, sin(t) * 9 - a * 4, a * 12], -1), 1)) * ss(.5, 1., a); wh = mix(wh, rgb(.55, .16, .12), v * .5)
    k = a / R; ir = np.asarray(iris) * (.40 + 1.0 * fib * n + .5 * ss(.75, .45, k))[..., None]; ir = mix(ir, rgb(.10, .02, .005), ss(.80, 1.0, k) * .9); col = mix(ir, wh, ss(R * .97, R * 1.05, a)); col = mix(rgb(.004, .003, .003) + 0 * P, col, ss(pu * .9, pu * 1.1, a))
    glow = ss(pu, pu * 1.4, a) * ss(R * 1.0, R * .80, a); sh = 1 - .55 * ss(.0005, .0095, P[..., 1] - ey) if ey is not None else 1 + 0 * a
    return dict(col=col * sh[..., None], rough=np.full(a.shape, .06), metal=0 * a, h=0 * a, emi=(ir * 1.0) * (glow * sh)[..., None])

# ───────────────────────── 마감 (나중에 더한 것. finish 에서 부품 고유의 층과 선을 얹는다. k 는 0~1 마스크) ─────────────────────────
def trimmed(out, c, k, rim=.0115, drop=.0011, field=.86, rough=.09, line=.0075, lw=.0012, light=(.62, .595, .56), lit=.50, dark=.75):
    """넓은 판을 두 단으로: 도드라진 밝은 테, 한 단 내려앉은 어둡고 거친 안쪽, 그 안에 새긴 줄. 작은 판은 저절로 빠진다"""
    d = c['d']; k = k * (np.minimum(c['L'], c['H']) > rim * 4) * (d > -.001); w = .0016; band = ss(rim + w, rim - w, d) * k; inn = ss(rim - w, rim + w, d) * k; n = fbm(c['P'], 70, 3, 14); st = g(d, rim + w, .0016) * k; ln = g(d, rim + line, lw) * k * (line > 0); hi = g(d, rim - w, .0016) * k * (.35 + .9 * n)
    out['h'] += drop * band - .0009 * ln; out['col'] = mix(out['col'], out['col'] * field, inn); out['col'] = mix(out['col'], out['col'] * .18, clamp(dark * (st + ln))); out['col'] = mix(out['col'], rgb(*light), clamp(lit * hi)); out['rough'] = clamp(out['rough'] + rough * inn + .18 * clamp(st + ln) - .07 * hi, .05, 1)
def dents(out, c, k, f=62, a=.0009, seed=41):
    """망치로 두드린 자국"""
    n = noise(c['P'], f, seed); out['h'] -= a * ss(.45, .95, n) * k; out['rough'] = out['rough'] + .08 * (n - .5) * k
def groove(out, c, k, x, w=.0013, depth=.0010, dark=.7, lip=.35):
    """새긴 줄이나 판 사이 틈: x 는 줄까지의 거리(m)"""
    q = g(x, 0, w) * k; r = g(abs(x), w * 2.1, w * .7) * k; out['h'] += depth * (.35 * r - q); out['col'] = mix(out['col'], out['col'] * .16, clamp(dark * q)); out['col'] = mix(out['col'], out['col'] * 1.7 + .012, clamp(lip * r)); out['rough'] = clamp(out['rough'] + .2 * q, .05, 1)
def seam(out, c, k, x, s, off=.0052, thread=(.16, .125, .09), period=.0095, depth=.0012, w=.0016):
    """천과 가죽의 봉제선: 골 하나와 양옆 박음질. x 줄까지의 거리, s 줄을 따라 잰 길이"""
    out['h'] += (.0007 * g(abs(x), max(off, .005) * .55, max(off, .005) * .45) - depth * g(x, 0, w)) * k; out['col'] = mix(out['col'], out['col'] * .30, clamp(.7 * g(x, 0, w) * k)); t = np.maximum(stitch(s, x, off, period, .0012), stitch(s, x, -off, period, .0012)) * k if off else 0 * x
    out['h'] += .0008 * t; out['col'] = mix(out['col'], rgb(*thread), clamp(.8 * t))
def quilt(out, c, k, a, b, size=.030, h=.0022, thread=None):
    """누빔: a, b 는 천 위의 두 길이. 마름모로 부풀린다"""
    p, q = (a + b) / size, (a - b) / size; x = .5 - np.maximum(abs(np.mod(p, 1) - .5), abs(np.mod(q, 1) - .5)); v = x * size * .7; out['h'] += h * (ss(0, .32, x) - 1) * k; out['col'] = out['col'] * (1 - .55 * g(v, 0, .0013) * k)[..., None]
    if thread is not None: t = ss(.2, .35, np.mod((a + b * .37) / .007, 1)) * g(v, 0, .0011) * k; out['col'] = mix(out['col'], rgb(*thread), clamp(.6 * t))
def patch(out, c, k, x, y, w, h, tint=(.075, .045, .032), thread=(.26, .20, .14)):
    """덧댄 헝겊: x, y 는 가운데에서 잰 거리"""
    n = noise(c['P'], 90, 3) - .5; d = np.minimum(w / 2 - abs(x) + n * .004, h / 2 - abs(y) + n * .004); i = ss(-.0012, .0012, d) * k; out['h'] += .0011 * i; out['col'] = mix(out['col'], rgb(*tint) * (.55 + .75 * fbm(c['P'], 60, 3, 8) + .25 * (np.mod((x + y) / .0062, 1) > .5))[..., None], i * .92); out['col'] = mix(out['col'], out['col'] * .3, clamp(.7 * g(d, -.0006, .0013) * k)); s = np.where(w / 2 - abs(x) < h / 2 - abs(y), y, x); f = np.mod(s / .010, 1); t = ss(.30, .42, f) * ss(.70, .58, f) * ss(-.0042, -.003, d) * ss(.0052, .004, d) * k; out['h'] += .0009 * t; out['col'] = mix(out['col'], rgb(*thread), clamp(.85 * t))
def coals(out, k, core, n, hot=(1., .27, .035), white=(1., .62, .20)):
    """달아오른 홈: 가장자리는 그을려 어둡고 가운데로 갈수록 밝다. k 홈 마스크, core 0 가장자리 → 1 가운데, n 잡음"""
    cr = ss(.30, .62, n); e = k * core ** .9 * (.42 + .95 * cr); out['col'] = mix(out['col'], rgb(.020, .010, .007), clamp(k)); out['metal'] *= 1 - clamp(k); out['rough'] = lerp(out['rough'], .85, clamp(k)); out['emi'] += mix(rgb(*hot) + 0 * out['emi'], rgb(*white), clamp(core ** 3 * cr * .55)) * e[..., None]
def gloved(out, c, k, B, thread=(.17, .13, .095), pad=(.040, .031, .027)):
    """장갑: 손가락 옆 봉제선, 마디 덧댐, 손바닥 덧가죽. 뼈 기준이라 어느 손에도 맞는다"""
    X = c['P'].copy(); X[..., 0] = abs(X[..., 0]); best = np.full(k.shape, 9.); q = np.zeros(X.shape); L = np.ones(k.shape)
    for i in range(5):
        for a, z in ('ab', 'bc'):
            b, e = B[f'f{i}{a}L'], B[f'f{i}{z}L']; l = np.linalg.norm(e.p - b.p); r = (X - b.p) @ b.R; r[..., 1] = -r[..., 1]; d = np.hypot(r[..., 0], r[..., 2]) + 9 * ((r[..., 1] < 0) | (r[..., 1] > l)); m = d < np.minimum(best, .016); best = np.where(m, d, best); q[m] = r[m]; L = np.where(m, l, L)
    f = k * (best < .016); m = f * (q[..., 0] > 0); y = q[..., 1]; seam(out, c, f, q[..., 0] + .001, y, 0, w=.0013); t = ss(.15, .28, y / L) * ss(.86, .73, y / L) * m * ss(.002, .0045, q[..., 0]); out['h'] += .0011 * t; out['col'] = mix(out['col'], rgb(*pad) * (.7 + .6 * fbm(c['P'], 200, 2))[..., None], clamp(.75 * t)); out['col'] = mix(out['col'], out['col'] * .4, clamp(4 * t * (1 - t) * .5))
    b = B['wrL']; r = (X - b.p) @ b.R; h = k * (best > 1); d = np.minimum.reduce([-.022 - r[..., 1], r[..., 1] + .088, .034 - abs(r[..., 2])]); pm = h * (r[..., 0] < -.004); i = ss(-.001, .001, d) * pm; out['h'] += .0010 * i; out['col'] = mix(out['col'], rgb(*pad) * (.7 + .6 * fbm(c['P'], 120, 3))[..., None], clamp(.8 * i)); s = np.where(abs(.034 - abs(r[..., 2]) - d) < 1e-9, r[..., 1], r[..., 2]); st = stitch(s, d, .0042, .008, .0011) * pm; out['h'] += .0007 * st; out['col'] = mix(out['col'], rgb(*thread), clamp(.8 * st)); seam(out, c, h * (abs(r[..., 1] + .02) < .05), r[..., 1] + .012, r[..., 2], .0042, thread)
def bolts(out, c, k, x, y, pts, r=.0038, col=(.40, .38, .34)):
    """홈 파인 나사 머리. pts [(x, y), …]"""
    q = np.min([np.hypot(x - a, y - b) for a, b in pts], 0); i = np.argmin([np.hypot(x - a, y - b) for a, b in pts], 0); p = np.asarray(pts, float)[i]; t = i * 2.4; w = (x - p[..., 0]) * cos(t) + (y - p[..., 1]) * sin(t); hd = ss(r * 1.04, r * .86, q) * k; sl = ss(r * .26, r * .14, abs(w)) * hd * (q < r * .82); rg = g(q, r * 1.28, r * .2) * k
    out['h'] += .0015 * hd * np.sqrt(clamp(1 - (q / r) ** 2 * .6)) - .0011 * sl - .0006 * rg; out['col'] = mix(out['col'], rgb(*col), hd * .85); out['col'] = mix(out['col'], out['col'] * .12, clamp(.8 * (sl + rg))); out['metal'] = lerp(out['metal'], 1., hd); out['rough'] = lerp(out['rough'], .36, hd)
def streaks(out, c, k, amt=.45, tint=(.030, .024, .019), f=46, seed=77):
    """위에서 흘러내린 기름때와 물자국"""
    P = c['P']; n = fbm(P * [1, .10, 1], f, 3, seed); s = ss(.54, .72, n) * ss(.30, .60, fbm(P, 14, 3, seed + 3)) * k; out['col'] = mix(out['col'], rgb(*tint), clamp(s * amt)); out['rough'] = clamp(out['rough'] + .16 * s, .05, 1); out['metal'] = out['metal'] * (1 - .35 * s * amt)
def plated(out, c, k, d, tint=(.30, .30, .31), rough=.40, rise=.0016):
    """천이나 가죽 위에 그림만으로 얹는 얇은 금속판. d 판 가장자리까지의 거리(안쪽이 양수)"""
    P = c['P']; n = fbm(P, 50, 4, 9); i = ss(-.0008, .0008, d) * k; out['h'] = lerp(out['h'], rise + .0003 * (n - .5), i) - .0010 * g(d, -.0012, .0013) * k; e = ss(.0045, .0008, d + (n - .5) * .004) * i; out['col'] = mix(out['col'], mix(rgb(*tint) * (.6 + .7 * n)[..., None], rgb(.62, .60, .57), clamp(e * .8)), i); out['col'] = mix(out['col'], out['col'] * .2, clamp(.7 * g(d, -.0010, .0013) * k)); out['metal'] = lerp(out['metal'], 1 - .3 * (1 - c['ao']), i); out['rough'] = lerp(out['rough'], rough + .2 * (n - .5) - .08 * e, i); r = g(d, .0072, .0011) * i; out['h'] -= .0007 * r; out['col'] = mix(out['col'], out['col'] * .25, clamp(.7 * r))
def waveband(out, c, k, x, y, R=.030, tint=(.42, .29, .12), w=.055, metal=.6):
    """금실 물결 자수: 겹친 동심원. x 가로, y 세로(m)"""
    j = np.floor(y / (R * .5)); best = np.full(x.shape, 9.); done = np.zeros(x.shape, bool)
    for q in (-1, 0, 1, 2):
        r = j + 1 - q; cx = (np.round(x / (2 * R) - .5 * np.mod(r, 2)) + .5 * np.mod(r, 2)) * 2 * R; d = np.hypot(x - cx, y - (r - 1) * R * .5) / R; m = (d < 1) & ~done; best[m] = d[m]; done |= m
    e = np.max([g(best, a, w) for a in (.93, .66, .39, .12)], 0) * done * k; th = .7 + .3 * sin((x * .8 + y) / .0016 * pi); out['h'] += .0006 * e * th; out['col'] = mix(out['col'], rgb(*tint) * th[..., None], clamp(e * .9)); out['metal'] = lerp(out['metal'], metal, clamp(e)); out['rough'] = lerp(out['rough'], .42, clamp(e * .8))
def inlay(out, c, k, x, w=.0011, col=(.62, .43, .17)):
    """상감한 금줄. x 줄까지의 거리"""
    e = clamp(g(x, 0, w) * 1.5) * k; out['h'] += .0005 * e - .0005 * g(abs(x), w * 2, w * .6) * k; out['col'] = mix(out['col'], out['col'] * .35, clamp(.6 * g(abs(x), w * 2, w * .7) * k)); out['col'] = mix(out['col'], rgb(*col) * (.7 + .5 * fbm(c['P'], 80, 3))[..., None], clamp(e)); out['metal'] = lerp(out['metal'], 1., clamp(e)); out['rough'] = lerp(out['rough'], .30, clamp(e))
