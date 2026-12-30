"""볼가 '심해의 닻': 가라앉은 배에서 올라온 거대한 잠수부. 황동 잠수 투구, 물때 낀 캔버스 잠수복, 황동 어깨받이, 납 추, 산소통, 녹슨 사슬과 닻.
새 빌런은 이 파일을 본떠 만든다. 순서와 도구 설명은 README 의 '빌런 만들기'"""
import numpy as np
import bosskit as K
from bosskit import axes, bump, frame, lin, loft, loop, oval, ring, rod, rv, shell, turn
from kit import *
spec, W, BONES = K.shape('brute')
SIZE, SKINSIZE, HALF, WEBP = 1536, 64, ('orm',), 77
ACC = lin(0x4fc3d9); TAILS = []; HAIR = (.02, .02, .02); IRIS = (.1, .5, .6); EMIT = {'outfit': 2., 'skin': 1}; LOOSE = ('float', 'kelp'); FAR = .215; PORTRAIT = (.665, 24, -.10, 18, .7)
GC = np.array([0, 0, .034])                                                 # 투구의 돌림축
GLOBE = [(.119, .548), (.126, .552), (.128, .566), (.121, .574), (.124, .588), (.138, .616), (.150, .660), (.150, .706), (.137, .752), (.110, .790), (.070, .816), (.028, .826), (.0005, .828)]
WINDOWS = [(0., .682, .066), (1.17, .684, .047), (-1.17, .684, .047)]       # 둥근 창 셋: 방향, 높이, 유리 반지름
S = {}

def face(b): return K.noface(b)
def under(b):
    """속층: 두꺼운 잠수복과 장갑. 어깨받이 밑은 뺀다"""
    s, g = K.thick(b, .019, relax=22, fold=.017, k=.62), K.mitts(b, .0055, .34)
    k = K.cull(s[0], S['cover'], .13); s[1].F = k.F[:, ::-1].copy(); K.tally(S['P'] + s + g); return s + g

