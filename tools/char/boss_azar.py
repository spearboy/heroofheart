"""아자르 '모래폭풍의 칼': 사막의 무기상이 고용한 마지막 검객. 콧날이 선 황동 가면의 눈 틈에서 호박색 눈빛만 새고, 겹겹의 두건과 목도리가 바람에 뒤로 길게 날린다. 왼 어깨만 덮는 황동 비늘, 붉은 허리천, 통 넓은 바지, 빛나는 모래시계, 등에 멘 휜 칼집과 거대한 곡도"""
import numpy as np
import bosskit as K
from boss_morten import face_out
from bosskit import axes, bump, frame, lin, loft, loop, oval, ring, rod, rv, turn
from kit import *
from seleine import taper as _taper
def taper(name, path, up, prof, sc, *a, **k): q = _taper(name, path, up, prof, sc, *a, **k); return K.fit(q, np.asarray(sc, float)[:, 0].max()) if np.ndim(sc) == 2 else q      # 폭 1 단면 → 실제 폭
spec, W, BONES = K.shape('lean', **{'torso/measure-shoulder-dist-incr': .6, 'torso/torso-vshape-incr': .7}); BONES = dict(UA=.340, FA=.335, TH=.490, SH=.485)
SIZE, SKINSIZE, HALF, WEBP = 1536, 64, ('orm',), 77
ACC = lin(0xffc862); AMB = np.array([1., .36, .035]); TAILS = []; HAIR = (.02, .02, .02); IRIS = (.8, .4, .05); EMIT = {'outfit': 2., 'skin': 1}; LOOSE = ('float',); FAR = .22; PORTRAIT = (.655, 12, -.10, 17, .7); POSE = {'shR': (.45, 0, -.16), 'elR': (.15, 0, 0)}
S = {}; GL = np.array([.236, -.045, .060]); EXTRA = [('lamp', 'pelvis', GL)]
E_ = lambda x, y, px, py, wx, wy: np.exp(-((x - px) / wx) ** 2 - ((y - py) / wy) ** 2)
# 가면: 높이마다 (반너비, 깊이)
MROW = np.array([[.500, .004, .094], [.512, .016, .108], [.535, .032, .112], [.565, .050, .110], [.600, .066, .106], [.640, .078, .104], [.680, .086, .102], [.720, .089, .098], [.765, .084, .088]])
SLIT = lambda X: .6715 + .20 * X                                             # 눈 틈의 가운데 높이. 바깥으로 갈수록 올라간다

def visage(a, y, o=0.):
    """황동 가면 곡면: 칼날 같은 콧날, 눈두덩 처마, 깊은 눈 틈, 깎인 뺨"""
    a, y, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float), np.asarray(o, float)); w, d = (np.interp(y, MROW[:, 0], MROW[:, k]) for k in (1, 2)); x = np.sin(a) * w; X = abs(x)
    r = .024 * np.interp(y, [.500, .545, .600, .632, .668, .700, .760], [.30, .55, .80, 1., .62, .50, .10]) * np.exp(-(X / .0135) ** 1.4) + .012 * np.exp(-((y - SLIT(X) - .0185) / .0085) ** 2) * ss(.090, .060, X) - .013 * np.exp(-((y - SLIT(X)) / .0085) ** 4) * ss(.006, .016, X) * ss(.076, .066, X) + .006 * E_(X, y, .050, .634, .020, .016) - .005 * E_(X, y, .044, .590, .014, .022)
    r = r + o; return np.stack([x + np.sin(a) * r, y, .036 + np.cos(a) * (d + r)], -1)

def face(b): return K.noface(b)
def under(b):
    """속층: 소매와 통 넓은 바지(무릎 아래에서 부풀어 발목 위에서 묶인다), 손"""
    s, g = K.thick(b, .010, relax=16, mat='under', fold=.012, k=.55), K.mitts(b, .0030, .32, mat='glove'); q = s[0]; X = q.V; J = b.B; ky = J['knL'].p[1]; ay = J['anL'].p[1]; t = clamp((X[:, 1] - J['anL'].p[1]) / (J['hipL'].p[1] - ay)); leg = (X[:, 0] < .30) & (X[:, 1] < .02)
    cx = lerp(J['anL'].p[0], J['hipL'].p[0], t); a = np.arctan2(X[:, 0] - cx, X[:, 2] - .02); k = np.interp(t, [.24, .285, .36, .46, .62, .80, .97], [0, .35, 1., .92, .66, .45, 0]) * leg; k = k * (.45 + .55 * ss(-.9, .5, sin(a))) * (1 - .50 * ss(.2, -.9, cos(a)))
    D = np.stack([X[:, 0] - cx, 0 * cx, X[:, 2] - .02], -1); D = unit(D); q.V = X + D * (k * (.050 + .010 * sin(a * 7 + 3 * sin(t * 9)) + .006 * sin(a * 3 + t * 22)))[:, None] - np.array([0, 1., 0]) * (.030 * k * ss(.50, .34, t))[:, None]; q.N = K._smooth(q)
    k = K.cull(q, S['cover'], .10); s[1].V = k.V * [-1, 1, 1]; s[1].N = k.N * [-1, 1, 1]; s[1].F = k.F[:, ::-1].copy(); K.tally(S['P'] + s + g); return s + g

