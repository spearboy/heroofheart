"""건물에 붙는 구조물. 벽에 붙는 것은 z=0 이 벽이고 +z 가 바깥, 옥상 것은 y=0 이 지붕이다. 자리와 크기는 src/cityDetail.js 에 맞춘다"""
import bpy
from forge import *
from street import IRON, SOOT, STEEL, BRASS, WOOD, WOOD2, WHITE, INKY, GLOW, Q4, four
STONE, CREAM, CONC, ZINC, IRP = ('stone', '#7a7269', .82), ('stone', '#8a8073', .74), ('stone', '#6c6764', .88), ('zinc', '#878b92', .42, .75), ('paint', '#2b2d35', .48)

def pilaster(m, x, w, y0, y1, z, d):
    """받침, 홈 파인 몸, 계단꼴 머리의 아르데코 벽기둥"""
    m.box(w + .06, .42, d + .07, x=x, y=y0 + .21, z=z, b=.02, cham=True, cap=(0, 1)); m.box(w, y1 - y0 - .55, d, x=x, y=(y0 + y1) / 2 + .14, z=z, b=.012, cap=(0, 0))
    with m.on(only=True): [m.box(.022, y1 - y0 - .85, .02, x=x + i * w * .23, y=(y0 + y1) / 2 + .08, z=z + d / 2, b=.008) for i in (-1, 0, 1)]
    m.box(w + .08, .13, d + .09, x=x, y=y1 - .065, z=z, b=.02, cham=True)
    with m.on(only=True): m.box(w + .03, .05, d + .05, x=x, y=y1 - .16, z=z, b=.01)

def shopfront():
    m = Model('shopfront', 100, wall=1, thick=.034); k = m.mark(); m.use(*CREAM); pilaster(m, 1.92, .21, 0, 3.42, .13, .30); m.use('paint', '#262530', .42); m.box(1.3, .5, .18, x=1.2, y=.25, z=.09, b=.01, cap=(0, 0))
    with m.on(only=True):
        m.box(1.1, .36, .03, x=1.2, y=.26, z=.182, b=.012); m.box(1.0, .27, .034, x=1.2, y=.26, z=.184, b=.004)
        for i in range(-3, 4): m.box(.012, .22 - abs(i) * .012, .03, x=1.2 + i * .045, y=.25, z=.196, b=.005)
    m.use(*CREAM); m.box(1.34, .055, .25, x=1.2, y=.527, z=.12, b=.014, cham=True); m.use(*IRP); m.box(.06, 2.05, .10, x=1.79, y=1.6, z=.12, b=.008, cap=(0, 0)); m.box(.06, 2.60, .12, x=.56, y=1.33, z=.13, b=.008, cap=(0, 0)); m.box(1.17, .05, .09, x=1.18, y=.58, z=.12, b=.008, cap=(0, 1)); m.box(.05, 2.1, .05, x=.5, y=1.08, z=.115, b=.006, cap=(0, 0)); m.box(.036, 2.1, .05, x=.026, y=1.08, z=.115, b=.006, cap=(0, 0))
    m.box(.44, .30, .05, x=.262, y=.17, z=.115, b=.006, cap=(0, 1))
    with m.on(only=True): m.use(*BRASS); m.box(.38, .20, .008, x=.262, y=.15, z=.142, b=.003); [m.dome(.262 + x, .15 + y, .146, .006, k=12) for x, y in four(.17, .08)]; m.use(*IRP)
    with m.on(nofar=True): j = m.mark(); m.box(.026, .42, .05, x=.86, y=2.38, z=.12, b=.005, cap=(0, 0)); m.again(j, [T(.31), T(.62)]); m.box(.44, .035, .05, x=.262, y=1.55, z=.115, b=.005, cap=(0, 1)); m.use(*BRASS); m.tube([(.075, .84, .14), (.075, .86, .19), (.075, 1.44, .19), (.075, 1.46, .14)], .013, 5, 5, smooth=False, cap=(0, 0))
    m.again(k, [FX]); m.use(*IRP); k = m.mark(); m.box(3.55, .055, .10, y=2.16, z=.12, b=.008, cap=(0, 0)); m.again(k, [T(0, .44)]); m.use(*CREAM); m.box(4.10, .16, .35, y=2.72, z=.135, b=.02, cham=True)
    with m.on(only=True): [m.box(.055, .07, .05, x=-1.68 + i * .14, y=2.715, z=.303, b=.012) for i in range(25)]
    m.box(4.02, .10, .42, y=3.47, z=.16, b=.02, cham=True); m.box(3.66, .62, .10, y=3.11, z=.05, b=.01, cap=(0, 0)); return m

