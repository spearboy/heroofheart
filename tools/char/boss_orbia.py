"""오르비아 '무너지는 별': 중력 실험의 생존자. 별하늘이 된 몸 위에 산산조각 난 흰 세라믹 갑옷과 종 모양 치마가 떠 있다. 성운이 든 얼굴 없는 투구, 몸을 도는 두 고리, 콘크리트 잔해, 손 위의 검은 구체.
가운데 도구: shatter(곡면을 보로노이 조각으로 깨뜨려 띄운다), rubble(콘크리트 덩어리와 철근). 게임이 발을 늘 수평으로 돌려 놓으므로 발끝은 처음부터 아래를 향하게 만든다"""
import numpy as np
import bmesh, bpy
import bosskit as K, skin
from bosskit import axes, bump, frame, lin, loft, loop, ring, rod, rv, taper, turn
from kit import *
from seleine import facets, stars
spec, W, BONES = K.shape('lady', **{'legs/l-upperleg-fat-decr': .3, 'legs/r-upperleg-fat-decr': .3})
SIZE, SKINSIZE, HALF, WEBP, FAR = 1536, 64, ('orm',), 78, .215
ACC = lin(0xb08aff); VIO = lin(0x7a3cff); TAILS = []; HAIR = (.02, .02, .02); IRIS = (.5, .3, .9); EMIT = {'outfit': 2., 'skin': 1}; LOOSE = ('ringA', 'ringB', 'deb', 'reb', 'orb', 'moon', 'rise'); PORTRAIT = (.705, 24, -.10, 17, .4); POSE = dict(spinB=(.2, 0, -.2))
def spin(n): return axes(n)[:, [0, 2, 1]] * [1, -1, 1]                       # 지역 Z축이 n 을 향하는 틀
CA, CB = np.array([0, .10, .01]), np.array([0, .16, 0]); RA, RB = spin([.22, 1, .34]), spin([-.44, 1, .16]); EXTRA = [('spinA', 'pelvis', CA, RA), ('spinB', 'pelvis', CB, RB)]
HC = np.array([0, .706, .026]); HR = np.array([.112, .146, .132])            # 투구 중심과 반지름
S = {}; SHARE = dict(t0=.7, t1=.7, t2=.7, t3=.4, t4=.4)

# ───────────────────────── 이 캐릭터의 도구 ─────────────────────────
def cut_(poly, m, d):
    """볼록 다각형에서 (x - m)·d <= 0 쪽만 남긴다"""
    s = (poly - m) @ d; out = []
    for i in range(len(poly)):
        j = (i + 1) % len(poly)
        if s[i] <= 0: out.append(poly[i])
        if s[i] * s[j] < 0: out.append(lerp(poly[i], poly[j], s[i] / (s[i] - s[j])))
    return np.array(out).reshape(-1, 2)
