"""벨라도르 '실 잣는 인형사': 도시를 실로 부리는 연출가. 반은 웃고 반은 우는 깨진 도자기 가면, 얼굴을 감싸는 부채 깃, 자주색 연미복, 등에서 거미 다리처럼 뻗은 조종대 살과 빛나는 실 그물, 가위 칼"""
import numpy as np
import bosskit as K
from boss_morten import face_out
from bosskit import axes, blade, bump, frame, lin, loft, loop, oval, ring, rod, rv, taper, turn
from kit import *
spec, W, BONES = K.shape('lean', **{'torso/measure-shoulder-dist-incr': .75, 'torso/torso-vshape-incr': .5}); BONES = dict(UA=.325, FA=.315, TH=.480, SH=.475)
SIZE, SKINSIZE, HALF, WEBP = 1536, 64, ('orm',), 77
ACC = lin(0xff5f8a); TAILS = []; HAIR = (.02, .02, .02); IRIS = (.5, .1, .2); EMIT = {'outfit': 2., 'skin': 1}; LOOSE = ('float', 'web'); FAR = .215; PORTRAIT = (.665, 22, -.12, 17, .7)
S = {}; SPIN = np.array([0, .335, -.245]); EXTRA = [('spinA', 'chest', SPIN)]
# 가면: 높이마다 (반너비, 깊이). 가운데는 번개처럼 갈라져 두 조각으로 나뉜다
MROW = np.array([[.528, .010, .070], [.536, .026, .088], [.552, .043, .101], [.580, .062, .108], [.615, .076, .109], [.650, .085, .108], [.690, .090, .106], [.728, .088, .100], [.760, .076, .088], [.785, .054, .068], [.800, .026, .046]])
CRACK = np.array([[.52, .003], [.548, -.004], [.572, .007], [.596, -.005], [.622, .006], [.652, -.004], [.690, .005], [.716, -.006], [.744, .010], [.772, .000], [.81, .010]])
crack = lambda y: np.interp(y, *CRACK.T); gapw = lambda y: np.interp(y, [.53, .60, .70, .80], [.0012, .0022, .0040, .0085])
E_ = lambda x, y, px, py, wx, wy: np.exp(-((x - px) / wx) ** 2 - ((y - py) / wy) ** 2)

def visage(a, y, o=0.):
    """가면 곡면. 왼쪽(x>0)은 웃고 오른쪽은 운다"""
    a, y, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float), np.asarray(o, float)); w, d = (np.interp(y, MROW[:, 0], MROW[:, k]) for k in (1, 2)); x = np.sin(a) * w; X = abs(x); g = ss(-.004, .004, x)
    r = .021 * np.interp(y, [.630, .640, .652, .690, .712], [0, 1, .86, .34, 0]) * np.exp(-(X / .0115) ** 2) + .0035 * E_(X, y, .010, .637, .006, .006) - .0060 * E_(X, y, .037, .676, .020, .014) + .0035 * E_(X, y, 0, .562, .020, .014)
    happy = .0085 * E_(X, y, .050, .630, .018, .015) + .0045 * np.exp(-((y - .706 - .012 * np.sin(clamp(X / .068) * pi)) / .0065) ** 2) * ss(.008, .020, X) - .003 * E_(X, y, .050, .600, .010, .014); sad = -.0045 * E_(X, y, .052, .612, .016, .022) + .0055 * np.exp(-((y - .722 + .42 * X) / .0065) ** 2) * ss(.006, .016, X) * ss(.075, .055, X) + .003 * E_(X, y, .046, .652, .014, .006)
    r = r + lerp(sad, happy, g) + o; return np.stack([x + np.sin(a) * r, y, .034 + np.cos(a) * (d + r)], -1)

def face(b): return K.noface(b)
def under(b):
    """속층: 소매와 바지, 흰 장갑"""
    s, g = K.thick(b, .009, relax=14, mat='under', fold=.007, k=.42), K.mitts(b, .0030, .30, mat='kid')
    k = K.cull(s[0], S['cover'], .10); s[1].F = k.F[:, ::-1].copy(); K.tally(S['P'] + s + g); return s + g

