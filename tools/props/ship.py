"""감옥선 빙하호의 갑판 무대(이야기 장면의 배경). 함수 하나가 조각 하나이고 src/ship.js 가 늘어놓는다. 원점은 바닥 가운데, 앞은 +z.
벽에 붙는 것은 z=0 이 벽이다. 빛나는 곳(등알, 탐조등 유리)은 먼 모델 자리에 껍데기로 담는다(build.py ship 이 <이름>_glow 로 낸다)"""
from forge import *
from street import IRON, STEEL, BRASS, Q4, four
from tale import shine, rope
DECK, HULL, DOOR, RAILP, SOOTY, RUBBER, ICE = ('paint', '#4b555c', .5), ('paint', '#69747c', .55), ('paint', '#39424a', .5), ('paint', '#2c3138', .48), ('paint', '#17191c', .5), ('plain', '#0e0e10', .7), ('glass', '#cfe4ec', .1)
OAK, LEATHER, CANVAS, WARM = ('#5a3b22', .6), ('leather', '#2a1c14', .55), ('cloth', '#6a6b5c', .85), ('glow', '#ffd9a0', .25, .1)
A = RX(pi / 2)                                        # 회전체를 앞(+z)으로 눕힌다
rr = lambda w, h, r, n=4: fillet(rect(w, h), r, n, True)

def mk(name, dens, thick=.03, **k):
    m = Model(name, dens, thick=thick, **k); m.K, m.nofar = 1, True; return m
def rivets(m, pts, r=.011, n=(0, 0, 1)):
    for p in pts: m.dome(*p, r, n)
def icicles(m, pts):
    """가로대 밑에 맺힌 고드름. pts: (x, 위 끝 y, z, 길이 배율)"""
    m.use(*ICE); x0, y0, z0, _ = pts[0]; k = m.mark()
    with m.at(T(x0, y0, z0)): m.lathe([[-.2, .001], [-.05, .013], [0, .019]], 4, cap=(0, 0), b=.002)
    m.again(k, [T(x, y, z) @ S(1, s, 1) @ T(-x0, -y0, -z0) for x, y, z, s in pts[1:]])

def kdeck():
    """갑판 한 칸(4m): 가장자리에 리벳을 박은 철판 넉 장, 덧댄 판 하나"""
    m = mk('kdeck', 128, .02, floor=0); m.use(*DECK); X, Z = np.meshgrid(np.linspace(-2, 2, 2), np.linspace(2, -2, 2)); m.sheet(np.stack([X, X * 0, Z], -1), two=False)
    with m.on(only=True):
        for x, z in four(1, 1):
            m.box(1.972, .008, 1.972, x=x, y=0, z=z, b=.008); e = np.arange(-.86, .87, .215)
            rivets(m, [(x + a, .004, z + s * .9) for a in e for s in (-1, 1)] + [(x + s * .9, .004, z + a) for a in e[1:-1] for s in (-1, 1)], .013, (0, 1, 0))
        m.box(.62, .007, .46, x=.55, y=.006, z=-.7, b=.02, R=RY(.12)); rivets(m, [(.55 + a * cos(.12) + b * sin(.12), .0095, -.7 - a * sin(.12) + b * cos(.12)) for a, b in [(x, z) for x in (-.26, -.09, .09, .26) for z in (-.18, .18)] + [(-.26, 0), (.26, 0)]], .011, (0, 1, 0))
    return m

def krail():
    """난간 한 칸(2m, x 0~2): 기둥, 위 가로대, 처진 사슬 두 줄, 고드름"""
    m = mk('krail', 150, .03); m.use(*RAILP); m.box(.1, .02, .1, y=.01, b=.01, cap=(0, 1)); rivets(m, [(x, .02, z) for x, z in four(.032, .032)], .008, (0, 1, 0))
    m.lathe([[.02, .023], [1.03, .019]], 6, cap=(0, 0), hi=[[.02, .023], [.47, .021], [.48, .032], [.55, .032], [.56, .021], [.77, .020], [.78, .032], [.85, .032], [.86, .02], [1.03, .019]]); m.lathe([[1.02, .03], [1.075, .03]], 6, b=.006)
    m.tube([(0, 1.05, 0), (2, 1.05, 0)], .021, 6, 1, cap=(0, 0))
    for y, s in ((.815, .05), (.515, .075)):
        path = [(x, y - s * (1 - (x - 1) ** 2), 0) for x in np.linspace(0, 2, 7)]; m.tube(path, .011, 4, 8, cap=(0, 0))
        with m.on(only=True):
            for i, p in enumerate(spline(path, 44)[1:-1]): m.box(.052, .017, .027, x=p[0], y=p[1], z=p[2], R=RX(pi / 2 * (i % 2)), b=.005)
    icicles(m, [(.33, 1.03, 0, 1), (.52, 1.03, 0, .55), (.81, 1.03, 0, .8), (1.17, 1.03, 0, 1.15), (1.36, 1.03, 0, .45), (1.71, 1.03, 0, .7), (.07, 1.02, .0, .6)]); return m

