"""Blender(bpy) 도우미: numpy 메시 ↔ Blender 물체, 미리보기 렌더. 좌표는 y 위 그대로 쓴다"""
import math, os
import numpy as np
import bpy
from mathutils import Matrix, Vector

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module='cycles')

def obj(name, V, F, mat=None, uv=None, smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F])
    if uv is not None:
        l = m.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    if smooth: m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool))
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
    if mat: m.materials.append(mat)
    m.update(); return o

def mat(name, c=(.6, .6, .6), rough=.6, metal=0, emit=None, e=0, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if emit: p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = e
    for a, b in k.items(): p.inputs[a.replace('_', ' ')].default_value = b
    return m

def lights():
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.32, .36, .42, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    for loc, e, sz, c in (((2.2, 2.6, 3), 160, 1.2, (1, .93, .84)), ((-3, 1.2, 1.5), 50, 2, (.75, .85, 1)), ((-1, 2.5, -3), 150, 1, (1, .8, .6))):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = sz; l.color = c
        o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o)
        look(o, loc, (0, .1, 0))

def look(o, frm, to):
    f = (Vector(to) - Vector(frm)).normalized(); up = Vector((0, 1, 0)); r = f.cross(up).normalized(); u = r.cross(f)
    o.matrix_world = Matrix(((r.x, u.x, -f.x, frm[0]), (r.y, u.y, -f.y, frm[1]), (r.z, u.z, -f.z, frm[2]), (0, 0, 0, 1)))

def shoot(path, views, size=(420, 700), spp=12):
    """views: [(눈 위치, 보는 점, 화각)] 을 옆으로 이어 한 장으로 저장"""
    from PIL import Image
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.max_bounces = 3
    s.render.resolution_x, s.render.resolution_y = size; s.view_settings.view_transform = 'AgX'
    path = os.path.abspath(path); c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); s.camera = o; c.clip_start = .01
    ims = []
    for i, (a, b, fov) in enumerate(views):
        look(o, a, b); c.sensor_fit = 'VERTICAL'; c.angle = math.radians(fov); s.render.filepath = path + f'.{i}.png'; bpy.ops.render.render(write_still=True); ims.append(Image.open(s.render.filepath).convert('RGB'))
    W = Image.new('RGB', (size[0] * len(ims), size[1]))
    for i, m in enumerate(ims): W.paste(m, (i * size[0], 0))
    W.save(path, quality=90); [os.remove(path + f'.{i}.png') for i in range(len(ims))]

# ───────────────────────── 재단 도구 ─────────────────────────
from mathutils.bvhtree import BVHTree
sin, cos, pi = np.sin, np.cos, np.pi
clamp = lambda x, a=0., b=1.: np.clip(x, a, b)
def ss(a, b, x):
    t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t)
lerp = lambda a, b, t: a + (b - a) * t
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)

_rng = np.random.default_rng(7); _T = _rng.random(1 << 16).astype(np.float32)
def _h(i, j, k): return _T[(i * 73856093 ^ j * 19349663 ^ k * 83492791) & 65535]
def noise(p, f=1., seed=0):
    """부드러운 3차원 잡음 0~1"""
    p = np.asarray(p, np.float64) * f + seed * 17.13; i = np.floor(p).astype(np.int64); t = p - i; t = t * t * (3 - 2 * t); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (t[..., 0] if a else 1 - t[..., 0]) * (t[..., 1] if b else 1 - t[..., 1]) * (t[..., 2] if c else 1 - t[..., 2])
                r = r + w * _h(i[..., 0] + a, i[..., 1] + b, i[..., 2] + c)
    return r
def fbm(p, f=1., n=4, seed=0):
    r = 0; a = .5; s = 0
    for i in range(n): r = r + a * noise(p, f * 2.03 ** i, seed + i); s += a; a *= .5
    return r / s

def tri(F):
    """다각형 → 삼각형"""
    out = []
    for f in F:
        for k in range(1, len(f) - 1): out.append((f[0], f[k], f[k + 1]))
    return np.array(out, int)
