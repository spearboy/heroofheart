"""네크로스 '검은 심장': 검은 심장회의 주인이자 마지막 보스. 갈비뼈처럼 열린 검은 가슴 갑옷 안의 심장, 뼈와 검은 쇠의 높은 왕관과 해골 반면, 오른 어깨의 뿔 달린 해골 견갑, 왼 어깨에 걸친 털깃 외투, 바닥에 끌리는 찢긴 망토, 자기 키만 한 낫.
가운데 도구: skull(해골 하나를 머리, 견갑, 허리띠에 크기만 바꿔 쓴다. 그림도 나눠 쓴다), cloak(허리 위는 가슴, 아래는 자락 뼈 셋을 각도로 섞는 가중치. 망토와 외투가 같이 움직여 서로 뚫지 않는다)"""
import numpy as np
import bosskit as K, skin
from bosskit import axes, bump, frame, lin, loft, loop, oval, ring, rod, rv, shell, taper, turn
from kit import *
from seleine import facets
spec, W, BONES = K.shape('lord')
SIZE, SKINSIZE, HALF, WEBP, FAR = 1536, 64, ('orm',), 77, .215
ACC = lin(0xa02cff); TAILS = []; HAIR = (.02, .02, .02); IRIS = (.6, .2, 1.); EMIT = {'outfit': 2., 'skin': 1}; LOOSE = ('scy',); PORTRAIT = (.62, 24, -.10, 17, .7); POSE = dict(elR=(-.27, 1.27, 0))
VIO = np.array([.30, .018, 1.])                                             # 심장과 금의 빛. 희게 날아가지 않게 붉은빛과 푸른빛만
HZ = np.array([0, .285, .118])                                              # 심장 중심
EXTRA = [('heart', 'chest', HZ)]                                            # 심장 뼈: 게임이 크기를 바꾸면 심장이 뛴다
S = {}

# ───────────────────────── 해골 ─────────────────────────
SY = np.array([.554, .566, .585, .605, .625, .645, .665, .685, .705, .725, .745]); SX = np.array([.036, .042, .049, .061, .075, .077, .074, .078, .081, .079, .070]); SF = np.array([.094, .100, .100, .096, .092, .087, .092, .097, .094, .084, .064])
def skmap(a, y):
    """해골 앞면. (점, 눈구멍과 콧구멍의 깊이 0~1). 축은 (0, ·, .035)"""
    n = 2.3; wx, zf = np.interp(y, SY, SX), np.interp(y, SY, SF); zf = np.where(cos(a) > 0, zf, .100); r = (abs(sin(a) / wx) ** n + abs(cos(a) / zf) ** n) ** (-1 / n); X = abs(r * sin(a)); fr = cos(a) > -.2
    ey = .650 + .24 * (X - .031); d = ((X - .0325) / .0225) ** 2 + ((y - ey) / .0180) ** 2; eye = ss(1.30, .62, d) * fr; hw = lerp(.0135, .0030, clamp((y - .600) / .036)); nose = ss(1.25, .65, X / hw) * ss(.5965, .6015, y) * ss(.638, .632, y) * fr; yb = .6735 + .30 * (X - .030)
    o = -.036 * eye - .022 * nose + .011 * np.exp(-((y - yb) / .0075) ** 2) * ss(.080, .055, X) * ss(.002, .014, X) - .003 * np.exp(-(X / .009) ** 2 - ((y - .672) / .010) ** 2) + .006 * np.exp(-(X / .0065) ** 2 - ((y - .645) / .012) ** 2) + .011 * np.exp(-((X - .060) / .014) ** 2 - ((y - .627) / .0095) ** 2) - .015 * np.exp(-((X - .055) / .014) ** 2 - ((y - .600) / .014) ** 2) - .009 * np.exp(-((X - .074) / .02) ** 2 - ((y - .678) / .014) ** 2) + .004 * bump(y, .578, .010) * ss(.05, .03, X)
    return np.stack([(r + o) * sin(a), y, .035 + (r + o) * cos(a)], -1), np.maximum(eye, nose)
def skull(name, W_):
    g = lambda u: (lambda t: 2.05 * (.52 * t + .48 * t ** 3))(2 * u - 1); q = sheet(name, lambda u, v: skmap(g(u), lerp(.714, .554, v))[0], loop(43), np.r_[0, np.linspace(.08, 1, 26)], 'skull', W_, 'outfit', back=False, hem=(0, 0, 0, 0), dens=1.7)[0]; q = turn(q, np.array([0, .65, .02])); a = g(q.A['u']); y = lerp(.714, .554, q.A['v']); p, s = skmap(a, y); q.A['sock'] = s; q.A['px'], q.A['py'] = p[:, 0], y; q.A['skz'] = p[:, 2]; return q
def cran():
    """뒤통수와 이마 위를 덮는 둥근 뼈"""
    t1 = lambda u: lerp(2.15, 1.20, ss(-.1, .55, -cos(u * 2 * pi))); return turn(sheet('cran', lambda u, v: np.stack([-sin(u * 2 * pi) * sin(v * t1(u)) * .096, cos(v * t1(u)) * .125, -cos(u * 2 * pi) * sin(v * t1(u)) * .114], -1) + [0, .650, .030], loop(21), np.array([.02, .2, .4, .6, .8, 1]), 'bone', None, 'outfit', back=False, hem=(0, 0, 0, 1), dens=1.3)[0], np.array([0, .65, .03]))
def pose_(p, name, O, R, s, W_, own=False, c=np.array([0, .65, .035])):
    """부품을 다른 곳에 크기만 바꿔 놓는다. own 이 아니면 그림은 원본과 나눠 쓴다"""
    return Part(p.name if own else name, (p.V - c) * s @ np.asarray(R).T + O, p.F, p.uv, p.mat, W_, 'outfit', p.dens, None if own else p.name, {k: a.copy() for k, a in p.A.items()}, p.N @ np.asarray(R).T)
def face(b): return K.noface(b)
def under(b):
    s, g = K.thick(b, .008, relax=16, mat='suit', fold=.008, top=.50, k=.36), K.mitts(b, .005, .26, mat='gaunt'); c = s[0].V[s[0].F].mean(1); k = (c[:, 2] > .04) & (abs(c[:, 0]) < .098) & (abs(c[:, 1] - .280) < .125); s[0].F = s[0].F[~k]; s[1].F = s[0].F[:, ::-1].copy(); K.tally(S['P'] + s + g); return s + g

