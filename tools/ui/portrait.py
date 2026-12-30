"""영웅 초상(캐릭터 칸, 영웅 선택, 이야기에 쓴다): portrait.py asher [--fast] → assets/ui/p0.webp (투명 배경)
빌런은 portrait.py boss_volga → assets/ui/b0.webp (번호는 bossview.IDS 순서). 구도는 빌런 파일의 PORTRAIT = (얼굴 높이, 몸 방향, 고개, 화각, 고유색 빛 세기) 로 정한다
완성된 tools/char/blend/<이름>.blend 를 영화 조명으로 그린다. 모델을 고치면 다시 실행한다."""
import math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, os.path.join(ROOT, 'tools', 'char'))
import bpy, kit
from mathutils import Euler, Matrix, Vector
from PIL import Image
n = sys.argv[1]; FAST = '--fast' in sys.argv; NAMES = ['asher', 'kardon', 'zephyra', 'kazen', 'seleine']; BOSS = n.startswith('boss_'); C = __import__(n) if BOSS else None; ci = __import__('bossview').IDS.index(n[5:]) if BOSS else NAMES.index(n); tag = 'pb'[BOSS]
ACC = [(1, .20, .03), (.05, .85, .65), (.10, .95, .45), (.62, 1, .04), (.36, .28, 1)][ci] if not BOSS else tuple(float(x) for x in C.ACC / max(C.ACC))
# 얼굴 높이, 몸 방향(도), 고개, 화각
VIEW = [(.60, 24, -.24, 12.4), (.60, 22, -.2, 14.6), (.655, 24, -.24, 15.2), (.60, 26, -.28, 13), (.605, 22, -.24, 14.2)][ci] if not BOSS else C.PORTRAIT
bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, 'tools', 'char', 'blend', n + '.blend')); arm = bpy.data.objects[n]
for o in bpy.data.objects:
    if o.name.endswith('_far'): o.hide_render = True
    if o.type == 'MESH' and o.data.shape_keys:
        for k in o.data.shape_keys.key_blocks: k.value = {'frown': .45}.get(k.name, 0)
def turn(k, r):
    b = arm.pose.bones[k]; rest = (b.bone.parent.matrix_local.inverted() @ b.bone.matrix_local) if b.bone.parent else b.bone.matrix_local
    b.matrix_basis = rest.inverted() @ Matrix.Translation(rest.to_translation()) @ Euler(r, 'XYZ').to_matrix().to_4x4() @ rest.to_quaternion().to_matrix().to_4x4()
turn('neck', (.02, VIEW[2] * .4, 0)); turn('head', (.08, VIEW[2] * .75, .02))
for s, k in ((1, 'L'), (-1, 'R')): turn('sh' + k, (0, 0, .16 * s)); turn('el' + k, (-.3, 0, 0))
for k, r in getattr(C, 'POSE', {}).items(): turn(k, r)      # 긴 무기가 얼굴을 가리면 빌런 파일에서 팔을 따로 돌린다
bpy.ops.preferences.addon_enable(module='cycles'); sc = bpy.context.scene
for o in [o for o in bpy.data.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
at = Vector((0, VIEW[0] - .075, 0)); K = VIEW[4] if BOSS else (1, 1, .35, .7, .8)[ci]      # K 고유색 빛의 세기
def light(p, size, power, col):
    l = bpy.data.lights.new('l', 'AREA'); l.size, l.energy, l.color = size, power, col; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = p; o.rotation_euler = (at + Vector((0, .1, 0)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
light((-1.3, 1.5, 1.5), .7, 46, (1, .90, .78))          # 위 앞쪽 주광
light((1.7, 1.1, -1.1), .55, 95, (.70, .84, 1))         # 뒤쪽 찬 테두리 빛
light((-1.6, .3, -1.0), .5, 60 * K, ACC)                     # 반대쪽 영웅 고유색
light((.6, -.9, 1.2), 1.2, 6 * K, ACC)                       # 아래에서 올라오는 불빛
w = sc.world or bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.32, .40, .52, 1); b.inputs[1].default_value = .22
c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); sc.camera = o; c.sensor_fit = 'VERTICAL'; c.angle = math.radians(VIEW[3]); c.clip_start = .01
a = math.radians(VIEW[1]); kit.look(o, (3 * math.sin(a), at.y + .02, 3 * math.cos(a)), tuple(at))
sc.render.engine = 'CYCLES'; sc.cycles.samples = 20 if FAST else 90; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.render.film_transparent = True; sc.render.threads_mode = 'FIXED'; sc.render.threads = 8
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .35
sc.render.resolution_x, sc.render.resolution_y = (240, 360) if FAST else (480, 720); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
tmp = os.path.join(ROOT, 'test', 'out', f'_{tag}{ci}.png'); sc.render.filepath = tmp; bpy.ops.render.render(write_still=True)
f = os.path.join(ROOT, 'assets', 'ui', f'{tag}{ci}.webp') if not FAST else os.path.join(ROOT, 'test', 'out', f'{tag}{ci}_fast.webp'); Image.open(tmp).save(f, quality=86, method=6); os.remove(tmp); print(f, os.path.getsize(f) // 1024, 'KB')
