"""빌런 열 명이 함께 쓰는 제작 도구: 체형, 두꺼운 옷, 투구 창, 무기 자루, 금속 장식, 속성 발광, 검은 심장 문양, 재질. 쓰는 법은 README 의 '빌런 만들기'.
게임이 모델을 3~4배로 키우고 10~30m 거리에서 보므로 무늬와 장식은 영웅보다 두세 배 크게 만든다(텍셀 하나가 약 3mm)."""
import numpy as np
import mh, skin
from kit import *
from kit import _h
from asher import foot
from kardon import along, loft, oval, shell, turn
from seleine import blade, frame, hug, ring, rod, rv, taper
loop = lambda n: np.linspace(0, 1, n)
bump = lambda x, c, w: np.exp(-((x - c) / w) ** 2)
def lin(h):
    """0x4fc3d9 같은 화면 색 → 선형 색"""
    c = np.array([h >> 16 & 255, h >> 8 & 255, h & 255]) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

# ───────────────────────── 체형 ─────────────────────────
def _spec(macro, body, pairs=()):
    s = mh.macro(**macro); s.update(body)
    for k, w in pairs: s.update(mh.lr(k, w))
    return s
HEADIN = {'head/head-scale-vert-decr': .5, 'head/head-scale-horiz-decr': .6, 'head/head-scale-depth-decr': .8}      # 투구나 가면 안에 들어가는 작은 머리
SHAPES = {   # 이름: (변형, 골반 너비 W, 뼈 길이 BONES)
    # 거구: 긴 팔, 짧은 다리, 넓은 어깨(볼가 바르곤 그라흐)
    'brute': (lambda: _spec(dict(sex=1, muscle=1., weight=.86, race=(.7, .15, .15), ideal=.6), {'torso/torso-vshape-incr': .35, 'torso/torso-scale-horiz-incr': 1.1, 'torso/torso-scale-depth-incr': .9, 'torso/measure-shoulder-dist-incr': 1., 'torso/torso-muscle-dorsi-incr': .8, 'torso/torso-muscle-pectoral-incr': .5, 'neck/neck-scale-horiz-incr': .8, 'neck/neck-scale-depth-incr': .6, 'neck/neck-scale-vert-decr': .6, 'hip/hip-scale-horiz-incr': .6, **HEADIN},
        (('arms/*-upperarm-muscle-incr', .9), ('arms/*-upperarm-shoulder-muscle-incr', .8), ('arms/*-lowerarm-muscle-incr', 1.), ('arms/*-lowerarm-scale-horiz-incr', .6), ('arms/*-lowerarm-scale-depth-incr', .6), ('legs/*-upperleg-muscle-incr', .7), ('legs/*-lowerleg-muscle-incr', .7), ('hands/*-hand-scale-incr', .9), ('hands/*-hand-fingers-diameter-incr', .9), ('ears/*-ear-scale-decr', 1.), ('ears/*-ear-wing-decr', 1.))), 1.35, dict(UA=.325, FA=.305, TH=.365, SH=.350)),
    # 마르고 긴 몸(모르텐 아자르 벨라도르)
    'lean': (lambda: _spec(dict(sex=1, muscle=.42, weight=.22, race=(.8, .2, 0), ideal=.6), {'torso/torso-scale-depth-decr': .35, 'torso/torso-scale-horiz-decr': .15, 'torso/measure-shoulder-dist-incr': .35, 'neck/neck-scale-vert-incr': .5, **HEADIN}, (('hands/*-hand-scale-incr', .35), ('hands/*-hand-fingers-length-incr', .8), ('ears/*-ear-scale-decr', 1.), ('ears/*-ear-wing-decr', 1.))), .92, dict(UA=.330, FA=.320, TH=.465, SH=.460)),
    # 당당한 군주형(카이론 네크로스)
    'lord': (lambda: _spec(dict(sex=1, muscle=.82, weight=.46, race=(.7, .3, 0), ideal=1), {'torso/torso-vshape-incr': .75, 'torso/torso-scale-horiz-incr': .35, 'torso/measure-shoulder-dist-incr': .7, 'torso/torso-muscle-dorsi-incr': .4, 'neck/neck-scale-horiz-incr': .3, 'head/head-scale-vert-decr': .3, 'head/head-scale-horiz-decr': .3, 'head/head-scale-depth-decr': .4}, (('hands/*-hand-scale-incr', .4), ('ears/*-ear-scale-decr', .8), ('ears/*-ear-wing-decr', 1.))), 1.1, dict(UA=.305, FA=.285, TH=.445, SH=.440)),
    # 여성 군주형(로젤린 오르비아)
    'lady': (lambda: _spec(dict(sex=0, muscle=.55, weight=.34, race=(.7, .3, 0), ideal=1), {'torso/measure-waist-circ-decr': .5, 'torso/measure-shoulder-dist-incr': .3, 'neck/neck-scale-vert-incr': .5, 'neck/neck-scale-horiz-decr': .2, 'hip/hip-scale-horiz-incr': .25, 'head/head-oval': .4, 'head/head-scale-vert-decr': .2, 'head/head-scale-depth-decr': .4}, (('hands/*-hand-fingers-length-incr', .4), ('ears/*-ear-scale-decr', .8), ('ears/*-ear-wing-decr', 1.))), 1.0, dict(UA=.295, FA=.280, TH=.465, SH=.455)),
}
def shape(name, **more):
    """캐릭터 파일 맨 위에서: spec, W, BONES = shape('brute', **{'torso/…': .5})"""
    f, w, bones = SHAPES[name]; return (lambda: {**f(), **more}), w, bones

# ───────────────────────── 부품 모으기 ─────────────────────────
def bag():
    """P, add, pair = bag(). pair 는 왼쪽(x+) 부품을 만들어 주면 오른쪽 사본까지 넣는다"""
    P = []
    def flat(q): return [z for x in q for z in (flat(x) if isinstance(x, (list, tuple)) else [x])]
    def add(*q): P.extend(flat(q))
    def pair(*q): [P.extend([x, flip_x(x)]) for x in flat(q)]
    return P, add, pair
def other(*q):
    """왼쪽 치수로 만든 부품을 오른쪽에만 단다"""
    L = [x for y in q for x in (y if isinstance(y, list) else [y])]; out = [flip_x(x) for x in L]
    for x, y in zip(out, L): x.mirror = None; x.split = getattr(y, 'split', False)      # flip_x 는 split 을 잃는다. 없으면 흩어진 UV 가 한 장으로 묶여 그림을 다 차지한다
    return out
def tally(P):
    """부품별 삼각형 수를 큰 것부터 찍는다(예산을 맞출 때)"""
    c = {}
    for p in P: n = p.name.replace('_R', '').rstrip('0123456789LR'); c[n] = c.get(n, 0) + len(p.F)
    print('  합계', sum(c.values()), ' '.join(f'{k}:{v}' for k, v in sorted(c.items(), key=lambda x: -x[1])))
def one(P):
    """빌런은 1인칭이 없으니 부품을 한 묶음(m_outfit)으로 합친다. 그리기 횟수가 준다"""
    for p in P: p.mod = 'outfit'
    return P
def axes(n, up=(0, 1, 0), roll=0.):
    """바깥 방향 n 을 세로축으로 하는 틀(revolve, scatter 용). 셋째 열이 up 쪽"""
    n = unit(np.asarray(n, float)); u = np.asarray(up, float); u = u if abs(unit(u) @ n) < .97 else np.array([0, 0, 1.]); z = unit(u - (u @ n) * n); x = np.cross(n, z); return np.stack([x * cos(roll) + z * sin(roll), n, z * cos(roll) - x * sin(roll)], 1)
def scatter(name, p, items, W=None, mat=None):
    """부품 하나를 여러 곳에 찍는다(그림은 나눠 쓴다). items: [(위치, 틀, 배율)]. 배율은 숫자나 (x, y, z)"""
    V, N = [], []
    dens = min(p.dens, 3 * max(float(np.max(s)) for _, _, s in items))            # 1m 로 만들어 작게 찍는 가시가 그림을 다 차지하지 않게, 실제 크기로 친 밀도를 남의 세 배까지만 준다
    for O, R, s in items: s = np.ones(3) * s; V.append((p.V * s) @ np.asarray(R).T + O); N.append(unit(p.N / s) @ np.asarray(R).T)
    k, m = len(items), len(p.V); return Part(name, np.concatenate(V), np.concatenate([p.F + i * m for i in range(k)]), np.concatenate([p.uv] * k), mat or p.mat, W or p.W, p.mod, dens, None, {a: np.concatenate([z] * k) for a, z in p.A.items()}, np.concatenate(N))
def spots(surf, rng, n, a, da, y, dy, lo, hi, tilt=.25, off=0.):
    """곡면 위에 흩뿌릴 자리: 서로 겹치지 않게 고른 scatter 용 items. 큰 것부터 놓는다"""
    out = []
    for s in np.sort(rng.uniform(0, 1, n) ** 1.6)[::-1]:
        s = lo + (hi - lo) * s
        for _ in range(12):
            O, R = frame(surf, a + rng.normal() * da, y + rng.normal() * dy, off)
            if all(np.linalg.norm(O - q[0]) > (s + q[2]) * .85 for q in out): out.append((O, axes(R[:, 2] + rng.normal(size=3) * tilt, roll=rng.uniform(0, 6)), s)); break
    return out