def build(b):
    K.tailbones(b, 7); M, B = b.M, b.B; TAILS.clear(); P, add, pair = K.bag(); rng = np.random.default_rng(7); S['b'] = b; I = np.eye(3); o_ = pi / 2; mid = lambda u: abs(2 * u - 1)
    def pairR(*q):                                                          # 왼쪽은 외투에 가리므로 오른쪽을 원본으로 삼는다(그늘이 덜 진다)
        for x in K.other(*[z for y in q for z in (y if isinstance(y, list) else [y])]): add(x, flip_x(x))
    T, D = K.hug(bvh(b.V, b.T), M['torso2']), M['mantle']; CH, HD, PV = {'chest': 1}, {'head': 1}, {'pelvis': 1}; F, U, SK, G, SD = M['farm'], M['uarm'], M['shin'], M['thigh'], M['shoulder']
    # ───── 해골 반면, 눈의 불, 검은 쇠 턱
    sk = skull('skull', HD); cr = cran(); sk2, cr2 = K.thin(sk, .32), K.thin(cr, .5); sk2.name, cr2.name = 'skullS', 'cranS'; sk2.uv, cr2.uv = sk2.uv * .7, cr2.uv * .6; C1 = np.array([0, .65, .035]); add(pose_(sk, 'hskull', C1, I, 1., HD)); cap = lambda u, v, k=(.082, .098, .110): np.stack([sin(lerp(1.35, 2 * pi - 1.35, u)) * sin(v * 2.15) * k[0], cos(v * 2.15) * k[1], cos(lerp(1.35, 2 * pi - 1.35, u)) * sin(v * 2.15) * k[2]], -1) + [0, .650, .030]
    add(turn(sheet('helm', lambda u, v: cap(u, v, (.090, .100, .116)), loop(19), np.linspace(.02, 1, 11), 'iron', HD, 'outfit', back=False, hem=(1, 1, 0, 1))[0], np.array([0, .65, .03]))); add(turn(sheet('helmtop', lambda u, v: np.stack([sin(u * 2 * pi) * v * .088, .752 - .030 * v ** 2, .030 + cos(u * 2 * pi) * v * .104], -1), loop(17), np.array([.02, .5, 1.]), 'iron', HD, 'outfit', back=False, hem=(0, 0, 0, 0))[0], np.array([0, .65, .03])))
    J = oval([(.492, .030, .030, .070, .06), (.512, .047, .047, .100, .08), (.540, .058, .058, .106, .09), (.575, .066, .066, .104, .10)], 2.5, c=lambda y: (0 * y, 0 * y + .035)); add(panel('jaw', J, -1.75, 1.75, lambda u: .498 + .055 * mid(u) ** 2, lambda u: .556 + .055 * ss(.45, 1, mid(u)), .0, .008, .005, 16, 4, 'iron', HD, 'outfit', relief=lambda u, v, x, y: .008 * bump(u, .5, .05) * (1 - v)))
    add(K.scatter('fang', loft('f', [[0, -.2, 0], [0, .5, .05], [0, 1, 0]], lambda v: .24 * (1 - v) ** .8 + .01, 'bone', HD, 'outfit', 4, 2), [(J(np.array(a), np.array(.556 + .004 * abs(a)), np.array(.004)), axes([sin(a) * .3, 1, .15]), .022 + .010 * (i in (1, 4))) for i, a in enumerate((-.62, -.38, -.13, .13, .38, .62))]), K.scatter('chin', loft('f', [[0, -.2, 0], [0, .5, .10], [0, 1, .35]], lambda v: .20 * (1 - v) ** .8 + .01, 'iron', HD, 'outfit', 5, 3), [(J(np.array(a), np.array(.512 + .03 * abs(a)), np.array(.004)), axes([sin(a) * .8, -.75, cos(a) * .6], (0, 0, 1)), z) for a, z in ((0., .070), (-.5, .050), (.5, .050), (-1., .036), (1., .036))]))
    for s, nm in ((1, 'L'), (-1, 'R')):
        R = np.array([[cos(.30), -s * sin(.30), 0], [s * sin(.30), cos(.30), 0], [0, 0, 1]]); q = revolve('eye' + nm, [(max(.0125 * cos(t), 3e-4), .0125 * sin(t)) for t in np.linspace(-pi / 2, pi / 2, 6)], np.zeros(3), I, 'flame', HD, 'outfit', 8); q.V = (q.V * [1.15, .52, .70]) @ R.T + [s * .0335, .6505, .098]; add(q)
        for i, (q, r) in enumerate((([[.034, .650, .104], [.056, .663, .115], [.084, .672, .094], [.112, .686, .050], [.125, .714, -.005], [.121, .752, -.055]], .0092), ([[.040, .648, .106], [.062, .654, .107], [.090, .658, .070], [.108, .674, .020], [.114, .664, -.035]], .0060))): add(loft(f'wisp{nm}{i}', np.array(q) * [s, 1, 1], lambda v, r=r: r * (.45 + .55 * ss(0, .25, v)) * (1 - v) ** .8 * (1 + .25 * sin(v * 17)) + .0006, 'flame', HD, 'outfit', 5, 9, up=(1, 0, 0), flat=.45))
    # ───── 왕관: 검은 쇠 테, 손가락뼈 같은 긴 뼈 가시, 사이사이의 쇠 가시
    C0 = np.array([0, .700, .026]); el = lambda a, o=0.: np.stack([sin(a) * (.094 + o), 0 * a, cos(a) * (.114 + o)], -1); a = np.linspace(0, 2 * pi, 32, endpoint=False); lift = lambda a: .012 * cos(a); p = C0 + el(a) + np.stack([0 * a, lift(a), 0 * a], -1); add(sweep('crown', p, [(-.024, .0), (-.026, .010), (-.018, .013), (-.012, .008), (.012, .010), (.018, .017), (.026, .015), (.024, .002)], 'iron', HD, 'outfit', up=el(a), closed=True))
    fin = []; spk = []
    for i in range(18):
        a = i * 2 * pi / 18; c = cos(a); bone = i % 2 == 0; h = (.225 + .085 * c + .030 * abs(sin(a))) if bone else (.115 + .035 * c); O = C0 + el(np.array(a), -.010 if bone else .004) + [0, lift(a) + .012, 0]; n = unit(np.array([sin(a), 0, cos(a) * .9])); q = [O - [0, .030, 0], O + [0, h * .12, 0] + n * .010, O + [0, h * .45, 0] + n * (.034 + .012 * bone), O + [0, h * .78, 0] + n * (.042 + .010 * bone), O + [0, h, 0] + n * (.030 if bone else .058)]
        r = .0150 if bone else .0095; f = (lambda v, r=r: r * ((1 - v) ** .72 * (1 + .55 * np.exp(-((v - .33) / .045) ** 2) + .60 * np.exp(-((v - .62) / .04) ** 2)) + .02)) if bone else (lambda v, r=r: r * (1 - v) ** .8 + .0008); (fin if bone else spk).append(loft(f'crw{i}', q, f, 'bone' if bone else 'iron', HD, 'outfit', 6 if bone else 4, 13 if bone else 4, up=n, flat=.75))
    add(fin, spk); gm = [(0., .019), (.698, .013), (-.698, .013), (1.396, .013), (-1.396, .013)]; add(facets('crgem', [(C0 + el(np.array(a), .010) + [0, lift(a), 0], np.stack([[cos(a), 0, -sin(a)], [0, 1, 0], [sin(a), 0, cos(a)]], 1), (r, r * 1.5, r * .8)) for a, r in gm], HD, 'outfit', 0, 'gemv'))
    add([ring(f'neck{i}', np.array([0, y, z]), axes([0, 1, .18])[:, [0, 2, 1]], r, .0125, 'iron', {'neck': 1 - .4 * (i == 0), 'chest': .4 * (i == 0)}, 'outfit', 18, 5) for i, (y, z, r) in enumerate(((.462, -.004, .086), (.484, .002, .080), (.506, .008, .076)))])
    # ───── 열린 가슴: 오목한 속, 심장, 핏줄, 갈비
    yc, hy, ha = .285, .150, .82; rimpt = lambda t, k=1.: (ha * k * np.sign(cos(t)) * abs(cos(t)) ** .72, yc + hy * k * np.sign(sin(t)) * abs(sin(t)) ** .72)
    add(turn(sheet('cavity', lambda u, v: (lambda q: T(q[0], q[1], lerp(-.088, .020, clamp(1.03 * v) ** 2.6)))(rimpt(u * 2 * pi, v)), loop(29), np.r_[.02, np.linspace(.25, 1, 7)], 'cavity', CH, 'outfit', back=False, hem=(0, 0, 0, 0))[0], np.array([0, yc, -.5]))); t = np.linspace(0, 2 * pi, 36, endpoint=False); q = rimpt(t); p = T(q[0], q[1], .026); add(sweep('cavrim', p, [(-.012, -.010), (-.013, .006), (0, .014), (.013, .006), (.012, -.010)], 'iron', CH, 'outfit', up=T(q[0], q[1], .06) - p, closed=True))
    hp = lambda u, k: (lambda h: h * k)(K._heart(u * 2 * pi)); HR_ = .080
    def hrt(s): return lambda u, v: (lambda k, h: HZ + HR_ * np.stack([h[..., 0] * k * 1.02, h[..., 1] * k * 1.10, s * .80 * np.sqrt(clamp(1 - k ** 2)) * (1 + .10 * sin(h[..., 0] * 3 + 1))], -1) * (1 + .05 * (fbm(np.stack([h[..., 0] * k, h[..., 1] * k, 0 * k + s], -1), 3.2, 2, 5) - .5))[..., None])((1 - v), K._heart(u * 2 * pi))
    for s, nm in ((1, 'f'), (-1, 'b')): h = turn(sheet('heart' + nm, hrt(s), loop(29), np.array([0, .04, .12, .24, .40, .60, .80, .97]) if s > 0 else np.array([0, .10, .5]), 'hearx', {'heart': 1}, 'outfit', back=False, hem=(0, 0, 0, 0), dens=2.2)[0], HZ - [0, 0, s * .001]); k = np.arcsin(clamp(1 - h.A['v'])); h.uv = K._heart(h.A['u'] * 2 * pi) * (k * HR_ * 1.05)[:, None]; add(h)
    for i, (q, r) in enumerate((([[.004, .335, .115], [.010, .372, .112], [.030, .392, .100], [.050, .385, .075], [.055, .36, .045]], .0165), ([[-.030, .335, .118], [-.040, .368, .112], [-.066, .385, .090], [-.085, .380, .06]], .0125), ([[.045, .315, .115], [.070, .330, .112], [.092, .320, .100], [.105, .300, .08]], .0095), ([[-.055, .270, .115], [-.080, .255, .110], [-.100, .262, .09]], .0085), ([[.010, .215, .115], [.016, .185, .110], [.040, .165, .10], [.060, .165, .08]], .0085), ([[-.02, .235, .12], [-.040, .200, .112], [-.066, .185, .09]], .0075))): add(loft(f'vein{i}', q, lambda v, r=r: r * (1 - .25 * v) * (1 + .08 * sin(v * 30)), 'vein', CH, 'outfit', 7, 8, up=(0, 0, 1)))
    tips = [(.034, .020), (.058, .042), (.072, .056), (.064, .046), (.040, .026)]
    for i in range(5):
        y = .405 - i * .054; x, dz = tips[i]; zf = T(np.array(0.), np.array(y - .03), np.array(.0))[2]; q = [T(1.45, y + .020, .012), T(1.15, y + .012, .034), T(.80, y - .002, .058), np.array([x + .040, y - .020, zf + dz + .036]), np.array([x + .010, y - .034, zf + dz + .046]), np.array([x + .004, y - .042, zf + dz + .060])]
        pairR(loft(f'rib{i}', q, lambda v: .0170 * (1 - .55 * v ** 1.6) * np.where(v > .9, np.sqrt(clamp((1.0 - v) / .1)) * .96 + .04, 1), 'bone', CH, 'outfit', 8, 14, up=(0, 1, 0), flat=1.25))
    pairR(loft('clav', [T(.10, .428, .040), D(-.75, .62, .046), D(-1.25, .66, .044), D(-1.52, .74, .044)], lambda v: .0135 + .008 * (2 * v - 1) ** 2, 'bone', CH, 'outfit', 7, 10, up=(0, 1, 0))); O, R = frame(T, 0., .425, .040); add(facets('sterg', [(O, R, (.024, .036, .020))], CH, 'outfit', 0, 'gemv'))
    # ───── 흉갑과 배 갑옷, 목가리개
    eg = lambda y: ha * clamp(1 - abs((y - yc) / hy) ** 2.78) ** .36 + .012; add(panel('cuir', T, 0, 2 * pi, .085, lambda u: .445 - .10 * np.exp(-(np.minimum(abs(u - .27), abs(u - .73)) / .09) ** 2), .010, .013, .006, 34, 11, 'iron', CH, 'outfit', warp=lambda a, y, u, v: (lerp(eg(y), 2 * pi - eg(y), u), y)))
    add(panel('gorget', lambda a, t, o: D(a, t, o), -pi, pi, lambda u: .74 + .10 * abs(sin(u * 2 * pi)) - .05 * np.exp(-((u - .5) / .08) ** 2), .28, .016, .011, .006, 34, 5, 'iron', CH, 'outfit'))
    for i in range(4): y = .108 - i * .034; add(panel(f'abd{i}', T, -1.9, 1.9, lambda u, y=y: y - .036 - .016 * (1 - mid(u) ** 1.5), lambda u, y=y: y + .012 - .012 * (1 - mid(u) ** 1.5), .020 - .003 * i + .004, .009, .005, 18, 2, 'iron', {'spine': .7, 'chest': .3} if i < 2 else {'spine': .4, 'pelvis': .6}, 'outfit', relief=lambda u, v, x, y_: .012 * bump(u, .5, .035)))
    # ───── 허리띠: 작은 해골 고리쇠, 골반뼈 같은 허리판
    a = np.linspace(0, 2 * pi, 32, endpoint=False); y = .050 - .020 * cos(a); p = T(a, y, .034); add(sweep('belt', p, rbar(.052, .014, .35, 1), 'iron', PV, 'outfit', up=T(a, y, .06) - p, closed=True)); a = np.array([.42, .66, .90, 1.14, 1.38, 1.62, 1.86]); a = np.r_[a, -a]; p = T(a, .050 - .020 * cos(a), .047); add(K.studs('bstud', p, T(a, .050 - .020 * cos(a), .08) - p, .0125, 'bone', PV)); O, R = frame(T, 0., -.012, .058); O = O - R[:, 2] * .012; add(pose_(sk2, '', O, R, .62, PV, True), pose_(cr2, '', O, R, .62, PV, True))
    bell = lambda a, y, o=0.: (lambda d: T(a, np.maximum(.03 - d, -.03), .018 + .012 * ss(0, .03, d) + .42 * d + o) * [1, 0, 1] + np.stack([0 * d, .03 - d, 0 * d], -1))(np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float))[1])
    for i in range(3): y = .010 + .058 * i; pairR(shell(f'tass{i}', bell, .52 + .05 * i, 1.95 - .10 * i, lambda u, y=y: y + .082 + .020 * sin(pi * u), lambda u, y=y: y, .012 - .004 * i, .010, .006, 9, 3, 'iron', {'pelvis': .55, 'hipL': .45}, 'outfit'))
    for i, a in enumerate((.62, 1.0, 1.38)): O, R = frame(bell, a, .10, .024); pairR(loft(f'ili{i}', [bell(np.array(a - .10), np.array(-.0), .030), O, bell(np.array(a + .08), np.array(.20), .022), bell(np.array(a + .16), np.array(.27), .045)], lambda v: .0175 * (1 - v) ** .6 + .002, 'bone', {'pelvis': .55, 'hipL': .45}, 'outfit', 6, 7, up=(0, 0, 1)))
    # ───── 오른 어깨: 뿔 달린 해골 견갑, 위팔의 뼈 비늘
    SW = {'shUR': .5, 'clR': .5}; add(K.other(shell('pauld', SD, 0, 2 * pi, 1.30, .05, .018, .012, .007, 20, 5, 'iron', {'shUL': .5, 'clL': .5}, 'outfit')))
    n = unit(np.array([-.55, .10, .85])); u_ = np.array([-.20, .95, -.26]); X = unit(np.cross(u_, n)); R = np.stack([X, np.cross(n, X), n], 1); O = np.array([-.350, .468, .010]); s = 1.72; loc = lambda *q: (np.array(q) - [0, .65, .035]) * s @ R.T + O
    add(pose_(sk, '', O, R, s, SW, True), pose_(cr, '', O, R, s, SW, True)); cd = lambda t, o=0.: loc(0, .650 + cos(t) * (.125 + o), .030 + sin(t) * (.114 + o)); t = np.linspace(1.12, -2.0, 14); p = np.array([cd(x, .002) for x in t]); add(sweep('pband', p, rbar(.034, .009, .4, 1), 'iron', SW, 'outfit', up=np.array([cd(x, .05) for x in t]) - p))
    for i, (q, r) in enumerate((([loc(-.055, .700, .03), loc(-.110, .725, .02), loc(-.155, .785, .0), loc(-.160, .870, .01), loc(-.115, .955, .06)], .036), ([loc(.050, .715, .02), loc(.085, .765, .01), loc(.100, .825, .0), loc(.090, .875, .02)], .026))): add(K.horn(f'phorn{i}', q, r, 'horn', SW, 9, 14, up=(.3, 0, 1), pw=.70, ribs=.06))
    add(K.scatter('pspk', loft('f', [[0, -.1, 0], [0, .5, -.05], [0, 1, -.30]], lambda v: .20 * (1 - v) ** .7 + .006, 'bone', SW, 'outfit', 5, 4), [(cd(x, .006), axes(cd(x, .05) - cd(x), R[:, 2]), z) for x, z in ((.80, .075), (.28, .105), (-.25, .120), (-.80, .105), (-1.35, .080))]))
    for i in range(3): y = -.115 - .052 * i; add(panel(f'lame{i}', U, o_ - 1.6, o_ + 1.6, lambda u, y=y: y - .046 - .030 * (1 - mid(u) ** 1.4), lambda u, y=y: y + .018, .022 - .005 * i, .009, .006, 9, 2, 'iron', {'shUL': 1}, 'outfit')); add(K.other(panel(f'scale{i}', U, o_ - 1.5, o_ + 1.5, lambda u, y=y: y - .050 - .035 * (1 - mid(u) ** 1.4), lambda u, y=y: y + .018, .026 - .005 * i, .010, .006, 9, 3, 'bone', {'shUL': 1}, 'outfit')))
    # ───── 팔: 검은 쇠 팔보호대와 뼈 지느러미, 손톱
    LA = {'elL': 1}; pair(panel('vamb', F, 0, 2 * pi, -.262, lambda u: -.020 - .035 * abs(cos(u * pi)), .010, .010, .006, 15, 6, 'iron', LA, 'outfit', relief=lambda u, v, x, y: .010 * v ** 3 + .006 * bump(u, .25, .05)), panel('elbow', F, o_ + .35, o_ + 2.75, lambda u: -.052 + .030 * mid(u) ** 2, lambda u: .060 - .034 * mid(u) ** 2, .022, .010, .006, 8, 4, 'iron', {'elHL': 1}, 'outfit', crown=.014))
    for i, (y, L) in enumerate(((-.045, .105), (-.105, .085), (-.160, .065))): O, R = frame(F, o_ + .9, y, .012); d = unit(R[:, 2] + B['elL'].R[:, 1] * .9); pair(K.horn(f'fin{i}', [O - d * .02, O + d * L * .5, O + d * L * .8 + B['elL'].R[:, 1] * L * .15, O + d * L + B['elL'].R[:, 1] * L * .42], .017, 'bone', LA, 6, 5, up=(0, 0, 1)))
    pair(panel('handp', M['hand'], o_ - .95, o_ + .85, lambda u: -.086 + .012 * mid(u), -.004, .010, .008, .004, 6, 4, 'iron', {'wrL': 1}, 'outfit', relief=lambda u, v, x, y: .005 * abs(sin(u * 4 * pi)) * (1 - v)))
    for i in range(4): q = B[f'f{i}cL']; d = -q.R[:, 1]; e = q.p + d * .012; pair(loft(f'claw{i}', [e, e + d * .026, e + d * .050 - q.R[:, 2] * .004, e + d * .070 - q.R[:, 2] * .012], lambda v: .0105 * (1 - v) ** .7 + .0006, 'bone', {f'f{i}cL': 1}, 'outfit', 5, 3, up=q.R[:, 2]))
    # ───── 다리
    KN = {'knL': 1}; pair(panel('greave', SK, -1.9, 1.9, lambda u: -.395 + .02 * mid(u), lambda u: -.030 - .04 * mid(u) ** 2, .012, .010, .006, 14, 6, 'iron', KN, 'outfit', relief=lambda u, v, x, y: .016 * bump(u, .5, .07) * (.5 + .5 * v)), panel('knee', SK, -1.25, 1.25, lambda u: -.060 + .035 * mid(u) ** 2, lambda u: .075 - .035 * mid(u) ** 2, .026, .010, .006, 9, 4, 'iron', {'knHL': 1}, 'outfit', crown=.020)); O, R = frame(SK, 0., .012, .046); pair(K.horn('kspk', [O - R[:, 2] * .02, O + R[:, 2] * .035 + [0, .012, 0], O + R[:, 2] * .062 + [0, .050, 0]], .017, 'bone', KN, 6, 4))
    pair([K.horn(f'gspk{i}', [O_ - R_[:, 2] * .01, O_ + R_[:, 2] * .022 + [0, .012, 0], O_ + R_[:, 2] * .034 + [0, .045, 0]], .011, 'bone', KN, 5, 3) for i, y in enumerate((-.10, -.19, -.28)) for O_, R_ in [frame(SK, 0., y, .034)]])
    pair(panel('cuis', G, -1.7, 1.9, -.36, lambda u: -.10 + .03 * mid(u), .012, .010, .006, 12, 5, 'iron', {'hipL': 1}, 'outfit', relief=lambda u, v, x, y: .010 * bump(u, .5, .07))); pair(K.boots(b, 1.02, 1.10, .036, mat='iron', k=.42, cap='iron'))
    tl = B['toL'].p; pair(K.scatter('toe', loft('f', [[0, -.3, 0], [0, .4, .16], [0, .8, .10], [0, 1.05, -.18]], lambda v: .20 * (1 - v) ** .6 + .01, 'iron', 'foot', 'outfit', 5, 4), [(tl + [x, .008, .050 - abs(x) * .6], axes([x * 4, .10, 1.]), .125 if x == 0 else .070) for x in (-.034, .0, .034)]))
    # ───── 망토: 어깨에서 바닥까지. 허리 위는 가슴을, 아래는 자락 뼈 셋을 각도로 섞어 따른다
    TAILS.extend([('t0', 'pelvis', np.array([0, .04, -.13]), np.array([0, -1.0, -.62])), ('t1', 'pelvis', np.array([.17, .04, -.07]), np.array([.50, -1.0, -.30])), ('t2', 'pelvis', np.array([-.17, .04, -.07]), np.array([-.50, -1.0, -.30]))]); V_ = lambda n: np.array([1. * (x == n) for x in b.names])
    def cloak(ps):
        for p in ps:
            V = p.V; a = np.mod(np.arctan2(V[:, 0], V[:, 2] - .012), 2 * pi); h = [None, clamp((pi - a) / 1.15), clamp((a - pi) / 1.15)]; h[0] = 1 - h[1] - h[2]; y = V[:, 1]; kc = ss(.05, .24, y); k = clamp((.04 - y) / 1.04); s0 = ss(0, .13, k); k3 = k * 3; w0 = clamp(1 - ss(.55, 1.45, k3)); w2 = ss(1.55, 2.45, k3); W_ = np.outer(kc, V_('chest')) + np.outer((1 - kc) * (1 - s0), V_('pelvis'))
            for i in range(3):
                for j, w in enumerate((w0, 1 - w0 - w2, w2)): W_ += np.outer((1 - kc) * s0 * h[i] * w, V_(f't{i}_{j}'))
            g = .5 * s0 * (1 - kc); l = ss(-.15, .15, V[:, 0]); kn = ss(-.10, .08, B['knL'].p[1] - y); t = np.array([x[0] == 't' and x[1].isdigit() for x in b.names]); W_[:, t] *= .5       # 뒷다리가 망토를 뚫지 않게 절반은 다리를 따른다
            for s_, w in (('L', l), ('R', 1 - l)): W_ += np.outer(g * w * (1 - kn), V_('hip' + s_)) + np.outer(g * w * kn, V_('kn' + s_))
            p.W = W_
        return ps
    def fall(a, y, top, off, fl, seed, amp=.05, k=7., tr=0.): d = top - y; r = T.rad(a, clamp(y, -.02, .39)) + off + .020 * ss(0, .06, d) + fl * d ** 1.35 + amp * d ** .7 * sin(a * k + seed) + amp * .4 * d * sin(a * k * 2.3 + 2 * seed); q = ss(.55, 1.45, d) ** 1.6 * clamp(-cos(a)); return np.stack([sin(a) * r, y + 0 * a, .012 + cos(a) * r - tr * q], -1)
    tear = lambda u, s: .055 * sin(u * 23 + s) + .045 * sin(u * 57 + 2 * s) + .10 * np.maximum(0, sin(u * 13 + 3 * s)) ** 6 + .16 * np.maximum(0, sin(u * 31 + s)) ** 10
    a = lambda u: lerp(pi + 1.38, pi - 1.30, u); cp = cloak(sheet('cape', lambda u, v: fall(a(u), lerp(.435, -1.0 + tear(u, .7) * (1 - .8 * bump(u, .5, .1)), v), .435, .034, .225, .4, tr=.34), loop(37), np.r_[0, .05, np.linspace(.13, .93, 11), 1], 'cape', None, 'outfit', .0008, dens=.75)[:2])
    for p in cp: x = np.mod(np.arctan2(p.V[:, 0], p.V[:, 2] - .012), 2 * pi); k = (x > 1.80) & (x < pi + .16) & (p.V[:, 1] > -.62); p.F = p.F[~k[p.F].all(1)]      # 외투에 덮인 곳은 뺀다(움직일 때 외투를 뚫고 나오지 않게)
    add(cp)
    # ───── 왼 어깨에 걸친 외투: 어깨 갓, 등판, 앞판, 빈 소매, 털깃
    e_ = lambda u: lerp(pi + .30, 1.62, u); add(cloak(sheet('coatb', lambda u, v: fall(e_(u), lerp(.445, -.66 + .02 * sin(u * 19), v), .445, .090, .255, .4, .046, 7., .36), loop(17), np.r_[0, .05, np.linspace(.13, .93, 9), 1], 'coat', None, 'outfit', .020, dens=.9)))
    CW = {'clL': .6, 'shUL': .4}; add(shell('coatcap', SD, 0, 2 * pi, lambda u: 1.28 + .10 * sin(u * 4 * pi), .03, .052, .012, .007, 20, 5, 'coat', CW, 'outfit'), revolve('cbtn', [(.046, -.008), (.044, .010), (.034, .016), (.030, .012), (.0004, .014)], SD(np.array(0.), np.array(0.), .058), SD.B, 'iron', CW, 'outfit', 14), facets('cbgem', [(SD(np.array(0.), np.array(0.), .070), SD.B, (.020, .012, .020))], CW, 'outfit', 0, 'gemv'))
    ft = lambda u: lerp(1.42, .70, u); cf = sheet('coatf', lambda u, v: fall(ft(u), lerp(.425, -.56 + .03 * u, v), .425, .040, .13, .3, .018, 9.), loop(9), np.r_[0, .05, np.linspace(.13, .93, 9), 1], 'coat', None, 'outfit', .005, dens=.9); m = np.array([.16, .04, .16]); TAILS.append(('t4', 'pelvis', m, np.array([.27, -.56, .28]))); K.drape(b, cf, TAILS[-1], 'L', lambda V: .62)
    for p in cf: kc = ss(.03, .22, p.V[:, 1])[:, None]; p.W = p.W * (1 - kc) + kc * V_('chest')
    add(cf); TAILS.append(('t5', 'clL', np.array([.300, .40, -.075]), np.array([.400, -.26, -.150])))
    sl = [[.285, .420, -.060], [.335, .330, -.095], [.372, .150, -.135], [.392, -.060, -.155], [.400, -.260, -.150]]; add(loft('sleeve', sl, lambda v: .058 + .012 * v, 'coat', 'tail:t5', 'outfit', 12, 9, up=(0, 0, 1), flat=.62), loft('cuff', [[.391, -.150, -.156], [.402, -.265, -.150], [.401, -.262, -.150], [.396, -.200, -.153]], lambda v: np.interp(v, [0, .33, .4, 1], [.074, .080, .066, .060]), 'lapel', 'tail:t5', 'outfit', 12, 6, up=(0, 0, 1), flat=.62), loft('cuffin', [[.397, -.215, -.152], [.3965, -.210, -.152]], lambda v: .064 * (1 - v) + .001, 'black', 'tail:t5', 'outfit', 12, 1, up=(0, 0, 1), flat=.62))
    fp = np.array([[.118, .170, .205], [.150, .262, .200], [.190, .365, .170], [.222, .455, .090], [.205, .515, -.030], [.110, .530, -.120], [.0, .528, -.140], [-.090, .515, -.120], [-.150, .480, -.070]]); fr = lambda v: .062 * np.sqrt(clamp(sin(pi * clamp(v * .94 + .03)))) + .006; FW = {'chest': .8, 'clL': .2}; add(loft('furb', fp, fr, 'fur', FW, 'outfit', 9, 18, up=(0, 1, .3)))
    it = []
    for i in range(330):
        v = (i + .5) / 330; ph = i * 2.399; c = spline(fp, np.array([v]))[0]; d = unit(spline(fp, np.array([min(v + .01, 1)]))[0] - spline(fp, np.array([max(v - .01, 0)]))[0]); e = axes(d, (0, 1, .3)); n = e[:, 0] * cos(ph) + e[:, 2] * sin(ph)
        if n @ (c - [0, c[1], .02]) < -.045: continue
        n2 = unit(n * .9 + np.array([0, -.55, 0]) - d * (.5 if v < .45 else 0) + rng.normal(size=3) * .22); it.append((c + n * float(fr(np.array(v))) * .72, axes(n2, d), rng.uniform(.070, .118)))
    add(K.scatter('fur', loft('f', [[0, -.1, 0], [0, .45, .10], [0, 1, -.05]], lambda v: .21 * (1 - v) ** .6 + .004, 'fur', FW, 'outfit', 4, 2, flat=.55, dens=1.2), it))
    # ───── 앞 자락과 오른쪽 허리 자락
    rag = lambda u, s: .05 * sin(u * 15 + s) + .045 * sin(u * 34 + 2 * s) + .10 * np.maximum(0, sin(u * 22 + s)) ** 8; f = lambda u: lerp(-.40, .40, u); add(K.hang(TAILS, 't3', 'pelvis', lambda u: T(f(u), -.005 + 0 * u, .030), lambda u: np.stack([.6 * sin(f(u)), 0 * u, cos(f(u))], -1), lambda u: .84 - .16 * mid(u) + rag(u, .5), 'cape', 9, 10, .12, .022, 1.5, th=.0008)[:2])
    g = lambda u: lerp(-1.75, -.55, u); add(K.hang(TAILS, 't6', 'pelvis', lambda u: T(g(u), .000 + 0 * u, .022), lambda u: np.stack([sin(g(u)), 0 * u, cos(g(u))], -1), lambda u: .66 + rag(u, 2.), 'cape', 10, 8, .22, .040, 2.5, wide=.05, th=.0008)[:2])
    # ───── 낫
    HRw = {'wrR': 1}; O, R, r = K.grip(b, 'R', -.12, .1); ph = 2.1; e1 = R[:, 2] * cos(ph) + R[:, 0] * sin(ph); e2 = R[:, 1]; e3 = np.cross(e1, e2); L = lambda x, y, z=0.: O + e1 * x + e2 * ((y if y > -.1 else -.066 + .49 * y) + .05) + e3 * z; S['scy'] = (O, R)
    add(loft('scyh', [L(0, -.80), L(.012, -.4), L(0, 0), L(-.014, .5), L(0, 1.0)], r * .62, 'haft', HRw, 'outfit', 8, 12, up=e1), revolve('scyw', [(r * .55, -.085), (r * .80, -.080), (r * .80, .080), (r * .55, .085)], O, R, 'wrap', HRw, 'outfit', 10), K.horn('scyp', [L(0, -.77), L(.004, -.86), L(-.006, -.93)], .026, 'bone', HRw, 6, 4))
    vb = np.linspace(.30, .92, 9); ver = [revolve('v', [(.018, -.024), (.033, -.016), (.026, 0), (.033, .016), (.018, .024)], np.zeros(3), I, 'bone', HRw, 'outfit', 8), K.horn('w', [[0, 0, .02], [0, .012, .05], [0, .034, .075]], .012, 'bone', HRw, 5, 3, up=(1, 0, 0))]; fr_ = np.stack([e3, e2, -e1], 1); add([K.scatter(f'scyv{j}', q, [(L(-.014 * sin(pi * v), v), fr_, 1 + .35 * (v - .3)) for v in vb]) for j, q in enumerate(ver)])
    pts = np.array([L(x, y) for x, y in ((-.14, .985), (-.04, 1.045), (.10, 1.085), (.26, 1.085), (.42, 1.035), (.57, .930), (.69, .780), (.765, .600), (.790, .440))]); v = loop(26); add(K.edge('scyb', spline(pts, v), e3, np.interp(v, [0, .10, .22, .40, .70, .9, 1], [.012, .050, .078, .082, .058, .026, .001]), .015, 'edge', HRw, 1.1, fit=True))
    X = np.stack([np.cross(e2, e3), e2, e3], 1); add(pose_(sk2, 'scyskull', L(0, 1.02), X, .80, HRw), pose_(cr2, 'scran', L(0, 1.02), X, .80, HRw)); add(K.scatter('scys', loft('f', [[0, -.2, 0], [0, .5, -.12], [0, 1., -.42]], lambda v: .17 * (1 - v) ** .7 * (.12 + .88 * ss(0, .30, v)) + .006, 'bone', HRw, 'outfit', 5, 5), [(spline(pts, np.array([v]))[0] + n * w, np.stack([e3, n, np.cross(e3, n)], 1), z) for v, w, z in ((.16, .045, .13), (.27, .062, .15), (.38, .062, .12)) for n in [unit(np.cross(e3, spline(pts, np.array([v + .02]))[0] - spline(pts, np.array([v - .02]))[0]))]]))
    S['P'] = P; assert all(np.isfinite(p.V).all() for p in P); return K.one(P)

