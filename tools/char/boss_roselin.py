"""로젤린 '가시 여왕': 온실의 안주인. 높은 가시 왕관과 부채꼴 꽃잎 깃, 꽃잎 어깨와 앞이 갈라진 꽃잎 치마, 줄기를 엮은 코르셋, 등 뒤의 큰 가시 줄기, 장미 창.
가운데 도구: petal(꽃잎 한 장), rose(장미 한 송이), briar(가시 돋은 줄기). 빌런 공정은 README 의 '빌런 만들기'"""
import numpy as np
import bosskit as K, skin
from bosskit import axes, bump, frame, lin, loft, loop, ring, rod, rv, shell, taper, turn
from kit import *
spec, W, BONES = K.shape('lady', **{'chin/chin-width-decr': .35, 'cheek/l-cheek-bones-incr': .5, 'cheek/r-cheek-bones-incr': .5, 'nose/nose-scale-horiz-decr': .5, 'eyes/l-eye-corner2-up': .5, 'eyes/r-eye-corner2-up': .5})
SIZE, SKINSIZE, HALF, WEBP, FAR = 1536, 512, ('orm',), 64, .215
ACC = lin(0xff3f6a); TAILS = []; HAIR = (.030, .006, .010); IRIS = (.75, .06, .10); EMIT = {'outfit': 2., 'skin': 1.5}; LOOSE = (); PORTRAIT = (.70, 24, -.12, 19, .6); POSE = dict(shR=(-1.2, -.21, .59), elR=(.05, 0, 0))
SKIN = dict(tone=(.62, .47, .43), scar=0., beard=0., brow=.6, lips=(.30, .010, .022))
S = {}; SHARE = dict(t0=.65, t1=.6, t2=.6, t3=.5, t4=.5, t5=.4, t6=.4)

# ───────────────────────── 이 캐릭터의 도구 ─────────────────────────
def width(v, root=.42, pt=.10):
    """꽃잎 너비: 뿌리는 좁고 2/3 지점이 가장 넓으며 끝은 둥글다가 살짝 뾰족하다"""
    return np.where(v < .60, lerp(root, 1, ss(-.1, .60, v)), clamp(1 - (clamp(v - .60) / .404) ** 2.3) ** .55 * (1 - pt) + pt * (1 - v) / .40)
def petal(name, f, mat, W, nu=6, nv=7, dens=.9):
    """f(s, v): s -1~1 가로, v 0 뿌리 → 1 끝. 겉과 속이 거의 붙어 있어 테두리 띠가 필요 없다"""
    return sheet(name, lambda u, v: f(2 * u - 1, v), np.r_[0, .5 - .5 * cos(np.linspace(0, pi, nu + 1))[1:-1] * .94, 1], np.r_[0, np.linspace(.14, .82, nv - 3), .90, .955, .988, 1], mat, W, 'outfit', .0008, back=True, dens=dens)[:2]
def rose(name, O, R, r, W, rings=((3, .24, .62, .02), (4, .46, .60, .10), (5, .74, .46, .22), (6, 1., .20, .30)), mat='petal', nu=5, nv=5):
    """장미: rings (장 수, 끝 반지름, 끝 높이, 끝이 말린 정도). R 은 셋째 열이 바깥인 frame 틀"""
    out = []; A = rv(R)
    for i, (n, r1, h1, cu) in enumerate(rings):
        span = 2 * pi / n * .74
        def f(s, v):
            rho = r * (lerp(.10, r1, v ** .8) + cu * .55 * ss(.62, 1, v) ** 2 - .05 * (1 - s ** 2) * v); h = r * (h1 * sin(clamp(v) * 1.75) ** .8 - cu * .45 * ss(.70, 1, v) ** 2 - .10 * abs(s) ** 2.5 * v); a = s * span * width(v, .55) + .16 * i; return np.stack([sin(a) * rho, h, cos(a) * rho], -1)
        L = petal('ros', f, mat, W, nu, nv); it = [(np.asarray(O, float), A @ axes([0, 1, 0], (0, 0, 1), roll=2 * pi * k / n + i * .9), 1.) for k in range(n)]
        out += [K.scatter(f'{name}{i}{x.name[3:]}', x, it) for x in L]
    return out
def thorns(name, items, W, mat='thorn', n=5, m=3):
    """휜 가시. items [(자리, 틀(둘째 열이 가시 방향), 크기)]"""
    return K.scatter(name, loft('th', [[0, -.12, 0], [0, .30, .0], [0, .70, .09], [0, 1., .30]], lambda v: .24 * (1 - v) ** .85 + .008, mat, W, 'outfit', n, m, dens=1.3), items)
def briar(name, pts, r, W, up=(0, 0, 1), nt=8, size=.045, nu=7, nv=12, mat='stem', v0=.08, v1=.94, tip=None, seed=0, twist=2.4, lean=.45):
    """가시 돋은 줄기. r 숫자나 v 함수"""
    P = np.asarray(pts, float); rr = r if callable(r) else (lambda v: r + 0 * v); L = [loft(name, P, lambda v: rr(v) * (1 + .10 * sin(v * 37 + seed)), mat, W, 'outfit', nu, nv, up=up)]
    if nt:
        t = np.linspace(v0, v1, nt); c = spline(P, t); d = unit(spline(P, clamp(t + .01)) - spline(P, clamp(t - .01))); it = []
        for i in range(nt):
            e = axes(d[i], up); a = i * twist + seed; n = e[:, 0] * cos(a) + e[:, 2] * sin(a); k = size * (.75 + .5 * abs(sin(i * 2.7 + seed))) * (.55 + .45 * min(1, float(rr(t[i])) / float(rr(np.array(.3))))); it.append((c[i] + n * float(rr(t[i])) * .7, axes(unit(n + d[i] * lean), d[i]), k))
        L.append(thorns(name + 'th', it, W))
    return L

