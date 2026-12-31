"""검은 크루저. 치수는 src/ride.js 와 같아야 한다: 축 z .82 / -.76, 바퀴 반지름 .34, 손잡이 (±.34, 1.13, .26), 조향축 (0, .95, .42), 발걸이 (±.25, .31, .3), 엉덩이 (0, .8, -.28)
부품은 셋: 몸체(땅 가운데가 원점), 앞 포크(조향축 원점), 바퀴(축 원점). 먼 모델은 하나로 합친다"""
from shape import *
from cars import lancet, arc
A = np.array

def body(m):
    lo = m.lo
    # 뼈대: 목에서 내려와 엔진을 안고 뒤축으로
    for g in m.both():
        m.tube('black', [(.03, .93, .40), (.12, .62, .44), (.135, .30, .34), (.135, .25, .0), (.135, .28, -.34), (.13, .50, -.46)], .019, n=8, k=14)
        m.tube('black', [(.10, .52, -.42), (.115, .42, -.62), (.12, .34, -.76)], .021, n=8, k=4); m.tube('black', [(.06, .72, -.18), (.12, .66, -.45), (.13, .60, -.62)], .017, n=8, k=6)
        # 뒤 완충기
        m.tube('chrome', [(.15, .60, -.60), (.155, .36, -.74)], .013, n=8, smooth=False); m.tube('steel', [(.151, .575, -.614), (.1545, .40, -.716)], .026, n=10, smooth=False)
        if not lo:
            for i in range(7): t = i / 6; m.lathe('chrome', [(-.006, .026), (0, .033), (.006, .026)], 10, x=.151 + .004 * t, y=.565 - .16 * t, z=-.62 - .094 * t, R=RX(-.53) @ RZ(pi / 2))
        # 발걸이와 페달
        m.tube('iron', [(.13, .30, .24), (.19, .30, .29)], .012, n=6, smooth=False); m.lathe('rubber', [(-.05, 0), (-.05, .017), (.05, .017), (.05, 0)], 8, x=.25, y=.30, z=.30); m.lathe('chrome', [(.05, .02), (.06, .02), (.062, 0)], 8, x=.25, y=.30, z=.30); m.tube('chrome', [(.15, .33, .42), (.2, .36, .46), (.25, .37, .47)], .008, n=6, k=4)
    m.tube('black', [(0, .94, .40), (0, .90, .1), (0, .76, -.2)], .028, n=8, k=6); m.lathe('black', [(-.10, 0), (-.10, .036), (.09, .036), (.09, 0)], 12, axis='y', y=.93, z=.40, R=RX(-.5))
    m.box('black', .15, .20, .20, 0, .58, -.36, b=.02)
    # 물방울 연료통: 길이를 따라 폭과 높이가 바뀌는 고리
    Z = np.linspace(-.13, .44, 6 if lo else 15); L = []
    for z in Z:
        u = (z + .13) / .57; w = .152 * np.sin(np.clip(u * .86 + .17, 0, 1) * pi) ** .62 + .004; top = .885 + .125 * sin(np.clip(u * 1.02 + .02, 0, 1) * pi * .62) - .10 * max(0, u - .72) ** 1.3 * 2.2; bot = .775 + .05 * u; c = (top * .42 + bot * .58); q = .4 + .6 * min(1, u / .3) ** .6; top, bot = c + (top - c) * q, c + (bot - c) * q; t = np.arange(8 if lo else 20) / (8 if lo else 20) * 2 * pi; p = 2.5
        x, y = np.sign(sin(t)) * abs(sin(t)) ** (2 / p) * w, np.sign(cos(t)) * abs(cos(t)) ** (2 / p); L.append(np.stack([x, np.where(y > 0, c + y * (top - c), c + y * (c - bot)), np.full(len(t), z)], -1))
    L = A(L); L[0, :, [0]] *= .55; L[-1, :, [0]] *= .72; n = L.shape[1]; m.add(np.concatenate(L), np.concatenate([quads(len(L), n, True)[0], fill([L[0][:, :2]]), fill([L[-1][:, :2]]) + (len(L) - 1) * n]), 'black', thr=55, keep=True)
    if not lo:                                      # 통 위 계기판, 마개, 옆 무늬
        m.tube('chrome', [(0, .998, .02), (0, 1.013, .12), (0, 1.014, .24), (0, .985, .36)], .02, n=8, k=8, sec=A([(-.5, 0), (-.4, .3), (.4, .3), (.5, 0)]) * [.075, .04], side=(1, 0, 0)); m.lathe('chrome', [(-.02, .05), (.012, .052), (.018, .046), (.012, .042)], 20, axis='y', y=1.012, z=.20, R=RX(.05)); m.lathe('ink', [(.011, .042), (.0125, 0)], 20, axis='y', y=1.012, z=.20, R=RX(.05))
        for i in range(9): a = -2.2 + i * .55; m.box('plate', .003, .002, .010, sin(a) * .033, 1.0265, .20 + cos(a) * .033, b=0, R=RY(a))
        m.box('red', .003, .003, .034, .008, 1.0275, .212, b=0, R=RY(.5)); m.lathe('chrome', [(0, .026), (.014, .028), (.02, .02), (.022, 0)], 12, axis='y', y=1.006, z=.08)
        for g in m.both():
            with m.at(T(.151, .90, .17), RY(pi / 2 - .02), RZ(pi / 2)): m.plate('brass', lancet(.05, .12, 5) - [0, .06], .012, b=.003, hole=(lancet(.034, .092, 5) - [0, .048])); m.plate('brass', [(-.004, -.04), (.004, -.04), (.004, .03), (-.004, .03)], .01, b=0)
    # 안장: 낮은 앞자리와 작은 뒷자리, 금속 징
    def seat(z0, z1, w0, w1, y, h, back=0):
        Z = np.linspace(0, 1, 4 if lo else 9); R = []
        for u in Z: w = (w0 + (w1 - w0) * u ** .8) * (1 - .55 * abs(2 * u - 1) ** 7); yy = y + back * u ** 3 - .022 * sin(u * pi); c = A([(-1, -.45), (-1, .1), (-.86, .72), (-.45, .96), (0, .9), (.45, .96), (.86, .72), (1, .1), (1, -.45)]) * [w, h * (1 - .4 * abs(2 * u - 1) ** 6)]; R.append(np.c_[c[:, 0], yy + c[:, 1], np.full(9, z0 + (z1 - z0) * u)])
        R = A(R); m.add(R.reshape(-1, 3), np.concatenate([quads(len(R), 9, True)[0], fill([R[0][:, :2]]), fill([R[-1][:, :2]]) + (len(R) - 1) * 9]), 'leather', thr=60, keep=True)
        if not lo:
            for g in m.both():
                for i in range(1, len(R) - 1): m.ball('chrome', .006, R[i, 7, 0] + .001, R[i, 7, 1] - .004, R[i, 7, 2], n=6, sq=(.6, 1, 1))
    seat(-.06, -.46, .085, .165, .735, .055, .06); seat(-.45, -.70, .115, .10, .775, .04, .02)
    # 뒤 흙받이와 앞이 뾰족한 꼬리등, 번호판
    def fender(z, r, a0, a1, w, y=.34, n=14):
        t = np.linspace(a0, a1, 5 if lo else n); c = A([(-1, -.055), (-.98, -.012), (-.72, .012), (0, .022), (.72, .012), (.98, -.012), (1, -.055)]); P = A([[(x * w, y + sin(a) * (r + d), z + cos(a) * (r + d)) for x, d in c] for a in t]); m.grid('black', P, thr=60, keep=True); m.grid('under', P * [.97, 1, 1] - [0, .004, 0], flip=True)
        if not lo:
            for g in m.both(): m.tube('chrome', [(c[-1][0] * w, y + sin(a) * (r - .055), z + cos(a) * (r - .055)) for a in t], .005, n=4, smooth=False)
    m.fender = fender; fender(-.76, .385, .72, 3.02, .098); m.plate('chrome', lancet(.075, .145), .10, 0, .615, -1.03, b=.006); m.box('iron', .05, .05, .1, 0, .52, -1.11); m.box('ink', .19, .14, .012, 0, .50, -1.155, R=RX(.12)); m.box('plate', .17, .12, .012, 0, .50, -1.161, b=0, R=RX(.12)); [m.box('ink', .022, .055, .003, x, .50, -1.1685, b=0, R=RX(.12)) for x in (-.05, -.017, .017, .05)] if not lo else None
    for g in m.both(): m.tube('chrome', [(.115, .60, -.55), (.12, .74, -.74), (.10, .98, -.90)], .010, n=6, k=6); m.lathe('amber', [(-.02, .012), (.0, .025), (.014, .018), (.018, 0)], 10, axis='z', x=.15, y=.65, z=-1.0, R=RY(pi)); m.tube('chrome', [(.05, .65, -.99), (.15, .65, -.99)], .008, n=5, smooth=False)
    m.tube('chrome', [(.10, .98, -.90), (.06, 1.05, -.93), (0, 1.12, -.95), (-.06, 1.05, -.93), (-.10, .98, -.90)], .010, n=6, k=10); m.box('leather', .13, .10, .03, 0, .97, -.885, b=.014, R=RX(.22))
    # 두 기통 엔진: 앞뒤로 벌어진 통에 식힘 날개
    m.lathe('iron', [(-.12, 0), (-.12, .12), (-.10, .135), (.10, .135), (.12, .12), (.12, 0)], 18, y=.36, z=.10, keep=True); m.box('steel', .235, .17, .25, 0, .36, -.16, b=.035, seg=2, keep=True); m.box('iron', .16, .12, .52, 0, .27, -.02, b=.02, keep=True)
    for a, z in ((.40, .155), (-.40, .045)):
        with m.at(T(0, .44, z), RX(a)):
            m.lathe('iron', [(0, .062), (.20, .062)], 12, axis='y', keep=True)
            for i in range(2 if lo else 9): m.box('steel' if i % 9 < 8 else 'chrome', .185 - .002 * i, .007 if not lo else .06, .150, 0, .03 + i * (.0195 if not lo else .09), 0, b=.003, keep=True)
            m.box('chrome', .15, .05, .125, 0, .225, 0, b=.018, seg=2, keep=True); [m.lathe('steel', [(0, .009), (.01, .009), (.012, 0)], 6, axis='y', x=x, y=.25, z=q) for x in (-.05, .05) for q in (-.04, .04)] if not lo else None
            if not lo:
                for g in m.both(): m.tube('chrome', [(.05, .02, 0), (.055, .12, 0), (.045, .22, 0)], .008, n=6, k=3)
    # 오른쪽(-x): 공기 거르개. 장미창 살
    with m.at(T(-.125, .60, .10), RY(-pi / 2)):
        m.lathe('chrome', [(-.03, .074), (.022, .078), (.032, .07), (.026, .062)], 24, axis='z', keep=True); m.lathe('black', [(.022, .062), (.022, 0)], 24, axis='z')
        if not lo:
            m.lathe('chrome', [(.02, .02), (.034, .018), (.037, 0)], 12, axis='z')
            for i in range(8):
                with m.at(RZ(i * pi / 4)): m.plate('chrome', lancet(.036, .046, 4) + [0, .016], .010, z=.026, b=.002, hole=lancet(.024, .032, 4) + [0, .021])
    # 왼쪽(+x): 점화 덮개와 벨트
    m.lathe('chrome', [(0, .1), (.02, .098), (.032, .08), (.036, 0)], 24, x=.118, y=.36, z=.10); m.lathe('brass', [(.03, .045), (.042, .04), (.043, 0)], 16, x=.116, y=.36, z=.10); m.box('chrome', .035, .12, .30, .125, .36, -.16, b=.03, seg=2, keep=True)
    m.tube('rubber', [(.105, .43, -.16), (.105, .42, -.76)], .008, n=4, sec=rect_(.03, .012), side=(1, 0, 0), smooth=False); m.tube('rubber', [(.105, .29, -.16), (.105, .26, -.76)], .008, n=4, sec=rect_(.03, .012), side=(1, 0, 0), smooth=False); m.lathe('steel', [(-.008, .092), (.008, .092), (.01, .06), (.01, 0)], 20, x=.105, y=.34, z=-.76)
    # 배기관 두 줄: 오른쪽 아래로 길게. 끝은 비스듬히 자른 나팔
    for (y0, z0), y1, x in (((.60, .30), .30, .185), ((.60, .02), .40, .20)):
        m.tube('chrome', [(-.06, y0, z0), (-.15, y0 - .01, z0 + .03), (-x, y1 + .12, z0 + .02), (-x, y1, z0 - .14), (-x - .005, y1, -.40)], .021, n=10, k=16, keep=True); m.tube('chrome', [(-x - .005, y1, -.36), (-x - .005, y1 + .005, -.44), (-x - .008, y1 + .02, -.80), (-x - .01, y1 + .035, -1.02)], .034, n=12, k=8, scale=lambda t: .62 + .38 * min(1, t * 5) + .12 * max(0, t - .75) * 4, keep=True); m.lathe('seal', [(0, .030), (.001, 0)], 12, axis='z', x=-x - .01, y=y1 + .035, z=-1.024, R=RY(pi)); m.tube('black', [(-x - .008, y1 + .012, -.52), (-.12, y1 + .05, -.50)], .008, n=5, smooth=False)
    m.lathe('steel', [(-.16, 0), (-.16, .016), (.16, .016), (.16, 0)], 8, y=.34, z=-.76)
    if not lo:                                      # 전선과 기름통, 가죽 주머니
        for g in (-1, 1): m.tube('seal', [(.02 * g, .90, .36), (.05 * g, .80, .30), (.06 * g, .70, .16)], .006, n=5, k=6)
        m.lathe('black', [(-.105, 0), (-.10, .066), (-.08, .078), (.08, .078), (.10, .066), (.105, 0)], 18, y=.57, z=-.29); m.lathe('chrome', [(.10, .03), (.112, .028), (.114, 0)], 12, y=.57, z=-.29)