def panel(m):
    """선실 벽 한 칸의 바탕(2 x 2.6m): 리벳 줄과 걸레받이"""
    m.use(*HULL); m.plate(rect(2, 2.6) + [0, 1.3], .08, z=-.04, b=.004, cap=(0, 1))
    with m.on(only=True): rivets(m, [(x, y, 0) for x in (-.955, .955) for y in np.arange(.1, 2.56, .17)] + [(x, 2.545, 0) for x in np.arange(-.785, .79, .157)]); m.box(1.96, .035, .012, y=.05, z=.005, b=.005)
def kcell():
    """감방 문이 달린 선실 벽 한 칸: 둥근 모서리의 쇠문, 창살, 밥 구멍, 빗장과 자물쇠, 번호판 자리"""
    m = mk('kcell', 118, .05); panel(m)
    with m.on(only=True):
        m.box(1.02, .05, .02, y=2.1, z=.008, b=.006); [m.box(.05, 2.0, .02, x=x, y=1.06, z=.008, b=.006) for x in (-.5, .5)]          # 문틀
        m.use(*BRASS); m.box(.33, .15, .008, y=2.3, z=.003, b=.004); rivets(m, [(x, 2.3, .007) for x in (-.148, .148)], .006)
    m.use(*DOOR); m.plate(rr(.88, 1.9, .17) + [0, 1.06], .07, z=.03, b=.006, cap=(0, 1)); z = .065
    with m.on(only=True):
        P = rr(.78, 1.8, .13, 6) + [0, 1.06]; s = run(np.r_[P, P[:1]]); rivets(m, [(np.interp(d, s, np.r_[P[:, 0], P[0, 0]]), np.interp(d, s, np.r_[P[:, 1], P[0, 1]]), z) for d in np.arange(0, s[-1] - .05, .118)], .0095)
        m.use('plain', '#050607', .9); m.box(.32, .24, .006, y=1.62, z=z, b=.004); m.use(*IRON); [m.box(.018, .26, .016, x=x, y=1.62, z=z + .006, b=.005) for x in (-.11, -.037, .037, .11)]
        [m.box(.40, .03, .014, y=1.62 + y, z=z + .004, b=.004) for y in (-.135, .135)]; [m.box(.03, .3, .014, x=x, y=1.62, z=z + .004, b=.004) for x in (-.175, .175)]
        m.use(*DOOR); m.box(.36, .09, .012, y=1.16, z=z + .003, b=.006); m.use(*IRON); m.box(.38, .016, .016, y=1.212, z=z + .007, b=.005); m.box(.05, .03, .02, y=1.13, z=z + .01, b=.004)            # 밥 구멍 덮개
        m.box(.26, .04, .022, x=.24, y=.98, z=z + .008, b=.006); [m.box(.03, .075, .03, x=x, y=.98, z=z + .01, b=.005) for x in (.15, .29)]; m.box(.04, .05, .03, x=.39, y=.98, z=z + .01, b=.006)  # 빗장
        m.use(*BRASS); m.box(.055, .06, .024, x=.39, y=.905, z=z + .012, b=.008); m.use(*IRON)                                               # 자물쇠
        for y in (.38, 1.06, 1.74): m.box(.1, .034, .024, x=.375, y=y, z=z + .008, b=.006, R=RZ(.5)); m.box(.13, .05, .02, x=-.345, y=y, z=z + .006, b=.006); m.lathe([[-.06, .018], [.06, .018]], x=-.415, y=y, z=z + .006, b=.004)
    return m