def area(p): q = np.roll(p, -1, 0); c = p[:, 0] * q[:, 1] - q[:, 0] * p[:, 1]; A = c.sum() / 2; return abs(A), ((p + q) * c[:, None]).sum(0) / (6 * A)
def shatter(b, name, f, n, seed, off=.020, th=.012, gap=.014, W=None, keep=None, drift=None, wrap=False, mat='ceram', seg=.085, bev=.0045, dens=1.):
    """곡면 f(u, v, 띄움) 을 조각 n 개로 깨뜨린다. 조각마다 딱딱하게 움직인다. keep(u, v) 로 구멍을 내고, drift(u, v) → (더 띄울 거리, 기울 각) 으로 흩어지게 한다. W 를 비우면 가까운 살을 따른다"""
    rng = np.random.default_rng(seed); q = loop(33); Lu = np.linalg.norm(np.diff(f(q, 0 * q + .5, off), axis=0), axis=1).sum(); Lv = np.linalg.norm(np.diff(f(0 * q + .3, q, off), axis=0), axis=1).sum(); X = rng.uniform(0, 1, (n, 2)) * [Lu, Lv]
    def cell(i, g):
        p = X[i]; x0, x1 = (p[0] - Lu / 2, p[0] + Lu / 2) if wrap else (0, Lu); c = np.array([(x0, 0), (x1, 0), (x1, Lv), (x0, Lv)], float)
        for j, r in enumerate(X):
            for k in (-Lu, 0, Lu) if wrap else (0,):
                r_ = r + [k, 0]; L = np.linalg.norm(r_ - p)
                if L > 1e-9 and len(c): c = cut_(c, (p + r_) / 2 - unit(r_ - p) * g / 2, unit(r_ - p))
        return c
    for _ in range(3): X = np.array([area(cell(i, 0))[1] for i in range(n)])
    F3 = lambda x, o: f(x[..., 0] / Lu, clamp(x[..., 1] / Lv), o); V, N, UV, F, A, Ws, base = [], [], [], [], [], [], 0
    for i in range(n):
        c = cell(i, gap)
        if len(c) < 3 or area(c)[0] < 1.6e-4: continue
        ar, m = area(c); uc = m / [Lu, Lv]
        if keep and not keep(*uc): continue
        r = np.concatenate([lerp(c[k], c[(k + 1) % len(c)], np.arange(z)[:, None] / z) for k in range(len(c)) for z in [max(1, int(np.ceil(np.linalg.norm(c[(k + 1) % len(c)] - c[k]) / seg)))]]); k_ = len(r); d = np.linalg.norm(r - m, axis=1)[:, None]; e = (r - m) / d
        P2 = np.concatenate([[m], m + e * d * .58, m + e * np.maximum(d - bev, d * .8), r, r]); h = np.r_[th, np.full(2 * k_, th), np.full(k_, th - bev), np.zeros(k_)]; O = F3(P2, off + h); g = 2e-3
        nn = unit(np.cross(F3(P2 + [g, 0], off) - F3(P2 - [g, 0], off), F3(P2 + [0, g], off) - F3(P2 - [0, g], off))); nn = nn * np.sign(np.mean(np.sum(nn * (F3(P2, off + .01) - F3(P2, off)), 1))); ou = O - O[0]; ou = unit(ou - np.sum(ou * nn, 1, keepdims=True) * nn); s = 1 + 2 * k_; nn2 = nn.copy(); nn2[s:s + k_] = unit(nn[s:s + k_] + ou[s:s + k_]); nn2[s + k_:] = ou[s + k_:]
        I = np.arange(k_); J = (I + 1) % k_; T = [np.stack([0 * I, 1 + I, 1 + J], 1)] + [t for z in range(3) for a in [1 + z * k_] for t in (np.stack([a + I, a + k_ + I, a + k_ + J], 1), np.stack([a + I, a + k_ + J, a + J], 1))]; T = np.concatenate(T)
        O = np.concatenate([O, [O[0] - nn[0] * th], O[s + k_:]]); nn2 = np.concatenate([nn2, np.repeat(-nn[:1], k_ + 1, 0)]); a = s + 2 * k_; Tb = np.stack([0 * I + a, a + 1 + J, a + 1 + I], 1); uv = np.concatenate([P2 + np.r_[[0] * (s), [bev] * k_, [bev + th] * k_][:, None] * np.concatenate([[[0, 0]], e, e, e, e]), 9 + (np.concatenate([[m], r]) - m) * [-.2, .2]])
        t = np.concatenate([T, Tb]); gn = np.cross(O[t[:, 1]] - O[t[:, 0]], O[t[:, 2]] - O[t[:, 0]]); t = t if np.sum(gn * nn2[t[:, 0]]) > 0 else t[:, ::-1]
        dr, ti = drift(*uc) if drift else (0, 0); w = rng.normal(size=3); w = unit(w) * ti; R = np.array(Matrix.Rotation(np.linalg.norm(w), 3, Vector(w))) if ti else np.eye(3); c3 = O[0].copy(); O = (O - c3) @ R.T + c3 + nn[0] * dr; nn2 = nn2 @ R.T
        dd = np.r_[d.min(), np.full(k_, d.min() * .42), np.full(k_, bev), np.zeros(k_), np.full(k_, -th), np.full(k_ + 1, -.02)]; P3 = np.concatenate([P2, [m], r]); V.append(O); N.append(nn2); UV.append(uv); F.append(t + base); base += len(O); A.append(np.stack([P3[:, 0] / Lu, P3[:, 1] / Lv, dd, P3[:, 0], P3[:, 1], np.full(len(O), np.sqrt(ar)), np.full(len(O), np.sqrt(ar)), np.full(len(O), rng.uniform())], 1)); Ws.append(np.repeat(b.weights(c3[None] * 1., 7), len(O), 0) if W is None else None)
    A = np.concatenate(A); p = Part(name, np.concatenate(V), np.concatenate(F), np.concatenate(UV), mat, np.concatenate(Ws) if W is None else W, 'outfit', dens, None, dict(zip(('u', 'v', 'd', 'su', 'sv', 'L', 'H', 'rnd'), A.T.copy())), np.concatenate(N)); p.split = True; return p
def rubble(name, O, R, size, seed, W, bars=3, n=26):
    """깨진 콘크리트 덩어리와 휜 철근. 볼록 껍질이라 면마다 각이 산다"""
    rng = np.random.default_rng(seed); q = rng.uniform(-1, 1, (n, 3)); q = q / np.maximum(abs(q).max(1), 1e-6)[:, None] * rng.uniform(.80, 1, (n, 1)); q[:, 0] *= 1 - .30 * (q[:, 1] > 0) * abs(q[:, 1]); bm = bmesh.new(); [bm.verts.new(x) for x in q * size]; bmesh.ops.convex_hull(bm, input=bm.verts); bm.faces.ensure_lookup_table(); T = np.array([[v.co[:] for v in f.verts] for f in bm.faces]); bm.free()
    V, N, uv, A = [], [], [], []; x0 = y0 = h0 = 0
    for t in T:
        m = np.cross(t[1] - t[0], t[2] - t[0]); t = t if m @ t.mean(0) > 0 else t[::-1]; m = unit(np.cross(t[1] - t[0], t[2] - t[0])); a = unit(t[1] - t[0]); z = np.cross(m, a); p = np.stack([(t - t[0]) @ a, (t - t[0]) @ z], 1); p -= p.min(0); s = p.max(0)
        if x0 + s[0] > max(size) * 7: x0, y0, h0 = 0, y0 + h0 + .006, 0
        uv.append(p + [x0, y0]); x0 += s[0] + .006; h0 = max(h0, s[1]); V.append(t); N += [m] * 3
    V = np.concatenate(V); n3 = len(V); p = Part('deb' + name, V @ R.T + O, np.arange(n3).reshape(-1, 3), np.concatenate(uv), 'conc', W, 'outfit', .8, None, dict(d=np.full(n3, .05), u=np.zeros(n3), v=V[:, 1] / size[1] * .5 + .5), np.array(N) @ R.T); out = [p]
    for i in range(bars):
        a = np.array([(-.5 + i / max(bars - 1, 1)) * 1.1 * size[0], 0, rng.uniform(-.4, .4) * size[2]]); g = [a, a + [0, size[1] * 1.15, 0], a + [size[0] * rng.uniform(-.5, .5), size[1] * rng.uniform(1.7, 2.1), size[2] * rng.uniform(-.6, .6)], a + [size[0] * rng.uniform(-1., 1.), size[1] * rng.uniform(2.1, 2.7), size[2] * rng.uniform(-1.3, 1.3)]]; out.append(loft(f'reb{name}{i}', np.array(g) @ R.T + O, .0085, 'rust', W, 'outfit', 5, 6, up=R[:, 2]))
    return out
