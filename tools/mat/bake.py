"""건물 외벽과 바닥의 재질을 블렌더에서 입체로 만들어 굽는다.
  bake.py brick [stone conc glass pave cobble road lay]   입체를 만들고 굽는다(느림) → .cache/<이름>.npz
  bake.py pack [이름]                                     때와 색을 입혀 assets/mat/<이름>_{c,n,m}.webp 로 낸다(빠름)
실행: tools/.venv/Scripts/python.exe -X utf8 -I tools/mat/bake.py …   이름 뒤에 --fast 를 붙이면 거칠게 굽는다
그림의 첫 줄이 아래쪽이다(게임이 뒤집지 않고 읽는다). c 색(그림자 없음), n 요철, m 은 R 구석 그늘, G 거칠기, B 때가 끼는 자리.
외벽 타일은 창 2×2 칸(8m). 창 자리는 src/textures.js 의 facade 에 있는 숫자(한 칸 = 128)를 그대로 쓴다"""
import json, os, sys, time
os.environ.setdefault('OMP_NUM_THREADS', '6')
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); CACHE = os.path.join(HERE, '.cache'); OUT = os.path.join(ROOT, 'assets', 'mat'); F4 = np.float32
FAST = '--fast' in sys.argv; clamp = lambda a, lo=0., hi=1.: np.clip(a, lo, hi); lerp = lambda a, b, t: a + (b - a) * t
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

# ── 이어 붙는 잡음. x, y 는 타일 안 0~1, f 는 타일 하나에 들어가는 칸 수(정수)
def noise(x, y, fx, fy, seed=0):
    g = np.random.default_rng(seed * 977 + fx * 31 + fy).random((fy, fx), F4); X = np.asarray(x, F4) * fx; Y = np.asarray(y, F4) * fy; i = np.floor(X).astype(np.int32); j = np.floor(Y).astype(np.int32); u = X - i; v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
    a, b, c, d = g[j % fy, i % fx], g[j % fy, (i + 1) % fx], g[(j + 1) % fy, i % fx], g[(j + 1) % fy, (i + 1) % fx]; return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
def fbm(x, y, fx, fy=None, o=4, seed=0): fy = fy or fx; w = [.5 ** k for k in range(o)]; return sum(q * noise(x, y, fx << k, fy << k, seed + k * 13) for k, q in enumerate(w)) / sum(w)
def cells(x, y, f, seed=0):
    """흩어 놓은 점까지의 거리(칸 단위)와 가장 가까운 점의 번호 난수. 자갈과 실금에 쓴다"""
    r = np.random.default_rng(seed + f); p = r.random((f, f, 3), F4); X = np.asarray(x, F4) * f; Y = np.asarray(y, F4) * f; i = np.floor(X).astype(np.int32); j = np.floor(Y).astype(np.int32); d1 = np.full(X.shape, 9., F4); d2 = d1.copy(); k = d1 * 0
    for a in (-1, 0, 1):
        for b in (-1, 0, 1): q = p[(j + b) % f, (i + a) % f]; d = np.hypot(i + a + q[..., 0] - X, j + b + q[..., 1] - Y); n = d < d1; d2 = np.where(n, d1, np.minimum(d2, d)); k = np.where(n, q[..., 2], k); d1 = np.where(n, d, d1)
    return d1, d2, k