def signframe():
    m = Model('signframe', 105, wall=0, thick=.03); m.use(*BRASS); k = m.mark(); m.box(3.36, .045, .15, y=3.408, z=.265, b=.012, cham=True); m.again(k, [T(0, 6.24) @ S(1, -1, 1)]); k = m.mark(); m.box(.05, .531, .15, x=1.655, y=3.12, z=.265, b=.012, cap=(0, 0))
    with m.on(only=True): [m.box(.06, .02, .154, x=1.655, y=3.12 + i * .06, z=.265, b=.005) for i in range(-3, 4)]
    m.again(k, [FX]); m.use(*IRON); k = m.mark(); m.tube([(0, 3.44, .25), (0, 3.62, .30), (0, 3.74, .46), (0, 3.73, .64), (0, 3.66, .72)], .014, 5, 8, cap=(0, 0)); m.lathe([[.09, .022], [.06, .035], [.02, .075], [-.05, .10]][::-1], 10, y=3.60, z=.735, R=RX(-.35), cap=(0, 0), b=.004, fn=5); m.use('paint', '#cfc8b8', .4)
    with m.on(nofar=True): m.lathe([[.05, .02], [-.045, .096]], 10, y=3.60, z=.735, R=RX(-.35), cap=(0, 0))
    m.use(*GLOW); m.lathe([[-.045, .01], [-.03, .045], [.02, .05]], 7, y=3.60, z=.735, R=RX(-.35), cap=(0, 0), fn=4); m.again(k, [T(-1.05), T(1.05)]); return m

def awning():
    m = Model('awning', 85, wall=1, thick=.03); a = np.linspace(0, 1.06, 7); arc = np.stack([.12 + sin(a) * 1.25, 1.58 + cos(a) * 1.25], -1)[::-1]; X = np.linspace(-1.85, 1.85, 9); W = ('cloth', '#a59b89', .82); D = ('cloth', '#a59b89', .82, 1)                      # D 는 게임에서 가게마다 다른 색을 입힌다
    def cloth(xs, up, sag): return np.array([[(x, y + up * cos(i / 6 * 1.06) - sag * (1 - (2 * ((x + 1.85) / .4625 % 1) - 1) ** 2) * sin(i / 6 * pi), z + up * sin(i / 6 * 1.06)) for x in xs] for i, (z, y) in enumerate(arc)])
    m.use(*W); m.sheet(cloth(X, 0, 0), cloth(np.linspace(-1.85, 1.85, 65), 0, .012), two=False, far=(3, 8))
    with m.on(only=True): m.use(*D); [m.sheet(cloth(np.linspace(X[i] + .002, X[i + 1] - .002, 9), .003, .012)) for i in range(0, 8, 2)]
    m.use(*W); m.sheet(cloth(X[::8], -.012, 0)[:, ::-1], two=False, far=(3, 1)); w = 3.7 / 8; y, z = arc[0][1], arc[0][0]; sc = [(-1.85, 0)] + [(-1.85 + (i + t) * w, -.25 + .075 * abs(2 * t - 1) ** 2.4) for i in range(8) for t in (.02, .25, .5, .75, .98)] + [(1.85, 0)]; m.use(*W); m.plate(sc, .014, y=y + .004, z=z, b=.002, far=False)
    with m.on(only=True): m.use(*D); [m.plate([(-1.85 + i * w, -.002)] + [(-1.85 + (i + t) * w, -.249 + .075 * abs(2 * t - 1) ** 2.4) for t in (.02, .25, .5, .75, .98)] + [(-1.85 + (i + 1) * w, -.002)], .018, y=y + .004, z=z, b=.001) for i in range(0, 8, 2)]
    lo = m.low[-1]['i']; m.use(*W); fp = [(-1.85, -.21), (1.85, -.21), (1.85, 0), (-1.85, 0)]; F = np.array([[0, 1, 2], [0, 2, 3], [2, 1, 0], [3, 2, 0]]); V = np.array([(px, y + .004 + py, z) for px, py in fp]); UV = [1.85, 0] - np.array(fp);                                    # 판의 그림은 가장 긴 변(윗변)을 따라 거꾸로 눕는다
    m._add(m.far, V, F, UV[F], np.full(4, lo[-1]), np.zeros(4, bool))
    k = m.mark(); m.plate([(-.12, y), *[(-q, b) for q, b in arc]], .012, x=1.85, R=RY(pi / 2), b=.002, cap=(2, 1)); m.again(k, [FX]); m.use(*IRON); k = m.mark(); m.bar([(1.80, 1.95, .02), (1.80, y - .01, z - .03)], .026, .026, 1); m.again(k, [FX])
    with m.on(nofar=True): m.tube([(-1.85, y - .005, z - .02), (1.85, y - .005, z - .02)], .016, 5, 1, cap=(0, 0)); m.box(3.74, .05, .07, y=2.845, z=.09, b=.01)
    return m