def normals(V, T):
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); N = np.zeros_like(V)
    for k in range(3): np.add.at(N, T[:, k], n)
    return unit(N)
def bvh(V, T): return BVHTree.FromPolygons(V.tolist(), T.tolist(), all_triangles=True)
def blur(A, su, sv, wrap=True):
    """가우스 흐림. 0축=세로(끝은 늘임), 1축=가로(wrap 이면 이어짐)"""
    for ax, s in ((1, su), (0, sv)):
        if s <= 0: continue
        r = int(np.ceil(s * 3)); k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
        P = np.concatenate([np.take(A, range(-r, 0), ax), A, np.take(A, range(0, r), ax)], ax) if ax == 1 and wrap else np.concatenate([np.repeat(np.take(A, [0], ax), r, ax), A, np.repeat(np.take(A, [-1], ax), r, ax)], ax)
        A = sum(k[i] * np.take(P, range(i, i + A.shape[ax]), ax) for i in range(2 * r + 1))
    return A

def OC(y): return 0 * y, 0 * y
class Tube:
    """뼈 둘레 곡면 지도: 바깥에서 안으로 광선을 쏘아 몸 표면까지의 반지름을 잰다. f(a, y, o): a 0=앞 π/2=왼쪽, y 뼈 방향 높이, o 두께"""
    def __init__(s, tree, R, p, y0, y1, rmax=.3, ny=110, na=144, c=None, smooth=(3, 2)):
        c = c or OC; s.R, s.p, s.y0, s.y1, s.c, s.na, s.ny = R, p, y0, y1, c, na, ny
        ys = np.linspace(y0, y1, ny); r = np.full((ny, na), np.nan)
        for j, y in enumerate(ys):
            cx, cz = c(y)
            for i in range(na):
                a = i / na * 2 * pi; d = np.array([sin(a), 0, cos(a)]); o = R @ (np.array([cx, y, cz]) + d * rmax) + p
                h = tree.ray_cast(Vector(o), Vector(R @ -d), rmax)
                if h[0] is not None: r[j, i] = rmax - h[3]
        for j in range(ny):
            m = np.isnan(r[j])
            if m.all(): continue
            if m.any(): x = np.arange(na); r[j, m] = np.interp(x[m], x[~m], r[j, ~m], period=na)
        ok = np.where(~np.isnan(r).any(1))[0]
        for j in range(ny):
            if np.isnan(r[j]).any(): r[j] = r[ok[np.argmin(abs(ok - j))]]
        s.r = blur(r, *smooth)
    def rad(s, a, y):
        a = np.asarray(a, float) / (2 * pi) * s.na % s.na; y = clamp((np.asarray(y, float) - s.y0) / (s.y1 - s.y0)) * (s.ny - 1)
        i = np.floor(a).astype(int) % s.na; j = np.minimum(np.floor(y).astype(int), s.ny - 2); fa = a - np.floor(a); fy = y - j; i2 = (i + 1) % s.na
        return (s.r[j, i] * (1 - fa) + s.r[j, i2] * fa) * (1 - fy) + (s.r[j + 1, i] * (1 - fa) + s.r[j + 1, i2] * fa) * fy
    def __call__(s, a, y, o=0):
        a, y, o = np.broadcast_arrays(np.asarray(a, float), np.asarray(y, float), np.asarray(o, float)); q = s.rad(a, y) + o; cx, cz = s.c(y)
        return np.stack([cx + sin(a) * q, y, cz + cos(a) * q], -1) @ s.R.T + s.p

