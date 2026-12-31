"""카이론 '뇌명의 심판': 헬과 손잡은 경찰청장. 재판도 없이 벼락으로 판결을 내린다. 짙은 남색 법랑 갑옷과 법복, 은으로 굳은 가발과 금빛 얼굴 가면, 도자기 애자를 쌓은 어깨, 등 뒤에서 도는 코일 고리, 번개 날의 창(밑동은 의사봉).
왼가슴의 금배지는 카르돈이 칼로 그은 은배지와 같은 틀에서 나왔다(kardon.badge). 어깨에는 금술 견장, 깃에는 별 셋, 오른가슴에는 금줄 훈장끈
고리는 spinA(바깥), spinB(안쪽) 뼈에 붙어 게임에서 서로 반대로 돈다"""
import numpy as np
import bosskit as K
from bosskit import axes, bump, frame, lin, loft, loop, oval, ring, rod, rv, shell, turn
from kardon import badge, badgeart, seat
from kit import *
from mathutils.geometry import tessellate_polygon
import skin as skinlib
spec, W, BONES = K.shape('lord')
SIZE, SKINSIZE, HALF, WEBP = 1536, 64, ('orm',), 78
ACC = lin(0xffe95a); AMB = np.array([1., .56, .045]); TAILS = []; HAIR = (.02, .02, .02); IRIS = (.8, .7, .2); EMIT = {'outfit': 2., 'skin': 1}; LOOSE = ('cloth_', 'halo', 'inner', 'pan', 'scale'); FAR = .17; PORTRAIT = (.655, 20, -.08, 20, .6)
HN = unit(np.array([0., .10, -1.])); HR_ = axes(HN)[:, [0, 2, 1]] * [1, -1, 1]; HO = np.array([0, .505, -.315]); HI = HO - HN * .040      # 고리의 축, 틀, 중심
EXTRA = [('spinA', 'chest', HO, HR_), ('spinB', 'chest', HI, HR_)]
ZC = .024; S = {}; BR = .069      # 금배지의 반 너비

def face(b): return K.noface(b)
def under(b):
    s, g = K.thick(b, .010, relax=14, mat='robe', fold=.010, k=.34), K.mitts(b, .0045, .26)
    j = b.B['shL']; arm = lambda V: (V[:, 0] > .19) & (((V - j.p) @ j.R)[:, 1] < .02); k = K.cull(s[0], S['cover'], .10, arm); s[1].F = k.F[:, ::-1].copy(); K.tally(S['P'] + s + g); return s + g

def bolt(name, poly, O, X, Y, th, inset, W, face_='bolt', edge_='boltedge'):
    """납작한 번개 날: 바깥 윤곽은 날카롭고 안쪽 면은 빛난다. poly (n,2) 는 반시계 방향, X 폭 Y 길이"""
    q = np.asarray(poly, float); n = len(q); Z = np.cross(X, Y); e = unit(np.roll(q, -1, 0) - q); nn = np.stack([-e[:, 1], e[:, 0]], -1); a, b_ = np.roll(nn, 1, 0), nn; m = (a + b_) / (1 + np.sum(a * b_, -1, keepdims=True) + .12); m = m * np.minimum(1, 2.6 / np.linalg.norm(m, axis=-1, keepdims=True)); I_ = q + m * inset; at = lambda p, z: O + np.outer(p[:, 0], X) + np.outer(p[:, 1], Y) + Z * z; w = np.ptp(q[:, 0]) + .01
    T = np.array(tessellate_polygon([[Vector((*p, 0)) for p in I_]])); g = np.cross(np.c_[I_[T[:, 1]] - I_[T[:, 0]], 0 * T[:, 0]], np.c_[I_[T[:, 2]] - I_[T[:, 0]], 0 * T[:, 0]])[:, 2]; T[g < 0] = T[g < 0][:, ::-1]
    V = np.concatenate([at(I_, th), at(I_, -th)]); F = np.concatenate([T, T[:, ::-1] + n]); uv = np.concatenate([I_, I_ * [-1, 1] + [w, 0]]); s = np.ptp(q[:, 1]); P1 = Part(name, V, F, uv, face_, W, 'outfit', 1.3, None, dict(d=np.full(2 * n, .05), u=np.tile(I_[:, 0], 2), v=np.tile(I_[:, 1] / s, 2)), np.repeat([Z, -Z], n, 0))
    V, N, uv, F, d = [], [], [], [], []; x0 = y0 = 0.
    for z in (th, -th):
        A, B_ = at(q, 0), at(I_, z)
        for i in range(n):
            j = (i + 1) % n; p = [A[i], A[j], B_[j], B_[i]]; m_ = unit(np.cross(p[1] - p[0], p[2] - p[0] + (p[3] - p[0]))); L = np.linalg.norm(p[1] - p[0]); k = len(V); f = [(k, k + 1, k + 2), (k, k + 2, k + 3)]
            if m_ @ (Z * z) < 0: m_ = -m_; f = [t[::-1] for t in f]
            V += p; N += [m_] * 4; F += f; xa, xb = (x0, x0 + L) if z > 0 else (x0 + L, x0); uv += [(xa, y0), (xb, y0), (xb, y0 + .02), (xa, y0 + .02)]; d += [0., 0., .012, .012]; x0 += L + .006
            if x0 > .55 * s: x0 = 0.; y0 += .026      # 긴 띠 하나는 텍스처 자리를 망치므로 여러 줄로 접는다
    return [P1, Part(name + 'e', np.array(V), np.array(F), np.array(uv), edge_, W, 'outfit', .8, None, dict(d=np.array(d), u=np.zeros(len(V)), v=np.array(d) / .012), np.array(N))]
BOLT = np.array([(-.026, 0), (.026, 0), (.074, .205), (.026, .188), (.098, .420), (.048, .398), (.026, .700), (-.050, .318), (.004, .342), (-.088, .118), (-.034, .140)])