def build(b):
    K.tailbones(b, 5); M, B = b.M, b.B; TAILS.clear(); P, add, pair = K.bag(); rng = np.random.default_rng(6); S['b'] = b; I = np.eye(3); o_ = pi / 2
    T = K.hug(bvh(b.V, b.T), M['torso2']); CH, HD, PV, HR, SP = {'chest': 1}, {'head': 1}, {'pelvis': 1}, {'wrR': 1}, {'chest': .5, 'spine': .5}; mid = lambda u: (2 * u - 1) ** 2
    # ───── 가면
    add(face_out(sheet('mask', lambda u, v: visage(np.sign(u - .5) * abs(2 * u - 1) ** 1.35 * 1.50, lerp(.502, .762, v)), loop(29), np.r_[0, .03, np.linspace(.08, .97, 27), 1], 'mask', HD, 'outfit', .006, back=False, dens=2.1), np.array([0, 0, .02])))
    y = np.linspace(.506, .756, 13); e = lambda s: visage(s * 1.47 + 0 * y, y, .001); p = np.concatenate([e(1), e(-1)[::-1]]); add(K.rim('maskrim', p, p - [0, .64, .02], .0058, 'brass', HD, k=5)); O, R = frame(visage, 0., .728, .004); add(taper('crest', np.array([visage(0., y_, h_) for y_, h_ in ((.688, .002), (.712, .010), (.740, .013), (.770, .010), (.800, .002))]).reshape(-1, 3), [0, 0, 1.], rbar(.024, .016, .4, 1), [.35, 1, 1.1, .9, .4], 'brass', HD, 'outfit')); add(K.studs('browgem', O[None] + R[:, 2] * .014, R[:, 2][None], .012, 'turq', HD))
    # ───── 두건: 정수리선, 밑단, 너비 세 줄로 잇는다(애셔 두건을 넓히고 앞을 내밀었다)
    prof = np.array([[.742, .182], [.798, .150], [.834, .082], [.848, -.014], [.834, -.112], [.764, -.158], [.660, -.146], [.572, -.124], [.496, -.120], [.420, -.130]]); base = np.array([[.074, .432, .098], [.100, .432, .078], [.116, .434, .044], [.122, .436, -.002], [.114, .434, -.046], [.094, .430, -.080], [.070, .426, -.102], [.042, .422, -.118], [.018, .420, -.126], [.003, .420, -.130]]); wid = np.array([.106, .122, .130, .127, .115, .098, .082, .070, .044, .008]); c0 = np.array([0, .63, .01])
    def hood(u, v, o=0.):
        t = v; top, bs = spline(prof, t), spline(base, t); w = spline(wid[:, None], t)[..., 0]; s = np.sign(u - .5) + (u == .5); q = 1 - abs(2 * u - 1); T0 = np.stack([0 * w, top[..., 0], top[..., 1]], -1); k = lambda x, y: np.stack([w * x, lerp(bs[..., 1], top[..., 0], y), lerp(bs[..., 2], top[..., 1], y)], -1); dz = lambda y: np.stack([0 * w, 0 * w, -.030 * y * (1 - ss(0, .30, t))], -1)
        ctl = np.stack([bs, k(1.03, .28) + dz(1.), k(1.02, .58) + dz(.8), k(.72, .88), T0 - [0, .003, 0]], 0); n = 4; x = q * n; i = np.minimum(np.floor(x).astype(int), n - 1); f = (x - i)[..., None]; g = lambda j: np.take_along_axis(ctl, clamp(j, 0, n).astype(int)[None, ..., None].repeat(3, -1), 0)[0]
        a_, b_, c_, d_ = g(i - 1), g(i), g(i + 1), g(i + 2); d_ = np.where((i == n - 1)[..., None], np.stack([-g(i)[..., 0], g(i)[..., 1], g(i)[..., 2]], -1) * .75 + c_ * .25, d_); p = .5 * (2 * b_ + (c_ - a_) * f + (2 * a_ - 5 * b_ + 4 * c_ - d_) * f ** 2 + (3 * b_ - a_ - 3 * c_ + d_) * f ** 3); p[..., 0] = np.maximum(p[..., 0], 0) * s; n_ = unit(p - c0); lo = 1 - q
        fold = .0090 * sin(t * 17 + lo * 4 * (1 + t)) * ss(.35, .95, lo) * ss(.04, .2, t) * (1 - ss(.9, 1, t)) + .0070 * sin(t * 12 - q * 8 + 1) * ss(.10, .32, t) * (1 - ss(.84, 1, q)) + .010 * sin(top[..., 0] * 56 + 2.2 * q) * ss(.50, .72, t) * (1 - ss(.93, 1, t)) * ss(.25, .8, q) + .006 * np.exp(-((t - .012) / .014) ** 2); return p + n_ * (fold + o)[..., None]
    add(sheet('hood', hood, loop(37), np.r_[0, .016, .036, np.linspace(.09, .97, 14), .995], 'sandc', 'hood', 'outfit', .007, back=True, hem=(0, 0, 1, 0), dens=1.1))
    u = loop(31); p = hood(.06 + .88 * u, 0 * u + .012, .004); add(sweep('hoodrim', p, rod(.0125, 6), 'redc', 'hood', 'outfit', up=p - c0, dens=.8))
    # 두건을 두르는 꼰 띠 둘과 이마 장식
    for i, (v0, tl) in enumerate(((.155, .10), (.225, .13))): u = np.linspace(.215, .785, 25); p = hood(u, v0 + tl * (abs(2 * u - 1) / .57) ** 2, .009); add(sweep(f'agal{i}', p, rod(.0135, 6), 'ropeb', HD, 'outfit', up=p - c0, dens=.8))
    p = hood(np.array(.5), np.array(.182), np.array(.021)); e = hood(np.array(.5), np.array(.24), np.array(.021)) - hood(np.array(.5), np.array(.12), np.array(.021)); n = unit(np.cross(e, [1., 0, 0])); n = n * np.sign(n[1]); R = axes(n); add(revolve('agalgem', [(.040, -.010), (.042, .004), (.034, .012), (.027, .010), (.0004, .012)], p, R, 'brass', HD, 'outfit', 14, dens=1.2), K.studs('agalgem2', (p + n * .012)[None], n[None], .019, 'turq', HD))
    # ───── 목도리: 어깨까지 감긴 두꺼운 천 세 겹
    def wrap(ph, r0, y0, amp, seed, hh=.036):
        def f(u, v): a = u * 2 * pi; c = v * 2 * pi; rr = np.interp(cos(a), [-1, 0, 1], [.148, .140, .130]) + r0; w = .029 * (1 + .18 * sin(a * 3 + seed)); h = hh * (1 + .22 * sin(a * 2 + seed * 2)); yy = y0 + .012 * sin(a + ph) - .034 * ss(-.2, 1, cos(a)) * amp; fd = 1 + .11 * sin(c * 5 + a * 3 + seed) + .08 * sin(c * 9 - a * 4) + .05 * sin(a * 13 + c * 2); x = rr + w * cos(c) * fd; return np.stack([sin(a) * x, yy + h * sin(c) * fd, cos(a) * x * .96 + .002], -1)
        return f
    for i, (ph, r0, y0, am, sd, mt) in enumerate(((.4, -.016, .505, .75, .5, 'redc'), (2.6, .012, .462, 1.2, 3.1, 'sandc'), (4.4, .036, .418, 1.5, 1.7, 'redc'))): f = wrap(ph, r0, y0, am, sd); a = loop(35) * 2 * pi; s = sheet(f'scarf{i}', f, loop(35), loop(11), mt, {'neck': .5 - .22 * i, 'chest': .5 + .22 * i}, 'outfit', back=False, hem=(0, 0, 0, 0)); add(turn(s[0], np.repeat(np.stack([sin(a) * (.14 + r0), y0 + 0 * a, cos(a) * (.13 + r0)], -1)[None], 11, 0).reshape(-1, 3) if len(s[0].V) == 385 else np.array([0, y0, 0])))
    # 바람에 날리는 목도리 자락 둘: 왼 등 뒤로 비스듬히
    def blow(p0, p1, w0, w1, seed, belly):
        p0, p1 = np.array(p0), np.array(p1)
        def f(u, v): v = np.asarray(v, float); c = p0 + (p1 - p0) * v[..., None] + np.array([0, 1., .15]) * (belly * sin(pi * v))[..., None] + np.array([.25, .5, 1.]) * (.034 * sin(v * 9 + seed) * ss(0, .3, v))[..., None]; w = lerp(w0, w1, ss(0, .5, v)) * (1 - .25 * ss(.8, 1, v)); x = (u - .5) * w; sd = unit(np.array([.88, .30, .10])); n = unit(np.cross(p1 - p0, sd)); rag = .030 * sin(u * 23 + seed) * sin(u * 9) * ss(.8, 1, v); return c + sd * x[..., None] + n * ((.020 + .012 * v) * sin(u * 2 * pi * 1.6 + v * 5 + seed))[..., None] + unit(p1 - p0) * rag[..., None]
        return f
    for i, (p0, p1, w0, w1, sd, bl, mt) in enumerate((([.050, .475, -.165], [.400, -.300, -.680], .10, .230, .4, .070, 'redc'), ([-.030, .470, -.170], [.080, -.480, -.600], .10, .200, 2.2, .050, 'sandc'))): TAILS.append((f't{i}', 'chest', np.array(p0), np.array(p1))); add(sheet(f'float_s{i}', blow(p0, p1, w0, w1, sd, bl), loop(11), np.r_[0, .03, np.linspace(.09, .95, 13), 1], mt, f'tail:t{i}', 'outfit', .006, back=True, dens=.9))
    O = np.array([.012, .480, -.185]); add(K.studs('knot', O[None], np.array([[0, .1, -1.]]), .036, 'redc', {'chest': .8, 'neck': .2}))
    # ───── 겹쳐 여민 옷: 바랜 붉은 겉옷이 오른 어깨에서 왼 허리로, 밑에 모래빛 속옷
    CT = oval([(-.12, .172, .172, .134, .130), (0, .158, .158, .128, .122), (.08, .148, .148, .124, .112), (.16, .158, .158, .130, .120), (.24, .184, .184, .138, .130), (.32, .204, .204, .140, .132), (.40, .202, .202, .124, .124), (.47, .150, .150, .104, .104)], 2.3, c=T.c, body=T, pad=.015); Yc = lambda v: lerp(.02, .435, v)
    tun = face_out(sheet('tunic', lambda u, v: CT(u * 2 * pi + pi, Yc(v), .004 + .003 * sin(Yc(v) * 90 + 3 * sin(u * 2 * pi))), loop(33), loop(13), 'linen', 'spine3', 'outfit', back=False, hem=(0, 0, 0, 0)), np.array([0, .2, 0])); add(tun)
    ed = lambda v: lerp(.95, -.62, v ** .85)
    robe = face_out(sheet('robe', lambda u, v: CT(lerp(ed(v), ed(v) - 2 * pi + lerp(-.30, 1.35, ss(.25, 1, v)), u), Yc(v), .013 + .006 * sin(pi * clamp(u * 12)) * (u < .09) + .0035 * sin(v * 14 + u * 9) * sin(u * 21 + v * 6)), loop(39), loop(12), 'redc', 'spine3', 'outfit', .006, back=False, hem=(1, 1, 0, 0)), np.array([0, .2, 0])); add(robe); S['cover'] = [tun[0], robe[0]]
    # ───── 띠: 엇갈린 가죽띠, 교차점의 심장 문양
    q = loop(41)[:-1] * 2 * pi
    for i, (s, h_, w_) in enumerate(((1, .235, .044), (-1, .225, .036))): by = lambda a: clamp(h_ + s * .150 * sin(a) + .010, .05, .405); p = CT(q, by(q), .026 - .004 * i); add(sweep(f'bando{i}', p, rbar(w_, .009, .3, 1), 'strap', 'spine3', 'outfit', up=CT(q, by(q), .06) - p, closed=True)); a = np.linspace(-1.2, 1.2, 9)[[0, 1, 2, 3, 5, 6, 7, 8]]; p = CT(a, by(a), .035 - .004 * i); add(K.studs(f'bstud{i}', p, CT(a, by(a), .07) - p, .0095, 'brass', 'spine3'))
    O, R = frame(CT, 0., .238, .036); add(revolve('hplate', [(.060, -.022), (.066, -.004), (.062, .006), (.050, .007), (.0004, .006)], O, rv(R), 'brass', CH, 'outfit', 20, dens=1.2), K.heart('heart', O + R[:, 2] * .006, R, .044, CH, 'gold')); a = np.arange(8) * pi / 4 + pi / 8; add(K.studs('hturq', O + np.outer(cos(a), R[:, 0]) * .0565 + np.outer(sin(a), R[:, 1]) * .0565 + R[:, 2] * .005, np.repeat(R[:, 2][None], 8, 0), .0065, 'turq', CH))
    # ───── 허리: 세 겹 붉은 허리천, 가죽띠와 둥근 버클
    a = np.linspace(0, 2 * pi, 34, endpoint=False)
    for i, (y0, tl, o) in enumerate(((.075, .012, .016), (.036, -.014, .022), (-.004, .008, .028))): yb = lambda a: y0 + tl * sin(a + i) - .012 * cos(a); p = CT(a, yb(a), o); add(sweep(f'sash{i}', p, [(-.030, -.004), (-.024, .010), (-.008, .015), (.010, .014), (.025, .010), (.030, -.004)], 'redc' if i != 1 else 'sandc', PV if i else {'pelvis': .5, 'spine': .5}, 'outfit', up=CT(a, yb(a), .08) - p, closed=True))
    yb = lambda a: .012 - .016 * cos(a) + .010 * sin(a); p = CT(a, yb(a), .042); add(sweep('belt', p, rbar(.036, .010, .3, 1), 'strap', PV, 'outfit', up=CT(a, yb(a), .09) - p, closed=True)); O, R = frame(CT, 0., -.004, .052); add(revolve('buckle', [(.050, -.014), (.054, 0), (.048, .008), (.036, .006), (.030, .010), (.0004, .016)], O, rv(R), 'brass', PV, 'outfit', 18, dens=1.2), K.studs('bucklegem', (O + R[:, 2] * .014)[None], R[:, 2][None], .020, 'turq', PV))
    # 허리에 꽂은 휜 단검 셋
    for i, (a_, tl, k_) in enumerate(((-.62, .62, 1.12), (-.98, .50, .95), (.60, -.60, .95))): O, R = frame(CT, a_, .070, .050); X = R @ np.array([[cos(tl), -sin(tl), 0], [sin(tl), cos(tl), 0], [0, 0, 1]]); add(dagger(f'dag{i}', O, X, k_, {'pelvis': .7, 'spine': .3}))
    # 모래시계: 허리에 매달려 흔들리는 빛
    LW = {'lamp': 1}; O = GL - [0, .215, 0]; add(revolve('hourg', [(.0004, .022), (.036, .024), (.043, .040), (.040, .058), (.024, .078), (.009, .088), (.024, .098), (.040, .118), (.043, .136), (.036, .152), (.0004, .154)], O, I, 'hour', LW, 'outfit', 14, dens=1.5)); add([revolve(f'hourc{i}', [(.0004, 0), (.050, .001), (.054, .008), (.050, .018), (.036, .024), (.0004, .025)], O + [0, h, 0], I, 'brass', LW, 'outfit', 14, dens=1.2) for i, h in enumerate((0, .150))]); add([sweep(f'hourp{k}', O + np.array([[cos(t) * .047, h, sin(t) * .047] for h in (.012, .088, .162)]), rod(.0060, 5), 'brass', LW, 'outfit', up=np.repeat([[cos(t), 0, sin(t)]], 3, 0)) for k, t in enumerate(np.arange(3) * 2 * pi / 3 + .4)]); add(sweep('hourl', np.array([O + [0, h, 0] for h in (.170, .195, .222)]), rod(.0075, 5), 'strap', LW, 'outfit', up=np.repeat([[0, 0, 1.]], 3, 0)))
    # ───── 앞 가운데와 뒤의 긴 자락, 짧은 옆 자락
    rag = lambda sd, k: (lambda u: k * (.030 * sin(u * 19 + sd) * sin(u * 7 + sd) + .018 * abs(np.mod(u * 5 + sd, 1) - .5)))
    r_ = rag(1., 1.); add(K.hang(TAILS, 't2', 'pelvis', lambda u: CT(lerp(-.36, .36, u), 0 * u - .020, .030), lambda u: np.stack([.5 * (u - .5), 0 * u, 1 + 0 * u], -1), lambda u: .700 + r_(u) - .10 * mid(u), 'redc', nu=9, nv=10, flare=.05, fold=.020, waves=2.2, seed=.7, wide=.10, dens=1.)); r2 = rag(3., .8); add(K.hang([], 't2', 'pelvis', lambda u: CT(lerp(-.27, .27, u), 0 * u - .020, .042), lambda u: np.stack([.5 * (u - .5), 0 * u, 1 + 0 * u], -1), lambda u: .430 + r2(u), 'sandc', nu=7, nv=8, flare=.055, fold=.016, waves=1.8, seed=2., wide=.06, dens=1.))
    def back(u, v, o=0.): a = lerp(pi + .04, 1.42, u); d = v * (.80 - .30 * u ** 1.6 + rag(2., 1.)(u)); y = -.010 - d; yc = np.maximum(y, -.06); r = CT.rad(a, yc) + .028 + .235 * d ** 1.05 * (1 - .25 * d) + d ** .85 * (.034 * sin(u * 2.2 * 2 * pi + .5) + .010 * sin(u * 5.3 * 2 * pi)) * ss(.02, .22, d) + o; return np.stack([sin(a) * r, y, T.c(yc)[1] + cos(a) * r], -1)
    m = back(np.array([.4, .4]), np.array([0, 1.])); lo = back(np.array([.05]), np.array([1.]))[0, 1]; TAILS.append(('t3', 'pelvis', m[0], np.array([m[1][0], lo, m[1][2]]))); TAILS.append(('t4', 'pelvis', m[0] * [-1, 1, 1], TAILS[3][3] * [-1, 1, 1])); q = face_out(sheet('float_b', back, loop(15), np.r_[0, .03, np.linspace(.10, .95, 10), 1], 'redc', None, 'outfit', .006, back=True, dens=.95)); r = [flip_x(x) for x in q]; sh = lambda V: .55 + .30 * ss(-.16, .06, V[:, 2]); K.drape(b, q, TAILS[3], 'L', sh); K.drape(b, r, TAILS[4], 'R', sh); add(q, r)
    pair(face_out(sheet('hipw', lambda u, v: (lambda a, d: CT(a, np.maximum(-.004 - d, -.06), .034 + .34 * d + .22 * d * sin(u * 5 * pi + 1)) - np.stack([0 * a, np.maximum(d - .056, 0), 0 * a], -1))(lerp(.42, 1.75, u), v * (.200 + .060 * sin(u * 7) + rag(5., .7)(u))), loop(13), loop(7), 'sandc', {'pelvis': .45, 'hipUL': .55}, 'outfit', .006, back=True)))
    # ───── 왼 어깨: 황동 비늘 갑옷. 어깨 끝에서 팔꿈치 위까지 네 줄
    sc = B['shL'].p + [.006, -.010, 0]; SB = axes([.62, .78, 0], (0, 0, -1)); rr = np.array([.104, .150, .106]); SW = {'shUL': .85, 'clL': .15}
    def PF(a, t, o=0., rr=rr): a, t, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float), np.asarray(o, float)); d = np.stack([sin(a) * sin(t), cos(t), -cos(a) * sin(t)], -1) @ SB.T; r = (abs((d @ SB) / rr) ** 2.3).sum(-1) ** (-1 / 2.3); return sc + d * (r + o)[..., None] - np.array([-.10, 1., 0]) * (.060 * ss(1.1, 1.9, t))[..., None]
    add(turn(sheet('pbase', lambda u, v: PF(u * 2 * pi, lerp(.01, 1.86 - .22 * sin(u * 2 * pi), v)), loop(25), loop(8), 'leather', SW, 'outfit', .006, back=True, hem=(0, 0, 0, 1))[0], sc)); scale = taper('scale', [[0, .014, -.002], [0, -.010, .007], [0, -.040, .010], [0, -.064, .006], [0, -.080, -.001]], [0, 0, 1.], [(-1, 0), (-.55, .60), (0, 1), (.55, .60), (1, 0), (0, -.1)], np.stack([np.array([.82, 1, .98, .66, .06]) * .031, np.array([.8, 1, 1, .8, .3]) * .010], -1), 'scale', SW, 'outfit', 1.4)
    for r_, (t0, n_, k_) in enumerate(((1.58, 17, 1.05), (1.20, 15, 1.), (.84, 12, .95), (.50, 8, .85))):
        it = []
        for i in range(n_):
            a_ = (i + .5 * (r_ % 2)) / n_ * 2 * pi; O = PF(a_, t0 - .10 * sin(a_), .006); n = unit(PF(a_, t0, .05) - PF(a_, t0, 0.)); d = unit(PF(a_, t0 + .12, .004) - PF(a_, t0, .004)); x = np.cross(-d, n); it.append((O, np.stack([x, -d, np.cross(x, -d)], 1), k_ * rng.uniform(.95, 1.06)))
        add(K.scatter(f'scales{r_}', scale, it))
    O, R = PF(0., .0, .0), axes(SB[:, 1]); add(revolve('pcap', [(.066, -.012), (.070, .0), (.058, .014), (.034, .026), (.012, .034), (.008, .060), (.0004, .078)], O, R, 'brass', SW, 'outfit', 16, dens=1.2)); a = np.arange(6) * pi / 3; add(K.studs('pturq', O + np.outer(cos(a), R[:, 0]) * .050 + np.outer(sin(a), R[:, 2]) * .050 + R[:, 1] * .018, np.repeat(R[:, 1][None], 6, 0) + .5 * (np.outer(cos(a), R[:, 0]) + np.outer(sin(a), R[:, 2])), .0085, 'turq', SW))
    # ───── 오른 어깨: 목도리에서 흘러내린 천 덮개
    rq = np.array([.080, .128, .086])
    def drp(u, v, o=0.): a = u * 2 * pi; t = lerp(.02, 1.92 - .30 * sin(a) + .07 * sin(a * 5 + 1), v); return PF(a, t, .010 + (.013 * sin(a * 7 + t * 2) + .006 * sin(a * 12 + 2)) * ss(.35, 1.1, t) + .026 * v ** 1.6 + o, rq) - np.array([0, 1., 0]) * (.030 * ss(.55, 1, v))[..., None]
    q = face_out(sheet('mantleR', drp, loop(37), np.r_[0, .12, .28, .45, .62, .78, .92, 1], 'sandc', SW, 'outfit', .006, back=True, hem=(0, 0, 0, 1)), sc); add(K.other(*q))
    # ───── 팔: 왼팔 황동 토시, 오른팔 붕대
    F = M['farm']; LA = {'elL': 1}; fa = -BONES['FA']; ec = B['elL'].p + B['elL'].R @ np.array([0, -.25, 0]); wr = lambda n, tw: (lambda u, v: (lambda s: .006 * (1 - s) + .002)(np.mod(v * n + tw * u, 1)))
    br = face_out(sheet('brace', lambda u, v: (lambda a, y: F(a, y, .014 + .010 * v ** 2 + .006 * bump(v, .08, .05) + .006 * bump(v, .92, .05) + .010 * np.exp(-((np.mod(a - .9 + pi, 2 * pi) - pi) / .22) ** 2)))(u * 2 * pi, lerp(fa + .040, -.075 + .030 * cos(u * 2 * pi - .9), v)), loop(25), loop(9), 'brass', LA, 'outfit', .006, back=False), ec); add(br); O = F(np.array([.9]), np.array([fa + .15]), .032)[0]; n = unit(O - ec - B['elL'].R[:, 1] * ((O - ec) @ B['elL'].R[:, 1])); y = np.array([-.080, -.030, .030, .085, .135]); h = np.array([.004, .024, .040, .036, .004]); p = F(0 * y + .9, fa + .15 + y, .022) + np.outer(np.array([-.4, .5, .6, .7, 3.6]) * h, n); add(taper('bfin', p, n, [(-1, -1), (0, 1), (1, -1)], np.stack([np.array([.008, .013, .013, .010, .003]), h * [1, .9, .9, .9, 1]], -1), 'brass', LA, 'outfit'))
    add(K.other(*face_out(sheet('awrap', lambda u, v: F(u * 2 * pi, lerp(fa - .005, -.06, v), .008 + wr(8, 1)(u, v)), loop(19), np.sort(np.r_[loop(9), np.arange(1, 9) / 8 - .012]), 'wrapc', LA, 'outfit', back=False, hem=(0, 0, 0, 0)), ec))); y = fa + .20; a = np.linspace(0, 2 * pi, 18, endpoint=False); p = F(a, 0 * a + y, .020); add(K.other(sweep('aring', p, rbar(.026, .010, .4, 1), 'brass', LA, 'outfit', up=F(a, 0 * a + y, .05) - p, closed=True)))
    # ───── 정강이 붕대와 가죽 신
    SK = M['shin']; sh_ = -BONES['SH']; pair(face_out(sheet('lwrap', lambda u, v: SK(u * 2 * pi + pi, lerp(sh_ + .015, sh_ + .215, v), .010 + .006 * v + wr(6, 1)(u, v)), loop(19), np.sort(np.r_[loop(7), np.arange(1, 7) / 6 - .015]), 'wrapc', 'body', 'outfit', back=False, hem=(0, 0, 0, 0)), B['anL'].p + [0, .1, 0]))
    a = np.linspace(0, 2 * pi, 20, endpoint=False); p = SK(a, sh_ + .196 + 0 * a, .020); pair(sweep('lcord', p, rbar(.030, .012, .4, 1), 'strap', {'knL': 1}, 'outfit', up=SK(a, sh_ + .205 + 0 * a, .07) - p, closed=True)); p = SK(a, sh_ + .030 + 0 * a, .012); pair(sweep('lcord2', p, rbar(.026, .010, .4, 1), 'strap', {'anL': .5, 'knL': .5}, 'outfit', up=SK(a, sh_ + .030 + 0 * a, .06) - p, closed=True)); q = K.boots(b, .92, 1.10, .036); pair(q); V = q[0].V; t = V[V[:, 2].argmax()]; z = unit((t - B['anL'].p) * [1, 0, 1]); sd = np.array([z[2], 0, -z[0]]); bt = bvh(V, q[0].F)
    for i, k in enumerate((.105, .150)): c_ = t - z * k; h = np.linspace(-1.25, 1.25, 11); L_ = []; O = np.array([c_[0], b.H['floor'] + .045, c_[2]]); d = np.outer(sin(h), sd) + np.outer(cos(h), [0, 1., 0]); L_ = np.array([(lambda x: np.array(x[0]) if x[0] is not None else O + v * .05)(bt.ray_cast((O + v * .3).tolist(), (-v).tolist(), .3)) for v in d]); pair(sweep(f'bstrap{i}', L_ + d * .001, rbar(.022, .007, .4, 1), 'strap', 'foot', 'outfit', up=d)); pair(K.studs(f'bsnap{i}', (L_ + d * .008)[[2, 8]], d[[2, 8]], .0085, 'brass', 'foot'))
    # ───── 등: 비스듬히 멘 휜 칼집. 칼자루는 오른 어깨 위로 솟는다
    c = np.array([[-.235, .640, -.215], [-.150, .440, -.235], [-.055, .235, -.250], [.055, .035, -.262], [.185, -.150, -.268], [.335, -.310, -.262]]); BX = {'chest': 1}; t = loop(12); p = spline(c, t); add(taper('sheath', p, [0, 0, -1.], [(-1, -.2), (-.75, .8), (0, 1), (.75, .8), (1, -.2), (0, -.9)], np.stack([np.interp(t, [0, .5, .9, 1], [.040, .044, .036, .012]), np.interp(t, [0, .9, 1], [.022, .017, .008])], -1), 'leather', BX, 'outfit', 1.2))
    for i, t_ in enumerate((.02, .34, .66, .92)): q0, q1 = spline(c, np.array(t_ - .02)), spline(c, np.array(t_ + .02)); ax = unit(q1 - q0); R = axes(-ax, (0, 0, -1)); w = np.interp(t_, [0, .5, .9, 1], [.040, .044, .036, .012]); add(taper(f'shband{i}', np.array([spline(c, np.array(t_)) + ax * s for s in (-.022, -.018, .018, .022)]), [0, 0, -1.], [(-1, -.2), (-.75, .8), (0, 1), (.75, .8), (1, -.2), (0, -.9)], np.array([[w * .9, .020], [w * 1.16, .029], [w * 1.16, .029], [w * .9, .020]]), 'brass', BX, 'outfit', 1.2))
    ax = unit(c[0] - c[1]); O = c[0]; R = axes(ax, (0, 0, -1)); add(taper('hguard', [O + ax * .014 + R[:, 0] * s * .085 + ax * (.034 * abs(s) ** 2) for s in np.linspace(-1, 1, 7)], ax, rbar(.026, .022, .4, 1), [.4, .8, 1, 1.15, 1, .8, .4], 'brass', BX, 'outfit')); add(K.haft('hgrip', O, R, .02, .175, .0165, BX, 'strap', wrap=None, n=8, bands=(.06, .13), band='brass')); add(revolve('hpom', [(.012, -.010), (.026, .002), (.030, .016), (.020, .032), (.0004, .040)], O + ax * .178, R, 'brass', BX, 'outfit', 12), K.studs('hpomg', (O + ax * .212)[None], ax[None], .015, 'turq', BX))
    # ───── 거대한 곡도
    O, R, r = K.grip(b, 'R', .22, .14); at = lambda s, z=0., x=0.: O + R @ np.array([x, s, z]); add(K.haft('hilt', O, R, -.165, .120, lambda v: .0170 + 0 * v, HR, 'wood', n=9, wrap='strap', bands=(-.100, .100), band='brass')); add(K.horn('pommel', [at(-.150), at(-.195, -.004), at(-.235, -.030), at(-.245, -.070)], .027, 'brass', HR, 8, 7, pw=.6), K.studs('pomgem', at(-.172, 0., 0.)[None] + R[:, 0] * .022, R[:, 0][None], .013, 'turq', HR))
    s = np.linspace(-1, 1, 9); add(taper('guard', [at(.135 + .055 * k * abs(k), k * .125) for k in s], R[:, 0], rbar(.040, .036, .4, 1), [.30, .62, .85, 1, 1.2, 1, .85, .62, .30], 'brass', HR, 'outfit')); add([K.disc(f'ggem{k > 0:d}', at(.137, 0, k * .021), np.stack([R[:, 2] * k, R[:, 1], R[:, 0] * k], 1), .021, .009, 'glow', HR, 12) for k in (1, -1)])
    t = np.r_[0, .04, np.linspace(.12, .88, 10), .94, .98, 1]; L_ = 1.10; cv = lambda t: -.020 * sin(pi * t) + .30 * t ** 2.4; wd = np.interp(t, [0, .10, .35, .62, .80, .90, 1], [.040, .046, .056, .078, .082, .060, .002]); p = np.array([at(.155 + L_ * k * (1 - .06 * k), -cv(k)) for k in t]); add(taper('blade', p, R[:, 0], [(1, 0), (.94, -.62), (.70, -1.), (.60, -.72), (-.35, -.55), (-1, 0), (-.35, .55), (.60, .72), (.70, 1.), (.94, .62)], np.stack([wd, np.interp(t, [0, .8, 1], [.0125, .0105, .002])], -1), 'shamshir', HR, 'outfit', 1.3))
    S['P'] = P; return K.one(P)