def stoop():
    m = Model('stoop', 80, wall=1, thick=.036); m.use(*STONE)
    for i in range(4): m.box(1.9, .2, 1.75 - i * .42, y=.1 + i * .2, z=(1.75 - i * .42) / 2, b=.022, cham=True, cap=(0, 1))
    k = m.mark(); m.box(.24, .95, .32, x=.98, y=.475, z=1.6, b=.02, cham=True, cap=(0, 0)); m.box(.30, .09, .38, x=.98, y=.99, z=1.6, b=.02, cham=True)
    with m.on(only=True): m.box(.14, .6, .34, x=.98, y=.5, z=1.6, b=.02)
    m.lathe([[1.03, .05], [1.06, .09], [1.16, .125], [1.27, .09], [1.31, .03], [1.38, .001]], 8, x=.98, z=1.6, cap=(0, 0), far=[1, 2, 5], fn=4); m.use(*IRP); m.bar([(.98, 1.10, 1.52), (.98, 1.72, .12)], .055, .035, 1)
    with m.on(nofar=True):
        m.tube([(.98, .72, 1.5), (.98, 1.30, .1)], .012, 4, 1, cap=(0, 0)); j = m.mark(); m.box(.022, .62, .022, x=.98, y=.95, z=1.36, b=.004, cap=(0, 0)); m.again(j, [T(0, .124 * i / 2 * .75, -.21 * i) for i in range(1, 6)])
        j = m.mark(); m.tube([(.98, .90, 1.27), (.98, 1.05, 1.31), (.98, 1.14, 1.25), (.98, 1.08, 1.19), (.98, 1.03, 1.24)], .008, 4, 6, cap=(0, 0)); m.again(j, [T(0, .186, -.42), T(0, .372, -.84)])
    m.again(k, [FX]); m.use('woody', '#33231b', .5); m.box(1.05, 2.15, .08, y=1.88, z=.08, b=.008, cap=(0, 0))
    with m.on(only=True):
        for x in (-.24, .24): [(m.box(.38, h, .03, x=x, y=y, z=.122, b=.012), m.box(.28, h - .10, .036, x=x, y=y, z=.126, b=.016)) for y, h in ((1.35, .72), (2.36, 1.02))]
        m.use(*BRASS); m.lathe([[0, .05], [.008, .05], [.012, .02], [.03, .034], [.048, .02], [.05, 0]], x=.42, y=1.85, z=.12, R=RX(pi / 2)); m.box(.16, .035, .01, y=1.62, z=.142, b=.004); m.lathe([[0, .045], [.012, .04], [.016, 0]], y=2.40, z=.142, R=RX(pi / 2))
    m.use(*GLOW); m.box(1.05, .42, .05, y=3.2, z=.07, b=.004, cap=(0, 0))
    with m.on(only=True): m.use(*IRP); [m.box(.016, .5, .02, x=sin(a_) * .24, y=2.99 + cos(a_) * .24, z=.10, R=RZ(-a_), b=.004) for a_ in np.linspace(-1.2, 1.2, 7)]; m.lathe([[0, .10], [.02, .09], [.022, 0]], y=2.99, z=.09, R=RX(pi / 2)); m.box(1.05, .04, .03, y=3.40, z=.09, b=.006); m.box(1.05, .04, .03, y=3.0, z=.09, b=.006)
    m.use(*CREAM); k = m.mark(); pilaster(m, .64, .22, .8, 3.62, .10, .18); m.again(k, [FX]); m.box(1.5, .14, .30, y=3.53, z=.12, b=.02, cham=True); m.box(1.78, .15, .44, y=3.70, z=.18, b=.025, cham=True); m.plate([(-.80, 0), (.80, 0), (.80, .06), (.42, .16), (.18, .30), (0, .34), (-.18, .30), (-.42, .16), (-.80, .06)], .28, y=3.77, z=.14, b=.02)
    with m.on(only=True): [m.box(.03, .22 - abs(i) * .03, .05, x=i * .07, y=3.90 - abs(i) * .012, z=.27, b=.012) for i in range(-3, 4)]
    return m

