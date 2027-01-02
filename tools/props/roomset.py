"""실내 무대의 도형과 등. 함수 하나가 조각 하나이고 아래쪽 SETS 가 무대마다 늘어놓는다. 좌표 약속은 rooms.py 와 src/rooms.js 머리글에 있다"""
from rooms import Piece, Room, LI, rs
from forge import *
from tale import heart
FLOOR = RX(-pi / 2); HERO = RY(0)
at = lambda x=0, y=0, z=0, ry=0, s=1: T(x, y, z) @ RY(ry) @ S(s)
OAK, PINE, DARK, IRON, STEEL_, BRASS_ = '#6b4a30', '#a07a50', '#3a2618', '#26272b', '#7d8288', '#b08a48'
PICT = lambda m, lay, rect, col='#ffffff', rough=1., **k: m.use(lay, col, rough, rect=rect, **k)
rnd = lambda a, b: float(rs.uniform(a, b))
def apron(m, x, z, d):
    """카메라가 벽 밖에 설 때 발치에 보이는 바닥: 벽 안 바닥의 가장자리 빛을 그대로 쓴다"""
    m.px = m.fl; m.ghost = True; [m.quad(*q) for q in (((-x - d, 0, z + d), (2 * x + 2 * d, 0, 0), (0, 0, -d)), ((-x - d, 0, z), (d, 0, 0), (0, 0, -2 * z)), ((x, 0, z), (d, 0, 0), (0, 0, -2 * z)))]; m.ghost = False; m.px = None

# ───── 천막 밑 얼음 창고(와 구덩이) ─────
ARC = lambda x, r=0.: 1.7 + (1.3 - r) * np.sqrt(np.maximum(0, 1 - (x / (4.5 - r)) ** 2)); XS, ZD, ZF, TOP = -2.75, -2.2, .9, 4.25   # 계단통: x 가 XS 보다 왼쪽, 문 벽 z, 앞 벽 z, 천장
def vault(m, x0, x1, z0, z1, n, r=0.):
    a0, a1 = np.arccos(np.clip(-x0 / (4.5 - r), -1, 1)), np.arccos(np.clip(-x1 / (4.5 - r), -1, 1)); a = np.linspace(a0, a1, n + 1); x = -np.cos(a) * (4.5 - r); y = 1.7 + np.sin(a) * (1.3 - r); z = np.linspace(z0, z1, 3); m.sheet(np.stack([np.tile(x, (3, 1)), np.tile(y, (3, 1)), np.tile(z[:, None], (1, n + 1))], -1), two=False)
def rib(m, x0, x1, z, w=.34, r=.13):
    vault(m, x0, x1, z - w / 2, z + w / 2, 22, r); a = np.linspace(np.arccos(np.clip(-x0 / 4.5, -1, 1)), np.arccos(np.clip(-x1 / 4.5, -1, 1)), 23); o = lambda q: np.stack([-np.cos(a) * (4.5 - q), 1.7 + np.sin(a) * (1.3 - q)], -1)
    for s in (1, -1): A, B = o(r), o(0); P = np.stack([A, B]) if s > 0 else np.stack([A, B])[:, ::-1]; m.sheet(np.concatenate([P, np.full((2, 23, 1), z + s * w / 2)], -1), two=False)
def cellar_shell(pit):
    m = Piece('shell', 52); BR = ('brick', '#8a6a58', 1.05); hole = [circle(1.1, 40) + [0, .8]] if pit else []
    m.use('flag', '#6d665c', 1., world=1); f0 = len(m.isl); m.poly([rect(9, 7), *[h[::-1] for h in hole]], FLOOR); m.fl = [(np.array([0., 1, 0]), np.array([-4.5, 0, 3.5]), np.array([1., 0, 0]), np.array([0, 0, -1.]), 9, 7, f0)]
    apron(m, 4.5, 3.5, 3.6); m.use(*BR, rot=1); vault(m, XS, 4.5, -3.5, 3.5, 30); vault(m, -4.5, XS, ZF, 3.5, 12)
    for z in (-1.9, 0.0, 1.9): rib(m, XS if z < ZF else -4.5, 4.5, z)
    m.use(*BR); arc = lambda x0, x1, n=22: [(x, ARC(x)) for x in np.linspace(x0, x1, n)]
    m.poly([np.array([(XS, 0), (4.5, 0), (4.5, 1.7), *arc(4.5, XS)[1:]])], T(0, 0, -3.5)); m.poly([np.array([(-4.5, 0), (4.5, 0), (4.5, 1.7), *arc(4.5, -4.5)[1:]])], T(0, 0, 3.5) @ RY(pi))
    m.quad((4.5, 0, -3.5), (0, 0, 7), (0, 1.7, 0)); m.quad((-4.5, 0, 3.5), (0, 0, ZF - 3.5), (0, 1.7, 0)); m.quad((-4.5, 0, ZF), (0, 0, ZD - ZF), (0, TOP, 0)); m.quad((XS, 0, ZD), (0, 0, -3.5 - ZD), (0, ARC(XS), 0))
    dw, dh = .96, 1.72; m.poly([rect(XS + 4.5, TOP) + [0, TOP / 2], (rect(dw, dh) + [-3.8 - (XS - 4.5) / 2, 2.2 + dh / 2])[::-1]], T((XS - 4.5) / 2, 0, ZD))     # 문이 난 벽
    m.poly([np.array([(ZD, ARC(XS)), (ZF, ARC(XS)), (ZF, TOP), (ZD, TOP)])], T(XS, 0, 0) @ RY(-pi / 2)); m.poly([np.array([(-x, y) for x, y in arc(-4.5, XS, 10)] + [(-XS, TOP), (4.5, TOP)])], T(0, 0, ZF) @ RY(pi))
    m.use('board', '#4a3524'); m.quad((-4.5, TOP, ZD), (XS + 4.5, 0, 0), (0, 0, ZF - ZD))
    m.use('marble', '#5c554c', 2.6); m.box(.16, .14, 7, x=4.44, y=1.7); m.box(.16, .14, 3.5 - ZF, x=-4.44, y=1.7, z=(3.5 + ZF) / 2)                                      # 궁륭이 얹힌 돌 띠
    m.use('board', '#5a4230'); m.beam((XS, ARC(XS) + .02, ZD), (XS, ARC(XS) + .02, ZF + .1), .17, .24, cham=True, b=.02); m.beam((-4.5, 2.78, ZF), (XS + .08, 2.78, ZF), .16, .2, cham=True, b=.02)
    for z in (-.95, .95): x1 = 4.37 * np.sqrt(1 - ((2.66 - 1.7) / 1.17) ** 2); m.beam((XS + .05, 2.62, z), (x1 + .25, 2.62, z), .15, .19, cham=True, b=.02)                          # 들보
    m.beam((-.02, 2.62, -1.02), (-.02, 2.62, 1.02), .11, .15, cham=True, b=.015)                                                                                                     # 전구가 매달린 가로목
    m.use('metal', '#3a3430', 1.1); [m.box(.05, .025, .12, x=-.02, y=2.53, z=z, b=.006) for z in (-.95, .95)]
    m.px = m.skin(((-3.8 - dw / 2, 2.2, ZD - .1), (dw, 0, 0), (0, dh, 0)), bake=False); m.ghost = True; m.use('plaster', '#ffb060', emit=1.2 if pit else 5., grp=1 if pit else 2); m.quad((-3.8 - dw / 2, 2.2, ZD - .12), (dw, 0, 0), (0, dh, 0)); m.ghost = False; m.px = None   # 문틈으로 보이는 위층의 불빛
    return m
def celldoor():
    m = Piece('celldoor', 110); W = [.15, .165, .14, .16, .15, .145]; x = -.48
    for i, w in enumerate(W):
        m.use('board', ['#6b4c34', '#5d412c', '#74543a'][i % 3], rot=1); g = .010 + .006 * (i % 2); m.box(w - g, 1.68 - .02 * (i % 3), .035, x=x + w / 2, y=.86 + .004 * i, b=.005, cham=True); x += w
    m.use('board', '#523824'); [m.box(.88, .11, .03, y=y, z=.032, b=.006, cham=True) for y in (.32, 1.4)]; m.beam((-.36, .40, .032), (.36, 1.32, .032), .03, .1, up=(0, 0, 1))
    m.use('metal', IRON, .9, .7); [m.box(.5, .045, .008, x=-.2, y=y, z=.052, b=.003) for y in (.32, 1.4)]; m.box(.06, .16, .01, x=.36, y=.86, z=.022, b=.004); m.sweep([(.36, .92, .03), (.36, .93, .075), (.36, .80, .075), (.36, .79, .03)], circle(.009, 6), k=8)
    m.use('board', '#4d3626', rot=1); [m.box(.1, 1.86, .12, x=s * .54, y=.9, z=.02, b=.01, cham=True) for s in (-1, 1)]; m.use('board', '#4d3626'); m.box(1.24, .12, .14, y=1.8, z=.02, b=.01, cham=True); return m
def stair():
    """계단: z +2(바닥)에서 -1(높이 2.2)까지 열한 단, 그 뒤에 층계참"""
    m = Piece('stair', 60); x0, w = -3.84, 1.2
    for i in range(11): m.use('board', ['#7a5b3e', '#6f5137', '#82634a'][i % 3], k=1.); m.box(w, .045, .30, x=x0 + .01 * (i % 2), y=.2 * (i + 1) - .022, z=2 - .2727 * (i + .5) + .012, b=.008, cham=True, R=RY(.012 * (i % 3 - 1)))
    for i in range(8): m.use('board', ['#7a5b3e', '#6b4f36'][i % 2], rot=1); m.box(.155, .04, 1.2, x=-4.42 + .163 * i, y=2.18, z=-1.6, b=.006, cham=True)
    m.use('board', '#5c432f'); [m.beam((x, -.02, 2.06), (x, 2.08, -.98), .05, .26) for x in (x0 - .58, x0 + .6)]; m.beam((-4.5, 2.08, -1.06), (XS, 2.08, -1.06), .1, .16); m.use('board', '#5c432f', rot=1); [m.box(.11, 2.02, .11, x=x, y=1.01, z=-1.06, b=.01, cham=True) for x in (-4.4, -3.22)]
    R = lambda z: 2.2 * (2 - z) / 3; m.use('board', '#6b4f36', rot=1); [m.box(.07, .98, .07, x=-3.21, y=R(z) + .42, z=z, b=.01, cham=True) for z in (1.86, .5, -.94)]; m.use('board', '#7d5d40'); m.beam((-3.21, R(2.0) + .93, 2.0), (-3.21, R(-.98) + .93, -.98), .08, .05, cham=True); m.beam((-3.21, R(1.9) + .5, 1.9), (-3.21, R(-.98) + .5, -.98), .03, .09); return m
def crate(name, open_=False, var=0):
    """나무 상자(0.95 x 0.6 x 0.6): 널 위에 얼음 글씨와 낙인, 모서리 각목, 못"""
    m = Piece(name, 50); w, h, d = .95, .6, .6; m.px = m.shell(w, h, d, faces='+x-x+z-z' if open_ else '+x-x+y+z-z'); t = .02; W = ['#b08a60', '#a47e56', '#b8946c'][var % 3]; E = '#8f6c48'
    for s in (1, -1):
        with m.at(RY(0 if s > 0 else pi)): PICT(m, 'crate', (0, 2, 512, 254) if (var + (s < 0)) % 2 == 0 else (0, 258, 512, 510), '#f4e8da'); m.quad((-w / 2 + .01, .01, d / 2 - t), (w - .02, 0, 0), (0, h - .02, 0)); m.use('board', E, rot=1); [m.box(.075, h, .022, x=x, y=h / 2, z=d / 2 - .009, b=.005, cham=True) for x in (-.415, .415)]; m.use('metal', IRON, 1., .6); [m.box(.012, .012, .006, x=x + e, y=y, z=d / 2 + .003, b=.004) for x in (-.415, .415) for e in (-.018, .018) for y in (.06, .3, .54)]
        with m.at(RY(s * pi / 2)): m.use('board', W); [m.box(d - .05, .182, .02, y=.1 + .2 * i, z=w / 2 - .016, b=.005, cham=True) for i in range(3)]; m.use('board', E); m.box(d - .02, .06, .022, y=.03, z=w / 2 - .004, b=.004); m.box(d - .02, .06, .022, y=h - .03, z=w / 2 - .004, b=.004)
    if not open_:
        for i in range(4): m.use('board', ['#a8835a', '#9a7550', '#b38d64'][(i + var) % 3]); m.box(w + .01 * ((i + var) % 2), .022, .146, x=.004 * (i % 3 - 1), y=h - .008 + .002 * (i % 2), z=-.225 + .15 * i, b=.005, cham=True)
        return m
    m.px = m.shell(w - .06, .47, d - .06, y=.05, faces='+y'); m.use('board', W)
    for s in (1, -1): m.quad((-s * (w / 2 - .03), 0, s * (-d / 2 + .03)), (s * (w - .06), 0, 0), (0, h, 0)); m.quad((s * (-w / 2 + .03), 0, s * (d / 2 - .03)), (0, 0, -s * (d - .06)), (0, h, 0))
    m.quad((-w / 2 + .03, .46, d / 2 - .03), (w - .06, 0, 0), (0, 0, -d + .06)); [m.box(*q, b=.004) for q in ((w - .008, .016, .03, 0, h - .009, d / 2 - .019), (w - .008, .016, .03, 0, h - .009, -d / 2 + .019), (.03, .016, d - .008, w / 2 - .019, h - .009, 0), (.03, .016, d - .008, -w / 2 + .019, h - .009, 0))]
    m.use('paper', '#b59a68', .55); g = np.random.RandomState(5 + var); X, Z = np.meshgrid(np.linspace(-.44, .44, 15), np.linspace(.26, -.26, 9)); m.sheet(np.stack([X, .49 + .03 * ss(.3, .44, abs(X)) + .035 * ss(.14, .26, abs(Z)) + .012 * g.rand(9, 15), Z], -1), two=False)                       # 기름종이
    for i in range(7):
        for j in range(2): x, z = -.355 + .118 * i, -.1 + .2 * j; m.use('paper', '#7c2018' if (i + j) % 3 else '#8d2a1c', .8, rot=1); m.lathe([[-.095, .021], [.095, .021]], 9, x=x, y=.525 + .006 * ((i * 3 + j) % 3), z=z, R=RX(pi / 2) @ RZ(0), b=.002); m.use('paper', '#c8b48c', .8); m.lathe([[-.02, .0222], [.02, .0222]], 9, x=x, y=.525 + .006 * ((i * 3 + j) % 3), z=z, R=RX(pi / 2), cap=(0, 0)); m.use('cloth', '#c9b98e'); m.tube([(x, .53, z + (.095 if j else -.095)), (x + .01, .56, z + (.12 if j else -.12)), (x + .03, .55, z + (.15 if j else -.15))], .003, 3, 3, cap=(0, 0))
    return m
def cratelid():
    """열리는 상자의 뚜껑. 원점은 경첩(뒤쪽 윗모서리), 앞은 +z. 덮였을 때 다른 상자의 윗면과 같은 널이다. 겉은 덮인 자리의 빛을, 속은 다 열린 자리의 빛을 받는다"""
    m = Piece('lid', 60); m.sep = True; a = 1.15; m.px = m.skin(((-.475, .004, .6), (.95, 0, 0), (0, 0, -.6)), ((-.475, 0, 0), (.95, 0, 0), (0, .6 * sin(a), .6 * cos(a))), probe=True)
    for i in range(4): m.use('board', ['#a8835a', '#9a7550', '#b38d64'][(i + 2) % 3]); m.box(.95 + .01 * (i % 2), .022, .146, x=.004 * (i % 3 - 1), y=-.008 + .002 * (i % 2), z=.075 + .15 * i, b=.005, cham=True)
    m.use('board', '#8f6c48', rot=1); [m.box(.07, .02, .5, x=x, y=-.029, z=.3, b=.005, cham=True) for x in (-.33, .33)]
    with m.at(T(0, -.0195, .128), RX(pi / 2)):                                                           # 헬의 도장: 널에 지진 금 간 심장
        for c, k, z in (('#4a3322', 1.16, .0004), ('#0d0806', 1., .0009)): m.use('board', c, 1.2); [m.poly([q * k], T(0, 0, z)) for q in heart(.1)]
    return m