def smooth_ring(p, k=2):
    """몸을 재서 얻은 울퉁불퉁한 고리 길을 매끈한 타원으로(낮은 주파수 k 개만 남긴다). 팔찌, 발목 테에 쓴다"""
    F = np.fft.rfft(np.asarray(p, float), axis=0); F[k + 1:] = 0; return np.fft.irfft(F, len(p), axis=0)
def mixw(b, w0, w1, f=lambda v: ss(.25, .75, v)):
    """길이(v)를 따라 뼈가 바뀌는 가중치. 호스나 사슬처럼 두 부위를 잇는 것에 쓴다"""
    vec = lambda d: np.array([d.get(n, 0.) for n in b.names]); a, z = vec(w0), vec(w1); return lambda u, v: a * (1 - f(v))[..., None] + z * f(v)[..., None]
def thin(p, k):
    """삼각형을 k 배로 줄인다. 손가락처럼 원본이 촘촘한 부품에 쓴다"""
    o = obj('thin', p.V, p.F, uv=p.uv[p.F.ravel()]); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = k; m = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; m.calc_loop_triangles()
    V = np.array([v.co for v in m.vertices]); L = np.array([l.vertex_index for l in m.loops]); uv = np.array([q.uv for q in m.uv_layers[0].data]); T = np.array([t.loops for t in m.loop_triangles]); key, ix, inv = np.unique(np.c_[L, np.round(uv * 1e5).astype(int)], axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); v = L[ix]; X = V[v]
    from mathutils.kdtree import KDTree
    t = KDTree(len(p.V)); [t.insert(q, i) for i, q in enumerate(p.V)]; t.balance(); near = np.array([t.find(q)[1] for q in X]); wn = np.zeros((len(V), 3)); fn = np.cross(V[L[T[:, 1]]] - V[L[T[:, 0]]], V[L[T[:, 2]]] - V[L[T[:, 0]]]); [np.add.at(wn, L[T[:, i]], fn) for i in range(3)]
    q = Part(p.name, X, inv[T], uv[ix], p.mat, p.W[near] if isinstance(p.W, np.ndarray) else p.W, p.mod, p.dens, None, {a: z[near] for a, z in p.A.items()}, unit(wn)[v]); q.split = getattr(p, 'split', False); bpy.data.objects.remove(o); return q
def cull(p, by, reach=.07, keep=lambda V: np.zeros(len(V), bool)):
    """딱딱한 덮개(by) 바로 밑에 있어 보이지 않는 면을 뺀다. 덮개는 좌우 대칭이거나 p 와 같은 쪽이어야 한다"""
    t = [bvh(q.V, q.F) for q in by]; hit = np.array([any(k.ray_cast(Vector(v + n * .001), Vector(n), reach)[0] is not None for k in t) for v, n in zip(p.V, p.N)]) & ~keep(p.V); p.F = p.F[~hit[p.F].all(1)]; return p

# ───────────────────────── 몸에서 떼는 속층 ─────────────────────────
def thick(b, off=.010, relax=10, mat='canvas', foot_=.14, fold=.006, top=.47, dens=.8, k=.6):
    """두꺼운 옷: 몸 전체를 off 만큼 띄우고 근육 골을 고르게 편 뒤 주름을 잡는다. 얼굴이 보이는 빌런은 top=.56 으로 목까지 올리고 깃으로 끝을 덮는다. 돌려주는 값 [왼쪽, 오른쪽 사본]"""
    w = b.H['W']; c = [i for i, n in enumerate(b.H['names']) if n[:2] == 'wr' or n[0] == 'f' and n[1].isdigit()]; hand = w[:, c].sum(1); lo = b.H['floor'] + foot_
    q = skin.cut(b, lambda f: hand[f].mean() < .62 and lo < b.V[f][:, 1].mean() < top, off, mat, 'outfit', 'suit', relax=relax, dens=dens); X = q.V; w_ = fbm(X * [1, 1.7, 1], 11, 2, 3) - .5
    for J, r in (('elL', .10), ('knL', .12), ('anL', .10)): d = (X - b.B[J].p) @ b.B[J].R; w_ += .55 * np.exp(-(d[:, 1] / r) ** 2) * (np.hypot(d[:, 0], d[:, 2]) < .2) * sin(d[:, 1] / .052 * 2 * pi + 1.6 * sin(np.arctan2(d[:, 0], d[:, 2])))      # 관절에는 가로 주름
    mid = ss(.0, .03, X[:, 0]); q.V = X + q.N * (fold * w_ * mid)[:, None]; q = thin(q, k)
    inv = np.unique(np.round(q.V * 1e5).astype(int), axis=0, return_inverse=True)[1].ravel(); e, n = np.unique(np.sort(inv[q.F[:, [0, 1, 1, 2, 2, 0]]].reshape(-1, 2), 1), axis=0, return_counts=True)      # 가운데 터진 가장자리를 x=0 에 붙여 좌우 사본과 틈 없이 만나게 한다
    q.V[np.isin(inv, e[n == 1]) & (abs(q.V[:, 0]) < .03) | (abs(q.V[:, 0]) < .004), 0] = 0; q.N = _smooth(q); return [q, skin.flip(q, b)]
def _smooth(q):
    """UV 이음매에서도 끊기지 않는 법선"""
    key, inv = np.unique(np.round(q.V * 1e5).astype(int), axis=0, return_inverse=True); inv = inv.ravel(); n = np.zeros((len(key), 3)); f = np.cross(q.V[q.F[:, 1]] - q.V[q.F[:, 0]], q.V[q.F[:, 2]] - q.V[q.F[:, 0]]); [np.add.at(n, inv[q.F[:, i]], f) for i in range(3)]; N = unit(n)[inv]; e = abs(q.V[:, 0]) < 1e-4; N[e, 0] = 0; return unit(N)
HAND = {}
def mitts(b, off=.004, k=.42, mat='glove', dens=1.1):
    """두꺼운 장갑"""
    w = b.H['W']; c = [i for i, n in enumerate(b.H['names']) if n[:2] == 'wr' or n[0] == 'f' and n[1].isdigit()]; hand = w[:, c].sum(1)
    B = b.B; HAND['seg'] = [[B[f'f{i}{x}L'].p for x in 'abc'] for i in range(4)]; HAND['wr'] = B['wrL'].p; HAND['back'] = unit(np.mean([q[0] for q in HAND['seg']], 0) - grip(b, 'L')[0])
    q = thin(skin.cut(b, lambda f: hand[f].mean() > .45 and b.V[f][:, 0].mean() > .3, off, mat, 'outfit', 'glove', dens=dens), k); return [q, skin.flip(q, b)]
def boots(b, wide=1.2, long=1.08, sole=.045, mat='boot', k=.55, cap=None, base='rubber', lugs=15):
    """무거운 장화: 발 단면을 재서 만든 장화를 넓히고 밑창을 두껍게. cap 은 앞코 쇠, base 는 밑창의 재질, lugs 는 밑창 옆 돌기 수. 왼쪽만 돌려준다: [발등, 밑창 옆, 밑창 바닥, 웰트, (돌기), (앞코)]"""
    fl = b.H['floor']; L = foot(b); X = L[0].V; c = X.mean(0); w, e = np.linalg.eigh(np.cov((X - c)[:, [0, 2]].T)); d = e[:, 1] * np.sign(e[1, 1]); s = np.array([d[1], -d[0]])
    for p in L:
        q = p.V[:, [0, 2]] - c[[0, 2]]; p.V[:, [0, 2]] = c[[0, 2]] + np.outer(q @ d * long, d) + np.outer(q @ s * wide, s); h = p.V[:, 1] - fl; p.V[:, 1] = fl + np.where(h < .030, h * sole / .030, h + (sole - .030) * (1 - ss(.05, .16, h))); p.dens = .9
    v = L[0]; v.mat = mat; v.N = _smooth(v); v.A['shoe'] = np.ones(len(v.V)); L[1].mat = L[2].mat = base; E = L[1].V.reshape(4, 57, 3)[:, :-1]; n = np.roll(E[2], -1, 0) - np.roll(E[2], 1, 0); n = unit(np.stack([n[:, 2], 0 * n[:, 0], -n[:, 0]], -1)); n *= np.sign(np.sum(n * (E[2] - c), -1).mean()); out = [thin(v, k), thin(L[1], .5), L[2]]
    i = np.arange(0, 56, 2); out.append(sweep('welt', E[3][i] + n[i] * .001, [(-.0045, 0), (-.0035, .008), (.0035, .008), (.0045, 0)], 'welt', 'foot', 'outfit', up=n[i], closed=True, dens=.9))      # 갑피와 밑창 사이의 꿰맨 테
    if lugs:                                                                 # 밑창 옆으로 튀어나온 돌기. 간격이 고르게 길이로 나눈다
        y = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[E[1], E[1][:1]], axis=0), axis=1))]; t = np.interp((np.arange(lugs) + .5) / lugs * y[-1], y, np.arange(57)); g = lambda A: np.stack([np.interp(t, np.arange(57), np.r_[A[:, j], A[:1, j]]) for j in range(3)], -1); p, m = g(E[1]), unit(g(n)); p[:, 1] = np.maximum(p[:, 1], fl) + sole * .22
        out.append(bricks('lug', [(a - q * .003, np.stack([np.cross([0, 1., 0], q), [0, 1., 0], q], 1), (y[-1] / lugs * .58, sole * .46, .010)) for a, q in zip(p, m)], base, 'foot', bev=.30))
    if cap:                                                                  # 발등의 앞쪽 줄을 떠서 두께를 준다
        m = len(v.V) // 21; r = np.arange(m)[v.A['v'].reshape(m, 21)[:, 0] > .64]; Vt, Nt = v.V.reshape(m, 21, 3)[r], v.N.reshape(m, 21, 3)[r]; D = np.array([d[0], 0, d[1]]); Nt[-1] = D; ix = np.r_[0, 0, 0, np.arange(1, len(r))]; h = np.r_[-.002, .012, .015, np.full(len(r) - 1, .010)]; Xt = Vt[ix] + Nt[ix] * h[:, None, None] + D * np.r_[0, 0, .005, np.zeros(len(r) - 1)][:, None, None]; Xt[..., 1] = np.maximum(Xt[..., 1], fl + sole * .8)
        x = np.cumsum(np.r_[0, np.linalg.norm(np.diff(Xt[2], axis=0), axis=1)]); y = np.cumsum(np.r_[0, np.linalg.norm(np.diff(Xt[:, 10], axis=0), axis=1)]); U, Y = np.meshgrid(x - x[-1] / 2, y); k_ = (.25 + .75 * np.linalg.norm(Xt[:, 0] - Xt[:, -1], axis=-1) / np.linalg.norm(Xt[2, 0] - Xt[2, -1]))[:, None]; z = np.zeros(U.size)
        q = Part('toecap', Xt.reshape(-1, 3), grid(len(y), 21), np.stack([U * k_, Y], -1).reshape(-1, 2), cap, 'foot', 'outfit', 1., None, dict(u=(U / x[-1] + .5).ravel(), v=(Y / y[-1]).ravel(), su=U.ravel() + x[-1] / 2, sv=Y.ravel(), d=np.minimum(Y, 9.).ravel(), L=z + x[-1], H=z + y[-1] + .02)); out.append(thin(turn(q, Vt.mean((0, 1))), .6))
    return out