def gargoyle():
    """뼈대 도형들을 한 덩어리로 녹여(복셀) 매끈하게 만든 뒤 면을 줄여 가까운 모델과 먼 모델을 얻는다"""
    t = Model('t'); t.use('stone', '#4a4744', .86); both = lambda f: [f(s) for s in (-1, 1)]; E = lambda x, y, z, a, b, c, R=np.eye(4): t.on(M=T(x, y, z) @ R @ S(a, b, c)); ball = [[sin(q), max(cos(q), 1e-3)] for q in np.linspace(-pi / 2, pi / 2, 13)]
    def egg(*a):
        with E(*a): t.lathe(ball, 8, hn=28, b=0, cap=(0, 0))
    limb = lambda P, r, s=None: t.tube(P, r, 6, 10, scale=s)
    egg(0, .74, -.18, .34, .36, .44, RX(-.5)); egg(0, 1.0, .10, .33, .30, .30); egg(0, .60, -.36, .32, .28, .30); limb([(0, 1.08, .10), (0, 1.22, .30), (0, 1.24, .46)], .20, lambda q: 1.1 - .3 * q)
    egg(0, 1.32, .52, .19, .19, .23); egg(0, 1.23, .72, .115, .085, .16); egg(0, 1.135, .68, .10, .05, .14, RX(.18)); egg(0, 1.42, .66, .13, .045, .06); egg(0, 1.27, .87, .05, .035, .03)
    both(lambda s: (limb([(s * .11, 1.44, .46), (s * .22, 1.62, .36), (s * .26, 1.80, .42), (s * .22, 1.90, .52)], .06, lambda q: 1.15 - q), egg(s * .24, 1.33, .42, .13, .04, .08, RZ(s * .5)), egg(s * .085, 1.40, .70, .045, .03, .03), limb([(s * .05, 1.17, .82), (s * .055, 1.10, .84)], .018, lambda q: 1.2 - q)))
    both(lambda s: (egg(s * .30, 1.05, .10, .16, .19, .18), limb([(s * .33, 1.05, .12), (s * .40, .74, .26), (s * .27, .42, .50)], .095, lambda q: 1.1 - .4 * q), egg(s * .27, .40, .58, .10, .05, .13), [limb([(s * .27 + k * .055, .42, .64), (s * .27 + k * .07, .43, .73), (s * .27 + k * .072, .36, .78)], .026, lambda q: 1.15 - .7 * q) for k in (-1, 0, 1)]))
    both(lambda s: (egg(s * .36, .62, -.12, .17, .27, .33, RX(.5)), egg(s * .37, .44, .10, .13, .10, .20), egg(s * .38, .40, .26, .11, .055, .14), [limb([(s * .38 + k * .06, .42, .34), (s * .38 + k * .075, .42, .42), (s * .38 + k * .075, .36, .46)], .026, lambda q: 1.1 - .6 * q) for k in (-1, 0, 1)]))
    def wing(s):
        j, tips = (s * .17, 1.12, -.12), [(s * .60, 1.86, -.42), (s * 1.05, 1.62, -.78), (s * 1.0, 1.05, -.86), (s * .74, .66, -.76), (s * .30, .55, -.56)]; limb([j, (s * .34, 1.55, -.22), tips[0]], .06, lambda q: 1.15 - .55 * q)
        for p in tips[1:]: limb([tips[0], tuple((np.array(tips[0]) + p) / 2 + [s * .06, .03, -.05]), p], .032, lambda q: 1.1 - .7 * q)
        for a, b in zip(tips[1:], tips[2:]):
            for u in np.linspace(0, 1, 9): e = (1 - u) * np.array(a) + u * np.array(b); e += (np.array(tips[0]) - e) * .22 * sin(u * pi); limb([tips[0], e], .024)
        for u in np.linspace(0, 1, 7): limb([(1 - u) * np.array(tips[0]) + u * np.array(j), np.array(tips[-1]) * (1 - u * .4) + np.array(j) * u * .4], .022)
    both(wing); limb([(0, .55, -.55), (.18, .44, -.72), (.42, .42, -.62), (.52, .42, -.36)], .07, lambda q: 1.15 - .8 * q); [egg(0, 1.12 - i * .10, -.12 - i * .085, .03, .07, .06, RX(-.6)) for i in range(5)]
    bpy.ops.wm.read_factory_settings(use_empty=True); V = np.concatenate([h['V'] for h in t.hi]); o_ = np.cumsum([0] + [len(h['V']) for h in t.hi]); F = np.concatenate([h['F'] + a for h, a in zip(t.hi, o_)]); me = bpy.data.meshes.new('g'); me.from_pydata(V.tolist(), [], F.tolist()); ob = bpy.data.objects.new('g', me); bpy.context.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    def mod(ty, **k):
        q = ob.modifiers.new('m', ty); [setattr(q, a, v) for a, v in k.items()]; bpy.ops.object.modifier_apply(modifier=q.name)
    def take():
        ob.data.calc_loop_triangles(); n = len(ob.data.loop_triangles); v = np.empty(len(ob.data.vertices) * 3, np.float32); ob.data.vertices.foreach_get('co', v); f = np.empty(n * 3, np.int32); ob.data.loop_triangles.foreach_get('vertices', f); l = np.empty(n * 3, np.int32); ob.data.loop_triangles.foreach_get('loops', l); u = None
        if ob.data.uv_layers: u = np.empty(len(ob.data.loops) * 2, np.float32); ob.data.uv_layers.active.data.foreach_get('uv', u); u = u.reshape(-1, 2)[l].reshape(-1, 3, 2)
        return v.reshape(-1, 3).astype(float), f.reshape(-1, 3), u
    mod('REMESH', mode='VOXEL', voxel_size=.021); mod('SMOOTH', factor=.5, iterations=5); v, f, _ = take(); n = np.zeros_like(v); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); [np.add.at(n, f[:, i], fn) for i in range(3)]; rib = ss(.3, .7, .5 + .5 * sin(v[:, 1] * 62)) * ss(.30, .2, abs(v[:, 0])) * ss(.2, .32, v[:, 2]) * ss(1.1, 1.0, v[:, 1])
    hv = v + unit(n) * (.010 * (fbm(v, 9, 3, 21) - .5) + .006 * rib)[:, None]; mod('DECIMATE', ratio=2300 / len(f)); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.02); bpy.ops.object.mode_set(mode='OBJECT'); low = take(); mod('DECIMATE', ratio=.195, delimit={'UV'}); far = take()
    m = Model('gargoyle', 125, thick=.05); m.M = S(1.35); m.use('stone', '#4a4744', .86); m.g += 1; w = 3.2; i = m._isl(w, w); m.thr = 80
    for L, (v, q, u) in ((m.low, low), (m.far, far)): m._add(L, v, q, u * w, np.full(len(q), i), np.zeros(len(q), bool))
    m._hi(hv, f); m.thr = 50; m.box(1.1, .35, 1.3, y=.17, z=-.1, b=.04, cham=True, cap=(0, 1), rep=2)
    with m.on(only=True): m.box(1.14, .06, 1.34, y=.29, z=-.1, b=.02); m.box(1.14, .05, 1.34, y=.05, z=-.1, b=.02)
    return m