def build(b):
    K.tailbones(b, 5); M, B = b.M, b.B; TAILS.clear(); P, add, pair = K.bag(); rng = np.random.default_rng(8); S['b'] = b; I = np.eye(3); o_ = pi / 2; T = M['torso2']; CH, HD, PV, HR = {'chest': 1}, {'head': 1}, {'pelvis': 1}, {'wrR': 1}
    mid = lambda u: (2 * u - 1) ** 2; circ = lambda n: np.linspace(0, 2 * pi, n, endpoint=False); up_ = lambda f, a, y, o: f(a, y, o + .03) - f(a, y, o)
    # ───── 흉갑과 허리
    CU = oval([(-.12, .180, .180, .140, .124), (-.04, .170, .170, .136, .122), (.03, .158, .158, .134, .116), (.10, .156, .156, .140, .116), (.17, .172, .172, .152, .126), (.24, .200, .200, .168, .136), (.31, .222, .222, .168, .136), (.37, .220, .220, .152, .128), (.43, .190, .190, .118, .112), (.49, .16, .16, .10, .10)], 2.35, c=T.c, body=T, pad=.016); S['CU'] = CU
    tp = lambda a: .418 - .022 * bump(a, 0, .5); lo = lambda a: .098 - .036 * bump(a, 0, .42) + .010 * abs(sin(a)); w_ = lambda f: (lambda u: f(lerp(-pi, pi, u))); cu = panel('cuir', CU, -pi, pi, w_(lo), w_(tp), -.002, .014, .007, 34, 9, 'enamel', CH, 'outfit', relief=lambda u, v, x, z: (lambda a: .022 * bump(abs(a), .62, .36) * bump(v, .66, .22) + .012 * bump(a, 0, .10) * ss(.9, .5, v) + .010 * bump(abs(abs(a) - pi), .55, .3) * bump(v, .6, .3))(lerp(-pi, pi, u))); add(cu); S['cover'] = [cu]
    a = circ(44); add(K.rim('cuirlo', CU(a, lo(a) + .004, .014), up_(CU, a, lo(a) + .004, .014), .0092, 'gold', CH, k=5))
    for s in (1, -1):                                                        # 가슴의 금테: 겨드랑이에서 명치로 모이는 두 줄
        for i, (a0, y0, a1, y1) in enumerate(((1.25, .345, .03, .160), (1.38, .262, .0, .078))): t = loop(13); a = s * lerp(a0, a1, t); y = lerp(y0, y1, t ** 1.25); add(sweep(f'trimc{i}{"LR"[s < 0]}', CU(a, y, .012 + .022 * bump(abs(a), .62, .36) * bump((y - .09) / .32, .66, .22)), rbar(.015, .009, .3, 1), 'gold', CH, 'outfit', up=up_(CU, a, y, .02)))
    for i in range(3): add(panel(f'lame{i}', CU, -pi, pi, lambda u, i=i: .052 - .038 * i - .010 * bump(2 * u - 1, 0, .18), lambda u, i=i: .104 - .038 * i, -.006 - .003 * i + .004 * (i == 2), .009, .005, 22, 1, 'gold' if i == 1 else 'enamel', {'spine': [.75, .9, .45][i], 'chest': [.25, 0, 0][i], 'pelvis': [0, .1, .55][i]}, 'outfit', gap=.010, relief=lambda u, v, x, z: .006 * ss(.022, .004, z)))
    a = circ(34); y = -.040 - .014 * cos(a); p = CU(a, y, .006); add(sweep('belt', p, rbar(.060, .013, .35, 1), 'gold', PV, 'outfit', up=up_(CU, a, y, .006), closed=True)); O, R = frame(CU, 0., -.054, .016); add(revolve('buckle', [(.072, -.016), (.078, .002), (.076, .012), (.066, .016), (.060, .010)], O, rv(R), 'gold', PV, 'outfit', 26), K.disc('scaled', O + R[:, 2] * .006, R, .064, .008, 'scale', PV, 24, dens=1.6))
    # ───── 심장, 법복의 흰 목장식(밴드), 멍에와 세운 깃
    O, R = frame(CU, 0., .236, .020); add(bolt('hbolt', np.array([(-.074, .030), (-.046, -.052), (0, -.092), (.046, -.052), (.074, .030), (.050, .070), (0, .084), (-.050, .070)]), O - R[:, 2] * .002, R[:, 0], R[:, 1], .014, .014, CH, 'enamel', 'gold'), K.heart('heart', O + R[:, 2] * .012, R, .044, CH, 'gold'))
    def band(u, v, s): x = s * (.034 + .020 * v) + (u - .5) * (.052 + .022 * v); y = .462 - .128 * v; a = np.arctan2(x, .15); p = CU(a, y, .050 - .020 * v); return p * [0, 1, 1] + x[..., None] * np.array([1., 0, 0]) + np.array([0, 0, .0030]) * cos(u * 2 * 2 * pi)[..., None]
    for s in (1, -1): add(sheet('band%d' % (s > 0), lambda u, v, s=s: band(u, v, s), loop(9), loop(4), 'linen', CH, 'outfit', .008))
    add(K.bricks('bandk', [(CU(0., .452, .052), np.eye(3), (.062, .030, .024))], 'gold', CH, bev=.35))
    D, C0 = M['mantle'], np.array([0, .30, 0]); RC, YC = .142, .478; edge = lambda a: 1.02 + .10 * abs(cos(a)) ** 1.5
    def Y(a, v, o=0.):
        a, v, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(v, float), np.asarray(o, float)); t = lerp(np.arctan2(RC, YC - .30), edge(a), v); d = np.stack([sin(a) * sin(t), cos(t), cos(a) * sin(t)], -1); body = np.linalg.norm(D(-a, t) - C0, axis=-1) + .016; h = C0 + d * body[..., None]; hr = np.linalg.norm(CU(a, np.minimum(h[..., 1], .45), .018) - C0, axis=-1); r = np.maximum(body, np.where(h[..., 1] < .43, np.minimum(hr, body + .08), 0)); r = lerp(np.maximum(np.hypot(RC, YC - .30), body), r, ss(0, .45, v)) + o; return C0 + d * r[..., None]
    def cw(p): w = np.zeros((len(p.V), len(b.names))); k = ss(.17, .27, abs(p.V[:, 0])) * .5; w[:, b.ix['chest']] = 1 - k; w[:, b.ix['clL']] = k * (p.V[:, 0] > 0); w[:, b.ix['clR']] = k * (p.V[:, 0] <= 0); p.W = w; return p
    yoke = cw(panel('yoke', Y, -pi, pi, 1., .02, .0, .010, .006, 34, 5, 'enamel', CH, 'outfit', gap=.010)); S['cover'].append(yoke); a = circ(42); add(yoke, cw(K.rim('yokerim', Y(a, 0 * a + .985, .006), Y(a, 0 * a + .985, .05) - Y(a, 0 * a + .985, .006), .0088, 'gold', CH, k=5)))
    # ───── 왼가슴의 금배지와 오른가슴의 훈장끈. 흉갑과 멍에, 금테의 겉에 얹는다
    L_ = [p for p in P if p.name == 'cuir' or p.name[:4] in ('yoke', 'trim')]; of_ = np.cumsum([0] + [len(p.V) for p in L_]); skin_ = bvh(np.concatenate([p.V for p in L_]), np.concatenate([p.F + o for p, o in zip(L_, of_)])); O, R = seat(skin_, [.147, .318, .16], [.50, .10, 1.], BR); add(badge('badge', O + R[:, 2] * BR * .17, R, BR, CH, 'badge', back='black', dens=2.2))
    def laid(pts, off, n, hide=0):                                                   # 겉면을 따라 늘어진 길. hide 면 끝을 흰 목장식 밑으로 넣는다
        q = spline(np.asarray(pts, float), loop(n)); d = unit(q * [1, 0, 1] + [0, 0, .02]); X = np.array([(lambda h: np.array(h[0]) if h[0] is not None else x)(skin_.ray_cast(Vector(x + e * .5), Vector(-e), .6)) for x, e in zip(q, d)]); return blur(X, 0, 1.2) + d * (off * (1 - .9 * ss(.86, 1, loop(n)) * hide))[:, None]
    up = np.array([0, 0, 1.]); K0, K1 = [-.186, .386, .12], [-.044, .392, .16]
    for i, (dy, x, r, off, n) in enumerate(((.118, -.150, .0105, .013, 20), (.082, -.142, .0085, .016, 18), (.150, -.166, .0070, .013, 20))): add(loft(f'cord{i}', laid([K0, [-.196, .386 - dy * .55, .12], [x, .384 - dy, .15], [-.096, .384 - dy * .72, .16], K1], off, n, 1), r, 'bullion', CH, 'outfit', 6, n, up=up))
    add(revolve('cordk', [(.0004, .016), (.012, .013), (.019, .004), (.019, -.006), (.012, -.014), (.0004, -.016)], laid([K0, K0, K0], .012, 3)[1], axes([-.5, .1, .8]), 'gold', CH, 'outfit', 9))
    for i, (x, l, r) in enumerate(((-.176, .120, .0075), (-.196, .096, .0075))):      # 끈 끝의 쇠 꼭지
        p = laid([[x + .006, .372, .12], [x, .372 - l * .5, .12], [x - .002, .372 - l, .12]], .020, 7); e = unit(p[-1] - p[-2]); add(loft(f'cordt{i}', p, r, 'bullion', CH, 'outfit', 5, 6, up=up), revolve(f'aglet{i}', [(.0110, -.004), (.0125, .004), (.0100, .010), (.0105, .036), (.0070, .046), (.0004, .054)], p[-1], axes(e), 'gold', CH, 'outfit', 8))
    CA = .62; cr = lambda v: .142 + .052 * v ** 1.6; ch = lambda u: .098 + .040 * ss(.0, .5, 1 - abs(2 * u - 1)); cf = lambda u, v, o=0.: (lambda a, r: np.stack([sin(a) * r, .458 + ch(u) * v, ZC - .004 + cos(a) * r], -1))(lerp(CA + .16 * v, 2 * pi - CA - .16 * v, u), cr(v) + o)
    q = sheet('collar', lambda u, v: cf(u, v), loop(27), loop(5), 'enamel', CH, 'outfit', .008); add(q); e = np.concatenate([[(0., v) for v in loop(4)[:-1]], [(u, 1.) for u in loop(23)], [(1., v) for v in loop(4)[::-1][1:]]]); p = cf(e[:, 0], e[:, 1]); c = np.array([0, .50, ZC]); add(K.rim('collarrim', p, (p - c) * [1, 0, 1] + [0, .02, 0], .0088, 'gold', CH, closed=False, k=5))
    q = np.arange(10) * pi / 5 + pi / 2; star = np.stack([cos(q), sin(q)], -1) * np.where(np.arange(10) % 2, .45, 1.)[:, None] * .0215      # 옷깃의 별 셋
    for i, u_ in enumerate((.062, .114, .166)):
        for s_ in (1, -1): f_ = lambda u, v, o=.004: cf(np.array(u), np.array(v), o); u = u_ if s_ > 0 else 1 - u_; O = f_(u, .50); Y_ = unit(f_(u, .52) - f_(u, .48)); X_ = unit(np.cross(Y_, O * [1, 0, 1] - [0, 0, ZC])); add(bolt(f'star{i}{"LR"[s_ < 0]}', star, O, X_, Y_, .008, .006, CH, 'boltedge', 'boltedge'))
    add(revolve('gorget', [(.098, .430), (.104, .500), (.098, .555)], np.array([0, 0, .016]), I, 'robe', {'neck': .5, 'chest': .5}, 'outfit', 18))
    # ───── 머리: 금빛 얼굴, 은빛 가발, 피뢰침 관
    HC = np.array([0, .635, .035]); K_ = 1.16; big = lambda X: HC + (X - HC) * K_ + [0, 0, .004]
    m = skinlib.cut(b, lambda f: (lambda c: c[2] > .030 and .532 < c[1] < .722 and abs(c[0]) < .080)(b.V[f].mean(0)), .002, 'mask', 'outfit', 'mask', half=False, dens=1.3); m = K.thin(m, .15); m.V = big(m.V); m.W = HD; m.uv = m.uv * K_; add(m)
    e = S['eye'] = big(b.V[np.unique(np.concatenate([b.H['F'][i] for i, q in enumerate(b.H['FG']) if q == 'helper-l-eye']))].mean(0)); pair(K.scatter('eyeb', revolve('eyeb', [(max(cos(t), .02), sin(t)) for t in np.linspace(-.5, pi / 2, 6)], np.zeros(3), I, 'eyes', HD, 'outfit', 12, dens=.05), [(e + [.001, -.002, .001], axes([.20, 0, 1.], (0, 1, 0), -.14), (.0225, .0165, .0150))]))
    pair(loft('brow', [e + q for q in ([-.029, -.003, .020], [-.016, .013, .021], [.004, .024, .015], [.024, .033, .002], [.040, .044, -.022])], lambda v: .0030 + .0062 * bump(v, .45, .5), 'gold', HD, 'outfit', 6, 7, up=(0, 0, 1)))      # 노한 눈썹
    WG = [(.100, .512), (.112, .545), (.116, .600), (.115, .655), (.106, .705), (.086, .748), (.052, .775), (.0005, .785)]; WC = np.array([0, 0, ZC - .006]); WL = K.lathe(WG, WC); A2 = .80
    def cap(u, v): y = lerp(.690, .7845, v) + 0 * u; a = lerp(-pi, pi, u); y = np.where(abs(a) < 1.0, np.maximum(y, .700 - .0 * a), y); return WL(a, y, .004 + .006 * abs(sin(a * 9)) * (1 - v) ** .5 - .010 * bump(a, 0, .10) * v)
    add(turn(sheet('wigcap', cap, loop(37), loop(7), 'wig', HD, 'outfit', back=False, hem=(0, 0, 0, 0))[0], WC + [0, .65, 0]), turn(sheet('wigb', lambda u, v: WL(lerp(A2, 2 * pi - A2, u), lerp(.520, .700, v), -.010), loop(19), loop(4), 'wig', HD, 'outfit', back=False, hem=(0, 0, 0, 0))[0], WC + [0, .62, 0]))
    base = revolve('curl', [(.0004, -.031), (.0130, -.036), (.0225, -.030), (.0245, 0), (.0225, .030), (.0130, .036), (.0004, .031)], np.zeros(3), I, 'wig', HD, 'outfit', 7, dens=1.3); it, tip = [], []
    for i, y in enumerate((.690, .645, .600, .556, .515)):                   # 옆과 뒤를 덮는 다섯 줄의 말린 머리
        n = 11 if i % 2 else 12
        for a in np.linspace(A2 + .06, 2 * pi - A2 - .06, n): O = WL(a, max(y, .513), .004 + .004 * i); O[1] = y; t = np.array([cos(a), 0, -sin(a)]); it.append((O, axes(t, (0, 1, 0), rng.uniform(-.3, .3)), (1.08 + .05 * i, 1.0, 1.08 + .05 * i)))
        ends = [len(it) - n, len(it) - 1]; tip += [it[ends[0]], it[ends[1]]]; it = it[:ends[0]] + it[ends[0] + 1:ends[1]]      # 얼굴 옆의 말림만 끝을 막는다
    for a in (-.60, -.30, .0, .30, .60): it.append((WL(a, .716, .012), axes([cos(a), 0, -sin(a)], (0, 1, 0)), (.92, .92, .92)))
    add(K.scatter('curls', base, tip), K.scatter('curlo', revolve('curlo', [(.0130, -.036), (.0225, -.030), (.0245, 0), (.0225, .030), (.0130, .036)], np.zeros(3), I, 'wig', HD, 'outfit', 7, dens=1.3), it))
    for s in (1, -1): add([revolve(f'lock{i}{"LR"[s < 0]}', [(.0004, .058), (.0165, .050), (.0205, .022), (.0190, -.018), (.0140, -.044), (.0004, -.056)], WL(s * (A2 - .02 + .14 * i), .545, .016 + .006 * i) + [0, -.004 - .014 * i, 0], I, 'wig', HD, 'outfit', 8, dens=1.2) for i in range(2)])
    # 피뢰침 관: 이마 띠, 가운데 번개, 세 개의 침
    a = np.linspace(-.92, .92, 15); p = WL(a, .688 + .010 * abs(a), .026); add(sweep('diadem', p, rbar(.024, .009, .3, 1), 'gold', HD, 'outfit', up=up_(WL, a, .688 + .010 * abs(a), .02))); O, R = frame(WL, 0., .686, .040); add(bolt('dbolt', (BOLT - [.0, .13]) * [.40, .22], O, R[:, 0], R[:, 1], .009, .005, HD, 'bolt', 'gold'))
    for i, (x, z, h, t_) in enumerate(((0, .010, .215, 0.), (.062, .000, .150, .30), (-.062, .0, .150, -.30))): U = unit(np.array([sin(t_), cos(t_), -.10])); O = np.array([x, .748 - .018 * (x != 0), z]); add(revolve(f'rodf{i}', [(.024, -.006), (.026, .010), (.014, .020), (.0095, .040), (.0085, h * .50), (.019, h * .53), (.024, h * .60), (.019, h * .67), (.0085, h * .70), (.0060, h * .85), (.0004, h)], O, axes(U), 'gold', HD, 'outfit', 7))
    # ───── 어깨: 법랑 어깨판 위에 쌓은 도자기 애자
    sc = B['shL'].p + [.004, -.010, 0]; SB = axes([.60, .80, 0], (0, 0, -1)); rr = np.array([.142, .126, .148]); sr = lambda d: (abs(d / rr) ** 2.3).sum(-1) ** (-1 / 2.3); SW = {'shUL': .85, 'clL': .15}
    def SH(a, t, o=0.): a, t, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float), np.asarray(o, float)); d = np.stack([sin(a) * sin(t), cos(t), -cos(a) * sin(t)], -1) @ SB.T; return sc + d * (sr(d) + o)[..., None]
    lo_ = lambda a: 1.22 - .20 * sin(a); lim = lambda u: lo_(lerp(pi / 2 - 2 * pi, pi / 2, u))
    for nm, k0, k1, o, mt, w, nv in (('paulA', .05, .78, .012, 'enamel', SW, 4), ('paulB', .70, 1.02, .000, 'gold', {'shUL': 1}, 1), ('paulC', .95, 1.30, -.010, 'enamel', {'shUL': .8, 'shL': .2}, 1)): pair(shell(nm, SH, pi / 2 - 2 * pi, pi / 2, lambda u, k1=k1: lim(u) * k1, lambda u, k0=k0: lim(u) * k0, o, .010, .006, 20, nv, mt, w, 'outfit', relief=lambda u, v, x, z: .010 * ss(.028, .004, z)))
    a = circ(22); p = SH(a, .765 * lo_(a), .030); pair(K.rim('paulrim', p, up_(SH, a, .765 * lo_(a), .03), .0080, 'gold', SW, k=5))
    # 청장의 견장: 금 테 아래로 늘어진 금술
    a = np.array([x for x in circ(25) if SH(x, 1.03 * lo_(x))[0] > sc[0] - .050]); p = SH(a, 1.03 * lo_(a), .016); o_k = ss(-.01, .10, p[:, 0] - sc[0])[:, None]; t_ = unit(unit(SH(a, 1.16 * lo_(a), .028) - p) * lerp(.45, 1.2, o_k) + np.array([.10, -1., 0]) * (1 - .8 * o_k)); n_ = SH(a, 1.03 * lo_(a), .05) - p
    fr = loft('fringe', [[0, .010, 0], [0, -.030, .003], [0, -.062, .002], [0, -.086, 0]], lambda v: .0105 * (.80 + .25 * bump(v, .08, .08) + .22 * v) * (1 - .55 * ss(.93, 1, v)), 'bullion', {'shUL': 1}, 'outfit', 5, 4, dens=1.2); pair(K.scatter('fringe', fr, [(O + unit(n) * .004, np.stack([np.cross(-t, unit(n - (n @ t) * t)), -t, unit(n - (n @ t) * t)], 1), 1.) for O, t, n in zip(p, t_, n_)]))
    a = circ(24); p = SH(a, 1.02 * lo_(a), .012); pair(K.rim('fringer', p, SH(a, 1.02 * lo_(a), .04) - p, .0125, 'bullion', {'shUL': 1}, k=5))
    AX = axes([.50, .866, -.02], (0, 0, 1)); AO = sc + SB[:, 1] * .080 + [-.012, .020, 0]; shed = lambda r, y: [(.050, y - .014), (r * .97, y - .026), (r, y - .016), (r * .60, y + .008), (.046, y + .020)]      # 갓: 얇은 챙과 깊은 골
    prof = [(.070, -.03)] + sum((shed(r, y) for r, y in ((.164, .048), (.144, .124), (.120, .196))), []) + [(.036, .238)]; pair(revolve('insul', prof, AO, AX, 'ivory', SW, 'outfit', 28, dens=1.0), revolve('inscap', [(.050, .222), (.052, .246), (.038, .258), (.020, .264), (.016, .284), (.026, .294), (.032, .312), (.026, .330), (.0004, .338)], AO, AX, 'gold', SW, 'outfit', 14)); pair([ring(f'insarc{i}', AO + AX[:, 1] * y, np.stack([AX[:, 0], -AX[:, 2], AX[:, 1]], 1), r, .0085, 'arc', SW, 'outfit', 14, 4) for i, (y, r) in enumerate(((.086, .056), (.160, .055)))])
    # ───── 등: 가운데 방전구와 도는 고리 둘
    BX = axes(HN); add(revolve('mount', [(.085, .110), (.088, .150), (.060, .160), (.046, .168), (.074, .172), (.076, .180), (.044, .194), (.040, .200), (.062, .204), (.064, .212), (.036, .226), (.030, .240)], np.array([0, .475, 0]), BX, 'ivory', CH, 'outfit', 30)); add(revolve('orb', [(max(.050 * cos(t), .0004), .050 * sin(t)) for t in np.linspace(-1.2, pi / 2, 8)], HO - HN * .040, BX, 'orb', CH, 'outfit', 24, dens=1.2), panel('bplate', CU, pi - .27, pi + .27, .20, .42, .012, .012, .006, 8, 4, 'gold', CH, 'outfit'))
    HX, HY = HR_[:, 0], HR_[:, 1]; HA, HB = {'spinA': 1}, {'spinB': 1}; on = lambda O, a, r, z=0.: O + np.multiply.outer(np.asarray(r) * cos(a), HX) + np.multiply.outer(np.asarray(r) * sin(a), HY) + np.multiply.outer(z, HN); RA = .405
    add(ring('halo', HO, HR_, RA, .0115, 'gold', HA, 'outfit', 40, 6), ring('halo2', HO, HR_, RA - .052, .0070, 'gold', HA, 'outfit', 36, 5)); tg = lambda a: -sin(a) * HX + cos(a) * HY; ra = lambda a: cos(a) * HX + sin(a) * HY; ang = [i * pi / 4 + s * .245 for i in range(8) for s in ((-1, 1) if i % 2 == 0 else (0,))]
    fl = revolve('fl', [(.012, -.052), (.042, -.050), (.040, -.038), (.040, .038), (.042, .050), (.012, .052)], np.zeros(3), I, 'gold', HA, 'outfit', 8); wd = revolve('wd', [(.044, -.036), (.047, -.026), (.047, .026), (.044, .036)], np.zeros(3), I, 'copper', HA, 'outfit', 9); it = [(on(HO, a, RA - .010), axes(tg(a), HN), 1.) for a in ang]; add(K.scatter('halofl', fl, it), K.scatter('halowd', wd, it))
    for i in range(4): a = i * pi / 2 + pi / 2; add(bolt(f'halob{i}', (BOLT * [1.05, 1.] - [.0, .10]) * [.95, .38], on(HO, a, RA + .004), np.cross(ra(a), HN), ra(a), .010, .010, HA, 'bolt', 'gold'))
    for i in range(4):                                                      # 코일 사이를 건너뛰는 전기
        a0 = i * pi / 2 + pi / 4; t = loop(8); a = a0 - .40 + .80 * t; r = RA - .026 + np.array([0, .040, -.034, .030, -.040, .036, -.020, 0]) ; add(K.sweep(f'haloarc{i}', on(HO, a, r, .010 * sin(t * 9)), rod(.0085, 4), 'arc', HA, 'outfit', up=np.repeat(HN[None], 8, 0), dens=.8))
    add(ring('inner', HI, HR_, .255, .0085, 'gold', HB, 'outfit', 34, 5)); a = circ(16); add(K.bricks('innert', [(on(HI, x, .238) - HN * .005, np.stack([np.cross(ra(x), HN), ra(x), HN], 1), (.014, .034 if i % 4 else .070, .014)) for i, x in enumerate(a)], 'gold', HB, dens=.7)); add([sweep(f'innerarc{i}', on(HI, np.linspace(x, x + 1.15, 9), .286), rod(.0075, 4), 'arc', HB, 'outfit', up=np.repeat(HN[None], 9, 0)) for i, x in enumerate(circ(3))])
    # ───── 법복 자락: 뒤 t0, 양옆 t1 t2, 가운데 흰 영대 t3
    wav = lambda u, s: .012 * sin(u * 9 + s)
    def gown(nm, a0, a1, top, dr, nu, seed, mat='robe', off=.012, **k): a = lambda u: lerp(a1, a0, u); q = K.hang(TAILS, nm, 'pelvis', lambda u: CU(a(u), top, off), lambda u: np.stack([sin(a(u)), 0 * u, cos(a(u))], -1), lambda u: dr + wav(u, seed), mat, nu, 10, k.get('flare', .20), k.get('fold', .040), k.get('waves', 3.), wide=k.get('wide', .16), seed=seed, th=.008); add(K.drape2(b, q, TAILS[-1], lambda V: k['leg'] + 0 * V[:, 0]) if 'leg' in k else q)
    gown('t0', pi - 1.05, pi + 1.05, -.050, .86, 24, .6, waves=4., wide=.26, flare=.26, leg=.50); gown('t1', .98, 2.04, -.050, .80, 14, 1.9, waves=2.5, flare=.24, leg=.45); gown('t2', -2.04, -.98, -.050, .80, 14, 3.1, waves=2.5, flare=.24, leg=.45); gown('t3', -.42, .42, -.100, .60, 6, 5., 'stole', .016, flare=.10, fold=.004, waves=1., wide=.04)
    # 왼쪽 허리의 저울 t4, 오른쪽 허리의 법전
    O = CU(1.12, -.050, .060); TAILS.append(('t4', 'pelvis', O, O - [0, .36, 0])); LW = 'tail:t4'; BM = unit(np.array([.35, 0, 1.])); C = O - [0, .085, 0]; add(K.links('scalec', lambda t: O + np.outer(t, C - O) + [0, .012, 0], lambda t: np.repeat([[1., 0, .2]], len(t), 0), .040, LW, 2.1, mat='gold'), revolve('scalep', [(.0004, .026), (.012, .018), (.014, -.004), (.008, -.022), (.0004, -.040)], C, I, 'gold', LW, 'outfit', 8), loft('scaleb', [C - BM * .098 - [0, .010, 0], C - BM * .050 + [0, .004, 0], C, C + BM * .050 + [0, .004, 0], C + BM * .098 - [0, .010, 0]], lambda v: .0062 + .004 * bump(v, .5, .2), 'gold', LW, 'outfit', 6, 8, up=(0, 1, 0)))
    for i, s in enumerate((-1, 1)):
        E = C + BM * .098 * s - [0, .010, 0]; Q = E - [0, .150 + .018 * s, 0]; add(revolve(f'pan{i}', [(.052, .006), (.054, 0), (.044, -.014), (.022, -.022), (.0004, -.024), (.020, -.017), (.042, -.009), (.050, .004)], Q, I, 'gold', LW, 'outfit', 14)); add([sweep(f'panw{i}{j}', np.linspace(E, Q + [sin(x) * .050, .003, cos(x) * .050], 3), rod(.0028, 3), 'gold', LW, 'outfit', up=np.repeat([[sin(x), .1, cos(x)]], 3, 0)) for j, x in enumerate(circ(3))])
    O, R = frame(CU, -1.22, -.128, .046); n = R[:, 2]; add(K.bricks('book', [(O, R, (.148, .190, .058))], 'cover', PV, dens=.8, bev=.12), K.bricks('bookc', [(O + n * .057 + R[:, 0] * x + R[:, 1] * y, R, (.034, .034, .008)) for x in (-.056, .056) for y in (-.077, .077)], 'gold', PV, dens=.8, bev=.3), K.disc('books', O + n * .058, R, .036, .006, 'scale', PV, 16, dens=1.4)); add(K.links('bookch', lambda t: np.stack([O + R[:, 1] * (.095 + .055 * x) + n * .03 for x in t]), lambda t: np.repeat(n[None], len(t), 0), .036, PV, 1.9, mat='gold'))
    # ───── 팔: 넓은 소매, 구리 코일 토시, 금 손등
    F, U, HN_ = M['farm'], M['uarm'], M['hand']; LA = {'elL': 1}; slv = lambda u, v: U(-u * 2 * pi, lerp(-.045, -.292, v), .016 + .050 * v ** 1.3 + .010 * v * sin(u * 2 * pi * 5) + .020 * v * bump(np.angle(np.exp(1j * (-u * 2 * pi - pi))), 0, .9))
    for q in sheet('sleeve', slv, loop(23), loop(6), 'sleeve', {'shL': .85, 'shUL': .15}, 'outfit', .006, hem=(0, 0, 0, 1)): pair(q)
    fr = lambda y: .022 + .010 * ss(-.20, -.06, y); G = lambda a, y, o=0.: F(a, y, fr(np.asarray(y, float)) + o); pair(shell('vamb', G, o_ - pi, o_ + pi, -.262, lambda u: -.048 - .026 * mid(u), -.008, .010, .006, 16, 4, 'enamel', LA, 'outfit', relief=lambda u, v, x, z: .008 * ss(.026, .004, z)))
    t = np.linspace(0, 1, 5 * 10 + 1); a = o_ + t * 2 * pi * 5; y = lerp(-.222, -.106, t); p = G(a, y, .014); pair(sweep('coil', p, rod(.0125, 4), 'copper', LA, 'outfit', up=up_(G, a, y, .014), dens=.8)); a = circ(14); pair([K.rim(f'coilr{i}', G(a, 0 * a + y, .010), up_(G, a, 0 * a + y, .01), .0125, 'gold', LA, k=4) for i, y in enumerate((-.247, -.082))]); k = circ(3) + o_; pair(K.studs('coilt', G(k, 0 * k - .082, .020), up_(G, k, 0 * k - .082, .02), .0130, 'arc', LA))
    pair(shell('elbow', F, o_ + .45, o_ + 2.65, lambda u: -.058 + .030 * mid(u), lambda u: .058 - .034 * mid(u), .022, .009, .006, 8, 5, 'gold', {'elHL': 1}, 'outfit', crown=.018)); pair(shell('hand', HN_, o_ - 1.0, o_ + .92, lambda u: -.086 - .008 * sin(pi * u), -.004, .007, .008, .005, 9, 4, 'gold', {'wrL': 1}, 'outfit', relief=lambda u, v, x, z: .005 * abs(sin(u * 4 * pi)) ** .6 * (1 - ss(.10, .30, v))))
    # ───── 다리
    TG, SK = M['thigh'], M['shin']; KN = {'knL': 1}
    pair(shell('cuisse', TG, o_ - 1.75, o_ + 1.3, lambda u: -.400 + .024 * mid(u), lambda u: -.120 + .04 * sin(pi * u), .014, .010, .006, 13, 5, 'enamel', {'hipL': .8, 'hipUL': .2}, 'outfit', relief=lambda u, v, x, z: .007 * ss(.026, .004, z)))
    pair(shell('greave', SK, -1.9, 1.9, lambda u: -.405 + .014 * mid(u), lambda u: -.060 - .030 * mid(u), .014, .010, .006, 15, 6, 'enamel', KN, 'outfit', relief=lambda u, v, x, z: .014 * bump(2 * u - 1, 0, .12) + .007 * ss(.026, .004, z))); a = np.linspace(-1.85, 1.85, 15); y = -.064 - .030 * (a / 1.85) ** 2; pair(K.rim('greaver', SK(a, y, .028), up_(SK, a, y, .028), .0080, 'gold', KN, closed=False, k=5)); a = circ(16); pair(K.rim('anklet', SK(a, 0 * a - .392, .022), up_(SK, a, 0 * a - .392, .02), .0105, 'gold', KN, k=5))
    pair(shell('knee', SK, -1.15, 1.15, lambda u: -.070 + .034 * mid(u), lambda u: .085 - .040 * mid(u), .024, .011, .007, 10, 6, 'gold', {'knHL': 1}, 'outfit', crown=.028, relief=lambda u, v, x, z: .010 * bump(2 * u - 1, 0, .14))); O, R = frame(SK, 0., -.180, .036); pair(bolt('gbolt', (BOLT - [0, .35]) * [.36, .24], O, R[:, 0], R[:, 1], .008, .005, KN, 'bolt', 'gold')); pair(K.boots(b, 1.28, 1.12, .042, mat='boot', cap='gold'))
    # ───── 창: 남색 자루, 구리 코일과 애자, 번개 날, 밑동은 의사봉
    O, R, r = K.grip(b, 'R', -.10, -.15); B2, B0 = R[:, 2], R[:, 0]; q = .8; R = R @ np.array([[cos(q), 0, sin(q)], [0, 1, 0], [-sin(q), 0, cos(q)]]); O = O - R[:, 1] * .03; L0, L1 = -.58, .33; at = lambda s, x=0., z=0.: O + R @ np.array([x, s, z]); add(K.haft('haft', O, R, L0, L1, .0175, HR, 'enamel', wrap='strap', n=9, bands=(-.47, -.29, -.115, .112), band='gold', hold=.090))
    add(revolve('sins', [(.018, .118), (.044, .130), (.047, .138), (.026, .152), (.022, .162), (.050, .174), (.053, .182), (.030, .198), (.026, .206), (.056, .218), (.059, .226), (.032, .242), (.024, .250)], O, R, 'ivory', HR, 'outfit', 20), revolve('scoil', [(.024, .250), (.040, .256), (.040, .302), (.024, .308)], O, R, 'copper', HR, 'outfit', 16), revolve('scol', [(.026, .304), (.050, .312), (.055, .323), (.043, .340), (.031, .366), (.020, .384)], O, R, 'gold', HR, 'outfit', 16))
    add(bolt('blade', BOLT * [1.42, .69], at(.335), B2, R[:, 1], .022, .017, HR))
    for s in (1, -1): add(loft('prong%d' % (s > 0), [at(y) + B2 * z * s for y, z in ((.322, .036), (.338, .090), (.385, .112), (.465, .082))], lambda v: .0135 * (1 - v) ** .6 + .001, 'gold', HR, 'outfit', 7, 8, up=B0))
    GX = axes(R[:, 2], R[:, 1]); add(revolve('gavel', [(.0004, -.112), (.046, -.112), (.056, -.104), (.057, -.072), (.047, -.064), (.044, -.040), (.052, -.032), (.052, .032), (.044, .040), (.047, .064), (.057, .072), (.056, .104), (.046, .112), (.0004, .112)], at(L0 - .020), GX, 'cover', HR, 'outfit', 16)); add([K.rim(f'gavr{i}', at(L0 - .020, 0, z) + .0545 * (np.outer(cos(circ(14)), R[:, 0]) + np.outer(sin(circ(14)), R[:, 1])), np.outer(cos(circ(14)), R[:, 0]) + np.outer(sin(circ(14)), R[:, 1]), .0070, 'gold', HR, k=4) for i, z in enumerate((-.088, 0., .088))])
    S['P'] = P; return K.one(P)