class Dome:
    """한 점을 중심으로 한 곡면 지도. axis 방향이 극점. f(a, t, o): t 0=극 → π=반대"""
    def __init__(s, tree, c, axis, front, rmax=.4, t1=2.4, nt=70, na=120, smooth=(3, 2)):
        z = unit(np.array(axis, float)); x = unit(np.cross(np.array(front, float), z)); s.B = np.stack([x, z, np.cross(x, z)], 1); s.c0 = np.array(c, float); s.t1, s.nt, s.na = t1, nt, na
        r = np.full((nt, na), np.nan)
        for j in range(nt):
            for i in range(na):
                d = s.dir(i / na * 2 * pi, j / (nt - 1) * t1); h = tree.ray_cast(Vector(s.c0 + d * rmax), Vector(-d), rmax)
                if h[0] is not None: r[j, i] = rmax - h[3]
        m = np.isnan(r); r[m] = np.nanmedian(r); s.r = blur(r, *smooth); s.r[0] = s.r[0].mean()
    def dir(s, a, t): return np.stack(np.broadcast_arrays(sin(a) * sin(t), cos(t), -cos(a) * sin(t)), -1) @ s.B.T
    def __call__(s, a, t, o=0):
        a, t = np.broadcast_arrays(np.asarray(a, float), np.asarray(t, float)); A = a / (2 * pi) * s.na % s.na; Y = clamp(t / s.t1) * (s.nt - 1)
        i = np.floor(A).astype(int) % s.na; j = np.minimum(np.floor(Y).astype(int), s.nt - 2); fa = A - np.floor(A); fy = Y - j; i2 = (i + 1) % s.na
        r = (s.r[j, i] * (1 - fa) + s.r[j, i2] * fa) * (1 - fy) + (s.r[j + 1, i] * (1 - fa) + s.r[j + 1, i2] * fa) * fy
        return s.c0 + s.dir(a, t) * (r + o)[..., None]

def spline(P, t):
    """점들을 지나는 매끈한 곡선. P (n,3) 또는 (n,...,3), t 0~1"""
    P = np.asarray(P, float); n = len(P) - 1; x = clamp(np.asarray(t, float)) * n; i = np.minimum(np.floor(x).astype(int), n - 1); f = (x - i)[..., None]
    g = lambda k: P[clamp(k, 0, n).astype(int)]
    a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)

class Part:
    """부품 하나: 삼각형 메시 + UV(미터 단위 조각) + 재질 이름 + 뼈 가중치 + 텍셀별 값(무늬 계산용)"""
    def __init__(s, name, V, F, uv, mat, W, mod, dens=1., mirror=None, A=None, N=None, two=False):
        s.name, s.V, s.F, s.uv, s.mat, s.W, s.mod, s.dens, s.mirror, s.two = name, np.asarray(V, float), np.asarray(F, int), np.asarray(uv, float), mat, W, mod, dens, mirror, two
        s.A = A or {}; s.N = N if N is not None else normals(s.V, s.F)

def stops(n, L, bev, wall=True):
    """가장자리에 모서리 줄을 몰아 둔 눈금. 돌려주는 값: (위치 0~1, 벽인지)"""
    e = min(bev / max(L, 1e-6), .3); t = [0, e * .35, e, *np.linspace(e, 1 - e, n + 1)[1:-1], 1 - e, 1 - e * .35, 1]; w = [0] * len(t)
    return (np.array([0, *t, 1]), np.array([1, *w, 1])) if wall else (np.array(t), np.array(w))