def face(b):
    """보이는 얼굴만: 머리카락과 깃 밑, 귀, 가면에 가린 왼눈은 뺀다"""
    c = np.array([0, .655, .035])
    def keep(f): p = b.V[f].mean(0); q = p - c; a = np.arctan2(q[0], q[2]); t = np.arccos(clamp(q[1] / np.linalg.norm(q), -1, 1)); return p[1] > .535 and t > hairline(a) - .16 and not (abs(p[0]) > .080 and p[2] < .045 and p[1] > .62)
    e = skin.eyes(b)[1]; e.mirror = None; return [skin.cut(b, keep, 0, 'face_', 'head', 'head', half=False), e]
hairline = lambda a: np.interp(abs(np.mod(np.asarray(a) + pi, 2 * pi) - pi), [0, .45, .85, 1.15, 1.45, 1.8, 2.3, pi], [.74, .78, .96, 1.28, 1.72, 1.84, 1.95, 2.02])      # 머리선(정수리에서 잰 각)
def under(b):
    s, g = K.thick(b, .007, relax=6, mat='suit_', fold=.004, top=.56, k=.33), K.mitts(b, .004, .22)
    k = K.cull(s[0], S['cover'], .06); s[1].F = k.F[:, ::-1].copy(); K.tally(S['P'] + s + g); return s + g

