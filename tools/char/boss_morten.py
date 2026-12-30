"""모르텐 '역병 의사': 약 대신 병을 팔던 뒷골목 의사. 긴 부리 가죽 가면, 넓은 챙 모자, 까마귀 깃 어깨, 발목까지 오는 갈라진 외투, 등에 V 자로 진 독 유리통, 뱀이 감긴 향로 지팡이.
긴 외투는 bosskit 의 tailbones, drape 로 다리를 따라간다"""
import numpy as np
import bosskit as K
from bosskit import axes, bump, frame, lin, loft, loop, oval, ring, rod, rv, shell, taper, turn
from kit import *
spec, W, BONES = K.shape('lean', **{'hands/l-hand-fingers-length-incr': 1.1, 'hands/r-hand-fingers-length-incr': 1.1}); BONES = dict(UA=.345, FA=.345, TH=.465, SH=.460)
SIZE, SKINSIZE, HALF, WEBP = 1536, 64, ('orm',), 77
ACC = lin(0x9fd84a); TAILS = []; HAIR = (.02, .02, .02); IRIS = (.3, .6, .1); EMIT = {'outfit': 2., 'skin': 1}; LOOSE = ('float',); FAR = .22; PORTRAIT = (.665, 30, -.16, 17, .7)
S = {}; HO = np.array([0, -.012, .030])                                     # 머리 덩어리를 앞으로 내밀어 구부정해 보이게 한다
# 부리 가면: 뒤통수에서 부리 끝까지 (높이, 앞뒤, 반너비, 위 반높이, 아래 반높이)
BEAK = np.array([(.670, -.092, .004, .005, .005), (.671, -.084, .046, .052, .050), (.673, -.055, .076, .088, .086), (.674, -.005, .089, .102, .100), (.668, .045, .087, .094, .098), (.659, .085, .077, .078, .084), (.648, .122, .059, .060, .062), (.634, .165, .045, .049, .046), (.611, .215, .036, .039, .036), (.579, .268, .028, .031, .028), (.538, .318, .0205, .0235, .021), (.492, .358, .0125, .0150, .0130), (.452, .382, .0030, .0040, .0035)])

def face(b): return K.noface(b)
def under(b):
    """속층: 외투 소매와 바지, 긴 장갑. 외투와 어깨 덮개 밑은 뺀다"""
    s, g = K.thick(b, .013, relax=16, mat='under', fold=.013, k=.42), K.mitts(b, .0035, .30)
    k = K.cull(s[0], S['cover'], .10); s[1].F = k.F[:, ::-1].copy(); K.tally(S['P'] + s + g); return s + g

def beak(a, v, o=0.):
    """가면 곡면: a 0 정수리 쪽, π/2 왼쪽, v 0 뒤통수 → 1 부리 끝"""
    a, v, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(v, float), np.asarray(o, float)); q = spline(BEAK, v); e = spline(BEAK, clamp(v + .01)) - spline(BEAK, clamp(v - .01)); t = unit(e[..., :2]); s, c = sin(a), cos(a); n = 2.15; k = (abs(s) ** n + abs(c) ** n) ** (-1 / n)
    w = np.maximum(q[..., 2], .002) + o; h = np.maximum(np.where(c > 0, q[..., 3], q[..., 4]), .002) + o; y = c * k * h; return np.stack([s * k * w, q[..., 0] + t[..., 1] * y, q[..., 1] - t[..., 0] * y], -1) + HO