def build(b):
    K.tailbones(b, 4); M, B = b.M, b.B; TAILS.clear(); P, add, pair = K.bag(); rng = np.random.default_rng(8); S['b'] = b; I = np.eye(3); o_ = pi / 2
    T = K.hug(bvh(b.V, b.T), M['torso2']); CH, HD, PV, HR, SP = {'chest': 1}, {'head': 1}, {'pelvis': 1}, {'wrR': 1}, {'chest': .5, 'spine': .5}; mid = lambda u: (2 * u - 1) ** 2
    cord = lambda nm, p, q, sag, w, r=.0034, n=6, mat='string': sweep(nm, (lambda t: np.outer(1 - t, p) + np.outer(t, q) + np.outer(4 * t * (1 - t) * sag, [0, -1, 0]))(loop(n)), rod(r, 3), mat, w, 'outfit', up=np.repeat([[.13, .2, 1.]], n, 0), dens=.7)
    # ───── 가면: 두 조각과 틈 뒤의 빛
    ac = lambda y, s: (crack(y) + s * gapw(y)) / np.interp(y, MROW[:, 0], MROW[:, 1])
    for s, nm in ((1, 'maskL'), (-1, 'maskR')):
        f = lambda u, v, s=s: (lambda y: visage(lerp(clamp(ac(y, s), -1.2, 1.2), s * 1.52, u ** 1.1), y, 0.))(lerp(.529, .799, v)); add(face_out(sheet(nm, f, np.r_[0, .03, np.linspace(.09, .95, 13), 1], np.r_[0, .02, np.linspace(.06, .95, 25), .98, 1], 'porcelain', HD, 'outfit', .006, back=False, dens=2.1), np.array([0, 0, .02])))
    add(face_out(sheet('soul', lambda u, v: visage(lerp(-.45, .45, u), lerp(.535, .792, v), -.010), loop(5), loop(10), 'glow', HD, 'outfit', back=False, hem=(0, 0, 0, 0))))
    y = np.linspace(.532, .797, 15); e = lambda s: visage(s * 1.50 + 0 * y, y, .0015); p = np.concatenate([e(1), e(-1)[::-1]]); add(K.rim('maskrim', p, p - [0, .66, .02], .0058, 'gold', HD, k=5))
    # ───── 머리: 뒤로 빗어 넘긴 검보라 머리채와 부채처럼 꽂은 진주 핀
    hc = np.array([0, .682, .010]); hr = np.array([.094, .122, .112]); HS = lambda d, o=0.: (lambda d: hc + d * ((abs(d / hr) ** 2.2).sum(-1) ** (-1 / 2.2) + o)[..., None])(unit(np.asarray(d, float)))
    add(turn(sheet('skull', lambda u, v: (lambda a, t: HS(np.stack([sin(a) * sin(t), cos(t), cos(a) * sin(t)], -1), -.004))(u * 2 * pi, lerp(.01, .72 + 1.55 * ss(.35, 1.5, abs(np.mod(u * 2 * pi + pi, 2 * pi) - pi)), v)), loop(25), loop(8), 'hairm', HD, 'outfit', back=False, hem=(0, 0, 0, 0), dens=.6)[0], hc)); L1 = []
    prof = [(-1, 0), (-.45, .85), (.2, 1), (.7, .6), (1, 0), (0, -.5)]
    def lock(d0, d1, d2, w, h, o, n=9): t = loop(n); q = np.stack([(1 - x) ** 2 * d0 + 2 * x * (1 - x) * d1 + x * x * d2 for x in t]); k = np.interp(t, [0, .12, .5, .85, 1], [.35, .9, 1, .75, .06]); p = HS(q, o + .004 * sin(pi * t)); return taper('lock', p, HS(q, o + .03) - p, np.array(prof) * [w, h], np.stack([k, .4 * k + .6 * k ** .5], -1), 'hairm', HD, 'outfit', .8)
    for x in np.linspace(-1, 1, 13): L1.append(lock(np.array([x * .80, .72 - .42 * abs(x) ** 2, .74 - .30 * abs(x)]), np.array([x * 1.15, 1.30 - .75 * abs(x), -.10]), np.array([x * .55, -.45 + .1 * rng.normal(), -1.]), .0190, .0085, .001))
    for x in np.linspace(-.82, .82, 8): L1.append(lock(np.array([x * .75 + .03, .80 - .40 * abs(x) ** 2, .62 - .25 * abs(x)]), np.array([x * 1.1, 1.35 - .7 * abs(x), -.15]), np.array([x * .60, -.15 + .12 * rng.normal(), -1.]), .0115, .0065, .009))
    add(L1); fan = [(np.radians(t), L) for t, L in zip((-62, -40, -20, 0, 20, 40, 62), (.090, .125, .155, .175, .155, .125, .090))]; fo = HS(np.array([0, .62, -.75])) - [0, .02, 0]
    for i, (t, L) in enumerate(fan): d = unit(np.array([sin(t), cos(t), -.34])); r0 = fo + d * .012 + [sin(t) * .055, 0, 0]; add(taper(f'pin{i}', r0 + np.outer([0, .5, 1], d) * L, [0, 0, 1.], rod(.0046, 5), [1, .85, .7], 'gold', HD, 'outfit'), revolve(f'pearl{i}', [(.0004, -.016), (.012, -.009), (.0155, .001), (.012, .010), (.0004, .016)], r0 + d * (L + .010), axes(d), 'pearl', HD, 'outfit', 8, dens=1.2))
    # ───── 목과 가슴: 레이스 크라바트, 심장 브로치
    CT = oval([(-.12, .165, .165, .125, .118), (0, .150, .150, .120, .116), (.08, .140, .140, .118, .104), (.16, .150, .150, .124, .112), (.24, .175, .175, .132, .124), (.32, .198, .198, .134, .128), (.40, .196, .196, .118, .118), (.47, .140, .140, .096, .098)], 2.3, c=T.c, body=T, pad=.014)
    add(turn(sheet('neck', lambda u, v: (lambda a: np.stack([sin(a) * lerp(.070, .062, v), lerp(.455, .600, v), lerp(.004, .024, v) + cos(a) * lerp(.072, .064, v)], -1))(u * 2 * pi), loop(17), loop(4), 'lace', {'neck': .7, 'chest': .3}, 'outfit', back=False, hem=(0, 0, 0, 0))[0], np.array([0, .53, .01])))
    vest = panel('vest', CT, -.62, .62, lambda u: .02 + .03 * mid(u), .43, -.005, .006, .005, 12, 8, 'silkw', 'spine3', 'outfit'); add(vest)
    for i, (y0, L, w_) in enumerate(((.455, .105, .034), (.415, .125, .046), (.365, .150, .056))):
        def jab(u, v, y0=y0, L=L, w_=w_, i=i): x = (u - .5) * 2; w = w_ * (.45 + .75 * v); y = y0 - L * v * (1 - .22 * abs(x)); z = CT(np.arctan2(x * w, .12), clamp(y, -.05, .43), .012 + .005 * (2 - i))[..., 2]; return np.stack([x * w, y, z + .012 * sin(pi * v) + .010 * v * cos(x * 7.5 + i)], -1)
        add(face_out(sheet(f'jabot{i}', jab, loop(15), loop(5), 'lace', CH, 'outfit', .004, back=True, dens=1.1)))
    O, R = frame(CT, 0., .392, .040); add(revolve('hplate', [(.050, -.016), (.055, 0), (.050, .006), (.040, .006), (.0004, .005)], O, rv(R), 'gold', CH, 'outfit', 20, dens=1.2), K.heart('heart', O + R[:, 2] * .005, R, .038, CH, 'gold'))
    # ───── 부채 깃: 어깨에서 머리 높이까지 벌어지는 비단 깃, 금 살
    def fanc(u, v, o=0.):
        a = lerp(.80, 2 * pi - .80, u); x = abs(2 * u - 1); pl = .5 + .5 * cos(u * 2 * pi * 9); top = .800 - .190 * x ** 2.2 - .022 * pl; y = lerp(.425 - .012 * cos(a), top, v); r = lerp(.092, .245, v ** 1.25) + (.010 * pl) * v + o; return np.stack([sin(a) * r * 1.04, y, -.004 - .020 * v + cos(a) * r * .92], -1)
    add(face_out(sheet('fan', fanc, loop(37), np.r_[0, .12, .35, .60, .82, .95, 1], 'brocade', CH, 'outfit', .007, back=True, dens=1.15)))
    u = loop(37); p = fanc(u, 0 * u + 1., -.003); add(K.rim('fanrim', p, p - [0, .5, 0], .0068, 'gold', CH, closed=False, k=5)); add([sweep(f'fanrib{i}', fanc(0 * loop(5) + i / 9, np.array([.05, .30, .55, .80, 1.]), .003), rod(.0048, 4), 'gold', CH, 'outfit', up=fanc(0 * loop(5) + i / 9, np.array([.05, .30, .55, .80, 1.]), .05) - fanc(0 * loop(5) + i / 9, np.array([.05, .30, .55, .80, 1.]), 0.), dens=.7) for i in range(1, 9)])
    # ───── 연미복 몸통, 비단 깃, 금 매듭 단추, 허리띠
    ae = lambda v: .05 + .52 * ss(.28, 1, v); Yc = lambda v: lerp(.030, .430, v)
    coat = sheet('coat', lambda u, v: CT(lerp(ae(v), 2 * pi - ae(v), u), Yc(v), .008), loop(41), loop(11), 'brocade', 'spine3', 'outfit', .005, back=False, hem=(1, 1, 0, 0)); add(coat); S['cover'] = [coat[0], vest]
    D = M['mantle']; add(turn(sheet('yoke', lambda u, v: (lambda a, f: D(a, lerp(.24, .74 + .23 * f, v), .018 + .008 * v + .036 * f * v))(lerp(.44, 2 * pi - .44, u), ss(-.1, .8, cos(lerp(.44, 2 * pi - .44, u)))), loop(33), loop(6), 'brocade', 'body7', 'outfit', back=False, hem=(1, 1, 0, 1))[0], np.array([0, .30, 0])))
    a = np.linspace(0, 2 * pi, 18, endpoint=False); p = np.stack([sin(a) * .0675, .530 + 0 * a, .016 + cos(a) * .0695], -1); add(sweep('choker', p, rbar(.024, .006, .3, 1), 'silk', {'neck': 1}, 'outfit', up=p - [0, .53, .016], closed=True))
    pair(face_out(sheet('lapel', lambda u, v: (lambda t: CT(ae(t) - .03 + u * (.10 + .40 * ss(0, .72, v) - .26 * ss(.76, .80, v)), Yc(t) + .030 * u * ss(.5, .78, v) * (v < .79), (.017 + .008 * sin(pi * u)) * (1 - .45 * ss(.86, 1, v))))(lerp(.20, 1., v)), loop(5), np.r_[0, .2, .4, .6, .76, .80, .9, 1], 'silk', 'spine3', 'outfit', .005, back=True)))
    for i, y in enumerate((.068, .112, .156, .200)):
        x = np.linspace(-1, 1, 13); a = x * (.40 + .06 * i); yy = y + .012 * x ** 2; p = CT(a, yy, .016); add(sweep(f'frog{i}', p, rbar(.014, .007, .4, 1), 'gold', SP, 'outfit', up=CT(a, yy, .05) - p)); q = np.array([-.30, .30]) * (1 + .15 * i); add(K.studs(f'btn{i}', CT(q, 0 * q + y + .008, .018), CT(q, 0 * q + y + .008, .05) - CT(q, 0 * q + y + .008, .018), .0125, 'gold', SP))
    a = np.linspace(0, 2 * pi, 34, endpoint=False); yb = lambda a: .022 - .014 * cos(a); p = CT(a, yb(a), .010); add(sweep('sash', p, [(-.034, 0), (-.030, .012), (-.012, .017), (.012, .017), (.030, .012), (.034, 0)], 'silk', PV, 'outfit', up=CT(a, yb(a), .05) - p, closed=True)); O, R = frame(CT, 0., .008, .028); add(K.bricks('buckle', [(O, R, (.060, .060, .010))], 'gold', PV, dens=1.3), K.porthole('bgem', O + R[:, 2] * .010, R, .019, PV, mat='gold', lens='glow', nuts=0, n=14, deep=.004))
    # 허리 옆 실패 셋씩
    for i, (a_, th) in enumerate(((.95, 'threadg'), (1.38, 'threadp'), (1.80, 'threadw'))): O, R = frame(CT, a_, -.030, .044); pair(spool(f'spool{i}', O - R[:, 1] * .036, np.stack([R[:, 0], R[:, 1], R[:, 2]], 1), .031, .072, {'pelvis': .7, 'hipUL': .3}, th, 10))
    # ───── 연미복 꼬리: 옆 허리에서 발목까지 비껴 갈라지고, 젖힌 단은 분홍 비단
    vs = np.r_[0, .03, np.linspace(.10, .92, 10), .97, 1]
    def tail(u, v, o=0.):
        a = lerp(pi - .02, lerp(1.02, 2.16, ss(0, 1, v) ** .8), u); y1 = -.965 + .34 * abs(u) ** 2.2 + .05 * (1 - u) ** 3; y = lerp(.034, y1, v); d = .034 - y; r = CT.rad(a, np.maximum(y, -.06)) + .012 + .014 * ss(0, .1, d) + .20 * d ** 1.12 + d ** .85 * (.036 * sin(u * 2.4 * 2 * pi + .9) + .012 * sin(u * 5.1 * 2 * pi)) * ss(.02, .25, d) + o; return np.stack([sin(a) * r, y, T.c(np.maximum(y, -.06))[1] + cos(a) * r * (1 - .02 * d)], -1)
    m = tail(np.array([.5, .5]), np.array([0, 1.])); TAILS.append(('t0', 'pelvis', m[0], np.array([m[1][0], -.955, m[1][2]]))); TAILS.append(('t1', 'pelvis', m[0] * [-1, 1, 1], TAILS[0][3] * [-1, 1, 1])); q = face_out(sheet('float_t', tail, loop(19), vs, 'brocade', None, 'outfit', .006, back=True, dens=.9))
    q += face_out(sheet('float_f', lambda u, v: tail(lerp(.80 - .10 * v, 1.004, u), clamp(v, 0, .998), .0075), loop(4), vs, 'silk', None, 'outfit', .004, back=False)) + face_out(sheet('float_b', lambda u, v: tail(lerp(-.004, .14 + .08 * v, u), clamp(v, 0, .998), .0075), loop(4), vs, 'silk', None, 'outfit', .004, back=False))
    r = [flip_x(x) for x in q]; sh = lambda V: .30 + .35 * ss(-.18, .08, V[:, 2]); add(q, r); K.drape(b, q, TAILS[0], 'L', sh); K.drape(b, r, TAILS[1], 'R', sh)
    pair(face_out(sheet('peplum', lambda u, v: (lambda a, d: CT(a, .040 - d, .016 + .30 * d + .10 * d * sin(u * 4 * pi)))(lerp(.20, 1.30, u), v * (.085 + .050 * sin(pi * u))), loop(10), loop(5), 'brocade', {'pelvis': .55, 'hipUL': .45}, 'outfit', .006, back=True)))
    # ───── 어깨: 슬래시 소매 부풀림, 금 술
    sc = B['shL'].p + [.004, -.012, 0]; SB = axes([.62, .78, 0], (0, 0, -1)); rr = np.array([.098, .118, .098]); SW = {'shUL': .8, 'clL': .2}
    def PF(a, t, o=0.): a, t, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float), np.asarray(o, float)); d = np.stack([sin(a) * sin(t), cos(t), -cos(a) * sin(t)], -1) @ SB.T; r = (abs((d @ SB) / rr) ** 2.2).sum(-1) ** (-1 / 2.2); return sc + d * (r + (.007 * cos(a * 9) + .004) * ss(.15, .6, t) - .020 * ss(1.30, 1.72, t) + o)[..., None] + np.array([.25, 1., 0]) * (.030 * np.exp(-(t / .5) ** 2))[..., None]
    pair(turn(sheet('puff', lambda u, v: PF(u * 2 * pi, lerp(.01, 1.72 - .15 * sin(u * 2 * pi), v)), loop(37), np.r_[0, .1, .25, .42, .6, .78, .92, 1], 'slash', SW, 'outfit', back=False, hem=(0, 0, 0, 0))[0], sc)); a = np.linspace(0, 2 * pi, 20, endpoint=False); p = PF(a, .42, .004); pair(K.rim('puffrim', p, PF(a, .42, .05) - p, .0085, 'gold', SW, k=5), K.studs('pufftop', PF(np.array([0.]), np.array([.0]), 0.), np.array([[.4, 1., 0]]), .022, 'gold', SW))
    fr = []; fb = taper('fr', [[0, 0, 0], [0, -.045, .004], [0, -.080, 0]], [0, 0, 1.], rod(.0065, 4), [1, .9, .35], 'gold', SW, 'outfit')
    for a_ in np.linspace(0, 2 * pi, 18, endpoint=False): O = PF(a_, .46, .010); n = unit(PF(a_, .46, .05) - O); d = unit(-B['shL'].R[:, 1] + n * .42); x = np.cross(-d, n); fr.append((O, np.stack([x, -d, np.cross(x, -d)], 1), rng.uniform(.85, 1.15)))
    pair(K.scatter('fringe', fb, fr))
    # ───── 소매 끝: 젖힌 비단 커프스, 레이스, 손목에 감긴 빛나는 실
    F = M['farm']; LA = {'elL': 1}; ec = B['elL'].p + B['elL'].R @ np.array([0, -.25, 0]); fa = -BONES['FA']
    pair(face_out(sheet('cuff', lambda u, v: F(u * 2 * pi, lerp(fa + .075, fa + .185, v), .014 + .020 * ss(0, 1, v)), loop(19), loop(4), 'silk', LA, 'outfit', .007, back=True), ec), face_out(sheet('ruff', lambda u, v: F(u * 2 * pi, lerp(fa - .012, fa + .080, v), .010 + .034 * (1 - v) ** 1.4 + .009 * sin(u * 2 * pi * 9) * (1 - v)), loop(37), loop(4), 'lace', LA, 'outfit', .003, back=True), ec))
    a = np.linspace(0, 2 * pi * 4.5, 46); y = np.linspace(fa + .020, fa + .066, 46) + .004 * sin(a * 1.7); v = clamp((y - fa + .012) / .092); p = F(a, y, .018 + .034 * (1 - v) ** 1.4 + .009 * (1 - v)); pair(sweep('webw', p, rod(.0030, 4), 'string', LA, 'outfit', up=F(a, y, .06) - p, dens=.6)); p = F(np.arange(3) * .5 + .8, 0 * np.arange(3) + fa + .13, .036); pair(K.studs('cuffb', p, p - ec, .0095, 'gold', LA))
    # ───── 다리: 무릎까지 오는 옻칠 장화와 금 테
    SK = M['shin']; sh_ = -BONES['SH']; sf = face_out(sheet('shaft', lambda u, v: (lambda a: SK(a, lerp(sh_ + .02, .035 + .045 * clamp(cos(a)) ** 2, v), lerp(.013, .024, v) + .003 * sin(v * 16 + 1.5 * sin(a)) * (1 - v) - .012 * ss(.97, 1, v)))(u * 2 * pi + pi), loop(19), np.r_[np.linspace(0, .88, 8), .94, .97, 1], 'patent', 'body', 'outfit', back=False), B['knL'].p + [.02, -.2, 0]); S['cover'] += sf[:1]; pair(sf)
    a = np.linspace(0, 2 * pi, 20, endpoint=False); p = SK(a, .030 + .045 * clamp(cos(a)) ** 2, .025); pair(K.rim('bootrim', p, SK(a, .030, .06) - SK(a, .030, .02), .0075, 'gold', {'knL': .5, 'knHL': .5}, k=5)); q = K.boots(b, .84, 1.22, .042, mat='patent', cap='gold'); pair(q); a = np.linspace(0, 2 * pi, 18, endpoint=False); p = SK(a, sh_ + .055, .015); pair(K.rim('ankrim', p, SK(a, sh_ + .055, .06) - p, .0075, 'gold', {'anL': .5, 'knL': .5}, k=5)); t = q[-1].V; tip = t[t[:, 2].argmax()]; z = unit((tip - B['anL'].p) * [1, 0, 1]); pair(K.horn('curl', [tip - z * .030 + [0, -.010, 0], tip + z * .030, tip + z * .062 + [0, .030, 0], tip + z * .052 + [0, .070, 0], tip + z * .022 + [0, .078, 0]], .024, 'gold', 'foot', 9, 6, pw=.6), K.studs('bell', np.array([tip + z * .016 + [0, .070, 0]]), np.array([[0, 1., 0]]), .017, 'pearl', 'foot'))
    y = np.linspace(-.05, sh_ + .12, 6); p = SK(0 * y + 1.35, y, .022); pair(K.studs('gaiter', p, SK(0 * y + 1.35, y, .06) - p, .0125, 'gold', {'knL': 1}))
    # ───── 등의 조종대: 도는 큰 실패에서 나무 살 여덟이 뻗고 그 사이에 실 그물이 걸렸다
    add(revolve('hub', [(.066, .0), (.070, -.050), (.040, -.056), (.030, -.075), (.030, -.130)], np.array([0, SPIN[1], -.125]), np.array([[1., 0, 0], [0, 0, 1], [0, -1, 0]]) @ np.diag([1, 1, 1.]), 'wood', CH, 'outfit', 14)); add(wheel('spoolA', SPIN, .104, .064, {'spinA': 1}))
    arms = [([.10, .20], [.215, .52], [.30, .72], -.10), ([.13, .13], [.42, .36], [.62, .50], -.06), ([.14, .02], [.47, .10], [.74, .02], -.02), ([.12, -.09], [.36, -.17], [.56, -.40], .02)]; tips, knees = [], []
    for i, (p0, p1, p2, dz) in enumerate(arms):
        c = np.array([0, SPIN[1], 0]); A0, A1, A2 = (c + [q[0], q[1], z] for q, z in ((p0, -.195), (p1, -.315 + dz * .3), (p2, -.215 + dz))); s0 = c + np.array([p0[0] * .25, p0[1] * .25, -.185]); up = np.array([0, 0, -1.])
        w = lambda nm, a, z, k0, k1: taper(nm, np.stack([lerp(a, z, t) + np.array([0, 0, -.014]) * sin(pi * t) for t in loop(5)]), up, rbar(.044, .024, .3, 1), np.linspace(k0, k1, 5), 'wood', CH, 'outfit')
        pair(w(f'armA{i}', s0, A1, 1.05, .80), w(f'armB{i}', A1, A2, .80, .42)); d = unit(A2 - A1); pair(revolve(f'joint{i}', [(.0004, -.026), (.020, -.022), (.027, 0), (.020, .022), (.0004, .026)], A1 + [0, 0, .012], axes([0, 0, 1.]), 'gold', CH, 'outfit', 10), K.horn(f'claw{i}', [A2 - d * .01, A2 + d * .045, A2 + d * .085 + np.array([0, -.035, .02])], .013, 'gold', CH, 6, 4)); tips.append(A2 + np.array([0, -.004, 0])); knees.append(A1)
    mir = lambda q: q * np.array([-1, 1, 1.]); TP = [mir(q) for q in tips[::-1]] + tips; KP = [mir(q) for q in knees[::-1]] + knees
    for k_, (Q, sg) in enumerate(((TP, .035), (KP, .020), ([lerp(a, z, .5) for a, z in zip(KP, TP)], .028))): add([cord(f'web{k_}{i}', Q[i], Q[i + 1], sg * np.linalg.norm(Q[i + 1] - Q[i]) / .3, CH, .0036 if k_ < 2 else .0028) for i in range(7) if i != 3 or k_ != 1])
    for i, s in enumerate((1, -1)):                                          # 아래 살 끝에 매달린 작은 인형
        top = tips[2] * [s, 1, 1]; TAILS.append((f't{2 + i}', 'chest', top, top - [0, .46, 0])); add(doll(f'float_d{i}', top, {f't{2 + i}_0': 1}, {f't{2 + i}_1': 1}, cord))
    # ───── 가위 칼: 벌어진 두 날, 조종대 모양 날밑, 날끝까지 당겨진 실
    O, R, r = K.grip(b, 'R', .45, .30); q = -.8; O = O - R[:, 1] * .02; R = R @ np.array([[cos(q), 0, sin(q)], [0, 1, 0], [-sin(q), 0, cos(q)]]); at = lambda s, z=0., x=0.: O + R @ np.array([x, s, z]); add(K.haft('hilt', O, R, -.105, .150, lambda v: .0165 + 0 * v, HR, 'wood', n=9, wrap='threadp', bands=(-.090, .135), band='gold'))
    for s in (1, -1): add(ring(f'loop{s > 0:d}', at(-.150, s * .040), R[:, [1, 2, 0]], .044, .0095, 'gold', HR, 'outfit', 16, 6)); t = np.array([0, .06, .18, .40, .65, .85, .95, 1.]); L_ = .92; an = s * .050; ax_ = R[:, 1] * cos(an) + R[:, 2] * sin(an); sd = np.cross(R[:, 0], ax_) * s; p = at(.165) + np.outer(t * L_, ax_) + np.outer(.010 + .022 * sin(pi * clamp(t * .9)), sd) + R[:, 0] * s * .007; add(K.edge(f'blade{s > 0:d}', p, R[:, 0], np.array([.030, .040, .044, .040, .032, .022, .011, .001]), .0085, 'shear', HR, 1.2, fit=True))
    add(revolve('pivot', [(.034, -.026), (.038, -.016), (.030, -.012), (.030, .012), (.038, .016), (.034, .026)], at(.235), axes(R[:, 0]), 'gold', HR, 'outfit', 16)); [add(K.disc(f'pgem{s > 0:d}', at(.235, 0, s * .025), np.stack([R[:, 2] * s, R[:, 1], R[:, 0] * s], 1), .029, .010, 'glow', HR, 12)) for s in (1, -1)]
    for nm, ax_, L_ in (('barA', R[:, 2], .215), ('barB', R[:, 0], .135)): add(taper(nm, at(.155) + np.outer(np.linspace(-1, 1, 7) * L_, ax_) + np.outer(.022 * np.linspace(-1, 1, 7) ** 2, R[:, 1]), R[:, 1], rbar(.036, .022, .3, 1), [.45, .8, 1, 1.05, 1, .8, .45], 'wood', HR, 'outfit')); add([cord(f'webs{nm}{s > 0:d}', at(.185) + ax_ * s * L_ * .94, at(.80) + ax_ * s * .012, 0., HR, .0030, 3) for s in (1, -1)]); add(K.studs('bar' + nm[-1] + 'end', np.array([at(.178) + ax_ * s * L_ for s in (1, -1)]), np.array([ax_, -ax_]), .014, 'gold', HR))
    S['P'] = P; return K.one(P)

