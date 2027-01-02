"""이야기 장면의 실내 무대 다섯 차림(cellar, pit, study, office, den)을 짓고 Cycles 로 빛을 굽는다. src/rooms.js 가 읽는다.
  rooms.py tex                재질 칸(roomtex.py) → assets/rooms.glb
  rooms.py cellar [pit …]     무대를 짓고 구워 → assets/room_<이름>.glb (SPP 표본 수, LM 빛 그림 크기)
좌표는 게임과 같다: x 오른쪽, y 위, z 앞(카메라 쪽), 단위 m. 벽은 안쪽만 보이는 한 면이다.
빛 그림(room_*.glb 의 jpg)의 세 칸은 서로 다른 등 무리다: 게임이 무리마다 색과 세기를 곱해 흔들고 맥박치게 한다. 제곱근으로 적고 lm 에 배율을 남긴다"""
import io, json, os, struct, sys, time
os.environ.setdefault('OMP_NUM_THREADS', '8'); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import roomtex as RT
from oven import bpy, pack, scene, mesh, spread
from forge import *
from PIL import Image
LI = {k: i for i, k in enumerate(RT.LAY + RT.PIC)}; MEAN = {}; PAD = 2; THREADS = int(os.environ.get('THREADS', 14)); rs = np.random.RandomState(3)
OUT = RT.ASSET