def build(b):
    K.tailbones(b, 4); M, B = b.M, b.B; TAILS.clear(); P, add, pair = K.bag(); rng = np.random.default_rng(11); S['b'] = b; I = np.eye(3); o_ = pi / 2
    T, D = K.hug(bvh(b.V, b.T), M['torso2']), M['mantle']; CH, HD, PV, HR, SP = {'chest': 1}, {'head': 1}, {'pelvis': 1}, {'wrR': 1}, {'chest': .5, 'spine': .5}; mid = lambda u: (2 * u - 1) ** 2
    # ───── 가면: 한 장으로 이은 가죽 부리, 둥근 유리 눈, 황동 부리 끝, 죔띠
    add(turn(sheet('mask', lambda u, v: beak(pi + u * 2 * pi, v), loop(25), np.r_[0, .02, .06, np.linspace(.12, .96, 23), 1], 'hide', HD, 'outfit', back=False, hem=(0, 0, 0, 0), dens=1.5)[0], np.array([0, .62, .05]) + HO))
    for s, nm in ((1, 'L'), (-1, 'R')): O, R = frame(beak, s * 1.20, .435, .003); add(K.porthole('eye' + nm, O, R, .0375, HD, lens='eye', nuts=6, n=22, deep=.022))
    add(turn(sheet('nib', lambda u, v: beak(pi + u * 2 * pi, lerp(.845, 1, v), .0032 - .003 * ss(.96, 1, v)), loop(13), np.r_[0, .03, np.linspace(.15, .9, 6), 1], 'brass', HD, 'outfit', back=False, hem=(0, 0, 0, 0))[0], np.array([0, .50, .32]) + HO))
    for i, (v, r) in enumerate(((.845, .0060), (.60, .0050))): a = np.linspace(0, 2 * pi, 18, endpoint=False); p = beak(a, v, .002); add(K.rim(f'nibrim{i}', p, beak(a, v, .03) - p, r, 'brass', HD, k=5))
    a = np.linspace(0, 2 * pi, 28, endpoint=False)
    for i, (v0, tilt) in enumerate(((.30, .05), (.52, .0))): vv = v0 + tilt * cos(a); p = beak(a, vv, .001); add(sweep(f'mstrap{i}', p, rbar(.021, .0065, .3, 1), 'strap', HD, 'outfit', up=beak(a, vv, .03) - p, closed=True))
    # ───── 모자: 넓고 처진 챙, 구겨진 높은 통
    hp, hr = .10, -.07; RH = np.array([[cos(hr), -sin(hr), 0], [sin(hr), cos(hr), 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, cos(hp), -sin(hp)], [0, sin(hp), cos(hp)]]); OH = np.array([0, .752, -.008]) + HO; H_ = lambda p: p @ RH.T + OH
    def brim(u, v, k=0.): a = u * 2 * pi; r = lerp(.080, .262 + .020 * sin(a * 2 + 1.1) + .011 * sin(a * 5), v); y = .004 - .050 * v ** 1.7 * abs(sin(a)) ** 1.5 + .012 * v * sin(a * 3 + .6) + .014 * v ** 2 * cos(a) + .006 * ss(.9, 1, v); return H_(np.stack([sin(a) * r, y, cos(a) * r * 1.03], -1))
    add(sheet('brim', brim, loop(37), np.r_[0, .12, .36, .62, .84, .96, 1], 'felt', HD, 'outfit', .007, back=True, hem=(0, 0, 0, 1), dens=1.1))
    cp = np.array([[0, -.020, 0], [0, .010, 0], [0, .055, -.004], [0, .105, -.014], [0, .148, -.032], [0, .166, -.042], [0, .168, -.043]]); cr = lambda v: np.interp(v, [0, .16, .33, .55, .78, .90, .965, 1], [.093, .091, .086, .080, .076, .066, .038, .001])
    def crown(u, v, o=0.): a = u * 2 * pi; c = spline(cp, v); r = cr(v) * (1 + (.05 * sin(a * 2 + 4 * v) + .035 * sin(a * 3 + 9 * v)) * ss(.30, .8, v)) - .012 * np.exp(-((v - .72) / .16) ** 2) * abs(cos(a)) ** 3 + o; return H_(c + np.stack([sin(a) * r, 0 * r, cos(a) * r], -1))
    add(turn(sheet('crown', crown, loop(25), np.r_[np.linspace(0, .86, 10), .92, .965, 1], 'felt', HD, 'outfit', back=False, hem=(0, 0, 0, 0), dens=1.1)[0], OH + [0, .06, 0]))
    a = np.linspace(0, 2 * pi, 26, endpoint=False); f = lambda o: crown(a / (2 * pi), .27 + 0 * a, o); add(sweep('hatband', f(.0005), rbar(.034, .0085, .3, 1), 'strap', HD, 'outfit', up=f(.03) - f(0), closed=True))
    hs = lambda a, y, o: crown(a / (2 * pi), y, o); add([jar(f'hatvial{i}', *frame(hs, a_, .19, .017), .0125, .060, HD, 8) for i, a_ in enumerate((-1.02, -.70))]); O, R = frame(hs, .30, .27, .008); add(clasp('hatbuckle', O, R, .021, .025, .0052, HD))
    O, R = frame(hs, 1.35, .27, .010); q = []
    for tl, L_, sp_ in ((.50, 1.0, 0.), (.18, .82, .14)): d = unit(R[:, 1] * tl + np.array([.35 + sp_, 0, -.85])); x = unit(np.cross(d, R[:, 2])); q.append((O - d * .012, np.stack([x, -d, np.cross(x, -d)], 1), L_))
    add(K.scatter('plume', feather(.30, .062), q, HD)); add(K.studs('plumepin', np.array([O]), R[:, 2][None], .017, 'gold', HD, 'rivet')[0])
    # ───── 외투 몸통, 조끼, 허리띠
    CT = oval([(-.12, .172, .172, .138, .128), (0, .155, .155, .130, .122), (.08, .146, .146, .126, .116), (.16, .154, .154, .130, .134), (.24, .176, .176, .137, .166), (.32, .196, .196, .137, .186), (.40, .196, .196, .124, .184), (.47, .150, .150, .108, .160)], 2.2, c=T.c, body=T, pad=.016)
    coat = sheet('coat', lambda u, v: CT(lerp(.36, 2 * pi - .36, u), lerp(.02, .43, v), .006), loop(37), loop(10), 'coat', 'spine3', 'outfit', .005, back=False, hem=(1, 1, 0, 0)); add(coat)
    vest = panel('vest', CT, -.52, .52, lambda u: -.075 + .055 * mid(u), .43, -.004, .006, .005, 12, 9, 'vest', 'spine3', 'outfit', dens=1.1); add(vest)
    pair(sheet('lapel', lambda u, v: (lambda y: CT(lerp(.34, lerp(.62, .98, ss(0, .75, v)) - .30 * ss(.80, 1, v), u), y - .02 * u * (v < .5), .013 + .010 * sin(pi * u)))(lerp(.12, .425, v)), loop(5), loop(8), 'lapel', 'spine3', 'outfit', .005, back=True))
    pt = np.array([.34, .275, .21, .145, .08]); add(K.studs('button', CT(0 * pt - .10, pt, .010), CT(0 * pt - .10, pt, .03) - CT(0 * pt - .10, pt, .010), .0095, 'brass', 'spine3'))
    a = np.linspace(0, 2 * pi, 34, endpoint=False); yb = lambda a: .034 - .012 * cos(a); p = CT(a, yb(a), .022); add(sweep('belt', p, rbar(.054, .010, .3, 1), 'strap', PV, 'outfit', up=CT(a, yb(a), .05) - p, closed=True)); O, R = frame(CT, 0., .022, .032); add(clasp('buckle', O, R, .036, .038, .0085, PV))
    # ───── 가슴 띠: 오른 어깨 → 왼 허리. 빛나는 약병 다섯, 주사기 둘
    q = loop(40)[:-1] * 2 * pi; by = lambda a: .225 - .155 * sin(a + .20); p = CT(q, clamp(by(q), .05, .40), .016); add(sweep('bando', p, rbar(.046, .008, .3, 1), 'strap', 'spine3', 'outfit', up=CT(q, clamp(by(q), .05, .40), .05) - p, closed=True))
    for i, a_ in enumerate((-.48, -.20, .08, .36, .64)):
        O, R = frame(CT, a_, by(a_), .040); t_ = unit(CT(np.array(a_ + .05), np.array(by(a_ + .05)), np.array(.04)) - CT(np.array(a_ - .05), np.array(by(a_ - .05)), np.array(.04))); X = np.stack([t_, np.cross(R[:, 2], t_), R[:, 2]], 1); add(jar(f'vial{i}', O - X[:, 1] * .046, X, .0165, .092, {'chest': .6, 'spine': .4}, 10))
    pair(K.bricks('pouch', [(*frame(CT, a_, yb(a_) - .012, .030), (.058, .070, .036)) for a_ in (1.05, 1.62)], 'leather', PV, dens=1.2))
    for i, a_ in enumerate((-.70, -.92)): O, R = frame(CT, a_, .060, .046); add(syringe(f'syr{i}', O + R[:, 1] * .070, np.stack([R[:, 0], -R[:, 1], -R[:, 2]], 1), .0165, .115, {'pelvis': .6, 'spine': .4}))
    O, R = frame(CT, 0., .355, .020); add(revolve('hplate', [(.058, -.014), (.062, 0), (.058, .006), (.047, .006), (.0004, .005)], O, rv(R), 'gold', CH, 'outfit', 22, dens=1.2), K.heart('heart', O + R[:, 2] * .005, R, .041, CH, 'gold'))
    # ───── 어깨: 가죽 덮개 위에 까마귀 깃 세 줄
    def cape(u, v, o=0.):
        a = lerp(.34, 2 * pi - .34, u); sd = abs(sin(a)); t = lerp(.27, 1.02 + .20 * sd ** 1.4 - .10 * (cos(a) > 0) * cos(a), v); f_ = .004 * sin(a * 11 + 2 * sin(a * 3)) * ss(.2, .9, v); return D(a, t, .030 + .014 * sin(pi * v) + .016 * v + .036 * sd ** 6 * sin(pi * clamp(v * 1.15)) + f_ + o)
    cp_ = sheet('cape', cape, loop(41), np.r_[0, .1, .28, .48, .68, .86, 1], 'coat', 'body7', 'outfit', .005, back=True, hem=(1, 1, 0, 1)); add(cp_); S['cover'] = [coat[0], cp_[0], vest]
    for r_, (v0, n_, L, w_) in enumerate(((.86, 25, .185, .046), (.60, 21, .155, .042), (.34, 17, .125, .036))):
        it = []
        for i in range(n_):
            u = (i + .5 + rng.uniform(-.22, .22)) / n_; O = cape(np.array(u), np.array(v0), np.array(.008)); d = unit(cape(np.array(u), np.array(v0 + .06), np.array(.004)) - O); n = unit(cape(np.array(u), np.array(v0), np.array(.03)) - O); d = unit(d + n * rng.uniform(.10, .42) + np.array([rng.normal() * .16, -.15, rng.normal() * .16])); x = unit(np.cross(d, n)); k = rng.uniform(.85, 1.2); it.append((O, np.stack([x, -d, np.cross(x, -d)], 1), k)) if not (abs((O + d * L * k)[0]) < .100 and O[2] > 0) else None
        add(K.scatter(f'feather{r_}', feather(L, w_), it, 'body7'))
    add(sheet('collar', lambda u, v: (lambda a: np.stack([sin(a) * lerp(.082, .112, v), lerp(.440, .575 - .030 * cos(a), v), .002 + cos(a) * lerp(.088, .122, v)], -1))(lerp(.62, 2 * pi - .62, u)), loop(25), loop(6), 'coat', {'chest': .7, 'neck': .3}, 'outfit', .007, back=True))
    for i, (y, r, s_) in enumerate(((.470, .082, 1.), (.505, .076, 2.6), (.545, .073, 4.1), (.585, .072, .3))): a = np.linspace(0, 2 * pi, 18, endpoint=False); p = np.stack([sin(a) * r, y + .008 * sin(a + s_), .012 + .012 * i + cos(a) * r * 1.02], -1); add(sweep(f'wrap{i}', p, [(-.026, -.006), (-.018, .010), (.018, .010), (.026, -.006)], 'wrap', {'neck': .6 if i < 3 else .3, ('chest' if i < 2 else 'head'): .4 if i < 3 else .7}, 'outfit', up=p - [0, y, .012 + .012 * i], closed=True))
    # ───── 등: V 자로 벌어진 유리통 둘, 쇠틀, 눈금, 가면으로 가는 관
    for s, nm in ((1, 'L'), (-1, 'R')):
        ax = unit(np.array([s * .255, 1, -.10])); O = np.array([s * .072, .005, -.198]); R = axes(ax, up=(0, 0, -1)); L = .47; add(jar('tank' + nm, O, R, .068, L, CH, 20, big=True))
        top = O + ax * (L + .055); e, _ = frame(beak, s * 2.0, .50, .0); add(K.hose('hose' + nm, [top, top + [s * .012, .055, .010], top + [s * .010, .080, .085], [s * .165, .560, .080], e + [s * .050, -.020, -.015], e], .0165, K.mixw(b, CH, HD, lambda v: ss(.35, .85, v)), m=16, up=(1, 0, .3)))
    add(panel('rack', CT, pi - .80, pi + .80, .055, .37, .012, .012, .006, 8, 6, 'leather', CH, 'outfit', gap=.02)); x = np.linspace(-1, 1, 7)
    for i, (y, w_) in enumerate(((.10, .115), (.36, .185))): p = np.stack([x * w_, 0 * x + y, -.185 - .045 * (y > .2) + .020 * x ** 2], -1); add(sweep(f'yoke{i}', p, rbar(.030, .012, .3, 1), 'rust', CH, 'outfit', up=np.repeat([[0, 0, -1.]], 7, 0)))
    O = np.array([0, .335, -.205]); R = np.stack([[-1, 0, 0], [0, 1, 0], [0, 0, -1.]], 1); add(K.porthole('gauge', O, R, .036, CH, lens='dial', nuts=6, n=20, deep=.03), K.hose('pump', [[0, .30, -.205], [0, .22, -.250], [0, .12, -.235], [0, .03, -.190]], .020, CH, m=9, up=(1, 0, 0)))
    # ───── 외투 자락 넷: 앞 둘, 뒤 둘. 찢긴 밑단, 앞 가장자리는 젖혀져 안감이 보인다
    def skirt(u, v, a0, a1, y1, seed, fl, k, edge):
        a = lerp(a0, a1, u); rag = .055 * noise(np.stack([u * 9 + seed, 0 * u, 0 * u], -1), 1.) + .050 * abs(np.mod(u * 4.3 + seed, 1) - .5) * 2; y = lerp(.040, y1, v) + rag * ss(.82, 1, v) * (1 + .6 * (np.mod(seed, 2) > 1)); d = .040 - lerp(.040, y1, v)
        r = CT.rad(a, np.maximum(y, -.06)) + .010 + .012 * ss(0, .1, d) + fl * d ** 1.15; fd = d ** .85 * (.034 * sin(u * k * 2 * pi + seed) + .014 * sin(u * k * 2.3 * 2 * pi + 2 * seed)) * ss(.02, .25, d); r = r + fd + edge * .16 * d ** 1.2 * ss(.24, 0, u) ** 1.5; aa = a + edge * .16 * d * ss(.28, 0, u); cz = T.c(np.maximum(y, -.06))[1]; return np.stack([sin(aa) * r, y, cz + cos(aa) * r * (1 - .06 * d)], -1)
    vs = np.r_[0, .03, np.linspace(.10, .92, 10), .97, 1]; sh = lambda lo, hi: (lambda V: lerp(lo, hi, ss(-.16, .10, V[:, 2])))
    for nm, S_, args, lo, hi, nu in (('t0', 'L', (pi - .03, 1.62, -.90, 1.3, .20, 2.2, 0), .30, .62, 17), ('t1', 'R', (pi + .03, 2 * pi - 1.62, -.93, 2.4, .20, 2.2, 0), .30, .62, 17), ('t2', 'L', (.34, 1.74, -.92, .7, .19, 1.7, 1), .60, .92, 15), ('t3', 'R', (2 * pi - .34, 2 * pi - 1.74, -.89, 3.5, .19, 1.7, 1), .60, .92, 15)):
        sg = 1 if S_ == 'L' else -1; f = lambda u, v, A=args: skirt(u, v, A[0], A[1], A[2], A[3], A[4], A[5], A[6] * sg); m = f(np.array([.5, .5]), np.array([0, 1.])); TAILS.append((nm, 'pelvis', m[0], np.array([m[1][0], args[2], m[1][2]]))); q = sheet('float_' + nm, f, loop(nu), vs, 'coat', None, 'outfit', .006, back=True, dens=.85, hem=(1, 1, 0, 1))
        add(face_out(q)); K.drape(b, q, TAILS[-1], S_, sh(lo, hi))
    # ───── 소매: 넓게 접은 소맷부리, 팔꿈치 가죽, 왼손의 황동 손톱
    F = M['farm']; LA = {'elL': 1}
    cuff = lambda u, v: F(u * 2 * pi, lerp(-.315, -.165, v), .016 + .038 * ss(.8, .0, v) + .004 * sin(u * 6 * pi) * (1 - v))
    pair([turn(x, B['elL'].p + B['elL'].R @ [0, -.25, 0]) if not x.name.endswith('_in') else x for x in face_out(sheet('cuff', cuff, loop(21), np.r_[0, .06, .35, .7, 1], 'coat', LA, 'outfit', .008, back=True, hem=(0, 0, 1, 0)), B['elL'].p + B['elL'].R @ [0, -.25, 0])])
    a = np.arange(4) / 4 + .07; p = cuff(a, 0 * a + .62); pair(K.studs('cuffb', p, p - (B['elL'].p + B['elL'].R @ np.array([0, -.22, 0])), .0095, 'brass', LA))
    for i in range(5):
        J, J0 = B[f'f{i}cL'], B[f'f{i}bL']; L = np.linalg.norm(J.p - J0.p) * .8; dn, fr = -J.R[:, 1], J.R[:, 0]; at = lambda s, k: J.p + dn * s + fr * k; add(K.horn(f'claw{i}', [at(L * .15, 0), at(L * .7, 0), at(L * 1.3, -.004), at(L * 2.1, -.016)], .0125, 'steelb', {f'f{i}cL': 1}, 6, 5, up=J.R[:, 2], pw=.6))
    # ───── 장화
    SK = M['shin']; BW = {'knL': 1}; band = lambda nm, f, y, o, r, w, mat, n=16: (lambda a, p: sweep(nm, p, r, mat, w, 'outfit', up=f(a, 0 * a + y, o + .03) - p, closed=True, dens=.8))(np.linspace(0, 2 * pi, n, endpoint=False), f(np.linspace(0, 2 * pi, n, endpoint=False), np.zeros(n) + y, o))
    pair(face_out(sheet('shaft', lambda u, v: SK(u * 2 * pi + pi, lerp(-.440, -.085, v), lerp(.012, .026, v) + .006 * sin(v * 17 + 1.5 * sin(u * 2 * pi)) * (1 - v) + .014 * ss(.80, .88, v) - .022 * ss(.97, 1, v)), loop(17), np.r_[np.linspace(0, .8, 7), .88, .96, 1], 'boot', 'body', 'outfit', back=False), B['knL'].p + [.02, -.2, 0])); pair([band(f'bstrap{i}', SK, y, .022 + .004 * i, [(-.013, 0), (-.010, .008), (.010, .008), (.013, 0)], BW, 'strap') for i, y in enumerate((-.365, -.285, -.205))]); pair(K.bricks('bbuckle', [(*frame(SK, 1.1, y, .029 + .004 * i), (.026, .032, .008)) for i, y in enumerate((-.365, -.285, -.205))], 'brass', BW)); pair(K.boots(b, 1.12, 1.16, .042, cap='iron'))
    # ───── 지팡이: 뱀이 감아 올라가 갈고리가 되고, 그 안에 독 향로가 물려 있다
    O, R, r = K.grip(b, 'R', .10); at = lambda s, z=0., x=0.: O + R @ np.array([x, s, z]); add(K.haft('staff', O, R, -.20, .64, lambda v: .0150 + .004 * v + .0016 * sin(v * 23), HR, 'wood', n=9, bands=(-.18, .34, .62), band='brass', wrap='strap'))
    cc = .845; rc = .172; th = np.linspace(-pi / 2 - .1, -pi / 2 + 4.9, 15); cr_ = np.linspace(rc, rc * .80, 15); hook = [at(.56), at(.62, -.004)] + [at(cc + rs * sin(t_), rs * cos(t_)) for t_, rs in zip(th, cr_)]
    add(loft('crook', hook, lambda v: .021 - .006 * v, 'brass', HR, 'outfit', 9, 30, up=R[:, 0], dens=1.1)); add(serpent(at, R, hook, HR))
    X = np.stack([R[:, 2], R[:, 1], -R[:, 0]], 1); C = at(cc); turned = lambda nm, prof, mat, d=1.2: revolve(nm, prof, C, X, mat, HR, 'outfit', 18, dens=d)     # 향로: 황동 그릇, 독이 끓는 유리 허리, 숨구멍 뚫린 뚜껑
    add(turned('censer', [(.0004, -.158), (.012, -.150), (.018, -.136), (.032, -.128), (.066, -.106), (.092, -.074), (.101, -.046), (.093, -.040)], 'brass'), turned('censerg', [(.088, -.044), (.097, -.018), (.099, .012), (.094, .040), (.084, .062)], 'vapor', 1.5), turned('censerl', [(.088, .058), (.100, .062), (.099, .070), (.088, .078), (.070, .098), (.044, .112), (.026, .120), (.018, .132), (.024, .142), (.010, .154), (.0004, .156)], 'brass'))
    for i, x in enumerate(np.arange(6) / 6 * 2 * pi): d = sin(x) * X[:, 0] + cos(x) * X[:, 2]; add(sweep(f'censerb{i}', C + np.outer([-.048, -.018, .014, .040, .064], X[:, 1]) + d * np.array([.099, .102, .104, .099, .092])[:, None], rod(.0072, 5), 'brass', HR, 'outfit', up=np.repeat(d[None], 5, 0), dens=.8))
    for i, s in enumerate((1, -1)): n = X[:, 2] * s; e = C - X[:, 1] * .092; add(loft(f'nozzle{i}', [e + n * .060, e + n * .105, e + n * .140], lambda v: .015 + .014 * v ** 2, 'brass', HR, 'outfit', 9, 4, up=R[:, 1]), K.disc(f'nozg{i}', e + n * .138, np.stack([X[:, 0] * s, X[:, 1], n], 1), .027, .003, 'vapor', HR, 10))
    S['P'] = P; return K.one(P)