def kite(items, W, name='kite'): return facets(name, items, W, 'outfit', 0, 'ceram', 1.2)
helm = lambda a, t, o=0.: HC + np.stack(np.broadcast_arrays(sin(a) * sin(t), cos(t), cos(a) * sin(t)), -1) * (HR + np.asarray(o)[..., None])      # t 0 정수리 → π 턱

def face(b): return K.noface(b)
def under(b):
    s, g = K.thick(b, .004, relax=8, mat='sky', fold=.0, top=.56, k=.36, foot_=.20), K.mitts(b, .003, .24, mat='sky'); K.tally(S['P'] + s + g); return s + g

def build(b):
    K.tailbones(b, 10); M, B = b.M, b.B; TAILS.clear(); P, add, pair = K.bag(); S['b'] = b; I = np.eye(3); o_ = pi / 2; mid = lambda u: abs(2 * u - 1); G_ = lambda *q: pair_(b, P, *q)
    T, D = K.hug(bvh(b.V, b.T), M['torso2']), M['mantle']; CH, HD, PV = {'chest': 1}, {'head': 1}, {'pelvis': 1}; sh = lambda *q, **k: shatter(b, *q, **k)
    # ───── 몸통: 흉갑이 조각나 떠 있다. 오른쪽 옆구리로 갈수록 멀리 흩어진다
    hy = .325; side = lambda a: np.exp(-((np.mod(a, 2 * pi) - 4.45) / .55) ** 2)
    def tor(u, v, o): a = pi + u * 2 * pi; sd = np.exp(-(np.minimum(abs(a - 1.5 * pi), abs(a - 2.5 * pi)) / .42) ** 2); return T(a, lerp(.135 + .035 * cos(a), .435 - .150 * sd, v), o)
    add(sh('torso', tor, 20, 3, .020, .013, .013, wrap=True, seg=.045, drift=lambda u, v: (.075 * side(pi + u * 2 * pi), .5 * side(pi + u * 2 * pi))))
    O, R = S['HS'] = frame(T, 0., hy, .044); add(revolve('hseat', [(.078, -.018), (.083, .004), (.077, .014), (.068, .014), (.062, .007), (.0004, .007)], O, rv(R), 'plat', CH, 'outfit', 24, dens=1.2), K.heart('heart', O + R[:, 2] * .008, R, .043, CH, 'plat'))
    add(sh('waist', lambda u, v, o: T(pi + u * 2 * pi, lerp(-.02, .115, v) + .02 * cos(pi + u * 2 * pi), o), 9, 11, .014, .009, .030, wrap=True, seg=.06))
    add(sh('yoke', lambda u, v, o: D(pi + u * 2 * pi, lerp(.30, .74 + .10 * abs(cos(u * 2 * pi)), v), o), 13, 17, .024, .012, .011, wrap=True, seg=.06))
    # ───── 깨진 항아리 같은 깃. 왼쪽 뒤가 높고 앞은 비었다
    def col(u, v, o): a = lerp(.95, 2 * pi - 1.05, u); r = lerp(.095, .215, v ** .8) + .02 * v ** 3; h = lerp(.455, .640 + .050 * cos(a - 2.4), v); return np.stack([sin(a) * (r + o), h - .35 * o, -.012 + cos(a) * (r + o) * (.92 + .10 * v)], -1)
    add(sh('collar', col, 10, 8, .0, .010, .011, W=CH, keep=lambda u, v: not (v > .80 and np.mod(sin(u * 91.) * 47, 1) > .60), drift=lambda u, v: (.012 * v ** 2, .06 * v)))
    add(loft('neck', [[0, .47, -.012], [0, .53, -.002], [0, .60, .010]], lambda v: .060 - .010 * sin(pi * v), 'sky', {'neck': .7, 'chest': .3}, 'outfit', 14, 3))
    # ───── 투구: 성운이 든 매끈한 알, 뒤를 감싼 세라믹 조각, 이마 위에 뜬 왕관 조각
    add(turn(sheet('visor', lambda u, v: helm(pi + u * 2 * pi, lerp(.0015, pi - .35, v)), loop(33), loop(17), 'visor', HD, 'outfit', back=False, hem=(0, 0, 0, 0), dens=1.7)[0], HC))
    cowl = lambda a: np.interp(abs(np.mod(a, 2 * pi) - pi), [0, 1.2, 1.8, 2.15], [2.55, 2.45, 2.2, 1.7]); add(sh('cowl', lambda u, v, o: helm(lerp(pi - 2.1, pi + 2.1, u), lerp(.16 + .25 * mid(u) ** 3, cowl(lerp(pi - 2.1, pi + 2.1, u)), v), o), 9, 21, .010, .011, .011, W=HD, drift=lambda u, v: (.016 * (u < .3) * v, .12)))
    a = np.r_[np.linspace(-2.05, 2.05, 25)]; e = lambda o: helm(pi - np.sign(a) * 2.12 + 0 * a, .16 + (abs(a)) * .98, o); p = e(.012); add(taper('rim', p, e(.04) - p, [(-.010, 0), (-.007, .010), (.007, .010), (.010, 0)], np.interp(abs(a), [0, 1.7, 2.05], [1, 1, .05]), 'plat', HD, 'outfit', 1.1))
    it = []
    for i, (x, L, r) in enumerate(((0, .200, .235), (.36, .150, .232), (-.36, .150, .232), (.72, .115, .226), (-.72, .115, .226), (1.08, .080, .216), (-1.08, .080, .216))): d = np.array([sin(x), cos(x), -.18]); it.append((HC + [0, .015, -.020] + unit(d) * (r + L * .35), axes(d, (0, 0, 1)), (.018 + .07 * L, L, .014)))
    add(kite(it, HD, 'crown')); 
    # ───── 어깨: 왼쪽은 온전한 큰 껍질, 오른쪽은 터져 나간 조각
    SD = M['shoulder']; dome = lambda t1: (lambda u, v, o: SD(u * 2 * pi, lerp(.10, t1 + .16 * sin(u * 2 * pi - pi / 2 + pi), v), o)); wL = lambda w: {k: v for k, v in w.items()}
    add(sh('shoulL', dome(1.18), 9, 5, .052, .017, .012, W={'clL': .5, 'shUL': .5}, wrap=True, seg=.06), revolve('shoulcapL', [(.032, -.006), (.030, .008), (.018, .014), (.0004, .016)], SD(np.array(0.), np.array(0.), .058), SD.B, 'plat', {'clL': .5, 'shUL': .5}, 'outfit', 14)); add(K.other(sh('shoulR', dome(1.30), 11, 9, .048, .017, .016, W={'clL': .5, 'shUL': .5}, wrap=True, seg=.06, drift=lambda u, v: (.05 + .13 * v * (.5 + .5 * sin(u * 9)), .45))))
    # ───── 팔과 다리의 조각
    F, U, SK, G = M['farm'], M['uarm'], M['shin'], M['thigh']; lim = lambda f, y0, y1: (lambda u, v, o: f(u * 2 * pi, lerp(y0, y1, v), o))
    G_(sh('uarm', lim(U, -.255, -.115), 5, 2, .012, .009, .012, wrap=True, seg=.05), sh('farm', lambda u, v, o: F(u * 2 * pi, lerp(-.262, .010, v), o + .016 * v ** 2), 8, 4, .013, .010, .011, wrap=True, seg=.05, drift=lambda u, v: (.018 * (v > .75), .12)))
    G_(sh('thigh', lambda u, v, o: G(u * 2 * pi, lerp(-.40, -.10, v), o), 8, 6, .014, .010, .014, wrap=True, seg=.07), sh('shin', lambda u, v, o: SK(u * 2 * pi, lerp(-.37, .075, v), o + .010 * v ** 2), 9, 7, .012, .010, .012, wrap=True, seg=.06, drift=lambda u, v: (.014 * (v > .8), .10)))
    pair(panel('handp', M['hand'], o_ - .9, o_ + .8, lambda u: -.082 + .012 * mid(u), -.008, .008, .007, .004, 6, 5, 'ceram', {'wrL': 1}, 'outfit'))
    # 발끝이 아래를 향한 발
    x, z = B['anL'].p[0], B['anL'].p[2]; ft = np.array([[x - .004, -.80, z + .008], [x, -.90, z + .002], [x, -.965, z + .004], [x, -1.045, z + .030], [x, -1.125, z + .050], [x, -1.195, z + .055]]); rr = np.array([.047, .038, .037, .036, .026, .003]); frad = lambda v: np.interp(v, loop(6), rr); WF = K.mixw(b, {'knL': 1}, {'anL': 1}, lambda v: ss(.18, .42, v))
    G_(loft('foot', ft, frad, 'sky', WF, 'outfit', 12, 12, up=(1, 0, 0)));      # 가중치가 배열이면 flip_x 는 뼈를 바꾸지 않는다
    pair(loft('slip', ft[2:] + [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, -.012, 0]], lambda v: np.interp(v, loop(4), rr[2:]) + .010 - .008 * v, 'ceram', {'anL': 1}, 'outfit', 12, 9, up=(1, 0, 0)), revolve('anklet', [(.040, -.012), (.052, -.010), (.054, 0), (.052, .010), (.040, .012)], ft[2] + [0, .012, 0], I, 'plat', {'anL': 1}, 'outfit', 14))
    # ───── 종 모양 세라믹 치마: 앞이 트이고 아래로 갈수록 흩어진다
    def bell(u, v, o):
        a = lerp(.62, 2 * pi - .62, u); d = (.56 + .10 * sin(a * 3 + 1) + .08 * (1 - cos(a)) / 2) * v; r = T.rad(a, np.maximum(.02 - d, -.05)) + .026 + .10 * d ** .6 + .34 * d ** 1.5 + o; return np.stack([sin(a) * r, .025 - d + .25 * o * v, .012 + cos(a) * r], -1)
    add(sh('bell', bell, 32, 14, .010, .014, .014, W=PV, seg=.050, dens=1.25, keep=lambda u, v: not (v > .70 and np.mod(sin(u * 57.3 + v * 9) * 43.7, 1) > .62), drift=lambda u, v: (.10 * ss(.55, 1, v) * np.mod(u * 37.7, 1) + .01 * v, .10 + .55 * ss(.6, 1, v))))
    a = np.linspace(0, 2 * pi, 30, endpoint=False); y = .038 - .022 * cos(a); p = T(a, y, .030); add(sweep('belt', p, [(-.020, 0), (-.015, .013), (.015, .013), (.020, 0)], 'plat', PV, 'outfit', up=T(a, y, .06) - p, closed=True)); O, R = frame(T, 0., .010, .045); add(K.disc('beltgem', O, R, .026, .012, 'gemv', PV, 14), ring('beltgemr', O, R, .029, .006, 'plat', PV, 'outfit', 16, 5))
    # ───── 안쪽 자락: 별하늘 천. 찢긴 밑단이 발보다 아래로 늘어진다
    rag = lambda u, s: .055 * sin(u * 13 + s) + .045 * sin(u * 31 + 2 * s) + .030 * sin(u * 67)
    def veil(n, a0, a1, L, seed, nu, fl=.24, off=.012, mir=None, W_=None):
        a = lambda u: lerp(a0, a1, u); q = K.hang(TAILS, n, 'pelvis', lambda u: T(a(u), .020 + 0 * u, off), lambda u: np.stack([sin(a(u)), 0 * u, cos(a(u))], -1), lambda u: L + rag(u, seed), 'veil', nu, 9, fl, .055, 2.2, wide=.06, seed=seed, th=.0008)[:2]; add(q)
        if mir:
            t = TAILS[-1]; TAILS.append((mir, 'pelvis', t[2] * [-1, 1, 1], t[3] * [-1, 1, 1]))
            for x in q: z = flip_x(x); z.W = 'tail:' + mir; P.append(z)
    veil('t0', pi - .62, pi + .62, 1.10, 1., 12, .52); veil('t1', 1.55, 2.60, 1.04, 2.3, 10, .40, mir='t2'); veil('t3', .55, 1.62, .84, 4.1, 9, .20, .016, 't4'); veil('t5', -.34, .34, .74, 5.2, 7, .12, .018)
    # 위로 떠오르는 찢긴 자락: 허리 뒤에서 어깨 위까지
    for i, (n, m, pts, w, sd) in enumerate((('t6', 't7', [[.10, .06, -.12], [.26, .12, -.26], [.42, .30, -.34], [.47, .55, -.33], [.56, .80, -.36], [.52, 1.02, -.30]], .150, 1.), ('t8', 't9', [[.13, .02, -.09], [.36, .04, -.20], [.60, .20, -.22], [.66, .42, -.16], [.78, .62, -.18]], .110, 3.))):
        q = K.ribbon('rise%d' % i, pts, (.3, .1, 1) if i else (1, 0, .5), w, 'veil', 'tail:' + n, 13, wave=.028, th=.0008, seed=sd)[:2]; add(q); a_, z_ = np.array(pts[0]), np.array(pts[-1]); TAILS.append((n, 'pelvis', a_, z_)); TAILS.append((m, 'pelvis', a_ * [-1, 1, 1], z_ * [-1, 1, 1]))
        for x_ in q: z = flip_x(x_); z.W = 'tail:' + m; P.append(z)
    # ───── 고리 둘: 끊긴 세라믹 띠와 눈금 고리
    def arc(nm, C, R, r, t0, t1, prof, mat, w, n, up=2): t = np.r_[t0, np.linspace(t0 + .004, t1 - .004, n), t1]; p = C + r * (cos(t)[:, None] * R[:, 0] + sin(t)[:, None] * R[:, 1]); return taper(nm, p, R[:, up], prof, np.r_[.02, np.ones(n), .02], mat, w, 'outfit', 1.)
    SA, SB = {'spinA': 1}, {'spinB': 1}; band = [(-.050, -.008), (-.050, .008), (-.042, .013), (.042, .013), (.050, .008), (.050, -.008), (.042, -.013), (-.042, -.013)]
    add([arc(f'ringA{i}', CA + RA[:, 2] * dz, RA, r, t0, t1, band, 'ringw', SA, n) for i, (t0, t1, n, r, dz) in enumerate(((0, 1.35, 12, .80, 0), (1.47, 2.20, 7, .80, .012), (2.36, 3.95, 14, .80, 0), (4.20, 4.72, 5, .82, -.018), (4.95, 6.12, 11, .80, 0)))])
    t = np.array([1.41, 2.28, 4.07, 4.83, 6.2]); add(facets('ringAk', [(CA + RA @ np.array([cos(x) * .80, sin(x) * .80, 0]), RA @ axes([.3, 1, .4], roll=x * 3), (.022, .034, .016)) for x in t], SA, 'outfit', 0, 'ceram'))
    rg = np.random.default_rng(4); add(facets('ringAc', [(CA + RA @ np.array([cos(x) * r, sin(x) * r, h]), axes(rg.normal(size=3)), np.array([.6, 1., .5]) * z) for x, r, h, z in zip(rg.uniform(0, 6.28, 34), rg.normal(.80, .060, 34), rg.normal(0, .045, 34), rg.uniform(.009, .026, 34))], SA, 'outfit', 0, 'ceram'))
    add([arc(f'ringB{i}', CB, RB, .985, t0, t1, rod(.0115, 6), 'plat', SB, n) for i, (t0, t1, n) in enumerate(((0, 2.5, 20), (2.75, 4.6, 15), (4.85, 6.1, 11)))]); ti = np.linspace(.1, 6.0, 26); ti = ti[~(((ti > 2.45) & (ti < 2.8)) | ((ti > 4.55) & (ti < 4.9)))]; add(K.bricks('ringBt', [(CB + RB @ np.array([cos(x) * .955, sin(x) * .955, -.004]), np.stack([RB @ [-sin(x), cos(x), 0], RB @ [cos(x), sin(x), 0], RB[:, 2]], 1), (.012, .050, .008)) for x in ti], 'plat', SB))
    for i, (x, r) in enumerate(((2.62, .046), (4.72, .034), (6.19, .040))): c = CB + RB @ np.array([cos(x) * .985, sin(x) * .985, 0]); add(revolve(f'moon{i}', [(max(r * cos(t), 3e-4), r * sin(t)) for t in np.linspace(-pi / 2, pi / 2, 8)], c, I, 'gemv' if i == 0 else 'conc', SB, 'outfit', 12, dens=1.2))
    # ───── 어깨 위에 뜬 잔해
    add(rubble('L', np.array([.44, .83, -.20]), axes([.45, .8, .15], roll=.5), (.150, .105, .115), 3, CH, 4), rubble('M', np.array([.27, 1.06, -.27]), axes([-.3, .8, .3], roll=1.9), (.055, .045, .050), 8, CH, 1, 18), rubble('R', np.array([-.46, .74, -.22]), axes([-.7, .6, .2], roll=2.2), (.090, .125, .080), 12, CH, 3), rubble('S', np.array([-.34, 1.00, -.24]), axes([.2, .9, -.3], roll=.7), (.045, .038, .040), 15, CH, 0, 16))
    # ───── 왼손 위의 검은 구체
    O, R, r = K.grip(b, 'L', 0.); O = O + R[:, 1] * .165 - R[:, 2] * .01; HL = {'wrL': 1}; add(revolve('orb', [(max(.058 * cos(t), 3e-4), .058 * sin(t)) for t in np.linspace(-pi / 2, pi / 2, 10)], O, I, 'void', HL, 'outfit', 16)); n = R @ unit(np.array([.35, .85, .4])); X = axes(n)
    add(revolve('orbd', [(.066, .0035), (.112, .0012), (.112, -.0012), (.066, -.0035)], O, X, 'disk', HL, 'outfit', 26, dens=1.4))
    for p in P:                                                             # 뒤와 옆 자락은 다리를 함께 따라간다(뒷다리가 천을 뚫지 않게)
        if isinstance(p.W, str) and p.W[5:] in SHARE: K.drape2(b, [p], next(t for t in TAILS if t[0] == p.W[5:]), lambda V, k=SHARE[p.W[5:]]: k * ss(-.18, -.62, V[:, 1]))
    S['P'] = P; assert all(np.isfinite(p.V).all() for p in P); return K.one(P)