def noface(b):
    """얼굴이 완전히 가려지는 빌런용: 게임이 요구하는 m_head 를 정수리 조각만 남긴다. SKINSIZE = 64 와 함께 쓴다"""
    top = b.V[:13380, 1].max(); return [skin.cut(b, lambda f: b.V[f][:, 1].min() > top - .012, -.004, 'skin', 'head', 'head', half=False)]

# ───────────────────────── 손과 무기 ─────────────────────────
def _curl(b, S, g=.85):
    """게임이 주먹을 쥔 손가락 마디 위치(models.js drive 와 같은 계산). (4, 4, 3): 손가락마다 a b c 끝"""
    B = b.B; s = -1 if S == 'L' else 1; out = []
    for i in range(4):
        T, p = B['wr' + S].R, B['wr' + S].p; q = []
        for k, w in zip('abc', (g * .95 - .1, g * 1.05, g * .7)):
            x = B[f'f{i}{k}{S}']; par = x.parent; r0 = par.R.T @ x.R; p = p + T @ (par.R.T @ (x.p - par.p)); c, n = cos(s * w), sin(s * w); T = T @ np.array([[c, -n, 0], [n, c, 0], [0, 0, 1]]) @ r0; q.append(p)
            if k == 'b': L = np.linalg.norm(B[f'f{i}c{S}'].p - x.p)
        out.append(q + [p - T[:, 1] * L * .85])
    return np.array(out)
def grip(b, S='R', tilt=.22, out=0.):
    """주먹이 쥐는 자루: (중심, 틀(열: 옆, 자루 방향, 손끝 쪽), 손가락 뼈까지의 반지름. 자루는 그 0.6배 정도가 알맞다).
    자루 방향은 엄지 쪽이라 팔을 내리면 앞, 팔을 앞으로 뻗으면 위를 본다. tilt 만큼 손끝 쪽으로, out 만큼 몸 바깥쪽으로 기운다(라디안. out 은 긴 무기가 다리나 머리에 걸릴 때). 휘두르는 면은 둘째와 셋째 축이 만드는 면"""
    J = _curl(b, S); R = b.B['wr' + S].R; c = []; r = []
    for q in J:                                                             # 손가락마다 마디 넷을 지나는 원
        x = (q - q[0]) @ R[:, :2]; A = np.c_[2 * x, np.ones(4)]; s = np.linalg.lstsq(A, (x ** 2).sum(1), rcond=None)[0]; c.append(q[0] + R[:, :2] @ s[:2]); r.append(np.sqrt(s[2] + s[:2] @ s[:2]))
    c = np.array(c); ax = unit(c[0] - c[3]); ax = unit(ax * cos(tilt) - R[:, 1] * sin(tilt)); ax = unit(ax * cos(out) + R[:, 0] * (sin(out) if S == 'L' else -sin(out))); x = unit(np.cross(ax, -R[:, 1])); return c.mean(0), np.stack([x, ax, np.cross(x, ax)], 1), float(np.mean(r))
def haft(name, O, R, s0, s1, r, W, mat='iron', wrap='rope', sq=2., n=10, bands=(), band='iron', hold=.075):
    """무기 자루: grip 의 (O, R) 을 따라 s0 → s1. r 은 숫자나 v 함수, wrap 은 손잡이 감개, bands 는 테를 두를 위치(s)"""
    f = r if callable(r) else (lambda v: r + 0 * v); at = lambda s: O + R[:, 1] * s; v = lambda s: (s - s0) / (s1 - s0); L = [loft(name, [at(s) for s in np.linspace(s0, s1, 4)], f, mat, W, 'outfit', n, max(int((s1 - s0) / .12), 3), up=R[:, 2], sq=sq)]
    if wrap: k = float(f(np.array(v(0.)))); q = revolve(name + 'wrap', [(k * .9, -hold), (k * 1.24, -hold * .96), (k * 1.20, -hold * .3), (k * 1.20, hold * .3), (k * 1.24, hold * .96), (k * .9, hold)], O, R, wrap, W, 'outfit', 12); q.A['wrap'] = np.ones(len(q.V)); L.append(q)
    for i, s in enumerate(bands): k = float(f(np.array(v(s)))); L.append(revolve(f'{name}b{i}', [(k * .9, -.016), (k * 1.32, -.014), (k * 1.42, 0), (k * 1.32, .014), (k * .9, .016)], at(s), R, band, W, 'outfit', 12))
    return L
def fit(q, w):
    """단면을 1 로 두고 sc 로 실제 폭을 준 taper 의 그림 조각을 폭 w 에 맞춘다. 안 하면 폭 몇 미터짜리 조각이 텍스처 대부분을 차지해 나머지가 모두 흐려진다"""
    q.uv[:, 0] *= w; q.A['su'] = q.A['su'] * w; q.A['L'] = q.A['L'] * w; return q
def edge(name, pts, up, wide, th, mat, W, dens=1., fit=False):
    """날: pts 를 따라 폭이 wide(점마다의 배열, 또는 v 0~1 함수) 로 변하고 가운데 능선이 선 칼날. 낫, 곡도, 창날에 쓴다. 끝을 .02 로 두면 뾰족하다.
    fit=True 를 꼭 준다: 그림 조각의 폭을 실제 날 폭에 맞춘다(위 fit 참고)"""
    w = np.asarray(wide(loop(len(pts))) if callable(wide) else wide, float); q = taper(name, pts, up, blade(1., th), np.stack([w, np.sqrt(w / w.max())], -1), mat, W, 'outfit', dens)
    return globals()['fit'](q, w.max()) if fit else q
def links(name, path, up, pitch, W, k=2.2, mat='rust'):
    """굵은 사슬. path(t), up(t): t 0~1 → 점, 바깥 방향. 고리 하나가 48 삼각형이라 굵고 적게 쓴다. pitch 는 k * .019 쯤"""
    t = np.linspace(0, 1, 200); p = path(t); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); n = max(2, int(L[-1] / pitch)); c = np.interp((np.arange(n) + .5) / n * L[-1], L, t); O = path(c); D = unit(path(clamp(c + .004)) - path(clamp(c - .004))); U = up(c); U = unit(U - np.sum(U * D, -1, keepdims=True) * D); S = np.cross(D, U)
    a = np.radians([0, 52, 128, 180, 232, 308]); q = np.stack([sin(a) * .0074 * k, cos(a) * .0122 * k, 0 * a], -1); base = sweep('l', q, [(.0030 * k * cos(x), .0030 * k * sin(x)) for x in np.arange(4) * pi / 2 + pi / 4], mat, W, 'outfit', up=np.repeat([[0, 0, 1.]], 6, 0), closed=True, dens=.9)
    it = []
    for i in range(n): f = np.radians(40 if i % 2 else -40); s = S[i] * cos(f) + U[i] * sin(f); it.append((O[i], np.stack([s, D[i], np.cross(s, D[i])], 1), 1.))
    return scatter(name, base, it)

# ───────────────────────── 금속 장식 ─────────────────────────
def lathe(prof, O=(0, 0, 0)):
    """돌림 곡면 지도 f(a, y, o): 투구나 통 위에 장식을 얹을 때 쓴다. prof [(반지름, 높이)] 는 아래에서 위로"""
    p = spline(np.asarray(prof, float), np.linspace(0, 1, 400)); O = np.asarray(O, float); d = np.gradient(p, axis=0); n = unit(np.stack([d[:, 1], -d[:, 0]], -1))
    def f(a, y, o=0):
        a, y, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float), np.asarray(o, float)); g = lambda q: np.interp(y, p[:, 1], q); r = g(p[:, 0]) + g(n[:, 0]) * o; return np.stack([sin(a) * r, y + g(n[:, 1]) * o, cos(a) * r], -1) + O
    return f