# ───────────────────────── 이 빌런의 부품 ─────────────────────────
def clasp(name, O, R, w, h, r, W):
    """띠 버클: 네모난 굵은 테와 가운데 핀. 테 안으로 띠가 보인다"""
    a = np.arange(16) * pi / 8 + pi / 16; k = (abs(cos(a)) ** 5 + abs(sin(a)) ** 5) ** (-1 / 5); p = O + np.outer(cos(a) * k * w, R[:, 0]) + np.outer(sin(a) * k * h, R[:, 1]) + R[:, 2] * r * .5
    return [K.rim(name, p, R[:, 2] + 0 * p, r, 'brass', W, k=6), K.horn(name + 'pin', [O + R[:, 2] * r * .8 - R[:, 0] * w, O + R[:, 2] * r * 1.5, O + R[:, 2] * r * 1.3 + R[:, 0] * w * 1.15], r * .8, 'brass', W, 6, 4, up=R[:, 2], pw=.3)]
def face_out(q, c=None):
    """천 묶음(겉, 안, 단)의 겉이 바깥을 보게 한다. c 는 안쪽 기준점, 없으면 세로축"""
    m = q[0]
    if np.sum((m.V - np.where([1, 0, 1], 0 if c is None else c, m.V)) * m.N) >= 0: return q
    if len(q) == 1: q[0].N = -q[0].N; q[0].F = q[0].F[:, ::-1]; return q
    a, i = q[0], q[1]; a.V, i.V = i.V.copy(), a.V.copy(); a.N, i.N = i.N.copy(), a.N.copy(); a.F, i.F = a.F[:, ::-1].copy(), i.F[:, ::-1].copy(); return q
