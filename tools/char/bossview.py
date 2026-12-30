"""빌런을 게임 몸짓 그대로 그린다: bossview.py boss_volga[_fast] <그림.jpg> 몸짓@각도[@뼈][@거리] … [--cols 4] [--size 420x560]
몸짓 이름은 test/boss_dump.mjs 가 만든 test/out/boss_pose<번호>.json 의 이름(stand walk smash0 smash1 …). bind 는 묶음 자세.
뼈를 적으면 그 뼈를 가까이(기본 1.3m), far 를 적으면 먼 모델을 그린다. 예: stand@25 stand@180 stand@15@head smash0@50 stand@25@far"""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE)
import bpy, kit
import numpy as np
from PIL import Image
from mathutils import Matrix
IDS = ['volga', 'morten', 'vargon', 'belador', 'grach', 'roselin', 'azar', 'kairon', 'orbia', 'necros']      # src/boss.js 의 BOSS 와 같은 순서
def scene(n):
    bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, 'blend', n + '.blend')); bpy.ops.preferences.addon_enable(module='cycles'); s = bpy.context.scene; s.render.threads_mode = 'FIXED'; s.render.threads = 12
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.40, .48, .60, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .75
    for loc, e, a, c in (((3, 5, 4), 3.4, .05, (1, .92, .80)), ((-4, 3, -5), 1.6, .2, (.75, .86, 1))):
        l = bpy.data.lights.new('sun', 'SUN'); l.energy, l.angle, l.color = e, a, c; o = bpy.data.objects.new('sun', l); s.collection.objects.link(o); kit.look(o, loc, (0, 0, 0))
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); order = []
    def walk(b): order.append(b); [walk(c) for c in b.children]
    [walk(b) for b in arm.pose.bones if not b.parent]; return arm, order
def rest(b): return (b.bone.parent.matrix_local.inverted() @ b.bone.matrix_local) if b.bone.parent else b.bone.matrix_local
def pose(order, bones):
    if bones is None:
        for b in order: b.matrix_basis = Matrix()
        return
    W = {b: Matrix(np.array(m).reshape(4, 4).T.tolist()) for b, m in bones.items()}
    for b in order: b.matrix_basis = rest(b).inverted() @ ((W[b.parent.name].inverted() @ W[b.name]) if b.parent else W[b.name])
if __name__ == '__main__':
    a = sys.argv[1:]; opt = lambda k, d: a.pop(a.index(k) + 1) if k in a else d
    cols, size = int(opt('--cols', '4')), tuple(int(x) for x in opt('--size', '420x560').split('x')); a = [x for x in a if x[:2] != '--']; n, out, views = a[0], a[1], a[2:]
    f = os.path.join(ROOT, 'test', 'out', f'boss_pose{IDS.index(n.replace("_fast", "").replace("boss_", ""))}.json'); D = json.load(open(f)) if os.path.exists(f) else {}
    arm, order = scene(n); ims = []; g = kit.obj('ground', [(-9, 0, -9), (-9, 0, 9), (9, 0, 9), (9, 0, -9)], [(0, 1, 2, 3)], kit.mat('g', (.22, .23, .25), .9)); fl = min(b.bone.matrix_local.translation.y for b in order) - .035
    for i, v in enumerate(views):
        q = v.split('@'); k = q[0]; ang = math.radians(float(q[1]) if len(q) > 1 else 25); bone = q[2] if len(q) > 2 else ''; dist = float(q[3]) if len(q) > 3 else 1.3; pose(order, None if k == 'bind' else D[k]); g.location.y = fl if k == 'bind' else 0; bpy.context.view_layer.update()
        for o in bpy.data.objects:
            if o.type == 'MESH' and o is not g: o.hide_render = o.name.endswith('_far') != (bone == 'far')
        if bone and bone != 'far': at = tuple(arm.pose.bones[bone].matrix @ Matrix.Translation((0, .05, 0)).to_translation()); eye = tuple(np.array(at) + np.array((math.sin(ang), .12, math.cos(ang))) * dist); fov = 26
        else: at = (0, .92 + g.location.y, 0); eye = (6 * math.sin(ang), .95 + g.location.y, 6 * math.cos(ang)); fov = 23.5
        t = f'{out}.{i}.jpg'; kit.shoot(t, [(eye, at, fov)], size, 20); ims.append(Image.open(t).convert('RGB')); os.remove(t)
    W = Image.new('RGB', (size[0] * min(cols, len(ims)), size[1] * -(-len(ims) // cols))); [W.paste(m, (size[0] * (i % cols), size[1] * (i // cols))) for i, m in enumerate(ims)]; W.save(out, quality=88)