class Piece(Model):
    """조각 하나. 면마다 되풀이 재질 칸의 그림 좌표(t)와 빛 그림 좌표(T, i)를 따로 갖는다. px 를 정하면 그 뒤의 도형은 제 빛 그림 대신 상자 껍데기(skin)의 것을 비춰 쓴다"""
    def __init__(s, name, dens=46): super().__init__(name, dens); s.nofar = True; s.bk = []; s.px = None; s.live = s.sep = s.ghost = False; s.use('plaster')
    def use(s, lay, col='#ffffff', rough=1., metal=0., emit=0., grp=1, rot=0, k=1., rect=None, world=0): s.mt = (LI[lay], np.sqrt(lin(col)) if isinstance(col, str) else np.sqrt(np.array(col, float)), rough, metal, emit, grp, rot, k, rect, world); return s
    def _hi(s, *a): pass
    def _add(s, L, V, F, uv, isl, dup):
        super()._add(L, V, F, uv, isl, dup); e = L[-1]; n = len(e['P']); lay, col, rough, metal, emit, grp, rot, k, rect, world = s.mt; wh = np.array([s.isl[i][:2] for i in e['i']]).reshape(-1, 1, 2); T_ = e['T']
        if world: t = e['P'][..., [0, 2]] * k / RT.TILE[RT.LAY[lay]]
        elif rect is not None: q = np.clip(T_ / wh, 0, 1); q = q[..., ::-1] if rot else q; x0, y0, x1, y1 = np.array(rect) / 512; t = np.stack([x0 + q[..., 0] * (x1 - x0), y1 + q[..., 1] * (y0 - y1)], -1)
        else: o = np.random.RandomState(abs(hash_(s.name)) % 9973).rand(len(s.isl) + 1, 2)[e['i']][:, None]; t = (T_[..., ::-1] if rot else T_) * k / RT.TILE[RT.LAY[lay]] + o; t[..., 1] *= -1
        e |= dict(t=t, c=np.tile(col, (n, 1)), m=np.tile([lay, rough, metal, emit, grp], (n, 1)), ghost=np.full(n, s.ghost))
        if s.px:
            f = unit(np.cross(e['P'][:, 1] - e['P'][:, 0], e['P'][:, 2] - e['P'][:, 0])); c = e['P'].mean(1); sc = np.stack([f @ n_ - .35 * abs((c - o) @ n_) for n_, o, a, b, w, h, i in s.px], 1); j = sc.argmax(1); e['px'] = True; e['i'] = np.array([s.px[q][6] for q in j]); T1 = np.zeros((n, 3, 2))
            for q, (n_, o, a, b, w, h, i) in enumerate(s.px): z = j == q; T1[z] = np.stack([np.clip((e['P'][z] - o) @ a, .005, w - .005), np.clip((e['P'][z] - o) @ b, .005, h - .005)], -1)
            e['T'] = T1
    def skin(s, *Q, bake=True, probe=False):
        """빛 그림만 받는 네모들 [(모서리, 오른쪽 변, 위쪽 변)] → px 에 넣을 값. 굽는 모델에만 들어간다. probe: 그 자리의 빛만 재고 다른 것에 그늘을 지우지 않는다"""
        out = []
        for o, u, v in Q:
            o, u, v = (np.array(x, float) for x in (o, u, v)); w, h = size(u), size(v); i = s._isl(w, h); M = s.M; P = ap(M, np.array([[o, o + u, o + u + v], [o, o + u + v, o + v]]).reshape(-1, 3)).reshape(2, 3, 3); o, a, b = ap(M, o[None])[0], M[:3, :3] @ u / w, M[:3, :3] @ v / h
            if bake: s.bk.append(dict(P=P, T=np.array([[[0, 0], [w, 0], [w, h]], [[0, 0], [w, h], [0, h]]], float), i=np.full(2, i), c=np.tile(s.mt[1], (2, 1)), m=np.tile([s.mt[0], 1, 0, 0, 1], (2, 1)), probe=probe))
            out.append((np.cross(a, b), o, a, b, w, h, i))
        return out
    def shell(s, w, h, d, x=0, y=0, z=0, faces='+x-x+y+z-z', bake=True):
        """상자 껍데기(밑면 가운데가 x, y, z)"""
        a, b, c = w / 2, h, d / 2; D = {'+z': ((-a, 0, c), (w, 0, 0), (0, h, 0)), '-z': ((a, 0, -c), (-w, 0, 0), (0, h, 0)), '+x': ((a, 0, c), (0, 0, -d), (0, h, 0)), '-x': ((-a, 0, -c), (0, 0, d), (0, h, 0)), '+y': ((-a, b, c), (w, 0, 0), (0, 0, -d)), '-y': ((-a, 0, -c), (w, 0, 0), (0, 0, d))}
        return s.skin(*[(np.add(D[f][0], (x, y, z)), *D[f][1:]) for f in (faces[i:i + 2] for i in range(0, len(faces), 2))], bake=bake)
    def quad(s, o, u, v, nu=1, nv=1): o, u, v = (np.array(x, float) for x in (o, u, v)); s.sheet(o + u * np.linspace(0, 1, nu + 1)[None, :, None] + v * np.linspace(0, 1, nv + 1)[:, None, None], two=False)
    def poly(s, rings, M=np.eye(4)):
        """xy 평면의 다각형(뒤의 것은 구멍). +z 를 본다"""
        V = np.concatenate([np.asarray(r, float) for r in rings]); F = fill(rings); a = V[F]; z = (a[:, 1, 0] - a[:, 0, 0]) * (a[:, 2, 1] - a[:, 0, 1]) - (a[:, 1, 1] - a[:, 0, 1]) * (a[:, 2, 0] - a[:, 0, 0]); F[z < 0] = F[z < 0][:, ::-1]; q = V - V.min(0); i = s._isl(*np.ptp(V, 0)); s.g += 1
        with s.at(M): s._add(s.low, np.c_[V, V[:, :1] * 0], F, q[F], np.full(len(F), i), np.zeros(len(F), bool))
    def beam(s, p, q, w, h, up=(0, 1, 0), **k):
        """두 점을 잇는 각재"""
        p, q = np.array(p, float), np.array(q, float); a = unit(q - p); c = unit(np.cross(a, up)); b = np.cross(c, a); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = a, b, c, (p + q) / 2
        with s.at(M): s.box(size(q - p), h, w, **k)
    def soft(s, w, h, d, r=.05, n=3, top=.0, **k):
        """푹신한 것: 모서리가 둥근 상자. top: 윗면이 볼록한 높이"""
        ring = lambda i, y: np.stack([(q := fillet(rect(w - 2 * i, d - 2 * i), max(r - i, .004), n, True))[:, 0], np.full(len(q), y), -q[:, 1]], -1); t = np.linspace(0, pi / 2, 4); E = [(r * (1 - sin(a)), r * (1 - cos(a))) for a in t]; L = [ring(i, y) for i, y in E] + [ring(i, h - y) for i, y in E[::-1]]
        if top: L += [ring(r + (min(w, d) / 2 - r) * u * .8, h + top * (1 - (1 - u) ** 2)) for u in (.35, .8)]
        P = np.stack(L); su = np.r_[0, np.cumsum(size(np.roll(P[3], -1, 0) - P[3]))]
        with s.at(T(k.get('x', 0), k.get('y', 0), k.get('z', 0)), k.get('R', np.eye(4))): s.stack(P, P, su, run(P[:, 0]), True, (0, 1))