# ───────────────────────── 이 빌런의 부품 ─────────────────────────
def dagger(name, O, R, k, W):
    """허리에 꽂은 휜 단검: 칼집, 황동 끝, 자루. R 은 frame 틀(옆, 위, 바깥)"""
    at = lambda x, y, z=0.: np.asarray(O) + R @ (np.array([x, y, z]) * k); P6 = [(-1, -.3), (-.7, .8), (.7, .8), (1, -.3)]; c = [at(0, .010), at(.002, -.050), at(.012, -.105), at(.036, -.150), at(.070, -.176)]
    return [taper(name + 's', c, R[:, 2], P6, np.stack([np.array([.026, .025, .022, .016, .005]) * k, np.array([.016, .015, .013, .011, .006]) * k], -1), 'leather', W, 'outfit', 1.2), taper(name + 't', [at(.022, -.128), at(.026, -.134), at(.044, -.158), at(.074, -.180)], R[:, 2], P6, np.stack([np.array([.017, .023, .019, .005]) * k, np.array([.012, .017, .015, .007]) * k], -1), 'brass', W, 'outfit', 1.2), taper(name + 'g', [at(0, .004), at(0, .010), at(0, .026), at(0, .032)], R[:, 2], P6, np.stack([np.array([.024, .034, .034, .024]) * k, np.array([.014, .022, .022, .014]) * k], -1), 'brass', W, 'outfit', 1.2), loft(name + 'h', [at(0, .030), at(0, .060), at(0, .092), at(0, .112)], lambda v: k * (.0135 + .010 * ss(.7, 1, v) - .003 * bump(v, .5, .25)), 'wood', W, 'outfit', 7, 5, up=R[:, 2]), K.studs(name + 'p', at(0, .112)[None], R[:, 1][None], .023 * k, 'brass', W)]