def build(b):
    M, B = b.M, b.B; TAILS.clear(); P, add, pair = K.bag(); rng = np.random.default_rng(4); S['b'] = b; I = np.eye(3); o_ = pi / 2
    T, D = K.hug(bvh(b.V, b.T), M['torso2']), M['mantle']; CH, HD, PV, HR = {'chest': 1}, {'head': 1}, {'pelvis': 1}, {'wrR': 1}
    # ───── 투구: 황동 공, 창 셋, 볼의 밸브, 정수리 고리
    G = K.lathe(GLOBE, GC); add(revolve('globe', GLOBE[::-1], GC, I, 'brass', HD, 'outfit', 34, dens=1.25))
    for i, (a, y, r) in enumerate(WINDOWS): O, R = frame(G, a, y, -.004 if i else -.006); add(K.porthole(f'win{i}', O, R, r, HD, bars=2 if i else 0, nuts=8 if i else 10, deep=.024))
    y = lerp(.592, .826, loop(23)); p = np.concatenate([G(0 * y + pi, y, .002), G(0 * y, y[::-1], .002)[1:8]]); up = np.concatenate([G(0 * y + pi, y, .03), G(0 * y, y[::-1], .03)[1:8]]) - p; q = np.arange(2, 28, 3)
    add(sweep('seam', p, rbar(.034, .009, .4, 1), 'brass', HD, 'outfit', up=up), K.studs('seamnut', p[q] + unit(up[q]) * .009, up[q], .0068, 'brass', HD), ring('lift', np.array([0, .852, .034]), I, .026, .0072, 'iron', HD, 'outfit', 14, 6))
    for s, nm in ((1, 'L'), (-1, 'R')): O, R = frame(G, s * 2.02, .640, -.004); add(revolve('valve' + nm, [(.034, -.012), (.036, .006), (.030, .012), (.022, .013), (.022, .030), (.031, .034), (.031, .046), (.022, .052), (.0004, .053)], O, rv(R), 'brass', HD, 'outfit', 14))
    add(revolve('bellow', [(.112 + .008 * (k % 2), lerp(.455, .556, k / 8)) for k in range(9)], np.array([0, 0, .022]), I, 'rubber', {'neck': .7, 'chest': .3}, 'outfit', 22))
    # ───── 어깨받이: 목 테에서 어깨와 가슴으로 흘러내리는 두꺼운 황동판
    C0 = np.array([0, .30, 0]); RC, YC = .168, .540; edge = lambda a: 1.04 + np.where(cos(a) > 0, .66, .50) * abs(cos(a)) ** 1.5
    def Y(a, v, o=0.):
        a, v, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(v, float), np.asarray(o, float)); t = lerp(np.arctan2(RC, YC - .30), edge(a), v); sl = .42 + 1.25 * abs(cos(a)) ** 1.4; cone = (YC - .30 + sl * RC) / (cos(t) + sl * sin(t)); body = np.linalg.norm(D(-a, t) - C0, axis=-1)
        r = np.maximum(lerp(cone, body + .030, ss(.0, .78, v)), body + .020) + o; return C0 + np.stack([sin(a) * sin(t), cos(t), cos(a) * sin(t)], -1) * r[..., None]
    def cw(p):                                                              # 어깨 끝은 쇄골을 조금 따라간다
        w = np.zeros((len(p.V), len(b.names))); k = ss(.19, .30, abs(p.V[:, 0])) * .45; w[:, b.ix['chest']] = 1 - k; w[:, b.ix['clL']] = k * (p.V[:, 0] > 0); w[:, b.ix['clR']] = k * (p.V[:, 0] <= 0); p.W = w; return p
    cors = cw(panel('corselet', Y, -pi, pi, 1., .03, .0, .012, .007, 38, 7, 'brass', CH, 'outfit', gap=.010, dens=1.15)); S['cover'] = [cors]
    a = np.linspace(-pi, pi, 44, endpoint=False); p = Y(a, 0 * a + .985, .006); n = (np.arange(18) + .5) / 18 * 2 * pi; add(cors, cw(K.rim('corsrim', p, Y(a, 0 * a + .985, .05) - p, .0115, 'brass', CH)), cw(K.studs('corsnut', Y(n, 0 * n + .87, .012), Y(n, 0 * n + .87, .03) - Y(n, 0 * n + .87, .012), .0125, 'brass', CH, 'nut')[0]))
    add(revolve('collar', [(.142, .470), (.142, .548), (.147, .566), (.158, .572), (.170, .568), (.176, .556), (.186, .552), (.190, .542), (.184, .530), (.172, .526)], np.array([0, 0, .006]), I, 'brass', CH, 'outfit', 34, dens=1.1))
    n = (np.arange(8) + .5) / 8 * 2 * pi; add(K.studs('wing', np.stack([sin(n) * .181, 0 * n + .551, .006 + cos(n) * .181], -1), np.repeat(I[1:2], 8, 0), .0105, 'brass', CH, 'wing'))
    O, R = frame(Y, 0., .50, .012); add(revolve('hplate', [(.054, -.012), (.058, .002), (.055, .008), (.046, .009), (.043, .005), (.0004, .005)], O, rv(R), 'iron', CH, 'outfit', 24, dens=1.3), K.heart('heart', O + R[:, 2] * .005 - R[:, 1] * .001, R, .034, CH))
    O, R = frame(Y, .62, .56, .010); add(K.porthole('gauge', O, R, .025, CH, lens='dial', nuts=0, n=18, deep=.012))
    # ───── 납 추와 띠: 가슴 추 둘은 밧줄로 어깨받이에 걸린다
    CU = oval([(-.10, .235, .235, .185, .160), (-.02, .222, .222, .186, .150), (.06, .212, .212, .188, .140), (.14, .214, .214, .200, .150), (.22, .232, .232, .212, .165), (.30, .262, .262, .215, .175)], 2.3, c=T.c, body=T, pad=.018); mid = lambda u: (2 * u - 1) ** 2
    pair(panel('chestlead', CU, .035, .56, lambda u: .088 + .012 * mid(u), lambda u: .235 - .016 * mid(u), .006, .034, .012, 6, 5, 'lead', {'chest': .75, 'spine': .25}, 'outfit', gap=.012))
    for u in (.16, .44): p = np.concatenate([CU(u, np.array([.215, .240, .262]), np.array([.044, .046, .036])), Y(u, np.array([.93, .85]), .026)]); pair(loft('lash%d' % (u * 100), p, .0085, 'rope', CH, 'outfit', 7, 8, up=(1, 0, 0)))
    a = np.linspace(0, 2 * pi, 34, endpoint=False); belt = lambda a: .036 - .010 * cos(a); p = CU(a, belt(a), .002); add(sweep('belt', p, rbar(.074, .012, .35, 1), 'strap', PV, 'outfit', up=CU(a, belt(a), .03) - p, closed=True))
    for i, a in enumerate((.98, 2.20)):                                     # 멜빵: 윗끝은 어깨받이 밑으로 들어간다
        y = np.r_[lerp(.06, .28, loop(6)), .33, .36]; q = a + .10 * sin(loop(8) * pi); p = CU(q, y, .001); p[6:] = Y(q[6:], np.array([.90, .80]), -.006); up = CU(q, y, .03) - p; up[6:] = Y(q[6:], np.array([.90, .80]), .02) - p[6:]
        pair(sweep(f'brace{i}', p, [(-.021, 0), (-.018, .010), (.018, .010), (.021, 0)], 'strap', {'chest': .6, 'spine': .4}, 'outfit', up=up))
    pair([K.bricks(f'leads{i}', [(*frame(CU, a, belt(a), .012), (.076, .088, .036)) for a in q], 'lead', PV, dens=1.2) for i, q in enumerate(((.62, 1.06, 1.50), (1.94, 2.40)))]); O, R = frame(CU, 0., .026, .012); add(K.bricks('buckle', [(O, R, (.108, .092, .014))], 'brass', PV, dens=1.4), K.porthole('bgem', O + R[:, 2] * .015, R, .022, PV, lens='glow', nuts=0, n=16, deep=.004))
    # ───── 등: 산소통 둘, 받침판, 가운데 눈금관, 투구로 넘어가는 호스
    ZB = -.250; t_ = .04; tilt = np.array([[1, 0, 0], [0, cos(t_), -sin(t_)], [0, sin(t_), cos(t_)]]); TO = np.array([.100, -.010, ZB - .020]); TH = .47
    pair(K.tank('tank', TO, .085, TH, CH, R=tilt)); BK = lambda x, y, o: np.stack(np.broadcast_arrays(x, y, ZB + .050 + t_ * np.asarray(y) - o), -1)
    add(panel('rack', BK, .165, -.165, .02, .42, .0, .018, .007, 6, 5, 'iron', CH, 'outfit', gap=.06)); O = np.array([0, .09, ZB - .035])
    add(revolve('sight', [(.0004, 0), (.022, 0), (.022, .30), (.0004, .30)], O, tilt, 'glow', CH, 'outfit', 12, dens=1.2)); add([revolve(f'sightcap{i}', [(.0004, -.024), (.033, -.021), (.033, .021), (.0004, .024)], O + tilt[:, 1] * z, tilt, 'brass', CH, 'outfit', 14) for i, z in enumerate((0., .30))])
    ho = TO + tilt[:, 1] * (TH + .045); e, _ = frame(G, 2.42, .735, .0); pair(K.hose('hose', [ho, ho + [.030, .055, -.010], ho + [.052, .095, .050], ho + [.030, .110, .115], e + [.050, .030, -.030], e], .0215, K.mixw(b, CH, HD, lambda v: ss(.30, .85, v)), m=16, up=(1, 0, .3)))
    # ───── 어깨: 관절을 중심으로 한 무쇠 갓 두 겹. 왼쪽은 따개비, 산호, 해초가 뒤덮었다
    sc = B['shL'].p + [.006, -.010, 0]; SB = axes([.60, .80, 0], (0, 0, -1)); rr = np.array([.178, .158, .182]); sr = lambda d: (abs(d / rr) ** 2.3).sum(-1) ** (-1 / 2.3)
    def SH(a, t, o=0.): a, t, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float), np.asarray(o, float)); d = np.stack([sin(a) * sin(t), cos(t), -cos(a) * sin(t)], -1) @ SB.T; return sc + d * (sr(d) + o)[..., None]
    lo = lambda a: 1.16 - .20 * sin(a); lim = lambda u: lo(lerp(pi / 2 - 2 * pi, pi / 2, u)); SW = {'shUL': .85, 'clL': .15}
    pl = lambda nm, k0, k1, o, mat, nu, nv, w: shell(nm, SH, pi / 2 - 2 * pi, pi / 2, lambda u: lim(u) * k1, lambda u: lim(u) * k0, o, .012, .008, nu, nv, mat, w, 'outfit', relief=lambda u, v, x, z: .010 * ss(.034, .004, z))
    q = pl('paulA', .02, .78, .016, 'iron', 20, 4, SW); add(q, K.other(q)); pair(pl('paulB', .70, 1.08, .000, 'brass', 20, 1, {'shUL': 1})); a = np.linspace(0, 2 * pi, 13, endpoint=False); p = SH(a, .60 * lo(a), .032); pair(K.studs('paulnut', p, SH(a, .60 * lo(a), .06) - p, .0125, 'iron', SW))
    q = lambda t: SH(a_, t * lo(a_), .028 + .010 * (t < .33)); a_ = np.linspace(0, 2 * pi, 18, endpoint=False); R = np.stack([SB[:, 0], -SB[:, 2], SB[:, 1]], 1); O = sc + SB[:, 1] * (rr[1] + .052); add(K.other([sweep(f'coil{i}', q(t), rod(.0155, 5), 'rope', SW, 'outfit', up=SH(a_, t * lo(a_), .09) - q(t), closed=True) for i, t in enumerate((.31, .39, .47))] + K.porthole('slamp', O, R, .038, SW, lens='glow', bars=2, nuts=0, n=18, deep=.040)))      # 오른쪽: 밧줄 타래와 등
    it = [q for a, t, n_, da, l, h in ((-1.3, .45, 20, .8, .018, .046), (.4, .78, 8, .35, .015, .030), (2.9, .72, 8, .35, .015, .032)) for q in K.spots(SH, rng, n_, a, da, t, .20, l, h, off=.024)]; add(K.barnacles('barnA', it, SW), K.barnacles('barnB', K.spots(G, rng, 8, 2.3, .30, .775, .020, .012, .023) + K.spots(G, rng, 5, -.62, .16, .772, .014, .009, .018), HD))
    for i, (a, t, L, l1) in enumerate(((-1.7, .22, .34, 1.), (-.85, .50, .26, .5), (-2.6, .46, .25, .5), (.9, .34, .20, 1.1))):
        O, R = frame(SH, a, t, .018); n = unit(R[:, 2] + np.array([.15, l1, -.1])); s = unit(np.cross(n, [0, .3, 1.])); g = lambda k, w: O + n * L * k + s * L * w
        add(K.horn(f'coral{i}', [g(-.05, 0), g(.3, .05), g(.65, -.04), g(1., .10)], .036, 'coral', SW, 7, 6, up=(.3, .1, 1)), K.horn(f'coralb{i}', [g(.38, .03), g(.58, .20), g(.86, .30)], .024, 'coral', SW, 6, 4, up=(.3, .1, 1)), K.horn(f'coralc{i}', [g(.22, .02), g(.42, -.16), g(.66, -.24)], .021, 'coral', SW, 6, 4, up=(.3, .1, 1)))
    # ───── 천과 매달린 것: 뒤 그물 자락 t0, 앞 가죽 앞치마 t1, 왼쪽 허리의 유리 부표 t2, 왼쪽 어깨의 해초 t3
    rag = lambda u, s: .035 * sin(u * 17 + s) + .025 * sin(u * 41 + 2 * s) + .02 * sin(u * 73)
    a = lambda u: lerp(pi + 1.12, pi - 1.12, u); add(K.hang(TAILS, 't0', 'pelvis', lambda u: CU(a(u), .012, .004), lambda u: np.stack([sin(a(u)), 0 * u, cos(a(u))], -1), lambda u: .44 + rag(u, 1.), 'net', 18, 9, .20, .045, 3.5, wide=.10, seed=.6))
    f = lambda u: lerp(.60, -.60, u); add(K.hang(TAILS, 't1', 'pelvis', lambda u: CU(f(u), .002, .006), lambda u: np.stack([.5 * sin(f(u)), 0 * u, cos(f(u))], -1), lambda u: .36 - .07 * mid(u), 'leather', 9, 8, .10, .010, 1.5, th=.009))
    O, R = frame(CU, 1.28, -.012, .050); TAILS.append(('t2', 'pelvis', O, O - [0, .24, 0])); FL = {'t2_0': 1}; C = O + [0, -.150, 0]
    add(loft('floatrope', [O + [0, .02, -.004], O + [0, -.03, 0], O + [0, -.085, 0]], .0065, 'rope', FL, 'outfit', 6, 3), revolve('float', [(max(.058 * cos(t), .0004), .058 * sin(t)) for t in np.linspace(-pi / 2, pi / 2, 9)], C, I, 'float', FL, 'outfit', 16, dens=1.2), revolve('floatcap', [(.0004, .064), (.020, .062), (.028, .052), (.030, .044)], C, I, 'brass', FL, 'outfit', 12)); add([ring(f'floatnet{i}', C, axes([cos(w), 0, sin(w)])[:, [0, 2, 1]], .0605, .0036, 'rope', FL, 'outfit', 16, 4) for i, w in enumerate((.3, .3 + pi / 3, .3 + 2 * pi / 3))])
    TAILS.append(('t3', 'clL', np.array([.33, .455, -.03]), np.array([.36, .08, -.03])))
    for i, (x, y, z, L, w) in enumerate(((.300, .440, .165, .33, .052), (.375, .405, .150, .26, .044), (.330, .430, -.185, .40, .056), (.250, .450, -.190, .30, .046), (.400, .400, -.160, .30, .044))): add(K.ribbon(f'kelp{i}', [[x - .01, y + .03, z * .8], [x, y, z], [x + .012, y - L * .4, z * 1.10], [x + .006, y - L * .75, z * 1.12], [x + .02, y - L, z * 1.18]], (1, 0, .3), w, 'kelp', 'tail:t3', 10, seed=i))
    # ───── 팔: 손목 물림쇠, 팔꿈치 가죽, 왼 팔뚝의 황동 보호대, 오른팔을 감은 사슬
    F, U, SK = M['farm'], M['uarm'], M['shin']; LA = {'elL': 1}
    band = lambda nm, f, y, o, r, w, mat, n=20: (lambda p, q: sweep(nm, p, r, mat, w, 'outfit', up=q - p, closed=True, dens=.8))(*(K.smooth_ring(f(np.linspace(0, 2 * pi, n, endpoint=False), np.zeros(n) + y, z)) for z in (o, o + .03)))
    pair(turn(sheet('cuff', lambda u, v: F(u * 2 * pi, lerp(-.318, -.225, v), .012 + .017 * sin(pi * clamp(v * .92 + .04)) ** .5), loop(19), loop(5), 'rubber', LA, 'outfit', back=False, hem=(0, 0, 0, 0))[0], B['elL'].p + B['elL'].R @ [0, -.27, 0])); pair(band('cuffring', F, -.300, .020, rod(.0125, 5), LA, 'brass', 16), band('cuffring2', F, -.240, .030, rod(.0105, 5), LA, 'brass', 16))
    pair(panel('elbow', F, o_ + .35, o_ + 2.75, lambda u: -.062 + .030 * mid(u), lambda u: .062 - .034 * mid(u), .024, .008, .006, 8, 5, 'leather', {'elHL': 1}, 'outfit', crown=.014))
    add(panel('vamb', F, o_ - 1.55, o_ + 1.55, lambda u: -.222 - .012 * mid(u), lambda u: -.060 - .020 * mid(u), .026, .012, .008, 16, 5, 'brass', LA, 'outfit', relief=lambda u, v, x, z: .007 * (bump(v, .06, .05) + bump(v, .94, .05)))); O, R = frame(F, o_ - .1, -.138, .040); add(K.porthole('armlamp', O, R, .030, LA, lens='glow', bars=1, nuts=0, n=18, deep=.012))
    add(K.other(K.links('chainA', lambda t: F(o_ + t * 2 * pi * 3.15, lerp(-.222, -.040, t), .044), lambda t: F(o_ + t * 2 * pi * 3.15, lerp(-.222, -.040, t), .08) - F(o_ + t * 2 * pi * 3.15, lerp(-.222, -.040, t), .03), .050, LA, 2.7), K.links('chainB', lambda t: U(o_ + t * 2 * pi * 1.6, lerp(-.215, -.125, t), .040), lambda t: U(o_ + t * 2 * pi * 1.6, lerp(-.215, -.125, t), .07) - U(o_ + t * 2 * pi * 1.6, lerp(-.215, -.125, t), .02), .050, {'shL': 1}, 2.7)))
    # ───── 다리: 무릎 가죽, 장화 목, 납 밑창과 황동 앞코
    pair(panel('knee', SK, -1.15, 1.15, lambda u: -.070 + .030 * mid(u), lambda u: .080 - .036 * mid(u), .026, .010, .007, 9, 6, 'leather', {'knHL': 1}, 'outfit', crown=.016)); BW = {'knL': 1}
    pair(sheet('shaft', lambda u, v: SK(u * 2 * pi + pi, lerp(-.350, -.150, v), lerp(.014, .036, v) + .008 * sin(v * 15 + 1.5 * sin(u * 2 * pi)) * (1 - v)), loop(21), loop(8), 'boot', 'body', 'outfit', back=False), band('shaftroll', SK, -.150, .036, rod(.0135, 6), {'knL': 1}, 'leather', 18)); pair([band(f'bstrap{i}', SK, y, .029 + .008 * i, [(-.016, 0), (-.013, .009), (.013, .009), (.016, 0)], BW, 'strap', 16) for i, y in enumerate((-.285, -.215))])
    pair(K.bricks('bbuckle', [(*frame(SK, .55, y, .036 + .009 * i), (.034, .042, .010)) for i, y in enumerate((-.285, -.215))], 'brass', BW)); q = K.boots(b, 1.42, 1.16, .055, cap='brass', base='lead'); pair(q)
    # ───── 닻: 주먹이 자루를 쥔다. 갈고리는 휘두르는 면에 선다
    O, R, r = K.grip(b, 'R', .24); L_ = .72; at = lambda s, x=0., z=0.: O + R @ np.array([x, s, z]); add(K.haft('shank', O, R, -.150, L_, lambda v: .022 + .019 * v, HR, 'anchor', sq=3.2, n=12, bands=(.12, .62), hold=.070))
    arc = lambda f, k=0.: O + np.outer(L_ - .02 - (.32 + k) * (1 - cos(f)) * 1.1 + 0 * f - k, R[:, 1]) + np.outer(sin(f) * (.32 + k), R[:, 2]); f = np.linspace(-1.32, 1.32, 13)
    add(loft('arms', arc(f), lambda v: .047 - .032 * abs(2 * v - 1) ** 1.3, 'anchor', HR, 'outfit', 10, 20, up=R[:, 0], sq=2.8), K.horn('crown', [at(L_ - .05), at(L_), at(L_ + .075)], .046, 'anchor', HR, 8, 4, up=R[:, 0], pw=.9))
    def palm(u, v, s): f = s * lerp(.60, 1.30, v); w = .105 * np.where(v < .32, lerp(.35, 1, clamp(v / .32) ** .8), clamp(1 - (v - .32) / .68) ** .85) + .0015; q = arc(f.ravel(), -.034).reshape(*f.shape, 3); return q + ((2 * u - 1) * w)[..., None] * R[:, 0] + (.014 * (2 * u - 1) ** 2)[..., None] * unit(O + R[:, 1] * (L_ - .3) - q)
    add([sheet(f'palm{i}', lambda u, v, s=s: palm(u, v, s), loop(6), loop(9), 'anchor', HR, 'outfit', .016, back=True) for i, s in enumerate((1, -1))])
    X = axes(R[:, 0], R[:, 1]); add(revolve('stock', [(.0004, -.196), (.020, -.192), (.031, -.172), (.020, -.150), (.013, -.142), (.017, -.08), (.024, 0), (.017, .08), (.013, .142), (.020, .150), (.031, .172), (.020, .192), (.0004, .196)], at(-.098), X, 'anchor', HR, 'outfit', 10), ring('aring', at(-.172), np.stack([R[:, 1], R[:, 2], R[:, 0]], 1), .036, .0105, 'rust', HR, 'outfit', 16, 6))
    for s in (1, -1): add(K.porthole('eye%d' % (s > 0), at(L_ - .030, s * .034), np.stack([R[:, 2] * s, R[:, 1], R[:, 0] * s], 1), .026, HR, mat='anchor', lens='glow', nuts=0, n=14, deep=.012))
    tube = lambda a, s, o: at(0) + R[:, 1] * np.asarray(s)[..., None] + (cos(a)[..., None] * R[:, 0] + sin(a)[..., None] * R[:, 2]) * (.036 + np.asarray(o))[..., None]; add(K.barnacles('barnC', K.spots(tube, rng, 11, 1., 2., .55, .10, .013, .028) + [(arc(np.array([f]), .030)[0], axes(arc(np.array([f]), .06)[0] - arc(np.array([f]), .02)[0], roll=f * 9), s) for f, s in ((-.75, .026), (-.55, .018), (-.95, .014), (.42, .022), (.62, .030), (.86, .017), (-.30, .015))], HR))
    e = F(o_ + pi, -.236, .040) * [-1, 1, 1]; c = at(-.200); m = (c + e) / 2 - [0, .085, 0] + R[:, 0] * .02; way = np.array([c, (c + m) / 2 - [0, .03, 0], m, (m + e) / 2 - [0, .02, 0], e]); add(K.links('chainC', lambda t: spline(way, t), lambda t: np.stack([0 * t + 1, 0 * t, 0 * t + .2], -1), .050, HR, 2.7))
    S['P'] = P; return K.one(P)