def hash_(t): return sum(ord(c) * (i * 31 + 7) for i, c in enumerate(t))

class Room:
    """무대 하나: 조각들과 놓는 자리. lamps: {무리: 등 만들기 함수}"""
    def __init__(s, name): s.name, s.it, s.extra = name, [], {}
    def put(s, p, *Ms, tint=None): s.it.append((p, [M for M in (Ms or [np.eye(4)])], tint)); return p

# ── 빛 그림 자리 나누기
def layout(room, W, H):
    """조각마다 빛 그림 칸을 놓는다. 한 번만 쓰는 조각은 섬마다, 여러 번 쓰는 조각은 한 묶음으로"""
    lo, hi, best = .1, 4., None
    for _ in range(9):
        G = (lo + hi) / 2; rects, own = [], []
        for k, (p, Ms, _) in enumerate(room.it):
            if p.live: continue
            px = [(int(np.ceil(w * d * G)) + 2 * PAD, int(np.ceil(h * d * G)) + 2 * PAD) for w, h, d in p.isl]
            if len(Ms) == 1: p.pos = None; own += [(k, 0, i) for i in range(len(px))]; rects += px
            else: w = max(max(q[0] for q in px), int(np.sqrt(sum(a * b for a, b in px) * 1.12))); p.pos, h = pack(px, w); own += [(k, j, -1) for j in range(len(Ms))]; rects += [(w, h)] * len(Ms)
        ok = max(r[0] for r in rects) <= W; pos = pack(rects + [(8, 8)], W, H)[0] if ok else None
        if pos is None: hi = G
        else: lo = G; best = (G, pos, own, [dict(p.__dict__).get('pos') for p, *_ in room.it], sum(a * b for a, b in rects) / W / H)
    G, pos, own, pp, fill_ = best; at = {o: pos[i] for i, o in enumerate(own)}; print(f'  빛 그림 {W}x{H}: m 당 {46 * G:.0f}픽셀, 채움 {fill_:.0%}, 조각 {len(own)}'); return G, at, pp, pos[-1]
def place(p, G, at, pp, k, e):
    """면의 빛 그림 좌표(픽셀, 줄은 아래로): 첫 자리 것. 여러 번 쓰는 조각은 여기에 자리 차이를 더한다"""
    d = np.array([q[2] for q in p.isl])[e['i']][:, None] * G; hh = np.array([np.ceil(h * d_ * G) for w, h, d_ in p.isl])[e['i']][:, None]
    o = np.array([at[k, 0, i] for i in e['i']] if pp[k] is None else np.array(pp[k])[e['i']] + at[k, 0, -1], float)[:, None]; T_ = e['T']; return np.stack([T_[..., 0] * d + PAD + o[..., 0], hh - T_[..., 1] * d + PAD + o[..., 1]], -1)