def jar(name, O, R, r, h, W, n=12, big=False):
    """독 유리통. 큰 것은 황동 뚜껑, 세로 쇠살, 밸브까지"""
    U = R[:, 1]; k = .10 if big else .16; L = [revolve(name + 'g', [(r * .93, h * k * .6), (r * .95, h * .3), (r * .95, h * .7), (r * .93, h * (1 - k * .6))], O, R, 'poison', W, 'outfit', n, dens=1.3)]
    if not big: return L + [revolve(name + 'a', [(.0004, 0), (r * .8, .001), (r * 1.08, h * .03), (r * 1.08, h * k), (r * .9, h * (k + .01))], O, R, 'brass', W, 'outfit', n), revolve(name + 'b', [(r * .9, h * (1 - k)), (r * 1.08, h * (1 - k)), (r * 1.08, h * .97), (r * .6, h), (r * .45, h * 1.02), (r * .45, h * 1.12), (.0004, h * 1.13)], O, R, 'brass', W, 'outfit', n)]
    L += [revolve(name + 'a', [(.0004, -.030), (r * .35, -.030), (r * .42, -.012), (r * .95, .0), (r * 1.14, .010), (r * 1.14, h * k), (r * .92, h * k + .003)], O, R, 'brass', W, 'outfit', n), revolve(name + 'b', [(r * .92, h * (1 - k) - .003), (r * 1.14, h * (1 - k)), (r * 1.14, h - .010), (r * .90, h + .012), (r * .45, h + .026), (r * .30, h + .030), (r * .30, h + .056), (.0004, h + .058)], O, R, 'brass', W, 'outfit', n), revolve(name + 'm', [(r * .96, h * .5 - .012), (r * 1.08, h * .5 - .010), (r * 1.08, h * .5 + .010), (r * .96, h * .5 + .012)], O, R, 'brass', W, 'outfit', n)]
    for i in range(5): a = i / 5 * 2 * pi + .3; d = sin(a) * R[:, 0] + cos(a) * R[:, 2]; L.append(sweep(f'{name}r{i}', O + d * r * 1.06 + np.outer([h * k * .8, h * .5, h * (1 - k * .8)], U), rod(.0062, 5), 'iron', W, 'outfit', up=np.repeat(d[None], 3, 0), dens=.7))
    return L