def straw(m, fl, spots, col=('#8f7743', '#7d6537', '#a08a58')):
    """바닥에 흩어진 짚. 빛은 바닥의 것을 쓴다"""
    m.px = fl; m.ghost = True
    for cx, cz, r, n in spots:
        for _ in range(n): a, q, L, y = rnd(0, 6.28), r * np.sqrt(rs.rand()), rnd(.06, .2), rnd(.004, .016); x, z = cx + q * cos(rnd(0, 6.28)), cz + q * sin(rnd(0, 6.28)) * .8; d = np.array([cos(a), 0, sin(a)]) * L; u = np.array([-sin(a), 0, cos(a)]) * rnd(.0016, .0034); m.use('board', col[rs.randint(3)], 1.1); m.quad((x, y, z), d + [0, rnd(-.003, .012), 0], -u if np.cross(d, -u)[1] > 0 else u)
    m.ghost = False; m.px = None
def iceblk():
    m = Piece('iceblk', 60); m.use('ice', '#b9d4e2', .35, emit=.012); m.soft(.62, .28, .34, r=.055, n=2, top=.012); return m
def barrel():
    m = Piece('barrel', 60); m.use('board', '#6d4f36', rot=1); m.lathe([[0, .235], [.2, .285], [.42, .3], [.64, .285], [.84, .235]], 20, cap=(0, 0), b=.01); m.use('metal', '#34302e', 1.2, .5); [m.lathe([[y - .025, r + .004], [y + .025, r + .004]], 20, cap=(0, 0)) for y, r in ((.09, .262), (.24, .289), (.6, .289), (.75, .262))]; m.use('board', '#5d432e'); m.lathe([[.80, .236], [.8, .001]], 20, cap=(0, 0)); return m
def bulb():
    """들보에 매달린 전구(게임에서 흔들린다). 원점은 매단 자리"""
    m = Piece('bulb'); m.live = True; m.use('cloth', '#1c1a18'); m.tube([(0, 0, 0), (0, -.13, 0)], .0045, 5, 1, cap=(0, 0)); m.use('metal', '#4a3a24', .7, .8); m.lathe([[-.175, .016], [-.165, .021], [-.13, .019], [-.12, .008]], 12); m.use('plaster', '#ffd9b0', .2, emit=8.); m.lathe([[-.262, .001], [-.256, .018], [-.236, .0295], [-.214, .0285], [-.186, .015], [-.172, .014]], 14, cap=(0, 0)); return m
def chainpile():
    m = Piece('chainpile', 60); m.use('metal', '#55504a', .9, .8); g = np.random.RandomState(4)
    for i in range(46): a = i * .62; r = .09 + .11 * abs(sin(i * .37)) + .02 * g.rand(); m_add(m, T(cos(a) * r, .012 + .05 * max(0, 1 - r / .2) + .012 * (i % 3), sin(a) * r) @ RY(a + pi / 2) @ RZ(pi / 2 * (i % 2)) @ RX(.5 * (i % 2)))
    m.use('metal', '#8a7038', .8, .8); m.box(.07, .06, .028, x=.24, y=.03, z=.1, b=.006, cham=True, R=RX(-pi / 2)); return m
def m_add(m, M):
    with m.at(M): m.sweep([(cos(t) * .017, 0, sin(t) * .032) for t in np.linspace(0, 2 * pi, 9)], circle(.0058, 4), smooth=False, cap=(0, 0))
def cellar_lamps(): return [lambda L: L('POINT', (0, 2.19, 0), 95, sx=.035), lambda L: [L('AREA', (-3.8, 3.15, ZD - .42), 900, to=(-3.8, 2.9, 0), sx=1.0, sy=1.8)], 'ao']
def cellar():
    r = Room('cellar'); sh = r.put(cellar_shell(False)); r.put(celldoor(), at(-3.8, 2.2, ZD + .01)); r.put(stair()); C = [crate('crateA', var=0), crate('crateB', var=1)]; O = crate('crateO', True, 2); put = {0: [], 1: [], 2: []}; tints = {0: [], 1: [], 2: []}; H = [4, 4, 4, 4, 4]; F = [3, 3, 1, 1, 1]; n = 0                                     # 앞줄 오른쪽이 낮아야 전구의 빛이 열린 뚜껑 속까지 든다
    for row, (z, Hs) in enumerate(((-2.9, H), (-2.18, F))):
        for c, h in enumerate(Hs):
            for j in range(h):
                x = -1.0 + 1.04 * c + rnd(-.03, .03); top = j == h - 1; op = (row, c) == (1, 4); k = 2 if op else int(rs.randint(2)); M = at(x, .602 * j, z + rnd(-.03, .03), rnd(-.06, .06) + (pi if not op and rs.rand() < .5 else 0)); put[k].append(at(3.16, 0, -2.18) if op else M); q = rnd(.86, 1.04); tints[k].append((q, q * rnd(.97, 1.), q * rnd(.93, 1.))); n += 1
    put[0].append(at(.9, 0, -.9, .12)); tints[0].append((1, 1, 1)); n += 1; r.extra['crates'] = n
    r.put(C[0], *put[0], tint=tints[0]); r.put(C[1], *put[1], tint=tints[1]); r.put(O, *put[2], tint=tints[2]); r.put(cratelid(), at(3.16, .6, -2.48), tint=tints[2])
    d = Piece('dress', 46); straw(d, sh.fl, [(-.6, -1.3, .8, 260), (2.3, -1.3, 1., 300), (.9, -.7, .8, 220), (3.3, 1.9, .9, 220), (-2.2, .6, 1.2, 90), (.6, 1.2, 1.8, 90)]); r.put(d)
    w = Piece('wires', 70); w.use('cloth', '#5a1512', .7); J = (.9, .68, -.92)
    for i, (p, c) in enumerate(([[(-1., 1.82, -1.9), (-.99, 1.4, -1.81), (-.9, .2, -1.8), (-.6, .012, -1.5), (-.1, .012, -1.35), (.35, .012, -1.1), (.43, .3, -.98), (.5, .61, -.95), J], '#6a1612'], [[(2.1, .62, -1.9), (2.08, .605, -1.84), (2.04, .25, -1.81), (1.96, .012, -1.66), (1.8, .012, -1.5), (1.55, .012, -1.2), (1.42, .25, -.98), (1.33, .61, -.95), J], '#22201e'], [[(3.15, .62, -1.9), (3.1, .3, -1.84), (2.9, .012, -1.66), (2.4, .012, -1.28), (1.9, .012, -1.02), (1.5, .012, -.9), (1.43, .3, -.84), (1.33, .61, -.84), J], '#6a1612'], [[(1.1, .62, -1.9), (1.08, .605, -1.86), (1.06, .25, -1.83), (1.02, .012, -1.66), (.95, .012, -1.3), (.92, .3, -1.22), (.92, .61, -1.2), J], '#22201e'])): w.use('cloth', c, .6); w.tube(p, .006, 5, 26, cap=(0, 0))
    r.put(w); r.put(iceblk(), at(3.75, 0, 2.3, .1), at(3.1, 0, 2.5, -.2), at(3.45, .3, 2.38, .35), at(3.85, 0, 1.62, 1.4)); r.put(barrel(), at(-4.1, 0, -.5), at(-3.65, 0, -1.75), at(4.05, 0, .55), at(-3.6, 0, 3.05)); r.put(chainpile(), at(-2.6, 0, 1.75)); r.put(bulb(), at(-.02, 2.545, 0)); r.lamps = cellar_lamps(); return r

# ───── 방 셋이 함께 쓰는 것 ─────
def floor_(m, x, z, lay, col, rough=1., k=1., rot=0):
    m.use(lay, col, rough, world=1, k=k, rot=rot); f0 = len(m.isl); m.quad((-x, 0, z), (2 * x, 0, 0), (0, 0, -2 * z)); m.fl = [(np.array([0., 1, 0]), np.array([-x, 0, z], float), np.array([1., 0, 0]), np.array([0, 0, -1.]), 2 * x, 2 * z, f0)]
def raised(m, x0, y0, x1, y1, z0=0., z1=.022, b=.045, lip=.012):
    """벽판의 파인 자리와 그 안의 도드라진 널"""
    P = lambda i, z: np.array([(x0 + i, y0 + i, z), (x1 - i, y0 + i, z), (x1 - i, y1 - i, z), (x0 + i, y1 - i, z)]); L = [P(0, z0), P(lip, z0 - .02), P(lip + .012, z0 - .02), P(lip + .012 + b, z1 - .02)]
    for a, b_ in zip(L, L[1:]): [m.sheet(np.array([[a[i], a[(i + 1) % 4]], [b_[i], b_[(i + 1) % 4]]]), two=False) for i in range(4)]
    m.quad(L[-1][0], L[-1][1] - L[-1][0], L[-1][3] - L[-1][0])
def panels(m, x0, x1, n, M, c=('#4a2f1d', '#543622'), h=3.4, hole=None):
    """나무 벽판: 걸레받이, 아래 널, 허리 몰딩, 위 널, 처마. hole: 창이나 문 [x0, y0, x1, y1]"""
    w = (x1 - x0) / n
    with m.at(M):
        R = []; 
        for i in range(n):
            a, b = x0 + i * w + .07, x0 + (i + 1) * w - .07
            for y0, y1 in ((.26, .92), (1.10, h - .34)):
                if hole and a < hole[2] and b > hole[0] and y0 < hole[3] and y1 > hole[1]: continue
                R.append((a, y0, b, y1))
        H = [np.array([(a, y0), (b, y0), (b, y1), (a, y1)])[::-1] for a, y0, b, y1 in R] + ([np.array([(hole[0], hole[1]), (hole[2], hole[1]), (hole[2], hole[3]), (hole[0], hole[3])])[::-1]] if hole else []); m.use('board', c[0], .8, rot=1); m.poly([np.array([(x0, 0), (x1, 0), (x1, h), (x0, h)], float), *H])
        for r in R: m.use('board', c[1], .7, rot=1); raised(m, *r)
        seg = [(x0, x1)] if not hole else [(x0, hole[0]), (hole[2], x1)]; m.use('board', c[0], .7)
        for s0, s1 in ([(x0, x1)] if not hole or hole[1] > .2 else seg):
            if s1 - s0 > .02: m.box(s1 - s0, .17, .03, x=(s0 + s1) / 2, y=.085, z=.015, b=.01, cham=True)
        for s0, s1 in ([(x0, x1)] if not hole or hole[1] > 1.05 else seg):
            if s1 - s0 > .02: m.box(s1 - s0, .06, .045, x=(s0 + s1) / 2, y=1.01, z=.02, b=.015, cham=True)
        m.box(x1 - x0, .12, .10, x=(x0 + x1) / 2, y=h - .06, z=.05, b=.035, cham=True); m.box(x1 - x0, .05, .05, x=(x0 + x1) / 2, y=h - .18, z=.025, b=.015, cham=True)
def picture(m, x, y, z, w, h, pic, rect_, col='#ffffff', fr='#7a5a26', t=.055, metal=.55, gl=.5):
    """액자: 네 변의 틀과 그림"""
    PICT(m, pic, rect_, col, gl); m.quad((x - w / 2, y - h / 2, z + .018), (w, 0, 0), (0, h, 0)); m.use('board', fr, .7, metal); W, H = w + 2 * t, h + 2 * t; [m.box(W, t, .035, x=x, y=y + s * (h + t) / 2, z=z + .018, b=.012, cham=True) for s in (-1, 1)]; [m.box(t, h, .035, x=x + s * (w + t) / 2, y=y, z=z + .018, b=.012, cham=True) for s in (-1, 1)]
def both(m, P): m.sheet(P, two=False); m.sheet(P[:, ::-1], two=False)
def disc(m, rad, M, pic, rect_, col='#ffffff', gl=.5, n=24, **k): PICT(m, pic, rect_, col, gl, **k); m.poly([circle(rad, n)], M)
def curtain(m, x0, x1, y0, y1, z, n=6, amp=.05, lay='cloth', col='#4a1418', pinch=None):
    """주름진 커튼. pinch: 끈으로 묶은 높이"""
    u = np.linspace(0, 1, n * 6 + 1); V = np.linspace(0, 1, 9); g = np.random.RandomState(int(abs(x0) * 97) + n); ph = np.cumsum(g.uniform(.75, 1.25, len(u))); ph = (ph - ph[0]) / (ph[-1] - ph[0]) * n * 2 * pi; P = []
    for v in V: y = y0 + (y1 - y0) * v; q = 0 if pinch is None else np.exp(-((y - pinch) / .42) ** 2); X = x0 + (x1 - x0) * (u * (1 - .62 * q)); a = amp * (1.15 - .5 * v) * (1 - .4 * q); P.append(np.stack([X, np.full(len(u), y), z + a * sin(ph) + .012 * sin(ph * 2.3 + y * 2)], -1))
    P = np.stack(P); m.use(lay, col, 1.); m.sheet(P if x1 > x0 else P[:, ::-1], two=False)
def legs(m, w, d, h, r=.022, n=7, sq=False): [m.box(r * 2, h, r * 2, x=x, y=h / 2, z=z, b=.005, cham=True) if sq else m.lathe([[0, r * .7], [h * .12, r * .8], [h * .2, r * 1.15], [h * .28, r * .8], [h * .8, r * 1.1], [h, r * 1.2]], n, x=x, z=z, cap=(0, 0)) for x in (-w / 2, w / 2) for z in (-d / 2, d / 2)]
def bottle(m, x, y, z, h=.16, r=.03, col='#3a2412', lab=None, cork='#8a7448', n=10):
    m.use('marble', col, .12); m.lathe([[0, r * .9], [.006, r], [h * .62, r], [h * .76, r * .4], [h * .94, r * .36]], n, x=x, y=y, z=z, cap=(0, 0)); m.use('cork', cork); m.lathe([[h * .9, r * .34], [h, r * .36], [h + .001, .001]], 8, x=x, y=y, z=z, cap=(0, 0))
    if lab: PICT(m, 'misc', lab, '#e8dcc0', .8); a = np.linspace(-1.15, 1.15, 6); m.sheet(np.stack([np.tile(x + sin(a) * (r + .0012), (2, 1)), np.array([[y + h * .1], [y + h * .55]]) * np.ones((1, 6)), np.tile(z + cos(a) * (r + .0012), (2, 1))], -1), two=False)
def phone(m, x, y, z, ry=0., col='#101010'):
    with m.at(at(x, y, z, ry)):
        m.use('leather', col, .35); m.soft(.2, .075, .2, r=.03, n=2, top=.03); m.box(.05, .05, .06, x=-.045, y=.115, b=.01); m.box(.05, .05, .06, x=.045, y=.115, b=.01); m.sweep([(-.115, .135, 0), (-.06, .165, 0), (.06, .165, 0), (.115, .135, 0)], circle(.016, 7), k=6); [m.lathe([[-.03, .028], [0, .031], [.02, .02]], 9, x=s * .115, y=.13, R=RZ(-s * .25), cap=(1, 1)) for s in (-1, 1)]; disc(m, .06, T(0, .07, .075) @ RX(-.5), 'misc', (2, 130, 126, 254), n=16)
def papers(m, x, y, z, n=3, rect_=(256, 256, 384, 384), ry=0., col='#cfc4a6'):
    for i in range(n):
        with m.at(at(x + rnd(-.02, .02), y + .0012 * (i + 1), z + rnd(-.02, .02), ry + rnd(-.25, .25)), FLOOR): PICT(m, 'misc', rect_, col, .9); m.quad((-.105, -.148, 0), (.21, 0, 0), (0, .297, 0))