def studs(name, P, N, r, mat, W, kind='rivet'):
    """줄지어 박힌 못. P, N: 위치와 바깥 방향 (n, 3). kind: rivet 둥근 못, nut 육각 너트, wing 나비너트"""
    f = {'rivet': ([(1., -.15), (.80, .55), (.0003, .85)], 6), 'nut': ([(1., -.2), (1., .72), (.72, .98), (.0003, 1.05)], 6), 'wing': ([(1., -.2), (.9, .6), (.55, .9), (.5, 1.7), (.0003, 1.8)], 6)}[kind]
    base = revolve('stud', [(a * r, y * r) for a, y in f[0]], np.zeros(3), np.eye(3), mat, W, 'outfit', f[1], dens=1.2); it = [(p, axes(n), 1.) for p, n in zip(P, N)]; out = [scatter(name, base, it)]
    if kind == 'wing': out.append(bricks(name + 'w', [(p + unit(n) * r * 1.35, axes(n, roll=i * 1.1)[:, [0, 2, 1]] * [1, -1, 1], (2.9 * r, .62 * r, 1.3 * r)) for i, (p, n) in enumerate(zip(P, N))], mat, W))
    return out
def bricks(name, items, mat, W, bev=.18, dens=1.):
    """모서리를 깎은 상자(뒷면 없음). items: [(뒷면 중심, 틀(옆, 위, 바깥), (너비, 높이, 두께))]. 크기가 같으면 그림을 나눠 쓴다"""
    def box(z):
        w, h, d = z[0] / 2, z[1] / 2, z[2]; e = min(z) * bev; o = [(-w, -h), (w, -h), (w, h), (-w, h)]; i = [(x - np.sign(x) * e, y - np.sign(y) * e) for x, y in o]; q = [[(*p, d) for p in i]]
        for k in range(4): a, b_ = o[k], o[(k + 1) % 4]; c, e_ = i[k], i[(k + 1) % 4]; q += [[(*a, d - e), (*b_, d - e), (*e_, d), (*c, d)], [(*a, 0), (*b_, 0), (*b_, d - e), (*a, d - e)]]
        V, N, uv, x0 = [], [], [], 0.
        for f in q: f = np.array(f); n = unit(np.cross(f[1] - f[0], f[2] - f[0])); u = unit(f[1] - f[0]); t = np.cross(n, u); p = np.stack([(f - f[0]) @ u, (f - f[0]) @ t], -1); p[:, 0] += x0 - p[:, 0].min(); x0 = p[:, 0].max() + .006; V.append(f); N += [n] * 4; uv.append(p)
        F = np.concatenate([[[4 * k, 4 * k + 1, 4 * k + 2], [4 * k, 4 * k + 2, 4 * k + 3]] for k in range(9)]); d_ = np.full(36, e * .3); d_[:4] = e * .5; return Part(name, np.concatenate(V), F, np.concatenate(uv), mat, W, 'outfit', dens, None, dict(d=d_, u=np.tile([0, 1, 1, 0], 9) * 1., v=np.tile([0, 0, 1, 1], 9) * 1., face=np.r_[np.ones(4), np.zeros(32)]), np.array(N))
    return scatter(name, box(items[0][2]), [(O, R, np.asarray(z, float) / np.asarray(items[0][2], float)) for O, R, z in items])
def disc(name, O, R, r, bulge, mat, W, n=22, dens=1.6, rows=(1., .72, .4, 0)):
    """평평한 그림을 입히는 볼록한 원판. 재질 계산에서 c['px'], c['py'](-1~1) 로 그린다. R 은 frame 틀(옆, 위, 바깥)"""
    p = revolve(name, [(max(r * k, 3e-4), bulge * (1 - k * k)) for k in rows], np.zeros(3), rv(np.eye(3)), mat, W, 'outfit', n, dens); p.A['px'], p.A['py'] = p.V[:, 0] / r, p.V[:, 1] / r; p.uv = p.V[:, :2].copy(); p.V, p.N = p.V @ R.T + O, p.N @ R.T; return p
def porthole(name, O, R, r, W, mat='brass', lens='lens', bars=0, nuts=8, n=26, deep=.02):
    """둥근 창: 두꺼운 테, 볼록 유리, 너트, 보호 창살(bars 0, 1 세로, 2 십자)"""
    A = rv(R); k = r / .06; L = [revolve(name + 'rim', [(r * 1.30, -deep), (r * 1.36, 0), (r * 1.33, .007 * k), (r * 1.12, .009 * k), (r * 1.08, .017 * k), (r * .99, .017 * k), (r * .93, .008 * k), (r * .93, -.004 * k)], O, A, mat, W, 'outfit', n), disc(name + 'lens', O + R[:, 2] * -.001 * k, R, r * .96, .011 * k, lens, W, n - 4)]
    if nuts: a = (np.arange(nuts) + .5) / nuts * 2 * pi; d = cos(a)[:, None] * R[:, 0] + sin(a)[:, None] * R[:, 1]; L += studs(name + 'nut', O + d * r * 1.22 + R[:, 2] * .008 * k, np.repeat(R[:, 2][None], nuts, 0), .0085 * k ** .5, mat, W, 'nut')
    for i in range(bars):
        t = np.linspace(-1, 1, 9); s = R[:, 1 - i]; p = O + np.outer(t * r * 1.06, s) + np.outer((.012 + .016 * np.sqrt(clamp(1 - t ** 2))) * k, R[:, 2]); L.append(sweep(f'{name}bar{i}', p, rod(.0062 * k, 6), mat, W, 'outfit', up=np.repeat(R[:, 2][None], 9, 0)))
    return L
def rim(name, P, up, r, mat, W, closed=True, k=6):
    """판의 가장자리를 도는 굵은 테"""
    return sweep(name, P, rod(r, k), mat, W, 'outfit', up=up, closed=closed, dens=.8)
def tank(name, O, r, h, W, mat='paint', cap='brass', R=np.eye(3), n=16, bands=(.24, .74)):
    """산소통, 독약 통: 둥근 위아래, 두 줄 테, 목과 밸브 손잡이. O 는 바닥 중심"""
    U = R[:, 1]; L = [revolve(name, [(.0004, 0), (r * .62, .002), (r * .92, r * .22), (r, r * .55), (r, h - r * .75), (r * .90, h - r * .32), (r * .60, h - r * .06), (r * .30, h)], O, R, mat, W, 'outfit', n), revolve(name + 'neck', [(r * .40, -.006), (r * .42, .012), (r * .24, .018), (r * .24, .044), (r * .34, .046), (r * .34, .062), (.0004, .064)], O + U * h, R, cap, W, 'outfit', 10)]
    for i, k in enumerate(bands): L.append(revolve(f'{name}band{i}', [(r * .97, -.017), (r * 1.06, -.015), (r * 1.06, .015), (r * .97, .017)], O + U * h * k, R, cap, W, 'outfit', n))
    return L
def hose(name, pts, r, W, mat='hose', n=8, m=14, ends='brass', up=(0, 0, 1)):
    """주름 호스와 양 끝의 물림쇠. 굴곡은 텍스처로 새긴다. W 에 mixw(b, {'chest': 1}, {'head': 1}) 를 주면 두 부위를 잇는다"""
    P = np.asarray(pts, float); L = [loft(name, P, r, mat, W, 'outfit', n, m, up=up)]
    if ends:
        for i, (a, c) in enumerate(((0., .06), (1., .94))):
            p, q = spline(P, np.array([a]))[0], spline(P, np.array([c]))[0]; w = W if isinstance(W, dict) else (lambda u, v, a=a: W(u, 0 * v + a)); f = sheet(f'{name}e{i}', (lambda e: lambda u, v: e(u * 2 * pi, v, 0))(lathe_on(p, axes(q - p), [(r * 1.1, -.004), (r * 1.45, 0), (r * 1.45, .024), (r * 1.1, .030)])), loop(n + 3), loop(4), ends, w, 'outfit', back=False, hem=(0, 0, 0, 0))[0]; L.append(turn(f, (p + q) / 2))
    return L
def lathe_on(O, R, prof):
    """기울어진 회전면 f(각, 0~1, 바깥). hose 의 물림쇠가 쓴다"""
    p = np.asarray(prof, float)
    def f(a, v, o=0): t = clamp(v) * (len(p) - 1); r = np.interp(t, np.arange(len(p)), p[:, 0]); y = np.interp(t, np.arange(len(p)), p[:, 1]); return np.stack([sin(a) * r, y, cos(a) * r], -1) @ np.asarray(R).T + O
    return f

# ───────────────────────── 자라난 것: 따개비, 뿔, 결정, 가시, 띠풀 ─────────────────────────
def barnacles(name, items, W, mat='barnacle', r=.02):
    return scatter(name, revolve('b', [(r, -.25 * r), (.84 * r, .45 * r), (.50 * r, 1.0 * r), (.30 * r, .55 * r)], np.zeros(3), np.eye(3), mat, W, 'outfit', 6, dens=1.6), [(O, R, s / r) for O, R, s in items])