def pair_(b, P, *q):
    for x in q: P.extend([x, skin.flip(x, b)])

# ───────────────────────── 재질 ─────────────────────────
MATS = K.MATS + ('sky', 'veil', 'ceram', 'ringw', 'plat', 'visor', 'gemv', 'conc', 'void', 'disk'); rgb, mix = K.rgb, K.mix
def sky(P, N, k=1.):
    """별하늘: 남보라 어둠, 성운, 별"""
    n = fbm(P, 5.5, 4, 31); q = fbm(P, 12, 4, 33); neb = ss(.42, .78, n) * (.35 + .9 * ss(.3, .75, q)); w = abs(N[..., 2]) > abs(N[..., 0]); x = np.where(w, P[..., 0], P[..., 2] + 3.); s = np.maximum(stars(x, P[..., 1], .070, 1, .0034, .0080, .55), .6 * stars(x, P[..., 1], .038, 4, .0026, .0040, .5)); a, _, r = K.cells(P + .035 * (n - .5)[..., None], 7, 3); web = ss(.13, .02, a) * ss(.36, .62, q); hue = mix(VIO + 0 * P, rgb(.52, .06, .95), ss(.45, .7, fbm(P, 4, 3, 35)) * .6)
    return dict(col=mix(rgb(.006, .005, .020) + 0 * P, hue * .16, neb), rough=.42 - .1 * neb, metal=0 * n, h=0 * n, emi=hue * hue ** .25 * (k * .30 * neb ** 1.8 + k * .02 + k * .20 * web)[..., None] + rgb(.80, .72, 1.) * (k * 1.5 * s)[..., None])