def syringe(name, O, R, r, h, W):
    """큰 주사기: 유리 몸통, 쇠 손잡이, 아래로 뻗은 바늘. R 의 둘째 축이 바늘 쪽"""
    return [revolve(name + 'g', [(r * .92, .006), (r * .95, h * .5), (r * .92, h - .004)], O, R, 'poison', W, 'outfit', 9, dens=1.3), revolve(name + 't', [(.0004, h + .062), (.0030, h + .058), (.0036, h + .020), (r * .5, h + .016), (r * 1.05, h + .004), (r * 1.05, h - .008), (r * .9, h - .010)][::-1], O, R, 'steelb', W, 'outfit', 9), revolve(name + 'p', [(r * .9, .010), (r * 1.75, .008), (r * 1.75, -.002), (r * .35, -.004), (r * .35, -.040), (r * 1.2, -.042), (r * 1.2, -.052), (.0004, -.053)], O, R, 'steelb', W, 'outfit', 9)]
def feather(L, w):
    """까마귀 깃 한 장(뿌리가 원점, 끝이 -y). 겉과 안"""
    f = lambda u, v: np.stack([(u - .5) * w * (.35 + .65 * ss(0, .25, v)) * np.sqrt(clamp(1 - v ** 2.6)) * 2 * .62 + .0006 * (u - .5), -v * L, .012 * sin(v * 2.6) - .030 * v ** 2 - .014 * abs(2 * u - 1) ** 1.5 * (1 - v)], -1); g = sheet('fe', f, np.array([0, .5, 1]), np.array([0, .3, .62, .86, 1]), 'feather', 'body7', 'outfit', .003, back=True, hem=(0, 0, 0, 0), dens=.9)[:2]
    q = Part('fe', np.concatenate([x.V for x in g]), np.concatenate([g[0].F, g[1].F + len(g[0].V)]), np.concatenate([g[0].uv, g[1].uv * [-1, 1] + [w * 1.3, 0]]), 'feather', 'body7', 'outfit', .9, None, {k: np.concatenate([x.A[k] for x in g]) for k in g[0].A}, np.concatenate([x.N for x in g])); return q