def bake(room, W, H, spp):
    t0 = time.time(); G, at, pp, cst = layout(room, W, H); s = scene(); s.render.threads = THREADS; s.cycles.samples = spp; s.cycles.max_bounces = 5; s.cycles.diffuse_bounces = 4; s.cycles.use_denoising = False; s.cycles.sample_clamp_indirect = 4; Ps, Us, Cs, Gs = [], [], [], []
    for k, (p, Ms, tint) in enumerate(room.it):
        if p.live: continue
        E = [e for e in p.low if 'px' not in e and not e['ghost'].any()] + p.bk
        for j, M in enumerate(Ms):
            off = np.zeros(2) if pp[k] is None else np.subtract(at[k, j, -1], at[k, 0, -1])
            for e in E: Ps.append(ap(M, e['P'].reshape(-1, 3))); Us.append((place(p, G, at, pp, k, e) + off).reshape(-1, 2)); Cs.append(np.repeat(e['c'] ** 2 * MEAN_(e['m'][:, 0]) * (1 if tint is None else np.array(tint[j]) ** 2), 3, 0)); Gs.append(np.full(len(Ps[-1]) // 3, e.get('probe', False)))
    P, U, C, pr = (np.concatenate(x) for x in (Ps, Us, Cs, Gs)); n = len(P) // 3; uv = U / [W, H]; uv[:, 1] = 1 - uv[:, 1]; mt = bpy.data.materials.new('m'); mt.use_nodes = True; nd, ln = mt.node_tree.nodes, mt.node_tree.links; nd.remove(nd['Principled BSDF']); df = nd.new('ShaderNodeBsdfDiffuse'); ln.new(df.outputs[0], nd['Material Output'].inputs[0]); a = nd.new('ShaderNodeAttribute'); a.attribute_name = 'col'; ln.new(a.outputs['Color'], df.inputs[0])
    img = bpy.data.images.new('b', W, H, float_buffer=True, alpha=True); img.colorspace_settings.name = 'Non-Color'; t = nd.new('ShaderNodeTexImage'); t.image = img; nd.active = t; obs = []
    for k in (~pr, pr):
        if k.any(): q = np.repeat(k, 3); obs.append(mesh('room', P[q], np.arange(q.sum()).reshape(-1, 3), mt, None, uv[q], attr=[('col', 'CORNER', 'FLOAT_COLOR', np.c_[np.clip(C[q], 0, .9), np.ones(q.sum())])]))
    for o in obs[1:]: o.visible_camera = o.visible_diffuse = o.visible_glossy = o.visible_transmission = o.visible_shadow = False
    buf = np.empty(W * H * 4, np.float32); out, scl = [], []; bpy.context.view_layer.objects.active = obs[0]; [o.select_set(True) for o in obs]
    def light(kind, pos, power, to=None, sx=.1, sy=None, blend=.15, ang=1.2):
        l = bpy.data.lights.new('l', kind); l.energy = power; l.color = (1, 1, 1)
        if kind == 'AREA': l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy or sx
        elif kind == 'SUN': l.angle = sx
        else: l.shadow_soft_size = sx
        if kind == 'SPOT': l.spot_size = ang; l.spot_blend = blend
        o = bpy.data.objects.new('l', l); o.location = pos; bpy.context.collection.objects.link(o)
        if to is not None: o.rotation_euler = (Vector(pos) - Vector(to)).to_track_quat('Z', 'Y').to_euler()
        return o
    hit = np.zeros((H, W), bool)
    for g, f in enumerate(room.lamps):
        t1 = time.time(); ls = []
        if f == 'ao': s.world.light_settings.distance = 1.4; bpy.ops.object.bake(type='AO', margin=0, use_clear=True)
        else: ls = f(light); ls = ls if isinstance(ls, list) else [ls]; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True)
        img.pixels.foreach_get(buf); q = buf.reshape(H, W, 4)[::-1]; hit |= q[..., 3] > .5; out.append(q[..., :3].mean(2).copy()); [bpy.data.objects.remove(o) for o in ls]; print(f'  무리 {g}: {time.time() - t1:.0f}초, 가운데값 {np.median(out[-1][hit]):.3f}, 밝은 곳 {np.percentile(out[-1][hit], 99):.2f}', flush=True)
    A = []
    for q in out:
        q = soften(q, hit) if spp < 1500 else q; q = spread(np.repeat(q[..., None], 3, 2), hit, 6)[..., 0]; k = max(float(np.percentile(q[hit], 99.6)), 1e-4); scl.append(k); A.append(np.sqrt(np.clip(q / k, 0, 1)))
    x, y = cst; A = np.stack(A, -1); A[y:y + 8, x:x + 8] = np.sqrt(.18); print(f'  굽기 {time.time() - t0:.0f}초, 면 {n}'); return G, at, pp, cst, A, scl
def soften(q, hit):
    """표본 잡음 지우기: 이웃과 비슷한 밝기끼리만 섞는다(그림자 가장자리는 남긴다)"""
    for it, r in ((0, 1), (1, 2), (2, 1)):
        s_, w_ = np.zeros_like(q), np.zeros_like(q); L = np.log(np.maximum(q, 1e-4))
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1): a = np.roll(q, (dy * r, dx * r), (0, 1)); b = np.roll(hit, (dy * r, dx * r), (0, 1)); k = b * np.exp(-((np.roll(L, (dy * r, dx * r), (0, 1)) - L) / .35) ** 2) * (1 if dx == dy == 0 else .7 if dx * dy == 0 else .5); s_ += a * k; w_ += k
        q = np.where(hit, s_ / np.maximum(w_, 1e-6), q)
    return q