def balcony():
    m = Model('balcony', 80, floor=0, wall=1); m.use(*CONC); m.box(3, .14, 1.15, z=.57, b=.02, cham=True); m.box(2.86, .08, 1.0, y=-.1, z=.5, b=.02, cap=(1, 0)); k = m.mark(); m.plate([(0, 0), (-.62, 0), (-.60, -.07), (-.42, -.12), (-.30, -.24), (-.12, -.30), (-.08, -.42), (0, -.44)][::-1], .16, x=1.1, y=-.14, R=RY(pi / 2), b=.02); m.again(k, [T(-2.2)])
    m.use(*IRP); m.box(2.9, .05, .075, y=1.03, z=1.08, b=.012, cham=True); m.box(2.84, .028, .03, y=.16, z=1.08, b=.005); m.box(2.84, .02, .025, y=.84, z=1.08, b=.004, cap=(0, 0)); k = m.mark(); m.box(.055, 1.0, .055, x=1.42, y=.55, z=1.08, b=.008, cap=(0, 0)); m.box(.06, .042, 1.08, x=1.42, y=1.03, z=.55, b=.010); m.box(.028, .026, 1.06, x=1.42, y=.16, z=.55, b=.005)
    with m.on(nofar=True): j = m.mark(); m.lathe([[.16, .011], [1.02, .011]], 4, x=1.42, z=.22, cap=(0, 0)); m.again(j, [T(0, 0, .2 * i) for i in (1, 2, 3, 4)])
    m.again(k, [FX]); k = m.mark(); m.lathe([[.16, .011], [1.02, .011]], 4, x=0, z=1.08, cap=(0, 0), fn=3); m.again(k, [T(i * .35) for i in (-3, -2, -1, 1, 2, 3)]); m.again(k, [T(i * .35 + .175) for i in range(-4, 4)], far=False, to=(k[0] + 1, k[1] + 1))
    with m.on(nofar=True): k = m.mark(); m.tube([(.0, .84, 1.08), (.085, .72, 1.08), (.0875, .55, 1.08), (.05, .46, 1.08), (.02, .52, 1.08), (.05, .57, 1.08)], .007, 4, 8, cap=(0, 0)); e = m.mark(); m.again(k, [T(i * .35) for i in (-3, -2, -1, 1, 2, 3)], to=e); m.again(k, [T(i * .35) @ FX for i in range(-3, 4)], to=e)
    m.use('stone', '#6d4334', .75); m.box(.7, .18, .18, x=-.85, y=.80, z=1.21, b=.012, cham=True); r = np.random.default_rng(5); L = [m.mark()]
    for c in ('#3c5a35', '#6b2f34'): m.use('leaf', c, .8); m.lathe([[-.09, .02], [-.05, .10], [.03, .12], [.09, .05], [.10, .001]], 7, x=-1.1, y=.95, z=1.21, cap=(0, 0), fn=4, far=[0, 2, 4], hn=14, mod=lambda t, y: 1 + .28 * sin(t * 5 + y * 40)); L.append(m.mark())
    for i in range(1, 5): j = i % 2; m.again(L[j], [T(i * .125, r.uniform(-.02, .03), r.uniform(-.02, .03)) @ T(-1.1, .95, 1.21) @ RY(i * 1.3) @ T(1.1, -.95, -1.21)], to=L[j + 1], far=i % 2 == 0)
    with m.on(nofar=True): m.use(*IRON); m.lathe([[.68, .25], [.69, .262], [.71, .262], [.712, 0]], 12, x=.85, z=.52, cap=(0, 0)); m.lathe([[.07, .15], [.09, .14], [.12, .022], [.68, .018]], 7, x=.85, z=.52, cap=(0, 0))
    return m

def ac():
    m = Model('ac', 190, floor=0, wall=1); W = ('paint', '#a9a69c', .5); m.use(*W); m.box(.82, .56, .32, z=.23, b=.018, cham=True)
    with m.on(only=True):
        c = T(-.13, 0, .39) @ RX(pi / 2)
        with m.at(c): m.use(*SOOT); m.lathe([[0, .238], [.008, .238], [.010, .225], [.002, .224], [.0015, 0]], cap=(0, 0), b=.001); m.use('steel', '#5e636b', .45, .8); [m.plate([(.03, -.03), (.20, -.07), (.205, .06), (.03, .02)], .004, y=.004, R=RX(-pi / 2) @ RZ(i * pi / 2)) for i in range(4)]; m.use(*W); [m.lathe([[.012, r - .004], [.016, r], [.012, r + .004]], cap=(0, 0), b=.001) for r in (.05, .09, .13, .17, .21)]; m.lathe([[.012, .035], [.02, .03], [.022, 0]], cap=(0, 0))
        m.use(*W); [m.box(.45, .010, .008, x=-.13, z=.405, R=RZ(i * pi / 4 + .4), b=.003) for i in range(4)]; m.use(*SOOT); m.box(.19, .40, .006, x=.27, y=-.02, z=.391, b=.002); m.use(*W); [m.box(.18, .024, .016, x=.27, y=-.19 + i * .042, z=.392, R=RX(-.5), b=.003) for i in range(9)]
        m.use(*STEEL); m.box(.10, .03, .006, x=.27, y=.22, z=.392, b=.001); [m.dome(x, y, .39, .008) for x, y in four(.385, .255)]
        for s in (-1, 1): m.use(*SOOT); [m.box(.008, .02, .20, x=s * .411, y=-.12 + i * .045, z=.23, b=.003) for i in range(7)]
    m.use(*IRP); k = m.mark(); m.box(.035, .035, .44, x=.3, y=-.3, z=.22, b=.005); m.bar([(.3, -.56, .01), (.3, -.31, .40)], .03, .012, 1); m.again(k, [T(-.6)]); m.use('plain', '#a39c8c', .6)
    with m.on(nofar=True): m.tube([(.35, -.18, .10), (.44, -.26, .10), (.43, -.45, .06), (.36, -.62, .05), (.36, -.86, .04)], .022, 6, 9, cap=(0, 0)); m.use('plain', '#1f2024', .6); m.tube([(.31, -.27, .10), (.33, -.42, .06), (.30, -.6, .04), (.30, -.80, .03)], .012, 5, 6, cap=(0, 0))
    return m