def build(b):
    K.tailbones(b, 8); M, B = b.M, b.B; TAILS.clear(); P, add, pair = K.bag(); rng = np.random.default_rng(6); S['b'] = b; I = np.eye(3); o_ = pi / 2
    T, D = K.hug(bvh(b.V, b.T), M['torso2']), M['mantle']; CH, HD, PV, HR = {'chest': 1}, {'head': 1}, {'pelvis': 1}, {'wrR': 1}; TC = T.c; mid = lambda u: abs(2 * u - 1)
    # ───── 몸통: 검은 녹색 옻칠 흉갑과 등판, 꽃받침 모양 어깨 덮개
    cui = panel('cuirass', T, -1.20, 1.20, lambda u: .205 + .05 * mid(u) ** 1.3, lambda u: .395 - .045 * ss(.45, 1, mid(u)) + .010 * sin(pi * mid(u)), .014, .009, .007, 24, 9, 'lacq', CH, 'outfit', relief=lambda u, v, x, y: .006 * bump(u, .5, .05) + .006 * (bump(u, .27, .13) + bump(u, .73, .13)) * sin(pi * v), dens=2.)
    bck = panel('backplate', T, pi - 1.25, pi + 1.25, lambda u: .150 + .07 * mid(u), lambda u: .41 - .05 * ss(.5, 1, mid(u)), .014, .009, .007, 20, 8, 'lacq', CH, 'outfit')
    yoke = sheet('yoke', lambda u, v: D(pi + u * 2 * pi, lerp(.26, .86 + .16 * abs(cos(u * 2 * pi)) ** 2 + .07 * abs(sin(u * 2 * pi * 4)) ** .6, v), .018 + .006 * sin(pi * v)), loop(41), np.r_[0, .15, .4, .65, .85, 1], 'lacq', 'body7', 'outfit', .006, back=False, hem=(0, 0, 1, 1))
    S['cover'] = [cui, bck] + yoke; add(cui, bck, yoke)
    # 가슴의 꽃잎 판: 가운데에서 어깨로 포개져 올라간다
    for i, (y0, a1, y1, w, o) in enumerate(((.262, .98, .392, .050, .028),)):
        def f(s, v, y0=y0, a1=a1, y1=y1, w=w, o=o): a = lerp(.05, a1, v); y = lerp(y0, y1, v ** .8) + s * w * width(v, .35); return T(a, y, o + .016 * v ** 2 + .008 * (1 - s ** 2) + .010 * ss(.75, 1, v))
        pair(petal(f'bust{i}', f, 'petal', CH, 5, 7))
    O, R = frame(T, 0., .325, .030); add(revolve('hseat', [(.060, -.02), (.064, .002), (.058, .010), (.049, .010), (.044, .004), (.0004, .004)], O, rv(R), 'gold', CH, 'outfit', 22, dens=1.2), K.heart('heart', O + R[:, 2] * .006, R, .037, CH, 'gold'))
    # ───── 코르셋: 세로로 선 굵은 줄기 다발과 금 띠
    for i, a in enumerate(np.linspace(.16, pi - .16, 8)): y = np.array([.225, .17, .11, .05, -.005]) + .03 * cos(a) ** 2 * np.array([0, 0, 0, 0, -1]); p = T(a + .10 * np.array([.6, .2, 0, .2, .7]) * (1 if i % 2 else -1), y, .012); pair(loft(f'rib{i}', p, lambda v: .0245 * (1 - .28 * sin(pi * v)) * (.25 + .75 * ss(-.02, .09, v) * ss(1.02, .91, v)), 'stem', 'spine3', 'outfit', 6, 8, up=(sin(a), 0, cos(a))))
    a = np.linspace(0, 2 * pi, 26, endpoint=False)
    for nm, y, o, r, w_ in (('girdC', lambda a: .217 + .005 * cos(a), .034, .0085, .014), ('girdA', lambda a: .118 + .012 * cos(a), .026, .0090, .016), ('girdB', lambda a: -.012 - .022 * cos(a), .034, .0140, .024)): p = T(a, y(a), o); add(sweep(nm, p, [(-w_, 0), (-w_ * .7, r), (w_ * .7, r), (w_, 0)], 'gold', 'spine3' if nm[-1] in 'AC' else PV, 'outfit', up=T(a, y(a), o + .03) - p, closed=True))
    # 몸을 감고 오르는 덩굴
    v = loop(15); q = lambda t: T(lerp(-.9, 5.6, t), lerp(-.02, .385, t) + .02 * sin(t * 9), .034 + .008 * ss(.6, 1, t)); add(briar('vineT', q(v), .0125, 'body7', nt=13, size=.042, nu=6, nv=26, seed=1))
    # ───── 목: 금 테 두른 높은 깃
    add(sheet('gorget', lambda u, v: (lambda a, y: np.stack([sin(a) * (.082 - .020 * ss(0, .6, v) + .006 * v ** 3), y, lerp(-.012, .012, v) + cos(a) * (.080 - .014 * ss(0, .6, v) + .006 * v ** 3)], -1))(pi + u * 2 * pi, lerp(.462, .572, v) - .008 * cos(pi + u * 2 * pi)), loop(25), np.r_[0, .2, .45, .7, .9, 1], 'lacq', {'neck': .6, 'chest': .4}, 'outfit', .006, back=True, hem=(0, 0, 0, 1)))
    # ───── 부채꼴 깃: 머리 뒤로 펼친 꽃잎 일곱 장과 그 사이의 가시 살
    C0 = np.array([0, .455, -.075]); fan = lambda ph, r, o=0.: C0 + np.stack(np.broadcast_arrays(sin(ph) * r, cos(ph) * r, -.02 - .40 * (r - .05) * cos(ph * .8) - o + .30 * (r - .05) * abs(sin(ph)) ** 2), -1)
    for i, (ph, L, w) in enumerate(((0, .500, .128), (.42, .480, .124), (.83, .420, .116), (1.22, .330, .100))):
        def f(s, v, ph=ph, L=L, w=w, i=i): r = lerp(.055, L, v); x = s * w * width(v, .35); return fan(ph + x / np.maximum(r, .12), r, .012 * (i % 2) - .022 * s ** 2 * v + .050 * ss(.70, 1, v) ** 2)
        q = petal(f'fan{i}', f, 'petal', CH, 6, 7); add(q) if i == 0 else pair(q)
    for i, (ph, L) in enumerate(((.21, .56), (.63, .53), (1.03, .43))): r = np.linspace(.05, L, 6); pair(loft(f'fanrib{i}', fan(ph + 0 * r, r, -.012), lambda v: .0115 * (1 - v) ** .7 + .0012, 'thorn', CH, 'outfit', 5, 5))
    # ───── 어깨: 꽃잎 세 겹. 왼쪽에 큰 장미, 오른쪽에 가시
    SD = M['shoulder']; SH = lambda a, t, o: SD(a - pi / 2, t, o); RD = .125
    for j, (t0, L, w, n, spread, base, fl, w_) in enumerate(((.10, .20, .080, 3, 2.3, .040, .060, {'clL': .55, 'shUL': .45}), (.42, .20, .078, 4, 3.0, .028, .075, {'shUL': .75, 'clL': .25}), (.78, .19, .070, 5, 3.6, .014, .070, {'shUL': 1}))):
        for k in range(n):
            ac = (k / (n - 1) - .5) * spread
            def f(s, v, ac=ac, t0=t0, L=L, w=w, base=base, fl=fl): t = t0 + L * v / RD; x = s * w * width(v, .5); return SH(ac + x / (RD * np.maximum(sin(t), .42)), t, base + fl * v ** 2.2 + .022 * abs(s) ** 2.2 * sin(pi * v) - .012 * (1 - s ** 2) * ss(.7, 1, v) + .010 * k % .003)
            pair(petal(f'paul{j}{k}', f, 'petal', w_, 6, 7))
    O, R = frame(lambda a, y, o: SH(a, y, o), .0, .35, .045); n = unit(np.array([.55, .80, .20])); R = np.stack([unit(np.cross([0, 1, .2], n)), np.cross(n, unit(np.cross([0, 1, .2], n))), n], 1); add(rose('srose', B['shL'].p + n * .128, R, .150, {'clL': .6, 'shUL': .4}))
    c = B['shL'].p; add(K.other(thorns('sthorn', [(c + unit(np.array(d)) * .12, axes(d, (0, 0, -1)), z) for d, z in (((.45, .85, .1), .24), ((.80, .62, .30), .18), ((.72, .62, -.38), .19), ((.15, .95, -.25), .17))], {'clL': .6, 'shUL': .4}, n=7, m=6)))
    # ───── 등 뒤의 큰 가시 줄기 세 쌍
    big = lambda r: (lambda v: r * (1 - v) ** .62 + .002)
    for i, (pts, r, nt, sz, sd) in enumerate((([[.03, .33, -.09], [.10, .40, -.24], [.27, .62, -.36], [.41, .95, -.33], [.36, 1.22, -.22], [.22, 1.36, -.12]], .036, 11, .075, 2.), ([[.04, .27, -.09], [.17, .28, -.25], [.42, .42, -.36], [.62, .70, -.32], [.66, .95, -.20], [.58, 1.10, -.08]], .031, 10, .068, 4.), ([[.04, .20, -.08], [.16, .13, -.22], [.40, .10, -.34], [.62, .22, -.33], [.74, .42, -.24], [.73, .56, -.14]], .026, 8, .060, 1.))): pair(briar(f'back{i}', pts, big(r), CH, (0, .3, 1), nt, sz, 8, 16, 'bigstem', .14, .86, seed=sd))
    # ───── 치마: 앞이 갈라진 꽃잎 세 겹. 꽃잎 묶음마다 옷자락 뼈 하나
    def skirt(name, tail, ac, y0, L, w, o, fl, cu, nu=7, nv=8, mir=None, lift=(.055, .055)):
        def f(s, v):
            d = L * v; r0 = T.rad(np.full(np.shape(v), ac), np.maximum(y0 - d, -.05)) + o + fl * d ** 1.15 + cu * ss(.68, 1, v) ** 2; x = s * w * width(v, .62); y = y0 - d + cu * .55 * ss(.80, 1, v) ** 2 + .020 * s ** 2 * v; a = ac + x / np.maximum(r0, .17); r = r0 + np.where(s < 0, *lift) * abs(s) ** 2.4 * sin(pi * clamp(v * 1.05)) ** .8 - .02 * (1 - s ** 2) * v + .010 * sin(s * 5 + ac * 3) * v + .016 * abs(s) ** 3 * sin(v * 15 + ac * 9 + s) * ss(.12, .4, v); cx, cz = TC(np.maximum(y, -.10)); return np.stack([sin(a) * r, y, cz + cos(a) * r], -1)
        q = petal(name, f, 'petal', 'tail:' + tail, nu, nv); add(q)
        if mir:
            for x in q: z = flip_x(x); z.W = 'tail:' + mir; P.append(z)
        return f(np.array([0.]), np.array([0.]))[0], f(np.array([0.]), np.array([1.]))[0]
    def tail(n, a, z, m=None):
        TAILS.append((n, 'pelvis', a, z)); TAILS.append((m, 'pelvis', a * [-1, 1, 1], z * [-1, 1, 1])) if m else None
    tail('t0', *skirt('longA', 't0', pi, .000, 1.00, .235, .030, .30, .05, 9, 13)); tail('t1', *skirt('longB', 't1', 2.28, .000, .96, .225, .010, .27, .05, 9, 13, 't2', (.012, .012)), 't2'); tail('t3', *skirt('longC', 't3', 1.42, .000, .90, .205, .028, .24, .05, 9, 13, 't4'), 't4'); tail('t5', *skirt('longD', 't5', .68, -.005, .78, .150, .012, .20, .05, 8, 12, 't6', (.055, .010)), 't6')
    for n, t, m, ac, L, w, o, fl, li in (('midA', 't1', 't2', 2.72, .62, .180, .048, .40, (.050, .012)), ('midB', 't3', 't4', 1.86, .60, .175, .036, .39, (.010, .010)), ('midC', 't5', 't6', 1.02, .54, .155, .046, .37, (.050, .050))): skirt(n, t, ac, .005, L, w, o, fl, .055, 8, 11, mir=m, lift=li)
    skirt('topA', 't0', pi, .010, .33, .145, .070, .58, .045, 6, 7)
    for n, t, m, ac, L, w, o, li in (('topB', 't1', 't2', 2.30, .33, .140, .054, (.010, .010)), ('topC', 't3', 't4', 1.50, .32, .135, .070, (.050, .050)), ('topD', 't5', 't6', .74, .28, .115, .054, (.050, .010))): skirt(n, t, ac, .010, L, w, o, .58, .045, 6, 7, mir=m, lift=li)
    # 앞 가운데의 좁은 꽃받침 자락
    def tab(s, v): d = .52 * v; x = s * .078 * width(v, .75, .3); return np.stack([x, -.02 - d, .142 + .040 * ss(0, .1, d) + .22 * d ** 1.1 - .022 * s ** 2], -1)
    q = petal('tabard', tab, 'lacq', 'tail:t7', 5, 8, 1.9); add(q); tail('t7', tab(np.array([0.]), np.array([0.]))[0], tab(np.array([0.]), np.array([1.]))[0])
    O, R = frame(T, 0., -.030, .046); add(rose('brose', O, R, .050, PV, ((3, .30, .60, .02), (4, .66, .52, .14), (5, 1., .30, .28)), 'petal', 4, 4))
    # ───── 팔: 꽃받침 팔꿈치, 옻칠 팔뚝, 왼팔을 감은 덩굴
    F, U, SK, G = M['farm'], M['uarm'], M['shin'], M['thigh']; LA = {'elL': 1}
    band = lambda nm, f, y, o, r, w, mat='gold', n=16: (lambda a: (lambda p: sweep(nm, p, r, mat, w, 'outfit', up=f(a, 0 * a + y, o + .03) - p, closed=True, dens=.8))(f(a, 0 * a + y, o)))(np.linspace(0, 2 * pi, n, endpoint=False))
    pair(shell('vamb', F, o_ - 2.6, o_ + 2.6, lambda u: -.245 - .020 * mid(u), lambda u: -.055 + .045 * (1 - mid(u)) ** 1.5, .012, .008, .006, 12, 5, 'lacq', LA, 'outfit', dens=2., relief=lambda u, v, x, y: .010 * v ** 3 + .005 * bump(u, .5, .06))); pair(band('wrist', F, -.248, .017, rod(.0085, 5), LA))
    pair(thorns('elb', [(B['elL'].p + B['elL'].R @ np.array([.012, -.01, -.045]), axes(B['elL'].R @ unit(np.array([.25, .45, -1.])), B['elL'].R[:, 1]), .15)], LA, n=7, m=5)); pair(thorns('vthorn', [(F(o_, y, .012), axes(F(o_, y, .05) - F(o_, y, .0) + B['elL'].R[:, 1] * .02, B['elL'].R[:, 1]), z) for y, z in ((-.20, .050), (-.145, .062), (-.09, .075))], LA, n=6, m=4))
    t = loop(12); add(briar('vineA', U(lerp(0, 9., t), lerp(-.03, -.235, t), .022), .0115, {'shL': 1}, nt=9, size=.040, nu=6, nv=22, seed=3))
    # ───── 다리: 옻칠 허벅지판, 무릎, 정강이, 감아 오르는 덩굴
    pair(shell('cuisse', G, .30 - 1.25, .30 + 1.25, lambda u: -.375 + .03 * mid(u), lambda u: -.12 - .05 * mid(u), .012, .008, .006, 9, 4, 'lacq', {'hipL': 1}, 'outfit', dens=1.9, relief=lambda u, v, x, y: .006 * bump(u, .5, .06)))
    pair(shell('greave', SK, -1.9, 1.9, lambda u: -.415 + .02 * mid(u), lambda u: .075 - .14 * mid(u) ** 1.2, .012, .008, .006, 11, 7, 'lacq', {'knL': 1}, 'outfit', dens=2., relief=lambda u, v, x, y: .008 * bump(u, .5, .05) + .012 * v ** 4)); pair(band('ankle', SK, -.395, .018, rod(.0085, 5), {'knL': 1}))
    pair(thorns('knee', [(SK(0, .035, .010), axes([.0, .55, 1.], (0, 1, 0)), .115)], {'knL': 1}, n=7, m=5)); t = loop(12); pair(briar('vineL', G(lerp(.6, 7.6, t), lerp(-.36, -.10, t), .026), .0115, {'hipL': 1}, nt=8, size=.040, nu=6, nv=20, seed=5))
    q = K.boots(b, .86, 1.04, .030, mat='boot', k=.45); pair(q); X = q[0].V; X = X[X[:, 1] < X[:, 1].min() + .06]; c = X.mean(0); d = X[X[:, 2] > np.quantile(X[:, 2], .97)].mean(0) - c; d = unit(d * [1, 0, 1]); tip = c + d * ((X - c) @ d).max(); fl = b.H['floor']; e = lambda k, y: tip * [1, 0, 1] + d * k + [0, fl + y, 0]
    pair(K.horn('toe', [e(-.085, .050), e(-.03, .042), e(.02, .034), e(.055, .034), e(.085, .046)], .044, 'gold', 'foot', 8, 6, up=(0, 1, 0), pw=.62), thorns('heel', [(c - d * ((c - X) @ d).max() * .94 + [0, .055, 0], axes(unit(np.array([0, .5, 0]) - d), (0, 1, 0)), .085)], {'anL': 1}, n=6, m=4))
    # ───── 머리: 틀어 올린 머리, 가시 왕관, 반쪽 가면
    head(b, add, pair, rng)
    # ───── 장미 창
    O, R, r = K.grip(b, 'R', 0., .2); at = lambda s, x=0., z=0.: O + R @ np.array([x, s, z]); L0, L1 = -.11, .66; add(K.haft('spgrip', O, R, -.085, .085, .0185, HR, 'stem', wrap='strap', n=8))
    t = loop(9); add(briar('spear', [at(s, .006 * sin(s * 14), .006 * cos(s * 14)) for s in np.linspace(L0, L1, 12)], lambda v: .0195 + 0 * v, HR, R[:, 2], 0, nu=7, nv=16))
    add(briar('spvine', [at(s, .031 * sin(s * 15), .031 * cos(s * 15)) for s in np.linspace(.14, L1 - .03, 19)], .0085, HR, R[:, 2], 8, .045, 5, 26, seed=2), [revolve(f'spb{i}', [(.017, -.02), (.029, -.016), (.033, 0), (.029, .016), (.017, .02)], at(s), R, 'gold', HR, 'outfit', 12) for i, s in enumerate((-.10, .11, L1 - .02))])
    Q = np.stack([R[:, 0], -R[:, 2], R[:, 1]], 1); add(rose('sprose', at(L1 + .005), Q, .120, HR, ((4, .42, .85, .08), (5, .72, .62, .22), (6, 1., .30, .34))))
    e = np.linspace(0, 1, 9); add(K.edge('spblade', [at(L1 + .02 + .365 * x) for x in e], R[:, 0], np.interp(e, [0, .12, .30, .62, 1], [.020, .040, .062, .034, .002]), .020, 'thornblade', HR, fit=True)); add(K.horn('spbutt', [at(L0 + .02), at(L0 - .015), at(L0 - .04), at(L0 - .07)], .030, 'gold', HR, 6, 4, up=R[:, 2]))
    for p in P:                                                             # 뒤와 옆 자락은 다리를 함께 따라간다(뒷다리가 천을 뚫지 않게)
        if isinstance(p.W, str) and p.W[5:] in SHARE: K.drape2(b, [p], next(t for t in TAILS if t[0] == p.W[5:]), lambda V, k=SHARE[p.W[5:]]: k)
    S['P'] = P; return K.one(P)

