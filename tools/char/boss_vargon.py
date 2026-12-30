"""바르곤 '용광로의 왕': 가슴이 열린 용광로인 제련소의 주인. 검게 그을린 주철 화덕 몸통, 굴뚝 왕관 투구, 어깨의 도가니와 모루, 등의 풀무, 달아오른 단조 망치.
화덕은 가슴 뼈에만 붙은 단단한 통이다. 옆과 뒤(hull), 아치 위(lintel), 문턱(sill)을 따로 만들어 가운데를 비우고 그 안쪽에 쇳물(melt)을 둔다"""
import numpy as np
import bosskit as K
from bosskit import axes, bump, frame, lin, loft, loop, oval, ring, rod, rv, shell, turn
from kit import *
from kit import _h as kit_h
spec, W, BONES = K.shape('brute')
SIZE, SKINSIZE, HALF, WEBP = 1536, 64, ('orm',), 82
ACC = lin(0xff7a2a); TAILS = []; HAIR = (.02, .02, .02); IRIS = (.8, .3, .05); EMIT = {'outfit': 2., 'skin': 1}; LOOSE = ('cloth_t2', 'hookc', 'hook', 'tongs'); FAR = .215; PORTRAIT = (.70, 22, -.10, 23, .7)
ZH = .034                                                                   # 투구와 목 테의 축
A0, YB, YS, YT = .50, .110, .262, .392                                      # 화덕 문: 반각, 문턱, 아치가 시작하는 높이, 꼭대기
S = {}
def heat(t):
    """달아오른 쇠의 빛 0~1: 검붉은 색 → 주황 → 노랑. 가장 센 채널이 1을 넘지 않는다"""
    t = clamp(np.asarray(t, float)); return np.stack([t ** 1.1, .34 * t ** 1.9, .035 * t ** 4.], -1)

def face(b): return K.noface(b)
def under(b):
    s, g = K.thick(b, .012, relax=20, fold=.012, k=.50), K.mitts(b, .0055, .34, mat='glove')
    j = b.B['shL']; arm = lambda V: (V[:, 0] > .20) & (((V - j.p) @ j.R)[:, 1] < .02)      # 팔은 남긴다. 팔을 들면 겨드랑이가 드러난다
    k = K.cull(s[0], S['cover'], .20, arm); s[1].F = k.F[:, ::-1].copy(); K.tally(S['P'] + s + g); return s + g