def stand(m): m.tube('iron', [(.14, .27, -.05), (.19, .12, -.18), (.24, .02, -.24)], .011, n=6, k=4); m.box('iron', .05, .01, .07, .245, .008, -.245, b=.003)
def rect_(w, h): return A([[-w, -h], [w, -h], [w, h], [-w, h]]) / 2
def rail(p): return fillet(A(p, float), .05, 4)

def fork(m):
    """조향축이 원점. 앞 축은 (0, -.61, .40)"""
    d = unit(A([0, -.61, .40])); n = A([0, d[2], -d[1]])
    for g in m.both():
        a, b = A([.105, 0, 0]) + d * -.10 + n * .035, A([.105, -.61, .40]); m.tube('chrome', [a, a + (b - a) * .56], .021, n=12, smooth=False, keep=True); m.tube('black', [a + (b - a) * .50, a + (b - a) * 1.03], .029, n=12, smooth=False, keep=True); m.tube('chrome', [a + (b - a) * .49, a + (b - a) * .53], .032, n=12, smooth=False); m.lathe('chrome', [(-.02, 0), (-.018, .02), (.018, .02), (.02, 0)], 10, x=.115, y=-.61, z=.40)
        # 뿔처럼 휜 손잡이와 고무, 레버, 거울
        H = [(0, .11, -.03), (.10, .12, -.035), (.17, .20, -.05), (.23, .205, -.09), (.40, .165, -.19)]; m.tube('chrome', rail(H), .0125, n=10, smooth=False, keep=True); e = unit(A(H[-1]) - A(H[-2])); c = A([.34, .18, -.16]); m.tube('rubber', [c - e * .062, c - e * .02, c + e * .02, c + e * .068], .0185, n=12, smooth=False, keep=True); m.tube('chrome', [c + e * .066, c + e * .082], .021, n=12, smooth=False)
        if not m.lo:
            for i in range(6): q = c + e * (-.05 + i * .02); m.tube('rubber', [q, q + e * .006], .0205, n=12, smooth=False)
            m.tube('iron', [c - e * .075, c - e * .115], .023, n=10, smooth=False); m.tube('chrome', [c - e * .095 + [0, .0, .025], c - e * .06 + [0, .004, .055], c + e * .02 + [0, -.002, .062], c + e * .06 + [0, -.012, .056]], .0065, n=6, k=8); m.tube('chrome', [c - e * .10 + [0, .015, 0], c - e * .08 + [0, .09, .01], c + e * .0 + [0, .155, .03]], .0055, n=6, k=6)
            with m.at(T(*(c + [.012, .175, .035])), RX(-.08)): m.plate('chrome', (lancet(.12, .085, 6) - [0, .035]), .022, b=.007); m.plate('glass', (lancet(.10, .068, 6) - [0, .029]), .004, z=-.0115, b=0)
            m.tube('seal', [c - e * .10, (.16, .10, .02), (.07, -.02, .02), (.06, -.2, .08)], .0045, n=4, k=8); m.lathe('amber', [(-.02, .014), (0, .026), (.014, .018), (.018, 0)], 10, axis='z', x=.165, y=-.045, z=.11); m.tube('chrome', [(.09, -.045, .09), (.165, -.045, .095)], .008, n=5, smooth=False)
    # 위아래 이음쇠와 전조등
    for t, w in ((-.075, .27), (.07, .26)): p = d * t + n * .018; m.box('black', w, .034, .085, *p, b=.012, seg=2, R=RX(-.58), keep=True)
    m.lathe('chrome', [(0, .026), (.014, .024), (.02, 0)], 12, axis='y', y=.075, z=-.02, R=RX(-.58)); m.box('chrome', .05, .05, .035, 0, .1, -.03, b=.01)
    m.lathe('black', [(-.13, 0), (-.125, .035), (-.09, .072), (-.03, .092), (.02, .095)], 20, axis='z', y=-.03, z=.175, keep=True); m.lathe('chrome', [(.01, .097), (.03, .103), (.04, .097), (.034, .086)], 20, axis='z', y=-.03, z=.175, keep=True); m.tube('chrome', [(0, .066, .19), (0, .075, .16), (0, .068, .12)], .012, n=5, k=4)
    for g in m.both(): m.tube('chrome', [(.105, -.05, .055), (.10, -.03, .15)], .012, n=6, smooth=False)
    # 앞 흙받이(포크와 함께 돈다)
    t = np.linspace(.35, 2.75, 5 if m.lo else 13); c = A([(-1, -.05), (-.98, -.012), (-.7, .010), (0, .018), (.7, .010), (.98, -.012), (1, -.05)]); P = A([[(x * .078, -.61 + sin(a) * (.375 + q), .40 + cos(a) * (.375 + q)) for x, q in c] for a in t]); m.grid('black', P, thr=60, keep=True); m.grid('under', P * [.97, 1, 1] - [0, .004, 0], flip=True)
    if not m.lo: m.plate('chrome', lancet(.03, .075, 4), .010, 0, -.61 + .392 * sin(.95), .40 + .392 * cos(.95), R=RX(-.95 + pi / 2 - .5) @ RX(.0), b=.003); m.lathe('disc', [(-.003, .135), (.003, .135), (.003, .06), (-.003, .06), (-.003, .135)], 28, x=.082, y=-.61, z=.40); m.box('iron', .035, .075, .05, .085, -.52, .33, b=.01, R=RX(-.6))