def head(b, add, pair, rng):
    M = b.M; HD = {'head': 1}; I = np.eye(3); SK_ = M['skull']; HS = lambda a, t, o=0.: SK_(-np.asarray(a, float), t, o); HT = Tube(b.sub('head', 'neck', thr=.4), I, np.zeros(3), .56, .82, .3, 90, 144, lambda y: (0 * y, 0 * y + .035), (4, 3)); mid = lambda u: abs(2 * u - 1)
    line = hairline
    add(sheet('hairshell', lambda u, v: HS(u * 2 * pi, lerp(line(u * 2 * pi), .02, v), .004 + .014 * ss(0, .25, v)), loop(33), np.r_[0, .08, .2, .4, .6, .8, 1], 'hairm', HD, 'outfit', .006, back=False, dens=.8, hem=(0, 0, 0, 0)))
    prof = [(-1, 0), (-.45, .9), (.45, .9), (1, 0), (0, -.5)]; bun = np.array([0, cos(.62), -sin(.62)]); L = []; s = loop(12)
    for i, (k, w) in enumerate(((0, .021), (.13, .021), (.27, .020), (.42, .020), (.58, .020))):          # 앞머리: 한쪽에 다섯 가닥씩
        way = np.array([[.02, .60], [.34, .72], [.72, .88], [1.08, 1.16], [1.44, 1.50], [1.95, 1.46], [2.55, 1.12], [2.95, .80]]) * [1, 1 - k * .75] - [0, .03]; q = spline(way, s); of = .012 + .007 * sin(pi * s) + .003 * (i % 2); p = HS(q[:, 0], q[:, 1], of); L.append(taper('lockF', p, HS(q[:, 0], q[:, 1], of + .03) - p, np.array(prof) * [w, .012], np.interp(s, [0, .10, .5, 1], [.15, .8, 1, .5]), 'hairm', HD, 'outfit', .8))
    pair(L)
    for a in np.linspace(1.75, 2 * pi - 1.75, 8): q = np.linspace(float(hairline(a)) - .02, .70, 7); p = HS(lerp(a, pi, loop(7) * .75), q, .012 + .010 * sin(pi * loop(7))); add(taper('lockB', p, HS(lerp(a, pi, loop(7) * .75), q, .05) - p, np.array(prof) * [.026, .012], np.interp(loop(7), [0, .2, .6, 1], [.2, .9, 1, .5]), 'hairm', HD, 'outfit', .8))
    O = SK_(np.array(pi), np.array(.62), np.array(.030)); t = loop(22); an = t * 2 * pi * 2.2; ro = lerp(.050, .006, t ** 1.1); e1 = np.array([1., 0, 0]); e2 = np.cross(bun, e1); add(taper('bun', O + (ro * cos(an))[:, None] * e1 + (ro * sin(an))[:, None] * e2 + np.outer(.045 * t, bun), bun, rod(.021, 6), np.interp(t, [0, .08, .6, 1], [.5, 1, .9, .4]), 'hairm', HD, 'outfit', .8))
    for sx, a0, dy, z in ((1, .98, 0, 0), (1, 1.12, -.02, -.012)):                   # 뺨 옆으로 흘러내린 가닥
        p0 = HS(a0, line(a0) - .05, .012); p = np.array([p0, p0 + [.012, -.045, .012], p0 + [.008, -.100 + dy, .010 + z], p0 + [-.006, -.150 + dy, .012 + z], p0 + [.006, -.195 + dy, .018 + z]]); q = spline(p, loop(10)); pair(taper(f'side{dy != 0:d}', q, [1., 0, .6], np.array(prof) * [.014, .010], np.interp(loop(10), [0, .2, .6, 1], [.6, 1, .8, .03]), 'hairm', HD, 'outfit', .8))
    # 왕관: 금 띠와 바깥으로 벌어지며 솟는 가시. 앞이 가장 높다
    n_ = unit(np.array([0, 1., -.16])); CR = axes(n_, (0, 0, 1)); C = np.array([0, .808, .010]); cr = lambda a, h, r: C + (np.stack([sin(a) * r * .94, 0 * a + h, cos(a) * r * 1.08], -1)) @ CR.T; a = np.linspace(0, 2 * pi, 30, endpoint=False); p = cr(a, 0 * a, .098)
    add(sweep('crown', p, K.rbar(.034, .011, .4, 1), 'gold', HD, 'outfit', up=cr(a, 0 * a, .13) - p, closed=True, dens=1.2)); L = []
    for i, (a, h) in enumerate([(0, .34)] + [(s * x, h) for x, h in ((.42, .25), (.84, .29), (1.30, .21), (1.80, .24), (2.40, .17)) for s in (1, -1)]):
        a = np.array(a); q = [cr(a, .000, .100), cr(a, h * .22, .122), cr(a, h * .52, .136), cr(a, h * .80, .126), cr(a, h, .108 + .05 * h)]; L.append(loft(f'spike{i}', q, lambda v: .0185 * (1 - v) ** .7 + .001, 'crownth', HD, 'outfit', 5, 6, up=cr(a, 0, 1.) - C))
    add(L); a = np.linspace(0, 2 * pi, 44, endpoint=False); p = cr(a, .045 + .024 * sin(a * 7), .114); add(sweep('crownvine', p, rod(.0078, 4), 'stem', HD, 'outfit', up=np.repeat([[0, 1., 0]], 44, 0), closed=True, dens=.8))
    O, R = frame(lambda a, y, o: cr(a, y, .108 + o), 0., .004, .012); add(K.disc('crowngem', O, R, .021, .012, 'gem', HD, 12), ring('crowngemr', O, R, .0225, .0045, 'gold', HD, 'outfit', 14, 5))
    # 반쪽 가면(왼쪽 눈): 이마에서 광대까지. 끝은 꽃잎처럼 뾰족하고 눈은 빛나는 틈
    ey = S['b'].V[np.unique(np.concatenate([b.H['F'][i] for i, q in enumerate(b.H['FG']) if q == 'helper-l-eye']))].mean(0); S['eye'] = ey; mk = lambda a, y, o=0.: HT(a, y, o + .0035 * np.exp(-((y - ey[1]) / .02) ** 2))
    add(panel('mask', mk, -.10, 1.32, lambda u: ey[1] - .012 - .050 * bump(u, .52, .22) - .012 * bump(u, .14, .10) + .020 * ss(.75, 1, u), lambda u: ey[1] + .036 + .012 * bump(u, .3, .2) + .022 * ss(.55, 1, u), .0065, .0045, .004, 16, 9, 'mask', HD, 'outfit', gap=.010, dens=4.2))
    O, R = frame(HT, 1.15, ey[1] + .035, .018); add(rose('mrose', O, R, .042, HD, ((3, .30, .60, .02), (4, .66, .52, .14), (5, 1., .28, .28)), 'petal', 4, 4))

