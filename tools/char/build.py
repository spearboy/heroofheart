"""캐릭터 하나를 처음부터 만든다:  python tools/char/build.py asher [--fast]
결과: assets/<이름>.glb (게임용), tools/char/blend/<이름>.blend (고칠 수 있는 원본), tools/char/tex/<이름>_*.png"""
import importlib, math, os, sys, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE)
import bpy, mh, kit, skin, bake, mats, finish, hair as hairlib
from kit import *
from body import Body
from mathutils import Matrix, Vector
name = sys.argv[1]; FAST = '--fast' in sys.argv; T0 = time.time()
say = lambda *a: print(f'[{time.time() - T0:5.1f}s]', *a, flush=True)
C = importlib.import_module(name); [setattr(mh, k, v) for k, v in getattr(C, 'BONES', {}).items()]; b = Body(C.spec(), C.W)     # BONES: 뼈 길이를 바꾸는 빌런용 선택 항목
SIZE = getattr(C, 'SIZE', 2048) // (2 if FAST else 1); SKIN = getattr(C, 'SKINSIZE', 1024) // (2 if FAST else 1)

# ── 부품
parts = C.build(b); H = b.H
ids = np.unique(np.concatenate([H['F'][i] for i, q in enumerate(H['FG']) if q == 'helper-l-eye'])); b.eye = b.V[ids].mean(0)
MOUTH = getattr(C, 'MOUTH', False)                                                   # 입이 보이는 캐릭터: 이와 혀, 입 모양 키를 더 만든다
face = (C.face(b) if hasattr(C, 'face') else [skin.head(b)] + skin.eyes(b)) + (skin.mouth(b) if MOUTH else []); parts += C.under(b) if hasattr(C, 'under') else skin.suit(b) + skin.glove(b); hairs = hairlib.build(b, C)
for p in parts:
    if 'q0' in p.A: p.A['hw'] = np.full(len(p.V), abs(p.A['q0']).max())
    p.A['mat_part'] = np.full(len(p.V), float(p.name.startswith('tread')))
hd = face[0]; lip = np.zeros(len(b.V))
for t in ('mouth/mouth-upperlip-volume-incr', 'mouth/mouth-lowerlip-volume-incr'):
    i, d = mh.target(t); m = np.linalg.norm(d, axis=1); lip[i] = np.maximum(lip[i], ss(.25, .6, m / m.max()))
hd.A['lip'] = lip[hd.src]; hd.A['oral'] = skin.oral(b)[hd.src] if MOUTH else np.zeros(len(hd.V))
say(len(parts), '부품', sum(len(p.F) for p in parts), '삼각형, 얼굴', sum(len(p.F) for p in face), '머리카락', sum(len(p.F) for p in hairs))

# ── 뼈
bones = [(x.name, x.parent.name if x.parent else None, x.p, x.R) for x in H['bones']]; B = b.B
for S in 'LR':
    for h, par, at in (('shU', 'cl', 'sh'), ('elH', 'sh', 'el'), ('hipU', 'pelvis', 'hip'), ('knH', 'hip', 'kn')): bones.append((h + S, par + S if par != 'pelvis' else par, B[at + S].p, B[at + S].R))
for n, par, a, z in C.TAILS:
    for k in range(3): bones.append((f'{n}_{k}', f'{n}_{k - 1}' if k else par, lerp(a, z, k / 3), np.eye(3)))
bones += [(n, par, np.asarray(p, float), np.asarray(R[0], float) if R else np.eye(3)) for n, par, p, *R in getattr(C, 'EXTRA', [])]      # 넷째 값(회전)은 생략할 수 있다. spinA spinB 는 지역 Z축으로 돈다
bi = {x[0]: i for i, x in enumerate(bones)}; assert len(bi) == len(bones)