def tank():
    m = Model('tank', 62, thick=.05); m.use(*IRON); k = m.mark(); m.box(.14, 1.7, .14, x=.85, y=.85, z=.85, b=.012, cap=(0, 0)); m.box(.30, .05, .30, x=.85, y=.025, z=.85, b=.01, cap=(0, 1)); m.again(k, Q4); k = m.mark(); m.bar([(-.85, .15, .87), (.85, 1.55, .87)], .05, .04, 1, side=(0, 0, 1)); m.bar([(.85, .15, .89), (-.85, 1.55, .89)], .05, .04, 1, side=(0, 0, 1)); m.box(1.9, .12, .12, y=1.62, z=.85, b=.01, cap=(0, 0)); m.again(k, Q4)
    m.use('woody', '#74543d', .82); m.lathe([[1.68, .02], [1.69, 1.16]], 14, cap=(0, 0), fn=8); m.lathe([[1.68, 1.17], [1.69, 1.245], [3.62, 1.225]], 24, cap=(0, 0), rep=2, fn=12, far=[1, 2], hi=[[1.68, 1.17], [1.69, 1.245], [2.3, 1.255], [3.62, 1.225]], hn=96, mod=lambda t, y: 1 - .028 * ss(.93, 1., abs(cos(t * 14))))
    m.use('zinc', '#565a61', .5, .6)
    for i, y in enumerate((1.86, 2.22, 2.66, 3.14, 3.50)):
        if i == 0: k = m.mark(); m.lathe([[y - .03, 1.258], [y + .03, 1.258]], 24, cap=(0, 0), rep=4, far=False, hi=[[y - .03, 1.25], [y - .028, 1.262], [y + .028, 1.262], [y + .03, 1.25]]); m.dome(0, y, 1.262, .03)
        else: m.again(k, [T(0, y - 1.86)], to=(k[0] + 1, None))
    m.use('zinc', '#4b4640', .62, .3); m.lathe([[3.55, 1.24], [3.56, 1.40], [3.60, 1.40], [4.24, .14], [4.32, .12], [4.36, .02]], 16, cap=(0, 0), far=[1, 2, 5], fn=8, b=.01, mod=lambda t, y: 1 + (.020 * ss(.94, 1., abs(cos(t * 8))) if 3.6 < y < 4.3 else 0))
    m.use(*IRON); m.lathe([[0, .07], [1.70, .07]], 8, x=.3, z=.3, cap=(0, 0), fn=4)
    with m.on(nofar=True): m.lathe([[.6, .11], [.62, .12], [.70, .12], [.72, .11]], 8, x=.3, z=.3, cap=(1, 1)); k = m.mark(); m.box(.03, 2.6, .045, x=1.40, y=2.45, z=.2, b=.005, cap=(0, 1)); m.again(k, [T(0, 0, -.4)]); k = m.mark(); m.box(.026, .026, .38, x=1.40, y=1.28, b=.005, cap=(0, 0)); m.again(k, [T(0, .26 * i) for i in range(1, 10)])
    return m