MATS = K.MATS + ('mask', 'sandc', 'redc', 'linen', 'wrapc', 'under', 'turq', 'ropeb', 'hour', 'scale', 'shamshir', 'wood')
SAND, RED, LINEN = K.rgb(.42, .275, .130), K.rgb(.235, .034, .020), K.rgb(.40, .305, .195); BR = dict(base=.46, tint=(1, .56, .17), verd=.12, edge=.95)
def weave(c, tint, stripe=None, hem=True):
    """바랜 사막 천: 볕에 바랜 주름마루, 모래 먼지, 단에 수놓은 줄무늬"""
    q = K.cloth(c, tint, .92, amp=1.1, hem=False, wear=.7); P, d = c['P'], c['d']; T = np.asarray(tint); n = fbm(P, 7, 4, 21); dust = ss(.50, .80, fbm(P, 11, 4, 31)) * .45; q['col'] = K.mix(q['col'], K.rgb(.50, .36, .20), dust * (.35 + .65 * clamp(c['N'][..., 1] if 'N' in c else 0 * d)))
    if hem and stripe is not None: g = ss(.0050, .0030, abs(d - .030)) + ss(.0035, .0018, abs(d - .016)); z_ = ss(.004, .002, abs(d - .046 - .006 * (abs(np.mod((c['su'] + c['sv']) / .024, 1) - .5) * 4 - 1))); q['col'] = K.mix(q['col'], K.rgb(*stripe) * (.6 + .7 * n)[..., None], clamp(g + z_) * ss(.12, .30, n)); q['h'] = q['h'] + .0010 * clamp(g + z_)
    e = ss(.010, .002, d + (n - .5) * .010); q['col'] = K.mix(q['col'], T * .35, e * .6 * hem); return q