def build(b):
    K.tailbones(b, 3); M, B = b.M, b.B; TAILS.clear(); P, add, pair = K.bag(); rng = np.random.default_rng(6); S['b'] = b; I = np.eye(3); o_ = pi / 2; T = M['torso2']; CH, HD, PV, HR = {'chest': 1}, {'head': 1}, {'pelvis': 1}, {'wrR': 1}
    mid = lambda u: (2 * u - 1) ** 2; circ = lambda n: np.linspace(0, 2 * pi, n, endpoint=False)
    def slag(nm, pts, r, w, mat='slag', flat=.62, up=(0, 0, 1), n=7, m=8):    # 흘러내리다 굳은 쇳물: 목은 가늘고 끝에 방울이 맺힌다
        return loft(nm, pts, lambda v: r * (.95 - .50 * bump(v, .55, .30) + .20 * bump(v, .86, .10)) * np.sqrt(clamp(1 - ss(.86, 1.0, v) * .999)) * np.sqrt(ss(-.002, .09, v)) + .0008, mat, w, 'outfit', n, m, up=up, flat=flat)
    # ───── 화덕 몸통
    CU = oval([(-.12, .222, .222, .190, .155), (-.05, .228, .228, .205, .168), (.02, .234, .234, .228, .182), (.09, .244, .244, .258, .198), (.17, .256, .256, .280, .212), (.25, .264, .264, .286, .218), (.32, .262, .262, .274, .214), (.38, .240, .240, .240, .200), (.43, .208, .208, .196, .180), (.48, .17, .17, .15, .15)], 2.6, c=T.c, body=T, pad=.018); S['CU'] = CU
    arch = lambda t: YS + (YT - YS) * np.sqrt(clamp(1 - np.asarray(t) ** 2)); T2 = lambda u: 2 * u - 1
    hull = shell('hull', CU, A0 - .03, pi, .045, lambda u: .435 + 0 * u, .0, .014, .008, 14, 8, 'castg', CH, 'outfit', relief=lambda u, v, x, z: .010 * ss(.034, .004, z)); lint = panel('lintel', CU, -A0 - .03, A0 + .03, lambda u: arch(clamp(T2(u) * 1.06, -1, 1)) - .012, .435, .0, .014, .006, 14, 2, 'castg', CH, 'outfit')
    sill = panel('sill', CU, -A0 - .03, A0 + .03, .045, YB + .012, .0, .014, .006, 10, 2, 'castg', CH, 'outfit', relief=lambda u, v, x, z: .010 * ss(.034, .004, z)); pair(hull); add(lint, sill); S['cover'] = [hull[0], flip_x(hull[0]), lint, sill]
    # 문틀: 굵은 아치와 안쪽 벽, 쇳물, 창살
    s_ = np.r_[np.linspace(0, .20, 4), np.linspace(.26, .74, 13), np.linspace(.80, 1, 4)]
    def door(s, k=1.):                                                      # s 0~1 왼쪽 아래에서 아치를 넘어 오른쪽 아래로
        s = np.asarray(s, float); f = clamp((s - .22) / .56) * pi; a = np.where(s < .22, -1, np.where(s > .78, 1, -cos(f))) * A0 * k; y = np.where(s < .22, lerp(YB, YS, clamp(s / .22)), np.where(s > .78, lerp(YS, YB, clamp((s - .78) / .22)), YS + (YT - YS) * k * sin(f))); return a, y
    a, y = door(s_); a = np.r_[a, lerp(A0, -A0, np.linspace(.14, .86, 7))]; y = np.r_[y, np.full(7, YB)]; p = CU(a, y, .006); up = CU(a, y, .04) - p; add(sweep('frame', p, [(-.024, -.006), (-.024, .012), (-.015, .024), (.006, .024), (.012, .018), (.024, .014), (.024, -.006)], 'brass', CH, 'outfit', up=up, closed=True, dens=1.2))
    def wall(u, v): a, y = door(u, 1 - .02 * v); return CU(a, y, lerp(.004, -.075, v))
    w_ = sheet('wall', wall, np.linspace(0, 1, 23), loop(3), 'hearth', CH, 'outfit', back=False, hem=(0, 0, 0, 0))[0]; c = CU(0., .24, -.02); w_ = turn(w_, c); w_.N, w_.F = -w_.N, w_.F[:, ::-1]; add(w_)
    q = sheet('melt', lambda u, v: CU(lerp(-A0 - .02, A0 + .02, u), lerp(YB - .02, YT + .01, v), -.062 + .030 * ss(.55, .0, v) + .008 * sin(u * 17 + 5 * v) * (1 - v)), loop(12), loop(10), 'melt', CH, 'outfit', back=False, hem=(0, 0, 0, 0), dens=1.4)[0]; add(turn(q, np.array([0, .24, 0])))
    for i, t in enumerate((-.62, -.21, .21, .62)): y = np.linspace(YB - .004, float(arch(t)) + .004, 7); a = 0 * y + t * A0; p = CU(a, y, .012 - .010 * mid(loop(7))); add(sweep(f'grate{i}', p, rod(.0118, 6), 'bar', CH, 'outfit', up=CU(a, y, .05) - p))
    a = np.linspace(-A0 * .97, A0 * .97, 9); p = CU(a, 0 * a + .232, .020); add(sweep('gratex', p, rbar(.022, .012, .3, 1), 'bar', CH, 'outfit', up=CU(a, 0 * a + .232, .05) - p))
    a, y = door(np.r_[.03, .16, .30, .40, .60, .70, .84, .97]); p = CU(a, y, .030); add(K.studs('framenut', p, CU(a, y, .05) - p, .0098, 'cast', CH, 'nut'))
    O, R = frame(CU, 0., YT + .010, .018); add(K.bricks('keystone', [(O, R, (.104, .100, .024))], 'cast', CH, dens=.9, bev=.3), K.heart('heart', O + R[:, 2] * .022 - R[:, 1] * .003, R, .038, CH))
    # 쇳물 받이 주둥이와 굳은 줄기
    O, R = frame(CU, 0., YB - .020, .0); lip = lambda u, v: O + R[:, 0] * ((2 * u - 1) * (.058 - .016 * v))[..., None] + R[:, 2] * (.075 * v)[..., None] + R[:, 1] * (.040 * mid(u) - .028 - .020 * v)[..., None]; q = sheet('spout', lip, loop(9), loop(4), 'cast', CH, 'outfit', .012); add(q, turn(sheet('spoutm', lambda u, v: lip(lerp(.10, .90, u), v) + R[:, 1] * .010 * np.ones_like(u)[..., None], loop(5), loop(4), 'melt', CH, 'outfit', back=False, hem=(0, 0, 0, 0))[0], O - R[:, 1]))
    e = O + R[:, 2] * .074 - R[:, 1] * .036; add([slag(f'slagS{i}', [e + [x, .012, -.012], e + [x, .004, .010], e + [x * 1.05, -.030, .012], e + [x * 1.1, -L * .6, .006], e + [x * 1.1, -L, .004]], r, CH) for i, (x, L, r) in enumerate(((.0, .120, .021), (-.026, .070, .014), (.028, .052, .013)))])
    # 배의 띠: 통 아래 겹판과 넓은 쇠 허리띠
    a = circ(36); add(panel('lame', CU, -pi, pi, -.035, .125, -.014, .010, .006, 32, 2, 'cast', {'spine': .7, 'chest': .3}, 'outfit', relief=lambda u, v, x, z: .006 * ss(.03, .004, z)))
    p = CU(a, 0 * a - .030, -.004); add(sweep('belt', p, rbar(.078, .016, .35, 1), 'strap', PV, 'outfit', up=CU(a, 0 * a - .030, .03) - p, closed=True)); O, R = frame(CU, 0., -.034, .010); add(K.bricks('buckle', [(O, R, (.150, .104, .020))], 'brass', PV, dens=.8, bev=.3)); add(K.bricks('buckle2', [(O + R[:, 2] * .018, R, (.078, .050, .012))], 'hot', PV, dens=.9, bev=.3))
    for i, y in enumerate((.165, .290)): a = np.linspace(.62, 1.32, 6); p = CU(a, 0 * a + y, .012); add(sweep(f'hinge{i}', p, rbar(.034, .013, .35, 1), 'cast', CH, 'outfit', up=CU(a, 0 * a + y, .04) - p)); a = np.array([.66, .92, 1.20]); add(K.studs(f'hingenut{i}', CU(a, 0 * a + y, .024), CU(a, 0 * a + y, .05) - CU(a, 0 * a + y, .024), .0100, 'brass', CH))
    O, R = frame(CU, -.76, .245, .010); add(K.bricks('latch', [(O, R, (.052, .092, .020))], 'brass', CH, dens=.8, bev=.3), loft('handle', [O + R[:, 2] * .012 + R[:, 1] * .02, O + R[:, 2] * .050 + R[:, 1] * .018, O + R[:, 2] * .058 - R[:, 1] * .03, O + R[:, 2] * .050 - R[:, 1] * .085], .0095, 'cast', CH, 'outfit', 6, 6, up=R[:, 0]))
    # 가로 띠쇠와 못
    for i, y in enumerate((.408,)): p = CU(a, 0 * a + y, .008); add(sweep(f'hoop{i}', p, rbar(.030, .012, .35, 1), 'cast', CH, 'outfit', up=CU(a, 0 * a + y, .03) - p, closed=True))
    a = np.r_[np.linspace(.86, 2.45, 6)]; pair(K.studs('hoopnut', CU(a, 0 * a + .408, .019), CU(a, 0 * a + .408, .05) - CU(a, 0 * a + .408, .019), .0115, 'brass', CH))
    # ───── 어깨 멍에: 주물 갈빗대가 솟은 둥근 뚜껑. 목 둘레 틈에서 불빛이 샌다
    D, C0 = M['mantle'], np.array([0, .30, 0]); RC, YC = .190, .500; edge = lambda a: .98 + .10 * abs(cos(a)) ** 1.5
    def Y(a, v, o=0.):
        a, v, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(v, float), np.asarray(o, float)); t = lerp(np.arctan2(RC, YC - .30), edge(a), v); d = np.stack([sin(a) * sin(t), cos(t), cos(a) * sin(t)], -1); body = np.linalg.norm(D(-a, t) - C0, axis=-1) + .024; h = C0 + d * body[..., None]; hr = np.linalg.norm(CU(a, h[..., 1], .020) - C0, axis=-1)
        r = np.maximum(body, np.where(h[..., 1] < .44, np.minimum(hr, body + .09), 0)); r = lerp(np.hypot(RC, YC - .30), r, ss(0, .45, v)) + o; return C0 + d * r[..., None]
    yoke = panel('yoke', Y, -pi, pi, 1., .02, .0, .014, .008, 36, 5, 'cast', CH, 'outfit', gap=.010, relief=lambda u, v, x, z: .013 * bump(abs(np.mod(u * 12, 1) - .5), 0, .11) * ss(1., .86, v)); S['cover'].append(yoke); a = circ(40); p = Y(a, 0 * a + .985, .008); n = (np.arange(12) + .0) / 12 * 2 * pi; add(yoke, K.rim('yokerim', p, Y(a, 0 * a + .985, .05) - p, .0105, 'cast', CH, k=5), K.studs('yokenut', Y(n, 0 * n + .80, .014), Y(n, 0 * n + .80, .05) - Y(n, 0 * n + .80, .014), .0105, 'brass', CH))
    add(revolve('collar', [(.158, .462), (.160, .528), (.168, .540), (.186, .542), (.196, .532), (.200, .512), (.212, .500), (.214, .484), (.200, .474)], np.array([0, 0, .016]), I, 'brass', CH, 'outfit', 32, dens=1.1)); add(revolve('neckfire', [(.112, .440), (.120, .500), (.112, .560)], np.array([0, 0, .022]), I, 'hearth', {'neck': .5, 'chest': .5}, 'outfit', 20))
    n = circ(10) + .3; add(K.studs('colnut', np.stack([sin(n) * .178, 0 * n + .541, .016 + cos(n) * .178], -1), np.repeat(I[1:2], 10, 0), .0098, 'cast', CH, 'nut'))
    # ───── 투구: 위로 벌어지는 주철 통, 성난 눈구멍, 화덕 쇠살 입, 황동 왕관과 굴뚝 셋
    BUCK = [(.116, .512), (.124, .520), (.130, .560), (.137, .610), (.143, .660), (.147, .706), (.146, .740), (.132, .768), (.095, .786), (.0005, .792)]; HC = np.array([0, 0, ZH]); HE = K.lathe(BUCK, HC); add(revolve('bucket', BUCK[::-1], HC, I, 'cast', HD, 'outfit', 30, dens=1.1))
    add(panel('eyes', HE, -1.02, 1.02, .604, .668, .001, .002, .002, 16, 2, 'eyes', HD, 'outfit', dens=2.))
    ab = lambda u: abs(2 * u - 1); add(shell('brow', HE, -1.30, 1.30, lambda u: .634 + .040 * ab(u) ** 1.1 - .012 * ss(.75, 1, ab(u)), lambda u: .716 + 0 * u, .004, .020, .008, 26, 3, 'cast', HD, 'outfit', dens=1.4, relief=lambda u, v, x, z: .010 * ss(.026, .004, z) + .012 * bump(2 * u - 1, 0, .10)))
    pair(shell('cheek', HE, .19, 1.42, lambda u: .522 + .020 * u, lambda u: .616 + .034 * u - .02 * ss(.8, 1, u), .004, .016, .007, 13, 4, 'cast', HD, 'outfit', dens=1.4, relief=lambda u, v, x, z: .008 * ss(.10, .0, u) * 1. + .006 * bump(v, .92, .10)))
    add(panel('muzzle', HE, -.26, .26, .528, .612, .003, .006, .004, 12, 4, 'mouth', HD, 'outfit', dens=2., crown=.012))
    for i, x in enumerate((-.19, -.064, .064, .19)): y = np.linspace(.522, .622, 5); p = HE(0 * y + x, y, .018 + .010 * sin(loop(5) * pi)); add(sweep(f'tooth{i}', p, rod(.0075, 5), 'bar', HD, 'outfit', up=HE(0 * y + x, y, .06) - p))
    p = np.concatenate([HE(0 * loop(6), np.linspace(.612, .735, 6), .024 + .012 * sin(loop(6) * pi))]); add(K.taper('nasal', p, HE(0 * loop(6), np.linspace(.612, .735, 6), .08) - p, K.blade(.019, .018), np.stack([np.r_[.4, .9, 1, .9, .74, .5], np.r_[.35, .8, 1, 1, .8, .45]], -1), 'brass', HD, 'outfit'))
    add(panel('crownb', HE, -pi, pi, .708, .752, .010, .012, .005, 32, 1, 'brass', HD, 'outfit', dens=1.2)); a = circ(9) + pi; k = abs(a - pi) > .01
    for i, x in enumerate(circ(10) + pi / 10): O, R = frame(HE, x, .746, .012); h = .085 if cos(x) > -.3 else .06; add(K.horn(f'spike{i}', [O - [0, .01, 0], O + [0, h * .5, 0] + R[:, 2] * .010, O + [0, h, 0] + R[:, 2] * .004], .020, 'brass', HD, 4, 3, up=R[:, 2], pw=.95))
    a = circ(10); O = HE(a, 0 * a + .730, .022); add(K.studs('crownnut', O, HE(a, 0 * a + .730, .05) - O, .0098, 'hot', HD))
    for i, (x, z, t_, h, r) in enumerate(((0, .026, 0., .315, .052), (.094, .014, .30, .225, .043), (-.094, .014, -.30, .225, .043))):
        R = np.array([[cos(t_), sin(t_), 0], [-sin(t_), cos(t_), 0], [0, 0, 1.]]); R = R @ np.array([[1, 0, 0], [0, cos(.08), sin(.08)], [0, -sin(.08), cos(.08)]]); O = np.array([x, .755, z]); add(revolve(f'chim{i}', [(r * 1.55, 0), (r * 1.45, .022), (r * 1.08, .040), (r * .98, .06), (r * .90, h * .55), (r * .88, h - .052), (r * 1.22, h - .044), (r * 1.26, h - .012), (r * 1.16, h), (r * .92, h), (r * .82, h - .030)], O, R, 'flue', HD, 'outfit', 14, dens=1.1), K.disc(f'chimfire{i}', O + R[:, 1] * (h - .030), np.stack([R[:, 0], -R[:, 2], R[:, 1]], 1), r * .86, .006, 'melt', HD, 12, rows=(1., .5, 0)))
        add(revolve(f'chimband{i}', [(r * .93, h * .42 - .012), (r * 1.10, h * .42 - .010), (r * 1.10, h * .42 + .010), (r * .93, h * .42 + .012)], O, R, 'brass', HD, 'outfit', 14))
    # ───── 어깨. 왼쪽: 쇳물이 넘친 도가니. 오른쪽: 모루
    sc = B['shL'].p + [.006, -.012, 0]; SB = axes([.60, .80, 0], (0, 0, -1)); rr = np.array([.172, .150, .178]); sr = lambda d: (abs(d / rr) ** 2.8).sum(-1) ** (-1 / 2.8); SW = {'shUL': .85, 'clL': .15}
    def SH(a, t, o=0.): a, t, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float), np.asarray(o, float)); d = np.stack([sin(a) * sin(t), cos(t), -cos(a) * sin(t)], -1) @ SB.T; return sc + d * (sr(d) + o)[..., None]
    lo = lambda a: 1.20 - .22 * sin(a); lim = lambda u: lo(lerp(pi / 2 - 2 * pi, pi / 2, u)); pl = lambda nm, k0, k1, o, mat, nu, nv, w, lipk=.012: shell(nm, SH, pi / 2 - 2 * pi, pi / 2, lambda u: lim(u) * k1, lambda u: lim(u) * k0, o, .014, .008, nu, nv, mat, w, 'outfit', relief=lambda u, v, x, z: lipk * ss(.036, .004, z))
    q = pl('paulA', .02, .62, .026, 'cast', 20, 3, SW, .016); add(q, K.other(q)); pair(pl('paulB', .56, .90, .010, 'cast', 20, 1, {'shUL': .95, 'clL': .05}, .016), pl('paulC', .84, 1.16, -.006, 'cast', 18, 1, {'shUL': 1}, .016))
    a = circ(22); p = SH(a, .605 * lo(a), .052); pair(K.rim('paulrim', p, SH(a, .605 * lo(a), .09) - p, .0105, 'brass', SW, k=5)); a = circ(11) + .2; p = SH(a, .80 * lo(a), .034); pair(K.studs('paulnut', p, SH(a, .80 * lo(a), .06) - p, .0125, 'brass', {'shUL': .95, 'clL': .05}))
    PR = axes([.20, .98, -.02]); PO = sc + [.018, rr[1] - .040, -.006]; H_ = .195; pot = [(.088, -.02), (.096, .02), (.120, H_ * .55), (.134, H_ - .022), (.148, H_ - .018), (.150, H_), (.138, H_ + .006), (.124, H_ - .004), (.116, H_ - .040)]
    add(revolve('pot', pot, PO, PR, 'crucible', SW, 'outfit', 26, dens=1.2), K.disc('potmelt', PO + PR[:, 1] * (H_ - .034), np.stack([PR[:, 0], -PR[:, 2], PR[:, 1]], 1), .121, .012, 'melt', SW, 22), revolve('potband', [(.108, .072), (.120, .076), (.126, .100), (.114, .104)], PO, PR, 'cast', SW, 'outfit', 24))
    wl = lambda a, y, o=0.: PO + PR @ np.array([sin(a) * (np.interp(y, [0, H_ * .55, H_], [.094, .121, .150]) + o), y, cos(a) * (np.interp(y, [0, H_ * .55, H_], [.094, .121, .150]) + o)])
    for i, (a, L, r) in enumerate(((.55, .20, .026), (1.05, .13, .019), (1.75, .23, .028), (2.3, .12, .018), (-.25, .10, .018), (-2.6, .15, .022))): pts = [wl(a, H_ - .004, -.022), wl(a, H_ + .004, -.002), wl(a + .04, H_ - .035, .008), wl(a + .02, H_ - L * .55, .006), wl(a, H_ - L, .012 + .05 * max(L - .17, 0))]; add(slag(f'slagP{i}', pts, r, SW, up=wl(a, .1, .1) - wl(a, .1, 0)))
    # 모루: 앞뒤로 긴 몸통과 바깥으로 뻗은 뿔(오른쪽 치수를 왼쪽에서 만들어 옮긴다)
    AO = sc + [.012, rr[1] + .002, 0]; AR = axes([.16, .985, 0], (0, 0, 1)); X, U_, Z = AR[:, 0] * np.sign(AR[0, 0]), AR[:, 1], np.array([0, 0, 1.]); anv = [revolve('anvb', [(.108, -.03), (.106, .012), (.074, .030), (.068, .052), (.092, .070), (.102, .078)], AO, np.stack([X, U_, Z], 1) if np.linalg.det(np.stack([X, U_, Z], 1)) > 0 else np.stack([-X, U_, Z], 1), 'cast', SW, 'outfit', 16, sq=.5)]
    FR = np.stack([Z, X, U_], 1); FR = FR if np.linalg.det(FR) > 0 else np.stack([-Z, X, U_], 1); anv += [K.bricks('anvt', [(AO + U_ * .072 - X * .012, FR, (.176, .220, .060))], 'anvil', SW, dens=.9, bev=.16), loft('anvh', [AO + U_ * .100 + X * .080, AO + U_ * .102 + X * .150, AO + U_ * .112 + X * .220, AO + U_ * .136 + X * .300], lambda v: .066 * (1 - v) ** .62 + .002, 'anvil', SW, 'outfit', 12, 8, up=U_, flat=.62)]; add(K.other(*anv))
    add(K.other([slag(f'slagA{i}', [AO + U_ * .134 + X * x0 + Z * z * .2, AO + U_ * .136 + X * x0 + Z * z * 1.2, AO + U_ * .100 + X * x0 + Z * z * 1.48, AO + U_ * .05 + X * x0 + Z * z * 1.42, AO - U_ * L + X * x0 + Z * z * 1.42], r, SW, up=Z * np.sign(z)) for i, (x0, z, L, r) in enumerate(((.01, .078, .03, .024), (-.045, .078, -.02, .017), (.02, -.078, .02, .022)))]))
    # ───── 등: 가죽 주름 풀무
    ZB = -.205; prof = lambda y: np.interp(y, [-.04, .00, .08, .18, .28, .36, .40], [.026, .040, .086, .134, .150, .128, .070]); yy = np.r_[np.linspace(-.04, .36, 9), .395]; loop_ = np.concatenate([np.stack([prof(yy), yy], -1), np.stack([-prof(yy[::-1]), yy[::-1]], -1)]); depth = lambda y: lerp(.050, .165, ss(-.04, .40, y))
    def bel(u, v): q = spline(np.concatenate([loop_, loop_[:1]]), u); k = 1 - .15 * (.5 - .5 * cos(v * 4 * 2 * pi)); return np.stack([q[..., 0] * k, .18 + (q[..., 1] - .18) * (1 - (1 - k) * .7), ZB + .035 - depth(q[..., 1]) * v], -1)
    add(turn(sheet('pleat', bel, np.linspace(0, 1, 27), np.linspace(0, 1, 9), 'pleat', CH, 'outfit', back=False, hem=(0, 0, 0, 0))[0], np.array([0, .18, ZB - .04])))
    board = lambda u, v, k=1.04: (lambda y, r: np.stack([(2 * u - 1) * r * k, y, ZB + .035 - depth(y) - .001], -1))(lerp(-.05, .405, v), prof(lerp(-.05, .405, v))); q = sheet('board', board, loop(7), np.r_[0, .08, .25, .45, .65, .82, .93, 1], 'oak', CH, 'outfit', .018); q = [turn(x, np.array([0, .2, 0])) if x.name == 'board' else x for x in q]; add([x for x in q if x.name != 'board_in'])
    y = np.linspace(.0, .37, 6); p = np.stack([0 * y, y, ZB + .032 - depth(y)], -1); add(sweep('bstrap', p, rbar(.030, .010, .3, 1), 'cast', CH, 'outfit', up=np.repeat([[0, .2, -1.]], 6, 0)))
    for i, y0 in enumerate((.13, .28)): x = np.linspace(-1, 1, 5); p = np.stack([x * prof(y0) * 1.02, 0 * x + y0, 0 * x + ZB + .031 - depth(y0)], -1); add(sweep(f'bcross{i}', p, rbar(.026, .009, .3, 1), 'cast', CH, 'outfit', up=np.repeat([[0, .2, -1.]], 5, 0)))
    y = np.array([.045, .13, .13, .13, .205, .28, .28, .28, .35]); x = np.array([0, -.085, 0, .085, 0, -.115, 0, .115, 0]); add(K.studs('bnut', np.stack([x, y, ZB + .022 - depth(y)], -1), np.repeat([[0, .25, -1.]], 9, 0), .0125, 'brass', CH))
    # ───── 천: 앞 앞치마 t1, 뒤 가죽 자락 t0, 허리의 갈고리 사슬 t2
    rag = lambda u, s: .030 * sin(u * 15 + s) + .022 * sin(u * 37 + 2 * s) + .016 * sin(u * 71)
    a = lambda u: lerp(pi + 1.18, pi - 1.18, u); q = K.hang(TAILS, 't0', 'pelvis', lambda u: CU(a(u), -.050, .006), lambda u: np.stack([sin(a(u)), 0 * u, cos(a(u))], -1), lambda u: .46 + rag(u, 1.), 'hide', 16, 9, .16, .030, 2.5, wide=.06, seed=.6, th=.010); add(K.drape2(b, q, TAILS[-1], lambda V: .55 + 0 * V[:, 0]))
    f = lambda u: lerp(.62, -.62, u); add(K.hang(TAILS, 't1', 'pelvis', lambda u: CU(f(u), -.058, .012), lambda u: np.stack([.4 * sin(f(u)), 0 * u, cos(f(u))], -1), lambda u: .44 - .06 * mid(u) + .4 * rag(u, 2.) * ss(.0, .1, u), 'apron', 10, 9, .10, .008, 1.5, th=.012))
    # 쇠사슬: 허리띠에 늘어진 두 줄
    for i, (a0, a1, dp) in enumerate(((.42, 1.75, .10), (-1.75, -.42, .13))): way = lambda t, a0=a0, a1=a1, dp=dp: CU(lerp(a0, a1, t), -.058, .032 + .020 * sin(pi * t)) - np.stack([0 * t, dp * 4 * t * (1 - t), 0 * t], -1); add(K.links(f'chain{i}', way, lambda t, a0=a0, a1=a1: np.stack([sin(lerp(a0, a1, t)), 0 * t, cos(lerp(a0, a1, t))], -1), .054, PV, 2.9, mat='chainm'))
    O = CU(1.95, -.060, .040); TAILS.append(('t2', 'pelvis', O, O - [0, .30, 0])); way = np.array([O + [0, .01, 0], O - [0, .06, 0], O - [0, .13, 0], O - [0, .19, 0]]); add(K.links('hookc', lambda t: spline(way, t), lambda t: np.stack([0 * t + 1, 0 * t, 0 * t + .2], -1), .054, 'tail:t2', 2.9, mat='chainm')); h = O - [0, .235, 0]; t = np.linspace(pi * .5, -pi * .95, 10); add(loft('hook', np.concatenate([[h + [0, .055, 0]], h + np.stack([0 * t, sin(t) * .042 - .012, cos(t) * .042], -1)]), lambda v: .015 * (1 - .75 * v ** 3), 'cast', 'tail:t2', 'outfit', 7, 12, up=(1, 0, 0)))
    # ───── 다리: 넙적다리 판, 무릎, 정강이, 쇠 장화
    TG, SK = M['thigh'], M['shin']; pair(shell('tasset', TG, o_ - 1.30, o_ + 1.05, lambda u: -.215 - .030 * sin(pi * u), lambda u: -.010 + .02 * sin(pi * u), .030, .012, .008, 11, 4, 'cast', {'hipUL': .85, 'pelvis': .15}, 'outfit', relief=lambda u, v, x, z: .010 * ss(.034, .004, z)))
    pair(shell('cuisse', TG, o_ - 1.5, o_ + 1.2, lambda u: -.315 + .02 * mid(u), lambda u: -.190 + 0 * u, .016, .010, .007, 11, 2, 'cast', {'hipL': 1}, 'outfit'))
    pair(shell('greave', SK, -1.75, 1.75, lambda u: -.335 + .012 * mid(u), lambda u: -.070 - .020 * mid(u), .018, .012, .008, 14, 5, 'cast', {'knL': 1}, 'outfit', relief=lambda u, v, x, z: .014 * bump(2 * u - 1, 0, .16) + .008 * ss(.030, .004, z)))
    pair(shell('knee', SK, -1.25, 1.25, lambda u: -.078 + .030 * mid(u), lambda u: .092 - .040 * mid(u), .030, .013, .008, 11, 6, 'cast', {'knHL': 1}, 'outfit', crown=.030)); O, R = frame(SK, 0., .006, .066); pair(K.studs('kneenut', O[None], R[:, 2][None], .026, 'brass', {'knHL': 1}, 'nut'))
    a = circ(18); band = lambda nm, f, y, o, r, w, mat: (lambda p, q: sweep(nm, p, r, mat, w, 'outfit', up=q - p, closed=True, dens=.8))(*(K.smooth_ring(f(a, 0 * a + y, z)) for z in (o, o + .03))); pair(band('shaft', SK, -.255, .012, rbar(.036, .012, .3, 1), {'knL': 1}, 'strap'), band('shaft2', SK, -.140, .012, rbar(.036, .012, .3, 1), {'knL': 1}, 'strap')); pair(sheet('bneck', lambda u, v: SK(u * 2 * pi + pi, lerp(-.385, -.270, v), lerp(.030, .010, v) + .005 * sin(v * 14)), loop(17), loop(5), 'boot', {'knL': 1}, 'outfit', back=False), band('bneckr', SK, -.318, .021, rod(.0095, 5), {'knL': 1}, 'strap')); pair(K.boots(b, 1.40, 1.16, .055, cap='anvil')); q = [K.bricks(f'bbuckle{i}', [(*frame(SK, .0, y, .024), (.050, .048, .012))], 'brass', {'knL': 1}, dens=.8, bev=.3) for i, y in enumerate((-.255,))]; pair(q)
    # ───── 팔: 두꺼운 쇠 토시, 팔꿈치 원반, 손등 판
    F, U, HN = M['farm'], M['uarm'], M['hand']; LA = {'elL': 1}; fl = lambda y: .016 + .032 * ss(-.24, -.05, y)
    G = lambda a, y, o=0.: F(a, y, fl(np.asarray(y, float)) + o); pair(shell('gaunt', G, o_ - pi, o_ + pi, -.292, lambda u: -.062 - .035 * cos(u * 2 * pi + pi) * 0 - .030 * abs(2 * u - 1) ** 1.5, .0, .014, .008, 20, 6, 'cast', LA, 'outfit', relief=lambda u, v, x, z: .009 * ss(.034, .004, z) + .008 * bump(np.mod(v * 3.2, 1), .5, .10) * ss(.96, .85, v) * ss(.0, .12, v)))
    pair(band('gring', G, -.285, .014, rbar(.030, .014, .35, 1), LA, 'brass')); O, R = frame(F, o_ + pi * .92, .000, .034); pair(revolve('elbow', [(.062, -.03), (.064, .0), (.054, .012), (.040, .014), (.036, .022), (.018, .030), (.0004, .032)], O, rv(R), 'cast', {'elHL': 1}, 'outfit', 16))
    pair(shell('hand', HN, o_ - 1.05, o_ + .95, lambda u: -.094 - .008 * sin(pi * u), -.002, .010, .009, .006, 9, 4, 'cast', {'wrL': 1}, 'outfit', relief=lambda u, v, x, z: .006 * abs(sin(u * 4 * pi)) ** .6 * (1 - ss(.10, .30, v))))
    k = np.linspace(-.215, -.075, 3); pair(K.studs('armnut', G(0 * k + o_, k, .015), G(0 * k + o_, k, .05) - G(0 * k + o_, k, .015), .0125, 'brass', LA))
    pair(shell('rere', U, o_ - 1.35, o_ + 1.35, lambda u: -.255 + .02 * mid(u), lambda u: -.150 - .02 * mid(u), .018, .012, .007, 10, 3, 'cast', {'shL': 1}, 'outfit', relief=lambda u, v, x, z: .009 * ss(.03, .004, z)))
    # ───── 단조 망치: 앞은 넓은 때림면, 뒤는 쐐기
    O, R, r = K.grip(b, 'R', .07, -.05); L_ = .605; at = lambda s, x=0., z=0.: O + R @ np.array([x, s, z]); add(K.haft('haft', O, R, -.172, L_ + .10, lambda v: .0225 + .008 * bump(v, .0, .06) + .006 * v, HR, 'cast', wrap='strap', n=10, bands=(-.156, .16, .29, .42), band='brass', hold=.080))
    HX = axes(R[:, 2], R[:, 1]); hp = [(.0004, .270), (.104, .270), (.124, .250), (.126, .150), (.112, .130), (.088, .112), (.086, .070), (.104, .056), (.104, -.056), (.088, -.070), (.096, -.084)]; add(revolve('hammer', hp, at(L_), HX, 'hammer', HR, 'outfit', 24, sq=.42, dens=1.25))
    def peen(u, v): c = at(L_) - R[:, 2] * lerp(.076, .260, v)[..., None] if np.ndim(v) else 0; a = u * 2 * pi; w = lerp(.098, .122, v); h = lerp(.098, .014, v ** .85); k = (abs(cos(a)) ** 5 + abs(sin(a)) ** 5) ** (-1 / 5); return c + (cos(a) * k * w)[..., None] * R[:, 0] + (sin(a) * k * h)[..., None] * R[:, 1]
    q = turn(sheet('peen', peen, np.linspace(0, 1, 21), np.r_[0, .25, .5, .75, .94, 1], 'hammer', HR, 'outfit', back=False, hem=(0, 0, 0, 0))[0], at(L_, z=-.12)); add(q); e = sheet('peenend', lambda u, v: at(L_, z=-.2595) + ((2 * u - 1) * .119)[..., None] * R[:, 0] + ((2 * v - 1) * .013)[..., None] * R[:, 1], loop(3), loop(2), 'hammer', HR, 'outfit', back=False, hem=(0, 0, 0, 0))[0]; add(turn(e, at(L_)))
    for s in (1, -1): add(K.bricks('cheekp%d' % (s > 0), [(at(L_, .092 * s), np.stack([-R[:, 2] * s, R[:, 1], R[:, 0] * s], 1), (.124, .140, .022))], 'brass', HR, dens=.8, bev=.3), K.studs('hnut%d' % (s > 0), np.array([at(L_ + y, .113 * s, z) for y in (-.038, .038) for z in (-.036, .036)]), np.repeat(R[:, 0][None] * s, 4, 0), .0105, 'cast', HR, 'nut'))
    add(K.horn('hcap', [at(L_ + .096), at(L_ + .120), at(L_ + .170)], .040, 'cast', HR, 8, 3, up=R[:, 0], pw=.8)); S['hammer'] = (at(L_), R)
    S['P'] = P; return K.one(P)