# ───────────────────────── 이 빌런의 부품 ─────────────────────────
def spool(name, O, R, r, h, W, thread, n=12):
    """실패: 나무 위아래 테와 감긴 실"""
    return [revolve(name + 'w', [(.0004, 0), (r * .96, .001), (r, h * .07), (r * .90, h * .15), (r * .55, h * .17)], O, R, 'wood', W, 'outfit', n), revolve(name + 'x', [(r * .55, h * .83), (r * .90, h * .85), (r, h * .93), (r * .96, h * .999), (.0004, h)], O, R, 'wood', W, 'outfit', n), revolve(name + 't', [(r * .72, h * .15), (r * .84, h * .32), (r * .86, h * .55), (r * .82, h * .70), (r * .70, h * .85)], O, R, thread, W, 'outfit', n, dens=1.2)]
def wheel(name, O, r, h, W):
    """등에서 도는 큰 실패: 뒤에서 보면 살이 여덟인 바퀴, 옆에서는 빛나는 실 뭉치"""
    X = np.array([[1., 0, 0], [0, 0, -1], [0, 1, 0]]) @ np.diag([1., 1, 1]); X = np.stack([[1., 0, 0], [0, 0, -1.], [0, 1, 0]], 1); Z = lambda z: np.asarray(O, float) - [0, 0, z]; L = [revolve(name + 't', [(r * .80, -h * .5), (r * .84, -h * .2), (r * .84, h * .2), (r * .80, h * .5)], O, X, 'threadp', W, 'outfit', 20, dens=1.2)]
    for i, z in enumerate((-h * .5, h * .5)): L.append(ring(f'{name}r{i}', Z(z), np.eye(3), r, .0105, 'wood', W, 'outfit', 24, 6)); L.append(K.disc(f'{name}d{i}', Z(z + (.002 if i else -.002)), np.stack([[1., 0, 0], [0, 1, 0], [0, 0, -1.]], 1) * ([1, 1, 1] if i else [-1, 1, -1]), r * .97, .001, 'spokes', W, 20, 1.3, rows=(1., .5, 0)))
    return L + [revolve(name + 'c', [(.034, h * .5), (.030, h * .62), (.020, h * .70), (.017, h * .95), (.0004, h)], O, X, 'gold', W, 'outfit', 12)]