def door(m, w, h, M, c=('#4a2f1d', '#3d2617'), glass=None, knob=1):
    """문과 문틀(+z 를 본다)"""
    with m.at(M):
        m.use('board', c[1], .7, rot=1); [m.box(.12, h + .1, .1, x=s * (w / 2 + .05), y=(h + .1) / 2, z=.02, b=.018, cham=True) for s in (-1, 1)]; m.use('board', c[1], .7); m.box(w + .34, .14, .12, y=h + .1, z=.02, b=.02, cham=True); R = [(-w / 2 + .12, .2, w / 2 - .12, .92), (-w / 2 + .12, 1.08, w / 2 - .12, h - .14)]; m.use('board', c[0], .7, rot=1); m.poly([np.array([(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]), *[np.array([(a, b), (c_, b), (c_, d), (a, d)])[::-1] for a, b, c_, d in R]], T(0, 0, .012)); raised(m, *R[0], .012, .034)
        if glass: m.use('plaster', glass, .3, emit=.10, grp=3); m.quad((R[1][0], R[1][1], .004), (R[1][2] - R[1][0], 0, 0), (0, R[1][3] - R[1][1], 0))
        else: raised(m, *R[1], .012, .034)
        m.use('metal', BRASS_, .5, .9); m.box(.05, .2, .008, x=knob * (w / 2 - .06), y=1.0, z=.018, b=.003); m.lathe([[0, .012], [.03, .012], [.04, .026], [.06, .028], [.07, .002]], 12, x=knob * (w / 2 - .06), y=1.02, z=.02, R=RX(pi / 2), cap=(0, 0))

# ───── 네크로스의 서재 ─────
WIN = (.5, .55, 3.0, 2.95)                                                                                # 창: x0, y0, x1, y1 (뒷벽 z -3)
def study_shell():
    m = Piece('shell', 46); floor_(m, 4, 3, 'parq', '#5a3c26', .55); apron(m, 4, 3, 3.5); B = T(0, 0, -3); panels(m, -4, 4, 8, B, hole=WIN); panels(m, -3, 3, 6, T(-4, 0, 0) @ RY(pi / 2)); panels(m, -3, 3, 6, T(4, 0, 0) @ RY(-pi / 2), hole=(.95, -.01, 2.05, 2.3)); panels(m, -4, 4, 8, T(0, 0, 3) @ RY(pi))
    m.use('board', '#3c2819', .9); m.quad((-4, 3.4, -3), (8, 0, 0), (0, 0, 6)); m.use('board', '#4a2f1d', .8); [m.box(8, .15, .2, y=3.325, z=z, b=.025, cham=True) for z in (-1.5, 0, 1.5)]; m.use('board', '#4a2f1d', .8, rot=1); [m.box(.2, .15, 6, x=x, y=3.33, b=.025, cham=True) for x in (-2.67, -.9, .9, 2.67)]
    x0, y0, x1, y1 = WIN; m.use('board', '#3d2617', .7); d = .26; m.quad((x0, y0, -3 - d), (0, 0, d), (0, y1 - y0, 0)); m.quad((x1, y0, -3), (0, 0, -d), (0, y1 - y0, 0)); m.quad((x0, y1, -3 - d), (x1 - x0, 0, 0), (0, 0, d)); m.box(x1 - x0 + .2, .05, d + .1, x=(x0 + x1) / 2, y=y0 - .025, z=-3 - d / 2 + .05, b=.015, cham=True)
    m.use('board', '#2e1d12', .7); W = x1 - x0; [m.box(.045 if i % 3 else .07, y1 - y0, .05, x=x0 + W * i / 6, y=(y0 + y1) / 2, z=-3.2, b=.01, cham=True) for i in range(7)]; [m.box(W, .03 if j != 3 else .06, .045, x=(x0 + x1) / 2, y=y0 + (y1 - y0) * j / 5, z=-3.2, b=.008, cham=True) for j in range(6)]
    m.use('board', '#3d2617', .7); [m.box(.11, y1 - y0 + .22, .05, x=x, y=(y0 + y1) / 2, z=-2.98, b=.015, cham=True) for x in (x0 - .05, x1 + .05)]; m.box(W + .9, .2, .16, x=(x0 + x1) / 2, y=y1 + .16, z=-2.92, b=.03, cham=True)
    curtain(m, x0 - .38, x0 + .34, .03, y1 + .1, -2.86, 5, .05, col='#4d1218', pinch=1.2); curtain(m, x1 + .38, x1 - .34, .03, y1 + .1, -2.86, 5, .05, col='#4d1218', pinch=1.2)
    door(m, 1.1, 2.3, T(3.99, 0, 1.5) @ RY(-pi / 2)); return m
def bookcase():
    """책장(2.7 x 2.9): 칸마다 책등 그림을 입힌 책 묶음"""
    m = Piece('bookcase', 46); w, h, d = 2.7, 2.9, .34; C = '#3f2818'; m.use('board', '#24160d', 1.); m.quad((-w / 2, 0, .02), (w, 0, 0), (0, h, 0)); m.use('board', C, .7, rot=1); [m.box(.05, h, d, x=x, y=h / 2, z=d / 2, b=.01, cham=True) for x in np.linspace(-w / 2, w / 2, 4)]; m.use('board', C, .7); [m.box(w, .035, d - .02, y=y, z=d / 2, b=.008, cham=True) for y in (.12, .5, .88, 1.26, 1.64, 2.02, 2.4)]; m.box(w + .1, .1, d + .06, y=h, z=d / 2, b=.03, cham=True); m.box(w, .12, d, y=.06, z=d / 2, b=.01, cham=True); g = np.random.RandomState(8); tint = ['#ffffff', '#d8c8b8', '#c8d0c0', '#e8d8c0', '#b8a898']
    for r, y in enumerate((.137, .517, .897, 1.277, 1.657, 2.037, 2.417)):
        for c in range(3):
            x = -w / 2 + .035 + c * w / 3; X1 = x + w / 3 - .07
            while x < X1 - .05:
                k = int(g.randint(3, 9)); bw = .034; W_ = min(k * bw, X1 - x); k = max(1, int(W_ / bw)); W_ = k * bw; bh = g.uniform(.23, .315) * (.95 if r else 1); i = int(g.randint(0, 32 - k)); j = int(g.randint(0, 2)); z = d - .06 - g.uniform(0, .05)
                if g.rand() < .12: x += g.uniform(.05, .14); continue
                with m.at(T(x + W_ / 2, y, z)): PICT(m, 'spines', (i * 16, j * 256 + 2, (i + k) * 16, j * 256 + 254), tint[g.randint(5)], .8); m.quad((-W_ / 2, 0, 0), (W_, 0, 0), (0, bh, 0)); m.use('paper', '#a89a78', 1.); m.quad((-W_ / 2, bh, 0), (W_, 0, 0), (0, 0, -.18)); m.use('leather', '#3a2418', 1.); m.quad((W_ / 2, 0, 0), (0, 0, -.18), (0, bh, 0)); m.quad((-W_ / 2, 0, -.18), (0, 0, .18), (0, bh, 0))
                x += W_ + .002
    return m
def fireplace():
    """벽난로: 굴뚝 벽, 돌 테, 선반, 벽돌 화실, 장작. 원점은 벽 바닥, +z 가 방 안쪽"""
    m = Piece('fireplace', 60); W, D, ow, oh = 1.9, .42, .96, .82; M1, M2 = ('marble', '#3f4a45', .45), ('marble', '#59645e', .45); m.use('board', '#4a2f1d', .8, rot=1); m.quad((-W / 2, 1.3, D), (W, 0, 0), (0, 2.1, 0)); raised(m, -W / 2 + .12, 1.42, W / 2 - .12, 3.05, D, D + .03, .05); [m.quad((s * W / 2, 0, D if s > 0 else 0), (0, 0, -s * D), (0, 3.4, 0)) for s in (-1, 1)]
    m.use(*M1); m.poly([rect(W, 1.3) + [0, .65], (rect(ow, oh) + [0, oh / 2])[::-1]], T(0, 0, D)); m.use(*M2); [m.box(.2, 1.05, .07, x=s * .66, y=.56, z=D + .03, b=.015, cham=True) for s in (-1, 1)]; [m.box(.25, .09, .1, x=s * .66, y=y, z=D + .04, b=.018, cham=True) for s in (-1, 1) for y in (.045, 1.1)]; m.box(1.1, .2, .05, y=1.0, z=D + .02, b=.02, cham=True); m.box(W + .22, .07, D * .55 + .2, y=1.235, z=D + .02, b=.022, cham=True); m.box(W + .1, .05, .2, y=1.175, z=D + .03, b=.018, cham=True); m.box(1.7, .05, .5, y=.025, z=D + .24, b=.012, cham=True)
    m.use('brick', '#40322a', 1.); d = .36; m.quad((-ow / 2, 0, D - d), (ow, 0, 0), (0, oh, 0)); m.quad((-ow / 2, 0, D), (0, oh, 0), (0, 0, -d)); m.quad((ow / 2, 0, D), (0, 0, -d), (0, oh, 0)); m.use('brick', '#1c1512'); m.quad((-ow / 2, 0, D), (ow, 0, 0), (0, 0, -d)); m.quad((-ow / 2, oh, D - d), (ow, 0, 0), (0, 0, d))
    m.use('metal', IRON, 1., .6); [m.bar([(x, .05, D - .02), (x, .09, D - .06), (x, .09, D - .3)], .018, .018, 4, smooth=False) for x in np.linspace(-.3, .3, 6)]; m.bar([(-.34, .1, D - .05), (.34, .1, D - .05)], .02, .02, 1, side=(0, 1, 0), smooth=False); [m.lathe([[0, .03], [.02, .02], [.3, .014], [.33, .03], [.37, .024], [.4, .002]], 9, x=s * .36, z=D + .02, cap=(0, 0)) for s in (-1, 1)]
    for i, (x, y, a, r, e) in enumerate(((-.03, .14, .1, .05, .25), (.02, .15, -.25, .045, .5), (0, .225, .35, .042, .18))): m.use('board', '#3a2a20', 1.1); m.lathe([[-.3, r * .9], [-.1, r], [.12, r * .94], [.3, r * .9]], 9, x=x, y=y, z=D - .14 - .1 * (i % 2), R=RY(a) @ RZ(pi / 2)); m.use('rock', '#ff8a3a', 1., emit=e * 3); m.lathe([[-.2, r * .97], [.16, r * 1.012]], 9, x=x, y=y - .006, z=D - .14 - .1 * (i % 2), R=RY(a) @ RZ(pi / 2), cap=(0, 0))
    m.use('rock', '#ff6a20', 1., emit=1.1); m.sheet(np.stack([*(lambda X, Z: (X, .05 + .035 * np.random.RandomState(2).rand(4, 9), Z))(*np.meshgrid(np.linspace(-.28, .28, 9), np.linspace(D - .06, D - .3, 4)))], -1), two=False)
    with m.at(T(0, 1.27, D + .03)):                                                                       # 선반 위: 시계, 촛대, 작은 사진
        m.use('marble', '#2a2a2c', .4); m.box(.3, .05, .13, y=.025, b=.01, cham=True); m.box(.22, .2, .1, y=.15, b=.015, cham=True); m.box(.26, .04, .12, y=.27, b=.012, cham=True); disc(m, .072, T(0, .155, .053), 'misc', (2, 2, 126, 126), '#e8dcc0', .4); m.use('metal', BRASS_, .5, .9); m.lathe([[-.002, .08], [.008, .082], [.01, .072]], 18, y=.155, z=.05, R=RX(pi / 2), cap=(0, 0))
        for s in (-1, 1): m.use('metal', BRASS_, .5, .9); m.lathe([[0, .055], [.012, .05], [.03, .016], [.1, .012], [.13, .02], [.17, .01], [.2, .026], [.21, .024]], 10, x=s * .55, cap=(0, 0)); m.use('plaster', '#d8ccb0', .6); m.lathe([[.2, .011], [.3 + .04 * s, .0105], [.302 + .04 * s, .001]], 8, x=s * .55, cap=(0, 0))
        with m.at(T(.3, .0, .02) @ RY(-.25) @ RX(-.15)): picture(m, 0, .11, 0, .11, .15, 'photos', (2, 386, 126, 510), t=.014)
    picture(m, 0, 2.28, D + .03, 1.05, .82, 'portrait', (386, 344, 510, 510), '#b0a898', t=.08); return m
def armchair(name='armchair', c='#4f2014'):
    """가죽 안락의자: 앉는 높이 0.46, +z 를 본다"""
    m = Piece(name, 70); L = ('leather', c, .8, 0, 0, 1, 0, 2.4); m.use(*L); m.soft(.62, .2, .6, r=.06, n=2, y=.14, z=.03); m.soft(.56, .15, .58, r=.06, n=3, top=.035, y=.31, z=.05)
    X, Y = np.meshgrid(np.linspace(-1, 1, 13), np.linspace(0, 1, 9)); b = lambda X, Y: np.stack([X * (.36 + .05 * Y - .10 * np.maximum(0, Y - .75) * 4 * abs(X)), .38 + .78 * Y - .05 * abs(X) ** 3, -.20 - .16 * Y + .11 * abs(X) ** 3 + .02 * sin(X * pi * 3) * sin(Y * pi * 4) * (abs(X) < .9) + .035 * (1 - X ** 2)], -1); F = b(X, Y); m.sheet(F, two=False); K = F.copy(); K[..., 2] -= .10 + .03 * (1 - abs(X)); K[0, :, 1] = .14; m.sheet(K[:, ::-1], two=False); ring = np.concatenate([F[:, 0], F[-1, 1:], F[::-1, -1][1:]]); ring2 = np.concatenate([K[:, 0], K[-1, 1:], K[::-1, -1][1:]]); m.sheet(np.stack([ring, (ring + ring2) / 2 + unit(ring - F.mean((0, 1))) * .02, ring2]), two=False)
    for s in (-1, 1): m.sweep([(s * .37, .60, -.24), (s * .385, .62, 0), (s * .385, .61, .22), (s * .38, .55, .32)], circle(.062, 10, .055), k=7); m.box(.1, .44, .54, x=s * .375, y=.38, z=.03, b=.03, cham=True)
    m.use('board', '#2e1a10', .5); legs(m, .6, .5, .15, .03); m.use('metal', BRASS_, .5, .9); [m.box(.008, .008, .006, x=s * .375 + e, y=y, z=.302, b=.003) for s in (-1, 1) for e in (-.035, .035) for y in np.linspace(.2, .56, 8)]; return m
def chair(name='chair', c=('#3d2617', '#4f2014'), arms=False):
    """나무 의자: 앉는 높이 0.46"""
    m = Piece(name, 70); m.use('board', c[0], .6, rot=1); [m.box(.042, .44, .042, x=s * .2, y=.22, z=.19, b=.008, cham=True) for s in (-1, 1)]; [m.sweep([(s * .2, 0, -.24), (s * .2, .42, -.2), (s * .195, .75, -.235), (s * .19, 1.0, -.30)], rect(.04, .04), k=6) for s in (-1, 1)]; m.use('board', c[0], .6); [m.box(.4, .05, .03, y=y, z=z, b=.008, cham=True) for y, z in ((.40, .19), (.40, -.2), (.16, -.23))]; [m.box(.03, .04, .4, x=s * .2, y=y, b=.008, cham=True) for s in (-1, 1) for y in (.4, .18)]; m.box(.42, .13, .03, y=.94, z=-.285, R=RX(-.18), b=.02, cham=True); m.box(.38, .05, .024, y=.68, z=-.226, R=RX(-.12), b=.01, cham=True); m.use('board', c[0], .6, rot=1); [m.box(.05, .24, .014, x=x, y=.79, z=-.25, R=RX(-.16), b=.005) for x in (-.1, 0, .1)]; m.use('leather', c[1], .6); m.soft(.44, .06, .43, r=.03, n=2, top=.02, y=.405)
    if arms: m.use('board', c[0], .6); [m.sweep([(s * .22, .66, -.22), (s * .235, .67, 0), (s * .23, .655, .17), (s * .215, .44, .19)], rect(.045, .03), k=7) for s in (-1, 1)]
    return m
def desk(name='desk', w=1.7, d=.8, c=('#4a2c19', '#3a2213'), top='#23352a', back=True):
    """양쪽에 서랍이 달린 책상: 윗면 높이 0.76, 앉는 사람은 -z 쪽"""
    m = Piece(name, 60); H = .76; m.use('board', c[0], .5); m.box(w, .045, d, y=H - .0225, b=.014, cham=True); m.use('leather', top, .7); m.quad((-w / 2 + .1, H + .0008, d / 2 - .09), (w - .2, 0, 0), (0, 0, -d + .18)); m.use('board', c[1], .6)
    for s in (-1, 1):
        x = s * (w / 2 - .24); m.box(.42, .66, d - .1, x=x, y=.38, b=.01, cham=True); m.box(.45, .07, d - .06, x=x, y=.035, b=.015, cham=True); m.use('board', c[0], .55)
        for y, h in ((.18, .24), (.42, .17), (.6, .15)):
            with m.at(T(x, 0, -(d / 2 - .05)) @ RY(pi)): raised(m, -.19, y - h / 2, .19, y + h / 2, .004, .03, .02); m.use('metal', BRASS_, .5, .9); m.lathe([[0, .008], [.014, .008], [.02, .016], [.028, .002]], 8, y=y, z=.01, R=RX(pi / 2), cap=(0, 0)); m.use('board', c[0], .55)
        with m.at(T(x, 0, d / 2 - .05)): raised(m, -.18, .1, .18, .68, .004, .03, .03)
        with m.at(T(s * (w / 2 - .03), 0, 0) @ RY(s * pi / 2)): raised(m, -d / 2 + .1, .1, d / 2 - .1, .68, .004, .03, .03)
        m.use('board', c[1], .6)
    m.box(w - .8, .5, .03, y=.47, z=d / 2 - .12, b=.01); m.box(w - .8, .1, d - .2, y=.68, b=.01)
    with m.at(T(0, 0, d / 2 - .1)): m.use('board', c[0], .55); raised(m, -w / 2 + .5, .26, w / 2 - .5, .68, .004, .03, .04)
    return m
def banker(m, x, y, z, ry=0., grp=2, glass='#1f6a3a'):
    """초록 갓을 씌운 책상 등"""
    with m.at(at(x, y, z, ry)):
        m.use('metal', BRASS_, .4, .95); m.lathe([[0, .085], [.012, .085], [.02, .07], [.03, .02], [.05, .012], [.29, .011], [.3, .018], [.315, .012]], 14, cap=(0, 0)); m.sweep([(0, .31, 0), (0, .37, -.03), (0, .385, .03), (0, .36, .06)], circle(.007, 6), k=8, cap=(0, 0)); a = np.linspace(-.35, pi + .35, 11); A = np.stack([cos(a) * .062, .315 + sin(a) * .06], -1); X = np.linspace(-.13, .13, 2); P = lambda r: np.stack([np.stack([np.full(11, x_), .315 + sin(a) * .058 * r, .06 + cos(a) * .066 * r], -1) for x_ in X]); m.use('marble', glass, .15, emit=.55, grp=grp); m.sheet(P(1.)[::-1], two=False); m.use('plaster', '#fff0d0', .5, emit=1.2, grp=grp); m.sheet(P(.96), two=False); m.use('marble', glass, .15, emit=.45, grp=grp)
        for s in (-1, 1): q = np.c_[.06 + cos(a) * .066, .315 + sin(a) * .058]; m.poly([np.c_[-s * (q[:, 0] - .06), q[:, 1]][::s]], T(s * .13, 0, .06) @ RY(s * pi / 2))
        m.use('plaster', '#ffe8c0', .3, emit=6., grp=grp); m.lathe([[-.08, .012], [.08, .012]], 8, y=.318, z=.06, R=RZ(pi / 2)); m.use('metal', BRASS_, .5, .9); m.tube([(.05, .3, .07), (.05, .22, .07)], .0012, 4, 2)
def study_desk():
    m = desk(); Y = .762; banker(m, .52, Y, -.05, .2); papers(m, -.05, Y, -.08, 4); papers(m, -.42, Y, .1, 3, (2, 258, 254, 510), .3, '#c8bc9c'); m.use('leather', '#4a1a14', .6); m.box(.26, .03, .34, x=-.5, y=Y + .016, z=-.18, R=RY(.2), b=.006, cham=True); m.use('leather', '#1c2a38', .6); m.box(.24, .035, .32, x=-.49, y=Y + .05, z=-.17, R=RY(-.1), b=.006, cham=True); phone(m, -.68, Y, .12, .5); m.use('marble', '#20201f', .3); m.box(.22, .02, .13, x=.18, y=Y + .01, z=.24, b=.006, cham=True); bottle(m, .13, Y + .018, .24, .06, .024, '#0e1018', n=8); m.use('metal', BRASS_, .4, .9); m.tube([(.22, Y + .03, .24), (.28, Y + .14, .2)], .004, 5, 2); bottle(m, .72, Y, .2, .2, .03, '#5a3010', (130, 2, 254, 126)); m.use('marble', '#8a8f90', .1); m.lathe([[0, .03], [.004, .032], [.09, .036], [.0905, .033], [.01, .028], [.0095, .001]], 12, x=.62, y=Y, z=.26, cap=(0, 0)); return m
def sidetable():
    """안락의자 곁의 둥근 탁자: 약병, 물잔, 청진기, 펴 놓은 진단서"""
    m = Piece('sidetable', 90); m.use('board', '#3a2012', .5); m.lathe([[0, .17], [.03, .16], [.06, .05], [.12, .03], [.3, .045], [.42, .03], [.55, .05], [.575, .1]], 12, cap=(0, 0)); m.lathe([[.575, .24], [.585, .27], [.6, .27], [.608, .255], [.6082, .001]], 24, cap=(0, 0)); Y = .609; bottle(m, -.1, Y, -.08, .17, .034, '#4a2a10', (258, 2, 382, 126)); bottle(m, .0, Y, -.15, .14, .028, '#4a2a10', (130, 2, 254, 126)); bottle(m, .09, Y, -.1, .1, .024, '#243428', (258, 2, 382, 126)); m.use('marble', '#9aa2a4', .1); m.lathe([[0, .03], [.004, .032], [.1, .036], [.1005, .033], [.06, .031], [.0595, .001]], 12, x=.12, y=Y, z=.05, cap=(0, 0)); papers(m, -.06, Y, .1, 1, ry=.4); m.use('metal', STEEL_, .4, .9); m.box(.14, .003, .018, x=.0, y=Y + .006, z=.02, R=RY(.5), b=.001); m.use('plaster', '#e0dcd0', .5); [m.lathe([[0, .005], [.003, .006], [.006, .004]], 7, x=-.02 + .017 * (i % 3), y=Y + .002, z=.06 + .015 * (i // 3), cap=(0, 1)) for i in range(5)]; return m
def oxygen():
    """산소통과 손수레, 마스크로 가는 고무관"""
    m = Piece('oxygen', 70); m.use('plaster', '#3f5a4c', .45, .3); m.lathe([[.06, .07], [.075, .098], [.98, .1], [1.08, .07], [1.13, .032], [1.16, .03]], 16, cap=(1, 0)); PICT(m, 'misc', (386, 2, 510, 126), '#d8d4c8', .6); a = np.linspace(-.75, .75, 6); m.sheet(np.stack([np.tile(sin(a) * .1012, (2, 1)), np.array([[.62], [.8]]) * np.ones((1, 6)), np.tile(cos(a) * .1012, (2, 1))], -1), two=False); m.use('metal', BRASS_, .5, .9); m.lathe([[1.15, .02], [1.24, .02], [1.245, .014]], 8); m.lathe([[-.03, .012], [.05, .012]], 8, y=1.2, R=RX(pi / 2)); m.lathe([[0, .04], [.025, .04], [.026, .002]], 12, x=0, y=1.2, z=.05, R=RX(pi / 2), cap=(1, 0)); disc(m, .037, T(0, 1.2, .0768), 'misc', (130, 130, 254, 254), gl=.4, n=14); m.use('metal', IRON, .8, .7); m.lathe([[-.05, .035], [-.03, .035]], 8, x=0, y=1.28)
    [m.bar([(s * .12, .05, -.1), (s * .12, .9, -.13), (s * .1, 1.15, -.2)], .016, .016, 4) for s in (-1, 1)]; m.box(.26, .012, .22, y=.05, b=.004); [m.lathe([[-.014, .05], [.014, .05]], 12, x=s * .15, y=.05, z=-.1, R=RZ(pi / 2)) for s in (-1, 1)]; m.use('leather', '#20201f', .6); m.tube([(.03, 1.2, .0), (.16, 1.12, .06), (.2, .8, .12), (.3, .62, .2), (.44, .66, .26), (.5, .64, .3)], .008, 6, 14); m.lathe([[0, .05], [.05, .035], [.06, .012]], 10, x=.52, y=.635, z=.32, R=RX(.3) @ RZ(.5), cap=(0, 1)); return m
def rug(w, d):
    m = Piece('rug', 46); PICT(m, 'rug', (2, 2, 510, 510), '#d8ccc0', 1.3); m.quad((-w / 2, .008, d / 2), (w, 0, 0), (0, 0, -d)); m.use('cloth', '#3a1a16'); [m.quad(*q) for q in (((-w / 2, 0, d / 2), (w, 0, 0), (0, .008, 0)), ((w / 2, 0, d / 2), (0, 0, -d), (0, .008, 0)), ((-w / 2, 0, -d / 2), (0, 0, d), (0, .008, 0)))]; return m
def clock():
    """키 큰 괘종시계"""
    m = Piece('clock', 60); C = ('board', '#3a2012', .5); m.use(*C, rot=1); m.box(.48, .5, .3, y=.25, b=.02, cham=True); m.box(.36, 1.1, .24, y=1.05, b=.015, cham=True); m.box(.5, .5, .3, y=1.85, b=.02, cham=True); m.use(*C); m.box(.56, .08, .34, y=2.12, b=.03, cham=True); m.box(.54, .06, .33, y=.53, b=.02, cham=True); m.box(.54, .06, .33, y=1.6, b=.02, cham=True); disc(m, .17, T(0, 1.86, .153), 'misc', (2, 2, 126, 126), '#e8dcc0', .4); m.use('metal', BRASS_, .5, .9); m.lathe([[0, .185], [.014, .185], [.016, .168]], 24, y=1.86, z=.15, R=RX(pi / 2), cap=(0, 0)); m.use('marble', '#0c0c0c', .15); m.quad((-.11, .62, .122), (.22, 0, 0), (0, .88, 0)); m.use('metal', BRASS_, .4, .95); m.box(.008, .6, .004, y=1.14, z=.126, b=.001); m.lathe([[0, .06], [.008, .055], [.01, .001]], 14, y=.82, z=.126, R=RX(pi / 2), cap=(0, 0)); return m
def sconce():
    m = Piece('sconce', 80); m.use('metal', BRASS_, .5, .9); m.lathe([[0, .05], [.015, .05], [.02, .02]], 10, R=RX(pi / 2)); m.tube([(0, 0, .01), (0, -.05, .08), (0, .02, .12)], .008, 6, 6); m.lathe([[.02, .03], [.03, .034], [.035, .02]], 9, z=.12); m.use('plaster', '#ffcf90', .5, emit=1.3, grp=2); m.lathe([[.03, .035], [.13, .06]], 12, z=.12, cap=(0, 0)); return m
def study_lamps(): return [lambda L: [L('AREA', (-3.5, .42, 0), 70, to=(0, .75, 0), sx=.55, sy=.8), L('POINT', (-3.62, .36, 0), 22, sx=.12)], lambda L: [L('POINT', (2.14, 1.03, -1.4), 9, sx=.05), L('AREA', (-.25, 2.66, -2.7), 2.6, to=(-.25, 1.9, -3), sx=.3, sy=.06), *[L('POINT', (x, 2.12, 2.84), 3, sx=.05) for x in (-2, 2)]], lambda L: [L('AREA', (1.75, 1.9, -3.6), 120, to=(1.2, .8, 0), sx=2.4, sy=2.2)]]
def study():
    r = Room('study'); r.put(study_shell()); r.put(bookcase(), at(-2.42, 0, -2.99)); r.put(fireplace(), T(-4, 0, 0) @ RY(pi / 2)); r.put(armchair(), at(-2.4, 0, -.6, 1.3)); c = chair(); r.put(c, at(-.6, 0, .6, -2.16), at(3.5, 0, -.2, -1.5)); r.put(study_desk(), at(1.6, 0, -1.4)); r.put(chair('chair2', ('#3a2012', '#1f2f26'), True), at(1.6, 0, -2.25, .15)); r.put(sidetable(), at(-2.5, 0, -1.28, .5)); r.put(oxygen(), at(-2.98, 0, -1.55, .9)); r.put(rug(3.4, 2.4), at(-1.25, 0, .05)); r.put(clock(), at(3.84, 0, -1.6, -pi / 2)); r.put(sconce(), at(-2, 2.0, 2.95, pi), at(2, 2., 2.95, pi)); p = Piece('pictures', 60); picture(p, -.25, 1.88, -2.965, .72, .96, 'portrait', (2, 2, 382, 510), t=.08); p.use('metal', BRASS_, .5, .9); p.tube([(-.25, 2.46, -2.96), (-.25, 2.62, -2.9), (-.25, 2.6, -2.76)], .007, 6, 6); p.lathe([[-.17, .024], [.17, .024]], 10, x=-.25, y=2.58, z=-2.76, R=RZ(pi / 2)); p.use('plaster', '#ffe0b0', .5, emit=3., grp=2); p.quad((-.41, 2.555, -2.77), (.32, 0, 0), (0, 0, .03))
    with p.at(T(0, 0, 3) @ RY(pi)): [picture(p, x, 1.9, .03, .62, .46, 'portrait', q, '#b8b0a0', t=.05) for x, q in ((-.9, (386, 344, 510, 510)), (.9, (386, 2, 510, 168)))]
    with p.at(T(4, 0, -.45) @ RY(-pi / 2)): picture(p, 0, 1.95, .03, .5, .5, 'photos', (258, 386, 382, 510), '#b8b0a0', t=.05)
    r.put(p); r.lamps = study_lamps(); return r

# ───── 경찰청장실 ─────
def office_shell():
    m = Piece('shell', 46); floor_(m, 4, 3, 'marble', '#77786f', .45, 2.); m.px = m.fl; m.ghost = True; m.use('marble', '#33383a', .4, world=1, k=2.); [m.quad((-4 + .5 * i, .0012, -2.5 + .5 * j), (.5, 0, 0), (0, 0, -.5)) for i in range(16) for j in range(12) if (i + j) % 2]; m.ghost = False; m.px = None; apron(m, 4, 3, 3.5)
    G, C = ('plaster', '#56645d', .6), ('plaster', '#989686', 1.); x0, y0, x1, y1 = -1.6, .95, 1.6, 2.65
    for M, a, b, hole in ((T(0, 0, -3), -4, 4, 1), (T(-4, 0, 0) @ RY(pi / 2), -3, 3, 0), (T(4, 0, 0) @ RY(-pi / 2), -3, 3, 0), (T(0, 0, 3) @ RY(pi), -4, 4, 0)):
        with m.at(M):
            if hole:
                m.use(*G); m.quad((a, 0, 0), (b - a, 0, 0), (0, y0, 0)); [m.quad((u, y0, 0), (v - u, 0, 0), (0, 1.3 - y0, 0)) for u, v in ((a, x0), (x1, b))]; m.use(*C); [m.quad((u, 1.3, 0), (v - u, 0, 0), (0, y1 - 1.3, 0)) for u, v in ((a, x0), (x1, b))]; m.quad((a, y1, 0), (b - a, 0, 0), (0, 3.4 - y1, 0))
            else: m.use(*G); m.quad((a, 0, 0), (b - a, 0, 0), (0, 1.3, 0)); m.use(*C); m.quad((a, 1.3, 0), (b - a, 0, 0), (0, 2.1, 0))
            m.use('board', '#2f2a24', .7); m.box(b - a, .13, .025, y=.065, z=.012, b=.008, cham=True)
            for u, v in (((a, x0), (x1, b)) if hole else ((a, b),)): m.box(v - u, .05, .028, x=(u + v) / 2, y=1.31, z=.014, b=.01, cham=True)
            m.use('plaster', '#a5a396'); m.box(b - a, .1, .08, y=3.35, z=.04, b=.03, cham=True)
    m.use('plaster', '#a2a298'); m.quad((-4, 3.4, -3), (8, 0, 0), (0, 0, 6)); m.use('board', '#3a332b', .7); d = .26; m.quad((x0, y0, -3 - d), (0, 0, d), (0, y1 - y0, 0)); m.quad((x1, y0, -3), (0, 0, -d), (0, y1 - y0, 0)); m.quad((x0, y1, -3 - d), (x1 - x0, 0, 0), (0, 0, d)); m.box(x1 - x0 + .2, .05, d + .1, y=y0 - .02, z=-3.08, b=.015, cham=True); [m.box(.09, y1 - y0 + .16, .04, x=x, y=(y0 + y1) / 2, z=-2.985, b=.012, cham=True) for x in (x0 - .04, x1 + .04)]; m.box(x1 - x0 + .28, .1, .05, y=y1 + .05, z=-2.98, b=.015, cham=True); [m.box(.05, y1 - y0, .05, x=x, y=(y0 + y1) / 2, z=-3.21, b=.01) for x in (x0 + .03, -.53, .53, x1 - .03)]; [m.box(x1 - x0, .05, .05, y=y, z=-3.21, b=.01) for y in (y0 + .03, 1.9, y1 - .03)]
    m.use('metal', '#8a887c', .8, .4); m.box(x1 - x0 - .04, .05, .07, y=y1 - .03, z=-3.06, b=.008); m.use('cloth', '#8a8778'); [m.box(.012, y1 - y0 - .1, .002, x=x, y=(y0 + y1) / 2, z=-3.032, b=.0005) for x in (-1.1, 0, 1.1)]
    m.use('metal', '#8b8f8c', .8, .2); [m.box(.07, .58, .12, x=-.9 + .1 * i, y=.42, z=-2.87, b=.025, cham=True) for i in range(19)]                                                          # 방열기
    door(m, 1.0, 2.15, T(-2.3, 0, 2.99) @ RY(pi), ('#54412e', '#43331f'), glass='#9fb0b4'); m.use('metal', '#d0d4d2', .6, .3); m.box(1.5, .06, .24, y=3.34, z=.5, b=.01); [m.box(1.46, .02, .02, y=3.06, z=.5 + s * .13, b=.005) for s in (-1, 1)]; [m.tube([(s * .5, 3.36, .5), (s * .5, 3.1, .5)], .008, 5, 1) for s in (-1, 1)]; m.use('metal', '#b8bcb8', .6, .2); P = np.array([[(x, 3.16 - .10 * abs(np.cos(a)) * (1), .5 + .15 * np.cos(a)) for x in (-.74, .74)] for a in np.linspace(0, pi, 7)]); both(m, P); m.use('plaster', '#f0f6ff', .5, emit=5., grp=1); [m.lathe([[-.7, .019], [.7, .019]], 8, y=3.08, z=.5 + s * .06, R=RZ(pi / 2)) for s in (-1, 1)]; return m
def blinds():
    """블라인드의 살. 살 사이로 새어 든 빛줄기는 게임의 셰이더가 그린다(굽는 그림에는 너무 가늘다)"""
    m = Piece('blinds'); m.live = True; m.use('plaster', '#b9b6a6', .7); [m.box(3.14, .0016, .05, x=0, y=1.01 + i * .0525, R=RZ(.02 * (i == 9)) @ RX(.52 if i not in (17, 18) else .15), b=.0004) for i in range(31)]; return m
def flag():
    m = Piece('flag', 60); m.use('metal', BRASS_, .5, .9); m.lathe([[0, .17], [.03, .17], [.05, .1], [.08, .03], [.1, .018]], 16, cap=(0, 0)); m.lathe([[2.28, .012], [2.3, .03], [2.33, .034], [2.38, .018], [2.44, .002]], 10, cap=(0, 0)); m.use('board', '#3a2416', .5, rot=1); m.lathe([[.08, .018], [2.3, .016]], 9, cap=(0, 0)); m.use('cloth', '#1c2a44'); u = np.linspace(0, 1, 22); P = []
    for v in np.linspace(0, 1, 12): w = .17 + .2 * v ** .7; fo = (.028 + .03 * v); P.append(np.stack([.02 + u * w + .01 * sin(v * 9), 2.2 - v * 1.35 - .28 * u * v ** .5 - .05 * u, fo * sin(u * 15 + v * 1.2) + .05 * u], -1))
    PICT(m, 'crest', (258, 2, 510, 168), '#d8d8d8', 1.); both(m, np.stack(P)[::-1]); m.use('metal', BRASS_, .6, .7); m.tube([(.0, 2.22, .02), (.03, 2.0, .05), (.05, 1.5, .07), (.04, 1.42, .07)], .005, 5, 8); return m
def safe():
    m = Piece('safe', 60); m.use('metal', '#333c38', .9, .5); m.box(.72, 1.1, .62, y=.58, b=.025, cham=True); m.box(.6, .94, .03, y=.58, z=.315, b=.012, cham=True); m.use('metal', IRON, .8, .7); [m.lathe([[0, .05], [.05, .05]], 10, x=x, z=z) for x in (-.28, .28) for z in (-.22, .22)]; [m.lathe([[0, .018], [.14, .018]], 9, x=-.325, y=y, z=.33) for y in (.24, .78)]; m.use('metal', STEEL_, .5, .95); m.lathe([[0, .075], [.012, .075], [.02, .05], [.045, .046], [.048, .002]], 20, x=.05, y=.72, z=.33, R=RX(pi / 2), cap=(0, 0)); m.lathe([[0, .022], [.05, .02]], 10, x=.05, y=.45, z=.33, R=RX(pi / 2)); [m.tube([(.05, .45, .375), (.05 + sin(a) * .11, .45 + cos(a) * .11, .375)], .009, 6, 1) for a in np.arange(3) * 2 * pi / 3 + .3]; disc(m, .05, T(-.05, .98, .3325), 'crest', (2, 2, 254, 254), gl=.5, n=16); papers(m, .05, 1.13, .02, 5, ry=.3); m.use('leather', '#2b2118', .7); m.box(.3, .07, .22, x=-.16, y=1.165, z=-.05, R=RY(.2), b=.008, cham=True); return m
def cabinet(var=0):
    m = Piece(f'cabinet{var}', 52); m.use('metal', ['#59625c', '#545c5a'][var], .9, .25); m.box(.48, 1.34, .6, y=.67, b=.01, cham=True)
    for i in range(4):
        o = .22 if var and i == 2 else 0; y = .18 + .325 * i; m.use('metal', '#626c66', .8, .25); m.box(.44, .305, .02 + o, y=y, z=.30 + o / 2, b=.006, cham=True); m.use('metal', STEEL_, .6, .9); m.box(.12, .016, .022, y=y + .02, z=.32 + o, b=.005, cham=True); m.box(.08, .05, .004, y=y + .09, z=.312 + o, b=.001); m.use('paper', '#cfc6ac'); m.quad((-.034, y + .073, .3145 + o), (.068, 0, 0), (0, .034, 0))
        if o: m.use('paper', '#b9a87e'); [m.box(.38, .03 + .02 * (k % 3), .006, y=y + .17, z=.33 + .035 * k, R=RX(-.1), b=.001) for k in range(5)]
    return m
def coatstand():
    m = Piece('coatstand', 52); m.use('board', '#3a2416', .5, rot=1); m.lathe([[.1, .024], [.9, .02], [1.75, .022], [1.8, .03], [1.84, .002]], 9); [m.tube([(0, .2, 0), (sin(a) * .15, .1, cos(a) * .15), (sin(a) * .26, .015, cos(a) * .26)], .016, 6, 5) for a in np.arange(4) * pi / 2]; [m.tube([(0, 1.66, 0), (sin(a) * .1, 1.62, cos(a) * .1), (sin(a) * .15, 1.74, cos(a) * .15)], .011, 6, 5) for a in np.arange(4) * pi / 2 + .4]; coat(m, T(.06, 1.68, .13) @ RY(.4), '#2c2f34', 1.05); m.use('cloth', '#23262b'); m.lathe([[0, .17], [.006, .172], [.012, .1], [.09, .088], [.11, .06], [.1, .001]], 18, x=-.09, y=1.72, z=-.08, R=RZ(.16)); return m
def coat(m, M, col, L=1., w=.44, pic=None, seed=1):
    """옷걸이에 걸린 옷: 어깨가 둥글고 아래로 주름진다"""
    g = np.random.RandomState(seed); V = np.r_[0, .04, .12, np.linspace(.25, 1, 7)]; a = np.arange(26) / 25 * 2 * pi; P = []
    for v in V: W = (w / 2) * (.35 + .65 * ss(0, .06, v)) * (1 + .18 * v); D = .085 * (.5 + .5 * ss(0, .1, v)) * (1 + .35 * v); q = 1 + .16 * ss(.2, 1, v) * sin(a * 7 + seed); P.append(np.stack([sin(a) * W * q, np.full(26, -v * L) + .02 * v * sin(a * 3 + seed), cos(a) * D * q], -1))
    with m.at(M): (PICT(m, *pic) if pic else m.use('cloth', col)); m.sheet(np.stack(P)[::-1], two=False); m.use('cloth', col if not pic else '#3a1414'); [m.sweep([(s * w * .42, -.06, 0), (s * w * .6, -.25, .02), (s * w * .6, -.5 * min(1, L), .05)], circle(.05, 8, .035), k=5, cap=(1, 1)) for s in (-1, 1)]; m.use('metal', STEEL_, .6, .9); m.tube([(0, 0, 0), (0, .07, 0), (.02, .09, 0)], .003, 4, 4)
def office_desk():
    m = desk('odesk', 1.9, .85, ('#4a3422', '#3a281a'), '#2a2f2e'); Y = .762; banker(m, -.62, Y, .02, -.25, 3, '#2c3a34'); phone(m, .68, Y, .05, .2); papers(m, .05, Y, -.05, 3); m.use('paper', '#a8894e', .9)
    for i, (x, z, a) in enumerate(((.36, -.12, .1), (.35, -.1, -.08), (.37, -.11, .2))):
        with m.at(at(x, Y + .012 * i, z, a)): m.use('paper', '#a8894e', .9); m.box(.24, .01, .32, y=.006, b=.002)
    with m.at(at(.37, Y + .0365, -.11, .2), FLOOR): PICT(m, 'crest', (258, 172, 382, 338), '#e0d4b8', .9); m.quad((-.118, -.158, 0), (.236, 0, 0), (0, .316, 0))
    m.use('board', '#2a1a10', .4); m.box(.3, .012, .08, x=.0, y=Y + .007, z=.3, b=.004); m.box(.28, .065, .014, x=0, y=Y + .043, z=.3, R=RX(-.35), b=.004)
    with m.at(T(0, Y + .043, .3) @ RX(-.35)): PICT(m, 'crest', (392, 382, 504, 418), '#ffffff', .4); m.quad((-.13, -.027, .0078), (.26, 0, 0), (0, .054, 0))
    m.use('marble', '#3a3c3c', .2); m.lathe([[0, .06], [.02, .065], [.03, .062], [.012, .05], [.0119, .001]], 16, x=-.3, y=Y, z=.24, cap=(0, 0)); m.use('paper', '#c8bfa8'); [m.tube([(-.3 + .03 * sin(a), Y + .016, .24 + .03 * cos(a)), (-.3 + .062 * sin(a), Y + .03, .24 + .062 * cos(a))], .0038, 5, 1) for a in (.5, 2., 2.5)]; m.use('plaster', '#c9c6bc', .3); m.lathe([[0, .03], [.08, .036], [.0805, .032], [.06, .03], [.0598, .001]], 12, x=-.86, y=Y, z=.25, cap=(0, 0)); return m
def office_lamps(): return [lambda L: [L('AREA', (0, 3.0, .5), 42, to=(0, 0, .5), sx=1.4, sy=.3), L('POINT', (0, 2.9, .5), 7, sx=.2)], lambda L: L('SPOT', (1.9, 3.3, -6.2), 2600, to=(-.2, 1.0, -.6), sx=.03, blend=.3, ang=.9), lambda L: [L('POINT', (-.63, 1.07, -1.22), 7, sx=.05)]]
def office():
    r = Room('office'); r.put(office_shell()); r.put(blinds(), at(0, 0, -3.06)); r.put(office_desk(), at(0, 0, -1.3)); a = armchair('ochair', '#1d1a18'); r.put(a, at(0, 0, -2.2)); r.put(chair('vchair', ('#3a2a1c', '#2a2a28')), at(-1.75, 0, .1, 2.3), at(3.45, 0, .9, -1.4), at(3.45, 0, 1.6, -1.7)); r.put(flag(), at(-2.6, 0, -2.4, -.15)); r.put(safe(), at(2.8, 0, -2.5)); r.put(cabinet(0), at(3.68, 0, -1.55, -pi / 2), at(3.68, 0, -.55, -pi / 2)); r.put(cabinet(1), at(3.68, 0, -1.05, -pi / 2)); r.put(coatstand(), at(-3.5, 0, 2.3, 2.2)); p = Piece('pictures', 60)
    disc(p, .36, T(2.72, 2.3, -2.94), 'crest', (2, 2, 254, 254), gl=.5, n=32); p.use('metal', BRASS_, .5, .8); p.lathe([[0, .40], [.04, .40], [.055, .375], [.05, .355]], 32, x=2.72, y=2.3, z=-2.995, R=RX(pi / 2), cap=(0, 0)); picture(p, -2.75, 2.68, -2.985, .5, .36, 'portrait', (386, 2, 510, 168), t=.04)
    with p.at(T(-4, 0, 0) @ RY(pi / 2)): [picture(p, x, y, .01, w, h, k, q, t=.04, fr=f) for x, y, w, h, k, q, f in ((1.1, 2.0, .62, .46, 'portrait', (386, 2, 510, 168), '#2a211a'), (.25, 2.02, .62, .46, 'portrait', (386, 173, 510, 339), '#2a211a'), (-.55, 2.05, .42, .55, 'portrait', (2, 2, 382, 510), '#6a5430'), (-1.35, 2.0, .7, .5, 'portrait', (386, 344, 510, 510), '#2a211a'))]; p.use('board', '#3a2a1c', .6); p.box(1.5, .8, .36, x=.3, y=.4, z=.19, b=.015, cham=True); [raised(p, .3 - .72 + .5 * i, .1, .3 - .72 + .5 * i + .44, .72, .372, .4, .03) for i in range(3)]; papers(p, .1, .802, .2, 4); p.use('metal', BRASS_, .5, .9); p.lathe([[0, .06], [.02, .05], [.03, .015], [.12, .012], [.15, .05], [.24, .07], [.25, .06]], 14, x=.75, y=.8, z=.2, cap=(0, 0))
    with p.at(T(4, 0, 0) @ RY(-pi / 2)): picture(p, 1.1, 2.1, .01, 1.25, 1.25, 'crest', (2, 258, 254, 510), '#e0dccc', fr='#3a2a1c', t=.045, metal=0, gl=.8); picture(p, -1.25, 1.95, .01, .5, .5, 'crest', (258, 342, 382, 510), '#ffffff', fr='#3a2a1c', t=.02, metal=0, gl=.8)
    with p.at(T(0, 0, 3) @ RY(pi)): disc(p, .17, T(2.3, 2.62, .05), 'misc', (2, 2, 126, 126), '#f0ece0', .3); p.use('metal', '#2a2c2e', .6, .6); p.lathe([[0, .19], [.05, .19], [.06, .168]], 24, x=2.3, y=2.62, R=RX(pi / 2), cap=(0, 0)); p.use('cork', '#8a6a48'); p.quad((-2.4, 1.45, .02), (1.7, 0, 0), (0, 1.05, 0)); p.use('board', '#3a2a1c', .7); [p.box(1.78, .05, .03, x=-1.55, y=y, z=.015, b=.01) for y in (1.43, 2.52)]; [p.box(.05, 1.12, .03, x=x, y=1.975, z=.015, b=.01) for x in (-2.42, -.68)]; g = np.random.RandomState(4); [(PICT(p, 'photos' if i % 2 else 'misc', (2 + 128 * (i % 4), 2 + 128 * (i % 2), 126 + 128 * (i % 4), 126 + 128 * (i % 2)) if i % 2 else (256, 256, 384, 384), '#d8d0bc', .9), p.quad((-2.25 + .26 * i, 1.6 + .42 * (i % 2) + g.uniform(-.04, .04), .024), (.19, g.uniform(-.01, .01), 0), (0, .25, 0))) for i in range(6)]
    r.put(p); r.lamps = office_lamps(); return r

# ───── 다섯 사람의 아지트 ─────
SL, CL = .2374, .9714
SLOPE = lambda s: np.array([[1. * s, 0, 0, 0], [0, SL, -CL, 3.4], [0, CL * s, SL * s, -4.5 * s], [0, 0, 0, 1.]])                                # 지붕면의 좌표(x, 처마에서 마루로) → 방. s 1 이면 뒤쪽
def den_shell():
    m = Piece('shell', 40); floor_(m, 6, 4.5, 'conc', '#6a645a', .7); m.px = m.fl; m.ghost = True; a = np.linspace(0, 2 * pi, 61)
    for r0, r1, c in ((3.05, 3.32, '#7a2c22'), (3.37, 3.43, '#a8987a')):
        for i in range(0, 60): m.use('conc', c if (i * 7) % 11 else '#6a5248', .8, world=1); m.sheet(np.array([[(sin(a[j]) * q, .002, cos(a[j]) * q) for j in (i, i + 1)] for q in (r1, r0)]), two=False)
    m.ghost = False; m.px = None; apron(m, 6, 4.5, 3.5); B, W, P_ = ('brick', '#6a5448', 1.), ('board', '#6b543c', 1.), ('board', '#4c3826', .9)
    for M, w, gab in ((T(0, 0, -4.5), 12, 0), (T(0, 0, 4.5) @ RY(pi), 12, 0), (T(-6, 0, 0) @ RY(pi / 2), 9, 1), (T(6, 0, 0) @ RY(-pi / 2), 9, 1)):
        with m.at(M):
            m.use(*B); m.quad((-w / 2, 0, 0), (w, 0, 0), (0, 1.1, 0)); m.use(*W, rot=1); m.poly([np.array([(-w / 2, 1.1), (w / 2, 1.1), (w / 2, 3.4), *([(0, 4.5)] if gab else []), (-w / 2, 3.4)], float)]); m.use(*P_); m.box(w, .1, .12, y=1.13, z=.05, b=.015, cham=True); m.box(w, .16, .14, y=3.36, z=.06, b=.02, cham=True); m.use(*P_, rot=1); [m.box(.16, 3.4, .14, x=x, y=1.7, z=.07, b=.02, cham=True) for x in (np.linspace(-w / 2 + .08, w / 2 - .08, 5 if w > 10 else 4))]
    m.use('board', '#54412e', 1., rot=1); hole = [rect(2.2, 1.45) + [0, 2.625]]; m.poly([rect(12, 4.632) + [0, 2.316], hole[0][::-1]], SLOPE(1)); m.poly([rect(12, 4.632) + [0, 2.316]], SLOPE(-1)); m.use(*P_)
    for s in (1, -1):
        for x in np.r_[np.arange(-5.2, 6, 1.5), ]:
            x = x if abs(x) > 1.2 or s < 0 else (1.2 if x > 0 else -1.2)
            with m.at(SLOPE(s)): m.box(.09, 4.6, .14, x=x, y=2.3, z=.07, b=.012, cham=True)
    with m.at(SLOPE(1)): [m.box(2.4, .1, .12, y=y, z=.02, b=.015, cham=True) for y in (1.86, 3.39)]; [m.box(.05, 1.45, .06, x=x, y=2.625, z=-.01, b=.008, cham=True) for x in (-1.1, -.37, .37, 1.1)]
    m.beam((-6, 4.42, 0), (6, 4.42, 0), .14, .2, cham=True, b=.02)
    for x in (-3, 0, 3): m.beam((x, 3.36, -4.5), (x, 3.36, 4.5), .16, .2, cham=True, b=.02); m.box(.14, 1.05, .14, x=x, y=3.9, b=.015, cham=True); [m.beam((x, 3.44, s * .1), (x, 4.1, s * 1.5), .1, .12, cham=True, b=.012) for s in (-1, 1)]
    with m.at(T(5.9, 0, 2.5) @ RY(-pi / 2)):                                                               # 미닫이문
        m.use('board', '#5c4630', .9, rot=1); [m.box(.235, 2.6, .05, x=-1.08 + .24 * i, y=1.33, z=.02 + .004 * (i % 2), b=.006, cham=True) for i in range(10)]; m.use('board', '#45331f', .9); [m.box(2.4, .16, .04, y=y, z=.06, b=.01, cham=True) for y in (.25, 1.35, 2.45)]; [m.beam((-1.1, a_, .06), (1.1, a_ + .95, .06), .04, .12, up=(0, 0, 1)) for a_ in (.33,)]; m.beam((-1.1, 2.38, .06), (1.1, 1.43, .06), .04, .12, up=(0, 0, 1)); m.use('metal', IRON, 1., .7); m.box(4.4, .06, .03, x=-.9, y=2.78, z=.09, b=.006); [m.lathe([[0, .06], [.03, .06]], 12, x=x, y=2.74, z=.1, R=RX(pi / 2)) for x in (-.8, .8)]; [m.box(.05, .3, .012, x=x, y=2.6, z=.09, b=.003) for x in (-.8, .8)]; m.sweep([(-.98, 1.2, .05), (-.98, 1.22, .12), (-.98, 1.48, .12), (-.98, 1.5, .05)], circle(.012, 6), k=8)
    return m
def worktable():
    m = Piece('worktable', 64); H = .78; [(m.use('board', ['#7a5c40', '#6d5138', '#836448'][i % 3], .8), m.box(2.4 - .02 * (i % 2), .06, .215, y=H - .03 + .001 * (i % 2), z=-.44 + .22 * i, b=.007, cham=True)) for i in range(5)]; m.use('board', '#54402c', .9, rot=1); [m.box(.11, .72, .11, x=x, y=.36, z=z, b=.012, cham=True) for x in (-1.05, 1.05) for z in (-.42, .42)]; m.use('board', '#54402c', .9); [m.box(2.2, .1, .05, y=.66, z=z, b=.01, cham=True) for z in (-.42, .42)]; [m.box(.05, .1, .84, x=x, y=.66, b=.01) for x in (-1.05, 1.05)]; [m.box(2.1, .03, .2, y=.17, z=z, b=.006) for z in (-.24, 0, .24)]; [m.box(.06, .05, .84, x=x, y=.13, b=.008) for x in (-1.05, 1.05)]
    Y = H + .002
    with m.at(at(-.15, Y, .02, .06), FLOOR): PICT(m, 'crest', (2, 258, 254, 510), '#d8ccac', .9); m.quad((-.46, -.44, 0), (.92, 0, 0), (0, .88, 0))
    papers(m, .62, Y, .18, 4); papers(m, .52, Y, -.26, 3, (2, 258, 254, 510), .5, '#c0b494'); m.use('paper', '#a8894e', .9); m.box(.24, .014, .32, x=.9, y=Y + .008, z=-.1, R=RY(-.3), b=.002)
    with m.at(at(.9, Y + .0155, -.1, -.3), FLOOR): PICT(m, 'crest', (386, 172, 510, 338), '#e0d4b8', .9); m.quad((-.118, -.158, 0), (.236, 0, 0), (0, .316, 0))
    m.use('plaster', '#8a2a20', .35); mug(m, .36, Y, .36); m.use('plaster', '#c8c0ac', .35); mug(m, -.78, Y, .32); m.use('metal', '#4a5a5a', .7, .5); mug(m, -.92, Y, -.28); mug(m, 1.05, Y, .34); bottle(m, -1.02, Y, -.02, .26, .038, '#20301c', (2, 258, 254, 510)); m.use('metal', IRON, .9, .7); m.box(.1, .035, .035, x=-.62, y=Y + .018, z=-.38, b=.006, cham=True); m.use('board', '#8a6038', .7); m.lathe([[0, .013], [.3, .015]], 7, x=-.57, y=Y + .018, z=-.38, R=RY(.15) @ RZ(-pi / 2)); m.use('cloth', '#8a1c18'); [m.tube([(x0 + .07 * cos(a) * (1 + .1 * sin(a * 3)), Y + .008 + .006 * (a // 6.3), .14 + .05 * sin(a)) for a in np.linspace(0, 17, 40)], .004, 4, 40, cap=(0, 0)) for x0 in (.28,)]
    m.use('metal', STEEL_, .5, .9); m.bar([(.1, Y + .004, -.4), (.32, Y + .004, -.47)], .018, .005, 1, side=(0, 1, 0)); m.use('board', '#3a2416', .6); m.bar([(.0, Y + .008, -.367), (.1, Y + .008, -.4)], .022, .014, 1, side=(0, 1, 0)); return m
def mug(m, x, y, z): m.lathe([[0, .036], [.004, .04], [.088, .04], [.089, .036], [.07, .0345], [.0698, .001]], 14, x=x, y=y, z=z, cap=(0, 0)); m.tube([(x + .038, y + .07, z), (x + .066, y + .065, z), (x + .066, y + .03, z), (x + .038, y + .022, z)], .006, 5, 6)
def denlamp():
    """작업대 위에 낮게 매달린 법랑 갓(게임에서 흔들린다). 원점은 매단 자리"""
    m = Piece('lamp'); m.live = True; Y = -3.26; m.use('cloth', '#16140f'); m.tube([(0, 0, 0), (0, Y + 2.24, 0)], .005, 5, 1, cap=(0, 0)); m.use('marble', '#28443a', .3); m.lathe([[Y + 2.0, .27], [Y + 2.01, .268], [Y + 2.09, .21], [Y + 2.16, .075], [Y + 2.24, .05], [Y + 2.26, .02]], 24, cap=(0, 0)); m.use('plaster', '#fff0d8', .5, emit=.9); m.lathe([[Y + 2.155, .07], [Y + 2.085, .2], [Y + 2.0, .262]], 24, cap=(0, 0)); m.use('plaster', '#ffd9a8', .2, emit=8.); m.lathe([[Y + 2.0, .001], [Y + 2.012, .026], [Y + 2.04, .034], [Y + 2.07, .026], [Y + 2.1, .016]], 12, cap=(0, 0)); return m
PH = [(-.86, -.40), (-.43, -.42), (0, -.39), (.43, -.42), (.86, -.40), (-.64, .05), (-.215, .03), (.215, .05), (.64, .03), (0, .46)]; PAR = [5, 5, 6, 7, 8, 9, 9, 9, 9, 9]
def evidence():
    """사건 증거판(2.3 x 1.4). 간부마다 사진, 압정, 가위표, 붉은 실이 같은 수의 면으로 뒤에서부터(9..0) 들어 있어 게임이 앞쪽을 잘라 그린다"""
    m = Piece('board', 60); m.sep = True; w, h = 2.3, 1.4; PX = m.skin(((-w / 2, -h / 2, .02), (w, 0, 0), (0, h, 0))); m.px = PX; g = np.random.RandomState(6); tc = lambda: sum(len(e['P']) for e in m.low); n0 = tc(); Q = {i: (x, y, g.uniform(-.09, .09)) for i, (x, y) in enumerate(PH)}; pin = lambda i: np.array([Q[i][0], Q[i][1] + .125, .03])
    for i in range(9, -1, -1):
        x, y, a = Q[i]; c, r = i % 4, i // 4
        with m.at(T(x, y, .0235) @ RZ(a)):
            PICT(m, 'photos', (c * 128 + 2, r * 128 + 2, c * 128 + 126, r * 128 + 126), '#e0d8c8', .6); m.quad((-.115, -.145, 0), (.23, 0, 0), (0, .29, .004)); m.use('cloth', '#b01812', .6, emit=.012); [m.quad((-.105, -s * .13 - .008, .006), (.21, s * .26, 0), (0, .017, 0)) for s in (1, -1)]
        m.use('plaster', '#b0201a', .3); m.lathe([[0, .004], [.008, .011], [.016, .009], [.018, .001]], 7, x=x, y=y + .125, z=.026, R=RX(pi / 2), cap=(0, 0)); q = pin(PAR[i]) if i < 9 else np.array([-.86, .56, .03]); m.use('cloth', '#b81a14', .8); p = pin(i); d = q - p; u = unit(np.cross(d, [0, 0, 1.])) * .0032; m.quad(p - u / 2, d, -u) if np.cross(d, -u)[2] > 0 else m.quad(p - u / 2, d, u); q2 = pin(i - 1) if i not in (0, 5, 9) else np.array([.86, .52, .03]); d = q2 - p; u = unit(np.cross(d, [0, 0, 1.])) * .0032; m.quad(p + u / 2, d, -u) if np.cross(d, -u)[2] > 0 else m.quad(p - u / 2, d, u)
    per = (tc() - n0) / 10; assert per == int(per), per; m.use('cork', '#8a6844', 1.); m.quad((-w / 2, -h / 2, .02), (w, 0, 0), (0, h, 0))
    for c, x, y, a, sz in ((13, -.86, .47, .05, .17), (10, -.48, .5, -.06, .14), (11, -.46, .22, .08, .11), (14, .80, .46, -.03, .17), (12, .46, .5, .07, .14), (15, 1.02, .16, .12, .08)):
        with m.at(T(x, y, .0225) @ RZ(a)): PICT(m, 'photos', (c % 4 * 128 + 2, c // 4 * 128 + 2, c % 4 * 128 + 126, c // 4 * 128 + 126), '#dcd2bc', .9); m.quad((-sz, -sz, 0), (2 * sz, 0, 0), (0, 2 * sz, .002)); m.use('plaster', '#c8a838', .3); m.lathe([[0, .004], [.008, .011], [.016, .009], [.018, .001]], 7, y=sz * .88, R=RX(pi / 2), cap=(0, 0))
    m.px = None; m.use('board', '#4a3220', .7); [m.box(w + .12, .06, .045, y=s * (h / 2 + .03), z=.02, b=.01, cham=True) for s in (-1, 1)]; m.use('board', '#4a3220', .7, rot=1); [m.box(.06, h, .045, x=s * (w / 2 + .03), z=.02, b=.01, cham=True) for s in (-1, 1)]; return m, int(per) * 3
def poster():
    m = Piece('poster', 70); PICT(m, 'poster', (2, 2, 364, 510), '#e6dcc8', .9); X, Y = np.meshgrid(np.linspace(-.75, .75, 9), np.linspace(-1.05, 1.05, 7)); m.sheet(np.stack([X, Y, .012 + .01 * sin(X * 5) * (Y > .4) + .006 * sin(Y * 7)], -1), two=False); m.use('board', '#3a2818', .8); [m.box(1.6, .05, .03, y=s * 1.05, z=.015, b=.008, cham=True) for s in (-1, 1)]; PICT(m, 'poster', (376, 266, 502, 502), '#d8ccb4', .9); m.quad((1.05, -.55, .004), (.42, .02, 0), (-.015, .74, 0)); return m
def stove():
    m = Piece('stove', 60); I = ('metal', '#2c2a2a', 1.1, .5); m.use('brick', '#5a4a40'); m.box(1.2, .06, 1.1, y=.03, b=.01, cham=True); m.use(*I); [m.tube([(sin(a) * .2, .3, cos(a) * .2), (sin(a) * .27, .16, cos(a) * .27), (sin(a) * .29, .06, cos(a) * .29)], .02, 6, 4) for a in np.arange(4) * pi / 2 + pi / 4]; m.lathe([[.26, .2], [.3, .28], [.34, .25], [.6, .27], [.82, .24], [.84, .29], [.88, .3], [.9, .28], [.9005, .001]], 18, cap=(1, 0)); m.lathe([[.9, .07], [3.5, .07], [3.9, .07]], 12, x=0, z=-.17, cap=(0, 0)); [m.lathe([[y, .078], [y + .04, .078]], 12, z=-.17) for y in (1.5, 2.4, 3.2)]
    m.box(.24, .22, .03, y=.56, z=.255, b=.01, cham=True); m.use('rock', '#ff7a28', 1., emit=3.2, grp=2); [m.box(.16, .014, .006, y=.51 + .032 * i, z=.271, b=.001) for i in range(4)]; m.box(.3, .012, .01, y=.345, z=.26, b=.001); m.use('metal', BRASS_, .6, .8); m.lathe([[0, .012], [.04, .012], [.05, .002]], 7, x=.1, y=.6, z=.27, R=RX(pi / 2)); m.use('metal', '#6a7478', .6, .6)
    with m.at(at(.06, .9, .06, .6)): m.lathe([[0, .1], [.01, .115], [.07, .12], [.13, .09], [.155, .05], [.16, .03]], 16, cap=(0, 0)); m.lathe([[.155, .05], [.17, .035], [.19, .008], [.2, .012], [.21, .002]], 10, cap=(0, 0)); m.sweep([(.1, .06, 0), (.16, .1, 0), (.2, .16, 0)], circle(.018, 7), k=5, scale=lambda t: 1 - .4 * t); m.tube([(-.08, .14, 0), (-.07, .25, 0), (.07, .25, 0), (.08, .14, 0)], .007, 6, 8)
    for i in range(13): x, y = .72 + .1 * (i % 5) + .05 * (i // 5 % 2), .1 + .088 * (i // 5); m.use('board', ['#6a5038', '#5c4630', '#77603f'][i % 3], 1.1); m.lathe([[-.2, .048], [.2, .046]], 7, x=x, y=y, z=-.15, R=RY(rnd(-.06, .06)) @ RX(pi / 2))
    m.use('metal', '#3a3836', .9, .6); m.lathe([[.06, .12], [.34, .15], [.342, .14], [.1, .11], [.0999, .001]], 14, x=-.62, z=.2, cap=(0, 0)); m.use('rock', '#1a1a1a', 1.2); [m.box(.07, .06, .06, x=-.62 + rnd(-.06, .06), y=.28 + rnd(0, .04), z=.2 + rnd(-.06, .06), R=RY(rnd(0, 3)) @ RX(rnd(0, 1)), b=.015, cham=True) for _ in range(9)]; return m
def horse():
    """회전목마의 낡은 말. 기둥에 꿰여 반쯤 뛰는 자세로 멈췄다. +z 를 본다"""
    m = Piece('horse', 70); C, R_, G = ('plaster', '#cfc4ac', .5), ('leather', '#7a1c18', .6), ('metal', '#a8843c', .7, .7); m.use(*C); m.sweep([(0, 1.06, -.5), (0, 1.1, -.36), (0, 1.07, -.1), (0, 1.04, .14), (0, 1.1, .36), (0, 1.13, .46)], circle(.2, 14, .22), k=12, scale=lambda t: [.45, .95, 1., .96, .98, .72][0] * (1 - ss(0, .18, t)) + (1 - ss(.82, 1, t) * .4) * ss(0, .18, t)); m.sweep([(0, 1.12, .30), (0, 1.32, .47), (0, 1.52, .56), (0, 1.66, .58)], circle(.13, 12, .17), k=9, scale=lambda t: 1.1 - .48 * t); m.sweep([(0, 1.68, .53), (0, 1.65, .66), (0, 1.55, .80), (0, 1.48, .88)], circle(.085, 10, .1), k=8, scale=lambda t: 1.05 - .48 * t)
    for s in (-1, 1):
        m.sweep([(s * .07, 1.73, .55), (s * .085, 1.82, .54)], circle(.026, 6, .014), k=3, scale=lambda t: 1.1 - .9 * t); L = lambda P, r0, r1: m.sweep(P, circle(1, 9), k=10, scale=lambda t: r0 + (r1 - r0) * ss(0, .6, t) + .012 * np.exp(-((t - .5) / .08) ** 2)); L([(s * .11, 1.0, .34), (s * .12, .84, .5), (s * .12, .72, .62 + .05 * s), (s * .12, .56, .52 + .05 * s), (s * .12, .44, .50 + .05 * s)], .1, .036); L([(s * .12, 1.05, -.36), (s * .13, .84, -.42), (s * .13, .68, -.56 - .05 * s), (s * .13, .5, -.6 - .06 * s), (s * .13, .38, -.72 - .06 * s)], .13, .038); m.use('leather', '#1c1814', .4); m.lathe([[-.06, .055], [0, .038]], 9, x=s * .12, y=.42, z=.50 + .05 * s, R=RX(.15)); m.lathe([[-.06, .055], [0, .04]], 9, x=s * .13, y=.37, z=-.73 - .06 * s, R=RX(.5)); m.lathe([[0, .012], [.01, .01], [.012, .001]], 8, x=s * .075, y=1.645, z=.665, R=RY(s * pi / 2) @ RX(pi / 2)); m.use(*C)
    m.use('cloth', '#5a3a20', 1.); u = np.linspace(0, 1, 10); [m.sweep([(.015 * (i % 2 * 2 - 1), 1.76 - .075 * i, .53 - .012 * i * (i < 4) - .025 * max(0, i - 3)), (.05 * (i % 2 * 2 - 1), 1.72 - .078 * i, .42 - .03 * i * (i > 2)), (.07 * (i % 2 * 2 - 1), 1.60 - .078 * i, .37 - .034 * i)], circle(.035, 6, .016), k=5, scale=lambda t: 1.1 - .9 * t) for i in range(7)]; [m.sweep([(dx, 1.1, -.5), (dx * 2, 1.12, -.64), (dx * 3, .95, -.76), (dx * 2, .7, -.72), (dx, .55, -.8)], circle(.045, 7, .03), k=10, scale=lambda t: .5 + 1. * sin(t * 2.6) * (1 - .6 * t)) for dx in (-.02, 0, .02)]
    m.use(*R_); X, Z = np.meshgrid(np.linspace(-1, 1, 11), np.linspace(-.24, .17, 7)); m.sheet(np.stack([.245 * sin(X * 1.5), 1.05 + .245 * cos(X * 1.5) + .05 * (((Z + .03) / .2) ** 2) * (abs(X) < .5), Z], -1)[::-1], two=False); m.use(*G); [m.tube([(.25 * sin(a), 1.05 + .25 * cos(a) + .03, z) for a in np.linspace(-1.55, 1.55, 11)], .011, 5, 14) for z in (-.24, .17)]; m.tube([(sin(a) * .215, 1.15 + .2 * cos(a), .34 + .06 * cos(a)) for a in np.linspace(0, 2 * pi, 15)], .014, 5, 24, cap=(0, 0)); [m.tube([(s * .085, 1.68, .60), (s * .07, 1.55, .78)], .007, 4, 2) for s in (-1, 1)]; m.tube([(-.07, 1.56, .78), (0, 1.60, .82), (.07, 1.56, .78)], .007, 4, 5); m.tube([(-.08, 1.5, .8), (-.2, 1.35, .5), (-.2, 1.3, .1), (0, 1.36, .04), (.2, 1.3, .1), (.2, 1.35, .5), (.08, 1.5, .8)], .007, 4, 16); m.use('metal', BRASS_, .5, .9); m.lathe([[0, .026], [2.35, .026], [2.37, .05], [2.42, .05], [2.45, .01]], 10); a = np.linspace(0, 38, 120); m.tube([(cos(t) * .027, .1 + t * .058, sin(t) * .027) for t in a], .006, 4, 120); m.use('board', '#7a2a20', .7); m.lathe([[0, .46], [.08, .46], [.1, .42], [.1002, .001]], 24, cap=(0, 0)); m.use(*G); m.lathe([[.02, .468], [.05, .468]], 24, cap=(0, 0)); return m
def rack():
    """의상 걸이: 무대옷들"""
    m = Piece('rack', 50); m.use('metal', '#4a4642', .8, .7); [m.tube([(s * .95, .05, 0), (s * .95, 1.72, 0)], .016, 7, 1) for s in (-1, 1)]; m.tube([(-1.0, 1.7, 0), (1.0, 1.7, 0)], .016, 7, 1); [m.tube([(s * .95, .05, -.28), (s * .95, .05, .28)], .016, 7, 1) for s in (-1, 1)]; m.tube([(-.95, .12, 0), (.95, .12, 0)], .012, 6, 1)
    for i, (x, c, L, q) in enumerate(((-.78, '#7a1a1c', .95, None), (-.55, '#1c2a52', .8, None), (-.33, '#ffffff', 1.05, ('misc', (258, 130, 510, 254), '#c8b8a0')), (-.1, '#a8863a', .75, None), (.12, '#24201f', 1.1, None), (.36, '#6a2a5a', .85, None), (.56, '#c9bfa8', .7, None), (.78, '#1f4a42', 1.0, None))): coat(m, T(x, 1.66, 0) @ RY(1.35 + .25 * sin(i * 2.3)), c, L, .42, q, i)
    m.use('leather', '#2a1a12', .5); [m.box(.09, .3, .11, x=-.6 + .3 * i, y=.15, z=.05, b=.03, cham=True) for i in range(5)]; m.use('cloth', '#1a1817'); m.lathe([[0, .15], [.006, .152], [.01, .09], [.17, .095], [.172, .001]], 18, x=.3, y=1.735, cap=(0, 0)); m.use('cloth', '#7a1c18'); m.lathe([[.02, .093], [.05, .0935]], 18, x=.3, y=1.735, cap=(0, 0)); return m
def tents():
    """접어 쌓은 천막과 밧줄, 말뚝"""
    m = Piece('tents', 46); ST = ('misc', (258, 130, 510, 254), '#b8a890', 1.1)
    for i, (w, h, d, x, z, a) in enumerate(((1.7, .26, 1.0, 0, 0, .05), (1.55, .24, .95, .05, .02, -.07), (1.45, .22, .85, -.05, 0, .1))): PICT(m, *ST); m.soft(w, h, d, r=.09, n=2, top=.03, x=x, y=sum(q + .01 for q in (.26, .24, .22)[:i]), z=z, R=RY(a))
    m.use('cloth', '#8a7650'); [m.tube([(x, .0, .52), (x, .74, .48), (x, .76, -.45), (x, 0, -.5)], .014, 6, 8) for x in (-.45, .5)]; m.use('cloth', '#9a8458'); m.tube([(.25 * cos(a) + 1.25, .03 + .012 * a / 6.28, .25 * sin(a) + .2) for a in np.linspace(0, 31, 90)], .016, 5, 90); m.use('board', '#5a4430', 1., rot=1); [m.lathe([[0, .035], [1.9, .03]], 8, x=-1.0 - .08 * i, y=.0, z=-.25 + .1 * i, R=RZ(.08 + .03 * i) @ RX(-.06)) for i in range(4)]; return m
def trapeze():
    m = Piece('trapeze', 70); m.use('board', '#8a6a44', .6); m.lathe([[-.36, .02], [.36, .02]], 9, y=0, R=RZ(pi / 2)); m.use('cloth', '#b0a080'); [m.tube([(s * .33, 0, 0), (s * .335, .5, .0), (s * .33, 1.0, .0)], .011, 6, 4) for s in (-1, 1)]; [m.lathe([[-.03, .024], [.03, .024]], 8, x=s * .33, R=RZ(pi / 2)) for s in (-1, 1)]; return m
def seat():
    m = Piece('seat', 52); [(m.use('board', ['#8a6c4a', '#7c6042', '#957552'][i % 3]), [m.box(.5, .125, .02, y=.07 + .135 * i, z=s * .2, b=.005, cham=True) for s in (-1, 1)], [m.box(.02, .125, .4, x=s * .25, y=.07 + .135 * i, b=.005, cham=True) for s in (-1, 1)]) for i in range(3)]; m.use('board', '#6b4f34', rot=1); [m.box(.05, .42, .05, x=x, y=.21, z=z, b=.008, cham=True) for x in (-.235, .235) for z in (-.19, .19)]; m.use('board', '#8a6c4a'); [m.box(.54, .022, .145, y=.432, z=z, b=.005, cham=True) for z in (-.15, 0, .15)]; m.use('cloth', '#5a2420'); m.soft(.44, .05, .36, r=.022, n=2, top=.02, y=.443); return m
def scope():
    """별을 보는 망원경과 삼각대"""
    m = Piece('scope', 70); m.use('board', '#5a3c22', .6, rot=1); [m.bar([(sin(a) * .05, 1.22, cos(a) * .05), (sin(a) * .42, .0, cos(a) * .42)], .035, .022, 1) for a in np.arange(3) * 2 * pi / 3 + .4]; m.use('metal', BRASS_, .5, .9); m.lathe([[1.18, .05], [1.3, .04], [1.32, .03]], 12); m.tube([(sin(a) * .2, .72, cos(a) * .2) for a in np.arange(4) * 2 * pi / 3 + .4], .006, 4, 3, smooth=False)
    with m.at(T(0, 1.4, 0) @ RX(-.62)): m.use('leather', '#2a1a14', .5); m.lathe([[-.45, .05], [.35, .056]], 16, R=RX(pi / 2), cap=(0, 0)); m.use('metal', BRASS_, .5, .9); m.lathe([[.33, .058], [.5, .062], [.505, .05]], 16, R=RX(pi / 2), cap=(0, 1)); m.lathe([[-.72, .018], [-.7, .024], [-.6, .022], [-.6, .034], [-.46, .036], [-.45, .053]], 14, R=RX(pi / 2), cap=(1, 0)); [m.lathe([[z, .0575], [z + .03, .0575]], 16, R=RX(pi / 2), cap=(0, 0)) for z in (-.3, .0)]; m.lathe([[-.2, .01], [.15, .012]], 8, y=.08, R=RX(pi / 2))
    return m
def ball():
    m = Piece('ball', 50); a = np.linspace(-pi / 2, pi / 2, 9); [(m.use('plaster', ['#8a2a22', '#c4b48e'][i % 2], .5), m.sheet(np.stack([np.stack([.3 * np.cos(q) * sin(np.linspace(i, i + 1, 4) * pi / 4), np.full(4, .3 + .3 * sin(q)), .3 * np.cos(q) * cos(np.linspace(i, i + 1, 4) * pi / 4)], -1) for q in a]), two=False)) for i in range(8)]; return m
def drum():
    m = Piece('drum', 52); m.use('board', '#7a2a22', .6); m.lathe([[.0, .33], [.5, .33]], 20, cap=(0, 0)); m.use('board', '#b09048', .5); [m.lathe([[y, .34], [y + .05, .34]], 20, cap=(0, 0)) for y in (0, .45)]; m.use('paper', '#c9bc9c', .7); m.lathe([[.49, .325], [.492, .001]], 20, cap=(0, 0)); m.use('cloth', '#cabf9e'); [m.tube([(sin(a + .31 * (k % 2)) * .338, .05 + .4 * (k % 2), cos(a + .31 * (k % 2)) * .338) for k in range(2)], .005, 4, 1) for a in np.arange(10) * .6283]; return m
def den_dress(fl):
    m = Piece('dress', 46); straw(m, fl, [(-4.2, -1.2, 1.1, 130), (3.9, -.8, 1., 90), (-2., 2.6, 1.5, 90), (2.4, 3.1, 1.2, 70)]); m.use('cloth', '#14120f'); q = lambda t: (-5.2 + 10.4 * t, 3.3 - .34 * abs(sin(t * 4 * pi)), -3.1); m.tube([q(t) for t in np.linspace(0, 1, 41)], .006, 4, 60)
    for t in np.linspace(.03, .97, 21): x, y, z = q(t); m.use('metal', '#2a2622', .8, .5); m.lathe([[-.05, .014], [0, .014]], 7, x=x, y=y - .005, z=z); m.use('plaster', ['#ffca84', '#ffb46a', '#ffd9a0'][int(t * 100) % 3], .3, emit=3.4, grp=2); m.lathe([[-.13, .001], [-.12, .018], [-.095, .026], [-.07, .02], [-.05, .012]], 8, x=x, y=y, z=z, cap=(0, 0))
    m.use('metal', '#55504a', .9, .8)                                                                          # 벽에 걸린 사슬과 갈고리
    for k, x in enumerate((-4.5, -4.2)): [m_add(m, T(x + .1 * sin(i * .32 + k), 2.25 - .052 * i, -4.38) @ RY(pi / 2 * (i % 2)) @ RX(pi / 2)) for i in range(22)]; m.sweep([(x + .1 * sin(22 * .32 + k), 1.08, -4.38), (x + .1 * sin(22 * .32 + k), .98, -4.38), (x + .1 * sin(22 * .32 + k) + .07, .92, -4.38), (x + .1 * sin(22 * .32 + k) + .12, 1.0, -4.38)], circle(.014, 7), k=8, scale=lambda t: 1.1 - .7 * t)
    with m.at(T(-4.9, 1.55, 4.42) @ RY(pi)): PICT(m, 'poster', (376, 10, 502, 246), '#d8ccb4', .9); m.quad((-.3, -.3, .01), (.6, 0, 0), (0, .9, 0))
    m.use('cloth', '#4a5248'); m.soft(.8, .14, 1.9, r=.05, n=2, top=.02, x=-4.9, y=.3, z=2.9); m.use('cloth', '#8a8270'); m.soft(.55, .1, .32, r=.05, n=2, top=.03, x=-4.9, y=.45, z=3.6); m.use('cloth', '#6a3428'); m.soft(.86, .07, 1.0, r=.03, n=2, top=.02, x=-4.9, y=.43, z=2.5); m.use('board', '#5a4430'); [m.box(.06, .34, .06, x=-4.9 + sx * .38, y=.17, z=2.9 + sz * .9, b=.008) for sx in (-1, 1) for sz in (-1, 1)]; [m.box(.06, .06, 1.9, x=-4.9 + sx * .38, y=.3, z=2.9, b=.008) for sx in (-1, 1)]; return m
def den_lamps(): return [lambda L: [L('SPOT', (0, 2.03, 0), 230, to=(0, 0, 0), sx=.09, blend=.7, ang=2.5), L('POINT', (0, 1.93, 0), 9, sx=.1)], lambda L: [L('POINT', (4.6, .58, -2.12), 42, sx=.12), L('AREA', (4.6, .2, -2.0), 12, to=(4.3, 0, -1), sx=.3, sy=.2), *[L('POINT', (x, 2.98, -3.1), 9, sx=.06) for x in (-3.9, -1.3, 1.3, 3.9)], L('AREA', (-2.2, 2.95, -3.3), 16, to=(-2.2, 1.5, -4.4), sx=1.6, sy=.1), L('POINT', (-5.1, 2.7, -.5), 20, sx=.08)], lambda L: [L('AREA', (0, 4.3, -2.05), 130, to=(0, 0, -.9), sx=2.1, sy=1.4)]]
def den():
    r = Room('den'); sh = r.put(den_shell()); r.put(worktable()); r.put(denlamp(), at(0, 3.26, 0)); b, per = evidence(); r.extra['per'] = per; r.put(b, at(-2.2, 1.65, -4.34)); r.put(poster(), at(3, 1.75, -4.34)); r.put(stove(), at(4.6, 0, -2.5, -.35)); r.put(horse(), at(-4.8, 0, -2, .75)); r.put(rack(), at(-5.35, 0, .6, pi / 2 - .1)); r.put(tents(), at(-3.9, 0, -3.75, .05)); r.put(trapeze(), at(-1.5, 2.35, -1.75, .3), at(3., 2.3, .9, 1.4)); r.put(seat(), at(-1.75, 0, -.15, 1.5), at(1.78, 0, .1, -1.6), at(-.65, 0, -1.2, .1), at(.75, 0, -1.25, -.15), at(-1.35, 0, 1.45, 2.6), tint=[(1, 1, 1), (.9, .88, .85), (1, .96, .92), (.85, .85, .85), (.95, .9, .85)]); r.put(scope(), at(1.9, 0, -3.3, -.5)); r.put(ball(), at(-3.1, 0, -2.7, .4)); r.put(drum(), at(5.1, 0, -.6, .3), at(5.25, .5, -.55, 1.)); r.put(den_dress(sh.fl)); r.lamps = den_lamps(); return r

# ───── 구덩이 ─────
def pit_hole():
    m = Piece('hole', 60); n = 41; a = np.linspace(0, 2 * pi, n); g = np.random.RandomState(9); N_ = lambda k, s: np.sum([g_ * sin(a * f + p_) / f for f, g_, p_ in zip((2, 3, 5, 8), np.random.RandomState(s).randn(4), np.random.RandomState(s + 50).rand(4) * 6.3)], 0) * k; R = lambda y, k, s, r0: np.stack([sin(a) * (r0 + N_(k, s)), np.full(n, y) + (N_(.02, s + 9) if -1.6 < y < -.3 else 0), cos(a) * (r0 + N_(k, s))], -1); E = np.stack([sin(a) * 1.1, a * 0, cos(a) * 1.1], -1); m.use('flag', '#57524a', 1.1); m.sheet(np.stack([E, E + [0, -.16, 0]]), two=False); L = [E + [0, -.16, 0]] + [R(y, .05, i, r_) for i, (y, r_) in enumerate(((-.2, 1.04), (-.45, 1.0), (-.75, 1.04), (-1.05, .98), (-1.35, .97), (-1.62, .9)))] + [R(-1.7, .03, 9, .6), np.stack([a * 0, a * 0 - 1.68, a * 0], -1)]; m.use('earth', '#4a3a2c', 1.); m.sheet(np.stack(L), two=False)
    return m
def rocky(name, prof, n, seed, k=.13):
    m = Piece(name, 70); g = np.random.RandomState(seed); t = np.arange(n + 1) / n * 2 * pi; M_ = 1 + k * g.uniform(-1, 1, (len(prof), n)); P = np.stack([np.stack([sin(t) * r * np.r_[M_[i], M_[i, :1]] * 1.1, y + .07 * np.r_[M_[i] - 1, M_[i, :1] - 1] / k * (0 < i < len(prof) - 1), cos(t) * r * np.r_[M_[i], M_[i, :1]]], -1) for i, (y, r) in enumerate(prof)]); m.use('rock', '#3a3a44', .6); tri = lambda a, b, c: m.sheet(np.array([[a, b], [c, (b + c) / 2]]), two=False)
    for i in range(len(P) - 1):
        for j in range(n): a, b, c, d = P[i, j], P[i, j + 1], P[i + 1, j + 1], P[i + 1, j]; (tri(a, b, d), tri(c, d, b)) if (i + j) % 2 else (tri(a, b, c), tri(c, d, a))
    return m
def boulder():
    """반쯤 드러난 검은 돌: 공을 아무렇게나 기운 평면 여럿으로 쳐낸 모양. 네모난 격자를 공에 씌워 꼭지가 모이는 자리가 없다"""
    m = Piece('rock', 70); g = np.random.RandomState(8); u, v = np.meshgrid(np.linspace(-1, 1, 35), np.linspace(1, -1, 35)); x, z = u * np.sqrt(1 - v * v / 2), v * np.sqrt(1 - u * u / 2); r = np.hypot(x, z); a = r * 1.95; d = np.stack([np.where(r > 0, x / np.maximum(r, 1e-9), 0) * np.sin(a), np.cos(a), np.where(r > 0, z / np.maximum(r, 1e-9), 0) * np.sin(a)], -1)
    n = g.normal(size=(34, 3)); n /= np.linalg.norm(n, axis=1)[:, None]; h = g.uniform(.74, .97, 34); R = np.minimum(1.06, (h / np.maximum(d @ n.T, .12)).min(-1)); R = R * (1 + .05 * (fbm(d.reshape(-1, 3) * 1.0 + 3, 3.1, 3, 5).reshape(R.shape) - .5)); P = d * R[..., None] * [.80, .84, .76]; P[..., 1] += -.57 - P[..., 1].max()
    m.use('rock', '#3a3a44', .6)
    with m.on(thr=17): m.sheet(P, two=False)
    return m
def pit_dress(fl):
    m = Piece('pitdress', 50); W = ('board', '#8a6c4a', .9); A = [a for a in np.linspace(.62, 2 * pi - .62, 10)]; p = lambda a, y=0: np.array([sin(a) * 1.46, y, -.8 + cos(a) * 1.46]); m.use(*W, rot=1); [m.box(.075, 1.0, .075, *p(a, .5), R=RY(a), b=.01, cham=True) for a in A]; m.use(*W)
    for i, (a, b) in enumerate(zip(A, A[1:])): m.beam(p(a, .97), p(b, .97), .085, .045, cham=True, b=.008); m.beam(p(a, .52), p(b, .52), .03, .09)
    for s, (x, z) in ((-1, (-2.05, -2.3)), (1, (2.15, -2.45))):                                              # 작업등
        with m.at(T(x, 0, z) @ RY(-s * .72)):
            m.use('metal', IRON, .9, .7); [m.tube([(0, 1.5, 0), (sin(a) * .42, .01, cos(a) * .42)], .014, 6, 1) for a in np.arange(3) * 2 * pi / 3 + .5]; m.lathe([[.9, .02], [1.66, .016]], 8)
            with m.at(T(0, 1.72, .04) @ RX(.5)): m.use('metal', '#4a4a44', .8, .6); m.lathe([[-.13, .03], [-.12, .07], [-.02, .15], [.06, .17], [.065, .16]], 18, R=RX(pi / 2), cap=(1, 0)); m.use('plaster', '#ffe2b8', .3, emit=5.); m.poly([circle(.155, 18)], T(0, 0, .05)); m.use('metal', IRON, .9, .7); [m.box(.32, .006, .006, y=y, z=.07, b=.001) for y in (-.06, .06)]; [m.box(.006, .32, .006, x=x_, z=.07, b=.001) for x_ in (-.06, .06)]
    m.use('cloth', '#151412'); [m.tube(q, .009, 5, 18) for q in ([(-2.05, .9, -2.3), (-2.1, .1, -2.4), (-1.6, .012, -2.9), (-.4, .012, -3.1), (1.2, .012, -2.95), (2.1, .1, -2.6), (2.15, .9, -2.45)], [(-2.1, .012, -2.5), (-2.9, .012, -1.6), (-3.1, .012, .2), (-3.3, .1, .9)])]
    a = np.linspace(0, 2 * pi, 31); H = lambda q: 0.78 * (1 - q) ** 1.1 * (1 + .12 * sin(a * 3) + .07 * sin(a * 7 + 1)); m.use('earth', '#5a4634'); m.sheet(np.stack([np.stack([3.1 + sin(a) * 1.15 * q * (1 + .12 * sin(a * 4 + 2)), H(q) * (q < .999) - .02 * (q >= .999), -2.35 + cos(a) * .95 * q * (1 + .1 * sin(a * 5))], -1) for q in (1., .8, .6, .4, .2, .001)]), two=False)
    def tool(M, head):
        with m.at(M): m.use('board', '#8f6d46', .7, rot=1); m.lathe([[0, .017], [1.12, .016]], 7); m.use('metal', '#5a5854', .9, .8); head()
    sh = lambda: m.plate([(-.1, 0), (.1, 0), (.1, -.18), (.05, -.27), (0, -.3), (-.05, -.27), (-.1, -.18)], .006); pk = lambda: m.sweep([(-.32, 1.02, 0), (-.16, 1.09, 0), (0, 1.1, 0), (.16, 1.09, 0), (.32, 1.0, 0)], rect(.03, .035), k=8, scale=lambda t: .35 + .9 * sin(pi * t)); tool(T(2.85, .78, -1.95) @ RX(.25) @ RZ(.15), sh); tool(T(2.45, .02, -2.95) @ RX(-.28) @ RZ(-.12), pk); tool(T(-3.95, .28, .9) @ RZ(.18), sh)
    m.use('metal', '#4a4e50', .9, .6); [m.lathe([[0, .1], [.26, .14], [.262, .132], [.05, .095], [.0499, .001]], 14, x=x, z=z, cap=(0, 0)) for x, z in ((1.85, -1.55), (2.15, -1.2))]; m.use(*W); [m.box(1.9, .035, .2, x=-.1, y=.02 + .037 * i, z=-2.95 - .02 * i, R=RY(.03 * (i - 1)), b=.006, cham=True) for i in range(3)]
    La, Lb = np.array([.42, -1.66, -1.25]), np.array([.52, .92, -2.02]); m.use('board', '#7a5c3c', .9); [m.beam(La + [s * .2, 0, 0], Lb + [s * .2, 0, 0], .05, .07) for s in (-1, 1)]; [m.lathe([[-.2, .017], [.2, .017]], 7, *(La + (Lb - La) * t), R=RZ(pi / 2)) for t in np.linspace(.08, .95, 9)]
    Y = .74; m.use('board', '#6a4e34', .8); m.box(1.15, .04, .62, x=-3.2, y=Y - .02, z=1.35, b=.008, cham=True); m.use('board', '#54402c', .9, rot=1); [m.box(.06, .7, .06, x=-3.2 + sx * .5, y=.35, z=1.35 + sz * .25, b=.008) for sx in (-1, 1) for sz in (-1, 1)]; papers(m, -3.4, Y, 1.35, 4); papers(m, -2.95, Y, 1.3, 3, (2, 258, 254, 510), .6, '#c0b494'); m.use('metal', BRASS_, .4, .95); m.lathe([[0, .07], [.012, .068], [.02, .02], [.1, .012], [.12, .02]], 14, x=-3.05, y=Y, z=1.52, cap=(0, 0))
    for M in (RX(0), RX(pi / 2), RX(pi / 3) @ RZ(.6)):
        with m.at(T(-3.05, Y + .22, 1.52) @ M): m.tube([(cos(t) * .1, 0, sin(t) * .1) for t in np.linspace(0, 2 * pi, 17)], .004, 5, 32, cap=(0, 0))
    m.use('leather', '#3a1a16', .6); m.box(.22, .05, .3, x=-3.62, y=Y + .026, z=1.28, R=RY(.3), b=.006, cham=True); straw(m, fl, [(1.6, 1.4, 1.2, 60), (-2.6, -1.9, .8, 60)], ('#5a4836', '#6a5640', '#4a3c2e')); return m
def pit_lamps():
    return [lambda L: [L('SPOT', (-2.0, 1.72, -2.22), 150, to=(.1, .1, -.7), sx=.1, blend=.8, ang=2.3), L('SPOT', (2.1, 1.72, -2.38), 150, to=(-.1, .1, -.7), sx=.1, blend=.8, ang=2.3), *[L('POINT', (x, 1.62, z), 5, sx=.08) for x, z in ((-1.9, -2.1), (2.0, -2.25))]], lambda L: [L('POINT', (x, y, z), p_, sx=.12) for x, y, z, p_ in ((.0, -.42, -.8, 26), (.62, -1.0, -.5, 9), (-.62, -1.05, -1.1, 9), (-.1, -1.1, -.1, 8))], 'ao']
def pit():
    r = Room('pit'); sh = r.put(cellar_shell(True)); r.put(celldoor(), at(-3.8, 2.2, ZD + .01)); r.put(stair()); r.put(pit_hole(), at(0, 0, -.8)); r.put(boulder(), at(0, 0, -.8)); r.put(rocky('shard', [(0, .16), (.16, .15), (.34, .07), (.42, .001)], 6, 2, .2), at(.66, -1.72, -.45, .4) @ RX(.3), at(-.62, -1.72, -.5, 2.) @ RZ(.4), at(-.3, -1.72, -1.45, 1.) @ RX(-.35)); r.put(pit_dress(sh.fl)); r.put(barrel(), at(-4.1, 0, -.5), at(-3.65, 0, -1.75), at(4.05, 0, .55), at(-3.6, 0, 3.05)); r.put(iceblk(), at(3.75, 0, 2.3, .1), at(3.1, 0, 2.5, -.2), at(3.45, .3, 2.38, .35)); r.put(chainpile(), at(-2.6, 0, 1.75)); r.lamps = pit_lamps(); return r
SETS = dict(cellar=cellar, study=study, den=den, office=office, pit=pit)