MATS = K.MATS + ('cast', 'castg', 'melt', 'hearth', 'bar', 'slag', 'crucible', 'hammer', 'eyes', 'mouth', 'hot', 'flue', 'anvil', 'oak', 'pleat', 'hide', 'apron', 'chainm')
def cracks(P, f=9., w=.055, seed=3):
    """갈라진 틈 0~1: 잡음의 등고선이라 이어진 가는 줄이 된다"""
    q = fbm(P + .03 * (fbm(P, 24, 3, 9) - .5)[..., None], f, 3, seed); return ss(w, w * .25, abs(q - .5) * 2)
def cast(c, base=.060, glow=0., ash=1., **o):
    """그을린 주철: 거친 모래 거푸집 면, 닳은 모서리, 윗면의 재, 열이 닿는 곳의 달아오른 틈"""
    P, ao = c['P'], c['ao']; q = K.metal(c, **{**dict(base=base, tint=(1., .95, .92), edge=.34, rough=.52, rust=.16, dent=1.5), **o}); g = fbm(P, 95, 3, 14); q['h'] = q['h'] + .0011 * (g - .5); q['col'] = q['col'] * (.72 + .56 * g)[..., None]
    a = ash * ss(.55, 1., c['N'][..., 1]) * ss(.46, .66, fbm(P, 16, 4, 31)) * .40; q['col'] = K.mix(q['col'], K.rgb(.17, .155, .145), a); q['rough'] = lerp(q['rough'], .95, a); q['metal'] = q['metal'] * (1 - .8 * a)
    if np.ndim(glow) or glow: k = cracks(P, 9., .10) * ss(.0, .6, glow); q['emi'] = heat(.92 * k) + heat(.40 * glow ** 2.); q['h'] = q['h'] - .003 * k; q['col'] = q['col'] * (1 - .8 * k)[..., None]
    return q