def material(mt, c, m):
    P, d, ao, u, v = c['P'], c['d'], c['ao'], c['u'], c['v']; z = 0 * d
    if mt == 'sky': return sky(P, c['N'], 1.1)
    if mt == 'veil':                                                        # 찢긴 자락: 위는 별하늘, 끝으로 갈수록 옅은 보랏빛으로 바랜다
        q = sky(P, c['N'], .9); n = fbm(P * [1, .4, 1], 20, 4, 5); pl = .5 + .5 * sin(c['su'] / .085 * 2 * pi + 5 * fbm(P * [1, .2, 1], 5, 2, 8)); e = ss(.020, .010, d + (n - .5) * .018); col = mix(rgb(.016, .010, .052) * (.6 + .8 * n)[..., None], rgb(.085, .050, .25), ss(.35, 1.05, v) * (.55 + .5 * n)) * (.45 + .80 * pl)[..., None]
        s, L = K.border(c); w = np.minimum(c['L'], c['H']) > .20; t = abs(np.mod(s / .070, 1) - .5) * .070; ln = np.maximum(ss(.0050, .0026, abs(d - .034)), ss(.0095, .0065, np.hypot(t, d - .054))) * w * (.45 + .55 * ss(.35, .55, n)); col = mix(mix(col, rgb(.34, .26, .66), e * .8), rgb(.62, .58, .80), ln * .9)
        return dict(col=col, rough=.80 - .42 * ln, metal=.85 * ln, h=.0045 * pl + .0025 * n + .0016 * ln, emi=q['emi'] * (.85 * ss(1.0, .35, v) * (.35 + .65 * pl))[..., None] + ACC * (.10 * e * ss(.3, 1., v) + .10 * ln)[..., None])
    if mt in ('ceram', 'ringw'):                                            # 유약 바른 흰 세라믹: 실금, 깨진 모서리의 회색 속살, 틈에서 새는 빛
        n = fbm(P, 9, 4, 3); f = fbm(P, 46, 3, 6); W = P + .045 * np.stack([fbm(P, 9, 3, 40 + i) - .5 for i in range(3)], -1); a, w_, _ = K.cells(W, 5.2, 7); b_, _, _ = K.cells(W, 13, 9); g1, g2 = a / 10.4, b_ / 26; on = ss(.50, .56, fbm(P, 4.0, 2, 19) + .10 * (P[..., 1] < -.88)) * (d > -.018); near = ss(.055, .012, g1)
        cr = np.maximum(ss(.0030, .0012, g1), .8 * ss(.0024, .0010, g2) * near) * on; halo = np.exp(-(g1 / .009) ** 2) * on; col = rgb(.70, .69, .75) * (.84 + .24 * n)[..., None]; col = mix(col, rgb(.44, .41, .54), ss(.60, .80, fbm(P, 6, 3, 9)) * .45); wall = ss(.001, -.003, d); big = (np.minimum(c['L'], c['H']) > .085) * (mt == 'ceram'); soot = ss(.030, .004, d + .022 * (n - .5)) * ss(.42, .66, fbm(P, 7, 3, 23))
        col = mix(col, rgb(.17, .14, .22), soot * .55); col = mix(col, rgb(.93, .92, .97), ss(.0085, .0045, d + .006 * (f - .5)) * (1 - wall) * .7); ch = ss(.0075, .0035, d + .016 * (f - .42)) * ss(.55, .66, f) * (1 - wall); ln = ss(.0034, .0016, abs(d - .0215)) * big; pin = ss(.0060, .0040, np.hypot(np.mod(c['su'] / .046, 1) * .046 - .023, np.mod(c['sv'] / .046, 1) * .046 - .023)) * ss(.040, .046, d) * big * ss(.52, .60, n); col = mix(col, rgb(.05, .04, .09), np.exp(-((d - .0255) / .0020) ** 2) * big * .6); wall = np.maximum(wall, ch); col = mix(col, rgb(.20, .18, .25) * (.7 + .7 * f)[..., None], wall); k = np.maximum(ln, .8 * pin) * (1 - wall); col = mix(col, rgb(.50, .47, .64), k); col = mix(col, rgb(.10, .06, .22), np.maximum(cr, .22 * halo)); col = col * (.45 + .55 * ss(.1, .8, ao))[..., None]
        return dict(col=col, rough=.20 + .18 * n + .50 * wall + .18 * soot + .06 * k, metal=.9 * k * (1 - cr), h=-.0028 * cr + .0010 * (f - .5) * wall - .0014 * ch + .0014 * k, emi=mix(VIO + 0 * P, rgb(.50, .26, 1.), cr) * (.95 * cr + .035 * halo)[..., None] + VIO * (.55 * ss(-.004, -.012, d) * (d > -.019))[..., None])
    if mt == 'plat': return K.metal(c, base=.46, tint=(.90, .88, 1.06), edge=.9, rough=.26, border=False)
    if mt == 'visor': return visor(c)
    if mt == 'gemv': n = fbm(P, 30, 3, 2); k = ss(-.2, 1., c['N'][..., 1] * .5 + c['N'][..., 2] * .6); return dict(col=rgb(.10, .04, .28) + 0 * P, rough=.08 + z, metal=z, h=z, emi=VIO * (.35 + .8 * n * k)[..., None])
    if mt == 'conc':                                                        # 콘크리트: 자갈이 박힌 거친 단면
        n = fbm(P, 16, 4, 3); f = fbm(P, 60, 3, 5); g = ss(.60, .68, noise(P, 52, 7)); col = rgb(.27, .265, .26) * (.55 + .7 * n)[..., None]; col = mix(col, rgb(.40, .37, .33) * (.6 + .8 * f)[..., None], g * .7); return dict(col=col, rough=.95 + z, metal=z, h=.006 * (n - .5) + .004 * g + .002 * f, emi=VIO * (.16 * ss(.90, .97, 1 - abs(fbm(P, 9, 3, 8) * 2 - 1)))[..., None])
    if mt == 'void': f = 1 - abs(c['N'] @ unit(np.array([.2, .4, 1.]))); return dict(col=rgb(.002, .001, .004) + 0 * P, rough=.10 + z, metal=z, h=z, emi=VIO * (.05 * f ** 2)[..., None])
    if mt == 'disk': r = c['v']; r = np.where(r > .5, 1 - r, r) * 2.; a = u * 2 * pi; w = .5 + .5 * sin(a * 3 + r * 14 + 3 * fbm(P, 30, 3, 2)); k = ss(1.05, .0, r) * (.45 + .75 * w); return dict(col=VIO * .2 + 0 * P, rough=.5 + z, metal=z, h=z, emi=mix(VIO + 0 * P, rgb(.55, .28, 1.), ss(.35, .0, r)) * (.95 * k)[..., None])
    return K.material(mt, c, ACC)
