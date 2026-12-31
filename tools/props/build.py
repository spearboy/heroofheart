"""거리 물건과 건물 구조물을 만든다 (쓰는 법은 README.md 의 '거리 물건')
  build.py bake lamp bench …   물건을 굽는다(이름이 없으면 바뀐 것 모두) → .cache/<이름>.npz
  build.py view 그림.jpg lamp …  구운 것을 블렌더로 미리 본다
  build.py pack                모두 한 장에 모아 assets/props.glb 로 낸다. --out 다른이름.glb"""
import os, sys, time
os.environ.setdefault('OMP_NUM_THREADS', '6'); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hashlib, inspect, io, struct
from oven import *
import street, tower
from PIL import Image
CACHE = os.path.join(HERE, '.cache'); os.makedirs(CACHE, exist_ok=True); open(os.path.join(CACHE, '.gitignore'), 'w').write('*'); SIZE = 2048; G = float(os.environ.get('G', .93)); T0 = time.time()
ALL = {**street.ALL, **tower.ALL}; path = lambda n: os.path.join(CACHE, n + '.npz')
stamp = lambda n: hashlib.md5((inspect.getsource(ALL[n]) + inspect.getsource(bake) + str(G)).encode()).hexdigest()
def bake_all(names):
    for n in names or [n for n in ALL if not os.path.exists(path(n)) or str(np.load(path(n))['stamp']) != stamp(n)]:
        if time.time() - T0 > 240: print('시간이 다 되어 멈춘다. 같은 명령을 다시 부르면 이어서 굽는다'); return
        np.savez_compressed(path(n), stamp=stamp(n), **bake(ALL[n](), G))
def tile(n): d = dict(np.load(path(n))); return {**d, **shade(d)}
def weld(P, N, uv):
    """같은 꼭짓점을 합친다 → 좌표, 법선, 그림 좌표, 번호"""
    K = np.concatenate([np.round(P.reshape(-1, 3) * 8000), np.round(N.reshape(-1, 3) * 90), np.round(uv.reshape(-1, 2) * 16384)], 1).astype(np.int64); _, i, q = np.unique(K, axis=0, return_index=True, return_inverse=True); q = q.ravel(); o = np.argsort(np.argsort(i)); i = np.sort(i); return P.reshape(-1, 3)[i], N.reshape(-1, 3)[i], uv.reshape(-1, 2)[i], o[q]