def panel(name, surf, a0, a1, bot, top, off=.004, th=.006, bev=.004, nu=10, nv=6, mat='steel', W=None, mod='armor', crown=0, relief=None, gap=.006, dens=1., mirror=None, warp=None, rnd=1.):
    """곡면 위에 두께와 둥근 모서리가 있는 판을 재단한다. bot, top: 숫자나 u 함수. relief(u, v, su, sv): 추가 높이"""
    val = lambda f, u: f(u) if callable(f) else np.full_like(u, f, float)
    def P(u, v, o):
        a = lerp(a0, a1, u); y = lerp(val(bot, u), val(top, u), v)
        if warp: a, y = warp(a, y, u, v)
        return surf(a, y, o)
    U = np.linspace(0, 1, 21); Lu = np.linalg.norm(np.diff(P(U, U * 0 + .5, off), axis=0), axis=1).sum(); Lv = np.mean([np.linalg.norm(np.diff(P(U * 0 + q, U, off), axis=0), axis=1).sum() for q in (.2, .5, .8)])
    us, wu = stops(nu, Lu, bev); vs, wv = stops(nv, Lv, bev); u, v = np.meshgrid(us, vs); wa = np.maximum.outer(wv, wu)
    prof = lambda d: np.sqrt(clamp(1 - (1 - clamp(d / bev)) ** 2)) * rnd + (1 - rnd) * (d > 0)
    su = Lu; sv = Lv
    def height(u, v):
        d = np.minimum(np.minimum(u, 1 - u) * su, np.minimum(v, 1 - v) * sv)
        h = off + th * (.25 + .75 * prof(d)) + crown * sin(pi * clamp(u)) * sin(pi * clamp(v))
        return h + (relief(u, v, u * su, v * sv) if relief else 0)
    V = P(u, v, np.where(wa > 0, off - gap, height(u, v)))
    # 매끈한 법선: 촘촘한 차분
    e = 2e-3; q = lambda a, b: P(clamp(a), clamp(b), height(clamp(a), clamp(b)))
    N = unit(np.cross(q(u + e, v) - q(u - e, v), q(u, v + e) - q(u, v - e)))
    c = V.mean((0, 1)); sg = np.sign(np.mean(np.sum((P(u, v, height(u, v) + .01) - P(u, v, height(u, v))) * N, -1))); N = N * sg
    n0, n1 = u.shape; out = unit(P(u, v, np.full_like(u, off + .01)) - P(u, v, np.full_like(u, off)))
    ed = np.zeros_like(V); ed[:, 0] = V[:, 0] - V[:, 3]; ed[:, 1] = ed[:, 0]; ed[:, -1] = V[:, -1] - V[:, -4]; ed[:, -2] = ed[:, -1]
    ed[0] += V[0] - V[3]; ed[1] += V[1] - V[3]; ed[-1] += V[-1] - V[-4]; ed[-2] += V[-2] - V[-4]
    ed = unit(ed - np.sum(ed * out, -1, keepdims=True) * out); N = np.where((wa > 0)[..., None], ed, N)
    rim = np.zeros_like(wa); rim[1, 1:-1] = rim[-2, 1:-1] = 1; rim[1:-1, 1] = rim[1:-1, -2] = 1; N = np.where((rim > 0)[..., None], unit(N * .6 + ed), N)
    F = grid(n0, n1, sg < 0)
    x = u * su + (np.arange(n1) == 0) * -gap + (np.arange(n1) == n1 - 1) * gap; y = v * sv + ((np.arange(n0) == 0) * -gap + (np.arange(n0) == n0 - 1) * gap)[:, None]
    d = np.where(wa > 0, -gap, np.minimum(np.minimum(u, 1 - u) * su, np.minimum(v, 1 - v) * sv))
    return Part(name, V.reshape(-1, 3), F, np.stack([x, y], -1).reshape(-1, 2), mat, W, mod, dens, mirror, dict(u=u.ravel(), v=v.ravel(), d=d.ravel(), su=(u * su).ravel(), sv=(v * sv).ravel(), L=np.full(u.size, su), H=np.full(u.size, sv)), N.reshape(-1, 3))

def grid(n0, n1, flip=False, wrap=False):
    i, j = np.meshgrid(np.arange(n0 - 1), np.arange(n1 - (0 if wrap else 1)), indexing='ij'); a = i * n1 + j; b = i * n1 + (j + 1) % n1; c = a + n1; d = b + n1
    F = np.concatenate([np.stack([a, b, d], -1).reshape(-1, 3), np.stack([a, d, c], -1).reshape(-1, 3)])
    return F[:, ::-1] if flip else F

