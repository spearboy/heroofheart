"""가게 안을 짓는 도구: 도형을 마감별로 모았다가 블렌더 물체로 만들고 그린다. x 오른쪽, y 안쪽, z 위(m). 유리는 y=0, 바닥은 z=0"""
import os, sys
os.environ.setdefault('OMP_NUM_THREADS', '6')
import numpy as np
from math import pi, sin, cos, atan, hypot
W, H, D, F = 3.9, 2.925, 2.6, 4.5      # 방의 폭, 높이, 깊이, 유리에서 사진기까지(m). src/surface.js 의 store 와 같은 수
SILL, TOP = .475, .975                 # 진열대 그림의 아래 끝과 높이
rgb = lambda h: tuple((int(h[i:i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5))

class Kit:
    def __init__(s, seed=1): s.g = {}; s.r = np.random.default_rng(seed)
    def u(s, a=0., b=1.): return float(s.r.uniform(a, b))
    def pick(s, L): return L[int(s.r.integers(len(L)))]
    def add(s, fin, V, F, col, smooth=False):
        """마감 fin 의 덩어리에 점과 면을 더한다. col 은 '#rrggbb' 나 (r, g, b) 선형"""
        c = rgb(col) if isinstance(col, str) else col; L = s.g.setdefault((fin, smooth), [[], [], [], 0]); L[0].append(np.asarray(V, float).reshape(-1, 3)); L[1] += [tuple(i + L[3] for i in f) for f in F]; L[2].append(np.tile(c, (len(L[0][-1]), 1))); L[3] += len(L[0][-1])
    def box(s, fin, col, x0, x1, y0, y1, z0, z1, yaw=0., tilt=0.):
        V = np.array([(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)], float); c = V.mean(0)
        if yaw or tilt:
            q = V - c; ct, st = cos(tilt), sin(tilt); q = np.c_[q[:, 0], q[:, 1] * ct - q[:, 2] * st, q[:, 1] * st + q[:, 2] * ct]; cy, sy = cos(yaw), sin(yaw); V = np.c_[q[:, 0] * cy - q[:, 1] * sy, q[:, 0] * sy + q[:, 1] * cy, q[:, 2]] + c
        s.add(fin, V, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], col)
    def block(s, fin, col, x, y, z, w, d, h, yaw=0.): s.box(fin, col, x - w / 2, x + w / 2, y - d / 2, y + d / 2, z, z + h, yaw)
    def lathe(s, fin, col, x, y, z, prof, n=18, smooth=True, R=None):
        """(반지름, 높이) 목록을 세로축으로 돌린 것. R 은 3×3 회전"""
        a = np.linspace(0, 2 * pi, n, endpoint=False); V = np.array([(r * cos(t), r * sin(t), h) for r, h in prof for t in a]); V = V @ R.T if R is not None else V; m = len(prof)
        F = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)]; s.add(fin, V + (x, y, z), F + [tuple(range(n))[::-1]] * (prof[0][0] > 1e-4) + [tuple(range((m - 1) * n, m * n))] * (prof[-1][0] > 1e-4), col, smooth)
    def cyl(s, fin, col, x, y, z, r, h, n=18, R=None, r1=None): s.lathe(fin, col, x, y, z, [(r, 0), (r, 0), (r if r1 is None else r1, h), (r if r1 is None else r1, h)], n, False, R)
    def ball(s, fin, col, x, y, z, rx, ry=None, rz=None, n=16, m=10, R=None, squash=None):
        ry, rz = ry or rx, rz or rx; a = np.linspace(0, 2 * pi, n, endpoint=False); b = np.linspace(-pi / 2, pi / 2, m); V = np.array([(rx * cos(q) * cos(t), ry * cos(q) * sin(t), rz * sin(q)) for q in b for t in a]); V = squash(V) if squash else V; V = V @ R.T if R is not None else V
        s.add(fin, V + (x, y, z), [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)], col, True)
    def tube(s, fin, col, P, r, n=8):
        P = np.asarray(P, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; up = np.where(np.abs(T[:, 2:]) > .9, [[1., 0, 0]], [[0, 0, 1.]]); A = np.cross(T, up); A /= np.linalg.norm(A, axis=1, keepdims=True); B = np.cross(A, T); a = np.linspace(0, 2 * pi, n, endpoint=False); r = np.broadcast_to(r, len(P)); V = np.array([P[i] + r[i] * (cos(t) * A[i] + sin(t) * B[i]) for i in range(len(P)) for t in a]); m = len(P)
        s.add(fin, V, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(m - 1) for j in range(n)] + [tuple(range(n))[::-1], tuple(range((m - 1) * n, m * n))], col, True)
    def ring(s, fin, col, x, y, z, R0, r, R=None, n=28, sx=1.):
        a = np.linspace(0, 2 * pi, n + 1); P = np.c_[R0 * sx * np.cos(a), a * 0, R0 * np.sin(a)]; P = P @ R.T if R is not None else P; s.tube(fin, col, P + (x, y, z), r, 6)
    def plate(s, fin, col, P, x, y, z, d, yaw=0.):
        """세로로 선 다각형 P [(x, z)…](시계 반대 방향)을 안쪽으로 d 만큼 두껍게"""
        n = len(P); c, q = cos(yaw), sin(yaw); V = [(x + a * c - e * q, y + a * q + e * c, z + b) for e in (0, d) for a, b in P]; s.add(fin, V, [tuple(range(n)), tuple(range(n, 2 * n))[::-1]] + [((i + 1) % n, i, i + n, (i + 1) % n + n) for i in range(n)], col)