def cells(P, f, seed=0):
    """갈라진 판 무늬: (가장 가까운 칸의 경계까지 거리 0~, 칸마다 다른 값 0~1)"""
    X = P * f + .35 * (np.stack([fbm(P, f * 1.6, 2, seed + i) for i in range(3)], -1) - .5); i0 = np.floor(X).astype(np.int64); d1 = np.full(X.shape[:-1], 9.); d2 = d1.copy(); v = d1 * 0
    for o in np.ndindex(3, 3, 3):
        q = i0 + np.array(o) - 1; h = [kit_h(q[..., 0] + 31 * s, q[..., 1] + seed, q[..., 2] + 17 * s) for s in range(3)]; d = np.linalg.norm(q + np.stack(h, -1) - X, axis=-1); near = d < d1; d2 = np.where(near, d1, np.minimum(d2, d)); v = np.where(near, h[1], v); d1 = np.where(near, d, d1)
    return d2 - d1, v
def melt(c):
    """쇳물: 식어 검어진 껍질 판과 그 사이의 밝은 쇳물. 화덕 안은 아래로 갈수록 밝다"""
    P = c['P']; e, v = cells(P * [1, 1, 1.4], 17., 4); n = fbm(P, 30, 3, 8); deep = ss(.40, .10, P[..., 1]) * (P[..., 2] > .12) * (abs(P[..., 0]) < .16) ; crack = ss(.34, .05, e + .16 * (n - .5)); plate = 1 - crack; t = clamp(np.maximum(.95 * crack, .20 + .34 * v * n * 2 + .55 * deep * (.6 + .8 * n)))
    return dict(col=K.rgb(.040, .017, .010) * (.6 + .8 * n)[..., None], rough=.45 + .4 * plate, metal=0 * n, h=.006 * plate + .002 * n, emi=heat(t) * (.25 + .60 * t)[..., None])