def visor(c):
    """투구 속 성운: 얼굴 자리에 나선 은하가 떠 있다"""
    P = c['P']; q = (P - HC) / HR; x, y, f = q[..., 0], q[..., 1] - .04, q[..., 2]; ti = .42; X, Y = x * cos(ti) + y * sin(ti), (-x * sin(ti) + y * cos(ti)) * 1.75; r = np.hypot(X, Y) + 1e-6; a = np.arctan2(Y, X); n = fbm(P, 22, 4, 2); n2 = fbm(P, 9, 3, 6); w = .5 + .5 * cos(2 * a + 5.2 * np.log(r + .06) + 1.6 * (n - .5)); front = ss(-.05, .25, f); arm = np.exp(-(r / .52) ** 2) * (.06 + 1.15 * w ** 3) * (.35 + 1.3 * n) * front; core = np.exp(-(r / .10) ** 2) * front; s = stars(P[..., 0], P[..., 1], .034, 9, .0016, .0036, .6) * front
    hue = mix(VIO + 0 * P, rgb(.95, .16, .80), ss(.40, .10, r) * .6); g = ss(.95, .55, np.hypot(x, y)); return dict(col=rgb(.004, .003, .012) + 0 * P, rough=.06 + 0 * r, metal=0 * r, h=0 * r, emi=hue * (1.0 * arm + (.05 + .10 * ss(.35, .7, n2)) * g)[..., None] + rgb(1., .85, 1.) * (1.5 * core + .8 * s)[..., None])