def material(mt, c, m):
    P, d, z = c['P'], c['d'], 0 * c['d']
    if mt == 'mask': return K.metal(c, **{**BR, 'base': .52, 'rough': .27, 'dent': .6, 'border': False})
    if mt == 'sandc':
        q = weave(c, SAND, (.22, .035, .02)); inn = c['inn'] > .5; q['col'] = np.where(inn[..., None], q['col'] * .42, q['col']); return q
    if mt == 'redc':
        q = weave(c, RED, (.50, .32, .10)); inn = c['inn'] > .5; q['col'] = np.where(inn[..., None], q['col'] * .55, q['col']); return q
    if mt == 'linen': return weave({**c, 'd': z + .1}, LINEN, None, False)
    if mt == 'under': arm = (abs(P[..., 0]) > .30) | (P[..., 1] > .05); a, b_ = weave({**c, 'd': z + .1}, LINEN, None, False), weave({**c, 'd': z + .1}, K.rgb(.105, .070, .045), None, False); return {k: np.where(arm[..., None] if a[k].ndim == 2 else arm, a[k], b_[k]) for k in a}
    if mt == 'wrapc': n_ = np.where(abs(P[..., 0]) > .30, 8, 6); t = np.mod(c['v'] * n_ + c['u'], 1); q = weave({**c, 'd': z + .1}, LINEN * .85, None, False); e = ss(.80, .99, t) + ss(.10, .0, t); th = .5 + .5 * sin(c['su'] * 900); q['col'] = q['col'] * (1 - .78 * clamp(e) + .10 * (th - .5))[..., None]; q['h'] = q['h'] * .5 + .0004 * th; return q
    if mt == 'turq': n = fbm(P, 30, 4, 3); v = ss(.80, .96, 1 - abs(fbm(P, 26, 3, 8) * 2 - 1)); return dict(col=K.mix(K.rgb(.030, .36, .34) * (.7 + .7 * n)[..., None], K.rgb(.10, .05, .02), v * .8), rough=.22 + .2 * v, metal=z, h=z)
    if mt == 'ropeb': q = K.material('rope', c, ACC); q['col'] = q['col'] * np.array([.20, .13, .10]); return q
    if mt == 'hour':                                                        # 위아래에 담긴 빛나는 모래와 가는 줄기
        y = c['v']; n = fbm(P, 60, 3, 3); s = np.maximum(ss(.30, .26, y + .02 * n), ss(.52, .56, y) * ss(.80, .76, y + .02 * n)); s = np.maximum(s, bump(y, .5, .06)); return dict(col=K.mix(K.rgb(.10, .065, .030) + 0 * P, AMB * .4, s), rough=z + .10, metal=z, h=z, emi=AMB * (s * (.55 + .75 * n) + .05)[..., None])
    if mt == 'scale': q = K.metal(c, **{**BR, 'base': .42, 'border': False}); v = c['v']; q['col'] = q['col'] * (.30 + .70 * ss(.05, .42, v))[..., None]; return q
    if mt == 'shamshir':
        q = K.metal(c, base=.46, tint=(1., .95, .86), edge=.95, rough=.22, border=False); x = c['q0']; n = fbm(P, 30, 4, 5); w = .5 + .5 * sin(fbm(P, 10, 3, 9) * 60); q['col'] = q['col'] * (.80 + .28 * w)[..., None]; br = ss(.56, .62, x); g = K.metal(c, **{**BR, 'border': False}); return {k: (K.mix if k == 'col' else lerp)(q[k], g[k], br) for k in ('col', 'rough', 'metal', 'h')}
    if mt == 'wood': n = fbm(P, 16, 3, 3); return dict(col=K.rgb(.075, .030, .014) * (.5 + 1. * n)[..., None], rough=.35 + .2 * n, metal=z, h=.001 * n)
    if mt == 'glow': return K.material(mt, c, AMB, k=.9)
    if mt in ('brass', 'gold'): return K.material(mt, c, ACC, border=False, **{k: v for k, v in BR.items() if mt == 'brass' or k == 'tint'})
    if mt == 'heart': return K.material(mt, c, AMB)
    if mt == 'strap': return K.material(mt, c, ACC, tint=(.120, .052, .024))
    if mt == 'leather': return K.material(mt, c, ACC, tint=(.125, .040, .020))
    if mt == 'boot': return K.material(mt, c, ACC, tint=(.090, .050, .027))
    if mt == 'glove': return K.tanned({**c, 'd': z + .05}, (.085, .050, .030), .6, stitch=False)
    return K.material(mt, c, ACC)