def sheet(name, fn, us, vs, mat, W, mod, th=.004, dens=1., back=True, mirror=None, two=False, hem=(1, 1, 1, 1)):
    """천: fn(u, v) → 점. 겉과 안을 두께만큼 띄우고 테두리를 둥글게 잇는다. hem=(u0,u1,v0,v1) 접은 단을 둘 가장자리"""
    us, vs = np.asarray(us, float), np.asarray(vs, float); e = 1.5e-3; q = lambda a, b: fn(clamp(a), clamp(b))
    def nrm(u, v): return unit(np.cross(q(u + e, v) - q(u - e, v), q(u, v + e) - q(u, v - e)))
    u, v = np.meshgrid(us, vs); P = fn(u, v); N = nrm(u, v); n0, n1 = u.shape
    Lu = np.linalg.norm(np.diff(P, axis=1), axis=-1); Lv = np.linalg.norm(np.diff(P, axis=0), axis=-1)
    x = np.concatenate([np.zeros((n0, 1)), np.cumsum(Lu, 1)], 1); x = x - x.mean(1, keepdims=True); y = np.concatenate([np.zeros((1, n1)), np.cumsum(Lv, 0)], 0)
    y = y - (y[-1] - y[-1].mean()) * 0; d = np.full_like(u, 9.)
    for k, dd in zip(hem, (x - x[:, :1], x[:, -1:] - x, y - y[:1], y[-1:] - y)):
        if k: d = np.minimum(d, dd)
    A = dict(u=u, v=v, d=d, su=x - x[:, :1], sv=y, L=np.broadcast_to(x[:, -1:] - x[:, :1], u.shape), H=np.broadcast_to(y[-1:], u.shape), inn=np.zeros_like(u))
    fold = lambda y: (np.diff(x, axis=1)[:-1] * np.diff(y, axis=0)[:, :-1] - np.diff(y, axis=1)[:-1] * np.diff(x, axis=0)[:, :-1] <= 0).any() or (np.diff(x, axis=1)[1:] * np.diff(y, axis=0)[:, 1:] - np.diff(y, axis=1)[1:] * np.diff(x, axis=0)[:, 1:] <= 0).any()
    if fold(y): y = np.broadcast_to(y.mean(1, keepdims=True), y.shape).copy()     # 펼친 그림이 접히면 줄마다 높이를 맞춘다. 조금 늘어나도 겹치지는 않는다
    parts = [(P, N, x, y, A, grid(n0, n1))]
    if back:
        B = {k: a.copy() for k, a in A.items()}; B['inn'][:] = 1; parts.append((P - N * th, -N, x, y, B, grid(n0, n1)[:, ::-1]))
        # 테두리 띠
        ring = [(0, j) for j in range(n1)] + [(i, n1 - 1) for i in range(1, n0)] + [(n0 - 1, j) for j in range(n1 - 2, -1, -1)] + [(i, 0) for i in range(n0 - 2, -1, -1)]
        r = np.array(ring); p0 = P[r[:, 0], r[:, 1]]; p2 = (P - N * th)[r[:, 0], r[:, 1]]; nn = N[r[:, 0], r[:, 1]]
        t = np.roll(p0, -1, 0) - np.roll(p0, 1, 0); t[0] = p0[1] - p0[0]; t[-1] = p0[-1] - p0[-2]; o = unit(np.cross(unit(t), nn)); p1 = (p0 + p2) / 2 + o * th * .5
        c = P[n0 // 2, n1 // 2]; mid = np.sum(o * (p0 - P[clamp(r[:, 0], 1, n0 - 2).astype(int), clamp(r[:, 1], 1, n1 - 2).astype(int)]), -1).sum()
        if mid < 0: o = -o; p1 = (p0 + p2) / 2 + o * th * .5
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p0, axis=0), axis=1))]); K = np.stack([p0, p1, p2]); NN = np.stack([unit(nn + o * .3), o, unit(-nn + o * .3)])
        A3 = {k: np.stack([a[r[:, 0], r[:, 1]]] * 3) for k, a in A.items()}; A3['d'] = np.zeros_like(A3['d'])
        F = grid(3, len(r)); f0 = F[0]; g = np.cross(K.reshape(-1, 3)[f0[1]] - K.reshape(-1, 3)[f0[0]], K.reshape(-1, 3)[f0[2]] - K.reshape(-1, 3)[f0[0]])
        if g @ NN.reshape(-1, 3)[f0[0]] < 0: F = F[:, ::-1]
        parts.append((K, NN, np.broadcast_to(L, (3, len(r))).copy(), np.broadcast_to(np.array([0, th * .8, th * 1.6])[:, None], (3, len(r))).copy(), A3, F))
    out = []
    for k, (p, n, xx, yy, a, F) in enumerate(parts):
        w = W if W is None or isinstance(W, (str, dict)) else np.asarray(W(*(a['u'], a['v']))).reshape(p.shape[0] * p.shape[1], -1)
        out.append(Part(name + ('', '_in', '_hem')[k], p.reshape(-1, 3), F, np.stack([xx, yy], -1).reshape(-1, 2), mat, w, mod, dens * (.45 if k == 1 else 1), mirror, {k2: z.ravel().copy() for k2, z in a.items()}, n.reshape(-1, 3), two))
    return out