def kwall():
    """문 없는 선실 벽 한 칸: 가운데 리벳 줄, 불 켜진 둥근 창, 아래쪽 통풍 살창"""
    m = mk('kwall', 100, .05); panel(m)
    with m.on(only=True):
        rivets(m, [(x, 1.02, 0) for x in np.arange(-.785, .79, .157)]); m.box(1.97, .008, .008, y=1.06, z=.002, b=.003)
        m.use(*BRASS); m.lathe([[0, .2], [.022, .2], [.03, .17], [.03, .145]], y=1.72, R=A, cap=(0, 0), b=.004); rivets(m, [(sin(a) * .185, 1.72 + cos(a) * .185, .024) for a in np.arange(8) * pi / 4], .009)
        m.use('glow', '#c9b27a', .3, .86); m.lathe([[.012, .146], [.014, 0]], y=1.72, R=A, cap=(0, 0)); m.use(*IRON); [m.box(.012, .29, .01, x=x, y=1.72, z=.02, b=.003) for x in (-.05, .05)]
        m.use(*DOOR); m.box(.56, .34, .014, y=.5, z=.006, b=.006); m.use('plain', '#08090a', .9); m.box(.48, .26, .004, y=.5, z=.013, b=.002); m.use(*IRON); [m.box(.5, .026, .02, y=.5 + y, z=.02, b=.004, R=RX(.5)) for y in (-.1, -.05, 0, .05, .1)]
    return m

def num(n):
    def f():
        m = mk('knum' + n, 560, .012); m.use(*BRASS); m.plate(rr(.27, .11, .012), .006, z=.003, b=.002, cap=(0, 1))
        with m.on(only=True): m.use('ink', '#141210', .6); m.text(n, .074, T(0, 0, .0062)); m.use(*IRON); rivets(m, [(x, 0, .006) for x in (-.122, .122)], .0045)
        return m
    f.__name__ = 'knum' + n; return f

def kbulb():
    """문 위의 철망 등. 벽(z=0)에 붙는다"""
    m = mk('kbulb', 420, .02); m.use(*IRON); m.lathe([[0, .078], [.02, .078], [.036, .06]], 10, R=A, cap=(0, 0), b=.004)
    g0 = m.mark(); m.use(*WARM); m.lathe([[.036, .052], [.09, .05], [.13, .034], [.146, .0]], 10, R=A, cap=(0, 0), b=.006); g1 = m.mark(); shine(m, (g0, g1), d=.002)
    with m.on(only=True):
        m.use(*IRON); [m.lathe([[h - .004, r], [h + .004, r]], R=A, cap=(0, 0), b=.002) for h, r in ((.07, .055), (.11, .047))]
        for a in np.arange(4) * pi / 2 + .4: m.tube([(cos(a) * .056, sin(a) * .056, .036), (cos(a) * .054, sin(a) * .054, .09), (cos(a) * .038, sin(a) * .038, .132), (0, 0, .15)], .004, 4, 6, cap=(0, 0))
    return m