RX = lambda a: np.array([[1, 0, 0], [0, cos(a), -sin(a)], [0, sin(a), cos(a)]]); RY = lambda a: np.array([[cos(a), 0, sin(a)], [0, 1, 0], [-sin(a), 0, cos(a)]]); RZ = lambda a: np.array([[cos(a), -sin(a), 0], [sin(a), cos(a), 0], [0, 0, 1]])

def material(fin):
    """마감: 점의 색에 얼룩을 곱하고 모서리를 살짝 둥글린다"""
    import bpy
    m = bpy.data.materials.new(fin); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']; at = N.new('ShaderNodeAttribute'); at.attribute_name = 'c'
    if fin == 'glow': e = N.new('ShaderNodeEmission'); L.new(at.outputs['Color'], e.inputs[0]); L.new(e.outputs[0], N['Material Output'].inputs[0]); return m
    rough, metal, scale, amt = dict(matte=(.78, 0, (9, 9, 9), .35), satin=(.42, 0, (14, 14, 14), .25), gloss=(.1, 0, (5, 5, 5), .15), metal=(.3, 1, (10, 10, 30), .35), wood=(.45, 0, (3, 3, 42), .6), woodx=(.45, 0, (3, 42, 42), .6), woody=(.45, 0, (42, 3, 42), .6), cloth=(.95, 0, (30, 30, 30), .3), wall=(.85, 0, (2.2, 2.2, 2.2), .4), tilexz=(.3, 0, (6, 6, 6), .25), tileyz=(.3, 0, (6, 6, 6), .25), tilexy=(.4, 0, (4, 4, 4), .35), crust=(.7, 0, (26, 26, 26), .75), skin=(.25, 0, (20, 20, 20), .5))[fin]
    g = N.new('ShaderNodeNewGeometry'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale; L.new(g.outputs['Position'], mp.inputs[0]); nz = N.new('ShaderNodeTexNoise'); nz.inputs['Detail'].default_value = 5; L.new(mp.outputs[0], nz.inputs['Vector'])
    r = N.new('ShaderNodeMapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = 1 - amt; r.inputs[4].default_value = 1 + amt * .6; L.new(nz.outputs['Fac'] if 'Fac' in nz.outputs else nz.outputs[0], r.inputs[0])
    mul = N.new('ShaderNodeVectorMath'); mul.operation = 'SCALE'; L.new(at.outputs['Color'], mul.inputs[0]); L.new(r.outputs[0], mul.inputs['Scale']); col = mul.outputs[0]
    if fin.startswith('tile'):
        sp = N.new('ShaderNodeSeparateXYZ'); L.new(g.outputs['Position'], sp.inputs[0]); cb = N.new('ShaderNodeCombineXYZ'); a, c = dict(xz=(0, 2), yz=(1, 2), xy=(0, 1))[fin[4:]]; L.new(sp.outputs[a], cb.inputs[0]); L.new(sp.outputs[c], cb.inputs[1]); t = N.new('ShaderNodeTexBrick'); L.new(cb.outputs[0], t.inputs['Vector']); big = fin == 'tilexy'
        for k, v in dict(Scale=1, **{'Mortar Size': .006 if big else .004, 'Brick Width': .3 if big else .15, 'Row Height': .3 if big else .15}).items(): t.inputs[k].default_value = v
        t.offset = 0; t.inputs['Color1'].default_value = (1, 1, 1, 1); t.inputs['Color2'].default_value = (.82, .82, .82, 1); t.inputs['Mortar'].default_value = (.3, .3, .3, 1); q = N.new('ShaderNodeVectorMath'); q.operation = 'MULTIPLY'; L.new(col, q.inputs[0]); L.new(t.outputs['Color'], q.inputs[1]); col = q.outputs[0]
    L.new(col, b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if fin not in ('wall', 'tilexz', 'tileyz', 'tilexy', 'cloth'): bv = N.new('ShaderNodeBevel'); bv.samples = 4; bv.inputs[0].default_value = .006; L.new(bv.outputs[0], b.inputs['Normal'])
    if fin in ('crust', 'cloth'): bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .5; bp.inputs['Distance'].default_value = .01; L.new(nz.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
    return m

def render(kit, file, lights, shelf=False, spp=96, fast=False):
    """shelf 면 진열대 줄만 바로 앞에서 투명 바탕으로, 아니면 방을 사진기 자리에서 그린다. lights: [(x, y, z, 가로, 세로, 세기 W, 빛깔)]"""
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='cycles'); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.render.threads_mode = 'FIXED'; S.render.threads = 6; C = S.cycles; C.samples = 24 if fast else spp; C.max_bounces = 5; C.sample_clamp_indirect = 4; C.use_denoising = True
    try: C.denoiser = 'OPENIMAGEDENOISE'
    except TypeError: C.use_denoising = False
    M = {}
    for (fin, smooth), (V, Fa, Co, _) in kit.g.items():
        m = bpy.data.meshes.new(fin); m.from_pydata(np.concatenate(V).tolist(), [], Fa); a = m.attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[np.concatenate(Co), np.ones(len(a.data))].astype(np.float32).ravel()); m.polygons.foreach_set('use_smooth', [smooth] * len(m.polygons)); m.materials.append(M.setdefault(fin, None) or M.__setitem__(fin, material(fin)) or M[fin]); m.update(); bpy.context.collection.objects.link(bpy.data.objects.new(fin, m))
    for x, y, z, w, h, e, c in lights: l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y, l.energy, l.color = w, h, e, c; o = bpy.data.objects.new('l', l); o.location = (x, y, z); o.rotation_euler = (1.1, 0, 0) if y < 0 else (0, 0, 0); bpy.context.collection.objects.link(o)
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.05, .06, .08, 1)
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); S.camera = o; o.rotation_euler = (pi / 2, 0, 0); c.sensor_fit = 'HORIZONTAL'; R = S.render; R.resolution_x, R.resolution_y = 640, 160 if shelf else 480; R.resolution_percentage = 100; R.film_transparent = shelf
    if shelf: a = .24; c.type = 'ORTHO'; c.ortho_scale = W; o.location = (0, .3 - 3 * cos(a), SILL + TOP / 2 + 3 * sin(a)); o.rotation_euler = (pi / 2 - a, 0, 0)          # 조금 내려다보아 물건의 윗면이 보이게
    else: c.angle = 2 * atan(W / 2 / F); o.location = (0, -F, H / 2); c.clip_start = .1
    S.view_settings.view_transform = 'Standard'; R.image_settings.file_format = 'PNG'; R.image_settings.color_mode = 'RGBA'; R.filepath = file; bpy.ops.render.render(write_still=True)