def material(mt, c, m):
    P, z = c['P'], 0 * c['d']; b = S['b']; X = P * [1, 1, 1]
    if mt == 'cast': return cast(c, rivet=.052)
    if mt == 'castg':                                                       # 화덕 문 둘레는 달아올라 갈라졌다
        d = np.maximum(np.maximum(abs(P[..., 0]) - .10, 0) ** 2 + np.maximum(abs(P[..., 1] - .235) - .10, 0) ** 2, 0) ** .5 + 9. * (P[..., 2] < .06); return cast(c, glow=ss(.115, .02, d + .05 * (fbm(P, 13, 3, 5) - .5)))
    if mt == 'anvil': q = cast(c, .17, ash=.3, edge=.7, rough=.36, rust=.1); return q
    if mt == 'chainm': return cast(c, .11, ash=0., edge=.5, rust=.35, border=False)
    if mt == 'flue': n = fbm(P, 20, 3, 4); q = cast(c, .065, ash=.5, rust=.42, border=False); k = ss(.66, .86, c['v'] + .16 * (n - .5)); q['emi'] = heat(.62 * k * (.5 + n)) * k[..., None] * .8; return q
    if mt == 'bar':                                                         # 창살: 쇳물 쪽(아래)이 달아오른다
        q = cast(c, .055, ash=0., border=False); k = ss(.62, -.05, c['v']) if c['H'].max() > 0 else z; k = k * (.65 + .6 * (fbm(P, 28, 3, 4) - .3)) * (P[..., 2] < 9); q['emi'] = heat(.55 * k) * k[..., None] * .8; return q
    if mt == 'melt': return melt(c)
    if mt == 'hearth': n = fbm(P, 22, 3, 6); t = clamp((.52 + .7 * (n - .5)) * (.35 + .65 * ss(.52, .46, P[..., 1]))); return dict(col=K.rgb(.03, .014, .010) + 0 * P, rough=z + .8, metal=z, h=.003 * n, emi=heat(t) * .6)
    if mt == 'hot': n = fbm(P, 30, 3, 6); t = clamp(.58 + .8 * (n - .5)); return dict(col=K.rgb(.05, .02, .012) + 0 * P, rough=z + .5, metal=z, h=.002 * n, emi=heat(t) * .9)
    if mt == 'slag':                                                        # 굳은 쇳물: 겉은 재빛, 갈라진 틈과 위쪽은 아직 붉다
        n = fbm(P, 30, 4, 7); k = np.maximum(cracks(P, 17., .16, 5), .75 * ss(.40, .0, c['v'])) * ss(1.05, .55, c['v'] * .8 + .2 * n); col = K.mix(K.rgb(.030, .026, .025) + 0 * P, K.rgb(.13, .115, .105), ss(.45, .75, n)); t = clamp(k * (.55 + .6 * n)); return dict(col=col * (.5 + .5 * c['ao'])[..., None], rough=.50 + .35 * n, metal=.35 + z, h=.0045 * n - .003 * k, emi=heat(.95 * t) * t[..., None])
    if mt == 'crucible':                                                    # 흑연 섞인 붉은 도가니 흙. 입 쪽은 달아올랐다
        n = fbm(P, 14, 4, 3); g = fbm(P, 70, 3, 5); q = K._coral(c, (.215, .092, .060)); y = c['v']; col = K.mix(K.rgb(.215, .092, .060) * (.55 + .9 * n)[..., None], K.rgb(.045, .036, .033), ss(.42, .68, fbm(P * [1, .5, 1], 9, 4, 6))); k = ss(.53, .66, y + .16 * (n - .5)) * (.55 + .9 * n * ss(.75, .45, g)); q['col'] = col * (.4 + .6 * c['ao'])[..., None]; q['h'] = .004 * n + .001 * g; q['rough'] = .80 + .15 * g; q['emi'] = heat(.50 * k * (.5 + n)) * k[..., None]; return q
    if mt == 'hammer':
        O, R = S['hammer']; s = (P - O) @ R[:, 2]; n = fbm(P, 18, 4, 5); t = clamp(np.where(s > 0, ss(.02, .215, s), .80 * ss(-.05, -.215, s)) + .55 * (n - .5)); crust = ss(.50, .62, fbm(P, 20, 4, 12)); q = cast(c, .075, ash=0., edge=.4, border=False); e = np.maximum(t * (1 - .72 * crust), .9 * t * cracks(P, 13., .10, 5)); q['emi'] = heat(.86 * e) * (.15 + .65 * e)[..., None]; q['h'] = q['h'] + .004 * crust * t; q['metal'] = q['metal'] * (1 - .8 * t); q['col'] = q['col'] * (1 - .5 * t)[..., None]; return q
    if mt == 'eyes':                                                        # 검은 틈 속의 두 불덩이
        a = np.arctan2(P[..., 0], P[..., 2] - ZH); y = P[..., 1]; k = np.exp(-((abs(a) - .40) / .25) ** 4); n = fbm(P, 40, 3, 5); core = np.exp(-(((abs(a) - .36) / .12) ** 2 + ((y - .634 - .02 * (abs(a) - .4)) / .013) ** 2)); t = clamp(.55 * k * (.6 + .7 * n) + .75 * core); return dict(col=K.rgb(.012, .007, .005) + 0 * P, rough=z + .6, metal=z, h=z, emi=heat(t) * clamp(t * 1.5)[..., None])
    if mt == 'mouth': n = fbm(P, 26, 3, 5); t = clamp(.70 * ss(1.05, .0, c['v']) + .4 * (n - .4)); return dict(col=K.rgb(.02, .010, .007) + 0 * P, rough=z + .7, metal=z, h=z, emi=heat(t) * .85)
    if mt == 'brass': return K.material(mt, c, ACC, base=.36, tint=(1, .56, .20), verd=.0, rust=.18, rough=.36, edge=.85)
    if mt == 'oak': x = P[..., 0]; g = fbm(P * [30, 2.2, 30], 1., 4, 4); pl = abs(np.mod(x / .058 + .5, 1) - .5) * .058; k = ss(.0035, .0015, pl); col = K.rgb(.115, .058, .028) * (.40 + 1.2 * g)[..., None]; col = K.mix(col, K.rgb(.014, .010, .008), np.maximum(k, ss(.55, .80, fbm(P, 8, 4, 9)) * .75)); return dict(col=col * (.4 + .6 * c['ao'])[..., None], rough=.72 + .2 * g, metal=z, h=.003 * g - .004 * k)
    if mt == 'pleat': w = .5 - .5 * cos(c['v'] * 4 * 2 * pi); q = K.tanned(c, (.120, .058, .030), .58, False); q['col'] = q['col'] * (1.25 - .95 * w)[..., None]; return q
    if mt == 'canvas': q = K.material(mt, c, ACC, tint=(.085, .062, .050)); d = (P - b.B['shL'].p) @ b.B['shL'].R; s = abs(sin(np.where(P[..., 0] > .24, d[..., 1], P[..., 1]) / .030 * pi)) ** .5; q['h'] = q['h'] + .0055 * s; q['col'] = q['col'] * (.45 + .70 * s)[..., None]; return q
    if mt in ('apron', 'hide'):                                             # 두꺼운 작업 가죽: 불똥 구멍과 그을린 아랫단, 아직 타는 끝
        q = K.tanned(c, (.150, .062, .028) if mt == 'apron' else (.075, .042, .028), .55); e = ss(.52, 1.02, c['v'] + .5 * (fbm(P, 12, 4, 8) - .5)); q['col'] = K.mix(q['col'], K.rgb(.012, .010, .009), e * .92); q['rough'] = lerp(q['rough'], .92, e); _, w_, a_ = K.cells(P, 21, 6); a_ = a_ / 21; r_ = .0035 + .0075 * (w_ - .45); sp = ss(r_ + .0014, r_ - .0006, a_) * (w_ > .45) * (c['d'] > .02); q['col'] = K.mix(q['col'], K.rgb(.016, .011, .009), np.exp(-(np.maximum(a_ - r_, 0) / .006) ** 2) * (w_ > .45) * .75); q['col'] = K.mix(q['col'], K.rgb(.010, .008, .007), sp); q['h'] = q['h'] - .002 * sp
        if mt == 'apron':                                                   # 가장자리에 덧댄 띠와 가로 이음, 그 위의 못
            s, t, L, H = c['su'], c['sv'], c['L'], c['H']; x = np.minimum(s, L - s); bd = np.maximum(ss(.034, .031, x), np.maximum(ss(.026, .023, abs(t - .045)), ss(.017, .014, abs(t - .235)))) * (c['inn'] < .5); q['col'] = K.mix(q['col'], K.rgb(.040, .024, .017) * (.6 + .8 * fbm(P, 22, 3, 4))[..., None], bd * .9); q['h'] = q['h'] + .0035 * bd
            r = np.where(abs(t - .235) < .03, np.hypot(np.mod(s, .046) - .023, t - .235), np.where(t < .08, np.hypot(np.mod(s, .046) - .023, t - .045), np.hypot(x - .017, np.mod(t, .055) - .0275))); g = ss(.0095, .0075, r) * bd; q['col'] = K.mix(q['col'], K.rgb(.42, .22, .075), g); q['metal'] = np.maximum(q['metal'], g); q['rough'] = lerp(q['rough'], .34, g); q['h'] = q['h'] + .005 * np.sqrt(clamp(1 - (r / .0095) ** 2)) * bd
        if mt == 'hide':                                                    # 세 폭을 이어 붙인 자리의 두 줄 박음질, 윗단의 못
            s, t, L = c['su'], c['sv'], c['L']; x = np.minimum(abs(s - L * .33), abs(s - L * .67)); g = np.exp(-(x / .0045) ** 2); st = np.exp(-((x - .015) / .0036) ** 2) * ss(.25, .45, np.mod(t / .024, 1)); q['h'] = q['h'] - .0035 * g + .0022 * st + .0022 * ss(.0, .004, x) * ss(.028, .020, x); q['col'] = K.mix(K.mix(q['col'], K.rgb(.010, .007, .006), g * .9), K.rgb(.30, .19, .10), st * .8 * (1 - e)); r = np.hypot(np.mod(s, .048) - .024, t - .040); g = ss(.0095, .0075, r) * (c['inn'] < .5); q['col'] = K.mix(q['col'], K.rgb(.42, .22, .075), g); q['metal'] = np.maximum(q['metal'], g); q['rough'] = lerp(q['rough'], .34, g); q['h'] = q['h'] + .005 * np.sqrt(clamp(1 - (r / .0095) ** 2)) * (c['inn'] < .5)
        k = ss(.020, .002, c['d'] + .022 * (fbm(P, 30, 3, 5) - .5)) * ss(.90, .97, c['v']); q['emi'] = heat(.72 * k) * k[..., None]; return q
    if mt == 'strap': return K.material(mt, c, ACC, tint=(.060, .036, .024))
    return K.material(mt, c, ACC)