def doll(name, top, W0, W1, cord):
    """실에 매달린 나무 인형: 머리, 몸통, 늘어진 팔다리"""
    c = np.asarray(top, float) - [0, .225, 0]; I = np.eye(3); at = lambda x, y, z=0.: c + np.array([x, y, z]); ball = lambda nm, p, r, k=1.15: revolve(nm, [(.0004, -r * k), (r * .75, -r * .72 * k), (r, 0), (r * .75, r * .72 * k), (.0004, r * k)], p, I, 'dollw', W0, 'outfit', 9, dens=1.2)
    L = [ball(name + 'h', at(0, .045), .027), revolve(name + 'b', [(.0004, -.070), (.026, -.062), (.017, -.030), (.029, .002), (.020, .014), (.0004, .016)], at(0, 0), I, 'silk', W0, 'outfit', 9), cord(name + 's0', top, at(0, .070), 0., W0, .0028, 3)]
    for s in (1, -1): L += [K.horn(f'{name}a{s > 0:d}', [at(s * .027, .004), at(s * .055, .030, .01), at(s * .075, .002, .015)], .0105, 'dollw', W0, 5, 4, pw=.35), K.horn(f'{name}l{s > 0:d}', [at(s * .013, -.060), at(s * .020, -.110, .012), at(s * .016, -.165)], .0115, 'dollw', W1, 5, 4, pw=.35), cord(f'{name}s{s > 0:d}', np.asarray(top) + [s * .008, 0, 0], at(s * .072, .008, .015), 0., W0, .0024, 3)]
    return L