# ── 입체: 조각마다 (점, 면, 재질 번호, 난수). 벽의 오른쪽이 x, 위가 y, 바깥이 z (m)
class Tile:
    def __init__(s, W, H, ao=.3): s.W, s.H, s.ao, s.V, s.F, s.M, s.S, s.n = W, H, ao, [], [], [], [], 0
    def add(s, V, F, mat, rnd=.5, smooth=False): V = np.asarray(V, F4).reshape(-1, 3); F = np.asarray(F, np.int32); s.V.append(V); s.F.append(F + s.n); s.n += len(V); s.M.append(np.stack(np.broadcast_arrays(np.asarray(mat, F4), np.asarray(rnd, F4), np.zeros(len(F), F4)), -1) if np.ndim(rnd) or np.ndim(mat) else np.tile(np.array([mat, rnd, 0], F4), (len(F), 1))); s.S.append(np.full(len(F), smooth))
    def loft(s, r, prof, mat, rnd=.5, cap=True):
        """네모 r=(x0,y0,x1,y1) 둘레를 (안으로 들어간 거리, 높이) 단면으로 두른다. 몰딩, 창틀, 창턱"""
        x0, y0, x1, y1 = r; V = []
        for i, z in prof: a, b, c, d = (i,) * 4 if np.isscalar(i) else i; V += [(x0 + a, y0 + b, z), (x1 - c, y0 + b, z), (x1 - c, y1 - d, z), (x0 + a, y1 - d, z)]   # 왼, 아래, 오른, 위로 들어간 거리
        F = [(4 * k + e, 4 * k + (e + 1) % 4, 4 * k + 4 + (e + 1) % 4, 4 * k + 4 + e) for k in range(len(prof) - 1) for e in range(4)]; k = 4 * len(prof) - 4; F += [(k, k + 1, k + 2, k + 3)] * cap; F = np.array(F); s.add(V, np.concatenate([F[:, :3], F[:, [0, 2, 3]]]), mat, rnd)
    def box(s, x0, y0, x1, y1, z, mat, b=.008, z0=-.4, rnd=.5): s.loft((x0, y0, x1, y1), [(0, z0), (0, z - b), (b, z)], mat, rnd)
    def slabs(s, R, z, zb, r, mat, nu, nv, amp=0., f=60, seed=1, tilt=0., rag=0., chip=0., rz=None):
        """거친 벽돌, 판돌, 자갈. R (n,4), 모서리를 r 만큼 둥글리고 잡음으로 울퉁불퉁하게, 모퉁이를 조금 깬다"""
        g = np.random.default_rng(seed); R = np.asarray(R, F4); n = len(R); r = np.broadcast_to(np.asarray(r, F4), n)[:, None]; z = np.broadcast_to(np.asarray(z, F4), n)[:, None, None]; rz = r if rz is None else np.broadcast_to(np.asarray(rz, F4), n)[:, None]; e = np.array([0, .12, .4, 1], F4)
        def ax(a, b, m): q = np.minimum(r, (b - a)[:, None] * .49); t = np.linspace(0, 1, m - 6, dtype=F4)[None, 1:-1] if m > 8 else np.zeros((1, 0), F4); return np.concatenate([a[:, None] + q * e, a[:, None] + q + ((b - a)[:, None] - 2 * q) * t, b[:, None] - q * e[::-1]], 1)
        X = ax(R[:, 0], R[:, 2], nu); Y = ax(R[:, 1], R[:, 3], nv); nu, nv = X.shape[1], Y.shape[1]; X = np.repeat(X[:, None], nv, 1); Y = np.repeat(Y[:, :, None], nu, 2); a4 = lambda i: R[:, i][:, None, None]; dx = np.minimum(X - a4(0), a4(2) - X); dy = np.minimum(Y - a4(1), a4(3) - Y); rr = r[:, None]
        qx, qy = clamp(1 - dx / rr), clamp(1 - dy / rr); drop = 1 - np.sqrt(np.maximum(0, 1 - np.minimum(1, qx * qx + qy * qy))); u, v = X / s.W, Y / s.H; fy = max(1, round(f * s.H / s.W)); ph = g.random((n, 1, 1), F4) * 7
        N = fbm(u + ph, v + ph * 1.7, f, fy, 3, seed) - .5; Z = z - rz[:, None] * drop + amp * N * 2 + tilt * ((g.random((n, 1, 1)) - .5) * (X - (a4(0) + a4(2)) / 2) + (g.random((n, 1, 1)) - .5) * (Y - (a4(1) + a4(3)) / 2)) * 2
        if chip: c = clamp(fbm(u + ph, v - ph, f // 2 + 1, fy // 2 + 1, 2, seed + 5) - .56) * 6 * np.exp(-np.hypot(dx, dy) / chip); Z = Z - c * chip * .8
        if rag: X = X + rag * (noise(u + ph, v, f, fy, seed + 8) - .5) * 2; Y = Y + rag * (noise(u, v + ph, f, fy, seed + 9) - .5) * 2
        P = lambda a: np.pad(a, ((0, 0), (1, 1), (1, 1)), 'edge'); Z = np.pad(Z, ((0, 0), (1, 1), (1, 1)), constant_values=zb); V = np.stack([P(X), P(Y), Z], -1); nu += 2; nv += 2; i = (np.arange(nv - 1)[:, None] * nu + np.arange(nu - 1)).ravel(); q = np.concatenate([np.stack([i, i + 1, i + nu + 1], -1), np.stack([i, i + nu + 1, i + nu], -1)]); F = (q[None] + np.arange(n)[:, None, None] * nu * nv).reshape(-1, 3)
        s.add(V, F, mat, np.repeat(g.random(n, F4), len(q)), True)
    def sheet(s, n, f, mat, rnd=.5):
        """높이 함수 f(x, y) 로 만든 판. 줄눈 바탕, 콘크리트, 아스팔트"""
        x = np.linspace(0, s.W, n + 1, dtype=F4); y = np.linspace(0, s.H, round(n * s.H / s.W) + 1, dtype=F4); X, Y = np.meshgrid(x, y); w = len(x); i = (np.arange(len(y) - 1)[:, None] * w + np.arange(w - 1)).ravel(); s.add(np.stack([X, Y, f(X, Y)], -1), np.concatenate([np.stack([i, i + 1, i + w + 1], -1), np.stack([i, i + w + 1, i + w], -1)]), mat, rnd, True)
    def poly(s, P, z0, z, mat, b=.008, rnd=.5):
        """볼록한 다각형 P(시계 반대 방향)를 내민다. 이맛돌, 받침"""
        P = np.asarray(P, float); c = P.mean(0); n = len(P); q = P + (c - P) / np.linalg.norm(c - P, axis=1, keepdims=True) * b * 1.4; V = [(*p, h) for L, h in ((P, z0), (P, z - b), (q, z)) for p in L]
        s.add(V, [(k * n + i, k * n + (i + 1) % n, k * n + n + (i + 1) % n) for k in (0, 1) for i in range(n)] + [(k * n + i, k * n + n + (i + 1) % n, k * n + n + i) for k in (0, 1) for i in range(n)] + [(2 * n, 2 * n + i, 2 * n + i + 1) for i in range(1, n - 1)], mat, rnd)
    def ribbon(s, P, w, h, mat, z=0.):
        """꺾인 선 P (k,2) 를 따라 폭 w (k,) 의 납작한 띠. 틈을 메운 역청"""
        P = np.asarray(P, float); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-9; m = np.stack([-d[:, 1], d[:, 0]], -1); w = np.asarray(w)[:, None]; k = len(P); V = np.stack([np.c_[P + m * w * a, np.full(k, z + h * c)] for a, c in ((.5, -1), (.42, .5), (0, 1), (-.42, .5), (-.5, -1))], 1); i = (np.arange(k - 1)[:, None] * 5 + np.arange(4)).ravel(); s.add(V, np.concatenate([np.stack([i, i + 1, i + 6], -1), np.stack([i, i + 6, i + 5], -1)]), mat, smooth=True)
    def domes(s, P, r, h, mat, z=0., n=8):
        """볼트와 못: P (k,2)"""
        a = np.linspace(0, 2 * np.pi, n, endpoint=False); ring = [(np.cos(a) * r * c, np.sin(a) * r * c, np.full(n, z + h * q)) for c, q in ((1, -1), (1, .3), (.75, .8))]; V0 = np.concatenate([np.stack(q, -1) for q in ring] + [np.array([[0, 0, z + h]])]); F = [(k * n + i, k * n + (i + 1) % n, k * n + n + (i + 1) % n) for k in (0, 1) for i in range(n)] + [(k * n + i, k * n + n + (i + 1) % n, k * n + n + i) for k in (0, 1) for i in range(n)] + [(2 * n + i, 2 * n + (i + 1) % n, 3 * n) for i in range(n)]
        for p in P: s.add(V0 + [p[0], p[1], 0], F, mat, smooth=True)

def bake(name, t, px):
    """바로 앞에서 내려다본 그림을 굽는다. 둘레에 같은 타일을 여덟 장 둘러 구석 어둠까지 이어지게 한다"""
    import bpy
    t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='cycles'); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.render.threads_mode = 'FIXED'; s.render.threads = 6; s.cycles.use_denoising = False
    V, F, M, S = (np.concatenate(q) for q in (t.V, t.F, t.M, t.S)); py = round(px * t.H / t.W)
    def mat(n): q = bpy.data.materials.new(n); q.use_nodes = True; return q, q.node_tree.nodes, q.node_tree.links
    hm, nd, ln = mat('hi'); em = nd.new('ShaderNodeEmission'); ln.new(em.outputs[0], nd['Material Output'].inputs[0]); src = {}; a = nd.new('ShaderNodeAttribute'); a.attribute_name = 'dat'; src['dat'] = a.outputs['Color']; geo = nd.new('ShaderNodeNewGeometry')
    for k, o, mul, add in (('nor', 'Normal', .5, .5), ('pos', 'Position', 1, 2)): q = nd.new('ShaderNodeVectorMath'); q.operation = 'MULTIPLY_ADD'; ln.new(geo.outputs[o], q.inputs[0]); q.inputs[1].default_value = (mul,) * 3; q.inputs[2].default_value = (add,) * 3; src[k] = q.outputs[0]
    bv = nd.new('ShaderNodeBevel'); bv.samples = 6; bv.inputs[0].default_value = .012; dt = nd.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; ln.new(bv.outputs[0], dt.inputs[0]); ln.new(geo.outputs['Normal'], dt.inputs[1]); src['edge'] = dt.outputs['Value']
    m = bpy.data.meshes.new('hi'); m.vertices.add(len(V)); m.vertices.foreach_set('co', V.ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.ravel()); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(len(F)) * 3); m.update(calc_edges=True); m.materials.append(hm); m.polygons.foreach_set('use_smooth', S); m.attributes.new('dat', 'FLOAT_COLOR', 'FACE').data.foreach_set('color', np.c_[M, np.ones(len(M))].astype(F4).ravel())
    for i in (-1, 0, 1):
        for j in (-1, 0, 1): o = bpy.data.objects.new('hi', m); o.location = (i * t.W, j * t.H, 0); bpy.context.collection.objects.link(o)
    ao = nd.new('ShaderNodeAmbientOcclusion'); ao.samples = 1; ao.inputs['Distance'].default_value = t.ao; src['ao'] = ao.outputs['AO']
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(t.W, t.H); cam.clip_end = 20; o = bpy.data.objects.new('c', cam); o.location = (t.W / 2, t.H / 2, 5); bpy.context.collection.objects.link(o); s.camera = o; r = s.render; r.resolution_x, r.resolution_y = px, py; r.use_persistent_data = True; s.view_settings.view_transform = 'Raw'; s.cycles.pixel_filter_type = 'BOX'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGB'; r.image_settings.color_depth = '32'; r.filepath = os.path.join(CACHE, name + '.exr'); r.dither_intensity = 0; s.cycles.use_adaptive_sampling = False; s.cycles.max_bounces = 0
    os.makedirs(CACHE, exist_ok=True); c = {}
    for k, spp in (('dat', 1), ('pos', 1), ('nor', 4), ('edge', 4 if FAST else 8), ('ao', 12 if FAST else 64)):
        [ln.remove(l) for l in list(em.inputs[0].links)]; ln.new(src[k], em.inputs[0]); s.cycles.samples = spp; bpy.ops.render.render(write_still=True); img = bpy.data.images.load(r.filepath); img.colorspace_settings.name = 'Non-Color'; buf = np.empty(px * py * 4, F4); img.pixels.foreach_get(buf); c[k] = buf.reshape(py, px, 4)[..., :3].copy(); bpy.data.images.remove(img)
    os.remove(r.filepath); c['ao'] = c['ao'][..., 0]; bpy.ops.wm.read_factory_settings(use_empty=True)
    open(os.path.join(CACHE, '.gitignore'), 'w').write('*'); np.savez(os.path.join(CACHE, name + '.npz'), W=t.W, H=t.H, mat=np.round(c['dat'][..., 0]).astype(np.uint8), rnd=c['dat'][..., 1].astype(np.float16), z=(c['pos'][..., 2] - 2).astype(F4), nor=c['nor'].astype(np.float16), edge=c['edge'][..., 0].astype(np.float16), ao=c['ao'].astype(np.float16)); print(f'{name}: 면 {len(F)}, {px}x{py}, {time.time() - t0:.0f}초', flush=True)

if __name__ == '__main__':
    sys.path.insert(0, HERE); import shapes, skin
    names = [a for a in sys.argv[1:] if a[0] != '-']
    if names[0] == 'pack': skin.pack(names[1:])
    else:
        for n in names: bake(n, *shapes.ALL[n]())