def kchair():
    """전기의자: 고무 깔개를 얹은 나무 단, 굵은 참나무 의자, 가죽 띠, 머리 전극과 굵은 전선, 단 뒤의 분전함"""
    m = mk('kchair', 190, .03); m.use('woodx', '#4a3424', .7)
    with m.on(dens=110): m.box(1.5, .14, 1.5, y=.07, b=.012, cham=True, cap=(0, 1), rep=2)
    with m.on(only=True): m.use('plain', '#120d0a', .9); [m.box(.01, .141, 1.502, x=x, y=.0705, b=.003) for x in (-.45, -.15, .15, .45)]; m.use(*IRON); rivets(m, [(x, .14, z) for x, z in four(.68, .68)], .014, (0, 1, 0))
    m.use(*RUBBER)
    with m.on(dens=130): m.box(1.16, .02, 1.16, y=.15, b=.008, cap=(0, 1), rep=2)
    with m.on(only=True): [m.box(1.1, .005, .022, y=.1605, z=z, b=.002) for z in np.arange(-.5, .51, .0625)]
    Y = .16; k = m.mark(); m.use('woody', *OAK); m.box(.08, .67, .08, x=.26, y=Y + .335, z=.2, b=.009, cap=(0, 0)); m.box(.08, 1.34, .08, x=.26, y=Y + .67, z=-.25, b=.009, cap=(0, 1))
    m.use('woodz', *OAK); m.box(.1, .05, .58, x=.275, y=Y + .69, z=-.01, b=.012, cham=True); m.box(.05, .07, .40, x=.26, y=Y + .17, z=-.025, b=.008, cap=(0, 0))
    m.use(*LEATHER); m.box(.112, .064, .055, x=.275, y=Y + .69, z=.14, b=.006); m.box(.094, .055, .094, x=.26, y=Y + .13, z=.2, b=.008, cap=(0, 0))
    with m.on(only=True): m.use(*BRASS); m.box(.03, .04, .012, x=.332, y=Y + .69, z=.14, b=.004); m.box(.03, .035, .012, x=.26, y=Y + .13, z=.248, b=.004)
    m.again(k, [FX])
    m.use('woodx', *OAK); m.box(.6, .055, .54, y=Y + .475, z=-.02, b=.012, cham=True, cap=(2, 1)); m.box(.52, .66, .045, y=Y + .99, z=-.255, b=.008); m.box(.44, .07, .05, y=Y + .2, z=.2, b=.008, cap=(0, 0)); m.box(.44, .08, .05, y=Y + .36, z=-.25, b=.008, cap=(0, 0))
    with m.on(only=True): m.use('plain', '#120d0a', .9); [m.box(.006, .66, .047, x=x, y=Y + .99, z=-.255, b=.002) for x in (-.09, .09)]; m.use(*IRON); rivets(m, [(x, Y + y, -.2325) for x in (-.21, .21) for y in (.72, 1.27)], .008)
    m.box(.5, .08, .3, y=Y + .04, z=.37, b=.008, cham=True, cap=(0, 1))                                                                   # 발판: 앉으면 발바닥이 깔개에서 8cm 뜬다
    m.use(*LEATHER); m.box(.56, .07, .014, y=Y + .96, z=-.226, b=.004, cap=(0, 0))                                                         # 가슴 띠
    with m.on(only=True): m.use(*BRASS); m.box(.05, .08, .01, x=.14, y=Y + .96, z=-.217, b=.004)
    m.use(*STEEL); m.tube([(0, Y + 1.30, -.27), (0, Y + 1.56, -.25), (0, Y + 1.66, -.12), (0, Y + 1.62, -.02)], .014, 6, 8, cap=(0, 0))      # 머리 전극의 팔
    m.use(*BRASS); m.lathe([[Y + 1.47, .112], [Y + 1.53, .105], [Y + 1.585, .075], [Y + 1.61, .03]], 10, z=-.02, cap=(1, 1), b=.006)
    with m.on(only=True): m.use(*LEATHER); m.lathe([[Y + 1.468, .116], [Y + 1.49, .116]], z=-.02, cap=(0, 0), b=.003); m.use(*IRON); m.lathe([[Y + 1.61, .02], [Y + 1.64, .02], [Y + 1.65, .012]], z=-.02, b=.003)
    m.use(*RUBBER); m.tube([(0, Y + 1.64, -.02), (.04, Y + 1.74, -.14), (.1, Y + 1.5, -.31), (.16, Y + .6, -.33), (.2, .3, -.45), (.2, .26, -.58)], .019, 6, 12, cap=(0, 0))
    m.tube([(-.26, Y + .12, .25), (-.33, .2, .34), (-.55, .178, .2), (-.64, .158, -.3), (-.3, .2, -.58)], .017, 6, 12, cap=(0, 0))
    m.use('cast', '#34383d', .5); m.box(.62, .2, .2, y=.24, z=-.63, b=.012, cham=True, cap=(0, 1))                                          # 분전함
    with m.on(only=True): rivets(m, [(x, .24 + y, -.528) for x, y in four(.27, .065)], .008)
    m.use('paint', '#d9d5c8', .35); k = m.mark(); m.lathe([[.34, .028], [.37, .04], [.385, .028], [.40, .04], [.415, .026], [.43, .014]], 6, x=.2, z=-.63, b=.003, cap=(0, 1)); m.again(k, [FX])
    m.use(*RUBBER); m.tube([(.3, .25, -.63), (.62, .25, -.63), (.74, .2, -.6), (.8, .035, -.55), (1.5, .03, -.5)], .024, 6, 12, cap=(0, 0)); return m