def hvac():
    m = Model('hvac', 72, thick=.04); W = ('zinc', '#8d8d8b', .5, .55); m.use(*IRP); m.box(2.05, .11, 1.65, y=.06, b=.01, cap=(0, 1)); m.use(*W); m.box(2, 1.2, 1.6, y=.72, b=.03, cham=True, cap=(0, 1))
    with m.on(only=True):
        m.use(*SOOT); m.box(1.5, .72, .02, x=-.1, y=.72, z=.80, b=.004); m.use(*W); [m.box(1.48, .055, .04, x=-.1, y=.40 + i * .08, z=.806, R=RX(-.55), b=.006) for i in range(9)]; [m.box(.02, 1.18, 1.62, x=x, y=.72, b=.004) for x in (.72,)]; [m.dome(x, y, .801, .012) for x in (.66, .78, .95) for y in (.2, .5, .8, 1.1)]; m.box(.02, 1.0, .72, x=-1.0, y=.72, z=.38, b=.006); m.box(.02, 1.0, .72, x=-1.0, y=.72, z=-.38, b=.006); m.use('ink', '#b98a28', .6); m.box(.14, .10, .006, x=.86, y=.95, z=.802, b=.001)
    k = m.mark(); m.use('zinc', '#5b5e64', .5, .6); m.lathe([[1.30, .44], [1.44, .42], [1.45, .385], [1.36, .38]], 16, x=-.48, cap=(0, 0), fn=8, far=[0, 1]); m.use('plain', '#0c0c0e', .9); m.lathe([[1.375, .385], [1.38, 0]], 12, x=-.48, cap=(0, 0), fn=8, hi=[[1.375, .385], [1.38, 0]])
    with m.on(only=True): m.use('steel', '#565a62', .5, .8); [m.plate([(.05, -.05), (.34, -.12), (.35, .08), (.05, .03)], .01, x=-.48, y=1.39, R=RX(-pi / 2) @ RZ(i * pi * .4)) for i in range(5)]; m.use(*IRP); [m.lathe([[1.40, r - .006], [1.408, r], [1.40, r + .006]], x=-.48, cap=(0, 0), b=.001) for r in (.08, .16, .24, .32)]; [m.box(.76, .012, .016, x=-.48, y=1.405, R=RY(i * pi / 3), b=.003) for i in range(3)]
    m.again(k, [T(.96)]); m.use(*W); m.box(.44, .50, 1.4, x=1.21, y=.5, b=.02, cham=True, cap=(0, 1))
    with m.on(only=True): [m.box(.46, .52, .03, x=1.21, y=.5, z=z, b=.006) for z in (-.45, 0, .45)]
    m.use(*IRON)
    with m.on(nofar=True): k = m.mark(); m.tube([(-.85, .3, .80), (-.85, .3, .92), (-.85, .10, .95), (-.85, .05, 1.1)], .035, 6, 6); m.again(k, [T(.14)])
    return m

def vent():
    m = Model('vent', 130, thick=.05); m.use(*ZINC); m.lathe([[0, .24], [.05, .20], [.08, .165], [.66, .165], [.68, .20], [.74, .27]], 12, cap=(0, 0), b=.01, far=[0, 2, 3, 5], fn=6); m.lathe([[.74, .27], [.83, .292], [.93, .265], [1.02, .15], [1.06, .05], [1.10, .03], [1.12, 0]], 14, cap=(0, 0), b=.02, far=[0, 1, 3, 6], fn=7, mod=lambda t, y: 1 - (.13 * ss(-.2, 1, sin(t * 14 + y * 9)) if .75 < y < 1.0 else 0)); m.use(*IRP); m.box(.52, .03, .52, y=.015, b=.006, cap=(0, 1), rep=2); return m

def mast():
    m = Model('mast', 60, thick=.03); m.use('zinc', '#6f737b', .45, .7); m.box(.34, .04, .34, y=.02, b=.008, cap=(0, 1), rep=2); m.lathe([[.03, .10], [.10, .065], [2.4, .055], [2.42, .075], [2.50, .075], [2.52, .045], [4.8, .04], [4.82, .055], [4.88, .055], [4.9, .03], [7, .024]], 7, cap=(0, 0), far=[0, 1, 5, 10], fn=4)
    for i, (y, n) in enumerate(((3.0, 1), (4.2, 0), (5.6, 0))):
        if i == 0:
            k = m.mark(); m.box(1.7, .035, .035, y=3.0, b=.006); e = m.mark()
            with m.on(nofar=True): j = m.mark(); m.lathe([[-.42, .010], [.42, .010]], 4, x=-.78, y=3.0, cap=(0, 0), R=RX(pi / 2)); m.again(j, [T(.22 * q) for q in range(1, 8)])
        else: m.again(k, [T(0, y) @ RY(.5 * i) @ S(1 - .22 * i, 1, 1 - .22 * i) @ T(0, -3.0)])
    for i in range(3):
        if i == 0: k = m.mark(); m.tube([(.04, 4.8, 0), (1.5, .02, 0)], .009, 3, 1, cap=(0, 0), far=False)
        else: m.again(k, [RY(i * 2.094)], far=False, to=(k[0] + 1, None))
    m.use('paint', '#a9a69c', .5); m.lathe([[0, .02], [.02, .14], [.07, .30], [.17, .50]], 14, x=.30, y=1.6, z=.28, R=RX(pi / 2 - .45), cap=(0, 0), fn=7, far=[0, 3]); m.lathe([[.17, .505], [.065, .31], [.012, .14], [-.01, .02]], 14, x=.30, y=1.6, z=.28, R=RX(pi / 2 - .45), cap=(0, 0), fn=7, far=[0, 3]); m.use(*IRP); m.bar([(.05, 1.55, .04), (.30, 1.6, .28)], .05, .03, 1, side=(0, 1, 0))
    with m.on(nofar=True): m.tube([(.30, 1.42, .33), (.30, 1.62, .78)], .012, 4, 1, cap=(0, 0)); m.lathe([[0, .03], [.08, .045], [.10, .03]], 7, x=.30, y=1.61, z=.74, R=RX(pi / 2 - .45))
    m.use('glow', '#c8382a', .3); m.lathe([[6.98, .03], [7.0, .07], [7.08, .07], [7.13, .03], [7.14, .001]], 7, cap=(0, 0), fn=5, far=[1, 2, 4]); return m