# ───────────────────────── 재질 ─────────────────────────
MATS = K.MATS + ('skull', 'horn', 'suit', 'gaunt', 'cavity', 'hearx', 'vein', 'coat', 'lapel', 'cape', 'fur', 'haft', 'wrap', 'edge', 'flame', 'gemv'); rgb, mix = K.rgb, K.mix
def crack(P, f, seed, w=.05): return ss(w, w * .35, abs(noise(P, f, seed) + .32 * noise(P, f * 2.7, seed + 1) - .66))      # 등고선처럼 이어지는 금
def bone(c, dark=0.):
    P, d, ao = c['P'], c['d'], c['ao']; n = fbm(P, 12, 4, 3); g = fbm(P * [1, .35, 1], 60, 3, 6); k = crack(P, 11, 21, .030) * ss(.42, .60, fbm(P, 5, 2, 8)); col = mix(rgb(.60, .52, .385) + 0 * P, rgb(.40, .31, .20), ss(.40, .75, n) * .75); col = col * (.80 + .40 * g)[..., None]; col = mix(col, rgb(.76, .70, .57), ss(.012, .002, d) * .5); col = mix(col, rgb(.045, .030, .024), k * .8); col = mix(col, rgb(.085, .052, .040), ss(.72, .22, ao) * .92); col = mix(col, rgb(.03, .022, .028), dark)
    return dict(col=col, rough=.52 + .25 * g, metal=0 * n, h=.0026 * (g - .5) - .0030 * k)