def kbox():
    """차단기 기둥: 쇠 기둥 위의 분전함, 칼날 스위치가 지나는 홈, 계기와 '고압' 패, 붉은 경고등. 손잡이(klever)는 따로 돈다"""
    m = mk('kbox', 210, .045); m.use(*IRON); m.box(.28, .02, .28, y=.01, b=.012, cap=(0, 1)); rivets(m, [(x, .02, z) for x, z in four(.1, .1)], .012, (0, 1, 0)); m.box(.1, 1.02, .1, y=.53, b=.012, cap=(0, 0))
    m.use('paint', '#3f5048', .5); m.box(.54, .74, .2, y=1.39, b=.014, cham=True)
    with m.on(only=True):
        m.use('paint', '#33413a', .5); m.box(.48, .68, .012, y=1.39, z=.1, b=.008); rivets(m, [(x, 1.39 + y, .107) for x, y in four(.215, .315)], .008)
        m.use('plain', '#070708', .8); m.box(.1, .44, .006, x=-.1, y=1.35, z=.107, b=.004); m.use(*BRASS); [m.box(.018, .05, .012, x=-.1 + x, y=y, z=.112, b=.003) for x in (-.03, .03) for y in (1.18, 1.52)]
        m.box(.2, .075, .005, x=.11, y=1.63, z=.107, b=.003); m.use('ink', '#1a0f0c', .6); m.text('고압', .052, T(.11, 1.63, .1098))
        m.use(*BRASS); m.lathe([[0, .072], [.01, .072], [.012, .06]], x=.11, y=1.42, z=.105, R=A, cap=(0, 0), b=.002); m.use('paint', '#d8d4c6', .4); m.lathe([[.011, .06], [.0115, 0]], x=.11, y=1.42, z=.105, R=A, cap=(0, 0))
        m.use('ink', '#141210', .5); m.box(.004, .05, .002, x=.125, y=1.436, z=.1175, b=.0005, R=RZ(-.7)); [m.box(.003, .012, .002, x=.11 + sin(a) * .048, y=1.42 + cos(a) * .048, z=.1172, b=.0005, R=RZ(-a)) for a in np.linspace(-1.1, 1.1, 7)]
        m.use('paint', '#d9d5c8', .35); [m.lathe([[0, .022], [.012, .03], [.02, .02], [.028, .026], [.034, .012]], x=x, y=1.14, z=.105, R=A, b=.003) for x in (.05, .17)]
    m.use(*IRON); m.lathe([[1.76, .052], [1.785, .052], [1.795, .038]], 8, cap=(0, 0), b=.004)
    g0 = m.mark(); m.use('glow', '#c2281c', .2, .1); m.lathe([[1.795, .036], [1.85, .036], [1.88, .022], [1.89, .0]], 8, cap=(0, 0), b=.005); g1 = m.mark(); shine(m, (g0, g1), d=.002)
    m.use(*RUBBER); m.tube([(0, 1.03, -.1), (0, .6, -.13), (0, .12, -.12), (-.08, .03, -.06), (-.5, .03, 0)], .022, 6, 10, cap=(0, 0)); return m

def klever():
    """칼날 스위치의 손잡이. 원점은 아래 축이고 곧게 선 모습이 '이어짐'이다. 게임에서 앞으로 젖혀 두었다가 세운다"""
    m = mk('klever', 420, .02); m.use(*BRASS); k = m.mark(); m.box(.012, .34, .026, x=.03, y=.17, b=.003, cap=(1, 1)); m.again(k, [FX]); m.box(.072, .02, .03, y=.33, b=.004)
    m.use(*RUBBER); m.lathe([[-.075, .02], [-.06, .024], [.06, .024], [.075, .02]], 8, y=.33, z=.05, R=RZ(pi / 2), b=.004); m.use(*BRASS); m.box(.016, .016, .05, y=.33, z=.025, b=.003); return m

def khead():
    """탐조등 머리. 원점은 멍에의 축. 통은 0.42 만큼 숙였고 빛은 그쪽(+z 아래)으로 나간다"""
    m = mk('khead', 170, .03)
    with m.at(RX(.42)):
        m.use('paint', '#2a2f36', .45); m.lathe([[-.27, .15], [-.2, .24], [.2, .27], [.235, .295], [.27, .295]], 12, R=A, cap=(1, 0), b=.008)
        with m.on(only=True): [m.lathe([[h - .008, .262], [h + .008, .262]], R=A, cap=(0, 0), b=.003) for h in (-.1, .1)]; rivets(m, [(sin(a) * .296, cos(a) * .296, .252) for a in np.arange(8) * pi / 4], .01, (0, 0, 1))
        g0 = m.mark(); m.use('glow', '#eaf4ff', .15, 0); m.lathe([[.246, .278], [.25, .278], [.262, .15], [.267, 0]], 12, R=A, cap=(0, 0)); g1 = m.mark(); shine(m, (g0, g1), d=.003)
    m.use(*IRON); k = m.mark(); m.bar([(.325, -.44, 0), (.325, .02, 0)], .06, .02, 1, side=(0, 0, 1)); m.lathe([[.28, .034], [.35, .034]], 6, R=RZ(-pi / 2), b=.004); m.again(k, [FX])
    m.bar([(-.335, -.44, 0), (.335, -.44, 0)], .06, .02, 1, side=(0, 0, 1)); m.lathe([[-.54, .055], [-.44, .055]], 8, cap=(0, 0), b=.004); return m