def pack_all(out):
    D = {n: tile(n) for n in ALL if os.path.exists(path(n))}; R = [(n, i) for n in D for i in range(len(D[n]['px']))]; px = [tuple(int(v) for v in D[n]['px'][i]) for n, i in R]; pos, h = pack(px, SIZE, SIZE); area = sum(a * b for a, b in px) / SIZE ** 2
    if pos is None: _, h = pack(px, SIZE); sys.exit(f'한 장에 다 들어가지 않는다: 넓이 {area:.0%}, 높이 {h}. G 를 {np.sqrt(SIZE / h) * .99:.2f} 배로')
    print(f'  조각 {len(R)}개, 넓이 {area:.0%}, 높이 {h}/{SIZE}'); at = dict(zip(R, pos)); A = {k: np.full((SIZE, SIZE, 3), v, np.uint8) for k, v in dict(color=(40, 40, 42), normal=(128, 128, 255), orm=(255, 160, 0)).items()}
    for (n, i), (x, y) in at.items():
        (w, h), (u, v) = D[n]['px'][i], D[n]['pos'][i]
        for k in A: A[k][y:y + h, x:x + w] = D[n][k][v:v + h, u:u + w]
    B = bytearray(); bv, acc, nodes, meshes, tally = [], [], [], [], []
    def put(b, **k): B.extend(b'\0' * (-len(B) % 4)); bv.append(dict(buffer=0, byteOffset=len(B), byteLength=len(b), **k)); B.extend(b); return len(bv) - 1
    def ac(a, ct, ty, n, **k): acc.append(dict(bufferView=k.pop('v'), componentType=ct, count=n, type=ty, **k)); return len(acc) - 1
    for n, d in D.items():
        for tag in ('low', 'far'):
            if tag + '_P' not in d: continue
            o = np.array([at[n, i] for i in range(len(d['px']))])[d[tag + '_i']][:, None]; P, N, U, F = weld(d[tag + '_P'], d[tag + '_N'], (d[tag + '_T'] + o) / SIZE); s = float(abs(P).max()) * 1.0001; q = np.round(P / s * 32767).astype('<i2'); k = len(P); nm = n + ('_far' if tag == 'far' else '')
            pad = lambda a, t: np.pad(a, ((0, 0), (0, 1))).astype(t).tobytes(); at_ = dict(POSITION=ac(0, 5122, 'VEC3', k, normalized=True, min=q.min(0).tolist(), max=q.max(0).tolist(), v=put(pad(q, '<i2'), target=34962, byteStride=8)), NORMAL=ac(0, 5120, 'VEC3', k, normalized=True, v=put(pad(np.round(N * 127), 'i1'), target=34962, byteStride=4)), TEXCOORD_0=ac(0, 5123, 'VEC2', k, normalized=True, v=put(np.round(np.clip(U, 0, 1) * 65535).astype('<u2').tobytes(), target=34962)))
            meshes.append(dict(name=nm, primitives=[dict(attributes=at_, indices=ac(0, 5123, 'SCALAR', len(F), v=put(F.astype('<u2').tobytes(), target=34963)), material=0)])); nodes.append(dict(name=nm, mesh=len(meshes) - 1, scale=[s] * 3)); tally.append((nm, len(F) // 3, k))
    geo = len(B); img = []; Q = dict(color=90, normal=90, orm=80)
    for k, a in A.items():
        im = Image.fromarray(a); im = im.resize((SIZE // 2,) * 2, Image.BOX) if k == 'orm' else im; f = io.BytesIO(); im.save(f, 'WEBP', quality=Q[k], method=6); im.save(os.path.join(CACHE, f'_{k}.png')); img.append(dict(bufferView=put(f.getvalue()), mimeType='image/webp')); print(f'  {k} {len(f.getvalue()) / 1024:.0f}KB')
    tx = lambda i: dict(index=i); js = dict(asset=dict(version='2.0', generator='tools/props'), scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=bv, images=img, samplers=[dict(magFilter=9729, minFilter=9987)], textures=[dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=i))) for i in range(3)],
        materials=[dict(name='props', pbrMetallicRoughness=dict(baseColorTexture=tx(0), metallicRoughnessTexture=tx(2)), normalTexture=tx(1), occlusionTexture=tx(2))], extensionsUsed=['EXT_texture_webp', 'KHR_mesh_quantization'], extensionsRequired=['EXT_texture_webp', 'KHR_mesh_quantization'])
    B.extend(b'\0' * (-len(B) % 4)); js['buffers'] = [dict(byteLength=len(B))]; j = json.dumps(js, ensure_ascii=False, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(out, 'wb').write(b'glTF' + struct.pack('<II', 2, 28 + len(j) + len(B)) + struct.pack('<I', len(j)) + b'JSON' + j + struct.pack('<I', len(B)) + b'BIN\0' + bytes(B))
    print('  ' + ', '.join(f'{a} {b}' for a, b, _ in tally)); print(f'{out}: {os.path.getsize(out) / 1048576:.2f}MB (모델 {(geo + len(j)) / 1048576:.2f}, 그림 {(len(B) - geo) / 1048576:.2f}), 면 {sum(b for _, b, _ in tally)}, 꼭짓점 {sum(c for *_, c in tally)}')
def view(out, names):
    """물건마다 가까이(정면 비스듬히, 뒤쪽)와 먼 모델을 나란히"""
    rows = []
    for n in names:
        d = tile(n); s = scene(); H, W = d['color'].shape[:2]; m = bpy.data.materials.new('m'); m.use_nodes = True; nd, ln = m.node_tree.nodes, m.node_tree.links; p = nd['Principled BSDF']
        def tex(k, cs): a = np.ones((H, W, 4), np.float32); a[..., :3] = d[k][::-1] / 255; i = bpy.data.images.new(k, W, H, float_buffer=False); i.colorspace_settings.name = cs; i.pixels.foreach_set(a.ravel()); i.pack(); t = nd.new('ShaderNodeTexImage'); t.image = i; return t.outputs[0]
        ln.new(tex('color', 'sRGB'), p.inputs['Base Color']); q = nd.new('ShaderNodeSeparateColor'); ln.new(tex('orm', 'Non-Color'), q.inputs[0]); ln.new(q.outputs[1], p.inputs['Roughness']); ln.new(q.outputs[2], p.inputs['Metallic']); nm = nd.new('ShaderNodeNormalMap'); ln.new(tex('normal', 'Non-Color'), nm.inputs['Color']); ln.new(nm.outputs[0], p.inputs['Normal'])
        ob = {}
        for t in ('low', 'far'):
            if t + '_P' in d: uv = (d[t + '_T'] + d['pos'][d[t + '_i']][:, None]) / [W, H]; uv[..., 1] = 1 - uv[..., 1]; ob[t] = mesh(t, d[t + '_P'].reshape(-1, 3), np.arange(len(uv) * 3).reshape(-1, 3), m, d[t + '_N'], uv)
        P = d['low_P'].reshape(-1, 3); c = (P.max(0) + P.min(0)) / 2; r = size(P - c).max(); mesh('g', [(-30, P[:, 1].min(), 30), (30, P[:, 1].min(), 30), (30, P[:, 1].min(), -30), (-30, P[:, 1].min(), -30)], [(0, 1, 2), (0, 2, 3)], bpy.data.materials.new('g'))
        s.world.use_nodes = True; b = s.world.node_tree.nodes['Background']; b.inputs[0].default_value = (.36, .40, .46, 1); b.inputs[1].default_value = .7; s.view_settings.view_transform = 'AgX'; s.cycles.samples = 24; s.cycles.use_denoising = True; s.cycles.max_bounces = 3; s.render.resolution_x = s.render.resolution_y = int(os.environ.get('RES', 460))
        for dr, e in (((.6, 1, .8), 3.2), ((-.8, .5, -.9), 1.4)): l = bpy.data.lights.new('l', 'SUN'); l.energy = e; l.angle = .1; o = bpy.data.objects.new('l', l); o.rotation_euler = Vector(dr).to_track_quat('Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
        cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(o); s.camera = o; cam.angle = .6; ims = []; z = float(os.environ.get('ZOOM', 1)); ty = float(os.environ.get('TY', 0))
        for t, a, el in (('low', .6, .28), ('low', 3.6, .28), ('low', .15, .05), ('far', .6, .28)):
            if t not in ob: continue
            for k in ob: ob[k].hide_render = k != t
            f = np.array([sin(a) * cos(el), sin(el), cos(a) * cos(el)]); tg = c + [0, ty, 0]; fr = tg + f * r * 3.4 / z; from kit import look; look(o, fr, tg); s.render.filepath = os.path.join(CACHE, '_v.png'); bpy.ops.render.render(write_still=True); ims.append(Image.open(s.render.filepath).convert('RGB').copy())
        w = Image.new('RGB', (sum(i.width for i in ims), ims[0].height)); [w.paste(i, (sum(x.width for x in ims[:k]), 0)) for k, i in enumerate(ims)]; rows.append(w)
    W = Image.new('RGB', (max(r.width for r in rows), sum(r.height for r in rows))); y = 0
    for r in rows: W.paste(r, (0, y)); y += r.height
    W.save(out, quality=88); print(out, W.size)
if __name__ == '__main__':
    cmd, *a = sys.argv[1:] or ['bake']
    if cmd == 'bake': bake_all(a)
    elif cmd == 'view': view(a[0], a[1:])
    elif cmd == 'pack': pack_all(os.path.join(ROOT, a[1]) if a[:1] == ['--out'] else os.path.join(ROOT, 'assets', 'props.glb'))
