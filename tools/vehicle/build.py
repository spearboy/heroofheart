"""탈것을 만든다.  build.py view 그림.jpg [이름 …]  미리 보기 /  build.py check  뒤집힌 면 찾기 /  build.py pack  → assets/vehicle.glb"""
import os, sys
os.environ.setdefault('OMP_NUM_THREADS', '6'); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, struct, time
from shape import *
import bpy, cars, bike
from oven import mesh
OUT = os.path.join(HERE, '.cache'); os.makedirs(OUT, exist_ok=True); open(os.path.join(OUT, '.gitignore'), 'w').write('*')

def low_wheels(m, k):
    """먼 모델에는 바퀴를 붙여 둔다. 가까운 모델의 바퀴는 게임에서 굴린다"""
    for x, z, r in k:
        for g in m.both():
            with m.at(T(x, r, z), S(r / .34)): m.lathe(['rubber', 'rubber', 'steel', 'under'], [(-.1, .3), (-.08, .34), (.1, .335), (.1, .215), (.06, 0)], 18, keep=True)
W = dict(sedan=[(.80, 1.4, .34), (.80, -1.36, .34)], van=[(.87, 1.55, .34), (.87, -1.5, .34)], truck=[(.86, 2.32, .44), (.86, -1.9, .44)])
def make():
    """이름 → Model. 가까운 것, _far, 켜지는 등 _lamp"""
    D = {}
    def car(n, fn, ws):
        L = Model(n + '_lamp', ground=False); fn(Model('x'), L); D[L.name] = L
        for lo in (0, 1): m = Model(n + '_far' * lo, lo); fn(m, Model('x', lo)); D[m.name] = m
        low_wheels(m, W[ws])
    for k in ('sedan', 'wagon', 'taxi', 'police'): car(k, lambda m, L, k=k: cars.sedan(m, L, k), 'sedan')
    car('van', cars.van, 'van'); car('truck', cars.truck, 'truck'); m = D['wheel'] = Model('wheel', mid=(0, 0, 0), reach=.12, ground=False); cars.wheel(m); D.update(bike.make()); return D