def MEAN_(lay):
    """재질 칸마다의 평균 색(튀는 빛 계산용)"""
    f = os.path.join(CACHE, 'mean.npy')
    if 'a' not in MEAN: MEAN['a'] = np.load(f) if os.path.exists(f) else np.full((24, 3), .5)
    return MEAN['a'][lay.astype(int)] * np.where(lay < 16, 2, 1)[:, None]

# ── glb 로 내기
CACHE = os.path.join(HERE if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'forge.py')) else os.path.dirname(os.path.abspath(__file__)), '.rooms'); os.makedirs(CACHE, exist_ok=True)
class Glb:
    def __init__(s): s.B, s.bv, s.acc, s.nodes, s.meshes, s.img = bytearray(), [], [], [], [], []
    def put(s, b, **k): s.B.extend(b'\0' * (-len(s.B) % 4)); s.bv.append(dict(buffer=0, byteOffset=len(s.B), byteLength=len(b), **k)); s.B.extend(b); return len(s.bv) - 1
    def ac(s, a, ct, ty, stride=None, **k): s.acc.append(dict(bufferView=s.put(a.tobytes(), target=34962 if ty != 'SCALAR' else 34963, **({'byteStride': stride} if stride else {})), componentType=ct, count=len(a), type=ty, **k)); return len(s.acc) - 1
    def image(s, im, **k): f = io.BytesIO(); im.save(f, **k); s.img.append(dict(bufferView=s.put(f.getvalue()), mimeType='image/' + k['format'].lower())); return len(f.getvalue())
    def save(s, out, mat):
        ext = sorted({'EXT_texture_webp'} if any('webp' in i['mimeType'] for i in s.img) else set()) + ['KHR_mesh_quantization']; tex = [dict(sampler=0, **(dict(extensions=dict(EXT_texture_webp=dict(source=i))) if 'webp' in q['mimeType'] else dict(source=i))) for i, q in enumerate(s.img)]
        s.B.extend(b'\0' * (-len(s.B) % 4)); js = dict(asset=dict(version='2.0', generator='tools/props/rooms'), scene=0, scenes=[dict(nodes=list(range(len(s.nodes))))], nodes=s.nodes, meshes=s.meshes, accessors=s.acc, bufferViews=s.bv, images=s.img, samplers=[dict(magFilter=9729, minFilter=9729)], textures=tex, materials=[mat], extensionsUsed=ext, extensionsRequired=ext, buffers=[dict(byteLength=len(s.B))])
        j = json.dumps(js, ensure_ascii=False, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(out, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(j) + len(s.B)) + struct.pack('<I', len(j)) + b'JSON' + j + struct.pack('<I', len(s.B)) + b'BIN\0' + bytes(s.B)); return os.path.getsize(out)