MATS = K.MATS + ('lens', 'net', 'anchor', 'float')
def material(mt, c, m):
    P, z = c['P'], 0 * c['d']
    if mt == 'lens': return lens(c)
    if mt == 'canvas':                                                      # 허리와 관절의 가로 주름, 세로 솔기
        q = K.material(mt, c, ACC, tint=(.285, .215, .115), wet=(-.10, -.62), salt=.9); y = P[..., 1]; n = fbm(P, 9, 3, 4); f = np.exp(-((y - .15) / .10) ** 4) * (abs(P[..., 0]) < .27); X = P * [1, 1, 1]; X[..., 0] = abs(X[..., 0])
        for J, r in (('elL', .085), ('knL', .09)): d = (X - S['b'].B[J].p) @ S['b'].B[J].R; f = np.maximum(f, np.exp(-(d[..., 1] / r) ** 4) * (np.hypot(d[..., 0], d[..., 2]) < .2))
        s = sin((y + .5 * X[..., 0] * (X[..., 0] > .3)) / .044 * 2 * pi + 15 * n) * ss(.30, .62, fbm(P, 13, 2, 9)); q['h'] = q['h'] + .0055 * f * s; q['col'] = q['col'] * (1 + .26 * f * s)[..., None]; return K.tailor(q, c, S['b'], (.285, .215, .115))
    if mt == 'lead': return K.material(mt, c, ACC)
    if mt == 'paint': return K.material(mt, c, ACC, paint=(.018, .215, .240), chip=.38, rust=.50, salt=.4)
    if mt == 'anchor': return K.material('rust', c, ACC, salt=.35)
    if mt == 'float': q = K.material('glow', c, ACC, k=.75); q['rough'] = z + .08; q['emi'] = q['emi'] * (.45 + .9 * ss(.25, -.9, c['N'][..., 1]))[..., None]; return q
    if mt == 'net':                                                         # 젖은 검은 캔버스 위에 그물 줄
        q = K.material('cloth', c, ACC, tint=(.045, .060, .055)); s, t = np.arctan2(P[..., 0], -P[..., 2]) * .235 + .006 * sin(P[..., 1] * 60), P[..., 1] * 1.05; p = .086; e = np.minimum(abs(np.mod((s + t) / p, 1) - .5), abs(np.mod((s - t) / p, 1) - .5)) * p; k = ss(.0075, .0045, e); kn = ss(.017, .012, np.hypot(np.mod((s + t) / p, 1) - .5, np.mod((s - t) / p, 1) - .5) * p); k = np.maximum(k, kn)
        q['col'] = K.mix(q['col'], K.rgb(.30, .245, .15) * (.5 + .7 * fbm(P, 50, 3, 3))[..., None], k); q['h'] = q['h'] + .004 * k + .002 * kn; return q
    return K.material(mt, c, ACC)