def solar():
    m = Model('solar', 85, thick=.02); R = T(0, .55) @ RX(.42); m.use('zinc', '#878b92', .4, .8)
    with m.at(R):
        m.box(1.9, .05, 1.1, b=.008, cham=True)
        with m.on(only=True): m.use('glass', '#0d1428', .16); [m.box(.294, .006, .245, x=-.775 + i * .31, y=.025, z=-.39 + j * .26, b=.001) for i in range(6) for j in range(4)]
    m.use(*IRP); k = m.mark(); m.box(.045, .74, .045, x=.8, y=.37, z=-.40, b=.005, cap=(0, 0)); m.box(.045, .34, .045, x=.8, y=.17, z=.42, b=.005, cap=(0, 0)); m.box(.05, .04, 1.0, x=.8, y=.03, b=.005); m.again(k, [T(-1.6)]); return m

def skylight():
    m = Model('skylight', 64, thick=.03); m.use(*CONC); m.box(2.5, .36, 1.8, y=.18, b=.02, cham=True, cap=(0, 1), rep=2); m.use(*IRP); m.box(2.36, .07, 1.66, y=.39, b=.012, cham=True, rep=2); m.use(*GLOW); m.plate([(-.80, 0), (.80, 0), (0, .46)], 2.24, y=.42, R=RY(pi / 2), b=.004, cap=(2, 1)); m.use(*IRP); s = np.arctan2(.46, .80); l = np.hypot(.46, .80)
    with m.on(only=True):
        for q in (-1, 1): [m.box(.03, .03, l, x=-1.10 + i * .2, y=.655, z=q * .40, R=RX(q * s), b=.005) for i in range(12)]; m.box(2.24, .026, .03, y=.665, z=q * .40, R=RX(q * s), b=.005); [m.plate([(-.8, 0), (-.74, 0), (0, .43), (.74, 0), (.8, 0), (0, .47)], .02, x=q * 1.125, y=.42, R=RY(pi / 2)), m.box(.03, .44, .03, x=q * 1.125, y=.64, b=.005)]
    m.box(2.30, .05, .09, y=.885, b=.012, cham=True); return m

def escape():
    """비상계단 한 층(4m): 발판, 난간, 다음 층으로 오르는 계단"""
    m = Model('escape', 72, floor=0, wall=1, thick=.024); m.use(*IRP); k = m.mark()
    with m.on(nofar=True): m.box(3.0, .022, .075, z=.14, b=.004); m.again(k, [T(0, 0, .115 * i) for i in range(1, 4)]); k = m.mark(); m.box(1.55, .022, .075, x=.725, z=.14 + .115 * 4, b=.004); m.again(k, [T(0, 0, .115 * i) for i in range(1, 5)])
    n = len(m.low); m.box(3.0, .02, .50, y=-.004, z=.32, b=.004); m.box(1.55, .02, .50, x=.725, y=-.004, z=.83, b=.004); del m.low[n:]                       # 먼 모델에는 통판을 쓴다
    k = m.mark(); m.box(.05, .07, 1.08, x=1.46, y=-.045, z=.56, b=.006); m.bar([(1.46, -.75, .02), (1.46, -.08, .95)], .045, .03, 1, far=False); m.again(k, [T(-2.92)]); m.box(3.0, .06, .05, y=-.045, z=1.08, b=.006); m.box(3.0, .035, .04, y=.98, z=1.08, b=.006); m.box(3.0, .02, .025, y=.50, z=1.08, b=.004, cap=(0, 0), far=False); k = m.mark(); m.box(.04, 1.0, .04, x=1.48, y=.49, z=1.08, b=.006, cap=(0, 0)); m.box(.035, .035, 1.06, x=1.48, y=.98, z=.55, b=.005, cap=(0, 0)); m.box(.02, .02, 1.06, x=1.48, y=.50, z=.55, b=.004, cap=(0, 0), far=False); m.again(k, [T(-2.96)])
    with m.on(nofar=True): k = m.mark(); m.box(.018, .96, .018, x=1.28, y=.48, z=1.08, b=.003, cap=(0, 0)); m.again(k, [T(-.197 * i) for i in range(1, 14)] + [T(.2, 0, -.2 * i) for i in (1, 2, 3, 4)] + [T(-2.76, 0, -.2 * i) for i in (1, 2, 3, 4)])
    k = m.mark(); m.bar([(1.25, .02, .64), (-1.15, 3.98, .64)], .022, .15, 1, side=(0, 0, 1)); m.tube([(1.36, .98, .64), (-1.04, 4.92, .64)], .020, 4, 1, cap=(0, 0))
    with m.on(nofar=True): j = m.mark(); m.box(.02, .92, .02, x=1.05, y=.86, z=.64, b=.003, cap=(0, 0)); m.again(j, [T(-.6 * i, i) for i in (1, 2, 3)])
    m.again(k, [T(0, 0, .40)]); k = m.mark(); m.box(.20, .022, .40, x=1.13, y=.20, z=.84, b=.004); e = m.mark(); p = [T(-.15 * i, .25 * i) for i in range(1, 15)]; m.again(k, p[1::2], to=e); m.again(k, p[::2], far=False, to=e); return m

ALL = {f.__name__: f for f in (shopfront, signframe, awning, stoop, gargoyle, balcony, ac, tank, hvac, vent, mast, solar, skylight, escape)}