def weigh(p):
    V = p.V; n = len(V); W = np.zeros((n, len(bones))); w = p.W
    def put(names, vals):
        for a, v in zip(names, vals): W[:, bi[a]] += v
    if isinstance(w, np.ndarray): W[:, [bi[q] for q in b.names]] = w
    elif isinstance(w, dict): put(w, w.values())
    elif w == 'body': W[:, [bi[q] for q in b.names]] = b.weights(V)
    elif w == 'body7': W[:, [bi[q] for q in b.names]] = b.weights(V, 7)
    elif w == 'spine3':
        y = V[:, 1]; a = ss(.02, .10, y); c = ss(.12, .26, y); put(('pelvis', 'spine', 'chest'), (1 - a, a * (1 - c), a * c))
    elif w == 'hood': k = ss(.485, .640, V[:, 1]) ; j = ss(.43, .50, V[:, 1]) * (1 - k); put(('head', 'neck', 'chest'), (k, j * .6, 1 - k - j * .6))
    elif w == 'foot': t = ((V - B['toL'].p) @ B['anL'].R)[:, 2]; k = ss(-.018, .030, t); put(('anL', 'toL'), (1 - k, k))
    elif w.startswith('tail:'):
        t = w[5:]; top, a, z = next(x[1:] for x in C.TAILS if x[0] == t); y = clamp((a[1] - V[:, 1]) / (a[1] - z[1])); s0 = ss(.0, .14, y); k = y * 3
        w0 = clamp(1 - ss(.55, 1.45, k)); w2 = ss(1.55, 2.45, k); put((top, f'{t}_0', f'{t}_1', f'{t}_2'), (1 - s0, s0 * w0, s0 * (1 - w0 - w2), s0 * w2))
    else: raise ValueError(w)
    s = np.argsort(-W, 1)[:, 4:]; np.put_along_axis(W, s, 0, 1); return W / W.sum(1, keepdims=True)
for p in parts + face + hairs:
    p.w4 = weigh(p)
    if p.mirror and isinstance(p.W, str) and p.W in ('foot',):                     # 대칭 사본: 오른쪽 뼈로
        q = next(x for x in parts if x.name == p.mirror); p.w4 = q.w4[:, [bi[x[:-1] + {'L': 'R', 'R': 'L'}[x[-1]]] if x[-1] in 'LR' and x[:-1] + {'L': 'R', 'R': 'L'}[x[-1]] in bi else i for i, x in enumerate(bi)]]
for p in parts + face:                                                               # UV 접힘: 서로 다른 면이 같은 텍셀을 쓰면 얼룩이 생긴다
    a, u, v = (p.uv[p.F[:, k]] for k in range(3)); u, v = u - a, v - a; ar = (u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]) / 2; bad = min(ar[ar > 0].sum(), -ar[ar < 0].sum()) / abs(ar).sum()
    if bad > .002: say('UV 접힘', p.name, f'{bad:.1%}')
say('가중치')

# ── UV 배치와 텍셀
bake.pack(parts, SIZE); bake.pack(face, SKIN)
kit.reset(); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 12 if FAST else 48; sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .14

def ao(group, size, others):
    """차폐: 원본 부품에 굽고, 사본과 나머지 물체는 가리는 역할만 한다. C.LOOSE(이름 머리말들)는 흔들리는 것이라 멀리 띄워 몸에 그늘을 남기지 않는다"""
    img = bpy.data.images.new('ao', size, size, float_buffer=True); m = bpy.data.materials.new('ao'); m.use_nodes = True; nd = m.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = img; m.node_tree.nodes.active = nd; ob = []
    def ob_of(L, nm):
        off = np.cumsum([0] + [len(p.V) for p in L]); V = np.concatenate([p.V + [0, 9. * p.name.startswith(getattr(C, 'LOOSE', ())), 0] for p in L]); F = np.concatenate([p.F + o for p, o in zip(L, off)]); px = np.concatenate([getattr(p, 'px', np.zeros((len(p.V), 2))) for p in L]) / size; px[:, 1] = 1 - px[:, 1]
        o = kit.obj(nm, V, F, m, px[F.ravel()]); o.data.polygons.foreach_set('use_smooth', [True] * len(F)); ob.append(o); return o     # 법선은 실제 면에서 구한다. 세밀한 법선을 쓰면 광선이 면 안쪽으로 샌다
    prim = [p for p in group if not p.mirror and p.mat != 'chain'] + [p for p in group if not p.mirror and p.mat == 'chain']; t = ob_of(prim, 'target'); rest = [p for p in group if p.mirror] + others
    if rest: ob_of(rest, 'rest')
    bpy.context.view_layer.objects.active = t; [o.select_set(o is t) for o in ob]; bpy.ops.object.bake(type='AO', margin=0, use_clear=True)
    a = np.array(img.pixels[:], np.float32).reshape(size, size, 4)[::-1, :, 0]; [bpy.data.objects.remove(o) for o in ob]; return a

