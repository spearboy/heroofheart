"""만든 .blend 를 창 없이 그려 본다: python tools/char/preview.py asher <그림.jpg> [full|head|detail] [자세]"""
import sys, os, math, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy, kit, numpy as np
from mathutils import Euler, Matrix
n, out, view = sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'full'; pose = json.loads(sys.argv[4]) if len(sys.argv) > 4 else {}
bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, 'blend', n + '.blend')); arm = bpy.data.objects[n.replace('_fast', '')]
for o in bpy.data.objects:
    if o.name.endswith('_far'): o.hide_render = True
    if o.type == 'MESH' and o.data.shape_keys:
        for k in o.data.shape_keys.key_blocks: k.value = pose.get('key:' + k.name, 0)
for k, r in pose.items():      # 게임처럼 관절의 지역 회전(팔 내린 자세 기준)을 준다
    if k[:4] in ('key:', 'hide', 'only'): continue
    b = arm.pose.bones[k]; rest = (b.bone.parent.matrix_local.inverted() @ b.bone.matrix_local) if b.bone.parent else b.bone.matrix_local; T = Matrix.Translation(rest.to_translation()) @ Euler(r, 'XYZ').to_matrix().to_4x4(); b.matrix_basis = rest.inverted() @ T
for m in pose.get('hide', []): bpy.data.objects[m].hide_render = True
if 'only' in pose:            # 텍스처 한 장만 보기: {"only": "color" | "orm" | "normal"}
    for m in bpy.data.materials:
        if m.name not in ('outfit', 'skin', 'hair'): continue
        im = next((n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and pose['only'] in n.image.name), None); e = m.node_tree.nodes.new('ShaderNodeEmission'); m.node_tree.links.new(im.outputs[0], e.inputs[0]) if im else None; m.node_tree.links.new(e.outputs[0], m.node_tree.nodes['Material Output'].inputs[0])
bpy.ops.preferences.addon_enable(module='cycles'); kit.lights()
V = dict(full=([((.5, .15, 4), (0, -.1, 0), 27), ((4, .15, .4), (0, -.1, 0), 27), ((-.8, .3, -4), (0, -.1, 0), 27), ((1.9, .35, 3.4), (0, -.1, 0), 27)], (400, 640), 16),
         head=([((.05, .64, 1.0), (0, .62, 0), 21), ((.62, .66, .85), (0, .60, 0), 24), ((.02, .64, .62), (0, .635, .05), 16)], (560, 600), 32),
         joint=([((1.6, .5, 2.6), (.05, .05, .05), 34), ((3.2, .2, .5), (0, -.1, .1), 34), ((-1.2, .5, -2.8), (0, 0, 0), 34)], (520, 600), 24),
         back=([((-.35, .55, -1.5), (0, .45, 0), 32), ((-.5, -.5, -1.2), (-.05, -.82, 0), 24)], (400, 560), 20),
         detail=([((.35, .42, 1.1), (.05, .28, .05), 24), ((1.05, .25, .75), (.46, .12, .12), 22), ((-.6, .45, -1.1), (0, .25, 0), 32), ((.7, -.35, 1.2), (.15, -.62, .05), 30)], (420, 560), 28))[view]
kit.shoot(out, *V)