MATS = K.MATS + ('porcelain', 'pearl', 'hairm', 'lace', 'silkw', 'silk', 'brocade', 'slash', 'under', 'kid', 'patent', 'wood', 'string', 'threadg', 'threadp', 'threadw', 'spokes', 'shear', 'dollw')
PURPLE, PINK, GOLDC = K.rgb(.060, .012, .092), K.rgb(.40, .022, .080), K.rgb(.62, .40, .15)
def brocade(c):
    """자주색 문직: 벨벳 바탕에 마름모 덩굴무늬, 금실 단"""
    P, d, ao = c['P'], c['d'], c['ao']; n = fbm(P * [1, .6, 1], 9, 4, 2); nap = ss(.3, .75, .6 * n + .4 * fbm(P * [1, .4, 1], 48, 3, 5)); col = PURPLE * (.50 + .95 * nap)[..., None]; s, t = c['su'] / .070, c['sv'] / .100; a, b_ = np.mod(s + t, 1) - .5, np.mod(s - t, 1) - .5; e = np.minimum(abs(a), abs(b_)); q = np.hypot(a, b_)
    k = np.maximum(ss(.050, .025, abs(e - .0) - .012), ss(.05, .02, abs(q - .22 - .05 * cos(4 * np.arctan2(a, b_))))); col = K.mix(col, K.rgb(.175, .042, .215) * (.6 + .7 * nap)[..., None], .75 * k); r = .86 - .30 * k; h = .0010 * k + .0014 * (fbm(P * [1, .5, 1], 20, 3, 4) - .5); mt = .12 * k
    g = ss(.0065, .0045, abs(d - .0125)) + ss(.0030, .0018, abs(d - .0235)); tw = .5 + .5 * sin((c['su'] + c['sv'] + d) / .011 * 2 * pi); col = K.mix(col, GOLDC * (.55 + .6 * tw)[..., None], g); r = lerp(r, .34, clamp(g)); mt = lerp(mt, .95, clamp(g)); h = h + .0018 * g; return dict(col=col * (.35 + .65 * ss(.12, .85, ao))[..., None], rough=clamp(r, .25, 1), metal=clamp(mt), h=h)