def serpent(at, R, hook, W):
    """지팡이를 감아 올라가 갈고리 끝에서 고개를 드는 뱀"""
    t = np.linspace(0, 1, 26); a = t * 2 * pi * 2.6; r = .0265; p = np.array([at(lerp(.10, .62, x), r * cos(y), r * sin(y)) for x, y in zip(t, a)]); c = np.array([at(lerp(.10, .62, x)) for x in t]); return [taper('snake', p, p - c, rod(.0135, 7), np.interp(t, [0, .2, .8, 1], [.15, .8, 1, .95]), 'scale', W, 'outfit', 1.1)]

MATS = K.MATS + ('hide', 'felt', 'coat', 'under', 'vest', 'lapel', 'feather', 'wrap', 'poison', 'eye', 'vapor', 'wood', 'scale')
LINING = K.rgb(.105, .120, .030)
def black(c, tint=(.030, .026, .023), dust=True, **k):
    """오래 입은 검은 가죽: 모서리와 접힌 줄이 갈색으로 닳고 밑단에는 진흙이 말라붙었다"""
    P, d = c['P'], c['d']; q = K.tanned(c, tint, .46, stitch=True); n = fbm(P, 16, 4, 31); cr = ss(.80, .97, 1 - abs(fbm(P * [1, 1.4, 1], 12, 4, 33) * 2 - 1)); e = ss(.022, .002, d + (n - .5) * .03); q['col'] = K.mix(q['col'], K.rgb(.155, .092, .048), .62 * e + .16 * cr * ss(.4, .7, n)); q['h'] = .55 * q['h'] + .0016 * (n - .5); q['rough'] = clamp(q['rough'] - .10 * e, .28, 1)
    if (c['H'] > .5).any():                                                  # 긴 자락마다 덧댄 조각 셋과 어긋난 시침질
        for i, (x0, y0, w, h, t) in enumerate(((.30, .30, .058, .075, .10), (.68, .55, .070, .052, -.16), (.40, .78, .050, .066, .22))):
            x, y = (c['u'] - x0) * c['L'], c['sv'] - y0 * c['H']; x, y = x * cos(t) + y * sin(t), y * cos(t) - x * sin(t); r = np.maximum(abs(x) - w, abs(y) - h); k = (c['H'] > .5) * (c['inn'] < .5) * (c['L'] > .20); a = ss(.003, -.001, r) * k; s = np.where(abs(x) / w > abs(y) / h, y, x); st = ss(.0042, .0026, abs(np.mod(s / .024, 1) - .5) * .024) * ss(.0115, .0090, abs(r)) * k; q['col'] = K.mix(q['col'], (K.rgb(.105, .070, .038), K.rgb(.060, .064, .034), K.rgb(.085, .050, .034))[i] * (.55 + .9 * n)[..., None], a * .85); q['col'] = K.mix(q['col'], K.rgb(.012, .010, .008), np.exp(-(r / .0028) ** 2) * k * .8); q['col'] = K.mix(q['col'], K.rgb(.44, .36, .23), st * .85); q['h'] = q['h'] + .0024 * a + .0018 * st
    if dust: k_ = ss(-.62, -.95, P[..., 1] + (n - .5) * .35); q['col'] = K.mix(q['col'], K.rgb(.115, .098, .062) * (.6 + .8 * n)[..., None], .75 * k_); q['rough'] = lerp(q['rough'], .95, k_ * .8)
    return q