def compose(group, size, others, tag):
    pid, c, du = bake.raster(group, size); mask = pid >= 0; A = ao(group, size, others); A = kit.blur(bake.fill(A, mask & (A > 0), 6), .7, .7, False); c['ao'] = np.where(mask, A, 1); say(tag, '텍셀', round(mask.mean() * 100), '% 사용, 차폐 완료')
    out = {k: np.zeros((size, size, 3), np.float32) for k in ('col', 'emi')}; out.update({k: np.zeros((size, size), np.float32) for k in ('rough', 'metal', 'h')}); out['rough'][:] = .8
    for mt in sorted({p.mat for p in group}):
        m = np.isin(pid, [i for i, p in enumerate(group) if p.mat == mt])
        if not m.any(): continue
        t = {k: v[m] for k, v in c.items()}
        if mt in getattr(C, 'MATS', ()): q = C.material(mt, t, mats)                            # 캐릭터가 직접 정의한 재질이 먼저
        elif mt == 'steel': q = mats.steel(t, *getattr(C, 'STEEL', ()))
        elif mt == 'steel2': q = mats.steel(t, .34, .72)
        elif mt in ('bronze', 'chain', 'leather', 'rubber', 'ember'): q = getattr(mats, mt)(t)
        elif mt == 'strap': q = mats.strap(t)
        elif mt in ('suit', 'glove'): q = getattr(mats, mt)(t, B, **({'tint': getattr(C, mt.upper())} if hasattr(C, mt.upper()) else {}))
        elif mt == 'skin':
            e0 = b.eye
            if hasattr(C, 'BONES'): dv = [0, .6394, .1219] - e0 * [0, 1, 1]; t['P'] = t['P'] + dv; b.eye = e0 + dv      # 눈썹, 입술, 머리선은 애셔의 눈 높이가 기준이라 빌런 얼굴을 그 자리로 옮겨 칠한다
            r = np.linalg.norm(t['P'] * [1, 1, 1] - np.where(t['P'][:, :1] > 0, b.eye, b.eye * [-1, 1, 1]), axis=1); t['lid'] = ss(.0182, .0164, r); a = np.arctan2(abs(t['P'][:, 0]), t['P'][:, 2] - .03); hl = np.interp(a, [0, .55, .95, 1.35, 1.6, 2.1, pi], [.708, .712, .690, .640, .640, .605, .570]); t['scalp'] = ss(-.004, .010, t['P'][:, 1] - hl + (noise(t['P'], 320) - .5) * .012); q = mats.skin(t, b, C.HAIR, **getattr(C, 'SKIN', {})); b.eye = e0
        elif mt == 'eye': q = mats.eye(t, C.IRIS, b.eye[1])
        elif mt in ('teeth', 'tongue'): q = getattr(mats, mt)(t)
        else: q = C.material(mt, t, mats)
        if mt == 'skin' and MOUTH: q = mats.oral(q, t)
        for k, v in q.items(): out[k][m] = v
    C.finish(out, c, pid, group, mats) if tag == 'outfit' else None
    n = bake.normal_from_height(out['h'], mask, du); f = lambda x: bake.fill(x, mask, 10); srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
    say(tag, '재질 계산'); amb = clamp(.25 + .75 * c['ao'] ** .9)
    return dict(color=srgb(clamp(f(out['col']))), normal=f(n.astype(np.float32)), orm=f(np.stack([amb, clamp(out['rough'], .04, 1), clamp(out['metal'])], -1).astype(np.float32)), emissive=srgb(clamp(f(out['emi']))))