def crystal(name, items, W, mat='crystal', n=5, tip=.38, dens=1.):
    """각진 결정(얼음, 별 조각). items 의 배율은 (너비, 높이, 너비). 면마다 법선이 갈라져 각이 산다"""
    a = np.arange(n) / n * 2 * pi; r = lambda i: 1 + .16 * sin(i * 2.4); q = lambda i, y, k: np.array([sin(a[i % n]) * r(i % n) * k, y, cos(a[i % n]) * r(i % n) * k]); V, N, uv, x = [], [], [], 0.
    for i in range(n):
        A, B, C_, D, T = q(i, -.12, .82), q(i + 1, -.12, .82), q(i + 1, 1 - tip, 1.), q(i, 1 - tip, 1.), np.array([.1, 1., .06])
        for t in ((A, B, C_), (A, C_, D), (D, C_, T)): V += t; m = unit(np.cross(t[1] - t[0], t[2] - t[0])); N += [m] * 3
        w = np.linalg.norm(B - A) * .05; uv += [(x, 0), (x + w, 0), (x + w, .15), (x, 0), (x + w, .15), (x, .15), (x, .15), (x + w, .15), (x + w / 2, .22)]; x += w + .004
    V, N, uv = np.array(V), np.array(N), np.array(uv); f = np.sum(N * (V - [0, .4, 0]), 1) < 0; assert not f.any(); k = np.repeat(np.arange(n), 9) / n; return scatter(name, Part('c', V, np.arange(len(V)).reshape(-1, 3), uv, mat, W, 'outfit', dens, None, dict(d=np.full(len(V), .05), u=k, v=V[:, 1].copy()), N), items)
def horn(name, pts, r, mat, W, n=7, m=7, up=(0, 0, 1), pw=.75, ribs=0., dens=1.):
    """뿔, 산호 가지, 가시: 길을 따라 가늘어진다"""
    return loft(name, pts, lambda v: r * (1 - v) ** pw * (1 + ribs * sin(v * 40)) + .0012, mat, W, 'outfit', n, m, up=up, dens=dens)
def ribbon(name, pts, side, wide, mat, W, n=10, wave=.012, th=.004, seed=0, dens=.8):
    """해초, 덩굴 잎, 찢긴 끈: 물결치는 납작한 띠. side: 폭 방향"""
    P = np.asarray(pts, float); S = unit(np.asarray(side, float))
    def f(u, v): c = spline(P, v); t = unit(spline(P, clamp(v + .02)) - spline(P, clamp(v - .02))); s = unit(S - np.sum(S * t, -1, keepdims=True) * t); m = np.cross(t, s); w = wide * (.25 + .75 * ss(0, .18, v)) * (1 - .86 * ss(.55, 1, v)); return c + s * ((u - .5) * w)[..., None] + m * (wave * ss(0, .3, v) * sin(v * 9 + seed) + wave * .7 * (abs(2 * u - 1) ** 2) * sin(v * 23 + seed * 2 + 3 * (u > .5)))[..., None]
    return sheet(name, f, loop(4), loop(n), mat, W, 'outfit', th, back=True, dens=dens)

# ───────────────────────── 천 ─────────────────────────
def hang(T, name, parent, top, out, drop, mat, nu=14, nv=9, flare=.16, fold=.03, waves=3., off=.0, wide=0., th=.006, seed=0., W=None, dens=.8):
    """늘어진 천(치맛자락, 앞치마, 망토, 깃발). T 는 캐릭터의 TAILS 이고 옷자락 뼈를 함께 등록한다.
    top(u) → 윗단 점, out(u) → 바깥 방향, drop(u) → 길이(찢긴 밑단은 여기서 울퉁불퉁하게). 부모 뼈는 회전 없는 뼈만: pelvis spine chest neck head clL clR"""
    def f(u, v): d = drop(u) * v; o = unit(np.asarray(out(u), float) * [1, 0, 1]); s = np.stack([o[..., 2], 0 * u, -o[..., 0]], -1); return top(u) + np.array([0, -1., 0]) * d[..., None] + o * (off + .010 * ss(0, .08, d) + flare * d ** 1.15 + fold * d ** .8 * sin(u * waves * 2 * pi + seed))[..., None] + s * ((u - .5) * wide * d)[..., None]
    m = f(np.array([.5]), np.array([0.]))[0]; z = f(np.array([.5]), np.array([1.]))[0]; lo = min(f(loop(9), np.ones(9))[:, 1]); z = m + (z - m) * (m[1] - lo) / (m[1] - z[1]); T.append((name, parent, m, z)); return sheet('cloth_' + name, f, loop(nu + 1), np.r_[0, .04, np.linspace(.13, .95, max(nv - 3, 2)), 1], mat, W or 'tail:' + name, 'outfit', th, back=True, dens=dens)

def tailbones(b, n):
    """자락 뼈 t0 … t(n-1) 를 가중치 배열에 쓸 수 있게 한다(drape 용). build(b) 의 첫 줄에서 한 번 부른다"""
    q = [f't{i}_{k}' for i in range(n) for k in range(3)]; b.ix.update({x: len(b.names) + i for i, x in enumerate(q)}); b.names += q; b.W = np.concatenate([b.W, np.zeros((len(b.W), len(q)))], 1)
def drape(b, parts, tail, S, share):
    """무릎 아래까지 오는 긴 자락의 가중치: 자락 뼈와 그쪽(S) 다리 뼈를 share(V) 만큼 섞는다. 걷거나 무릎을 들어도 다리가 천을 뚫지 않는다. tail 은 TAILS 의 한 줄"""
    name, par, a, z = tail; ky = b.B['knL'].p[1]
    for p in parts:
        V = p.V; W = np.zeros((len(V), len(b.names))); y = clamp((a[1] - V[:, 1]) / (a[1] - z[1])); s0 = ss(0, .14, y); k = y * 3; w0 = clamp(1 - ss(.55, 1.45, k)); w2 = ss(1.55, 2.45, k); g = share(V) * s0; kn = ss(-.10, .08, ky - V[:, 1])
        for n, w in ((par, 1 - s0), (name + '_0', (s0 - g) * w0), (name + '_1', (s0 - g) * (1 - w0 - w2)), (name + '_2', (s0 - g) * w2), ('hip' + S, g * (1 - kn)), ('kn' + S, g * kn)): W[:, b.ix[n]] += w
        p.W = W
    return parts
def drape2(b, parts, tail, share):
    """양다리에 걸친 자락(뒤판 등)의 drape: 왼쪽 반은 왼다리, 오른쪽 반은 오른다리를 따르고 가운데에서 이어진다"""
    q = parts if isinstance(parts, (list, tuple)) else [parts]; drape(b, q, tail, 'L', share); L = [p.W for p in q]; drape(b, q, tail, 'R', share)
    for p, w in zip(q, L): k = ss(-.15, .15, p.V[:, 0])[:, None]; p.W = p.W * (1 - k) + w * k
    return parts

# ───────────────────────── 검은 심장회 문양 ─────────────────────────
def _heart(t): return np.stack([.94 * sin(t) ** 3, (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) / 17 + .12], -1)
def heart(name, O, R, r, W, mat='brass'):
    """검은 심장 문양: 옻칠한 검은 심장, 금속 테, 갈라진 틈의 속성 빛. R 은 frame 틀(옆, 위, 바깥). 열 명 모두 갑옷 가슴이나 띠에 하나씩 단다"""
    f = lambda u, v: (lambda h, k: O + r * (h[..., :1] * k * R[:, 0] + h[..., 1:] * k * R[:, 1]) + (r * .34 * np.sqrt(clamp(1 - k ** 2)) + r * .04) * R[:, 2])(_heart(u * 2 * pi), (1 - v)[..., None])
    p = turn(sheet(name, f, loop(25), np.array([0, .10, .28, .52, .78, .97]), 'heart', W, 'outfit', back=False, hem=(0, 0, 0, 0), dens=1.8)[0], O - R[:, 2] * r); q = (p.V - O) @ R; p.uv = q[:, :2].copy(); p.A['px'], p.A['py'] = q[:, 0] / r, q[:, 1] / r
    t = np.linspace(0, 2 * pi, 30, endpoint=False); h = _heart(t); return [p, rim(name + 'rim', O + r * 1.05 * (h[:, :1] * R[:, 0] + h[:, 1:] * R[:, 1]) + R[:, 2] * r * .05, np.repeat(R[:, 2][None], 30, 0), r * .13, mat, W)]

# ───────────────────────── 재질 ─────────────────────────
rgb = lambda *c: np.array(c, float)
mix = lambda a, b, t: a * (1 - np.clip(t, 0, 1)[..., None]) + b * np.clip(t, 0, 1)[..., None]
def cells(P, f, seed=0):
    """보로노이 칸: (칸 벽까지의 거리 0~, 칸마다 다른 수 0~1, 칸 가운데까지의 거리). 가죽 결, 비늘, 기공, 조각난 판에 쓴다"""
    q = np.asarray(P, float) * f + seed * 7.31; i = np.floor(q).astype(np.int64); a = np.full(len(q), 9.); b = a.copy(); w = np.zeros(len(q))
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1):
                j = i + [x, y, z]; o = np.stack([_h(j[:, 0] + k, j[:, 1], j[:, 2] + 7 * k) for k in (0, 31, 67)], -1); r = np.linalg.norm(j + .15 + .7 * o - q, axis=1); n = r < a; b = np.where(n, a, np.minimum(b, r)); w = np.where(n, o[:, 0], w); a = np.where(n, r, a)
    return b - a, w, a