def ktower():
    """탐조등을 올린 철탑(3.7m): 모이는 네 다리, 엇갈린 버팀대, 위의 발판"""
    m = mk('ktower', 84, .03); m.use(*RAILP); w = lambda y: .56 - .34 * y / 3.5; k = m.mark(); m.tube([(.56, 0, .56), (.22, 3.5, .22)], .034, 5, 1, cap=(0, 0)); m.box(.2, .02, .2, x=.56, y=.01, z=.56, b=.01, cap=(0, 1))
    for y0, y1 in ((.12, 1.2), (1.2, 2.28), (2.28, 3.36)):
        m.bar([(-w(y0), y0, w(y0) * .99), (w(y1), y1, w(y1) * .99)], .04, .009, 1); m.bar([(w(y0), y0, w(y0) * 1.01), (-w(y1), y1, w(y1) * 1.01)], .04, .009, 1); m.bar([(-w(y1), y1, w(y1)), (w(y1), y1, w(y1))], .04, .009, 1, side=(0, 1, 0))
    m.again(k, Q4); m.box(1.02, .05, 1.02, y=3.525, b=.012, cham=True)
    with m.on(only=True): rivets(m, [(x, 3.55, z) for x, z in four(.44, .44)], .012, (0, 1, 0))
    m.lathe([[3.55, .09], [3.6, .09], [3.62, .06], [3.7, .06]], 8, cap=(0, 1), b=.004); return m

def kfunnel():
    """굴뚝: 리벳 띠를 두른 몸, 붉은 띠, 검은 머리, 기적 파이프"""
    m = mk('kfunnel', 54, .05); m.use(*HULL); m.lathe([[0, 1.17], [.26, 1.12], [4.2, 1.02]], 16, cap=(0, 0), rep=2, hi=[[0, 1.2], [.12, 1.2], [.16, 1.13], [.26, 1.12], [1.5, 1.09], [1.51, 1.106], [1.59, 1.106], [1.6, 1.088], [2.9, 1.054], [2.91, 1.07], [2.99, 1.07], [3.0, 1.052], [4.2, 1.02]])
    with m.on(only=True): m.use('paint', '#7a2a22', .55); m.lathe([[3.06, 1.055], [3.9, 1.033]], cap=(0, 0), b=.002)
    m.use(*SOOTY); m.lathe([[4.2, 1.026], [5.32, 1.0], [5.42, 1.045], [5.5, 1.045]], 16, cap=(0, 0), rep=2, b=.01); m.use('plain', '#040404', .95); m.lathe([[5.40, 1.0], [5.405, .001]], 16, cap=(0, 0))
    m.use(*RAILP); m.tube([(0, .2, 1.22), (0, 4.5, 1.09), (0, 4.75, 1.13)], .05, 6, 6, cap=(0, 1)); m.use(*BRASS); m.lathe([[4.72, .06], [4.9, .075], [4.97, .075], [5.0, .03]], 8, z=1.13, b=.006); return m

def kboat():
    """받침대에 올린 구명정과 걸이(배 바깥은 -x): 양끝이 뾰족한 배, 덮개 천, 굽은 걸이 둘과 밧줄"""
    m = mk('kboat', 74, .04); L, D, y0 = 5.2, .8, .42; B = lambda u: .98 * sin(pi * u) ** .62; u = np.linspace(1, 0, 15); v = np.linspace(0, 1, 6)
    hull = lambda uu, vv: np.array([[(B(a) * sin(b * 1.5), y0 + D * (1 - cos(b * 1.5)) / (1 - cos(1.5)), (a - .5) * L) for a in uu] for b in vv])
    m.use('paint', '#c4c0b2', .5); k = m.mark(); m.sheet(hull(u, v), hull(np.linspace(1, 0, 61), np.linspace(0, 1, 25)), two=False)
    with m.on(only=True): m.use('woodz', '#5b422c', .6); [m.tube([(B(a) * sin(b * 1.5) + .004, y0 + D * (1 - cos(b * 1.5)) / (1 - cos(1.5)), (a - .5) * L) for a in np.linspace(.04, .96, 24)], .016, 4, 46, cap=(0, 0)) for b in (.45, .72, .99)]
    m.again(k, [FX]); m.use(*CANVAS); n = 13; t = np.linspace(-1, 1, 9); top = lambda a, q, f=0: (B(a) * q * 1.01, y0 + D + .02 + .3 * (1 - abs(q) ** 1.6) * sin(pi * a) ** .5 + f, (a - .5) * L)
    m.sheet(np.array([[top(a, q) for q in t] for a in np.linspace(.985, .015, n)]), np.array([[top(a, q, .018 * (fbm(np.array([[q * 2., a * 9., 0.]]), 3, 3, 5)[0] - .5) + .012 * abs(sin(a * 38))) for q in np.linspace(-1, 1, 49)] for a in np.linspace(.985, .015, 121)]), two=False)
    m.use('woody', '#5b422c', .7); k = m.mark(); m.box(1.5, .42, .16, y=.21, z=1.3, b=.01, cap=(0, 1)); m.again(k, [T(0, 0, -2.6)])
    m.use(*RAILP); k = m.mark(); m.tube([(-1.2, 0, 1.75), (-1.2, 2.1, 1.75), (-1.05, 2.72, 1.75), (-.5, 2.98, 1.75), (.02, 2.86, 1.75)], .058, 6, 10, cap=(0, 1), scale=lambda t: 1.1 - .35 * t); m.box(.26, .03, .26, x=-1.2, y=.015, z=1.75, b=.01, cap=(0, 1))
    m.use('rope', '#a3875a', .9); m.tube([(.02, 2.84, 1.75), (.02, 1.32, 1.75)], .013, 4, 1, cap=(0, 0)); m.again(k, [T(0, 0, -3.5)])
    icicles(m, [(-.6, 2.93, 1.75, 1), (-.88, 2.84, 1.75, .6), (-.3, 2.93, 1.75, .75), (-.55, 2.93, -1.75, .9), (-.8, 2.87, -1.75, .5)]); return m