def silk(c, tint, amp=1.):
    P, d = c['P'], c['d']; f = 1 - abs(fbm(P * [1, 1.8, 1], 13, 3, 9) * 2 - 1); n = fbm(P, 9, 3, 3); T = np.asarray(tint, float); col = T * (.45 + .65 * n + .45 * ss(.55, .95, f))[..., None]; e = ss(.0100, .0075, d); s = c['su'] + c['sv']; tw = .5 + .5 * sin(s / .0105 * 2 * pi); w = ss(.35, .75, .5 + .5 * sin((c['sv'] * 130 + 7 * fbm(P * [1, .35, 1], 11, 3, 14)))) * .5; st = ss(.0030, .0016, abs(d - .0175)) * ss(.30, .45, np.mod(s / .020, 1)); col = col * (1 - .28 * w)[..., None]; col = K.mix(col, T * .25, np.exp(-((d - .0130) / .0022) ** 2) * .8); col = K.mix(col, T * 1.6 + .10, st * .8)
    return dict(col=K.mix(col, GOLDC * (.50 + .65 * tw)[..., None], e) * (.40 + .60 * ss(.1, .85, c['ao']))[..., None], rough=.34 + .14 * n + .10 * w, metal=.10 + .8 * e, h=amp * .0022 * f + .0018 * e + .0010 * st)
def thread(c, tint, k=0.):
    t = np.mod(c['sv'] / .0085 + c['u'] * 1., 1); w = sin(pi * t); n = fbm(c['P'], 40, 3, 3); T = np.asarray(tint, float); return dict(col=T * (.30 + .9 * w * (.6 + .7 * n))[..., None], rough=.55 + 0 * w, metal=0 * w, h=.0028 * w, emi=ACC * (ACC / ACC.max()) ** .5 * (k * (.15 + .95 * w * ss(.25, .7, n)))[..., None])