def stroke(x, y, *lines):
    """꺾은선들까지의 거리. 낙인, 새긴 문자, 주조 표식을 그릴 때 쓴다. lines: [(x, y), …] 여러 개. x, y 와 같은 단위"""
    d = np.full(np.shape(x), 9.)
    for q in lines:
        for (ax, ay), (bx, by) in zip(q, q[1:]): t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / max((bx - ax) ** 2 + (by - ay) ** 2, 1e-12)); d = np.minimum(d, np.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)))
    return d
def tailor(q, c, b, tint, w=.0045):
    """몸에 붙는 옷(thick)에 재단선을 넣는다: 다리 바깥과 팔 위를 따라 내려가는 솟은 솔기와 양옆 두 줄 박음질"""
    P = c['P']; X = P * [1, 1, 1]; X[..., 0] = abs(X[..., 0]); s, t, T = np.full(len(P), 9.), np.zeros(len(P)), np.asarray(tint, float)
    for J, L in (('hipL', mh.TH), ('knL', mh.SH), ('shL', mh.UA), ('elL', mh.FA)): d = (X - b.B[J].p) @ b.B[J].R; k = (d[..., 0] > 0) & (d[..., 1] < .02) & (d[..., 1] > -L) & (np.hypot(d[..., 0], d[..., 2]) < .21) & (abs(d[..., 2]) < s) & ((X[..., 0] > .24) | (J[0] in 'hk')); s, t = np.where(k, abs(d[..., 2]), s), np.where(k, d[..., 1], t)
    g = np.exp(-(s / w) ** 2); st = np.exp(-((s - .0125) / .0032) ** 2) * ss(.25, .45, np.mod(t / .021, 1)); q['h'] = q['h'] + .0030 * g + .0018 * st - .0014 * np.exp(-((s - .0125) / .006) ** 2); q['col'] = mix(mix(q['col'], T * .55, np.exp(-((s - .007) / .003) ** 2) * .7), T * 2.3 + .04, st * .75); return q
def scratch(P, N, seed=0):
    """긁힌 자국 0~1: 곧고 양 끝이 가는 금을 면마다 세 방향으로 드문드문 긋는다"""
    r = np.zeros(len(P))
    for k in range(3):
        m = np.nonzero(abs(N[:, k]) > .55)[0]; x, y = P[m, (k + 1) % 3], P[m, (k + 2) % 3]; w = ss(.55, .72, abs(N[m, k]))
        for n, t in enumerate((.5, 1.9, -.75)):
            a, b = (x * cos(t) + y * sin(t)) / .15, (y * cos(t) - x * sin(t)) / .032; j = np.floor(b).astype(np.int64); a = a + _h(j, 5 * n + k, seed); i = np.floor(a).astype(np.int64); h = [_h(i, j, 11 * q + 3 * n + k + seed) for q in range(4)]; u = a - i
            line = abs(b - j - .3 - .4 * h[0] - (h[1] - .5) * .5 * (u - .5)) * .032; r[m] = np.maximum(r[m], w * (h[2] > .74) * ss(.0030, .0012, line) * ss(.5 * h[3], .5 * h[3] + .12, u) * ss(.98, .80, u))
    return r
def border(c):
    """판의 가장자리를 따라 잰 거리와 그 변의 길이. 판(panel, sheet)이 아니면 둘째가 0"""
    a, b = np.minimum(c['su'], c['L'] - c['su']), np.minimum(c['sv'], c['H'] - c['sv']); k = a < b; return np.where(k, c['sv'], c['su']), np.where(k, c['H'], c['L']) * (abs(np.minimum(a, b) - c['d']) < .004) * (abs(c['d'] - .01) > 1e-6)
def rivets(c, gap=.055, at=.0115, r=.0062):
    """판의 가장자리를 따라 박힌 못을 그림으로: (돔 높이 0~1, 둘레의 그늘 0~1)"""
    t, L = border(c); n = np.maximum(np.round(L / gap), 1); p = np.maximum(L / n, 1e-3); q = np.hypot(c['d'] - at, (np.mod(t / p, 1) - .5) * p); k = (L > gap * 1.5) & (np.minimum(c['L'], c['H']) > .055); return np.sqrt(clamp(1 - (q / r) ** 2)) * k, np.exp(-((q - r * 1.25) / (r * .35)) ** 2) * k
def metal(c, base=.3, tint=(1, 1, 1), edge=.75, rough=.36, rust=0., verd=0., paint=None, chip=.5, salt=0., border=True, dent=1., rivet=0., scr=.6):
    """금속 하나로 모두: base 밝기, tint 색, edge 닳은 모서리 밝기, rust 녹(0~1), verd 푸른 녹, paint 칠 색(chip 만큼 벗겨짐), salt 소금기, rivet 가장자리 못의 간격(m, 0 이면 없음), scr 긁힘"""
    P, d, ao = c['P'], c['d'], c['ao']; T = np.asarray(tint, float); n1 = fbm(P, 15, 4, 1); n2 = fbm(P, 5, 3, 5); n3 = fbm(P, 75, 2, 8); run = fbm(P * [24, 5.5, 24], 1., 3, 11)      # run 은 흘러내린 물때
    e = d + (n1 - .5) * .018 + (n3 - .5) * .012; wear = np.maximum(ss(.0080, .0030, e), .40 * ss(.017, .002, e)) * ss(.25, .6, ao); scar = scratch(P, c['N'], 3) * scr; g_, w_, a_ = cells(P, 46, 3); pit = ss(.34, .16, a_ / (.5 + w_)) * (w_ > .55) * ss(.44, .58, n1)      # 이가 빠진 모서리, 긁힘, 주물 기공
    col = (base * (.70 + .44 * n2 + .20 * (n3 - .5)) * (1 - .45 * pit))[..., None] * T; r = rough + .26 * (n1 - .5) + .10 * (n3 - .5) + .18 * pit; mt = np.ones(d.shape); h = .0016 * dent * (fbm(P, 20, 3, 2) - .5) + .0004 * (n3 - .5) - .0008 * pit - .0004 * scar; wear = np.maximum(wear, .55 * scar)
    if paint is not None: k = ss(1.06 - chip, .94 - chip, .55 * n1 + .25 * n3 + .20 * ss(.03, .0, d) + .12 * (run - .5)); col = mix(col, np.asarray(paint, float) * (.62 + .55 * n2 + .35 * (run - .5))[..., None], k); mt = mt * (1 - .92 * k); r = lerp(r, .46 + .2 * (n1 - .5), k); h = h + .0012 * k; wear = wear * .8
    if rust:
        k = ss(1.02 - rust * .75, 1.22 - rust * .75, .55 * n1 + .30 * run + .30 * n2 + .35 * (1 - ao)); f = fbm(P, 42, 4, 21); q = mix(mix(rgb(.105, .036, .016) + 0 * P, rgb(.255, .088, .026), ss(.30, .58, f)), rgb(.42, .185, .060), ss(.58, .80, f)); col = mix(col, q, k); r = lerp(r, .86, k); mt = mt * (1 - .82 * k); h = h + (.0034 * (f - .5) - .0014 * ss(.62, .75, fbm(P, 26, 3, 33))) * k; wear = wear * (1 - .45 * k)
    if verd: k = ss(.98 - verd * .6, 1.22 - verd * .6, .55 * n1 + .45 * run + .55 * (1 - ao) + .15 * n3); col = mix(col, rgb(.085, .255, .205) * (.7 + .7 * n3)[..., None], k * .92); r = lerp(r, .80, k); mt = mt * (1 - .8 * k); h = h + .0008 * k
    col = mix(col, edge * (T * .75 + .25), wear * .85); r = r - .12 * wear; mt = np.maximum(mt, wear * .9); dark = clamp((.52 - ao) * 1.8 + .55 * ss(.86, .50, ao + (n1 - .5) * .5) * ss(.38, .62, run)) * (.6 + .8 * n1); col = mix(col, rgb(.020, .018, .016), dark); r = r + .3 * dark
    if salt: k = salt * ss(.62, .80, fbm(P, 24, 4, 44) * .7 + .3 * run + .12 * (1 - ao)); col = mix(col, rgb(.55, .56, .53), k * .7); r = lerp(r, .9, k); mt = mt * (1 - .8 * k)
    if border: big = np.minimum(c['L'], c['H']) > .07; g = np.exp(-((d - .021) / .0032) ** 2) * big; h = h - .0024 * g + .0016 * big * ss(.020, .015, d); col = mix(col, rgb(.02, .018, .016), g * .7); lip = np.exp(-((d - .0155) / .0022) ** 2) * big; col = mix(col, edge * (T * .75 + .25), lip * .35 * ss(.4, .6, n1 + .3 * n3))
    if rivet: q, g = rivets(c, rivet); h = h + .0030 * q; col = mix(col, rgb(.02, .018, .016), g * .65); col = mix(col, edge * .75 * (T * .75 + .25), ss(.55, .95, q) * .6)
    return dict(col=np.maximum(col, 0), rough=clamp(r, .16, 1), metal=clamp(mt), h=h)
def weave(c, p=.0105):
    """씨실과 날실 0~1. 펼친 그림이 없는 몸 옷은 면이 보는 쪽으로 좌표를 고른다"""
    P, N = c['P'], abs(c['N']); k = c['H'] > 0; x = np.where(N[..., 0] > N[..., 2], P[..., 2], P[..., 0]); y = np.where(N[..., 1] > .8, P[..., 2], P[..., 1]); a, b = np.where(k, c['su'], x) / p, np.where(k, c['sv'], y) / p; q = np.mod(np.floor(a) + np.floor(b), 2) < 1; return np.where(q, sin(pi * np.mod(a, 1)), sin(pi * np.mod(b, 1)))