def khatch():
    """짐칸 덮개: 쇠 테두리, 처진 덮개 천, 누름대와 쐐기"""
    m = mk('khatch', 76, .04); m.use(*HULL); m.box(3.0, .46, 2.2, y=.23, b=.02, cap=(0, 0), rep=2)
    with m.on(only=True): rivets(m, [(x, y, 1.1) for x in np.arange(-1.38, 1.39, .23) for y in (.07, .40)], .014); [m.box(.05, .4, .03, x=x, y=.22, z=1.1, b=.008) for x in (-.75, 0, .75)]
    top = lambda x, z, f=0: (x, .5 + .07 * (1 - (x / 1.56) ** 2) * (1 - (z / 1.16) ** 2) - .05 * np.exp(-((x - .4) ** 2 + (z + .2) ** 2) / .3) + f, z); m.use(*CANVAS)
    m.sheet(np.array([[top(x, z) for x in np.linspace(-1.56, 1.56, 9)] for z in np.linspace(1.16, -1.16, 7)]), np.array([[top(x, z, .03 * (fbm(np.array([[x * 1., 0., z * 1.]]), 2.2, 3, 9)[0] - .5)) for x in np.linspace(-1.56, 1.56, 110)] for z in np.linspace(1.16, -1.16, 80)]), two=False)
    m.box(3.12, .1, 2.32, y=.455, b=.02, cap=(0, 0), rep=2); m.use('woodx', '#5b422c', .7); k = m.mark(); m.box(3.16, .03, .07, y=.45, z=1.175, b=.006)
    with m.on(only=True): m.use(*IRON); [m.box(.05, .06, .03, x=x, y=.43, z=1.2, b=.006, R=RZ(.25)) for x in np.arange(-1.3, 1.31, .52)]
    m.again(k, [RY(pi)]); return m

def kvent():
    """나팔꼴 통풍통"""
    m = mk('kvent', 100, .03); m.use(*HULL); m.lathe([[0, .3], [.05, .3], [.08, .205], [1.25, .2]], 10, cap=(0, 0), b=.006)
    with m.on(only=True): rivets(m, [(sin(a) * .26, .05, cos(a) * .26) for a in np.arange(8) * pi / 4], .012, (0, 1, 0)); m.lathe([[1.1, .206], [1.16, .206]], cap=(0, 0), b=.003)
    m.tube([(0, 1.2, 0), (0, 1.62, 0), (0, 1.9, .13), (0, 2.02, .44)], .2, 10, 9, cap=(0, 0), scale=lambda t: 1 + 1.2 * t ** 2.2); m.use('plain', '#050505', .95); m.lathe([[0, .345], [.004, .001]], 10, y=1.97, z=.31, R=RX(1.19), cap=(0, 0)); return m

def kring():
    """구명환: 흰 바탕에 붉은 띠 넷. 원점은 고리 가운데, +z 를 본다"""
    m = mk('kring', 150, .02); R_, r = .3, .056; m.use('paint', '#c9c5b6', .5); m.lathe([[sin(a) * r, R_ + cos(a) * r] for a in np.linspace(-pi / 2, 3 * pi / 2, 9)], 16, R=A, cap=(0, 0), b=.001)
    with m.on(only=True): m.use('paint', '#8f2a20', .5); [m.tube([(sin(f + d) * R_, cos(f + d) * R_, 0) for d in (-.17, 0, .17)], r + .003, 10, 4, cap=(0, 0)) for f in (pi / 4, 3 * pi / 4, 5 * pi / 4, 7 * pi / 4)]
    return m