def lens(c):
    """유리 너머의 얼굴: 창에서 안쪽으로 광선을 쏘아 실제 얼굴에 닿은 점을 아래에서 비추는 푸른 빛으로 그린다"""
    b = S['b']; P, x, y = c['P'], c['px'], c['py']; r = np.hypot(x, y); N = normals(b.V, b.T); dy = b.eye[1] - .010 - WINDOWS[0][1]; f = np.zeros(len(P)); eye = f.copy(); far = f + 1
    for i, (a, _, _) in enumerate(WINDOWS):
        k = np.where(abs(np.arctan2(P[:, 0], P[:, 2] - GC[2]) - a) < .5)[0]; d = np.array([-sin(a), 0, -cos(a)]); o = P[k].mean(0)      # 1.5 배 넓게 훑어 얼굴이 유리 안에 작게 떠오른다
        for j in k:
            h = b.tree.ray_cast(Vector(o + (P[j] - o) * 1.5 + [0, dy, 0] - d * .05), Vector(d), .30)
            if h[0] is None: continue
            n = unit(N[b.T[h[2]]].mean(0)); q = np.array(h[0]); far[j] = clamp((h[3] - .05) / .16); f[j] = .20 * clamp(-n @ d) ** 2 + .75 * clamp(n @ unit(np.array([.25, -.62, .55]) - .4 * d)) + .55 * clamp(n @ [-.8, .3, .1]) ** 2; eye[j] = np.exp(-(np.linalg.norm((q - b.eye * [np.sign(q[0]) or 1, 1, 1]) * [1, 1.6, .6]) / .0075) ** 2)
    n = fbm(P * [1, .5, 1], 24, 3, 7); water = .008 + .070 * ss(.4, -1., y) + .035 * ss(.40, .75, n) + .55 * ss(.74, 1., r) ** 1.4; face = f ** 1.6 * (1 - .6 * far) * ss(1., .70, r); v = water * (.10 + .90 * far) + .62 * face
    return dict(col=K.rgb(.006, .016, .020) + 0 * P, rough=.07 + 0 * r, metal=0 * r, h=0 * r, emi=ACC * (ACC / ACC.max()) ** .3 * v[:, None] + (ACC * .8 + .5) * (1.8 * eye)[:, None])