MATS = K.MATS + ('enamel', 'robe', 'sleeve', 'stole', 'linen', 'wig', 'mask', 'eyes', 'ivory', 'copper', 'arc', 'orb', 'bolt', 'boltedge', 'scale', 'cover', 'badge', 'bullion')
NAVY = np.array([.010, .020, .078]); HOT = np.array([1., .82, .17]); THREAD = K.rgb(.50, .29, .080)
def seg(x, y, ax, ay, bx, by): t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)); return np.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay))
def zig(x, w, h): t = np.mod(x / w, 1); return np.where(t < .62, lerp(-h, h, t / .62), lerp(h, -h, (t - .62) / .38))      # 기울어진 톱니: 번개 띠무늬
def scales(x, y):
    """저울 문양까지의 거리(-1~1 원 안): 기둥, 가로대, 접시 둘"""
    d = np.minimum(seg(x, y, 0, -.58, 0, .56) - .045, seg(x, y, -.56, .30, .56, .30) - .035); d = np.minimum(d, seg(x, y, -.26, -.60, .26, -.60) - .05); d = np.minimum(d, np.hypot(x, y - .60) - .10); X = abs(x)
    d = np.minimum(d, np.minimum(seg(X, y, .54, .30, .34, -.14), seg(X, y, .54, .30, .74, -.14)) - .016); return np.minimum(d, np.maximum(np.hypot(X - .54, y + .12) - .24, y + .12))