def cloth(c, tint, rough=.9, wet=None, salt=0., amp=1., hem=True, wear=1., thread=1.):
    """두꺼운 천과 캔버스. wet (위, 아래 높이): 아래로 갈수록 젖어 검다. thread 는 올의 세기"""
    P, d, ao = c['P'], c['d'], c['ao']; T = np.asarray(tint, float); n1 = fbm(P, 9, 4, 2); n2 = fbm(P, 38, 3, 6); n3 = fbm(P, 150, 2, 9); fold = 1 - abs(fbm(P * [1, 1.7, 1], 13, 3, 12) * 2 - 1); cr = ss(.62, .92, fold)
    w = weave(c) * thread; tide = fbm(P, 6.5, 4, 19); ring_ = ss(.500, .530, tide) * ss(.580, .535, tide)      # 마른 물 얼룩의 진한 테
    col = T * (.64 + .52 * n1 + .22 * (n3 - .5) + .20 * (w - .6 * thread) - .20 * ring_)[..., None]; col = mix(col, T * 1.75 + .025, cr * (.30 + .35 * n2) * wear); h = amp * (.0050 * fold + .0010 * (n3 - .5) + .0016 * n2) + .0007 * w; r = rough + .08 * (n2 - .5)
    if hem: e = ss(.020, .002, d + (n2 - .5) * .02); col = mix(col, T * .42, e * .7); g = np.exp(-((d - .024) / .004) ** 2); s = ss(.3, .45, np.mod((c['su'] + c['sv']) / .022, 1)); h = h - .002 * g + .0022 * g * s; col = mix(col, T * 2.2 + .04, g * s * .75)
    if wet: k = ss(wet[0], wet[1], P[..., 1] + (n1 - .5) * .22); col = col * (1 - .62 * k)[..., None]; r = r - .30 * k
    if salt: y = P[..., 1] + (n1 - .5) * .16 - (wet[0] + wet[1]) / 2 if wet else 9 + 0 * n1; k = salt * np.maximum(np.exp(-(y / .035) ** 2) * ss(.30, .55, n2), .8 * ss(.60, .78, fbm(P, 17, 4, 44)) * ss(.35, .8, fold)); col = mix(col, rgb(.50, .49, .44), k * .62); r = lerp(r, .95, k)
    col = col * (.35 + .65 * ss(.12, .85, ao))[..., None]; return dict(col=np.maximum(col, 0), rough=clamp(r, .3, 1), metal=0 * d, h=h)
def _shoe(c, col, h, r, T):
    """장화 발등: 뒤축 덧댐과 앞코의 두 줄 솔기, 가운데 혀와 끈, 발볼의 접힌 주름"""
    k = c['shoe'] > .5; u, v = c['u'] - .5, c['v']; a = abs(u); seam = lambda f, w: np.exp(-(f / w) ** 2); f = np.minimum(abs(v - .265 - .30 * (.5 - a) ** 2), abs(v - .660 + .20 * a ** 2)); s = ss(.25, .45, np.mod(a * 34, 1)); g = np.maximum(seam(f, .0085), seam(a - .085 - .05 * ss(.62, .40, v), .010) * (v > .30) * (v < .645))
    f2 = f - .020; st = seam(f2, .007) * s; h = h + k * (-.0022 * g + .0016 * st + .0016 * ss(.0, .02, f) * ss(.05, .02, f)); col = mix(col, T * .22, g * k * .85); col = mix(col, T * 3.2 + .05, st * k * .8)
    t = (v - .34) / .062; i = np.floor(t); y = np.mod(t, 1) - .5; on = k & (i >= 0) & (i < 5) & (a < .135); lace = np.maximum(ss(.19, .10, abs(y - u * 3.2)), ss(.19, .10, abs(y + u * 3.2))) * on; eye = ss(.36, .22, np.hypot(y, (a - .125) * 16)) * (k & (i >= 0) & (i < 5)); col = mix(col, T * 2.2 + .035, lace); h = h + .0040 * lace + .0025 * eye; col = mix(col, rgb(.30, .24, .15), eye); r = lerp(r, .40, eye)
    b = k * np.exp(-((v - .60) / .035) ** 2) * sin(v * 330) * (1 - lace); return col * (1 + .25 * b)[..., None], h + .0016 * b, r
def _glove(P, N, col, h, r, T):
    """장갑: 마디의 접힌 줄, 손등의 솟은 솔기 넷, 주먹 마디 덧댐"""
    X = P * [1, 1, 1]; X[..., 0] = abs(X[..., 0]); M = N * [1, 1, 1]; M[..., 0] = N[..., 0] * np.where(P[..., 0] < 0, -1, 1); up = ss(-.05, .45, M @ HAND['back']); cr, pad, rib = (np.zeros(len(P)) for _ in range(3))
    for q in HAND['seg']:
        for j in (1, 2): t = (X - q[j]) @ unit(q[j] - q[j - 1]); near = np.linalg.norm(X - q[j], axis=1) < .024; cr = np.maximum(cr, near * (np.exp(-(t / .0032) ** 2) + .6 * np.exp(-((abs(t) - .0085) / .0026) ** 2)))
        pad = np.maximum(pad, ss(.0215, .0175, np.linalg.norm(X - q[0], axis=1)) * up); a, z = q[0], lerp(q[0], HAND['wr'], .72); t = clamp((X - a) @ (z - a) / ((z - a) @ (z - a))); rib = np.maximum(rib, np.exp(-(np.linalg.norm((X - a - np.outer(t, z - a)) - np.outer((X - a - np.outer(t, z - a)) @ HAND['back'], HAND['back']), axis=1) / .0040) ** 2) * up * (t > .16) * (t < .98))
    e = pad * (1 - pad) * 4; col = mix(col, T * .25, cr * .75); col = mix(col, T * 1.9 + .012, np.maximum(rib * .55, pad * .35)); col = mix(col, T * .2, e * .7); return col, h - .0022 * cr + .0024 * rib + .0026 * pad, r + .1 * cr - .1 * pad
def tanned(c, tint=(.085, .046, .026), rough=.52, stitch=True, hand=False):
    """무두질한 두꺼운 가죽"""
    P, d, ao = c['P'], c['d'], c['ao']; T = np.asarray(tint, float); n1 = fbm(P, 12, 4, 4); n2 = fbm(P, 60, 3, 7); crk = ss(.80, .97, 1 - abs(fbm(P, 17, 4, 15) * 2 - 1)); wear = clamp(ss(.014, .0, d + (n2 - .5) * .018) + .6 * ss(.62, .78, fbm(P, 14, 4, 18)))
    g_, w_, _ = cells(P, 120 if hand else 84); peb = ss(.02, .30, g_); scar = scratch(P, c['N'], 5) * ss(.45, .6, n1)                  # 오톨도톨한 가죽 결과 긁힘
    col = T * (.60 + .55 * n1 + .25 * (n2 - .5) + .22 * (w_ - .5))[..., None] * (.66 + .34 * peb)[..., None]; col = mix(col, T * 2.5 + .02, np.maximum(wear * .6, scar * .45)); col = mix(col, T * .32, crk * .6); h = -.0016 * crk + .0022 * (n1 - .5) + (.0005 if hand else .0008) * peb - .0005 * scar; r = rough + .2 * (n1 - .5) - .08 * wear + .15 * crk + .10 * (1 - peb)
    if 'shoe' in c: col, h, r = _shoe(c, col, h, r, T)
    if 'wrap' in c: k = c['wrap'] > .5; t = np.mod((c['sv'] + c['su'] * .30) / .021, 1); e = ss(.14, .0, t) + ss(.93, 1., t); h = h + np.where(k, .0030 * t, 0); col = mix(col, T * .18, e * k * .85); col = mix(col, T * 2.6 + .02, ss(.70, .92, t) * k * .45); r = np.where(k, r - .10 * ss(.5, .9, t), r)
    if HAND and hand: col, h, r = _glove(P, c['N'], col, h, r, T)
    if stitch: g = np.exp(-((d - .016) / .003) ** 2); s = ss(.3, .45, np.mod((c['su'] + c['sv']) / .020, 1)); h = h - .002 * g + .0024 * g * s; col = mix(col, rgb(.36, .26, .16), g * s * .8)
    col = mix(col, T * .16, clamp((.65 - ao) * 1.5)); return dict(col=col, rough=clamp(r, .25, 1), metal=0 * d, h=h)
def _rubber(c):
    n, m = fbm(c['P'], 26, 3, 3), fbm(c['P'], 85, 2, 4); e = ss(.010, .001, c['d'] + (m - .5) * .010); dirt = ss(.40, .62, n + .35 * (1 - c['ao'])); col = rgb(.026, .026, .028) * (.6 + .9 * m)[..., None]; col = mix(col, rgb(.085, .080, .074), e * .6); col = mix(col, rgb(.105, .088, .066), dirt * .45); return dict(col=col * (.4 + .6 * c['ao'])[..., None], rough=.58 + .30 * dirt + .1 * m, metal=0 * n, h=.0014 * m)
def _welt(c):
    t = np.mod(c['sv'] / .0165, 1); s = ss(.12, .28, t) * ss(.95, .80, t) * ss(.0, .25, c['q1'] / .008); n = fbm(c['P'], 50, 3, 3); return dict(col=mix(rgb(.052, .034, .022) * (.6 + .8 * n)[..., None], rgb(.40, .31, .19), s * .85) * (.4 + .6 * c['ao'])[..., None], rough=.62 + .2 * n, metal=0 * n, h=.0030 * s)