def sweep(name, path, prof, mat, W, mod, up=None, closed=False, dens=1., ref=None, n=None):
    """단면 prof(k,2)=(옆, 위) 를 길 path(n,3) 을 따라 민다. 위 방향은 up(n,3) — 벨트, 끈, 줄"""
    P = np.asarray(path, float); m = len(P); t = np.gradient(P, axis=0) if not closed else np.roll(P, -1, 0) - np.roll(P, 1, 0); t = unit(t)
    up = np.asarray(up, float); up = unit(up - np.sum(up * t, -1, keepdims=True) * t); sd = np.cross(t, up); Q = np.asarray(prof, float); k = len(Q)
    V = P[:, None] + sd[:, None] * Q[None, :, :1] + up[:, None] * Q[None, :, 1:]
    dq = np.roll(Q, -1, 0) - np.roll(Q, 1, 0); nq = unit(np.stack([dq[:, 1], -dq[:, 0]], -1)); ar = np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - Q[:, 1] * np.roll(Q[:, 0], -1)); nq *= np.sign(ar) or 1
    N = sd[:, None] * nq[None, :, :1] + up[:, None] * nq[None, :, 1:]
    V = np.concatenate([V, V[:, :1]], 1); N = np.concatenate([N, N[:, :1]], 1)
    if closed: V = np.concatenate([V, V[:1]]); N = np.concatenate([N, N[:1]])
    x = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.concatenate([Q, Q[:1]]), axis=0), axis=1))]); y = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(V[:, 0], axis=0), axis=1))]); X, Y = np.meshgrid(x, y)
    F = grid(*X.shape); a = V.reshape(-1, 3); f0 = F[len(F) // 3]; g = np.cross(a[f0[1]] - a[f0[0]], a[f0[2]] - a[f0[0]])
    if g @ N.reshape(-1, 3)[f0].mean(0) < 0: F = F[:, ::-1]
    A = dict(u=(X / x[-1]).ravel(), v=(Y / y[-1]).ravel(), su=X.ravel(), sv=Y.ravel(), L=np.full(X.size, x[-1]), H=np.full(X.size, y[-1]), d=np.full(X.size, .01), q0=np.broadcast_to(np.append(Q[:, 0], Q[0, 0]), X.shape).ravel().copy(), q1=np.broadcast_to(np.append(Q[:, 1], Q[0, 1]), X.shape).ravel().copy())
    return Part(name, a, F, np.stack([X, Y], -1).reshape(-1, 2), mat, W, mod, dens, None, A, N.reshape(-1, 3))

def rbar(w, h, r=.3, n=2):
    """모서리가 둥근 납작한 단면"""
    q = []; r = min(w, h) * r
    for cx, cy, a0 in ((w / 2 - r, h - r, 0), (-w / 2 + r, h - r, 90), (-w / 2 + r, r, 180), (w / 2 - r, r, 270)):
        for k in range(n + 1): a = math.radians(a0 + 90 * k / n); q.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return q

def revolve(name, prof, O, R, mat, W, mod, n=16, dens=1., sq=0., mirror=None, a0=0, a1=2 * pi):
    """돌림 모양. prof [(반지름, 높이)]. sq>0 이면 네모에 가깝게"""
    p = np.asarray(prof, float); a = np.linspace(a0, a1, n + 1); A_, K = np.meshgrid(a, np.arange(len(p))); r = p[K, 0]; y = p[K, 1]
    c, s = cos(A_), sin(A_); k = 1 / np.maximum((abs(c) ** (2 + sq * 8) + abs(s) ** (2 + sq * 8)) ** (1 / (2 + sq * 8)), 1e-6) if sq else 1
    V = np.stack([r * s * k, y, r * c * k], -1); dp = np.gradient(p, axis=0); n2 = unit(np.stack([dp[:, 1], -dp[:, 0]], -1)); N = np.stack([n2[K, 0] * s, n2[K, 1], n2[K, 0] * c], -1)
    if np.sum(n2[:, 0] * p[:, 0]) < 0: N = -N
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); x = a[None] * max(p[:, 0].max() * .85, 1e-4) * np.ones_like(K); yy = L[K]
    V = V.reshape(-1, 3) @ np.asarray(R).T + O; N = N.reshape(-1, 3) @ np.asarray(R).T; F = grid(*K.shape); g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    if np.sum(g * N[F[:, 0]]) < 0: F = F[:, ::-1]
    return Part(name, V, F, np.stack([x, yy], -1).reshape(-1, 2), mat, W, mod, dens, mirror, dict(u=(A_ / (2 * pi)).ravel(), v=(yy / max(L[-1], 1e-9)).ravel(), su=x.ravel().astype(float), sv=yy.ravel(), d=np.full(K.size, .01), L=np.full(K.size, x.max()), H=np.full(K.size, L[-1])), N)