from PIL import Image
TX = os.path.join(HERE, 'tex'); os.makedirs(TX, exist_ok=True)
def save(maps, tag):
    out = {}
    for k, a in maps.items():
        if k == 'emissive' and a.max() < .01: continue
        f = os.path.join(TX, f'{name}{"_fast" * FAST}_{tag}_{k}.png'); im = Image.fromarray((clamp(a) * 255 + .5).astype(np.uint8)); im = im.resize((im.width // 2,) * 2, Image.LANCZOS) if k == 'emissive' or k in getattr(C, 'HALF', ()) else im; im.save(f); out[k] = f
    return out
tex = {'outfit': save(compose(parts, SIZE, [face[0]] , 'outfit'), 'outfit'), 'skin': save(compose(face, SKIN, [p for p in parts if p.mod in ('hood', 'mask', 'outfit')], 'skin'), 'skin')}
tex['hair'] = {'color': hairlib.texture(os.path.join(TX, f'{name}{"_fast" * FAST}_hair_color.png'), C.HAIR)}
say('그림 저장')

# ── Blender 장면 조립
kit.reset(); sc = bpy.context.scene
def image(f, data): i = bpy.data.images.load(f); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; i.pack(); return i
def material(tag, t):
    m = bpy.data.materials.new(tag); m.use_nodes = True; N, K = m.node_tree.nodes, m.node_tree.links; P = N.get('Principled BSDF')
    def im(k, data): n = N.new('ShaderNodeTexImage'); n.image = image(t[k], data); return n
    c = im('color', 0); K.new(c.outputs[0], P.inputs['Base Color'])
    if 'orm' in t: s = N.new('ShaderNodeSeparateColor'); K.new(im('orm', 1).outputs[0], s.inputs[0]); K.new(s.outputs[1], P.inputs['Roughness']); K.new(s.outputs[2], P.inputs['Metallic']); g_ = bpy.data.node_groups.get('glTF Material Output') or new_group(); q = N.new('ShaderNodeGroup'); q.node_tree = g_; K.new(s.outputs[0], q.inputs['Occlusion'])
    if 'normal' in t: n = N.new('ShaderNodeNormalMap'); K.new(im('normal', 1).outputs[0], n.inputs['Color']); K.new(n.outputs[0], P.inputs['Normal'])
    if 'emissive' in t: K.new(im('emissive', 0).outputs[0], P.inputs['Emission Color']); P.inputs['Emission Strength'].default_value = getattr(C, 'EMIT', {'outfit': 2.4, 'skin': 4.5})[tag]
    if tag == 'hair': P.inputs['Roughness'].default_value = .55; r = N.new('ShaderNodeMath'); r.operation = 'GREATER_THAN'; r.inputs[1].default_value = .35; K.new(c.outputs[1], r.inputs[0]); K.new(r.outputs[0], P.inputs['Alpha']); m.use_backface_culling = False
    else: m.use_backface_culling = True
    return m
def new_group():
    g_ = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g_.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat'); g_.nodes.new('NodeGroupInput'); return g_
MT = {k: material(k, v) for k, v in tex.items()}
# 뼈대: 뼈마다 바인드 월드 행렬을 그대로 쓴다
ad = bpy.data.armatures.new(name); arm = bpy.data.objects.new(name, ad); bpy.context.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm; arm.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
for n, par, p, R in bones:
    e = ad.edit_bones.new(n); e.head = (0, 0, 0); e.tail = (0, .04, 0); M4 = np.eye(4); M4[:3, :3] = R; M4[:3, 3] = p; e.matrix = Matrix(M4.tolist())
    if par: e.parent = ad.edit_bones[par]
bpy.ops.object.mode_set(mode='OBJECT')
def joined(nm, L, size, mt, keys=None):
    off = np.cumsum([0] + [len(p.V) for p in L]); V = np.concatenate([p.V for p in L]); F = np.concatenate([p.F + o for p, o in zip(L, off)]); px = np.concatenate([p.px for p in L]) / size; px = np.stack([px[:, 0], 1 - px[:, 1]], -1)
    o = kit.obj('m_' + nm, V, F, MT[mt], px[F.ravel()]); W = np.concatenate([p.w4 for p in L])
    for j in np.nonzero(W.max(0) > 1e-4)[0]:
        vg = o.vertex_groups.new(name=bones[j][0]); col = W[:, j]
        for i in np.nonzero(col > 1e-3)[0]: vg.add([int(i)], float(col[i]), 'REPLACE')
    o.data.normals_split_custom_set_from_vertices(np.concatenate([p.N for p in L]).tolist()); o.parent = arm; md = o.modifiers.new('Armature', 'ARMATURE'); md.object = arm
    if keys:
        o.shape_key_add(name='Basis')
        for kn, d in keys.items(): s = o.shape_key_add(name=kn); s.data.foreach_set('co', (V + d).astype(np.float32).ravel())
    return o
keys = {}; fi = np.concatenate([getattr(p, 'src', np.full(len(p.V), -1)) if p is hd or p.mat in ('teeth', 'tongue') else np.full(len(p.V), -1) for p in face])
KEYS = dict(blinkL=[('eye-left-closure', 1)], blinkR=[('eye-right-closure', 1)], open=[('mouth-open', .8)], frown=[('eyebrows-left-down', 1), ('eyebrows-right-down', 1), ('nose-compression', .5)], up=[('eyebrows-left-up', .8), ('eyebrows-right-up', .8)], grit=[('mouth-retraction', .8), ('nose-left-elevation', .7), ('nose-right-elevation', .7)],
            sad=[('eyebrows-left-inner-up', 1), ('eyebrows-right-inner-up', 1)] + [('mouth-depression', .8)] * MOUTH, squint=[('eye-left-slit', .8), ('eye-right-slit', .8)])      # 입을 가린 얼굴은 눈썹만 움직인다
if MOUTH: KEYS.update(wide=[('mouth-retraction', 1)], round=[('mouth-pursing', .9), ('mouth-protusion', .6)], smile=[('mouth-corner-puller', 1)])     # 말할 때의 입 모양(이/에, 오/우)과 웃음
for kn, L in KEYS.items():
    D = np.zeros((len(b.V), 3))
    for t, w in L:
        for race, k in zip(('caucasian', 'asian'), (.5, .5)): i, d = mh.target(f'expression/units/{race}/{t}'); D[i] += d * w * k
    D *= H['s']; keys[kn] = np.where((fi >= 0)[:, None], D[fi], 0)
# 눈동자 굴리기
fv = np.concatenate([p.V for p in face]); ey = np.concatenate([np.full(len(p.V), {'eyeL': 1, 'eyeR': -1}.get(p.name, 0)) for p in face])
for kn, ax in (('lookX', (0, 1, 0)), ('lookY', (-1, 0, 0))):
    d = np.zeros_like(fv)
    for s_ in (1, -1): m = ey == s_; d[m] = np.cross(ax, fv[m] - b.eye * [s_, 1, 1]) * .38
    keys[kn] = d
objs = []
for md in sorted({p.mod for p in parts}): objs.append(joined(md, [p for p in parts if p.mod == md], SIZE, 'outfit'))
objs.append(joined('head', face, SKIN, 'skin', keys)); objs.append(joined('hair', hairs, 1, 'hair')) if hairs else None
tri_n = sum(len(o.data.polygons) for o in objs)
# 멀리서 쓰는 단순 모델
far = []
for o in objs:
    if o.name == 'm_hair': continue
    q = o.copy(); q.data = o.data.copy(); q.name = o.name + '_far'; bpy.context.collection.objects.link(q); q.shape_key_clear() if q.data.shape_keys else None
    d = q.modifiers.new('d', 'DECIMATE'); d.ratio = .13 if o.name == 'm_head' else getattr(C, 'FAR', .24); q.modifiers.move(1, 0); bpy.context.view_layer.objects.active = q; bpy.ops.object.modifier_apply(modifier='d'); far.append(q)
say('조립: 가까이', tri_n, '삼각형, 멀리', sum(len(o.data.polygons) for o in far))
finish.faces(next(o for o in objs if o.name == 'm_head'))
os.makedirs(os.path.join(HERE, 'blend'), exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'blend', name + '_fast' * FAST + '.blend'), compress=True)
out = os.path.join(os.environ.get('CHAR_OUT') or os.path.join(ROOT, 'test/out' if FAST else 'assets'), name + '.glb'); os.makedirs(os.path.dirname(out), exist_ok=True)     # 빠른 제작은 게임 에셋과 원본을 건드리지 않는다. CHAR_OUT=폴더 를 주면 GLB 를 거기에 쓴다
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=False, export_image_format='WEBP', export_image_quality=getattr(C, 'WEBP', 86), export_skins=True, export_all_influences=False, export_morph=True, export_morph_normal=False, export_animations=True, export_animation_mode='NLA_TRACKS', export_optimize_animation_size=True, export_def_bones=False, export_rest_position_armature=True, export_try_sparse_sk=True, export_extras=True, export_tangents=False)
say('GLB', *(round(x / 1e6, 2) for x in finish.shrink(out)), 'MB')