def finish(out, c, pid, parts, m):
    """가면의 눈빛, 숨구멍, 새김무늬, 칼날의 빛 글자"""
    name = np.array([p.name for p in parts]); sel = lambda *q: np.isin(pid, [i for i, x in enumerate(name) if x in q]); P = c['P']; x, y = P[..., 0], P[..., 1]; X = abs(x); k = sel('mask')
    def put(f, col, emi=0., h=0., r=.5, mt=0.): f = clamp(f); out['col'] = K.mix(out['col'], K.rgb(*col), f); out['rough'] = lerp(out['rough'], r, f); out['metal'] = lerp(out['metal'], mt, f); out['h'] += h * f; out['emi'] += AMB * (emi * f)[..., None]
    t = (y - SLIT(X)) / .0115; sl = np.where(k, ss(1.06, .92, abs(t) + .35 * ss(.060, .074, X) + ss(.012, .006, X)), 0); put(sl, (.006, .004, .003), 0, -.004, .8); q = np.hypot((X - .037) / .0175, (y - SLIT(.037)) / .0085); put(sl * np.exp(-q ** 2 * 1.3), (.30, .10, .01), 1.55)
    for i in range(3): xi = .020 + .013 * i; yy = .578 + .010 * i; put(np.where(k, ss(1.15, .85, np.hypot((X - xi) / .0030, (y - yy) / (.019 - .003 * i))), 0), (.008, .005, .004), 0, -.003, .8)          # 숨구멍
    ln = np.where(k, ss(.0016, .0007, abs(y - SLIT(X) - .034 - .012 * sin(X * 60))) + ss(.0016, .0007, abs(y - .640 + .9 * (X - .040))) * (X > .046) + ss(.0016, .0007, abs(X - .0165 - .10 * (y - .600))) * (y > .60) * (y < .652), 0); put(ln, (.05, .025, .010), 0, -.0012, .6, .4)
    k2 = sel('blade'); v, s = c['v'], c['sv']; w = np.mod(s / .080, 1) - .5; xx = c['q0'] - .12; i = np.floor(s / .080); r1 = np.abs(np.hypot(xx / .20, w / .30) - .75) - .10; r2 = np.maximum(abs(xx + .15 * np.sign(np.mod(i, 2) - .5)) - .035, abs(w) - .34); r3 = np.maximum(abs(w + .10 * np.sign(np.mod(i, 3) - 1)) - .05, abs(xx) - .24); f = np.where(k2 & (abs(w) < .42), ss(.05, -.02, np.where(np.mod(i, 3) == 1, np.minimum(r1, r2), np.minimum(r2, r3))) * ss(.06, .09, v) * ss(.86, .80, v), 0); put(f, (.25, .08, .01), 1.25, -.0012, .4)
    e = np.where(sel('hood'), 1., 0) * np.exp(-((np.hypot(X - .055, y - .68)) / .07) ** 2) * (c['inn'] > .5); out['emi'] += AMB * (.10 * e)[..., None]