def pack(D, out):
    B = bytearray(); bv, acc, nodes, meshes = [], [], [], []; tris = 0
    def put(b, **k): B.extend(b'\0' * (-len(B) % 4)); bv.append(dict(buffer=0, byteOffset=len(B), byteLength=len(b), **k)); B.extend(b); return len(bv) - 1
    def ac(v, ct, ty, n, **k): acc.append(dict(bufferView=v, componentType=ct, count=n, type=ty, **k)); return len(acc) - 1
    for n, m in D.items():
        P, N, M, ao, F = m.done(); s = float(abs(P).max()) * 1.0001; q = np.round(P / s * 32767).astype('<i2'); k = len(P); pad = lambda a, t: np.pad(a, ((0, 0), (0, 4 - a.shape[1]))).astype(t).tobytes()
        a = dict(POSITION=ac(put(pad(q, '<i2'), target=34962, byteStride=8), 5122, 'VEC3', k, normalized=True, min=q.min(0).tolist(), max=q.max(0).tolist()), NORMAL=ac(put(pad(np.round(N * 127), 'i1'), target=34962, byteStride=4), 5120, 'VEC3', k, normalized=True), _MAT=ac(put(pad(np.c_[M, np.round(ao * 255)], 'u1'), target=34962, byteStride=4), 5121, 'VEC4', k))
        meshes.append(dict(name=n, primitives=[dict(attributes=a, indices=ac(put(F.astype('<u2' if k < 65536 else '<u4').tobytes(), target=34963), 5123 if k < 65536 else 5125, 'SCALAR', F.size))])); nodes.append(dict(name=n, mesh=len(meshes) - 1, scale=[s] * 3)); tris += len(F); print(f'  {n:14} 면 {len(F):6} 꼭짓점 {k:6}')
    pal = [[*(round(float(c), 4) for c in lin(h)), a] for h, a in PAL.values()]; B.extend(b'\0' * (-len(B) % 4)); js = dict(asset=dict(version='2.0', generator='tools/vehicle'), scene=0, scenes=[dict(nodes=list(range(len(nodes))), extras=dict(pal=pal))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=bv, buffers=[dict(byteLength=len(B))], extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'])
    j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(out, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(j) + len(B)) + struct.pack('<I', len(j)) + b'JSON' + j + struct.pack('<I', len(B)) + b'BIN\0' + bytes(B)); print(f'{out}: {os.path.getsize(out) / 1048576:.2f}MB, 면 {tris}')
def check(D, n=9000):
    """밖에서 쏜 빛줄기가 뒷면에 먼저 닿으면 그 부품은 뒤집혔거나 구멍이다. 게임은 뒷면을 그리지 않는다"""
    rng = np.random.default_rng(1)
    for k, m in D.items():
        P = np.concatenate([p['V'][p['F']] for p in m.parts]); W = np.concatenate([np.full(len(p['F']), i) for i, p in enumerate(m.parts)]); tree = BVHTree.FromPolygons(P.reshape(-1, 3).tolist(), np.arange(len(P) * 3).reshape(-1, 3).tolist()); lo, hi = P.min((0, 1)), P.max((0, 1)); bad = {}
        for _ in range(n):
            d = unit(rng.normal(size=3)); d[1] = -abs(d[1]) * .6; d = unit(d); o = rng.uniform(lo, hi) - d * 12; q, _n, i, _d = tree.ray_cast(Vector(o), Vector(d))
            if i is not None: a = P[i]; bad[W[i]] = bad.get(W[i], 0) + (np.cross(a[1] - a[0], a[2] - a[0]) @ d > 0)
        bad = {i: c for i, c in bad.items() if c > n / 1500}; print(f'{k:14} 뒷면 {sum(bad.values()) / n:.2%}', [(KEYS[int(m.parts[i]['m'][0])], c, np.round(m.parts[i]['V'].mean(0), 2).tolist()) for i, c in sorted(bad.items(), key=lambda x: -x[1])[:7]])
def view(D, out, names, shots):
    """names: '이름' 또는 '이름+이름@x,y,z' 를 겹쳐 한 장. shots: (도는 각, 올려다본 각, 확대)"""
    from PIL import Image
    TINT = dict(taxi='#c98a12', police='#14161a', wagon='#3d2a24', van='#4c5a5e', truck='#5a1f1c', sedan='#2b3440'); rows = []
    for spec in names:
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='cycles'); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.render.threads_mode = 'FIXED'; s.render.threads = 6; s.cycles.samples = 20; s.cycles.use_denoising = True; s.cycles.max_bounces = 4; s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; bg = s.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (.30, .34, .40, 1); bg.inputs[1].default_value = .8; s.view_settings.view_transform = 'AgX'; hi = 0; C = []
        mats = []
        for k, (h, a) in PAL.items():
            c = lin(TINT.get(spec.split('+')[0].replace('_far', ''), h) if k == 'paint' else h); mt = bpy.data.materials.new(k); mt.use_nodes = True; p = mt.node_tree.nodes['Principled BSDF']; ln = mt.node_tree.links; at = mt.node_tree.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'ao'; mx = mt.node_tree.nodes.new('ShaderNodeVectorMath'); mx.operation = 'MULTIPLY'; mx.inputs[1].default_value = c; ln.new(at.outputs[0], mx.inputs[0]); ln.new(mx.outputs[0], p.inputs['Base Color']); p.inputs['Roughness'].default_value = a % 1; p.inputs['Metallic'].default_value = float(int(a) == 1); p.inputs['Coat Weight'].default_value = float(k == 'paint')
            if k in LAMP: p.inputs['Emission Color'].default_value = (*c, 1); p.inputs['Emission Strength'].default_value = 1.2
            mats.append(mt)
        for q in spec.split('+'):
            n, _, o = q.partition('@'); o = [float(v) for v in o.split(',')] if o else [0, 0, 0]; g = -1 if len(o) > 3 else 1; R = D[n]; R.res = getattr(R, 'res', None) or R.done(24); P, N, M, ao, F = R.res; P = P * [g, 1, 1] + o[:3]
            i = F[:, ::g].ravel(); ob = mesh(n, P[i], np.arange(len(i)).reshape(-1, 3), mats[0], (N * [g, 1, 1])[i], attr=[('ao', 'POINT', 'FLOAT_COLOR', np.repeat(ao[i][:, None], 4, 1))])   # 면마다 떼어 놓아야 블렌더가 죽지 않는다
            me = ob.data; C.append(P)
            for x in mats[1:]: me.materials.append(x)
            me.polygons.foreach_set('material_index', M[F[:, 0]].astype(np.int32)); me.update()
        C = np.concatenate(C); mid = (C.max(0) + C.min(0)) / 2; r = size(C - mid).max(); me = bpy.data.meshes.new('g'); me.from_pydata([(-40, 0, -40), (40, 0, -40), (40, 0, 40), (-40, 0, 40)], [], [(3, 2, 1, 0)]); g = bpy.data.materials.new('g'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.12, .12, .125, 1); me.materials.append(g); bpy.context.collection.objects.link(bpy.data.objects.new('g', me))
        for d, e in (((.5, 1, .7), 3.4), ((-.8, .45, -.8), 1.6)): l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.angle = .15; o = bpy.data.objects.new('l', l); o.rotation_euler = Vector(d).to_track_quat('Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
        cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(o); s.camera = o; cam.angle = .55; s.render.resolution_x, s.render.resolution_y = int(os.environ.get('RES', 560)), int(os.environ.get('RES', 560)) * 5 // 8; im = []
        from kit import look
        for a, el, z in shots: f = np.array([sin(a) * cos(el), sin(el), cos(a) * cos(el)]); look(o, mid + f * r * 4.4 / z, mid); s.render.filepath = os.path.join(OUT, '_v.png'); bpy.ops.render.render(write_still=True); im.append(Image.open(s.render.filepath).convert('RGB').copy())
        w = Image.new('RGB', (sum(i.width for i in im), im[0].height)); [w.paste(i, (k * i.width, 0)) for k, i in enumerate(im)]; rows.append(w)
    w = Image.new('RGB', (max(r.width for r in rows), sum(r.height for r in rows))); y = 0
    for r in rows: w.paste(r, (0, y)); y += r.height
    w.save(out, quality=88); print(out, w.size)
if __name__ == '__main__':
    import faulthandler; faulthandler.enable(); t = time.time(); D = make(); print(f'모양 {time.time() - t:.0f}초'); cmd, *a = sys.argv[1:] or ['pack']
    if cmd == 'pack': pack(D, os.path.join(ROOT, 'assets', 'vehicle.glb'))
    elif cmd == 'check': check(D)
    else: view(D, a[0], a[1:], [tuple(float(v) for v in q.split(',')) for q in os.environ.get('SHOTS', '.65,.22,1.15 3.8,.25,1.15 1.57,.06,1.15').split()])