def kname():
    """배 이름판"""
    m = mk('kname', 210, .02); m.use('paint', '#1b2736', .5); m.plate(rr(1.62, .4, .03), .036, z=.018, b=.006, cap=(0, 1))
    with m.on(only=True):
        m.use(*BRASS); [m.box(1.54, .012, .006, y=y, z=.037, b=.003) for y in (-.165, .165)]; [m.box(.012, .33, .006, x=x, z=.037, b=.003) for x in (-.765, .765)]; rivets(m, [(x, y, .036) for x, y in four(.735, .135)], .009)
        m.use('ink', '#ddd8c9', .45); m.text('빙하호', .23, T(0, 0, .0362), .004)
    return m

def khouse():
    """조타실(5 x 2.3 x 3m): 불 켜진 창이 줄지은 앞면, 넓은 지붕"""
    m = mk('khouse', 34, .05); m.use('paint', '#69727a', .55); m.box(5, 2.3, 3, y=1.15, b=.03, cap=(0, 0))
    with m.on(only=True):
        for i in range(5):
            x = -1.8 + i * .9; m.use('glow', '#cdb880', .3, .8 if i in (1, 2) else .97); m.box(.66, .62, .02, x=x, y=1.5, z=1.5, b=.01); m.use(*RAILP); m.box(.74, .05, .04, x=x, y=1.84, z=1.5, b=.01); m.box(.74, .05, .04, x=x, y=1.16, z=1.5, b=.01); [m.box(.05, .7, .04, x=x + s * .36, y=1.5, z=1.5, b=.01) for s in (-1, 1)]
        for s in (-1, 1): m.use('glow', '#cdb880', .3, .97); m.box(.02, .62, .7, x=s * 2.5, y=1.5, z=.7, b=.01); m.use(*DOOR); m.box(.03, 1.9, .8, x=s * 2.5, y=.98, z=-.6, b=.02)
        m.use('paint', '#69727a', .55); rivets(m, [(x, y, 1.5) for x in (-2.42, 2.42) for y in np.arange(.15, 2.2, .3)], .03)
    m.use(*SOOTY); m.box(5.5, .09, 3.5, y=2.345, b=.02, cham=True, cap=(2, 1)); return m

def kbitt():
    """밧줄 매는 쌍기둥"""
    m = mk('kbitt', 130, .03); m.use('cast', '#2b2e33', .5); m.box(1.1, .06, .42, y=.03, b=.02, cham=True, cap=(0, 1)); rivets(m, [(x, .06, z) for x in (-.48, 0, .48) for z in (-.16, .16)], .016, (0, 1, 0))
    k = m.mark(); m.lathe([[.06, .13], [.1, .105], [.44, .1], [.47, .15], [.53, .15], [.56, .1]], 10, x=.3, cap=(0, 1), b=.01); m.again(k, [FX])
    m.use('rope', '#8d7650', .92); rope(m, [(.3 + cos(a) * .125, .16 + i * .012, sin(a) * .125) for i, a in enumerate(np.linspace(0, 6 * pi, 25))], .022, 40, 5); return m

def kcap():
    """닻줄 감개: 허리가 잘록한 북, 위판의 지렛대 구멍, 감긴 사슬"""
    m = mk('kcap', 110, .03); m.use('cast', '#2b2e33', .5); m.lathe([[0, .46], [.07, .46], [.1, .33], [.16, .3], [.5, .22], [.78, .3], [.84, .36], [.92, .36], [.96, .24]], 12, cap=(0, 1), b=.008)
    with m.on(only=True):
        rivets(m, [(sin(a) * .4, .07, cos(a) * .4) for a in np.arange(8) * pi / 4], .018, (0, 1, 0)); [m.box(.03, .5, .03, x=sin(a) * .262, y=.47, z=cos(a) * .262, b=.008, R=RY(a)) for a in np.arange(6) * pi / 3]
        m.use('plain', '#060606', .9); [m.box(.07, .05, .02, x=sin(a) * .355, y=.88, z=cos(a) * .355, b=.006, R=RY(a)) for a in np.arange(6) * pi / 3 + .5]
        m.use(*IRON); [m.tube([(sin(a) * (.245 + .02 * (i % 2)), y, cos(a) * (.245 + .02 * (i % 2))) for a in np.linspace(0, 2 * pi, 17)], .017, 6, 32, cap=(0, 0)) for i, y in enumerate((.36, .4, .44, .5, .54))]
    return m

ALL = {f.__name__: f for f in (kdeck, krail, kcell, kwall, num('412'), num('413'), num('414'), kbulb, kchair, kbox, klever, khead, ktower, kfunnel, kboat, khatch, kvent, kring, kname, khouse, kbitt, kcap)}
