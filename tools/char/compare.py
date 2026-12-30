"""게임 자세 그대로 예전 모델(왼쪽)과 새 모델(오른쪽)을 같은 카메라와 조명으로 그린다: compare.py asher <그림.jpg> 자세,자세 [각도] [화각] [높이]"""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, kit, numpy as np
from PIL import Image
from mathutils import Matrix
n, out, ks = sys.argv[1], sys.argv[2], sys.argv[3].split(','); ang = float(sys.argv[4]) if len(sys.argv) > 4 else 35; fov = float(sys.argv[5]) if len(sys.argv) > 5 else 30; hy = float(sys.argv[6]) if len(sys.argv) > 6 else -.05
D = json.load(open(os.path.join(os.path.dirname(os.path.dirname(HERE)), f'test/out/poses{["asher", "kardon", "zephyra", "kazen", "seleine"].index(n.replace("_fast", ""))}.json'), encoding='utf8')); bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, 'blend', n + '.blend')); arm = bpy.data.objects[n.replace('_fast', '')]; bpy.ops.preferences.addon_enable(module='cycles'); kit.lights(); new = [o for o in bpy.data.objects if o.type == 'MESH']
for o in new:
    if o.name.endswith('_far'): o.hide_render = True
ims = []; order = []
def walk(b): order.append(b); [walk(c) for c in b.children]
[walk(b) for b in arm.pose.bones if not b.parent]
for i, k in enumerate(ks):
    d = D[k]; old = []; a = math.radians(ang); eye = (4 * math.sin(a), .25, 4 * math.cos(a)); at = (0, hy, 0)
    for q in d['old']:
        P = np.array(q['p']).reshape(-1, 3); m = kit.mat('o', tuple(q['c']), max(q['r'], .05), q['m'], tuple(q['e']) if sum(q['e']) > 0 else None, 1); o = kit.obj('old', P, np.arange(len(P)).reshape(-1, 3), m); o.data.normals_split_custom_set_from_vertices(kit.unit(np.array(q['n']).reshape(-1, 3)).tolist()); old.append(o)
    for who in ('old', 'new'):
        for o in old: o.hide_render = who == 'new'
        for o in new: o.hide_render = who == 'old' or o.name.endswith('_far')
        if who == 'new':
            W = {b: Matrix(np.array(m).reshape(4, 4).T.tolist()) for b, m in d['bones'].items()}
            for b in order:
                rest = (b.bone.parent.matrix_local.inverted() @ b.bone.matrix_local) if b.bone.parent else b.bone.matrix_local; loc = (W[b.parent.name].inverted() @ W[b.name]) if b.parent else W[b.name]; b.matrix_basis = rest.inverted() @ loc
        f = f'{out}.{i}{who}.jpg'
        if 'cam' in d:                                          # 1인칭: 게임 카메라 그대로, 팔과 다리만
            for o in new: o.hide_render |= o.name not in ('m_arms', 'm_legs')
            M = np.array(d['cam']).reshape(4, 4).T; eye, at, fov = tuple(M[:3, 3]), tuple(M[:3, 3] - M[:3, 2]), d['fov'] * 1.15
        if len(sys.argv) > 7: h = np.array(D[k]['bones'][sys.argv[7]]).reshape(4, 4).T; at = tuple(h[:3, 3] - h[:3, 1] * .05); eye = tuple(np.array(at) + np.array((math.sin(a), .25, math.cos(a))) * .8)   # 뼈 하나를 가까이
        kit.shoot(f, [(eye, at, fov)], (400, 560), 20); ims.append(Image.open(f).convert('RGB')); os.remove(f)
    for o in old: bpy.data.objects.remove(o)
W = Image.new('RGB', (400 * len(ims), 560)); [W.paste(m, (400 * i, 0)) for i, m in enumerate(ims)]; W.save(out, quality=88)