def _rope(c):
    s = c['sv'] if c['H'].max() > 0 else c['su']; t = np.mod((c['sv'] + c['su'] * .8) / .017, 1); w = sin(pi * t); n = fbm(c['P'], 40, 3, 3); return dict(col=rgb(.30, .215, .125) * (.30 + .85 * w * (.6 + .7 * n))[..., None] * (.4 + .6 * ss(.1, .8, c['ao']))[..., None], rough=.92 + 0 * w, metal=0 * w, h=.0035 * w)
def _hose(c):
    w = .5 + .5 * cos(c['sv'] / .021 * 2 * pi); n = fbm(c['P'], 26, 3, 3); col = rgb(.030, .031, .033) * (.55 + .9 * n)[..., None]; col = mix(col, rgb(.15, .15, .14), w * ss(.45, .75, n) * .55); return dict(col=col * (.35 + .65 * w)[..., None], rough=.58 + .25 * n, metal=0 * w, h=.0045 * w)
def _barnacle(c):
    P = c['P']; w = .5 + .5 * sin(c['u'] * 2 * pi * 7); v = c['v']; n = fbm(P, 60, 3, 2); col = mix(rgb(.26, .25, .20) + 0 * P, rgb(.62, .59, .50), w * .6 + .4 * n); col = mix(col, rgb(.030, .034, .034), ss(.70, .90, v)); col = mix(col, rgb(.10, .13, .10), ss(.25, .0, v) * .7); return dict(col=col * (.45 + .55 * c['ao'])[..., None], rough=.88 + 0 * v, metal=0 * v, h=.003 * w)
def _kelp(c, tint=(.060, .085, .022)):
    P = c['P']; n = fbm(P, 22, 4, 5); x = abs(c['u'] - .5) * 2; rib = np.exp(-(x / .16) ** 2); vein = ss(.75, .98, abs(sin((c['sv'] * 1.0 - x * .03) * 2 * pi / .032))); T = np.asarray(tint); col = T * (.45 + 1.1 * n)[..., None]; col = mix(col, T * 2.6, rib * .55 + .25 * vein); col = mix(col, rgb(.16, .10, .030), ss(.60, .80, fbm(P, 9, 3, 8)) * .7); return dict(col=col, rough=.34 + .3 * n, metal=0 * n, h=.0030 * rib + .0010 * vein)
def _coral(c, tint=(.46, .17, .115)): n = fbm(c['P'], 34, 4, 5); pit = ss(.62, .74, noise(c['P'], 95, 3)); T = np.asarray(tint); col = mix(T * (.45 + .8 * n)[..., None], rgb(.74, .62, .52), ss(.45, 1., c['v']) * .7); return dict(col=mix(col, T * .25, pit * .7) * (.4 + .6 * c['ao'])[..., None], rough=.86 + 0 * n, metal=0 * n, h=.003 * n - .003 * pit)
def _heartmat(c, acc):
    x, y = c['px'], c['py']; n = fbm(c['P'], 60, 3, 2); z = x + .10 * np.sign(sin(y * 9)) * abs((np.mod(y * 9 / pi, 1) - .5) * 2) - .04; w = .045 * ss(-.95, -.2, y) * ss(.55, .1, y) + 1e-4; g = np.exp(-(z / w) ** 2) * (y < .62) * (y > -.98); b = np.exp(-(z / (w * 4)) ** 2) * (y < .62)      # 번개처럼 갈라진 틈
    return dict(col=rgb(.012, .011, .014) + .02 * n[..., None] * (1 - g)[..., None], rough=.17 + .15 * n, metal=.1 + 0 * n, h=-.004 * g, emi=acc * (1.1 * g + .16 * b)[..., None])
def _glow(c, acc, k=1.):
    """속에서 타는 빛: 어두운 바닥, 떠도는 구름, 가는 밝은 심줄의 세 층. 진한 속성색이라야 멀리서 희게 날아가지 않는다"""
    n = fbm(c['P'], 24, 3, 2); v = ss(.80, .97, 1 - abs(fbm(c['P'] + .02 * n[..., None], 30, 3, 14) * 2 - 1)); A = acc * (acc / acc.max()) ** .35; return dict(col=acc * .18 + 0 * c['P'], rough=.12 + 0 * n, metal=0 * n, h=-.001 * v, emi=A * (k * (.16 + .72 * ss(.36, .72, n)))[..., None] + (A * .85 + .10 * acc.max()) * (k * .50 * v)[..., None])
def _dial(c, acc):
    """압력계: 밝은 판, 눈금, 붉은 바늘"""
    x, y = c['px'], c['py']; r = np.hypot(x, y); t = np.arctan2(x, y); tick = (abs(np.mod(t / (2 * pi) * 12 + .5, 1) - .5) < .07) * ss(.60, .64, r) * ss(.90, .86, r); a = np.array([.62, .78]); q = np.stack([x, y], -1); need = ss(.075, .035, abs(q @ [a[1], -a[0]])) * (q @ a > -.15) * (r < .74); face = acc * .55 + .28; col = mix(face + 0 * c['P'], rgb(.02, .02, .02), tick + ss(.12, .09, r)); col = mix(col, rgb(.55, .03, .015), need); return dict(col=col, rough=.14 + 0 * r, metal=0 * r, h=0 * r, emi=acc * (.34 * (1 - tick) * (1 - need) * ss(1., .6, r))[..., None])
def _crystal(c, tint, acc): n = fbm(c['P'], 26, 4, 3); k = ss(.52, .80, 1 - abs(fbm(c['P'], 17, 4, 6) * 2 - 1)); T = np.asarray(tint); return dict(col=mix(T * (.6 + .6 * n)[..., None], rgb(.85, .92, .96), k * .6), rough=.10 + .25 * n, metal=.05 + 0 * n, h=.002 * k, emi=acc * (.05 + .30 * ss(.7, .0, c['v']) + .22 * k)[..., None])
MATS = ('brass', 'gold', 'iron', 'rust', 'lead', 'steelb', 'paint', 'canvas', 'cloth', 'leather', 'boot', 'glove', 'strap', 'rubber', 'welt', 'rope', 'hose', 'barnacle', 'kelp', 'coral', 'heart', 'glow', 'dial', 'crystal', 'black', 'bone', 'liner')
def material(mt, c, acc, **o):
    """공용 재질. acc 는 속성 빛(선형 색). 캐릭터의 material 에서 자기 것을 먼저 고르고 나머지를 여기로 넘긴다. o 로 색 등을 바꾼다"""
    z = 0 * c['d']; f = {
        'brass': lambda: metal(c, **{**dict(base=.50, tint=(1, .60, .22), edge=.95, rough=.30, verd=.55), **o}), 'gold': lambda: metal(c, **{**dict(base=.62, tint=(1, .66, .26), edge=1., rough=.24), **o}),
        'iron': lambda: metal(c, **{**dict(base=.16, tint=(.93, .97, 1.05), edge=.62, rough=.44, rust=.45), **o}), 'rust': lambda: metal(c, **{**dict(base=.14, tint=(1, .94, .88), edge=.60, rough=.50, rust=.95, border=False), **o}),
        'lead': lambda: (lambda q: {**q, 'metal': q['metal'] * .5})(metal(c, **{**dict(base=.17, tint=(.88, .96, 1.10), edge=.46, rough=.55, salt=.6, dent=2.6, border=False, scr=1.), **o})), 'steelb': lambda: metal(c, **{**dict(base=.36, tint=(.92, .97, 1.05), edge=.85, rough=.30), **o}), 'paint': lambda: metal(c, **{**dict(base=.2, edge=.6, paint=(.05, .22, .26), rust=.35), **o}),
        'canvas': lambda: cloth(c, **{**dict(tint=(.27, .205, .115)), **o}), 'cloth': lambda: cloth(c, **{**dict(tint=(.05, .05, .06)), **o}), 'leather': lambda: tanned(c, **o), 'boot': lambda: tanned(c, **{**dict(tint=(.045, .030, .022), stitch=False), **o}), 'glove': lambda: tanned({**c, 'd': z + .05}, **{**dict(tint=(.060, .036, .022), stitch=False, hand=True), **o}),
        'strap': lambda: tanned({**c, 'd': np.where(c['wrap'] > .5, .05, c['hw'] - abs(c['q0'])) if 'wrap' in c else c['hw'] - abs(c['q0'])}, **{**dict(tint=(.075, .042, .024), stitch=False), **o}), 'rubber': lambda: _rubber(c), 'welt': lambda: _welt(c),
        'rope': lambda: _rope(c), 'hose': lambda: _hose(c), 'barnacle': lambda: _barnacle(c), 'kelp': lambda: _kelp(c, **o), 'coral': lambda: _coral(c, **o), 'heart': lambda: _heartmat(c, acc), 'glow': lambda: _glow(c, acc, **o), 'dial': lambda: _dial(c, acc), 'crystal': lambda: _crystal(c, **{**dict(tint=(.45, .68, .80), acc=acc), **o}),
        'liner': lambda: dict(col=rgb(.022, .021, .020) + 0 * c['P'], rough=z + .85, metal=z, h=z), 'black': lambda: dict(col=rgb(.010, .010, .012) + 0 * c['P'], rough=z + .8, metal=z, h=z), 'bone': lambda: _coral(c, **{**dict(tint=(.46, .40, .30)), **o})}[mt]
    return f()