def material(mt, c, m):
    P, d, ao, u, v = c['P'], c['d'], c['ao'], c['u'], c['v']; z = 0 * d
    if mt == 'iron':
        q = K.metal(c, base=.085, tint=(.98, .92, 1.10), edge=.58, rough=.32, rivet=.075); s, L = K.border(c); big = (L > .12) & (np.minimum(c['L'], c['H']) > .13); t = abs(np.mod(s / .074, 1) - .5) * 2; y = d - .032; ar = abs(y - .044 * np.sqrt(clamp(1 - t ** 1.6))) * .8
        g = np.maximum.reduce([ss(.0060, .0026, ar) * (y > -.002), ss(.0050, .0022, abs(y)), ss(.0085, .0050, np.hypot(t * .037, y - .019))]) * big; q['col'] = mix(q['col'], rgb(.012, .009, .018), g * .85); q['h'] = q['h'] - .0024 * g + .0008 * big * ss(.028, .034, d); q['rough'] = q['rough'] + .10 * big * ss(.031, .034, d) + .2 * g; q['emi'] = VIO * (.16 * g * ss(.45, .65, fbm(P, 5, 3, 17)))[..., None]; return q
    if mt == 'haft': return K.metal({**c, 'd': z + .05}, base=.060, tint=(.98, .92, 1.10), rough=.38, border=False)
    if mt == 'gaunt': return K.tanned({**c, 'd': z + .05}, tint=(.030, .024, .036), rough=.44, stitch=False, hand=True)
    if mt == 'wrap': return K.tanned({**c, 'd': z + .05}, tint=(.055, .018, .060), stitch=False)
    if mt == 'suit': q = K.cloth({**c, 'd': z + .05}, tint=(.016, .013, .020), hem=False, wear=.4); return q
    if mt == 'bone': return bone(c)
    if mt == 'horn': return bone(c, ss(.35, 1., v) * .92)
    if mt == 'skull':
        q = bone(c); s = c['sock']; x, y = abs(c['px']), c['py']; q['col'] = mix(q['col'], rgb(.010, .006, .014), ss(.20, .75, s)); t = ss(.594, .588, y) * ss(.052, .046, x); gx = abs(np.mod(x / .0092, 1) - .5) * 2; ln = t * np.maximum(ss(.72, .97, gx) * ss(.590, .582, y), .8 * ss(.0018, .0006, abs(y - .5905 + .0016 * cos(x / .0092 * 2 * pi)))); q['col'] = mix(q['col'], rgb(.05, .035, .028), ln); q['h'] = q['h'] - .004 * ln; eye = s * (y > .625); q['emi'] = VIO * (.05 * ss(.35, 1., eye))[..., None]; return q
    if mt == 'cavity':                                                      # 가슴 속: 검은 살과 심장에서 번지는 빛
        n = fbm(P, 18, 4, 3); r = np.linalg.norm((P - HZ) * [1, .9, .6], axis=-1); k = crack(P, 15, 5, .045); g = np.exp(-(r / .085) ** 2); return dict(col=rgb(.020, .008, .026) * (.4 + 1.2 * n)[..., None], rough=.45 + .3 * n, metal=z, h=.006 * n + .003 * k, emi=VIO * (.30 * g * (.10 + 1.1 * ss(.35, .70, n)) + .42 * k * np.exp(-(r / .12) ** 2))[..., None])
    if mt == 'hearx':                                                       # 심장: 젖은 검은 살, 보랏빛으로 갈라진 틈
        n = fbm(P, 30, 4, 3); k = crack(P, 16, 9, .034); w = crack(P, 16, 9, .095); return dict(col=rgb(.014, .008, .018) * (.5 + 1.1 * n)[..., None], rough=.16 + .22 * n, metal=z + .1, h=.004 * n - .005 * k, emi=(VIO * (.10 * w)[..., None] + mix(VIO + 0 * P, rgb(.55, .12, 1.), k * .5) * (1.35 * k)[..., None]))
    if mt == 'vein': n = fbm(P, 26, 3, 3); k = crack(P, 24, 13, .10); return dict(col=rgb(.030, .012, .040) * (.5 + n)[..., None], rough=.28 + .2 * n, metal=z, h=.003 * n, emi=VIO * (.70 * k * ss(1., .2, v) + .03)[..., None])
    if mt in ('coat', 'lapel'):                                             # 가는 세로줄 외투. 안감은 겉과 비슷하게 어둡다(크게 굽히면 겉으로 비집고 나온다)
        q = K.cloth(c, tint=(.030, .025, .036), rough=.80, wear=.5); n = fbm(P, 40, 3, 4); s = np.mod(c['su'] / .036, 1); ln = ss(.18, .06, abs(s - .5)) * (c['H'] > .5); inn = c['inn'] > .5 if mt == 'coat' else z > 1
        if mt == 'lapel': return dict(col=rgb(.060, .012, .110) * (.6 + .8 * n)[..., None], rough=.34 + .2 * n, metal=z, h=.001 * n)
        q['col'] = mix(q['col'], rgb(.20, .165, .25), ln * (.45 + .5 * n)); si = rgb(.034, .020, .050) * (.55 + .9 * fbm(P, 11, 3, 6))[..., None]; q['col'] = np.where(inn[..., None], si, q['col']); return q
    if mt == 'cape':                                                        # 찢긴 망토: 끝이 보랏빛으로 타들어 간다
        n = fbm(P, 24, 4, 5); q = K.cloth({**c, 'd': z + .05}, tint=(.030, .017, .042), hem=False, amp=.8); lo = ss(.35, 1., v); q['col'] = mix(q['col'], rgb(.075, .022, .135) * (.5 + n)[..., None], lo * .75); e = ss(.026, .006, d + (n - .5) * .030) * ss(.45, .9, v); e2 = ss(.010, .002, d + (n - .5) * .014) * ss(.45, .9, v); q['col'] = mix(q['col'], rgb(.01, .006, .012), e * .8); q['emi'] = VIO * (.85 * e2 + .10 * e)[..., None]; return q
    if mt == 'fur': n = fbm(P, 50, 3, 5); g = fbm(P * [1, .3, 1], 90, 3, 9); n = .5 * n + .8 * ss(.35, .7, g); k = np.where(c['H'] > .3, .22, ss(.35, 1., v) ** 1.4); col = mix(rgb(.014, .011, .017) + 0 * P, rgb(.62, .56, .62), k * (.40 + .7 * n)); return dict(col=col * (.55 + .45 * ao)[..., None], rough=.88 + z, metal=z, h=.003 * n)
    if mt == 'welt': q = K.material(mt, c, ACC); q['col'] = q['col'] * rgb(.16, .12, .20); return q
    if mt == 'edge':                                                        # 낫날: 검은 거울 같은 쇠, 흰 날, 보랏빛 금
        w = np.maximum(c['hw'], 1e-4); x = c['q0'] / w; n = fbm(P, 18, 4, 2); f = fbm(P * [1, 1, 1], 70, 2, 4); t_ = ss(.75, -.2, x); k = crack(P, 11, 31, .034) * t_; g = crack(P, 11, 31, .13) * t_; e = ss(.52, .66, x); col = rgb(.085, .075, .105) * (.6 + .8 * n)[..., None]; col = mix(col, rgb(.88, .84, .96) * (.75 + .35 * f)[..., None], e); ew = ss(.70, .60, abs(x + .15)) ; return dict(col=mix(col, rgb(.02, .005, .04), k), rough=.24 + .15 * f, metal=.95 - .9 * k - .35 * e, h=-.004 * k + .002 * ew, emi=VIO * (1.15 * k + .10 * g)[..., None])
    if mt == 'flame': k = ss(1.05, .0, v); return dict(col=rgb(.04, .004, .12) + 0 * P, rough=.5 + z, metal=z, h=z, emi=VIO * (.22 + .48 * k)[..., None])
    if mt == 'gemv': n = fbm(P, 30, 3, 2); k = ss(-.2, 1., c['N'][..., 1] * .5 + c['N'][..., 2] * .6); return dict(col=rgb(.08, .01, .20) + 0 * P, rough=.08 + z, metal=z, h=z, emi=VIO * (.12 + 1.0 * n * k ** 2)[..., None])
    return K.material(mt, c, ACC)
def finish(out, c, pid, parts, m): pass