def flip_x(p, name=None):
    """좌우 대칭 사본. UV 는 원본과 같은 자리를 쓴다"""
    S = np.array([-1, 1, 1.]); sw = lambda b: b[:-1] + {'L': 'R', 'R': 'L'}.get(b[-1], b[-1]) if b[-1] in 'LR' and b not in ('L', 'R') else b
    W = {sw(k): w for k, w in p.W.items()} if isinstance(p.W, dict) else p.W
    q = Part(name or p.name + '_R', p.V * S, p.F[:, ::-1], p.uv, p.mat, W, p.mod, p.dens, p.name, {k: a.copy() for k, a in p.A.items()}, p.N * S, p.two); return q

# ───────────────────────── 마감 도구 (나중에 더한 것. 위 함수들의 동작은 그대로다) ─────────────────────────
def pick(p, F):
    """면 F 만 남기고 안 쓰는 점을 치운 사본"""
    u, inv = np.unique(F, return_inverse=True); q = Part(p.name, p.V[u], inv.reshape(-1, 3), p.uv[u], p.mat, p.W[u] if isinstance(p.W, np.ndarray) else p.W, p.mod, p.dens, p.mirror, {k: a[u] for k, a in p.A.items()}, p.N[u], p.two)
    if getattr(p, 'split', False): q.split = True
    if hasattr(p, 'src'): q.src = p.src[u]
    return q
def tuck(p, by, reach=.03, keep=None):
    """덮개(by: 같은 뼈를 따라 움직이는 것만) 바로 밑에 숨어 안 보이는 면을 뺀다. 세 점이 모두 가린 면만 뺀다"""
    t = [bvh(q.V, q.F) for q in by]; hit = np.array([any(k.ray_cast(Vector(v + n * .0005), Vector(n), reach)[0] is not None for k in t) for v, n in zip(p.V, p.N)])
    if keep is not None: hit &= ~keep(p.V)
    return pick(p, p.F[~hit[p.F].all(1)])