def material(mt, c, m):
    P, z = c['P'], 0 * c['d']; n = lambda f, s=3, k=3: fbm(P, f, s, k)
    if mt == 'gold': return K.metal(c, base=.36, tint=(1, .60, .23), edge=.75, rough=.27, dent=.7, border=False)      # 발광과 갈리게 묵은 금빛
    if mt == 'badge': return dict(col=K.rgb(.8, .5, .2) + 0 * P, rough=z + .3, metal=z + 1, h=z)      # 그림은 finish 의 badgeart
    if mt == 'bullion':                                                     # 꼰 금실: 줄, 술, 테
        t = np.mod((c['sv'] + c['su'] * .9) / .0135, 1); w = sin(pi * t); q = K.metal(c, base=.52, tint=(1, .63, .22), edge=.85, rough=.30, dent=.3, border=False, scr=0.); q['col'] = q['col'] * (.22 + .85 * w ** .7)[..., None]; q['h'] = .0030 * w; return q
    if mt == 'enamel':                                                      # 짙은 남색 법랑: 매끈하고 깊다. 가장자리는 금이 드러난다
        q = K.metal(c, base=.25, tint=(.80, .88, 1.10), edge=.22, rough=.20, paint=NAVY, chip=.04, dent=.8, border=False); e = ss(.0125, .0095, c['d']) * (np.minimum(c['L'], c['H']) > .06); g = np.exp(-((c['d'] - .0185) / .0016) ** 2) * (np.minimum(c['L'], c['H']) > .06); k = np.maximum(e, g); q['col'] = K.mix(q['col'], K.rgb(.52, .32, .11) * (.7 + .6 * n(30))[..., None], k); q['metal'] = np.maximum(q['metal'], k); q['rough'] = lerp(q['rough'], .26, k); q['h'] = q['h'] + .0016 * k; big = np.minimum(c['L'], c['H']) > .10; w = .5 + .5 * sin((c['sv'] + .0075 * abs(np.mod(c['su'] / .060, 2) - 1) * 2) / .0150 * 2 * pi); a, _, r = K.cells(P, 7, 4); s = ss(.030, .012, a) * ss(.45, .62, n(6)); g = big * ss(.022, .026, c['d']); q['col'] = q['col'] * (1 + (.75 * w - .25) * g * (1 - q['metal']))[..., None]; q['h'] = q['h'] + .0003 * w * g
        q['col'] = K.mix(q['col'], K.rgb(.005, .006, .012), .75 * s * (1 - k)); q['rough'] = q['rough'] + .25 * s * (1 - k) + .10 * ss(.45, .75, n(4)) * (1 - k); r, o = K.rivets(c, .070, .0300, .0068); q['col'] = K.mix(K.mix(q['col'], K.rgb(.004, .004, .008), o * .8), K.rgb(.56, .34, .12) * (.45 + .75 * r)[..., None], ss(.10, .35, r)); q['metal'] = np.maximum(q['metal'], ss(.10, .35, r)); q['h'] = q['h'] + .0034 * r; return q
    if mt in ('robe', 'sleeve'):                                            # 남색 벨벳 법복. 단에는 금실 번개 띠
        q = K.cloth(c, (.012, .019, .066), .80, hem=False); q['col'] = q['col'] * (1 + .5 * ss(.5, .8, n(5)))[..., None]; big = np.minimum(c['L'], c['H']) > .14; d = c['H'] - c['sv'] if mt == 'sleeve' else c['d']; e = ss(.0185, .0155, d); t = np.where(d >= c['H'] - c['sv'] - 1e-6, c['su'], c['sv']); y = d - .054; k = np.maximum(e, ss(.0072, .0052, abs(y - zig(t, .084, .0190)))); k = np.maximum(k, ss(.0044, .0028, abs(d - .090))) * big * (c.get('inn', z) < .5); g = .5 + .5 * sin((c['su'] + c['sv']) / .0042 * 2 * pi); q['col'] = K.mix(q['col'], THREAD * (.55 + .7 * g)[..., None], k); q['metal'] = .75 * k; q['rough'] = lerp(q['rough'], .40, k); q['h'] = q['h'] + .0022 * k; return q
    if mt == 'stole':                                                       # 흰 영대: 금 테, 저울과 번개
        q = K.cloth(c, (.50, .47, .40), .75, hem=False, wear=.3); x = (c['u'] - .5) * c['L']; y = c['sv']; w = c['L'] / 2; d = np.minimum(w - abs(x), c['H'] - y); k = np.maximum(ss(.016, .013, d), ss(.0032, .0020, abs(d - .024))); s = scales(x / .052, -(y - .120) / .052) * .052; k = np.maximum(k, ss(.0016, -.0004, s)); f = c['H'] - y - .080; b1 = np.minimum.reduce([seg(x, f, *q_) - w_ for q_, w_ in (((.018, .230, -.018, .125), .0085), ((-.018, .125, .020, .118), .0050), ((.020, .118, -.008, .0), .0055 * clamp(f / .10)))]); k = np.maximum(k, ss(.0014, -.0010, b1)); k = k * (c.get('inn', z) < .5); q['col'] = K.mix(q['col'], K.rgb(.52, .30, .080) * (.6 + .5 * n(60))[..., None], k); q['metal'] = .8 * k; q['rough'] = lerp(q['rough'], .36, k); q['h'] = q['h'] + .0025 * k; return q
    if mt == 'linen': q = K.cloth(c, (.62, .61, .58), .78, hem=False, amp=.4, wear=.2); w = .5 + .5 * cos(c['u'] * 4 * 2 * pi); q['col'] = q['col'] * (.55 + .5 * w)[..., None]; return q
    if mt == 'wig':                                                         # 은으로 굳은 머리카락: 결은 말린 방향을 따른다
        f = c['sv'] / .0056 + 2.2 * n(9); s = .5 + .5 * sin(f * 2 * pi); q = K.metal(c, base=.68, tint=(1., 1., 1.02), edge=.95, rough=.34, dent=.5, border=False); q['col'] = q['col'] * (.50 + .68 * s)[..., None] * (.45 + .55 * ss(.15, .75, c['ao']))[..., None]; q['h'] = .0030 * s; q['metal'] = q['metal'] * .85; return q
    if mt == 'mask':                                                        # 금빛 얼굴. 눈은 비었고 이마에서 뺨으로 번개가 갈라졌다
        q = K.metal(c, base=.46, tint=(1, .64, .27), edge=.8, rough=.22, dent=.5, border=False); X = P.copy(); X[..., 0] = abs(X[..., 0]); r = np.linalg.norm((X - S['eye']) * [1, 1.5, .6], axis=-1); so = ss(.048, .028, r); core = ss(.017, .009, np.linalg.norm((X - S['eye']) * [.95, 2.3, .5], axis=-1)); x, y = P[..., 0], P[..., 1]; pts = ((-.022, .735), (-.036, .690), (-.022, .682), (-.044, .630), (-.028, .616), (-.050, .572)); d = np.minimum.reduce([seg(x, y, *pts[i], *pts[i + 1]) for i in range(5)]) + .0016 * (n(60) - .5); g = ss(.0050, .0026, d); h = np.exp(-(d / .009) ** 2)
        lip = ss(.0030, .0012, abs(y - .5905 - .10 * abs(x))) * (abs(x) < .024) * (P[..., 2] > .10); q['col'] = K.mix(q['col'] * (.5 + .5 * ss(.2, .8, c['ao']))[..., None], K.rgb(.02, .012, .006), np.maximum(np.maximum(so, g), lip)); q['h'] = q['h'] - .003 * g; q['metal'] = q['metal'] * (1 - so); q['emi'] = np.maximum(K.mix(AMB, HOT, .5) * (.95 * g)[..., None] + AMB * (.08 * h)[..., None], HOT * core[..., None]); return q
    if mt == 'eyes': t = clamp(c['v']); return dict(col=AMB * .3 + 0 * P, rough=z + .15, metal=z, h=z, emi=K.mix(ACC + 0 * P, HOT, ss(.3, .8, t)) * (.7 + .3 * t)[..., None])
    if mt == 'ivory':                                                       # 유약 바른 도자기: 희고 매끈하며 잔금과 그을음이 있다
        k = ss(.016, .005, abs(fbm(P, 20, 3, 7) - .5)); so = ss(.58, .78, n(9, 4, 9)); col = K.rgb(.78, .75, .68) * (.90 + .16 * n(8))[..., None]; col = K.mix(col, K.rgb(.26, .17, .09), .40 * k); col = K.mix(col, K.rgb(.10, .075, .055), so * .45); return dict(col=col * (.22 + .78 * ss(.1, .8, c['ao']))[..., None], rough=.09 + .22 * so + .05 * k, metal=z, h=-.0006 * k)
    if mt == 'copper': g = .5 + .5 * cos(c['sv'] / .0090 * 2 * pi) if c['L'].max() > .08 else 1 + z; q = K.metal(c, base=.46, tint=(1, .40, .20), edge=.85, rough=.28, verd=.18, border=False, dent=.4); q['col'] = q['col'] * (.30 + .75 * g)[..., None]; q['h'] = q['h'] + .0030 * g; return q
    if mt == 'arc': t = .10 + .90 * ss(.40, .60, n(26)); return dict(col=AMB * .3 + 0 * P, rough=z + .3, metal=z, h=z, emi=K.mix(AMB + 0 * P, HOT, t) * (.22 + .40 * t)[..., None])
    if mt == 'orb': q = n(17, 4, 4); g = ss(.075, .010, abs(q - .5)); v = c['v']; return dict(col=K.rgb(.05, .03, .02) + 0 * P, rough=z + .10, metal=z, h=z, emi=K.mix(AMB * (.10 + .32 * n(9))[..., None], HOT, g * ss(.1, .7, v)) * (.55 + .45 * ss(.2, .9, v))[..., None])
    if mt == 'bolt':                                                        # 날의 속: 가운데가 가장 밝고 가장자리로 갈수록 호박색
        q = n(16, 4, 4); g = ss(.085, .012, abs(q - .5)); t = clamp(.42 + .35 * (n(9) - .5) + .55 * g); return dict(col=AMB * .25 + 0 * P, rough=z + .12, metal=z, h=.002 * g, emi=K.mix(AMB * .26 + 0 * P, HOT, g * .95) * (.45 + .60 * t)[..., None])
    if mt == 'boltedge': return K.metal(c, base=.55, tint=(1, .78, .42), edge=1., rough=.16, dent=.6, border=False)
    if mt == 'scale':
        x, y = c['px'], c['py']; r = np.hypot(x, y); d = scales(x * 1.12, y * 1.12); g = ss(.02, -.02, d); rm = ss(.05, .02, abs(r - .93)); q = K.metal(c, base=.2, tint=(.8, .9, 1.1), paint=NAVY * .6, chip=.05, rough=.2, border=False); k = np.maximum(g, rm); q['col'] = K.mix(q['col'], K.rgb(.60, .36, .11), k); q['metal'] = np.maximum(q['metal'], k); q['h'] = .004 * k; q['emi'] = AMB * (.55 * g + .05)[..., None]; return q
    if mt == 'cover': return K.tanned(c, (.105, .022, .020), .42)
    if mt == 'boot': return K.material(mt, c, ACC, tint=(.018, .022, .045))
    if mt == 'glove': return K.material(mt, c, ACC, tint=(.018, .022, .045))
    if mt == 'strap': return K.material(mt, c, ACC, tint=(.105, .024, .020))
    if mt == 'welt': q = K.material(mt, c, ACC); q['col'] = q['col'] * K.rgb(.16, .17, .42); return q
    if mt == 'heart': return K._heartmat(c, AMB)
    return K.material(mt, c, ACC)