def export(room, W, H, G, at, pp, cst, A, scl):
    g = Glb(); tri = tot = 0
    for k, (p, Ms, tint) in enumerate(room.it):
        L = p.low; P, Nn, t, c, m = (np.concatenate([e[q] for e in L]) for q in 'PNtcm'); U = np.full((len(P), 3, 2), 0.) + np.array(cst) + 4 if p.live else np.concatenate([place(p, G, at, pp, k, e) for e in L]); f3 = lambda a: np.repeat(a, 3, 0)
        K = np.concatenate([np.round(P.reshape(-1, 3) * 4000), np.round(Nn.reshape(-1, 3) * 60), np.round(t.reshape(-1, 2) * 2048), np.round(U.reshape(-1, 2) * 8), np.round(f3(c) * 255), np.round(f3(m) * 50)], 1).astype(np.int64); _, i, q = np.unique(K, axis=0, return_index=True, return_inverse=True); q = q.ravel(); o = np.argsort(np.argsort(i)); i = np.sort(i); F = o[q].astype(np.uint32)
        P, Nn, t, U, c, m = P.reshape(-1, 3)[i], Nn.reshape(-1, 3)[i], t.reshape(-1, 2)[i], U.reshape(-1, 2)[i], f3(c)[i], f3(m)[i]; t = t - np.floor(t.min(0)); ts = max(1., float(t.max()) * 1.0001); sc = float(abs(P).max()) * 1.0001; q16 = np.round(P / sc * 32767).astype('<i2'); pad = lambda a, t_: np.pad(a, ((0, 0), (0, 1))).astype(t_)
        at_ = dict(POSITION=g.ac(pad(q16, '<i2'), 5122, 'VEC3', 8, normalized=True, min=q16.min(0).tolist(), max=q16.max(0).tolist()), NORMAL=g.ac(pad(np.round(Nn * 127), 'i1'), 5120, 'VEC3', 4, normalized=True), TEXCOORD_0=g.ac(np.round(t / ts * 65535).astype('<u2'), 5123, 'VEC2', normalized=True), TEXCOORD_1=g.ac(np.round(np.clip(U / [W, H], 0, 1) * 65535).astype('<u2'), 5123, 'VEC2', normalized=True), COLOR_0=g.ac(np.round(np.clip(np.c_[c, m[:, 3] / 8], 0, 1) * 255).astype('u1'), 5121, 'VEC4', normalized=True), _M=g.ac(np.clip(np.c_[m[:, 0], m[:, 1] * 100, m[:, 2] * 255, m[:, 4]], 0, 255).round().astype('u1'), 5121, 'VEC4'))
        g.meshes.append(dict(name=p.name, primitives=[dict(attributes=at_, indices=g.ac(F.astype('<u2' if len(P) < 65536 else '<u4'), 5123 if len(P) < 65536 else 5125, 'SCALAR'), material=0)]))
        for j, M in enumerate(Ms):
            off = [0, 0] if pp[k] is None or p.live else (np.subtract(at[k, j, -1], at[k, 0, -1]) / [W, H]).round(6).tolist(); g.nodes.append(dict(name=p.name, mesh=len(g.meshes) - 1, matrix=(M @ S(sc)).T.ravel().round(6).tolist(), extras=dict(o=off, t=round(ts, 5), **({'c': np.round(tint[j], 3).tolist()} if tint is not None else {}), **({'live': 1} if p.live or p.sep else {})))); tri += len(F) // 3; tot += len(P)
    geo = len(g.B) if not room.extra.pop('_', 0) else 0; im = Image.fromarray((A * 255 + .5).astype(np.uint8)); im.save(os.path.join(CACHE, room.name + '_lm.png')); n = g.image(im, format='JPEG', quality=int(os.environ.get('JQ', 88)), subsampling=0); out = os.path.join(OUT, f'room_{room.name}.glb'); z = g.save(out, dict(name=room.name, occlusionTexture=dict(index=0, texCoord=1), extras=dict(lm=[round(v, 5) for v in scl], **room.extra)))
    b = open(out, 'rb').read(); import gzip; b = gzip.compress(b, 9, mtime=0); open(out, 'wb').write(b); z = len(b)      # 좌표는 두 배로 눌린다. 게임은 DecompressionStream 으로 푼다
    print(f'  {out}: {z / 1024:.0f}KB (모델 {geo / 1024:.0f}, 빛 {n / 1024:.0f}), 놓은 면 {tri}, 꼭짓점 {tot}')
def tex():
    C = np.concatenate([RT.srgb(RT.TEX(k)[0]) for k in RT.LAY] + [RT.TEX(k) for k in RT.PIC]); Nn = np.concatenate([RT.TEX(k)[1] for k in RT.LAY]); np.save(os.path.join(CACHE, 'mean.npy'), RT.lin_(C).reshape(24, -1, 3).mean(1)); g = Glb(); im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); a = g.image(im(C), format='WEBP', quality=int(os.environ.get('CQ', 80)), method=6); b = g.image(im(Nn), format='WEBP', quality=int(os.environ.get('NQ', 76)), method=6)
    p = np.array([[0, 0, 0], [1, 0, 0], [0, 1, 0]], '<f4'); g.meshes.append(dict(primitives=[dict(attributes=dict(POSITION=g.ac(p, 5126, 'VEC3', min=[0, 0, 0], max=[1, 1, 0])), material=0)])); g.nodes.append(dict(mesh=0)); z = g.save(os.path.join(OUT, 'rooms.glb'), dict(name='rooms', pbrMetallicRoughness=dict(baseColorTexture=dict(index=0)), normalTexture=dict(index=1))); print(f'rooms.glb {z / 1024:.0f}KB (색 {a / 1024:.0f}, 결 {b / 1024:.0f})')
if __name__ == '__main__':
    from roomset import SETS
    for n in sys.argv[1:] or SETS:
        if n == 'tex': tex(); continue
        r = SETS[n](); W = int(os.environ.get('LM', 1536)); print(n, flush=True); export(r, W, W, *bake(r, W, W, int(os.environ.get('SPP', 256))))