def bubbles(x, y, cell, seed):
    """유리통 안의 기포: 테가 밝은 동그라미"""
    out = np.zeros(np.shape(x)); i0, j0 = np.floor(x / cell), np.floor(y / cell); h = lambda i, j, k: np.mod(sin(i * 127.1 + j * 311.7 + k * 74.7 + seed * 53.3) * 43758.5453, 1)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1): i, j = i0 + di, j0 + dj; D = np.hypot(x - (i + .2 + .6 * h(i, j, 1)) * cell, y - (j + .2 + .6 * h(i, j, 2)) * cell) / (cell * (.10 + .30 * h(i, j, 3) ** 2)); out = np.maximum(out, (np.exp(-((D - .85) / .22) ** 2) + .25 * (D < .85)) * (h(i, j, 4) < .7))
    return out
def material(mt, c, m):
    P, z = c['P'], 0 * c['d']; v = c['v']; g = ACC * (ACC / ACC.max()) ** .5
    if mt in ('poison', 'vapor', 'eye'):
        n = fbm(P, 22, 4, 5); f = fbm(P * [1, .5, 1] + .25 * n[..., None], 13, 3, 8)
        if mt == 'eye': r = np.hypot(c['px'], c['py']); k = .10 + .95 * np.exp(-((r - .0) / .52) ** 2) + .30 * np.exp(-((r - .78) / .10) ** 2) + .15 * (n - .5); return dict(col=g * .10 + 0 * P, rough=z + .06, metal=z, h=z, emi=(g + .10 * np.exp(-(r / .25) ** 2)[..., None]) * (1.25 * k)[..., None])
        if mt == 'vapor': return dict(col=g * .2 + 0 * P, rough=z + .2, metal=z, h=z, emi=ACC * (ACC / ACC.max()) ** .7 * (.42 + 1.1 * ss(.35, .7, n))[..., None])
        big = c['H'] > .2; cell = np.where(big, .034, .013); b_ = bubbles(c['su'], c['sv'], .034, 3) * big + bubbles(c['su'], c['sv'], .012, 4) * ~big; lv = .80 + .02 * sin(c['u'] * 2 * pi * 2); liq = ss(lv + .012, lv - .004, v); men = np.exp(-((v - lv) / .016) ** 2); k = (.035 + .74 * ss(.44, .74, f) * (1.15 - .95 * v) + .20 * np.exp(-(v / .25) ** 2) + .50 * b_) * liq + .50 * men + .02 * (1 - liq)
        x = (np.mod(c['u'] * 2 + .25, 1) - .5) * c['L'] / 2; y = c['sv'] - .43 * c['H'] + .030 * sin(x * 40); org = np.where(big, ss(1.1, .85, np.hypot(x / .036, y / .062) + .5 * (n - .5)), 0); org = np.maximum(org, np.where(big, ss(.007, .004, abs(x - .010 * sin(y * 60))) * (y > 0) * (y < .15), 0)); k = k * (1 - .88 * org); return dict(col=K.mix(K.rgb(.020, .030, .016) + 0 * P, g * .16, liq), rough=z + .07, metal=z, h=z, emi=ACC * (ACC / ACC.max()) ** .8 * (1.15 * k)[..., None])
    if mt == 'hide':                                                        # 누렇게 바랜 두꺼운 가죽. 위와 옆의 솔기는 finish 에서
        q = K.tanned({**c, 'd': z + .05}, (.235, .135, .062), .50, stitch=False); n = fbm(P, 20, 4, 6); q['col'] = K.mix(q['col'], K.rgb(.40, .275, .150), .55 * ss(.50, .78, n)); q['col'] = K.mix(q['col'], K.rgb(.050, .032, .018), .55 * ss(.62, .80, fbm(P, 11, 4, 19))); return q
    if mt == 'felt': q = K.cloth(c, (.024, .022, .024), .92, amp=.6, wear=1.6); n = fbm(P, 13, 3, 6); q['col'] = K.mix(q['col'], K.rgb(.095, .078, .055), .5 * ss(.55, .8, n)); return q
    if mt in ('coat', 'lapel'):
        q = black(c); inn = (c['inn'] > .5) | (mt == 'lapel')
        if inn.any(): s = K.cloth(c, LINING, .80, amp=.8); [q.__setitem__(k, np.where(inn[..., None] if q[k].ndim == 2 else inn, s[k], q[k])) for k in q]
        return q
    if mt == 'under':
        arm = (abs(P[..., 0]) > .19) & (P[..., 1] > -.02) | (abs(P[..., 0]) > .30); q, s = black(c), K.cloth(c, (.062, .058, .044), .9); K.tailor(q, c, S['b'], (.050, .036, .026)); K.tailor(s, c, S['b'], (.062, .058, .044)); X = abs(P[..., 0]); [q.__setitem__(k, np.where(arm[..., None] if q[k].ndim == 2 else arm, q[k], s[k])) for k in q]; return q
    if mt == 'vest': q = K.cloth(c, (.135, .120, .055), .75, amp=.5); s = np.mod(c['su'] / .026, 1); k = ss(.10, .04, abs(s - .5)); q['col'] = K.mix(q['col'], K.rgb(.045, .050, .022), k * .8); return q
    if mt == 'feather':
        x = abs(c['u'] - .5) * 2; rib = np.exp(-(x / .10) ** 2); b_ = .5 + .5 * sin((c['sv'] - x * .012) / .0060 * 2 * pi); n = fbm(P, 30, 3, 4); col = K.rgb(.016, .018, .022) * (.6 + .9 * n)[..., None]; col = K.mix(col, K.rgb(.055, .070, .075), .35 * b_ * ss(.2, .7, n) + .55 * rib); return dict(col=col, rough=.42 + .2 * n, metal=z, h=.0020 * rib + .0012 * b_)
    if mt == 'wrap': return K.cloth({**c, 'd': z + .05}, (.24, .205, .135), .92, hem=False)
    if mt == 'wood': n = fbm(P * [1, .25, 1], 60, 4, 3); return dict(col=K.rgb(.055, .034, .020) * (.4 + 1.3 * n)[..., None], rough=.55 + .2 * n, metal=z, h=.003 * n)
    if mt == 'scale': a, b_ = c['u'] * 9, c['sv'] / .014; w = abs(np.mod(a + b_ / 2, 1) - .5) + abs(np.mod(a - b_ / 2, 1) - .5); n = fbm(P, 30, 3, 3); return dict(col=K.mix(K.rgb(.020, .032, .016) + 0 * P, K.rgb(.12, .19, .055), ss(.25, .75, w) * (.4 + .7 * n)), rough=.36 + .2 * n, metal=.25 + z, h=.0025 * w)
    if mt == 'brass': return K.material(mt, c, ACC, base=.40, verd=.75, edge=.85)
    if mt == 'glove': return K.material(mt, c, ACC, tint=(.040, .026, .018))
    if mt == 'strap': return K.material(mt, c, ACC, tint=(.115, .060, .030))
    return K.material(mt, c, ACC)