def finish(out, c, pid, parts, m):
    """흉갑에 새긴 번개 회로: 심장에서 옆구리와 등으로 뻗는 빛나는 홈. 가발은 사본끼리 그늘을 나눠 쓰므로 바닥값을 올린다"""
    name = np.array([p.name for p in parts]); badgeart(out, {**c, 'px': np.nan_to_num(c['px']), 'py': np.nan_to_num(c['py'])}, pid == list(name).index('badge'), m, BR, (1., .53, .095), (.012, .016, .050), '0001', wear=.12); sel_b = pid == list(name).index('badge'); out['metal'] = np.where(sel_b, out['metal'] * .78, out['metal']); out['rough'] = np.where(sel_b, np.maximum(out['rough'], .33), out['rough']); out['emi'] += np.where(sel_b, .12, 0)[..., None] * out['col']      # 새로 닦은 도금: 갑옷의 낡은 금보다 밝다
    sel = lambda *q: np.isin(pid, [i for i, x in enumerate(name) if x in q]); P = c['P']; k = sel('curls', 'curlo', 'halofl', 'halowd', 'innert', 'fringe'); c['ao'] = np.where(k, np.maximum(c['ao'], .70), c['ao'])
    def glow(k, g, e=.9): g = np.where(k, g, 0); out['emi'] += AMB * (e * g)[..., None]; out['col'] = K.mix(out['col'], K.rgb(.02, .012, .005), g); out['h'] -= .0025 * g
    k = sel('cuir'); a = abs(np.arctan2(P[..., 0], P[..., 2] - .016)); y = P[..., 1]; d = np.full(a.shape, 9.)
    for pts in (((.42, .250), (.62, .262), (.70, .238), (1.02, .262), (1.10, .236), (1.75, .285)), ((.36, .200), (.55, .172), (.63, .190), (.95, .140), (1.02, .158), (1.7, .128)), ((1.95, .30), (2.2, .27), (2.28, .29), (2.62, .24))):
        for i in range(len(pts) - 1): d = np.minimum(d, seg(a * .17, y, pts[i][0] * .17, pts[i][1], pts[i + 1][0] * .17, pts[i + 1][1]))
    glow(k, ss(.0052, .0030, d))
    k = sel('cloth_t0'); s = scales((c['u'] - .5) * c['L'] / .125, (.27 - c['sv']) / .125) * .125; g = np.where(k, np.maximum(ss(.0016, -.0008, s), ss(.0060, .0040, abs(np.hypot((c['u'] - .5) * c['L'], c['sv'] - .27) - .146))), 0); out['col'] = K.mix(out['col'], THREAD, g); out['metal'] = np.maximum(out['metal'], .75 * g); out['rough'] = lerp(out['rough'], .40, g); out['h'] += .002 * g      # 등자락의 저울 자수
    k = sel('cuisse'); d = np.minimum.reduce([seg(c['su'] - c['L'] * .5, c['sv'], *q) for q in ((.012, .245, -.014, .165), (-.014, .165, .014, .150), (.014, .150, -.010, .050))]); glow(k, ss(.0044, .0024, d))