def finish(out, c, pid, parts, m):
    """부품 고유의 그림: 옆구리의 통풍 틈, 정강이와 어깨의 달아오른 홈"""
    name = np.array([p.name for p in parts]); sel = lambda *q: np.isin(pid, [i for i, x in enumerate(name) if x in q]); P, u, v = c['P'], c['u'], c['v']; n = fbm(P, 24, 3, 2)
    def slot(k, x, y, w, h, e=.8):                                          # 둥근 틈: 테두리 턱과 안쪽 불빛
        d = np.hypot(np.maximum(abs(x) - w + h, 0), y) - h; g = np.where(k, ss(.0012, -.0016, d), 0); lp = np.where(k, np.exp(-((d - .0055) / .0035) ** 2), 0); out['h'] += .0035 * lp - .005 * g; out['col'] = K.mix(out['col'], K.rgb(.02, .010, .007), g); out['metal'] *= 1 - g; out['emi'] = np.where(g[..., None] > .01, heat(e * (.75 + .6 * (n - .4))) * g[..., None], out['emi'])
    a = np.arctan2(P[..., 0], P[..., 2] - .018); k = sel('hull')
    for i in range(4): slot(k, (abs(a) - 1.95) * .235, P[..., 1] - (.135 + .052 * i), .072, .0095)
    k = sel('greave'); y = c['sv']; x = c['su'] - c['L'] / 2
    for i in range(3): slot(k, abs(x) - .046, y - (.120 + .036 * i) - .35 * (abs(x) - .046), .026, .0062, .7)
    # 황동 목 테: 톱니처럼 파인 홈과 두 줄 새김. 문틀에도 같은 줄
    k = sel('collar'); y = c['sv'] - .138; t = (np.mod(u * 30, 1) - .5) * .040; d = np.hypot(np.maximum(abs(y) - .009, 0), t); g = np.where(k, ss(.0062, .0036, d), 0); l = np.where(k, np.exp(-((abs(y) - .021) / .0022) ** 2), 0); out['h'] -= .0040 * g + .0018 * l; out['col'] = K.mix(out['col'], K.rgb(.014, .008, .005), np.maximum(g, l * .7))
    k = sel('tasset'); x = c['su'] - c['L'] / 2
    for i in range(2): slot(k, x - .02, c['sv'] - (.075 + .036 * i), .048, .0068, .65)