def lamps(L):
    """켜지는 등. 전조등은 포크를, 꼬리등은 몸체를 따라간다"""
    a, b = Model('bike_head', ground=False), Model('bike_tail', ground=False); a.lathe('head', [(.034, .087), (.05, .07), (.06, .04), (.063, 0)], 16, axis='z', y=-.03, z=.175); b.plate('tail', lancet(.055, .118), .02, 0, .626, -1.084, b=.005); L.update({a.name: a, b.name: b})
def wheel(m):
    n = 32; m.mid = A([0., 0, 0]); m.lathe('rubber', [(-.045, .262), (-.066, .275), (-.072, .30), (-.058, .326), (-.03, .3385), (-.026, .331), (-.018, .3315), (-.014, .34), (.014, .34), (.018, .3315), (.026, .331), (.03, .3385), (.058, .326), (.072, .30), (.066, .275), (.045, .262)], n, keep=True)
    m.lathe('chrome', [(-.045, .264), (-.05, .252), (-.032, .246), (-.02, .232), (.02, .232), (.032, .246), (.05, .252), (.045, .264), (-.045, .264)], n, keep=True); m.lathe('chrome', [(-.06, 0), (-.06, .03), (-.045, .046), (-.03, .032), (.03, .032), (.045, .046), (.06, .03), (.06, 0)], 14, keep=True)
    if m.lo: m.lathe('iron', [(0, .235), (.001, .03)], 12); m.lathe('iron', [(0, .235), (-.001, .03)], 12); return
    for i in range(36):
        a = i * pi / 18; g = 1 if i % 2 else -1; q = .42 * (1 if i % 4 < 2 else -1); m.tube('chrome', [(.04 * g, sin(a + q) * .042, cos(a + q) * .042), (.008 * g, sin(a) * .236, cos(a) * .236)], .0032, n=3, smooth=False, cap=False)
    m.lathe('disc', [(-.066, .06), (-.066, .13), (-.060, .13), (-.060, .06)], 24)

def make():
    kw = dict(reach=.22, thin=.02); D = {}
    for n, f in (('bike', body), ('bike_fork', fork), ('bike_wheel', wheel), ('bike_stand', stand)): m = D[n] = Model(n, mid=(0, .5, 0) if f in (body, stand) else (0, -.2, .15), ground=f is body, **kw); f(m)
    lamps(D); m = D['bike_far'] = Model('bike_far', True, mid=(0, .5, 0), **kw); m.least = .3; body(m)
    with m.at(T(0, .95, .42)): fork(m)
    for z in (.82, -.76):
        with m.at(T(0, .34, z)): wheel(m)
        m.mid = A([0, .5, 0.])
    return D