def material(mt, c, m):
    P, d, z = c['P'], c['d'], 0 * c['d']; g = ACC * (ACC / ACC.max()) ** .5
    if mt == 'porcelain':                                                   # 유약의 가는 금. 눈, 입, 눈물은 finish 에서
        n = fbm(P, 12, 3, 4); q = P * 42 + 1.6 * np.stack([fbm(P, 30, 2, k) for k in (1, 2, 3)], -1); w = 1 - abs(noise(q, 1., 5) * 2 - 1); cr = ss(.955, .990, w) * ss(.45, .62, fbm(P, 16, 3, 8)); sad = ss(.002, -.002, P[..., 0] - crack(P[..., 1])); col = K.mix(K.rgb(.70, .66, .66) * (.92 + .14 * n)[..., None], K.rgb(.46, .42, .55) * (.90 + .16 * n)[..., None], sad); col = K.mix(col, K.rgb(.10, .06, .09), cr * .8); return dict(col=K.mix(col, K.rgb(.12, .07, .12), clamp((.70 - c['ao']) * 1.2)), rough=.13 + .10 * n + .3 * cr, metal=z, h=-.0008 * cr)
    if mt == 'pearl': return dict(col=K.rgb(.62, .30, .38) + 0 * P, rough=z + .16, metal=z, h=z, emi=g * .30 + 0 * P)
    if mt == 'hairm': x, y = c['su'], c['sv']; k = .6 * noise(np.stack([x * 420, y * 8, 0 * x], -1), 1, 2) + .4 * noise(np.stack([x * 150, y * 5, 0 * x], -1), 1, 4); s = ss(.34, .70, k); return dict(col=K.rgb(.030, .012, .042) * (.35 + 2.0 * s)[..., None], rough=.42 - .10 * s, metal=z, h=.0020 * s)
    if mt == 'lace':
        q = K.cloth({**c, 'd': z + .05}, (.52, .47, .47), .85, amp=.5, hem=False, wear=.4); t = c['su'] / .024; r = np.hypot((np.mod(t, 1) - .5) * .024, d - .0150); r2 = np.hypot((np.mod(t * 2, 1) - .5) * .012, d - .0330); r3 = np.hypot((np.mod(t * 2 + .5, 1) - .5) * .012, d - .0450); hole = np.maximum.reduce([ss(.0080, .0064, r) * ss(.0014, .0026, abs(np.mod(t, 1) - .5) * .024) * ss(.0014, .0026, abs(d - .0150)), ss(.0040, .0028, r2), ss(.0036, .0026, r3)]); ring_ = np.maximum(ss(.0026, .0014, abs(r - .0098)), ss(.0030, .0016, abs(d - .0250)))
        q['col'] = K.mix(K.mix(q['col'], K.rgb(.70, .64, .62), ring_ * .8), K.rgb(.085, .025, .070), hole * .92) * (.45 + .55 * ss(.15, .8, c['ao']))[..., None]; q['h'] = q['h'] - .002 * hole + .0016 * ring_; return q
    if mt == 'silkw': return silk({**c, 'd': z + .05}, (.30, .22, .26))
    if mt == 'silk': return silk(c, PINK)
    if mt == 'brocade':
        q = brocade(c); inn = c['inn'] > .5
        if inn.any(): s = silk(c, PINK); [q.__setitem__(k, np.where(inn[..., None] if q[k].ndim == 2 else inn, s[k], q[k])) for k in q]
        return q
    if mt == 'slash':                                                       # 갈라진 틈마다 분홍 비단이 부풀어 나온 소매
        q, s = brocade({**c, 'd': z + .05}), silk({**c, 'd': z + .05}, PINK); x = abs(np.mod(c['u'] * 9 + .5, 1) - .5); w = .20 * ss(.22, .40, c['v']) * ss(.99, .80, c['v']); k = ss(w + .02, w - .02, x) * (w > .01); e = np.exp(-((x - w) / .035) ** 2) * (w > .02)
        for n in ('col', 'rough', 'metal', 'h'): f = K.mix if n == 'col' else lerp; q[n] = f(q[n], s[n], k)
        q['col'] = K.mix(q['col'], GOLDC, e); q['metal'] = lerp(q['metal'], .95, e); q['rough'] = lerp(q['rough'], .35, e); q['h'] = q['h'] + .0015 * e; return q
    if mt == 'under':                                                       # 소매는 자주색, 바지는 어릿광대 마름모
        arm = (P[..., 1] > .0) | (abs(P[..., 0]) > .30); q = brocade({**c, 'd': z + .05, 'su': np.arctan2(P[..., 2], abs(P[..., 0]) - .35) * .06, 'sv': P[..., 1]}); X = np.stack([abs(P[..., 0]), P[..., 1], P[..., 2]], -1); b = S['b'].B; k = clamp((X[..., 1] - b['knL'].p[1]) / (b['hipL'].p[1] - b['knL'].p[1])); cx = lerp(b['knL'].p[0], b['hipL'].p[0], k); a = np.arctan2(X[..., 0] - cx, X[..., 2] - .03) / (2 * pi) * 6; y = P[..., 1] / .150; dm = (np.floor(a + y) + np.floor(a - y)) % 2; e = np.minimum(abs(np.mod(a + y + .5, 1) - .5), abs(np.mod(a - y + .5, 1) - .5)); n = fbm(P, 12, 4, 6)
        col = K.mix(K.rgb(.028, .012, .042) + 0 * P, K.rgb(.185, .026, .085) + 0 * P, dm) * (.6 + .8 * n)[..., None]; ln = ss(.050, .028, e); col = K.mix(col, GOLDC * .8, ln); t = dict(col=col * (.4 + .6 * ss(.1, .8, c['ao']))[..., None], rough=.62 - .2 * ln, metal=.8 * ln, h=.0012 * (n - .5) + .0006 * ln); [q.__setitem__(k, np.where(arm[..., None] if q[k].ndim == 2 else arm, q[k], t[k])) for k in q]; return q
    if mt == 'kid': q = K.tanned({**c, 'd': z + .05}, (.50, .46, .47), .50, stitch=False, hand=True); q['col'] = K.mix(q['col'], K.rgb(.66, .61, .61) * (.5 + .5 * ss(.2, .9, c['ao']))[..., None], .62); q['h'] = q['h'] * .55; return q
    if mt == 'patent': q = K.tanned(c, (.046, .020, .050), .30, stitch=False); q['h'] = q['h'] * .45; q['rough'] = clamp(q['rough'] - .14, .16, 1); return q
    if mt == 'wood': n = fbm(P * [1, 1, 1], 14, 3, 3); r_ = .5 + .5 * sin((c['q0'] if (c['H'] > .1).all() and False else c['su']) * 520 + 9 * n); q = dict(col=K.rgb(.185, .058, .022) * (.40 + .75 * n + .45 * r_)[..., None], rough=.26 + .2 * n, metal=z, h=.0010 * r_); e = ss(.55, .25, c['ao']); q['col'] = K.mix(q['col'], K.rgb(.02, .008, .01), e); return q
    if mt == 'string': n = fbm(P, 9, 2, 3); return dict(col=g * .3 + 0 * P, rough=z + .4, metal=z, h=z, emi=g * (.50 + .55 * n)[..., None])
    if mt == 'threadg': return thread(c, (.60, .36, .10))
    if mt == 'threadw': return thread(c, (.55, .50, .50))
    if mt == 'threadp': return thread(c, PINK, .6)
    if mt == 'spokes':
        x, y = c['px'], c['py']; r = np.hypot(x, y); a = np.arctan2(y, x) / (2 * pi) * 8; hole = ss(.34, .24, abs(np.mod(a, 1) - .5)) * ss(.34, .42, r) * ss(.86, .78, r); n = fbm(P, 22, 3, 3); w = K.rgb(.185, .058, .022) * (.5 + .9 * n)[..., None]; gl = np.exp(-((r - .86) / .035) ** 2); return dict(col=K.mix(w, K.rgb(.03, .008, .015), hole), rough=.35 + .3 * hole, metal=z, h=-.004 * hole, emi=g * (hole * (.10 + 1.05 * ss(.84, .36, r) ** 1.5 * (.55 + .75 * ss(.3, .7, fbm(P, 34, 3, 6)))))[..., None])
    if mt == 'shear': return K.metal(c, base=.52, tint=(.98, .95, 1.), edge=.9, rough=.20, border=False)
    if mt == 'dollw': n = fbm(P, 40, 3, 3); return dict(col=K.rgb(.42, .27, .16) * (.6 + .7 * n)[..., None], rough=.45 + .2 * n, metal=z, h=.001 * n)
    if mt == 'welt': q = K.material(mt, c, ACC); q['col'] = q['col'] * K.rgb(.62, .20, .42); return q
    if mt == 'gold': return K.material(mt, c, ACC, border=False)
    if mt == 'glow': return K.material(mt, c, ACC, k=.80)
    return K.material(mt, c, ACC)