def finish(out, c, pid, parts, m):
    """고리의 빛줄과 눈금, 심장 문양 받침의 어두운 속"""
    h = np.array([p.name == 'hseat' for p in parts])[pid] & (pid >= 0) & (c['v'] > .47); out['col'][h] = (.012, .006, .035); out['metal'][h] = 0; p = c['P'][h]; q = p - S['HS'][0]; x, y = q @ S['HS'][1][:, 0], q @ S['HS'][1][:, 1]; r = np.hypot(x, y); w = .5 + .5 * sin(3 * np.arctan2(y, x) + 26 * np.log(r + .01) + 3 * fbm(p, 30, 3, 2)); out['emi'][h] = VIO * (.04 + .42 * w ** 2 * ss(.070, .035, r))[:, None]
    name = np.array([p.name for p in parts]); k = np.isin(pid, [i for i, x in enumerate(name) if x.startswith('ringA') and x[-1].isdigit()]); q, s = c['q0'], c['sv']; fl = abs(c['q1']) > .0105
    g = np.where(k & fl, ss(.0085, .0050, abs(q - .020)), 0) * ss(.0, .02, s) ; out['emi'] += VIO * (1.0 * g)[..., None]; out['col'] = mix(out['col'], rgb(.05, .02, .12), g); out['h'] -= .003 * g
    z = np.array([p.name == 'slip' for p in parts])[pid] & (pid >= 0); y = c['v']; w = np.where(z, np.maximum(np.maximum(ss(.0045, .0020, abs(c['sv'] - .030)), ss(.0035, .0016, abs(c['sv'] - .042))), ss(.0040, .0018, abs(np.mod(c['u'] * 4, 1) - .5) * c['L'] / 4) * (c['sv'] > .042) * (y < .86)), 0); out['col'] = mix(out['col'], rgb(.50, .47, .64), w); out['metal'] = np.maximum(out['metal'], .9 * w); out['h'] += .0014 * w
    k2 = np.array([p.name == 'crown' for p in parts])[pid] & (pid >= 0); r = np.linalg.norm(c['P'] - HC, axis=-1); g = np.where(k2, ss(.27, .17, r), 0); out['emi'] += VIO * (.8 * g)[..., None]; out['col'] = mix(out['col'], rgb(.10, .05, .30), g * .8)
    t = np.where(k & fl & (q < -.006) & (q > -.036), ss(.0045, .0025, abs(np.mod(s / .040, 1) - .5) * .040), 0); out['col'] = mix(out['col'], rgb(.05, .04, .09), t * .85); out['h'] -= .002 * t