def finish(out, c, pid, parts, m):
    """부리의 솔기와 숨구멍, 눈빛이 챙 밑과 가면에 비치는 빛"""
    name = np.array([p.name for p in parts]); sel = lambda *q: np.isin(pid, [i for i, x in enumerate(name) if x in q]); u, v, P = c['u'], c['v'], c['P']; g = ACC * (ACC / ACC.max()) ** .5
    k = sel('mask'); a = np.mod(u * 2 * pi + pi, 2 * pi); s = c['sv']
    for a0, w in ((0, 1.), (1.72, 1.), (2 * pi - 1.72, 1.)): x = abs(np.mod(a - a0 + pi, 2 * pi) - pi) * np.maximum(.012, np.interp(v, np.linspace(0, 1, len(BEAK)), BEAK[:, 3])); st = ss(.3, .42, np.mod(s / .017, 1)) * ss(1., .88, np.mod(s / .017, 1)); gr = np.where(k, np.exp(-(x / .0016) ** 2), 0); th = np.where(k, ss(.0085, .0070, x) * ss(.0028, .0042, x) * st, 0); out['h'] -= .003 * gr; out['h'] += .0022 * th; out['col'] = K.mix(K.mix(out['col'], K.rgb(.025, .016, .010), gr * .9), K.rgb(.52, .42, .26), th * .85)
    for a0 in (1.45, 2 * pi - 1.45):                                        # 부리 옆 숨구멍 세 쌍에서 독빛이 샌다
        for i, vv in enumerate((.66, .715, .77)): sv = np.interp(vv, np.linspace(0, 1, 64), np.linspace(0, 1, 64)); dx = np.hypot((v - vv) * .60, (np.mod(a - a0 + pi, 2 * pi) - pi) * .036); f = np.where(k, ss(.0085, .0062, dx), 0); rm = np.where(k, np.exp(-((dx - .0105) / .0020) ** 2), 0); out['col'] = K.mix(out['col'], K.rgb(.42, .26, .09), rm); out['metal'] = np.maximum(out['metal'], rm * .9); out['h'] += .002 * rm - .004 * f; out['emi'] = K.mix(out['emi'], g * .85 + 0 * P, f)
    for part, k0 in (('mask', .24), ('brim_in', .22), ('brim', .22), ('wrap3', .2)):
        k = sel(part)
        for s in (1, -1): O, R = frame(beak, s * 1.16, .425, .012); q = P - O; r = np.linalg.norm(q, axis=-1); out['emi'] += np.where(k, k0 * np.exp(-(r / .070) ** 2) * clamp(.35 - np.sum(c['N'] * q, -1) / np.maximum(r, 1e-6)), 0)[..., None] * g