def padding(p, depth=.009, step=3, mat='leather', dens=.35):
    """panel 로 만든 판의 안쪽 면. 게임은 뒷면을 그리지 않아 몸에서 뜬 판은 밑에서 보면 비어 보인다"""
    u = p.A['u']; n1 = int(np.where(np.diff(u) < 0)[0][0]) + 1; n0 = len(u) // n1; ix = lambda n: np.unique(np.r_[0, np.arange(2, n - 2, step), n - 3, n - 1]); r, c = ix(n0), ix(n1); k = (r[:, None] * n1 + c[None]); rim = np.zeros(k.shape, bool); rim[[0, -1]] = rim[:, [0, -1]] = True
    V = np.where(rim[..., None], p.V[k], p.V[k] - p.N[k] * depth); F = grid(len(r), len(c)); f = p.F[len(p.F) // 2]; g0 = np.cross(p.V[f[1]] - p.V[f[0]], p.V[f[2]] - p.V[f[0]]) @ p.N[f[0]]; X = V.reshape(-1, 3); m = len(F) // 4; g1 = np.cross(X[F[m, 1]] - X[F[m, 0]], X[F[m, 2]] - X[F[m, 0]]) @ p.N[k].reshape(-1, 3)[F[m, 0]]
    if g0 * g1 > 0: F = F[:, ::-1]
    N = normals(X, F); A = {a: z[k.ravel()] for a, z in p.A.items()}; A['d'] = np.full(k.size, .05); return Part('pad_' + p.name, X, F, p.uv[k.ravel()], mat, p.W[k.ravel()] if isinstance(p.W, np.ndarray) else p.W, p.mod, dens, None, A, N)
def strapbuckle(name, c, t, n, w, W, mod, mat='bronze', th=.0028, strap='strap', mirror=None):
    """끈 위의 버클: 네모 테, 혀, 끈을 눌러 주는 고리. c 끈 윗면의 점, t 끈 방향, n 바깥, w 끈 너비"""
    t = unit(np.asarray(t, float)); n = unit(np.asarray(n, float) - np.dot(n, t) * t); s = np.cross(t, n); a, b, e = w * .62, w * .72, w * .16; q = [(-a, -b + e), (-a + e, -b), (a - e, -b), (a, -b + e), (a, b - e), (a - e, b), (-a + e, b), (-a, b - e)]
    P = [sweep(name, np.array([c + t * x + s * y for x, y in q]), [(-th * .55, 0), (th * .55, 0), (th * .40, th), (-th * .40, th)], mat, W, mod, up=np.repeat(n[None], 8, 0), closed=True, dens=.9),
         sweep(name + 't', np.array([c - t * a + n * th * .6, c + n * th * 1.5, c + t * a * 1.12 + n * th * .9]), [(-th * .45, 0), (th * .45, 0), (0, th * .8)], mat, W, mod, up=np.repeat(n[None], 3, 0), dens=.8),
         sweep(name + 'k', np.array([c + t * w * 1.25 + s * y + n * z for y, z in ((-w * .54, -th), (-w * .54, th * .5), (w * .54, th * .5), (w * .54, -th))]), [(-w * .17, 0), (w * .17, 0), (w * .17, th * .5), (-w * .17, th * .5)], strap, W, mod, up=np.array([-s, n - s * .7, n + s * .7, s]), dens=.7)]
    if mirror:
        for x, m in zip(P, ('', 't', 'k')): x.mirror = mirror + m
    return P
def bootmap(vamp):
    """발등 곡면 지도 (Tube, 0=뒤꿈치 1=앞코 위치 함수). a 0=위"""
    X = vamp.V; lo = X[X[:, 1] < X[:, 1].min() + .05][:, [0, 2]]; c = lo.mean(0); e, ev = np.linalg.eigh((lo - c).T @ (lo - c)); d = ev[:, 1] * np.sign(ev[1, 1]); d = np.array([d[0], 0, d[1]]); r = (X - [c[0], 0, c[1]]) @ d
    return Tube(bvh(X, vamp.F), np.stack([np.cross(d, [0, 1, 0]), d, [0, 1., 0]], 1), np.array([c[0], X[:, 1].min() + .012, c[1]]), r.min(), r.max(), .16, 60, 72, smooth=(1.5, 1.5)), lambda t: lerp(r.min(), r.max(), t)
def fingermap(b, i, k):
    """손가락 마디의 곡면 지도와 길이. a π/2=손등 쪽"""
    q, z = b.B[f'f{i}{k}L'], b.B[f'f{i}{chr(ord(k) + 1)}L']; L = float(np.linalg.norm(z.p - q.p)); return Tube(b.sub(f'f{i}', 'wrL', thr=.4), q.R, q.p, -L, 0, .022, 10, 32, smooth=(2, 1)), L