# ───────────────────────── 재질 ─────────────────────────
MATS = K.MATS + ('gem', 'face_', 'petal', 'stem', 'bigstem', 'thorn', 'crownth', 'thornblade', 'lacq', 'suit_', 'hairm', 'mask'); rgb, mix = K.rgb, K.mix
OLD = (1, .70, .36)                                                          # 바랜 금
def material(mt, c, m):
    P, d, ao, u, v = c['P'], c['d'], c['ao'], c['u'], c['v']; z = 0 * d
    if mt == 'face_':
        X = P - S['eye']; X[..., 0] = abs(P[..., 0]) - S['eye'][0]; x, y = X[..., 0], X[..., 1]; n = fbm(P, 40, 3, 2); e = np.exp(-(x / .026) ** 2 - ((y - .004) / .013) ** 2) * (P[..., 2] > .05); col = rgb(.66, .53, .50) * (.95 + .08 * n)[..., None]; col = mix(col, rgb(.50, .26, .27), .45 * np.exp(-((x - .018) / .018) ** 2 - ((y + .040) / .016) ** 2))
        w = clamp((x + .004) / .036); wing = ss(.0045, .0015, abs(y - .001 - .30 * x * (x > 0)) / (1.02 - w)) * (x > .008) * (w < 1); col = mix(col, rgb(.13, .020, .035), e * .72); lid = ss(.0182, .0164, np.linalg.norm(X, axis=-1)); col = mix(col, rgb(.012, .004, .006), np.maximum(lid * .95, wing * .9)); a_ = x + .010; b_ = y - .0205 - .30 * a_ + 5.2 * a_ ** 2; br = ss(.0034, .0018, abs(b_) / (1.05 - clamp(a_ / .046))) * (a_ > -.008) * (a_ < .046) * (P[..., 2] > .05); col = mix(col, rgb(.045, .010, .014), br * .92)
        lip = c['lip']; col = mix(col, rgb(.21, .004, .014), ss(.50, .88, lip)); return dict(col=col * (.60 + .40 * ss(.05, .8, ao))[..., None], rough=.46 - .22 * lip + .06 * n, metal=z, h=.0002 * n)
    if mt == 'petal':                                                       # 뿌리는 검붉고 가운데는 진홍, 가장자리는 검게 마른다
        s = abs(2 * u - 1); n = fbm(P, 16, 4, 3); fine = fbm(P, 60, 3, 7); L = np.maximum(c['L'], .01); t = u * 6 + .10 * sin(v * 5 + 3 * u); ln = lambda t: abs(np.mod(t, 1) - .5) / 6 * L                       # 잎맥은 뿌리에서 부채꼴로 벌어지고 위에서 한 번 더 갈라진다
        vein = np.maximum(ss(.0085, .0020, ln(t)), .75 * ss(.0070, .0015, ln(t + .5 + .25 * ss(.75, .40, v))) * ss(.36, .46, v) * ss(.10, .16, L)) * ss(.03, .15, v) * ss(.004, .016, d); puff = abs(sin(pi * (t + .5))) ** .6 * ss(.05, .3, v)
        col = mix(rgb(.075, .003, .010) + 0 * P, rgb(.330, .005, .018), ss(.05, .62, v + .12 * (n - .5))); col = mix(col, rgb(.60, .020, .040), ss(.45, .95, v) * ss(.32, .68, n) * .75); col = col * (.80 + .28 * puff)[..., None]; col = mix(col, rgb(.095, .002, .008), vein * .70);
        q = d + (n - .5) * .024; e = ss(.0150, .0070, q); rim = np.exp(-((q - .0200) / .0055) ** 2); col = mix(mix(col, rgb(.68, .10, .050), rim * .45), rgb(.050, .010, .008) * (.6 + .9 * fine)[..., None], e * .92)
        inn = c['inn']; col = col * (1 - .35 * inn)[..., None] * (.30 + .70 * ss(.08, .8, ao))[..., None]; return dict(col=col, rough=.66 + .16 * (n - .5) + .18 * e + .08 * vein, metal=z, h=.0030 * (n - .5) + .0026 * puff - .0026 * vein + .0012 * e, emi=ACC * (.050 * ss(.55, .05, v) * (1 - e))[..., None])
    if mt in ('stem', 'bigstem'):                                           # 결이 선 짙은 줄기. 큰 줄기는 끝으로 갈수록 붉게 달아오른다
        n = fbm(P, 24, 4, 5); w = abs(sin(u * 2 * pi * 2.5 + 3 * n)); col = mix(rgb(.008, .020, .010) + 0 * P, rgb(.040, .082, .026), ss(.25, .85, .6 * w + .5 * (n - .2))); col = mix(col, rgb(.13, .085, .030), ss(.62, .80, fbm(P, 11, 3, 9)) * .55); g = z
        if mt == 'bigstem' and c['H'].max() > 0: col = mix(col, rgb(.16, .008, .014), ss(.45, 1., v) * .9); g = ss(.55, .98, 1 - abs(fbm(P * [1, .35, 1], 22, 3, 13) * 2 - 1)) * ss(.50, 1., v)
        return dict(col=col * (.35 + .65 * ao)[..., None], rough=.52 + .25 * (n - .5), metal=z + .05, h=.004 * w + .002 * n, emi=ACC * ACC ** .3 * (.55 * g)[..., None])
    if mt == 'thorn': n = fbm(P, 40, 3, 4); col = mix(mix(rgb(.030, .055, .020) + 0 * P, rgb(.30, .012, .020), ss(.10, .55, v)), rgb(.035, .004, .008), ss(.65, 1, v)); return dict(col=col * (.7 + .5 * n)[..., None], rough=.30 + .15 * n, metal=z + .1, h=.001 * n, emi=ACC * (.10 * ss(.3, .55, v) * ss(.85, .55, v))[..., None])
    if mt == 'crownth': q = K.metal(c, base=.46, tint=OLD, edge=.8, rough=.30, border=False, verd=.25); k = ss(.55, 1., v); q['col'] = mix(q['col'], rgb(.20, .006, .014), k); q['metal'] = q['metal'] * (1 - .5 * k); q['emi'] = ACC * (.55 * k ** 2)[..., None]; return q
    if mt == 'thornblade': x = abs(c['q0']) / np.maximum(c['hw'], 1e-6); q = K.metal(c, base=.16, tint=(1, .55, .60), edge=.8, rough=.22, border=False); g = np.exp(-(x / .20) ** 2) * ss(.02, .12, v) * ss(1, .90, v); q['col'] = mix(q['col'], rgb(.7, .60, .60), ss(.55, .95, x) * .6); q['emi'] = ACC * (.95 * g)[..., None]; return q
    if mt == 'lacq':                                                       # 검은 녹색 옻칠, 바랜 금 테와 잎맥
        n = fbm(P, 9, 4, 6); f = fbm(P, 48, 3, 3); col = mix(rgb(.006, .018, .010) + 0 * P, rgb(.016, .052, .024), ss(.3, .75, n)); q = dict(col=col * (.45 + .55 * ao)[..., None], rough=.24 + .22 * (n - .3), metal=.35 + z, h=.0012 * (f - .5)); big = np.minimum(c['L'], c['H']) > .06; k = ss(.0130, .0100, d) * (d >= -.02) * big; ln = ss(.0034, .0016, abs(d - .0215)) * big; x = abs(u - .5) * c['L']; y = (c['sv'] - x * .8) / .062; w = abs(np.mod(y, 1) - .5) * .048; lf = np.maximum(ss(.0046, .0020, w) * ss(.028, .034, d) * ss(.0, .06, x), ss(.0050, .0026, x) * ss(.026, .030, d)) * big * .9 * (np.minimum(c['L'], c['H']) > .16); k = np.maximum(np.maximum(k, ln * .9), lf); g = K.metal(c, base=.50, tint=OLD, edge=.8, rough=.32, border=False, verd=.3)
        for a in ('col', 'rough', 'metal'): q[a] = mix(q[a], g[a], k) if a == 'col' else lerp(q[a], g[a], k)
        q['h'] = q['h'] + .0024 * k; return q
    if mt == 'suit_': n = fbm(P, 20, 4, 3); X = P.copy(); w = abs(sin((P[..., 1] + .35 * abs(P[..., 0])) * pi / .030)) ; return dict(col=mix(rgb(.006, .010, .008) + 0 * P, rgb(.022, .036, .022), w * .7 * ss(.3, .7, n))[...] * (.35 + .65 * ao)[..., None], rough=.62 - .1 * w, metal=z, h=.0022 * w)
    if mt == 'hairm': x, y = c['su'], c['sv']; k = .55 * noise(np.stack([x * 420, y * 9, 0 * x], -1), 1, 2) + .45 * noise(np.stack([x * 180, y * 5, 0 * x], -1), 1, 3); g = ss(.34, .70, k); return dict(col=rgb(.060, .010, .014) * (.25 + 1.5 * g)[..., None] * (.45 + .55 * ao)[..., None], rough=.42 - .12 * g, metal=z, h=.0012 * g)
    if mt == 'gem': r = np.hypot(c['px'], c['py']); return dict(col=rgb(.22, .004, .015) + 0 * P, rough=z + .08, metal=z, h=z, emi=ACC * (.10 + .45 * ss(1., .1, np.hypot(c['px'] + .25, c['py'] - .25)))[..., None])
    if mt == 'mask': return K.metal(c, base=.60, tint=OLD, edge=.95, rough=.24, border=False, verd=.18, dent=.4)
    if mt == 'gold': return K.metal(c, base=.52, tint=OLD, edge=.9, rough=.30, verd=.30)
    if mt == 'glove': return K.material(mt, c, ACC, tint=(.020, .022, .016), rough=.42)
    if mt == 'boot': return K.material(mt, c, ACC, tint=(.018, .024, .016), rough=.42)
    if mt == 'welt': q = K.material(mt, c, ACC); q['col'] = q['col'] * rgb(.10, .15, .08); return q
    return K.material(mt, c, ACC)

def finish(out, c, pid, parts, m):
    """부품 고유의 그림: 가면의 빛나는 눈 틈과 덩굴 새김"""
    name = np.array([p.name for p in parts]); sel = lambda *q: np.isin(pid, [i for i, x in enumerate(name) if x in q]); P = c['P']; e = S['eye']
    k = sel('mask'); x, y = P[..., 0] - e[0], P[..., 1] - e[1]; lid = (y - .0025 - .16 * x + 5.5 * x ** 2 - .001); slit = np.where(k & (abs(x) < .0225), ss(.0042, .0012, abs(lid)), 0); dark = np.where(k, ss(.0085, .0045, abs(lid)) * ss(.030, .024, abs(x)), 0); out['col'] = mix(out['col'], rgb(.010, .008, .008), dark); out['metal'] *= 1 - dark; out['h'] -= .002 * dark; out['emi'] += ACC * (.9 * slit)[..., None]
    w = np.where(k, np.exp(-((c['d'] - .0065) / .0011) ** 2), 0) * (1 - dark); out['h'] -= .0010 * w; out['col'] = mix(out['col'], rgb(.05, .035, .02), w * .8)