def finish(out, c, pid, parts, m):
    """부품 고유의 그림: 닻 자루의 물결 문자, 산소통의 띠와 눈금, 어깨받이의 못"""
    name = np.array([p.name for p in parts]); sel = lambda *q: np.isin(pid, [i for i, x in enumerate(name) if x in q]); u, v, P = c['u'], c['v'], c['P']
    def glow(k, g, e=1.1): g = np.where(k, g, 0); out['emi'] += ACC * (e * g)[..., None]; out['col'] = K.mix(out['col'], K.rgb(.01, .02, .022), g); out['h'] -= .003 * g
    # 닻 자루 양옆에 새긴 문자: 칸마다 획을 골라 긋는다
    k = sel('shank'); per = np.where(k, c['L'], 1.); x = (np.mod(u * 2 + .5, 1) - .5) * per / 2; s = c['sv'] - .27; i = np.floor(s / .062); y = np.mod(s, .062) - .031; h = lambda n: np.mod(sin(i * 12.99 + n * 78.2) * 43758.5, 1); on = k & (i >= 0) & (i < 6); seg = lambda ax, ay, bx, by: (lambda t: np.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)))(clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))); d = seg(0, -.022, 0, .022)
    for n, q in enumerate(((0, .022, .013, .008), (0, .006, -.013, .020), (0, -.006, .013, -.020), (0, -.022, -.013, -.008), (-.013, .0, .013, .0))): d = np.where(h(n) > .45, np.minimum(d, seg(*q)), d)
    glow(on, ss(.0046, .0026, d), 1.3)
    # 산소통: 빛바랜 노란 띠와 세로 이음매
    k = sel('tank'); w = P[..., 1]; g = np.where(k, ss(.052, .047, abs(w - .235)), 0) * ss(.62, .48, fbm(P, 22, 4, 6)); out['col'] = K.mix(out['col'], K.rgb(.50, .31, .045) * (.6 + .6 * fbm(P, 12, 3, 2))[..., None], g * .9); out['metal'] *= 1 - g; out['rough'] = lerp(out['rough'], .6, g)
    # 납 추에 부어 새긴 닻 표식과 오목한 테. 좌우 사본이 뒤집혀도 같은 모양이다
    anchor = lambda x, y: np.minimum(np.minimum(abs(np.hypot(x, y - .34) - .09), K.stroke(x, y, [(0, .25), (0, -.36)], [(-.20, .13), (.20, .13)], [(-.36, .02), (-.33, -.16)], [(.36, .02), (.33, -.16)], [(-.36, .02), (-.23, -.05)], [(.36, .02), (.23, -.05)])), np.where(y < -.04, abs(np.hypot(x, y + .02) - .345), 9.))
    for k, w, h_, z in ((sel('leads0', 'leads1') & (c['face'] > .5), .076, .088, .062), (sel('chestlead'), c['L'], c['H'], .100)):
        x, y = (u - .5) * w, (v - .5) * h_; e = np.minimum(w / 2 - abs(x), h_ / 2 - abs(y)); m = np.where(k, ss(.0040, .0018, anchor(x / z, y / z) * z), 0); g = np.where(k, np.exp(-((e - .0125) / .0024) ** 2), 0); out['h'] += .0034 * m - .0026 * g; out['col'] = K.mix(K.mix(out['col'], K.rgb(.02, .021, .023), g * .8), K.rgb(.42, .45, .49), m * .55); out['rough'] -= .12 * m
    # 앞치마: 가운데 솔기, 윗단의 못 두 줄, 불로 지진 닻 낙인, 소금물에 젖은 밑단
    k = sel('cloth_t1') & (c['inn'] < .5); x, y = c['su'] - c['L'] / 2, c['sv']; m = np.where(k, ss(.0052, .0026, anchor(x / .15, (.205 - y) / .15) * .15), 0); n = fbm(P, 40, 3, 6); out['col'] = K.mix(out['col'], K.rgb(.016, .009, .006), m * (.55 + .5 * n)); out['h'] -= .0026 * m
    q = np.hypot(np.mod(x / .030, 1) * .030 - .015, np.minimum(abs(y - .034), abs(y - .062))); g = np.where(k & (abs(x) < c['L'] / 2 - .03), ss(.0062, .0046, q), 0); w_ = np.where(k & (abs(x) < c['L'] / 2 - .03), np.exp(-((q - .0078) / .002) ** 2), 0); out['col'] = K.mix(K.mix(out['col'], K.rgb(.012, .009, .007), w_ * .8), K.rgb(.55, .36, .15), g); out['metal'] = np.maximum(out['metal'], g); out['rough'] = lerp(out['rough'], .36, g); out['h'] += .0030 * g
    t = np.where(k, ss(.10, .02, c['H'] - y + (n - .5) * .07), 0); out['col'] *= (1 - .45 * t)[..., None]; out['rough'] -= .18 * t; e = np.where(k, np.exp(-((c['H'] - y + (n - .5) * .07 - .10) / .006) ** 2), 0); out['col'] = K.mix(out['col'], K.rgb(.40, .37, .31), e * .45)
    # 보호판의 숨구멍
    k = sel('rack'); g = np.where(k & (abs(P[..., 0]) < .055), ss(.0045, .0030, abs(np.mod(P[..., 1] / .030, 1) - .5) * .030), 0); out['col'] = K.mix(out['col'], K.rgb(.006, .007, .008), g); out['h'] -= .004 * g