def finish(out, c, pid, parts, m):
    """가면의 눈, 입, 눈물과 가위 날의 빛 선"""
    name = np.array([p.name for p in parts]); sel = lambda *q: np.isin(pid, [i for i, x in enumerate(name) if x in q]); P = c['P']; x, y = P[..., 0], P[..., 1]; X = abs(x); g = ACC * (ACC / ACC.max()) ** .5; k = sel('maskL', 'maskR'); hp = sel('maskL')
    def put(f, col, emi=0., h=0., r=.3): f = np.where(k, clamp(f), 0); out['col'] = K.mix(out['col'], K.rgb(*col), f); out['rough'] = lerp(out['rough'], r, f); out['h'] += h * f; out['emi'] += g * (emi * f)[..., None]
    band = lambda lo, hi, e=.0012: ss(-e, e, y - lo) * ss(-e, e, hi - y)
    t = (X - .037) / .0225; ey = np.where(hp, band(.673 - .013 * t ** 2, .6865 - .017 * t ** 2), band(.6865 - .0065 * t - .0185 * clamp(1 - t ** 2), .6865 - .0065 * t)) * ss(1.04, .97, abs(t)); lid = np.where(hp, band(.668 - .013 * t ** 2, .6915 - .017 * t ** 2), band(.6815 - .0065 * t - .0185 * clamp(1 - t ** 2), .6905 - .0065 * t)) * ss(1.22, 1.12, abs(t))
    br = np.where(hp, band(.7085 + .013 * sin(clamp(X / .070) * pi), .7135 + .017 * sin(clamp(X / .070) * pi)) * ss(.012, .016, X) * ss(.070, .064, X), band(.7265 - .42 * X, .7330 - .42 * X) * ss(.010, .014, X) * ss(.066, .060, X)); put(br, (.050, .012, .055), 0, .0006); put(lid, (.060, .012, .050), 0, -.0008); put(ey, (.012, .004, .010), 0, -.0045, .6); q = np.hypot((X - .037) / .0170, (y - np.where(hp, .6790, .6780)) / .0085); put(ey * (.06 + .94 * np.exp(-1.6 * q ** 2)), (.30, .03, .08), 1.15)
    ml = np.where(hp, .598 + 11. * X ** 2 + .10 * X, .598 - 9. * X ** 2 - .06 * X); ht = np.where(hp, .0125, .0100) * np.sqrt(clamp(1 - (X / .051) ** 2)) + 1e-5; mo = band(ml - ht, ml + ht * .55) * (X < .051); lp = band(ml - ht - .0055, ml + ht * .55 + .0050) * ss(.057, .054, X); put(lp, (.30, .018, .070), 0, .0010, .16); put(mo, (.012, .003, .008), 0, -.0045, .7); put(mo * np.exp(-((y - ml + ht * .3) / (ht * .42)) ** 2) * ss(1.05, .5, X / .051), (.30, .03, .08), .85)
    dm = abs(X - .044) / .0070 + abs(y - .6440) / .0165; put(np.where(hp, ss(1.08, .95, dm), 0), (.33, .016, .060), 0, .0005, .2)      # 웃는 쪽 뺨의 붉은 마름모
    tr = np.where(~hp, ss(.0022, .0012, abs(X - .041 - .0015 * sin(y * 160))) * ss(.600, .606, y) * ss(.672, .664, y), 0); dr = np.where(~hp, ss(1.1, .9, np.hypot((X - .041) / .0052, (y - .600) / np.where(y > .600, .0120, .0055))), 0); put(np.maximum(tr, dr), (.4, .05, .12), 1.1, .0010, .1)
    e = np.where(k, np.exp(-clamp(abs(x - crack(y)) - gapw(y)) / .0032), 0); out['emi'] += g * (.55 * e * ss(.9, .3, c['u']))[..., None]                      # 틈 가장자리에 번지는 빛
    for i in range(4):                                                      # 가면에 새로 갈라지는 금
        x0, y0, dx, dy, L = ((.010, .742, .052, .014, .052), (-.004, .716, -.046, .030, .050), (.004, .652, .030, -.010, .024), (-.006, .575, -.034, -.006, .030))[i]; d = unit(np.array([dx, dy])); s = (x - x0) * d[0] + (y - y0) * d[1]; o = -(x - x0) * d[1] + (y - y0) * d[0] + .0032 * np.sign(sin(s * 330)) * abs(np.mod(s * 330 / pi, 1) - .5); w = .0016 * clamp(1 - s / L); put(np.where((s > 0) & (s < L), ss(w + .0008, w, abs(o)), 0), (.10, .01, .03), 1.2, -.002)
    k2 = sel('blade0', 'blade1'); f = np.where(k2, ss(.16, .10, abs(abs(c['q0']) - .30)) * ss(.05, .12, c['v']) * ss(.93, .82, c['v']), 0); out['col'] = K.mix(out['col'], K.rgb(.05, .01, .02), f); out['emi'] += g * (1.0 * f)[..., None]; out['h'] -= .0015 * f; out['metal'] *= 1 - f
